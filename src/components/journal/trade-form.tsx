"use client";
import { useState } from "react";
import { Check, ChevronLeft, LoaderCircle, Trash2, Minus, Plus, TrendingUp, TrendingDown } from "lucide-react";
import type { Trade, TradeInput } from "@/lib/backend/validation";
import { tradeSchema } from "@/lib/backend/validation";
import { api, ClientError } from "@/lib/client/api";
import { toCents } from "@/lib/client/format";
import { AssetPicker } from "./asset-picker";
import { StrategyPicker } from "./strategy-picker";
import { ImagePicker, TradeImage } from "./trade-image";

function thaiDate(value?: string) {
  const date = value ? new Date(value) : new Date();
  return new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 16);
}
export function TradeForm({ trade, currency, onDone, onCancel, onExpired }: { trade?: Trade; currency: string; onDone: (message: string) => void; onCancel: () => void; onExpired: () => void }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [side, setSide] = useState(trade?.side ?? "long");
  const [pnl, setPnl] = useState(trade ? (trade.net_pnl_cents / 100).toFixed(2) : "");
  const [symbol, setSymbol] = useState(trade?.symbol ?? "XAUUSD");
  const [strategy, setStrategy] = useState(trade?.strategy ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [savedId, setSavedId] = useState(trade?.id);
  const [imagePath, setImagePath] = useState(trade?.image_path ?? null);
  const [removeImage, setRemoveImage] = useState(false);
  function handleError(e: unknown) { if (e instanceof ClientError && e.status === 401) onExpired(); else setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง"); }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const form = new FormData(event.currentTarget);
    try {
      const value = (key: string) => String(form.get(key) ?? "");
      const input = {
        symbol, side, currency: value("currency"), quantity_unit: value("quantity_unit"),
        opened_at: new Date(`${value("opened_at")}:00+07:00`).toISOString(), closed_at: new Date(`${value("closed_at")}:00+07:00`).toISOString(),
        entry_price: Number(value("entry_price")), exit_price: Number(value("exit_price")), quantity: Number(value("quantity")),
        gross_pnl_cents: toCents(value("gross_pnl")), fees_cents: 0, strategy, notes: value("notes"),
      };
      const parsed = tradeSchema.safeParse(input);
      if (!parsed.success) { setError(parsed.error.issues.some(i => i.path[0] === "closed_at") ? "เวลาปิดต้องไม่อยู่ก่อนเวลาเปิดเทรด" : "กรุณาตรวจข้อมูล: ราคาและขนาดต้องมากกว่า 0 และกรอกข้อมูลที่จำเป็นให้ครบ"); return; }
      setBusy(true);
      const result = await api<{ data: Trade }>(savedId ? `/trades/${savedId}` : "/trades", { method: savedId ? "PUT" : "POST", body: JSON.stringify(parsed.data as TradeInput) });
      const id = result.data.id;
      setSavedId(id);
      try {
        if (file) {
          const image = await api<{ data: { image_path: string } }>(`/trades/${id}/image`, { method: "POST", body: file, headers: { "Content-Type": file.type } });
          setImagePath(image.data.image_path); setFile(null); setRemoveImage(false);
        } else if (removeImage && imagePath) {
          await api(`/trades/${id}/image`, { method: "DELETE" }); setImagePath(null); setRemoveImage(false);
        }
      } catch (e) {
        if (e instanceof ClientError && e.status === 401) onExpired();
        else setError("บันทึกข้อมูลเทรดแล้ว แต่ยังจัดการรูปไม่สำเร็จ กดบันทึกอีกครั้งเพื่อลองใหม่ได้โดยไม่สร้างเทรดซ้ำ");
        return;
      }
      onDone(trade ? "บันทึกการแก้ไขแล้ว" : "เพิ่มรายการเทรดแล้ว");
    } catch (e) { handleError(e); } finally { setBusy(false); }
  }
  async function remove() {
    setBusy(true); setError("");
    try { await api(`/trades/${trade!.id}`, { method: "DELETE" }); onDone("ลบรายการเทรดแล้ว"); }
    catch (e) { handleError(e); } finally { setBusy(false); }
  }
  return <div className="trade-form-page"><button className="text-button" onClick={onCancel}><ChevronLeft size={18}/> กลับไปหน้าสรุป</button>
    <div className="section-intro"><h1>{trade ? "แก้ไขเทรด" : "บันทึกเทรด"}</h1><p>บันทึกผลจริงจากโบรกเกอร์ หลังปิดสถานะแล้ว</p></div>
    <form onSubmit={submit} className="panel trade-form"><fieldset disabled={busy}>
      <div className="form-section-heading"><h2>รายละเอียดการเทรด</h2><span>เวลาประเทศไทย (UTC+7)</span></div>
      <div className="form-grid">
        <AssetPicker value={symbol} onChange={setSymbol}/>
        <div><span className="field-label">ทิศทาง</span><div className="segmented">{(["long", "short"] as const).map(s => <button key={s} type="button" aria-pressed={side === s} className={side === s ? "is-selected" : ""} onClick={() => setSide(s)}>{s === "long" ? <TrendingUp size={17}/> : <TrendingDown size={17}/>} {s === "long" ? "Long / Buy" : "Short / Sell"}</button>)}</div></div>
        <label>เวลาเปิด<input name="opened_at" type="datetime-local" required defaultValue={thaiDate(trade?.opened_at)}/></label>
        <label>เวลาปิด<input name="closed_at" type="datetime-local" required defaultValue={thaiDate(trade?.closed_at)}/></label>
        <label>ราคาเข้า<input name="entry_price" type="number" inputMode="decimal" min="0.00000001" max="1000000000" step="any" required defaultValue={trade?.entry_price}/></label>
        <label>ราคาออก<input name="exit_price" type="number" inputMode="decimal" min="0.00000001" max="1000000000" step="any" required defaultValue={trade?.exit_price}/></label>
        <label>ขนาด<input name="quantity" type="number" inputMode="decimal" min="0.00000001" max="1000000000" step="any" required defaultValue={trade?.quantity}/></label>
        <label>หน่วย<select name="quantity_unit" defaultValue={trade?.quantity_unit ?? "lots"}><option value="lots">Lots</option><option value="units">Units</option><option value="contracts">Contracts</option></select></label>
      </div>
      <div className="form-section-heading"><h2>ผลลัพธ์</h2><span>ยอดสุทธิที่ได้รับจริง</span></div>
      <div className="form-grid">
        <label>สกุลเงิน<select name="currency" defaultValue={trade?.currency ?? currency}>{["USD", "THB", "EUR", "GBP"].map(c => <option key={c}>{c}</option>)}</select></label>
        <div><label htmlFor="net-pnl">กำไร / ขาดทุนสุทธิ</label><div className="signed-amount"><button type="button" className="icon-button" aria-label="สลับกำไรหรือขาดทุน" aria-pressed={pnl.startsWith("-")} onClick={() => setPnl(pnl.startsWith("-") ? pnl.slice(1) : `-${pnl}`)}>{pnl.startsWith("-") ? <Minus size={20}/> : <Plus size={20}/>}</button><input id="net-pnl" name="gross_pnl" type="text" inputMode="decimal" required placeholder="0.00" value={pnl} onChange={e => setPnl(e.target.value.replace(/−/g, "-"))} aria-describedby="pnl-help"/></div></div>
      </div><p id="pnl-help" className="field-help">แตะปุ่ม + / − เพื่อสลับกำไรหรือขาดทุน แล้วกรอกยอดสุทธิ ระบบจะไม่หักค่าใช้จ่ายเพิ่ม</p>
      <StrategyPicker value={strategy} onChange={setStrategy} onExpired={onExpired}/>
      <label>บันทึก <span className="optional">(ไม่บังคับ)</span><textarea name="notes" rows={4} maxLength={5000} placeholder="เหตุผลที่เข้าเทรด สิ่งที่ทำได้ดี และสิ่งที่อยากปรับปรุง…" defaultValue={trade?.notes}/></label>
      <div className="form-section-heading"><h2>รูปประกอบเทรด</h2><span>แสดงเป็นรูปเล็กในหน้าหลัก</span></div>
      {imagePath && savedId && !removeImage && <div className="existing-image"><TradeImage key={imagePath} id={savedId} imagePath={imagePath} symbol={symbol} large/><button type="button" className="text-button negative" onClick={() => setRemoveImage(true)}><Trash2 size={17}/> เอารูปเดิมออก</button></div>}
      {removeImage && <p className="field-help">รูปเดิมจะถูกนำออกเมื่อบันทึก <button type="button" className="text-button" onClick={() => setRemoveImage(false)}>เก็บรูปเดิมไว้</button></p>}
      <ImagePicker file={file} onChange={setFile}/>
      <p className="field-help">รูปเป็นส่วนตัว เฉพาะบัญชีของคุณ รูปใหม่จะแทนที่รูปเดิมเมื่อบันทึก</p>
      {error && <p role="alert" className="error-message">{error}</p>}
      <div className="form-actions"><button type="button" className="secondary-button" onClick={onCancel}>ยกเลิก</button><button className="primary-button" type="submit">{busy ? <LoaderCircle size={18} className="spin"/> : <Check size={18}/>} {busy ? "กำลังบันทึก…" : "บันทึกเทรด"}</button></div>
    </fieldset></form>
    {trade && <div className="delete-section">{confirmDelete ? <><p>ลบรายการ {trade.symbol} ถาวรหรือไม่?</p><div className="button-row"><button className="danger-button" disabled={busy} onClick={remove}>ยืนยันลบรายการ</button><button className="secondary-button" disabled={busy} onClick={() => setConfirmDelete(false)}>เก็บรายการไว้</button></div></> : <button className="text-button negative" onClick={() => setConfirmDelete(true)}><Trash2 size={17}/> ลบรายการนี้</button>}</div>}
  </div>;
}
