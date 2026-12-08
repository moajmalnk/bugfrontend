import {
  ListPageHeader,
  ListPageShell,
  ListPageTabTrigger,
  ListPageTabsShell,
  LIST_TABS_CONTENT,
} from "@/components/layout/list-page";
import { ItemsPerPageSelect } from "@/components/pagination/ItemsPerPageSelect";
import { PageJumpSelect } from "@/components/pagination/PageJumpSelect";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { toast, useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/context/AuthContext";
import { useUndoDelete } from "@/hooks/useUndoDelete";
import { ENV } from "@/lib/env";
import {
  CompliancePipelineStage,
  getPipelineStageLabel,
  isCompliancePipelineSatisfied,
} from "@/lib/codo/complianceRules";
import { formatLocalDate } from "@/lib/utils/dateUtils";
import { canAccessCodoStandards, canReportBug, cn } from "@/lib/utils";
import {
  computeProjectDurationDays,
  deadlineTimerToneClass,
  formatProjectDate,
  isProjectInSidebarCatalog,
  formatProjectDateTime,
  formatProjectHoursDisplay,
  formatProjectTime,
  getDeadlineTimerReminder,
  getProjectStatusLabel,
  isProjectComplianceRequired,
  parseProjectCategories,
  parseProjectPlatforms,
  projectIsAmc,
  PROJECT_CATEGORY_OPTIONS,
  PROJECT_PLATFORM_OPTIONS,
  sortProjectsByWorkload,
} from "@/lib/utils/projectUtils";
import { notifyAdminNavCountsChanged } from "@/services/adminNavCountsService";
import { Project, projectService } from "@/services/projectService";
import { complianceService } from "@/services/complianceService";
import { userService } from "@/services/userService";
import { type ProjectWhatsAppShareData } from "@/services/whatsappService";
import { ProjectCopyDialog } from "@/components/projects/ProjectCopyDialog";
import { ProjectPrintDialog } from "@/components/projects/ProjectPrintDialog";
import { useUrlDialogParam } from "@/hooks/useUrlDialogParam";
import { clientService } from "@/services/clientService";
import { Client } from "@/types";
import { useQuery } from "@tanstack/react-query";
import { sortNamedUsersActiveFirst } from "@/lib/utils/userSort";
import { motion } from "framer-motion";
import {
  AlertCircle,
  Bug,
  Calendar,
  Clock,
  Code,
  FolderKanban,
  Layers,
  Lock,
  Copy,
  Shield,
  ShieldCheck,
  TestTube,
  Timer,
  Trash2,
  Undo2,
  Users,
  Plus,
  Printer,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { UndoDeleteNotificationPortal } from "@/components/ui/UndoDeleteNotification";
import { Link, useSearchParams, useLocation } from "react-router-dom";
import { usePersistedFilters } from "@/hooks/usePersistedFilters";
import {
  useUrlPagination,
  useClampUrlPage,
  useResetUrlPageOnChange,
  listReturnState,
} from "@/hooks/useUrlPagination";
import { defaultListTab } from "@/lib/listTabDefaults";

function formatProjectPlatformsLabel(value?: string | null): string | null {
  const platforms = parseProjectPlatforms(value);
  if (platforms.length === 0) return null;
  return (
    PROJECT_PLATFORM_OPTIONS.filter((opt) => platforms.includes(opt.value))
      .map((opt) => opt.label)
      .join(", ") || null
  );
}

/** Compact date + time for project cards; empty when unset. */
function formatCardMilestone(value?: string | null): { date: string; time: string } {
  if (!value) return { date: "", time: "" };
  const date = formatProjectDate(value);
  if (date === "Not set") return { date: "", time: "" };
  const time = formatProjectTime(value);
  return { date, time: time === "Not set" ? "" : time };
}

function isDeadlineOverdue(
  deadline?: string | null,
  status?: string | null
): boolean {
  if (!deadline) return false;
  if (status === "completed" || status === "archived") return false;
  const ymd = deadline.slice(0, 10);
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(ymd) ? `${ymd}T00:00:00` : deadline);
  if (Number.isNaN(d.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return d.getTime() < today.getTime();
}

/**
 * Why: Match the project card Timeline block — Start / Deadline / Testing.
 * Empty or zero dates mean the card hides Timeline; those belong in "No dates".
 */
function hasProjectTimelineDates(project: {
  start_date?: string | null;
  deadline_date?: string | null;
  testing_start_date?: string | null;
  testing_end_date?: string | null;
}): boolean {
  const set = (value?: string | null) => {
    const raw = String(value || "").trim();
    if (!raw) return false;
    const ymd = raw.slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(ymd) && ymd !== "0000-00-00";
  };
  return (
    set(project.start_date) ||
    set(project.deadline_date) ||
    set(project.testing_end_date) ||
    set(project.testing_start_date)
  );
}

// Enhanced Professional Project Card Skeleton with animations
const ProjectCardSkeleton = ({ index = 0 }: { index?: number }) => (
  <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, delay: index * 0.1 }}
  >
    <Card className="group relative overflow-hidden rounded-2xl border border-gray-200/60 dark:border-gray-800/60 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm flex flex-col h-full shadow-sm transition-all duration-300 hover:shadow-2xl">
      {/* Animated gradient overlay */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-blue-50/40 via-transparent to-emerald-50/40 dark:from-blue-950/15 dark:via-transparent dark:to-emerald-950/15 opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
      
      {/* Header skeleton */}
      <CardHeader className="pb-2 p-4 sm:p-5">
        <div className="flex items-center justify-between mb-2">
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-4 w-20" />
        </div>
        <Skeleton className="h-6 sm:h-7 w-3/4 mb-2" />
        <Skeleton className="h-4 sm:h-5 w-full" />
        <Skeleton className="h-4 sm:h-5 w-2/3 mt-1" />
      </CardHeader>
      
      {/* Content skeleton */}
      <CardContent className="flex-1 flex flex-col justify-end px-4 sm:px-5">
        <div className="flex flex-col gap-3">
          {/* Bug stats skeleton */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-2">
            <div className="flex flex-col items-center justify-center p-2 sm:p-3 rounded-lg bg-blue-50/70 dark:bg-blue-900/20">
              <Skeleton className="h-3 w-8 mb-1" />
              <Skeleton className="h-5 w-6 mb-1" />
              <Skeleton className="h-3 w-10" />
            </div>
            <div className="flex flex-col items-center justify-center p-2 sm:p-3 rounded-lg bg-yellow-50/70 dark:bg-yellow-900/20">
              <Skeleton className="h-3 w-8 mb-1" />
              <Skeleton className="h-5 w-6 mb-1" />
              <Skeleton className="h-3 w-10" />
            </div>
            <div className="flex flex-col items-center justify-center p-2 sm:p-3 rounded-lg bg-green-50/70 dark:bg-green-900/20">
              <Skeleton className="h-3 w-8 mb-1" />
              <Skeleton className="h-5 w-6 mb-1" />
              <Skeleton className="h-3 w-10" />
            </div>
          </div>
          
          {/* Team stats skeleton */}
          <div className="flex items-center justify-between p-2 sm:p-3 rounded-lg bg-gray-50/70 dark:bg-gray-800/20">
            <div className="flex items-center">
              <Skeleton className="h-4 w-4 mr-2 rounded" />
              <Skeleton className="h-4 w-12" />
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <Skeleton className="h-4 w-4 rounded" />
              <Skeleton className="h-3 w-4" />
              <Skeleton className="h-4 w-4 rounded" />
              <Skeleton className="h-3 w-4" />
              <Skeleton className="h-4 w-4 rounded" />
              <Skeleton className="h-3 w-4" />
            </div>
          </div>
        </div>
      </CardContent>
      
      {/* Footer skeleton */}
      <CardFooter className="mt-auto p-4 sm:p-5">
        <div className="grid grid-cols-2 gap-2 w-full">
          <Skeleton className="h-11 rounded-xl" />
          <Skeleton className="h-11 rounded-xl" />
          <Skeleton className="h-11 rounded-xl" />
          <Skeleton className="h-11 rounded-xl" />
        </div>
      </CardFooter>
    </Card>
  </motion.div>
);

interface ProjectMemberCounts {
  total: number;
  developers: number;
  testers: number;
}

const Projects = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(false);
  
  // Use persisted filters hook
  const [filters, setFilter, clearFilters] = usePersistedFilters("projects", {
    searchQuery: "",
    // Why: Default catalog is Ongoing only; use "all" for every live status.
    statusFilter: "active",
    categoryFilter: "all",
    developerFilter: "all",
    testerFilter: "all",
    clientFilter: "all",
  });
  const searchQuery = filters.searchQuery || "";
  const statusFilter = filters.statusFilter || "active";
  const categoryFilter = filters.categoryFilter || "all";
  const developerFilter = filters.developerFilter || "all";
  const testerFilter = filters.testerFilter || "all";
  const clientFilter = filters.clientFilter || "all";
  
  const setSearchQuery = (value: string) => setFilter("searchQuery", value);
  const setStatusFilter = (value: string) => setFilter("statusFilter", value);
  const setCategoryFilter = (value: string) => setFilter("categoryFilter", value);
  const setDeveloperFilter = (value: string) => setFilter("developerFilter", value);
  const setTesterFilter = (value: string) => setFilter("testerFilter", value);
  const setClientFilter = (value: string) => setFilter("clientFilter", value);
  const [clientsList, setClientsList] = useState<Client[]>([]);
  const { currentUser } = useAuth();
  const hasCodoStandards = canAccessCodoStandards(currentUser);
  const showProjectCompliance = (project: Parameters<typeof isProjectComplianceRequired>[0]) =>
    hasCodoStandards && isProjectComplianceRequired(project);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<string | null>(null);
  const { toast: useToastToast } = useToast();
  const [projectBugsCount, setProjectBugsCount] = useState<
    Record<string, number>
  >({});
  const [projectOpenBugsCount, setProjectOpenBugsCount] = useState<
    Record<string, number>
  >({});
  const [projectFixedBugsCount, setProjectFixedBugsCount] = useState<
    Record<string, number>
  >({});
  const [projectUpdatesCount, setProjectUpdatesCount] = useState<
    Record<string, number>
  >({});
  const [projectUpdatesApprovedCount, setProjectUpdatesApprovedCount] = useState<
    Record<string, number>
  >({});
  const [projectUpdatesDoneCount, setProjectUpdatesDoneCount] = useState<
    Record<string, number>
  >({});
  const [projectMemberCounts, setProjectMemberCounts] = useState<
    Record<string, ProjectMemberCounts>
  >({});
  const [isErrorDialogOpen, setIsErrorDialogOpen] = useState(false);
  const [deleteErrorMessage, setDeleteErrorMessage] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const tabFromUrl =
    searchParams.get("tab") ||
    (currentUser?.role === "admin" || currentUser?.role === "developer"
      ? defaultListTab("projects", currentUser?.role)
      : "overview");
  const {
    page: currentPage,
    pageSize: itemsPerPage,
    setPage: setCurrentPage,
    setPageSize: setItemsPerPage,
    clampToTotalPages,
  } = useUrlPagination({ defaultPageSize: 12 });
  const listFromState = listReturnState(location.pathname, location.search);
  const [projectToUndo, setProjectToUndo] = useState<Project | null>(null);
  const [copyProject, setCopyProject] = useState<Project | null>(null);
  const printDialog = useUrlDialogParam("print");
  const printParam = printDialog.value;
  const printProjectId = currentUser?.role === "admin" ? printParam : null;
  const printProject = useMemo(
    () =>
      printProjectId
        ? projects.find((p) => String(p.id) === printProjectId) ?? null
        : null,
    [printProjectId, projects]
  );

  const userProjectMemberships = useMemo(() => {
    if (!currentUser || projects.length === 0) {
      return {};
    }
    const memberships: Record<string, boolean> = {};
    projects.forEach((project) => {
      memberships[project.id] =
        currentUser.role === "admin" ||
        (project.members || []).some((memberId) => String(memberId) === String(currentUser.id));
    });
    return memberships;
  }, [projects, currentUser]);

  const canOpenProject = useCallback(
    (projectId: string) =>
      currentUser?.role === "admin" || Boolean(userProjectMemberships[projectId]),
    [currentUser?.role, userProjectMemberships]
  );

  /** Why: Copy and thermal Print must show identical numbers, so both read from one builder. */
  const buildProjectShareData = useCallback(
    async (project: Project): Promise<ProjectWhatsAppShareData> => {
        const developers = (project.members_detail || [])
          .filter((m) => String(m.role || "").toLowerCase() === "developer")
          .map((m) => m.username || m.email || "Developer");
        const testers = (project.members_detail || [])
          .filter((m) => String(m.role || "").toLowerCase() === "tester")
          .map((m) => m.username || m.email || "Tester");

        let totalBugs = projectBugsCount[project.id] ?? project.bug_stats?.total ?? 0;
        let openBugs = projectOpenBugsCount[project.id] ?? project.bug_stats?.open ?? 0;
        let fixedBugs =
          projectFixedBugsCount[project.id] ?? project.bug_stats?.fixed ?? 0;
        let updatesCount: number | null = project.update_stats?.total ?? null;
        let retestsPending: number | null =
          typeof project.bug_stats?.retests === "number" ? project.bug_stats.retests : null;
        let bugsRaisedToday: number | null = null;
        let bugsRetested: number | null = null;
        let avgRise: string | null = null;
        let avgFix: string | null = null;

        try {
          const analytics = await projectService.getProjectAnalytics(project.id);
          totalBugs = analytics.summary?.bugs ?? analytics.project.counts.bugs ?? totalBugs;
          openBugs = analytics.summary?.open ?? analytics.project.counts.open ?? openBugs;
          fixedBugs =
            analytics.summary?.fixes ?? analytics.project.counts.fixes ?? fixedBugs;
          updatesCount =
            analytics.summary?.updates ?? analytics.project.counts.updates ?? updatesCount;
          avgRise = analytics.summary?.avg_rise_duration_label || null;
          avgFix = analytics.summary?.avg_fix_duration_label || null;
          if (typeof analytics.summary?.retests === "number") {
            retestsPending = analytics.summary.retests;
          }
          const today = new Date();
          const todayYmd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
          const localYmd = (raw?: string | null) => {
            if (!raw) return "";
            const d = new Date(raw);
            if (Number.isNaN(d.getTime())) return String(raw).slice(0, 10);
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
          };
          bugsRaisedToday = (analytics.bugs || []).filter(
            (item) => localYmd(item.raised_at) === todayYmd
          ).length;
          if (retestsPending != null) {
            bugsRetested = Math.max(0, fixedBugs - retestsPending);
          }
        } catch {
          // Card stats are enough if analytics endpoint is unavailable
        }

        const memberStats = projectMemberCounts[project.id];
        const platforms = formatProjectPlatformsLabel(project.platforms);
        const deadlineReminder = getDeadlineTimerReminder(
          project.deadline_date,
          project.status,
          { isAmc: projectIsAmc(project) }
        );
        const complianceOn = showProjectCompliance(project);
        const durationDays = computeProjectDurationDays(project);

        return {
          projectId: project.id,
          projectName: project.name,
          statusLabel: getProjectStatusLabel(project.status),
          description: project.description,
          clientName:
            project.client?.corporate_name || project.client_name || null,
          technologyStack: project.technology_stack,
          platforms,
          frontendDomain: project.frontend_domain,
          backendDomain: project.backend_domain,
          vercelDomain: project.vercel_domain,
          appUrlIos: project.app_url_ios,
          appUrlAndroid: project.app_url_android,
          testflightUrl: project.testflight_url,
          githubFrontend: project.github_frontend,
          githubBackend: project.github_backend,
          createdAtLabel: formatLocalDate(project.created_at, "date"),
          sharedBy: currentUser?.username || null,
          sharedByRole: currentUser?.role || null,
          startDateLabel: formatProjectDateTime(project.start_date),
          deadlineDateLabel: formatProjectDateTime(project.deadline_date),
          deadlineReminderLabel: deadlineReminder.label,
          deadlineReminderTone: deadlineReminder.tone,
          expectedPublishDateLabel: formatProjectDateTime(
            project.expected_publish_date
          ),
          testingStartDateLabel: formatProjectDateTime(
            project.testing_start_date
          ),
          testingEndDateLabel: formatProjectDateTime(project.testing_end_date),
          frontendFinishDateLabel: formatProjectDateTime(
            project.frontend_finish_date
          ),
          backendFinishDateLabel: formatProjectDateTime(
            project.backend_finish_date
          ),
          testerComplianceCompleteDateLabel: complianceOn
            ? formatProjectDateTime(project.tester_compliance_complete_date)
            : null,
          developerComplianceCompleteDateLabel: complianceOn
            ? formatProjectDateTime(project.developer_compliance_complete_date)
            : null,
          durationDaysLabel: `${durationDays} day${durationDays === 1 ? "" : "s"}`,
          hoursNeededLabel: formatProjectHoursDisplay(project.estimated_hours),
          developerHoursTakenLabel: formatProjectHoursDisplay(
            project.developer_hours_taken
          ),
          testerHoursTakenLabel: formatProjectHoursDisplay(
            project.tester_hours_taken
          ),
          totalBugs,
          openBugs,
          fixedBugs,
          updatesCount,
          avgRiseDurationLabel: avgRise,
          avgFixDurationLabel: avgFix,
          retestsPending,
          bugsRaisedToday,
          bugsRetested,
          copiedAtLabel: formatLocalDate(new Date(), "datetime"),
          developers,
          testers,
          developerCount: memberStats?.developers ?? developers.length,
          testerCount: memberStats?.testers ?? testers.length,
          complianceStage:
            complianceOn && project.compliance
              ? getPipelineStageLabel(
                  project.compliance.pipeline_stage as CompliancePipelineStage
                )
              : null,
          developerComplianceVerified: complianceOn
            ? project.compliance?.developer_verified ?? 0
            : null,
          developerComplianceTotal: complianceOn
            ? project.compliance?.developer_total ?? 0
            : null,
          testerComplianceVerified: complianceOn
            ? project.compliance?.tester_verified ?? 0
            : null,
          testerComplianceTotal: complianceOn
            ? project.compliance?.tester_total ?? 0
            : null,
          adminVerified: complianceOn
            ? isCompliancePipelineSatisfied(project.compliance)
            : null,
          complianceBypass: complianceOn
            ? project.compliance?.emergency_bypass ?? false
            : false,
          developerComplianceCompleteAt:
            complianceOn && project.developer_compliance_complete_date
              ? formatLocalDate(project.developer_compliance_complete_date, "date")
              : null,
          testerComplianceCompleteAt:
            complianceOn && project.tester_compliance_complete_date
              ? formatLocalDate(project.tester_compliance_complete_date, "date")
              : null,
        };
    },
    [
      projectBugsCount,
      projectOpenBugsCount,
      projectFixedBugsCount,
      projectMemberCounts,
      currentUser,
    ]
  );

  const openCopyDialog = useCallback((project: Project) => {
    setCopyProject(project);
  }, []);

  const closeCopyDialog = useCallback(() => {
    setCopyProject(null);
  }, []);

  const loadCopyProjectData = useCallback(() => {
    if (!copyProject) return Promise.reject(new Error("No project selected"));
    return buildProjectShareData(copyProject);
  }, [copyProject, buildProjectShareData]);

  const loadPrintProjectData = useCallback(() => {
    if (!printProject) return Promise.reject(new Error("No project selected"));
    return buildProjectShareData(printProject);
  }, [printProject, buildProjectShareData]);

  const { open: openPrintParam, close: closePrintDialog } = printDialog;
  const openPrintDialog = useCallback(
    (project: Project) => openPrintParam(String(project.id)),
    [openPrintParam]
  );

  useEffect(() => {
    if (!printParam || !currentUser || isLoading || projects.length === 0) return;
    if (currentUser.role !== "admin") {
      closePrintDialog();
      return;
    }
    if (!projects.some((p) => String(p.id) === printParam)) {
      closePrintDialog();
      toast({
        title: "Project not found",
        description: "The project in this print link no longer exists.",
        variant: "destructive",
      });
    }
  }, [printParam, currentUser, isLoading, projects, closePrintDialog]);

  const { data: directoryUsers = [] } = useQuery({
    queryKey: ["users", "directory"],
    queryFn: () => userService.getUsers(),
    staleTime: 60_000,
  });

  const developerOptions = useMemo(() => {
    const byId = new Map<string, string>();
    projects.forEach((project) => {
      (project.members_detail || []).forEach((member) => {
        const role = String(member.role || "").toLowerCase();
        if (role === "developer" && member.user_id) {
          byId.set(String(member.user_id), member.username || member.email || "Developer");
        }
      });
    });
    return sortNamedUsersActiveFirst(
      Array.from(byId.entries()).map(([id, name]) => ({ id, name })),
      directoryUsers
    );
  }, [projects, directoryUsers]);

  const testerOptions = useMemo(() => {
    const byId = new Map<string, string>();
    projects.forEach((project) => {
      (project.members_detail || []).forEach((member) => {
        const role = String(member.role || "").toLowerCase();
        if (role === "tester" && member.user_id) {
          byId.set(String(member.user_id), member.username || member.email || "Tester");
        }
      });
    });
    return sortNamedUsersActiveFirst(
      Array.from(byId.entries()).map(([id, name]) => ({ id, name })),
      directoryUsers
    );
  }, [projects, directoryUsers]);

  useEffect(() => {
    // Why: Refetch on enter so card Total/Open/Fixed stay correct after bug convert/moves.
    fetchProjects();
    if (currentUser?.role === "admin" || currentUser?.role === "developer") {
      clientService.getClients().then(setClientsList).catch(() => {});
    }
  }, [location.pathname]);

  useEffect(() => {
    const clientIdFromUrl = searchParams.get("client_id");
    if (clientIdFromUrl && clientIdFromUrl !== clientFilter) {
      setClientFilter(clientIdFromUrl);
    }
  }, [searchParams]);

  const applyStatsBundle = useCallback(
    (stats: {
      bugs: Record<string, number>;
      open: Record<string, number>;
      fixed: Record<string, number>;
      members: Record<string, ProjectMemberCounts>;
    }) => {
      setProjectBugsCount(stats.bugs);
      setProjectOpenBugsCount(stats.open);
      setProjectFixedBugsCount(stats.fixed);
      setProjectMemberCounts(stats.members);
    },
    []
  );

  const fetchProjects = async () => {
    try {
      setIsLoading(true);
      setStatsLoading(true);
      const data = await projectService.getProjects();
      setProjects(data);

      const stats = await projectService.resolveProjectStats(data);
      const totalCounts: Record<string, number> = {};
      const openCounts: Record<string, number> = {};
      const fixedCounts: Record<string, number> = {};
      const updatesCounts: Record<string, number> = {};
      const updatesApprovedCounts: Record<string, number> = {};
      const updatesDoneCounts: Record<string, number> = {};
      const memberCounts: Record<string, ProjectMemberCounts> = {};

      Object.entries(stats.bugs || {}).forEach(([projectId, bugStats]) => {
        totalCounts[projectId] = bugStats.total;
        openCounts[projectId] = bugStats.open;
        fixedCounts[projectId] = bugStats.fixed;
      });

      data.forEach((project) => {
        const u = project.update_stats;
        updatesCounts[project.id] = u?.total ?? 0;
        updatesApprovedCounts[project.id] = u?.approved ?? 0;
        updatesDoneCounts[project.id] = u?.completed ?? 0;
        if (totalCounts[project.id] === undefined && project.bug_stats) {
          totalCounts[project.id] = project.bug_stats.total;
          openCounts[project.id] = project.bug_stats.open;
          fixedCounts[project.id] = project.bug_stats.fixed;
        }
      });

      Object.entries(stats.members || {}).forEach(([projectId, memberStats]) => {
        memberCounts[projectId] = {
          total: memberStats.total,
          developers: memberStats.developers,
          testers: memberStats.testers,
        };
      });

      applyStatsBundle({
        bugs: totalCounts,
        open: openCounts,
        fixed: fixedCounts,
        members: memberCounts,
      });
      setProjectUpdatesCount(updatesCounts);
      setProjectUpdatesApprovedCount(updatesApprovedCounts);
      setProjectUpdatesDoneCount(updatesDoneCounts);
      notifyAdminNavCountsChanged();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load projects. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
      setStatsLoading(false);
    }
  };

  // Reset page when filters change (not on initial mount — preserves ?page=N)
  useResetUrlPageOnChange(setCurrentPage, [
    searchQuery,
    statusFilter,
    categoryFilter,
    developerFilter,
    testerFilter,
    clientFilter,
  ]);

  /**
   * Why: Derive the filtered list synchronously from projects + filters.
   * Async setState filtering left totalPages=1 on refresh and wiped ?page=N.
   */
  const filteredProjects = useMemo(() => {
    if (projects.length === 0) {
      return [];
    }

    let filtered = projects;

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (project) =>
          project.name.toLowerCase().includes(q) ||
          project.description.toLowerCase().includes(q) ||
          project.client?.corporate_name?.toLowerCase().includes(q) ||
          project.client_name?.toLowerCase().includes(q)
      );
    }

    if (currentUser?.role === "admin" || currentUser?.role === "developer") {
      if (tabFromUrl === "my-projects") {
        filtered = filtered.filter((project) => userProjectMemberships[project.id]);
      }
    } else if (currentUser?.role === "creator") {
      filtered = filtered.filter((project) => userProjectMemberships[project.id]);
    }

    if (statusFilter === "archived") {
      filtered = filtered.filter((project) => project.status === "archived");
    } else if (statusFilter === "overdue") {
      filtered = filtered.filter(
        (project) =>
          isProjectInSidebarCatalog(project) &&
          getDeadlineTimerReminder(project.deadline_date, project.status).tone ===
          "overdue"
      );
    } else if (statusFilter === "due_today") {
      filtered = filtered.filter(
        (project) =>
          isProjectInSidebarCatalog(project) &&
          getDeadlineTimerReminder(project.deadline_date, project.status).tone ===
          "today"
      );
    } else if (statusFilter === "due_soon") {
      filtered = filtered.filter(
        (project) =>
          isProjectInSidebarCatalog(project) &&
          getDeadlineTimerReminder(project.deadline_date, project.status).tone ===
          "soon"
      );
    } else if (statusFilter === "no_dates") {
      filtered = filtered.filter(
        (project) =>
          isProjectInSidebarCatalog(project) && !hasProjectTimelineDates(project)
      );
    } else if (statusFilter === "all") {
      // Literally every live project (Ongoing + Completed + Release Ready + Archived).
    } else if (statusFilter === "active" || statusFilter === "") {
      filtered = filtered.filter((project) => isProjectInSidebarCatalog(project));
    } else {
      filtered = filtered.filter((project) => project.status === statusFilter);
    }

    if (categoryFilter === "none") {
      filtered = filtered.filter(
        (project) => parseProjectCategories(project.project_categories).length === 0
      );
    } else if (categoryFilter !== "all") {
      filtered = filtered.filter((project) =>
        parseProjectCategories(project.project_categories).includes(
          categoryFilter as (typeof PROJECT_CATEGORY_OPTIONS)[number]["value"]
        )
      );
    }

    if (clientFilter !== "all") {
      filtered = filtered.filter((project) => project.client_id === clientFilter);
    }

    if (developerFilter !== "all") {
      filtered = filtered.filter((project) =>
        (project.members_detail || []).some(
          (member) =>
            String(member.role || "").toLowerCase() === "developer" &&
            String(member.user_id) === String(developerFilter)
        )
      );
    }

    if (testerFilter !== "all") {
      filtered = filtered.filter((project) =>
        (project.members_detail || []).some(
          (member) =>
            String(member.role || "").toLowerCase() === "tester" &&
            String(member.user_id) === String(testerFilter)
        )
      );
    }

    if (currentUser?.role !== "admin" && currentUser?.role !== "developer") {
      filtered = filtered.filter((project) => userProjectMemberships[project.id]);
    }

    return filtered;
  }, [
    projects,
    searchQuery,
    userProjectMemberships,
    tabFromUrl,
    statusFilter,
    categoryFilter,
    developerFilter,
    testerFilter,
    clientFilter,
    currentUser?.role,
  ]);

  const renderStatCount = (value: number | undefined) => {
    if (statsLoading) {
      return <Skeleton className="h-6 w-8" />;
    }
    return value ?? 0;
  };

  /**
   * Why: Developer and Tester CODO checklists are item counts. Admin is a
   * final lock (pipeline admin_ready or emergency bypass), not a ratio.
   */
  const renderComplianceCount = (
    verified: number | undefined,
    total: number | undefined
  ) => {
    if (statsLoading) {
      return <Skeleton className="h-6 w-10" />;
    }
    return `${verified ?? 0}/${total ?? 0}`;
  };

  const renderAdminComplianceStatus = (
    compliance: Parameters<typeof isCompliancePipelineSatisfied>[0]
  ) => {
    if (statsLoading) {
      return <Skeleton className="h-6 w-16" />;
    }
    return isCompliancePipelineSatisfied(compliance)
      ? "Verified"
      : "Not verified";
  };

  // Undo delete functionality
  const { isCountingDown, timeLeft, startCountdown, cancelCountdown, confirmDelete } = useUndoDelete({
    duration: 10,
    onConfirm: async () => {
      if (!projectToUndo) return;

      try {
        // Use direct URL construction to match what works in Postman
        const baseUrl = `${ENV.API_URL}/projects/delete.php?id=${projectToUndo.id}`;
        const url = baseUrl; // For now, we'll use regular delete, not force delete

        console.log("Delete URL:", url);

        const token = localStorage.getItem("token");
        if (!token) {
          toast({
            title: "Error",
            description: "Authentication required",
            variant: "destructive",
          });
          return;
        }

        console.log("Making DELETE request to:", url);
        const response = await fetch(url, {
          method: "DELETE",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        console.log("Response status:", response.status);
        
        let data;
        try {
          data = await response.json();
          console.log("Response data:", data);
        } catch (jsonError) {
          console.error("Failed to parse JSON response:", jsonError);
          const textResponse = await response.text();
          console.log("Raw response text:", textResponse);
          toast({
            title: "Error",
            description: "Invalid response from server",
            variant: "destructive",
          });
          return;
        }

        if (data.success) {
          // Update both project arrays
          setProjects((prevProjects) =>
            prevProjects.filter((p) => p.id !== projectToUndo.id)
          );
          notifyAdminNavCountsChanged();

          toast({
            title: "Project Deleted",
            description: `"${projectToUndo.name}" has been permanently deleted.`,
          });
        } else {
          // Check for constraint errors
          if (
            data.message?.includes("team members") ||
            data.message?.includes("bugs") ||
            data.message?.includes("constraint")
          ) {
            setDeleteErrorMessage(data.message);
            setIsErrorDialogOpen(true);
            // Don't show undo notification if there are constraints
            setProjectToUndo(null);
          } else {
            toast({
              title: "Error",
              description: data.message || "Failed to delete project",
              variant: "destructive",
            });
          }
        }
      } catch (error) {
        toast({
          title: "Error",
          description: "Failed to delete project. Please try again.",
          variant: "destructive",
        });
      } finally {
        setProjectToUndo(null);
      }
    },
    onUndo: () => {
      setProjectToUndo(null);
      toast({
        title: "Delete Cancelled",
        description: "Project deletion has been cancelled.",
      });
    },
  });

  const handleDelete = async (projectId: string, force: boolean = false) => {
    if (!projectId) return;

    // Find the project to delete
    const project = projects.find(p => p.id === projectId);
    if (!project) return;

    // Close the delete dialog if it's open
    if (isDeleteDialogOpen) {
      setIsDeleteDialogOpen(false);
    }

    // Close the error dialog if it's open and we're force deleting
    if (force && isErrorDialogOpen) {
      setIsErrorDialogOpen(false);
    }

    // If force delete, proceed immediately without undo
    if (force) {
      try {
        // Use direct URL construction to match what works in Postman
        const baseUrl = `${ENV.API_URL}/projects/delete.php?id=${projectId}`;
        const url = `${baseUrl}&force_delete=true`;

        console.log("Force Delete URL:", url);

        const token = localStorage.getItem("token");
        if (!token) {
          toast({
            title: "Error",
            description: "Authentication required",
            variant: "destructive",
          });
          return;
        }

        console.log("Making DELETE request to:", url);
        const response = await fetch(url, {
          method: "DELETE",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        console.log("Response status:", response.status);
        
        let data;
        try {
          data = await response.json();
          console.log("Response data:", data);
        } catch (jsonError) {
          console.error("Failed to parse JSON response:", jsonError);
          const textResponse = await response.text();
          console.log("Raw response text:", textResponse);
          toast({
            title: "Error",
            description: "Invalid response from server",
            variant: "destructive",
          });
          return;
        }

        if (data.success) {
          // Update both project arrays
          setProjects((prevProjects) =>
            prevProjects.filter((p) => p.id !== projectId)
          );
          notifyAdminNavCountsChanged();

          // Clear the project to delete state
          setProjectToDelete(null);

          toast({
            title: "Success",
            description: "Project and all related data deleted successfully",
          });
        } else {
          toast({
            title: "Error",
            description: data.message || "Failed to delete project",
            variant: "destructive",
          });
        }
      } catch (error) {
        toast({
          title: "Error",
          description: "Failed to delete project. Please try again.",
          variant: "destructive",
        });
      }
      return;
    }

    // For regular delete, start the undo countdown
    setProjectToUndo(project);
    startCountdown();
  };

  const handleUndoClick = () => {
    cancelCountdown();
  };

  const handleTabChange = (tab: string) => {
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.set("tab", tab);
        params.delete("page");
        return params;
      },
      { replace: true }
    );
  };

  // clearFilters is now provided by usePersistedFilters hook

  const activeFilterLabels = [
    searchQuery && "Search",
    statusFilter !== "active" && "Status",
    categoryFilter !== "all" && "Category",
    developerFilter !== "all" && "Developer",
    testerFilter !== "all" && "Tester",
    clientFilter !== "all" && "Client",
  ].filter(Boolean) as string[];
  const hasActiveFilters = activeFilterLabels.length > 0;

  const getProjectClientLabel = (project: Project) =>
    project.client?.corporate_name || project.client_name || null;

  const totalFiltered = filteredProjects.length;
  // Workload order: open bugs ↓ → Ongoing/Release Ready → approved updates ↓ → total updates ↓ → name
  const sortedProjects = sortProjectsByWorkload(filteredProjects, {
    openBugs: projectOpenBugsCount,
    updatesActive: projectUpdatesApprovedCount,
    updatesTotal: projectUpdatesCount,
  });
  const paginatedProjects = sortedProjects.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );
  const pageProjectIds = paginatedProjects.map((project) => project.id).join(",");
  const totalPages = Math.max(1, Math.ceil(totalFiltered / itemsPerPage) || 1);
  // Why: Skip clamp while loading — empty list reports 1 page and would wipe ?page=N on refresh.
  useClampUrlPage(clampToTotalPages, totalPages, !isLoading);

  /**
   * Why: getAll.php historically omitted compliance. Hydrate the visible page
   * from the compliance endpoint until list responses include those counts.
   */
  const attemptedComplianceIds = useRef(new Set<string>());
  useEffect(() => {
    const ids = pageProjectIds ? pageProjectIds.split(",") : [];
    const missing = projects.filter(
      (project) =>
        ids.includes(project.id) &&
        showProjectCompliance(project) &&
        !project.compliance &&
        !attemptedComplianceIds.current.has(project.id)
    );
    if (missing.length === 0) return;

    let cancelled = false;
    const hydrate = async () => {
      for (const project of missing) {
        if (cancelled) return;
        try {
          const data = await complianceService.getCompliance(project.id);
          if (cancelled) return;
          attemptedComplianceIds.current.add(project.id);
          const summary = {
            pipeline_stage: data.pipeline_stage,
            developer_verified: data.developer_progress?.verified ?? 0,
            developer_total: data.developer_progress?.total ?? 0,
            tester_verified: data.tester_progress?.verified ?? 0,
            tester_total: data.tester_progress?.total ?? 0,
            project_verified: data.project_progress?.verified ?? 0,
            project_total: data.project_progress?.total ?? 0,
            emergency_bypass: Boolean(data.emergency_bypass),
          };
          setProjects((prev) =>
            prev.map((item) =>
              item.id === project.id ? { ...item, compliance: summary } : item
            )
          );
        } catch {
          attemptedComplianceIds.current.add(project.id);
        }
      }
    };
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [pageProjectIds, hasCodoStandards]);
  // Why: Sidebar stays Ongoing-only; All Projects tab + header show the full live catalog.
  const allProjectsCount = useMemo(() => projects.length, [projects]);
  const myProjectsCount = useMemo(
    () =>
      projects.filter((project) => userProjectMemberships[project.id]).length,
    [projects, userProjectMemberships]
  );
  const userProjectsCount =
    currentUser?.role === "admin"
      ? tabFromUrl === "my-projects"
        ? myProjectsCount
        : allProjectsCount
      : myProjectsCount;

  // NOTE: The component's actual return is defined after helper functions below.
  // This placeholder was removed to avoid duplicate returns preventing dialogs from rendering.

  function renderProjectsContent(activeTab?: string) {
    const showProjectActions =
      (currentUser?.role === "developer" && activeTab === "my-projects") ||
      currentUser?.role === "admin" ||
      currentUser?.role === "tester" ||
      currentUser?.role === "creator";

    const showBrowseHint =
      currentUser?.role === "developer" && activeTab === "all-projects";

    return (
      <>
        {showBrowseHint ? (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200/70 bg-amber-50/80 px-4 py-3 text-sm text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-100">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-medium">Browse-only directory</p>
              <p className="mt-0.5 text-xs text-amber-900/80 dark:text-amber-100/80">
                You can review all projects here, but only assigned projects can be opened.
                Switch to Assigned Projects to manage your work.
              </p>
            </div>
          </div>
        ) : null}

        {/* Professional Search and Filter Controls - show when there are projects OR when there are active filters */}
        {(projects.length > 0 || hasActiveFilters) && (
        <div className="relative min-w-0">
          <div className="absolute inset-0 bg-gradient-to-r from-gray-50/30 to-blue-50/30 dark:from-gray-800/30 dark:to-blue-900/30 rounded-2xl"></div>
          <div className="relative bg-white/70 dark:bg-gray-900/70 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-2xl p-4 sm:p-6 min-w-0 overflow-hidden">
            <div className="space-y-4 min-w-0">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1.5 bg-blue-500 rounded-lg shrink-0">
                    <FolderKanban className="h-4 w-4 text-white" />
                  </div>
                  <h3 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-white">
                    Search & Filter
                  </h3>
                </div>
                {hasActiveFilters && (
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="px-2 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded-full text-xs font-medium whitespace-nowrap">
                      {activeFilterLabels.length} filter
                      {activeFilterLabels.length !== 1 ? "s" : ""} active
                    </div>
                  </div>
                )}
              </div>

              {/* Search — always full width */}
              <div className="w-full min-w-0 relative group">
                <FolderKanban className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400 group-focus-within:text-blue-500 transition-colors" />
                <input
                  type="text"
                  placeholder="Search projects by name or description..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full min-w-0 pl-12 pr-4 py-3 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 text-sm font-medium transition-all duration-300 shadow-sm hover:shadow-md"
                />
              </div>

              {/* Filters — wrap into a responsive grid instead of one overflowing row */}
              <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1.5 bg-green-500 rounded-lg shrink-0">
                    <Clock className="h-4 w-4 text-white" />
                  </div>
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-full min-w-0 h-11 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-300">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent position="popper" className="z-[60]">
                      <SelectItem value="active">Ongoing</SelectItem>
                      <SelectItem value="all">All statuses</SelectItem>
                      <SelectItem value="overdue">Overdue</SelectItem>
                      <SelectItem value="due_today">Due today</SelectItem>
                      <SelectItem value="due_soon">Due soon</SelectItem>
                      <SelectItem value="no_dates">No dates</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="release_ready">Release Ready</SelectItem>
                      <SelectItem value="archived">Archived</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1.5 bg-sky-500 rounded-lg shrink-0">
                    <Layers className="h-4 w-4 text-white" />
                  </div>
                  <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                    <SelectTrigger className="w-full min-w-0 h-11 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-300">
                      <SelectValue placeholder="Category" />
                    </SelectTrigger>
                    <SelectContent position="popper" className="z-[60]">
                      <SelectItem value="all">All Categories</SelectItem>
                      {PROJECT_CATEGORY_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                      <SelectItem value="none">No category</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {(currentUser?.role === "admin" || currentUser?.role === "developer") &&
                  tabFromUrl === "all-projects" &&
                  clientsList.length > 0 && (
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1.5 bg-amber-500 rounded-lg shrink-0">
                    <Users className="h-4 w-4 text-white" />
                  </div>
                  <Select value={clientFilter} onValueChange={setClientFilter}>
                    <SelectTrigger className="w-full min-w-0 h-11 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-300">
                      <SelectValue placeholder="Client" />
                    </SelectTrigger>
                    <SelectContent position="popper" className="z-[60]">
                      <SelectItem value="all">All Clients</SelectItem>
                      {clientsList.map((client) => (
                        <SelectItem key={client.id} value={client.id}>
                          {client.corporate_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                )}

                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1.5 bg-emerald-500 rounded-lg shrink-0">
                    <Code className="h-4 w-4 text-white" />
                  </div>
                  <Select value={developerFilter} onValueChange={setDeveloperFilter}>
                    <SelectTrigger className="w-full min-w-0 h-11 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-300">
                      <SelectValue placeholder="Developer" />
                    </SelectTrigger>
                    <SelectContent position="popper" className="z-[60]">
                      <SelectItem value="all">All Developers</SelectItem>
                      {developerOptions.map((developer) => (
                        <SelectItem key={developer.id} value={developer.id}>
                          {developer.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1.5 bg-purple-500 rounded-lg shrink-0">
                    <TestTube className="h-4 w-4 text-white" />
                  </div>
                  <Select value={testerFilter} onValueChange={setTesterFilter}>
                    <SelectTrigger className="w-full min-w-0 h-11 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-300">
                      <SelectValue placeholder="Tester" />
                    </SelectTrigger>
                    <SelectContent position="popper" className="z-[60]">
                      <SelectItem value="all">All Testers</SelectItem>
                      {testerOptions.map((tester) => (
                        <SelectItem key={tester.id} value={tester.id}>
                          {tester.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {hasActiveFilters && (
                <div className="flex justify-end">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearFilters}
                    className="h-11 px-4 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-300 font-medium"
                  >
                    Clear filters
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
        )}

        {/* Professional Responsive Pagination Controls - Show when there are multiple pages */}
        {!isLoading &&
          !isLoading &&
          totalFiltered > 0 &&
          totalPages > 1 && (
          <div className="flex flex-col gap-4 sm:gap-5 mb-6 w-full min-w-0 overflow-x-hidden bg-gradient-to-r from-background via-background to-muted/10 rounded-xl shadow-sm border border-border/50 backdrop-blur-sm hover:shadow-md transition-all duration-300">
            {/* Top Row - Results Info and Items Per Page */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between p-4 sm:p-5 min-w-0">
              <div className="flex items-start sm:items-center gap-2 min-w-0">
                <div className="w-2 h-2 mt-1.5 sm:mt-0 shrink-0 bg-gradient-to-r from-primary to-primary/70 rounded-full animate-pulse"></div>
                <span className="text-sm sm:text-base text-foreground font-semibold break-words">
                  Showing{" "}
                  <span className="text-primary font-bold bg-gradient-to-r from-primary to-primary/80 bg-clip-text text-transparent">
                    {(currentPage - 1) * itemsPerPage + 1}
                  </span>
                  -
                  <span className="text-primary font-bold bg-gradient-to-r from-primary to-primary/80 bg-clip-text text-transparent">
                    {Math.min(currentPage * itemsPerPage, totalFiltered)}
                  </span>{" "}
                  of{" "}
                  <span className="text-primary font-bold bg-gradient-to-r from-primary to-primary/80 bg-clip-text text-transparent">
                    {totalFiltered}
                  </span>{" "}
                  projects
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-start sm:justify-end gap-2 sm:gap-3 min-w-0">
                <span className="text-sm text-muted-foreground font-medium">
                  Items per page:
                </span>
                <ItemsPerPageSelect
                  id="items-per-page"
                  value={itemsPerPage}
                  onChange={setItemsPerPage}
                  options={[12, 25, 50]}
                />
              </div>
            </div>

            {/* Bottom Row - Pagination Navigation */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between p-4 sm:p-5 pt-0 border-t border-border/30 min-w-0">
              {/* Page Info for Mobile */}
              <div className="sm:hidden flex items-center gap-2 text-sm text-muted-foreground font-medium w-full justify-center">
                <div className="w-1.5 h-1.5 bg-gradient-to-r from-muted-foreground/40 to-muted-foreground/60 rounded-full animate-pulse"></div>
                Page{" "}
                <span className="text-primary font-semibold bg-gradient-to-r from-primary to-primary/80 bg-clip-text text-transparent">
                  {currentPage}
                </span>{" "}
                of{" "}
                <span className="text-primary font-semibold bg-gradient-to-r from-primary to-primary/80 bg-clip-text text-transparent">
                  {totalPages}
                </span>
              </div>

              {/* Enhanced Pagination Controls */}
              <div className="flex items-center justify-center gap-2 w-full sm:w-auto min-w-0">
                {/* Previous Button */}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="h-10 min-h-10 px-3 sm:px-4 min-w-10 sm:min-w-[90px] font-medium transition-all duration-200 hover:shadow-md hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 border-border/60 hover:border-primary/50 hover:bg-primary/5"
                >
                  <svg
                    className="w-4 h-4 mr-1 sm:mr-2 hidden sm:inline transition-transform duration-200 group-hover:-translate-x-0.5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M15 19l-7-7 7-7"
                    />
                  </svg>
                  <span className="hidden sm:inline">Previous</span>
                  <span className="sm:hidden text-lg">‹</span>
                </Button>

                {/* Page Numbers - Responsive Display */}
                <div className="flex items-center justify-center gap-1.5">
                  {/* Always show first page on larger screens */}
                  <Button
                    variant={currentPage === 1 ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCurrentPage(1)}
                    className="h-10 w-10 p-0 hidden md:flex items-center justify-center font-medium transition-all duration-200 hover:shadow-md hover:scale-105 border-border/60 hover:border-primary/50 hover:bg-primary/5"
                  >
                    1
                  </Button>

                  {/* Show ellipsis if needed on larger screens */}
                  {currentPage > 4 && (
                    <span className="hidden md:inline-flex items-center justify-center h-10 w-10 text-sm text-muted-foreground/60 font-medium">
                      •••
                    </span>
                  )}

                  {/* Dynamic page numbers based on current page - show more on larger screens */}
                  {(() => {
                    const pages = [];
                    const start = Math.max(2, currentPage - 1);
                    const end = Math.min(totalPages - 1, currentPage + 1);

                    for (let i = start; i <= end; i++) {
                      if (i > 1 && i < totalPages) {
                        pages.push(i);
                      }
                    }

                    return pages.map((page) => (
                      <Button
                        key={page}
                        variant={currentPage === page ? "default" : "outline"}
                        size="sm"
                        onClick={() => setCurrentPage(page)}
                        className="h-10 w-10 p-0 hidden md:flex items-center justify-center font-medium transition-all duration-200 hover:shadow-md hover:scale-105 border-border/60 hover:border-primary/50 hover:bg-primary/5"
                      >
                        {page}
                      </Button>
                    ));
                  })()}

                  {/* Show ellipsis if needed on larger screens */}
                  {currentPage < totalPages - 3 && (
                    <span className="hidden md:inline-flex items-center justify-center h-10 w-10 text-sm text-muted-foreground/60 font-medium">
                      •••
                    </span>
                  )}

                  {/* Always show last page if more than 1 page on larger screens */}
                  {totalPages > 1 && (
                    <Button
                      variant={
                        currentPage === totalPages ? "default" : "outline"
                      }
                      size="sm"
                      onClick={() => setCurrentPage(totalPages)}
                      className="h-10 w-10 p-0 hidden md:flex items-center justify-center font-medium transition-all duration-200 hover:shadow-md hover:scale-105 border-border/60 hover:border-primary/50 hover:bg-primary/5"
                    >
                      {totalPages}
                    </Button>
                  )}

                  {/* Mobile-friendly page selector */}
                  <PageJumpSelect
                    className="md:hidden"
                    currentPage={currentPage}
                    totalPages={totalPages}
                    onPageChange={setCurrentPage}
                  />
                </div>

                {/* Next Button */}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  disabled={currentPage === totalPages}
                  className="h-10 min-h-10 px-3 sm:px-4 min-w-10 sm:min-w-[90px] font-medium transition-all duration-200 hover:shadow-md hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 border-border/60 hover:border-primary/50 hover:bg-primary/5"
                >
                  <span className="hidden sm:inline">Next</span>
                  <span className="sm:hidden text-lg">›</span>
                  <svg
                    className="w-4 h-4 ml-1 sm:ml-2 hidden sm:inline transition-transform duration-200 group-hover:translate-x-0.5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 5l7 7-7 7"
                    />
                  </svg>
                </Button>
              </div>

              {/* Page Info for Desktop */}
              <div className="hidden sm:flex items-center gap-2 text-sm text-muted-foreground font-medium">
                <div className="w-1.5 h-1.5 bg-gradient-to-r from-muted-foreground/40 to-muted-foreground/60 rounded-full animate-pulse"></div>
                Page{" "}
                <span className="text-primary font-semibold bg-gradient-to-r from-primary to-primary/80 bg-clip-text text-transparent">
                  {currentPage}
                </span>{" "}
                of{" "}
                <span className="text-primary font-semibold bg-gradient-to-r from-primary to-primary/80 bg-clip-text text-transparent">
                  {totalPages}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Simple results info when no pagination needed - show when there are projects */}
        {!isLoading &&
          !isLoading &&
          totalFiltered > 0 &&
          totalPages <= 1 && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-6 p-4 sm:p-5 min-w-0 overflow-x-hidden bg-gradient-to-r from-background via-background to-muted/10 rounded-xl border border-border/50 backdrop-blur-sm hover:shadow-md transition-all duration-300">
            <div className="flex items-start sm:items-center gap-2 min-w-0">
              <div className="w-2 h-2 mt-1.5 sm:mt-0 shrink-0 bg-gradient-to-r from-primary to-primary/70 rounded-full animate-pulse"></div>
              <span className="text-sm sm:text-base text-foreground font-semibold break-words">
                Showing{" "}
                <span className="text-primary font-bold bg-gradient-to-r from-primary to-primary/80 bg-clip-text text-transparent">
                  {totalFiltered}
                </span>{" "}
                projects
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-start sm:justify-end gap-2 sm:gap-3 min-w-0">
              <span className="text-sm text-muted-foreground font-medium">
                Items per page:
              </span>
              <ItemsPerPageSelect
                id="items-per-page-simple"
                value={itemsPerPage}
                onChange={setItemsPerPage}
                options={[12, 25, 50]}
              />
            </div>
          </div>
        )}

        {/* Projects Grid with Enhanced Professional Skeletons */}
        {isLoading ? (
        <div
          className="grid gap-4 sm:gap-5 grid-cols-1 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3"
          aria-busy="true"
          aria-label="Loading projects"
        >
          {Array(6)
            .fill(0)
            .map((_, index) => (
              <ProjectCardSkeleton key={`skeleton-${index}`} index={index} />
            ))}
        </div>
      ) : totalFiltered === 0 ? (
        <div className="relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-50/50 via-indigo-50/30 to-purple-50/50 dark:from-blue-950/20 dark:via-indigo-950/10 dark:to-purple-950/20 rounded-2xl"></div>
          <div className="relative bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-2xl p-10 sm:p-12 text-center">
            <div className="mx-auto w-16 h-16 sm:w-20 sm:h-20 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center shadow-2xl mb-6">
              <FolderKanban className="h-8 w-8 sm:h-10 sm:w-10 text-white" />
            </div>
            <h3 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white mb-3">
              {hasActiveFilters ? "No matching projects found" : "No projects found"}
            </h3>
            <p className="text-sm sm:text-base text-gray-600 dark:text-gray-400 mb-6 max-w-md mx-auto">
              {hasActiveFilters
                ? "Try adjusting your search criteria or filters to find more projects."
                : searchQuery
                ? "We couldn't find any projects matching your search criteria."
                : currentUser?.role === "admin"
                ? "No projects are available yet. Create a project to get started."
                : "You are not a member of any projects yet."}
            </p>
            {hasActiveFilters && (
              <div className="mb-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={clearFilters}
                  className="h-9 px-4 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 rounded-lg shadow-sm hover:shadow-md transition-all duration-300 font-medium"
                >
                  Clear All Filters
                </Button>
              </div>
            )}
            {currentUser?.role === "admin" && (
              <Button
                className="mt-2 h-10 sm:h-11 px-6 sm:px-8"
                onClick={() =>
                  document
                    .querySelector<HTMLButtonElement>(
                      '[data-dialog-trigger="new-project"]'
                    )
                    ?.click()
                }
              >
                Create New Project
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div
          className="grid gap-4 sm:gap-5 grid-cols-1 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3"
          aria-label="Project list"
        >
          {paginatedProjects.map((project, index) => {
            const isAssigned = canOpenProject(project.id);
            const canUseProjectActions = showProjectActions && isAssigned;

            return (
            <motion.div
              key={project.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: index * 0.1 }}
            >
              <Card
                className={`group relative overflow-hidden rounded-2xl border border-gray-200/60 dark:border-gray-800/60 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm flex flex-col h-full shadow-sm transition-all duration-300 ${
                  isAssigned ? "hover:shadow-2xl" : "border-dashed"
                } ${
                  project.status === "completed" ||
                  project.status === "release_ready"
                    ? "opacity-90"
                    : ""
                }`}
              >
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-blue-50/40 via-transparent to-emerald-50/40 dark:from-blue-950/15 dark:via-transparent dark:to-emerald-950/15 opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                <CardHeader className="pb-2 p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        project.status === "active" ? "default" : "outline"
                      }
                      className="text-xs sm:text-sm px-2 py-1 mb-2 rounded-full backdrop-blur-sm"
                    >
                      {getProjectStatusLabel(project.status)}
                    </Badge>
                    {getProjectClientLabel(project) && (
                      <Badge
                        variant="outline"
                        className="text-[10px] sm:text-xs px-2 py-0.5 mb-2 rounded-full border-amber-500/40 text-amber-700 dark:text-amber-300"
                      >
                        {getProjectClientLabel(project)}
                      </Badge>
                    )}
                    {showProjectCompliance(project) &&
                      project.compliance &&
                      canUseProjectActions && (
                      <Badge
                        variant="outline"
                        className="text-[10px] sm:text-xs px-2 py-0.5 mb-2 rounded-full border-slate-600 text-slate-600 dark:text-slate-300"
                      >
                        {getPipelineStageLabel(
                          project.compliance.pipeline_stage as CompliancePipelineStage
                        )}
                      </Badge>
                    )}
                    {!isAssigned &&
                    (currentUser?.role === "developer" || currentUser?.role === "tester") ? (
                      <Badge
                        variant="outline"
                        className="mb-2 rounded-full border-slate-300/80 bg-slate-100/80 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300"
                      >
                        <Lock className="mr-1 inline h-3 w-3" />
                        Not assigned
                      </Badge>
                    ) : null}
                    </div>
                    <div className="text-xs sm:text-sm text-muted-foreground flex items-center">
                      <Clock className="h-3 w-3 sm:h-4 sm:w-4 mr-1" />
                      {formatLocalDate(project.created_at, "date")}
                    </div>
                  </div>
                  <CardTitle>
                    {isAssigned ? (
                      <Link
                        to={
                          currentUser?.role
                            ? `/${currentUser.role}/projects/${project.id}`
                            : `/projects/${project.id}`
                        }
                        state={listFromState}
                        className="break-words text-base sm:text-lg lg:text-xl font-semibold bg-gradient-to-r from-gray-900 via-gray-800 to-gray-700 dark:from-white dark:via-gray-100 dark:to-gray-300 bg-clip-text text-transparent hover:opacity-90 transition-opacity"
                      >
                        {project.name}
                      </Link>
                    ) : (
                      <span
                        className="block break-words text-base sm:text-lg lg:text-xl font-semibold text-gray-700 dark:text-gray-200"
                        title="You are not assigned to this project"
                      >
                        {project.name}
                      </span>
                    )}
                  </CardTitle>
                  <CardDescription className="break-all text-xs sm:text-sm lg:text-base mt-1 sm:mt-2 text-muted-foreground line-clamp-4">
                    {project.description}
                  </CardDescription>
                </CardHeader>
                <CardContent className="relative flex-1 flex flex-col justify-end py-2 px-4 sm:px-5">
                  <div className="flex flex-col gap-3">
                    {/* Key dates — Start, Deadline, Testing only */}
                    {(() => {
                      const startLabel = formatCardMilestone(project.start_date);
                      const deadlineLabel = formatCardMilestone(
                        project.deadline_date
                      );
                      const testingLabel = formatCardMilestone(
                        project.testing_end_date || project.testing_start_date
                      );
                      const hasAny =
                        startLabel.date || deadlineLabel.date || testingLabel.date;
                      if (!hasAny) return null;

                      const overdue = isDeadlineOverdue(
                        project.deadline_date,
                        project.status
                      );
                      const timer = getDeadlineTimerReminder(
                        project.deadline_date,
                        project.status,
                        { isAmc: projectIsAmc(project) }
                      );
                      const isClosedDelivery =
                        !projectIsAmc(project) &&
                        (project.status === "completed" ||
                          project.status === "release_ready");

                      return (
                        <div className="rounded-xl border border-border/60 bg-muted/25 dark:bg-muted/15 px-2.5 py-2.5 space-y-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-rose-500 to-pink-600 text-white shrink-0">
                              <Calendar className="h-3.5 w-3.5" />
                            </span>
                            <span className="text-xs font-semibold text-foreground truncate">
                              Timeline
                            </span>
                          </div>

                          <div
                            className={`flex items-start gap-2 rounded-xl border px-2.5 py-2 ${deadlineTimerToneClass(timer.tone)}`}
                            role="status"
                          >
                            <Timer className="h-3.5 w-3.5 mt-0.5 shrink-0 opacity-80" />
                            <div className="min-w-0 flex-1">
                              <p className="text-[10px] font-semibold uppercase tracking-wide opacity-80">
                                {isClosedDelivery
                                  ? "Delivery status"
                                  : "Deadline reminder"}
                              </p>
                              <p className="text-xs sm:text-sm font-bold leading-snug break-words">
                                {timer.label}
                                {!isClosedDelivery && deadlineLabel.date ? (
                                  <span className="font-medium opacity-80">
                                    {" "}
                                    · {deadlineLabel.date}
                                    {deadlineLabel.time
                                      ? ` · ${deadlineLabel.time}`
                                      : ""}
                                  </span>
                                ) : null}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                            <div className="rounded-xl border border-border/50 bg-background/70 dark:bg-background/40 px-2 py-1.5 min-w-0">
                              <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-br from-rose-500 to-pink-600 shrink-0" />
                                Start
                              </div>
                              <p
                                className="mt-0.5 text-[11px] sm:text-xs font-semibold text-foreground leading-snug break-words"
                                title={
                                  startLabel.date
                                    ? `${startLabel.date}${startLabel.time ? ` · ${startLabel.time}` : ""}`
                                    : undefined
                                }
                              >
                                {startLabel.date || "—"}
                                {startLabel.time ? (
                                  <span className="mt-0.5 block text-[10px] font-medium text-muted-foreground">
                                    {startLabel.time}
                                  </span>
                                ) : null}
                              </p>
                            </div>
                            <div
                              className={`rounded-xl border px-2 py-1.5 min-w-0 ${
                                overdue
                                  ? "border-red-300/70 bg-red-50/80 dark:border-red-800/50 dark:bg-red-950/30"
                                  : "border-border/50 bg-background/70 dark:bg-background/40"
                              }`}
                            >
                              <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                <span
                                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                    overdue
                                      ? "bg-red-500"
                                      : "bg-gradient-to-br from-red-500 to-orange-600"
                                  }`}
                                />
                                Deadline
                              </div>
                              <p
                                className={`mt-0.5 text-[11px] sm:text-xs font-semibold leading-snug break-words ${
                                  overdue
                                    ? "text-red-700 dark:text-red-300"
                                    : "text-foreground"
                                }`}
                                title={
                                  deadlineLabel.date
                                    ? `${deadlineLabel.date}${deadlineLabel.time ? ` · ${deadlineLabel.time}` : ""}`
                                    : undefined
                                }
                              >
                                {deadlineLabel.date || "—"}
                                {deadlineLabel.time ? (
                                  <span
                                    className={`mt-0.5 block text-[10px] font-medium ${
                                      overdue
                                        ? "text-red-600/80 dark:text-red-300/80"
                                        : "text-muted-foreground"
                                    }`}
                                  >
                                    {deadlineLabel.time}
                                  </span>
                                ) : null}
                              </p>
                            </div>
                            <div className="rounded-xl border border-border/50 bg-background/70 dark:bg-background/40 px-2 py-1.5 min-w-0">
                              <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-br from-lime-500 to-green-600 shrink-0" />
                                Testing
                              </div>
                              <p
                                className="mt-0.5 text-[11px] sm:text-xs font-semibold text-foreground leading-snug break-words"
                                title={
                                  testingLabel.date
                                    ? `${testingLabel.date}${testingLabel.time ? ` · ${testingLabel.time}` : ""}`
                                    : undefined
                                }
                              >
                                {testingLabel.date || "—"}
                                {testingLabel.time ? (
                                  <span className="mt-0.5 block text-[10px] font-medium text-muted-foreground">
                                    {testingLabel.time}
                                  </span>
                                ) : null}
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Bugs row, then Updates row */}
                    <div className="flex flex-col gap-2 mt-2">
                      <div className="grid grid-cols-3 gap-2 sm:gap-3">
                        <div className="flex flex-col items-center justify-center min-h-[5rem] p-2 sm:p-3 rounded-xl bg-blue-50/70 dark:bg-blue-900/20 hover:bg-blue-100/80 dark:hover:bg-blue-900/30 transition-colors duration-200 text-center">
                          <span className="text-xs sm:text-sm text-muted-foreground">
                            Total
                          </span>
                          <span className="font-semibold text-lg sm:text-xl">
                            {renderStatCount(projectBugsCount[project.id])}
                          </span>
                          <span className="text-[10px] sm:text-xs text-muted-foreground">
                            Bugs
                          </span>
                        </div>
                        <div className="flex flex-col items-center justify-center min-h-[5rem] p-2 sm:p-3 rounded-xl bg-yellow-50/70 dark:bg-yellow-900/20 hover:bg-yellow-100/80 dark:hover:bg-yellow-900/30 transition-colors duration-200 text-center">
                          <span className="text-xs sm:text-sm text-muted-foreground">
                            Open
                          </span>
                          <span className="font-semibold text-lg sm:text-xl text-yellow-600 dark:text-yellow-400">
                            {renderStatCount(projectOpenBugsCount[project.id])}
                          </span>
                          <span className="text-[10px] sm:text-xs text-muted-foreground">
                            Bugs
                          </span>
                        </div>
                        <div className="flex flex-col items-center justify-center min-h-[5rem] p-2 sm:p-3 rounded-xl bg-green-50/70 dark:bg-green-900/20 hover:bg-green-100/80 dark:hover:bg-green-900/30 transition-colors duration-200 text-center">
                          <span className="text-xs sm:text-sm text-muted-foreground">
                            Fixed
                          </span>
                          <span className="font-semibold text-lg sm:text-xl text-green-600 dark:text-green-400">
                            {renderStatCount(projectFixedBugsCount[project.id])}
                          </span>
                          <span className="text-[10px] sm:text-xs text-muted-foreground">
                            Bugs
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 sm:gap-3">
                        <div className="flex flex-col items-center justify-center min-h-[5rem] p-2 sm:p-3 rounded-xl bg-violet-50/70 dark:bg-violet-900/20 hover:bg-violet-100/80 dark:hover:bg-violet-900/30 transition-colors duration-200 text-center">
                          <span className="text-xs sm:text-sm text-muted-foreground">
                            Total
                          </span>
                          <span className="font-semibold text-lg sm:text-xl text-violet-600 dark:text-violet-400">
                            {renderStatCount(
                              projectUpdatesCount[project.id] ??
                                project.update_stats?.total
                            )}
                          </span>
                          <span className="text-[10px] sm:text-xs text-muted-foreground">
                            Updates
                          </span>
                        </div>
                        <div className="flex flex-col items-center justify-center min-h-[5rem] p-2 sm:p-3 rounded-xl bg-sky-50/70 dark:bg-sky-900/20 hover:bg-sky-100/80 dark:hover:bg-sky-900/30 transition-colors duration-200 text-center">
                          <span className="text-xs sm:text-sm text-muted-foreground">
                            Approved
                          </span>
                          <span className="font-semibold text-lg sm:text-xl text-sky-600 dark:text-sky-400">
                            {renderStatCount(
                              projectUpdatesApprovedCount[project.id] ??
                                project.update_stats?.approved
                            )}
                          </span>
                          <span className="text-[10px] sm:text-xs text-muted-foreground">
                            Updates
                          </span>
                        </div>
                        <div className="flex flex-col items-center justify-center min-h-[5rem] p-2 sm:p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-900/20 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/30 transition-colors duration-200 text-center">
                          <span className="text-xs sm:text-sm text-muted-foreground">
                            Done
                          </span>
                          <span className="font-semibold text-lg sm:text-xl text-emerald-600 dark:text-emerald-400">
                            {renderStatCount(
                              projectUpdatesDoneCount[project.id] ??
                                project.update_stats?.completed
                            )}
                          </span>
                          <span className="text-[10px] sm:text-xs text-muted-foreground">
                            Updates
                          </span>
                        </div>
                      </div>

                      {showProjectCompliance(project) && (
                      <div className="grid grid-cols-12 gap-2 sm:gap-3">
                        <div
                          className="col-span-4 flex flex-col items-center justify-center min-h-[5rem] p-2 sm:p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-900/20 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/30 transition-colors duration-200 text-center"
                          title="Developer compliance checks verified"
                        >
                          <span className="text-xs sm:text-sm text-muted-foreground">
                            Developer
                          </span>
                          <span className="font-semibold text-lg sm:text-xl text-emerald-600 dark:text-emerald-400">
                            {renderComplianceCount(
                              project.compliance?.developer_verified,
                              project.compliance?.developer_total
                            )}
                          </span>
                          <span className="text-[10px] sm:text-xs text-muted-foreground">
                            Compliance
                          </span>
                        </div>
                        <div
                          className="col-span-4 flex flex-col items-center justify-center min-h-[5rem] p-2 sm:p-3 rounded-xl bg-purple-50/70 dark:bg-purple-900/20 hover:bg-purple-100/80 dark:hover:bg-purple-900/30 transition-colors duration-200 text-center"
                          title="Tester compliance checks verified"
                        >
                          <span className="text-xs sm:text-sm text-muted-foreground">
                            Tester
                          </span>
                          <span className="font-semibold text-lg sm:text-xl text-purple-600 dark:text-purple-400">
                            {renderComplianceCount(
                              project.compliance?.tester_verified,
                              project.compliance?.tester_total
                            )}
                          </span>
                          <span className="text-[10px] sm:text-xs text-muted-foreground">
                            Compliance
                          </span>
                        </div>
                        <div
                          className={cn(
                            "col-span-4 flex flex-col items-center justify-center min-h-[5rem] p-2 sm:p-3 rounded-xl transition-colors duration-200 text-center",
                            isCompliancePipelineSatisfied(project.compliance)
                              ? "bg-blue-50/70 dark:bg-blue-900/20 hover:bg-blue-100/80 dark:hover:bg-blue-900/30"
                              : "bg-slate-50/70 dark:bg-slate-900/20 hover:bg-slate-100/80 dark:hover:bg-slate-900/30"
                          )}
                          title={
                            isCompliancePipelineSatisfied(project.compliance)
                              ? project.compliance?.emergency_bypass
                                ? "Admin verified via emergency bypass"
                                : "Admin final lock is verified"
                              : "Admin has not verified this project"
                          }
                        >
                          <span className="text-xs sm:text-sm text-muted-foreground">
                            Admin
                          </span>
                          <span
                            className={cn(
                              "font-semibold text-sm sm:text-base leading-tight",
                              isCompliancePipelineSatisfied(project.compliance)
                                ? "text-blue-600 dark:text-blue-400"
                                : "text-muted-foreground"
                            )}
                          >
                            {renderAdminComplianceStatus(project.compliance)}
                          </span>
                          <span className="text-[10px] sm:text-xs text-muted-foreground">
                            {project.compliance?.emergency_bypass
                              ? "Bypass"
                              : "Status"}
                          </span>
                        </div>
                      </div>
                      )}
                    </div>

                    {/* Enhanced Team Stats */}
                    <div className="flex items-center justify-between mt-1 p-2 sm:p-3 rounded-lg bg-gray-50/70 dark:bg-gray-800/20 hover:bg-gray-100/80 dark:hover:bg-gray-800/30 transition-colors duration-200">
                      <div className="flex items-center">
                        <Users className="h-4 w-4 sm:h-5 sm:w-5 mr-2 text-primary" />
                        <span className="text-sm sm:text-base font-medium">
                          Team
                        </span>
                      </div>
                      <div className="flex items-center gap-2 sm:gap-3">
                        <div
                          className="flex items-center gap-1"
                          title="Developers"
                        >
                          <Code className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-emerald-600" />
                          <span className="text-xs sm:text-sm">
                            {renderStatCount(projectMemberCounts[project.id]?.developers)}
                          </span>
                        </div>
                        <div
                          className="flex items-center gap-1"
                          title="Testers"
                        >
                          <TestTube className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-purple-600" />
                          <span className="text-xs sm:text-sm">
                            {renderStatCount(projectMemberCounts[project.id]?.testers)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1" title="Admins">
                          <Shield className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-blue-600" />
                          <span className="text-xs sm:text-sm">
                            {/* Assume all admins have access */}
                            {currentUser?.role === "admin" ? "1+" : "1"}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
                {canUseProjectActions && (
                <CardFooter className="relative pt-2 mt-auto p-4 sm:p-5">
                  {(() => {
                    const showComplianceBtn =
                      canUseProjectActions &&
                      showProjectCompliance(project);
                    const showCopyBtn =
                      (currentUser?.role === "admin" ||
                        currentUser?.role === "tester") &&
                      canUseProjectActions;
                    const showPrintBtn = currentUser?.role === "admin";
                    const showDeleteBtn = currentUser?.role === "admin";
                    /** Why: Secondary actions fill the 2-col grid in order; an odd last one spans full width. */
                    const secondaryActions = [
                      showComplianceBtn && "compliance",
                      showCopyBtn && "copy",
                      showPrintBtn && "print",
                      showDeleteBtn && "delete",
                    ].filter(Boolean);
                    const spansFull = (action: string) =>
                      secondaryActions.length % 2 === 1 &&
                      secondaryActions[secondaryActions.length - 1] === action;
                    const copySpansFull = spansFull("copy");
                    const printSpansFull = spansFull("print");
                    const deleteSpansFull = spansFull("delete");
                    const complianceSpansFull = spansFull("compliance");

                    return (
                  <div className="grid grid-cols-2 gap-2 w-full">
                    {((currentUser?.role === "developer" && activeTab === "my-projects") ||
                      currentUser?.role === "admin" ||
                      currentUser?.role === "tester") && (
                      <Button
                        asChild
                        variant="default"
                        className="h-11 w-full min-w-0 px-2 bg-gradient-to-r from-blue-600 to-emerald-600 hover:from-blue-700 hover:to-emerald-700 text-white font-semibold shadow-lg hover:shadow-xl transition-all duration-300"
                      >
                        <Link
                          to={
                            currentUser?.role
                              ? `/${currentUser.role}/projects/${project.id}`
                              : `/projects/${project.id}`
                          }
                          state={listFromState}
                          className="inline-flex w-full items-center justify-center"
                        >
                          View
                        </Link>
                      </Button>
                    )}
                    {canReportBug(currentUser?.role) &&
                      ((currentUser?.role === "developer" && activeTab === "my-projects") ||
                        currentUser?.role === "admin" ||
                        currentUser?.role === "tester") && (
                      <Button
                        asChild
                        variant="outline"
                        className="h-11 w-full min-w-0 px-2 border-orange-200 dark:border-orange-800 hover:bg-orange-50 dark:hover:bg-orange-950/20 text-orange-700 dark:text-orange-300 font-semibold shadow-sm hover:shadow-md transition-all duration-300"
                      >
                        <Link
                          to={
                            currentUser?.role
                              ? `/${currentUser.role}/bugs/new?projectId=${project.id}`
                              : `/bugs/new?projectId=${project.id}`
                          }
                          state={{
                            from: currentUser?.role
                              ? `/${currentUser.role}/projects`
                              : "/projects",
                          }}
                          className="inline-flex w-full items-center justify-center gap-1.5"
                        >
                          <Bug className="h-4 w-4 shrink-0" />
                          <span className="truncate text-xs sm:text-sm">Report</span>
                        </Link>
                      </Button>
                    )}
                    {showComplianceBtn && (
                    <Button
                      asChild
                      variant="outline"
                      className={cn(
                        "h-11 w-full min-w-0 px-2 rounded-xl border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900/40 text-slate-700 dark:text-slate-200 font-semibold shadow-sm hover:shadow-md transition-all duration-300",
                        complianceSpansFull && "col-span-2"
                      )}
                    >
                      <Link
                        to={
                          currentUser?.role
                            ? `/${currentUser.role}/projects/${project.id}/compliance`
                            : `/projects/${project.id}/compliance`
                        }
                        className="inline-flex w-full items-center justify-center gap-1.5"
                      >
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                        <span className="truncate text-xs sm:text-sm">Compliance</span>
                      </Link>
                    </Button>
                    )}
                    {showCopyBtn && (
                      <Button
                        type="button"
                        variant="outline"
                        className={cn(
                          "h-11 w-full min-w-0 px-2 rounded-xl border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 font-semibold shadow-sm hover:shadow-md transition-all duration-300",
                          copySpansFull && "col-span-2"
                        )}
                        title="Copy project details or pin message for WhatsApp"
                        onClick={() => openCopyDialog(project)}
                      >
                        <Copy className="h-4 w-4 shrink-0" />
                        <span className="truncate text-xs sm:text-sm ml-1.5">
                          Copy
                        </span>
                      </Button>
                    )}
                    {showPrintBtn && (
                      <Button
                        type="button"
                        variant="outline"
                        className={cn(
                          "h-11 w-full min-w-0 px-2 rounded-xl border-sky-200 dark:border-sky-800 hover:bg-sky-50 dark:hover:bg-sky-950/20 text-sky-700 dark:text-sky-300 font-semibold shadow-sm hover:shadow-md transition-all duration-300",
                          printSpansFull && "col-span-2"
                        )}
                        title="Print project briefing on the USB thermal printer (Chrome / Edge)"
                        onClick={() => openPrintDialog(project)}
                      >
                        <Printer className="h-4 w-4 shrink-0" />
                        <span className="truncate text-xs sm:text-sm ml-1.5">Print</span>
                      </Button>
                    )}
                    {showDeleteBtn && (
                      <Button
                        variant="destructive"
                        className={cn(
                          "w-full h-11 shadow-sm hover:shadow-md transition-all duration-200",
                          deleteSpansFull && "col-span-2"
                        )}
                        title="You can only delete projects that have no team members or bugs"
                        onClick={() => {
                          setProjectToDelete(project.id);
                          setIsDeleteDialogOpen(true);
                        }}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                    );
                  })()}
                </CardFooter>
                )}
                {!isAssigned &&
                (currentUser?.role === "developer" || currentUser?.role === "tester") ? (
                  <CardFooter className="relative mt-auto border-t border-dashed border-gray-200/80 bg-gray-50/60 p-4 dark:border-gray-800/80 dark:bg-gray-900/40 sm:p-5">
                    <div className="flex w-full items-center justify-center gap-2 text-center text-xs text-muted-foreground sm:text-sm">
                      <Lock className="h-4 w-4 shrink-0" />
                      <span>Overview only — assigned members can open this project</span>
                    </div>
                  </CardFooter>
                ) : null}
              </Card>
            </motion.div>
            );
          })}
        </div>
        )}
      </>
    );
  }

  return (
    <ListPageShell>
        <ListPageHeader
          icon={<FolderKanban className="h-5 w-5 sm:h-6 sm:w-6" />}
          title="Projects"
          description="Manage your projects and track bugs"
          accentBarClassName="from-blue-600 to-emerald-600"
          count={
            isLoading ? undefined : userProjectsCount
          }
          loading={isLoading}
          countIcon={<FolderKanban className="h-5 w-5" />}
          actions={
            currentUser?.role === "admin" ? (
              <Button
                asChild
                className="h-11 sm:h-12 text-sm sm:text-base w-full sm:w-auto"
                aria-label="Create a new project"
              >
                <Link to={`/${currentUser.role}/projects/new`}>
                  <Plus className="mr-2 h-4 w-4 sm:h-5 sm:w-5" /> New Project
                </Link>
              </Button>
            ) : undefined
          }
        />

        {/* Admin and Developer Tabs */}
        {(currentUser?.role === "admin" || currentUser?.role === "developer") ? (
          <Tabs
            value={tabFromUrl}
            onValueChange={handleTabChange}
            className="w-full"
          >
            <ListPageTabsShell>
                <ListPageTabTrigger value="all-projects">
                    <FolderKanban className="h-4 w-4 sm:h-5 sm:w-5 mr-1.5 sm:mr-2 shrink-0" />
                    <span className="hidden sm:inline truncate">All Projects</span>
                    <span className="sm:hidden truncate">All</span>
                    <span className="ml-1 sm:ml-2 px-1.5 sm:px-2 py-0.5 sm:py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded-full text-[10px] sm:text-xs font-bold shrink-0">
                      {allProjectsCount}
                    </span>
                  </ListPageTabTrigger>
                  <ListPageTabTrigger value="my-projects">
                    <Users className="h-4 w-4 sm:h-5 sm:w-5 mr-1.5 sm:mr-2 shrink-0" />
                    <span className="hidden sm:inline truncate">
                      {currentUser?.role === "admin" ? "My Projects" : "Assigned Projects"}
                    </span>
                    <span className="sm:hidden truncate">
                      {currentUser?.role === "admin" ? "My" : "Assigned"}
                    </span>
                    <span className="ml-1 sm:ml-2 px-1.5 sm:px-2 py-0.5 sm:py-1 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 rounded-full text-[10px] sm:text-xs font-bold shrink-0">
                      {myProjectsCount}
                    </span>
                  </ListPageTabTrigger>
            </ListPageTabsShell>

            <TabsContent value="all-projects" className={LIST_TABS_CONTENT}>
              {renderProjectsContent("all-projects")}
            </TabsContent>
            <TabsContent value="my-projects" className={LIST_TABS_CONTENT}>
              {renderProjectsContent("my-projects")}
            </TabsContent>
          </Tabs>
        ) : (
          <div className="space-y-6 sm:space-y-8">
            {renderProjectsContent()}
          </div>
        )}

      {/* Delete Dialog */}
      {isDeleteDialogOpen && (
        <>
          {console.log("Rendering delete dialog for project:", projectToDelete)}
          <div 
            style={{ 
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 99999,
              backgroundColor: 'rgba(0, 0, 0, 0.8)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '100vw',
              height: '100vh'
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                console.log("Backdrop clicked, closing dialog");
                setProjectToDelete(null);
                setIsDeleteDialogOpen(false);
              }
            }}
          >
            <div 
              style={{
                backgroundColor: 'white',
                padding: '32px',
                borderRadius: '12px',
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
                maxWidth: '500px',
                width: '90%',
                border: '2px solid #ef4444',
                position: 'relative'
              }}
            >
              <h2 style={{ 
                fontSize: '24px', 
                fontWeight: 'bold', 
                marginBottom: '16px', 
                color: '#1f2937' 
              }}>
                🗑️ Delete Project?
              </h2>
              <p style={{ 
                color: '#6b7280', 
                marginBottom: '24px',
                fontSize: '16px'
              }}>
                This action cannot be undone. This will permanently delete the project.
              </p>
              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                <button
                  onClick={() => {
                    console.log("Cancel clicked");
                    setProjectToDelete(null);
                    setIsDeleteDialogOpen(false);
                  }}
                  style={{
                    padding: '12px 24px',
                    border: '1px solid #d1d5db',
                    borderRadius: '6px',
                    backgroundColor: 'white',
                    color: '#374151',
                    cursor: 'pointer',
                    fontSize: '14px',
                    fontWeight: '500'
                  }}
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    console.log("Delete confirmed for project:", projectToDelete);
                    projectToDelete && handleDelete(projectToDelete, false);
                  }}
                  style={{
                    padding: '12px 24px',
                    border: 'none',
                    borderRadius: '6px',
                    backgroundColor: '#dc2626',
                    color: 'white',
                    cursor: 'pointer',
                    fontSize: '14px',
                    fontWeight: '500'
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Error Dialog for Delete Constraints */}
      <AlertDialog
        open={isErrorDialogOpen}
        onOpenChange={(open) => {
          setIsErrorDialogOpen(open);
          if (!open) {
            setDeleteErrorMessage("");
            if (!open && projectToDelete) setProjectToDelete(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-destructive" />
              Cannot Delete Project
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="text-left">
                <p className="mb-4">{deleteErrorMessage}</p>

                <div className="mt-4 bg-muted p-3 rounded-md text-sm">
                  <div className="font-medium mb-2">
                    Before deleting a project:
                  </div>
                  <ul className="list-disc pl-5 space-y-1">
                    <li>Remove all team members from the project</li>
                    <li>Resolve or reassign all bugs in the project</li>
                  </ul>
                </div>

                <div className="mt-4 bg-yellow-50 dark:bg-yellow-900/20 p-3 rounded-md text-sm border border-yellow-200 dark:border-yellow-800">
                  <div className="font-medium mb-2 flex items-center">
                    <AlertCircle className="h-4 w-4 mr-2 text-yellow-600 dark:text-yellow-400" />
                    Alternative: Force Delete
                  </div>
                  <div className="mb-2">
                    You can also force delete this project, which will
                    automatically delete:
                  </div>
                  <ul className="list-disc pl-5 space-y-1 text-yellow-700 dark:text-yellow-300">
                    <li>All team member associations</li>
                    <li>
                      All bugs and their fixes associated with this project
                    </li>
                  </ul>
                  <div className="mt-2 text-yellow-700 dark:text-yellow-300 font-medium">
                    Warning: This action cannot be undone!
                  </div>
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="sm:mr-auto">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                console.log("Force delete confirmed for project:", projectToDelete);
                if (projectToDelete) {
                  handleDelete(projectToDelete, true);
                }
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 flex items-center gap-2"
            >
              <AlertCircle className="h-4 w-4" /> Force Delete Project
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <UndoDeleteNotificationPortal
        open={isCountingDown && !!projectToUndo}
        title="Project Deleted"
        itemName={projectToUndo?.name ?? ""}
        timeLeft={timeLeft}
        duration={10}
        onUndo={handleUndoClick}
        onConfirmNow={confirmDelete}
      />

      <ProjectCopyDialog
        project={
          copyProject
            ? { id: copyProject.id, name: copyProject.name }
            : null
        }
        onClose={closeCopyDialog}
        loadData={loadCopyProjectData}
      />

      {currentUser?.role === "admin" && (
        <ProjectPrintDialog
          project={printProject ? { id: printProject.id, name: printProject.name } : null}
          onClose={closePrintDialog}
          loadData={loadPrintProjectData}
          printedBy={currentUser.username}
        />
      )}
    </ListPageShell>
  );
};

export default Projects;
