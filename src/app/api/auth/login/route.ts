import { ApiError, endpoint, json, readJson } from "@/lib/backend/http";
import { loginSchema } from "@/lib/backend/validation";
import { createSupabase } from "@/lib/supabase/server";

export async function POST(request: Request) {
  return endpoint(async () => {
    const credentials = loginSchema.parse(await readJson(request));
    const { data, error } = await createSupabase().auth.signInWithPassword(credentials);
    if (error?.status === 429) throw new ApiError(429, "RATE_LIMITED", "Try again later");
    if (error || !data.session) throw new ApiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
    return json({ data: { session: data.session, user: { id: data.user.id, email: data.user.email } } });
  });
}
