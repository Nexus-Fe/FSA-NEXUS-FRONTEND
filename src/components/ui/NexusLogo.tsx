interface NexusBrandProps {
  light?: boolean;
  height?: number;
  compact?: boolean;
  className?: string;
}

export function NexusBrandHeader({
  light = false,
  height = 26,
  compact = false,
  className = "",
}: NexusBrandProps) {
  const monoFilter = light
    ? "brightness(0) invert(1)"
    : "brightness(0) saturate(100%) invert(7%)";

  if (compact) {
    return (
      <span
        className={
          "brand brand-compact" +
          (light ? " brand-light" : "") +
          (className ? ` ${className}` : "")
        }
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          color: light ? "#ffffff" : "#111111",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/nexus-mark.png"
          alt="NEXUS"
          width={22}
          height={22}
          style={{
            objectFit: "contain",
            flexShrink: 0,
            filter: monoFilter,
          }}
        />
        <span style={{ fontWeight: 700, letterSpacing: "-0.02em", fontSize: 18 }}>
          NEXUS
        </span>
      </span>
    );
  }

  return (
    <span
      className={
        "brand" +
        (light ? " brand-light" : "") +
        (className ? ` ${className}` : "")
      }
      style={{ display: "inline-flex", alignItems: "center" }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={light ? "/brand/nexus-horizontal-light.png" : "/brand/nexus-horizontal.png"}
        alt="NEXUS"
        height={height}
        style={{
          height,
          width: "auto",
          objectFit: "contain",
          display: "block",
          filter: monoFilter,
        }}
      />
    </span>
  );
}

export const NexusLogo = NexusBrandHeader;
