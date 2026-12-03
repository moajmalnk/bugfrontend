import { apiClient } from '@/lib/axios';
import { buildAttachmentUrl } from '@/lib/attachmentUtils';

export type WebPerformanceOutcome = 'completed' | 'not_completed';

export type WebPerformanceReport = {
  id: string;
  project_id: string;
  outcome: WebPerformanceOutcome;
  audit_date: string;
  mobile_performance: number | null;
  desktop_performance: number | null;
  mobile_accessibility: number | null;
  desktop_accessibility: number | null;
  mobile_best_practices: number | null;
  desktop_best_practices: number | null;
  mobile_seo: number | null;
  desktop_seo: number | null;
  notes: string | null;
  mobile_screenshot_path: string | null;
  mobile_screenshot_name: string | null;
  desktop_screenshot_path: string | null;
  desktop_screenshot_name: string | null;
  submitted_by: string;
  submitted_by_name?: string | null;
  created_at: string;
  updated_at: string;
  edit_window_open: boolean;
  edit_locked_at?: string | null;
};

export type WebPerformanceReportListResponse = {
  project_id: string;
  reports: WebPerformanceReport[];
  viewer_is_super_admin: boolean;
  edit_window_hours: number;
  schema_ready?: boolean;
  setup_hint?: string | null;
};

export type WebPerformanceReportInput = {
  project_id: string;
  id?: string;
  outcome: WebPerformanceOutcome;
  audit_date: string;
  mobile_performance?: number | null;
  desktop_performance?: number | null;
  mobile_accessibility?: number | null;
  desktop_accessibility?: number | null;
  mobile_best_practices?: number | null;
  desktop_best_practices?: number | null;
  mobile_seo?: number | null;
  desktop_seo?: number | null;
  notes?: string | null;
  mobile_screenshot?: File | null;
  desktop_screenshot?: File | null;
};

function appendReportFields(formData: FormData, input: WebPerformanceReportInput): void {
  formData.append('project_id', input.project_id);
  formData.append('outcome', input.outcome);
  formData.append('audit_date', input.audit_date);
  const numericKeys = [
    'mobile_performance',
    'desktop_performance',
    'mobile_accessibility',
    'desktop_accessibility',
    'mobile_best_practices',
    'desktop_best_practices',
    'mobile_seo',
    'desktop_seo',
  ] as const;
  for (const key of numericKeys) {
    const v = input[key];
    if (v !== null && v !== undefined) {
      formData.append(key, String(v));
    }
  }
  if (input.notes) {
    formData.append('notes', input.notes);
  }
  if (input.mobile_screenshot) {
    formData.append('mobile_screenshot', input.mobile_screenshot);
  }
  if (input.desktop_screenshot) {
    formData.append('desktop_screenshot', input.desktop_screenshot);
  }
}

/** Why: MySQL DATE may arrive as `YYYY-MM-DD 00:00:00`; match picker `YYYY-MM-DD`. */
export function normalizeAuditDate(value: string | null | undefined): string {
  if (!value) return "";
  return value.trim().slice(0, 10);
}

export function webPerformanceScreenshotUrl(
  path: string | null | undefined,
  fileName?: string | null
): string | null {
  if (!path) return null;
  return buildAttachmentUrl(path, fileName ?? undefined);
}

export const webPerformanceReportService = {
  async list(projectId: string): Promise<WebPerformanceReportListResponse> {
    const res = await apiClient.get<{
      success: boolean;
      message?: string;
      data: WebPerformanceReportListResponse;
    }>(`/projects/web_performance_report.php?project_id=${encodeURIComponent(projectId)}`);
    if (!res.data.success || !res.data.data) {
      throw new Error(res.data.message || 'Failed to load performance reports');
    }
    return res.data.data;
  },

  async create(input: WebPerformanceReportInput): Promise<WebPerformanceReport> {
    const formData = new FormData();
    appendReportFields(formData, input);
    const res = await apiClient.post<{ success: boolean; message?: string; data: WebPerformanceReport }>(
      '/projects/web_performance_report.php',
      formData,
      { timeout: 120_000 }
    );
    if (!res.data.success || !res.data.data) {
      throw new Error(res.data.message || 'Failed to save performance report');
    }
    return res.data.data;
  },

  async update(input: WebPerformanceReportInput & { id: string }): Promise<WebPerformanceReport> {
    const formData = new FormData();
    formData.append('id', input.id);
    appendReportFields(formData, input);
    const res = await apiClient.post<{ success: boolean; message?: string; data: WebPerformanceReport }>(
      '/projects/web_performance_report.php',
      formData,
      { timeout: 120_000 }
    );
    if (!res.data.success || !res.data.data) {
      throw new Error(res.data.message || 'Failed to update performance report');
    }
    return res.data.data;
  },
};