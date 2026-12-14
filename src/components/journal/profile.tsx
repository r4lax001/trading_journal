"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, Check, Clock3, LoaderCircle, LogOut, Mail, ShieldCheck, Trash2, UserRound } from "lucide-react";
import { api, ClientError } from "@/lib/client/api";

export type Profile = { display_name: string; avatar_path: string | null; avatar_url: string | null };
export function Avatar({ url, name }: { url?: string | null; name?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  return url && failed !== url
    // Private signed URLs are short-lived and must bypass the public image optimizer.
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={url} alt="" onError={() => setFailed(url)} />
    : <span aria-hidden="true">{name?.trim() ? Array.from(name.trim())[0].toUpperCase() : <UserRound size={32}/>}</span>;
}
export function AccountProfile({ profile, email, loadError, reload, onExpired, onLogout }: {
  profile: Profile | null; email?: string; loadError: string; reload: () => Promise<void>; onExpired: () => void; onLogout: () => Promise<void>;
}) {
  const [name, setName] = useState(profile?.display_name ?? "");
  const [file, setFile] = useState<File | null>(null), [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  function selectFile(next: File | null) { setFile(next); setPreview(next ? URL.createObjectURL(next) : null); }
  function fail(e: unknown) {
    if (e instanceof ClientError && e.status === 401) onExpired();
    else setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่");
  }
  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    let nameSaved = false;
    try {
      await api("/profile", { method: "PUT", body: JSON.stringify({ display_name: name.trim() }) }); nameSaved = true;
      if (file) await api("/profile/avatar", { method: "POST", headers: { "Content-Type": file.type }, body: file });
      await reload(); selectFile(null); if (picker.current) picker.current.value = ""; setNotice("บันทึกโปรไฟล์แล้ว");
    } catch (e) { fail(e); if (nameSaved && file) setError("บันทึกชื่อแล้ว แต่รูปยังอัปโหลดไม่สำเร็จ กดบันทึกเพื่อลองอีกครั้ง"); }
    finally { setBusy(false); }
  }
  async function removeAvatar() {
    setBusy(true); setError(""); setNotice("");
    try { await api("/profile/avatar", { method: "DELETE" }); await reload(); selectFile(null); setNotice("นำรูปโปรไฟล์ออกแล้ว"); }
    catch(e) { fail(e); } finally { setBusy(false); }
  }
  return <section className="profile-page" aria-label="ตั้งค่าโปรไฟล์">
    <form className="profile-editor" onSubmit={save}>
      <fieldset disabled={busy || !profile}>
        <div className="profile-identity">
          <div className="profile-avatar"><Avatar url={preview ?? profile?.avatar_url} name={name}/><button type="button" className="avatar-camera" aria-label="เลือกรูปโปรไฟล์" onClick={() => picker.current?.click()}><Camera size={19}/></button></div>
          <div className="profile-intro"><h2>{profile?.display_name || "โปรไฟล์ของคุณ"}</h2><p>ชื่อและรูปสำหรับพื้นที่บันทึกของคุณ</p><div className="profile-photo-actions"><button type="button" className="text-button" onClick={() => picker.current?.click()}>เปลี่ยนรูป</button>{file ? <button type="button" className="text-button" onClick={() => { selectFile(null); if (picker.current) picker.current.value = ""; }}>ยกเลิกรูปที่เลือก</button> : profile?.avatar_path && <button type="button" className="icon-button" aria-label="ลบรูปโปรไฟล์" onClick={removeAvatar}><Trash2 size={17}/></button>}</div></div>
        </div>
        <input ref={picker} type="file" className="sr-only" tabIndex={-1} aria-label="ไฟล์รูปโปรไฟล์" accept="image/png,image/jpeg,image/webp" onChange={e => {
          const next = e.target.files?.[0]; setNotice(""); setError("");
          if (!next) return;
          if (!["image/png", "image/jpeg", "image/webp"].includes(next.type) || next.size > 3 * 1024 * 1024) { setError("เลือกรูป PNG, JPG หรือ WebP ขนาดไม่เกิน 3 MB"); e.target.value = ""; return; }
          selectFile(next);
        }}/>
        <p className="profile-image-help">PNG, JPG หรือ WebP · ไม่เกิน 3 MB{file && <span>เลือกแล้ว: {file.name} · กดบันทึกเพื่ออัปโหลด</span>}</p>
        <div className="profile-fields"><label htmlFor="display-name">ชื่อที่แสดง<input id="display-name" autoComplete="nickname" value={name} onChange={e => setName(e.target.value)} maxLength={60} required placeholder="ชื่อหรือชื่อเล่นของคุณ" aria-describedby="name-hint"/></label><p id="name-hint" className="field-help">ใช้ชื่อเล่นได้ ไม่จำเป็นต้องเป็นชื่อจริง</p></div>
        <div className="profile-save"><button type="submit" className="primary-button" disabled={!name.trim()}>{busy ? <LoaderCircle size={18} className="spin"/> : <Check size={18}/>} {busy ? "กำลังบันทึก…" : "บันทึกโปรไฟล์"}</button></div>
      </fieldset>
      {(error || loadError) && <div className="error-message" role="alert">{error || loadError}{loadError && <button type="button" className="text-button" onClick={() => void reload()}>ลองโหลดอีกครั้ง</button>}</div>}
      {!profile && !loadError && <p role="status" className="field-help">กำลังโหลดโปรไฟล์…</p>}
      {notice && <p className="success-message" role="status">{notice}</p>}
    </form>
    <section className="profile-details" aria-labelledby="account-details"><h2 id="account-details">ข้อมูลบัญชี</h2><dl>
      <div><Mail size={20}/><div><dt>อีเมลบัญชี</dt><dd>{email}</dd></div></div>
      <div><Clock3 size={20}/><div><dt>เขตเวลารายงาน</dt><dd>Asia/Bangkok <span>UTC+7</span></dd></div></div>
      <div><ShieldCheck size={20}/><div><dt>พื้นที่ส่วนตัว</dt><dd>สมาชิกเห็นชื่อและรูปโปรไฟล์ใน Leaderboard ส่วนบันทึกและรูปเทรดเห็นได้เฉพาะคุณ</dd></div></div>
    </dl><button className="secondary-button profile-logout" disabled={busy} onClick={async () => { setBusy(true); await onLogout(); }}><LogOut size={18}/> ออกจากระบบ</button></section>
  </section>;
}
