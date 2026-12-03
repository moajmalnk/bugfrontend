import { UserAvatar } from "@/components/users/UserAvatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  userService,
  type UserAccountStatusHistoryEntry,
} from "@/services/userService";
import { useQuery } from "@tanstack/react-query";
import { format, formatDistanceToNow, parseISO, isValid } from "date-fns";
import { History, UserCheck, UserX } from "lucide-react";

function formatWhen(value?: string | null): { absolute: string; relative: string } {
  if (!value) return { absolute: "—", relative: "" };
  const raw = String(value).trim().replace(" ", "T");
  const d = parseISO(raw);
  if (!isValid(d)) {
    return { absolute: String(value), relative: "" };
  }
  return {
    absolute: format(d, "dd MMM yyyy · HH:mm"),
    relative: formatDistanceToNow(d, { addSuffix: true }),
  };
}

function HistoryRow({ entry }: { entry: UserAccountStatusHistoryEntry }) {
  const isActivate = entry.action === "activate";
  const when = formatWhen(entry.created_at);
  const actorName = entry.changed_by_username || "System";

  return (
    <div className="rounded-xl border border-border/60 bg-muted/15 p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="inline-flex items-center gap-2 min-w-0">
          <span
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-xl shrink-0",
              isActivate
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
            )}
          >
            {isActivate ? (
              <UserCheck className="h-4 w-4" aria-hidden />
            ) : (
              <UserX className="h-4 w-4" aria-hidden />
            )}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">
              {isActivate ? "Activated" : "Deactivated"}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {entry.previous_active === null
                ? isActivate
                  ? "Set active"
                  : "Set inactive"
                : `${entry.previous_active === 1 ? "Active" : "Inactive"} → ${
                    entry.next_active === 1 ? "Active" : "Inactive"
                  }`}
            </p>
          </div>
        </div>
        <div className="text-right shrink-0">
          <p className="text-[11px] sm:text-xs text-muted-foreground whitespace-nowrap">
            {when.absolute}
          </p>
          {when.relative ? (
            <p className="text-[10px] text-muted-foreground/80">{when.relative}</p>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2 min-w-0">
        <UserAvatar
          name={actorName}
          avatar={entry.changed_by_avatar}
          size="sm"
          alt={`${actorName} profile photo`}
        />
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground truncate">
            {actorName}
          </p>
          {entry.changed_by_role ? (
            <p className="text-[11px] text-muted-foreground capitalize">
              {entry.changed_by_role}
            </p>
          ) : null}
        </div>
      </div>

      {entry.note ? (
        <p className="mt-2 text-xs text-muted-foreground">{entry.note}</p>
      ) : null}
    </div>
  );
}

function HistorySkeleton() {
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl border border-border/60 bg-muted/15 p-3 sm:p-4 space-y-3"
        >
          <div className="flex justify-between gap-2">
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-8 rounded-xl" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-24 rounded-md" />
                <Skeleton className="h-3 w-32 rounded-md" />
              </div>
            </div>
            <Skeleton className="h-3 w-28 rounded-md" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-7 w-7 rounded-full" />
            <Skeleton className="h-4 w-28 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AccountStatusHistoryDialog({
  open,
  onOpenChange,
  userId,
  userLabel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  userLabel?: string;
}) {
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["user-account-status-history", userId],
    queryFn: () => userService.getAccountStatusHistory(userId),
    enabled: open && Boolean(userId),
  });

  const history = data?.history ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[600px] w-[calc(100%-1.5rem)] rounded-2xl max-h-[90vh] overflow-y-auto p-0 gap-0">
        <DialogHeader className="px-5 pt-5 pb-3 border-b border-border/60">
          <DialogTitle className="flex items-center gap-2 text-lg">
            <History className="h-5 w-5 text-blue-500" aria-hidden />
            Account status history
          </DialogTitle>
          <DialogDescription>
            Activate and deactivate events for{" "}
            <span className="font-medium text-foreground">
              {userLabel || "this employee"}
            </span>
            . Newest first.
          </DialogDescription>
        </DialogHeader>

        <div className="px-5 py-4">
          {isLoading ? (
            <HistorySkeleton />
          ) : isError ? (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-6 text-center space-y-3">
              <p className="text-sm text-destructive">
                {error instanceof Error
                  ? error.message
                  : "Could not load account history"}
              </p>
              <button
                type="button"
                onClick={() => void refetch()}
                disabled={isFetching}
                className="h-10 rounded-xl border border-border/60 px-4 text-sm font-medium hover:bg-muted/40"
              >
                {isFetching ? "Retrying…" : "Retry"}
              </button>
            </div>
          ) : history.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border/70 px-4 py-8 text-center">
              <p className="text-sm text-muted-foreground">
                No activate or deactivate events yet. Confirming an account status
                change will appear here with who made it and when.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3 max-h-[28rem] overflow-y-auto pr-1 [scrollbar-width:thin]">
              {history.map((entry) => (
                <HistoryRow key={entry.id} entry={entry} />
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
