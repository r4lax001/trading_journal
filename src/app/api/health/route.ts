import { json } from "@/lib/backend/http";

export async function GET() {
  return json({ status: "ok", service: "trading-journal", database: "not_checked" });
}
