import {
  AdminAccount,
  Exam,
  LiveStudentSession,
  RegisteredStudent,
  StudentExamSubmission,
} from '../types';
import { CT_INFORMATIKA_30_EXAM } from '../data/ctInformatikaExamData';
import { MPK_OSIS_50_EXAM, REAL_SUBMISSIONS_MPK_OSIS } from '../data/mpkOsisExamData';
import { INITIAL_ADMIN_ACCOUNTS, INITIAL_STUDENTS } from './storage';
import { ExamResetSyncData, getBroadcastChannel } from './firebaseService';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

const apiFetch = async <T = any>(path: string, init?: RequestInit): Promise<T> => {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    throw new Error(`VPS API error ${res.status} on ${path}`);
  }
  return res.json() as Promise<T>;
};

// Shared singleton SSE listener across all subscriptions
type CollectionListener = (collection: string) => void;
const sseListeners = new Set<CollectionListener>();
let sharedEventSource: EventSource | null = null;
let sseReconnectTimer: number | null = null;

const ensureSseConnection = () => {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
  if (sharedEventSource) return;

  try {
    const es = new EventSource(`${API_BASE}/api/events`);
    sharedEventSource = es;

    es.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        const col = payload?.collection;
        if (col) {
          sseListeners.forEach((fn) => fn(col));
        }
      } catch {
        // ignore parse error
      }
    };

    es.onerror = () => {
      es.close();
      sharedEventSource = null;
      if (sseListeners.size > 0 && sseReconnectTimer === null) {
        sseReconnectTimer = window.setTimeout(() => {
          sseReconnectTimer = null;
          if (sseListeners.size > 0) {
            ensureSseConnection();
          }
        }, 3000);
      }
    };
  } catch {
    sharedEventSource = null;
  }
};

const addSseListener = (listener: CollectionListener): (() => void) => {
  sseListeners.add(listener);
  ensureSseConnection();
  return () => {
    sseListeners.delete(listener);
    if (sseListeners.size === 0 && sharedEventSource) {
      sharedEventSource.close();
      sharedEventSource = null;
    }
  };
};

// ======================== SEED ========================
export const seedInitialVpsDataIfEmpty = async (): Promise<boolean> => {
  try {
    await apiFetch('/api/seed', {
      method: 'POST',
      body: JSON.stringify({
        exams: [CT_INFORMATIKA_30_EXAM, MPK_OSIS_50_EXAM],
        submissions: REAL_SUBMISSIONS_MPK_OSIS,
        students: INITIAL_STUDENTS,
        adminAccounts: INITIAL_ADMIN_ACCOUNTS,
      }),
    });
    return true;
  } catch (err) {
    console.warn('⚠️ Gagal inisialisasi API VPS:', err);
    return false;
  }
};

// ======================== EXAMS ========================
export const subscribeToExamsVps = (
  onUpdate: (exams: Exam[]) => void,
  onError?: (error: Error) => void
): (() => void) => {
  let active = true;

  const fetchAndEmit = async () => {
    try {
      const list = await apiFetch<Exam[]>('/api/exams');
      if (active && Array.isArray(list)) {
        onUpdate(list);
      }
    } catch (err) {
      if (active) onError?.(err as Error);
    }
  };

  fetchAndEmit();
  const removeSse = addSseListener((col) => {
    if (col === 'exams' || col === 'connected') fetchAndEmit();
  });
  const timer = window.setInterval(fetchAndEmit, 15000);

  return () => {
    active = false;
    removeSse();
    window.clearInterval(timer);
  };
};

export const saveExamVps = async (exam: Exam): Promise<void> => {
  try {
    await apiFetch(`/api/exams/${encodeURIComponent(exam.id)}`, {
      method: 'PUT',
      body: JSON.stringify(exam),
    });
  } catch (err) {
    console.error('Error saving exam to VPS:', err);
  }
};

export const syncAllExamsVps = async (exams: Exam[]): Promise<void> => {
  try {
    await apiFetch('/api/exams', {
      method: 'PUT',
      body: JSON.stringify(exams),
    });
  } catch (err) {
    console.error('Error syncing exams to VPS:', err);
  }
};

export const deleteExamVps = async (examId: string): Promise<void> => {
  try {
    await apiFetch(`/api/exams/${encodeURIComponent(examId)}`, {
      method: 'DELETE',
    });
  } catch (err) {
    console.error('Error deleting exam from VPS:', err);
  }
};

// ===================== SUBMISSIONS =====================
export const subscribeToSubmissionsVps = (
  onUpdate: (submissions: StudentExamSubmission[]) => void,
  onError?: (error: Error) => void
): (() => void) => {
  let active = true;

  const fetchAndEmit = async () => {
    try {
      const list = await apiFetch<StudentExamSubmission[]>('/api/submissions');
      if (active && Array.isArray(list)) {
        onUpdate(list);
      }
    } catch (err) {
      if (active) onError?.(err as Error);
    }
  };

  fetchAndEmit();
  const removeSse = addSseListener((col) => {
    if (col === 'submissions' || col === 'connected') fetchAndEmit();
  });
  const timer = window.setInterval(fetchAndEmit, 15000);

  return () => {
    active = false;
    removeSse();
    window.clearInterval(timer);
  };
};

export const subscribeToExamResetsVps = (
  onUpdate: (resets: ExamResetSyncData) => void,
  onError?: (error: Error) => void
): (() => void) => {
  let active = true;

  const fetchAndEmit = async () => {
    try {
      const data = await apiFetch<ExamResetSyncData>('/api/resets');
      if (active && data) {
        onUpdate(data);
      }
    } catch (err) {
      if (active) onError?.(err as Error);
    }
  };

  fetchAndEmit();
  const removeSse = addSseListener((col) => {
    if (col === 'resets' || col === 'connected') fetchAndEmit();
  });
  const timer = window.setInterval(fetchAndEmit, 15000);

  return () => {
    active = false;
    removeSse();
    window.clearInterval(timer);
  };
};

export const saveSubmissionVps = async (submission: StudentExamSubmission): Promise<void> => {
  try {
    await apiFetch(`/api/submissions/${encodeURIComponent(submission.id)}`, {
      method: 'PUT',
      body: JSON.stringify(submission),
    });
  } catch (err) {
    console.error('Error saving submission to VPS:', err);
  }
};

export const syncAllSubmissionsVps = async (submissions: StudentExamSubmission[]): Promise<void> => {
  try {
    await apiFetch('/api/submissions', {
      method: 'PUT',
      body: JSON.stringify(submissions),
    });
  } catch (err) {
    console.error('Error syncing submissions to VPS:', err);
  }
};

export const deleteSubmissionVps = async (submissionId: string): Promise<void> => {
  try {
    await apiFetch(`/api/submissions/${encodeURIComponent(submissionId)}`, {
      method: 'DELETE',
    });
  } catch (err) {
    console.error('Error deleting submission from VPS:', err);
  }
};

export const resetStudentExamVps = async (
  submissionId: string,
  studentNisn: string,
  examId: string
): Promise<void> => {
  const cleanNisn = (studentNisn || '').trim().toLowerCase();
  const cleanExamId = (examId || '').trim();
  const normExamId = cleanExamId.replace('exam-ct-informatika-30', 'exam-ct-inf-x-30');
  const now = new Date().toISOString();

  try {
    const bc = getBroadcastChannel();
    if (bc) {
      bc.postMessage({
        type: 'STUDENT_EXAM_RESET',
        submissionId,
        studentNisn,
        examId,
        timestamp: now,
      });
      bc.close();
    }
    localStorage.removeItem(`cbt_live_session_${studentNisn}`);
    localStorage.removeItem(`cbt_live_session_${cleanNisn}`);
    localStorage.removeItem(`cbt_live_session_${cleanNisn}_${cleanExamId}`);
    localStorage.removeItem(`cbt_live_session_${cleanNisn}_${normExamId}`);
  } catch {}

  try {
    await apiFetch('/api/resets/student', {
      method: 'POST',
      body: JSON.stringify({ submissionId, studentNisn, examId }),
    });
  } catch (err) {
    console.error('Error resetting student exam on VPS:', err);
  }
};

export const deleteMultipleSubmissionsVps = async (
  submissionsToDelete: StudentExamSubmission[]
): Promise<void> => {
  if (!submissionsToDelete || submissionsToDelete.length === 0) return;

  try {
    const bc = getBroadcastChannel();
    if (bc) {
      bc.postMessage({
        type: 'MULTIPLE_EXAMS_RESET',
        submissionIds: submissionsToDelete.map((s) => s.id),
        timestamp: new Date().toISOString(),
      });
      bc.close();
    }
  } catch {}

  try {
    await apiFetch('/api/resets/multiple', {
      method: 'POST',
      body: JSON.stringify({ targets: submissionsToDelete }),
    });
  } catch (err) {
    console.error('Error batch deleting submissions on VPS:', err);
  }
};

export const clearAllSubmissionsVps = async (
  currentSubmissions: StudentExamSubmission[]
): Promise<void> => {
  try {
    await apiFetch('/api/resets/clear-all', {
      method: 'POST',
      body: JSON.stringify({ submissions: currentSubmissions }),
    });
  } catch (err) {
    console.error('Error clearing all submissions on VPS:', err);
  }
};

// ====================== STUDENTS =======================
export const subscribeToStudentsVps = (
  onUpdate: (students: RegisteredStudent[]) => void,
  onError?: (error: Error) => void
): (() => void) => {
  let active = true;

  const fetchAndEmit = async () => {
    try {
      const list = await apiFetch<RegisteredStudent[]>('/api/students');
      if (active && Array.isArray(list)) {
        onUpdate(list);
      }
    } catch (err) {
      if (active) onError?.(err as Error);
    }
  };

  fetchAndEmit();
  const removeSse = addSseListener((col) => {
    if (col === 'students' || col === 'connected') fetchAndEmit();
  });
  const timer = window.setInterval(fetchAndEmit, 15000);

  return () => {
    active = false;
    removeSse();
    window.clearInterval(timer);
  };
};

export const saveStudentVps = async (student: RegisteredStudent): Promise<void> => {
  try {
    await apiFetch(`/api/students/${encodeURIComponent(student.id)}`, {
      method: 'PUT',
      body: JSON.stringify(student),
    });
  } catch (err) {
    console.error('Error saving student to VPS:', err);
  }
};

export const syncAllStudentsVps = async (students: RegisteredStudent[]): Promise<void> => {
  try {
    await apiFetch('/api/students', {
      method: 'PUT',
      body: JSON.stringify(students),
    });
  } catch (err) {
    console.error('Error syncing students to VPS:', err);
  }
};

export const deleteStudentVps = async (studentId: string): Promise<void> => {
  try {
    await apiFetch(`/api/students/${encodeURIComponent(studentId)}`, {
      method: 'DELETE',
    });
  } catch (err) {
    console.error('Error deleting student from VPS:', err);
  }
};

// =================== ADMIN ACCOUNTS ====================
export const subscribeToAdminAccountsVps = (
  onUpdate: (accounts: AdminAccount[]) => void,
  onError?: (error: Error) => void
): (() => void) => {
  let active = true;

  const fetchAndEmit = async () => {
    try {
      const list = await apiFetch<AdminAccount[]>('/api/admin-accounts');
      if (active && Array.isArray(list)) {
        onUpdate(list);
      }
    } catch (err) {
      if (active) onError?.(err as Error);
    }
  };

  fetchAndEmit();
  const removeSse = addSseListener((col) => {
    if (col === 'adminAccounts' || col === 'connected') fetchAndEmit();
  });
  const timer = window.setInterval(fetchAndEmit, 15000);

  return () => {
    active = false;
    removeSse();
    window.clearInterval(timer);
  };
};

export const saveAdminAccountVps = async (account: AdminAccount): Promise<void> => {
  try {
    await apiFetch(`/api/admin-accounts/${encodeURIComponent(account.id)}`, {
      method: 'PUT',
      body: JSON.stringify(account),
    });
  } catch (err) {
    console.error('Error saving admin account to VPS:', err);
  }
};

export const syncAllAdminAccountsVps = async (accounts: AdminAccount[]): Promise<void> => {
  try {
    await apiFetch('/api/admin-accounts', {
      method: 'PUT',
      body: JSON.stringify(accounts),
    });
  } catch (err) {
    console.error('Error syncing admin accounts to VPS:', err);
  }
};

export const deleteAdminAccountVps = async (accountId: string): Promise<void> => {
  try {
    await apiFetch(`/api/admin-accounts/${encodeURIComponent(accountId)}`, {
      method: 'DELETE',
    });
  } catch (err) {
    console.error('Error deleting admin account from VPS:', err);
  }
};

// ====================== SETTINGS =======================
export const subscribeToSettingsVps = (
  onUpdate: (settings: { enforceWhitelist: boolean }) => void
): (() => void) => {
  let active = true;

  const fetchAndEmit = async () => {
    try {
      const data = await apiFetch<{ enforceWhitelist?: boolean }>('/api/settings');
      if (active && typeof data?.enforceWhitelist === 'boolean') {
        onUpdate({ enforceWhitelist: data.enforceWhitelist });
      }
    } catch (err) {
      console.warn('VPS Settings subscription error:', err);
    }
  };

  fetchAndEmit();
  const removeSse = addSseListener((col) => {
    if (col === 'settings' || col === 'connected') fetchAndEmit();
  });
  const timer = window.setInterval(fetchAndEmit, 15000);

  return () => {
    active = false;
    removeSse();
    window.clearInterval(timer);
  };
};

export const saveSettingsVps = async (settings: { enforceWhitelist: boolean }): Promise<void> => {
  try {
    await apiFetch('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  } catch (err) {
    console.error('Error saving settings to VPS:', err);
  }
};

// ==================== LIVE SESSIONS ====================
export const saveLiveSessionVps = async (session: LiveStudentSession): Promise<void> => {
  try {
    const bc = getBroadcastChannel();
    if (bc) {
      bc.postMessage({ type: 'LIVE_UPDATE', session });
      bc.close();
    }
    localStorage.setItem(`cbt_live_session_${session.id}`, JSON.stringify(session));
  } catch {}

  try {
    await apiFetch(`/api/live-sessions/${encodeURIComponent(session.id)}`, {
      method: 'PUT',
      body: JSON.stringify(session),
    });
  } catch (err) {
    console.warn('Gagal sinkronisasi live session ke VPS:', err);
  }
};

export const subscribeToLiveSessionsVps = (
  examId: string,
  onUpdate: (sessions: LiveStudentSession[]) => void,
  onError?: (error: Error) => void
): (() => void) => {
  let active = true;

  const sortAndEmit = (list: LiveStudentSession[]) => {
    const sorted = [...list].sort((a, b) => {
      if (a.status === 'warning_exit' && b.status !== 'warning_exit') return -1;
      if (b.status === 'warning_exit' && a.status !== 'warning_exit') return 1;
      if ((b.violationCount || 0) !== (a.violationCount || 0)) {
        return (b.violationCount || 0) - (a.violationCount || 0);
      }
      return (
        (a.studentClass || '').localeCompare(b.studentClass || '') ||
        (a.studentName || '').localeCompare(b.studentName || '')
      );
    });
    onUpdate(sorted);
  };

  const fetchAndEmit = async () => {
    try {
      const qs = examId ? `?examId=${encodeURIComponent(examId)}` : '';
      const list = await apiFetch<LiveStudentSession[]>(`/api/live-sessions${qs}`);
      if (active && Array.isArray(list)) {
        sortAndEmit(list);
      }
    } catch (err) {
      if (active) onError?.(err as Error);
    }
  };

  fetchAndEmit();
  const removeSse = addSseListener((col) => {
    if (col === 'liveSessions' || col === 'connected') fetchAndEmit();
  });
  const timer = window.setInterval(fetchAndEmit, 5000);

  return () => {
    active = false;
    removeSse();
    window.clearInterval(timer);
  };
};

export const deleteLiveSessionVps = async (sessionId: string): Promise<void> => {
  try {
    localStorage.removeItem(`cbt_live_session_${sessionId}`);
    const bc = getBroadcastChannel();
    if (bc) {
      bc.postMessage({ type: 'LIVE_DELETE', sessionId });
      bc.close();
    }
  } catch {}

  try {
    await apiFetch(`/api/live-sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    });
  } catch (err) {
    console.error('Error removing live session from VPS:', err);
  }
};

export const clearAllLiveSessionsForExamVps = async (examId: string): Promise<void> => {
  try {
    const qs = examId ? `?examId=${encodeURIComponent(examId)}` : '';
    await apiFetch(`/api/live-sessions${qs}`, {
      method: 'DELETE',
    });
  } catch (err) {
    console.error('Error clearing live sessions on VPS:', err);
  }
};
