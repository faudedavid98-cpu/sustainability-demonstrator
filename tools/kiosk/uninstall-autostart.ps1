<#
  Removes the autostart task of install-autostart.ps1 (AP11).
#>
[CmdletBinding(SupportsShouldProcess)]
param([string]$TaskName = 'SustainabilityDemonstratorKiosk')

$task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if (-not $task) { Write-Host "No task '$TaskName' found."; return }
if ($PSCmdlet.ShouldProcess($TaskName, 'Unregister logon task')) {
  Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  Write-Host "Autostart removed."
}
