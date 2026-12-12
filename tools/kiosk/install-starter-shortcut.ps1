<#
  Puts a shortcut "Demonstrator aktualisieren und starten" on the desktop of
  the current user. It runs a copy of update-and-start.ps1 in
  %USERPROFILE%\SustainabilityDemonstrator-Kiosk, so it keeps working whatever
  branch is checked out in the working folder. The copy updates itself.
  Only adds the shortcut and the copy, changes nothing else in Windows.
  -Remove deletes the shortcut again.
#>
param([switch]$Remove)

$desktop = [Environment]::GetFolderPath('Desktop')
$link = Join-Path $desktop 'Demonstrator aktualisieren und starten.lnk'

if ($Remove) {
  if (Test-Path $link) { Remove-Item $link }
  Write-Host 'Verknuepfung entfernt.'
  exit 0
}

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$appHome = Join-Path $env:USERPROFILE 'SustainabilityDemonstrator-Kiosk'
New-Item -ItemType Directory -Force -Path $appHome | Out-Null
$script = Join-Path $appHome 'update-and-start.ps1'
Copy-Item (Join-Path $PSScriptRoot 'update-and-start.ps1') $script -Force

$shell = New-Object -ComObject WScript.Shell
$lnk = $shell.CreateShortcut($link)
$lnk.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$lnk.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$script`" -Repo `"$repo`""
$lnk.WorkingDirectory = $appHome
$icon = Join-Path $repo 'app\src-tauri\icons\icon.ico'
if (Test-Path $icon) {
  Copy-Item $icon (Join-Path $appHome 'icon.ico') -Force
  $lnk.IconLocation = Join-Path $appHome 'icon.ico'
}
$lnk.Description = 'Holt den neuesten Stand von main, baut bei Bedarf neu und startet den Kiosk auf Bildschirm 2'
$lnk.Save()
Write-Host "Verknuepfung angelegt: $link"
