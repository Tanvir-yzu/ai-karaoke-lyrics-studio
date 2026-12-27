use super::*;
use reqwest::{Client, Url};
fn public(ip: std::net::IpAddr) -> bool {
    match ip.to_canonical() {
        std::net::IpAddr::V4(a) => {
            let [x, y, ..] = a.octets();
            !a.is_private()
                && !a.is_loopback()
                && !a.is_link_local()
                && !a.is_documentation()
                && x != 0
                && x < 224
                && !(x == 100 && (64..=127).contains(&y))
                && !(x == 198 && (18..=19).contains(&y))
                && !(x == 192 && y == 0)
        }
        std::net::IpAddr::V6(a) => {
            let [x, y, ..] = a.segments();
            (0x2000..=0x3fff).contains(&x)
                && x != 0x2002
                && !(x == 0x2001 && (y == 0xdb8 || y < 0x200))
        }
    }
}
pub async fn client(base: &str, custom: bool) -> R<Client> {
    let mut builder = Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .https_only(true)
        .timeout(Duration::from_secs(180))
        .connect_timeout(Duration::from_secs(15));
    if custom {
        let u = Url::parse(base).map_err(err)?;
        let host = u.domain().ok_or("Invalid host")?;
        let addrs: Vec<_> = tokio::time::timeout(
            Duration::from_secs(10),
            tokio::net::lookup_host((host, 443)),
        )
        .await
        .map_err(|_| "DNS timeout")?
        .map_err(|_| "DNS lookup failed")?
        .collect();
        if addrs.is_empty() || !addrs.iter().all(|a| public(a.ip())) {
            return Err("Custom host must resolve exclusively to public addresses".into());
        }
        builder = builder.no_proxy().resolve_to_addrs(host, &addrs)
    }
    builder
        .build()
        .map_err(|_| "HTTP client setup failed".into())
}
fn delay(status: u16, attempt: u32, retry: Option<&str>) -> Option<Duration> {
    if ![429, 502, 503, 504].contains(&status) || attempt >= 2 {
        return None;
    }
    let secs = match retry {
        Some(value) => value.parse::<u64>().ok()?,
        None => 1 << attempt,
    };
    (secs <= 30).then(|| Duration::from_millis(1000 * secs + Uuid::new_v4().as_bytes()[0] as u64))
}
pub async fn fetch(req: reqwest::RequestBuilder, safe: bool, key: &str) -> R<V> {
    let mut first = Some(req);
    for attempt in 0..3 {
        let req = if safe {
            first.as_ref().and_then(|q| q.try_clone())
        } else {
            first.take()
        }
        .ok_or("Request unavailable")?;
        let mut response = req.bearer_auth(key).send().await.map_err(|e| {
            if e.is_timeout() {
                "Timeout. Check billing before retrying."
            } else {
                "Network error. Check billing before retrying."
            }
        })?;
        let status = response.status().as_u16();
        let retry = response
            .headers()
            .get("retry-after")
            .and_then(|v| v.to_str().ok());
        if safe {
            if let Some(wait) = delay(status, attempt, retry) {
                tokio::time::sleep(wait).await;
                continue;
            }
        }
        if !(200..300).contains(&status) {
            return Err(match status {
                401 | 403 => "Authentication or permission denied".into(),
                429 => format!(
                    "Rate limited. {}",
                    retry
                        .and_then(|s| s.parse::<u64>().ok())
                        .map(|s| format!("Retry after {s} seconds."))
                        .unwrap_or("Try again later.".into())
                ),
                _ => format!("Provider HTTP {status}. Check billing before retrying."),
            });
        }
        let mut body = Vec::new();
        while let Some(chunk) = response.chunk().await.map_err(|_| "Response interrupted")? {
            if body.len() + chunk.len() > 8_000_000 {
                return Err("Response exceeds 8 MB".into());
            }
            body.extend_from_slice(&chunk)
        }
        let data: V = serde_json::from_slice(&body).map_err(|_| "Malformed response")?;
        if data.to_string().contains(key) {
            return Err("Provider echoed credential. Response discarded.".into());
        }
        return Ok(data);
    }
    Err("Request limit reached".into())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn addresses() {
        for ip in [
            "127.0.0.1",
            "10.0.0.1",
            "169.254.169.254",
            "::1",
            "::ffff:127.0.0.1",
            "fc00::1",
        ] {
            assert!(!public(ip.parse().unwrap()))
        }
    }
    #[test]
    fn retries() {
        assert!(delay(401, 0, None).is_none());
        assert!(delay(429, 0, Some("4")).unwrap().as_secs() >= 4);
        assert!(delay(503, 2, None).is_none())
    }
}
