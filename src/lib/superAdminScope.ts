/**
 * Why: Regular Admins share JWT role `admin` with Super Admins. These modules are
 * hierarchy-sensitive (people, payroll-adjacent hours, system recovery) and must
 * stay Super Admin only — nav hide alone is not enough (CODO Rule 60).
 */

export const SUPER_ADMIN_DENIED_TITLE = "Super Admin only";
export const SUPER_ADMIN_DENIED_DESCRIPTION =
  "OT, Official Leave, fix hours, Users, Clients, Settings, BugBackup and Recycle Bin are reserved for Super Admins.";

/** Path suffixes under `/:role/...` that require Super Admin. */
export const SUPER_ADMIN_ROUTE_PREFIXES = [
  "/users",
  "/clients",
  "/overtime-requests",
  "/official-leave",
  "/settings",
  "/bugbackup",
  "/recycle-bin",
] as const;

function normalizeRolePath(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0) return "/";
  // Strip role prefix: /admin/users → /users
  const maybeRole = parts[0];
  if (["admin", "developer", "tester", "user", "creator"].includes(maybeRole)) {
    return "/" + parts.slice(1).join("/");
  }
  return pathname.startsWith("/") ? pathname : `/${pathname}`;
}

/** Why: /users/:id/work-stats/:date stays for ops; list/detail/permissions/add-hours do not. */
export function isSuperAdminOnlyPath(pathname: string): boolean {
  const path = normalizeRolePath(pathname).split("?")[0] || "/";

  if (/^\/users\/[^/]+\/work-stats(\/|$)/.test(path)) {
    return false;
  }

  return SUPER_ADMIN_ROUTE_PREFIXES.some((prefix) => {
    if (path === prefix) return true;
    if (path.startsWith(`${prefix}/`)) return true;
    return false;
  });
}
