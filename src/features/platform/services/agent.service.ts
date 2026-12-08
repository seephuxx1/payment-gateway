import { query } from "@/shared/db";

export interface AgentSummary {
  id: number;
  name: string;
  email: string;
  code: string;
  commission_bps: number;
  active: boolean;
  merchants: number;
  fee_sum: number;
}

export async function listAgents(): Promise<AgentSummary[]> {
  const { rows } = await query<AgentSummary>(
    `SELECT a.id, a.name, a.email, a.code, a.commission_bps, a.active,
            (SELECT count(*) FROM merchants m WHERE m.agent_id = a.id) AS merchants,
            (SELECT COALESCE(sum(d.platform_fee_satang), 0)::bigint FROM deposits d
               JOIN merchants m ON m.id = d.merchant_id
              WHERE m.agent_id = a.id AND d.status = 'paid') AS fee_sum
     FROM agents a ORDER BY a.id`,
  );
  return rows;
}

export async function createAgent(input: {
  name: string;
  email: string;
  code: string;
  commissionBps: number;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await query("INSERT INTO agents (name, email, code, commission_bps, created_at) VALUES ($1,$2,$3,$4,$5)", [
      input.name,
      input.email,
      input.code,
      input.commissionBps,
      Date.now(),
    ]);
    return { ok: true };
  } catch (error) {
    if ((error as { code?: string }).code === "23505") return { ok: false, error: "รหัสตัวแทนนี้ถูกใช้แล้ว" };
    throw error;
  }
}

export async function setAgentActive(id: number, active: boolean): Promise<void> {
  await query("UPDATE agents SET active = $1 WHERE id = $2", [active, id]);
}

export async function assignMerchantAgent(merchantId: number, agentId: number | null): Promise<void> {
  await query("UPDATE merchants SET agent_id = $1 WHERE id = $2", [agentId, merchantId]);
}

export async function updateMerchantTerms(
  merchantId: number,
  terms: { feeBps: number; feeFixedSatang: number; minDepositSatang: number; maxDepositSatang: number },
): Promise<void> {
  await query(
    `UPDATE merchants SET fee_bps = $1, fee_fixed_satang = $2, min_deposit_satang = $3, max_deposit_satang = $4
     WHERE id = $5`,
    [terms.feeBps, terms.feeFixedSatang, terms.minDepositSatang, terms.maxDepositSatang, merchantId],
  );
}
