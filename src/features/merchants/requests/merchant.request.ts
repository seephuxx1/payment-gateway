export interface RegisterMerchantRequest {
  name: string;
  slug: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface UpdateMerchantNameRequest {
  name: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}
