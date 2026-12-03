import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import {
  AlertCircle,
  Calendar,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  Save,
  Smartphone,
  Monitor,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/use-toast";
import { isSuperAdminUser } from "@/lib/roleBadge";
import { cn } from "@/lib/utils";
import type { User } from "@/types";
import {
  webPerformanceReportService,
  webPerformanceScreenshotUrl,
  type WebPerformanceOutcome,
  type WebPerformanceReport,
} from "@/services/webPerformanceReportService";

type WebPerformanceReportSectionProps = {
  projectId: string;
  currentUser: User | null;
};

type ScoreFields = {
  mobile_performance: string;
  desktop_performance: string;
  mobile_accessibility: string;
  desktop_accessibility: string;
  mobile_best_practices: string;
  desktop_best_practices: string;
  mobile_seo: string;
  desktop_seo: string;
};

const EMPTY_SCORES: ScoreFields = {
  mobile_performance: "",
  desktop_performance: "",
  mobile_accessibility: "",
  desktop_accessibility: "",
  mobile_best_practices: "",
  desktop_best_practices: "",
  mobile_seo: "",
  desktop_seo: "",
};

function clampScoreInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 3);
  if (digits === "") return "";
  const n = Math.min(100, parseInt(digits, 10));
  return String(n);
}

function parseOptionalScore(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function reportToScores(r: WebPerformanceReport | null): ScoreFields {
  if (!r) return { ...EMPTY_SCORES };
  const f = (v: number | null) => (v != null ? String(v) : "");
  return {
    mobile_performance: f(r.mobile_performance),
    desktop_performance: f(r.desktop_performance),
    mobile_accessibility: f(r.mobile_accessibility),
    desktop_accessibility: f(r.desktop_accessibility),
    mobile_best_practices: f(r.mobile_best_practices),
    desktop_best_practices: f(r.desktop_best_practices),
    mobile_seo: f(r.mobile_seo),
    desktop_seo: f(r.desktop_seo),
  };
}

function ScoreInput({
  id,
  label,
  value,
  onChange,
  disabled,
  required,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  required?: boolean;
}) {
  return (
    <div className="min-w-0">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
        {required ? <span className="text-destructive"> *</span> : null}
      </Label>
      <Input
        id={id}
        inputMode="numeric"
        maxLength={3}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(clampScoreInput(e.target.value))}
        className="rounded-xl mt-1 tabular-nums"
        placeholder="—"
      />
    </div>
  );
}

export function WebPerformanceReportSection({
  projectId,
  currentUser,
}: WebPerformanceReportSectionProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reports, setReports] = useState<WebPerformanceReport[]>([]);
  const [viewerIsSuperAdmin, setViewerIsSuperAdmin] = useState(false);
  const [editWindowHours, setEditWindowHours] = useState(48);

  const [selectedAuditDate, setSelectedAuditDate] = useState(() =>
    format(new Date(), "yyyy-MM-dd")
  );
  const [outcome, setOutcome] = useState<WebPerformanceOutcome | "">("");
  const [scores, setScores] = useState<ScoreFields>({ ...EMPTY_SCORES });
  const [notes, setNotes] = useState("");
  const [mobileShot, setMobileShot] = useState<File | null>(null);
  const [desktopShot, setDesktopShot] = useState<File | null>(null);

  const isSuperAdmin =
    viewerIsSuperAdmin || isSuperAdminUser(currentUser ?? undefined);

  const existingForDate = useMemo(
    () => reports.find((r) => r.audit_date === selectedAuditDate) ?? null,
    [reports, selectedAuditDate]
  );

  const loadFormFromReport = useCallback((r: WebPerformanceReport | null) => {
    if (!r) {
      setOutcome("");
      setScores({ ...EMPTY_SCORES });
      setNotes("");
      setMobileShot(null);
      setDesktopShot(null);
      return;
    }
    setOutcome(r.outcome);
    setScores(reportToScores(r));
    setNotes(r.notes ?? "");
    setMobileShot(null);
    setDesktopShot(null);
  }, []);

  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const data = await webPerformanceReportService.list(projectId);
      setReports(data.reports);
      setViewerIsSuperAdmin(data.viewer_is_super_admin);
      setEditWindowHours(data.edit_window_hours);
    } catch {
      toast({
        title: "Could not load audit reports",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void fetchReports();
  }, [fetchReports]);

  useEffect(() => {
    loadFormFromReport(existingForDate);
  }, [existingForDate, loadFormFromReport]);

  const editState = useMemo(() => {
    if (!existingForDate) {
      return {
        mode: "create" as const,
        canEditAll: true,
        canFillGapsOnly: false,
        locked: false,
      };
    }
    if (existingForDate.edit_window_open) {
      return {
        mode: "update" as const,
        canEditAll: true,
        canFillGapsOnly: false,
        locked: false,
      };
    }
    if (isSuperAdmin) {
      return {
        mode: "update" as const,
        canEditAll: false,
        canFillGapsOnly: true,
        locked: false,
      };
    }
    return {
      mode: "update" as const,
      canEditAll: false,
      canFillGapsOnly: false,
      locked: true,
    };
  }, [existingForDate, isSuperAdmin]);

  const fieldDisabled = (hasExistingValue: boolean) => {
    if (editState.canEditAll) return false;
    if (editState.canFillGapsOnly) return hasExistingValue;
    return true;
  };

  const isValid = useMemo(() => {
    if (!outcome) return false;
    if (!selectedAuditDate) return false;
    if (outcome === "completed") {
      return Boolean(scores.mobile_performance && scores.desktop_performance);
    }
    return notes.trim().length > 0;
  }, [outcome, selectedAuditDate, scores, notes]);

  const handleSave = async () => {
    if (saving || !isValid || editState.locked) return;
    setSaving(true);
    try {
      const payload = {
        project_id: projectId,
        outcome: outcome as WebPerformanceOutcome,
        audit_date: selectedAuditDate,
        mobile_performance: parseOptionalScore(scores.mobile_performance),
        desktop_performance: parseOptionalScore(scores.desktop_performance),
        mobile_accessibility: parseOptionalScore(scores.mobile_accessibility),
        desktop_accessibility: parseOptionalScore(scores.desktop_accessibility),
        mobile_best_practices: parseOptionalScore(scores.mobile_best_practices),
        desktop_best_practices: parseOptionalScore(scores.desktop_best_practices),
        mobile_seo: parseOptionalScore(scores.mobile_seo),
        desktop_seo: parseOptionalScore(scores.desktop_seo),
        notes: notes.trim() || null,
        mobile_screenshot: mobileShot,
        desktop_screenshot: desktopShot,
      };

      if (existingForDate) {
        await webPerformanceReportService.update({
          ...payload,
          id: existingForDate.id,
        });
        toast({ title: "Audit report updated" });
      } else {
        await webPerformanceReportService.create(payload);
        toast({ title: "Audit report saved" });
      }
      await fetchReports();
    } catch (err: unknown) {
      const message =
        err && typeof err === "object" && "response" in err
          ? (err as { response?: { data?: { message?: string } } }).response?.data
              ?.message
          : null;
      toast({
        title: "Save failed",
        description: message || "Try again or contact Super Admin.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-border/70 bg-muted/30 py-10 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading audit history…
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border/70 bg-card/50 p-4">
      <div className="space-y-1">
        <p className="text-sm font-semibold">Lighthouse audit report</p>
        <p className="text-xs text-muted-foreground">
          Record whether DoD is met, current scores, and Incognito screenshots
          keyed by audit date. Edits allowed for {editWindowHours} hours; after
          that only Super Admin can fill missing fields.
        </p>
      </div>

      {existingForDate && !existingForDate.edit_window_open && (
        <div
          className={cn(
            "rounded-xl border px-3 py-2 text-xs flex items-start gap-2",
            isSuperAdmin
              ? "border-amber-200/80 bg-amber-50/80 text-amber-950 dark:border-amber-800/50 dark:bg-amber-950/25 dark:text-amber-100"
              : "border-slate-200/80 bg-slate-50/80 text-slate-800 dark:border-slate-700/50 dark:bg-slate-900/40 dark:text-slate-200"
          )}
        >
          <Lock className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            {isSuperAdmin
              ? `Edit window closed. You may add scores, notes, or screenshots that were never saved for ${selectedAuditDate}. Existing values cannot be changed.`
              : `This report for ${selectedAuditDate} is locked. Ask a Super Admin to complete any missing evidence.`}
          </span>
        </div>
      )}

      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-12 sm:col-span-6">
          <Label htmlFor="audit-date" className="text-xs text-muted-foreground">
            Audit date (Incognito run)
          </Label>
          <div className="relative mt-1">
            <Calendar className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="audit-date"
              type="date"
              value={selectedAuditDate}
              disabled={Boolean(existingForDate)}
              onChange={(e) => setSelectedAuditDate(e.target.value)}
              className="rounded-xl pl-9"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-xl mt-2"
            onClick={() => {
              const today = format(new Date(), "yyyy-MM-dd");
              setSelectedAuditDate(today);
            }}
          >
            <Plus className="mr-2 h-3.5 w-3.5" />
            New audit date
          </Button>
        </div>

        <div className="col-span-12 sm:col-span-6 flex flex-col gap-2">
          <Label className="text-xs text-muted-foreground">
            Did you meet DoD (Performance ≥ 95 Mobile & Desktop)?
          </Label>
          <RadioGroup
            value={outcome}
            onValueChange={(v) => setOutcome(v as WebPerformanceOutcome)}
            className="grid grid-cols-1 gap-2"
          >
            <label
              className={cn(
                "flex items-center gap-3 rounded-xl border px-3 py-2.5 cursor-pointer",
                outcome === "completed" && "border-emerald-400/70 bg-emerald-50/50 dark:bg-emerald-950/20",
                fieldDisabled(Boolean(existingForDate?.outcome)) && "opacity-60 cursor-not-allowed"
              )}
            >
              <RadioGroupItem
                value="completed"
                id="outcome-completed"
                disabled={fieldDisabled(Boolean(existingForDate?.outcome))}
              />
              <span className="text-sm font-medium">Yes — met DoD</span>
            </label>
            <label
              className={cn(
                "flex items-center gap-3 rounded-xl border px-3 py-2.5 cursor-pointer",
                outcome === "not_completed" && "border-amber-400/70 bg-amber-50/50 dark:bg-amber-950/20",
                fieldDisabled(Boolean(existingForDate?.outcome)) && "opacity-60 cursor-not-allowed"
              )}
            >
              <RadioGroupItem
                value="not_completed"
                id="outcome-not-completed"
                disabled={fieldDisabled(Boolean(existingForDate?.outcome))}
              />
              <span className="text-sm font-medium">Not yet — did not meet DoD</span>
            </label>
          </RadioGroup>
        </div>
      </div>

      {outcome === "completed" && (
        <div className="grid grid-cols-12 gap-4">
          <div className="col-span-12 sm:col-span-6 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5" /> Mobile scores
            </p>
            <div className="grid grid-cols-2 gap-3">
              <ScoreInput
                id="m-perf"
                label="Performance"
                required
                value={scores.mobile_performance}
                disabled={fieldDisabled(existingForDate?.mobile_performance != null)}
                onChange={(v) => setScores((s) => ({ ...s, mobile_performance: v }))}
              />
              <ScoreInput
                id="m-a11y"
                label="Accessibility"
                value={scores.mobile_accessibility}
                disabled={fieldDisabled(existingForDate?.mobile_accessibility != null)}
                onChange={(v) => setScores((s) => ({ ...s, mobile_accessibility: v }))}
              />
              <ScoreInput
                id="m-bp"
                label="Best practices"
                value={scores.mobile_best_practices}
                disabled={fieldDisabled(existingForDate?.mobile_best_practices != null)}
                onChange={(v) => setScores((s) => ({ ...s, mobile_best_practices: v }))}
              />
              <ScoreInput
                id="m-seo"
                label="SEO"
                value={scores.mobile_seo}
                disabled={fieldDisabled(existingForDate?.mobile_seo != null)}
                onChange={(v) => setScores((s) => ({ ...s, mobile_seo: v }))}
              />
            </div>
          </div>

          <div className="col-span-12 sm:col-span-6 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300 flex items-center gap-1.5">
              <Monitor className="h-3.5 w-3.5" /> Desktop scores
            </p>
            <div className="grid grid-cols-2 gap-3">
              <ScoreInput
                id="d-perf"
                label="Performance"
                required
                value={scores.desktop_performance}
                disabled={fieldDisabled(existingForDate?.desktop_performance != null)}
                onChange={(v) => setScores((s) => ({ ...s, desktop_performance: v }))}
              />
              <ScoreInput
                id="d-a11y"
                label="Accessibility"
                value={scores.desktop_accessibility}
                disabled={fieldDisabled(existingForDate?.desktop_accessibility != null)}
                onChange={(v) => setScores((s) => ({ ...s, desktop_accessibility: v }))}
              />
              <ScoreInput
                id="d-bp"
                label="Best practices"
                value={scores.desktop_best_practices}
                disabled={fieldDisabled(existingForDate?.desktop_best_practices != null)}
                onChange={(v) => setScores((s) => ({ ...s, desktop_best_practices: v }))}
              />
              <ScoreInput
                id="d-seo"
                label="SEO"
                value={scores.desktop_seo}
                disabled={fieldDisabled(existingForDate?.desktop_seo != null)}
                onChange={(v) => setScores((s) => ({ ...s, desktop_seo: v }))}
              />
            </div>
          </div>
        </div>
      )}

      {outcome === "not_completed" && (
        <div className="space-y-2">
          <Label htmlFor="perf-notes" className="text-xs text-muted-foreground">
            What is blocking DoD? <span className="text-destructive">*</span>
          </Label>
          <Textarea
            id="perf-notes"
            value={notes}
            disabled={fieldDisabled(Boolean(existingForDate?.notes?.trim()))}
            onChange={(e) => setNotes(e.target.value.slice(0, 2000))}
            className="rounded-xl min-h-[80px]"
            placeholder="e.g. Mobile Performance 88 — LCP hero image; targeting fix this week"
          />
        </div>
      )}

      {outcome === "completed" && (
        <div className="grid grid-cols-12 gap-4">
          <ScreenshotField
            label="Mobile Lighthouse screenshot"
            existingUrl={
              existingForDate
                ? webPerformanceScreenshotUrl(
                    existingForDate.mobile_screenshot_path,
                    existingForDate.mobile_screenshot_name
                  )
                : null
            }
            file={mobileShot}
            disabled={fieldDisabled(Boolean(existingForDate?.mobile_screenshot_path))}
            onFile={(f) => setMobileShot(f)}
          />
          <ScreenshotField
            label="Desktop Lighthouse screenshot"
            existingUrl={
              existingForDate
                ? webPerformanceScreenshotUrl(
                    existingForDate.desktop_screenshot_path,
                    existingForDate.desktop_screenshot_name
                  )
                : null
            }
            file={desktopShot}
            disabled={fieldDisabled(Boolean(existingForDate?.desktop_screenshot_path))}
            onFile={(f) => setDesktopShot(f)}
          />
        </div>
      )}

      {!isValid && outcome && (
        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
          <AlertCircle className="h-3.5 w-3.5" />
          {outcome === "completed"
            ? "Enter Mobile and Desktop Performance scores to save."
            : "Add a short note when DoD is not met yet."}
        </p>
      )}

      <Button
        type="button"
        className="rounded-xl w-full sm:w-auto"
        disabled={!isValid || saving || editState.locked}
        onClick={() => void handleSave()}
      >
        {saving ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <Save className="mr-2 h-4 w-4" />
        )}
        {existingForDate ? "Update report" : "Save report"}
      </Button>

      {reports.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-border/60">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            Saved by audit date
          </p>
          <ul className="flex flex-col gap-2 max-h-40 overflow-y-auto">
            {reports.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  className={cn(
                    "w-full text-left rounded-xl border px-3 py-2 text-xs transition-colors",
                    r.audit_date === selectedAuditDate
                      ? "border-emerald-400/60 bg-emerald-50/40 dark:bg-emerald-950/20"
                      : "border-border/60 hover:bg-muted/40"
                  )}
                  onClick={() => setSelectedAuditDate(r.audit_date)}
                >
                  <span className="font-semibold tabular-nums">{r.audit_date}</span>
                  <span className="text-muted-foreground mx-2">·</span>
                  <span>
                    {r.outcome === "completed"
                      ? `M ${r.mobile_performance ?? "—"} / D ${r.desktop_performance ?? "—"}`
                      : "Not met yet"}
                  </span>
                  {!r.edit_window_open && (
                    <Lock className="inline h-3 w-3 ml-2 opacity-60" />
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function ScreenshotField({
  label,
  existingUrl,
  file,
  disabled,
  onFile,
}: {
  label: string;
  existingUrl: string | null;
  file: File | null;
  disabled?: boolean;
  onFile: (f: File | null) => void;
}) {
  const preview = file ? URL.createObjectURL(file) : existingUrl;
  return (
    <div className="col-span-12 sm:col-span-6 space-y-2 min-w-0">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {preview && (
        <img
          src={preview}
          alt=""
          className="rounded-xl border border-border/70 max-h-32 w-full object-contain bg-muted/30"
          loading="lazy"
          decoding="async"
        />
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-xl"
          disabled={disabled}
          onClick={() => document.getElementById(`file-${label}`)?.click()}
        >
          <ImagePlus className="mr-2 h-4 w-4" />
          {file || existingUrl ? "Replace" : "Upload"}
        </Button>
        <input
          id={`file-${label}`}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          disabled={disabled}
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            onFile(f);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}