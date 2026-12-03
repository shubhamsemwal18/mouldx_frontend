"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/app/lib/auth-context";
import { getUserLandingPath, isAdminUser, isParticipantInboxPath } from "@/app/lib/auth-routing";

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading } = useAuth();
  const isPassthroughRoute =
    pathname === "/onboarding" || pathname.startsWith("/onboarding/");
  const landingPath = user && (isParticipantInboxPath(pathname) && !isAdminUser(user) ? "/" : getUserLandingPath(user));

  useEffect(() => {
    if (isPassthroughRoute || loading) return;

    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }

    if (landingPath && landingPath !== "/") {
      router.replace(landingPath);
    }
  }, [isPassthroughRoute, landingPath, loading, pathname, router, user]);

  if (!isPassthroughRoute && (loading || !user || landingPath !== "/")) {
    return null;
  }

  return <>{children}</>;
}
