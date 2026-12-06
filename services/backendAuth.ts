import { auth } from './firebase';

// The backend requires a Firebase ID token on every /api request. Rather than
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

/** Current user's ID token, or null when signed out. Refreshed by Firebase as needed. */
export async function getIdToken(): Promise<string | null> {
  const user = auth.currentUser;
  return user ? user.getIdToken() : null;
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

    const token = await getIdToken();
    if (!token) return originalFetch(input, init);

    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    if (!headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);
    return originalFetch(input, { ...init, headers });
  };
}
