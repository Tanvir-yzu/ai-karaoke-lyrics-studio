# Releasing KaraFlow AI on Windows

Use a clean Windows x64 workspace, pinned dependencies, Windows SDK and the [build prerequisites](BUILD_GUIDE.md). Current version 0.7.0 and identifier studio.karaoke.lyrics are preserved. Product metadata now uses KaraFlow AI. The executable description is KaraFlow AI Karaoke Lyrics Studio. NSIS uses its standard product-name description. Test upgrades carefully because the display name and publisher can change installer registry keys.

~~~powershell
npm.cmd ci
./scripts/package.ps1 -StageOnly
powershell.exe -NoProfile -NonInteractive -File tests/windows-signing.ps1
./scripts/build-signed-release.ps1 -Mode Development
./scripts/build-signed-release.ps1 -Mode Test
# Only after provider setup and release authorization
./scripts/build-signed-release.ps1 -Mode Production
~~~

A provisioned local runtime can be reused. For release candidates rebuild the runtime on a clean runner. The script checks versions, stages filtered resources, compiles the integrity inventory, edits the fresh unsigned PE description and invokes Tauri bundling. Tauri patches the main binary before the signing hook. NSIS receives a signed application and signs its temporary uninstaller before packaging. The installer is signed after compression. The wrapper captures the exact signed application before Tauri restores its build copy. Never distribute the raw target directory.

KaraFlow has no additional application-owned native executables or DLLs today. Python scripts are covered by the resource inventory. Add reviewed, prebuilt karaflow-*.exe or karaflow-*.dll filenames to scripts/owned-windows.json to stage, sign and verify them under owned/. Never add third-party dependencies. Tauri may log signing attempts for many resources. The custom hook ignores all other resources. MSI remains outside the supported signed release pipeline.

Outputs appear under release-artifacts/<mode>/<version>/, with a unique suffix for a repeated build. Use the path printed by the command. Only distribution/ is intended for release assets. It contains the installer, checksums, notes and verification report. Keep the signed binaries for independent checks. A production build can be distributed manually after approval. The CI draft also requires separately signed updates.

~~~powershell
$folder = 'release-artifacts/Production/0.7.0'
./scripts/verify-release.ps1 -Folder $folder -Mode Production
./scripts/verify-signature.ps1 -Path "$folder/karaflow.exe" -Mode Production
Get-FileHash "$folder/distribution/KaraFlow_0.7.0_x64-setup.exe" -Algorithm SHA256
# Example for a separate operator checksum list
./scripts/generate-checksums.ps1 -Path (Get-ChildItem "$folder/distribution" -File).FullName -Output .local/operator-checksums.txt
~~~

Use a single build per checkout. Treat any nonzero exit as failure. Quarantine incomplete output, review the provider session, certificate, timestamp and SDK diagnostics and rebuild in a fresh workspace. Never sign the same candidate twice or reuse intermediate files from a failed job. Test clean install, upgrade, uninstall and rollback on disposable Windows hosts. Require explicit approval before making any release public.
