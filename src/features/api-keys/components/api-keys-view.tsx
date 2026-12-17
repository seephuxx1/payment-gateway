import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { Card, PageTitle } from "@/shared/ui/panel";
import { rotateWebhookSecretAction } from "../actions/api-key.actions";
import { listApiKeys } from "../services/api-key.service";
import { ApiKeyManager, WebhookSecret } from "./api-key-manager";

export async function ApiKeysView() {
  const { merchant } = await requireAccess("developers.manage");
  const keys = await listApiKeys(merchant.id);

  return (
    <>
      <PageTitle title="API Key" subtitle="ใช้ key นี้เรียก API จากเซิร์ฟเวอร์ของคุณ ไม่มี key ที่ระบบออกให้จะเรียกไม่ได้" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card title="API key ของร้าน">
          <ApiKeyManager
            keys={keys.map((key) => ({
              id: key.id,
              label: key.label,
              prefix: key.prefix,
              createdAt: key.created_at,
              lastUsedAt: key.last_used_at,
              revokedAt: key.revoked_at,
              scopes: key.scopes ?? [],
              allowedIps: key.allowed_ips ?? [],
              lastIp: key.last_ip,
              blockedIp: key.blocked_ip,
              blockedCount: key.blocked_count,
              blockedAt: key.blocked_at,
            }))}
          />
        </Card>
        <Card title="Webhook secret">
          <WebhookSecret secret={merchant.webhook_secret} rotate={rotateWebhookSecretAction} />
        </Card>
      </div>
    </>
  );
}
