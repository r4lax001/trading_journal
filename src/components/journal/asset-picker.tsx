"use client";
import { useEffect, useRef, useState } from "react";
import { Bitcoin, ChartColumnIncreasing, Check, ChevronDown, CircleDollarSign, Coins, Landmark, Layers } from "lucide-react";
export const assets = [
  { symbol: "XAUUSD", name: "Gold", category: "ทองคำ", Icon: Layers, color: "gold" },
  { symbol: "EURUSD", name: "Euro / US Dollar", category: "Forex", Icon: CircleDollarSign, color: "euro" },
  { symbol: "USDJPY", name: "US Dollar / Yen", category: "Forex", Icon: Coins, color: "yen" },
  { symbol: "BTCUSD", name: "Bitcoin", category: "Crypto", Icon: Bitcoin, color: "bitcoin" },
  { symbol: "NAS100", name: "Nasdaq 100", category: "ดัชนี", Icon: ChartColumnIncreasing, color: "nasdaq" },
  { symbol: "US30", name: "Dow Jones 30", category: "ดัชนี", Icon: Landmark, color: "dow" },
];
export function AssetBadge({ symbol }: { symbol: string }) {
  const asset = assets.find(a => a.symbol === symbol);
  const Icon = asset?.Icon ?? ChartColumnIncreasing;
  return <span className={`asset-badge ${asset?.color ?? ""}`} aria-hidden="true"><Icon size={21}/></span>;
}
export function AssetPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const selected = assets.find(a => a.symbol === value);
  const choices = selected || !value ? assets : [...assets, { ...assets[0], symbol: value, name: "สินทรัพย์เดิม", category: "รายการเดิม" }];
  useEffect(() => {
    if (!open) return;
    function outside(e: PointerEvent) { if (!container.current?.contains(e.target as Node)) setOpen(false); }
    document.addEventListener("pointerdown", outside);
    container.current?.querySelector<HTMLButtonElement>(`[data-selected="true"]`)?.focus();
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return <div className="asset-picker" ref={container} onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
    <span className="field-label" id="asset-label">สินทรัพย์</span>
    <input type="hidden" name="symbol" value={value}/>
    <button ref={button} type="button" className="asset-trigger" aria-labelledby="asset-label asset-value" aria-haspopup="listbox" aria-expanded={open} aria-controls="asset-options" onClick={() => setOpen(!open)} onKeyDown={e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOpen(true); } }}>
      <AssetBadge symbol={value}/><span id="asset-value"><strong>{value}</strong><small>{selected?.name ?? "สินทรัพย์เดิม"}</small></span><ChevronDown size={18}/>
    </button>
    {open && <div id="asset-options" role="listbox" aria-label="เลือกสินทรัพย์" className="asset-options" onKeyDown={e => {
      const options = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=option]"));
      const index = options.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setOpen(false); button.current?.focus(); }
      if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) { e.preventDefault(); const next = e.key === "Home" ? 0 : e.key === "End" ? options.length - 1 : (index + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length; options[next]?.focus(); }
    }}>{choices.map(a => <button key={a.symbol} type="button" role="option" aria-selected={value === a.symbol} data-selected={value === a.symbol} onClick={() => { onChange(a.symbol); setOpen(false); button.current?.focus(); }}><AssetBadge symbol={a.symbol}/><span><strong>{a.symbol}</strong><small>{a.name}</small></span><span className="asset-category">{value === a.symbol ? <Check size={18}/> : a.category}</span></button>)}</div>}
  </div>;
}
