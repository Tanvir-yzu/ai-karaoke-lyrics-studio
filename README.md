# KaraFlow

<img src="public/karaflow.png" width="420" alt="KaraFlow">

Version 0.6.0 development build. A Windows 11 desktop editor for synchronized multilingual videos. This is a development build. See [verification](TEST_REPORT.md) and [remaining work](IMPLEMENTATION_STATUS.md) before using it for production.

![Frame from the speech demo](samples/frame.png)

[Watch the 1080 × 1920 speech demo](samples/Mandarin-practice.mp4). The audio is an original spoken Mandarin exercise synthesized locally with Windows Huihui. The snowy skyline is drawn in scripts/night.mjs. The two caption languages were entered manually in the native integration test. This example measures the editing and rendering path. It does not establish singing accuracy or cloud translation quality.

## Social Media Publisher

Open **Social Media Publisher** or choose a route in **Export video**. Select the finished MP4, write or generate text, select accounts, then save a draft or prepare a queue entry. Review the video, account, rights and visibility before each transfer. Smart uses manual browser assistance. Live API publishing still needs authorized testing.

See [installation](INSTALLATION.md), [publishing architecture](SOCIAL_PUBLISHER_ARCHITECTURE.md), [browser settings](BROWSER_COMPATIBILITY.md) and [API setup](SOCIAL_MEDIA_API.md).

## Start

Use the [Windows installer](WINDOWS_INSTALLER_GUIDE.md) or [build from source](BUILD_GUIDE.md). Import audio or a video, choose AI Model Manager, then AI Tools. Base and CPU INT8 are the initial settings. Disable optional alignment until you install its packages and weights. You can edit timed lyrics without weights. The default canvas is 1080 × 1920.

The [user guide](USER_GUIDE.md) covers editing, timing and rendering. Read [privacy](PRIVACY.md) before using cloud tools and [provider configuration](API_PROVIDER_GUIDE.md) to add a key. Run only trusted local media. Do not distribute this build without reviewing [third-party obligations](THIRD_PARTY_LICENSES.md).

## Verification artifacts

[Layered spoken example](samples/Layered-practice.mp4) · [Native verification capture](samples/verification.png) · [Performance observations](PERFORMANCE.md) · [Security review](SECURITY.md) · [Release gates](RELEASE_CHECKLIST.md)

The separate supplied song, stems, transcript and corrected project stay on this PC outside version control. No provider received the recording.
