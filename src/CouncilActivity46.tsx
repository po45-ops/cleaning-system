/**
 * หน้าแอดมิน: สภานักเรียนแต่ละกลุ่มตรวจเวรจริงกี่วัน
 * นับจาก "บัญชีที่กดส่งผลตรวจ" (ชีต InspectionLog) เท่านั้น ไม่เดาจากเขต
 * จึงแยกได้ว่าใครตรวจเอง ใครให้คนอื่นตรวจแทน และใครไม่ได้ตรวจ
 */
import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle, ChevronDown, Clock, Users, XCircle } from "lucide-react";
import { fetchServerSchedule, readStore, scheduleKey, ZONES } from "./CouncilScheduleWidget";
import type { MonthlySchedule } from "./CouncilScheduleWidget";
import { formatDateKey, parseLocalDate } from "./date-utils";
import { addDays, schoolDays, thaiDate, todayKey, useData46 } from "./Duty46";
import type { Data46 } from "./Duty46";

type DayState = "self" | "other" | "unknown" | "missing";
type DayRow = { date: string; zoneId: number; state: DayState; by?: string };

const zoneLabel = (id: number) => ZONES.find((z) => z.id === id)?.label || `เขต ${id}`;

export const loadSchedule = async (year: number, month: number): Promise<MonthlySchedule | null> => {
  const key = scheduleKey(year, month);
  try {
    const s = await fetchServerSchedule(key);
    if (s) return s;
  } catch {
    // ใช้สำเนาในเครื่อง
  }
  return readStore()[key] ?? null;
};

export const monthsBetween = (from: string, to: string) => {
  const out: { year: number; month: number }[] = [];
  const a = parseLocalDate(from);
  const end = parseLocalDate(to);
  // เผื่อเดือนถัดไป เพราะสัปดาห์ปลายเดือนอาจอยู่ในตารางของเดือนถัดไป
  end.setMonth(end.getMonth() + 1);
  for (let d = new Date(a.getFullYear(), a.getMonth(), 1); d <= end && out.length < 14; d.setMonth(d.getMonth() + 1)) {
    out.push({ year: d.getFullYear(), month: d.getMonth() });
  }
  return out;
};

const PRESETS = [
  { key: "week", label: "สัปดาห์นี้" },
  { key: "month", label: "เดือนนี้" },
  { key: "last", label: "เดือนก่อน" },
] as const;

const presetRange = (key: string): [string, string] => {
  const t = todayKey();
  const d = parseLocalDate(t);
  if (key === "week") {
    const dow = d.getDay();
    return [addDays(t, dow === 0 ? -6 : 1 - dow), t];
  }
  if (key === "last") {
    const a = new Date(d.getFullYear(), d.getMonth() - 1, 1);
    const b = new Date(d.getFullYear(), d.getMonth(), 0);
    return [formatDateKey(a), formatDateKey(b)];
  }
  return [formatDateKey(new Date(d.getFullYear(), d.getMonth(), 1)), t];
};

export type InspectionLite = { id: string | number; date: string; zoneId: string | number; status: string };

/** คำนวณว่าสภาแต่ละกลุ่มตรวจเองกี่วัน (ใช้ทั้งหน้านี้และหน้าเกียรติบัตร) */
export function computeCouncilActivity(
  data: Data46,
  schedules: MonthlySchedule[],
  inspections: InspectionLite[],
  from: string,
  to: string
) {
  const today = todayKey();
  const holidays = new Set(data.holidays.map((h) => h.date));
  const log = data.inspLog ?? [];
  const logById = new Map(log.map((l) => [l.id, l]));
  // ผลตรวจที่มีอยู่จริงในแต่ละวัน/เขต (ไม่นับที่ถูกตีกลับ)
  const byDayZone = new Map<string, { id: string }[]>();
  inspections.filter((i) => i.status !== "rejected").forEach((i) => {
    const k = `${formatDateKey(i.date)}|${Number(i.zoneId)}`;
    const arr = byDayZone.get(k) ?? [];
    arr.push({ id: String(i.id) });
    byDayZone.set(k, arr);
  });
  const end = to < today ? to : today;
  // นับเฉพาะตั้งแต่วันที่ระบบเริ่มเก็บชื่อผู้ส่ง ข้อมูลก่อนหน้านั้นแยกไม่ได้ว่าใครส่ง จึงไม่นำมาตัดสิน
  const logStart = log.length ? log.map((l) => l.date).sort()[0] : today;
  const start = from > logStart ? from : logStart;
  const days = start <= end ? schoolDays(start, end, holidays) : [];

  // กลุ่ม: ใช้ข้อมูลจากตารางเวร (ชื่อบัญชี + ชื่อสมาชิกจริง)
  const groups = new Map<string, { account: string; members: string[]; homeClass: string; rows: DayRow[]; elsewhere: DayRow[] }>();
  for (const s of schedules) {
    for (const g of s.groups) {
      const account = g.accountId || g.id;
      if (!groups.has(account)) groups.set(account, { account, members: g.members, homeClass: g.homeClass, rows: [], elsewhere: [] });
    }
  }
  const assigned = new Set<string>();
  for (const day of days) {
    for (const s of schedules) {
      const week = s.weeks.find((w) => w.start <= day && day <= w.end);
      if (!week) continue;
      for (const g of s.groups) {
        const account = g.accountId || g.id;
        const zoneId = s.assignments[week.id]?.[g.id];
        if (!zoneId || assigned.has(`${account}|${day}`)) continue;
        assigned.add(`${account}|${day}`);
        const recs = byDayZone.get(`${day}|${zoneId}`) ?? [];
        let state: DayState = "missing";
        let by: string | undefined;
        if (recs.length) {
          const logged = recs.map((r) => logById.get(r.id)).filter(Boolean);
          if (logged.some((l) => l!.by === account)) state = "self";
          else if (logged.length) {
            state = "other";
            by = logged[logged.length - 1]!.by;
          } else state = "unknown";
        }
        groups.get(account)!.rows.push({ date: day, zoneId, state, by });
      }
    }
  }
  // ตรวจเขตอื่นที่ไม่ใช่เขตของตัวเอง (ช่วยกลุ่มอื่น)
  for (const l of log) {
    if (l.date < start || l.date > end) continue;
    const g = groups.get(l.by);
    if (!g) continue;
    const mine = g.rows.find((r) => r.date === l.date);
    if (!mine || mine.zoneId !== l.zoneId) g.elsewhere.push({ date: l.date, zoneId: l.zoneId, state: "self" });
  }
  const list = [...groups.values()].map((g) => {
    const self = g.rows.filter((r) => r.state === "self").length;
    const other = g.rows.filter((r) => r.state === "other").length;
    const unknown = g.rows.filter((r) => r.state === "unknown").length;
    const missing = g.rows.filter((r) => r.state === "missing").length;
    const known = g.rows.length - unknown;
    const percent = known > 0 ? Math.round((self / known) * 100) : null;
    const last = [...g.rows].reverse().find((r) => r.state === "self")?.date;
    return { ...g, self, other, unknown, missing, known, percent, last };
  });
  list.sort((a, b) => (a.percent ?? 101) - (b.percent ?? 101) || a.account.localeCompare(b.account, "th"));
  const unverified = log.filter((l) => !l.verified && l.date >= from && l.date <= end).length;
  return { list, days: days.length, logStart, start, unverified };
}


export default function CouncilActivity46({ inspections }: { inspections: InspectionLite[] }) {
  const { data, error } = useData46();
  const [preset, setPreset] = useState<string>("month");
  const [[from, to], setRange] = useState<[string, string]>(presetRange("month"));
  const [schedules, setSchedules] = useState<MonthlySchedule[] | null>(null);
  const [open, setOpen] = useState<string>("");

  useEffect(() => {
    let alive = true;
    setSchedules(null);
    Promise.all(monthsBetween(from, to).map((m) => loadSchedule(m.year, m.month))).then((list) => {
      if (alive) setSchedules(list.filter((s): s is MonthlySchedule => Boolean(s)));
    });
    return () => {
      alive = false;
    };
  }, [from, to]);

  const result = useMemo(
    () => (data && schedules ? computeCouncilActivity(data, schedules, inspections, from, to) : null),
    [data, schedules, inspections, from, to]
  );

  const card = "rounded-3xl border border-emerald-100 bg-white p-4 sm:p-5";
  if (error) return <p className={card}>โหลดข้อมูลไม่สำเร็จ: {error}</p>;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className={`${card} relative overflow-hidden`}>
        <div>
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100">
            <Users className="h-5 w-5 text-emerald-600" />
          </span>
          สภาตรวจเวรจริงกี่วัน
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          นับจากบัญชีที่กดส่งผลตรวจจริง ไม่ได้เดาจากเขต · เทียบกับวันที่ได้รับมอบหมายในตารางเวร
        </p>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => {
                setPreset(p.key);
                setRange(presetRange(p.key));
              }}
              className={`rounded-xl px-3 py-2 text-sm font-bold ${preset === p.key ? "nav-3d-active text-emerald-800" : "bg-slate-100 text-slate-600"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
          <label className="min-w-0">
            <span className="mb-1 block text-xs font-bold text-slate-600">ตั้งแต่</span>
            <input type="date" value={from} onChange={(e) => { setPreset(""); setRange([e.target.value, to]); }} className="w-full min-w-0 rounded-xl border border-emerald-200 p-2 text-sm" />
          </label>
          <label className="min-w-0">
            <span className="mb-1 block text-xs font-bold text-slate-600">ถึง</span>
            <input type="date" value={to} onChange={(e) => { setPreset(""); setRange([from, e.target.value]); }} className="w-full min-w-0 rounded-xl border border-emerald-200 p-2 text-sm" />
          </label>
        </div>
        {result && (
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-sky-50 p-2.5">
              <div className="text-2xl font-bold text-sky-700">{result.days}</div>
              <div className="text-xs leading-tight text-slate-500">วันเรียนที่นับ</div>
            </div>
            <div className="rounded-2xl bg-emerald-50 p-2.5">
              <div className="text-2xl font-bold text-emerald-700">{result.list.filter((g) => (g.percent ?? 0) >= 80).length}</div>
              <div className="text-xs leading-tight text-slate-500">กลุ่มตรวจเอง 80% ขึ้นไป</div>
            </div>
            <div className="rounded-2xl bg-rose-50 p-2.5">
              <div className="text-2xl font-bold text-rose-600">{result.list.filter((g) => g.known > 0 && g.self === 0).length}</div>
              <div className="text-xs leading-tight text-slate-500">กลุ่มที่ยังไม่ตรวจเลย</div>
            </div>
          </div>
        )}
        <div className="mt-3 rounded-2xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
          <AlertCircle className="mr-1 inline h-4 w-4" />
          ระบบเริ่มเก็บชื่อผู้ส่งผลตรวจตั้งแต่ {result ? thaiDate(result.logStart) : "วันนี้"} จึงนับให้ตั้งแต่วันนั้นเป็นต้นไปเท่านั้น
          (ผลตรวจก่อนหน้านั้นไม่รู้ว่าใครส่ง จึงไม่นำมาตัดสินกลุ่มไหน)
          {result && result.unverified > 0 && (
            <> · มี {result.unverified} รายการที่สภาเข้าระบบแบบเดิม (ยังไม่ได้ยืนยันกับเซิร์ฟเวอร์)</>
          )}
        </div>
      </div>

      {!result && <p className="py-8 text-center text-slate-500">กำลังโหลดข้อมูลและตารางเวร...</p>}
      {result && result.list.length === 0 && (
        <p className={card}>ยังไม่มีตารางจัดเวรตรวจในช่วงนี้ จึงยังเทียบไม่ได้ว่าแต่ละกลุ่มได้รับมอบหมายวันไหน</p>
      )}

      {result?.list.map((g) => {
        const tone =
          g.percent === null ? "#94a3b8" : g.percent >= 80 ? "#10b981" : g.percent >= 50 ? "#f59e0b" : "#f43f5e";
        const isOpen = open === g.account;
        return (
          <div key={g.account} className={`${card} border-l-4 !p-3 sm:!p-4`} style={{ borderLeftColor: tone }}>
            <button type="button" onClick={() => setOpen(isOpen ? "" : g.account)} className="flex w-full items-start gap-3 text-left">
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold text-slate-800">
                  {g.account} <span className="text-sm font-normal text-slate-500">({g.homeClass})</span>
                </p>
                <p className="text-sm text-slate-600">{g.members.filter(Boolean).join(", ") || "ยังไม่ใส่ชื่อสมาชิก"}</p>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-2xl font-bold" style={{ color: tone }}>
                  {g.percent === null ? "-" : `${g.percent}%`}
                </div>
                <div className="text-xs text-slate-500">
                  ตรวจเอง {g.self}/{g.known} วัน
                </div>
              </div>
              <ChevronDown className={`mt-1 h-5 w-5 shrink-0 text-slate-400 transition ${isOpen ? "rotate-180" : ""}`} />
            </button>
            <div className="meter-3d mt-2 h-3 w-full overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full" style={{ width: `${g.percent ?? 0}%`, background: tone }} />
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-bold">
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">ตรวจเอง {g.self}</span>
              {g.missing > 0 && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-rose-700">ไม่มีผลตรวจ {g.missing}</span>}
              {g.other > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">คนอื่นส่งแทน {g.other}</span>}
              {g.unknown > 0 && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">ไม่ทราบผู้ส่ง {g.unknown}</span>}
              {g.elsewhere.length > 0 && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-sky-800">ช่วยตรวจเขตอื่น {g.elsewhere.length}</span>}
              {g.last && <span className="rounded-full bg-white px-2 py-0.5 text-slate-500 ring-1 ring-slate-200">ตรวจล่าสุด {thaiDate(g.last)}</span>}
            </div>
            {isOpen && (
              <ul className="mt-3 space-y-1 border-t border-slate-100 pt-2 text-sm">
                {g.rows.map((r) => (
                  <li key={r.date} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-2.5 py-1.5">
                    <span className="min-w-0 truncate">
                      {thaiDate(r.date)} · {zoneLabel(r.zoneId)}
                    </span>
                    {r.state === "self" && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-emerald-700"><CheckCircle className="h-4 w-4" /> ตรวจเอง</span>
                    )}
                    {r.state === "missing" && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-rose-600"><XCircle className="h-4 w-4" /> ไม่มีผลตรวจ</span>
                    )}
                    {r.state === "other" && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-amber-700"><Users className="h-4 w-4" /> {r.by === "admin" ? "แอดมิน" : r.by} ส่งแทน</span>
                    )}
                    {r.state === "unknown" && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-slate-500"><Clock className="h-4 w-4" /> ไม่ทราบผู้ส่ง</span>
                    )}
                  </li>
                ))}
                {g.elsewhere.map((r) => (
                  <li key={`e${r.date}${r.zoneId}`} className="flex items-center justify-between gap-2 rounded-xl bg-sky-50 px-2.5 py-1.5">
                    <span className="min-w-0 truncate">
                      {thaiDate(r.date)} · {zoneLabel(r.zoneId)}
                    </span>
                    <span className="shrink-0 text-sky-700">ช่วยตรวจเขตอื่น</span>
                  </li>
                ))}
                {g.rows.length === 0 && <li className="text-slate-500">ไม่มีวันที่ได้รับมอบหมายในช่วงนี้</li>}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
