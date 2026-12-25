import React, { lazy, Suspense, useEffect, useState } from "react";
import { KeyboardShortcuts } from "@/components/KeyboardShortcuts";
import { PrivacyOverlay } from "@/components/PrivacyOverlay";
import AppProviders, { CoreProviders, RouterProviders } from "@/components/providers/AppProviders";
import RouteConfig from "@/components/routes/RouteConfig";
import { initOfflineDetector } from "@/lib/offline";
import { initializeServiceWorker, serviceWorkerManager } from "@/lib/serviceWorkerManager";
import { initDevUtils } from "@/lib/devUtils";
import { initShadowMode } from "@/lib/shadowMode";
import { QueryClient } from "@tanstack/react-query";
import { BrowserRouter as Router } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import ContextMenu from "./components/ContextMenu";
import { ErrorBoundaryProvider } from "@/components/ErrorBoundaryManager";
import { useApiErrorHandler } from "@/hooks/useApiErrorHandler";
import { DebugInfo } from "@/components/DebugInfo";
import { TimezoneDebug } from "@/components/TimezoneDebug";
import { ChunkErrorHandler } from "@/components/ChunkErrorHandler";
import { useAuth } from "@/context/AuthContext";
import { LoadingErrorModal } from "@/components/ui/LoadingErrorModal";
import { useLoadingErrorModal } from "@/hooks/useLoadingErrorModal";
import { BugProvider } from "@/context/BugContext";
import { NotificationProvider } from "@/context/NotificationContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { SeasonalProvider, useSeasonal } from "@/components/seasonal/SeasonalContext";
import { broadcastNotificationService } from "@/services/broadcastNotificationService";
import NetworkError from './components/NetworkError';
import { AuthProvider } from "./context/AuthContext";
import { NotificationSettingsProvider } from "./context/NotificationSettingsContext";
import { PerformanceMonitor } from "@/components/performance/PerformanceMonitor";
import { BundleAnalyzer } from "@/components/performance/BundleAnalyzer";
import { AccessibilityProvider, SkipToContent } from "@/components/accessibility/AccessibilityProvider";
import { ModernErrorBoundary } from "@/components/error/ModernErrorBoundary";
import { RouteSEO } from "@/components/seo/RouteSEO";
import { ProfessionalRefreshButton } from '@/components/ui/ProfessionalRefreshButton';
import { UpdateAvailablePrompt } from '@/components/UpdateAvailablePrompt';
import { RefreshKeyboardShortcuts } from '@/components/ui/RefreshKeyboardShortcuts';
import { WifiOff } from 'lucide-react';

const LazyPWAEngagementPrompt = lazy(() =>
  import("@/components/pwa/PWAEngagementPrompt").then((m) => ({
    default: m.PWAEngagementPrompt,
  }))
);

const LazySeasonalLayer = lazy(() => import("@/components/seasonal/SeasonalLayer"));

/** Why: snowfall/New Year code is decorative — fetch it only in season and after first paint is idle. */
function DeferredSeasonalLayer({ suppressed }: { suppressed: boolean }) {
  const { phase, celebrateYear } = useSeasonal();
  const active = phase !== null || celebrateYear !== null;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!active || ready) return;
    const enable = () => setReady(true);
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(enable, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const t = window.setTimeout(enable, 1200);
    return () => window.clearTimeout(t);
  }, [active, ready]);

  if (!active || !ready) return null;

  return (
    <Suspense fallback={null}>
      <LazySeasonalLayer suppressed={suppressed} />
    </Suspense>
  );
}

/** Why: PWA/Firebase messaging chunk is unused on guest landing — load only after auth + idle. */
function DeferredPWAEngagementPrompt() {
  const { currentUser } = useAuth();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!currentUser) {
      setReady(false);
      return;
    }
    let cancelled = false;
    const enable = () => {
      if (!cancelled) setReady(true);
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(enable, { timeout: 3500 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback(id);
      };
    }
    const t = window.setTimeout(enable, 2000);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [currentUser]);

  if (!currentUser || !ready) return null;

  return (
    <Suspense fallback={null}>
      <LazyPWAEngagementPrompt />
    </Suspense>
  );
}

// Initialize the query client outside of the component with optimized defaults
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // Consider data fresh for 5 minutes
      gcTime: 10 * 60 * 1000, // Keep in cache for 10 minutes (renamed from cacheTime in v5)
      retry: (failureCount, error: any) => {
        const status = error?.response?.status;
        // Don't retry on auth errors or rate limits (retries amplify Vercel 429 bursts)
        if (status === 401 || status === 403 || status === 429) {
          return false;
        }
        return failureCount < 2;
      },
      refetchOnWindowFocus: false, // Don't refetch when window gains focus
      refetchOnReconnect: true, // Refetch when internet connection is restored
      refetchOnMount: (query) => {
        // Only refetch on mount if data is stale
        return query.state.dataUpdatedAt === 0 || query.isStale();
      },
    },
  },
});

// Add React Router v7 future flags to eliminate warnings
const futureConfig = {
  v7_startTransition: true,
  v7_relativeSplatPath: true,
};

// Offline notification banner — subtle status bar (not a modal/toast)
function OfflineBanner({ show }: { show: boolean }) {
  if (!show) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-[9998] flex items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-500/95 px-4 py-2 text-center text-sm font-medium text-amber-950 shadow-sm dark:border-amber-400/20 dark:bg-amber-600/95 dark:text-amber-50"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden />
      <span>You're offline. BugRicer will reconnect automatically when you're back online.</span>
    </div>
  );
}

// Component that uses the error handler hook inside the provider
function AppContent() {
  useApiErrorHandler(); // This will set up automatic error handling for API calls
  const loadingErrorModal = useLoadingErrorModal(); // Set up loading error modal
  
  const [privacy, setPrivacy] = useState(() => {
    return localStorage.getItem("privacyMode") === "true";
  });

  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const { currentUser } = useAuth();

  // Initialize service worker and offline detector
  useEffect(() => {
    // Initialize development utilities
    initDevUtils();
    
    // Initialize service worker
    initializeServiceWorker().catch(error => {
      // //.error('[App] Service worker initialization failed:', error);
    });

    // Set up service worker event listeners
    serviceWorkerManager.onUpdateAvailable(() => {
      setShowUpdateModal(true);
    });

    let offlineTimer: ReturnType<typeof setTimeout> | null = null;

    const applyOnline = () => {
      if (offlineTimer) {
        clearTimeout(offlineTimer);
        offlineTimer = null;
      }
      setIsOffline(false);
    };

    // Why: Brief Wi-Fi/DNS flaps fire offline→online within ~1s; delay the banner
    // so open/refresh does not flash a false "You're offline" strip.
    const applyOffline = () => {
      if (offlineTimer) clearTimeout(offlineTimer);
      offlineTimer = setTimeout(() => {
        if (!navigator.onLine) setIsOffline(true);
      }, 1500);
    };

    serviceWorkerManager.onOffline(applyOffline);
    serviceWorkerManager.onOnline(applyOnline);

    window.addEventListener('online', applyOnline);
    window.addEventListener('offline', applyOffline);
    if (!navigator.onLine) applyOffline();

    // Initialize offline detector as fallback
    const cleanup = initOfflineDetector();

    const cleanupShadow = initShadowMode({
      enabled: import.meta.env.VITE_BUGBOT_SHADOW_MODE === "true",
    });
    
    return () => {
      cleanup();
      cleanupShadow();
      if (offlineTimer) clearTimeout(offlineTimer);
      window.removeEventListener('online', applyOnline);
      window.removeEventListener('offline', applyOffline);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.code === "Space") {
        e.preventDefault();
        setPrivacy((p) => !p);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Persist privacy mode
  useEffect(() => {
    localStorage.setItem("privacyMode", privacy ? "true" : "false");
  }, [privacy]);

  const [contextMenu, setContextMenu] = useState<{ mouseX: number | null; mouseY: number | null }>({ mouseX: null, mouseY: null });

  // Native event handlers for document
  const handleNativeContextMenu = (event: MouseEvent) => {
    event.preventDefault();
    // Opt-out pages (e.g. view-only certificate verify) — no app clipboard menu.
    const target = event.target as HTMLElement | null;
    if (target?.closest?.("[data-no-app-context-menu]")) {
      setContextMenu({ mouseX: null, mouseY: null });
      return;
    }
    setContextMenu({
      mouseX: event.clientX,
      mouseY: event.clientY,
    });
  };

  const handleNativeClick = (event: MouseEvent) => {
    // Only close context menu if clicking outside of it
    // Don't interfere with button clicks
    const target = event.target as HTMLElement;

    // If the click happened inside the custom context menu, do nothing and let the menu item handler run.
    if (target.closest('[data-context-menu-root]')) {
      return;
    }

    // Check if click is on a button or interactive element
    if (target.closest('button') || 
        target.closest('[role="button"]') || 
        target.closest('a') ||
        target.closest('[onclick]')) {
      // Let button handlers execute first
      return;
    }

    setContextMenu({ mouseX: null, mouseY: null });
  };

  useEffect(() => {
    document.addEventListener('contextmenu', handleNativeContextMenu);
    // Use capture phase to check before button handlers
    document.addEventListener('click', handleNativeClick, true);
    return () => {
      document.removeEventListener('contextmenu', handleNativeContextMenu);
      document.removeEventListener('click', handleNativeClick, true);
    };
  }, []);

  // Handle service worker update
  const handleUpdateAccept = async () => {
    await serviceWorkerManager.skipWaiting();
  };

  const handleUpdateDismiss = () => {
    setShowUpdateModal(false);
  };

  // Start notification polling when user is logged in
  useEffect(() => {
    if (currentUser) {
      broadcastNotificationService.startPolling();
      //.log('Started notification polling for user:', currentUser.name || currentUser.username);
    } else {
      broadcastNotificationService.stopPolling();
      //.log('Stopped notification polling - user not logged in');
    }

    // Cleanup polling when component unmounts
    return () => {
      broadcastNotificationService.stopPolling();
    };
  }, [currentUser]);

  const networkError = false; // Replace with actual network error logic

  useEffect(() => {
    // Monitor all button clicks globally (development only)
    const handleGlobalClick = (e: MouseEvent) => {
      if (!import.meta.env.DEV) return;
      
      const target = e.target as HTMLElement;
      const button = target.closest('button');
      
      if (button) {
        // Check if button becomes stuck after 3 seconds
        setTimeout(() => {
          const text = button.textContent || "";
          const looksLoading =
            text.includes("Loading") || text.includes("Creating");
          if (button.disabled && looksLoading) {
            console.warn("⚠️ [Global] Button still disabled/loading after 3s:", {
              text: text.trim(),
              disabled: button.disabled,
              className: button.className,
            });
          }
        }, 3000);
      }
    };
    
    document.addEventListener('click', handleGlobalClick, true);
    
    return () => {
      document.removeEventListener('click', handleGlobalClick, true);
    };
  }, []);

  return (
    <>
      <RouteSEO />
      <SkipToContent />
      <OfflineBanner show={isOffline} />
      <div style={{ paddingTop: isOffline ? '3rem' : '0' }}>
        <RouteConfig />
        <KeyboardShortcuts />
        <PrivacyOverlay visible={privacy} />
        <DeferredSeasonalLayer suppressed={privacy} />
        <ContextMenu
          mouseX={contextMenu.mouseX}
          mouseY={contextMenu.mouseY}
          onClose={() => setContextMenu({ mouseX: null, mouseY: null })}
        />
        <UpdateAvailablePrompt
          show={showUpdateModal}
          onAccept={handleUpdateAccept}
          onDismiss={handleUpdateDismiss}
        />
        <DeferredPWAEngagementPrompt />
        <TimezoneDebug />
        {networkError && <NetworkError />}
        <PerformanceMonitor enabled={import.meta.env.DEV} />
        <BundleAnalyzer enabled={import.meta.env.DEV} />
        
        {/* Loading Error Modal */}
        <LoadingErrorModal
          open={loadingErrorModal.isOpen}
          onOpenChange={loadingErrorModal.hideModal}
          onRefresh={loadingErrorModal.handleRefresh}
          onCancel={loadingErrorModal.handleCancel}
          retryCount={loadingErrorModal.retryCount}
          showRetryOption={loadingErrorModal.retryCount < 3}
        />
      </div>
    </>
  );
}

type GlobalErrorFallbackProps = {
  error: Error;
  resetError: () => void;
  retry: () => void;
};

function GlobalErrorFallback({ resetError, retry }: GlobalErrorFallbackProps) {
  const handleHardRefresh = () => {
    // Force a full reload to pull the latest version
    window.location.reload();
  };

  return (
    <>
      {/* Enable refresh keyboard shortcut only while this screen is visible */}
      <RefreshKeyboardShortcuts />
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 px-4">
        <div className="max-w-md w-full bg-slate-950/80 border border-slate-800/80 rounded-2xl shadow-2xl shadow-black/60 p-6 sm:p-8 backdrop-blur-xl">
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-emerald-500/10 border border-emerald-400/30 shadow-inner shadow-emerald-500/40">
              <span className="text-2xl">🚀</span>
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold text-slate-50 tracking-tight">
                New Version of BugRicer Available
              </h1>
              <p className="mt-2 text-sm sm:text-base text-slate-300/80 leading-relaxed">
                We detected an issue loading the current version. This usually means a fresh
                update is ready. Refresh to continue with the latest, most stable experience.
              </p>
            </div>

            <div className="w-full space-y-2 mt-4">
              <ProfessionalRefreshButton
                onHardRefresh={handleHardRefresh}
                showDropdown={false}
                label="Refresh & Update"
                variant="default"
                className="w-full bg-emerald-500 hover:bg-emerald-600 text-white border-0 shadow-lg shadow-emerald-500/30"
              />
              <p className="text-xs text-slate-400 mt-1">
                Tip: You can also press <span className="font-semibold text-slate-200">Ctrl + Shift + R</span> to refresh.
              </p>
            </div>

            {/* <div className="flex flex-col sm:flex-row gap-2 mt-4 w-full justify-center">
              <button
                onClick={retry}
                className="flex-1 text-xs sm:text-sm px-3 py-2 rounded-md border border-slate-700 text-slate-200 hover:bg-slate-900/80 transition-colors"
              >
                Try Again Without Refresh
              </button>
              <button
                onClick={resetError}
                className="flex-1 text-xs sm:text-sm px-3 py-2 rounded-md border border-slate-800 text-slate-400 hover:bg-slate-900/60 transition-colors"
              >
                Reset Session
              </button>
            </div> */}
          </div>
        </div>
      </div>
    </>
  );
}


function App() {

  return (
    <ChunkErrorHandler>
      <HelmetProvider>
          <Router
            future={{
              v7_startTransition: true,
              v7_relativeSplatPath: true,
            }}
          >
            <ThemeProvider>
              <AccessibilityProvider>
                <SeasonalProvider>
                <AppProviders queryClient={queryClient}>
                  <AuthProvider>
                    <BugProvider>
                    <NotificationProvider>
                      <NotificationSettingsProvider>
                        <ModernErrorBoundary
                          fallbackRender={(props) => <GlobalErrorFallback {...props} />}
                        >
                          <ErrorBoundaryProvider>
                            <AppContent />
                          </ErrorBoundaryProvider>
                        </ModernErrorBoundary>
                      </NotificationSettingsProvider>
                    </NotificationProvider>
                  </BugProvider>
                </AuthProvider>
              </AppProviders>
                </SeasonalProvider>
            </AccessibilityProvider>
          </ThemeProvider>
        </Router>
      </HelmetProvider>
    </ChunkErrorHandler>
  );
}

export default App;
