// EngCalc desktop: a Rust (Tauri) shell around the EngCalc page (dist/index.html, with
// mathjs/KaTeX/fonts inlined, so nothing is loaded from the internet).
//
// Portable: the sheet, autosave and settings live in "EngCalc-data" next to the .exe when
// that folder is writable (USB stick, any folder); otherwise in %LOCALAPPDATA%.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::{Path, PathBuf};
use tauri::{WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const DATA_DIR_NAME: &str = "EngCalc-data";

/// "EngCalc-data" next to the executable, if it can be created and written to.
fn portable_data_dir() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    let dir = exe.parent()?.join(DATA_DIR_NAME);
    std::fs::create_dir_all(&dir).ok()?;
    let probe = dir.join(".write-test");
    std::fs::write(&probe, b"ok").ok()?;
    let _ = std::fs::remove_file(&probe);
    Some(dir)
}

fn filter_for(ext: &str) -> (&'static str, &'static [&'static str]) {
    match ext.to_ascii_lowercase().as_str() {
        "json" => ("MekCalc sheet (JSON)", &["json"]),
        "sm" => ("SMath Studio worksheet", &["sm"]),
        "html" | "htm" => ("Web page (single file)", &["html", "htm"]),
        _ => ("All files", &["*"]),
    }
}

/// Write via a temporary file and rename, so a failed write never leaves a half-written file.
fn write_atomic(path: &Path, contents: &str) -> std::io::Result<()> {
    let tmp = path.with_extension(format!(
        "{}.tmp",
        path.extension().and_then(|e| e.to_str()).unwrap_or("")
    ));
    std::fs::write(&tmp, contents.as_bytes())?;
    if let Err(e) = std::fs::rename(&tmp, path) {
        // rename can fail across some network shares: fall back to a direct write.
        let _ = std::fs::remove_file(&tmp);
        std::fs::write(path, contents.as_bytes()).map_err(|_| e)?;
    }
    Ok(())
}

/// Native "Save as" dialog; returns the saved path, or None when the user cancels.
#[tauri::command]
async fn save_file(window: WebviewWindow, name: String, contents: String) -> Result<Option<String>, String> {
    let ext = Path::new(&name)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_string();
    let (desc, exts) = filter_for(&ext);
    let picked = rfd::AsyncFileDialog::new()
        .set_title("Save")
        .set_file_name(&name)
        .add_filter(desc, exts)
        .set_parent(&window)
        .save_file()
        .await;
    let Some(handle) = picked else { return Ok(None) };
    let mut path = handle.path().to_path_buf();
    if path.extension().is_none() && !ext.is_empty() {
        path.set_extension(&ext);
    }
    write_atomic(&path, &contents).map_err(|e| format!("{}: {}", path.display(), e))?;
    Ok(Some(path.display().to_string()))
}

fn main() {
    let result = tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_file])
        .setup(|app| {
            let mut builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title(format!("MekCalc {}", app.package_info().version))
                .inner_size(1400.0, 900.0)
                .min_inner_size(640.0, 480.0)
                .maximized(true);
            if let Some(dir) = portable_data_dir() {
                builder = builder.data_directory(dir);
            }
            builder.build()?;
            Ok(())
        })
        .run(tauri::generate_context!());

    if let Err(err) = result {
        rfd::MessageDialog::new()
            .set_level(rfd::MessageLevel::Error)
            .set_title("MekCalc could not start")
            .set_description(format!(
                "{err}\n\nMekCalc needs the Microsoft Edge WebView2 Runtime, which is part of Windows 10/11. \
                 If it was removed, install it from https://developer.microsoft.com/microsoft-edge/webview2/"
            ))
            .show();
        std::process::exit(1);
    }
}
