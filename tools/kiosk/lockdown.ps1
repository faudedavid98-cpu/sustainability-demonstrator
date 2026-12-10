<#
  Windows lockdown for the kiosk PC (AP11). Only for the dedicated kiosk PC,
  never for a work computer. Needs an administrator PowerShell; the HKCU parts
  apply to the user who runs the script, so run it as the kiosk user with admin rights.
  -Undo restores the Windows defaults. -WhatIf only shows what would happen.
  A restart is needed afterwards (Windows key and edge swipes).

  What it does:
  - no edge swipes (action center, task view, widgets)
  - no notifications and toasts
  - screen and PC never go to sleep while on mains power
  - Windows Update does not restart between 06:00 and 23:00
  - optional -DisableWindowsKey: both Windows keys switched off (Scancode Map)
#>
[CmdletBinding(SupportsShouldProcess)]
param(
  [switch]$Undo,
  [switch]$DisableWindowsKey
)

$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw 'Please run in an administrator PowerShell.'
}

function Set-Value($path, $name, $value, $type = 'DWord') {
  if ($PSCmdlet.ShouldProcess("$path\$name", "set to $value")) {
    New-Item -Path $path -Force | Out-Null
    New-ItemProperty -Path $path -Name $name -Value $value -PropertyType $type -Force | Out-Null
  }
}
function Remove-Value($path, $name) {
  if ((Get-ItemProperty -Path $path -Name $name -ErrorAction SilentlyContinue) -and
      $PSCmdlet.ShouldProcess("$path\$name", 'remove')) {
    Remove-ItemProperty -Path $path -Name $name
  }
}

$edgeUi = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\EdgeUI'
$explorerPolicy = 'HKCU:\Software\Policies\Microsoft\Windows\Explorer'
$push = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\PushNotifications'
$wu = 'HKLM:\SOFTWARE\Microsoft\WindowsUpdate\UX\Settings'
$keyboard = 'HKLM:\SYSTEM\CurrentControlSet\Control\Keyboard Layout'

if ($Undo) {
  Remove-Value $edgeUi 'AllowEdgeSwipe'
  Remove-Value $explorerPolicy 'DisableNotificationCenter'
  Set-Value $push 'ToastEnabled' 1
  Remove-Value $keyboard 'Scancode Map'
  if ($PSCmdlet.ShouldProcess('power plan', 'standby and screen off after 30/10 min')) {
    powercfg /change standby-timeout-ac 30
    powercfg /change monitor-timeout-ac 10
  }
  Write-Host 'Lockdown removed. Please restart Windows.'
  return
}

Set-Value $edgeUi 'AllowEdgeSwipe' 0
Set-Value $explorerPolicy 'DisableNotificationCenter' 1
Set-Value $push 'ToastEnabled' 0
Set-Value $wu 'ActiveHoursStart' 6
Set-Value $wu 'ActiveHoursEnd' 23
if ($PSCmdlet.ShouldProcess('power plan', 'never sleep, screen always on (mains power)')) {
  powercfg /change standby-timeout-ac 0
  powercfg /change monitor-timeout-ac 0
  powercfg /change hibernate-timeout-ac 0
}
if ($DisableWindowsKey) {
  # Scancode Map: header, 3 entries (LWin E05B and RWin E05C mapped to nothing), terminator.
  $map = [byte[]](0,0,0,0, 0,0,0,0, 3,0,0,0, 0,0,0x5B,0xE0, 0,0,0x5C,0xE0, 0,0,0,0)
  Set-Value $keyboard 'Scancode Map' $map 'Binary'
}
Write-Host 'Lockdown set. Please restart Windows.'
