[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Version,
    [switch]$Sync,
    [switch]$DryRun,
    [switch]$CreateTag,
    [switch]$Push
)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$python=if (Test-Path venv/Scripts/python.exe) { 'venv/Scripts/python.exe' } else { 'python.exe' }
function Invoke-KaraFlowCheck {
    param($Program)
    & $Program @args
    if ($LASTEXITCODE) { throw "$Program failed" }
}
function Assert-KaraFlowClean {
    $changes=git status --porcelain
    if ($LASTEXITCODE -or $changes) { throw 'Commit reviewed changes before releasing' }
}
Assert-KaraFlowClean
if ($Sync) {
    if ($DryRun -or $CreateTag -or $Push) { throw 'Run Sync separately and review the version changes' }
    Invoke-KaraFlowCheck $python scripts/release_tools.py --sync $Version
    return
}
if ($Push -and !$CreateTag) { throw 'Specify -CreateTag with -Push' }
$tag="v$Version"
Invoke-KaraFlowCheck $python scripts/release_tools.py --tag "refs/tags/$tag" --scan
Invoke-KaraFlowCheck npm.cmd audit --audit-level=high
Invoke-KaraFlowCheck npm.cmd run lint
Invoke-KaraFlowCheck npm.cmd test
Invoke-KaraFlowCheck npm.cmd run build
Invoke-KaraFlowCheck node tests/update-ui.mjs
Invoke-KaraFlowCheck $python -m ruff check ai-engine scripts/release_tools.py tests/upgrade_lab.py tests/test_release.py
Invoke-KaraFlowCheck $python -X utf8 -m pytest ai-engine tests
Invoke-KaraFlowCheck cargo fmt --manifest-path src-tauri/Cargo.toml --check
Invoke-KaraFlowCheck cargo test --locked --manifest-path src-tauri/Cargo.toml
Invoke-KaraFlowCheck cargo clippy --locked --manifest-path src-tauri/Cargo.toml --all-targets '--' -D warnings
Invoke-KaraFlowCheck powershell.exe -NoProfile -NonInteractive -File tests/windows-signing.ps1
Assert-KaraFlowClean
if ($DryRun -or !$CreateTag) { Write-Host "Validated $tag. No tag created."; return }
Invoke-KaraFlowCheck git merge-base --is-ancestor HEAD origin/main
Invoke-KaraFlowCheck git tag -a $tag -m "KaraFlow AI $Version"
if ($Push) { Invoke-KaraFlowCheck git push origin "refs/tags/$tag" }
