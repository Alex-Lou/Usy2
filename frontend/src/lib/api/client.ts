// Thin fetch wrapper: base URL + JWT header + typed error. Keeps API calls
// out of components and centralizes auth-token handling.

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8080";

/** Full address of an API path, for a plain browser link (e.g. a download). */
export function apiUrl(path: string): string {
  return `${API_URL}${path}`;
}

const TOKEN_KEY = "memocat.token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    /** The error's JSON body, when it had one (e.g. the login's « challenge »). */
    public readonly data?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  auth?: boolean;
  /** Extra headers (e.g. the trusted device's key when logging in). */
  headers?: Record<string, string>;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = "GET", body, auth = true } = options;

  const headers: Record<string, string> = { ...options.headers };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (auth) {
    const token = getToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
  }

  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    let message = response.statusText;
    let body: Record<string, unknown> | undefined;
    try {
      const data = await response.json();
      if (data && typeof data.message === "string") {
        message = data.message;
      }
      if (data && typeof data === "object") body = data as Record<string, unknown>;
    } catch {
      // non-JSON error body — keep statusText
    }
    throw new ApiError(response.status, message, body);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

/** Uploads a single file as multipart/form-data (field name "file"). */
export async function uploadFile<T>(path: string, file: File): Promise<T> {
  const form = new FormData();
  form.append("file", file);

  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers,
    body: form,
  });
  if (!response.ok) {
    let message = response.statusText;
    try {
      const data = await response.json();
      if (data && typeof data.message === "string") message = data.message;
    } catch {
      // keep statusText
    }
    throw new ApiError(response.status, message);
  }
  return (await response.json()) as T;
}

/**
 * Fetches a protected binary resource with the JWT and returns an object URL.
 * Used for images, since <img src> cannot carry an Authorization header.
 * Caller must revoke the URL when done.
 */
export async function fetchBlobUrl(path: string): Promise<string> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const response = await fetch(`${API_URL}${path}`, { headers });
  if (!response.ok) {
    throw new ApiError(response.status, response.statusText);
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}
