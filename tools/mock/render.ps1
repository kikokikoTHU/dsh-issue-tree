# Renders the README previews from tools/mock/panel.html with Chrome headless.
$ErrorActionPreference = 'Stop'

$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
if (-not (Test-Path $chrome)) {
  $chrome = 'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe'
}
if (-not (Test-Path $chrome)) {
  throw 'Chrome not found; pass -Chrome <path> or install Chrome/Edge.'
}

$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$page = (Resolve-Path (Join-Path $PSScriptRoot 'panel.html')).Path.Replace('\', '/')
$out = Join-Path $root 'docs\screenshots'
New-Item -ItemType Directory -Force $out | Out-Null

function Render([string]$query, [string]$name, [int]$width, [int]$height) {
  $profile = Join-Path $env:TEMP ('issue-tree-shot-' + [guid]::NewGuid().ToString('N'))
  $target = Join-Path $out $name
  & $chrome --headless=new --disable-gpu --hide-scrollbars --user-data-dir=$profile `
    --virtual-time-budget=2000 --force-device-scale-factor=1.25 `
    --window-size="$width,$height" "--screenshot=$target" "file:///$page$query" 2>$null
  Write-Output "wrote $target"
}

Render '' 'panel.png' 916 672
Render '?select=1' 'panel-select.png' 916 708
