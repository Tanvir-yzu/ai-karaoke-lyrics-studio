# MASTER DEVELOPMENT PROMPT

## AI KARAOKE LYRICS STUDIO

### Local AI + Cloud API Hybrid Edition

### Production-Oriented Windows Desktop Application

---

# 1. ROLE AND PROJECT OBJECTIVE

Act as a senior software architect, Rust engineer, Python AI engineer, React developer, TypeScript engineer, multimedia processing engineer, machine learning integration specialist, cloud API integration specialist, UI/UX designer, security engineer, QA engineer, and Windows desktop application developer.

Build a complete, production-oriented Windows desktop application named **AI Karaoke Lyrics Studio**.

The application must automatically transform songs and music videos into professional multilingual karaoke lyrics videos suitable for:

- Facebook Reels
- TikTok
- YouTube Shorts
- Instagram Reels
- YouTube videos
- Chinese language-learning content
- Multilingual educational videos
- Music lyrics videos

Use the supplied dashboard reference image as the primary visual design reference.

The application must combine local speech recognition and audio alignment with cloud-based AI translation.

The primary transcription engine must be Local Faster-Whisper.

The primary acoustic alignment engine must be WhisperX or its compatible language-specific alignment models.

OpenAI Audio Transcription API must be available as an optional cloud fallback.

DeepSeek, Google Gemini, and OpenAI APIs must provide cloud-based translation and optional lyrics intelligence.

Pinyin generation, karaoke synchronization, timeline editing, video composition, and video rendering must operate locally.

Do not require Ollama or Qwen.

Build an actual working desktop application, not a UI demonstration.

---

# 2. NON-NEGOTIABLE DEVELOPMENT RULES

Follow these rules throughout development:

- No dummy features.
- No fake API integrations.
- No simulated AI processing in production.
- No hardcoded transcription results.
- No hardcoded translation results.
- No fabricated timestamps.
- No fake alignment confidence.
- No fake progress indicators.
- No nonfunctional buttons presented as completed features.
- No fake GPU acceleration.
- No fabricated benchmark results.
- No hardcoded API keys.
- No mandatory Ollama installation.
- No mandatory Qwen installation.
- No local large language models for translation.
- No unnecessary dependencies.
- No silent error handling.
- No destructive changes to existing working code.
- No claiming completion without verification.

Mock services are permitted only in automated tests and explicitly labeled development environments.

If a feature requires unavailable hardware, credentials, models, dependencies, or external services, report the exact blocker.

Do not replace real functionality with simulated functionality.

Preserve existing user modifications.

Use maintained and compatible dependencies.

Commit dependency lockfiles.

---

# 3. REQUIRED TECHNOLOGY STACK

## 3.1 Frontend

Use:

- React
- TypeScript with strict mode
- Vite
- Tailwind CSS
- shadcn/ui
- Lucide Icons
- Zustand
- Canvas or WebGL
- Web Audio API where appropriate
- Virtualized timeline rendering

## 3.2 Desktop Framework

Use:

- Tauri 2
- Rust
- Windows WebView2

## 3.3 Rust Backend

Use Rust for:

- Application lifecycle management
- Native filesystem operations
- Secure IPC
- SQLite database operations
- Project management
- Python sidecar management
- Cloud API communication
- Secure credential storage
- Background job management
- FFmpeg process management
- Hardware capability detection
- Export task management
- Cache management
- Application updates
- Error handling
- Security

Recommended libraries, subject to compatibility verification:

- Tokio
- Reqwest
- Serde
- Serde JSON
- SQLx or Rusqlite
- Thiserror
- Tracing
- UUID
- OS-backed credential storage library

## 3.4 Python AI Engine

Use:

- Faster-Whisper
- CTranslate2
- WhisperX
- Compatible language-specific acoustic alignment models
- Pypinyin
- Optional Demucs
- NumPy
- RapidFuzz
- PyTorch and Torchaudio only where required
- Appropriate Unicode processing libraries

Use compatible Python versions based on verified dependency requirements.

Do not assume that the latest Python version is compatible with every AI dependency.

## 3.5 Cloud AI Providers

Audio transcription:

- OpenAI Audio Transcription API as optional fallback.

Translation:

- DeepSeek API
- Google Gemini API
- OpenAI API
- Configurable OpenAI-compatible endpoints

## 3.6 Multimedia Engine

Use:

- FFmpeg
- FFprobe
- libass
- ASS subtitles
- Deterministic custom composition renderer
- Hardware-accelerated encoding where available

## 3.7 Database

Use SQLite with versioned migrations.

## 3.8 Windows Packaging

Use:

- Tauri Bundler
- NSIS installer
- MSI where supported
- Managed Python sidecar runtime
- Optional AI dependency packages
- Optional model downloads

---

# 4. SYSTEM ARCHITECTURE

Implement the following architecture:

    React + TypeScript Frontend
                 |
           Secure Tauri IPC
                 |
         Rust Application Core
                 |
       +---------+----------+
       |         |          |
    Local AI   Cloud AI   SQLite
    Sidecar    Gateway    Database
       |         |
       |         +-- DeepSeek Translation
       |         +-- Gemini Translation
       |         +-- OpenAI Translation
       |         +-- OpenAI Transcription
       |
       +-- Faster-Whisper
       +-- CTranslate2
       +-- WhisperX Alignment
       +-- Pypinyin
       +-- Optional Demucs
       +-- Model Manager
                 |
       Canonical Lyrics Timeline
                 |
       Karaoke Composition Engine
                 |
         Preview + FFmpeg Export
                 |
            GPU / CPU Encoder
                 |
           Final Karaoke Video

Use a versioned structured IPC protocol between Rust and Python.

Prefer JSON-RPC or newline-delimited JSON over standard input/output.

Do not expose an unauthenticated local HTTP server.

Cloud API credentials must remain in the trusted backend.

The frontend must not receive stored plaintext credentials.

Do not require a separate backend server for normal personal desktop use.

---

# 5. REPOSITORY STRUCTURE

Create a modular repository:

    ai-karaoke-lyrics-studio/
      src/
        components/
        layouts/
        pages/
        features/
          dashboard/
          projects/
          media/
          transcription/
          alignment/
          lyrics/
          pinyin/
          translation/
          karaoke/
          timeline/
          preview/
          templates/
          export/
          model-manager/
          api-management/
          settings/
        hooks/
        stores/
        services/
        types/
        utils/
        styles/

      src-tauri/
        src/
          commands/
          database/
          projects/
          api/
            providers/
              openai/
              deepseek/
              gemini/
              compatible/
            gateway/
            usage/
            validation/
          security/
          credentials/
          sidecar/
          media/
          jobs/
          hardware/
          models/
          export/
          errors/
        capabilities/
        migrations/
        resources/
        Cargo.toml
        tauri.conf.json

      ai-engine/
        transcription/
          faster_whisper/
          cloud_fallback/
        alignment/
          whisperx/
          text_alignment/
        vocal_separation/
        pinyin/
        normalization/
        model_manager/
        hardware/
        workers/
        protocol/
        tests/
        requirements-core.lock
        requirements-alignment.lock
        requirements-demucs.lock

      media-engine/
        composition/
        subtitles/
        rendering/
        encoding/
        presets/

      templates/
      assets/
        fonts/
        icons/
        images/

      tests/
        integration/
        e2e/
        fixtures/

      scripts/
      installer/
      docs/

      README.md
      ARCHITECTURE.md
      DEVELOPMENT_PLAN.md
      IMPLEMENTATION_STATUS.md
      NEXT_STEPS.md
      SECURITY.md
      CHANGELOG.md

Adjust this structure only when technically justified.

Document significant architectural changes.

---

# 6. PROFESSIONAL DASHBOARD UI

Follow the supplied dashboard reference image closely.

Create a premium desktop video editing interface.

Do not copy proprietary branding or copyrighted interface assets.

## 6.1 Design System

Use:

- Modern dark theme
- Purple primary accent
- Professional typography
- Consistent spacing
- Rounded panels
- Subtle borders
- Smooth lightweight transitions
- Resizable panels
- Accessible contrast
- Windows DPI scaling
- Keyboard navigation
- Optional light theme

Suggested colors:

- Main background: #0F1117
- Panel background: #171923
- Elevated surface: #20232F
- Border: #303442
- Primary accent: #8B5CF6
- Primary hover: #A78BFA
- Success: #22C55E
- Warning: #F59E0B
- Error: #EF4444
- Primary text: #F8FAFC
- Secondary text: #94A3B8

## 6.2 Main Workspace

The main workspace must contain:

- Top application toolbar
- Left navigation sidebar
- Media and lyrics editing panel
- Central video preview
- Right inspector panel
- Bottom multitrack timeline

## 6.3 Top Toolbar

Include:

- Application logo
- Application name
- Editable project name
- Project save status
- New project
- Open project
- Save project
- Undo
- Redo
- Export video
- Native window controls

## 6.4 Left Navigation

Include functional pages:

- Dashboard
- New Project
- My Projects
- Media Library
- Templates
- AI Tools
- AI Model Manager
- API Management
- Export History
- Settings
- Help
- About

## 6.5 Media Panel

Include:

- Audio import
- Video import
- Image import
- Drag-and-drop support
- Media thumbnails
- Audio waveform
- Duration
- Resolution
- File format
- Replace media
- Remove media
- Search
- Sorting

## 6.6 Lyrics Panel

Include:

- AI-generated lyrics
- Original lyrics
- Pinyin
- Translations
- Start and end timestamps
- Alignment confidence when available
- Timing provenance
- Manual correction indicators
- Edit lyrics
- Add or delete lines
- Split and merge lines
- Re-align selected lines
- Regenerate selected translations

## 6.7 Center Preview

Include:

- Actual video composition
- Play and pause
- Seek
- Volume control
- Playback speed
- Fullscreen
- Frame stepping
- Aspect ratio selection
- Preview quality selection
- Safe-area guides
- Real-time karaoke highlighting

## 6.8 Right Inspector

Create tabs:

- AI Transcription
- AI Translation
- Alignment
- Style
- Karaoke
- Subtitles
- Layout
- Export

All controls must update actual project state.

## 6.9 Bottom Timeline

Create tracks for:

- Main video
- Background media
- Original audio
- Isolated vocals
- Instrumental audio
- Original lyrics
- Pinyin
- Translation
- Overlays

Only display optional tracks when relevant.

Implement a real editable timeline.

---

# 7. MEDIA IMPORT AND PROJECT MANAGEMENT

Support common media formats when supported by the selected FFmpeg build.

Audio:

- MP3
- WAV
- FLAC
- AAC
- M4A
- OGG

Video:

- MP4
- MOV
- MKV
- WebM
- AVI

Images:

- PNG
- JPEG
- WebP

Use FFprobe to retrieve:

- Duration
- Resolution
- Frame rate
- Codec
- Bitrate
- Audio channels
- Sample rate
- File size

Implement:

- Drag-and-drop import
- Create project
- Open project
- Save project
- Save As
- Duplicate project
- Rename project
- Delete project with confirmation
- Recent projects
- Autosave
- Crash recovery
- Missing media relinking
- Portable project archive
- Export history

Never modify original imported media files.

Use safe project-specific working directories.

---

# 8. COMPLETE AUTOMATIC PROCESSING PIPELINE

Implement the following workflow:

1. Import a song or music video.
2. Validate media using FFprobe.
3. Extract audio using FFmpeg.
4. Optionally separate vocals using Demucs.
5. Select the local Faster-Whisper model.
6. Detect the source language.
7. Transcribe the song locally.
8. Obtain segment and word timestamps.
9. Optionally replace transcription with supplied lyrics.
10. Perform WhisperX acoustic alignment where supported.
11. Refine word and character timing.
12. Generate Mandarin Pinyin.
13. Translate lyrics using the selected cloud API.
14. Generate editable karaoke composition data.
15. Load the multitrack timeline.
16. Display synchronized video preview.
17. Allow manual correction and customization.
18. Render the final video locally.
19. Validate the exported MP4.

Provide a one-click Auto Generate workflow and individual processing controls.

Implement:

- Background processing
- Actual progress events
- Cancellation
- Retry
- Intermediate caching
- Partial-result recovery
- Selected-segment reprocessing
- CPU fallback
- GPU selection
- Error recovery

Do not restart the entire pipeline when only translation or styling changes.

Use dependency-aware processing stages and cache invalidation.

---

# 9. LOCAL FASTER-WHISPER TRANSCRIPTION ENGINE

Faster-Whisper must be the primary transcription engine.

Use CTranslate2 for efficient local inference.

## 9.1 Supported Models

Support compatible versions of:

- Tiny
- Base
- Small
- Medium
- Large-v2
- Large-v3
- Large-v3 Turbo

Use a verified model registry.

Do not display unsupported models as available.

Do not hardcode model download sizes without verifying actual artifacts.

## 9.2 Model Recommendations

Provide hardware-dependent recommendations.

Suggested profiles:

- Low-resource PC: Tiny, Base, or Small
- Balanced PC: Small or Medium
- Higher-performance PC: Large-v3 or Large-v3 Turbo

For Mandarin songs, recommend testing multilingual Large-v3 and Large-v3 Turbo when hardware permits.

Do not guarantee that a larger model always produces better song transcription.

## 9.3 Inference Settings

Support compatible settings for:

- Device selection
- Compute type
- Beam size
- Language selection
- Automatic language detection
- Initial prompt
- Word timestamps
- Temperature
- Voice activity detection
- Chunk size
- Batch size where supported

Expose advanced settings without overwhelming ordinary users.

Use safe defaults.

## 9.4 CPU Mode

Support CPU inference.

Use compatible quantization options such as INT8 where supported.

Allow configurable CPU thread usage.

Do not freeze the frontend during inference.

## 9.5 NVIDIA GPU Mode

Support CUDA acceleration through compatible CTranslate2 builds.

Detect actual CUDA and runtime compatibility.

Support appropriate compute types such as FP16 or INT8 variants when available.

Handle GPU out-of-memory errors.

Offer a smaller model, lower batch size, or CPU fallback.

## 9.6 Singing-Specific Behavior

Speech recognition models may perform poorly on:

- Background music
- Singing
- Long sustained notes
- Vocal effects
- Multiple singers
- Repeated choruses
- Instrumental sections

Provide manual correction and imported lyrics as first-class alternatives.

Make voice activity detection configurable because aggressive filtering may remove quiet or sustained singing.

Preserve original transcription results separately from corrected lyrics.

Do not claim guaranteed transcription accuracy.

---

# 10. OPTIONAL OPENAI CLOUD TRANSCRIPTION FALLBACK

Implement a real OpenAI Audio Transcription API adapter.

Local Faster-Whisper must remain the default.

Transcription modes:

- Local Faster-Whisper
- OpenAI Cloud API
- Local with authorized cloud fallback

Use current official OpenAI API documentation.

Implement a model capability registry covering:

- Supported audio formats
- Supported response formats
- Segment timestamps
- Word timestamps
- File size limits
- Duration limits
- Language parameters

Do not assume all transcription models support word-level timestamps.

Do not request unsupported parameters.

For long audio:

- Split into suitable chunks.
- Preserve source time offsets.
- Use overlapping chunks where appropriate.
- Reconcile duplicate transcription.
- Merge timestamps.
- Cache successful chunks.
- Retry failed chunks only when safe.

Never fabricate timestamps from plain transcription text.

If the selected cloud model does not provide suitable timestamps, use local acoustic alignment when available or require manual timing.

Require user consent before uploading audio.

Never automatically upload private media because local transcription fails.

Display estimated cost when reliable pricing information is available.

---

# 11. OPTIONAL DEMUCS VOCAL SEPARATION

Integrate Demucs as an optional local processing module.

Do not make Demucs mandatory for application startup or ordinary editing.

Provide:

- Enable or disable vocal separation
- Compatible model selection
- CPU processing
- Supported NVIDIA GPU processing
- Original audio preview
- Isolated vocal preview
- Instrumental preview
- Progress reporting
- Cancellation
- Result caching

Use isolated vocals for transcription and alignment when selected.

Preserve original audio as the default final video audio track.

Keep the source audio unchanged.

Manage Demucs dependencies separately if required to avoid conflicts with WhisperX or Faster-Whisper.

Verify model licenses and dependency compatibility.

If Demucs is unavailable, continue with original audio.

Do not simulate vocal separation.

---

# 12. WHISPERX ACOUSTIC ALIGNMENT ENGINE

WhisperX must be the primary acoustic alignment integration.

Use compatible language-specific alignment models.

The alignment engine must support:

- Segment alignment
- Word alignment
- Character alignment where supported
- Transcript-to-audio alignment
- Corrected lyrics alignment
- Confidence information where available
- Repeated lyrics
- Long vocal notes
- Instrumental gaps
- Manual correction preservation

Use Faster-Whisper transcription output as input to the alignment stage.

Avoid performing redundant transcription when compatible existing segments can be reused.

## 12.1 Mandarin Alignment

Prioritize Mandarin Chinese support.

Verify the selected alignment model supports Mandarin and the required character inventory.

Handle:

- Simplified Chinese
- Traditional Chinese where supported
- Chinese punctuation
- Mixed Chinese and English lyrics
- Repeated characters
- Unknown characters
- Unsupported tokens

Preserve original display text separately from normalized alignment text.

## 12.2 User-Supplied Lyrics Alignment

Allow users to import official or manually corrected lyrics.

Use monotonic sequence matching to map supplied lyrics to transcription segments.

Then apply acoustic alignment within suitable audio regions.

Do not assume an arbitrary full-song text can be aligned accurately without segment boundaries.

Provide a review workflow for unmatched lyrics.

## 12.3 Alignment Fallback

If WhisperX cannot align a token:

1. Preserve available acoustic timing.
2. Preserve Faster-Whisper word timestamps.
3. Attempt monotonic text alignment.
4. Estimate subdivisions only when necessary.
5. Mark estimated timing explicitly.
6. Allow manual correction.

Never describe estimated character subdivisions as verified acoustic alignment.

Never invent alignment confidence.

---

# 13. CANONICAL TIMING MODEL

Use a shared integer timebase, preferably integer microseconds.

All timestamps must refer to the project timeline.

Preserve source-media offsets separately.

Each timed character or grapheme must contain:

- Unique ID
- Parent line ID
- Parent word ID where applicable
- Original text
- Display text
- Pinyin
- Start time
- End time
- Timing source
- Confidence when available
- Manual correction status
- Locked status

Timing sources must distinguish:

- Acoustic character alignment
- Acoustic word alignment
- Faster-Whisper word timestamp
- Provider-supplied timestamp
- Text-aligned timestamp
- Estimated subdivision
- Manually corrected timestamp

Validate:

- Nonnegative start times
- Positive durations
- Project duration boundaries
- Valid parent relationships
- Monotonic timing where required
- Intentional versus unintended overlaps

Do not discard locked manual corrections during AI regeneration.

---

# 14. CHARACTER-LEVEL KARAOKE ENGINE

This is the most important feature.

Implement actual audio-synchronized karaoke highlighting.

For Mandarin Chinese:

- Highlight individual Hanzi characters.
- Highlight associated Pinyin simultaneously.
- Support repeated characters.
- Support repeated choruses.
- Support instrumental gaps.
- Support sustained notes.
- Support overlapping lyric layers.
- Preserve stable text positioning.

## 14.1 Highlighting States

Support:

- Upcoming
- Active
- Completed
- Inactive

Allow separate colors for every state.

## 14.2 Highlighting Modes

Implement:

- Character-by-character color change
- Word-by-word color change
- Progressive karaoke fill
- Background highlight
- Rounded highlight box
- Outline highlight
- Underline highlight
- Glow effect
- Active line highlight
- Completed word color
- Smooth color transitions

## 14.3 Synchronization Rules

Use the actual media playback clock as the primary synchronization source.

Do not advance lyrics using an independent JavaScript timer.

Correctly handle:

- Play
- Pause
- Resume
- Seek
- Frame stepping
- Playback speed changes
- Audio buffering
- End of media
- Timeline edits

Calculate active characters from canonical timestamps.

Use deterministic animation rules.

Preview and export must use equivalent timing and composition behavior.

## 14.4 Automatic Scrolling

Implement:

- Current-line positioning
- Upcoming-line visibility
- Smooth scrolling
- Configurable scroll duration
- Configurable number of visible lines
- Optional previous-line visibility
- Automatic scrolling enable or disable

Scrolling must remain synchronized after seeking.

Do not let highlighting change text layout dimensions.

---

# 15. PINYIN GENERATION ENGINE

Integrate Pypinyin locally.

Support:

- Tone marks
- Tone numbers
- Plain Pinyin
- Character-aligned Pinyin
- Word-grouped Pinyin
- Simplified Chinese
- Traditional Chinese where supported
- Phrase-aware pronunciation
- Custom pronunciation dictionaries
- Manual Pinyin correction

Handle polyphonic Chinese characters using phrase-aware rules.

Allow optional AI-assisted Pinyin correction through:

- DeepSeek
- Gemini
- OpenAI

Validate returned Pinyin against original character mappings.

Do not silently overwrite manually corrected Pinyin.

Render Pinyin directly above the corresponding Chinese character or word.

Highlight associated Pinyin simultaneously with Chinese lyrics.

Pinyin generation must work without internet access.

---

# 16. CLOUD AI TRANSLATION ENGINE

Use a provider-independent translation architecture.

Do not use Ollama, Qwen, or other local large language models for translation.

Implement real integrations for:

## DeepSeek API

- Secure API key configuration
- Model selection
- Actual translation requests
- Connection testing
- Structured error handling
- Usage tracking where available

## Google Gemini API

- Secure API key configuration
- Model selection
- Actual translation requests
- Connection testing
- Structured error handling
- Usage tracking where available

## OpenAI API

- Secure API key configuration
- Model selection
- Actual translation requests
- Connection testing
- Structured error handling
- Usage tracking where available

## OpenAI-Compatible API

- Configurable base URL
- Model identifier
- API key
- Capability configuration
- Connection testing
- Actual translation requests

Use current official provider documentation.

Do not assume all providers support identical request parameters or structured output formats.

Do not hardcode obsolete model identifiers.

---

# 17. TRANSLATION LANGUAGES AND MODES

Initial target languages:

- Bengali
- English
- Hindi
- Urdu
- Vietnamese
- Japanese
- Korean
- Arabic
- Spanish
- French
- German
- Indonesian
- Thai
- Russian
- Chinese
- Portuguese
- Turkish
- Malay

Allow multiple target languages per project.

Default source language:

- Mandarin Chinese, with automatic detection and manual override.

Default target languages:

- Bengali
- English

Allow users to change these defaults.

## Translation Modes

Implement:

- Natural translation
- Literal translation
- Emotional song translation
- Poetic translation
- Educational translation
- Word-by-word glossary
- Simple-language translation
- Custom user instructions

Translate using neighboring lyric lines and song context.

Preserve:

- Original line IDs
- Original line order
- Original timestamps
- Repeated lyrics
- User-locked translations

Do not generate unrelated lyrics.

Do not silently merge or remove lines.

Do not treat translated words as acoustically synchronized target-language singing.

Store word-by-word glossaries separately from line translations.

## Structured Translation Output

Validate:

- Source line ID
- Source text
- Target language
- Translated text
- Optional glossary
- Optional translation notes

Handle missing, duplicated, or unexpected lines.

Retry invalid segments without retranslating successful segments unnecessarily.

---

# 18. AI PROVIDER SELECTION AND FALLBACK

Provide:

- Manual provider selection
- User-configured automatic selection
- Preferred provider
- User-defined fallback order
- Estimated cost preference where reliable
- Response speed preference based on actual measurements

Suggested default configuration:

- Transcription: Local Faster-Whisper
- Alignment: Local WhisperX
- Translation: User-selected provider
- Optional cloud transcription: OpenAI

Never send data to another provider without authorized fallback settings.

Never send the same request to multiple paid providers without user approval.

Do not claim one provider is more accurate, faster, or cheaper without supporting evidence.

---

# 19. API MANAGEMENT DASHBOARD

Create a dedicated API Management page.

Provider cards:

- OpenAI
- DeepSeek
- Google Gemini
- OpenAI-Compatible

Each card must include:

- Provider name
- Configuration status
- API key entry
- Masked saved-key indicator
- Model selection
- Base URL where applicable
- Test connection
- Save configuration
- Remove credentials
- Last successful connection
- Last error
- Usage information where available

Provider states:

- Not configured
- Configured
- Testing
- Connected
- Authentication failed
- Rate limited
- Network unavailable
- Service unavailable

Use real connection tests.

Do not display fake connected states.

Warn users when a connection test may incur API charges.

---

# 20. SECURE API KEY MANAGEMENT

Store credentials using Windows Credential Manager or another suitable operating-system-backed credential storage mechanism.

Never store API keys in:

- Plaintext SQLite
- Project files
- Frontend local storage
- Session storage
- Git repositories
- Application logs
- Exported archives
- Crash reports

Keep provider API requests in the trusted Rust backend.

The frontend may temporarily accept a newly entered key for secure submission but must never retrieve saved plaintext keys.

Implement:

- Add key
- Update key
- Delete key
- Test key
- Masked display
- Secure retrieval
- Log redaction

Validate custom API endpoints.

Require HTTPS for remote endpoints except explicitly authorized development configurations.

Never send one provider's credentials to another provider's endpoint.

---

# 21. API USAGE AND COST MANAGEMENT

Track:

- Provider
- Model
- Request type
- Request count
- Audio duration submitted
- Input tokens where available
- Output tokens where available
- Estimated cost
- Request duration
- Success or failure
- Project association

Provide:

- Daily usage
- Monthly usage
- Per-project usage
- Provider breakdown
- Configurable spending warnings
- Optional application-level budget limits
- Usage history export

Distinguish:

- Provider-reported usage
- Application-estimated cost
- Actual provider billing

Display unknown values honestly.

Do not claim application-level budget limits control all usage of the user's provider account.

Local Faster-Whisper transcription must not generate cloud API charges.

Use caching to avoid unnecessary paid requests.

---

# 22. API RELIABILITY

Implement:

- Request timeouts
- Cancellation
- Exponential backoff
- Jitter
- Rate-limit handling
- Retry-After support
- Network interruption recovery
- Request deduplication
- Response validation
- Provider-specific error mapping
- Background job persistence

Do not automatically retry permanent authentication or validation failures.

Avoid duplicate paid requests when request completion is uncertain.

If the provider does not expose processing progress, display an honest indeterminate progress state.

---

# 23. AI MODEL MANAGER

Create a dedicated local AI Model Manager page.

## 23.1 Model Categories

- Faster-Whisper transcription models
- WhisperX alignment models
- Optional Demucs models

## 23.2 Model Information

Display:

- Model name
- Model category
- Installed status
- Download status
- Actual download size where available
- Installed disk usage
- Supported languages
- Hardware compatibility
- Model version
- Storage location
- License information
- Selected inference device

## 23.3 Model Operations

Implement:

- Download model
- Cancel download
- Resume download where supported
- Verify downloaded files
- Delete model
- Select model
- Set default model
- Change model storage location
- Import compatible local model
- Detect existing models

Use verified model sources.

Pin model revisions where practical.

Verify integrity using published checksums or trusted artifact metadata where available.

Prevent unsafe remote code execution during model loading.

Do not enable arbitrary model repository code by default.

Do not download large models without user confirmation.

## 23.4 Model Storage

Store models outside the application installation directory.

Use a configurable user-data directory.

Preserve installed models during application updates.

Do not delete user models during uninstall without explicit consent.

## 23.5 First-Run Model Setup

Provide a setup wizard:

1. Detect hardware.
2. Detect installed AI runtime.
3. Recommend compatible models.
4. Display actual download requirements.
5. Ask for user approval.
6. Download selected models.
7. Verify model files.
8. Run a short local inference test.
9. Save the preferred model and device.

Allow users to skip AI setup and use manual editing features.

---

# 24. CPU AND GPU AI ACCELERATION

Implement real hardware detection.

Detect available:

- CPU architecture
- CPU logical cores
- System RAM
- NVIDIA GPU
- Available VRAM where accessible
- CUDA runtime compatibility
- CTranslate2 device support
- PyTorch device support where required

Provide:

- Automatic device selection
- CPU mode
- NVIDIA CUDA mode when supported
- Manual model selection
- Manual compute-type selection
- Configurable batch size
- Configurable CPU threads

Do not assume that every NVIDIA GPU supports every compute type.

Do not advertise AMD or Intel GPU AI inference unless an actual compatible backend is implemented and verified.

AMD and Intel GPUs may still be used for supported video encoding.

## Out-of-Memory Recovery

When GPU inference fails because of insufficient memory:

- Release failed model resources.
- Offer a smaller model.
- Reduce batch size where appropriate.
- Offer a compatible compute type.
- Offer CPU fallback.
- Preserve completed transcription segments.

Do not enter an infinite retry loop.

Run real capability tests before reporting GPU support.

---

# 25. PYTHON AI SIDECAR

Implement a managed Python sidecar.

Responsibilities:

- Faster-Whisper transcription
- WhisperX alignment
- Optional Demucs vocal separation
- Pinyin generation
- Text normalization
- Sequence alignment
- Model management
- AI hardware capability detection

Use a versioned JSON communication protocol.

Include:

- Protocol version
- Request ID
- Job ID
- Command
- Parameters
- Progress events
- Structured result
- Structured error
- Cancellation
- Timeout handling

Reserve standard output for protocol messages.

Send diagnostic logs to standard error.

Implement Rust-side process supervision.

Handle:

- Startup failure
- Unexpected termination
- Invalid response
- Timeout
- Cancellation
- Restart
- Resource cleanup

Load AI models lazily.

Reuse loaded models when appropriate.

Release model memory when switching incompatible models or when requested.

Use isolated worker processes or separate managed environments when dependencies conflict.

Do not require all optional AI packages to be imported at application startup.

---

# 26. PROFESSIONAL LYRICS EDITOR

Each lyric line must contain:

- Original text
- Corrected text
- Pinyin
- Multiple translations
- Start time
- End time
- Word timings
- Character timings
- Timing provenance
- Confidence where available
- Manual correction status

Implement:

- Inline editing
- Add line
- Delete line
- Split line
- Merge lines
- Search and replace
- Bulk editing
- Reorder lines
- Regenerate translation
- Regenerate Pinyin
- Re-align selected lyrics
- Undo
- Redo
- Lock manual corrections

## Supported Import Formats

- TXT
- LRC
- Enhanced LRC
- SRT
- ASS
- Structured JSON

## Supported Export Formats

- TXT
- LRC
- Enhanced LRC
- SRT
- ASS
- Structured JSON

Warn users when a format cannot preserve all timing or styling information.

---

# 27. MANUAL TIMING EDITOR

Create a dedicated timing correction interface.

Provide:

- Character-level timing editor
- Word-level timing editor
- Line-level timing editor
- Audio waveform
- Slow playback
- Loop selected audio region
- Tap-to-time synchronization
- Set start from playhead
- Set end from playhead
- Drag timing boundaries
- Global timing offset
- Selected-line timing offset
- Re-align selected region
- Reset estimated timing
- Lock verified timing

Display acoustic, estimated, and manually corrected timings differently.

Prevent invalid timing ranges.

Allow intentional overlapping lyric layers.

Manual timing correction must work offline.

---

# 28. VIDEO TEMPLATE SYSTEM

Create a reusable template system.

## Default Template: Chinese Language Learning

Match the supplied original karaoke video reference.

Required layout:

- Vertical 9:16 canvas
- Cream or off-white background
- Rounded music video panel at the top
- Optional Chinese subtitles inside the video
- Pinyin above Chinese characters
- Character-level color-changing Chinese lyrics
- Bengali or English translation below
- Current lyric line emphasized
- Upcoming lyrics visible
- Smooth automatic scrolling
- Playback progress bar
- Configurable margins and spacing

## Additional Templates

- Minimal White
- Dark Cinematic
- Neon Karaoke
- Traditional Chinese
- Modern Language Learning
- Fullscreen Music Video
- Bilingual Subtitles
- Trilingual Subtitles
- Social Media Lyrics

## Template Customization

Support:

- Background color
- Background gradient
- Background image
- Background video
- Font family
- Font size
- Font weight
- Original text color
- Pinyin color
- Translation color
- Active highlight color
- Completed text color
- Upcoming text color
- Text outline
- Text shadow
- Glow
- Line spacing
- Character spacing
- Padding
- Corner radius
- Video position
- Video scale
- Translation position
- Progress bar
- Logo overlay
- Safe-area margins

Allow users to save custom templates.

Implement validated template import and export.

Do not allow templates to execute arbitrary code.

---

# 29. MULTILINGUAL FONT RENDERING

Ensure correct rendering of:

- Chinese
- Bengali
- English
- Hindi
- Arabic
- Japanese
- Korean
- Vietnamese
- Other supported Unicode scripts

Use appropriate licensed fonts.

Suggested font families:

- Noto Sans
- Noto Sans CJK SC
- Noto Sans Bengali
- Noto Sans Devanagari
- Noto Sans Arabic

Implement:

- Font fallback
- Unicode normalization
- Grapheme-aware text handling
- Complex-script shaping
- Right-to-left layout
- Bengali conjunct rendering
- Chinese character alignment
- Accurate Pinyin positioning

Use suitable shaping and rendering libraries where necessary.

Do not split complex-script grapheme clusters incorrectly.

Verify font redistribution licenses.

Use equivalent font files and text layout rules in preview and export.

---

# 30. PROFESSIONAL MULTITRACK TIMELINE

Implement a real multitrack editing system.

Tracks:

- Main video
- Background media
- Original audio
- Isolated vocals
- Instrumental audio
- Original lyrics
- Pinyin
- Translation
- Overlays

Timeline features:

- Playhead
- Time ruler
- Audio waveform
- Zoom in and out
- Horizontal scrolling
- Track resizing
- Drag-and-drop editing
- Clip selection
- Clip trimming
- Clip splitting
- Clip deletion
- Clip duplication
- Snapping
- Track locking
- Track visibility
- Audio mute
- Audio solo
- Timing adjustment
- Undo
- Redo

All editing operations must update actual project data.

Maintain stable identifiers.

Use command-based or transaction-based editing for reliable undo and redo.

Use virtualized rendering for large timelines.

Do not modify original media files.

---

# 31. REAL-TIME VIDEO PREVIEW

Build a real preview compositor.

Support:

- Audio playback
- Video playback
- Images
- Backgrounds
- Original lyrics
- Pinyin
- Multiple translations
- Dynamic karaoke highlighting
- Animated scrolling
- Overlays
- Progress bars
- Timeline seeking
- Frame stepping
- Playback speed
- Aspect ratio switching

Use Canvas, WebGL, or another technically justified rendering architecture.

Create a shared versioned composition schema.

The schema must define:

- Canvas dimensions
- Media sources
- Track timing
- Layer order
- Text layout
- Font configuration
- Color configuration
- Karaoke timing
- Animation rules
- Background
- Overlays

Use deterministic time-based composition evaluation.

Do not rely on recording the application window to generate final videos.

Use proxy media when required.

Implement visual regression testing for preview and export consistency.

---

# 32. VIDEO EXPORT ENGINE

Use FFmpeg and FFprobe for real local video export.

Use ASS/libass for compatible subtitle and karaoke effects.

Use a deterministic custom renderer when ASS cannot reproduce the required layout or animation.

Do not silently replace unsupported effects with visually different effects.

## Output Formats

- MP4
- H.264
- H.265 where supported
- AAC audio

## Frame Rates

- 24 FPS
- 25 FPS
- 30 FPS
- 60 FPS

## Vertical Resolutions

- 720 × 1280
- 1080 × 1920
- 1440 × 2560
- 2160 × 3840

## Landscape Resolutions

- 1280 × 720
- 1920 × 1080
- 2560 × 1440
- 3840 × 2160

## Square Resolution

- 1080 × 1080

## Aspect Ratios

- 9:16
- 16:9
- 1:1
- 4:5
- Custom

## Platform Presets

- Facebook Reels
- TikTok
- YouTube Shorts
- Instagram Reels
- YouTube

Keep platform presets configurable.

## Export Controls

Implement:

- Video bitrate
- Audio bitrate
- Quality selection
- Encoder selection
- Export queue
- Actual progress
- Elapsed time
- Estimated remaining time when calculable
- Cancel export
- Retry export
- Output folder selection
- Open exported file
- Open output folder
- Export history

Render to a temporary output file.

Validate using FFprobe.

Finalize only after successful rendering and validation.

Clean up incomplete temporary files safely.

---

# 33. HARDWARE-ACCELERATED VIDEO ENCODING

Support available hardware paths:

- NVIDIA NVENC
- Intel Quick Sync Video
- AMD AMF
- CPU encoding fallback

Detect actual FFmpeg encoder capabilities.

Run a short test encode before enabling an encoder.

Provide:

- Automatic encoder selection
- Manual encoder selection
- CPU mode
- GPU mode
- Hardware compatibility information
- Encoder failure recovery

Separate AI inference device selection from video encoder selection.

A GPU may support video encoding without supporting the selected AI inference runtime.

Do not claim GPU acceleration unless actual hardware execution has been verified.

---

# 34. SQLITE DATABASE DESIGN

Create versioned database migrations.

Required entities:

- Projects
- Media assets
- Tracks
- Timeline clips
- Lyrics lines
- Timed words
- Timed characters
- Pinyin entries
- Translations
- Templates
- AI model metadata
- Model download jobs
- Hardware configuration
- Provider configurations
- API usage records
- API request history
- Background jobs
- Export history
- Application settings
- Project revisions
- Cache metadata

Use:

- Foreign keys
- Appropriate indexes
- Transactions
- Referential integrity
- Schema versioning
- Crash-safe writes

Store large media files and model weights on disk.

Do not store API keys in SQLite.

Store only nonsecret provider configuration and credential references.

---

# 35. BACKGROUND JOB SYSTEM

Implement a persistent background job manager.

Job types:

- Media analysis
- Audio extraction
- Model download
- Model verification
- Vocal separation
- Local transcription
- Cloud transcription
- Acoustic alignment
- Pinyin generation
- Translation
- Thumbnail generation
- Waveform generation
- Proxy generation
- Video rendering
- Video export

Job states:

- Queued
- Running
- Waiting for authorization
- Cancelling
- Cancelled
- Completed
- Failed
- Interrupted

Implement:

- Progress reporting
- Cancellation
- Retry
- Job dependencies
- Resource limits
- Error details
- Job persistence
- Recovery after restart

Prevent simultaneous heavy AI and rendering jobs from exhausting system resources.

Use configurable concurrency limits.

---

# 36. CACHE MANAGEMENT

Cache:

- Extracted audio
- Separated vocals
- Instrumental audio
- Transcription results
- Alignment results
- Pinyin
- Translation results
- Waveforms
- Thumbnails
- Proxy videos
- Rendered intermediate assets

Cache keys must include relevant:

- Input content hash
- Model identifier
- Model revision
- Provider
- Language
- Processing parameters
- Schema version

Provide:

- Cache size display
- Clear cache
- Selective deletion
- Configurable cache limit
- Cache location
- Automatic cleanup

Keep model storage separate from temporary cache.

Do not delete user projects or installed models when clearing temporary cache.

---

# 37. OFFLINE AND ONLINE APPLICATION BEHAVIOR

## Offline Features

After required local models and runtimes have been installed, support:

- Project creation
- Project opening
- Media import
- Audio and video playback
- Faster-Whisper transcription
- WhisperX alignment
- Optional Demucs vocal separation
- Pinyin generation
- Manual lyrics editing
- Timing correction
- Karaoke highlighting
- Timeline editing
- Template customization
- Video preview
- Local video rendering
- Video export

## Internet-Required Features

- Initial model downloads
- Cloud AI translation
- OpenAI cloud transcription
- AI-assisted cloud lyrics correction
- AI-assisted cloud Pinyin correction
- Optional application updates

Do not require internet access merely to launch the application.

Previously generated translations must remain accessible offline.

Do not claim offline AI translation support.

---

# 38. SECURITY AND PRIVACY

Apply least-privilege security.

Configure restricted Tauri capabilities.

Validate all IPC inputs.

Use safe subprocess argument handling.

Never concatenate user-controlled strings into shell commands.

Protect against:

- Path traversal
- Command injection
- Malicious project archives
- Unsafe archive extraction
- Invalid media files
- Malicious templates
- Unsafe model files
- Untrusted model repository code
- Secret leakage
- Excessive resource consumption
- Unsafe custom API endpoints

Keep local transcription and alignment local.

Require explicit user consent before uploading audio or lyrics to external providers.

Display:

- Selected provider
- Type of data being uploaded
- Estimated usage or cost where available
- Relevant privacy information

Do not upload original video when extracted audio is sufficient.

Do not add telemetry by default.

Document all external network requests.

---

# 39. PERFORMANCE AND RESOURCE MANAGEMENT

Optimize for ordinary Windows PCs.

Implement:

- Lazy-loaded frontend modules
- Virtualized timeline
- Cached waveforms
- Cached thumbnails
- Proxy video generation
- Background AI workers
- Lazy model loading
- Model reuse
- Configurable model unloading
- Limited concurrency
- Configurable cache limits
- Process cleanup
- Memory monitoring where practical
- Worker health checks
- Autosave
- Incremental project loading

Measure actual:

- Application startup time
- Idle memory usage
- Model loading time
- Local transcription speed
- Acoustic alignment speed
- Peak RAM usage
- Peak VRAM usage where measurable
- Preview responsiveness
- Video export duration
- API request duration
- Installer size

Record tested hardware and model versions.

Do not fabricate performance results.

---

# 40. ERROR HANDLING

Create a consistent structured error system.

Handle:

- Missing FFmpeg
- Missing Python runtime
- Missing AI dependencies
- Missing Whisper model
- Missing alignment model
- Corrupted model files
- Model download failure
- Unsupported CUDA runtime
- Unsupported GPU
- GPU out-of-memory
- CPU memory exhaustion
- Demucs failure
- Transcription failure
- Alignment failure
- Unsupported language
- Invalid API key
- API rate limits
- Provider outage
- Network failure
- Invalid translation response
- Corrupted media
- Invalid timestamps
- Missing fonts
- Insufficient disk space
- Export failure
- Database failure
- Sidecar crash

Display understandable messages and actionable recovery options.

Preserve completed work when later stages fail.

Write diagnostic logs without exposing credentials or unnecessary private content.

---

# 41. AUTOMATED TESTING REQUIREMENTS

## Rust Testing

Implement:

- Unit tests
- IPC validation tests
- Database migration tests
- Project management tests
- Credential handling tests
- API request construction tests
- Retry behavior tests
- Process management tests
- Job management tests
- Security tests

## Python Testing

Use pytest for:

- Faster-Whisper result parsing
- Local inference smoke tests
- WhisperX integration
- Acoustic alignment parsing
- Character timing validation
- Pinyin generation
- Polyphonic character handling
- Text normalization
- Sequence alignment
- Repeated lyrics
- Estimated character timing
- Manual correction preservation
- Model management
- Sidecar protocol
- Cancellation
- Error handling

## Frontend Testing

Test:

- Dashboard behavior
- State management
- Project management
- Media import
- Lyrics editing
- Timeline editing
- Preview synchronization
- Model Manager
- API configuration
- Translation settings
- Style controls
- Export settings

## API Integration Testing

Test actual providers when valid credentials and authorization are available.

Cover:

- OpenAI cloud transcription
- OpenAI translation
- DeepSeek translation
- Gemini translation
- Compatible endpoint translation
- Invalid credentials
- Rate limits
- Network interruption
- Malformed responses

Use mocked providers only in test environments.

Do not claim real integration tests passed when only mocks were tested.

---

# 42. KARAOKE SYNCHRONIZATION TESTING

Create manually annotated timing fixtures.

Verify:

- Correct active character at known timestamps
- Correct active Pinyin
- Correct completed character state
- Correct upcoming character state
- Progressive fill behavior
- Pause and resume
- Seeking
- Frame stepping
- Playback speed changes
- Repeated choruses
- Instrumental gaps
- Sustained notes
- Manual timing corrections
- Automatic scrolling
- Preview/export timing consistency

For manually verified timing fixtures, target a preview/export difference of no more than one output frame.

Measure acoustic alignment accuracy separately using annotated reference timings.

Do not confuse deterministic renderer timing accuracy with AI alignment accuracy.

Document timing error distributions and failed cases where measurable.

Use original or appropriately licensed test audio.

---

# 43. VIDEO EXPORT TESTING

Verify:

- Output file exists
- Correct resolution
- Correct frame rate
- Valid video stream
- Valid audio stream
- Expected duration
- Correct multilingual text rendering
- Correct Pinyin positioning
- Correct karaoke highlighting
- Correct scrolling animation
- Audio/video synchronization
- Correct background layout
- Successful CPU export
- Successful hardware export when supported

Use FFprobe and exported frame inspection.

Test:

- Chinese text
- Bengali conjunct characters
- Arabic right-to-left text
- Mixed Chinese and English
- Long lyric lines
- Multiple translations

Do not claim visual correctness based solely on successful FFmpeg execution.

---

# 44. WINDOWS INSTALLER AND RUNTIME PACKAGING

Create a production-oriented Windows installer using Tauri Bundler and NSIS.

Provide MSI packaging where supported.

## Base Installer

Include:

- Application binaries
- Frontend assets
- Rust backend
- Managed Python runtime or bootstrapper
- Required core Python dependencies
- FFmpeg
- FFprobe
- Licensed fonts
- Default templates

## Optional AI Components

Provide managed installation for:

- Faster-Whisper runtime dependencies
- WhisperX alignment dependencies
- Optional Demucs dependencies
- Compatible GPU runtime components where legally distributable

Do not bundle all large AI model weights into the base installer.

Download selected models separately after user approval.

Do not require users to install Node.js, Rust, or a developer toolchain.

Provide a guided setup for any required GPU driver or runtime that cannot be bundled.

Do not claim GPU functionality works immediately if additional system prerequisites are required.

## Installer Features

Implement:

- Start Menu shortcut
- Optional desktop shortcut
- Installation directory selection where supported
- Application version
- Upgrade support
- Uninstallation
- User data preservation
- Model preservation
- Dependency verification

Verify third-party redistribution licenses, including:

- FFmpeg
- Codecs
- Python
- AI libraries
- Model weights
- Fonts
- GPU runtime components

Support signed installers and signed updates when valid signing credentials are provided.

Do not fabricate signing certificates.

Do not delete user projects or models during uninstall without explicit consent.

---

# 45. WINDOWS INSTALLATION TESTING

Test on actual supported Windows environments when available.

Verify:

- Clean installation
- Application launch
- WebView2 availability
- Python sidecar execution
- FFmpeg execution
- Model download
- Model verification
- CPU transcription
- GPU transcription where supported
- Acoustic alignment
- Unicode file paths
- Project save and load
- API configuration
- Video export
- Application upgrade
- Uninstallation

Test Windows 11 x64 as the primary target.

Support Windows 10 only where the selected dependencies and operating environment remain compatible.

Clearly document untested Windows versions and hardware configurations.

---

# 46. DEVELOPMENT ROADMAP

Implement the project in the following order.

## PHASE 0 — Environment and Architecture

Tasks:

- Inspect the existing repository.
- Inspect the dashboard reference image.
- Verify development tools.
- Verify Rust, Node.js, Python, FFmpeg, and Windows prerequisites.
- Create a dependency compatibility matrix.
- Define module boundaries.
- Define canonical timing schema.
- Define composition schema.
- Create architecture documentation.
- Create implementation checklist.
- Establish automated testing.

Acceptance criteria:

- Reproducible development environment.
- Compatible dependencies.
- Documented architecture.
- Working application initialization.

## PHASE 1 — Desktop Foundation and Dashboard

Tasks:

- Initialize Tauri 2.
- Initialize React and TypeScript.
- Configure Tailwind CSS.
- Configure shadcn/ui.
- Implement application shell.
- Implement dashboard reference design.
- Implement navigation.
- Implement resizable panels.
- Implement secure Rust IPC.
- Implement application settings.

Acceptance criteria:

- Native desktop window launches.
- Dashboard follows the supplied design.
- Navigation works.
- No fake completed features.

## PHASE 2 — Project and Media System

Tasks:

- Implement SQLite migrations.
- Implement project management.
- Implement media import.
- Integrate FFprobe.
- Generate thumbnails.
- Generate waveforms.
- Implement playback.
- Implement autosave and recovery.

Acceptance criteria:

- Real projects can be created and reopened.
- Imported media plays correctly.
- Actual metadata is displayed.

## PHASE 3 — Python Sidecar and Model Manager

Tasks:

- Implement Python IPC protocol.
- Implement Rust process supervision.
- Implement background jobs.
- Implement model registry.
- Implement model downloads.
- Implement model verification.
- Implement model selection.
- Implement hardware detection.

Acceptance criteria:

- Python sidecar communicates reliably.
- Real models can be downloaded and verified.
- Hardware information is accurate.
- Optional AI setup can be skipped.

## PHASE 4 — Local Faster-Whisper

Tasks:

- Integrate Faster-Whisper.
- Implement audio extraction.
- Implement local transcription.
- Implement CPU inference.
- Implement compatible GPU inference.
- Implement word timestamps.
- Implement model selection.
- Implement transcription caching.
- Implement lyrics correction.

Acceptance criteria:

- Real audio produces actual local transcription.
- Available timestamps are preserved.
- CPU mode works.
- Supported GPU mode is verified when hardware is available.

## PHASE 5 — WhisperX Alignment and Pinyin

Tasks:

- Integrate WhisperX.
- Implement language-specific alignment models.
- Implement acoustic alignment.
- Implement text normalization.
- Implement character timing.
- Implement timing provenance.
- Integrate Pypinyin.
- Implement manual correction.

Acceptance criteria:

- Supported lyrics can be acoustically aligned.
- Chinese lyrics and Pinyin render correctly.
- Estimated timing is clearly labeled.
- Manual corrections persist.

## PHASE 6 — Optional Demucs

Tasks:

- Implement optional dependency installation.
- Integrate Demucs.
- Implement vocal separation.
- Implement stem preview.
- Implement caching.
- Implement CPU/GPU selection.
- Implement cancellation.

Acceptance criteria:

- Real audio stems are generated when the optional module is installed.
- The application works without Demucs.
- Original audio remains available.

## PHASE 7 — Cloud API Gateway

Tasks:

- Implement Rust HTTP client.
- Implement secure credential storage.
- Implement API Management page.
- Implement provider adapters.
- Implement connection tests.
- Implement retry logic.
- Implement usage tracking.
- Implement cost estimation.

Acceptance criteria:

- API keys are securely stored.
- Provider tests are real.
- Stored plaintext credentials are not exposed to frontend code.

## PHASE 8 — Cloud Translation and Optional Transcription

Tasks:

- Integrate DeepSeek.
- Integrate Gemini.
- Integrate OpenAI translation.
- Integrate compatible endpoints.
- Implement optional OpenAI transcription.
- Implement translation modes.
- Implement structured response validation.
- Implement translation caching.
- Implement authorized fallback.

Acceptance criteria:

- Configured providers perform real translation.
- Optional cloud transcription works with valid credentials.
- User consent is enforced.
- Line IDs and timestamps are preserved.

## PHASE 9 — Karaoke Synchronization Engine

Tasks:

- Implement canonical timing model.
- Implement character highlighting.
- Implement word highlighting.
- Implement Pinyin highlighting.
- Implement progressive fill.
- Implement color transitions.
- Implement rounded highlight boxes.
- Implement automatic scrolling.
- Implement manual timing controls.

Acceptance criteria:

- Text colors follow actual playback timestamps.
- Pinyin highlights simultaneously.
- Seeking and pausing remain synchronized.
- Style settings affect preview.

## PHASE 10 — Timeline and Professional Editor

Tasks:

- Implement multitrack timeline.
- Implement waveform rendering.
- Implement clip editing.
- Implement playhead.
- Implement snapping.
- Implement undo and redo.
- Implement style inspector.
- Implement templates.
- Implement preview composition.

Acceptance criteria:

- Users can edit actual project data.
- Timeline changes update preview.
- Project reopening restores editing state.

## PHASE 11 — Video Rendering and Export

Tasks:

- Integrate FFmpeg rendering.
- Integrate ASS/libass.
- Implement deterministic custom rendering.
- Implement multilingual font rendering.
- Implement export presets.
- Implement export queue.
- Implement output validation.

Acceptance criteria:

- Real playable MP4 files are generated.
- Karaoke animation is preserved.
- Pinyin and translations render correctly.
- Preview and export remain consistent.

## PHASE 12 — GPU and Performance Optimization

Tasks:

- Verify local AI hardware paths.
- Optimize CPU inference.
- Optimize GPU inference.
- Implement model unloading.
- Implement NVENC.
- Implement Quick Sync.
- Implement AMF.
- Implement CPU fallback.
- Optimize timeline and preview.
- Measure actual performance.

Acceptance criteria:

- Available hardware acceleration paths are verified.
- Unsupported hardware is handled safely.
- CPU fallback works.
- Performance measurements are documented.

## PHASE 13 — Testing and Security

Tasks:

- Complete unit tests.
- Complete integration tests.
- Complete end-to-end tests.
- Validate IPC security.
- Validate credential storage.
- Validate model downloads.
- Validate project archives.
- Test failure recovery.
- Test karaoke synchronization.
- Fix critical and high-priority defects.

Acceptance criteria:

- Required tests pass on available environments.
- No known unresolved critical security defects.
- Untested features are documented.

## PHASE 14 — Windows Packaging and Release

Tasks:

- Configure NSIS installer.
- Package managed Python runtime.
- Package FFmpeg.
- Package licensed fonts.
- Package templates.
- Implement optional AI dependency setup.
- Verify clean installation.
- Verify model setup.
- Verify core workflow.
- Verify uninstallation.
- Create release documentation.

Acceptance criteria:

- Working Windows installer is generated.
- Application launches after installation.
- Users do not need a developer toolchain.
- Required AI components can be installed through guided setup.
- Core workflow works on a clean supported Windows environment.

---

# 47. REQUIRED DOCUMENTATION

Create and maintain:

- README.md
- ARCHITECTURE.md
- DEVELOPMENT_PLAN.md
- IMPLEMENTATION_STATUS.md
- NEXT_STEPS.md
- DEPENDENCY_COMPATIBILITY.md
- API_PROVIDER_GUIDE.md
- API_PROTOCOL.md
- API_COST_MANAGEMENT.md
- DATABASE_SCHEMA.md
- AI_ENGINE.md
- FASTER_WHISPER_GUIDE.md
- WHISPERX_ALIGNMENT_GUIDE.md
- MODEL_MANAGER.md
- GPU_COMPATIBILITY.md
- DEMUCS_GUIDE.md
- KARAOKE_ENGINE.md
- VIDEO_RENDERING.md
- SECURITY.md
- PRIVACY.md
- TEST_REPORT.md
- BUILD_GUIDE.md
- WINDOWS_INSTALLER_GUIDE.md
- USER_GUIDE.md
- THIRD_PARTY_LICENSES.md
- CHANGELOG.md

Document:

- Development environment
- Installation instructions
- Build commands
- Test commands
- AI model requirements
- Model download sizes
- Supported hardware
- CPU and GPU compatibility
- API configuration
- Architecture decisions
- Known limitations
- Troubleshooting
- Privacy behavior
- Estimated timing limitations

---

# 48. CODEX EXECUTION WORKFLOW

Do not respond with only a development plan or sample code.

Work directly in the repository.

Before major modifications:

1. Inspect existing files.
2. Identify working functionality.
3. Preserve user modifications.
4. Create or update DEVELOPMENT_PLAN.md.
5. Create a persistent implementation checklist.
6. Identify blockers.
7. Verify dependency compatibility.

For every phase:

1. Implement actual functionality.
2. Run formatting.
3. Run linting.
4. Run relevant tests.
5. Fix discovered errors.
6. Verify actual behavior.
7. Update documentation.
8. Update implementation status.
9. Record unresolved blockers.
10. Continue to the next phase when safe.

Do not stop after creating the frontend.

Do not repeatedly request confirmation for ordinary implementation decisions.

Request approval before:

- Paid API requests
- Large model downloads
- Destructive operations
- Uploading user audio or lyrics
- Installing unexpected system-wide dependencies
- Other actions requiring explicit authorization

If execution limits prevent completing the project in one session, leave the repository in a working state.

Update:

- IMPLEMENTATION_STATUS.md
- NEXT_STEPS.md

Classify features as:

- Implemented and verified
- Implemented but externally blocked
- Partially implemented
- Pending
- Failed verification

Never mark untested functionality as fully verified.

---

# 49. FINAL ACCEPTANCE WORKFLOW

The application is ready for release only when the following workflow has been verified:

1. Install the Windows application.
2. Launch the application.
3. Complete hardware detection.
4. Select a compatible Faster-Whisper model.
5. Download and verify the selected model.
6. Download a compatible WhisperX alignment model.
7. Configure a translation API provider.
8. Create a project.
9. Import a real Chinese song or music video.
10. Extract audio.
11. Optionally separate vocals.
12. Perform actual local Faster-Whisper transcription.
13. Obtain available word timestamps.
14. Perform WhisperX acoustic alignment.
15. Generate editable character timing.
16. Generate Pinyin.
17. Generate Bengali translation.
18. Generate English translation.
19. Display the reference karaoke layout.
20. Play the song.
21. Observe synchronized Chinese character color changes.
22. Observe synchronized Pinyin highlighting.
23. Edit lyrics.
24. Correct character timestamps.
25. Customize colors and layout.
26. Edit the timeline.
27. Save the project.
28. Reopen the project.
29. Export a 1080 × 1920 MP4 video.
30. Validate the exported file using FFprobe.
31. Verify actual video playback.
32. Verify multilingual text rendering.
33. Verify karaoke synchronization.
34. Verify offline local transcription and editing.
35. Verify CPU fallback.
36. Verify supported GPU paths when hardware is available.
37. Verify clean Windows installation.

Any unavailable provider, credential, model, or hardware-dependent feature must be explicitly documented.

Do not falsely report complete verification.

---

# 50. FINAL DELIVERY REQUIREMENTS

Deliver:

- Complete source code
- Working Tauri desktop application
- Rust backend
- React and TypeScript dashboard
- Python AI engine
- Local Faster-Whisper transcription
- WhisperX acoustic alignment
- Optional OpenAI cloud transcription
- Optional Demucs vocal separation
- AI Model Manager
- CPU/GPU inference support
- DeepSeek translation
- Gemini translation
- OpenAI translation
- Configurable compatible API integration
- Secure API key management
- API usage dashboard
- Pinyin engine
- Character-level karaoke engine
- Manual timing editor
- Professional multitrack timeline
- Live video preview
- Video template system
- FFmpeg rendering engine
- GPU video encoding
- SQLite database
- Automated tests
- Complete documentation
- Windows installer
- Verified sample karaoke video using original or appropriately licensed media

The final product must be modular, maintainable, secure, extensible, and suitable for future commercial development.

Prioritize:

1. Actual working functionality.
2. Reliable local transcription.
3. Accurate and editable karaoke synchronization.
4. Reliable cloud translation.
5. Correct multilingual text rendering.
6. Consistent preview and video export.
7. Professional user experience.
8. Secure credential handling.
9. Reproducible installation.
10. Honest verification.

Start with PHASE 0 immediately.

Inspect the repository, establish the architecture, and proceed with real implementation phase by phase.

**Build the actual application. Do not build a mockup. Use Local Faster-Whisper and WhisperX as the primary AI processing engines. Use cloud APIs for translation. Do not require Ollama or Qwen.**
