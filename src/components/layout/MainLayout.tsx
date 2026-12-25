import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { Menu, Search, RefreshCw } from "lucide-react";
import { lazy, memo, ReactNode, Suspense, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { cn, getEffectiveRole, userHasPendingOnboarding } from "@/lib/utils";
import { Sidebar } from "./Sidebar";
import { MainLayoutSkeleton } from "./MainLayoutSkeleton";
import { NotificationPopover } from "@/components/notifications/NotificationPopover";
import { ImpersonateIndicator } from "@/components/ui/ImpersonateBanner";
import { GlobalSearchProvider, useGlobalSearchModal } from "@/context/GlobalSearchContext";
import { GlobalSearchDialog } from "@/components/search/GlobalSearchDialog";
import { AdminActiveUsersStrip } from "@/components/users/AdminActiveUsersStrip";
import StandardsGates from "@/components/standards/StandardsGates";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { WorkspaceLaunchSkeleton } from "@/components/onboarding/WorkspaceLaunchSkeleton";
import { SeasonalGreetingStrip } from "@/components/seasonal/SeasonalGreetingStrip";
import { useSeasonal } from "@/components/seasonal/SeasonalContext";

// Non-critical widgets: loaded in separate chunks so they never block first paint.
const FirebaseListener = lazy(() => import("../messaging/FirebaseListener"));
const AnnouncementPopup = lazy(() => import("../ui/AnnouncementPopup"));
const FeedbackWidget = lazy(() => import("../feedback/FeedbackWidget"));
const OnboardingGuard = lazy(() => import("../onboarding/OnboardingGuard"));
const GoogleConnectGate = lazy(() => import("../google/GoogleConnectGate"));
const CodoWelcomeDialog = lazy(() => import("../onboarding/CodoWelcomeDialog"));
const OnboardingVerificationBanner = lazy(
  () => import("../onboarding/OnboardingVerificationBanner")
);
const BugBotFab = lazy(() =>
  import("@/components/bugbot/BugBotFab").then((m) => ({ default: m.BugBotFab }))
);
const ReportBugFab = lazy(() =>
  import("@/components/bugs/ReportBugFab").then((m) => ({ default: m.ReportBugFab }))
);

interface MainLayoutProps {
  children: ReactNode;
}

const MobileTopBar = memo(function MobileTopBar({
  onOpenSidebar,
}: {
  onOpenSidebar: () => void;
}) {
  const { setOpen: setSearchOpen } = useGlobalSearchModal();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    window.location.reload();
  };

  return (
    <div className="lg:hidden flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 sm:py-3 border-b bg-background/95 backdrop-blur-sm sticky top-0 z-40 pt-[calc(0.625rem+env(safe-area-inset-top))]">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <Button
          variant="ghost"
          size="icon"
          onClick={onOpenSidebar}
          aria-label="Open sidebar"
          className="h-9 w-9 shrink-0 hover:bg-accent/80"
        >
          <Menu className="h-5 w-5" />
        </Button>
        <BrandLogo seasonal className="h-7 w-[8.5rem]" />
      </div>

      <div className="flex items-center gap-0.5 shrink-0">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setSearchOpen(true)}
          className="h-9 w-9 text-muted-foreground hover:text-foreground hover:bg-accent/80"
          aria-label="Search"
          title="Search"
        >
          <Search className="h-5 w-5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="h-9 w-9 text-muted-foreground hover:text-foreground hover:bg-accent/80"
          aria-label="Refresh page"
          title="Refresh"
        >
          <RefreshCw className={cn("h-5 w-5", isRefreshing && "animate-spin")} />
        </Button>
        <ImpersonateIndicator />
        <NotificationPopover />
      </div>
    </div>
  );
});

/** Holds the holiday strip with its own bottom gap so page content below never needs to know about it. */
function SeasonalGreetingSlot({ firstName }: { firstName: string }) {
  const { phase, decorationsVisible } = useSeasonal();
  if (!phase || !decorationsVisible) return null;
  return (
    <div className="pb-4 sm:pb-6">
      <SeasonalGreetingStrip firstName={firstName} />
    </div>
  );
}

const LayoutFooter = memo(function LayoutFooter({ role }: { role: string }) {
  return (
    <footer className="max-w-7xl mx-auto w-full min-w-0 mt-8 mb-8 border-t pt-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
      <div className="grid grid-cols-1 sm:grid-cols-3 items-center gap-3 text-xs text-muted-foreground">
        <p className="order-2 sm:order-none justify-self-center sm:justify-self-start text-center sm:text-left">
          © {new Date().getFullYear()} BugRicer. All rights reserved.
        </p>
        <div className="order-3 sm:order-none justify-self-center flex items-center gap-3 flex-wrap justify-center">
          <Link
            to={`/${role}/help`}
            className="hover:text-foreground transition-colors"
            aria-label="Help center"
          >
            Help Center
          </Link>
          <span className="hidden sm:inline text-border">|</span>
          <a
            href="mailto:support@bugricer.com"
            className="hover:text-foreground transition-colors"
            aria-label="Contact support"
          >
            support@bugricer.com
          </a>
          <span className="hidden sm:inline text-border">|</span>
          <a
            href="https://bugricer.com"
            target="_blank"
            rel="noreferrer"
            className="hover:text-foreground transition-colors"
            aria-label="Visit website"
          >
            bugricer.com
          </a>
        </div>
        <p className="order-1 sm:order-none justify-self-center sm:justify-self-end text-center sm:text-right text-[11px] text-muted-foreground/80">
          Built with care for testers & developers
        </p>
      </div>
    </footer>
  );
});

export const MainLayout = ({ children }: MainLayoutProps) => {
  const { currentUser, isLoading } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  /** BugMessage: fill viewport; scroll only inside chat panes (not the app shell). */
  const isMessagesPage = /\/messages\/?$/.test(pathname);
  const isUsersListPage = /\/users\/?$/.test(pathname);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Mount the mobile drawer (and its Sidebar with permission fetches) only after first open.
  const [drawerMounted, setDrawerMounted] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);

  // `inert` (not aria-hidden) so a focused link inside the closed drawer is released
  // instead of being hidden from assistive tech. React 18 has no `inert` prop.
  useEffect(() => {
    if (drawerRef.current) {
      drawerRef.current.inert = !sidebarOpen;
    }
  }, [sidebarOpen, drawerMounted]);

  const openSidebar = () => {
    setDrawerMounted(true);
    setSidebarOpen(true);
  };

  useEffect(() => {
    if (!isLoading && !currentUser) {
      navigate("/login", { replace: true });
    }
  }, [currentUser, isLoading, navigate]);

  // Close the drawer automatically when navigating
  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  if (isLoading) {
    return <MainLayoutSkeleton />;
  }

  if (!currentUser) {
    return null;
  }

  const role = getEffectiveRole(currentUser);

  // Why: Pending employees can only use the mandatory wizard, so don't mount the
  // dashboard, sidebar or widgets behind it — that avoided work is what used to
  // flash on screen (and fire API calls) before the wizard opened.
  if (userHasPendingOnboarding(currentUser)) {
    return (
      <>
        <div className="pointer-events-none" aria-hidden="true">
          <MainLayoutSkeleton />
        </div>
        <Suspense fallback={<WorkspaceLaunchSkeleton />}>
          <OnboardingGuard />
        </Suspense>
      </>
    );
  }

  return (
    <GlobalSearchProvider onCloseSidebar={() => setSidebarOpen(false)}>
      <div className="flex h-screen supports-[height:100dvh]:h-[100dvh] min-w-0 overflow-hidden bg-background">
        {/* Sidebar for desktop */}
        <aside className="hidden lg:block w-64 xl:w-72 shrink-0 min-w-0 h-full overflow-visible">
          <Sidebar />
        </aside>

        {/* Sidebar drawer for mobile/tablet — mounted lazily on first open */}
        {drawerMounted && (
          <div
            ref={drawerRef}
            className={cn(
              "fixed inset-0 z-50 transition-opacity duration-300 ease-in-out lg:hidden",
              sidebarOpen
                ? "opacity-100 pointer-events-auto"
                : "opacity-0 pointer-events-none"
            )}
            onClick={() => setSidebarOpen(false)}
            aria-label="Sidebar overlay"
          >
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/50" />

            {/* Sidebar */}
            <div
              className={cn(
                "absolute left-0 top-0 h-full w-80 max-w-[85vw] bg-card shadow-2xl transition-transform duration-300 ease-in-out will-change-transform",
                sidebarOpen ? "translate-x-0" : "-translate-x-full"
              )}
              onClick={(e) => e.stopPropagation()}
            >
              <Sidebar closeSidebar={() => setSidebarOpen(false)} />
            </div>
          </div>
        )}

        {/* Main content */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Top bar with menu button on mobile/tablet */}
          <MobileTopBar onOpenSidebar={openSidebar} />

          <Suspense fallback={null}>
            <OnboardingVerificationBanner />
          </Suspense>

          {role === "admin" && isUsersListPage ? <AdminActiveUsersStrip /> : null}

          {/* Main content area */}
          <main
            className={cn(
              "flex-1 min-w-0 min-h-0 bg-background",
              isMessagesPage
                ? "overflow-hidden flex flex-col"
                : "overflow-y-auto overflow-x-hidden custom-scrollbar"
            )}
          >
            {isMessagesPage ? (
              <div className="flex-1 min-h-0 overflow-hidden flex flex-col w-full max-w-full">
                {children}
              </div>
            ) : (
              <div className="min-w-0 w-full px-3 py-4 sm:px-4 md:px-6 lg:px-8">
                <div className="mx-auto w-full min-w-0 max-w-7xl">
                  <SeasonalGreetingSlot
                    firstName={(currentUser.name || currentUser.username || "").trim().split(/\s+/)[0] || ""}
                  />
                  {children}
                </div>
                <LayoutFooter role={currentUser.role} />
              </div>
            )}
          </main>
        </div>
      </div>
      <GlobalSearchDialog />
      <StandardsGates />
      <Suspense fallback={null}>
        <GoogleConnectGate />
        <FirebaseListener />
        <OnboardingGuard />
        <CodoWelcomeDialog />
        <AnnouncementPopup />
        <FeedbackWidget />
        <BugBotFab />
        <ReportBugFab />
      </Suspense>
    </GlobalSearchProvider>
  );
};
