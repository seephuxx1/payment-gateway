import { connection } from "next/server";
import { getAccess } from "@/features/auth/services/merchant-session.service";
import { getSlipImage } from "@/features/deposits";

/** The slip picture kept for a deposit that staff credited from a chat slip. Back office only. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const access = await getAccess();
  if (!access || !access.can("payments.read")) return new Response("forbidden", { status: 403 });
  const id = Number((await params).id);
  const slip = Number.isInteger(id) ? await getSlipImage(access.merchant.id, id) : null;
  if (!slip) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(slip.image), {
    headers: {
      "content-type": slip.mime,
      "content-disposition": "inline",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
}
