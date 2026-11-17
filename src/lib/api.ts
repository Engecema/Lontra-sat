let csrfToken: string | null = null;
let sessionBearer: string | null = null;

export function setAuthTokens(nextCsrf: string | null, nextBearer?: string | null): void {
  csrfToken = nextCsrf;
  if (nextBearer !== undefined) {
    sessionBearer = nextBearer;
  }
}

export function clearAuthTokens(): void {
  csrfToken = null;
  sessionBearer = null;
}

export async function apiFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const headers = new Headers(options.headers || {});
  if (csrfToken) {
    headers.set('X-CSRF-Token', csrfToken);
  }
  if (sessionBearer) {
    headers.set('Authorization', `Bearer ${sessionBearer}`);
  }

  return fetch(url, {
    ...options,
    credentials: 'same-origin',
    headers
  });
}
