import { useEffect } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { toast } from "@/components/ui/use-toast";
import { useAuth } from "@/context/AuthContext";
import { getEffectiveRole } from "@/lib/utils";
import { isSuperAdminUser } from "@/lib/roleBadge";
import {
  SUPER_ADMIN_DENIED_DESCRIPTION,
  SUPER_ADMIN_DENIED_TITLE,
} from "@/lib/superAdminScope";
import { usePermissions } from "@/hooks/usePermissions";

/**
 * Why: Gate hierarchy-sensitive admin modules at the router so direct URLs
 * cannot bypass sidebar visibility. Backend still enforces with 403.
 */
export function SuperAdminRoute() {
  const { currentUser } = useAuth();
  const { isSuper, isLoading } = usePermissions(null);
  const allowed = isSuperAdminUser(currentUser) || isSuper();

  useEffect(() => {
    if (!currentUser || isLoading || allowed) return;
    toast({
      title: SUPER_ADMIN_DENIED_TITLE,
      description: SUPER_ADMIN_DENIED_DESCRIPTION,
      variant: "destructive",
    });
  }, [allowed, currentUser, isLoading]);

  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  // Wait for permission cache so Super Admins flagged only via SUPER_ADMIN key are not bounced.
  if (isLoading && !isSuperAdminUser(currentUser)) {
    return null;
  }

  if (!allowed) {
    return <Navigate to={`/${getEffectiveRole(currentUser)}/dashboard`} replace />;
  }

  return <Outlet />;
}
