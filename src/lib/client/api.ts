export type Session = { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email?: string } };
const storageKey = "trading-journal-session";
let active: Session | null = null;
let refreshing: Promise<Session> | null = null;

export class ClientError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export function saveSession(session: Session | null) {
  active = session;
  try {
    if (session) sessionStorage.setItem(storageKey, JSON.stringify(session));
    else sessionStorage.removeItem(storageKey);
  } catch { /* In private/restricted browsers this session stays in memory. */ }
}
export function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed.access_token || !parsed.refresh_token || !parsed.user?.id || !Number.isFinite(parsed.expires_at)) { saveSession(null); return null; }
    active = parsed; return active;
  } catch { return null; }
}
async function request<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  try { response = await fetch(`/api${path}`, { ...init, cache: "no-store", signal: init.signal ?? AbortSignal.timeout(20000), headers: { "Content-Type": "application/json", ...init.headers } }); }
  catch { throw new ClientError("เชื่อมต่อไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง", 0); }
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const messages: Record<number, string> = {
      400: "ข้อมูลไม่ถูกต้อง กรุณาตรวจช่องที่กรอก", 401: "เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง",
      404: "ไม่พบรายการนี้ อาจถูกลบไปแล้ว", 429: "มีคำขอมากเกินไป กรุณารอสักครู่แล้วลองใหม่",
      409: "รายการถูกแก้ไขจากที่อื่น กรุณาเปิดใหม่แล้วลองอีกครั้ง", 413: "รูปภาพต้องมีขนาดไม่เกิน 3 MB", 415: "รองรับเฉพาะรูป PNG, JPG และ WebP",
      503: "ยังเชื่อมต่อฐานข้อมูลไม่ได้ กรุณาลองใหม่อีกครั้ง",
    };
    throw new ClientError(messages[response.status] ?? "เกิดข้อผิดพลาด กรุณาลองใหม่", response.status);
  }
  return body as T;
}
export async function login(username: string, password: string) {
  try {
    const result = await request<{ data: { session: Session } }>("/auth/login", { method: "POST", body: JSON.stringify({ username, password }) });
    saveSession(result.data.session); return result.data.session;
  } catch (error) {
    if (error instanceof ClientError && error.status === 401) throw new ClientError("ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง", 401);
    throw error;
  }
}
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!active) throw new ClientError("กรุณาเข้าสู่ระบบ", 401);
  if (active.expires_at * 1000 < Date.now() + 60000) {
    if (!refreshing) {
      const token = active.refresh_token;
      refreshing = request<{ data: { session: Session } }>("/auth/refresh", { method: "POST", body: JSON.stringify({ refresh_token: token }) })
        .then(r => { saveSession(r.data.session); return r.data.session; }).finally(() => { refreshing = null; });
    }
    await refreshing;
  }
  return request<T>(path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${active.access_token}` } });
}
export async function logout() {
  try { await api("/auth/logout", { method: "POST" }); }
  finally { saveSession(null); }
}
