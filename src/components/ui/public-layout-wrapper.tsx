"use client";

import React, { Suspense, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { Navigation } from "@/components/ui/navigation";
import { MobileBottomNav } from "@/components/ui/mobile-bottom-nav";
import { OpenInAppBanner } from "@/components/ui/open-in-app-banner";

import { GlobalAttendancePrompt } from "@/components/ui/global-attendance-prompt";

export function PublicLayoutWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [isNative, setIsNative] = useState(false);

  useEffect(() => {
    setIsNative(Capacitor.isNativePlatform());
  }, []);
  
  const isAdminRoute = pathname?.startsWith('/admin');

  if (isAdminRoute) {
    return <>{children}</>;
  }

  const isRegistration = pathname.startsWith('/register/');

  return (
    <div 
      className="flex min-h-screen flex-col bg-transparent overflow-x-clip"
    >
      {!isNative && (
        <Suspense fallback={null}>
          <OpenInAppBanner />
        </Suspense>
      )}
      {!isNative && (
        <div className="hidden desktop:block">
          <Navigation />
        </div>
      )}
      <main key={pathname} className={`flex-1 ${pathname?.startsWith('/register') || pathname?.startsWith('/login') ? '' : 'animate-page-enter'} ${isNative ? 'pb-24' : 'pb-24 desktop:pb-0'}`}>{children}</main>
      <GlobalAttendancePrompt />
      {/* The tab bar overlaps the form and resets scroll on iOS keyboard dismissal. */}
      {!isRegistration && <MobileBottomNav />}
    </div>
  );
}
