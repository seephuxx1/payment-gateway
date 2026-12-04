export type {
  CreateDepositError,
  CreateDepositResult,
  DepositRow,
  DepositStatus,
  DepositWithUser,
} from "./models/deposit.model";
export type { CreateDepositBody } from "./requests/create-deposit.request";
export { toCreatedDepositResponse, toDepositStatusResponse } from "./responses/deposit.response";
export type { CreatedDepositResponse, DepositStatusResponse } from "./responses/deposit.response";
export { createDeposit, getActiveDeposit, getDeposit, listUserDeposits } from "./services/deposit.service";
export { validateDepositAmount } from "./validators/deposit.validator";
