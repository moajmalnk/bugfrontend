import { WhatsAppShareButton } from "@/components/bugs/WhatsAppShareButton";
import { ConvertBugDialog } from "@/components/bugs/ConvertBugDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MalayalamDateToggle, MalayalamTextToggle } from "@/components/ui/DateDisplay";
import { CopyTextButton } from "@/components/ui/CopyTextButton";
import { CopyBugForCursorButton } from "@/components/bugs/details/CopyBugForCursorButton";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/use-toast";
import { useAuth } from "@/context/AuthContext";
import { withPreferredListTab } from "@/lib/listTabDefaults";
import { generateShareableUrl, getEffectiveRole } from "@/lib/utils";
import { buildFullBugJourney, formatBugJourneyMessage } from "@/lib/bugJourney";
import { bugService } from "@/services/bugService";
import { syncBugListAfterDelete } from "@/lib/bugListQueryCache";
import { Bug } from "@/types";
import { useUndoDelete } from "@/hooks/useUndoDelete";
import { UndoDeleteNotificationPortal } from "@/components/ui/UndoDeleteNotification";
import { prefetchFixBugPage } from "@/utils/prefetchFixBug";
import { AskDoubtDialog } from "@/components/bugs/details/AskDoubtDialog";
import { ArrowRightLeft, CheckSquare, ChevronLeft, CircleHelp, Edit2, MessageCircle, Share2, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";

const UNDO_DELETE_DURATION = 10;

const getStatusColor = (status: string) => {
  switch (status) {
    case "fixed":
      return "bg-green-100 text-green-800 hover:bg-green-100";
    case "in_progress":
      return "bg-blue-100 text-blue-800 hover:bg-blue-100";
    case "pending":
      return "bg-yellow-100 text-yellow-800 hover:bg-yellow-100";
    case "declined":
      return "bg-red-100 text-red-800 hover:bg-red-100";
    case "duplicate":
      return "bg-violet-100 text-violet-800 hover:bg-violet-100";
    default:
      return "bg-gray-100 text-gray-800 hover:bg-gray-100";
  }
};

interface BugHeaderProps {
  bug: Bug;
  formattedCreatedDate: string;
  canEditBug: boolean;
  currentUser: any;
  readOnlyCommonBug?: boolean;
}

export const BugHeader = ({
  bug,
  formattedCreatedDate,
  canEditBug,
  currentUser,
  readOnlyCommonBug = false,
}: BugHeaderProps) => {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { currentUser: authUser } = useAuth();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const [askDoubtOpen, setAskDoubtOpen] = useState(false);
  const canAskDoubt =
    !readOnlyCommonBug &&
    !bug.common_bug_read_only &&
    !!currentUser?.id &&
    String(currentUser.id) !== String(bug.reported_by);
  const canConvert =
    !readOnlyCommonBug &&
    !bug.common_bug_read_only &&
    (currentUser?.role === "admin" ||
      currentUser?.role === "developer" ||
      currentUser?.role === "tester") &&
    bug.status !== "declined";
  const canEditActions = canEditBug && !readOnlyCommonBug && !bug.common_bug_read_only;

  const { data: lifecycle } = useQuery({
    queryKey: ["bugLifecycle", bug.id],
    queryFn: () => bugService.getBugLifecycle(bug.id),
    enabled: !!bug.id,
    staleTime: 30_000,
  });
  const statusJourneyText = useMemo(
    () =>
      formatBugJourneyMessage(
        buildFullBugJourney(
          lifecycle?.status_timeline,
          lifecycle?.conversion_history,
          bug
        )
      ),
    [lifecycle?.status_timeline, lifecycle?.conversion_history, bug]
  );

  const searchParams = new URLSearchParams(location.search);
  const fromParam = searchParams.get("from");
  const fromState =
    location.state &&
    typeof location.state === "object" &&
    "from" in location.state
      ? (location.state as { from: unknown }).from
      : undefined;
  const pathFromState =
    typeof fromState === "string" &&
    fromState.startsWith("/") &&
    !fromState.startsWith("//")
      ? fromState
      : null;

  const referrerIsProject =
    typeof document !== "undefined" && document.referrer.includes("/projects/");
  // Query param is the entry point (Bugs / Project / Retests). Marking fixed
  // must not rewrite it — only true Retests entry uses from=retests.
  const isFromRetests =
    fromParam === "retests" ||
    (!fromParam &&
      (fromState === "retests" || Boolean(pathFromState?.includes("/retests"))));
  const isFromFixes =
    fromParam === "fixes" ||
    (!fromParam &&
      (fromState === "fixes" || Boolean(pathFromState?.includes("/fixes"))));
  const isFromProject =
    !isFromRetests &&
    !isFromFixes &&
    (fromParam === "project" ||
      fromState === "project" ||
      Boolean(pathFromState?.includes("/projects/")) ||
      referrerIsProject);
  const isFromCommonBugs =
    Boolean(pathFromState?.includes("/common-bugs")) ||
    fromState === "common-bugs" ||
    fromParam === "common-bugs" ||
    readOnlyCommonBug ||
    Boolean(bug.common_bug_read_only);

  const role = getEffectiveRole(authUser || {});
  // Why: Prefer the exact list the user left (including My/All tab). When only
  // from=retests|fixes is known, land testers/developers on their own tab.
  const backLink = isFromRetests
    ? pathFromState && pathFromState.includes("/retests")
      ? withPreferredListTab(pathFromState, "retests", role)
      : withPreferredListTab(`/${role}/retests`, "retests", role)
    : isFromFixes
      ? pathFromState && pathFromState.includes("/fixes")
        ? withPreferredListTab(pathFromState, "fixes", role)
        : withPreferredListTab(`/${role}/fixes`, "fixes", role)
      : pathFromState && !fromParam
        ? pathFromState.includes("/bugs")
          ? withPreferredListTab(pathFromState, "bugs", role)
          : pathFromState
        : isFromProject
          ? `/${role}/projects/${bug.project_id}?tab=${
              role === "tester" || role === "developer" ? "my-bugs" : "bugs"
            }`
          : isFromCommonBugs
            ? `/${role}/common-bugs`
            : withPreferredListTab(`/${role}/bugs`, "bugs", role);

  const backText = isFromRetests
    ? "Back to Retests"
    : isFromFixes
      ? "Back to Fixes"
      : isFromProject
        ? "Back to Project Bugs"
        : isFromCommonBugs
          ? "Back to Common Bugs"
          : "Back to Bugs";

  const handleBackNavigation = () => {
    const target = backLink;

    try {
      navigate(target, { replace: false });
    } catch {
      window.location.replace(target);
      return;
    }

    // If SPA navigation hangs (known on lazy-loaded routes), force a hard redirect.
    window.setTimeout(() => {
      const stillOnThisBug = window.location.pathname.includes(`/bugs/${bug.id}`);
      if (stillOnThisBug) {
        window.location.replace(target);
      }
    }, 200);
  };

  // Permission check: admin can delete any bug, or user can delete their own bug
  const canDelete =
    !readOnlyCommonBug &&
    !bug.common_bug_read_only &&
    (currentUser?.role === "admin" ||
      String(currentUser?.id) === String(bug.reported_by));

  // Generate a role-neutral URL that works for all users
  const generateRoleNeutralUrl = () => {
    return generateShareableUrl("bugs", bug.id);
  };

  const handleShare = async () => {
    const roleNeutralUrl = generateRoleNeutralUrl();
    const shareText = [
      `Check out this bug: ${bug.title}`,
      statusJourneyText,
      roleNeutralUrl,
    ]
      .filter(Boolean)
      .join("\n\n");

    // Try Web Share API first
    if (navigator.share) {
      await navigator.share({
        title: bug.title,
        text: shareText,
        url: roleNeutralUrl,
      });
    } else {
      // Fallback to WhatsApp Web
      const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
        shareText
      )}`;
      window.open(whatsappUrl, "_blank");
    }
  };

  // Undo delete functionality
  const { isCountingDown, timeLeft, startCountdown, cancelCountdown, confirmDelete } = useUndoDelete({
    duration: UNDO_DELETE_DURATION,
    onConfirm: async () => {
      setIsDeleting(true);
      try {
        await bugService.deleteBug(bug.id);
        await syncBugListAfterDelete(queryClient, bug.id, {
          status: bug.status,
          reported_by: bug.reported_by,
        });

        toast({
          title: "Bug Deleted",
          description: `"${bug.title}" has been permanently deleted.`,
        });

        handleBackNavigation();
      } catch (error) {
        toast({
          title: "Delete Failed",
          description: "Failed to delete the bug. Please try again.",
          variant: "destructive",
        });
      } finally {
        setIsDeleting(false);
        setShowDeleteModal(false);
      }
    },
    onUndo: () => {
      setShowDeleteModal(false);
      toast({
        title: "Delete Cancelled",
        description: "Bug deletion has been cancelled.",
      });
    },
  });

  const handleDeleteClick = () => {
    if (canDelete) {
      setShowDeleteModal(true);
    } else {
      toast({
        title: "Permission Denied",
        description: "You don't have permission to delete this bug.",
        variant: "destructive",
      });
    }
  };

  const handleDeleteConfirm = () => {
    setShowDeleteModal(false);
    startCountdown();
  };

  const handleDeleteCancel = () => {
    setShowDeleteModal(false);
  };

  const handleUndoClick = () => {
    cancelCountdown();
  };

  const handleSpotDeleteClick = () => {
    confirmDelete();
  };

  // Professional Delete Modal Component
  const DeleteModal = () => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-gray-900 rounded-lg shadow-2xl border border-gray-200 dark:border-gray-800 max-w-md w-full mx-4">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-800">
          <div className="flex items-center gap-3">
            <div className="flex-shrink-0 w-10 h-10 bg-red-100 dark:bg-red-900/20 rounded-full flex items-center justify-center">
              <Trash2 className="w-5 h-5 text-red-600 dark:text-red-400" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                Delete Bug
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                This action cannot be undone
              </p>
            </div>
          </div>
        </div>

        {/* Modal Body */}
        <div className="px-6 py-4">
          <div className="space-y-3">
            <p className="text-gray-700 dark:text-gray-300">
              Are you sure you want to permanently delete this bug?
            </p>

            <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-3 border">
              <div className="flex items-start gap-2">
                <div className="flex-shrink-0 mt-0.5">
                  <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-gray-900 dark:text-gray-100 text-sm break-words">
                    {bug.title}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    Bug ID: {bug.id.substring(0, 8)}... • Created{" "}
                    {formattedCreatedDate}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800 rounded-lg p-3">
              <div className="flex items-start gap-2">
                <Trash2 className="w-4 h-4 text-red-600 dark:text-red-400 mt-0.5 flex-shrink-0" />
                <div className="text-sm">
                  <p className="font-medium text-red-800 dark:text-red-200 mb-1">
                    Warning: Permanent Deletion
                  </p>
                  <p className="text-red-700 dark:text-red-300 text-xs">
                    This will permanently delete the bug and all associated
                    data. This action cannot be undone.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/50 rounded-b-lg">
          <div className="flex gap-3 justify-end">
            <Button
              variant="outline"
              onClick={handleDeleteCancel}
              disabled={isDeleting}
              className="min-w-[80px]"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteConfirm}
              disabled={isDeleting}
              className="min-w-[80px] bg-red-600 hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-800"
            >
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                <span>Delete Bug</span>
              </div>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div className="space-y-3 sm:space-y-4">
        <button
          type="button"
          onClick={handleBackNavigation}
          className="inline-flex items-center text-xs sm:text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ChevronLeft className="mr-1 h-3.5 w-3.5 sm:h-4 sm:w-4" />
          {backText}
        </button>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1 min-w-0 flex-1">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight break-words">
              <MalayalamTextToggle
                text={bug.title}
                className="text-xl sm:text-2xl font-bold tracking-tight break-words"
              />
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Project Name: {bug.project_name}
            </p>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Bug ID: {bug.id} • Reported on{" "}
              <MalayalamDateToggle
                date={bug.created_at}
                englishText={formattedCreatedDate}
              />
            </p>
          </div>

          {/* Unified action toolbar — equal-size controls, clean wrap on all viewports */}
          <div
            role="toolbar"
            aria-label="Bug actions"
            className="flex flex-wrap items-center gap-2 w-full lg:w-auto lg:max-w-md lg:justify-end"
          >
            {canAskDoubt && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                title="Ask a doubt"
                aria-label="Ask a doubt"
                className="h-9 w-9 p-0 shrink-0 rounded-xl"
                onClick={() => setAskDoubtOpen(true)}
              >
                <CircleHelp className="h-4 w-4" />
              </Button>
            )}

            <CopyTextButton
              text={bug.title}
              label="title"
              size="md"
              className="h-9 w-9 shrink-0"
            />
            <CopyBugForCursorButton bug={bug} currentUser={currentUser} />

            {canEditActions && (
              <Button
                variant="outline"
                size="sm"
                title="Edit bug"
                aria-label="Edit bug"
                className="h-9 w-9 p-0 shrink-0"
                onClick={() => {
                  const editUrl = `/${role}/bugs/${bug.id}/edit`;
                  const redirectUrl = isFromProject
                    ? `${editUrl}?from=project`
                    : isFromFixes
                      ? `${editUrl}?from=fixes`
                      : editUrl;
                  navigate(redirectUrl);
                }}
              >
                <Edit2 className="h-4 w-4" />
              </Button>
            )}

            {canConvert && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 w-9 p-0 shrink-0 border-sky-200 text-sky-700 hover:bg-sky-50 hover:border-sky-300 dark:border-sky-800 dark:text-sky-300 dark:hover:bg-sky-900/20"
                onClick={() => setConvertOpen(true)}
                title="Convert to another project"
                aria-label="Convert to another project"
              >
                <ArrowRightLeft className="h-4 w-4" />
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={handleShare}
              title="Share"
              aria-label="Share"
              className="h-9 w-9 p-0 shrink-0"
            >
              <Share2 className="h-4 w-4" />
            </Button>

            <WhatsAppShareButton
              data={{
                bugTitle: bug.title,
                bugId: bug.id,
                status: bug.status,
                priority: bug.priority,
                description: bug.description,
                reportedBy: bug.reporter_name || bug.reported_by,
                projectName: bug.project_name || bug.project_id,
                bugLevel: bug.bug_level,
                alreadyRaised: bug.already_raised,
                statusJourneyText,
              }}
              type={bug.status === "fixed" ? "status_update" : "new_bug"}
              variant="outline"
              size="sm"
              showLabel={false}
            />

            {!readOnlyCommonBug &&
              !bug.common_bug_read_only &&
              (currentUser?.role === "admin" || currentUser?.role === "developer") &&
              bug.status !== "fixed" && (
                <Button
                  variant="default"
                  size="sm"
                  title="Mark as fixed"
                  aria-label="Mark as fixed"
                  className="h-9 w-9 p-0 shrink-0"
                  onMouseEnter={prefetchFixBugPage}
                  onFocus={prefetchFixBugPage}
                  onPointerDown={prefetchFixBugPage}
                  onClick={() => {
                    prefetchFixBugPage();
                    const fixUrl = `/${role}/bugs/${bug.id}/fix`;
                    const redirectUrl = isFromProject
                      ? `${fixUrl}?from=project`
                      : isFromFixes
                        ? `${fixUrl}?from=fixes`
                        : fixUrl;

                    try {
                      navigate(redirectUrl, { replace: false });
                    } catch {
                      window.location.replace(redirectUrl);
                    }
                  }}
                >
                  <CheckSquare className="h-4 w-4" />
                </Button>
              )}

            {canDelete && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleDeleteClick}
                disabled={isDeleting}
                title="Delete bug"
                aria-label="Delete bug"
                className="h-9 w-9 p-0 shrink-0 border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-900/20"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Badge variant="secondary" className="text-xs">
            ID: {bug.id.substring(0, 8)}
          </Badge>
          <Badge variant="outline" className={getStatusColor(bug.status)}>
            {bug.status.replace(/_/g, " ").toUpperCase()}
          </Badge>
          {bug.source === "whatsapp" && (
            <Badge
              variant="outline"
              className="text-xs gap-1 bg-green-50 text-green-700 border-green-300 dark:bg-green-950/30 dark:text-green-400 dark:border-green-800"
            >
              <MessageCircle className="h-3 w-3" />
              Channel: WhatsApp
            </Badge>
          )}
        </div>
      </div>

      {/* Portal-rendered Delete Modal */}
      {showDeleteModal && createPortal(<DeleteModal />, document.body)}
      
      {/* Portal-rendered Undo Notification */}
      <UndoDeleteNotificationPortal
        open={isCountingDown}
        title="Bug Deleted"
        itemName={bug.title}
        timeLeft={timeLeft}
        duration={UNDO_DELETE_DURATION}
        onUndo={handleUndoClick}
        onConfirmNow={handleSpotDeleteClick}
        isConfirming={isDeleting}
      />

      {canConvert && (
        <ConvertBugDialog
          bug={bug}
          open={convertOpen}
          onOpenChange={setConvertOpen}
          onConverted={(updated) => {
            queryClient.setQueryData(["bug", bug.id], updated);
            if (
              isFromProject &&
              String(updated.project_id) !== String(bug.project_id)
            ) {
              navigate(`/${role}/projects/${updated.project_id}?tab=bugs`, {
                replace: true,
              });
            }
          }}
          onConvertedToUpdate={(updateId) => {
            navigate(`/${role}/updates/${updateId}`, { replace: true });
          }}
        />
      )}

      {canAskDoubt && (
        <AskDoubtDialog
          open={askDoubtOpen}
          onOpenChange={setAskDoubtOpen}
          bugId={bug.id}
          onCreated={() => {
            queryClient.invalidateQueries({ queryKey: ["bug-doubts", bug.id] });
          }}
        />
      )}
    </>
  );
};

// BugHeader Skeleton Component
export function BugHeaderSkeleton() {
  return (
    <>
      <div className="space-y-3 sm:space-y-4">
        {/* Back Button Skeleton */}
        <div className="flex items-center gap-1">
          <Skeleton className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          <Skeleton className="h-4 w-32 sm:w-40" />
        </div>

        {/* Header Section with Title and Actions */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4">
          <div className="space-y-1 flex-1 min-w-0">
            {/* Main Title */}
            <Skeleton className="h-6 sm:h-8 w-full max-w-[300px] sm:max-w-[500px]" />
            {/* Bug ID and Date */}
            <Skeleton className="h-4 w-48 sm:w-64" />
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2 w-full sm:w-auto">
            <Skeleton className="h-8 sm:h-9 w-20 sm:w-24 flex-1 sm:flex-none" />
            <Skeleton className="h-8 sm:h-9 w-16 sm:w-20 flex-1 sm:flex-none" />
          </div>
        </div>

        {/* Badges and Fix Button Section */}
        <div className="flex flex-wrap gap-2">
          {/* ID Badge */}
          <Skeleton className="h-6 w-20 rounded-full" />
          {/* Status Badge */}
          <Skeleton className="h-6 w-24 rounded-full" />
          {/* Fix Button (hidden on small screens) */}
          <div className="ml-auto hidden sm:flex">
            <Skeleton className="h-8 w-24" />
          </div>
        </div>
      </div>
    </>
  );
}

// Enhanced BugHeader Skeleton with more realistic proportions
export function BugHeaderSkeletonDetailed() {
  return (
    <>
      <div className="space-y-3 sm:space-y-4 animate-pulse">
        {/* Back Navigation Skeleton */}
        <div className="flex items-center gap-1">
          <Skeleton className="h-3.5 w-3.5 sm:h-4 sm:w-4 rounded-sm" />
          <Skeleton className="h-4 w-36 sm:w-44" />
        </div>

        {/* Main Header Content */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4">
          {/* Title and Meta Information */}
          <div className="space-y-2 flex-1 min-w-0">
            {/* Bug Title - Multiple lines for longer titles */}
            <div className="space-y-1">
              <Skeleton className="h-6 sm:h-8 w-full max-w-[280px] sm:max-w-[450px]" />
              <Skeleton className="h-5 sm:h-6 w-3/4 max-w-[200px] sm:max-w-[300px]" />
            </div>

            {/* Bug Meta Info */}
            <Skeleton className="h-3 sm:h-4 w-52 sm:w-72" />
          </div>

          {/* Action Buttons Group */}
          <div className="flex gap-2 w-full sm:w-auto">
            <Skeleton className="h-8 sm:h-9 w-20 sm:w-24 flex-1 sm:flex-none" />
            <Skeleton className="h-8 sm:h-9 w-16 sm:w-20 flex-1 sm:flex-none" />
          </div>
        </div>

        {/* Status and Action Badges */}
        <div className="flex flex-wrap items-center gap-2">
          {/* ID Badge */}
          <Skeleton className="h-6 w-24 rounded-full" />
          {/* Status Badge */}
          <Skeleton className="h-6 w-28 rounded-full" />

          {/* Fix Button - Desktop Only */}
          <div className="ml-auto hidden sm:flex">
            <Skeleton className="h-8 w-28" />
          </div>

          {/* Mobile Fix Button */}
          <div className="w-full sm:hidden mt-2">
            <Skeleton className="h-8 w-full max-w-[200px]" />
          </div>
        </div>
      </div>
    </>
  );
}

// Loading state skeleton for the entire bug details page header
export function BugDetailsHeaderSkeleton() {
  return (
    <div className="min-w-0 w-full space-y-6">
      {/* Main Header Skeleton */}
      <BugHeaderSkeletonDetailed />

      {/* Additional spacing for page layout */}
      <div className="border-t border-border pt-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main content area placeholder */}
          <div className="lg:col-span-2">
            <Skeleton className="h-40 w-full rounded-lg" />
          </div>

          {/* Sidebar placeholder */}
          <div className="space-y-4">
            <Skeleton className="h-32 w-full rounded-lg" />
            <Skeleton className="h-24 w-full rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  );
}
