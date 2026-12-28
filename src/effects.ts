import { z } from "zod";

export const effectSettings = z.object({
  gain: z.int().min(-24).max(12),
  low: z.int().min(-12).max(12),
  mid: z.int().min(-12).max(12),
  high: z.int().min(-12).max(12),
  highpass: z.int().min(0).max(200),
  denoise: z.int().min(0).max(24),
  threshold: z.int().min(-40).max(0),
  ratio: z.int().min(1).max(12),
  width: z.int().min(0).max(180),
  fade_in: z.int().min(0).max(150),
  fade_out: z.int().min(0).max(150),
  ceiling: z.int().min(-9).max(0),
});
export type Effects = z.infer<typeof effectSettings>;
export const flat: Effects = {
  gain: 0,
  low: 0,
  mid: 0,
  high: 0,
  highpass: 0,
  denoise: 0,
  threshold: -18,
  ratio: 1,
  width: 100,
  fade_in: 0,
  fade_out: 0,
  ceiling: -1,
};
export const presets: Record<string, Effects> = {
  "Vocal clarity": {
    ...flat,
    highpass: 80,
    low: -2,
    mid: 3,
    high: 2,
    ratio: 3,
    gain: 3,
  },
  "Warm mix": { ...flat, low: 3, high: -2, mid: 1, ratio: 2, gain: 2 },
  "Room cleanup": {
    ...flat,
    highpass: 95,
    denoise: 9,
    mid: 2,
    ratio: 2,
    gain: 1,
  },
  "Wide stereo": {
    ...flat,
    width: 125,
    high: 1,
    low: 1,
    highpass: 30,
    ratio: 2,
    threshold: -12,
  },
  "Soft ending": { ...flat, fade_in: 8, fade_out: 40 },
};

export function masterFor(p: { effects: Effects | null; stem: string }) {
  return p.effects
    ? { ...effectSettings.parse(p.effects), stem: p.stem }
    : null;
}
