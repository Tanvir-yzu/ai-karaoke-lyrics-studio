# Updater trust and recovery

The [Tauri updater](https://v2.tauri.app/plugin/updater/) requires a detached signature over the final installer with a signed version. The public key lives in src-tauri/tauri.conf.json. The frontend can check for releases. Rust owns downloads, verifies the Windows x64 URL and version, rechecks cached bytes and requires native confirmation. The stable endpoint is https://github.com/Tanvir-yzu/ai-karaoke-lyrics-studio/releases/latest/download/latest.json. Beta resolves the exact release asset separately. Release descriptions and checksums are informational. The installer signature is the trust anchor. Authenticode is independent and a Tauri signature alone provides no Windows Verified Publisher status.

## Initial provisioning only

A key is already provisioned. Do not generate one per build. For a **new independent installation** on a secured workstation, create a private directory outside the repository and restrict its ACL. Use the CLI interactively with a strong password and no session recording.

~~~powershell
$dir = Join-Path $env:LOCALAPPDATA KaraFlowSigning
New-Item -ItemType Directory -Path $dir -ErrorAction Stop
icacls.exe $dir /inheritance:r /grant:r "$([Security.Principal.WindowsIdentity]::GetCurrent().Name):(OI)(CI)F"
if ($LASTEXITCODE) { throw 'ACL failure' }
./node_modules/.bin/tauri.cmd signer generate -w "$dir/updater.key"
~~~

Copy only updater.key.pub into plugins.updater.pubkey. Configure the restricted karaflow-sign environment before entering secrets. Use a trusted private console. Supply the encrypted key through stdin and enter its password at the hidden GitHub CLI prompt.

~~~powershell
Get-Content "$dir/updater.key" -Raw | gh secret set TAURI_SIGNING_PRIVATE_KEY --env karaflow-sign
gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD --env karaflow-sign
~~~

Local signing uses TAURI_SIGNING_PRIVATE_KEY_PATH and TAURI_SIGNING_PRIVATE_KEY_PASSWORD supplied by a secret manager only to scripts/sign-update.ps1. Never pass passwords as literal arguments or enable tracing. The release pipeline builds without updater secrets and signs after Windows packaging. The release overlay disables premature updater signing. Offline verification uses the configured key and exact version before generating latest.json.

## Custody and rotation

Keep an encrypted private-key backup on disconnected storage and its password separately in a recovery vault. Verify a restore by signing a disposable fixture and verifying it against the pinned public key. A second file on the same disk does not provide disaster recovery. A DPAPI-protected password file is bound to the original user and computer. GitHub secrets cannot be read back for recovery.

If the key remains trusted, sign a reviewed bridge installer with the old key that embeds the next public key. Use an isolated migration pipeline with the old verification key for that bridge. Test both hops, preserve a migration endpoint for clients that miss the bridge and only then switch the signing environment. Losing or replacing the key can strand existing clients. If compromise is suspected, halt publishing, revoke access, investigate tags and assets and distribute an independently verified manual reinstall. Do not trust a compromised key to establish its replacement.
