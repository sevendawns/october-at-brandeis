# Windows x64. The icon ships with the tree. Regenerate it with node desktop/icon.mjs.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$pf = [Environment]::GetFolderPath('ProgramFilesX86')
$find = Join-Path $pf 'Microsoft Visual Studio\Installer\vswhere.exe'
if (-not (Test-Path -LiteralPath $find)) { throw 'Install the Visual Studio C++ build tools and a Windows SDK.' }
$vs = & $find -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (-not $vs) { throw 'Could not find an x64 MSVC toolchain.' }
$vc = (Get-ChildItem -LiteralPath (Join-Path $vs 'VC\Tools\MSVC') -Directory |
  Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1).FullName
$kits = Join-Path $pf 'Windows Kits\10'
$sdk = (Get-ChildItem -LiteralPath (Join-Path $kits 'Include') -Directory |
  Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'um\Windows.h') } |
  Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1).Name
if (-not $sdk) { throw 'No Windows SDK found.' }
$previous = $env:INCLUDE, $env:LIB, $env:PATH
$build = Join-Path (Split-Path -Parent $PSScriptRoot) 'work\build'
[void][IO.Directory]::CreateDirectory($build)
Push-Location -LiteralPath $build
try {
  $env:INCLUDE = "$vc\include;$kits\Include\$sdk\ucrt;$kits\Include\$sdk\shared;$kits\Include\$sdk\um"
  $env:LIB = "$vc\lib\x64;$kits\Lib\$sdk\um\x64;$kits\Lib\$sdk\ucrt\x64"
  $env:PATH = "$vc\bin\Hostx64\x64;$kits\bin\$sdk\x64;" + $env:PATH
  & rc.exe /nologo /I "$PSScriptRoot" /fo launch.res "$PSScriptRoot\launcher.rc"
  if ($LASTEXITCODE -ne 0) { throw 'Resource compilation failed.' }
  & cl.exe /nologo /utf-8 /std:c++17 /MT /W4 /EHsc /O2 /guard:cf /FoBuild.obj /FeLaunch.exe "$PSScriptRoot\launcher.cpp" launch.res user32.lib /link /SUBSYSTEM:WINDOWS /DYNAMICBASE /HIGHENTROPYVA /NXCOMPAT /GUARD:CF /Brepro
  if ($LASTEXITCODE -ne 0) { throw 'Launcher build failed.' }
  Write-Output "Built work/build/Launch.exe with SDK $sdk"
} finally {
  Pop-Location
  $env:INCLUDE, $env:LIB, $env:PATH = $previous
}
