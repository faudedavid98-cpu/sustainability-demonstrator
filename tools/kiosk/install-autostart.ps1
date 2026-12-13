<#
  Autostart for the kiosk app (AP11).
  Creates a scheduled task that starts the watchdog (and with it the app)
  when the given user logs on. Remove it again with uninstall-autostart.ps1.
  Run on the kiosk PC as the kiosk user. -WhatIf only shows what would happen.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
  [string]$ExePath = "$env:LOCALAPPDATA\Sustainability Demonstrator\sustainability-demonstrator.exe",
  [string]$TaskName = 'SustainabilityDemonstratorKiosk'
)

$watchdog = Join-Path $PSScriptRoot 'watchdog.ps1'
if (-not (Test-Path $ExePath)) { throw "App not found: $ExePath (install the app first)" }

$user = "$env:USERDOMAIN\$env:USERNAME"
$arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$watchdog`" -ExePath `"$ExePath`""
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $arguments
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
# The watchdog itself restarts the app; the task restarts the watchdog if it should die.
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
  -MultipleInstances IgnoreNew
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited

if ($PSCmdlet.ShouldProcess($TaskName, "Register logon task for $user")) {
  Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings `
    -Principal $principal -Description 'Starts the Sustainability Demonstrator kiosk with watchdog.' -Force | Out-Null
  Write-Host "Autostart set up: task '$TaskName' for $user."
}
