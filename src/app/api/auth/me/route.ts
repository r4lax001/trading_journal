import { endpoint, json } from "@/lib/backend/http";
import { authenticate } from "@/lib/supabase/server";

export async function GET(request: Request) {
  return endpoint(async () => {
    const { user } = await authenticate(request);
    return json({ data: { id: user.id, email: user.email } });
  });
}
