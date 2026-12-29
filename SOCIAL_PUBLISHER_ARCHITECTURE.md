# KaraFlow 0.7 publishing architecture

The publisher command accepts Smart accounts with a connected actor or manual browser accounts. The internal drain action is excluded from the IPC allowlist. The Tauri setup starts a native dispatcher after workspace locking and database recovery. The existing v4 jobs store approval, monitor and progress fields as JSON. Idempotent startup creates publisher_settings and the job event index. A per-job lease serializes controls and execution, while actor leases prevent concurrent operations for the same destination. Windows process watches report exit or handoff. A read-only processing loop stops for final review. [Queue details](PUBLISHING_QUEUE.md) and [browser limits](BROWSER_AUTOMATION.md).

---

# KaraFlow 0.6 publishing architecture

Open Social Media Publisher or select a publishing route from Export video. The renderer finishes and probes the MP4 before handing its recorded path to the dashboard. Export and Open uses the system browser. AI and API routes open preparation controls and require review.

- React owns composition, language and platform tabs, local presets, preview, account selection and history. Save drafts before closing. Multiple accounts on the same platform share one composition at enqueue time. Reuse a draft to customize another account separately.
- The Tauri publisher command resolves native file picks and export records. FFprobe checks streams and FFmpeg decodes a poster. Conversion writes a separate padded 30 fps copy. SHA-256 binds each job to the selected file. The Windows transfer holds a read handle denying writes.
- SQLite migration 004 adds media, account, job and event tables. Queue review and identity checks gate external actions. [Queue details](PUBLISHING_QUEUE.md).
- The isolated Python worker accepts one JSON-RPC request on stdin and returns progress and a final response on stdout. Rust supplies constrained paths, a restricted environment and operation-specific arguments. There is no general shell or exposed RPC server. OAuth temporarily listens on loopback.
- The text generator uses the existing provider gateway. [AI settings](AI_CONTENT_GENERATION.md), [browser behavior](BROWSER_AUTOMATION.md) and [API setup](SOCIAL_MEDIA_API.md).

External account verification, platform review and installer qualification are release gates. See [status](IMPLEMENTATION_STATUS.md).

