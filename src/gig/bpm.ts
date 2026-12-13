// Tempo choices for the looper's BPM box (BpmField.tsx).

export const COMMON_BPM = [60, 66, 70, 72, 76, 80, 85, 90, 95, 100, 105, 110, 115, 120, 125, 128, 130, 135, 140, 150, 160, 170, 174, 180]
export const MIN_BPM = 40
export const MAX_BPM = 240

/** The tempo a typed text stands for, or null when it isn't one. */
export function parseBpm(text: string): number | null {
  const v = Number(text.trim().replace(',', '.'))
  if (!Number.isFinite(v) || v <= 0) return null
  return Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(v)))
}
