param([Parameter(Mandatory)][string]$Path)
$ErrorActionPreference='Stop'
$file=Get-Item -LiteralPath $Path
$release=Join-Path (Split-Path $PSScriptRoot) 'src-tauri\target\release'
$app=Join-Path $release 'karaflow.exe'
$installer=Join-Path $release "bundle\nsis\KaraFlow AI_$($env:KF_RELEASE_VERSION)_x64-setup.exe"
# Tauri also calls this hook on bundled third-party resources. Only sign exact owned paths.
if ($file.FullName -eq $app) { $kind='karaflow.exe' }
elseif ($file.FullName -eq $installer) { $kind="KaraFlow_$($env:KF_RELEASE_VERSION)_x64-setup.exe" }
elseif ($file.DirectoryName -eq [IO.Path]::GetTempPath().TrimEnd('\') -and $file.Name -match '^ns[a-z0-9]+\.tmp$') {
    $kind='uninstall.exe'
} else { return }
$result=& "$PSScriptRoot/sign-windows.ps1" -Path $file.FullName -Mode $env:KF_BUILD_MODE
Copy-Item -LiteralPath $file.FullName -Destination (Join-Path $env:KF_RELEASE_WORK $kind)
Write-Output "Verified $kind ($($result.status))"
