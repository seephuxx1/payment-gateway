import { isUniqueViolation, query } from "@/shared/db";
import type { RegisterUserResult, UserRow } from "../models/user.model";
import type { RegisterUserInput } from "../requests/register-user.request";

const USERNAME_CONSTRAINT = "users_username_key";

export async function registerUser(input: RegisterUserInput): Promise<RegisterUserResult> {
  try {
    const { rows } = await query<UserRow>(
      `INSERT INTO users (first_name, last_name, bank, account_no, username, password_hash, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [
        input.firstName,
        input.lastName,
        input.bank,
        input.accountNo,
        input.username ?? null,
        input.passwordHash ?? null,
        Date.now(),
      ],
    );
    return { ok: true, user: rows[0] };
  } catch (error) {
    if (isUniqueViolation(error)) {
      const constraint = (error as { constraint?: string }).constraint;
      return { ok: false, error: constraint === USERNAME_CONSTRAINT ? "duplicate_username" : "duplicate_account" };
    }
    throw error;
  }
}

export async function findUserByUsername(username: string): Promise<UserRow | undefined> {
  const { rows } = await query<UserRow>("SELECT * FROM users WHERE username = $1", [username]);
  return rows[0];
}

export async function getUser(id: number): Promise<UserRow | undefined> {
  const { rows } = await query<UserRow>("SELECT * FROM users WHERE id = $1", [id]);
  return rows[0];
}
