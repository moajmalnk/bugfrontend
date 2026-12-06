import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import {
  whatsappService,
  type ProjectWhatsAppShareData,
} from "@/services/whatsappService";
import {
  ArrowLeft,
  Check,
  ClipboardCopy,
  FileText,
  Loader2,
  Pin,
  Share2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export type ProjectCopyKind = "full" | "pin" | "daily";

type LoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: ProjectWhatsAppShareData }
  | { status: "error" };

type DailyNotes = {
  testingStatus: string;
  blocker: string;
  focusNext: string;
};

const EMPTY_DAILY_NOTES: DailyNotes = {
  testingStatus: "",
  blocker: "",
  focusNext: "",
};

/**
 * Why: Prefill answerable defaults from live counts so testers/devs edit
 * today’s truth instead of starting from empty placeholders.
 */
function buildDailyNotesDefaults(data: ProjectWhatsAppShareData): DailyNotes {
  const open = Number(data.openBugs ?? 0);
  const raisedToday = Number(data.bugsRaisedToday ?? 0);
  const fixed = Number(data.fixedBugs ?? 0);
  const retestsPending =
    data.retestsPending != null ? Number(data.retestsPending) : 0;
  const statusLines: string[] = [];

  if (raisedToday > 0) {
    statusLines.push(
      `${raisedToday} new bug${raisedToday === 1 ? "" : "s"} raised today.`
    );
  } else {
    statusLines.push("No new bugs raised today.");
  }

  if (open > 0) {
    statusLines.push(
      `${open} open bug${open === 1 ? "" : "s"} remain under testing / fix cycle.`
    );
  } else {
    statusLines.push("No open bugs at the moment.");
  }

  if (retestsPending > 0) {
    statusLines.push(
      `${retestsPending} fixed bug${retestsPending === 1 ? "" : "s"} pending retest.`
    );
  } else if (fixed > 0) {
    statusLines.push("Retests are up to date for fixed bugs.");
  }

  statusLines.push(
    "Further testing will continue after the next build / update."
  );

  let blocker = "None reported.";
  if (retestsPending > 0 && open > 0) {
    blocker = `Waiting on fixes and ${retestsPending} pending retest${retestsPending === 1 ? "" : "s"}.`;
  } else if (retestsPending > 0) {
    blocker = `Waiting on ${retestsPending} pending retest${retestsPending === 1 ? "" : "s"}.`;
  } else if (open > 20) {
    blocker = "High open-bug volume — prioritising critical flows.";
  }

  let focusNext = "Continue regression and critical-path testing.";
  if (retestsPending > 0) {
    focusNext = "Complete pending retests, then continue open-bug verification.";
  } else if (open > 0) {
    focusNext = "Verify open bugs and retest newly fixed items.";
  } else {
    focusNext = "Smoke-test the next build and monitor regressions.";
  }

  return {
    testingStatus: statusLines.join("\n").slice(0, 800),
    blocker: blocker.slice(0, 240),
    focusNext: focusNext.slice(0, 240),
  };
}

interface ProjectCopyDialogProps {
  project: { id: string; name: string } | null;
  onClose: () => void;
  loadData: () => Promise<ProjectWhatsAppShareData>;
}

async function writeClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.left = "-9999px";
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  ta.remove();
}

/**
 * Why: Copy on project cards must choose full WhatsApp briefing, short pin
 * message, or Daily QA report. Daily asks testers/devs for today's notes
 * (status, blocker, next focus) that BugRicer cannot know automatically.
 */
export function ProjectCopyDialog({
  project,
  onClose,
  loadData,
}: ProjectCopyDialogProps) {
  const open = project !== null;
  const [load, setLoad] = useState<LoadState>({ status: "idle" });
  const [busyKind, setBusyKind] = useState<ProjectCopyKind | null>(null);
  const [copiedKind, setCopiedKind] = useState<ProjectCopyKind | null>(null);
  const [step, setStep] = useState<"choose" | "daily">("choose");
  const [dailyNotes, setDailyNotes] = useState<DailyNotes>(EMPTY_DAILY_NOTES);
  const requestIdRef = useRef(0);
  const copiedTimerRef = useRef<number | null>(null);

  const resetState = useCallback(() => {
    requestIdRef.current += 1;
    setLoad({ status: "idle" });
    setBusyKind(null);
    setCopiedKind(null);
    setStep("choose");
    setDailyNotes(EMPTY_DAILY_NOTES);
    if (copiedTimerRef.current != null) {
      window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = null;
    }
  }, []);

  const fetchData = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoad({ status: "loading" });
    try {
      const data = await loadData();
      if (requestId === requestIdRef.current) {
        setLoad({ status: "ready", data });
      }
    } catch {
      if (requestId === requestIdRef.current) {
        setLoad({ status: "error" });
      }
    }
  }, [loadData]);

  useEffect(() => {
    if (!open) {
      resetState();
      return;
    }
    void fetchData();
    // Re-run only when a different project opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, project?.id]);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current != null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const handleClose = useCallback(() => {
    if (busyKind) return;
    resetState();
    onClose();
  }, [busyKind, onClose, resetState]);

  const markCopied = useCallback((kind: ProjectCopyKind) => {
    setCopiedKind(kind);
    if (copiedTimerRef.current != null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    copiedTimerRef.current = window.setTimeout(() => {
      setCopiedKind((current) => (current === kind ? null : current));
      copiedTimerRef.current = null;
    }, 2000);
  }, []);

  const handleCopy = useCallback(
    async (kind: Exclude<ProjectCopyKind, "daily">) => {
      if (busyKind || load.status !== "ready") return;
      setBusyKind(kind);
      try {
        const text =
          kind === "pin"
            ? whatsappService.formatProjectPinMessage(load.data)
            : whatsappService.formatProjectShareMessage(load.data);

        await writeClipboard(text);
        markCopied(kind);

        toast({
          title:
            kind === "pin" ? "Pin message copied" : "Project details copied",
          description:
            kind === "pin"
              ? `Paste in WhatsApp group “Bugs | ${load.data.projectName}”, then pin the message.`
              : "Full project briefing is on your clipboard — paste anywhere.",
        });
      } catch (error) {
        console.error("Failed to copy project message:", error);
        toast({
          title: "Copy failed",
          description: "Could not copy the message. Please try again.",
          variant: "destructive",
        });
      } finally {
        setBusyKind(null);
      }
    },
    [busyKind, load, markCopied]
  );

  const handleCopyDaily = useCallback(async () => {
    if (busyKind || load.status !== "ready") return;
    setBusyKind("daily");
    try {
      const text = whatsappService.formatDailyQaReportMessage(load.data, {
        testingStatus: dailyNotes.testingStatus,
        blocker: dailyNotes.blocker,
        focusNext: dailyNotes.focusNext,
      });
      await writeClipboard(text);
      markCopied("daily");
      setStep("choose");
      setDailyNotes(EMPTY_DAILY_NOTES);
      toast({
        title: "Daily report copied",
        description:
          "Bug counts from BugRicer plus today’s notes — paste into the group.",
      });
    } catch (error) {
      console.error("Failed to copy daily report:", error);
      toast({
        title: "Copy failed",
        description: "Could not copy the daily report. Please try again.",
        variant: "destructive",
      });
    } finally {
      setBusyKind(null);
    }
  }, [busyKind, dailyNotes, load, markCopied]);

  const groupLabel = project ? `Bugs | ${project.name}` : "Bugs | …";
  const isLoading = load.status === "loading" || load.status === "idle";
  const isReady = load.status === "ready";
  const isError = load.status === "error";
  const readyData = load.status === "ready" ? load.data : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) handleClose();
      }}
    >
      <DialogContent
        className="w-[calc(100%-1.5rem)] max-w-[600px] rounded-2xl gap-0 p-0 overflow-hidden"
        showCloseButton={!busyKind}
      >
        <DialogHeader className="px-5 pt-5 pb-3 sm:px-6 sm:pt-6 border-b border-border/60">
          <DialogTitle className="text-lg sm:text-xl pr-8">
            {step === "daily"
              ? "Daily report — today’s notes"
              : "Share project message"}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {step === "daily" ? (
              <>
                Bug counts are filled automatically for{" "}
                <span className="font-medium text-foreground">
                  {project?.name}
                </span>
                . Add what only the team knows for today, then copy.
              </>
            ) : (
              <>
                Copy for the internal WhatsApp group{" "}
                <span className="font-medium text-foreground">{groupLabel}</span>{" "}
                (testers, developers, team lead, CRM — no client).
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="px-5 py-4 sm:px-6 sm:py-5 grid grid-cols-12 gap-4 max-h-[min(70vh,560px)] overflow-y-auto custom-scrollbar">
          {isLoading && (
            <div className="col-span-12 flex flex-col items-center justify-center gap-3 py-10 text-muted-foreground">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
              <p className="text-sm">Loading project details…</p>
            </div>
          )}

          {isError && (
            <div className="col-span-12 flex flex-col items-center gap-3 py-8 text-center">
              <p className="text-sm text-destructive">
                Could not load project details.
              </p>
              <Button
                type="button"
                variant="outline"
                className="rounded-xl"
                onClick={() => void fetchData()}
              >
                Retry
              </Button>
            </div>
          )}

          {isReady && step === "choose" && (
            <>
              <button
                type="button"
                disabled={!!busyKind}
                onClick={() => void handleCopy("full")}
                className={cn(
                  "col-span-12 rounded-2xl border border-border bg-card p-4 text-left transition-all",
                  "hover:border-emerald-400/60 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50",
                  "disabled:opacity-60 disabled:pointer-events-none",
                  "grid grid-cols-12 gap-3 items-start"
                )}
              >
                <span className="col-span-12 sm:col-span-1 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shrink-0">
                  {busyKind === "full" ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : copiedKind === "full" ? (
                    <Check className="h-5 w-5" />
                  ) : (
                    <ClipboardCopy className="h-5 w-5" />
                  )}
                </span>
                <span className="col-span-12 sm:col-span-11 min-w-0">
                  <span className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-foreground">
                      {copiedKind === "full"
                        ? "Copied full details"
                        : "Copy all project details"}
                    </span>
                    <Share2 className="h-3.5 w-3.5 text-muted-foreground" />
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    Full briefing: timeline, analytics, team, compliance, links —
                    paste into the group or anywhere.
                  </span>
                </span>
              </button>

              <button
                type="button"
                disabled={!!busyKind}
                onClick={() => void handleCopy("pin")}
                className={cn(
                  "col-span-12 rounded-2xl border border-border bg-card p-4 text-left transition-all",
                  "hover:border-amber-400/60 hover:bg-amber-50/50 dark:hover:bg-amber-950/20",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50",
                  "disabled:opacity-60 disabled:pointer-events-none",
                  "grid grid-cols-12 gap-3 items-start"
                )}
              >
                <span className="col-span-12 sm:col-span-1 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white shrink-0">
                  {busyKind === "pin" ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : copiedKind === "pin" ? (
                    <Check className="h-5 w-5" />
                  ) : (
                    <Pin className="h-5 w-5" />
                  )}
                </span>
                <span className="col-span-12 sm:col-span-11 min-w-0">
                  <span className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-foreground">
                      {copiedKind === "pin"
                        ? "Copied pin message"
                        : "Copy pin message"}
                    </span>
                    <Pin className="h-3.5 w-3.5 text-muted-foreground" />
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    Short status for pinning in{" "}
                    <span className="font-medium text-foreground">
                      {groupLabel}
                    </span>
                    : bugs, deadline, team, compliance. Paste → long-press → Pin.
                  </span>
                </span>
              </button>

              <button
                type="button"
                disabled={!!busyKind}
                onClick={() => {
                  if (load.status === "ready") {
                    setDailyNotes(buildDailyNotesDefaults(load.data));
                  }
                  setStep("daily");
                }}
                className={cn(
                  "col-span-12 rounded-2xl border border-border bg-card p-4 text-left transition-all",
                  "hover:border-sky-400/60 hover:bg-sky-50/50 dark:hover:bg-sky-950/20",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50",
                  "disabled:opacity-60 disabled:pointer-events-none",
                  "grid grid-cols-12 gap-3 items-start"
                )}
              >
                <span className="col-span-12 sm:col-span-1 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shrink-0">
                  {copiedKind === "daily" ? (
                    <Check className="h-5 w-5" />
                  ) : (
                    <FileText className="h-5 w-5" />
                  )}
                </span>
                <span className="col-span-12 sm:col-span-11 min-w-0">
                  <span className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-foreground">
                      {copiedKind === "daily"
                        ? "Copied daily report"
                        : "Copy Daily Report"}
                    </span>
                    <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    Opens 3 prefilled questions (status, blocker, next) from
                    live counts — answer/edit, then copy the QA report.
                  </span>
                </span>
              </button>
            </>
          )}

          {isReady && step === "daily" && readyData && (
            <>
              <div className="col-span-12 rounded-2xl border border-sky-200/70 bg-sky-50/60 px-4 py-3 text-sm dark:border-sky-900/50 dark:bg-sky-950/30">
                <p className="font-medium text-foreground">
                  Auto-filled for {readyData.projectName}
                </p>
                <p className="mt-1 text-muted-foreground text-xs leading-relaxed">
                  Raised today {readyData.bugsRaisedToday ?? 0} · Total{" "}
                  {readyData.totalBugs ?? 0} · Fixed {readyData.fixedBugs ?? 0}{" "}
                  · Open {readyData.openBugs ?? 0}
                  {readyData.deadlineDateLabel &&
                  readyData.deadlineDateLabel !== "Not set"
                    ? ` · Deadline ${readyData.deadlineDateLabel}`
                    : ""}
                </p>
              </div>

              <div className="col-span-12 space-y-2">
                <Label htmlFor="daily-testing-status" className="text-sm">
                  Q1. What is today’s testing status?
                </Label>
                <Textarea
                  id="daily-testing-status"
                  className="min-h-[110px] rounded-xl resize-y"
                  maxLength={800}
                  disabled={!!busyKind}
                  value={dailyNotes.testingStatus}
                  onChange={(e) =>
                    setDailyNotes((prev) => ({
                      ...prev,
                      testingStatus: e.target.value.slice(0, 800),
                    }))
                  }
                />
                <p className="text-[11px] text-muted-foreground">
                  Prefills from live bug counts — edit with APK / KT / build
                  notes (one line per point).
                </p>
              </div>

              <div className="col-span-12 space-y-2">
                <Label htmlFor="daily-blocker" className="text-sm">
                  Q2. What is blocking testing right now?
                </Label>
                <Input
                  id="daily-blocker"
                  className="h-10 rounded-xl"
                  maxLength={240}
                  disabled={!!busyKind}
                  value={dailyNotes.blocker}
                  onChange={(e) =>
                    setDailyNotes((prev) => ({
                      ...prev,
                      blocker: e.target.value.slice(0, 240),
                    }))
                  }
                />
                <p className="text-[11px] text-muted-foreground">
                  Prefill is suggested from open/retest counts — change to APK,
                  KT, access, or “None reported.”
                </p>
              </div>

              <div className="col-span-12 space-y-2">
                <Label htmlFor="daily-focus-next" className="text-sm">
                  Q3. What is the focus for next?
                </Label>
                <Input
                  id="daily-focus-next"
                  className="h-10 rounded-xl"
                  maxLength={240}
                  disabled={!!busyKind}
                  value={dailyNotes.focusNext}
                  onChange={(e) =>
                    setDailyNotes((prev) => ({
                      ...prev,
                      focusNext: e.target.value.slice(0, 240),
                    }))
                  }
                />
                <p className="text-[11px] text-muted-foreground">
                  Suggested next step from current backlog — adjust before copy.
                </p>
              </div>
            </>
          )}
        </div>

        <div className="px-5 py-3 sm:px-6 border-t border-border/60 flex flex-wrap justify-end gap-2">
          {step === "daily" ? (
            <>
              <Button
                type="button"
                variant="outline"
                className="rounded-xl"
                disabled={!!busyKind}
                onClick={() => {
                  setStep("choose");
                  setDailyNotes(EMPTY_DAILY_NOTES);
                }}
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </Button>
              <Button
                type="button"
                className="rounded-xl"
                disabled={!!busyKind || !isReady}
                onClick={() => void handleCopyDaily()}
              >
                {busyKind === "daily" ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <FileText className="h-4 w-4 mr-2" />
                )}
                Copy daily report
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="rounded-xl"
              disabled={!!busyKind}
              onClick={handleClose}
            >
              Close
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
