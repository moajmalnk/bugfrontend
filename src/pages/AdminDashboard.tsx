import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { DashboardPeriodFilter } from "@/components/dashboard/DashboardPeriodFilter";
import {
  OpsDashboardKpiSkeleton,
  OpsKpiSectionSkeleton,
} from "@/components/dashboard/OpsKpiCardSkeleton";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/AuthContext";
import { toLocalCalendarDateString } from "@/lib/dateUtils";
import { cn, getEffectiveRole, hasPermissionOrAdmin, isAttendanceRosterUser } from "@/lib/utils";
import { isSuperAdminUser } from "@/lib/roleBadge";
import { usePermissions } from "@/hooks/usePermissions";
import {
  formatProjectDate,
  getProjectStatusLabel,
  Project,
  ProjectStatus,
} from "@/lib/utils/projectUtils";
import {
  formatCalendarMonthRange,
  formatCalendarMonthTitle,
  getCalendarMonthPeriod,
  getCalendarMonthStart,
} from "@/lib/workPeriodUtils";
import { bugService } from "@/services/bugService";
import { projectService } from "@/services/projectService";
import { updateService, type Update } from "@/services/updateService";
import { userService } from "@/services/userService";
import { RecentDeadlineRemindersPanel } from "@/components/dashboard/RecentDeadlineRemindersPanel";
import { RetestsHistoryPanel } from "@/components/dashboard/RetestsHistoryPanel";
import { MonthlyOpsTimelinePanel } from "@/components/dashboard/MonthlyOpsTimelinePanel";
import { UserAvatar } from "@/components/users/UserAvatar";
import { TeamBirthdayBanner } from "@/components/dashboard/TeamBirthdayBanner";
import { DeadlineTable, type DeadlineBucket, type ProjectHealth } from "@/components/dashboard/DeadlineTable";
import { StatusBugsTable } from "@/components/dashboard/StatusBugsTable";
import { PendingsTab } from "@/components/dashboard/PendingsTab";
import { Bug, User } from "@/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  BarChart3,
  Bug as BugIcon,
  Calendar,
  CalendarClock,
  CalendarDays,
  CalendarOff,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  ListChecks,
  Clock,
  FolderKanban,
  Hourglass,
  Infinity,
  LayoutDashboard,
  Lock,
  Megaphone,
  PlusCircle,
  RefreshCw,
  Rocket,
  Target,
  Timer,
  TrendingUp,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";


type DashboardTab =
  | "overview"
  | "pendings"
  | "projects"
  | "updates"
  | "bugs-fixes"
  | "analytics"
  | "team"
  | "work";

const DASHBOARD_TABS: DashboardTab[] = [
  "overview",
  "pendings",
  "projects",
  "updates",
  "bugs-fixes",
  "analytics",
  "team",
  "work",
];

const DASHBOARD_TAB_ITEMS: {
  value: DashboardTab;
  label: string;
  icon: LucideIcon;
}[] = [
  { value: "overview", label: "Overview", icon: LayoutDashboard },
  { value: "pendings", label: "Pendings", icon: ListChecks },
  { value: "projects", label: "Projects", icon: FolderKanban },
  { value: "updates", label: "Updates", icon: Megaphone },
  { value: "bugs-fixes", label: "Bugs & Fixes", icon: BugIcon },
  { value: "analytics", label: "Analytics", icon: BarChart3 },
  { value: "team", label: "Team", icon: Users },
  { value: "work", label: "Work retention", icon: Hourglass },
];

function parseDashboardTab(value: string | null): DashboardTab {
  if (value && DASHBOARD_TABS.includes(value as DashboardTab)) {
    return value as DashboardTab;
  }
  return "overview";
}


type BugStatusCounts = {
  pending: number;
  in_progress: number;
  fixed: number;
  declined: number;
  rejected: number;
  duplicate: number;
  total: number;
  open: number;
};

type PriorityCounts = { high: number; medium: number; low: number };

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function parseDateOnly(value?: string | null): Date | null {
  if (!value) return null;
  const raw = value.slice(0, 10);
  const date = new Date(`${raw}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function daysBetween(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / 86400000);
}

function classifyDeadline(
  deadline: Date | null,
  today: Date
): { bucket: DeadlineBucket; daysUntil: number | null } {
  if (!deadline) return { bucket: "none", daysUntil: null };
  const days = daysBetween(today, deadline);
  if (days < 0) return { bucket: "overdue", daysUntil: days };
  if (days === 0) return { bucket: "today", daysUntil: 0 };
  if (days <= 7) return { bucket: "week", daysUntil: days };
  return { bucket: "later", daysUntil: days };
}

function statusBadgeClass(status: ProjectStatus): string {
  switch (status) {
    case "active":
      return "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200";
    case "release_ready":
      return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200";
    case "completed":
      return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200";
    case "archived":
      return "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200";
    default:
      return "";
  }
}

function priorityBadgeClass(priority: Bug["priority"]): string {
  if (priority === "high") return "bg-red-600 text-white dark:bg-red-600 dark:text-white";
  if (priority === "medium") return "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200";
  return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200";
}

function deadlineLabel(bucket: DeadlineBucket, daysUntil: number | null): string {
  if (bucket === "none" || daysUntil === null) return "No deadline";
  if (bucket === "overdue") return `${Math.abs(daysUntil)}d overdue`;
  if (bucket === "today") return "Due today";
  if (daysUntil === 1) return "1 day left";
  return `${daysUntil} days left`;
}

function deadlineTone(bucket: DeadlineBucket): string {
  if (bucket === "overdue") return "text-red-600 dark:text-red-400";
  if (bucket === "today") return "text-orange-600 dark:text-orange-400";
  if (bucket === "week") return "text-amber-600 dark:text-amber-400";
  return "text-muted-foreground";
}

function updateStatusBadgeClass(status: Update["status"]): string {
  switch (status) {
    case "pending":
      return "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200";
    case "approved":
      return "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200";
    case "completed":
      return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200";
    case "declined":
      return "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200";
    default:
      return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200";
  }
}

function updateTypeLabel(type: Update["type"]): string {
  if (type === "updation") return "Update";
  if (type === "maintenance") return "Maintenance";
  return "Feature";
}

function formatShortDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let currentIndex = 0;
  const workers = new Array(Math.min(concurrency, items.length)).fill(null).map(async () => {
    while (currentIndex < items.length) {
      const index = currentIndex++;
      results[index] = await mapper(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

type BugStatusKey = "pending" | "in_progress" | "fixed" | "declined" | "rejected" | "duplicate";

function sortByPriorityThenDate(bugs: Bug[]): Bug[] {
  const priorityRank = { high: 0, medium: 1, low: 2 };
  return bugs.slice().sort((a, b) => {
    if (priorityRank[a.priority] !== priorityRank[b.priority]) {
      return priorityRank[a.priority] - priorityRank[b.priority];
    }
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}

async function loadDashboardData() {
  const today = startOfDay(new Date());
  const listLimit = import.meta.env.DEV ? 20 : 40;
  const bugFetchConcurrency = import.meta.env.DEV ? 1 : 2;
  const bugStatuses: BugStatusKey[] = [
    "pending",
    "in_progress",
    "fixed",
    "declined",
    "rejected",
    "duplicate",
  ];

  const [projects, users, lifetimeStats, allUpdates] = await Promise.all([
    projectService.getProjects(),
    userService.getUsers(),
    bugService.getDashboardStats(),
    updateService.getUpdates().catch(() => [] as Awaited<ReturnType<typeof updateService.getUpdates>>),
  ]);

  // Why: Stagger bug-list fetches — 9 parallel /br-api calls trigger Vercel 429.
  const bugResults = await mapWithConcurrency(bugStatuses, bugFetchConcurrency, (status) =>
    bugService.getBugs({ page: 1, limit: listLimit, status })
  );
  const [
    pendingResult,
    progressResult,
    fixedResult,
    declinedResult,
    rejectedResult,
    duplicateResult,
  ] = bugResults;

  const updatesByProject = new Map<string, number>();
  const updateStatusCounts = {
    pending: 0,
    approved: 0,
    declined: 0,
    completed: 0,
  };
  const updateTypeCounts = {
    feature: 0,
    updation: 0,
    maintenance: 0,
  };

  allUpdates.forEach((u) => {
    const pid = String(u.project_id || "");
    if (pid) {
      updatesByProject.set(pid, (updatesByProject.get(pid) || 0) + 1);
    }
    if (u.status in updateStatusCounts) {
      updateStatusCounts[u.status as keyof typeof updateStatusCounts] += 1;
    }
    if (u.type in updateTypeCounts) {
      updateTypeCounts[u.type as keyof typeof updateTypeCounts] += 1;
    }
  });

  const recentUpdates = allUpdates
    .slice()
    .sort(
      (a, b) =>
        new Date(b.updated_at || b.created_at).getTime() -
        new Date(a.updated_at || a.created_at).getTime()
    );

  const bugCounts: BugStatusCounts = {
    pending: lifetimeStats.pending,
    in_progress: lifetimeStats.in_progress,
    fixed: lifetimeStats.fixed,
    declined: lifetimeStats.declined,
    rejected: lifetimeStats.rejected,
    duplicate: lifetimeStats.duplicate ?? 0,
    open: lifetimeStats.open,
    total: lifetimeStats.total,
  };

  const bugsByStatus: Record<BugStatusKey, Bug[]> = {
    pending: sortByPriorityThenDate(pendingResult.bugs || []),
    in_progress: sortByPriorityThenDate(progressResult.bugs || []),
    fixed: (fixedResult.bugs || [])
      .slice()
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()),
    declined: sortByPriorityThenDate(declinedResult.bugs || []),
    rejected: sortByPriorityThenDate(rejectedResult.bugs || []),
    duplicate: sortByPriorityThenDate(duplicateResult.bugs || []),
  };

  const openBugs = sortByPriorityThenDate([
    ...bugsByStatus.pending,
    ...bugsByStatus.in_progress,
  ]);

  const scaledPriority: PriorityCounts = {
    high: lifetimeStats.open_priority?.high ?? 0,
    medium: lifetimeStats.open_priority?.medium ?? 0,
    low: lifetimeStats.open_priority?.low ?? 0,
  };

  const trackableProjects = projects.filter(
    (p) => p.status === "active" || p.status === "release_ready"
  );

  // Prefer embedded bug_stats from projects list (SQL COUNT) — avoid N×1000 fetches
  const perProject: ProjectHealth[] = trackableProjects.map((project) => {
    const stats = project.bug_stats;
    const deadline = parseDateOnly(project.deadline_date);
    const { bucket, daysUntil } = classifyDeadline(deadline, today);
    return {
      project,
      openBugs: stats?.open ?? 0,
      highBugs: 0,
      fixedBugs: stats?.fixed ?? 0,
      updatesCount: updatesByProject.get(String(project.id)) || 0,
      totalBugs: stats?.total ?? 0,
      deadline,
      bucket,
      daysUntil,
    };
  });

  const overdue = perProject
    .filter((h) => h.bucket === "overdue")
    .sort((a, b) => (a.daysUntil ?? 0) - (b.daysUntil ?? 0));

  const upcoming = perProject
    .filter((h) => h.bucket === "today" || h.bucket === "week")
    .sort((a, b) => (a.daysUntil ?? 99) - (b.daysUntil ?? 99));

  // Why: Ops KPI focuses on immediate deadlines (today + tomorrow), not the full 7-day bucket.
  const dueTodayTomorrow = perProject
    .filter((h) => h.daysUntil === 0 || h.daysUntil === 1)
    .sort((a, b) => (a.daysUntil ?? 99) - (b.daysUntil ?? 99));

  const releaseReady = perProject
    .filter((h) => h.project.status === "release_ready")
    .sort((a, b) => {
      const bucketRank = { overdue: 0, today: 1, week: 2, later: 3, none: 4 };
      if (bucketRank[a.bucket] !== bucketRank[b.bucket]) {
        return bucketRank[a.bucket] - bucketRank[b.bucket];
      }
      return b.openBugs - a.openBugs;
    });

  const projectHealthRows = perProject
    .filter((h) => h.project.status !== "release_ready")
    .slice()
    .sort((a, b) => {
      const bucketRank = { overdue: 0, today: 1, week: 2, later: 3, none: 4 };
      if (bucketRank[a.bucket] !== bucketRank[b.bucket]) {
        return bucketRank[a.bucket] - bucketRank[b.bucket];
      }
      return b.openBugs - a.openBugs;
    });

  const highOpenFromProjects = scaledPriority.high;

  const deadlineBuckets = {
    overdue: perProject.filter((h) => h.bucket === "overdue").length,
    today: perProject.filter((h) => h.bucket === "today").length,
    week: perProject.filter((h) => h.bucket === "week").length,
    later: perProject.filter((h) => h.bucket === "later").length,
    none: perProject.filter((h) => h.bucket === "none").length,
  };

  const projectStatusCounts = {
    active: projects.filter((p) => p.status === "active").length,
    release_ready: projects.filter((p) => p.status === "release_ready").length,
    completed: projects.filter((p) => p.status === "completed").length,
    archived: projects.filter((p) => p.status === "archived").length,
  };

  const activeUsers = users.filter((u) => u.account_active !== 0);
  const userTotals = {
    total: users.length,
    active: activeUsers.length,
    inactive: users.length - activeUsers.length,
  };
  // Why: Hours / check-in pool = developers, creators, CODO testers (not admins/clients).
  const trackableUsers = activeUsers.filter((u) => isAttendanceRosterUser(u));
  const checkedIn = trackableUsers.filter((u) => u.checked_in_today && !u.on_leave_today);
  const onlineNow = activeUsers.filter((u) => u.status === "active" || u.status === "idle");
  const onLeave = trackableUsers.filter((u) => Boolean(u.on_leave_today));
  // Why: Approved leave is not "still offline" — keep leave out of not-checked-in.
  const notCheckedIn = trackableUsers.filter(
    (u) => !u.checked_in_today && !u.on_leave_today
  );

  return {
    projects,
    overdue,
    upcoming,
    dueTodayTomorrow,
    releaseReady,
    projectHealthRows,
    bugCounts,
    bugsByStatus,
    openBugs,
    scaledPriority,
    highOpenFromProjects,
    deadlineBuckets,
    projectStatusCounts,
    trackableUsers,
    checkedIn,
    onlineNow,
    onLeave,
    notCheckedIn,
    userTotals,
    trackableCount: trackableProjects.length,
    updates: recentUpdates,
    updateStatusCounts,
    updateTypeCounts,
    updatesTotal: allUpdates.length,
  };
}

const statusChartConfig = {
  pending: { label: "Pending", color: "#f59e0b" },
  in_progress: { label: "In progress", color: "#3b82f6" },
  fixed: { label: "Fixed", color: "#10b981" },
  declined: { label: "Declined", color: "#94a3b8" },
  rejected: { label: "Rejected", color: "#f43f5e" },
  duplicate: { label: "Duplicate", color: "#8b5cf6" },
} satisfies ChartConfig;

const priorityChartConfig = {
  high: { label: "High", color: "#ef4444" },
  medium: { label: "Medium", color: "#f59e0b" },
  low: { label: "Low", color: "#64748b" },
} satisfies ChartConfig;

const deadlineChartConfig = {
  overdue: { label: "Overdue", color: "#ef4444" },
  today: { label: "Due today", color: "#f97316" },
  week: { label: "This week", color: "#eab308" },
  later: { label: "Later", color: "#3b82f6" },
  none: { label: "No deadline", color: "#94a3b8" },
} satisfies ChartConfig;

const projectStatusChartConfig = {
  active: { label: "Ongoing", color: "#3b82f6" },
  release_ready: { label: "Release ready", color: "#10b981" },
  completed: { label: "Completed", color: "#64748b" },
  archived: { label: "Archived", color: "#a855f7" },
} satisfies ChartConfig;

const attendanceChartConfig = {
  checkedIn: { label: "Checked in", color: "#10b981" },
  onLeave: { label: "On leave", color: "#14b8a6" },
  notCheckedIn: { label: "Not checked in", color: "#f59e0b" },
} satisfies ChartConfig;

const topProjectsChartConfig = {
  open: { label: "Open bugs", color: "#f59e0b" },
  fixed: { label: "Fixed", color: "#10b981" },
} satisfies ChartConfig;

const updateStatusChartConfig = {
  pending: { label: "Pending", color: "#f59e0b" },
  approved: { label: "Approved", color: "#3b82f6" },
  completed: { label: "Completed", color: "#10b981" },
  declined: { label: "Declined", color: "#f43f5e" },
} satisfies ChartConfig;

const updateTypeChartConfig = {
  feature: { label: "Feature", color: "#8b5cf6" },
  updation: { label: "Update", color: "#0ea5e9" },
  maintenance: { label: "Maintenance", color: "#64748b" },
} satisfies ChartConfig;

const PANEL =
  "relative overflow-hidden rounded-2xl border border-gray-200/50 dark:border-gray-700/50 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm shadow-lg";

function SectionTitle({
  icon: Icon,
  title,
  description,
  gradient = "from-blue-500 to-indigo-600",
  action,
}: {
  icon: typeof LayoutDashboard;
  title: string;
  description?: string;
  gradient?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3 min-w-0">
        <div className={cn("p-2.5 rounded-xl shadow-lg text-white shrink-0 bg-gradient-to-br", gradient)}>
          <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white tracking-tight">
            {title}
          </h2>
          {description ? (
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{description}</p>
          ) : null}
        </div>
      </div>
      {action}
    </div>
  );
}

function ChartCard({
  title,
  description,
  children,
  className,
  icon: Icon = BarChart3,
  gradient = "from-blue-500 to-indigo-600",
}: {
  title: string;
  description: string;
  children: ReactNode;
  className?: string;
  icon?: typeof BarChart3;
  gradient?: string;
}) {
  return (
    <div className={cn(PANEL, "group transition-all duration-300 hover:shadow-xl hover:-translate-y-0.5", className)}>
      <div className="absolute inset-0 bg-gradient-to-br from-blue-50/25 via-transparent to-emerald-50/15 dark:from-blue-950/10 dark:via-transparent dark:to-emerald-950/10 pointer-events-none" />
      <div className="relative p-5 sm:p-6">
        <div className="flex items-start gap-3 mb-5">
          <div className={cn("p-2 rounded-xl shadow text-white shrink-0 bg-gradient-to-br", gradient)}>
            <Icon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">{title}</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">{description}</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

function BugPipelineCard({
  bugCounts,
  role,
}: {
  bugCounts: BugStatusCounts;
  role: string;
}) {
  const rows = [
    {
      label: "Pending",
      value: bugCounts.pending,
      className: "bg-amber-500",
      // 12-grid: 3+2+3+2+2 = 12 on lg; md 4+4+4 / 6+6
      span: "col-span-12 sm:col-span-6 lg:col-span-2",
    },
    {
      label: "In progress",
      value: bugCounts.in_progress,
      className: "bg-blue-500",
      span: "col-span-12 sm:col-span-6 lg:col-span-2",
    },
    {
      label: "Fixed",
      value: bugCounts.fixed,
      className: "bg-emerald-500",
      span: "col-span-12 sm:col-span-6 lg:col-span-2",
    },
    {
      label: "Declined",
      value: bugCounts.declined,
      className: "bg-slate-400",
      span: "col-span-12 sm:col-span-6 lg:col-span-2",
    },
    {
      label: "Rejected",
      value: bugCounts.rejected,
      className: "bg-rose-400",
      span: "col-span-12 sm:col-span-6 lg:col-span-2",
    },
    {
      label: "Duplicate",
      value: bugCounts.duplicate,
      className: "bg-violet-500",
      span: "col-span-12 sm:col-span-6 lg:col-span-2",
    },
  ];

  return (
    <div className={cn(PANEL, "transition-all duration-300 hover:shadow-xl")}>
      <div className="absolute inset-0 bg-gradient-to-br from-orange-50/25 via-transparent to-blue-50/15 dark:from-orange-950/10 dark:via-transparent dark:to-blue-950/10 pointer-events-none" />
      <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-orange-500 via-blue-500 to-emerald-500" />
      <div className="relative p-5 sm:p-6 pl-6 space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-gradient-to-br from-orange-500 to-red-600 text-white shadow-lg shrink-0">
              <BugIcon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">
                Bug pipeline
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Organization-wide status breakdown
                {bugCounts.total > 0 ? (
                  <span className="text-gray-400 dark:text-gray-500">
                    {" "}
                    · {bugCounts.total.toLocaleString()} total
                  </span>
                ) : null}
              </p>
            </div>
          </div>
          <Button
            asChild
            variant="outline"
            className="h-10 shrink-0 font-semibold border-gray-200 dark:border-gray-700 hover:bg-orange-50 dark:hover:bg-orange-950/30 hover:border-orange-300 dark:hover:border-orange-700 hover:text-orange-700 dark:hover:text-orange-300"
          >
            <Link to={`/${role}/bugs`}>
              Open bugs list
              <ArrowRight className="h-4 w-4 ml-2" />
            </Link>
          </Button>
        </div>

        <div className="grid grid-cols-12 gap-3 sm:gap-4">
          {rows.map((item) => {
            const pct =
              bugCounts.total > 0 ? Math.round((item.value / bugCounts.total) * 100) : 0;
            return (
              <div
                key={item.label}
                className={cn(
                  "space-y-1.5 rounded-xl border border-gray-100/80 dark:border-gray-800/80 bg-white/50 dark:bg-gray-900/30 p-3 sm:p-3.5",
                  item.span
                )}
              >
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-muted-foreground truncate">{item.label}</span>
                  <span className="tabular-nums font-semibold text-gray-900 dark:text-white shrink-0">
                    {item.value.toLocaleString()}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className={cn("h-full rounded-full transition-all", item.className)}
                    style={{ width: `${Math.max(pct, item.value > 0 ? 2 : 0)}%` }}
                  />
                </div>
                <p className="text-xs text-muted-foreground tabular-nums">{pct}%</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function BugsFixesStatusPanel({
  data,
  role,
  defaultStatus = "pending",
}: {
  data: NonNullable<Awaited<ReturnType<typeof loadDashboardData>>>;
  role: string;
  defaultStatus?: BugStatusKey | "open";
}) {
  const [statusFilter, setStatusFilter] = useState<BugStatusKey | "open">(defaultStatus);
  const [tabSheetOpen, setTabSheetOpen] = useState(false);

  const statusTabs: { key: BugStatusKey | "open"; label: string; count: number }[] = [
    { key: "open", label: "Open", count: data.bugCounts.open },
    { key: "pending", label: "Pending", count: data.bugCounts.pending },
    { key: "in_progress", label: "In progress", count: data.bugCounts.in_progress },
    { key: "fixed", label: "Fixed", count: data.bugCounts.fixed },
    { key: "declined", label: "Declined", count: data.bugCounts.declined },
    { key: "rejected", label: "Rejected", count: data.bugCounts.rejected },
    { key: "duplicate", label: "Duplicate", count: data.bugCounts.duplicate },
  ];

  const activeTab = statusTabs.find((t) => t.key === statusFilter) ?? statusTabs[0];

  const listBugs =
    statusFilter === "open" ? data.openBugs : data.bugsByStatus[statusFilter];

  const isFixed = statusFilter === "fixed";
  const shownCount = listBugs.length;
  const totalForFilter =
    statusFilter === "open" ? data.bugCounts.open : data.bugCounts[statusFilter];

  const selectStatus = (key: BugStatusKey | "open") => {
    setStatusFilter(key);
    setTabSheetOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="relative">
        <div className="absolute inset-0 rounded-2xl bg-gradient-to-r from-orange-50/40 via-transparent to-red-50/30 dark:from-orange-950/15 dark:via-transparent dark:to-red-950/10 pointer-events-none" />
        <div className="relative rounded-2xl border border-gray-200/60 dark:border-gray-700/60 bg-white/70 dark:bg-gray-900/60 backdrop-blur-sm p-2">
          {/* Mobile / tablet: bottom sheet trigger */}
          <div className="p-1 lg:hidden">
            <Button
              type="button"
              variant="outline"
              className="h-12 w-full justify-between rounded-2xl border-gray-200/70 bg-white/70 dark:border-gray-700/70 dark:bg-gray-800/70"
              onClick={() => setTabSheetOpen(true)}
            >
              <span className="flex items-center gap-2 text-sm font-semibold min-w-0">
                <BugIcon className="h-4 w-4 shrink-0 text-orange-600 dark:text-orange-300" />
                <span className="truncate">{activeTab.label}</span>
                <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold tabular-nums text-orange-700 dark:bg-orange-900/30 dark:text-orange-300">
                  {activeTab.count.toLocaleString()}
                </span>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 opacity-70" />
            </Button>
          </div>

          {/* Desktop: 12-col grid (6 tabs × 2 cols) */}
          <div className="hidden lg:grid grid-cols-12 gap-1.5 p-1">
            {statusTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => selectStatus(tab.key)}
                className={cn(
                  "col-span-2 flex min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 py-3 text-sm font-semibold transition-all duration-200",
                  statusFilter === tab.key
                    ? "bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-lg border border-gray-200 dark:border-gray-700"
                    : "text-muted-foreground hover:text-foreground hover:bg-white/70 dark:hover:bg-gray-800/60"
                )}
              >
                <span className="truncate">{tab.label}</span>
                <span
                  className={cn(
                    "shrink-0 tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded-full",
                    statusFilter === tab.key
                      ? "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                      : "bg-gray-200/80 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                  )}
                >
                  {tab.count.toLocaleString()}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <Drawer open={tabSheetOpen} onOpenChange={setTabSheetOpen}>
        <DrawerContent className="rounded-t-3xl border-gray-200/70 bg-white/95 backdrop-blur-sm dark:border-gray-800/70 dark:bg-gray-900/95 lg:hidden">
          <DrawerHeader className="pb-2 text-left">
            <DrawerTitle className="text-2xl font-bold text-gray-900 dark:text-white">
              Bug status
            </DrawerTitle>
            <DrawerDescription>
              Filter by open, pending, in progress, fixed, declined, or rejected
            </DrawerDescription>
          </DrawerHeader>
          <div className="max-h-[65vh] space-y-3 overflow-y-auto hide-scrollbar px-4 pb-6">
            {statusTabs.map((tab) => {
              const isActive = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => selectStatus(tab.key)}
                  className={cn(
                    "flex min-h-16 w-full items-center justify-between rounded-3xl px-4 py-4 transition-colors",
                    isActive
                      ? "bg-orange-500 text-white"
                      : "bg-gray-100/80 text-gray-900 dark:bg-gray-800/80 dark:text-gray-100"
                  )}
                >
                  <span className="text-lg font-semibold">{tab.label}</span>
                  <span
                    className={cn(
                      "inline-flex h-10 min-w-10 items-center justify-center rounded-full px-2",
                      isActive ? "bg-white/20 text-white" : "bg-gray-200 dark:bg-gray-700"
                    )}
                  >
                    {isActive ? (
                      <Check className="h-5 w-5" />
                    ) : (
                      <span className="text-sm font-bold tabular-nums">
                        {tab.count.toLocaleString()}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </DrawerContent>
      </Drawer>

      {shownCount < totalForFilter ? (
        <p className="text-xs text-muted-foreground">
          Showing {shownCount.toLocaleString()} of {totalForFilter.toLocaleString()}{" "}
          {statusFilter === "open" ? "open bugs" : statusFilter.replace("_", " ")} — open the
          full Bugs/Fixes pages for the complete archive.
        </p>
      ) : null}

      <StatusBugsTable
        key={statusFilter}
        bugs={listBugs}
        role={role}
        mode={isFixed ? "fixed" : "open"}
        emptyLabel={`No ${statusFilter === "open" ? "open" : statusFilter.replace("_", " ")} bugs.`}
        pageSize={15}
      />
    </div>
  );
}

const workStatusChartConfig = {
  checkedIn: { label: "Checked in", color: "#10b981" },
  onLeave: { label: "On leave", color: "#14b8a6" },
  notCheckedIn: { label: "Not checked in", color: "#f59e0b" },
  noHours: { label: "No hours yet", color: "#94a3b8" },
} satisfies ChartConfig;

const monthlyHoursChartConfig = {
  hours: { label: "Monthly hours", color: "#6366f1" },
} satisfies ChartConfig;

type WorkRetentionRow = {
  user: User;
  days: number;
  hours: number;
  overtime: number;
  leaveDays: number;
  status: "checked_in" | "on_leave" | "not_checked_in" | "no_hours";
  statusLabel: string;
  /** Leave type for today when status is on_leave (e.g. Casual Leave). */
  leaveTypeName?: string | null;
  leaveReason?: string | null;
};

function istTodayYmdLocal(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function formatLeaveStatusLabel(leaveTypeName?: string | null): string {
  const name = String(leaveTypeName || "").trim();
  if (!name) return "On leave";
  // Avoid "On On Leave" / duplicate prefix when API already says "Unpaid Leave"
  if (/^on\s+/i.test(name)) return name;
  return name;
}

function buildWorkRetentionRows(
  trackableUsers: User[],
  submissions: Array<Record<string, unknown>> | undefined
): WorkRetentionRow[] {
  const today = istTodayYmdLocal();
  const byUser = new Map<
    string,
    {
      days: Set<string>;
      hours: number;
      overtime: number;
      leaveDays: number;
      todayLeaveName: string | null;
      todayLeaveReason: string | null;
    }
  >();

  for (const sub of submissions || []) {
    const uid = String(sub.user_id ?? "");
    if (!uid) continue;
    const date = String(sub.date ?? sub.submission_date ?? "").slice(0, 10);
    const hours = Number(sub.hours ?? sub.hours_today ?? 0) || 0;
    const overtime = Number(sub.overtime_hours ?? 0) || 0;
    const dayStatus = String(sub.day_status ?? "worked").toLowerCase();
    const entry = byUser.get(uid) || {
      days: new Set<string>(),
      hours: 0,
      overtime: 0,
      leaveDays: 0,
      todayLeaveName: null as string | null,
      todayLeaveReason: null as string | null,
    };
    if (date) entry.days.add(date);
    entry.hours += hours;
    entry.overtime += overtime;
    if (dayStatus.includes("leave") || dayStatus === "half_day") {
      entry.leaveDays += 1;
      if (date === today) {
        entry.todayLeaveName =
          String(sub.leave_type_name || sub.leave_type_code || "").trim() || "Leave";
        entry.todayLeaveReason = sub.leave_reason
          ? String(sub.leave_reason)
          : entry.todayLeaveReason;
      }
    }
    byUser.set(uid, entry);
  }

  return trackableUsers
    .map((user) => {
      const stats = byUser.get(String(user.id));
      const hours = stats?.hours ?? 0;
      const days = stats?.days.size ?? 0;
      const overtime = stats?.overtime ?? 0;
      const leaveDays = stats?.leaveDays ?? 0;
      const leaveTypeName =
        user.today_leave_type_name || stats?.todayLeaveName || null;
      const leaveReason = user.today_leave_reason || stats?.todayLeaveReason || null;
      const onLeaveToday = Boolean(user.on_leave_today) || Boolean(stats?.todayLeaveName);

      let status: WorkRetentionRow["status"] = "no_hours";
      let statusLabel = "No hours yet";
      if (onLeaveToday) {
        status = "on_leave";
        statusLabel = formatLeaveStatusLabel(leaveTypeName);
      } else if (user.checked_in_today) {
        status = "checked_in";
        statusLabel = "Checked in";
      } else if (hours > 0 || days > 0) {
        status = "not_checked_in";
        statusLabel = "Not checked in";
      }
      return {
        user,
        days,
        hours,
        overtime,
        leaveDays,
        status,
        statusLabel,
        leaveTypeName,
        leaveReason,
      };
    })
    .sort((a, b) => b.hours - a.hours || a.user.username.localeCompare(b.user.username));
}

/**
 * Why: Ops Overview period-hours KPIs must match Work Retention and the
 * attendance roster (active developers, creators, CODO testers).
 * getTeamPeriodDetails summary also includes admins, client testers, etc.
 */
function sumWorkforcePeriodHours(
  trackableUsers: User[],
  teamPeriodStats:
    | {
        submissions?: Array<Record<string, unknown>>;
        tasks?: { completed?: Array<{ username?: string }> };
      }
    | null
    | undefined
) {
  const rows = buildWorkRetentionRows(
    trackableUsers,
    teamPeriodStats?.submissions
  );
  const trackableIds = new Set(trackableUsers.map((u) => String(u.id)));
  const trackableNames = new Set(
    trackableUsers
      .map((u) => String(u.username || "").toLowerCase())
      .filter(Boolean)
  );

  let workHours = 0;
  let leaveHours = 0;
  for (const sub of teamPeriodStats?.submissions || []) {
    if (!trackableIds.has(String(sub.user_id ?? ""))) continue;
    const hours = Number(sub.hours ?? sub.hours_today ?? 0) || 0;
    // Leave-only synthetic rows have no submission id; work rows keep theirs.
    const isLeaveOnlyRow = sub.id == null || sub.id === "";
    if (isLeaveOnlyRow) {
      leaveHours += hours;
    } else {
      workHours += hours;
    }
  }

  const hoursCredited = rows.reduce((sum, r) => sum + r.hours, 0);
  const hoursOt = rows.reduce((sum, r) => sum + r.overtime, 0);
  const tasksCompleted = (teamPeriodStats?.tasks?.completed || []).filter(
    (t) => trackableNames.has(String(t.username || "").toLowerCase())
  ).length;

  return {
    hoursCredited,
    workHours,
    leaveHours: leaveHours > 0 ? leaveHours : Math.max(0, hoursCredited - workHours),
    hoursOt,
    hoursNet: hoursCredited + hoursOt,
    tasksCompleted,
    withHours: rows.filter((r) => r.hours > 0 || r.days > 0).length,
  };
}

function workStatusBadgeClass(status: WorkRetentionRow["status"]): string {
  if (status === "checked_in") {
    return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300";
  }
  if (status === "on_leave") {
    return "bg-teal-100 text-teal-900 border border-teal-200/80 dark:bg-teal-950/50 dark:text-teal-200 dark:border-teal-800/60";
  }
  if (status === "not_checked_in") {
    return "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300";
  }
  return "bg-slate-100 text-slate-700 dark:bg-slate-800/60 dark:text-slate-300";
}

type WorkPeriodPreset =
  | "all"
  | "today"
  | "yesterday"
  | "week"
  | "last_week"
  | "month"
  | "last_month"
  | "year"
  | "last_year"
  | "custom";

const WORK_PERIOD_PRESETS: {
  value: WorkPeriodPreset;
  label: string;
  icon: LucideIcon;
}[] = [
  { value: "all", label: "All", icon: Infinity },
  { value: "today", label: "Today", icon: Clock },
  { value: "yesterday", label: "Yesterday", icon: CalendarDays },
  { value: "week", label: "This week", icon: CalendarDays },
  { value: "last_week", label: "Last week", icon: CalendarDays },
  { value: "month", label: "This month", icon: Calendar },
  { value: "last_month", label: "Last month", icon: Calendar },
  { value: "year", label: "This year", icon: BarChart3 },
  { value: "last_year", label: "Last year", icon: BarChart3 },
  { value: "custom", label: "Custom", icon: CalendarClock },
];

function shiftCalendarDate(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00`);
  d.setDate(d.getDate() + days);
  return toLocalCalendarDateString(d);
}

function getWeekPeriod(todayYmd: string): { from: string; to: string } {
  const d = new Date(`${todayYmd}T00:00:00`);
  const day = d.getDay(); // 0 = Sun
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const from = shiftCalendarDate(todayYmd, mondayOffset);
  return { from, to: todayYmd };
}

function getLastWeekPeriod(todayYmd: string): { from: string; to: string } {
  const thisWeek = getWeekPeriod(todayYmd);
  const from = shiftCalendarDate(thisWeek.from, -7);
  const to = shiftCalendarDate(thisWeek.from, -1);
  return { from, to };
}

function getLastMonthPeriod(todayYmd: string): { from: string; to: string } {
  const d = new Date(`${todayYmd}T00:00:00`);
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  return getCalendarMonthPeriod(monthKey);
}

function getYearPeriod(todayYmd: string): { from: string; to: string } {
  const year = todayYmd.slice(0, 4);
  return { from: `${year}-01-01`, to: todayYmd };
}

function getLastYearPeriod(todayYmd: string): { from: string; to: string } {
  const year = String(Number(todayYmd.slice(0, 4)) - 1);
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

function formatShortYmd(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00`);
  if (Number.isNaN(d.getTime())) return ymd;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

/** KPI hints read "Fixed today" / "Fixed this week" / "Fixed in October 2026". */
function periodPhrase(title: string): string {
  const lower = title.toLowerCase();
  if (lower === "today" || lower === "yesterday" || lower === "all time") return lower;
  if (lower.startsWith("this ") || lower.startsWith("last ")) return lower;
  if (lower === "custom range") return "in selected range";
  return `in ${title}`;
}

/**
 * Why: Fixed / retest KPIs compare the selected window to the immediately prior
 * equal window (calendar-aware for month/week/year presets).
 */
function resolvePreviousWorkPeriod(
  preset: WorkPeriodPreset,
  current: { from: string; to: string }
): { from: string; to: string; label: string } | null {
  if (preset === "all") return null;

  const today = toLocalCalendarDateString(new Date());

  if (preset === "today" || preset === "yesterday") {
    const prev = shiftCalendarDate(current.from, -1);
    return { from: prev, to: prev, label: formatShortYmd(prev) };
  }
  if (preset === "week") {
    const prev = getLastWeekPeriod(today);
    return { ...prev, label: `${formatShortYmd(prev.from)} – ${formatShortYmd(prev.to)}` };
  }
  if (preset === "last_week") {
    const prevTo = shiftCalendarDate(current.from, -1);
    const prevFrom = shiftCalendarDate(prevTo, -6);
    return {
      from: prevFrom,
      to: prevTo,
      label: `${formatShortYmd(prevFrom)} – ${formatShortYmd(prevTo)}`,
    };
  }
  if (preset === "month") {
    const prev = getLastMonthPeriod(today);
    const monthKey = prev.from.slice(0, 7);
    return { ...prev, label: formatCalendarMonthTitle(monthKey) };
  }
  if (preset === "last_month") {
    const d = new Date(`${current.from}T00:00:00`);
    d.setMonth(d.getMonth() - 1);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const prev = getCalendarMonthPeriod(monthKey);
    return { ...prev, label: formatCalendarMonthTitle(monthKey) };
  }
  if (preset === "year") {
    const prev = getLastYearPeriod(today);
    return { ...prev, label: prev.from.slice(0, 4) };
  }
  if (preset === "last_year") {
    const year = String(Number(current.from.slice(0, 4)) - 1);
    return {
      from: `${year}-01-01`,
      to: `${year}-12-31`,
      label: year,
    };
  }

  // custom (and any unknown): equal-length window ending the day before current.from
  const spanDays =
    daysBetween(new Date(`${current.from}T00:00:00`), new Date(`${current.to}T00:00:00`)) +
    1;
  const prevTo = shiftCalendarDate(current.from, -1);
  const prevFrom = shiftCalendarDate(prevTo, -(Math.max(spanDays, 1) - 1));
  return {
    from: prevFrom,
    to: prevTo,
    label: `${formatShortYmd(prevFrom)} – ${formatShortYmd(prevTo)}`,
  };
}

function formatPeriodCompareHint(
  current: number,
  previous: number | null | undefined,
  previousLabel: string | null | undefined,
  fallbackHint: string
): string {
  if (previous == null || previousLabel == null) return fallbackHint;
  const delta = current - previous;
  const deltaLabel =
    delta === 0 ? "flat vs prev" : delta > 0 ? `+${delta} vs prev` : `${delta} vs prev`;
  return `${previous.toLocaleString()} in ${previousLabel} · ${deltaLabel}`;
}

function resolveWorkPeriod(
  preset: WorkPeriodPreset,
  customFrom: string,
  customTo: string
): { from: string; to: string; title: string; rangeLabel: string; hoursLabel: string } {
  const today = toLocalCalendarDateString(new Date());
  const yesterday = shiftCalendarDate(today, -1);

  if (preset === "all") {
    return {
      from: "2015-01-01",
      to: today,
      title: "All time",
      rangeLabel: "All records",
      hoursLabel: "Total hours",
    };
  }
  if (preset === "today") {
    return {
      from: today,
      to: today,
      title: "Today",
      rangeLabel: formatShortYmd(today),
      hoursLabel: "Hours today",
    };
  }
  if (preset === "yesterday") {
    return {
      from: yesterday,
      to: yesterday,
      title: "Yesterday",
      rangeLabel: formatShortYmd(yesterday),
      hoursLabel: "Hours yesterday",
    };
  }
  if (preset === "week") {
    const { from, to } = getWeekPeriod(today);
    return {
      from,
      to,
      title: "This week",
      rangeLabel: `${formatShortYmd(from)} – ${formatShortYmd(to)}`,
      hoursLabel: "Weekly hours",
    };
  }
  if (preset === "last_week") {
    const { from, to } = getLastWeekPeriod(today);
    return {
      from,
      to,
      title: "Last week",
      rangeLabel: `${formatShortYmd(from)} – ${formatShortYmd(to)}`,
      hoursLabel: "Weekly hours",
    };
  }
  if (preset === "last_month") {
    const { from, to } = getLastMonthPeriod(today);
    const monthKey = from.slice(0, 7);
    return {
      from,
      to,
      title: "Last month",
      rangeLabel: formatCalendarMonthRange(monthKey),
      hoursLabel: "Monthly hours",
    };
  }
  if (preset === "year") {
    const { from, to } = getYearPeriod(today);
    return {
      from,
      to,
      title: "This year",
      rangeLabel: `${from.slice(0, 4)} · YTD`,
      hoursLabel: "Yearly hours",
    };
  }
  if (preset === "last_year") {
    const { from, to } = getLastYearPeriod(today);
    return {
      from,
      to,
      title: "Last year",
      rangeLabel: from.slice(0, 4),
      hoursLabel: "Yearly hours",
    };
  }
  if (preset === "custom") {
    const from = customFrom || today;
    const to = customTo || customFrom || today;
    const [a, b] = from <= to ? [from, to] : [to, from];
    return {
      from: a,
      to: b,
      title: "Custom range",
      rangeLabel: `${formatShortYmd(a)} – ${formatShortYmd(b)}`,
      hoursLabel: "Period hours",
    };
  }

  // month (default)
  const monthKey = today.slice(0, 7);
  const { from, to } = getCalendarMonthPeriod(monthKey);
  return {
    from,
    to,
    title: formatCalendarMonthTitle(monthKey),
    rangeLabel: formatCalendarMonthRange(monthKey),
    hoursLabel: "Monthly hours",
  };
}

type DashboardPeriod = ReturnType<typeof resolveWorkPeriod>;

function dateInPeriod(
  iso: string | null | undefined,
  from: string,
  to: string
): boolean {
  if (!iso) return false;
  const raw = String(iso).trim();
  const ymd =
    /^\d{4}-\d{2}-\d{2}/.test(raw)
      ? raw.slice(0, 10)
      : toLocalCalendarDateString(new Date(raw));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  return ymd >= from && ymd <= to;
}

function bugTouchesPeriod(bug: Bug, from: string, to: string): boolean {
  return (
    dateInPeriod(bug.created_at, from, to) ||
    dateInPeriod(bug.updated_at, from, to)
  );
}

function updateTouchesPeriod(
  update: { created_at?: string; updated_at?: string | null },
  from: string,
  to: string
): boolean {
  return (
    dateInPeriod(update.created_at, from, to) ||
    dateInPeriod(update.updated_at, from, to)
  );
}

function WorkRetentionTab({
  trackableUsers,
  role,
  isSuperAdmin = false,
  enabled,
  period,
}: {
  trackableUsers: User[];
  role: string;
  isSuperAdmin?: boolean;
  enabled: boolean;
  period: DashboardPeriod;
}) {

  const {
    data: teamStats,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["admin-ops-work-retention", period.from, period.to],
    queryFn: () => userService.getTeamPeriodDetails(period.from, period.to),
    enabled,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const rows = useMemo(
    () => buildWorkRetentionRows(trackableUsers, teamStats?.submissions),
    [trackableUsers, teamStats]
  );

  const totals = useMemo(() => {
    const hours = rows.reduce((sum, r) => sum + r.hours, 0);
    const overtime = rows.reduce((sum, r) => sum + r.overtime, 0);
    const withHours = rows.filter((r) => r.hours > 0 || r.days > 0).length;
    const checkedIn = rows.filter((r) => r.status === "checked_in").length;
    const onLeave = rows.filter((r) => r.status === "on_leave").length;
    const notCheckedIn = rows.filter((r) => r.status === "not_checked_in").length;
    const noHours = rows.filter((r) => r.status === "no_hours").length;
    return { hours, overtime, withHours, checkedIn, onLeave, notCheckedIn, noHours };
  }, [rows]);

  const statusPieData = useMemo(
    () =>
      [
        {
          key: "checkedIn",
          name: "Checked in",
          value: totals.checkedIn,
          fill: "var(--color-checkedIn)",
        },
        {
          key: "onLeave",
          name: "On leave",
          value: totals.onLeave,
          fill: "var(--color-onLeave)",
        },
        {
          key: "notCheckedIn",
          name: "Not checked in",
          value: totals.notCheckedIn,
          fill: "var(--color-notCheckedIn)",
        },
        {
          key: "noHours",
          name: "No hours yet",
          value: totals.noHours,
          fill: "var(--color-noHours)",
        },
      ].filter((d) => d.value > 0),
    [totals]
  );

  const topHoursBarData = useMemo(
    () =>
      rows
        .filter((r) => r.hours > 0)
        .slice(0, 10)
        .map((r) => ({
          name:
            (r.user.username || r.user.name || "User").length > 12
              ? `${(r.user.username || r.user.name || "User").slice(0, 12)}…`
              : r.user.username || r.user.name || "User",
          hours: Math.round(r.hours * 10) / 10,
        })),
    [rows]
  );

  const periodStartForLink = getCalendarMonthStart(period.from);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-6">
        <div className={cn(PANEL, "p-10 text-center space-y-3")}>
          <AlertTriangle className="h-8 w-8 mx-auto text-amber-500" />
          <p className="font-semibold text-gray-900 dark:text-white">Couldn’t load work retention</p>
          <p className="text-sm text-muted-foreground">
            Team hours for this period could not be fetched.
          </p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="grid grid-cols-12 gap-3 sm:gap-4">
        {[
          {
            title: period.hoursLabel,
            value: `${totals.hours.toFixed(1)}h`,
            hint: period.title,
            icon: Hourglass,
            gradient: "from-indigo-500 to-violet-600",
            chip: "from-indigo-50 to-violet-50 dark:from-indigo-950/30 dark:to-violet-950/30 border-indigo-200 dark:border-indigo-800",
            valueClass: "text-indigo-700 dark:text-indigo-300",
            span: "col-span-6 lg:col-span-3",
          },
          {
            title: "Overtime",
            value: `${totals.overtime.toFixed(1)}h`,
            hint: "Approved OT in period",
            icon: Timer,
            gradient: "from-rose-500 to-orange-600",
            chip: "from-rose-50 to-orange-50 dark:from-rose-950/30 dark:to-orange-950/30 border-rose-200 dark:border-rose-800",
            valueClass: "text-rose-700 dark:text-rose-300",
            span: "col-span-6 lg:col-span-3",
          },
          {
            title: "Worked in period",
            value: totals.withHours,
            hint: `of ${trackableUsers.length} staff`,
            icon: CheckCircle2,
            gradient: "from-emerald-500 to-teal-600",
            chip: "from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30 border-emerald-200 dark:border-emerald-800",
            valueClass: "text-emerald-700 dark:text-emerald-300",
            span: "col-span-6 lg:col-span-3",
          },
          totals.onLeave > 0
            ? {
                title: "On leave today",
                value: totals.onLeave,
                hint: `${totals.notCheckedIn} not checked in · ${totals.noHours} no hours`,
                icon: CalendarOff,
                gradient: "from-teal-500 to-cyan-600",
                chip: "from-teal-50 to-cyan-50 dark:from-teal-950/30 dark:to-cyan-950/30 border-teal-200 dark:border-teal-800",
                valueClass: "text-teal-700 dark:text-teal-300",
                span: "col-span-6 lg:col-span-3",
              }
            : {
                title: "No hours yet",
                value: totals.noHours,
                hint: period.rangeLabel,
                icon: Clock,
                gradient: "from-slate-500 to-gray-600",
                chip: "from-slate-50 to-gray-50 dark:from-slate-950/30 dark:to-gray-950/30 border-slate-200 dark:border-slate-700",
                valueClass: "text-slate-700 dark:text-slate-300",
                span: "col-span-6 lg:col-span-3",
              },
        ].map((card) => (
          <div
            key={card.title}
            className={cn(
              "group relative overflow-hidden rounded-2xl border bg-gradient-to-br p-4 sm:p-5 shadow-sm transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5",
              card.chip,
              card.span
            )}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 truncate">
                {card.title}
              </span>
              <div
                className={cn(
                  "p-2 rounded-xl bg-gradient-to-br text-white shadow-md shrink-0",
                  card.gradient
                )}
              >
                <card.icon className="h-3.5 w-3.5" />
              </div>
            </div>
            <p className={cn("text-2xl sm:text-3xl font-bold tabular-nums tracking-tight", card.valueClass)}>
              {typeof card.value === "number" ? card.value.toLocaleString() : card.value}
            </p>
            <p className="text-xs text-muted-foreground mt-1.5 truncate font-medium">{card.hint}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <ChartCard
          title="Work status"
          description="Entire team — check-in, leave, and period activity"
          icon={Users}
          gradient="from-cyan-500 to-blue-600"
        >
          <ChartContainer config={workStatusChartConfig} className="aspect-[4/3] w-full">
            <PieChart>
              <ChartTooltip content={<ChartTooltipContent nameKey="name" hideLabel />} />
              <Pie
                data={statusPieData}
                dataKey="value"
                nameKey="name"
                innerRadius={55}
                outerRadius={90}
                strokeWidth={2}
              >
                {statusPieData.map((entry) => (
                  <Cell key={entry.key} fill={entry.fill} />
                ))}
              </Pie>
              <ChartLegend content={<ChartLegendContent nameKey="name" />} />
            </PieChart>
          </ChartContainer>
        </ChartCard>

        <ChartCard
          title="Top hours"
          description={`${period.title} · highest logged hours`}
          icon={BarChart3}
          gradient="from-indigo-500 to-violet-600"
        >
          {topHoursBarData.length === 0 ? (
            <p className="text-sm text-muted-foreground py-16 text-center">
              No hours logged in this period yet.
            </p>
          ) : (
            <ChartContainer config={monthlyHoursChartConfig} className="aspect-[4/3] w-full">
              <BarChart data={topHoursBarData} layout="vertical" margin={{ left: 8, right: 12 }}>
                <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                <XAxis type="number" tickLine={false} axisLine={false} />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={88}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11 }}
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="hours" fill="var(--color-hours)" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ChartContainer>
          )}
        </ChartCard>
      </div>

      <div className={cn(PANEL, "p-5 sm:p-6 space-y-5")}>
        <SectionTitle
          icon={Hourglass}
          title="Users work retention"
          description={`${period.hoursLabel} and work status · ${period.title} (${period.rangeLabel})`}
          gradient="from-indigo-500 to-violet-600"
          action={
            isSuperAdmin ? (
              <Button asChild variant="outline" size="sm" className="font-semibold">
                <Link to={`/${role}/users`}>
                  Users & work stats
                  <ArrowRight className="h-4 w-4 ml-1" />
                </Link>
              </Button>
            ) : undefined
          }
        />

        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground py-10 text-center">
            No developers or testers to show.
          </p>
        ) : (
          <div className="overflow-x-auto -mx-1">
            <Table>
              <TableHeader>
                <TableRow className="bg-gray-50/80 dark:bg-gray-800/50 hover:bg-gray-50/80 dark:hover:bg-gray-800/50">
                  <TableHead className="font-semibold">User</TableHead>
                  <TableHead className="font-semibold">Role</TableHead>
                  <TableHead className="text-right font-semibold">Days</TableHead>
                  <TableHead className="text-right font-semibold">Period hours</TableHead>
                  <TableHead className="text-right font-semibold">OT</TableHead>
                  <TableHead className="text-right font-semibold">Today</TableHead>
                  <TableHead className="font-semibold">Work status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const name = row.user.username || row.user.name || "User";
                  const todayH =
                    typeof row.user.today_hours_worked === "number"
                      ? row.user.today_hours_worked
                      : null;
                  return (
                    <TableRow key={row.user.id}>
                      <TableCell>
                        <Link
                          to={
                            row.status === "on_leave"
                              ? `/${role}/leave-requests/${row.user.id}`
                              : `/${role}/users/${row.user.id}/work-stats/${encodeURIComponent(periodStartForLink)}`
                          }
                          className="flex items-center gap-2.5 min-w-0 hover:text-indigo-600 dark:hover:text-indigo-400"
                        >
                          <UserAvatar name={name} avatar={row.user.avatar} size="sm" />
                          <span className="font-semibold truncate">{name}</span>
                        </Link>
                      </TableCell>
                      <TableCell className="capitalize text-muted-foreground">{row.user.role}</TableCell>
                      <TableCell className="text-right tabular-nums font-medium">{row.days}</TableCell>
                      <TableCell className="text-right tabular-nums font-semibold">
                        {row.hours.toFixed(1)}h
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {row.overtime > 0 ? `${row.overtime.toFixed(1)}h` : "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {todayH != null ? `${todayH.toFixed(1)}h` : "—"}
                      </TableCell>
                      <TableCell>
                        {row.status === "on_leave" ? (
                          <div
                            className="inline-flex flex-col items-start gap-1 min-w-0 max-w-[220px]"
                            title={
                              row.leaveReason
                                ? `${row.statusLabel} · ${row.leaveReason}`
                                : row.statusLabel
                            }
                          >
                            <Badge
                              className={cn(
                                "inline-flex items-center gap-1.5 font-semibold rounded-xl px-2.5 py-1",
                                workStatusBadgeClass(row.status)
                              )}
                            >
                              <CalendarOff className="h-3.5 w-3.5 shrink-0" aria-hidden />
                              <span className="truncate">{row.statusLabel}</span>
                            </Badge>
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" aria-hidden />
                              Approved
                            </span>
                            {row.leaveReason ? (
                              <span className="text-[11px] text-muted-foreground line-clamp-1 leading-snug">
                                {row.leaveReason}
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          <Badge
                            className={cn(
                              "border-0 font-semibold rounded-xl",
                              workStatusBadgeClass(row.status)
                            )}
                          >
                            {row.statusLabel}
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}

function TrackingUserRow({
  user,
  role,
  showHours,
  showLeave,
  canOpenUserProfile = false,
  accent = "emerald",
}: {
  user: User;
  role: string;
  showHours?: boolean;
  showLeave?: boolean;
  /** Why: User detail CRM is Super Admin only; Admins use leave/attendance surfaces. */
  canOpenUserProfile?: boolean;
  accent?: "emerald" | "amber" | "teal";
}) {
  const name = user.username || user.name || "User";
  const hours =
    typeof user.today_hours_worked === "number" ? user.today_hours_worked.toFixed(1) : null;
  const leaveLabel = formatLeaveStatusLabel(user.today_leave_type_name);
  const presence =
    showLeave || user.on_leave_today
      ? { label: leaveLabel, dot: "bg-teal-500", ring: "ring-teal-400/50" }
      : user.status === "active"
        ? { label: "Active", dot: "bg-emerald-500", ring: "ring-emerald-400/50" }
        : user.status === "idle"
          ? { label: "Idle", dot: "bg-amber-400", ring: "ring-amber-400/40" }
          : { label: "Offline", dot: "bg-slate-400", ring: "ring-slate-400/30" };
  const avatarStatus =
    showLeave || user.on_leave_today
      ? null
      : user.status === "active" || user.status === "idle"
        ? user.status
        : null;
  const rowHref =
    showLeave || user.on_leave_today
      ? `/${role}/leave-requests/${user.id}`
      : canOpenUserProfile
        ? `/${role}/users/${user.id}`
        : `/${role}/attendance-exceptions/${user.id}`;

  return (
    <li>
      <Link
        to={rowHref}
        className="group flex items-center gap-3 rounded-2xl px-2.5 py-2.5 -mx-0.5 transition-all duration-200 hover:bg-white/70 dark:hover:bg-white/[0.04]"
        title={user.today_leave_reason || undefined}
      >
        <div className="relative shrink-0">
          <UserAvatar
            name={name}
            avatar={user.avatar}
            size="md"
            status={avatarStatus}
            className={cn("ring-2 ring-offset-2 ring-offset-transparent dark:ring-offset-gray-900/80", presence.ring)}
          />
          {!avatarStatus ? (
            <span
              className={cn(
                "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-gray-900 pointer-events-none",
                presence.dot
              )}
              title={presence.label}
            />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold truncate text-gray-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-300 transition-colors">
            {name}
          </p>
          <p className="text-[11px] text-muted-foreground capitalize truncate mt-0.5">
            <span className="font-medium">{user.role}</span>
            <span className="mx-1 opacity-40">·</span>
            <span className={showLeave ? "normal-case text-teal-700 dark:text-teal-300 font-medium" : undefined}>
              {presence.label}
            </span>
          </p>
          {showLeave && user.today_leave_reason ? (
            <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
              {user.today_leave_reason}
            </p>
          ) : null}
        </div>
        {showLeave ? (
          <span className="shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3 w-3" aria-hidden />
            Approved
          </span>
        ) : showHours ? (
          <span
            className={cn(
              "shrink-0 inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums",
              accent === "emerald"
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : accent === "teal"
                  ? "bg-teal-500/10 text-teal-700 dark:text-teal-300"
                  : "bg-amber-500/10 text-amber-700 dark:text-amber-300"
            )}
          >
            {hours ?? "0.0"}h
          </span>
        ) : null}
      </Link>
    </li>
  );
}

function AttendancePeoplePanel({
  title,
  description,
  count,
  icon: Icon,
  gradient,
  accent,
  emptyLabel,
  children,
  footer,
}: {
  title: string;
  description: string;
  count: number;
  icon: LucideIcon;
  gradient: string;
  accent: "emerald" | "amber" | "teal";
  emptyLabel: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const accentBar =
    accent === "emerald"
      ? "from-emerald-500 via-teal-500 to-cyan-500"
      : accent === "teal"
        ? "from-teal-500 via-cyan-500 to-sky-500"
        : "from-amber-500 via-orange-500 to-rose-400";
  const countTone =
    accent === "emerald"
      ? "text-emerald-600 dark:text-emerald-300"
      : accent === "teal"
        ? "text-teal-600 dark:text-teal-300"
        : "text-amber-600 dark:text-amber-300";
  const wash =
    accent === "emerald"
      ? "from-emerald-50/50 via-transparent to-teal-50/20 dark:from-emerald-950/20 dark:via-transparent dark:to-teal-950/10"
      : accent === "teal"
        ? "from-teal-50/50 via-transparent to-cyan-50/20 dark:from-teal-950/20 dark:via-transparent dark:to-cyan-950/10"
        : "from-amber-50/50 via-transparent to-orange-50/20 dark:from-amber-950/20 dark:via-transparent dark:to-orange-950/10";

  return (
    <div className={cn(PANEL, "flex flex-col h-full min-h-0 w-full")}>
      <div className={cn("absolute inset-0 bg-gradient-to-br pointer-events-none", wash)} />
      <div className={cn("absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b", accentBar)} />
      <div className="relative flex flex-col flex-1 min-h-0 p-5 sm:p-6 pl-6 gap-5">
        <div className="flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={cn(
                "p-2.5 rounded-2xl shadow-lg text-white shrink-0 bg-gradient-to-br",
                gradient
              )}
            >
              <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0 pt-0.5">
              <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white tracking-tight">
                {title}
              </h2>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{description}</p>
            </div>
          </div>
          <div className="shrink-0 text-right pt-0.5">
            <p className={cn("text-3xl sm:text-4xl font-bold tabular-nums tracking-tight leading-none", countTone)}>
              {count}
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground mt-1.5">
              {count === 1 ? "person" : "people"}
            </p>
          </div>
        </div>

        {count === 0 ? (
          <div className="flex-1 min-h-[12rem] flex items-center justify-center rounded-2xl border border-dashed border-gray-200/80 dark:border-gray-700/80 py-12 px-4">
            <p className="text-sm text-muted-foreground text-center">{emptyLabel}</p>
          </div>
        ) : (
          <ul className="flex-1 min-h-0 max-h-80 overflow-y-auto hide-scrollbar divide-y divide-gray-100/80 dark:divide-gray-800/60">
            {children}
          </ul>
        )}

        {footer ? <div className="pt-1 shrink-0 mt-auto">{footer}</div> : null}
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const { currentUser } = useAuth();
  const { hasPermission, isSuper } = usePermissions(null);
  const role = getEffectiveRole(currentUser || {});
  const isSuperAdmin = isSuperAdminUser(currentUser) || isSuper();
  const isAdmin = hasPermissionOrAdmin(role, hasPermission, "DASHBOARD_VIEW");
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = parseDashboardTab(searchParams.get("tab"));
  const [dashTabSheetOpen, setDashTabSheetOpen] = useState(false);
  const [updatesProjectFilter, setUpdatesProjectFilter] = useState<string>("all");
  const [updatesStatusFilter, setUpdatesStatusFilter] = useState<string>("all");
  const [periodPreset, setPeriodPreset] = useState<WorkPeriodPreset>("month");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const period = useMemo(
    () => resolveWorkPeriod(periodPreset, customFrom, customTo),
    [periodPreset, customFrom, customTo]
  );
  const previousPeriod = useMemo(
    () => resolvePreviousWorkPeriod(periodPreset, period),
    [periodPreset, period]
  );
  const activeDashTabItem =
    DASHBOARD_TAB_ITEMS.find((t) => t.value === activeTab) ?? DASHBOARD_TAB_ITEMS[0];
  const ActiveDashTabIcon = activeDashTabItem.icon;

  const setActiveTab = (tab: string) => {
    const next = parseDashboardTab(tab);
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        if (next === "overview") {
          params.delete("tab");
        } else {
          params.set("tab", next);
        }
        return params;
      },
      { replace: true }
    );
    setDashTabSheetOpen(false);
  };

  const {
    data,
    isLoading,
    isFetching: dashboardFetching,
    isPending: dashboardPending,
    refetch,
    isError,
  } = useQuery({
    queryKey: ["admin-ops-dashboard", currentUser?.id ?? "anonymous"],
    queryFn: loadDashboardData,
    enabled: isAdmin,
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    // Why: Soft keep for same-key refetch only — period KPIs use exact range matching below.
    placeholderData: (prev) => prev,
    refetchOnWindowFocus: false,
    retry: (failureCount, error: unknown) => {
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status === 429) return false;
      return failureCount < 1;
    },
  });

  const {
    data: periodBugStats,
    isPending: periodStatsPending,
    isFetching: periodStatsFetching,
  } = useQuery({
    queryKey: ["admin-ops-dashboard-bug-stats", period.from, period.to],
    queryFn: () =>
      bugService.getDashboardStats({ from: period.from, to: period.to }),
    enabled: isAdmin && Boolean(period.from && period.to),
    staleTime: 30_000,
    // Why: Never show another period's numbers as current — skeleton until this range loads.
  });

  const {
    data: previousPeriodBugStats,
    isPending: previousPeriodStatsPending,
    isFetching: previousPeriodStatsFetching,
  } = useQuery({
    queryKey: [
      "admin-ops-dashboard-bug-stats-prev",
      previousPeriod?.from,
      previousPeriod?.to,
    ],
    queryFn: () =>
      bugService.getDashboardStats({
        from: previousPeriod!.from,
        to: previousPeriod!.to,
      }),
    enabled:
      isAdmin &&
      Boolean(previousPeriod?.from && previousPeriod?.to) &&
      periodPreset !== "all",
    staleTime: 30_000,
  });

  // Shared with WorkRetentionTab — period hours / OT / tasks for the 3rd KPI row
  const {
    data: teamPeriodStats,
    isPending: teamPeriodPending,
    isLoading: teamPeriodLoading,
    isFetching: teamPeriodFetching,
  } = useQuery({
    queryKey: ["admin-ops-work-retention", period.from, period.to],
    queryFn: () => userService.getTeamPeriodDetails(period.from, period.to),
    enabled: isAdmin && Boolean(period.from && period.to),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  /** Why: KPI numbers must match the selected period — no stale prior-range flash. */
  const periodBugStatsAccurate =
    Boolean(periodBugStats) &&
    String(periodBugStats?.from ?? "") === period.from &&
    String(periodBugStats?.to ?? "") === period.to &&
    !periodStatsPending;

  const previousPeriodStatsAccurate =
    periodPreset === "all" ||
    !previousPeriod ||
    (Boolean(previousPeriodBugStats) &&
      String(previousPeriodBugStats?.from ?? "") === previousPeriod.from &&
      String(previousPeriodBugStats?.to ?? "") === previousPeriod.to &&
      !previousPeriodStatsPending);

  const teamPeriodStatsAccurate =
    Boolean(teamPeriodStats) &&
    !teamPeriodPending &&
    (!teamPeriodStats?.period_start ||
      (String(teamPeriodStats.period_start) === period.from &&
        String(teamPeriodStats.period_end ?? "") === period.to));

  const projectsSectionReady = Boolean(data) && !dashboardPending;
  const bugsSectionReady = periodBugStatsAccurate && previousPeriodStatsAccurate;
  const teamSectionReady = Boolean(data) && teamPeriodStatsAccurate;

  const showInitialSkeleton =
    (isLoading && !data) ||
    (!projectsSectionReady && !bugsSectionReady && !teamSectionReady);

  /** Bugs/updates scoped to the shared period filter; KPIs use server COUNTs. */
  const view = useMemo(() => {
    if (!data) return null;
    const { from, to } = period;
    const bugsByStatus: Record<BugStatusKey, Bug[]> = {
      pending: data.bugsByStatus.pending.filter((b) => bugTouchesPeriod(b, from, to)),
      in_progress: data.bugsByStatus.in_progress.filter((b) =>
        bugTouchesPeriod(b, from, to)
      ),
      fixed: data.bugsByStatus.fixed.filter((b) => bugTouchesPeriod(b, from, to)),
      declined: data.bugsByStatus.declined.filter((b) => bugTouchesPeriod(b, from, to)),
      rejected: data.bugsByStatus.rejected.filter((b) => bugTouchesPeriod(b, from, to)),
      duplicate: data.bugsByStatus.duplicate.filter((b) => bugTouchesPeriod(b, from, to)),
    };
    const openBugs = sortByPriorityThenDate([
      ...bugsByStatus.pending,
      ...bugsByStatus.in_progress,
    ]);

    const stats = periodBugStats;
    const bugCounts: BugStatusCounts = stats
      ? {
          pending: stats.pending,
          in_progress: stats.in_progress,
          fixed: stats.fixed,
          declined: stats.declined,
          rejected: stats.rejected,
          duplicate: stats.duplicate ?? 0,
          open: stats.open,
          total: stats.total,
        }
      : data.bugCounts;

    const scaledPriority: PriorityCounts = stats?.open_priority
      ? {
          high: stats.open_priority.high,
          medium: stats.open_priority.medium,
          low: stats.open_priority.low,
        }
      : data.scaledPriority;
    const highOpenFromProjects = scaledPriority.high;

    const updates = data.updates.filter((u) => updateTouchesPeriod(u, from, to));
    const updateStatusCounts = {
      pending: 0,
      approved: 0,
      declined: 0,
      completed: 0,
    };
    const updateTypeCounts = {
      feature: 0,
      updation: 0,
      maintenance: 0,
    };
    updates.forEach((u) => {
      if (u.status in updateStatusCounts) {
        updateStatusCounts[u.status as keyof typeof updateStatusCounts] += 1;
      }
      if (u.type in updateTypeCounts) {
        updateTypeCounts[u.type as keyof typeof updateTypeCounts] += 1;
      }
    });

    return {
      ...data,
      bugsByStatus,
      openBugs,
      bugCounts,
      scaledPriority,
      highOpenFromProjects,
      updates,
      updateStatusCounts,
      updateTypeCounts,
      updatesTotal: updates.length,
    };
  }, [data, period, periodBugStats]);

  const statusPieData = useMemo(() => {
    if (!view) return [];
    return [
      { key: "pending", name: "Pending", value: view.bugCounts.pending, fill: "var(--color-pending)" },
      {
        key: "in_progress",
        name: "In progress",
        value: view.bugCounts.in_progress,
        fill: "var(--color-in_progress)",
      },
      { key: "fixed", name: "Fixed", value: view.bugCounts.fixed, fill: "var(--color-fixed)" },
      { key: "declined", name: "Declined", value: view.bugCounts.declined, fill: "var(--color-declined)" },
      { key: "rejected", name: "Rejected", value: view.bugCounts.rejected, fill: "var(--color-rejected)" },
      { key: "duplicate", name: "Duplicate", value: view.bugCounts.duplicate, fill: "var(--color-duplicate)" },
    ].filter((d) => d.value > 0);
  }, [view]);

  const priorityPieData = useMemo(() => {
    if (!view) return [];
    return [
      { key: "high", name: "High", value: view.scaledPriority.high, fill: "var(--color-high)" },
      { key: "medium", name: "Medium", value: view.scaledPriority.medium, fill: "var(--color-medium)" },
      { key: "low", name: "Low", value: view.scaledPriority.low, fill: "var(--color-low)" },
    ].filter((d) => d.value > 0);
  }, [view]);

  const deadlinePieData = useMemo(() => {
    if (!data) return [];
    return [
      { key: "overdue", name: "Overdue", value: data.deadlineBuckets.overdue, fill: "var(--color-overdue)" },
      { key: "today", name: "Due today", value: data.deadlineBuckets.today, fill: "var(--color-today)" },
      { key: "week", name: "This week", value: data.deadlineBuckets.week, fill: "var(--color-week)" },
      { key: "later", name: "Later", value: data.deadlineBuckets.later, fill: "var(--color-later)" },
      { key: "none", name: "No deadline", value: data.deadlineBuckets.none, fill: "var(--color-none)" },
    ].filter((d) => d.value > 0);
  }, [data]);

  const projectStatusBarData = useMemo(() => {
    if (!data) return [];
    return [
      { key: "active", label: "Ongoing", value: data.projectStatusCounts.active },
      { key: "release_ready", label: "Release ready", value: data.projectStatusCounts.release_ready },
      { key: "completed", label: "Completed", value: data.projectStatusCounts.completed },
      { key: "archived", label: "Archived", value: data.projectStatusCounts.archived },
    ];
  }, [data]);

  const topProjectsBarData = useMemo(() => {
    if (!data) return [];
    return data.projectHealthRows
      .slice()
      .sort((a, b) => b.openBugs - a.openBugs)
      .slice(0, 8)
      .map((row) => ({
        name:
          row.project.name.length > 14
            ? `${row.project.name.slice(0, 14)}…`
            : row.project.name,
        open: row.openBugs,
        fixed: row.fixedBugs,
      }));
  }, [data]);

  const attendancePieData = useMemo(() => {
    if (!data) return [];
    return [
      {
        key: "checkedIn",
        name: "Checked in",
        value: data.checkedIn.length,
        fill: "var(--color-checkedIn)",
      },
      {
        key: "onLeave",
        name: "On leave",
        value: data.onLeave.length,
        fill: "var(--color-onLeave)",
      },
      {
        key: "notCheckedIn",
        name: "Not checked in",
        value: data.notCheckedIn.length,
        fill: "var(--color-notCheckedIn)",
      },
    ].filter((d) => d.value > 0);
  }, [data]);

  const bugVsFixBarData = useMemo(() => {
    if (!view) return [];
    return [
      { label: "Open", value: view.bugCounts.open, fill: "#f59e0b" },
      { label: "Fixed", value: view.bugCounts.fixed, fill: "#10b981" },
      { label: "Pending", value: view.bugCounts.pending, fill: "#fb923c" },
      { label: "In progress", value: view.bugCounts.in_progress, fill: "#3b82f6" },
    ];
  }, [view]);

  const updateStatusPieData = useMemo(() => {
    if (!view) return [];
    return [
      {
        key: "pending",
        name: "Pending",
        value: view.updateStatusCounts.pending,
        fill: "var(--color-pending)",
      },
      {
        key: "approved",
        name: "Approved",
        value: view.updateStatusCounts.approved,
        fill: "var(--color-approved)",
      },
      {
        key: "completed",
        name: "Completed",
        value: view.updateStatusCounts.completed,
        fill: "var(--color-completed)",
      },
      {
        key: "declined",
        name: "Declined",
        value: view.updateStatusCounts.declined,
        fill: "var(--color-declined)",
      },
    ].filter((d) => d.value > 0);
  }, [view]);

  const updateTypeBarData = useMemo(() => {
    if (!view) return [];
    return [
      { key: "feature", label: "Feature", value: view.updateTypeCounts.feature },
      { key: "updation", label: "Update", value: view.updateTypeCounts.updation },
      { key: "maintenance", label: "Maintenance", value: view.updateTypeCounts.maintenance },
    ];
  }, [view]);

  const openUpdatesCount = view
    ? view.updateStatusCounts.pending + view.updateStatusCounts.approved
    : 0;

  const updatesProjectOptions = useMemo(() => {
    if (!view?.updates?.length) return [];
    const byId = new Map<string, string>();
    view.updates.forEach((u) => {
      const id = String(u.project_id || "");
      if (!id) return;
      if (!byId.has(id)) {
        byId.set(id, u.project_name || "Untitled project");
      }
    });
    return Array.from(byId.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [view]);

  const filteredRecentUpdates = useMemo(() => {
    if (!view?.updates) return [];
    return view.updates.filter((u) => {
      if (updatesProjectFilter !== "all" && String(u.project_id) !== updatesProjectFilter) {
        return false;
      }
      if (updatesStatusFilter !== "all" && u.status !== updatesStatusFilter) {
        return false;
      }
      return true;
    });
  }, [view, updatesProjectFilter, updatesStatusFilter]);

  const hasUpdatesFilters =
    updatesProjectFilter !== "all" || updatesStatusFilter !== "all";

  const workforcePeriodHours = useMemo(() => {
    if (!data?.trackableUsers?.length) {
      return {
        hoursCredited: 0,
        workHours: 0,
        leaveHours: 0,
        hoursOt: 0,
        hoursNet: 0,
        tasksCompleted: 0,
        withHours: 0,
      };
    }
    return sumWorkforcePeriodHours(data.trackableUsers, teamPeriodStats);
  }, [data?.trackableUsers, teamPeriodStats]);

  if (!isAdmin) {
    return (
      <div className="min-w-0 w-full">
          <div className="relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-blue-50/50 via-indigo-50/30 to-purple-50/50 dark:from-blue-950/20 dark:via-indigo-950/10 dark:to-purple-950/20 rounded-2xl" />
            <div className="relative bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-2xl p-12 text-center">
              <div className="mx-auto w-20 h-20 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center shadow-2xl mb-6">
                <Lock className="h-10 w-10 text-white" />
              </div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-3">Access Denied</h1>
              <p className="text-lg text-gray-600 dark:text-gray-400 max-w-md mx-auto">
                This tracking dashboard is available to administrators only.
              </p>
            </div>
          </div>
      </div>
    );
  }

  const formatKpiHours = (hours: number) => {
    if (!Number.isFinite(hours)) return "—";
    const rounded = Math.round(hours * 10) / 10;
    return Number.isInteger(rounded)
      ? `${rounded.toLocaleString()}h`
      : `${rounded.toFixed(1)}h`;
  };

  const dueTodayCount = data?.deadlineBuckets.today ?? 0;
  const dueTomorrowCount = data
    ? data.dueTodayTomorrow.filter((h) => h.daysUntil === 1).length
    : 0;
  // Why: Only paint KPI values from period stats that match the selected range.
  const raisedBugs = periodBugStatsAccurate ? (periodBugStats?.raised ?? 0) : 0;
  const fixedBugs = periodBugStatsAccurate ? (periodBugStats?.fixed ?? view?.bugCounts.fixed ?? 0) : 0;
  const retestsDone = periodBugStatsAccurate ? (periodBugStats?.retests?.total ?? 0) : 0;
  const retestsPending = periodBugStatsAccurate
    ? (periodBugStats?.retests?.pending ?? 0)
    : 0;
  const prevRaised = previousPeriodStatsAccurate
    ? (previousPeriodBugStats?.raised ?? null)
    : null;
  const prevFixed = previousPeriodStatsAccurate
    ? (previousPeriodBugStats?.fixed ?? null)
    : null;
  const prevRetestsDone = previousPeriodStatsAccurate
    ? (previousPeriodBugStats?.retests?.total ?? null)
    : null;
  const prevLabel =
    previousPeriodStatsAccurate && previousPeriod ? previousPeriod.label : null;

  type OpsKpiCard = {
    title: string;
    value: number | string;
    hint: string;
    icon: LucideIcon;
    gradient: string;
    chip: string;
    valueClass: string;
    tab?: DashboardTab;
    href?: string;
  };

  const projectKpiCards: OpsKpiCard[] =
    data && view
      ? [
          {
            title: "Total projects",
            value: data.projects.length,
            hint: `${data.trackableCount} active · ${data.projectStatusCounts.archived} archived · ${data.projectStatusCounts.completed} completed`,
            icon: FolderKanban,
            gradient: "from-blue-500 to-indigo-600",
            chip: "from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 border-blue-200 dark:border-blue-800",
            valueClass: "text-blue-700 dark:text-blue-300",
            tab: "projects",
          },
          {
            title: "Active projects",
            value: data.trackableCount,
            hint: `${data.projectStatusCounts.active} live · ${data.projectStatusCounts.release_ready} release ready`,
            icon: Rocket,
            gradient: "from-sky-500 to-blue-600",
            chip: "from-sky-50 to-blue-50 dark:from-sky-950/30 dark:to-blue-950/30 border-sky-200 dark:border-sky-800",
            valueClass: "text-sky-700 dark:text-sky-300",
            tab: "projects",
          },
          {
            title: "Archived",
            value: data.projectStatusCounts.archived,
            hint: "Included in total projects",
            icon: Archive,
            gradient: "from-slate-500 to-zinc-600",
            chip: "from-slate-50 to-zinc-50 dark:from-slate-950/30 dark:to-zinc-950/30 border-slate-200 dark:border-slate-700",
            valueClass: "text-slate-700 dark:text-slate-200",
            tab: "projects",
          },
          {
            title: "Overdue",
            value: data.overdue.length,
            hint: "Past deadline",
            icon: AlertTriangle,
            gradient: "from-red-500 to-orange-600",
            chip: "from-red-50 to-orange-50 dark:from-red-950/30 dark:to-orange-950/30 border-red-200 dark:border-red-800",
            valueClass: "text-red-700 dark:text-red-300",
            tab: "pendings",
          },
          {
            title: "Due today + tomorrow",
            value: data.dueTodayTomorrow.length,
            hint:
              data.dueTodayTomorrow.length > 0
                ? `${dueTodayCount} today · ${dueTomorrowCount} tomorrow`
                : "No immediate deadlines",
            icon: CalendarClock,
            gradient: "from-amber-500 to-yellow-600",
            chip: "from-amber-50 to-yellow-50 dark:from-amber-950/30 dark:to-yellow-950/30 border-amber-200 dark:border-amber-800",
            valueClass: "text-amber-700 dark:text-amber-300",
            tab: "pendings",
          },
        ]
      : [];

  const bugKpiCards: OpsKpiCard[] =
    data && view
      ? [
          {
            title: "Raised bugs",
            value: raisedBugs,
            hint: formatPeriodCompareHint(
              raisedBugs,
              prevRaised,
              prevLabel,
              `Filed ${periodPhrase(period.title)}`
            ),
            icon: PlusCircle,
            gradient: "from-orange-500 to-amber-600",
            chip: "from-orange-50 to-amber-50 dark:from-orange-950/30 dark:to-amber-950/30 border-orange-200 dark:border-orange-800",
            valueClass: "text-orange-700 dark:text-orange-300",
            tab: "bugs-fixes",
          },
          {
            title: "Open bugs",
            value: view.bugCounts.open,
            hint: `${view.highOpenFromProjects} high priority`,
            icon: BugIcon,
            gradient: "from-rose-500 to-red-600",
            chip: "from-rose-50 to-red-50 dark:from-rose-950/30 dark:to-red-950/30 border-rose-200 dark:border-rose-800",
            valueClass: "text-rose-700 dark:text-rose-300",
            tab: "bugs-fixes",
          },
          {
            title: "Fixed",
            value: fixedBugs,
            hint: formatPeriodCompareHint(
              fixedBugs,
              prevFixed,
              prevLabel,
              `Fixed ${periodPhrase(period.title)}`
            ),
            icon: CheckCircle2,
            gradient: "from-emerald-500 to-teal-600",
            chip: "from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30 border-emerald-200 dark:border-emerald-800",
            valueClass: "text-emerald-700 dark:text-emerald-300",
            tab: "bugs-fixes",
          },
          {
            title: "Retests done",
            value: retestsDone,
            hint: [
              formatPeriodCompareHint(
                retestsDone,
                prevRetestsDone,
                prevLabel,
                `Verified ${periodPhrase(period.title)}`
              ),
              retestsPending > 0 ? `${retestsPending} pending` : null,
            ]
              .filter(Boolean)
              .join(" · "),
            icon: ClipboardCheck,
            gradient: "from-violet-500 to-purple-600",
            chip: "from-violet-50 to-purple-50 dark:from-violet-950/30 dark:to-purple-950/30 border-violet-200 dark:border-violet-800",
            valueClass: "text-violet-700 dark:text-violet-300",
            tab: "pendings",
          },
          {
            title: "Retests pending",
            value: retestsPending,
            hint:
              retestsDone > 0
                ? `${retestsDone} verified ${periodPhrase(period.title)}`
                : "Awaiting tester verification",
            icon: TrendingUp,
            gradient: "from-fuchsia-500 to-pink-600",
            chip: "from-fuchsia-50 to-pink-50 dark:from-fuchsia-950/30 dark:to-pink-950/30 border-fuchsia-200 dark:border-fuchsia-800",
            valueClass: "text-fuchsia-700 dark:text-fuchsia-300",
            tab: "pendings",
          },
        ]
      : [];

  const teamKpiCards: OpsKpiCard[] =
    data && view
      ? [
          {
            title: "Checked in",
            value: data.checkedIn.length,
            hint:
              data.onLeave.length > 0
                ? `${data.onLeave.length} on leave · ${data.notCheckedIn.length} not in`
                : `${data.notCheckedIn.length} not in`,
            icon: Users,
            gradient: "from-cyan-500 to-blue-600",
            chip: "from-cyan-50 to-blue-50 dark:from-cyan-950/30 dark:to-blue-950/30 border-cyan-200 dark:border-cyan-800",
            valueClass: "text-cyan-700 dark:text-cyan-300",
            tab: "team",
          },
          {
            title: "Total users",
            value: data.userTotals.total,
            hint: `${data.userTotals.active.toLocaleString()} active · ${data.userTotals.inactive.toLocaleString()} inactive`,
            icon: UsersRound,
            gradient: "from-slate-500 to-gray-700",
            chip: "from-slate-50 to-gray-50 dark:from-slate-950/30 dark:to-gray-950/30 border-slate-200 dark:border-slate-800",
            valueClass: "text-slate-700 dark:text-slate-200",
            href: isSuperAdmin ? `/${role}/users` : undefined,
          },
        ]
      : [];

  const renderKpiCard = (card: OpsKpiCard) => {
    const cardClass = cn(
      "group relative overflow-hidden rounded-2xl border bg-gradient-to-br p-4 sm:p-5 shadow-sm transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 text-left w-full min-w-0",
      card.chip
    );
    const body = (
      <>
        <div className="flex items-start justify-between gap-2 mb-3">
          <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 leading-snug line-clamp-2 min-w-0">
            {card.title}
          </span>
          <div
            className={cn(
              "p-2 rounded-xl bg-gradient-to-br text-white shadow-md shrink-0",
              card.gradient
            )}
          >
            <card.icon className="h-3.5 w-3.5" />
          </div>
        </div>
        <p
          className={cn(
            "text-2xl sm:text-3xl font-bold tabular-nums tracking-tight",
            card.valueClass
          )}
        >
          {typeof card.value === "number" ? card.value.toLocaleString() : card.value}
        </p>
        <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2 font-medium min-h-[1.25rem]">
          {card.hint}
        </p>
      </>
    );
    if (card.href) {
      return (
        <Link key={card.title} to={card.href} className={cardClass}>
          {body}
        </Link>
      );
    }
    return (
      <button
        key={card.title}
        type="button"
        onClick={() => card.tab && setActiveTab(card.tab)}
        className={cardClass}
      >
        {body}
      </button>
    );
  };

  const hoursReady = teamPeriodStatsAccurate;
  const {
    hoursCredited,
    workHours: hoursWork,
    leaveHours: hoursLeave,
    hoursOt,
    hoursNet,
    tasksCompleted: hoursTasksCompleted,
    withHours: hoursWorkedMembers,
  } = workforcePeriodHours;

  const hoursKpiCards =
    data && view
      ? [
          {
            title: period.hoursLabel,
            value: !hoursReady ? "…" : formatKpiHours(hoursCredited),
            hint:
              hoursLeave > 0
                ? `Work ${formatKpiHours(hoursWork)} · Leave ${formatKpiHours(hoursLeave)}`
                : period.rangeLabel,
            icon: Hourglass,
            gradient: "from-indigo-500 to-violet-600",
            chip: "from-indigo-50 to-violet-50 dark:from-indigo-950/30 dark:to-violet-950/30 border-indigo-200 dark:border-indigo-800",
            valueClass: "text-indigo-700 dark:text-indigo-300",
            tab: "work" as DashboardTab,
          },
          {
            title: "Approved OT",
            value: !hoursReady ? "…" : formatKpiHours(hoursOt),
            hint: `Avg ${
              hoursWorkedMembers > 0
                ? formatKpiHours(hoursOt / hoursWorkedMembers)
                : "0h"
            } / member`,
            icon: Timer,
            gradient: "from-rose-500 to-orange-600",
            chip: "from-rose-50 to-orange-50 dark:from-rose-950/30 dark:to-orange-950/30 border-rose-200 dark:border-rose-800",
            valueClass: "text-rose-700 dark:text-rose-300",
            tab: "work" as DashboardTab,
          },
          {
            title: "Net hours",
            value: !hoursReady ? "…" : formatKpiHours(hoursNet),
            hint: "Credited + approved OT",
            icon: Target,
            gradient: "from-sky-500 to-cyan-600",
            chip: "from-sky-50 to-cyan-50 dark:from-sky-950/30 dark:to-cyan-950/30 border-sky-200 dark:border-sky-800",
            valueClass: "text-sky-700 dark:text-sky-300",
            tab: "work" as DashboardTab,
          },
          {
            title: "Tasks done",
            value: !hoursReady ? "…" : hoursTasksCompleted.toLocaleString(),
            hint:
              hoursWorkedMembers > 0
                ? `${hoursWorkedMembers} members with hours`
                : period.title,
            icon: ListChecks,
            gradient: "from-fuchsia-500 to-pink-600",
            chip: "from-fuchsia-50 to-pink-50 dark:from-fuchsia-950/30 dark:to-pink-950/30 border-fuchsia-200 dark:border-fuchsia-800",
            valueClass: "text-fuchsia-700 dark:text-fuchsia-300",
            tab: "work" as DashboardTab,
          },
        ]
      : [];

  return (
    <div className="min-w-0 w-full space-y-6 sm:space-y-8">
        <TeamBirthdayBanner />
        {/* Professional Header — matches Bugs / Fixes */}
        <div className="relative overflow-hidden rounded-2xl">
          <div className="absolute inset-0 bg-gradient-to-r from-blue-50/50 via-transparent to-emerald-50/50 dark:from-blue-950/20 dark:via-transparent dark:to-emerald-950/20" />
          <div className="relative bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-2xl p-4 sm:p-6 lg:p-8">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-5 min-w-0">
              <div className="space-y-3 min-w-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl shadow-lg shrink-0">
                    <LayoutDashboard className="h-6 w-6 text-white" />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold bg-gradient-to-r from-gray-900 via-gray-800 to-gray-700 dark:from-white dark:via-gray-100 dark:to-gray-300 bg-clip-text text-transparent tracking-tight">
                      Ops Dashboard
                    </h1>
                    <div className="h-1 w-20 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full mt-2" />
                  </div>
                </div>
                <p className="text-gray-600 dark:text-gray-400 text-sm sm:text-base lg:text-lg font-medium max-w-2xl break-words">
                  Projects, updates, deadlines, bugs & team analytics
                </p>
              </div>

              <div className="min-w-0 w-full lg:w-auto lg:max-w-md xl:max-w-lg lg:ml-auto">
                <DashboardPeriodFilter
                  preset={periodPreset}
                  customFrom={customFrom}
                  customTo={customTo}
                  period={period}
                  onPresetChange={setPeriodPreset}
                  onCustomFromChange={setCustomFrom}
                  onCustomToChange={setCustomTo}
                  isFetching={
                    dashboardFetching ||
                    periodStatsFetching ||
                    previousPeriodStatsFetching ||
                    teamPeriodFetching
                  }
                />
              </div>
            </div>
          </div>
        </div>

        {showInitialSkeleton ? (
          <OpsDashboardKpiSkeleton />
        ) : isError || !data || !view ? (
          <div className="relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-orange-50/50 via-yellow-50/30 to-red-50/50 dark:from-orange-950/20 dark:via-yellow-950/10 dark:to-red-950/20 rounded-2xl" />
            <div className="relative bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-2xl p-12 text-center space-y-4">
              <AlertTriangle className="h-10 w-10 mx-auto text-amber-500" />
              <h3 className="text-xl font-bold">Could not load dashboard</h3>
              <Button onClick={() => refetch()}>Try again</Button>
            </div>
          </div>
        ) : (
          <>
            {/* KPI groups — skeleton per section until period-accurate data is ready */}
            <div className="space-y-5 sm:space-y-6">
              {projectsSectionReady ? (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-3 px-0.5">
                    <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                      Projects & deadlines
                    </h2>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {data.projects.length} total · {data.upcoming.length} in 7 days
                    </span>
                  </div>
                  <div
                    className={cn(
                      "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4",
                      dashboardFetching ? "opacity-95" : null
                    )}
                  >
                    {projectKpiCards.map(renderKpiCard)}
                  </div>
                </section>
              ) : (
                <OpsKpiSectionSkeleton
                  titleWidth="w-40"
                  metaWidth="w-32"
                  count={5}
                  gridClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
                />
              )}

              {bugsSectionReady ? (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-3 px-0.5">
                    <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                      Bugs & quality
                    </h2>
                    <span className="text-[11px] text-muted-foreground">
                      {period.rangeLabel}
                      {prevLabel ? ` · vs ${prevLabel}` : ""}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                    {bugKpiCards.map(renderKpiCard)}
                  </div>
                </section>
              ) : (
                <OpsKpiSectionSkeleton
                  titleWidth="w-28"
                  metaWidth="w-36"
                  count={5}
                  gridClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
                />
              )}

              {teamSectionReady ? (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-3 px-0.5">
                    <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                      Team & hours
                    </h2>
                    <span className="text-[11px] text-muted-foreground">
                      {period.hoursLabel}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
                    {teamKpiCards.map(renderKpiCard)}
                    {hoursKpiCards.map((card) => (
                      <button
                        key={card.title}
                        type="button"
                        onClick={() => setActiveTab(card.tab)}
                        className={cn(
                          "group relative overflow-hidden rounded-2xl border bg-gradient-to-br p-4 sm:p-5 shadow-sm transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 text-left w-full min-w-0",
                          card.chip
                        )}
                      >
                        <div className="flex items-start justify-between gap-2 mb-3">
                          <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 leading-snug line-clamp-2 min-w-0">
                            {card.title}
                          </span>
                          <div
                            className={cn(
                              "p-2 rounded-xl bg-gradient-to-br text-white shadow-md shrink-0",
                              card.gradient
                            )}
                          >
                            <card.icon className="h-3.5 w-3.5" />
                          </div>
                        </div>
                        <p
                          className={cn(
                            "text-2xl sm:text-3xl font-bold tabular-nums tracking-tight",
                            card.valueClass
                          )}
                        >
                          {card.value}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2 font-medium min-h-[1.25rem]">
                          {card.hint}
                        </p>
                      </button>
                    ))}
                  </div>
                </section>
              ) : (
                <OpsKpiSectionSkeleton
                  titleWidth="w-28"
                  metaWidth="w-24"
                  count={6}
                  gridClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
                />
              )}
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6 sm:space-y-8">
              <div className={PANEL}>
                <div className="absolute inset-0 bg-gradient-to-r from-blue-50/40 via-transparent to-emerald-50/30 dark:from-blue-950/15 dark:via-transparent dark:to-emerald-950/10 pointer-events-none" />
                <div className="relative p-2 sm:p-2.5">
                  {/* Mobile / tablet: bottom sheet trigger */}
                  <div className="p-1 lg:hidden">
                    <Button
                      type="button"
                      variant="outline"
                      className="h-12 w-full justify-between rounded-2xl border-gray-200/70 bg-white/70 dark:border-gray-700/70 dark:bg-gray-800/70"
                      onClick={() => setDashTabSheetOpen(true)}
                    >
                      <span className="flex items-center gap-2 text-sm font-semibold min-w-0">
                        <ActiveDashTabIcon className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-300" />
                        <span className="truncate">{activeDashTabItem.label}</span>
                      </span>
                      <ChevronDown className="h-4 w-4 shrink-0 opacity-70" />
                    </Button>
                  </div>

                  {/* Desktop: equal-width flex tabs */}
                  <TabsList className="hidden lg:flex h-auto min-h-14 w-full flex-wrap gap-1.5 bg-transparent p-1">
                    {DASHBOARD_TAB_ITEMS.map((tab) => {
                      const Icon = tab.icon;
                      return (
                        <TabsTrigger
                          key={tab.value}
                          value={tab.value}
                          className="flex h-11 min-w-[7.5rem] flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold transition-all duration-300 data-[state=active]:border data-[state=active]:border-gray-200 data-[state=active]:bg-white data-[state=active]:shadow-lg dark:data-[state=active]:border-gray-700 dark:data-[state=active]:bg-gray-800"
                        >
                          <Icon className="h-4 w-4 shrink-0 opacity-80" />
                          <span className="truncate">{tab.label}</span>
                        </TabsTrigger>
                      );
                    })}
                  </TabsList>
                </div>
              </div>

              <Drawer open={dashTabSheetOpen} onOpenChange={setDashTabSheetOpen}>
                <DrawerContent className="rounded-t-3xl border-gray-200/70 bg-white/95 backdrop-blur-sm dark:border-gray-800/70 dark:bg-gray-900/95 lg:hidden">
                  <DrawerHeader className="pb-2 text-left">
                    <DrawerTitle className="text-2xl font-bold text-gray-900 dark:text-white">
                      Dashboard section
                    </DrawerTitle>
                    <DrawerDescription>
                      Jump to overview, projects, updates, bugs, analytics, team, or work retention
                    </DrawerDescription>
                  </DrawerHeader>
                  <div className="max-h-[65vh] space-y-3 overflow-y-auto hide-scrollbar px-4 pb-6">
                    {DASHBOARD_TAB_ITEMS.map((tab) => {
                      const isActive = activeTab === tab.value;
                      const Icon = tab.icon;
                      return (
                        <button
                          key={tab.value}
                          type="button"
                          onClick={() => setActiveTab(tab.value)}
                          className={cn(
                            "flex min-h-16 w-full items-center justify-between rounded-3xl px-4 py-4 transition-colors",
                            isActive
                              ? "bg-blue-600 text-white"
                              : "bg-gray-100/80 text-gray-900 dark:bg-gray-800/80 dark:text-gray-100"
                          )}
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <span
                              className={cn(
                                "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                                isActive ? "bg-blue-500/80" : "bg-gray-200 dark:bg-gray-700"
                              )}
                            >
                              <Icon className="h-5 w-5" />
                            </span>
                            <span className="text-lg font-semibold truncate">{tab.label}</span>
                          </span>
                          {isActive ? <Check className="h-5 w-5 shrink-0" /> : null}
                        </button>
                      );
                    })}
                  </div>
                </DrawerContent>
              </Drawer>

              <TabsContent value="overview" className="space-y-6 sm:space-y-8 mt-0">
                <BugPipelineCard bugCounts={view.bugCounts} role={role} />

                <RetestsHistoryPanel
                  role={role}
                  from={period.from}
                  to={period.to}
                  stats={periodBugStats?.retests}
                />

                <MonthlyOpsTimelinePanel enabled={isAdmin} />

                <div className={cn(PANEL, "p-5 sm:p-6 space-y-4")}>
                  <SectionTitle
                    icon={BugIcon}
                    title="Priority open bugs"
                    description="Highest-priority unresolved issues across projects"
                    gradient="from-orange-500 to-red-600"
                    action={
                      <Button asChild variant="ghost" size="sm" className="font-semibold">
                        <Link to={`/${role}/bugs`}>
                          All bugs
                          <ArrowRight className="h-4 w-4 ml-1" />
                        </Link>
                      </Button>
                    }
                  />
                  <StatusBugsTable
                    bugs={view.openBugs}
                    role={role}
                    mode="open"
                    emptyLabel="No open bugs in this period."
                    pageSize={12}
                  />
                </div>

                <div className="flex flex-col gap-5 sm:gap-6">
                  <div className="space-y-4">
                    <SectionTitle
                      icon={AlertTriangle}
                      title="Overdue deadlines"
                      description="Active projects past their deadline"
                      gradient="from-red-500 to-orange-600"
                      action={
                        <Badge variant="outline" className="tabular-nums font-bold px-2.5 py-1">
                          {data.overdue.length}
                        </Badge>
                      }
                    />
                    <DeadlineTable
                      rows={data.overdue}
                      role={role}
                      emptyLabel="No overdue project deadlines."
                    />
                  </div>
                  <div className="space-y-4">
                    <SectionTitle
                      icon={CalendarClock}
                      title="Upcoming deadlines"
                      description="Due today or within 7 days"
                      gradient="from-amber-500 to-yellow-600"
                      action={
                        <Badge variant="outline" className="tabular-nums font-bold px-2.5 py-1">
                          {data.upcoming.length}
                        </Badge>
                      }
                    />
                    <DeadlineTable
                      rows={data.upcoming}
                      role={role}
                      emptyLabel="No deadlines in the next week."
                    />
                  </div>
                </div>

                <RecentDeadlineRemindersPanel role={role} />

                <div className="space-y-4">
                  <SectionTitle
                    icon={Rocket}
                    title="Release ready"
                    description="Projects cleared for release — review open bugs before ship"
                    gradient="from-emerald-500 to-teal-600"
                    action={
                      <Badge variant="outline" className="tabular-nums font-bold px-2.5 py-1">
                        {data.releaseReady.length}
                      </Badge>
                    }
                  />
                  <DeadlineTable
                    rows={data.releaseReady}
                    role={role}
                    emptyLabel="No release-ready projects right now."
                  />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <ChartCard title="Bug status" description="Organization-wide pipeline" icon={BugIcon} gradient="from-orange-500 to-red-600">
                    <ChartContainer config={statusChartConfig} className="aspect-[4/3] w-full">
                      <PieChart>
                        <ChartTooltip content={<ChartTooltipContent nameKey="name" hideLabel />} />
                        <Pie
                          data={statusPieData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={55}
                          outerRadius={90}
                          strokeWidth={2}
                        >
                          {statusPieData.map((entry) => (
                            <Cell key={entry.key} fill={entry.fill} />
                          ))}
                        </Pie>
                        <ChartLegend content={<ChartLegendContent nameKey="name" />} />
                      </PieChart>
                    </ChartContainer>
                  </ChartCard>

                  <ChartCard title="Open vs fixed" description="Bugs and resolution volume" icon={CheckCircle2} gradient="from-emerald-500 to-teal-600">
                    <ChartContainer
                      config={{
                        value: { label: "Count", color: "#3b82f6" },
                      }}
                      className="aspect-[4/3] w-full"
                    >
                      <BarChart data={bugVsFixBarData} margin={{ left: 8, right: 8, top: 8 }}>
                        <CartesianGrid vertical={false} strokeDasharray="3 3" />
                        <XAxis dataKey="label" tickLine={false} axisLine={false} />
                        <YAxis tickLine={false} axisLine={false} width={40} />
                        <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                        <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                          {bugVsFixBarData.map((entry) => (
                            <Cell key={entry.label} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ChartContainer>
                  </ChartCard>
                </div>

              </TabsContent>

              
              <TabsContent value="pendings" className="space-y-6 sm:space-y-8 mt-0">
                {data && view ? (
                  <PendingsTab
                    role={role}
                    overdue={data.overdue}
                    upcoming={data.upcoming}
                    pendingBugs={data.bugsByStatus.pending}
                    pendingBugCount={data.bugCounts.pending}
                    pendingUpdates={data.updates.filter(
                      (u) => String(u.status || "").toLowerCase() === "pending"
                    )}
                    retestsPendingCount={periodBugStats?.retests?.pending ?? 0}
                    enabled={activeTab === "pendings"}
                  />
                ) : null}
              </TabsContent>

              <TabsContent value="projects" className="space-y-6 sm:space-y-8 mt-0">
                <div className="flex flex-wrap gap-3">
                  <Button
                    asChild
                    className="h-11 bg-gradient-to-r from-blue-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 text-white font-semibold shadow-lg"
                  >
                    <Link to={`/${role}/projects`}>
                      <FolderKanban className="mr-2 h-4 w-4" />
                      Open Projects page
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  {[
                    {
                      title: "Tracked",
                      value: data.trackableCount,
                      hint: "Active & release ready",
                      icon: FolderKanban,
                      tone: "text-blue-700 dark:text-blue-300",
                      chip: "from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 border-blue-200 dark:border-blue-800",
                      gradient: "from-blue-500 to-indigo-600",
                    },
                    {
                      title: "Overdue",
                      value: data.overdue.length,
                      hint: "Past deadline",
                      icon: AlertTriangle,
                      tone: "text-red-700 dark:text-red-300",
                      chip: "from-red-50 to-orange-50 dark:from-red-950/30 dark:to-orange-950/30 border-red-200 dark:border-red-800",
                      gradient: "from-red-500 to-orange-600",
                    },
                    {
                      title: "Due soon",
                      value: data.upcoming.length,
                      hint: "Next 7 days",
                      icon: CalendarClock,
                      tone: "text-amber-700 dark:text-amber-300",
                      chip: "from-amber-50 to-yellow-50 dark:from-amber-950/30 dark:to-yellow-950/30 border-amber-200 dark:border-amber-800",
                      gradient: "from-amber-500 to-yellow-600",
                    },
                    {
                      title: "Release ready",
                      value: data.releaseReady.length,
                      hint: "Ready to ship",
                      icon: Rocket,
                      tone: "text-emerald-700 dark:text-emerald-300",
                      chip: "from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30 border-emerald-200 dark:border-emerald-800",
                      gradient: "from-emerald-500 to-teal-600",
                    },
                  ].map((card) => (
                    <div
                      key={card.title}
                      className={cn(
                        "rounded-2xl border bg-gradient-to-br p-4 sm:p-5 shadow-sm",
                        card.chip
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                          {card.title}
                        </span>
                        <div
                          className={cn(
                            "p-2 rounded-xl bg-gradient-to-br text-white shadow-md",
                            card.gradient
                          )}
                        >
                          <card.icon className="h-3.5 w-3.5" />
                        </div>
                      </div>
                      <p className={cn("text-2xl sm:text-3xl font-bold tabular-nums", card.tone)}>
                        {card.value.toLocaleString()}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1.5 font-medium">{card.hint}</p>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 sm:gap-6">
                  <ChartCard
                    title="Project status"
                    description="Portfolio distribution by lifecycle stage"
                    icon={FolderKanban}
                    gradient="from-blue-500 to-indigo-600"
                  >
                    <ChartContainer config={projectStatusChartConfig} className="aspect-[4/3] w-full">
                      <BarChart data={projectStatusBarData} margin={{ left: 8, right: 8, top: 8 }}>
                        <CartesianGrid vertical={false} strokeDasharray="3 3" />
                        <XAxis dataKey="label" tickLine={false} axisLine={false} />
                        <YAxis tickLine={false} axisLine={false} width={36} />
                        <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                        <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                          {projectStatusBarData.map((entry) => (
                            <Cell
                              key={entry.key}
                              fill={`var(--color-${entry.key})`}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ChartContainer>
                  </ChartCard>

                  <ChartCard
                    title="Top open-bug load"
                    description="Projects with the most unresolved bugs"
                    icon={BugIcon}
                    gradient="from-orange-500 to-red-600"
                  >
                    <ChartContainer config={topProjectsChartConfig} className="aspect-[4/3] w-full">
                      <BarChart data={topProjectsBarData} layout="vertical" margin={{ left: 8, right: 8, top: 8 }}>
                        <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                        <XAxis type="number" tickLine={false} axisLine={false} />
                        <YAxis
                          dataKey="name"
                          type="category"
                          width={90}
                          tickLine={false}
                          axisLine={false}
                          tick={{ fontSize: 11 }}
                        />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Bar dataKey="open" fill="var(--color-open)" radius={[0, 6, 6, 0]} />
                      </BarChart>
                    </ChartContainer>
                  </ChartCard>
                </div>

                <div className="flex flex-col gap-5 sm:gap-6">
                  <div className="space-y-4">
                    <SectionTitle
                      icon={AlertTriangle}
                      title="Overdue deadlines"
                      description="Active projects past their deadline"
                      gradient="from-red-500 to-orange-600"
                    />
                    <DeadlineTable
                      rows={data.overdue}
                      role={role}
                      emptyLabel="No overdue projects."
                    />
                  </div>
                  <div className="space-y-4">
                    <SectionTitle
                      icon={CalendarClock}
                      title="Upcoming deadlines"
                      description="Due today or within 7 days"
                      gradient="from-amber-500 to-yellow-600"
                    />
                    <DeadlineTable
                      rows={data.upcoming}
                      role={role}
                      emptyLabel="No deadlines in the next 7 days."
                    />
                  </div>
                </div>

                <RecentDeadlineRemindersPanel role={role} />

                <div className="space-y-4">
                  <SectionTitle
                    icon={Rocket}
                    title="Release ready"
                    description="Projects cleared for release — review open bugs before ship"
                    gradient="from-emerald-500 to-teal-600"
                    action={
                      <Badge variant="outline" className="tabular-nums font-bold px-2.5 py-1">
                        {data.releaseReady.length}
                      </Badge>
                    }
                  />
                  <DeadlineTable
                    rows={data.releaseReady}
                    role={role}
                    emptyLabel="No release-ready projects right now."
                  />
                </div>

                <div className="space-y-4">
                  <SectionTitle
                    icon={FolderKanban}
                    title="Project health"
                    description="Ongoing projects sorted by deadline pressure, then open bugs"
                    gradient="from-blue-500 to-indigo-600"
                    action={
                      <Button asChild variant="ghost" size="sm" className="font-semibold">
                        <Link to={`/${role}/projects`}>
                          All projects
                          <ArrowRight className="h-4 w-4 ml-1" />
                        </Link>
                      </Button>
                    }
                  />
                  <div className={cn(PANEL, "overflow-hidden")}>
                    <div className="flex flex-col gap-3 p-3 md:hidden">
                      {data.projectHealthRows.length === 0 ? (
                        <p className="py-8 text-center text-sm text-muted-foreground">
                          No ongoing projects to show.
                        </p>
                      ) : (
                        data.projectHealthRows.map((row) => (
                          <Link
                            key={row.project.id}
                            to={`/${role}/projects/${row.project.id}`}
                            className="block min-w-0 rounded-xl border border-border/60 bg-background/70 p-4 hover:bg-muted/40"
                          >
                            <div className="flex min-w-0 items-start justify-between gap-3">
                              <p className="min-w-0 truncate font-semibold text-foreground">
                                {row.project.name}
                              </p>
                              <Badge className={cn("shrink-0 rounded-xl border-0", statusBadgeClass(row.project.status))}>
                                {getProjectStatusLabel(row.project.status)}
                              </Badge>
                            </div>
                            <div className="mt-2">
                              <p className={cn("text-sm font-medium", deadlineTone(row.bucket))}>
                                {row.deadline
                                  ? formatProjectDate(row.project.deadline_date)
                                  : "—"}
                              </p>
                              <p className={cn("text-xs", deadlineTone(row.bucket))}>
                                {deadlineLabel(row.bucket, row.daysUntil)}
                              </p>
                            </div>
                            <div className="mt-3 grid grid-cols-12 gap-2 text-center">
                              <div className="col-span-3 min-w-0">
                                <p className="text-[10px] uppercase text-muted-foreground">Open</p>
                                <p className="text-sm font-semibold tabular-nums">{row.openBugs}</p>
                              </div>
                              <div className="col-span-3 min-w-0">
                                <p className="text-[10px] uppercase text-muted-foreground">High</p>
                                <p className="text-sm font-semibold tabular-nums text-red-600 dark:text-red-400">
                                  {row.highBugs}
                                </p>
                              </div>
                              <div className="col-span-3 min-w-0">
                                <p className="text-[10px] uppercase text-muted-foreground">Fixed</p>
                                <p className="text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                                  {row.fixedBugs}
                                </p>
                              </div>
                              <div className="col-span-3 min-w-0">
                                <p className="text-[10px] uppercase text-muted-foreground">Updates</p>
                                <p className="text-sm font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                                  {row.updatesCount}
                                </p>
                              </div>
                            </div>
                          </Link>
                        ))
                      )}
                    </div>
                    <div className="hidden overflow-x-auto md:block">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-gray-50/80 dark:bg-gray-800/50 hover:bg-gray-50/80 dark:hover:bg-gray-800/50">
                            <TableHead className="font-semibold">Project</TableHead>
                            <TableHead className="font-semibold">Deadline</TableHead>
                            <TableHead className="font-semibold">Status</TableHead>
                            <TableHead className="text-right font-semibold">Open</TableHead>
                            <TableHead className="text-right font-semibold">High</TableHead>
                            <TableHead className="text-right font-semibold">Fixed</TableHead>
                            <TableHead className="text-right font-semibold">Updates</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {data.projectHealthRows.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={7} className="text-center text-muted-foreground py-10">
                                No ongoing projects to show.
                              </TableCell>
                            </TableRow>
                          ) : (
                            data.projectHealthRows.map((row) => (
                              <TableRow key={row.project.id}>
                                <TableCell>
                                  <Link
                                    to={`/${role}/projects/${row.project.id}`}
                                    className="font-semibold hover:text-blue-600 dark:hover:text-blue-400"
                                  >
                                    {row.project.name}
                                  </Link>
                                </TableCell>
                                <TableCell>
                                  <div className={cn("text-sm", deadlineTone(row.bucket))}>
                                    {row.deadline
                                      ? formatProjectDate(row.project.deadline_date)
                                      : "—"}
                                  </div>
                                  <div className={cn("text-xs", deadlineTone(row.bucket))}>
                                    {deadlineLabel(row.bucket, row.daysUntil)}
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <Badge className={cn("border-0", statusBadgeClass(row.project.status))}>
                                    {getProjectStatusLabel(row.project.status)}
                                  </Badge>
                                </TableCell>
                                <TableCell className="text-right tabular-nums font-semibold">
                                  {row.openBugs}
                                </TableCell>
                                <TableCell className="text-right tabular-nums text-red-600 dark:text-red-400">
                                  {row.highBugs}
                                </TableCell>
                                <TableCell className="text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                                  {row.fixedBugs}
                                </TableCell>
                                <TableCell className="text-right tabular-nums text-sky-600 dark:text-sky-400">
                                  {row.updatesCount}
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="updates" className="space-y-6 sm:space-y-8 mt-0">
                <div className="flex flex-wrap gap-3">
                  <Button
                    asChild
                    className="h-11 bg-gradient-to-r from-violet-600 to-indigo-700 hover:from-violet-700 hover:to-indigo-800 text-white font-semibold shadow-lg"
                  >
                    <Link to={`/${role}/updates`}>
                      <Megaphone className="mr-2 h-4 w-4" />
                      Open Updates page
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  {[
                    {
                      title: "Total",
                      value: view.updatesTotal,
                      hint: "In selected period",
                      icon: Megaphone,
                      tone: "text-violet-700 dark:text-violet-300",
                      chip: "from-violet-50 to-indigo-50 dark:from-violet-950/30 dark:to-indigo-950/30 border-violet-200 dark:border-violet-800",
                      gradient: "from-violet-500 to-indigo-600",
                    },
                    {
                      title: "In flight",
                      value: openUpdatesCount,
                      hint: "Pending + approved",
                      icon: Timer,
                      tone: "text-amber-700 dark:text-amber-300",
                      chip: "from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 border-amber-200 dark:border-amber-800",
                      gradient: "from-amber-500 to-orange-600",
                    },
                    {
                      title: "Completed",
                      value: view.updateStatusCounts.completed,
                      hint: "Shipped updates",
                      icon: CheckCircle2,
                      tone: "text-emerald-700 dark:text-emerald-300",
                      chip: "from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30 border-emerald-200 dark:border-emerald-800",
                      gradient: "from-emerald-500 to-teal-600",
                    },
                    {
                      title: "Declined",
                      value: view.updateStatusCounts.declined,
                      hint: "Not moving forward",
                      icon: AlertTriangle,
                      tone: "text-rose-700 dark:text-rose-300",
                      chip: "from-rose-50 to-red-50 dark:from-rose-950/30 dark:to-red-950/30 border-rose-200 dark:border-rose-800",
                      gradient: "from-rose-500 to-red-600",
                    },
                  ].map((card) => (
                    <div
                      key={card.title}
                      className={cn(
                        "rounded-2xl border bg-gradient-to-br p-4 sm:p-5 shadow-sm",
                        card.chip
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                          {card.title}
                        </span>
                        <div
                          className={cn(
                            "p-2 rounded-xl bg-gradient-to-br text-white shadow-md",
                            card.gradient
                          )}
                        >
                          <card.icon className="h-3.5 w-3.5" />
                        </div>
                      </div>
                      <p className={cn("text-2xl sm:text-3xl font-bold tabular-nums", card.tone)}>
                        {card.value.toLocaleString()}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1.5 font-medium">{card.hint}</p>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 sm:gap-6">
                  <ChartCard
                    title="Update status"
                    description="Pipeline across the organization"
                    icon={Megaphone}
                    gradient="from-violet-500 to-indigo-600"
                  >
                    {updateStatusPieData.length === 0 ? (
                      <p className="text-sm text-muted-foreground py-16 text-center">
                        No updates recorded yet.
                      </p>
                    ) : (
                      <ChartContainer config={updateStatusChartConfig} className="aspect-[4/3] w-full">
                        <PieChart>
                          <ChartTooltip content={<ChartTooltipContent nameKey="name" hideLabel />} />
                          <Pie
                            data={updateStatusPieData}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={55}
                            outerRadius={90}
                            strokeWidth={2}
                          >
                            {updateStatusPieData.map((entry) => (
                              <Cell key={entry.key} fill={entry.fill} />
                            ))}
                          </Pie>
                          <ChartLegend content={<ChartLegendContent nameKey="name" />} />
                        </PieChart>
                      </ChartContainer>
                    )}
                  </ChartCard>

                  <ChartCard
                    title="Update types"
                    description="Feature vs update vs maintenance mix"
                    icon={BarChart3}
                    gradient="from-sky-500 to-blue-600"
                  >
                    <ChartContainer config={updateTypeChartConfig} className="aspect-[4/3] w-full">
                      <BarChart data={updateTypeBarData} margin={{ left: 8, right: 8, top: 8 }}>
                        <CartesianGrid vertical={false} strokeDasharray="3 3" />
                        <XAxis dataKey="label" tickLine={false} axisLine={false} />
                        <YAxis tickLine={false} axisLine={false} width={36} />
                        <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                        <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                          {updateTypeBarData.map((entry) => (
                            <Cell key={entry.key} fill={`var(--color-${entry.key})`} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ChartContainer>
                  </ChartCard>
                </div>

                <div className={cn(PANEL, "p-5 sm:p-6 space-y-5")}>
                  <SectionTitle
                    icon={Megaphone}
                    title="Recent updates"
                    description={
                      hasUpdatesFilters
                        ? `${filteredRecentUpdates.length.toLocaleString()} matching · ${view.updatesTotal.toLocaleString()} in period`
                        : `${view.updatesTotal.toLocaleString()} in period · newest activity first`
                    }
                    gradient="from-violet-500 to-indigo-600"
                    action={
                      <Button asChild variant="ghost" size="sm" className="font-semibold">
                        <Link to={`/${role}/updates`}>
                          All updates
                          <ArrowRight className="h-4 w-4 ml-1" />
                        </Link>
                      </Button>
                    }
                  />

                  <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Project
                      </label>
                      <Select
                        value={updatesProjectFilter}
                        onValueChange={setUpdatesProjectFilter}
                      >
                        <SelectTrigger className="h-11 rounded-xl bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
                          <SelectValue placeholder="All projects" />
                        </SelectTrigger>
                        <SelectContent className="z-[60] max-h-72">
                          <SelectItem value="all">All projects</SelectItem>
                          {updatesProjectOptions.map((project) => (
                            <SelectItem key={project.id} value={project.id}>
                              {project.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5 flex-1 min-w-0 sm:max-w-[220px]">
                      <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Status
                      </label>
                      <Select
                        value={updatesStatusFilter}
                        onValueChange={setUpdatesStatusFilter}
                      >
                        <SelectTrigger className="h-11 rounded-xl bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
                          <SelectValue placeholder="All statuses" />
                        </SelectTrigger>
                        <SelectContent className="z-[60]">
                          <SelectItem value="all">All statuses</SelectItem>
                          <SelectItem value="pending">Pending</SelectItem>
                          <SelectItem value="approved">Approved</SelectItem>
                          <SelectItem value="completed">Completed</SelectItem>
                          <SelectItem value="declined">Declined</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {hasUpdatesFilters ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="h-11 px-4 rounded-xl font-semibold shrink-0"
                        onClick={() => {
                          setUpdatesProjectFilter("all");
                          setUpdatesStatusFilter("all");
                        }}
                      >
                        Clear filters
                      </Button>
                    ) : null}
                  </div>

                  <div className="overflow-x-auto -mx-1">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-gray-50/80 dark:bg-gray-800/50 hover:bg-gray-50/80 dark:hover:bg-gray-800/50">
                          <TableHead className="font-semibold">Update</TableHead>
                          <TableHead className="font-semibold">Project</TableHead>
                          <TableHead className="font-semibold">Type</TableHead>
                          <TableHead className="font-semibold">Status</TableHead>
                          <TableHead className="font-semibold">Owner</TableHead>
                          <TableHead className="font-semibold">Updated</TableHead>
                          <TableHead className="font-semibold text-right w-[1%]">
                            <span className="sr-only">Actions</span>
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredRecentUpdates.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={7} className="text-center text-muted-foreground py-10">
                              {hasUpdatesFilters
                                ? "No updates match these filters."
                                : "No updates to show."}
                            </TableCell>
                          </TableRow>
                        ) : (
                          filteredRecentUpdates.slice(0, 20).map((update) => (
                            <TableRow key={update.id}>
                              <TableCell>
                                <Link
                                  to={`/${role}/updates/${update.id}`}
                                  className="font-semibold hover:text-violet-600 dark:hover:text-violet-400 line-clamp-1 max-w-[220px] sm:max-w-xs"
                                >
                                  {update.title}
                                </Link>
                              </TableCell>
                              <TableCell className="text-sm text-muted-foreground">
                                {update.project_id ? (
                                  <Link
                                    to={`/${role}/projects/${update.project_id}`}
                                    className="hover:text-blue-600 dark:hover:text-blue-400"
                                  >
                                    {update.project_name || "—"}
                                  </Link>
                                ) : (
                                  update.project_name || "—"
                                )}
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline" className="font-medium capitalize">
                                  {updateTypeLabel(update.type)}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <Badge className={cn("border-0 capitalize", updateStatusBadgeClass(update.status))}>
                                  {update.status}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-sm text-muted-foreground">
                                {update.created_by_name || "—"}
                              </TableCell>
                              <TableCell className="text-sm tabular-nums text-muted-foreground whitespace-nowrap">
                                {formatShortDate(update.updated_at || update.created_at)}
                              </TableCell>
                              <TableCell className="text-right">
                                <Button
                                  asChild
                                  variant="outline"
                                  size="sm"
                                  className="h-8 px-3 rounded-lg font-semibold"
                                >
                                  <Link to={`/${role}/updates/${update.id}`}>
                                    View
                                    <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                                  </Link>
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="analytics" className="space-y-6 sm:space-y-8 mt-0">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <ChartCard
                    title="Open bug priority"
                    description="Estimated mix across open bugs"
                    icon={AlertTriangle}
                    gradient="from-red-500 to-orange-600"
                  >
                    <ChartContainer config={priorityChartConfig} className="aspect-[4/3] w-full">
                      <PieChart>
                        <ChartTooltip content={<ChartTooltipContent nameKey="name" hideLabel />} />
                        <Pie
                          data={priorityPieData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={50}
                          outerRadius={88}
                          paddingAngle={2}
                          strokeWidth={2}
                        >
                          {priorityPieData.map((entry) => (
                            <Cell key={entry.key} fill={entry.fill} />
                          ))}
                        </Pie>
                        <ChartLegend content={<ChartLegendContent nameKey="name" />} />
                      </PieChart>
                    </ChartContainer>
                  </ChartCard>

                  <ChartCard title="Deadline pressure" description="Active project deadline buckets" icon={CalendarClock} gradient="from-amber-500 to-orange-600">
                    <ChartContainer config={deadlineChartConfig} className="aspect-[4/3] w-full">
                      <PieChart>
                        <ChartTooltip content={<ChartTooltipContent nameKey="name" hideLabel />} />
                        <Pie
                          data={deadlinePieData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={50}
                          outerRadius={88}
                          paddingAngle={2}
                          strokeWidth={2}
                        >
                          {deadlinePieData.map((entry) => (
                            <Cell key={entry.key} fill={entry.fill} />
                          ))}
                        </Pie>
                        <ChartLegend content={<ChartLegendContent nameKey="name" />} />
                      </PieChart>
                    </ChartContainer>
                  </ChartCard>

                  <ChartCard title="Project status" description="Portfolio by status" icon={FolderKanban} gradient="from-blue-500 to-indigo-600">
                    <ChartContainer config={projectStatusChartConfig} className="aspect-[4/3] w-full">
                      <BarChart data={projectStatusBarData} margin={{ left: 8, right: 8, top: 8 }}>
                        <CartesianGrid vertical={false} strokeDasharray="3 3" />
                        <XAxis dataKey="label" tickLine={false} axisLine={false} />
                        <YAxis tickLine={false} axisLine={false} width={36} />
                        <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                        <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                          {projectStatusBarData.map((entry) => (
                            <Cell
                              key={entry.key}
                              fill={`var(--color-${entry.key})`}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ChartContainer>
                  </ChartCard>

                  <ChartCard
                    title="Top projects by open bugs"
                    description="Highest open-bug load (active)"
                    icon={FolderKanban}
                    gradient="from-orange-500 to-amber-600"
                  >
                    <ChartContainer config={topProjectsChartConfig} className="aspect-[4/3] w-full">
                      <BarChart
                        data={topProjectsBarData}
                        layout="vertical"
                        margin={{ left: 8, right: 12, top: 8, bottom: 8 }}
                      >
                        <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                        <XAxis type="number" tickLine={false} axisLine={false} />
                        <YAxis
                          type="category"
                          dataKey="name"
                          tickLine={false}
                          axisLine={false}
                          width={90}
                          tick={{ fontSize: 11 }}
                        />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Bar dataKey="open" fill="var(--color-open)" radius={[0, 6, 6, 0]} />
                        <Bar dataKey="fixed" fill="var(--color-fixed)" radius={[0, 6, 6, 0]} />
                      </BarChart>
                    </ChartContainer>
                  </ChartCard>

                  <ChartCard title="Team attendance" description="Check-in, leave, and still out today" icon={Users} gradient="from-cyan-500 to-blue-600">
                    <ChartContainer config={attendanceChartConfig} className="aspect-[4/3] w-full">
                      <PieChart>
                        <ChartTooltip content={<ChartTooltipContent nameKey="name" hideLabel />} />
                        <Pie
                          data={attendancePieData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={55}
                          outerRadius={90}
                          strokeWidth={2}
                        >
                          {attendancePieData.map((entry) => (
                            <Cell key={entry.key} fill={entry.fill} />
                          ))}
                        </Pie>
                        <ChartLegend content={<ChartLegendContent nameKey="name" />} />
                      </PieChart>
                    </ChartContainer>
                  </ChartCard>

                  <ChartCard title="Bug pipeline bars" description="Status volume comparison" icon={BarChart3} gradient="from-blue-500 to-indigo-600">
                    <ChartContainer config={statusChartConfig} className="aspect-[4/3] w-full">
                      <BarChart
                        data={[
                          { label: "Pending", value: view.bugCounts.pending, key: "pending" },
                          {
                            label: "In progress",
                            value: view.bugCounts.in_progress,
                            key: "in_progress",
                          },
                          { label: "Fixed", value: view.bugCounts.fixed, key: "fixed" },
                          { label: "Declined", value: view.bugCounts.declined, key: "declined" },
                          { label: "Rejected", value: view.bugCounts.rejected, key: "rejected" },
                          { label: "Duplicate", value: view.bugCounts.duplicate, key: "duplicate" },
                        ]}
                        margin={{ left: 8, right: 8, top: 8 }}
                      >
                        <CartesianGrid vertical={false} strokeDasharray="3 3" />
                        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                        <YAxis tickLine={false} axisLine={false} width={40} />
                        <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                        <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                          {["pending", "in_progress", "fixed", "declined", "rejected", "duplicate"].map((key) => (
                            <Cell key={key} fill={`var(--color-${key})`} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ChartContainer>
                  </ChartCard>
                </div>
              </TabsContent>

              <TabsContent value="bugs-fixes" className="space-y-6 sm:space-y-8 mt-0">
                <div className="flex flex-wrap gap-3">
                  <Button
                    asChild
                    className="h-11 bg-gradient-to-r from-orange-600 to-red-700 hover:from-orange-700 hover:to-red-800 text-white font-semibold shadow-lg"
                  >
                    <Link to={`/${role}/bugs`}>
                      <BugIcon className="mr-2 h-4 w-4" />
                      Open Bugs page
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                  <Button
                    asChild
                    className="h-11 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-semibold shadow-lg"
                  >
                    <Link to={`/${role}/fixes`}>
                      <CheckCircle2 className="mr-2 h-4 w-4" />
                      Open Fixes page
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                </div>

                <BugPipelineCard bugCounts={view.bugCounts} role={role} />

                <RetestsHistoryPanel
                  role={role}
                  from={period.from}
                  to={period.to}
                  stats={periodBugStats?.retests}
                />

                <div className={cn(PANEL, "p-5 sm:p-6 space-y-5")}>
                  <SectionTitle
                    icon={BugIcon}
                    title="Bugs & fixes by status"
                    description="Full lists — pending, in progress, fixed, declined, rejected"
                    gradient="from-orange-500 to-red-600"
                  />
                  <BugsFixesStatusPanel data={view} role={role} defaultStatus="open" />
                </div>

                <div className={cn(PANEL, "p-5 sm:p-6 space-y-5")}>
                  <SectionTitle
                    icon={CheckCircle2}
                    title="Fixes"
                    description={`Resolved bugs (${view.bugCounts.fixed.toLocaleString()} in period)`}
                    gradient="from-emerald-500 to-teal-600"
                    action={
                      <Button asChild variant="ghost" size="sm" className="font-semibold">
                        <Link to={`/${role}/fixes`}>
                          All fixes
                          <ArrowRight className="h-4 w-4 ml-1" />
                        </Link>
                      </Button>
                    }
                  />
                  <StatusBugsTable
                    bugs={view.bugsByStatus.fixed}
                    role={role}
                    mode="fixed"
                    emptyLabel="No fixed bugs yet."
                    pageSize={15}
                  />
                </div>

                <div className={cn(PANEL, "p-5 sm:p-6")}>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="p-2.5 rounded-xl shadow-lg text-white shrink-0 bg-gradient-to-br from-blue-500 to-indigo-600">
                        <FolderKanban className="h-4 w-4 sm:h-5 sm:w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                          Need project context?
                        </h3>
                        <p className="text-sm text-muted-foreground mt-0.5">
                          Deadlines, open-bug load, and update counts live in the Projects tab.
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 px-5 font-semibold shrink-0"
                      onClick={() => setActiveTab("projects")}
                    >
                      <FolderKanban className="mr-2 h-4 w-4" />
                      View Projects
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="team" className="space-y-6 mt-0">
                <div className="grid grid-cols-12 gap-4 sm:gap-5">
                  <div className="col-span-12 lg:col-span-5">
                    <ChartCard title="Attendance today" description="Checked in · on leave · still out" icon={Users} gradient="from-cyan-500 to-blue-600">
                      <ChartContainer config={attendanceChartConfig} className="aspect-[4/3] w-full">
                        <PieChart>
                          <ChartTooltip content={<ChartTooltipContent nameKey="name" hideLabel />} />
                          <Pie
                            data={attendancePieData}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={55}
                            outerRadius={90}
                            strokeWidth={2}
                          >
                            {attendancePieData.map((entry) => (
                              <Cell key={entry.key} fill={entry.fill} />
                            ))}
                          </Pie>
                          <ChartLegend content={<ChartLegendContent nameKey="name" />} />
                        </PieChart>
                      </ChartContainer>
                    </ChartCard>
                  </div>

                  <div className="col-span-12 lg:col-span-7 grid grid-cols-12 gap-3 sm:gap-4">
                    <div className="col-span-12 sm:col-span-4 relative overflow-hidden rounded-2xl border border-emerald-200/70 dark:border-emerald-800/50 bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/60 dark:from-emerald-950/40 dark:via-gray-900/80 dark:to-teal-950/20 p-5 sm:p-6 flex flex-col justify-center shadow-sm">
                      <div className="flex items-center justify-between gap-3 mb-3">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-700/80 dark:text-emerald-300/80">
                          Checked in
                        </span>
                        <div className="p-2 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md">
                          <CheckCircle2 className="h-4 w-4" />
                        </div>
                      </div>
                      <p className="text-3xl sm:text-4xl font-bold tabular-nums tracking-tight text-emerald-700 dark:text-emerald-300">
                        {data.checkedIn.length}
                      </p>
                      <p className="text-xs text-muted-foreground mt-2 font-medium">
                        {data.onlineNow.length} online or idle
                      </p>
                    </div>
                    <div className="col-span-12 sm:col-span-4 relative overflow-hidden rounded-2xl border border-teal-200/70 dark:border-teal-800/50 bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/40 dark:via-gray-900/80 dark:to-cyan-950/20 p-5 sm:p-6 flex flex-col justify-center shadow-sm">
                      <div className="flex items-center justify-between gap-3 mb-3">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-700/80 dark:text-teal-300/80">
                          On leave
                        </span>
                        <div className="p-2 rounded-xl bg-gradient-to-br from-teal-500 to-cyan-600 text-white shadow-md">
                          <CalendarOff className="h-4 w-4" />
                        </div>
                      </div>
                      <p className="text-3xl sm:text-4xl font-bold tabular-nums tracking-tight text-teal-700 dark:text-teal-300">
                        {data.onLeave.length}
                      </p>
                      <p className="text-xs text-muted-foreground mt-2 font-medium">
                        Approved leave today
                      </p>
                    </div>
                    <div className="col-span-12 sm:col-span-4 relative overflow-hidden rounded-2xl border border-amber-200/70 dark:border-amber-800/50 bg-gradient-to-br from-amber-50/90 via-white to-orange-50/60 dark:from-amber-950/40 dark:via-gray-900/80 dark:to-orange-950/20 p-5 sm:p-6 flex flex-col justify-center shadow-sm">
                      <div className="flex items-center justify-between gap-3 mb-3">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-700/80 dark:text-amber-300/80">
                          Not checked in
                        </span>
                        <div className="p-2 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-md">
                          <Timer className="h-4 w-4" />
                        </div>
                      </div>
                      <p className="text-3xl sm:text-4xl font-bold tabular-nums tracking-tight text-amber-700 dark:text-amber-300">
                        {data.notCheckedIn.length}
                      </p>
                      <p className="text-xs text-muted-foreground mt-2 font-medium">
                        Still expected in
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-12 gap-5 sm:gap-6 items-stretch">
                  <div className="col-span-12 lg:col-span-4 flex">
                    <AttendancePeoplePanel
                      title="Checked in today"
                      description="Team members who started work"
                      count={data.checkedIn.length}
                      icon={CheckCircle2}
                      gradient="from-emerald-500 to-teal-600"
                      accent="emerald"
                      emptyLabel="Nobody checked in yet."
                    >
                      {data.checkedIn
                        .slice()
                        .sort((a, b) => (b.today_hours_worked || 0) - (a.today_hours_worked || 0))
                        .map((user) => (
                          <TrackingUserRow
                            key={user.id}
                            user={user}
                            role={role}
                            showHours
                            canOpenUserProfile={isSuperAdmin}
                            accent="emerald"
                          />
                        ))}
                    </AttendancePeoplePanel>
                  </div>

                  <div className="col-span-12 lg:col-span-4 flex">
                    <AttendancePeoplePanel
                      title="On leave today"
                      description="Approved leave — not expected to check in"
                      count={data.onLeave.length}
                      icon={CalendarOff}
                      gradient="from-teal-500 to-cyan-600"
                      accent="teal"
                      emptyLabel="Nobody is on approved leave today."
                      footer={
                        <Button
                          asChild
                          variant="outline"
                          size="sm"
                          className="h-10 rounded-xl font-semibold w-full"
                        >
                          <Link to={`/${role}/leave-requests`}>Leave requests</Link>
                        </Button>
                      }
                    >
                      {data.onLeave.map((user) => (
                        <TrackingUserRow
                          key={user.id}
                          user={user}
                          role={role}
                          accent="teal"
                          showLeave
                          canOpenUserProfile={isSuperAdmin}
                        />
                      ))}
                    </AttendancePeoplePanel>
                  </div>

                  <div className="col-span-12 lg:col-span-4 flex">
                    <AttendancePeoplePanel
                      title="Not checked in"
                      description="Developers and testers still expected"
                      count={data.notCheckedIn.length}
                      icon={Clock}
                      gradient="from-amber-500 to-orange-600"
                      accent="amber"
                      emptyLabel="Everyone who should be in is checked in."
                      footer={
                        <div className="grid grid-cols-12 gap-2">
                          {isSuperAdmin ? (
                            <Button
                              asChild
                              variant="outline"
                              size="sm"
                              className="col-span-12 sm:col-span-6 h-10 rounded-xl font-semibold"
                            >
                              <Link to={`/${role}/users`}>Users & work stats</Link>
                            </Button>
                          ) : null}
                          <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className={cn(
                              "h-10 rounded-xl font-semibold",
                              isSuperAdmin ? "col-span-12 sm:col-span-6" : "col-span-12"
                            )}
                          >
                            <Link to={`/${role}/activity`}>Activity feed</Link>
                          </Button>
                        </div>
                      }
                    >
                      {data.notCheckedIn.map((user) => (
                        <TrackingUserRow
                          key={user.id}
                          user={user}
                          role={role}
                          accent="amber"
                          canOpenUserProfile={isSuperAdmin}
                        />
                      ))}
                    </AttendancePeoplePanel>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="work" className="space-y-6 sm:space-y-8 mt-0">
                <WorkRetentionTab
                  trackableUsers={data.trackableUsers}
                  role={role}
                  isSuperAdmin={isSuperAdmin}
                  enabled={isAdmin && activeTab === "work"}
                  period={period}
                />
              </TabsContent>
            </Tabs>
          </>
        )}
    </div>
  );
}
