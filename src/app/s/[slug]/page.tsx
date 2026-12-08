import { redirect } from "next/navigation";
import { Suspense } from "react";
import { shopRoutes } from "@/config/constants";

type ShopParams = { params: Promise<{ slug: string }> };

export default function ShopIndex({ params }: ShopParams) {
  return (
    <Suspense>
      <Entry params={params} />
    </Suspense>
  );
}

async function Entry({ params }: ShopParams): Promise<never> {
  redirect(shopRoutes((await params).slug).wallet);
}
