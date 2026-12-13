use tauri::Manager;

mod shell;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .setup(|app| {
            shell::window(app)?.build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("无法启动学习计划");
}
