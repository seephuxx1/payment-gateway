import { CUSTOMER_PORTAL_TEST_ONLY } from "@/config/constants";
import { getAccess } from "./merchant-session.service";

export async function canUseCustomerPortal(slug: string): Promise<boolean> {
  if (!CUSTOMER_PORTAL_TEST_ONLY) return true;
  const access = await getAccess();
  return access?.merchant.slug === slug;
}
