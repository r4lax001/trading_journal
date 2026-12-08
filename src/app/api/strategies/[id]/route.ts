import { endpoint, ApiError } from "@/lib/backend/http";
import { idSchema } from "@/lib/backend/validation";
import { authenticate } from "@/lib/supabase/server";
export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  return endpoint(async () => {
    const { db, user } = await authenticate(request);
    const id = idSchema.parse((await context.params).id);
    const { data, error } = await db.from("strategies").delete().eq("id", id).eq("user_id", user.id).select("id").maybeSingle();
    if (error) throw new ApiError(503, "STRATEGY_DELETE_FAILED", "Unable to remove strategy");
    if (!data) throw new ApiError(404, "NOT_FOUND", "Strategy not found");
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  });
}
