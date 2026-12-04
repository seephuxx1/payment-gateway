export interface RegisterUserBody {
  firstName?: unknown;
  lastName?: unknown;
  bank?: unknown;
  accountNo?: unknown;
}

export interface RegisterUserInput {
  firstName: string;
  lastName: string;
  bank: string;
  accountNo: string;
  username?: string;
  passwordHash?: string;
}
