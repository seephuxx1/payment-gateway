export interface LineSession {
  accessToken: string;
  lct: string;
  hmac: string;
  chatId: string;
  body: string;
  origin?: string;
  userAgent?: string;
  chromeVersion?: string;
}

export type LineConnectionState = "ok" | "auth_error" | "error";

export interface LineStatus {
  state: LineConnectionState;
  message?: string;
  lastPollAt: number;
  lastDepositAt?: number;
  startedAt?: number;
  build?: string;
  updatedAt?: number;
}

export interface LineMessage {
  id: string;
  from?: string;
  createdTime?: string | number;
  contentMetadata?: { FLEX_JSON?: string; ALT_TEXT?: string };
}

export type LineCurlParseResult = { session: LineSession } | { error: string };
