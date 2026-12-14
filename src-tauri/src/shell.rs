use tauri::{webview::NewWindowResponse, Manager, Url, WebviewWindow, WebviewWindowBuilder};

fn local(url: &Url) -> bool {
    (url.scheme() == "tauri" && url.host_str() == Some("localhost"))
        || (tauri::is_dev() && url.origin().ascii_serialization() == "http://127.0.0.1:1420")
}

pub fn window(app: &tauri::App) -> tauri::Result<WebviewWindowBuilder<'_, tauri::Wry, tauri::App>> {
    Ok(
        WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
            .on_navigation(local)
            .on_new_window(|url, _| {
                if matches!(
                    url.as_str(),
                    "https://github.com/Gensouno/study-planner"
                        | "https://github.com/Gensouno/xujin"
                        | "https://github.com/yhwlwl/study-planner"
                ) {
                    let _ = std::process::Command::new("/usr/bin/open")
                        .arg(url.as_str())
                        .status();
                }
                NewWindowResponse::Deny
            }),
    )
}

pub fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
        sync_window_chrome(&window);
    }
}

pub fn sync_window_chrome(window: &WebviewWindow) {
    #[cfg(not(target_os = "macos"))]
    let _ = window;
    #[cfg(target_os = "macos")]
    {
        use objc2_app_kit::{NSView, NSWindow, NSWindowButton};
        let web_window = window.clone();
        let _ = window.with_webview(move |native| {
            // Tauri runs this callback on the AppKit thread. These borrowed
            // pointers are the live NSWindow and WKWebView (an NSView).
            let center = unsafe {
                let window = &*native.ns_window().cast::<NSWindow>();
                let view = &*native.inner().cast::<NSView>();
                window
                    .standardWindowButton(NSWindowButton::CloseButton)
                    .and_then(|close| {
                        let bounds = view.bounds();
                        let rect = close.convertRect_toView(close.bounds(), Some(view));
                        let mid = rect.origin.y + rect.size.height / 2.0;
                        let y = if view.isFlipped() {
                            mid - bounds.origin.y
                        } else {
                            bounds.origin.y + bounds.size.height - mid
                        };
                        (y.is_finite() && (0.0..54.0).contains(&y)).then_some(y)
                    })
            };
            // Full screen or title-bar transitions can temporarily have no
            // native control in the viewport. Retain the last usable center.
            if let Some(y) = center {
                let _ = web_window.eval(format!(
                    "document.documentElement?.style.setProperty('--mac-traffic-center','{y}px')"
                ));
            }
        });
    }
}

pub fn on_window_event(window: &tauri::Window, event: &tauri::WindowEvent) {
    if cfg!(target_os = "macos") && window.label() == "main" {
        if let tauri::WindowEvent::CloseRequested { api, .. } = event {
            if window.hide().is_ok() {
                api.prevent_close();
            }
        }
        if matches!(
            event,
            tauri::WindowEvent::Resized(_)
                | tauri::WindowEvent::ScaleFactorChanged { .. }
                | tauri::WindowEvent::Focused(true)
        ) {
            if let Some(web_window) = window.get_webview_window("main") {
                sync_window_chrome(&web_window);
            }
        }
    }
}

pub fn on_run_event(app: &tauri::AppHandle, event: tauri::RunEvent) {
    #[cfg(target_os = "macos")]
    if let tauri::RunEvent::Reopen { .. } = event {
        show_main_window(app);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_bundled_navigation_and_explicit_dev_origin() {
        assert!(local(
            &Url::parse("tauri://localhost/index.html#today").unwrap()
        ));
        for address in [
            "file:///tmp/test",
            "https://github.com",
            "tauri://localhost.example/",
            "http://127.0.0.1:5186/",
        ] {
            assert!(!local(&Url::parse(address).unwrap()));
        }
        assert_eq!(
            local(&Url::parse("http://127.0.0.1:1420").unwrap()),
            tauri::is_dev()
        );
    }
}
