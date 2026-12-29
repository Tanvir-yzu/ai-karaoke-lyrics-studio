$ErrorActionPreference='Stop'
$dir="$PWD\.local\resources"
New-Item -Force -ItemType Directory "$dir\bin","$dir\python","$dir\engine" | Out-Null
foreach($name in 'ffmpeg','ffprobe'){Copy-Item (Get-Command "$name.exe").Source "$dir\bin"}
curl.exe -fsSL https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip -o .local/python.zip
if($LASTEXITCODE){throw 'Python download failed'}
if ((Get-FileHash .local/python.zip).Hash -ne '4ACBED6DD1C744B0376E3B1CF57CE906F9DC9E95E68824584C8099A63025A3C3') { throw 'Embedded Python download digest mismatch' }
Expand-Archive .local/python.zip "$dir\python" -Force
if((Get-AuthenticodeSignature "$dir\python\python.exe").Status -ne 'Valid'){throw 'Python signature failed'}
Add-Content "$dir\python\python312._pth" "packages"
foreach($family in 'inter','noto-sans-sc','noto-sans-bengali','noto-sans-arabic'){Copy-Item "node_modules/@fontsource/$family/LICENSE" "$dir\engine\$family-LICENSE.txt"}
Copy-Item (Join-Path (Split-Path (Split-Path (Get-Command ffmpeg.exe).Source)) 'LICENSE') "$dir\engine\FFmpeg-LICENSE.txt"
Copy-Item ai-engine/*.lock "$dir\engine"
python -m pip install --no-deps --upgrade --no-compile --target "$dir\python\packages" -r ai-engine/requirements-core.lock
if($LASTEXITCODE){throw 'core install failed'}
'{"version":1,"command":"status","params":{}}' | & "$dir\python\python.exe" -I -X utf8 ai-engine/worker.py
if ($LASTEXITCODE) { throw 'Runtime status failed' }
