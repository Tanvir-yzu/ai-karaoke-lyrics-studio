$ErrorActionPreference = 'Stop'
$runtime = Join-Path $env:LOCALAPPDATA 'studio.karaoke.lyrics\hyperframes-0.10.82'
if (Test-Path $runtime) { throw "Runtime exists. Move it aside before reinstalling: $runtime" }
$node = (Get-Command node.exe).Source
$ffmpeg = (Get-Command ffmpeg.exe).Source
$ffprobe = (Get-Command ffprobe.exe).Source
$chrome = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
if (!(Test-Path $chrome)) { throw "Install 64-bit Chrome for all users" }
if ([version]((& $node -v).TrimStart('v')) -lt [version]'22.19.0') { throw 'Node 22.19+ required' }
if ((& $ffmpeg -version)[0] -notmatch '^ffmpeg version ([78]|[1-9]\d+)\.') {throw 'Use FFmpeg 7+'}
if ([int](Get-Item $chrome).VersionInfo.FileMajorPart -lt 130) {throw 'Update Chrome'}
New-Item -ItemType Directory -Path $runtime | Out-Null
Copy-Item "$PSScriptRoot\package*.json" $runtime
npm.cmd ci --prefix $runtime --ignore-scripts --no-audit --no-fund
if ($LASTEXITCODE) { throw "HyperFrames installation failed" }
$files = @{}
foreach ($file in @($node,$ffmpeg,$ffprobe,$chrome) + (Get-ChildItem "$runtime\node_modules" -Recurse -File).FullName) {
  $files[$file] = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()
}
$manifest = @{node=$node;ffmpeg=$ffmpeg;ffprobe=$ffprobe;chrome=$chrome;files=$files}
[IO.File]::WriteAllText("$runtime\runtime.json",($manifest | ConvertTo-Json -Compress))
