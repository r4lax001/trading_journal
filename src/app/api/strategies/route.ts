import { z } from "zod";
import { ApiError, endpoint, json, readJson } from "@/lib/backend/http";
import { authenticate } from "@/lib/supabase/server";
const schema = z.strictObject({ name: z.string().trim().min(1).max(100) });
export async function GET(request: Request) {
  return endpoint(async () => {
    const { db, user } = await authenticate(request);
    const { data, error } = await db.from("strategies").select("id,name").eq("user_id", user.id).order("name").limit(1000);
    if (error) throw new ApiError(503, "STRATEGIES_UNAVAILABLE", "Strategy library is unavailable");
    return json({ data });
  });
}
export async function POST(request: Request) {
  return endpoint(async () => {
    const { db, user } = await authenticate(request);
    const { name } = schema.parse(await readJson(request));
    const { data, error } = await db.from("strategies").insert({ name, user_id: user.id }).select("id,name").single();
    if (error?.code === "23505") {
      const existing = await db.from("strategies").select("id,name").eq("user_id", user.id).eq("name", name).single();
      if (existing.error) throw new ApiError(503, "STRATEGIES_UNAVAILABLE", "Strategy library is unavailable");
      return json({ data: existing.data });
    }
    if (error) throw new ApiError(503, "STRATEGIES_UNAVAILABLE", "Strategy library is unavailable");
    return json({ data }, 201);
  });
}
