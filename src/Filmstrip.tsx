import { memo, useEffect, useState } from "react";
const cache = new Map<string, string>();
export const Filmstrip = memo(function Filmstrip({
  source,
  duration,
  zoom,
  start,
}: {
  source: string;
  duration: number;
  zoom: number;
  start: number;
}) {
  const count = zoom * 16,
    first = Math.max(0, Math.floor(start * count) - 1);
  const [frames, set] = useState<Record<string, string>>({});
  useEffect(() => {
    const v = document.createElement("video"),
      canvas = document.createElement("canvas");
    canvas.width = 112;
    canvas.height = 56;
    v.crossOrigin = "anonymous";
    v.muted = true;
    v.preload = "auto";
    let index = first,
      dead = false;
    const next = () => {
      if (dead || !Number.isFinite(v.duration) || !v.duration) return;
      while (index < Math.min(count, first + 19)) {
        const pos = Math.round((duration * (index + 0.5)) / count),
          key = source + "@" + pos,
          hit = cache.get(key);
        if (hit) {
          set((f) => ({ ...f, [indexKey(pos)]: hit }));
          index++;
          continue;
        }
        v.onseeked = () => {
          if (dead) return;
          try {
            canvas.getContext("2d")!.drawImage(v, 0, 0, 112, 56);
            const jpg = canvas.toDataURL("image/jpeg", 0.68);
            if (cache.size >= 128) cache.delete(cache.keys().next().value!);
            cache.set(key, jpg);
            set((f) => ({ ...f, [indexKey(pos)]: jpg }));
            index++;
            next();
          } catch {
            v.onseeked = null;
          }
        };
        v.currentTime = (pos / 1e6) % v.duration;
        return;
      }
    };
    function indexKey(pos: number) {
      return source + "@" + pos;
    }
    const timer = setTimeout(() => {
      set({});
      v.onloadeddata = next;
      v.src = source;
    }, 140);
    return () => {
      dead = true;
      clearTimeout(timer);
      v.onloadeddata = v.onseeked = null;
      v.removeAttribute("src");
      v.load();
    };
  }, [source, duration, count, first]);
  return (
    <>
      {Array.from({ length: Math.min(count - first, 19) }, (_, i) => {
        const n = first + i,
          src =
            frames[source + "@" + Math.round((duration * (n + 0.5)) / count)];
        return src ? (
          <img
            key={n}
            alt=""
            src={src}
            draggable={false}
            style={{
              position: "absolute",
              top: 0,
              height: "100%",
              width: 100 / count + "%",
              left: (n * 100) / count + "%",
              objectFit: "cover",
            }}
          />
        ) : null;
      })}
    </>
  );
});
