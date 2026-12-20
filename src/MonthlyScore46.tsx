/**
 * หน้าคะแนนเวรประจำเดือน: สภานักเรียน 50% + ครู 30% + มาทำเวรครบ 20%
 * ใช้ได้ทั้งแอดมิน (มีช่องให้คะแนนแบบครูด้วย) และ ผอ. (ดูอย่างเดียว)
 */
import React, { useMemo, useState } from "react";
import { Award, CalendarRange, Info, TrendingUp, Trophy } from "lucide-react";
import { schoolDays, todayKey, useData46, type Inspection46 } from "./Duty46";
import TeacherScorePanel, { TeacherScoreAdmin } from "./TeacherScore46";
import {
  computeMonthly,
  minDaysFor,
  monthlyAwards,
  thaiMonthShort,
  monthOf,
  monthRange,
  prevMonth,
  WEIGHTS,
  type MonthRow,
} from "./monthly46";

const card = "rounded-3xl border border-emerald-100 bg-white p-4 shadow-sm sm:p-5";

/** เดือนที่ควรเปิดดูก่อน: ต้นเดือน (วันที่ 1-10) = เดือนที่แล้ว เพราะเป็นช่วงมอบเกียรติบัตร */
export const defaultAwardMonth = () => {
  const t = todayKey();
  return Number(t.slice(8, 10)) <= 10 ? prevMonth(monthOf(t)) : monthOf(t);
};
export const recentMonths = (n = 8) => {
  const out: string[] = [];
  let m = monthOf(todayKey());
  for (let i = 0; i < n; i++, m = prevMonth(m)) out.push(m);
  return out;
};

/** คำนวณคะแนนของเดือน + เดือนก่อน + รางวัล (ใช้ร่วมกับหน้าเกียรติบัตร) */
export const useMonthlyResult = (month: string, inspections: Inspection46[]) => {
  const { data, error } = useData46();
  const result = useMemo(() => {
    if (!data) return null;
    const holidays = new Set(data.holidays.map((h) => h.date));
    const today = todayKey();
    const calc = (m: string) => {
      const [from, to] = monthRange(m);
      const days = from > today ? 0 : schoolDays(from, to < today ? to : today, holidays).length;
      const minDays = minDaysFor(days);
      return { from, to, days, minDays, rows: computeMonthly(inspections, data.teacherScores ?? [], data.attendance, from, to, minDays) };
    };
    const cur = calc(month);
    const prev = calc(prevMonth(month));
    return { ...cur, prevRows: prev.rows, awards: monthlyAwards(cur.rows, prev.rows), ongoing: cur.to >= today };
  }, [data, inspections, month]);
  return { data, error, result };
};

const Cell = ({ v, sub }: { v: number | null; sub: string }) => (
  <div className="text-center">
    <div className={`font-bold ${v === null ? "text-slate-300" : "text-slate-800"}`}>{v === null ? "-" : v}</div>
    <div className="text-[10px] leading-tight text-slate-400">{sub}</div>
  </div>
);

export default function MonthlyScore46({ inspections, adminScoring = false }: { inspections: Inspection46[]; adminScoring?: boolean }) {
  const [month, setMonth] = useState(defaultAwardMonth);
  const { data, error, result } = useMonthlyResult(month, inspections);
  if (error) return <p className={card}>โหลดข้อมูลไม่สำเร็จ: {error}</p>;
  if (!data || !result) return <p className={card}>กำลังคำนวณคะแนนประจำเดือน...</p>;
  const rankOf = new Map(result.awards.top.map((t) => [t.row.zone, t.rank]));
  const improvedZones = new Set(result.awards.improved.map((i) => i.row.zone));
  const sorted = [...result.rows].sort((a, b) => (b.eligible ? 1 : 0) - (a.eligible ? 1 : 0) || (b.total ?? -1) - (a.total ?? -1) || a.zone - b.zone);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {adminScoring && <TeacherScorePanel data={data} meId={data.me.id || "admin"} />}
      <section className={card}>
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <h2 className="flex items-center gap-2 text-xl font-bold">
            <CalendarRange className="shrink-0 text-emerald-600" /> คะแนนเวรประจำเดือน
          </h2>
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            aria-label="เลือกเดือน"
            className="rounded-xl border border-emerald-200 bg-white p-2 text-sm font-semibold"
          >
            {recentMonths().map((m) => (
              <option key={m} value={m}>
                {thaiMonthShort(m)}
              </option>
            ))}
          </select>
        </div>
        <div className="mb-3 grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-2xl bg-emerald-50 p-2">
            <div className="text-lg font-bold text-emerald-700">{WEIGHTS.council}%</div>สภานักเรียนตรวจ
          </div>
          <div className="rounded-2xl bg-teal-50 p-2">
            <div className="text-lg font-bold text-teal-700">{WEIGHTS.teacher}%</div>ครูประเมิน
          </div>
          <div className="rounded-2xl bg-sky-50 p-2">
            <div className="text-lg font-bold text-sky-700">{WEIGHTS.attendance}%</div>มาทำเวรครบ
          </div>
        </div>
        <p className="mb-3 flex gap-1.5 rounded-xl bg-slate-50 p-2.5 text-xs leading-relaxed text-slate-600">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            นับเฉพาะผลที่อนุมัติแล้ว · ส่วนที่ยังไม่มีข้อมูลไม่ทำให้เสียคะแนน · มีสิทธิ์ได้รางวัลเมื่อตรวจครบ {result.minDays} วันขึ้นไป (เดือนนี้มี {result.days} วันเรียน)
            {result.ongoing && <b className="text-amber-700"> · เดือนนี้ยังไม่จบ คะแนนยังเปลี่ยนได้</b>}
          </span>
        </p>

        <div className="space-y-1.5">
          <div className="grid grid-cols-[minmax(0,1fr)_repeat(3,2.6rem)_3.2rem] items-end gap-1 px-2 text-[11px] font-bold text-slate-500 sm:grid-cols-[minmax(0,1fr)_repeat(3,4rem)_4rem]">
            <span>เขต</span>
            <span className="text-center">สภาฯ</span>
            <span className="text-center">ครู</span>
            <span className="text-center">มาเวร</span>
            <span className="text-center">รวม</span>
          </div>
          {sorted.map((r: MonthRow) => {
            const rank = rankOf.get(r.zone);
            return (
              <div
                key={r.zone}
                className={`grid grid-cols-[minmax(0,1fr)_repeat(3,2.6rem)_3.2rem] items-center gap-1 rounded-2xl border p-2 text-sm sm:grid-cols-[minmax(0,1fr)_repeat(3,4rem)_4rem] ${
                  rank ? "border-amber-200 bg-amber-50" : improvedZones.has(r.zone) ? "border-sky-200 bg-sky-50" : "border-slate-100 bg-white"
                } ${r.eligible ? "" : "opacity-70"}`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-bold">
                    {rank && (
                      <span className={`medal flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs text-white ${["bg-amber-400", "bg-slate-400", "bg-orange-400"][rank - 1]}`}>{rank}</span>
                    )}
                    <span className="truncate">
                      เขต {r.zone} <span className="font-normal text-slate-500">{r.grade}</span>
                    </span>
                  </div>
                  {improvedZones.has(r.zone) && <div className="text-[11px] font-semibold text-sky-700">พัฒนาดีเด่น</div>}
                  {!r.eligible && <div className="text-[11px] text-slate-500">ตรวจ {r.councilDays} วัน (ยังไม่ถึง {result.minDays})</div>}
                </div>
                <Cell v={r.council} sub={`${r.councilDays} วัน`} />
                <Cell v={r.teacher} sub={`${r.teacherCount} ครั้ง`} />
                <Cell v={r.attendance} sub={`${r.attendanceDays} วัน`} />
                <div className={`text-center text-lg font-bold ${r.total === null ? "text-slate-300" : "text-emerald-700"}`}>{r.total ?? "-"}</div>
              </div>
            );
          })}
        </div>
      </section>

      <section className={card}>
        <h3 className="mb-2 flex items-center gap-2 font-bold">
          <Trophy className="h-5 w-5 text-amber-500" /> ผู้ได้รับเกียรติบัตร {thaiMonthShort(month)}
        </h3>
        {result.awards.top.length === 0 ? (
          <p className="text-sm text-slate-500">ยังไม่มีเขตที่ผ่านเกณฑ์ในเดือนนี้</p>
        ) : (
          <ul className="space-y-1.5 text-sm">
            {result.awards.top.map((t) => (
              <li key={t.row.zone} className="flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2">
                <Award className="h-4 w-4 shrink-0 text-amber-500" />
                <span className="shrink-0 font-bold text-amber-800">อันดับ {t.rank}</span>
                <b className="min-w-0 flex-1 truncate">{t.row.grade}</b>
                <span className="shrink-0 text-slate-600">{t.row.total} คะแนน</span>
              </li>
            ))}
            {result.awards.improved.map((i) => (
              <li key={`i${i.row.zone}`} className="flex items-center gap-2 rounded-xl bg-sky-50 px-3 py-2">
                <TrendingUp className="h-4 w-4 shrink-0 text-sky-600" />
                <span className="shrink-0 font-bold text-sky-800">พัฒนาการดีเด่น</span>
                <b className="min-w-0 flex-1 truncate">{i.row.grade}</b>
                <span className="shrink-0 text-slate-600">{i.before} → {i.row.total}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {adminScoring && <TeacherScoreAdmin data={data} month={month} />}
    </div>
  );
}
