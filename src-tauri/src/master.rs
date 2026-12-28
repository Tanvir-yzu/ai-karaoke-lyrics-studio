use super::*;

// Only numeric controls cross IPC. No user-provided filter expressions.
#[derive(serde::Deserialize, serde::Serialize, Clone)]
#[serde(deny_unknown_fields)]
pub struct Master {
    pub stem: String,
    gain: i16,
    low: i16,
    mid: i16,
    high: i16,
    highpass: i16,
    denoise: i16,
    threshold: i16,
    ratio: i16,
    width: i16,
    fade_in: i16,
    fade_out: i16,
    ceiling: i16,
}
impl Master {
    pub fn filter(&self, duration: f64) -> R<String> {
        for (v, min, max) in [
            (self.gain, -24, 12),
            (self.low, -12, 12),
            (self.mid, -12, 12),
            (self.high, -12, 12),
            (self.highpass, 0, 200),
            (self.denoise, 0, 24),
            (self.threshold, -40, 0),
            (self.ratio, 1, 12),
            (self.width, 0, 180),
            (self.fade_in, 0, 150),
            (self.fade_out, 0, 150),
            (self.ceiling, -9, 0),
        ] {
            if !(min..=max).contains(&v) {
                return Err("Audio control out of range".into());
            }
        }
        if !duration.is_finite() || duration <= 0. {
            return Err("Invalid audio duration".into());
        }
        let mut fx = vec![
            "aresample=44100",
            "aformat=sample_fmts=fltp:channel_layouts=stereo",
        ]
        .into_iter()
        .map(str::to_owned)
        .collect::<Vec<_>>();
        if self.highpass > 0 {
            fx.push(format!("highpass=f={}", self.highpass));
        }
        if self.denoise > 0 {
            // afftdn delays the signal by two 12.5 ms hops at 44.1 kHz. Flush its tail.
            fx.push(format!("apad=pad_len=1102,afftdn=nr={}:nf=-45,atrim=start_sample=1102,asetpts=PTS-STARTPTS",self.denoise));
        }
        for (band, gain) in [
            ("bass=f=120", self.low),
            ("equalizer=f=2200:t=q:w=1", self.mid),
            ("treble=f=8500", self.high),
        ] {
            if gain != 0 {
                fx.push(format!("{band}:g={gain}"));
            }
        }
        let linear = |db: i16| 10f64.powf(f64::from(db) / 20.);
        if self.ratio > 1 {
            fx.push(format!(
                "acompressor=threshold={}:ratio={}:attack=15:release=160",
                linear(self.threshold),
                self.ratio
            ));
        }
        if self.width != 100 {
            let side = f64::from(self.width) / 100.;
            let (a, b) = ((1. + side) / 2., (1. - side) / 2.);
            fx.push(format!("pan=stereo|c0={a}*c0+{b}*c1|c1={b}*c0+{a}*c1"));
        }
        if self.gain != 0 {
            fx.push(format!("volume={}dB", self.gain));
        }
        for (kind, length) in [("in", self.fade_in), ("out", self.fade_out)] {
            if length > 0 {
                let d = (f64::from(length) / 10.).min(duration);
                let start = if kind == "in" { 0. } else { duration - d };
                fx.push(format!("afade=t={kind}:st={start}:d={d}"));
            }
        }
        fx.push(format!(
            "alimiter=limit={}:level=0:latency=1:attack=5:release=80",
            linear(self.ceiling)
        ));
        Ok(fx.join(","))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn sample() -> Master {
        Master {
            stem: "audio".into(),
            gain: 2,
            low: 2,
            mid: 3,
            high: -1,
            highpass: 75,
            denoise: 8,
            threshold: -18,
            ratio: 3,
            width: 120,
            fade_in: 1,
            fade_out: 2,
            ceiling: -1,
        }
    }
    #[test]
    fn bounds() {
        let mut x = sample();
        x.gain = 13;
        assert!(x.filter(1.).is_err());
        x.gain = 0;
        x.width = -1;
        assert!(x.filter(1.).is_err());
    }
    #[tokio::test]
    async fn effects_keep_the_audio_clock() {
        let d = tempfile::tempdir().unwrap();
        let s = crate::social::tests::studio(d.path());
        let asset = hash("test clock");
        let dir = s.folder(&asset).unwrap();
        fs::create_dir_all(&dir).unwrap();
        let source = dir.join("audio.wav");
        assert!(s
            .binary("ffmpeg")
            .args([
                "-v",
                "error",
                "-f",
                "lavfi",
                "-i",
                "aevalsrc=if(eq(n\\,22050)\\,0.7\\,0):s=44100:d=1",
                "-ac",
                "2"
            ])
            .arg(&source)
            .status()
            .await
            .unwrap()
            .success());
        let original = fs::read(&source).unwrap();
        let path = mix::render(&s, asset.clone(), vec![], Some(sample()))
            .await
            .unwrap();
        let raw = s
            .binary("ffmpeg")
            .args(["-v", "error", "-i"])
            .arg(&path)
            .args(["-ac", "1", "-f", "s16le", "-"])
            .output()
            .await
            .unwrap();
        assert_eq!(raw.stdout.len(), 44100 * 2);
        let (index, peak) = raw
            .stdout
            .as_chunks::<2>()
            .0
            .iter()
            .map(|x| i16::from_le_bytes([x[0], x[1]]).unsigned_abs())
            .enumerate()
            .max_by_key(|x| x.1)
            .unwrap();
        assert!(peak > 0 && peak < 30000);
        assert!(index.abs_diff(22050) < 8, "Peak at {index}");
        let clip = serde_json::from_value(
            json!({"asset":asset,"kind":"audio","start":0,"end":1000000,"volume":90,"offset":0}),
        )
        .unwrap();
        let mixed = mix::render(&s, asset.clone(), vec![clip], Some(sample()))
            .await
            .unwrap();
        assert_ne!(path, mixed);
        assert_eq!(media::duration(&s, &mixed).await.unwrap(), 1.);
        assert_eq!(mix::render(&s, asset, vec![], None).await.unwrap(), source);
        assert_eq!(fs::read(source).unwrap(), original);
    }
}
