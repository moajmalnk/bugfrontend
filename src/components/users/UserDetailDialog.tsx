import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { UserAvatar } from "@/components/users/UserAvatar";
import { useAuth } from "@/context/AuthContext";
import { toast } from "@/hooks/use-toast";
import { ENV } from "@/lib/env";
import { userService } from "@/services/userService";
import { User } from "@/types";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { format, formatDistanceToNow } from "date-fns";
import {
  AtSign,
  Briefcase,
  Bug,
  Calendar,
  Clock,
  Code2,
  ExternalLink,
  History,
  Key,
  Loader2,
  Lock,
  Mail,
  Pencil,
  Phone,
  Shield,
  Trash2,
  X,
  UserX,
  UserCheck,
} from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { DeleteUserDialog } from "./DeleteUserDialog";
import { UserActionCard } from "./UserActionCard";
import { EditUserDialog } from "./EditUserDialog";
import { UserWorkStats } from "./UserWorkStats";
import { ActiveHours } from "./ActiveHours";
import { usePermissions } from "@/hooks/usePermissions";
import { isSuperAdminUser, RoleLabelBadge, TesterTypeBadge } from "@/lib/roleBadge";

export interface DeleteUserDialogProps {
  user: User;
  onUserDelete: (userId: string) => Promise<void>;
  trigger?: React.ReactElement;
}

interface UserStats {
  total_projects: number;
  total_bugs: number;
  recent_activity: Array<{
    type: "bug" | "project";
    title: string;
    created_at: string;
  }>;
}

interface UserDetailDialogProps {
  user: User;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loggedInUserRole: string;
}

async function handlePasswordChange(
  userId: string,
  currentPassword: string,
  newPassword: string
) {
  try {
    const token = localStorage.getItem("token");
    if (!token) {
      throw new Error("Authentication token not found.");
    }

    await axios.post(
      `${ENV.API_URL}/users/change-password.php`,
      {
        userId,
        currentPassword,
        newPassword,
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );
  } catch (error: any) {
    // console.error("Password change error:", error);
    throw error;
  }
}

export function UserDetailDialog({
  user,
  open,
  onOpenChange,
  onUserUpdate,
  onUserDelete,
  onPasswordChange,
  loggedInUserRole,
}: UserDetailDialogProps & {
  onUserUpdate: (user: User) => void;
  onUserDelete: (userId: string, force?: boolean) => Promise<void>;
  onPasswordChange: (userId: string, newPassword: string) => Promise<void>;
}) {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const { hasPermission } = usePermissions(null);
  const [stats, setStats] = useState<UserStats>({
    total_projects: 0,
    total_bugs: 0,
    recent_activity: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isGeneratingLink, setIsGeneratingLink] = useState(false);
  const [isAccountToggleLoading, setIsAccountToggleLoading] = useState(false);

  const employeeDisplayName =
    (user.name || "").trim() ||
    (user.username || "").trim() ||
    "This employee";

  const isAccountDeactivated = user.account_active === 0;
  const canAdminManageAccount =
    loggedInUserRole === "admin" && currentUser?.id !== user.id;
  const canViewAccountHistory =
    loggedInUserRole === "admin" || hasPermission("USERS_EDIT");
  const actorIsSuperAdmin = isSuperAdminUser(currentUser);
  const targetIsSuperAdmin = isSuperAdminUser(user);
  // Why: Impersonation is Super Admin only — regular Admins never see the option.
  const canOpenUserDashboard =
    actorIsSuperAdmin &&
    Boolean(currentUser?.id) &&
    currentUser!.id !== user.id &&
    !targetIsSuperAdmin;

  useQuery({
    queryKey: ["userStats", user.id],
    queryFn: async () => {
      if (!open) return null;

      setIsLoading(true);
      try {
        const response = await fetch(
          `${ENV.API_URL}/users/stats.php?id=${user.id}`,
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("token")}`,
            },
          }
        );

        if (!response.ok) {
          setStats({
            total_projects: 0,
            total_bugs: 0,
            recent_activity: [],
          });
          return null;
        }

        const data = await response.json();
        if (data.success) {
          setStats(data.data);
          return data.data;
        } else {
          setStats({
            total_projects: 0,
            total_bugs: 0,
            recent_activity: [],
          });
          return null;
        }
      } catch (error) {
        setStats({
          total_projects: 0,
          total_bugs: 0,
          recent_activity: [],
        });
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    enabled: !!user.id,
  });

  // Calculate user status based on last_active_at
  const getUserStatus = (): 'active' | 'idle' | 'offline' => {
    if (!user.last_active_at) return 'offline';
    
    const lastActive = new Date(user.last_active_at);
    const now = new Date();
    const diffSeconds = Math.floor((now.getTime() - lastActive.getTime()) / 1000);
    
    if (diffSeconds < 120) return 'active';
    if (diffSeconds < 900) return 'idle'; // 15 minutes
    return 'offline';
  };

  const userStatus = user.status || getUserStatus();

  const getStatusConfig = (status: 'active' | 'idle' | 'offline') => {
    switch (status) {
      case 'active':
        return {
          label: 'Active',
          color: 'bg-green-500',
          ring: 'ring-green-500/50',
          textColor: 'text-green-500',
          pulse: true,
        };
      case 'idle':
        return {
          label: 'Idle',
          color: 'bg-yellow-500',
          ring: 'ring-yellow-500/50',
          textColor: 'text-yellow-500',
          pulse: false,
        };
      case 'offline':
        return {
          label: 'Offline',
          color: 'bg-gray-500',
          ring: 'ring-gray-500/50',
          textColor: 'text-gray-500',
          pulse: false,
        };
    }
  };

  const statusConfig = getStatusConfig(userStatus);

  const handleGenerateDashboardLink = async () => {
    if (!canOpenUserDashboard) {
      toast({
        title: "Not allowed",
        description: targetIsSuperAdmin
          ? "Super Admin accounts cannot be impersonated."
          : "Only a Super Admin can impersonate users.",
        variant: "destructive",
      });
      return;
    }

    setIsGeneratingLink(true);
    try {
      const linkData = await userService.generateUserDashboardLink(user.id);

      // Open the dashboard link in a new tab
      window.open(linkData.url, "_blank", "noopener,noreferrer");

      toast({
        title: "Dashboard Link Generated",
        description: `Link will expire in 7 days.`,
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to generate dashboard link",
        variant: "destructive",
      });
    } finally {
      setIsGeneratingLink(false);
    }
  };

  const handleSetAccountActive = async (active: boolean) => {
    setIsAccountToggleLoading(true);
    try {
      const updated = await userService.updateUser(user.id, {
        account_active: active ? 1 : 0,
      });
      onUserUpdate(updated);
      toast({
        title: active ? "Account reactivated" : "Account deactivated",
        description: active
          ? "The user can sign in again. Their data was not removed."
          : "The user has been signed out and cannot sign in until reactivated. No data was deleted.",
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Failed to update account status";
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsAccountToggleLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="w-full max-w-[95vw] sm:max-w-2xl lg:max-w-4xl p-0 flex flex-col"
        style={{ maxHeight: "90vh" }}
      >
        <DialogHeader className="bg-muted/30 px-6 py-4 border-b flex-shrink-0 text-left">
          <DialogTitle className="text-xl font-bold">User Details</DialogTitle>
          <DialogDescription>
            Detailed information about{" "}
            <span className="font-semibold text-foreground">{user.name}</span>
          </DialogDescription>
        </DialogHeader>

        <DialogClose asChild>
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-3 right-4"
          >
            <X className="h-5 w-5" />
            <span className="sr-only">Close</span>
          </Button>
        </DialogClose>

        {/* User Header - Enhanced Professional Design (Mobile Optimized) */}
        <div className="relative bg-gradient-to-br from-muted/50 via-muted/30 to-background px-4 sm:px-6 pt-4 sm:pt-6 pb-4 sm:pb-6 flex-shrink-0 border-b">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-6">
            {/* Avatar with Status Indicator */}
            <div className="relative flex-shrink-0">
              <div className="relative">
                <UserAvatar
                  name={user.name || user.username || "User"}
                  avatar={user.avatar}
                  size="2xl"
                  previewable
                  className="hidden sm:inline-flex"
                  alt={`${user.name || user.username}'s profile photo`}
                />
                <UserAvatar
                  name={user.name || user.username || "User"}
                  avatar={user.avatar}
                  size="xl"
                  previewable
                  className="sm:hidden"
                  alt={`${user.name || user.username}'s profile photo`}
                />
                {/* Status Badge */}
                <div className={`absolute -bottom-0.5 -right-0.5 sm:-bottom-1 sm:-right-1 w-5 h-5 sm:w-7 sm:h-7 ${statusConfig.color} rounded-full border-2 sm:border-4 border-background shadow-lg flex items-center justify-center z-10 ${statusConfig.pulse ? 'animate-pulse' : ''}`}>
                  <div className={`w-2 h-2 sm:w-3 sm:h-3 ${statusConfig.color} rounded-full ${statusConfig.ring} ring-1 sm:ring-2 ${statusConfig.pulse ? 'animate-ping' : ''}`}></div>
                </div>
              </div>
            </div>

            {/* User Information */}
            <div className="flex-1 min-w-0 text-center sm:text-left space-y-2 sm:space-y-3 w-full">
              {/* Name and Role Row */}
              <div className="space-y-1.5 sm:space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                  <h3 className="text-xl sm:text-3xl font-bold bg-gradient-to-r from-foreground to-foreground/80 bg-clip-text text-transparent">
                    {user.name}
                  </h3>
                  {/* Status Badge - Hidden on mobile, visible on desktop */}
                  <div className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${statusConfig.color} text-white shadow-md ${statusConfig.pulse ? 'animate-pulse' : ''}`}>
                    <span className={`w-2 h-2 rounded-full ${statusConfig.pulse ? 'animate-pulse' : ''}`}></span>
                    {statusConfig.label}
                  </div>
                </div>
                
                {/* Role Badge */}
                <div className="flex flex-col sm:flex-row items-center sm:items-center justify-center sm:justify-start gap-1.5 sm:gap-2 flex-wrap">
                  <RoleLabelBadge user={user} />
                  <TesterTypeBadge role={user.role} testerType={user.tester_type} />
                  <Badge
                    variant={isAccountDeactivated ? "destructive" : "secondary"}
                    className="text-xs font-medium"
                  >
                    {isAccountDeactivated ? "Account deactivated" : "Account active"}
                  </Badge>
                  {user.last_active_at && (
                    <span className="text-[10px] sm:text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(user.last_active_at), { addSuffix: true })}
                    </span>
                  )}
                </div>
              </div>

              {/* Contact Information Grid - Two Rows (Fully Responsive) */}
              <div className="flex flex-col gap-2 sm:gap-3 pt-1.5 sm:pt-2">
                {/* First Row: Username and Phone */}
                <div className="grid grid-cols-2 gap-2 sm:gap-3">
                  <div className="flex items-center gap-1.5 sm:gap-3 px-2 sm:px-3 py-1.5 sm:py-2 bg-muted/40 rounded-lg border border-border/30 hover:bg-muted/60 transition-colors min-w-0">
                    <div className="p-1 sm:p-1.5 bg-primary/10 rounded-md flex-shrink-0">
                      <AtSign className="h-3 w-3 sm:h-4 sm:w-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0 overflow-hidden">
                      <p className="text-[9px] sm:text-xs text-muted-foreground mb-0.5 truncate">Username</p>
                      <p className="text-[10px] sm:text-sm font-medium text-foreground truncate">{user.username}</p>
                    </div>
                  </div>

                  {user.phone ? (
                    <div className="flex items-center gap-1.5 sm:gap-3 px-2 sm:px-3 py-1.5 sm:py-2 bg-muted/40 rounded-lg border border-border/30 hover:bg-muted/60 transition-colors min-w-0">
                      <div className="p-1 sm:p-1.5 bg-primary/10 rounded-md flex-shrink-0">
                        <Phone className="h-3 w-3 sm:h-4 sm:w-4 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0 overflow-hidden">
                        <p className="text-[9px] sm:text-xs text-muted-foreground mb-0.5 truncate">Phone</p>
                        <p className="text-[10px] sm:text-sm font-medium text-foreground truncate">{user.phone}</p>
                      </div>
                    </div>
                  ) : (
                    <div></div>
                  )}
                </div>

                {/* Second Row: Email and Join Date */}
                <div className="grid grid-cols-2 gap-2 sm:gap-3">
                  <div className="flex items-center gap-1.5 sm:gap-3 px-2 sm:px-3 py-1.5 sm:py-2 bg-muted/40 rounded-lg border border-border/30 hover:bg-muted/60 transition-colors min-w-0">
                    <div className="p-1 sm:p-1.5 bg-primary/10 rounded-md flex-shrink-0">
                      <Mail className="h-3 w-3 sm:h-4 sm:w-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0 overflow-hidden">
                      <p className="text-[9px] sm:text-xs text-muted-foreground mb-0.5 truncate">Email</p>
                      <p className="text-[10px] sm:text-sm font-medium text-foreground truncate">{user.email}</p>
                    </div>
                  </div>

                  {user.created_at ? (
                    <div className="flex items-center gap-1.5 sm:gap-3 px-2 sm:px-3 py-1.5 sm:py-2 bg-muted/40 rounded-lg border border-border/30 hover:bg-muted/60 transition-colors min-w-0">
                      <div className="p-1 sm:p-1.5 bg-primary/10 rounded-md flex-shrink-0">
                        <Calendar className="h-3 w-3 sm:h-4 sm:w-4 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0 overflow-hidden">
                        <p className="text-[9px] sm:text-xs text-muted-foreground mb-0.5 truncate">Account created</p>
                        <p className="text-[10px] sm:text-sm font-medium text-foreground truncate">{format(new Date(user.created_at), "PPP")}</p>
                      </div>
                    </div>
                  ) : (
                    <div></div>
                  )}
                </div>

                {(user.joining_date || user.created_at) && (
                  <div className="grid grid-cols-2 gap-2 sm:gap-3">
                    <div className="flex items-center gap-1.5 sm:gap-3 px-2 sm:px-3 py-1.5 sm:py-2 bg-muted/40 rounded-lg border border-border/30 hover:bg-muted/60 transition-colors min-w-0">
                      <div className="p-1 sm:p-1.5 bg-primary/10 rounded-md flex-shrink-0">
                        <Calendar className="h-3 w-3 sm:h-4 sm:w-4 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0 overflow-hidden">
                        <p className="text-[9px] sm:text-xs text-muted-foreground mb-0.5 truncate">Joining date</p>
                        <p className="text-[10px] sm:text-sm font-medium text-foreground truncate">
                          {format(
                            new Date(user.joining_date || String(user.created_at).slice(0, 10)),
                            "PPP"
                          )}
                        </p>
                      </div>
                    </div>
                    {user.employee_code ? (
                      <div className="flex items-center gap-1.5 sm:gap-3 px-2 sm:px-3 py-1.5 sm:py-2 bg-muted/40 rounded-lg border border-border/30 hover:bg-muted/60 transition-colors min-w-0">
                        <div className="p-1 sm:p-1.5 bg-primary/10 rounded-md flex-shrink-0">
                          <Briefcase className="h-3 w-3 sm:h-4 sm:w-4 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0 overflow-hidden">
                          <p className="text-[9px] sm:text-xs text-muted-foreground mb-0.5 truncate">Employee ID</p>
                          <p className="text-[10px] sm:text-sm font-medium font-mono text-foreground truncate">
                            {user.employee_code}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div />
                    )}
                  </div>
                )}
                {user.job_title || user.department ? (
                  <div className="grid grid-cols-2 gap-2 sm:gap-3">
                    {user.job_title ? (
                      <div className="flex items-center gap-1.5 sm:gap-3 px-2 sm:px-3 py-1.5 sm:py-2 bg-muted/40 rounded-lg border border-border/30 min-w-0">
                        <div className="p-1 sm:p-1.5 bg-primary/10 rounded-md flex-shrink-0">
                          <Briefcase className="h-3 w-3 sm:h-4 sm:w-4 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0 overflow-hidden">
                          <p className="text-[9px] sm:text-xs text-muted-foreground mb-0.5 truncate">Job title</p>
                          <p className="text-[10px] sm:text-sm font-medium text-foreground truncate">
                            {user.job_title}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div />
                    )}
                    {user.department ? (
                      <div className="flex items-center gap-1.5 sm:gap-3 px-2 sm:px-3 py-1.5 sm:py-2 bg-muted/40 rounded-lg border border-border/30 min-w-0">
                        <div className="p-1 sm:p-1.5 bg-primary/10 rounded-md flex-shrink-0">
                          <Briefcase className="h-3 w-3 sm:h-4 sm:w-4 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0 overflow-hidden">
                          <p className="text-[9px] sm:text-xs text-muted-foreground mb-0.5 truncate">Department</p>
                          <p className="text-[10px] sm:text-sm font-medium text-foreground truncate">
                            {user.department}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div />
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        {/* Scrollable content */}
        <div className="p-4 sm:p-6 space-y-4 sm:space-y-6 overflow-y-auto custom-scrollbar flex-1">
          {/* Action Buttons */}
          <div className="w-full">
            <div className="lg:hidden space-y-3 w-full">
              <EditUserDialog
                user={user}
                onUserUpdate={onUserUpdate}
                loggedInUserRole={loggedInUserRole}
                trigger={<UserActionCard icon={Pencil} label="Edit User" />}
              />

              <ChangePasswordDialog
                user={user}
                onPasswordChange={handlePasswordChange}
                trigger={<UserActionCard icon={Lock} label="Password" />}
              />

              {hasPermission("USERS_MANAGE_PERMISSIONS") && (
                <UserActionCard
                  icon={Key}
                  label="Permissions"
                  onClick={() => {
                    onOpenChange(false);
                    navigate(`/${loggedInUserRole}/users/${user.id}/permissions`);
                  }}
                />
              )}

              {canOpenUserDashboard && (
                <UserActionCard
                  icon={ExternalLink}
                  label="Dashboard"
                  onClick={handleGenerateDashboardLink}
                  disabled={isGeneratingLink}
                />
              )}

              {canAdminManageAccount && !isAccountDeactivated && user.role !== "admin" && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <UserActionCard
                      icon={UserX}
                      label="Deactivate"
                      tone="warning"
                      disabled={isAccountToggleLoading}
                    />
                  </AlertDialogTrigger>
                  <AlertDialogContent className="max-w-[400px] rounded-2xl">
                    <AlertDialogHeader>
                      <AlertDialogTitle>Deactivate this account?</AlertDialogTitle>
                      <AlertDialogDescription className="space-y-2">
                        <span className="block">
                          {employeeDisplayName} will be signed out immediately, will not be able to sign in,
                          and all their data on the platform will stay intact.
                        </span>
                        <span className="block text-muted-foreground">
                          To permanently remove a user and related data, use{" "}
                          <strong>Delete User</strong> instead.
                        </span>
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    {canViewAccountHistory ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10 w-full rounded-xl inline-flex items-center justify-center gap-2"
                        onClick={() => {
                          onOpenChange(false);
                          navigate(
                            `/${loggedInUserRole}/users/${user.id}?account=history`
                          );
                        }}
                      >
                        <History className="h-4 w-4 shrink-0" />
                        View status history
                      </Button>
                    ) : null}
                    <AlertDialogFooter>
                      <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        className="rounded-xl bg-amber-600 text-white hover:bg-amber-700"
                        onClick={() => void handleSetAccountActive(false)}
                      >
                        Deactivate account
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}

              {canAdminManageAccount && isAccountDeactivated && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <UserActionCard
                      icon={UserCheck}
                      label="Reactivate"
                      tone="success"
                      disabled={isAccountToggleLoading}
                    />
                  </AlertDialogTrigger>
                  <AlertDialogContent className="max-w-[400px] rounded-2xl">
                    <AlertDialogHeader>
                      <AlertDialogTitle>Reactivate this account?</AlertDialogTitle>
                      <AlertDialogDescription>
                        {employeeDisplayName} will be allowed to sign in again. No data was removed while
                        the account was deactivated.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    {canViewAccountHistory ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10 w-full rounded-xl inline-flex items-center justify-center gap-2"
                        onClick={() => {
                          onOpenChange(false);
                          navigate(
                            `/${loggedInUserRole}/users/${user.id}?account=history`
                          );
                        }}
                      >
                        <History className="h-4 w-4 shrink-0" />
                        View status history
                      </Button>
                    ) : null}
                    <AlertDialogFooter>
                      <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        className="rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
                        onClick={() => void handleSetAccountActive(true)}
                      >
                        Reactivate account
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}

              {loggedInUserRole === "admin" && currentUser?.id !== user.id && (
                <DeleteUserDialog
                  user={user}
                  onUserDelete={async (userId, force) => {
                    await onUserDelete(userId, force);
                    onOpenChange(false);
                  }}
                  trigger={
                    <UserActionCard
                      icon={Trash2}
                      label="Delete User"
                      tone="danger"
                      disabled={user.role === "admin"}
                    />
                  }
                />
              )}
            </div>

            <div className="hidden lg:grid grid-cols-2 xl:grid-cols-3 gap-3 w-full">
              <EditUserDialog
                user={user}
                onUserUpdate={onUserUpdate}
                loggedInUserRole={loggedInUserRole}
                trigger={
                  <Button
                    variant="outline"
                    className="w-full flex items-center justify-center gap-2 h-10 transition-all hover:scale-[1.02] min-w-0"
                  >
                    Edit User
                  </Button>
                }
              />

              <ChangePasswordDialog
                user={user}
                onPasswordChange={handlePasswordChange}
                trigger={
                  <Button
                    variant="outline"
                    className="w-full flex items-center justify-center gap-2 h-10 transition-all hover:scale-[1.02] min-w-0"
                    title="Change Password"
                  >
                    Password
                  </Button>
                }
              />

              {hasPermission("USERS_MANAGE_PERMISSIONS") && (
                <Button
                  variant="outline"
                  className="w-full flex items-center justify-center gap-2 h-10 transition-all hover:scale-[1.02] min-w-0"
                  onClick={() => {
                    onOpenChange(false);
                    navigate(`/${loggedInUserRole}/users/${user.id}/permissions`);
                  }}
                >
                  <Key className="h-4 w-4" />
                  Permissions
                </Button>
              )}

              {canOpenUserDashboard && (
                <Button
                  variant="outline"
                  className="w-full flex items-center justify-center gap-2 h-10 transition-all hover:scale-[1.02] min-w-0"
                  onClick={handleGenerateDashboardLink}
                  disabled={isGeneratingLink}
                  title="Open user's dashboard in a new tab"
                >
                  {isGeneratingLink ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ExternalLink className="h-4 w-4" />
                  )}
                  Dashboard
                </Button>
              )}

              {canAdminManageAccount && !isAccountDeactivated && user.role !== "admin" && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="secondary"
                      className="w-full flex items-center justify-center gap-2 h-10 transition-all hover:scale-[1.02] min-w-0"
                      disabled={isAccountToggleLoading}
                    >
                      {isAccountToggleLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <UserX className="h-4 w-4" />
                      )}
                      Deactivate
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent className="max-w-[400px] rounded-2xl">
                    <AlertDialogHeader>
                      <AlertDialogTitle>Deactivate this account?</AlertDialogTitle>
                      <AlertDialogDescription className="space-y-2">
                        <span className="block">
                          {employeeDisplayName} will be signed out immediately, will not be able to sign in,
                          and all their data on the platform will stay intact.
                        </span>
                        <span className="block text-muted-foreground">
                          To permanently remove a user and related data, use{" "}
                          <strong>Delete User</strong> instead.
                        </span>
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    {canViewAccountHistory ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10 w-full rounded-xl inline-flex items-center justify-center gap-2"
                        onClick={() => {
                          onOpenChange(false);
                          navigate(
                            `/${loggedInUserRole}/users/${user.id}?account=history`
                          );
                        }}
                      >
                        <History className="h-4 w-4 shrink-0" />
                        View status history
                      </Button>
                    ) : null}
                    <AlertDialogFooter>
                      <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        className="rounded-xl bg-amber-600 text-white hover:bg-amber-700"
                        onClick={() => void handleSetAccountActive(false)}
                      >
                        Deactivate account
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}

              {canAdminManageAccount && isAccountDeactivated && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="outline"
                      className="w-full flex items-center justify-center gap-2 h-10 transition-all hover:scale-[1.02] min-w-0 border-emerald-600/50 text-emerald-700 dark:text-emerald-400"
                      disabled={isAccountToggleLoading}
                    >
                      {isAccountToggleLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <UserCheck className="h-4 w-4" />
                      )}
                      Reactivate
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent className="max-w-[400px] rounded-2xl">
                    <AlertDialogHeader>
                      <AlertDialogTitle>Reactivate this account?</AlertDialogTitle>
                      <AlertDialogDescription>
                        {employeeDisplayName} will be allowed to sign in again. No data was removed while
                        the account was deactivated.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    {canViewAccountHistory ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10 w-full rounded-xl inline-flex items-center justify-center gap-2"
                        onClick={() => {
                          onOpenChange(false);
                          navigate(
                            `/${loggedInUserRole}/users/${user.id}?account=history`
                          );
                        }}
                      >
                        <History className="h-4 w-4 shrink-0" />
                        View status history
                      </Button>
                    ) : null}
                    <AlertDialogFooter>
                      <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        className="rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
                        onClick={() => void handleSetAccountActive(true)}
                      >
                        Reactivate account
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}

              {loggedInUserRole === "admin" && currentUser?.id !== user.id && (
                <DeleteUserDialog
                  user={user}
                  onUserDelete={async (userId, force) => {
                    await onUserDelete(userId, force);
                    onOpenChange(false);
                  }}
                  trigger={
                    <Button
                      variant="destructive"
                      className="w-full flex items-center justify-center gap-2 h-10 transition-all hover:scale-[1.02] min-w-0"
                      title={
                        user.role === "admin"
                          ? "Administrators cannot be deleted"
                          : "Delete User"
                      }
                      disabled={user.role === "admin"}
                    >
                      Delete User
                    </Button>
                  }
                />
              )}
            </div>
          </div>

          {/* Work Statistics */}
          <div>
            <h4 className="text-lg font-semibold mb-3 flex items-center gap-2">
              <Clock className="h-5 w-5 text-blue-500" />
              Work Statistics
            </h4>
            <UserWorkStats userId={user.id} showTrend={true} />
          </div>

          {/* Active Hours Tracking */}
          <div>
            <ActiveHours userId={user.id} userName={user.username} />
          </div>

          {/* Project & Bug Stats */}
          <div>
            <h4 className="text-lg font-semibold mb-3">Project & Bug Statistics</h4>
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-muted/30 rounded-lg p-4 flex flex-col items-center justify-center shadow-sm">
                <p className="text-sm text-muted-foreground mb-1">
                  Total Projects
                </p>
                <p className="text-3xl font-bold">
                  {isLoading ? (
                    <span className="animate-pulse">...</span>
                  ) : (
                    stats.total_projects
                  )}
                </p>
              </div>
              <div className="bg-muted/30 rounded-lg p-4 flex flex-col items-center justify-center shadow-sm">
                <p className="text-sm text-muted-foreground mb-1">Total Bugs</p>
                <p className="text-3xl font-bold">
                  {isLoading ? (
                    <span className="animate-pulse">...</span>
                  ) : (
                    stats.total_bugs
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Recent Activity */}
          <div>
            <h4 className="text-lg font-semibold mb-3 flex items-center gap-2">
              Recent Activity
              <span className="text-sm font-normal text-muted-foreground">
                (Coming Soon)
              </span>
            </h4>
            <div className="bg-muted/30 rounded-lg p-4 shadow-sm min-h-[80px] overflow-x-auto">
              {isLoading ? (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  Loading...
                </div>
              ) : stats.recent_activity.length > 0 ? (
                <div className="space-y-3">
                  {stats.recent_activity.map((activity, index) => (
                    <div key={index} className="flex items-start gap-3 text-sm">
                      {activity.type === "bug" ? (
                        <Bug className="h-4 w-4 mt-0.5 text-yellow-500 flex-shrink-0" />
                      ) : (
                        <Code2 className="h-4 w-4 mt-0.5 text-green-500 flex-shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="truncate">{activity.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDistanceToNow(new Date(activity.created_at), {
                            addSuffix: true,
                          })}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center justify-center h-full text-muted-foreground italic">
                  No recent activity
                </div>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
