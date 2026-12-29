param(
    [Parameter(Mandatory)][string]$Path,
    [Parameter(Mandatory)][ValidateSet('Test','Production')][string]$Mode
)
$ErrorActionPreference='Stop'
. "$PSScriptRoot/signing-config.ps1"
$cfg=Get-KaraFlowSigningConfig $Mode
$file=Get-Item -LiteralPath $Path
if ($file.Extension -notin '.exe','.dll','.tmp') { throw 'Unsupported signing target' }
if ((Get-AuthenticodeSignature -LiteralPath $file.FullName).Status -ne 'NotSigned') {
    throw 'Refusing to replace an existing or invalid signature'
}
$arguments=@('sign','/fd','SHA256')
$metadata=$null
try {
    if ($Mode -eq 'Production') { $arguments+=@('/tr',$cfg.timestamp,'/td','SHA256') }
    if ($cfg.provider -eq 'Artifact') {
        $metadata=[IO.Path]::GetTempFileName()
        $identity=@{
            Endpoint=$env:KF_ARTIFACT_ENDPOINT
            CodeSigningAccountName=$env:KF_ARTIFACT_ACCOUNT
            CertificateProfileName=$env:KF_ARTIFACT_PROFILE
            ExcludeCredentials=@('EnvironmentCredential','ManagedIdentityCredential','WorkloadIdentityCredential',
                'SharedTokenCacheCredential','VisualStudioCredential','VisualStudioCodeCredential',
                'AzurePowerShellCredential','AzureDeveloperCliCredential','InteractiveBrowserCredential')
        }
        [IO.File]::WriteAllText($metadata,($identity | ConvertTo-Json))
        $arguments+=@('/dlib',$env:KF_ARTIFACT_DLIB,'/dmdf',$metadata)
    } else {
        $arguments+=@('/sha1',$cfg.pin,'/s','My')
        if ($cfg.machine) { $arguments+='/sm' }
    }
    $arguments+=$file.FullName
    $tool=$cfg.tool
    $ErrorActionPreference="Continue"
    $output=& $tool @arguments 2>&1
    $ErrorActionPreference="Stop"
    if ($LASTEXITCODE -ne 0) { throw "SignTool signing failed ($LASTEXITCODE). Check provider login, key access and timestamp service." }
} finally {
    if ($metadata) { Remove-Item -LiteralPath $metadata -Force }
}
& "$PSScriptRoot/verify-signature.ps1" -Path $file.FullName -Mode $Mode
