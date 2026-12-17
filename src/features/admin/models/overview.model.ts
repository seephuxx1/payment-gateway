import type { BankEventRow } from "@/features/bank-events/models/bank-event.model";

export type VolumeRange = "24h" | "7d" | "30d";

export interface VolumePoint {
  label: string;
  startMs: number;
  totalSatang: number;
  count: number;
}

export interface Overview {
  now: number;
  customers: number;
  totalBalanceSatang: number;
  today: { satang: number; count: number };
  yesterdaySatang: number;
  month: { satang: number; count: number };
  withdrawnToday: { satang: number; count: number };
  pending: number;
  unmatched: number;
  autoMatchRate: number | null;
  attentionEvents: BankEventRow[];
  volume: { range: VolumeRange; points: VolumePoint[]; totalSatang: number; count: number };
  hourly: VolumePoint[];
}
