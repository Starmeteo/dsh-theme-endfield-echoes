$ErrorActionPreference = 'Stop'
$framework = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$compiler = Join-Path $framework 'csc.exe'
if (!(Test-Path -LiteralPath $compiler)) {
    throw '找不到 Windows 随附的 .NET Framework 编译器。'
}

$outputDirectory = Join-Path $PSScriptRoot 'bin'
New-Item -ItemType Directory -Path $outputDirectory -Force | Out-Null
$outputFile = Join-Path $outputDirectory 'EndfieldEchoesLauncher.exe'
$sources = @('NextLauncher.cs', 'StartupCover.cs') | ForEach-Object { Join-Path $PSScriptRoot $_ }
& $compiler /nologo /target:winexe /platform:x64 /optimize+ /warnaserror+ /codepage:65001 `
    "/out:$outputFile" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll `
    "/reference:$(Join-Path $framework 'System.Web.Extensions.dll')" $sources
if ($LASTEXITCODE -ne 0) { throw '终末回响启动器编译失败。' }
Get-Item -LiteralPath $outputFile
