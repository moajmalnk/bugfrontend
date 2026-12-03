import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buildDocumentPreviewPagePath } from '@/lib/attachmentUtils';
import {
  assetSlotLinkKey,
  computeProjectDurationDays,
  deadlineTimerToneClass,
  formatProjectDate,
  formatProjectDateTime,
  formatProjectHoursDisplay,
  getDeadlineTimerReminder,
  getProjectStatusLabel,
  hasValidAssetLink,
  isProjectComplianceRequired,
  latestTimelineChange,
  parseAppPublisherMeta,
  parseAppPublishingForm,
  parseCategoryAssetLinks,
  parseProjectCategories,
  parseProjectPlatforms,
  projectIsAmc,
  projectShowsAppForm,
  PROJECT_CATEGORY_OPTIONS,
  PROJECT_PLATFORM_OPTIONS,
  Project,
  ProjectAttachment,
  ProjectCategory,
  projectStatusBadgeClass,
} from '@/lib/utils/projectUtils';
import { useAuth } from '@/context/AuthContext';
import {
  BellRing,
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Github,
  Globe,
  Hourglass,
  Layers,
  Link2,
  Mail,
  MapPin,
  Paperclip,
  Pencil,
  Phone,
  Rocket,
  ShieldCheck,
  Smartphone,
  Target,
  Timer,
  UserCircle,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Link, useNavigate } from 'react-router-dom';
import { UserAvatar } from '@/components/users/UserAvatar';
import { ProjectDeadlineReminders } from '@/components/projects/ProjectDeadlineReminders';
import { ProjectWorkActivityOverview } from '@/components/projects/ProjectWorkActivityOverview';
import { ProjectTimelineChangeHistory } from '@/components/projects/ProjectTimelineChangeHistory';

interface ProjectInfoOverviewProps {
  project: Project;
  createdByName?: string;
}

function SectionShell({
  title,
  icon: Icon,
  accent = 'blue',
  description,
  action,
  children,
  className,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: 'blue' | 'emerald' | 'violet' | 'amber' | 'slate';
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const accents = {
    blue: 'from-blue-500 to-cyan-600',
    emerald: 'from-emerald-500 to-teal-600',
    violet: 'from-violet-500 to-purple-600',
    amber: 'from-amber-500 to-orange-600',
    slate: 'from-slate-500 to-slate-700',
  };

  return (
    <section
      className={cn(
        'relative overflow-hidden rounded-2xl border border-gray-200/60 dark:border-gray-800/60 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm',
        className
      )}
    >
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-gray-50/40 via-transparent to-blue-50/20 dark:from-gray-800/20 dark:to-blue-950/10" />
      <div className="relative p-4 sm:p-5 lg:p-6">
        <div className="flex items-start justify-between gap-3 mb-4 sm:mb-5">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={cn(
                'flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl bg-gradient-to-br shadow-md shrink-0',
                accents[accent]
              )}
            >
              <Icon className="h-4 w-4 sm:h-5 sm:w-5 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-white">
                {title}
              </h3>
              {description ? (
                <p className="mt-0.5 text-xs sm:text-sm text-muted-foreground leading-snug">
                  {description}
                </p>
              ) : null}
            </div>
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
        {children}
      </div>
    </section>
  );
}

function OverviewDetailCard({
  title,
  value,
  hint,
  icon: Icon,
  gradient,
  chip,
  valueClass,
}: {
  title: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  gradient: string;
  chip: string;
  valueClass: string;
}) {
  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-2xl border bg-gradient-to-br p-3.5 sm:p-5 shadow-sm min-w-0',
        chip
      )}
    >
      <div className="flex items-start justify-between gap-2 mb-3 min-w-0">
        <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide sm:tracking-wider text-gray-500 dark:text-gray-400 leading-snug break-words min-w-0 flex-1 pr-1">
          {title}
        </span>
        <div
          className={cn(
            'p-1.5 sm:p-2 rounded-xl bg-gradient-to-br text-white shadow-md shrink-0',
            gradient
          )}
        >
          <Icon className="h-3.5 w-3.5" />
        </div>
      </div>
      <p
        className={cn(
          'text-xl sm:text-2xl font-bold tabular-nums tracking-tight break-words',
          valueClass
        )}
      >
        {value}
      </p>
      <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2 break-words font-medium min-h-[1.25rem]">
        {hint}
      </p>
    </div>
  );
}

function DetailField({
  label,
  value,
  icon: Icon,
  empty = '—',
}: {
  label: string;
  value?: string | null;
  icon?: React.ComponentType<{ className?: string }>;
  empty?: string;
}) {
  const display = value?.trim() || empty;
  const isEmpty = !value?.trim() || display === empty;

  return (
    <div className="min-w-0">
      <p className="text-[10px] sm:text-xs font-medium text-muted-foreground mb-1">{label}</p>
      <div className="flex items-start gap-2 min-w-0">
        {Icon && (
          <Icon
            className={cn(
              'h-3.5 w-3.5 sm:h-4 sm:w-4 mt-0.5 shrink-0',
              isEmpty ? 'text-muted-foreground/50' : 'text-blue-500 dark:text-blue-400'
            )}
          />
        )}
        <p
          className={cn(
            'text-sm font-medium break-words',
            isEmpty ? 'text-muted-foreground italic' : 'text-gray-900 dark:text-gray-100'
          )}
        >
          {display}
        </p>
      </div>
    </div>
  );
}

type TeamMemberChip = {
  id: string;
  username: string;
  avatar?: string | null;
};

function TeamRoleMembers({
  label,
  members,
  emptyLabel,
  onMemberClick,
}: {
  label: string;
  members: TeamMemberChip[];
  emptyLabel: string;
  /** Why: Admin / Super Admin open user detail; other roles keep chips non-interactive. */
  onMemberClick?: (member: TeamMemberChip) => void;
}) {
  return (
    <div className="space-y-2 min-w-0">
      <p className="text-[10px] sm:text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      {members.length === 0 ? (
        <p className="text-sm text-muted-foreground italic">{emptyLabel}</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {members.map((member) => {
            const chipClass = cn(
              'flex items-center gap-3 min-w-0 rounded-xl border border-border/60 bg-muted/15 px-3 py-2.5 text-left w-full',
              onMemberClick &&
                'cursor-pointer transition-colors hover:border-emerald-300/80 hover:bg-emerald-50/50 dark:hover:border-emerald-700/60 dark:hover:bg-emerald-950/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40'
            );
            const avatar = (
              <>
                <UserAvatar
                  name={member.username}
                  avatar={member.avatar}
                  size="sm"
                  alt={`${member.username} profile photo`}
                />
                <p className="min-w-0 flex-1 text-sm font-medium text-foreground truncate">
                  {member.username}
                </p>
              </>
            );

            if (onMemberClick) {
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => onMemberClick(member)}
                  className={chipClass}
                  aria-label={`View ${member.username} profile`}
                >
                  {avatar}
                </button>
              );
            }

            return (
              <div key={member.id} className={chipClass}>
                {avatar}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function StatusStatPill({
  status,
  value,
  completedAt,
}: {
  status: Project['status'];
  value: string;
  completedAt?: string | null;
}) {
  const isClosed = status === 'completed' || status === 'release_ready';
  const completedLabel =
    isClosed && completedAt ? formatProjectDateTime(completedAt) : null;

  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-2xl border bg-gradient-to-br p-3.5 sm:p-5 shadow-sm min-w-0',
        isClosed
          ? 'from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30 border-emerald-200 dark:border-emerald-800'
          : 'from-sky-50 to-blue-50 dark:from-sky-950/30 dark:to-blue-950/30 border-sky-200 dark:border-sky-800'
      )}
    >
      <div className="flex items-start justify-between gap-2 mb-3 min-w-0">
        <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide sm:tracking-wider text-gray-500 dark:text-gray-400 leading-snug break-words min-w-0 flex-1 pr-1">
          Status
        </span>
        <div
          className={cn(
            'p-1.5 sm:p-2 rounded-xl bg-gradient-to-br text-white shadow-md shrink-0',
            isClosed ? 'from-emerald-500 to-teal-600' : 'from-sky-500 to-blue-600'
          )}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
        </div>
      </div>
      <span
        className={cn(
          'inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm font-semibold capitalize break-words',
          projectStatusBadgeClass(status)
        )}
      >
        {isClosed ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden /> : null}
        <span className="min-w-0 break-words">{value}</span>
      </span>
      <p className="text-xs text-muted-foreground mt-2 line-clamp-2 font-medium min-h-[1.25rem]">
        {completedLabel ? `Completed ${completedLabel}` : 'Current project status'}
      </p>
    </div>
  );
}

function DeadlineStatPill({
  deadline,
  status,
  isAmc = false,
}: {
  deadline?: string | null;
  status: Project['status'];
  isAmc?: boolean;
}) {
  const reminder = getDeadlineTimerReminder(deadline, status, { isAmc });
  const dateLabel = formatProjectDate(deadline);
  const chip =
    reminder.tone === 'overdue'
      ? 'from-red-50 to-orange-50 dark:from-red-950/30 dark:to-orange-950/30 border-red-200 dark:border-red-800'
      : reminder.tone === 'today' || reminder.tone === 'soon'
        ? 'from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 border-amber-200 dark:border-amber-800'
        : reminder.tone === 'done'
          ? 'from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30 border-emerald-200 dark:border-emerald-800'
          : 'from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 border-blue-200 dark:border-blue-800';
  const gradient =
    reminder.tone === 'overdue'
      ? 'from-red-500 to-orange-600'
      : reminder.tone === 'today' || reminder.tone === 'soon'
        ? 'from-amber-500 to-orange-600'
        : reminder.tone === 'done'
          ? 'from-emerald-500 to-teal-600'
          : 'from-blue-500 to-indigo-600';
  const valueClass =
    reminder.tone === 'overdue'
      ? 'text-red-700 dark:text-red-300'
      : reminder.tone === 'today' || reminder.tone === 'soon'
        ? 'text-amber-700 dark:text-amber-300'
        : reminder.tone === 'done'
          ? 'text-emerald-700 dark:text-emerald-300'
          : 'text-blue-700 dark:text-blue-300';

  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-2xl border bg-gradient-to-br p-3.5 sm:p-5 shadow-sm min-w-0',
        chip
      )}
    >
      <div className="flex items-start justify-between gap-2 mb-3 min-w-0">
        <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide sm:tracking-wider text-gray-500 dark:text-gray-400 leading-snug break-words min-w-0 flex-1 pr-1">
          Deadline
        </span>
        <div
          className={cn(
            'p-1.5 sm:p-2 rounded-xl bg-gradient-to-br text-white shadow-md shrink-0',
            gradient
          )}
        >
          <CalendarClock className="h-3.5 w-3.5" />
        </div>
      </div>
      <p className={cn('text-xl sm:text-2xl font-bold tracking-tight break-words', valueClass)}>
        {dateLabel}
      </p>
      <p
        className={cn(
          'mt-1.5 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] sm:text-xs font-semibold',
          deadlineTimerToneClass(reminder.tone)
        )}
      >
        <Timer className="h-3 w-3 shrink-0" aria-hidden />
        {reminder.label}
      </p>
    </div>
  );
}

type TimelineField = {
  label: string;
  value: string;
  fieldKey?: string;
  deadlineHint?: string;
  deadlineTone?: ReturnType<typeof getDeadlineTimerReminder>['tone'];
  lastChange?: { username: string; changedAt: string } | null;
};

function TimelineItem({
  label,
  value,
  deadlineHint,
  deadlineTone,
  lastChange,
}: TimelineField) {
  const isUnset = value === 'Not set';
  const isDeadline = label === 'Deadline' && deadlineHint;

  return (
    <div className="flex items-start gap-3 min-w-0">
      <div
        className={cn(
          'mt-1.5 h-2 w-2 rounded-full shrink-0',
          isDeadline && deadlineTone === 'overdue'
            ? 'bg-red-500'
            : isDeadline && (deadlineTone === 'today' || deadlineTone === 'soon')
              ? 'bg-amber-500'
              : isDeadline && deadlineTone === 'done'
                ? 'bg-emerald-500'
                : isUnset
                  ? 'bg-gray-300 dark:bg-gray-600'
                  : 'bg-emerald-500'
        )}
      />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-[10px] sm:text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p
          className={cn(
            'text-sm font-semibold break-words',
            isUnset ? 'text-muted-foreground italic font-medium' : 'text-gray-900 dark:text-white'
          )}
        >
          {value}
        </p>
        {isDeadline && deadlineHint ? (
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
              deadlineTimerToneClass(deadlineTone ?? 'none')
            )}
          >
            <Timer className="h-3 w-3 shrink-0" aria-hidden />
            {deadlineHint}
          </span>
        ) : null}
        {lastChange ? (
          <p className="text-[11px] text-muted-foreground leading-snug">
            Last changed by {lastChange.username} · {formatProjectDateTime(lastChange.changedAt)}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function TimelinePhaseCard({
  title,
  hint,
  items,
  tone,
}: {
  title: string;
  hint: string;
  items: TimelineField[];
  tone: 'sky' | 'violet' | 'emerald';
}) {
  const setCount = items.filter((item) => item.value !== 'Not set').length;
  const toneClass =
    tone === 'violet'
      ? 'border-violet-200/70 dark:border-violet-800/50 bg-violet-50/30 dark:bg-violet-950/15'
      : tone === 'emerald'
        ? 'border-emerald-200/70 dark:border-emerald-800/50 bg-emerald-50/30 dark:bg-emerald-950/15'
        : 'border-sky-200/70 dark:border-sky-800/50 bg-sky-50/30 dark:bg-sky-950/15';

  return (
    <div className={cn('rounded-2xl border p-4 sm:p-5 min-w-0 space-y-4', toneClass)}>
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5">{hint}</p>
        </div>
        <span className="shrink-0 rounded-xl border border-border/60 bg-background/70 px-2 py-1 text-[11px] font-semibold tabular-nums text-muted-foreground">
          {setCount}/{items.length}
        </span>
      </div>
      <div className="flex flex-col gap-4">
        {items.map((item) => (
          <TimelineItem key={item.label} {...item} />
        ))}
      </div>
    </div>
  );
}

function renderDescription(text?: string) {
  const content = text?.trim();
  if (!content) {
    return (
      <p className="text-sm text-muted-foreground italic">No description provided.</p>
    );
  }

  const urlMatch = content.match(/^https?:\/\/\S+$/i);
  if (urlMatch) {
    return (
      <a
        href={content}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 break-all"
      >
        {content}
        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
      </a>
    );
  }

  return (
    <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300 whitespace-pre-wrap break-words">
      {content}
    </p>
  );
}

function isFilled(value?: string | null): boolean {
  return Boolean(value?.trim());
}

function LinkOrText({
  label,
  value,
  hint,
  dotClass,
}: {
  label: string;
  value?: string | null;
  hint?: string;
  dotClass?: string;
}) {
  const content = value?.trim();
  return (
    <div className="min-w-0 rounded-xl border border-border/50 bg-muted/10 px-3 py-2.5 sm:px-3.5 sm:py-3">
      <div className="space-y-0.5 mb-1.5">
        <p className="text-[10px] sm:text-xs font-semibold text-foreground flex items-center gap-1.5">
          {dotClass ? (
            <span className={cn('h-1.5 w-1.5 rounded-full bg-gradient-to-r shrink-0', dotClass)} />
          ) : null}
          {label}
        </p>
        {hint ? <p className="text-[10px] text-muted-foreground pl-3">{hint}</p> : null}
      </div>
      {content ? (
        /^https?:\/\//i.test(content) ? (
          <a
            href={content}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-start gap-1.5 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400 break-all"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            {content}
          </a>
        ) : (
          <p className="text-sm font-medium text-gray-900 dark:text-white break-all">{content}</p>
        )
      ) : (
        <p className="text-sm text-muted-foreground italic">Not set</p>
      )}
    </div>
  );
}

function OpsCoverageChip({
  label,
  filled,
  total,
}: {
  label: string;
  filled: number;
  total: number;
}) {
  const complete = total > 0 && filled >= total;
  const partial = filled > 0 && !complete;
  return (
    <div
      className={cn(
        'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold tabular-nums',
        complete
          ? 'border-emerald-200/80 bg-emerald-50 text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/30 dark:text-emerald-200'
          : partial
            ? 'border-amber-200/80 bg-amber-50 text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/30 dark:text-amber-200'
            : 'border-border/60 bg-muted/30 text-muted-foreground'
      )}
    >
      {complete ? (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
      ) : (
        <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70 shrink-0" aria-hidden />
      )}
      <span>{label}</span>
      <span className="opacity-80">
        {filled}/{total}
      </span>
    </div>
  );
}

function OpsColumn({
  title,
  hint,
  icon: Icon,
  accentClass,
  children,
}: {
  title: string;
  hint: string;
  icon: LucideIcon;
  accentClass: string;
  children: React.ReactNode;
}) {
  return (
    <div className="col-span-12 lg:col-span-4 min-w-0 rounded-2xl border border-border/50 bg-muted/5 p-3 sm:p-4 space-y-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <div
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm',
            accentClass
          )}
        >
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">{hint}</p>
        </div>
      </div>
      <div className="flex flex-col gap-2.5">{children}</div>
    </div>
  );
}

type AssetSlotView = {
  title: string;
  hint: string;
  category: ProjectCategory;
  folder: string;
  slotKey?: string;
};

const CATEGORY_SLOT_VIEWS: Partial<Record<ProjectCategory, AssetSlotView[]>> = {
  WEB: [
    { title: '.env', hint: 'Environment variables', category: 'WEB', folder: 'config', slotKey: 'web_env' },
    { title: 'JSON config', hint: 'package.json / firebase config', category: 'WEB', folder: 'config', slotKey: 'web_json' },
    { title: 'README', hint: 'readme.md or README.txt', category: 'WEB', folder: 'docs', slotKey: 'web_readme' },
  ],
  PWA: [
    { title: 'manifest.json', hint: 'Web app manifest', category: 'PWA', folder: 'pwa', slotKey: 'pwa_manifest' },
    { title: 'Service worker', hint: 'sw.js / service-worker.js', category: 'PWA', folder: 'pwa', slotKey: 'pwa_sw' },
    { title: 'Icons', hint: 'Icon pack or zip', category: 'PWA', folder: 'icons' },
  ],
  APP: [
    { title: 'App files', hint: 'local.properties, google-services.json', category: 'APP', folder: 'app_files' },
    { title: 'Key store', hint: 'Signing configs', category: 'APP', folder: 'key_store' },
    { title: 'Android builds', hint: '.apk / .aab', category: 'APP', folder: 'builds', slotKey: 'android_builds' },
    { title: 'Mac / iOS IPA', hint: '.ipa package', category: 'APP', folder: 'builds', slotKey: 'mac_ipa' },
  ],
  SEO: [
    { title: 'robots.txt', hint: 'Crawl directives', category: 'SEO', folder: 'seo', slotKey: 'seo_robots' },
    { title: 'sitemap.xml', hint: 'XML sitemap', category: 'SEO', folder: 'seo', slotKey: 'seo_sitemap' },
    { title: 'Keywords', hint: 'CSV / XLSX sheet', category: 'SEO', folder: 'seo', slotKey: 'seo_keywords' },
    { title: 'SEO notes', hint: 'md / txt brief', category: 'SEO', folder: 'seo', slotKey: 'seo_notes' },
  ],
  CREATIVE: [
    { title: 'Brand / creative', hint: 'Images, PDF, design exports', category: 'CREATIVE', folder: 'creative' },
  ],
};

function matchesSlotFile(fileName: string, slotKey?: string): boolean {
  if (!slotKey) return true;
  const n = fileName.toLowerCase();
  if (slotKey === 'web_env') return n === '.env' || n.startsWith('.env.') || n.endsWith('.env');
  if (slotKey === 'web_json') return n.endsWith('.json');
  if (slotKey === 'web_readme') {
    return n === 'readme' || n === 'readme.md' || n === 'readme.txt' || n.startsWith('readme.');
  }
  if (slotKey === 'mac_ipa') return n.endsWith('.ipa');
  if (slotKey === 'android_builds') return !n.endsWith('.ipa');
  if (slotKey === 'pwa_manifest') return n.includes('manifest') || n.endsWith('.json');
  if (slotKey === 'pwa_sw') return n.includes('sw') || n.includes('service-worker') || n.endsWith('.js');
  return true;
}

function AssetSlotCard({
  slot,
  link,
  files,
  role,
  projectId,
}: {
  slot: AssetSlotView;
  link?: string;
  files: ProjectAttachment[];
  role: string;
  projectId: string;
}) {
  const navigate = useNavigate();
  const hasLink = hasValidAssetLink(link);
  const hasFiles = files.length > 0;

  return (
    <div className="rounded-xl border border-border/60 bg-background/70 p-3 sm:p-3.5 space-y-2.5 min-w-0">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-foreground">{slot.title}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{slot.hint}</p>
      </div>
      {hasLink ? (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400 break-all"
        >
          <Link2 className="h-3.5 w-3.5 shrink-0" />
          Open linked resource
        </a>
      ) : null}
      {hasFiles ? (
        <div className="flex flex-col gap-1.5">
          {files.map((att) => (
            <button
              key={att.id}
              type="button"
              onClick={() =>
                navigate(
                  buildDocumentPreviewPagePath(role, {
                    filePath: att.file_path,
                    fileName: att.file_name,
                    returnTo: `/${role}/projects/${projectId}`,
                  })
                )
              }
              className="flex w-full items-center gap-2 rounded-lg border border-border/50 bg-muted/20 px-2.5 py-2 text-left text-xs font-medium hover:border-blue-300 hover:bg-blue-50/40 dark:hover:border-blue-700 dark:hover:bg-blue-950/20"
            >
              <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">{att.file_name}</span>
            </button>
          ))}
        </div>
      ) : null}
      {!hasLink && !hasFiles ? (
        <p className="text-xs text-muted-foreground italic">Not linked or uploaded</p>
      ) : null}
    </div>
  );
}

export function ProjectInfoOverview({ project, createdByName }: ProjectInfoOverviewProps) {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const role = currentUser?.role || 'admin';
  const duration = computeProjectDurationDays(project);
  const members = project.members_detail || [];
  const attachments = project.attachments || [];
  const techStack = project.technology_stack
    ? project.technology_stack.split(',').map((s) => s.trim()).filter(Boolean)
    : [];
  const platforms = parseProjectPlatforms(project.platforms);
  const platformLabels = platforms.map(
    (p) => PROJECT_PLATFORM_OPTIONS.find((o) => o.value === p)?.label || p
  );
  const categories = parseProjectCategories(project.project_categories);
  const assetLinks = parseCategoryAssetLinks(project.category_asset_links);
  const appMeta = parseAppPublisherMeta(project.app_publisher_meta);
  const categoryAttachments = attachments.filter((a) => {
    const cat = String(a.category || '').toUpperCase();
    return cat && cat !== 'GENERAL';
  });
  const generalAttachments = attachments.filter((a) => {
    const cat = String(a.category || '').toUpperCase();
    return !cat || cat === 'GENERAL';
  });
  const categoryLabels = categories.map(
    (c) => PROJECT_CATEGORY_OPTIONS.find((o) => o.value === c)?.label || c
  );
  const appMetaRows = [
    ['account', 'Account'],
    ['company_name', 'Company name'],
    ['mail_id', 'Mail Id'],
    ['contact_number', 'Contact number'],
    ['duns_number', 'DUNS Number'],
    ['account_id', 'Account ID'],
    ['play_store_transaction_id', 'Play store transaction ID'],
    ['app_published_name', 'App published name'],
    ['app_package_id', 'Package ID'],
  ] as const;
  const showAppForm = projectShowsAppForm(project);
  const appPublishing = parseAppPublishingForm(project.app_publishing_form);
  const clientId = project.client_id || project.client?.id || null;

  const toChip = (m: (typeof members)[number]): TeamMemberChip => ({
    id: m.user_id,
    username: m.username || 'Unknown',
    avatar: m.avatar ?? null,
  });

  const leads = members.filter((m) => m.role === 'manager').map(toChip);
  const developers = members.filter((m) => m.role === 'developer').map(toChip);
  const testers = members.filter((m) => m.role === 'tester').map(toChip);
  const creators = members.filter((m) => m.role === 'creator').map(toChip);

  /** Why: JWT role stays `admin` for Super Admin; both may open profiles. */
  const canOpenUserProfile = role === 'admin';
  const isAssignedMember = members.some(
    (m) => String(m.user_id) === String(currentUser?.id)
  );
  /** Why: Admins edit everything; assigned CODO developers/testers update delivery setup. */
  const canManageProjectSetup =
    role === 'admin' ||
    ((role === 'developer' || role === 'tester') && isAssignedMember);
  const handleTeamMemberClick = (member: TeamMemberChip) => {
    if (!canOpenUserProfile || !member.id) return;
    navigate(`/${role}/users/${member.id}`);
  };
  const setupUpdateAction = canManageProjectSetup ? (
    <Button asChild size="sm" variant="outline" className="rounded-xl h-9">
      <Link to={`/${role}/projects/${project.id}/edit`}>
        <Pencil className="h-3.5 w-3.5 mr-1.5" />
        Update
      </Link>
    </Button>
  ) : null;

  const slotFilesFor = (slot: AssetSlotView) =>
    categoryAttachments.filter((f) => {
      if (String(f.category || '').toUpperCase() !== slot.category) return false;
      const folderOk = !f.folder || String(f.folder) === slot.folder;
      if (!folderOk) return false;
      return matchesSlotFile(f.file_name, slot.slotKey);
    });

  const statusLabel = getProjectStatusLabel(project.status);
  const isActiveClient = project.client_account_status !== 'inactive';
  const amc = projectIsAmc(project);
  const deadlineReminder = getDeadlineTimerReminder(project.deadline_date, project.status, {
    isAmc: amc,
  });

  const history = project.timeline_history || [];
  const lastFor = (fieldKey: string) => {
    const entry = latestTimelineChange(history, fieldKey);
    return entry
      ? { username: entry.changed_by_username, changedAt: entry.changed_at }
      : null;
  };

  const complianceRequired = isProjectComplianceRequired(project);
  const schedulePhase: TimelineField[] = [
    {
      label: 'Start Date',
      value: formatProjectDateTime(project.start_date),
      fieldKey: 'start_date',
      lastChange: lastFor('start_date'),
    },
    {
      label: 'Deadline',
      value: formatProjectDateTime(project.deadline_date),
      fieldKey: 'deadline_date',
      deadlineHint: project.deadline_date ? deadlineReminder.label : undefined,
      deadlineTone: project.deadline_date ? deadlineReminder.tone : undefined,
      lastChange: lastFor('deadline_date'),
    },
    {
      label: 'Expected Publish',
      value: formatProjectDateTime(project.expected_publish_date),
      fieldKey: 'expected_publish_date',
      lastChange: lastFor('expected_publish_date'),
    },
  ];
  const deliveryPhase: TimelineField[] = [
    {
      label: 'Testing Start',
      value: formatProjectDateTime(project.testing_start_date),
      fieldKey: 'testing_start_date',
      lastChange: lastFor('testing_start_date'),
    },
    {
      label: 'Testing End',
      value: formatProjectDateTime(project.testing_end_date),
      fieldKey: 'testing_end_date',
      lastChange: lastFor('testing_end_date'),
    },
    {
      label: 'Frontend Finish',
      value: formatProjectDateTime(project.frontend_finish_date),
      fieldKey: 'frontend_finish_date',
      lastChange: lastFor('frontend_finish_date'),
    },
    {
      label: 'Backend Finish',
      value: formatProjectDateTime(project.backend_finish_date),
      fieldKey: 'backend_finish_date',
      lastChange: lastFor('backend_finish_date'),
    },
  ];
  const compliancePhase: TimelineField[] = complianceRequired
    ? [
        {
          label: 'Tester Compliance Complete',
          value: formatProjectDateTime(project.tester_compliance_complete_date),
          fieldKey: 'tester_compliance_complete_date',
          lastChange: lastFor('tester_compliance_complete_date'),
        },
        {
          label: 'Developer Compliance Complete',
          value: formatProjectDateTime(project.developer_compliance_complete_date),
          fieldKey: 'developer_compliance_complete_date',
          lastChange: lastFor('developer_compliance_complete_date'),
        },
      ]
    : [];
  const timelineMilestones = [...schedulePhase, ...deliveryPhase, ...compliancePhase];
  const milestonesSet = timelineMilestones.filter((item) => item.value !== 'Not set').length;
  const latestTimelineUpdate = history[0] ?? null;

  const hoursNeededDisplay = formatProjectHoursDisplay(project.estimated_hours);
  const developerHoursDisplay = formatProjectHoursDisplay(project.developer_hours_taken);
  const showHoursNeeded = hoursNeededDisplay !== 'Not set';
  const showDeveloperHours = developerHoursDisplay !== 'Not set';
  const testerHoursDisplay = formatProjectHoursDisplay(project.tester_hours_taken);
  const showTesterHours = testerHoursDisplay !== 'Not set';

  const domainFields = [
    project.frontend_domain,
    project.backend_domain,
    project.vercel_domain,
  ];
  const storeUrlFields = [
    project.app_url_ios,
    project.testflight_url,
    project.app_url_android,
  ];
  const repoFields = [
    project.github_frontend,
    project.github_backend,
    project.github_app,
  ];
  const domainsFilled = domainFields.filter(isFilled).length;
  const storeUrlsFilled = storeUrlFields.filter(isFilled).length;
  const reposFilled = repoFields.filter(isFilled).length;
  const platformsFilled = platforms.length;
  const platformsTotal = PROJECT_PLATFORM_OPTIONS.length;

  const categoryReadiness = categories.map((category) => {
    const slots = CATEGORY_SLOT_VIEWS[category] || [];
    const ready = slots.filter((slot) => {
      const link = assetLinks[assetSlotLinkKey(slot.category, slot.folder, slot.slotKey)];
      return hasValidAssetLink(link) || slotFilesFor(slot).length > 0;
    }).length;
    return {
      category,
      label: PROJECT_CATEGORY_OPTIONS.find((o) => o.value === category)?.label || category,
      ready,
      total: slots.length,
    };
  });
  const assetsReady = categoryReadiness.reduce((sum, row) => sum + row.ready, 0);
  const assetsTotal = categoryReadiness.reduce((sum, row) => sum + row.total, 0);

  const deliveryGaps: string[] = [];
  if (!isFilled(project.frontend_domain)) deliveryGaps.push('Frontend domain');
  if (!isFilled(project.backend_domain)) deliveryGaps.push('Backend domain');
  if (platformsFilled === 0) deliveryGaps.push('Target platforms');
  if (reposFilled === 0) deliveryGaps.push('GitHub repos');
  if (categories.length === 0) deliveryGaps.push('Project categories');
  if (showAppForm && appPublishing.status !== 'submitted') {
    deliveryGaps.push(
      appPublishing.app_name?.trim()
        ? 'App form not submitted'
        : 'App publishing form'
    );
  }

  const complianceSummary = project.compliance;
  const complianceStageLabel = complianceSummary?.pipeline_stage
    ? String(complianceSummary.pipeline_stage).replace(/_/g, ' ')
    : null;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Schedule & effort — Ops-style detailed KPI cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3 px-0.5">
          <h3 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Schedule & effort
          </h3>
        </div>
        <div className="grid gap-3 sm:gap-4 min-w-0 [grid-template-columns:repeat(auto-fill,minmax(10.5rem,1fr))] sm:[grid-template-columns:repeat(auto-fill,minmax(11.5rem,1fr))]">
          <OverviewDetailCard
            title="Start"
            value={formatProjectDate(project.start_date)}
            hint={amc ? 'AMC / engagement start' : 'Project start date'}
            icon={CalendarClock}
            gradient="from-cyan-500 to-sky-600"
            chip="from-cyan-50 to-sky-50 dark:from-cyan-950/30 dark:to-sky-950/30 border-cyan-200 dark:border-cyan-800"
            valueClass="text-cyan-800 dark:text-cyan-200"
          />
          <OverviewDetailCard
            title="Duration"
            value={`${duration} days`}
            hint="Start → deadline (or today)"
            icon={Clock}
            gradient="from-blue-500 to-indigo-600"
            chip="from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 border-blue-200 dark:border-blue-800"
            valueClass="text-blue-700 dark:text-blue-300"
          />
          {showHoursNeeded ? (
            <OverviewDetailCard
              title="Hours needed"
              value={hoursNeededDisplay}
              hint="Estimated project hours"
              icon={Target}
              gradient="from-violet-500 to-purple-600"
              chip="from-violet-50 to-purple-50 dark:from-violet-950/30 dark:to-purple-950/30 border-violet-200 dark:border-violet-800"
              valueClass="text-violet-700 dark:text-violet-300"
            />
          ) : null}
          {showDeveloperHours ? (
            <OverviewDetailCard
              title="Dev hours"
              value={developerHoursDisplay}
              hint="Developer hours taken"
              icon={Hourglass}
              gradient="from-indigo-500 to-sky-600"
              chip="from-indigo-50 to-sky-50 dark:from-indigo-950/30 dark:to-sky-950/30 border-indigo-200 dark:border-indigo-800"
              valueClass="text-indigo-700 dark:text-indigo-300"
            />
          ) : null}
          {showTesterHours ? (
            <OverviewDetailCard
              title="Tester hours"
              value={testerHoursDisplay}
              hint="Tester hours taken"
              icon={Hourglass}
              gradient="from-fuchsia-500 to-pink-600"
              chip="from-fuchsia-50 to-pink-50 dark:from-fuchsia-950/30 dark:to-pink-950/30 border-fuchsia-200 dark:border-fuchsia-800"
              valueClass="text-fuchsia-700 dark:text-fuchsia-300"
            />
          ) : null}
          <StatusStatPill
            status={project.status}
            value={statusLabel}
            completedAt={
              project.completed_at ||
              ((project.status === 'completed' || project.status === 'release_ready')
                ? project.updated_at || project.created_at
                : null)
            }
          />
          <DeadlineStatPill
            deadline={project.deadline_date}
            status={project.status}
            isAmc={amc}
          />
          <OverviewDetailCard
            title="Expected publish"
            value={formatProjectDate(project.expected_publish_date)}
            hint={amc ? 'Renewal / publish target' : 'Target go-live date'}
            icon={Rocket}
            gradient="from-amber-500 to-orange-600"
            chip="from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 border-amber-200 dark:border-amber-800"
            valueClass="text-amber-800 dark:text-amber-200"
          />
          <OverviewDetailCard
            title="Created"
            value={formatProjectDate(project.created_at)}
            hint="Project created date"
            icon={Calendar}
            gradient="from-slate-500 to-gray-700"
            chip="from-slate-50 to-gray-50 dark:from-slate-950/30 dark:to-gray-950/30 border-slate-200 dark:border-slate-800"
            valueClass="text-slate-700 dark:text-slate-200"
          />
          <OverviewDetailCard
            title="Created by"
            value={createdByName || 'System'}
            hint="Project owner / creator"
            icon={UserCircle}
            gradient="from-emerald-500 to-teal-600"
            chip="from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30 border-emerald-200 dark:border-emerald-800"
            valueClass="text-emerald-700 dark:text-emerald-300"
          />
        </div>
      </section>

      {deadlineReminder.tone === 'overdue' && (
        <div className="rounded-xl border border-red-300/80 bg-gradient-to-r from-red-50/90 to-orange-50/70 px-4 py-3 dark:border-red-800/60 dark:from-red-950/40 dark:to-orange-950/30">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-700 dark:text-red-300">
              <Timer className="h-4 w-4" aria-hidden />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-red-800 dark:text-red-200">
                {amc ? 'AMC agreement expired' : 'Deadline delayed'}
              </p>
              <p className="text-xs sm:text-sm text-red-700/90 dark:text-red-300/90 mt-0.5">
                {deadlineReminder.label}.{' '}
                {amc
                  ? 'Renew the AMC end date — project stays Ongoing for bugs and updates.'
                  : 'Review timeline and update stakeholders.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Description — full width */}
      <SectionShell title="About Project" icon={FileText} accent="blue">
        {renderDescription(project.description)}
      </SectionShell>

      {/* Two-column dashboard on large screens */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-6">
        <SectionShell title="Client Details" icon={Building2} accent="violet">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-xs font-medium text-muted-foreground mb-1">Client</p>
              <div className="flex items-start gap-2 min-w-0">
                <Building2
                  className={cn(
                    'h-3.5 w-3.5 sm:h-4 sm:w-4 mt-0.5 shrink-0',
                    project.client_name?.trim()
                      ? 'text-blue-500 dark:text-blue-400'
                      : 'text-muted-foreground/50'
                  )}
                />
                {clientId && project.client_name?.trim() ? (
                  <Link
                    to={`/${role}/clients/${clientId}`}
                    className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400 break-words"
                  >
                    {project.client_name}
                  </Link>
                ) : (
                  <p
                    className={cn(
                      'text-sm font-medium break-words',
                      project.client_name?.trim()
                        ? 'text-gray-900 dark:text-gray-100'
                        : 'text-muted-foreground italic'
                    )}
                  >
                    {project.client_name?.trim() || '—'}
                  </p>
                )}
              </div>
            </div>
            <DetailField
              label="Location"
              value={project.client_location}
              icon={MapPin}
              empty="Not provided"
            />
            <DetailField
              label="Primary Contact"
              value={project.client_contact_name}
              icon={UserCircle}
            />
            <DetailField label="Email" value={project.client_email} icon={Mail} />
            <DetailField label="Phone" value={project.client_phone} icon={Phone} />
            <div>
              <p className="text-[10px] sm:text-xs font-medium text-muted-foreground mb-2">
                Account Status
              </p>
              <Badge
                variant="outline"
                className={cn(
                  'text-xs font-semibold',
                  isActiveClient
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border-gray-300 bg-gray-100 text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400'
                )}
              >
                {isActiveClient ? 'Active' : 'Inactive'}
              </Badge>
            </div>
          </div>
        </SectionShell>

        <SectionShell title="Team Allocation" icon={Users} accent="emerald">
          <div className="flex flex-col gap-4 sm:gap-5 min-w-0">
            <TeamRoleMembers
              label="Project Lead"
              members={leads}
              emptyLabel="Not assigned"
              onMemberClick={canOpenUserProfile ? handleTeamMemberClick : undefined}
            />
            <TeamRoleMembers
              label="Developers"
              members={developers}
              emptyLabel="Not assigned"
              onMemberClick={canOpenUserProfile ? handleTeamMemberClick : undefined}
            />
            <TeamRoleMembers
              label="QA & Testing"
              members={testers}
              emptyLabel="Not assigned"
              onMemberClick={canOpenUserProfile ? handleTeamMemberClick : undefined}
            />
            <TeamRoleMembers
              label="Creators"
              members={creators}
              emptyLabel="Not assigned"
              onMemberClick={canOpenUserProfile ? handleTeamMemberClick : undefined}
            />
          </div>
        </SectionShell>
      </div>

      <ProjectWorkActivityOverview projectId={project.id} />

      <div className="flex flex-col gap-4 sm:gap-6">
        <SectionShell
          title="Technology Stack"
          description="Languages, frameworks, and tools used across this project"
          icon={Layers}
          accent="amber"
          action={setupUpdateAction}
        >
          <div className="flex flex-col gap-5">
            {categoryLabels.length > 0 ? (
              <div>
                <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Categories
                </p>
                <div className="flex flex-wrap gap-2">
                  {categoryLabels.map((label) => (
                    <Badge
                      key={label}
                      variant="secondary"
                      className="rounded-lg px-2.5 py-1 text-xs font-medium"
                    >
                      {label}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}
            {techStack.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {techStack.map((item) => (
                  <Badge
                    key={item}
                    variant="secondary"
                    className="rounded-lg px-2.5 py-1 text-xs font-medium bg-amber-50 text-amber-900 border border-amber-200/80 dark:bg-amber-950/30 dark:text-amber-200 dark:border-amber-800/60"
                  >
                    {item}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground italic">Not specified</p>
            )}
            <div className="border-t border-border/40 pt-4 space-y-2">
              <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-blue-500 to-indigo-600" />
                Reference Sites / Themes
              </p>
              {renderDescription(project.reference_sites_or_themes)}
            </div>
          </div>
        </SectionShell>

        <SectionShell
          title="Project Timeline"
          description="Milestones by phase — schedule, delivery, compliance, and who changed what"
          icon={Calendar}
          accent="blue"
        >
          <div className="space-y-5 min-w-0">
            <div className="grid grid-cols-12 gap-3 sm:gap-4">
              <div className="col-span-6 sm:col-span-3 rounded-2xl border border-sky-200/70 dark:border-sky-800/50 bg-sky-50/40 dark:bg-sky-950/20 p-3.5 sm:p-4 min-w-0">
                <p className="text-[10px] sm:text-[11px] uppercase tracking-wider text-sky-800/80 dark:text-sky-200/80 font-medium">
                  Duration
                </p>
                <p className="text-xl sm:text-2xl font-bold tabular-nums mt-1 text-sky-800 dark:text-sky-200">
                  {duration}
                  <span className="text-sm font-semibold ml-1">days</span>
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">Start → deadline (or today)</p>
              </div>
              <div className="col-span-6 sm:col-span-3 rounded-2xl border border-amber-200/70 dark:border-amber-800/50 bg-amber-50/40 dark:bg-amber-950/20 p-3.5 sm:p-4 min-w-0">
                <p className="text-[10px] sm:text-[11px] uppercase tracking-wider text-amber-800/80 dark:text-amber-200/80 font-medium">
                  Deadline
                </p>
                <p className="text-sm sm:text-base font-bold mt-1.5 break-words text-amber-900 dark:text-amber-100">
                  {formatProjectDate(project.deadline_date)}
                </p>
                <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">
                  {project.deadline_date ? deadlineReminder.label : 'No deadline set'}
                </p>
              </div>
              <div className="col-span-6 sm:col-span-3 rounded-2xl border border-emerald-200/70 dark:border-emerald-800/50 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 sm:p-4 min-w-0">
                <p className="text-[10px] sm:text-[11px] uppercase tracking-wider text-emerald-800/80 dark:text-emerald-200/80 font-medium">
                  Milestones set
                </p>
                <p className="text-xl sm:text-2xl font-bold tabular-nums mt-1 text-emerald-800 dark:text-emerald-200">
                  {milestonesSet}
                  <span className="text-sm font-semibold text-muted-foreground ml-1">
                    / {timelineMilestones.length}
                  </span>
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">Dates filled across phases</p>
              </div>
              <div className="col-span-6 sm:col-span-3 rounded-2xl border border-violet-200/70 dark:border-violet-800/50 bg-violet-50/40 dark:bg-violet-950/20 p-3.5 sm:p-4 min-w-0">
                <p className="text-[10px] sm:text-[11px] uppercase tracking-wider text-violet-800/80 dark:text-violet-200/80 font-medium">
                  Timeline updates
                </p>
                <p className="text-xl sm:text-2xl font-bold tabular-nums mt-1 text-violet-800 dark:text-violet-200">
                  {history.length}
                </p>
                <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">
                  {latestTimelineUpdate
                    ? `Latest: ${latestTimelineUpdate.field_label}`
                    : 'No reschedules yet'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-12 gap-3 sm:gap-4">
              <div className={cn('col-span-12', complianceRequired ? 'lg:col-span-4' : 'lg:col-span-6')}>
                <TimelinePhaseCard
                  title="Schedule"
                  hint="Start, deadline, and publish target"
                  items={schedulePhase}
                  tone="sky"
                />
              </div>
              <div className={cn('col-span-12', complianceRequired ? 'lg:col-span-4' : 'lg:col-span-6')}>
                <TimelinePhaseCard
                  title="Delivery"
                  hint="Testing window and build finish dates"
                  items={deliveryPhase}
                  tone="violet"
                />
              </div>
              {complianceRequired ? (
                <div className="col-span-12 lg:col-span-4">
                  <TimelinePhaseCard
                    title="Compliance"
                    hint="Tester and developer compliance complete"
                    items={compliancePhase}
                    tone="emerald"
                  />
                </div>
              ) : null}
            </div>

            <div className="border-t border-border/40 pt-4 sm:pt-5">
              <ProjectTimelineChangeHistory history={history} />
            </div>
          </div>
        </SectionShell>
      </div>

      {role === 'admin' && (
        <SectionShell title="Deadline reminders" icon={BellRing} accent="amber">
          <ProjectDeadlineReminders projectId={project.id} isAdmin />
        </SectionShell>
      )}

      <SectionShell
        title="Delivery endpoints"
        description="Domains, store URLs, repos, and readiness — everything ops needs in one glance"
        icon={Globe}
        accent="blue"
        action={setupUpdateAction}
      >
        <div className="space-y-4 sm:space-y-5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className={cn('rounded-xl text-xs font-semibold capitalize', projectStatusBadgeClass(project.status))}
            >
              {statusLabel}
            </Badge>
            {amc ? (
              <Badge
                variant="outline"
                className="rounded-xl text-xs font-semibold border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-800/50 dark:bg-cyan-950/40 dark:text-cyan-200"
              >
                AMC
              </Badge>
            ) : null}
            <Badge
              variant="outline"
              className={cn(
                'rounded-xl text-xs font-semibold',
                complianceRequired
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'border-border/60 bg-muted/40 text-muted-foreground'
              )}
            >
              <ShieldCheck className="h-3 w-3 mr-1" aria-hidden />
              {complianceRequired
                ? complianceStageLabel
                  ? `CODO · ${complianceStageLabel}`
                  : 'CODO required'
                : 'CODO not required'}
            </Badge>
            {showAppForm ? (
              <Badge
                variant="outline"
                className={cn(
                  'rounded-xl text-xs font-semibold',
                  appPublishing.status === 'submitted'
                    ? 'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800/50 dark:bg-violet-950/40 dark:text-violet-200'
                    : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-200'
                )}
              >
                App form · {appPublishing.status === 'submitted' ? 'Submitted' : 'Draft'}
              </Badge>
            ) : null}
            {categoryLabels.length > 0 ? (
              categoryLabels.map((label) => (
                <Badge key={label} variant="secondary" className="rounded-xl text-xs font-medium">
                  {label}
                </Badge>
              ))
            ) : (
              <Badge variant="outline" className="rounded-xl text-xs text-muted-foreground italic">
                Categories not set
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <OpsCoverageChip label="Domains" filled={domainsFilled} total={3} />
            <OpsCoverageChip label="Platforms" filled={platformsFilled} total={platformsTotal} />
            <OpsCoverageChip label="Store URLs" filled={storeUrlsFilled} total={3} />
            <OpsCoverageChip label="Repos" filled={reposFilled} total={3} />
            {assetsTotal > 0 ? (
              <OpsCoverageChip label="Assets" filled={assetsReady} total={assetsTotal} />
            ) : null}
          </div>

          {deliveryGaps.length > 0 ? (
            <div className="rounded-xl border border-amber-200/70 bg-amber-50/50 px-3 py-2.5 dark:border-amber-800/40 dark:bg-amber-950/20">
              <p className="text-[11px] sm:text-xs font-semibold text-amber-900 dark:text-amber-100">
                Still needed for full delivery setup
              </p>
              <p className="text-[11px] sm:text-xs text-amber-800/90 dark:text-amber-200/90 mt-0.5 break-words">
                {deliveryGaps.slice(0, 5).join(' · ')}
                {deliveryGaps.length > 5 ? ` · +${deliveryGaps.length - 5} more` : ''}
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/50 px-3 py-2.5 dark:border-emerald-800/40 dark:bg-emerald-950/20">
              <p className="text-[11px] sm:text-xs font-semibold text-emerald-900 dark:text-emerald-100 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                Core delivery endpoints look complete
              </p>
            </div>
          )}

          {showAppForm ? (
            <div className="grid grid-cols-12 gap-2 sm:gap-3">
              <div className="col-span-12 sm:col-span-4 rounded-xl border border-border/50 bg-muted/10 px-3 py-2.5 min-w-0">
                <p className="text-[10px] font-semibold text-muted-foreground mb-0.5">App name</p>
                <p
                  className={cn(
                    'text-sm font-medium break-words',
                    appPublishing.app_name?.trim()
                      ? 'text-foreground'
                      : 'text-muted-foreground italic'
                  )}
                >
                  {appPublishing.app_name?.trim() || 'Not set'}
                </p>
              </div>
              <div className="col-span-12 sm:col-span-4 rounded-xl border border-border/50 bg-muted/10 px-3 py-2.5 min-w-0">
                <p className="text-[10px] font-semibold text-muted-foreground mb-0.5">
                  Publish platforms
                </p>
                <p
                  className={cn(
                    'text-sm font-medium capitalize break-words',
                    appPublishing.publish_platforms
                      ? 'text-foreground'
                      : 'text-muted-foreground italic'
                  )}
                >
                  {appPublishing.publish_platforms || 'Not set'}
                </p>
              </div>
              <div className="col-span-12 sm:col-span-4 rounded-xl border border-border/50 bg-muted/10 px-3 py-2.5 min-w-0">
                <p className="text-[10px] font-semibold text-muted-foreground mb-0.5">
                  Reviewer access
                </p>
                <p className="text-sm font-medium text-foreground">
                  {isFilled(appPublishing.login_url) || isFilled(appPublishing.demo_email)
                    ? 'Credentials on file'
                    : 'Not set'}
                </p>
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-12 gap-3 sm:gap-4">
            <OpsColumn
              title="Domains & hosting"
              hint="Public web, API, and Vercel URLs"
              icon={Globe}
              accentClass="from-blue-500 to-cyan-600"
            >
              <LinkOrText
                label="Frontend Domain"
                hint="Public web / SPA domain"
                value={project.frontend_domain}
                dotClass="from-sky-500 to-blue-600"
              />
              <LinkOrText
                label="Backend Domain"
                hint="API / server domain"
                value={project.backend_domain}
                dotClass="from-indigo-500 to-violet-600"
              />
              <LinkOrText
                label="Vercel Domain"
                hint="Vercel preview or production URL"
                value={project.vercel_domain}
                dotClass="from-zinc-500 to-slate-700"
              />
            </OpsColumn>

            <OpsColumn
              title="Platforms & store URLs"
              hint="Target surfaces and install links"
              icon={Smartphone}
              accentClass="from-violet-500 to-purple-600"
            >
              <div className="rounded-xl border border-border/50 bg-muted/10 px-3 py-2.5 sm:px-3.5 sm:py-3">
                <p className="text-[10px] sm:text-xs font-semibold text-foreground mb-2 flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-600" />
                  Target Platforms
                </p>
                {platformLabels.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {platformLabels.map((label) => (
                      <Badge
                        key={label}
                        variant="secondary"
                        className="rounded-lg border border-violet-200/70 bg-violet-50 text-violet-800 dark:border-violet-800/60 dark:bg-violet-950/40 dark:text-violet-200"
                      >
                        <CheckCircle2 className="h-3 w-3 mr-1" />
                        {label}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground italic">Not set</p>
                )}
              </div>
              <LinkOrText
                label="iOS App URL"
                hint="App Store / deep link URL"
                value={project.app_url_ios}
                dotClass="from-blue-500 to-cyan-600"
              />
              <LinkOrText
                label="TestFlight URL"
                hint="https://testflight.apple.com/join/..."
                value={project.testflight_url}
                dotClass="from-sky-500 to-blue-600"
              />
              <LinkOrText
                label="Android App URL"
                hint="Play Store / APK / deep link URL"
                value={project.app_url_android}
                dotClass="from-emerald-500 to-green-600"
              />
            </OpsColumn>

            <OpsColumn
              title="GitHub repositories"
              hint="Frontend, backend, and native app repos"
              icon={Github}
              accentClass="from-slate-500 to-slate-700"
            >
              <LinkOrText
                label="Web Frontend GitHub"
                hint="SPA / hosting repository"
                value={project.github_frontend}
                dotClass="from-sky-500 to-blue-600"
              />
              <LinkOrText
                label="Backend GitHub"
                hint="API / services repository"
                value={project.github_backend}
                dotClass="from-indigo-500 to-violet-600"
              />
              <LinkOrText
                label="App GitHub"
                hint="iOS / Android repository"
                value={project.github_app}
                dotClass="from-violet-500 to-fuchsia-600"
              />
            </OpsColumn>
          </div>
        </div>
      </SectionShell>

      <SectionShell
        title="Category assets"
        description="Type-specific links, files, and publisher metadata for selected categories"
        icon={Layers}
        accent="blue"
        action={setupUpdateAction}
      >
        {categories.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300/80 bg-gray-50/30 py-8 px-4 dark:border-gray-700 dark:bg-gray-800/20">
            <Layers className="h-8 w-8 text-muted-foreground/40 mb-2" />
            <p className="text-sm text-muted-foreground">No categories selected yet</p>
            <p className="text-xs text-muted-foreground mt-1 text-center">
              {canManageProjectSetup
                ? 'Use Update to choose WEB / APP / SEO categories and attach slot assets'
                : 'Categories and slot assets appear here once configured'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4 sm:gap-5">
            {categoryReadiness.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {categoryReadiness.map((row) => (
                  <OpsCoverageChip
                    key={row.category}
                    label={row.label}
                    filled={row.ready}
                    total={row.total}
                  />
                ))}
              </div>
            ) : null}

            {categories.includes('APP') ? (
              <div className="rounded-2xl border border-emerald-200/60 dark:border-emerald-800/40 bg-emerald-50/40 dark:bg-emerald-950/15 p-3 sm:p-4 space-y-3">
                <div>
                  <h4 className="text-sm font-bold text-emerald-800 dark:text-emerald-200">
                    APP publisher details
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Store listing and developer account metadata
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2 sm:gap-3">
                  {appMetaRows.map(([key, label]) => {
                    const value = String(appMeta[key] || '').trim();
                    return (
                      <div
                        key={key}
                        className="rounded-xl border border-border/50 bg-background/70 px-3 py-2.5 min-w-0"
                      >
                        <p className="text-[10px] font-semibold text-muted-foreground mb-0.5">
                          {label}
                        </p>
                        <p
                          className={cn(
                            'text-sm font-medium break-all',
                            value ? 'text-foreground' : 'text-muted-foreground italic'
                          )}
                        >
                          {value || 'Not set'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {categories.map((category) => {
              const slots = CATEGORY_SLOT_VIEWS[category] || [];
              if (slots.length === 0) return null;
              const tone =
                category === 'WEB'
                  ? 'border-sky-200/60 dark:border-sky-800/40 bg-sky-50/40 dark:bg-sky-950/15'
                  : category === 'PWA'
                    ? 'border-violet-200/60 dark:border-violet-800/40 bg-violet-50/40 dark:bg-violet-950/15'
                    : category === 'APP'
                      ? 'border-emerald-200/60 dark:border-emerald-800/40 bg-emerald-50/40 dark:bg-emerald-950/15'
                      : category === 'SEO'
                        ? 'border-amber-200/60 dark:border-amber-800/40 bg-amber-50/40 dark:bg-amber-950/15'
                        : 'border-pink-200/60 dark:border-pink-800/40 bg-pink-50/40 dark:bg-pink-950/15';
              const readiness = categoryReadiness.find((row) => row.category === category);
              return (
                <div
                  key={category}
                  className={cn('rounded-2xl border p-3 sm:p-4 space-y-3', tone)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-foreground">{category} assets</h4>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Linked resources and uploaded files for this category
                      </p>
                    </div>
                    {readiness ? (
                      <span className="text-[11px] font-semibold tabular-nums text-muted-foreground shrink-0">
                        {readiness.ready}/{readiness.total} ready
                      </span>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {slots.map((slot) => (
                      <AssetSlotCard
                        key={`${slot.category}:${slot.folder}:${slot.slotKey || 'root'}`}
                        slot={slot}
                        link={assetLinks[assetSlotLinkKey(slot.category, slot.folder, slot.slotKey)]}
                        files={slotFilesFor(slot)}
                        role={role}
                        projectId={project.id}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionShell>

      <SectionShell
        title="General attachments"
        description="Extra docs not tied to a category slot"
        icon={Paperclip}
        accent="slate"
        action={setupUpdateAction}
      >
        {generalAttachments.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3">
            {generalAttachments.map((att) => (
              <button
                key={att.id}
                type="button"
                onClick={() =>
                  navigate(
                    buildDocumentPreviewPagePath(role, {
                      filePath: att.file_path,
                      fileName: att.file_name,
                      returnTo: `/${role}/projects/${project.id}`,
                    })
                  )
                }
                className="group flex w-full items-center gap-3 rounded-xl border border-gray-200/70 bg-white/60 px-3 py-2.5 text-left transition-all hover:border-blue-300 hover:bg-blue-50/50 dark:border-gray-700/70 dark:bg-gray-800/40 dark:hover:border-blue-700 dark:hover:bg-blue-950/20 sm:px-4 sm:py-3"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-100 group-hover:bg-blue-100 dark:bg-gray-800 dark:group-hover:bg-blue-900/40">
                  <FileText className="h-4 w-4 text-gray-600 group-hover:text-blue-600 dark:text-gray-400 dark:group-hover:text-blue-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-gray-900 dark:text-white">
                    {att.file_name}
                  </p>
                  <p className="text-xs text-muted-foreground">Click to preview</p>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300/80 bg-gray-50/30 py-8 px-4 dark:border-gray-700 dark:bg-gray-800/20">
            <Paperclip className="h-8 w-8 text-muted-foreground/40 mb-2" />
            <p className="text-sm text-muted-foreground">No general attachments yet</p>
            {canManageProjectSetup ? (
              <p className="text-xs text-muted-foreground mt-1">
                Use Update to upload miscellaneous project files
              </p>
            ) : (
              <p className="text-xs text-muted-foreground mt-1">
                Assigned developers and testers can update setup on their projects
              </p>
            )}
          </div>
        )}
      </SectionShell>
    </div>
  );
}
