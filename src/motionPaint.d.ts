import type { Plan } from "./motion";
export function motionPaint(
  canvas: HTMLCanvasElement,
  plan: Plan,
  ms: number,
  peaks: number[],
  onsets: number[],
  images: Map<string, HTMLImageElement>,
): void;
