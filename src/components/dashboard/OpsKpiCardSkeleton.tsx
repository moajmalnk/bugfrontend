import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Why: Layout-matching shimmer for Ops / project KPI cards (title, icon, value, hint)
 * so loading never shows a blank screen or a mismatched spinner grid (CODO Rule 19).
 */
export function OpsKpiCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-gray-200/60 dark:border-gray-700/60",
        "bg-gradient-to-br from-gray-50/80 to-white/90 dark:from-gray-900/80 dark:to-gray-950/80",
        "p-4 sm:p-5 shadow-sm min-w-0",
        className
      )}
      aria-hidden
    >
      <div className="flex items-start justify-between gap-2 mb-3">
        <Skeleton className="h-3 w-20 sm:w-24 rounded-md" />
        <Skeleton className="h-8 w-8 rounded-xl shrink-0" />
      </div>
      <Skeleton className="h-8 sm:h-9 w-14 sm:w-16 rounded-md" />
      <Skeleton className="h-3 w-28 sm:w-32 rounded-md mt-2.5" />
    </div>
  );
}

type OpsKpiSectionSkeletonProps = {
  titleWidth?: string;
  metaWidth?: string;
  count: number;
  gridClassName?: string;
};

export function OpsKpiSectionSkeleton({
  titleWidth = "w-36",
  metaWidth = "w-28",
  count,
  gridClassName = "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5",
}: OpsKpiSectionSkeletonProps) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3 px-0.5">
        <Skeleton className={cn("h-3.5 rounded-md", titleWidth)} />
        <Skeleton className={cn("h-3 rounded-md hidden sm:block", metaWidth)} />
      </div>
      <div className={cn("grid gap-3 sm:gap-4", gridClassName)}>
        {Array.from({ length: count }).map((_, i) => (
          <OpsKpiCardSkeleton key={i} />
        ))}
      </div>
    </section>
  );
}

/** Full Ops Dashboard KPI block skeleton (projects + bugs + team/hours). */
export function OpsDashboardKpiSkeleton() {
  return (
    <div
      className="space-y-5 sm:space-y-6"
      aria-busy="true"
      aria-label="Loading dashboard metrics"
    >
      <OpsKpiSectionSkeleton
        titleWidth="w-40"
        metaWidth="w-32"
        count={5}
        gridClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
      />
      <OpsKpiSectionSkeleton
        titleWidth="w-28"
        metaWidth="w-36"
        count={5}
        gridClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
      />
      <OpsKpiSectionSkeleton
        titleWidth="w-28"
        metaWidth="w-24"
        count={6}
        gridClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
      />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Skeleton className="h-64 sm:h-72 rounded-2xl" />
        <Skeleton className="h-64 sm:h-72 rounded-2xl" />
      </div>
    </div>
  );
}

/** Project Details overview KPI strip skeleton. */
export function ProjectOverviewKpiSkeleton() {
  return (
    <div className="space-y-5 sm:space-y-6" aria-busy="true" aria-label="Loading project overview">
      <div className="relative overflow-hidden rounded-2xl border border-gray-200/60 dark:border-gray-800/60 bg-white/80 dark:bg-gray-900/80 p-4 sm:p-6 space-y-5">
        <div className="flex items-start gap-3">
          <Skeleton className="h-12 w-12 rounded-xl shrink-0" />
          <div className="space-y-2 flex-1 min-w-0">
            <Skeleton className="h-7 w-48 sm:w-64 rounded-md" />
            <Skeleton className="h-3.5 w-56 sm:w-80 rounded-md" />
          </div>
        </div>
        <OpsKpiSectionSkeleton
          titleWidth="w-32"
          metaWidth="w-24"
          count={7}
          gridClassName="[grid-template-columns:repeat(auto-fill,minmax(10.5rem,1fr))] sm:[grid-template-columns:repeat(auto-fill,minmax(11.5rem,1fr))]"
        />
      </div>
      <OpsKpiSectionSkeleton
        titleWidth="w-36"
        count={6}
        gridClassName="[grid-template-columns:repeat(auto-fill,minmax(10.5rem,1fr))] sm:[grid-template-columns:repeat(auto-fill,minmax(11.5rem,1fr))]"
      />
    </div>
  );
}
