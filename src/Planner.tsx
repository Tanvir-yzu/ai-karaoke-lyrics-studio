import { useEffect, useState, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Job } from "./publishing";
import { Button as B } from "./components/ui/button";
export function day(seconds: number) {
  if (!seconds) return "Unscheduled";
  const d = new Date(seconds * 1000);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function Calendar({
  jobs,
  row,
}: {
  jobs: Job[];
  row: (j: Job) => React.ReactNode;
}) {
  const [month, M] = useState(day(Date.now() / 1000).slice(0, 7)),
    [date, D] = useState("");
  const [year, m] = month.split("-").map(Number);
  const first = new Date(year, m - 1, 1).getDay(),
    days = new Date(year, m, 0).getDate();
  const list = [...jobs].sort((a, b) => a.due - b.due);
  return (
    <>
      <div className="pub-line">
        <input
          aria-label="Plan month"
          type="month"
          value={month}
          onChange={(e) => {
            if (e.target.value) {
              M(e.target.value);
              D("");
            }
          }}
        />
        <B onClick={() => D("Unscheduled")}>
          Unscheduled · {list.filter((j) => !j.due).length}
        </B>
        <B onClick={() => D("")}>All upcoming and drafts</B>
      </div>
      <article
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(7,minmax(0,1fr))",
          gap: 5,
        }}
      >
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <strong key={d}>{d}</strong>
        ))}
        {Array.from({ length: days }, (_, i) => {
          const key = month + "-" + String(i + 1).padStart(2, "0"),
            matches = list.filter((j) => day(j.due) === key);
          return (
            <button
              key={key}
              className={date === key ? "on" : "outlineBtn"}
              style={{
                gridColumn: i === 0 ? first + 1 : undefined,
                overflow: "hidden",
                textAlign: "left",
                padding: 6,
              }}
              onClick={() => D(key)}
            >
              {i + 1}{" "}
              {matches.length > 0 && (
                <strong style={{ color: "var(--cyan)" }}>
                  {" "}
                  · {matches.length}
                </strong>
              )}
              <small>
                {[...new Set(matches.map((j) => j.platform))].join(" ")}
              </small>
            </button>
          );
        })}
      </article>
      <h3>{date || "Open posts"} · local time</h3>
      {list.filter((j) => !date || day(j.due) === date).map(row)}
    </>
  );
}
export function Thumbnail({ initial }: { initial: string }) {
  const [image, I] = useState<ImageBitmap>(),
    [title, T] = useState(initial),
    [position, P] = useState(78),
    [msg, N] = useState(""),
    canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => () => image?.close(), [image]);
  useEffect(() => {
    if (!image || !canvas.current) return;
    const ctx = canvas.current.getContext("2d")!,
      scale = Math.max(1280 / image.width, 720 / image.height);
    ctx.drawImage(
      image,
      (1280 - image.width * scale) / 2,
      (720 - image.height * scale) / 2,
      image.width * scale,
      image.height * scale,
    );
    if (title) {
      ctx.fillStyle = "#0B1018BB";
      ctx.fillRect(0, 7.2 * position - 60, 1280, 120);
      ctx.fillStyle = "white";
      ctx.font = '700 66px "Noto Sans SC","Noto Sans Bengali",sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(title, 640, position * 7.2, 1180);
    }
  }, [image, title, position]);
  return (
    <details>
      <summary>Design a local thumbnail</summary>
      <small>1280 × 720 JPEG · attach manually on the platform</small>
      <input
        aria-label="Thumbnail image"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          try {
            if (
              file.size > 20 * 1024 ** 2 ||
              !["image/png", "image/jpeg", "image/webp"].includes(file.type)
            )
              throw Error("Choose PNG, JPEG or WebP up to 20 MiB");
            I(await createImageBitmap(file));
            N("");
          } catch (err) {
            N(String(err));
          }
        }}
      />
      <input
        aria-label="Thumbnail title"
        dir="auto"
        value={title}
        onChange={(e) => T(e.target.value)}
      />
      <input
        aria-label="Title height"
        type="range"
        min={10}
        max={90}
        value={position}
        onChange={(e) => P(+e.target.value)}
      />
      <canvas
        hidden={!image}
        style={{ width: "100%" }}
        ref={canvas}
        width={1280}
        height={720}
      />
      <B
        disabled={!image}
        onClick={async () => {
          try {
            const data = canvas
              .current!.toDataURL("image/jpeg", 0.92)
              .split(",")[1];
            N(
              (await invoke("save_thumbnail", { data }))
                ? "Saved locally"
                : "Cancelled",
            );
          } catch (e) {
            N(String(e));
          }
        }}
      >
        Save JPEG
      </B>
      <small>{msg}</small>
    </details>
  );
}
