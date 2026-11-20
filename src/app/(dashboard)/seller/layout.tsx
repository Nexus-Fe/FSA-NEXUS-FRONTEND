import { Suspense, type ReactNode } from "react";
import { SellerShellClient } from "@/components/client/ClientShells";
import { SellerPhase2DemoGate } from "@/components/auth/RoleGate";

export default function SellerLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<main className="route-loading" role="status">Đang kiểm tra phiên đăng nhập…</main>}><SellerPhase2DemoGate><SellerShellClient>{children}</SellerShellClient></SellerPhase2DemoGate></Suspense>;
}
