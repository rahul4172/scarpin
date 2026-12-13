"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { RefObject } from "react";
import { smoothRange, timelineProjection } from "./chapter-timing";
import { loadHallInk } from "./hall-ink";

// The master blends into the next shot before that chapter owns its canvas.
// Times are expressed as source frame numbers at 30 fps.
const fps = 30;
const chapters = [
  ["home", 0, 0, 221],
  ["about", 222, 257, 464],
  ["tracks", 465, 498, 731],
  ["timeline", 732, 767, 1271],
  ["grounds", 1272, 1307, 1571],
] as const;

function positionLabels(nodes: HTMLElement[], time: number) {
  const { head, scale, focus } = timelineProjection(time);
  nodes.forEach((node, index) => {
    const height = 370 + index * 236;
    const strength = smoothRange(height - 19, height + 110, head);
    const left = index % 2 === 0;
    const knot = left ? 389 : 460;
    const reach = knot + ((left ? 329 : 522) - knot) * strength;
    const pullback = smoothRange(14.6, 15.7, time);
    const anchor = left ? reach - 12 : reach + 14 + 166 * pullback;
    const x = 425 + (anchor - 425) * scale;
    const textRail = 425 + (317 - 425) * scale;
    const y = 265 + (height - focus) * scale;
    const opacity =
      strength * smoothRange(12, 64, y) * (1 - smoothRange(472, 520, y));
    node.style.setProperty("--node-text-rail", `${(textRail / 850) * 100}%`);
    node.style.setProperty("--node-x", `${(x / 850) * 100}%`);
    node.style.setProperty("--node-y", `${(y / 531.25) * 100}%`);
    node.style.setProperty("--node-reveal", String(opacity));
  });
}

export function useScrollVideo(
  root: RefObject<HTMLDivElement | null>,
  film: RefObject<HTMLVideoElement | null>,
) {
  useGSAP(
    () => {
      const page = root.current;
      const element = film.current;
      if (!page || !element) return;
      const video: HTMLVideoElement = element;
      gsap.registerPlugin(ScrollTrigger);
      const preferences = gsap.matchMedia();
      preferences.add("(prefers-reduced-motion: no-preference)", () => {
        let nextEditFrame = 0;
        const scenes = chapters.map(
          ([id, startFrame, firstCleanFrame, lastCleanFrame]) => {
            const editStart = nextEditFrame;
            nextEditFrame += lastCleanFrame - firstCleanFrame + 1;
            const section = page.querySelector<HTMLElement>(`#${id}`);
            if (!section) throw new Error(`Missing film chapter: ${id}`);
            return {
              id,
              start: startFrame / fps,
              firstCleanFrame,
              lastCleanFrame,
              editStart,
              section,
              surfaces: Array.from(section.querySelectorAll("canvas")).map(
                (canvas) => ({
                  canvas,
                  ctx: canvas.getContext("2d"),
                  slot: canvas.closest<HTMLElement>(".track-slot"),
                }),
              ),
            };
          },
        );
        const labels = Array.from(
          page.querySelectorAll<HTMLElement>(".milestone"),
        );
        let target = 0;
        let anchors: { y: number; frame: number }[] = [];
        let lastPainted = -1;
        let activeIndex = -1;
        const hallInk = loadHallInk(() => {
          if (activeIndex === 1) {
            lastPainted = -1;
            paint();
          }
        });
        function measure() {
          const top = (el: Element) =>
            el.getBoundingClientRect().top + window.scrollY;
          const h = window.innerHeight;
          const [home, hall, tracks, timeline, grounds] = scenes.map(
            (scene) => scene.section,
          );
          const portrait = matchMedia(
            "(max-width: 900px) and (orientation: portrait)",
          ).matches;
          const at = (element: HTMLElement, viewportOffset: number) =>
            top(element) - viewportOffset * h;
          const timelineExit = top(timeline) + timeline.offsetHeight;
          const tracksEntry = at(tracks, 0.42);
          // One advancing playhead across the document. Incoming compositions
          // reach their first clean frame as their artwork enters the viewport.
          const cues = [
            { y: top(home), time: 0 },
            { y: at(hall, 0.9), time: 257 / fps },
            {
              y: Math.min(
                portrait
                  ? at(hall, 0.02)
                  : top(hall) + hall.offsetHeight * 0.45,
                tracksEntry - h * 0.22,
              ),
              time: 13.9,
            },

            { y: tracksEntry, time: 16.6 },

            { y: at(timeline, 0.55), time: 767 / fps },
            { y: timelineExit - h, time: 41.7 },
            { y: timelineExit - h * 0.46, time: 1270 / fps },

            { y: at(grounds, 0.78), time: 1307 / fps },
            {
              y: Math.max(
                top(grounds),
                top(grounds) + grounds.offsetHeight - h * 0.72,
              ),
              time: 52.4 - 1 / fps,
            },
          ];
          // Interpolate in clean-frame space so a source crossfade consumes
          // neither a rendered frame nor a stretch of stationary scroll.
          anchors = cues.map(({ y, time }) => {
            const frame = Math.round(time * fps);
            const scene =
              scenes.findLast((s) => frame >= s.firstCleanFrame) ?? scenes[0];
            return {
              y,
              frame: scene.editStart + frame - scene.firstCleanFrame,
            };
          });
          for (let i = 1; i < anchors.length; i++) {
            anchors[i].y = Math.max(anchors[i].y, anchors[i - 1].y + 1);
          }
        }
        function paint() {
          if (
            video.readyState < 2 ||
            video.seeking ||
            video.currentTime === lastPainted
          )
            return;
          const time = video.currentTime;
          lastPainted = time;
          const frame = Math.floor(time * fps + 0.001);
          const scene = scenes[activeIndex];
          if (
            !scene ||
            frame < scene.firstCleanFrame ||
            frame > scene.lastCleanFrame
          )
            return;
          const local = time - scene.start;
          scene.section.dataset.filmPosition = "playing";
          scene.surfaces.forEach(({ ctx, canvas, slot }, i) => {
            if (!ctx) return;
            if (slot) {
              const onset = 0.38 + i * 0.83 + (i >= 3 ? 0.54 : 0);
              const reveal = smoothRange(onset, onset + 0.65, local);
              slot.style.setProperty("--reveal", String(reveal));
              const x = 171 + (i % 3) * 254,
                y = i < 3 ? 161 : 373;
              const scale = video.videoWidth / 850;
              ctx.drawImage(
                video,
                (x - 120) * scale,
                (y - 93) * scale,
                240 * scale,
                186 * scale,
                0,
                0,
                canvas.width,
                canvas.height,
              );
            } else {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              if (scene.id === "about") hallInk.draw(ctx, time);
            }
            canvas.dataset.ready = "true";
          });
          if (scene.id === "timeline") positionLabels(labels, local);
        }
        function selectChapter(index: number) {
          if (index !== activeIndex) {
            lastPainted = -1;
            scenes.forEach(({ section, surfaces }, i) => {
              section.dataset.filmPosition =
                i < index || (i === index && activeIndex > index)
                  ? "after"
                  : "before";
              for (const { canvas, slot } of surfaces) {
                delete canvas.dataset.ready;
                slot?.style.setProperty(
                  "--reveal",
                  section.dataset.filmPosition === "after" ? "1" : "0",
                );
              }
            });
            if (index !== 3) positionLabels(labels, index < 3 ? 0 : 17.3);
            activeIndex = index;
          }
        }
        function seek() {
          if (!Number.isFinite(video.duration) || video.seeking) return;
          const t = Math.min(target, video.duration - 0.5 / fps);
          if (Math.abs(video.currentTime - t) >= 0.029) video.currentTime = t;
          else paint();
        }
        function settled() {
          paint();
          seek();
        }
        function update() {
          const y = window.scrollY;
          const i = anchors.findIndex((a) => a.y > y);
          if (i < 0) target = nextEditFrame - 1;
          else if (i === 0) target = 0;
          else {
            const a = anchors[i - 1],
              b = anchors[i];
            target = a.frame + ((b.frame - a.frame) * (y - a.y)) / (b.y - a.y);
          }
          const editFrame = Math.floor(target);
          const index = Math.max(
            0,
            scenes.findLastIndex((scene) => editFrame >= scene.editStart),
          );
          const scene = scenes[index];
          selectChapter(index);
          target =
            (scene.firstCleanFrame + editFrame - scene.editStart + 0.5) / fps;
          seek();
        }
        const fallback = () => {
          for (const { section } of scenes) {
            delete section.dataset.scrubbing;
            delete section.dataset.filmPosition;
          }
        };
        for (const { section } of scenes) section.dataset.scrubbing = "true";
        video.addEventListener("loadedmetadata", seek);
        video.addEventListener("loadeddata", settled);
        video.addEventListener("seeked", settled);
        video.addEventListener("error", fallback);
        video.src = "/innofusion/Main_scrollytelling.mp4";
        measure();
        const trigger = ScrollTrigger.create({
          start: 0,
          end: "max",
          onUpdate: update,
          onRefresh: () => {
            measure();
            update();
          },
        });
        update();
        return () => {
          trigger.kill();
          hallInk.dispose();
          video.removeEventListener("loadedmetadata", seek);
          video.removeEventListener("loadeddata", settled);
          video.removeEventListener("seeked", settled);
          video.removeEventListener("error", fallback);
          fallback();
          for (const { surfaces } of scenes)
            for (const { canvas, slot } of surfaces) {
              delete canvas.dataset.ready;
              slot?.style.removeProperty("--reveal");
            }
          video.removeAttribute("src");
          video.load();
        };
      });
      return () => preferences.revert();
    },
    { scope: root },
  );
}
