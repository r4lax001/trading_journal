import { z } from "zod";
import { ApiError, endpoint, json, readJson } from "@/lib/backend/http";
import { authenticate } from "@/lib/supabase/server";

export async function GET(request: Request) {
  return endpoint(async () => {
    const { db, user } = await authenticate(request);
    const { data, error } = await db.from("profiles").select("display_name,avatar_path").eq("user_id", user.id).maybeSingle();
    if (error) throw new ApiError(503, "PROFILE_UNAVAILABLE", "Unable to load profile");
    let avatar_url: string | null = null;
    if (data?.avatar_path) {
      const signed = await db.storage.from("profile-images").createSignedUrl(data.avatar_path, 300);
      if (!signed.error) avatar_url = signed.data.signedUrl;
    }
    return json({ data: { display_name: data?.display_name ?? "", avatar_path: data?.avatar_path ?? null, avatar_url } });
  });
}
export async function PUT(request: Request) {
  return endpoint(async () => {
    const { db, user } = await authenticate(request);
    const input = z.object({ display_name: z.string().trim().min(1).max(60) }).strict().parse(await readJson(request));
    const { error } = await db.from("profiles").upsert({ user_id: user.id, display_name: input.display_name }, { onConflict: "user_id" });
    if (error) throw new ApiError(503, "PROFILE_SAVE_FAILED", "Unable to save profile");
    return json({ data: input });
  });
}
