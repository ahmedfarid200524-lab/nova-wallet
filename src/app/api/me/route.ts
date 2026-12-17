import { body, json, route } from "@/server/http";
import { profilePatchSchema } from "@/server/schemas";
import { getUserById, profileView, updateProfile } from "@/server/services/users";
import { getWalletByUser } from "@/server/services/users";

/** Profile page: who am I, plus my wallet. */
export const GET = route("user", ({ user, wallet }) => json(profileView(user, wallet)));

/** FR-12. Name, email and nova.me handle. Changing the email needs the current password. */
export const PATCH = route("user", async ({ req, actor, user }) => {
  const patch = await body(req, profilePatchSchema);
  await updateProfile(actor, user, patch);
  return json(profileView((await getUserById(user.id))!, await getWalletByUser(user.id)));
});
