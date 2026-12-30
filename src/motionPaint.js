// Shared verbatim with the isolated HyperFrames composition. No DOM or clock reads.
export function motionPaint(canvas, plan, ms, peaks, onsets, images) {
  const ctx = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height,
    u = Math.min(w, h) / 720;
  const t = Math.min(
    (Math.round((ms * plan.fps) / 1000) * 1000) / plan.fps,
    plan.durationMs - 0.001,
  );
  const s =
    plan.scenes.find(
      (x) => x.startMs <= Math.round(t) && x.endMs > Math.round(t),
    ) || plan.scenes[0];
  const elapsed = t - s.startMs,
    progress = elapsed / (s.endMs - s.startMs),
    phase = (elapsed / 1000) * s.animationParameters.speed;
  const accent = s.styleProfile.accent,
    has = (name) => s.layers.includes(name);
  const kick = Math.max(
    0,
    1 - (t - (onsets.findLast((b) => b <= t) ?? -500)) / 350,
  );
  const energy = (i) =>
    (peaks[Math.floor((peaks.length * t) / plan.durationMs) + i] || 0) / 32768;
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#090d21");
  grad.addColorStop(0.6, "#22204a");
  grad.addColorStop(1, "#080b19");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  const image = images.get(s.assetIds[0]);
  if (image) {
    const scale =
      Math.max(w / image.width, h / image.height) *
      (1 + (s.animationParameters.zoom - 1) * progress);
    ctx.globalAlpha = 0.55;
    ctx.drawImage(
      image,
      (w - scale * image.width) * progress,
      (h - scale * image.height) / 2,
      image.width * scale,
      image.height * scale,
    );
    ctx.globalAlpha = 1;
  }
  const enter = Math.min(1, elapsed / 320);
  if (s.transition === "Fade") ctx.globalAlpha = 0.15 + 0.85 * enter;
  if (s.transition === "Rise") ctx.translate(0, 40 * u * (1 - enter) ** 3);
  const circle = (x, y, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fill();
  };
  if (has("Particles"))
    for (let i = 1; i <= 90; i++)
      circle(
        w * ((i * 0.61803) % 1),
        h * (1 - ((i * 0.437 + phase * 0.014) % 1)),
        u * ((i % 3) + 0.5 + kick),
        accent + "70",
      );
  if (has("Artwork")) {
    ctx.save();
    ctx.translate(w / 2, h * 0.365);
    ctx.scale(u, u);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 310);
    glow.addColorStop(0, accent + "45");
    glow.addColorStop(1, accent + "00");
    ctx.fillStyle = glow;
    ctx.fillRect(-310, -310, 620, 620);
    ctx.lineWidth = 3;
    switch (s.approvedTemplateId) {
      case "Orbit":
        circle(0, 0, 58 + kick * 6, accent);
        for (let i = 0; i < 4; i++) {
          ctx.rotate(0.78);
          ctx.strokeStyle = accent + "98";
          ctx.beginPath();
          ctx.ellipse(0, 0, 212, 85, 0, 0, Math.PI * 2);
          ctx.stroke();
          const a = phase * (1 + i * 0.13) + i * 2;
          circle(212 * Math.cos(a), 85 * Math.sin(a), 10 + i * 2, "#fff");
        }
        break;
      case "Forest":
        circle(76, -58, 93, "#ffcc91");
        for (let i = -5; i <= 5; i++) {
          const x = i * 51,
            y = 110 + 30 * Math.cos(i * 4),
            size = 90 + 55 * Math.sin(i * 8) + 55 * enter;
          ctx.fillStyle = i % 2 ? accent : "#20847e";
          for (let j = 0; j < 3; j++) {
            const b = y - j * size * 0.25;
            ctx.beginPath();
            ctx.moveTo(x - 57, b);
            ctx.lineTo(x + Math.sin(phase + i) * 6, b - size * 0.63);
            ctx.lineTo(x + 57, b);
            ctx.fill();
          }
        }
        break;
      case "Growth":
        for (let i = 0; i < 7; i++) {
          ctx.fillStyle = i % 2 ? accent : "#b9a6ff";
          ctx.fillRect(
            i * 70 - 235,
            130,
            48,
            -(60 + i * 37) * Math.min(1, progress * 3 + 0.15),
          );
        }
        break;
      case "Waves":
        circle(42, -68, 87, "#ffb996");
        for (let i = 0; i < 12; i++) {
          ctx.beginPath();
          ctx.strokeStyle = i % 2 ? accent : "#b9a6ff";
          for (let x = -295; x <= 295; x += 3)
            ctx.lineTo(x, i * 12 + 32 * Math.sin(x / 67 + phase + i * 0.21));
          ctx.stroke();
        }
        break;
      default:
        for (let i = 0; i < 96; i++) {
          ctx.rotate(Math.PI / 48);
          ctx.fillStyle = i % 3 ? accent : "#bbaaff";
          ctx.fillRect(
            -3,
            92 + kick * 14,
            6,
            38 + 24 * Math.sin(i * 0.33 + phase * 2) + 110 * energy(i - 48),
          );
        }
    }
    ctx.restore();
  }
  if (has("Waveform")) {
    ctx.fillStyle = accent;
    for (let i = 0; i < 101; i++) {
      const bar = u * (3 + 52 * energy(i - 50));
      ctx.fillRect(w * (0.1 + 0.008 * i), h * 0.91 - bar / 2, w * 0.004, bar);
    }
  }
  if (has("Captions")) {
    const row = plan.transcript.find((x) => x.startMs <= t && x.endMs > t);
    if (row) {
      ctx.textAlign = "center";
      ctx.shadowColor = "#000";
      ctx.shadowBlur = 10 * u;
      const font = (size) => "bold " + size * u + "px " + s.styleProfile.font;
      ctx.font = font(s.styleProfile.size);
      const lines = [""];
      for (const word of row.text.split(/(?<=\s)|(?=[\u3000-\u9fff])/u)) {
        if (
          lines.at(-1) &&
          ctx.measureText(lines.at(-1) + word).width > w * 0.84
        )
          lines.push("");
        lines[lines.length - 1] += word;
      }
      const count = w < h ? 4 : 2,
        first =
          Math.floor(
            ((t - row.startMs) / (row.endMs - row.startMs)) *
              Math.ceil(lines.length / count),
          ) * count;
      const show = lines.slice(first, first + count);
      const size = Math.min(
        s.styleProfile.size,
        (h * 0.17) / u / show.length / 1.2,
      );
      const y = h * 0.75 - (show.length - 1) * size * 0.6 * u;
      ctx.fillStyle = "#fff";
      ctx.font = font(size);
      show.forEach((line, i) =>
        ctx.fillText(line, w / 2, y + i * size * 1.2 * u, w * 0.86),
      );
      ctx.fillStyle = accent;
      ctx.font = font(24);
      if (s.captionSettings.pinyin)
        ctx.fillText(row.pinyin, w / 2, y - size * 1.25 * u, w * 0.84);
      if (s.captionSettings.translation)
        ctx.fillText(row.translation, w / 2, h * 0.875, w * 0.84);
    }
  }
  ctx.restore();
}
