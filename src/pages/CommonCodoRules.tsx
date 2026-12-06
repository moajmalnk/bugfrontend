import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  CodoAnalyticsPanel,
  computeAnalyticsCompletion,
  type AnalyticsCompletionFilter,
  type AnalyticsHealthFilter,
  type AnalyticsPhaseFilter,
  type AnalyticsRoleFilter,
} from '@/components/codo/CodoAnalyticsPanel';
import { CodoExportPanel } from '@/components/codo/CodoExportPanel';
import { CodoStandardCard } from '@/components/codo/CodoStandardCard';
import { CodoTesterPlaybook } from '@/components/codo/CodoTesterPlaybook';
import { CodoLangToggle } from '@/components/codo/CodoLangToggle';
import { CodoRuleBody } from '@/components/codo/CodoRuleBody';
import { CodoRuleIdePromptButton } from '@/components/codo/CodoRuleIdePromptButton';
import {
  readStoredCodoContentLang,
  writeStoredCodoContentLang,
  type CodoContentLang,
} from '@/lib/codo/codoContentLang';
import {
  developerTrack,
  ruleOnDeveloperTrack,
} from '@/lib/codo/codoDeveloperTrack';
import { parseCodoRuleDescription } from '@/lib/codo/sopRuleExamples';
import { CodoRuleDialog } from '@/components/codo/CodoRuleDialog';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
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
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import { canViewStandards, cn, getEffectiveRole, hasPermissionOrAdmin } from '@/lib/utils';
import { StandardsUnavailable } from '@/components/standards/StandardsUnavailable';
import { isStandardsDeniedError } from '@/lib/standardsErrors';
import { usePermissions } from '@/hooks/usePermissions';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  acknowledgeCodoRule,
  createCodoRule,
  deleteCodoRule,
  listCodoRules,
  updateCodoRule,
  type CodoAckStatus,
  type CodoAckUser,
  type CodoCommonRule,
  type CodoRuleCounts,
  type CodoRulePhase,
} from '@/services/codoRulesService';
import {
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  Code2,
  Download,
  FolderKanban,
  Globe,
  Smartphone,
  Loader2,
  Lock,
  MinusCircle,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserRound,
  UserX,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { format, parseISO, isValid } from 'date-fns';

type TabKey = 'all' | 'web' | 'app' | 'tester' | 'project' | 'analytics' | 'export';

const VALID_TABS: TabKey[] = ['all', 'web', 'app', 'tester', 'project', 'analytics', 'export'];
/** Why: reload must reopen the rule the reader was on, not jump back to rule 1. */
const CODO_FOCUS_PARAM = 'focus';
const CODO_READING_STORAGE = 'codo-reading-rule';

function codoRuleDomId(ruleKey: string): string {
  return `codo-rule-${ruleKey}`;
}

function codoRuleHeading(rule: Pick<CodoCommonRule, 'title' | 'subtitle'>): string {
  const subtitle = rule.subtitle?.trim();
  if (subtitle && /^\s*(Rule|QA Stress)\s+\d+/i.test(subtitle)) {
    return `${subtitle}: ${rule.title}`;
  }
  return rule.title;
}

function readInitialExpandedRuleKey(): string | null {
  try {
    return (
      new URLSearchParams(window.location.search).get(CODO_FOCUS_PARAM) ||
      sessionStorage.getItem(CODO_READING_STORAGE) ||
      null
    );
  } catch {
    return null;
  }
}

const DEVELOPER_TRACK_COPY: Record<
  'web' | 'app',
  { title: string; detail: string }
> = {
  web: {
    title: 'Web Developer',
    detail:
      'Browser, layout, SEO, and SPA rules, plus the shared production standards every developer follows.',
  },
  app: {
    title: 'App Developer',
    detail:
      'Native and in-app WebView rules, plus the shared production standards every developer follows.',
  },
};

const PHASE_META: Record<
  CodoRulePhase,
  { label: string; short: string; icon: typeof Code2; accent: string; badge: string }
> = {
  developer: {
    label: 'Developer',
    short: 'Dev',
    icon: Code2,
    accent: 'from-blue-500 to-indigo-600',
    badge:
      'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/50 dark:text-blue-200 dark:border-blue-800',
  },
  tester: {
    label: 'Tester / QA',
    short: 'QA',
    icon: ShieldCheck,
    accent: 'from-amber-500 to-orange-600',
    badge:
      'bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800',
  },
  project: {
    label: 'Project',
    short: 'Project',
    icon: FolderKanban,
    accent: 'from-violet-500 to-purple-600',
    badge:
      'bg-violet-100 text-violet-900 border-violet-200 dark:bg-violet-950/50 dark:text-violet-200 dark:border-violet-800',
  },
};

const STATUS_META: Record<
  CodoAckStatus,
  { label: string; doneLabel: string; icon: typeof Check; activeClass: string; tone: 'done' | 'pending' | 'doubt' | 'skip' }
> = {
  acknowledged: {
    label: 'Acknowledge',
    doneLabel: 'You acknowledged this',
    icon: Check,
    activeClass: 'bg-cyan-600 hover:bg-cyan-700 text-white border-cyan-600',
    tone: 'done',
  },
  doubt: {
    label: 'Doubt',
    doneLabel: 'Marked as doubt',
    icon: CircleHelp,
    activeClass: 'bg-amber-500 hover:bg-amber-600 text-white border-amber-500',
    tone: 'doubt',
  },
  not_required: {
    label: 'Not Required',
    doneLabel: 'Marked as not required',
    icon: MinusCircle,
    activeClass: 'bg-slate-600 hover:bg-slate-700 text-white border-slate-600',
    tone: 'skip',
  },
};

function userAckStatus(rule: CodoCommonRule): CodoAckStatus | null {
  const a = rule.acknowledgements;
  if (!a) return null;
  if (a.current_user_status === 'acknowledged' || a.current_user_status === 'doubt' || a.current_user_status === 'not_required') {
    return a.current_user_status;
  }
  if (a.current_user_acknowledged) return 'acknowledged';
  return null;
}

function formatAckDateTime(value?: string | null): string | null {
  if (!value) return null;
  const raw = value.includes('T') ? value : value.replace(' ', 'T');
  const d = parseISO(raw);
  if (!isValid(d)) {
    const fallback = new Date(value);
    if (!isValid(fallback)) return null;
    return format(fallback, 'MMM d, yyyy · h:mm a');
  }
  return format(d, 'MMM d, yyyy · h:mm a');
}

function initialsFromUsername(username: string): string {
  const parts = username.replace(/[_-]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return username.slice(0, 2).toUpperCase() || '?';
}

function AckUserRow({
  user,
  tone,
}: {
  user: CodoAckUser;
  tone: 'done' | 'pending' | 'doubt' | 'skip';
}) {
  const when = formatAckDateTime(user.acknowledged_at);
  return (
    <li className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-background/60 transition-colors">
      <Avatar className="h-7 w-7 shrink-0">
        <AvatarFallback
          className={cn(
            'text-[10px] font-semibold',
            tone === 'done' && 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
            tone === 'doubt' && 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
            tone === 'skip' && 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
            tone === 'pending' && 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
          )}
        >
          {initialsFromUsername(user.username)}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium text-foreground">{user.username}</span>
          <span className="shrink-0 rounded-md bg-muted/80 px-1.5 py-0.5 text-[10px] font-medium capitalize text-muted-foreground">
            {user.role}
          </span>
        </div>
        {when ? <p className="text-[10px] text-muted-foreground mt-0.5">{when}</p> : null}
      </div>
    </li>
  );
}

export default function CommonCodoRules() {
  const { currentUser } = useAuth();
  const { hasPermission } = usePermissions(null);
  const role = getEffectiveRole(currentUser || {});
  const canAccess =
    hasPermissionOrAdmin(role, hasPermission, 'CODO_VIEW') ||
    role === 'developer' ||
    role === 'tester';
  const canDelete =
    hasPermissionOrAdmin(role, hasPermission, 'CODO_MANAGE');
  const canViewAckDetails = canDelete;
  /** Analytics tab + advanced filters: admins only. */
  const canViewAnalytics = role === 'admin';

  const [rules, setRules] = useState<CodoCommonRule[]>([]);
  const [counts, setCounts] = useState<CodoRuleCounts>({
    all: 0,
    developer: 0,
    tester: 0,
    project: 0,
  });
  const [loading, setLoading] = useState(true);
  const [serverDenied, setServerDenied] = useState(false);
  const modeAllowsView = canViewStandards(currentUser, 'codo');
  const standardsAvailable = modeAllowsView && !serverDenied;
  const [search, setSearch] = useState('');
  const [phaseFilter, setPhaseFilter] = useState<AnalyticsPhaseFilter>('all');
  const [healthFilter, setHealthFilter] = useState<AnalyticsHealthFilter>('all');
  const [completionFilter, setCompletionFilter] =
    useState<AnalyticsCompletionFilter>('all');
  const [roleFilter, setRoleFilter] = useState<AnalyticsRoleFilter>('all');
  const [myStatusFilter, setMyStatusFilter] = useState<
    'all' | 'pending' | CodoAckStatus
  >('all');
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParamRaw = searchParams.get('tab') || 'all';
  const tabParam = (tabParamRaw === 'developer' ? 'web' : tabParamRaw) as TabKey;
  const initialTab: TabKey =
    VALID_TABS.includes(tabParam) &&
    (tabParam !== 'analytics' || canViewAnalytics)
      ? tabParam
      : 'all';
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'create' | 'edit'>('create');
  const [editing, setEditing] = useState<CodoCommonRule | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CodoCommonRule | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [acknowledgingId, setAcknowledgingId] = useState<number | null>(null);
  const [expandedAck, setExpandedAck] = useState<Record<number, boolean>>({});
  /** Why: accordion — one full rule open at a time so mobile lists stay scannable. */
  const [expandedRuleKey, setExpandedRuleKey] = useState<string | null>(
    readInitialExpandedRuleKey
  );
  const [isDownloadingReport, setIsDownloadingReport] = useState(false);
  const [isMobileTabSelectorOpen, setIsMobileTabSelectorOpen] = useState(false);
  const [contentLang, setContentLang] = useState<CodoContentLang>(() =>
    readStoredCodoContentLang()
  );

  const handleContentLangChange = useCallback((next: CodoContentLang) => {
    setContentLang(next);
    writeStoredCodoContentLang(next);
  }, []);

  const load = useCallback(async () => {
    if (!canAccess || !modeAllowsView) return;
    setLoading(true);
    try {
      const data = await listCodoRules();
      setRules(data.rules);
      setCounts(data.counts);
      setServerDenied(false);
    } catch (e) {
      if (isStandardsDeniedError(e)) {
        setServerDenied(true);
        setRules([]);
        return;
      }
      toast({
        title: 'Failed to load CODO rules',
        description: e instanceof Error ? e.message : 'Please try again',
        variant: 'destructive',
      });
      setRules([]);
    } finally {
      setLoading(false);
    }
  }, [canAccess, modeAllowsView]);

  const handleRespond = async (rule: CodoCommonRule, status: CodoAckStatus) => {
    if (acknowledgingId === rule.id) return;

    const prevAck = rule.acknowledgements;
    const nowIso = new Date().toISOString();
    const prevStatus =
      prevAck?.current_user_status ??
      (prevAck?.current_user_acknowledged ? ('acknowledged' as const) : null);

    // Optimistic UI — mark instantly; sync server in background.
    setRules((prev) =>
      prev.map((r) => {
        if (r.id !== rule.id || !r.acknowledgements) return r;
        const ack = { ...r.acknowledgements };
        const bump = (key: 'acknowledged_count' | 'doubt_count' | 'not_required_count', delta: number) => {
          ack[key] = Math.max(0, (ack[key] ?? 0) + delta);
        };
        if (prevStatus === 'acknowledged') bump('acknowledged_count', -1);
        else if (prevStatus === 'doubt') bump('doubt_count', -1);
        else if (prevStatus === 'not_required') bump('not_required_count', -1);
        else {
          ack.pending_count = Math.max(0, (ack.pending_count ?? 0) - 1);
          ack.responded_count = (ack.responded_count ?? 0) + 1;
        }
        if (status === 'acknowledged') bump('acknowledged_count', 1);
        else if (status === 'doubt') bump('doubt_count', 1);
        else bump('not_required_count', 1);

        ack.current_user_status = status;
        ack.current_user_acknowledged_at = nowIso;
        ack.current_user_acknowledged = status === 'acknowledged';
        ack.current_user_must_acknowledge = false;
        return { ...r, acknowledgements: ack };
      })
    );

    setAcknowledgingId(rule.id);
    try {
      const result = await acknowledgeCodoRule(rule.id, status);
      setRules((prev) =>
        prev.map((r) => {
          if (r.id !== rule.id) return r;
          const server = result.acknowledgements;
          if (!server) return r;
          // Non-admin payloads are lightweight — keep optimistic counts, apply user status.
          const merged = {
            ...(r.acknowledgements || {}),
            ...server,
            current_user_status: server.current_user_status ?? status,
            current_user_acknowledged_at:
              server.current_user_acknowledged_at ?? nowIso,
            current_user_acknowledged:
              server.current_user_acknowledged ?? status === 'acknowledged',
            current_user_must_acknowledge: false,
            acknowledged_count:
              server.required_total > 0
                ? server.acknowledged_count
                : r.acknowledgements?.acknowledged_count ?? server.acknowledged_count,
            doubt_count:
              server.required_total > 0
                ? server.doubt_count
                : r.acknowledgements?.doubt_count ?? server.doubt_count,
            not_required_count:
              server.required_total > 0
                ? server.not_required_count
                : r.acknowledgements?.not_required_count ?? server.not_required_count,
            pending_count:
              server.required_total > 0
                ? server.pending_count
                : r.acknowledgements?.pending_count ?? server.pending_count,
            responded_count:
              server.required_total > 0
                ? server.responded_count
                : r.acknowledgements?.responded_count ?? server.responded_count,
          };
          return { ...r, acknowledgements: merged };
        })
      );
    } catch (e) {
      setRules((prev) =>
        prev.map((r) =>
          r.id === rule.id ? { ...r, acknowledgements: prevAck } : r
        )
      );
      toast({
        title: 'Could not save response',
        description: e instanceof Error ? e.message : 'Please try again',
        variant: 'destructive',
      });
    } finally {
      setAcknowledgingId(null);
    }
  };

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const raw = searchParams.get('tab') || 'all';
    if (raw === 'developer') {
      const next = new URLSearchParams(searchParams);
      next.set('tab', 'web');
      setSearchParams(next, { replace: true });
      return;
    }
    const t = raw as TabKey;
    if (t === 'analytics' && !canViewAnalytics) {
      setActiveTab('all');
      const next = new URLSearchParams(searchParams);
      next.delete('tab');
      setSearchParams(next, { replace: true });
      return;
    }
    if (VALID_TABS.includes(t) && t !== activeTab) {
      setActiveTab(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, canViewAnalytics]);

  const setTab = (tab: TabKey) => {
    if (tab === 'analytics' && !canViewAnalytics) return;
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    if (tab === 'all') next.delete('tab');
    else next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  const ruleMatchesAdminHealth = (r: CodoCommonRule): boolean => {
    if (healthFilter === 'all') return true;
    const a = r.acknowledgements;
    if (!a || a.required_total <= 0) {
      return healthFilter === 'no_responses';
    }
    const doubt = a.doubt_count ?? a.doubt?.length ?? 0;
    const notRequired = a.not_required_count ?? a.not_required?.length ?? 0;
    const responded = a.responded_count ?? a.acknowledged_count ?? 0;
    switch (healthFilter) {
      case 'has_pending':
        return (a.pending_count || 0) > 0;
      case 'has_doubt':
        return doubt > 0;
      case 'has_not_required':
        return notRequired > 0;
      case 'complete':
        return a.pending_count === 0 && a.required_total > 0;
      case 'incomplete':
        return a.pending_count > 0;
      case 'no_responses':
        return responded === 0;
      default:
        return true;
    }
  };

  const ruleMatchesMyStatus = (r: CodoCommonRule): boolean => {
    if (myStatusFilter === 'all') return true;
    const a = r.acknowledgements;
    if (!a) return myStatusFilter === 'pending';
    const userStatus =
      (a.current_user_status as CodoAckStatus | null | undefined) ||
      (a.current_user_acknowledged ? ('acknowledged' as const) : null);
    if (myStatusFilter === 'pending') return !userStatus && a.current_user_must_acknowledge;
    return userStatus === myStatusFilter;
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rules.filter((r) => {
      if (activeTab === 'analytics' || activeTab === 'export') return true;
      if (activeTab === 'web' || activeTab === 'app') {
        if (r.phase !== 'developer' || !ruleOnDeveloperTrack(r.rule_key, activeTab)) {
          return false;
        }
      } else if (activeTab !== 'all' && r.phase !== activeTab) {
        return false;
      }
      if (canViewAnalytics) {
        if (!ruleMatchesAdminHealth(r)) return false;
        if (!ruleMatchesMyStatus(r)) return false;
      }
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.subtitle || '').toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.rule_key.toLowerCase().includes(q)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    rules,
    activeTab,
    search,
    canViewAnalytics,
    healthFilter,
    myStatusFilter,
  ]);

  const trackCounts = useMemo(() => {
    const developers = rules.filter((rule) => rule.phase === 'developer');
    return {
      web: developers.filter((rule) => ruleOnDeveloperTrack(rule.rule_key, 'web')).length,
      app: developers.filter((rule) => ruleOnDeveloperTrack(rule.rule_key, 'app')).length,
    };
  }, [rules]);

  const listFiltered = useMemo(() => {
    if (activeTab === 'analytics' || activeTab === 'export') return [];
    return filtered;
  }, [filtered, activeTab]);

  /** Why: Not acknowledged → Doubt → Acknowledged (asc). Finished lists stay Rule 1…N. */
  const {
    pendingRules,
    doubtRules,
    acknowledgedRules,
    notRequiredRules,
    referenceRules,
  } = useMemo(() => {
    const byAsc = (a: CodoCommonRule, b: CodoCommonRule) =>
      a.sort_order - b.sort_order || a.id - b.id;
    const pending: CodoCommonRule[] = [];
    const doubt: CodoCommonRule[] = [];
    const acknowledged: CodoCommonRule[] = [];
    const notRequired: CodoCommonRule[] = [];
    const reference: CodoCommonRule[] = [];
    for (const rule of listFiltered) {
      const status = userAckStatus(rule);
      const must = !!rule.acknowledgements?.current_user_must_acknowledge;
      if (!status && must) pending.push(rule);
      else if (status === 'doubt') doubt.push(rule);
      else if (status === 'acknowledged') acknowledged.push(rule);
      else if (status === 'not_required') notRequired.push(rule);
      else reference.push(rule);
    }
    return {
      pendingRules: [...pending].sort(byAsc),
      doubtRules: [...doubt].sort(byAsc),
      acknowledgedRules: [...acknowledged].sort(byAsc),
      notRequiredRules: [...notRequired].sort(byAsc),
      referenceRules: [...reference].sort(byAsc),
    };
  }, [listFiltered]);

  const analyticsCompletion = useMemo(
    () => (canViewAnalytics ? computeAnalyticsCompletion(rules) : 0),
    [rules, canViewAnalytics]
  );

  const analyticsFilters = useMemo(
    () => ({
      phase: phaseFilter,
      health: healthFilter,
      completion: completionFilter,
      userRole: roleFilter,
    }),
    [phaseFilter, healthFilter, completionFilter, roleFilter]
  );

  const isAnalytics = activeTab === 'analytics';
  const isExport = activeTab === 'export';

  const hasActiveFilters = Boolean(
    search.trim() ||
      (canViewAnalytics &&
        (isAnalytics
          ? phaseFilter !== 'all' ||
            healthFilter !== 'all' ||
            completionFilter !== 'all' ||
            roleFilter !== 'all'
          : !isExport &&
            (healthFilter !== 'all' || myStatusFilter !== 'all')))
  );

  const activeFilterCount = [
    search.trim() && 'Search',
    canViewAnalytics &&
      isAnalytics &&
      phaseFilter !== 'all' &&
      'Phase',
    canViewAnalytics && healthFilter !== 'all' && !isExport && 'Response',
    canViewAnalytics &&
      isAnalytics &&
      completionFilter !== 'all' &&
      'Completion',
    canViewAnalytics && isAnalytics && roleFilter !== 'all' && 'Role',
    canViewAnalytics &&
      !isAnalytics &&
      !isExport &&
      myStatusFilter !== 'all' &&
      'My status',
  ].filter(Boolean).length;

  const clearFilters = () => {
    setSearch('');
    setPhaseFilter('all');
    setHealthFilter('all');
    setCompletionFilter('all');
    setRoleFilter('all');
    setMyStatusFilter('all');
  };

  const pdfRules = useMemo(() => {
    if (activeTab === 'analytics' || activeTab === 'export') return rules;
    return filtered;
  }, [activeTab, rules, filtered]);

  const handleDownloadPdf = async () => {
    try {
      setIsDownloadingReport(true);
      const { downloadCodoRulesPdf } = await import('@/lib/utils/codoRulesPdfReport');
      await downloadCodoRulesPdf({
        generatedBy: currentUser?.username || currentUser?.name || 'System',
        generatedByRole: role,
        filePrefix: 'bugricer-rules',
        catalogTotal: rules.length,
        rules: pdfRules.map((r) => ({
          phase: r.phase,
          ruleKey: r.rule_key,
          title: r.title,
          subtitle: r.subtitle,
          description: r.description,
          sortOrder: r.sort_order,
        })),
      });
    } catch {
      toast({
        title: 'Download failed',
        description: 'Unable to generate CODO rules PDF.',
        variant: 'destructive',
      });
    } finally {
      setIsDownloadingReport(false);
    }
  };

  const openCreate = () => {
    setDialogMode('create');
    setEditing(null);
    setDialogOpen(true);
    const next = new URLSearchParams(searchParams);
    next.set('dialog', 'create');
    next.delete('rule');
    setSearchParams(next, { replace: true });
  };

  const openEdit = (rule: CodoCommonRule) => {
    setDialogMode('edit');
    setEditing(rule);
    setDialogOpen(true);
    const next = new URLSearchParams(searchParams);
    next.set('dialog', 'edit');
    next.set('rule', String(rule.id));
    setSearchParams(next, { replace: true });
  };

  const handleDialogOpenChange = (open: boolean) => {
    setDialogOpen(open);
    if (!open) {
      setEditing(null);
      const next = new URLSearchParams(searchParams);
      next.delete('dialog');
      next.delete('rule');
      setSearchParams(next, { replace: true });
    }
  };

  // Deep-link: /common-codo?dialog=create | /common-codo?dialog=edit&rule=123
  useEffect(() => {
    const dialog = searchParams.get('dialog');
    const ruleId = searchParams.get('rule');
    if (dialog === 'create') {
      setDialogMode('create');
      setEditing(null);
      setDialogOpen(true);
      return;
    }
    if (dialog === 'edit' && ruleId) {
      if (!rules.length) return;
      const rule = rules.find((r) => String(r.id) === ruleId);
      if (rule) {
        setDialogMode('edit');
        setEditing(rule);
        setDialogOpen(true);
      }
      return;
    }
    // No dialog param — keep closed unless user opened another way this session
  }, [searchParams, rules]);

  const readingKeyRef = useRef<string | null>(
    searchParams.get(CODO_FOCUS_PARAM) ||
      (typeof sessionStorage !== 'undefined'
        ? sessionStorage.getItem(CODO_READING_STORAGE)
        : null)
  );
  const allowReadingTrackRef = useRef(false);

  // Restore the last rule after the list paints (reload / shared link / global search).
  const focusParam = searchParams.get(CODO_FOCUS_PARAM) || '';
  useEffect(() => {
    if (loading) return;
    if (activeTab === 'analytics' || activeTab === 'export') {
      allowReadingTrackRef.current = true;
      return;
    }
    const key =
      focusParam ||
      sessionStorage.getItem(CODO_READING_STORAGE) ||
      '';
    if (!key) {
      allowReadingTrackRef.current = true;
      return;
    }
    const el = document.getElementById(codoRuleDomId(key));
    if (!el) {
      const section = searchParams.get('section');
      const sectionEl = section
        ? document.getElementById(`codo-section-${section}`)
        : null;
      if (sectionEl) sectionEl.scrollIntoView({ block: 'start', behavior: 'auto' });
      allowReadingTrackRef.current = true;
      return;
    }
    readingKeyRef.current = key;
    setExpandedRuleKey(key);
    allowReadingTrackRef.current = false;
    const timer = window.setTimeout(() => {
      el.scrollIntoView({ block: 'start', behavior: 'smooth' });
      const next = new URLSearchParams(window.location.search);
      if (next.get(CODO_FOCUS_PARAM) !== key) {
        next.set(CODO_FOCUS_PARAM, key);
        const qs = next.toString();
        window.history.replaceState(
          window.history.state,
          '',
          `${window.location.pathname}?${qs}${window.location.hash}`
        );
      }
      allowReadingTrackRef.current = true;
    }, 120);
    return () => window.clearTimeout(timer);
  }, [loading, activeTab, rules.length, focusParam, searchParams]);

  // Keep ?focus= and session storage on the rule currently in view.
  useEffect(() => {
    if (loading || activeTab === 'analytics' || activeTab === 'export') return;
    const nodes = document.querySelectorAll<HTMLElement>('[data-codo-rule]');
    if (!nodes.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!allowReadingTrackRef.current) return;
        const visible = entries
          .filter((entry) => entry.isIntersecting && entry.intersectionRatio > 0)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        const top = visible[0]?.target as HTMLElement | undefined;
        const key = top?.dataset.codoRule;
        if (!key || readingKeyRef.current === key) return;
        readingKeyRef.current = key;
        try {
          sessionStorage.setItem(CODO_READING_STORAGE, key);
        } catch {
          /* private mode */
        }
        const next = new URLSearchParams(window.location.search);
        const section = top.dataset.codoSection;
        if (next.get(CODO_FOCUS_PARAM) === key && (!section || next.get('section') === section)) {
          return;
        }
        next.set(CODO_FOCUS_PARAM, key);
        if (section) next.set('section', section);
        const qs = next.toString();
        window.history.replaceState(
          window.history.state,
          '',
          `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`
        );
      },
      { root: null, rootMargin: '-12% 0px -55% 0px', threshold: [0.15, 0.4, 0.7] }
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [loading, activeTab, listFiltered]);

  const handleSave = async (payload: {
    phase: CodoRulePhase;
    title: string;
    subtitle?: string;
    description: string;
    project_ids?: string[];
  }) => {
    try {
      if (dialogMode === 'edit' && editing) {
        await updateCodoRule({
          id: editing.id,
          phase: payload.phase,
          title: payload.title,
          subtitle: payload.subtitle ?? null,
          description: payload.description,
          project_ids: payload.project_ids,
        });
        toast({ title: 'Rule updated' });
      } else {
        await createCodoRule(payload);
        toast({ title: 'Rule created' });
      }
      await load();
    } catch (e) {
      toast({
        title: dialogMode === 'edit' ? 'Update failed' : 'Create failed',
        description: e instanceof Error ? e.message : 'Please try again',
        variant: 'destructive',
      });
      throw e;
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCodoRule(deleteTarget.id, true);
      toast({ title: 'Rule deleted' });
      setDeleteTarget(null);
      await load();
    } catch (e) {
      toast({
        title: 'Delete failed',
        description: e instanceof Error ? e.message : 'Please try again',
        variant: 'destructive',
      });
    } finally {
      setDeleting(false);
    }
  };


  if (canAccess && !standardsAvailable) {
    return <StandardsUnavailable feature="BugRicer Rules" />;
  }

  if (!canAccess) {
    return (
      <div className="min-w-0 w-full space-y-4 sm:space-y-6 md:space-y-8 overflow-x-hidden">
          <div className="relative overflow-hidden rounded-2xl">
            <div className="absolute inset-0 bg-gradient-to-br from-cyan-50/50 via-blue-50/30 to-indigo-50/50 dark:from-cyan-950/20 dark:via-blue-950/10 dark:to-indigo-950/20 rounded-2xl" />
            <div className="relative bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-2xl p-6 sm:p-12 text-center">
              <div className="mx-auto w-16 h-16 sm:w-20 sm:h-20 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-full flex items-center justify-center shadow-2xl mb-6">
                <Lock className="h-8 w-8 sm:h-10 sm:w-10 text-white" />
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white mb-3">
                Access Denied
              </h3>
              <p className="text-sm sm:text-lg text-gray-600 dark:text-gray-400 max-w-md mx-auto">
                BugRicer Rules are available to administrators, developers, testers, and creators.
              </p>
            </div>
          </div>
      </div>
    );
  }

  const codoTabs = [
    {
      value: 'all' as TabKey,
      label: 'All rules',
      shortLabel: 'All',
      icon: ClipboardCheck,
      count: String(counts.all),
      countClass:
        'bg-cyan-100 dark:bg-cyan-900/30 text-cyan-700 dark:text-cyan-300',
    },
    {
      value: 'web' as TabKey,
      label: 'Web Developer',
      shortLabel: 'Web',
      icon: Globe,
      count: String(trackCounts.web),
      countClass:
        'bg-sky-100 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300',
    },
    {
      value: 'app' as TabKey,
      label: 'App Developer',
      shortLabel: 'App',
      icon: Smartphone,
      count: String(trackCounts.app),
      countClass:
        'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300',
    },
    {
      value: 'tester' as TabKey,
      label: 'Tester / QA',
      shortLabel: 'QA',
      icon: ShieldCheck,
      count: String(counts.tester),
      countClass:
        'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300',
    },
    {
      value: 'project' as TabKey,
      label: 'Project',
      shortLabel: 'Project',
      icon: FolderKanban,
      count: String(counts.project),
      countClass:
        'bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300',
    },
    ...(canViewAnalytics
      ? [
          {
            value: 'analytics' as TabKey,
            label: 'Analytics',
            shortLabel: 'Stats',
            icon: BarChart3,
            count: `${analyticsCompletion}%`,
            countClass:
              'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300',
          },
        ]
      : []),
    {
      value: 'export' as TabKey,
      label: 'Export',
      shortLabel: 'Export',
      icon: Download,
      count: String(counts.all),
      countClass:
        'bg-fuchsia-100 dark:bg-fuchsia-900/30 text-fuchsia-700 dark:text-fuchsia-300',
    },
  ];
  const activeCodoTab = codoTabs.find((t) => t.value === activeTab) ?? codoTabs[0];

  const defaultPhase: CodoRulePhase =
    activeTab === 'tester' || activeTab === 'project' ? activeTab : 'developer';

  const openRuleAndScroll = useCallback((ruleKey: string) => {
    setExpandedRuleKey(ruleKey);
    window.requestAnimationFrame(() => {
      document
        .getElementById(codoRuleDomId(ruleKey))
        ?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  }, []);

  const renderRuleCard = (
    rule: CodoCommonRule,
    sectionKey?: string,
    sectionRules: CodoCommonRule[] = [],
    ruleIndex = -1
  ) => {
    const meta = PHASE_META[rule.phase];
    const Icon = meta.icon;
    const ack = rule.acknowledgements;
    const ackOpen = !!expandedAck[rule.id];
    const isExpanded = expandedRuleKey === rule.rule_key;
    const { requirement: requirementPreview } = parseCodoRuleDescription(
      rule.description || ''
    );
    const prevRule = ruleIndex > 0 ? sectionRules[ruleIndex - 1] : null;
    const nextRule =
      ruleIndex >= 0 && ruleIndex < sectionRules.length - 1
        ? sectionRules[ruleIndex + 1]
        : null;
    const userStatus = userAckStatus(rule);
    const responded = ack?.responded_count ?? ack?.acknowledged_count ?? 0;
    const ackPct =
      ack && ack.required_total > 0
        ? Math.round((responded / ack.required_total) * 100)
        : 0;
    const allDone = ack ? ack.pending_count === 0 && ack.required_total > 0 : false;
    const canRespond = !!ack && (ack.current_user_must_acknowledge || !!userStatus);
    // Why: once acknowledged, the green status line is enough — hide the three
    // choice buttons. Keep them while pending or after Doubt so the user can
    // still switch (including Acknowledge / Not required).
    const showChoiceButtons =
      !!ack &&
      (ack.current_user_must_acknowledge ||
        userStatus === 'doubt' ||
        userStatus === 'not_required');
    const savingThis = acknowledgingId === rule.id;

    return (
      <div
        key={rule.id}
        id={codoRuleDomId(rule.rule_key)}
        data-codo-rule={rule.rule_key}
        data-codo-section={sectionKey}
        className={cn(
          'scroll-mt-24',
          'group relative w-full min-w-0 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm border rounded-2xl p-3.5 sm:p-5 hover:shadow-md transition-all duration-300 overflow-hidden',
          userStatus === 'acknowledged'
            ? 'border-emerald-400/70 dark:border-emerald-600/50 ring-1 ring-emerald-500/20 hover:border-emerald-400'
            : userStatus === 'doubt'
              ? 'border-amber-300/70 dark:border-amber-700/50 hover:border-amber-400/60'
              : !userStatus && ack?.current_user_must_acknowledge
                ? 'border-amber-200/80 dark:border-amber-800/40 hover:border-amber-300/60'
                : 'border-gray-200/50 dark:border-gray-700/50 hover:border-cyan-300/40 dark:hover:border-cyan-700/40'
        )}
      >
        <div className="flex gap-2.5 sm:gap-4 min-w-0">
          <div
            className={`mt-0.5 flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${meta.accent} text-white shadow-sm`}
          >
            <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>

          <div className="min-w-0 flex-1 overflow-hidden">
            {/* Why: Keep Copy prompt / edit on the badge row only — beside the full
                rule body they steal width on mobile and crush Requirement text. */}
            <div className="flex flex-col gap-2 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1.5">
                  <span
                    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${meta.badge}`}
                  >
                    {rule.phase === 'developer'
                      ? activeTab === 'web'
                        ? 'Web Developer'
                        : activeTab === 'app'
                          ? 'App Developer'
                          : meta.label
                      : meta.label}
                  </span>
                  {rule.phase === 'developer' ? (
                    <span
                      className={cn(
                        'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold',
                        developerTrack(rule.rule_key) === 'web' &&
                          'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200',
                        developerTrack(rule.rule_key) === 'app' &&
                          'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
                        developerTrack(rule.rule_key) === 'shared' &&
                          'border-border bg-muted text-muted-foreground'
                      )}
                    >
                      {developerTrack(rule.rule_key) === 'shared'
                        ? 'Shared'
                        : developerTrack(rule.rule_key) === 'web'
                          ? 'Web only'
                          : 'App only'}
                    </span>
                  ) : null}
                </div>

                <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
                  <CodoRuleIdePromptButton
                    rule={{
                      ruleKey: rule.rule_key,
                      title: rule.title,
                      subtitle: rule.subtitle,
                      description: rule.description,
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-lg text-gray-500 hover:text-gray-900 dark:hover:text-white"
                    onClick={() => openEdit(rule)}
                    aria-label="Edit rule"
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  {canDelete ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-lg text-gray-500 hover:text-destructive"
                      onClick={() => setDeleteTarget(rule)}
                      aria-label="Delete rule"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  ) : null}
                </div>
              </div>

              <button
                type="button"
                className="flex w-full min-w-0 items-start gap-2 rounded-xl text-left transition-colors hover:bg-muted/40 -mx-1 px-1 py-1"
                aria-expanded={isExpanded}
                onClick={() =>
                  setExpandedRuleKey(isExpanded ? null : rule.rule_key)
                }
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <h3 className="text-sm sm:text-base font-semibold text-foreground leading-snug break-words">
                      {codoRuleHeading(rule)}
                    </h3>
                    <span className="inline-flex items-center rounded-md border border-border/70 bg-muted/50 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                      {rule.rule_key}
                    </span>
                  </div>
                  {!isExpanded && requirementPreview ? (
                    <p className="line-clamp-2 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      {requirementPreview}
                    </p>
                  ) : null}
                  {!isExpanded ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-700 dark:text-cyan-300">
                      Tap to read
                      <ChevronDown className="h-3.5 w-3.5" />
                    </span>
                  ) : null}
                </div>
                <ChevronDown
                  className={cn(
                    'mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200',
                    isExpanded && 'rotate-180'
                  )}
                />
              </button>

              {isExpanded ? (
                <>
                  <CodoRuleBody
                    ruleKey={rule.rule_key}
                    subtitle={rule.subtitle}
                    title={rule.title}
                    description={rule.description}
                    contentLang={contentLang}
                    showIdePrompt={false}
                    hideHeading
                  />

                  {rule.phase === 'project' && (rule.projects?.length || 0) > 0 ? (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {rule.projects!.map((p) => (
                        <span
                          key={p.id}
                          className="inline-flex max-w-full items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-800 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-200"
                        >
                          <FolderKanban className="h-3 w-3 shrink-0" />
                          <span className="truncate">{p.name}</span>
                        </span>
                      ))}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="rounded-xl h-8 px-2.5 text-xs"
                      disabled={!prevRule}
                      onClick={() =>
                        prevRule && openRuleAndScroll(prevRule.rule_key)
                      }
                    >
                      <ChevronLeft className="mr-1 h-3.5 w-3.5" />
                      Previous
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-xl h-8 px-2.5 text-xs font-semibold"
                      disabled={!nextRule}
                      onClick={() => {
                        if (!nextRule) {
                          setExpandedRuleKey(null);
                          return;
                        }
                        openRuleAndScroll(nextRule.rule_key);
                      }}
                    >
                      Next rule
                      <ChevronRight className="ml-1 h-3.5 w-3.5" />
                    </Button>
                  </div>
                </>
              ) : null}
            </div>

            {ack &&
            ack.required_total > 0 &&
            (canViewAckDetails || canRespond) ? (
              <Collapsible
                open={canViewAckDetails ? ackOpen : false}
                onOpenChange={(open) => {
                  if (!canViewAckDetails) return;
                  setExpandedAck((prev) => ({ ...prev, [rule.id]: open }));
                }}
                className="mt-3 min-w-0"
              >
                <div className="rounded-xl border border-gray-200/60 dark:border-gray-700/60 bg-gray-50/70 dark:bg-gray-800/40 p-2.5 sm:p-3.5 space-y-3 min-w-0 overflow-hidden">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between min-w-0">
                    {canViewAckDetails ? (
                      <div className="min-w-0 flex-1 space-y-2">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums',
                            allDone
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-gray-900 dark:text-gray-100'
                          )}
                        >
                          <Users className="h-3.5 w-3.5 shrink-0 opacity-70" />
                          {responded}/{ack.required_total} responded
                        </span>
                        <div className="h-1.5 w-full max-w-xs rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all duration-300',
                              allDone
                                ? 'bg-emerald-500'
                                : ackPct > 0
                                  ? 'bg-cyan-500'
                                  : 'bg-transparent'
                            )}
                            style={{ width: `${ackPct}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="min-w-0 flex-1">
                        {userStatus ? (
                          <div className="min-w-0 space-y-0.5">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 text-xs font-medium',
                                userStatus === 'acknowledged' &&
                                  'text-emerald-700 dark:text-emerald-300',
                                userStatus === 'doubt' &&
                                  'text-amber-700 dark:text-amber-300',
                                userStatus === 'not_required' &&
                                  'text-slate-600 dark:text-slate-300'
                              )}
                            >
                              {(() => {
                                const StatusIcon = STATUS_META[userStatus].icon;
                                return <StatusIcon className="h-4 w-4 shrink-0" />;
                              })()}
                              {STATUS_META[userStatus].doneLabel}
                            </span>
                            {(() => {
                              const when = formatAckDateTime(
                                ack.current_user_acknowledged_at
                              );
                              return when ? (
                                <p className="text-[11px] text-gray-500 dark:text-gray-400 pl-5">
                                  {when}
                                </p>
                              ) : null;
                            })()}
                          </div>
                        ) : (
                          <span className="text-xs text-gray-500 dark:text-gray-400">
                            Please respond to this rule
                          </span>
                        )}
                      </div>
                    )}

                    {showChoiceButtons || canViewAckDetails ? (
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2 w-full lg:w-auto min-w-0">
                      {showChoiceButtons
                        ? (
                            ['acknowledged', 'doubt', 'not_required'] as CodoAckStatus[]
                          ).map((status) => {
                            const sMeta = STATUS_META[status];
                            const SIcon = sMeta.icon;
                            const active = userStatus === status;
                            return (
                              <Button
                                key={status}
                                type="button"
                                size="sm"
                                variant={active ? 'default' : 'outline'}
                                aria-pressed={active}
                                className={cn(
                                  'rounded-xl h-9 px-2.5 sm:px-3 text-xs font-semibold min-w-0 shadow-sm transition-all',
                                  status === 'not_required' && 'col-span-2 sm:col-span-1',
                                  active
                                    ? cn(sMeta.activeClass, 'ring-2 ring-offset-1 ring-offset-background scale-[1.02]')
                                    : 'bg-white/70 dark:bg-gray-900/60 text-gray-800 dark:text-gray-100 border-gray-200 dark:border-gray-700'
                                )}
                                disabled={savingThis}
                                onClick={() => {
                                  if (active || savingThis) return;
                                  // Instant optimistic update — no confirm modal delay.
                                  void handleRespond(rule, status);
                                }}
                              >
                                {savingThis && active ? (
                                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <SIcon className="mr-1.5 h-3.5 w-3.5" />
                                )}
                                <span className="truncate">
                                  {active && status === 'acknowledged'
                                    ? 'Acknowledged'
                                    : sMeta.label}
                                </span>
                              </Button>
                            );
                          })
                        : null}
                      {canViewAckDetails ? (
                        <CollapsibleTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className={cn(
                              'rounded-lg h-8 px-2.5 text-xs font-medium text-gray-500 hover:text-gray-900 dark:hover:text-white col-span-2 sm:col-span-1',
                              ackOpen &&
                                'bg-white/80 dark:bg-gray-800 text-gray-900 dark:text-white'
                            )}
                          >
                            Who responded
                            <ChevronDown
                              className={cn(
                                'ml-1 h-3.5 w-3.5 transition-transform duration-200',
                                ackOpen && 'rotate-180'
                              )}
                            />
                          </Button>
                        </CollapsibleTrigger>
                      ) : null}
                    </div>
                    ) : null}
                  </div>

                  {canViewAckDetails ? (
                    <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-none">
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 pt-1 border-t border-gray-200/60 dark:border-gray-700/60">
                        {(
                          [
                            {
                              key: 'acknowledged',
                              title: 'Acknowledged',
                              count: ack.acknowledged_count,
                              users: ack.acknowledged,
                              tone: 'done' as const,
                              headerClass: 'text-emerald-700 dark:text-emerald-300',
                              Icon: CheckCircle2,
                              empty: 'No acknowledgements yet',
                            },
                            {
                              key: 'doubt',
                              title: 'Doubt',
                              count: ack.doubt_count ?? ack.doubt?.length ?? 0,
                              users: ack.doubt ?? [],
                              tone: 'doubt' as const,
                              headerClass: 'text-amber-700 dark:text-amber-300',
                              Icon: CircleHelp,
                              empty: 'No doubts',
                            },
                            {
                              key: 'not_required',
                              title: 'Not required',
                              count:
                                ack.not_required_count ??
                                ack.not_required?.length ??
                                0,
                              users: ack.not_required ?? [],
                              tone: 'skip' as const,
                              headerClass: 'text-slate-600 dark:text-slate-300',
                              Icon: MinusCircle,
                              empty: 'None marked not required',
                            },
                            {
                              key: 'pending',
                              title: 'Pending',
                              count: ack.pending_count,
                              users: ack.pending,
                              tone: 'pending' as const,
                              headerClass: 'text-rose-700 dark:text-rose-300',
                              Icon: UserX,
                              empty: 'Everyone has responded',
                            },
                          ] as const
                        ).map((col) => (
                          <div key={col.key} className="min-w-0">
                            <p
                              className={cn(
                                'sticky top-0 z-[1] bg-gray-50/70 dark:bg-gray-800/40 backdrop-blur-sm py-2 text-[11px] font-semibold uppercase tracking-wide flex items-center gap-1.5',
                                col.headerClass
                              )}
                            >
                              <col.Icon className="h-3.5 w-3.5" />
                              {col.title}
                              <span className="ml-auto tabular-nums font-bold normal-case tracking-normal">
                                {col.count}
                              </span>
                            </p>
                            {col.users.length === 0 ? (
                              <p className="px-2 py-3 text-xs text-gray-500 dark:text-gray-400">
                                {col.empty}
                              </p>
                            ) : (
                              <ul className="max-h-48 overflow-y-auto overscroll-contain -mx-1 pr-0.5">
                                {col.users.map((u) => (
                                  <AckUserRow key={u.id} user={u} tone={col.tone} />
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    </CollapsibleContent>
                  ) : null}
                </div>
              </Collapsible>
            ) : null}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-w-0 w-full space-y-4 sm:space-y-6 md:space-y-8 overflow-x-hidden">
        <div className="relative min-w-0 overflow-hidden rounded-2xl">
          <div className="absolute inset-0 bg-gradient-to-r from-cyan-50/50 via-transparent to-blue-50/50 dark:from-cyan-950/20 dark:via-transparent dark:to-blue-950/20" />
          <div className="relative min-w-0 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-2xl p-4 sm:p-6 md:p-8">
            <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-4 sm:gap-6 min-w-0">
              <div className="space-y-2 sm:space-y-3 min-w-0 flex-1">
                <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
                  <div className="p-2 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-xl shadow-lg shrink-0">
                    <ClipboardCheck className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-2xl sm:text-3xl lg:text-5xl font-bold bg-gradient-to-r from-gray-900 via-gray-800 to-gray-700 dark:from-white dark:via-gray-100 dark:to-gray-300 bg-clip-text text-transparent tracking-tight break-words">
                      BugRicer Rules
                    </h1>
                    <div className="h-1 w-16 sm:w-20 bg-gradient-to-r from-cyan-500 to-blue-600 rounded-full mt-2" />
                  </div>
                </div>
                <p className="text-gray-600 dark:text-gray-400 text-sm sm:text-base lg:text-lg font-medium max-w-2xl break-words">
                  Shared production standards for developers, QA, and projects.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full lg:w-auto min-w-0">
                <Button
                  variant="outline"
                  size="lg"
                  onClick={handleDownloadPdf}
                  disabled={isDownloadingReport || pdfRules.length === 0}
                  className="h-11 sm:h-12 w-full sm:w-auto px-4 sm:px-6 border-cyan-200 dark:border-cyan-800 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-50 dark:hover:bg-cyan-950/30 font-semibold"
                >
                  {isDownloadingReport ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Downloading...
                    </>
                  ) : (
                    <>
                      <Download className="mr-2 h-5 w-5" />
                      PDF
                    </>
                  )}
                </Button>
                <div className="flex items-center justify-center gap-3 px-4 py-2.5 sm:py-3 bg-gradient-to-r from-cyan-50 to-blue-50 dark:from-cyan-950/30 dark:to-blue-950/30 border border-cyan-200 dark:border-cyan-800 rounded-xl shadow-sm w-full sm:w-auto">
                  <div className="p-1.5 bg-cyan-500 rounded-lg shrink-0">
                    <ClipboardCheck className="h-5 w-5 text-white" />
                  </div>
                  <div className="text-2xl font-bold text-cyan-700 dark:text-cyan-300 tabular-nums">
                    {counts.all}
                  </div>
                </div>
                <Button
                  type="button"
                  size="lg"
                  onClick={openCreate}
                  className="h-11 sm:h-12 w-full sm:w-auto px-4 sm:px-6 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 text-white font-semibold shadow-lg"
                >
                  <Plus className="mr-2 h-5 w-5" />
                  Add rule
                </Button>
              </div>
            </div>
          </div>
        </div>

        <Tabs
          value={activeTab}
          onValueChange={(val) => setTab(val as TabKey)}
          className="w-full min-w-0"
        >
          <div className="relative min-w-0">
            <div className="absolute inset-0 bg-gradient-to-r from-gray-50/50 to-cyan-50/50 dark:from-gray-800/50 dark:to-cyan-900/50 rounded-2xl" />
            <div className="relative min-w-0 bg-white/60 dark:bg-gray-900/60 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-2xl p-2">
              <div className="lg:hidden p-1 min-w-0">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full h-12 rounded-2xl justify-between border-gray-200/70 dark:border-gray-700/70 bg-white/70 dark:bg-gray-800/70 min-w-0"
                  onClick={() => setIsMobileTabSelectorOpen(true)}
                >
                  <span className="flex items-center gap-2 text-sm font-semibold min-w-0 truncate">
                    {activeCodoTab?.icon && (
                      <activeCodoTab.icon className="h-4 w-4 shrink-0" />
                    )}
                    <span className="truncate">{activeCodoTab?.label}</span>
                  </span>
                  <ChevronDown className="h-4 w-4 opacity-70 shrink-0" />
                </Button>
              </div>

              <TabsList
                className="hidden lg:flex h-auto min-h-14 w-full flex-wrap gap-1 bg-transparent p-1"
              >
                {codoTabs.map((tab) => (
                  <TabsTrigger
                    key={tab.value}
                    value={tab.value}
                    className="h-12 min-w-[8.75rem] flex-1 rounded-xl px-2 text-xs font-semibold transition-all duration-300 data-[state=active]:border data-[state=active]:border-gray-200 data-[state=active]:bg-white data-[state=active]:shadow-lg dark:data-[state=active]:border-gray-700 dark:data-[state=active]:bg-gray-800 sm:text-sm flex items-center justify-center gap-1 overflow-hidden"
                  >
                    <tab.icon className="h-4 w-4 shrink-0" />
                    <span className="hidden xl:inline truncate">{tab.label}</span>
                    <span className="xl:hidden truncate">{tab.shortLabel}</span>
                    <span
                      className={`shrink-0 min-w-[1.75rem] px-1.5 py-0.5 rounded-full text-[10px] sm:text-xs font-bold tabular-nums text-center ${tab.countClass}`}
                    >
                      {tab.count}
                    </span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
          </div>

          <Drawer
            open={isMobileTabSelectorOpen}
            onOpenChange={setIsMobileTabSelectorOpen}
          >
            <DrawerContent className="lg:hidden rounded-t-3xl border-gray-200/70 dark:border-gray-800/70 bg-white/95 dark:bg-gray-900/95 backdrop-blur-sm">
              <DrawerHeader className="text-left pb-2">
                <DrawerTitle className="text-2xl font-bold text-gray-900 dark:text-white">
                  Select Section
                </DrawerTitle>
                <DrawerDescription>
                  {isAnalytics
                    ? 'Open analytics or filter by phase'
                    : isExport
                      ? 'Export Cursor, Claude Code, Copilot, Windsurf packs plus the IDE setup kit'
                      : 'Filter CODO rules by phase'}
                </DrawerDescription>
              </DrawerHeader>
              <div className="px-4 pb-6 space-y-3 max-h-[65vh] overflow-y-auto">
                {codoTabs.map((tab) => {
                  const isActive = activeTab === tab.value;
                  return (
                    <Button
                      key={tab.value}
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setTab(tab.value);
                        setIsMobileTabSelectorOpen(false);
                      }}
                      className={`w-full h-auto min-h-20 rounded-3xl px-4 py-4 flex items-center justify-between ${
                        isActive
                          ? 'bg-gradient-to-r from-orange-500 to-red-600 text-white hover:from-orange-500 hover:to-red-600'
                          : 'bg-gray-100/80 dark:bg-gray-800/80 text-gray-900 dark:text-gray-100 hover:bg-gray-200/80 dark:hover:bg-gray-700/80'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <span
                          className={`inline-flex h-10 w-10 items-center justify-center rounded-full ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200'
                          }`}
                        >
                          <tab.icon className="h-5 w-5" />
                        </span>
                        <span className="text-lg font-semibold">{tab.label}</span>
                      </span>
                      <span
                        className={`inline-flex h-10 min-w-10 px-2 items-center justify-center rounded-full ${
                          isActive
                            ? 'bg-gray-950 text-white'
                            : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-100'
                        }`}
                      >
                        {isActive ? (
                          <Check className="h-5 w-5" />
                        ) : (
                          <span className="text-sm font-bold">{tab.count}</span>
                        )}
                      </span>
                    </Button>
                  );
                })}
              </div>
            </DrawerContent>
          </Drawer>

          <TabsContent value={activeTab} className="space-y-4 sm:space-y-6 md:space-y-8 mt-4 sm:mt-6 min-w-0 w-full overflow-x-hidden">
            {(activeTab === 'web' || activeTab === 'app') && (
              <div className="flex items-start gap-3 rounded-2xl border border-border bg-card px-4 py-3.5 shadow-sm sm:px-5">
                <span
                  className={cn(
                    'mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white',
                    activeTab === 'web' ? 'bg-sky-600' : 'bg-emerald-600'
                  )}
                >
                  {activeTab === 'web' ? (
                    <Globe className="h-5 w-5" />
                  ) : (
                    <Smartphone className="h-5 w-5" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    {DEVELOPER_TRACK_COPY[activeTab].title}
                  </p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {DEVELOPER_TRACK_COPY[activeTab].detail}
                  </p>
                </div>
              </div>
            )}
            {!loading && !isAnalytics && !isExport && (
              <>
                <CodoStandardCard />
                <CodoTesterPlaybook
                  defaultOpen={activeTab === 'tester'}
                  contentLang={contentLang}
                  onContentLangChange={handleContentLangChange}
                />
              </>
            )}
            {!loading && (
              <div className="relative min-w-0">
                <div className="absolute inset-0 bg-gradient-to-r from-gray-50/30 to-cyan-50/30 dark:from-gray-800/30 dark:to-cyan-900/30 rounded-2xl" />
                <div className="relative min-w-0 bg-white/70 dark:bg-gray-900/70 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-2xl p-4 sm:p-6">
                  <div className="space-y-4 min-w-0">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="p-1.5 bg-cyan-500 rounded-lg shrink-0">
                          <Search className="h-4 w-4 text-white" />
                        </div>
                        <h3 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-white truncate">
                          Search & Filter
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                        <CodoLangToggle
                          lang={contentLang}
                          onChange={handleContentLangChange}
                        />
                        {hasActiveFilters ? (
                          <div className="px-2 py-1 bg-cyan-100 dark:bg-cyan-900/30 text-cyan-700 dark:text-cyan-300 rounded-full text-xs font-medium whitespace-nowrap shrink-0">
                            {activeFilterCount} filter
                            {activeFilterCount !== 1 ? 's' : ''} active
                          </div>
                        ) : null}
                      </div>
                    </div>

                    <div className="w-full min-w-0 relative group">
                      <Search className="absolute left-3 sm:left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400 group-focus-within:text-cyan-500 transition-colors pointer-events-none" />
                      <input
                        type="text"
                        placeholder={
                          isAnalytics
                            ? 'Search analytics by rule title or key…'
                            : isExport
                              ? 'Search rules to include in export…'
                              : 'Search rules by title, description, or key…'
                        }
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full min-w-0 max-w-full pl-10 sm:pl-12 pr-4 py-3 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500 text-sm font-medium transition-all duration-300 shadow-sm hover:shadow-md"
                      />
                    </div>

                    {canViewAnalytics && !isExport ? (
                      <div className="grid grid-cols-12 gap-3 min-w-0">
                        {isAnalytics ? (
                          <div className="col-span-12 min-[480px]:col-span-6 lg:col-span-3 flex items-center gap-2 min-w-0">
                            <div className="p-1.5 bg-blue-500 rounded-lg shrink-0">
                              <Code2 className="h-4 w-4 text-white" />
                            </div>
                            <Select
                              value={phaseFilter}
                              onValueChange={(v) =>
                                setPhaseFilter(v as AnalyticsPhaseFilter)
                              }
                            >
                              <SelectTrigger className="w-full min-w-0 h-11 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-300">
                                <SelectValue placeholder="Phase" />
                              </SelectTrigger>
                              <SelectContent position="popper" className="z-[60]">
                                <SelectItem value="all">All phases</SelectItem>
                                <SelectItem value="developer">Developer</SelectItem>
                                <SelectItem value="tester">Tester / QA</SelectItem>
                                <SelectItem value="project">Project</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        ) : null}

                        <div
                          className={cn(
                            'flex items-center gap-2 min-w-0',
                            isAnalytics
                              ? 'col-span-12 min-[480px]:col-span-6 lg:col-span-3'
                              : 'col-span-12 min-[480px]:col-span-6'
                          )}
                        >
                          <div className="p-1.5 bg-emerald-500 rounded-lg shrink-0">
                            <CheckCircle2 className="h-4 w-4 text-white" />
                          </div>
                          <Select
                            value={healthFilter}
                            onValueChange={(v) =>
                              setHealthFilter(v as AnalyticsHealthFilter)
                            }
                          >
                            <SelectTrigger className="w-full min-w-0 h-11 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-300">
                              <SelectValue placeholder="Response health" />
                            </SelectTrigger>
                            <SelectContent position="popper" className="z-[60]">
                              <SelectItem value="all">All response states</SelectItem>
                              <SelectItem value="has_pending">Has pending</SelectItem>
                              <SelectItem value="has_doubt">Has doubt</SelectItem>
                              <SelectItem value="has_not_required">
                                Has not required
                              </SelectItem>
                              <SelectItem value="incomplete">Incomplete</SelectItem>
                              <SelectItem value="complete">Fully complete</SelectItem>
                              <SelectItem value="no_responses">No responses</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        {isAnalytics ? (
                          <>
                            <div className="col-span-12 min-[480px]:col-span-6 lg:col-span-3 flex items-center gap-2 min-w-0">
                              <div className="p-1.5 bg-violet-500 rounded-lg shrink-0">
                                <BarChart3 className="h-4 w-4 text-white" />
                              </div>
                              <Select
                                value={completionFilter}
                                onValueChange={(v) =>
                                  setCompletionFilter(v as AnalyticsCompletionFilter)
                                }
                              >
                                <SelectTrigger className="w-full min-w-0 h-11 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-300">
                                  <SelectValue placeholder="Completion" />
                                </SelectTrigger>
                                <SelectContent position="popper" className="z-[60]">
                                  <SelectItem value="all">All completion</SelectItem>
                                  <SelectItem value="complete">100% complete</SelectItem>
                                  <SelectItem value="incomplete">
                                    Incomplete (&lt;100%)
                                  </SelectItem>
                                  <SelectItem value="none">No responses yet</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="col-span-12 min-[480px]:col-span-6 lg:col-span-3 flex items-center gap-2 min-w-0">
                              <div className="p-1.5 bg-amber-500 rounded-lg shrink-0">
                                <UserRound className="h-4 w-4 text-white" />
                              </div>
                              <Select
                                value={roleFilter}
                                onValueChange={(v) =>
                                  setRoleFilter(v as AnalyticsRoleFilter)
                                }
                              >
                                <SelectTrigger className="w-full min-w-0 h-11 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-300">
                                  <SelectValue placeholder="Audience role" />
                                </SelectTrigger>
                                <SelectContent position="popper" className="z-[60]">
                                  <SelectItem value="all">All roles</SelectItem>
                                  <SelectItem value="developer">Developers</SelectItem>
                                  <SelectItem value="tester">Testers</SelectItem>
                                  <SelectItem value="admin">Admins</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </>
                        ) : (
                          <div className="col-span-12 min-[480px]:col-span-6 flex items-center gap-2 min-w-0">
                            <div className="p-1.5 bg-amber-500 rounded-lg shrink-0">
                              <UserRound className="h-4 w-4 text-white" />
                            </div>
                            <Select
                              value={myStatusFilter}
                              onValueChange={(v) =>
                                setMyStatusFilter(
                                  v as 'all' | 'pending' | CodoAckStatus
                                )
                              }
                            >
                              <SelectTrigger className="w-full min-w-0 h-11 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-300">
                                <SelectValue placeholder="My status" />
                              </SelectTrigger>
                              <SelectContent position="popper" className="z-[60]">
                                <SelectItem value="all">All my statuses</SelectItem>
                                <SelectItem value="pending">Pending for me</SelectItem>
                                <SelectItem value="acknowledged">
                                  I acknowledged
                                </SelectItem>
                                <SelectItem value="doubt">I marked doubt</SelectItem>
                                <SelectItem value="not_required">
                                  I marked not required
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                      </div>
                    ) : null}

                    {hasActiveFilters ? (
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
                    ) : null}
                  </div>
                </div>
              </div>
            )}

            {loading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-36 w-full rounded-2xl" />
                ))}
              </div>
            ) : isAnalytics && canViewAnalytics ? (
              <CodoAnalyticsPanel
                rules={rules}
                canViewDetails={canViewAckDetails}
                search={search}
                filters={analyticsFilters}
              />
            ) : isExport ? (
              <CodoExportPanel rules={rules} search={search} />
            ) : listFiltered.length === 0 ? (
              <div className="relative overflow-hidden min-w-0 rounded-2xl">
                <div className="absolute inset-0 bg-gradient-to-br from-cyan-50/50 via-blue-50/30 to-indigo-50/50 dark:from-cyan-950/20 dark:via-blue-950/10 dark:to-indigo-950/20 rounded-2xl" />
                <div className="relative bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-2xl p-6 sm:p-10 md:p-12 text-center">
                  <div className="mx-auto w-16 h-16 sm:w-20 sm:h-20 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-full flex items-center justify-center shadow-2xl mb-6">
                    <ClipboardCheck className="h-8 w-8 sm:h-10 sm:w-10 text-white" />
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white mb-3">
                    No BugRicer Rules Found
                  </h3>
                  <p className="text-sm sm:text-base text-gray-600 dark:text-gray-400 mb-6 max-w-md mx-auto">
                    {hasActiveFilters
                      ? 'No rules match your search or filters. Try adjusting them.'
                      : 'No BugRicer Rules have been added yet.'}
                  </p>
                  <Button
                    type="button"
                    onClick={openCreate}
                    className="rounded-xl h-11 px-5 bg-gradient-to-r from-cyan-600 to-blue-600 text-white font-semibold"
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Add rule
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-6 min-w-0" aria-label="BugRicer Rules list">
                {(
                  [
                    {
                      key: 'pending',
                      title: 'Not acknowledged',
                      hint: 'Rules that still need your response',
                      rules: pendingRules,
                      tone: 'pending' as const,
                    },
                    {
                      key: 'doubt',
                      title: 'Doubt',
                      hint: 'Rules you marked as doubt',
                      rules: doubtRules,
                      tone: 'other' as const,
                    },
                    {
                      key: 'acknowledged',
                      title: 'Acknowledged',
                      hint: 'Rules you have already acknowledged',
                      rules: acknowledgedRules,
                      tone: 'done' as const,
                    },
                    {
                      key: 'not_required',
                      title: 'Not required',
                      hint: 'Marked not required for you',
                      rules: notRequiredRules,
                      tone: 'other' as const,
                    },
                    {
                      key: 'reference',
                      title: 'For reference',
                      hint: 'No response required from you',
                      rules: referenceRules,
                      tone: 'ref' as const,
                    },
                  ] as const
                )
                  .filter((section) => section.rules.length > 0)
                  .map((section) => (
                    <section
                      key={section.key}
                      id={`codo-section-${section.key}`}
                      className="min-w-0 flex scroll-mt-24 flex-col gap-3"
                    >
                      <div className="flex flex-wrap items-center gap-2 px-0.5">
                        <h2
                          className={cn(
                            'text-sm font-bold tracking-tight',
                            section.tone === 'pending' &&
                              'text-amber-800 dark:text-amber-200',
                            section.tone === 'done' &&
                              'text-emerald-800 dark:text-emerald-200',
                            section.tone === 'other' &&
                              'text-slate-700 dark:text-slate-200',
                            section.tone === 'ref' &&
                              'text-muted-foreground'
                          )}
                        >
                          {section.title}
                        </h2>
                        <span
                          className={cn(
                            'inline-flex h-6 min-w-6 items-center justify-center rounded-xl px-2 text-xs font-semibold tabular-nums',
                            section.tone === 'pending' &&
                              'bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200',
                            section.tone === 'done' &&
                              'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200',
                            section.tone === 'other' &&
                              'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
                            section.tone === 'ref' &&
                              'bg-muted text-muted-foreground'
                          )}
                        >
                          {section.rules.length}
                        </span>
                        <span className="text-xs text-muted-foreground">{section.hint}</span>
                      </div>
                      <div className="grid gap-2 sm:gap-3 grid-cols-1 min-w-0">
                        {section.rules.map((rule, index) =>
                          renderRuleCard(rule, section.key, section.rules, index)
                        )}
                      </div>
                    </section>
                  ))}
              </div>
            )}
          </TabsContent>
        </Tabs>

      <CodoRuleDialog
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
        mode={dialogMode}
        initial={editing}
        defaultPhase={defaultPhase}
        onSubmit={handleSave}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent className="rounded-2xl w-[calc(100%-1.5rem)] max-w-[400px] mx-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete CODO rule?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes{' '}
              <span className="font-semibold text-foreground">
                {deleteTarget?.title}
              </span>{' '}
              from the shared catalog. Project compliance checkmarks are not changed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl" disabled={deleting}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                confirmDelete();
              }}
              disabled={deleting}
            >
              {deleting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Deleting…
                </>
              ) : (
                'Delete'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
