import { z } from "zod";
import { ApiError, endpoint, json, queryParams } from "@/lib/backend/http";
import { currencySchema } from "@/lib/backend/validation";
import { authenticate } from "@/lib/supabase/server";

const query = z.strictObject({ currency: currencySchema.default("USD") });

export async function GET(request: Request) {
  return endpoint(async () => {
    const { db } = await authenticate(request);
    const { currency } = query.parse(queryParams(request));
    const { data, error } = await db.rpc("journal_leaderboard", { p_currency: currency });
    if (error?.code === "42501") throw new ApiError(403, "MEMBERS_ONLY", "Members only");
    if (error) throw new ApiError(503, "BOARD_UNAVAILABLE", "Leaderboard unavailable");
    const rows = z.array(z.object({
      name: z.string(), me: z.boolean(), trades: z.number().int(),
      profit: z.string(), loss: z.string(),
    })).safeParse(data);
    if (!rows.success) throw new ApiError(503, "BOARD_UNAVAILABLE", "Leaderboard unavailable");
    return json({ data: rows.data.map(({ profit, loss, ...member }) => ({
      ...member, net: (BigInt(profit) + BigInt(loss)).toString(),
    })) });
  });
}
