import { CUSTOMER_PORTAL_TEST_ONLY } from "@/config/constants";
import { getAccess } from "./merchant-session.service";

/** Whether the current visitor may use this shop's customer pages (see CUSTOMER_PORTAL_TEST_ONLY). */
export async function canUseCustomerPortal(slug: string): Promise<boolean> {
  if (!CUSTOMER_PORTAL_TEST_ONLY) return true;
  const access = await getAccess();
  return access?.merchant.slug === slug;
}
