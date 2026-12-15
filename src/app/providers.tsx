"use client";

import React, { Suspense } from "react";
import { usePathname } from "next/navigation";
import { ThemeProvider } from "next-themes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { AdminDataProvider } from "@/lib/admin-data-context";
import { AuthProvider } from "@/lib/auth-context";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { VersionGate } from "@/components/ui/version-gate";
import { NotificationProvider } from "@/components/ui/notification-provider";
import { NativeBackNavigation } from "@/components/ui/native-back-navigation";
import { NavigationHistoryProvider } from "@/components/ui/navigation-history-provider";
import { NativePermissionGate } from "@/components/ui/native-permission-gate";
import { NativeDeepLink } from "@/components/ui/native-deep-link";
import { ConnectivityGate } from "@/components/ui/connectivity-gate";
import { FormRateLimitGuard } from "@/components/ui/form-rate-limit-guard";
import { HideKeyboardOnScroll } from "@/components/ui/hide-keyboard-on-scroll";
import { InteractionRestoration } from "@/components/ui/interaction-restoration";
import { PullToRefresh } from "@/components/ui/pull-to-refresh";
import { HomeSplash } from "@/components/home/home-splash";
import { ScreenPrivacyGuard } from "@/components/ui/screen-privacy-guard";
import { LivePresenceRefresh } from "@/components/ui/live-presence-refresh";

// QueryClient created OUTSIDE the component to prevent recreation on re-render
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,           // treat data as fresh for 60s (reduced refetches)
      gcTime: 10 * 60_000,         // keep unused data in cache for 10 min
      retry: 1,
      refetchOnWindowFocus: false,  // don't refetch on tab switch (church app users tab-switch often)
      refetchOnReconnect: 'always', // always refetch after offline period
    },
  },
});

function PageGestures() {
  const pathname = usePathname();
  // Registration owns its scroll position and field focus throughout the steps.
  if (pathname.startsWith("/register/")) return null;
  return (
    <>
      <HideKeyboardOnScroll />
      <PullToRefresh />
      <InteractionRestoration />
    </>
  );
}

export default function Providers({ children }: { children: React.ReactNode }) {
  const clientId =
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    "replace_with_your_google_client_id.apps.googleusercontent.com";

  return (
    <GoogleOAuthProvider clientId={clientId}>
      <ThemeProvider attribute="class" defaultTheme="light" forcedTheme="light" enableSystem={false}>
        <QueryClientProvider client={queryClient}>
          {/*
           * AdminDataProvider is kept here because public components
           * (HeroSection, SermonsPreview, GallerySection, etc.) all call useAdminData().
           * The provider itself is smart: it only fetches admin-specific data
           * (users, event registrations) when on /admin routes — see admin-data-context.tsx.
           * LiveStreamPoller is scoped to the admin layout to avoid public polling.
           */}
          <AdminDataProvider>
            <AuthProvider>
              <TooltipProvider>
                <Toaster />
                <Sonner />
                <FormRateLimitGuard />
                <HomeSplash ready autoPlay={false} />
                <ScreenPrivacyGuard />
                <LivePresenceRefresh />
                <NotificationProvider>
                  <ConnectivityGate />
                  <NativePermissionGate />
                  <Suspense fallback={null}>
                    <NavigationHistoryProvider>
                      <NativeBackNavigation />
                      <NativeDeepLink />
                      <PageGestures />
                      <VersionGate>
                        {children}
                      </VersionGate>
                    </NavigationHistoryProvider>
                  </Suspense>
                </NotificationProvider>
              </TooltipProvider>
            </AuthProvider>
          </AdminDataProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </GoogleOAuthProvider>
  );
}
