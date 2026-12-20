import {
  createScope,
  createTimeline,
  cubicBezier,
  spring,
  stagger,
  utils,
} from "animejs";
import { ARRIVAL_COMPLETE_EVENT, prefersReducedMotion } from "./motionTokens";

const heroIntroStarted = new WeakSet<HTMLElement>();

export function initLandingAnime(
  root: HTMLElement,
  lowEnd: boolean,
): () => void {
  if (prefersReducedMotion()) return () => {};
  const ease = cubicBezier(0.22, 1, 0.36, 1);
  const popSpring = spring({ mass: 1.05, stiffness: 88, damping: 15 });
  const dur = (ms: number) => (lowEnd ? Math.min(ms, 300) : ms);

  const scope = createScope({ root }).add(() => {
    const observers: IntersectionObserver[] = [];

    const observeOnce = (
      triggerEl: Element | null,
      prep: () => void,
      play: () => void,
      threshold = 0.12,
      rootMargin = "0px 0px -48px 0px",
    ) => {
      if (!triggerEl) return;

      const rect = triggerEl.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.92 && rect.bottom > 0) {
        play();
        return;
      }

      prep();
      const io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            io.disconnect();
            play();
            break;
          }
        },
        { threshold, rootMargin },
      );
      io.observe(triggerEl);
      observers.push(io);
    };

    // Hero opening orchestration, held until the Arrival intro stops covering it.
    const startHeroIntro = () => {
      if (heroIntroStarted.has(root)) return;
      heroIntroStarted.add(root);
      createTimeline({ defaults: { ease, duration: dur(820) } })
        .add("[data-hero-eyebrow]", { opacity: [0, 1], translateY: [14, 0] })
        .add(
          "[data-hero-wordmark]",
          { opacity: [0, 1], translateY: [28, 0], scale: [0.95, 1] },
          "-=580",
        )
        .add(
          "[data-hero-desc]",
          { opacity: [0, 1], translateY: [20, 0] },
          "-=540",
        )
        .add(
          "[data-hero-cta]",
          {
            opacity: [0, 1],
            translateY: [18, 0],
            scale: [0.96, 1],
            delay: stagger(95),
          },
          "-=520",
        )
        .add(
          "[data-hero-tagline]",
          { opacity: [0, 1], translateX: [-16, 0] },
          "-=480",
        )
        .add(
          "[data-hero-meta]",
          { opacity: [0, 1], translateY: [12, 0], delay: stagger(80) },
          "-=480",
        );
    };

    let removeArrivalListener: (() => void) | undefined;
    if (root.querySelector(".arrival")) {
      const onArrivalComplete = () => startHeroIntro();
      window.addEventListener(ARRIVAL_COMPLETE_EVENT, onArrivalComplete, {
        once: true,
      });
      removeArrivalListener = () =>
        window.removeEventListener(ARRIVAL_COMPLETE_EVENT, onArrivalComplete);
    } else {
      startHeroIntro();
    }

    // Global chapter headings & horizon dividers (excluding #about which is scroll-choreographed)
    for (const heading of root.querySelectorAll(".section-heading")) {
      if (heading.closest("#about")) continue;
      const eyebrow = heading.querySelector(".eyebrow");
      const title = heading.querySelector("h2");
      const intro = heading.querySelector(".section-intro");
      const targets = [eyebrow, title, intro].filter(Boolean) as Element[];

      observeOnce(
        heading,
        () => {
          utils.set(targets, { opacity: 0, translateY: 28, scale: 0.98 });
        },
        () => {
          const tl = createTimeline({ defaults: { ease } });
          if (eyebrow) {
            tl.add(eyebrow, {
              opacity: [0, 1],
              translateY: [16, 0],
              scale: [0.98, 1],
              duration: dur(640),
            });
          }
          if (title) {
            tl.add(
              title,
              {
                opacity: [0, 1],
                translateY: [32, 0],
                scale: [0.97, 1],
                duration: dur(860),
              },
              "-=440",
            );
          }
          if (intro) {
            tl.add(
              intro,
              {
                opacity: [0, 1],
                translateY: [22, 0],
                scale: [0.98, 1],
                duration: dur(740),
              },
              "-=540",
            );
          }
        },
      );
    }

    for (const horizon of root.querySelectorAll(".chapter-horizon")) {
      if (horizon.closest("#about")) continue;
      const triggerEl = horizon.closest(".grounds-stage") ?? horizon;
      observeOnce(
        triggerEl,
        () => utils.set(horizon, { opacity: 0, translateY: 16 }),
        () => {
          createTimeline({ defaults: { ease, duration: dur(720) } }).add(
            horizon,
            { opacity: [0, 1], translateY: [16, 0] },
          );
        },
        0,
        "0px",
      );
    }

    // Chapter 02: The Six Magical Disciplines staggered card wave + inner copy layers
    const trackGrid = root.querySelector("#tracks .track-grid");
    if (trackGrid) {
      const slots = trackGrid.querySelectorAll(".track-slot");
      const cardMeta = trackGrid.querySelectorAll(
        ".discipline-body .eyebrow, .discipline-body .track-name, .discipline-body .track-link",
      );
      observeOnce(
        trackGrid,
        () => {
          utils.set(slots, { opacity: 0, translateY: 54, scale: 0.91 });
          if (cardMeta.length > 0) {
            utils.set(cardMeta, { opacity: 0, translateY: 12 });
          }
        },
        () => {
          const tl = createTimeline();
          tl.add(slots, {
            opacity: [0, 1],
            translateY: [54, 0],
            scale: [0.91, 1],
            ease: popSpring,
            duration: dur(900),
            delay: stagger(110),
          });
          if (cardMeta.length > 0) {
            tl.add(
              cardMeta,
              {
                opacity: [0, 1],
                translateY: [12, 0],
                ease,
                duration: dur(580),
                delay: stagger(32),
              },
              "-=740",
            );
          }
        },
        0.08,
      );
    }

    // Chapter 04: The Chamber of Rewards slow chest podium cascade + whispering footnotes
    const rewardsSection = root.querySelector("#prizes");
    const rewardGrid = root.querySelector("#prizes .reward-grid");
    if (rewardsSection && rewardGrid) {
      const curious = rewardsSection.querySelector(".rewards-curious");
      const slots = rewardGrid.querySelectorAll(".reward-slot");
      const footerNote = rewardsSection.querySelector(".rewards-footer-note");

      if (curious) {
        observeOnce(
          curious,
          () => utils.set(curious, { opacity: 0, translateY: 16 }),
          () => {
            createTimeline({ defaults: { ease, duration: dur(680) } }).add(
              curious,
              { opacity: [0, 1], translateY: [16, 0] },
            );
          },
        );
      }

      observeOnce(
        rewardGrid,
        () => {
          utils.set(slots, { opacity: 0, translateY: 56, scale: 0.88 });
          if (footerNote) {
            utils.set(footerNote, { opacity: 0, translateY: 16 });
          }
        },
        () => {
          const tl = createTimeline();
          tl.add(slots, {
            opacity: [0, 1],
            translateY: [56, 0],
            scale: [0.88, 1],
            ease: popSpring,
            duration: dur(940),
            delay: stagger(145),
          });
          if (footerNote) {
            tl.add(
              footerNote,
              {
                opacity: [0, 1],
                translateY: [16, 0],
                ease,
                duration: dur(720),
              },
              "-=420",
            );
          }
        },
        0.1,
      );
    }

    // Chapter 06: The Scrolls of Knowledge (floating tome + staggered FAQ parchment cascade)
    const knowledgeGrid = root.querySelector("#faq .knowledge-grid");
    if (knowledgeGrid) {
      const spellbook = knowledgeGrid.querySelector(".spellbook-stage");
      const faqItems = knowledgeGrid.querySelectorAll(".faq-item");

      observeOnce(
        knowledgeGrid,
        () => {
          if (spellbook) {
            utils.set(spellbook, {
              opacity: 0,
              translateY: 40,
              scale: 0.92,
              rotate: -1.5,
            });
          }
          if (faqItems.length > 0) {
            utils.set(faqItems, { opacity: 0, translateX: 26, translateY: 12 });
          }
        },
        () => {
          const tl = createTimeline({ defaults: { ease } });
          if (spellbook) {
            tl.add(spellbook, {
              opacity: [0, 1],
              translateY: [40, 0],
              scale: [0.92, 1],
              rotate: [-1.5, 0],
              duration: dur(900),
            });
          }
          if (faqItems.length > 0) {
            tl.add(
              faqItems,
              {
                opacity: [0, 1],
                translateX: [26, 0],
                translateY: [12, 0],
                duration: dur(700),
                delay: stagger(85),
              },
              "-=620",
            );
          }
        },
        0.08,
      );
    }

    // Sponsors & Registration opposed portal reveal
    const sponsorsGrid = root.querySelector(".sponsors-grid");
    if (sponsorsGrid) {
      const sponsorsPanel = sponsorsGrid.querySelector(".sponsors-panel");
      const regCard = sponsorsGrid.querySelector(".registration-card");

      observeOnce(
        sponsorsGrid,
        () => {
          if (sponsorsPanel) {
            utils.set(sponsorsPanel, {
              opacity: 0,
              translateX: -34,
              scale: 0.97,
            });
          }
          if (regCard) {
            utils.set(regCard, {
              opacity: 0,
              translateX: 34,
              scale: 0.97,
            });
          }
        },
        () => {
          const tl = createTimeline({ defaults: { ease } });
          if (sponsorsPanel) {
            tl.add(sponsorsPanel, {
              opacity: [0, 1],
              translateX: [-34, 0],
              scale: [0.97, 1],
              duration: dur(860),
            });
          }
          if (regCard) {
            tl.add(
              regCard,
              {
                opacity: [0, 1],
                translateX: [34, 0],
                scale: [0.97, 1],
                duration: dur(860),
              },
              "-=680",
            );
          }
        },
      );
    }

    // Great Hall Archives Footer finale
    const footerInner = root.querySelector(".archives-inner");
    if (footerInner) {
      const topRule = footerInner.querySelector(".archives-top-rule");
      const wings = footerInner.querySelectorAll(".archives-ornament-wing");
      const diamond = footerInner.querySelector(".archives-ornament-diamond");
      const header = footerInner.querySelector(".archives-header");
      const columns = footerInner.querySelectorAll(".archives-col");
      const bottom = footerInner.querySelector(".archives-bottom");

      observeOnce(
        footerInner,
        () => {
          if (topRule) utils.set(topRule, { scaleX: 0, opacity: 0 });
          if (wings.length > 0) utils.set(wings, { scaleX: 0 });
          if (diamond) utils.set(diamond, { scale: 0, opacity: 0 });
          if (header) utils.set(header, { opacity: 0, translateY: 24 });
          if (columns.length > 0) {
            utils.set(columns, { opacity: 0, translateY: 32 });
          }
          if (bottom) utils.set(bottom, { opacity: 0, translateY: 16 });
        },
        () => {
          const tl = createTimeline({ defaults: { ease } });
          if (topRule) {
            tl.add(topRule, {
              scaleX: [0, 1],
              opacity: [0, 1],
              duration: dur(820),
            });
          }
          if (wings.length > 0) {
            tl.add(wings, { scaleX: [0, 1], duration: dur(640) }, "-=580");
          }
          if (diamond) {
            tl.add(
              diamond,
              { scale: [0, 1], opacity: [0, 1], duration: dur(520) },
              "-=540",
            );
          }
          if (header) {
            tl.add(
              header,
              { opacity: [0, 1], translateY: [24, 0], duration: dur(780) },
              "-=460",
            );
          }
          if (columns.length > 0) {
            tl.add(
              columns,
              {
                opacity: [0, 1],
                translateY: [32, 0],
                duration: dur(780),
                delay: stagger(105),
              },
              "-=540",
            );
          }
          if (bottom) {
            tl.add(
              bottom,
              { opacity: [0, 1], translateY: [16, 0], duration: dur(680) },
              "-=440",
            );
          }
        },
        0.06,
      );
    }

    return () => {
      removeArrivalListener?.();
      for (const io of observers) io.disconnect();
    };
  });

  return () => scope.revert();
}

export function animateTimelineCheckpointReveal(
  milestoneEl: HTMLElement,
  lowEnd: boolean,
) {
  const ease = cubicBezier(0.22, 1, 0.36, 1);
  const dur = (ms: number) => (lowEnd ? Math.min(ms, 300) : ms);
  const textLines = milestoneEl.querySelectorAll(
    ".timeline-card .eyebrow, .timeline-card h3, .timeline-card .timeline-desc",
  );
  const card = milestoneEl.querySelector(".timeline-card");
  const artifact = milestoneEl.querySelector(".timeline-artifact");

  if (prefersReducedMotion()) {
    if (card) utils.set(card, { opacity: 1, translateY: 0, scale: 1 });
    if (textLines.length > 0) {
      utils.set(textLines, { opacity: 1, translateY: 0 });
    }
    if (artifact) {
      utils.set(artifact, { opacity: 1, scale: 1, rotate: 0, translateY: 0 });
    }
    return createTimeline();
  }

  const tl = createTimeline({ defaults: { ease } });
  if (card) {
    tl.add(card, {
      opacity: [0.14, 1],
      translateY: [30, 0],
      scale: [0.95, 1],
      duration: dur(820),
    });
  }
  if (textLines.length > 0) {
    tl.add(
      textLines,
      {
        opacity: [0.3, 1],
        translateY: [18, 0],
        duration: dur(680),
        delay: stagger(80),
      },
      "-=700",
    );
  }
  if (artifact) {
    tl.add(
      artifact,
      {
        opacity: [0.1, 1],
        scale: [0.84, 1],
        rotate: [-4, 0],
        translateY: [28, 0],
        duration: dur(880),
      },
      "-=660",
    );
  }

  return tl;
}
