import 'dotenv/config';
import express from 'express';
import mysql from 'mysql2/promise';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(PUBLIC_DIR, { recursive: true });

const FILES = {
  exams: path.join(DATA_DIR, 'exams.json'),
  submissions: path.join(DATA_DIR, 'submissions.json'),
  students: path.join(DATA_DIR, 'students.json'),
  adminAccounts: path.join(DATA_DIR, 'admin_accounts.json'),
  settings: path.join(DATA_DIR, 'settings.json'),
  resets: path.join(DATA_DIR, 'resets.json'),
  liveSessions: path.join(DATA_DIR, 'live_sessions.json'),
};

const DEFAULT_DATA = {
  exams: [],
  submissions: [],
  students: [],
  adminAccounts: [],
  settings: { enforceWhitelist: true, isInitialized: false, updatedAt: '' },
  resets: { deletedSubmissionIds: [], resetStudentAttempts: {}, lastUpdatedAt: '' },
  liveSessions: {},
};

const readJson = (filePath, fallback) => {
  try {
    if (!fs.existsSync(filePath)) return structuredClone(fallback);
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return structuredClone(fallback);
    return JSON.parse(raw);
  } catch (err) {
    console.error(`Failed reading ${filePath}:`, err);
    return structuredClone(fallback);
  }
};

const writeJsonAtomic = (filePath, data) => {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
};

// ===================== SSE REALTIME =====================
const sseClients = new Set();

const broadcastChange = (collectionName) => {
  const payload = `data: ${JSON.stringify({ collection: collectionName, ts: Date.now() })}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
};

setInterval(() => {
  for (const res of sseClients) {
    try {
      res.write(': ping\n\n');
    } catch {
      sseClients.delete(res);
    }
  }
}, 25000);

const normalizeExamId = (examId = '') =>
  String(examId).trim().replace('exam-ct-informatika-30', 'exam-ct-inf-x-30');

// ===================== STORAGE ADAPTER =====================
const useMySql = Boolean(
  process.env.MYSQL_HOST && process.env.MYSQL_USER && process.env.MYSQL_DATABASE
);

let pool = null;

const createJsonStore = () => {
  for (const [key, filePath] of Object.entries(FILES)) {
    if (!fs.existsSync(filePath)) {
      writeJsonAtomic(filePath, DEFAULT_DATA[key]);
    }
  }

  return {
    storageName: 'json',
    async init() {},
    async getExams() {
      return readJson(FILES.exams, DEFAULT_DATA.exams);
    },
    async replaceExams(list) {
      writeJsonAtomic(FILES.exams, list);
    },
    async upsertExam(exam) {
      const list = readJson(FILES.exams, DEFAULT_DATA.exams);
      const idx = list.findIndex((e) => e.id === exam.id);
      if (idx >= 0) list[idx] = exam;
      else list.unshift(exam);
      writeJsonAtomic(FILES.exams, list);
    },
    async deleteExam(examId) {
      const list = readJson(FILES.exams, DEFAULT_DATA.exams).filter((e) => e.id !== examId);
      writeJsonAtomic(FILES.exams, list);
    },
    async getSubmissions() {
      return readJson(FILES.submissions, DEFAULT_DATA.submissions);
    },
    async replaceSubmissions(list) {
      writeJsonAtomic(FILES.submissions, list);
    },
    async upsertSubmission(sub) {
      const list = readJson(FILES.submissions, DEFAULT_DATA.submissions);
      const idx = list.findIndex((s) => s.id === sub.id);
      if (idx >= 0) list[idx] = sub;
      else list.unshift(sub);
      writeJsonAtomic(FILES.submissions, list);
    },
    async deleteSubmission(subId) {
      const list = readJson(FILES.submissions, DEFAULT_DATA.submissions).filter((s) => s.id !== subId);
      writeJsonAtomic(FILES.submissions, list);
    },
    async getStudents() {
      return readJson(FILES.students, DEFAULT_DATA.students);
    },
    async replaceStudents(list) {
      writeJsonAtomic(FILES.students, list);
    },
    async upsertStudent(student) {
      const list = readJson(FILES.students, DEFAULT_DATA.students);
      const idx = list.findIndex((s) => s.id === student.id);
      if (idx >= 0) list[idx] = student;
      else list.unshift(student);
      writeJsonAtomic(FILES.students, list);
    },
    async deleteStudent(studentId) {
      const list = readJson(FILES.students, DEFAULT_DATA.students).filter((s) => s.id !== studentId);
      writeJsonAtomic(FILES.students, list);
    },
    async getAdminAccounts() {
      return readJson(FILES.adminAccounts, DEFAULT_DATA.adminAccounts);
    },
    async replaceAdminAccounts(list) {
      writeJsonAtomic(FILES.adminAccounts, list);
    },
    async upsertAdminAccount(account) {
      const list = readJson(FILES.adminAccounts, DEFAULT_DATA.adminAccounts);
      const idx = list.findIndex((a) => a.id === account.id);
      if (idx >= 0) list[idx] = account;
      else list.unshift(account);
      writeJsonAtomic(FILES.adminAccounts, list);
    },
    async deleteAdminAccount(accountId) {
      const list = readJson(FILES.adminAccounts, DEFAULT_DATA.adminAccounts).filter((a) => a.id !== accountId);
      writeJsonAtomic(FILES.adminAccounts, list);
    },
    async getSettings() {
      return readJson(FILES.settings, DEFAULT_DATA.settings);
    },
    async saveSettings(settings) {
      writeJsonAtomic(FILES.settings, settings);
    },
    async getResets() {
      return readJson(FILES.resets, DEFAULT_DATA.resets);
    },
    async saveResets(resets) {
      writeJsonAtomic(FILES.resets, resets);
    },
    async getLiveSessions(examId = '') {
      const map = readJson(FILES.liveSessions, DEFAULT_DATA.liveSessions);
      const all = map && typeof map === 'object' ? Object.values(map) : [];
      return examId ? all.filter((s) => s && s.examId === examId) : all;
    },
    async upsertLiveSession(session) {
      const map = readJson(FILES.liveSessions, DEFAULT_DATA.liveSessions);
      map[session.id] = session;
      writeJsonAtomic(FILES.liveSessions, map);
    },
    async deleteLiveSession(sessionId) {
      const map = readJson(FILES.liveSessions, DEFAULT_DATA.liveSessions);
      if (map[sessionId]) {
        delete map[sessionId];
        writeJsonAtomic(FILES.liveSessions, map);
        return true;
      }
      return false;
    },
    async deleteLiveSessionsByExam(examId = '') {
      const map = readJson(FILES.liveSessions, DEFAULT_DATA.liveSessions);
      let changed = false;
      for (const [k, s] of Object.entries(map)) {
        if (!examId || s?.examId === examId) {
          delete map[k];
          changed = true;
        }
      }
      if (changed) writeJsonAtomic(FILES.liveSessions, map);
      return changed;
    },
    async deleteLiveSessionsByStudents(targets) {
      const map = readJson(FILES.liveSessions, DEFAULT_DATA.liveSessions);
      let changed = false;
      for (const t of targets) {
        const cleanNisn = String(t.studentNisn || '').trim().toLowerCase();
        const cleanExamId = String(t.examId || '').trim();
        const normExamId = normalizeExamId(cleanExamId);
        for (const [k, s] of Object.entries(map)) {
          const sNisn = String(s?.studentNisn || '').trim().toLowerCase();
          const sExam = String(s?.examId || '').trim();
          if (
            sNisn === cleanNisn &&
            (!cleanExamId || sExam === cleanExamId || normalizeExamId(sExam) === normExamId)
          ) {
            delete map[k];
            changed = true;
          }
        }
      }
      if (changed) writeJsonAtomic(FILES.liveSessions, map);
      return changed;
    },
    async getCounts() {
      const exams = readJson(FILES.exams, DEFAULT_DATA.exams);
      const submissions = readJson(FILES.submissions, DEFAULT_DATA.submissions);
      const students = readJson(FILES.students, DEFAULT_DATA.students);
      const adminAccounts = readJson(FILES.adminAccounts, DEFAULT_DATA.adminAccounts);
      const liveSessions = readJson(FILES.liveSessions, DEFAULT_DATA.liveSessions);
      return {
        exams: Array.isArray(exams) ? exams.length : 0,
        submissions: Array.isArray(submissions) ? submissions.length : 0,
        students: Array.isArray(students) ? students.length : 0,
        adminAccounts: Array.isArray(adminAccounts) ? adminAccounts.length : 0,
        liveSessions: liveSessions && typeof liveSessions === 'object' ? Object.keys(liveSessions).length : 0,
      };
    },
  };
};

const createMySqlStore = () => {
  pool = mysql.createPool({
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT) || 3306,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE,
    waitForConnections: true,
    connectionLimit: 20,
    queueLimit: 0,
    charset: 'utf8mb4',
  });

  const parseRows = (rows) =>
    rows
      .map((r) => {
        try {
          return JSON.parse(r.data);
        } catch {
          return null;
        }
      })
      .filter(Boolean);

  const chunkInsert = async (conn, sqlPrefix, rows, mapRow) => {
    const chunkSize = 200;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize).filter((item) => item && item.id);
      if (chunk.length === 0) continue;
      const values = chunk.map(mapRow);
      const placeholders = values.map((v) => `(${v.map(() => '?').join(',')})`).join(',');
      await conn.query(`${sqlPrefix} VALUES ${placeholders}`, values.flat());
    }
  };

  const replaceTable = async (table, sqlPrefix, list, mapRow) => {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query(`DELETE FROM ${table}`);
      if (Array.isArray(list) && list.length > 0) {
        await chunkInsert(conn, sqlPrefix, list, mapRow);
      }
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  };

  const mapExamRow = (e) => [
    String(e.id),
    String(e.title || '').slice(0, 255),
    String(e.subject || '').slice(0, 255),
    String(e.token || '').slice(0, 64),
    e.isActive ? 1 : 0,
    String(e.createdAt || '').slice(0, 64),
    JSON.stringify(e),
  ];

  const mapStudentRow = (s) => [
    String(s.id),
    String(s.nisn || '').slice(0, 64),
    String(s.name || '').slice(0, 255),
    String(s.studentClass || '').slice(0, 64),
    s.isActive === false ? 0 : 1,
    JSON.stringify(s),
  ];

  const mapSubmissionRow = (s) => [
    String(s.id),
    String(s.examId || '').slice(0, 128),
    String(s.studentNisn || '').slice(0, 64),
    String(s.studentName || '').slice(0, 255),
    String(s.studentClass || '').slice(0, 64),
    Number(s.finalScoreScale100 ?? 0),
    String(s.submittedAt || '').slice(0, 64),
    JSON.stringify(s),
  ];

  const mapAdminRow = (a) => [
    String(a.id),
    String(a.username || '').slice(0, 128),
    String(a.name || '').slice(0, 255),
    String(a.role || '').slice(0, 64),
    JSON.stringify(a),
  ];

  const mapLiveRow = (s) => [
    String(s.id),
    String(s.examId || '').slice(0, 128),
    String(s.studentNisn || '').slice(0, 64),
    String(s.studentName || '').slice(0, 255),
    String(s.studentClass || '').slice(0, 64),
    String(s.status || 'active').slice(0, 64),
    JSON.stringify(s),
  ];

  const EXAM_INSERT_PREFIX =
    'INSERT INTO cbt_exams (id, title, subject, token, is_active, created_at, data)';
  const STUDENT_INSERT_PREFIX =
    'INSERT INTO cbt_students (id, nisn, name, student_class, is_active, data)';
  const SUBMISSION_INSERT_PREFIX =
    'INSERT INTO cbt_submissions (id, exam_id, student_nisn, student_name, student_class, final_score, submitted_at, data)';
  const ADMIN_INSERT_PREFIX =
    'INSERT INTO cbt_admin_accounts (id, username, name, role, data)';

  return {
    storageName: 'mysql',
    async init() {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS cbt_exams (
          id VARCHAR(128) NOT NULL PRIMARY KEY,
          title VARCHAR(255) NOT NULL DEFAULT '',
          subject VARCHAR(255) NOT NULL DEFAULT '',
          token VARCHAR(64) NOT NULL DEFAULT '',
          is_active TINYINT(1) NOT NULL DEFAULT 1,
          created_at VARCHAR(64) NOT NULL DEFAULT '',
          data LONGTEXT NOT NULL,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS cbt_students (
          id VARCHAR(128) NOT NULL PRIMARY KEY,
          nisn VARCHAR(64) NOT NULL DEFAULT '',
          name VARCHAR(255) NOT NULL DEFAULT '',
          student_class VARCHAR(64) NOT NULL DEFAULT '',
          is_active TINYINT(1) NOT NULL DEFAULT 1,
          data LONGTEXT NOT NULL,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_nisn (nisn),
          INDEX idx_class (student_class)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS cbt_submissions (
          id VARCHAR(128) NOT NULL PRIMARY KEY,
          exam_id VARCHAR(128) NOT NULL DEFAULT '',
          student_nisn VARCHAR(64) NOT NULL DEFAULT '',
          student_name VARCHAR(255) NOT NULL DEFAULT '',
          student_class VARCHAR(64) NOT NULL DEFAULT '',
          final_score DOUBLE NOT NULL DEFAULT 0,
          submitted_at VARCHAR(64) NOT NULL DEFAULT '',
          data LONGTEXT NOT NULL,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_exam_id (exam_id),
          INDEX idx_student_nisn (student_nisn)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS cbt_admin_accounts (
          id VARCHAR(128) NOT NULL PRIMARY KEY,
          username VARCHAR(128) NOT NULL DEFAULT '',
          name VARCHAR(255) NOT NULL DEFAULT '',
          role VARCHAR(64) NOT NULL DEFAULT '',
          data LONGTEXT NOT NULL,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_username (username)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS cbt_live_sessions (
          id VARCHAR(160) NOT NULL PRIMARY KEY,
          exam_id VARCHAR(128) NOT NULL DEFAULT '',
          student_nisn VARCHAR(64) NOT NULL DEFAULT '',
          student_name VARCHAR(255) NOT NULL DEFAULT '',
          student_class VARCHAR(64) NOT NULL DEFAULT '',
          status VARCHAR(64) NOT NULL DEFAULT 'active',
          data LONGTEXT NOT NULL,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_live_exam_id (exam_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS cbt_kv (
          k VARCHAR(64) NOT NULL PRIMARY KEY,
          data LONGTEXT NOT NULL,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      // One-time auto-migration from existing data/*.json into empty MySQL tables
      const countOf = async (table) => {
        const [rows] = await pool.query(`SELECT COUNT(*) AS cnt FROM ${table}`);
        return Number(rows[0]?.cnt || 0);
      };

      if ((await countOf('cbt_exams')) === 0) {
        const jsonExams = readJson(FILES.exams, []);
        if (Array.isArray(jsonExams) && jsonExams.length > 0) {
          await replaceTable('cbt_exams', EXAM_INSERT_PREFIX, jsonExams, mapExamRow);
          console.log(`Migrated ${jsonExams.length} exams from JSON to MySQL.`);
        }
      }

      if ((await countOf('cbt_students')) === 0) {
        const jsonStudents = readJson(FILES.students, []);
        if (Array.isArray(jsonStudents) && jsonStudents.length > 0) {
          await replaceTable('cbt_students', STUDENT_INSERT_PREFIX, jsonStudents, mapStudentRow);
          console.log(`Migrated ${jsonStudents.length} students from JSON to MySQL.`);
        }
      }

      if ((await countOf('cbt_submissions')) === 0) {
        const jsonSubs = readJson(FILES.submissions, []);
        if (Array.isArray(jsonSubs) && jsonSubs.length > 0) {
          await replaceTable('cbt_submissions', SUBMISSION_INSERT_PREFIX, jsonSubs, mapSubmissionRow);
          console.log(`Migrated ${jsonSubs.length} submissions from JSON to MySQL.`);
        }
      }

      if ((await countOf('cbt_admin_accounts')) === 0) {
        const jsonAccs = readJson(FILES.adminAccounts, []);
        if (Array.isArray(jsonAccs) && jsonAccs.length > 0) {
          await replaceTable('cbt_admin_accounts', ADMIN_INSERT_PREFIX, jsonAccs, mapAdminRow);
          console.log(`Migrated ${jsonAccs.length} admin accounts from JSON to MySQL.`);
        }
      }

      if ((await countOf('cbt_live_sessions')) === 0) {
        const jsonLive = readJson(FILES.liveSessions, {});
        const liveList = jsonLive && typeof jsonLive === 'object' ? Object.values(jsonLive) : [];
        if (liveList.length > 0) {
          await replaceTable(
            'cbt_live_sessions',
            'INSERT INTO cbt_live_sessions (id, exam_id, student_nisn, student_name, student_class, status, data)',
            liveList,
            mapLiveRow
          );
          console.log(`Migrated ${liveList.length} live sessions from JSON to MySQL.`);
        }
      }

      const [kvRows] = await pool.query('SELECT k FROM cbt_kv');
      const kvSet = new Set(kvRows.map((r) => r.k));
      if (!kvSet.has('settings') && fs.existsSync(FILES.settings)) {
        const jsonSettings = readJson(FILES.settings, DEFAULT_DATA.settings);
        await pool.query(
          'INSERT INTO cbt_kv (k, data) VALUES (?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)',
          ['settings', JSON.stringify(jsonSettings)]
        );
      }
      if (!kvSet.has('resets') && fs.existsSync(FILES.resets)) {
        const jsonResets = readJson(FILES.resets, DEFAULT_DATA.resets);
        await pool.query(
          'INSERT INTO cbt_kv (k, data) VALUES (?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)',
          ['resets', JSON.stringify(jsonResets)]
        );
      }
    },

    async getExams() {
      const [rows] = await pool.query('SELECT data FROM cbt_exams');
      return parseRows(rows);
    },
    async replaceExams(list) {
      await replaceTable('cbt_exams', EXAM_INSERT_PREFIX, list, mapExamRow);
    },
    async upsertExam(exam) {
      await pool.query(
        `${EXAM_INSERT_PREFIX} VALUES (?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE title=VALUES(title), subject=VALUES(subject), token=VALUES(token), is_active=VALUES(is_active), created_at=VALUES(created_at), data=VALUES(data)`,
        mapExamRow(exam)
      );
    },
    async deleteExam(examId) {
      await pool.query('DELETE FROM cbt_exams WHERE id = ?', [examId]);
    },

    async getSubmissions() {
      const [rows] = await pool.query('SELECT data FROM cbt_submissions');
      return parseRows(rows);
    },
    async replaceSubmissions(list) {
      await replaceTable('cbt_submissions', SUBMISSION_INSERT_PREFIX, list, mapSubmissionRow);
    },
    async upsertSubmission(sub) {
      await pool.query(
        `${SUBMISSION_INSERT_PREFIX} VALUES (?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE exam_id=VALUES(exam_id), student_nisn=VALUES(student_nisn), student_name=VALUES(student_name), student_class=VALUES(student_class), final_score=VALUES(final_score), submitted_at=VALUES(submitted_at), data=VALUES(data)`,
        mapSubmissionRow(sub)
      );
    },
    async deleteSubmission(subId) {
      await pool.query('DELETE FROM cbt_submissions WHERE id = ?', [subId]);
    },

    async getStudents() {
      const [rows] = await pool.query('SELECT data FROM cbt_students');
      return parseRows(rows);
    },
    async replaceStudents(list) {
      await replaceTable('cbt_students', STUDENT_INSERT_PREFIX, list, mapStudentRow);
    },
    async upsertStudent(student) {
      await pool.query(
        `${STUDENT_INSERT_PREFIX} VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE nisn=VALUES(nisn), name=VALUES(name), student_class=VALUES(student_class), is_active=VALUES(is_active), data=VALUES(data)`,
        mapStudentRow(student)
      );
    },
    async deleteStudent(studentId) {
      await pool.query('DELETE FROM cbt_students WHERE id = ?', [studentId]);
    },

    async getAdminAccounts() {
      const [rows] = await pool.query('SELECT data FROM cbt_admin_accounts');
      return parseRows(rows);
    },
    async replaceAdminAccounts(list) {
      await replaceTable('cbt_admin_accounts', ADMIN_INSERT_PREFIX, list, mapAdminRow);
    },
    async upsertAdminAccount(account) {
      await pool.query(
        `${ADMIN_INSERT_PREFIX} VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE username=VALUES(username), name=VALUES(name), role=VALUES(role), data=VALUES(data)`,
        mapAdminRow(account)
      );
    },
    async deleteAdminAccount(accountId) {
      await pool.query('DELETE FROM cbt_admin_accounts WHERE id = ?', [accountId]);
    },

    async getSettings() {
      const [rows] = await pool.query('SELECT data FROM cbt_kv WHERE k = ?', ['settings']);
      if (rows.length === 0) return structuredClone(DEFAULT_DATA.settings);
      try {
        return JSON.parse(rows[0].data);
      } catch {
        return structuredClone(DEFAULT_DATA.settings);
      }
    },
    async saveSettings(settings) {
      await pool.query(
        'INSERT INTO cbt_kv (k, data) VALUES (?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)',
        ['settings', JSON.stringify(settings)]
      );
    },

    async getResets() {
      const [rows] = await pool.query('SELECT data FROM cbt_kv WHERE k = ?', ['resets']);
      if (rows.length === 0) return structuredClone(DEFAULT_DATA.resets);
      try {
        return JSON.parse(rows[0].data);
      } catch {
        return structuredClone(DEFAULT_DATA.resets);
      }
    },
    async saveResets(resets) {
      await pool.query(
        'INSERT INTO cbt_kv (k, data) VALUES (?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)',
        ['resets', JSON.stringify(resets)]
      );
    },

    async getLiveSessions(examId = '') {
      const [rows] = examId
        ? await pool.query('SELECT data FROM cbt_live_sessions WHERE exam_id = ?', [examId])
        : await pool.query('SELECT data FROM cbt_live_sessions');
      return parseRows(rows);
    },
    async upsertLiveSession(session) {
      await pool.query(
        'INSERT INTO cbt_live_sessions (id, exam_id, student_nisn, student_name, student_class, status, data) VALUES (?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE exam_id=VALUES(exam_id), student_nisn=VALUES(student_nisn), student_name=VALUES(student_name), student_class=VALUES(student_class), status=VALUES(status), data=VALUES(data)',
        mapLiveRow(session)
      );
    },
    async deleteLiveSession(sessionId) {
      const [res] = await pool.query('DELETE FROM cbt_live_sessions WHERE id = ?', [sessionId]);
      return res.affectedRows > 0;
    },
    async deleteLiveSessionsByExam(examId = '') {
      const [res] = examId
        ? await pool.query('DELETE FROM cbt_live_sessions WHERE exam_id = ?', [examId])
        : await pool.query('DELETE FROM cbt_live_sessions');
      return res.affectedRows > 0;
    },
    async deleteLiveSessionsByStudents(targets) {
      let changed = false;
      for (const t of targets) {
        const cleanNisn = String(t.studentNisn || '').trim().toLowerCase();
        const cleanExamId = String(t.examId || '').trim();
        const normExamId = normalizeExamId(cleanExamId);
        if (!cleanNisn) continue;
        const [res] = cleanExamId
          ? await pool.query(
              'DELETE FROM cbt_live_sessions WHERE LOWER(TRIM(student_nisn)) = ? AND (exam_id = ? OR exam_id = ?)',
              [cleanNisn, cleanExamId, normExamId]
            )
          : await pool.query(
              'DELETE FROM cbt_live_sessions WHERE LOWER(TRIM(student_nisn)) = ?',
              [cleanNisn]
            );
        if (res.affectedRows > 0) changed = true;
      }
      return changed;
    },
    async getCounts() {
      const [e] = await pool.query('SELECT COUNT(*) AS cnt FROM cbt_exams');
      const [sub] = await pool.query('SELECT COUNT(*) AS cnt FROM cbt_submissions');
      const [std] = await pool.query('SELECT COUNT(*) AS cnt FROM cbt_students');
      const [adm] = await pool.query('SELECT COUNT(*) AS cnt FROM cbt_admin_accounts');
      const [live] = await pool.query('SELECT COUNT(*) AS cnt FROM cbt_live_sessions');
      return {
        exams: Number(e[0]?.cnt || 0),
        submissions: Number(sub[0]?.cnt || 0),
        students: Number(std[0]?.cnt || 0),
        adminAccounts: Number(adm[0]?.cnt || 0),
        liveSessions: Number(live[0]?.cnt || 0),
      };
    },
  };
};

const store = useMySql ? createMySqlStore() : createJsonStore();

const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

// ===================== EXPRESS APP =====================
const app = express();
app.use(express.json({ limit: '25mb' }));

// CORS headers for cross-origin or reverse-proxy setups
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

// SSE realtime channel
app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(`data: ${JSON.stringify({ collection: 'connected', ts: Date.now() })}\n\n`);
  sseClients.add(res);

  req.on('close', () => {
    sseClients.delete(res);
  });
});

// Health check
app.get(
  '/api/health',
  asyncHandler(async (_req, res) => {
    const counts = await store.getCounts();
    res.json({
      ok: true,
      mode: 'vps',
      storage: store.storageName,
      uptime: process.uptime(),
      counts,
    });
  })
);

// Initial seed & missing students sync
app.post(
  '/api/seed',
  asyncHandler(async (req, res) => {
    const { exams = [], submissions = [], students = [], adminAccounts = [] } = req.body || {};
    const settings = await store.getSettings();

    if (settings.isInitialized) {
      const currentStudents = await store.getStudents();
      const existingNisns = new Set(
        currentStudents.map((s) => String(s?.nisn || '').trim()).filter(Boolean)
      );
      const missingStudents = (Array.isArray(students) ? students : []).filter((s) => {
        const nisn = String(s?.nisn || '').trim();
        return nisn && !existingNisns.has(nisn);
      });

      if (missingStudents.length > 0) {
        if (useMySql) {
          for (const st of missingStudents) {
            await store.upsertStudent(st);
          }
        } else {
          await store.replaceStudents([...currentStudents, ...missingStudents]);
        }
        broadcastChange('students');
      }

      res.json({ ok: true, alreadyInitialized: true, addedStudents: missingStudents.length });
      return;
    }

    const currentExams = await store.getExams();
    if (currentExams.length === 0 && Array.isArray(exams) && exams.length > 0) {
      await store.replaceExams(exams);
      broadcastChange('exams');
    }

    const currentStudents = await store.getStudents();
    if (currentStudents.length === 0 && Array.isArray(students) && students.length > 0) {
      await store.replaceStudents(students);
      broadcastChange('students');
    }

    const currentSubmissions = await store.getSubmissions();
    if (currentSubmissions.length === 0 && Array.isArray(submissions) && submissions.length > 0) {
      await store.replaceSubmissions(submissions);
      broadcastChange('submissions');
    }

    const currentAccounts = await store.getAdminAccounts();
    if (currentAccounts.length === 0 && Array.isArray(adminAccounts) && adminAccounts.length > 0) {
      await store.replaceAdminAccounts(adminAccounts);
      broadcastChange('adminAccounts');
    }

    const nextSettings = {
      enforceWhitelist: typeof settings.enforceWhitelist === 'boolean' ? settings.enforceWhitelist : true,
      isInitialized: true,
      updatedAt: new Date().toISOString(),
    };
    await store.saveSettings(nextSettings);
    broadcastChange('settings');

    res.json({ ok: true, seeded: true });
  })
);

// ======================== EXAMS ========================
app.get(
  '/api/exams',
  asyncHandler(async (_req, res) => {
    const list = (await store.getExams())
      .filter((e) => e && e.id && e.id !== 'exam-ct-informatika-30' && e.token !== 'CTBATU')
      .sort((a, b) => new Date(b.createdAt || '').getTime() - new Date(a.createdAt || '').getTime());
    res.json(list);
  })
);

app.put(
  '/api/exams',
  asyncHandler(async (req, res) => {
    const list = Array.isArray(req.body) ? req.body : [];
    await store.replaceExams(list);
    broadcastChange('exams');
    res.json({ ok: true, count: list.length });
  })
);

app.put(
  '/api/exams/:id',
  asyncHandler(async (req, res) => {
    const examId = req.params.id;
    const payload = { ...(req.body || {}), id: examId };
    await store.upsertExam(payload);
    broadcastChange('exams');
    res.json({ ok: true, exam: payload });
  })
);

app.delete(
  '/api/exams/:id',
  asyncHandler(async (req, res) => {
    await store.deleteExam(req.params.id);
    broadcastChange('exams');
    res.json({ ok: true });
  })
);

// ===================== SUBMISSIONS =====================
app.get(
  '/api/submissions',
  asyncHandler(async (_req, res) => {
    const list = (await store.getSubmissions())
      .filter((s) => s && s.id)
      .sort((a, b) => new Date(b.submittedAt || '').getTime() - new Date(a.submittedAt || '').getTime());
    res.json(list);
  })
);

app.put(
  '/api/submissions',
  asyncHandler(async (req, res) => {
    const list = Array.isArray(req.body) ? req.body : [];
    await store.replaceSubmissions(list);
    broadcastChange('submissions');
    res.json({ ok: true, count: list.length });
  })
);

app.put(
  '/api/submissions/:id',
  asyncHandler(async (req, res) => {
    const subId = req.params.id;
    const payload = { ...(req.body || {}), id: subId };
    await store.upsertSubmission(payload);
    broadcastChange('submissions');
    res.json({ ok: true, submission: payload });
  })
);

app.delete(
  '/api/submissions/:id',
  asyncHandler(async (req, res) => {
    await store.deleteSubmission(req.params.id);
    broadcastChange('submissions');
    res.json({ ok: true });
  })
);

// ======================= RESETS ========================
app.get(
  '/api/resets',
  asyncHandler(async (_req, res) => {
    res.json(await store.getResets());
  })
);

app.post(
  '/api/resets/student',
  asyncHandler(async (req, res) => {
    const { submissionId = '', studentNisn = '', examId = '' } = req.body || {};
    const cleanNisn = String(studentNisn).trim().toLowerCase();
    const cleanExamId = String(examId).trim();
    const normExamId = normalizeExamId(cleanExamId);
    const now = new Date().toISOString();

    if (submissionId) {
      await store.deleteSubmission(submissionId);
    }

    const resets = await store.getResets();
    resets.deletedSubmissionIds = Array.from(
      new Set([...(resets.deletedSubmissionIds || []), submissionId].filter(Boolean))
    );
    resets.resetStudentAttempts = {
      ...(resets.resetStudentAttempts || {}),
      ...(cleanNisn && cleanExamId ? { [`${cleanNisn}_${cleanExamId}`]: now } : {}),
      ...(cleanNisn && normExamId ? { [`${cleanNisn}_${normExamId}`]: now } : {}),
    };
    resets.lastUpdatedAt = now;
    await store.saveResets(resets);

    const liveChanged = await store.deleteLiveSessionsByStudents([{ studentNisn, examId }]);
    if (liveChanged) broadcastChange('liveSessions');

    broadcastChange('submissions');
    broadcastChange('resets');
    res.json({ ok: true, resets });
  })
);

app.post(
  '/api/resets/multiple',
  asyncHandler(async (req, res) => {
    const targets = Array.isArray(req.body?.targets) ? req.body.targets : [];
    if (targets.length === 0) {
      res.json({ ok: true });
      return;
    }

    const now = new Date().toISOString();
    const toDeleteIds = new Set(targets.map((t) => t.id).filter(Boolean));
    for (const id of toDeleteIds) {
      await store.deleteSubmission(id);
    }

    const resets = await store.getResets();
    resets.deletedSubmissionIds = Array.from(
      new Set([...(resets.deletedSubmissionIds || []), ...toDeleteIds])
    );
    resets.resetStudentAttempts = { ...(resets.resetStudentAttempts || {}) };

    for (const t of targets) {
      const cleanNisn = String(t.studentNisn || '').trim().toLowerCase();
      const cleanExamId = String(t.examId || '').trim();
      const normExamId = normalizeExamId(cleanExamId);
      if (cleanNisn && cleanExamId) {
        resets.resetStudentAttempts[`${cleanNisn}_${cleanExamId}`] = now;
        resets.resetStudentAttempts[`${cleanNisn}_${normExamId}`] = now;
      }
    }

    resets.lastUpdatedAt = now;
    await store.saveResets(resets);

    const liveChanged = await store.deleteLiveSessionsByStudents(targets);
    if (liveChanged) broadcastChange('liveSessions');

    broadcastChange('submissions');
    broadcastChange('resets');
    res.json({ ok: true });
  })
);

app.post(
  '/api/resets/clear-all',
  asyncHandler(async (req, res) => {
    const clientSubs = Array.isArray(req.body?.submissions) ? req.body.submissions : [];
    const existingSubs = await store.getSubmissions();
    const combined = [...existingSubs, ...clientSubs];
    const now = new Date().toISOString();

    await store.replaceSubmissions([]);

    const resets = await store.getResets();
    const allIds = combined.map((s) => s.id).filter(Boolean);
    resets.deletedSubmissionIds = Array.from(
      new Set([...(resets.deletedSubmissionIds || []), ...allIds])
    );
    resets.resetStudentAttempts = { ...(resets.resetStudentAttempts || {}) };
    for (const s of combined) {
      const cleanNisn = String(s.studentNisn || '').trim().toLowerCase();
      const cleanExamId = String(s.examId || '').trim();
      const normExamId = normalizeExamId(cleanExamId);
      if (cleanNisn && cleanExamId) {
        resets.resetStudentAttempts[`${cleanNisn}_${cleanExamId}`] = now;
        resets.resetStudentAttempts[`${cleanNisn}_${normExamId}`] = now;
      }
    }
    resets.lastUpdatedAt = now;
    await store.saveResets(resets);

    broadcastChange('submissions');
    broadcastChange('resets');
    res.json({ ok: true });
  })
);

// ====================== STUDENTS =======================
app.get(
  '/api/students',
  asyncHandler(async (_req, res) => {
    const list = (await store.getStudents())
      .filter((s) => s && s.id)
      .sort(
        (a, b) =>
          (a.studentClass || '').localeCompare(b.studentClass || '') ||
          (a.name || '').localeCompare(b.name || '')
      );
    res.json(list);
  })
);

app.put(
  '/api/students',
  asyncHandler(async (req, res) => {
    const list = Array.isArray(req.body) ? req.body : [];
    await store.replaceStudents(list);
    broadcastChange('students');
    res.json({ ok: true, count: list.length });
  })
);

app.put(
  '/api/students/:id',
  asyncHandler(async (req, res) => {
    const studentId = req.params.id;
    const payload = { ...(req.body || {}), id: studentId };
    await store.upsertStudent(payload);
    broadcastChange('students');
    res.json({ ok: true, student: payload });
  })
);

app.delete(
  '/api/students/:id',
  asyncHandler(async (req, res) => {
    await store.deleteStudent(req.params.id);
    broadcastChange('students');
    res.json({ ok: true });
  })
);

// =================== ADMIN ACCOUNTS ====================
app.get(
  '/api/admin-accounts',
  asyncHandler(async (_req, res) => {
    const list = (await store.getAdminAccounts()).filter((a) => a && a.id);
    res.json(list);
  })
);

app.put(
  '/api/admin-accounts',
  asyncHandler(async (req, res) => {
    const list = Array.isArray(req.body) ? req.body : [];
    await store.replaceAdminAccounts(list);
    broadcastChange('adminAccounts');
    res.json({ ok: true, count: list.length });
  })
);

app.put(
  '/api/admin-accounts/:id',
  asyncHandler(async (req, res) => {
    const accId = req.params.id;
    const payload = { ...(req.body || {}), id: accId };
    await store.upsertAdminAccount(payload);
    broadcastChange('adminAccounts');
    res.json({ ok: true, account: payload });
  })
);

app.delete(
  '/api/admin-accounts/:id',
  asyncHandler(async (req, res) => {
    await store.deleteAdminAccount(req.params.id);
    broadcastChange('adminAccounts');
    res.json({ ok: true });
  })
);

// ====================== SETTINGS =======================
app.get(
  '/api/settings',
  asyncHandler(async (_req, res) => {
    res.json(await store.getSettings());
  })
);

app.put(
  '/api/settings',
  asyncHandler(async (req, res) => {
    const existing = await store.getSettings();
    const next = {
      ...existing,
      ...(req.body || {}),
      isInitialized: true,
      updatedAt: new Date().toISOString(),
    };
    await store.saveSettings(next);
    broadcastChange('settings');
    res.json(next);
  })
);

// ==================== LIVE SESSIONS ====================
app.get(
  '/api/live-sessions',
  asyncHandler(async (req, res) => {
    const examId = String(req.query.examId || '').trim();
    res.json(await store.getLiveSessions(examId));
  })
);

app.put(
  '/api/live-sessions/:id',
  asyncHandler(async (req, res) => {
    const sessionId = req.params.id;
    const payload = { ...(req.body || {}), id: sessionId };
    await store.upsertLiveSession(payload);
    broadcastChange('liveSessions');
    res.json({ ok: true, session: payload });
  })
);

app.delete(
  '/api/live-sessions/:id',
  asyncHandler(async (req, res) => {
    const deleted = await store.deleteLiveSession(req.params.id);
    if (deleted) broadcastChange('liveSessions');
    res.json({ ok: true });
  })
);

app.delete(
  '/api/live-sessions',
  asyncHandler(async (req, res) => {
    const examId = String(req.query.examId || '').trim();
    const changed = await store.deleteLiveSessionsByExam(examId);
    if (changed) broadcastChange('liveSessions');
    res.json({ ok: true });
  })
);

// Serve built frontend & SPA fallback
app.use(express.static(PUBLIC_DIR));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) {
    res.status(404).json({ error: 'API endpoint not found' });
    return;
  }
  const indexHtml = path.join(PUBLIC_DIR, 'index.html');
  if (fs.existsSync(indexHtml)) {
    res.sendFile(indexHtml);
  } else {
    next();
  }
});

// JSON error handler
app.use((err, _req, res, _next) => {
  console.error('Server error:', err);
  res.status(500).json({ error: err?.message || 'Internal Server Error' });
});

await store.init();

app.listen(PORT, HOST, () => {
  console.log(`CBT SMAN 1 Batu VPS server listening on http://${HOST}:${PORT}`);
  console.log(`Storage backend: ${store.storageName}`);
  console.log(`Public directory: ${PUBLIC_DIR}`);
});
