param([Parameter(Mandatory)][string[]]$Path,[Parameter(Mandatory)][string]$Output)
$ErrorActionPreference='Stop'
$lines=foreach ($file in ($Path | Sort-Object)) {
    $item=Get-Item -LiteralPath $file
    if ($item.Name -match '[\r\n]' -or $item.FullName -eq [IO.Path]::GetFullPath($Output)) { throw 'Invalid checksum input' }
    $digest=(Get-FileHash -LiteralPath $item.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    "$digest  $($item.Name)"
}
[IO.File]::WriteAllLines([IO.Path]::GetFullPath($Output),[string[]]$lines,[Text.UTF8Encoding]::new($false))
