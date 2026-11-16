# Start the upgraded app from any folder: backend plus built frontend on http://localhost:8000/
#   powershell -ExecutionPolicy Bypass -File "C:\Users\Lohit Vijayabaskar\Desktop\Jayati ma'am project-v2\aamas_upgrade\start.ps1"
#   ... start.ps1 -Frontend focused  # four menus;  -Frontend full  # the earliest, every scene (default: three menus)
param([ValidateSet("three", "focused", "full")][string]$Frontend = "three")
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
$env:AAMAS_FRONTEND = $Frontend
Write-Host "Starting the $Frontend frontend from $root ; open http://localhost:8000/ when you see 'Uvicorn running' (about 15 seconds). Ctrl+C stops it."
python -m uvicorn aamas_upgrade.backend.app:app --port 8000
