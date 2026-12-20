/**
 * ส่วนเสริม 4+6 โมเดล: ครูเวร ครูประจำชั้น ผอ. การเช็กชื่อทำเวร วันหยุด
 * และหน้าผลการประเมินโครงงาน
 * ข้อมูลทั้งหมดอยู่ใน Google Sheet (ชีต Students / Teachers / Holidays /
 * Attendance / DutyCheck / Acknowledge) ผ่าน Apps Script ไฟล์ Duty46.gs
 * รายชื่อนักเรียนไม่เคยถูกเขียนลงในโค้ดนี้
 */
import React, { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  CheckCircle,
  ClipboardCheck,
  Database,
  Eye,
  EyeOff,
  LogOut,
  Megaphone,
  Plus,
  Save,
  Star,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { formatDateKey, parseLocalDate, thaiShortDate } from "./date-utils";
import { CACHED_ZONES_RAW, fullGradeName, refreshZones, ZONE_GRADES, ZONES } from "./zones";
import { CardHead, Char } from "./ui3d";
import type { TeacherScore46 } from "./monthly46";
import TeacherScorePanel from "./TeacherScore46";
import MonthlyScore46 from "./MonthlyScore46";
import { API_URL as SCHOOL_API_URL } from "./school-config";

export const API_URL = SCHOOL_API_URL;
const SESSION_KEY = "cleaning_server_session";
const TEACHER_PICK_KEY = "duty46_teacher_id";

export { ZONE_GRADES };
const DAY_NAMES = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
const TARGET = 80;
// เริ่มโครงงานตามแบบรายงาน กสศ.
export const PROJECT_START = "2026-12-01";

export type Student46 = { id: string; grade: string; zoneId: number; prefix: string; first: string; last: string; active: boolean };
export type Teacher46 = { id: string; name: string; homeroom: string[]; dutyDays: string[]; role: string };
export type Holiday46 = { date: string; name: string; note?: string };
type Attendance46 = { date: string; zoneId: number; present: number; total: number; absentIds: string[]; by: string };
type Duty46 = { date: string; teacherId: string; comment: string; type: string };
type Ack46 = { weekStart: string; personId: string; role: string; grade: string };
export type Data46 = {
  me: { role: string; id: string };
  teachers: Teacher46[];
  holidays: Holiday46[];
  attendance: Attendance46[];
  duty: Duty46[];
  ack: Ack46[];
  students?: Student46[];
  passwordSet?: { teacher: boolean; director: boolean };
  inspLog?: { id: string; date: string; zoneId: number; by: string; verified: boolean }[];
  teacherScores?: TeacherScore46[];
};
export type Inspection46 = { date: string; zoneId: string | number; score: string | number | null; status: string; notes?: string };

// ---------------------------------------------------------------- API
export const api46 = async <T,>(action: string, payload: Record<string, unknown> = {}): Promise<T> => {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, ...payload }),
  });
  const result = (await res.json()) as { status?: string; message?: string; data?: T };
  if (result.status !== "success") throw new Error(result.message || "ทำรายการไม่สำเร็จ");
  return result.data as T;
};

const get46 = async <T,>(action: string): Promise<T> => {
  const res = await fetch(`${API_URL}?action=${action}&refresh=${Date.now()}`, { cache: "no-store" });
  const result = (await res.json()) as { status?: string; data?: T };
  if (result.status !== "success") throw new Error("โหลดข้อมูลไม่สำเร็จ");
  return result.data as T;
};

let dataCache: { at: number; data: Data46 } | null = null;
const listeners = new Set<() => void>();
export const invalidate46 = () => {
  dataCache = null;
  listeners.forEach((fn) => fn());
};

export const useData46 = (enabled = true) => {
  const [data, setData] = useState<Data46 | null>(dataCache?.data ?? null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((n) => n + 1);
    listeners.add(fn);
    return () => void listeners.delete(fn);
  }, []);
  useEffect(() => {
    if (!enabled) return;
    if (dataCache && Date.now() - dataCache.at < 60_000) {
      setData(dataCache.data);
      return;
    }
    let alive = true;
    api46<Data46>("get46Data")
      .then((d) => {
        dataCache = { at: Date.now(), data: d };
        if (alive) {
          setData(d);
          setError("");
        }
      })
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : "โหลดข้อมูลไม่สำเร็จ"));
    return () => {
      alive = false;
    };
  }, [enabled, tick]);
  return { data, error, reload: invalidate46 };
};

// วันหยุด: โหลดแบบสาธารณะ (ไม่มีข้อมูลส่วนตัว) ใช้ในปฏิทินทุกบทบาท
let holidayCache: Holiday46[] | null = null;
const holidayListeners = new Set<(h: Holiday46[]) => void>();
export const useHolidays46 = (): Set<string> => {
  const [list, setList] = useState<Holiday46[]>(holidayCache ?? []);
  useEffect(() => {
    holidayListeners.add(setList);
    if (!holidayCache) {
      get46<Holiday46[]>("getHolidays46")
        .then((h) => {
          holidayCache = h;
          holidayListeners.forEach((fn) => fn(h));
        })
        .catch(() => undefined);
    }
    return () => void holidayListeners.delete(setList);
  }, []);
  return useMemo(() => new Set(list.map((h) => h.date)), [list]);
};

// ---------------------------------------------------------------- dates
export const todayKey = () => formatDateKey(new Date());
export const addDays = (key: string, n: number) => {
  const d = parseLocalDate(key);
  d.setDate(d.getDate() + n);
  return formatDateKey(d);
};
export const weekStartOf = (key: string) => {
  const d = parseLocalDate(key);
  const dow = d.getDay();
  return addDays(key, dow === 0 ? -6 : 1 - dow);
};
export const thaiDate = (key: string) =>
  parseLocalDate(key).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" });
export const schoolDays = (from: string, to: string, holidays: Set<string>) => {
  const out: string[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) {
    const dow = parseLocalDate(k).getDay();
    if (dow >= 1 && dow <= 5 && !holidays.has(k)) out.push(k);
    if (out.length > 400) break;
  }
  return out;
};
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);

// ---------------------------------------------------------------- login
export const login46 = async (who: "teacher" | "director", password: string, teacherId?: string) => {
  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "login46", who, password, teacherId }),
    });
    const r = (await res.json()) as { status?: string; message?: string; token?: string; role?: string; id?: string; expiresInSeconds?: number };
    if (r.status === "success" && r.token && (r.role === "teacher" || r.role === "director")) {
      localStorage.setItem(
        SESSION_KEY,
        JSON.stringify({ token: r.token, role: r.role, id: r.id, expiresAt: Date.now() + ((r.expiresInSeconds ?? 21600) - 60) * 1000 })
      );
      if (r.role === "teacher" && r.id) localStorage.setItem(TEACHER_PICK_KEY, r.id);
      invalidate46();
      return { ok: true as const, role: r.role as "teacher" | "director", id: r.id };
    }
    return { ok: false as const, message: r.message || "เข้าสู่ระบบไม่สำเร็จ" };
  } catch {
    return { ok: false as const, message: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่อีกครั้ง" };
  }
};

const btn = "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 font-bold transition disabled:opacity-50";
const card = "rounded-3xl border border-emerald-100 bg-white p-4 shadow-sm sm:p-5";

export function StaffLoginForm({ onLogin }: { onLogin: (u: { role: "teacher" | "director"; id?: string }) => void }) {
  const [who, setWho] = useState<"teacher" | "director">("teacher");
  const [names, setNames] = useState<Array<{ id: string; name: string }>>([]);
  const [teacherId, setTeacherId] = useState(() => {
    try {
      return localStorage.getItem(TEACHER_PICK_KEY) || "";
    } catch {
      return "";
    }
  });
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    get46<Array<{ id: string; name: string }>>("getTeacherNames46").then(setNames).catch(() => setError("โหลดรายชื่อครูไม่สำเร็จ"));
  }, []);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (who === "teacher" && !teacherId) return setError("กรุณาเลือกชื่อครู");
    if (!password) return setError("กรุณากรอกรหัสผ่าน");
    setBusy(true);
    setError("");
    const r = await login46(who, password, teacherId);
    setBusy(false);
    if (r.ok) onLogin({ role: r.role, id: r.id });
    else setError(r.message);
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        {(["teacher", "director"] as const).map((w) => (
          <button
            key={w}
            type="button"
            onClick={() => setWho(w)}
            className={`rounded-xl border-2 py-3 font-bold ${who === w ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-slate-200 text-slate-500"}`}
          >
            {w === "teacher" ? "ครู" : "ผอ."}
          </button>
        ))}
      </div>
      {who === "teacher" && (
        <label className="block">
          <span className="mb-1 block text-sm font-semibold">ชื่อครู</span>
          <select
            id="duty46-teacher"
            value={teacherId}
            onChange={(e) => setTeacherId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white p-3 text-base"
          >
            <option value="">-- เลือกชื่อของคุณ --</option>
            {names.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="block">
        <span className="mb-1 block text-sm font-semibold">{who === "teacher" ? "รหัสผ่านสำหรับครู" : "รหัสผ่าน ผอ."}</span>
        <div className="relative">
          <input
            id="duty46-password"
            type={showPw ? "text" : "password"}
            autoComplete="current-password"
            placeholder="กรอกรหัสผ่าน"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-300 p-3 pr-11 text-base"
          />
          <button
            type="button"
            onClick={() => setShowPw((v) => !v)}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-400"
            aria-label={showPw ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
          >
            {showPw ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
        </div>
      </label>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={busy} className={`${btn} w-full bg-emerald-600 text-white hover:bg-emerald-700`}>
        {busy ? "กำลังตรวจสอบ..." : "เข้าสู่ระบบ"}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------- เช็กชื่อ (สภา)
export function AttendanceCheck({
  zoneId,
  onChange,
}: {
  zoneId: string;
  onChange: (v: { total: number; absentIds: string[] } | null) => void;
}) {
  const { data, error } = useData46(Boolean(zoneId));
  const list = useMemo(
    () => (data?.students ?? []).filter((s) => s.active && s.zoneId === Number(zoneId)),
    [data, zoneId]
  );
  const [absent, setAbsent] = useState<string[]>([]);
  useEffect(() => setAbsent([]), [zoneId]);
  useEffect(() => {
    onChange(list.length ? { total: list.length, absentIds: absent } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, absent]);
  if (!zoneId)
    return (
      <p className="rounded-xl border border-dashed border-emerald-300 bg-emerald-50/60 p-3 text-sm font-semibold text-emerald-800">
        เลือกเขตพื้นที่ด้านบนก่อน แล้วรายชื่อน้องในเขตนั้นจะขึ้นมาให้เช็กชื่อตรงนี้
      </p>
    );
  if (error) return <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">เช็กชื่อไม่ได้: {error}</p>;
  if (!data) return <p className="text-sm text-slate-500">กำลังโหลดรายชื่อ...</p>;
  if (!list.length) return null;
  const toggle = (id: string) => setAbsent((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));
  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-semibold">เช็กชื่อน้องที่มาทำเวร</span>
        <span className="text-sm font-bold text-emerald-700">
          มา {list.length - absent.length} / {list.length} คน
        </span>
      </div>
      <p className="mb-2 text-xs text-slate-600">ติ๊กว่ามาไว้ทุกคนแล้ว แตะเฉพาะคนที่ไม่มา</p>
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {list.map((s) => {
          const out = absent.includes(s.id);
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => toggle(s.id)}
              className={`flex min-h-[44px] items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm ${
                out ? "border-red-300 bg-red-50 text-red-700" : "border-emerald-200 bg-white text-slate-800"
              }`}
            >
              <span>
                {s.first} {s.last}
              </span>
              <span className="shrink-0 font-bold">{out ? "ไม่มา" : "มา ✓"}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const currentCouncilId = () => {
  try {
    const u = JSON.parse(localStorage.getItem("cleaning_auth_user") || "null") as { role?: string; id?: string } | null;
    return u && u.role === "student" ? String(u.id || "") : u?.role === "admin" ? "admin" : "";
  } catch {
    return "";
  }
};
export const saveAttendance46 = (date: string, zoneId: number, v: { total: number; absentIds: string[] }) =>
  api46("saveAttendance46", { date, zoneId, total: v.total, absentIds: v.absentIds, councilId: currentCouncilId() }).then(() => invalidate46());
/** ครูประเมินเขตเวร (4 ข้อ ข้อละ 0-2) */
export const saveTeacherScore46 = (date: string, zoneId: number, items: number[], note: string, forTeacherId?: string) =>
  api46("saveTeacherScore46", { date, zoneId, items, note, ...(forTeacherId ? { forTeacherId } : {}) }).then(() => invalidate46());
/** แอดมินลบคะแนนที่ครูให้ (กรณีกดผิด) */
export const deleteTeacherScore46 = (date: string, zoneId: number, teacherId: string) =>
  api46("deleteTeacherScore46", { date, zoneId, teacherId }).then(() => invalidate46());

/** ชื่อนักเรียนจากเลขประจำตัว */
export const studentName = (data: Data46, id: string) => {
  const st = (data.students ?? []).find((x) => x.id === id);
  return st ? `${st.prefix || ""}${st.first} ${st.last}`.trim() : `เลขที่ ${id}`;
};

/** รายชื่อคนที่ขาดเวรในช่วงวัน (รวมทุกวัน) → [{id, name, grade, dates[]}] เรียงขาดมากไปน้อย */
export const absentSummary = (data: Data46, from: string, to: string, zoneId?: number) => {
  const map = new Map<string, { id: string; name: string; grade: string; dates: string[] }>();
  data.attendance
    .filter((a) => a.date >= from && a.date <= to && (zoneId === undefined || a.zoneId === zoneId))
    .forEach((a) =>
      a.absentIds.forEach((id) => {
        const st = (data.students ?? []).find((x) => x.id === id);
        const cur = map.get(id) || { id, name: studentName(data, id), grade: st?.grade || ZONE_GRADES[a.zoneId - 1] || "", dates: [] };
        if (!cur.dates.includes(a.date)) cur.dates.push(a.date);
        map.set(id, cur);
      })
    );
  return [...map.values()].map((x) => ({ ...x, dates: x.dates.sort() })).sort((a, b) => b.dates.length - a.dates.length || a.name.localeCompare(b.name, "th"));
};

/** ครูเวรของวันนั้น และใครกด "ดูเวรแล้ว" บ้าง */
const dutyOfDay = (data: Data46, key: string) => {
  const dayName = DAY_NAMES[parseLocalDate(key).getDay()];
  const team = data.teachers.filter((t) => t.role !== "director" && t.dutyDays.includes(dayName));
  const checks = data.duty.filter((d) => d.date === key && d.type === "duty");
  const nameOf = (id: string) => data.teachers.find((t) => t.id === id)?.name || id;
  return { team, checks: checks.map((c) => ({ ...c, name: nameOf(c.teacherId) })) };
};

/** ผอ./แอดมิน: ครูเวรดูเวรครบไหม รายวันในสัปดาห์ */
export function DutyWeekCard({ data, week }: { data: Data46; week: string }) {
  const today = todayKey();
  const holidays = new Set(data.holidays.map((h) => h.date));
  const days = schoolDays(week, addDays(week, 4), holidays);
  return (
    <section className={`${card} border-t-4 border-t-blue-500`}>
      <h2 className="mb-1 flex items-center gap-2 text-lg font-bold">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-100"><ClipboardCheck className="h-5 w-5 text-blue-600" /></span>
        ครูเวรดูเวรสัปดาห์นี้
      </h2>
      <p className="mb-3 text-xs text-slate-500">ครูเวรวันละหลายคน คนใดคนหนึ่งกด "ดูเวรแล้ว" ก็นับว่าวันนั้นมีครูเวรดูแลแล้ว</p>
      <div className="space-y-2">
        {days.map((d) => {
          const { team, checks } = dutyOfDay(data, d);
          const future = d > today;
          return (
            <div key={d} className={`rounded-2xl border p-3 ${checks.length ? "border-emerald-100 bg-emerald-50/50" : future ? "border-slate-100 bg-slate-50" : "border-amber-100 bg-amber-50/50"}`}>
              <div className="flex items-center gap-2">
                <span className="font-bold">{thaiDay(d)}</span>
                <span className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${checks.length ? "bg-emerald-500 text-white" : future ? "bg-slate-200 text-slate-600" : "bg-amber-100 text-amber-800"}`}>
                  {checks.length ? "ดูเวรแล้ว" : future ? "ยังไม่ถึง" : "ยังไม่มีครูกด"}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">ครูเวร: {team.length ? team.map((t) => t.name).join(", ") : "ยังไม่ได้ตั้งครูเวรวันนี้"}</p>
              {checks.map((c) => (
                <p key={c.teacherId} className="mt-1 text-sm">
                  <b className="text-emerald-700">✓ {c.name}</b>
                  {c.comment && <span className="text-slate-600"> · "{c.comment}"</span>}
                </p>
              ))}
            </div>
          );
        })}
        {!days.length && <p className="text-sm text-slate-500">สัปดาห์นี้ไม่มีวันเรียน</p>}
      </div>
    </section>
  );
}

const thaiDay = (key: string) => {
  const d = parseLocalDate(key);
  return `วัน${DAY_NAMES[d.getDay()]}ที่ ${thaiDate(key)}`;
};

/** หัวหน้าเพจของครู/ผอ.: กล่องไล่สี พร้อมตัวการ์ตูนยืนชิดขอบล่างขวา */
function StaffHero({
  char,
  kicker,
  title,
  chips,
  tone = "emerald",
}: {
  char: "teacher" | "director";
  kicker: string;
  title: string;
  chips: React.ReactNode;
  tone?: "emerald" | "orange";
}) {
  const bg = tone === "orange" ? "from-orange-500 via-amber-500 to-yellow-400" : "from-emerald-600 via-emerald-500 to-teal-400";
  return (
    <section className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${bg} min-h-[150px] p-5 pr-32 text-white sm:min-h-[172px] shadow-[0_18px_36px_-22px_rgba(4,120,87,0.8)] sm:pr-44`}>
      <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-white/15" />
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-16 right-20 h-40 w-40 rounded-full bg-white/10" />
      <p className="relative text-sm font-semibold text-white/85">{kicker}</p>
      <h2 className="relative mt-0.5 text-xl font-bold leading-snug sm:text-2xl">
        {/* ไม่ให้ตัดบรรทัดกลางชื่อ/นามสกุล */}
        {title.split(" ").map((w, i) => (
          <span key={i} className={w.length <= 14 ? "inline-block whitespace-nowrap" : ""}>
            {w}
            {"\u00a0"}
          </span>
        ))}
      </h2>
      <div className="relative mt-3 flex flex-wrap gap-1.5">{chips}</div>
      <Char name={char} className="absolute bottom-0 right-3 h-[128px] w-auto sm:right-8 sm:h-[150px]" />
    </section>
  );
}

const Chip = ({ children, strong = false }: { children: React.ReactNode; strong?: boolean }) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${strong ? "bg-white text-emerald-700 shadow-sm" : "bg-white/20 text-white ring-1 ring-white/30"}`}>
    {children}
  </span>
);

/** รายชื่อคนขาดเวร (ใช้ในการ์ดครูประจำชั้น และหน้าแอดมิน) */
export function AbsentList({ rows, empty }: { rows: ReturnType<typeof absentSummary>; empty: string }) {
  if (!rows.length) return <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">{empty}</p>;
  return (
    <ul className="divide-y divide-rose-100 overflow-hidden rounded-xl border border-rose-100">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center gap-2 bg-white px-3 py-2 text-sm">
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{r.name}</span>
            <span className="block truncate text-xs text-slate-500">{r.dates.map((d) => thaiDate(d)).join(", ")}</span>
          </span>
          <span className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-700">ขาด {r.dates.length} ครั้ง</span>
        </li>
      ))}
    </ul>
  );
}

/** แอดมิน: ใครขาดเวรบ้าง รายวัน แยกตามห้อง + สรุปขาดบ่อยทั้งเดือน */
export function AbsenceReport46() {
  const { data, error } = useData46();
  const today = todayKey();
  const dates = useMemo(() => [...new Set((data?.attendance ?? []).map((a) => a.date))].filter((d) => d <= today).sort().reverse(), [data, today]);
  const [day, setDay] = useState("");
  const sel = day || dates[0] || today;
  if (error) return <p className={card}>โหลดข้อมูลไม่สำเร็จ: {error}</p>;
  if (!data) return <p className={card}>กำลังโหลดข้อมูล...</p>;
  const monthFrom = `${sel.slice(0, 7)}-01`;
  const monthRows = absentSummary(data, monthFrom, `${sel.slice(0, 7)}-31`);
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <section className={card}>
        <h2 className="mb-1 flex items-center gap-2 text-lg font-bold">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100"><UserCheck className="h-5 w-5 text-rose-600" /></span>
          ใครขาดเวรบ้าง
        </h2>
        <p className="mb-3 text-xs text-slate-500">จากการเช็กชื่อของสภานักเรียนตอนบันทึกผลตรวจ</p>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <input type="date" value={sel} max={today} onChange={(e) => setDay(e.target.value)} className="min-w-0 rounded-xl border border-emerald-200 p-2 text-sm" />
          <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-1">
            {dates.slice(0, 7).map((d) => (
              <button key={d} type="button" onClick={() => setDay(d)} className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${d === sel ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"}`}>
                {thaiDate(d)}
              </button>
            ))}
          </div>
        </div>
        <p className="mb-2 text-sm font-bold text-slate-700">{thaiDay(sel)}</p>
        <div className="space-y-2">
          {ZONE_GRADES.map((g, i) => {
            const zone = i + 1;
            const rec = data.attendance.find((a) => a.date === sel && a.zoneId === zone);
            return (
              <div key={g} className={`rounded-2xl border p-3 ${!rec ? "border-slate-100 bg-slate-50" : rec.absentIds.length ? "border-rose-100 bg-rose-50/40" : "border-emerald-100 bg-emerald-50/40"}`}>
                <div className="flex items-center gap-2">
                  <span className="shrink-0 rounded-lg bg-white px-2 py-0.5 text-xs font-bold text-emerald-700 shadow-sm">เขต {zone}</span>
                  <span className="font-bold">{g}</span>
                  <span className="ml-auto shrink-0 text-xs font-semibold text-slate-500">
                    {!rec ? "ยังไม่เช็กชื่อ" : `มา ${rec.present}/${rec.total} คน`}
                  </span>
                </div>
                {rec && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {rec.absentIds.length ? (
                      rec.absentIds.map((id) => (
                        <span key={id} className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
                          {studentName(data, id)}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs font-semibold text-emerald-700">มาครบทุกคน</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
      <section className={card}>
        <h3 className="mb-2 font-bold">ขาดเวรบ่อย · {parseLocalDate(sel).toLocaleDateString("th-TH", { month: "short", year: "numeric" })}</h3>
        <AbsentList rows={monthRows} empty="เดือนนี้ยังไม่มีใครขาดเวร" />
      </section>
    </div>
  );
}
/** บันทึกว่าใครเป็นคนส่งผลตรวจรายการนี้ (ใช้ดูว่าสภาแต่ละกลุ่มตรวจจริงกี่ครั้ง) */
export const logInspection46 = (inspectionId: string, date: string, zoneId: number) =>
  api46("logInspection46", { inspectionId, date, zoneId, councilId: currentCouncilId() }).then(() => invalidate46());

// ---------------------------------------------------------------- ตัวช่วยคำนวณ
const latestByDayZone = (inspections: Inspection46[], from: string, to: string) => {
  const m = new Map<string, Inspection46>();
  inspections.forEach((i) => {
    const k = formatDateKey(i.date);
    if (k < from || k > to || i.status === "rejected") return;
    m.set(`${k}_${Number(i.zoneId)}`, i);
  });
  return [...m.values()];
};

export const zoneScores = (inspections: Inspection46[], from: string, to: string) =>
  ZONE_GRADES.map((g, idx) => {
    const list = latestByDayZone(inspections, from, to).filter((i) => Number(i.zoneId) === idx + 1);
    const sum = list.reduce((a, i) => a + (Number(i.score) || 0), 0);
    return { zone: idx + 1, grade: g, count: list.length, percent: list.length ? Math.round((sum / (list.length * 3)) * 100) : null };
  });

export const computeIndicators = (
  data: Data46,
  inspections: Inspection46[],
  from: string,
  to: string
) => {
  const holidays = new Set(data.holidays.map((h) => h.date));
  const days = schoolDays(from, to, holidays);
  const teachers = data.teachers.filter((t) => t.role === "teacher");
  const director = data.teachers.find((t) => t.role === "director");

  const att = data.attendance.filter((a) => a.date >= from && a.date <= to);
  const attPct = pct(att.reduce((s, a) => s + a.present, 0), att.reduce((s, a) => s + a.total, 0));

  const insp = latestByDayZone(inspections, from, to);
  const scorePct = insp.length ? Math.round((insp.reduce((s, i) => s + (Number(i.score) || 0), 0) / (insp.length * 3)) * 100) : null;
  const coverage = pct(insp.filter((i) => days.includes(formatDateKey(i.date))).length, days.length * ZONE_GRADES.length);

  let dutyDue = 0;
  let dutyDone = 0;
  // ครูเวรวันละ 2-3 คน: คนใดคนหนึ่งกด "ดูเวรแล้ว" ถือว่าวันนั้นมีครูเวรดูแลแล้ว
  days.forEach((d) => {
    const dayName = DAY_NAMES[parseLocalDate(d).getDay()];
    if (!teachers.some((t) => t.dutyDays.includes(dayName))) return;
    dutyDue += 1;
    if (data.duty.some((x) => x.date === d && x.type === "duty")) dutyDone += 1;
  });

  const weeks = [...new Set(days.map(weekStartOf))].filter((w) => w <= weekStartOf(to));
  const homeroom = teachers.filter((t) => t.homeroom.length);
  let ackDue = 0;
  let ackDone = 0;
  weeks.forEach((w) =>
    homeroom.forEach((t) => {
      ackDue += 1;
      if (data.ack.some((a) => a.weekStart === w && a.personId === t.id)) ackDone += 1;
    })
  );
  const dirDone = weeks.filter((w) => data.ack.some((a) => a.weekStart === w && (a.role === "director" || a.personId === director?.id))).length;
  const mondays = days.filter((d) => parseLocalDate(d).getDay() === 1);
  const announced = mondays.filter((d) => data.duty.some((x) => x.date === d && x.type === "announce")).length;

  return {
    days: days.length,
    weeks: weeks.length,
    coverage,
    rows: [
      { project: "นักเรียน", label: "นักเรียนช่วยกันทำเวรทุกเช้า (จากการเช็กชื่อของสภา)", value: attPct, detail: `${att.length} ครั้งที่เช็กชื่อ` },
      { project: "นักเรียน", label: `${ZONE_GRADES.length} เขตได้คะแนนตรวจเวรเฉลี่ย`, value: scorePct, detail: `${insp.length} ผลตรวจ` },
      { project: "ครู", label: "ครูเวรมาดูแลการทำเวรตามตาราง", value: pct(dutyDone, dutyDue), detail: `${dutyDone}/${dutyDue} วันเวร` },
      { project: "ครู", label: "ครูประจำชั้นติดตามผลตรวจเวรทุกสัปดาห์", value: pct(ackDone, ackDue), detail: `${ackDone}/${ackDue} ครั้ง` },
      { project: "ผอ.", label: "ผู้บริหารติดตามผลตรวจเวรรายสัปดาห์", value: pct(dirDone, weeks.length), detail: `${dirDone}/${weeks.length} สัปดาห์` },
      { project: "ผอ.", label: "ชื่นชมเขตดีเด่นหน้าเสาธงทุกวันจันทร์", value: pct(announced, mondays.length), detail: `${announced}/${mondays.length} วันจันทร์` },
    ],
  };
};

const Meter = ({ value, target = false }: { value: number | null; target?: boolean }) => (
  <div className="relative">
    <div className="meter-3d h-3 w-full overflow-hidden rounded-full bg-slate-100">
      <div
        className={`h-full rounded-full ${value === null ? "" : value >= TARGET ? "bg-emerald-500" : "bg-amber-400"}`}
        style={{ width: `${Math.min(100, value ?? 0)}%` }}
      />
    </div>
    {target && (
      <>
        <span className="absolute -top-1 h-5 w-0.5 rounded bg-emerald-700" style={{ left: `${TARGET}%` }} />
        <span className="absolute -top-5 -translate-x-1/2 text-[10px] font-bold text-emerald-700" style={{ left: `${TARGET}%` }}>{TARGET}%</span>
      </>
    )}
  </div>
);

// ---------------------------------------------------------------- หน้าผลการประเมินโครงงาน
export function ProjectEvaluation46({ inspections }: { inspections: Inspection46[] }) {
  const { data, error } = useData46();
  const [from, setFrom] = useState(PROJECT_START);
  const [to, setTo] = useState(todayKey());
  const result = useMemo(() => (data ? computeIndicators(data, inspections, from, to) : null), [data, inspections, from, to]);
  const base = useMemo(() => {
    const list = latestByDayZone(inspections, "2026-05-01", "2026-10-15");
    return list.length ? Math.round((list.reduce((s, i) => s + (Number(i.score) || 0), 0) / (list.length * 3)) * 100) : null;
  }, [inspections]);
  if (error) return <p className={card}>โหลดข้อมูลไม่สำเร็จ: {error}</p>;
  if (!data || !result) return <p className={card}>กำลังคำนวณผลการประเมิน...</p>;
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <DutyWeekCard data={data} week={weekStartOf(todayKey())} />
      <div className={`${card} relative overflow-hidden`}>
        <CardHead char="trophy" className="mb-3">
        <h2 className="mb-1 flex items-center gap-2 text-xl font-bold">
          <BarChart3 className="shrink-0 text-emerald-600" /> ผลการประเมินโครงงานคุณธรรม 4+6
        </h2>
        <p className="text-sm text-slate-500">เกณฑ์ผ่านทุกข้อ ร้อยละ {TARGET} ขึ้นไป คำนวณจากข้อมูลในระบบโดยอัตโนมัติ ไม่นับวันหยุดและเสาร์-อาทิตย์</p>
        </CardHead>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <label className="min-w-0">
            <span className="mb-1 block text-xs font-bold text-slate-600">ตั้งแต่</span>
            <input id="eval46-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-full min-w-0 rounded-xl border border-emerald-200 p-2 text-sm" />
          </label>
          <label className="min-w-0">
            <span className="mb-1 block text-xs font-bold text-slate-600">ถึง</span>
            <input id="eval46-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-full min-w-0 rounded-xl border border-emerald-200 p-2 text-sm" />
          </label>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-sky-50 p-3">
            <div className="text-2xl font-bold text-sky-700 sm:text-3xl">{result.days}</div>
            <div className="text-xs text-slate-500">วันเรียน</div>
          </div>
          <div className="rounded-2xl bg-emerald-50 p-3">
            <div className="text-2xl font-bold text-emerald-700 sm:text-3xl">{result.coverage ?? "-"}%</div>
            <div className="text-xs text-slate-500">สภาตรวจครอบคลุม</div>
          </div>
          <div className="rounded-2xl bg-amber-50 p-3">
            <div className="text-2xl font-bold text-amber-700 sm:text-3xl">{base ?? "-"}%</div>
            <div className="text-xs leading-tight text-slate-500">คะแนนเทอม 1 (ตั้งต้น)</div>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-3 text-white">
          <span className="text-sm font-semibold">ผ่านเกณฑ์แล้ว</span>
          <span className="text-2xl font-bold">
            {result.rows.filter((r) => r.value !== null && r.value >= TARGET).length}
            <span className="text-base font-semibold"> / {result.rows.length} ข้อ</span>
          </span>
        </div>
      </div>
      {result.rows.map((r) => {
        const tone = r.project.includes("นักเรียน")
          ? { badge: "bg-emerald-100 text-emerald-800", bar: "#34d399" }
          : r.project.includes("ครู")
            ? { badge: "bg-blue-100 text-blue-800", bar: "#60a5fa" }
            : { badge: "bg-orange-100 text-orange-800", bar: "#fb923c" };
        const pass = r.value !== null && r.value >= TARGET;
        return (
          <div key={r.label} className={`${card} border-l-4 !p-3 sm:!p-4`} style={{ borderLeftColor: tone.bar }}>
            <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <span className={`mb-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${tone.badge}`}>โครงงาน{r.project}</span>
                <p className="font-semibold leading-snug">
                  {r.label.includes(" (") ? (
                    <>
                      {r.label.split(" (")[0]}{" "}
                      <span className="inline-block whitespace-nowrap">({r.label.split(" (").slice(1).join(" (")}</span>
                    </>
                  ) : (
                    r.label
                  )}
                </p>
              </div>
              <div className="text-right">
                <div className={`text-2xl font-bold ${r.value === null ? "text-slate-400" : pass ? "text-emerald-600" : "text-amber-600"}`}>
                  {r.value === null ? "-" : `${r.value}%`}
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    r.value === null ? "bg-slate-100 text-slate-500" : pass ? "bg-emerald-500 text-white shadow-[0_2px_0_#047857]" : "bg-amber-400 text-white shadow-[0_2px_0_#b45309]"
                  }`}
                >
                  {pass && <CheckCircle className="h-3.5 w-3.5" />}
                  {r.value === null ? "ยังไม่มีข้อมูล" : pass ? "ผ่าน" : "ยังไม่ผ่าน"}
                </span>
              </div>
            </div>
            <div className="mt-5">
              <Meter value={r.value} target />
            </div>
            <p className="mt-1.5 text-xs text-slate-500">{r.detail}</p>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- หน้าของครู / ผอ.
export function StaffApp46({
  user,
  inspections,
  onLogout,
}: {
  user: { role: "teacher" | "director"; id?: string };
  inspections: Inspection46[];
  onLogout: () => void;
}) {
  const { data, error } = useData46();
  const [tab, setTab] = useState<"home" | "eval">("home");
  const me = data?.teachers.find((t) => t.id === (data?.me.id || user.id));
  return (
    <div className="app-bg min-h-screen pb-10 text-slate-800">
      <header className="header-3d sticky top-0 z-40 p-3 text-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-[15px] font-bold leading-tight">ระบบตรวจเวรทำความสะอาด</h1>
            <p className="truncate text-xs text-emerald-100">{user.role === "director" ? "ผู้อำนวยการ" : me?.name || "ครู"}</p>
          </div>
          <div className="flex shrink-0 gap-2">
            {user.role === "director" && (
              <button type="button" onClick={() => setTab(tab === "home" ? "eval" : "home")} className="rounded-xl bg-emerald-700 px-3 py-2 text-sm font-bold">
                {tab === "home" ? "ประเมินผล" : "สรุปสัปดาห์"}
              </button>
            )}
            <button type="button" onClick={onLogout} className="rounded-xl bg-emerald-700 p-2" aria-label="ออกจากระบบ">
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-4xl space-y-4 p-4">
        {error && <p className="rounded-lg bg-red-50 p-3 text-red-700">{error}</p>}
        {!data && !error && <p className="py-10 text-center text-slate-500">กำลังโหลดข้อมูล...</p>}
        {data && tab === "eval" && <MonthlyScore46 inspections={inspections} />}
        {data && tab === "eval" && <ProjectEvaluation46 inspections={inspections} />}
        {data && tab === "home" && user.role === "teacher" && me && <TeacherHome data={data} me={me} inspections={inspections} />}
        {data && tab === "home" && user.role === "director" && <DirectorHome data={data} inspections={inspections} />}
      </main>
    </div>
  );
}

const ZoneTodayGrid = ({ inspections, date }: { inspections: Inspection46[]; date: string }) => {
  const done = new Set(latestByDayZone(inspections, date, date).map((i) => Number(i.zoneId)));
  return (
    <div className="grid grid-cols-3 gap-2">
      {ZONE_GRADES.map((g, i) => (
        <div key={g} className={`rounded-2xl border p-2 text-center text-sm shadow-[0_3px_0_rgba(15,23,42,0.06)] ${done.has(i + 1) ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
          <div className="font-bold">เขต {i + 1} <span className="font-normal">({g})</span></div>
          <div className={`mx-auto mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${done.has(i + 1) ? "bg-emerald-500 text-white" : "bg-white text-amber-700"}`}>
            {done.has(i + 1) ? <CheckCircle className="h-3.5 w-3.5" /> : null}
            {done.has(i + 1) ? "ตรวจแล้ว" : "ยังไม่ตรวจ"}
          </div>
        </div>
      ))}
    </div>
  );
};

function TeacherHome({ data, me, inspections }: { data: Data46; me: Teacher46; inspections: Inspection46[] }) {
  const today = todayKey();
  const holidays = new Set(data.holidays.map((h) => h.date));
  const dayName = DAY_NAMES[parseLocalDate(today).getDay()];
  const isSchoolDay = schoolDays(today, today, holidays).length === 1;
  const onDuty = isSchoolDay && me.dutyDays.includes(dayName);
  const done = data.duty.find((d) => d.date === today && d.type === "duty" && d.teacherId === me.id);
  const todayDuty = dutyOfDay(data, today);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const week = weekStartOf(today);
  const nextDuty = (() => {
    for (let k = addDays(today, 1), i = 0; i < 21; i++, k = addDays(k, 1)) {
      if (schoolDays(k, k, holidays).length && me.dutyDays.includes(DAY_NAMES[parseLocalDate(k).getDay()])) return k;
    }
    return "";
  })();
  const saveDuty = async () => {
    setBusy(true);
    try {
      await api46("saveDuty46", { date: today, type: "duty", comment });
      setMsg("บันทึกการดูเวรแล้ว ขอบคุณครับ");
      invalidate46();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    }
    setBusy(false);
  };
  return (
    <>
      <StaffHero
        char="teacher"
        kicker={thaiDay(today)}
        title={`สวัสดี ${me.name}`}
        chips={
          <>
            {onDuty ? <Chip strong>วันนี้เป็นครูเวร</Chip> : nextDuty ? <Chip>เวรถัดไป วัน{DAY_NAMES[parseLocalDate(nextDuty).getDay()]} {thaiDate(nextDuty)}</Chip> : null}
            {me.homeroom.length > 0 && <Chip>ครูประจำชั้น {me.homeroom.join(", ")}</Chip>}
          </>
        }
      />
      <section className={`${card} border-t-4 border-t-blue-500`}>
        <h2 className="mb-1 flex items-center gap-2 text-lg font-bold">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-100"><ClipboardCheck className="h-5 w-5 text-blue-600" /></span> ครูเวรประจำวัน
        </h2>
        <p className="mb-3 text-xs text-slate-500">
          ครูเวรวันนี้: {!isSchoolDay ? "วันนี้ไม่มีเรียน" : todayDuty.team.length ? todayDuty.team.map((t) => t.name).join(", ") : "ยังไม่ได้ตั้ง"}
        </p>
        {onDuty ? (
          <div className="space-y-3">
            <ZoneTodayGrid inspections={inspections} date={today} />
            <p className="text-xs text-slate-500">เขตสีเหลืองยังไม่มีพี่สภาตรวจ ครูช่วยเตือนพี่สภาได้</p>
            {todayDuty.checks.length > 0 && (
              <div className="rounded-xl bg-emerald-50 p-3">
                <p className="flex items-center gap-2 font-bold text-emerald-700">
                  <CheckCircle className="h-5 w-5" /> วันนี้ครูเวรดูเวรแล้ว
                </p>
                {todayDuty.checks.map((c) => (
                  <p key={c.teacherId} className="mt-1 text-sm text-emerald-900">
                    {c.name}
                    {c.comment && <span className="text-slate-600"> · "{c.comment}"</span>}
                  </p>
                ))}
              </div>
            )}
            {!done && (
              <>
                <textarea
                  id="duty46-comment"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="คำชมหรือคำแนะนำสั้น ๆ (ไม่บังคับ)"
                  className="w-full rounded-xl border p-3 text-base"
                  rows={2}
                />
                <button type="button" disabled={busy} onClick={saveDuty} className={`${btn} w-full bg-blue-600 py-4 text-lg text-white`}>
                  <CheckCircle className="h-5 w-5" /> {todayDuty.checks.length ? "ฉันดูเวรด้วย" : "ดูเวรแล้ว"}
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="rounded-2xl bg-slate-50 p-3 text-sm text-slate-600">
            {me.dutyDays.length ? (
              <>
                วันนี้ไม่ใช่วันเวรของครู ปุ่ม <b>"ดูเวรแล้ว"</b> จะขึ้นในวันเวร
                {nextDuty && <> · เวรครั้งถัดไป <b>วัน{DAY_NAMES[parseLocalDate(nextDuty).getDay()]}ที่ {thaiDate(nextDuty)}</b></>}
              </>
            ) : (
              <>ครูยังไม่มีวันเวร (แอดมินตั้งได้ที่ ตั้งค่า → ครูและวันเวร)</>
            )}
            {todayDuty.checks.length > 0 && <p className="mt-1 font-semibold text-emerald-700">วันนี้ {todayDuty.checks.map((c) => c.name).join(", ")} ดูเวรแล้ว</p>}
          </div>
        )}
        {msg && <p className="mt-2 text-sm text-emerald-700">{msg}</p>}
      </section>
      <TeacherScorePanel data={data} meId={me.id} blockedGrades={me.homeroom} highlight={onDuty} />
      {me.homeroom.map((g) => (
        <HomeroomCard key={g} grade={g} week={week} data={data} me={me} inspections={inspections} />
      ))}
    </>
  );
}

function HomeroomCard({ grade, week, data, me, inspections }: { grade: string; week: string; data: Data46; me: Teacher46; inspections: Inspection46[] }) {
  const zone = ZONE_GRADES.indexOf(grade) + 1;
  const end = addDays(week, 4);
  const score = zoneScores(inspections, week, end)[zone - 1];
  const att = data.attendance.filter((a) => a.zoneId === zone && a.date >= week && a.date <= end);
  const weekInsp = latestByDayZone(inspections, week, end)
    .filter((i) => Number(i.zoneId) === zone)
    .sort((a, b) => formatDateKey(a.date).localeCompare(formatDateKey(b.date)));
  const attPct = pct(att.reduce((s, a) => s + a.present, 0), att.reduce((s, a) => s + a.total, 0));
  const acked = data.ack.some((a) => a.weekStart === week && a.personId === me.id && a.grade === grade);
  const [busy, setBusy] = useState(false);
  const ack = async () => {
    setBusy(true);
    try {
      await api46("saveAck46", { weekStart: week, grade });
      invalidate46();
    } catch {
      // แสดงปุ่มเดิมไว้ให้กดใหม่
    }
    setBusy(false);
  };
  if (zone < 1) return null;
  return (
    <section className={`${card} border-t-4 border-t-violet-500`}>
      <h2 className="mb-1 flex items-center gap-2 text-lg font-bold">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100"><Users className="h-5 w-5 text-violet-600" /></span> ห้อง {grade} (เขต {zone}) สัปดาห์นี้
      </h2>
      <p className="mb-3 text-xs text-slate-500">สัปดาห์เริ่ม {thaiDate(week)}</p>
      <div className="mb-3 grid grid-cols-2 gap-3 text-center">
        <div className="rounded-2xl bg-violet-50 p-3">
          <div className="text-3xl font-bold text-violet-700">{score.percent ?? "-"}%</div>
          <div className="text-xs text-slate-500">คะแนนเวร ({score.count} วันที่ตรวจ)</div>
        </div>
        <div className="rounded-2xl bg-violet-50 p-3">
          <div className="text-3xl font-bold text-violet-700">{attPct ?? "-"}%</div>
          <div className="text-xs text-slate-500">มาทำเวร ({att.length} วันที่เช็กชื่อ)</div>
        </div>
      </div>
      <div className="mb-3">
        <p className="mb-1.5 text-sm font-bold text-slate-700">ผลตรวจและหมายเหตุจากสภานักเรียน</p>
        {weekInsp.length ? (
          <ul className="divide-y divide-violet-100 overflow-hidden rounded-xl border border-violet-100">
            {weekInsp.map((i) => (
              <li key={formatDateKey(i.date)} className="flex items-start gap-2 bg-white px-3 py-2 text-sm">
                <span className="w-14 shrink-0 text-xs text-slate-500">{thaiDate(formatDateKey(i.date)).replace(/ \d+$/, "")}</span>
                <span className="min-w-0 flex-1 text-slate-700">{i.notes?.trim() ? i.notes : <span className="text-slate-400">ไม่มีหมายเหตุ</span>}</span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${Number(i.score) >= 3 ? "bg-emerald-50 text-emerald-700" : Number(i.score) >= 2 ? "bg-sky-50 text-sky-700" : "bg-amber-50 text-amber-800"}`}>
                  {i.score ?? "-"}/3{i.status === "pending" ? " · รออนุมัติ" : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-500">ยังไม่มีผลตรวจสัปดาห์นี้</p>
        )}
      </div>
      <div className="mb-3">
        <p className="mb-1.5 text-sm font-bold text-slate-700">นักเรียนที่ขาดเวรสัปดาห์นี้</p>
        {att.length ? (
          <AbsentList rows={absentSummary(data, week, end, zone)} empty="มาทำเวรครบทุกคน" />
        ) : (
          <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-500">ยังไม่มีการเช็กชื่อสัปดาห์นี้</p>
        )}
      </div>
      {acked ? (
        <p className="flex items-center gap-2 rounded-xl bg-violet-50 p-3 font-bold text-violet-700">
          <CheckCircle className="h-5 w-5" /> รับทราบผลสัปดาห์นี้แล้ว
        </p>
      ) : (
        <button type="button" disabled={busy} onClick={ack} className={`${btn} w-full bg-violet-600 py-4 text-lg text-white`}>
          <UserCheck className="h-5 w-5" /> รับทราบผลห้อง
        </button>
      )}
    </section>
  );
}

function DirectorHome({ data, inspections }: { data: Data46; inspections: Inspection46[] }) {
  const today = todayKey();
  const week = weekStartOf(today);
  const end = addDays(week, 4);
  const holidays = new Set(data.holidays.map((h) => h.date));
  const days = schoolDays(week, today < end ? today : end, holidays);
  const scores = zoneScores(inspections, week, end);
  const top = scores.filter((s) => s.percent !== null).sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0)).slice(0, 3);
  const checked = latestByDayZone(inspections, week, end).length;
  const dutyCount = data.duty.filter((d) => d.type === "duty" && d.date >= week && d.date <= end).length;
  const acked = data.ack.some((a) => a.weekStart === week && a.role === "director");
  const [busy, setBusy] = useState(false);
  const ack = async () => {
    setBusy(true);
    try {
      await api46("saveAck46", { weekStart: week });
      invalidate46();
    } catch {
      // กดใหม่ได้
    }
    setBusy(false);
  };
  return (
    <>
      <StaffHero
        char="director"
        tone="orange"
        kicker={thaiDay(today)}
        title="สรุปเวรทำความสะอาด สัปดาห์นี้"
        chips={
          <>
            <Chip strong>สัปดาห์เริ่ม {thaiDate(week)}</Chip>
            <Chip>{acked ? "ผอ. ดูแล้ว" : "ยังไม่ได้กดดูแล้ว"}</Chip>
          </>
        }
      />
      <section className={`${card} border-t-4 border-t-orange-500`}>
        <div className="mb-3 grid grid-cols-2 gap-3 text-center">
          <div className="rounded-2xl bg-orange-50 p-3">
            <div className="text-3xl font-bold text-orange-700">{pct(checked, days.length * ZONE_GRADES.length) ?? "-"}%</div>
            <div className="text-xs text-slate-500">สภาตรวจครอบคลุม</div>
          </div>
          <div className="rounded-2xl bg-orange-50 p-3">
            <div className="text-3xl font-bold text-orange-700">{dutyCount}</div>
            <div className="text-xs text-slate-500">ครั้งที่ครูเวรมาดูเวร</div>
          </div>
        </div>
        <div className="space-y-1.5">
          {scores.map((s) => (
            <div key={s.zone} className="grid grid-cols-[5.5rem_1fr_3rem] items-center gap-2 text-sm">
              <span>
                เขต {s.zone} <span className="text-slate-500">{s.grade}</span>
              </span>
              <Meter value={s.percent} />
              <span className="text-right font-bold">{s.percent ?? "-"}</span>
            </div>
          ))}
        </div>
      </section>
      <DutyWeekCard data={data} week={week} />
      <section className={`${card} relative overflow-hidden border-t-4 border-t-amber-400`}>
        <CardHead char="trophy" small className="mb-3">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Star className="shrink-0 text-amber-500" /> เขตใสปิ๊งประจำสัปดาห์
        </h2>
        </CardHead>
        {top.length ? (
          <ol className="space-y-1">
            {top.map((s, i) => (
              <li key={s.zone} className="flex items-center justify-between gap-2 rounded-2xl bg-amber-50 p-2.5 font-semibold">
                <span className="flex items-center gap-2">
                  <span className={`medal flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold text-white ${["bg-amber-400", "bg-slate-400", "bg-orange-400"][i]}`}>{i + 1}</span>
                  เขต {s.zone} ({s.grade})
                </span>
                <span className="text-lg text-amber-700">{s.percent}%</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-slate-500">ยังไม่มีผลตรวจสัปดาห์นี้</p>
        )}
      </section>
      {acked ? (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 font-bold text-emerald-700">
          <CheckCircle className="h-5 w-5" /> ผอ. ดูสรุปสัปดาห์นี้แล้ว
        </p>
      ) : (
        <button type="button" disabled={busy} onClick={ack} className={`${btn} w-full bg-orange-600 py-4 text-lg text-white`}>
          <CheckCircle className="h-5 w-5" /> ดูแล้ว
        </button>
      )}
    </>
  );
}

// ---------------------------------------------------------------- ประกาศเขตใสปิ๊ง (สภา วันจันทร์)
export function MondayAnnounce46({ inspections }: { inspections: Inspection46[] }) {
  const today = todayKey();
  const isMonday = parseLocalDate(today).getDay() === 1;
  const { data } = useData46(isMonday);
  const [busy, setBusy] = useState(false);
  if (!isMonday || !data) return null;
  const lastWeek = addDays(weekStartOf(today), -7);
  const top = zoneScores(inspections, lastWeek, addDays(lastWeek, 4))
    .filter((s) => s.percent !== null)
    .sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0))
    .slice(0, 3);
  const done = data.duty.some((d) => d.date === today && d.type === "announce");
  return (
    <div className="mx-auto mb-4 max-w-2xl rounded-3xl border border-amber-200 bg-amber-50 p-4 shadow-[0_8px_20px_-14px_rgba(217,119,6,0.6)]">
      <h3 className="mb-2 flex items-center gap-2 font-bold">
        <Megaphone className="h-5 w-5 text-amber-600" /> วันจันทร์: ประกาศเขตใสปิ๊งของสัปดาห์ที่แล้ว
      </h3>
      <p className="mb-3 text-sm">{top.length ? top.map((s, i) => `${i + 1}. เขต ${s.zone} (${s.grade}) ${s.percent}%`).join("  ·  ") : "สัปดาห์ที่แล้วยังไม่มีผลตรวจ"}</p>
      {done ? (
        <p className="font-bold text-emerald-700">ประกาศหน้าเสาธงแล้ว</p>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await api46("saveDuty46", { date: today, type: "announce" });
              invalidate46();
            } catch {
              // กดใหม่ได้
            }
            setBusy(false);
          }}
          className={`${btn} bg-amber-500 text-white`}
        >
          <Megaphone className="h-5 w-5" /> ประกาศแล้ว
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- แอดมิน: จัดการข้อมูล
export type TableKey = "students" | "teachers" | "holidays" | "zones";
const COLUMNS: Record<TableKey, Array<{ key: string; label: string; width?: string }>> = {
  students: [
    { key: "StudentID", label: "เลขประจำตัว", width: "6rem" },
    { key: "Grade", label: "ชั้น", width: "4.5rem" },
    { key: "Prefix", label: "คำนำหน้า", width: "6rem" },
    { key: "FirstName", label: "ชื่อ" },
    { key: "LastName", label: "นามสกุล" },
    { key: "Active", label: "ใช้งาน", width: "5rem" },
  ],
  teachers: [
    { key: "TeacherID", label: "รหัส", width: "4.5rem" },
    { key: "Name", label: "ชื่อ-สกุล" },
    { key: "HomeroomGrades", label: "ประจำชั้น", width: "6rem" },
    { key: "DutyDays", label: "วันเวร", width: "7rem" },
    { key: "Role", label: "บทบาท", width: "6rem" },
  ],
  zones: [
    { key: "ZoneID", label: "เขตที่", width: "4rem" },
    { key: "Grade", label: "ชั้นที่รับผิดชอบ เช่น ป.1", width: "6rem" },
    { key: "Area", label: "พื้นที่ (สรุปสั้น ๆ)" },
    { key: "Spots", label: "จุดที่ต้องตรวจ (คั่นด้วย | )" },
    { key: "Toilet", label: "ห้องน้ำที่ดูแล" },
  ],
  holidays: [
    { key: "Date", label: "วันที่ (ปปปป-ดด-วว)", width: "9rem" },
    { key: "Name", label: "ชื่อวันหยุด" },
    { key: "Note", label: "หมายเหตุ" },
  ],
};
type Row = Record<string, string>;

/** ตรวจตารางเขตก่อนบันทึก คืนข้อความปัญหา (ถ้ามี) */
export const zoneRowsProblem = (rows: Row[]): string => {
  if (!rows.length) return "ต้องมีอย่างน้อย 1 เขต";
  const ids = rows.map((r) => Number(r.ZoneID));
  if (ids.some((n) => !Number.isInteger(n) || n < 1)) return "เลขเขตต้องเป็นตัวเลข 1 ขึ้นไป";
  if (new Set(ids).size !== ids.length) return "เลขเขตซ้ำกัน";
  const sorted = [...ids].sort((a, b) => a - b);
  if (sorted.some((n, i) => n !== i + 1)) return "เลขเขตต้องเรียงต่อกัน 1, 2, 3… ไม่ข้าม";
  const grades = rows.map((r) => String(r.Grade || "").trim());
  if (grades.some((g) => !g)) return "กรุณาใส่ชั้นของทุกเขต";
  if (new Set(grades).size !== grades.length) return "ชั้นซ้ำกัน (1 ชั้นต่อ 1 เขต)";
  return "";
};

const toRows = (data: Data46, table: TableKey): Row[] => {
  if (table === "students")
    return (data.students ?? []).map((s) => ({
      StudentID: s.id,
      Grade: s.grade,
      ZoneID: String(s.zoneId),
      Prefix: s.prefix,
      FirstName: s.first,
      LastName: s.last,
      Active: s.active ? "TRUE" : "FALSE",
    }));
  if (table === "teachers")
    return data.teachers.map((t) => ({
      TeacherID: t.id,
      Name: t.name,
      HomeroomGrades: t.homeroom.join(","),
      DutyDays: t.dutyDays.join(","),
      Role: t.role,
    }));
  if (table === "zones")
    return ZONES.map((z) => ({ ZoneID: String(z.id), Grade: z.class, Area: z.desc, Spots: z.spots.join(" | "), Toilet: z.toilet }));
  return data.holidays.map((h) => ({ Date: h.date, Name: h.name, Note: h.note ?? "" }));
};

export function AdminData46({ initialTable = "teachers", hideTabs = false }: { initialTable?: TableKey; hideTabs?: boolean } = {}) {
  const { data, error } = useData46();
  const [table, setTable] = useState<TableKey>(initialTable);
  const [rows, setRows] = useState<Row[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState({ who: "teacher", password: "" });
  const [openRow, setOpenRow] = useState(-1);
  const [gradeFilter, setGradeFilter] = useState("");
  useEffect(() => {
    if (data) setRows(toRows(data, table));
    setOpenRow(-1);
  }, [data, table]);
  if (error) return <p className={card}>โหลดข้อมูลไม่สำเร็จ: {error}</p>;
  if (!data) return <p className={card}>กำลังโหลดข้อมูล...</p>;
  const cols = COLUMNS[table];
  const setCell = (i: number, key: string, v: string) => setRows((r) => r.map((row, j) => (j === i ? { ...row, [key]: v } : row)));
  const save = async () => {
    setBusy(true);
    setMsg("");
    try {
      const clean = rows
        .filter((r) => Object.values(r).some((v) => String(v).trim()))
        .map((r) => (table === "students" ? { ...r, ZoneID: String(ZONE_GRADES.indexOf(r.Grade) + 1 || "") } : r));
      if (table === "zones") {
        const problem = zoneRowsProblem(clean);
        if (problem) throw new Error(problem);
        clean.forEach((r) => {
          r.ZoneID = String(Number(r.ZoneID));
          r.Grade = String(r.Grade || "").trim();
          r.FullGrade = fullGradeName(r.Grade);
        });
      }
      await api46("saveTable46", { table, rows: clean });
      setMsg("บันทึกแล้ว");
      invalidate46();
      if (table === "zones") {
        setMsg("บันทึกแล้ว กำลังโหลดหน้าใหม่เพื่อใช้เขตพื้นที่ล่าสุด...");
        if (await refreshZones(API_URL, CACHED_ZONES_RAW)) window.location.reload();
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    }
    setBusy(false);
  };
  const savePw = async () => {
    setBusy(true);
    try {
      await api46("setPassword46", pw);
      setMsg(pw.who === "teacher" ? "ตั้งรหัสครูแล้ว" : "ตั้งรหัส ผอ. แล้ว");
      setPw({ ...pw, password: "" });
      invalidate46();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "ตั้งรหัสไม่สำเร็จ");
    }
    setBusy(false);
  };
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className={card}>
        <h2 className="mb-3 flex items-center gap-2 text-xl font-bold">
          <Database className="text-emerald-600" /> {hideTabs ? (table === "teachers" ? "ครูและวันเวร" : table === "students" ? "รายชื่อนักเรียน" : table === "zones" ? "เขตพื้นที่รับผิดชอบ" : "วันหยุด") : "จัดการข้อมูล"}
        </h2>
        <div className={`mb-3 flex flex-wrap gap-2 ${hideTabs ? "hidden" : ""}`}>
          {(["teachers", "students", "holidays"] as TableKey[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTable(t)}
              className={`rounded-xl px-4 py-2 font-bold ${table === t ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"}`}
            >
              {t === "teachers" ? "ครูและวันเวร" : t === "students" ? "รายชื่อนักเรียน" : "วันหยุด"}
            </button>
          ))}
        </div>
        <p className="mb-2 text-xs text-slate-500">
          {table === "teachers" && "วันเวรพิมพ์ชื่อวัน เช่น จันทร์ หรือ จันทร์,พุธ"}
          {table === "students" && "นักเรียนที่ย้ายออก ให้เอาติ๊ก \"ยังเรียนอยู่\" ออกแทนการลบ ข้อมูลเก่าจะไม่หาย · เขตคำนวณจากชั้นให้เอง · แก้เสร็จแล้วกด บันทึก"}
          {table === "holidays" && "วันหยุดจะไม่ถูกนับว่า \"ไม่ได้ตรวจ\" ในปฏิทินและผลการประเมิน"}
          {table === "zones" && "เพิ่ม/ลดเขตได้ตามจำนวนชั้นของโรงเรียน · เลขเขตเรียง 1, 2, 3… ไม่ซ้ำ · 1 ชั้นต่อ 1 เขต · นักเรียนจะถูกจัดเขตตามชั้นให้เอง · ผลตรวจเก่าไม่หาย"}
        </p>
        {table === "students" && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {["", ...ZONE_GRADES].map((g) => (
              <button
                key={g || "all"}
                type="button"
                onClick={() => {
                  setGradeFilter(g);
                  setOpenRow(-1);
                }}
                className={`rounded-full px-3 py-1 text-xs font-bold ${gradeFilter === g ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"}`}
              >
                {g || "ทั้งหมด"} <span className="font-normal opacity-80">{g ? rows.filter((r) => r.Grade === g).length : rows.length}</span>
              </button>
            ))}
          </div>
        )}
        <p className="mb-1.5 text-xs text-slate-500">แตะที่แถวเพื่อแก้ไข</p>
        <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
          {rows.map((r, i) => {
            if (table === "students" && gradeFilter && r.Grade !== gradeFilter && openRow !== i) return null;
            const open = openRow === i;
            const inactive = table === "students" && String(r.Active).toUpperCase() === "FALSE";
            return (
              <div key={i} className={open ? "bg-emerald-50/50" : inactive ? "bg-slate-50" : "bg-white"}>
                <button
                  type="button"
                  onClick={() => setOpenRow(open ? -1 : i)}
                  className="flex min-h-[40px] w-full items-center gap-2 px-2.5 py-1.5 text-left text-sm"
                >
                  {table === "students" && (
                    <>
                      <span className="w-9 shrink-0 text-xs text-slate-400">{r.StudentID || "-"}</span>
                      <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 text-xs font-bold text-emerald-700">{r.Grade || "?"}</span>
                      <span className={`min-w-0 flex-1 truncate ${inactive ? "text-slate-400 line-through" : ""}`}>
                        {r.Prefix}{r.FirstName} {r.LastName}
                        {!r.FirstName && !r.LastName && <span className="text-slate-400">(แถวใหม่ แตะเพื่อกรอก)</span>}
                      </span>
                      {inactive && <span className="shrink-0 text-[11px] text-slate-500">ย้ายออก</span>}
                    </>
                  )}
                  {table === "teachers" && (
                    <>
                      <span className="w-9 shrink-0 text-xs text-slate-400">{r.TeacherID || "-"}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{r.Name || <span className="text-slate-400">(แถวใหม่ แตะเพื่อกรอก)</span>}</span>
                        <span className="block truncate text-[11px] text-slate-500">
                          {r.Role === "director" ? "ผู้อำนวยการ" : [r.HomeroomGrades && `ประจำชั้น ${r.HomeroomGrades}`, r.DutyDays && `เวรวัน ${r.DutyDays}`].filter(Boolean).join(" · ") || "ยังไม่มีชั้น/วันเวร"}
                        </span>
                      </span>
                    </>
                  )}
                  {table === "zones" && (
                    <>
                      <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 text-xs font-bold text-emerald-700">เขต {r.ZoneID || "?"}</span>
                      <span className="w-12 shrink-0 font-semibold">{r.Grade || "-"}</span>
                      <span className="min-w-0 flex-1 truncate text-xs text-slate-500">{r.Area || r.Spots || <span className="text-slate-400">(แถวใหม่ แตะเพื่อกรอก)</span>}</span>
                    </>
                  )}
                  {table === "holidays" && (
                    <>
                      <span className="w-[5.5rem] shrink-0 text-xs text-slate-500">{r.Date ? thaiShortDate(String(r.Date)) : "-"}</span>
                      <span className="min-w-0 flex-1 truncate">{r.Name || <span className="text-slate-400">(แถวใหม่ แตะเพื่อกรอก)</span>}</span>
                    </>
                  )}
                  <span className="shrink-0 text-xs text-emerald-700">{open ? "ปิด" : "แก้"}</span>
                </button>
                {open && (
                  <div className="flex items-start gap-2 border-t border-emerald-100 p-2.5">
                    <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 sm:grid-cols-6">
                      {cols.map((c) =>
                        c.key === "Active" ? (
                          <label key={c.key} className="col-span-2 flex items-center gap-2 self-end py-2 text-sm sm:col-span-1">
                            <input
                              type="checkbox"
                              checked={String(r.Active).toUpperCase() !== "FALSE"}
                              onChange={(e) => setCell(i, "Active", e.target.checked ? "TRUE" : "FALSE")}
                              className="h-5 w-5 accent-emerald-600"
                            />
                            ยังเรียนอยู่
                          </label>
                        ) : c.key === "Role" ? (
                          <label key={c.key} className="min-w-0">
                            <span className="mb-0.5 block text-xs text-slate-500">{c.label}</span>
                            <select
                              value={r.Role === "director" ? "director" : "teacher"}
                              onChange={(e) => setCell(i, "Role", e.target.value)}
                              className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-base"
                            >
                              <option value="teacher">ครู</option>
                              <option value="director">ผู้อำนวยการ</option>
                            </select>
                          </label>
                        ) : (
                          <label key={c.key} className={c.key === "Spots" || c.key === "Area" ? "col-span-2 sm:col-span-6" : c.key === "Name" || c.key === "FirstName" || c.key === "LastName" || c.key === "Toilet" ? "col-span-2 sm:col-span-2" : "min-w-0"}>
                            <span className="mb-0.5 block text-xs text-slate-500">{c.label}</span>
                            <input
                              value={r[c.key] ?? ""}
                              onChange={(e) => setCell(i, c.key, e.target.value)}
                              className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-base"
                            />
                          </label>
                        )
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRows((rs) => rs.filter((_, j) => j !== i));
                        setOpenRow(-1);
                      }}
                      className="p-2 text-red-500"
                      aria-label="ลบแถว"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setRows((r) => [...r, table === "students" ? { Grade: gradeFilter, Active: "TRUE" } : table === "teachers" ? { Role: "teacher" } : table === "zones" ? { ZoneID: String(rows.reduce((m, x) => Math.max(m, Number(x.ZoneID) || 0), 0) + 1) } : {}]);
              setOpenRow(rows.length);
            }}
            className={`${btn} bg-slate-100 text-slate-700`}
          >
            <Plus className="h-4 w-4" /> เพิ่มแถว
          </button>
          <button type="button" disabled={busy} onClick={save} className={`${btn} bg-emerald-600 text-white`}>
            <Save className="h-4 w-4" /> บันทึก
          </button>
          {msg && <span className="self-center text-sm font-bold text-emerald-700">{msg}</span>}
        </div>
      </div>
      <div className={`${card} ${hideTabs && table !== "teachers" ? "hidden" : ""}`}>
        <h3 className="mb-2 font-bold">รหัสผ่านสำหรับครูและ ผอ.</h3>
        <p className="mb-3 text-sm text-slate-500">
          ครูทุกคนใช้รหัสเดียวกัน แล้วเลือกชื่อตัวเองตอนเข้าระบบ · สถานะตอนนี้: ครู {data.passwordSet?.teacher ? "ตั้งแล้ว" : "ยังไม่ตั้ง"} · ผอ.{" "}
          {data.passwordSet?.director ? "ตั้งแล้ว" : "ยังไม่ตั้ง"}
        </p>
        <div className="flex flex-wrap gap-2">
          <select id="pw46-who" value={pw.who} onChange={(e) => setPw({ ...pw, who: e.target.value })} className="rounded-xl border p-3 text-base">
            <option value="teacher">รหัสครู</option>
            <option value="director">รหัส ผอ.</option>
          </select>
          <input
            id="pw46-password"
            type="password"
            autoComplete="new-password"
            value={pw.password}
            onChange={(e) => setPw({ ...pw, password: e.target.value })}
            placeholder="รหัสใหม่ อย่างน้อย 6 ตัว"
            className="min-w-[12rem] flex-1 rounded-xl border p-3 text-base"
          />
          <button type="button" disabled={busy || pw.password.length < 6} onClick={savePw} className={`${btn} bg-slate-800 text-white`}>
            ตั้งรหัส
          </button>
        </div>
      </div>
    </div>
  );
}
