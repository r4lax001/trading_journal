import { createClient } from "@supabase/supabase-js";
import { ApiError } from "@/lib/backend/http";

export function createSupabase(token?: string) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new ApiError(503, "BACKEND_NOT_CONFIGURED", "Supabase is not configured");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
  });
}

export async function authenticate(request: Request) {
  const match = request.headers.get("authorization")?.match(/^Bearer ([^\s]+)$/i);
  if (!match || match[1].length > 8192) throw new ApiError(401, "UNAUTHORIZED", "A valid access token is required");
  const token = match[1];
  const db = createSupabase(token);
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new ApiError(401, "UNAUTHORIZED", "A valid access token is required");
  return { db, user: data.user, token };
}
