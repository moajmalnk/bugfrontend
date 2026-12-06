import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { toast } from '@/components/ui/use-toast';
import { CodoIdeSetupKit } from '@/components/codo/CodoIdeSetupKit';
import { cn } from '@/lib/utils';
import {
  CODO_AGENT_EXPORT_FORMATS,
  buildCodoAgentExportContent,
  copyTextToClipboard,
  downloadTextFile,
  formatExportFileSize,
  type CodoAgentExportId,
} from '@/lib/utils/codoRulesAgentExport';
import type { CodoCommonRule, CodoRulePhase } from '@/services/codoRulesService';
import {
  Check,
  ChevronDown,
  ClipboardCopy,
  Code2,
  Copy,
  Download,
  FolderKanban,
  Link2,
  Package,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { useMemo, useState } from 'react';

type ScopeKey = 'all' | CodoRulePhase;

const SCOPE_OPTIONS: Array<{ value: ScopeKey; label: string; icon: typeof Code2 }> = [
  { value: 'all', label: 'All phases', icon: Sparkles },
  { value: 'developer', label: 'Developer', icon: Code2 },
  { value: 'tester', label: 'Tester / QA', icon: ShieldCheck },
  { value: 'project', label: 'Project', icon: FolderKanban },
];

const MULTI_DOWNLOAD_GAP_MS = 400;

type CodoExportPanelProps = {
  rules: CodoCommonRule[];
  search?: string;
};

function renderUsageStep(step: string) {
  const parts = step.split(/\*\*(.*?)\*\*/g);
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold text-foreground">
        {part}
      </strong>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}

export function CodoExportPanel({ rules, search = '' }: CodoExportPanelProps) {
  const [scope, setScope] = useState<ScopeKey>('all');
  const [selectedId, setSelectedId] = useState<CodoAgentExportId>('cursor');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedKind, setCopiedKind] = useState<'text' | 'path' | null>(null);
  const [guideOpen, setGuideOpen] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);

  const exportRules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rules.filter((r) => {
      if (!r.is_active) return false;
      if (scope !== 'all' && r.phase !== scope) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.subtitle || '').toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.rule_key.toLowerCase().includes(q)
      );
    });
  }, [rules, scope, search]);

  const selected =
    CODO_AGENT_EXPORT_FORMATS.find((f) => f.id === selectedId) ??
    CODO_AGENT_EXPORT_FORMATS[0];

  const previewContent = useMemo(
    () =>
      exportRules.length > 0
        ? buildCodoAgentExportContent(selected.id, exportRules)
        : '',
    [selected.id, exportRules]
  );
  const fileSize = previewContent ? formatExportFileSize(previewContent) : '—';
  const previewSnippet = previewContent
    ? previewContent.split('\n').slice(0, 18).join('\n')
    : '';

  const phaseCounts = useMemo(() => {
    const active = rules.filter((r) => r.is_active);
    return {
      all: active.length,
      developer: active.filter((r) => r.phase === 'developer').length,
      tester: active.filter((r) => r.phase === 'tester').length,
      project: active.filter((r) => r.phase === 'project').length,
    };
  }, [rules]);

  const runCopy = async () => {
    if (exportRules.length === 0) {
      toast({
        title: 'Nothing to export',
        description: 'No matching active rules for this scope.',
        variant: 'destructive',
      });
      return;
    }
    setBusyId('copy');
    try {
      await copyTextToClipboard(previewContent);
      setCopiedKind('text');
      window.setTimeout(() => setCopiedKind((c) => (c === 'text' ? null : c)), 2000);
      toast({
        title: 'Copied to clipboard',
        description: `Paste into ${selected.targetPath}`,
      });
    } catch (e) {
      toast({
        title: 'Copy failed',
        description: e instanceof Error ? e.message : 'Could not access clipboard',
        variant: 'destructive',
      });
    } finally {
      setBusyId(null);
    }
  };

  const runCopyPath = async () => {
    setBusyId('path');
    try {
      await copyTextToClipboard(selected.targetPath);
      setCopiedKind('path');
      window.setTimeout(() => setCopiedKind((c) => (c === 'path' ? null : c)), 2000);
      toast({
        title: 'Path copied',
        description: selected.targetPath,
      });
    } catch (e) {
      toast({
        title: 'Copy failed',
        description: e instanceof Error ? e.message : 'Could not access clipboard',
        variant: 'destructive',
      });
    } finally {
      setBusyId(null);
    }
  };

  const runDownload = () => {
    if (exportRules.length === 0) {
      toast({
        title: 'Nothing to export',
        description: 'No matching active rules for this scope.',
        variant: 'destructive',
      });
      return;
    }
    setBusyId('dl');
    try {
      downloadTextFile(selected.filename, previewContent, selected.mimeType);
      toast({
        title: 'Saved',
        description: `Move to ${selected.targetPath} · ${fileSize}`,
      });
    } catch (e) {
      toast({
        title: 'Download failed',
        description: e instanceof Error ? e.message : 'Please try again',
        variant: 'destructive',
      });
    } finally {
      setBusyId(null);
    }
  };

  const runDownloadAll = async () => {
    if (exportRules.length === 0) {
      toast({
        title: 'Nothing to export',
        description: 'No matching active rules for this scope.',
        variant: 'destructive',
      });
      return;
    }
    setBusyId('dl-all');
    try {
      for (const [index, format] of CODO_AGENT_EXPORT_FORMATS.entries()) {
        if (index > 0) {
          await new Promise((resolve) =>
            window.setTimeout(resolve, MULTI_DOWNLOAD_GAP_MS)
          );
        }
        const content = buildCodoAgentExportContent(format.id, exportRules);
        downloadTextFile(format.filename, content, format.mimeType);
      }
      toast({
        title: `${CODO_AGENT_EXPORT_FORMATS.length} IDE packs saved`,
        description:
          'Allow multiple downloads if the browser asks. Place each file at its target path.',
      });
    } catch (e) {
      toast({
        title: 'Download failed',
        description: e instanceof Error ? e.message : 'Please try again',
        variant: 'destructive',
      });
    } finally {
      setBusyId(null);
    }
  };

  const busy = busyId !== null;
  const empty = exportRules.length === 0;

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-2xl border border-gray-200/50 dark:border-gray-700/50 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm p-4 sm:p-6">
        <div className="absolute inset-0 bg-gradient-to-br from-cyan-50/50 via-transparent to-transparent dark:from-cyan-500/[0.05] pointer-events-none" />
        <div className="relative grid grid-cols-12 gap-4 items-start">
          <div className="col-span-12 lg:col-span-8 flex items-start gap-3 min-w-0">
            <div className="p-2.5 rounded-xl text-white shadow-md shrink-0 bg-gradient-to-br from-cyan-600 to-blue-700">
              <Terminal className="h-4 w-4" />
            </div>
            <div className="min-w-0 space-y-1">
              <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">
                Wire BugRicer Rules into your IDE agent
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Pick your editor, download one file, drop it at the path shown. Works with
                Cursor Project Rules, Claude Code, GitHub Copilot, Windsurf Cascade, and more.
              </p>
              <ol className="flex flex-wrap gap-2 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <li className="inline-flex items-center gap-1.5 rounded-xl border border-border/70 bg-muted/40 px-2.5 py-1">
                  <span className="tabular-nums text-foreground">1</span> Phase
                </li>
                <li className="inline-flex items-center gap-1.5 rounded-xl border border-border/70 bg-muted/40 px-2.5 py-1">
                  <span className="tabular-nums text-foreground">2</span> IDE
                </li>
                <li className="inline-flex items-center gap-1.5 rounded-xl border border-border/70 bg-muted/40 px-2.5 py-1">
                  <span className="tabular-nums text-foreground">3</span> Download
                </li>
              </ol>
            </div>
          </div>
          <div className="col-span-12 lg:col-span-4 flex flex-col gap-2 lg:items-end">
            <div className="inline-flex items-center gap-2 rounded-xl border border-border/70 bg-muted/30 px-3 py-2 text-sm">
              <Package className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              <span className="font-semibold tabular-nums text-foreground">
                {exportRules.length}
              </span>
              <span className="text-muted-foreground">rules in pack</span>
            </div>
            <Button
              type="button"
              variant="outline"
              className="h-10 w-full lg:w-auto rounded-xl text-xs font-semibold"
              disabled={busy || empty}
              onClick={() => void runDownloadAll()}
            >
              <Download className="h-3.5 w-3.5 mr-1.5" />
              {busyId === 'dl-all'
                ? 'Saving packs…'
                : `Download all ${CODO_AGENT_EXPORT_FORMATS.length} formats`}
            </Button>
          </div>
        </div>
      </div>

      {/* Step 1 — scope */}
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
          1 · Which rules?
        </p>
        <div className="flex flex-wrap gap-2">
          {SCOPE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = scope === opt.value;
            const count = phaseCounts[opt.value];
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setScope(opt.value)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'border-cyan-500/60 bg-cyan-50 text-cyan-900 dark:border-cyan-600/50 dark:bg-cyan-950/40 dark:text-cyan-100'
                    : 'border-border/70 bg-background text-muted-foreground hover:bg-muted/50'
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {opt.label}
                <span className="tabular-nums text-[11px] opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2 — IDE picker */}
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
          2 · Your IDE / agent
        </p>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 scrollbar-thin">
          {CODO_AGENT_EXPORT_FORMATS.map((format) => {
            const active = selectedId === format.id;
            return (
              <button
                key={format.id}
                type="button"
                onClick={() => {
                  setSelectedId(format.id);
                  setPreviewOpen(false);
                }}
                className={cn(
                  'shrink-0 inline-flex flex-col items-start gap-0.5 rounded-xl border px-3.5 py-2.5 text-left transition-all min-w-[8.5rem]',
                  active
                    ? 'border-foreground/25 bg-foreground text-background shadow-md'
                    : 'border-border/70 bg-background hover:bg-muted/40 text-foreground'
                )}
              >
                <span className="text-sm font-semibold leading-tight">{format.shortName}</span>
                <span
                  className={cn(
                    'font-mono text-[10px]',
                    active ? 'text-background/70' : 'text-muted-foreground'
                  )}
                >
                  {format.fileExtension}
                </span>
                {format.badge ? (
                  <Badge
                    variant="secondary"
                    className={cn(
                      'mt-1 text-[9px] uppercase tracking-wide px-1.5 py-0',
                      active && 'bg-background/20 text-background border-0'
                    )}
                  >
                    {format.badge}
                  </Badge>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 3 — focused card */}
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
          3 · Install for {selected.shortName}
        </p>

        <div className="relative overflow-hidden rounded-2xl border border-gray-200/50 dark:border-gray-700/50 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm p-4 sm:p-6 space-y-4 shadow-sm">
          <div
            className={cn(
              'absolute inset-0 bg-gradient-to-br opacity-[0.07] pointer-events-none',
              selected.accent
            )}
          />

          <div className="relative flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <div
                className={cn(
                  'p-2.5 rounded-xl text-white shadow-md shrink-0 bg-gradient-to-br',
                  selected.accent
                )}
              >
                <Terminal className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">
                    {selected.name}
                  </h3>
                  <Badge
                    variant="secondary"
                    className="font-mono text-[10px] uppercase tracking-wide px-2 py-0"
                  >
                    {selected.fileExtension}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground mt-0.5 leading-relaxed">
                  {selected.description}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-dashed border-border/80 bg-muted/30 px-3.5 py-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold font-mono text-foreground truncate">
                  {selected.filename}
                </p>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground tabular-nums">
                  {fileSize}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs text-muted-foreground min-w-0 flex-1">
                  Save to{' '}
                  <code className="text-[11px] font-mono text-foreground/90 bg-background/70 px-1.5 py-0.5 rounded-md break-all">
                    {selected.targetPath}
                  </code>
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 rounded-xl text-xs shrink-0"
                  disabled={busy}
                  onClick={() => void runCopyPath()}
                >
                  {copiedKind === 'path' ? (
                    <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5 mr-1" />
                  )}
                  {copiedKind === 'path' ? 'Path copied' : 'Copy path'}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {selected.installHint}
              </p>
            </div>

            <div className="grid grid-cols-12 gap-2">
              <Button
                type="button"
                variant="outline"
                className="col-span-12 sm:col-span-4 h-11 rounded-xl font-semibold"
                disabled={busy || empty}
                onClick={() => void runCopy()}
              >
                {copiedKind === 'text' ? (
                  <Check className="h-4 w-4 mr-2 text-emerald-600" />
                ) : (
                  <ClipboardCopy className="h-4 w-4 mr-2" />
                )}
                {copiedKind === 'text'
                  ? 'Copied'
                  : busyId === 'copy'
                    ? 'Copying…'
                    : 'Copy text'}
              </Button>
              <Button
                type="button"
                className={cn(
                  'col-span-12 sm:col-span-8 h-11 rounded-xl font-semibold text-white bg-gradient-to-r shadow-md',
                  selected.accent
                )}
                disabled={busy || empty}
                onClick={runDownload}
              >
                <Download className="h-4 w-4 mr-2" />
                {busyId === 'dl'
                  ? 'Saving…'
                  : `Download ${selected.filename}`}
              </Button>
            </div>

            {empty ? (
              <p className="text-sm text-center text-muted-foreground py-1">
                No active rules match this scope
                {search.trim() ? ' and search' : ''}.
              </p>
            ) : null}

            <Collapsible open={previewOpen} onOpenChange={setPreviewOpen}>
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5 text-left text-sm font-semibold hover:bg-muted/40 transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                    Preview file head
                  </span>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200',
                      previewOpen && 'rotate-180'
                    )}
                  />
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <pre className="mt-2 max-h-56 overflow-auto rounded-xl border border-border/70 bg-[#0d1117] px-3.5 py-3 font-mono text-[11px] leading-relaxed text-zinc-200 whitespace-pre-wrap break-words">
                  {previewSnippet || '—'}
                  {previewContent.split('\n').length > 18 ? '\n…' : ''}
                </pre>
              </CollapsibleContent>
            </Collapsible>

            <Collapsible open={guideOpen} onOpenChange={setGuideOpen}>
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5 text-left text-sm font-semibold hover:bg-muted/40 transition-colors"
                >
                  <span>How to install — step by step</span>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200',
                      guideOpen && 'rotate-180'
                    )}
                  />
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ol className="mt-3 space-y-2.5 rounded-xl border border-border/60 bg-background/60 px-3.5 py-3.5">
                  {selected.usageSteps.map((step, index) => (
                    <li
                      key={index}
                      className="flex gap-3 text-xs sm:text-sm text-muted-foreground leading-relaxed"
                    >
                      <span
                        className={cn(
                          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white bg-gradient-to-br',
                          selected.accent
                        )}
                      >
                        {index + 1}
                      </span>
                      <span className="pt-0.5">{renderUsageStep(step)}</span>
                    </li>
                  ))}
                </ol>
              </CollapsibleContent>
            </Collapsible>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
          Next · Editor Problems & Source Control
        </h2>
        <p className="text-xs text-muted-foreground">
          Same `.vscode/` kit for Cursor, Antigravity, VS Code, and Windsurf (VS Code–compatible).
          UTF-8 text only — not PDF or images.
        </p>
      </div>

      <CodoIdeSetupKit />
    </div>
  );
}
