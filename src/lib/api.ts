// Keep the session token strictly in memory (never in localStorage/sessionStorage).
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;

  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, { ...init, headers });
  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json() : {};

  if (!res.ok) {
    const message = typeof data?.error === 'string' ? data.error : `Terjadi kesalahan (${res.status}).`;
    throw new ApiError(message, res.status, data as Record<string, unknown>);
  }
  if (!isJson) {
    throw new ApiError('Server backend API belum merespons dalam format JSON.', 502);
  }
  return data as T;
}
