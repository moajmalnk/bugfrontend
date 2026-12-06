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
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/DatePicker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
  buildCatalogCertificateSuggestion,
  matchCertificateRolePack,
  professionalPersonName,
  rewriteAssessmentPronouns,
  salutationFromGender,
  type CertificateSalutation,
} from "@/lib/experienceCertificateSuggestions";
import {
  buildExperienceCertificatePdf,
  DEFAULT_SIGNATORY,
  downloadExperienceCertificatePdf,
  type ExperienceCertificatePayload,
} from "@/lib/pdf/experienceCertificatePdf";
import { cn } from "@/lib/utils";
import { experienceCertificatePublicUrl } from "@/services/experienceCertificatePublicService";
import { userService } from "@/services/userService";
import type { User } from "@/types";
import {
  Award,
  Check,
  Copy,
  Download,
  Eye,
  Link2,
  Loader2,
  Share2,
  Sparkles,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

const CONTRACT_PHRASE: Record<string, string> = {
  full_time: "full-time",
  remote: "remote",
  part_time: "part-time",
  contract: "contract",
  intern: "internship",
  probation: "probation",
  freelancer: "freelance",
  other: "full-time",
};

type FormState = {
  fullName: string;
  salutation: CertificateSalutation;
  designation: string;
  employmentType: string;
  startDate: string;
  endDate: string;
  referenceNo: string;
  certificateDate: string;
  assessment: string;
  technologies: string;
  responsibilities: string;
  signatoryLabel: string;
  signatoryName: string;
  signatoryTitle: string;
  signatoryCompany: string;
};

const EMPTY_FORM: FormState = {
  fullName: "",
  salutation: "Mr",
  designation: "",
  employmentType: "full-time",
  startDate: "",
  endDate: "",
  referenceNo: "",
  certificateDate: "",
  assessment: "",
  technologies: "",
  responsibilities: "",
  signatoryLabel: DEFAULT_SIGNATORY.label,
  signatoryName: DEFAULT_SIGNATORY.name,
  signatoryTitle: DEFAULT_SIGNATORY.title,
  signatoryCompany: DEFAULT_SIGNATORY.company,
};

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Why: Prefer calendar YYYY-MM-DD as-is; for full datetimes use the local
 * calendar day so joining dates match what HR sees on the profile (no UTC shift).
 */
function isoDateOnly(value?: string | null): string {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const asDate = new Date(raw);
  if (!Number.isNaN(asDate.getTime())) {
    const y = asDate.getFullYear();
    const m = String(asDate.getMonth() + 1).padStart(2, "0");
    const day = String(asDate.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  const sliced = raw.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(sliced) ? sliced : "";
}

function formFromStoredCertificate(
  certificate: ExperienceCertificatePayload,
  fallback: FormState
): FormState {
  const salutation =
    certificate.salutation === "Mr" ||
    certificate.salutation === "Ms" ||
    certificate.salutation === "Mx"
      ? certificate.salutation
      : fallback.salutation;

  return {
    fullName: String(certificate.fullName || fallback.fullName).slice(0, 120),
    salutation,
    designation: String(certificate.designation || fallback.designation).slice(
      0,
      120
    ),
    employmentType: String(
      certificate.employmentType || fallback.employmentType
    ).slice(0, 60),
    startDate:
      isoDateOnly(certificate.startDate) || fallback.startDate,
    endDate: isoDateOnly(certificate.endDate) || fallback.endDate,
    referenceNo: String(
      certificate.referenceNo || fallback.referenceNo
    ).slice(0, 80),
    certificateDate:
      isoDateOnly(certificate.certificateDate) || fallback.certificateDate,
    assessment: String(certificate.assessment || fallback.assessment).slice(
      0,
      800
    ),
    technologies: String(
      certificate.technologies || fallback.technologies
    ).slice(0, 4000),
    responsibilities: String(
      certificate.responsibilities || fallback.responsibilities
    ).slice(0, 4000),
    signatoryLabel: String(
      certificate.signatoryLabel || fallback.signatoryLabel
    ).slice(0, 80),
    signatoryName: String(
      certificate.signatoryName || fallback.signatoryName
    ).slice(0, 80),
    signatoryTitle: String(
      certificate.signatoryTitle || fallback.signatoryTitle
    ).slice(0, 80),
    signatoryCompany: String(
      certificate.signatoryCompany || fallback.signatoryCompany
    ).slice(0, 120),
  };
}

function buildReferenceNo(userId: string | number): string {
  const year = new Date().getFullYear();
  const padded = String(userId).replace(/\D/g, "").padStart(4, "0").slice(-4);
  return `CODO/HR/EXP/${year}/${padded || "0001"}`;
}

function employmentPhrase(contractType?: string | null): string {
  const key = String(contractType || "")
    .trim()
    .toLowerCase();
  if (!key) return "full-time";
  return CONTRACT_PHRASE[key] || key.replace(/_/g, "-");
}

function roleDesignationFallback(role?: string | null): string {
  switch (String(role || "").toLowerCase()) {
    case "creator":
      return "Creative Designer";
    case "developer":
      return "Software Developer";
    case "tester":
      return "QA Engineer";
    case "admin":
      return "Administrator";
    default:
      return "Team Member";
  }
}

function linesFromText(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);
}

type CertificateAutofill = {
  job_title?: string | null;
  contract_type?: string | null;
  joining_date?: string | null;
  gender?: string | null;
  /** Bank / legal name from onboarding — preferred over username-style profile name. */
  preferred_name?: string | null;
  department?: string | null;
  created_at?: string | null;
};

/**
 * Why: Prefill every required certificate field from profile + onboarding so HR
 * can Preview/Download without retyping data we already store (fewer gaps/errors).
 */
function buildInitialForm(
  user: Pick<
    User,
    | "id"
    | "name"
    | "username"
    | "job_title"
    | "contract_type"
    | "joining_date"
    | "role"
    | "created_at"
    | "department"
  >,
  overrides?: CertificateAutofill
): FormState {
  const jobTitle = (
    overrides?.job_title ??
    user.job_title ??
    ""
  ).trim();
  const designation =
    jobTitle || roleDesignationFallback(user.role);
  const contract = overrides?.contract_type ?? user.contract_type;
  const joining =
    isoDateOnly(overrides?.joining_date ?? user.joining_date) ||
    isoDateOnly(overrides?.created_at ?? user.created_at) ||
    todayIso();
  const salutation = salutationFromGender(overrides?.gender);
  const suggested = buildCatalogCertificateSuggestion({
    designation,
    appRole: user.role,
    salutation,
  });
  const fullName = professionalPersonName(
    overrides?.preferred_name,
    user.name,
    user.username
  );

  return {
    fullName,
    salutation,
    designation: designation.slice(0, 120),
    employmentType: employmentPhrase(contract),
    startDate: joining,
    endDate: todayIso(),
    referenceNo: buildReferenceNo(user.id),
    certificateDate: todayIso(),
    assessment: suggested.assessment,
    technologies: suggested.technologies,
    responsibilities: suggested.responsibilities,
    signatoryLabel: DEFAULT_SIGNATORY.label,
    signatoryName: DEFAULT_SIGNATORY.name,
    signatoryTitle: DEFAULT_SIGNATORY.title,
    signatoryCompany: DEFAULT_SIGNATORY.company,
  };
}

function serializeForm(form: FormState): string {
  return JSON.stringify(form);
}

export type ExperienceCertificateDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Why: URL `?certificate=experience&preview=1` keeps PDF preview shareable /
   * refresh-safe; browser Back closes preview before the form (Rule 26).
   */
  previewOpen?: boolean;
  onPreviewOpenChange?: (open: boolean) => void;
  user: Pick<
    User,
    | "id"
    | "name"
    | "username"
    | "job_title"
    | "contract_type"
    | "joining_date"
    | "role"
    | "created_at"
    | "department"
  > | null;
  jobTitleFallback?: string | null;
  contractTypeFallback?: string | null;
  joiningDateFallback?: string | null;
  /** From onboarding details — drives Ms / Mr / Mx + pronoun copy. */
  genderFallback?: string | null;
  /** Prefer onboarding account-holder / legal name when profile name is a username. */
  preferredNameFallback?: string | null;
  departmentFallback?: string | null;
};

export function ExperienceCertificateDialog({
  open,
  onOpenChange,
  previewOpen: previewOpenProp = false,
  onPreviewOpenChange,
  user,
  jobTitleFallback,
  contractTypeFallback,
  joiningDateFallback,
  genderFallback,
  preferredNameFallback,
  departmentFallback,
}: ExperienceCertificateDialogProps) {
  const { toast } = useToast();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [baseline, setBaseline] = useState("");
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>(
    {}
  );
  const [generating, setGenerating] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewFilename, setPreviewFilename] = useState("");
  const [lastSuggestSource, setLastSuggestSource] = useState<"ai" | "catalog" | null>(
    null
  );
  const [publishedToken, setPublishedToken] = useState<string | null>(null);
  const [publishedPath, setPublishedPath] = useState<string | null>(null);
  const [lastPublishedAt, setLastPublishedAt] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [revokingLink, setRevokingLink] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const previewBuiltForRef = useRef<string | null>(null);
  const previewOpen = previewOpenProp;

  const revokePreviewUrl = useCallback(() => {
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setPreviewFilename("");
    previewBuiltForRef.current = null;
  }, []);

  const resetForm = useCallback(() => {
    setForm(EMPTY_FORM);
    setBaseline("");
    setErrors({});
    setGenerating(false);
    setPreviewing(false);
    setSuggesting(false);
    setDiscardOpen(false);
    revokePreviewUrl();
    setLastSuggestSource(null);
    setPublishedToken(null);
    setPublishedPath(null);
    setLastPublishedAt(null);
    setPublishing(false);
    setRevokingLink(false);
    setLinkCopied(false);
  }, [revokePreviewUrl]);

  useEffect(() => {
    if (!open || !user) {
      if (!open) resetForm();
      return;
    }
    const initial = buildInitialForm(user, {
      job_title: jobTitleFallback ?? user.job_title,
      contract_type: contractTypeFallback ?? user.contract_type,
      joining_date: joiningDateFallback ?? user.joining_date,
      gender: genderFallback,
      preferred_name: preferredNameFallback,
      department: departmentFallback ?? user.department,
      created_at: user.created_at,
    });
    setForm(initial);
    setBaseline(serializeForm(initial));
    setErrors({});
    setGenerating(false);
    setPreviewing(false);
    setSuggesting(false);
    setDiscardOpen(false);
    revokePreviewUrl();
    setLastSuggestSource("catalog");
    setPublishedToken(null);
    setPublishedPath(null);
    setLastPublishedAt(null);
    setLinkCopied(false);

    let cancelled = false;
    void (async () => {
      try {
        const active = await userService.getExperienceCertificateLink(
          String(user.id)
        );
        if (cancelled || !active) return;
        setPublishedToken(active.token);
        setPublishedPath(active.public_path);
        setLastPublishedAt(active.created_at ?? null);
        // Restore last published snapshot so dates/fields do not jump to today.
        if (active.certificate) {
          const restored = formFromStoredCertificate(active.certificate, initial);
          setForm(restored);
          setBaseline(serializeForm(restored));
          setLastSuggestSource(null);
        }
      } catch {
        // No existing link or transient failure — form still usable.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    open,
    user,
    jobTitleFallback,
    contractTypeFallback,
    joiningDateFallback,
    genderFallback,
    preferredNameFallback,
    departmentFallback,
    resetForm,
    revokePreviewUrl,
  ]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const setPreviewOpen = useCallback(
    (next: boolean) => {
      onPreviewOpenChange?.(next);
    },
    [onPreviewOpenChange]
  );

  const matchedPack = useMemo(
    () => matchCertificateRolePack(form.designation, user?.role),
    [form.designation, user?.role]
  );

  const isDirty = useMemo(
    () => Boolean(baseline) && serializeForm(form) !== baseline,
    [form, baseline]
  );

  const validateField = useCallback(
    (key: keyof FormState, value: string): string => {
      const v = value.trim();
      switch (key) {
        case "fullName":
          return v ? "" : "Full name is required";
        case "designation":
          return v ? "" : "Designation is required";
        case "employmentType":
          return v ? "" : "Employment type is required";
        case "startDate":
          return /^\d{4}-\d{2}-\d{2}$/.test(v) ? "" : "Start date is required";
        case "endDate":
          return /^\d{4}-\d{2}-\d{2}$/.test(v) ? "" : "End date is required";
        case "referenceNo":
          return v ? "" : "Reference number is required";
        case "certificateDate":
          return /^\d{4}-\d{2}-\d{2}$/.test(v)
            ? ""
            : "Certificate date is required";
        case "assessment":
          return v ? "" : "Assessment paragraph is required";
        case "responsibilities":
          return linesFromText(v).length > 0
            ? ""
            : "Add at least one responsibility";
        case "signatoryLabel":
          return v ? "" : "Signatory label is required";
        case "signatoryName":
          return v ? "" : "Signatory name is required";
        case "signatoryTitle":
          return v ? "" : "Signatory title is required";
        case "signatoryCompany":
          return v ? "" : "Company name is required";
        default:
          return "";
      }
    },
    []
  );

  const isValid = useMemo(() => {
    const required: (keyof FormState)[] = [
      "fullName",
      "designation",
      "employmentType",
      "startDate",
      "endDate",
      "referenceNo",
      "certificateDate",
      "assessment",
      "responsibilities",
      "signatoryLabel",
      "signatoryName",
      "signatoryTitle",
      "signatoryCompany",
    ];
    return required.every((key) => !validateField(key, form[key]));
  }, [form, validateField]);

  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (typeof value === "string") {
      setErrors((prev) => ({
        ...prev,
        [key]: validateField(key, value),
      }));
    }
  };

  const applySuggestion = useCallback(
    (next: {
      technologies: string;
      responsibilities: string;
      assessment: string;
      source: "ai" | "catalog";
      packLabel?: string;
    }) => {
      setForm((prev) => ({
        ...prev,
        technologies: next.technologies.slice(0, 4000),
        responsibilities: next.responsibilities.slice(0, 4000),
        assessment: next.assessment.slice(0, 800),
      }));
      setErrors((prev) => ({
        ...prev,
        technologies: "",
        responsibilities: "",
        assessment: "",
      }));
      setLastSuggestSource(next.source);
      toast({
        title:
          next.source === "ai"
            ? "AI suggestions applied"
            : "Role suggestions applied",
        description: next.packLabel
          ? `Based on ${next.packLabel}. Edit freely before download.`
          : "Edit freely before download.",
      });
    },
    [toast]
  );

  const handleSuggest = async () => {
    if (suggesting || generating || previewing) return;
    if (!form.designation.trim()) {
      setErrors((prev) => ({
        ...prev,
        designation: "Designation is required for suggestions",
      }));
      return;
    }

    setSuggesting(true);
    try {
      const data = await userService.suggestExperienceCertificate({
        designation: form.designation.trim(),
        app_role: user?.role,
        salutation: form.salutation,
        full_name: form.fullName.trim(),
        employment_type: form.employmentType.trim(),
      });
      applySuggestion({
        technologies: data.technologies,
        responsibilities: data.responsibilities,
        assessment: data.assessment,
        source: data.source,
        packLabel: data.pack_label,
      });
    } catch {
      // Instant local catalog if API fails
      const local = buildCatalogCertificateSuggestion({
        designation: form.designation,
        appRole: user?.role,
        salutation: form.salutation,
      });
      applySuggestion({
        technologies: local.technologies,
        responsibilities: local.responsibilities,
        assessment: local.assessment,
        source: "catalog",
        packLabel: local.packLabel,
      });
    } finally {
      setSuggesting(false);
    }
  };

  const requestClose = () => {
    if (generating || suggesting || previewing) return;
    if (isDirty) {
      setDiscardOpen(true);
      return;
    }
    onOpenChange(false);
  };

  const buildPayloadOrShowErrors = (): ExperienceCertificatePayload | null => {
    const nextErrors: Partial<Record<keyof FormState, string>> = {};
    (
      [
        "fullName",
        "designation",
        "employmentType",
        "startDate",
        "endDate",
        "referenceNo",
        "certificateDate",
        "assessment",
        "responsibilities",
        "signatoryLabel",
        "signatoryName",
        "signatoryTitle",
        "signatoryCompany",
      ] as const
    ).forEach((key) => {
      const err = validateField(key, form[key]);
      if (err) nextErrors[key] = err;
    });
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return null;
    }
    return {
      fullName: professionalPersonName(form.fullName),
      salutation: form.salutation,
      designation: form.designation.trim().slice(0, 120),
      employmentType: form.employmentType.trim().slice(0, 60),
      startDate: form.startDate,
      endDate: form.endDate,
      referenceNo: form.referenceNo.trim().slice(0, 80),
      certificateDate: form.certificateDate,
      assessment: form.assessment.trim().slice(0, 800),
      technologies: form.technologies.trim().slice(0, 4000),
      responsibilities: form.responsibilities.trim().slice(0, 4000),
      signatoryLabel: form.signatoryLabel.trim().slice(0, 80),
      signatoryName: form.signatoryName.trim().slice(0, 80),
      signatoryTitle: form.signatoryTitle.trim().slice(0, 80),
      signatoryCompany: form.signatoryCompany.trim().slice(0, 120),
    };
  };

  const runPreviewBuild = useCallback(async (): Promise<boolean> => {
    if (generating || suggesting || previewing || !isValid) return false;
    const payload = buildPayloadOrShowErrors();
    if (!payload) return false;

    const fingerprint = serializeForm(form);
    setPreviewing(true);
    try {
      const built = await buildExperienceCertificatePdf(payload);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return built.objectUrl;
      });
      setPreviewFilename(built.filename);
      previewBuiltForRef.current = fingerprint;
      return true;
    } catch {
      toast({
        title: "Preview failed",
        description: "Could not render the certificate. Try again.",
        variant: "destructive",
      });
      return false;
    } finally {
      setPreviewing(false);
    }
    // buildPayloadOrShowErrors closes over form/validateField — intentional per render.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- payload from current form snapshot
  }, [form, generating, suggesting, previewing, isValid, toast, validateField]);

  // Deep link / refresh: `?certificate=experience&preview=1` rebuilds the exact PDF.
  useEffect(() => {
    if (!open || !previewOpen || !isValid || previewing || generating) return;
    const fingerprint = serializeForm(form);
    if (previewBuiltForRef.current === fingerprint && previewUrl) return;
    let cancelled = false;
    void (async () => {
      const ok = await runPreviewBuild();
      if (cancelled) return;
      if (!ok) setPreviewOpen(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [
    open,
    previewOpen,
    isValid,
    form,
    previewUrl,
    previewing,
    generating,
    runPreviewBuild,
    setPreviewOpen,
  ]);

  // Leaving preview URL — drop the blob so the next open is fresh.
  useEffect(() => {
    if (!previewOpen) revokePreviewUrl();
  }, [previewOpen, revokePreviewUrl]);

  const handlePreview = async () => {
    if (previewOpen) {
      await runPreviewBuild();
      return;
    }
    const ok = await runPreviewBuild();
    if (ok) setPreviewOpen(true);
  };

  const handleGenerate = async () => {
    if (generating || suggesting || previewing || !isValid) return;
    const payload = buildPayloadOrShowErrors();
    if (!payload) return;

    setGenerating(true);
    try {
      await downloadExperienceCertificatePdf(payload);
      toast({
        title: "Certificate downloaded",
        description: "Experience certificate PDF is ready.",
      });
      setBaseline(serializeForm(form));
      onOpenChange(false);
      resetForm();
    } catch {
      toast({
        title: "Download failed",
        description: "Could not generate the certificate. Try again.",
        variant: "destructive",
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadFromPreview = async () => {
    if (!previewUrl || !previewFilename || generating) return;
    setGenerating(true);
    try {
      const a = document.createElement("a");
      a.href = previewUrl;
      a.download = previewFilename;
      a.rel = "noopener";
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast({
        title: "Certificate downloaded",
        description: "Experience certificate PDF is ready.",
      });
      setBaseline(serializeForm(form));
      onOpenChange(false);
      resetForm();
    } catch {
      toast({
        title: "Download failed",
        description: "Could not save the PDF. Try again.",
        variant: "destructive",
      });
    } finally {
      setGenerating(false);
    }
  };

  const busy = generating || suggesting || previewing || publishing || revokingLink;

  const publicVerifyUrl = useMemo(() => {
    if (publishedToken) return experienceCertificatePublicUrl(publishedToken);
    if (publishedPath && typeof window !== "undefined") {
      return `${window.location.origin}${publishedPath}`;
    }
    return null;
  }, [publishedToken, publishedPath]);

  const handlePublishLink = async () => {
    if (busy || !user || !isValid) return;
    const payload = buildPayloadOrShowErrors();
    if (!payload) return;

    setPublishing(true);
    try {
      const published = await userService.publishExperienceCertificate(
        String(user.id),
        payload
      );
      setPublishedToken(published.token);
      setPublishedPath(published.public_path);
      setLastPublishedAt(published.created_at ?? new Date().toISOString());
      setBaseline(serializeForm(form));
      setLinkCopied(false);
      toast({
        title: "Verification link published",
        description:
          "Dates and fields are saved. Reopen will load this version; edit anytime before re-publish.",
      });
    } catch (err) {
      toast({
        title: "Publish failed",
        description:
          err instanceof Error ? err.message : "Could not publish the link.",
        variant: "destructive",
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleCopyLink = async (urlOverride?: string) => {
    const url = urlOverride || publicVerifyUrl;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      toast({ title: "Link copied", description: url });
      window.setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      toast({
        title: "Copy failed",
        description: "Select and copy the link manually.",
        variant: "destructive",
      });
    }
  };

  /**
   * Why: Preview header Share publishes (if needed) then copies the public
   * verify URL so HR can send it without leaving the PDF preview.
   */
  const handleShareFromPreview = async () => {
    if (busy || !user || !isValid) return;

    if (publishedToken) {
      await handleCopyLink(experienceCertificatePublicUrl(publishedToken));
      return;
    }

    const payload = buildPayloadOrShowErrors();
    if (!payload) return;

    setPublishing(true);
    try {
      const published = await userService.publishExperienceCertificate(
        String(user.id),
        payload
      );
      setPublishedToken(published.token);
      setPublishedPath(published.public_path);
      setLastPublishedAt(published.created_at ?? new Date().toISOString());
      setBaseline(serializeForm(form));
      const url = experienceCertificatePublicUrl(published.token);
      try {
        await navigator.clipboard.writeText(url);
        setLinkCopied(true);
        window.setTimeout(() => setLinkCopied(false), 2000);
      } catch {
        /* still show published URL in toast */
      }
      toast({
        title: "Verification link ready",
        description: url,
      });
    } catch (err) {
      toast({
        title: "Share failed",
        description:
          err instanceof Error ? err.message : "Could not create the share link.",
        variant: "destructive",
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleRevokeLink = async () => {
    if (busy || !user || !publishedToken) return;
    setRevokingLink(true);
    try {
      await userService.revokeExperienceCertificateLink(String(user.id));
      setPublishedToken(null);
      setPublishedPath(null);
      setLastPublishedAt(null);
      setLinkCopied(false);
      toast({
        title: "Link revoked",
        description: "The previous verification URL no longer works.",
      });
    } catch (err) {
      toast({
        title: "Revoke failed",
        description:
          err instanceof Error ? err.message : "Could not revoke the link.",
        variant: "destructive",
      });
    } finally {
      setRevokingLink(false);
    }
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) requestClose();
          else onOpenChange(true);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="max-w-[720px] w-[calc(100%-1.5rem)] rounded-2xl max-h-[90vh] overflow-hidden p-0 gap-0 flex flex-col"
          onPointerDownOutside={(e) => {
            if (busy || isDirty) e.preventDefault();
            if (isDirty && !busy) setDiscardOpen(true);
          }}
          onEscapeKeyDown={(e) => {
            if (busy) {
              e.preventDefault();
              return;
            }
            if (isDirty) {
              e.preventDefault();
              setDiscardOpen(true);
            }
          }}
        >
          <DialogHeader className="relative shrink-0 space-y-1.5 border-b border-border/60 px-5 pb-3 pr-14 pt-5 text-left">
            <DialogTitle className="flex items-center gap-2 text-lg">
              <Award className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              Experience Certificate
            </DialogTitle>
            <DialogDescription>
              Prefills from employee profile &amp; onboarding (name, gender,
              role, dates). Edit only if something needs a tweak, then Preview
              or Download.
            </DialogDescription>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute right-3 top-3 h-9 w-9 rounded-xl text-muted-foreground hover:text-foreground"
              disabled={busy}
              aria-label="Close"
              onClick={() => requestClose()}
            >
              <X className="h-4 w-4" />
            </Button>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain custom-scrollbar px-5 py-4">
          <div className="grid grid-cols-12 gap-4">
            <Field
              className="col-span-12 sm:col-span-3"
              label="Salutation"
              error={errors.salutation}
            >
              <Select
                value={form.salutation}
                onValueChange={(v) => {
                  const next = v as CertificateSalutation;
                  setForm((prev) => ({
                    ...prev,
                    salutation: next,
                    assessment: rewriteAssessmentPronouns(
                      prev.assessment,
                      next
                    ).slice(0, 800),
                  }));
                  setErrors((prev) => ({
                    ...prev,
                    salutation: "",
                    assessment: "",
                  }));
                }}
                disabled={busy}
              >
                <SelectTrigger className="h-10 rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Mr">Mr</SelectItem>
                  <SelectItem value="Ms">Ms</SelectItem>
                  <SelectItem value="Mx">Mx</SelectItem>
                </SelectContent>
              </Select>
            </Field>

            <Field
              className="col-span-12 sm:col-span-9"
              label="Full name"
              error={errors.fullName}
              required
            >
              <Input
                className="h-10 rounded-xl"
                maxLength={120}
                value={form.fullName}
                disabled={busy}
                placeholder="e.g. Nadha Rahman"
                onChange={(e) =>
                  updateField("fullName", e.target.value.slice(0, 120))
                }
                onBlur={() => {
                  const polished = professionalPersonName(form.fullName);
                  if (polished !== form.fullName) {
                    updateField("fullName", polished);
                  }
                }}
              />
            </Field>

            <Field
              className="col-span-12 sm:col-span-6"
              label="Designation / role"
              error={errors.designation}
              required
              hint={`Matched pack: ${matchedPack.label}`}
            >
              <Input
                className="h-10 rounded-xl"
                maxLength={120}
                value={form.designation}
                disabled={busy}
                onChange={(e) =>
                  updateField("designation", e.target.value.slice(0, 120))
                }
              />
            </Field>

            <Field
              className="col-span-12 sm:col-span-6"
              label="Employment type"
              error={errors.employmentType}
              required
            >
              <Input
                className="h-10 rounded-xl"
                maxLength={60}
                value={form.employmentType}
                disabled={busy}
                onChange={(e) =>
                  updateField("employmentType", e.target.value.slice(0, 60))
                }
                placeholder="full-time"
              />
            </Field>

            <Field
              className="col-span-12 sm:col-span-6"
              label="Start date"
              error={errors.startDate}
              required
            >
              <DatePicker
                value={form.startDate}
                onChange={(value) => updateField("startDate", value)}
                placeholder="Pick start date"
                className="h-10 rounded-xl"
                disabled={busy}
                disableFuture
                fromYear={new Date().getFullYear() - 40}
                toYear={new Date().getFullYear()}
              />
            </Field>

            <Field
              className="col-span-12 sm:col-span-6"
              label="End date"
              error={errors.endDate}
              required
            >
              <DatePicker
                value={form.endDate}
                onChange={(value) => updateField("endDate", value)}
                placeholder="Pick end date"
                className="h-10 rounded-xl"
                disabled={busy}
                disableFuture
                fromYear={new Date().getFullYear() - 40}
                toYear={new Date().getFullYear()}
              />
            </Field>

            <Field
              className="col-span-12 sm:col-span-6"
              label="Reference No"
              error={errors.referenceNo}
              required
            >
              <Input
                className="h-10 rounded-xl"
                maxLength={80}
                value={form.referenceNo}
                disabled={busy}
                onChange={(e) =>
                  updateField("referenceNo", e.target.value.slice(0, 80))
                }
              />
            </Field>

            <Field
              className="col-span-12 sm:col-span-6"
              label="Certificate date"
              error={errors.certificateDate}
              required
            >
              <DatePicker
                value={form.certificateDate}
                onChange={(value) => updateField("certificateDate", value)}
                placeholder="Pick certificate date"
                className="h-10 rounded-xl"
                disabled={busy}
                disableFuture
                fromYear={new Date().getFullYear() - 5}
                toYear={new Date().getFullYear()}
              />
            </Field>

            <div className="col-span-12 flex flex-col sm:flex-row sm:items-center gap-2 sm:justify-between rounded-xl border border-border/60 bg-muted/30 px-3 py-2.5">
              <p className="text-xs text-muted-foreground">
                Already prefilled from profile
                {lastSuggestSource
                  ? ` (${lastSuggestSource === "ai" ? "AI" : "role catalog"})`
                  : ""}
                . Re-run AI only if you want a fresh rewrite — fields stay editable.
              </p>
              <Button
                type="button"
                variant="outline"
                className="rounded-xl shrink-0 h-9"
                disabled={busy || !form.designation.trim()}
                onClick={() => void handleSuggest()}
              >
                {suggesting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Suggesting…
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 mr-2" />
                    AI suggest from role
                  </>
                )}
              </Button>
            </div>

            <Field
              className="col-span-12"
              label="Assessment paragraph"
              error={errors.assessment}
              required
              hint="Shown after the intro paragraph on the certificate"
            >
              <Textarea
                className="min-h-[72px] rounded-xl"
                maxLength={800}
                value={form.assessment}
                disabled={busy}
                onChange={(e) =>
                  updateField("assessment", e.target.value.slice(0, 800))
                }
              />
            </Field>

            <Field
              className="col-span-12"
              label="Technologies & tools (optional)"
              hint="One category per line — e.g. Frontend Development: React, TypeScript"
            >
              <Textarea
                className="min-h-[100px] rounded-xl"
                maxLength={4000}
                value={form.technologies}
                disabled={busy}
                onChange={(e) =>
                  updateField("technologies", e.target.value.slice(0, 4000))
                }
                placeholder={
                  "Frontend Development: React.js, Next.js, TypeScript\nAPI Integration: REST APIs, Axios"
                }
              />
            </Field>

            <Field
              className="col-span-12"
              label="Key responsibilities"
              error={errors.responsibilities}
              required
              hint="One bullet per line — customize after AI / role suggest"
            >
              <Textarea
                className="min-h-[120px] rounded-xl"
                maxLength={4000}
                value={form.responsibilities}
                disabled={busy}
                onChange={(e) =>
                  updateField("responsibilities", e.target.value.slice(0, 4000))
                }
                placeholder={
                  "Developed responsive web interfaces using React and TypeScript.\nIntegrated frontend applications with backend APIs."
                }
              />
            </Field>

            <div className="col-span-12 rounded-xl border border-border/60 bg-muted/20 px-3 py-3 grid grid-cols-12 gap-4">
              <p className="col-span-12 text-xs font-medium text-foreground">
                Authorized signatory (printed on the certificate)
              </p>
              <Field
                className="col-span-12 sm:col-span-6"
                label="Label"
                error={errors.signatoryLabel}
                required
              >
                <Input
                  className="h-10 rounded-xl"
                  maxLength={80}
                  value={form.signatoryLabel}
                  disabled={busy}
                  onChange={(e) =>
                    updateField("signatoryLabel", e.target.value.slice(0, 80))
                  }
                />
              </Field>
              <Field
                className="col-span-12 sm:col-span-6"
                label="Name"
                error={errors.signatoryName}
                required
              >
                <Input
                  className="h-10 rounded-xl"
                  maxLength={80}
                  value={form.signatoryName}
                  disabled={busy}
                  onChange={(e) =>
                    updateField("signatoryName", e.target.value.slice(0, 80))
                  }
                />
              </Field>
              <Field
                className="col-span-12 sm:col-span-6"
                label="Title / department"
                error={errors.signatoryTitle}
                required
              >
                <Input
                  className="h-10 rounded-xl"
                  maxLength={80}
                  value={form.signatoryTitle}
                  disabled={busy}
                  onChange={(e) =>
                    updateField("signatoryTitle", e.target.value.slice(0, 80))
                  }
                />
              </Field>
              <Field
                className="col-span-12 sm:col-span-6"
                label="Company"
                error={errors.signatoryCompany}
                required
              >
                <Input
                  className="h-10 rounded-xl"
                  maxLength={120}
                  value={form.signatoryCompany}
                  disabled={busy}
                  onChange={(e) =>
                    updateField("signatoryCompany", e.target.value.slice(0, 120))
                  }
                />
              </Field>
            </div>
          </div>
          </div>

          <div className="shrink-0 border-t border-border/60 bg-muted/20 px-5 py-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-medium text-foreground flex items-center gap-1.5">
                  <Link2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  Public verification link
                </p>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  Publish saves this version (including dates). Reopening loads
                  the last publish — edit any field, then re-publish to update
                  the public page.
                </p>
                {lastPublishedAt ? (
                  <p className="text-[11px] text-muted-foreground">
                    Last published{" "}
                    {new Date(lastPublishedAt).toLocaleString(undefined, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {" · "}fields stay editable
                  </p>
                ) : null}
                {publicVerifyUrl ? (
                  <p className="truncate rounded-xl border border-border/60 bg-background px-3 py-2 text-[11px] text-foreground font-mono">
                    {publicVerifyUrl}
                  </p>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    No active link yet — publish after the fields look correct.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-xl h-9"
                  disabled={!isValid || busy}
                  onClick={() => void handlePublishLink()}
                >
                  {publishing ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Link2 className="h-4 w-4 mr-2" />
                  )}
                  {publishedToken ? "Re-publish" : "Publish link"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-xl h-9"
                  disabled={!publicVerifyUrl || busy}
                  onClick={() => void handleCopyLink()}
                >
                  {linkCopied ? (
                    <Check className="h-4 w-4 mr-2 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4 mr-2" />
                  )}
                  {linkCopied ? "Copied" : "Copy"}
                </Button>
                {publishedToken ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="rounded-xl h-9 text-destructive hover:text-destructive"
                    disabled={busy}
                    onClick={() => void handleRevokeLink()}
                  >
                    {revokingLink ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : null}
                    Revoke
                  </Button>
                ) : null}
              </div>
            </div>
          </div>

          <DialogFooter className="shrink-0 px-5 py-4 border-t border-border/60 gap-2 sm:gap-3 flex-col-reverse sm:flex-row sm:justify-end bg-background">
            <Button
              type="button"
              variant="outline"
              className="rounded-xl w-full sm:w-auto"
              disabled={busy}
              onClick={requestClose}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="outline"
              className="rounded-xl w-full sm:w-auto min-w-[140px]"
              disabled={!isValid || busy}
              onClick={() => void handlePreview()}
            >
              {previewing ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Previewing…
                </>
              ) : (
                <>
                  <Eye className="h-4 w-4 mr-2" />
                  Preview
                </>
              )}
            </Button>
            <Button
              type="button"
              className="rounded-xl w-full sm:w-auto min-w-[160px]"
              disabled={!isValid || busy}
              onClick={() => void handleGenerate()}
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Generating…
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 mr-2" />
                  Download PDF
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Exact PDF preview — same bytes as download */}
      <Dialog
        open={previewOpen}
        onOpenChange={(next) => {
          if (!next) {
            setPreviewOpen(false);
            revokePreviewUrl();
          }
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="max-w-[960px] w-[calc(100%-1rem)] h-[min(92vh,920px)] rounded-2xl p-0 gap-0 overflow-hidden flex flex-col"
          onPointerDownOutside={(e) => {
            if (generating) e.preventDefault();
          }}
          onEscapeKeyDown={(e) => {
            if (generating) e.preventDefault();
          }}
        >
          <DialogHeader className="sr-only">
            <DialogTitle>Experience certificate preview</DialogTitle>
            <DialogDescription>
              Exact PDF preview of the experience certificate before download.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center justify-between gap-3 border-b border-border/60 bg-background/95 px-4 py-3 backdrop-blur-sm">
            <div className="min-w-0 flex items-center gap-2.5">
              <div className="shrink-0 rounded-xl border border-border/70 bg-muted/40 p-2 text-foreground">
                <Eye className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tracking-tight text-foreground">
                  Certificate preview
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  Exact PDF · {previewFilename || "Experience certificate"}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl h-9 hidden sm:inline-flex"
                disabled={busy || !previewUrl}
                onClick={() => {
                  setPreviewOpen(false);
                  revokePreviewUrl();
                }}
              >
                Edit fields
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl h-9 border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                disabled={busy || !previewUrl || !isValid}
                onClick={() => void handleShareFromPreview()}
              >
                {publishing ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : linkCopied ? (
                  <Check className="h-4 w-4 mr-2 text-emerald-600" />
                ) : (
                  <Share2 className="h-4 w-4 mr-2" />
                )}
                <span className="hidden sm:inline">
                  {linkCopied
                    ? "Link copied"
                    : publishedToken
                      ? "Share link"
                      : "Publish & share"}
                </span>
                <span className="sm:hidden">
                  {linkCopied ? "Copied" : "Share"}
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                className="rounded-xl h-9"
                disabled={busy || !previewUrl}
                onClick={() => void handleDownloadFromPreview()}
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Download className="h-4 w-4 mr-2" />
                )}
                Download
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="rounded-xl h-9 w-9"
                disabled={busy}
                aria-label="Close preview"
                onClick={() => {
                  setPreviewOpen(false);
                  revokePreviewUrl();
                }}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="relative min-h-0 flex-1 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-200/80 via-slate-100 to-slate-200/60 p-3 sm:p-5 dark:from-slate-900 dark:via-slate-950 dark:to-black">
            {previewUrl ? (
              <div className="mx-auto flex h-full w-full max-w-[900px] items-stretch justify-center">
                <div className="h-full w-full overflow-auto hide-scrollbar rounded-xl bg-white shadow-[0_24px_64px_-24px_rgba(15,23,42,0.45)] ring-1 ring-black/10 dark:ring-white/10">
                  <iframe
                    title="Experience certificate PDF preview"
                    src={`${previewUrl}#toolbar=0&navpanes=0&view=FitH`}
                    className="block h-full w-full min-h-[640px] border-0 bg-white"
                  />
                </div>
              </div>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                Generating preview…
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <AlertDialogContent className="max-w-[400px] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              You have unsaved certificate edits. Close anyway and lose them?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Keep editing</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl"
              onClick={() => {
                setDiscardOpen(false);
                onOpenChange(false);
                resetForm();
              }}
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Field({
  label,
  error,
  required,
  hint,
  className,
  children,
}: {
  label: string;
  error?: string;
  required?: boolean;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5 min-w-0", className)}>
      <Label className="text-sm font-medium text-foreground">
        {label}
        {required ? <span className="text-destructive ml-0.5">*</span> : null}
      </Label>
      {children}
      {hint && !error ? (
        <span className="text-xs text-muted-foreground">{hint}</span>
      ) : null}
      {error ? <span className="text-xs text-destructive">{error}</span> : null}
    </div>
  );
}
