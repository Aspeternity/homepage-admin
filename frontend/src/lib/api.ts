let currentCsrf = '';
let onUnauthorizedHandler: (() => void) | null = null;

export function setApiCsrf(token: string) {
  currentCsrf = token || '';
}

export function setOnUnauthorized(handler: () => void) {
  onUnauthorizedHandler = handler;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T = any>(
  path: string,
  options: {
    method?: string;
    body?: any;
    formData?: FormData;
    signal?: AbortSignal;
  } = {}
): Promise<T> {
  const method = options.method || 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (method !== 'GET' && method !== 'HEAD' && currentCsrf) {
    headers['X-CSRF-Token'] = currentCsrf;
  }

  let body: BodyInit | undefined;
  if (options.formData) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  const res = await fetch(`/api/v1${path}`, {
    method,
    headers,
    body,
    credentials: 'same-origin',
    signal: options.signal,
  });

  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    if (res.status === 401 || res.redirected) {
      onUnauthorizedHandler?.();
      throw new ApiError('登录会话已过期，请重新登录。', 401);
    }
    throw new ApiError(`服务器返回非预期响应（HTTP ${res.status}）`, res.status);
  }

  const data = await res.json();
  if (res.status === 401 && !path.startsWith('/auth/')) {
    onUnauthorizedHandler?.();
  }
  if (!res.ok) {
    const msg =
      data?.error ||
      (typeof data?.detail === 'string'
        ? data.detail
        : Array.isArray(data?.detail)
          ? data.detail.map((d: any) => d?.msg || JSON.stringify(d)).join('；')
          : `请求失败（HTTP ${res.status}）`);
    throw new ApiError(msg, res.status);
  }

  if (typeof data?.csrf === 'string' && data.csrf) {
    currentCsrf = data.csrf;
  }
  return data as T;
}
