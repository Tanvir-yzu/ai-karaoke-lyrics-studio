function Get-KaraFlowSignTool {
    $kits = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows Kits\Installed Roots').KitsRoot10
    $tool = Get-ChildItem (Join-Path $kits 'bin\10.*\x64\signtool.exe') |
        Sort-Object { [version]$_.Directory.Parent.Name } -Descending | Select-Object -First 1
    if (!$tool -or (Get-AuthenticodeSignature -LiteralPath $tool.FullName).Status -ne 'Valid') {
        throw 'Verified x64 Windows SDK SignTool unavailable.'
    }
    $tool.FullName
}

function Get-KaraFlowSigningConfig([string]$Mode) {
    if ($Mode -in 'Development','Updater') { return @{provider='None'} }
    $provider=$env:KF_SIGN_PROVIDER
    if ($Mode -eq 'Test') { $provider='Store' }
    elseif ($Mode -ne 'Production') { throw 'Unknown signing mode' }
    elseif (!$env:KF_PUBLISHER -or !$env:KF_PUBLISHER.Trim() -or $env:KF_PUBLISHER -match '[\x00-\x1f"$]' -or
        $env:KF_PUBLISHER -eq 'KaraFlow Local Test') { throw 'Set KF_PUBLISHER to the verified production certificate name.' }
    $cfg=@{provider=$provider;tool=Get-KaraFlowSignTool}
    if ($provider -eq 'Store') {
        if ($env:KF_SIGN_THUMBPRINT -notmatch '^[A-Fa-f0-9]{40}$') { throw 'Missing or invalid certificate thumbprint' }
        $location='CurrentUser'
        if ($env:KF_MACHINE_STORE -eq '1' -and $Mode -eq 'Production') { $location='LocalMachine' }
        $cert=Get-Item -LiteralPath "Cert:\$location\My\$env:KF_SIGN_THUMBPRINT" -ErrorAction SilentlyContinue
        if (!$cert -or !$cert.HasPrivateKey -or '1.3.6.1.5.5.7.3.3' -notin ($cert.Extensions | Where-Object { $_.Oid.Value -eq "2.5.29.37" }).EnhancedKeyUsages.Value) {
            throw 'Code signing certificate or private key unavailable'
        }
        if ($cert.NotAfter -le (Get-Date) -or $cert.NotBefore -gt (Get-Date)) { throw 'Certificate outside validity period' }
        if ($Mode -eq 'Test') {
            if ($cert.Subject -ne 'CN=KaraFlow Local Test' -or $cert.Issuer -ne $cert.Subject) { throw 'Expected dedicated self-signed test certificate' }
        } else {
            if ($cert.Subject -eq $cert.Issuer -or !$cert.Verify() -or $cert.GetNameInfo('SimpleName',$false) -cne $env:KF_PUBLISHER) {
                throw 'Certificate trust or publisher validation failed'
            }
            if ($cert.NotAfter -lt (Get-Date).AddDays(30)) { Write-Warning 'Certificate expires within 30 days' }
        }
        $cfg.machine=$location -eq 'LocalMachine'
        $cfg.pin=$cert.Thumbprint
    } elseif ($provider -eq 'Artifact') {
        if ($env:KF_ARTIFACT_ENDPOINT -notmatch '^https://[a-z0-9]+\.codesigning\.azure\.net/?$' -or
            $env:KF_ARTIFACT_ACCOUNT -notmatch '^[a-z0-9-]+$' -or $env:KF_ARTIFACT_PROFILE -notmatch '^[a-z0-9_-]+$') {
            throw 'Missing or invalid Artifact Signing account, profile or endpoint'
        }
        if (!$env:KF_ARTIFACT_DLIB -or !(Test-Path -LiteralPath $env:KF_ARTIFACT_DLIB -PathType Leaf)) { throw 'Artifact Signing client unavailable' }
        $dll=Get-AuthenticodeSignature -LiteralPath $env:KF_ARTIFACT_DLIB
        if ($dll.Status -ne 'Valid' -or $dll.SignerCertificate.GetNameInfo('SimpleName',$false) -ne 'Microsoft Corporation') {
            throw 'Unverified Artifact Signing Dlib'
        }
    } else { throw 'Select KF_SIGN_PROVIDER Store or Artifact' }
    if ($Mode -eq 'Production') {
        $cfg.timestamp=$env:KF_TIMESTAMP
        if (!$cfg.timestamp -and $provider -eq 'Artifact') { $cfg.timestamp='http://timestamp.acs.microsoft.com' }
        if ($cfg.timestamp -notmatch '^https://[a-z0-9.-]+(/[a-z0-9._/-]*)?$' -and $cfg.timestamp -ne 'http://timestamp.acs.microsoft.com') {
            throw 'Configure a trusted RFC 3161 timestamp endpoint'
        }
    }
    $cfg
}
