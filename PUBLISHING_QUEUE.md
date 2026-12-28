# Publishing queue

Save draft or Prepare Upload snapshots each selected account separately. Review the destination, exact video, text, permissions and schedule per job. Priority orders the visible queue. Pause applies before transfer. One transfer is active at a time and continues while the dashboard is closed within the running app. No unattended queue drain runs.

- Assisted opens a site and waits for manual verification. An open browser never establishes publication.
- API checks the file and account, transfers after confirmation and polls processing. Use Check processing if still pending. Review & publish is a second approval. A private YouTube result means the requested private visibility was confirmed. Scheduled means the provider accepted a schedule. Verify the live result when due.
- Local time is stored as Unix seconds with the display zone. Missed queued reminders are paused at restart. Local reminders require a running app. A past time may publish immediately if approved. Cancel job only ends local tracking. Cancel native schedules on the platform.
- Measured progress distinguishes sent and acknowledged bytes. An inactive upload after 90 seconds is marked stalled and remains open. YouTube retries transport errors using server ranges. Stop locally terminates the worker and cannot recall transmitted bytes. On interruption check the platform before resolving Verification Required. Resume session needs a saved matching YouTube session. Meta requires manual investigation.
- Active and published jobs block the same digest for the same local account or matching API identity. Changing browser labels, removing history or cancelling local tracking may bypass this protection. Check remote state before requeueing. History and CSV/JSON exports contain personal data. Retention is manual.

