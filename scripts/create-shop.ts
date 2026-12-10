/**
 * Creates a shop and its owner login. There is no public sign-up: shops are made here, by whoever runs the server.
 *
 *   node --env-file=.env.local --import tsx scripts/create-shop.ts "<shop name>" <slug> <owner email> <password>
 *
 * Staff logins are then added by the owner under "ทีมและบทบาท" in the back office.
 */
import { createMerchant, validateRegisterMerchant } from "@/features/merchants";

async function main(): Promise<void> {
  const [name = "", slug = "", email = "", password = ""] = process.argv.slice(2);
  const validation = validateRegisterMerchant({ name, slug, email, password, confirmPassword: password });
  if (!validation.ok) {
    console.error(validation.error);
    console.error('usage: create-shop.ts "<shop name>" <slug> <owner email> <password>');
    process.exit(1);
  }

  const result = await createMerchant(validation.value);
  if (!result.ok) {
    console.error(result.error === "duplicate_slug" ? "slug already in use" : "email already in use");
    process.exit(1);
  }
  console.log(
    `created shop "${validation.value.name}" (id ${result.merchant.id}). Log in at /admin/login as ${validation.value.email}`,
  );
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
