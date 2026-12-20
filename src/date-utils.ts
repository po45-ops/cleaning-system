const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const invalidDate = (): Date => new Date(Number.NaN);

/**
 * Parse a calendar-only value without letting the Date constructor treat it as
 * UTC. Date inputs and Google Sheets date keys represent a local calendar day,
 * so shifting them across a timezone boundary changes their meaning.
 */
export const parseLocalDate = (value: string | Date): Date => {
  if (value instanceof Date) return new Date(value.getTime());

  const text = String(value).trim();
  const match = DATE_ONLY_PATTERN.exec(text);
  if (!match) return new Date(text);

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return invalidDate();
  }

  return date;
};

export const formatDateKey = (value: string | Date): string => {
  const date = parseLocalDate(value);
  if (Number.isNaN(date.getTime())) return String(value).trim().slice(0, 10);

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const getLocalWeekday = (value: string | Date): number =>
  parseLocalDate(value).getDay();

/** ชื่อเดือนแบบย่อ ใช้ในหน้าจอ (เกียรติบัตร/รายงานทางการยังใช้ชื่อเต็ม) */
export const TH_MONTH_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

/** 20 ธ.ค. 69 */
export const thaiShortDate = (value: string | Date): string => {
  const d = parseLocalDate(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return `${d.getDate()} ${TH_MONTH_SHORT[d.getMonth()]} ${String(d.getFullYear() + 543).slice(-2)}`;
};

/** 14–18 ธ.ค. 69 หรือ 30 พ.ย. – 4 ธ.ค. 69 */
export const thaiShortRange = (start: string | Date, end: string | Date): string => {
  const a = parseLocalDate(start);
  const b = parseLocalDate(end);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return `${start} – ${end}`;
  const yy = String(b.getFullYear() + 543).slice(-2);
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear())
    return `${a.getDate()}–${b.getDate()} ${TH_MONTH_SHORT[b.getMonth()]} ${yy}`;
  return `${a.getDate()} ${TH_MONTH_SHORT[a.getMonth()]} – ${b.getDate()} ${TH_MONTH_SHORT[b.getMonth()]} ${yy}`;
};
