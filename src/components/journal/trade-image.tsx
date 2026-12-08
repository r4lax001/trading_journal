"use client";
import { useEffect, useState } from "react";
import { ImageOff, ImagePlus, LoaderCircle } from "lucide-react";
import { api } from "@/lib/client/api";

export function TradeImage({ id, imagePath, symbol, large = false, onOpen }: { id: string; imagePath?: string | null; symbol: string; large?: boolean; onOpen?: () => void }) {
  const [url, setUrl] = useState<string | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!imagePath) return;
    let alive = true;
    api<{ data: { url: string } | null }>(`/trades/${id}/image`).then(r => { if (alive) setUrl(r.data?.url ?? null); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [id, imagePath]);
  if (!imagePath) return null;
  const content = failed ? <ImageOff size={20} /> : url ?
    // Signed private URLs must not go through a shared image-optimization cache.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={`รูปประกอบเทรด ${symbol}`} loading="lazy" onError={() => setFailed(true)} /> : <LoaderCircle size={18} className="spin" />;
  return onOpen ? <button type="button" className="trade-thumbnail" onClick={onOpen} aria-label={`เปิดรูปและรายละเอียด ${symbol}`}>{content}</button> : <div className={large ? "trade-image-large" : "trade-thumbnail"}>{content}</div>;
}

export function ImagePicker({ file, onChange }: { file: File | null; onChange: (file: File | null) => void }) {
  const [preview, setPreview] = useState<string | null>(null), [error, setError] = useState("");
  useEffect(() => { if (!file) return; const url = URL.createObjectURL(file); const timer = setTimeout(() => setPreview(url), 0); return () => { clearTimeout(timer); URL.revokeObjectURL(url); }; }, [file]);
  return <div className="image-picker"><label htmlFor="trade-image-file" className="image-upload-label"><ImagePlus size={25} /><span><strong>{file ? file.name : "เพิ่มรูปกราฟหรือภาพประกอบ"}</strong><small>PNG, JPG หรือ WebP · ไม่เกิน 3 MB · 1 รูปต่อเทรด</small></span></label>
    <input id="trade-image-file" type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { const selected = e.target.files?.[0]; setError(""); if (!selected) return; if (!["image/png", "image/jpeg", "image/webp"].includes(selected.type) || selected.size > 3 * 1024 * 1024) { setError("เลือกรูป PNG, JPG หรือ WebP ที่มีขนาดไม่เกิน 3 MB"); e.target.value = ""; return; } onChange(selected); }} />
    {file && preview && <div className="image-preview">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={preview} alt="รูปที่เลือก รออัปโหลดเมื่อบันทึกเทรด" /><button className="secondary-button" type="button" onClick={() => { onChange(null); setPreview(null); }}>ยกเลิกรูปที่เลือก</button></div>}
    {error && <p className="error-message" role="alert">{error}</p>}
  </div>;
}
