# Updating KaraFlow AI on Windows x64

Install the first approved updater-enabled build manually. The previous installers lack the matching key. Even an earlier development copy marked 0.7.0 may need manual replacement. Use the [official releases page](https://github.com/Tanvir-yzu/ai-karaoke-lyrics-studio/releases) and verify the release identity, checksum and publisher information. Until a stable release includes latest.json the stable check may report an unavailable manifest.

## Controls

Open Settings → Application Updates or the title bar bell. About → Check for Updates also opens this panel. The first background check runs after initialization if due. The default interval is six hours. Change it from one to 48 hours or disable automatic checks. Manual checks remain available. The last attempted check is stored between launches.

Stable uses the GitHub latest release asset. Beta includes newer stable, beta.N and rc.N tags from the most recent 30 public releases. Selection requires explicit opt-in. Return to Stable to wait for a newer stable version. A downgrade is never automatic.

Review release notes and size. Desktop and in-app notifications default on. Windows notification preferences can suppress the toast. Remind Me Later waits one check interval. Skip This Version suppresses reminders and automatic downloads for that version until undone. Manual checks still show it.

Download Update verifies and caches a package for later. Automatic downloading is optional. Download and Install also saves the current project and asks for native confirmation. Finish active jobs before retrying. Keep the machine powered during installation and respond to Windows prompts. The passive NSIS installer should restart KaraFlow. Open View Update History to verify the installed version. A launch attempt alone never counts as success.

## Recovery

- For network failures, missing assets or rate limits, wait and retry Check for Updates. Cancel Download stops an active transfer. A retry starts from zero. Speed is an average and remaining time requires a known length.
- If space is low, free space on the profile, temporary and installation drives. The updater buffers the installer in memory.
- For a failed signature or unexpected URL, stop and contact the maintainer. Never run candidate.exe directly. A trusted Windows production installation additionally requires the configured Authenticode publisher.
- If installation does not restart the app, open KaraFlow manually. Check the actual version and history before retrying. If necessary reinstall a verified compatible installer from GitHub. Back up the profile first. There is no automatic rollback.
- Keep original media, exports, models and browser profiles backed up. Updates use the existing studio.karaoke.lyrics identity. The SQLite history migration only adds a table. Before any future destructive migration, close the app and back up the complete profile including database side files. Do not restore an older database over active work.
