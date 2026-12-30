# Browser publishing

Choose a video, destination and account in Social Media Publisher. Existing Smart accounts without an API identity retain manual posting. Add a new Smart account to opt into official API publishing.

| Route | What KaraFlow does | What you control |
|---|---|---|
| Browser Automation | Uses a visible dedicated profile to attach the video, fill supported fields and ask before submission | Sign in, check the destination, approve transfer, set audience and visibility, and review the final post |
| Smart with official API checked, or API | Verifies the connected identity, reads the selected MP4, inserts reviewed metadata, monitors processing and checks readiness again at submission | Connect using [API setup](SOCIAL_MEDIA_API.md), approve a transfer and separately approve publication |
| Smart without a grant, or Assisted | Opens YouTube Studio, Facebook Reels creation or Instagram. Tracks the launched process for dedicated queue windows | Sign in, confirm identity, select the video, paste Copy post, wait for platform readiness and review before posting |
| System default | Opens the Windows HTTPS handler using its ordinary profile | Check account and session manually |

Chrome, Brave, Edge and managed Chromium each have a dedicated per-account directory. Open Browser to sign in or sign out. Keep passwords, MFA and challenges inside the official site. Disconnect leaves browser data in place. Check site reopens the destination after a crash. A process can exit after handing off to an existing browser, so the alert asks for review. Process health cannot establish login or publication. A restart clears stale watches.

## Browser Automation setup

1. In Compose, choose the platform and add an account with **Browser Automation** and Chrome, Brave, Edge or installed Chromium. Existing accounts keep their original mode.
2. Use **Open Browser** to sign in. Check the channel or Page, use English site controls and close that profile’s windows.
3. Select the finished MP4 and account. Review the text, click **Prepare Upload**, then **Queue → Start browser upload**. A future reminder must be due or cleared.
4. Check the identity in the opened browser. The label is local. Approving transfer lets the website receive the file immediately. KaraFlow fills the YouTube title and combines caption, description and hashtags in the description or Reel caption.
5. Review the fields and complete site prompts, including audience, visibility and YouTube wizard steps. The settings in Compose do not enforce browser visibility. When a supported final button is available, a second confirmation allows one click. Declining leaves the form open.
6. Wait for the site to finish before closing the tab. Check the live result and enter the verified post link or ID in Queue. Stopping locally cannot undo a transfer. Check existing drafts and posts before retrying.

Site layouts can change. If automation pauses, check the queue message and complete the form manually. Offline Chrome, Brave and Edge fixtures in `tests/browser_forms.py` exercise the three editors. Live upload and submission remain unverified. Use automation only where permitted. Review [YouTube terms](https://www.youtube.com/static?template=terms), [Facebook terms](https://www.facebook.com/terms.php) and [Instagram terms](https://help.instagram.com/581066165581870).

For manual history, check the live post and account, enter the reference and confirm. User verified records are attestations. API read-back records require a separate provider lookup. See [queue recovery](PUBLISHING_QUEUE.md).
