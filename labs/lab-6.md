# Lab 6 · Evidence & Output (25 นาที)

> chat ชื่อ `Lab 6` · ขึ้นต้นทุก prompt ด้วย `[Lab 6]` (ข้อย่อย เช่น `[Lab 6-A]`) · model **Claude Sonnet 5.5** (ห้าม Auto) — กติกากลางและวิธีแนบไฟล์: README หัวข้อ “กติกากลางทุก lab”

## แนวคิด — เทคนิค 6 Evidence & Output

3 แท็กที่ระบบวัดอยู่ ต่อยอดจาก 5 ช่องของเทคนิค 1:

| Tag | ใส่อะไรใน prompt |
|---|---|
| `bp_repro_steps` | ขั้นตอนทำซ้ำ — แนบ curl / log / error จริง AI ไม่ต้องเดา input และตรวจซ้ำได้ |
| `bp_output_format` | รูปแบบผลลัพธ์ — diff · ตาราง · JSON · ไฟล์เดียว ลด output ยาวที่อ่านแล้วทิ้ง |
| `bp_language_requested` | ภาษาที่ต้องการ — เช่น “ตอบไทย 3 bullet” คุมความยาว อ่านเร็ว |

ตัวอย่างก่อน / หลัง — `ทำ export เป็น json ด้วย` (AI ต้องเดา field · การเรียง · ความยาว · ภาษา) เทียบกับ:

```text
งาน: เพิ่ม GET /claims/export.json
Field: ตาม /claims/:id · เรียงตาม id
Output: ขอ diff อย่างเดียว
        ไม่ต้องอธิบายทั้งไฟล์
ภาษา: อธิบายเป็นภาษาไทย 3 bullet
Done when: test ใหม่ผ่าน
```

repro steps ต้องไม่มีข้อมูลลับ — ตัด token / รหัสผ่านออกก่อนแนบ (เชื่อมกับเทคนิค 5)

## ก่อนเริ่ม

> branch นี้มี **bug การเรียงตามยอดรวมโดยตั้งใจ** (ใช้ในข้อ 1) · `npm test` ผ่านทั้งหมด · `npm start` แล้วเปิด dashboard `http://localhost:3000`

## โจทย์ (ทำ 3 ข้อ ใช้ session ใหม่ต่อข้อ)

1. **Repro steps** — บน dashboard คลิกหัวคอลัมน์ **ยอดรวม (฿)** 2 ครั้ง (มาก → น้อย): ลำดับผิด — ฿790 ขึ้นก่อน ฿3,080 · เปิด **API console** (แถบล่าง) คลิก request `GET /claims?…sort=total&order=desc` แล้วกด **Copy as curl** — แนบ **curl + ลำดับ total ที่ได้จริง** ให้ AI แก้ที่ `src/claims/query.ts` — ห้ามพิมพ์อธิบายเอง ให้ข้อมูลที่ตรวจย้อนได้เท่านั้น และตัด response ให้เหลือเฉพาะลำดับ `total` (ไม่ต้องวางทั้ง JSON) · Done when: curl เดิมเรียง total จากมากไปน้อย และมี test ตาม repro (เชื่อมเทคนิค 4)
2. **Output format** — ขอ `GET /claims/export.json` ใหม่โดยระบุชัด: field และลำดับ, ชื่อ key, เรียงตาม `id` · ขอโค้ดเป็น **diff เท่านั้น**
3. **Language** — เปิด dashboard ค้างไว้ แล้วสร้างใบเบิกด้วย `curl -X POST` (ตัวอย่างใน README): หน้าเว็บอัปเดตเองโดยไม่ต้อง refresh · ขอคำอธิบายว่าทำงานอย่างไร (`src/events.ts` + ฟังก์ชัน `connectLive` ใน `public/app.js`) เป็น **ภาษาไทย 3 bullet** ไม่เกิน 20 คำต่อ bullet

## Checklist (5 ข้อ)

- [ ] ทุก bug แนบ repro steps จริง (curl / log / error) ไม่มีข้อมูลลับ
- [ ] ทุก prompt ระบุรูปแบบผลลัพธ์ก่อนเริ่ม
- [ ] งานที่ต้องการภาษา ระบุภาษา + บรรทัดชัด
- [ ] ได้ผลตรงรูปแบบ ≤ 2 prompts ต่อโจทย์
- [ ] Review diff ก่อน accept ทุกครั้ง

## Prompt พร้อมใช้ (GitHub Copilot) — สไลด์ 54

**Mode:** ข้อ 1–2 ใช้ Agent · ข้อ 3 ใช้ Ask · **Session:** ใหม่ต่อข้อ

### 1 · Repro steps

```text
[Lab 6-1]
งาน: แก้การเรียงใบเบิกตามยอดรวมผิด
Repro:
$ curl 'http://localhost:3000/claims?month=2026-11&sort=total&order=desc'
→ total ที่ได้: 790, 480, 450, 320, 3080,
  2150, 208, 1590, 1460, 1250.4999999999998
  ควรเป็น: 3080, 2150, 1590, 1460, ...
Scope: src/claims/query.ts
  + test ตาม repro
Done when: curl เดิมเรียง total
  จากมากไปน้อย และ npm test ผ่าน
Output: diff + ผล test เท่านั้น
```

### 2 · Output format

```text
[Lab 6-2]
งาน: เพิ่ม GET /claims/export.json
Field ตามลำดับ: id, employeeId,
  date, category, total, status
เรียง: ตาม id จากน้อยไปมาก
Scope: src/claims/routes.ts
  src/claims/export.ts
Output: ขอ diff อย่างเดียว
  ไม่ต้องอธิบายทั้งไฟล์
Done when: มี test ใหม่
  และ npm test ผ่าน
```

### 3 · Language

```text
[Lab 6-3]
อธิบายว่า dashboard อัปเดตเองได้อย่างไร
เมื่อมีใบเบิกใหม่ — ดูจาก src/events.ts
และฟังก์ชัน connectLive ใน public/app.js
ภาษา: ไทย 3 bullet
  ไม่เกิน 20 คำต่อ bullet
Output: ไม่ต้องแสดงโค้ด
```

repro ที่วางต้องไม่มี token / รหัสผ่าน / ข้อมูลจริง — ตัดออกก่อนวาง (เทคนิค 5) · ข้อ 1 ต้อง `npm start` ก่อน curl · ข้อ 3 แนบเฉพาะ selection ของฟังก์ชัน ไม่ต้องแนบ `public/app.js` ทั้งไฟล์ (เทคนิค 2)

## บันทึกลง scoreboard

| ข้อที่ทำได้ (/5) | Prompts | Agent steps | Tokens | นาที |
|---|---|---|---|---|
| | | | | |

## หลังทำ — ดูใน platform

ดู tag ของ prompt วันนี้: `bp_repro_steps` · `bp_output_format` · `bp_language_requested` ควรขึ้น · ถ้ายังไม่ขึ้น แปลว่า prompt ยังไม่พกข้อมูลพวกนี้
