$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

$node = Get-Command node -ErrorAction SilentlyContinue
if ($node) {
  & $node.Source --no-warnings -e "try { require('node:sqlite') } catch { process.exit(1) }" 2>$null
}
if (-not $node -or $LASTEXITCODE -ne 0) {
  Start-Process -FilePath (Join-Path $root "index.html")
  return
}

Start-Process -WindowStyle Hidden -FilePath "node" -ArgumentList @("server.cjs") -WorkingDirectory $root
Start-Sleep -Seconds 2
Start-Process "http://localhost:5510/"
