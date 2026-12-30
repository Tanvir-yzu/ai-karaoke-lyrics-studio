export const sites = ["YouTube", "Facebook", "Instagram"];
export const fields = [
  "title",
  "caption",
  "description",
  "hashtags",
  "tags",
  "keywords",
  "promo",
  "emoji",
] as const;
export type Post = Record<(typeof fields)[number], string>;
export type Body = Post & {
  privacy: string;
  audience: string;
  language: string;
  format: string;
  zone: string;
  cover: string;
};
export type Clip = {
  id: string;
  path: string;
  thumb: string;
  bytes: number;
  width: number;
  height: number;
  seconds: number;
  fps: string;
  video: string;
  audio: string;
};
export type Account = {
  id: string;
  platform: string;
  browser: string;
  label: string;
  mode: string;
  remote: string;
};
export type Job = Omit<Account, "browser"> & {
  body: Body;
  project: string;
  account: string;
  media: string;
  thumb: string;
  state: string;
  paused: number;
  priority: number;
  error: string;
  path: string;
  due: number;
  updated: number;
  created: number;
  url: string;
  attempts: number;
  actor?: string;
  submitted?: number;
  progress: {
    browserStep?: string;
    browserPercent?: number;
    approved?: boolean;
    evidence?: string;
    watch?: number;
    sent?: number;
    total?: number;
    eta?: number;
    speed?: number;
    confirmed?: boolean;
    elapsed?: number;
    retryIn?: number;
  };
};
export type Records = {
  workers?: number;
  accounts: Account[];
  jobs: Job[];
  exports: string[];
};
export function tags(text: string, max: number) {
  const seen = new Set<string>();
  return (text.normalize("NFC").match(/[\p{L}\p{M}\p{N}_]+/gu) || [])
    .filter((t) => {
      const k = t.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, Math.max(0, max))
    .map((t) => "#" + t)
    .join(" ");
}
export function validate(c: Clip, b: Body, site: string) {
  const issues: string[] = [];
  const [n, d] = c.fps.split("/").map(Number),
    rate = n / (d ?? 1);
  if (c.video !== "h264" || c.audio !== "aac")
    issues.push("Convert to H.264 and AAC.");
  if (site === "YouTube") {
    if (!b.title.trim() || b.title.length > 100 || /[<>]/.test(b.title))
      issues.push("Enter a title up to 100 characters without angle brackets.");
    if (!b.audience) issues.push("Choose the audience.");
    if (b.privacy === "friends") issues.push("Choose YouTube visibility.");
    if (
      new TextEncoder().encode(
        [b.caption, b.description, b.hashtags].join("\n\n"),
      ).length > 5000
    )
      issues.push("Shorten the description to 5,000 bytes.");
    if (b.format === "Short" && (c.seconds > 180 || c.width > c.height))
      issues.push("Shorts need square or vertical video up to 180 seconds.");
  } else {
    if (b.privacy !== "public" || b.format !== "Reel")
      issues.push("This API workflow supports public Reels only.");
    if (
      site === "Facebook" &&
      (c.width * 16 !== c.height * 9 ||
        c.width < 540 ||
        c.height < 960 ||
        c.seconds < 3 ||
        c.seconds > 90 ||
        !(rate >= 24 && rate <= 60))
    )
      issues.push("Use 9:16, at least 540 × 960, 24–60 fps, 3–90 seconds.");
    if (
      site === "Instagram" &&
      (c.bytes > 300000000 ||
        c.seconds < 3 ||
        c.seconds > 900 ||
        !(rate >= 23 && rate <= 60) ||
        c.width > 1920 ||
        joinPost(b, site, true).length > 2200 ||
        Number(b.cover) > c.seconds * 1000)
    )
      issues.push(
        "Review Reel limits, cover and caption. Use 3–900 seconds, 23–60 fps, up to 300 MB and 2,200 characters.",
      );
  }
  return issues;
}
export const joinPost = (b: Body, site: string, includeDescription = false) =>
  [
    b.caption,
    site === "YouTube" || includeDescription ? b.description : "",
    b.hashtags,
  ]
    .filter(Boolean)
    .join("\n\n");
export function csv(rows: Job[]) {
  const quote = (v: unknown) => {
    const t = String(v ?? "");
    return (
      '"' + (/^[\s]*[=+@-]/.test(t) ? "'" : "") + t.replaceAll('"', '""') + '"'
    );
  };
  return (
    "\ufeff" +
    [
      [
        "Platform",
        "Account",
        "State",
        "Video",
        "Title",
        "Caption",
        "Hashtags",
        "Remote",
        "Reference",
        "Verification",
        "Updated UTC",
        "Error",
      ],
      ...rows.map((j) => [
        j.platform,
        j.label,
        j.state,
        j.path,
        j.body.title,
        j.body.caption,
        j.body.hashtags,
        j.remote,
        j.url,
        j.progress?.evidence,
        new Date(j.updated * 1000).toISOString(),
        j.error,
      ]),
    ]
      .map((row) => row.map(quote).join(","))
      .join("\r\n")
  );
}
