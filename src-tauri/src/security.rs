use super::*;
use base64::{engine::general_purpose::STANDARD, Engine};
use sha2::{Digest, Sha256};
use std::io::Read;
use tauri_plugin_updater::UpdaterExt;

const REPO: &str = "https://github.com/Tanvir-yzu/ai-karaoke-lyrics-studio";
const MODE: &str = match option_env!("KF_BUILD_MODE") {
    Some(m) => m,
    None => "Development",
};
const KEY: Option<&str> = option_env!("KF_UPDATE_PUBLIC_KEY");
const HASHES: &str = include_str!(concat!(env!("OUT_DIR"), "/runtime-hashes.json"));
static CHECK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

fn system(program: &str) -> R<Command> {
    let root = PathBuf::from(std::env::var_os("SystemRoot").ok_or("Windows unavailable")?);
    Ok(Command::new(root.join(program)))
}
async fn signature(path: &Path) -> R<V> {
    // Pass file names as data. Only the embedded script is executable.
    let source = concat!(include_str!("../../scripts/authenticode.ps1"),
        "\n$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); Get-KaraFlowSignature -Path $env:KF_VERIFY_FILE -TestPin $env:KF_VERIFY_PIN | ConvertTo-Json -Compress");
    let encoded = STANDARD.encode(
        source
            .encode_utf16()
            .flat_map(u16::to_le_bytes)
            .collect::<Vec<_>>(),
    );
    let mut cmd = system("System32/WindowsPowerShell/v1.0/powershell.exe")?;
    cmd.args(["-NoProfile", "-NonInteractive", "-EncodedCommand", &encoded])
        .env("KF_VERIFY_FILE", path)
        .env("KF_VERIFY_PIN", option_env!("KF_TEST_PIN").unwrap_or(""))
        .creation_flags(0x08000000)
        .kill_on_drop(true);
    let output = tokio::time::timeout(Duration::from_secs(90), cmd.output())
        .await
        .map_err(|_| "Verification timeout")?
        .map_err(err)?;
    if !output.status.success() {
        return Err("Windows verification unavailable".into());
    }
    serde_json::from_slice(&output.stdout).map_err(err)
}
fn check_files(root: &Path, manifest: &str) -> R<String> {
    let files: std::collections::BTreeMap<String, String> =
        serde_json::from_str(manifest).map_err(err)?;
    if files.is_empty() {
        return Ok("No embedded runtime manifest".into());
    }
    let mut buf = vec![0; 256 * 1024];
    for (name, digest) in &files {
        let mut file = fs::File::open(root.join(name))
            .map_err(|_| format!("Missing or unreadable: {name}"))?;
        let mut sha = Sha256::new();
        loop {
            let count = file.read(&mut buf).map_err(err)?;
            if count == 0 {
                break;
            }
            sha.update(&buf[..count]);
        }
        if format!("{:x}", sha.finalize()) != *digest {
            return Err(format!("Modified: {name}"));
        }
    }
    Ok(format!("{} packaged files match SHA-256", files.len()))
}
fn allowed_release(version: &str, url: &str) -> bool {
    let Ok(v) = semver::Version::parse(version) else {
        return false;
    };
    v.pre.is_empty()
        && v.build.is_empty()
        && v > semver::Version::parse(env!("CARGO_PKG_VERSION")).unwrap()
        && url == format!("{REPO}/releases/download/v{version}/KaraFlow_{version}_x64-setup.exe")
}
fn trusted(report: &V) -> bool {
    report["trust"] == "Windows trusted"
        && report["timestamp"] == "RFC 3161"
        && report["digest"] == "2.16.840.1.101.3.4.2.1"
        && option_env!("KF_RELEASE_PUBLISHER")
            .is_some_and(|name| !name.is_empty() && report["publisher"] == name)
}
async fn update(app: &AppHandle) -> R<V> {
    let Some(key) = KEY.filter(|k| !k.is_empty() && MODE == "Production") else {
        let url =
            "https://api.github.com/repos/Tanvir-yzu/ai-karaoke-lyrics-studio/releases/latest";
        let res = network::client(url, false)
            .await?
            .get(url)
            .header("User-Agent", "KaraFlow-AI")
            .send()
            .await
            .map_err(err)?;
        if res.status().as_u16() == 404 {
            return Ok(json!(
                "No public release found. Automatic updates are disabled."
            ));
        }
        let tag = res
            .error_for_status()
            .map_err(err)?
            .json::<V>()
            .await
            .map_err(err)?["tag_name"]
            .as_str()
            .unwrap_or("")
            .trim_start_matches('v')
            .to_string();
        let v = semver::Version::parse(&tag).map_err(err)?;
        return Ok(json!(format!(
            "Latest public release {v}. Information only. No updater key configured."
        )));
    };
    let updater = app
        .updater_builder()
        .pubkey(key)
        .configure_client(|c| c.https_only(true))
        .build()
        .map_err(err)?;
    let Some(update) = updater.check().await.map_err(err)? else {
        return Ok(json!("No newer release available."));
    };
    let v = &update.version;
    if !allowed_release(v, update.download_url.as_str()) {
        return Err("Unexpected update version or destination".into());
    }
    let ask = |message: String| {
        rfd::AsyncMessageDialog::new()
            .set_title("KaraFlow AI update")
            .set_description(message)
            .set_buttons(rfd::MessageButtons::YesNo)
            .show()
    };
    if ask(format!("Download and verify version {v}?")).await != rfd::MessageDialogResult::Yes {
        return Ok(json!("Download cancelled"));
    }
    let mut received = 0;
    let bytes = update
        .download(
            |n, total| {
                received += n;
                let _ = app.emit(
                    "update-progress",
                    json!({"received":received,"total":total}),
                );
            },
            || {},
        )
        .await
        .map_err(err)?;
    let dir = tempfile::tempdir().map_err(err)?;
    let path = dir.path().join("update.exe");
    fs::write(&path, &bytes).map_err(err)?;
    if !trusted(&signature(&path).await?) {
        return Err("Update publisher, timestamp or Windows trust check failed.".into());
    }
    drop(dir);
    if ask(format!("Update signature and Windows publisher verified. Install {v} now? Save work and stop active jobs first.")).await!=rfd::MessageDialogResult::Yes{
        return Ok(json!("Signature verified. Installation cancelled."))
    }
    update.install(bytes).map_err(err)?;
    Ok(json!("Installer launched"))
}
#[tauri::command]
pub async fn software_security(app: AppHandle, action: String) -> R<V> {
    if action == "repository" {
        system("explorer.exe")?.arg(REPO).spawn().map_err(err)?;
        return Ok(V::Null);
    }
    let _check = CHECK
        .try_lock()
        .map_err(|_| "A security check is running")?;
    if action == "updates" {
        return update(&app).await;
    }
    if action != "verify" {
        return Err("Unknown security action".into());
    }
    let exe = std::env::current_exe().map_err(err)?;
    let mut report = signature(&exe)
        .await
        .unwrap_or_else(|_| json!({"status":"Verification unavailable"}));
    if MODE == "Production" && report["trust"] == "Windows trusted" {
        report["status"] = json!(if trusted(&report) {
            "Valid trusted production signature"
        } else {
            "Publisher or signing policy mismatch"
        });
    }
    let root = app.path().resource_dir().map_err(err)?;
    let integrity = tauri::async_runtime::spawn_blocking(move || check_files(&root, HASHES))
        .await
        .map_err(err)?
        .unwrap_or_else(|e| e);
    Ok(
        json!({"app":app.package_info().name,"version":app.package_info().version.to_string(),"mode":MODE,"report":report,"integrity":integrity,
    "updates":if MODE=="Production" && KEY.is_some_and(|k|!k.is_empty()){"Signed updates configured. No package checked."}else{"No update key configured. Manual checks only."}}),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test]
    async fn windows_reports_unsigned_test_binary() {
        let report = signature(&std::env::current_exe().unwrap()).await.unwrap();
        assert_eq!(report["status"], "Unsigned");
    }
    #[test]
    fn release_origin_and_version() {
        let url = format!("{REPO}/releases/download/v99.0.0/KaraFlow_99.0.0_x64-setup.exe");
        assert!(allowed_release("99.0.0", &url));
        assert!(!allowed_release("99.0.0", &url.replace("https:", "http:")));
        assert!(!allowed_release(
            "99.0.0",
            &url.replace("github.com", "github.com.invalid")
        ));
        assert!(!allowed_release("0.1.0", &url.replace("99.0.0", "0.1.0")));
    }
    #[test]
    fn runtime_manifest_rejects_changes() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("sample");
        let manifest = json!({"sample":hash(b"ok")}).to_string();
        assert!(check_files(folder.path(), &manifest).is_err());
        fs::write(&path, b"ok").unwrap();
        assert!(check_files(folder.path(), &manifest).is_ok());
        fs::write(&path, b"other").unwrap();
        assert!(check_files(folder.path(), &manifest).is_err());
    }
}
