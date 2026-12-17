import { query } from "@/shared/db/client";

async function main(): Promise<void> {
  const slug = process.argv[2];
  if (!slug) {
    console.error("usage: reset-admin-ips.ts <shop slug>");
    process.exit(1);
  }
  const result = await query("UPDATE merchants SET admin_allowed_ips = '{}' WHERE slug = $1", [slug]);
  console.log(result.rowCount ? `cleared back-office IP limit for "${slug}"` : `no shop with slug "${slug}"`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
