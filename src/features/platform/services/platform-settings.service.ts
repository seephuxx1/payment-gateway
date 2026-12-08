import { query } from "@/shared/db";

const APPROVAL_KEY = "merchant_approval";

async function getPlatformSetting(key: string): Promise<string | null> {
  const { rows } = await query<{ value: string }>("SELECT value FROM platform_settings WHERE key = $1", [key]);
  return rows[0]?.value ?? null;
}

async function setPlatformSetting(key: string, value: string): Promise<void> {
  await query(
    `INSERT INTO platform_settings (key, value) VALUES ($1, $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [key, value],
  );
}

export async function isMerchantApprovalRequired(): Promise<boolean> {
  return (await getPlatformSetting(APPROVAL_KEY)) === "on";
}

export const setMerchantApprovalRequired = (required: boolean) =>
  setPlatformSetting(APPROVAL_KEY, required ? "on" : "off");
