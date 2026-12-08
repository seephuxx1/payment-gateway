import { notFound, redirect } from "next/navigation";
import { shopRoutes } from "@/config/constants";
import { env } from "@/config/env";
import { getCustomerId } from "@/features/auth/services/customer-session.service";
import { getMerchantSession } from "@/features/auth/services/merchant-session.service";
import { getMerchantBySlug } from "@/features/merchants";
import { getUser } from "@/features/users";
import { loadWallet } from "../services/wallet.service";
import { DirectTopup } from "./direct-topup";
import { WalletFlow } from "./wallet-flow";

export async function WalletView({ slug }: { slug: string }) {
  const merchant = await getMerchantBySlug(slug);
  if (!merchant || merchant.status !== "active") notFound();

  const customerId = await getCustomerId();
  const user = customerId === null ? undefined : await getUser(merchant.id, customerId);
  if (!user) redirect(shopRoutes(slug).login);

  const owner = await getMerchantSession();
  const showSimulate = !env.isProduction && owner?.id === merchant.id;
  const wallet = await loadWallet(merchant, user, showSimulate);
  return wallet.directTopup ? <DirectTopup {...wallet} /> : <WalletFlow {...wallet} />;
}
