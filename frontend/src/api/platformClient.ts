import axios from "axios";
import type { PlatformTokens, PlatformUser } from "../types/platform.types.ts";
import { getApiErrorCode } from "../utils/apiError.ts";
import {
  createSessionClient,
  runWithBrowserLock,
} from "./createSessionClient.ts";

const baseURL = `${(import.meta.env?.VITE_API_URL || "/api/v1").replace(/\/$/, "")}/platform`;

let token: string | null = null;
let subjectId: string | null = null;
let generation = 0;
let observer: (user: PlatformUser | null) => void = () => {};

const channel =
  typeof window !== "undefined" && typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel("innvyra-platform-session")
    : null;

export function observePlatformSession(callback: typeof observer) {
  observer = callback;
}

export function platformSessionGeneration() {
  return generation;
}

export function setPlatformAccessToken(value: string, userId: string) {
  token = value;
  subjectId = userId;
}

export function clearPlatformSession(broadcast = false) {
  generation += 1;
  token = null;
  subjectId = null;
  observer(null);
  if (broadcast) channel?.postMessage("signed-out");
}

channel?.addEventListener("message", (event: MessageEvent<unknown>) => {
  if (event.data === "signed-out") clearPlatformSession();
});

// Serialize cookie rotation between tabs as well as coalescing it within this tab.
export function platformAuthLock<T>(action: () => Promise<T>): Promise<T> {
  return runWithBrowserLock("innvyra-platform-auth", action);
}

const sessionClient = createSessionClient<PlatformTokens>({
  label: "Platform",
  baseURL,
  getGeneration: platformSessionGeneration,
  getAccessToken: () => token,
  clearSession: () => clearPlatformSession(),
  applyTokens: (result) => {
    if (subjectId && subjectId !== result.user.id) generation += 1;
    subjectId = result.user.id;
    token = result.accessToken;
    observer(result.user);
  },
  withLock: platformAuthLock,
});

export const platformClient = sessionClient.client;
export const restorePlatformSession = sessionClient.restoreSession;
export const refreshPlatformSession = sessionClient.refreshSession;
export const platformAuthMutation = sessionClient.authMutation;

export function platformAuthorization() {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function platformErrorMessage(error: unknown): string {
  if (!axios.isAxiosError(error)) {
    return "Không thể hoàn tất yêu cầu. Vui lòng thử lại.";
  }
  const code = getApiErrorCode(error);
  const messages: Record<string, string> = {
    INVALID_CREDENTIALS: "Email hoặc mật khẩu không đúng.",
    INVALID_CURRENT_PASSWORD: "Mật khẩu hiện tại không đúng.",
    PASSWORD_CHANGE_CONFLICT: "Tài khoản đã thay đổi. Vui lòng đăng nhập lại.",
    VALIDATION_ERROR: "Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.",
    RATE_LIMITED: "Bạn thao tác quá nhiều lần. Vui lòng thử lại sau.",
    UNAUTHORIZED: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
    CSRF_REJECTED: "Không thể xác nhận yêu cầu. Vui lòng tải lại trang.",
  };
  return code && messages[code]
    ? messages[code]
    : "Không thể kết nối tới Innvyra. Vui lòng thử lại.";
}
