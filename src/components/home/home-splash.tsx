"use client";

import React, { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

const SESSION_KEY = "splashShown";
/** Keep the brand on screen long enough to feel intentional, not a flicker. */
const MIN_VISIBLE_MS = 1700;

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
/** Even in-and-out curve so the three-part wipe is visible for its whole length. */
const REVEAL_EASE = [0.76, 0, 0.24, 1] as const;
const REVEAL_DELAY_S = 0.15;
const REVEAL_DURATION_S = 1;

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
export function HomeSplash({ ready }: { ready: boolean }) {
  const [visible, setVisible] = useState(() => !handledThisLoad);
  const [seenBefore] = useState(seenThisSession);
  const [revealing, setRevealing] = useState(false);
  const [minElapsed, setMinElapsed] = useState(false);
  const reduceMotion = Boolean(useReducedMotion());

  useEffect(() => {
    if (!visible || revealing) return;
    handledThisLoad = true;
    try {
      sessionStorage.setItem(SESSION_KEY, "true");
    } catch {}
    const min = window.setTimeout(() => setMinElapsed(true), seenBefore ? 0 : MIN_VISIBLE_MS);
    return () => window.clearTimeout(min);
  }, [visible, revealing, seenBefore]);

  useEffect(() => {
    if (visible && ready && (minElapsed || seenBefore)) setRevealing(true);
  }, [visible, ready, minElapsed, seenBefore]);

  useEffect(() => {
    if (!revealing) return;
    const total = reduceMotion ? 250 : (REVEAL_DELAY_S + REVEAL_DURATION_S * 2) * 1000 + 100;
    const timer = window.setTimeout(() => setVisible(false), total);
    return () => window.clearTimeout(timer);
  }, [revealing, reduceMotion]);

  useEffect(() => {
    if (!visible) {
      document.body.style.overflow = "";
      window.dispatchEvent(new Event("grace-splash-done"));
      return;
    }
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [visible]);

  if (!visible) return null;

  const sideDelay = REVEAL_DELAY_S;
  const middleDelay = REVEAL_DELAY_S + REVEAL_DURATION_S;
  const panelTransition = (delay: number) =>
    reduceMotion
      ? { duration: 0.2 }
      : { duration: REVEAL_DURATION_S, delay, ease: REVEAL_EASE };
  const open = (target: { y: string } | { scaleY: number }) =>
    reduceMotion ? { opacity: 0 } : target;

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

  const parts: { name: "left" | "middle" | "right"; motion: { y: string } | { scaleY: number } }[] = [
    { name: "left", motion: { y: "-100%" } },
    { name: "middle", motion: { scaleY: 0 } },
    { name: "right", motion: { y: "100%" } },
  ];

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[9999] h-[100dvh] w-full overflow-hidden bg-transparent"
      aria-label="Loading Grace Connect"
      role="status"
    >
      {!revealing && <div className="absolute inset-0 bg-white" aria-hidden="true" />}
      <div className="absolute inset-0 flex" aria-hidden="true">
        {parts.map((part) => (
          <motion.div
            key={part.name}
            data-splash-part={part.name}
            className="h-full flex-1 bg-white"
            style={part.name === "middle" ? { transformOrigin: "center center" } : undefined}
            initial={false}
            animate={revealing ? open(part.motion) : part.name === "middle" ? { scaleY: 1 } : { y: "0%" }}
            transition={panelTransition(part.name === "middle" ? middleDelay : sideDelay)}
          />
        ))}
      </div>
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        {wordmark}
      </div>
    </div>
  );
}
