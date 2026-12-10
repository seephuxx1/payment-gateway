export const DEPOSIT_TTL_MS = 15 * 60 * 1000;
export const MIN_DEPOSIT_SATANG = 1_000;
export const MAX_DEPOSIT_SATANG = 5_000_000;
export const MAX_DEPOSIT_SLOT_OFFSET = 99;

export const SENDER_MATCH_BANKS: readonly string[] = ["KTB", "SCB"];
export const TESTED_RECEIVER_BANKS: readonly string[] = ["KBANK", "SCB", "KTB"];
export const DIRECT_MATCH_KEY = "direct";

export const MONEY_LOCK_ID = 727002;
export const SCHEMA_LOCK_ID = 727001;

export const BANGKOK_OFFSET_MS = 7 * 3600 * 1000;
export const DAY_MS = 86400 * 1000;

export const HISTORY_ROW_LIMIT = 5;

export const ADMIN_COOKIE_NAME = "admin_session";
export const ADMIN_SESSION_TTL_MS = 7 * 24 * 3600 * 1000;
export const MERCHANT_COOKIE_NAME = "member_session";
export const MERCHANT_SESSION_TTL_MS = 7 * 24 * 3600 * 1000;
export const CUSTOMER_COOKIE_NAME = "customer_session";
export const CUSTOMER_SESSION_TTL_MS = 30 * 24 * 3600 * 1000;

export const LOGIN_MAX_FAILS = 5;
export const LOGIN_LOCK_MS = 10 * 60 * 1000;

export const LINE_POLL_INTERVAL_MS = 5_000;
export const LINE_ERROR_INTERVAL_MS = 15_000;
export const LINE_AUTH_ERROR_INTERVAL_MS = 30_000;
export const LINE_LOOKBACK_MS = 30 * 60_000;
/** After a restart, resume from the last handled message, but never look back further than this. */
export const LINE_CATCH_UP_MAX_MS = 3 * 86_400_000;
export const LINE_STATUS_WRITE_MS = 30_000;
export const LINE_SCHEDULER_TICK_MS = 2_000;
export const LINE_MAX_CONCURRENCY = 5;
export const LINE_START_JITTER_MS = 5_000;
export const LINE_REQUEST_TIMEOUT_MS = 15_000;
export const LINE_DEFAULT_GATEWAY_URL =
  "https://line-chrome-gw.line-apps.com/api/talk/thrift/Talk/TalkService/getRecentMessagesV2";
export const LINE_DEFAULT_ORIGIN = "chrome-extension://ophjlpahpchlmihnnnihgmmeilfjmjjc";
export const LINE_DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36";
export const LINE_DEFAULT_CHROME_VERSION = "3.7.2";
export const LINE_EXPIRY_WARNING_DAYS = 2;
export const LINE_POLLER_BUILD = "multi-merchant-1";
export const LINE_POLLER_GRACE_MS = 60_000;
export const LINE_POLLER_SILENT_MS = 120_000;

export const API_KEY_PREFIX = "pgk_";
export const API_KEY_LAST_USED_WRITE_MS = 60_000;
export const MAX_API_KEYS_PER_MERCHANT = 10;
export const API_RATE_LIMIT_PER_MINUTE = 240;
export const LEGACY_MERCHANT = { name: "ร้านหลัก", slug: "main", email: "owner@payment-gateway.local" } as const;

export const ROUTES = {
  home: "/",
  admin: "/admin",
  adminLogin: "/admin/login",
  adminSettings: "/admin/settings",
  adminApiKeys: "/admin/api-keys",
  adminPayments: "/admin/payments",
  adminAccounts: "/admin/accounts",
  adminReview: "/admin/review",
  adminCustomers: "/admin/customers",
  adminWithdrawals: "/admin/withdrawals",
  adminWallet: "/admin/wallet",
  adminTeam: "/admin/team",
  adminAudit: "/admin/audit",
  adminWebhooks: "/admin/webhooks",
  adminBilling: "/admin/billing",
  adminReports: "/admin/reports",
  docs: "/admin/docs",
  platform: "/platform",
  platformLogin: "/platform/login",
} as const;

export const shopRoutes = (slug: string) => ({
  login: `/s/${slug}/login`,
  register: `/s/${slug}/register`,
  wallet: `/s/${slug}/wallet`,
});

/**
 * The customer pages (/s/<shop>/…) are a test bench for now: only a signed-in member of that shop can open them and
 * the customer login, sign-up and wallet actions refuse everyone else. Real customers reach the shop through its own
 * website and the API. Set to false to open the pages to the public.
 */
export const CUSTOMER_PORTAL_TEST_ONLY = true;
