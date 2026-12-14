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

#[cfg(target_os = "macos")]
#[path = "../src/macos_menu.rs"]
mod macos_menu;

#[cfg(target_os = "macos")]
fn assert_macos_menu(app: &tauri::App) -> tauri::Result<()> {
    use tauri::menu::{HELP_SUBMENU_ID, WINDOW_SUBMENU_ID};

    let menu = app.menu().expect("native menu");
    let submenus = menu.items()?;
    let titles = submenus
        .iter()
        .map(|item| item.as_submenu_unchecked().text())
        .collect::<tauri::Result<Vec<_>>>()?;
    assert_eq!(
        titles,
        ["序进XUJIN", "文件", "编辑", "显示", "窗口", "帮助"]
    );
    assert!(menu.get(WINDOW_SUBMENU_ID).is_some());
    assert!(menu.get(HELP_SUBMENU_ID).is_some());
    for (index, text) in [
        (0, "退出序进XUJIN"),
        (1, "关闭窗口"),
        (2, "粘贴"),
        (3, "切换全屏"),
        (4, "最小化"),
    ] {
        let items = submenus[index].as_submenu_unchecked().items()?;
        assert!(
            items.iter().any(|item| item
                .as_predefined_menuitem()
                .and_then(|item| item.text().ok())
                .is_some_and(|label| label == text)),
            "{text}"
        );
    }
    eprintln!("macOS Chinese menu and native command roles verified");
    Ok(())
}

fn main() {
    assert!(!tauri::is_dev(), "use --features custom-protocol");
    let mut context = tauri::generate_context!();
    context.config_mut().identifier.push_str(".acceptance");
    let profile =
        std::env::var("XUJIN_WK_TEST_PROFILE").unwrap_or_else(|_| "study-smoke-0001".into());
    context.config_mut().app.windows[0].profile_identifier = Some(
        profile
            .as_bytes()
            .try_into()
            .expect("16-byte WK test profile"),
    );
    let script = std::io::read_to_string(std::io::stdin()).unwrap();
    let builder = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let builder = builder.menu(macos_menu::chinese_menu);

    builder
        .on_window_event(shell::on_window_event)
        .invoke_handler(tauri::generate_handler![save_document, print_report])
        .setup(move |app| {
            #[cfg(target_os = "macos")]
            assert_macos_menu(app)?;
            shell::window(app)?
                .background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled)
                .visible(false)
                .focused(false)
                .on_document_title_changed(|w, title| {
                    if title == "WK-STEP:resize-native-window"
                        || title == "WK-STEP:restore-native-window"
                    {
                        let width = if title == "WK-STEP:resize-native-window" {
                            1110.0
                        } else {
                            1200.0
                        };
                        w.set_size(tauri::LogicalSize::new(width, 780.0)).unwrap();
                    }
                    if title.starts_with("WK-STEP:") {
                        eprintln!("{title}");
                    }
                    if let Some(result) = title.strip_prefix("WK-RESULT:") {
                        println!("{result}");
                        w.app_handle()
                            .exit(if result.starts_with("PASS | ") { 0 } else { 1 });
                    }
                })
                .on_page_load(move |window, event| {
                    if event.event() == PageLoadEvent::Finished {
                        eprintln!("WebView loaded");
                        shell::sync_window_chrome(&window);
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
