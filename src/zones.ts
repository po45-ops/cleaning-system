/**
 * เขตพื้นที่รับผิดชอบ — แหล่งเดียวของทั้งระบบ
 * แอดมินแก้ได้ในหน้า "ตั้งค่า > เขตพื้นที่" (เก็บในแท็บ Zones ของ Google Sheet)
 * ถ้ายังไม่ได้ตั้งค่า ใช้ 9 เขตเริ่มต้นด้านล่าง
 *
 * อาร์เรย์ที่ export ทุกตัวเป็น "ตัวเดิม" ตลอดอายุหน้าเว็บ (แก้เนื้อในด้วย applyZones)
 * ไฟล์อื่นจึง import ไปใช้ได้ตรง ๆ และเห็นค่าใหม่ทันที
 */
export type Zone = {
  id: number;
  name: string;
  class: string;
  fullClass: string;
  desc: string;
  spots: string[];
  toilet: string;
};

export type ServerZone = {
  id: number;
  grade: string;
  fullGrade?: string;
  area?: string;
  spots?: string[];
  toilet?: string;
};

export const DEFAULT_ZONES: Zone[] = [
  {
    id: 1,
    name: "เขต 1",
    class: "ป.1",
    fullClass: "ชั้นประถมศึกษาปีที่ 1",
    desc: "หน้าอาคารและรอบอาคารสีม่วงของ ป.6, ม.1 และ ป.1 และทางเดินมาห้องประชุม",
    spots: [
      "หน้าอาคารสีม่วง ของ ป.6, ม.1 และ ป.1",
      "รอบอาคารสีม่วง ของ ป.6, ม.1 และ ป.1",
      "ทางเดินมาห้องประชุม",
    ],
    toilet: "ข้างห้องครูต่าย",
  },
  {
    id: 2,
    name: "เขต 2",
    class: "ป.2",
    fullClass: "ชั้นประถมศึกษาปีที่ 2",
    desc: "รอบอาคาร ป.2–ป.3 รวมอาคารโรงจอดรถ รอบบริเวณหน้าหอพักหญิง และบ้านพักครู",
    spots: [
      "รอบอาคาร ป.2–ป.3",
      "อาคารโรงจอดรถ",
      "รอบบริเวณหน้าหอพักหญิง",
      "บ้านพักครู",
    ],
    toilet: "ห้องน้ำลอยฟ้า",
  },
  {
    id: 3,
    name: "เขต 3",
    class: "ป.3",
    fullClass: "ชั้นประถมศึกษาปีที่ 3",
    desc: "ถนนและทางเข้าโรงเรียน ตั้งแต่ทางเข้าจนถึงโรงจอดรถหน้าโรงอาหาร (บริเวณหน้าโรงเรียน)",
    spots: [
      "ถนนและทางเข้าโรงเรียน",
      "บริเวณหน้าโรงเรียน ตั้งแต่ทางเข้าจนถึงโรงจอดรถหน้าโรงอาหาร",
    ],
    toilet: "ห้องน้ำลอยฟ้า",
  },
  {
    id: 4,
    name: "เขต 4",
    class: "ป.4",
    fullClass: "ชั้นประถมศึกษาปีที่ 4",
    desc: "หน้าอาคารหน้าห้องวิชาการครูเป้า บันไดและทางลง (สนามหญ้าและป้าย)",
    spots: [
      "หน้าอาคารหน้าห้องวิชาการครูเป้า",
      "บันไดและทางลง",
      "สนามหญ้าและป้าย",
    ],
    toilet: "ข้างห้องครูแวว",
  },
  {
    id: 5,
    name: "เขต 5",
    class: "ป.5",
    fullClass: "ชั้นประถมศึกษาปีที่ 5",
    desc: "สนามโรงเรียน และอาคารอเนกประสงค์",
    spots: [
      "สนามโรงเรียน",
      "อาคารอเนกประสงค์",
    ],
    toilet: "ข้างห้องครูแก้ม และข้างห้องครูแวว",
  },
  {
    id: 6,
    name: "เขต 6",
    class: "ป.6",
    fullClass: "ชั้นประถมศึกษาปีที่ 6",
    desc: "สนามบาสเกตบอล รอบอาคารยูเอสโอเน็ต (USO Net) โดยรอบ และศาลา",
    spots: [
      "สนามบาสเกตบอล",
      "รอบอาคารยูเอสโอเน็ต (USO Net) โดยรอบ",
      "ศาลา",
    ],
    toilet: "ข้างห้องครูต่าย",
  },
  {
    id: 7,
    name: "เขต 7",
    class: "ม.1",
    fullClass: "ชั้นมัธยมศึกษาปีที่ 1",
    desc: "โรงซักล้าง โรงอาหาร และโรงจอดรถหน้าโรงอาหาร",
    spots: [
      "โรงซักล้าง",
      "โรงอาหาร",
      "โรงจอดรถหน้าโรงอาหาร",
    ],
    toilet: "ข้างห้องครูต่าย",
  },
  {
    id: 8,
    name: "เขต 8",
    class: "ม.2",
    fullClass: "ชั้นมัธยมศึกษาปีที่ 2",
    desc: "หลังอาคารห้องคณิตศาสตร์ รอบอาคารห้องครูก้อย แถวหน้าข้างห้อง ป.4 และทางเดินข้างโรงอาหาร",
    spots: [
      "หลังอาคารห้องคณิตศาสตร์",
      "รอบอาคารห้องครูก้อย",
      "แถวหน้าข้างห้อง ป.4",
      "ทางเดินข้างโรงอาหาร",
    ],
    toilet: "ห้องน้ำลอยฟ้า",
  },
  {
    id: 9,
    name: "เขต 9",
    class: "ม.3",
    fullClass: "ชั้นมัธยมศึกษาปีที่ 3",
    desc: "ทางเดินหน้าห้องน้ำ และแถวหลังทางเดินหน้าอาคาร",
    spots: [
      "ทางเดินหน้าห้องน้ำ",
      "แถวหลังทางเดินหน้าอาคาร",
    ],
    toilet: "ข้างห้องครูแวว",
  },
];

/** ชื่อชั้นแบบเต็ม เช่น ม.2 -> ชั้นมัธยมศึกษาปีที่ 2 */
export const fullGradeName = (g: string) =>
  /^ป\.\s*\d/.test(g)
    ? g.replace(/^ป\.\s*/, "ชั้นประถมศึกษาปีที่ ")
    : /^ม\.\s*\d/.test(g)
      ? g.replace(/^ม\.\s*/, "ชั้นมัธยมศึกษาปีที่ ")
      : /^อ\.\s*\d/.test(g)
        ? g.replace(/^อ\.\s*/, "ชั้นอนุบาลปีที่ ")
        : g;

/** รายการเขตเต็ม (มีจุดตรวจ ห้องน้ำ) */
export const ZONES: Zone[] = DEFAULT_ZONES.map((z) => ({ ...z, spots: [...z.spots] }));
/** ชั้นของแต่ละเขต เรียงตามเลขเขต (index 0 = เขต 1) */
export const ZONE_GRADES: string[] = ZONES.map((z) => z.class);
/** ป้ายสั้น เช่น "เขต 1 ป.1" */
export const ZONE_LABELS: { id: number; label: string }[] = ZONES.map((z) => ({ id: z.id, label: `${z.name} ${z.class}` }));
/** สำหรับตารางคะแนนภาคเรียน */
export const ZONE_CLASSES: { id: number; className: string }[] = ZONES.map((z) => ({ id: z.id, className: z.class }));

const replace = <T,>(target: T[], items: T[]) => {
  target.splice(0, target.length, ...items);
};

/** เปลี่ยนรายการเขตทั้งระบบ (เรียกก่อนแสดงหน้าเว็บ) */
export const applyZones = (list: ServerZone[] | null | undefined): boolean => {
  const clean = (list || [])
    .filter((z) => Number.isInteger(Number(z.id)) && Number(z.id) >= 1)
    .map((z) => ({ ...z, id: Number(z.id), grade: String(z.grade || "").trim() }))
    .sort((a, b) => a.id - b.id);
  if (!clean.length) return false;
  const next: Zone[] = clean.map((z) => {
    const base = DEFAULT_ZONES.find((d) => d.id === z.id && d.class === z.grade);
    const spots = (z.spots || []).map((s) => String(s).trim()).filter(Boolean);
    return {
      id: z.id,
      name: `เขต ${z.id}`,
      class: z.grade || `เขต ${z.id}`,
      fullClass: z.fullGrade?.trim() || fullGradeName(z.grade || ""),
      desc: z.area?.trim() || base?.desc || spots.join(" ") || "",
      spots: spots.length ? spots : base ? [...base.spots] : [],
      toilet: z.toilet?.trim() || base?.toilet || "",
    };
  });
  replace(ZONES, next);
  replace(ZONE_GRADES, next.map((z) => z.class));
  replace(ZONE_LABELS, next.map((z) => ({ id: z.id, label: `${z.name} ${z.class}` })));
  replace(ZONE_CLASSES, next.map((z) => ({ id: z.id, className: z.class })));
  return true;
};

export const zoneById = (id: number | string) => ZONES.find((z) => z.id === Number(id));

// --------------------------------------------------------- โหลดตอนเปิดเว็บ
const CACHE_KEY = "cleaning_zones_v1";

/** ใช้ค่าที่เคยโหลดไว้ในเครื่องทันที (เร็ว ไม่ต้องรอเน็ต) */
export const applyCachedZones = (): string => {
  try {
    const raw = localStorage.getItem(CACHE_KEY) || "";
    if (raw) applyZones(JSON.parse(raw));
    return raw;
  } catch {
    return "";
  }
};

/** ดึงค่าล่าสุดจากเซิร์ฟเวอร์ คืน true ถ้าต่างจากที่ใช้อยู่ (ควรโหลดหน้าใหม่) */
export const refreshZones = async (apiUrl: string, current: string): Promise<boolean> => {
  try {
    const res = await fetch(`${apiUrl}?action=getZones46&t=${Date.now()}`, { cache: "no-store" });
    const json = (await res.json()) as { status?: string; custom?: boolean; data?: ServerZone[] };
    if (json.status !== "success" || !Array.isArray(json.data)) return false;
    const raw = json.custom ? JSON.stringify(json.data) : "";
    if (raw === current) return false;
    try {
      if (raw) localStorage.setItem(CACHE_KEY, raw);
      else localStorage.removeItem(CACHE_KEY);
      // บันทึกสำเร็จจริงเท่านั้นจึงให้โหลดหน้าใหม่ (กันโหลดวนไม่รู้จบ)
      return (localStorage.getItem(CACHE_KEY) || "") === raw;
    } catch {
      // ไม่มีที่เก็บในเครื่อง: ใช้ค่าจากเซิร์ฟเวอร์ไปเลยโดยไม่โหลดหน้าใหม่ (มีผลกับหน้าที่ยังไม่เปิด)
      applyZones(json.data);
      return false;
    }
  } catch {
    return false;
  }
};

// ใช้ค่าที่เคยบันทึกในเครื่องทันทีตอนโหลดไฟล์ (ก่อนไฟล์อื่นนำไปใช้)
export const CACHED_ZONES_RAW = applyCachedZones();
