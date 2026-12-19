/**
 * Why: Testers and developers should land on their own work (My Bugs / My Retests / …)
 * when opening a list or going Back without an explicit tab. Admins keep the full catalog.
 */

export type OwnableListKind =
  | "bugs"
  | "retests"
  | "fixes"
  | "updates"
  | "projects";

const OWN_TABS: Record<
  OwnableListKind,
  { mine: string; all: string; legacy?: string[] }
> = {
  bugs: { mine: "my-bugs", all: "all-bugs", legacy: ["bugs"] },
  retests: {
    mine: "my-retests",
    all: "all-retests",
    legacy: ["retests"],
  },
  fixes: { mine: "my-fixes", all: "all-fixes", legacy: ["fixes"] },
  updates: {
    mine: "my-updates",
    all: "all-updates",
    legacy: ["updates"],
  },
  projects: {
    mine: "my-projects",
    all: "all-projects",
    legacy: ["projects"],
  },
};

export function prefersOwnListTab(role?: string | null): boolean {
  const r = String(role || "").toLowerCase();
  return r === "tester" || r === "developer";
}

/**
 * Default tab when the URL has none.
 * Projects: developers → my-projects; admins → all-projects; testers → no tab
 * (tester Projects page has no All/My split).
 */
export function defaultListTab(
  kind: OwnableListKind,
  role?: string | null
): string {
  const r = String(role || "").toLowerCase();
  const tabs = OWN_TABS[kind];

  if (kind === "projects") {
    if (r === "developer") return tabs.mine;
    if (r === "admin") return tabs.all;
    return "";
  }

  // Testers verify other people's fixes — "My Fixes" is fixed_by, so it is empty for them.
  if (kind === "fixes" && r === "tester") return tabs.all;

  return prefersOwnListTab(r) ? tabs.mine : tabs.all;
}

/** Scope persisted list filters so admin and impersonated tester views cannot leak into each other. */
export function listFilterScope(
  user?: { id?: string | number | null; admin_id?: string | number | null } | null
): string | undefined {
  if (user?.id == null || String(user.id).trim() === "") return undefined;
  return user.admin_id ? `imp:${user.id}` : String(user.id);
}

/** Resolve a URL/search tab (or legacy alias) to a concrete list tab. */
export function resolveListTab(
  kind: OwnableListKind,
  urlTab: string | null | undefined,
  role?: string | null
): string {
  const tabs = OWN_TABS[kind];
  const raw = String(urlTab || "").trim().toLowerCase();
  if (raw === tabs.mine || raw === tabs.all) return raw;
  if (tabs.legacy?.includes(raw)) {
    return defaultListTab(kind, role) || tabs.all;
  }
  return defaultListTab(kind, role) || tabs.all;
}

/**
 * Ensure a list path includes the preferred tab when none is present.
 * Preserves an existing `tab` query (user intentionally chose All/My).
 */
export function withPreferredListTab(
  pathOrUrl: string,
  kind: OwnableListKind,
  role?: string | null
): string {
  const preferred = defaultListTab(kind, role);
  if (!preferred) return pathOrUrl;

  try {
    const absolute = /^https?:\/\//i.test(pathOrUrl);
    const url = absolute
      ? new URL(pathOrUrl)
      : new URL(pathOrUrl, "http://list-tab.local");
    if (!url.searchParams.get("tab")) {
      url.searchParams.set("tab", preferred);
    }
    if (absolute) return url.toString();
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    if (/[?&]tab=/.test(pathOrUrl)) return pathOrUrl;
    const sep = pathOrUrl.includes("?") ? "&" : "?";
    return `${pathOrUrl}${sep}tab=${encodeURIComponent(preferred)}`;
  }
}

/** Sidebar / bare nav path for a list kind (role-prefixed by caller). */
export function listNavPath(kind: OwnableListKind, role?: string | null): string {
  const base = `/${kind}`;
  return withPreferredListTab(base, kind, role);
}
