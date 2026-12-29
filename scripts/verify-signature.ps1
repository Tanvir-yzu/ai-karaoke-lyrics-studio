param(
    [Parameter(Mandatory)][string]$Path,
    [ValidateSet('Updater','Development','Test','Production','Inspect')][string]$Mode='Inspect',
    [string]$TestPin=$env:KF_SIGN_THUMBPRINT,
    [string]$Publisher=$env:KF_PUBLISHER,
    [string]$ExpectedHash
)
$ErrorActionPreference='Stop'
. "$PSScriptRoot/signing-config.ps1"
. "$PSScriptRoot/authenticode.ps1"
try { $report=Get-KaraFlowSignature -Path $Path -TestPin $TestPin }
catch { throw "Verification unavailable: $($_.Exception.Message)" }
if ($ExpectedHash -and $report.sha256 -ne $ExpectedHash) { throw 'Modified file: SHA-256 mismatch' }
if ($Mode -in 'Development','Updater' -and $report.status -ne 'Unsigned') { throw 'Expected an unsigned development artifact' }
if ($Mode -in 'Test','Production') {
    if ($report.digest -ne '2.16.840.1.101.3.4.2.1') { throw "Expected SHA-256 signature. Result: $($report.status)" }
    $tool=Get-KaraFlowSignTool
    $ErrorActionPreference="Continue"
    $details=& $tool verify /pa /all /v /tw $Path 2>&1 | Out-String
    $ErrorActionPreference="Stop"
    $verified=$LASTEXITCODE -eq 0
    if ($Mode -eq 'Test') {
        if ($report.status -ne 'Valid test signature') { throw "Local test verification failed: $($report.status)" }
    } else {
        if (!$verified -or $report.status -ne 'Valid Windows signature' -or $report.timestamp -ne 'RFC 3161') {
            throw "Trusted timestamp or Windows verification failed: $($report.status)"
        }
        if (!$Publisher -or $report.publisher -cne $Publisher -or
            ($env:KF_SIGN_PROVIDER -eq 'Store' -and $report.thumbprint -ne $env:KF_SIGN_THUMBPRINT)) {
            throw 'Production publisher or certificate mismatch'
        }
        $report.status='Valid trusted production signature'
    }
}
$report
