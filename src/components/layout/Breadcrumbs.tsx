"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { resolveBreadcrumbs, type BreadcrumbItem } from "./breadcrumb-routes";
import "./breadcrumbs.css";
import { TruncatedText } from "@/components/ui/TruncatedText";

export function Breadcrumbs({ portal = false }: { portal?: boolean }) {
  const pathname = usePathname();
  const crumbs = resolveBreadcrumbs(pathname, portal);
  return crumbs ? <BreadcrumbTrail items={crumbs} /> : null;
}

export function BreadcrumbTrail({ items }: { items: readonly BreadcrumbItem[] }) {
  return <nav className="site-breadcrumb" aria-label="Đường dẫn">
    <ol>{items.map((crumb, index) => <li key={`${index}-${crumb.href}`}>
      {index > 0 && <span className="site-breadcrumb-separator" aria-hidden="true">/</span>}
      {index === items.length - 1 ? <span aria-current="page"><TruncatedText text={crumb.label} label="Đường dẫn hiện tại" /></span> : <Link href={crumb.href}>{crumb.label}</Link>}
    </li>)}</ol>
  </nav>;
}
