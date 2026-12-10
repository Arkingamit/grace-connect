"use client";

import React, { useLayoutEffect, useState } from "react";
import { MobileHomeView } from "@/components/home/mobile-home-view";
import { useAdminData } from "@/lib/admin-data-context";
import { MobileHomeSkeleton } from "@/components/home/home-skeleton";
import { HomeSplash } from "@/components/home/home-splash";

export default function HomePage() {
  const { isLoading } = useAdminData();
  const [splashDone, setSplashDone] = useState(false);

  useLayoutEffect(() => {
    const done = () => setSplashDone(true);
    window.addEventListener("grace-splash-done", done);
    return () => window.removeEventListener("grace-splash-done", done);
  }, []);

  return (
    <>
    <HomeSplash ready={!isLoading} />
    {isLoading ? (
      <div className="min-h-screen bg-transparent selection:bg-primary/10 flex flex-col">
        {splashDone ? (
          <MobileHomeSkeleton />
        ) : (
          <div className="min-h-screen bg-transparent" aria-hidden="true" />
        )}
      </div>
    ) : (
    <div className="min-h-screen bg-transparent selection:bg-primary/10 flex flex-col">
      <MobileHomeView />
    </div>
    )}
    </>
  );
}
