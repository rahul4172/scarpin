import { smoothRange } from "./chapter-timing";

const pageWidth = 320;
const pageHeight = 200;

export function loadHallInk(onLoad: () => void) {
  const pages = ["left", "right"].map((side) => {
    const image = new Image();
    image.onload = onLoad;
    image.src = `/innofusion/hall-ink-${side}.webp`;
    return image;
  });
  return {
    draw(ctx: CanvasRenderingContext2D, time: number) {
      const [left, right] = pages;
      const settle = smoothRange(12.29, 13.53, time);
      ctx.save();
      ctx.scale(ctx.canvas.width / 1440, ctx.canvas.height / 900);
      if (right.naturalWidth && time > 11.78) {
        ctx.save();
        ctx.globalAlpha = smoothRange(11.78, 12.19, time);
        ctx.transform(
          209 / pageWidth,
          90 / pageWidth,
          -132 / pageHeight,
          52 / pageHeight,
          384,
          467,
        );
        ctx.drawImage(right, 0, 0);
        ctx.restore();
      }
      if (left.naturalWidth && time > 12.29) {
        ctx.globalAlpha = smoothRange(12.29, 12.51, time);
        ctx.transform(
          213 / pageWidth,
          104 / pageWidth,
          (-149 - 13 * settle) / pageHeight,
          (-67 + 128 * settle) / pageHeight,
          252,
          530,
        );
        ctx.drawImage(left, 0, 0);
      }
      ctx.restore();
    },
    dispose() {
      for (const page of pages) page.onload = null;
    },
  };
}
