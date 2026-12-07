// Tiny wrapper around fetch for the browser. The session cookie is sent
// automatically; this only handles JSON in, JSON out, and readable errors.

export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(status: number, body: unknown, message: string) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

type ErrorBody = { error?: string; fieldErrors?: Record<string, string[]> };

function messageFrom(body: unknown, status: number): string {
  const data = (body ?? {}) as ErrorBody;
  if (data.fieldErrors) {
    const first = Object.values(data.fieldErrors).flat()[0];
    if (first) return first;
  }
  if (data.error) return data.error;
  if (status === 429) return "Too many attempts. Please wait a few minutes.";
  return "Something went wrong. Please try again.";
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<T> {
  const hasBody = options.body !== undefined;
  const response = await fetch(path, {
    method: options.method ?? (hasBody ? "POST" : "GET"),
    headers: {
      ...(hasBody ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
    body: hasBody ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });

  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw new ApiError(response.status, data, messageFrom(data, response.status));
  }
  return data as T;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Could not reach the server. Check your connection and try again.";
}
