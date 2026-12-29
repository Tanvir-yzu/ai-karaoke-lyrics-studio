## 0.7.0 routes

Smart with Connect official API selected uses the account flows below. Media and metadata are sent only after transfer approval. Meta text combines caption, description and hashtags. Upload completion alone cannot enable Facebook submission. The client waits for video ready, Instagram FINISHED or YouTube processed with no contradictory processing state. Unsupported or unavailable signals can leave a job pending. Check directly on the platform.

After approval, YouTube and Instagram need a fresh read of the result for API-verified history. Scheduled YouTube releases can be checked when due. Facebook needs manual verification. No live acceptance or availability of a given Graph version, endpoint, field or permission has been established.

---

# Official API setup and limits

API mode requires your own authorized account and developer configuration. Choose a native JSON file from Add account. Protect the source file independently. Verify checks the remote identity. Reconnect requires the same identity. Revoke remote grants at the provider when needed.

## YouTube

Enable YouTube Data API v3 and register a Google Desktop client. Choose the downloaded installed-client JSON and sign in via [system browser OAuth with PKCE](https://developers.google.com/identity/protocols/oauth2/native-app). The requested scope is youtube.force-ssl. Channel discovery must return one channel. The client refreshes authorization and checks the account for each action.

The [resumable protocol](https://developers.google.com/youtube/v3/guides/using_resumable_upload_protocol) sends private videos in 8 MiB chunks. Title, caption, description, hashtags, tags and audience are sent on upload. Check processing before approving visibility or native public scheduling. Review [upload restrictions](https://developers.google.com/youtube/v3/docs/videos/insert) for unaudited projects and [Shorts eligibility](https://support.google.com/youtube/answer/15424877). The Short option checks square or vertical video up to 180 seconds. YouTube decides classification. Custom thumbnail selection is pending.

## Meta

Use JSON with string fields account_id and access_token provisioned externally by an authorized application. No app secret is required in KaraFlow. Reconnect when the token expires. Graph calls target v27.0. App review, correct account roles, scopes and valid tokens remain external prerequisites.

- [Facebook Page Reels](https://developers.facebook.com/documentation/video-api/guides/reels-publishing) use a Page token and appropriate pages_show_list, pages_read_engagement and pages_manage_posts grants. Local checks include 9 by 16, minimum 540 × 960, 24–60 fps and 3–90 seconds. A finish acknowledgement requires manual verification. Native scheduling uses a guard of more than 10 minutes and less than 29 days.
- [Instagram professional publishing](https://developers.facebook.com/documentation/instagram-platform/content-publishing) uses an authorized Facebook Login token for the linked professional account with instagram_basic, instagram_content_publish and applicable Page permissions. [Reel uploads](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media) use a container, binary upload, status polling and a separate media_publish request. Cover offset is in milliseconds. Local checks include 3–900 seconds, 23–60 fps and up to 300 MB. Wait for the local reminder to approve publication.

These are conservative client checks. Platform rules and eligibility can change. Other formats and personal accounts use Assisted. No live platform test has established acceptance of these requests.

