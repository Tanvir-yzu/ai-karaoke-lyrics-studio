# Local rendering

New projects use Auto. It picks the first encoder that passed the local probe in this order ? NVIDIA NVENC, Intel Quick Sync, AMD AMF, libx264, libx265. Existing projects retain their saved preference. Select Auto in Export Quality Center to use detection on an older project.

With NVIDIA selected, choose P1 for speed, P2 for fast export (default), P4 for balance or P6 for detail. CPU encoders use veryfast. Faster presets may reduce detail at a fixed bitrate. FFmpeg receives ordered JPEG frames with at most three in flight, or two for large canvases.

**Direct GPU ? H.264** is a separate export option on supported WebView2 systems. WebCodecs requests hardware encoding and passes H.264 packets directly to FFmpeg without JPEG conversion. Windows and WebView2 choose the adapter. NVENC presets apply only to the FFmpeg encoder. If the direct encoder fails, retry with Auto. Incomplete or reordered packets stop the export.

For supported main MP4 video, the exporter reads the H.264 sample index and decodes sequentially with a hardware preference. Unsupported media or decoder errors fall back to seeking. Canvas reuses static background patterns and unchanged lyric layers within one export. Scrolling, animated fills and fades bypass the lyric cache while moving.

Preview resolution and safe guides do not affect output. The panel counts frames delivered to FFmpeg. Its time estimate excludes final encoding, muxing and validation. FFmpeg muxes the video and 44.1 kHz stereo mix with AAC.

FFprobe checks both streams, dimensions, frame rate and duration tolerance before the temporary MP4 is renamed. A successful stream check is separate from visual inspection. ASS export writes karaoke tags for compatible players. It does not reproduce the entire custom layout. SRT, LRC and plain text also lose information. Use project saves to retain exact edits.
