const API_URL = (import.meta.env.VITE_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
const TOKEN_KEY = "ss_admin_token";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: { path: string; message: string }[],
  ) {
    super(message);
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable (private mode) — session just won't persist */
  }
}

let onUnauthorized: (() => void) | null = null;
/** Called when any request gets a 401 (expired token, deactivated account). */
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

type Query = Record<string, string | number | boolean | undefined | null>;

async function request<T>(method: string, path: string, opts: { body?: unknown; query?: Query } = {}): Promise<T> {
  const qs = opts.query
    ? "?" +
      new URLSearchParams(
        Object.entries(opts.query)
          .filter(([, v]) => v !== undefined && v !== null && v !== "")
          .map(([k, v]) => [k, String(v)]),
      ).toString()
    : "";
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1${path}${qs}`, {
      method,
      headers: {
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "NETWORK", "Can't reach the server. Check your connection and that the API is running.");
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized?.();
    const e = json?.error;
    throw new ApiError(res.status, e?.code ?? "UNKNOWN", e?.message ?? res.statusText, e?.details);
  }
  return json as T;
}

/** Fetches a protected file (e.g. an identity photo) as a Blob, sending the admin token. */
export async function getBlob(path: string): Promise<Blob> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  } catch {
    throw new ApiError(0, "NETWORK", "Can't reach the server.");
  }
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized?.();
    const e = (await res.json().catch(() => null))?.error;
    throw new ApiError(res.status, e?.code ?? "UNKNOWN", e?.message ?? res.statusText);
  }
  return res.blob();
}

/** Returns `body.data`. */
export const api = {
  get: <T>(path: string, query?: Query) => request<{ data: T }>("GET", path, { query }).then((r) => r.data),
  /** Returns the full body (for paginated endpoints). */
  getRaw: <T>(path: string, query?: Query) => request<T>("GET", path, { query }),
  post: <T>(path: string, body?: unknown) => request<{ data: T }>("POST", path, { body: body ?? {} }).then((r) => r.data),
  patch: <T>(path: string, body: unknown) => request<{ data: T }>("PATCH", path, { body }).then((r) => r.data),
  del: <T>(path: string) => request<{ data: T }>("DELETE", path).then((r) => r.data),
};

/** Human-readable message for any thrown error, including field-level validation details. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.details?.length) return err.details.map((d) => (d.path ? `${d.path}: ${d.message}` : d.message)).join(" · ");
    return err.message;
  }
  return err instanceof Error ? err.message : "Something went wrong";
}
