# Working in Creator Studio

## Set up the workspace

Drag the dividers on either side of preview and above the timeline. A focused divider also accepts the arrow keys. Double-click restores its default. The menu icon expands the rail. The footer switches the navigation language and theme. Ctrl+K opens commands. Escape closes an open dialog. Open AI Model Manager for a measured device snapshot. The footer identifies the configured inference device.

## Review a lyric

1. Import an authorized recording and timed lyrics, or run local transcription. Download required models in AI Model Manager. WhisperX and Demucs require the optional packages. Mandarin alignment also needs verified Mandarin weights.
2. Open **AI Sync Doctor**. The waveform shares the main playhead. Select a time or a diagnosis to seek and use **Loop cue** to listen. A red measured score means the lowest available word probability or glyph score is below 55%. Grey indicates missing scores. A score is neither a singing quality grade nor a calibrated probability for the whole line.
3. Use **Issues only** or search across original text, displayed lyrics and translations. Check individual rows or choose **Select filtered**. With no checked rows, the selected cue is used. **Edit timing & text** opens the existing line, word and character controls.
4. Choose **WhisperX preview**, **Suggest Pinyin** or **Suggest timing repairs**. Inspect the change list in microseconds. Exclude unwanted entries and explicitly apply the remaining edits. Timing suggestions skip manually timed or locked lines. A repair can redistribute unlocked glyphs. Listen before accepting it.
5. Translation cells edit the project directly. For batch changes, select a target, search for the literal term and review replacements. Matching for replacement is case sensitive. Expand the target typography controls to adjust font, relative size, row spacing and alignment. The correction history keeps up to 200 approved proposal entries in the local project. Undo also reverts the corresponding history entry.

![Measured speech fixture in Sync Doctor](samples/doctor.png)

## Cut and export

The time button sets a master end in microseconds within the original soundtrack. Trim clips and cues first. Beat toggles a marker at the playhead. In **Layers**, Ctrl-click clips or mark a range at two playhead positions. Drag the selection or duplicate at the cursor. Drag a single clip into a free part of another unlocked lane of the same type. Ripple delete can be restricted to the grouped lanes. Ctrl+B splits, Ctrl+D duplicates, Ctrl+Z undoes and Ctrl+Y redoes. Left and right arrows step by one frame outside input fields.

Choose a safe guide in Settings. **Export Video** checks the prepared mix and available encoders. A short encoder probe can pass even when the final resolution fails. Select libx264 for CPU rendering after a successful probe. Render a short preview, then select the full sizes. Each output gets a unique MP4 file and its own folder prompt. Batch output stays local. Review failures in **History & Usage**. A retry uses current project edits and the stored output settings. Check earlier successful files before restarting a batch.

## Plan a post and recover work

Open Social Media Publisher and save a draft. Use **Calendar** to browse local dates and unscheduled work. The thumbnail designer saves a separate 1280 × 720 JPEG for manual attachment. Saving a JPEG or viewing a draft does not submit it. Review the destination, rights, privacy, schedule and account before any external action.

Open **My Projects** for earlier revisions or portable project relinking. If import stops, reselect the same files to reuse completed artifacts. **History & Usage → Preview unused mixes** checks references before offering removal. AI result clearing is separate and may cause a later paid request to be billed again. Always back up projects and prepared media before migration.