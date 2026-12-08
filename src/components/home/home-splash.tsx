"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

const SESSION_KEY = "splashShown";
/** Keep the brand on screen long enough to feel intentional, not a flicker. */
const MIN_VISIBLE_MS = 1700;

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const REVEAL_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";
const REVEAL_DELAY_MS = 80;
const REVEAL_DURATION_MS = 850;
/** In-app reload keeps the wordmark brief, then runs the same three-part wipe. */
const REPLAY_HOLD_MS = 400;

let homeSplashMounted = 0;

/**
 * Set in the browser once the splash has been handled for this page load, so
 * moving between tabs inside the app does not bring it back. A full page load
 * always starts with the splash, because the server sends it in the HTML.
 */
let handledThisLoad = false;

function seenThisSession() {
  if (typeof window === "undefined") return false;
  try {
    return Boolean(sessionStorage.getItem(SESSION_KEY));
  } catch {
    return false;
  }
}

function SolidWord({
  children,
  className,
  delay,
  reduceMotion,
}: {
  children: string;
  className: string;
  delay: number;
  reduceMotion: boolean;
}) {
  return (
    <span className={`relative inline-block text-[#5C5C5C] ${className}`}>
      <span>{children}</span>
      <motion.span
        aria-hidden
        className="absolute inset-0 text-[#2A2A2A]"
        initial={reduceMotion ? false : { clipPath: "inset(0 50% 0 50%)" }}
        animate={{ clipPath: "inset(0 0% 0 0%)" }}
        transition={{ duration: 0.95, delay, ease: EASE_OUT }}
      >
        {children}
      </motion.span>
    </span>
  );
}

/**
 * Full-screen "Let's CONNECT" splash on Home.
 * The first time in a session it stays up while `ready` is false and for at least
 * MIN_VISIBLE_MS. On a later page load in the same session it skips that hold.
 * Either way it ends by opening in three vertical parts: the left slides up, the
 * right slides down, and the middle closes from the top and bottom toward its
 * centre line.
 */
function revealCovers(root: HTMLElement, reduceMotion: boolean) {
  if (reduceMotion) {
    return [
      root.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 250,
        easing: "ease-out",
        fill: "forwards",
      }),
    ];
  }

  const distance = root.offsetHeight || window.innerHeight;
  const side: KeyframeAnimationOptions = {
    duration: REVEAL_DURATION_MS,
    delay: REVEAL_DELAY_MS,
    easing: REVEAL_EASING,
    fill: "forwards",
  };
  const afterSides: KeyframeAnimationOptions = {
    duration: REVEAL_DURATION_MS,
    delay: REVEAL_DELAY_MS + REVEAL_DURATION_MS,
    easing: REVEAL_EASING,
    fill: "forwards",
  };
  const anims: Animation[] = [];
  const left = root.querySelector<HTMLElement>('[data-splash-part="left"]');
  const right = root.querySelector<HTMLElement>('[data-splash-part="right"]');
  const middle = root.querySelector<HTMLElement>('[data-splash-part="middle"]');
  const word = root.querySelector<HTMLElement>("[data-splash-word]");
  if (left) {
    anims.push(
      left.animate(
        [{ transform: "translate3d(0,0,0)" }, { transform: `translate3d(0,-${distance}px,0)` }],
        side,
      ),
    );
  }
  if (right) {
    anims.push(
      right.animate(
        [{ transform: "translate3d(0,0,0)" }, { transform: `translate3d(0,${distance}px,0)` }],
        side,
      ),
    );
  }
  if (middle) {
    anims.push(
      middle.animate(
        [{ clipPath: "inset(0% 0% 0% 0%)" }, { clipPath: "inset(50% 0% 50% 0%)" }],
        afterSides,
      ),
    );
  }
  if (word) {
    anims.push(word.animate([{ opacity: 1 }, { opacity: 0 }], afterSides));
  }
  return anims;
}

export function HomeSplash({ ready, autoPlay = true }: { ready: boolean; autoPlay?: boolean }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(() => autoPlay && !handledThisLoad);
  const [seenBefore] = useState(seenThisSession);
  const [minElapsed, setMinElapsed] = useState(false);
  const [replayHold, setReplayHold] = useState(false);
  const reduceMotion = Boolean(useReducedMotion());

  useEffect(() => {
    if (!autoPlay) return;
    homeSplashMounted += 1;
    return () => {
      homeSplashMounted -= 1;
    };
  }, [autoPlay]);

  useEffect(() => {
    const replay = () => {
      if (!autoPlay && homeSplashMounted > 0) return;
      setReplayHold(true);
      setMinElapsed(false);
      setVisible(true);
    };
    window.addEventListener("grace-splash-replay", replay);
    return () => window.removeEventListener("grace-splash-replay", replay);
  }, [autoPlay]);

  useEffect(() => {
    if (!visible) return;
    const hold = replayHold ? REPLAY_HOLD_MS : seenBefore ? 0 : MIN_VISIBLE_MS;
    const min = window.setTimeout(() => setMinElapsed(true), hold);
    return () => window.clearTimeout(min);
  }, [visible, seenBefore, replayHold]);

  useEffect(() => {
    if (!visible || !ready || !minElapsed) return;
    const root = rootRef.current;
    if (!root) return;

    let cancelled = false;
    let hideTimer = 0;
    let innerFrame = 0;
    let anims: Animation[] = [];
    // Wait until the home screen under the cover has actually painted.
    // Starting in the same turn as that mount makes the browser drop the slide.
    const outerFrame = window.requestAnimationFrame(() => {
      innerFrame = window.requestAnimationFrame(() => {
        if (cancelled || !rootRef.current) return;
        anims = revealCovers(rootRef.current, reduceMotion);
        const total = reduceMotion ? 280 : REVEAL_DELAY_MS + REVEAL_DURATION_MS * 2 + 120;
        hideTimer = window.setTimeout(() => {
          handledThisLoad = true;
          try {
            sessionStorage.setItem(SESSION_KEY, "true");
          } catch {}
          setVisible(false);
        }, total);
      });
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(outerFrame);
      window.cancelAnimationFrame(innerFrame);
      window.clearTimeout(hideTimer);
      anims.forEach((anim) => anim.cancel());
    };
  }, [visible, ready, minElapsed, reduceMotion]);

  useEffect(() => {
    if (!visible) {
      document.body.style.overflow = "";
      if (autoPlay) window.dispatchEvent(new Event("grace-splash-done"));
      return;
    }
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [visible, autoPlay]);

  if (!visible) return null;

  const wordmark = (
    <h1 className="flex items-baseline justify-center gap-[0.28em] whitespace-nowrap text-black">
      <SolidWord
        className="[font-family:var(--font-lets)] text-[clamp(1.85rem,6.4vw,2.55rem)] font-medium italic leading-none"
        delay={0.05}
        reduceMotion={reduceMotion}
      >
        Let&apos;s
      </SolidWord>
      <SolidWord
        className="[font-family:var(--font-connect)] text-[clamp(1.85rem,6.4vw,2.55rem)] font-extrabold leading-none tracking-[-0.02em]"
        delay={0.16}
        reduceMotion={reduceMotion}
      >
        CONNECT
      </SolidWord>
    </h1>
  );

  return (
    <div
      ref={rootRef}
      className="pointer-events-none fixed inset-0 z-[10000] h-[100dvh] w-full overflow-hidden bg-transparent"
      aria-label="Loading Grace Connect"
      role="status"
    >
      <div className="absolute inset-0" aria-hidden="true">
        <div data-splash-part="left" className="absolute top-0 left-0 h-full bg-white" style={{ width: "calc(100% / 3 + 1px)" }} />
        <div data-splash-part="middle" className="absolute top-0 h-full bg-white" style={{ left: "33.333%", width: "calc(100% / 3 + 1px)" }} />
        <div data-splash-part="right" className="absolute top-0 h-full bg-white" style={{ left: "66.666%", width: "calc(100% / 3 + 2px)" }} />
      </div>
      <div data-splash-word className="pointer-events-none absolute inset-0 flex items-center justify-center">
        {wordmark}
      </div>
    </div>
  );
}
