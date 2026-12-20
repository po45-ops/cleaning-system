import { ZONE_GRADES } from "./zones";
import type { PasswordVerifier } from "./password-utils";

export type StudentCredential = PasswordVerifier & { id: string };

// จำนวนบัญชีสภา = จำนวนเขต (อย่างน้อย 9 บัญชีเหมือนเดิม)
export const COUNCIL_ACCOUNT_IDS = Array.from(
  { length: Math.max(9, ZONE_GRADES.length) },
  (_, index) => `สภา${String(index + 1).padStart(2, "0")}`
);

// บัญชีสภาเริ่มต้น (ไม่มีรหัสในโค้ด) — รหัสจริงเก็บและตรวจที่เซิร์ฟเวอร์เท่านั้น
const DEFAULT_STUDENT_CREDENTIALS: readonly StudentCredential[] = COUNCIL_ACCOUNT_IDS.map((id) => ({
  id,
  salt: "",
  passwordHash: "",
}));

export const getDefaultStudentCredentials = (): StudentCredential[] =>
  DEFAULT_STUDENT_CREDENTIALS.map((credential) => ({ ...credential }));
