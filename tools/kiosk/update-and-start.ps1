<#
  Update and start the kiosk app on a test PC (e.g. David's laptop).

  1. Fetches the latest main from GitHub.
  2. Builds the app again, but only if main has changed since the last build.
     The build happens in its own copy (git worktree, default
     %USERPROFILE%\SustainabilityDemonstrator-Kiosk\build), so the normal
     working folder and any branch checked out there are never touched.
  3. Starts the app in kiosk mode, only on display 2 (SD_KIOSK_DISPLAY).
     Without that display the app is not started, so it never covers the
     main screen (the kiosk blocks Alt+F4).

  Without network the last build is started. Changes nothing in Windows.
  Leave the kiosk with the maintenance exit: 5x tap top left, "Kiosk beenden".

  Parameters:
    -Repo <path>      the git working folder (default: two levels above this script)
    -Display 2        Windows display number for the kiosk
    -BuildDir <path>  where the build copy lives
    -ForceBuild       build even if main has not changed
    -NoStart          only update and build, do not start
    -NoPause          do not wait for a key at the end (for automated runs)
#>
param(
  [string]$Repo = (Join-Path $PSScriptRoot '..\..'),
  [int]$Display = 2,
  [string]$BuildDir = (Join-Path $env:USERPROFILE 'SustainabilityDemonstrator-Kiosk\build'),
  [switch]$ForceBuild,
  [switch]$NoStart,
  [switch]$NoPause
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path $Repo).Path
$exe = Join-Path $BuildDir 'app\src-tauri\target\release\sustainability-demonstrator.exe'
$stamp = Join-Path $BuildDir '.kiosk-built-commit'

function Say([string]$text) { Write-Host $text -ForegroundColor Cyan }

function Stop-WithMessage([string]$text) {
  Write-Host ''
  Write-Host $text -ForegroundColor Red
  if (-not $NoPause) { Read-Host 'Enter druecken zum Schliessen' | Out-Null }
  exit 1
}

function Invoke-Native([string]$what, [scriptblock]$block) {
  & $block
  if ($LASTEXITCODE -ne 0) { throw "$what fehlgeschlagen (Code $LASTEXITCODE)" }
}

function Test-Display([int]$number) {
  Add-Type -AssemblyName System.Windows.Forms
  [System.Windows.Forms.Screen]::AllScreens |
    Where-Object { $_.DeviceName -like "*DISPLAY$number" } |
    Select-Object -First 1
}

# Already running? Do not start a second kiosk window.
if (-not $NoStart -and (Get-Process -Name 'sustainability-demonstrator' -ErrorAction SilentlyContinue)) {
  Stop-WithMessage 'Der Demonstrator laeuft schon. Erst ueber den Wartungs-Ausgang beenden (5x oben links tippen).'
}

try {
  # --- 1. Fetch main ---------------------------------------------------------
  Say 'Hole den neuesten Stand von GitHub ...'
  $online = $true
  git -C $repo fetch --quiet origin main
  if ($LASTEXITCODE -ne 0) {
    $online = $false
    Write-Host 'Kein Zugriff auf GitHub, nehme den letzten gebauten Stand.' -ForegroundColor Yellow
  }

  # --- 2. Build copy on main -------------------------------------------------
  if (-not (Test-Path (Join-Path $BuildDir '.git'))) {
    if (-not $online) { throw 'Noch kein gebauter Stand vorhanden und kein Zugriff auf GitHub.' }
    Say "Lege die Bau-Kopie an: $BuildDir"
    New-Item -ItemType Directory -Force -Path (Split-Path $BuildDir) | Out-Null
    git -C $repo worktree prune
    Invoke-Native 'Bau-Kopie anlegen' { git -C $repo worktree add --detach $BuildDir origin/main }
  }

  $built = if (Test-Path $stamp) { (Get-Content $stamp -Raw).Trim() } else { '' }
  $target = if ($online) { (git -C $repo rev-parse origin/main).Trim() } else { $built }

  $needsBuild = $ForceBuild -or -not (Test-Path $exe) -or ($target -ne $built)
  if ($needsBuild) {
    if (-not $target) { throw 'Kein Stand zum Bauen vorhanden.' }
    $before = (git -C $BuildDir rev-parse HEAD).Trim()
    Invoke-Native 'Stand wechseln' { git -C $BuildDir checkout --quiet --force --detach $target }
    Say ('Neuer Stand: ' + (git -C $BuildDir log -1 --format='%h %s'))

    Say 'Lade 3D-Dateien (Git LFS) ...'
    Invoke-Native 'Git LFS' { git -C $BuildDir lfs pull }

    # Dependencies only when the lock file changed or are missing.
    $lockChanged = [bool](git -C $BuildDir diff --name-only $before $target -- package-lock.json)
    if ($lockChanged -or -not (Test-Path (Join-Path $BuildDir 'node_modules'))) {
      Say 'Installiere Abhaengigkeiten (npm ci) ...'
      Push-Location $BuildDir
      try { Invoke-Native 'npm ci' { npm ci --no-audit --no-fund } } finally { Pop-Location }
    }

    Say 'Baue die App (beim ersten Mal einige Minuten) ...'
    Push-Location (Join-Path $BuildDir 'app')
    try { Invoke-Native 'Bauen' { npx tauri build --no-bundle } } finally { Pop-Location }

    if (-not (Test-Path $exe)) { throw "Nach dem Bauen fehlt die App: $exe" }
    Set-Content -Path $stamp -Value $target -Encoding ascii

    # The desktop shortcut runs a copy of this script; keep it current (used from the next start on).
    $fresh = Join-Path $BuildDir 'tools\kiosk\update-and-start.ps1'
    if ((Test-Path $fresh) -and ($PSCommandPath -like "$env:USERPROFILE\SustainabilityDemonstrator-Kiosk\*")) {
      Copy-Item $fresh $PSCommandPath -Force
    }
    Say 'Bauen fertig.'
  }
  else {
    Say 'App ist schon auf dem neuesten Stand.'
  }
}
catch {
  if (Test-Path $exe) {
    Write-Host "Aktualisieren fehlgeschlagen: $($_.Exception.Message)" -ForegroundColor Yellow
    Write-Host 'Starte den letzten funktionierenden Stand.' -ForegroundColor Yellow
  }
  else {
    Stop-WithMessage "Aktualisieren fehlgeschlagen: $($_.Exception.Message)"
  }
}

if ($NoStart) { exit 0 }

# --- 3. Start on the kiosk display only --------------------------------------
$libRs = Join-Path $BuildDir 'app\src-tauri\src\lib.rs'
if (-not (Select-String -Path $libRs -Pattern 'SD_KIOSK_DISPLAY' -Quiet)) {
  Stop-WithMessage 'Dieser Stand kann den Bildschirm noch nicht waehlen. Nicht gestartet, damit der Hauptbildschirm frei bleibt.'
}
if (-not (Test-Display $Display)) {
  Stop-WithMessage "Bildschirm $Display ist nicht angeschlossen. Nicht gestartet, damit der Hauptbildschirm frei bleibt."
}

Say ("Starte den Demonstrator auf Bildschirm $Display (Stand " + (git -C $BuildDir log -1 --format='%h vom %cd' --date=format:'%d.%m.%Y %H:%M') + ').')
$env:SD_KIOSK_DISPLAY = "$Display"
Start-Process -FilePath $exe -WorkingDirectory (Split-Path $exe)
