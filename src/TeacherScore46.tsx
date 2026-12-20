/**
 * ครูประเมินเขตเวร: เลือกเขต แล้วให้คะแนน 4 ข้อ ข้อละ 0-2 (กดในมือถือไม่ถึง 1 นาที)
 * 1 คน ต่อ 1 เขต ต่อ 1 วัน ถ้ากดบันทึกซ้ำในวันเดียวกัน = แก้ไขคะแนนเดิม
 * ครูให้คะแนนเขตของห้องที่ตัวเองเป็นครูประจำชั้นไม่ได้ (กันลำเอียง ตรวจซ้ำที่เซิร์ฟเวอร์ด้วย)
 */
import React, { useMemo, useState } from "react";
import { CheckCircle, ClipboardList, Save } from "lucide-react";
import { deleteTeacherScore46, saveTeacherScore46, todayKey, ZONE_GRADES, type Data46 } from "./Duty46";
import { TEACHER_ITEMS, TEACHER_MAX } from "./monthly46";

const LEVELS = [
  { v: 0, label: "ต้องปรับปรุง", on: "border-red-400 bg-red-50 text-red-700" },
  { v: 1, label: "พอใช้", on: "border-amber-400 bg-amber-50 text-amber-800" },
  { v: 2, label: "ดี", on: "border-emerald-500 bg-emerald-50 text-emerald-700" },
];

export default function TeacherScorePanel({
  data,
  meId,
  blockedGrades = [],
  highlight = false,
}: {
  data: Data46;
  meId: string;
  blockedGrades?: string[];
  highlight?: boolean;
}) {
  const today = todayKey();
  const mine = useMemo(
    () => (data.teacherScores ?? []).filter((s) => s.date === today && s.teacherId === meId),
    [data.teacherScores, today, meId]
  );
  const [zone, setZone] = useState(0);
  const [items, setItems] = useState<Array<number | null>>([null, null, null, null]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const pick = (z: number) => {
    setZone(z);
    setMsg(null);
    const old = mine.find((s) => s.zoneId === z);
    setItems(old && old.items.length === 4 ? old.items.map((n) => Number(n)) : [null, null, null, null]);
    setNote(old?.note ?? "");
  };
  const complete = items.every((v) => v !== null);
  const total = items.reduce<number>((s, v) => s + (v ?? 0), 0);

  const save = async () => {
    if (!zone || !complete) return;
    setBusy(true);
    setMsg(null);
    try {
      await saveTeacherScore46(today, zone, items as number[], note.trim());
      setMsg({ ok: true, text: `บันทึกคะแนนเขต ${zone} แล้ว (${total}/${TEACHER_MAX} คะแนน)` });
      setZone(0);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง" });
    }
    setBusy(false);
  };

  return (
    <section className={`rounded-3xl border bg-white p-4 shadow-sm sm:p-5 border-t-4 border-t-teal-500 ${highlight ? "border-teal-200" : "border-emerald-100"}`}>
      <h2 className="mb-1 flex items-center gap-2 text-lg font-bold">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-100">
          <ClipboardList className="h-5 w-5 text-teal-600" />
        </span>
        ครูให้คะแนนเขตเวร
      </h2>
      <p className="mb-3 text-sm text-slate-500">
        เดินดูเขตไหน กดให้คะแนนเขตนั้น (คะแนนครูคิดเป็น 30% ของคะแนนเวรประจำเดือน)
        {highlight && <span className="font-semibold text-teal-700"> · วันนี้ครูเป็นครูเวร ช่วยสุ่มตรวจสัก 2-3 เขตนะครับ</span>}
      </p>

      <div className="grid grid-cols-3 gap-2">
        {ZONE_GRADES.map((g, i) => {
          const z = i + 1;
          const blocked = blockedGrades.includes(g);
          const done = mine.find((s) => s.zoneId === z);
          const active = zone === z;
          return (
            <button
              key={g}
              type="button"
              disabled={blocked}
              onClick={() => pick(z)}
              className={`min-h-[60px] rounded-2xl border-2 p-2 text-center text-sm transition disabled:cursor-not-allowed disabled:opacity-45 ${
                active ? "border-teal-500 bg-teal-50 shadow-[0_3px_0_#0f766e]" : done ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-white"
              }`}
            >
              <div className="font-bold">เขต {z}</div>
              <div className="text-xs text-slate-500">{g}</div>
              {blocked ? (
                <div className="text-[11px] font-semibold text-slate-500">ห้องของครู</div>
              ) : done ? (
                <div className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-700">
                  <CheckCircle className="h-3 w-3" /> {done.total}/{TEACHER_MAX}
                </div>
              ) : null}
            </button>
          );
        })}
      </div>

      {zone > 0 && (
        <div className="mt-3 space-y-3 rounded-2xl border border-teal-200 bg-teal-50/40 p-3">
          <p className="font-bold">
            เขต {zone} ({ZONE_GRADES[zone - 1]}){mine.some((s) => s.zoneId === zone) && <span className="text-sm font-normal text-slate-500"> · แก้ไขคะแนนที่ให้ไว้วันนี้</span>}
          </p>
          {TEACHER_ITEMS.map((label, k) => (
            <div key={label}>
              <div className="mb-1 text-sm font-semibold">
                {k + 1}. {label}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {LEVELS.map((lv) => (
                  <button
                    key={lv.v}
                    type="button"
                    onClick={() => setItems((a) => a.map((x, j) => (j === k ? lv.v : x)))}
                    className={`min-h-[44px] rounded-xl border-2 px-1 text-sm font-bold ${items[k] === lv.v ? lv.on : "border-slate-200 bg-white text-slate-500"}`}
                  >
                    {lv.label}
                    <span className="block text-[11px] font-normal">{lv.v} คะแนน</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="ข้อสังเกตสั้น ๆ (ไม่บังคับ)"
            rows={2}
            maxLength={200}
            className="w-full rounded-xl border border-slate-300 bg-white p-3 text-base"
          />
          <div className="flex gap-2">
            <button type="button" onClick={() => setZone(0)} className="rounded-xl border border-slate-300 bg-white px-4 py-3 font-bold text-slate-600">
              ยกเลิก
            </button>
            <button
              type="button"
              disabled={!complete || busy}
              onClick={save}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 font-bold text-white disabled:opacity-50"
            >
              <Save className="h-5 w-5" />
              {busy ? "กำลังบันทึก..." : complete ? `บันทึก (${total}/${TEACHER_MAX})` : "ให้คะแนนให้ครบ 4 ข้อ"}
            </button>
          </div>
        </div>
      )}
      {msg && <p className={`mt-2 rounded-lg p-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
    </section>
  );
}

/**
 * แอดมิน: ดู/แก้/ลบ คะแนนที่ครูให้ในเดือนที่เลือก (กรณีครูกดผิด)
 * แก้แล้วยังเป็นคะแนนของครูคนเดิม (ไม่ได้กลายเป็นคะแนนของแอดมิน)
 */
export function TeacherScoreAdmin({ data, month }: { data: Data46; month: string }) {
  const rows = useMemo(
    () =>
      (data.teacherScores ?? [])
        .filter((s) => s.date.startsWith(month))
        .sort((a, b) => b.date.localeCompare(a.date) || a.zoneId - b.zoneId),
    [data.teacherScores, month]
  );
  const [open, setOpen] = useState("");
  const [items, setItems] = useState<number[]>([]);
  const [confirmDel, setConfirmDel] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const nameOf = (id: string) => data.teachers.find((t) => t.id === id)?.name || (id === "admin" ? "แอดมิน" : id);
  const keyOf = (s: { date: string; zoneId: number; teacherId: string }) => `${s.date}_${s.zoneId}_${s.teacherId}`;
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok });
      setOpen("");
      setConfirmDel("");
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "ทำรายการไม่สำเร็จ" });
    }
    setBusy(false);
  };

  return (
    <section className="rounded-3xl border border-emerald-100 bg-white p-4 shadow-sm sm:p-5">
      <h3 className="mb-1 flex items-center gap-2 text-lg font-bold">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-100">
          <ClipboardList className="h-5 w-5 text-teal-600" />
        </span>
        คะแนนที่ครูให้เดือนนี้
      </h3>
      <p className="mb-3 text-xs text-slate-500">ถ้าครูกดผิด แอดมินแตะแถวเพื่อแก้หรือลบได้</p>
      {msg && <p className={`mb-2 rounded-xl px-3 py-2 text-sm font-semibold ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
      {rows.length === 0 ? (
        <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">ยังไม่มีครูให้คะแนนในเดือนนี้</p>
      ) : (
        <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
          {rows.map((s) => {
            const k = keyOf(s);
            const isOpen = open === k;
            return (
              <div key={k} className={isOpen ? "bg-teal-50/40" : "bg-white"}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(isOpen ? "" : k);
                    setItems(s.items.length === 4 ? s.items.map((n) => Number(n)) : [0, 0, 0, 0]);
                    setConfirmDel("");
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2 px-3 py-2 text-left text-sm"
                >
                  <span className="w-[4.5rem] shrink-0 text-xs text-slate-500">{s.date.slice(8, 10)}/{s.date.slice(5, 7)}</span>
                  <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 text-xs font-bold text-emerald-700">เขต {s.zoneId}</span>
                  <span className="min-w-0 flex-1 truncate">{nameOf(s.teacherId)}</span>
                  <span className="shrink-0 font-bold">{s.total}/{TEACHER_MAX}</span>
                  <span className="shrink-0 text-xs text-emerald-700">{isOpen ? "ปิด" : "แก้"}</span>
                </button>
                {isOpen && (
                  <div className="space-y-2 border-t border-teal-100 p-3">
                    {TEACHER_ITEMS.map((label, i) => (
                      <div key={label}>
                        <div className="mb-1 text-xs font-semibold text-slate-600">{i + 1}. {label}</div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {LEVELS.map((lv) => (
                            <button
                              key={lv.v}
                              type="button"
                              onClick={() => setItems((a) => a.map((x, j) => (j === i ? lv.v : x)))}
                              className={`min-h-[40px] rounded-xl border-2 text-xs font-bold ${items[i] === lv.v ? lv.on : "border-slate-200 bg-white text-slate-500"}`}
                            >
                              {lv.label} ({lv.v})
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    {s.note && <p className="text-xs text-slate-500">ข้อสังเกต: {s.note}</p>}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => run(() => saveTeacherScore46(s.date, s.zoneId, items, s.note || "", s.teacherId), "แก้คะแนนแล้ว")}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 font-bold text-white disabled:opacity-50"
                      >
                        <Save className="h-4 w-4" /> บันทึกการแก้ไข
                      </button>
                      {confirmDel === k ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => run(() => deleteTeacherScore46(s.date, s.zoneId, s.teacherId), "ลบคะแนนแล้ว")}
                          className="rounded-xl bg-red-600 px-4 py-2.5 font-bold text-white disabled:opacity-50"
                        >
                          ยืนยันลบ
                        </button>
                      ) : (
                        <button type="button" onClick={() => setConfirmDel(k)} className="rounded-xl border border-red-200 bg-white px-4 py-2.5 font-bold text-red-600">
                          ลบ
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
