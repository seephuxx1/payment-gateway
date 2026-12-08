import { notFound } from "next/navigation";
import { getMerchantBySlug } from "./merchant.service";
import type { MerchantRow } from "../models/merchant.model";

export async function requireActiveShop(slug: string): Promise<MerchantRow> {
  const merchant = await getMerchantBySlug(slug);
  if (!merchant || merchant.status !== "active") notFound();
  return merchant;
}
