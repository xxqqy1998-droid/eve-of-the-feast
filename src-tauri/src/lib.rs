pub mod storage;

use tauri::Manager;

#[tauri::command]
fn read_save_with_backup(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let app_dir = app
        .path()
        .app_data_dir()
        .map_err(|err| format!("failed to resolve app data dir: {err}"))?;
    storage::read_save_with_backup_from_dir(&app_dir)
}

#[tauri::command]
fn write_save_atomic(app: tauri::AppHandle, payload: String) -> Result<(), String> {
    let app_dir = app
        .path()
        .app_data_dir()
        .map_err(|err| format!("failed to resolve app data dir: {err}"))?;
    storage::write_save_atomic_to_dir(&app_dir, &payload)
}

#[tauri::command]
fn scan_local_mods_dir(app: tauri::AppHandle) -> Result<Vec<storage::LocalModDiskEntry>, String> {
    let app_dir = app
        .path()
        .app_data_dir()
        .map_err(|err| format!("failed to resolve app data dir: {err}"))?;
    storage::scan_local_mods_in_dir(&app_dir)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            read_save_with_backup,
            write_save_atomic,
            scan_local_mods_dir
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
