import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ROUTES } from "@/config/constants";
import { getMerchantSession } from "@/features/auth/services/merchant-session.service";

export default function Home() {
  return (
    <Suspense>
      <Entry />
    </Suspense>
  );
}

async function Entry(): Promise<never> {
  redirect((await getMerchantSession()) ? ROUTES.admin : ROUTES.adminLogin);
}
