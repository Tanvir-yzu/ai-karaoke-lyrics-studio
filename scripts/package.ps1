$ErrorActionPreference="Stop"
& ./scripts/runtime.ps1
$dir="$PWD\.local\resources\engine"
python -m pip install --no-compile --target .local/resources/python/packages --upgrade pip==25.3
python -m pip wheel --no-deps demucs==4.0.1 --wheel-dir $dir
curl.exe -fsSL https://raw.githubusercontent.com/nltk/nltk_data/gh-pages/packages/tokenizers/punkt_tab.zip -o .local/punkt.zip
if((Get-FileHash .local/punkt.zip).Hash -ne "E57F64187974277726A3417CA6F181EC5403676C717672EEF6A748A7B20E0106"){throw "Tokenizer hash mismatch"}
Expand-Archive .local/punkt.zip "$dir\nltk_data\tokenizers" -Force
python scripts/stage-release.py
if($LASTEXITCODE){throw 'Runtime preflight failed'}
npx.cmd tauri build --config .local/staged.json --bundles nsis
if($LASTEXITCODE){throw 'Tauri packaging failed'}