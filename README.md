# Trading Journal

เว็บบันทึกเทรดส่วนตัวสำหรับใช้กับเพื่อน: พัฒนา backend แล้ว ส่วน frontend ยังเป็นโครงเปล่า

## เริ่มใช้งาน

```sh
npm install
npm run dev
```

เปิด http://localhost:3000 หน้าแรกเป็นพื้นมืดเปล่า ยังไม่มี Dashboard หรือข้อมูลจำลอง

## คำสั่งตรวจสอบ

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

## โครงสร้าง

- `src/app/` — หน้าเว็บและ global styles (Next.js App Router)
- `src/components/ui/` — UI ที่ใช้ซ้ำ
- `src/components/layout/` — โครงหน้าและเมนู responsive
- `src/features/dashboard/` — สรุปผลงาน
- `src/features/trades/` — บันทึกและประวัติเทรด
- `src/features/calendar/` — ปฏิทินผลเทรด
- `src/features/auth/` — ล็อกอิน
- `src/lib/supabase/` — การเชื่อมต่อฐานข้อมูลในอนาคต
- `src/hooks/` — React hooks
- `src/types/` — TypeScript types
- `public/images/` — รูปภาพ
- `supabase/migrations/` — การเปลี่ยนโครงสร้างฐานข้อมูลในอนาคต

Backend มี Supabase SDK, API ล็อกอิน/รีเฟรช/ออกจากระบบ, CRUD เทรดที่ปิดแล้ว และรายงานสรุปพร้อมปฏิทิน ข้อมูลแยกผู้ใช้ด้วย RLS

อ่านการตั้งค่า Supabase และสัญญา API ใน [docs/backend.md](docs/backend.md) เริ่มจากคัดลอก `.env.example` เป็น `.env.local` และใช้ SQL migration ที่เตรียมไว้ ยังไม่มีบัญชี cloud, secrets หรือการ deploy และยังไม่ได้เชื่อม Supabase จริง

เทสในเครื่องใช้ PGlite ทดสอบ PostgreSQL จริงและใช้ HTTP mock ทดสอบ Supabase SDK จึงไม่ต้องมี Docker หรือคีย์ cloud การตรวจ Supabase จริงทำหลังตั้งค่าโปรเจกต์

## แนวทางที่ตกลงไว้

TypeScript + Next.js + Tailwind CSS; วางแผนใช้ Supabase และ Vercel ภายหลัง
ธีมเทาดำ เรียบ เน้นข้อมูลสรุป เมนูไอคอนบน desktop และ bottom navigation บนมือถือ
ตัวเลขสถิติยังมีชื่อกำกับ ปุ่มไอคอนต้องมี accessible name และพื้นที่กดอย่างน้อย 44 × 44 px

## สกิลออกแบบและตรวจงาน

ติดตั้งระดับผู้ใช้ใน `C:/Users/Administrator/.codex/skills/` ไม่ใช่ dependencies ของเว็บไซต์

- Impeccable: `$impeccable shape`, `$impeccable critique`, `$impeccable audit`, `$impeccable adapt`, `$impeccable polish`
- scroll-craft: `$scroll-craft` สำหรับงาน scroll/landing page เมื่อจำเป็น

Impeccable ติดตั้งเฉพาะ skill พร้อม supporting files ไม่ได้เปิด automatic hooks
ใช้ audit/critique ในแชตเมื่อมี UI ให้ตรวจ การติดตั้ง skill ไม่ใช่การตรวจ UI ที่เสร็จแล้ว

## Frontend

หน้าแรกมี Login, Overview, ประวัติเทรด, ปฏิทิน, บัญชี และฟอร์มเพิ่ม/แก้ไข/ลบเทรด พร้อม mobile bottom navigation

- `npm run dev` แล้วเปิด http://localhost:3000
- ใช้บัญชีที่สร้างไว้ใน Supabase; ไม่มี signup สาธารณะ
- เซสชันเก็บใน sessionStorage เฉพาะแท็บและรีเฟรชเมื่อใกล้หมดอายุ
- รูปแบบข้อมูลการเงินและวันที่ทดสอบเพิ่มใน `tests/client-format.test.ts`
- ทดสอบ UI: รัน production server ที่ port 3107 แล้ว `node scripts/test-ui.mjs` (ใช้ Microsoft Edge ที่ติดตั้งในเครื่อง และ HTTP mock; ไม่สร้างเทรดจริง)
- ภาพตรวจ desktop/mobile อยู่ใน `.impeccable/review/` เป็นข้อมูลจำลองเฉพาะ QA
- Live frontend ตรวจด้วยบัญชี A: login, โหลด trades และ report ผ่านแล้ว การทดสอบสิทธิ์สองบัญชียังคงเลื่อนไว้ตามคำขอ
