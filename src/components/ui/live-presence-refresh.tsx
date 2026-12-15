"use client";

import { useEffect, useRef } from "react";
import { useAdminData } from "@/lib/admin-data-context";

const FOLLOW_UP_MS = 5 * 60 * 1000;

/** While a campus is live, and for 5 minutes after it ends, reload the live list. */
export function LivePresenceRefresh() {
  const { liveStreams, refreshLiveStreams } = useAdminData();
  const live = (liveStreams || []).some((stream) => stream.isLive);
  const watchUntil = useRef(0);

  useEffect(() => {
    if (live) watchUntil.current = Date.now() + FOLLOW_UP_MS;
  }, [live]);

  useEffect(() => {
    const watching = live || Date.now() < watchUntil.current;
    if (!watching) return;
    void refreshLiveStreams();
    const timer = window.setInterval(() => {
      if (!live && Date.now() >= watchUntil.current) return;
      void refreshLiveStreams();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [live, refreshLiveStreams]);

  return null;
}
