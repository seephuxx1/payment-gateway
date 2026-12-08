"use server";

import { MAX_DEPOSIT_SATANG, MIN_DEPOSIT_SATANG } from "@/config/constants";
import { env } from "@/config/env";
import { requireCustomer } from "@/features/auth/services/customer-session.service";
import { getMerchantSession } from "@/features/auth/services/merchant-session.service";
import { processBankEvent } from "@/features/bank-events";
import {
  cancelDeposit,
  createDeposit,
  depositMatchBy,
  getDeposit,
  getLatestPaidDeposit,
  validateDepositAmount,
} from "@/features/deposits";
import { getReceiver } from "@/features/settings/services/receiver.service";
import { getUser } from "@/features/users";
import { formatSatang } from "@/shared/utils/money";
import type {
  CancelDepositActionResult,
  CreateDepositActionResult,
  PollDepositActionResult,
  PollTopupActionResult,
  SimulateTransferResult,
} from "../responses/wallet.response";

export async function createMyDeposit(amountBaht: number): Promise<CreateDepositActionResult> {
  const { user: customer, merchant } = await requireCustomer();
  const userId = customer.id;

  const validation = validateDepositAmount(amountBaht);
  if (!validation.ok) {
    return {
      ok: false,
      error:
        validation.error === "invalid_amount"
          ? "กรุณากรอกจำนวนเงินเป็นบาทเต็ม"
          : `ฝากได้ ${formatSatang(MIN_DEPOSIT_SATANG)} – ${formatSatang(MAX_DEPOSIT_SATANG)} บาท`,
    };
  }

  const result = await createDeposit(merchant.id, userId, validation.baseSatang);
  if (!result.ok) {
    return {
      ok: false,
      error:
        result.error === "receiver_not_configured"
          ? "ระบบยังไม่พร้อมรับฝากเงิน กรุณาติดต่อผู้ดูแล"
          : "ตอนนี้มีรายการฝากยอดนี้เยอะเกินไป ลองใหม่ภายหลัง",
    };
  }
  return {
    ok: true,
    deposit: {
      id: result.deposit.id,
      payAmountSatang: result.deposit.amount_satang,
      expiresAt: result.deposit.expires_at,
      matchBy: depositMatchBy(result.deposit),
    },
  };
}

export async function pollMyDeposit(depositId: number): Promise<PollDepositActionResult> {
  const { user: customer, merchant } = await requireCustomer();
  const userId = customer.id;
  const deposit = await getDeposit(merchant.id, depositId);
  if (!deposit || deposit.user_id !== userId) return { ok: false };
  const user = await getUser(merchant.id, userId);
  return { ok: true, status: deposit.status, balanceSatang: user?.balance_satang ?? 0 };
}

export async function cancelMyDeposit(depositId: number): Promise<CancelDepositActionResult> {
  const { user: customer, merchant } = await requireCustomer();
  const userId = customer.id;
  const result = await cancelDeposit(merchant.id, depositId, userId);
  if (result.ok) return { ok: true };

  const messages = {
    not_found: "ไม่พบรายการนี้",
    already_paid: "รายการนี้ได้รับเงินแล้ว ไม่สามารถยกเลิกได้",
    not_cancellable: "รายการนี้สิ้นสุดแล้ว ไม่สามารถยกเลิกได้",
  } as const;
  return { ok: false, error: messages[result.error] };
}

export async function simulateMyTransfer(depositId: number): Promise<SimulateTransferResult> {
  const { user: customer, merchant } = await requireCustomer();
  const userId = customer.id;
  if (env.isProduction || (await getMerchantSession())?.id !== merchant.id) return { message: "ไม่อนุญาต" };

  const deposit = await getDeposit(merchant.id, depositId);
  const receiver = await getReceiver(merchant.id);
  if (!deposit || deposit.user_id !== userId || !receiver) return { message: "ไม่พบรายการ" };

  const text = `บัญชีหลัก(xxx-x-x${receiver.accountNo.slice(5, 9)}-x) ฝาก/รับเงิน ${formatSatang(deposit.amount_satang)} บาท (รับโอนเงิน)`;
  const user = await getUser(merchant.id, userId);
  const sender = user
    ? { name: `${user.first_name} ${user.last_name}`, bank: user.bank, accountMask: `XX${user.account_no.slice(-4)}` }
    : undefined;
  const result = await processBankEvent(merchant.id, { eventId: `sim-${Date.now()}-${depositId}`, text, sender });
  return { message: result.result };
}

export async function pollMyTopup(): Promise<PollTopupActionResult> {
  const { user: customer, merchant } = await requireCustomer();
  const userId = customer.id;
  const [user, latest] = await Promise.all([getUser(merchant.id, userId), getLatestPaidDeposit(merchant.id, userId)]);
  if (!user) return { ok: false };
  return {
    ok: true,
    balanceSatang: user.balance_satang,
    latest: latest ? { id: latest.id, amountSatang: latest.amount_satang, paidAt: latest.paid_at ?? Date.now() } : null,
  };
}
