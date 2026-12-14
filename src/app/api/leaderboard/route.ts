import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { ApiError, endpoint, json, queryParams } from "@/lib/backend/http";
import { currencySchema } from "@/lib/backend/validation";
import { authenticate } from "@/lib/supabase/server";

const query = z.strictObject({ currency: currencySchema.default("USD") });

// Paths come exclusively from the membership-checked RPC, never from the request.
async function signAvatars(paths: string[]) {
  const urls = new Map<string, string>();
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: secret } = process.env;
  if (!paths.length || !url || !secret) return urls;
  const storage = createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage.from("profile-images");
  const { data } = await storage.createSignedUrls(paths, 300);
  for (const item of data ?? []) {
    if (item.path && !item.error && item.signedUrl) urls.set(item.path, item.signedUrl);
  }
  return urls;
}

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
      avatar_path: z.string().regex(/^[\da-f-]{36}\/[\da-f-]{36}\.(jpg|webp|png)$/).nullish().catch(null),
    })).safeParse(data);
    if (!rows.success) throw new ApiError(503, "BOARD_UNAVAILABLE", "Leaderboard unavailable");
    const avatars = await signAvatars(rows.data.flatMap(row => row.avatar_path ? [row.avatar_path] : []));
    return json({ data: rows.data.map(({ profit, loss, avatar_path, ...member }) => ({
      avatar_url: avatar_path ? avatars.get(avatar_path) ?? null : null,
      ...member, net: (BigInt(profit) + BigInt(loss)).toString(),
    })) });
  });
}
