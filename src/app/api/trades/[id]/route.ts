import { endpoint, json, readJson } from "@/lib/backend/http";
import { deleteTrade, getTrade, saveTrade } from "@/lib/backend/trades";
import { idSchema, tradeSchema } from "@/lib/backend/validation";
import { authenticate } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  return endpoint(async () => {
    const { db, user } = await authenticate(request);
    const id = idSchema.parse((await context.params).id);
    return json({ data: await getTrade(db, user.id, id) });
  });
}

export async function PUT(request: Request, context: Context) {
  return endpoint(async () => {
    const { db, user } = await authenticate(request);
    const id = idSchema.parse((await context.params).id);
    return json({ data: await saveTrade(db, user.id, tradeSchema.parse(await readJson(request)), id) });
  });
}

export async function DELETE(request: Request, context: Context) {
  return endpoint(async () => {
    const { db, user } = await authenticate(request);
    await deleteTrade(db, user.id, idSchema.parse((await context.params).id));
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  });
}
