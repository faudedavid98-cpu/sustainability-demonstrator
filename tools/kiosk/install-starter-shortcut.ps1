<#
  Puts a shortcut "Demonstrator auf Bildschirm 2" on the desktop of the
  current user. It runs a copy of start-kiosk.ps1 in
  %USERPROFILE%\SustainabilityDemonstrator-Kiosk, so it keeps working whatever
  branch is checked out in the working folder. Run again to refresh the copy.
  Only adds the shortcut and the copy, changes nothing else in Windows.
  -Remove deletes the shortcut again.
#>
param([switch]$Remove)

$desktop = [Environment]::GetFolderPath('Desktop')
$link = Join-Path $desktop 'Demonstrator auf Bildschirm 2.lnk'
$oldLink = Join-Path $desktop 'Demonstrator aktualisieren und starten.lnk' # first version, built from source

if (Test-Path $oldLink) { Remove-Item $oldLink }
if ($Remove) {
  if (Test-Path $link) { Remove-Item $link }
  Write-Host 'Verknuepfung entfernt.'
  exit 0
}

$appHome = Join-Path $env:USERPROFILE 'SustainabilityDemonstrator-Kiosk'
New-Item -ItemType Directory -Force -Path $appHome | Out-Null
$script = Join-Path $appHome 'start-kiosk.ps1'
Copy-Item (Join-Path $PSScriptRoot 'start-kiosk.ps1') $script -Force
Copy-Item (Join-Path $PSScriptRoot '..\..\app\src-tauri\icons\icon.ico') (Join-Path $appHome 'icon.ico') -Force

$shell = New-Object -ComObject WScript.Shell
$lnk = $shell.CreateShortcut($link)
$lnk.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$lnk.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`""
$lnk.WorkingDirectory = $appHome
$lnk.WindowStyle = 7 # minimized, so no console flashes up
$lnk.IconLocation = Join-Path $appHome 'icon.ico'
$lnk.Description = 'Startet den installierten Demonstrator als Kiosk, nie auf dem Hauptbildschirm'
$lnk.Save()
Write-Host "Verknuepfung angelegt: $link"
