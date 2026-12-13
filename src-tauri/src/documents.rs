use std::{io::Write, path::Path};
use tauri::ipc::{InvokeBody, Request};

pub fn extension(name: &str) -> Result<&str, String> {
    if name.contains(['/', '\\', ':'])
        || name.starts_with('.')
        || name.chars().any(char::is_control)
    {
        return Err("文件名无效".into());
    }
    match Path::new(name).extension().and_then(|s| s.to_str()) {
        Some(ext @ ("json" | "csv" | "ics" | "html" | "png")) => Ok(ext),
        _ => Err("不支持此导出格式".into()),
    }
}

pub fn document<'a>(request: &'a Request<'_>) -> Result<(String, &'a [u8]), String> {
    let encoded = request
        .headers()
        .get("x-planner-name")
        .and_then(|h| h.to_str().ok())
        .ok_or("未提供文件名")?;
    let name = percent_encoding::percent_decode_str(encoded)
        .decode_utf8()
        .map_err(|_| "文件名无效")?
        .into_owned();
    extension(&name)?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("文件内容无效".into());
    };
    if bytes.is_empty() {
        return Err("文件内容为空".into());
    }
    Ok((name, bytes))
}

// Only the native save panel supplies the destination. Write a sibling file
// first so a failed export never truncates an existing backup.
pub fn write_export(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut file =
        tempfile::NamedTempFile::new_in(path.parent().ok_or(std::io::ErrorKind::InvalidInput)?)?;
    file.write_all(bytes)?;
    file.as_file().sync_all()?;
    file.persist(path)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn restrict_suggested_names() {
        assert_eq!(extension("学习记录.csv").unwrap(), "csv");
        for bad in [
            "../a.csv",
            "/tmp/a.json",
            "test.sh",
            ".app",
            "hidden:dir.png",
        ] {
            assert!(extension(bad).is_err());
        }
    }
    #[test]
    fn output_replaces_only_selected_file() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("plan.json");
        write_export(&file, b"previous").unwrap();
        write_export(&file, b"new").unwrap();
        assert_eq!(std::fs::read(file).unwrap(), b"new");
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }
}
