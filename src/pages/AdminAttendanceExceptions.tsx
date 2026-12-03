import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarClock,
  Check,
  ChevronRight,
  AlertTriangle,
  Filter,
  Home,
  Loader2,
  MapPin,
  Search,
  Shield,
  Trash2,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DashboardPeriodFilter } from '@/components/dashboard/DashboardPeriodFilter';
import { DatePicker } from '@/components/ui/DatePicker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs } from '@/components/ui/tabs';
import { toast } from '@/components/ui/use-toast';
import {
  LIST_TABS_CONTENT,
  ListPageTabTrigger,
  ListPageTabsShell,
} from '@/components/layout/list-page';
import { useAuth } from '@/context/AuthContext';
import {
  resolveWorkPeriod,
  type WorkPeriodPreset,
} from '@/lib/dashboardPeriod';
import {
  cn,
  getEffectiveRole,
  hasPermissionOrAdmin,
  isAttendanceRosterUser,
} from '@/lib/utils';
import { usePermissions } from '@/hooks/usePermissions';
import {
  listAllAttendanceExceptions,
  saveAttendanceException,
  type AttendanceExceptionsAllPayload,
} from '@/services/attendanceExceptionService';
import {
  deleteWfhRequest,
  listPendingWfhRequests,
  reviewWfhRequest,
  type WfhRequest,
} from '@/services/wfhRequestService';
import { notifyAdminNavCountsChanged } from '@/services/adminNavCountsService';
import { userService } from '@/services/userService';
import type { User } from '@/types';
import {
  ATTENDANCE_PEOPLE_ROLE_FILTER_OPTIONS,
  compareAttendancePeople,
  formatDay,
  formatDayShort,
  formatHoursShort,
  isAccountActive,
  todayYMD,
  type UserRosterRow,
} from '@/pages/adminAttendanceShared';

/**
 * Admin attendance exceptions — list: people roster, pending WFH, grant form.
 * Day-level detail lives on `/attendance-exceptions/:userId`.
 */
export default function AdminAttendanceExceptions() {
  const { currentUser } = useAuth();
  const { hasPermission } = usePermissions(null);
  const role = getEffectiveRole(currentUser || {});
  const canManageAttendance = hasPermissionOrAdmin(role, hasPermission, 'ATTENDANCE_MANAGE');
  const navigate = useNavigate();

  const [data, setData] = useState<AttendanceExceptionsAllPayload | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  /** Why: Active / Deactivated tabs — default Active so deactivated staff stay out of the way. */
  const [accountFilter, setAccountFilter] = useState<'active' | 'deactivated'>('active');
  const [activityFilter, setActivityFilter] = useState('all');
  const [pendingWfh, setPendingWfh] = useState<WfhRequest[]>([]);
  const [wfhReview, setWfhReview] = useState<{
    request: WfhRequest;
    action: 'approve' | 'reject' | 'delete';
  } | null>(null);
  const [wfhReviewing, setWfhReviewing] = useState(false);

  const [grantUserId, setGrantUserId] = useState('');
  const [exceptionDates, setExceptionDates] = useState<string[]>([todayYMD()]);
  const [allowWfh, setAllowWfh] = useState(true);
  const [forgiveLate, setForgiveLate] = useState(false);
  const [adminNote, setAdminNote] = useState('');

  /** Why: Same Ops Dashboard period presets — KPIs + people stats follow this range. */
  const [periodPreset, setPeriodPreset] = useState<WorkPeriodPreset>('month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const period = useMemo(
    () => resolveWorkPeriod(periodPreset, customFrom, customTo),
    [periodPreset, customFrom, customTo]
  );

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const [payload, userList, wfhPayload] = await Promise.all([
        listAllAttendanceExceptions({ from: period.from, to: period.to }),
        userService.getUsers().catch(() => [] as User[]),
        listPendingWfhRequests().catch(() => ({
          pending: [] as WfhRequest[],
          pending_count: 0,
          today: todayYMD(),
        })),
      ]);
      setData(payload);
      setPendingWfh(Array.isArray(wfhPayload.pending) ? wfhPayload.pending : []);
      // Why: Developers + CODO testers + Creators only; include deactivated (sorted later).
      const staff = (userList || [])
        .filter((u) => isAttendanceRosterUser(u))
        .sort(compareAttendancePeople);
      setUsers(staff);
      setGrantUserId((prev) => {
        if (prev && staff.some((u) => String(u.id) === prev)) return prev;
        return staff[0] ? String(staff[0].id) : '';
      });
    } catch (e) {
      toast({
        title: 'Could not load attendance exceptions',
        description: e instanceof Error ? e.message : 'Please try again.',
        variant: 'destructive',
      });
      setData(null);
      setPendingWfh([]);
    } finally {
      setLoading(false);
    }
  }, [period.from, period.to]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  /**
   * Why: Prefer SQL GROUP BY summaries — recent sample rows are capped and
   * must never drive roster/KPI totals (that locked exceptions at 500).
   * Only apply when payload from/to matches the selected period filter.
   */
  const periodDataAccurate =
    Boolean(data) &&
    String(data?.from_date ?? '') === period.from &&
    String(data?.to_date ?? '') === period.to;

  const exceptionsByUser = useMemo(() => {
    const map = new Map<
      string,
      {
        exceptionCount: number;
        lateCount: number;
        officeActiveDays: number;
        latestExceptionDate: string | null;
        latestLateDate: string | null;
      }
    >();
    if (!periodDataAccurate) return map;
    for (const summary of data?.users ?? []) {
      const uid = String(summary.user_id ?? '');
      if (!uid) continue;
      map.set(uid, {
        exceptionCount: Number(summary.exception_count) || 0,
        lateCount: Number(summary.late_count) || 0,
        officeActiveDays: Number(summary.office_active_days) || 0,
        latestExceptionDate: summary.latest_exception_date ?? null,
        latestLateDate: summary.latest_late_date ?? null,
      });
    }
    return map;
  }, [data, periodDataAccurate]);

  const roster: UserRosterRow[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows: UserRosterRow[] = users.map((user) => {
      const stats = exceptionsByUser.get(String(user.id));
      return {
        user,
        exceptionCount: stats?.exceptionCount ?? 0,
        lateCount: stats?.lateCount ?? 0,
        officeActiveDays: stats?.officeActiveDays ?? 0,
        latestExceptionDate: stats?.latestExceptionDate ?? null,
        latestLateDate: stats?.latestLateDate ?? null,
      };
    });

    const filtered = rows.filter((row) => {
      if (roleFilter !== 'all') {
        const r = String(row.user.role || '').toLowerCase();
        if (r !== roleFilter) return false;
      }
      const active = isAccountActive(row.user);
      if (accountFilter === 'active' && !active) return false;
      if (accountFilter === 'deactivated' && active) return false;
      if (activityFilter === 'exceptions' && row.exceptionCount <= 0) return false;
      if (activityFilter === 'late' && row.lateCount <= 0) return false;
      if (activityFilter === 'office' && row.officeActiveDays <= 0) return false;
      if (activityFilter === 'clean' && (row.exceptionCount > 0 || row.lateCount > 0)) {
        return false;
      }
      if (!q) return true;
      const hay = [
        row.user.username,
        row.user.name,
        row.user.role,
        row.user.status,
        active ? 'active' : 'deactivated inactive',
        row.user.tester_type === 'codo' ? 'codo tester' : '',
        row.exceptionCount ? 'exception' : '',
        row.lateCount ? 'late' : '',
        row.officeActiveDays ? 'office' : '',
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    return [...filtered].sort((a, b) => compareAttendancePeople(a.user, b.user));
  }, [users, exceptionsByUser, query, roleFilter, accountFilter, activityFilter]);

  const activePeopleCount = useMemo(
    () => users.filter((user) => isAccountActive(user)).length,
    [users]
  );
  const deactivatedPeopleCount = useMemo(
    () => users.filter((user) => !isAccountActive(user)).length,
    [users]
  );

  const hasActiveFilters =
    query.trim() !== '' || roleFilter !== 'all' || activityFilter !== 'all';

  const clearFilters = () => {
    setQuery('');
    setRoleFilter('all');
    setActivityFilter('all');
  };

  const filterTriggerClass =
    'w-full min-w-0 h-11 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-300 focus:ring-2 focus:ring-sky-500/40 focus:ring-offset-0 data-[state=open]:ring-2 data-[state=open]:ring-sky-500/40';

  const filterFieldClass = 'flex items-center gap-2 min-w-0 w-full';

  const grantUser = users.find((u) => String(u.id) === grantUserId);

  function openUser(userId: string) {
    navigate(`/${role}/attendance-exceptions/${userId}`);
  }

  async function handleSave() {
    if (!grantUserId) {
      toast({
        title: 'Select a user',
        description: 'Choose who this exception applies to.',
        variant: 'destructive',
      });
      return;
    }
    const dates = [...new Set(exceptionDates)].filter(Boolean).sort();
    if (dates.length === 0) return;
    if (!allowWfh && !forgiveLate) {
      toast({
        title: 'Select at least one option',
        description: 'Allow WFH and/or forgive late for the selected dates.',
        variant: 'destructive',
      });
      return;
    }

    setSaving(true);
    try {
      const result = await saveAttendanceException({
        user_id: grantUserId,
        dates,
        allow_wfh: allowWfh,
        forgive_late: forgiveLate,
        admin_note: adminNote.trim() || undefined,
        action: forgiveLate ? 'forgive_late' : 'save',
      });
      toast({
        title: dates.length === 1 ? 'Exception saved' : 'Exceptions saved',
        description: `${grantUser?.username || 'User'}: ${
          result.saved_count ?? dates.length
        } day(s) updated.`,
      });
      setAdminNote('');
      setExceptionDates([todayYMD()]);
      navigate(`/${role}/attendance-exceptions/${grantUserId}`);
    } catch (e) {
      toast({
        title: 'Save failed',
        description: e instanceof Error ? e.message : 'Could not save exception.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmWfhReview() {
    if (!wfhReview || wfhReviewing) return;
    setWfhReviewing(true);
    try {
      const dayLabel = formatDay(wfhReview.request.request_date);
      const who = wfhReview.request.username || 'User';

      if (wfhReview.action === 'delete') {
        const result = await deleteWfhRequest({
          user_id: wfhReview.request.user_id,
          date: wfhReview.request.request_date,
        });
        toast({
          title: 'WFH request deleted',
          description: result.message || `${who} · ${dayLabel}`,
        });
      } else {
        const result = await reviewWfhRequest({
          user_id: wfhReview.request.user_id,
          date: wfhReview.request.request_date,
          action: wfhReview.action,
        });
        toast({
          title: wfhReview.action === 'approve' ? 'WFH approved' : 'WFH rejected',
          description: result.message || `${who} · ${dayLabel}`,
        });
      }

      setWfhReview(null);
      notifyAdminNavCountsChanged();
      await loadOverview();
    } catch (e) {
      toast({
        title: wfhReview.action === 'delete' ? 'Delete failed' : 'Review failed',
        description:
          e instanceof Error
            ? e.message
            : wfhReview.action === 'delete'
              ? 'Could not delete WFH request.'
              : 'Could not update WFH request.',
        variant: 'destructive',
      });
    } finally {
      setWfhReviewing(false);
    }
  }

  if (!canManageAttendance) {
    return (
      <div className="min-w-0 w-full space-y-6 sm:space-y-8">
          <div className="relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-sky-50/50 via-blue-50/30 to-indigo-50/50 dark:from-sky-950/20 dark:via-blue-950/10 dark:to-indigo-950/20 rounded-2xl" />
            <div className="relative bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-2xl p-10 sm:p-12 text-center">
              <div className="mx-auto w-16 h-16 sm:w-20 sm:h-20 bg-gradient-to-br from-sky-500 to-blue-600 rounded-full flex items-center justify-center shadow-2xl mb-6">
                <CalendarClock className="h-8 w-8 sm:h-10 sm:w-10 text-white" />
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white mb-3">
                Access Denied
              </h3>
              <p className="text-sm sm:text-base text-gray-600 dark:text-gray-400 max-w-md mx-auto">
                Only admins can manage attendance exceptions.
              </p>
            </div>
          </div>
      </div>
    );
  }

  const pendingWfhCount = pendingWfh.length;
  const exceptionTotal = data?.exception_count ?? 0;
  const exceptionPeople =
    data?.exception_people ??
    users.filter((u) => (exceptionsByUser.get(String(u.id))?.exceptionCount ?? 0) > 0)
      .length;
  const lateTotal = data?.late_count ?? 0;
  const latePeople = data?.late_people ?? 0;
  const peopleAtLateLimit = data?.people_at_late_limit ?? 0;
  const lateLimit = data?.late_limit ?? 0;
  const officeTotal = data?.office_active_days_total ?? 0;
  const kpiSkeleton = loading || !periodDataAccurate;

  return (
    <div className="min-w-0 w-full space-y-6 sm:space-y-8 overflow-x-hidden">
        <div className="relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-sky-50/50 via-transparent to-blue-50/50 dark:from-sky-950/20 dark:via-transparent dark:to-blue-950/20" />
          <div className="relative bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-2xl p-4 sm:p-6 md:p-8">
            <div className="grid grid-cols-12 gap-4 sm:gap-6 min-w-0 w-full">
              <div className="col-span-12 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-5 min-w-0">
                <div className="space-y-3 min-w-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 bg-gradient-to-br from-sky-500 to-blue-600 rounded-xl shadow-lg shrink-0">
                      <CalendarClock className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h1 className="text-2xl sm:text-3xl lg:text-5xl font-bold bg-gradient-to-r from-gray-900 via-gray-800 to-gray-700 dark:from-white dark:via-gray-100 dark:to-gray-300 bg-clip-text text-transparent tracking-tight break-words">
                        Attendance exceptions
                      </h1>
                      <div className="h-1 w-16 sm:w-20 bg-gradient-to-r from-sky-500 to-blue-600 rounded-full mt-2" />
                    </div>
                  </div>
                  <p className="text-gray-600 dark:text-gray-400 text-sm sm:text-base lg:text-lg font-medium max-w-2xl">
                    Totals follow the period filter · open a person for day-level Office / WFH,
                    exceptions, and late check-ins.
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
                    isFetching={loading}
                  />
                </div>
              </div>

              <div className="col-span-12 grid grid-cols-12 gap-3 min-w-0">
                {/* Pending WFH — actionable (live queue, not period-scoped) */}
                <div className="col-span-12 sm:col-span-6 xl:col-span-3 rounded-2xl border border-amber-200/80 dark:border-amber-800/60 bg-gradient-to-br from-amber-50 to-orange-50/80 dark:from-amber-950/40 dark:to-orange-950/20 p-4 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800/80 dark:text-amber-200/80">
                      Pending WFH
                    </p>
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0">
                      <Home className="h-4 w-4" aria-hidden />
                    </span>
                  </div>
                  {loading && !data ? (
                    <Skeleton className="mt-3 h-8 w-16 rounded-lg" />
                  ) : (
                    <p className="mt-2 text-3xl font-bold tabular-nums text-amber-900 dark:text-amber-100 leading-none">
                      {pendingWfhCount}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-amber-800/75 dark:text-amber-200/70">
                    {pendingWfhCount === 0
                      ? 'No requests waiting'
                      : `${pendingWfhCount === 1 ? '1 request' : `${pendingWfhCount} requests`} need review`}
                  </p>
                </div>

                {/* Exceptions in selected period */}
                <div className="col-span-12 sm:col-span-6 xl:col-span-3 rounded-2xl border border-violet-200/80 dark:border-violet-800/60 bg-gradient-to-br from-violet-50 to-indigo-50/80 dark:from-violet-950/40 dark:to-indigo-950/20 p-4 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-violet-800/80 dark:text-violet-200/80">
                      Exceptions · {period.title}
                    </p>
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/15 text-violet-700 dark:text-violet-300 shrink-0">
                      <CalendarClock className="h-4 w-4" aria-hidden />
                    </span>
                  </div>
                  {kpiSkeleton ? (
                    <Skeleton className="mt-3 h-8 w-20 rounded-lg" />
                  ) : (
                    <p className="mt-2 text-3xl font-bold tabular-nums text-violet-900 dark:text-violet-100 leading-none">
                      {exceptionTotal.toLocaleString()}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-violet-800/75 dark:text-violet-200/70">
                    {exceptionPeople} {exceptionPeople === 1 ? 'person' : 'people'} ·{' '}
                    {period.rangeLabel}
                  </p>
                </div>

                {/* Late in selected period */}
                <div className="col-span-12 sm:col-span-6 xl:col-span-3 rounded-2xl border border-rose-200/80 dark:border-rose-800/60 bg-gradient-to-br from-rose-50 to-orange-50/80 dark:from-rose-950/40 dark:to-orange-950/20 p-4 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-rose-800/80 dark:text-rose-200/80">
                      Late · {period.title}
                    </p>
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-300 shrink-0">
                      <AlertTriangle className="h-4 w-4" aria-hidden />
                    </span>
                  </div>
                  {kpiSkeleton ? (
                    <Skeleton className="mt-3 h-8 w-20 rounded-lg" />
                  ) : (
                    <p className="mt-2 text-3xl font-bold tabular-nums text-rose-900 dark:text-rose-100 leading-none">
                      {lateTotal.toLocaleString()}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-rose-800/75 dark:text-rose-200/70">
                    {latePeople} {latePeople === 1 ? 'person' : 'people'}
                    {lateLimit > 0
                      ? ` · ${peopleAtLateLimit} at limit (${lateLimit})`
                      : ''}{' '}
                    · {period.rangeLabel}
                  </p>
                </div>

                {/* Office days in selected period */}
                <div className="col-span-12 sm:col-span-6 xl:col-span-3 rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 bg-gradient-to-br from-emerald-50 to-teal-50/80 dark:from-emerald-950/40 dark:to-teal-950/20 p-4 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800/80 dark:text-emerald-200/80">
                      Office days · {period.title}
                    </p>
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
                      <Users className="h-4 w-4" aria-hidden />
                    </span>
                  </div>
                  {kpiSkeleton ? (
                    <Skeleton className="mt-3 h-8 w-20 rounded-lg" />
                  ) : (
                    <p className="mt-2 text-3xl font-bold tabular-nums text-emerald-900 dark:text-emerald-100 leading-none">
                      {officeTotal.toLocaleString()}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-emerald-800/75 dark:text-emerald-200/70">
                    Team office check-ins · {period.rangeLabel}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {pendingWfh.length > 0 ? (
          <div className="relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-r from-amber-50/40 to-orange-50/40 dark:from-amber-950/20 dark:to-orange-950/20 rounded-2xl" />
            <div className="relative bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm border border-amber-200/70 dark:border-amber-800/50 rounded-2xl p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-sm sm:text-base font-semibold flex items-center gap-2 text-gray-900 dark:text-white">
                  <span className="p-1.5 bg-amber-500 rounded-lg">
                    <Home className="h-4 w-4 text-white" />
                  </span>
                  Pending WFH requests
                </p>
                <Badge
                  variant="outline"
                  className="rounded-xl tabular-nums border-amber-400/80 bg-amber-50/80 dark:bg-amber-950/40"
                >
                  {pendingWfh.length}
                </Badge>
              </div>
              <div className="flex flex-col gap-4">
                {pendingWfh.map((req) => (
                  <div
                    key={`${req.user_id}-${req.request_date}-${req.id ?? ''}`}
                    className="rounded-xl border border-border/60 bg-background/90 p-3 sm:p-4"
                  >
                    <div className="grid grid-cols-12 gap-4 items-start">
                      <div className="col-span-12 md:col-span-7 min-w-0 space-y-1">
                        <p className="font-semibold truncate">
                          {req.username || `User #${req.user_id}`}
                          {req.role ? (
                            <span className="ms-2 text-xs font-normal text-muted-foreground">
                              {req.role}
                            </span>
                          ) : null}
                        </p>
                        <p className="text-sm text-muted-foreground">{formatDay(req.request_date)}</p>
                        {req.user_note ? (
                          <p className="text-sm text-foreground/90 break-words">{req.user_note}</p>
                        ) : (
                          <p className="text-xs text-muted-foreground">No note</p>
                        )}
                      </div>
                      <div className="col-span-12 md:col-span-5 flex flex-wrap gap-2 md:justify-end">
                        <Button
                          type="button"
                          size="sm"
                          className="rounded-xl bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-700 hover:to-blue-800 text-white"
                          disabled={saving || wfhReviewing}
                          onClick={() => setWfhReview({ request: req, action: 'approve' })}
                        >
                          <Check className="h-3.5 w-3.5 mr-1.5" />
                          Approve
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="rounded-xl"
                          disabled={saving || wfhReviewing}
                          onClick={() => setWfhReview({ request: req, action: 'reject' })}
                        >
                          <X className="h-3.5 w-3.5 mr-1.5" />
                          Reject
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="rounded-xl text-destructive hover:text-destructive"
                          disabled={saving || wfhReviewing}
                          onClick={() => setWfhReview({ request: req, action: 'delete' })}
                        >
                          <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                          Delete
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="rounded-xl"
                          onClick={() => openUser(req.user_id)}
                        >
                          Open user
                          <ChevronRight className="h-3.5 w-3.5 ml-1" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        <div className="relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-gray-50/30 to-sky-50/30 dark:from-gray-800/30 dark:to-sky-900/30 rounded-2xl" />
          <div className="relative bg-white/70 dark:bg-gray-900/70 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-2xl p-4 sm:p-6 space-y-4 min-w-0 overflow-hidden">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-sky-500 rounded-lg">
                <CalendarClock className="h-4 w-4 text-white" />
              </div>
              <p className="text-base sm:text-lg font-semibold text-gray-900 dark:text-white">
                Grant exception
              </p>
            </div>
            <div className="grid grid-cols-12 gap-3 sm:gap-4">
              <div className="col-span-12 md:col-span-4 space-y-2 min-w-0">
                <Label>User</Label>
                <Select
                  value={grantUserId}
                  onValueChange={setGrantUserId}
                  disabled={saving || users.length === 0}
                >
                  <SelectTrigger className="h-11 rounded-xl min-w-0 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 shadow-sm">
                    <SelectValue placeholder="Select user" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl max-h-72">
                    {users.map((u) => {
                      const hoursLabel = formatHoursShort(u.today_hours_worked);
                      const stats = exceptionsByUser.get(String(u.id));
                      return (
                        <SelectItem key={u.id} value={String(u.id)} className="rounded-lg">
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="font-medium truncate">{u.username}</span>
                            <span className="text-xs text-muted-foreground shrink-0">{u.role}</span>
                            {hoursLabel ? (
                              <span className="text-xs tabular-nums text-sky-600 dark:text-sky-400 shrink-0">
                                {hoursLabel}
                              </span>
                            ) : null}
                            {(stats?.exceptionCount ?? 0) > 0 ? (
                              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 shrink-0">
                                {stats?.exceptionCount} exc
                              </span>
                            ) : null}
                          </span>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-12 md:col-span-4 space-y-2">
                <Label>Dates</Label>
                <DatePicker
                  mode="multiple"
                  values={exceptionDates}
                  onChange={setExceptionDates}
                  placeholder="Pick days or a full month"
                  className="h-11 rounded-xl border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm shadow-sm"
                />
                <p className="text-[11px] text-muted-foreground">
                  Multi-select days, or use{' '}
                  <span className="font-medium text-foreground/80">Select month</span> in the calendar
                  for a full-month exemption.
                </p>
                {exceptionDates.length > 1 ? (
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {exceptionDates.map((d) => (
                      <button
                        key={d}
                        type="button"
                        disabled={saving}
                        onClick={() => setExceptionDates((prev) => prev.filter((x) => x !== d))}
                        className="inline-flex items-center gap-1 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2 py-0.5 text-[11px] tabular-nums hover:border-destructive/50 hover:text-destructive transition-colors"
                        title="Remove date"
                      >
                        {formatDayShort(d)}
                        <X className="h-3 w-3 opacity-60" />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              <div className="col-span-12 md:col-span-4 space-y-2">
                <Label htmlFor="att-note">Admin note (optional)</Label>
                <Input
                  id="att-note"
                  value={adminNote}
                  maxLength={255}
                  onChange={(e) => setAdminNote(e.target.value.slice(0, 255))}
                  placeholder="e.g. Client visit / transport delay"
                  className="h-11 rounded-xl bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 shadow-sm"
                />
              </div>
              <div className="col-span-12 sm:col-span-6 flex items-center justify-between gap-3 rounded-xl border border-gray-200/70 dark:border-gray-700/70 bg-white/80 dark:bg-gray-800/60 px-3 sm:px-4 py-3 min-w-0 shadow-sm">
                <div className="flex items-start gap-2 min-w-0">
                  <Home className="h-4 w-4 mt-0.5 text-emerald-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium">Allow WFH</p>
                    <p className="text-[11px] sm:text-xs text-muted-foreground break-words">
                      Even during Office-only week
                    </p>
                  </div>
                </div>
                <Switch checked={allowWfh} onCheckedChange={setAllowWfh} disabled={saving} />
              </div>
              <div className="col-span-12 sm:col-span-6 flex items-center justify-between gap-3 rounded-xl border border-gray-200/70 dark:border-gray-700/70 bg-white/80 dark:bg-gray-800/60 px-3 sm:px-4 py-3 min-w-0 shadow-sm">
                <div className="flex items-start gap-2 min-w-0">
                  <MapPin className="h-4 w-4 mt-0.5 text-rose-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium">Forgive late check-in</p>
                    <p className="text-[11px] sm:text-xs text-muted-foreground break-words">
                      Clears late strike for those days
                    </p>
                  </div>
                </div>
                <Switch checked={forgiveLate} onCheckedChange={setForgiveLate} disabled={saving} />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => void handleSave()}
                disabled={saving || !grantUserId || exceptionDates.length === 0}
                className="rounded-xl h-11 px-6 bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-700 hover:to-blue-800 text-white font-semibold shadow-md hover:scale-[1.02] transition-transform"
              >
                {saving ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving…
                  </span>
                ) : exceptionDates.length > 1 ? (
                  `Save ${exceptionDates.length} exceptions`
                ) : (
                  'Save exception'
                )}
              </Button>
              {grantUserId ? (
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-xl h-11 border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/30 font-semibold"
                  disabled={saving}
                  onClick={() => openUser(grantUserId)}
                >
                  Open {grantUser?.username || 'user'} details
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              ) : null}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-12 gap-4 sm:gap-6">
            <Skeleton className="col-span-12 h-28 rounded-2xl" />
            <Skeleton className="col-span-12 h-64 sm:h-80 rounded-2xl" />
          </div>
        ) : (
          <Tabs
            value={accountFilter}
            onValueChange={(v) =>
              setAccountFilter(v === 'deactivated' ? 'deactivated' : 'active')
            }
            className="w-full space-y-6 sm:space-y-8 min-w-0"
          >
            <ListPageTabsShell underlayClassName="from-gray-50/50 to-sky-50/50 dark:from-gray-800/50 dark:to-sky-900/50">
              <ListPageTabTrigger value="active">
                <Users className="h-4 w-4 sm:h-5 sm:w-5 mr-1.5 sm:mr-2 shrink-0" />
                <span className="truncate">Active</span>
                <span className="ml-1 sm:ml-2 px-1.5 sm:px-2 py-0.5 sm:py-1 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 rounded-full text-[10px] sm:text-xs font-bold shrink-0">
                  {activePeopleCount}
                </span>
              </ListPageTabTrigger>
              <ListPageTabTrigger value="deactivated">
                <UserRound className="h-4 w-4 sm:h-5 sm:w-5 mr-1.5 sm:mr-2 shrink-0" />
                <span className="truncate">Deactivated</span>
                <span className="ml-1 sm:ml-2 px-1.5 sm:px-2 py-0.5 sm:py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-full text-[10px] sm:text-xs font-bold shrink-0">
                  {deactivatedPeopleCount}
                </span>
              </ListPageTabTrigger>
            </ListPageTabsShell>

          <div className={cn(LIST_TABS_CONTENT, 'min-w-0')}>
            {/* Search & Filter — same pattern as Bugs / Fixes / Updates */}
            <div className="relative w-full min-w-0">
              <div className="absolute inset-0 bg-gradient-to-r from-gray-50/30 to-sky-50/30 dark:from-gray-800/30 dark:to-sky-900/30 rounded-2xl pointer-events-none" />
              <div className="relative bg-white/70 dark:bg-gray-900/70 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-2xl p-4 sm:p-5 md:p-6">
                <div className="space-y-3 sm:space-y-4 min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 bg-sky-500 rounded-lg shrink-0">
                        <Search className="h-4 w-4 text-white" />
                      </div>
                      <h3 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-white truncate">
                        Search &amp; Filter
                      </h3>
                    </div>
                    {hasActiveFilters ? (
                      <p className="text-sm text-muted-foreground">
                        <span className="font-semibold text-sky-600 dark:text-sky-400">
                          {roster.length}
                        </span>{' '}
                        matching {roster.length === 1 ? 'person' : 'people'}
                      </p>
                    ) : null}
                  </div>

                  <div className="relative group w-full min-w-0">
                    <Search className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 group-focus-within:text-sky-500 transition-colors pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Search by name, role, or status…"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      className="w-full min-w-0 pl-10 sm:pl-12 pr-3 sm:pr-4 py-2.5 sm:py-3 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-sky-500/50 focus:border-sky-500 text-sm font-medium transition-all duration-300 shadow-sm hover:shadow-md"
                      autoComplete="off"
                      aria-label="Search people"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 min-w-0">
                    <div className={filterFieldClass}>
                      <div className="p-1.5 bg-violet-500 rounded-lg shrink-0">
                        <Shield className="h-4 w-4 text-white" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <Select value={roleFilter} onValueChange={setRoleFilter}>
                          <SelectTrigger className={filterTriggerClass}>
                            <SelectValue placeholder="Role" />
                          </SelectTrigger>
                          <SelectContent position="popper" className="z-[60]">
                            <SelectItem value="all">All staff roles</SelectItem>
                            {ATTENDANCE_PEOPLE_ROLE_FILTER_OPTIONS.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className={filterFieldClass}>
                      <div className="p-1.5 bg-orange-500 rounded-lg shrink-0">
                        <Filter className="h-4 w-4 text-white" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <Select value={activityFilter} onValueChange={setActivityFilter}>
                          <SelectTrigger className={filterTriggerClass}>
                            <SelectValue placeholder="Activity" />
                          </SelectTrigger>
                          <SelectContent position="popper" className="z-[60]">
                            <SelectItem value="all">All activity</SelectItem>
                            <SelectItem value="exceptions">Has exceptions</SelectItem>
                            <SelectItem value="late">Has late marks</SelectItem>
                            <SelectItem value="office">Has office days</SelectItem>
                            <SelectItem value="clean">No exceptions or late</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>

                  {hasActiveFilters ? (
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={clearFilters}
                        className="h-10 sm:h-11 w-full sm:w-auto px-4 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-300 font-medium"
                      >
                        Clear filters
                      </Button>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            {/* People roster cards */}
            <div className="relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-r from-gray-50/40 to-sky-50/40 dark:from-gray-800/40 dark:to-sky-900/40 rounded-2xl" />
              <div className="relative bg-white/70 dark:bg-gray-900/70 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-2xl p-4 sm:p-5 md:p-6 space-y-4 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="p-1.5 bg-sky-500 rounded-lg shrink-0">
                    <UserRound className="h-4 w-4 text-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-white">
                      People
                    </h3>
                    <p className="text-[11px] sm:text-xs text-muted-foreground">
                      Developers, CODO Testers &amp; Creators ·{' '}
                      {accountFilter === 'deactivated'
                        ? 'deactivated accounts'
                        : 'active accounts'}{' '}
                      · {period.title} ({period.rangeLabel})
                    </p>
                  </div>
                  <Badge variant="outline" className="rounded-xl tabular-nums ms-auto">
                    {roster.length}
                  </Badge>
                </div>

                {roster.length === 0 ? (
                  <div className="relative overflow-hidden">
                    <div className="absolute inset-0 bg-gradient-to-br from-sky-50/40 via-transparent to-blue-50/40 dark:from-sky-950/20 dark:to-blue-950/20 rounded-2xl" />
                    <div className="relative rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 px-4 py-10 sm:py-12 text-center">
                      <div className="mx-auto w-14 h-14 bg-gradient-to-br from-sky-500 to-blue-600 rounded-full flex items-center justify-center shadow-xl mb-4">
                        <UserRound className="h-7 w-7 text-white" />
                      </div>
                      <p className="text-sm sm:text-base text-gray-600 dark:text-gray-400">
                        {hasActiveFilters
                          ? 'No people match this search and filters.'
                          : accountFilter === 'deactivated'
                            ? 'No deactivated Developers, CODO Testers, or Creators.'
                            : 'No active Developers, CODO Testers, or Creators found.'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
                    {roster.map((row) => {
                      const uid = String(row.user.id);
                      const accountActive = isAccountActive(row.user);
                      const hoursLabel = formatHoursShort(row.user.today_hours_worked);
                      const roleLabel =
                        String(row.user.role || '').toLowerCase() === 'tester'
                          ? 'CODO Tester'
                          : String(row.user.role || '').toLowerCase() === 'developer'
                            ? 'Developer'
                            : String(row.user.role || '').toLowerCase() === 'creator'
                              ? 'Creator'
                              : row.user.role;
                      const statusBit = !accountActive
                        ? 'Deactivated'
                        : row.user.status === 'active'
                          ? 'Active'
                          : row.user.status === 'idle'
                            ? 'Idle'
                            : row.user.checked_in_today
                              ? 'Checked in'
                              : '';
                      return (
                        <button
                          key={uid}
                          type="button"
                          onClick={() => openUser(uid)}
                          className={cn(
                            'text-left rounded-2xl border px-3 py-3 sm:px-4 transition-all min-w-0 w-full shadow-sm',
                            'hover:border-sky-500/40 hover:bg-sky-500/5 hover:shadow-md hover:scale-[1.01]',
                            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40',
                            accountActive
                              ? 'border-gray-200/70 dark:border-gray-700/70 bg-white/80 dark:bg-gray-800/50'
                              : 'border-dashed border-gray-300/80 dark:border-gray-600/70 bg-muted/30 dark:bg-gray-900/40 opacity-90'
                          )}
                        >
                          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                            <div
                              className={cn(
                                'h-9 w-9 sm:h-10 sm:w-10 rounded-xl flex items-center justify-center shrink-0',
                                accountActive
                                  ? 'bg-gradient-to-br from-sky-500/15 to-blue-600/15'
                                  : 'bg-muted'
                              )}
                            >
                              <UserRound
                                className={cn(
                                  'h-4 w-4 sm:h-5 sm:w-5',
                                  accountActive
                                    ? 'text-sky-600 dark:text-sky-400'
                                    : 'text-muted-foreground'
                                )}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <p className="font-semibold text-sm sm:text-base truncate text-gray-900 dark:text-white">
                                  {row.user.username}
                                </p>
                                {!accountActive ? (
                                  <Badge
                                    variant="outline"
                                    className="rounded-xl h-5 px-1.5 text-[10px] shrink-0 border-rose-300/70 text-rose-700 dark:text-rose-300"
                                  >
                                    Deactivated
                                  </Badge>
                                ) : null}
                                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground ms-auto" />
                              </div>
                              <p className="text-[11px] sm:text-xs text-muted-foreground truncate mt-0.5">
                                {[
                                  roleLabel,
                                  accountActive && hoursLabel ? `${hoursLabel} today` : null,
                                  statusBit || null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                <Badge
                                  variant="outline"
                                  className="rounded-xl tabular-nums text-[10px] sm:text-xs h-5 sm:h-6 px-1.5 sm:px-2.5 gap-1"
                                >
                                  <MapPin className="h-3 w-3 shrink-0 opacity-70" />
                                  <span className="sm:hidden">{row.officeActiveDays} off</span>
                                  <span className="hidden sm:inline">
                                    {row.officeActiveDays} office day
                                    {row.officeActiveDays === 1 ? '' : 's'}
                                  </span>
                                </Badge>
                                <Badge
                                  variant={row.exceptionCount > 0 ? 'secondary' : 'outline'}
                                  className="rounded-xl tabular-nums text-[10px] sm:text-xs h-5 sm:h-6 px-1.5 sm:px-2.5"
                                >
                                  <span className="sm:hidden">{row.exceptionCount} exc</span>
                                  <span className="hidden sm:inline">
                                    {row.exceptionCount} exception
                                    {row.exceptionCount === 1 ? '' : 's'}
                                  </span>
                                </Badge>
                                <Badge
                                  variant={row.lateCount > 0 ? 'destructive' : 'outline'}
                                  className={cn(
                                    'rounded-xl tabular-nums text-[10px] sm:text-xs h-5 sm:h-6 px-1.5 sm:px-2.5',
                                    row.lateCount > 0 ? '' : 'text-muted-foreground'
                                  )}
                                >
                                  {row.lateCount} late
                                </Badge>
                                {(() => {
                                  const activityDates = [row.latestLateDate, row.latestExceptionDate]
                                    .filter((d): d is string => Boolean(d))
                                    .sort();
                                  const activityDate =
                                    activityDates.length > 0
                                      ? activityDates[activityDates.length - 1]
                                      : null;
                                  if (!activityDate) return null;
                                  const isFuture =
                                    activityDate > todayYMD() &&
                                    activityDate === row.latestExceptionDate;
                                  return (
                                    <span className="text-[10px] sm:text-[11px] text-muted-foreground tabular-nums">
                                      <span className="sm:hidden">
                                        {formatDayShort(activityDate)}
                                      </span>
                                      <span className="hidden sm:inline">
                                        {isFuture ? 'Through' : 'Latest'}{' '}
                                        {formatDay(activityDate)}
                                      </span>
                                    </span>
                                  );
                                })()}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
          </Tabs>
        )}

        <AlertDialog
          open={!!wfhReview}
          onOpenChange={(open) => {
            if (!open && !wfhReviewing) setWfhReview(null);
          }}
        >
          <AlertDialogContent className="max-w-[400px] rounded-2xl">
            <AlertDialogHeader>
              <AlertDialogTitle>
                {wfhReview?.action === 'approve'
                  ? 'Approve WFH request?'
                  : wfhReview?.action === 'delete'
                    ? 'Delete WFH request?'
                    : 'Reject WFH request?'}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {wfhReview
                  ? `${wfhReview.request.username || 'User'} · ${formatDay(
                      wfhReview.request.request_date
                    )}${
                      wfhReview.action === 'approve'
                        ? '. This grants Allow WFH for that day so they can check in as WFH.'
                        : wfhReview.action === 'delete'
                          ? String(wfhReview.request.status || '').toLowerCase() === 'approved'
                            ? '. This permanently removes the request and revokes Allow WFH for that day.'
                            : '. This permanently removes the request from history.'
                          : '. They will stay on Office-only until you grant an exception.'
                    }`
                  : ''}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="rounded-xl" disabled={wfhReviewing}>
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                className={cn(
                  'rounded-xl',
                  (wfhReview?.action === 'reject' || wfhReview?.action === 'delete') &&
                    'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                )}
                disabled={wfhReviewing || !wfhReview}
                onClick={(e) => {
                  e.preventDefault();
                  void handleConfirmWfhReview();
                }}
              >
                {wfhReviewing ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {wfhReview?.action === 'delete' ? 'Deleting…' : 'Saving…'}
                  </>
                ) : wfhReview?.action === 'approve' ? (
                  'Approve'
                ) : wfhReview?.action === 'delete' ? (
                  'Delete'
                ) : (
                  'Reject'
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
    </div>
  );
}
