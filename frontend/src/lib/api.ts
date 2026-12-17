const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ||
  (typeof window !== 'undefined' &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1'
    ? '/api'
    : 'http://localhost:4000/api');

export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('gb_token');
}

export function setAuthToken(token: string | null) {
  if (typeof window === 'undefined') return;
  if (token) localStorage.setItem('gb_token', token);
  else localStorage.removeItem('gb_token');
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit & { raw?: boolean } = {},
): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});

  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      errMsg = Array.isArray(data.message) ? data.message.join(', ') : data.message || errMsg;
    } catch {
      // ignore parse error
    }
    throw new Error(errMsg);
  }

  if (options.raw) {
    return res as unknown as T;
  }

  return res.json();
}

export async function uploadFileToBackend(file: File, folder: 'products' | 'receipts' | 'logos' | 'general') {
  const formData = new FormData();
  formData.append('file', file);
  return apiFetch<{ url: string; publicId: string; storage: 'cloudinary' | 'local' }>(
    `/upload?folder=${folder}`,
    {
      method: 'POST',
      body: formData,
    },
  );
}

export function formatINR(amount: number | undefined | null): string {
  const val = Number(amount || 0);
  return `₹${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export { API_BASE };
