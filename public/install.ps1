# runs zunk's installer, which is in its repository: dist/install.ps1
$url = 'https://raw.githubusercontent.com/briar-systems/zunk/main/dist/install.ps1'
for ($try = 0; ; $try++) {
    try { $script = irm $url; break } catch { if ($try -ge 5) { throw } }
    Start-Sleep -Seconds ([math]::Pow(2, $try))
}
iex $script
