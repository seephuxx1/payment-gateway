"use server";

import { env } from "@/config/env";
import { requireCustomer } from "@/features/auth/services/customer-session.service";
import { getMerchantSession } from "@/features/auth/services/merchant-session.service";
import { processBankEvent } from "@/features/bank-events";
import {
  cancelDepositAndNotify,
  createDeposit,
  depositMatchBy,
  getDeposit,
  getLatestPaidDeposit,
  validateDepositAmount,
} from "@/features/deposits";
import { getSlipForCustomer } from "@/features/slips/services/slip.service";
import { MAX_MEMO_LENGTH, readMemo } from "@/features/deposits/validators/deposit.validator";
import { getReceiverById } from "@/features/receivers/services/receiver.service";
import { getUser } from "@/features/users";
import { cancelWithdrawal, requestWithdrawal, WITHDRAWAL_ERROR_MESSAGE } from "@/features/withdrawals";
import { formatSatang } from "@/shared/utils/money";
import { toReceiverInfo } from "../services/wallet.service";
import type {
  CancelDepositActionResult,
  CreateDepositActionResult,
  PollDepositActionResult,
  PollTopupActionResult,
  SimulateTransferResult,
  WithdrawActionResult,
} from "../responses/wallet.response";

export async function createMyDeposit(
  amountBaht: number,
  receiverId?: number,
  memo?: string,
): Promise<CreateDepositActionResult> {
  const { user, merchant } = await requireCustomer();
  if (user.blocked_at) return { ok: false, error: "บัญชีนี้ถูกระงับการทำรายการ กรุณาติดต่อร้าน" };

  const validation = validateDepositAmount(amountBaht, {
    min: merchant.min_deposit_satang,
    max: merchant.max_deposit_satang,
  });
  if (!validation.ok) {
    return {
      ok: false,
      error:
        validation.error === "invalid_amount"
          ? "กรุณากรอกจำนวนเงินเป็นบาทเต็ม"
          : `ฝากได้ ${formatSatang(merchant.min_deposit_satang)} – ${formatSatang(merchant.max_deposit_satang)} บาท`,
    };
  }

  const note = readMemo(memo);
  if (note === "invalid") return { ok: false, error: `บันทึกช่วยจำต้องไม่เกิน ${MAX_MEMO_LENGTH} ตัวอักษร` };

  const result = await createDeposit(merchant.id, user.id, validation.baseSatang, {
    externalRef: null,
    callbackUrl: null,
    receiverId: receiverId ?? null,
    memo: note,
  });
  if (!result.ok) {
    return {
      ok: false,
      error:
        result.error === "receiver_not_configured"
          ? "ระบบยังไม่พร้อมรับฝากเงิน กรุณาติดต่อผู้ดูแล"
          : result.error === "customer_blocked"
            ? "บัญชีนี้ถูกระงับการทำรายการ กรุณาติดต่อร้าน"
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
      receiver: toReceiverInfo(result.receiver),
    },
  };
}

export async function pollMyDeposit(depositId: number): Promise<PollDepositActionResult> {
  const { user: customer, merchant } = await requireCustomer();
  const deposit = await getDeposit(merchant.id, depositId);
  if (!deposit || deposit.user_id !== customer.id) return { ok: false };
  const user = await getUser(merchant.id, customer.id);
  const slip = deposit.status === "paid" ? await getSlipForCustomer(merchant.id, customer.id, deposit.id) : null;
  return { ok: true, status: deposit.status, balanceSatang: user?.balance_satang ?? 0, slip };
}

export async function cancelMyDeposit(depositId: number): Promise<CancelDepositActionResult> {
  const { user, merchant } = await requireCustomer();
  const result = await cancelDepositAndNotify(
    merchant.id,
    depositId,
    { type: "customer", id: user.id, name: `${user.first_name} ${user.last_name}` },
    user.id,
  );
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
  if (env.isProduction || (await getMerchantSession())?.id !== merchant.id) return { message: "ไม่อนุญาต" };

  const deposit = await getDeposit(merchant.id, depositId);
  const receiver = deposit?.receiver_id ? await getReceiverById(merchant.id, deposit.receiver_id) : null;
  if (!deposit || deposit.user_id !== customer.id || !receiver) return { message: "ไม่พบรายการ" };

  const text = `บัญชีหลัก(xxx-x-x${receiver.accountNo.slice(5, 9)}-x) ฝาก/รับเงิน ${formatSatang(deposit.amount_satang)} บาท (รับโอนเงิน)`;
  const sender = {
    name: `${customer.first_name} ${customer.last_name}`,
    bank: customer.bank,
    accountMask: `XX${customer.account_no.slice(-4)}`,
  };
  const result = await processBankEvent(merchant.id, receiver.id, {
    eventId: `sim-${Date.now()}-${depositId}`,
    text,
    sender,
  });
  return { message: result.result };
}

export async function pollMyTopup(): Promise<PollTopupActionResult> {
  const { user: customer, merchant } = await requireCustomer();
  const [user, latest] = await Promise.all([
    getUser(merchant.id, customer.id),
    getLatestPaidDeposit(merchant.id, customer.id),
  ]);
  if (!user) return { ok: false };
  const slip = latest ? await getSlipForCustomer(merchant.id, customer.id, latest.id) : null;
  return {
    ok: true,
    balanceSatang: user.balance_satang,
    latest: latest
      ? { id: latest.id, amountSatang: latest.amount_satang, paidAt: latest.paid_at ?? Date.now(), slip }
      : null,
  };
}

export async function requestMyWithdrawal(amountBaht: number): Promise<WithdrawActionResult> {
  const { user, merchant } = await requireCustomer();
  if (!Number.isInteger(amountBaht) || amountBaht <= 0) return { ok: false, error: "กรุณากรอกจำนวนเงินเป็นบาทเต็ม" };

  const result = await requestWithdrawal(merchant, user.id, amountBaht * 100, {
    type: "customer",
    id: user.id,
    name: `${user.first_name} ${user.last_name}`,
  });
  if (result.ok) return { ok: true };
  return { ok: false, error: WITHDRAWAL_ERROR_MESSAGE[result.error] ?? "ถอนไม่สำเร็จ" };
}

export async function cancelMyWithdrawal(withdrawalId: number): Promise<WithdrawActionResult> {
  const { user, merchant } = await requireCustomer();
  const result = await cancelWithdrawal(
    merchant.id,
    withdrawalId,
    { type: "customer", id: user.id, name: `${user.first_name} ${user.last_name}` },
    user.id,
  );
  if (result.ok) return { ok: true };
  return { ok: false, error: WITHDRAWAL_ERROR_MESSAGE[result.error] ?? "ยกเลิกไม่สำเร็จ" };
}
