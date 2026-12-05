export const DEPOSIT_TTL_MS = 15 * 60 * 1000;
export const MIN_DEPOSIT_SATANG = 1_000;
export const MAX_DEPOSIT_SATANG = 5_000_000;
export const MAX_DEPOSIT_SLOT_OFFSET = 99;

export const SENDER_MATCH_BANKS: readonly string[] = ["KTB", "SCB"];
export const TESTED_RECEIVER_BANKS: readonly string[] = ["KBANK", "SCB", "KTB"];
export const DIRECT_MATCH_KEY = "direct";

export const MONEY_LOCK_ID = 727002;
export const SCHEMA_LOCK_ID = 727001;

export const CALLBACK_INTERVAL_MS = 15_000;
export const CALLBACK_CLAIM_MS = 60_000;
export const CALLBACK_BATCH_SIZE = 20;
export const CALLBACK_MAX_ATTEMPTS = 8;
export const CALLBACK_REQUEST_TIMEOUT_MS = 10_000;

export const BANGKOK_OFFSET_MS = 7 * 3600 * 1000;
export const DAY_MS = 86400 * 1000;

export const OVERVIEW_ROW_LIMIT = 10;
export const HISTORY_ROW_LIMIT = 5;

export const ADMIN_COOKIE_NAME = "admin_session";
export const ADMIN_SESSION_TTL_MS = 7 * 24 * 3600 * 1000;
export const CUSTOMER_COOKIE_NAME = "customer_session";
export const CUSTOMER_SESSION_TTL_MS = 30 * 24 * 3600 * 1000;

export const LOGIN_MAX_FAILS = 5;
export const LOGIN_LOCK_MS = 10 * 60 * 1000;

export const LINE_POLL_INTERVAL_MS = 5_000;
export const LINE_IDLE_INTERVAL_MS = 10_000;
export const LINE_ERROR_INTERVAL_MS = 15_000;
export const LINE_AUTH_ERROR_INTERVAL_MS = 30_000;
export const LINE_LOOKBACK_MS = 30 * 60_000;
export const LINE_STATUS_WRITE_MS = 30_000;
export const LINE_REQUEST_TIMEOUT_MS = 15_000;
export const LINE_DEFAULT_GATEWAY_URL =
  "https://line-chrome-gw.line-apps.com/api/talk/thrift/Talk/TalkService/getRecentMessagesV2";
export const LINE_DEFAULT_ORIGIN = "chrome-extension://ophjlpahpchlmihnnnihgmmeilfjmjjc";
export const LINE_DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36";
export const LINE_DEFAULT_CHROME_VERSION = "3.7.2";
export const LINE_EXPIRY_WARNING_DAYS = 2;
export const LINE_POLLER_BUILD = "direct-credit-3";

export const ROUTES = {
  home: "/",
  login: "/login",
  register: "/register",
  wallet: "/wallet",
  admin: "/admin",
  adminLogin: "/admin/login",
  adminSettings: "/admin/settings",
  docs: "/admin/docs",
} as const;
