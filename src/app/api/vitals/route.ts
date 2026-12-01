import type { NextRequest } from "next/server";

const ALLOWED_METRICS = new Set(["LCP", "INP", "CLS", "FCP", "TTFB"]);
const ALLOWED_RATINGS = new Set(["good", "needs-improvement", "poor"]);

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const raw = (await request.json()) as Record<string, unknown>;
    const name = typeof raw?.name === "string" ? raw.name : "";
    const value = typeof raw?.value === "number" && Number.isFinite(raw.value) ? raw.value : null;
    if (!ALLOWED_METRICS.has(name) || value === null) {
      return new Response(null, { status: 400 });
    }

    const rating = typeof raw?.rating === "string" && ALLOWED_RATINGS.has(raw.rating) ? raw.rating : "unknown";
    const path = typeof raw?.path === "string" ? raw.path.slice(0, 200) : "/";
    const id = typeof raw?.id === "string" ? raw.id.slice(0, 80) : "";
    const navigationType = typeof raw?.navigationType === "string" ? raw.navigationType.slice(0, 40) : "unknown";

    // Structured log on the Next.js server, isolated from BE services so BE timeouts never affect FE.
    console.info(JSON.stringify({ event: "web_vital", id, name, value, rating, navigationType, path }));
    return new Response(null, { status: 202 });
  } catch {
    return new Response(null, { status: 202 });
  }
}
