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
  if (compact) {
    return (
      <span
        className={
          "brand brand-compact" +
          (light ? " brand-light" : "") +
          (className ? ` ${className}` : "")
        }
        style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
      >
        <img className="brand-img-buyer" src="/brand/nexus-mark-buyer.png" alt="NEXUS" width={22} height={22} style={{ objectFit: "contain", flexShrink: 0 }} />
        <img
          className="brand-img-default"
          src="/brand/nexus-mark.png"
          alt="NEXUS"
          width={22}
          height={22}
          style={{ objectFit: "contain", flexShrink: 0 }}
        />
        <span style={{ fontWeight: 800, letterSpacing: "-0.04em", fontSize: 18 }}>
          NEXUS<span className="brand-mark brand-mark-sky" style={{ color: "var(--primary)", fontSize: "var(--bu-fs-min,10px)" }}>●</span>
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
      <img
        className="brand-img-default"
        src={light ? "/brand/nexus-horizontal-light.png" : "/brand/nexus-horizontal.png"}
        alt="NEXUS"
        height={height}
        style={{
          height,
          width: "auto",
          objectFit: "contain",
        }}
      />
      <img
        className="brand-img-buyer"
        src={light ? "/brand/nexus-horizontal-buyer-light.png" : "/brand/nexus-horizontal-buyer.png"}
        alt="NEXUS"
        height={height}
        style={{ height, width: "auto", objectFit: "contain" }}
      />
    </span>
  );
}

export const NexusLogo = NexusBrandHeader;
