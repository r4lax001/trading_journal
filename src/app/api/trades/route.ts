import { endpoint, json, queryParams, readJson } from "@/lib/backend/http";
import { listTrades, saveTrade } from "@/lib/backend/trades";
import { listSchema, tradeSchema } from "@/lib/backend/validation";
import { authenticate } from "@/lib/supabase/server";

export async function GET(request: Request) {
  return endpoint(async () => {
    const { db, user } = await authenticate(request);
    return json(await listTrades(db, user.id, listSchema.parse(queryParams(request))));
  });
}

export async function POST(request: Request) {
  return endpoint(async () => {
    const { db, user } = await authenticate(request);
    return json({ data: await saveTrade(db, user.id, tradeSchema.parse(await readJson(request))) }, 201);
  });
}
