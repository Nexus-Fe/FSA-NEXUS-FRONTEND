"use client";

import type { ReactNode } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { FormHints } from "@/components/ui/FormHints";
import { isAdminOrStaffUser } from "@/lib/auth/role-routing";

/**
 * Gives screens outside the buyer shell (sign-in, account, 404) the buyer theme. Admin and Staff keep the
 * previous look. The wrapper is always rendered so that a form is not remounted when the session arrives.
 */
export function BuyerScope({ children }: { children: ReactNode }) {
  const { user, ready } = useSession();
  const themed = ready && !isAdminOrStaffUser(user);
  return (
    <div className={themed ? "buyer-ui" : undefined} style={{ display: "contents" }}>
      {children}
      {themed && <FormHints />}
    </div>
  );
}
