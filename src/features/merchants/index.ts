export type {
  ApiKeyRow,
  ChangePasswordError,
  CreateMerchantError,
  CreateMerchantResult,
  MerchantRow,
  MerchantStatus,
  MerchantSummary,
} from "./models/merchant.model";
export type {
  ChangePasswordRequest,
  RegisterMerchantRequest,
  UpdateMerchantNameRequest,
} from "./requests/merchant.request";
export { authenticateApiKey, createApiKey, listApiKeys, revokeApiKey } from "./services/api-key.service";
export {
  changeMerchantPassword,
  createMerchant,
  findMerchantByEmail,
  getMerchant,
  getMerchantBySlug,
  listActiveMerchantIds,
  listMerchantSummaries,
  rotateWebhookSecret,
  setMerchantStatus,
  updateMerchantName,
} from "./services/merchant.service";
export {
  validateChangePassword,
  validatePassword,
  validateRegisterMerchant,
  validateShopName,
} from "./validators/merchant.validator";
export { requireActiveShop } from "./services/shop.service";
