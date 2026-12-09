import { emitEvent } from "@/features/webhooks";
import { isUniqueViolation, query } from "@/shared/db";
import type { RegisterUserResult, UserRow } from "../models/user.model";
import type { RegisterUserInput } from "../requests/register-user.request";

const USERNAME_CONSTRAINT = "users_merchant_username_key";

export async function registerUser(merchantId: number, input: RegisterUserInput): Promise<RegisterUserResult> {
  try {
    const { rows } = await query<UserRow>(
      `INSERT INTO users (merchant_id, first_name, last_name, bank, account_no, username, password_hash, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [
        merchantId,
        input.firstName,
        input.lastName,
        input.bank,
        input.accountNo,
        input.username ?? null,
        input.passwordHash ?? null,
        Date.now(),
      ],
    );
    const user = rows[0];
    void emitEvent(
      merchantId,
      "customer.created",
      { userId: user.id, firstName: user.first_name, lastName: user.last_name, bank: user.bank },
      { refType: "user", refId: user.id },
    ).catch(() => undefined);
    return { ok: true, user };
  } catch (error) {
    if (isUniqueViolation(error)) {
      const constraint = (error as { constraint?: string }).constraint;
      return { ok: false, error: constraint === USERNAME_CONSTRAINT ? "duplicate_username" : "duplicate_account" };
    }
    throw error;
  }
}

export async function findUserByUsername(merchantId: number, username: string): Promise<UserRow | undefined> {
  const { rows } = await query<UserRow>("SELECT * FROM users WHERE merchant_id = $1 AND username = $2", [
    merchantId,
    username,
  ]);
  return rows[0];
}

export async function findUserByAccount(
  merchantId: number,
  bank: string,
  accountNo: string,
): Promise<UserRow | undefined> {
  const { rows } = await query<UserRow>(
    "SELECT * FROM users WHERE merchant_id = $1 AND bank = $2 AND account_no = $3",
    [merchantId, bank, accountNo],
  );
  return rows[0];
}

export async function getUser(merchantId: number, id: number): Promise<UserRow | undefined> {
  const { rows } = await query<UserRow>("SELECT * FROM users WHERE merchant_id = $1 AND id = $2", [merchantId, id]);
  return rows[0];
}

export async function getUserById(id: number): Promise<UserRow | undefined> {
  const { rows } = await query<UserRow>("SELECT * FROM users WHERE id = $1", [id]);
  return rows[0];
}
