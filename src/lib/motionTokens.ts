/** Fired once the Arrival intro stops covering the page. */
export const ARRIVAL_COMPLETE_EVENT = "innofusion:arrival-complete";

export const motionTokens = {
  duration: {
    fast: 0.18,
    milestoneHover: 0.32,
    normal: 0.35,
    slow: 0.6,
    timeline: 0.7,
  },
  easing: {
    smooth: [0.22, 1, 0.36, 1] as [number, number, number, number],
    sharp: [0.4, 0, 0.2, 1] as [number, number, number, number],
  },
  distance: {
    sm: 8,
    md: 16,
    lg: 24,
  },
} as const;

type NavigatorWithMemory = Navigator & {
  deviceMemory?: number;
};

export function isLowEndDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as NavigatorWithMemory;
  if (nav.deviceMemory !== undefined && nav.deviceMemory <= 2) return true;
  if (
    typeof nav.hardwareConcurrency === "number" &&
    nav.hardwareConcurrency <= 4
  ) {
    return true;
  }
  return false;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function adaptDuration(
  baseDuration: number,
  reducedMotion: boolean | null,
  lowEnd: boolean,
): number {
  if (reducedMotion) return 0;
  if (lowEnd) return Math.min(baseDuration, 0.2);
  return baseDuration;
}
