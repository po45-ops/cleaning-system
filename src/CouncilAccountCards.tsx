/**
 * บัญชีสภานักเรียนแบบการ์ด สำหรับมือถือ/แท็บเล็ต (ในคอมใช้ตารางเดิม)
 * ข้อมูลเหมือนตารางในคอม: กลุ่ม รายชื่อสมาชิก (แก้+บันทึก) รหัสผ่าน (ดู/ตั้งใหม่) และลบบัญชี
 */
import React, { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, KeyRound, Save, Trash2 } from "lucide-react";
import {
  councilGroupNumber,
  fetchCouncilPasswords,
  readGroupMembers,
  saveCouncilMembers,
  setCouncilPassword,
} from "./CouncilCredentialNames";

type Note = { ok: boolean; text: string } | null;

function AccountCard({
  id,
  revealed,
  onDelete,
  onPasswordSet,
}: {
  id: string;
  revealed: Record<string, string> | null;
  onDelete: () => void;
  onPasswordSet: (pw: string) => void;
}) {
  const group = councilGroupNumber(id);
  const [members, setMembers] = useState(() => readGroupMembers(id).join(", "));
  const [dirty, setDirty] = useState(false);
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);

  // รายชื่ออาจถูกแก้จากเครื่องอื่น/ตารางหมุนเวียน: อัปเดตเมื่อยังไม่ได้พิมพ์แก้
  useEffect(() => {
    const sync = () => !dirty && setMembers(readGroupMembers(id).join(", "));
    window.addEventListener("council-roster-updated", sync);
    const t = window.setInterval(sync, 3000);
    return () => {
      window.removeEventListener("council-roster-updated", sync);
      window.clearInterval(t);
    };
  }, [id, dirty]);

  const pwText = revealed ? revealed[id] || "ยังไม่มีรหัสที่บันทึกไว้" : "••••••";

  return (
    <li className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3">
      <div className="mb-2 flex items-center gap-2">
        <span className="font-bold text-slate-800">{id}</span>
        {group > 0 && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-700">กลุ่มที่ {group}</span>}
        <span className="ml-auto flex items-center gap-1 text-[11px] text-emerald-700">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> ตั้งรหัสแล้ว
        </span>
        <button
          type="button"
          onClick={onDelete}
          aria-label={`ลบบัญชี ${id}`}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-red-500 hover:bg-red-50"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      <label className="block text-xs font-semibold text-slate-500">รายชื่อนักเรียนผู้ตรวจเวร (คั่นด้วยจุลภาค)</label>
      <div className="mt-1 flex gap-1.5">
        <input
          value={members}
          onChange={(e) => {
            setMembers(e.target.value);
            setDirty(true);
          }}
          placeholder="เช่น สมชาย, สมหญิง"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-base"
        />
        <button
          type="button"
          onClick={() => {
            setNote(saveCouncilMembers(id, members));
            setDirty(false);
          }}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-3 text-sm font-bold text-white"
        >
          <Save className="h-4 w-4" /> บันทึก
        </button>
      </div>

      <div className="mt-2.5 flex items-center gap-1.5">
        <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-slate-500">
          <KeyRound className="h-3.5 w-3.5" /> รหัส
        </span>
        <span className="w-16 shrink-0 truncate font-mono text-sm text-slate-700">{pwText}</span>
        <input
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          autoComplete="off"
          placeholder="รหัสใหม่"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-base"
        />
        <button
          type="button"
          disabled={busy || !pw.trim()}
          onClick={async () => {
            setBusy(true);
            const r = await setCouncilPassword(id, pw.trim());
            setNote(r);
            if (r.ok) {
              onPasswordSet(pw.trim());
              setPw("");
            }
            setBusy(false);
          }}
          className="shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50"
        >
          {busy ? "..." : "ตั้งรหัส"}
        </button>
      </div>
      {note && <p className={`mt-1.5 text-xs ${note.ok ? "text-emerald-600" : "text-amber-600"}`}>{note.text}</p>}
    </li>
  );
}

export default function CouncilAccountCards({ ids, onDelete }: { ids: string[]; onDelete: (id: string) => void }) {
  const [revealed, setRevealed] = useState<Record<string, string> | null>(null);
  const [msg, setMsg] = useState("");
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const toggle = async () => {
    if (revealed) {
      setRevealed(null);
      setMsg("");
      return;
    }
    const r = await fetchCouncilPasswords();
    if (r.ok && r.passwords) {
      setRevealed(r.passwords);
      setMsg("จะซ่อนอัตโนมัติใน 30 วินาที");
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        setRevealed(null);
        setMsg("");
      }, 30000);
    } else setMsg(r.text);
  };

  return (
    <div className="lg:hidden">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs text-slate-500">{msg}</span>
        <button type="button" onClick={toggle} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-600">
          {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {revealed ? "ซ่อนรหัส" : "แสดงรหัส"}
        </button>
      </div>
      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {ids.map((id) => (
          <AccountCard
            key={id}
            id={id}
            revealed={revealed}
            onDelete={() => onDelete(id)}
            onPasswordSet={(pw) => revealed && setRevealed({ ...revealed, [id]: pw })}
          />
        ))}
      </ul>
    </div>
  );
}
