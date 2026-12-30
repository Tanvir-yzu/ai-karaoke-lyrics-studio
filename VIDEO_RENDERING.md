# Local rendering

Canvas draws the background, cropped visual, subtitle, Pinyin, original text, translations and progress bar. A video source is explicitly sought for each export frame. Frames are sent as high-quality JPEG to FFmpeg over a pipe. The encoder muxes the 44.1 kHz stereo source proxy with AAC and a chosen video codec. Export may be slower than playback. Preview resolution and safe guides do not affect output.

The exporter overlaps video seeking, JPEG compression and ordered writes to FFmpeg. It queues at most three frames, or two for large canvases. CPU encoders use the veryfast preset, which can reduce compression efficiency at the same bitrate. Hardware encoders keep their existing settings. The panel counts frames delivered to FFmpeg. Its time estimate excludes final encoding, muxing and validation.

FFprobe checks both streams, dimensions, frame rate and duration tolerance before the temporary MP4 is renamed. A successful stream check is separate from visual inspection. ASS export writes karaoke tags for compatible players. It does not reproduce the entire custom layout. SRT, LRC and plain text also lose information. Use project saves to retain exact edits.
