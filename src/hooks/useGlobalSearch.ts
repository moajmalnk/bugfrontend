import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { bugService } from "@/services/bugService";
import { clientService } from "@/services/clientService";
import { googleDocsService } from "@/services/googleDocsService";
import { googleSheetsService } from "@/services/googleSheetsService";
import { projectService } from "@/services/projectService";
import { sharedTaskService } from "@/services/sharedTaskService";
import { updateService } from "@/services/updateService";
import { userService } from "@/services/userService";
import { listCodoRules } from "@/services/codoRulesService";
import {
  buildCodoRuleSearchHref,
  buildRolePath,
  createPermissionChecker,
  formatSearchContactLine,
  formatUserSearchSubtitle,
  getCodoRuleSearchKeywords,
  getProjectContactKeywords,
  getUserSearchKeywords,
  getVisiblePages,
  isUserAssignedToProject,
  looksLikeCodoRuleQuery,
  matchesSearchText,
  type SearchCategory,
  type SearchResult,
  type SearchTab,
} from "@/lib/globalSearchIndex";
import type { Project } from "@/services/projectService";

/** Bump when search indexing fields change so in-session cache refreshes. */
const SEARCH_INDEX_VERSION = "features-codo-rules-search-v5";

interface SearchCache {
  pages: SearchResult[];
  help: SearchResult[];
  rules: SearchResult[];
  users: SearchResult[];
  clients: SearchResult[];
  bugs: SearchResult[];
  fixes: SearchResult[];
  docs: SearchResult[];
  sheets: SearchResult[];
  other: SearchResult[];
}

let sessionCache: SearchCache | null = null;
let sessionCacheKey = "";

function buildCacheKey(
  role: string,
  userId: string,
  permissions: string[],
  isWorkforce: boolean,
  isSuperAdmin: boolean
): string {
  return `${SEARCH_INDEX_VERSION}:${role}:${userId}:${isWorkforce ? "wf" : "nowf"}:${isSuperAdmin ? "sa" : "nosa"}:${[...permissions].sort().join(",")}`;
}

interface UseGlobalSearchOptions {
  query: string;
  activeTab: SearchTab;
  role: string;
  userId?: string;
  permissions: string[];
  enabled: boolean;
  /** CODO workforce (non-testers + CODO testers); hides work pages for client testers. */
  isWorkforce?: boolean;
  /** Super Admin hierarchy — CRM / OT / system pages. */
  isSuperAdmin?: boolean;
}

export function useGlobalSearch({
  query,
  activeTab,
  role,
  userId,
  permissions,
  enabled,
  isWorkforce = role !== "tester",
  isSuperAdmin = false,
}: UseGlobalSearchOptions) {
  const [loading, setLoading] = useState(false);
  const [cache, setCache] = useState<SearchCache | null>(
    sessionCacheKey.startsWith(SEARCH_INDEX_VERSION) ? sessionCache : null
  );
  const fetchStarted = useRef(false);

  const hasPermission = useCallback(
    (key: string) => createPermissionChecker(permissions)(key),
    [permissions]
  );

  const loadData = useCallback(async () => {
    const key = buildCacheKey(role, userId ?? "", permissions, isWorkforce, isSuperAdmin);
    if (sessionCache && sessionCacheKey === key) {
      setCache(sessionCache);
      return;
    }

    setLoading(true);
    try {
      const visiblePages = getVisiblePages({
        role,
        hasPermission,
        isWorkforce,
        isSuperAdmin,
      });
      const pages = visiblePages
        .filter((p) => p.category === "pages")
        .map((page) => ({
          ...page,
          href: buildRolePath(role, page.href),
        }));

      const help = visiblePages
        .filter((p) => p.category === "help")
        .map((page) => ({
          ...page,
          href: buildRolePath(role, page.href),
        }));

      const restrictToAssignedProjects = role === "developer" || role === "tester";

      const canSearchCodoRules =
        isWorkforce &&
        (hasPermission("CODO_VIEW") ||
          hasPermission("SUPER_ADMIN") ||
          role === "admin");

      const [
        usersResult,
        clientsResult,
        bugsResult,
        projectsResult,
        updatesResult,
        docsResult,
        sheetsResult,
        tasksResult,
        codoRulesResult,
      ] = await Promise.allSettled([
        // Why: User/client entity search is Super Admin CRM only; Admins still list users via leave APIs.
        role === "admin" && isSuperAdmin ? userService.getUsers() : Promise.resolve([]),
        role === "admin" && isSuperAdmin ? clientService.getClients() : Promise.resolve([]),
        bugService.getBugs({ limit: 1000 }),
        projectService.getProjects(),
        updateService.getUpdates(),
        role === "admin"
          ? googleDocsService.getAllDocuments()
          : role !== "tester"
            ? Promise.all([
                googleDocsService.getSharedDocuments(),
                googleDocsService.listGeneralDocuments(),
              ])
            : Promise.resolve([[], []]),
        role === "admin"
          ? googleSheetsService.getAllSheets()
          : role !== "tester"
            ? Promise.all([
                googleSheetsService.getSharedSheets(),
                googleSheetsService.listGeneralSheets(),
              ])
            : Promise.resolve([[], []]),
        role !== "tester" &&
        (hasPermission("TASKS_VIEW_ALL") ||
          hasPermission("TASKS_VIEW_ASSIGNED") ||
          hasPermission("TASKS_CREATE"))
          ? sharedTaskService.getSharedTasks()
          : Promise.resolve([]),
        canSearchCodoRules
          ? listCodoRules({ include_inactive: false })
          : Promise.resolve({ rules: [], counts: { all: 0, developer: 0, tester: 0, project: 0 }, ack_table_ready: false }),
      ]);

      const allProjects =
        projectsResult.status === "fulfilled" ? projectsResult.value : [];

      const accessibleProjects = restrictToAssignedProjects
        ? allProjects.filter((project) =>
            isUserAssignedToProject(project as Project, userId, role)
          )
        : allProjects;

      const accessibleProjectIds = new Set(accessibleProjects.map((project) => project.id));

      const canAccessProjectResult = (projectId?: string | null) =>
        !restrictToAssignedProjects || (projectId ? accessibleProjectIds.has(projectId) : false);

      const users: SearchResult[] =
        usersResult.status === "fulfilled"
          ? usersResult.value.map((user) => ({
              id: `user-${user.id}`,
              category: "users" as const,
              title: user.username || user.name || "User",
              subtitle: formatUserSearchSubtitle(user),
              href: buildRolePath(role, `/users/${user.id}`),
              avatar: user.avatar ?? null,
              badge: user.role
                ? String(user.role).charAt(0).toUpperCase() +
                  String(user.role).slice(1)
                : null,
              keywords: getUserSearchKeywords(user),
            }))
          : [];

      const clients: SearchResult[] =
        clientsResult.status === "fulfilled"
          ? clientsResult.value.map((client) => ({
              id: `client-${client.id}`,
              category: "clients" as const,
              title: client.corporate_name,
              subtitle: formatSearchContactLine(
                client.primary_contact_name,
                client.direct_email,
                client.direct_phone
              ),
              href: buildRolePath(role, `/clients/${client.id}`),
              keywords: [
                client.corporate_name,
                client.primary_contact_name,
                client.direct_email,
                client.direct_phone,
                client.website,
                client.hq_location,
                client.gst_tax_id,
                client.position,
                client.notes,
                client.market_industry,
                client.commercial_status,
              ],
            }))
          : [];

      const allBugs =
        bugsResult.status === "fulfilled" ? bugsResult.value.bugs : [];

      const bugs: SearchResult[] = allBugs
        .filter((bug) => bug.status !== "fixed")
        .filter((bug) => canAccessProjectResult(bug.project_id))
        .map((bug) => ({
          id: `bug-${bug.id}`,
          category: "bugs" as const,
          title: bug.title,
          subtitle: formatSearchContactLine(bug.status, bug.project_name, bug.reporter_name),
          href: buildRolePath(role, `/bugs/${bug.id}`),
          keywords: [
            bug.title,
            bug.description,
            bug.expected_result,
            bug.actual_result,
            bug.id,
            bug.project_name,
            bug.reporter_name,
          ],
        }));

      const fixes: SearchResult[] = allBugs
        .filter((bug) => bug.status === "fixed")
        .filter((bug) => canAccessProjectResult(bug.project_id))
        .map((bug) => ({
          id: `fix-${bug.id}`,
          category: "fixes" as const,
          title: bug.title,
          subtitle: formatSearchContactLine("fixed", bug.project_name, bug.reporter_name),
          href: buildRolePath(role, `/bugs/${bug.id}`),
          keywords: [
            bug.title,
            bug.description,
            bug.expected_result,
            bug.actual_result,
            bug.fix_description,
            bug.id,
            bug.project_name,
            bug.reporter_name,
          ],
        }));

      const docs: SearchResult[] = [];
      if (docsResult.status === "fulfilled") {
        if (role === "admin") {
          const grouped = docsResult.value as Awaited<
            ReturnType<typeof googleDocsService.getAllDocuments>
          >;
          grouped.documents?.forEach((group) => {
            group.documents.forEach((doc) => {
              docs.push({
                id: `doc-${doc.id}`,
                category: "docs",
                title: doc.doc_title,
                subtitle: [group.project_name, doc.creator_name]
                  .filter(Boolean)
                  .join(" · "),
                href: doc.google_doc_url,
                external: true,
                keywords: [
                  doc.doc_title,
                  group.project_name,
                  doc.creator_name ?? undefined,
                  doc.template_name ?? undefined,
                ],
              });
            });
          });
        } else if (role !== "tester") {
          const [shared, general] = docsResult.value as [
            Awaited<ReturnType<typeof googleDocsService.getSharedDocuments>>,
            Awaited<ReturnType<typeof googleDocsService.listGeneralDocuments>>,
          ];
          const seen = new Set<number>();
          [...shared, ...general].forEach((doc) => {
            if (seen.has(doc.id)) return;
            seen.add(doc.id);
            docs.push({
              id: `doc-${doc.id}`,
              category: "docs",
              title: doc.doc_title,
              subtitle: [doc.project_name, doc.creator_name]
                .filter(Boolean)
                .join(" · "),
              href: doc.google_doc_url,
              external: true,
              keywords: [
                doc.doc_title,
                doc.project_name ?? undefined,
                doc.creator_name ?? undefined,
                doc.template_name ?? undefined,
              ],
            });
          });
        }
      }

      const sheets: SearchResult[] = [];
      if (sheetsResult.status === "fulfilled") {
        if (role === "admin") {
          const grouped = sheetsResult.value as Awaited<
            ReturnType<typeof googleSheetsService.getAllSheets>
          >;
          grouped.sheets?.forEach((group) => {
            group.sheets.forEach((sheet) => {
              sheets.push({
                id: `sheet-${sheet.id}`,
                category: "sheets",
                title: sheet.sheet_title,
                subtitle: [group.project_name, sheet.creator_name]
                  .filter(Boolean)
                  .join(" · "),
                href: sheet.google_sheet_url,
                external: true,
                keywords: [
                  sheet.sheet_title,
                  group.project_name,
                  sheet.creator_name ?? undefined,
                  sheet.template_name ?? undefined,
                ],
              });
            });
          });
        } else if (role !== "tester") {
          const [shared, general] = sheetsResult.value as [
            Awaited<ReturnType<typeof googleSheetsService.getSharedSheets>>,
            Awaited<ReturnType<typeof googleSheetsService.listGeneralSheets>>,
          ];
          const seen = new Set<number>();
          [...shared, ...general].forEach((sheet) => {
            if (seen.has(sheet.id)) return;
            seen.add(sheet.id);
            sheets.push({
              id: `sheet-${sheet.id}`,
              category: "sheets",
              title: sheet.sheet_title,
              subtitle: [sheet.project_name, sheet.creator_name]
                .filter(Boolean)
                .join(" · "),
              href: sheet.google_sheet_url,
              external: true,
              keywords: [
                sheet.sheet_title,
                sheet.project_name ?? undefined,
                sheet.creator_name ?? undefined,
                sheet.template_name ?? undefined,
              ],
            });
          });
        }
      }

      const phaseLabel = (phase?: string) => {
        if (phase === "developer") return "Developer";
        if (phase === "tester") return "Tester / QA";
        if (phase === "project") return "Project";
        return "Rule";
      };

      const rules: SearchResult[] =
        codoRulesResult.status === "fulfilled"
          ? codoRulesResult.value.rules
              .filter((rule) => rule.is_active !== false)
              .map((rule) => ({
                id: `codo-rule-${rule.id}`,
                category: "rules" as const,
                title: rule.title,
                subtitle: formatSearchContactLine(
                  rule.rule_key,
                  phaseLabel(rule.phase),
                  rule.subtitle
                ),
                href: buildCodoRuleSearchHref(role, rule.rule_key, rule.phase),
                badge: phaseLabel(rule.phase),
                keywords: getCodoRuleSearchKeywords(rule),
              }))
          : [];

      const other: SearchResult[] = [];

      accessibleProjects.forEach((project) => {
        const contactKeywords = getProjectContactKeywords(project);
        const clientLabel =
          project.client?.corporate_name ||
          project.client_name ||
          project.client_contact_name;

        other.push({
          id: `project-${project.id}`,
          category: "other",
          title: project.name,
          subtitle: formatSearchContactLine(
            "Project",
            clientLabel,
            project.client_email || project.client?.direct_email,
            project.client_phone || project.client?.direct_phone
          ),
          href: buildRolePath(role, `/projects/${project.id}`),
          keywords: contactKeywords,
        });
      });

      if (updatesResult.status === "fulfilled") {
        updatesResult.value
          .filter((update) => canAccessProjectResult(update.project_id))
          .forEach((update) => {
            other.push({
              id: `update-${update.id}`,
              category: "other",
              title: update.title,
              subtitle: [update.status, update.project_name]
                .filter(Boolean)
                .join(" · "),
              href: buildRolePath(role, `/updates/${update.id}`),
              keywords: [update.title, update.description, update.project_name],
            });
          });
      }

      if (tasksResult.status === "fulfilled") {
        tasksResult.value.forEach((task) => {
          other.push({
            id: `task-${task.id}`,
            category: "other",
            title: task.title,
            subtitle: [task.status, task.project_names?.join(", ")]
              .filter(Boolean)
              .join(" · "),
            href: buildRolePath(role, "/my-tasks?tab=shared-tasks"),
            keywords: [
              task.title,
              task.description,
              task.assigned_to_name,
              ...(task.project_names ?? []),
            ],
          });
        });
      }

      const nextCache: SearchCache = {
        pages,
        help,
        rules,
        users,
        clients,
        bugs,
        fixes,
        docs,
        sheets,
        other,
      };

      sessionCache = nextCache;
      sessionCacheKey = key;
      setCache(nextCache);
    } finally {
      setLoading(false);
    }
  }, [role, userId, permissions, hasPermission, isWorkforce, isSuperAdmin]);

  useEffect(() => {
    if (!enabled) {
      fetchStarted.current = false;
      return;
    }
    if (!fetchStarted.current) {
      fetchStarted.current = true;
      loadData();
    }
  }, [enabled, loadData]);

  const filterResults = useCallback(
    (items: SearchResult[], limit = 20) => {
      if (!query.trim()) return items.slice(0, limit);
      return items
        .filter((item) =>
          matchesSearchText(
            query,
            item.title,
            item.subtitle,
            ...(item.keywords ?? [])
          )
        )
        .slice(0, limit);
    },
    [query]
  );

  const results = useMemo(() => {
    if (!cache) return [];

    const hasQuery = Boolean(query.trim());
    const looksLikeEmployeeCode =
      /codo/i.test(query) || /^[a-z0-9]+(?:-[a-z0-9]+){1,3}$/i.test(query.trim());

    const byCategory: Record<SearchCategory, SearchResult[]> = {
      pages: filterResults(cache.pages, hasQuery ? 24 : 14),
      help: filterResults(cache.help, hasQuery ? 20 : 8),
      rules: filterResults(cache.rules, hasQuery ? 24 : 8),
      users: filterResults(cache.users, looksLikeEmployeeCode ? 30 : 20),
      clients: filterResults(cache.clients),
      bugs: filterResults(cache.bugs),
      fixes: filterResults(cache.fixes),
      docs: filterResults(cache.docs),
      sheets: filterResults(cache.sheets),
      other: filterResults(cache.other),
    };

    if (activeTab === "all") {
      if (!hasQuery) {
        return [...byCategory.pages, ...byCategory.help, ...byCategory.rules.slice(0, 6)];
      }

      // Why: Rule-number queries should surface BugRicer Rules first (e.g. “rule 12”).
      if (looksLikeCodoRuleQuery(query) && byCategory.rules.length > 0) {
        return [
          ...byCategory.rules,
          ...byCategory.pages,
          ...byCategory.help,
          ...byCategory.users,
          ...byCategory.clients,
          ...byCategory.bugs,
          ...byCategory.fixes,
          ...byCategory.docs,
          ...byCategory.sheets,
          ...byCategory.other,
        ].slice(0, 28);
      }

      // Why: Employee-ID style queries should surface people before pages/help.
      if (looksLikeEmployeeCode && byCategory.users.length > 0) {
        return [
          ...byCategory.users,
          ...byCategory.pages,
          ...byCategory.help,
          ...byCategory.rules,
          ...byCategory.clients,
          ...byCategory.bugs,
          ...byCategory.fixes,
          ...byCategory.docs,
          ...byCategory.sheets,
          ...byCategory.other,
        ].slice(0, 24);
      }

      return [
        ...byCategory.pages,
        ...byCategory.help,
        ...byCategory.rules,
        ...byCategory.users,
        ...byCategory.clients,
        ...byCategory.bugs,
        ...byCategory.fixes,
        ...byCategory.docs,
        ...byCategory.sheets,
        ...byCategory.other,
      ].slice(0, 28);
    }

    return byCategory[activeTab];
  }, [cache, activeTab, filterResults, query]);

  return { results, loading, reload: loadData };
}
