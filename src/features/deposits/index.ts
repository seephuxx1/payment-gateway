export type { DepositRow, DepositStatus } from "./models/deposit.model";
export type { CreateDepositBody } from "./requests/create-deposit.request";
export { depositMatchBy, toCreatedDepositResponse, toDepositStatusResponse } from "./responses/deposit.response";
export {
  createDeposit,
  getActiveDeposit,
  getDeposit,
  getDepositByExternalRef,
  getLatestPaidDeposit,
  listUserDeposits,
} from "./services/deposit.service";
export { validateDepositAmount, validateDepositOptions } from "./validators/deposit.validator";
export { cancelDepositAndNotify } from "./services/deposit-actions.service";
export { confirmDepositManually } from "./services/deposit-manual.service";
export {
  creditFromSlip,
  detectImageType,
  getSlipImage,
  getSlipNote,
  MAX_SLIP_BYTES,
  type SlipCreditError,
} from "./services/slip-credit.service";
