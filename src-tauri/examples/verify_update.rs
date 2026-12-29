// Offline release gate for the Tauri CLI's detached, version-bound signature.
use base64::{engine::general_purpose::STANDARD, Engine};
use minisign_verify::{PublicKey, Signature};
use std::{env, fs};
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut args = env::args().skip(1);
    let file = args.next().ok_or("missing update path")?;
    let version = args.next().ok_or("missing version")?;
    let decode = |s: String| -> Result<String, Box<dyn std::error::Error>> {
        Ok(String::from_utf8(STANDARD.decode(s.trim())?)?)
    };
    let key = PublicKey::decode(&decode(env::var("KF_UPDATE_PUBLIC_KEY")?)?)?;
    let signature = Signature::decode(&decode(fs::read_to_string(format!("{file}.sig"))?)?)?;
    key.verify(&fs::read(file)?, &signature, true)?;
    if signature
        .trusted_comment()
        .split('\t')
        .find_map(|field| field.strip_prefix("version:"))
        != Some(version.as_str())
    {
        return Err("missing or mismatched signed version".into());
    }
    Ok(())
}
