import { randomUUID } from "node:crypto";
import { ApiError, endpoint, json } from "@/lib/backend/http";
import { readImage } from "@/lib/backend/images";
import { authenticate } from "@/lib/supabase/server";

async function change(request: Request, upload: boolean) {
  return endpoint(async () => {
    const { db, user } = await authenticate(request);
    const image = upload ? await readImage(request) : null;
    const { error: seedError } = await db.from("profiles").upsert({ user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true });
    if (seedError) throw new ApiError(503, "PROFILE_UNAVAILABLE", "Unable to load profile");
    const { data: profile, error: readError } = await db.from("profiles").select("avatar_path").eq("user_id", user.id).single();
    if (readError) throw new ApiError(503, "PROFILE_UNAVAILABLE", "Unable to load profile");
    const store = db.storage.from("profile-images");
    const path = image ? `${user.id}/${randomUUID()}.${image.extension}` : null;
    if (image && path) {
      const { error } = await store.upload(path, image.bytes, { contentType: image.type, upsert: false });
      if (error) throw new ApiError(503, "AVATAR_UPLOAD_FAILED", "Unable to upload avatar");
    }
    let query = db.from("profiles").update({ avatar_path: path }).eq("user_id", user.id);
    query = profile.avatar_path ? query.eq("avatar_path", profile.avatar_path) : query.is("avatar_path", null);
    const { data, error } = await query.select("user_id").maybeSingle();
    if (error || !data) {
      if (path) await store.remove([path]);
      throw new ApiError(409, "PROFILE_CONFLICT", "Profile changed; reload and retry");
    }
    if (profile.avatar_path) await store.remove([profile.avatar_path]);
    return json({ data: { avatar_path: path } });
  });
}
export async function POST(request: Request) { return change(request, true); }
export async function DELETE(request: Request) { return change(request, false); }
