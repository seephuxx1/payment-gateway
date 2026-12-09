export type RiskStatus = "pass" | "info" | "warn" | "fail";
export type RiskLevel = "low" | "medium" | "high";

export interface RiskCheck {
  key: string;
  label: string;
  status: RiskStatus;
  detail: string;
}

export interface CustomerFootprint {
  accountAgeMs: number;
  depositCount: number;
  depositSatang: number;
  adjustmentSatang: number;
  withdrawnSatang: number;
  paidWithdrawalCount: number;
  withdrawalsLast24h: number;
  balanceSatang: number;
  lastDepositAt: number | null;
}

export interface WithdrawalRisk {
  level: RiskLevel;
  score: number;
  checks: RiskCheck[];
  footprint: CustomerFootprint;
}
