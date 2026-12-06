import { buildExperienceCertificatePdf } from "@/lib/pdf/experienceCertificatePdf";
import { renderPdfBlobToCanvases } from "@/lib/pdf/renderPdfBlobToCanvases";
import {
  fetchPublicExperienceCertificate,
  type PublicExperienceCertificate,
} from "@/services/experienceCertificatePublicService";
import { Award, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";

type PageState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: PublicExperienceCertificate; pageCount: number };

function CertificateSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="h-8 w-56 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-700" />
      <div className="h-4 w-72 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-700" />
      <div className="aspect-[210/297] w-full animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-700" />
    </div>
  );
}

/**
 * Public verify: paint exact certificate pages to canvas (no PDF blob URL).
 * Blocks context-menu / drag / common save-print shortcuts on the viewer.
 * Screenshots cannot be fully prevented in a browser.
 */
export default function PublicExperienceCertificatePage() {
  const { token: rawToken } = useParams<{ token: string }>();
  const token = String(rawToken || "").trim().toLowerCase();
  const tokenValid = /^[a-f0-9]{32,64}$/.test(token);

  const [state, setState] = useState<PageState>({ status: "loading" });
  const pagesHostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Verify Experience Certificate · CODO";
    // App shell locks body scroll; public pages must opt in (see index.css).
    document.documentElement.classList.add("allow-body-scroll", "hide-scrollbar");
    document.body.classList.add("hide-scrollbar");
    let robots = document.querySelector('meta[name="robots"]');
    const created = !robots;
    if (!robots) {
      robots = document.createElement("meta");
      robots.setAttribute("name", "robots");
      document.head.appendChild(robots);
    }
    const previousRobots = robots.getAttribute("content");
    robots.setAttribute("content", "noindex, nofollow");
    return () => {
      document.title = previousTitle;
      document.documentElement.classList.remove(
        "allow-body-scroll",
        "hide-scrollbar"
      );
      document.body.classList.remove("hide-scrollbar");
      if (created && robots) {
        robots.remove();
      } else if (robots) {
        if (previousRobots) robots.setAttribute("content", previousRobots);
        else robots.removeAttribute("content");
      }
    };
  }, []);

  useEffect(() => {
    if (!tokenValid) {
      setState({
        status: "error",
        message: "This verification link is invalid or incomplete.",
      });
      return;
    }

    let cancelled = false;
    setState({ status: "loading" });
    const host = pagesHostRef.current;
    if (host) host.replaceChildren();

    void (async () => {
      try {
        const data = await fetchPublicExperienceCertificate(token);
        if (cancelled) return;

        // Build PDF in memory only — never assign blob: to an iframe/src.
        const { blob } = await buildExperienceCertificatePdf(data.certificate);
        if (cancelled) return;

        const pages = await renderPdfBlobToCanvases(blob, { scale: 1.75 });
        if (cancelled) return;

        const mount = pagesHostRef.current;
        if (!mount) {
          setState({
            status: "error",
            message: "Could not open the certificate preview.",
          });
          return;
        }

        mount.replaceChildren();
        for (const page of pages) {
          const wrap = document.createElement("div");
          wrap.className =
            "overflow-hidden rounded-xl bg-white shadow-[0_24px_64px_-24px_rgba(15,23,42,0.45)] ring-1 ring-black/10";
          page.canvas.className = "block h-auto w-full select-none";
          page.canvas.style.pointerEvents = "none";
          wrap.appendChild(page.canvas);
          mount.appendChild(wrap);
        }

        setState({
          status: "ready",
          data,
          pageCount: pages.length,
        });
      } catch (error: unknown) {
        if (cancelled) return;
        const message =
          error instanceof Error && error.message
            ? error.message
            : "This verification link is unavailable.";
        setState({ status: "error", message });
      }
    })();

    return () => {
      cancelled = true;
      pagesHostRef.current?.replaceChildren();
    };
  }, [token, tokenValid]);

  useEffect(() => {
    const blockKeys = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const meta = e.metaKey || e.ctrlKey;
      // Soft-block Save / Print shortcuts on this view-only page.
      if (meta && (key === "s" || key === "p")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("keydown", blockKeys, true);
    return () => window.removeEventListener("keydown", blockKeys, true);
  }, []);

  return (
    <main
      data-no-app-context-menu
      className="min-h-screen overflow-y-auto hide-scrollbar bg-gradient-to-br from-slate-50 via-white to-emerald-50/40 px-4 py-6 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 sm:py-8"
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
    >
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
        <header className="min-w-0 text-center">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            CODO AI Innovations
          </p>
          <h1 className="mt-2 flex items-center justify-center gap-2 text-2xl font-semibold text-slate-900 dark:text-white">
            <Award className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
            Experience certificate verification
          </h1>
          <p className="mx-auto mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
            Official CODO letterhead · view only · saving or downloading is not
            available here.
          </p>
        </header>

        {state.status === "loading" && (
          <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/80 sm:p-6">
            <CertificateSkeleton />
          </section>
        )}

        {state.status === "error" && (
          <section className="rounded-2xl border border-red-200 bg-red-50 px-4 py-6 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
            {state.message}
          </section>
        )}

        {/* Host is always mounted so canvases can attach after load. */}
        <div
          className={
            state.status === "ready"
              ? "flex flex-col gap-4"
              : "pointer-events-none invisible absolute h-0 w-0 overflow-hidden"
          }
          aria-hidden={state.status !== "ready"}
        >
          {state.status === "ready" ? (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:ring-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                Verified by {state.data.issuer}
              </span>
              <span className="rounded-xl bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {state.data.reference_no}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                View only · {state.pageCount} page
                {state.pageCount === 1 ? "" : "s"}
              </span>
            </div>
          ) : null}

          <div
            className="relative overflow-hidden rounded-2xl bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-200/80 via-slate-100 to-slate-200/60 p-3 sm:p-5 dark:from-slate-900 dark:via-slate-950 dark:to-black"
            onContextMenu={(e) => e.preventDefault()}
          >
            <div
              ref={pagesHostRef}
              className="mx-auto flex w-full max-w-[900px] flex-col gap-4 select-none"
              onContextMenu={(e) => e.preventDefault()}
            />
          </div>
        </div>
      </div>
    </main>
  );
}
