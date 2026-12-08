export type BankEventResult =
  | { result: "duplicate" }
  | { result: "unparsed" }
  | { result: "ignored"; reason: string }
  | { result: "unmatched"; reason: string }
  | { result: "matched"; depositId: number; userId: number; creditedSatang: number }
  | { result: "withdrawal_paid"; withdrawalId: number; userId: number; netSatang: number };
