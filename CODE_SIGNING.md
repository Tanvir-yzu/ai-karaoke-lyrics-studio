## Detached update signing

Updater mode packages a Windows-unsigned NSIS setup. Production mode applies the configured Authenticode provider first. Both need a separate final Tauri signature for release. Never reuse a Windows certificate as an updater key. See [key setup](UPDATE_SECURITY.md) and [release commands](RELEASE_PROCESS.md). Development and Test output cannot be released by the updater workflow.

# Windows code signing

KaraFlow AI uses Tauri 2's [custom Windows signing command](https://v2.tauri.app/distribute/sign/windows/) and the x64 [Windows SDK SignTool](https://learn.microsoft.com/en-us/windows/win32/seccrypto/signtool). Build and sign on a clean, access-controlled x64 Windows runner. The process never imports a PFX or changes trusted stores. Use [release commands](RELEASE_PROCESS.md) from the repository root.

## Local test

Running the Test build without KF_SIGN_THUMBPRINT creates a non-exportable RSA code-signing certificate in CurrentUser\My and removes that exact temporary certificate and key in a finally block. A forced termination can leave it in My. Check its thumbprint before removing it. To manage a reusable 14-day test identity in a dedicated PowerShell session, run the following.

~~~powershell
$cert = ./scripts/new-test-certificate.ps1
$env:KF_SIGN_THUMBPRINT = $cert.Thumbprint
./scripts/build-signed-release.ps1 -Mode Test
./scripts/verify-release.ps1 -Folder release-artifacts/Test/0.7.0 -Mode Test -TestPin $cert.Thumbprint
# Only when finished with this disposable identity
Remove-Item -LiteralPath "Cert:\CurrentUser\My\$($cert.Thumbprint)" -DeleteKey
Remove-Item Env:KF_SIGN_THUMBPRINT
~~~

Record the test thumbprint through a trusted channel. Windows is expected to reject the root. Test verification checks the dedicated subject, pinned signer, lifetime, SHA-256 and the specific untrusted-root result from WinVerifyTrust. A hash mismatch or other validation error fails. Do not distribute test builds as publicly trusted software.

## Production providers

Set nonsecret configuration in the signing process only. KF_PUBLISHER must exactly match the verified certificate simple name. KF_COPYRIGHT is optional. Keep CA paperwork and sensitive identity attributes outside Git. An approved publicly trusted code-signing identity and a clean public trust baseline are required. Do not add a private root to make a build pass.

| Provider | Configuration |
|---|---|
| Standard, EV, token or cloud KSP/CSP | Set KF_SIGN_PROVIDER to Store, KF_SIGN_THUMBPRINT to the 40-digit Windows certificate thumbprint, and KF_TIMESTAMP to your CA's HTTPS RFC 3161 service. Set KF_MACHINE_STORE to 1 for LocalMachine\My. Otherwise CurrentUser\My is used. |
| Microsoft Artifact Signing | Set KF_SIGN_PROVIDER to Artifact, KF_ARTIFACT_ENDPOINT to the account's regional HTTPS codesigning.azure.net origin, KF_ARTIFACT_ACCOUNT and KF_ARTIFACT_PROFILE to the approved account and public trust profile, and KF_ARTIFACT_DLIB to the full x64 Azure.CodeSigning.Dlib.dll path. |

The Store adapter uses the provider's installed Windows private-key interface. Install the authorized vendor middleware first. Token PINs belong in its secure prompt. Interactive devices may require a dedicated runner. Cloud products without a Windows store adapter or Microsoft's Dlib are unsupported. The SignTool /sha1 option selects the certificate by thumbprint. The signed file and timestamp requests use /fd SHA256 and /td SHA256.

For Artifact Signing follow [Microsoft's integration guide](https://learn.microsoft.com/en-us/azure/artifact-signing/how-to-signing-integrations). Obtain identity validation and a Public Trust profile from an authorized account owner. Assign Artifact Signing Certificate Profile Signer at profile scope. Install the supported x64 Windows SDK, .NET 8 runtime, VC++ runtime and Microsoft-signed client Dlib. Use Azure CLI authentication in the correct tenant, or GitHub OIDC as described in [CI setup](GITHUB_ACTIONS.md). The temporary Dlib JSON contains account routing and credential exclusions only. The default Microsoft timestamp endpoint is http://timestamp.acs.microsoft.com as documented by Microsoft. Production verifies the signed timestamp with Windows before accepting the result. No cloud resources are created.

## Inspect, rotate and recover

~~~powershell
. ./scripts/signing-config.ps1
Get-KaraFlowSignTool
Get-ChildItem Cert:\CurrentUser\My,Cert:\LocalMachine\My -CodeSigningCert |
  Select-Object Subject,Thumbprint,NotAfter,HasPrivateKey
Get-KaraFlowSigningConfig Production
./scripts/verify-signature.ps1 -Path $file -Mode Inspect
~~~

Store preflight warns within 30 days and rejects invalid, expired or mismatched signing certificates. Renew through the CA, verify the new subject and chain, change the protected thumbprint, then verify a fresh candidate before retiring the old key. Artifact Signing rotates short-lived certificates. Validate its profile and publisher rather than hardcoding its rotating leaf. Windows may still accept a correctly timestamped file after the leaf expires. Never remove timestamp or chain checks to repair a build.

For credential compromise stop releases, revoke the identity through the provider, disable federated access, reconcile signing logs and replace the identity before rebuilding from reviewed source. Updater keys have a [separate rotation process](UPDATE_SECURITY.md).
