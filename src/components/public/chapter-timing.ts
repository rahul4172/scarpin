export function smoothRange(start: number, end: number, value: number) {
  const fraction = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return fraction * fraction * (3 - 2 * fraction);
}

export function timelineProjection(sceneTime: number) {
  const head = 283 + 1125 * smoothRange(0.25, 13.5, sceneTime);
  const pullback = smoothRange(13.9, 17.3, sceneTime);
  const scale = 1 - 0.618 * pullback;
  const camera = 260 + (head - 283) * 0.97 - 167 * smoothRange(283, 560, head);
  const focus = (camera + 114.625) * (1 - pullback) + 845 * pullback;
  return { head, scale, focus };
}
