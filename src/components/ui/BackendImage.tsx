"use client";

import { useState } from "react";
import { NoData } from "./Primitives";

export function BackendImage({
  src,
  alt,
  compact = false,
  priority = false,
  width,
  height,
}: {
  src: string | null;
  alt: string;
  compact?: boolean;
  priority?: boolean;
  width?: number;
  height?: number;
}) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  if (!src || failedSource === src) return <NoData className={compact ? "compact" : ""} />;
  // Backend image hosts are provided at runtime, so Next Image remotePatterns cannot be fixed at build time.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : undefined}
      onError={() => setFailedSource(src)}
    />
  );
}

export function ThumbnailBox({
  src,
  alt,
  size = 48,
}: {
  src: string | null;
  alt: string;
  size?: number;
}) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const showImage = Boolean(src && failedSource !== src);

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: 0,
        overflow: "hidden",
        border: "1px solid var(--color-hairline-soft, #e5e5e5)",
        background: "var(--color-soft-cloud, #f5f5f5)",
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
        color: "var(--color-mute, #707072)",
      }}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src!}
          alt={alt}
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSource(src)}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      ) : (
        <svg
          width={Math.min(24, Math.round(size * 0.42))}
          height={Math.min(24, Math.round(size * 0.42))}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-label="Không có ảnh"
        >
          <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
          <circle cx="9" cy="9" r="2" />
          <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
        </svg>
      )}
    </div>
  );
}
