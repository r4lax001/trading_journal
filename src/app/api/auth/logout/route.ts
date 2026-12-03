import { ApiError, endpoint, json } from "@/lib/backend/http";
import { authenticate } from "@/lib/supabase/server";

export async function POST(request: Request) {
  return endpoint(async () => {
    const { db, token } = await authenticate(request);
    // Supabase's logout endpoint needs the user's JWT, not a service-role key.
    const { error } = await db.auth.admin.signOut(token, "local");
    if (error) throw new ApiError(503, "LOGOUT_FAILED", "Unable to sign out");
    return json({ data: { signed_out: true } });
  });
}
