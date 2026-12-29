$ErrorActionPreference='Stop'
New-SelfSignedCertificate -Subject 'CN=KaraFlow Local Test' -Type CodeSigningCert -KeyAlgorithm RSA -KeyLength 2048 -HashAlgorithm SHA256 -KeyExportPolicy NonExportable -CertStoreLocation 'Cert:\CurrentUser\My' -NotAfter (Get-Date).AddDays(14)
