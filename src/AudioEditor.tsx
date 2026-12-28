import { useEffect, useRef, useState } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { Headphones, Check, RotateCcw } from "lucide-react";
import { Button as B } from "./components/ui/button";
import { useStudio } from "./model";
import { mix } from "./Layers";
import { flat, presets, masterFor, type Effects } from "./effects";
import type { Run } from "./Inspector";
import { url } from "./services";

type Control = [keyof Effects, string, number, number, string];
const groups: [string, Control[]][] = [
  [
    "Equalizer",
    [
      ["low", "Bass / 120 Hz", -12, 12, "dB"],
      ["mid", "Presence / 2.2 kHz", -12, 12, "dB"],
      ["high", "Treble / 8.5 kHz", -12, 12, "dB"],
    ],
  ],
  [
    "Cleanup & stereo",
    [
      ["highpass", "Low cut", 0, 200, "Hz"],
      ["denoise", "Noise reduction", 0, 24, "dB"],
      ["width", "Stereo width", 0, 180, "%"],
    ],
  ],
  [
    "Dynamics",
    [
      ["ratio", "Compressor ratio", 1, 12, ":1"],
      ["threshold", "Threshold", -40, 0, "dB"],
      ["ceiling", "Peak limiter", -9, 0, "dB"],
    ],
  ],
  [
    "Output",
    [
      ["gain", "Gain", -24, 12, "dB"],
      ["fade_in", "Fade in", 0, 150, "s"],
      ["fade_out", "Fade out", 0, 150, "s"],
    ],
  ],
];
function valueText(value: number, unit: string) {
  if (unit === "s") return (value / 10).toFixed(1) + " s";
  if (unit === ":1") return value === 1 ? "Off" : value + ":1";
  return value + " " + unit;
}

export function AudioEditor({
  run,
  close,
  position,
  upload,
}: {
  run: Run;
  close: () => void;
  position: number;
  upload: () => void;
}) {
  const { p, edit } = useStudio();
  const [draft, set] = useState<Effects>(p.effects || flat);
  const [preview, P] = useState<{ key: string; after: boolean }>();
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const audio = ref.current;
    return () => {
      audio?.pause();
    };
  }, []);
  function change(next: Effects) {
    ref.current?.pause();
    set(next);
  }
  const song = p.assets.find((a) => a.id === p.audio);
  const clips = mix(p);
  const key = JSON.stringify(draft);
  const preset = Object.keys(presets).find(
    (n) => JSON.stringify(presets[n]) === key,
  );
  if (!song)
    return (
      <div className="stack">
        <p>Choose a song or a video with audio to edit its sound.</p>
        <B onClick={upload}>Upload audio</B>
      </div>
    );
  function listen(after: boolean, apply = false) {
    ref.current?.pause();
    run("Rendering audio...", async () => {
      const src =
        !after && !clips.length
          ? url(song, p.stem)!
          : convertFileSrc(
              await invoke<string>("mix", {
                asset: p.audio,
                clips,
                master: after
                  ? masterFor({ effects: draft, stem: p.stem })
                  : null,
              }),
            );
      const a = ref.current;
      if (!a) return;
      if (apply) {
        edit({ effects: draft });
        close();
        return;
      }
      const time = a.src ? a.currentTime : position / 1e6;
      if (a.src !== src) {
        a.src = src;
        a.currentTime = time >= song!.duration / 1e6 ? 0 : time;
      }
      P({ key, after });
      await a.play();
    });
  }
  return (
    <div className="stack">
      <div className="row">
        <Headphones />
        <div className="grow">
          <strong>{song.name}</strong>
          <small>
            {clips.length
              ? "Timeline mix"
              : p.stem === "audio"
                ? "Original audio"
                : p.stem}{" "}
            / {p.effects ? "Effects active" : "Unprocessed"}
          </small>
        </div>
        <B onClick={() => change({ ...flat })}>
          <RotateCcw />
          Reset
        </B>
      </div>
      <div className="row flex-wrap">
        {Object.entries(presets).map(([name, e]) => (
          <B
            key={name}
            aria-pressed={preset === name}
            variant={preset === name ? "default" : "outline"}
            onClick={() => change(e)}
          >
            {name}
          </B>
        ))}
      </div>
      <div className="fx-grid">
        {groups.map(([title, items]) => (
          <fieldset key={title}>
            <legend>{title}</legend>
            {items.map(([k, name, min, max, unit]) => (
              <label key={k}>
                <span>
                  {name}
                  <output>{valueText(draft[k], unit)}</output>
                </span>
                <input
                  type="range"
                  aria-label={name}
                  aria-valuetext={valueText(draft[k], unit)}
                  min={min}
                  max={max}
                  step={k === "highpass" ? 5 : 1}
                  value={draft[k]}
                  disabled={k === "threshold" && draft.ratio === 1}
                  onChange={(e) => {
                    ref.current?.pause();
                    set({ ...draft, [k]: +e.target.value });
                  }}
                />
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <div className="row flex-wrap">
        <B
          variant={preview && !preview.after ? "default" : "outline"}
          onClick={() => listen(false)}
        >
          Before
        </B>
        <B
          variant={
            preview?.after && preview.key === key ? "default" : "outline"
          }
          onClick={() => listen(true)}
        >
          After
        </B>
        <audio
          controls
          controlsList="nodownload"
          className="grow min-w-0 h-10"
          ref={ref}
        />
      </div>
      <small>
        {preview?.after && preview.key !== key
          ? "Settings changed. Click After to refresh playback."
          : "Compare the same passage with Before and After. Apply to use the edited sound in preview, video and audio downloads."}
      </small>
      <div className="row">
        <B
          disabled={!p.effects}
          onClick={() => {
            edit({ effects: null });
            close();
          }}
        >
          Remove effects
        </B>
        <div className="grow" />
        <B onClick={close}>Cancel</B>
        <B variant="default" onClick={() => listen(true, true)}>
          <Check />
          Apply effects
        </B>
      </div>
    </div>
  );
}
