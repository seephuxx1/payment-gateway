import { redirect } from "next/navigation";
import { env } from "@/config/env";
import { ROUTES } from "@/config/constants";
import { isAdmin } from "@/features/auth/services/admin-session.service";
import { requireCustomerId } from "@/features/auth/services/customer-session.service";
import { loadWallet } from "../services/wallet.service";
import { DirectTopup } from "./direct-topup";
import { WalletFlow } from "./wallet-flow";

export async function WalletView() {
  const userId = await requireCustomerId();
  const showSimulate = !env.isProduction && (await isAdmin());
  const wallet = await loadWallet(userId, showSimulate);
  if (!wallet) redirect(ROUTES.login);
  return wallet.directTopup ? <DirectTopup {...wallet} /> : <WalletFlow {...wallet} />;
}
