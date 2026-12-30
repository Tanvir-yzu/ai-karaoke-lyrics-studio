# KaraFlow AI 0.7.0 for Windows

After publication install the updater-enabled package manually once. Older releases and earlier 0.7.0 builds lack the matching public key. Obtain the x64 NSIS installer from [official releases](https://github.com/Tanvir-yzu/ai-karaoke-lyrics-studio/releases). Compare Get-FileHash -Algorithm SHA256 with SHA256SUMS.txt. Check the release signature report for Authenticode status. A Tauri-only package may show Unknown Publisher. Do not bypass Windows policy. See [updates and recovery](AUTO_UPDATE.md).

Use the [Windows installer guide](WINDOWS_INSTALLER_GUIDE.md). Close any running instance first. Back up projects and local data before upgrading. Run the current-user x64 NSIS package. The original application identifier is retained. Database migrations run at launch and older clients may refuse the upgraded database.

Python and Playwright are bundled. No separate Chromium installation is needed for Assisted with an installed browser. Verify in Social Publishing Settings. Repair packaged runtime files by reinstalling the same build. Optional managed browser installation requires separate approval. For development use scripts/package.ps1 after reviewing its dependency downloads. The release staging script checks the embedded driver and bundled media tools.

A clean Windows VM installation and upgrade remain unverified. This candidate has no trusted Windows Authenticode signature.

## AI Motion Studio

Native motion export uses the existing application dependencies. For the optional renderer follow the [HyperFrames runtime instructions](docs/MOTION_STUDIO.md#optional-hyperframes-runtime).
