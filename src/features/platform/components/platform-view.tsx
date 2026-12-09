import { platformLogout } from "@/features/auth/actions/platform-auth.actions";
import { requirePlatformAdmin } from "@/features/auth/services/platform-session.service";
import { Badge, Card, PageTitle } from "@/shared/ui/panel";
import { ConfirmForm } from "@/shared/ui/confirm-form";
import { btnGhost, btnPrimary, inputCls } from "@/shared/ui/styles";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import {
  createAgentAction,
  setApprovalRequiredAction,
  setMerchantStatusAction,
  toggleAgentAction,
  updateMerchantTermsAction,
} from "../actions/platform.actions";
import { listAgents } from "../services/agent.service";
import { listMerchantSummaries } from "../../merchants/services/merchant.service";
import { isMerchantApprovalRequired } from "../services/platform-settings.service";

const STATUS = {
  active: { tone: "green", label: "ใช้งาน" },
  pending: { tone: "amber", label: "รออนุมัติ" },
  suspended: { tone: "rose", label: "ระงับ" },
  rejected: { tone: "slate", label: "ไม่อนุมัติ" },
} as const;

const miniInput = `${inputCls} h-9 text-xs`;

function StatusButton({ id, status, label, danger }: { id: number; status: string; label: string; danger?: boolean }) {
  const fields = (
    <>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button
        type="submit"
        className={`rounded-lg px-2.5 py-1.5 text-xs transition hover:bg-black/[0.06] ${danger ? "text-rose-500" : "text-black/60 hover:text-ink"}`}
      >
        {label}
      </button>
    </>
  );
  if (!danger) return <form action={setMerchantStatusAction}>{fields}</form>;
  return (
    <ConfirmForm
      action={setMerchantStatusAction}
      dialog={{
        title: `${label}?`,
        message: status === "suspended" ? "ร้านจะเรียก API และเข้าหลังบ้านไม่ได้จนกว่าจะเปิดใช้งานใหม่" : "ร้านจะไม่ได้รับอนุมัติให้ใช้งาน",
        confirmLabel: label,
        tone: "danger",
      }}
    >
      {fields}
    </ConfirmForm>
  );
}

export async function PlatformView() {
  await requirePlatformAdmin();
  const [merchants, agents, approvalRequired] = await Promise.all([
    listMerchantSummaries(),
    listAgents(),
    isMerchantApprovalRequired(),
  ]);
  const totalPaid = merchants.reduce((sum, m) => sum + m.paid_sum, 0);
  const totalFee = merchants.reduce((sum, m) => sum + m.fee_sum, 0);
  const pending = merchants.filter((m) => m.status === "pending");

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-5 py-10">
      <PageTitle
        title="แพลตฟอร์ม"
        actions={
          <form action={platformLogout}>
            <button type="submit" className={`${btnGhost} h-9`}>
              ออกจากระบบ
            </button>
          </form>
        }
        subtitle={`${merchants.length} ร้าน · ยอดรับรวม ฿${formatBaht(totalPaid)} · ค่าบริการสะสม ฿${formatBaht(totalFee)}`}
      />

      <Card title="การสมัครร้านค้า">
        <form
          action={setApprovalRequiredAction}
          className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
        >
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              name="required"
              defaultChecked={approvalRequired}
              className="h-4 w-4 shrink-0 accent-sky-500"
            />
            ร้านที่สมัครใหม่ต้องรอแอดมินอนุมัติก่อนใช้งาน
          </label>
          <button type="submit" className={`${btnGhost} h-9`}>
            บันทึก
          </button>
        </form>
      </Card>

      {pending.length > 0 && (
        <Card title={`รออนุมัติ (${pending.length})`}>
          <ul className="divide-y divide-black/[0.06]">
            {pending.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm">
                <div>
                  <div className="font-medium">{m.name}</div>
                  <div className="text-xs text-black/40">
                    {m.email} · สมัคร {formatDateTime(m.created_at)}
                  </div>
                </div>
                <div className="flex gap-1">
                  <StatusButton id={m.id} status="active" label="อนุมัติ" />
                  <StatusButton id={m.id} status="rejected" label="ปฏิเสธ" danger />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="ร้านค้าทั้งหมด">
        <div className="divide-y divide-black/[0.06]">
          {merchants.map((m) => {
            const status = STATUS[m.status];
            return (
              <details key={m.id} className="group">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-6 gap-y-1 px-5 py-3.5 text-sm hover:bg-black/[0.03]">
                  <div className="min-w-[200px] flex-1">
                    <div className="font-medium">{m.name}</div>
                    <div className="text-xs text-black/40">{m.email}</div>
                  </div>
                  <div className="num w-24 text-right text-black/60">{m.customers} ลูกค้า</div>
                  <div className="num w-36 text-right">
                    ฿{formatBaht(m.paid_sum)}
                    <div className="text-xs text-black/40">{m.paid_count} รายการ</div>
                  </div>
                  <div className="w-28 text-xs text-black/50">
                    {m.receiver_count} บัญชี ·{" "}
                    {m.line_bad_count > 0 ? (
                      <span className="text-rose-500">เชื่อมต่อผิดปกติ {m.line_bad_count}</span>
                    ) : (
                      `เชื่อมต่อ ${m.line_ok_count}`
                    )}
                  </div>
                  <Badge tone={status.tone}>{status.label}</Badge>
                </summary>
                <div className="space-y-4 bg-black/[0.02] px-5 py-4">
                  <form action={updateMerchantTermsAction} className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    <input type="hidden" name="id" value={m.id} />
                    <label className="text-[11px] text-black/50">
                      ค่าบริการ (%)
                      <input
                        name="feePercent"
                        defaultValue={m.fee_bps / 100}
                        inputMode="decimal"
                        className={miniInput}
                      />
                    </label>
                    <label className="text-[11px] text-black/50">
                      ค่าบริการคงที่ (฿)
                      <input
                        name="feeFixed"
                        defaultValue={m.fee_fixed_satang / 100}
                        inputMode="decimal"
                        className={miniInput}
                      />
                    </label>
                    <label className="text-[11px] text-black/50">
                      ฝากขั้นต่ำ (฿)
                      <input
                        name="min"
                        defaultValue={m.min_deposit_satang / 100}
                        inputMode="decimal"
                        className={miniInput}
                      />
                    </label>
                    <label className="text-[11px] text-black/50">
                      ฝากสูงสุด (฿)
                      <input
                        name="max"
                        defaultValue={m.max_deposit_satang / 100}
                        inputMode="decimal"
                        className={miniInput}
                      />
                    </label>
                    <label className="text-[11px] text-black/50">
                      ตัวแทน
                      <select name="agentId" defaultValue={m.agent_id ?? ""} className={miniInput}>
                        <option value="">ไม่มี</option>
                        {agents.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="flex items-end">
                      <button type="submit" className={`${btnPrimary} h-9 text-xs`}>
                        บันทึกเงื่อนไข
                      </button>
                    </div>
                  </form>
                  <div className="flex gap-1">
                    {m.status === "active" ? (
                      <StatusButton id={m.id} status="suspended" label="ระงับร้าน" danger />
                    ) : (
                      <StatusButton id={m.id} status="active" label="เปิดใช้งาน" />
                    )}
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      </Card>

      <Card title="ตัวแทน (Agent)">
        <div className="space-y-4 px-5 py-4">
          <form action={createAgentAction} className="grid gap-2 sm:grid-cols-5">
            <input name="name" placeholder="ชื่อตัวแทน" required className={miniInput} />
            <input name="email" placeholder="อีเมล" className={miniInput} />
            <input name="code" placeholder="รหัส เช่น ag01" required className={miniInput} />
            <input name="commissionPercent" placeholder="ค่าคอม %" inputMode="decimal" className={miniInput} />
            <button type="submit" className={`${btnPrimary} h-9 text-xs`}>
              เพิ่มตัวแทน
            </button>
          </form>
          {agents.length === 0 ? (
            <p className="py-4 text-center text-sm text-black/35">ยังไม่มีตัวแทน</p>
          ) : (
            <ul className="divide-y divide-black/[0.06] rounded-xl ring-1 ring-black/[0.06]">
              {agents.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                  <div>
                    <span className="font-medium">{a.name}</span>{" "}
                    <code className="font-mono text-xs text-black/40">{a.code}</code>
                    <div className="text-xs text-black/40">
                      {a.merchants} ร้าน · ค่าคอม {a.commission_bps / 100}% · ค่าคอมสะสม ฿
                      {formatBaht(Math.floor((a.fee_sum * a.commission_bps) / 10000))}
                    </div>
                  </div>
                  <form action={toggleAgentAction}>
                    <input type="hidden" name="id" value={a.id} />
                    <input type="hidden" name="active" value={a.active ? "0" : "1"} />
                    <button type="submit" className="text-xs text-black/50 hover:text-ink">
                      {a.active ? "ปิดใช้งาน" : "เปิดใช้งาน"}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
    </div>
  );
}
