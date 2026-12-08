"use client";
import { useEffect, useState } from "react";
import { Check, LoaderCircle, Plus, X, Trash2 } from "lucide-react";
import { api, ClientError } from "@/lib/client/api";
export function StrategyPicker({ value, onChange, onExpired }: { value: string; onChange: (name: string) => void; onExpired: () => void }) {
  const [options, setOptions] = useState<{ id: string; name: string }[]>([]);
  const [creating, setCreating] = useState(false), [name, setName] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const selected = options.find(o => o.name === value);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    api<{ data: { id: string; name: string }[] }>("/strategies").then(r => { if (!cancelled) setOptions(r.data); }).catch(e => { if (!cancelled) { if (e instanceof ClientError && e.status === 401) onExpired(); else setError("ยังโหลดคลังกลยุทธ์ไม่ได้ ตรวจว่ารัน SQL อัปเดตแล้ว แล้วเปิดฟอร์มใหม่"); } }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [onExpired]);
  async function create() {
    const trimmed = name.trim(); if (!trimmed) { setError("กรุณาตั้งชื่อกลยุทธ์ก่อน"); return; }
    setBusy(true); setError("");
    try {
      const r = await api<{ data: { id: string; name: string } }>("/strategies", { method: "POST", body: JSON.stringify({ name: trimmed }) });
      setOptions(current => current.some(x => x.id === r.data.id) ? current : [...current, r.data].sort((a, b) => a.name.localeCompare(b.name)));
      onChange(r.data.name); setCreating(false); setName("");
    } catch (e) { if (e instanceof ClientError && e.status === 401) onExpired(); else setError("สร้างกลยุทธ์ไม่สำเร็จ กรุณาลองใหม่"); } finally { setBusy(false); }
  }
  async function remove() {
    if (!selected) return;
    setBusy(true); setError("");
    try { await api(`/strategies/${selected.id}`, { method: "DELETE" }); setOptions(current => current.filter(o => o.id !== selected.id)); onChange(""); setConfirmDelete(false); }
    catch(e) { if (e instanceof ClientError && e.status === 401) onExpired(); else setError("ลบกลยุทธ์ไม่สำเร็จ กรุณาลองใหม่"); }
    finally { setBusy(false); }
  }
  return <div className="strategy-picker"><div className="strategy-heading"><label htmlFor="strategy-select">กลยุทธ์ <span className="optional">(ไม่บังคับ)</span></label><button className="text-button" type="button" aria-expanded={creating} onClick={() => setCreating(!creating)}><Plus size={17}/> สร้างกลยุทธ์</button></div>
    <select id="strategy-select" name="strategy" value={value} onChange={e => { onChange(e.target.value); setConfirmDelete(false); }} disabled={loading || busy}><option value="">{loading ? "กำลังโหลดกลยุทธ์…" : "เลือกกลยุทธ์ที่บันทึกไว้"}</option>{value && !options.some(o => o.name === value) && <option value={value}>{value}</option>}{options.map(o => <option key={o.id} value={o.name}>{o.name}</option>)}</select>
    {selected && <div className="strategy-delete">{confirmDelete ? <><p>ลบ “{selected.name}” จากคลัง? ประวัติเทรดเดิมยังอยู่</p><div className="button-row"><button type="button" className="danger-button" disabled={busy} onClick={remove}><Trash2 size={17}/> ยืนยันลบกลยุทธ์</button><button type="button" className="secondary-button" disabled={busy} onClick={() => setConfirmDelete(false)}>ยกเลิก</button></div></> : <button type="button" className="text-button" disabled={busy} onClick={() => setConfirmDelete(true)}><Trash2 size={17}/> ลบกลยุทธ์ที่เลือก</button>}</div>}
    {creating && <div className="strategy-create"><label htmlFor="strategy-name">ชื่อกลยุทธ์ใหม่</label><div className="strategy-input-row"><input id="strategy-name" value={name} maxLength={100} placeholder="เช่น Breakout, Pullback" disabled={busy} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void create(); } }}/><button className="primary-button" type="button" disabled={busy} onClick={create}>{busy ? <LoaderCircle size={18} className="spin"/> : <Check size={18}/>} เก็บไว้ใช้</button><button className="icon-button" type="button" aria-label="ยกเลิกสร้างกลยุทธ์" disabled={busy} onClick={() => setCreating(false)}><X size={18}/></button></div><p className="field-help">บันทึกในบัญชีของคุณ เลือกใช้ได้ในเทรดถัดไป</p></div>}
    {error && <p className="error-message" role="alert">{error}</p>}
  </div>;
}
