import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  Copy,
  FolderKanban,
  IndianRupee,
  Landmark,
  Loader2,
  Lock,
  Pencil,
  Search,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Unlock,
  UserCheck,
  UserCog,
  UserRound,
  UserX,
  Users,
  Wallet,
  LogOut,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/DatePicker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import { extractApiErrorMessage } from '@/lib/apiError';
import { isSuperAdminUser } from '@/lib/roleBadge';
import {
  ADMIN_HOURS_REMINDER_BODY,
  ADMIN_HOURS_REMINDER_TITLE,
  ADMIN_HOURS_SHORT_LABEL,
} from '@/lib/adminHoursReminder';
import {
  allocationTotal,
  formatHoursShort,
  HOURS_TALLY_TOLERANCE,
  parseTimeAllocationFromRow,
  type TimeAllocation,
} from '@/lib/checkoutTimeAllocation';
import { cn } from '@/lib/utils';
import { notifyAdminNavCountsChanged } from '@/services/adminNavCountsService';
import {
  onboardingService,
  type UserOnboardingDetails,
} from '@/services/onboardingService';
import { PayVerifyPendingBanner } from '@/components/attendance/PayVerifyPendingBanner';
import {
  ListPageTabTrigger,
  ListPageTabsShell,
} from '@/components/layout/list-page/ListPageTabsShell';
import {
  addMonthAdjustment,
  adminLockMonth,
  adminVerifyWeek,
  adjustmentTypeLabel,
  canShiftYearMonth,
  clampYearMonth,
  defaultPayVerifyYearMonth,
  deleteHourlyRate,
  deleteMonthAdjustment,
  employeeVerifyMonth,
  employeeVerifyWeek,
  fetchPayVerifyMonth,
  fetchPayVerifyUserProjects,
  fetchRateHistory,
  formatHours,
  formatInr,
  formatYearMonthLabel,
  employeeMonthVerifyLabel,
  adminMonthVerifyLabel,
  employeeWeekVerifyLabel,
  adminWeekVerifyLabel,
  canVerifyMonthPeriod,
  canVerifyWeekPeriod,
  isPayVerifyAccountActive,
  payVerifyPeriodHint,
  payVerifyPeriodState,
  weeksReadyForEmployeeMonthVerify,
  seedPayVerifyRates,
  seedSeptemberAdjustments,
  setHourlyRate,
  shiftYearMonth,
  type PayVerifyAdjustment,
  type PayVerifyAdjustmentType,
  type PayVerifyIncentiveProject,
  type PayVerifyMonthResponse,
  type PayVerifyRateHistoryItem,
  type PayVerifyRoleFilter,
  type PayVerifyRosterEntry,
  type PayVerifyWeek,
} from '@/services/payVerifyService';

type PayStatusFilter = 'all' | 'pending' | 'completed' | 'paid';
type AccountActivityFilter = 'all' | 'active' | 'inactive';

type NoteAction =
  | { kind: 'emp-week'; entry: PayVerifyRosterEntry; week: PayVerifyWeek; status: 'verified' | 'correction_needed' }
  | { kind: 'admin-week'; entry: PayVerifyRosterEntry; week: PayVerifyWeek; status: 'approved' | 'correction_requested' }
  | { kind: 'emp-month'; entry: PayVerifyRosterEntry; status: 'verified' | 'correction_needed' }
  | { kind: 'admin-month'; entry: PayVerifyRosterEntry; action: 'lock' | 'unlock' | 'correction_requested' }
  | { kind: 'rate'; entry: PayVerifyRosterEntry }
  | { kind: 'adjustment'; entry: PayVerifyRosterEntry };

function entryPayStatus(entry: PayVerifyRosterEntry): Exclude<PayStatusFilter, 'all'> {
  const m = entry.month;
  if (m.admin_status === 'approved') return 'paid';
  if (m.employee_status === 'verified') return 'completed';
  return 'pending';
}

function shortWeek(weekStart: string, weekEnd: string): string {
  const s = new Date(`${weekStart}T12:00:00`);
  const e = new Date(`${weekEnd}T12:00:00`);
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `${fmt(s)} – ${fmt(e)}`;
}

function monthTitle(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
}

function formatRateDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

type Tone = 'ok' | 'warn' | 'info' | 'muted' | 'danger';

function statusTone(label: string): Tone {
  const l = label.toLowerCase();
  if (
    l === 'paid' ||
    l === 'done' ||
    l === 'verified' ||
    l === 'approved' ||
    l.includes('locked')
  ) {
    return 'ok';
  }
  if (l === 'correction' || l.includes('correction')) return 'warn';
  if (
    l === 'completed' ||
    l === 'ready to pay' ||
    l === 'reviewed' ||
    l === 'awaiting' ||
    l.includes('awaiting')
  ) {
    return 'info';
  }
  if (l === 'pending') return 'muted';
  return 'muted';
}

const TONE_CLASS: Record<Tone, string> = {
  ok: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
  warn: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
  info: 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300',
  muted: 'border-gray-200 bg-gray-50 text-gray-600 dark:border-gray-700 dark:bg-gray-800/60 dark:text-gray-300',
  danger: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300',
};

function StatusPill({ label, className }: { label: string; className?: string }) {
  const tone = statusTone(label);
  const lower = label.toLowerCase();
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-semibold tracking-wide',
        TONE_CLASS[tone],
        className
      )}
    >
      {tone === 'ok' ? (
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden />
      ) : tone === 'muted' && lower === 'pending' ? (
        <CircleDashed className="h-3 w-3 shrink-0" aria-hidden />
      ) : null}
      {label}
    </span>
  );
}

function VerifyRoleBadges({
  userLabel,
  adminLabel,
  align = 'end',
}: {
  userLabel: string;
  adminLabel: string;
  align?: 'start' | 'end';
}) {
  return (
    <div
      className={cn(
        'flex flex-wrap gap-1.5',
        align === 'end' ? 'justify-end' : 'justify-start'
      )}
    >
      <div className="inline-flex items-center gap-1.5 rounded-xl border border-border/70 bg-background/80 px-2 py-1">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          User
        </span>
        <StatusPill label={userLabel} className="border-0 bg-transparent px-1.5 py-0" />
      </div>
      <div className="inline-flex items-center gap-1.5 rounded-xl border border-border/70 bg-background/80 px-2 py-1">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Admin
        </span>
        <StatusPill label={adminLabel} className="border-0 bg-transparent px-1.5 py-0" />
      </div>
    </div>
  );
}

function weekDotTone(week: PayVerifyWeek): string {
  if (week.admin_status === 'approved') return 'bg-emerald-500';
  if (week.admin_status === 'correction_requested' || week.employee_status === 'correction_needed') {
    return 'bg-amber-500';
  }
  if (week.employee_status === 'verified') return 'bg-sky-500';
  return 'bg-gray-400 dark:bg-gray-500';
}

type AttendanceDayProject = {
  id?: string;
  name?: string;
  hours?: number | string;
};

type AttendanceDayRow = {
  date?: string;
  hours?: number | string;
  overtime_hours?: number | string;
  day_status?: string;
  check_in?: string | null;
  check_out?: string | null;
  work_mode?: string | null;
  leave_type_code?: string | null;
  leave_type_name?: string | null;
  /** Projects worked / planned that day (from daily work submission). */
  projects?: AttendanceDayProject[];
  /** Checkout Lunch / Breaks / Other split when saved. */
  time_allocation?: Partial<TimeAllocation> | null;
  /** Admin one-time hours after missed checkout (no project split). */
  is_admin_hours?: boolean;
};

/** Casual, sick, personal, and official leave are paid. Unpaid leave credits none. */
function leaveIsPaid(day: AttendanceDayRow): boolean {
  const code = String(day.leave_type_code || '').toLowerCase();
  if (code === 'paid' || code === 'sick' || code === 'personal' || code === 'corporate') return true;
  if (code === 'unpaid') return false;
  return Number(day.hours || 0) > 0;
}

function asAttendanceDays(raw: PayVerifyWeek['attendance_days']): AttendanceDayRow[] {
  if (!Array.isArray(raw)) return [];
  return raw as AttendanceDayRow[];
}

type MonthProjectHourRow = { id: string; name: string; hours: number };

type MonthProjectHoursSummary = {
  projects: MonthProjectHourRow[];
  projectCount: number;
  projectHours: number;
  slotHours: number;
  allocated: number;
  lunch: number;
  breaks: number;
  glimpse: number;
  other: number;
  hasSplit: boolean;
};

/** Why: Month card needs total projects + hours split from week Day times (checkout data). */
type MonthCheckoutSourceSummary = {
  /** Hours from the person's own checkout (not admin-added). */
  checkoutHours: number;
  checkoutDays: number;
  /** Open missed checkouts: checked in, no hours yet, not admin-filled. */
  forgotDays: number;
  /** Hours / days recorded by admin after a missed checkout. */
  adminHours: number;
  adminDays: number;
};

/**
 * Why: Your month must show how hours were earned — own checkout vs open
 * forgots vs admin-added — not only a single total.
 */
function summarizeMonthCheckoutSources(
  weeks: PayVerifyWeek[]
): MonthCheckoutSourceSummary {
  let checkoutHours = 0;
  let checkoutDays = 0;
  let forgotDays = 0;
  let adminHours = 0;
  let adminDays = 0;
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  for (const week of weeks) {
    for (const d of asAttendanceDays(week.attendance_days)) {
      const status = String(d.day_status || '').toLowerCase();
      if (status === 'leave' || status === 'off' || status === 'holiday') continue;
      const hours = Number(d.hours || 0);
      const isAdmin = Boolean(d.is_admin_hours);
      const date = String(d.date || '').slice(0, 10);
      const hasCheckIn = Boolean(d.check_in);
      const hasCheckOut = Boolean(d.check_out);

      if (isAdmin) {
        if (hours > 0 || status === 'worked') {
          adminDays += 1;
          adminHours += Math.max(0, hours);
        }
        continue;
      }

      if (hours > 0 || hasCheckOut) {
        checkoutDays += 1;
        checkoutHours += Math.max(0, hours);
        continue;
      }

      // Open forgot: checked in, no checkout / hours, and not today (still in progress).
      if (hasCheckIn && !hasCheckOut && hours <= 0 && date && date < todayIso) {
        forgotDays += 1;
      }
    }
  }

  return {
    checkoutHours: Math.round(checkoutHours * 10) / 10,
    checkoutDays,
    forgotDays,
    adminHours: Math.round(adminHours * 10) / 10,
    adminDays,
  };
}

function summarizeMonthProjectHours(weeks: PayVerifyWeek[]): MonthProjectHoursSummary {
  const map = new Map<string, MonthProjectHourRow>();
  let lunch = 0;
  let breaks = 0;
  let glimpse = 0;
  let other = 0;
  let hasStoredAllocation = false;

  for (const week of weeks) {
    for (const day of asAttendanceDays(week.attendance_days)) {
      if (day.time_allocation != null) {
        hasStoredAllocation = true;
        const alloc = parseTimeAllocationFromRow(day.time_allocation, String(day.date || ''));
        lunch += Number(alloc.lunch_hours) || 0;
        breaks += Number(alloc.break_hours) || 0;
        glimpse += Number(alloc.growth_glimpse_hours) || 0;
        other += Number(alloc.other_hours) || 0;
      }
      for (const p of day.projects || []) {
        const id = String(p.id || p.name || '').trim();
        if (!id) continue;
        const name = String(p.name || id).trim() || id;
        const hours = Number(p.hours || 0);
        const prev = map.get(id);
        if (prev) {
          prev.hours = Math.round((prev.hours + hours) * 10) / 10;
          if (name && name !== id) prev.name = name;
        } else {
          map.set(id, { id, name, hours: Math.round(hours * 10) / 10 });
        }
      }
    }
  }

  const projects = [...map.values()].sort(
    (a, b) => b.hours - a.hours || a.name.localeCompare(b.name)
  );
  const projectHours = Math.round(projects.reduce((sum, p) => sum + p.hours, 0) * 10) / 10;
  const slotHours = Math.round((lunch + breaks + glimpse + other) * 10) / 10;
  const allocated = Math.round((projectHours + slotHours) * 10) / 10;
  const hasSplit =
    hasStoredAllocation || projects.some((p) => p.hours > 0) || projects.length > 0;

  return {
    projects,
    projectCount: projects.length,
    projectHours,
    slotHours,
    allocated,
    lunch: Math.round(lunch * 10) / 10,
    breaks: Math.round(breaks * 10) / 10,
    glimpse: Math.round(glimpse * 10) / 10,
    other: Math.round(other * 10) / 10,
    hasSplit,
  };
}

function MonthProjectsHoursBlock({
  summary,
  monthHours,
}: {
  summary: MonthProjectHoursSummary;
  monthHours: number;
}) {
  if (!summary.hasSplit && summary.projectCount === 0) return null;
  const target = Math.max(0, Number(monthHours) || 0);
  const remaining = Math.round((target - summary.allocated) * 10) / 10;
  const matched =
    summary.allocated > 0 &&
    target > 0 &&
    Math.abs(target - summary.allocated) <= HOURS_TALLY_TOLERANCE;
  const fillPct =
    target > 0
      ? Math.max(0, Math.min(100, Math.round((summary.allocated / target) * 100)))
      : 0;
  const slotRows = (
    [
      { key: 'lunch', label: 'Lunch', hours: summary.lunch },
      { key: 'breaks', label: 'Breaks', hours: summary.breaks },
      { key: 'glimpse', label: 'Growth Glimpse', hours: summary.glimpse },
      { key: 'other', label: 'Other', hours: summary.other },
    ] as const
  ).filter((s) => s.hours > 0);

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-sky-200/70 bg-sky-50/40 dark:border-sky-900/50 dark:bg-sky-950/20">
      <div className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-700 dark:text-sky-300">
            <FolderKanban className="h-4 w-4" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">
              {summary.projectCount} project{summary.projectCount === 1 ? '' : 's'}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {formatHoursShort(summary.projectHours)}h on projects
              {summary.slotHours > 0
                ? ` · ${formatHoursShort(summary.slotHours)}h Lunch/Breaks/Other`
                : ''}
            </p>
          </div>
        </div>
        {summary.allocated > 0 && target > 0 ? (
          <span
            className={cn(
              'w-fit max-w-full shrink-0 rounded-xl px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white',
              matched ? 'bg-emerald-600' : 'bg-amber-500'
            )}
          >
            {formatHoursShort(summary.allocated)}/{formatHoursShort(target)}h
            {!matched
              ? remaining > 0
                ? ` · ${formatHoursShort(remaining)} left`
                : ` · ${formatHoursShort(Math.abs(remaining))} over`
              : ''}
          </span>
        ) : null}
      </div>
      {summary.allocated > 0 && target > 0 ? (
        <div className="px-3 pb-2">
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                'h-full rounded-full',
                matched ? 'bg-emerald-500' : remaining > 0 ? 'bg-amber-500' : 'bg-rose-500'
              )}
              style={{ width: `${fillPct}%` }}
            />
          </div>
        </div>
      ) : null}
      {(summary.projects.length > 0 || slotRows.length > 0) && (
        <div className="flex flex-col gap-px border-t border-sky-200/60 dark:border-sky-900/40">
          {summary.projects.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between gap-3 bg-card/80 px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-sky-500" aria-hidden />
                <span className="min-w-0 truncate text-xs font-medium text-foreground" title={p.name}>
                  {p.name}
                </span>
              </div>
              <span className="shrink-0 text-xs font-semibold tabular-nums text-foreground">
                {p.hours > 0 ? `${formatHoursShort(p.hours)}h` : '—'}
              </span>
            </div>
          ))}
          {slotRows.map((s) => (
            <div
              key={s.key}
              className="flex items-center justify-between gap-3 bg-card/80 px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400" aria-hidden />
                <span className="min-w-0 truncate text-xs text-muted-foreground">{s.label}</span>
              </div>
              <span className="shrink-0 text-xs font-semibold tabular-nums text-foreground">
                {formatHoursShort(s.hours)}h
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function shortDayLabel(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });
}

/** Why: Same hours block in verify popup and week detail cards so confirm matches what you attest. */
function VerifyTimeSummary({
  hours,
  leaveDays,
  leaveHours,
  otHours,
  days,
  title,
  paid,
}: {
  hours: number | string | undefined;
  leaveDays: number | string | undefined;
  leaveHours?: number | string;
  otHours: number | string | undefined;
  days?: AttendanceDayRow[];
  title?: string;
  paid?: boolean;
}) {
  const dayRows = (days || []).filter((d) => {
    const status = String(d.day_status || '');
    return status === 'worked' || status === 'leave' || Number(d.hours) > 0;
  });
  const leaveRows = dayRows.filter((d) => String(d.day_status || '') === 'leave');
  const leaveHoursShown =
    leaveHours != null && leaveHours !== ''
      ? Number(leaveHours)
      : leaveRows.reduce((sum, d) => sum + Number(d.hours || 0), 0);

  return (
    <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/50 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/25">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        {title ? (
          <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800/80 dark:text-emerald-200/80">
            {title}
          </p>
        ) : (
          <span />
        )}
        {paid != null ? (
          <span
            className={cn(
              'rounded-xl px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
              paid
                ? 'bg-emerald-600 text-white'
                : 'bg-gray-200 text-gray-700 dark:bg-gray-800 dark:text-gray-200'
            )}
          >
            {paid ? 'Paid' : 'Unpaid'}
          </span>
        ) : null}
      </div>
      <div className="grid grid-cols-12 gap-2">
        {[
          { label: 'Hours', value: formatHours(hours), detail: null as string | null },
          {
            label: 'Leave',
            value: `${leaveDays ?? 0}d`,
            detail: leaveHoursShown > 0 ? formatHours(leaveHoursShown) : null,
          },
          { label: 'OT', value: formatHours(otHours), detail: null as string | null },
        ].map((cell) => (
          <div
            key={cell.label}
            className="col-span-4 rounded-xl border border-emerald-100/80 bg-white/80 px-2.5 py-2 dark:border-emerald-900/40 dark:bg-gray-900/60"
          >
            <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              {cell.label}
            </p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">{cell.value}</p>
            {cell.detail ? (
              <p className="mt-0.5 text-[10px] tabular-nums text-muted-foreground">{cell.detail}</p>
            ) : null}
          </div>
        ))}
      </div>
      {leaveRows.length > 0 ? (
        <div className="mt-2 flex flex-col gap-1">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Each leave
          </p>
          {leaveRows.map((d) => {
            const date = String(d.date || '');
            const paidLeave = leaveIsPaid(d);
            const typeName = String(d.leave_type_name || '').trim();
            return (
              <div
                key={`leave-${date}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/70 bg-amber-50/70 px-2.5 py-1.5 text-[11px] dark:border-amber-900/50 dark:bg-amber-950/30"
              >
                <span className="min-w-0 font-medium text-foreground">
                  {date ? shortDayLabel(date) : '—'}
                  <span className={cn('ml-1.5', paidLeave ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300')}>
                    {paidLeave ? 'Paid' : 'Unpaid'}
                  </span>
                  {typeName ? <span className="ml-1.5 text-muted-foreground">{typeName}</span> : null}
                </span>
                <span className="tabular-nums font-semibold text-foreground">
                  {formatHours(d.hours)}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
      {dayRows.length > 0 ? (
        <div className="mt-3 flex flex-col gap-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Day times
          </p>
          <div className="flex flex-col gap-2">
            {dayRows.map((d) => {
              const date = String(d.date || '');
              const status = String(d.day_status || 'off');
              const inAt = d.check_in ? String(d.check_in).slice(0, 5) : null;
              const outAt = d.check_out ? String(d.check_out).slice(0, 5) : null;
              const projects = Array.isArray(d.projects)
                ? d.projects.filter((p) => String(p?.name || p?.id || '').trim())
                : [];
              const dayTotal =
                status === 'leave'
                  ? Number(d.hours || 0)
                  : Number(d.hours || 0) + Number(d.overtime_hours || 0);
              const hasStoredAllocation = d.time_allocation != null;
              const allocation = hasStoredAllocation
                ? parseTimeAllocationFromRow(d.time_allocation, date)
                : null;
              const projectHours = projects.map((p) => Number(p.hours || 0));
              const allocated = allocation
                ? allocationTotal(allocation, projectHours)
                : Math.round(projectHours.reduce((sum, h) => sum + h, 0) * 10) / 10;
              const hasHourSplit =
                hasStoredAllocation || projects.some((p) => Number(p.hours || 0) > 0);
              const remaining = Math.round((dayTotal - allocated) * 10) / 10;
              const matched =
                hasHourSplit &&
                dayTotal > 0 &&
                Math.abs(dayTotal - allocated) <= HOURS_TALLY_TOLERANCE;
              const fillPct =
                dayTotal > 0
                  ? Math.max(0, Math.min(100, Math.round((allocated / dayTotal) * 100)))
                  : 0;
              const slotRows = allocation
                ? (
                    [
                      { key: 'lunch', label: 'Lunch', hours: allocation.lunch_hours, kind: 'slot' as const },
                      { key: 'breaks', label: 'Breaks', hours: allocation.break_hours, kind: 'slot' as const },
                      {
                        key: 'glimpse',
                        label: 'Growth Glimpse',
                        hours: allocation.growth_glimpse_hours,
                        kind: 'slot' as const,
                      },
                      { key: 'other', label: 'Other', hours: allocation.other_hours, kind: 'slot' as const },
                    ] as const
                  ).filter((s) => Number(s.hours) > 0)
                : [];
              const isAdminHours = Boolean(d.is_admin_hours);
              const projectRows = projects.map((p, idx) => ({
                key: `${p.id || p.name || 'p'}-${idx}`,
                label: String(p.name || p.id || 'Project').trim(),
                hours: Number(p.hours || 0),
                kind: 'project' as const,
              }));
              const splitRows = [...projectRows, ...slotRows];
              const showSplit =
                status !== 'leave' &&
                !isAdminHours &&
                (hasHourSplit || splitRows.length > 0);

              return (
                <div
                  key={date || `${status}-${d.hours}`}
                  className={cn(
                    'overflow-hidden rounded-2xl border bg-card shadow-sm',
                    isAdminHours
                      ? 'border-indigo-300/80 dark:border-indigo-800/70'
                      : 'border-border/70'
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        {date ? shortDayLabel(date) : '—'}
                        {status === 'leave' ? (
                          <span
                            className={cn(
                              'ms-2 text-xs font-medium',
                              leaveIsPaid(d)
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-rose-700 dark:text-rose-300'
                            )}
                          >
                            {leaveIsPaid(d) ? 'Paid leave' : 'Unpaid leave'}
                          </span>
                        ) : null}
                        {isAdminHours ? (
                          <span className="ms-2 inline-flex rounded-xl border border-indigo-200 bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200">
                            Addon hours
                          </span>
                        ) : null}
                      </p>
                      {status !== 'leave' && (inAt || outAt) ? (
                        <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
                          {inAt && outAt ? `${inAt} – ${outAt}` : inAt ? `In ${inAt}` : null}
                          {Number(d.overtime_hours) > 0
                            ? ` · ${formatHours(d.overtime_hours)} OT`
                            : ''}
                        </p>
                      ) : isAdminHours ? (
                        <p className="mt-0.5 text-[11px] text-indigo-800/90 dark:text-indigo-200/90">
                          {ADMIN_HOURS_SHORT_LABEL}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                      {hasHourSplit && status !== 'leave' && !isAdminHours ? (
                        <span
                          className={cn(
                            'rounded-xl px-2 py-1 text-[11px] font-semibold tabular-nums',
                            matched
                              ? 'bg-emerald-600 text-white'
                              : 'bg-amber-500 text-white'
                          )}
                          title={
                            matched
                              ? 'Hours fully allocated'
                              : remaining > 0
                                ? `${formatHoursShort(remaining)}h still to allocate`
                                : `${formatHoursShort(Math.abs(remaining))}h over allocated`
                          }
                        >
                          {formatHoursShort(allocated)}/{formatHoursShort(dayTotal)}h
                          {!matched
                            ? remaining > 0
                              ? ` · ${formatHoursShort(remaining)} left`
                              : ` · ${formatHoursShort(Math.abs(remaining))} over`
                            : ''}
                        </span>
                      ) : null}
                      <span className="rounded-xl bg-foreground px-2.5 py-1 text-[11px] font-semibold tabular-nums text-background">
                        {status === 'leave' ? formatHours(d.hours) : formatHours(dayTotal)}
                      </span>
                    </div>
                  </div>

                  {hasHourSplit && status !== 'leave' && !isAdminHours && dayTotal > 0 ? (
                    <div className="px-3 pb-2">
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className={cn(
                            'h-full rounded-full transition-[width]',
                            matched ? 'bg-emerald-500' : remaining > 0 ? 'bg-amber-500' : 'bg-rose-500'
                          )}
                          style={{ width: `${Math.min(100, fillPct)}%` }}
                        />
                      </div>
                    </div>
                  ) : null}

                  {isAdminHours && status !== 'leave' ? (
                    <div className="border-t border-indigo-200/70 bg-indigo-50/80 px-3 py-2.5 dark:border-indigo-900/50 dark:bg-indigo-950/35">
                      <p className="text-xs font-semibold text-indigo-950 dark:text-indigo-100">
                        {ADMIN_HOURS_REMINDER_TITLE}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-indigo-900/90 dark:text-indigo-200/90">
                        {ADMIN_HOURS_REMINDER_BODY}
                      </p>
                    </div>
                  ) : null}

                  {showSplit ? (
                    <div className="flex flex-col gap-px border-t border-border/60 bg-muted/30">
                      {splitRows.length > 0 ? (
                        splitRows.map((row) => (
                          <div
                            key={`${date}-${row.key}`}
                            className="flex items-center justify-between gap-3 bg-card/90 px-3 py-2"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className={cn(
                                  'h-1.5 w-1.5 shrink-0 rounded-full',
                                  row.kind === 'project' ? 'bg-sky-500' : 'bg-violet-400'
                                )}
                                aria-hidden
                              />
                              <span
                                className={cn(
                                  'min-w-0 truncate text-xs',
                                  row.kind === 'project'
                                    ? 'font-medium text-foreground'
                                    : 'text-muted-foreground'
                                )}
                                title={row.label}
                              >
                                {row.label}
                              </span>
                            </div>
                            <span
                              className={cn(
                                'shrink-0 text-xs tabular-nums',
                                row.hours > 0
                                  ? 'font-semibold text-foreground'
                                  : 'text-muted-foreground'
                              )}
                            >
                              {row.hours > 0 ? `${formatHoursShort(row.hours)}h` : '—'}
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="px-3 py-2 text-xs text-muted-foreground">
                          No project split saved for this day
                        </p>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

type BankDetailsView = Pick<
  UserOnboardingDetails,
  | 'account_holder_name'
  | 'bank_name'
  | 'account_number'
  | 'ifsc_code'
  | 'branch_name'
  | 'account_type'
  | 'upi_id'
  | 'upi_linked_phone'
>;

function pickBankDetails(details: UserOnboardingDetails | null | undefined): BankDetailsView | null {
  if (!details) return null;
  const hasAny = [
    details.account_holder_name,
    details.bank_name,
    details.account_number,
    details.ifsc_code,
    details.branch_name,
    details.account_type,
    details.upi_id,
    details.upi_linked_phone,
  ].some((v) => String(v || '').trim());
  if (!hasAny) return null;
  return {
    account_holder_name: details.account_holder_name ?? null,
    bank_name: details.bank_name ?? null,
    account_number: details.account_number ?? null,
    ifsc_code: details.ifsc_code ?? null,
    branch_name: details.branch_name ?? null,
    account_type: details.account_type ?? null,
    upi_id: details.upi_id ?? null,
    upi_linked_phone: details.upi_linked_phone ?? null,
  };
}

function BankDetailRow({
  label,
  value,
  mono,
  copyable,
}: {
  label: string;
  value?: string | null;
  mono?: boolean;
  copyable?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const text = String(value || '').trim();
  if (!text) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast({ title: 'Could not copy', variant: 'destructive' });
    }
  };

  return (
    <div className="col-span-12 rounded-xl border border-border/70 bg-muted/30 px-3 py-2.5 sm:col-span-6">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <p
            className={cn(
              'mt-0.5 break-all text-sm font-medium text-foreground',
              mono && 'font-mono tabular-nums tracking-wide'
            )}
          >
            {text}
          </p>
        </div>
        {copyable ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 w-8 shrink-0 rounded-xl p-0"
            title={`Copy ${label}`}
            onClick={() => void copy()}
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function RosterCardSkeleton() {
  return (
    <div className="rounded-2xl border border-gray-200/60 bg-white/80 p-5 dark:border-gray-700/60 dark:bg-gray-900/80 sm:p-6">
      <div className="mb-4 flex items-center gap-3">
        <Skeleton className="h-12 w-12 rounded-2xl" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-40 rounded-xl" />
          <Skeleton className="h-3 w-28 rounded-xl" />
        </div>
        <Skeleton className="h-7 w-24 rounded-xl" />
      </div>
      <div className="grid grid-cols-12 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="col-span-4 h-16 rounded-xl md:col-span-2" />
        ))}
      </div>
      <Skeleton className="mt-4 h-24 w-full rounded-xl" />
    </div>
  );
}

export default function PayVerify() {
  const navigate = useNavigate();
  const { currentUser: user } = useAuth();
  // Why: Team payroll UI is Super Admin only — regular Admins share JWT role `admin`.
  const isAdmin = isSuperAdminUser(user);
  const isRegularAdmin =
    (user?.role || '').toLowerCase() === 'admin' && !isAdmin;
  // Why: Developer / creator / CODO tester see mostly one self card — keep it full 12-col,
  // not a half-width tile with empty space. Super Admin roster stays 2-up on xl.
  const viewerRole = String(user?.role || '').toLowerCase();
  const fullWidthRosterCards =
    !isAdmin &&
    (viewerRole === 'developer' ||
      viewerRole === 'creator' ||
      viewerRole === 'tester' ||
      viewerRole === 'codo_tester');
  const rosterCardColClass = fullWidthRosterCards
    ? 'col-span-12'
    : 'col-span-12 xl:col-span-6';
  const [searchParams, setSearchParams] = useSearchParams();

  const month = searchParams.get('month') || defaultPayVerifyYearMonth();
  const role = (searchParams.get('role') as PayVerifyRoleFilter) || (isAdmin ? 'all' : 'mine');
  const statusParam = (searchParams.get('status') || 'pending').toLowerCase();
  const statusFilter: PayStatusFilter =
    statusParam === 'pending' || statusParam === 'completed' || statusParam === 'paid'
      ? statusParam
      : statusParam === 'all'
        ? 'all'
        : 'pending';
  const accountParam = (searchParams.get('account') || 'all').toLowerCase();
  const accountFilter: AccountActivityFilter =
    accountParam === 'active' || accountParam === 'inactive' ? accountParam : 'all';

  const [data, setData] = useState<PayVerifyMonthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [noteAction, setNoteAction] = useState<NoteAction | null>(null);
  const [note, setNote] = useState('');
  const [rateValue, setRateValue] = useState('');
  const [rateEffectiveFrom, setRateEffectiveFrom] = useState('');
  const [rateHistory, setRateHistory] = useState<PayVerifyRateHistoryItem[]>([]);
  const [rateHistoryLoading, setRateHistoryLoading] = useState(false);
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [adjType, setAdjType] = useState<PayVerifyAdjustmentType>('advance');
  const [adjProjectId, setAdjProjectId] = useState('');
  const [adjProjects, setAdjProjects] = useState<PayVerifyIncentiveProject[]>([]);
  const [adjProjectsLoading, setAdjProjectsLoading] = useState(false);
  const [adjProjectsError, setAdjProjectsError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [adjustmentToDelete, setAdjustmentToDelete] = useState<PayVerifyAdjustment | null>(null);
  const [rateToDelete, setRateToDelete] = useState<PayVerifyRateHistoryItem | null>(null);
  const [editingRateId, setEditingRateId] = useState<string | null>(null);
  const [bankEntry, setBankEntry] = useState<PayVerifyRosterEntry | null>(null);
  const [bankDetails, setBankDetails] = useState<BankDetailsView | null>(null);
  const [bankLoading, setBankLoading] = useState(false);
  const [bankError, setBankError] = useState<string | null>(null);

  const setMonth = (ym: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('month', ym);
    setSearchParams(next, { replace: true });
  };

  const monthBounds = data?.month_bounds ?? null;
  const canGoPrev = monthBounds ? canShiftYearMonth(month, -1, monthBounds) : true;
  const canGoNext = monthBounds ? canShiftYearMonth(month, 1, monthBounds) : true;

  const setRole = (r: PayVerifyRoleFilter) => {
    const next = new URLSearchParams(searchParams);
    next.set('role', r);
    setSearchParams(next, { replace: true });
  };

  const setStatusFilter = (s: PayStatusFilter) => {
    const next = new URLSearchParams(searchParams);
    if (s === 'all') next.delete('status');
    else next.set('status', s);
    // Why: Active/Inactive chips only apply inside Paid — reset when leaving Paid.
    if (s !== 'paid') next.delete('account');
    setSearchParams(next, { replace: true });
  };

  const setAccountFilter = (a: AccountActivityFilter) => {
    const next = new URLSearchParams(searchParams);
    if (a === 'all') next.delete('account');
    else next.set('account', a);
    next.set('status', 'paid');
    setSearchParams(next, { replace: true });
  };

  // Why: First visit should land on salary month (previous completed) + Pending tab.
  // Workforce ports have no All / Account chips — scrub those URL params if present.
  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    let dirty = false;
    if (!searchParams.get('month')) {
      next.set('month', defaultPayVerifyYearMonth());
      dirty = true;
    }
    if (!searchParams.get('status')) {
      next.set('status', 'pending');
      dirty = true;
    }
    if (!isAdmin) {
      const status = (searchParams.get('status') || '').toLowerCase();
      if (status === 'all' || status === '') {
        next.set('status', 'pending');
        dirty = true;
      }
      if (searchParams.get('account')) {
        next.delete('account');
        dirty = true;
      }
    }
    if (dirty) setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount for URL defaults
  }, []);

  const load = useCallback(async () => {
    if (isRegularAdmin) {
      setLoading(false);
      setData(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchPayVerifyMonth(month, role);
      setData(res);
    } catch (e) {
      setError(extractApiErrorMessage(e) || 'Failed to load pay verify');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [month, role, isRegularAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    // Why: Workforce ports (developer / creator / tester) open week details by default;
    // Super Admin keeps cards collapsed until they choose Details.
    if (!fullWidthRosterCards) {
      setExpandedId(null);
      return;
    }
    const selfId = user?.id != null ? String(user.id) : '';
    const roster = data?.roster ?? [];
    if (roster.length === 0) {
      setExpandedId(selfId || null);
      return;
    }
    const selfEntry = selfId
      ? roster.find((entry) => String(entry.user.id) === selfId)
      : undefined;
    setExpandedId(selfEntry?.user.id ?? roster[0]?.user.id ?? null);
  }, [month, role, fullWidthRosterCards, data?.roster, user?.id]);

  // Why: if URL month is outside joining→today, snap to the clamped API month.
  useEffect(() => {
    if (!data?.month_bounds) return;
    const clamped = clampYearMonth(month, data.month_bounds);
    if (clamped !== month || (data.month && data.month !== month)) {
      const target = data.month || clamped;
      if (target !== month) setMonth(target);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-sync when API bounds/month arrive
  }, [data?.month, data?.month_bounds?.min, data?.month_bounds?.max]);

  const filteredRoster = useMemo(() => {
    if (!data?.roster) return [];
    const q = search.trim().toLowerCase();
    return data.roster.filter((e) => {
      if (statusFilter !== 'all' && entryPayStatus(e) !== statusFilter) return false;
      if (statusFilter === 'paid' && accountFilter !== 'all') {
        const active = isPayVerifyAccountActive(e);
        if (accountFilter === 'active' && !active) return false;
        if (accountFilter === 'inactive' && active) return false;
      }
      if (!q) return true;
      const hay = `${e.user.name} ${e.user.username}`.toLowerCase();
      return hay.includes(q);
    });
  }, [data, search, statusFilter, accountFilter]);

  const statusCounts = useMemo(() => {
    const roster = data?.roster ?? [];
    const counts = { all: roster.length, pending: 0, completed: 0, paid: 0 };
    for (const e of roster) {
      counts[entryPayStatus(e)] += 1;
    }
    return counts;
  }, [data]);

  const paidAccountCounts = useMemo(() => {
    const roster = data?.roster ?? [];
    let active = 0;
    let inactive = 0;
    for (const e of roster) {
      if (entryPayStatus(e) !== 'paid') continue;
      if (isPayVerifyAccountActive(e)) active += 1;
      else inactive += 1;
    }
    return { active, inactive, all: active + inactive };
  }, [data]);

  const pipeline = useMemo(() => {
    const roster = data?.roster ?? [];
    let pendingEmp = 0;
    let awaitingAdmin = 0;
    let locked = 0;
    let corrections = 0;
    for (const e of roster) {
      const m = e.month;
      if (m.admin_status === 'approved') locked += 1;
      else if (
        m.employee_status === 'correction_needed' ||
        m.admin_status === 'correction_requested' ||
        e.weeks.some(
          (w) =>
            w.employee_status === 'correction_needed' || w.admin_status === 'correction_requested'
        )
      ) {
        corrections += 1;
      } else if (m.employee_status === 'verified') awaitingAdmin += 1;
      else pendingEmp += 1;
    }
    return { pendingEmp, awaitingAdmin, locked, corrections, people: roster.length };
  }, [data]);

  // Why: Workforce ports should only surface the signed-in person’s month — not team roster cards.
  const selfEntry = useMemo(() => {
    const roster = data?.roster ?? [];
    if (roster.length === 0) return null;
    const selfId = user?.id != null ? String(user.id) : '';
    if (selfId) {
      const match = roster.find((entry) => String(entry.user.id) === selfId);
      if (match) return match;
    }
    return fullWidthRosterCards ? roster[0] : null;
  }, [data?.roster, user?.id, fullWidthRosterCards]);

  const selfMonthSummary = useMemo(() => {
    if (!selfEntry) return null;
    const m = selfEntry.month;
    const rate = Number(
      selfEntry.rate_info?.current_rate ?? m.hourly_rate_used ?? m.hourly_rate ?? 0
    );
    const payStatus = entryPayStatus(selfEntry);
    const statusLabel =
      payStatus === 'paid'
        ? 'Paid'
        : payStatus === 'completed'
          ? 'Completed'
          : 'Pending';
    const weeksUserDone = selfEntry.weeks.filter((w) => w.employee_status === 'verified').length;
    const weeksAdminDone = selfEntry.weeks.filter((w) => w.admin_status === 'approved').length;

    // Why: Break adjustments into Holding (advance) vs Deduction for clear salary math.
    let holdingAmt = 0;
    let deductionAmt = 0;
    for (const adj of m.adjustments ?? []) {
      const amt = Math.abs(Number(adj.amount) || 0);
      if (amt <= 0) continue;
      const type = String(adj.type || '').toLowerCase();
      if (type === 'advance') holdingAmt += amt;
      else if (type === 'deduction') deductionAmt += amt;
    }
    const netAmt = Number(m.net_estimate) || 0;
    const pendingAmt = payStatus === 'paid' ? 0 : Math.max(0, netAmt);
    const paidAmt = payStatus === 'paid' ? Math.max(0, netAmt) : 0;
    const projectSummary = summarizeMonthProjectHours(selfEntry.weeks);
    const checkoutSources = summarizeMonthCheckoutSources(selfEntry.weeks);

    return {
      statusLabel,
      payStatus,
      hours: formatHours(m.total_hours),
      hoursRaw: Number(m.total_hours) || 0,
      days: String(m.worked_days ?? 0),
      leave: `${m.leave_days ?? 0}d`,
      ot: formatHours(m.ot_hours),
      rate: rate > 0 ? `₹${rate}/h` : '—',
      gross: formatInr(m.gross_estimate),
      adjustments: formatInr(m.adjustments_total),
      net: formatInr(m.net_estimate),
      holding: formatInr(holdingAmt),
      deduction: formatInr(deductionAmt),
      pending: formatInr(pendingAmt),
      paid: formatInr(paidAmt),
      projects: String(projectSummary.projectCount),
      projectHours: formatHours(projectSummary.projectHours),
      projectSummary,
      checkoutSources,
      weeksUserDone,
      weeksAdminDone,
      weeksTotal: selfEntry.weeks.length,
    };
  }, [selfEntry]);

  const closeNote = () => {
    setNoteAction(null);
    setNote('');
    setRateValue('');
    setRateEffectiveFrom('');
    setRateHistory([]);
    setRateHistoryLoading(false);
    setEditingRateId(null);
    setRateToDelete(null);
    setAdjAmount('');
    setAdjReason('');
    setAdjType('advance');
    setAdjProjectId('');
    setAdjProjects([]);
    setAdjProjectsLoading(false);
    setAdjProjectsError(null);
  };

  const openAdjustment = async (entry: PayVerifyRosterEntry) => {
    setAdjAmount('');
    setAdjReason('');
    setAdjType('advance');
    setAdjProjectId('');
    setAdjProjects([]);
    setAdjProjectsError(null);
    setNoteAction({ kind: 'adjustment', entry });
    setAdjProjectsLoading(true);
    try {
      const projects = await fetchPayVerifyUserProjects(entry.user.id);
      setAdjProjects(projects);
    } catch (e) {
      setAdjProjects([]);
      setAdjProjectsError(extractApiErrorMessage(e) || 'Could not load projects');
    } finally {
      setAdjProjectsLoading(false);
    }
  };

  const loadRateIntoForm = (row: PayVerifyRateHistoryItem) => {
    setEditingRateId(row.id);
    setRateValue(String(row.hourly_rate));
    setRateEffectiveFrom(row.effective_from);
    setNote(row.note || '');
  };

  const resetRateFormForNew = (entry: PayVerifyRosterEntry) => {
    const current = Number(
      entry.rate_info?.current_rate ?? entry.month.hourly_rate_used ?? entry.month.hourly_rate ?? 0
    );
    setEditingRateId(null);
    setRateValue(current > 0 ? String(current) : '');
    setNote('');
    setRateEffectiveFrom(data?.period_start || `${month}-01`);
  };

  const openSalaryHike = async (entry: PayVerifyRosterEntry) => {
    resetRateFormForNew(entry);
    setNoteAction({ kind: 'rate', entry });
    setRateHistoryLoading(true);
    try {
      const res = await fetchRateHistory(entry.user.id, data?.period_end);
      setRateHistory(res.history ?? []);
    } catch (e) {
      toast({
        title: extractApiErrorMessage(e) || 'Could not load hike history',
        variant: 'destructive',
      });
      setRateHistory([]);
    } finally {
      setRateHistoryLoading(false);
    }
  };

  const closeBankDetails = () => {
    setBankEntry(null);
    setBankDetails(null);
    setBankError(null);
    setBankLoading(false);
  };

  const openBankDetails = async (entry: PayVerifyRosterEntry) => {
    setBankEntry(entry);
    setBankDetails(null);
    setBankError(null);
    setBankLoading(true);
    try {
      const res = await onboardingService.get(entry.user.id);
      setBankDetails(pickBankDetails(res?.details ?? null));
    } catch (e) {
      setBankError(extractApiErrorMessage(e) || 'Could not load bank details');
      setBankDetails(null);
    } finally {
      setBankLoading(false);
    }
  };

  const submitNoteAction = async () => {
    if (!noteAction) return;
    setBusy(true);
    try {
      if (noteAction.kind === 'emp-week') {
        if (noteAction.status === 'correction_needed' && !note.trim()) {
          toast({ title: 'Note required', variant: 'destructive' });
          return;
        }
        await employeeVerifyWeek({
          user_id: noteAction.entry.user.id,
          week_start: noteAction.week.week_start,
          status: noteAction.status,
          note: note.trim() || undefined,
        });
        toast({
          title: noteAction.status === 'verified' ? 'Week verified' : 'Correction flagged',
        });
      } else if (noteAction.kind === 'admin-week') {
        if (noteAction.status === 'correction_requested' && !note.trim()) {
          toast({ title: 'Note required', variant: 'destructive' });
          return;
        }
        await adminVerifyWeek({
          user_id: noteAction.entry.user.id,
          week_start: noteAction.week.week_start,
          status: noteAction.status,
          note: note.trim() || undefined,
        });
        toast({
          title: noteAction.status === 'approved' ? 'Week approved' : 'Correction requested',
        });
      } else if (noteAction.kind === 'emp-month') {
        if (noteAction.status === 'correction_needed' && !note.trim()) {
          toast({ title: 'Note required', variant: 'destructive' });
          return;
        }
        await employeeVerifyMonth({
          user_id: noteAction.entry.user.id,
          month,
          status: noteAction.status,
          note: note.trim() || undefined,
        });
        toast({
          title:
            noteAction.status === 'verified'
              ? isAdmin
                ? 'Month verified (weeks auto-completed)'
                : 'Month verified'
              : 'Month correction flagged',
        });
      } else if (noteAction.kind === 'admin-month') {
        if (noteAction.action === 'correction_requested' && !note.trim()) {
          toast({ title: 'Note required', variant: 'destructive' });
          return;
        }
        await adminLockMonth({
          user_id: noteAction.entry.user.id,
          month,
          action: noteAction.action,
          note: note.trim() || undefined,
        });
        toast({
          title:
            noteAction.action === 'lock'
              ? 'Marked as paid'
              : noteAction.action === 'unlock'
                ? 'Marked unpaid'
                : 'Correction requested',
        });
      } else if (noteAction.kind === 'rate') {
        const rate = Number(rateValue);
        if (!Number.isFinite(rate) || rate < 0) {
          toast({ title: 'Enter a valid hourly rate', variant: 'destructive' });
          return;
        }
        if (!rateEffectiveFrom || !/^\d{4}-\d{2}-\d{2}$/.test(rateEffectiveFrom)) {
          toast({ title: 'Pick an effective date', variant: 'destructive' });
          return;
        }
        const wasEdit = Boolean(editingRateId);
        const saved = await setHourlyRate({
          user_id: noteAction.entry.user.id,
          hourly_rate: rate,
          effective_from: rateEffectiveFrom,
          note: note.trim() || undefined,
        });
        if (saved.history) {
          setRateHistory(saved.history);
        } else {
          const res = await fetchRateHistory(noteAction.entry.user.id, data?.period_end);
          setRateHistory(res.history ?? []);
        }
        const updatedEntry: PayVerifyRosterEntry = {
          ...noteAction.entry,
          rate_info: {
            ...(noteAction.entry.rate_info || {}),
            current_rate: saved.hourly_rate,
            effective_from: saved.effective_from,
            previous_rate: saved.previous_rate ?? noteAction.entry.rate_info?.previous_rate,
            note: note.trim() || null,
          },
          month: {
            ...noteAction.entry.month,
            hourly_rate_used: saved.hourly_rate,
            hourly_rate: saved.hourly_rate,
          },
        };
        setNoteAction({ kind: 'rate', entry: updatedEntry });
        resetRateFormForNew(updatedEntry);
        const hike =
          saved.hike_pct != null
            ? ` (${saved.hike_pct > 0 ? '+' : ''}${saved.hike_pct}%)`
            : '';
        toast({
          title: wasEdit
            ? `Hike updated · ₹${saved.hourly_rate}/h from ${formatRateDate(saved.effective_from)}${hike}`
            : `Hike saved · ₹${saved.hourly_rate}/h from ${formatRateDate(saved.effective_from)}${hike}`,
        });
        notifyAdminNavCountsChanged();
        await load();
        return;
      } else if (noteAction.kind === 'adjustment') {
        const amount = Number(adjAmount);
        const isIncentive = adjType === 'project_incentive';
        if (!Number.isFinite(amount) || amount === 0) {
          toast({ title: 'Enter a valid amount', variant: 'destructive' });
          return;
        }
        if (isIncentive && !adjProjectId) {
          toast({ title: 'Select a project for this incentive', variant: 'destructive' });
          return;
        }
        if (!isIncentive && !adjReason.trim()) {
          toast({ title: 'Amount and reason required', variant: 'destructive' });
          return;
        }
        const projectName =
          adjProjects.find((p) => p.id === adjProjectId)?.name?.trim() || '';
        await addMonthAdjustment({
          user_id: noteAction.entry.user.id,
          month,
          type: adjType,
          amount: Math.abs(amount),
          reason: adjReason.trim(),
          project_id: isIncentive ? adjProjectId : undefined,
        });
        toast({
          title: isIncentive
            ? `Project incentive added${projectName ? ` · ${projectName}` : ''}`
            : 'Adjustment added',
        });
      }
      notifyAdminNavCountsChanged();
      closeNote();
      await load();
    } catch (e) {
      toast({
        title: 'Action failed',
        description: extractApiErrorMessage(e),
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  const runSeedRates = async () => {
    setBusy(true);
    try {
      const res = await seedPayVerifyRates();
      toast({ title: `Seeded ${res.inserted} hourly rates` });
      await load();
    } catch (e) {
      toast({ title: 'Seed failed', description: extractApiErrorMessage(e), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const runSeedSeptAdj = async () => {
    setBusy(true);
    try {
      const res = await seedSeptemberAdjustments();
      toast({ title: `Seeded ${res.added} September adjustments` });
      await load();
    } catch (e) {
      toast({ title: 'Seed failed', description: extractApiErrorMessage(e), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const isSelf = (entry: PayVerifyRosterEntry) => entry.user.id === user?.id;

  const roleTabs: { value: PayVerifyRoleFilter; label: string; icon: typeof Users }[] = isAdmin
    ? [
        { value: 'all', label: 'All roles', icon: Users },
        { value: 'developer', label: 'Developers', icon: Users },
        { value: 'creator', label: 'Creators', icon: Users },
        { value: 'codo_tester', label: 'CODO testers', icon: ShieldCheck },
      ]
    : [];

  // Why: Workforce ports only need Pending / Completed / Paid — no All roster tab
  // and no Active/Inactive account chips (those are Super Admin team filters).
  const statusTabs: {
    value: PayStatusFilter;
    label: string;
    icon: typeof CircleDashed;
    count: number;
  }[] = [
    ...(isAdmin
      ? [
          {
            value: 'all' as const,
            label: 'All',
            icon: Users,
            count: statusCounts.all,
          },
        ]
      : []),
    { value: 'pending', label: 'Pending', icon: CircleDashed, count: statusCounts.pending },
    { value: 'completed', label: 'Completed', icon: CheckCircle2, count: statusCounts.completed },
    { value: 'paid', label: 'Paid', icon: Lock, count: statusCounts.paid },
  ];
  const showPaidAccountChips = isAdmin && statusFilter === 'paid';
  const paymentStatusColumns = (statusTabs.length === 3 ? 3 : 4) as 3 | 4;

  // Why: Regular Admins must not land on team payroll; Super Admin + workforce only.
  if (isRegularAdmin) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  return (
    <div className="min-w-0 w-full space-y-6 overflow-x-hidden sm:space-y-8">
      <PayVerifyPendingBanner />

      {/* Hero */}
      <div className="relative overflow-hidden rounded-2xl">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-emerald-50/50 via-transparent to-teal-50/50 dark:from-emerald-950/20 dark:via-transparent dark:to-teal-950/20" />
        <div className="relative rounded-2xl border border-gray-200/50 bg-white/80 p-4 backdrop-blur-sm dark:border-gray-700/50 dark:bg-gray-900/80 sm:p-8">
          <div className="grid grid-cols-12 gap-4 lg:gap-6 lg:items-center">
            <div className="col-span-12 min-w-0 space-y-3 lg:col-span-7">
              <div className="flex items-start gap-2.5 sm:gap-3">
                <div className="shrink-0 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 p-2 shadow-lg sm:p-2.5">
                  <Wallet className="h-5 w-5 text-white sm:h-6 sm:w-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-700/80 dark:text-emerald-300/80 sm:text-[11px]">
                    CODO · Attendance
                  </p>
                  <h1 className="mt-1 break-words text-2xl font-bold tracking-tight text-transparent bg-gradient-to-r from-gray-900 via-gray-800 to-gray-700 bg-clip-text dark:from-white dark:via-gray-100 dark:to-gray-300 sm:text-4xl">
                    Pay Verify
                  </h1>
                  <div className="mt-2 h-1 w-16 rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 sm:w-20" />
                  <p className="mt-2 max-w-2xl break-words text-xs font-medium leading-relaxed text-muted-foreground sm:mt-3 sm:text-base">
                    {isAdmin ? (
                      <>
                        Confirm weekly hours
                        {data?.period_label ? (
                          <>
                            <span className="text-border"> · </span>
                            <span className="whitespace-normal">{data.period_label}</span>
                          </>
                        ) : null}
                        .
                      </>
                    ) : (
                      <>
                        Your hours for this month
                        {data?.period_label ? (
                          <>
                            <span className="text-border"> · </span>
                            <span className="whitespace-normal">{data.period_label}</span>
                          </>
                        ) : null}
                        .
                      </>
                    )}
                  </p>
                </div>
              </div>
            </div>

            <div className="col-span-12 min-w-0 lg:col-span-5 lg:flex lg:justify-end">
              <div className="flex w-full min-w-0 items-center justify-between gap-1 rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 px-1.5 py-2 shadow-sm dark:border-emerald-800 dark:from-emerald-950/30 dark:to-teal-950/30 sm:w-auto sm:justify-center sm:gap-2 sm:px-3 sm:py-2.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 shrink-0 rounded-xl sm:h-8 sm:w-8"
                  disabled={!canGoPrev || loading}
                  onClick={() => {
                    if (!canGoPrev) return;
                    setMonth(shiftYearMonth(month, -1));
                  }}
                  aria-label="Previous month"
                  title={
                    canGoPrev
                      ? 'Previous month'
                      : monthBounds
                        ? `Earliest: ${formatYearMonthLabel(monthBounds.min)} (joining)`
                        : 'Previous month'
                  }
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <div className="min-w-0 flex-1 px-1 text-center sm:min-w-[8.5rem] sm:flex-none sm:px-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700/80 dark:text-emerald-300/80">
                    Period
                  </p>
                  <p className="truncate text-sm font-bold tabular-nums text-emerald-800 dark:text-emerald-200">
                    {monthTitle(month)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 shrink-0 rounded-xl sm:h-8 sm:w-8"
                  disabled={!canGoNext || loading}
                  onClick={() => {
                    if (!canGoNext) return;
                    setMonth(shiftYearMonth(month, 1));
                  }}
                  aria-label="Next month"
                  title={
                    canGoNext
                      ? 'Next month'
                      : monthBounds
                        ? `Latest: ${formatYearMonthLabel(monthBounds.max)} (current month)`
                        : 'Next month'
                  }
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Team pipeline + totals — Super Admin only */}
      {isAdmin ? (
        <>
          <div className="rounded-2xl border border-gray-200/50 bg-white/70 p-4 dark:border-gray-700/50 dark:bg-gray-900/70 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-foreground">Payment status</p>
              <p className="text-xs text-muted-foreground">Pending → Completed → Paid</p>
            </div>
            <div className="grid grid-cols-12 gap-3">
              {[
                { label: 'People', value: pipeline.people, icon: Users, tone: 'from-slate-500 to-slate-600' },
                { label: 'Pending', value: pipeline.pendingEmp, icon: CircleDashed, tone: 'from-gray-500 to-gray-600' },
                { label: 'Completed', value: pipeline.awaitingAdmin, icon: CheckCircle2, tone: 'from-sky-500 to-blue-600' },
                { label: 'Corrections', value: pipeline.corrections, icon: AlertTriangle, tone: 'from-amber-500 to-orange-600' },
                { label: 'Paid', value: pipeline.locked, icon: Lock, tone: 'from-emerald-500 to-teal-600' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="col-span-6 rounded-xl border border-gray-200/70 bg-gray-50/80 p-3 dark:border-gray-700/70 dark:bg-gray-800/40 sm:col-span-4 lg:col-span-2 lg:last:col-span-4"
                >
                  <div className="flex items-center gap-2">
                    <div className={cn('rounded-lg bg-gradient-to-br p-1.5 text-white shadow-sm', item.tone)}>
                      <item.icon className="h-3.5 w-3.5" />
                    </div>
                    <p className="text-[11px] font-medium text-muted-foreground">{item.label}</p>
                  </div>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">{item.value}</p>
                </div>
              ))}
              <div className="col-span-6 rounded-xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50 to-teal-50 p-3 dark:border-emerald-800/70 dark:from-emerald-950/30 dark:to-teal-950/30 sm:col-span-4 lg:col-span-2">
                <div className="flex items-center gap-2">
                  <div className="rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 p-1.5 text-white shadow-sm">
                    <IndianRupee className="h-3.5 w-3.5" />
                  </div>
                  <p className="text-[11px] font-medium text-emerald-800/80 dark:text-emerald-200/80">
                    Net estimate
                  </p>
                </div>
                <p className="mt-2 text-xl font-bold tabular-nums text-emerald-800 dark:text-emerald-200">
                  {data ? formatInr(data.totals.net) : '—'}
                </p>
              </div>
            </div>
          </div>

          {data ? (
            <div className="grid grid-cols-12 gap-3 sm:gap-4">
              {[
                {
                  label: 'Total hours',
                  value: formatHours(data.totals.hours),
                  icon: Calendar,
                  hint: 'Leave-credited period hours',
                },
                {
                  label: 'Gross',
                  value: formatInr(data.totals.gross),
                  icon: Banknote,
                  hint: 'Hours × rate',
                },
                {
                  label: 'Adjustments',
                  value: formatInr(data.totals.adjustments),
                  icon: Pencil,
                  hint: 'Advances / deductions / credits',
                },
                {
                  label: 'Net pay estimate',
                  value: formatInr(data.totals.net),
                  icon: IndianRupee,
                  hint: 'Gross + adjustments',
                },
              ].map((card) => (
                <div
                  key={card.label}
                  className="col-span-6 rounded-2xl border border-gray-200/60 bg-white/80 p-4 dark:border-gray-700/60 dark:bg-gray-900/80 md:col-span-3"
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <card.icon className="h-3.5 w-3.5" />
                    {card.label}
                  </div>
                  <p className="mt-2 text-xl font-bold tabular-nums text-foreground sm:text-2xl">
                    {card.value}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">{card.hint}</p>
                </div>
              ))}
            </div>
          ) : null}
        </>
      ) : selfMonthSummary ? (
        <div className="rounded-2xl border border-gray-200/50 bg-white/70 p-4 dark:border-gray-700/50 dark:bg-gray-900/70 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">Your month</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                User {selfMonthSummary.weeksUserDone}/{selfMonthSummary.weeksTotal} verified
                <span className="mx-1.5 text-border">·</span>
                Admin {selfMonthSummary.weeksAdminDone}/{selfMonthSummary.weeksTotal} approved
              </p>
            </div>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-semibold',
                selfMonthSummary.payStatus === 'paid'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : selfMonthSummary.payStatus === 'completed'
                    ? 'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200'
                    : 'border-border bg-muted/60 text-muted-foreground'
              )}
            >
              {selfMonthSummary.payStatus === 'paid' ? (
                <Lock className="h-3.5 w-3.5" />
              ) : selfMonthSummary.payStatus === 'completed' ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <CircleDashed className="h-3.5 w-3.5" />
              )}
              {selfMonthSummary.statusLabel}
            </span>
          </div>
          <div className="mb-3 grid grid-cols-12 gap-3">
            {(
              [
                {
                  label: 'Checkout',
                  value: formatHours(selfMonthSummary.checkoutSources.checkoutHours),
                  icon: LogOut,
                  hint: `${selfMonthSummary.checkoutSources.checkoutDays} day${selfMonthSummary.checkoutSources.checkoutDays === 1 ? '' : 's'} · your own checkout`,
                  tone: 'slate' as const,
                },
                {
                  label: 'Forgots',
                  value: String(selfMonthSummary.checkoutSources.forgotDays),
                  icon: AlertTriangle,
                  hint:
                    selfMonthSummary.checkoutSources.forgotDays > 0
                      ? 'Open missed checkouts (no hours yet)'
                      : 'No open missed checkouts',
                  tone: 'amber' as const,
                },
                {
                  label: 'Admin added',
                  value: formatHours(selfMonthSummary.checkoutSources.adminHours),
                  icon: UserCog,
                  hint: `${selfMonthSummary.checkoutSources.adminDays} day${selfMonthSummary.checkoutSources.adminDays === 1 ? '' : 's'} · added after forgot`,
                  tone: 'indigo' as const,
                },
              ] as const
            ).map((card) => {
              const toneClass =
                card.tone === 'amber'
                  ? 'from-amber-500 to-orange-600'
                  : card.tone === 'indigo'
                    ? 'from-indigo-500 to-violet-600'
                    : 'from-slate-500 to-slate-600';
              const shellClass =
                card.tone === 'amber'
                  ? 'border-amber-200/70 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/20'
                  : card.tone === 'indigo'
                    ? 'border-indigo-200/70 bg-indigo-50/50 dark:border-indigo-900/50 dark:bg-indigo-950/20'
                    : 'border-gray-200/70 bg-gray-50/80 dark:border-gray-700/70 dark:bg-gray-800/40';
              return (
                <div
                  key={card.label}
                  className={cn(
                    'col-span-12 min-w-0 rounded-xl border p-2.5 sm:col-span-4 sm:p-3',
                    shellClass
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <div
                      className={cn(
                        'shrink-0 rounded-lg bg-gradient-to-br p-1.5 text-white shadow-sm',
                        toneClass
                      )}
                    >
                      <card.icon className="h-3.5 w-3.5" />
                    </div>
                    <p className="min-w-0 truncate text-[11px] font-medium text-muted-foreground">
                      {card.label}
                    </p>
                  </div>
                  <p
                    className={cn(
                      'mt-2 truncate text-lg font-bold tabular-nums sm:text-2xl',
                      card.tone === 'amber'
                        ? 'text-amber-900 dark:text-amber-200'
                        : card.tone === 'indigo'
                          ? 'text-indigo-900 dark:text-indigo-200'
                          : 'text-foreground'
                    )}
                  >
                    {card.value}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-muted-foreground">{card.hint}</p>
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-12 gap-3">
            {(
              [
                { label: 'Hours', value: selfMonthSummary.hours, icon: Calendar, hint: 'Leave-credited hours', tone: 'slate' },
                { label: 'Projects', value: selfMonthSummary.projects, icon: FolderKanban, hint: `${selfMonthSummary.projectHours} across projects`, tone: 'slate' },
                { label: 'Days', value: selfMonthSummary.days, icon: Users, hint: 'Worked days', tone: 'slate' },
                { label: 'Leave', value: selfMonthSummary.leave, icon: CircleDashed, hint: 'Leave days', tone: 'slate' },
                { label: 'OT', value: selfMonthSummary.ot, icon: AlertTriangle, hint: 'Approved overtime', tone: 'amber' },
                { label: 'Gross', value: selfMonthSummary.gross, icon: Pencil, hint: 'Hours × rate', tone: 'slate' },
                { label: 'Adjustments', value: selfMonthSummary.adjustments, icon: Pencil, hint: 'Net of all adjustments', tone: 'slate' },
                { label: 'Net estimate', value: selfMonthSummary.net, icon: IndianRupee, hint: 'Gross + adjustments', tone: 'emerald' },
                { label: 'Holding', value: selfMonthSummary.holding, icon: Wallet, hint: 'Salary advance held', tone: 'amber' },
                { label: 'Deduction', value: selfMonthSummary.deduction, icon: Landmark, hint: 'Deductions this month', tone: 'rose' },
                { label: 'Pending', value: selfMonthSummary.pending, icon: CircleDashed, hint: 'Still awaiting payout', tone: 'slate' },
                { label: 'Paid', value: selfMonthSummary.paid, icon: Lock, hint: 'Locked & paid out', tone: 'emerald' },
              ] as const
            ).map((card) => {
              const emphasize = card.tone === 'emerald';
              const toneClass =
                card.tone === 'emerald'
                  ? 'from-emerald-500 to-teal-600'
                  : card.tone === 'amber'
                    ? 'from-amber-500 to-orange-600'
                    : card.tone === 'rose'
                      ? 'from-rose-500 to-pink-600'
                      : 'from-slate-500 to-slate-600';
              const shellClass =
                card.tone === 'emerald'
                  ? 'border-emerald-200/70 bg-gradient-to-br from-emerald-50 to-teal-50 dark:border-emerald-800/70 dark:from-emerald-950/30 dark:to-teal-950/30'
                  : card.tone === 'amber'
                    ? 'border-amber-200/70 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/20'
                    : card.tone === 'rose'
                      ? 'border-rose-200/70 bg-rose-50/50 dark:border-rose-900/50 dark:bg-rose-950/20'
                      : 'border-gray-200/70 bg-gray-50/80 dark:border-gray-700/70 dark:bg-gray-800/40';
              return (
                <div
                  key={card.label}
                  className={cn(
                    'col-span-6 min-w-0 rounded-xl border p-2.5 sm:col-span-4 sm:p-3 lg:col-span-3',
                    shellClass
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <div className={cn('shrink-0 rounded-lg bg-gradient-to-br p-1.5 text-white shadow-sm', toneClass)}>
                      <card.icon className="h-3.5 w-3.5" />
                    </div>
                    <p
                      className={cn(
                        'min-w-0 truncate text-[11px] font-medium',
                        emphasize
                          ? 'text-emerald-800/80 dark:text-emerald-200/80'
                          : 'text-muted-foreground'
                      )}
                    >
                      {card.label}
                    </p>
                  </div>
                  <p
                    className={cn(
                      'mt-2 truncate text-lg font-bold tabular-nums sm:text-2xl',
                      emphasize
                        ? 'text-emerald-800 dark:text-emerald-200'
                        : card.tone === 'rose'
                          ? 'text-rose-800 dark:text-rose-200'
                          : card.tone === 'amber'
                            ? 'text-amber-900 dark:text-amber-200'
                            : 'text-foreground'
                    )}
                  >
                    {card.value}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-muted-foreground">{card.hint}</p>
                </div>
              );
            })}
          </div>
          {selfMonthSummary.projectSummary.hasSplit ||
          selfMonthSummary.projectSummary.projectCount > 0 ? (
            <div className="mt-3">
              <MonthProjectsHoursBlock
                summary={selfMonthSummary.projectSummary}
                monthHours={selfMonthSummary.hoursRaw}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Filters */}
      <div className="relative overflow-hidden rounded-2xl">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-gray-50/50 to-emerald-50/40 dark:from-gray-800/40 dark:to-emerald-950/20" />
        <div className="relative flex flex-col gap-4 rounded-2xl border border-gray-200/50 bg-white/70 p-3 backdrop-blur-sm dark:border-gray-700/50 dark:bg-gray-900/70 sm:gap-5 sm:p-4">
          {/* Payment status */}
          <div className="min-w-0">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Payment status
            </p>
            <Tabs
              value={statusFilter === 'all' && !isAdmin ? 'pending' : statusFilter}
              onValueChange={(v) => setStatusFilter(v as PayStatusFilter)}
            >
              <ListPageTabsShell
                columns={paymentStatusColumns}
                underlayClassName="from-emerald-50/40 to-teal-50/30 dark:from-emerald-950/20 dark:to-teal-950/10"
              >
                {statusTabs.map((tab) => (
                  <ListPageTabTrigger
                    key={tab.value}
                    value={tab.value}
                    className="min-w-0 gap-1.5 data-[state=active]:border-emerald-200 data-[state=active]:text-emerald-800 dark:data-[state=active]:border-emerald-800 dark:data-[state=active]:text-emerald-200"
                  >
                    <tab.icon className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="truncate">{tab.label}</span>
                    <span
                      className={cn(
                        'inline-flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded-lg px-1.5 text-[10px] font-bold tabular-nums',
                        statusFilter === tab.value
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                          : 'bg-muted text-muted-foreground'
                      )}
                    >
                      {tab.count}
                    </span>
                  </ListPageTabTrigger>
                ))}
              </ListPageTabsShell>
            </Tabs>
            {showPaidAccountChips ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Account
                </p>
                {(
                  [
                    { value: 'all', label: 'All paid', count: paidAccountCounts.all, icon: Users },
                    {
                      value: 'active',
                      label: 'Active',
                      count: paidAccountCounts.active,
                      icon: UserCheck,
                    },
                    {
                      value: 'inactive',
                      label: 'Inactive',
                      count: paidAccountCounts.inactive,
                      icon: UserX,
                    },
                  ] as const
                ).map((chip) => {
                  const selected = accountFilter === chip.value;
                  return (
                    <button
                      key={chip.value}
                      type="button"
                      onClick={() => setAccountFilter(chip.value)}
                      className={cn(
                        'inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors',
                        selected
                          ? chip.value === 'inactive'
                            ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
                            : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                          : 'border-border bg-background/80 text-muted-foreground hover:bg-muted/60'
                      )}
                    >
                      <chip.icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      <span>{chip.label}</span>
                      <span
                        className={cn(
                          'inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-lg px-1.5 text-[10px] font-bold tabular-nums',
                          selected
                            ? chip.value === 'inactive'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                            : 'bg-muted text-muted-foreground'
                        )}
                      >
                        {chip.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Team (admin) */}
          {isAdmin && roleTabs.length > 0 ? (
            <div className="min-w-0">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Team
              </p>
              <Tabs value={role} onValueChange={(v) => setRole(v as PayVerifyRoleFilter)}>
                <ListPageTabsShell
                  columns={4}
                  underlayClassName="from-slate-50/50 to-gray-50/40 dark:from-gray-800/40 dark:to-slate-900/20"
                >
                  {roleTabs.map((tab) => (
                    <ListPageTabTrigger
                      key={tab.value}
                      value={tab.value}
                      className="min-w-0 gap-1.5"
                    >
                      <tab.icon className="h-4 w-4 shrink-0" aria-hidden />
                      <span className="truncate">{tab.label}</span>
                    </ListPageTabTrigger>
                  ))}
                </ListPageTabsShell>
              </Tabs>
            </div>
          ) : null}

          {isAdmin ? (
            <div className="grid grid-cols-12 items-center gap-3">
              <div className="relative col-span-12 min-w-0 lg:col-span-9">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value.slice(0, 80))}
                  placeholder="Search by name or username…"
                  className="h-11 rounded-xl border-2 pl-9"
                  maxLength={80}
                />
              </div>
              <div className="col-span-12 flex flex-wrap gap-2 lg:col-span-3 lg:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 rounded-xl"
                  disabled={busy}
                  onClick={() => void runSeedRates()}
                >
                  Seed rates
                </Button>
                {month === '2026-09' && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 rounded-xl"
                    disabled={busy}
                    onClick={() => void runSeedSeptAdj()}
                  >
                    Seed Sep adj.
                  </Button>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Body */}
      {loading ? (
        <div className="grid grid-cols-12 gap-4">
          {Array.from({ length: fullWidthRosterCards ? 1 : 4 }).map((_, i) => (
            <div key={i} className={rosterCardColClass}>
              <RosterCardSkeleton />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-6 dark:border-rose-900/50 dark:bg-rose-950/30 sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-300">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold text-rose-800 dark:text-rose-200">Couldn’t load Pay Verify</h2>
              <p className="mt-1 text-sm text-rose-700/90 dark:text-rose-300/90">{error}</p>
              <p className="mt-2 text-xs text-rose-600/80 dark:text-rose-400/80">
                If this persists after a backend deploy, ask an admin to confirm migration 123 tables exist.
              </p>
              <Button
                type="button"
                className="mt-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:from-emerald-700 hover:to-teal-700"
                onClick={() => void load()}
              >
                Retry
              </Button>
            </div>
          </div>
        </div>
      ) : filteredRoster.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white/60 px-6 py-14 text-center dark:border-gray-700 dark:bg-gray-900/50">
          <Users className="mx-auto h-10 w-10 text-muted-foreground/60" />
          <h2 className="mt-3 text-lg font-semibold text-foreground">No people in this view</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {search.trim()
              ? 'No names match your search. Clear the filter or try another month.'
              : statusFilter === 'paid' && accountFilter !== 'all'
                ? `No ${accountFilter} paid people in this view for the selected month.`
              : statusFilter !== 'all'
                ? `No ${statusFilter} people in this view for the selected month.`
                : 'There are no roster members for this filter in the selected month.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-12 gap-4">
          {filteredRoster.map((entry) => {
            const m = entry.month;
            const rate = Number(
              entry.rate_info?.current_rate ?? m.hourly_rate_used ?? m.hourly_rate ?? 0
            );
            const rateSince = entry.rate_info?.effective_from ?? null;
            const prevRate = entry.rate_info?.previous_rate ?? null;
            const self = isSelf(entry);
            const monthLocked = m.admin_status === 'approved';
            const accountActive = isPayVerifyAccountActive(entry);
            const displayName = entry.user.name || entry.user.username;
            const open = expandedId === entry.user.id;
            const weeksUserDone = entry.weeks.filter((w) => w.employee_status === 'verified').length;
            const weeksAdminDone = entry.weeks.filter((w) => w.admin_status === 'approved').length;
            const userMonthLabel = employeeMonthVerifyLabel(m);
            const adminMonthLabel = adminMonthVerifyLabel(m);
            const monthPeriodStart = String(m.period_start || data?.period_start || `${month}-01`);
            const monthPeriodEnd = String(m.period_end || data?.period_end || `${month}-28`);
            const monthCompletable = canVerifyMonthPeriod(monthPeriodStart, monthPeriodEnd);
            const monthPeriodState = payVerifyPeriodState(monthPeriodStart, monthPeriodEnd);
            const monthPeriodHint = payVerifyPeriodHint(monthPeriodState, monthPeriodEnd);
            const weeksForMonth = weeksReadyForEmployeeMonthVerify(entry.weeks);
            const employeeMonthReady =
              monthCompletable && (isAdmin || weeksForMonth.ready);
            const employeeMonthHint = !monthCompletable
              ? monthPeriodHint
              : isAdmin
                ? 'Verify completed month hours'
                : weeksForMonth.openCount > 0
                  ? 'Wait until each week’s month days end, then User-verify every week'
                  : weeksForMonth.pendingCount > 0
                    ? `User-verify all weeks first (${weeksForMonth.pendingCount} pending)`
                    : 'Verify completed month hours';

            return (
              <article
                key={entry.user.id}
                className={cn(
                  '@container flex flex-col gap-4 rounded-2xl border border-gray-200/60 bg-white/85 p-4 shadow-sm dark:border-gray-700/60 dark:bg-gray-900/85 sm:p-5',
                  rosterCardColClass
                )}
              >
                {/* Card header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 text-sm font-bold text-emerald-700 ring-1 ring-emerald-500/20 dark:text-emerald-300">
                      {initials(displayName)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-base font-semibold text-foreground sm:text-lg">
                          {displayName}
                        </h2>
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-xl border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                            accountActive
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                          )}
                          title={
                            accountActive
                              ? 'Account is active'
                              : 'Account is inactive (deactivated) — salary may still show as Paid'
                          }
                        >
                          {accountActive ? (
                            <UserCheck className="h-3 w-3 shrink-0" aria-hidden />
                          ) : (
                            <UserX className="h-3 w-3 shrink-0" aria-hidden />
                          )}
                          {accountActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        @{entry.user.username} · {entry.user.role_bucket.replace(/_/g, ' ')}
                        {self ? ' · you' : ''}
                      </p>
                    </div>
                  </div>
                  <VerifyRoleBadges userLabel={userMonthLabel} adminLabel={adminMonthLabel} />
                </div>

                {/* Metrics */}
                {(() => {
                  const projectSummary = summarizeMonthProjectHours(entry.weeks);
                  const checkoutSources = summarizeMonthCheckoutSources(entry.weeks);
                  return (
                    <>
                      <div className="grid grid-cols-12 gap-2">
                        {[
                          {
                            label: 'Checkout',
                            value: formatHours(checkoutSources.checkoutHours),
                            hint: `${checkoutSources.checkoutDays}d · own checkout`,
                            tone: 'slate' as const,
                          },
                          {
                            label: 'Forgots',
                            value: String(checkoutSources.forgotDays),
                            hint:
                              checkoutSources.forgotDays > 0
                                ? 'Open missed checkouts'
                                : 'None open',
                            tone: 'amber' as const,
                          },
                          {
                            label: 'Admin added',
                            value: formatHours(checkoutSources.adminHours),
                            hint: `${checkoutSources.adminDays}d · after forgot`,
                            tone: 'indigo' as const,
                          },
                        ].map((cell) => (
                          <div
                            key={cell.label}
                            className={cn(
                              'col-span-4 rounded-xl border px-2.5 py-2',
                              cell.tone === 'amber'
                                ? 'border-amber-200/80 bg-amber-50/70 dark:border-amber-900/50 dark:bg-amber-950/25'
                                : cell.tone === 'indigo'
                                  ? 'border-indigo-200/80 bg-indigo-50/70 dark:border-indigo-900/50 dark:bg-indigo-950/25'
                                  : 'border-gray-100 bg-gray-50/90 dark:border-gray-800 dark:bg-gray-800/50'
                            )}
                          >
                            <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                              {cell.label}
                            </p>
                            <p
                              className={cn(
                                'mt-0.5 truncate text-sm font-semibold tabular-nums',
                                cell.tone === 'amber'
                                  ? 'text-amber-900 dark:text-amber-200'
                                  : cell.tone === 'indigo'
                                    ? 'text-indigo-900 dark:text-indigo-200'
                                    : 'text-foreground'
                              )}
                            >
                              {cell.value}
                            </p>
                            <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                              {cell.hint}
                            </p>
                          </div>
                        ))}
                      </div>
                      <div className="grid grid-cols-12 gap-2">
                        {[
                          {
                            label: 'Hours',
                            value: formatHours(m.total_hours),
                            hint:
                              Number(m.ot_hours) > 0
                                ? `includes ${formatHours(m.ot_hours)} approved OT`
                                : null,
                          },
                          {
                            label: 'Projects',
                            value: String(projectSummary.projectCount),
                            hint:
                              projectSummary.projectHours > 0
                                ? `${formatHours(projectSummary.projectHours)} on projects`
                                : null,
                          },
                          { label: 'Days', value: String(m.worked_days ?? 0), hint: null },
                          { label: 'Leave', value: `${m.leave_days ?? 0}d`, hint: null },
                          { label: 'OT', value: formatHours(m.ot_hours), hint: null },
                          {
                            label: 'Rate',
                            value: rate > 0 ? `₹${rate}/h` : '—',
                            hint: rateSince
                              ? `since ${formatRateDate(rateSince)}`
                              : prevRate != null
                                ? `was ₹${prevRate}/h`
                                : null,
                          },
                          { label: 'Net', value: formatInr(m.net_estimate), hint: null },
                        ].map((cell) => (
                          <div
                            key={cell.label}
                            className="col-span-6 rounded-xl border border-gray-100 bg-gray-50/90 px-2.5 py-2 dark:border-gray-800 dark:bg-gray-800/50 sm:col-span-4 md:col-span-3 lg:col-span-3 xl:col-span-2"
                          >
                            <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                              {cell.label}
                            </p>
                            <p className="mt-0.5 truncate text-sm font-semibold tabular-nums text-foreground">
                              {cell.value}
                            </p>
                            {cell.hint ? (
                              <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                                {cell.hint}
                              </p>
                            ) : null}
                          </div>
                        ))}
                      </div>
                      {projectSummary.hasSplit || projectSummary.projectCount > 0 ? (
                        <MonthProjectsHoursBlock
                          summary={projectSummary}
                          monthHours={Number(m.total_hours) || 0}
                        />
                      ) : null}
                    </>
                  );
                })()}

                {/* Week timeline */}
                <div className="rounded-xl border border-gray-200/70 bg-gray-50/50 p-3 dark:border-gray-800 dark:bg-gray-800/30">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-muted-foreground">
                        Weeks in {monthTitle(month)}
                      </p>
                      <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
                        User {weeksUserDone}/{entry.weeks.length} verified
                        <span className="mx-1.5 text-border">·</span>
                        Admin {weeksAdminDone}/{entry.weeks.length} approved
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 rounded-xl px-2 text-xs"
                      onClick={() =>
                        setExpandedId((id) => (id === entry.user.id ? null : entry.user.id))
                      }
                    >
                      {open ? 'Collapse' : 'Details'}
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {entry.weeks.map((week) => (
                      <div
                        key={week.week_start}
                        title={`${shortWeek(week.week_start, week.week_end)} · User ${employeeWeekVerifyLabel(week)} · Admin ${adminWeekVerifyLabel(week)}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-2 py-1 text-[11px] dark:border-gray-700 dark:bg-gray-900"
                      >
                        <span className={cn('h-2 w-2 rounded-full', weekDotTone(week))} />
                        <span className="font-medium tabular-nums">{formatHours(week.worked_hours)}</span>
                      </div>
                    ))}
                  </div>

                  {open && (
                    <div className="mt-3 flex flex-col gap-2">
                      {entry.weeks.map((week) => {
                        const weekRangeStart = week.clip_start || week.week_start;
                        const weekRangeEnd = week.clip_end || week.week_end;
                        const periodState = payVerifyPeriodState(weekRangeStart, weekRangeEnd);
                        const weekCompletable = canVerifyWeekPeriod(week);
                        const needsCorrection =
                          week.employee_status === 'correction_needed' ||
                          week.admin_status === 'correction_requested';
                        const correctionNote =
                          (week.admin_status === 'correction_requested'
                            ? week.admin_note
                            : week.employee_note) ||
                          week.employee_note ||
                          week.admin_note ||
                          null;
                        const periodHint = needsCorrection
                          ? week.admin_status === 'correction_requested'
                            ? 'Admin requested a fix — re-verify after updating attendance'
                            : 'Flagged for correction — fix attendance, then re-verify'
                          : payVerifyPeriodHint(periodState, weekRangeEnd);
                        return (
                          <div
                            key={week.week_start}
                            className={cn(
                              'flex flex-col gap-3 rounded-xl border px-3 py-2.5',
                              needsCorrection
                                ? 'border-amber-300/80 bg-amber-50/50 dark:border-amber-800/50 dark:bg-amber-950/25'
                                : periodState === 'upcoming'
                                  ? 'border-dashed border-gray-200/80 bg-muted/20 dark:border-gray-700'
                                  : periodState === 'in_progress'
                                    ? 'border-sky-200/80 bg-sky-50/40 dark:border-sky-900/40 dark:bg-sky-950/20'
                                    : 'border-gray-200/80 bg-white dark:border-gray-700 dark:bg-gray-900/80'
                            )}
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-medium text-foreground">
                                  {shortWeek(week.week_start, week.week_end)}
                                </p>
                                {needsCorrection ? (
                                  <span className="rounded-lg bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                                    Correction
                                  </span>
                                ) : periodState !== 'completed' ? (
                                  <span
                                    className={cn(
                                      'rounded-lg px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                                      periodState === 'in_progress'
                                        ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200'
                                        : 'bg-muted text-muted-foreground'
                                    )}
                                  >
                                    {periodState === 'in_progress' ? 'In progress' : 'Upcoming'}
                                  </span>
                                ) : null}
                              </div>
                              <div className="mt-2">
                                <VerifyTimeSummary
                                  hours={week.worked_hours}
                                  leaveDays={week.leave_days}
                                  leaveHours={week.leave_hours}
                                  otHours={week.ot_hours}
                                  days={asAttendanceDays(week.attendance_days)}
                                  paid={week.admin_status === 'approved'}
                                />
                              </div>
                              <p
                                className={cn(
                                  'mt-1.5 text-[11px]',
                                  needsCorrection
                                    ? 'font-medium text-amber-800 dark:text-amber-200'
                                    : 'text-muted-foreground'
                                )}
                              >
                                {periodHint}
                              </p>
                              {correctionNote ? (
                                <p className="mt-1 line-clamp-3 text-[11px] text-amber-900/90 dark:text-amber-100/90">
                                  Note: {correctionNote}
                                </p>
                              ) : null}
                              <div className="mt-1.5">
                                <VerifyRoleBadges
                                  userLabel={employeeWeekVerifyLabel(week)}
                                  adminLabel={adminWeekVerifyLabel(week)}
                                  align="start"
                                />
                              </div>
                            </div>
                            <div className="grid grid-cols-12 gap-2">
                              {!weekCompletable ? (
                                <span className="col-span-12 text-[11px] text-muted-foreground">
                                  {periodState === 'upcoming'
                                    ? 'Available after this week’s month days start and end'
                                    : 'Verify after this week’s month days end'}
                                </span>
                              ) : null}
                              {weekCompletable &&
                                (self || isAdmin) &&
                                week.employee_status !== 'verified' &&
                                week.admin_status !== 'approved' && (
                                  <>
                                    <Button
                                      type="button"
                                      size="sm"
                                      className="col-span-12 h-11 min-w-0 justify-center rounded-xl bg-emerald-600 px-3 text-white hover:bg-emerald-700 @sm:col-span-6"
                                      disabled={busy || monthLocked}
                                      onClick={() =>
                                        setNoteAction({
                                          kind: 'emp-week',
                                          entry,
                                          week,
                                          status: 'verified',
                                        })
                                      }
                                    >
                                      <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                                      User verify
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="col-span-12 h-11 min-w-0 justify-center rounded-xl px-3 @sm:col-span-6"
                                      disabled={busy || monthLocked}
                                      onClick={() =>
                                        setNoteAction({
                                          kind: 'emp-week',
                                          entry,
                                          week,
                                          status: 'correction_needed',
                                        })
                                      }
                                    >
                                      User correction
                                    </Button>
                                  </>
                                )}
                              {weekCompletable &&
                                isAdmin &&
                                week.employee_status === 'verified' &&
                                week.admin_status !== 'approved' && (
                                  <>
                                    <Button
                                      type="button"
                                      size="sm"
                                      className="col-span-12 h-11 min-w-0 justify-center rounded-xl px-3 @sm:col-span-6"
                                      disabled={busy}
                                      onClick={() =>
                                        setNoteAction({
                                          kind: 'admin-week',
                                          entry,
                                          week,
                                          status: 'approved',
                                        })
                                      }
                                    >
                                      Admin approve
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="col-span-12 h-11 min-w-0 justify-center rounded-xl px-3 @sm:col-span-6"
                                      disabled={busy}
                                      onClick={() =>
                                        setNoteAction({
                                          kind: 'admin-week',
                                          entry,
                                          week,
                                          status: 'correction_requested',
                                        })
                                      }
                                    >
                                      Admin fix
                                    </Button>
                                  </>
                                )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Adjustments */}
                {(m.adjustments?.length ?? 0) > 0 && (
                  <div className="rounded-xl border border-amber-200/60 bg-amber-50/50 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
                    <p className="mb-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
                      Adjustments
                    </p>
                    <div className="flex flex-col gap-2">
                      {m.adjustments!.map((adj) => {
                        const isIncentive = adj.type === 'project_incentive';
                        const title = isIncentive
                          ? `Project incentive${adj.project_name ? ` · ${adj.project_name}` : ''}`
                          : adjustmentTypeLabel(adj.type);
                        const note = isIncentive
                          ? (adj.reason || '').includes(' — ')
                            ? (adj.reason || '').split(' — ').slice(1).join(' — ').trim()
                            : ''
                          : adj.reason || '';
                        return (
                          <div
                            key={adj.id}
                            className="flex items-center justify-between gap-2 text-sm"
                          >
                            <span className="min-w-0 truncate text-muted-foreground">
                              <span className="font-medium text-foreground">{title}</span>
                              {note ? (
                                <>
                                  {': '}
                                  {note}
                                </>
                              ) : null}
                            </span>
                            <div className="flex shrink-0 items-center gap-2">
                              <span className="font-semibold tabular-nums">
                                {formatInr(adj.amount)}
                              </span>
                              {isAdmin && !monthLocked && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 rounded-xl px-2"
                                  disabled={busy}
                                  onClick={() => setAdjustmentToDelete(adj)}
                                >
                                  Remove
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {(() => {
                  const otNotes = (m.attendance_days ?? []).filter(
                    (day) => Number(day.overtime_hours) > 0
                  );
                  if (otNotes.length === 0) return null;
                  return (
                    <div className="rounded-xl border border-sky-200/60 bg-sky-50/50 p-3 dark:border-sky-900/40 dark:bg-sky-950/20">
                      <p className="mb-2 text-xs font-semibold text-sky-800 dark:text-sky-300">
                        OT included in pay
                      </p>
                      <ul className="flex flex-col gap-2">
                        {otNotes.map((day) => {
                          const reason = String(day.ot_reason || '').trim();
                          const adminNote = String(day.ot_admin_note || '').trim();
                          return (
                            <li key={String(day.date)} className="text-xs text-muted-foreground">
                              <span className="font-medium text-foreground">
                                {String(day.date_label || day.date)} · {formatHours(day.overtime_hours as number)}
                              </span>
                              {reason ? <span>{` — ${reason}`}</span> : null}
                              {adminNote ? <span>{` · Admin: ${adminNote}`}</span> : null}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })()}

                {/* Salary math */}
                <div className="rounded-xl border border-emerald-200/50 bg-gradient-to-r from-emerald-50/80 to-teal-50/60 px-3 py-2.5 text-xs dark:border-emerald-900/40 dark:from-emerald-950/20 dark:to-teal-950/20">
                  <span className="font-medium text-foreground">
                    {formatHours(m.total_hours)}
                    {Number(m.ot_hours) > 0 ? ` (includes ${formatHours(m.ot_hours)} approved OT)` : ''}
                    {rate > 0 ? ` × ₹${rate}` : ' × (no rate)'}
                  </span>
                  <span className="text-muted-foreground"> = {formatInr(m.gross_estimate)}</span>
                  {Number(m.adjustments_total) !== 0 && (
                    <span className="text-muted-foreground">
                      {' '}
                      {Number(m.adjustments_total) > 0 ? '+' : '−'}{' '}
                      {formatInr(Math.abs(Number(m.adjustments_total)))}
                    </span>
                  )}
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                    {' '}
                    → {formatInr(m.net_estimate)}
                  </span>
                </div>

                {/* Actions */}
                <div className="flex flex-col gap-2 border-t border-gray-100 pt-3 dark:border-gray-800">
                  {!employeeMonthReady && !monthLocked && (self || isAdmin) ? (
                    <p className="text-[11px] text-muted-foreground">{employeeMonthHint}</p>
                  ) : null}
                  <div className="grid grid-cols-12 gap-2">
                  {isAdmin ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="col-span-12 h-11 min-w-0 justify-center rounded-xl px-3 @sm:col-span-6"
                      onClick={() =>
                        navigate(
                          `/${(user?.role || 'admin').toLowerCase()}/users/${entry.user.id}`
                        )
                      }
                    >
                      <UserRound className="mr-1.5 h-4 w-4 shrink-0" />
                      <span className="truncate">Profile details</span>
                    </Button>
                  ) : null}
                  {(self || isAdmin) && m.employee_status !== 'verified' && !monthLocked && (
                    <>
                      <Button
                        type="button"
                        className="col-span-12 h-11 min-w-0 justify-center rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3 text-white hover:from-emerald-700 hover:to-teal-700 @sm:col-span-6"
                        disabled={busy || !employeeMonthReady}
                        title={employeeMonthHint}
                        onClick={() => setNoteAction({ kind: 'emp-month', entry, status: 'verified' })}
                      >
                        <CheckCircle2 className="mr-1.5 h-4 w-4" />
                        Verify month
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="col-span-12 h-11 min-w-0 justify-center rounded-xl px-3 @sm:col-span-6"
                        disabled={busy || !monthCompletable}
                        title={
                          monthCompletable
                            ? 'Flag month for correction'
                            : monthPeriodHint
                        }
                        onClick={() =>
                          setNoteAction({ kind: 'emp-month', entry, status: 'correction_needed' })
                        }
                      >
                        Month correction
                      </Button>
                    </>
                  )}
                  {isAdmin && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        className="col-span-12 h-11 min-w-0 justify-center gap-1.5 rounded-xl px-3 @sm:col-span-6"
                        disabled={busy}
                        onClick={() => void openBankDetails(entry)}
                      >
                        <Landmark className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">Bank details</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="col-span-12 h-11 min-w-0 justify-center gap-1.5 rounded-xl px-3 @sm:col-span-6"
                        disabled={busy}
                        onClick={() => void openSalaryHike(entry)}
                      >
                        <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">Salary hike</span>
                      </Button>
                      {!monthLocked && (
                        <Button
                          type="button"
                          variant="outline"
                          className="col-span-12 h-11 min-w-0 justify-center rounded-xl px-3 @sm:col-span-6"
                          disabled={busy}
                          onClick={() => void openAdjustment(entry)}
                        >
                          <span className="truncate">Add adjustment</span>
                        </Button>
                      )}
                      {m.employee_status === 'verified' && !monthLocked && (
                        <Button
                          type="button"
                          className="col-span-12 h-11 min-w-0 justify-center gap-1.5 rounded-xl px-3 @sm:col-span-6"
                          disabled={busy}
                          onClick={() => setNoteAction({ kind: 'admin-month', entry, action: 'lock' })}
                        >
                          <Lock className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">Mark as paid</span>
                        </Button>
                      )}
                      {monthLocked && (
                        <Button
                          type="button"
                          variant="outline"
                          className="col-span-12 h-11 min-w-0 justify-center gap-1.5 rounded-xl px-3 @sm:col-span-6"
                          disabled={busy}
                          onClick={() =>
                            setNoteAction({ kind: 'admin-month', entry, action: 'unlock' })
                          }
                        >
                          <Unlock className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">Mark unpaid</span>
                        </Button>
                      )}
                    </>
                  )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Action dialog */}
      <Dialog open={!!noteAction} onOpenChange={(open) => !open && !busy && closeNote()}>
        <DialogContent
          className={cn(
            'rounded-2xl',
            noteAction?.kind === 'rate'
              ? 'sm:max-w-[680px]'
              : noteAction?.kind === 'adjustment'
                ? 'sm:max-w-[520px]'
                : noteAction?.kind === 'emp-week' ||
                    noteAction?.kind === 'admin-week' ||
                    noteAction?.kind === 'emp-month' ||
                    noteAction?.kind === 'admin-month'
                  ? 'sm:max-w-[600px]'
                  : 'sm:max-w-[420px]'
          )}
        >
          <DialogHeader>
            <DialogTitle>
              {noteAction?.kind === 'rate'
                ? editingRateId
                  ? 'Edit salary hike'
                  : 'Salary hike'
                : noteAction?.kind === 'adjustment'
                  ? 'Add adjustment'
                  : noteAction?.kind === 'admin-month' && noteAction.action === 'lock'
                    ? 'Mark month as paid'
                    : noteAction?.kind === 'admin-month' && noteAction.action === 'unlock'
                      ? 'Mark month unpaid'
                      : noteAction?.kind === 'emp-month' &&
                          noteAction.status === 'verified' &&
                          isAdmin
                        ? 'Verify month (admin)'
                        : 'Confirm verification'}
            </DialogTitle>
            <DialogDescription>
              {noteAction && 'entry' in noteAction
                ? noteAction.kind === 'emp-month' &&
                  noteAction.status === 'verified' &&
                  isAdmin
                  ? `${noteAction.entry.user.name || noteAction.entry.user.username} · ${monthTitle(month)}. Unverified weeks in this month will be marked verified automatically.`
                  : noteAction.kind === 'emp-month' &&
                      noteAction.status === 'verified' &&
                      !isAdmin
                    ? `${noteAction.entry.user.name || noteAction.entry.user.username} · ${monthTitle(month)}. Confirm only after every week for this month is User-verified.`
                  : noteAction.kind === 'rate'
                    ? `${noteAction.entry.user.name || noteAction.entry.user.username} · manage hourly rate and hike timeline`
                    : noteAction.kind === 'emp-week' || noteAction.kind === 'admin-week'
                      ? `${noteAction.entry.user.name || noteAction.entry.user.username} · ${shortWeek(noteAction.week.week_start, noteAction.week.week_end)}`
                      : `${noteAction.entry.user.name || noteAction.entry.user.username} · ${monthTitle(month)}`
                : null}
            </DialogDescription>
          </DialogHeader>

          {noteAction?.kind === 'rate' ? (
            <div className="flex flex-col gap-4">
              {(() => {
                const info = noteAction.entry.rate_info;
                const current = Number(
                  info?.current_rate ??
                    noteAction.entry.month.hourly_rate_used ??
                    noteAction.entry.month.hourly_rate ??
                    0
                );
                const previous = Number(info?.previous_rate ?? 0);
                const next = Number(rateValue);
                const hasNext = Number.isFinite(next) && rateValue !== '';
                const baseline =
                  editingRateId && previous > 0
                    ? previous
                    : current > 0
                      ? current
                      : 0;
                const delta =
                  hasNext && baseline > 0 ? roundMoney(next - baseline) : null;
                const pct =
                  hasNext && baseline > 0
                    ? Math.round(((next - baseline) / baseline) * 1000) / 10
                    : null;
                const todayIso = new Date().toISOString().slice(0, 10);
                return (
                  <>
                    <div className="grid grid-cols-12 gap-3">
                      <div className="col-span-12 rounded-xl border border-border/80 bg-muted/25 px-3.5 py-3 sm:col-span-4">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Current rate
                        </p>
                        <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                          {current > 0 ? `₹${current}/h` : 'Not set'}
                        </p>
                        {info?.effective_from ? (
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            Effective {formatRateDate(info.effective_from)}
                          </p>
                        ) : (
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            No rate on record yet
                          </p>
                        )}
                        {previous > 0 && previous !== current ? (
                          <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
                            Previous ₹{previous}/h
                          </p>
                        ) : null}
                      </div>

                      <div className="col-span-12 flex flex-col gap-3 sm:col-span-8">
                        {editingRateId ? (
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-200/80 bg-sky-50/80 px-3 py-2 text-xs text-sky-900 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200">
                            <span>
                              Editing hike from{' '}
                              <span className="font-semibold">
                                {formatRateDate(rateEffectiveFrom)}
                              </span>
                              . Same date updates this record.
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 shrink-0 rounded-xl px-2"
                              disabled={busy}
                              onClick={() => resetRateFormForNew(noteAction.entry)}
                            >
                              New hike
                            </Button>
                          </div>
                        ) : null}

                        <div className="grid grid-cols-12 gap-3">
                          <div className="col-span-12 flex flex-col gap-2 sm:col-span-6">
                            <Label htmlFor="rate">
                              {editingRateId ? 'Rate (₹/h)' : 'New rate (₹/h)'}
                            </Label>
                            <Input
                              id="rate"
                              inputMode="decimal"
                              value={rateValue}
                              onChange={(e) =>
                                setRateValue(e.target.value.replace(/[^\d.]/g, '').slice(0, 10))
                              }
                              className="h-11 rounded-xl text-base tabular-nums"
                              placeholder={current > 0 ? String(current) : 'e.g. 90'}
                            />
                          </div>
                          <div className="col-span-12 flex flex-col gap-2 sm:col-span-6">
                            <Label>Effective from</Label>
                            <DatePicker
                              value={rateEffectiveFrom || undefined}
                              onChange={setRateEffectiveFrom}
                              placeholder="Pick effective date"
                              className="h-11 rounded-xl"
                              fromYear={2020}
                              toYear={new Date().getFullYear() + 2}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {hasNext && delta != null && pct != null ? (
                      <div
                        className={cn(
                          'grid grid-cols-12 gap-2 rounded-xl border px-3 py-2.5 text-sm',
                          delta > 0
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100'
                            : delta < 0
                              ? 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100'
                              : 'border-border bg-muted/40 text-muted-foreground'
                        )}
                      >
                        <div className="col-span-12 flex items-center gap-2 sm:col-span-5">
                          <TrendingUp className="h-4 w-4 shrink-0" />
                          <span className="font-medium">
                            {delta === 0
                              ? 'No change vs baseline'
                              : `${delta > 0 ? '+' : ''}₹${delta}/h`}
                          </span>
                        </div>
                        <div className="col-span-6 tabular-nums sm:col-span-3">
                          {pct === 0 ? '0%' : `${pct > 0 ? '+' : ''}${pct}%`}
                        </div>
                        <div className="col-span-6 text-right tabular-nums sm:col-span-4">
                          {baseline > 0 ? `₹${baseline}` : '—'} → ₹{next}/h
                        </div>
                      </div>
                    ) : null}

                    <div className="flex flex-col gap-2">
                      <Label htmlFor="hike-note">Hike note</Label>
                      <Textarea
                        id="hike-note"
                        value={note}
                        maxLength={500}
                        onChange={(e) => setNote(e.target.value.slice(0, 500))}
                        className="min-h-[72px] rounded-xl"
                        placeholder="e.g. Annual review · Oct 2026 · performance band A"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Optional context for payroll. Visible in rate history for admins.
                      </p>
                    </div>

                    <div className="rounded-xl border border-border/80">
                      <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2.5">
                        <div>
                          <p className="text-sm font-semibold text-foreground">Hike timeline</p>
                          <p className="text-[11px] text-muted-foreground">
                            Edit any entry to correct rate, date, or note. Future-dated rows can be removed.
                          </p>
                        </div>
                        {rateHistoryLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                        ) : (
                          <span className="shrink-0 rounded-lg bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                            {rateHistory.length} change{rateHistory.length === 1 ? '' : 's'}
                          </span>
                        )}
                      </div>
                      <div className="max-h-56 overflow-y-auto">
                        {rateHistoryLoading ? (
                          <div className="flex flex-col gap-2 p-3">
                            <Skeleton className="h-14 w-full rounded-xl" />
                            <Skeleton className="h-14 w-full rounded-xl" />
                          </div>
                        ) : rateHistory.length === 0 ? (
                          <p className="px-3 py-8 text-center text-xs text-muted-foreground">
                            No hike history yet. Saving a rate starts the timeline.
                          </p>
                        ) : (
                          <div className="flex flex-col divide-y divide-border/60">
                            {rateHistory.map((row, idx) => {
                              const canDelete = row.effective_from >= todayIso;
                              const isCurrent =
                                info?.effective_from === row.effective_from &&
                                Number(info?.current_rate) === Number(row.hourly_rate);
                              const isEditing = editingRateId === row.id;
                              return (
                                <div
                                  key={row.id}
                                  className={cn(
                                    'grid grid-cols-12 items-start gap-2 px-3 py-3',
                                    isEditing && 'bg-sky-50/70 dark:bg-sky-950/30'
                                  )}
                                >
                                  <div className="col-span-12 min-w-0 sm:col-span-7">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <p className="text-sm font-semibold tabular-nums text-foreground">
                                        ₹{row.hourly_rate}/h
                                      </p>
                                      {row.hike_pct != null ? (
                                        <span
                                          className={cn(
                                            'rounded-lg px-1.5 py-0.5 text-[11px] font-medium tabular-nums',
                                            row.hike_pct > 0
                                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                              : row.hike_pct < 0
                                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                                                : 'bg-muted text-muted-foreground'
                                          )}
                                        >
                                          {row.hike_amount != null
                                            ? `${row.hike_amount > 0 ? '+' : ''}₹${row.hike_amount}`
                                            : ''}
                                          {row.hike_pct !== 0
                                            ? ` · ${row.hike_pct > 0 ? '+' : ''}${row.hike_pct}%`
                                            : ' · flat'}
                                        </span>
                                      ) : idx === rateHistory.length - 1 ? (
                                        <span className="rounded-lg bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                                          Baseline
                                        </span>
                                      ) : null}
                                      {isCurrent ? (
                                        <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                                          Active
                                        </span>
                                      ) : null}
                                    </div>
                                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                                      From {formatRateDate(row.effective_from)}
                                      {row.updated_by_username
                                        ? ` · by @${row.updated_by_username}`
                                        : ''}
                                    </p>
                                    {row.note ? (
                                      <p className="mt-1 line-clamp-2 text-xs text-foreground/80">
                                        {row.note}
                                      </p>
                                    ) : (
                                      <p className="mt-1 text-xs italic text-muted-foreground">
                                        No note
                                      </p>
                                    )}
                                  </div>
                                  <div className="col-span-12 flex justify-end gap-1.5 sm:col-span-5">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="h-8 rounded-xl gap-1.5"
                                      disabled={busy}
                                      onClick={() => loadRateIntoForm(row)}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                      Edit
                                    </Button>
                                    {canDelete ? (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        className="h-8 rounded-xl text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
                                        disabled={busy}
                                        onClick={() => setRateToDelete(row)}
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
                                    ) : null}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          ) : noteAction?.kind === 'adjustment' ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="adj-type">Type</Label>
                <Select
                  value={adjType}
                  onValueChange={(v) => {
                    const next = v as PayVerifyAdjustmentType;
                    setAdjType(next);
                    if (next !== 'project_incentive') {
                      setAdjProjectId('');
                    } else if (
                      adjProjects.length === 1 &&
                      !adjProjectId
                    ) {
                      setAdjProjectId(adjProjects[0].id);
                    }
                  }}
                >
                  <SelectTrigger id="adj-type" className="h-10 rounded-xl">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent position="popper" className="z-[120] rounded-xl">
                    <SelectItem value="advance" className="rounded-lg">
                      Advance
                    </SelectItem>
                    <SelectItem value="deduction" className="rounded-lg">
                      Deduction
                    </SelectItem>
                    <SelectItem value="credit" className="rounded-lg">
                      Credit
                    </SelectItem>
                    <SelectItem value="project_incentive" className="rounded-lg">
                      Project incentive
                    </SelectItem>
                    <SelectItem value="other" className="rounded-lg">
                      Other
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {adjType === 'project_incentive' ? (
                <div className="flex flex-col gap-2">
                  <Label htmlFor="adj-project">Project</Label>
                  {adjProjectsLoading ? (
                    <div className="flex items-center gap-2 rounded-xl border border-border/70 px-3 py-2.5 text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading assigned projects…
                    </div>
                  ) : adjProjectsError ? (
                    <div className="rounded-xl border border-rose-200/70 bg-rose-50/60 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
                      {adjProjectsError}
                    </div>
                  ) : adjProjects.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border/80 bg-muted/20 px-3 py-3 text-xs text-muted-foreground">
                      No completed projects assigned to this employee. Incentives can only be added
                      after a project is marked completed.
                    </div>
                  ) : (
                    <Select value={adjProjectId || undefined} onValueChange={setAdjProjectId}>
                      <SelectTrigger id="adj-project" className="h-10 rounded-xl">
                        <SelectValue placeholder="Choose a completed project" />
                      </SelectTrigger>
                      <SelectContent position="popper" className="z-[120] rounded-xl">
                        {adjProjects.map((project) => (
                          <SelectItem
                            key={project.id}
                            value={project.id}
                            className="rounded-lg"
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <span className="truncate">{project.name}</span>
                              <span className="shrink-0 text-[10px] uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                                Completed
                              </span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Only completed projects this person is assigned to can receive an incentive.
                  </p>
                </div>
              ) : null}

              <div className="flex flex-col gap-2">
                <Label htmlFor="adj-amount">Amount (₹)</Label>
                <Input
                  id="adj-amount"
                  inputMode="decimal"
                  value={adjAmount}
                  onChange={(e) =>
                    setAdjAmount(
                      e.target.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 12)
                    )
                  }
                  className="rounded-xl"
                  placeholder={adjType === 'project_incentive' ? '2500' : '5200'}
                />
                <p className="text-xs text-muted-foreground">
                  {adjType === 'project_incentive' || adjType === 'credit'
                    ? 'Adds to net pay.'
                    : adjType === 'advance' || adjType === 'deduction'
                      ? 'Reduces net pay.'
                      : 'Use a positive amount; sign follows the type.'}
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="adj-reason">
                  {adjType === 'project_incentive' ? 'Note (optional)' : 'Reason'}
                </Label>
                <Input
                  id="adj-reason"
                  value={adjReason}
                  maxLength={500}
                  onChange={(e) => setAdjReason(e.target.value.slice(0, 500))}
                  className="rounded-xl"
                  placeholder={
                    adjType === 'project_incentive'
                      ? 'e.g. Milestone bonus, client appreciation…'
                      : 'Why this adjustment?'
                  }
                />
                {adjType === 'project_incentive' ? (
                  <p className="text-xs text-muted-foreground">
                    Project name is stored automatically. Add a short note only if needed.
                  </p>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {noteAction?.kind === 'emp-week' || noteAction?.kind === 'admin-week' ? (
                <VerifyTimeSummary
                  title="Times you are confirming"
                  hours={noteAction.week.worked_hours}
                  leaveDays={noteAction.week.leave_days}
                  leaveHours={noteAction.week.leave_hours}
                  otHours={noteAction.week.ot_hours}
                  days={asAttendanceDays(noteAction.week.attendance_days)}
                  paid={noteAction.week.admin_status === 'approved'}
                />
              ) : null}
              {noteAction?.kind === 'emp-month' ||
              (noteAction?.kind === 'admin-month' &&
                (noteAction.action === 'lock' ||
                  noteAction.action === 'correction_requested' ||
                  noteAction.action === 'unlock')) ? (
                <VerifyTimeSummary
                  title="Month totals you are confirming"
                  hours={noteAction.entry.month.total_hours}
                  leaveDays={noteAction.entry.month.leave_days}
                  leaveHours={noteAction.entry.month.leave_hours}
                  otHours={noteAction.entry.month.ot_hours}
                  days={noteAction.entry.month.attendance_days as AttendanceDayRow[] | undefined}
                  paid={noteAction.entry.month.admin_status === 'approved'}
                />
              ) : null}
              {(noteAction?.kind === 'emp-week' && noteAction.status === 'correction_needed') ||
              (noteAction?.kind === 'admin-week' && noteAction.status === 'correction_requested') ||
              (noteAction?.kind === 'emp-month' && noteAction.status === 'correction_needed') ||
              (noteAction?.kind === 'admin-month' && noteAction.action === 'correction_requested') ? (
                <div className="flex gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  A note is required for correction.
                </div>
              ) : null}
              <Label htmlFor="verify-note">Note (optional unless correction)</Label>
              <Textarea
                id="verify-note"
                value={note}
                maxLength={2000}
                onChange={(e) => setNote(e.target.value.slice(0, 2000))}
                className="min-h-[96px] rounded-xl"
                placeholder="Optional context for admins…"
              />
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" className="rounded-xl" disabled={busy} onClick={closeNote}>
              Cancel
            </Button>
            <Button
              type="button"
              className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:from-emerald-700 hover:to-teal-700"
              disabled={
                busy ||
                (noteAction?.kind === 'rate' &&
                  (!rateValue.trim() ||
                    Number(rateValue) < 0 ||
                    !/^\d{4}-\d{2}-\d{2}$/.test(rateEffectiveFrom))) ||
                (noteAction?.kind === 'adjustment' &&
                  (!adjAmount.trim() ||
                    !Number.isFinite(Number(adjAmount)) ||
                    Number(adjAmount) === 0 ||
                    (adjType === 'project_incentive'
                      ? !adjProjectId || adjProjectsLoading
                      : !adjReason.trim())))
              }
              onClick={() => void submitNoteAction()}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : noteAction?.kind === 'rate' ? (
                editingRateId ? 'Update hike' : 'Save hike'
              ) : noteAction?.kind === 'adjustment' && adjType === 'project_incentive' ? (
                'Add incentive'
              ) : (
                'Confirm'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!adjustmentToDelete}
        onOpenChange={(open) => {
          if (!open && !busy) setAdjustmentToDelete(null);
        }}
      >
        <AlertDialogContent className="max-w-[400px] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove adjustment?</AlertDialogTitle>
            <AlertDialogDescription>
              {adjustmentToDelete
                ? `${adjustmentTypeLabel(adjustmentToDelete.type)}${
                    adjustmentToDelete.project_name
                      ? ` · ${adjustmentToDelete.project_name}`
                      : ''
                  }: ${adjustmentToDelete.reason || '—'} (${formatInr(adjustmentToDelete.amount)}). This cannot be undone.`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl" disabled={busy}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-rose-600 text-white hover:bg-rose-700"
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void (async () => {
                  if (!adjustmentToDelete) return;
                  setBusy(true);
                  try {
                    await deleteMonthAdjustment(adjustmentToDelete.id);
                    toast({ title: 'Adjustment removed' });
                    setAdjustmentToDelete(null);
                    notifyAdminNavCountsChanged();
                    await load();
                  } catch (err) {
                    toast({
                      title: 'Delete failed',
                      description: extractApiErrorMessage(err),
                      variant: 'destructive',
                    });
                  } finally {
                    setBusy(false);
                  }
                })();
              }}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Remove'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!rateToDelete}
        onOpenChange={(open) => {
          if (!open && !busy) setRateToDelete(null);
        }}
      >
        <AlertDialogContent className="max-w-[400px] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove scheduled hike?</AlertDialogTitle>
            <AlertDialogDescription>
              {rateToDelete
                ? `₹${rateToDelete.hourly_rate}/h from ${formatRateDate(rateToDelete.effective_from)}${
                    rateToDelete.note ? ` · ${rateToDelete.note}` : ''
                  }. Past rates stay in history — only future-dated changes can be deleted.`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl" disabled={busy}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-rose-600 text-white hover:bg-rose-700"
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void (async () => {
                  if (!rateToDelete || !noteAction || noteAction.kind !== 'rate') return;
                  setBusy(true);
                  try {
                    const res = await deleteHourlyRate(rateToDelete.id);
                    setRateHistory(res.history ?? []);
                    if (editingRateId === rateToDelete.id) {
                      resetRateFormForNew(noteAction.entry);
                    }
                    toast({ title: 'Scheduled hike removed' });
                    setRateToDelete(null);
                    notifyAdminNavCountsChanged();
                    await load();
                  } catch (err) {
                    toast({
                      title: extractApiErrorMessage(err) || 'Could not remove rate',
                      variant: 'destructive',
                    });
                  } finally {
                    setBusy(false);
                  }
                })();
              }}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Remove'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={!!bankEntry}
        onOpenChange={(open) => {
          if (!open && !bankLoading) closeBankDetails();
        }}
      >
        <DialogContent className="max-w-[600px] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-muted-foreground" />
              Bank details
            </DialogTitle>
            <DialogDescription>
              {bankEntry
                ? `${bankEntry.user.name || bankEntry.user.username} · @${bankEntry.user.username}`
                : 'Salary payout account'}
            </DialogDescription>
          </DialogHeader>

          {bankLoading ? (
            <div className="grid grid-cols-12 gap-3 py-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="col-span-12 h-16 rounded-xl sm:col-span-6" />
              ))}
            </div>
          ) : bankError ? (
            <div className="rounded-xl border border-rose-200/70 bg-rose-50/60 px-3 py-3 text-sm text-rose-800 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
              {bankError}
            </div>
          ) : !bankDetails ? (
            <div className="rounded-xl border border-dashed border-border/80 bg-muted/20 px-3 py-6 text-center text-sm text-muted-foreground">
              No bank details on file for this employee yet.
            </div>
          ) : (
            <div className="grid grid-cols-12 gap-3">
              <BankDetailRow label="Account holder" value={bankDetails.account_holder_name} />
              <BankDetailRow label="Bank" value={bankDetails.bank_name} />
              <BankDetailRow
                label="Account number"
                value={bankDetails.account_number}
                mono
                copyable
              />
              <BankDetailRow label="IFSC" value={bankDetails.ifsc_code} mono copyable />
              <BankDetailRow label="Branch" value={bankDetails.branch_name} />
              <BankDetailRow
                label="Account type"
                value={
                  bankDetails.account_type
                    ? String(bankDetails.account_type).replace(/_/g, ' ')
                    : null
                }
              />
              <BankDetailRow label="UPI ID" value={bankDetails.upi_id} mono copyable />
              <BankDetailRow
                label="UPI phone"
                value={bankDetails.upi_linked_phone}
                mono
                copyable
              />
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="rounded-xl"
              disabled={bankLoading}
              onClick={closeBankDetails}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
