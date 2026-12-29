param([switch]$StageOnly)
$ErrorActionPreference="Stop"
& ./scripts/runtime.ps1
$dir="$PWD\.local\resources\engine"
python -m pip install --no-compile --target .local/resources/python/packages --upgrade pip==25.3
if($LASTEXITCODE){throw "pip setup failed"}
python -m pip install --no-deps --no-compile --only-binary=:all: --require-hashes --target .local/resources/python/packages -r ai-engine/requirements-browser.lock
if ($LASTEXITCODE) { throw "Browser dependencies failed" }
python -m pip wheel --no-deps demucs==4.0.1 --wheel-dir $dir
if($LASTEXITCODE){throw 'Demucs staging failed'}
curl.exe -fsSL https://raw.githubusercontent.com/nltk/nltk_data/gh-pages/packages/tokenizers/punkt_tab.zip -o .local/punkt.zip
if($LASTEXITCODE){throw "Tokenizer download failed"}
if((Get-FileHash .local/punkt.zip).Hash -ne "E57F64187974277726A3417CA6F181EC5403676C717672EEF6A748A7B20E0106"){throw "Tokenizer hash mismatch"}
Expand-Archive .local/punkt.zip "$dir\nltk_data\tokenizers" -Force
python -m pip download --only-binary=:all: --no-deps --index-url https://pypi.org/simple yt-dlp==2026.12.12 -d $dir
if($LASTEXITCODE){throw "Downloader staging failed"}
if (!$StageOnly) { & "$PSScriptRoot/build-signed-release.ps1" -Mode Development }
