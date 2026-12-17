/**
 * Create an administrator. Admins can never be created through the public API.
 *
 *   ADMIN_PASSWORD='a-long-passphrase1' npx tsx scripts/create-admin.ts "Name" admin@example.com 01012345678
 *
 * The password comes from the environment so it doesn't end up in shell history
 * or the process list. It must be at least 12 characters.
 */
import { db } from "../src/server/db";
import { hashPassword, randomId } from "../src/server/lib/crypto";
import { normalizeEmail, normalizePhone } from "../src/server/lib/identifiers";

async function main() {
  const [name, emailRaw, phoneRaw] = process.argv.slice(2);
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!name || !emailRaw || !phoneRaw) {
    console.error('Usage: ADMIN_PASSWORD=... npx tsx scripts/create-admin.ts "Name" email phone');
    process.exit(1);
  }
  const email = normalizeEmail(emailRaw);
  const phone = normalizePhone(phoneRaw);
  if (!phone) throw new Error("Invalid phone number.");
  if (password.length < 12 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new Error("ADMIN_PASSWORD must be 12+ characters with letters and numbers.");
  }

  const d = db();
  if (await d.prepare("SELECT 1 FROM users WHERE email = ? OR phone = ?").get(email, phone)) {
    throw new Error("A user with that email or phone already exists.");
  }
  const now = new Date().toISOString();
  const id = randomId("usr");
  await d.prepare(
    `INSERT INTO users (id, role, status, name, email, phone, password_hash, password_changed_at,
       phone_verified_at, verification_level, identity_status, created_at, updated_at)
     VALUES (?, 'admin', 'active', ?, ?, ?, ?, ?, ?, 'verified', 'approved', ?, ?)`,
  ).run(id, name.trim(), email, phone, await hashPassword(password), now, now, now, now);
  await d.prepare(
    `INSERT INTO audit_log (actor_user_id, actor_role, action, entity_type, entity_id, created_at)
     VALUES (NULL, NULL, 'admin.created_by_script', 'user', ?, ?)`,
  ).run(id, now);
  console.log(`Admin created: ${email} (${id})`);
}

main()
  .then(() => process.exit(0)) // the connection pool would otherwise keep the process alive
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
