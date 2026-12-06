import { getToken as getClerkToken } from '@clerk/react';

// The backend requires a Clerk session token on every /api request. Rather than
// threading it through each service, wrap fetch once: requests to our backend
// (and same-origin /api calls through the dev proxy) get an Authorization
// header; requests to any other host are left untouched.

const BACKEND_ORIGIN = (() => {
  try {
    return new URL(import.meta.env.VITE_BACKEND_URL || 'http://localhost:8081').origin;
  } catch {
    return '';
  }
})();

function isBackendRequest(url: URL): boolean {
  if (BACKEND_ORIGIN && url.origin === BACKEND_ORIGIN) return true;
  return url.origin === window.location.origin && url.pathname.startsWith('/api/');
}

/** Current Clerk session token, or null when signed out (or Clerk isn't configured). */
export async function getSessionToken(): Promise<string | null> {
  if (!import.meta.env.VITE_CLERK_PUBLISHABLE_KEY) return null;
  try {
    return await getClerkToken();
  } catch {
    return null;
  }
}

export function installBackendAuth() {
  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    let url: URL;
    try {
      const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      url = new URL(raw, window.location.href);
    } catch {
      return originalFetch(input, init);
    }
    if (!isBackendRequest(url)) return originalFetch(input, init);

    const token = await getSessionToken();
    if (!token) return originalFetch(input, init);

    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    if (!headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);
    return originalFetch(input, { ...init, headers });
  };
}
