/**
 * Why: Check-in stores a concrete plan per selected project (not only a freeform
 * blob), so admin reviews, WhatsApp/email, and user history stay structured.
 */

export type PlannedProjectPlan = {
  project_id: string;
  project_name: string;
  plan: string;
};

export type PlannedProjectPlanMap = Record<string, string>;

const MAX_PLAN_CHARS = 500;

export function clampProjectPlan(value: string): string {
  return value.slice(0, MAX_PLAN_CHARS);
}

export function normalizePlannedProjectPlanMap(
  value: unknown
): PlannedProjectPlanMap {
  if (!value) return {};
  if (typeof value === 'string') {
    try {
      return normalizePlannedProjectPlanMap(JSON.parse(value));
    } catch {
      return {};
    }
  }
  if (Array.isArray(value)) {
    const next: PlannedProjectPlanMap = {};
    for (const row of value) {
      if (!row || typeof row !== 'object') continue;
      const id = String((row as PlannedProjectPlan).project_id || '').trim();
      const plan = String((row as PlannedProjectPlan).plan || '').trim();
      if (id && plan) next[id] = plan.slice(0, MAX_PLAN_CHARS);
    }
    return next;
  }
  if (typeof value === 'object') {
    const next: PlannedProjectPlanMap = {};
    for (const [id, plan] of Object.entries(value as Record<string, unknown>)) {
      const key = String(id || '').trim();
      const text = String(plan || '').trim();
      if (key && text) next[key] = text.slice(0, MAX_PLAN_CHARS);
    }
    return next;
  }
  return {};
}

export function buildPlannedProjectPlanRows(
  selectedProjectIds: string[],
  planByProjectId: PlannedProjectPlanMap,
  projects: Array<{ id: string; name: string }>
): PlannedProjectPlan[] {
  const nameById = new Map(projects.map((p) => [p.id, p.name]));
  return selectedProjectIds
    .map((id) => {
      const plan = String(planByProjectId[id] || '').trim();
      if (!plan) return null;
      return {
        project_id: id,
        project_name: nameById.get(id) || id,
        plan: plan.slice(0, MAX_PLAN_CHARS),
      };
    })
    .filter(Boolean) as PlannedProjectPlan[];
}

/** Why: Keep legacy planned_work readable for email/WhatsApp and older admin views. */
export function formatPlannedWorkSummary(
  rows: PlannedProjectPlan[],
  generalNotes?: string
): string {
  const parts: string[] = [];
  for (const row of rows) {
    parts.push(`• ${row.project_name}\n  ${row.plan}`);
  }
  const notes = String(generalNotes || '').trim();
  if (notes) {
    if (parts.length > 0) parts.push(`Other notes:\n${notes}`);
    else parts.push(notes);
  }
  return parts.join('\n\n').trim();
}

export function selectedProjectPlansComplete(
  selectedProjectIds: string[],
  planByProjectId: PlannedProjectPlanMap
): boolean {
  if (selectedProjectIds.length === 0) return true;
  return selectedProjectIds.every(
    (id) => String(planByProjectId[id] || '').trim().length >= 3
  );
}

export const PROJECT_PLAN_MAX_CHARS = MAX_PLAN_CHARS;

/** Why: Server stores a composed planned_work; UI “Other notes” should not show project blocks again. */
export function extractGeneralPlannedNotes(
  plannedWork: string | null | undefined,
  hasStructuredPlans: boolean
): string {
  const text = String(plannedWork || '').trim();
  if (!text) return '';
  if (!hasStructuredPlans) return text;
  const marker = /(?:^|\n)Other notes:\s*\n?/i;
  const match = text.match(marker);
  if (match && typeof match.index === 'number') {
    return text.slice(match.index + match[0].length).trim();
  }
  // Fully composed from plans only — leave general notes empty.
  if (/^•\s+/m.test(text)) return '';
  return text;
}
