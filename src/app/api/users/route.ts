import { requireApiKey } from "@/lib/auth";
import { isBankCode } from "@/lib/banks";
import { formatSatang } from "@/lib/money";
import { registerUser } from "@/lib/services";

// POST /api/users  — หน้าบ้านส่งข้อมูลลูกค้าที่สมัคร + บัญชีธนาคารของเขา
export async function POST(request: Request) {
  const denied = requireApiKey(request);
  if (denied) return denied;

  const body = (await request.json().catch(() => null)) as {
    firstName?: unknown;
    lastName?: unknown;
    bank?: unknown;
    accountNo?: unknown;
  } | null;

  const firstName = typeof body?.firstName === "string" ? body.firstName.trim() : "";
  const lastName = typeof body?.lastName === "string" ? body.lastName.trim() : "";
  const bank = typeof body?.bank === "string" ? body.bank.trim() : "";
  const accountNo = typeof body?.accountNo === "string" ? body.accountNo.replace(/[\s-]/g, "") : "";

  if (!firstName || firstName.length > 60) {
    return Response.json({ error: "invalid_first_name" }, { status: 400 });
  }
  if (!lastName || lastName.length > 60) {
    return Response.json({ error: "invalid_last_name" }, { status: 400 });
  }
  if (!isBankCode(bank)) {
    return Response.json({ error: "invalid_bank" }, { status: 400 });
  }
  if (!/^\d{10,15}$/.test(accountNo)) {
    return Response.json({ error: "invalid_account_no" }, { status: 400 });
  }

  const result = await registerUser({ firstName, lastName, bank, accountNo });
  if (!result.ok) {
    return Response.json({ error: "account_already_registered" }, { status: 409 });
  }
  const u = result.user;
  return Response.json(
    {
      id: u.id,
      firstName: u.first_name,
      lastName: u.last_name,
      bank: u.bank,
      accountNo: u.account_no,
      balance: formatSatang(u.balance_satang),
    },
    { status: 201 },
  );
}
