/**
 * เกียรติบัตร โครงงานคุณธรรม 4+6 (ไม่มีธงเขียว)
 * - ทุกสัปดาห์: ใบประกาศชมเชย "เขตใสปิ๊งประจำสัปดาห์" (ครึ่ง A4 พิมพ์ได้ 2 ใบต่อแผ่น ไม่ต้องให้ ผอ. เซ็น)
 * - สิ้นภาคเรียน: เกียรติบัตร A4 แนวนอน มีเลขที่และลายเซ็น ผอ.
 *   1) ห้องเรียนสะอาดดีเยี่ยม อันดับ 1-3  2) ห้องมาทำเวรสม่ำเสมอ (90% ขึ้นไป)
 *   3) ห้องพัฒนาดีเด่น (เทียบภาคเรียนที่ 1)  4) สภานักเรียนตรวจเวรดีเด่น (ตรวจเอง 80% ขึ้นไป)
 * ระบบคิดผู้ได้รับจากข้อมูลจริง แอดมินตรวจ/แก้ข้อความ/ติ๊กออกได้ก่อนพิมพ์
 */
import React, { useEffect, useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Award, Printer, RefreshCw } from "lucide-react";
import { parseLocalDate } from "./date-utils";
import { addDays, pct, todayKey, useData46, weekStartOf, zoneScores, ZONE_GRADES } from "./Duty46";
import type { Data46 } from "./Duty46";
import { computeCouncilActivity, loadSchedule, monthsBetween } from "./CouncilActivity46";
import type { InspectionLite } from "./CouncilActivity46";
import type { MonthlySchedule } from "./CouncilScheduleWidget";

type Insp = InspectionLite & { score: string | number | null };
type Cert = {
  key: string;
  kind: "weekly" | "official";
  award: string;
  recipient: string;
  members?: string;
  detail: string;
  period: string;
  include: boolean;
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
const BASELINE: [string, string] = ["2026-05-01", "2026-10-15"];
const PREFS_KEY = "cert46_prefs";

const thaiLongDate = (key: string) => {
  const d = parseLocalDate(key);
  const month = d.toLocaleDateString("th-TH", { month: "long" });
  return `${d.getDate()} ${month} พ.ศ. ${d.getFullYear() + 543}`;
};
// ช่วงวันของสัปดาห์ เช่น 14 - 18 ธันวาคม 2569 (ข้ามเดือนจะเขียนเดือนทั้งสองฝั่ง)
const thaiRange = (a: string, b: string) => {
  const d1 = parseLocalDate(a), d2 = parseLocalDate(b);
  const m = (d: Date) => d.toLocaleDateString("th-TH", { month: "long" });
  const y = (d: Date) => d.getFullYear() + 543;
  if (d1.getMonth() === d2.getMonth()) return `${d1.getDate()} - ${d2.getDate()} ${m(d2)} ${y(d2)}`;
  return `${d1.getDate()} ${m(d1)}${y(d1) !== y(d2) ? ` ${y(d1)}` : ""} - ${d2.getDate()} ${m(d2)} ${y(d2)}`;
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
        <div className="cert46-line">{weekly ? "ขอชื่นชม" : "มอบเกียรติบัตรฉบับนี้ไว้เพื่อแสดงว่า"}</div>
        <div className="cert46-name">{c.recipient}</div>
        {c.members && <div className="cert46-members">{c.members}</div>}
        <div className="cert46-award">
          <span className="cert46-pre">ได้รับรางวัล</span> {c.award}
        </div>
        <div className="cert46-detail">{c.detail}</div>
        <div className="cert46-detail">{c.period}</div>
        <div className="cert46-detail">{PROJECT}</div>
        {!weekly && <div className="cert46-line">ขอให้มีความสุข ความเจริญ และเป็นแบบอย่างที่ดีต่อไป</div>}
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
              <div className="cert46-signline" />
              <div>({teacher || "................................................"})</div>
              <div>ครูผู้รับผิดชอบโครงการ</div>
            </div>
            <div>
              <div className="cert46-signline" />
              <div>({director || "................................................"})</div>
              <div>ผู้อำนวยการโรงเรียนไตรธารวิทยา</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- คิดผู้ได้รับ
const buildCandidates = (
  data: Data46,
  schedules: MonthlySchedule[],
  insp: Insp[],
  week: string,
  from: string,
  to: string
): Cert[] => {
  const approved = insp.filter((i) => i.status === "approved");
  const out: Cert[] = [];
  // ภาคเรียนที่ 1 = พ.ค.-ต.ค., ภาคเรียนที่ 2 = พ.ย.-มี.ค. (ปีการศึกษาเริ่มเดือนพฤษภาคม)
  const f = parseLocalDate(from);
  const termNo = f.getMonth() >= 4 && f.getMonth() <= 9 ? 1 : 2;
  const acYear = f.getFullYear() + 543 - (f.getMonth() < 4 ? 1 : 0);
  const year = `ภาคเรียนที่ ${termNo} ปีการศึกษา ${acYear}`;

  // 1) เขตใสปิ๊งประจำสัปดาห์
  const wEnd = addDays(week, 4);
  const ws = zoneScores(approved, week, wEnd).filter((z) => z.percent !== null);
  const wMax = Math.max(-1, ...ws.map((z) => z.percent ?? -1));
  ws.filter((z) => z.percent === wMax).forEach((z) =>
    out.push({
      key: `w-${z.zone}`,
      kind: "weekly",
      award: "เขตใสปิ๊งประจำสัปดาห์",
      recipient: `นักเรียนชั้น${fullGrade(z.grade)}`,
      detail: `ดูแลเขตรับผิดชอบที่ ${z.zone} ได้สะอาดเรียบร้อย มีคะแนนเฉลี่ยร้อยละ ${z.percent}`,
      period: `ประจำสัปดาห์วันที่ ${thaiRange(week, wEnd)}`,
      include: true,
    })
  );

  // 2) ห้องเรียนสะอาดดีเยี่ยม อันดับ 1-3 (นับเฉพาะเขตที่มีผลตรวจอย่างน้อย 3 วัน)
  const term = zoneScores(approved, from, to).filter((z) => z.percent !== null && z.count >= 3);
  const sorted = [...term].sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0));
  const distinct = [...new Set(sorted.map((z) => z.percent))].slice(0, 3);
  sorted
    .filter((z) => distinct.includes(z.percent))
    .forEach((z) => {
      const rank = distinct.indexOf(z.percent) + 1;
      out.push({
        key: `top-${z.zone}`,
        kind: "official",
        award: `ห้องเรียนสะอาดดีเยี่ยม อันดับที่ ${rank}`,
        recipient: `นักเรียนชั้น${fullGrade(z.grade)}`,
        detail: `มีคะแนนการทำเวรเฉลี่ยร้อยละ ${z.percent}`,
        period: year,
        include: true,
      });
    });

  // 3) ห้องมาทำเวรสม่ำเสมอ (ร้อยละ 90 ขึ้นไป อย่างน้อย 3 วันที่เช็กชื่อ)
  ZONE_GRADES.forEach((g, i) => {
    const rows = data.attendance.filter((a) => a.zoneId === i + 1 && a.date >= from && a.date <= to);
    const p = pct(rows.reduce((s, a) => s + a.present, 0), rows.reduce((s, a) => s + a.total, 0));
    if (rows.length >= 3 && p !== null && p >= 90)
      out.push({
        key: `att-${i + 1}`,
        kind: "official",
        award: "ห้องเรียนมาทำเวรสม่ำเสมอ",
        recipient: `นักเรียนชั้น${fullGrade(g)}`,
        detail: `มาทำเวรอย่างสม่ำเสมอ คิดเป็นร้อยละ ${p}`,
        period: year,
        include: true,
      });
  });

  // 4) ห้องพัฒนาดีเด่น (คะแนนเพิ่มขึ้นมากที่สุดเมื่อเทียบกับภาคเรียนที่ 1)
  const base = zoneScores(insp, BASELINE[0], BASELINE[1]);
  const deltas = term
    .map((z) => ({ z, b: base[z.zone - 1].percent }))
    .filter((x) => x.b !== null)
    .map((x) => ({ ...x, d: (x.z.percent ?? 0) - (x.b ?? 0) }));
  const dMax = Math.max(0, ...deltas.map((x) => x.d));
  deltas
    .filter((x) => x.d > 0 && x.d === dMax)
    .forEach((x) =>
      out.push({
        key: `imp-${x.z.zone}`,
        kind: "official",
        award: "ห้องเรียนพัฒนาดีเด่น",
        recipient: `นักเรียนชั้น${fullGrade(x.z.grade)}`,
        detail: `มีคะแนนการทำเวรเพิ่มขึ้นจากร้อยละ ${x.b} เป็นร้อยละ ${x.z.percent}`,
        period: year,
        include: true,
      })
    );

  // 5) สภานักเรียนตรวจเวรดีเด่น (ตรวจเองร้อยละ 80 ขึ้นไป อย่างน้อย 3 วัน)
  const council = computeCouncilActivity(data, schedules, insp, from, to);
  council.list
    .filter((g) => g.percent !== null && g.percent >= 80 && g.known >= 3)
    .forEach((g) =>
      out.push({
        key: `cc-${g.account}`,
        kind: "official",
        award: "สภานักเรียนตรวจเวรดีเด่น",
        recipient: councilName(g.account),
        members: g.members.filter(Boolean).join("  ") || undefined,
        detail: `ปฏิบัติหน้าที่ตรวจเวรด้วยตนเอง คิดเป็นร้อยละ ${g.percent}`,
        period: year,
        include: true,
      })
    );
  return out;
};

// ---------------------------------------------------------------- หน้าแอดมิน
export default function Certificates46({ inspections, schoolLogo }: { inspections: Insp[]; schoolLogo: string }) {
  useCertFonts();
  const { data, error } = useData46();
  const prefs = readPrefs();
  const today = todayKey();
  const lastWeek = parseLocalDate(today).getDay() >= 5 || parseLocalDate(today).getDay() === 0 ? weekStartOf(today) : addDays(weekStartOf(today), -7);
  const [week, setWeek] = useState(lastWeek);
  const [from, setFrom] = useState(prefs.from || "2026-11-02");
  const [to, setTo] = useState(today);
  const [date, setDate] = useState(today);
  const [startNo, setStartNo] = useState<number>(prefs.startNo || 1);
  const [teacher, setTeacher] = useState(prefs.teacher || "");
  const [schedules, setSchedules] = useState<MonthlySchedule[] | null>(null);
  const [certs, setCerts] = useState<Cert[]>([]);
  const [printKind, setPrintKind] = useState<"" | "weekly" | "official">("");

  useEffect(() => {
    let alive = true;
    Promise.all(monthsBetween(from, to).map((m) => loadSchedule(m.year, m.month))).then((l) => {
      if (alive) setSchedules(l.filter((s): s is MonthlySchedule => Boolean(s)));
    });
    return () => {
      alive = false;
    };
  }, [from, to]);

  const director = useMemo(() => data?.teachers.find((t) => t.role === "director")?.name || "", [data]);
  useEffect(() => {
    if (!teacher && data) setTeacher(data.teachers.find((t) => t.id === "T06")?.name || "");
  }, [data, teacher]);

  const rebuild = () => {
    if (data && schedules) setCerts(buildCandidates(data, schedules, inspections, week, from, to));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(rebuild, [data, schedules, inspections, week, from, to]);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ teacher, startNo, from }));
    } catch {
      // ไม่จำค่าได้ก็ไม่เป็นไร
    }
  }, [teacher, startNo, from]);

  // เลขที่ ออกเฉพาะใบทางการที่ติ๊กไว้ เรียงตามรายการ
  const numbered = useMemo(() => {
    let n = startNo;
    const be = parseLocalDate(date).getFullYear() + 543;
    return certs.map((c) => (c.kind === "official" && c.include ? `${n++}/${be}` : ""));
  }, [certs, startNo, date]);

  const doPrint = (kind: "weekly" | "official") => {
    setPrintKind(kind);
    document.body.classList.add("cert46-printing");
    // รอรูปกรอบและฟอนต์โหลดก่อนสั่งพิมพ์
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.body.classList.remove("cert46-printing");
        setPrintKind("");
      }, 500);
    }, 900);
  };

  const card = "rounded-3xl border border-emerald-100 bg-white p-4 sm:p-5";
  if (error) return <p className={card}>โหลดข้อมูลไม่สำเร็จ: {error}</p>;
  if (!data || !schedules) return <p className="py-10 text-center text-slate-500">กำลังคิดรายชื่อผู้ได้รับเกียรติบัตร...</p>;

  const set = (i: number, patch: Partial<Cert>) => setCerts((l) => l.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const weekly = certs.map((c, i) => ({ c, i })).filter((x) => x.c.kind === "weekly");
  const official = certs.map((c, i) => ({ c, i })).filter((x) => x.c.kind === "official");
  const input = "w-full min-w-0 rounded-xl border border-emerald-200 p-2 text-sm";

  // เรียกเป็นฟังก์ชัน (ไม่ใช่ <List />) เพื่อให้ช่องพิมพ์ไม่หลุดโฟกัสทุกครั้งที่พิมพ์
  const renderList = (rows: { c: Cert; i: number }[]) => (
    <div className="space-y-2">
      {rows.length === 0 && <p className="rounded-2xl bg-slate-50 p-3 text-sm text-slate-500">ยังไม่มีผู้ผ่านเกณฑ์ในช่วงนี้</p>}
      {rows.map(({ c, i }) => (
        <div key={c.key} className={`rounded-2xl border p-3 ${c.include ? "border-emerald-200 bg-emerald-50/40" : "border-slate-200 bg-slate-50 opacity-60"}`}>
          <div className="flex items-start gap-2">
            <input type="checkbox" checked={c.include} onChange={(e) => set(i, { include: e.target.checked })} className="mt-1 h-5 w-5 accent-emerald-600" aria-label="พิมพ์ใบนี้" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">{c.award}</span>
                {numbered[i] && <span className="text-xs text-slate-500">ที่ {numbered[i]}</span>}
              </div>
              <input className={input} value={c.recipient} onChange={(e) => set(i, { recipient: e.target.value })} aria-label="ชื่อผู้ได้รับ" />
              {c.members !== undefined && <input className={input} value={c.members} onChange={(e) => set(i, { members: e.target.value })} aria-label="รายชื่อสมาชิก" />}
              <p className="text-xs text-slate-500">{c.detail} · {c.period}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );

  const printList = certs.map((c, i) => ({ c, i })).filter((x) => x.c.include && x.c.kind === printKind);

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
          ระบบคิดผู้ได้รับจากผลตรวจที่อนุมัติแล้ว การเช็กชื่อ และบัญชีสภาที่ส่งผลจริง ครูติ๊กออกหรือแก้ข้อความได้ก่อนพิมพ์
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
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold">1. ใบประกาศชมเชยเขตใสปิ๊ง (ทุกวันจันทร์)</h3>
            <p className="text-xs text-slate-500">ครึ่ง A4 พิมพ์ได้แผ่นละ 2 ใบ ไม่ต้องให้ ผอ. เซ็น พี่สภามอบหน้าเสาธงได้เลย</p>
          </div>
          <label className="text-sm">
            <span className="mr-1 text-xs font-bold text-slate-600">สัปดาห์ที่เริ่ม</span>
            <input type="date" value={week} onChange={(e) => setWeek(weekStartOf(e.target.value || today))} className="rounded-xl border border-emerald-200 p-2 text-sm" />
          </label>
        </div>
        {renderList(weekly)}
        <button type="button" onClick={() => doPrint("weekly")} disabled={!weekly.some((x) => x.c.include)} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 font-bold text-white disabled:opacity-50 sm:w-auto">
          <Printer className="h-5 w-5" /> พิมพ์ใบประกาศชมเชย
        </button>
      </div>

      <div className={card}>
        <div className="mb-3">
          <h3 className="text-lg font-bold">2. เกียรติบัตรสิ้นภาคเรียน (ผอ. ลงนาม)</h3>
          <p className="text-xs text-slate-500">ห้องสะอาดดีเยี่ยม 1-3 · ห้องมาทำเวรสม่ำเสมอ 90% ขึ้นไป · ห้องพัฒนาดีเด่น · สภานักเรียนตรวจเวรดีเด่น 80% ขึ้นไป</p>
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
        {renderList(official)}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => doPrint("official")} disabled={!official.some((x) => x.c.include)} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 font-bold text-white disabled:opacity-50 sm:flex-none">
            <Printer className="h-5 w-5" /> พิมพ์เกียรติบัตร
          </button>
          <button type="button" onClick={rebuild} className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-100 px-4 py-3 font-bold text-slate-600">
            <RefreshCw className="h-4 w-4" /> คิดรายชื่อใหม่
          </button>
        </div>
      </div>

      <div className={card}>
        <h3 className="mb-2 font-bold">ตัวอย่าง</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {certs
            .map((c, i) => ({ c, i }))
            .filter((x) => x.c.include)
            .slice(0, 4)
            .map(({ c, i }) => (
              <div key={c.key} className="cert46-preview">
                <CertCard c={c} no={numbered[i]} date={date} logo={schoolLogo} teacher={teacher} director={director} />
              </div>
            ))}
        </div>
      </div>

      {printKind &&
        createPortal(
          <div id="cert46-print" data-kind={printKind}>
            <style>{`@page { size: A4 ${printKind === "weekly" ? "portrait" : "landscape"}; margin: 0; }`}</style>
            {printList.map(({ c, i }) => (
              <CertCard key={c.key} c={c} no={numbered[i]} date={date} logo={schoolLogo} teacher={teacher} director={director} />
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}

