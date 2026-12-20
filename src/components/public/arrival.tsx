"use client";

import { animate } from "animejs";
import { useEffect, useRef, useState } from "react";
import { ARRIVAL_COMPLETE_EVENT } from "@/lib/motionTokens";
import { createFlight } from "./eagle-flight";

export function Arrival() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const trail = useRef<HTMLCanvasElement>(null);
  const perch = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const number = useRef<HTMLOutputElement>(null);
  const [visible, setVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const announced = useRef(false);

  // Let the hero intro start as the overlay begins to fade instead of
  // finishing unseen behind it.
  useEffect(() => {
    if (visible && !leaving) return;
    if (announced.current) return;
    announced.current = true;
    window.dispatchEvent(new Event(ARRIVAL_COMPLETE_EVENT));
  }, [leaving, visible]);

  useEffect(() => {
    if (!visible || !canvas.current || !trail.current || !perch.current) return;
    if (location.hash) {
      setVisible(false);
      return;
    }
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let renderer: Awaited<ReturnType<typeof createFlight>> | undefined;
    const clock = { progress: 0 };
    let disposed = false;
    let landing: ReturnType<typeof animate> | undefined;
    let hold = 0;
    const update = () => {
      const value = Math.floor(clock.progress);
      if (number.current) number.current.value = `${value}%`;
      if (bar.current) {
        bar.current.style.setProperty(
          "--progress",
          String(clock.progress / 100),
        );
        bar.current.setAttribute("aria-valuenow", String(value));
      }
      renderer?.draw(reduced ? 100 : clock.progress);
    };
    const finish = () => {
      if (disposed || landing) return;
      landing = animate(clock, {
        progress: 100,
        duration: reduced ? 0 : 1100,
        ease: "outQuad",
        onUpdate: update,
        onComplete: () => {
          update();
          hold = window.setTimeout(() => setLeaving(true), reduced ? 100 : 900);
        },
      });
    };
    update();
    const flight = animate(clock, {
      autoplay: false,
      progress: 85,
      duration: reduced ? 250 : 3900,
      ease: "linear",
      onUpdate: update,
      onComplete: finish,
    });
    // Start after both the model and font are ready; a failed asset cannot trap the page.
    const assetTimeout = window.setTimeout(() => flight.play(), 2500);
    createFlight(canvas.current, trail.current, perch.current)
      .then((result) => {
        if (disposed) {
          result.dispose();
          return;
        }
        renderer = result;
        clearTimeout(assetTimeout);
        update();
        flight.play();
      })
      .catch((error: unknown) => {
        console.warn("Eagle intro unavailable", error);
        clearTimeout(assetTimeout);
        flight.play();
      });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setVisible(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      disposed = true;
      flight.cancel();
      clearTimeout(assetTimeout);
      renderer?.dispose();
      landing?.cancel();
      clearTimeout(hold);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [visible]);

  if (!visible) return null;
  return (
    <div
      className="arrival"
      data-leaving={leaving}
      onTransitionEnd={(event) => {
        if (event.target === event.currentTarget && leaving) setVisible(false);
      }}
    >
      <canvas
        className="arrival-trail"
        ref={trail}
        tabIndex={-1}
        aria-hidden="true"
      />
      <canvas
        className="arrival-eagle"
        ref={canvas}
        tabIndex={-1}
        aria-hidden="true"
      />
      <div className="arrival-content">
        <div className="arrival-word" role="img" aria-label="Loading">
          <span aria-hidden="true">Lo</span>
          <span className="arrival-perch" ref={perch} aria-hidden="true">
            a
            <i className="arrival-baseline" />
          </span>
          <span aria-hidden="true">ding</span>
        </div>
        <div
          className="arrival-progress"
          role="progressbar"
          aria-label="Loading InnoFusion"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
          ref={bar}
        >
          <span className="arrival-progress-bar" />
        </div>
        <output
          ref={number}
          className="arrival-number"
          aria-label="Loading progress"
        >
          0%
        </output>
      </div>
      <a
        className="arrival-credit"
        href="/innofusion/loader/CREDITS.txt"
        target="_blank"
        rel="noreferrer"
      >
        Eagle credit
      </a>
      <button type="button" onClick={() => setVisible(false)}>
        Skip intro
      </button>
    </div>
  );
}
