// Test-only executable. It cannot open the shipping application's data store.
#[path = "../src/shell.rs"]
mod shell;
use tauri::webview::PageLoadEvent;

#[tauri::command]
fn verdict(app: tauri::AppHandle, ok: bool, result: String) {
    println!("{result}");
    app.exit(if ok { 0 } else { 1 });
}

fn main() {
    assert!(!tauri::is_dev(), "use --features custom-protocol");
    let mut context = tauri::generate_context!();
    context.config_mut().identifier.push_str(".acceptance");
    context.config_mut().app.windows[0].profile_identifier = Some(*b"study-smoke-0001");
    let script = std::io::read_to_string(std::io::stdin()).unwrap();
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![verdict])
        .setup(move |app| {
            shell::window(app)?
                .visible(false)
                .focused(false)
                .on_page_load(move |window, event| {
                    if event.event() == PageLoadEvent::Finished {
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
        .run(context)
        .unwrap();
}
