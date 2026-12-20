import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle, Clock, RefreshCw, Users, XCircle } from "lucide-react";

import {
  ZONES as SCHEDULE_ZONES,
  fetchServerSchedule,
  formatThaiDate,
  readStore,
  scheduleKey,
} from "./CouncilScheduleWidget";
import type { MonthlySchedule, WeekPeriod } from "./CouncilScheduleWidget";
import { formatDateKey } from "./date-utils";

// ช่วงวันแบบสั้นสำหรับเมนูเลือกสัปดาห์ เช่น 14–18 ธ.ค.
const TH_MONTH_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const shortRange = (start: string, end: string) => {
  const [, m1, d1] = String(start).slice(0, 10).split("-").map(Number);
  const [, m2, d2] = String(end).slice(0, 10).split("-").map(Number);
  if (!m1 || !m2) return `${start} – ${end}`;
  return m1 === m2 ? `${d1}–${d2} ${TH_MONTH_SHORT[m2 - 1]}` : `${d1} ${TH_MONTH_SHORT[m1 - 1]} – ${d2} ${TH_MONTH_SHORT[m2 - 1]}`;
};

type OverviewInspection = {
  id: string | number;
  date: string;
  zoneId: string | number;
  score: string | number | null;
  status: "pending" | "approved" | "rejected";
};

type CouncilOverviewCardProps = {
  inspections: readonly OverviewInspection[];
};

type GroupState = "done" | "pending" | "rejected" | "missing";

const zoneName = (zoneId?: number): string =>
  SCHEDULE_ZONES.find((zone) => zone.id === zoneId)?.label || "ยังไม่จัดเขต";

const shiftMonth = (year: number, month: number, delta: number) => {
  const date = new Date(year, month + delta, 1, 12, 0, 0, 0);
  return { year: date.getFullYear(), month: date.getMonth() };
};

/** สัปดาห์ล่าสุดที่เริ่มแล้ว (ถ้าวันนี้เป็นเสาร์-อาทิตย์ จะได้สัปดาห์ที่เพิ่งผ่านไป) */
const pickCurrentWeek = (
  weeks: readonly WeekPeriod[],
  todayKey: string
): WeekPeriod | undefined => {
  const started = weeks.filter((week) => week.start <= todayKey);
  return started.length > 0 ? started[started.length - 1] : weeks[0];
};

const loadSchedule = async (
  year: number,
  month: number
): Promise<{ schedule: MonthlySchedule | null; fromServer: boolean }> => {
  const key = scheduleKey(year, month);
  try {
    const server = await fetchServerSchedule(key);
    if (server) return { schedule: server, fromServer: true };
  } catch {
    // อ่านจากเซิร์ฟเวอร์ไม่ได้ ใช้สำเนาในเครื่องแทน
  }
  return { schedule: readStore()[key] ?? null, fromServer: false };
};

export default function CouncilOverviewCard({
  inspections,
}: CouncilOverviewCardProps): React.ReactElement {
  const [schedule, setSchedule] = useState<MonthlySchedule | null>(null);
  const [weekId, setWeekId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [fromServer, setFromServer] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const today = new Date();
      const todayKey = formatDateKey(today);
      const year = today.getFullYear();
      const month = today.getMonth();
      let result = await loadSchedule(year, month);
      let chosen = result.schedule
        ? pickCurrentWeek(result.schedule.weeks, todayKey)
        : undefined;

      // สัปดาห์สุดท้ายของเดือนอาจถูกจัดอยู่ในตารางของเดือนถัดไป (เช่น 30 พ.ย. อยู่ในตาราง ธ.ค.)
      const next = shiftMonth(year, month, 1);
      const nextResult = await loadSchedule(next.year, next.month);
      const nextWeek = nextResult.schedule
        ? pickCurrentWeek(nextResult.schedule.weeks, todayKey)
        : undefined;
      if (
        nextResult.schedule &&
        nextWeek &&
        nextWeek.start <= todayKey &&
        (!chosen || nextWeek.start > chosen.start)
      ) {
        result = nextResult;
        chosen = nextWeek;
      }

      setSchedule(result.schedule);
      setFromServer(result.fromServer);
      setWeekId(chosen?.id ?? "");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "โหลดตารางจัดเวรไม่สำเร็จ"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const week = schedule?.weeks.find((item) => item.id === weekId);

  const rows = useMemo(() => {
    if (!schedule || !week) return [];
    return schedule.groups.map((group) => {
      const zoneId = schedule.assignments[week.id]?.[group.id];
      const records = inspections.filter((item) => {
        if (Number(item.zoneId) !== zoneId) return false;
        const day = formatDateKey(item.date);
        return day >= week.start && day <= week.end;
      });
      const valid = records.filter((item) => item.status !== "rejected");
      const approved = valid.filter((item) => item.status === "approved");
      const latest = [...valid].sort((a, b) =>
        formatDateKey(b.date).localeCompare(formatDateKey(a.date))
      )[0];
      let state: GroupState = "missing";
      if (approved.length > 0) state = "done";
      else if (valid.length > 0) state = "pending";
      else if (records.length > 0) state = "rejected";
      return {
        group,
        zoneId,
        state,
        count: valid.length,
        latestDate: latest ? formatDateKey(latest.date) : "",
        latestScore: latest?.score ?? null,
      };
    });
  }, [inspections, schedule, week]);

  const doneCount = rows.filter(
    (row) => row.state === "done" || row.state === "pending"
  ).length;

  const badge = (state: GroupState) => {
    if (state === "done")
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700">
          <CheckCircle className="h-3.5 w-3.5" /> ตรวจแล้ว
        </span>
      );
    if (state === "pending")
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-700">
          <Clock className="h-3.5 w-3.5" /> ตรวจแล้ว · รออนุมัติ
        </span>
      );
    if (state === "rejected")
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2.5 py-1 text-xs font-bold text-orange-700">
          <XCircle className="h-3.5 w-3.5" /> ผลถูกตีกลับ
        </span>
      );
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-700">
        <XCircle className="h-3.5 w-3.5" /> ยังไม่ตรวจ
      </span>
    );
  };

  return (
    <section
      className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5"
      aria-label="รายชื่อสภานักเรียนและการตรวจเวร"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-800">
              สภานักเรียน {schedule ? schedule.groups.length : 9} กลุ่ม
            </h2>
            <p className="text-xs font-semibold text-slate-500">
              เห็นเฉพาะแอดมิน · ตรวจตามเขตที่ได้รับจัดเวรในสัปดาห์นั้น
            </p>
          </div>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          {schedule && schedule.weeks.length > 0 && (
            <select
              value={weekId}
              onChange={(event) => setWeekId(event.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-700 sm:flex-none"
              aria-label="เลือกสัปดาห์"
            >
              {schedule.weeks.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label} ({shortRange(item.start, item.end)})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            รีเฟรช
          </button>
        </div>
      </div>

      {error && (
        <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm font-semibold text-rose-700">
          {error}
        </p>
      )}

      {loading && !schedule && (
        <p className="mt-4 text-sm font-semibold text-slate-500">
          กำลังโหลดตารางจัดเวรสภา...
        </p>
      )}

      {!loading && !schedule && !error && (
        <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-800">
          ยังไม่มีตารางจัดเวรสภาของเดือนนี้ — เปิดปุ่ม "ตารางจัดเวรตรวจ" เพื่อสร้างตารางก่อน
        </p>
      )}

      {schedule && week && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm font-bold">
            <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-slate-700">
              {week.label} · {formatThaiDate(week.start)} – {formatThaiDate(week.end)}
            </span>
            <span
              className={`rounded-lg px-3 py-1.5 ${
                doneCount === rows.length
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-rose-50 text-rose-700"
              }`}
            >
              ตรวจแล้ว {doneCount}/{rows.length} กลุ่ม
            </span>
            {!schedule.published && (
              <span className="rounded-lg bg-amber-100 px-3 py-1.5 text-amber-800">
                ตารางยังไม่เผยแพร่ให้นักเรียนเห็น
              </span>
            )}
            {!fromServer && (
              <span className="rounded-lg bg-amber-100 px-3 py-1.5 text-amber-800">
                อ่านเซิร์ฟเวอร์ไม่ได้ ใช้ข้อมูลในเครื่องนี้แทน
              </span>
            )}
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map(({ group, zoneId, state, count, latestDate, latestScore }) => (
              <article
                key={group.id}
                className="rounded-xl border border-slate-200 p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-base font-black text-slate-800">
                      {group.accountId}
                      <span className="ml-2 text-sm font-bold text-slate-500">
                        ({group.homeClass})
                      </span>
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-emerald-700">
                      ตรวจ: {zoneName(zoneId)}
                    </p>
                  </div>
                  {badge(state)}
                </div>
                <p className="mt-2 text-sm font-semibold leading-relaxed text-slate-700">
                  {group.members.length > 0 ? group.members.join(", ") : "ยังไม่มีรายชื่อสมาชิก"}
                </p>
                {count > 0 && (
                  <p className="mt-1.5 text-xs font-semibold text-slate-500">
                    บันทึกในสัปดาห์นี้ {count} ครั้ง · ล่าสุด {formatThaiDate(latestDate)}
                    {latestScore !== null && latestScore !== "" ? ` · ${latestScore} คะแนน` : ""}
                  </p>
                )}
              </article>
            ))}
          </div>
          <p className="mt-3 text-xs font-semibold text-slate-400">
            หมายเหตุ: ระบบไม่ได้บันทึกว่าใครกรอกผล จึงดูจากเขตที่แต่ละกลุ่มได้รับจัดเวร
            ถ้าเขตนั้นมีผลตรวจในสัปดาห์เดียวกัน ถือว่ากลุ่มนั้นตรวจแล้ว
          </p>
        </>
      )}
    </section>
  );
}
