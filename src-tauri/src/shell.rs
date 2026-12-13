use tauri::{webview::NewWindowResponse, Url, WebviewWindowBuilder};

fn local(url: &Url) -> bool {
    (url.scheme() == "tauri" && url.host_str() == Some("localhost"))
        || (tauri::is_dev() && url.origin().ascii_serialization() == "http://127.0.0.1:1420")
}

pub fn window(app: &tauri::App) -> tauri::Result<WebviewWindowBuilder<'_, tauri::Wry, tauri::App>> {
    Ok(
        WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
            .on_navigation(local)
            .on_new_window(|url, _| {
                if url.as_str() == "https://github.com/yhwlwl/study-planner" {
                    let _ = std::process::Command::new("/usr/bin/open")
                        .arg(url.as_str())
                        .status();
                }
                NewWindowResponse::Deny
            }),
    )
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
