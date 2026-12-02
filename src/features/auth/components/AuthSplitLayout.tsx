"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ROUTES } from "@/constants/routes";
import { NexusBrandHeader } from "@/components/ui/NexusLogo";
import { useSession } from "@/components/auth/SessionProvider";
import { getPortalHomeRoute } from "@/lib/auth/role-routing";

interface AuthSplitLayoutProps {
  children: ReactNode;
  closeHref?: string;
  badgeText?: string;
  wide?: boolean;
}

export function AuthSplitLayout({
  children,
  closeHref,
  badgeText = "NEXUS · Sàn thương mại điện tử & Đấu giá trực tuyến",
  wide = false,
}: AuthSplitLayoutProps) {
  const { user } = useSession();
  const brandHomeHref = getPortalHomeRoute(user);
  const resolvedHomeHref = closeHref ?? brandHomeHref;
  const closeLabel = resolvedHomeHref === ROUTES.home ? "Đóng và quay lại trang chủ" : resolvedHomeHref === ROUTES.auth.login ? "Quay lại đăng nhập" : "Quay lại phân hệ";
  const brandLabel = brandHomeHref === ROUTES.home ? "NEXUS Trang chủ" : "NEXUS Phân hệ";
  const brandTitle = brandHomeHref === ROUTES.home ? "Quay lại trang chủ" : "Quay lại phân hệ";

  return (
    <div className="auth-split-container">
      <Link
        href={resolvedHomeHref}
        className="auth-close-btn"
        aria-label={closeLabel}
        title={closeLabel}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </Link>

      <aside className="auth-split-left" aria-label="Giới thiệu NEXUS">
        <div className="auth-split-left-header">
          <Link
            href={brandHomeHref}
            className="auth-left-brand"
            aria-label={brandLabel}
            title={brandTitle}
          >
            <NexusBrandHeader light height={28} />
          </Link>
        </div>

        <div className="auth-hero-intro">
          <div className="auth-hero-pill">
            <span>THÀNH VIÊN NEXUS</span>
          </div>

          <p className="auth-hero-heading">
            MUA BÁN AN TÂM.<br />
            ĐẤU GIÁ MINH BẠCH.
          </p>

          <p className="auth-hero-sub">
            Nền tảng mua sắm trực tuyến và đấu giá thời gian thực với cơ chế bảo vệ giao dịch công bằng cho người mua và người bán.
          </p>
        </div>

        <div className="auth-trust-badges">
          <div className="auth-trust-badge-item">
            <div className="auth-trust-badge-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
            </div>
            <div className="auth-trust-badge-content">
              <strong>Mua sắm chính danh</strong>
              <span>Đặt mua trực tiếp dễ dàng từ các gian hàng uy tín</span>
            </div>
          </div>

          <div className="auth-trust-badge-item">
            <div className="auth-trust-badge-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
              </svg>
            </div>
            <div className="auth-trust-badge-content">
              <strong>Đấu giá trực tiếp</strong>
              <span>Tham gia săn sản phẩm giá trị với từng bước giá công khai</span>
            </div>
          </div>

          <div className="auth-trust-badge-item">
            <div className="auth-trust-badge-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </div>
            <div className="auth-trust-badge-content">
              <strong>Bảo đảm thanh toán</strong>
              <span>Người bán chỉ nhận tiền khi người mua đã nhận đúng hàng</span>
            </div>
          </div>
        </div>

        <div className="auth-split-left-footer">
          <div className="auth-system-status">
            <span className="auth-status-dot" />
            <span className="auth-status-label">{badgeText}</span>
          </div>
        </div>
      </aside>

      <section className="auth-split-right">
        <div className={`auth-split-body ${wide ? "auth-split-body-wide" : ""}`}>
          <div className="auth-form-brand">
            <Link
              href={brandHomeHref}
              aria-label={brandLabel}
              title={brandTitle}
              style={{ display: "inline-flex", textDecoration: "none" }}
            >
              <NexusBrandHeader height={26} />
            </Link>
          </div>
          {children}
        </div>
      </section>
    </div>
  );
}
