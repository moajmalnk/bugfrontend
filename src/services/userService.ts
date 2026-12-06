import { ENV } from '@/lib/env';
import { resolveAvatarUrl } from '@/lib/avatarUrl';
import type { ExperienceCertificatePayload } from '@/lib/pdf/experienceCertificatePdf';
import { sortUsersActiveFirst } from '@/lib/utils/userSort';
import { isWorkforceUser } from '@/lib/utils';
import { OnboardingMode, StandardsMode, TesterType, User, UserRole } from '@/types';
import axios from 'axios';

export const BIRTHDAY_WISH_MAX_LENGTH = 280;

/**
 * Why: work_stats.php runs dozens of queries per call and the hosting account caps
 * concurrent MySQL connections (~20). The Users grid mounts one stats card per user,
 * so unbounded parallel calls starve every other endpoint (users, projects,
 * announcements) and they 500 at random. Cap in-flight work_stats calls per tab.
 */
const WORK_STATS_MAX_IN_FLIGHT = 3;
let workStatsInFlight = 0;
const workStatsWaiters: Array<() => void> = [];

async function withWorkStatsSlot<T>(task: () => Promise<T>): Promise<T> {
  if (workStatsInFlight >= WORK_STATS_MAX_IN_FLIGHT) {
    await new Promise<void>((resolve) => workStatsWaiters.push(resolve));
  }
  workStatsInFlight += 1;
  try {
    return await task();
  } finally {
    workStatsInFlight -= 1;
    workStatsWaiters.shift()?.();
  }
}

export interface BirthdayWish {
  id: string;
  from_user_id: string;
  username: string;
  avatar?: string | null;
  /** Only returned to the celebrant and the sender. */
  message?: string | null;
  /** IST wall-clock "YYYY-MM-DD HH:mm:ss". */
  created_at: string;
  is_mine?: boolean;
}

export interface BirthdayPerson {
  id: string;
  username: string;
  role?: string | null;
  job_title?: string | null;
  department?: string | null;
  avatar?: string | null;
  is_self?: boolean;
  already_wished?: boolean;
  wish_count?: number;
  wishes?: BirthdayWish[];
}

export interface UserAnalyticsMember {
  user_id: string;
  username: string;
  name: string;
  role: string;
  /** Why: Check-in roster is developers + CODO testers only (not client testers). */
  tester_type?: string | null;
  account_active?: number;
  current_period: {
    days: number;
    hours: number;
    work_hours?: number;
    leave_hours?: number;
    leave_days?: number;
    official_leave_hours?: number;
    official_leave_days?: number;
    other_leave_hours?: number;
    other_leave_days?: number;
    net_hours?: number;
    avg_hours_per_day: number;
    tasks_completed: number;
    tasks_pending: number;
    tasks_ongoing: number;
    overtime_hours: number;
    break_minutes: number;
    avg_check_in_minutes: number | null;
    avg_check_in_label: string | null;
    bugs_reported: number;
    bugs_fixed: number;
    retests?: number;
    updates?: number;
    projects?: string[];
  };
  lookback: {
    months: number;
    avg_hours_per_day: number;
    avg_days_per_month: number;
    avg_tasks_completed_per_month: number;
    avg_overtime_hours_per_month: number;
  };
}

export interface UsersAnalyticsPayload {
  period: {
    start: string;
    end: string;
    name: string;
    range: string;
    month?: string;
  };
  lookback_months: number;
  filters?: {
    active_only_requested?: boolean;
    active_only_applied?: boolean;
    total_users_before_filter?: number;
    total_users_after_filter?: number;
    month?: string;
  };
  team_summary: {
    user_count: number;
    avg_hours_per_day: number;
    avg_work_days: number;
    avg_tasks_completed: number;
    avg_overtime_hours: number;
    total_hours: number;
    total_work_hours?: number;
    total_leave_hours?: number;
    total_official_leave_hours?: number;
    total_leave_days?: number;
    total_official_leave_days?: number;
    total_overtime_hours?: number;
    total_net_hours?: number;
  };
  roles: Record<
    'admin' | 'developer' | 'tester' | 'creator',
    {
      summary: UsersAnalyticsPayload['team_summary'];
      users: UserAnalyticsMember[];
      rankings: {
        high: Record<string, UserAnalyticsMember[]>;
        low: Record<string, UserAnalyticsMember[]>;
      };
    }
  >;
  last_updated: string;
}

interface NewUserData {
  username: string;
  email: string;
  phone?: string;
  password?: string;
  role: UserRole;
  tester_type?: TesterType | null;
  codo_rules_mode?: StandardsMode;
  cursor_tips_mode?: StandardsMode;
  onboarding_mode?: OnboardingMode;
  joining_date?: string | null;
}

interface UpdateUserData {
  username?: string;
  email?: string;
  phone?: string;
  role?: UserRole;
  role_id?: number;
  tester_type?: TesterType | null;
  codo_rules_mode?: StandardsMode;
  cursor_tips_mode?: StandardsMode;
  onboarding_mode?: OnboardingMode;
  account_active?: boolean | number;
  joining_date?: string | null;
  date_of_birth?: string | null;
  employee_code?: string | null;
  job_title?: string | null;
  job_level?: string | null;
  department?: string | null;
  reports_to_user_id?: string | null;
  contract_type?: string | null;
  offer_letter_issued?: boolean | number;
  offer_letter_shared_date?: string | null;
  probation_end_date?: string | null;
  employment_status?: "active" | "inactive" | string;
  regenerate_employee_code?: boolean;
  /** Why: Admin Edit User can set another user's photo via multipart upload. */
  profile_photo?: File | null;
}

// Define the structure for user statistics
interface UserStats {
  total_projects: number;
  total_bugs: number;
  total_fixes?: number; // Optional for developers/admins
  recent_activity: Array<{ // Define the structure for recent activity items
    type: string; // e.g., 'bug', 'fix'
    title: string;
    created_at: string; // ISO date string
  }>;
}

export interface UserActivitySnapshotItem {
  id: string;
  title: string;
  status?: string;
  priority?: string;
  type?: string;
  created_at?: string;
  updated_at?: string;
  project_id?: string;
  project_name?: string | null;
}

export interface UserActivitySnapshotWork {
  id?: number | null;
  submission_date?: string | null;
  is_today?: boolean;
  check_in_time?: string | null;
  checkout_time?: string | null;
  hours_today?: number;
  break_minutes?: number;
  start_time?: string | null;
  planned_work?: string | null;
  planned_work_status?: string | null;
  planned_work_notes?: string | null;
  planned_projects?: string[];
  project_names?: string[];
  project_updates?: Array<{
    project_id?: string;
    project_name?: string | null;
    update?: string;
  }>;
  completed_tasks?: string;
  pending_tasks?: string;
  ongoing_tasks?: string;
  notes?: string;
  tasks?: {
    completed?: string[];
    pending?: string[];
    ongoing?: string[];
    upcoming?: string[];
  };
}

export interface UserActivityWorkHistoryDay {
  id?: number | null;
  submission_date: string;
  is_today?: boolean;
  check_in_time?: string | null;
  hours_today?: number;
  planned_work?: string | null;
  planned_work_status?: string | null;
  planned_work_notes?: string | null;
  planned_projects?: string[];
  project_names?: string[];
  notes?: string;
  tasks?: {
    upcoming?: string[];
  };
}

export interface UserActivitySnapshot {
  user: User;
  work: UserActivitySnapshotWork | null;
  work_history?: UserActivityWorkHistoryDay[];
  assigned_projects?: Array<{
    id: string;
    name: string;
    member_role?: string | null;
    is_active?: number | boolean | null;
    status?: string | null;
  }>;
  bugs: UserActivitySnapshotItem[];
  fixes: UserActivitySnapshotItem[];
  updates: UserActivitySnapshotItem[];
  counts: {
    bugs: number;
    fixes: number;
    updates: number;
    projects?: number;
  };
}

/** One activate / deactivate event for a user account. */
export interface UserAccountStatusHistoryEntry {
  id: string;
  user_id: string;
  action: "activate" | "deactivate" | string;
  previous_active: number | null;
  next_active: number;
  changed_by?: string | null;
  changed_by_username?: string | null;
  changed_by_avatar?: string | null;
  changed_by_role?: string | null;
  note?: string | null;
  created_at: string;
}

export interface UserPortfolioStatusStep {
  status: string;
  from_status?: string | null;
  entered_at?: string | null;
  exited_at?: string | null;
  duration_seconds?: number | null;
  duration_label?: string | null;
  is_current?: boolean;
  source?: string;
}

export interface UserPortfolioWorkItem {
  id: string;
  title: string;
  status: string;
  priority?: string | null;
  type?: string | null;
  kind: "bug" | "update";
  raised_at?: string | null;
  resolved_at?: string | null;
  rise_duration_seconds?: number | null;
  rise_duration_label?: string | null;
  fix_duration_seconds?: number | null;
  fix_duration_label?: string | null;
  is_open?: boolean;
  reported_by_user?: boolean;
  fixed_by_user?: boolean;
  reported_by_name?: string | null;
  fixed_by_name?: string | null;
  created_by_name?: string | null;
  status_timeline: UserPortfolioStatusStep[];
}

export interface UserPortfolioProject {
  id: string;
  name: string;
  status?: string | null;
  is_active?: number | null;
  member_role?: string | null;
  assigned_at?: string | null;
  is_member?: boolean;
  is_creator?: boolean;
  counts: {
    bugs: number;
    fixes: number;
    updates: number;
  };
  bugs: UserPortfolioWorkItem[];
  fixes: UserPortfolioWorkItem[];
  updates: UserPortfolioWorkItem[];
}

export interface UserProfilePortfolio {
  user: {
    id: string;
    username: string;
    role: string;
  };
  summary: {
    projects: number;
    bugs_raised: number;
    fixes: number;
    updates: number;
    avg_rise_duration_seconds?: number | null;
    avg_rise_duration_label?: string | null;
    avg_fix_duration_seconds?: number | null;
    avg_fix_duration_label?: string | null;
  };
  projects: UserPortfolioProject[];
}

export type ActiveHoursPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';

/** Timestamps are ISO-8601 with offset (server computes in Asia/Kolkata). */
export interface ActiveHoursData {
  period: ActiveHoursPeriod;
  timezone: string;
  date_range: { start: string; end: string };
  summary: {
    total_hours: number;
    total_minutes: number;
    total_sessions: number;
    active_days: number;
    days_elapsed: number;
    average_hours_per_day: number;
    average_minutes_per_active_day: number;
    longest_session_minutes: number;
    first_activity_at: string | null;
    last_activity_at: string | null;
    peak_hour: number | null;
  };
  presence: { is_online: boolean; last_seen_at: string | null };
  daily_breakdown: Array<{
    date: string;
    total_minutes: number;
    session_count: number;
    first_seen: string;
    last_seen: string;
  }>;
  hourly_distribution: Array<{ hour: number; minutes: number }>;
  sessions: Array<{ start: string; end: string; minutes: number; is_ongoing: boolean }>;
  generated_at: string;
}

class UserService {
  private baseUrl = `${ENV.API_URL}/users`;

  private resolveUserAvatar(
    avatar: string | null | undefined,
    name: string,
    _role?: UserRole
  ): string {
    return resolveAvatarUrl(avatar, name);
  }

  private async fetchWithAuth(url: string, options: RequestInit = {}) {
    const token = sessionStorage.getItem('token') || localStorage.getItem('token');
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      ...options.headers,
    };

    const response = await fetch(url, { ...options, headers });
    
    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'An error occurred' }));
      throw new Error(error.message || 'Request failed');
    }

    return response.json();
  }

  async getUsers(): Promise<User[]> {
    const response = await this.fetchWithAuth(`${this.baseUrl}/getAll.php`);
    if (!response.success) {
      throw new Error(response.message);
    }
    return sortUsersActiveFirst(
      response.data.map((user: any) => ({
        ...user,
        avatar: this.resolveUserAvatar(
          user.avatar,
          user.name || user.username || "User",
          user.role
        ),
        account_active:
          user.account_active !== undefined && user.account_active !== null
            ? Number(user.account_active)
            : undefined,
        is_super_admin:
          user.is_super_admin !== undefined && user.is_super_admin !== null
            ? Number(user.is_super_admin)
            : undefined,
        joining_date: user.joining_date ?? null,
        employee_code: user.employee_code ?? null,
        job_title: user.job_title ?? null,
        job_level: user.job_level ?? null,
        department: user.department ?? null,
      }))
    );
  }

  /**
   * Why: Poster Studio speaker pick lists only active Developers, CODO Testers, and
   * Creators (not admins, client testers or inactive staff) — posters feature our own
   * team. Prefer the full users list; if that fails (permissions / proxy), merge the
   * public role directories.
   */
  async getStaffDirectory(): Promise<User[]> {
    const posterRoles = new Set<UserRole>(["developer", "tester", "creator"]);
    const isPosterSpeaker = (
      u: Pick<User, "role" | "account_active" | "employment_status" | "tester_type">
    ) => {
      if (!posterRoles.has(u.role)) return false;
      if (!isWorkforceUser(u)) return false;
      const activeAccount =
        u.account_active === undefined ||
        u.account_active === null ||
        Number(u.account_active) === 1;
      if (!activeAccount) return false;
      const emp = String(u.employment_status ?? "active").toLowerCase();
      return emp === "active" || emp === "";
    };

    try {
      const users = await this.getUsers();
      const active = users.filter(isPosterSpeaker);
      if (active.length > 0) return active;
    } catch {
      // Fall through to role directories.
    }

    const token = sessionStorage.getItem("token") || localStorage.getItem("token");
    const endpoints = [
      "get_all_developers.php",
      "get_all_testers.php",
      "get_all_creators.php",
    ] as const;

    const roleByEndpoint: Record<(typeof endpoints)[number], UserRole> = {
      "get_all_developers.php": "developer",
      "get_all_testers.php": "tester",
      "get_all_creators.php": "creator",
    };

    type DirectoryRow = Record<string, unknown> & { role: UserRole };

    const chunks = await Promise.all(
      endpoints.map(async (ep) => {
        try {
          const res = await fetch(`${ENV.API_URL}/${ep}`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data?.success || !Array.isArray(data.data)) return [] as DirectoryRow[];
          return (data.data as Array<Record<string, unknown>>).map(
            (row): DirectoryRow => ({
              ...row,
              role: roleByEndpoint[ep],
            })
          );
        } catch {
          return [] as DirectoryRow[];
        }
      })
    );

    const byId = new Map<string, User>();
    for (const row of chunks.flat()) {
      const id = String(row.id ?? "").trim();
      if (!id || byId.has(id)) continue;
      const username = String(row.username ?? row.name ?? "User");
      const role = row.role;
      const user: User = {
        id,
        username,
        name: username,
        email: String(row.email ?? ""),
        role,
        phone: (row.phone as string | null | undefined) ?? null,
        avatar: this.resolveUserAvatar(
          (row.avatar as string | null | undefined) ?? null,
          username,
          role
        ),
        account_active: 1,
        employment_status: "active",
        job_title: (row.job_title as string | null | undefined) ?? null,
        tester_type: (row.tester_type as TesterType | null | undefined) ?? null,
      };
      if (!isPosterSpeaker(user)) continue;
      byId.set(id, user);
    }

    return sortUsersActiveFirst([...byId.values()]);
  }

  async getUser(userId: string): Promise<User> {
    const response = await this.fetchWithAuth(
      `${this.baseUrl}/get.php?id=${encodeURIComponent(userId)}`
    );
    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to fetch user");
    }
    const user = response.data;
    const displayName =
      (typeof user.name === "string" && user.name.trim()) ||
      (typeof user.username === "string" && user.username.trim()) ||
      "User";
    return {
      ...user,
      name: displayName,
      username: user.username || displayName,
      avatar: this.resolveUserAvatar(
        user.avatar,
        displayName,
        user.role
      ),
      account_active:
        user.account_active !== undefined && user.account_active !== null
          ? Number(user.account_active)
          : undefined,
      is_super_admin:
        user.is_super_admin !== undefined && user.is_super_admin !== null
          ? Number(user.is_super_admin)
          : undefined,
      joining_date: user.joining_date ?? null,
      date_of_birth: user.date_of_birth
        ? String(user.date_of_birth).slice(0, 10)
        : user.date_of_birth ?? null,
      employee_code: user.employee_code ?? null,
      job_title: user.job_title ?? null,
      job_level: user.job_level ?? null,
      department: user.department ?? null,
    };
  }

  /**
   * Why: Activate/deactivate confirm UI needs an auditable who/when trail per user.
   */
  async getAccountStatusHistory(
    userId: string,
    limit = 100
  ): Promise<{ user_id: string; history: UserAccountStatusHistoryEntry[] }> {
    const params = new URLSearchParams({
      id: userId,
      limit: String(Math.max(1, Math.min(200, limit))),
    });
    const response = await this.fetchWithAuth(
      `${this.baseUrl}/account_status_history.php?${params.toString()}`
    );
    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to load account status history");
    }
    const history = Array.isArray(response.data.history)
      ? (response.data.history as UserAccountStatusHistoryEntry[])
      : [];
    return {
      user_id: String(response.data.user_id || userId),
      history,
    };
  }

  async getAllTesterEmails(): Promise<string[]> {
    const token = sessionStorage.getItem('token') || localStorage.getItem('token');
    const response = await fetch(`${ENV.API_URL}/get_all_testers.php`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const data = await response.json();
    if (!data.success) {
      throw new Error(data.message || 'Failed to fetch tester emails');
    }
    return data.emails;
  }

  /**
   * Resends the welcome invite (one-click sign-in link) over the chosen channels.
   * Resolves when at least one channel succeeded; throws with per-channel errors otherwise.
   */
  async resendWelcomeInvite(
    userId: string,
    channels: Array<"email" | "whatsapp">
  ): Promise<{ message: string; partial: boolean }> {
    const response = await fetch(`${this.baseUrl}/resend_welcome.php`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${localStorage.getItem("token")}`,
      },
      body: JSON.stringify({ user_id: userId, channels }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.success) {
      throw new Error(data?.message || "Could not send the invitation.");
    }
    return {
      message: String(data.message || "Invitation sent."),
      partial: data.data?.partial === true,
    };
  }

  /**
   * Why: HR chases missing / incorrect employee records. Email and WhatsApp send
   * synchronously so the admin sees the real delivery result; push always goes out.
   */
  async requestOnboarding(
    userId: string,
    channels: Array<"email" | "whatsapp">,
    note: string
  ): Promise<{ message: string; partial: boolean; mode: "complete" | "update" }> {
    const response = await fetch(`${this.baseUrl}/request_onboarding.php`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${localStorage.getItem("token")}`,
      },
      body: JSON.stringify({ user_id: userId, channels, note: note.trim() }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.success) {
      throw new Error(data?.message || "Could not send the onboarding request.");
    }
    return {
      message: String(data.message || "Onboarding request sent."),
      partial: data.data?.partial === true,
      mode: data.data?.mode === "update" ? "update" : "complete",
    };
  }

  async addUser(userData: NewUserData): Promise<{
    user: User;
    message: string;
    /** Only set when the server reports a definite result; "queued" sends leave it undefined. */
    emailSent?: boolean;
    welcomeQueued: boolean;
    temporaryPassword?: string;
  }> {
    const response = await fetch(`${this.baseUrl}/create.php`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${localStorage.getItem("token")}`,
      },
      body: JSON.stringify(userData),
    });

    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.message || "Failed to add user.");
    }
    return {
      user: { ...data.data, phone: data.data.phone },
      message: data.message,
      emailSent: typeof data.data?.email_sent === "boolean" ? data.data.email_sent : undefined,
      welcomeQueued: data.data?.email_status === "queued",
      temporaryPassword: data.data?.temporary_password || undefined,
    };
  }

  async updateUser(userId: string, userData: UpdateUserData): Promise<User> {
    const token = localStorage.getItem("token");
    const { profile_photo, ...rest } = userData;

    let response: Response;
    if (profile_photo instanceof File) {
      // Why: File uploads require multipart; keep JSON path for photo-less edits.
      const fd = new FormData();
      fd.append("id", userId);
      for (const [key, value] of Object.entries(rest)) {
        if (value === undefined) continue;
        if (value === null) {
          fd.append(key, "");
          continue;
        }
        if (typeof value === "boolean") {
          fd.append(key, value ? "1" : "0");
          continue;
        }
        fd.append(key, String(value));
      }
      fd.append("profile_photo", profile_photo);
      response = await fetch(`${ENV.API_URL}/users/update.php`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
    } else {
      response = await fetch(`${ENV.API_URL}/users/update.php`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: userId, ...rest }),
      });
    }

    const result = await response.json();
    if (!result.success) {
      throw new Error(result.message || "Failed to update user");
    }
    
    // Backend now returns the updated user in result.data
    if (result.data) {
      const updatedUser = result.data;
      // Why: Spread full payload so HR fields (employee_code, etc.) are not dropped.
      return {
        ...updatedUser,
        id: updatedUser.id || userId,
        username: updatedUser.username || "",
        email: updatedUser.email || "",
        phone: updatedUser.phone || "",
        role: updatedUser.role || userData.role || "user",
        role_id: updatedUser.role_id ?? null,
        name: updatedUser.name || updatedUser.username || "",
        avatar: this.resolveUserAvatar(
          updatedUser.avatar,
          updatedUser.name || updatedUser.username || "",
          (updatedUser.role || userData.role || "user") as UserRole
        ),
        created_at: updatedUser.created_at,
        last_active_at: updatedUser.last_active_at || null,
        account_active:
          updatedUser.account_active !== undefined && updatedUser.account_active !== null
            ? Number(updatedUser.account_active)
            : undefined,
        is_super_admin:
          updatedUser.is_super_admin !== undefined && updatedUser.is_super_admin !== null
            ? Number(updatedUser.is_super_admin)
            : undefined,
        joining_date: updatedUser.joining_date ?? null,
        date_of_birth: updatedUser.date_of_birth
          ? String(updatedUser.date_of_birth).slice(0, 10)
          : updatedUser.date_of_birth ?? null,
        employee_code: updatedUser.employee_code ?? null,
        job_title: updatedUser.job_title ?? null,
        job_level: updatedUser.job_level ?? null,
        department: updatedUser.department ?? null,
        reports_to_user_id: updatedUser.reports_to_user_id ?? null,
        reports_to_username: updatedUser.reports_to_username ?? null,
        contract_type: updatedUser.contract_type ?? null,
        offer_letter_issued: updatedUser.offer_letter_issued ?? null,
        offer_letter_shared_date: updatedUser.offer_letter_shared_date ?? null,
        probation_end_date: updatedUser.probation_end_date ?? null,
        employment_status: updatedUser.employment_status ?? null,
      };
    }
    
    throw new Error("Backend did not return updated user data");
  }

  async getTodaysBirthdays(): Promise<{
    date: string;
    birthdays: BirthdayPerson[];
  }> {
    const response = await this.fetchWithAuth(
      `${this.baseUrl}/todays_birthdays.php`
    );
    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to load birthdays");
    }
    const birthdays = (response.data.birthdays || []).map(
      (person: BirthdayPerson) => ({
        ...person,
        avatar: this.resolveUserAvatar(
          person.avatar,
          person.username || "User",
          (person.role || "user") as UserRole
        ),
        wish_count: Number(person.wish_count ?? person.wishes?.length ?? 0),
        wishes: Array.isArray(person.wishes) ? person.wishes : [],
      })
    );
    return {
      date: String(response.data.date || ""),
      birthdays,
    };
  }

  async sendBirthdayWish(
    userId: string,
    message?: string
  ): Promise<{ already_wished: boolean; id?: string; message?: string | null }> {
    const trimmed = (message || "").trim().slice(0, BIRTHDAY_WISH_MAX_LENGTH);
    const response = await this.fetchWithAuth(
      `${this.baseUrl}/send_birthday_wish.php`,
      {
        method: "POST",
        body: JSON.stringify({ user_id: userId, message: trimmed }),
      }
    );
    if (!response.success) {
      throw new Error(response.message || "Failed to send birthday wish");
    }
    return {
      already_wished: Boolean(response.data?.already_wished ?? true),
      id: response.data?.id,
      message: response.data?.message ?? null,
    };
  }

  async updateOwnProfile(payload: {
    username?: string;
    phone?: string;
    profile_photo?: File | null;
  }): Promise<User> {
    const fd = new FormData();
    if (payload.username !== undefined) {
      fd.append('username', payload.username);
    }
    if (payload.phone !== undefined) {
      fd.append('phone', payload.phone);
    }
    if (payload.profile_photo) {
      fd.append('profile_photo', payload.profile_photo);
    }

    const response = await fetch(`${ENV.API_URL}/users/update_own_profile.php`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${localStorage.getItem('token')}`,
      },
      body: fd,
    });
    const result = await response.json();
    if (!response.ok || !result.success || !result.data) {
      throw new Error(result.message || 'Failed to update profile');
    }

    const updatedUser = result.data;
    return {
      ...updatedUser,
      id: updatedUser.id,
      username: updatedUser.username || '',
      email: updatedUser.email || '',
      phone: updatedUser.phone || '',
      role: updatedUser.role || 'user',
      role_id: updatedUser.role_id ?? null,
      name: updatedUser.name || updatedUser.username || '',
      avatar: this.resolveUserAvatar(
        updatedUser.avatar,
        updatedUser.name || updatedUser.username || '',
        (updatedUser.role || 'user') as UserRole
      ),
      created_at: updatedUser.created_at,
      joining_date: updatedUser.joining_date ?? null,
    };
  }

  async getUserStats(userId: string): Promise<UserStats> {
    // Assuming an API endpoint like /users/stats.php that accepts a user ID
    const response = await this.fetchWithAuth(`${this.baseUrl}/stats.php?id=${userId}`);
    if (!response.success) {
      throw new Error(response.message || "Failed to fetch user stats.");
    }
    return response.data; // Assuming response.data contains the UserStats object
  }

  async getUserWorkStats(userId: string, opts?: { full?: boolean; months?: number }): Promise<any> {
    const params = new URLSearchParams({ id: userId });
    if (opts?.full) params.set('full', '1');
    if (opts?.months && opts.months > 0) params.set('months', String(opts.months));
    const response = await withWorkStatsSlot(() =>
      this.fetchWithAuth(`${ENV.API_URL}/users/work_stats.php?${params.toString()}`)
    );
    if (!response.success) {
      throw new Error(response.message || 'Failed to fetch work statistics');
    }
    return response.data;
  }

  async getPeriodDetails(userId: string, periodStart: string, periodEnd: string): Promise<any> {
    const response = await withWorkStatsSlot(() =>
      this.fetchWithAuth(`${ENV.API_URL}/users/work_stats.php?id=${userId}&period_start=${periodStart}&period_end=${periodEnd}`)
    );
    if (!response.success) {
      throw new Error(response.message || 'Failed to fetch period details');
    }
    return response.data;
  }

  async getTeamPeriodDetails(periodStart: string, periodEnd: string): Promise<any> {
    const response = await this.fetchWithAuth(
      `${ENV.API_URL}/users/work_stats.php?period_start=${periodStart}&period_end=${periodEnd}&team=1`
    );
    if (!response.success) {
      throw new Error(response.message || 'Failed to fetch team period details');
    }
    return response.data;
  }

  async getUsersAnalytics(opts?: {
    months?: number;
    month?: string;
    limit?: number;
    activeOnly?: boolean;
  }): Promise<UsersAnalyticsPayload> {
    const params = new URLSearchParams({ analytics: '1' });
    if (opts?.months && opts.months > 0) params.set('months', String(opts.months));
    if (opts?.month) params.set('month', opts.month);
    if (opts?.limit && opts.limit > 0) params.set('limit', String(opts.limit));
    if (opts?.activeOnly) params.set('active_only', '1');
    const response = await this.fetchWithAuth(`${ENV.API_URL}/users/work_stats.php?${params.toString()}`);
    if (!response.success) {
      throw new Error(response.message || 'Failed to fetch user analytics');
    }
    return response.data as UsersAnalyticsPayload;
  }

  async getActiveHours(
    userId: string,
    period: ActiveHoursPeriod = 'daily',
    opts?: { date?: string; signal?: AbortSignal }
  ): Promise<ActiveHoursData> {
    const params = new URLSearchParams({ id: userId, period });
    if (opts?.date) params.set('date', opts.date);
    const response = await this.fetchWithAuth(
      `${this.baseUrl}/active_hours.php?${params.toString()}`,
      { signal: opts?.signal }
    );
    if (!response.success) {
      throw new Error(response.message || 'Failed to fetch active hours');
    }
    return response.data;
  }

  async getActivitySnapshot(userId: string): Promise<UserActivitySnapshot> {
    const response = await this.fetchWithAuth(
      `${this.baseUrl}/activity_snapshot.php?id=${encodeURIComponent(userId)}`
    );
    if (!response.success) {
      throw new Error(response.message || 'Failed to fetch activity snapshot');
    }
    return response.data as UserActivitySnapshot;
  }

  async getProfilePortfolio(userId: string): Promise<UserProfilePortfolio> {
    const response = await this.fetchWithAuth(
      `${this.baseUrl}/profile_portfolio.php?id=${encodeURIComponent(userId)}`
    );
    if (!response.success) {
      throw new Error(response.message || 'Failed to fetch profile portfolio');
    }
    return response.data as UserProfilePortfolio;
  }

  async deleteUser(userId: string, force = false): Promise<boolean> {
    const token = localStorage.getItem('token');
    const url = `${this.baseUrl}/delete.php?id=${userId}${force ? '&force=true' : ''}`;
    const response = await fetch(url, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      }
    });

    const data = await response.json();
    
    if (!response.ok) {
      // Handle specific error cases with detailed messages
      if (response.status === 409) {
        throw new Error(data.message || 'Cannot delete user. User has associated data that must be removed first.');
      }
      throw new Error(data.message || 'Failed to delete user');
    }
    
    if (!data.success) {
      throw new Error(data.message || 'Failed to delete user');
    }

    return true;
  }

  /**
   * Why: Super Admin drafts Experience Certificates with role-based AI/catalog
   * suggestions for technologies, responsibilities, and assessment copy.
   */
  async suggestExperienceCertificate(input: {
    designation: string;
    app_role?: string | null;
    salutation?: string;
    full_name?: string;
    employment_type?: string;
  }): Promise<{
    pack_key: string;
    pack_label: string;
    technologies: string;
    responsibilities: string;
    assessment: string;
    source: "ai" | "catalog";
  }> {
    const token = localStorage.getItem("token");
    if (!token) throw new Error("Authentication token not found");

    const response = await axios.post<{
      success: boolean;
      data?: {
        pack_key: string;
        pack_label: string;
        technologies: string;
        responsibilities: string;
        assessment: string;
        source: "ai" | "catalog";
      };
      message?: string;
    }>(
      `${ENV.API_URL}/users/experience_certificate_suggest.php`,
      {
        designation: input.designation,
        app_role: input.app_role ?? "",
        salutation: input.salutation ?? "Mr",
        full_name: input.full_name ?? "",
        employment_type: input.employment_type ?? "full-time",
      },
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (!response.data.success || !response.data.data) {
      throw new Error(
        response.data.message || "Failed to suggest certificate content"
      );
    }
    return response.data.data;
  }

  /**
   * Why: Persist certificate snapshot + mint public verify token (Admin scope).
   */
  async publishExperienceCertificate(
    userId: string,
    payload: ExperienceCertificatePayload
  ): Promise<{
    token: string;
    reference_no: string;
    public_path: string;
    created_at: string | null;
    status: string;
  }> {
    const token = localStorage.getItem("token");
    if (!token) throw new Error("Authentication token not found");

    const response = await axios.post<{
      success: boolean;
      data?: {
        token: string;
        reference_no: string;
        public_path: string;
        created_at: string | null;
        status: string;
      };
      message?: string;
    }>(
      `${ENV.API_URL}/users/experience_certificate.php`,
      { user_id: userId, ...payload },
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (!response.data.success || !response.data.data) {
      throw new Error(
        response.data.message || "Failed to publish verification link"
      );
    }
    return response.data.data;
  }

  async getExperienceCertificateLink(userId: string): Promise<{
    token: string;
    reference_no: string;
    public_path: string;
    created_at: string | null;
    status: string;
    certificate?: ExperienceCertificatePayload | null;
  } | null> {
    const token = localStorage.getItem("token");
    if (!token) throw new Error("Authentication token not found");

    const response = await axios.get<{
      success: boolean;
      data?: {
        user_id: string;
        active: {
          token: string;
          reference_no: string;
          public_path: string;
          created_at: string | null;
          status: string;
          certificate?: ExperienceCertificatePayload | null;
        } | null;
      };
      message?: string;
    }>(`${ENV.API_URL}/users/experience_certificate.php`, {
      params: { user_id: userId },
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.data.success) {
      throw new Error(
        response.data.message || "Failed to load verification link"
      );
    }
    return response.data.data?.active ?? null;
  }

  async revokeExperienceCertificateLink(userId: string): Promise<boolean> {
    const token = localStorage.getItem("token");
    if (!token) throw new Error("Authentication token not found");

    const response = await axios.delete<{
      success: boolean;
      data?: { revoked?: boolean };
      message?: string;
    }>(`${ENV.API_URL}/users/experience_certificate.php`, {
      params: { user_id: userId },
      data: { user_id: userId },
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.data.success) {
      throw new Error(
        response.data.message || "Failed to revoke verification link"
      );
    }
    return Boolean(response.data.data?.revoked);
  }

  async generateUserDashboardLink(userId: string): Promise<{ url: string; expires_at: string; ttl_seconds: number }> {
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        throw new Error('Authentication token not found');
      }

      const frontendOrigin =
        typeof window !== 'undefined' ? window.location.origin : undefined;

      const response = await axios.post<{ success: boolean; data: { url: string; expires_at: string; ttl_seconds: number }; message?: string }>(
        `${ENV.API_URL}/users/generate-dashboard-link.php`,
        {
          userId,
          ...(frontendOrigin ? { frontend_origin: frontendOrigin } : {}),
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.data.success) {
        const data = response.data.data;
        // Why: Keep impersonation on the same host the admin is using (local ↔ production).
        if (frontendOrigin && data?.url) {
          try {
            const parsed = new URL(data.url);
            data.url = `${frontendOrigin}${parsed.pathname}${parsed.search}${parsed.hash}`;
          } catch {
            // keep API url
          }
        }
        return data;
      } else {
        throw new Error(response.data.message || 'Failed to generate dashboard link');
      }
    } catch (error: any) {
      //console.error('Error generating dashboard link:', error);
      throw new Error(error.response?.data?.message || error.message || 'Failed to generate dashboard link');
    }
  }
}

export const userService = new UserService();
