import { loadSettings } from "./storage";

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  let response: Response;
  const settings = loadSettings();
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(settings.apiKey
          ? {
              "x-ai-api-key": settings.apiKey,
              "x-ai-base-url": settings.baseUrl,
              "x-ai-model": settings.model,
            }
          : {}),
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("No connection. Check your internet and try again.");
  }
  const data = (await response.json().catch(() => null)) as
    | (T & { error?: string })
    | null;
  if (!response.ok || !data) {
    throw new Error(
      data?.error ?? "Something went wrong. Please try again.",
    );
  }
  return data;
}

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}
