"use client";

/*
 * Last resort: the root layout itself failed. This file replaces the layout, so it brings its own document and cannot rely on the
 * app's stylesheets; the styling is inline on purpose.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="vi">
      <body style={{ margin: 0, fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", background: "#ffffff", color: "#111111" }}>
        <main style={{ minHeight: "100dvh", display: "grid", placeContent: "center", justifyItems: "center", gap: 16, padding: 24, textAlign: "center" }}>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 500 }}>NEXUS tạm thời gặp sự cố</h1>
          <p style={{ margin: 0, maxWidth: 460, color: "#707072", fontSize: 16, lineHeight: 1.5 }}>
            Trang không thể hiển thị. Dữ liệu của bạn không bị ảnh hưởng. Hãy thử lại sau ít phút.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              height: 48,
              padding: "0 32px",
              borderRadius: 9999,
              border: 0,
              background: "#0a7281",
              color: "#ffffff",
              fontSize: 16,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Thử lại
          </button>
        </main>
      </body>
    </html>
  );
}
