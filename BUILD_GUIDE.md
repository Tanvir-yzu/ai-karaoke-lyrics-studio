# Windows build

Use PowerShell in the repository root. Install the MSVC C++ build tools and Windows SDK, Rust stable MSVC, WebView2, Node 24, Python 3.12 and FFmpeg including FFprobe. The Rust development build resolves the local interpreter from venv. Keep that directory name.

```powershell
# Only if venv is missing
py -3.12 -m venv venv
.\venv\Scripts\Activate.ps1
npm.cmd ci
python -m pip install -r ai-engine/requirements-core.lock
npm.cmd run tauri dev
```

For a full development environment install requirements-demucs.lock in place of core. It includes alignment. For alignment without separation use requirements-alignment.lock. Add requirements-cuda.lock for CTranslate2 on compatible NVIDIA systems. Place verified NLTK punkt_tab under the local nltk_data/tokenizers directory. The packaging script shows the approved zip hash. Model weights are separate.

```powershell
npm.cmd run lint
npm.cmd test
npm.cmd run build
python -m ruff check ai-engine
python -m pytest ai-engine
cargo test --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
.\scripts\package.ps1
```

The package script stages the embeddable Python interpreter, pinned core packages, pip, optional installation manifests, Demucs wheel, tokenizer data, fonts' license files and FFmpeg binaries under .local/resources. Use a fresh staging directory for release. The installer configuration is a template. Use the generated .local/staged.json overlay for release builds to exclude caches, duplicate worker sources and private data. Running without the overlay omits runtime dependencies.

To reuse a provisioned runtime after source changes, run the following from the repository root.

```powershell
./scripts/build-signed-release.ps1 -Mode Development
venv/Scripts/python.exe -X utf8 tests/check_installer.py
```

See [Windows release process](RELEASE_PROCESS.md) for signed builds. For experimental unsigned WiX after staging, run npx.cmd tauri bundle --config .local/staged.json --bundles msi.

## Native test

Use a Windows machine with the Huihui SAPI voice, Chrome, cached Base and Mandarin alignment weights and optional AI dependencies. Run scripts/speech.ps1 and node scripts/night.mjs. Set STUDIO_SMOKE to 1 in the shell for npm.cmd run tauri dev. tests/native.ts exercises the actual APIs in a debug window. A pass indicator gives tested encoders and an MP4 path under .local. Set VITE_TEST_ENCODER to h264_nvenc for a hardware render. Clear both test variables before ordinary development. These tests generate media and use local disk cache. No provider is contacted.

## Extended checks

Run python -m pytest ai-engine tests/test_migration.py and node tests/sync.mjs from the repository root. The latter uses Chrome and staged FFmpeg. Set VITE_TEST_ENCODER to libx264,h264_nvenc,h264_qsv before starting Vite on a host that supports all three. Run python -X utf8 tests/installed.py --staged --cuda against the unpacked build resources. Omit --staged for the installed version. Prepare .local/audio.wav as stereo 44.1 kHz PCM from the speech fixture before profiling.

For an authorized local MP4, python -X utf8 tests/song_local.py PATH evaluates cached Small CUDA, Mandarin CPU alignment and CPU separation. An optional second argument points to a private UTF-8 reference for Hanzi edit scoring and a vocal retry without previous context. Results stay under .local in a source-hash directory. Use a fresh directory for clean benchmarks. The optional debug test STUDIO_SMOKE=1 with STUDIO_SONG=1 loads .local/song.akls, saves and reopens the project in memory, checks playback at 18 seconds and renders. The test expects a project longer than 20 seconds and a supported encoder. Development tests can create copies under app media. Never commit personal fixtures.

## 0.3 packaging

Run python scripts/stage-release.py after staging dependencies. It writes a new isolated runtime folder and .local/staged.json. Test that folder with python -X utf8 tests/installed.py --runtime .local/bundle-NAME --cuda. Then use npx.cmd tauri build --config .local/staged.json --bundles nsis. The package script runs the filter automatically. The preflight checks for unexpected media, large weight formats, credential files and resource links. It excludes package test directories, bytecode caches, stubs and PDBs. Review resources before distribution.

For the private three-output run, use STUDIO_SMOKE=1, STUDIO_SONG=1 and STUDIO_MULTILINGUAL=1 in a debug build. The local fixture must be .local/Multilingual.akls with both translations on every line. Tests submit no provider requests. Output order is both languages, Bengali, English.

## KaraFlow 0.4.0 development build

Install yt-dlp==2026.12.12 in the development venv. The packaging script obtains its PyPI wheel for the embedded runtime. Run scripts/stage-release.py after runtime staging to verify the pin and create the fresh resource manifest. Build with node_modules/.bin/tauri.cmd build --config .local/staged.json --bundles nsis. Run python tests/check_installer.py to verify the manifest, runtime version and NSIS checksum. Run cargo test --manifest-path src-tauri/Cargo.toml social::tests::live_cc0 -- --ignored for the explicit public test only.
