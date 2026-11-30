using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

internal static class NextLauncher
{
    private const int StartupTimeoutMs = 60000;
    private const int RunDetectionTimeoutMs = 12000;
    private static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
    private static readonly string LogPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "EndfieldEchoesLauncher.log");

    [STAThread]
    private static void Main()
    {
        Trace("launcher.start");
        try
        {
            bool ownsLaunch;
            using (new Mutex(true, @"Local\EndfieldEchoesDshNextLauncher", out ownsLaunch))
            {
                if (!ownsLaunch)
                {
                    Trace("launcher.already-active");
                    return;
                }

                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.SetUnhandledExceptionMode(UnhandledExceptionMode.ThrowException);
                Run();
            }
        }
        catch (Exception error)
        {
            Trace("launcher.error " + error.GetType().Name + " " + error.Message);
            MessageBox.Show(error.Message, "终末回响 · DSH NEXT", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private static void Run()
    {
        string executable = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "Programs", "DSH NEXT", "DSH NEXT.exe");
        if (!File.Exists(executable)) throw new FileNotFoundException("找不到 DSH NEXT。请确认桌面版已安装在默认位置。");

        string dataDirectory = ResolveDataDirectory();
        string logDirectory = Path.Combine(dataDirectory, "logs");
        string activeRunPath = Path.Combine(logDirectory, "active-run.json");
        Dictionary<string, object> previous = ReadJsonFile(activeRunPath);
        string previousRunId = GetString(previous, "runId");
        if (OwnsRunningInstance(previous, executable))
        {
            Trace("next.warm-launch");
            using (Launch(executable)) { }
            return;
        }

        Exception launchError = null;
        string runId = null;
        bool backendReady = false;
        long handoffAt = -1;

        using (var cover = ShowCover(dataDirectory))
        using (var launched = Launch(executable))
        using (var tick = new System.Windows.Forms.Timer { Interval = 75 })
        {
            if (cover == null || cover.IsDisposed) return;
            var clock = Stopwatch.StartNew();
            tick.Tick += delegate
            {
                long elapsed = clock.ElapsedMilliseconds;
                if (handoffAt >= 0 && elapsed >= handoffAt)
                {
                    Trace("cover.handoff " + elapsed + "ms");
                    cover.Close();
                    return;
                }
                if (elapsed >= StartupTimeoutMs)
                {
                    Trace("cover.timeout");
                    cover.Close();
                    return;
                }

                if (runId == null)
                {
                    var active = ReadJsonFile(activeRunPath);
                    string candidate = GetString(active, "runId");
                    if (!String.IsNullOrEmpty(candidate) && candidate != previousRunId && OwnsRunningInstance(active, executable))
                    {
                        runId = candidate;
                        Trace("next.run-detected pid=" + GetInt(active, "pid"));
                    }
                    else if (launched != null && launched.HasExited && launched.ExitCode != 0)
                    {
                        launchError = new InvalidOperationException("DSH NEXT 提前退出，没有完成启动。退出码 0x" +
                            launched.ExitCode.ToString("X8") + "。");
                        cover.Close();
                        return;
                    }
                    else if (elapsed >= RunDetectionTimeoutMs)
                    {
                        launchError = new InvalidOperationException("Windows 已收到打开 DSH NEXT 的请求，但迟迟没有检测到新的 DSH 启动记录。");
                        cover.Close();
                        return;
                    }
                }

                if (runId == null || handoffAt >= 0) return;
                var phase = ReadPhase(logDirectory, runId);
                if (phase == LaunchPhase.Failed)
                {
                    Trace("next.reported-failure");
                    cover.Close();
                    return;
                }
                if (phase >= LaunchPhase.HostReady && !backendReady)
                {
                    cover.SetStatus("正在载入 DSH 界面");
                    backendReady = true;
                    Trace("next.host-ready " + elapsed + "ms");
                }
                if (phase == LaunchPhase.RendererReady) handoffAt = elapsed + 100;
                var activeRun = ReadJsonFile(activeRunPath);
                if (GetString(activeRun, "runId") == runId && !OwnsRunningInstance(activeRun, executable))
                {
                    Trace("next.exited-before-handoff");
                    cover.Close();
                }
            };
            tick.Start();
            Application.Run(cover);
        }

        if (launchError != null) throw launchError;
    }

    private static StartupCover ShowCover(string dataDirectory)
    {
        StartupCover cover = null;
        try
        {
            cover = new StartupCover(ChooseMonitor(dataDirectory));
            cover.Show();
            cover.Refresh();
            Trace("cover.shown");
            return cover;
        }
        catch (Exception error)
        {
            if (cover != null) cover.Dispose();
            Trace("cover.error " + error.GetType().Name + " " + error.Message);
            return null;
        }
    }

    private static Process Launch(string executable)
    {
        var launched = Process.Start(new ProcessStartInfo
        {
            FileName = executable,
            WorkingDirectory = Path.GetDirectoryName(executable),
            UseShellExecute = true,
            Verb = "open",
            WindowStyle = ProcessWindowStyle.Normal
        });
        Trace(launched == null ? "next.requested-via-shell" : "next.requested-via-shell pid=" + launched.Id);
        return launched;
    }

    private static void Trace(string message)
    {
        try { File.AppendAllText(LogPath, DateTimeOffset.Now.ToString("o") + " " + message + Environment.NewLine); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    private static string ResolveDataDirectory()
    {
        string location = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
            "DSH NEXT", "home", "desktop-next-location.json");
        string configured = GetString(ReadJsonFile(location), "home");
        if (!String.IsNullOrWhiteSpace(configured) && Path.IsPathRooted(configured)) return configured;
        string environment = Environment.GetEnvironmentVariable("DSH_DESKTOP_NEXT_HOME");
        if (!String.IsNullOrWhiteSpace(environment)) return Path.GetFullPath(environment);
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".dsh");
    }

    private static Screen ChooseMonitor(string dataDirectory)
    {
        var window = ReadJsonFile(Path.Combine(dataDirectory, "desktop-window-state.json"));
        object value;
        var bounds = window != null && window.TryGetValue("bounds", out value)
            ? value as Dictionary<string, object> : null;
        int width = GetInt(bounds, "width");
        int height = GetInt(bounds, "height");
        if (width > 0 && height > 0)
            return Screen.FromRectangle(new Rectangle(GetInt(bounds, "x"), GetInt(bounds, "y"), width, height));
        return Screen.FromPoint(Cursor.Position);
    }

    private static bool OwnsRunningInstance(Dictionary<string, object> active, string executable)
    {
        int pid = GetInt(active, "pid");
        object clean;
        if (pid <= 0 || !active.TryGetValue("clean", out clean) || !(clean is bool) || (bool)clean) return false;
        try
        {
            using (Process app = Process.GetProcessById(pid))
            {
                return String.Equals(app.MainModule.FileName, executable, StringComparison.OrdinalIgnoreCase);
            }
        }
        catch (ArgumentException) { return false; }
        catch (InvalidOperationException) { return false; }
        catch (System.ComponentModel.Win32Exception) { return false; }
    }

    private enum LaunchPhase { Starting, HostReady, RendererReady, Failed }

    private static LaunchPhase ReadPhase(string logDirectory, string runId)
    {
        try
        {
            // NEXT separates native launches by run id, even when they share a daily log.
            var logs = new DirectoryInfo(logDirectory).GetFiles("desktop-next-*.jsonl");
            Array.Sort(logs, (left, right) => right.LastWriteTimeUtc.CompareTo(left.LastWriteTimeUtc));
            var phase = LaunchPhase.Starting;
            for (int index = 0; index < Math.Min(logs.Length, 2); index++)
            {
                using (var file = File.Open(logs[index].FullName, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                using (var reader = new StreamReader(file))
                {
                    string line;
                    while ((line = reader.ReadLine()) != null)
                    {
                        if (line.IndexOf(runId, StringComparison.Ordinal) < 0) continue;
                        var record = ReadJson(line);
                        if (GetString(record, "runId") != runId) continue;
                        switch (GetString(record, "event"))
                        {
                            case "renderer.ready":
                            case "renderer.recovery.healthy":
                                phase = LaunchPhase.RendererReady;
                                break;
                            case "host.start.complete":
                                if (phase < LaunchPhase.HostReady) phase = LaunchPhase.HostReady;
                                break;
                            case "host.start.failed":
                            case "runtime.failed":
                            case "renderer.recovery.exhausted":
                            case "sandbox.launch-failed":
                            case "run.forced-exit":
                            case "shutdown.start":
                                return LaunchPhase.Failed;
                        }
                    }
                }
            }
            return phase;
        }
        catch (IOException) { return LaunchPhase.Starting; }
        catch (UnauthorizedAccessException) { return LaunchPhase.Starting; }
    }

    private static Dictionary<string, object> ReadJsonFile(string path)
    {
        try
        {
            using (var file = File.Open(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
            using (var reader = new StreamReader(file)) return ReadJson(reader.ReadToEnd());
        }
        catch (IOException) { return null; }
        catch (UnauthorizedAccessException) { return null; }
    }

    private static Dictionary<string, object> ReadJson(string text)
    {
        try { return Json.DeserializeObject(text) as Dictionary<string, object>; }
        catch (ArgumentException) { return null; }
        catch (InvalidOperationException) { return null; }
    }

    private static string GetString(Dictionary<string, object> record, string key)
    {
        object value;
        return record != null && record.TryGetValue(key, out value) ? value as string : null;
    }

    private static int GetInt(Dictionary<string, object> record, string key)
    {
        object value;
        return record != null && record.TryGetValue(key, out value) && value is int ? (int)value : 0;
    }
}
