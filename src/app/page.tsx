import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ROUTES } from "@/config/constants";
import { getCustomerId } from "@/features/auth/services/customer-session.service";

export default function Home() {
  return (
    <Suspense>
      <Entry />
    </Suspense>
  );
}

async function Entry(): Promise<never> {
  redirect((await getCustomerId()) === null ? ROUTES.login : ROUTES.wallet);
}
