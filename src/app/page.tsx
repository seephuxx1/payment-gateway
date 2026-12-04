import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCustomerId } from "@/lib/customer-session";

export default function Home() {
  return (
    <Suspense>
      <Entry />
    </Suspense>
  );
}

// ลูกค้าที่สมัครแล้วเข้ากระเป๋าเงิน ที่เหลือไปหน้า login (หลังบ้านอยู่ที่ /admin)
async function Entry(): Promise<never> {
  redirect((await getCustomerId()) === null ? "/login" : "/wallet");
}
