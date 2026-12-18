<#
  Starts the installed kiosk app on a test PC, never on the main screen.

  Uses the app from the Windows installer (updates come from the app itself,
  by button). Windows can swap display numbers between two identical monitors,
  so the number alone is not safe: display 2 is used if it is not the main
  screen, otherwise another screen that is not the main one (right of it first,
  then the largest). With only the main screen connected nothing starts,
  because the kiosk covers the whole screen and blocks Alt+F4.

  After an update the installer starts the app again by itself, possibly
  without the display setting. This script therefore stays in the background
  while the app runs and restarts it on the right screen if needed.

  Leave the kiosk with the maintenance exit: 5x tap top left, "Kiosk beenden".
  -WhatIf only shows which app and display would be used.
#>
param(
  [string]$ExePath = (Join-Path $env:USERPROFILE 'AppData\Local\Sustainability Demonstrator\sustainability-demonstrator.exe'),
  [int]$Display = 2,
  [int]$UpdateWaitSeconds = 180,
  [switch]$WhatIf
)

Add-Type -AssemblyName System.Windows.Forms
$processName = 'sustainability-demonstrator'

function Stop-WithMessage([string]$text) {
  if ($WhatIf) { Write-Host $text }
  else { [System.Windows.Forms.MessageBox]::Show($text, 'Demonstrator', 'OK', 'Warning') | Out-Null }
  exit 1
}

function Get-KioskScreen {
  $main = [System.Windows.Forms.Screen]::PrimaryScreen
  $others = @([System.Windows.Forms.Screen]::AllScreens | Where-Object { -not $_.Primary })
  $wanted = $others | Where-Object { $_.DeviceName -match "DISPLAY$Display$" } | Select-Object -First 1
  if ($wanted) { return $wanted }
  $others |
    Sort-Object @{ Expression = { $_.Bounds.X -ge $main.Bounds.Right }; Descending = $true },
                @{ Expression = { $_.Bounds.Width * $_.Bounds.Height }; Descending = $true } |
    Select-Object -First 1
}

function Start-App {
  $screen = Get-KioskScreen
  if (-not $screen) {
    Stop-WithMessage 'Es ist kein zweiter Bildschirm angeschlossen. Der Demonstrator startet nicht, damit der Hauptbildschirm frei bleibt.'
  }
  $env:SD_KIOSK_DISPLAY = $screen.DeviceName -replace '^.*DISPLAY', ''
  $app = Start-Process -FilePath $ExePath -WorkingDirectory (Split-Path $ExePath) -PassThru
  $null = $app.Handle # keeps the exit code readable
  $app
}

# The app the installer started after an update; $null if none appears in time.
function Wait-UpdatedApp {
  $until = (Get-Date).AddSeconds($UpdateWaitSeconds)
  while ((Get-Date) -lt $until) {
    $app = Get-Process -Name $processName -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($app) {
      $null = $app.Handle
      return $app
    }
    Start-Sleep -Milliseconds 500
  }
}

function Test-OnMainScreen($app) {
  for ($i = 0; $i -lt 40; $i++) {
    $app.Refresh()
    if ($app.HasExited) { return $false }
    if ($app.MainWindowTitle) { # an untitled helper window appears first
      Start-Sleep -Seconds 1
      return [System.Windows.Forms.Screen]::FromHandle($app.MainWindowHandle).Primary
    }
    Start-Sleep -Milliseconds 250
  }
  $false
}

if (-not (Test-Path $ExePath)) {
  Stop-WithMessage "Der Demonstrator ist nicht installiert: $ExePath"
}

if ($WhatIf) {
  $screen = Get-KioskScreen
  if (-not $screen) { Stop-WithMessage 'Kein zweiter Bildschirm angeschlossen, es wuerde nichts starten.' }
  Write-Host "App: $ExePath ($((Get-Item $ExePath).VersionInfo.ProductVersion))"
  Write-Host "Bildschirm: $($screen.DeviceName) $($screen.Bounds)"
  exit 0
}

if (Get-Process -Name $processName -ErrorAction SilentlyContinue) {
  Stop-WithMessage 'Der Demonstrator laeuft schon. Zum Beenden 5x schnell oben links tippen, dann "Kiosk beenden".'
}

$app = Start-App
while ($true) {
  $app.WaitForExit()
  if ($app.ExitCode -ne 0) { break } # 10 = maintenance exit, 3 = page hung
  $app = Wait-UpdatedApp
  if (-not $app) { break }
  if (Test-OnMainScreen $app) {
    Stop-Process -Id $app.Id -Force
    $app.WaitForExit()
    $app = Start-App
  }
}
