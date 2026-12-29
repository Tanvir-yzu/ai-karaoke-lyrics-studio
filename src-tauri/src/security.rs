use super::*;
use base64::{engine::general_purpose::STANDARD, Engine};
use sha2::{Digest, Sha256};
use std::io::Read;

const REPO: &str = "https://github.com/Tanvir-yzu/ai-karaoke-lyrics-studio";
const MODE: &str = match option_env!("KF_BUILD_MODE") {
    Some(m) => m,
    None => "Development",
};

const HASHES: &str = include_str!(concat!(env!("OUT_DIR"), "/runtime-hashes.json"));
static CHECK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

fn system(program: &str) -> R<Command> {
    let root = PathBuf::from(std::env::var_os("SystemRoot").ok_or("Windows unavailable")?);
    Ok(Command::new(root.join(program)))
}
pub(crate) async fn signature(path: &Path) -> R<V> {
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
pub(crate) fn allowed_release(version: &str, url: &str) -> bool {
    let Ok(v) = semver::Version::parse(version) else {
        return false;
    };
    v.pre.is_empty()
        && v.build.is_empty()
        && v > semver::Version::parse(env!("CARGO_PKG_VERSION")).unwrap()
        && url == format!("{REPO}/releases/download/v{version}/KaraFlow_{version}_x64-setup.exe")
}
pub(crate) fn trusted(report: &V) -> bool {
    report["trust"] == "Windows trusted"
        && report["timestamp"] == "RFC 3161"
        && report["digest"] == "2.16.840.1.101.3.4.2.1"
        && option_env!("KF_RELEASE_PUBLISHER")
            .is_some_and(|name| !name.is_empty() && report["publisher"] == name)
}
#[tauri::command]
pub async fn software_security(app: AppHandle, action: String) -> R<V> {
    if matches!(action.as_str(), "repository" | "releases") {
        system("explorer.exe")?
            .arg(if action == "releases" {
                format!("{REPO}/releases")
            } else {
                REPO.into()
            })
            .spawn()
            .map_err(err)?;
        return Ok(V::Null);
    }
    let _check = CHECK
        .try_lock()
        .map_err(|_| "A security check is running")?;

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
    "updates":"Tauri signatures required. See Settings for package status."}),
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
