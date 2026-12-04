# Lab 7 · Right-size the agent (25 นาที)

> chat ชื่อ `Lab 7` · ขึ้นต้นทุก prompt ด้วย `[Lab 7]` (ข้อย่อย เช่น `[Lab 7-A]`) · model **Claude Sonnet 5.5** (ห้าม Auto) — กติกากลางและวิธีแนบไฟล์: README หัวข้อ “กติกากลางทุก lab”

## แนวคิด — เทคนิค 7 Agent Right-Sizing

agent ใช้กำลังเกินงาน — 5 สัญญาณจาก efficiency tags:

| Tag | สัญญาณ | ทำอย่างไร |
|---|---|---|
| `eff_effort_overkill` | effort สูงกับงานเล็ก | เริ่ม effort ปกติ — ค่อยเพิ่มเมื่องานยากจริง |
| `eff_light_model_struggle` | model เบา วนหลายรอบ | เลือก model ตรงงานตั้งแต่แรก ไม่สลับกลางทาง |
| `eff_subagent_fanout` | subagent หลายตัวกับงานจุดเดียว | งานเล็กใช้ Ask / inline chat ไม่ต้อง fan out |
| `eff_vision_heavy` | ส่งรูปซ้ำ ๆ ทั้งจอ | crop เฉพาะจอ error · แปลงเป็น text เมื่อทำได้ |
| `eff_tool_output_bloat` | context บวมจาก tool output | ระบุไฟล์เป้าหมาย · จำกัด output ของ tool |

วัดต่อ turn — เทียบ 2 แบบทุกครั้ง (งานเดียวกัน ต่าง effort / model / subagent) · เริ่มเบา ค่อยเพิ่ม · จุดมุ่งหมายคือ **งานที่ตรวจแล้วเสร็จต่อ credits** ไม่ใช่ credits ต่ำสุด

## ก่อนเริ่ม

> branch นี้เริ่มจาก baseline ปกติ (`npm test` ผ่านทั้งหมด) · ข้อ B และ C ใช้ฟอร์ม **+ สร้างใบเบิก** บน dashboard (`npm start` → `http://localhost:3000`)

## โจทย์ (ทำทีละข้อแล้วบันทึกตัวเลขลง scoreboard)

1. **A · Effort + subagent (9 นาที)** — งานเล็ก: "แก้ข้อความ error ใน `src/claims/validate.ts` ให้เป็นภาษาไทย" รัน 2 แบบแล้วเทียบ: (1) effort สูงสุด + เปิด subagent (2) effort ปกติ + ไม่ใช้ subagent — บันทึก steps / tokens ของทั้งคู่
2. **B · Vision (8 นาที)** — บน dashboard กด **+ สร้างใบเบิก** เว้นช่อง **ราคา/หน่วย** ว่างไว้ ใส่ **จำนวน** `1.5` แล้วกด **ส่งใบเบิก** — ฟอร์มขึ้น error สีแดงใต้ช่อง จับภาพหน้าจอ — Windows `Win+Shift+S` (Snipping Tool) · Mac `⌃⇧⌘4` (ลากเลือกส่วน, copy ลง clipboard) หรือ `⌃⇧⌘3` (เต็มจอ) — แล้ว `Ctrl/⌘+V` หรือลากไฟล์ลงช่อง Chat ถามว่า error มาจากกฎข้อไหนและต้องกรอกอย่างไรให้ผ่าน 2 แบบ: (1) screenshot เต็มจอ (2) crop เฉพาะส่วน error — บันทึก input tokens · แปลงเป็น text: เปิด **API console** (แถบล่าง) คลิก `POST /claims → 400` แล้วกด **Copy response** ทำอีกรอบแล้วเทียบ
3. **C · Tool output (8 นาที)** — ถามคำถามเดียวกับข้อ B เป็น text 2 แบบ: (1) agent mode เปิด tool / MCP ทั้งหมด ไม่ระบุไฟล์ (2) ปิด MCP server / tool ที่ไม่ใช้ + ระบุไฟล์เป้าหมายเดียว `src/claims/validate.ts` — เทียบ steps / tokens

## Checklist (5 ข้อ)

- [ ] เริ่มที่ effort ปกติ ก่อนเพิ่มความแรง
- [ ] งานจุดเดียวไม่ใช้ subagent
- [ ] ภาพที่แนบ crop เฉพาะส่วน (หรือแปลงเป็น text)
- [ ] ปิด tool / MCP ที่ไม่ใช้ก่อนเริ่มงาน
- [ ] บันทึกเทียบ 2 แบบของ A และ B ครบ

## Prompt พร้อมใช้ (GitHub Copilot) — สไลด์ 60

**Model:** เดิม · **Effort:** ตั้งใน model picker (ถ้า model รองรับ) · **Tools:** Configure Tools ในช่อง Chat

### A · Effort + subagent

แบบ 1 — effort สูงและใช้ subagent:

```text
[Lab 7-A]
ใช้ subagent หนึ่งตัวสำรวจ repository
แล้วแก้ข้อความ error เป็นภาษาไทยใน src/claims/validate.ts
คง field และ ValidationError เดิม
อัปเดต test ที่ตรวจข้อความ
Done when: npm test ผ่าน
```

แบบ 2 — effort ปกติและไม่ใช้ subagent:

```text
[Lab 7-A]
แก้ข้อความ error เป็นไทยใน
src/claims/validate.ts
คง field และ ValidationError เดิม
อัปเดต test ที่ assert ข้อความ
ไม่ใช้ subagent
Done when: npm test ผ่าน
```

### B · Vision

```text
[Lab 7-B]
จากภาพหน้าจอฟอร์มสร้างใบเบิกที่แนบ
error สีแดงมาจากกฎข้อไหน
และต้องกรอกอย่างไรให้ผ่าน?
ตอบ 2 bullet ยังไม่ต้องแก้โค้ด
```

แนบภาพเต็มจอหรือ crop เฉพาะช่องที่ขึ้น error ก่อนส่ง prompt. สำหรับแบบ text ให้วาง response จริงจาก API console แทนภาพ:

```text
[Lab 7-B]
POST /claims ตอบ 400:
{"error":"ValidationError","details":[
 {"field":"lines[0].amount","message":"must be greater than 0"},
 {"field":"lines[0].quantity","message":"must be a whole number of at least 1"}]}
error มาจากกฎข้อไหน
และต้องกรอกอย่างไรให้ผ่าน?
ตอบ 2 bullet ยังไม่ต้องแก้โค้ด
```

ตัวอย่างภาพ: แบบ 1 = ภาพเต็มหน้า dashboard ที่เปิดฟอร์มอยู่ · แบบ 2 = crop เฉพาะช่องที่ขึ้น error สีแดง · ถ้าทำข้อ A ค้างไว้ ข้อความ error จะเป็นภาษาไทย — ใช้ข้อความที่ได้จริง

### C · Tool output

```text
[Lab 7-C]
POST /claims ตอบ 400 ว่า lines[0].quantity
"must be a whole number of at least 1"
มาจากกฎข้อไหน? ยังไม่ต้องแก้โค้ด
ตอบ 2 bullet
```

```text
[Lab 7-C]
ตรวจ src/claims/validate.ts
POST /claims ตอบ 400 ว่า lines[0].quantity
"must be a whole number of at least 1"
มาจากกฎข้อไหน? ตอบ 2 bullet
ยังไม่ต้องแก้โค้ด
```

ถ้าแพลตฟอร์มไม่รองรับ subagent ให้ทำแบบ 1 ด้วยการค้นทั้ง repository แทน · ทุกแบบรันใน session ใหม่ ขึ้นต้นด้วย tag แล้วจด steps / tokens

## บันทึกลง scoreboard

| ข้อที่ทำได้ (/5) | Prompts | Agent steps | Tokens | นาที |
|---|---|---|---|---|
| | | | | |

## หลังทำ — ดูใน platform

ดู efficiency tags ต่อ turn: `eff_effort_overkill` · `eff_subagent_fanout` · `eff_vision_heavy` · `eff_tool_output_bloat` ควรไม่ขึ้นหลังจูนแล้ว · est. credits ต่อ turn ใช้เทียบข้อ A/B ได้ (rate ตั้งแล้ว)
