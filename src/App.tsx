import React, { useState, useEffect, useRef } from "react";
import type { WorkSheet } from "xlsx-js-style";
import {
  getAcademicWeekNumber,
  isAcademicWeekInTerm,
} from "./report-utils";
import {
  formatDateKey,
  getLocalWeekday,
  parseLocalDate,
} from "./date-utils";
import { fetchReportConfig, saveReportConfig } from "./report-config-sync";
import {
  AdminData46,
  AttendanceCheck,
  MondayAnnounce46,
  ProjectEvaluation46,
  StaffApp46,
  StaffLoginForm,
  saveAttendance46,
  logInspection46,
  useHolidays46,
} from "./Duty46";
import {
  AUTH_EXPIRED_EVENT,
  clearServerSession,
  serverLogin,
  serverLogout,
} from "./server-auth";
import {
  createPasswordVerifier,
  verifyPassword,
  type PasswordVerifier,
} from "./password-utils";
import {
  COUNCIL_ACCOUNT_IDS,
  getDefaultStudentCredentials,
  type StudentCredential,
} from "./student-credentials";
import {
  Camera,
  CheckCircle,
  FileSpreadsheet,
  Printer,
  Clock,
  XCircle,
  AlertCircle,
  Upload,
  FileText,
  UserCheck,
  Users,
  CalendarDays,
  BarChart3,
  LogOut,
  Key,
  Shield,
  Lock,
  Trash2,
  UserPlus,
  Edit,
  Save,
  TableProperties,
  Sparkles,
  ChevronDown,
  Home,
  LogIn,
  Settings,
  Eye,
  EyeOff,
  Trophy,
  Star as StarIcon,
  AlertTriangle,
} from "lucide-react";
import { Char, StepHeader } from "./ui3d";
import CouncilActivity46 from "./CouncilActivity46";
import Certificates46 from "./Certificates46";
import MonthlyScore46 from "./MonthlyScore46";
import PublicDashboard from "./PublicDashboard";
import CouncilOverviewCard from "./CouncilOverviewCard";
import {
  evictReportImages,
  loadReportImage,
  MISSING_IMAGE_PLACEHOLDER,
  type ReportImage,
} from "./report-images";
import { makeQrDataUrl, makeQrModules } from "./qr";
import { rankFeatured, SYSTEM_SITE_URL } from "./featured";
import {
  MAX_REPORT_PDF_BYTES,
  fetchReportPdfLink,
  prepareReportPdfLink,
  uploadReportPdf,
} from "./report-pdf-sync";

type InspectionStatus = "pending" | "approved" | "rejected";

type InspectionRecord = {
  id: string | number;
  date: string;
  zoneId: string | number;
  score: string | number | null;
  notes: string;
  status: InspectionStatus;
  images: string[];
  updatedAt?: string;
  timestamp?: string;
  createdAt?: string;
};

type InspectionInput = Partial<Pick<InspectionRecord, "id" | "notes" | "status" | "images">> & {
  date: string;
  zoneId: string | number;
  score: string | number;
};

type AuthUser = {
  role: "admin" | "student" | "teacher" | "director";
  id?: string;
};

type ApiResponse<T> = {
  status?: string;
  message?: string;
  data?: T;
};

type AppTab =
  | "overview"
  | "student"
  | "teacher"
  | "calendar"
  | "report"
  | "users"
  | "data46"
  | "eval46"
  | "council46";

type LoginMode = "student" | "admin" | "staff";

type LoginScreenProps = {
  onLogin: React.Dispatch<React.SetStateAction<AuthUser | null>>;
  onBack: () => void;
  schoolLogo: string;
  studentCredentials: StudentCredential[];
  adminCredential: PasswordVerifier | null;
  setAdminCredential: React.Dispatch<
    React.SetStateAction<PasswordVerifier | null>
  >;
};

type StudentFormState = {
  date: string;
  zoneId: string;
  score: number | null;
  notes: string;
};

type StudentFormProps = {
  onSave: (data: InspectionRecord) => void;
  inspections: InspectionRecord[];
};

type CalendarStatus = "complete" | "partial" | "missing" | "future" | "weekend";

type CalendarDayInfo = {
  key: string;
  status: CalendarStatus;
  records: InspectionRecord[];
  checkedCount: number;
  isWeekend: boolean;
  isFuture: boolean;
};

type TeacherApprovalProps = {
  inspections: InspectionRecord[];
  updateStatus: (
    id: InspectionRecord["id"],
    status: InspectionStatus
  ) => Promise<boolean>;
  updateInspection: (item: InspectionRecord) => Promise<boolean>;
  deleteInspection: (id: InspectionRecord["id"]) => Promise<boolean>;
  userRole: AuthUser["role"];
};

type ReportSettings = {
  president: string;
  teacher: string;
  director: string;
  headStudentAffairs: string;
  term: string;
  year: string;
  semesterStart: string;
};

type ReportViewProps = {
  inspections: InspectionRecord[];
  schoolLogo: string;
  setSchoolLogo: React.Dispatch<React.SetStateAction<string>>;
  updateInspection: (item: InspectionRecord) => Promise<boolean>;
  createInspection: (item: InspectionInput) => Promise<InspectionRecord | false>;
};

type UserManagementProps = {
  credentials: StudentCredential[];
  setCredentials: React.Dispatch<React.SetStateAction<StudentCredential[]>>;
  adminCredential: PasswordVerifier | null;
  setAdminCredential: React.Dispatch<
    React.SetStateAction<PasswordVerifier | null>
  >;
};

type SpreadsheetRow = Array<string | number>;
type SpreadsheetWorksheet = WorkSheet;
type SpreadsheetStyleOptions = {
  titleRows?: number[];
  headerRows?: number[];
  tableStartRow?: number;
  totalRows?: number[];
};
type DocxModule = typeof import("docx");
type WordAlignment =
  DocxModule["AlignmentType"][keyof DocxModule["AlignmentType"]];
type WordImageRun = InstanceType<DocxModule["ImageRun"]>;
type WordParagraph = InstanceType<DocxModule["Paragraph"]>;
type WordTable = InstanceType<DocxModule["Table"]>;

// === URL ฐานข้อมูล Google Sheets ของคุณ ===
const SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbwfmqSlIqJ0-2CoAQ1Uv7nrL47x3zsqToUWP0brNiHBnJGFIvz450w33ANBmltvOjNPTg/exec";
const DATA_FETCH_TIMEOUT_MS = 15_000;
const STUDENT_CREDENTIALS_KEY = "cleaning_student_credentials_v3";
const ADMIN_CREDENTIAL_KEY = "cleaning_admin_credential_v2";
const MIN_ADMIN_PASSWORD_LENGTH = 6;
const LEGACY_PLAINTEXT_CREDENTIALS_KEY = "cleaning_student_creds";
const LEGACY_SEED_KEY = "cleaning_student_creds_seed_9_groups_v1";
const PREVIOUS_HASHED_CREDENTIALS_KEY = "cleaning_student_credentials_v2";
const LEGACY_CREDENTIAL_KEYS = [
  LEGACY_PLAINTEXT_CREDENTIALS_KEY,
  LEGACY_SEED_KEY,
  PREVIOUS_HASHED_CREDENTIALS_KEY,
];

const isAbortError = (error: unknown): boolean =>
  error instanceof DOMException
    ? error.name === "AbortError"
    : error instanceof Error && error.name === "AbortError";

// --- ข้อมูลพื้นฐาน ---
const ZONES = [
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

const RUBRIC = [
  {
    score: 3,
    label: "ดีมาก",
    color: "bg-green-100 border-green-500 text-green-700",
    desc: "พื้นสะอาดไม่มีขยะ/ฝุ่น, ถังขยะถูกเท, อุปกรณ์เป็นระเบียบ, นักเรียนมาครบ",
  },
  {
    score: 2,
    label: "พอใช้",
    color: "bg-blue-100 border-blue-500 text-blue-700",
    desc: "พื้นสะอาดแต่มีฝุ่นเล็กน้อย, อุปกรณ์ไม่เป็นระเบียบเล็กน้อย, ขาดบางคน",
  },
  {
    score: 1,
    label: "ปรับปรุง",
    color: "bg-yellow-100 border-yellow-500 text-yellow-700",
    desc: "พื้นสกปรก มีขยะ, ไม่เทถังขยะ, อุปกรณ์กระจัดกระจาย, มาทำเวรน้อย",
  },
  {
    score: 0,
    label: "ไม่ผ่าน",
    color: "bg-red-100 border-red-500 text-red-700",
    desc: "ไม่มีการทำความสะอาดเลย หรือไม่มีนักเรียนมาปฏิบัติหน้าที่",
  },
];

const getDefaultWeekday = () => {
  const d = new Date();
  const day = d.getDay();
  if (day === 6) d.setDate(d.getDate() - 1);
  if (day === 0) d.setDate(d.getDate() + 1);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

const formatThaiDateShort = (dateStr: string | Date) => {
  if (!dateStr) return "";
  const d = parseLocalDate(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  const months = [
    "มกราคม",
    "กุมภาพันธ์",
    "มีนาคม",
    "เมษายน",
    "พฤษภาคม",
    "มิถุนายน",
    "กรกฎาคม",
    "สิงหาคม",
    "กันยายน",
    "ตุลาคม",
    "พฤศจิกายน",
    "ธันวาคม",
  ];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear() + 543}`;
};

const formatThaiDateCompact = (dateStr: string | Date) => {
  if (!dateStr) return "";
  const d = parseLocalDate(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  const months = [
    "ม.ค.",
    "ก.พ.",
    "มี.ค.",
    "เม.ย.",
    "พ.ค.",
    "มิ.ย.",
    "ก.ค.",
    "ส.ค.",
    "ก.ย.",
    "ต.ค.",
    "พ.ย.",
    "ธ.ค.",
  ];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear() + 543}`;
};

// Thai academic year: Jan-Apr still belongs to the academic year that began
// in the previous calendar year (semester 2).
const getThaiAcademicYear = (date: Date): number =>
  date.getFullYear() + 543 - (date.getMonth() <= 3 ? 1 : 0);


const getInspectionRevisionTimestamp = (item: InspectionRecord): number => {
  for (const value of [item.updatedAt, item.timestamp, item.createdAt]) {
    if (!value) continue;
    const parsed = new Date(value).getTime();
    if (Number.isFinite(parsed)) return parsed;
  }

  const numericId = Number(item.id);
  if (Number.isFinite(numericId)) return numericId;

  const dateValue = parseLocalDate(item.date).getTime();
  return Number.isFinite(dateValue) ? dateValue : 0;
};

// หากเขตเดิมส่งซ้ำในวันเดียวกัน ใช้ revision ล่าสุดเป็นข้อมูลหลักเสมอ
const pickLatestInspection = (
  current: InspectionRecord | undefined,
  candidate: InspectionRecord
): InspectionRecord => {
  if (!current) return candidate;
  return getInspectionRevisionTimestamp(candidate) >=
    getInspectionRevisionTimestamp(current)
    ? candidate
    : current;
};

// ป้องกันข้อมูลซ้ำทั้งกรณี ID ซ้ำ และกรณีเขตเดิมถูกส่งซ้ำในวันเดียวกัน
const deduplicateInspections = (
  items: InspectionRecord[]
): InspectionRecord[] => {
  const recordsById = new Map<string, InspectionRecord>();

  items.forEach((item, index) => {
    const id = String(item.id || "").trim();
    const key = id ? `id:${id}` : `row:${index}`;
    recordsById.set(key, pickLatestInspection(recordsById.get(key), item));
  });

  const recordsByDateAndZone = new Map<string, InspectionRecord>();
  Array.from(recordsById.values()).forEach((item, index) => {
    const date = formatDateKey(item.date);
    const zoneId = Number(item.zoneId);
    const key = date && zoneId ? `${date}|${zoneId}` : `record:${index}`;
    recordsByDateAndZone.set(
      key,
      pickLatestInspection(recordsByDateAndZone.get(key), item)
    );
  });

  return Array.from(recordsByDateAndZone.values());
};

const compressImage = (file: File): Promise<string> => {
  return new Promise<string>((resolve, reject) => {
    if (!String(file.type || "").startsWith("image/")) {
      reject(new Error("รองรับเฉพาะไฟล์รูปภาพ"));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("อ่านไฟล์รูปภาพไม่สำเร็จ"));
    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => reject(new Error("เปิดไฟล์รูปภาพไม่สำเร็จ"));
      img.src = String(event.target?.result || "");
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX_WIDTH = 800;
        const MAX_HEIGHT = 800;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("ประมวลผลรูปภาพไม่สำเร็จ"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.6);
        resolve(compressedDataUrl);
      };
    };
    reader.readAsDataURL(file);
  });
};

const isInspectionRecord = (value: unknown): value is InspectionRecord => {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<InspectionRecord>;
  return (
    (typeof item.id === "string" || typeof item.id === "number") &&
    typeof item.date === "string" &&
    (typeof item.zoneId === "string" || typeof item.zoneId === "number") &&
    ["pending", "approved", "rejected"].includes(String(item.status)) &&
    Array.isArray(item.images)
  );
};

const readStoredAuthUser = (): AuthUser | null => {
  try {
    const saved = JSON.parse(
      localStorage.getItem("cleaning_auth_user") || "null"
    ) as Partial<AuthUser> | null;
    if (
      !saved ||
      !["admin", "student", "teacher", "director"].includes(String(saved.role))
    ) {
      return null;
    }
    return {
      role: saved.role as AuthUser["role"],
      id: typeof saved.id === "string" ? saved.id : undefined,
    };
  } catch {
    return null;
  }
};

const parseStudentCredentials = (
  saved: string | null
): StudentCredential[] | null => {
  if (saved === null) return null;
  try {
    const parsed = JSON.parse(saved) as unknown;
    if (!Array.isArray(parsed)) return null;
    return parsed.filter(
      (item): item is StudentCredential =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as StudentCredential).id === "string" &&
        COUNCIL_ACCOUNT_IDS.includes((item as StudentCredential).id) &&
        typeof (item as StudentCredential).salt === "string" &&
        typeof (item as StudentCredential).passwordHash === "string"
    );
  } catch {
    return null;
  }
};

const readStoredCredentials = (): StudentCredential[] | null =>
  parseStudentCredentials(localStorage.getItem(STUDENT_CREDENTIALS_KEY));

const readLegacyPlaintextCredentials = (): Array<{
  id: string;
  password: string;
}> | null => {
  const saved = localStorage.getItem(LEGACY_PLAINTEXT_CREDENTIALS_KEY);
  if (saved === null) return null;
  try {
    const parsed = JSON.parse(saved) as unknown;
    if (!Array.isArray(parsed)) return null;
    return parsed
      .filter(
        (item): item is { id: string; password: string } =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as { id?: unknown }).id === "string" &&
          typeof (item as { password?: unknown }).password === "string"
      )
      .map((item) => ({ id: item.id.trim(), password: item.password }))
      .filter((item) => COUNCIL_ACCOUNT_IDS.includes(item.id));
  } catch {
    return null;
  }
};

const readStoredAdminCredential = (): PasswordVerifier | null => {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(ADMIN_CREDENTIAL_KEY) || "null"
    ) as Partial<PasswordVerifier> | null;
    return parsed &&
      typeof parsed.salt === "string" &&
      typeof parsed.passwordHash === "string"
      ? { salt: parsed.salt, passwordHash: parsed.passwordHash }
      : null;
  } catch {
    return null;
  }
};

const prepareSchoolLogo = (file: File): Promise<string> => {
  return new Promise<string>((resolve, reject) => {
    if (!file || !String(file.type || "").startsWith("image/")) {
      reject(new Error("กรุณาเลือกไฟล์รูปภาพ"));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("อ่านไฟล์รูปภาพไม่สำเร็จ"));
    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => reject(new Error("เปิดไฟล์รูปภาพไม่สำเร็จ"));
      img.onload = () => {
        const maxSize = 512;
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("เตรียมรูปภาพไม่สำเร็จ"));
          return;
        }
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/png"));
      };
      img.src = String(event.target?.result || "");
    };
    reader.readAsDataURL(file);
  });
};

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(readStoredAuthUser);

  const [activeTab, setActiveTab] = useState<AppTab>("overview");
  const [evalTab, setEvalTab] = useState<"eval" | "month" | "cert">("month");
  const [settingsTab, setSettingsTab] = useState<"passwords" | "teachers" | "students" | "holidays">("passwords");
  const [showLogin, setShowLogin] = useState(false);
  const [inspections, setInspections] = useState<InspectionRecord[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [dataError, setDataError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const activeDataRequest = useRef<AbortController | null>(null);
  const dataRequestSequence = useRef(0);

  useEffect(() => {
    if (user) {
      localStorage.setItem("cleaning_auth_user", JSON.stringify(user));
    } else {
      localStorage.removeItem("cleaning_auth_user");
      clearServerSession();
      setActiveTab("overview");
    }
  }, [user]);

  useEffect(() => {
    const handleExpired = () => {
      alert("หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบอีกครั้ง");
      setUser(null);
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleExpired);
  }, []);

  const [schoolLogo, setSchoolLogo] = useState<string>(() => {
    return localStorage.getItem("cleaning_school_logo") || "";
  });

  useEffect(() => {
    localStorage.setItem("cleaning_school_logo", schoolLogo);
  }, [schoolLogo]);

  // ตราโรงเรียนเก็บไว้บนเซิร์ฟเวอร์ (ตั้งค่ารายงาน) ดึงมาแสดงทุกเครื่องตั้งแต่เปิดเว็บ
  // ไม่ต้องรอแอดมินเปิดหน้ารายงานก่อน และไม่ทับรูปที่เพิ่งเปลี่ยนในเครื่องนี้
  useEffect(() => {
    fetchReportConfig()
      .then((remote) => {
        if (!remote?.logo) return;
        const localTs = Number(localStorage.getItem("cleaning_report_config_ts") || 0);
        if (remote.updatedAt >= localTs) setSchoolLogo(remote.logo);
      })
      .catch(() => undefined);
  }, []);

  const handleSchoolLogoUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      localStorage.setItem("cleaning_report_config_ts", String(Date.now()));
      setSchoolLogo(await prepareSchoolLogo(file));
    } catch (error) {
      alert(
        error instanceof Error ? error.message : "เพิ่มรูปส่วนหัวไม่สำเร็จ"
      );
    }
  };

  const shouldMigrateLegacyCredentials = useRef(
    localStorage.getItem(STUDENT_CREDENTIALS_KEY) === null &&
      (localStorage.getItem(LEGACY_PLAINTEXT_CREDENTIALS_KEY) !== null ||
        localStorage.getItem(PREVIOUS_HASHED_CREDENTIALS_KEY) !== null)
  );
  const legacyCredentialMigration = useRef<
    Promise<StudentCredential[] | null> | null
  >(null);
  const [studentCredentials, setStudentCredentials] = useState<
    StudentCredential[]
  >(() => readStoredCredentials() ?? getDefaultStudentCredentials());
  const [adminCredential, setAdminCredential] =
    useState<PasswordVerifier | null>(readStoredAdminCredential);

  useEffect(() => {
    if (shouldMigrateLegacyCredentials.current) return;
    localStorage.setItem(
      STUDENT_CREDENTIALS_KEY,
      JSON.stringify(studentCredentials)
    );
  }, [studentCredentials]);

  useEffect(() => {
    if (adminCredential) {
      localStorage.setItem(
        ADMIN_CREDENTIAL_KEY,
        JSON.stringify(adminCredential)
      );
    } else {
      localStorage.removeItem(ADMIN_CREDENTIAL_KEY);
    }
  }, [adminCredential]);

  useEffect(() => {
    const clearLegacyCredentials = () =>
      LEGACY_CREDENTIAL_KEYS.forEach((key) => localStorage.removeItem(key));

    const migrateLegacyCredentials = async (): Promise<
      StudentCredential[] | null
    > => {
      if (!shouldMigrateLegacyCredentials.current) {
        clearLegacyCredentials();
        return null;
      }

      try {
        const previousHashedCredentials = parseStudentCredentials(
          localStorage.getItem(PREVIOUS_HASHED_CREDENTIALS_KEY)
        );
        const legacyPlaintextCredentials = readLegacyPlaintextCredentials();
        let migratedCredentials = previousHashedCredentials;

        if (legacyPlaintextCredentials) {
          const preserveDeletedAccounts =
            localStorage.getItem(LEGACY_SEED_KEY) === "done";
          const credentialMap = new Map<string, StudentCredential>();
          if (!preserveDeletedAccounts) {
            getDefaultStudentCredentials().forEach((credential) =>
              credentialMap.set(credential.id, credential)
            );
          }
          const hashedLegacyCredentials = await Promise.all(
            legacyPlaintextCredentials.map(async ({ id, password }) => ({
              id,
              ...(await createPasswordVerifier(password)),
            }))
          );
          hashedLegacyCredentials.forEach((credential) =>
            credentialMap.set(credential.id, credential)
          );
          migratedCredentials = COUNCIL_ACCOUNT_IDS.flatMap((id) => {
            const credential = credentialMap.get(id);
            return credential ? [credential] : [];
          });
        }

        const credentialsToStore =
          migratedCredentials ?? getDefaultStudentCredentials();
        localStorage.setItem(
          STUDENT_CREDENTIALS_KEY,
          JSON.stringify(credentialsToStore)
        );
        shouldMigrateLegacyCredentials.current = false;
        clearLegacyCredentials();
        return credentialsToStore;
      } catch (migrationError) {
        console.error("ย้ายข้อมูลรหัสนักเรียนไม่สำเร็จ:", migrationError);
        return null;
      }
    };

    legacyCredentialMigration.current ??= migrateLegacyCredentials();
    let active = true;
    void legacyCredentialMigration.current.then((credentials) => {
      if (active && credentials) setStudentCredentials(credentials);
    });
    return () => {
      active = false;
    };
  }, []);

  const fetchFromSheets = async (showLoadingIndicator = false) => {
    const requestSequence = ++dataRequestSequence.current;
    activeDataRequest.current?.abort();
    const controller = new AbortController();
    activeDataRequest.current = controller;
    const timeoutId = window.setTimeout(
      () => controller.abort(),
      DATA_FETCH_TIMEOUT_MS
    );

    if (showLoadingIndicator) setIsLoadingData(true);
    setDataError("");
    try {
      const res = await fetch(`${SCRIPT_URL}?refresh=${Date.now()}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json = (await res.json()) as ApiResponse<unknown[]>;
      if (requestSequence !== dataRequestSequence.current) return;

      if (json.status === "success") {
        const uniqueInspections = deduplicateInspections(
          Array.isArray(json.data) ? json.data.filter(isInspectionRecord) : []
        );
        setInspections(
          uniqueInspections.sort(
            (left, right) =>
              getInspectionRevisionTimestamp(right) -
              getInspectionRevisionTimestamp(left)
          )
        );
        setLastUpdated(new Date());
      } else {
        throw new Error(json.message || "ฐานข้อมูลไม่ตอบกลับตามรูปแบบที่กำหนด");
      }
    } catch (err) {
      if (requestSequence !== dataRequestSequence.current) return;
      const aborted = controller.signal.aborted || isAbortError(err);
      if (!aborted) console.error("โหลดข้อมูลล้มเหลว:", err);
      setDataError(
        aborted
          ? "ฐานข้อมูลใช้เวลาตอบกลับนานเกินไป กรุณาลองรีเฟรชอีกครั้ง"
          : "ไม่สามารถเชื่อมต่อฐานข้อมูลกลางได้ กรุณาลองใหม่อีกครั้ง"
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (requestSequence === dataRequestSequence.current) {
        if (activeDataRequest.current === controller) {
          activeDataRequest.current = null;
        }
        setIsLoadingData(false);
      }
    }
  };

  useEffect(() => {
    void fetchFromSheets(true);
    const refreshInterval = window.setInterval(() => {
      void fetchFromSheets(false);
    }, 30_000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") {
        void fetchFromSheets(false);
      }
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      dataRequestSequence.current += 1;
      activeDataRequest.current?.abort();
      activeDataRequest.current = null;
      window.clearInterval(refreshInterval);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, []);

  const deleteInspection = async (id: InspectionRecord["id"]) => {
    if (
      !window.confirm(
        "คุณแน่ใจหรือไม่ที่จะลบรายการนี้อย่างถาวรออกจากฐานข้อมูล?"
      )
    )
      return false;
    try {
      const response = await fetch(SCRIPT_URL, {
        method: "POST",
        body: JSON.stringify({ action: "delete", id }),
      });
      const json = await response.json();
      if (json.status === "success") {
        alert("ลบข้อมูลสำเร็จ!");
        setInspections((current) =>
          current.filter((item) => String(item.id) !== String(id))
        );
        return true;
      } else {
        alert("เกิดข้อผิดพลาด: " + json.message);
        return false;
      }
    } catch (e) {
      alert("เชื่อมต่อฐานข้อมูลเพื่อลบล้มเหลว");
      return false;
    }
  };

  // ใช้จุดอัปเดตเดียวกันทั้งหน้าอนุมัติ ตารางรายงาน และปฏิทิน
  // เมื่อบันทึกสำเร็จทุกหน้าจะเห็นคะแนนล่าสุดจาก Google Sheets ทันที
  const updateInspectionRecord = async (
    updatedItem: InspectionRecord
  ): Promise<boolean> => {
    try {
      const payload = {
        action: "update",
        id: updatedItem.id,
        zoneId: Number(updatedItem.zoneId),
        score: Number(updatedItem.score),
        notes: updatedItem.notes || "",
        status: updatedItem.status,
        date: updatedItem.date,
        images: updatedItem.images || [],
      };
      const res = await fetch(SCRIPT_URL, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (json.status !== "success") {
        alert("เกิดข้อผิดพลาดจากเซิร์ฟเวอร์: " + json.message);
        return false;
      }

      setInspections((current) =>
        deduplicateInspections(
          current.map((item) =>
            String(item.id) === String(updatedItem.id) ? updatedItem : item
          )
        )
      );
      await fetchFromSheets();
      return true;
    } catch (e) {
      alert("เชื่อมต่อฐานข้อมูลล้มเหลว กรุณาลองใหม่อีกครั้ง");
      return false;
    }
  };

  const createInspectionRecord = async (
    newItem: InspectionInput
  ): Promise<InspectionRecord | false> => {
    const payload: InspectionRecord & { action: "create" } = {
      action: "create",
      id: newItem.id || Date.now().toString(),
      date: formatDateKey(newItem.date),
      zoneId: Number(newItem.zoneId),
      score: Number(newItem.score),
      notes: newItem.notes || "บันทึกโดยแอดมินจากตารางรายงาน",
      status: newItem.status || "approved",
      images: newItem.images || [],
    };
    try {
      const response = await fetch(SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (result.status !== "success") {
        alert("เกิดข้อผิดพลาดจากเซิร์ฟเวอร์: " + result.message);
        return false;
      }
      setInspections((current) =>
        deduplicateInspections([payload, ...current])
      );
      await fetchFromSheets();
      return payload;
    } catch (error) {
      alert("เชื่อมต่อฐานข้อมูลล้มเหลว กรุณาลองใหม่อีกครั้ง");
      return false;
    }
  };

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const confirmLogout = () => {
    void serverLogout();
    setUser(null);
    setShowLogin(false);
    setShowLogoutConfirm(false);
  };

  if (!user && showLogin) {
    return (
      <LoginScreen
        onLogin={setUser}
        onBack={() => setShowLogin(false)}
        schoolLogo={schoolLogo}
        studentCredentials={studentCredentials}
        adminCredential={adminCredential}
        setAdminCredential={setAdminCredential}
      />
    );
  }

  if (!user) {
    return (
      <div className="app-bg min-h-screen font-sans text-slate-800">
        <header className="header-3d sticky top-0 z-40 text-white print:hidden">
          <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-1.5 shadow-sm sm:h-14 sm:w-14">
                {schoolLogo ? (
                  <img
                    src={schoolLogo}
                    alt="ตราโรงเรียนไตรธารวิทยา"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <Shield className="h-7 w-7 text-emerald-600" />
                )}
              </div>
              <div className="min-w-0">
                <h1 className="text-[15px] font-black leading-tight sm:text-xl">
                  ระบบตรวจเวรทำความสะอาด
                </h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <p className="text-xs text-emerald-50 sm:text-sm">
                    โรงเรียนไตรธารวิทยา
                  </p>
                  <span className="rounded-full border border-white/20 bg-emerald-900/25 px-2 py-0.5 text-[10px] font-bold text-emerald-50">
                    หน้าสาธารณะ
                  </span>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-4">
              <div className="hidden rounded-xl border border-white/20 bg-emerald-800/25 p-1 md:flex">
                <span className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-bold text-emerald-700 shadow-sm">
                  <Home className="h-4 w-4" /> ภาพรวม
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowLogin(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-emerald-800/40 px-3 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-white hover:text-emerald-700 sm:px-4"
              >
                <LogIn className="h-4 w-4" />
                <span className="hidden sm:inline">เข้าสู่ระบบเจ้าหน้าที่</span>
                <span className="sm:hidden">เข้าสู่ระบบ</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
          <section className="relative mb-4 flex min-h-[8rem] flex-col justify-center overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 p-4 pr-36 text-white shadow-[0_14px_28px_-16px_rgba(4,120,87,0.8)] sm:min-h-[9rem] sm:p-6 sm:pr-56">
            <div className="absolute -left-6 -top-10 h-28 w-28 rounded-full bg-white/10" />
            <p className="relative text-sm text-emerald-50">ไตรธารใสปิ๊ง เวรเช้าไม่เท</p>
            <p className="relative text-lg font-bold leading-snug sm:text-2xl">วันนี้เขตไหนสะอาดแล้วบ้าง มาดูกัน!</p>
            {/* ตัวการ์ตูนสูงไม่เกินกรอบ ไม่ให้หัวถูกตัดบนจอใหญ่ */}
            <Char name="students" className="absolute bottom-0 right-2 h-[94%] w-auto sm:right-6" />
          </section>
          <PublicDashboard
            inspections={inspections}
            zones={ZONES}
            isLoading={isLoadingData}
            error={dataError}
            lastUpdated={lastUpdated}
            onRefresh={() => void fetchFromSheets(true)}
          />
        </main>

        <footer className="px-4 pb-8 text-center text-xs text-slate-400">
          ระบบตรวจเวรทำความสะอาด โรงเรียนไตรธารวิทยา
        </footer>
      </div>
    );
  }

  if (user && (user.role === "teacher" || user.role === "director")) {
    return (
      <StaffApp46
        user={{ role: user.role, id: user.id }}
        inspections={inspections}
        onLogout={confirmLogout}
      />
    );
  }

  return (
    <div className="app-bg min-h-screen font-sans text-slate-800 pb-20 md:pb-24 print:bg-white print:pb-0">
      <header className="header-3d text-white p-3 md:p-4 print:hidden sticky top-0 z-40">
        <div className="max-w-[1500px] mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="group relative bg-white p-1 rounded-full w-11 h-11 md:w-12 md:h-12 flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
              {schoolLogo ? (
                <img
                  src={schoolLogo}
                  alt="School Logo"
                  className="w-full h-full object-contain"
                />
              ) : (
                <Camera className="w-5 h-5 md:w-6 md:h-6 text-emerald-600" />
              )}
              {user.role === "admin" && (
                <label
                  className="absolute inset-0 flex cursor-pointer items-center justify-center bg-emerald-900/75 text-white opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
                  title="คลิกเพื่อใส่หรือเปลี่ยนตราโรงเรียน"
                >
                  <Upload className="h-4 w-4" />
                  <span className="sr-only">ใส่หรือเปลี่ยนตราโรงเรียน</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={handleSchoolLogoUpload}
                  />
                </label>
              )}
            </div>
            <div className="min-w-0 pr-14 sm:pr-0 md:shrink-0">
              <h1 className="text-[15px] sm:text-base md:text-base lg:text-xl font-bold md:whitespace-nowrap leading-tight drop-shadow-sm">
                ระบบตรวจเวรทำความสะอาด
              </h1>
              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                <p className="text-emerald-100 text-xs md:text-sm md:whitespace-nowrap">
                  โรงเรียนไตรธารวิทยา
                </p>
                <span className="hidden lg:inline-block bg-emerald-800/80 text-emerald-50 text-[10px] px-2 py-0.5 rounded-full border border-emerald-500/50 whitespace-nowrap shadow-sm">
                  {user.role === "admin"
                    ? "โหมดครู/แอดมิน"
                    : `สภานักเรียน: ${user.id}`}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className={`hidden ${user.role === "admin" ? "xl:flex" : "md:flex"} bg-emerald-700/40 p-1 rounded-xl items-center gap-1 border border-emerald-500/30`}>
              <button
                onClick={() => setActiveTab("overview")}
                className={`px-2 lg:px-3 py-2 flex items-center gap-1.5 lg:gap-2 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${
                  activeTab === "overview"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-emerald-50 hover:bg-emerald-600/60"
                }`}
              >
                <Home className="w-4 h-4" /> ภาพรวม
              </button>

              <button
                onClick={() => setActiveTab("student")}
                className={`px-2 lg:px-3 py-2 flex items-center gap-1.5 lg:gap-2 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${
                  activeTab === "student"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-emerald-50 hover:bg-emerald-600/60"
                }`}
              >
                <Users className="w-4 h-4" /> บันทึกผล
              </button>

              <button
                onClick={() => setActiveTab("teacher")}
                className={`px-2 lg:px-3 py-2 flex items-center gap-1.5 lg:gap-2 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${
                  activeTab === "teacher"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-emerald-50 hover:bg-emerald-600/60"
                }`}
              >
                <UserCheck className="w-4 h-4" />{" "}
                {user.role === "admin" ? "ตรวจอนุมัติ" : "สถานะงาน"}
              </button>

              <button
                onClick={() => setActiveTab("calendar")}
                className={`px-2 lg:px-3 py-2 flex items-center gap-1.5 lg:gap-2 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${
                  activeTab === "calendar"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-emerald-50 hover:bg-emerald-600/60"
                }`}
              >
                <CalendarDays className="w-4 h-4" /> ปฏิทิน
              </button>

              {user.role === "admin" && (
                <>
                  <button
                    onClick={() => setActiveTab("report")}
                    className={`px-2 lg:px-3 py-2 flex items-center gap-1.5 lg:gap-2 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${
                      activeTab === "report"
                        ? "bg-white text-emerald-700 shadow-sm"
                        : "text-emerald-50 hover:bg-emerald-600/60"
                    }`}
                  >
                    <FileText className="w-4 h-4" /> รายงาน
                  </button>
                  <button
                    onClick={() => setActiveTab("users")}
                    className={`px-2 lg:px-3 py-2 flex items-center gap-1.5 lg:gap-2 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${
                      (activeTab === "users" || activeTab === "data46")
                        ? "bg-white text-emerald-700 shadow-sm"
                        : "text-emerald-50 hover:bg-emerald-600/60"
                    }`}
                  >
                    <Settings className="w-4 h-4" /> ตั้งค่า
                  </button>
                  <button
                    onClick={() => setActiveTab("council46")}
                    className={`px-2 lg:px-3 py-2 flex items-center gap-1.5 lg:gap-2 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${
                      activeTab === "council46"
                        ? "bg-white text-emerald-700 shadow-sm"
                        : "text-emerald-50 hover:bg-emerald-600/60"
                    }`}
                  >
                    <Users className="w-4 h-4" /> สภา
                  </button>
                  <button
                    onClick={() => setActiveTab("eval46")}
                    className={`px-2 lg:px-3 py-2 flex items-center gap-1.5 lg:gap-2 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${
                      activeTab === "eval46"
                        ? "bg-white text-emerald-700 shadow-sm"
                        : "text-emerald-50 hover:bg-emerald-600/60"
                    }`}
                  >
                    <CheckCircle className="w-4 h-4" /> ประเมินผล
                  </button>
                </>
              )}
            </div>

            <button
              onClick={() => setShowLogoutConfirm(true)}
              className="bg-emerald-700 hover:bg-red-500 text-white p-2 md:px-4 md:py-2 rounded-xl transition-all flex items-center gap-2 text-sm font-bold border border-emerald-600 hover:border-red-500 shadow-sm"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden lg:inline">ออกจากระบบ</span>
            </button>
          </div>
        </div>
      </header>

      <main className={`max-w-[1500px] mx-auto p-4 mt-2 ${user.role === "admin" ? "pb-44 xl:pb-4" : "pb-28 md:pb-4"}`}>
        {activeTab === "overview" ? (
          <>
            {user.role === "admin" && (
              <CouncilOverviewCard inspections={inspections} />
            )}
            <PublicDashboard
              inspections={inspections}
              zones={ZONES}
              isLoading={isLoadingData}
              error={dataError}
              lastUpdated={lastUpdated}
              onRefresh={() => void fetchFromSheets(true)}
            />
          </>
        ) : isLoadingData ? (
          <div className="py-20 text-center text-slate-500 font-bold flex flex-col items-center">
            <div className="w-12 h-12 border-4 border-emerald-200 border-t-emerald-600 rounded-full animate-spin mb-4"></div>
            กำลังดึงข้อมูลล่าสุดจาก Google Sheets...
          </div>
        ) : (
          <>
            {activeTab === "student" && (
              <MondayAnnounce46 inspections={inspections} />
            )}
            {activeTab === "student" && (
              <StudentForm
                inspections={inspections}
                onSave={(data: InspectionRecord) =>
                  setInspections(
                    deduplicateInspections([data, ...inspections])
                  )
                }
              />
            )}
            {activeTab === "teacher" && (
              <TeacherApproval
                inspections={inspections}
                deleteInspection={deleteInspection}
                userRole={user.role}
                updateStatus={async (
                  id: InspectionRecord["id"],
                  status: InspectionStatus
                ) => {
                  const item = inspections.find(
                    (inspection) => String(inspection.id) === String(id)
                  );
                  if (!item) return false;
                  return updateInspectionRecord({ ...item, status });
                }}
                updateInspection={updateInspectionRecord}
              />
            )}
            {activeTab === "calendar" && (
              <InspectionCalendar inspections={inspections} />
            )}
            {user.role === "admin" && activeTab === "report" && (
              <ReportView
                inspections={inspections}
                schoolLogo={schoolLogo}
                setSchoolLogo={setSchoolLogo}
                updateInspection={updateInspectionRecord}
                createInspection={createInspectionRecord}
              />
            )}
            {user.role === "admin" && (activeTab === "users" || activeTab === "data46") && (
              <div className="mx-auto mb-4 grid max-w-2xl grid-cols-4 gap-1 rounded-2xl border border-emerald-100 bg-white p-1 shadow-sm">
                {([["passwords", "รหัสผ่าน"], ["teachers", "ครูและวันเวร"], ["students", "รายชื่อนักเรียน"], ["holidays", "วันหยุด"]] as const).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSettingsTab(k)}
                    className={`rounded-xl px-1 py-2 text-xs font-bold leading-tight transition sm:text-sm ${
                      settingsTab === k ? "nav-3d-active" : "text-slate-500"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {user.role === "admin" && (activeTab === "users" || activeTab === "data46") && settingsTab !== "passwords" && <AdminData46 key={settingsTab} initialTable={settingsTab} hideTabs />}
            {user.role === "admin" && activeTab === "council46" && (
              <CouncilActivity46 inspections={inspections} />
            )}
            {user.role === "admin" && activeTab === "eval46" && (
              <div className="mx-auto mb-4 grid max-w-lg grid-cols-3 gap-1 rounded-2xl border border-emerald-100 bg-white p-1 shadow-sm">
                {([["month", "คะแนนเดือน"], ["cert", "เกียรติบัตร"], ["eval", "ผลประเมิน"]] as const).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setEvalTab(k)}
                    className={`rounded-xl px-3 py-2 text-sm font-bold transition ${evalTab === k ? "nav-3d-active" : "text-slate-500"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {user.role === "admin" && activeTab === "eval46" && evalTab === "eval" && (
              <ProjectEvaluation46 inspections={inspections} />
            )}
            {user.role === "admin" && activeTab === "eval46" && evalTab === "month" && (
              <MonthlyScore46 inspections={inspections} adminScoring />
            )}
            {user.role === "admin" && activeTab === "eval46" && evalTab === "cert" && (
              <Certificates46 inspections={inspections} schoolLogo={schoolLogo} />
            )}
            {user.role === "admin" && (activeTab === "users" || activeTab === "data46") && settingsTab === "passwords" && (
              <UserManagement
                credentials={studentCredentials}
                setCredentials={setStudentCredentials}
                adminCredential={adminCredential}
                setAdminCredential={setAdminCredential}
              />
            )}
          </>
        )}
      </main>

      <nav className={`nav-3d fixed bottom-0 left-0 w-full gap-1 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] z-50 print:hidden ${user.role === "admin" ? "grid grid-cols-4 xl:hidden md:mx-auto md:max-w-3xl md:left-1/2 md:-translate-x-1/2" : "flex justify-between md:hidden"}`}>
        <button
          onClick={() => setActiveTab("overview")}
          className={`flex min-w-0 flex-1 flex-col items-center rounded-2xl px-0.5 py-1.5 ${
            activeTab === "overview"
              ? "nav-3d-active font-bold"
              : "text-slate-400"
          }`}
        >
          <Home className="w-6 h-6 mb-1" />
          <span className="text-[10px]">ภาพรวม</span>
        </button>

        <button
          onClick={() => setActiveTab("student")}
          className={`flex min-w-0 flex-1 flex-col items-center rounded-2xl px-0.5 py-1.5 ${
            activeTab === "student"
              ? "nav-3d-active font-bold"
              : "text-slate-400"
          }`}
        >
          <Camera className="w-6 h-6 mb-1" />
          <span className="text-[10px]">บันทึกผล</span>
        </button>

        <button
          onClick={() => setActiveTab("teacher")}
          className={`relative flex min-w-0 flex-1 flex-col items-center rounded-2xl px-0.5 py-1.5 ${
            activeTab === "teacher"
              ? "nav-3d-active font-bold"
              : "text-slate-400"
          }`}
        >
          <UserCheck className="w-6 h-6 mb-1" />
          {inspections.filter((i) => i.status === "pending").length > 0 && (
            <span className="absolute top-1 right-2 w-3 h-3 bg-red-500 rounded-full border border-white"></span>
          )}
          <span className="text-[10px]">
            {user.role === "admin" ? "อนุมัติ" : "สถานะ"}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("calendar")}
          className={`flex min-w-0 flex-1 flex-col items-center rounded-2xl px-0.5 py-1.5 ${
            activeTab === "calendar"
              ? "nav-3d-active font-bold"
              : "text-slate-400"
          }`}
        >
          <CalendarDays className="w-6 h-6 mb-1" />
          <span className="text-[10px]">ปฏิทิน</span>
        </button>

        {user.role === "admin" && (
          <>
            <button
              onClick={() => setActiveTab("report")}
              className={`flex min-w-0 flex-1 flex-col items-center rounded-2xl px-0.5 py-1.5 ${
                activeTab === "report"
                  ? "nav-3d-active font-bold"
                  : "text-slate-400"
              }`}
            >
              <FileText className="w-6 h-6 mb-1" />
              <span className="text-[10px]">รายงาน</span>
            </button>
            <button
              onClick={() => setActiveTab("users")}
              className={`flex min-w-0 flex-1 flex-col items-center rounded-2xl px-0.5 py-1.5 ${
                (activeTab === "users" || activeTab === "data46")
                  ? "nav-3d-active font-bold"
                  : "text-slate-400"
              }`}
            >
              <Settings className="w-6 h-6 mb-1" />
              <span className="text-[10px]">ตั้งค่า</span>
            </button>
            <button
              onClick={() => setActiveTab("council46")}
              className={`flex min-w-0 flex-1 flex-col items-center rounded-2xl px-0.5 py-1.5 ${
                activeTab === "council46"
                  ? "nav-3d-active font-bold"
                  : "text-slate-400"
              }`}
            >
              <Users className="w-6 h-6 mb-1" />
              <span className="text-[10px]">สภา</span>
            </button>
            <button
              onClick={() => setActiveTab("eval46")}
              className={`flex min-w-0 flex-1 flex-col items-center rounded-2xl px-0.5 py-1.5 ${
                activeTab === "eval46"
                  ? "nav-3d-active font-bold"
                  : "text-slate-400"
              }`}
            >
              <CheckCircle className="w-6 h-6 mb-1" />
              <span className="text-[10px]">ประเมิน</span>
            </button>
          </>
        )}
      </nav>

      {showLogoutConfirm && (
        <div className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl p-6 max-w-sm w-full animate-in fade-in zoom-in duration-200">
            <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mb-4 mx-auto">
              <LogOut className="w-6 h-6 text-red-600" />
            </div>
            <h3 className="text-xl font-bold text-slate-800 mb-2 text-center">
              ยืนยันการออกจากระบบ
            </h3>
            <p className="text-slate-500 mb-6 text-center text-sm">
              คุณต้องการออกจากระบบใช่หรือไม่?
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowLogoutConfirm(false)}
                className="flex-1 px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors"
              >
                ยกเลิก
              </button>
              <button
                onClick={confirmLogout}
                className="flex-1 px-4 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-colors shadow-sm"
              >
                ออกจากระบบ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function LoginScreen({
  onLogin,
  onBack,
  schoolLogo,
  studentCredentials,
  adminCredential,
  setAdminCredential,
}: LoginScreenProps) {
  const [loginMode, setLoginMode] = useState<LoginMode>("student");
  const [studentId, setStudentId] = useState("");
  const [studentPassword, setStudentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isChecking, setIsChecking] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const normalizedStudentId = studentId.trim();
  const storedStudentCredential = studentCredentials.find(
    (credential) => credential.id === normalizedStudentId
  );

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setIsChecking(true);

    try {
      if (loginMode === "student") {
        if (!normalizedStudentId || !studentPassword) {
          setError("กรุณากรอกรหัสประจำตัวและรหัสผ่านให้ครบถ้วน");
          return;
        }
        // 1) ให้เซิร์ฟเวอร์ตรวจรหัสก่อน (ปลอดภัยกว่าตรวจในเบราว์เซอร์)
        const serverResult = await serverLogin({
          role: "student",
          id: normalizedStudentId,
          password: studentPassword,
        });
        if (serverResult.ok) {
          onLogin({
            role: "student",
            id: serverResult.id ?? normalizedStudentId,
          });
          return;
        }
        if (serverResult.code !== "not_configured") {
          setError(serverResult.message);
          return;
        }
        // 2) เซิร์ฟเวอร์ยังไม่ได้ตั้งรหัสบัญชีนี้ -> ใช้วิธีเดิมในเครื่องชั่วคราว
        if (!storedStudentCredential) {
          setError("ไม่พบบัญชีสภานักเรียนนี้ หรือบัญชีถูกปิดใช้งาน");
          return;
        }
        if (await verifyPassword(studentPassword, storedStudentCredential)) {
          onLogin({ role: "student", id: storedStudentCredential.id });
        } else {
          setError("รหัสประจำตัวหรือรหัสผ่านไม่ถูกต้อง");
        }
      } else {
        if (!password) {
          setError("กรุณากรอกรหัสผ่านแอดมิน");
          return;
        }
        const adminServerResult = await serverLogin({
          role: "admin",
          password,
        });
        if (adminServerResult.ok) {
          onLogin({ role: "admin" });
          return;
        }
        if (adminServerResult.code !== "not_configured") {
          setError(adminServerResult.message);
          return;
        }
        if (adminCredential) {
          if (await verifyPassword(password, adminCredential)) {
            onLogin({ role: "admin" });
          } else {
            setError("รหัสผ่านแอดมินไม่ถูกต้อง");
          }
          return;
        }
        if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
          setError(
            `การตั้งค่าครั้งแรกต้องใช้รหัสผ่านอย่างน้อย ${MIN_ADMIN_PASSWORD_LENGTH} ตัวอักษร`
          );
          return;
        }
        setAdminCredential(await createPasswordVerifier(password));
        onLogin({ role: "admin" });
      }
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "ตรวจสอบรหัสผ่านไม่สำเร็จ"
      );
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="app-bg min-h-screen flex flex-col justify-center items-center p-4">
      <div className="relative bg-white rounded-[2rem] shadow-[0_24px_48px_-24px_rgba(4,120,87,0.55)] border border-emerald-100 p-5 sm:p-8 w-full max-w-md overflow-hidden">
        <div className="relative -mx-5 -mt-5 mb-4 h-44 overflow-hidden bg-gradient-to-b from-sky-100 via-emerald-50 to-white sm:-mx-8 sm:-mt-8 sm:h-52">
          <img
            src={`/cleaning-system/img/login-banner.webp`}
            alt=""
            aria-hidden="true"
            width={960}
            height={640}
            className="absolute inset-0 h-full w-full object-cover opacity-30"
          />
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white to-transparent" />
          <Char name="students" className="absolute bottom-1 left-1/2 h-40 w-auto -translate-x-1/2 sm:h-48" />
        </div>
        <div className="text-center mb-5 sm:mb-6">
          <div className="w-20 h-20 mx-auto -mt-2 bg-white border-4 border-emerald-100 rounded-full flex items-center justify-center overflow-hidden mb-3 shadow-[0_8px_18px_-8px_rgba(4,120,87,0.5)]">
            {schoolLogo ? (
              <img
                src={schoolLogo}
                alt="School Logo"
                className="w-full h-full object-contain p-2"
              />
            ) : (
              <Shield className="w-10 h-10 text-emerald-500" />
            )}
          </div>
          <h1 className="text-2xl font-black leading-tight text-emerald-900 sm:text-3xl">
            ระบบตรวจเวร<br />ทำความสะอาด
          </h1>
          <p className="text-emerald-700/80">โรงเรียนไตรธารวิทยา</p>
        </div>

        <div className="flex bg-emerald-50 border border-emerald-100 p-1 rounded-2xl mb-6">
          <button
            type="button"
            onClick={() => {
              setLoginMode("student");
              setError("");
            }}
            className={`flex-1 py-2.5 text-sm font-bold rounded-xl transition-all ${
              loginMode === "student"
                ? "btn-3d text-white"
                : "text-slate-500 hover:bg-emerald-100"
            }`}
          >
            สภานักเรียน
          </button>
          <button
            type="button"
            onClick={() => {
              setLoginMode("admin");
              setError("");
            }}
            className={`flex-1 py-2.5 text-sm font-bold rounded-xl transition-all ${
              loginMode === "admin"
                ? "btn-3d text-white"
                : "text-slate-500 hover:bg-emerald-100"
            }`}
          >
            แอดมิน
          </button>
          <button
            type="button"
            onClick={() => {
              setLoginMode("staff");
              setError("");
            }}
            className={`flex-1 py-2.5 text-sm font-bold rounded-xl transition-all ${
              loginMode === "staff"
                ? "btn-3d text-white"
                : "text-slate-500 hover:bg-emerald-100"
            }`}
          >
            ครู / ผอ.
          </button>
        </div>

        {loginMode === "staff" ? (
          <StaffLoginForm onLogin={(u) => onLogin(u)} />
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm flex items-center gap-2 border border-red-100">
              <AlertCircle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}

          {loginMode === "student" ? (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">
                  รหัสประจำตัว (สภานักเรียน)
                </label>
                <div className="relative">
                  <Users className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="เช่น สภา01"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    className="w-full pl-10 p-3 border-2 border-emerald-100 rounded-2xl outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">
                  รหัสผ่าน
                </label>
                <div className="relative">
                  <Lock className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPw ? "text" : "password"}
                    placeholder="กรอกรหัสผ่าน"
                    value={studentPassword}
                    onChange={(e) => setStudentPassword(e.target.value)}
                    className="w-full pl-10 pr-11 p-3 border-2 border-emerald-100 rounded-2xl outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:text-emerald-700"
                  >
                    {showPw ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">
                รหัสผ่านสำหรับครูผู้ดูแล
              </label>
              <div className="relative">
                <Key className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPw ? "text" : "password"}
                  placeholder="กรอกรหัสผ่าน"
                  value={password}
                  minLength={MIN_ADMIN_PASSWORD_LENGTH}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-11 p-3 border-2 border-emerald-100 rounded-2xl outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:text-emerald-700"
                >
                  {showPw ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
              {!adminCredential && (
                <p className="mt-2 text-xs text-amber-700">
                  ตั้งรหัสผ่านใหม่ อย่างน้อย {MIN_ADMIN_PASSWORD_LENGTH} ตัวอักษร
                </p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={isChecking}
            className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-60 text-white font-bold py-3.5 rounded-xl shadow-lg mt-4"
          >
            <span className="inline-flex items-center gap-2">
              {isChecking ? "กำลังตรวจสอบ..." : "เข้าสู่ระบบ"}
              {!isChecking && <LogIn className="h-5 w-5" />}
            </span>
          </button>
        </form>
        )}

        <button
          type="button"
          onClick={onBack}
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-emerald-500 bg-white px-4 py-3 text-base font-bold text-emerald-700 shadow-[0_3px_0_rgba(4,120,87,0.25)] transition hover:bg-emerald-50 active:translate-y-0.5"
        >
          <Home className="h-5 w-5" /> ดูภาพรวมวันนี้
        </button>
      </div>
    </div>
  );
}

function StudentForm({ onSave, inspections }: StudentFormProps) {
  const [formData, setFormData] = useState<StudentFormState>({
    date: getDefaultWeekday(),
    zoneId: "",
    score: null,
    notes: "",
  });
  const [images, setImages] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [checkedSpots, setCheckedSpots] = useState<number[]>([]);
  const [attendance, setAttendance] = useState<{
    total: number;
    absentIds: string[];
  } | null>(null);

  const selectedZone = ZONES.find((z) => z.id === parseInt(formData.zoneId));
  const toggleSpot = (index: number) =>
    setCheckedSpots((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );

  const hasExistingInspection = (
    zoneId: string | number,
    date = formData.date
  ) => {
    if (!zoneId || !date) return false;
    return inspections.some(
      (item) =>
        formatDateKey(item.date) === date &&
        Number(item.zoneId) === Number(zoneId)
    );
  };
  const isReplacingExisting = hasExistingInspection(formData.zoneId);

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    if (images.length + files.length > 3) {
      alert("กรุณาอัปโหลดรูปภาพให้ครบ 3 รูปเท่านั้น");
      return;
    }
    try {
      setIsSubmitting(true);
      const compressedImages = await Promise.all(
        files.map((file) => compressImage(file))
      );
      setImages((prev) => [...prev, ...compressedImages]);
    } catch (error) {
      alert("เกิดข้อผิดพลาดในการจัดการรูปภาพ");
    } finally {
      setIsSubmitting(false);
    }
  };

  const removeImage = (index: number) => {
    setImages(images.filter((_, i) => i !== index));
  };

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedDateStr = e.target.value;
    const day = getLocalWeekday(selectedDateStr);
    if (day === 0 || day === 6) {
      alert("⚠️ กรุณาเลือกเฉพาะ 'วันจันทร์ - วันศุกร์' เท่านั้นครับ");
      return;
    }
    setFormData({ ...formData, date: selectedDateStr });
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!formData.zoneId) return alert("กรุณาเลือกเขตพื้นที่");
    if (formData.score === null) return alert("กรุณาให้คะแนน");
    if (images.length !== 3) return alert("กรุณาแนบรูปภาพให้ครบ 3 รูป");

    setIsSubmitting(true);
    try {
      const payload: InspectionRecord & { action: "create" } = {
        action: "create",
        id: Date.now().toString(),
        date: formData.date,
        zoneId: parseInt(formData.zoneId),
        score: formData.score,
        notes: formData.notes,
        status: "pending",
        images: images,
      };

      const response = await fetch(SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();

      if (result.status === "success") {
        try {
          await logInspection46(payload.id.toString(), formData.date, parseInt(formData.zoneId));
        } catch {
          // ไม่กระทบผลตรวจ แค่ไม่มีชื่อผู้บันทึก
        }
        if (attendance) {
          try {
            await saveAttendance46(
              formData.date,
              parseInt(formData.zoneId),
              attendance
            );
          } catch {
            alert("บันทึกผลตรวจแล้ว แต่บันทึกการเช็กชื่อไม่สำเร็จ กรุณาส่งใหม่อีกครั้ง");
          }
        }
        onSave(payload);
        setMessage(
          isReplacingExisting
            ? "บันทึกข้อมูลล่าสุดแล้ว รายการใหม่นี้จะแทนรายการเดิมของวันและเขตเดียวกัน"
            : "บันทึกข้อมูลลงฐานข้อมูลสำเร็จ! รอครูผู้ดูแลยืนยัน"
        );
        setFormData({ ...formData, zoneId: "", score: null, notes: "" });
        setCheckedSpots([]);
        setImages([]);
        setTimeout(() => setMessage(""), 4000);
      } else {
        alert("เกิดข้อผิดพลาดจากเซิร์ฟเวอร์: " + result.message);
      }
    } catch (e) {
      alert("ไม่สามารถเชื่อมต่อฐานข้อมูลได้ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-emerald-100 p-4 sm:p-6 max-w-2xl mx-auto">
      <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-emerald-900 sm:text-xl">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100"><Upload className="h-5 w-5 text-emerald-600" /></span>
        บันทึกการตรวจเวรประจำวัน
      </h2>

      {message && (
        <div className="bg-green-50 text-green-700 p-4 rounded-lg mb-6 flex items-center gap-2">
          <CheckCircle className="w-5 h-5 shrink-0" /> {message}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <StepHeader step={1} title="เลือกเขตและจุดตรวจ" hint="เลือกเขตแล้ว จุดตรวจและรายชื่อน้องจะขึ้นมา" />
        <details className="group rounded-2xl border border-emerald-100 bg-emerald-50/40">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-3 text-sm font-bold text-emerald-800">
            <span>ดูจุดตรวจทั้ง {ZONES.length} เขต</span>
            <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
          </summary>
          <div className="space-y-2 border-t border-slate-200 p-3">
            {ZONES.map((z) => (
              <div
                key={z.id}
                className={`rounded-lg border bg-white p-3 text-sm ${
                  String(z.id) === formData.zoneId
                    ? "border-emerald-400"
                    : "border-slate-200"
                }`}
              >
                <div className="font-bold text-slate-800">
                  {z.name} <span className="font-normal text-slate-500">({z.class})</span>
                </div>
                <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-slate-600">
                  {z.spots.map((spot) => (
                    <li key={spot}>{spot}</li>
                  ))}
                </ol>
                {z.toilet && (
                  <p className="mt-1 text-xs text-slate-500">
                    ห้องน้ำใกล้เคียง (ไม่ให้คะแนน): {z.toilet}
                  </p>
                )}
              </div>
            ))}
          </div>
        </details>

        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label className="block text-sm font-semibold mb-2">
              วันที่ตรวจ{" "}
              <span className="text-xs text-red-500 font-normal">
                (จ.-ศ. เท่านั้น)
              </span>
            </label>
            <input
              type="date"
              className="w-full p-3 border rounded-lg outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
              value={formData.date}
              onChange={handleDateChange}
              max={formatDateKey(new Date())}
              required
            />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-2">
              เขตพื้นที่รับผิดชอบ
            </label>
            <select
              className="w-full p-3 border rounded-lg outline-none"
              value={formData.zoneId}
              onChange={(e) => {
                setFormData({ ...formData, zoneId: e.target.value });
                setCheckedSpots([]);
              }}
              required
            >
              <option value="">-- เลือกเขตพื้นที่ --</option>
              {ZONES.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name} ({z.class})
                  {hasExistingInspection(z.id) ? " — ส่งใหม่แทนรายการเดิม" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        {formData.zoneId && (
          <div className="space-y-2">
            {isReplacingExisting && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                <span className="font-bold">มีรายการเดิมอยู่แล้ว</span> การบันทึกจะแทนที่ชุดเดิม
              </div>
            )}
            {selectedZone && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-sm text-slate-700">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="font-bold text-emerald-800">
                    จุดที่ต้องตรวจใน {selectedZone.name} ({selectedZone.spots.length} จุด)
                  </span>
                  <span className="text-xs font-semibold text-emerald-700">
                    ตรวจแล้ว {checkedSpots.length}/{selectedZone.spots.length}
                  </span>
                </div>
                <ul className="space-y-1.5">
                  {selectedZone.spots.map((spot, index) => {
                    const done = checkedSpots.includes(index);
                    return (
                      <li key={spot}>
                        <button
                          type="button"
                          onClick={() => toggleSpot(index)}
                          aria-pressed={done}
                          className={`flex w-full items-start gap-2 rounded-lg border px-3 py-2 text-left transition ${
                            done
                              ? "border-emerald-400 bg-white text-emerald-800"
                              : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300"
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                              done
                                ? "bg-emerald-500 text-white"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {done ? "✓" : index + 1}
                          </span>
                          <span className={done ? "line-through decoration-emerald-300" : ""}>
                            {spot}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-2 text-xs text-slate-500">
                  ติ๊กเมื่อเดินตรวจแต่ละจุดแล้ว (ใช้ช่วยจำ ไม่บังคับ)
                </p>
                {selectedZone.toilet && (
                  <p className="mt-1 text-xs text-slate-500">
                    ห้องน้ำใกล้เคียง (ไม่ให้คะแนน): {selectedZone.toilet}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <StepHeader step={2} title="เช็กชื่อและให้คะแนน" hint="ทุกคนถูกติ๊กว่ามาไว้แล้ว แตะชื่อคนที่ไม่มา" />
        <AttendanceCheck zoneId={formData.zoneId} onChange={setAttendance} />

        <div>
          <p className="mb-2 text-sm font-bold text-emerald-900">เกณฑ์การให้คะแนน</p>
          <div className="grid grid-cols-2 gap-2 sm:gap-3">
            {RUBRIC.map((r) => (
              <div
                key={r.score}
                onClick={() => setFormData({ ...formData, score: r.score })}
                className={`flex cursor-pointer flex-col items-start gap-1.5 rounded-2xl border-2 p-2.5 text-sm transition-all min-[420px]:flex-row ${r.color} ${
                  formData.score === r.score
                    ? "ring-2 ring-offset-1 ring-emerald-500 shadow-[0_4px_0_rgba(15,23,42,0.12)]"
                    : "border-transparent opacity-80 hover:opacity-100"
                }`}
              >
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-[0_2px_0_rgba(0,0,0,0.15)] ${["bg-red-500", "bg-amber-500", "bg-blue-500", "bg-emerald-500"][Number(r.score)]}`}>
                  {Number(r.score) === 3 ? <Trophy className="h-5 w-5" /> : Number(r.score) === 2 ? <StarIcon className="h-5 w-5" /> : Number(r.score) === 1 ? <AlertTriangle className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between items-center font-bold">
                    <span>
                      {r.score} คะแนน - {r.label}
                    </span>
                    {formData.score === r.score && (
                      <CheckCircle className="w-5 h-5" />
                    )}
                  </div>
                  <p className="text-xs mt-1 opacity-80">{r.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-3">
            <StepHeader step={3} title="แนบหลักฐานและส่งข้อมูล" hint="ถ่ายรูปประกอบ 3 รูป และเขียนหมายเหตุ (ถ้ามี)" />
          </div>
          <div className="grid grid-cols-3 gap-3 mb-3">
            {images.map((src, idx) => (
              <div
                key={idx}
                className="relative aspect-square rounded-lg border bg-slate-100 overflow-hidden group"
              >
                <img
                  src={src}
                  alt="Evidence"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => removeImage(idx)}
                  className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-1 opacity-80"
                >
                  <XCircle className="w-4 h-4" />
                </button>
              </div>
            ))}
            {[...Array(3 - images.length)].map((_, idx) => (
              <div
                key={`empty-${idx}`}
                className="aspect-square rounded-2xl border-2 border-dashed border-emerald-200 flex flex-col items-center justify-center text-emerald-400 bg-emerald-50/50"
              >
                <Camera className="w-8 h-8 mb-1 opacity-50" />
                <span className="text-xs">
                  รูปที่ {images.length + idx + 1}
                </span>
              </div>
            ))}
          </div>
          {images.length < 3 && (
            <label className="block w-full text-center p-3 bg-emerald-50 border border-emerald-200 rounded-2xl cursor-pointer hover:bg-emerald-100">
              <span className="font-medium text-emerald-700">
                คลิกเพื่อเลือกรูปภาพ / ถ่ายรูป
              </span>
              <input
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={handleImageUpload}
                disabled={images.length >= 3 || isSubmitting}
              />
            </label>
          )}
        </div>

        <div>
          <label className="block text-sm font-semibold mb-2">
            หมายเหตุ / ปัญหาที่พบ (ถ้ามี)
          </label>
          <textarea
            className="w-full p-3 border rounded-lg outline-none"
            rows={2}
            placeholder="เช่น อุปกรณ์ชำรุด..."
            value={formData.notes}
            onChange={(e) =>
              setFormData({ ...formData, notes: e.target.value })
            }
          ></textarea>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-lg font-bold py-4 rounded-2xl flex items-center justify-center gap-2"
        >
          {isSubmitting ? "กำลังดำเนินการ..." : "บันทึกและส่งข้อมูล"}
        </button>
      </form>
    </div>
  );
}

function InspectionCalendar({
  inspections,
}: {
  inspections: InspectionRecord[];
}) {
  const holidayKeys = useHolidays46();
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const toDateKey = (date: Date): string => {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  const todayKey = toDateKey(now);
  const [viewMonth, setViewMonth] = useState(
    new Date(now.getFullYear(), now.getMonth(), 1)
  );
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [dateSheetOpen, setDateSheetOpen] = useState(false);

  const recordsByDate = inspections.reduce<Record<string, InspectionRecord[]>>(
    (acc, item) => {
      const key = formatDateKey(item.date);
      if (!acc[key]) acc[key] = [];
      acc[key].push(item);
      return acc;
    },
    {}
  );

  const getDayInfo = (date: Date): CalendarDayInfo => {
    const key = toDateKey(date);
    const dayOfWeek = date.getDay();
    const isWeekend =
      dayOfWeek === 0 || dayOfWeek === 6 || holidayKeys.has(key);
    const isFuture = date > now;
    const records = recordsByDate[key] || [];
    const checkedZoneIds = new Set(
      records
        .map((item) => Number(item.zoneId))
        .filter((zoneId) => ZONES.some((zone) => zone.id === zoneId))
    );
    const checkedCount = checkedZoneIds.size;

    let status: CalendarStatus = "missing";
    if (isWeekend) status = "weekend";
    else if (isFuture) status = "future";
    else if (checkedCount >= ZONES.length) status = "complete";
    else if (checkedCount > 0) status = "partial";

    return {
      key,
      records,
      checkedCount,
      isWeekend,
      isFuture,
      status,
    };
  };

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leadingEmptyDays = new Date(year, month, 1).getDay();
  const calendarCells = [
    ...Array.from({ length: leadingEmptyDays }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  while (calendarCells.length % 7 !== 0) calendarCells.push(null);

  const monthSummary = Array.from({ length: daysInMonth }, (_, index) => {
    const date = new Date(year, month, index + 1);
    return getDayInfo(date);
  }).reduce(
    (summary, day) => {
      if (day.isWeekend || day.isFuture) return summary;
      summary.scheduled += 1;
      summary.checkedZones += day.checkedCount;
      if (day.status === "complete") summary.complete += 1;
      if (day.status === "partial") summary.partial += 1;
      if (day.status === "missing") summary.missing += 1;
      return summary;
    },
    { scheduled: 0, complete: 0, partial: 0, missing: 0, checkedZones: 0 }
  );

  const coveragePercent = monthSummary.scheduled
    ? Math.round(
        (monthSummary.checkedZones /
          (monthSummary.scheduled * ZONES.length)) *
          100
      )
    : 0;

  const selectedDateObject = new Date(`${selectedDate}T00:00:00`);
  const selectedInfo = getDayInfo(selectedDateObject);
  const selectedDateLabel = new Intl.DateTimeFormat("th-TH", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(selectedDateObject);
  const monthLabel = new Intl.DateTimeFormat("th-TH", {
    month: "long",
    year: "numeric",
  }).format(viewMonth);

  const changeMonth = (offset: number) => {
    setViewMonth(new Date(year, month + offset, 1));
  };

  const goToCurrentMonth = () => {
    setViewMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDate(todayKey);
  };

  const statusStyles: Record<
    CalendarStatus,
    { cell: string; badge: string; label: string }
  > = {
    complete: {
      cell: "bg-emerald-50 border-emerald-300 hover:bg-emerald-100",
      badge: "bg-emerald-600 text-white",
      label: `ครบ ${ZONES.length}/${ZONES.length}`,
    },
    partial: {
      cell: "bg-amber-50 border-amber-300 hover:bg-amber-100",
      badge: "bg-amber-500 text-white",
      label: `${selectedInfo.checkedCount}/${ZONES.length} เขต`,
    },
    missing: {
      cell: "bg-red-50 border-red-200 hover:bg-red-100",
      badge: "bg-red-500 text-white",
      label: "ยังไม่ตรวจ",
    },
    future: {
      cell: "bg-white border-slate-200 hover:bg-slate-50",
      badge: "bg-slate-100 text-slate-500",
      label: "รอตรวจ",
    },
    weekend: {
      cell: "bg-slate-100 border-slate-200 text-slate-400",
      badge: "bg-slate-200 text-slate-500",
      label: "วันหยุด",
    },
  };

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600 via-emerald-600 to-teal-700 text-white shadow-lg">
        <div className="p-4 md:p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center">
                <CalendarDays className="w-5 h-5" />
              </div>
              <h2 className="text-lg md:text-2xl font-bold">ปฏิทินการตรวจเวร</h2>
            </div>
            <div className="hidden sm:block rounded-full bg-white/15 border border-white/20 px-4 py-1.5 text-sm font-bold">
              จันทร์–ศุกร์
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 mt-3 md:mt-4 text-center">
            <div className="rounded-xl bg-white/12 border border-white/15 py-2">
              <p className="text-lg md:text-2xl font-bold leading-tight">{monthSummary.complete}</p>
              <p className="text-[11px] md:text-xs text-emerald-100">ครบ</p>
            </div>
            <div className="rounded-xl bg-white/12 border border-white/15 py-2">
              <p className="text-lg md:text-2xl font-bold leading-tight">{monthSummary.partial}</p>
              <p className="text-[11px] md:text-xs text-emerald-100">บางส่วน</p>
            </div>
            <div className="rounded-xl bg-white/12 border border-white/15 py-2">
              <p className="text-lg md:text-2xl font-bold leading-tight">{monthSummary.missing}</p>
              <p className="text-[11px] md:text-xs text-emerald-100">ไม่ได้ตรวจ</p>
            </div>
            <div className="rounded-xl bg-white text-emerald-700 py-2 shadow-sm">
              <p className="text-lg md:text-2xl font-bold leading-tight">{coveragePercent}%</p>
              <p className="text-[11px] md:text-xs text-emerald-600">ครอบคลุม</p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)] gap-5 items-start">
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 md:p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => changeMonth(-1)}
                className="w-10 h-10 rounded-xl border border-slate-200 hover:bg-slate-100 font-bold text-lg"
                aria-label="เดือนก่อนหน้า"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => changeMonth(1)}
                className="w-10 h-10 rounded-xl border border-slate-200 hover:bg-slate-100 font-bold text-lg"
                aria-label="เดือนถัดไป"
              >
                ›
              </button>
              <h3 className="font-bold text-lg md:text-xl ml-1 capitalize">
                {monthLabel}
              </h3>
            </div>
            <button
              type="button"
              onClick={goToCurrentMonth}
              className="px-4 py-2 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-sm font-bold border border-emerald-200"
            >
              เดือนปัจจุบัน
            </button>
          </div>

          <div className="p-2 sm:p-4">
            <div className="grid grid-cols-7 mb-2">
              {["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."].map(
                (day, index) => (
                  <div
                    key={day}
                    className={`py-2 text-center text-xs sm:text-sm font-bold ${
                      index === 0 || index === 6
                        ? "text-rose-400"
                        : "text-slate-500"
                    }`}
                  >
                    {day}
                  </div>
                )
              )}
            </div>

            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {calendarCells.map((day, index) => {
                if (!day)
                  return (
                    <div
                      key={`empty-${index}`}
                      className="min-h-[52px] sm:min-h-[104px]"
                    />
                  );

                const date = new Date(year, month, day);
                const info = getDayInfo(date);
                const style = statusStyles[info.status];
                const isToday = info.key === todayKey;
                const isSelected = info.key === selectedDate;
                const cellLabel =
                  info.status === "complete"
                    ? `ครบ ${ZONES.length}/${ZONES.length}`
                    : info.status === "partial"
                    ? `${info.checkedCount}/${ZONES.length} เขต`
                    : style.label;

                return (
                  <button
                    type="button"
                    key={info.key}
                    onClick={() => {
                      setSelectedDate(info.key);
                      setDateSheetOpen(true);
                    }}
                    className={`relative min-h-[52px] sm:min-h-[104px] rounded-xl border p-1 sm:p-2 text-left transition-all ${
                      style.cell
                    } ${
                      isSelected
                        ? "ring-2 ring-emerald-600 ring-offset-1 shadow-md"
                        : ""
                    }`}
                  >
                    <div className="flex items-start justify-center sm:justify-between gap-1">
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold ${
                          isToday
                            ? "bg-emerald-700 text-white"
                            : "text-slate-700"
                        }`}
                      >
                        {day}
                      </span>
                      {info.status === "complete" && (
                        <CheckCircle className="hidden sm:block w-4 h-4 text-emerald-600" />
                      )}
                    </div>
                    <span
                      className={`absolute left-1/2 -translate-x-1/2 bottom-1.5 h-1.5 w-1.5 rounded-full sm:hidden ${style.badge}`}
                    />
                    <span
                      className={`hidden sm:block absolute left-1.5 right-1.5 bottom-1.5 rounded-md px-1 py-1 text-[11px] text-center font-bold truncate ${style.badge}`}
                    >
                      {cellLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-nowrap items-center justify-between sm:justify-start sm:gap-x-4 whitespace-nowrap mt-3 pt-3 border-t text-[10px] min-[360px]:text-[11px] sm:text-xs text-slate-600">
              <span className="flex items-center gap-1 sm:gap-1.5">
                <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-emerald-500" /> ตรวจครบ
              </span>
              <span className="flex items-center gap-1 sm:gap-1.5">
                <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-amber-400" /> ตรวจบางส่วน
              </span>
              <span className="flex items-center gap-1 sm:gap-1.5">
                <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-red-400" /> ยังไม่ได้ตรวจ
              </span>
              <span className="flex items-center gap-1 sm:gap-1.5">
                <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-slate-300" /> วันหยุด/อนาคต
              </span>
            </div>
          </div>
        </section>

        {dateSheetOpen && (
          <div
            className="fixed inset-0 z-[75] bg-slate-900/50 xl:hidden"
            onClick={() => setDateSheetOpen(false)}
            role="presentation"
          />
        )}
        <aside
          className={`bg-white overflow-hidden xl:rounded-2xl xl:border xl:border-slate-200 xl:shadow-sm xl:sticky xl:top-24 xl:block ${
            dateSheetOpen
              ? "fixed inset-x-0 bottom-0 z-[80] max-h-[75vh] overflow-y-auto rounded-t-3xl shadow-2xl xl:static xl:max-h-none xl:z-auto xl:overflow-hidden"
              : "hidden"
          }`}
        >
          <div className="p-5 border-b border-slate-200 relative">
            <button
              type="button"
              aria-label="ปิด"
              onClick={() => setDateSheetOpen(false)}
              className="xl:hidden absolute right-3 top-3 rounded-full bg-slate-100 p-2 text-slate-500"
            >
              ✕
            </button>
            <p className="text-xs font-bold text-emerald-600 mb-1">
              รายละเอียดประจำวันที่เลือก
            </p>
            <h3 className="text-lg font-bold text-slate-800">
              {selectedDateLabel}
            </h3>
            <div className="flex flex-wrap gap-2 mt-3">
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  statusStyles[selectedInfo.status].badge
                }`}
              >
                {selectedInfo.isWeekend
                  ? "ไม่มีการตรวจในวันหยุด"
                  : selectedInfo.isFuture
                  ? "ยังไม่ถึงวันตรวจ"
                  : selectedInfo.status === "complete"
                  ? "ตรวจครบทุกเขต"
                  : selectedInfo.status === "partial"
                  ? `ตรวจแล้ว ${selectedInfo.checkedCount}/${ZONES.length} เขต`
                  : "ยังไม่มีการตรวจ"}
              </span>
            </div>
          </div>

          {selectedInfo.isWeekend ? (
            <div className="p-8 text-center text-slate-500">
              <img src="/cleaning-system/img/empty-weekend.webp" alt="" aria-hidden="true" width={200} height={200} className="w-36 h-36 mx-auto mb-2 object-contain rounded-2xl" />
              <p className="font-bold">วันเสาร์–อาทิตย์เป็นวันหยุด</p>
            </div>
          ) : selectedInfo.isFuture ? (
            <div className="p-8 text-center text-slate-500">
              <img src="/cleaning-system/img/empty-future.webp" alt="" aria-hidden="true" width={200} height={200} className="w-36 h-36 mx-auto mb-2 object-contain rounded-2xl" />
              <p className="font-bold">ยังไม่ถึงกำหนดตรวจ</p>
            </div>
          ) : (
            <div className="p-4 max-h-[540px] overflow-y-auto">
              <div className="space-y-2">
                {ZONES.map((zone) => {
                  const record = selectedInfo.records.find(
                    (item) => Number(item.zoneId) === zone.id
                  );
                  const recordStatus = record
                    ? record.status === "approved"
                      ? {
                          label: "อนุมัติแล้ว",
                          className: "bg-emerald-100 text-emerald-700",
                        }
                      : record.status === "rejected"
                      ? {
                          label: "ส่งกลับแก้ไข",
                          className: "bg-red-100 text-red-700",
                        }
                      : {
                          label: "รออนุมัติ",
                          className: "bg-amber-100 text-amber-700",
                        }
                    : null;

                  return (
                    <div
                      key={zone.id}
                      className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                        record
                          ? "border-emerald-200 bg-emerald-50/60"
                          : "border-red-100 bg-red-50/60"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                            record
                              ? "bg-emerald-600 text-white"
                              : "bg-white text-red-400 border border-red-200"
                          }`}
                        >
                          {record ? (
                            <CheckCircle className="w-5 h-5" />
                          ) : (
                            <AlertCircle className="w-5 h-5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-slate-800">
                            {zone.name} · {zone.class}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {record
                              ? `บันทึกแล้ว · ${record.score}/3 คะแนน`
                              : "ยังไม่มีข้อมูลการตรวจ"}
                          </p>
                        </div>
                      </div>
                      {recordStatus && (
                        <span
                          className={`rounded-full px-2 py-1 text-[10px] font-bold whitespace-nowrap ${recordStatus.className}`}
                        >
                          {recordStatus.label}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function TeacherApproval({
  inspections,
  updateStatus,
  updateInspection,
  deleteInspection,
  userRole,
}: TeacherApprovalProps) {
  const pending = inspections.filter((i) => i.status === "pending");
  const history = inspections
    .filter((i) => i.status !== "pending")
    .slice(0, 15);

  const [editingItem, setEditingItem] = useState<InspectionRecord | null>(null);
  const [processingId, setProcessingId] = useState<
    InspectionRecord["id"] | null
  >(null);

  const handleStatusClick = async (
    id: InspectionRecord["id"],
    status: InspectionStatus
  ) => {
    setProcessingId(id);
    try {
      await updateStatus(id, status);
    } finally {
      setProcessingId(null);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingItem) return;
    setProcessingId(editingItem.id);
    try {
      const success = await updateInspection(editingItem);
      if (success) setEditingItem(null);
    } finally {
      setProcessingId(null);
    }
  };

  const handleEditDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!editingItem) return;
    const selectedDateStr = e.target.value;
    const day = getLocalWeekday(selectedDateStr);
    if (day === 0 || day === 6) {
      alert("⚠️ กรุณาเลือกเฉพาะ 'วันจันทร์ - วันศุกร์' เท่านั้นครับ");
      return;
    }
    setEditingItem({ ...editingItem, date: selectedDateStr });
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
        <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
          <Clock className="text-yellow-500" /> รอการตรวจสอบยืนยัน (
          {pending.length})
        </h2>

        {pending.length === 0 ? (
          <div className="text-center py-8 text-slate-400 bg-slate-50 rounded-lg">
            <img
              src={`/cleaning-system/img/empty-approvals.webp`}
              alt=""
              aria-hidden="true"
              width={240}
              height={240}
              className="w-32 h-32 sm:w-40 sm:h-40 mx-auto mb-2 object-contain rounded-2xl"
            />
            <p>ไม่มีรายการที่รอการอนุมัติ</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pending.map((item) => {
              const zone = ZONES.find((z) => z.id === Number(item.zoneId)) || {
                name: "เขตไม่ระบุ",
                class: "",
              };
              const isItemProcessing = processingId === item.id;

              return (
                <div
                  key={item.id}
                  className={`border border-yellow-200 bg-yellow-50/30 rounded-xl p-4 flex flex-col ${
                    isItemProcessing ? "opacity-50" : ""
                  }`}
                >
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h3 className="font-bold text-lg text-slate-800">
                        {zone.name} ({zone.class})
                      </h3>
                      <p className="text-sm text-slate-500">
                        วันที่: {formatThaiDateShort(item.date)}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <span className="bg-yellow-100 text-yellow-800 text-xs font-bold px-3 py-1 rounded-full border border-yellow-300">
                        รอตรวจสอบ
                      </span>
                      {userRole === "admin" && (
                        <button
                          onClick={() => setEditingItem(item)}
                          disabled={isItemProcessing}
                          className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 bg-white border border-blue-200 px-2 py-1 rounded-md shadow-sm"
                        >
                          <Edit className="w-3 h-3" /> แก้ไข
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mb-3">
                    <span className="font-semibold">คะแนนที่สภาประเมิน: </span>
                    <span className="text-lg font-bold text-emerald-600">
                      {item.score}
                    </span>{" "}
                    / 3
                  </div>

                  {item.notes && (
                    <div className="bg-white p-2 rounded border text-sm mb-3 text-slate-600">
                      <span className="font-semibold text-slate-700">
                        หมายเหตุ:
                      </span>{" "}
                      {item.notes}
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2 mb-4">
                    {item.images &&
                      item.images.map((img, idx) => (
                        <img
                          key={idx}
                          src={img}
                          alt="Evidence"
                          className="aspect-square object-cover rounded border"
                          onError={(e) => {
                            e.currentTarget.src =
                              MISSING_IMAGE_PLACEHOLDER;
                          }}
                        />
                      ))}
                  </div>

                  {userRole === "admin" ? (
                    <div className="flex gap-2 mt-auto">
                      <button
                        onClick={() => handleStatusClick(item.id, "approved")}
                        disabled={isItemProcessing}
                        className="flex-1 bg-emerald-500 hover:bg-emerald-600 text-white py-2 rounded-lg font-medium flex items-center justify-center gap-2 shadow-sm"
                      >
                        <CheckCircle className="w-4 h-4" /> อนุมัติ
                      </button>
                      <button
                        onClick={() => handleStatusClick(item.id, "rejected")}
                        disabled={isItemProcessing}
                        className="flex-1 bg-red-50 hover:bg-red-100 text-red-600 py-2 rounded-lg font-medium flex items-center justify-center gap-2 border border-red-200"
                      >
                        <XCircle className="w-4 h-4" /> ปฏิเสธ
                      </button>
                      <button
                        onClick={() => deleteInspection(item.id)}
                        disabled={isItemProcessing}
                        className="bg-red-100 hover:bg-red-200 text-red-600 p-2 rounded-lg transition-colors"
                        title="ลบรายการถาวร"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    </div>
                  ) : (
                    <div className="mt-auto text-sm text-slate-500 text-center bg-white/50 py-2 rounded-lg border border-slate-200 font-medium">
                      ⏳ รอครูผู้ดูแลตรวจสอบ
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-white rounded-3xl border border-emerald-100 p-4 sm:p-6">
        <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
          <CheckCircle className="w-5 h-5 text-emerald-500" />{" "}
          ประวัติการตรวจสอบล่าสุด
        </h2>
        <div className="space-y-1.5">
          {history.length === 0 ? (
            <div className="text-center py-2">
              <img src="/cleaning-system/img/empty-history.webp" alt="" aria-hidden="true" width={200} height={200} className="w-28 h-28 mx-auto mb-1 object-contain rounded-2xl" />
              <p className="text-sm text-slate-400">ยังไม่มีประวัติ</p>
            </div>
          ) : (
            history.map((item) => (
              <div
                key={item.id}
                className="flex justify-between items-center gap-2 px-2.5 py-1.5 bg-emerald-50/40 hover:bg-emerald-50 transition-colors rounded-xl text-sm"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="w-12 shrink-0 font-bold text-slate-800 whitespace-nowrap">
                    {ZONES.find((z) => z.id === Number(item.zoneId))?.name}
                  </span>
                  <span className="truncate text-xs text-slate-600">
                    <span className="sm:hidden">
                      {new Date(formatDateKey(item.date) + "T12:00:00").toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" })}
                    </span>
                    <span className="hidden sm:inline">{formatThaiDateShort(item.date)}</span>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-700 mr-1 whitespace-nowrap">
                    {item.score}/3
                  </span>
                  {item.status === "approved" ? (
                    <span className="text-white bg-emerald-500 px-2 py-1 rounded-full text-xs font-bold w-14 text-center shadow-[0_2px_0_#047857]">
                      อนุมัติ
                    </span>
                  ) : (
                    <span className="text-white bg-red-500 px-2 py-1 rounded-full text-xs font-bold w-14 text-center shadow-[0_2px_0_#b91c1c]">
                      ปฏิเสธ
                    </span>
                  )}
                  {userRole === "admin" && (
                    <>
                      <button
                        onClick={() => setEditingItem(item)}
                        className="p-1.5 bg-white rounded-md text-slate-500 hover:text-blue-600 border border-slate-200"
                        title="แก้ไขข้อมูล"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => deleteInspection(item.id)}
                        className="p-1.5 bg-white rounded-md text-red-500 hover:text-red-700 hover:bg-red-50 border border-slate-200"
                        title="ลบข้อมูล"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {editingItem && (
        <div className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl p-6 max-w-md w-full">
            <div className="flex justify-between items-center mb-4 border-b pb-3">
              <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <Edit className="w-5 h-5 text-blue-600" /> แก้ไขข้อมูลการตรวจเวร
              </h3>
              <button
                onClick={() => setEditingItem(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <XCircle className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="bg-slate-50 p-3 rounded-lg text-sm border border-slate-200">
                <p className="mb-2">
                  <span className="font-bold text-slate-700">เขตพื้นที่:</span>{" "}
                  {ZONES.find((z) => z.id === Number(editingItem.zoneId))?.name}
                </p>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    วันที่ตรวจ{" "}
                    <span className="text-red-500 font-normal">
                      (อนุญาตเฉพาะจันทร์-ศุกร์)
                    </span>
                  </label>
                  <input
                    type="date"
                    value={formatDateKey(editingItem.date)}
                    onChange={handleEditDateChange}
                    className="w-full p-2 border border-slate-300 rounded-lg bg-white outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">
                  สถานะ
                </label>
                <select
                  value={editingItem.status}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      status: e.target.value as InspectionStatus,
                    })
                  }
                  className="w-full p-2.5 border rounded-lg bg-white outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="pending">รอตรวจสอบ</option>
                  <option value="approved">อนุมัติแล้ว (นำไปคำนวณ)</option>
                  <option value="rejected">ไม่อนุมัติ (ไม่นำไปคำนวณ)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">
                  คะแนน (0-3)
                </label>
                <select
                  value={editingItem.score ?? ""}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      score: parseInt(e.target.value),
                    })
                  }
                  className="w-full p-2.5 border rounded-lg bg-white outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {RUBRIC.map((r) => (
                    <option key={r.score} value={r.score}>
                      {r.score} คะแนน - {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">
                  หมายเหตุ
                </label>
                <textarea
                  value={editingItem.notes}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, notes: e.target.value })
                  }
                  className="w-full p-2.5 border rounded-lg bg-white outline-none focus:ring-2 focus:ring-blue-500"
                  rows={2}
                ></textarea>
              </div>
              <div className="flex gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="flex-1 px-4 py-3 bg-slate-100 text-slate-700 rounded-xl font-bold hover:bg-slate-200 transition-colors"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-colors"
                >
                  บันทึกการแก้ไข
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function ReportView({
  inspections,
  schoolLogo,
  setSchoolLogo,
  updateInspection,
  createInspection,
}: ReportViewProps) {
  const normalizeToMonday = (dateValue: string | Date): string => {
    const date = parseLocalDate(dateValue);
    if (isNaN(date.getTime())) return formatDateKey(new Date());
    date.setHours(12, 0, 0, 0);
    const day = date.getDay();
    date.setDate(date.getDate() - (day === 0 ? 6 : day - 1));
    return formatDateKey(date);
  };

  const inferredSemesterStart = (() => {
    const dates = inspections
      .map((item) => parseLocalDate(item.date))
      .filter((date) => !isNaN(date.getTime()))
      .sort((a, b) => a.getTime() - b.getTime());
    return normalizeToMonday(dates[0] || new Date());
  })();

  const [selectedReportWeek, setSelectedReportWeek] = useState(1);
  const [isPrinting, setIsPrinting] = useState(false);
  const [exporting, setExporting] = useState("");
  const [exportMenu, setExportMenu] = useState<"" | "word" | "pdf">("");
  const [pdfError, setPdfError] = useState("");
  const [exportNotice, setExportNotice] = useState("");
  const [savingCell, setSavingCell] = useState("");
  const [savedCell, setSavedCell] = useState("");
  const [reportMode, setReportMode] = useState("weekly");
  const paperWrapRef = useRef<HTMLDivElement | null>(null);
  const [paperZoom, setPaperZoom] = useState(1);
  const paperInnerRef = useRef<HTMLDivElement | null>(null);
  const [paperH, setPaperH] = useState(0);
  useEffect(() => {
    const el = paperInnerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setPaperH(el.offsetHeight));
    ro.observe(el);
    setPaperH(el.offsetHeight);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const el = paperWrapRef.current;
    if (!el) return;
    const update = () => {
      const style = window.getComputedStyle(el);
      const pad = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const avail = el.clientWidth - pad - 2;
      setPaperZoom(Math.max(0.3, Math.min(1, avail / 794)));
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleReportLogoUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      setSchoolLogo(await prepareSchoolLogo(file));
    } catch (error) {
      alert(
        error instanceof Error ? error.message : "เพิ่มตราโรงเรียนไม่สำเร็จ"
      );
    }
  };

  const [settings, setSettings] = useState<ReportSettings>(() => {
    const defaults: ReportSettings = {
      president: "",
      teacher: "",
      director: "",
      headStudentAffairs: "",
      term: "1",
      year: String(getThaiAcademicYear(new Date())),
      semesterStart: inferredSemesterStart,
    };
    const saved = localStorage.getItem("cleaning_report_settings");
    if (!saved) return defaults;

    try {
      const parsed = JSON.parse(saved) as unknown;
      if (!parsed || typeof parsed !== "object") return defaults;
      const record = parsed as Record<string, unknown>;
      const hasSemesterStart =
        typeof record.semesterStart === "string" &&
        record.semesterStart.trim().length > 0;
      const semesterStart = hasSemesterStart
        ? normalizeToMonday(record.semesterStart as string)
        : inferredSemesterStart;
      let inferredTerm = "1";
      let inferredYear = defaults.year;
      if (!hasSemesterStart) {
        const inferredDate = new Date(`${inferredSemesterStart}T12:00:00`);
        inferredTerm =
          inferredDate.getMonth() >= 4 && inferredDate.getMonth() <= 9
            ? "1"
            : "2";
        inferredYear = String(getThaiAcademicYear(inferredDate));
      }
      const teacher =
        typeof record.teacher === "string" ? record.teacher : "";
      return {
        president:
          typeof record.president === "string" ? record.president : "",
        teacher,
        director:
          typeof record.director === "string" ? record.director : "",
        headStudentAffairs:
          typeof record.headStudentAffairs === "string"
            ? record.headStudentAffairs
            : teacher,
        term:
          record.term === "1" || record.term === "2"
            ? record.term
            : inferredTerm,
        year:
          typeof record.year === "string" && record.year.trim()
            ? record.year
            : inferredYear,
        semesterStart,
      };
    } catch {
      return defaults;
    }
  });

  useEffect(() => {
    localStorage.setItem("cleaning_report_settings", JSON.stringify(settings));
  }, [settings]);

  // ---- ซิงก์ตั้งค่ารายงาน + ตราโรงเรียนกับระบบกลาง ----
  const CONFIG_TS_KEY = "cleaning_report_config_ts";
  const [syncState, setSyncState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const configReady = useRef(false);
  const lastSyncedSig = useRef("");
  const latestConfig = useRef({ settings, logo: schoolLogo });
  latestConfig.current = { settings, logo: schoolLogo };
  const readLocalTs = () => Number(localStorage.getItem(CONFIG_TS_KEY)) || 0;

  const pushConfig = async (ts: number) => {
    setSyncState("saving");
    try {
      await saveReportConfig({
        settings: latestConfig.current.settings as unknown as Record<string, string>,
        logo: latestConfig.current.logo,
        updatedAt: ts,
      });
      setSyncState("saved");
    } catch {
      setSyncState("error");
    }
  };

  const pullConfig = async () => {
    try {
      const remote = await fetchReportConfig();
      const localTs = readLocalTs();
      if (remote && remote.updatedAt > localTs) {
        const r = remote.settings;
        const current = latestConfig.current.settings;
        const merged: ReportSettings = {
          ...current,
          president: typeof r.president === "string" ? r.president : current.president,
          teacher: typeof r.teacher === "string" ? r.teacher : current.teacher,
          director: typeof r.director === "string" ? r.director : current.director,
          headStudentAffairs:
            typeof r.headStudentAffairs === "string" ? r.headStudentAffairs : current.headStudentAffairs,
          term: r.term === "1" || r.term === "2" ? r.term : current.term,
          year: typeof r.year === "string" && r.year.trim() ? r.year : current.year,
          semesterStart:
            typeof r.semesterStart === "string" && r.semesterStart.trim()
              ? normalizeToMonday(r.semesterStart)
              : current.semesterStart,
        };
        lastSyncedSig.current = JSON.stringify([merged, remote.logo]);
        setSettings(merged);
        setSchoolLogo(remote.logo);
        localStorage.setItem(CONFIG_TS_KEY, String(remote.updatedAt));
        setSyncState("saved");
      } else if (!remote || remote.updatedAt < localTs) {
        const cur = latestConfig.current;
        const hasData =
          cur.logo ||
          cur.settings.president ||
          cur.settings.teacher ||
          cur.settings.director;
        if (hasData) {
          const ts = localTs || Date.now();
          localStorage.setItem(CONFIG_TS_KEY, String(ts));
          lastSyncedSig.current = JSON.stringify([cur.settings, cur.logo]);
          await pushConfig(ts);
        }
      } else {
        lastSyncedSig.current = JSON.stringify([
          latestConfig.current.settings,
          latestConfig.current.logo,
        ]);
        setSyncState("saved");
      }
    } catch {
      setSyncState("error");
    } finally {
      configReady.current = true;
    }
  };

  useEffect(() => {
    void pullConfig();
    const onVisible = () => {
      if (document.visibilityState === "visible") void pullConfig();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!configReady.current) return;
    const sig = JSON.stringify([settings, schoolLogo]);
    if (sig === lastSyncedSig.current) return;
    lastSyncedSig.current = sig;
    const ts = Date.now();
    localStorage.setItem(CONFIG_TS_KEY, String(ts));
    const timer = window.setTimeout(() => void pushConfig(ts), 1200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, schoolLogo]);

  // ---- เลือกปีการศึกษา: มีเฉพาะปีที่มีข้อมูลจริง + ปีที่กด "เพิ่มปี" เอง ----
  const EXTRA_YEARS_KEY = "cleaning_extra_academic_years";
  const [extraYears, setExtraYears] = useState<number[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(EXTRA_YEARS_KEY) || "[]") as unknown;
      return Array.isArray(parsed)
        ? parsed.map(Number).filter((n) => Number.isInteger(n) && n > 2500 && n < 2700)
        : [];
    } catch {
      return [];
    }
  });
  const academicYearOptions = (() => {
    const years = new Set<number>(extraYears);
    for (const item of inspections) {
      const d = parseLocalDate(item.date);
      if (!Number.isNaN(d.getTime())) years.add(getThaiAcademicYear(d));
    }
    const selected = Number(settings.year);
    if (Number.isInteger(selected) && selected > 2500) years.add(selected);
    if (years.size === 0) years.add(getThaiAcademicYear(new Date()));
    return Array.from(years).sort((a, b) => a - b);
  })();
  const addNextAcademicYear = () => {
    const next = Math.max(...academicYearOptions) + 1;
    const updated = Array.from(new Set([...extraYears, next]));
    setExtraYears(updated);
    try {
      localStorage.setItem(EXTRA_YEARS_KEY, JSON.stringify(updated));
    } catch {
      /* ignore */
    }
    setSettings((current) => ({ ...current, year: String(next) }));
  };

  const approvedData = inspections.filter((i) => i.status === "approved");
  const WEEKS =Array.from({ length: 21 }, (_, i) => i + 1);

  const getWeekNumFromDate = (dateStr: string | Date): number => {
    if (!dateStr || !settings.semesterStart) return 0;
    return getAcademicWeekNumber(dateStr, settings.semesterStart);
  };

  const getWeekDatesForWeek = (weekNo: number): string[] => {
    const baseMonday = new Date(`${settings.semesterStart}T12:00:00`);
    baseMonday.setHours(12, 0, 0, 0);

    baseMonday.setDate(baseMonday.getDate() + (weekNo - 1) * 7);

    const days: string[] = [];
    for (let i = 0; i < 5; i++) {
      const d = new Date(baseMonday);
      d.setDate(baseMonday.getDate() + i);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      days.push(`${yyyy}-${mm}-${dd}`);
    }
    return days;
  };

  const currentAcademicWeek = getWeekNumFromDate(new Date());

  // ---- แยกภาคเรียน 1 / 2 อัตโนมัติ: สัปดาห์แรก = สัปดาห์แรกที่มีการตรวจของภาคเรียนนั้น ----
  const termStartFromData = (() => {
    const ce = Number(settings.year) - 543;
    const from = settings.term === "1" ? `${ce}-05-01` : `${ce}-10-19`;
    const to = settings.term === "1" ? `${ce}-10-18` : `${ce + 1}-04-30`;
    const keys = inspections
      .map((item) => formatDateKey(item.date))
      .filter((key) => key >= from && key <= to)
      .sort();
    return normalizeToMonday(keys[0] || from);
  })();

  useEffect(() => {
    if (Number.isFinite(Number(settings.year)) && termStartFromData !== settings.semesterStart) {
      setSettings((current) => ({ ...current, semesterStart: termStartFromData }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [termStartFromData]);

  // แสดงเฉพาะสัปดาห์ที่มีการตรวจ (ข้ามสัปดาห์ที่เว้น)
  const availableWeeks = (() => {
    const ce = Number(settings.year) - 543;
    const termTo = settings.term === "1" ? `${ce}-10-18` : `${ce + 1}-04-30`;
    const keys = new Set(
      inspections.map((item) => formatDateKey(item.date)).filter((key) => key <= termTo)
    );
    const weeks = WEEKS.filter((week) =>
      getWeekDatesForWeek(week).some((day) => keys.has(day))
    );
    return weeks.length > 0 ? weeks : [1];
  })();
  const availableWeeksKey = availableWeeks.join(",");

  useEffect(() => {
    if (!availableWeeks.includes(selectedReportWeek)) {
      const preferred =
        currentAcademicWeek >= 1 && availableWeeks.includes(currentAcademicWeek)
          ? currentAcademicWeek
          : availableWeeks[availableWeeks.length - 1];
      setSelectedReportWeek(preferred);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableWeeksKey, settings.semesterStart]);

  const currentWeekDates = getWeekDatesForWeek(selectedReportWeek);

  const getSemesterScore = (weekNo: number, zoneId: number): number => {
    return approvedData
      .filter(
        (i) =>
          Number(i.zoneId) === Number(zoneId) &&
          getWeekNumFromDate(i.date) === weekNo
      )
      .reduce((sum, item) => sum + (Number(item.score) || 0), 0);
  };

  const getZoneTotalSemester = (zoneId: number): number => {
    return approvedData
      .filter((i) => {
        const weekNo = getWeekNumFromDate(i.date);
        return (
          Number(i.zoneId) === Number(zoneId) &&
          isAcademicWeekInTerm(weekNo, WEEKS.length)
        );
      })
      .reduce((sum, item) => sum + (Number(item.score) || 0), 0);
  };

  // วันที่มีการตรวจจริงในภาคเรียน (วันหยุด/วันที่ไม่มีการตรวจ จะไม่มีข้อมูลจึงไม่ถูกนับเอง)
  const getInspectedDates = (zoneId?: number): Set<string> => {
    const days = new Set<string>();
    approvedData.forEach((item) => {
      if (zoneId !== undefined && Number(item.zoneId) !== Number(zoneId)) return;
      if (isAcademicWeekInTerm(getWeekNumFromDate(item.date), WEEKS.length)) {
        days.add(formatDateKey(item.date));
      }
    });
    return days;
  };
  const getZoneInspectedDays = (zoneId: number): number => getInspectedDates(zoneId).size;
  const getSchoolInspectedDays = (): number => getInspectedDates().size;

  /** เปอร์เซ็นต์ = คะแนนที่ได้ ÷ (จำนวนวันที่ห้องนั้นถูกตรวจ × 3) = ค่าเฉลี่ยต่อวันที่ตรวจ */
  const getZonePercent = (zoneId: number): number => {
    const days = getZoneInspectedDays(zoneId);
    return days > 0 ? (getZoneTotalSemester(zoneId) / (days * 3)) * 100 : 0;
  };

  const MIN_COVERAGE = 0.6;
  /** ห้องที่ถูกตรวจน้อยกว่า 60% ของวันตรวจทั้งโรงเรียน ไม่นับเป็นระดับ "ดีเยี่ยม" */
  const isLowCoverage = (zoneId: number): boolean => {
    const schoolDays = getSchoolInspectedDays();
    const zoneDays = getZoneInspectedDays(zoneId);
    return schoolDays > 0 && zoneDays > 0 && zoneDays < schoolDays * MIN_COVERAGE;
  };
  const getZoneGradeBucket = (zoneId: number): "excellent" | "good" | "fair" | "improve" => {
    const percent = getZonePercent(zoneId);
    if (percent >= 80) return isLowCoverage(zoneId) ? "good" : "excellent";
    if (percent >= 70) return "good";
    if (percent >= 50) return "fair";
    return "improve";
  };
  const percentLabel = (zoneId: number): string => {
    const percent = getZonePercent(zoneId);
    if (percent <= 0) return "-";
    return `${percent.toFixed(0)}${isLowCoverage(zoneId) ? "*" : ""}`;
  };
  const lowCoverageNote = (): string =>
    ZONES.some((zone) => isLowCoverage(zone.id) && getZonePercent(zone.id) > 0)
      ? "* ถูกตรวจน้อยกว่า 60% ของวันตรวจทั้งโรงเรียน ไม่นับเป็นระดับ \"ดีเยี่ยม\""
      : "";

  const calculateGrade = (percent: number): string => {
    if (percent >= 80) return "ดีเยี่ยม";
    if (percent >= 70) return "ดี";
    if (percent >= 50) return "พอใช้";
    if (percent > 0) return "ปรับปรุง";
    return "-";
  };

  const weeklyFilteredData = approvedData.filter(
    (item) => getWeekNumFromDate(item.date) === selectedReportWeek
  );
  const weeklyReportData = weeklyFilteredData
    .slice()
    .sort((left, right) => {
      const dateCompare = formatDateKey(left.date).localeCompare(
        formatDateKey(right.date)
      );
      return dateCompare || Number(left.zoneId) - Number(right.zoneId);
    });

  const getWeekRecords = (week: number) =>
    approvedData
      .filter((item) => getWeekNumFromDate(item.date) === week)
      .sort((left, right) => {
        const dateCompare = formatDateKey(left.date).localeCompare(formatDateKey(right.date));
        return dateCompare || Number(left.zoneId) - Number(right.zoneId);
      });

  const reportFileName = (extension: string, allWeeks = false): string =>
    allWeeks
      ? `รายงานตรวจเวร_ภาคเรียนที่${settings.term}_ปี${settings.year}_ทุกสัปดาห์.${extension}`
      : `รายงานตรวจเวร_${
          reportMode === "weekly" ? `สัปดาห์_${selectedReportWeek}` : "ภาคเรียน"
        }.${extension}`;

  const downloadBlob = (blob: Blob, filename: string): void => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportToExcel = async () => {
    setExporting("excel");
    try {
      const XLSX = await import("xlsx-js-style");
      const workbook = XLSX.utils.book_new();
      let summaryRows: Array<Array<string | number>> = [];

      if (reportMode === "weekly") {
        summaryRows = [
          [`รายงานตรวจเวร สัปดาห์ที่ ${selectedReportWeek}`],
          [
            `ระหว่างวันที่ ${formatThaiDateShort(
              currentWeekDates[0]
            )} - ${formatThaiDateShort(currentWeekDates[4])}`,
          ],
          [
            "เขตพื้นที่",
            "ชั้น",
            ...currentWeekDates.map((date) =>
              new Intl.DateTimeFormat("th-TH", {
                weekday: "short",
                day: "numeric",
                month: "short",
              }).format(new Date(`${date}T12:00:00`))
            ),
            "รวม",
          ],
          ...ZONES.map((zone) => {
            const dayScores = currentWeekDates.map((date) => {
              const record = approvedData.find(
                (item) =>
                  Number(item.zoneId) === zone.id &&
                  formatDateKey(item.date) === date
              );
              return record ? Number(record.score) : "";
            });
            const total = dayScores.reduce<number>(
              (sum, score) => sum + (score === "" ? 0 : Number(score)),
              0
            );
            return [
              zone.name,
              zone.fullClass,
              ...dayScores,
              dayScores.some((score) => score !== "") ? total : "",
            ];
          }),
        ];
      } else {
        summaryRows = [
          [
            `สรุปผลรายภาคเรียนที่ ${settings.term} ปีการศึกษา ${settings.year}`,
          ],
          ["สัปดาห์ที่", ...ZONES.map((zone) => zone.name)],
          ...WEEKS.map((week) => [
            week,
            ...ZONES.map((zone) => getSemesterScore(week, zone.id)),
          ]),
          ["รวมคะแนน", ...ZONES.map((zone) => getZoneTotalSemester(zone.id))],
          [
            "คิดเป็น %",
            ...ZONES.map((zone) =>
              Number(getZonePercent(zone.id).toFixed(0))
            ),
          ],
          ["จำนวนวันที่ตรวจ", ...ZONES.map((zone) => getZoneInspectedDays(zone.id))],
        ];
      }

      const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
      const lastColumn = reportMode === "weekly" ? "H" : "J";
      summarySheet["!merges"] = [
        XLSX.utils.decode_range(`A1:${lastColumn}1`),
      ];
      if (reportMode === "weekly") {
        summarySheet["!merges"].push(
          XLSX.utils.decode_range(`A2:${lastColumn}2`)
        );
        summarySheet["!autofilter"] = { ref: "A3:H12" };
        summarySheet["!cols"] = [
          { wch: 14 },
          { wch: 28 },
          ...Array.from({ length: 5 }, () => ({ wch: 13 })),
          { wch: 10 },
        ];
      } else {
        summarySheet["!autofilter"] = { ref: "A2:J23" };
        summarySheet["!cols"] = [
          { wch: 13 },
          ...Array.from({ length: 9 }, () => ({ wch: 11 })),
        ];
      }
      summarySheet["!margins"] = {
        left: 0.3,
        right: 0.3,
        top: 0.5,
        bottom: 0.5,
        header: 0.2,
        footer: 0.2,
      };
      summarySheet["!pageSetup"] = {
        orientation: reportMode === "semester" ? "landscape" : "portrait",
        fitToWidth: 1,
        fitToHeight: 0,
        paperSize: 9,
      };

      const thinBorder = {
        top: { style: "thin", color: { rgb: "475569" } },
        bottom: { style: "thin", color: { rgb: "475569" } },
        left: { style: "thin", color: { rgb: "475569" } },
        right: { style: "thin", color: { rgb: "475569" } },
      };
      const styleSheet = (
        sheet: SpreadsheetWorksheet,
        rows: SpreadsheetRow[],
        {
          titleRows = [],
          headerRows = [],
          tableStartRow = 0,
          totalRows = [],
        }: SpreadsheetStyleOptions = {}
      ) => {
        const range = XLSX.utils.decode_range(sheet["!ref"] || "A1");
        for (let row = range.s.r; row <= range.e.r; row += 1) {
          for (let column = range.s.c; column <= range.e.c; column += 1) {
            const address = XLSX.utils.encode_cell({ r: row, c: column });
            if (!sheet[address]) sheet[address] = { t: "s", v: "" };
            const isTitle = titleRows.includes(row);
            const isHeader = headerRows.includes(row);
            const isTotal = totalRows.includes(row);
            sheet[address].s = {
              font: {
                name: "TH Sarabun PSK",
                sz: isTitle ? 20 : 16,
                bold: isTitle || isHeader || isTotal,
                color: { rgb: "0F172A" },
              },
              alignment: {
                horizontal: "center",
                vertical: "center",
                wrapText: true,
              },
              border: row >= tableStartRow ? thinBorder : undefined,
              fill: isHeader
                ? { patternType: "solid", fgColor: { rgb: "D1FAE5" } }
                : isTotal
                ? { patternType: "solid", fgColor: { rgb: "F1F5F9" } }
                : undefined,
            };
          }
        }
        sheet["!rows"] = rows.map((_, row) => ({
          hpt: titleRows.includes(row) ? 30 : headerRows.includes(row) ? 28 : 25,
        }));
      };

      styleSheet(summarySheet, summaryRows, {
        titleRows: reportMode === "weekly" ? [0, 1] : [0],
        headerRows: reportMode === "weekly" ? [2] : [1],
        tableStartRow: reportMode === "weekly" ? 2 : 1,
        totalRows:
          reportMode === "semester"
            ? [summaryRows.length - 2, summaryRows.length - 1]
            : [],
      });
      XLSX.utils.book_append_sheet(workbook, summarySheet, "สรุปผล");

      const detailRows: SpreadsheetRow[] = [
        [
          "วันที่",
          "เขตพื้นที่",
          "ชั้น",
          "คะแนน",
          "สถานะ",
          "หมายเหตุ",
          "รูปที่ 1",
          "รูปที่ 2",
          "รูปที่ 3",
        ],
        ...(reportMode === "weekly" ? weeklyFilteredData : approvedData).map(
          (item) => {
            const zone = ZONES.find(
              (zoneItem) => zoneItem.id === Number(item.zoneId)
            );
            return [
              formatDateKey(item.date),
              zone?.name || "",
              zone?.fullClass || "",
              Number(item.score),
              item.status === "approved" ? "อนุมัติ" : item.status,
              item.notes || "",
              item.images?.[0] || "",
              item.images?.[1] || "",
              item.images?.[2] || "",
            ];
          }
        ),
      ];
      const detailSheet = XLSX.utils.aoa_to_sheet(detailRows);
      detailSheet["!autofilter"] = {
        ref: `A1:I${Math.max(detailRows.length, 1)}`,
      };
      detailSheet["!cols"] = [
        { wch: 13 },
        { wch: 13 },
        { wch: 26 },
        { wch: 9 },
        { wch: 12 },
        { wch: 34 },
        { wch: 35 },
        { wch: 35 },
        { wch: 35 },
      ];
      detailSheet["!margins"] = {
        left: 0.25,
        right: 0.25,
        top: 0.4,
        bottom: 0.4,
        header: 0.2,
        footer: 0.2,
      };
      detailSheet["!pageSetup"] = {
        orientation: "landscape",
        fitToWidth: 1,
        fitToHeight: 0,
        paperSize: 9,
      };
      styleSheet(detailSheet, detailRows, {
        headerRows: [0],
        tableStartRow: 0,
      });
      XLSX.utils.book_append_sheet(workbook, detailSheet, "ข้อมูลรายวัน");
      XLSX.writeFile(workbook, reportFileName("xlsx"), {
        compression: true,
      });
    } finally {
      setExporting("");
    }
  };

  // ---------------------------------------------------------------------------
  // ส่งออก Word (.docx)
  // ใช้หัวเรื่อง ป้ายชื่อ และผู้ลงนามชุดเดียวกับ PDF เพื่อให้สองไฟล์ตรงกัน
  // ---------------------------------------------------------------------------
  const WORD_FONT = "TH SarabunPSK";
  // A4 = 11906 x 16838 twips, ขอบ 0.5 นิ้ว (720) ทุกด้าน
  const WORD_PAGE_MARGIN = 720;
  const WORD_CONTENT_WIDTH = 11906 - WORD_PAGE_MARGIN * 2;

  const createWordCell = (
    docx: DocxModule,
    value: string | number,
    {
      bold = false,
      fill = "FFFFFF",
      align = docx.AlignmentType.CENTER,
      width,
      size = 30,
      padding = 70,
      exactLine,
    }: {
      bold?: boolean;
      fill?: string;
      align?: WordAlignment;
      width?: number;
      size?: number;
      padding?: number;
      /** ความสูงบรรทัดแบบตายตัว (twips) ใช้กับตารางภาคเรียนให้พอดีหน้าเดียว */
      exactLine?: number;
    } = {}
  ) => {
    const {
      BorderStyle,
      LineRuleType,
      Paragraph,
      ShadingType,
      TableCell,
      TextRun,
      VerticalAlign,
      WidthType,
    } = docx;
    const line = { style: BorderStyle.SINGLE, size: 6, color: "000000" };

    return new TableCell({
      width: width ? { size: width, type: WidthType.DXA } : undefined,
      verticalAlign: VerticalAlign.CENTER,
      margins: { top: padding, bottom: padding, left: 60, right: 60 },
      shading: { fill, type: ShadingType.CLEAR, color: "auto" },
      borders: { top: line, bottom: line, left: line, right: line },
      children: [
        new Paragraph({
          alignment: align,
          spacing: exactLine
            ? { before: 0, after: 0, line: exactLine, lineRule: LineRuleType.EXACT }
            : { before: 0, after: 0 },
          children: [
            new TextRun({ text: String(value ?? ""), bold, font: WORD_FONT, size }),
          ],
        }),
      ],
    });
  };

  const wordText = (
    docx: DocxModule,
    text: string,
    {
      bold = false,
      size = 30,
      align = docx.AlignmentType.CENTER,
      before = 0,
      after = 0,
    }: {
      bold?: boolean;
      size?: number;
      align?: WordAlignment;
      before?: number;
      after?: number;
    } = {}
  ) =>
    new docx.Paragraph({
      alignment: align,
      spacing: { before, after },
      children: [new docx.TextRun({ text, bold, font: WORD_FONT, size })],
    });

  /** ตารางไร้เส้นสำหรับจัดวางช่องลงชื่อ / กล่องสรุปให้ตรงตำแหน่งเหมือน PDF */
  const createWordLayoutTable = (
    docx: DocxModule,
    columns: Array<{ width: number; children: Array<WordParagraph | WordTable> }>
  ) => {
    const { BorderStyle, Table, TableCell, TableRow, WidthType, VerticalAlign } = docx;
    const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
    const noBorders = { top: none, bottom: none, left: none, right: none };
    return new Table({
      width: { size: WORD_CONTENT_WIDTH, type: WidthType.DXA },
      columnWidths: columns.map((column) => column.width),
      borders: { ...noBorders, insideHorizontal: none, insideVertical: none },
      rows: [
        new TableRow({
          cantSplit: true,
          children: columns.map(
            (column) =>
              new TableCell({
                width: { size: column.width, type: WidthType.DXA },
                verticalAlign: VerticalAlign.BOTTOM,
                borders: noBorders,
                children: column.children,
              })
          ),
        }),
      ],
    });
  };

  const splitRank = (full: string) => {
    const m = (full || "").trim().match(/^((?:ว่าที่\s*)?(?:ร\.[ตทอ]\.|พ\.[ตทอ]\.|ด\.[ตทอ]\.|นาย|นาง(?:สาว)?|ดร\.|ผศ\.|รศ\.|ศ\.)(?:\s*หญิง)?)\s+(.+)$/);
    return m ? { rank: m[1].replace(/\s+/g, " "), name: m[2] } : { rank: "", name: (full || "").trim() };
  };

  const createWordSignature = (docx: DocxModule, name: string, role: string, withRank = false) => {
    const { rank, name: bare } = withRank ? splitRank(name) : { rank: "", name: name };
    const first = rank ? `${rank} ........................................` : "ลงชื่อ ..............................";
    return [
      wordText(docx, first, { size: 32, after: 320 }),
      wordText(docx, `( ${bare || "........................................"} )`, { size: 32, after: 80 }),
      wordText(docx, role, { bold: true, size: 32 }),
    ];
  };

  const getSemesterSummary = () => {
    const counts = { excellent: 0, good: 0, fair: 0, improve: 0 };
    ZONES.forEach((zone) => {
      counts[getZoneGradeBucket(zone.id)] += 1;
    });
    const share = (count: number) =>
      ZONES.length > 0
        ? ((count / ZONES.length) * 100).toFixed(2).replace(/\.00$/, "")
        : "0";
    return [
      { label: "ดีเยี่ยม (80 - 100%)", count: counts.excellent, share: share(counts.excellent) },
      { label: "ดี (70 - 79%)", count: counts.good, share: share(counts.good) },
      { label: "พอใช้ (50 - 69%)", count: counts.fair, share: share(counts.fair) },
      { label: "ปรับปรุง (ต่ำกว่า 50%)", count: counts.improve, share: share(counts.improve) },
    ];
  };

  const SEMESTER_AWARD_NOTE =
    'มอบเกียรติบัตรทุกเดือน ให้ห้องเรียนที่มีคะแนนเวรรวมประจำเดือน (สภานักเรียน 50% ครู 30% มาทำเวรครบ 20%) อันดับ 1-3 และห้องเรียนพัฒนาดีเด่น';

  const WORD_FEATURED_CANDIDATES = 10;
  const WORD_FEATURED_LIMIT = 7;

  const createWordImageRun = (
    docx: DocxModule,
    image: ReportImage | null,
    { maxWidth, maxHeight }: { maxWidth: number; maxHeight: number }
  ): WordImageRun | null => {
    if (!image) return null;
    const scale = Math.min(maxWidth / image.width, maxHeight / image.height);
    return new docx.ImageRun({
      data: image.bytes,
      transformation: {
        width: Math.max(1, Math.round(image.width * scale)),
        height: Math.max(1, Math.round(image.height * scale)),
      },
    });
  };

  const createWordPhotoCell = (
    docx: DocxModule,
    imageRun: WordImageRun | null,
    width: number
  ) => {
    const { AlignmentType, BorderStyle, Paragraph, TableCell, TextRun, VerticalAlign, WidthType } =
      docx;
    const line = { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" };
    return new TableCell({
      width: { size: width, type: WidthType.DXA },
      verticalAlign: VerticalAlign.CENTER,
      margins: { top: 60, bottom: 60, left: 60, right: 60 },
      borders: { top: line, bottom: line, left: line, right: line },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 0 },
          children: imageRun
            ? [imageRun]
            : [
                new TextRun({
                  text: "ไม่มีรูปภาพ",
                  italics: true,
                  color: "64748B",
                  font: WORD_FONT,
                  size: 32,
                }),
              ],
        }),
      ],
    });
  };

  const exportToWord = async (allWeeks = false) => {
    setExporting(allWeeks ? "word-all" : "word");
    setExportNotice("");
    try {
      const docx = await import("docx");
      const { AlignmentType, Document, Packer, Paragraph, Table, TableRow, TextRun, WidthType } =
        docx;
      const isWeekly = reportMode === "weekly";
      let missingImages = 0;

      const children: Array<WordParagraph | WordTable> = [];

      // QR ในไฟล์ Word: ใช้ลิงก์ไฟล์ PDF ฉบับเต็มบน Drive ถ้าอัปโหลดแล้ว ไม่งั้นชี้ไปหน้าเว็บระบบ
      let wordQrTarget = SYSTEM_SITE_URL;
      if (allWeeks) {
        try {
          const pdfLink = await fetchReportPdfLink(String(settings.term), String(settings.year));
          if (pdfLink && pdfLink.ready) wordQrTarget = pdfLink.url;
        } catch {
          // ใช้ลิงก์หน้าเว็บแทน
        }
      }

      const logoImage = schoolLogo
        ? await loadReportImage(schoolLogo, { keepTransparency: true })
        : null;
      const weeksToExport: number[] = isWeekly
        ? allWeeks
          ? availableWeeks
          : [selectedReportWeek]
        : [0];
      for (const [weekIndex, week] of weeksToExport.entries()) {
      const weekDates = getWeekDatesForWeek(week);
      const weekRecords = getWeekRecords(week);
      if (weekIndex > 0) {
        children.push(
          new Paragraph({
            pageBreakBefore: true,
            spacing: { before: 0, after: 0, line: 20, lineRule: docx.LineRuleType.EXACT },
            children: [new TextRun({ text: "", size: 2 })],
          })
        );
      }
      const logoRun = createWordImageRun(docx, logoImage, {
        maxWidth: isWeekly ? 90 : 48,
        maxHeight: isWeekly ? 90 : 48,
      });
      if (logoRun) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 60 },
            children: [logoRun],
          })
        );
      }
      if (isWeekly) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({ text: "ตารางบันทึกการปฏิบัติงาน", bold: true, font: WORD_FONT, size: 40 }),
              new TextRun({ text: "ทำความสะอาดเขตพื้นที่รับผิดชอบ", bold: true, font: WORD_FONT, size: 40, break: 1 }),
            ],
          }),
          wordText(docx, "โรงเรียนไตรธารวิทยา", { bold: true, size: 36, before: 80 }),
          wordText(
            docx,
            `ประจำสัปดาห์ที่ ${week} (ระหว่างวันที่ ${formatThaiDateShort(
              weekDates[0]
            )} – ${formatThaiDateShort(weekDates[4])})`,
            { bold: true, size: 32, before: 120, after: 320 }
          )
        );
      } else {
        children.push(
          wordText(docx, "แบบสรุปผลการประเมินรายภาคเรียน", { bold: true, size: 44 }),
          wordText(docx, "โรงเรียนไตรธารวิทยา", { bold: true, size: 40 }),
          wordText(
            docx,
            `ประจำภาคเรียนที่ ${settings.term} ปีการศึกษา ${settings.year}`,
            { size: 32, after: 100 }
          )
        );
      }

      // --- ตารางคะแนน (กำหนดความกว้างคอลัมน์ ไม่ให้ชื่อเขตตกบรรทัด) ---
      const headerRow = isWeekly
        ? ["รายการ / เขตพื้นที่", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "รวม"]
        : ["สัปดาห์ที่", ...ZONES.map((zone) => zone.name)];
      const columnWidths = isWeekly
        ? (() => {
            const day = Math.floor((WORD_CONTENT_WIDTH * 0.08));
            const total = Math.floor(WORD_CONTENT_WIDTH * 0.12);
            return [WORD_CONTENT_WIDTH - day * 5 - total, day, day, day, day, day, total];
          })()
        : (() => {
            const zone = Math.floor((WORD_CONTENT_WIDTH * 0.9) / ZONES.length);
            return [WORD_CONTENT_WIDTH - zone * ZONES.length, ...ZONES.map(() => zone)];
          })();

      const dataRows: Array<Array<string | number>> = isWeekly
        ? ZONES.map((zone) => {
            const scores = weekDates.map((date) => {
              const record = approvedData.find(
                (item) => Number(item.zoneId) === zone.id && formatDateKey(item.date) === date
              );
              return record ? Number(record.score) : "-";
            });
            const total = scores.reduce<number>(
              (sum, score) => sum + (score === "-" ? 0 : Number(score)),
              0
            );
            return [
              `${zone.name} ${zone.fullClass}`,
              ...scores,
              scores.some((score) => score !== "-") ? total : "-",
            ];
          })
        : WEEKS.map((week) => [
            week,
            ...ZONES.map((zone) => getSemesterScore(week, zone.id) || "-"),
          ]);
      if (!isWeekly) {
        dataRows.push(["รวมคะแนน", ...ZONES.map((zone) => getZoneTotalSemester(zone.id))]);
        dataRows.push([
          "คิดเป็น %",
          ...ZONES.map((zone) => percentLabel(zone.id)),
        ]);
        dataRows.push(["วันที่ตรวจ", ...ZONES.map((zone) => getZoneInspectedDays(zone.id) || "-")]);
      }

      const cellSize = isWeekly ? 26 : 26;
      const cellPadding = isWeekly ? 110 : 0;
      const rowHeight = isWeekly ? { value: 700, rule: docx.HeightRule.ATLEAST } : undefined;
      const cellLine = isWeekly ? undefined : 290;
      children.push(
        new Table({
          width: { size: WORD_CONTENT_WIDTH, type: WidthType.DXA },
          columnWidths,
          rows: [
            new TableRow({
              tableHeader: true,
              cantSplit: true,
              height: rowHeight,
              children: headerRow.map((value, index) =>
                createWordCell(docx, value, {
                  bold: true,
                  fill: index === headerRow.length - 1 && isWeekly ? "E2E8F0" : "F1F5F9",
                  width: columnWidths[index],
                  size: cellSize,
                  padding: cellPadding,
                  exactLine: cellLine,
                })
              ),
            }),
            ...dataRows.map(
              (row, rowIndex) =>
                new TableRow({
                  cantSplit: true,
                  height: rowHeight,
                  children: row.map((value, columnIndex) => {
                    const isSummaryRow = !isWeekly && rowIndex >= dataRows.length - 3;
                    return createWordCell(docx, value, {
                      bold:
                        columnIndex === 0 ||
                        isSummaryRow ||
                        (isWeekly && columnIndex === row.length - 1),
                      fill: isSummaryRow ? "F8FAFC" : "FFFFFF",
                      width: columnWidths[columnIndex],
                      size: cellSize,
                      padding: cellPadding,
                      exactLine: cellLine,
                    });
                  }),
                })
            ),
          ],
        })
      );

      // --- ผู้ลงนาม ---
      if (isWeekly) {
        const third = Math.floor(WORD_CONTENT_WIDTH / 3);
        children.push(
          wordText(docx, "", { before: 600 }),
          createWordLayoutTable(docx, [
            { width: third, children: createWordSignature(docx, settings.president, "ประธานนักเรียน") },
            { width: third, children: createWordSignature(docx, settings.teacher, "ครูกิจการและพัฒนานักเรียน") },
            {
              width: WORD_CONTENT_WIDTH - third * 2,
              children: createWordSignature(docx, settings.director, "ผู้อำนวยการโรงเรียนไตรธารวิทยา", true),
            },
          ])
        );
      } else {
        const summary = getSemesterSummary();
        const boxWidth = Math.floor(WORD_CONTENT_WIDTH * 0.5);
        const { BorderStyle, TableCell } = docx;
        const line = { style: BorderStyle.SINGLE, size: 6, color: "000000" };
        const left = AlignmentType.LEFT;
        const summaryBox = new Table({
          width: { size: boxWidth - 200, type: WidthType.DXA },
          columnWidths: [boxWidth - 200],
          rows: [
            new TableRow({
              cantSplit: true,
              children: [
                new TableCell({
                  borders: { top: line, bottom: line, left: line, right: line },
                  margins: { top: 100, bottom: 100, left: 140, right: 140 },
                  children: [
                    wordText(docx, "สรุปผล:", { bold: true, size: 32, align: left, after: 40 }),
                    ...summary.map((item) =>
                      wordText(docx, `${item.label}    ${item.count} ห้อง (${item.share}%)`, {
                        size: 32,
                        align: left,
                      })
                    ),
                    wordText(docx, "หมายเหตุ :", { bold: true, size: 32, align: left, before: 80 }),
                    wordText(docx, SEMESTER_AWARD_NOTE, { size: 32, align: left }),
                  ],
                }),
              ],
            }),
          ],
        });
        children.push(
          lowCoverageNote()
            ? wordText(docx, lowCoverageNote(), { size: 32, align: AlignmentType.LEFT, before: 40, after: 40 })
            : wordText(docx, "", { before: 40, size: 16 }),
          createWordLayoutTable(docx, [
            { width: boxWidth, children: [summaryBox] },
            {
              width: WORD_CONTENT_WIDTH - boxWidth,
              children: createWordSignature(
                docx,
                settings.headStudentAffairs,
                "หัวหน้าฝ่ายกิจการและพัฒนานักเรียน / ผู้รับผิดชอบ"
              ),
            },
          ])
        );
      }

      // --- ภาคผนวกรูปถ่าย (รายสัปดาห์) ---
      // รูปที่โหลดไม่ได้จะถูกตัดออก รูปที่เหลือขยับขึ้นมาแทน ไม่เหลือกรอบว่าง
      if (isWeekly) {
        const photoWidth = Math.floor(WORD_CONTENT_WIDTH / 3);
        const wordEdge = allWeeks ? 640 : 1000;
        const weekSources: string[] = [];
        const sourcesOf = (item: (typeof weekRecords)[number]) =>
          (Array.isArray(item.images) ? item.images.slice(0, 3) : []).map(String);
        // โหมดทุกสัปดาห์: เลือกเฉพาะรูปเด่นที่กระจายทุกเขต (เหลือ ~2 หน้า) ที่เหลือให้ดูผ่าน QR
        const toCandidate = (item: (typeof weekRecords)[number]) => ({
          zone: Number(item.zoneId),
          score: Number(item.score),
          date: String(item.date),
        });
        const pickFeatured = <T,>(rows: T[], toKey: (row: T) => { zone: number; score: number; date: string }, limit: number) => {
          if (!allWeeks || rows.length <= limit) return rows;
          const keep = new Set(rankFeatured(rows.map(toKey)).slice(0, limit));
          return rows.filter((_, index) => keep.has(index));
        };
        const photoCandidates = pickFeatured(
          weekRecords.filter((item) => sourcesOf(item).length > 0),
          toCandidate,
          WORD_FEATURED_CANDIDATES
        );
        const loaded = await Promise.all(
          photoCandidates.map((item) =>
            Promise.all(
              sourcesOf(item).map((source) => {
                weekSources.push(source);
                return loadReportImage(source, { maxEdge: wordEdge });
              })
            )
          )
        );
        if (loaded.some((row) => row.some((image) => !image))) {
          // รูปที่โดนจำกัดการโหลด ลองใหม่อีกรอบหลังรอสักครู่
          await new Promise((resolve) => window.setTimeout(resolve, 1500));
          for (const [rowIndex, item] of photoCandidates.entries()) {
            const sources = sourcesOf(item);
            for (let i = 0; i < loaded[rowIndex].length; i += 1) {
              if (!loaded[rowIndex][i]) {
                loaded[rowIndex][i] = await loadReportImage(sources[i], { maxEdge: wordEdge });
              }
            }
          }
        }
        missingImages += loaded.reduce(
          (sum, row) => sum + row.filter((image) => !image).length,
          0
        );
        const loadedRecords = photoCandidates
          .map((item, index) => ({ item, images: loaded[index].filter((image) => image) }))
          .filter((record) => record.images.length > 0);
        const photoRecords = pickFeatured(loadedRecords, (record) => toCandidate(record.item), WORD_FEATURED_LIMIT);

        if (photoRecords.length) {
          children.push(
            new Paragraph({
              pageBreakBefore: true,
              spacing: { after: 120 },
              children: [
                new TextRun({
                  text: `ภาคผนวก: ภาพถ่ายหลักฐานประกอบการตรวจ (สัปดาห์ที่ ${week})`,
                  bold: true,
                  font: WORD_FONT,
                  size: 40,
                }),
              ],
            })
          );
        }
        for (const { item, images } of photoRecords) {
          const zone = ZONES.find((zoneItem) => zoneItem.id === Number(item.zoneId));
          children.push(
            new Paragraph({
              keepNext: true,
              keepLines: true,
              spacing: { before: 160, after: 60 },
              children: [
                new TextRun({
                  text: `${zone ? `${zone.name} - ${zone.class}` : "ไม่ทราบเขต"} (วันที่: ${formatThaiDateShort(
                    item.date
                  )})    คะแนน: ${item.score}/3`,
                  bold: true,
                  font: WORD_FONT,
                  size: 32,
                }),
                ...(item.notes
                  ? [
                      new TextRun({
                        text: `    หมายเหตุ: ${String(item.notes).trim()}`,
                        font: WORD_FONT,
                        size: 32,
                      }),
                    ]
                  : []),
              ],
            })
          );
          const imageRuns = images.map((image) =>
            createWordImageRun(docx, image, { maxWidth: 215, maxHeight: 160 })
          );
          children.push(
            new Table({
              width: { size: photoWidth * imageRuns.length, type: WidthType.DXA },
              columnWidths: imageRuns.map(() => photoWidth),
              rows: [
                new TableRow({
                  cantSplit: true,
                  children: imageRuns.map((imageRun) =>
                    createWordPhotoCell(docx, imageRun, photoWidth)
                  ),
                }),
              ],
            })
          );
        }
        if (allWeeks && photoRecords.length) {
          // QR ท้ายภาคผนวกของแต่ละสัปดาห์ ไปดูรูปทั้งหมดที่หน้าเว็บระบบ
          const qrBytes = Uint8Array.from(atob(makeQrDataUrl(wordQrTarget, 10).split(",")[1] || ""), (ch) => ch.charCodeAt(0));
          children.push(
            new Paragraph({
              keepNext: true,
              spacing: { before: 200, after: 40 },
              alignment: AlignmentType.CENTER,
              children: [
                new docx.ImageRun({ data: qrBytes, transformation: { width: 128, height: 128 } }),
              ],
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: 0 },
              children: [
                new TextRun({
                  text: `สแกน QR เพื่อเปิดไฟล์ PDF ฉบับเต็ม (รูปหลักฐานทุกสัปดาห์ของภาคเรียนนี้) ดูสัปดาห์ที่ ${week} และสัปดาห์อื่นได้`,
                  font: WORD_FONT,
                  size: 32,
                }),
              ],
            })
          );
        }
        if (allWeeks) evictReportImages(weekSources, { maxEdge: wordEdge });
      }
      }

      const documentFile = new Document({
        styles: {
          default: { document: { run: { font: WORD_FONT, size: 32 } } },
        },
        sections: [
          {
            properties: {
              page: {
                size: { width: 11906, height: 16838 },
                margin: {
                  top: WORD_PAGE_MARGIN,
                  right: WORD_PAGE_MARGIN,
                  bottom: WORD_PAGE_MARGIN,
                  left: WORD_PAGE_MARGIN,
                },
              },
            },
            children,
          },
        ],
      });
      let blob: Blob = await Packer.toBlob(documentFile);
      try {
        // ใส่ชื่อฟอนต์สำรอง (TH Sarabun PSK) ให้ Word หาฟอนต์เจอทั้งสองชื่อ
        const { default: JSZip } = await import("jszip");
        const zip = await JSZip.loadAsync(blob);
        const entry = zip.file("word/fontTable.xml");
        if (entry) {
          let xml = await entry.async("string");
          if (!xml.includes('w:name="TH SarabunPSK"')) {
            xml = xml.replace(
              "</w:fonts>",
              '<w:font w:name="TH SarabunPSK"><w:altName w:val="TH Sarabun PSK"/><w:charset w:val="DE"/><w:family w:val="swiss"/><w:pitch w:val="variable"/></w:font></w:fonts>'
            );
            zip.file("word/fontTable.xml", xml);
            blob = await zip.generateAsync({
              type: "blob",
              mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            });
          }
        }
      } catch (fontError) {
        console.warn("font alias skipped", fontError);
      }
      downloadBlob(blob, reportFileName("docx", allWeeks));
      if (missingImages > 0) {
        setExportNotice(
          `สร้างไฟล์ Word แล้ว แต่ดึงรูปไม่ได้ ${missingImages} รูป (ตัดออกจากไฟล์) รอสักครู่แล้วกดส่งออกใหม่ได้`
        );
      }
    } catch (error) {
      console.error(error);
      alert("สร้างไฟล์ Word ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setExporting("");
    }
  };

  /**
   * ปุ่ม "พิมพ์": รอให้รูปทุกใบโหลดครบก่อนเปิดหน้าต่างพิมพ์
   * (ถ้าสั่งพิมพ์ตอนรูปยังโหลดไม่เสร็จ Chrome จะพิมพ์รูปเป็นแถบดำ/เทา/ขาว)
   */
  const printWithImages = async () => {
    const element = document.getElementById("printable-area");
    if (!element) return;
    setExportNotice("");
    setExporting("print");
    let missingImages = 0;
    try {
      await Promise.all(
        Array.from(element.querySelectorAll("img")).map(async (img) => {
          const source = img.getAttribute("src") || "";
          if (!source || source.startsWith("data:")) return;
          const loaded = await loadReportImage(source);
          if (!loaded) missingImages += 1;
          img.setAttribute("src", loaded ? loaded.dataUrl : MISSING_IMAGE_PLACEHOLDER);
          try {
            await img.decode();
          } catch {
            // พิมพ์ต่อได้
          }
        })
      );
      try {
        await document.fonts?.ready;
      } catch {
        // ใช้ฟอนต์สำรอง
      }
    } finally {
      setExporting("");
    }
    if (missingImages > 0) {
      setExportNotice(
        `ดึงรูปไม่ได้ ${missingImages} รูป (แสดงเป็น "ไม่มีรูปภาพ") รอสักครู่แล้วกดพิมพ์ใหม่ได้`
      );
    }
    // รอให้ React แสดงผลปุ่มกลับเป็นปกติก่อนเปิดหน้าต่างพิมพ์
    window.setTimeout(() => window.print(), 50);
  };

  // mode "full" = ฉบับเต็ม (รูปทุกใบ ขนาดย่อ) สร้างเพื่ออัปโหลดขึ้น Drive เท่านั้น ไม่ดาวน์โหลด
  const printReport = async (
    allWeeks = false,
    mode: "trimmed" | "full" = "trimmed",
    qrTarget: string = SYSTEM_SITE_URL
  ): Promise<boolean> => {
    const element = document.getElementById("printable-area");
    if (!element) return false;
    const fullMode = allWeeks && mode === "full";
    const trimMode = allWeeks && !fullMode;
    let succeeded = false;
    const originalWeek = selectedReportWeek;
    setPdfError("");
    if (!allWeeks) setExportNotice("");
    setIsPrinting(true);
    setExporting(allWeeks ? "pdf-all" : "pdf");
    let holder: HTMLDivElement | null = null;
    void qrTarget;
    try {
      const { default: html2pdf } = await import("html2pdf.js");
      try {
        await document.fonts?.load('16pt "TH Sarabun PSK"');
        await document.fonts?.ready;
      } catch (fontError) {
        console.warn("Unable to preload TH Sarabun PSK", fontError);
      }

      // วอร์มอัพ: ให้ html2canvas โหลดสไตล์ของหน้าเว็บให้เสร็จก่อน กันหน้าแรกออกมาไม่มีสไตล์/ตราใหญ่ผิดปกติ
      try {
        const warm = document.createElement("div");
        warm.style.cssText = "position:fixed;left:0;top:0;z-index:-1000;width:50px;height:20px;background:#fff";
        warm.className = "font-sarabun text-[16pt]";
        warm.textContent = "ก";
        document.body.appendChild(warm);
        try {
          await html2pdf().set({ html2canvas: { scale: 0.2, logging: false } }).from(warm).toCanvas();
        } finally {
          warm.remove();
        }
      } catch (warmError) {
        console.warn("warm-up skipped", warmError);
      }

      let missingImages = 0;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let sharedPdf: any = null;
      const weeksToRender: Array<number | null> = allWeeks ? availableWeeks : [null];
      for (const [weekIndex, weekValue] of weeksToRender.entries()) {
        if (weekValue !== null) {
          setSelectedReportWeek(weekValue);
          await new Promise((resolve) => window.setTimeout(resolve, 350));
        }
        const pageElement = document.getElementById("printable-area") || element;
      const exportNode = pageElement.cloneNode(true) as HTMLElement;
      exportNode.classList.add("pdf-export-node");
      exportNode
        .querySelectorAll(".screen-only")
        .forEach((node) => node.remove());
      // PDF ใช้พื้นขาวทั้งหมด ไม่เอาสีเขียว/เหลือง/แดงของช่องกรอกคะแนน
      exportNode.querySelectorAll("td").forEach((cell) => {
        cell.className = cell.className.replace(/\bbg-\S+/g, "bg-white");
      });
      exportNode.querySelectorAll(".print-only").forEach((node) => {
        node.classList.remove("hidden", "print:block", "print:inline");
      });
      holder?.remove();
      holder = document.createElement("div");
      holder.style.position = "fixed";
      holder.style.left = "0";
      holder.style.top = "0";
      holder.style.zIndex = "-1000";
      holder.style.pointerEvents = "none";
      holder.style.background = "white";
      holder.style.width = "194mm";
      holder.appendChild(exportNode);
      document.body.appendChild(holder);

      // แทนรูปทุกใบด้วยข้อมูลที่โหลดไว้แล้ว (คุมการโหลดพร้อมกัน + ลองใหม่เมื่อ Google จำกัด)
      // ไม่ให้ html2canvas ไปดึงรูปจากเน็ตเองตอนวาด ซึ่งเป็นสาเหตุรูปหาย/ช่องว่างขาว
      // โหมดหลายสัปดาห์ใช้รูปเล็กลงและล้างแคชทุกสัปดาห์ กันหน่วยความจำเต็มจนรูป/ตราหาย
      const imageEdge = fullMode ? 480 : allWeeks ? 640 : 1000;
      if (trimMode) {
        // โหมดทุกสัปดาห์: เก็บเฉพาะรูปเด่นที่กระจายทุกเขต (ที่เหลือให้ดูผ่าน QR) จะได้ไม่ต้องโหลดรูปทั้งหมด
        const photoRows = Array.from(exportNode.querySelectorAll<HTMLElement>(".photo-record")).filter((row) =>
          row.querySelector("img")
        );
        const keepRows = new Set(
          rankFeatured(
            photoRows.map((row) => ({
              zone: Number(row.dataset.zone),
              score: Number(row.dataset.score),
              date: row.dataset.date || "",
            }))
          ).slice(0, 10)
        );
        photoRows.forEach((row, index) => {
          if (!keepRows.has(index)) row.remove();
        });
      }
      const usedSources: string[] = [];
      const failedImages: Array<{ img: HTMLImageElement; source: string }> = [];
      await Promise.all(
        Array.from(exportNode.querySelectorAll("img")).map(async (img) => {
          // ใช้ที่อยู่รูปต้นฉบับ ไม่ใช้ src ที่หน้าจอเปลี่ยนเป็นป้าย "ไม่มีรูปภาพ" ไปแล้วเพราะโหลดไม่ทัน
          const source = img.getAttribute("data-src") || img.getAttribute("src") || "";
          if (!source || source === MISSING_IMAGE_PLACEHOLDER) return;
          const isLogo = source === schoolLogo;
          const loaded = await loadReportImage(source, { keepTransparency: isLogo, maxEdge: isLogo ? 400 : imageEdge });
          if (!isLogo) usedSources.push(source);
          if (!loaded && !isLogo) failedImages.push({ img, source });
          img.removeAttribute("srcset");
          img.setAttribute("data-pdf-fit", isLogo ? "contain" : "cover");
          img.setAttribute("src", loaded ? loaded.dataUrl : isLogo ? source : MISSING_IMAGE_PLACEHOLDER);
          try {
            await img.decode();
          } catch {
            // ปล่อยให้ html2canvas วาดต่อได้
          }
        })
      );
      if (failedImages.length) {
        // รอให้ Google คลายการจำกัด แล้วลองดึงรูปที่หายอีกรอบ
        await new Promise((resolve) => window.setTimeout(resolve, 1500));
        for (const { img, source } of failedImages) {
          const retried = await loadReportImage(source, { maxEdge: imageEdge });
          if (retried) {
            img.setAttribute("src", retried.dataUrl);
            try {
              await img.decode();
            } catch {
              // ปล่อยให้ html2canvas วาดต่อได้
            }
          } else {
            missingImages += 1;
            // รูปที่ดึงไม่ได้ ตัดกรอบออกเลย ไม่ให้เหลือช่องว่าง
            img.parentElement?.remove();
          }
        }
      }
      // ตัดรายการที่ไม่เหลือรูปเลย และหัวข้อภาคผนวกที่ไม่มีรายการ แล้วให้รูปที่เหลือขยับขึ้น
      exportNode.querySelectorAll(".photo-record").forEach((record) => {
        if (!record.querySelector("img")) record.remove();
      });
      exportNode.querySelectorAll(".page-break-before").forEach((section) => {
        if (/ภาคผนวก/.test(section.textContent || "") && !section.querySelector(".photo-record")) {
          section.remove();
        }
      });

      const opt = {
        margin: [8, 8, 8, 8] as [number, number, number, number],
        filename: reportFileName("pdf"),
        image: { type: "jpeg" as const, quality: fullMode ? 0.7 : allWeeks ? 0.85 : 0.98 },
        pagebreak: {
          mode: ["css", "legacy"],
          before: [".page-break-before"],
          avoid: ["tr", ".avoid-break", ".photo-record"],
        },
        html2canvas: {
          scale: fullMode ? 1.2 : allWeeks ? 1.5 : 2,
          imageTimeout: 0,
          useCORS: true,
          allowTaint: false,
          backgroundColor: "#ffffff",
          scrollX: 0,
          scrollY: 0,
          windowWidth: 794,
        },
        jsPDF: {
          unit: "mm",
          format: "a4",
          orientation: "portrait" as const,
          compress: true,
        },
      };

      // ----- แบ่งเป็น "บล็อกละหน้า" แล้วฝังรูป/ตราลงใน PDF โดยตรง (ไม่ผ่านการวาดภาพของ html2canvas) -----
      // ตัวหนังสือ/ตารางถูกแปลงเป็นภาพ ส่วนรูปถ่ายและตราโรงเรียนวางลงตำแหน่งเดียวกันด้วย jsPDF
      // จึงไม่มีกรณีรูปว่าง/ตราหายอีก และไฟล์เล็กลง รูปคมขึ้น
      const PAGE_W_MM = 194;
      const PAGE_H_MM = 281;
      exportNode.classList.add("pdf-block-root");
      exportNode.style.paddingBottom = "0";
      exportNode.removeAttribute("id");
      const appendixSection =
        Array.from(exportNode.querySelectorAll<HTMLElement>(".page-break-before")).find((section) =>
          /ภาคผนวก/.test(section.textContent || "")
        ) || null;
      const blocks: HTMLElement[] = [exportNode];
      if (appendixSection) {
        const heading = appendixSection.querySelector("h2");
        const recordBox = appendixSection.querySelector<HTMLElement>(".space-y-4");
        const records = Array.from(appendixSection.querySelectorAll<HTMLElement>(".photo-record"));
        const headingHeight = heading ? heading.getBoundingClientRect().height + 16 : 0;
        const recordHeights = records.map((record) => record.getBoundingClientRect().height + 24);
        const recordKeys = records.map((record) => ({
          zone: Number(record.dataset.zone),
          score: Number(record.dataset.score),
          date: record.dataset.date || "",
        }));
        appendixSection.remove();
        const maxInner = (PAGE_H_MM * 96) / 25.4 - 48 - 30;
        const QR_BLOCK_HEIGHT = 190;
        const makeBlock = (group: HTMLElement[], withHeading: boolean, withQr: boolean) => {
          const shell = exportNode.cloneNode(false) as HTMLElement;
          shell.removeAttribute("id");
          const section = document.createElement("div");
          if (withHeading && heading) section.appendChild(heading.cloneNode(true));
          const box = recordBox ? (recordBox.cloneNode(false) as HTMLElement) : document.createElement("div");
          group.forEach((record) => box.appendChild(record.cloneNode(true)));
          section.appendChild(box);
          if (withQr) {
            const qr = document.createElement("div");
            qr.style.cssText = "text-align:center;margin-top:14px";
            const qrBox = document.createElement("div");
            qrBox.setAttribute("data-pdf-qr", "1");
            qrBox.style.cssText = "width:136px;height:136px;margin:0 auto";
            const caption = document.createElement("div");
            caption.style.cssText = "font-size:14pt;margin-top:4px";
            caption.textContent = `สแกน QR เพื่อเปิดไฟล์ PDF ฉบับเต็ม (รูปหลักฐานทุกสัปดาห์ของภาคเรียนนี้) ดูสัปดาห์ที่ ${weekValue ?? selectedReportWeek} และสัปดาห์อื่นได้`;
            qr.appendChild(qrBox);
            qr.appendChild(caption);
            section.appendChild(qr);
          }
          shell.appendChild(section);
          return shell;
        };
        // จัดรูปลงหน้า (เรียงตามเดิม) ถ้าเป็นโหมดทุกสัปดาห์เผื่อที่ให้ QR ท้ายสุด
        const packGroups = (indices: number[], withQr: boolean) => {
          const groups: number[][] = [];
          let current: number[] = [];
          let used = headingHeight;
          indices.forEach((index) => {
            if (current.length && used + recordHeights[index] > maxInner) {
              groups.push(current);
              current = [];
              used = 0;
            }
            current.push(index);
            used += recordHeights[index];
          });
          if (current.length) groups.push(current);
          let qrGroup = -1;
          if (withQr && groups.length) {
            if (used + QR_BLOCK_HEIGHT <= maxInner) qrGroup = groups.length - 1;
            else {
              groups.push([]);
              qrGroup = groups.length - 1;
            }
          }
          return { groups, qrGroup };
        };
        let packed = packGroups(
          records.map((_, index) => index),
          trimMode
        );
        if (trimMode && records.length) {
          // รูปเด่น: เลือกตามอันดับ (กระจายทุกเขต) ให้พอดี 2 หน้า รวมที่ว่างสำหรับ QR
          const ranked = rankFeatured(recordKeys);
          for (let take = records.length; take >= 1; take -= 1) {
            const chosen = ranked.slice(0, take).sort((a, b) => a - b);
            packed = packGroups(chosen, true);
            if (packed.groups.length <= 2) break;
          }
        }
        packed.groups.forEach((indices, groupIndex) => {
          blocks.push(
            makeBlock(
              indices.map((index) => records[index]),
              groupIndex === 0,
              groupIndex === packed.qrGroup
            )
          );
        });
      }

      type PdfPhotoRect = { x: number; y: number; w: number; h: number; src: string; fit: string };
      const renderBlock = async (node: HTMLElement, hideImages: boolean) => {
        const rects: PdfPhotoRect[] = [];
        const qrRects: Array<{ x: number; y: number; w: number; h: number }> = [];
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const worker: any = html2pdf()
          .set({
            ...opt,
            html2canvas: {
              ...opt.html2canvas,
              onclone: (clonedDocument: Document) => {
                const root = clonedDocument.querySelector<HTMLElement>(".html2pdf__container .pdf-block-root");
                if (!root) return;
                const rootRect = root.getBoundingClientRect();
                root.querySelectorAll<HTMLElement>("[data-pdf-qr]").forEach((box) => {
                  const r = box.getBoundingClientRect();
                  qrRects.push({
                    x: ((r.left - rootRect.left) / rootRect.width) * PAGE_W_MM,
                    y: ((r.top - rootRect.top) / rootRect.width) * PAGE_W_MM,
                    w: (r.width / rootRect.width) * PAGE_W_MM,
                    h: (r.height / rootRect.width) * PAGE_W_MM,
                  });
                });
                root.querySelectorAll<HTMLImageElement>("img[data-pdf-fit]").forEach((img) => {
                  const r = img.getBoundingClientRect();
                  rects.push({
                    x: ((r.left - rootRect.left) / rootRect.width) * PAGE_W_MM,
                    y: ((r.top - rootRect.top) / rootRect.width) * PAGE_W_MM,
                    w: (r.width / rootRect.width) * PAGE_W_MM,
                    h: (r.height / rootRect.width) * PAGE_W_MM,
                    src: img.getAttribute("src") || "",
                    fit: img.getAttribute("data-pdf-fit") || "cover",
                  });
                  if (hideImages) img.style.visibility = "hidden";
                });
              },
            },
          })
          .from(node);
        const canvas: HTMLCanvasElement = await worker.toCanvas().get("canvas");
        return { worker, rects, qrRects, canvas };
      };
      const loadPdfImage = (src: string) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const image = new Image();
          image.onload = () => resolve(image);
          image.onerror = () => reject(new Error("image decode failed"));
          image.src = src;
        });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const drawPdfPhoto = async (pdf: any, rect: PdfPhotoRect) => {
        if (!rect.src || rect.src === MISSING_IMAGE_PLACEHOLDER || rect.w <= 0 || rect.h <= 0) return;
        const image = await loadPdfImage(rect.src);
        const left = 8 + rect.x;
        const top = 8 + rect.y;
        if (rect.fit === "contain") {
          const ratio = image.naturalWidth / image.naturalHeight;
          let width = rect.w;
          let height = width / ratio;
          if (height > rect.h) {
            height = rect.h;
            width = height * ratio;
          }
          const format = rect.src.startsWith("data:image/png") ? "PNG" : "JPEG";
          pdf.addImage(rect.src, format, left + (rect.w - width) / 2, top + (rect.h - height) / 2, width, height);
          return;
        }
        const density = fullMode ? 4.5 : allWeeks ? 6 : 8;
        const pixelsW = Math.max(60, Math.round(rect.w * density));
        const pixelsH = Math.max(60, Math.round(rect.h * density));
        const canvas = document.createElement("canvas");
        canvas.width = pixelsW;
        canvas.height = pixelsH;
        const context = canvas.getContext("2d");
        if (!context) return;
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, pixelsW, pixelsH);
        const target = rect.w / rect.h;
        const source = image.naturalWidth / image.naturalHeight;
        let sw = image.naturalWidth;
        let sh = image.naturalHeight;
        if (source > target) sw = sh * target;
        else sh = sw / target;
        context.drawImage(
          image,
          (image.naturalWidth - sw) / 2,
          (image.naturalHeight - sh) / 2,
          sw,
          sh,
          0,
          0,
          pixelsW,
          pixelsH
        );
        pdf.addImage(canvas.toDataURL("image/jpeg", fullMode ? 0.72 : allWeeks ? 0.8 : 0.88), "JPEG", left, top, rect.w, rect.h);
        pdf.setDrawColor(203, 213, 225);
        pdf.setLineWidth(0.2);
        pdf.roundedRect(left, top, rect.w, rect.h, 1.2, 1.2, "S");
      };

      for (const block of blocks) {
        let rendered = await renderBlock(block, true);
        let overlay = true;
        let heightMm = (rendered.canvas.height / rendered.canvas.width) * PAGE_W_MM;
        // เนื้อหาเกินหนึ่งหน้า (เช่น หมายเหตุยาว) ให้ย่อตัวอักษรของตารางและกล่องสรุปทีละน้อยจนลงหน้าเดียว
        for (const factor of [0.94, 0.88, 0.82, 0.76]) {
          if (heightMm <= PAGE_H_MM) break;
          block.querySelectorAll<HTMLElement>("table").forEach((el) => {
            el.style.fontSize = `${13 * factor}pt`;
          });
          block.querySelectorAll<HTMLElement>(".avoid-break > div").forEach((el) => {
            el.style.fontSize = `${13 * factor}pt`;
          });
          rendered = await renderBlock(block, true);
          heightMm = (rendered.canvas.height / rendered.canvas.width) * PAGE_W_MM;
        }
        if (heightMm > PAGE_H_MM + 0.5) {
          // บล็อกสูงเกินหนึ่งหน้า (เช่นหมายเหตุยาวมาก) ใช้วิธีวาดรูปในภาพเลย
          rendered = await renderBlock(block, false);
          overlay = false;
        }
        if (sharedPdf) {
          // ต่อหน้าถัดไปในไฟล์เดียวกัน
          sharedPdf.addPage();
          await rendered.worker.then(function (this: { prop: { pdf: unknown } }) {
            this.prop.pdf = sharedPdf;
          });
        }
        sharedPdf = await rendered.worker.toPdf().get("pdf");
        sharedPdf.setPage(sharedPdf.getNumberOfPages());
        if (rendered.qrRects.length) {
          // QR วาดเป็นเวกเตอร์ลงใน PDF โดยตรง คมชัดและสแกนง่าย
          const modules = makeQrModules(qrTarget);
          const cell = (rect: { w: number }) => rect.w / (modules.length + 8);
          sharedPdf.setFillColor(0, 0, 0);
          for (const rect of rendered.qrRects) {
            const unit = cell(rect);
            modules.forEach((row, rowIndex) => {
              let runStart = -1;
              for (let col = 0; col <= row.length; col += 1) {
                const dark = col < row.length && row[col];
                if (dark && runStart < 0) runStart = col;
                if (!dark && runStart >= 0) {
                  sharedPdf.rect(
                    8 + rect.x + (runStart + 4) * unit,
                    8 + rect.y + (rowIndex + 4) * unit,
                    (col - runStart) * unit,
                    unit + 0.02,
                    "F"
                  );
                  runStart = -1;
                }
              }
            });
          }
        }
        if (overlay) {
          for (const rect of rendered.rects) {
            try {
              await drawPdfPhoto(sharedPdf, rect);
            } catch (drawError) {
              console.warn("วางรูปลง PDF ไม่สำเร็จ", drawError);
              missingImages += 1;
            }
          }
        }
      }
      void weekIndex;
      if (allWeeks) {
        holder?.remove();
        holder = null;
        evictReportImages(usedSources, { maxEdge: imageEdge });
        await new Promise((resolve) => window.setTimeout(resolve, 150));
      }
      }
      if (fullMode && sharedPdf) {
        const fullBlob: Blob = sharedPdf.output("blob");
        if (fullBlob.size > MAX_REPORT_PDF_BYTES) {
          setExportNotice(
            `ไฟล์ฉบับเต็มใหญ่เกินไป (${(fullBlob.size / 1048576).toFixed(1)} MB) อัปโหลดขึ้น Google Drive ไม่ได้ ไฟล์ที่ดาวน์โหลดไปยังใช้ได้ตามปกติ`
          );
        } else {
          const uploaded = await uploadReportPdf(String(settings.term), String(settings.year), fullBlob);
          setExportNotice(
            uploaded
              ? `อัปโหลดไฟล์ฉบับเต็ม (${(fullBlob.size / 1048576).toFixed(1)} MB) ไปแทนที่ไฟล์บน Google Drive แล้ว QR ในรายงานเปิดไฟล์นี้ได้เลย`
              : "ส่งไฟล์ฉบับเต็มไป Google Drive แล้ว แต่ตรวจยืนยันไม่สำเร็จ ลองเปิด QR ดู หรือกดส่งออกใหม่อีกครั้ง"
          );
        }
      } else if (allWeeks && sharedPdf) {
        sharedPdf.save(reportFileName("pdf", true));
      } else if (sharedPdf) {
        sharedPdf.save(reportFileName("pdf"));
      }
      if (missingImages > 0 && !fullMode) {
        setExportNotice(
          `สร้างไฟล์ PDF แล้ว แต่ดึงรูปไม่ได้ ${missingImages} รูป (ตัดออกจากไฟล์) รอสักครู่แล้วกดส่งออกใหม่ได้`
        );
      }
      succeeded = true;
    } catch (error) {
      console.error(error);
      // Native alerts block finally, leaving the export controls disabled.
      setPdfError("สร้างไฟล์ PDF ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง หรือส่งออกเป็น Word");
    } finally {
      holder?.remove();
      if (allWeeks) setSelectedReportWeek(originalWeek);
      setIsPrinting(false);
      setExporting("");
    }
    return succeeded;
  };

  // ส่งออก PDF ทุกสัปดาห์: ฉบับย่อ (ดาวน์โหลด มี QR) แล้วสร้างฉบับเต็มอัปโหลดแทนไฟล์บน Google Drive
  const printReportAllWeeks = async () => {
    setExportNotice("");
    const term = String(settings.term);
    const year = String(settings.year);
    setExporting("pdf-all");
    const link = await prepareReportPdfLink(term, year);
    if (!link) {
      setExportNotice(
        "ติดต่อ Google Drive เพื่อทำลิงก์ไฟล์ไม่ได้ (อาจยังไม่ได้อัปเดต Apps Script) QR ในไฟล์จึงชี้ไปหน้าเว็บระบบแทน"
      );
    }
    if (link) {
      // อัปโหลดฉบับเต็มก่อน แล้วค่อยดาวน์โหลดฉบับย่อ เพื่อให้ QR ในไฟล์ที่ได้เปิดไฟล์จริงได้ทันที
      setExportNotice("ขั้นที่ 1/2 กำลังสร้างไฟล์ฉบับเต็มและอัปโหลดขึ้น Google Drive ห้ามปิดหน้านี้ ใช้เวลาสักครู่...");
      await printReport(true, "full", link.url);
    }
    const downloaded = await printReport(true, "trimmed", link ? link.url : SYSTEM_SITE_URL);
    if (downloaded) {
      setExportNotice((previous) => (previous ? `${previous} (ดาวน์โหลดไฟล์ฉบับย่อเรียบร้อยแล้ว)` : previous));
    }
  };

  const handleInlineScoreChange = async (
    record: InspectionRecord | undefined,
    zoneId: number,
    date: string,
    nextScore: string
  ) => {
    if (nextScore === "") return;
    if (
      record &&
      record.status === "approved" &&
      Number(record.score) === Number(nextScore)
    )
      return;
    const cellKey = `${zoneId}-${date}`;
    setSavingCell(cellKey);
    setSavedCell("");
    const success = record
      ? await updateInspection({
          ...record,
          score: Number(nextScore),
          status: "approved",
        })
      : await createInspection({
          date,
          zoneId,
          score: Number(nextScore),
          status: "approved",
          images: [],
          notes: "บันทึกโดยแอดมินจากตารางรายงาน",
        });
    setSavingCell("");
    if (success) {
      setSavedCell(cellKey);
      window.setTimeout(() => setSavedCell(""), 1800);
    }
  };

  return (
    <div className="space-y-6">
      {/* กติกาหน้ากระดาษใช้ร่วมกันทั้งตัวอย่าง, Print และ PDF */}
      <style>{`
        @font-face {
          font-family: 'TH Sarabun PSK';
          src: url('https://raw.githubusercontent.com/SarabunConsortium/TH-Sarabun-PSK/master/THSarabunPSK%20Regular.ttf') format('truetype');
          font-style: normal;
          font-weight: 400;
          font-display: swap;
        }
        @font-face {
          font-family: 'TH Sarabun PSK';
          src: url('https://raw.githubusercontent.com/SarabunConsortium/TH-Sarabun-PSK/master/THSarabunPSK%20Bold.ttf') format('truetype');
          font-style: normal;
          font-weight: 700;
          font-display: swap;
        }
        .font-sarabun, .font-sarabun * { 
          font-family: 'TH Sarabun PSK', sans-serif !important; 
        }
        .formal-report-table { width: 100%; table-layout: fixed; border-collapse: collapse; }
        .formal-report-table th, .formal-report-table td {
          height: 44px;
          padding: 0 !important;
          text-align: center !important;
          vertical-align: middle !important;
          line-height: 1 !important;
        }
        .formal-cell-content {
          box-sizing: border-box;
          display: flex;
          width: 100%;
          min-height: 44px;
          align-items: center;
          justify-content: center;
          padding: 4px 6px;
          text-align: center;
          line-height: 1.05;
        }
        .formal-report-table thead .formal-cell-content {
          min-height: 48px;
        }
        .formal-report-table.compact-report-table th,
        .formal-report-table.compact-report-table td {
          height: 21px;
        }
        .formal-report-table.compact-report-table .formal-cell-content,
        .formal-report-table.compact-report-table thead .formal-cell-content {
          min-height: 21px;
          padding: 0 4px;
        }
        .pdf-export-node { box-sizing: border-box; width: 100%; padding: 24px; background: white; }
        .avoid-break, .photo-record { break-inside: avoid; page-break-inside: avoid; }
        .page-break-before { break-before: page; page-break-before: always; }
        @page { size: A4 portrait; margin: 8mm; }
        @media print {
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .print-reset { overflow: visible !important; display: block !important; position: static !important; transform: none !important; }
          #printable-area { width: 100% !important; max-width: none !important; display: block !important; }
          .screen-only { display: none !important; }
          .print-only { display: inline !important; }
          table { width: 100%; border-collapse: collapse; page-break-inside: auto; }
          .formal-report-table td { background: #fff !important; }
          .paper-scale-outer { width: 100% !important; height: auto !important; }
          .paper-scale-inner { transform: none !important; width: 100% !important; }
          thead { display: table-header-group; }
          tfoot { display: table-footer-group; }
          tr { page-break-inside: avoid; break-inside: avoid; }
          td, th { page-break-inside: avoid; break-inside: avoid; }
        }
      `}</style>

      <div className="overflow-hidden rounded-3xl border border-emerald-100 bg-white print:hidden">
        <div className="relative flex flex-col gap-2.5 overflow-hidden bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 px-4 py-3.5 text-white min-[480px]:flex-row min-[480px]:items-center min-[480px]:justify-between min-[480px]:gap-3 md:px-6 md:py-4">
          <div className="pointer-events-none absolute -left-6 -top-10 h-24 w-24 rounded-full bg-white/10" />
          <h2 className="flex items-center gap-2 text-base font-bold sm:text-lg md:text-xl">
            <FileText className="hidden h-5 w-5 min-[400px]:block" /> รายงาน
          </h2>
          <div className="grid grid-cols-3 gap-1.5 min-[480px]:flex min-[480px]:items-center min-[480px]:gap-1 sm:gap-2">
            {exportMenu && (
              <button
                type="button"
                aria-label="ปิดเมนู"
                className="fixed inset-0 z-10 cursor-default"
                onClick={() => setExportMenu("")}
              />
            )}
            {(["word", "pdf"] as const).map((kind) => {
              const multi = reportMode === "weekly" && availableWeeks.length > 1;
              const run = (all: boolean) => {
                setExportMenu("");
                if (kind === "word") void exportToWord(all);
                else if (all) void printReportAllWeeks();
                else void printReport(false);
              };
              const busy = exporting === kind || exporting === `${kind}-all`;
              return (
                <div key={kind} className="relative">
                  <button
                    onClick={() => (multi ? setExportMenu(exportMenu === kind ? "" : kind) : run(false))}
                    disabled={Boolean(exporting) || isPrinting}
                    aria-haspopup={multi ? "menu" : undefined}
                    aria-expanded={multi ? exportMenu === kind : undefined}
                    className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[13px] sm:px-3 sm:text-sm font-bold shadow transition hover:-translate-y-0.5 disabled:cursor-wait disabled:opacity-60 min-[480px]:w-auto ${
                      kind === "word" ? "bg-white text-slate-800" : "bg-slate-900 text-white"
                    }`}
                  >
                    {busy ? (
                      <Clock className="h-4 w-4 animate-spin" />
                    ) : kind === "word" ? (
                      <FileText className="h-4 w-4 text-blue-600" />
                    ) : (
                      <Printer className="h-4 w-4" />
                    )}
                    {kind === "word" ? "Word" : "PDF"}
                    {multi && <ChevronDown className="h-3.5 w-3.5 opacity-70" />}
                  </button>
                  {multi && exportMenu === kind && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full z-20 mt-2 w-56 overflow-hidden rounded-xl bg-white text-slate-800 shadow-xl ring-1 ring-slate-200"
                    >
                      <button
                        role="menuitem"
                        onClick={() => run(false)}
                        className="block w-full px-4 py-3 text-left text-sm font-bold hover:bg-emerald-50"
                      >
                        เฉพาะสัปดาห์ที่ {selectedReportWeek}
                      </button>
                      <button
                        role="menuitem"
                        onClick={() => run(true)}
                        className="block w-full border-t border-slate-100 px-4 py-3 text-left text-sm font-bold text-emerald-700 hover:bg-emerald-50"
                      >
                        ทุกสัปดาห์ ({availableWeeks[0]}–{availableWeeks[availableWeeks.length - 1]})
                        <span className="block text-xs font-medium text-slate-500">รวมเป็นไฟล์เดียว</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            <button
              onClick={() => void printWithImages()}
              disabled={Boolean(exporting) || isPrinting}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-white px-2.5 py-2 text-[13px] sm:px-3 sm:text-sm font-bold text-slate-800 shadow transition hover:-translate-y-0.5 disabled:cursor-wait disabled:opacity-60 min-[480px]:w-auto"
              title="เปิดหน้าต่างพิมพ์ของเบราว์เซอร์ ตัวอักษรคมชัด เลือกคัดลอกได้ หรือเลือก 'บันทึกเป็น PDF'"
            >
              {exporting === "print" ? (
                <Clock className="h-4 w-4 animate-spin text-slate-600" />
              ) : (
                <Printer className="h-4 w-4 text-slate-600" />
              )}
              {exporting === "print" ? "รอสักครู่" : "พิมพ์"}
            </button>
          </div>
        </div>

        <div className="space-y-3 p-3 sm:p-4 md:p-5">
          {exportNotice && (
            <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <span>{exportNotice}</span>
              <button type="button" onClick={() => setExportNotice("")} className="text-xs font-bold text-amber-700 hover:underline">ปิด</button>
            </div>
          )}
          {pdfError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {pdfError}
            </div>
          )}
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="inline-flex w-full rounded-2xl border border-emerald-100 bg-emerald-50 p-1 sm:w-auto">
              <button
                onClick={() => setReportMode("weekly")}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2 sm:px-4 py-2 text-sm font-bold transition-all sm:flex-none ${
                  reportMode === "weekly"
                    ? "nav-3d-active text-emerald-800"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <CalendarDays className="h-4 w-4" /> รายสัปดาห์
              </button>
              <button
                onClick={() => setReportMode("semester")}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2 sm:px-4 py-2 text-sm font-bold transition-all sm:flex-none ${
                  reportMode === "semester"
                    ? "nav-3d-active text-emerald-800"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <BarChart3 className="h-4 w-4" /> ทั้งภาคเรียน
              </button>
            </div>

            <div className="inline-flex w-full rounded-2xl border border-emerald-100 bg-emerald-50 p-1 sm:w-auto">
              {(["1", "2"] as const).map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => setSettings({ ...settings, term })}
                  className={`min-w-0 flex-1 whitespace-nowrap rounded-xl px-1 sm:px-4 py-2 text-xs min-[400px]:text-sm font-bold transition-all sm:flex-none ${
                    settings.term === term
                      ? "nav-3d-active text-emerald-800"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  ภาคเรียนที่ {term}
                </button>
              ))}
              <label className="btn-3d ml-1 flex shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-2 py-1.5 text-white sm:px-3">
                <span className="whitespace-nowrap px-0.5 text-xs font-bold leading-6 opacity-95"><span className="sm:hidden">ปี</span><span className="hidden sm:inline">ปีการศึกษา</span></span>
                <select
                  aria-label="ปีการศึกษา"
                  value={settings.year}
                  onChange={(event) => {
                    if (event.target.value === "__add__") addNextAcademicYear();
                    else setSettings({ ...settings, year: event.target.value });
                  }}
                  className="w-[4.25rem] min-w-0 appearance-none rounded-md bg-white/95 bg-[length:0.7rem] bg-[right_0.25rem_center] bg-no-repeat py-0.5 pl-1.5 pr-3.5 text-left text-sm font-extrabold text-emerald-800 outline-none focus:ring-2 focus:ring-emerald-200"
                  style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23047857' stroke-width='1.6'/%3E%3C/svg%3E\")" }}
                >
                  {academicYearOptions.map((y) => (
                    <option key={y} value={String(y)}>
                      {y}
                    </option>
                  ))}
                  <option value="__add__">＋ เพิ่มปี {Math.max(...academicYearOptions) + 1}</option>
                </select>
              </label>
            </div>

            {reportMode === "weekly" && (
              <select
                aria-label="สัปดาห์ที่แสดง"
                value={selectedReportWeek}
                onChange={(e) => setSelectedReportWeek(parseInt(e.target.value))}
                className="w-full min-w-0 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-[13px] font-bold text-emerald-800 outline-none focus:ring-2 focus:ring-emerald-500 sm:ml-auto sm:w-auto sm:text-sm sm:max-w-[320px]"
              >
                {availableWeeks.map((week) => {
                  const dates = getWeekDatesForWeek(week);
                  return (
                    <option key={week} value={week}>
                      {week === currentAcademicWeek ? "● " : ""}สัปดาห์ที่ {week} · {formatThaiDateCompact(dates[0])} – {formatThaiDateCompact(dates[4])}
                      
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          <details className="group rounded-xl border border-slate-200 bg-slate-50">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-bold text-slate-700 [&::-webkit-details-marker]:hidden">
              <span>ตั้งค่ารายงาน</span>
              <span className="flex items-center gap-2 text-xs font-medium text-slate-500">
                {syncState === "saving"
                  ? "กำลังบันทึก..."
                  : syncState === "saved"
                    ? "บันทึกในระบบแล้ว"
                    : syncState === "error"
                      ? "ยังไม่ได้ซิงก์"
                      : `ภาคเรียน ${settings.term}/${settings.year}`}
                <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
              </span>
            </summary>
            <div className="space-y-4 border-t border-slate-200 p-4">
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-emerald-100 bg-emerald-50">
                  {schoolLogo ? (
                    <img src={schoolLogo} alt="ตัวอย่างตราโรงเรียน" className="h-full w-full object-contain p-1" />
                  ) : (
                    <Camera className="h-5 w-5 text-emerald-600" />
                  )}
                </div>
                <p className="min-w-0 flex-1 text-sm font-bold leading-tight text-slate-800">ตราโรงเรียน</p>
                <div className="flex gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-700">
                    <Upload className="h-4 w-4" />
                    {schoolLogo ? "เปลี่ยน" : "ใส่รูป"}
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={handleReportLogoUpload} />
                  </label>
                  {schoolLogo && (
                    <button
                      type="button"
                      onClick={() => setSchoolLogo("")}
                      aria-label="ลบรูป"
                      className="inline-flex items-center rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-red-700 transition hover:bg-red-100"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 md:grid-cols-3">
                {([
                  ["ประธานนักเรียน", "president"],
                  ["ครูกิจการนักเรียน", "teacher"],
                  ["ผู้อำนวยการโรงเรียน", "director"],
                ] as const).map(([label, key]) => (
                  <label key={key}>
                    <span className="mb-1 block text-xs font-semibold text-slate-500">{label}</span>
                    <input
                      type="text"
                      placeholder="ชื่อ-นามสกุล"
                      value={settings[key]}
                      onChange={(e) => setSettings({ ...settings, [key]: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                    />
                  </label>
                ))}
              </div>
            </div>
          </details>

          {reportMode === "weekly" && (
            <p className="flex items-center gap-2 px-1 text-xs font-semibold text-blue-700"><span className="sr-only">● = สัปดาห์ปัจจุบัน</span>
              <TableProperties className="h-4 w-4 shrink-0" /> แตะช่องในตารางเพื่อแก้คะแนน (0–3)
            </p>
          )}
        </div>
      </div>

      {/* 🚀 Wrapper ชั้นนอก ลบเงาและกรอบออกตอนพิมพ์ เพื่อป้องกันขอบล้นใน PDF */}
      <div ref={paperWrapRef} className="w-full overflow-x-auto print-reset bg-slate-100 py-3 px-1.5 sm:py-5 sm:px-3 md:p-8 rounded-xl print:bg-transparent print:p-0 border border-slate-300 print:border-none">
        {/* 🚀 ล็อกกล่องกระดาษไว้ที่ w-full ให้มันหด-ขยายตัวตาม A4 อัตโนมัติ */}
<div style={{ width: 794 * paperZoom, height: paperH ? paperH * paperZoom : undefined }} className="paper-scale-outer mx-auto">
<div ref={paperInnerRef} style={{ width: 794, transform: `scale(${paperZoom})`, transformOrigin: "top left" }} className="paper-scale-inner bg-white shadow-lg print:shadow-none border border-slate-300 print:border-none print-reset">
          <div
            id="printable-area"
            className="font-sarabun text-[16pt] text-black leading-normal w-full p-8 print:p-0 box-border bg-white print-reset"
          >
            <div
              className={`text-center ${
                reportMode === "semester" ? "mb-2" : "mb-6"
              }`}
            >
              {schoolLogo && (
                <img
                  src={schoolLogo}
                  alt="ตราโรงเรียน"
                  className={`mx-auto object-contain ${
                    reportMode === "semester"
                      ? "h-[48px] mb-1"
                      : "h-[90px] mb-3"
                  }`}
                />
              )}
              {reportMode === "weekly" ? (
                <>
                  <h1 className="text-[22pt] font-bold leading-tight">
                    ตารางบันทึกการปฏิบัติงาน
                    <br />
                    ทำความสะอาดเขตพื้นที่รับผิดชอบ
                  </h1>
                  <h2 className="text-[20pt] font-bold mt-1">
                    โรงเรียนไตรธารวิทยา
                  </h2>
                  {/* 🚀 เปลี่ยนรูปแบบวันที่ให้ตรงเป๊ะ: ประจำสัปดาห์ที่ X (ระหว่างวันที่ ...) */}
                  <p className="mt-2 text-[16pt] font-semibold py-1">
                    ประจำสัปดาห์ที่ {selectedReportWeek} (ระหว่างวันที่{" "}
                    {formatThaiDateShort(currentWeekDates[0])} –{" "}
                    {formatThaiDateShort(currentWeekDates[4])})
                  </p>
                </>
              ) : (
                <>
                  <h1 className="text-[20pt] font-bold leading-tight">
                    แบบสรุปผลการประเมินรายภาคเรียน
                  </h1>
                  <h2 className="text-[18pt] font-bold leading-tight">
                    โรงเรียนไตรธารวิทยา
                  </h2>
                  <p className="mt-1 text-[16pt]">
                    ประจำภาคเรียนที่ {settings.term} ปีการศึกษา {settings.year}
                  </p>
                </>
              )}
            </div>

            {reportMode === "weekly" && (
              <>
                <div className="mb-6">
                  <table className="formal-report-table w-full border-collapse border border-black text-[16pt]">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-black py-1 px-2 text-center font-bold w-[40%]">
                          <div className="formal-cell-content">
                            รายการ / เขตพื้นที่
                          </div>
                        </th>
                        <th className="border border-black py-1 px-2 text-center font-bold w-[8%]">
                          <div className="formal-cell-content">จ.</div>
                        </th>
                        <th className="border border-black py-1 px-2 text-center font-bold w-[8%]">
                          <div className="formal-cell-content">อ.</div>
                        </th>
                        <th className="border border-black py-1 px-2 text-center font-bold w-[8%]">
                          <div className="formal-cell-content">พ.</div>
                        </th>
                        <th className="border border-black py-1 px-2 text-center font-bold w-[8%]">
                          <div className="formal-cell-content">พฤ.</div>
                        </th>
                        <th className="border border-black py-1 px-2 text-center font-bold w-[8%]">
                          <div className="formal-cell-content">ศ.</div>
                        </th>
                        <th className="border border-black py-1 px-2 text-center font-bold bg-slate-200 w-[12%]">
                          <div className="formal-cell-content">รวม</div>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {ZONES.map((zone) => {
                        let total = 0;
                        let hasData = false;
                        return (
                          <tr key={zone.id} className="h-[44px]">
                            <td className="border border-black px-2 py-1.5 text-center align-middle font-bold">
                              <div className="formal-cell-content">
                                {zone.name} {zone.fullClass}
                              </div>
                            </td>
                            {currentWeekDates.map((date) => {
                              const record = inspections.find(
                                (i) =>
                                  Number(i.zoneId) === zone.id &&
                                  formatDateKey(i.date) === date
                              );
                              const approvedRecord =
                                record?.status === "approved" ? record : null;
                              const score = approvedRecord
                                ? approvedRecord.score
                                : "-";
                              const cellKey = `${zone.id}-${date}`;
                              if (score !== "-") {
                                total += Number(score);
                                hasData = true;
                              }
                              return (
                                <td
                                  key={date}
                                  className={`border border-black px-1 py-1.5 text-center align-middle transition-colors ${
                                    cellKey && savedCell === cellKey
                                      ? "bg-emerald-100"
                                      : record?.status === "pending"
                                      ? "bg-amber-50"
                                      : record?.status === "rejected"
                                      ? "bg-red-50"
                                      : approvedRecord
                                      ? "bg-white"
                                      : "bg-emerald-50"
                                  }`}
                                >
                                  <div className="formal-cell-content">
                                    <span className="print-only hidden">
                                      {score}
                                    </span>
                                    <div className="screen-only relative flex items-center justify-center gap-1">
                                      <select
                                        aria-label={`แก้คะแนน ${zone.name} วันที่ ${date}`}
                                        title={
                                          record
                                            ? "แก้คะแนนและอนุมัติข้อมูล พร้อมอัปเดตปฏิทิน"
                                            : "เพิ่มคะแนนช่องว่าง พร้อมอัปเดตปฏิทิน"
                                        }
                                        value={record ? Number(record.score) : ""}
                                        disabled={savingCell === cellKey}
                                        onChange={(event) =>
                                          handleInlineScoreChange(
                                            record,
                                            zone.id,
                                            date,
                                            event.target.value
                                          )
                                        }
                                        className="w-14 cursor-pointer rounded-lg border border-slate-300 bg-white px-1 py-1 text-center font-sans text-sm font-bold text-slate-800 outline-none hover:border-emerald-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:cursor-wait disabled:opacity-50"
                                      >
                                        {!record && <option value="">–</option>}
                                        {[0, 1, 2, 3].map((value) => (
                                          <option key={value} value={value}>
                                            {value}
                                          </option>
                                        ))}
                                      </select>
                                      {savingCell === cellKey && (
                                        <Save className="h-3.5 w-3.5 animate-pulse text-amber-600" />
                                      )}
                                      {savedCell === cellKey && (
                                        <CheckCircle className="h-3.5 w-3.5 text-emerald-600" />
                                      )}
                                    </div>
                                  </div>
                                </td>
                              );
                            })}
                            <td className="border border-black py-1.5 px-2 text-center font-bold">
                              <div className="formal-cell-content">
                                {hasData ? total : "-"}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div
                  style={{ pageBreakInside: "avoid" }}
                  className="avoid-break mt-10 w-full flex justify-between gap-4 text-center"
                >
                  <div className="flex flex-col items-center flex-1">
                    <div className="mb-4">
                      ลงชื่อ ..........................................
                    </div>
                    <div className="mb-1">
                      (
                      {settings.president
                        ? ` ${settings.president} `
                        : "........................................"}
                      )
                    </div>
                    <div className="text-[16pt] font-bold mt-1">
                      ประธานนักเรียน
                    </div>
                  </div>
                  <div className="flex flex-col items-center flex-1">
                    <div className="mb-4">
                      ลงชื่อ ..........................................
                    </div>
                    <div className="mb-1">
                      (
                      {settings.teacher
                        ? ` ${settings.teacher} `
                        : "........................................"}
                      )
                    </div>
                    <div className="text-[16pt] font-bold mt-1">
                      ครูกิจการและพัฒนานักเรียน
                    </div>
                  </div>
                  <div className="flex flex-col items-center flex-1">
                    <div className="mb-4">
                      {splitRank(settings.director).rank
                        ? `${splitRank(settings.director).rank} ..........................................`
                        : "ลงชื่อ .........................................."}
                    </div>
                    <div className="mb-1">
                      (
                      {splitRank(settings.director).name
                        ? ` ${splitRank(settings.director).name} `
                        : "........................................"}
                      )
                    </div>
                    <div className="text-[16pt] font-bold mt-1">
                      ผู้อำนวยการโรงเรียนไตรธารวิทยา
                    </div>
                  </div>
                </div>

                <div
                  className="page-break-before mt-12 pt-4"
                  style={{ pageBreakBefore: "always" }}
                >
                  <h2 className="text-[18pt] font-bold pb-2 mb-4">
                    ภาคผนวก: ภาพถ่ายหลักฐานประกอบการตรวจ (สัปดาห์ที่{" "}
                    {selectedReportWeek})
                  </h2>
                  <div className="space-y-4">
                    {weeklyReportData.length === 0 ? (
                      <p className="text-center py-6">
                        ไม่มีข้อมูลรูปภาพในสัปดาห์นี้
                      </p>
                    ) : null}
                    {weeklyReportData.map((item) => {
                      const zone = ZONES.find(
                        (z) => z.id === Number(item.zoneId)
                      );
                      return (
                        <div
                          key={item.id}
                          style={{ pageBreakInside: "avoid" }}
                          className="photo-record mb-2"
                          data-zone={Number(item.zoneId)}
                          data-score={Number(item.score)}
                          data-date={item.date}
                        >
                          <div className="flex justify-between pb-1 mb-1 font-bold text-[15pt]">
                            <span>
                              {zone ? `${zone.name} - ${zone.class}` : ""}{" "}
                              (วันที่: {formatThaiDateShort(item.date)})
                            </span>
                            <span>
                              คะแนน: {item.score}/3{" "}
                              {item.notes && (
                                <span className="font-normal text-slate-700">
                                  | หมายเหตุ: {item.notes}
                                </span>
                              )}
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            {item.images &&
                              item.images.map((img, idx) => (
                                <div key={idx} className="text-center">
                                  <img
                                    src={img}
                                    data-src={img}
                                    alt="Evidence"
                                    className="w-full h-[140px] object-cover rounded-md border border-slate-300"
                                    onError={(e) => {
                                      e.currentTarget.src =
                                        MISSING_IMAGE_PLACEHOLDER;
                                    }}
                                  />
                                </div>
                              ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {reportMode === "semester" && (
              <div className="mb-4">
                <div>
                  <table className="formal-report-table compact-report-table w-full border-collapse border border-black text-[13pt] print:text-[12pt] leading-tight">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-black py-0.5 px-1 text-center font-bold w-[10%]">
                          <div className="formal-cell-content">สัปดาห์ที่</div>
                        </th>
                        {ZONES.map((z) => (
                          <th
                            key={z.id}
                            className="border border-black py-0.5 px-1 text-center font-bold w-[10%]"
                          >
                            <div className="formal-cell-content">{z.name}</div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {WEEKS.map((week) => (
                        <tr key={week}>
                          <td className="border border-black py-0.5 px-1 text-center font-bold">
                            <div className="formal-cell-content">{week}</div>
                          </td>
                          {ZONES.map((zone) => {
                            const score = getSemesterScore(week, zone.id);
                            return (
                              <td
                                key={`${week}-${zone.id}`}
                                className="border border-black py-0.5 px-1 text-center"
                              >
                                <div className="formal-cell-content">
                                  {score > 0 ? score : "-"}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                      <tr className="font-bold bg-slate-50">
                        <td className="border border-black py-0 px-1 text-center whitespace-nowrap align-middle">
                          <div className="formal-cell-content">รวมคะแนน</div>
                        </td>
                        {ZONES.map((zone) => (
                          <td
                            key={`t-${zone.id}`}
                            className="border border-black py-0 px-1 text-center"
                          >
                            <div className="formal-cell-content">
                              {getZoneTotalSemester(zone.id)}
                            </div>
                          </td>
                        ))}
                      </tr>
                      {/* 🚀 แถวคิดเป็น % */}
                      <tr className="font-bold bg-slate-50">
                        <td className="border border-black py-0 px-1 text-center whitespace-nowrap align-middle">
                          <div className="formal-cell-content">คิดเป็น %</div>
                        </td>
                        {ZONES.map((zone) => (
                          <td
                            key={`p-${zone.id}`}
                            className="border border-black py-0 px-1 text-center"
                          >
                            <div className="formal-cell-content">{percentLabel(zone.id)}</div>
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="border border-black py-0 px-1 text-center whitespace-nowrap align-middle">
                          <div className="formal-cell-content">วันที่ตรวจ</div>
                        </td>
                        {ZONES.map((zone) => (
                          <td
                            key={`d-${zone.id}`}
                            className="border border-black py-0 px-1 text-center"
                          >
                            <div className="formal-cell-content">{getZoneInspectedDays(zone.id) || "-"}</div>
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div
                  style={{ pageBreakInside: "avoid" }}
                  className="avoid-break mt-3 w-full flex justify-between gap-4"
                >
                  {/* 🚀 กล่องสรุปผล */}
                  <div className="w-[45%] text-[13pt] print:text-[12pt]">
                    {(() => {
                      let ex = 0,
                        gd = 0,
                        fr = 0,
                        im = 0;
                      ZONES.forEach((z) => {
                        const bucket = getZoneGradeBucket(z.id);
                        if (bucket === "excellent") ex++;
                        else if (bucket === "good") gd++;
                        else if (bucket === "fair") fr++;
                        else im++;
                      });
                      const totalRooms = ZONES.length;

                      return (
                        <div className="border border-black px-3 py-2 bg-white">
                          <p className="font-bold mb-1">สรุปผล:</p>
                          <div className="grid grid-cols-[auto_1fr] gap-x-4 mb-1 ml-2">
                            <div>ดีเยี่ยม (80 - 100%)</div>
                            <div>
                              {ex} ห้อง (
                              {totalRooms > 0
                                ? ((ex / totalRooms) * 100)
                                    .toFixed(2)
                                    .replace(/\.00$/, "")
                                : 0}
                              %)
                            </div>

                            <div>ดี (70 - 79%)</div>
                            <div>
                              {gd} ห้อง (
                              {totalRooms > 0
                                ? ((gd / totalRooms) * 100)
                                    .toFixed(2)
                                    .replace(/\.00$/, "")
                                : 0}
                              %)
                            </div>

                            <div>พอใช้ (50 - 69%)</div>
                            <div>
                              {fr} ห้อง (
                              {totalRooms > 0
                                ? ((fr / totalRooms) * 100)
                                    .toFixed(2)
                                    .replace(/\.00$/, "")
                                : 0}
                              %)
                            </div>

                            <div>ปรับปรุง (ต่ำกว่า 50%)</div>
                            <div>
                              {im} ห้อง (
                              {totalRooms > 0
                                ? ((im / totalRooms) * 100)
                                    .toFixed(2)
                                    .replace(/\.00$/, "")
                                : 0}
                              %)
                            </div>
                          </div>
                          <p className="font-bold mt-1">หมายเหตุ :</p>
                          <p className="leading-tight mt-1 ml-2">
                            {SEMESTER_AWARD_NOTE}
                          </p>
                          {lowCoverageNote() && (
                            <p className="leading-tight mt-1 ml-2">{lowCoverageNote()}</p>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="w-[45%] flex flex-col items-center justify-end pb-4">
                    <div className="mb-4 text-[16pt]">
                      ลงชื่อ
                      ...........................................................
                    </div>
                    <div className="mb-1 text-[16pt]">
                      (
                      {settings.headStudentAffairs
                        ? ` ${settings.headStudentAffairs} `
                        : "..........................................................."}
                      )
                    </div>
                    <div className="text-[16pt]">
                      หัวหน้าฝ่ายกิจการและพัฒนานักเรียน / ผู้รับผิดชอบ
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}

function UserManagement({
  credentials,
  setCredentials,
  adminCredential,
  setAdminCredential,
}: UserManagementProps) {
  const [newId, setNewId] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [studentMessage, setStudentMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [currentAdminPassword, setCurrentAdminPassword] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [confirmAdminPassword, setConfirmAdminPassword] = useState("");
  const [adminMessage, setAdminMessage] = useState("");
  const [isSavingAdmin, setIsSavingAdmin] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const handleChangeAdminPassword = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setAdminMessage("");
    if (adminCredential && !currentAdminPassword) {
      setAdminMessage("กรุณากรอกรหัสผ่านแอดมินปัจจุบัน");
      return;
    }
    if (newAdminPassword.length < MIN_ADMIN_PASSWORD_LENGTH) {
      setAdminMessage(
        `รหัสผ่านแอดมินใหม่ต้องมีอย่างน้อย ${MIN_ADMIN_PASSWORD_LENGTH} ตัวอักษร`
      );
      return;
    }
    if (newAdminPassword !== confirmAdminPassword) {
      setAdminMessage("ยืนยันรหัสผ่านแอดมินใหม่ไม่ตรงกัน");
      return;
    }

    setIsSavingAdmin(true);
    try {
      if (
        adminCredential &&
        !(await verifyPassword(currentAdminPassword, adminCredential))
      ) {
        setAdminMessage("รหัสผ่านแอดมินปัจจุบันไม่ถูกต้อง");
        return;
      }
      setAdminCredential(await createPasswordVerifier(newAdminPassword));
      setCurrentAdminPassword("");
      setNewAdminPassword("");
      setConfirmAdminPassword("");
      setAdminMessage(
        adminCredential
          ? "เปลี่ยนรหัสผ่านแอดมินสำเร็จ"
          : "ตั้งรหัสผ่านแอดมินสำเร็จ"
      );
    } catch (saveError) {
      setAdminMessage(
        saveError instanceof Error
          ? saveError.message
          : "ตั้งค่ารหัสผ่านแอดมินไม่สำเร็จ"
      );
    } finally {
      setIsSavingAdmin(false);
    }
  };

  const handleAddUser = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const normalizedId = newId.trim();
    if (!normalizedId || !newPassword)
      return alert("กรุณากรอกข้อมูลให้ครบ");
    if (!COUNCIL_ACCOUNT_IDS.includes(normalizedId))
      return alert("บัญชีต้องอยู่ระหว่าง สภา01 ถึง สภา09");
    if (newPassword.length < 6)
      return alert("รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร");
    const isReplacing = credentials.some((item) => item.id === normalizedId);
    setIsSaving(true);
    try {
      const verifier = await createPasswordVerifier(newPassword);
      setCredentials((current) => {
        const next = [
          ...current.filter((item) => item.id !== normalizedId),
          { id: normalizedId, ...verifier },
        ];
        return next.sort(
          (first, second) =>
            COUNCIL_ACCOUNT_IDS.indexOf(first.id) -
            COUNCIL_ACCOUNT_IDS.indexOf(second.id)
        );
      });
      setNewId("");
      setNewPassword("");
      setStudentMessage(
        isReplacing
          ? "เปลี่ยนรหัสบัญชีและเก็บเฉพาะค่า hash สำเร็จ"
          : "เพิ่มบัญชีและเก็บเฉพาะค่า hash สำเร็จ"
      );
      setTimeout(() => setStudentMessage(""), 2500);
    } catch (saveError) {
      alert(
        saveError instanceof Error
          ? saveError.message
          : "ตั้งค่ารหัสผ่านไม่สำเร็จ"
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm print:hidden md:p-6">
        <button
          type="button"
          onClick={() => setAdminOpen((v) => !v)}
          aria-expanded={adminOpen || !adminCredential}
          className="flex w-full items-center gap-3 text-left"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-50">
            <Key className="h-5 w-5 text-emerald-600" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-bold text-slate-800 md:text-lg">รหัสผ่านแอดมิน</span>
            <span className="block text-xs text-slate-500">
              {adminCredential ? "ตั้งรหัสแล้ว" : `ยังไม่ได้ตั้ง · อย่างน้อย ${MIN_ADMIN_PASSWORD_LENGTH} ตัวอักษร`}
            </span>
          </span>
          <span className="flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600">
            {adminCredential ? "เปลี่ยนรหัส" : "ตั้งรหัส"}
            <ChevronDown className={`h-4 w-4 transition ${adminOpen || !adminCredential ? "rotate-180" : ""}`} />
          </span>
        </button>
        {adminMessage && (
          <p className="mb-5 rounded-2xl border border-amber-100 bg-amber-50/70 px-4 py-3 text-sm font-bold text-amber-800">
            {adminMessage}
          </p>
        )}
        <form
          onSubmit={handleChangeAdminPassword}
          className={`mt-4 gap-3 rounded-2xl bg-slate-50/70 p-4 ring-1 ring-inset ring-slate-100 ${
            adminOpen || !adminCredential ? "grid" : "hidden"
          } ${
            adminCredential
              ? "md:grid-cols-2 xl:grid-cols-4"
              : "md:grid-cols-3"
          }`}
        >
          {adminCredential && (
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600">
                รหัสผ่านปัจจุบัน
              </label>
              <input
                type="password"
                autoComplete="current-password"
                value={currentAdminPassword}
                onChange={(event) =>
                  setCurrentAdminPassword(event.target.value)
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm outline-none transition focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100"
              />
            </div>
          )}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-600">
              รหัสผ่านใหม่
            </label>
            <input
              type="password"
              autoComplete="new-password"
              minLength={MIN_ADMIN_PASSWORD_LENGTH}
              value={newAdminPassword}
              onChange={(event) => setNewAdminPassword(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm outline-none transition focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-600">
              ยืนยันรหัสผ่านใหม่
            </label>
            <input
              type="password"
              autoComplete="new-password"
              minLength={MIN_ADMIN_PASSWORD_LENGTH}
              value={confirmAdminPassword}
              onChange={(event) =>
                setConfirmAdminPassword(event.target.value)
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm outline-none transition focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={isSavingAdmin}
              className="w-full rounded-xl bg-emerald-600 px-6 py-2.5 font-bold text-white shadow-sm transition hover:bg-emerald-700 hover:shadow-md disabled:cursor-wait disabled:opacity-60"
            >
              {isSavingAdmin
                ? "กำลังบันทึก..."
                : adminCredential
                  ? "เปลี่ยนรหัสแอดมิน"
                  : "ตั้งรหัสแอดมิน"}
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm print:hidden md:p-6">
        <div className="mb-3 flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-50">
            <UserPlus className="h-5 w-5 text-emerald-600" />
          </span>
          <h2 className="min-w-0 flex-1 text-base font-bold text-slate-800 md:text-lg">
            บัญชีสภานักเรียน <span className="text-sm font-medium text-slate-500">({credentials.length})</span>
          </h2>
          <button
            type="button"
            onClick={() => setAddOpen((v) => !v)}
            aria-expanded={addOpen}
            className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700"
          >
            {addOpen ? "ปิด" : "+ เพิ่ม/เปลี่ยนรหัส"}
          </button>
        </div>
        {studentMessage && (
          <p className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-bold text-emerald-700">
            {studentMessage}
          </p>
        )}
        <form
          onSubmit={handleAddUser}
          className={`mb-4 items-end gap-3 rounded-2xl bg-slate-50/70 p-4 ring-1 ring-inset ring-slate-100 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] ${addOpen ? "grid" : "hidden"}`}
        >
          <div className="flex-1">
            <label className="mb-1.5 block text-xs font-bold text-slate-600">
              Username
            </label>
            <input
              type="text"
              value={newId}
              onChange={(e) => setNewId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm outline-none transition focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100"
              placeholder="เช่น สภา02"
            />
          </div>
          <div className="flex-1">
            <label className="mb-1.5 block text-xs font-bold text-slate-600">
              Password
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm outline-none transition focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100"
              placeholder="รหัสผ่าน"
            />
          </div>
          <button
            type="submit"
            disabled={isSaving}
            className="rounded-xl bg-emerald-600 px-6 py-2.5 font-bold text-white shadow-sm transition hover:bg-emerald-700 hover:shadow-md disabled:cursor-wait disabled:opacity-60"
          >
            {isSaving ? "กำลังบันทึก..." : "เพิ่ม / เปลี่ยนรหัส"}
          </button>
        </form>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:hidden">
          {credentials.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-1 rounded-xl border border-slate-200 bg-white py-1.5 pl-3 pr-1.5">
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold text-slate-700">{c.id}</span>
                <span className="flex items-center gap-1 text-[11px] text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> ตั้งรหัสแล้ว
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  if (!window.confirm(`ต้องการลบรหัสของบัญชี ${c.id} ใช่หรือไม่?\nบัญชีนี้จะเข้าสู่ระบบไม่ได้จนกว่าจะตั้งรหัสใหม่`)) return;
                  setCredentials((current) => current.filter((user) => user.id !== c.id));
                }}
                aria-label={`ลบบัญชี ${c.id}`}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-red-500 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto rounded-2xl border border-slate-200/80 lg:block">
          <table className="w-full min-w-[560px] bg-white text-left">
            <thead>
              <tr className="bg-slate-50 text-sm text-slate-600">
                <th className="p-3.5">ลำดับ</th>
                <th className="p-3.5">ชื่อบัญชี</th>
                <th className="p-3.5">สถานะรหัส</th>
                <th className="p-3.5 text-center">ลบบัญชี</th>
              </tr>
            </thead>
            <tbody>
              {credentials.map((c, i) => (
                <tr
                  key={c.id}
                  className="border-b border-slate-100 transition last:border-0 hover:bg-slate-50/60"
                >
                  <td className="p-3.5 text-slate-500">{i + 1}</td>
                  <td className="p-3.5 font-bold text-slate-700">{c.id}</td>
                  <td className="p-3.5">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                      ตั้งรหัสแล้ว
                    </span>
                  </td>
                  <td className="p-3.5 text-center">
                    <button
                      onClick={() => {
                        if (
                          !window.confirm(
                            `ต้องการลบรหัสของบัญชี ${c.id} ใช่หรือไม่?\nบัญชีนี้จะเข้าสู่ระบบไม่ได้จนกว่าจะตั้งรหัสใหม่`
                          )
                        )
                          return;
                        setCredentials((current) =>
                          current.filter((user) => user.id !== c.id)
                        );
                      }}
                      aria-label={`ลบบัญชี ${c.id}`}
                      title="ลบรหัสของบัญชีนี้"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-red-500 transition hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
