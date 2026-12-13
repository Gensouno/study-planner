use documents::{document, extension, write_export};
use tauri::ipc::Request;
use tauri::Manager;

mod documents;
mod shell;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .invoke_handler(tauri::generate_handler![save_document, print_report])
        .setup(|app| {
            shell::window(app)?.build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("无法启动学习计划");
}

#[tauri::command]
async fn save_document(window: tauri::WebviewWindow, request: Request<'_>) -> Result<bool, String> {
    let (name, bytes) = document(&request)?;
    let ext = extension(&name)?;
    let file = rfd::AsyncFileDialog::new()
        .set_parent(&window)
        .set_file_name(&name)
        .add_filter(ext, &[ext])
        .save_file()
        .await;
    let Some(file) = file else { return Ok(false) };
    if file.path().extension().and_then(|s| s.to_str()) != Some(ext) {
        return Err(format!("请选择 .{ext} 文件"));
    }
    write_export(file.path(), bytes).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
fn print_report(window: tauri::WebviewWindow) -> Result<(), String> {
    window.print().map_err(|e| e.to_string())
}
