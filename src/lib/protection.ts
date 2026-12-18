import { AiError } from "./ai";

/**
 * Per-IP rate limiting for the AI API routes.
 *
 * This app is bring-your-own-key: visitors use their own AI API key, so
 * the site owner pays nothing. Rate limiting still helps stop one visitor
 * (or a bot) from hammering the server.
 *
 * Configure with env vars (both optional):
 *   RATE_LIMIT_MAX             requests per window (default 60)
 *   RATE_LIMIT_WINDOW_MINUTES  window length (default 60)
 *
 * Note: the counter lives in server memory. It resets when the server
 * restarts, and on serverless hosting (like Vercel) each instance counts
 * separately. It is a safety net, not a hard limit.
 */

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

const buckets = new Map<string, number[]>();

function enforceRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
): void {
  const now = Date.now();
  const recent = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= maxRequests) {
    const waitMinutes = Math.max(
      1,
      Math.ceil((windowMs - (now - recent[0])) / 60_000),
    );
    throw new AiError(
      `Too many requests. Please wait about ${waitMinutes} minute${waitMinutes === 1 ? "" : "s"} and try again.`,
      429,
    );
  }
  recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > 5000) {
    for (const [k, times] of buckets) {
      if (times.every((t) => now - t >= windowMs)) buckets.delete(k);
    }
  }
}

function envInt(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

/** Call at the start of every AI API route. Throws AiError (429) if blocked. */
export function guardAiRoute(request: Request): void {
  const max = envInt("RATE_LIMIT_MAX", 60);
  const windowMs = envInt("RATE_LIMIT_WINDOW_MINUTES", 60) * 60_000;
  enforceRateLimit(`ai:${getClientIp(request)}`, max, windowMs);
}
