/**
 * =========================================================================
 * BẢNG MÀU & TOKEN HỆ THỐNG NEXUS — NIKE EDITORIAL MONOCHROME SYSTEM
 * Đồng bộ trực tiếp từ DESIGN.md
 * =========================================================================
 */

export const themeColors = {
  primary: "#111111",
  primaryHover: "#39393b",
  primaryActive: "#111111",
  primarySoft: "#f5f5f5",
  primaryBorder: "#cacacb",
  primaryRgb: "17, 17, 17",
  primaryAccent: "#707072",
  primaryAccentLight: "#ffffff",
  primaryAccentRgb: "112, 112, 114",
  heroBgDeep: "#111111",
} as const;

export const designSystemTokens = {
  colors: {
    primary: "#111111",
    onPrimary: "#ffffff",
    canvas: "#ffffff",
    softCloud: "#f5f5f5",
    ink: "#111111",
    charcoal: "#39393b",
    ash: "#4b4b4d",
    mute: "#707072",
    stone: "#9e9ea0",
    hairline: "#cacacb",
    hairlineSoft: "#e5e5e5",
    sale: "#d30005",
    saleDeep: "#780700",
    success: "#007d48",
    successBright: "#1eaa52",
    info: "#1151ff",
    infoDeep: "#0034e3",
    accentPink: "#ed1aa0",
    accentPinkSoft: "#ffb0dd",
    accentPurpleSoft: "#beaffd",
    accentPurplePale: "#d6d1ff",
    accentTeal: "#0a7281",
    accentPinkDeep: "#4c012d",
  },
  rounded: {
    none: "0px",
    sm: "18px",
    md: "24px",
    lg: "30px",
    full: "9999px",
  },
  spacing: {
    xxs: "2px",
    xs: "4px",
    sm: "8px",
    md: "12px",
    lg: "18px",
    xl: "24px",
    xxl: "30px",
    section: "48px",
  },
} as const;

export type ThemeColors = typeof themeColors;
