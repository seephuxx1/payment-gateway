export interface LoginRequest {
  slug: string;
  username: string;
  password: string;
}

export interface SignupRequest {
  slug: string;
  firstName: string;
  lastName: string;
  username: string;
  password: string;
  confirmPassword: string;
  bank: string;
  accountNo: string;
}
