import { ENV } from '@/lib/env';
import { notifyIfWorkforceDenied } from '@/lib/apiError';

export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export type LeaveBalance = {
  id: number;
  code: string;
  name: string;
  monthly_quota: number;
  used: number;
  remaining: number;
};

export type LeaveActivityEvent = {
  event: 'requested' | 'approved' | 'rejected' | 'cancelled' | 'granted' | 'updated';
  actor_id?: string | null;
  actor_name?: string | null;
  /** Admin who acted while impersonating actor_name. */
  impersonated_by_name?: string | null;
  note?: string | null;
  /** Server time (IST, "YYYY-MM-DD HH:mm:ss"). */
  at: string;
  /** Reconstructed from the request row (logged before activity tracking existed). */
  derived?: boolean;
};

export type LeaveRequest = {
  id: number;
  user_id: string;
  username?: string | null;
  role?: string | null;
  leave_type_id: number;
  leave_type_code?: string | null;
  leave_type_name?: string | null;
  start_date: string;
  end_date: string;
  days_count: number;
  /** Per-day hours credited (Official Leave); null = type default (8h for corporate/paid). */
  hours_per_day?: number | null;
  is_half_day?: boolean;
  half_day_type?: 'first_half' | 'second_half' | string | null;
  reason?: string | null;
  emergency_contact?: string | null;
  status: LeaveStatus;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  reviewer_username?: string | null;
  admin_note?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  /** Oldest first. */
  activity?: LeaveActivityEvent[];
};

export type WorkMode = 'office' | 'wfh';

export type AttendanceStatus = {
  user_id: string;
  date: string;
  joining_date?: string | null;
  allowed: boolean;
  reason?: string | null;
  message?: string | null;
  on_leave: boolean;
  before_joining: boolean;
  leave?: {
    id: number;
    leave_type_code?: string | null;
    leave_type_name?: string | null;
    start_date: string;
    end_date: string;
  } | null;
  /** Check-in policy (configurable IST cutoff / late strikes / Office-only week) */
  checkin_cutoff?: string;
  checkin_cutoff_enabled?: boolean;
  checkin_cutoff_label?: string;
  /** True when server IST time is between 12:00 AM and 6:00 AM */
  checkin_window_blocked?: boolean;
  checkin_window_opens_at?: string;
  checkin_window_opens_at_label?: string;
  checkin_window_message?: string | null;
  is_sunday?: boolean;
  late_count?: number;
  late_limit?: number;
  office_only?: boolean;
  office_only_week_start?: string | null;
  office_only_week_end?: string | null;
  upcoming_office_only_week?: { week_start: string; week_end: string } | null;
  work_mode_locked_to?: WorkMode | null;
  allow_wfh_today?: boolean;
  forgive_late_today?: boolean;
  day_exception?: {
    allow_wfh?: boolean;
    forgive_late?: boolean;
    admin_note?: string | null;
  } | null;
  /** Same-day WFH approval gate (Office-only week) */
  wfh_request_status?: 'none' | 'pending' | 'approved' | 'rejected' | string;
  can_request_wfh?: boolean;
  wfh_request?: {
    id?: number;
    status?: string;
    user_note?: string | null;
    admin_note?: string | null;
    request_date?: string;
  } | null;
  office_lat?: number;
  office_lng?: number;
  office_radius_m?: number;
  office_label?: string;
};

function authHeaders(): HeadersInit {
  const token = sessionStorage.getItem('token') || localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function parseJson(res: Response) {
  const data = await res.json().catch(() => ({}));
  notifyIfWorkforceDenied(res.status, data);
  if (!res.ok || data?.success === false) {
    throw new Error(data?.message || `Request failed (${res.status})`);
  }
  return data;
}

const API = `${ENV.API_URL}/leave`;

export async function getLeaveTypes(month?: string, userId?: string): Promise<{
  month: string;
  user_id: string;
  types: LeaveBalance[];
}> {
  const params = new URLSearchParams();
  if (month) params.set('month', month);
  if (userId) params.set('user_id', userId);
  const qs = params.toString();
  const res = await fetch(`${API}/types.php${qs ? `?${qs}` : ''}`, { headers: authHeaders() });
  const data = await parseJson(res);
  return data.data;
}

export async function getMyLeaveRequests(status?: LeaveStatus): Promise<LeaveRequest[]> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  const res = await fetch(`${API}/mine.php${qs}`, { headers: authHeaders() });
  const data = await parseJson(res);
  return Array.isArray(data.data) ? data.data : [];
}

export async function listLeaveRequests(opts?: {
  status?: LeaveStatus | '';
  user_id?: string;
  month?: string;
  pending_only?: boolean;
}): Promise<LeaveRequest[]> {
  const params = new URLSearchParams();
  if (opts?.status) params.set('status', opts.status);
  if (opts?.user_id) params.set('user_id', opts.user_id);
  if (opts?.month) params.set('month', opts.month);
  if (opts?.pending_only) params.set('pending_only', '1');
  const qs = params.toString();
  const res = await fetch(`${API}/list.php${qs ? `?${qs}` : ''}`, { headers: authHeaders() });
  const data = await parseJson(res);
  return Array.isArray(data.data) ? data.data : [];
}

export async function requestLeave(body: {
  leave_type_id: number;
  start_date: string;
  end_date: string;
  reason?: string;
  is_half_day?: boolean;
  half_day_type?: 'first_half' | 'second_half' | null;
  emergency_contact?: string;
}): Promise<{ request: LeaveRequest; message: string }> {
  const res = await fetch(`${API}/request.php`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
  const data = await parseJson(res);
  return { request: data.data, message: data?.message || 'Leave request submitted' };
}

export async function cancelLeaveRequest(id: number): Promise<LeaveRequest> {
  const res = await fetch(`${API}/cancel.php`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ id }),
  });
  const data = await parseJson(res);
  return data.data;
}

export async function reviewLeaveRequest(body: {
  id: number;
  action: 'approve' | 'reject';
  admin_note?: string;
}): Promise<LeaveRequest> {
  const res = await fetch(`${API}/review.php`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
  const data = await parseJson(res);
  return data.data;
}

export type OfficialLeaveGrantResult = {
  title: string;
  start_date: string;
  end_date: string;
  leave_type_code: string;
  credited_hours_per_day: number;
  created: number;
  skipped: Array<{ user_id: string; reason: string }>;
  requests: Array<{
    id: number;
    user_id: string;
    start_date: string;
    end_date: string;
    days_count: number;
  }>;
  admin_hours_removed?: number;
  notify?: boolean;
};

/** Admin: grant Official Leave (8h/day) to all or selected users. */
export async function grantOfficialLeave(body: {
  date?: string;
  start_date?: string;
  end_date?: string;
  title: string;
  scope: 'all' | 'users';
  user_ids?: string[];
  notify?: boolean;
  replace_admin_hours?: boolean;
  hours_per_day?: number;
}): Promise<OfficialLeaveGrantResult> {
  const res = await fetch(`${API}/admin_grant_official_leave.php`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
  const data = await parseJson(res);
  return data.data as OfficialLeaveGrantResult;
}

export type OfficialLeaveListResult = {
  items: LeaveRequest[];
  total: number;
  page: number;
  limit: number;
};

/** Admin: list Official Leave history. */
export async function listOfficialLeave(opts?: {
  status?: LeaveStatus | '';
  q?: string;
  title?: string;
  start_date?: string;
  end_date?: string;
  page?: number;
  limit?: number;
}): Promise<OfficialLeaveListResult> {
  const params = new URLSearchParams();
  if (opts?.status) params.set('status', opts.status);
  if (opts?.q) params.set('q', opts.q);
  if (opts?.title) params.set('title', opts.title);
  if (opts?.start_date) params.set('start_date', opts.start_date);
  if (opts?.end_date) params.set('end_date', opts.end_date);
  if (opts?.page) params.set('page', String(opts.page));
  if (opts?.limit) params.set('limit', String(opts.limit));
  const qs = params.toString();
  const res = await fetch(`${API}/admin_list_official_leave.php${qs ? `?${qs}` : ''}`, {
    headers: authHeaders(),
  });
  const data = await parseJson(res);
  const payload = data.data || {};
  return {
    items: Array.isArray(payload.items) ? payload.items : [],
    total: Number(payload.total || 0),
    page: Number(payload.page || 1),
    limit: Number(payload.limit || 30),
  };
}

export type OfficialLeaveGroup = {
  title: string;
  start_date: string;
  end_date: string;
  user_count: number;
  active_count: number;
  cancelled_count: number;
  hours_per_day: number;
  days_count: number;
  total_hours_per_user: number;
  last_granted_at?: string | null;
  first_granted_at?: string | null;
};

export type OfficialLeaveGroupsResult = {
  items: OfficialLeaveGroup[];
  total: number;
  page: number;
  limit: number;
};

/** Admin: list Official Leave celebrations (grouped by title + dates). */
export async function listOfficialLeaveGroups(opts?: {
  status?: LeaveStatus | '';
  q?: string;
  page?: number;
  limit?: number;
}): Promise<OfficialLeaveGroupsResult> {
  const params = new URLSearchParams();
  if (opts?.status) params.set('status', opts.status);
  if (opts?.q) params.set('q', opts.q);
  if (opts?.page) params.set('page', String(opts.page));
  if (opts?.limit) params.set('limit', String(opts.limit));
  const qs = params.toString();
  const res = await fetch(`${API}/admin_list_official_leave_groups.php${qs ? `?${qs}` : ''}`, {
    headers: authHeaders(),
  });
  const data = await parseJson(res);
  const payload = data.data || {};
  return {
    items: Array.isArray(payload.items) ? payload.items : [],
    total: Number(payload.total || 0),
    page: Number(payload.page || 1),
    limit: Number(payload.limit || 30),
  };
}

/** Build path to Official Leave celebration detail. */
export function officialLeaveBatchPath(
  role: string,
  group: Pick<OfficialLeaveGroup, 'title' | 'start_date' | 'end_date'>
): string {
  const params = new URLSearchParams({
    title: group.title,
    start: group.start_date,
    end: group.end_date,
  });
  return `/${role}/official-leave/batch?${params.toString()}`;
}

/** Admin: update Official Leave dates / title. */
export async function updateOfficialLeave(body: {
  id: number;
  start_date: string;
  end_date: string;
  title: string;
  hours_per_day?: number;
}): Promise<LeaveRequest> {
  const res = await fetch(`${API}/admin_update_official_leave.php`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
  const data = await parseJson(res);
  return data.data as LeaveRequest;
}

/** Admin: cancel Official Leave grant(s). */
export async function deleteOfficialLeave(body: {
  id?: number;
  ids?: number[];
  admin_note?: string;
}): Promise<{ cancelled: number; skipped: Array<{ id: number; reason: string }> }> {
  const res = await fetch(`${API}/admin_delete_official_leave.php`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
  const data = await parseJson(res);
  return data.data as { cancelled: number; skipped: Array<{ id: number; reason: string }> };
}

export async function getAttendanceStatus(userId: string, date: string): Promise<AttendanceStatus> {
  const params = new URLSearchParams({ user_id: userId, date });
  const res = await fetch(`${API}/attendance_status.php?${params}`, { headers: authHeaders() });
  const data = await parseJson(res);
  return data.data;
}

export function leaveStatusPillClass(status: string): string {
  switch (String(status).toLowerCase()) {
    case 'pending':
      return 'bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800';
    case 'approved':
      return 'bg-emerald-100 text-emerald-900 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800';
    case 'rejected':
      return 'bg-rose-100 text-rose-900 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800';
    case 'cancelled':
      return 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700';
    default:
      return 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700';
  }
}
