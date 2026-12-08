import { notFound, redirect } from "next/navigation";
import { shopRoutes } from "@/config/constants";
import { env } from "@/config/env";
import { getCustomerId } from "@/features/auth/services/customer-session.service";
import { getMerchantSession } from "@/features/auth/services/merchant-session.service";
import { getMerchantBySlug } from "@/features/merchants";
import { getUser } from "@/features/users";
import { loadWallet } from "../services/wallet.service";
import { DirectTopup } from "./direct-topup";
import { ModeSwitch } from "./mode-switch";
import { WalletFlow } from "./wallet-flow";

export async function WalletView({ slug, mode: requested }: { slug: string; mode?: string }) {
  const merchant = await getMerchantBySlug(slug);
  if (!merchant || merchant.status !== "active") notFound();

  const customerId = await getCustomerId();
  const user = customerId === null ? undefined : await getUser(merchant.id, customerId);
  if (!user) redirect(shopRoutes(slug).login);

  const owner = await getMerchantSession();
  const showSimulate = !env.isProduction && owner?.id === merchant.id;
  const data = await loadWallet(merchant, user, showSimulate);
  const { hasDirect, hasAmount, directReceivers, amountReceivers, ...base } = data;

  const both = hasDirect && hasAmount;
  const mode: "direct" | "amount" =
    data.initialDeposit || !hasDirect ? "amount" : requested === "amount" && hasAmount ? "amount" : "direct";
  const modeSwitch = both && !data.initialDeposit ? <ModeSwitch slug={slug} mode={mode} /> : undefined;

  return mode === "direct" ? (
    <DirectTopup {...base} receivers={directReceivers} modeSwitch={modeSwitch} />
  ) : (
    <WalletFlow {...base} receivers={hasAmount ? amountReceivers : data.receivers} modeSwitch={modeSwitch} />
  );
}
