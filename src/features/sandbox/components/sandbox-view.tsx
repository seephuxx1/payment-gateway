import { headers } from "next/headers";
import { API_KEY_TEST_PREFIX } from "@/config/constants";
import {
  createTestKeyAction,
  revokeTestKeyAction,
  rotateSandboxSecretAction,
  updateTestKeyIpsAction,
} from "../actions/sandbox.actions";
import { ApiKeyManager, WebhookSecret } from "@/features/api-keys/components/api-key-manager";
import { listApiKeys } from "@/features/api-keys/services/api-key.service";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { WEBHOOK_EVENTS } from "@/features/webhooks/constants/events";
import { WebhookManager, type WebhookActionSet } from "@/features/webhooks/components/webhook-manager";
import { listDeliveries } from "@/features/webhooks/services/delivery.service";
import { listEndpoints } from "@/features/webhooks/services/endpoint.service";
import { query } from "@/shared/db";
import { Card, PageTitle } from "@/shared/ui/panel";
import { nowMs } from "@/shared/utils/clock";
import {
  deleteSandboxEndpointAction,
  retrySandboxDeliveryAction,
  rotateSandboxEndpointSecretAction,
  saveSandboxEndpointAction,
  testSandboxEndpointAction,
  toggleSandboxEndpointAction,
} from "../actions/sandbox.actions";
import { getSandbox, snapshot } from "../services/sandbox.service";
import { EnableSandbox } from "./enable-sandbox";
import { SampleEvents } from "./sample-events";
import { SandboxData } from "./sandbox-data";

const ACTIONS: WebhookActionSet = {
  save: saveSandboxEndpointAction,
  toggle: toggleSandboxEndpointAction,
  rotate: rotateSandboxEndpointSecretAction,
  remove: deleteSandboxEndpointAction,
  test: testSandboxEndpointAction,
  retry: retrySandboxDeliveryAction,
};

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-xl bg-black/[0.05] px-4 py-3 font-mono text-xs leading-relaxed text-ink">
      {children}
    </pre>
  );
}

export async function SandboxView() {
  const access = await requireAccess("developers.manage");
  const sandbox = await getSandbox(access.merchant.id);
  const host = (await headers()).get("host") ?? "YOUR_GATEWAY_DOMAIN";
  const protocol = host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https";
  const base = `${protocol}://${host}`;

  if (!sandbox) {
    return (
      <>
        <PageTitle
          title="Sandbox"
          subtitle="โหมดทดสอบสำหรับเว็บที่เชื่อม API: ลองสร้างรายการฝาก จำลองเงินเข้า และทดสอบ webhook ได้โดยไม่ใช้เงินจริง"
        />
        <Card title="โหมดทดสอบคืออะไร">
          <div className="space-y-4 px-5 py-5 text-sm leading-relaxed text-black/70">
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                ได้ <b>test API key</b> (ขึ้นต้นด้วย <code className="font-mono">{API_KEY_TEST_PREFIX}</code>) ใช้เรียก API
                ชุดเดียวกับของจริง แต่ข้อมูลทั้งหมดแยกขาดจากร้านจริง
              </li>
              <li>จำลองว่าลูกค้าโอนเงินแล้วได้ในปุ่มเดียวหรือผ่าน API ไม่ต้องโอนเงินจริง</li>
              <li>ตั้ง webhook สำหรับทดสอบแยกต่างหาก ส่งเหตุการณ์ตัวอย่างและส่งซ้ำได้</li>
              <li>ล้างข้อมูลทดสอบได้ทุกเมื่อ ไม่กระทบยอดหรือรายงานของจริง</li>
            </ul>
            <EnableSandbox />
          </div>
        </Card>
      </>
    );
  }

  const [keys, endpoints, deliveries, data, stats] = await Promise.all([
    listApiKeys(sandbox.id),
    listEndpoints(sandbox.id),
    listDeliveries(sandbox.id, { limit: 30 }),
    snapshot(sandbox.id),
    query<{ endpoint_id: number; total: number; failed: number }>(
      `SELECT endpoint_id, count(*)::int AS total, count(*) FILTER (WHERE state = 'failed')::int AS failed
       FROM webhook_deliveries WHERE merchant_id = $1 AND created_at >= $2 AND endpoint_id IS NOT NULL
       GROUP BY endpoint_id`,
      [sandbox.id, nowMs() - 7 * 86_400_000],
    ),
  ]);
  const byEndpoint = new Map(stats.rows.map((row) => [row.endpoint_id, row]));
  const sampleKey = "pgk_test_…";

  return (
    <>
      <PageTitle title="Sandbox" subtitle="โหมดทดสอบ: ข้อมูลทั้งหมดในหน้านี้แยกจากร้านจริง ไม่มีเงินจริงเกี่ยวข้อง และไม่นับในรายงาน" />

      <div className="space-y-6">
        <Card title="เริ่มต้นใช้งาน">
          <div className="space-y-4 px-5 py-5 text-sm text-black/70">
            <ol className="list-decimal space-y-2 pl-5 leading-relaxed">
              <li>สร้าง test API key ด้านล่าง แล้วใช้แทน key จริงในเว็บ/สคริปต์ที่กำลังพัฒนา (URL เดิมของระบบนี้)</li>
              <li>สร้างผู้ใช้และรายการฝากด้วย API ตามปกติ ระบบตอบกลับเหมือนของจริงทุกอย่าง</li>
              <li>แทนที่จะโอนเงิน ให้เรียก endpoint จำลองเงินเข้า (หรือกดปุ่ม “จำลองเงินเข้า” ในหน้านี้)</li>
              <li>
                ตั้ง webhook ทดสอบและดูว่าเว็บของคุณรับ <code className="font-mono">deposit.paid</code> ได้ถูกต้อง
              </li>
            </ol>
            <Code>{`# จำลองว่าลูกค้าโอนตามยอดของรายการฝาก #12 แล้ว
curl -X POST ${base}/api/sandbox/deposits/12/pay \\
  -H "Authorization: Bearer ${sampleKey}"

# เติมเครดิตทดสอบให้ผู้ใช้ #3 (เพื่อลองถอน)
curl -X POST ${base}/api/sandbox/users/3/credit \\
  -H "Authorization: Bearer ${sampleKey}" -H "Content-Type: application/json" \\
  -d '{"amountBaht":1000}'

# สมมุติว่าทีมงานจัดการคำขอถอน #5: approve | pay | reject
curl -X POST ${base}/api/sandbox/withdrawals/5/pay \\
  -H "Authorization: Bearer ${sampleKey}"`}</Code>
            <p className="text-xs leading-relaxed text-black/45">
              endpoint ใต้ <code className="font-mono">/api/sandbox/*</code> ใช้ได้กับ test key เท่านั้น ถ้าเรียกด้วย key
              จริงจะถูกปฏิเสธ (403) ทุก webhook จากโหมดทดสอบมี <code className="font-mono">&quot;livemode&quot;: false</code>{" "}
              ในข้อความ
            </p>
          </div>
        </Card>

        <Card title="Test API key">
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
            createAction={createTestKeyAction}
            revokeAction={revokeTestKeyAction}
            updateIpsAction={updateTestKeyIpsAction}
            ipOptional
            createLabel="สร้าง test key ใหม่"
          />
        </Card>

        <Card title="Webhook secret (ทดสอบ)">
          <WebhookSecret secret={sandbox.webhook_secret} rotate={rotateSandboxSecretAction} />
        </Card>

        <Card title="ข้อมูลทดสอบ">
          <SandboxData data={data} now={nowMs()} />
        </Card>

        <Card title="Webhook ทดสอบ">
          <div className="space-y-6 px-5 py-5">
            <WebhookManager
              actions={ACTIONS}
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
            <div className="border-t border-black/[0.06] pt-5">
              <h3 className="mb-3 text-sm font-semibold">ส่งเหตุการณ์ตัวอย่าง</h3>
              <SampleEvents
                endpoints={endpoints.map((endpoint) => ({ id: endpoint.id, url: endpoint.url }))}
                events={WEBHOOK_EVENTS.map((event) => ({ key: event.key, label: event.label }))}
              />
              <p className="mt-3 text-xs leading-relaxed text-black/40">
                URL ของ webhook ต้องเป็นที่อยู่สาธารณะ ถ้าพัฒนาบนเครื่องตัวเองให้ใช้ตัวเปิดทางอุโมงค์ เช่น ngrok หรือ cloudflared
                ส่วนการส่งที่ล้มเหลวกดส่งซ้ำได้ในรายการด้านบน
              </p>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
