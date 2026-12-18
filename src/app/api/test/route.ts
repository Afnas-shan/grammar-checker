import { configFromRequest, errorResponse, testConnection } from "@/lib/ai";
import { guardAiRoute } from "@/lib/protection";

export const runtime = "nodejs";

/** Tests the visitor's own API key (sent in headers, never stored). */
export async function POST(request: Request) {
  try {
    guardAiRoute(request);
    const config = configFromRequest(request);
    const result = await testConnection(config);
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
