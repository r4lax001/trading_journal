"use client";
import { useState } from "react";
import { CalendarDays, TrendingUp } from "lucide-react";
import type { JournalReport } from "@/types/reports";
import { money, monthLabel } from "@/lib/client/format";

export function EquityChart({ report }: { report: JournalReport }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const days = report.daily;
  const values = [0, ...days.map(d => Number(d.cumulative_pnl_cents) / 100)];
  const low = Math.min(0, ...values), high = Math.max(1, ...values);
  const padding = Math.max((high - low) * .15, 1);
  const min = low - padding, max = high + padding;
  const x = (i: number) => 62 + i / Math.max(values.length - 1, 1) * 670;
  const y = (v: number) => 215 - (v - min) / (max - min) * 185;
  const points = values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const selected = hovered === null ? days.at(-1) : days[hovered];
  const positive = BigInt(report.summary.net_pnl_cents) >= BigInt(0);
  return <section className="panel chart-panel" aria-labelledby="chart-title">
    <div className="panel-heading"><div><h2 id="chart-title">Cumulative P&L</h2><p>กำไรสะสมในช่วงที่เลือก</p></div><span className="subtle-icon"><TrendingUp size={20}/></span></div>
    <div className="chart-value"><strong className={positive ? "positive" : "negative"}>{money(selected?.cumulative_pnl_cents ?? "0", report.currency, true)}</strong><span>{hovered !== null && selected ? selected.date : "ยอดสุทธิหลังค่าธรรมเนียม"}</span></div>
    <div className="chart-wrap" onMouseLeave={() => setHovered(null)}>
      <svg viewBox="0 0 760 260" role="img" aria-label={`กราฟกำไรสะสม ${money(report.summary.net_pnl_cents, report.currency)} จาก ${report.summary.total_trades} เทรด`}>
        <defs><linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="currentColor" stopOpacity=".16"/><stop offset="100%" stopColor="currentColor" stopOpacity="0"/></linearGradient></defs>
        {[0, 1, 2, 3, 4].map(i => { const v = min + (max - min) * i / 4; return <g key={i}><line x1="62" x2="732" y1={y(v)} y2={y(v)} className="chart-grid"/><text x="50" y={y(v) + 4} textAnchor="end" className="chart-label">{new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(v)}</text></g>; })}
        <g className={positive ? "positive" : "negative"}><polygon points={`${x(0)},215 ${points} ${x(values.length - 1)},215`} fill="url(#chart-fill)"/><polyline points={points} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/></g>
        {[0, 7, 14, 21, days.length - 1].filter((v, i, all) => v < days.length && all.indexOf(v) === i).map(i => <text key={i} x={x(i + 1)} y="246" textAnchor="middle" className="chart-label">{Number(days[i].date.slice(-2))} {new Date(`${days[i].date}T12:00:00Z`).toLocaleDateString("en", { month: "short" })}</text>)}
        {days.map((day, i) => <rect key={day.date} x={x(i + 1) - 10} y="20" width={20} height="200" fill="transparent" onMouseEnter={() => setHovered(i)}/>)}
        {hovered !== null && <circle cx={x(hovered + 1)} cy={y(values[hovered + 1])} r="4" className={positive ? "positive" : "negative"} fill="currentColor"/>}
      </svg>
      {report.summary.total_trades === 0 && <div className="chart-empty">กราฟจะเริ่มเมื่อคุณบันทึกเทรดแรก</div>}
    </div>
  </section>;
}

export function Calendar({ report, month }: { report: JournalReport; month: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  const start = (new Date(`${month}-01T12:00:00Z`).getUTCDay() + 6) % 7;
  const day = report.daily.find(d => d.date === selected);
  return <section className="panel calendar-panel" aria-labelledby="calendar-title">
    <div className="panel-heading"><div><h2 id="calendar-title">{monthLabel(month)}</h2><p>ผลการเทรดรายวัน · เวลาไทย</p></div><CalendarDays size={20} className="muted"/></div>
    <div className="calendar-grid">
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => <span className="weekday" key={d}>{d}</span>)}
      {report.daily.map((d, i) => <button type="button" key={d.date} style={i === 0 ? { gridColumnStart: start + 1 } : undefined} className={`calendar-day ${d.trade_count ? BigInt(d.net_pnl_cents) > BigInt(0) ? "day-win" : BigInt(d.net_pnl_cents) < BigInt(0) ? "day-loss" : "day-flat" : ""} ${selected === d.date ? "selected-day" : ""}`} onClick={() => setSelected(d.date)} aria-pressed={selected === d.date} aria-label={`${d.date}, ${d.trade_count} เทรด, ${money(d.net_pnl_cents, report.currency, true)}`}>
        <span>{Number(d.date.slice(-2))}</span>{d.trade_count > 0 && <small>{new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1, signDisplay: "exceptZero" }).format(Number(d.net_pnl_cents) / 100)}</small>}
      </button>)}
    </div>
    <div className="calendar-foot" aria-live="polite">{day ? <><span>{day.date} · {day.trade_count} เทรด</span><strong className={BigInt(day.net_pnl_cents) < BigInt(0) ? "negative" : "positive"}>{money(day.net_pnl_cents, report.currency, true)}</strong></> : <><span>เลือกวันเพื่อดูผลสรุป</span><span className="legend"><i/> กำไร <i className="loss-dot"/> ขาดทุน</span></>}</div>
  </section>;
}

