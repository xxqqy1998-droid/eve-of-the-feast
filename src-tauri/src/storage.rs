use serde::Serialize;
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};

const MAX_MOD_FILE_BYTES: u64 = 32 * 1024 * 1024;
const MAX_DIR_MOD_FILES: usize = 512;
const MAX_DIR_DEPTH: usize = 8;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct LocalModFileBytes {
    pub path: String,
    pub bytes: Vec<u8>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum LocalModDiskEntry {
    Zip {
        name: String,
        bytes: Vec<u8>,
    },
    Directory {
        name: String,
        files: Vec<LocalModFileBytes>,
    },
}

pub fn save_paths(base_dir: &Path) -> (PathBuf, PathBuf, PathBuf) {
    let saves_dir = base_dir.join("saves");
    (
        saves_dir.join("save.json"),
        saves_dir.join("save.bak.json"),
        saves_dir.join("save.tmp.json"),
    )
}

fn is_valid_save_json(raw: &str) -> bool {
    matches!(serde_json::from_str::<serde_json::Value>(raw), Ok(val) if val.is_object())
}

fn replace_file_atomically(tmp_path: &Path, target_path: &Path) -> Result<(), String> {
    if fs::rename(tmp_path, target_path).is_ok() {
        return Ok(());
    }
    if target_path.exists() {
        fs::remove_file(target_path)
            .map_err(|err| format!("failed to remove old target {}: {err}", target_path.display()))?;
    }
    fs::rename(tmp_path, target_path)
        .map_err(|err| format!("failed to commit {}: {err}", target_path.display()))
}

/// Write save JSON atomically using temporary flush + `.bak` double-backup rotation.
pub fn write_save_atomic_to_dir(base_dir: &Path, payload: &str) -> Result<(), String> {
    if !is_valid_save_json(payload) {
        return Err("Save payload must be a valid JSON object.".to_string());
    }

    let (primary_path, backup_path, tmp_path) = save_paths(base_dir);
    if let Some(parent) = primary_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|err| format!("failed to create saves directory: {err}"))?;
    }

    {
        let mut tmp_file = File::create(&tmp_path)
            .map_err(|err| format!("failed to create temp save file: {err}"))?;
        tmp_file
            .write_all(payload.as_bytes())
            .map_err(|err| format!("failed to write temp save file: {err}"))?;
        tmp_file
            .sync_all()
            .map_err(|err| format!("failed to sync temp save file: {err}"))?;
    }

    // Rotate only a verified healthy primary save into save.bak.json so corrupt data never overwrites backup.
    if primary_path.exists() {
        if let Ok(existing) = fs::read_to_string(&primary_path) {
            if is_valid_save_json(&existing) {
                fs::copy(&primary_path, &backup_path)
                    .map_err(|err| format!("failed to update backup save: {err}"))?;
            }
        }
    }

    replace_file_atomically(&tmp_path, &primary_path)
}

/// Read the primary save file, falling back cleanly to `save.bak.json` when corrupted or missing.
pub fn read_save_with_backup_from_dir(base_dir: &Path) -> Result<Option<String>, String> {
    let (primary_path, backup_path, _) = save_paths(base_dir);

    let primary_exists = primary_path.exists();
    if primary_exists {
        if let Ok(primary_text) = fs::read_to_string(&primary_path) {
            if is_valid_save_json(&primary_text) {
                return Ok(Some(primary_text));
            }
        }
    }

    let backup_exists = backup_path.exists();
    if backup_exists {
        if let Ok(backup_text) = fs::read_to_string(&backup_path) {
            if is_valid_save_json(&backup_text) {
                return Ok(Some(backup_text));
            }
        }
    }

    if primary_exists || backup_exists {
        return Err("Both primary and backup save files exist but failed JSON validation.".to_string());
    }

    Ok(None)
}

fn collect_mod_files_recursive(
    mod_root: &Path,
    current_dir: &Path,
    depth: usize,
    out: &mut Vec<LocalModFileBytes>,
) -> Result<(), String> {
    if depth > MAX_DIR_DEPTH {
        return Err("Local mod directory nesting exceeds maximum depth.".to_string());
    }

    let mut entries = fs::read_dir(current_dir)
        .map_err(|err| format!("failed to read mod dir {}: {err}", current_dir.display()))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|err| format!("failed to list mod dir entries: {err}"))?;
    entries.sort_by_key(|entry| entry.file_name());

    for entry in entries {
        let file_type = entry
            .file_type()
            .map_err(|err| format!("failed to inspect mod entry type: {err}"))?;
        if file_type.is_symlink() {
            continue;
        }

        let path = entry.path();
        if file_type.is_dir() {
            collect_mod_files_recursive(mod_root, &path, depth + 1, out)?;
        } else if file_type.is_file() {
            if out.len() >= MAX_DIR_MOD_FILES {
                return Err("Local mod exceeds maximum file count.".to_string());
            }
            let meta = entry
                .metadata()
                .map_err(|err| format!("failed to read mod file metadata: {err}"))?;
            if meta.len() > MAX_MOD_FILE_BYTES {
                return Err(format!("Mod file {} exceeds size limit.", path.display()));
            }
            let rel = path
                .strip_prefix(mod_root)
                .map_err(|_| "Path escapes local mod root.".to_string())?;
            let normalized = rel
                .components()
                .map(|c| c.as_os_str().to_string_lossy().into_owned())
                .collect::<Vec<_>>()
                .join("/");
            let bytes = fs::read(&path)
                .map_err(|err| format!("failed to read mod file {}: {err}", path.display()))?;
            out.push(LocalModFileBytes {
                path: normalized,
                bytes,
            });
        }
    }

    Ok(())
}

/// Scan `<base_dir>/mods/` for `.zip` archives and unpacked mod folders containing `manifest.json`.
pub fn scan_local_mods_in_dir(base_dir: &Path) -> Result<Vec<LocalModDiskEntry>, String> {
    let mods_dir = base_dir.join("mods");
    fs::create_dir_all(&mods_dir)
        .map_err(|err| format!("failed to create mods directory: {err}"))?;

    let mut dir_entries = fs::read_dir(&mods_dir)
        .map_err(|err| format!("failed to read mods directory: {err}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|err| format!("failed to enumerate mods directory: {err}"))?;
    dir_entries.sort_by_key(|entry| entry.file_name());

    let mut discovered = Vec::new();
    for entry in dir_entries {
        let file_type = entry
            .file_type()
            .map_err(|err| format!("failed to inspect entry type: {err}"))?;
        if file_type.is_symlink() {
            continue;
        }

        let path = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();
        if file_type.is_file() {
            let is_zip = path
                .extension()
                .and_then(|ext| ext.to_str())
                .is_some_and(|ext| ext.eq_ignore_ascii_case("zip"));
            if is_zip {
                let meta = entry
                    .metadata()
                    .map_err(|err| format!("failed to read zip metadata: {err}"))?;
                if meta.len() > MAX_MOD_FILE_BYTES {
                    return Err(format!("ZIP mod {} exceeds size limit.", name));
                }
                let bytes = fs::read(&path)
                    .map_err(|err| format!("failed to read zip mod {}: {err}", name))?;
                discovered.push(LocalModDiskEntry::Zip { name, bytes });
            }
        } else if file_type.is_dir() && path.join("manifest.json").is_file() {
            let mut files = Vec::new();
            collect_mod_files_recursive(&path, &path, 0, &mut files)?;
            discovered.push(LocalModDiskEntry::Directory { name, files });
        }
    }

    Ok(discovered)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn make_temp_dir(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let dir = std::env::temp_dir().join(format!("antigravity_tauri_{label}_{nanos}"));
        fs::create_dir_all(&dir).expect("create temp test dir");
        dir
    }

    #[test]
    fn atomic_write_rotates_backup_and_recovers_from_corruption() {
        let root = make_temp_dir("save_backup");
        write_save_atomic_to_dir(&root, r#"{"saveVersion":5,"progressionTokens":100}"#).unwrap();
        write_save_atomic_to_dir(&root, r#"{"saveVersion":5,"progressionTokens":250}"#).unwrap();

        let (primary, backup, _) = save_paths(&root);
        assert!(primary.exists());
        assert!(backup.exists());

        fs::write(&primary, "{corrupted json").unwrap();
        let recovered = read_save_with_backup_from_dir(&root)
            .unwrap()
            .expect("should recover from backup");
        assert!(recovered.contains("100"));

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn rejects_invalid_json_without_overwriting_existing_save() {
        let root = make_temp_dir("invalid_write");
        write_save_atomic_to_dir(&root, r#"{"saveVersion":5,"progressionTokens":77}"#).unwrap();
        assert!(write_save_atomic_to_dir(&root, "not-json").is_err());

        let loaded = read_save_with_backup_from_dir(&root).unwrap().unwrap();
        assert!(loaded.contains("77"));

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn scans_zip_and_directory_mods_with_forward_slash_paths() {
        let root = make_temp_dir("mods_scan");
        let mods_dir = root.join("mods");
        fs::create_dir_all(mods_dir.join("cream-mod/operators")).unwrap();
        fs::write(mods_dir.join("cream-mod/manifest.json"), br#"{"id":"cream-mod"}"#).unwrap();
        fs::write(mods_dir.join("cream-mod/operators/hero.json"), br#"{"id":"op-cream"}"#).unwrap();
        fs::write(mods_dir.join("bundle.zip"), b"PK\x03\x04test").unwrap();

        let entries = scan_local_mods_in_dir(&root).unwrap();
        assert_eq!(entries.len(), 2);
        assert!(matches!(
            &entries[0],
            LocalModDiskEntry::Zip { name, .. } if name == "bundle.zip"
        ));
        assert!(matches!(
            &entries[1],
            LocalModDiskEntry::Directory { name, files }
                if name == "cream-mod"
                    && files.iter().any(|f| f.path == "operators/hero.json")
        ));

        let _ = fs::remove_dir_all(&root);
    }
}
