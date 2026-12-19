import { configFromRequest, errorResponse, listModels } from "@/lib/ai";
import { guardAiRoute } from "@/lib/protection";

export const runtime = "nodejs";

/**
 * Lists models available to the visitor's own API key
 * (sent in headers, never stored or logged).
 */
export async function POST(request: Request) {
  try {
    guardAiRoute(request);
    const config = configFromRequest(request);
    const result = await listModels(config);
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
