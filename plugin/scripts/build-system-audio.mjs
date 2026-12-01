// Windows x64 build. Use MinGW-w64 g++ 13 or later, on PATH.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const source = fileURLToPath(new URL('../native/system-spectrum.cpp', import.meta.url))
const output = fileURLToPath(new URL('../native/system-spectrum-win32-x64.exe', import.meta.url))
const target = execFileSync('g++', ['-dumpmachine'], { encoding: 'utf8' }).trim()
if (target !== 'x86_64-w64-mingw32') {
  throw new Error('Expected the MinGW-w64 x64 compiler. Found ' + target)
}
execFileSync('g++', [
  '-std=c++20', '-O2', '-Wall', '-Wextra', '-Wpedantic',
  '-static', '-s', '-Wl,--nxcompat,--dynamicbase', source,
  '-lole32', '-luuid', '-o', output,
], { stdio: 'inherit' })
execFileSync(output, ['--self-test'], { stdio: 'inherit' })
