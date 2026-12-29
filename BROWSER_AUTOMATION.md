# Smart publishing in 0.7.0

Choose a video, destination and account in Social Media Publisher. Existing Smart accounts without an API identity retain manual posting. Add a new Smart account to opt into official API publishing.

| Route | What KaraFlow does | What you control |
|---|---|---|
| Smart with official API checked, or API | Verifies the connected identity, reads the selected MP4, inserts reviewed metadata, monitors processing and checks readiness again at submission | Connect using [API setup](SOCIAL_MEDIA_API.md), approve a transfer and separately approve publication |
| Smart without a grant, or Assisted | Opens YouTube Studio, Facebook Reels creation or Instagram. Tracks the launched process for dedicated queue windows | Sign in, confirm identity, select the video, paste Copy post, wait for platform readiness and review before posting |
| System default | Opens the Windows HTTPS handler using its ordinary profile | Check account and session manually |

Chrome, Edge and managed Chromium each have a dedicated per-account directory. Open Browser to sign in or sign out. Keep passwords, MFA and challenges inside the official site. Disconnect leaves browser data in place. Check site reopens the destination after a crash. A process can exit after handing off to an existing browser, so the alert asks for review. Process health cannot establish login or publication. A restart clears stale watches.

No explicit remote form automation permission was established for these destinations. Playwright tests only an in-memory local file picker and multilingual textarea. No remote DOM access, automatic login detection, cookie reading, challenge handling or browser submission is enabled. Review [YouTube terms](https://www.youtube.com/static?template=terms), [Facebook terms](https://www.facebook.com/terms.php) and [Instagram terms](https://help.instagram.com/581066165581870) before deployment. Platform navigation can change.

For manual history, check the live post and account, enter the reference and confirm. User verified records are attestations. API read-back records require a separate provider lookup. See [queue recovery](PUBLISHING_QUEUE.md).
