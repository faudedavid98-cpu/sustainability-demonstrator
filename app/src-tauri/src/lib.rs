use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, OnceLock};
use std::time::{Duration, Instant};

use tauri::{Manager, WindowEvent};

/// Exit code of the hidden maintenance exit. The watchdog (tools/kiosk/watchdog.ps1)
/// stops only on this code and restarts the app after any other end.
const MAINTENANCE_EXIT_CODE: i32 = 10;
/// Exit code when the page stops responding; the watchdog then starts a fresh app.
const UNRESPONSIVE_EXIT_CODE: i32 = 3;
/// The page reports every few seconds; after this long without a report it counts as hung.
const HEARTBEAT_TIMEOUT: Duration = Duration::from_secs(30);
const CHECK_INTERVAL: Duration = Duration::from_secs(5);

#[derive(Default)]
struct KioskState {
    /// Set right before the maintenance exit, so the close guard lets the window go.
    allow_close: AtomicBool,
    /// Time of the last heartbeat in ms since app start (monotonic clock); 0 until the first one.
    last_heartbeat_ms: AtomicU64,
}

/// Milliseconds since app start on a monotonic clock, so clock changes (NTP at boot)
/// neither disable the hang detection nor trigger it. Never 0 once read.
fn now_ms() -> u64 {
    static START: OnceLock<Instant> = OnceLock::new();
    START.get_or_init(Instant::now).elapsed().as_millis() as u64 + 1
}

/// Called by the page every few seconds while it is alive (renderer crash detection).
#[tauri::command]
fn kiosk_heartbeat(state: tauri::State<'_, Arc<KioskState>>) {
    state.last_heartbeat_ms.store(now_ms(), Ordering::Relaxed);
}

/// Hidden maintenance exit for staff (gesture plus confirmation in the page).
#[tauri::command]
fn kiosk_exit(app: tauri::AppHandle, state: tauri::State<'_, Arc<KioskState>>) {
    state.allow_close.store(true, Ordering::SeqCst);
    app.exit(MAINTENANCE_EXIT_CODE);
}

/// True in release builds with the self-updater (feature "updater"), false in local builds.
#[tauri::command]
fn updater_enabled() -> bool {
    cfg!(feature = "updater")
}

/// Path of the running program, shown in the service corner, so staff can see
/// whether the installed app (with updates) or a local build is running.
#[tauri::command]
fn exe_path() -> String {
    std::env::current_exe()
        .map(|p| p.display().to_string())
        .unwrap_or_default()
}

/// Watches the heartbeat. A hung or crashed page cannot be relied on to recover
/// (a reload waits for the busy renderer), so the app ends and the watchdog
/// (tools/kiosk/watchdog.ps1) starts a fresh one.
fn spawn_heartbeat_monitor(app: tauri::AppHandle, state: Arc<KioskState>) {
    std::thread::spawn(move || loop {
        std::thread::sleep(CHECK_INTERVAL);
        let last = state.last_heartbeat_ms.load(Ordering::Relaxed);
        if last == 0 {
            continue; // page still starting
        }
        if Duration::from_millis(now_ms().saturating_sub(last)) < HEARTBEAT_TIMEOUT {
            continue;
        }
        state.allow_close.store(true, Ordering::SeqCst);
        app.exit(UNRESPONSIVE_EXIT_CODE);
        // if the regular exit hangs on the busy webview, end the process hard
        std::thread::sleep(Duration::from_secs(5));
        std::process::exit(UNRESPONSIVE_EXIT_CODE);
    });
}

/// Puts the kiosk window on the display named in the environment variable
/// SD_KIOSK_DISPLAY (Windows display number, e.g. "2" for \\.\DISPLAY2), then shows it.
/// Without the variable the window stays on the main display.
fn place_on_display(window: &tauri::WebviewWindow) {
    if let Ok(wanted) = std::env::var("SD_KIOSK_DISPLAY") {
        let suffix = format!("DISPLAY{}", wanted.trim());
        let target = window.available_monitors().ok().and_then(|monitors| {
            monitors
                .into_iter()
                .find(|m| m.name().is_some_and(|n| n.ends_with(&suffix)))
        });
        if let Some(monitor) = target {
            let fullscreen = window.is_fullscreen().unwrap_or(false);
            let _ = window.set_fullscreen(false);
            let _ = window.set_position(*monitor.position());
            let _ = window.set_size(*monitor.size());
            if fullscreen {
                let _ = window.set_fullscreen(true);
            }
        }
    }
    let _ = window.show();
    let _ = window.set_focus();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let state = Arc::new(KioskState::default());
    let guard_state = state.clone();

    let builder = tauri::Builder::default();

    // Self-update (release builds only): checks the public release repository,
    // installs only when the presenter presses the button (see app/src/update).
    // On Windows the updater ends the app with exit code 0 and the installer starts it
    // again; the watchdog (tools/kiosk/watchdog.ps1) waits for that instead of restarting.
    #[cfg(feature = "updater")]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init());

    builder
        .manage(state.clone())
        .invoke_handler(tauri::generate_handler![kiosk_heartbeat, kiosk_exit, updater_enabled, exe_path])
        .on_window_event(move |_window, event| {
            // Alt+F4 and other close requests are ignored in release builds (kiosk).
            if let WindowEvent::CloseRequested { api, .. } = event {
                if !cfg!(debug_assertions) && !guard_state.allow_close.load(Ordering::SeqCst) {
                    api.prevent_close();
                }
            }
        })
        .setup(move |app| {
            let _ = now_ms(); // start the monotonic clock
            if let Some(window) = app.get_webview_window("main") {
                place_on_display(&window);
            }
            // release only: in development a breakpoint or a throttled window must not end the app
            if !cfg!(debug_assertions) {
                spawn_heartbeat_monitor(app.handle().clone(), state);
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running the kiosk application");
}
