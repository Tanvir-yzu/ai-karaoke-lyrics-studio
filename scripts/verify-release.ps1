param(
    [Parameter(Mandatory)][string]$Folder,
    [Parameter(Mandatory)][ValidateSet('Updater','Development','Test','Production')][string]$Mode,
    [string]$TestPin=$env:KF_SIGN_THUMBPRINT
)
$ErrorActionPreference='Stop'
$version=(Get-Content "$PSScriptRoot/../src-tauri/tauri.conf.json" -Raw -Encoding utf8 | ConvertFrom-Json).version
$prefix="KaraFlow_$version"
$distribution=Join-Path $Folder distribution
$setup="$($prefix)_x64-setup.exe"
$sum="SHA256SUMS.txt"
$report=Get-Content -LiteralPath "$distribution/$($prefix)_SIGNATURE_REPORT.json" -Raw -Encoding utf8 | ConvertFrom-Json
if ($report.mode -ne $Mode -or $report.version -ne $version) { throw 'Release metadata mismatch' }
$expected=@{'karaflow.exe'="$Folder/karaflow.exe";$setup="$distribution/$setup"}
if ($Mode -notin 'Development','Updater') { $expected['uninstall.exe']="$Folder/uninstall.exe" }
foreach ($name in (Get-Content "$PSScriptRoot/owned-windows.json" -Raw | ConvertFrom-Json)) {
    $expected[$name]="$Folder/owned/$name"
}
if ($expected.Count -ne $report.files.Count) { throw 'Unexpected binary count' }
foreach ($name in $expected.Keys) {
    $entry=@($report.files | Where-Object file -eq $name)
    if ($entry.Count -ne 1 -or !$entry[0].sha256) { throw "Missing record for $name" }
    $actual=& "$PSScriptRoot/verify-signature.ps1" -Path $expected[$name] -Mode $Mode -ExpectedHash $entry[0].sha256 -TestPin $TestPin
    if ($actual.status -ne $entry[0].status -or $actual.thumbprint -ne $entry[0].thumbprint) { throw "Signature metadata mismatch for $name" }
}
$entries=@(Get-Content -LiteralPath "$distribution/$sum")
$assets=Get-ChildItem -LiteralPath $distribution -File | Where-Object Name -ne $sum
if ($entries.Count -ne $assets.Count) { throw 'Checksum inventory incomplete' }
foreach ($file in $assets) {
    $hash=(Get-FileHash -LiteralPath $file.FullName).Hash
    if ("$hash  $($file.Name)" -notin $entries) { throw "Checksum mismatch for $($file.Name)" }
}
if ((Test-Path -LiteralPath "$distribution/latest.json") -or (Test-Path -LiteralPath "$distribution/$setup.sig")) {
    if ($Mode -notin 'Production','Updater') { throw 'Ineligible updater distribution' }
    $prior=$env:KF_UPDATE_PUBLIC_KEY
    try {
        $env:KF_UPDATE_PUBLIC_KEY=(Get-Content "$PSScriptRoot/../src-tauri/tauri.conf.json" -Raw | ConvertFrom-Json).plugins.updater.pubkey
        & cargo run --locked --quiet --manifest-path "$PSScriptRoot/../src-tauri/Cargo.toml" --example verify_update -- "$distribution/$setup" $version
        if ($LASTEXITCODE) { throw 'Final update signature verification failed' }
        $python=if (Test-Path venv/Scripts/python.exe) { 'venv/Scripts/python.exe' } else { 'python.exe' }
        & $python "$PSScriptRoot/release_tools.py" --assets $distribution
        if ($LASTEXITCODE) { throw 'Final update manifest verification failed' }
    } finally { $env:KF_UPDATE_PUBLIC_KEY=$prior }
}
Write-Host "Verified $Mode binaries and release checksums."
