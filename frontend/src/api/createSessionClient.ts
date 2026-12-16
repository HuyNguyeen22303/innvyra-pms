import axios, {
  CanceledError,
  type AxiosError,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from "axios";
import type { ApiResponse } from "../types/api.types.ts";
import { getApiErrorCode } from "../utils/apiError.ts";

const DEFAULT_TERMINAL_AUTH_URLS = [
  "/auth/login",
  "/auth/refresh",
  "/auth/logout",
  "/auth/change-password",
];

const PUBLIC_AUTH_URLS = ["/auth/login", "/auth/refresh"];

interface SessionRequestConfig extends InternalAxiosRequestConfig {
  _sessionGeneration?: number;
  _sessionRetry?: boolean;
}

export interface SessionClientOptions<TTokens extends { accessToken: string }> {
  label: string;
  baseURL: string;
  getGeneration: () => number;
  getAccessToken: () => string | null;
  clearSession: () => void;
  applyTokens: (tokens: TTokens) => void;
  withLock: <T>(action: () => Promise<T>) => Promise<T>;
  requireTokenForProtectedRequests?: boolean;
  onErrorCode?: (code: string | undefined, error: AxiosError) => "rethrow" | void;
  terminalAuthUrls?: readonly string[];
}

export interface SessionClient<TTokens extends { accessToken: string }> {
  client: AxiosInstance;
  restoreSession: () => Promise<TTokens | null>;
  refreshSession: () => Promise<TTokens>;
  authMutation: <T>(action: () => Promise<T>, expected: number) => Promise<T>;
}

/**
 * Serializes cookie rotation between browser tabs via the Web Locks API
 * when available, falling back to direct execution in non-browser contexts.
 */
export async function runWithBrowserLock<T>(
  lockName: string,
  action: () => Promise<T>,
): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request(lockName, action);
  }
  return action();
}

/**
 * Creates an isolated HTTP client with generation-stamped requests,
 * coalesced single-flight token refresh, cross-tab Web Lock serialization,
 * and automatic 401 retry protection. Each invocation owns completely
 * independent mutable state so Hotel and Platform sessions never collide.
 */
export function createSessionClient<TTokens extends { accessToken: string }>(
  options: SessionClientOptions<TTokens>,
): SessionClient<TTokens> {
  const {
    label,
    baseURL,
    getGeneration,
    getAccessToken,
    clearSession,
    applyTokens,
    withLock,
    requireTokenForProtectedRequests = false,
    onErrorCode,
    terminalAuthUrls = DEFAULT_TERMINAL_AUTH_URLS,
  } = options;

  const client = axios.create({
    baseURL,
    withCredentials: true,
    headers: { "Content-Type": "application/json", "X-CSRF-Protection": "1" },
  });

  const refreshClient = axios.create({
    baseURL,
    withCredentials: true,
    headers: { "X-CSRF-Protection": "1" },
  });

  let refreshing: {
    generation: number;
    promise: Promise<TTokens | null>;
  } | null = null;

  function restoreSession(): Promise<TTokens | null> {
    const expected = getGeneration();
    if (refreshing?.generation === expected) return refreshing.promise;

    const promise = withLock(async () => {
      if (expected !== getGeneration()) {
        throw new CanceledError(`${label} session changed`);
      }
      const response = await refreshClient.post<ApiResponse<TTokens>>(
        "/auth/refresh",
        {},
        { params: { optional: "1" } },
      );
      if (expected !== getGeneration()) {
        throw new CanceledError(`${label} session changed`);
      }
      if (response.status === 204) {
        clearSession();
        return null;
      }
      const result = response.data.data;
      applyTokens(result);
      return result;
    })
      .catch((error: unknown) => {
        if (
          expected === getGeneration() &&
          axios.isAxiosError(error) &&
          [401, 403].includes(error.response?.status ?? 0)
        ) {
          clearSession();
        }
        throw error;
      })
      .finally(() => {
        if (refreshing?.promise === promise) refreshing = null;
      });

    refreshing = { generation: expected, promise };
    return promise;
  }

  async function refreshSession(): Promise<TTokens> {
    const session = await restoreSession();
    if (!session) {
      throw new CanceledError(`No active ${label.toLowerCase()} session`);
    }
    return session;
  }

  // Synchronous stamping ensures requests created before a logout but
  // dispatched later still carry the prior generation and cancel cleanly.
  client.interceptors.request.use(
    (config) => {
      const request = config as SessionRequestConfig;
      request._sessionGeneration ??= getGeneration();
      if (request._sessionGeneration !== getGeneration()) {
        throw new CanceledError(`${label} session changed`);
      }
      const token = getAccessToken();
      if (
        requireTokenForProtectedRequests &&
        !token &&
        !PUBLIC_AUTH_URLS.includes(request.url ?? "")
      ) {
        throw new CanceledError(`No active ${label.toLowerCase()} session`);
      }
      if (token && !request.headers.Authorization) {
        request.headers.Authorization = `Bearer ${token}`;
      }
      request.headers["X-CSRF-Protection"] = "1";
      return request;
    },
    (error) => {
      throw error;
    },
    { synchronous: true },
  );

  client.interceptors.response.use(
    (response) => {
      if (
        (response.config as SessionRequestConfig)._sessionGeneration !==
        getGeneration()
      ) {
        throw new CanceledError(`${label} session changed`);
      }
      return response;
    },
    async (error: AxiosError) => {
      const request = error.config as SessionRequestConfig | undefined;
      if (!request || axios.isCancel(error)) throw error;
      if (request._sessionGeneration !== getGeneration()) {
        throw new CanceledError(`${label} session changed`);
      }

      const code = getApiErrorCode(error);
      if (onErrorCode?.(code, error) === "rethrow") {
        throw error;
      }

      const isTerminal = terminalAuthUrls.includes(request.url ?? "");
      if (error.response?.status !== 401 || isTerminal) throw error;

      if (request._sessionRetry) {
        clearSession();
        throw error;
      }

      request._sessionRetry = true;
      const current = getAccessToken();
      const newToken =
        current && request.headers.Authorization !== `Bearer ${current}`
          ? current
          : (await refreshSession()).accessToken;

      if (request._sessionGeneration !== getGeneration()) {
        throw new CanceledError(`${label} identity changed`);
      }

      request.headers.Authorization = `Bearer ${newToken}`;
      return client(request);
    },
  );

  // Do not hold a browser auth lock while requesting another auth lock for refresh.
  async function authMutation<T>(
    action: () => Promise<T>,
    expected: number,
  ): Promise<T> {
    const run = () =>
      withLock(() => {
        if (expected !== getGeneration()) {
          throw new CanceledError(`${label} session changed`);
        }
        return action();
      });
    try {
      return await run();
    } catch (error: unknown) {
      if (
        !axios.isAxiosError(error) ||
        error.response?.status !== 401 ||
        expected !== getGeneration()
      ) {
        throw error;
      }
      await refreshSession();
      return run();
    }
  }

  return {
    client,
    restoreSession,
    refreshSession,
    authMutation,
  };
}
