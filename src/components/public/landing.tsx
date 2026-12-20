"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import {
  AnimatePresence,
  motion,
  MotionConfig,
  useMotionValue,
  useMotionValueEvent,
  useScroll,
} from "motion/react";
import Image from "next/image";
import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { initLandingAnime } from "@/lib/landingAnime";
import {
  adaptDuration,
  isLowEndDevice,
  motionTokens,
} from "@/lib/motionTokens";
import { Arrival } from "./arrival";
import {
  faqs,
  keepers,
  milestones,
  navigation,
  previousChapters,
  rewards,
  socialLinks,
  tracks,
} from "./landing-content";

const figmaAsset = "/innofusion/figma";
const registrationLink = "#registration";

function useLowEndDevice() {
  const [lowEnd, setLowEnd] = useState(false);

  useEffect(() => {
    setLowEnd(isLowEndDevice());
  }, []);

  return lowEnd;
}

function useAdaptedDurations(lowEnd: boolean) {
  return {
    fastDuration: adaptDuration(motionTokens.duration.fast, false, lowEnd),
    normalDuration: adaptDuration(motionTokens.duration.normal, false, lowEnd),
    slowDuration: adaptDuration(motionTokens.duration.slow, false, lowEnd),
  };
}

function useFocusTrap(ref: RefObject<HTMLDivElement | null>, active: boolean) {
  useEffect(() => {
    if (!active || !ref.current) return;
    const el = ref.current;
    const focusable = el.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    function handleKey(event: KeyboardEvent) {
      if (event.key !== "Tab") return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }

    el.addEventListener("keydown", handleKey);
    first?.focus();
    return () => el.removeEventListener("keydown", handleKey);
  }, [active, ref]);
}

function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [active]);
}

function Arrow({
  direction = "right",
}: {
  direction?: "right" | "down" | "out";
}) {
  const glyph = { right: "→", down: "↓", out: "↗" }[direction];
  return (
    <span aria-hidden="true" className="arrow">
      {glyph}
    </span>
  );
}

function Wordmark() {
  return (
    <a className="brand" href="#home" aria-label="InnoFusion 4.0 home">
      <Image
        src={`${figmaAsset}/if-logo.png`}
        width={88}
        height={88}
        alt=""
        priority
      />
      <span>
        INNOFUSION <b>4.0</b>
      </span>
    </a>
  );
}

function Header({
  active,
  lowEnd,
  showRegister,
}: {
  active: string;
  lowEnd: boolean;
  showRegister: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const { fastDuration, normalDuration } = useAdaptedDurations(lowEnd);

  useEffect(() => {
    if (!expanded) return;
    navRef.current?.querySelector("a")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setExpanded(false);
      toggle.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  return (
    <motion.header
      className="site-header"
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.65,
        ease: motionTokens.easing.smooth,
      }}
    >
      <div className="header-inner">
        <Wordmark />
        <nav className="desktop-nav" aria-label="Main navigation">
          {navigation.map(([id, label]) => {
            const isActive = active === id;
            return (
              <a
                aria-current={isActive ? "location" : undefined}
                href={`#${id}`}
                key={id}
              >
                {label}
                {isActive && (
                  <motion.span
                    className="desktop-nav-indicator"
                    layoutId="desktop-nav-active"
                    aria-hidden="true"
                    transition={{
                      duration: fastDuration,
                      ease: motionTokens.easing.smooth,
                    }}
                  />
                )}
              </a>
            );
          })}
        </nav>
        <div className="header-cta-slot">
          <AnimatePresence>
            {showRegister && (
              <motion.a
                key="header-register"
                className="button button--gold header-register"
                href={registrationLink}
                initial={{ opacity: 0, y: -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.96 }}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                transition={{
                  duration: fastDuration,
                  ease: motionTokens.easing.smooth,
                }}
              >
                Register now <Arrow direction="out" />
              </motion.a>
            )}
          </AnimatePresence>
        </div>
        <motion.button
          type="button"
          className="menu-toggle"
          ref={toggle}
          aria-expanded={expanded}
          aria-controls={expanded ? "mobile-nav" : undefined}
          whileTap={{ scale: 0.97 }}
          transition={{
            duration: fastDuration,
            ease: motionTokens.easing.sharp,
          }}
          onClick={() => setExpanded(!expanded)}
        >
          <span>{expanded ? "Close" : "Menu"}</span>
          <span className="menu-toggle-icon" aria-hidden="true">
            {expanded ? "×" : "☰"}
          </span>
        </motion.button>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {expanded && (
          <motion.nav
            key="mobile-nav"
            className="mobile-nav"
            id="mobile-nav"
            aria-label="Mobile navigation"
            ref={navRef}
            initial={{ opacity: 0, y: -motionTokens.distance.sm }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -motionTokens.distance.sm }}
            transition={{
              duration: normalDuration,
              ease: motionTokens.easing.smooth,
            }}
          >
            {navigation.map(([id, label]) => (
              <a
                href={`#${id}`}
                key={id}
                onClick={() => setExpanded(false)}
                aria-current={active === id ? "location" : undefined}
              >
                {label}
                <Arrow />
              </a>
            ))}
            <a
              className="button button--gold"
              href={registrationLink}
              onClick={() => setExpanded(false)}
            >
              Register now <Arrow direction="out" />
            </a>
          </motion.nav>
        )}
      </AnimatePresence>
    </motion.header>
  );
}

function Heading({
  id,
  eyebrow,
  first,
  accent,
  children,
}: {
  id: string;
  eyebrow: string;
  first: string;
  accent: string;
  children?: ReactNode;
}) {
  return (
    <div className="section-heading">
      <p className="eyebrow">{eyebrow}</p>
      <h2 id={id}>
        {first}
        <br />
        <em>{accent}</em>
      </h2>
      {children && <p className="section-intro">{children}</p>}
    </div>
  );
}

function Hero({ lowEnd }: { lowEnd: boolean }) {
  const heroRef = useRef<HTMLElement>(null);
  const [stageInteractive, setStageInteractive] = useState(true);
  const [heroInteractive, setHeroInteractive] = useState(true);
  const [footerInteractive, setFooterInteractive] = useState(true);
  const [nextChapterInteractive, setNextChapterInteractive] = useState(false);
  const [wallsInteractive, setWallsInteractive] = useState(false);

  const skyY = useMotionValue(0);
  const castleY = useMotionValue(0);
  const valleyScrimOpacity = useMotionValue(0);
  const titleOpacity = useMotionValue(1);
  const titleY = useMotionValue(0);
  const copyOpacity = useMotionValue(1);
  const copyY = useMotionValue(0);
  const footerOpacity = useMotionValue(1);
  const footerY = useMotionValue(0);
  const nextChapterOpacity = useMotionValue(0);
  const nextChapterY = useMotionValue(28);
  const wallsOpacity = useMotionValue(0);
  const wallsY = useMotionValue(24);
  const stageOpacity = useMotionValue(1);

  const { fastDuration } = useAdaptedDurations(lowEnd);

  useEffect(() => {
    const heroEl = heroRef.current;
    if (!heroEl) return;

    let rafId = 0;

    const syncHeroProgress = () => {
      rafId = 0;
      const vh = window.innerHeight;
      const scrollable = Math.max(1, heroEl.offsetHeight - vh);
      const p = Math.min(
        1,
        Math.max(0, -heroEl.getBoundingClientRect().top / scrollable),
      );

      // Act 2 glides sky & castle gently up; Act 3 pans down past the castle walls to center the valley road & lake boat
      const isCompact = window.innerWidth <= 760;
      const riseEarly = rangeProgress(p, 0, 0.45);
      const riseLate = rangeProgress(p, 0.46, 0.72);
      const castleLiftEarly = vh * (isCompact ? 0.04 : 0.08);
      const castleLiftLate = vh * (isCompact ? 0.22 : 0.46);
      skyY.set(-24 * riseEarly - vh * 0.14 * riseLate);
      castleY.set(-castleLiftEarly * riseEarly - castleLiftLate * riseLate);
      valleyScrimOpacity.set(
        Math.max(
          0.55 * rangeProgress(p, 0.2, 0.36),
          rangeProgress(p, 0.48, 0.68),
        ),
      );

      // Stage 1 (p = 0 -> 0.20): Title, copy, buttons, tagline, and footer fade completely out
      const titleFade = 1 - rangeProgress(p, 0.03, 0.19);
      const copyFade = 1 - rangeProgress(p, 0.02, 0.18);
      const footFade = 1 - rangeProgress(p, 0.03, 0.2);
      titleOpacity.set(titleFade);
      titleY.set(-30 * rangeProgress(p, 0, 0.19));
      copyOpacity.set(copyFade);
      copyY.set(-22 * rangeProgress(p, 0, 0.18));
      footerOpacity.set(footFade);
      footerY.set(14 * rangeProgress(p, 0, 0.2));

      // Stage 2 (p = 0.24 -> 0.56): "Great ideas begin beyond the ordinary."
      const nextIn = rangeProgress(p, 0.24, 0.35);
      const nextOut = 1 - rangeProgress(p, 0.48, 0.57);
      const nextFade = Math.min(nextIn, nextOut);
      nextChapterOpacity.set(nextFade);
      nextChapterY.set(26 * (1 - nextIn) - 18 * rangeProgress(p, 0.48, 0.57));

      // Stage 3 (p = 0.60 -> 0.89): "Beyond the castle walls." over raised lake + boat panorama
      const wallsIn = rangeProgress(p, 0.6, 0.72);
      const wallsOut = 1 - rangeProgress(p, 0.8, 0.89);
      const wallsFade = Math.min(wallsIn, wallsOut);
      wallsOpacity.set(wallsFade);
      wallsY.set(24 * (1 - wallsIn) - 14 * rangeProgress(p, 0.8, 0.89));

      // Crossfade Hero stage smoothly out over the already-pinned empty Great Hall chamber
      const stageFade = 1 - rangeProgress(p, 0.84, 0.96);
      stageOpacity.set(stageFade);

      const nextStage = stageFade > 0.08;
      const nextHero = copyFade > 0.05 && nextStage;
      const nextFooter = footFade > 0.05 && nextStage;
      const nextChapter = nextFade > 0.12 && nextStage;
      const nextWalls = wallsFade > 0.12 && nextStage;
      setStageInteractive((prev) => (prev === nextStage ? prev : nextStage));
      setHeroInteractive((prev) => (prev === nextHero ? prev : nextHero));
      setFooterInteractive((prev) => (prev === nextFooter ? prev : nextFooter));
      setNextChapterInteractive((prev) =>
        prev === nextChapter ? prev : nextChapter,
      );
      setWallsInteractive((prev) => (prev === nextWalls ? prev : nextWalls));
    };

    const scheduleSync = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(syncHeroProgress);
    };

    syncHeroProgress();
    window.addEventListener("scroll", scheduleSync, { passive: true });
    window.addEventListener("resize", scheduleSync);
    const observer = new ResizeObserver(scheduleSync);
    observer.observe(heroEl);

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleSync);
      window.removeEventListener("resize", scheduleSync);
      observer.disconnect();
    };
  }, [
    castleY,
    copyOpacity,
    copyY,
    footerOpacity,
    footerY,
    nextChapterOpacity,
    nextChapterY,
    skyY,
    stageOpacity,
    titleOpacity,
    titleY,
    valleyScrimOpacity,
    wallsOpacity,
    wallsY,
  ]);

  return (
    <section
      ref={heroRef}
      className="hero-section"
      id="home"
      aria-labelledby="home-title"
    >
      <motion.div
        className="hero-stage"
        style={{
          opacity: stageOpacity,
          pointerEvents: stageInteractive ? "auto" : "none",
        }}
      >
        <motion.div
          className="hero-sky"
          aria-hidden="true"
          style={{ y: skyY }}
          initial={{ opacity: 0.72, scale: 1.05 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.15, ease: motionTokens.easing.smooth }}
        >
          <Image
            src={`${figmaAsset}/night-sky.png`}
            width={1679}
            height={937}
            alt=""
            priority
          />
        </motion.div>
        <motion.div
          className="hero-castle-wrap"
          aria-hidden="true"
          style={{ y: castleY }}
          initial={{ opacity: 0.82, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.25, ease: motionTokens.easing.smooth }}
        >
          <Image
            src={`${figmaAsset}/castle-valley.png`}
            width={1186}
            height={662}
            alt=""
            priority
          />
        </motion.div>
        <div className="hero-vignette-left" aria-hidden="true" />
        <div className="hero-vignette-bottom" aria-hidden="true" />
        <motion.div
          className="hero-valley-scrim"
          aria-hidden="true"
          style={{ opacity: valleyScrimOpacity }}
        />
        <div className="hero-embers" aria-hidden="true" />

        <div className="hero-content">
          <motion.div
            className="hero-title"
            style={{
              opacity: titleOpacity,
              y: titleY,
            }}
          >
            <p className="eyebrow eyebrow--lined" data-hero-eyebrow>
              UEM Kolkata presents
            </p>
            <h1 id="home-title" data-hero-wordmark>
              <Image
                src={`${figmaAsset}/wordmark-gold.png`}
                alt="InnoFusion 4.0"
                width={866}
                height={288}
                priority
              />
            </h1>
          </motion.div>

          <motion.div
            className="hero-copy"
            style={{
              opacity: copyOpacity,
              y: copyY,
              pointerEvents: heroInteractive ? "auto" : "none",
            }}
          >
            <p className="hero-copy-desc" data-hero-desc>
              30-hour India&apos;s premier Software + Hardware Hackathon where
              brilliant minds come together to transform ambitious ideas into
              meaningful innovations.
            </p>
            <div className="hero-actions">
              <motion.a
                className="button button--gold"
                data-hero-cta
                href={registrationLink}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                transition={{
                  duration: fastDuration,
                  ease: motionTokens.easing.sharp,
                }}
              >
                Register now <Arrow direction="out" />
              </motion.a>
              <motion.a
                className="button button--quiet"
                data-hero-cta
                href="#about"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                transition={{
                  duration: fastDuration,
                  ease: motionTokens.easing.sharp,
                }}
              >
                Explore the experience <Arrow />
              </motion.a>
            </div>
          </motion.div>

          <motion.p
            className="hero-tagline"
            style={{
              opacity: copyOpacity,
              y: copyY,
            }}
          >
            <span data-hero-tagline>
              Clash with Codes, Conquer with Vision!~
            </span>
          </motion.p>

          <motion.div
            className="hero-next-chapter"
            style={{
              opacity: nextChapterOpacity,
              y: nextChapterY,
              pointerEvents: nextChapterInteractive ? "auto" : "none",
            }}
          >
            <div className="hero-next-left">
              <p className="eyebrow">01 / The next chapter</p>
              <h2>
                Great ideas begin
                <br />
                beyond the ordinary.
              </h2>
              <p className="hero-next-tagline">Imagine. Build. Transform.</p>
            </div>
            <div className="hero-next-right">
              <p>
                Bring software and hardware together. Turn a spark of
                imagination into something real.
              </p>
              <a className="hero-next-link" href="#about">
                Discover InnoFusion <Arrow direction="down" />
              </a>
            </div>
          </motion.div>

          <motion.div
            className="hero-walls-chapter"
            style={{
              opacity: wallsOpacity,
              y: wallsY,
              pointerEvents: wallsInteractive ? "auto" : "none",
            }}
          >
            <h2 className="hero-walls-title">Beyond the castle walls.</h2>
            <div className="hero-walls-bar">
              <div className="hero-walls-meta">
                <span>01 / The Great Hall</span>
                <span>01 — 06</span>
              </div>
              <div className="hero-walls-actions">
                <a className="hero-walls-skip" href="#about">
                  Skip motion
                </a>
                <motion.a
                  className="button button--quiet"
                  href="#about"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{
                    duration: fastDuration,
                    ease: motionTokens.easing.sharp,
                  }}
                >
                  Continue the journey <Arrow />
                </motion.a>
              </div>
            </div>
          </motion.div>

          <motion.div
            className="hero-footer"
            style={{
              opacity: footerOpacity,
              y: footerY,
              pointerEvents: footerInteractive ? "auto" : "none",
            }}
          >
            <div className="hero-footer-top" data-hero-meta>
              <span className="hero-dates">Dates to be announced</span>
              <motion.a
                className="hero-scroll-cta"
                href="#about"
                animate={{ y: [0, 4, 0] }}
                transition={{
                  duration: 2.4,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              >
                Scroll to discover <Arrow direction="down" />
              </motion.a>
            </div>
            <div className="hero-footer-hairline" />
            <div className="hero-footer-bottom" data-hero-meta>
              <span>Software + Hardware · One extraordinary world.</span>
              <span>Kolkata, India</span>
            </div>
            <p className="hero-mobile-meta" data-hero-meta>
              UEM, KOLKATA / Dates to be announced
            </p>
          </motion.div>
        </div>
      </motion.div>
    </section>
  );
}

function GreatHall({ lowEnd }: { lowEnd: boolean }) {
  const hallRef = useRef<HTMLElement>(null);
  const [unfoldInteractive, setUnfoldInteractive] = useState(false);
  const [storyInteractive, setStoryInteractive] = useState(false);
  const [storyPhase, setStoryPhase] = useState<"03" | "04">("03");

  const stageOpacity = useMotionValue(1);
  const chamberY = useMotionValue(16);
  const chamberScale = useMotionValue(1.04);
  const bookY = useMotionValue(24);
  const bookScale = useMotionValue(0.92);
  const bookRotate = useMotionValue(-1.8);
  const bookOpacity = useMotionValue(0);
  const unfoldOpacity = useMotionValue(0);
  const unfoldY = useMotionValue(22);
  const storyOpacity = useMotionValue(0);
  const hallY = useMotionValue(22);
  const para2Opacity = useMotionValue(0);
  const para2Y = useMotionValue(16);

  useEffect(() => {
    const hallEl = hallRef.current;
    if (!hallEl) return;

    let rafId = 0;

    const syncHallProgress = () => {
      rafId = 0;
      if (window.innerWidth <= 760) {
        stageOpacity.set(1);
        chamberY.set(0);
        chamberScale.set(1);
        bookY.set(0);
        bookScale.set(1);
        bookRotate.set(0);
        bookOpacity.set(1);
        unfoldOpacity.set(0);
        storyOpacity.set(1);
        hallY.set(0);
        para2Opacity.set(1);
        para2Y.set(0);
        setUnfoldInteractive(false);
        setStoryInteractive(true);
        setStoryPhase("04");
        return;
      }

      const rect = hallEl.getBoundingClientRect();
      const scrollable = Math.max(1, hallEl.offsetHeight - window.innerHeight);
      const p = Math.min(1, Math.max(0, -rect.top / scrollable));

      // The empty Gothic chamber pans & breathes independently in the background before dissolving into Tracks
      stageOpacity.set(1 - rangeProgress(p, 0.84, 0.96));
      chamberY.set(16 - 30 * rangeProgress(p, 0, 0.92));
      chamberScale.set(
        1.04 -
          0.04 * rangeProgress(p, 0, 0.45) +
          0.03 * rangeProgress(p, 0.65, 0.96),
      );

      // Separated transparent spellbook fades in, drifts gracefully above the horizon line, and fades out cleanly
      const bookIn = rangeProgress(p, 0.21, 0.35);
      const bookOut = 1 - rangeProgress(p, 0.74, 0.84);
      const bookExit = rangeProgress(p, 0.74, 0.84);
      bookY.set(24 * (1 - bookIn) - 18 * bookExit);
      bookScale.set(0.92 + 0.08 * bookIn - 0.04 * bookExit);
      bookRotate.set(-1.8 * (1 - bookIn) + 1.2 * bookExit);
      bookOpacity.set(Math.min(bookIn, bookOut));

      // Beat 1 (02 — 06): "A new chapter unfolds." over the illuminated open book
      const uIn = rangeProgress(p, 0.26, 0.35);
      const uOut = 1 - rangeProgress(p, 0.39, 0.46);
      const uFade = Math.min(uIn, uOut);
      unfoldOpacity.set(uFade);
      unfoldY.set(22 * (1 - uIn) - 12 * rangeProgress(p, 0.39, 0.46));

      // Beat 2 (03 — 06): Heading + first paragraph reveal after Beat 1 fades out
      const sIn = rangeProgress(p, 0.47, 0.56);
      const sOut = 1 - rangeProgress(p, 0.74, 0.84);
      const sFade = Math.min(sIn, sOut);
      storyOpacity.set(sFade);
      hallY.set(22 * (1 - sIn) - 10 * rangeProgress(p, 0.74, 0.84));

      // Beat 3 (04 — 06): Second paragraph eases in cleanly on continued scroll
      const p2In = rangeProgress(p, 0.61, 0.69);
      para2Opacity.set(p2In * sOut);
      para2Y.set(16 * (1 - p2In));

      const nextUnfold = uFade > 0.12;
      const nextStory = sFade > 0.12;
      const nextPhase = p >= 0.61 ? "04" : "03";
      setUnfoldInteractive((prev) => (prev === nextUnfold ? prev : nextUnfold));
      setStoryInteractive((prev) => (prev === nextStory ? prev : nextStory));
      setStoryPhase((prev) => (prev === nextPhase ? prev : nextPhase));
    };

    const scheduleSync = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(syncHallProgress);
    };

    syncHallProgress();
    window.addEventListener("scroll", scheduleSync, { passive: true });
    window.addEventListener("resize", scheduleSync);
    const observer = new ResizeObserver(scheduleSync);
    observer.observe(hallEl);

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleSync);
      window.removeEventListener("resize", scheduleSync);
      observer.disconnect();
    };
  }, [
    bookOpacity,
    bookRotate,
    bookScale,
    bookY,
    chamberScale,
    chamberY,
    hallY,
    para2Opacity,
    para2Y,
    stageOpacity,
    storyOpacity,
    unfoldOpacity,
    unfoldY,
  ]);

  const { fastDuration } = useAdaptedDurations(lowEnd);

  return (
    <section
      ref={hallRef}
      id="about"
      className="hall-section"
      aria-labelledby="about-title"
    >
      <motion.div className="hall-stage" style={{ opacity: stageOpacity }}>
        <div className="hall-backdrop" aria-hidden="true">
          <motion.div
            className="hall-chamber-wrap"
            style={{
              y: chamberY,
              scale: chamberScale,
            }}
          >
            <Image
              className="hall-book-art hall-chamber-base"
              src={`${figmaAsset}/great-hall-chamber.png`}
              width={1264}
              height={848}
              alt=""
            />
          </motion.div>
          <motion.div
            className="hall-book-layer"
            style={{
              y: bookY,
              scale: bookScale,
              rotate: bookRotate,
              opacity: bookOpacity,
              transformOrigin: "50% 58%",
            }}
          >
            <motion.div
              className="hall-book-float"
              animate={
                lowEnd
                  ? undefined
                  : { y: [0, -10, 0], rotate: [-0.5, 0.7, -0.5] }
              }
              transition={{
                duration: 7.5,
                repeat: Infinity,
                ease: "easeInOut",
              }}
            >
              <Image
                className="hall-book-art--spellbook"
                src={`${figmaAsset}/great-hall-spellbook.png`}
                width={747}
                height={651}
                alt=""
              />
            </motion.div>
          </motion.div>
          <div className="hall-scrim-bottom" />
          <div className="hall-scrim-right" />
          <motion.div
            className="hall-motes"
            animate={{ y: [0, -12, 0] }}
            transition={{
              duration: 12,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          >
            <Image
              src={`${figmaAsset}/great-hall-motes.svg`}
              width={1440}
              height={900}
              unoptimized
              alt=""
            />
          </motion.div>
        </div>

        <motion.div
          className="hall-unfold"
          style={{
            opacity: unfoldOpacity,
            pointerEvents: unfoldInteractive ? "auto" : "none",
          }}
        >
          <p className="eyebrow hall-unfold-eyebrow">
            01 / Beyond the ordinary
          </p>
          <motion.div className="hall-unfold-body" style={{ y: unfoldY }}>
            <h2 className="hall-unfold-title">A new chapter unfolds.</h2>
          </motion.div>
          <div className="chapter-horizon hall-unfold-horizon">
            <div className="hall-horizon-meta">
              <span>01 / The Great Hall</span>
              <span>02 — 06</span>
            </div>
            <div className="hall-horizon-actions">
              <a className="hero-walls-skip" href="#tracks">
                Skip motion
              </a>
              <motion.a
                className="button button--quiet"
                href="#tracks"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                transition={{
                  duration: fastDuration,
                  ease: motionTokens.easing.sharp,
                }}
              >
                Continue the journey <Arrow />
              </motion.a>
            </div>
          </div>
        </motion.div>

        <motion.div
          className="hall-grid"
          style={{
            opacity: storyOpacity,
            y: hallY,
            pointerEvents: storyInteractive ? "auto" : "none",
          }}
        >
          <p className="hall-caption">A gathering of curious minds</p>
          <div className="hall-copy">
            <Heading
              id="about-title"
              eyebrow="01 / Beyond the ordinary"
              first="The Story of"
              accent="The Great Hall"
            />
            <p>
              InnoFusion is a <strong>30-hour hackathon</strong> hosted by the
              University of Engineering and Management (UEM), Kolkata, bringing
              students from across the country together to devise innovative
              solutions for real-world problems. This event provides a
              collaborative space for students to showcase their skills, gain
              hands-on experience with new technologies, and create projects
              with societal impact.
            </p>
            <motion.p style={{ opacity: para2Opacity, y: para2Y }}>
              Established in 2014 and located in New Town, Kolkata, UEM offers
              students significant industry exposure due to its proximity to top
              corporates and the Netaji Subhash International Airport. Ranked
              among India&apos;s top 10 institutes by the NPTEL program, the IEM
              UEM group is recognized for its industry-focused education,
              fostering a culture of{" "}
              <span className="highlight-lavender">
                innovation, discipline, and excellence
              </span>
              . With robust placement support, the group ensures promising
              career starts, consistently securing 1 to 2 job offers per
              student.
            </motion.p>
          </div>
        </motion.div>

        <motion.div
          className="chapter-horizon"
          style={{
            opacity: storyOpacity,
            pointerEvents: storyInteractive ? "auto" : "none",
          }}
        >
          <div className="hall-horizon-meta">
            <span>01 / The Great Hall</span>
            <span>{storyPhase === "04" ? "04 — 06" : "03 — 06"}</span>
          </div>
          <div className="hall-horizon-actions">
            {storyPhase === "04" ? (
              <span>Editorial Narrative</span>
            ) : (
              <a className="hero-walls-skip" href="#tracks">
                Skip motion
              </a>
            )}
            <motion.a
              className="button button--quiet"
              href="#tracks"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              transition={{
                duration: fastDuration,
                ease: motionTokens.easing.sharp,
              }}
            >
              Continue the journey <Arrow />
            </motion.a>
          </div>
        </motion.div>
      </motion.div>
    </section>
  );
}

function TrackDialogContent({
  selected,
  track,
  onSelect,
  close,
  modalDuration,
  fastDuration,
}: {
  selected: number;
  track: (typeof tracks)[number];
  onSelect: (index: number) => void;
  close: () => void;
  modalDuration: number;
  fastDuration: number;
}) {
  const [activeThemeIndex, setActiveThemeIndex] = useState(0);
  const [copied, setCopied] = useState(false);

  const activeSpark = track.sparks[activeThemeIndex] ?? track.sparks[0] ?? null;

  const copyTrackBrief = async () => {
    if (!activeSpark) return;
    const summary = [
      `InnoFusion 4.0 — ${track.title} (${track.subtitle})`,
      track.brief,
      `Focus Area: ${activeSpark.theme}`,
      `Challenge Spark: ${activeSpark.prompt}`,
      `Suggested Deliverable: ${activeSpark.deliverable}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="track-dialog-shell">
      <div className="track-dialog-visual">
        <motion.div
          key={track.image}
          className="track-dialog-media"
          initial={{ opacity: 0.25, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{
            duration: modalDuration,
            ease: motionTokens.easing.smooth,
          }}
        >
          <Image
            src={`${figmaAsset}/${track.image}`}
            width={1264}
            height={848}
            alt={track.title}
          />
        </motion.div>
        <div className="track-dialog-visual-veil" aria-hidden="true" />
        <div className="track-dialog-visual-top">
          <span className="track-badge">
            Discipline {String(selected + 1).padStart(2, "0")} / 06
          </span>
        </div>
        <div className="track-dialog-visual-bottom">
          <p className="eyebrow">Magical Discipline</p>
          <p className="track-dialog-subtitle">{track.subtitle}</p>
          <div className="track-spec-pills">
            <span className="track-spec-pill">30-Hour Build</span>
            <span className="track-spec-pill">1–4 Builders</span>
            <span className="track-spec-pill">Live Demo</span>
          </div>
        </div>
      </div>

      <div className="track-dialog-content">
        <button
          type="button"
          className="dialog-close"
          onClick={close}
          aria-label="Close track details"
        >
          <span className="dialog-close-glyph" aria-hidden="true">
            ×
          </span>
        </button>

        <motion.div
          key={track.title}
          className="track-dialog-body"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: fastDuration,
            ease: motionTokens.easing.smooth,
          }}
        >
          <p className="eyebrow">
            Track {String(selected + 1).padStart(2, "0")} · Overview
          </p>
          <h3 id="track-dialog-title">{track.title}</h3>
          <p className="track-dialog-brief">{track.brief}</p>

          <div className="track-interactive-block">
            <div className="track-block-header">
              <span className="eyebrow">
                Focus Areas &amp; Challenge Sparks
              </span>
              <span className="track-block-hint">Select a focus</span>
            </div>
            <div
              className="track-theme-tabs"
              role="tablist"
              aria-label="Track focus areas"
            >
              {track.sparks.map((spark, index) => {
                const isSelected = index === activeThemeIndex;
                return (
                  <button
                    key={spark.theme}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`track-theme-tab ${isSelected ? "is-active" : ""}`}
                    onClick={() => setActiveThemeIndex(index)}
                  >
                    {spark.theme}
                  </button>
                );
              })}
            </div>

            {activeSpark && (
              <motion.div
                key={`${track.title}-${activeSpark.theme}`}
                role="tabpanel"
                className="track-spark-card"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: fastDuration,
                  ease: motionTokens.easing.smooth,
                }}
              >
                <p className="track-spark-prompt">{activeSpark.prompt}</p>
                <p className="track-spark-deliverable">
                  <span className="track-spark-label">Target deliverable:</span>{" "}
                  {activeSpark.deliverable}
                </p>
              </motion.div>
            )}
          </div>

          <div className="track-dialog-columns">
            <div className="track-info-col">
              <p className="eyebrow">Judging Criteria</p>
              <ul className="track-pillar-list">
                {track.pillars.map((pillar) => (
                  <li key={pillar}>{pillar}</li>
                ))}
              </ul>
            </div>
            <div className="track-info-col">
              <p className="eyebrow">Suggested Tooling</p>
              <div className="track-stack-list">
                {track.stack.map((item) => (
                  <span key={item} className="track-stack-chip">
                    {item}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </motion.div>

        <div className="track-dialog-footer">
          <div className="track-nav-cluster">
            <motion.button
              type="button"
              className="track-nav-btn"
              aria-label="Previous track"
              whileTap={{ scale: 0.94 }}
              onClick={() =>
                onSelect((selected - 1 + tracks.length) % tracks.length)
              }
            >
              ←
            </motion.button>
            <fieldset className="track-dots" aria-label="Jump to track">
              {tracks.map((item, idx) => (
                <button
                  key={item.title}
                  type="button"
                  className={`track-dot ${idx === selected ? "is-active" : ""}`}
                  aria-label={`View Track ${idx + 1}: ${item.title}`}
                  aria-current={idx === selected ? "true" : undefined}
                  onClick={() => onSelect(idx)}
                />
              ))}
            </fieldset>
            <motion.button
              type="button"
              className="track-nav-btn"
              aria-label="Next track"
              whileTap={{ scale: 0.94 }}
              onClick={() => onSelect((selected + 1) % tracks.length)}
            >
              →
            </motion.button>
          </div>

          <div className="track-cta-cluster">
            <motion.button
              type="button"
              className="button button--quiet track-copy-btn"
              whileTap={{ scale: 0.96 }}
              onClick={copyTrackBrief}
            >
              {copied ? "Brief copied ✓" : "Copy brief"}
            </motion.button>
            <motion.a
              className="button button--gold track-register-btn"
              href={registrationLink}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={close}
            >
              Build in this track <Arrow direction="out" />
            </motion.a>
          </div>
        </div>
      </div>
    </div>
  );
}

function TrackDialog({
  selected,
  onSelect,
  close,
  lowEnd,
}: {
  selected: number | null;
  onSelect: (index: number) => void;
  close: () => void;
  lowEnd: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  const track = selected === null ? null : tracks[selected];
  const open = Boolean(track && selected !== null);
  const { fastDuration, normalDuration: modalDuration } =
    useAdaptedDurations(lowEnd);

  useFocusTrap(panelRef, open);
  useScrollLock(open);

  useEffect(() => {
    if (!open || selected === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        onSelect((selected + 1) % tracks.length);
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        onSelect((selected - 1 + tracks.length) % tracks.length);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, selected, onSelect, close]);

  return (
    <AnimatePresence>
      {track && selected !== null && (
        <motion.div
          key="track-dialog"
          className="track-dialog-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: fastDuration }}
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="track-dialog-title"
            className="track-dialog"
            data-lenis-prevent
            initial={{
              opacity: 0,
              scale: 0.94,
              y: motionTokens.distance.md,
            }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{
              duration: modalDuration,
              ease: motionTokens.easing.smooth,
            }}
          >
            <TrackDialogContent
              key={selected}
              selected={selected}
              track={track}
              onSelect={onSelect}
              close={close}
              modalDuration={modalDuration}
              fastDuration={fastDuration}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Tracks({ lowEnd }: { lowEnd: boolean }) {
  const [selected, setSelected] = useState<number | null>(null);
  const openButton = useRef<HTMLButtonElement | null>(null);
  const { fastDuration } = useAdaptedDurations(lowEnd);
  const close = () => {
    setSelected(null);
    requestAnimationFrame(() =>
      openButton.current?.focus({ preventScroll: true }),
    );
  };

  return (
    <>
      <section
        id="tracks"
        className="disciplines"
        aria-labelledby="tracks-title"
      >
        <Heading
          id="tracks-title"
          eyebrow="02 / Explore the disciplines"
          first="The Six Magical"
          accent="Disciplines"
        >
          Every great innovation begins with a different kind of magic.
        </Heading>

        <div className="track-grid">
          {tracks.map((track, index) => (
            <div className="track-slot" key={track.title}>
              <motion.button
                className="track-card"
                type="button"
                whileHover={{ y: -6 }}
                whileTap={{ scale: 0.985 }}
                transition={{
                  duration: fastDuration,
                  ease: motionTokens.easing.sharp,
                }}
                aria-haspopup="dialog"
                onClick={(event) => {
                  openButton.current = event.currentTarget;
                  setSelected(index);
                }}
              >
                <span className="discipline-art" aria-hidden="true">
                  <Image
                    src={`${figmaAsset}/${track.image}`}
                    width={1264}
                    height={848}
                    alt=""
                  />
                </span>
                <span className="discipline-body">
                  <span className="eyebrow">
                    Track {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="track-name">{track.title}</span>
                  <span className="track-description">{track.description}</span>
                  <span className="track-link">
                    Explore discipline <Arrow direction="out" />
                  </span>
                </span>
              </motion.button>
            </div>
          ))}
        </div>

        <div className="chapter-horizon">
          <span>02 / The Six Magical Disciplines</span>
          <span>Six paths. One extraordinary world.</span>
        </div>
      </section>
      <TrackDialog
        selected={selected}
        onSelect={setSelected}
        close={close}
        lowEnd={lowEnd}
      />
    </>
  );
}

type Milestone = (typeof milestones)[number];

type CurvePoint = {
  x: number;
  y: number;
};

type TimelineGeometry = {
  width: number;
  height: number;
  checkpoints: CurvePoint[];
  pathD: string;
};

function buildCurvedTimelinePath(
  axisX: number,
  height: number,
  checkpoints: CurvePoint[],
): string {
  if (checkpoints.length === 0) return "";
  const first = checkpoints[0];
  const last = checkpoints[checkpoints.length - 1];
  const startY = Math.max(0, first.y - 115);
  const endY = Math.min(height, last.y + 115);

  const segments: string[] = [`M ${axisX.toFixed(1)} ${startY.toFixed(1)}`];

  let prevX = axisX;
  let prevY = startY;
  for (const pt of checkpoints) {
    const midY = (prevY + pt.y) / 2;
    segments.push(
      `C ${prevX.toFixed(1)} ${midY.toFixed(1)}, ${pt.x.toFixed(1)} ${midY.toFixed(1)}, ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`,
    );
    prevX = pt.x;
    prevY = pt.y;
  }

  const tailMidY = (prevY + endY) / 2;
  segments.push(
    `C ${prevX.toFixed(1)} ${tailMidY.toFixed(1)}, ${axisX.toFixed(1)} ${tailMidY.toFixed(1)}, ${axisX.toFixed(1)} ${endY.toFixed(1)}`,
  );

  return segments.join(" ");
}

function createTimelineGeometry(
  width: number,
  height: number,
  centersY: number[],
  compact: boolean,
): TimelineGeometry {
  const safeWidth = Math.max(compact ? 64 : 320, width);
  const safeHeight = Math.max(900, height);
  const axisX = compact ? 26 : safeWidth / 2;
  const amplitude = compact
    ? 10
    : Math.min(82, Math.max(46, safeWidth * 0.068));

  const checkpoints: CurvePoint[] = milestones.map((step, index) => ({
    x: compact
      ? index % 2 === 0
        ? axisX - amplitude
        : axisX + amplitude
      : step.side === "left"
        ? axisX - amplitude
        : axisX + amplitude,
    y: centersY[index] ?? 150 + index * 320,
  }));

  return {
    width: safeWidth,
    height: safeHeight,
    checkpoints,
    pathD: buildCurvedTimelinePath(axisX, safeHeight, checkpoints),
  };
}

const DEFAULT_TIMELINE_GEOMETRY: TimelineGeometry = createTimelineGeometry(
  1160,
  1580,
  [150, 475, 800, 1125, 1450],
  false,
);

function findCheckpointLength(
  path: SVGPathElement,
  totalLength: number,
  target: CurvePoint,
): number {
  const samples = 240;
  let bestLength = 0;
  let bestDistSq = Number.POSITIVE_INFINITY;

  for (let s = 0; s <= samples; s += 1) {
    const len = (s / samples) * totalLength;
    const pt = path.getPointAtLength(len);
    const dx = pt.x - target.x;
    const dy = pt.y - target.y;
    const distSq = dx * dx + dy * dy;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestLength = len;
    }
  }

  const windowSpan = totalLength / samples;
  const refineStart = Math.max(0, bestLength - windowSpan);
  const refineEnd = Math.min(totalLength, bestLength + windowSpan);
  for (let len = refineStart; len <= refineEnd; len += 0.5) {
    const pt = path.getPointAtLength(len);
    const dx = pt.x - target.x;
    const dy = pt.y - target.y;
    const distSq = dx * dx + dy * dy;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestLength = len;
    }
  }

  return bestLength;
}

function TimelineMilestone({
  step,
  index,
  isRevealed,
  isActive,
  itemRef,
}: {
  step: Milestone;
  index: number;
  isRevealed: boolean;
  isActive: boolean;
  itemRef: (node: HTMLLIElement | null) => void;
}) {
  return (
    <li
      ref={itemRef}
      className={`timeline-item timeline-item--${step.side} ${isRevealed ? "timeline-item--revealed" : ""} ${isActive ? "timeline-item--active" : ""}`}
    >
      <div className="timeline-card">
        <p className="eyebrow">{step.label}</p>
        <h3>{step.title}</h3>
        <p className="eyebrow">{step.dateAndTime}</p>
        <p className="timeline-desc">{step.description}</p>
      </div>

      <div className="timeline-corridor" aria-hidden="true" />

      {step.artifact && (
        <div className="timeline-artifact" aria-hidden="true">
          <motion.div
            style={{ width: "100%", height: "100%" }}
            animate={isRevealed ? { y: [0, -6, 0] } : undefined}
            transition={{
              duration: 5.8 + index * 0.4,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          >
            <Image
              src={`${figmaAsset}/${step.artifact}`}
              width={1024}
              height={1024}
              alt=""
            />
          </motion.div>
        </div>
      )}
    </li>
  );
}

function Timeline() {
  const journeyRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const itemRefs = useRef<Array<HTMLLIElement | null>>([]);
  const checkpointLengthsRef = useRef<number[]>([0, 0, 0, 0, 0]);
  const totalLengthRef = useRef(0);

  const [geometry, setGeometry] = useState<TimelineGeometry>(
    DEFAULT_TIMELINE_GEOMETRY,
  );
  const [trailTotal, setTrailTotal] = useState(1900);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [maxRevealedIndex, setMaxRevealedIndex] = useState(-1);

  const { scrollYProgress } = useScroll({
    target: journeyRef,
    offset: ["start 75%", "end 35%"],
  });

  const particleX = useMotionValue(
    DEFAULT_TIMELINE_GEOMETRY.checkpoints[0]?.x ?? 506,
  );
  const particleY = useMotionValue(
    DEFAULT_TIMELINE_GEOMETRY.checkpoints[0]?.y ?? 150,
  );
  const trailOffset = useMotionValue(1900);

  // Measure DOM row centers and build exact SVG curve geometry across desktop, tablet, and mobile.
  useEffect(() => {
    const journeyEl = journeyRef.current;
    if (!journeyEl) return;

    const measure = () => {
      const rect = journeyEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const compact = window.innerWidth <= 960;
      const centersY = milestones.map((_, idx) => {
        const itemEl = itemRefs.current[idx];
        if (!itemEl) return 150 + idx * 320;
        return itemEl.offsetTop + itemEl.offsetHeight / 2;
      });

      const next = createTimelineGeometry(
        rect.width,
        rect.height,
        centersY,
        compact,
      );
      setGeometry((prev) =>
        prev.pathD === next.pathD &&
        prev.width === next.width &&
        prev.height === next.height
          ? prev
          : next,
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(journeyEl);
    for (const itemEl of itemRefs.current) {
      if (itemEl) observer.observe(itemEl);
    }
    window.addEventListener("resize", measure);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // Recalculate SVG path arc lengths and sync particle/checkpoints whenever geometry updates.
  useEffect(() => {
    const pathEl = pathRef.current;
    if (!pathEl) return;

    const totalLen = pathEl.getTotalLength();
    if (totalLen <= 0) return;

    totalLengthRef.current = totalLen;
    setTrailTotal(totalLen);

    checkpointLengthsRef.current = geometry.checkpoints.map((pt) =>
      findCheckpointLength(pathEl, totalLen, pt),
    );

    const progress = Math.min(1, Math.max(0, scrollYProgress.get()));
    const curLen = progress * totalLen;
    const pt = pathEl.getPointAtLength(curLen);
    particleX.set(pt.x);
    particleY.set(pt.y);
    trailOffset.set(Math.max(0, totalLen - curLen));

    let reached = -1;
    checkpointLengthsRef.current.forEach((len, idx) => {
      if (curLen >= len - 60) reached = idx;
    });
    setActiveIndex(reached);
    if (reached >= 0) {
      setMaxRevealedIndex((prev) => Math.max(prev, reached));
    }
  }, [geometry, particleX, particleY, scrollYProgress, trailOffset]);

  // Synchronize particle coordinates & illuminated trail 1:1 with scroll progress in both directions.
  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    const pathEl = pathRef.current;
    const totalLen = totalLengthRef.current;
    if (!pathEl || totalLen <= 0) return;

    const progress = Math.min(1, Math.max(0, latest));
    const curLen = progress * totalLen;
    const pt = pathEl.getPointAtLength(curLen);

    particleX.set(pt.x);
    particleY.set(pt.y);
    trailOffset.set(Math.max(0, totalLen - curLen));

    let reached = -1;
    checkpointLengthsRef.current.forEach((len, idx) => {
      if (curLen >= len - 60) reached = idx;
    });
    setActiveIndex(reached);
    if (reached >= 0) {
      setMaxRevealedIndex((prev) => Math.max(prev, reached));
    }
  });

  return (
    <section
      id="timeline"
      className="timeline-section"
      aria-labelledby="timeline-title"
    >
      <Heading
        id="timeline-title"
        eyebrow="03 / The journey begins"
        first="The Enchanted"
        accent="Timeline"
      >
        Every great journey has a beginning. Follow the path to innovation.
      </Heading>
      <p className="timeline-submeta" style={{ textAlign: "center" }}>
        Scroll to guide the spark along the path
      </p>

      <div className="timeline-journey" ref={journeyRef}>
        <svg
          className="timeline-svg"
          viewBox={`0 0 ${geometry.width} ${geometry.height}`}
          width={geometry.width}
          height={geometry.height}
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <radialGradient
              id="timeline-particle-glow"
              cx="50%"
              cy="50%"
              r="50%"
            >
              <stop offset="0%" stopColor="#FFF0CA" stopOpacity="0.95" />
              <stop offset="32%" stopColor="#D7B77D" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#C2A16E" stopOpacity="0" />
            </radialGradient>
          </defs>

          <path
            d={geometry.pathD}
            stroke="#A397B9"
            strokeOpacity="0.28"
            strokeWidth="1.25"
            strokeLinecap="round"
          />

          <motion.path
            ref={pathRef}
            d={geometry.pathD}
            stroke="#E6C382"
            strokeOpacity="0.96"
            strokeWidth="1.95"
            strokeLinecap="round"
            strokeDasharray={trailTotal}
            style={{ strokeDashoffset: trailOffset }}
          />

          {geometry.checkpoints.map((pt, index) => {
            const isReached = index <= activeIndex;
            const isRevealed = index <= maxRevealedIndex;
            const isCurrent = index === activeIndex;
            return (
              <g key={milestones[index]?.label ?? index}>
                {isCurrent ? (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={18}
                    fill="none"
                    stroke="#E6C382"
                    strokeOpacity={0.35}
                    strokeWidth={1.15}
                  />
                ) : null}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isCurrent ? 14 : isReached ? 10.5 : 8}
                  fill="#090616"
                  stroke={isReached || isRevealed ? "#E6C382" : "#8F7FA7"}
                  strokeOpacity={isCurrent ? 0.98 : isReached ? 0.78 : 0.4}
                  strokeWidth={isCurrent ? 1.65 : 1}
                />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isCurrent ? 4.8 : isReached ? 3.5 : 2.8}
                  fill={isReached || isRevealed ? "#F6DC9F" : "#A397B9"}
                  fillOpacity={isReached || isRevealed ? 1 : 0.55}
                />
              </g>
            );
          })}

          <motion.circle
            cx={particleX}
            cy={particleY}
            r={22}
            fill="url(#timeline-particle-glow)"
          />
          <motion.circle
            cx={particleX}
            cy={particleY}
            r={7.5}
            fill="#E2C38E"
            fillOpacity="0.45"
          />
          <motion.circle
            cx={particleX}
            cy={particleY}
            r={4.2}
            fill="#FFF2D1"
            stroke="#C2A16E"
            strokeWidth="1.2"
          />
        </svg>

        <ol className="timeline-list">
          {milestones.map((step, index) => (
            <TimelineMilestone
              key={step.label}
              step={step}
              index={index}
              isRevealed={index <= maxRevealedIndex}
              isActive={index === activeIndex}
              itemRef={(node) => {
                itemRefs.current[index] = node;
              }}
            />
          ))}
        </ol>
      </div>

      <div className="chapter-horizon">
        <span>03 / The Enchanted Timeline</span>
        <span>InnoFusion 4.0</span>
      </div>
    </section>
  );
}

function Rewards({ lowEnd }: { lowEnd: boolean }) {
  const [revealed, setRevealed] = useState<string | null>(null);
  const { fastDuration } = useAdaptedDurations(lowEnd);

  return (
    <section id="prizes" className="rewards" aria-labelledby="prizes-title">
      <Heading
        id="prizes-title"
        eyebrow="04 / The grand rewards"
        first="The Chamber"
        accent="of Rewards"
      >
        Three treasures. Three extraordinary achievements. One unforgettable
        journey.
      </Heading>
      <p className="rewards-curious">
        Some treasures only reveal themselves to the curious.
      </p>

      <div className="reward-grid">
        {rewards.map((reward, index) => {
          const open = revealed === reward.title;
          const detailsId = `reward-${index}`;

          return (
            <div
              key={reward.title}
              className="reward-slot"
              style={{ "--reward-accent": reward.accent } as CSSProperties}
            >
              <motion.button
                type="button"
                className="reward-card"
                aria-label={`${open ? "Hide" : "Reveal"} ${reward.title.toLowerCase()} prize`}
                aria-expanded={open}
                aria-controls={detailsId}
                whileHover={{ y: -6 }}
                whileTap={{ scale: 0.985 }}
                transition={{
                  duration: fastDuration,
                  ease: motionTokens.easing.sharp,
                }}
                onClick={() => setRevealed(open ? null : reward.title)}
              >
                <motion.span
                  className="reward-chest-stage"
                  animate={{ y: [0, -6, 0] }}
                  transition={{
                    duration: 5.2 + index * 0.6,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                >
                  <AnimatePresence mode="wait">
                    {open && (
                      <motion.span
                        key="aura"
                        className="reward-chest-aura"
                        initial={{ opacity: 0, scale: 0.85 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.85 }}
                        transition={{ duration: fastDuration }}
                      >
                        <Image
                          src={`${figmaAsset}/${reward.auraImage}`}
                          width={330}
                          height={220}
                          unoptimized
                          alt=""
                        />
                      </motion.span>
                    )}
                  </AnimatePresence>
                  <AnimatePresence initial={false}>
                    <motion.span
                      key={open ? "open" : "closed"}
                      className="reward-chest-img"
                      initial={{ opacity: 0, scale: open ? 0.94 : 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.03 }}
                      transition={{
                        duration: Math.max(0.22, fastDuration),
                        ease: motionTokens.easing.smooth,
                      }}
                    >
                      <Image
                        src={`${figmaAsset}/${open ? reward.openImage : reward.closedImage}`}
                        width={1024}
                        height={1024}
                        alt=""
                      />
                    </motion.span>
                  </AnimatePresence>
                  <span className="reward-chest-mist" aria-hidden="true" />
                </motion.span>

                <span className="reward-place">{reward.title}</span>
                <span className="reward-divider" aria-hidden="true" />

                <AnimatePresence mode="wait">
                  {open ? (
                    <motion.span
                      key="prize"
                      id={detailsId}
                      className="reward-prize-wrap"
                      initial={{ opacity: 0, y: motionTokens.distance.sm }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -motionTokens.distance.sm }}
                      transition={{
                        duration: fastDuration,
                        ease: motionTokens.easing.smooth,
                      }}
                    >
                      <span className="reward-amount">{reward.amount}</span>
                      <span className="reward-note">
                        {reward.note}
                        <br />
                        {reward.subnote}
                      </span>
                    </motion.span>
                  ) : (
                    <motion.span
                      key="tap"
                      id={detailsId}
                      className="reward-tap-cue"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: fastDuration }}
                    >
                      Tap to reveal
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            </div>
          );
        })}
      </div>

      <p className="rewards-footer-note">
        Three achievements. A place in the InnoFusion story.
      </p>

      <div className="chapter-horizon">
        <span>04 / The Chamber of Rewards</span>
        <span className="chapter-horizon-accent">The journey continues →</span>
      </div>
    </section>
  );
}

function rangeProgress(value: number, start: number, end: number): number {
  if (end <= start) return value >= end ? 1 : 0;
  return Math.min(1, Math.max(0, (value - start) / (end - start)));
}

function Grounds({ lowEnd }: { lowEnd: boolean }) {
  const groundsRef = useRef<HTMLElement>(null);
  const [destInteractive, setDestInteractive] = useState(false);
  const { scrollYProgress } = useScroll({
    target: groundsRef,
    offset: ["start start", "end end"],
  });

  const apertureWidth = useMotionValue("0%");
  const seamOpacity = useMotionValue(1);
  const cylShadowOpacity = useMotionValue(0);
  const mapOverlayOpacity = useMotionValue(0);
  const promptOpacity = useMotionValue(1);
  const awaitOpacity = useMotionValue(0);
  const destOpacity = useMotionValue(0);
  const destY = useMotionValue(22);
  const chamberFade = useMotionValue(1);

  const syncGroundsProgress = (raw: number) => {
    const p = Math.min(1, Math.max(0, raw));
    const openFrac = rangeProgress(p, 0.06, 0.52);
    apertureWidth.set(`${(openFrac * 100).toFixed(2)}%`);
    seamOpacity.set(1 - rangeProgress(p, 0.03, 0.11));
    cylShadowOpacity.set(rangeProgress(p, 0.06, 0.18));
    promptOpacity.set(1 - rangeProgress(p, 0.03, 0.13));

    const awaitIn = rangeProgress(p, 0.14, 0.24);
    const awaitOut = 1 - rangeProgress(p, 0.42, 0.52);
    awaitOpacity.set(Math.min(awaitIn, awaitOut));

    mapOverlayOpacity.set(rangeProgress(p, 0.48, 0.6));
    const destIn = rangeProgress(p, 0.52, 0.64);
    destOpacity.set(destIn);
    destY.set((1 - destIn) * 22);
    chamberFade.set(1 - rangeProgress(p, 0.85, 0.98));

    const active = p >= 0.52 && p <= 0.88;
    setDestInteractive((prev) => (prev === active ? prev : active));
  };

  useEffect(() => {
    const p = Math.min(1, Math.max(0, scrollYProgress.get()));
    apertureWidth.set(`${(rangeProgress(p, 0.06, 0.52) * 100).toFixed(2)}%`);
    seamOpacity.set(1 - rangeProgress(p, 0.03, 0.11));
    cylShadowOpacity.set(rangeProgress(p, 0.06, 0.18));
    promptOpacity.set(1 - rangeProgress(p, 0.03, 0.13));
    awaitOpacity.set(
      Math.min(rangeProgress(p, 0.14, 0.24), 1 - rangeProgress(p, 0.42, 0.52)),
    );
    mapOverlayOpacity.set(rangeProgress(p, 0.48, 0.6));
    const destIn = rangeProgress(p, 0.52, 0.64);
    destOpacity.set(destIn);
    destY.set((1 - destIn) * 22);
    chamberFade.set(1 - rangeProgress(p, 0.85, 0.98));
  }, [
    apertureWidth,
    awaitOpacity,
    chamberFade,
    cylShadowOpacity,
    destOpacity,
    destY,
    mapOverlayOpacity,
    promptOpacity,
    scrollYProgress,
    seamOpacity,
  ]);

  useMotionValueEvent(scrollYProgress, "change", syncGroundsProgress);

  const { fastDuration } = useAdaptedDurations(lowEnd);

  return (
    <section
      ref={groundsRef}
      id="grounds"
      className="grounds-section"
      aria-labelledby="grounds-title"
    >
      <div className="grounds-stage">
        <motion.div
          className="grounds-heading"
          style={{ opacity: chamberFade }}
        >
          <Heading
            id="grounds-title"
            eyebrow="05 / Find your way"
            first="The Enchanted"
            accent="Grounds of UEM"
          >
            Every great adventure has a destination. Discover where your magical
            journey begins.
          </Heading>
        </motion.div>

        <motion.div
          className="grounds-scroll-rig"
          style={{ opacity: chamberFade }}
        >
          <motion.div
            className="grounds-seam"
            style={{ opacity: seamOpacity }}
            aria-hidden="true"
          />
          <div
            className="grounds-roller grounds-roller--left"
            aria-hidden="true"
          >
            <Image
              src={`${figmaAsset}/grounds-roller.png`}
              width={768}
              height={1376}
              alt=""
            />
          </div>
          <motion.div
            className="grounds-aperture"
            style={{ width: apertureWidth }}
          >
            <div className="grounds-map-inner">
              <Image
                className="grounds-parchment"
                src={`${figmaAsset}/grounds-parchment.png`}
                width={1376}
                height={768}
                alt="Illustrated parchment map of the UEM Kolkata campus"
              />
              <motion.div
                className="grounds-map-overlay"
                style={{ opacity: mapOverlayOpacity }}
              >
                <Image
                  className="grounds-trail"
                  src={`${figmaAsset}/grounds-trail.svg`}
                  width={394}
                  height={147}
                  unoptimized
                  alt=""
                  aria-hidden="true"
                />
                <motion.span
                  className="grounds-marker"
                  aria-hidden="true"
                  animate={{ scale: [1, 1.1, 1] }}
                  transition={{
                    duration: 2.6,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                >
                  <Image
                    src={`${figmaAsset}/grounds-marker.svg`}
                    width={50}
                    height={56}
                    unoptimized
                    alt=""
                  />
                </motion.span>
                <span className="grounds-map-label">UEM Kolkata</span>
                <span className="grounds-map-sub">
                  Illustrative map · Not to scale
                </span>
              </motion.div>
            </div>
            <motion.div
              className="grounds-cyl-shadow grounds-cyl-shadow--left"
              style={{ opacity: cylShadowOpacity }}
              aria-hidden="true"
            />
            <motion.div
              className="grounds-cyl-shadow grounds-cyl-shadow--right"
              style={{ opacity: cylShadowOpacity }}
              aria-hidden="true"
            />
          </motion.div>
          <div
            className="grounds-roller grounds-roller--right"
            aria-hidden="true"
          >
            <Image
              src={`${figmaAsset}/grounds-roller.png`}
              width={768}
              height={1376}
              alt=""
            />
          </div>
        </motion.div>

        <motion.div
          className="grounds-reveal-slot"
          style={{ opacity: chamberFade }}
        >
          <motion.div
            className="grounds-unfurl-prompt"
            style={{ opacity: promptOpacity }}
          >
            <p className="eyebrow">Scroll to unfurl the map</p>
            <p>Some places are worth discovering slowly.</p>
          </motion.div>

          <motion.div
            className="grounds-await-prompt"
            style={{ opacity: awaitOpacity }}
          >
            <p className="eyebrow">A little further. The grounds await.</p>
          </motion.div>

          <motion.div
            className="destination-card"
            style={{
              opacity: destOpacity,
              y: destY,
              pointerEvents: destInteractive ? "auto" : "none",
            }}
          >
            <div>
              <p className="eyebrow">The destination</p>
              <h3>University of Engineering and Management (UEM)</h3>
              <p className="destination-address">
                New Town, Kolkata, West Bengal, India.
              </p>
            </div>
            <motion.a
              className="button button--quiet"
              href="https://www.google.com/maps/search/?api=1&query=University+of+Engineering+and+Management+Kolkata+Plot+III-B%2F5+Action+Area+III+New+Town"
              target="_blank"
              rel="noreferrer"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              transition={{
                duration: fastDuration,
                ease: motionTokens.easing.sharp,
              }}
            >
              Open in Google Maps <Arrow direction="out" />
            </motion.a>
          </motion.div>
        </motion.div>

        <div className="chapter-horizon">
          <span>05 / The Enchanted Grounds of UEM</span>
          <span className="chapter-horizon-accent">The magic continues...</span>
        </div>
      </div>
    </section>
  );
}

function KnowledgeChamber({ lowEnd }: { lowEnd: boolean }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const { fastDuration } = useAdaptedDurations(lowEnd);

  return (
    <section id="faq" className="knowledge-section" aria-labelledby="faq-title">
      <Heading
        id="faq-title"
        eyebrow="06 / The Wizard's Knowledge"
        first="The Scrolls of"
        accent="Knowledge"
      >
        Every great adventure begins with a question. Discover everything you
        need to know before your magical journey begins.
      </Heading>

      <div className="knowledge-grid">
        <div className="spellbook-stage">
          <Image
            className="spellbook-glow"
            src={`${figmaAsset}/spellbook-glow.svg`}
            width={570}
            height={560}
            unoptimized
            alt=""
            aria-hidden="true"
          />
          <motion.div
            className="spellbook-art"
            animate={{ y: [0, -7, 0] }}
            transition={{
              duration: 6.5,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          >
            <Image
              src={`${figmaAsset}/spellbook.png`}
              width={1024}
              height={1024}
              alt="Ancient spellbook and golden quill"
            />
          </motion.div>
          <p className="eyebrow">The Ancient Archives</p>
          <p className="spellbook-caption">
            Seek knowledge, and the answers shall reveal themselves.
          </p>
        </div>

        <div className="faq-list">
          {faqs.map((item, index) => {
            const isOpen = openIndex === index;
            const panelId = `faq-answer-${index}`;

            return (
              <button
                key={item.question}
                type="button"
                className="faq-item"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenIndex(isOpen ? null : index)}
              >
                <div className="faq-question-row">
                  <Image
                    className="faq-icon"
                    src={`${figmaAsset}/faq-question.svg`}
                    width={18}
                    height={18}
                    unoptimized
                    alt=""
                    aria-hidden="true"
                  />
                  <span className="faq-question-text">{item.question}</span>
                  <Image
                    className="faq-chevron"
                    src={`${figmaAsset}/faq-chevron.svg`}
                    width={16}
                    height={16}
                    unoptimized
                    alt=""
                    aria-hidden="true"
                  />
                </div>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      id={panelId}
                      className="faq-answer"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{
                        duration: fastDuration,
                        ease: motionTokens.easing.smooth,
                      }}
                    >
                      <p>{item.answer}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function SponsorsAndRegistration({ lowEnd }: { lowEnd: boolean }) {
  const { fastDuration } = useAdaptedDurations(lowEnd);

  return (
    <section
      id="sponsors"
      className="sponsors-band"
      aria-label="Sponsors and Registration"
    >
      <div className="sponsors-grid">
        <div className="sponsors-panel">
          <p className="eyebrow">Allied Guilds</p>
          <h2>Sponsors</h2>
          <p>
            Sponsor announcements are coming soon. Organisations supporting
            student innovation in software and hardware are welcome to connect
            with the organising council.
          </p>
          <a className="sponsors-partner-link" href="#team">
            Partner inquiries <Arrow />
          </a>
        </div>

        <div id="registration" className="registration-card">
          <p className="eyebrow">InnoFusion 4.0 · UEM Kolkata</p>
          <h2>Registration</h2>
          <p>
            Registration dates are yet to be announced. Assemble your squad of
            up to four builders and choose your discipline ahead of the portal
            opening.
          </p>
          <div className="registration-highlights">
            <span className="registration-pill">30 Hours Non-Stop</span>
            <span className="registration-pill">Software + Hardware</span>
            <span className="registration-pill">
              1–4 Builders · UEM Kolkata
            </span>
          </div>
          <div className="registration-actions">
            <motion.a
              className="button button--gold"
              href="#tracks"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              transition={{
                duration: fastDuration,
                ease: motionTokens.easing.sharp,
              }}
            >
              Explore the tracks <Arrow />
            </motion.a>
            <motion.a
              className="button button--quiet"
              href="#faq"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              transition={{
                duration: fastDuration,
                ease: motionTokens.easing.sharp,
              }}
            >
              Read FAQ
            </motion.a>
          </div>
        </div>
      </div>
    </section>
  );
}

function GreatHallArchives() {
  return (
    <footer id="team" className="archives-footer">
      <Image
        className="archives-nocturne"
        src={`${figmaAsset}/footer-nocturne.png`}
        width={1584}
        height={672}
        alt=""
        aria-hidden="true"
      />
      <div className="archives-inner">
        <div className="archives-top-rule" />
        <div className="archives-ornament" aria-hidden="true">
          <span className="archives-ornament-wing" />
          <span className="archives-ornament-diamond" />
          <span className="archives-ornament-wing" />
        </div>

        <div className="archives-header">
          <div>
            <p className="archives-brand">INNOFUSION 4.0</p>
            <p className="archives-subtitle">The Great Hall Archives</p>
          </div>
          <motion.span
            className="archives-quill"
            aria-hidden="true"
            animate={{ rotate: [1.5, -1.5, 1.5], y: [0, -6, 0] }}
            transition={{
              duration: 12,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          >
            <Image
              src={`${figmaAsset}/footer-quill.png`}
              width={1376}
              height={768}
              alt=""
            />
          </motion.span>
        </div>

        <div className="archives-columns">
          <div className="archives-col">
            <h3>ORGANIZED BY</h3>
            <div className="archives-logos">
              <Image
                src={`${figmaAsset}/logo-uem.png`}
                width={1280}
                height={926}
                alt="UEM Kolkata"
              />
              <Image
                src={`${figmaAsset}/logo-iem.png`}
                width={600}
                height={457}
                alt="IEM Kolkata"
              />
            </div>
            <div className="archives-col-copy">
              <p>University of Engineering and Management, Kolkata.</p>
              <p>Institute of Engineering &amp; Management, Kolkata.</p>
              <p>A celebration of innovation, creativity and technology.</p>
            </div>
          </div>

          <div className="archives-col">
            <h3>THE KEEPERS OF KNOWLEDGE</h3>
            <div className="archives-keeper-list">
              {keepers.map((keeper) => (
                <a
                  key={keeper.phone}
                  className="archives-keeper"
                  href={keeper.href}
                >
                  <span className="archives-keeper-name">{keeper.name}</span>
                  <span className="archives-keeper-phone">{keeper.phone}</span>
                </a>
              ))}
            </div>
          </div>

          <div className="archives-col">
            <h3>FIND US IN THE MAGICAL WORLD</h3>
            <div className="archives-link-list">
              {socialLinks.map((social) => (
                <a
                  key={social.label}
                  className="archives-social"
                  href={social.href}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Image
                    src={`${figmaAsset}/${social.icon}`}
                    width={22}
                    height={22}
                    unoptimized
                    alt=""
                    aria-hidden="true"
                  />
                  <span>{social.label}</span>
                </a>
              ))}
            </div>
          </div>

          <div className="archives-col">
            <h3>PREVIOUS CHAPTERS</h3>
            <div className="archives-link-list">
              {previousChapters.map((chapter) => (
                <a
                  key={chapter.label}
                  className="archives-chapter"
                  href={chapter.href}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>{chapter.label}</span>
                  <Image
                    src={`${figmaAsset}/arrow-gold.svg`}
                    width={18}
                    height={18}
                    unoptimized
                    alt=""
                    aria-hidden="true"
                  />
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="archives-bottom">
          <p>© 2026 InnoFusion 4.0. All Rights Reserved.</p>
          <p className="archives-magic">The magic never ends.</p>
          <a className="back-to-top" href="#home">
            Back to top ↑
          </a>
        </div>
      </div>
    </footer>
  );
}

export function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState("home");
  const [showNavRegister, setShowNavRegister] = useState(false);
  const lowEnd = useLowEndDevice();
  const chronicleProgress = useMotionValue(0);

  useEffect(() => {
    const syncChronicleAndNav = () => {
      const vh = window.innerHeight;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
      chronicleProgress.set(
        Math.min(1, Math.max(0, window.scrollY / maxScroll)),
      );

      const container = root.current;
      if (!container) return;
      const sections = [...container.querySelectorAll<HTMLElement>("[id]")];
      const homeEl = sections.find((item) => item.id === "home");
      if (homeEl) {
        const scrollable = Math.max(1, homeEl.offsetHeight - vh);
        const heroProgress = Math.min(
          1,
          Math.max(0, -homeEl.getBoundingClientRect().top / scrollable),
        );
        setShowNavRegister((prev) => {
          const next = heroProgress >= 0.13;
          return prev === next ? prev : next;
        });
      }
      const navSectionPairs: Array<[string, string]> = [
        ...navigation.map(([id]): [string, string] => [id, id]),
        ["grounds", "prizes"],
        ["faq", "prizes"],
      ];
      const threshold = vh * 0.45;
      let nextActive = "home";
      if (window.scrollY + vh >= document.documentElement.scrollHeight - 60) {
        nextActive = "team";
      } else {
        for (const [sectionId, navId] of navSectionPairs) {
          const el = sections.find((item) => item.id === sectionId);
          if (!el) continue;
          const rect = el.getBoundingClientRect();
          const triggerTop =
            sectionId === "about" ? Math.max(0, rect.top) : rect.top;
          if (sectionId === "about") {
            if (rect.top <= 16) nextActive = navId;
          } else if (triggerTop <= threshold) {
            nextActive = navId;
          }
        }
      }
      setActive((prev) => (prev === nextActive ? prev : nextActive));
    };

    syncChronicleAndNav();
    window.addEventListener("scroll", syncChronicleAndNav, { passive: true });
    window.addEventListener("resize", syncChronicleAndNav);
    return () => {
      window.removeEventListener("scroll", syncChronicleAndNav);
      window.removeEventListener("resize", syncChronicleAndNav);
    };
  }, [chronicleProgress]);

  useEffect(() => {
    if (!root.current) return;
    return initLandingAnime(root.current, lowEnd);
  }, [lowEnd]);

  useGSAP(
    () => {
      gsap.registerPlugin(ScrollTrigger);
      ScrollTrigger.config({ ignoreMobileResize: true });
      const mm = gsap.matchMedia();
      mm.add("(pointer: fine)", () => {
        const lenis = new Lenis({
          lerp: 0.052,
          smoothWheel: true,
          wheelMultiplier: 0.56,
          syncTouch: false,
          anchors: true,
        });
        const tick = (seconds: number) => lenis.raf(seconds * 1000);
        lenis.on("scroll", ScrollTrigger.update);
        gsap.ticker.add(tick);
        return () => {
          gsap.ticker.remove(tick);
          lenis.destroy();
        };
      });
      ScrollTrigger.refresh();
      return () => {
        mm.revert();
      };
    },
    { scope: root },
  );

  return (
    <MotionConfig reducedMotion="never">
      <div ref={root} className="landing">
        <motion.div
          className="chronicle-progress"
          aria-hidden="true"
          style={{ scaleX: chronicleProgress }}
        />
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <Arrival />
        <Header
          active={active}
          lowEnd={lowEnd}
          showRegister={showNavRegister}
        />
        <main id="main-content">
          <Hero lowEnd={lowEnd} />
          <GreatHall lowEnd={lowEnd} />
          <Tracks lowEnd={lowEnd} />
          <Timeline />
          <Rewards lowEnd={lowEnd} />
          <Grounds lowEnd={lowEnd} />
          <KnowledgeChamber lowEnd={lowEnd} />
          <SponsorsAndRegistration lowEnd={lowEnd} />
        </main>
        <GreatHallArchives />
      </div>
    </MotionConfig>
  );
}
