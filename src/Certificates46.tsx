/**
 * เกียรติบัตร โครงงานคุณธรรม 4+6 (ไม่มีธงเขียว) A4 แนวนอน มีเลขที่ ครูผู้รับผิดชอบ + ผอ. ลงนาม
 * - ทุกเดือน (มอบสัปดาห์แรกของเดือนถัดไป) จากคะแนนเวรรวม: สภานักเรียน 50% + ครู 30% + มาทำเวรครบ 20%
 *   1) ดูแลเขตพื้นที่รับผิดชอบดีเยี่ยม อันดับ 1-3  2) พัฒนาการดูแลเขตพื้นที่รับผิดชอบดีเด่น (เทียบเดือนก่อน ไม่ซ้ำห้องที่ติดอันดับ)
 *   3) สภานักเรียนตรวจเวรดีเด่นประจำเดือน (ตรวจเอง 80% ขึ้นไป)
 * - ปลายภาคเรียน: มาปฏิบัติหน้าที่เวรอย่างสม่ำเสมอ (90% ขึ้นไป)
 * ระบบคิดผู้ได้รับจากข้อมูลจริง แอดมินตรวจ/แก้ข้อความ/ติ๊กออกได้ก่อนพิมพ์
 */
import React, { useEffect, useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Award, Eye, Printer, RefreshCw, X } from "lucide-react";
import { parseLocalDate } from "./date-utils";
import { pct, todayKey, ZONE_GRADES } from "./Duty46";
import { defaultAwardMonth, recentMonths, useMonthlyResult } from "./MonthlyScore46";
import { monthlyAwards, monthRange, thaiMonth } from "./monthly46";
import type { Data46, Student46 } from "./Duty46";
import { readGroupMembers } from "./CouncilCredentialNames";
import { computeCouncilActivity, loadSchedule, monthsBetween } from "./CouncilActivity46";
import type { InspectionLite } from "./CouncilActivity46";
import type { MonthlySchedule } from "./CouncilScheduleWidget";

type Insp = InspectionLite & { score: string | number | null };
type Group = "zone" | "council" | "term";
type Cert = {
  key: string;
  kind: "weekly" | "official";
  group: Group;
  award: string;
  recipient: string;
  members?: string;
  detail: string;
  period: string;
  include: boolean;
  /** คำเตือนให้ครูตรวจก่อนพิมพ์ เช่น หาชื่อเต็มไม่เจอ */
  warn?: string;
};

const FRAME = "/cleaning-system/img/cert-frame-v2.webp";

// ชื่อชั้นแบบเต็ม (ทางการ) เช่น ม.2 -> มัธยมศึกษาปีที่ 2
const fullGrade = (g: string) =>
  g.replace(/^ป\.\s*/, "ประถมศึกษาปีที่ ").replace(/^ม\.\s*/, "มัธยมศึกษาปีที่ ");

// แถบโบว์ (วาดเป็นเวกเตอร์ คมชัดทุกขนาด วางตำแหน่งได้แม่นยำ)
function Ribbon({ text }: { text: string }) {
  // id ไม่ซ้ำกันในแต่ละใบ (ถ้าซ้ำ ตอนพิมพ์สีโบว์จะหาย)
  const u = useId().replace(/:/g, "");
  const long = text.length > 11;
  return (
    <div className="cert46-ribbon">
      <svg viewBox="0 0 600 130" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={`c46g${u}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1f9d5c" />
            <stop offset="1" stopColor="#0b6b3a" />
          </linearGradient>
          <linearGradient id={`c46d${u}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#11713f" />
            <stop offset="1" stopColor="#064e2b" />
          </linearGradient>
          <linearGradient id={`c46gold${u}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f7dc7a" />
            <stop offset="0.5" stopColor="#c9961a" />
            <stop offset="1" stopColor="#f2cf5b" />
          </linearGradient>
        </defs>
        <path d="M8 60 L92 54 L92 122 L8 126 L34 93 Z" fill={`url(#c46d${u})`} stroke={`url(#c46gold${u})`} strokeWidth="5" strokeLinejoin="round" />
        <path d="M592 60 L508 54 L508 122 L592 126 L566 93 Z" fill={`url(#c46d${u})`} stroke={`url(#c46gold${u})`} strokeWidth="5" strokeLinejoin="round" />
        <path d="M70 106 L92 122 L92 102 Z" fill="#053d22" />
        <path d="M530 106 L508 122 L508 102 Z" fill="#053d22" />
        <path d="M70 40 Q300 -4 530 40 L530 106 Q300 62 70 106 Z" fill={`url(#c46g${u})`} stroke={`url(#c46gold${u})`} strokeWidth="5" strokeLinejoin="round" />
        {/* เส้นโค้งกลางแถบโบว์ ให้ตัวหนังสือโค้งตามโบว์ */}
        <path id={`c46p${u}`} d="M40 94 Q300 46 560 94" fill="none" />
        <text fontFamily="Sarabun, sans-serif" fontWeight={800} fontSize={long ? 38 : 44} letterSpacing={long ? 1 : 3} textAnchor="middle" fill="#000" fillOpacity="0.28" transform="translate(0 2.5)">
          <textPath href={`#c46p${u}`} startOffset="50%">{text}</textPath>
        </text>
        <text fontFamily="Sarabun, sans-serif" fontWeight={800} fontSize={long ? 38 : 44} letterSpacing={long ? 1 : 3} textAnchor="middle" fill="#fff">
          <textPath href={`#c46p${u}`} startOffset="50%">{text}</textPath>
        </text>
      </svg>
    </div>
  );
}
const PROJECT = "โครงงานคุณธรรม 4+6 \u201Cไตรธารใสปิ๊ง เวรเช้าไม่เท\u201D";
const PREFS_KEY = "cert46_prefs";

const thaiLongDate = (key: string) => {
  const d = parseLocalDate(key);
  const month = d.toLocaleDateString("th-TH", { month: "long" });
  return `${d.getDate()} ${month} พ.ศ. ${d.getFullYear() + 543}`;
};
// หาชื่อเต็ม (คำนำหน้า + ชื่อ + นามสกุล) จากรายชื่อนักเรียน ด้วยชื่อที่เก็บไว้ในกลุ่มสภา
const PREFIX_RE = /^(เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.|นางสาว|นาย|น\.ส\.)\s*/;
const matchStudent = (raw: string, students: Student46[], homeClass: string): { text: string; warn?: string } => {
  const name = String(raw || "").trim();
  if (!name) return { text: "" };
  const parts = name.replace(PREFIX_RE, "").trim().split(/\s+/);
  const [first, last] = [parts[0], parts.slice(1).join(" ")];
  let found = students.filter((s) => s.active && s.first.trim() === first && (!last || s.last.trim() === last));
  if (found.length > 1 && homeClass) {
    const same = found.filter((s) => s.grade === homeClass);
    if (same.length === 1) found = same;
  }
  if (found.length === 1) {
    const s = found[0];
    return { text: `${s.prefix}${s.first} ${s.last}`.trim() };
  }
  return {
    text: name,
    warn: found.length > 1 ? `มีนักเรียนชื่อ "${first}" มากกว่า 1 คน กรุณาใส่ชื่อ-นามสกุลให้ถูกคน` : `ไม่พบ "${name}" ในรายชื่อนักเรียน กรุณาตรวจชื่อ-นามสกุล`,
  };
};

// แยกยศ/คำนำหน้าออกจากชื่อ (เหมือนในรายงาน) เช่น "ว่าที่ ร.ท. เชียงรุ้ง ธิป่าหนาด" -> ยศ "ว่าที่ ร.ท." ชื่อ "เชียงรุ้ง ธิป่าหนาด"
const splitRank = (full: string) => {
  const m = (full || "").trim().match(/^((?:ว่าที่\s*)?(?:ร\.[ตทอ]\.|พ\.[ตทอ]\.|ด\.[ตทอ]\.|นาย|นาง(?:สาว)?|ดร\.|ผศ\.|รศ\.|ศ\.)(?:\s*หญิง)?)\s+(.+)$/);
  return m ? { rank: m[1].replace(/\s+/g, " "), name: m[2] } : { rank: "", name: (full || "").trim() };
};

// ชื่อกลุ่มสภา เช่น สภา03 -> คณะกรรมการสภานักเรียน กลุ่มที่ 3
const councilName = (account: string) => {
  const n = account.match(/\d+/);
  return n ? `คณะกรรมการสภานักเรียน กลุ่มที่ ${Number(n[0])}` : `คณะกรรมการสภานักเรียน ${account}`;
};

const readPrefs = (): { teacher?: string; startNo?: number; from?: string } => {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
  } catch {
    return {};
  }
};

const useCertFonts = () => {
  useEffect(() => {
    if (document.getElementById("cert46-fonts")) return;
    const l = document.createElement("link");
    l.id = "cert46-fonts";
    l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700;800&display=swap";
    document.head.appendChild(l);
  }, []);
};

// ---------------------------------------------------------------- ตัวเกียรติบัตร 1 ใบ
function CertCard({
  c,
  no,
  date,
  logo,
  teacher,
  director,
}: {
  c: Cert;
  no: string;
  date: string;
  logo: string;
  teacher: string;
  director: string;
}) {
  const weekly = c.kind === "weekly";
  return (
    <div className="cert46-card" data-kind={c.kind}>
      <img src={FRAME} alt="" className="cert46-frame" />
      <Ribbon text={weekly ? "ใบประกาศชมเชย" : "เกียรติบัตร"} />
      {!weekly && no && <div className="cert46-no">ที่ {no}</div>}
      <div className="cert46-body">
        {logo && <img src={logo} alt="" className="cert46-logo" />}
        <div className="cert46-school">โรงเรียนไตรธารวิทยา</div>
        <div className="cert46-line">{weekly ? "ขอชื่นชม" : "ขอมอบเกียรติบัตรฉบับนี้ให้ไว้เพื่อแสดงว่า"}</div>
        <div className="cert46-name">{c.recipient}</div>
        {c.members && <div className="cert46-members">{c.members}</div>}
        <div className="cert46-award">
          <span className="cert46-pre">ได้รับรางวัล</span> {c.award}
        </div>
        <div className="cert46-detail">{c.detail}</div>
        <div className="cert46-detail">{c.period}</div>
        <div className="cert46-detail">ภายใต้{PROJECT}</div>
        {!weekly && <div className="cert46-line">ขอให้มีความสุข ความเจริญ และเป็นแบบอย่างที่ดีสืบไป</div>}
        {!weekly && <div className="cert46-date">ให้ไว้ ณ วันที่ {thaiLongDate(date)}</div>}
        {weekly ? (
          <div className="cert46-signs cert46-signs-one">
            <div>
              <div className="cert46-signline" />
              <div className="cert46-from">สภานักเรียนโรงเรียนไตรธารวิทยา</div>
            </div>
          </div>
        ) : (
          <div className="cert46-signs">
            <div>
              <div className="cert46-signdots">ลงชื่อ ........................................</div>
              <div>( {teacher || "........................................"} )</div>
              <div className="cert46-signrole">ครูผู้รับผิดชอบโครงการ</div>
            </div>
            <div>
              {/* แบบเดียวกับรายงาน: ผู้มียศ เช่น ว่าที่ ร.ท. เขียนยศแทนคำว่า "ลงชื่อ" แล้ววงเล็บเฉพาะชื่อ */}
              <div className="cert46-signdots">{splitRank(director).rank || "ลงชื่อ"} ........................................</div>
              <div>( {splitRank(director).name || "........................................"} )</div>
              <div className="cert46-signrole">ผู้อำนวยการโรงเรียนไตรธารวิทยา</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- คิดผู้ได้รับ
const termLabel = (from: string) => {
  // ภาคเรียนที่ 1 = พ.ค.-ต.ค., ภาคเรียนที่ 2 = พ.ย.-มี.ค. (ปีการศึกษาเริ่มเดือนพฤษภาคม)
  const f = parseLocalDate(from);
  const termNo = f.getMonth() >= 4 && f.getMonth() <= 9 ? 1 : 2;
  const acYear = f.getFullYear() + 543 - (f.getMonth() < 4 ? 1 : 0);
  return `ภาคเรียนที่ ${termNo} ปีการศึกษา ${acYear}`;
};

/** เกียรติบัตรประจำเดือน: อันดับ 1-3 + ห้องพัฒนาดีเด่น (จากคะแนนรวม 50/30/20) + สภาตรวจเวรดีเด่นประจำเดือน */
const buildMonthly = (
  month: string,
  awards: ReturnType<typeof monthlyAwards>,
  data: Data46,
  schedules: MonthlySchedule[],
  insp: Insp[]
): Cert[] => {
  const period = `ประจำเดือน${thaiMonth(month)}`;
  const out: Cert[] = awards.top.map(({ row, rank }) => ({
    key: `m-top-${row.zone}`,
    kind: "official",
    group: "zone",
    award: `ดูแลเขตพื้นที่รับผิดชอบดีเยี่ยม อันดับที่ ${rank}`,
    recipient: `นักเรียนชั้น${fullGrade(row.grade)}`,
    detail: `จากการดูแลความสะอาดเขตพื้นที่รับผิดชอบที่ ${row.zone} ได้คะแนนรวมร้อยละ ${row.total}`,
    period,
    include: true,
  }));
  awards.improved.forEach(({ row, before }) =>
    out.push({
      key: `m-imp-${row.zone}`,
      kind: "official",
      group: "zone",
      award: "พัฒนาการดูแลเขตพื้นที่รับผิดชอบดีเด่น",
      recipient: `นักเรียนชั้น${fullGrade(row.grade)}`,
      detail: `เขตพื้นที่รับผิดชอบที่ ${row.zone} มีคะแนนรวมเพิ่มขึ้นจากเดือนก่อน ร้อยละ ${before} เป็นร้อยละ ${row.total}`,
      period,
      include: true,
    })
  );
  const [from, to] = monthRange(month);
  // สภานักเรียนตรวจเวรดีเด่น: ไม่เกิน 3 กลุ่ม (คะแนนเท่ากันได้ทุกกลุ่ม) ต้องตรวจเองร้อยละ 80 ขึ้นไป
  // นับเฉพาะผลตรวจที่ครูอนุมัติแล้ว แล้วออกเกียรติบัตรให้สมาชิกรายคน
  const approvedOnly = insp.filter((i) => i.status === "approved");
  const passed = computeCouncilActivity(data, schedules, approvedOnly, from, to)
    .list.filter((g) => g.percent !== null && g.percent >= 80 && g.known >= 3)
    .sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0) || a.account.localeCompare(b.account, "th"));
  const topValues = [...new Set(passed.map((g) => g.percent))].slice(0, 3);
  passed
    .filter((g) => topValues.includes(g.percent))
    .forEach((g) => {
      const names = (g.members.filter((n) => String(n).trim()).length ? g.members : readGroupMembers(g.account)).filter((n) => String(n).trim());
      const groupLabel = councilName(g.account);
      const list = names.length ? names : [""];
      list.forEach((raw, k) => {
        const m = matchStudent(raw, data.students ?? [], g.homeClass);
        out.push({
          key: `m-cc-${g.account}-${k}`,
          kind: "official",
          group: "council",
          award: "สภานักเรียนตรวจเวรดีเด่น",
          recipient: m.text || groupLabel,
          members: groupLabel,
          detail: `ตั้งใจปฏิบัติหน้าที่ตรวจเวรด้วยตนเองอย่างสม่ำเสมอ ร้อยละ ${g.percent}`,
          period,
          include: true,
          warn: names.length ? m.warn : "ยังไม่มีรายชื่อสมาชิกกลุ่มนี้ ใส่ชื่อนักเรียนก่อนพิมพ์",
        });
      });
    });
  return out;
};

/** เกียรติบัตรปลายภาคเรียน: ห้องมาทำเวรสม่ำเสมอ (ร้อยละ 90 ขึ้นไป อย่างน้อย 10 วันที่เช็กชื่อ) */
const buildTerm = (data: Data46, from: string, to: string): Cert[] => {
  const out: Cert[] = [];
  ZONE_GRADES.forEach((g, i) => {
    const rows = data.attendance.filter((a) => a.zoneId === i + 1 && a.date >= from && a.date <= to);
    const p = pct(rows.reduce((s, a) => s + a.present, 0), rows.reduce((s, a) => s + a.total, 0));
    if (rows.length >= 10 && p !== null && p >= 90)
      out.push({
        key: `t-att-${i + 1}`,
        kind: "official",
        group: "term",
        award: "มาปฏิบัติหน้าที่เวรอย่างสม่ำเสมอ",
        recipient: `นักเรียนชั้น${fullGrade(g)}`,
        detail: `มาปฏิบัติหน้าที่เวรร้อยละ ${p} ตลอดภาคเรียน`,
        period: termLabel(from),
        include: true,
      });
  });
  return out;
};

// ---------------------------------------------------------------- หน้าแอดมิน
export default function Certificates46({ inspections, schoolLogo }: { inspections: Insp[]; schoolLogo: string }) {
  useCertFonts();
  const prefs = readPrefs();
  const today = todayKey();
  const [month, setMonth] = useState(defaultAwardMonth);
  const { data, error, result } = useMonthlyResult(month, inspections);
  const [from, setFrom] = useState(prefs.from || "2026-11-02");
  const [to, setTo] = useState(today);
  const [date, setDate] = useState(today);
  const [startNo, setStartNo] = useState<number>(prefs.startNo || 1);
  const [teacher, setTeacher] = useState(prefs.teacher || "");
  const [schedules, setSchedules] = useState<MonthlySchedule[] | null>(null);
  const [certs, setCerts] = useState<Cert[]>([]);
  const [printKind, setPrintKind] = useState<"" | Group>("");
  const [printed, setPrinted] = useState<{ group: Group; next: number } | null>(null);

  // ตารางเวรสภาของเดือนที่เลือก (ใช้ดูว่ากลุ่มไหนตรวจเอง)
  useEffect(() => {
    let alive = true;
    const [mf, mt] = monthRange(month);
    Promise.all(monthsBetween(mf, mt).map((m) => loadSchedule(m.year, m.month))).then((l) => {
      if (alive) setSchedules(l.filter((x): x is MonthlySchedule => Boolean(x)));
    });
    return () => {
      alive = false;
    };
  }, [month]);

  const director = useMemo(() => data?.teachers.find((t) => t.role === "director")?.name || "", [data]);
  // สถานะสภานักเรียนของเดือนที่เลือก (แสดงเสมอ แม้ยังไม่มีกลุ่มผ่านเกณฑ์)
  const councilStatus = useMemo(() => {
    if (!data || !schedules) return null;
    const [mf, mt] = monthRange(month);
    return computeCouncilActivity(data, schedules, inspections.filter((i) => i.status === "approved"), mf, mt);
  }, [data, schedules, inspections, month]);
  const [preview, setPreview] = useState<{ c: Cert; no: string } | null>(null);
  useEffect(() => {
    if (!preview) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPreview(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview]);
  useEffect(() => {
    if (!teacher && data) setTeacher(data.teachers.find((t) => t.id === "T06")?.name || "");
  }, [data, teacher]);

  const rebuild = () => {
    if (data && schedules && result) setCerts([...buildMonthly(month, result.awards, data, schedules, inspections), ...buildTerm(data, from, to)]);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(rebuild, [data, schedules, result, inspections, from, to]);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ teacher, startNo, from }));
    } catch {
      // ไม่จำค่าได้ก็ไม่เป็นไร
    }
  }, [teacher, startNo, from]);

  // เลขที่: นับใหม่ในแต่ละชุดจากเลขที่เริ่มต้น (พิมพ์ทีละชุด)
  const numbered = useMemo(() => {
    const be = parseLocalDate(date).getFullYear() + 543;
    // เลขที่ต่อเนื่องกันทุกชุด (เขตพื้นที่ -> สภานักเรียน -> ปลายภาค) ไม่ซ้ำกัน
    let n = startNo;
    return certs.map((c) => (c.include ? `${n++}/${be}` : ""));
  }, [certs, startNo, date]);

  const doPrint = (group: Group) => {
    const nums = certs.map((c, i) => (c.group === group && c.include ? parseInt(numbered[i]) : 0)).filter(Boolean);
    const next = nums.length ? Math.max(...nums) + 1 : startNo;
    setPrintKind(group);
    document.body.classList.add("cert46-printing");
    // รอรูปกรอบและฟอนต์โหลดก่อนสั่งพิมพ์
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.body.classList.remove("cert46-printing");
        setPrintKind("");
        setPrinted({ group, next });
      }, 500);
    }, 900);
  };

  const card = "rounded-3xl border border-emerald-100 bg-white p-4 sm:p-5";
  if (error) return <p className={card}>โหลดข้อมูลไม่สำเร็จ: {error}</p>;
  if (!data || !schedules || !result) return <p className="py-10 text-center text-slate-500">กำลังคิดรายชื่อผู้ได้รับเกียรติบัตร...</p>;

  const set = (i: number, patch: Partial<Cert>) => setCerts((l) => l.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const zone = certs.map((c, i) => ({ c, i })).filter((x) => x.c.group === "zone");
  const council = certs.map((c, i) => ({ c, i })).filter((x) => x.c.group === "council");
  const term = certs.map((c, i) => ({ c, i })).filter((x) => x.c.group === "term");
  const input = "w-full min-w-0 rounded-xl border border-emerald-200 p-2 text-sm";

  // เรียกเป็นฟังก์ชัน (ไม่ใช่ <List />) เพื่อให้ช่องพิมพ์ไม่หลุดโฟกัสทุกครั้งที่พิมพ์
  const renderList = (rows: { c: Cert; i: number }[], empty: string) => (
    <div className="space-y-2">
      {rows.length === 0 && <p className="rounded-2xl bg-slate-50 p-3 text-sm text-slate-500">{empty}</p>}
      {rows.map(({ c, i }) => (
        <div key={c.key} className={`rounded-2xl border p-3 ${c.include ? "border-emerald-200 bg-emerald-50/40" : "border-slate-200 bg-slate-50 opacity-60"}`}>
          <div className="flex items-start gap-2">
            <input type="checkbox" checked={c.include} onChange={(e) => set(i, { include: e.target.checked })} className="mt-1 h-5 w-5 accent-emerald-600" aria-label="พิมพ์ใบนี้" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">{c.award}</span>
                {numbered[i] && <span className="text-xs text-slate-500">ที่ {numbered[i]}</span>}
                <button type="button" onClick={() => setPreview({ c, no: numbered[i] || "" })} className="ml-auto inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 hover:bg-indigo-100">
                  <Eye className="h-3.5 w-3.5" /> ดูตัวอย่าง
                </button>
              </div>
              <input className={input} value={c.recipient} onChange={(e) => set(i, { recipient: e.target.value, warn: undefined })} aria-label="ชื่อผู้ได้รับ" />
              {c.members !== undefined && <input className={input} value={c.members} onChange={(e) => set(i, { members: e.target.value })} aria-label="บรรทัดใต้ชื่อ" />}
              {c.warn && <p className="rounded-lg bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">โปรดตรวจ: {c.warn}</p>}
              <p className="text-xs text-slate-500">{c.detail} · {c.period}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
  const printBtn = (group: Group, rows: { c: Cert }[]) => (
    <>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => doPrint(group)} disabled={!rows.some((x) => x.c.include)} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 font-bold text-white disabled:opacity-50 sm:flex-none">
          <Printer className="h-5 w-5" /> {group === "zone" ? "พิมพ์เกียรติบัตรเขตพื้นที่" : group === "council" ? "พิมพ์เกียรติบัตรสภานักเรียน" : "พิมพ์เกียรติบัตรปลายภาค"}
        </button>
        <button type="button" onClick={rebuild} className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-100 px-4 py-3 font-bold text-slate-600">
          <RefreshCw className="h-4 w-4" /> คิดรายชื่อใหม่
        </button>
      </div>
      {printed?.group === group && (
        <p className="mt-2 rounded-xl bg-amber-50 p-2 text-sm text-amber-800">
          ถ้าพิมพ์เรียบร้อยแล้ว ครั้งต่อไปให้เปลี่ยน "เลขที่เริ่มต้น" เป็น <b>{printed.next}</b>{" "}
          <button type="button" className="font-bold text-emerald-700 underline" onClick={() => { setStartNo(printed.next); setPrinted(null); }}>
            เปลี่ยนให้เลย
          </button>
        </p>
      )}
    </>
  );

  const printList = certs.map((c, i) => ({ c, i })).filter((x) => x.c.include && x.c.group === printKind);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className={card}>
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100">
            <Award className="h-5 w-5 text-amber-600" />
          </span>
          เกียรติบัตร
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          ระบบคิดผู้ได้รับจากคะแนนเวรประจำเดือน (สภานักเรียน 50% · ครู 30% · มาทำเวรครบ 20%) ครูติ๊กออกหรือแก้ข้อความได้ก่อนพิมพ์
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <label className="min-w-0">
            <span className="mb-1 block text-xs font-bold text-slate-600">วันที่ในเกียรติบัตร</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={input} />
          </label>
          <label className="min-w-0">
            <span className="mb-1 block text-xs font-bold text-slate-600">เลขที่เริ่มต้น</span>
            <input type="number" min={1} value={startNo} onChange={(e) => setStartNo(Math.max(1, Number(e.target.value) || 1))} className={input} />
          </label>
          <label className="col-span-2 min-w-0">
            <span className="mb-1 block text-xs font-bold text-slate-600">ครูผู้รับผิดชอบโครงการ (ลงนาม)</span>
            <input value={teacher} onChange={(e) => setTeacher(e.target.value)} className={input} />
          </label>
        </div>
        <p className="mt-2 text-xs text-slate-500">ผู้ลงนามอีกท่าน: {director || "ยังไม่มีชื่อ ผอ. ในข้อมูลครู"} (ผู้อำนวยการ)</p>
      </div>

      <div className={card}>
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-lg font-bold">1. เกียรติบัตรเขตพื้นที่รับผิดชอบ (ประจำเดือน)</h3>
            <p className="text-xs text-slate-500">มอบสัปดาห์แรกของเดือน · ดูแลเขตพื้นที่รับผิดชอบดีเยี่ยม อันดับ 1-3 · พัฒนาการดูแลเขตพื้นที่ดีเด่น 1 ห้อง · ห้องละ 1 ใบ</p>
          </div>
          <select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="เลือกเดือน" className="rounded-xl border border-emerald-200 bg-white p-2 text-sm font-semibold">
            {recentMonths().map((m) => (
              <option key={m} value={m}>
                {thaiMonth(m)}
              </option>
            ))}
          </select>
        </div>
        {result.ongoing && <p className="mb-2 rounded-xl bg-amber-50 p-2 text-xs font-semibold text-amber-800">เดือนนี้ยังไม่จบ รายชื่ออาจเปลี่ยน ควรพิมพ์หลังสิ้นเดือน</p>}
        {renderList(zone, `ยังไม่มีห้องที่ผ่านเกณฑ์ในเดือนนี้ (ต้องมีผลตรวจที่อนุมัติแล้วอย่างน้อย ${result.minDays} วัน)`)}
        {printBtn("zone", zone)}
      </div>

      <div className={card}>
        <div className="mb-3">
          <h3 className="text-lg font-bold">2. เกียรติบัตรสภานักเรียนตรวจเวรดีเด่น (ประจำเดือน{thaiMonth(month)})</h3>
          <p className="text-xs text-slate-500">ไม่เกิน 3 กลุ่ม · ตรวจเขตของกลุ่มตัวเองร้อยละ 80 ขึ้นไป · ออกใบให้สมาชิกรายคน · เปลี่ยนเดือนได้ที่หัวข้อ 1</p>
        </div>
        {renderList(council, "ยังไม่มีกลุ่มที่ผ่านเกณฑ์ในเดือนนี้ (ดูสถานะแต่ละกลุ่มด้านล่าง)")}
        {printBtn("council", council)}
        {councilStatus && (() => {
          const list = [...councilStatus.list].sort((x, y) => (y.percent ?? -1) - (x.percent ?? -1) || x.account.localeCompare(y.account, "th"));
          const ok = list.filter((g) => g.percent !== null && g.percent >= 80 && g.known >= 3);
          const top = [...new Set(ok.map((g) => g.percent))].slice(0, 3);
          const winners = new Set(ok.filter((g) => top.includes(g.percent)).map((g) => g.account));
          const sampleGroup = list[0];
          const sampleName = sampleGroup ? matchStudent(sampleGroup.members[0] || "", data.students ?? [], sampleGroup.homeClass).text : "";
          const sample: Cert = {
            key: "sample",
            kind: "official",
            group: "council",
            award: "สภานักเรียนตรวจเวรดีเด่น",
            recipient: sampleName || "ชื่อ-นามสกุลนักเรียน",
            members: sampleGroup ? councilName(sampleGroup.account) : "คณะกรรมการสภานักเรียน กลุ่มที่ 1",
            detail: "ตั้งใจปฏิบัติหน้าที่ตรวจเวรด้วยตนเองอย่างสม่ำเสมอ ร้อยละ 100",
            period: `ประจำเดือน${thaiMonth(month)}`,
            include: true,
          };
          return (
            <div className="mt-4 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-3">
              <h4 className="font-bold text-indigo-900">สภานักเรียนตรวจเวรดีเด่น · สถานะเดือน{thaiMonth(month)}</h4>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                นับเฉพาะวันที่ตรวจเขตของกลุ่มตัวเอง และผลที่ครูอนุมัติแล้ว · ได้รางวัลเมื่อตรวจเองร้อยละ 80 ขึ้นไป (อย่างน้อย 3 วัน) และอยู่ใน 3 อันดับแรก ·
                ระบบเริ่มเก็บชื่อผู้ส่งผลตั้งแต่ {thaiLongDate(councilStatus.logStart)} · เดือนนี้นับได้ {councilStatus.days} วันเรียน
              </p>
              {councilStatus.days === 0 && (
                <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs font-semibold text-amber-800">
                  ยังไม่มีวันเรียนให้นับในเดือนนี้ เพราะระบบเพิ่งเริ่มเก็บชื่อผู้ส่งผลตรวจ จะเริ่มนับตั้งแต่วันเรียนถัดไป
                </p>
              )}
              <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                {list.map((g) => (
                  <div key={g.account} className={`flex items-center justify-between gap-2 rounded-xl border bg-white px-2.5 py-1.5 text-sm ${winners.has(g.account) ? "border-emerald-300" : "border-slate-200"}`}>
                    <span className="min-w-0 truncate">
                      <b>{g.account}</b> <span className="text-xs text-slate-500">ตรวจเอง {g.self}/{g.known} วัน</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${winners.has(g.account) ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-500"}`}>
                      {g.percent === null ? "ยังไม่มีข้อมูล" : winners.has(g.account) ? `${g.percent}% ได้รางวัล` : `${g.percent}%`}
                    </span>
                  </div>
                ))}
              </div>
              <button type="button" onClick={() => setPreview({ c: sample, no: "ตัวอย่าง" })} className="mt-2 inline-flex items-center gap-1 rounded-full bg-indigo-50 px-3 py-1.5 text-sm font-bold text-indigo-700 hover:bg-indigo-100">
                <Eye className="h-4 w-4" /> ดูตัวอย่างเกียรติบัตรสภานักเรียน (รายคน)
              </button>
            </div>
          );
        })()}
      </div>

      <div className={card}>
        <div className="mb-3">
          <h3 className="text-lg font-bold">3. เกียรติบัตรปลายภาคเรียน <span className="text-sm font-normal text-slate-500">(ไม่บังคับ)</span></h3>
          <p className="text-xs text-slate-500">มาปฏิบัติหน้าที่เวรอย่างสม่ำเสมอ (มาทำเวรร้อยละ 90 ขึ้นไป ตลอดภาคเรียน) · ถ้ามอบรายเดือนแล้ว จะไม่พิมพ์ชุดนี้ก็ได้</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <label className="min-w-0">
              <span className="mb-1 block text-xs font-bold text-slate-600">นับตั้งแต่</span>
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={input} />
            </label>
            <label className="min-w-0">
              <span className="mb-1 block text-xs font-bold text-slate-600">ถึง</span>
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={input} />
            </label>
          </div>
        </div>
        {renderList(term, "ยังไม่มีห้องที่ผ่านเกณฑ์ในช่วงนี้")}
        {printBtn("term", term)}
      </div>

      {preview &&
        createPortal(
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm" onClick={() => setPreview(null)} role="dialog" aria-modal="true" aria-label="ตัวอย่างเกียรติบัตร">
            <div className="w-full max-w-3xl" onClick={(e) => e.stopPropagation()}>
              <div className="mb-2 flex items-center justify-between gap-2 text-white">
                <span className="min-w-0 truncate text-sm font-bold">ตัวอย่าง: {preview.c.recipient}</span>
                <button type="button" onClick={() => setPreview(null)} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-sm font-bold text-slate-700">
                  <X className="h-4 w-4" /> ปิด
                </button>
              </div>
              <div className="cert46-preview shadow-2xl">
                <CertCard c={preview.c} no={preview.no} date={date} logo={schoolLogo} teacher={teacher} director={director} />
              </div>
              <p className="mt-2 text-center text-xs text-white/80">แตะนอกกรอบหรือกด "ปิด" เพื่อกลับ</p>
            </div>
          </div>,
          document.body,
        )}

      {printKind &&
        createPortal(
          <div id="cert46-print" data-kind="official">
            <style>{`@page { size: A4 landscape; margin: 0; }`}</style>
            {printList.map(({ c, i }) => (
              <CertCard key={c.key} c={c} no={numbered[i]} date={date} logo={schoolLogo} teacher={teacher} director={director} />
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}

