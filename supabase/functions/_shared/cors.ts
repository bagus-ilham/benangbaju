// Shared CORS headers for Supabase Edge Functions (origin-restricted)
declare const Deno: any;

function getAllowedOrigins(): string[] {
  const origins = new Set<string>([
    "https://www.benangbaju.com",
    "https://benangbaju.com",
  ]);
  const rawAllowedList = (Deno.env.get("ALLOWED_ORIGINS") ?? "").trim();
  if (rawAllowedList) {
    for (const entry of rawAllowedList.split(",")) {
      const candidate = entry.trim();
      if (!candidate) continue;
      try {
        origins.add(new URL(candidate).origin);
      } catch {
        // ignore invalid origin
      }
    }
  }
  const appUrl = (Deno.env.get("APP_URL") ?? Deno.env.get("NEXT_PUBLIC_APP_URL") ?? "").trim();
  if (appUrl) {
    try {
      origins.add(new URL(appUrl).origin);
    } catch {
      // ignore invalid URL
    }
  }
  const env = (Deno.env.get("ENVIRONMENT") ?? Deno.env.get("DOKU_ENVIRONMENT") ?? "").toLowerCase();
  if (env !== "production") {
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
  }
  return Array.from(origins);
}

export function getCorsHeaders(req?: Request): Record<string, string> {
  const allowed = getAllowedOrigins();
  const reqOrigin = req?.headers.get("Origin")?.trim() || "";
  const matchedOrigin = allowed.includes(reqOrigin) ? reqOrigin : allowed[0];

  return {
    "Access-Control-Allow-Origin": matchedOrigin,
    "Vary": "Origin",
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type, idempotency-key",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS, PUT, DELETE",
  };
}

// Default static fallback restricted to canonical origin (no wildcard '*')
export const corsHeaders = getCorsHeaders();
