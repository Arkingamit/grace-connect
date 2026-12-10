const TOKEN_KEY = 'grace_session_token';

export function readSessionToken() {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function rememberSessionToken(token: string) {
  if (!token || typeof window === 'undefined') return;
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {}
}

export function clearSessionToken() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {}
}

function isAppRequest(url: string) {
  if (url.startsWith('/')) return true;
  try {
    return new URL(url, window.location.origin).origin === window.location.origin;
  } catch {
    return false;
  }
}

/**
 * The Android/iOS WebView often drops the session cookie when the app is
 * closed. Keep a copy of the session and send it with API calls so a missing
 * cookie does not look like a logout.
 */
export function installSessionFetch() {
  if (typeof window === 'undefined') return;
  const host = window as Window & { __graceSessionFetch?: boolean };
  if (host.__graceSessionFetch) return;
  host.__graceSessionFetch = true;

  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const token = readSessionToken();
    if (!token || !isAppRequest(url)) return original(input, init);

    const headers = new Headers(
      init?.headers || (typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined),
    );
    if (!headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);
    return original(input, { ...init, headers, credentials: init?.credentials ?? 'include' });
  };
}
