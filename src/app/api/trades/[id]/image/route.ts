import { randomUUID } from "node:crypto";
import { ApiError, endpoint, json } from "@/lib/backend/http";
import { readImage } from "@/lib/backend/images";
import { getTrade } from "@/lib/backend/trades";
import { idSchema } from "@/lib/backend/validation";
import { authenticate } from "@/lib/supabase/server";
type Context = { params: Promise<{ id: string }> };
const bucket = "trade-images";

export async function GET(request: Request, context: Context) {
  return endpoint(async () => {
    const { db, user } = await authenticate(request);
    const trade = await getTrade(db, user.id, idSchema.parse((await context.params).id));
    if (!trade.image_path) return json({ data: null });
    const { data, error } = await db.storage.from(bucket).createSignedUrl(trade.image_path, 300);
    if (error) throw new ApiError(503, "IMAGE_UNAVAILABLE", "Unable to load image");
    return json({ data: { url: data.signedUrl } });
  });
}
export async function POST(request: Request, context: Context) {
  return endpoint(async () => {
    const { db, user } = await authenticate(request);
    const id = idSchema.parse((await context.params).id);
    const trade = await getTrade(db, user.id, id);
    const { bytes, type, extension } = await readImage(request);
    const path = `${user.id}/${id}/${randomUUID()}.${extension}`;
    const { error: uploadError } = await db.storage.from(bucket).upload(path, bytes, { contentType: type, upsert: false });
    if (uploadError) throw new ApiError(503, "IMAGE_UPLOAD_FAILED", "Unable to upload image");
    // Compare-and-set prevents concurrent replacements from orphaning one another.
    let update = db.from("trades").update({ image_path: path }).eq("user_id", user.id).eq("id", id);
    update = trade.image_path ? update.eq("image_path", trade.image_path) : update.is("image_path", null);
    const { data, error } = await update.select("id").maybeSingle();
    if (error || !data) {
      await db.storage.from(bucket).remove([path]);
      throw new ApiError(409, "IMAGE_CONFLICT", "Trade changed; reload and try again");
    }
    if (trade.image_path) await db.storage.from(bucket).remove([trade.image_path]);
    return json({ data: { image_path: path } }, 201);
  });
}
export async function DELETE(request: Request, context: Context) {
  return endpoint(async () => {
    const { db, user } = await authenticate(request);
    const id = idSchema.parse((await context.params).id);
    const trade = await getTrade(db, user.id, id);
    if (trade.image_path) {
      const { data, error } = await db.from("trades").update({ image_path: null }).eq("user_id", user.id).eq("id", id).eq("image_path", trade.image_path).select("id").maybeSingle();
      if (error || !data) throw new ApiError(409, "IMAGE_CONFLICT", "Trade changed; reload and try again");
      await db.storage.from(bucket).remove([trade.image_path]);
    }
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  });
}
