import { db } from "@/db";
import { users } from "@/db/schema";

/** Records the person on first sight, keyed by the Gateway's user id. */
export async function ensureUser(user: { id: string; email: string }) {
  await db
    .insert(users)
    .values({ id: user.id, email: user.email })
    .onConflictDoUpdate({ target: users.id, set: { email: user.email } });
}
