// =====================================================================
// ระบบตรวจเวร 4+6 โมเดล (ไฟล์เสริม Duty46.gs)
// - ผู้ใช้ใหม่: ครู (รหัสร่วม + เลือกชื่อ) และ ผอ. (รหัสแยก)
// - เช็กชื่อทำเวร (Attendance), ครูเวรกดดูเวร/ประกาศ (DutyCheck),
//   ครูประจำชั้น/ผอ. กดรับทราบ (Acknowledge), วันหยุด (Holidays)
// - ใช้ระบบ session เดิมใน รหัส.gs (getSession_, requireRole_, sha256Hex_ ฯลฯ)
// ต่อเข้ากับ doPost/doGet เดิมด้วย 2 บรรทัด:
//   doPost: const r46 = route46Post_(action, payload); if (r46) return r46;
//   doGet : const g46 = route46Get_(e); if (g46) return g46;
// =====================================================================

const D46_SHEETS = {
  students: { name: 'Students', head: ['StudentID', 'Grade', 'ZoneID', 'Prefix', 'FirstName', 'LastName', 'Active'] },
  teachers: { name: 'Teachers', head: ['TeacherID', 'Name', 'HomeroomGrades', 'DutyDays', 'Role'] },
  holidays: { name: 'Holidays', head: ['Date', 'Name', 'Note'] },
  attendance: { name: 'Attendance', head: ['ID', 'Date', 'ZoneID', 'Present', 'Total', 'AbsentIDs', 'RecordedBy', 'Timestamp'] },
  duty: { name: 'DutyCheck', head: ['ID', 'Date', 'TeacherID', 'Comment', 'Timestamp', 'Type'] },
  ack: { name: 'Acknowledge', head: ['ID', 'WeekStart', 'PersonID', 'Role', 'Grade', 'Timestamp'] },
  insplog: { name: 'InspectionLog', head: ['InspectionID', 'Date', 'ZoneID', 'RecordedBy', 'Verified', 'Timestamp'] },
  tscore: { name: 'TeacherScore', head: ['ID', 'Date', 'ZoneID', 'TeacherID', 'Items', 'Total', 'Note', 'Timestamp'] },
  zones: { name: 'Zones', head: ['ZoneID', 'Grade', 'FullGrade', 'Area', 'Spots', 'Toilet'] },
};
// ค่าเริ่มต้น 9 เขต (ใช้เมื่อแท็บ Zones ยังว่าง) — แอดมินเพิ่ม/ลดเขตได้ในหน้า ตั้งค่า > เขตพื้นที่
const D46_ZONE_GRADES = ['ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3'];
let D46_ZONE_CACHE_ = null;

/** รายการเขตทั้งหมด [{id, grade, fullGrade, area, spots[], toilet}] เรียงตามเลขเขต */
function d46ZoneList_() {
  if (D46_ZONE_CACHE_) return D46_ZONE_CACHE_;
  let list = [];
  try {
    list = d46Rows_('zones')
      .map(function (r) {
        return {
          id: Number(r.ZoneID),
          grade: String(r.Grade || '').trim(),
          fullGrade: String(r.FullGrade || '').trim(),
          area: String(r.Area || '').trim(),
          spots: String(r.Spots || '').split(/\s*[|\n]\s*/).filter(String),
          toilet: String(r.Toilet || '').trim(),
        };
      })
      .filter(function (z) { return z.id >= 1 && Math.floor(z.id) === z.id; })
      .sort(function (a, b) { return a.id - b.id; });
  } catch (err) {
    list = [];
  }
  if (!list.length) {
    list = D46_ZONE_GRADES.map(function (g, i) { return { id: i + 1, grade: g, fullGrade: '', area: '', spots: [], toilet: '' }; });
  }
  D46_ZONE_CACHE_ = list;
  return list;
}

/** เลขเขตสูงสุดที่ใช้ได้ */
function d46ZoneCount_() {
  const list = d46ZoneList_();
  return list.length ? list[list.length - 1].id : 9;
}

function d46ZoneValid_(zoneId) {
  return d46ZoneList_().some(function (z) { return z.id === zoneId; });
}

function d46ZoneGrade_(zoneId) {
  const z = d46ZoneList_().filter(function (x) { return x.id === zoneId; })[0];
  return z ? z.grade : '';
}
const D46_PROP = 'DUTY46_CREDENTIALS_V1';
const D46_TZ = 'Asia/Bangkok';

// ---------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------
function route46Post_(action, data) {
  switch (action) {
    case 'login46': return d46Login_(data);
    case 'get46Data': {
      // รายชื่อนักเรียนต้องมี session จริงเสมอ (ไม่เปิดให้คนนอกดึงได้)
      const s46 = getSession_(data);
      if (!s46) return json_({ status: 'error', code: 'unauthenticated', message: 'กรุณาเข้าสู่ระบบอีกครั้ง' });
      return d46GetData_(data, s46);
    }
    case 'saveAttendance46': return d46Need_(data, ['admin', 'student'], function (s) { return d46SaveAttendance_(data, s); });
    case 'logInspection46': return d46Need_(data, ['admin', 'student'], function (s) { return d46LogInspection_(data, s); });
    case 'saveDuty46': return d46Need_(data, ['admin', 'student', 'teacher', 'director'], function (s) { return d46SaveDuty_(data, s); });
    case 'saveTeacherScore46': return d46Need_(data, ['teacher', 'director', 'admin'], function (s) { return d46SaveTeacherScore_(data, s); });
    case 'deleteTeacherScore46': return d46Need_(data, ['admin'], function (s) { return d46DeleteTeacherScore_(data, s); });
    case 'saveAck46': return d46Need_(data, ['teacher', 'director', 'admin'], function (s) { return d46SaveAck_(data, s); });
    case 'saveTable46': return d46Need_(data, ['admin'], function (s) { return d46SaveTable_(data, s); });
    case 'setPassword46': return d46Need_(data, ['admin'], function (s) { return d46SetPassword_(data, s); });
  }
  return null;
}

function route46Get_(e) {
  const action = e && e.parameter ? String(e.parameter.action || '') : '';
  if (action === 'getHolidays46') {
    return json_({ status: 'success', data: d46Rows_('holidays').map(d46Holiday_) });
  }
  if (action === 'getZones46') {
    // ข้อมูลเขตพื้นที่ (ไม่มีข้อมูลส่วนตัว) ใช้ตั้งค่าหน้าเว็บตอนเปิด — custom = มีการตั้งค่าในแท็บ Zones แล้ว
    const custom = d46Rows_('zones').some(function (r) { return Number(r.ZoneID) >= 1; });
    return json_({ status: 'success', custom: custom, data: d46ZoneList_() });
  }
  if (action === 'getTeacherNames46') {
    // ชื่อครูเท่านั้น (ไม่มีข้อมูลอื่น) ใช้ในหน้าเข้าสู่ระบบ
    const list = d46Rows_('teachers')
      .filter(function (r) { return String(r.Role || 'teacher') === 'teacher' && r.TeacherID; })
      .map(function (r) { return { id: String(r.TeacherID), name: String(r.Name) }; });
    return json_({ status: 'success', data: list });
  }
  return null;
}

// ตรวจสิทธิ์: ครู/ผอ. ต้องมี session เสมอ ส่วนแอดมิน/สภาใช้กติกาเดิม (requireRole_)
function d46Need_(data, roles, fn) {
  const s = getSession_(data);
  if (s && roles.indexOf(s.role) >= 0) return fn(s);
  if (!s && isAuthEnforced_()) {
    return json_({ status: 'error', code: 'unauthenticated', message: 'กรุณาเข้าสู่ระบบอีกครั้ง' });
  }
  if (s) return json_({ status: 'error', code: 'forbidden', message: 'ไม่มีสิทธิ์ทำรายการนี้' });
  // ยังไม่เปิดบังคับล็อกอิน (สภาที่เข้าแบบเดิมในเครื่อง): อนุญาตเฉพาะงานของสภา
  if (roles.indexOf('student') >= 0) return fn({ role: 'student', id: 'local' });
  return json_({ status: 'error', code: 'unauthenticated', message: 'กรุณาเข้าสู่ระบบอีกครั้ง' });
}

// ---------------------------------------------------------------------
// Login ครู / ผอ.
// ---------------------------------------------------------------------
function d46LoadCreds_() {
  try {
    return JSON.parse(PropertiesService.getScriptProperties().getProperty(D46_PROP) || '{}') || {};
  } catch (err) {
    return {};
  }
}

function d46Login_(data) {
  const who = data.who === 'director' ? 'director' : 'teacher';
  const password = String(data.password || '');
  let id = 'D01';
  if (who === 'teacher') {
    id = String(data.teacherId || '').trim();
    const found = d46Rows_('teachers').some(function (r) { return String(r.TeacherID) === id && String(r.Role || 'teacher') === 'teacher'; });
    if (!found) return json_({ status: 'error', message: 'กรุณาเลือกชื่อครู' });
  } else {
    const d = d46Rows_('teachers').filter(function (r) { return String(r.Role) === 'director'; })[0];
    if (d && d.TeacherID) id = String(d.TeacherID);
  }

  const cache = CacheService.getScriptCache();
  const failKey = 'fail46_' + who;
  const failures = Number(cache.get(failKey) || 0);
  if (failures >= MAX_LOGIN_FAILURES) {
    return json_({ status: 'error', code: 'locked', message: 'ใส่รหัสผิดหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่' });
  }
  const record = d46LoadCreds_()[who];
  if (!record) {
    return json_({ status: 'error', code: 'not_configured', message: 'แอดมินยังไม่ได้ตั้งรหัสสำหรับ' + (who === 'director' ? ' ผอ.' : 'ครู') });
  }
  if (!safeEqual_(hashPassword_(record.salt, password), record.hash)) {
    cache.put(failKey, String(failures + 1), LOGIN_LOCK_SECONDS);
    Utilities.sleep(600);
    audit_({}, 'login46', who + ':' + id, 'failed');
    return json_({ status: 'error', message: 'รหัสผ่านไม่ถูกต้อง' });
  }
  cache.remove(failKey);
  const token = Utilities.getUuid() + Utilities.getUuid();
  cache.put('sess_' + sha256Hex_(token), JSON.stringify({ role: who, id: id }), SESSION_TTL_SECONDS);
  audit_({ token: token }, 'login46', who + ':' + id, 'success');
  return json_({ status: 'success', token: token, role: who, id: id, expiresInSeconds: SESSION_TTL_SECONDS });
}

function d46SetPassword_(data) {
  const who = data.who === 'director' ? 'director' : 'teacher';
  const password = String(data.password || '');
  if (password.length < MIN_PASSWORD_LENGTH) {
    return json_({ status: 'error', message: 'รหัสผ่านต้องยาวอย่างน้อย ' + MIN_PASSWORD_LENGTH + ' ตัวอักษร' });
  }
  return withWriteLock_(function () {
    const creds = d46LoadCreds_();
    creds[who] = makeCredential_(password);
    PropertiesService.getScriptProperties().setProperty(D46_PROP, JSON.stringify(creds));
    audit_(data, 'setPassword46', who, 'success');
    return json_({ status: 'success' });
  });
}

// ---------------------------------------------------------------------
// อ่านข้อมูล
// ---------------------------------------------------------------------
function d46GetData_(data, s) {
  const from = d46DateKey_(data.from) || d46DateKey_(new Date(Date.now() - 200 * 86400000));
  const inRange = function (key) { return key && key >= from; };
  const creds = d46LoadCreds_();
  const out = {
    me: { role: s.role, id: s.id },
    teachers: d46Rows_('teachers').filter(function (r) { return r.TeacherID; }).map(function (r) {
      return { id: String(r.TeacherID), name: String(r.Name || ''), homeroom: d46List_(r.HomeroomGrades), dutyDays: d46List_(r.DutyDays), role: String(r.Role || 'teacher') };
    }),
    holidays: d46Rows_('holidays').map(d46Holiday_).filter(function (h) { return h.date; }),
    attendance: d46Rows_('attendance').map(function (r) {
      return { date: d46DateKey_(r.Date), zoneId: Number(r.ZoneID), present: Number(r.Present) || 0, total: Number(r.Total) || 0, absentIds: d46List_(r.AbsentIDs), by: String(r.RecordedBy || '') };
    }).filter(function (r) { return inRange(r.date); }),
    duty: d46Rows_('duty').map(function (r) {
      return { date: d46DateKey_(r.Date), teacherId: String(r.TeacherID || ''), comment: String(r.Comment || ''), type: String(r.Type || 'duty') };
    }).filter(function (r) { return inRange(r.date); }),
    ack: d46Rows_('ack').map(function (r) {
      return { weekStart: d46DateKey_(r.WeekStart), personId: String(r.PersonID || ''), role: String(r.Role || ''), grade: String(r.Grade || '') };
    }).filter(function (r) { return inRange(r.weekStart); }),
    teacherScores: d46Rows_('tscore').map(function (r) {
      const items = d46List_(r.Items).map(Number);
      return { date: d46DateKey_(r.Date), zoneId: Number(r.ZoneID), teacherId: String(r.TeacherID || ''), items: items, total: Number(r.Total) || 0, note: String(r.Note || '') };
    }).filter(function (r) { return inRange(r.date) && r.zoneId >= 1; }),
  };
  if (s.role !== 'director') {
    out.students = d46Rows_('students').filter(function (r) { return r.StudentID; }).map(function (r) {
      return { id: String(r.StudentID), grade: String(r.Grade || ''), zoneId: Number(r.ZoneID), prefix: String(r.Prefix || ''), first: String(r.FirstName || ''), last: String(r.LastName || ''), active: String(r.Active).toUpperCase() !== 'FALSE' && String(r.Active) !== '0' };
    });
  }
  if (s.role === 'admin') {
    out.passwordSet = { teacher: !!creds.teacher, director: !!creds.director };
    out.inspLog = d46Rows_('insplog').map(function (r) {
      return { id: String(r.InspectionID || ''), date: d46DateKey_(r.Date), zoneId: Number(r.ZoneID), by: String(r.RecordedBy || ''), verified: String(r.Verified) === 'yes' };
    }).filter(function (r) { return r.id && r.date; });
  }
  return json_({ status: 'success', data: out });
}

// ---------------------------------------------------------------------
// บันทึก
// ---------------------------------------------------------------------
function d46SaveAttendance_(data, s) {
  const date = d46DateKey_(data.date);
  const zoneId = Number(data.zoneId);
  if (!date || !d46ZoneValid_(zoneId)) return json_({ status: 'error', message: 'ข้อมูลวันหรือเขตไม่ถูกต้อง' });
  const absent = (Array.isArray(data.absentIds) ? data.absentIds : []).map(String).slice(0, 60);
  const total = Math.max(0, Math.min(200, Number(data.total) || 0));
  const present = Math.max(0, total - absent.length);
  return withWriteLock_(function () {
    d46Upsert_('attendance', function (r) { return d46DateKey_(r.Date) === date && Number(r.ZoneID) === zoneId; },
      [date + '_' + zoneId, date, zoneId, present, total, absent.join(','), d46Who_(data, s).by, new Date()]);
    return json_({ status: 'success' });
  });
}

// ผู้บันทึก: ถ้าเข้าระบบผ่านเซิร์ฟเวอร์ใช้บัญชีจาก session (เชื่อถือได้)
// ถ้าเข้าแบบเดิมในเครื่อง (ยังไม่บังคับล็อกอิน) ใช้รหัสบัญชีที่หน้าเว็บส่งมา แล้วทำเครื่องหมายว่าไม่ได้ยืนยัน
function d46Who_(data, s) {
  if (s && s.id && s.id !== 'local') return { by: String(s.id), verified: 'yes' };
  const claimed = safeCell_(String(data.councilId || '').trim().slice(0, 30));
  return { by: claimed || 'local', verified: 'no' };
}

function d46LogInspection_(data, s) {
  const id = String(data.inspectionId || '').slice(0, 40);
  const date = d46DateKey_(data.date);
  const zoneId = Number(data.zoneId);
  if (!id || !date || !d46ZoneValid_(zoneId)) return json_({ status: 'error', message: 'ข้อมูลไม่ครบ' });
  const who = d46Who_(data, s);
  return withWriteLock_(function () {
    d46Upsert_('insplog', function (r) { return String(r.InspectionID) === id; },
      [id, date, zoneId, who.by, who.verified, new Date()]);
    return json_({ status: 'success' });
  });
}

function d46SaveDuty_(data, s) {
  const date = d46DateKey_(data.date) || d46DateKey_(new Date());
  const type = ['duty', 'walk', 'announce'].indexOf(data.type) >= 0 ? data.type : 'duty';
  if (type === 'announce' && ['student', 'admin', 'director', 'teacher'].indexOf(s.role) < 0) return json_({ status: 'error', message: 'ไม่มีสิทธิ์' });
  if (type !== 'announce' && s.role === 'student') return json_({ status: 'error', code: 'forbidden', message: 'ไม่มีสิทธิ์ทำรายการนี้' });
  const person = String(s.id || s.role);
  const comment = safeCell_(String(data.comment || '').slice(0, 300));
  return withWriteLock_(function () {
    d46Upsert_('duty', function (r) {
      return d46DateKey_(r.Date) === date && String(r.Type || 'duty') === type && (type === 'announce' || String(r.TeacherID) === person);
    }, [date + '_' + type + '_' + person, date, person, comment, new Date(), type]);
    return json_({ status: 'success' });
  });
}

// ครูประเมินเขตเวร 4 ข้อ ข้อละ 0-2 คะแนน (1 คน ต่อ 1 เขต ต่อ 1 วัน บันทึกซ้ำ = แก้ไข)
function d46SaveTeacherScore_(data, s) {
  const today = d46DateKey_(new Date());
  const date = d46DateKey_(data.date) || today;
  const earliest = d46DateKey_(new Date(Date.now() - 7 * 86400000));
  // แอดมินแก้คะแนนแทนครูได้ (กรณีครูกดผิด) ย้อนหลังได้ไม่จำกัด
  const adminFix = s.role === 'admin' && data.forTeacherId;
  if (date > today || (!adminFix && date < earliest)) return json_({ status: 'error', message: 'ให้คะแนนย้อนหลังได้ไม่เกิน 7 วัน' });
  const zoneId = Number(data.zoneId);
  if (!d46ZoneValid_(zoneId)) return json_({ status: 'error', message: 'กรุณาเลือกเขต' });
  const raw = Array.isArray(data.items) ? data.items : [];
  if (raw.length !== 4) return json_({ status: 'error', message: 'กรุณาให้คะแนนให้ครบทุกข้อ' });
  const items = raw.map(function (v) { return Math.max(0, Math.min(2, Math.round(Number(v) || 0))); });
  const person = adminFix ? String(data.forTeacherId) : String(s.id || s.role);
  if (s.role === 'teacher') {
    const me = d46Rows_('teachers').filter(function (r) { return String(r.TeacherID) === person; })[0];
    if (me && d46List_(me.HomeroomGrades).indexOf(d46ZoneGrade_(zoneId)) >= 0) {
      return json_({ status: 'error', message: 'เขตนี้เป็นห้องที่ครูเป็นครูประจำชั้น ขอให้ครูท่านอื่นประเมินเพื่อความยุติธรรม' });
    }
  }
  const total = items.reduce(function (a, b) { return a + b; }, 0);
  const note = safeCell_(String(data.note || '').slice(0, 200));
  return withWriteLock_(function () {
    d46Upsert_('tscore', function (r) {
      return d46DateKey_(r.Date) === date && Number(r.ZoneID) === zoneId && String(r.TeacherID) === person;
    }, [date + '_' + zoneId + '_' + person, date, zoneId, person, items.join(' '), total, note, new Date()]);
    return json_({ status: 'success' });
  });
}

// แอดมินลบคะแนนที่ครูให้ (ระบุ วันที่ + เขต + รหัสครู)
function d46DeleteTeacherScore_(data, s) {
  const date = d46DateKey_(data.date);
  const zoneId = Number(data.zoneId);
  const person = String(data.teacherId || '');
  if (!date || !zoneId || !person) return json_({ status: 'error', message: 'ข้อมูลไม่ครบ' });
  return withWriteLock_(function () {
    const sh = d46Sheet_('tscore');
    const rows = d46Rows_('tscore');
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i];
      if (d46DateKey_(r.Date) === date && Number(r.ZoneID) === zoneId && String(r.TeacherID) === person) {
        sh.deleteRow(i + 2);
        audit_(data, 'deleteTeacherScore46', date + '_' + zoneId + '_' + person, 'success');
        return json_({ status: 'success' });
      }
    }
    return json_({ status: 'error', message: 'ไม่พบคะแนนนี้' });
  });
}

function d46SaveAck_(data, s) {
  const week = d46DateKey_(data.weekStart);
  if (!week) return json_({ status: 'error', message: 'สัปดาห์ไม่ถูกต้อง' });
  const grade = String(data.grade || '').slice(0, 10);
  const person = String(s.id || s.role);
  return withWriteLock_(function () {
    d46Upsert_('ack', function (r) {
      return d46DateKey_(r.WeekStart) === week && String(r.PersonID) === person && String(r.Grade || '') === grade;
    }, [week + '_' + person + '_' + grade, week, person, s.role, grade, new Date()]);
    return json_({ status: 'success' });
  });
}

// แอดมินแก้ตารางรายชื่อ/ครู/วันหยุด ทั้งตาราง
function d46SaveTable_(data) {
  const key = ['students', 'teachers', 'holidays', 'zones'].indexOf(data.table) >= 0 ? data.table : '';
  if (!key) return json_({ status: 'error', message: 'ไม่รู้จักตาราง' });
  const rows = Array.isArray(data.rows) ? data.rows.slice(0, 500) : [];
  const def = D46_SHEETS[key];
  const values = rows.map(function (row) {
    return def.head.map(function (h) {
      const v = row && row[h] !== undefined ? row[h] : '';
      return safeCell_(String(v).slice(0, key === 'zones' ? 500 : 120));
    });
  });
  return withWriteLock_(function () {
    const sh = d46Sheet_(key);
    if (sh.getMaxColumns() < def.head.length) sh.insertColumnsAfter(sh.getMaxColumns(), def.head.length - sh.getMaxColumns());
    if (sh.getMaxRows() < values.length + 1) sh.insertRowsAfter(sh.getMaxRows(), values.length + 1 - sh.getMaxRows());
    const last = sh.getLastRow();
    if (last > 1) sh.getRange(2, 1, last - 1, Math.max(sh.getLastColumn(), def.head.length)).clearContent();
    sh.getRange(1, 1, 1, def.head.length).setValues([def.head]);
    if (values.length) {
      sh.getRange(2, 1, values.length, def.head.length).setNumberFormat('@').setValues(values);
    }
    audit_(data, 'saveTable46', key, 'success');
    return json_({ status: 'success', count: values.length });
  });
}

// ---------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------
function d46Sheet_(key) {
  const def = D46_SHEETS[key];
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(def.name);
  if (!sh) {
    sh = ss.insertSheet(def.name);
    sh.getRange(1, 1, 1, def.head.length).setValues([def.head]);
  }
  return sh;
}

function d46Rows_(key) {
  const sh = d46Sheet_(key);
  const values = sh.getDataRange().getValues();
  if (values.length < 2) return [];
  const head = values[0].map(String);
  return values.slice(1).map(function (row) {
    const o = {};
    head.forEach(function (h, i) { o[h] = row[i]; });
    return o;
  });
}

function d46Upsert_(key, match, rowValues) {
  const sh = d46Sheet_(key);
  const head = D46_SHEETS[key].head;
  const rows = d46Rows_(key);
  for (let i = 0; i < rows.length; i++) {
    if (match(rows[i])) {
      sh.getRange(i + 2, 1, 1, head.length).setValues([rowValues]);
      return;
    }
  }
  sh.appendRow(rowValues);
}

function d46DateKey_(v) {
  if (!v) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') {
    return isNaN(v.getTime()) ? '' : Utilities.formatDate(v, D46_TZ, 'yyyy-MM-dd');
  }
  const m = String(v).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[1] + '-' + m[2] + '-' + m[3] : '';
}

function d46List_(v) {
  return String(v || '').split(/[,\s]+/).map(function (x) { return x.trim(); }).filter(String);
}

function d46Holiday_(r) {
  return { date: d46DateKey_(r.Date), name: String(r.Name || ''), note: String(r.Note || '') };
}
