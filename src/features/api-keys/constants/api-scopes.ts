export const API_KEY_SCOPES = [
  { key: "users:read", label: "อ่านข้อมูลผู้ใช้และเครดิต" },
  { key: "users:write", label: "สร้างผู้ใช้" },
  { key: "deposits:read", label: "อ่านรายการฝาก" },
  { key: "deposits:write", label: "สร้างและยกเลิกรายการฝาก" },
  { key: "withdrawals:read", label: "อ่านคำขอถอน" },
  { key: "withdrawals:write", label: "สร้างและยกเลิกคำขอถอน" },
  { key: "bank:ingest", label: "ส่งข้อความธนาคารเข้า webhook" },
] as const;

export type ApiScope = (typeof API_KEY_SCOPES)[number]["key"];

export const ALL_API_SCOPES: ApiScope[] = API_KEY_SCOPES.map((scope) => scope.key);
