import ProtectedRoute from "@/components/auth/ProtectedRoute";
import { GoogleOAuthGate } from "@/components/auth/GoogleOAuthGate";
import { PageSkeleton } from "@/components/layout/MainLayoutSkeleton";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/context/AuthContext";
import Home from "@/pages/Home";
import { lazy, Suspense } from "react";
import { Navigate, Outlet, Route, Routes, useParams, useLocation } from "react-router-dom";
import { HelpSupportRoute, HelpArticleRoute } from "@/pages/help/HelpRoutes";
import { WhatsNewRoute } from "@/pages/whats-new/WhatsNewRoute";
import { getEffectiveRole } from "@/lib/utils";
import { WorkforceRoute } from "@/components/routes/WorkforceRoute";
import { SuperAdminRoute } from "@/components/routes/SuperAdminRoute";

const APP_ROLES = new Set(["admin", "developer", "tester", "user", "creator"]);
const CODO_STANDARDS_DENIED =
  "BugRicer Rules, Compliance and Cursor Tips are for the CODO team only.";

/**
 * Why: Role-prefixed routes must exist while logged out so ProtectedRoute can
 * store the deep link and send users to /login instead of showing 404.
 */
function RoleAlignedLayout() {
  const { role: urlRole } = useParams<{ role: string }>();
  const { currentUser } = useAuth();
  const location = useLocation();

  if (!urlRole || !APP_ROLES.has(urlRole)) {
    return (
      <Suspense fallback={<SkeletonFallback />}>
        <NotFound />
      </Suspense>
    );
  }

  const effectiveRole = getEffectiveRole(currentUser || {});
  if (currentUser && effectiveRole !== urlRole) {
    const suffix = location.pathname.replace(`/${urlRole}`, "") || "/dashboard";
    return (
      <Navigate
        to={`/${effectiveRole}${suffix}${location.search}`}
        replace
      />
    );
  }

  return (
    <Suspense fallback={<SkeletonFallback />}>
      <Outlet />
    </Suspense>
  );
}

// Shared page skeleton (mirrors real page geometry — header, toolbar, stats, cards)
const SkeletonFallback = () => <PageSkeleton />;

const MeetLobby = lazy(() => import("@/pages/MeetLobby"));
const MeetRoom = lazy(() => import("@/pages/MeetRoom"));
// Why: keep / cold-load lean — Login alone is a large unused chunk on the landing page
const Login = lazy(() => import("@/pages/Login"));
const ResetPassword = lazy(() => import("@/pages/ResetPassword"));
const NotFound = lazy(() => import("@/pages/NotFound"));
const PrivacyPolicy = lazy(() => import("@/pages/PrivacyPolicy"));
const PublicAttachmentPage = lazy(() => import("@/pages/PublicAttachmentPage"));
const PublicAppPublishingPage = lazy(() => import("@/pages/PublicAppPublishingPage"));
const PublicExperienceCertificatePage = lazy(
  () => import("@/pages/PublicExperienceCertificatePage")
);
const TermsOfUse = lazy(() => import("@/pages/TermsOfUse"));

// New layout for role-based routes
const ProtectedRoleLayout = () => (
  <ProtectedRoute>
    <RoleAlignedLayout />
  </ProtectedRoute>
);

// Lazy loaded pages
const Projects = lazy(() => import("@/pages/Projects"));
const ProjectDetails = lazy(() => import("@/pages/ProjectDetails"));
const NewProject = lazy(() => import("@/pages/NewProject"));
const EditProject = lazy(() => import("@/pages/EditProject"));
const ProjectAppForm = lazy(() => import("@/pages/ProjectAppForm"));
const ProjectCompliance = lazy(() => import("@/pages/ProjectCompliance"));
const ComplianceOverview = lazy(() => import("@/pages/ComplianceOverview"));
const Bugs = lazy(() => import("@/pages/Bugs"));
const BugDetails = lazy(() => import("@/pages/BugDetails"));
const BugDetailsDiagnostic = lazy(() => 
  import("@/pages/BugDetailsDiagnostic").catch((error) => {
    console.error('Failed to load BugDetailsDiagnostic component:', error);
    // Return a fallback component
    return {
      default: () => (
        <div className="min-h-screen flex items-center justify-center bg-background p-6">
          <Card className="max-w-md w-full">
            <CardHeader>
              <CardTitle>Diagnostic Page Loading Error</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-muted-foreground">
                Failed to load diagnostic component. This usually happens due to network issues or cached files.
              </p>
              <Button onClick={() => window.location.reload()} className="w-full">
                Reload Page
              </Button>
              <Button 
                onClick={async () => {
                  if ('caches' in window) {
                    const cacheNames = await caches.keys();
                    await Promise.all(cacheNames.map(name => caches.delete(name)));
                  }
                  window.location.reload();
                }}
                variant="outline"
                className="w-full"
              >
                Clear Cache & Reload
              </Button>
            </CardContent>
          </Card>
        </div>
      )
    };
  })
);
const NewBug = lazy(() => import("@/pages/NewBug"));
const TesterReportBug = lazy(() => import("@/pages/TesterReportBug"));
const Activity = lazy(() => import("@/pages/Activity"));
const Users = lazy(() => import("@/pages/Users"));
const Clients = lazy(() => import("@/pages/Clients"));
const ClientDetails = lazy(() => import("@/pages/ClientDetails"));
const ClientFormPage = lazy(() => import("@/pages/ClientFormPage"));
const Settings = lazy(() => import("@/pages/Settings"));
const BugBackup = lazy(() => import("@/pages/BugBackup"));
const AdminRecycleBin = lazy(() => import("@/pages/AdminRecycleBin"));
const BugRecruitment = lazy(() => import("@/pages/BugRecruitment"));
const BugCreative = lazy(() => import("@/pages/BugCreative"));
const BugAssets = lazy(() => import("@/pages/BugAssets"));
const BugAssetDomainDetail = lazy(() => import("@/pages/BugAssetDomainDetail"));
const BugAssetNodeDetail = lazy(() => import("@/pages/BugAssetNodeDetail"));
const BugAssetHardwareDetail = lazy(() => import("@/pages/BugAssetHardwareDetail"));
const BugAssetToolDetail = lazy(() => import("@/pages/BugAssetToolDetail"));
const BugDates = lazy(() => import("@/pages/BugDates"));
const Profile = lazy(() => import("@/pages/Profile"));
const Reports = lazy(() => import("@/pages/Reports"));
const Fixes = lazy(() => import("@/pages/Fixes"));
const Retests = lazy(() => import("@/pages/Retests"));
const Messages = lazy(() => import("@/pages/Messages"));
const FixBug = lazy(() => import("@/pages/FixBug"));
const EditBug = lazy(() => import("@/pages/EditBug"));
const Updates = lazy(() => import("@/pages/Updates"));
const NewUpdate = lazy(() => import("@/pages/NewUpdate"));
const UpdateDetails = lazy(() => import("@/pages/UpdateDetails"));
const EditUpdate = lazy(() => import("@/pages/EditUpdate"));
const DocumentPreviewPage = lazy(() => import("@/pages/DocumentPreviewPage"));
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const WhatsAppMessages = lazy(() => import("@/pages/WhatsAppMessages"));
const MyTasks = lazy(() => 
  import("@/pages/MyTasks").catch((error) => {
    console.error('Failed to load MyTasks component:', error);
    // Return a fallback component with better error handling
    return {
      default: () => (
        <div className="min-h-screen flex items-center justify-center bg-background">
          <div className="max-w-md w-full mx-4">
            <div className="bg-card border border-border rounded-lg p-6 shadow-lg text-center">
              <div className="mb-4">
                <div className="w-16 h-16 mx-auto bg-destructive/10 rounded-full flex items-center justify-center mb-4">
                  <svg className="w-8 h-8 text-destructive" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.268 19.5c-.77.833.192 2.5 1.732 2.5z" />
                  </svg>
                </div>
                <h2 className="text-xl font-semibold text-foreground mb-2">Loading Error</h2>
                <p className="text-muted-foreground mb-4">
                  Failed to load MyTasks component. This usually happens due to network issues or cached files.
                </p>
              </div>
              <div className="space-y-3">
                <button 
                  onClick={() => window.location.reload()} 
                  className="w-full px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors"
                >
                  Retry Loading
                </button>
                <button 
                  onClick={async () => {
                    // Clear caches and reload
                    if ('caches' in window) {
                      const cacheNames = await caches.keys();
                      await Promise.all(cacheNames.map(name => caches.delete(name)));
                    }
                    window.location.reload();
                  }}
                  className="w-full px-4 py-2 bg-secondary text-secondary-foreground rounded-md hover:bg-secondary/90 transition-colors"
                >
                  Clear Cache & Retry
                </button>
              </div>
            </div>
          </div>
        </div>
      )
    };
  })
);
const DailyUpdate = lazy(() => import("@/pages/DailyUpdate"));
const WeeklyReports = lazy(() => import("@/pages/WeeklyReports"));
const PayVerify = lazy(() => import("@/pages/PayVerify"));
const AdminOvertimeRequests = lazy(() => import("@/pages/AdminOvertimeRequests"));
const AdminOvertimeUserDetail = lazy(() => import("@/pages/AdminOvertimeUserDetail"));
const AdminAddWorkHours = lazy(() => import("@/pages/AdminAddWorkHours"));
const DailyWorkUpdate = lazy(() => import("@/pages/DailyWorkUpdate"));
const LeaveRequests = lazy(() => import("@/pages/LeaveRequests"));
const AdminLeaveRequests = lazy(() => import("@/pages/AdminLeaveRequests"));
const AdminLeaveUserDetail = lazy(() => import("@/pages/AdminLeaveUserDetail"));
const AdminOfficialLeave = lazy(() => import("@/pages/AdminOfficialLeave"));
const AdminOfficialLeaveBatch = lazy(() => import("@/pages/AdminOfficialLeaveBatch"));
const AdminAttendanceExceptions = lazy(() => import("@/pages/AdminAttendanceExceptions"));
const AdminAttendanceExceptionUserDetail = lazy(() => import("@/pages/AdminAttendanceExceptionUserDetail"));
const FeedbackStats = lazy(() => import("@/pages/FeedbackStats"));
const PerformanceReviews = lazy(() => import("@/pages/PerformanceReviews"));
const PerformanceReviewForm = lazy(() => import("@/pages/PerformanceReviewForm"));
const PerformanceReviewTemplate = lazy(() => import("@/pages/PerformanceReviewTemplate"));
const CommonBugs = lazy(() => import("@/pages/CommonBugs"));
const CommonCodoRules = lazy(() => import("@/pages/CommonCodoRules"));
const CursorTips = lazy(() => import("@/pages/CursorTips"));
const DocsSetupSuccess = lazy(() => import("@/pages/DocsSetupSuccess"));
const DocsSetupError = lazy(() => import("@/pages/DocsSetupError"));
const BugDocsPage = lazy(() => import("@/pages/BugDocsPage"));
const BugSheetsPage = lazy(() => import("@/pages/BugSheetsPage"));
const ProjectDocumentsPage = lazy(() => import("@/pages/ProjectDocumentsPage"));
const UserPermissions = lazy(() => import("@/pages/UserPermissions"));
const Notifications = lazy(() => import("@/pages/Notifications"));
const UserDetails = lazy(() => import("@/pages/UserDetails"));
const UserWorkStatsPeriod = lazy(() => import("@/pages/UserWorkStatsPeriod"));
const AdminPushCoverage = lazy(() => import("@/pages/AdminPushCoverage"));
const Shorts = lazy(() => import("@/pages/Shorts"));
const RoleDashboard = lazy(() => import("@/pages/RoleDashboard"));

/** All roles land on their role dashboard (Ops for admin, personal for others). */
const RoleHomeRedirect = () => {
  return <Navigate to="dashboard" replace />;
};

// Component to handle role-neutral bug redirects
const BugRedirect = () => {
  const { bugId } = useParams();
  const { isAuthenticated, currentUser } = useAuth();
  const role = currentUser?.role;

  if (!isAuthenticated || !role) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={`/${role}/bugs/${bugId}`} replace />;
};

// Component to handle role-neutral update redirects
const UpdateRedirect = () => {
  const { updateId } = useParams();
  const { isAuthenticated, currentUser } = useAuth();
  const role = currentUser?.role;

  if (!isAuthenticated || !role) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={`/${role}/updates/${updateId}`} replace />;
};

// Component to handle role-neutral project redirects
const ProjectRedirect = () => {
  const { projectId } = useParams();
  const { isAuthenticated, currentUser } = useAuth();
  const role = currentUser?.role;

  if (!isAuthenticated || !role) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={`/${role}/projects/${projectId}`} replace />;
};

/** Redirect push/deep links like /messages → /{role}/messages */
const RolePathRedirect = ({ suffix }: { suffix: string }) => {
  const params = useParams();
  const location = useLocation();
  const { isAuthenticated, currentUser, storeIntendedDestination } = useAuth();
  const role = currentUser ? getEffectiveRole(currentUser) : '';

  let path = suffix;
  Object.entries(params).forEach(([key, value]) => {
    if (value) {
      path = path.replace(`:${key}`, value);
    }
  });

  const normalizedPath = `/${path.replace(/^\//, "")}`;
  const search = location.search || "";
  const roleNeutralPath = `${normalizedPath}${search}`;

  if (!isAuthenticated || !role) {
    storeIntendedDestination(roleNeutralPath);
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={`/${role}/${path.replace(/^\//, "")}${search}`} replace />;
};

const RouteConfig = () => {
  const { isLoading } = useAuth();

  if (isLoading) {
    return <SkeletonFallback />;
  }

  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/home" element={<Home />} />
      <Route
        path="/login"
        element={
          <Suspense fallback={<SkeletonFallback />}>
            <GoogleOAuthGate>
              <Login />
            </GoogleOAuthGate>
          </Suspense>
        }
      />
      <Route
        path="/reset-password"
        element={
          <Suspense fallback={<SkeletonFallback />}>
            <ResetPassword />
          </Suspense>
        }
      />
      <Route
        path="/share/:token"
        element={
          <Suspense fallback={<SkeletonFallback />}>
            <PublicAttachmentPage />
          </Suspense>
        }
      />
      <Route
        path="/verify/certificate/:token"
        element={
          <Suspense fallback={<SkeletonFallback />}>
            <PublicExperienceCertificatePage />
          </Suspense>
        }
      />
      <Route
        path="/app-publish/:token"
        element={
          <Suspense fallback={<SkeletonFallback />}>
            <PublicAppPublishingPage />
          </Suspense>
        }
      />
      <Route
        path="/privacy-policy"
        element={
          <Suspense fallback={<SkeletonFallback />}>
            <PrivacyPolicy />
          </Suspense>
        }
      />
      <Route
        path="/terms-of-use"
        element={
          <Suspense fallback={<SkeletonFallback />}>
            <TermsOfUse />
          </Suspense>
        }
      />

      {/* Google Docs OAuth callback routes */}
      <Route
        path="/docs-setup-success"
        element={
          <Suspense fallback={<SkeletonFallback />}>
            <DocsSetupSuccess />
          </Suspense>
        }
      />
      <Route
        path="/docs-setup-error"
        element={
          <Suspense fallback={<SkeletonFallback />}>
            <DocsSetupError />
          </Suspense>
        }
      />

      {/* Dashboard route - accessible via token */}
      <Route
        path="/dashboard"
        element={
          <Suspense fallback={<SkeletonFallback />}>
            <Dashboard />
          </Suspense>
        }
      />

      {/* Role-neutral deep links for push notifications */}
      <Route path="/bugs/new" element={<RolePathRedirect suffix="bugs/new" />} />
      <Route path="/bugs/report" element={<RolePathRedirect suffix="bugs/report" />} />
      <Route path="/bugs/:bugId" element={<BugRedirect />} />
      <Route path="/retests" element={<RolePathRedirect suffix="retests" />} />
      <Route path="/updates/:updateId" element={<UpdateRedirect />} />
      <Route path="/projects/:projectId" element={<ProjectRedirect />} />
      <Route path="/tasks/:taskId" element={<RolePathRedirect suffix="my-tasks" />} />
      <Route path="/my-tasks" element={<RolePathRedirect suffix="my-tasks" />} />
      <Route path="/meet" element={<RolePathRedirect suffix="meet" />} />
      <Route path="/meet/:code" element={<RolePathRedirect suffix="meet/:code" />} />
      <Route path="/bugdocs" element={<RolePathRedirect suffix="bugdocs" />} />
      <Route path="/bugdocs/project/:projectId" element={<RolePathRedirect suffix="bugdocs/project/:projectId" />} />
      <Route path="/bugsheets" element={<RolePathRedirect suffix="bugsheets" />} />
      <Route path="/bugsheets/project/:projectId" element={<RolePathRedirect suffix="bugsheets/project/:projectId" />} />
      <Route path="/messages" element={<RolePathRedirect suffix="messages" />} />
      <Route path="/notifications" element={<RolePathRedirect suffix="notifications" />} />
      <Route path="/daily-work-update" element={<RolePathRedirect suffix="daily-work-update" />} />
      <Route path="/weekly-report" element={<RolePathRedirect suffix="weekly-report" />} />
      <Route path="/pay-verify" element={<RolePathRedirect suffix="pay-verify" />} />
      <Route path="/overtime-requests" element={<RolePathRedirect suffix="overtime-requests" />} />
      <Route path="/leave" element={<RolePathRedirect suffix="leave" />} />
      <Route path="/leave-requests" element={<RolePathRedirect suffix="leave-requests" />} />
      <Route path="/official-leave" element={<RolePathRedirect suffix="official-leave" />} />
      <Route path="/attendance-exceptions" element={<RolePathRedirect suffix="attendance-exceptions" />} />
      <Route path="/feedback-stats" element={<RolePathRedirect suffix="feedback-stats" />} />
      <Route path="/performance-reviews/template" element={<RolePathRedirect suffix="performance-reviews/template" />} />
      <Route path="/performance-reviews/new" element={<RolePathRedirect suffix="performance-reviews/new" />} />
      <Route path="/performance-reviews/:id/edit" element={<RolePathRedirect suffix="performance-reviews/:id/edit" />} />
      <Route path="/performance-reviews" element={<RolePathRedirect suffix="performance-reviews" />} />
      <Route path="/push-coverage" element={<RolePathRedirect suffix="push-coverage" />} />
      <Route path="/shorts/:shortId" element={<RolePathRedirect suffix="shorts/:shortId" />} />
      <Route path="/shorts" element={<RolePathRedirect suffix="shorts" />} />
      <Route path="/common-bugs" element={<RolePathRedirect suffix="common-bugs" />} />
      <Route path="/common-codo" element={<RolePathRedirect suffix="common-codo" />} />
      <Route path="/cursor-tips" element={<RolePathRedirect suffix="cursor-tips" />} />
      <Route path="/users/:userId" element={<RolePathRedirect suffix="users/:userId" />} />
      <Route path="/users" element={<RolePathRedirect suffix="users" />} />
      <Route path="/clients/:clientId/edit" element={<RolePathRedirect suffix="clients/:clientId/edit" />} />
      <Route path="/clients/new" element={<RolePathRedirect suffix="clients/new" />} />
      <Route path="/clients/:clientId" element={<RolePathRedirect suffix="clients/:clientId" />} />
      <Route path="/clients" element={<RolePathRedirect suffix="clients" />} />
      <Route path="/recycle-bin" element={<RolePathRedirect suffix="recycle-bin" />} />
      <Route path="/bug-recruitment" element={<RolePathRedirect suffix="bug-recruitment" />} />
      <Route path="/bugcreative" element={<RolePathRedirect suffix="bugcreative" />} />
      <Route path="/bugassets/domains/:domainId" element={<RolePathRedirect suffix="bugassets/domains/:domainId" />} />
      <Route path="/bugassets/hardware/:hardwareId" element={<RolePathRedirect suffix="bugassets/hardware/:hardwareId" />} />
      <Route path="/bugassets/tools/:toolId" element={<RolePathRedirect suffix="bugassets/tools/:toolId" />} />
      <Route path="/bugassets/:kind/:nodeId" element={<RolePathRedirect suffix="bugassets/:kind/:nodeId" />} />
      <Route path="/bugassets" element={<RolePathRedirect suffix="bugassets" />} />
      <Route path="/bugdates" element={<RolePathRedirect suffix="bugdates" />} />
      <Route path="/updates" element={<RolePathRedirect suffix="updates" />} />
      <Route path="/projects" element={<RolePathRedirect suffix="projects" />} />
      <Route path="/compliance" element={<RolePathRedirect suffix="compliance" />} />
      <Route path="/document" element={<RolePathRedirect suffix="document" />} />
      <Route path="/help/:articleId" element={<RolePathRedirect suffix="help/:articleId" />} />
      <Route path="/help" element={<RolePathRedirect suffix="help" />} />
      <Route path="/whats-new" element={<RolePathRedirect suffix="whats-new" />} />

      {/* Protected Routes with role prefix — always registered so logout deep links redirect to login */}
      <Route path="/:role" element={<ProtectedRoleLayout />}>
          <Route path="dashboard" element={<RoleDashboard />} />
          <Route path="projects" element={<Projects />} />
          <Route element={<WorkforceRoute deniedDescription={CODO_STANDARDS_DENIED} />}>
            <Route path="compliance" element={<ComplianceOverview />} />
            <Route path="projects/:projectId/compliance" element={<ProjectCompliance />} />
          </Route>
          {/* Per-user standards mode gates these (client testers default to hidden). */}
          <Route path="common-codo" element={<CommonCodoRules />} />
          <Route path="cursor-tips" element={<CursorTips />} />
          <Route path="projects/new" element={<NewProject />} />
          <Route path="projects/:projectId/edit" element={<EditProject />} />
          <Route path="projects/:projectId/app-form" element={<ProjectAppForm />} />
          <Route path="projects/:projectId" element={<ProjectDetails />} />
          <Route path="document" element={<DocumentPreviewPage />} />
          <Route path="bugs" element={<Bugs />} />
          <Route path="retests" element={<Retests />} />
          <Route path="bugs/new" element={<NewBug />} />
          <Route path="bugs/report" element={<TesterReportBug />} />
          {/* More specific routes must come BEFORE the general bugs/:bugId route */}
          <Route path="bugs/:bugId/diagnostic" element={<BugDetailsDiagnostic />} />
          <Route path="bugs/:bugId/fix" element={<FixBug />} />
          <Route path="bugs/:bugId/edit" element={<EditBug />} />
          <Route path="bugs/:bugId" element={<BugDetails />} />
          <Route path="activity" element={<Activity />} />
          {/* Why: Ops dashboard deep-links work-stats for regular Admins; Users CRM is Super Admin. */}
          <Route path="users/:userId/work-stats/:periodStart" element={<UserWorkStatsPeriod />} />
          <Route element={<SuperAdminRoute />}>
            <Route path="users" element={<Users />} />
            <Route path="users/:userId" element={<UserDetails />} />
            <Route path="users/:userId/add-hours" element={<AdminAddWorkHours />} />
            <Route path="users/:userId/permissions" element={<UserPermissions />} />
            <Route path="clients" element={<Clients />} />
            <Route path="clients/new" element={<ClientFormPage />} />
            <Route path="clients/:clientId/edit" element={<ClientFormPage />} />
            <Route path="clients/:clientId" element={<ClientDetails />} />
            <Route path="settings" element={<Settings />} />
            <Route path="bugbackup" element={<BugBackup />} />
            <Route path="recycle-bin" element={<AdminRecycleBin />} />
            <Route path="overtime-requests/:userId/add-hours" element={<AdminAddWorkHours />} />
            <Route path="overtime-requests/:userId" element={<AdminOvertimeUserDetail />} />
            <Route path="overtime-requests" element={<AdminOvertimeRequests />} />
            <Route path="official-leave/batch" element={<AdminOfficialLeaveBatch />} />
            <Route path="official-leave" element={<AdminOfficialLeave />} />
          </Route>
          <Route path="fixes" element={<Fixes />} />
          <Route path="bug-recruitment" element={<BugRecruitment />} />
          <Route path="bugcreative" element={<BugCreative />} />
          <Route path="bugassets/domains/:domainId" element={<BugAssetDomainDetail />} />
          <Route path="bugassets/hardware/:hardwareId" element={<BugAssetHardwareDetail />} />
          <Route path="bugassets/tools/:toolId" element={<BugAssetToolDetail />} />
          <Route path="bugassets/:kind/:nodeId" element={<BugAssetNodeDetail />} />
          <Route path="bugassets" element={<BugAssets />} />
          <Route path="bugdates" element={<BugDates />} />
          <Route path="profile" element={<Profile />} />
          <Route path="reports" element={<Reports />} />
          <Route path="messages" element={<Messages />} />
          <Route path="new-update" element={<NewUpdate />} />
          <Route path="updates" element={<Updates />} />
          <Route path="updates/:updateId" element={<UpdateDetails />} />
          <Route path="updates/:updateId/edit" element={<EditUpdate />} />
          <Route path="whatsapp-messages" element={<WhatsAppMessages />} />
          <Route path="meet" element={<MeetLobby />} />
          <Route path="meet/:code" element={<MeetRoom />} />
          <Route path="my-tasks" element={<MyTasks />} />
          <Route element={<WorkforceRoute />}>
            <Route path="daily-update" element={<DailyUpdate />} />
            <Route path="weekly-report" element={<WeeklyReports />} />
            <Route path="pay-verify" element={<PayVerify />} />
            <Route path="daily-work-update" element={<DailyWorkUpdate />} />
            <Route path="leave" element={<LeaveRequests />} />
          </Route>
          <Route path="leave-requests/:userId" element={<AdminLeaveUserDetail />} />
          <Route path="leave-requests" element={<AdminLeaveRequests />} />
          <Route path="attendance-exceptions/:userId" element={<AdminAttendanceExceptionUserDetail />} />
          <Route path="attendance-exceptions" element={<AdminAttendanceExceptions />} />
          <Route path="feedback-stats" element={<FeedbackStats />} />
          <Route path="performance-reviews/template" element={<PerformanceReviewTemplate />} />
          <Route path="performance-reviews/new" element={<PerformanceReviewForm />} />
          <Route path="performance-reviews/:id/edit" element={<PerformanceReviewForm />} />
          <Route path="performance-reviews" element={<PerformanceReviews />} />
          <Route path="common-bugs" element={<CommonBugs />} />
          <Route path="bugdocs" element={<BugDocsPage />} />
          <Route path="bugdocs/project/:projectId" element={<ProjectDocumentsPage />} />
          <Route path="bugsheets" element={<BugSheetsPage />} />
          <Route path="bugsheets/project/:projectId" element={<ProjectDocumentsPage />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="push-coverage" element={<AdminPushCoverage />} />
          <Route path="shorts/:shortId" element={<Shorts />} />
          <Route path="shorts" element={<Shorts />} />
          <Route path="help" element={<HelpSupportRoute />} />
          <Route path="help/:articleId" element={<HelpArticleRoute />} />
          <Route path="whats-new" element={<WhatsNewRoute />} />
          {/* Admin → ops dashboard; others → projects */}
          <Route index element={<RoleHomeRedirect />} />
      </Route>

      <Route
        path="*"
        element={
          <Suspense fallback={<SkeletonFallback />}>
            <NotFound />
          </Suspense>
        }
      />
    </Routes>
  );
};

export default RouteConfig;
