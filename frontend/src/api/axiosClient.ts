import axios from "axios";
import type { AuthTokens } from "../types/auth.types.ts";
import {
  clearHotelSession,
  getAccessToken,
  hotelAuthLock,
  hotelSessionGeneration,
  installHotelSession,
  updateHotelPasswordRequirement,
  updateHotelSuspension,
} from "../auth/hotelSession.ts";
import { getApiErrorCode } from "../utils/apiError.ts";
import { createSessionClient } from "./createSessionClient.ts";

export { getAccessToken } from "../auth/hotelSession.ts";

const baseURL = (import.meta.env?.VITE_API_URL || "/api/v1").replace(/\/$/, "");

const hotelClient = createSessionClient<AuthTokens>({
  label: "Hotel",
  baseURL,
  getGeneration: hotelSessionGeneration,
  getAccessToken,
  clearSession: () => clearHotelSession(),
  applyTokens: (result) => installHotelSession(result.accessToken, result.user),
  withLock: hotelAuthLock,
  requireTokenForProtectedRequests: true,
  onErrorCode: (code) => {
    if (code === "HOTEL_SUSPENDED") updateHotelSuspension();
    if (code === "PASSWORD_CHANGE_REQUIRED") {
      updateHotelPasswordRequirement();
      return "rethrow";
    }
  },
});

export const apiClient = hotelClient.client;
export const restoreHotelSession = hotelClient.restoreSession;
export const refreshHotelSession = hotelClient.refreshSession;
export const hotelAuthMutation = hotelClient.authMutation;

export function hotelAuthError(error: unknown): string {
  const code = axios.isAxiosError(error) ? getApiErrorCode(error) : undefined;
  const messages: Record<string, string> = {
    INVALID_CREDENTIALS: "Tên đăng nhập hoặc mật khẩu không đúng.",
    INVALID_CURRENT_PASSWORD: "Mật khẩu hiện tại không đúng.",
    PASSWORD_CHANGE_CONFLICT: "Tài khoản vừa thay đổi. Vui lòng đăng nhập lại.",
    VALIDATION_ERROR: "Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.",
    RATE_LIMITED: "Bạn thao tác quá nhiều lần. Vui lòng thử lại sau.",
    UNAUTHORIZED: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
    CSRF_REJECTED: "Không thể xác nhận yêu cầu. Vui lòng tải lại trang.",
  };
  return (
    (code && messages[code]) ||
    "Chưa thể kết nối. Vui lòng kiểm tra kết nối và thử lại."
  );
}
