# Run in a fresh Windows PowerShell process. No network signing or trust-store edits.
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
Push-Location $root
$temp=Join-Path ([IO.Path]::GetTempPath()) ('karaflow-sign-'+[guid]::NewGuid())
New-Item -ItemType Directory -Path $temp | Out-Null
function Assert-KaraFlow([bool]$ok,[string]$label) {
    if (!$ok) { throw "Failed: $label" }
    Write-Host "PASS $label"
}
function Assert-KaraFlowFailure([scriptblock]$task,[string]$label) {
    $failed=$false
    try { $null=& $task } catch { $failed=$true }
    Assert-KaraFlow $failed $label
}
$cert=$null
try {
    . ./scripts/signing-config.ps1
    $env:KF_SIGN_PROVIDER='Store'
    $env:KF_SIGN_THUMBPRINT=$null
    $env:KF_PUBLISHER=$null
    Assert-KaraFlowFailure { Get-KaraFlowSigningConfig Production } 'missing publisher'
    $env:KF_PUBLISHER='Test fixture'
    Assert-KaraFlowFailure { Get-KaraFlowSigningConfig Production } 'missing certificate'
    $env:KF_SIGN_THUMBPRINT='A'*40
    Assert-KaraFlowFailure { Get-KaraFlowSigningConfig Production } 'unavailable certificate'
    $env:KF_SIGN_PROVIDER='Artifact'
    $env:KF_ARTIFACT_ENDPOINT='http://invalid.invalid'
    Assert-KaraFlowFailure { Get-KaraFlowSigningConfig Production } 'invalid signing endpoint'
    Assert-KaraFlowFailure { & ./scripts/build-signed-release.ps1 Production } 'pipeline stops before build'
    $file=Join-Path $temp 'fixture with spaces.exe'
    Add-Type -TypeDefinition 'public class Fixture { public static void Main() {} }' -OutputAssembly $file -OutputType ConsoleApplication
    $verify='./scripts/verify-signature.ps1'
    $sdk=& $verify (Get-KaraFlowSignTool)
    Assert-KaraFlow ($sdk.windows -eq 'Valid' -and $sdk.timestamp -eq 'RFC 3161') 'Windows-trusted SDK timestamp'
    Assert-KaraFlow ((& $verify $file Development).status -eq 'Unsigned') 'unsigned detection'
    Assert-KaraFlowFailure { & $verify $file Production } 'unsigned production rejection'
    $cert=& ./scripts/new-test-certificate.ps1
    $env:KF_SIGN_THUMBPRINT=$cert.Thumbprint
    $env:KF_SIGN_PROVIDER='Store'
    Assert-KaraFlowFailure { Get-KaraFlowSigningConfig Production } 'self-signed production rejection'
    $report=& ./scripts/sign-windows.ps1 $file Test
    Assert-KaraFlow ($report.status -eq 'Valid test signature') 'pinned test signature'
    Assert-KaraFlow ($report.timestamp -eq 'None') 'no timestamp on test build'
    Assert-KaraFlowFailure { & $verify $file Production } 'untrusted untimestamped production rejection'
    Assert-KaraFlowFailure { & $verify $file Test -TestPin ('0'*40) } 'wrong certificate'
    Assert-KaraFlowFailure { & ./scripts/sign-windows.ps1 $file Test } 'no signature replacement'
    & ./scripts/generate-checksums.ps1 -Path $file -Output "$temp/checksums.txt"
    Assert-KaraFlow ((Get-Content "$temp/checksums.txt") -eq "$($report.sha256)  fixture with spaces.exe") 'SHA-256 output'
    $bytes=[IO.File]::ReadAllBytes($file)
    $bytes[550]=$bytes[550] -bxor 1
    [IO.File]::WriteAllBytes($file,$bytes)
    Assert-KaraFlow ((& $verify $file).status -eq 'Modified file') 'changed executable'
    Assert-KaraFlowFailure { & $verify $file Test } 'modified release blocked'
    $cli='./node_modules/.bin/tauri.cmd'
    $env:CI='true'
    Remove-Item Env:TAURI_SIGNING_PRIVATE_KEY,Env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD -ErrorAction SilentlyContinue
    $ErrorActionPreference='Continue'
    & $cli signer generate --ci -w "$temp/update.key" *> $null
    Assert-KaraFlow ($LASTEXITCODE -eq 0) 'disposable update key'
    $env:KF_UPDATE_PUBLIC_KEY=Get-Content "$temp/update.key.pub" -Raw
    $env:TAURI_SIGNING_PRIVATE_KEY_PATH="$temp/update.key"
    & $cli signer sign --app-version 2.0.1 $file *> $null
    Assert-KaraFlow ($LASTEXITCODE -eq 0) 'Tauri detached signature'
    Remove-Item Env:TAURI_SIGNING_PRIVATE_KEY_PATH
    $ErrorActionPreference='Stop'
    & cargo build --quiet --locked --manifest-path src-tauri/Cargo.toml --example verify_update
    Assert-KaraFlow ($LASTEXITCODE -eq 0) 'build update verifier'
    $checker='./src-tauri/target/debug/examples/verify_update.exe'
    & $checker $file 2.0.1
    Assert-KaraFlow ($LASTEXITCODE -eq 0) 'update signature'
    $ErrorActionPreference='Continue'
    & $checker $file 2.0.2 *> $null
    Assert-KaraFlow ($LASTEXITCODE -ne 0) 'wrong signed version'
    $bytes[550]=$bytes[550] -bxor 1
    [IO.File]::WriteAllBytes($file,$bytes)
    & $checker $file 2.0.1 *> $null
    Assert-KaraFlow ($LASTEXITCODE -ne 0) 'modified update'
    $ErrorActionPreference='Stop'
} finally {
    if ($cert) { Remove-Item -LiteralPath "Cert:\CurrentUser\My\$($cert.Thumbprint)" -DeleteKey }
    $absolute=(Resolve-Path -LiteralPath $temp).Path
    if ((Split-Path $absolute) -eq [IO.Path]::GetTempPath().TrimEnd('\') -and (Split-Path $absolute -Leaf) -match '^karaflow-sign-[0-9a-f-]{36}$') {
        Remove-Item -LiteralPath $absolute -Recurse -Force
    }
    Pop-Location
}
exit 0
