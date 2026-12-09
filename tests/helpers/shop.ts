import { createApiKey } from "@/features/api-keys/services/api-key.service";
import { createMerchant } from "@/features/merchants";
import { createReceiver } from "@/features/receivers/services/receiver.service";
import { query } from "@/shared/db";

export interface TestShop {
  id: number;
  slug: string;
  receiverId: number;
  accountNo: string;
  key: string;
  readOnlyKey: string;
  webhookSecret: string;
}

/** An active shop with one KBANK receiver, a full-access API key and a read-only key. */
export async function createShop(slug: string, accountNo: string): Promise<TestShop> {
  const created = await createMerchant({ name: slug, slug, email: `${slug}@test.local`, password: "pass12345" });
  if (!created.ok) throw new Error(`cannot create shop ${slug}: ${created.error}`);
  const id = created.merchant.id;
  await query("UPDATE merchants SET status = 'active' WHERE id = $1", [id]);
  const receiver = await createReceiver(id, { label: "main", bank: "KBANK", accountNo, accountName: "SHOP" });
  if (!receiver.ok) throw new Error("cannot create receiver");
  const full = await createApiKey(id, "full");
  const readOnly = await createApiKey(id, "read-only", ["users:read", "deposits:read"]);
  if (!full.ok || !readOnly.ok) throw new Error("cannot create api keys");
  return {
    id,
    slug,
    receiverId: receiver.receiver.id,
    accountNo,
    key: full.key,
    readOnlyKey: readOnly.key,
    webhookSecret: created.merchant.webhook_secret,
  };
}
