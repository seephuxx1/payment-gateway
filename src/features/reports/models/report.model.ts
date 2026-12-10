export type RangeKey = "today" | "yesterday" | "7d" | "30d" | "month" | "lastmonth" | "custom";

export interface ReportRange {
  key: RangeKey;
  /** Start of the first day, inclusive (ms). */
  from: number;
  /** Start of the day after the last one, exclusive (ms). */
  to: number;
  label: string;
}

/** Money facts of one period. Everything is in satang. */
export interface PeriodTotals {
  depositCount: number;
  deposits: number;
  platformFees: number;
  withdrawalCount: number;
  withdrawalsGross: number;
  withdrawalsNet: number;
  withdrawalFees: number;
  creditRemoved: number;
  creditGiven: number;
}

export interface DayRow extends PeriodTotals {
  day: string;
}

export interface Breakdown {
  label: string;
  count: number;
  amount: number;
}

export interface PersonRow {
  userId: number;
  name: string;
  count: number;
  amount: number;
}

export interface Report {
  range: ReportRange;
  totals: PeriodTotals;
  previous: PeriodTotals;
  days: DayRow[];
  deposits: {
    created: number;
    paid: number;
    expired: number;
    cancelled: number;
    waiting: number;
    avgSatang: number;
    maxSatang: number;
    avgMinutesToPay: number | null;
    byMethod: Breakdown[];
    byReceiver: Breakdown[];
    byHour: { hour: number; count: number; amount: number }[];
  };
  withdrawals: {
    requested: number;
    requestedSatang: number;
    byStatus: { status: string; count: number; amount: number }[];
    paidAuto: number;
    paidManual: number;
    avgMinutesToDecide: number | null;
    avgMinutesToPay: number | null;
  };
  customers: {
    newCustomers: number;
    activeDepositors: number;
    topDepositors: PersonRow[];
    topWithdrawers: PersonRow[];
    netOutflow: PersonRow[];
  };
  now: {
    liabilitySatang: number;
    customers: number;
    openWithdrawals: number;
    openWithdrawalsSatang: number;
    unmatchedCount: number;
    unmatchedSatang: number;
  };
}
