"use client";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, CalendarDays, ChevronLeft, ChevronRight, Eye, EyeOff, LayoutDashboard, LoaderCircle, Plus, RefreshCw, Trophy, UserRound } from "lucide-react";
import { api, ClientError, loadSession, login, logout, saveSession, type Session } from "@/lib/client/api";
import { dateLabel, money, monthLabel, monthNow, monthRange, shiftMonth } from "@/lib/client/format";
import type { Trade } from "@/lib/backend/validation";
import type { JournalReport } from "@/types/reports";
import { Calendar, EquityChart } from "./charts";
import { TradeForm } from "./trade-form";
import { AssetBadge } from "./asset-picker";
import { TradeImage } from "./trade-image";
import { AccountProfile, Avatar, type Profile } from "./profile";

import { Leaderboard } from "./leaderboard";

type View = "overview" | "trades" | "add" | "calendar" | "leaderboard" | "profile";
export default function Journal() {
  const [session, setSession] = useState<Session | null>(null), [ready, setReady] = useState(false);
  const [view, setView] = useState<View>("overview"), [month, setMonth] = useState("");
  const [currency, setCurrency] = useState("USD"), [loadedReport, setReport] = useState<JournalReport | null>(null);
  const [trades, setTrades] = useState<Trade[]>([]), [page, setPage] = useState(1), [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<Trade | undefined>();
  const [profile, setProfile] = useState<Profile | null>(null), [profileError, setProfileError] = useState("");
  const requestVersion = useRef(0);
  const profileVersion = useRef(0);
  const expire = useCallback(() => { requestVersion.current++; profileVersion.current++; setProfile(null); setProfileError(""); saveSession(null); setSession(null); setReport(null); setTrades([]); setError(""); }, []);
  useEffect(() => { let mounted = true; Promise.resolve().then(() => { if (mounted) { setMonth(monthNow()); setSession(loadSession()); setReady(true); } }); return () => { mounted = false; }; }, []);
  const refreshProfile = useCallback(async () => {
    if (!session) return;
    const version = ++profileVersion.current;
    try {
      const result = await api<{ data: Profile }>("/profile");
      if (version !== profileVersion.current) return;
      setProfile(result.data); setProfileError("");
    } catch (e) {
      if (version !== profileVersion.current) return;
      if (e instanceof ClientError && e.status === 401) expire();
      else setProfileError("โหลดโปรไฟล์ไม่สำเร็จ กรุณาลองอีกครั้ง");
    }
  }, [session, expire]);
  useEffect(() => {
    const timer = setTimeout(() => void refreshProfile(), 0);
    const interval = setInterval(() => void refreshProfile(), 240000);
    return () => { clearTimeout(timer); clearInterval(interval); };
  }, [refreshProfile]);
  const refresh = useCallback(async () => {
    if (!session) return;
    const version = ++requestVersion.current;
    await Promise.resolve();
    if (version !== requestVersion.current) return;
    setBusy(true); setError("");
    const range = monthRange(month);
    try {
      const [r, t] = await Promise.all([
        api<{ data: JournalReport }>(`/reports?from=${range.from}&to=${range.to}&currency=${currency}`),
        api<{ data: Trade[]; pagination: { total: number } }>(`/trades?page=${page}&limit=10&currency=${currency}`),
      ]);
      if (version !== requestVersion.current) return;
      if (page > 1 && t.data.length === 0) { setPage(1); return; }
      setReport(r.data); setTrades(t.data); setTotal(t.pagination.total);
    } catch (e) { if (version !== requestVersion.current) return; if (e instanceof ClientError && e.status === 401) expire(); else setError(e instanceof Error ? e.message : "โหลดข้อมูลไม่สำเร็จ"); }
    finally { if (version === requestVersion.current) setBusy(false); }
  }, [session, month, currency, page, expire]);
  useEffect(() => { const timer = setTimeout(() => { void refresh(); }, 0); return () => clearTimeout(timer); }, [refresh]);
  function navigate(next: View) { if (next === "overview") setPage(1); setView(next); setEditing(undefined); setNotice(""); window.scrollTo({ top: 0, behavior: "instant" }); }
  const report = loadedReport?.currency === currency && loadedReport.from === `${month}-01` ? loadedReport : null;
  if (!ready) return <main className="boot" aria-label="กำลังโหลด"><LoaderCircle className="spin"/></main>;
  if (!session) return <Login onLogin={s => { setSession(s); setView("overview"); }}/ >;
  const navigation = [
    { key: "overview", title: "ภาพรวม", Icon: LayoutDashboard }, { key: "trades", title: "ประวัติเทรด", Icon: BookOpen },
    { key: "add", title: "เพิ่มเทรด", Icon: Plus }, { key: "calendar", title: "ปฏิทิน", Icon: CalendarDays }, { key: "leaderboard", title: "Leaderboard", Icon: Trophy }, { key: "profile", title: "บัญชี", Icon: UserRound },
  ] as const;
  return <div className="app-shell"><a href="#main" className="skip-link">ข้ามไปเนื้อหา</a>
    <aside className="rail"><div className="brand-mark" title="Trading Journal"><Image src="/images/t-logo-silver-transparent.png" alt="Trading Journal" width={48} height={48}/></div><nav aria-label="เมนูหลัก">{navigation.map(({ key, title, Icon }) => <button key={key} className={`nav-button ${key === view ? "active" : ""} ${key === "add" ? "nav-add" : ""}`} title={title} aria-label={title} aria-current={view === key ? "page" : undefined} onClick={() => navigate(key)}><Icon size={22}/></button>)}</nav><span className="rail-bottom">TJ</span></aside>
    <main id="main" className="workspace">
      {view === "leaderboard" ? <Leaderboard initialCurrency={currency} onBack={() => navigate("overview")} onExpired={expire}/> : view === "add" ? <TradeForm key={editing?.id ?? "new"} trade={editing} currency={currency} onCancel={() => navigate("overview")} onExpired={expire} onDone={message => { navigate("overview"); setNotice(message); void refresh(); }}/ > : <>
      <header className="page-header"><div>{view !== "profile" && <p className="brand-name">Trading Journal</p>}<h1>{view === "overview" ? "Overview" : view === "trades" ? "Trade journal" : view === "calendar" ? "Trading calendar" : "โปรไฟล์ของคุณ"}</h1><p className="header-description">{view === "overview" ? "ทุกเทรดคือข้อมูล สำหรับการทบทวนครั้งต่อไป" : view === "trades" ? "ทบทวนเหตุผลและผลลัพธ์ของแต่ละเทรด" : view === "calendar" ? "มองเห็นผลลัพธ์ในแต่ละวัน" : "พื้นที่บันทึกการเทรดส่วนตัวของคุณ"}</p></div><button className="avatar-button" aria-label="เปิดบัญชี" onClick={() => navigate("profile")}><Avatar url={profile?.avatar_url} name={profile?.display_name}/></button></header>
      {view !== "profile" && <div className="toolbar"><div className="month-control"><button aria-label="เดือนก่อนหน้า" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={18}/></button><span>{monthLabel(month)}</span><button aria-label="เดือนถัดไป" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={18}/></button></div><div className="toolbar-right"><select aria-label="สกุลเงิน" value={currency} onChange={e => { setCurrency(e.target.value); setPage(1); }}>{["USD", "THB", "EUR", "GBP"].map(c => <option key={c}>{c}</option>)}</select><button className="icon-button" aria-label="โหลดข้อมูลใหม่" disabled={busy} onClick={refresh}><RefreshCw size={18} className={busy ? "spin" : ""}/></button><button className="primary-button desktop-add" onClick={() => navigate("add")}><Plus size={18}/> เพิ่มเทรด</button></div></div>}
      {notice && <p role="status" className="success-message">{notice}</p>}
      {error && <div role="alert" className="error-message">{error} <button className="text-button" onClick={refresh}>ลองอีกครั้ง</button></div>}
      {view === "profile" ? <AccountProfile key={profile ? "loaded" : "loading"} profile={profile} email={session.user.email} loadError={profileError} reload={refreshProfile} onExpired={expire} onLogout={async () => { try { await logout(); } catch { /* Always complete local signout. */ } expire(); }}/> : <>
      {!report && busy && <div className="loading-state" role="status"><LoaderCircle className="spin"/> กำลังโหลดข้อมูลของคุณ…</div>}
      {report && view === "overview" && <><section className="metrics" aria-label="สถิติรายเดือน" aria-busy={busy}>
        <Metric label="Net P&L" value={money(report.summary.net_pnl_cents, currency, true)} note="กำไรสุทธิหลังค่าธรรมเนียม" tone={BigInt(report.summary.net_pnl_cents) < BigInt(0) ? "negative" : "positive"}/>
        <Metric label="Win rate" value={`${report.summary.win_rate.toFixed(1)}%`} note={`${report.summary.wins} ชนะ / ${report.summary.losses} แพ้`}/>
        <Metric label="Total trades" value={String(report.summary.total_trades)} note="เทรดที่ปิดแล้วในเดือนนี้"/>
        <Metric label="Profit factor" value={report.summary.profit_factor === null ? "—" : report.summary.profit_factor.toFixed(2)} note={report.summary.profit_factor === null ? "ยังไม่มีผลขาดทุนให้เปรียบเทียบ" : "กำไรรวม ÷ ขาดทุนรวม"}/>
      </section><div className="analytics-grid"><EquityChart report={report}/><div className="overview-calendar"><Calendar report={report} month={month}/></div></div></>}
      {report && view === "calendar" && <div className="calendar-full"><Calendar report={report} month={month}/></div>}
      {(view === "overview" || view === "trades") && <section className="panel trades-panel"><div className="panel-heading"><div><h2>{view === "overview" ? "Recent trades" : "รายการเทรด"}</h2><p>รายการล่าสุดทุกเดือน · {currency}</p></div>{view === "overview" && <button className="text-button" onClick={() => navigate("trades")}>ดูทั้งหมด <ChevronRight size={16}/></button>}</div>
        {trades.length ? <><div className="table-scroll"><table><thead><tr><th>วันที่ปิด</th><th>สินทรัพย์</th><th>ทิศทาง</th><th>กำไรสุทธิ</th><th className="notes-column">กลยุทธ์ / บันทึก</th><th><span className="sr-only">รายละเอียด</span></th></tr></thead><tbody>{(view === "overview" ? trades.slice(0, 5) : trades).map(t => <tr key={t.id}><td className="date-cell">{dateLabel(t.closed_at)}</td><td><div className="trade-asset-cell"><AssetBadge symbol={t.symbol}/><div><strong>{t.symbol}</strong><span className="mobile-date">{dateLabel(t.closed_at)}</span></div><TradeImage id={t.id} imagePath={t.image_path} symbol={t.symbol} onOpen={() => { setEditing(t); setView("add"); window.scrollTo(0,0); }}/></div></td><td><span className={`side-tag ${t.side}`}>{t.side === "long" ? "Long" : "Short"}</span></td><td className={t.net_pnl_cents < 0 ? "negative amount" : "positive amount"}>{money(t.net_pnl_cents, t.currency, true)}</td><td className="notes-column"><span className="truncate">{t.strategy || t.notes || "—"}</span></td><td><button className="icon-button" aria-label={`ดูและแก้ไข ${t.symbol}`} onClick={() => { setEditing(t); setView("add"); }}><ChevronRight size={18}/></button></td></tr>)}</tbody></table></div>
        {view === "trades" && <div className="pagination"><span>{total} รายการ · หน้า {page}</span><div className="button-row"><button className="icon-button" aria-label="หน้าก่อนหน้า" disabled={page === 1 || busy} onClick={() => setPage(page - 1)}><ChevronLeft size={18}/></button><button className="icon-button" aria-label="หน้าถัดไป" disabled={page * 10 >= total || busy} onClick={() => setPage(page + 1)}><ChevronRight size={18}/></button></div></div>}</> : <div className="empty-state"><BookOpen size={28}/><h3>เริ่มต้นจากเทรดแรกของคุณ</h3><p>บันทึกเทรดที่ปิดแล้ว เพื่อดูผลสรุปและทบทวนการตัดสินใจ</p><button className="primary-button" onClick={() => navigate("add")}><Plus size={18}/> บันทึกเทรดแรก</button></div>}
      </section>}</>}
      <footer className="workspace-footer"><span>Trading Journal</span><span>บันทึก · ทบทวน · เรียนรู้</span></footer></>}
    </main></div>;
}
function Metric({ label, value, note, tone = "" }: { label: string; value: string; note: string; tone?: string }) { return <div className="metric"><span>{label}</span><strong className={tone}>{value}</strong><small>{note}</small></div>; }
function Login({ onLogin }: { onLogin: (session: Session) => void }) {
  const [show, setShow] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    try { onLogin(await login(String(form.get("username")).trim(), String(form.get("password")))); }
    catch (e) { setError(e instanceof Error ? e.message : "เข้าสู่ระบบไม่สำเร็จ"); } finally { setBusy(false); }
  }
  return <main className="login-page"><div className="login-brand"><Image src="/images/t-logo-silver-transparent.png" alt="" width={40} height={40}/><span>Trading Journal</span></div><section className="login-card"><div className="login-emblem"><Image src="/images/t-logo-silver-transparent.png" alt="โลโก้ T สีเงิน" width={220} height={220} priority/></div><h1 className="sr-only">เข้าสู่ระบบ Trading Journal</h1><form onSubmit={submit}><label>ชื่อผู้ใช้<input type="text" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={30} placeholder="username ของคุณ" required disabled={busy}/></label><label>รหัสผ่าน<div className="password-field"><input type={show ? "text" : "password"} name="password" autoComplete="current-password" placeholder="กรอกรหัสผ่าน" required disabled={busy}/><button type="button" className="icon-button" aria-label={show ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"} onClick={() => setShow(!show)}>{show ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div></label>{error && <p role="alert" className="error-message">{error}</p>}<button className="primary-button login-submit" disabled={busy}>{busy && <LoaderCircle size={18} className="spin"/>}{busy ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}</button></form><p className="login-help">สำหรับคุณและเพื่อนที่ได้รับบัญชีแล้ว<br/>ใช้ username ที่เจ้าของพื้นที่กำหนดให้</p></section><footer className="login-footer">พื้นที่ส่วนตัว สำหรับการทบทวนที่ดีขึ้น</footer></main>;
}



