interface ApiErrorDetail {
  path?: string;
  message?: string;
}

interface ApiErrorPayload {
  code?: string;
  message?: string;
  details?: ApiErrorDetail[];
  error?: {
    code?: string;
    message?: string;
    details?: ApiErrorDetail[];
  };
}

interface AxiosLikeError {
  response?: {
    status?: number;
    data?: ApiErrorPayload;
  };
}

export function getApiErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const payload = (err as AxiosLikeError).response?.data;
  return payload?.error?.code || payload?.code;
}

export function getApiErrorStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  return (err as AxiosLikeError).response?.status;
}

export function getApiErrorMessage(err: unknown, fallback: string): string {
  if (!err || typeof err !== 'object') return fallback;
  const payload = (err as AxiosLikeError).response?.data;
  const details = payload?.error?.details ?? payload?.details;
  if (Array.isArray(details) && details.length > 0) {
    const joined = details
      .filter((detail): detail is ApiErrorDetail => Boolean(detail && detail.message))
      .map((detail) => `${detail.path ? `${detail.path}: ` : ''}${detail.message}`)
      .join('; ');
    if (joined) return joined;
  }
  return payload?.error?.message || payload?.message || fallback;
}
