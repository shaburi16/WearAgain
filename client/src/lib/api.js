/**
 * Small fetch wrapper for the WearAgain API.
 * All requests send cookies (JWT is stored in an httpOnly cookie).
 */

const BASE = '/api';

export class ApiError extends Error {
  constructor(message, { code = 'REQUEST_FAILED', details = [], status = 0 } = {}) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.details = details;
    this.status = status;
  }

  /** Field errors as a `{ field: message }` map, handy for forms. */
  get fieldErrors() {
    const map = {};
    for (const d of this.details || []) if (d.field && !map[d.field]) map[d.field] = d.message;
    return map;
  }
}

function buildUrl(path, params) {
  const qs = new URLSearchParams();
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null || v === '') continue;
      qs.set(k, String(v));
    }
  }
  const query = qs.toString();
  return `${BASE}${path}${query ? `?${query}` : ''}`;
}

function parseError(status, payload) {
  const err = payload?.error || {};
  let message = err.message || `Something went wrong (${status}). Please try again.`;
  if (!err.message && status === 413) message = 'That file is too large. Please choose a smaller file.';
  return new ApiError(message, { code: err.code || 'REQUEST_FAILED', details: err.details || [], status });
}

async function request(method, path, { body, params, signal } = {}) {
  const opts = { method, credentials: 'include', headers: {}, signal };
  if (body instanceof FormData) {
    opts.body = body;
  } else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(buildUrl(path, params), opts);
  } catch (e) {
    if (e?.name === 'AbortError') throw e;
    throw new ApiError('We could not reach the WearAgain server. Make sure the backend is running, then try again.', {
      code: 'NETWORK_ERROR',
    });
  }

  const contentType = res.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await res.json().catch(() => null) : null;

  if (!res.ok || (payload && payload.success === false)) {
    throw parseError(res.status, payload);
  }
  return payload;
}

function xhrUpload(path, formData, { onProgress, method = 'POST' } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, buildUrl(path));
    xhr.withCredentials = true;
    xhr.responseType = 'text';
    if (onProgress && xhr.upload) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
      };
    }
    xhr.onload = () => {
      let payload = null;
      try {
        payload = JSON.parse(xhr.responseText);
      } catch {
        payload = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && payload?.success !== false) resolve(payload);
      else reject(parseError(xhr.status, payload));
    };
    xhr.onerror = () => reject(new ApiError('Upload failed — check your connection and try again.', { code: 'NETWORK_ERROR' }));
    xhr.onabort = () => reject(new ApiError('Upload cancelled.', { code: 'ABORTED' }));
    xhr.send(formData);
  });
}

export const api = {
  get: (path, params, opts = {}) => request('GET', path, { params, ...opts }),
  post: (path, body, opts = {}) => request('POST', path, { body, ...opts }),
  patch: (path, body, opts = {}) => request('PATCH', path, { body, ...opts }),
  put: (path, body, opts = {}) => request('PUT', path, { body, ...opts }),
  delete: (path, opts = {}) => request('DELETE', path, opts),
  upload: (path, formData, opts = {}) => xhrUpload(path, formData, opts),
};

/** Fetch a protected file (e.g. CSV report) and trigger a browser download. */
export async function downloadFile(path, params, fallbackName = 'wearagain-download') {
  let res;
  try {
    res = await fetch(buildUrl(path, params), { credentials: 'include' });
  } catch {
    throw new ApiError('We could not reach the WearAgain server.', { code: 'NETWORK_ERROR' });
  }
  if (!res.ok) {
    let payload = null;
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }
    throw parseError(res.status, payload);
  }
  const blob = await res.blob();
  const disposition = res.headers.get('content-disposition') || '';
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const filename = match ? match[1] : fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** URL for a protected file that the browser can open directly (cookie is sent automatically). */
export function authedFileUrl(path, params) {
  return buildUrl(path, params);
}
