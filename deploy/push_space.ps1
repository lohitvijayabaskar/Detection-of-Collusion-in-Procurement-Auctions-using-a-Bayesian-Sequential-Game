# Publish the current commit to a Hugging Face Space as one anonymous commit.
#   .\deploy\push_space.ps1 https://huggingface.co/spaces/<user-or-org>/<space-name>
# Git asks for your Hugging Face username and, as the password, an access token with write permission.
param([Parameter(Mandatory = $true)][string]$SpaceUrl)
$ErrorActionPreference = "Stop"
$root = (git rev-parse --show-toplevel)
$tmp = Join-Path $env:TEMP ("space_" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory $tmp | Out-Null
git -C $root archive -o "$tmp.zip" HEAD
Expand-Archive "$tmp.zip" $tmp
Copy-Item (Join-Path $root "deploy\space_README.md") (Join-Path $tmp "README.md") -Force
# the cached features are not in git; ship them so the Space does not rebuild them (saves minutes of build time)
if (Test-Path (Join-Path $root "cache")) { Copy-Item (Join-Path $root "cache") (Join-Path $tmp "cache") -Recurse -Force }
Push-Location $tmp
git init -q -b main
git add -A -f
git -c user.name="Auction Desk" -c user.email="noreply@users.noreply.huggingface.co" commit -q -m "The Auction Desk"
git push --force $SpaceUrl main
Pop-Location
Remove-Item -Recurse -Force $tmp, "$tmp.zip"
