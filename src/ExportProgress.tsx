import { Film, Clock3, Gauge, Timer, LoaderCircle } from "lucide-react";
import { Button } from "./components/ui/button";
import type { FrameStats } from "./services";

export type ExportStatus = FrameStats & {
  output: number;
  outputs: number;
  width: number;
  height: number;
  fps: number;
  encoder: string;
};

function duration(value: number) {
  const seconds = Math.floor(value);
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60];
  if (seconds >= 3600) parts.unshift(Math.floor(seconds / 3600));
  return parts.map((part) => String(part).padStart(2, "0")).join(":");
}

export function ExportProgress({
  status: s,
  cancel,
  cancelling,
}: {
  status: ExportStatus;
  cancel: () => void;
  cancelling: boolean;
}) {
  const fraction = s.completed / s.total;
  const rate = s.seconds > 0 ? s.completed / s.seconds : 0;
  const eta =
    rate && s.seconds >= 1 ? Math.ceil((s.total - s.completed) / rate) : null;
  const percent = Math.floor(fraction * 1000) / 10;
  const codec =
    (
      {
        libx264: "H.264 · CPU",
        libx265: "HEVC · CPU",
        h264_nvenc: "H.264 · NVIDIA",
        direct_h264: "H.264 · Direct GPU",
        h264_nvenc_p1: "NVIDIA · P1",
        h264_nvenc_p2: "NVIDIA · P2",
        h264_nvenc_p4: "NVIDIA · P4",
        h264_nvenc_p6: "NVIDIA · P6",
        h264_qsv: "H.264 · Intel",
        h264_amf: "H.264 · AMD",
      } as Record<string, string>
    )[s.encoder] ?? s.encoder;
  return (
    <section
      className="panel exportProgress"
      role="dialog"
      aria-modal="true"
      aria-label="Video export"
    >
      <header>
        <div className="exportIcon">
          <Film />
        </div>
        <div className="grow">
          <strong>{s.checking ? "Finalizing video" : "Encoding video"}</strong>
          <div className="exportMeta">
            MP4 · {s.width} × {s.height} · {s.fps} fps
          </div>
        </div>
        <span className="exportCodec">{codec}</span>
      </header>
      <div className="exportNumbers">
        <b>
          {percent.toFixed(1)}
          <span>%</span>
        </b>
        <span>
          {s.completed.toLocaleString()} / {s.total.toLocaleString()} frames
        </span>
      </div>
      <div
        className="exportTrack"
        role="progressbar"
        aria-label="Frames sent to encoder"
        aria-valuemin={0}
        aria-valuemax={s.total}
        aria-valuenow={s.completed}
        aria-valuetext={percent + "%"}
      >
        <div style={{ width: fraction * 100 + "%" }} />
      </div>
      <dl>
        <div>
          <dt>
            <Gauge />
            Speed
          </dt>
          <dd>{rate ? rate.toFixed(1) + " fps" : "—"}</dd>
        </div>
        <div>
          <dt>
            <Clock3 />
            Elapsed
          </dt>
          <dd>{duration(s.seconds)}</dd>
        </div>
        <div>
          <dt>
            <Timer />
            Est. left
          </dt>
          <dd>
            {s.checking
              ? "Finishing"
              : eta === null
                ? "Calculating…"
                : duration(eta)}
          </dd>
        </div>
      </dl>
      <footer>
        <span>
          <LoaderCircle className="animate-spin" />
          {s.checking
            ? "Checking audio and video…"
            : "Output " + s.output + " of " + s.outputs}
        </span>
        {!s.checking && (
          <Button onClick={cancel} disabled={cancelling}>
            {cancelling ? "Cancelling…" : "Cancel export"}
          </Button>
        )}
      </footer>
    </section>
  );
}
