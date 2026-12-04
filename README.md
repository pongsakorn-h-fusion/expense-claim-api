# expense-claim-api

Lab repo สำหรับ workshop **AI-Assisted Development ให้ได้ผลจริง** — API ใบเบิกค่าใช้จ่ายขนาดเล็ก (TypeScript + Express + vitest)

> ข้อมูล, URL และ key ทั้งหมดใน repo นี้เป็นของปลอม · ห้ามใส่ข้อมูลลูกค้า, ข้อมูลส่วนบุคคล หรือ credential จริงลงใน repo หรือ prompt

## เริ่มต้น

ต้องมี Node.js 20 ขึ้นไป

```bash
npm install
npm test          # ต้องผ่านทั้งหมดบน main และ lab-0
npm start         # http://localhost:3000  (dashboard) · /claims (JSON)
```

ถ้า npm เตือนเรื่อง install script ของ `esbuild` ข้ามได้ — ไม่กระทบการรัน

## Branch ต่อ lab

แต่ละ lab เริ่มจาก branch ของตัวเอง และมีไฟล์ `LAB.md` บอกแนวคิด โจทย์ เวลา checklist และ prompt พร้อมใช้ — บน `main` มีสำเนาของทุก lab ไว้อ่านล่วงหน้าที่ [`labs/`](labs/) (`labs/lab-N.md` = `LAB.md` ของ branch `lab-N`)

ทุก branch แตกจาก `main` **แยกกัน ไม่ต่อกัน** — งานที่ทำใน lab ก่อนจะไม่ตามมา (ตั้งใจให้ทุกคนเริ่มจุดเดียวกัน จึงเทียบ scoreboard ได้) ไม่ต้อง commit หรือ merge ข้าม lab

| Branch | Lab | คู่มือ | หมายเหตุ |
|---|---|---|---|
| `lab-0` | Baseline — โจทย์ A | [lab-0.md](labs/lab-0.md) | ทำแบบที่ทำปกติ |
| `lab-1` | Specific Request | [lab-1.md](labs/lab-1.md) | |
| `lab-2` | Context Engineering | [lab-2.md](labs/lab-2.md) | มี test fail 1 ตัวโดยตั้งใจ |
| `lab-3` | Token audit | [lab-3.md](labs/lab-3.md) | มี instructions file ที่ยาวเกินจำเป็นโดยตั้งใจ |
| `lab-4` | Verify First | [lab-4.md](labs/lab-4.md) | |
| `lab-5` | Safe Agent & Secret Hygiene | [lab-5.md](labs/lab-5.md) | |
| `lab-6` | Evidence & Output (repro steps · output format · language) | [lab-6.md](labs/lab-6.md) | มี bug การเรียงตามยอดรวมโดยตั้งใจ (ใช้ในข้อ 1) |
| `lab-7` | Right-size the agent (effort · model · subagent · vision · tool output) | [lab-7.md](labs/lab-7.md) | |
| `lab-8` | Post-test — โจทย์ A เดิม | [lab-8.md](labs/lab-8.md) | จุดเริ่มต้นเดียวกับ `lab-0` เพื่อเทียบก่อน/หลัง |
| `lab-bonus` | Lab 9 (Bonus) · สร้าง Skill ของทีม (Instructions · Skills · Agents) | [lab-bonus.md](labs/lab-bonus.md) | ไม่นับใน scoreboard · เริ่มจาก `main` |

เปลี่ยน lab:

```bash
git fetch origin      # ครั้งแรก หรือเมื่อหา branch lab-N ไม่เจอ
git stash -u          # เก็บงานของ lab ก่อนไว้ (ดูย้อนได้ด้วย git stash list)
git checkout lab-2
npm test
```

| อาการ | แก้ |
|---|---|
| `error: pathspec 'lab-N' did not match` | `git fetch origin` แล้ว `git checkout lab-N` ใหม่ |
| `would be overwritten by checkout` | `git stash -u` ก่อน แล้วค่อย checkout |

## กติกากลางทุก lab

ใช้กับทุก lab — `LAB.md` แต่ละไฟล์ไม่เขียนซ้ำ

- **ระบุ lab ทุก session (ใช้คำนวณ scoreboard):** ตั้งชื่อ chat `Lab N` และขึ้นต้นทุก prompt ด้วย `[Lab N]` (ข้อย่อย เช่น `[Lab 2-A]`) — platform แยก prompts / agent steps / tokens ต่อ lab จาก tag นี้
- **Model:** Claude Sonnet 5.5 ทุก lab (ห้าม Auto) · ปิด skills / MCP server ที่ไม่ใช้ใน Configure Tools ก่อนเริ่ม
- **Mode:** ไม่เห็น Ask ใน mode picker → ตั้ง session target เป็น Local หรือใช้ Plan แทน · Edit mode ถูกรวมเข้า Agent แล้ว — ใช้ inline chat `Ctrl+I`
- **Prompt พร้อมใช้:** คัดลอกข้อความใน code block ของ `LAB.md` ไปใช้ได้ทันทีทั้ง GitHub Copilot Chat และ GitHub Copilot CLI
- **เพิ่ม context file:** ใน Chat พิมพ์ `#` แล้วเลือกไฟล์ หรือกด `+` → **Files** · ใน CLI อ้างไฟล์ใน prompt ด้วย `@path` (เช่น `@src/claims/validate.ts`) — ตรวจว่าไฟล์ที่ระบุใน prompt ถูกเพิ่มเป็น context ก่อนส่ง

## Dashboard

`npm start` แล้วเปิด <http://localhost:3000> — หน้าเว็บเรียก API ตัวเดียวกับที่แก้ใน lab (ไม่มี build step, ไฟล์อยู่ใน `public/`)

- **KPI ตามสถานะ · ตามหมวด · งบรายเดือนต่อคน** จาก `GET /claims/summary` และ **ยอดสะสมเทียบงบทีม** จาก `GET /claims/trend`
- **ภาพรวม 3D** (หมวด × สถานะ) ด้วย [Three.js](https://threejs.org) r170 จาก CDN — ลากเพื่อหมุน, hover ดูยอด, คลิกแท่งเพื่อกรองตาราง · โหลดผ่าน import map ใน `public/index.html` ที่ pin version + SRI hash ไว้ · ถ้า network บล็อก CDN ส่วนนี้จะแสดงข้อความแทน ส่วนอื่นใช้ได้ตามปกติ (browser ที่ยังไม่รองรับ `integrity` ใน import map จะโหลดได้ตามปกติ แต่ไม่ตรวจ hash)
- **Live** — หน้าเว็บเปิด `GET /events` (Server-Sent Events) ค้างไว้: สร้าง / อนุมัติใบเบิกจาก curl หรืออีกหน้าต่าง แล้ว KPI, กราฟ, ตาราง และ **ความเคลื่อนไหว** จะอัปเดตเอง · API restart (เช่น `npm run dev` หลังแก้โค้ด) หน้าเว็บจะต่อใหม่และโหลดข้อมูลเอง
- **ตารางใบเบิก** กรองตามสถานะ / หมวด / พนักงาน / เดือน / คำค้น · คลิกหัวคอลัมน์เพื่อเรียง → คลิกแถวเพื่อดูรายการ, ประวัติ และ อนุมัติ · ไม่อนุมัติ · ยกเลิก
- **ฟอร์มสร้างใบเบิก** แสดง error จาก API ตามช่อง (`field` ใน `ValidationError`) — กฎใหม่ที่เพิ่มใน `validate.ts` จะขึ้นในฟอร์มทันทีโดยไม่ต้องแก้หน้าเว็บ · มีแถบงบคงเหลือของพนักงานเป็นข้อมูลประกอบ (API ไม่ได้บังคับงบ)
- **API console** (แถบล่าง) — ทุก request ที่หน้าเว็บยิง และ live event ที่ได้รับ พร้อม status, เวลา, response และปุ่ม **Copy as curl** ใช้แนบเป็น repro steps ได้ตรง ๆ (Lab 6) · request ที่หน้าเว็บ refresh เองจะแสดงจาง
- **↺ รีเซ็ตข้อมูล** คืนใบเบิกตัวอย่าง 10 รายการโดยไม่ต้อง restart · คีย์ลัด `N` สร้างใบเบิก · `/` ค้นหา · `Esc` ปิด

ตัวเลขแสดงตามที่ API ตอบ **ไม่ปัดเศษ** — bug ยอดรวมทศนิยมจะเห็นบนหน้าจอด้วย (เช่น CLM-0002)

ลองดู live: เปิด dashboard ค้างไว้ แล้วรันคำสั่ง `curl -X POST` ในหัวข้อ API ด้านล่างจาก terminal

## API

| Method | Path | ทำอะไร |
|---|---|---|
| GET | `/claims` | รายการใบเบิก — กรองได้ด้วย `?status=` `&category=` `&employeeId=` `&month=YYYY-MM` `&q=` · เรียงด้วย `&sort=` (`id` `date` `employeeId` `category` `total` `status`) `&order=asc\|desc` |
| GET | `/claims/summary` | สรุปตามสถานะ · หมวด · พนักงาน (`?month=YYYY-MM` ไม่บังคับ) |
| GET | `/claims/trend` | ยอดรายวัน + ยอดสะสมของเดือน เทียบงบทีม (`?month=YYYY-MM` บังคับ) |
| GET | `/claims/activity` | ประวัติของทุกใบเบิกเรียงใหม่ → เก่า (`?limit=` 1–100, ปกติ 20) |
| GET | `/claims/:id` | ใบเบิก 1 รายการ |
| POST | `/claims` | สร้างใบเบิก |
| POST | `/claims/:id/approve` | อนุมัติ (`{ "note": "..." }` ไม่บังคับ) — ได้เฉพาะ `submitted` |
| POST | `/claims/:id/reject` | ไม่อนุมัติ (`{ "reason": "..." }` บังคับ) — ได้เฉพาะ `submitted` |
| POST | `/claims/:id/cancel` | ยกเลิกใบเบิก (`{ "note": "..." }` ไม่บังคับ) — ได้เฉพาะ `submitted` / `approved` |
| GET | `/claims/export.csv` | ส่งออก CSV |
| GET | `/employees` · `/employees/:id` | รายชื่อพนักงาน (ปลอม) + งบรายเดือน |
| GET | `/employees/:id/budget` | งบที่ใช้ไป / คงเหลือของเดือน (`?month=YYYY-MM` บังคับ) |
| GET | `/events` | Server-Sent Events: `hello` · `claim.created` · `claim.status` · `store.reset` — ลอง `curl -N localhost:3000/events` |
| POST | `/demo/reset` | คืนข้อมูลตัวอย่าง (ใช้ใน lab เท่านั้น) |

สถานะ: `submitted` → `approved` / `rejected` · `submitted` / `approved` → `cancelled`

ตัวอย่างสร้างใบเบิก:

```bash
curl -X POST localhost:3000/claims -H 'content-type: application/json' -d '{
  "employeeId": "EMP-003",
  "date": "2026-11-12",
  "category": "meal",
  "description": "Client lunch",
  "lines": [{ "description": "Lunch", "amount": 480, "quantity": 1 }]
}'
```

| Status | รูปแบบ |
|---|---|
| `400` | `{ "error": "ValidationError", "details": [{ "field": "...", "message": "..." }] }` |
| `404` | `{ "error": "NotFound", "message": "..." }` |
| `409` | `{ "error": "Conflict", "message": "Claim CLM-0001 is approved and cannot be approved" }` — เปลี่ยนสถานะไม่ได้ |

ข้อมูลเก็บใน memory และรีเซ็ตทุกครั้งที่ restart (มีใบเบิกตัวอย่าง 10 รายการ CLM-0001–CLM-0010 · พนักงาน 5 คน)

## โครงสร้าง

```
src/
  app.ts            Express app + error handler
  server.ts         จุดเริ่มรัน
  config.ts         ค่าตั้งค่า
  errors.ts         ValidationError, NotFoundError, ConflictError
  events.ts         live event (SSE) — publish() + GET /events
  employees.ts      รายชื่อพนักงาน (ปลอม) + งบรายเดือน
  employeeRoutes.ts เส้นทาง /employees
  claims/
    types.ts        Claim, ClaimLine, NewClaimInput
    store.ts        ที่เก็บข้อมูลใน memory + ข้อมูลตัวอย่าง + เปลี่ยนสถานะ
    validate.ts     ตรวจข้อมูลใบเบิก
    total.ts        คำนวณยอดรวม
    export.ts       ส่งออก CSV
    summary.ts      ตัวเลขสำหรับ dashboard + งบรายคน
    trend.ts        ยอดรายวัน / ยอดสะสมของเดือน
    activity.ts     ประวัติรวมของทุกใบเบิก
    query.ts        อ่าน query string: filter, sort, month, limit
    routes.ts       เส้นทาง /claims
public/             dashboard ไม่มี build
  index.html · styles.css
  app.js            หน้าหลัก + API console + live update
  scene3d.js        ภาพรวม 3D (Three.js จาก CDN)
  burnup.js         กราฟยอดสะสม (SVG)
tests/              vitest + supertest
labs/               คู่มือแต่ละ lab (สำเนา LAB.md ของ branch lab-N)
```
