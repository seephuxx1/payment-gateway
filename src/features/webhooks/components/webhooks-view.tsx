import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { nowMs } from "@/shared/utils/clock";
import { query } from "@/shared/db";
import { PageTitle } from "@/shared/ui/panel";
import { WEBHOOK_EVENTS } from "../constants/events";
import { listDeliveries } from "../services/delivery.service";
import { listEndpoints } from "../services/endpoint.service";
import { WebhookManager } from "./webhook-manager";

export async function WebhooksView() {
  const access = await requireAccess("webhooks.manage");
  const merchantId = access.merchant.id;
  const since = nowMs() - 7 * 86_400_000;

  const [endpoints, deliveries, stats] = await Promise.all([
    listEndpoints(merchantId),
    listDeliveries(merchantId, { limit: 30 }),
    query<{ endpoint_id: number; total: number; failed: number }>(
      `SELECT endpoint_id, count(*)::int AS total, count(*) FILTER (WHERE state = 'failed')::int AS failed
       FROM webhook_deliveries WHERE merchant_id = $1 AND created_at >= $2 AND endpoint_id IS NOT NULL
       GROUP BY endpoint_id`,
      [merchantId, since],
    ),
  ]);
  const byEndpoint = new Map(stats.rows.map((row) => [row.endpoint_id, row]));

  return (
    <>
      <PageTitle
        title="Webhook"
        subtitle="ให้ระบบแจ้งเว็บของคุณเมื่อมีเหตุการณ์ เช่น ได้รับเงินฝาก หรือโอนถอนสำเร็จ แต่ละ endpoint มี secret ของตัวเองไว้ตรวจลายเซ็น"
      />
      <div className="max-w-5xl">
        <WebhookManager
          options={WEBHOOK_EVENTS.map((event) => ({
            key: event.key,
            label: event.label,
            description: event.description,
          }))}
          endpoints={endpoints.map((endpoint) => ({
            id: endpoint.id,
            url: endpoint.url,
            description: endpoint.description,
            events: endpoint.events,
            secret: endpoint.secret,
            active: endpoint.active,
            recent: {
              total: byEndpoint.get(endpoint.id)?.total ?? 0,
              failed: byEndpoint.get(endpoint.id)?.failed ?? 0,
            },
          }))}
          deliveries={deliveries.map((delivery) => ({
            id: delivery.id,
            endpointUrl: delivery.url,
            event: delivery.event,
            state: delivery.state,
            attempts: delivery.attempts,
            lastStatus: delivery.last_status,
            lastError: delivery.last_error,
            createdAt: delivery.created_at,
          }))}
        />
      </div>
    </>
  );
}
