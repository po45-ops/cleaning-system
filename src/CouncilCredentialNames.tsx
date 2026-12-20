import { useEffect } from "react";
import { getServerToken } from "./server-auth";
import { DEFAULT_COUNCIL_MEMBERS } from "./council-roster";
import { API_URL } from "./school-config";
import { ZONE_GRADES } from "./zones";

type CouncilAccountOwner = {
  accountId: string;
};

const COUNCIL_ACCOUNT_OWNERS: CouncilAccountOwner[] = Array.from(
  { length: Math.max(9, ZONE_GRADES.length) },
  (_, index) => ({ accountId: `สภา${String(index + 1).padStart(2, "0")}` })
);

const OWNER_BY_ACCOUNT = new Map(
  COUNCIL_ACCOUNT_OWNERS.map((owner, index) => [
    owner.accountId.toLowerCase(),
    { ...owner, groupNumber: index + 1 },
  ])
);

const SCHEDULE_STORAGE_KEY = "cleaning_council_schedule_v1";

/** อ่านรายชื่อสมาชิกของบัญชีสภาจากตารางหมุนเวียนที่แก้ล่าสุด */
const ROSTER_KEY = "cleaning_council_roster_v1";

const readRosterNames = (accountId: string): string[] => {
  try {
    const roster = JSON.parse(localStorage.getItem(ROSTER_KEY) || "{}") as Record<
      string,
      string[]
    >;
    const names = roster?.[accountId];
    return Array.isArray(names)
      ? names.filter((n) => String(n).trim())
      : [...(DEFAULT_COUNCIL_MEMBERS[accountId] || [])];
  } catch {
    return [];
  }
};

export const readGroupMembers = (accountId: string): string[] => {
  const fromRoster = readRosterNames(accountId);
  if (fromRoster.length > 0) return fromRoster;
  try {
    const store = JSON.parse(
      localStorage.getItem(SCHEDULE_STORAGE_KEY) || "{}"
    ) as Record<
      string,
      { updatedAt?: string; groups?: { accountId?: string; members?: string[] }[] }
    >;
    const schedules = Object.values(store).sort((a, b) =>
      String(b?.updatedAt || "").localeCompare(String(a?.updatedAt || ""))
    );
    for (const schedule of schedules) {
      const group = schedule?.groups?.find(
        (item) => item.accountId?.toLowerCase() === accountId.toLowerCase()
      );
      const members = (group?.members || []).filter(
        (name) => typeof name === "string" && name.trim()
      );
      if (members.length > 0) return members;
    }
  } catch {
    // ไม่มีข้อมูลในเครื่องนี้
  }
  return [];
};

const DATA_API_URL = API_URL;
const REVEAL_SECONDS = 30;

// รหัสที่แอดมินกด "แสดงรหัส" เก็บในหน่วยความจำชั่วคราวเท่านั้น ไม่เขียนลง localStorage
let revealedPasswords: Record<string, string> | null = null;
let revealTimer = 0;
let revealMessage = "";
let rerender: () => void = () => undefined;

const hidePasswords = (): void => {
  revealedPasswords = null;
  revealMessage = "";
  window.clearTimeout(revealTimer);
  rerender();
};

const revealPasswords = async (): Promise<void> => {
  if (revealedPasswords) return hidePasswords();
  if (!getServerToken()) {
    revealMessage = "ต้องเข้าสู่ระบบแอดมินด้วยรหัสบนเซิร์ฟเวอร์ก่อน (ออกแล้วเข้าใหม่)";
    rerender();
    return;
  }
  try {
    // fetch ถูกห่อโดย installServerAuth ให้แนบ token ให้อัตโนมัติ
    const response = await fetch(DATA_API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "listCouncilPasswords" }),
    });
    const result = (await response.json()) as {
      status?: string;
      message?: string;
      passwords?: Record<string, string>;
    };
    if (result.status === "success" && result.passwords) {
      revealedPasswords = result.passwords;
      revealMessage = `จะซ่อนอัตโนมัติใน ${REVEAL_SECONDS} วินาที`;
      window.clearTimeout(revealTimer);
      revealTimer = window.setTimeout(hidePasswords, REVEAL_SECONDS * 1000);
    } else {
      revealMessage = result.message || "แสดงรหัสไม่สำเร็จ";
    }
  } catch {
    revealMessage = "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้";
  }
  rerender();
};

const setRowNote = (row: HTMLElement, text: string, ok: boolean): void => {
  const note = row.querySelector<HTMLElement>("[data-row-note]");
  if (!note) return;
  note.textContent = text;
  note.className = `mt-1 text-xs ${ok ? "text-emerald-600" : "text-amber-600"}`;
};

/** บันทึกรายชื่อสมาชิกกลุ่ม (ใช้ทั้งตารางในคอมและการ์ดในมือถือ) */
export const saveCouncilMembers = (accountId: string, raw: string): { ok: boolean; text: string } => {
  const names = raw
    .split(/[,،\n]/)
    .map((name) => name.trim())
    .filter(Boolean);
  try {
    const roster = JSON.parse(localStorage.getItem(ROSTER_KEY) || "{}") as Record<string, string[]>;
    roster[accountId] = names;
    localStorage.setItem(ROSTER_KEY, JSON.stringify(roster));
    window.dispatchEvent(new Event("council-roster-updated"));
    return { ok: true, text: "บันทึกรายชื่อแล้ว (กำลังซิงก์ขึ้นเซิร์ฟเวอร์)" };
  } catch {
    return { ok: false, text: "บันทึกรายชื่อไม่สำเร็จ" };
  }
};

/** ตั้งรหัสบัญชีสภาบนเซิร์ฟเวอร์ */
export const setCouncilPassword = async (accountId: string, password: string): Promise<{ ok: boolean; text: string }> => {
  if (password.length < 6) return { ok: false, text: "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร" };
  if (!getServerToken()) return { ok: false, text: "ต้องเข้าสู่ระบบแอดมินด้วยรหัสบนเซิร์ฟเวอร์ก่อน (ออกแล้วเข้าใหม่)" };
  try {
    const response = await fetch(DATA_API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "setPassword", role: "student", id: accountId, newPassword: password }),
    });
    const result = (await response.json()) as { status?: string; message?: string };
    if (result.status === "success") {
      if (revealedPasswords) revealedPasswords[accountId] = password;
      return { ok: true, text: "ตั้งรหัสใหม่แล้ว ใช้ได้ทุกเครื่อง" };
    }
    return { ok: false, text: result.message || "ตั้งรหัสไม่สำเร็จ" };
  } catch {
    return { ok: false, text: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้" };
  }
};

/** ดึงรหัสทั้งหมดมาแสดงชั่วคราว (ไม่เก็บลงเครื่อง) */
export const fetchCouncilPasswords = async (): Promise<{ ok: boolean; text: string; passwords?: Record<string, string> }> => {
  if (!getServerToken()) return { ok: false, text: "ต้องเข้าสู่ระบบแอดมินด้วยรหัสบนเซิร์ฟเวอร์ก่อน (ออกแล้วเข้าใหม่)" };
  try {
    const response = await fetch(DATA_API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "listCouncilPasswords" }),
    });
    const result = (await response.json()) as { status?: string; message?: string; passwords?: Record<string, string> };
    if (result.status === "success" && result.passwords) return { ok: true, text: "", passwords: result.passwords };
    return { ok: false, text: result.message || "แสดงรหัสไม่สำเร็จ" };
  } catch {
    return { ok: false, text: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้" };
  }
};

export const councilGroupNumber = (accountId: string) => OWNER_BY_ACCOUNT.get(accountId.toLowerCase())?.groupNumber ?? 0;

const saveMembers = (accountId: string, row: HTMLElement, raw: string): void => {
  const names = raw
    .split(/[,،\n]/)
    .map((name) => name.trim())
    .filter(Boolean);
  try {
    const roster = JSON.parse(localStorage.getItem(ROSTER_KEY) || "{}") as Record<
      string,
      string[]
    >;
    roster[accountId] = names;
    localStorage.setItem(ROSTER_KEY, JSON.stringify(roster));
    window.dispatchEvent(new Event("council-roster-updated"));
    setRowNote(row, "บันทึกรายชื่อแล้ว (กำลังซิงก์ขึ้นเซิร์ฟเวอร์)", true);
  } catch {
    setRowNote(row, "บันทึกรายชื่อไม่สำเร็จ", false);
  }
};

const saveServerPassword = async (
  accountId: string,
  row: HTMLElement,
  password: string
): Promise<boolean> => {
  if (password.length < 6) {
    setRowNote(row, "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร", false);
    return false;
  }
  if (!getServerToken()) {
    setRowNote(row, "ต้องเข้าสู่ระบบแอดมินด้วยรหัสบนเซิร์ฟเวอร์ก่อน (ออกแล้วเข้าใหม่)", false);
    return false;
  }
  try {
    const response = await fetch(DATA_API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "setPassword",
        role: "student",
        id: accountId,
        newPassword: password,
      }),
    });
    const result = (await response.json()) as { status?: string; message?: string };
    if (result.status === "success") {
      if (revealedPasswords) revealedPasswords[accountId] = password;
      setRowNote(row, "ตั้งรหัสใหม่แล้ว ใช้ได้ทุกเครื่อง", true);
      return true;
    }
    setRowNote(row, result.message || "ตั้งรหัสไม่สำเร็จ", false);
  } catch {
    setRowNote(row, "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้", false);
  }
  return false;
};

const patchCredentialTable = (): void => {
  const heading = Array.from(
    document.querySelectorAll<HTMLElement>("h1, h2, h3")
  ).find(
    (element) =>
      element.textContent?.includes("จัดการรหัสผ่านสภานักเรียน") ||
      element.textContent?.includes("บัญชีสภานักเรียน")
  );
  // หัวข้อใหม่อยู่ในแถบหัวการ์ด ส่วนตารางอยู่ในการ์ดเดียวกัน จึงต้องขึ้นไปหาการ์ดก่อน
  const section =
    heading?.closest<HTMLElement>("div.rounded-2xl") || heading?.parentElement;
  const table = section?.querySelector<HTMLTableElement>("table");
  if (!table) return;

  table.classList.add("min-w-[850px]");

  const headerRow = table.querySelector<HTMLTableRowElement>("thead tr");
  if (headerRow && !headerRow.querySelector("[data-council-owner-header]")) {
    const ownerHeader = document.createElement("th");
    ownerHeader.dataset.councilOwnerHeader = "true";
    ownerHeader.className = "p-3 min-w-[300px]";
    ownerHeader.textContent = "กลุ่มและรายชื่อนักเรียนผู้ตรวจเวร";
    headerRow.insertBefore(ownerHeader, headerRow.lastElementChild);
  }

  if (headerRow) {
    let pwHeader = headerRow.querySelector<HTMLElement>("[data-council-pw-header]");
    if (!pwHeader) {
      pwHeader = document.createElement("th");
      pwHeader.dataset.councilPwHeader = "true";
      pwHeader.className = "p-3 min-w-[170px]";
      headerRow.insertBefore(pwHeader, headerRow.lastElementChild);
      pwHeader.addEventListener("click", (event) => {
        if ((event.target as HTMLElement).closest("button")) void revealPasswords();
      });
    }
    const label = revealedPasswords ? "ซ่อนรหัส" : "แสดงรหัส";
    const html = `รหัสผ่าน <button type="button" class="ml-1 rounded-lg border border-slate-300 px-2 py-0.5 text-xs font-semibold">${label}</button>${
      revealMessage ? `<div class="mt-1 text-xs font-normal text-amber-600"></div>` : ""
    }`;
    if (pwHeader.dataset.state !== `${label}|${revealMessage}`) {
      pwHeader.innerHTML = html;
      const note = pwHeader.querySelector("div");
      if (note) note.textContent = revealMessage;
      pwHeader.dataset.state = `${label}|${revealMessage}`;
    }
  }

  table.querySelectorAll<HTMLTableRowElement>("tbody tr").forEach((row) => {
    const cells = row.querySelectorAll<HTMLTableCellElement>("td");
    const accountId = cells[1]?.textContent?.trim().toLowerCase() || "";
    const owner = OWNER_BY_ACCOUNT.get(accountId);
    let ownerCell = row.querySelector<HTMLTableCellElement>(
      "[data-council-owner-cell]"
    );

    if (!ownerCell) {
      ownerCell = document.createElement("td");
      ownerCell.dataset.councilOwnerCell = "true";
      ownerCell.className = "p-3 min-w-[300px] text-slate-700";
      row.insertBefore(ownerCell, row.lastElementChild);
      const targetId = owner?.accountId || accountId;
      ownerCell.innerHTML =
        `<div class="font-semibold">${owner ? `กลุ่มที่ ${owner.groupNumber}` : "ไม่ทราบกลุ่ม"}</div>` +
        '<div class="mt-1 flex gap-1">' +
        '<input data-members-input type="text" placeholder="ชื่อนักเรียน คั่นด้วยจุลภาค" class="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-1 text-sm" />' +
        '<button data-members-save type="button" class="rounded-lg bg-indigo-600 px-2 py-1 text-xs font-semibold text-white">บันทึกชื่อ</button>' +
        "</div>";
      const input = ownerCell.querySelector<HTMLInputElement>("[data-members-input]");
      input?.addEventListener("input", () => {
        input.dataset.dirty = "true";
      });
      ownerCell
        .querySelector<HTMLButtonElement>("[data-members-save]")
        ?.addEventListener("click", () => {
          if (!input) return;
          saveMembers(targetId, row, input.value);
          input.dataset.dirty = "false";
        });
    }

    let pwCell = row.querySelector<HTMLTableCellElement>("[data-council-pw-cell]");
    if (!pwCell) {
      pwCell = document.createElement("td");
      pwCell.dataset.councilPwCell = "true";
      pwCell.className = "p-3 text-slate-700";
      pwCell.innerHTML =
        '<div data-pw-text class="font-mono"></div>' +
        '<div class="mt-1 flex gap-1">' +
        '<input data-pw-input type="text" autocomplete="off" placeholder="รหัสใหม่" class="w-28 rounded-lg border border-slate-300 px-2 py-1 text-xs" />' +
        '<button data-pw-save type="button" class="rounded-lg bg-emerald-600 px-2 py-1 text-xs font-semibold text-white">ตั้งรหัส</button>' +
        "</div>" +
        '<div data-row-note></div>';
      row.insertBefore(pwCell, row.lastElementChild);
      const targetId = owner?.accountId || accountId;
      pwCell
        .querySelector<HTMLButtonElement>("[data-pw-save]")
        ?.addEventListener("click", async () => {
          const input = pwCell!.querySelector<HTMLInputElement>("[data-pw-input]");
          if (!input) return;
          if (await saveServerPassword(targetId, row, input.value.trim())) {
            input.value = "";
            rerender();
          }
        });
    }
    const pwText = revealedPasswords
      ? revealedPasswords[accountId] ||
        revealedPasswords[owner?.accountId || ""] ||
        "ยังไม่มีรหัสที่บันทึกไว้"
      : "••••••";
    const pwDisplay = pwCell.querySelector<HTMLElement>("[data-pw-text]");
    if (pwDisplay && pwDisplay.textContent !== pwText) pwDisplay.textContent = pwText;

    const members = owner ? readGroupMembers(owner.accountId) : [];
    const memberInput = ownerCell.querySelector<HTMLInputElement>("[data-members-input]");
    const memberText = members.join(", ");
    if (
      memberInput &&
      document.activeElement !== memberInput &&
      memberInput.dataset.dirty !== "true" &&
      memberInput.value !== memberText
    ) {
      memberInput.value = memberText;
    }
  });
};

/**
 * 1) เติมรายชื่อผู้รับผิดชอบต่อท้ายตารางรหัสผ่านเดิม
 */
export default function CouncilCredentialNames(): null {
  useEffect(() => {
    let frameId = 0;

    const patchScreen = () => {
      window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(() => {
        patchCredentialTable();
      });
    };

    rerender = patchScreen;
    patchScreen();
    const observer = new MutationObserver(patchScreen);
    observer.observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true,
    });

    // สำรองกรณี React อัปเดต DOM โดยไม่เกิด mutation ที่จุดชื่อกลุ่ม
    const intervalId = window.setInterval(patchScreen, 800);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearInterval(intervalId);
      observer.disconnect();
      document
        .querySelectorAll("[data-council-owner-header], [data-council-owner-cell]")
        .forEach((element) => element.remove());
    };
  }, []);

  return null;
}
