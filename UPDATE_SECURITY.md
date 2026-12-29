# Signed application updates

KaraFlow now integrates the Tauri 2 updater in Rust. See the [official updater documentation](https://v2.tauri.app/plugin/updater/). Development, test and production builds without a public updater key can query the repository's public release tag on demand. They cannot install a network update. A missing public release is reported honestly.

## Provisioning

Generate a new Tauri key pair on an authorized, secure workstation, outside this checkout. Use an encrypted private key and offline backup.

~~~powershell
./node_modules/.bin/tauri.cmd signer generate -w "$HOME/karaflow-updater.key"
$env:KF_UPDATE_PUBLIC_KEY = (Get-Content "$HOME/karaflow-updater.key.pub" -Raw).Trim()
~~~

Never reuse a Windows signing key. Compile the public key into the Production build. Only the update signing step needs TAURI_SIGNING_PRIVATE_KEY or TAURI_SIGNING_PRIVATE_KEY_PATH and the password variable TAURI_SIGNING_PRIVATE_KEY_PASSWORD. Inject them through secret management. Avoid command-line keys, logs, screenshots, shell history and shared runner state.

~~~powershell
./scripts/sign-update.ps1 -Distribution "$PWD/release-artifacts/Production/0.7.0/distribution"
./scripts/verify-release.ps1 -Folder release-artifacts/Production/0.7.0 -Mode Production
~~~

The helper checks the production installer against its report, runs Tauri signer sign with the application version, verifies the detached signature and signed version independently, writes latest.json, then refreshes checksums. The static manifest references the exact Windows x64 installer for the matching v-prefixed version tag. Upload the entire distribution folder together only after approval. The manifest is routing information. Authentication covers the package bytes and version through its detached signature. The manifest itself is not a separate signed document.

## Runtime

Check for Updates is user initiated. HTTPS is required, with the project's GitHub release endpoint and an exact versioned download URL. Only a newer stable version is eligible. The app asks before downloading and shows byte progress when the total is known. Tauri enforces the updater signature and version binding. Before installation the downloaded executable must also pass Windows trust, publisher and timestamp checks. Installation requires another confirmation. Save work and finish processing first.

A failed check or cancelled download leaves the current installation in place. Retry from About. Interrupted installer recovery and automatic rollback are not implemented. Keep an independently verified installer and a project backup. If the update key must change, publish a reviewed transition build signed by the existing update key that embeds the new public key. If the old key is compromised or lost, stop distribution, remove affected releases, rotate credentials and deliver an independently verified replacement through an authorized manual channel. Do not disable signature verification.
