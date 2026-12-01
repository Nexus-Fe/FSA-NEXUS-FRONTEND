import type { Metadata } from "next";
import { Anton, Inter } from "next/font/google";
import "@/styles/theme.css";
import "@/styles/globals.css";
import "@/styles/shell.css";
import { FormHints } from "@/components/ui/FormHints";
import { WebVitalsReporter } from "@/components/analytics/WebVitalsReporter";
import { SessionProvider } from "@/components/auth/SessionProvider";
import { ToastProvider } from "@/components/ui/Toast";
import { FeatureProvider } from "@/lib/features/FeatureProvider";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const anton = Anton({
  variable: "--font-display",
  subsets: ["latin", "vietnamese"],
  weight: "400",
  display: "swap",
});

export const metadata: Metadata = {
  title: "NEXUS | Sàn thương mại điện tử & Đấu giá trực tuyến",
  description: "Nền tảng thương mại điện tử và đấu giá trực tuyến NEXUS.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" data-design="nexus" data-surface="flat" className={`${inter.variable} ${anton.variable}`}>
      <body><FeatureProvider><SessionProvider><ToastProvider>{children}<FormHints /><WebVitalsReporter /></ToastProvider></SessionProvider></FeatureProvider></body>
    </html>
  );
}
