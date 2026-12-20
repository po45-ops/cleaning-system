/**
 * ตั้งค่าของโรงเรียน — ถ้านำระบบไปใช้ที่โรงเรียนอื่น แก้ไฟล์นี้ไฟล์เดียว
 * (ดูคู่มือ docs/คู่มือนำระบบไปใช้ที่โรงเรียนอื่น.md)
 *
 * - API_URL: ลิงก์ Web App ของ Google Apps Script (ลงท้ายด้วย /exec)
 *   ตั้งผ่านตัวแปร VITE_API_URL ตอน build ได้ด้วย ไม่ต้องแก้โค้ด
 * - ชื่อผู้อำนวยการ ครู นักเรียน และตราโรงเรียน ไม่ได้อยู่ที่นี่
 *   ตั้งในหน้า "ตั้งค่า" ของระบบ (เก็บใน Google Sheet ของโรงเรียนเอง)
 */
const ENV_API = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_URL;

export const API_URL =
  ENV_API ||
  "https://script.google.com/macros/s/AKfycbwfmqSlIqJ0-2CoAQ1Uv7nrL47x3zsqToUWP0brNiHBnJGFIvz450w33ANBmltvOjNPTg/exec";

/** โฟลเดอร์รูปภาพของเว็บ (ตาม base ใน vite.config.ts) */
export const IMG_BASE = `${(import.meta as unknown as { env?: Record<string, string | undefined> }).env?.BASE_URL ?? "/cleaning-system/"}img/`;

export const SCHOOL = {
  /** ชื่อโรงเรียนแบบเต็ม (ขึ้นหัวรายงาน เกียรติบัตร หน้าแรก) */
  name: "โรงเรียนไตรธารวิทยา",
  /** ชื่อระบบ */
  systemName: "ระบบตรวจเวรทำความสะอาด",
  /** คำขวัญสั้น ๆ บนหน้าแรก */
  slogan: "ไตรธารใสปิ๊ง เวรเช้าไม่เท",
  /** ชื่อโครงการที่พิมพ์ในเกียรติบัตร (ขึ้นต้นด้วย "ภายใต้" ให้อัตโนมัติ) */
  project: "โครงงานคุณธรรม 4+6 \u201Cไตรธารใสปิ๊ง เวรเช้าไม่เท\u201D",
  /** วันเปิดภาคเรียนปัจจุบัน (ค่าเริ่มต้นของเกียรติบัตรปลายภาค) รูปแบบ ปปปป-ดด-วว (ค.ศ.) */
  termStart: "2026-11-02",
};

/** ผู้อำนวยการโรงเรียน... (ใช้ในลายเซ็น) */
export const DIRECTOR_TITLE = `ผู้อำนวยการ${SCHOOL.name}`;
