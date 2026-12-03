import { ApiError, endpoint, json, readJson } from "@/lib/backend/http";
import { refreshSchema } from "@/lib/backend/validation";
import { createSupabase } from "@/lib/supabase/server";

export async function POST(request: Request) {
  return endpoint(async () => {
    const input = refreshSchema.parse(await readJson(request));
    const { data, error } = await createSupabase().auth.refreshSession(input);
    if (error?.status === 429) throw new ApiError(429, "RATE_LIMITED", "Try again later");
    if (error || !data.session) throw new ApiError(401, "INVALID_SESSION", "Session expired; sign in again");
    return json({ data: { session: data.session } });
  });
}
