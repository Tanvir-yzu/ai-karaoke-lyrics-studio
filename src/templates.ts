import { type Style } from "./model";

export const patterns = [
  "None",
  "Aurora",
  "Orbit",
  "Waves",
  "Dots",
  "Vinyl",
  "Prism",
] as const;

const night = {
  gradient: true,
  showVideo: false,
  pinyin: false,
  rows: 1,
  size: 96,
  text: "#fffaff",
  py: "#d7dcff",
  translation: "#e2e6ff",
  upcoming: "#b3badb",
  completed: "#bacaff",
  spacing: 3,
  shadow: 8,
  scroll: 220,
};
export const modern = {
  "Polar Lights": {
    ...night,
    background: "#080d2b",
    gradientEnd: "#272055",
    pattern: "Aurora",
    active: "#64ffde",
    mode: "Glow",
    completed: "#91c8ff",
  },
  "Solar Orbit": {
    ...night,
    background: "#301329",
    gradientEnd: "#6b2233",
    pattern: "Orbit",
    active: "#ffd38c",
    completed: "#ffa892",
    mode: "Fill",
    size: 88,
    progress: false,
  },
  "Tidal Blue": {
    ...night,
    background: "#052c43",
    gradientEnd: "#075663",
    pattern: "Waves",
    active: "#8fffea",
    completed: "#90d5e8",
    mode: "Underline",
    rows: 2,
    size: 72,
    pinyin: true,
    scroll: 500,
  },
  "Matcha Pop": {
    ...night,
    background: "#faffed",
    gradientEnd: "#d3eecb",
    pattern: "Dots",
    active: "#13704b",
    completed: "#465936",
    text: "#142c1c",
    py: "#375d36",
    translation: "#254131",
    upcoming: "#50644a",
    mode: "Fade",
    shadow: 0,
    rows: 3,
    size: 76,
    progress: false,
  },
  "Vinyl Club": {
    ...night,
    background: "#101010",
    gradientEnd: "#29232c",
    pattern: "Vinyl",
    active: "#ffb366",
    completed: "#ffd9b5",
    mode: "Box",
    size: 92,
    spacing: 6,
    textY: 62,
    shadow: 0,
    progress: false,
  },
  "Prism Stage": {
    ...night,
    background: "#200c40",
    gradientEnd: "#441865",
    pattern: "Prism",
    active: "#ff9deb",
    completed: "#99eeff",
    mode: "Word",
    rows: 2,
    size: 66,
    showVideo: true,
    videoHeight: 42,
    radius: 64,
    margin: 56,
    subtitles: false,
  },
} satisfies Record<
  string,
  Partial<Style> & { pattern: (typeof patterns)[number] }
>;

export function backdrop(
  ctx: CanvasRenderingContext2D,
  s: Style,
  w: number,
  h: number,
) {
  const gradient = ctx.createLinearGradient(0, 0, w, h);
  gradient.addColorStop(0, s.background);
  gradient.addColorStop(1, s.gradientEnd);
  ctx.fillStyle = s.gradient ? gradient : s.background;
  ctx.fillRect(0, 0, w, h);
  const u = Math.min(w, h);
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = s.active;
  ctx.lineWidth = u * 0.002;
  const ring = (x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.stroke();
  };
  switch (s.pattern) {
    case "Aurora":
      for (const [x, y, color] of [
        [0.1, 0, s.active],
        [0.95, 0.96, s.completed],
        [1, 0, "#b33dff"],
      ] as const) {
        const mist = ctx.createRadialGradient(
          x * w,
          y * h,
          0,
          x * w,
          y * h,
          u * 0.78,
        );
        mist.addColorStop(0, color + "88");
        mist.addColorStop(1, color + "00");
        ctx.fillStyle = mist;
        ctx.fillRect(0, 0, w, h);
      }
      break;
    case "Orbit":
      ctx.globalAlpha = 0.34;
      for (let i = 0; i < 5; i++) {
        ring(w * 0.08, -u * 0.12, u * (0.22 + i * 0.05));
        ring(w * 0.92, h + u * 0.12, u * (0.22 + i * 0.05));
      }
      break;
    case "Waves":
      ctx.globalAlpha = 0.26;
      for (let i = 0; i < 16; i++) {
        const y = h - u * i * 0.009;
        ctx.beginPath();
        ctx.moveTo(0, y - u * 0.07);
        ctx.bezierCurveTo(
          w * 0.35,
          y + u * 0.24,
          w * 0.55,
          y - u * 0.26,
          w,
          y - u * 0.03,
        );
        ctx.stroke();
      }
      break;
    case "Dots":
      for (let i = 0; i < 8; i++) {
        ctx.globalAlpha = 0.32 - i * 0.04;
        for (let j = 0; j < w / (u * 0.038); j++) {
          const x = (j + 0.5) * u * 0.038,
            y = (i + 0.5) * u * 0.028;
          ctx.fillRect(x, y, u * 0.006, u * 0.006);
          ctx.fillRect(w - x, h - y, u * 0.006, u * 0.006);
        }
      }
      break;
    case "Vinyl":
      ctx.globalAlpha = 0.22;
      for (let i = 0; i < 32; i++)
        ring(w / 2, -u * 0.08, u * (0.2 + i * 0.009));
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(w / 2, -u * 0.08, u * 0.18, 0, Math.PI * 2);
      ctx.fill();
      break;
    case "Prism":
      ctx.globalAlpha = 0.14;
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 ? s.active : s.completed;
        ctx.beginPath();
        ctx.moveTo(0, h * (0.43 + i * 0.1));
        ctx.lineTo(w * (0.14 + i * 0.085), h);
        ctx.lineTo(w * i * 0.08, h);
        ctx.fill();
      }
      break;
  }
  ctx.restore();
}

const dark = {
  background: "#13131c",
  text: "#f4f2fa",
  py: "#ded6f7",
  translation: "#fcfafc",
  upcoming: "#c5bdd6",
  completed: "#b895ff",
};
export const classic: Record<string, Partial<Style>> = {
  "Chinese Language Learning": {},
  "Minimal White": {
    background: "#ffffff",
    showVideo: false,
    rows: 4,
    mode: "Color",
  },
  "Dark Cinematic": { ...dark, videoHeight: 55, rows: 2 },
  "Neon Karaoke": {
    ...dark,
    mode: "Glow",
    active: "#20ffe8",
    showVideo: false,
  },
  "Traditional Chinese": {
    font: "SimSun",
    active: "#df4545",
    mode: "Underline",
  },
  "Modern Language Learning": { background: "#dceefe", active: "#57b4ff" },
  "Fullscreen Music Video": { ...dark, full: true, videoHeight: 73, rows: 1 },
  "Bilingual Subtitles": { ...dark, pinyin: false, rows: 2, mode: "Line" },
  "Trilingual Subtitles": { rows: 2, videoHeight: 48 },
  "Social Media Lyrics": {
    ...dark,
    active: "#ffa1d5",
    mode: "Fill",
    rows: 2,
  },
};
