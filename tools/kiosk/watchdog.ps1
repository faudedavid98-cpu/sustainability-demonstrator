<#
  Watchdog for the kiosk app (AP11).
  Starts the app and starts it again whenever it ends, e.g. after a crash.
  Only the maintenance exit of the app (exit code 10) ends the watchdog.
  Exit code 0 means self-update (AP19): the installer starts the new version itself,
  so the watchdog waits for it and takes it over instead of starting a second app.
  Log: %LOCALAPPDATA%\SustainabilityDemonstrator\watchdog.log
#>
param(
  [string]$ExePath = "$env:LOCALAPPDATA\Sustainability Demonstrator\sustainability-demonstrator.exe",
  [int]$RestartDelaySeconds = 3,
  [int]$MaintenanceExitCode = 10,
  [int]$UpdateExitCode = 0,
  [int]$UpdateWaitSeconds = 180
)

$logDir = Join-Path $env:LOCALAPPDATA 'SustainabilityDemonstrator'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir 'watchdog.log'

function Write-Log([string]$text) {
  "$(Get-Date -Format s)  $text" | Add-Content -Path $log -Encoding utf8
}

if (-not (Test-Path $ExePath)) {
  Write-Log "App not found: $ExePath"
  exit 1
}

Write-Log "Watchdog started for $ExePath"
$appName = [System.IO.Path]::GetFileNameWithoutExtension($ExePath)
$fastRestarts = 0
while ($true) {
  $started = Get-Date
  # An app started by the update installer is already running: watch that one.
  $proc = Get-Process -Name $appName -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($proc) {
    Write-Log "Taking over running app (pid $($proc.Id))."
  } else {
    $proc = Start-Process -FilePath $ExePath -PassThru
  }
  $null = $proc.Handle # keep a handle, so the exit code stays readable
  $proc.WaitForExit()
  $code = $proc.ExitCode
  if ($code -eq $MaintenanceExitCode) {
    Write-Log "Maintenance exit, watchdog ends."
    break
  }
  if ($code -eq $UpdateExitCode) {
    Write-Log "Update exit, waiting up to $UpdateWaitSeconds s for the installer to start the new version."
    $deadline = (Get-Date).AddSeconds($UpdateWaitSeconds)
    while ((Get-Date) -lt $deadline -and -not (Get-Process -Name $appName -ErrorAction SilentlyContinue)) {
      Start-Sleep -Seconds 2
    }
    $fastRestarts = 0
    continue
  }
  $runtime = ((Get-Date) - $started).TotalSeconds
  Write-Log ("App ended with code {0} after {1:N0} s, restarting." -f $code, $runtime)
  # Crash loop protection: wait longer if the app keeps dying right after start.
  if ($runtime -lt 30) { $fastRestarts++ } else { $fastRestarts = 0 }
  $delay = [Math]::Min(60, $RestartDelaySeconds * [Math]::Pow(2, [Math]::Min($fastRestarts, 5)))
  Start-Sleep -Seconds $delay
}
