import { useMemo, useState } from "react";
import { Check, Copy, ExternalLink, Gauge, Link2, Loader2, SquareTerminal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/use-toast";
import { copyShareText } from "@/lib/attachmentShare";
import {
  buildWebPerformanceCursorPrompt,
  resolveProjectWebUrl,
  type WebPerformanceProject,
} from "@/lib/webPerformancePrompts";
import { cn } from "@/lib/utils";
import type { User } from "@/types";
import { WebPerformanceReportSection } from "@/components/projects/WebPerformanceReportSection";

type WebPerformancePromptDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: WebPerformanceProject;
  currentUser?: User | null;
  /** Relative path including `?lighthouse=1` for shareable modal deep link */
  sharePath?: string;
};

/**
 * Why: Web project owners need a one-click Cursor/Antigravity Lighthouse prompt
 * with Mobile + Desktop ≥ 95 DoD, without leaving Project Details.
 */
export function WebPerformancePromptDialog({
  open,
  onOpenChange,
  project,
  currentUser = null,
  sharePath,
}: WebPerformancePromptDialogProps) {
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  const url = useMemo(() => resolveProjectWebUrl(project), [project]);
  const prompt = useMemo(
    () => buildWebPerformanceCursorPrompt(project),
    [project]
  );

  const handleCopyPageLink = async () => {
    if (!sharePath || copying) return;
    const absolute =
      typeof window !== "undefined"
        ? `${window.location.origin}${sharePath}`
        : sharePath;
    try {
      await copyShareText(absolute);
      setLinkCopied(true);
      toast({
        title: "Link copied",
        description: "Opens this Lighthouse audit modal for the project.",
      });
      window.setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      toast({
        title: "Copy failed",
        description: "Copy the URL from the address bar after opening Performance.",
        variant: "destructive",
      });
    }
  };

  const handleCopy = async () => {
    if (copying) return;
    setCopying(true);
    try {
      await copyShareText(prompt);
      setCopied(true);
      toast({
        title: "Prompt copied",
        description: "Paste into Cursor or Antigravity. Target: Performance ≥ 95 on Mobile and Desktop (Incognito).",
      });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({
        title: "Copy failed",
        description: "Select the prompt text and copy manually.",
        variant: "destructive",
      });
    } finally {
      setCopying(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-w-[760px] w-[calc(100%-1.5rem)] rounded-2xl max-h-[90vh] overflow-hidden p-0 gap-0 flex flex-col"
      >
        <DialogHeader className="relative shrink-0 px-5 pt-5 pb-3 pr-14 border-b border-border/60">
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Gauge className="h-5 w-5 text-emerald-600 dark:text-emerald-300" />
            Web performance — Lighthouse
          </DialogTitle>
          <DialogDescription>
            Required for web projects: Chrome Lighthouse Performance{" "}
            <span className="font-semibold text-foreground">≥ 95</span> on{" "}
            <span className="font-semibold text-foreground">Mobile</span> and{" "}
            <span className="font-semibold text-foreground">Desktop</span>. Prefer
            100. Audit in Incognito so IndexedDB/cache does not skew scores.
          </DialogDescription>
          <div className="absolute right-3 top-3 flex items-center gap-1">
            {sharePath ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 rounded-xl"
                title="Copy shareable link"
                aria-label="Copy shareable link to Lighthouse modal"
                onClick={() => void handleCopyPageLink()}
              >
                {linkCopied ? (
                  <Check className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Link2 className="h-4 w-4" />
                )}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9 rounded-xl"
              title="Close"
              aria-label="Close"
              onClick={() => onOpenChange(false)}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </DialogHeader>

        <div className="px-5 py-4 space-y-4 overflow-y-auto min-h-0 flex-1">
          <div className="grid grid-cols-12 gap-3">
            <div className="col-span-12 sm:col-span-4 rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/80 dark:bg-emerald-950/30 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800/80 dark:text-emerald-200/80">
                Target
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                95–100
              </p>
              <p className="text-xs text-muted-foreground mt-1">Performance score</p>
            </div>
            <div className="col-span-6 sm:col-span-4 rounded-2xl border border-sky-200/80 dark:border-sky-800/60 bg-sky-50/80 dark:bg-sky-950/30 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-800/80 dark:text-sky-200/80">
                Mobile
              </p>
              <p className="mt-1 text-lg font-bold text-sky-700 dark:text-sky-300">
                Required
              </p>
              <p className="text-xs text-muted-foreground mt-1">Lighthouse device = Mobile</p>
            </div>
            <div className="col-span-6 sm:col-span-4 rounded-2xl border border-violet-200/80 dark:border-violet-800/60 bg-violet-50/80 dark:bg-violet-950/30 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-800/80 dark:text-violet-200/80">
                Desktop
              </p>
              <p className="mt-1 text-lg font-bold text-violet-700 dark:text-violet-300">
                Required
              </p>
              <p className="text-xs text-muted-foreground mt-1">Separate clean run</p>
            </div>
          </div>

          <div className="rounded-2xl border border-amber-200/80 dark:border-amber-800/50 bg-amber-50/70 dark:bg-amber-950/25 px-4 py-3 text-sm text-amber-950 dark:text-amber-100">
            If Lighthouse warns about <strong>IndexedDB</strong> or stored data,
            re-run in a fresh Incognito window. Warm cache / logged-in storage can
            hide real loading problems and inflate Performance scores.
          </div>

          {project.id ? (
            <WebPerformanceReportSection
              projectId={project.id}
              currentUser={currentUser}
            />
          ) : null}

          {url ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" size="sm" className="rounded-xl">
                <a href={url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="mr-2 h-4 w-4" />
                  Open site
                </a>
              </Button>
              <span className="text-xs text-muted-foreground break-all">{url}</span>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No website URL on this project yet — paste the live URL into the
              prompt after copying, or set Domain / Website on Edit Project.
            </p>
          )}

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <SquareTerminal className="h-4 w-4 text-violet-600 dark:text-violet-300" />
              Cursor / Antigravity prompt
            </div>
            <pre
              className={cn(
                "rounded-2xl border border-border/70 bg-muted/40 dark:bg-muted/20 p-4 text-[11px] sm:text-xs leading-relaxed",
                "max-h-[280px] overflow-auto whitespace-pre-wrap break-words font-mono"
              )}
            >
              {prompt}
            </pre>
          </div>
        </div>

        <div className="shrink-0 border-t border-border/60 px-5 py-4 flex justify-center">
          <Button
            type="button"
            className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:from-emerald-700 hover:to-teal-700"
            disabled={copying}
            onClick={() => void handleCopy()}
          >
            {copying ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : copied ? (
              <Check className="mr-2 h-4 w-4" />
            ) : (
              <Copy className="mr-2 h-4 w-4" />
            )}
            {copied ? "Copied" : "Copy for Cursor / Antigravity"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
