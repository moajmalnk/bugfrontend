/** Why: Shareable deep link — `?lighthouse=1` opens the audit modal (Rule 26 Back closes). */
export const WEB_PERFORMANCE_URL_PARAM = 'lighthouse';

export function buildWebPerformanceProjectPath(
  role: string,
  projectId: string
): string {
  const safeRole = role.trim() || 'admin';
  return `/${safeRole}/projects/${projectId}?${WEB_PERFORMANCE_URL_PARAM}=1`;
}