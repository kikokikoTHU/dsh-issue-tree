# Renders the README previews from tools/mock/*.html with Chrome headless.
$ErrorActionPreference = 'Stop'

$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
if (-not (Test-Path $chrome)) {
  $chrome = 'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe'
}
if (-not (Test-Path $chrome)) {
  throw 'Chrome not found; install Chrome/Edge or edit the path in this script.'
}

$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$out = Join-Path $root 'docs\screenshots'
New-Item -ItemType Directory -Force $out | Out-Null

function Render([string]$file, [string]$query, [string]$name, [int]$width, [int]$height) {
  $page = (Resolve-Path (Join-Path $PSScriptRoot $file)).Path.Replace('\', '/')
  $profile = Join-Path $env:TEMP ('issue-tree-shot-' + [guid]::NewGuid().ToString('N'))
  $target = Join-Path $out $name
  & $chrome --headless=new --disable-gpu --hide-scrollbars --user-data-dir=$profile `
    --default-background-color=00000000 `
    --virtual-time-budget=2000 --force-device-scale-factor=1.25 `
    --window-size="$width,$height" "--screenshot=$target" "file:///$page$query" 2>$null
  Write-Output "wrote $target"
}

Render 'panel.html' '' 'panel-v2.png' 880 600
Render 'panel.html' '?select=1' 'panel-select-v2.png' 880 636
Render 'session.html' '' 'session-link-v2.png' 940 400
