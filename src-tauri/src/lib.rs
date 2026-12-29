use base64::Engine;
use serde::{Deserialize, Serialize};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SaveFile {
    path: String,
    data_url: String,
}

fn mime_from_ext(p: &std::path::Path) -> &'static str {
    match p
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_lowercase())
        .as_deref()
    {
        Some("png") => "image/png",
        Some("jpg") | Some("jpeg") => "image/jpeg",
        Some("webp") => "image/webp",
        Some("bmp") => "image/bmp",
        Some("gif") => "image/gif",
        Some("pdf") => "application/pdf",
        Some("txt") => "text/plain",
        Some("csv") => "text/csv",
        _ => "application/octet-stream",
    }
}

fn read_image_file(p: &std::path::Path) -> Result<String, String> {
    let bytes = std::fs::read(p).map_err(|e| e.to_string())?;
    let mime = mime_from_ext(p);
    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
    Ok(format!("data:{};base64,{}", mime, b64))
}

#[tauri::command(async)]
async fn open_url(app: tauri::AppHandle, url: String) -> Result<(), String> {
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
async fn read_document_file(
    app: tauri::AppHandle,
) -> Result<Option<(String, String, u64)>, String> {
    let file = app
        .dialog()
        .file()
        .add_filter(
            "Документ",
            &["pdf", "png", "jpg", "jpeg", "webp", "bmp", "txt", "csv"],
        )
        .blocking_pick_file();
    match file {
        Some(f) => {
            let p = f.into_path().map_err(|e| e.to_string())?;
            let bytes = std::fs::read(&p).map_err(|e| e.to_string())?;
            let size = bytes.len() as u64;
            let mime = mime_from_ext(&p);
            let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
            let name = p
                .file_name()
                .map(|s| s.to_string_lossy().into_owned())
                .unwrap_or_default();
            Ok(Some((format!("data:{};base64,{}", mime, b64), name, size)))
        }
        None => Ok(None),
    }
}

#[tauri::command(async)]
async fn open_material(
    app: tauri::AppHandle,
    data_url: String,
    name: String,
) -> Result<(), String> {
    let payload = data_url
        .split_once(",")
        .map(|(_, b64)| b64)
        .ok_or("bad data url")?;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(payload)
        .map_err(|e| e.to_string())?;
    let safe: String = name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let ts = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let path = std::env::temp_dir().join(format!("boardmarker-{}-{}", ts, safe));
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    app.opener()
        .open_path(path.to_string_lossy(), None::<&str>)
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
async fn open_project_folder(
    app: tauri::AppHandle,
) -> Result<Option<(String, String, bool)>, String> {
    let file = app.dialog().file().blocking_pick_folder();
    match file {
        Some(f) => {
            let dir = f.into_path().map_err(|e| e.to_string())?;
            let pj = dir.join("project.json");
            if pj.is_file() {
                let raw = std::fs::read_to_string(&pj).map_err(|e| e.to_string())?;
                let mut val: serde_json::Value =
                    serde_json::from_str(&raw).map_err(|e| e.to_string())?;
                relativize_walk(&mut val, &dir);
                let json = serde_json::to_string(&val).map_err(|e| e.to_string())?;
                Ok(Some((json, dir.to_string_lossy().into_owned(), true)))
            } else {
                let mut candidates: Vec<std::path::PathBuf> = Vec::new();
                if let Ok(rd) = std::fs::read_dir(&dir) {
                    for e in rd.flatten() {
                        let p = e.path();
                        if let Some(ext) = p.extension().and_then(|x| x.to_str()) {
                            if ext.eq_ignore_ascii_case("boardmarker")
                                || ext.eq_ignore_ascii_case("json")
                            {
                                candidates.push(p);
                            }
                        }
                    }
                }
                if candidates.len() == 1 {
                    let raw =
                        std::fs::read_to_string(&candidates[0]).map_err(|e| e.to_string())?;
                    Ok(Some((raw, dir.to_string_lossy().into_owned(), false)))
                } else {
                    Err("В выбранной папке нет project.json (или несколько файлов проекта)".into())
                }
            }
        }
        None => Ok(None),
    }
}

fn relativize_walk(v: &mut serde_json::Value, base: &std::path::Path) {
    match v {
        serde_json::Value::Object(map) => {
            for (k, val) in map.iter_mut() {
                if k == "src" || k == "scopeImg" || k == "data" {
                    if let serde_json::Value::String(s) = val {
                        if s.starts_with("images/") || s.starts_with("docs/") {
                            let p = base.join(s.as_str());
                            if let Ok(data) = read_image_file(&p) {
                                *s = data;
                            }
                        }
                    }
                } else {
                    relativize_walk(val, base);
                }
            }
        }
        serde_json::Value::Array(arr) => {
            for x in arr.iter_mut() {
                relativize_walk(x, base);
            }
        }
        _ => {}
    }
}

#[tauri::command(async)]
async fn save_project_folder(
    app: tauri::AppHandle,
    dir: Option<String>,
    json: String,
    files: Vec<SaveFile>,
    default_name: String,
) -> Result<Option<String>, String> {
    let root = match dir {
        Some(d) => std::path::PathBuf::from(d),
        None => {
            let file = app
                .dialog()
                .file()
                .add_filter("Папка проекта BoardMarker", &["boardmarker"])
                .set_file_name(default_name)
                .blocking_save_file();
            match file {
                Some(f) => f.into_path().map_err(|e| e.to_string())?,
                None => return Ok(None),
            }
        }
    };
    if !root.is_dir() {
        std::fs::create_dir_all(&root).map_err(|e| e.to_string())?;
    }
    std::fs::create_dir_all(root.join("images")).map_err(|e| e.to_string())?;
    std::fs::create_dir_all(root.join("docs")).map_err(|e| e.to_string())?;
    for f in &files {
        if f.path.contains("..") || f.path.starts_with('/') {
            return Err("недопустимый путь файла".into());
        }
        let target = root.join(&f.path);
        if let Some(parent) = target.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let b64 = f
            .data_url
            .split_once("base64,")
            .map(|(_, s)| s)
            .ok_or("ожидается data URL")?;
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(b64)
            .map_err(|e| e.to_string())?;
        std::fs::write(&target, bytes).map_err(|e| e.to_string())?;
    }
    std::fs::write(root.join("project.json"), json).map_err(|e| e.to_string())?;
    Ok(Some(root.to_string_lossy().into_owned()))
}

#[tauri::command(async)]
async fn read_image_as_data_url(
    app: tauri::AppHandle,
) -> Result<Option<(String, String)>, String> {
    let file = app
        .dialog()
        .file()
        .add_filter("Изображение", &["png", "jpg", "jpeg", "webp", "bmp", "gif"])
        .blocking_pick_file();
    match file {
        Some(f) => {
            let p = f.into_path().map_err(|e| e.to_string())?;
            let data_url = read_image_file(&p)?;
            let name = p
                .file_stem()
                .map(|s| s.to_string_lossy().into_owned())
                .unwrap_or_default();
            Ok(Some((data_url, name)))
        }
        None => Ok(None),
    }
}

#[tauri::command(async)]
async fn read_image_path(path: String) -> Result<(String, String), String> {
    let p = std::path::PathBuf::from(path);
    let data_url = read_image_file(&p)?;
    let name = p
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_default();
    Ok((data_url, name))
}

#[tauri::command(async)]
async fn export_png(
    app: tauri::AppHandle,
    data_url: String,
    default_name: String,
) -> Result<Option<String>, String> {
    let file = app
        .dialog()
        .file()
        .add_filter("Изображение PNG", &["png"])
        .set_file_name(default_name)
        .blocking_save_file();
    match file {
        Some(f) => {
            let p = f.into_path().map_err(|e| e.to_string())?;
            let b64 = data_url
                .strip_prefix("data:image/png;base64,")
                .ok_or("ожидается PNG data URL")?;
            let bytes = base64::engine::general_purpose::STANDARD
                .decode(b64)
                .map_err(|e| e.to_string())?;
            std::fs::write(&p, bytes).map_err(|e| e.to_string())?;
            Ok(Some(p.to_string_lossy().into_owned()))
        }
        None => Ok(None),
    }
}

#[tauri::command(async)]
async fn export_pdf(
    app: tauri::AppHandle,
    data_url: String,
    default_name: String,
) -> Result<Option<String>, String> {
    let file = app
        .dialog()
        .file()
        .add_filter("Документ PDF", &["pdf"])
        .set_file_name(default_name)
        .blocking_save_file();
    match file {
        Some(f) => {
            let p = f.into_path().map_err(|e| e.to_string())?;
            let b64 = data_url
                .split_once("base64,")
                .map(|(_, s)| s)
                .ok_or("ожидается data URL")?;
            let bytes = base64::engine::general_purpose::STANDARD
                .decode(b64)
                .map_err(|e| e.to_string())?;
            std::fs::write(&p, bytes).map_err(|e| e.to_string())?;
            Ok(Some(p.to_string_lossy().into_owned()))
        }
        None => Ok(None),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            open_project_folder,
            save_project_folder,
            read_image_as_data_url,
            read_image_path,
            read_document_file,
            open_material,
            open_url,
            export_png,
            export_pdf
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn walk_real_project() {
        for root_path in [
            "/home/lenovo/Загрузки/234.boardmarker",
            "/home/lenovo/Загрузки/123.boardmarker",
        ] {
            let pj = format!("{}/project.json", root_path);
            let raw = match std::fs::read_to_string(&pj) {
                Ok(r) => r,
                Err(_) => continue,
            };
            let mut val: serde_json::Value = serde_json::from_str(&raw).unwrap();
            relativize_walk(&mut val, std::path::Path::new(root_path));
            let s = serde_json::to_string(&val).unwrap();
            let data_count = s.matches("data:").count();
            let src_keys = s.matches("\"src\":").count();
            let out = format!("/tmp/opencode/walk_{}.json", root_path.rsplit('/').next().unwrap());
            std::fs::write(&out, &s).unwrap();
            println!(
                "{}: src-ключей={}, data-url={}, размер={}",
                root_path,
                src_keys,
                data_count,
                s.len()
            );
            // проверим: каждая запись images[].src обязана стать data:
            if let Some(photos) = val.get("photos").and_then(|v| v.as_array()) {
                for (pi, ph) in photos.iter().enumerate() {
                    if let Some(imgs) = ph.get("images").and_then(|v| v.as_array()) {
                        for (ii, im) in imgs.iter().enumerate() {
                            let src = im.get("src").map(|x| x.as_str().unwrap_or("НЕ СТРОКА"));
                            println!(
                                "  photo[{}].images[{}].src = {:?}",
                                pi,
                                ii,
                                src.map(|x| &x[..x.len().min(30)])
                            );
                        }
                    }
                }
            }
        }
    }
}
