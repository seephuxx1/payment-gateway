import { getMerchantSession } from "@/features/auth/services/merchant-session.service";
import { PAYMENT_EXPORT_LIMIT, listPayments, parsePaymentFilters, paymentsToCsv } from "@/features/payments";

export async function GET(request: Request) {
  const merchant = await getMerchantSession();
  if (!merchant) return new Response("unauthorized", { status: 401 });

  const params = Object.fromEntries(new URL(request.url).searchParams);
  const filters = parsePaymentFilters(params);
  const list = await listPayments(merchant.id, filters, { limit: PAYMENT_EXPORT_LIMIT, paged: false });

  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(paymentsToCsv(list.rows, Date.now()), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="payments-${stamp}.csv"`,
      "cache-control": "no-store",
    },
  });
}
