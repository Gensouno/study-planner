// Keep the AppKit roles so standard shortcuts and responder-chain actions
// still work in text fields and the main window.
use tauri::{
    menu::{
        AboutMetadata, Menu, PredefinedMenuItem as Native, Submenu, HELP_SUBMENU_ID,
        WINDOW_SUBMENU_ID,
    },
    AppHandle,
};

pub fn chinese_menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let about = AboutMetadata {
        name: Some("序进XUJIN".into()),
        version: Some(app.package_info().version.to_string()),
        ..Default::default()
    };
    let application = Submenu::with_items(
        app,
        "序进XUJIN",
        true,
        &[
            &Native::about(app, Some("关于序进XUJIN"), Some(about))?,
            &Native::separator(app)?,
            &Native::services(app, Some("服务"))?,
            &Native::separator(app)?,
            &Native::hide(app, Some("隐藏序进XUJIN"))?,
            &Native::hide_others(app, Some("隐藏其他"))?,
            &Native::show_all(app, Some("全部显示"))?,
            &Native::separator(app)?,
            &Native::quit(app, Some("退出序进XUJIN"))?,
        ],
    )?;
    let file = Submenu::with_items(
        app,
        "文件",
        true,
        &[&Native::close_window(app, Some("关闭窗口"))?],
    )?;
    let edit = Submenu::with_items(
        app,
        "编辑",
        true,
        &[
            &Native::undo(app, Some("撤销"))?,
            &Native::redo(app, Some("重做"))?,
            &Native::separator(app)?,
            &Native::cut(app, Some("剪切"))?,
            &Native::copy(app, Some("拷贝"))?,
            &Native::paste(app, Some("粘贴"))?,
            &Native::select_all(app, Some("全选"))?,
        ],
    )?;
    let view = Submenu::with_items(
        app,
        "显示",
        true,
        &[&Native::fullscreen(app, Some("切换全屏"))?],
    )?;
    let window = Submenu::with_id_and_items(
        app,
        WINDOW_SUBMENU_ID,
        "窗口",
        true,
        &[
            &Native::minimize(app, Some("最小化"))?,
            &Native::maximize(app, Some("缩放"))?,
            &Native::separator(app)?,
            &Native::close_window(app, Some("关闭窗口"))?,
        ],
    )?;
    let help = Submenu::with_id(app, HELP_SUBMENU_ID, "帮助", true)?;
    Menu::with_items(app, &[&application, &file, &edit, &view, &window, &help])
}
