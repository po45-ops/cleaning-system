/**
 * คะแนนเวรประจำเดือน (ใช้จัดอันดับเกียรติบัตรรายเดือน)
 *   สภานักเรียนตรวจ 50% + ครูประเมิน 30% + มาทำเวรครบ 20%
 * ถ้าส่วนใดยังไม่มีข้อมูลในเดือนนั้น จะเกลี่ยน้ำหนักให้ส่วนที่มีข้อมูล (ห้องไม่เสียคะแนนเพราะไม่มีคนมาประเมิน)
 * ต้องมีผลตรวจของสภาฯ (ที่ครูอนุมัติแล้ว) อย่างน้อยตามจำนวนวันขั้นต่ำ จึงมีสิทธิ์ได้รางวัล
 */
import { formatDateKey, parseLocalDate } from "./date-utils";

export const ZONES = ["ป.1", "ป.2", "ป.3", "ป.4", "ป.5", "ป.6", "ม.1", "ม.2", "ม.3"];
export const WEIGHTS = { council: 50, teacher: 30, attendance: 20 } as const;
/** หัวข้อที่ครูประเมิน ข้อละ 0-2 คะแนน (รวม 8) */
export const TEACHER_ITEMS = ["พื้นสะอาด", "ไม่มีขยะตกค้าง", "โต๊ะเก้าอี้เรียบร้อย", "เก็บอุปกรณ์เข้าที่"] as const;
export const TEACHER_MAX = TEACHER_ITEMS.length * 2;

export type InspLite = { date: string; zoneId: string | number; score: string | number | null; status: string };
export type TeacherScore46 = { date: string; zoneId: number; teacherId: string; items: number[]; total: number; note: string };
export type AttLite = { date: string; zoneId: number; present: number; total: number };

export type MonthRow = {
  zone: number;
  grade: string;
  council: number | null;
  councilDays: number;
  teacher: number | null;
  teacherCount: number;
  attendance: number | null;
  attendanceDays: number;
  total: number | null;
  eligible: boolean;
};

const round = (n: number) => Math.round(n);

/** "2026-12" -> ["2026-12-01", "2026-12-31"] */
export const monthRange = (month: string): [string, string] => {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return [`${month}-01`, `${month}-${String(last).padStart(2, "0")}`];
};
export const prevMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};
export const monthOf = (dateKey: string) => dateKey.slice(0, 7);
/** ธ.ค. 2569 (ใช้ในหน้าจอ) */
export const thaiMonthShort = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return `${["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."][m - 1]} ${y + 543}`;
};

export const thaiMonth = (month: string) => {
  const d = parseLocalDate(`${month}-01`);
  return `${d.toLocaleDateString("th-TH", { month: "long" })} ${d.getFullYear() + 543}`;
};

/** จำนวนวันตรวจขั้นต่ำ: ครึ่งหนึ่งของวันเรียน (ไม่เกิน 8 วัน ไม่น้อยกว่า 3 วัน) */
export const minDaysFor = (schoolDayCount: number) => Math.max(3, Math.min(8, Math.ceil(schoolDayCount / 2)));

export function computeMonthly(
  inspections: InspLite[],
  teacherScores: TeacherScore46[],
  attendance: AttLite[],
  from: string,
  to: string,
  minDays: number
): MonthRow[] {
  // ผลตรวจล่าสุดของแต่ละวัน/เขต เฉพาะที่ครูอนุมัติแล้ว
  const latest = new Map<string, InspLite>();
  inspections.forEach((i) => {
    if (i.status !== "approved") return;
    const k = formatDateKey(i.date);
    if (!k || k < from || k > to) return;
    latest.set(`${k}_${Number(i.zoneId)}`, i);
  });
  const insp = [...latest.values()];

  return ZONES.map((grade, idx) => {
    const zone = idx + 1;
    const c = insp.filter((i) => Number(i.zoneId) === zone);
    const council = c.length ? (c.reduce((s, i) => s + (Number(i.score) || 0), 0) / (c.length * 3)) * 100 : null;

    const t = teacherScores.filter((x) => x.zoneId === zone && x.date >= from && x.date <= to);
    const teacher = t.length ? t.reduce((s, x) => s + Math.max(0, Math.min(TEACHER_MAX, x.total)) / TEACHER_MAX, 0) / t.length * 100 : null;

    const a = attendance.filter((x) => x.zoneId === zone && x.date >= from && x.date <= to);
    const aTotal = a.reduce((s, x) => s + x.total, 0);
    const attendancePct = aTotal ? (a.reduce((s, x) => s + x.present, 0) / aTotal) * 100 : null;

    let total: number | null = null;
    if (council !== null) {
      const parts: Array<[number | null, number]> = [
        [council, WEIGHTS.council],
        [teacher, WEIGHTS.teacher],
        [attendancePct, WEIGHTS.attendance],
      ];
      const w = parts.filter(([v]) => v !== null).reduce((s, [, wt]) => s + wt, 0);
      total = round(parts.reduce((s, [v, wt]) => s + (v === null ? 0 : v * wt), 0) / w);
    }
    return {
      zone,
      grade,
      council: council === null ? null : round(council),
      councilDays: c.length,
      teacher: teacher === null ? null : round(teacher),
      teacherCount: t.length,
      attendance: attendancePct === null ? null : round(attendancePct),
      attendanceDays: a.length,
      total,
      eligible: total !== null && c.length >= minDays,
    };
  });
}

/** อันดับ 1-3 (คะแนนเท่ากันได้อันดับเดียวกันทุกห้อง) และห้องพัฒนาดีเด่น (ไม่ซ้ำกับห้องที่ติดอันดับแล้ว) */
export function monthlyAwards(cur: MonthRow[], prev: MonthRow[]) {
  const ok = cur.filter((r) => r.eligible && r.total !== null);
  const values = [...new Set(ok.map((r) => r.total as number))].sort((a, b) => b - a).slice(0, 3);
  const top = ok
    .filter((r) => values.includes(r.total as number))
    .map((r) => ({ row: r, rank: values.indexOf(r.total as number) + 1 }))
    .sort((a, b) => a.rank - b.rank || a.row.zone - b.row.zone);
  const topZones = new Set(top.map((t) => t.row.zone));
  const deltas = ok
    .filter((r) => !topZones.has(r.zone))
    .map((r) => ({ row: r, before: prev[r.zone - 1] }))
    .filter((x) => x.before && x.before.eligible && x.before.total !== null)
    .map((x) => ({ row: x.row, before: x.before.total as number, delta: (x.row.total as number) - (x.before.total as number) }));
  const best = Math.max(0, ...deltas.map((d) => d.delta));
  const improved = best > 0 ? deltas.filter((d) => d.delta === best) : [];
  return { top, improved };
}
