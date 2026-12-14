import { useEffect, useState } from "react";
import { ArrowLeft, RefreshCw, Trophy } from "lucide-react";
import { api, ClientError } from "@/lib/client/api";
import { money } from "@/lib/client/format";
import { Avatar } from "./profile";
import styles from "./leaderboard.module.css";

type Member = { avatar_url: string | null; name: string; me: boolean; net: string; trades: number };
type Props = { initialCurrency: string; onBack: () => void; onExpired: () => void };

function MemberAvatar({ name, avatar_url }: Pick<Member, "name" | "avatar_url">) {
  return <span aria-hidden className={styles.initial}><Avatar name={name} url={avatar_url}/></span>;
}

function amount(cents: string, currency: string) {
  return money(cents, currency, true).replace(/\.00$/, "");
}

function Net({ net, currency }: { net: string; currency: string }) {
  const value = BigInt(net);
  return <span className={value > 0 ? styles.win : value < 0 ? styles.loss : undefined}>{amount(net, currency)}</span>;
}

function Podium({ members, currency }: { members: Member[]; currency: string }) {
  return <section className={styles.podium} aria-label="อันดับสูงสุด">
    {members.slice(0, 3).map(({ name, avatar_url, net }, index) =>
      <div key={index} data-place={index+1} className={styles.place}>
        {index === 0 && <Trophy size={30} aria-hidden/>}
        <MemberAvatar name={name} avatar_url={avatar_url}/>
        <strong title={name}>{name}</strong>
        <div className={styles.score}>
          <Net net={net} currency={currency}/>
        </div>
        <div className={styles.block}><b>{index+1}</b></div>
      </div>
    )}
  </section>;
}

export function Leaderboard({ initialCurrency, onBack, onExpired }: Props) {
  const [currency, setCurrency] = useState(initialCurrency);
  const [ranked, setRanked] = useState(true);
  const [revision, refresh] = useState(0);
  const [members, setMembers] = useState<Member[]>();
  const [error, setError] = useState("");
  function reload() {
    setMembers(undefined);
    setError("");
    refresh(n => n+1);
  }
  useEffect(() => {
    let active = true;
    api<{ data: Member[] }>(`/leaderboard?currency=${currency}`).then(({ data }) => {
      if (active) setMembers(data);
    }).catch(e => {
      if (!active) return;
      if (e instanceof ClientError && e.status === 401) return onExpired();
      setError(e instanceof ClientError && e.status === 403 ? "เฉพาะสมาชิกที่มีชื่อผู้ใช้" : "โหลดอันดับไม่สำเร็จ กรุณาลองอีกครั้ง");
    });
    return () => { active = false; };
  }, [currency, revision, onExpired]);
  const loading = !members && !error;
  const rows = members?.map((member, i) => ({ ...member, rank: i+1 }));
  if (!ranked) rows?.sort((a,b) => a.name.localeCompare(b.name, "th"));
  return <div className={styles.board}>
    <header>
      <button aria-label="กลับหน้าภาพรวม" onClick={onBack}><ArrowLeft/></button>
      <h1>Leaderboard</h1>
      <button aria-label="โหลดอันดับใหม่" disabled={loading} onClick={reload}><RefreshCw size={20} className={loading ? "spin" : ""}/></button>
    </header>
    <div className={styles.switch}>
      <button aria-pressed={!ranked} onClick={() => setRanked(false)}>Members</button>
      <button aria-pressed={ranked} onClick={() => setRanked(true)}>Leaderboard</button>
    </div>
    <div className={styles.filter}>
      {ranked ? "เรียงตามกำไรสุทธิ" : "เรียงตามชื่อ"} · ทุกเทรด
      <select aria-label="สกุลเงินอันดับ" value={currency} onChange={e => { setCurrency(e.target.value); reload(); }}>
        {["USD","THB","EUR","GBP"].map(c => <option key={c}>{c}</option>)}
      </select>
    </div>
    {loading && <p role="status">กำลังโหลดอันดับ…</p>}
    {error && <p role="alert">{error} <button onClick={reload}>ลองอีกครั้ง</button></p>}
    {members && !members.length && <p role="status">ยังไม่มีสมาชิก</p>}
    {members && !!members.length && <>
      {ranked && <Podium members={members} currency={currency}/>}
      <section className={styles.list}>
        <h2>All members <span>{members.length}</span></h2>
        <div role="table" aria-label="ผลการเทรดของสมาชิก">
          <div role="row" className={styles.row}>
            {["#", "Member", "Net P&L", "Trades"].map(label => <span role="columnheader" key={label}>{label}</span>)}
          </div>
          {rows?.map(({ name, avatar_url, rank, net, trades, me }) =>
            <div role="row" key={rank} className={styles.row} data-me={me} data-place={rank}>
              <span role="cell">{rank}</span>
              <span role="cell"><MemberAvatar name={name} avatar_url={avatar_url}/><span>{name}{me && <small>คุณ</small>}</span></span>
              <span role="cell"><Net net={net} currency={currency}/></span>
              <span role="cell">{trades}</span>
            </div>)}
        </div>
      </section>
    </>}
  </div>;
}
