# Editor guide

1. Click Import or drag media onto the window. The first audio stream supplies the clock. Select a different visual or audio in Media Library. Long imports may take time to transcode. Cached WAV audio, thumbnails and video proxies live outside the originals.
2. Open AI Tools. Select source language, model and device. Transcribe locally, or choose Auto Generate for the enabled stages. Choose Alignment to run WhisperX or regenerate Pinyin separately. Saved transcription survives errors in later stages.
3. Click a lyric to seek. Double-click for text, translations, timing in seconds and locks. A line lock excludes it from translation and alignment. Character edits lock those corrections. Unlock them before replacing the text. Use the plus control to add a line or Subtitles to import LRC. Plain text matches existing transcription in order. Review unmatched lines.
4. Space toggles playback. Arrow keys step one frame. In Settings enable a playback loop on a selected line or preview guides. Drag a lyric block to move it, or drag the edges to scale its timing. Edits snap to 10 ms. Use scissors inside an unlocked line. Splitting requires new translations. Ctrl+Z and Ctrl+Y navigate history.
5. Choose targets and style in Translation. Use API Management for credentials. Review each outbound request. Manually entered translations on unlocked lines can be replaced by regeneration.
6. Long lyrics and translations wrap automatically. Pinyin follows each character. For larger captions, reduce the number of visible rows or video height. If your footage already contains captions, turn off In-video subtitles under Subtitles to avoid duplicating them. Select Templates, Style, Layout and Karaoke to customize the composition. Set the export resolution to change aspect ratio. The video fills the top area with center cropping. Shorter video loops. The original audio mix is used for export regardless of stem preview.
7. Ctrl+S saves locally. Open My Projects to recover an earlier snapshot as a copy. The latest ten earlier versions are retained. File deletion in My Projects removes that project's revisions. Cached media is retained.
8. Export Video opens encoding options. Test encoders on the current hardware or keep libx264. Choose a destination directory. The output gets a unique name. History & Usage shows the validated path. Keep the window open while encoding.

If playback fails, import the source again. If GPU inference fails, use CPU INT8. If you see a model lookup failure, verify that the correct weights and optional packages exist. A new media selection can change the timeline duration. Check all timings before export.

## Editing in 0.2

- Select Layers above the timeline. Add a background, an overlay or an audio clip. Use the clip body to move it and edges to trim. The layer order affects drawing. Splitting, duplication, visibility, locking, height and ripple controls change project data. The main audio sets project duration. With audio layers present, add the original soundtrack as a layer if you want to hear it alongside stems. Avoid clipping when combining tracks.
- Open a lyric, drag character boundaries on the waveform or set times numerically. Tap successive starts during playback. Loop the selected line or slow playback and step frames for fine adjustments. Use Estimate unlocked for gaps between locks. Check word times separately. Unlock corrections deliberately before regeneration. Only one selected line can be realigned at a time.
- The ten presets are starting styles. Select target languages separately for bilingual or trilingual layouts. Save and exchange custom styles from Templates. Check small screens and overlay placement before a long render.
- Under My Projects, expand Portable projects and relinking. Export .akls with prepared media for another PC. Without media use Check media and Relink. Accept a changed source only after checking duration. Review stem availability and rerun separation if needed. Import makes a new project. External raw files and provider settings are excluded.
- History & Usage lists jobs and selected retry actions. A retry uses current settings. After an interruption reopen your project first. Review billing before repeating a cloud request. If a local transcript shows excessive repetition, try the offered local retry or use the original mix. Review text and pronunciation before relying on alignment.

## Independent timing and audio in 0.3

Open Layers above the timeline. Add Chinese lyrics, Pinyin, Bengali or English timing to give each channel a separate source clock. Language lanes reference the text in Edit Lyrics & Translation. Enable a language and populate its translations before adding that lane. Trim the ends or split at a pause, then move the resulting clips. Uncovered time is blank for that channel. Removing its last clip restores the automatic timing. Main visual clips override the base visual until all main clips are removed. Audio clips continue to replace the base mix. Use the original audio clip alongside stems if desired.

With a layer selected use Ctrl+B to split, Ctrl+D to duplicate, Delete to remove, Ctrl+Z to undo and Ctrl+Y to redo. Adjacent split clips share their lane controls. A duplicate uses the next free adjacent space when available, otherwise a new lane. Use the arrow buttons to reorder lanes. Draw order respects the distinction between backgrounds, main video, caption layout and overlays. Snap targets the playhead, zero and neighboring boundaries within six screen pixels. Ripple shifts later unlocked clips across extra lanes. It does not shorten the master soundtrack.

In the lyric editor choose a character and enter a signed millisecond offset. A shift can shorten adjacent unlocked characters. Select the last character with Through to realign a consecutive unlocked Mandarin span using the neighboring boundaries. Apply edits commits the result. Undo restores the prior document. Inspect timing by ear before relying on it.

History & Usage shows result cache size and retry actions. Clear results only if you accept possible new provider charges. Interrupted jobs are recorded on next launch. Retry rechecks the source and warns if the saved document changed. Reopen the original project before retrying. Download retries use the recorded model size. Jobs do not silently resend content.

## KaraFlow 0.4.0 development build

Open Social Media Importer or Media Library > Import from URL. Paste a permitted HTTPS link. Select the matching site or leave automatic detection enabled. Confirm your rights, analyze, choose streams, quality, output, style and canvas. Direct files may omit preview details when metadata is stored near the end.

Open Automation and saving to enable transcription, alignment, Pinyin or cloud translation. Existing lyrics are preserved. For a separate composition, use Downloads > New project. Video only skips audio extraction. Add an audio source before lyric processing or final export. Choose a destination or check the verified downloader in Settings. Retry requires the original URL after reopening the panel. Removing history keeps the downloaded files.
