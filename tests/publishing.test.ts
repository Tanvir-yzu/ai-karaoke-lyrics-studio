import { test, expect } from "vitest";
import {
  tags,
  joinPost,
  validate,
  csv,
  type Clip,
  type Job,
  type Body,
} from "../src/publishing";
test("Unicode and deduplication", () =>
  expect(tags("#গান #歌 গান SONG song extra", 3)).toBe("#গান #歌 #SONG"));
test("metadata preview and video format", () => {
  const clip = {
    width: 1080,
    height: 1920,
    seconds: 30,
    bytes: 100000,
    fps: "30/1",
    video: "h264",
    audio: "aac",
  } as Clip;
  const b = {
    title: "歌",
    caption: "Demo",
    hashtags: "#歌",
    description: "Details",
    privacy: "public",
    format: "Reel",
    cover: "",
  } as Body;
  expect(validate(clip, b, "Facebook")).toEqual([]);
  expect(
    validate({ ...clip, seconds: 100 }, b, "Facebook").length,
  ).toBeGreaterThan(0);
  expect(joinPost(b, "Instagram")).toBe("Demo\n\n#歌");
  expect(joinPost(b, "YouTube")).toContain("Details");
  expect(validate(clip, b, "YouTube")).toContain("Choose the audience.");
  expect(csv([{ body: { ...b, title: "=1+1" }, updated: 1 } as Job])).toContain(
    "'=1+1",
  );
});

test("Smart API preview includes multilingual descriptions and proof in CSV", () => {
  const body = {
    caption: "練習",
    description: "শুভ সকাল",
    hashtags: "#歌 🎤",
  } as Body;
  expect(joinPost(body, "Instagram", true)).toBe("練習\n\nশুভ সকাল\n\n#歌 🎤");
  expect(
    csv([{ body, updated: 1, progress: { evidence: "API read-back" } } as Job]),
  ).toContain("API read-back");
});
