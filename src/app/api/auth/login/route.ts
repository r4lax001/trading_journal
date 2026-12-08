import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { ApiError, endpoint, json, readJson } from "@/lib/backend/http";
import { loginSchema } from "@/lib/backend/validation";
import { createSupabase } from "@/lib/supabase/server";

export async function POST(request: Request) {
  return endpoint(async () => {
    const credentials = loginSchema.parse(await readJson(request));
    const secret = process.env.SUPABASE_SECRET_KEY;
    const url = process.env.SUPABASE_URL;
    if (!secret || !url) throw new ApiError(503, "LOGIN_NOT_CONFIGURED", "Username login is not configured");
    const resolver = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const resolved = await resolver.rpc("resolve_login_username", { p_username: credentials.username });
    if (resolved.error) throw new ApiError(503, "LOGIN_UNAVAILABLE", "Unable to sign in");
    // Unknown usernames follow the same Auth password request and generic error path.
    const email = typeof resolved.data === "string" ? resolved.data : `${randomUUID()}@invalid.example`;
    const { data, error } = await createSupabase().auth.signInWithPassword({ email, password: credentials.password });
    if (error?.status === 429) throw new ApiError(429, "RATE_LIMITED", "Try again later");
    if (error || !data.session) throw new ApiError(401, "INVALID_CREDENTIALS", "Username or password is incorrect");
    return json({ data: { session: data.session, user: { id: data.user.id, email: data.user.email } } });
  });
}
