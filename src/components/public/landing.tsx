"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import {
  AnimatePresence,
  motion,
  MotionConfig,
  useReducedMotion,
} from "motion/react";
import Image from "next/image";
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { Arrival } from "./arrival";
import { milestones, navigation, rewards, tracks } from "./landing-content";
import { useScrollVideo } from "./use-scroll-video";

const media = "/innofusion";
const registrationLink = "#registration";
const ease = [0.22, 1, 0.36, 1] as const;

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
        src={`${media}/mark.webp`}
        width={31}
        height={38}
        alt=""
        priority
      />
      <span>
        INNOFUSION <b>4.0</b>
      </span>
    </a>
  );
}

function Header({ active }: { active: string }) {
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);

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
    <header className="site-header">
      <div className="header-inner">
        <Wordmark />
        <nav className="desktop-nav" aria-label="Main navigation">
          {navigation.map(([id, label]) => (
            <a
              aria-current={active === id ? "location" : undefined}
              href={`#${id}`}
              key={id}
            >
              {label}
            </a>
          ))}
        </nav>
        <a className="button button--gold header-register" href="#registration">
          Register now <Arrow direction="out" />
        </a>
        <button
          type="button"
          className="menu-toggle"
          ref={toggle}
          aria-expanded={expanded}
          aria-controls={expanded ? "mobile-nav" : undefined}
          onClick={() => setExpanded(!expanded)}
        >
          <span>{expanded ? "Close" : "Menu"}</span>
          <span aria-hidden="true">{expanded ? "×" : "☰"}</span>
        </button>
      </div>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.nav
            className="mobile-nav"
            id="mobile-nav"
            aria-label="Mobile navigation"
            ref={navRef}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease }}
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
    </header>
  );
}

function Scene({
  id,
  name,
  children,
  heading,
}: {
  id: string;
  name: "hero" | "hall" | "timeline" | "grounds";
  heading?: ReactNode;
  children: ReactNode;
}) {
  const artwork = (
    <div className="scene-media" aria-hidden="true">
      <div
        className="scene-video film-frame"
        style={
          {
            "--poster": `url(${media}/${name === "hall" ? "hall-written" : name}.webp)`,
          } as CSSProperties
        }
      >
        <canvas width={1440} height={900} />
      </div>
    </div>
  );
  return (
    <section
      className={`scene scene--${name}`}
      id={id}
      aria-labelledby={`${id}-title`}
    >
      <div className="scene-frame">
        {heading}
        {name === "timeline" ? (
          <div className="timeline-stage">
            {artwork}
            {children}
          </div>
        ) : (
          <>
            {artwork}
            <div className="scene-content">{children}</div>
          </>
        )}
      </div>
    </section>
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

function Hero() {
  return (
    <Scene id="home" name="hero">
      <div className="castle-embers" aria-hidden="true" />
      <div className="hero-title">
        <p className="eyebrow eyebrow--lined">UEM Kolkata presents</p>
        <h1 id="home-title">
          <Image
            src={`${media}/wordmark.webp`}
            alt="InnoFusion 4.0"
            width={701}
            height={177}
            priority
          />
        </h1>
      </div>
      <div className="hero-copy">
        <p className="eyebrow">30 hours · Software + Hardware</p>
        <p>
          A hackathon where brilliant minds come together to turn ambitious
          ideas into meaningful innovations.
        </p>
        <div className="hero-actions">
          <a className="button button--gold" href="#registration">
            Register now <Arrow direction="out" />
          </a>
          <a className="button button--quiet" href="#about">
            Explore the experience <Arrow />
          </a>
        </div>
      </div>
      <div className="hero-footer">
        <div>
          <span>Dates to be announced</span>
          <span>Kolkata, India</span>
        </div>
        <a href="#about">
          Scroll to discover <Arrow direction="down" />
        </a>
      </div>
    </Scene>
  );
}

function GreatHall() {
  return (
    <Scene id="about" name="hall">
      <div className="hall-lights" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="hall-copy">
        <Heading
          id="about-title"
          eyebrow="01 / Beyond the ordinary"
          first="The Story of"
          accent="The Great Hall"
        />
        <p>
          InnoFusion is a <strong>30-hour hackathon</strong> hosted by the
          University of Engineering and Management (UEM), Kolkata. Students from
          across the country come together to devise solutions for real-world
          problems, gain hands-on experience with new technologies, and build
          projects with societal impact.
        </p>
        <p>
          Established in 2014 in New Town, Kolkata, UEM offers students industry
          exposure and fosters a culture of innovation, discipline, and
          excellence.
        </p>
        <a className="button button--quiet" href="#tracks">
          Continue the journey <Arrow />
        </a>
      </div>
    </Scene>
  );
}

function TrackDialog({
  selected,
  close,
}: {
  selected: number | null;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const reduced = useReducedMotion();
  const track = selected === null ? null : tracks[selected];

  useEffect(() => {
    const element = dialog.current;
    if (selected === null || !element) return;
    element.showModal();
    return () => element.close();
  }, [selected]);

  if (!track || selected === null) return null;
  return (
    <dialog
      className="track-dialog"
      ref={dialog}
      aria-labelledby="track-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      data-lenis-prevent
    >
      <motion.div
        initial={{ opacity: 0, y: reduced ? 0 : 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease }}
        className="track-dialog-content"
      >
        <button
          type="button"
          className="dialog-close"
          onClick={close}
          aria-label="Close track details"
        >
          <span aria-hidden="true">×</span>
        </button>
        <p className="eyebrow">Track {String(selected + 1).padStart(2, "0")}</p>
        <h3 id="track-dialog-title">{track.title}</h3>
        <p>{track.description}</p>
        <ul>
          {track.themes.map((theme) => (
            <li key={theme}>{theme}</li>
          ))}
        </ul>
      </motion.div>
    </dialog>
  );
}

function Tracks() {
  const [selected, setSelected] = useState<number | null>(null);
  const openButton = useRef<HTMLButtonElement | null>(null);
  const close = () => {
    setSelected(null);
    requestAnimationFrame(() => openButton.current?.focus());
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
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.985 }}
                aria-haspopup="dialog"
                onClick={(event) => {
                  openButton.current = event.currentTarget;
                  setSelected(index);
                }}
              >
                <span
                  className="discipline-art"
                  aria-hidden="true"
                  style={{
                    backgroundImage: `url(${media}/discipline-${index + 1}.webp)`,
                  }}
                >
                  <canvas width={400} height={310} />
                </span>
                <span className="eyebrow">
                  Track {String(index + 1).padStart(2, "0")}
                </span>
                <span className="track-name">{track.title}</span>
                <span className="track-description">{track.description}</span>
                <span className="track-link">
                  Explore discipline <Arrow direction="out" />
                </span>
              </motion.button>
            </div>
          ))}
        </div>
      </section>
      <TrackDialog selected={selected} close={close} />
    </>
  );
}

function Timeline() {
  return (
    <Scene
      id="timeline"
      name="timeline"
      heading={
        <div className="timeline-heading">
          <Heading
            id="timeline-title"
            eyebrow="03 / The journey begins"
            first="The Enchanted"
            accent="Timeline"
          >
            Every great journey has a beginning. Official dates and times will
            be announced.
          </Heading>
        </div>
      }
    >
      <ol className="milestones">
        {milestones.map((step, index) => (
          <li key={step.title} className="milestone">
            <span className="milestone-number" aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
            <h3>{step.title}</h3>
            <p>{step.description}</p>
          </li>
        ))}
      </ol>
    </Scene>
  );
}

function Rewards() {
  const [revealed, setRevealed] = useState<string | null>(null);
  const reducedMotion = useReducedMotion();
  const transition = (duration: number, delay = 0) =>
    reducedMotion ? { duration: 0 } : { duration, delay, ease };

  return (
    <section
      id="prizes"
      className="rewards content-section"
      aria-labelledby="prizes-title"
    >
      <Heading
        id="prizes-title"
        eyebrow="04 / The grand rewards"
        first="The Chamber"
        accent="of Rewards"
      />
      <div className="reward-grid">
        {rewards.map(({ title }, index) => {
          const open = revealed === title;
          const detailsId = `reward-${index}`;

          return (
            <div className="reward" key={title}>
              <motion.button
                type="button"
                className="reward-button"
                aria-label={`${open ? "Close" : "Open"} ${title.toLowerCase()} letter`}
                aria-expanded={open}
                aria-controls={detailsId}
                aria-describedby={open ? detailsId : undefined}
                whileTap={{ scale: 0.985 }}
                onClick={() => setRevealed(open ? null : title)}
              >
                <span className="reward-envelope">
                  <motion.span
                    className="reward-envelope-body"
                    initial={false}
                    animate={{ y: open ? "32%" : "0%" }}
                    transition={transition(open ? 1.3 : 0.46, open ? 0.96 : 0)}
                  >
                    <span className="reward-envelope-back" />
                    <span className="reward-letter-slot">
                      <motion.span
                        id={detailsId}
                        aria-hidden={!open}
                        className="reward-letter"
                        initial={false}
                        animate={{
                          y: open ? "-94%" : "12%",
                          rotate: open ? -3 : 0,
                        }}
                        transition={{
                          ...transition(open ? 1.3 : 0.46, open ? 0.96 : 0),
                          ease: [0.42, 0, 0.3, 1],
                        }}
                      >
                        <span className="reward-letter-copy">
                          <Image
                            src={`${media}/wordmark.webp`}
                            alt="InnoFusion 4.0"
                            width={690}
                            height={180}
                            className="reward-letter-sender"
                          />
                          <span className="reward-letter-prize">{title}</span>
                          <span>Prize details will be announced</span>
                        </span>
                      </motion.span>
                    </span>
                    <span className="reward-envelope-pocket" />
                    <motion.span
                      className="reward-envelope-flap"
                      aria-hidden="true"
                      initial={false}
                      animate={{ scaleY: open ? -0.92 : 1 }}
                      transition={{
                        ...transition(open ? 0.72 : 0.4, open ? 0.22 : 0.39),
                        ease: [0.42, 0, 0.58, 1],
                      }}
                    >
                      <motion.span
                        className="reward-flap-sender"
                        initial={false}
                        animate={{ opacity: open ? 0 : 1 }}
                        transition={transition(0.12, open ? 0.36 : 0.62)}
                      >
                        <Image
                          src={`${media}/wordmark.webp`}
                          alt=""
                          width={690}
                          height={180}
                          className="reward-envelope-sender"
                        />
                      </motion.span>
                    </motion.span>
                    <motion.span
                      className="reward-seal"
                      aria-hidden="true"
                      initial={false}
                      animate={{
                        opacity: open ? 0 : 1,
                        scale: open ? 0.84 : 1,
                      }}
                      transition={transition(0.32, open ? 0 : 0.33)}
                    >
                      <Image
                        src={`${media}/mark.webp`}
                        alt=""
                        width={23}
                        height={31}
                      />
                    </motion.span>
                  </motion.span>
                </span>
                <span className="reward-title" aria-hidden="true">
                  {title}
                </span>
                <span className="eyebrow" aria-hidden="true">
                  {open ? "Close letter" : "Open letter"}
                </span>
              </motion.button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Grounds() {
  return (
    <Scene id="grounds" name="grounds">
      <Heading
        id="grounds-title"
        eyebrow="05 / Find your way"
        first="The Enchanted"
        accent="Grounds of UEM"
      >
        Discover where your journey begins.
      </Heading>
      <div className="destination">
        <div>
          <p className="eyebrow">The destination</p>
          <h3>University of Engineering and Management</h3>
          <p>New Town, Kolkata, West Bengal, India</p>
        </div>
        <a
          className="button button--quiet"
          href="https://www.google.com/maps/search/?api=1&query=University+of+Engineering+and+Management+New+Town+Kolkata"
        >
          Open in Google Maps <Arrow direction="out" />
        </a>
      </div>
    </Scene>
  );
}

function EventInformation() {
  return (
    <>
      <div className="event-info content-section">
        <section id="sponsors" aria-labelledby="sponsors-title">
          <h2 id="sponsors-title">Sponsors</h2>
          <p>Sponsor announcements are coming soon.</p>
        </section>
        <section id="team" aria-labelledby="team-title">
          <h2 id="team-title">Organizing team</h2>
          <p>
            Hosted by the University of Engineering and Management, Kolkata.
          </p>
        </section>
      </div>
      <section
        id="registration"
        className="registration content-section"
        aria-labelledby="registration-title"
      >
        <p className="eyebrow">InnoFusion 4.0 · UEM Kolkata</p>
        <h2 id="registration-title">Registration</h2>
        <p>Registration dates are yet to be announced.</p>
        <a className="button button--quiet" href="#tracks">
          Explore the tracks <Arrow />
        </a>
      </section>
    </>
  );
}

export function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  useScrollVideo(root, film);
  const [active, setActive] = useState("home");

  useGSAP(
    () => {
      gsap.registerPlugin(ScrollTrigger);
      ScrollTrigger.config({ ignoreMobileResize: true });
      const mm = gsap.matchMedia();
      mm.add(
        "(prefers-reduced-motion: no-preference) and (pointer: fine)",
        () => {
          const lenis = new Lenis({
            lerp: 0.14,
            smoothWheel: true,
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
        },
      );
      const sections = [
        ...(root.current?.querySelectorAll<HTMLElement>("main [id]") ?? []),
      ];
      const triggers = navigation.flatMap(([id]) => {
        const section = sections.find((item) => item.id === id);
        if (!section) return [];
        return ScrollTrigger.create({
          trigger: section,
          start: "top 42%",
          end: "bottom 42%",
          onToggle: ({ isActive }) => {
            if (isActive) setActive(id);
          },
        });
      });
      return () => {
        for (const trigger of triggers) trigger.kill();
        mm.revert();
      };
    },
    { scope: root },
  );

  return (
    <MotionConfig reducedMotion="user">
      <div ref={root} className="landing">
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <video
          ref={film}
          className="master-film"
          tabIndex={-1}
          muted
          playsInline
          preload="auto"
          disableRemotePlayback
        />
        <Arrival film={film} />
        <Header active={active} />
        <main id="main-content">
          <Hero />
          <GreatHall />
          <Tracks />
          <Timeline />
          <Rewards />
          <Grounds />
          <EventInformation />
        </main>
        <footer className="site-footer">
          <Wordmark />
          <p>University of Engineering and Management, Kolkata</p>
          <a href="#home">
            Back to top <span aria-hidden="true">↑</span>
          </a>
        </footer>
      </div>
    </MotionConfig>
  );
}
