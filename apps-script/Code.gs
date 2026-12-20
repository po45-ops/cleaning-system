// ============================================================================
// ระบบตรวจเวรทำความสะอาด - โรงเรียนไตรธารวิทยา  (Code.gs v2)
// - ตรวจสอบข้อมูลที่ส่งเข้ามาทุกช่อง (วันที่ เขต คะแนน สถานะ รูปภาพ)
// - กันสูตรแทรกใน Google Sheets, ล็อกการเขียนพร้อมกัน, บันทึก AuditLog
// - ระบบล็อกอินฝั่งเซิร์ฟเวอร์ (เปิดใช้ทีหลังได้ ค่าเริ่มต้น "ยังไม่บังคับ")
// ============================================================================

const FOLDER_ID = ''; // ใส่ ID โฟลเดอร์รูป หรือปล่อยว่างให้ระบบสร้างโฟลเดอร์ให้เอง
const SHEET_NAME = 'Inspections';
const AUDIT_SHEET_NAME = 'AuditLog';

const STATUSES = ['pending', 'approved', 'rejected'];
const MAX_IMAGES = 3;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_NOTES_LENGTH = 1000;
const IMAGE_EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

const SESSION_TTL_SECONDS = 6 * 60 * 60; // CacheService เก็บได้สูงสุด 6 ชั่วโมง
const MAX_LOGIN_FAILURES = 5;
const LOGIN_LOCK_SECONDS = 15 * 60;
const HASH_ROUNDS = 300;
const PROP_CREDENTIALS = 'AUTH_CREDENTIALS_V1';
const PROP_ENFORCED = 'AUTH_ENFORCED';
const MIN_PASSWORD_LENGTH = 6;
const COUNCIL_ACCOUNT_PATTERN = /^สภา\d{2}$/;

// โฟลเดอร์เก็บรูปหลักฐาน: ใช้ FOLDER_ID หรือค่าในตั้งค่าสคริปต์ CLEANING_IMAGE_FOLDER_ID
// ถ้าเปิดไม่ได้ (เช่น โรงเรียนอื่นทำสำเนาไป) จะสร้างโฟลเดอร์ใหม่ใน Drive ของผู้ติดตั้งให้อัตโนมัติ
function getImageFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('CLEANING_IMAGE_FOLDER_ID') || FOLDER_ID;
  if (id) {
    try {
      return DriveApp.getFolderById(id);
    } catch (err) {
      // เปิดโฟลเดอร์เดิมไม่ได้ -> สร้างใหม่ด้านล่าง
    }
  }
  const folder = DriveApp.createFolder('รูปหลักฐานตรวจเวร');
  props.setProperty('CLEANING_IMAGE_FOLDER_ID', folder.getId());
  return folder;
}

function setupAuth() {
  getImageFolder_();
  SpreadsheetApp.getActiveSpreadsheet();
}

// ---------------------------------------------------------------------------
// doPost / doGet
// ---------------------------------------------------------------------------

function doPost(e) {
  let payload = null;
  try {
    payload = JSON.parse(e.postData.contents);
  } catch (error) {
    payload = null;
  }

  // ตารางเวรสภานักเรียน (เขียนผ่าน Messenger helper) ต้องเป็นแอดมินเมื่อเปิดบังคับล็อกอิน
  if (payload && payload.action === 'saveCouncilSchedule') {
    const denied = requireRole_(payload, ['admin']);
    if (denied) return denied;
  }

  const metaWebhookResponse = maybeHandleMetaWebhookPost(e);
  if (metaWebhookResponse) return metaWebhookResponse;

  if (!payload || typeof payload !== 'object') {
    return json_({ status: 'error', message: 'รูปแบบข้อมูลไม่ถูกต้อง' });
  }

  const action = String(payload.action || 'create');

  try {
    const r46 = route46Post_(action, payload);
    if (r46) return r46;

    if (action === 'login') return handleLogin_(payload);
    if (action === 'logout') return handleLogout_(payload);
    if (action === 'setPassword') return handleSetPassword_(payload);
    if (action === 'authStatus') return handleAuthStatus_(payload);
    if (action === 'listCouncilPasswords') return handleListCouncilPasswords_(payload);

    if (action === 'create') return handleCreate_(payload);
    if (action === 'update') return handleUpdate_(payload);
    if (action === 'delete') return handleDelete_(payload);

    return json_({ status: 'error', message: 'ไม่รู้จักคำสั่ง: ' + action });
  } catch (error) {
    console.error(error && error.stack ? error.stack : error);
    return json_({ status: 'error', message: String((error && error.message) || error) });
  }
}

function doGet(e) {
  const metaWebhookResponse = maybeHandleMetaWebhookGet(e);
  if (metaWebhookResponse) return metaWebhookResponse;
  const g46 = route46Get_(e);
  if (g46) return g46;


  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
    if (!sheet) throw new Error('ไม่พบแผ่นงานชื่อ "' + SHEET_NAME + '"');
    const data = sheet.getDataRange().getValues();
    const result = [];
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (row[0]) {
        result.push({
          id: row[0].toString(),
          date: row[1],
          zoneId: Number(row[2]),
          score: Number(row[3]),
          notes: row[4],
          status: row[5],
          images: [row[6], row[7], row[8]].filter(function (img) {
            return img && img !== '';
          }),
        });
      }
    }
    return json_({ status: 'success', data: result });
  } catch (error) {
    return json_({ status: 'error', message: error.toString() });
  }
}

// ---------------------------------------------------------------------------
// Inspection actions
// ---------------------------------------------------------------------------

function handleCreate_(data) {
  const clean = validateInspection_(data, true);
  // นักเรียนส่งได้เฉพาะสถานะ pending ; การบันทึกเป็น approved/rejected ต้องเป็นแอดมิน
  const denied = requireRole_(data, clean.status === 'pending' ? ['admin', 'student'] : ['admin']);
  if (denied) return denied;

  return withWriteLock_(function () {
    const sheet = getInspectionSheet_();
    const imageUrls = ['', '', ''];
    if (clean.images.length > 0) {
      const folder = getImageFolder_();
      clean.images.forEach(function (img, i) {
        const blob = Utilities.newBlob(
          Utilities.base64Decode(img.base64),
          img.mimeType,
          'Zone' + clean.zoneId + '_' + clean.date + '_Pic' + (i + 1) + '.' + IMAGE_EXTENSIONS[img.mimeType]
        );
        const file = folder.createFile(blob);
        imageUrls[i] = 'https://lh3.googleusercontent.com/d/' + file.getId();
      });
    }
    sheet.appendRow([
      clean.id,
      clean.date,
      clean.zoneId,
      clean.score,
      safeCell_(clean.notes),
      clean.status,
      imageUrls[0],
      imageUrls[1],
      imageUrls[2],
    ]);
    audit_(data, 'create', clean.id, 'success');
    return json_({ status: 'success', message: 'บันทึกข้อมูลเรียบร้อย' });
  });
}

function handleUpdate_(data) {
  const denied = requireRole_(data, ['admin']);
  if (denied) return denied;

  const id = String(data.id || '').trim();
  if (!id) return json_({ status: 'error', message: 'ไม่พบ ID' });
  const status = String(data.status || '').trim();
  if (STATUSES.indexOf(status) < 0) {
    return json_({ status: 'error', message: 'สถานะไม่ถูกต้อง: ' + status });
  }
  const score = Number(data.score);
  if (!isFinite(score) || score < 0 || score > 3) {
    return json_({ status: 'error', message: 'คะแนนต้องอยู่ระหว่าง 0-3' });
  }
  const notes = String(data.notes || '');
  if (notes.length > MAX_NOTES_LENGTH) {
    return json_({ status: 'error', message: 'หมายเหตุยาวเกินกำหนด' });
  }

  return withWriteLock_(function () {
    const sheet = getInspectionSheet_();
    const values = sheet.getDataRange().getValues();
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][0]).trim() === id) {
        sheet.getRange(i + 1, 4, 1, 3).setValues([[score, safeCell_(notes), status]]);
        SpreadsheetApp.flush();
        audit_(data, 'update', id, 'success');
        return json_({ status: 'success', message: 'อัปเดตสำเร็จ', id: id, newStatus: status, row: i + 1 });
      }
    }
    return json_({ status: 'error', message: 'ไม่พบรายการ ID: ' + id });
  });
}

function handleDelete_(data) {
  const denied = requireRole_(data, ['admin']);
  if (denied) return denied;

  const id = String(data.id || '').trim();
  if (!id) return json_({ status: 'error', message: 'ไม่พบ ID' });

  return withWriteLock_(function () {
    const sheet = getInspectionSheet_();
    const values = sheet.getDataRange().getValues();
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][0]).trim() === id) {
        sheet.deleteRow(i + 1);
        audit_(data, 'delete', id, 'success');
        return json_({ status: 'success' });
      }
    }
    return json_({ status: 'error', message: 'ไม่พบข้อมูลที่จะลบ' });
  });
}

function validateInspection_(data, withImages) {
  const id = data.id === undefined || data.id === null || data.id === '' ? String(new Date().getTime()) : String(data.id);
  if (!/^[0-9A-Za-z_-]{1,40}$/.test(id)) throw new Error('รหัสรายการไม่ถูกต้อง');

  const date = String(data.date || '').trim().slice(0, 10);
  if (!isValidDateKey_(date)) throw new Error('วันที่ไม่ถูกต้อง');

  const zoneId = Number(data.zoneId);
  if (!d46ZoneValid_(zoneId)) throw new Error('เขตพื้นที่ไม่ถูกต้อง');

  const score = Number(data.score);
  if (!isFinite(score) || score < 0 || score > 3) throw new Error('คะแนนต้องอยู่ระหว่าง 0-3');

  const status = String(data.status || 'pending').trim();
  if (STATUSES.indexOf(status) < 0) throw new Error('สถานะไม่ถูกต้อง');

  const notes = String(data.notes || '');
  if (notes.length > MAX_NOTES_LENGTH) throw new Error('หมายเหตุยาวเกินกำหนด');

  const images = [];
  if (withImages && data.images) {
    if (!Array.isArray(data.images) || data.images.length > MAX_IMAGES) {
      throw new Error('แนบรูปได้ไม่เกิน ' + MAX_IMAGES + ' รูป');
    }
    data.images.forEach(function (raw) {
      if (!raw) return;
      const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+\/]+={0,2})$/.exec(String(raw));
      if (!match) throw new Error('รูปภาพต้องเป็นไฟล์ JPEG, PNG หรือ WebP');
      if (match[2].length * 0.75 > MAX_IMAGE_BYTES) throw new Error('รูปภาพมีขนาดใหญ่เกินกำหนด');
      images.push({ mimeType: match[1], base64: match[2] });
    });
  }
  return { id: id, date: date, zoneId: zoneId, score: score, status: status, notes: notes, images: images };
}

function isValidDateKey_(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return y >= 2020 && y <= 2100 && dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

// กันสูตร (=, +, -, @) ที่ผู้ไม่หวังดีฝังมาใน "หมายเหตุ" ให้ Sheets ประมวลผลเป็นสูตร
function safeCell_(value) {
  const text = String(value === undefined || value === null ? '' : value);
  return /^[=+\-@\t\r]/.test(text) ? "'" + text : text;
}

function getInspectionSheet_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('ไม่พบแผ่นงานชื่อ "' + SHEET_NAME + '"');
  return sheet;
}

function withWriteLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function audit_(data, action, targetId, result) {
  try {
    const session = getSession_(data);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(AUDIT_SHEET_NAME);
    if (!sheet) {
      sheet = ss.insertSheet(AUDIT_SHEET_NAME);
      sheet.appendRow(['เวลา', 'ผู้ใช้', 'บทบาท', 'คำสั่ง', 'รายการ', 'ผล']);
      sheet.setFrozenRows(1);
    }
    sheet.appendRow([
      new Date(),
      session ? session.id : '(ไม่ได้ล็อกอิน)',
      session ? session.role : '-',
      action,
      safeCell_(targetId),
      result,
    ]);
    if (sheet.getLastRow() > 5000) sheet.deleteRows(2, 1000);
  } catch (error) {
    console.error('audit failed: ' + error);
  }
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

// ---------------------------------------------------------------------------
// Server-side authentication
// ---------------------------------------------------------------------------

function isAuthEnforced_() {
  return PropertiesService.getScriptProperties().getProperty(PROP_ENFORCED) === 'true';
}

// คืน null ถ้าอนุญาต, คืนข้อความ error (JSON) ถ้าไม่อนุญาต
function requireRole_(data, roles) {
  if (!isAuthEnforced_()) return null;
  const session = getSession_(data);
  if (!session) return json_({ status: 'error', code: 'unauthenticated', message: 'กรุณาเข้าสู่ระบบอีกครั้ง' });
  if (roles.indexOf(session.role) < 0) {
    return json_({ status: 'error', code: 'forbidden', message: 'ไม่มีสิทธิ์ทำรายการนี้' });
  }
  return null;
}

function getSession_(data) {
  const token = data && typeof data.token === 'string' ? data.token : '';
  if (!/^[0-9a-f-]{64,80}$/.test(token)) return null;
  const raw = CacheService.getScriptCache().get('sess_' + sha256Hex_(token));
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (error) {
    return null;
  }
}

function handleAuthStatus_(data) {
  const creds = loadCredentials_();
  const session = getSession_(data);
  return json_({
    status: 'success',
    enforced: isAuthEnforced_(),
    configured: !!creds.admin,
    session: session ? { role: session.role, id: session.id } : null,
  });
}

function handleLogin_(data) {
  const role = data.role === 'admin' ? 'admin' : 'student';
  const id = role === 'admin' ? 'admin' : String(data.id || '').trim();
  const password = String(data.password || '');
  if (role === 'student' && !COUNCIL_ACCOUNT_PATTERN.test(id)) {
    return json_({ status: 'error', message: 'รหัสประจำตัวหรือรหัสผ่านไม่ถูกต้อง' });
  }

  const cache = CacheService.getScriptCache();
  const failKey = 'fail_' + role + '_' + sha256Hex_(id).slice(0, 16);
  const failures = Number(cache.get(failKey) || 0);
  if (failures >= MAX_LOGIN_FAILURES) {
    return json_({ status: 'error', code: 'locked', message: 'ใส่รหัสผิดหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่' });
  }

  const creds = loadCredentials_();
  const record = role === 'admin' ? creds.admin : creds.students[id];
  if (!record) {
    return json_({ status: 'error', code: 'not_configured', message: 'บัญชีนี้ยังไม่ได้ตั้งรหัสผ่านบนเซิร์ฟเวอร์' });
  }

  if (!safeEqual_(hashPassword_(record.salt, password), record.hash)) {
    cache.put(failKey, String(failures + 1), LOGIN_LOCK_SECONDS);
    Utilities.sleep(600);
    audit_({}, 'login', role + ':' + id, 'failed');
    return json_({ status: 'error', message: 'รหัสประจำตัวหรือรหัสผ่านไม่ถูกต้อง' });
  }

  cache.remove(failKey);
  const token = Utilities.getUuid() + Utilities.getUuid();
  cache.put('sess_' + sha256Hex_(token), JSON.stringify({ role: role, id: id }), SESSION_TTL_SECONDS);
  audit_({ token: token }, 'login', role + ':' + id, 'success');
  return json_({ status: 'success', token: token, role: role, id: id, expiresInSeconds: SESSION_TTL_SECONDS });
}

function handleLogout_(data) {
  if (typeof data.token === 'string') {
    CacheService.getScriptCache().remove('sess_' + sha256Hex_(data.token));
  }
  return json_({ status: 'success' });
}

// แอดมินเปลี่ยนรหัสของตัวเอง (ต้องใส่รหัสเดิม) หรือกำหนดรหัสสภานักเรียน
function handleSetPassword_(data) {
  const creds = loadCredentials_();
  const session = getSession_(data);
  const newPassword = String(data.newPassword || '');
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return json_({ status: 'error', message: 'รหัสผ่านต้องมีอย่างน้อย ' + MIN_PASSWORD_LENGTH + ' ตัวอักษร' });
  }

  // ตั้งรหัสแอดมินครั้งแรกบนเซิร์ฟเวอร์ทำผ่านเมนูใน Google Sheets เท่านั้น
  if (!creds.admin || !session || session.role !== 'admin') {
    return json_({ status: 'error', code: 'forbidden', message: 'ไม่มีสิทธิ์ทำรายการนี้' });
  }

  if (data.role === 'admin') {
    if (!safeEqual_(hashPassword_(creds.admin.salt, String(data.currentPassword || '')), creds.admin.hash)) {
      return json_({ status: 'error', message: 'รหัสผ่านปัจจุบันไม่ถูกต้อง' });
    }
    creds.admin = makeCredential_(newPassword);
  } else {
    const id = String(data.id || '').trim();
    if (!COUNCIL_ACCOUNT_PATTERN.test(id)) {
      return json_({ status: 'error', message: 'บัญชีต้องอยู่ระหว่าง สภา01 ถึง สภา09' });
    }
    creds.students[id] = makeCredential_(newPassword);
    saveCouncilPlain_(id, newPassword);
  }
  saveCredentials_(creds);
  audit_(data, 'setPassword', String(data.role === 'admin' ? 'admin' : data.id), 'success');
  return json_({ status: 'success', message: 'บันทึกรหัสผ่านแล้ว' });
}

// รหัสสภานักเรียนแบบอ่านได้ เก็บใน Script Properties (ไม่อยู่ในชีต) และส่งให้เฉพาะแอดมินที่ล็อกอินแล้วเท่านั้น
const PROP_COUNCIL_PLAIN = 'COUNCIL_PLAIN_PASSWORDS';

function loadCouncilPlain_() {
  const raw = PropertiesService.getScriptProperties().getProperty(PROP_COUNCIL_PLAIN);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (error) {
    return {};
  }
}

function saveCouncilPlain_(id, password) {
  const all = loadCouncilPlain_();
  all[id] = password;
  PropertiesService.getScriptProperties().setProperty(PROP_COUNCIL_PLAIN, JSON.stringify(all));
}

function handleListCouncilPasswords_(data) {
  const session = getSession_(data);
  if (!session || session.role !== 'admin') {
    return json_({ status: 'error', code: 'forbidden', message: 'เฉพาะแอดมินที่เข้าสู่ระบบด้วยรหัสบนเซิร์ฟเวอร์เท่านั้น' });
  }
  audit_(data, 'listCouncilPasswords', 'council', 'success');
  return json_({ status: 'success', passwords: loadCouncilPlain_() });
}

function loadCredentials_() {
  const raw = PropertiesService.getScriptProperties().getProperty(PROP_CREDENTIALS);
  if (!raw) return { admin: null, students: {} };
  try {
    const parsed = JSON.parse(raw);
    return { admin: parsed.admin || null, students: parsed.students || {} };
  } catch (error) {
    return { admin: null, students: {} };
  }
}

function saveCredentials_(creds) {
  PropertiesService.getScriptProperties().setProperty(PROP_CREDENTIALS, JSON.stringify(creds));
}

function makeCredential_(password) {
  const salt = sha256Hex_(Utilities.getUuid() + ':' + new Date().getTime()).slice(0, 32);
  return { salt: salt, hash: hashPassword_(salt, password) };
}

function hashPassword_(salt, password) {
  const saltBytes = Utilities.newBlob(String(salt)).getBytes();
  let bytes = Utilities.newBlob(String(salt) + ':' + String(password)).getBytes();
  for (let i = 0; i < HASH_ROUNDS; i++) {
    bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes.concat(saltBytes));
  }
  return bytesToHex_(bytes);
}

function sha256Hex_(text) {
  return bytesToHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8));
}

function bytesToHex_(bytes) {
  return bytes
    .map(function (b) {
      return ('0' + (b & 0xff).toString(16)).slice(-2);
    })
    .join('');
}

function safeEqual_(a, b) {
  const x = String(a);
  const y = String(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

// ---------------------------------------------------------------------------
// เมนูใน Google Sheets (ใช้ตั้งรหัสผ่านโดยไม่ต้องแก้โค้ด)
// ---------------------------------------------------------------------------

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('ระบบตรวจเวร')
    .addItem('ตั้ง/เปลี่ยนรหัสผ่านแอดมิน', 'menuSetAdminPassword')
    .addItem('ตั้ง/เปลี่ยนรหัสผ่านสภานักเรียน', 'menuSetCouncilPassword')
    .addSeparator()
    .addItem('เปิดการบังคับล็อกอินฝั่งเซิร์ฟเวอร์', 'menuEnableEnforcement')
    .addItem('ปิดการบังคับล็อกอิน (ฉุกเฉิน)', 'menuDisableEnforcement')
    .addItem('ปลดล็อกการล็อกอิน (ใส่ผิดหลายครั้ง)', 'menuClearLocks')
    .addItem('ดูสถานะความปลอดภัย', 'menuShowStatus')
    .addToUi();
}

function menuSetAdminPassword() {
  const ui = SpreadsheetApp.getUi();
  const answer = ui.prompt('ตั้งรหัสผ่านแอดมิน', 'พิมพ์รหัสผ่านใหม่ (อย่างน้อย ' + MIN_PASSWORD_LENGTH + ' ตัวอักษร)', ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return;
  const password = answer.getResponseText();
  if (password.length < MIN_PASSWORD_LENGTH) return ui.alert('รหัสผ่านสั้นเกินไป ไม่ได้บันทึก');
  const creds = loadCredentials_();
  creds.admin = makeCredential_(password);
  saveCredentials_(creds);
  ui.alert('บันทึกรหัสผ่านแอดมินแล้ว');
}

function menuSetCouncilPassword() {
  const ui = SpreadsheetApp.getUi();
  const idAnswer = ui.prompt('บัญชีสภานักเรียน', 'พิมพ์ชื่อบัญชี เช่น สภา01 (สภา01 ถึง สภา09)', ui.ButtonSet.OK_CANCEL);
  if (idAnswer.getSelectedButton() !== ui.Button.OK) return;
  const id = idAnswer.getResponseText().trim();
  if (!COUNCIL_ACCOUNT_PATTERN.test(id)) return ui.alert('ชื่อบัญชีไม่ถูกต้อง');
  const pwAnswer = ui.prompt('รหัสผ่านของ ' + id, 'พิมพ์รหัสผ่านใหม่ (อย่างน้อย ' + MIN_PASSWORD_LENGTH + ' ตัวอักษร)', ui.ButtonSet.OK_CANCEL);
  if (pwAnswer.getSelectedButton() !== ui.Button.OK) return;
  const password = pwAnswer.getResponseText();
  if (password.length < MIN_PASSWORD_LENGTH) return ui.alert('รหัสผ่านสั้นเกินไป ไม่ได้บันทึก');
  const creds = loadCredentials_();
  creds.students[id] = makeCredential_(password);
  saveCredentials_(creds);
  saveCouncilPlain_(id, password);
  ui.alert('บันทึกรหัสผ่านของ ' + id + ' แล้ว');
}

function menuEnableEnforcement() {
  const ui = SpreadsheetApp.getUi();
  const creds = loadCredentials_();
  if (!creds.admin) return ui.alert('ต้องตั้งรหัสผ่านแอดมินก่อน');
  const ok = ui.alert(
    'เปิดการบังคับล็อกอิน',
    'หลังเปิด ต้องใช้หน้าเว็บเวอร์ชันที่รองรับล็อกอินฝั่งเซิร์ฟเวอร์ ไม่เช่นนั้นการบันทึก/อนุมัติ/ลบจะถูกปฏิเสธ ต้องการเปิดหรือไม่?',
    ui.ButtonSet.YES_NO
  );
  if (ok !== ui.Button.YES) return;
  PropertiesService.getScriptProperties().setProperty(PROP_ENFORCED, 'true');
  ui.alert('เปิดการบังคับล็อกอินแล้ว');
}

function menuDisableEnforcement() {
  PropertiesService.getScriptProperties().setProperty(PROP_ENFORCED, 'false');
  SpreadsheetApp.getUi().alert('ปิดการบังคับล็อกอินแล้ว');
}

function menuClearLocks() {
  const cache = CacheService.getScriptCache();
  const keys = [];
  ['admin'].concat([1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return 'สภา0' + n; })).forEach(function (id) {
    keys.push('fail_admin_' + sha256Hex_(id).slice(0, 16));
    keys.push('fail_student_' + sha256Hex_(id).slice(0, 16));
  });
  cache.removeAll(keys);
  SpreadsheetApp.getUi().alert('ปลดล็อกแล้ว');
}

function menuShowStatus() {
  const creds = loadCredentials_();
  const ids = Object.keys(creds.students).sort().join(', ') || '(ยังไม่มี)';
  SpreadsheetApp.getUi().alert(
    'สถานะ: ' + (isAuthEnforced_() ? 'บังคับล็อกอินแล้ว' : 'ยังไม่บังคับ') +
    '\nรหัสแอดมินบนเซิร์ฟเวอร์: ' + (creds.admin ? 'ตั้งแล้ว' : 'ยังไม่ตั้ง') +
    '\nบัญชีสภาที่ตั้งรหัสแล้ว: ' + ids
  );
}
