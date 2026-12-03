import { endpoint, json, queryParams } from "@/lib/backend/http";
import { report } from "@/lib/backend/trades";
import { reportSchema } from "@/lib/backend/validation";
import { authenticate } from "@/lib/supabase/server";

export async function GET(request: Request) {
  return endpoint(async () => {
    const { db } = await authenticate(request);
    return json({ data: await report(db, reportSchema.parse(queryParams(request))) });
  });
}
