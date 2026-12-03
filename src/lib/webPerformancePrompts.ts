/**
 * Why: Web projects must ship Lighthouse Performance ≥ 95 on Mobile and Desktop.
 * Developers paste this into Cursor / Antigravity to audit, fix bottlenecks, and
 * re-verify in a clean Incognito run (IndexedDB/cache must not inflate scores).
 */

export type WebPerformanceProject = {
  id?: string;
  name?: string;
  frontend_domain?: string | null;
  vercel_domain?: string | null;
  website_url?: string | null;
  domain?: string | null;
};

function firstUrl(...candidates: Array<string | null | undefined>): string {
  for (const raw of candidates) {
    const value = String(raw || "").trim();
    if (!value) continue;
    if (/^https?:\/\//i.test(value)) return value;
    if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(value)) return `https://${value}`;
  }
  return "";
}

export function resolveProjectWebUrl(project: WebPerformanceProject): string {
  return firstUrl(
    project.frontend_domain,
    project.vercel_domain,
    project.website_url,
    project.domain
  );
}

/**
 * Cursor / Antigravity agent prompt — Performance DoD for web projects.
 */
export function buildWebPerformanceCursorPrompt(project: WebPerformanceProject): string {
  const name = (project.name || "Web project").trim();
  const url = resolveProjectWebUrl(project) || "(paste production or staging HTTPS URL)";

  return `You are optimizing a production web app for Google Chrome Lighthouse.

# Project
- Name: ${name}
- URL to audit: ${url}
- Platforms in scope: Web (Mobile + Desktop Lighthouse)

# Definition of Done (mandatory)
Achieve ALL of the following on the live URL (or production-like deploy):
1. Lighthouse **Performance ≥ 95** on **Mobile**
2. Lighthouse **Performance ≥ 95** on **Desktop**
3. Prefer **100** where achievable without breaking product UX
4. Accessibility, Best Practices, and SEO should stay **≥ 90** (do not regress them to chase Performance)
5. Scores must be measured in a **clean Incognito / private window** with empty cache — IndexedDB, Service Worker caches, and logged-in storage must NOT inflate the score
6. Do not mark Done from a single Desktop-only run or a warm cached session

# How to run Lighthouse (human or agent)
1. Open Chrome → Incognito
2. DevTools → Lighthouse
3. Mode: Navigation (default)
4. Categories: Performance, Accessibility, Best Practices, SEO
5. Run once with Device = **Mobile**, save/screenshot scores + top opportunities
6. Run again with Device = **Desktop**, save/screenshot scores + top opportunities
7. If Chrome warns about IndexedDB / stored data affecting scores: close, re-open Incognito, clear site data, re-run

# Fix strategy (root cause, not workarounds)
Work through opportunities until Mobile and Desktop Performance are both ≥ 95:

## Critical rendering path
- Reduce render-blocking CSS/JS; defer/async non-critical scripts
- Preload only critical fonts/assets; use font-display: swap (or optional where safe)
- Keep LCP element discoverable early; reserve width/height to avoid CLS
- Avoid large hero PNG/JPEG — ship WebP/AVIF with proper dimensions + lazy-load below the fold
- Remove unused JS/CSS; code-split routes; avoid shipping admin-only bundles to the public landing page

## JavaScript & main thread
- Cut long tasks (>50ms); split heavy work; avoid blocking hydration where possible
- Prefer tree-shaken modern libs; do not add moment/lodash/heavy chart SDKs on the landing path unless required
- Gate third-party scripts (analytics, chat, WhatsApp widgets) so they do not destroy TBT/LCP
- No artificial setTimeout “fixes”; fix the cause (CODO: root cause over workarounds)

## Network & caching
- Compress text assets (Brotli/gzip); cache hashed static assets long-term
- index.html / HTML shell: Cache-Control: no-cache (or short revalidate)
- Images: responsive srcset, modern formats, correct sizes attribute
- Avoid huge JSON payloads on first paint; paginate / defer secondary data

## CLS / INP / UX
- No layout jumps from ads, fonts, banners, or late-injected UI
- Buttons/inputs remain responsive; avoid main-thread lock during first interaction
- Do not disable zoom as a mobile “fix”; keep layout responsive

## Framework / hosting notes (apply what matches the stack)
- Next.js / React / Vite / Flutter Web / PHP SPA: measure the real public URL users hit
- If using a Service Worker: never cache private API responses; version caches; delete old caches on activate
- Vercel/CDN: confirm production build (not \`npm run dev\`) is what Lighthouse hits

# Deliverables before Done
1. Mobile Performance score (number) + Desktop Performance score (number), both ≥ 95
2. Short list of changes made (files + why they moved LCP/TBT/CLS)
3. Confirmation audits were run in **Incognito** with no IndexedDB warning (or warning resolved)
4. Note any remaining opportunities that are intentionally accepted (with product reason)

# Out of scope / do not
- Do not fake scores with extensions, throttling off, or desktop-only emulation claimed as mobile
- Do not break auth, payments, forms, or accessibility to chase 100
- Do not commit secrets, or leave debug console.log in production

Start by auditing ${url} (Mobile then Desktop), prioritize the top Lighthouse opportunities by estimated savings, implement fixes, rebuild/redeploy if needed, and re-audit until both Performance scores are ≥ 95.`;
}
