// Test-only executable. It cannot open the shipping application's data store.
#[path = "../src/shell.rs"]
mod shell;
use tauri::{webview::PageLoadEvent, Manager};
#[path = "../src/documents.rs"]
mod documents;

// Exercise the production IPC parser and atomic writer without opening a
// save panel on a user's desktop. The only destination is a temporary folder.
#[tauri::command]
fn save_document(
    window: tauri::WebviewWindow,
    request: tauri::ipc::Request<'_>,
) -> Result<bool, String> {
    let (name, bytes) = documents::document(&request)?;
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join(name);
    documents::write_export(&path, bytes).unwrap();
    assert_eq!(std::fs::read(&path).unwrap(), bytes);
    let ext = path.extension().unwrap().to_str().unwrap();
    match ext {
        "png" => assert!(bytes.starts_with(b"\x89PNG")),
        "json" => {
            let text = std::str::from_utf8(bytes).unwrap();
            assert!(text.contains("合成单元") && !text.contains("access_token"));
        }
        "ics" => assert!(std::str::from_utf8(bytes)
            .unwrap()
            .contains("BEGIN:VCALENDAR")),
        _ => {}
    }
    window.eval(format!("window.saved.push('{ext}')")).unwrap();
    Ok(true)
}

#[tauri::command]
fn print_report(window: tauri::WebviewWindow) {
    window.eval("window.printRequests++").unwrap();
}

fn main() {
    assert!(!tauri::is_dev(), "use --features custom-protocol");
    let mut context = tauri::generate_context!();
    context.config_mut().identifier.push_str(".acceptance");
    context.config_mut().app.windows[0].profile_identifier = Some(*b"study-smoke-0001");
    let script = std::io::read_to_string(std::io::stdin()).unwrap();
    tauri::Builder::default()
        .on_window_event(shell::on_window_event)
        .invoke_handler(tauri::generate_handler![save_document, print_report])
        .setup(move |app| {
            shell::window(app)?
                .background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled)
                .visible(false)
                .focused(false)
                .on_document_title_changed(|w, title| {
                    if title.starts_with("WK-STEP:") {
                        eprintln!("{title}");
                    }
                    if let Some(result) = title.strip_prefix("WK-RESULT:") {
                        println!("{result}");
                        w.app_handle()
                            .exit(if result.ends_with("PASS") { 0 } else { 1 });
                    }
                })
                .on_page_load(move |window, event| {
                    if event.event() == PageLoadEvent::Finished {
                        eprintln!("WebView loaded");
                        window.eval(&script).unwrap();
                    }
                })
                .build()?;
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_secs(45));
                handle.exit(2);
            });
            Ok(())
        })
        .build(context)
        .unwrap()
        .run(shell::on_run_event);
}
