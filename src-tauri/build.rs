fn main() {
    println!("cargo:rerun-if-env-changed=KF_RUNTIME_HASHES");
    let hashes = std::env::var("KF_RUNTIME_HASHES")
        .map(|file| {
            println!("cargo:rerun-if-changed={file}");
            std::fs::read(file).expect("Missing runtime integrity manifest")
        })
        .unwrap_or_else(|_| b"{}".to_vec());
    let out = std::path::PathBuf::from(std::env::var_os("OUT_DIR").unwrap());
    std::fs::write(out.join("runtime-hashes.json"), hashes).unwrap();
    tauri_build::build()
}
