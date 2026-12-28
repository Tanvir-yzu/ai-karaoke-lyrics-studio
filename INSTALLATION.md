# KaraFlow 0.6 for Windows

Use the [Windows installer guide](WINDOWS_INSTALLER_GUIDE.md). Close any running instance first. Back up projects and local data before upgrading. Run the current-user x64 NSIS package. The original application identifier is retained. SQLite schema 4 is applied at launch and older clients may refuse the upgraded database.

Python and Playwright are bundled. No separate Chromium installation is needed for Assisted with an installed browser. Verify in Social Publishing Settings. Repair packaged runtime files by reinstalling the same build. Optional managed browser installation requires separate approval. For development use scripts/package.ps1 after reviewing its dependency downloads. The release staging script checks the embedded driver and bundled media tools.

A clean Windows VM installation and upgrade remain unverified. This build is unsigned.

