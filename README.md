# KaraFlow AI

Open **AI Motion Studio** from the navigation rail to turn narration, scripts or authorized images into an editable motion storyboard. This development feature has a [setup and user guide](docs/MOTION_STUDIO.md), [synthetic speech demo](verification/motion/demo.mp4) and [Windows test report](verification/motion/REPORT.md).

<img src="public/karaflow.png" width="420" alt="KaraFlow">

[Windows release dashboard](https://tanvir-yzu.github.io/ai-karaoke-lyrics-studio/) | [Download the latest stable release](https://github.com/Tanvir-yzu/ai-karaoke-lyrics-studio/releases/latest)

Version 0.8.10 · Creator Studio development candidate. A Windows 11 desktop editor for synchronized multilingual videos. This is a development build. See [verification](TEST_REPORT.md) and [remaining work](IMPLEMENTATION_STATUS.md) before using it for production.

![Creator Studio running the original speech exercise](samples/studio.png)

Press **Ctrl+K** to open **AI Sync Doctor**. Inspect measured scores, compare translations, audition cues and review each proposed change. Use **Export Video** for mix analysis, encoder probes and multiple output sizes. **Social Media Publisher → Calendar** organizes local drafts and scheduled work.

Read the [Creator Studio guide](CREATOR_STUDIO.md), [architecture notes](CREATOR_ARCHITECTURE.md) and [verification report](TEST_REPORT.md). Back up your project database before testing. Opening this build migrates SQLite to version 5. Older builds refuse that schema.

[Watch the 1080 × 1920 speech demo](samples/Mandarin-practice.mp4). The audio is an original spoken Mandarin exercise synthesized locally with Windows Huihui. The snowy skyline is drawn in scripts/night.mjs. The two caption languages were entered manually in the native integration test. This example measures the editing and rendering path. It does not establish singing accuracy or cloud translation quality.

## Windows releases and integrity

**Maintainers** — With [automatic patch releases](GITHUB_ACTIONS.md) enabled, pushing to main authorizes a public release after CI. Use feature branches for work in progress and pull the generated version commit before the next push.

Open Settings → Application Updates for [signed updates and history](AUTO_UPDATE.md). Older installations need one manual installation after release. About shows Windows signature details and installed file checks. Development builds are unsigned. Local test certificates are untrusted. Production signing remains externally blocked. See [code signing](CODE_SIGNING.md), [release commands](RELEASE_PROCESS.md), [Windows security](WINDOWS_SECURITY.md), [CI setup](GITHUB_ACTIONS.md) and [signed updates](UPDATE_SECURITY.md).

## Social Media Publisher

Open **Social Media Publisher** or choose a route in **Export video**. Select the finished MP4, write or generate text, select accounts, then save a draft or prepare a queue entry. Review the video, account, rights and visibility before each transfer. Smart uses connected official APIs or manual browser assistance. Live API publishing still needs authorized testing.

See [installation](INSTALLATION.md), [publishing architecture](SOCIAL_PUBLISHER_ARCHITECTURE.md), [browser settings](BROWSER_COMPATIBILITY.md) and [API setup](SOCIAL_MEDIA_API.md).

## Start

Use the [Windows installer](WINDOWS_INSTALLER_GUIDE.md) or [build from source](BUILD_GUIDE.md). Import audio or a video, choose AI Model Manager, then AI Tools. Base and CPU INT8 are the initial settings. Disable optional alignment until you install its packages and weights. You can edit timed lyrics without weights. The default canvas is 1080 × 1920.

The [user guide](USER_GUIDE.md) covers editing, timing and rendering. Read [privacy](PRIVACY.md) before using cloud tools and [provider configuration](API_PROVIDER_GUIDE.md) to add a key. Run only trusted local media. Do not distribute this build without reviewing [third-party obligations](THIRD_PARTY_LICENSES.md).

## Verification artifacts

[Layered spoken example](samples/Layered-practice.mp4) · [Native verification capture](samples/verification.png) · [Performance observations](PERFORMANCE.md) · [Security review](SECURITY.md) · [Release gates](RELEASE_CHECKLIST.md)

The separate supplied song, stems, transcript and corrected project stay on this PC outside version control. No provider received the recording.
