// Sample the default Windows render endpoint. Only normalized frequency bands
// leave this process. The PCM ring and FFT buffers are never written to disk.
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <mmdeviceapi.h>
#include <audioclient.h>
#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <complex>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <string_view>
#include <vector>

namespace {
constexpr std::size_t bandCount = 24;
constexpr std::size_t fftSize = 4096;
constexpr double pi = 3.141592653589793;
constexpr double minFrequency = 52.0;
constexpr double maxFrequency = 8400.0;
constexpr auto reportInterval = std::chrono::milliseconds(50);
constexpr auto silenceDelay = std::chrono::milliseconds(160);

using Clock = std::chrono::steady_clock;
using Bands = std::array<float, bandCount>;
using Complex = std::complex<float>;

template <typename Interface> struct Com {
    Interface* value = nullptr;
    ~Com() { if (value) value->Release(); }
    Interface* operator->() const { return value; }
};

struct Apartment {
    const HRESULT result = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
    ~Apartment() { if (SUCCEEDED(result)) CoUninitialize(); }
};

struct MixFormat {
    WAVEFORMATEX* value = nullptr;
    ~MixFormat() { CoTaskMemFree(value); }
};

struct AudioEvent {
    const HANDLE value = CreateEventW(nullptr, FALSE, FALSE, nullptr);
    ~AudioEvent() { if (value) CloseHandle(value); }
};

struct StartedClient {
    IAudioClient* client;
    ~StartedClient() { client->Stop(); }
};

// WAVEFORMATEXTENSIBLE uses the standard wave format GUID with Data1 = tag.
WORD encoding(const WAVEFORMATEX& wave) {
    if (wave.wFormatTag != WAVE_FORMAT_EXTENSIBLE) return wave.wFormatTag;
    if (wave.cbSize < sizeof(WAVEFORMATEXTENSIBLE) - sizeof(WAVEFORMATEX)) return 0;
    const auto& guid = reinterpret_cast<const WAVEFORMATEXTENSIBLE&>(wave).SubFormat;
    constexpr BYTE waveTail[] = {0x80, 0x00, 0x00, 0xaa, 0x00, 0x38, 0x9b, 0x71};
    if (guid.Data2 != 0 || guid.Data3 != 0x0010 || std::memcmp(guid.Data4, waveTail, 8) != 0) return 0;
    return static_cast<WORD>(guid.Data1);
}

using ReadSample = float (*)(const BYTE*);

template <typename Type, double scale> float integerSample(const BYTE* data) {
    Type value;
    std::memcpy(&value, data, sizeof(value));
    return static_cast<float>(value / scale);
}

float sample8(const BYTE* data) { return (static_cast<int>(data[0]) - 128) / 128.0f; }

float sample24(const BYTE* data) {
    const auto unsignedValue = data[0] | (data[1] << 8) | (data[2] << 16);
    const auto value = unsignedValue >= 0x800000 ? unsignedValue - 0x1000000 : unsignedValue;
    return value / 8388608.0f;
}

float floatSample(const BYTE* data) {
    float value;
    std::memcpy(&value, data, sizeof(value));
    return std::isfinite(value) ? std::clamp(value, -1.0f, 1.0f) : 0.0f;
}

ReadSample sampleReader(const WAVEFORMATEX& wave) {
    const auto tag = encoding(wave);
    if (tag == WAVE_FORMAT_IEEE_FLOAT && wave.wBitsPerSample == 32) return floatSample;
    if (tag != WAVE_FORMAT_PCM) return nullptr;
    switch (wave.wBitsPerSample) {
        case 8: return sample8;
        case 16: return integerSample<std::int16_t, 32768.0>;
        case 24: return sample24;
        case 32: return integerSample<std::int32_t, 2147483648.0>;
        default: return nullptr;
    }
}

class Spectrum {
public:
    Spectrum(DWORD sampleRate, std::size_t channels)
        : ring(channels), window(fftSize), roots(fftSize / 2), bitReverse(fftSize), work(fftSize) {
        for (std::size_t i = 0; i < fftSize; ++i) {
            window[i] = static_cast<float>(0.5 - 0.5 * std::cos(2 * pi * i / (fftSize - 1)));
            for (std::size_t bit = 1, next = fftSize / 2; next; bit <<= 1, next >>= 1) {
                if (i & bit) bitReverse[i] |= next;
            }
        }
        for (std::size_t i = 0; i < roots.size(); ++i) {
            const auto angle = -2 * pi * i / fftSize;
            roots[i] = Complex(static_cast<float>(std::cos(angle)), static_cast<float>(std::sin(angle)));
        }
        const auto upperFrequency = std::min(maxFrequency, sampleRate * 0.49);
        for (std::size_t i = 0; i <= bandCount; ++i) {
            const auto frequency = minFrequency * std::pow(upperFrequency / minFrequency, static_cast<double>(i) / bandCount);
            edges[i] = std::clamp<std::size_t>(static_cast<std::size_t>(frequency * fftSize / sampleRate), 1, fftSize / 2 - 1);
        }
    }

    void append(const BYTE* data, UINT32 frameCount, const WAVEFORMATEX& format, ReadSample read) {
        const auto step = format.wBitsPerSample / 8;
        for (UINT32 frame = 0; frame < frameCount; ++frame) {
            for (std::size_t ch = 0; ch < ring.size(); ++ch) {
                ring[ch][cursor] = data ? read(data + frame * format.nBlockAlign + ch * step) : 0.0f;
            }
            advance();
        }
    }

    void appendSynthetic(float sample) {
        ring.front()[cursor] = sample;
        advance();
    }

    Bands measure() {
        Bands peaks{};
        for (auto& channel : ring) {
            for (std::size_t i = 0; i < fftSize; ++i) {
                work[bitReverse[i]] = channel[(cursor + i) & (fftSize - 1)] * window[i];
            }
            transform();
            for (std::size_t i = 0; i < bandCount; ++i) {
                const auto end = std::max(edges[i] + 1, edges[i + 1]);
                for (std::size_t bin = edges[i]; bin < end; ++bin) {
                    peaks[i] = std::max(peaks[i], std::norm(work[bin]));
                }
            }
        }
        Bands levels{};
        for (std::size_t i = 0; i < bandCount; ++i) {
            const auto amplitude = std::sqrt(peaks[i]) * (4.0f / fftSize);
            const auto db = 20.0f * std::log10(std::max(amplitude, 1e-9f));
            levels[i] = std::clamp((db + 72.0f) / 60.0f, 0.0f, 1.0f);
        }
        return levels;
    }

private:
    void advance() { cursor = (cursor + 1) & (fftSize - 1); }

    void transform() {
        for (std::size_t length = 2; length <= fftSize; length <<= 1) {
            const std::size_t half = length / 2;
            for (std::size_t start = 0; start < fftSize; start += length) {
                for (std::size_t i = 0; i < half; ++i) {
                    const auto lower = work[start + i];
                    const auto upper = work[start + i + half] * roots[i * fftSize / length];
                    work[start + i] = lower + upper;
                    work[start + i + half] = lower - upper;
                }
            }
        }
    }

    std::vector<std::array<float, fftSize>> ring;
    std::vector<float> window;
    std::vector<Complex> roots;
    std::vector<std::size_t> bitReverse;
    std::vector<Complex> work;
    std::array<std::size_t, bandCount + 1> edges{};
    std::size_t cursor = 0;
};

bool report(const Bands& bands) {
    if (std::fputc('[', stdout) == EOF) return false;
    for (std::size_t i = 0; i < bands.size(); ++i) {
        if (std::fprintf(stdout, "%s%.3f", i ? "," : "", bands[i]) < 0) return false;
    }
    return std::fputs("]\n", stdout) >= 0 && std::fflush(stdout) == 0;
}

int capture() {
    Apartment apartment;
    if (FAILED(apartment.result)) return 1;
    Com<IMMDeviceEnumerator> devices;
    HRESULT result = CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_INPROC_SERVER,
        __uuidof(IMMDeviceEnumerator), reinterpret_cast<void**>(&devices.value));
    Com<IMMDevice> output;
    if (FAILED(result) || FAILED(devices->GetDefaultAudioEndpoint(eRender, eMultimedia, &output.value))) return 2;
    Com<IAudioClient> client;
    if (FAILED(output->Activate(__uuidof(IAudioClient), CLSCTX_INPROC_SERVER, nullptr,
            reinterpret_cast<void**>(&client.value)))) return 3;
    MixFormat format;
    if (FAILED(client->GetMixFormat(&format.value)) || !format.value) return 4;
    const auto& wave = *format.value;
    const auto read = sampleReader(wave);
    if (!read || !wave.nChannels || !wave.nBlockAlign || wave.nSamplesPerSec < 8000 ||
        wave.nBlockAlign < wave.nChannels * (wave.wBitsPerSample / 8)) return 5;

    AudioEvent event;
    if (!event.value || FAILED(client->Initialize(AUDCLNT_SHAREMODE_SHARED,
            AUDCLNT_STREAMFLAGS_LOOPBACK | AUDCLNT_STREAMFLAGS_EVENTCALLBACK, 0, 0, format.value, nullptr)) ||
            FAILED(client->SetEventHandle(event.value))) return 6;
    Com<IAudioCaptureClient> engine;
    if (FAILED(client->GetService(__uuidof(IAudioCaptureClient), reinterpret_cast<void**>(&engine.value)))) return 7;
    Spectrum spectrum(wave.nSamplesPerSec, std::min<std::size_t>(wave.nChannels, 8));
    if (FAILED(client->Start())) return 8;
    StartedClient running{client.value};

    auto lastPacket = Clock::now() - silenceDelay;
    auto nextReport = Clock::now();
    for (;;) {
        if (WaitForSingleObject(event.value, static_cast<DWORD>(reportInterval.count())) == WAIT_FAILED) return 9;
        UINT32 packetCount = 0;
        if (FAILED(engine->GetNextPacketSize(&packetCount))) return 10;
        while (packetCount) {
            BYTE* data = nullptr;
            UINT32 frames = 0;
            DWORD flags = 0;
            if (FAILED(engine->GetBuffer(&data, &frames, &flags, nullptr, nullptr))) return 11;
            spectrum.append((flags & AUDCLNT_BUFFERFLAGS_SILENT) ? nullptr : data, frames, wave, read);
            if (FAILED(engine->ReleaseBuffer(frames)) || FAILED(engine->GetNextPacketSize(&packetCount))) return 12;
            lastPacket = Clock::now();
        }
        const auto now = Clock::now();
        if (now >= nextReport) {
            if (!report(now - lastPacket >= silenceDelay ? Bands{} : spectrum.measure())) return 0;
            nextReport = now + reportInterval;
        }
    }
}

int testSpectrum() {
    constexpr DWORD rate = 48000;
    Spectrum spectrum(rate, 1);
    for (std::size_t i = 0; i < fftSize; ++i) {
        spectrum.appendSynthetic(static_cast<float>(0.35 * std::sin(2 * pi * 440 * i / rate)
            + 0.15 * std::sin(2 * pi * 3000 * i / rate)));
    }
    const auto bands = spectrum.measure();
    const auto peak = std::max_element(bands.begin(), bands.end());
    const auto expected = static_cast<std::size_t>(bandCount * std::log(440.0 / minFrequency) / std::log(maxFrequency / minFrequency));
    const auto actual = static_cast<std::size_t>(std::distance(bands.begin(), peak));
    if (actual + 1 < expected || actual > expected + 1 || *peak < 0.8f) return 20;
    return report(bands) ? 0 : 21;
}
}

int main(int argc, char** argv) {
    if (argc == 2 && std::string_view(argv[1]) == "--self-test") return testSpectrum();
    if (argc != 1) return 64;
    return capture();
}
