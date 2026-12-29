use super::*;
#[derive(serde::Serialize, serde::Deserialize, Default)]
pub struct Policy {
    limit: f64,
    warning: f64,
    rates: std::collections::BTreeMap<String, [f64; 3]>,
}
impl Policy {
    pub fn charge(&self, p: &str, m: &str, u: &V, audio: Option<f64>) -> Option<f64> {
        let [i, o, a] = self.rates.get(&format!("{p}/{m}"))?;
        if let Some(t) = audio {
            return Some(a * t / 60.);
        }
        Some(
            (u["prompt_tokens"].as_u64()? as f64 * i + u["completion_tokens"].as_u64()? as f64 * o)
                / 1e6,
        )
    }
    pub fn guard(&self, total: f64, expected: Option<f64>) -> R<String> {
        if self.limit > 0.
            && (total >= self.limit || total + expected.unwrap_or_default() > self.limit)
        {
            return Err("Monthly estimated budget reached".into());
        }
        let warning = if self.warning > 0. && total + expected.unwrap_or_default() >= self.warning {
            "Spending warning. "
        } else {
            ""
        };
        Ok(format!("{warning}Estimated this month USD {total:.4}, excluding unknowns. Request estimate {}.",expected.map(|x|format!("USD {x:.4}")).unwrap_or("unknown".into())))
    }
}
pub fn policy(s: &Studio) -> R<Policy> {
    Ok(s.cached("policy-v1")?
        .map(serde_json::from_value)
        .transpose()
        .map_err(err)?
        .unwrap_or_default())
}
pub fn spent(s: &Studio) -> R<f64> {
    s.db.lock().map_err(err)?.query_row("SELECT COALESCE(sum(json_extract(detail,'$.estimate')),0) FROM history WHERE kind='api' AND created>=unixepoch('now','start of month')",[],|r|r.get(0)).map_err(err)
}
#[tauri::command]
pub fn budget(s: State<Studio>, value: Option<Policy>) -> R<Policy> {
    let _operation = crate::updates::operation()?;
    if let Some(v) = value {
        if v.rates.len() > 300
            || v.rates
                .iter()
                .any(|(k, r)| k.len() > 160 || r.iter().any(|n| !(0.0..=1e8).contains(n)))
            || v.limit < 0.
            || v.warning < 0.
        {
            return Err("Invalid budget".into());
        }
        s.cache("policy-v1", &json!(v))?;
    }
    policy(&s)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn estimates() {
        let mut p = Policy {
            limit: 1.,
            warning: 0.9,
            ..Default::default()
        };
        p.rates.insert("x/y".into(), [10., 20., 0.1]);
        assert_eq!(
            p.charge(
                "x",
                "y",
                &json!({"prompt_tokens":100,"completion_tokens":50}),
                None
            ),
            Some(0.002)
        );
        assert!(p.charge("x", "y", &V::Null, None).is_none());
        assert!(p.guard(0.99, Some(0.02)).is_err());
        assert!(p.guard(1., None).is_err());
        assert!(p.guard(0.88, Some(0.03)).unwrap().contains("warning"))
    }
}
