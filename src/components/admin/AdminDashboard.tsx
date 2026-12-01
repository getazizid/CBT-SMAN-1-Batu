import React, { useState, useEffect } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  Columns2,
  Download,
  Edit,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Filter,
  GraduationCap,
  Key,
  KeyRound,
  LayoutList,
  ListOrdered,
  Lock,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Radio,
  Save,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  Sliders,
  RotateCcw,
  Trash2,
  Upload,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AdminAccount,
  Exam,
  OptionKey,
  OptionScoreMap,
  Question,
  RegisteredStudent,
  StudentExamSubmission,
} from '../../types';
import { exportExamResultsToExcel } from '../../utils/exportTools';
import { sortClassList } from '../../utils/constants';
import { AccountEditorModal } from './AccountEditorModal';
import { ExamEditorModal } from './ExamEditorModal';
import { StudentBatchImportModal } from './StudentBatchImportModal';
import { StudentDetailModal } from './StudentDetailModal';
import { StudentEditorModal } from './StudentEditorModal';
import { WordImportModal } from './WordImportModal';
import { LiveMonitorTab } from './LiveMonitorTab';
import { Pagination } from '../common/Pagination';
import {
  getStoredAdminActiveTab,
  saveStoredAdminActiveTab,
  getStoredSelectedExamId,
  saveStoredSelectedExamId,
} from '../../utils/storage';

interface AdminDashboardProps {
  exams: Exam[];
  submissions: StudentExamSubmission[];
  students: RegisteredStudent[];
  adminAccounts: AdminAccount[];
  currentAdmin: AdminAccount | null;
  enforceWhitelist: boolean;
  onUpdateExams: (exams: Exam[]) => void;
  onSaveExam?: (exam: Exam) => Promise<void> | void;
  onDeleteExam?: (examId: string) => Promise<void> | void;
  onUpdateSubmissions: (submissions: StudentExamSubmission[]) => void;
  onResetStudentSubmission?: (submission: StudentExamSubmission) => Promise<void>;
  onDeleteMultipleSubmissions?: (submissions: StudentExamSubmission[]) => Promise<void>;
  onClearAllSubmissions?: () => Promise<void>;
  onUpdateStudents: (students: RegisteredStudent[]) => void;
  onUpdateAdminAccounts: (accounts: AdminAccount[]) => void;
  onToggleEnforceWhitelist: (enforce: boolean) => void;
  onLogoutAdmin: () => void;
}

export type AdminTab = 'exams' | 'live' | 'questions' | 'students' | 'submissions' | 'accounts';

const VALID_ADMIN_TABS: AdminTab[] = [
  'exams',
  'live',
  'questions',
  'students',
  'submissions',
  'accounts',
];

const getInitialAdminTab = (): AdminTab => {
  try {
    if (typeof window !== 'undefined' && window.location.hash) {
      const hash = window.location.hash.replace('#', '').toLowerCase() as AdminTab;
      if (VALID_ADMIN_TABS.includes(hash)) {
        return hash;
      }
    }
    const stored = getStoredAdminActiveTab() as AdminTab;
    if (stored && VALID_ADMIN_TABS.includes(stored)) {
      return stored;
    }
  } catch {
    // ignore
  }
  return 'exams';
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  exams,
  submissions,
  students,
  adminAccounts,
  currentAdmin,
  enforceWhitelist,
  onUpdateExams,
  onSaveExam,
  onDeleteExam,
  onUpdateSubmissions,
  onResetStudentSubmission,
  onDeleteMultipleSubmissions,
  onClearAllSubmissions,
  onUpdateStudents,
  onUpdateAdminAccounts,
  onToggleEnforceWhitelist,
  onLogoutAdmin,
}) => {
  const [activeTab, setActiveTabState] = useState<AdminTab>(getInitialAdminTab);

  // Role & Scope Helpers
  const isAdmin = currentAdmin?.role === 'Administrator' || !currentAdmin?.role;
  const isGuru = currentAdmin?.role === 'Guru Pengampu';
  const isProktor = currentAdmin?.role === 'Proktor';
  const canToggleStudentStatus = isAdmin || isGuru;

  // Teacher subjects assigned to current user
  const teacherSubjects = React.useMemo(() => {
    if (!currentAdmin) return [];
    if (currentAdmin.subjects && currentAdmin.subjects.length > 0) {
      return currentAdmin.subjects.map((s) => s.trim()).filter(Boolean);
    }
    if (currentAdmin.subject) {
      return currentAdmin.subject.split(',').map((s) => s.trim()).filter(Boolean);
    }
    return [];
  }, [currentAdmin]);

  // Synchronized CBT subjects list across all exams in system
  const availableCbtSubjects = React.useMemo(() => {
    const fromExams = exams.map((e) => e.subject?.trim()).filter(Boolean);
    const defaults = [
      'Informatika',
      'Informatika - Computational Thinking',
      'Matematika',
      'Bahasa Indonesia',
      'Bahasa Inggris',
      'Biologi',
      'Fisika',
      'Kimia',
      'Ekonomi',
      'Sosiologi',
      'Geografi',
      'Sejarah',
      'Pendidikan Pancasila',
      'Seni Budaya',
      'Pendidikan Jasmani, Olahraga, dan Kesehatan (PJOK)',
      'Pendidikan Agama Islam & Budi Pekerti',
      'Pendidikan Agama Kristen & Budi Pekerti',
      'Bimbingan Konseling (BK)',
      'Prakarya dan Kewirausahaan',
      'Bahasa Jawa',
    ];
    return Array.from(new Set([...fromExams, ...defaults])).sort();
  }, [exams]);

  // Check whether current user can access/modify a given exam
  const canAccessExam = React.useCallback(
    (exam: Exam): boolean => {
      if (isAdmin || isProktor) return true;
      if (!currentAdmin) return false;
      const examSubj = (exam.subject || '').trim().toLowerCase();
      if (teacherSubjects.length > 0) {
        return teacherSubjects.some((ts) => ts.toLowerCase() === examSubj);
      }
      if (currentAdmin.name && exam.teacherName) {
        return exam.teacherName.trim().toLowerCase() === currentAdmin.name.trim().toLowerCase();
      }
      return false;
    },
    [isAdmin, isProktor, currentAdmin, teacherSubjects]
  );

  // Format exam label without duplicating identical title & subject
  const formatExamLabel = (exam: Exam): string => {
    const title = (exam.title || '').trim();
    const subject = (exam.subject || '').trim();
    if (title && subject && title.toLowerCase() !== subject.toLowerCase()) {
      return `${title} — ${subject}`;
    }
    return title || subject || 'Paket Ujian';
  };

  // Filtered exams according to role & assigned subjects
  const accessibleExams = React.useMemo(() => {
    if (isAdmin || isProktor) return exams;
    if (!currentAdmin) return [];
    return exams.filter((exam) => canAccessExam(exam));
  }, [exams, currentAdmin, isAdmin, isProktor, canAccessExam]);

  // Filtered submissions according to role & accessible exams / subjects
  const accessibleSubmissions = React.useMemo(() => {
    if (isAdmin || isProktor) return submissions;
    if (!currentAdmin) return [];
    const accessibleExamIds = new Set(accessibleExams.map((e) => e.id));
    return submissions.filter((s) => {
      if (accessibleExamIds.has(s.examId)) return true;
      if (teacherSubjects.length > 0) {
        const subSubj = (s.subject || '').trim().toLowerCase();
        return teacherSubjects.some((ts) => ts.toLowerCase() === subSubj);
      }
      return false;
    });
  }, [submissions, accessibleExams, teacherSubjects, isAdmin, isProktor, currentAdmin]);

  const setActiveTab = (tab: AdminTab) => {
    if (!isAdmin && tab === 'accounts') {
      tab = 'exams';
    }
    setActiveTabState(tab);
    saveStoredAdminActiveTab(tab);
    try {
      if (typeof window !== 'undefined') {
        const newHash = `#${tab}`;
        if (window.location.hash !== newHash) {
          window.history.replaceState(null, '', newHash);
        }
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!isAdmin && activeTab === 'accounts') {
      setActiveTab('exams');
    }
  }, [isAdmin, activeTab]);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        const expectedHash = `#${activeTab}`;
        if (window.location.hash !== expectedHash) {
          window.history.replaceState(null, '', expectedHash);
        }
      }
    } catch {
      // ignore
    }

    const handleHashChange = () => {
      try {
        const hash = window.location.hash.replace('#', '').toLowerCase() as AdminTab;
        if (VALID_ADMIN_TABS.includes(hash) && hash !== activeTab) {
          if (!isAdmin && hash === 'accounts') {
            setActiveTab('exams');
            return;
          }
          setActiveTabState(hash);
          saveStoredAdminActiveTab(hash);
        }
      } catch {
        // ignore
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [activeTab, isAdmin]);

  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  const [selectedExamId, setSelectedExamIdState] = useState<string>(() => {
    const saved = getStoredSelectedExamId();
    if (saved && accessibleExams.some((e) => e.id === saved)) {
      return saved;
    }
    return accessibleExams.find((e) => e.id === 'exam-ct-informatika-30')?.id || accessibleExams[0]?.id || '';
  });

  const setSelectedExamId = (id: string) => {
    setSelectedExamIdState(id);
    saveStoredSelectedExamId(id);
  };

  useEffect(() => {
    if (accessibleExams.length > 0) {
      const saved = getStoredSelectedExamId();
      if (saved && accessibleExams.some((e) => e.id === saved) && selectedExamId !== saved) {
        setSelectedExamIdState(saved);
      } else if (!selectedExamId || !accessibleExams.some((e) => e.id === selectedExamId)) {
        const preferred = accessibleExams.find((e) => e.id === 'exam-ct-informatika-30') || accessibleExams[0];
        setSelectedExamIdState(preferred.id);
        saveStoredSelectedExamId(preferred.id);
      }
    } else if (selectedExamId) {
      setSelectedExamIdState('');
      saveStoredSelectedExamId(null);
    }
  }, [accessibleExams, selectedExamId]);
  const [searchStudent, setSearchStudent] = useState('');
  const [selectedClassFilter, setSelectedClassFilter] = useState('ALL');
  const [submissionExamFilter, setSubmissionExamFilter] = useState('ALL');

  useEffect(() => {
    if (submissionExamFilter !== 'ALL' && !accessibleExams.some((e) => e.id === submissionExamFilter)) {
      setSubmissionExamFilter('ALL');
    }
  }, [accessibleExams, submissionExamFilter]);

  // Student management filters & multi-select
  const [searchRegisteredStudent, setSearchRegisteredStudent] = useState('');
  const [studentClassFilter, setStudentClassFilter] = useState('ALL');
  const [studentStatusFilter, setStudentStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);

  // Submissions multi-select
  const [selectedSubmissionIds, setSelectedSubmissionIds] = useState<string[]>([]);

  // Sorting state for Tab 4 (Submissions / Riwayat Nilai Siswa)
  type SubmissionSortKey =
    | 'no'
    | 'studentName'
    | 'studentNisn'
    | 'studentClass'
    | 'subject'
    | 'finalScoreScale100'
    | 'isPassed'
    | 'tabSwitchCount'
    | 'submittedAt';
  const [submissionSortKey, setSubmissionSortKey] = useState<SubmissionSortKey | null>(null);
  const [submissionSortDir, setSubmissionSortDir] = useState<'asc' | 'desc'>('asc');

  // Sorting state for Tab 3 (Students / Daftar Siswa)
  type StudentSortKey = 'no' | 'nisn' | 'name' | 'studentClass' | 'isActive';
  const [studentSortKey, setStudentSortKey] = useState<StudentSortKey | null>(null);
  const [studentSortDir, setStudentSortDir] = useState<'asc' | 'desc'>('asc');

  // Account management state
  const [searchAccount, setSearchAccount] = useState('');
  const [showPasswordsMap, setShowPasswordsMap] = useState<Record<string, boolean>>({});
  const [isAccountEditorOpen, setIsAccountEditorOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AdminAccount | null>(null);

  // Pagination states
  const [questionsPage, setQuestionsPage] = useState(1);
  const [questionsPerPage, setQuestionsPerPage] = useState(10);
  const [optionsViewMode, setOptionsViewMode] = useState<'list' | 'grid2' | 'grid5'>('list');
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [editQuestionDraft, setEditQuestionDraft] = useState<Question | null>(null);

  const [studentsPage, setStudentsPage] = useState(1);
  const [studentsPerPage, setStudentsPerPage] = useState(10);

  const [submissionsPage, setSubmissionsPage] = useState(1);
  const [submissionsPerPage, setSubmissionsPerPage] = useState(10);

  const [accountsPage, setAccountsPage] = useState(1);
  const [accountsPerPage, setAccountsPerPage] = useState(10);

  const [examsPage, setExamsPage] = useState(1);
  const [examsPerPage, setExamsPerPage] = useState(6);

  // Modals state
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<Exam | null>(null);
  const [renamingExamId, setRenamingExamId] = useState<string | null>(null);
  const [renameExamDraft, setRenameExamDraft] = useState('');
  const [isWordImportOpen, setIsWordImportOpen] = useState(false);
  const [viewingSubmission, setViewingSubmission] = useState<StudentExamSubmission | null>(null);

  // Student Modals state
  const [isStudentEditorOpen, setIsStudentEditorOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<RegisteredStudent | null>(null);
  const [isStudentBatchImportOpen, setIsStudentBatchImportOpen] = useState(false);

  const currentExam = accessibleExams.find((e) => e.id === selectedExamId) || accessibleExams[0];

  // Filtered submissions (mendukung filter Semua Paket, backward compatibility ID lama, deduplikasi 1 siswa 1 baris, dan sorting dinamis di semua kolom)
  const relevantSubmissions = React.useMemo(() => {
    const list = accessibleSubmissions.filter((s) => {
      const matchExam =
        submissionExamFilter === 'ALL'
          ? true
          : s.examId === submissionExamFilter ||
            ((submissionExamFilter === 'exam-ct-inf-x-30' || submissionExamFilter === 'exam-ct-informatika-30') &&
             (s.examId === 'exam-ct-inf-x-30' || s.examId === 'exam-ct-informatika-30'));
      const matchSearch =
        s.studentName.toLowerCase().includes(searchStudent.toLowerCase()) ||
        s.studentNisn.includes(searchStudent);
      const matchClass = selectedClassFilter === 'ALL' || s.studentClass === selectedClassFilter;
      return matchExam && matchSearch && matchClass;
    });

    // Pastikan satu siswa hanya tampil 1 kali per ujian (ambil skor terbaik atau kiriman terbaru)
    const seen = new Set<string>();
    const uniqueList: StudentExamSubmission[] = [];
    for (const sub of list) {
      const normExamId = sub.examId.replace('exam-ct-informatika-30', 'exam-ct-inf-x-30');
      const key = `${sub.studentNisn.trim()}_${normExamId}`;
      if (!seen.has(key)) {
        seen.add(key);
        uniqueList.push(sub);
      }
    }

    if (!submissionSortKey) return uniqueList;

    const indexed = uniqueList.map((item, originalIndex) => ({ item, originalIndex }));
    indexed.sort((a, b) => {
      let comparison = 0;
      switch (submissionSortKey) {
        case 'no':
          comparison = a.originalIndex - b.originalIndex;
          break;
        case 'studentName':
          comparison = (a.item.studentName || '').localeCompare(b.item.studentName || '', 'id-ID', {
            sensitivity: 'base',
          });
          break;
        case 'studentNisn':
          comparison = (a.item.studentNisn || '').localeCompare(b.item.studentNisn || '', undefined, {
            numeric: true,
          });
          break;
        case 'studentClass':
          comparison = (a.item.studentClass || '').localeCompare(b.item.studentClass || '', undefined, {
            numeric: true,
          });
          break;
        case 'subject':
          comparison = (a.item.subject || '').localeCompare(b.item.subject || '', 'id-ID', {
            sensitivity: 'base',
          });
          break;
        case 'finalScoreScale100':
          comparison = (a.item.finalScoreScale100 ?? 0) - (b.item.finalScoreScale100 ?? 0);
          if (comparison === 0) {
            comparison = (a.item.totalScoreEarned ?? 0) - (b.item.totalScoreEarned ?? 0);
          }
          break;
        case 'isPassed': {
          const aPassed = a.item.isPassed ?? ((a.item.finalScoreScale100 ?? 0) >= (currentExam?.passingGrade || 75));
          const bPassed = b.item.isPassed ?? ((b.item.finalScoreScale100 ?? 0) >= (currentExam?.passingGrade || 75));
          comparison = Number(aPassed) - Number(bPassed);
          break;
        }
        case 'tabSwitchCount':
          comparison = (a.item.tabSwitchCount || 0) - (b.item.tabSwitchCount || 0);
          break;
        case 'submittedAt': {
          const timeA = a.item.submittedAt ? new Date(a.item.submittedAt).getTime() : 0;
          const timeB = b.item.submittedAt ? new Date(b.item.submittedAt).getTime() : 0;
          comparison = timeA - timeB;
          break;
        }
      }

      if (comparison === 0) {
        comparison = a.originalIndex - b.originalIndex;
      }

      return submissionSortDir === 'asc' ? comparison : -comparison;
    });

    return indexed.map((x) => x.item);
  }, [
    accessibleSubmissions,
    submissionExamFilter,
    searchStudent,
    selectedClassFilter,
    submissionSortKey,
    submissionSortDir,
    currentExam?.passingGrade,
  ]);

  // Filtered registered students (dengan sorting dinamis di semua kolom)
  const filteredStudents = React.useMemo(() => {
    const list = students.filter((std) => {
      const matchSearch =
        std.name.toLowerCase().includes(searchRegisteredStudent.toLowerCase()) ||
        std.nisn.includes(searchRegisteredStudent);
      const matchClass = studentClassFilter === 'ALL' || std.studentClass === studentClassFilter;
      const matchStatus =
        studentStatusFilter === 'ALL' ||
        (studentStatusFilter === 'ACTIVE' && std.isActive) ||
        (studentStatusFilter === 'INACTIVE' && !std.isActive);
      return matchSearch && matchClass && matchStatus;
    });

    if (!studentSortKey) return list;

    const indexed = list.map((item, originalIndex) => ({ item, originalIndex }));
    indexed.sort((a, b) => {
      let cmp = 0;
      switch (studentSortKey) {
        case 'no':
          cmp = a.originalIndex - b.originalIndex;
          break;
        case 'nisn':
          cmp = (a.item.nisn || '').localeCompare(b.item.nisn || '', undefined, { numeric: true });
          break;
        case 'name':
          cmp = (a.item.name || '').localeCompare(b.item.name || '', 'id-ID', { sensitivity: 'base' });
          break;
        case 'studentClass':
          cmp = (a.item.studentClass || '').localeCompare(b.item.studentClass || '', undefined, { numeric: true });
          break;
        case 'isActive':
          cmp = Number(a.item.isActive) - Number(b.item.isActive);
          break;
      }
      if (cmp === 0) {
        cmp = a.originalIndex - b.originalIndex;
      }
      return studentSortDir === 'asc' ? cmp : -cmp;
    });

    return indexed.map((x) => x.item);
  }, [students, searchRegisteredStudent, studentClassFilter, studentStatusFilter, studentSortKey, studentSortDir]);

  // Filtered admin accounts
  const filteredAccounts = adminAccounts.filter((acc) => {
    const q = searchAccount.toLowerCase();
    return (
      acc.name.toLowerCase().includes(q) ||
      acc.username.toLowerCase().includes(q) ||
      acc.role.toLowerCase().includes(q) ||
      (acc.subject && acc.subject.toLowerCase().includes(q)) ||
      (acc.subjects && acc.subjects.some((s) => s.toLowerCase().includes(q)))
    );
  });

  // Pagination safe calculations
  const totalQuestions = currentExam?.questions.length || 0;
  const safeQuestionsPage = Math.min(
    questionsPage,
    Math.max(1, Math.ceil(totalQuestions / questionsPerPage))
  );
  const paginatedQuestions = currentExam
    ? currentExam.questions.slice(
        (safeQuestionsPage - 1) * questionsPerPage,
        safeQuestionsPage * questionsPerPage
      )
    : [];

  const safeStudentsPage = Math.min(
    studentsPage,
    Math.max(1, Math.ceil(filteredStudents.length / studentsPerPage))
  );
  const paginatedStudents = filteredStudents.slice(
    (safeStudentsPage - 1) * studentsPerPage,
    safeStudentsPage * studentsPerPage
  );

  const safeSubmissionsPage = Math.min(
    submissionsPage,
    Math.max(1, Math.ceil(relevantSubmissions.length / submissionsPerPage))
  );
  const paginatedSubmissions = relevantSubmissions.slice(
    (safeSubmissionsPage - 1) * submissionsPerPage,
    safeSubmissionsPage * submissionsPerPage
  );

  const safeAccountsPage = Math.min(
    accountsPage,
    Math.max(1, Math.ceil(filteredAccounts.length / accountsPerPage))
  );
  const paginatedAccounts = filteredAccounts.slice(
    (safeAccountsPage - 1) * accountsPerPage,
    safeAccountsPage * accountsPerPage
  );

  const safeExamsPage = Math.min(
    examsPage,
    Math.max(1, Math.ceil(accessibleExams.length / examsPerPage))
  );
  const paginatedExams = accessibleExams.slice(
    (safeExamsPage - 1) * examsPerPage,
    safeExamsPage * examsPerPage
  );

  // Action handlers for exams
  const persistSingleExam = (updatedExam: Exam) => {
    if (onSaveExam) {
      onSaveExam(updatedExam);
    } else {
      const exists = exams.some((e) => e.id === updatedExam.id);
      const updated = exists
        ? exams.map((e) => (e.id === updatedExam.id ? updatedExam : e))
        : [updatedExam, ...exams];
      onUpdateExams(updated);
    }
  };

  const handleToggleExamActive = (examId: string) => {
    const target = exams.find((e) => e.id === examId);
    if (!target || !canAccessExam(target)) {
      alert('Akses Ditolak: Anda tidak memiliki hak akses untuk mengubah paket ujian ini.');
      return;
    }
    persistSingleExam({ ...target, isActive: !target.isActive });
  };

  const handleToggleBlockEarlyExit = (examId: string) => {
    const target = exams.find((e) => e.id === examId);
    if (!target || !canAccessExam(target)) {
      alert('Akses Ditolak: Anda tidak memiliki hak akses untuk mengubah paket ujian ini.');
      return;
    }
    persistSingleExam({ ...target, blockEarlyExit: !(target.blockEarlyExit ?? true) });
  };

  const handleToggleDisallowMultipleAttempts = (examId: string) => {
    const target = exams.find((e) => e.id === examId);
    if (!target || !canAccessExam(target)) {
      alert('Akses Ditolak: Anda tidak memiliki hak akses untuk mengubah paket ujian ini.');
      return;
    }
    persistSingleExam({
      ...target,
      disallowMultipleAttempts: !(target.disallowMultipleAttempts ?? true),
    });
  };

  const handleToggleExamWeightedScoring = (examId: string) => {
    const target = exams.find((e) => e.id === examId);
    if (!target || !canAccessExam(target)) {
      alert('Akses Ditolak: Anda tidak memiliki hak akses untuk mengubah paket ujian ini.');
      return;
    }
    const newWeighted = target.useWeightedScoring === false;
    persistSingleExam({ ...target, useWeightedScoring: newWeighted });
  };

  const handleDeleteExam = (examId: string) => {
    const targetExam = exams.find((e) => e.id === examId);
    if (!targetExam || !canAccessExam(targetExam)) {
      alert('Akses Ditolak: Anda tidak memiliki hak akses untuk menghapus paket ujian ini.');
      return;
    }
    const examName = `"${targetExam.title || targetExam.subject}"`;
    if (
      confirm(
        `Apakah Anda yakin ingin menghapus paket ujian ${examName}?\n\nSemua butir soal di dalam paket ini akan dihapus.`
      )
    ) {
      if (onDeleteExam) {
        onDeleteExam(examId);
      } else {
        const updated = exams.filter((e) => e.id !== examId);
        onUpdateExams(updated);
      }
      if (selectedExamId === examId) {
        const remainingAccessible = accessibleExams.filter((e) => e.id !== examId);
        setSelectedExamId(remainingAccessible[0]?.id || '');
        setQuestionsPage(1);
        setSubmissionsPage(1);
      }
    }
  };

  const handleDeleteAllExams = () => {
    if (!isAdmin) {
      alert('Akses Ditolak: Hanya Administrator yang berhak menghapus seluruh paket ujian.');
      return;
    }
    if (exams.length === 0) {
      alert('Belum ada paket ujian untuk dihapus.');
      return;
    }
    if (
      confirm(
        `⚠️ PERINGATAN: Apakah Anda yakin ingin MENGHAPUS SEMUA (${exams.length}) paket ujian?\n\nTindakan ini akan menghapus seluruh paket ujian beserta seluruh bank soal di dalamnya dari sistem dan Cloud Firestore.`
      )
    ) {
      onUpdateExams([]);
      setSelectedExamId('');
      setQuestionsPage(1);
      setSubmissionsPage(1);
    }
  };

  const handleSaveExam = (savedExam: Exam) => {
    const existing = exams.find((e) => e.id === savedExam.id);
    if (existing && !canAccessExam(existing)) {
      alert('Akses Ditolak: Anda tidak memiliki hak akses untuk mengubah paket ujian ini.');
      return;
    }

    let normalizedExam = savedExam;
    if (isGuru && teacherSubjects.length > 0) {
      const matchedSubj = teacherSubjects.find(
        (ts) => ts.toLowerCase() === (savedExam.subject || '').trim().toLowerCase()
      );
      if (matchedSubj) {
        normalizedExam = { ...savedExam, subject: matchedSubj };
      } else if (teacherSubjects.length === 1) {
        normalizedExam = { ...savedExam, subject: teacherSubjects[0] };
      } else {
        alert('Akses Ditolak: Mata pelajaran paket ujian harus sesuai dengan mata pelajaran yang Anda ampu.');
        return;
      }
    }

    persistSingleExam(normalizedExam);
    setSelectedExamId(normalizedExam.id);
  };

  const handleStartRenameExam = (exam: Exam) => {
    if (!canAccessExam(exam)) {
      alert('Akses Ditolak: Anda tidak memiliki hak akses untuk mengubah nama soal ini.');
      return;
    }
    setRenamingExamId(exam.id);
    setRenameExamDraft(exam.title || exam.subject || '');
  };

  const handleCancelRenameExam = () => {
    setRenamingExamId(null);
    setRenameExamDraft('');
  };

  const handleConfirmRenameExam = (exam: Exam) => {
    const cleanTitle = renameExamDraft.trim();
    if (!cleanTitle) {
      alert('Nama paket soal tidak boleh kosong.');
      return;
    }
    if (!canAccessExam(exam)) {
      alert('Akses Ditolak: Anda tidak memiliki hak akses untuk mengubah nama soal ini.');
      return;
    }
    handleSaveExam({
      ...exam,
      title: cleanTitle,
    });
    setRenamingExamId(null);
    setRenameExamDraft('');
  };

  const handleImportQuestions = (newQuestions: Question[]) => {
    if (!currentExam) return;
    const updatedExam: Exam = {
      ...currentExam,
      questions: newQuestions,
    };
    handleSaveExam(updatedExam);
  };

  const handleSetCorrectOption = (questionId: string, optKey: OptionKey) => {
    if (!currentExam) return;
    const updatedQuestions = currentExam.questions.map((q) => {
      if (q.id === questionId) {
        return {
          ...q,
          correctOption: optKey,
          optionScores: {
            A: optKey === 'A' ? 10 : 0,
            B: optKey === 'B' ? 10 : 0,
            C: optKey === 'C' ? 10 : 0,
            D: optKey === 'D' ? 10 : 0,
            E: optKey === 'E' ? 10 : 0,
          },
        };
      }
      return q;
    });
    handleSaveExam({
      ...currentExam,
      questions: updatedQuestions,
    });
  };

  const handleToggleCurrentExamWeightedScoring = (enableWeighted: boolean) => {
    if (!currentExam) return;
    let updatedQuestions = currentExam.questions;
    if (!enableWeighted) {
      updatedQuestions = currentExam.questions.map((q) => {
        const correctKey = q.correctOption || 'A';
        return {
          ...q,
          correctOption: correctKey,
          optionScores: {
            A: correctKey === 'A' ? 10 : 0,
            B: correctKey === 'B' ? 10 : 0,
            C: correctKey === 'C' ? 10 : 0,
            D: correctKey === 'D' ? 10 : 0,
            E: correctKey === 'E' ? 10 : 0,
          },
        };
      });
    }
    const updatedExam: Exam = {
      ...currentExam,
      useWeightedScoring: enableWeighted,
      questions: updatedQuestions,
    };
    handleSaveExam(updatedExam);
  };


  const handleApplyPresetCurrentExam = (preset: OptionScoreMap) => {
    if (!currentExam) return;
    const updatedQuestions = currentExam.questions.map((q) => ({
      ...q,
      optionScores: { ...preset },
    }));
    const updatedExam: Exam = {
      ...currentExam,
      defaultOptionScores: preset,
      questions: updatedQuestions,
    };
    handleSaveExam(updatedExam);
  };

  const handleStartEditQuestion = (question: Question) => {
    setEditingQuestionId(question.id);
    setEditQuestionDraft(JSON.parse(JSON.stringify(question)));
  };

  const handleCancelEditQuestion = () => {
    setEditingQuestionId(null);
    setEditQuestionDraft(null);
  };

  const handleSaveQuestionDraft = () => {
    if (!currentExam || !editQuestionDraft) return;
    const updatedQuestions = currentExam.questions.map((q) =>
      q.id === editQuestionDraft.id ? editQuestionDraft : q
    );
    handleSaveExam({
      ...currentExam,
      questions: updatedQuestions,
    });
    setEditingQuestionId(null);
    setEditQuestionDraft(null);
  };

  const handleDeleteQuestion = (questionId: string) => {
    if (!currentExam) return;
    if (confirm('Apakah Anda yakin ingin menghapus butir soal ini?')) {
      const updatedQuestions = currentExam.questions
        .filter((q) => q.id !== questionId)
        .map((q, idx) => ({ ...q, number: idx + 1 }));
      handleSaveExam({
        ...currentExam,
        questions: updatedQuestions,
      });
      if (editingQuestionId === questionId) {
        setEditingQuestionId(null);
        setEditQuestionDraft(null);
      }
    }
  };

  const handleAddNewQuestionToCurrentExam = () => {
    if (!currentExam) return;
    const newNum = currentExam.questions.length + 1;
    const newQ: Question = {
      id: `q-custom-${Date.now()}`,
      number: newNum,
      text: 'Tuliskan teks pertanyaan / stimulus baru di sini...',
      options: [
        { key: 'A', text: 'Pilihan jawaban A' },
        { key: 'B', text: 'Pilihan jawaban B' },
        { key: 'C', text: 'Pilihan jawaban C' },
        { key: 'D', text: 'Pilihan jawaban D' },
        { key: 'E', text: 'Pilihan jawaban E' },
      ],
      correctOption: 'A',
      optionScores: { A: 10, B: 0, C: 0, D: 0, E: 0 },
      explanation: '',
    };
    const updatedQuestions = [...currentExam.questions, newQ];
    handleSaveExam({
      ...currentExam,
      questions: updatedQuestions,
    });
    setEditingQuestionId(newQ.id);
    setEditQuestionDraft(newQ);
    const lastPage = Math.ceil(updatedQuestions.length / questionsPerPage);
    setQuestionsPage(lastPage);
  };

  // Sorting handlers & UI renderers for Submissions (Riwayat Nilai Siswa)
  const handleSortSubmission = (key: SubmissionSortKey) => {
    if (submissionSortKey === key) {
      if (submissionSortDir === 'asc') {
        setSubmissionSortDir('desc');
      } else {
        setSubmissionSortKey(null);
        setSubmissionSortDir('asc');
      }
    } else {
      setSubmissionSortKey(key);
      if (key === 'finalScoreScale100' || key === 'tabSwitchCount' || key === 'submittedAt') {
        setSubmissionSortDir('desc');
      } else {
        setSubmissionSortDir('asc');
      }
    }
    setSubmissionsPage(1);
  };

  const getSubmissionSortLabel = (key: SubmissionSortKey) => {
    switch (key) {
      case 'no':
        return 'No';
      case 'studentName':
        return 'Nama Siswa';
      case 'studentNisn':
        return 'NISN';
      case 'studentClass':
        return 'Kelas';
      case 'subject':
        return 'Mata Pelajaran';
      case 'finalScoreScale100':
        return 'Nilai Akhir';
      case 'isPassed':
        return 'Status';
      case 'tabSwitchCount':
        return 'Pelanggaran';
      case 'submittedAt':
        return 'Waktu Selesai';
    }
  };

  const renderSubmissionSortHeader = (
    key: SubmissionSortKey,
    label: string,
    align: 'left' | 'center' | 'right' = 'left',
    extraClasses: string = ''
  ) => {
    const isActive = submissionSortKey === key;
    return (
      <th
        onClick={() => handleSortSubmission(key)}
        className={`py-3 px-3.5 cursor-pointer select-none transition-colors group hover:bg-slate-100/90 dark:hover:bg-slate-700/60 ${
          isActive
            ? 'bg-blue-50/80 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
            : 'text-slate-600 dark:text-slate-300'
        } ${extraClasses}`}
        title={`Klik untuk mengurutkan berdasarkan ${label} ${
          isActive
            ? submissionSortDir === 'asc'
              ? '(Naik / A-Z, klik untuk Turun / Z-A)'
              : '(Turun / Z-A, klik untuk reset urutan)'
            : '(Klik untuk mengurutkan)'
        }`}
      >
        <div
          className={`flex items-center gap-1.5 ${
            align === 'center' ? 'justify-center' : align === 'right' ? 'justify-end' : 'justify-start'
          }`}
        >
          <span>{label}</span>
          <span
            className={`inline-flex items-center justify-center transition-transform ${
              isActive
                ? 'text-blue-600 dark:text-blue-400 font-bold'
                : 'text-slate-400 opacity-40 group-hover:opacity-100 group-hover:text-slate-600 dark:group-hover:text-slate-200'
            }`}
          >
            {isActive ? (
              submissionSortDir === 'asc' ? (
                <ArrowUp className="w-3.5 h-3.5 stroke-[2.5]" />
              ) : (
                <ArrowDown className="w-3.5 h-3.5 stroke-[2.5]" />
              )
            ) : (
              <ArrowUpDown className="w-3.5 h-3.5" />
            )}
          </span>
        </div>
      </th>
    );
  };

  // Sorting handlers & UI renderers for Students (Daftar Siswa)
  const handleSortStudent = (key: StudentSortKey) => {
    if (studentSortKey === key) {
      if (studentSortDir === 'asc') {
        setStudentSortDir('desc');
      } else {
        setStudentSortKey(null);
        setStudentSortDir('asc');
      }
    } else {
      setStudentSortKey(key);
      setStudentSortDir('asc');
    }
    setStudentsPage(1);
  };

  const getStudentSortLabel = (key: StudentSortKey) => {
    switch (key) {
      case 'no':
        return 'No';
      case 'nisn':
        return 'NISN';
      case 'name':
        return 'Nama Lengkap';
      case 'studentClass':
        return 'Kelas';
      case 'isActive':
        return 'Status Izin';
    }
  };

  const renderStudentSortHeader = (
    key: StudentSortKey,
    label: string,
    align: 'left' | 'center' | 'right' = 'left',
    extraClasses: string = ''
  ) => {
    const isActive = studentSortKey === key;
    return (
      <th
        onClick={() => handleSortStudent(key)}
        className={`py-3 px-3.5 cursor-pointer select-none transition-colors group hover:bg-slate-100/90 dark:hover:bg-slate-700/60 ${
          isActive
            ? 'bg-blue-50/80 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
            : 'text-slate-600 dark:text-slate-300'
        } ${extraClasses}`}
        title={`Klik untuk mengurutkan berdasarkan ${label} ${
          isActive
            ? studentSortDir === 'asc'
              ? '(Naik / A-Z, klik untuk Turun / Z-A)'
              : '(Turun / Z-A, klik untuk reset urutan)'
            : '(Klik untuk mengurutkan)'
        }`}
      >
        <div
          className={`flex items-center gap-1.5 ${
            align === 'center' ? 'justify-center' : align === 'right' ? 'justify-end' : 'justify-start'
          }`}
        >
          <span>{label}</span>
          <span
            className={`inline-flex items-center justify-center transition-transform ${
              isActive
                ? 'text-blue-600 dark:text-blue-400 font-bold'
                : 'text-slate-400 opacity-40 group-hover:opacity-100 group-hover:text-slate-600 dark:group-hover:text-slate-200'
            }`}
          >
            {isActive ? (
              studentSortDir === 'asc' ? (
                <ArrowUp className="w-3.5 h-3.5 stroke-[2.5]" />
              ) : (
                <ArrowDown className="w-3.5 h-3.5 stroke-[2.5]" />
              )
            ) : (
              <ArrowUpDown className="w-3.5 h-3.5" />
            )}
          </span>
        </div>
      </th>
    );
  };

  const handleExportExcel = () => {
    const targetExam =
      submissionExamFilter !== 'ALL'
        ? accessibleExams.find((e) => e.id === submissionExamFilter) || currentExam
        : currentExam;
    if (!targetExam) return;
    exportExamResultsToExcel(targetExam, relevantSubmissions);
  };

  // Submissions CRUD & selection actions
  const handleDeleteSubmission = async (subId: string) => {
    const target = submissions.find((s) => s.id === subId);
    if (!target) return;

    const studentName = target.studentName || 'Siswa ini';
    const studentNisn = target.studentNisn || '-';

    if (
      confirm(
        `Reset ujian & hapus data riwayat nilai siswa "${studentName}" (NISN: ${studentNisn})?\n\nTindakan ini akan:\n1. Menghapus riwayat nilai dari sistem & Cloud Firestore secara permanen\n2. Membuka blokir 1x pengerjaan agar siswa dapat login kembali\n3. Mereset timer ujian dari awal sehingga siswa dapat mengerjakan ulang dengan waktu penuh.`
      )
    ) {
      if (onResetStudentSubmission) {
        await onResetStudentSubmission(target);
      } else {
        const updated = submissions.filter((s) => s.id !== subId);
        onUpdateSubmissions(updated);
      }
      setSelectedSubmissionIds((prev) => prev.filter((id) => id !== subId));
      alert(`✅ Riwayat nilai siswa "${studentName}" berhasil dihapus dan akses ujian telah direset! Siswa dapat login kembali untuk mengerjakan ujian.`);
    }
  };

  const isAllCurrentPageSubmissionsSelected =
    paginatedSubmissions.length > 0 &&
    paginatedSubmissions.every((s) => selectedSubmissionIds.includes(s.id));

  const toggleSelectCurrentPageSubmissions = () => {
    if (isAllCurrentPageSubmissionsSelected) {
      const pageIdSet = new Set(paginatedSubmissions.map((s) => s.id));
      setSelectedSubmissionIds((prev) => prev.filter((id) => !pageIdSet.has(id)));
    } else {
      const combined = Array.from(
        new Set([...selectedSubmissionIds, ...paginatedSubmissions.map((s) => s.id)])
      );
      setSelectedSubmissionIds(combined);
    }
  };

  const selectAllFilteredSubmissions = () => {
    const combined = Array.from(
      new Set([...selectedSubmissionIds, ...relevantSubmissions.map((s) => s.id)])
    );
    setSelectedSubmissionIds(combined);
  };

  const isAllFilteredSubmissionsSelected =
    relevantSubmissions.length > 0 &&
    relevantSubmissions.every((s) => selectedSubmissionIds.includes(s.id));

  const toggleSelectAllFilteredSubmissions = () => {
    if (isAllFilteredSubmissionsSelected) {
      const filteredIdSet = new Set(relevantSubmissions.map((s) => s.id));
      setSelectedSubmissionIds((prev) => prev.filter((id) => !filteredIdSet.has(id)));
    } else {
      const combined = Array.from(
        new Set([...selectedSubmissionIds, ...relevantSubmissions.map((s) => s.id)])
      );
      setSelectedSubmissionIds(combined);
    }
  };

  const toggleSelectSubmission = (id: string) => {
    setSelectedSubmissionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleDeleteSelectedSubmissions = async () => {
    if (selectedSubmissionIds.length === 0) return;
    const toDeleteTargets = submissions.filter((s) => selectedSubmissionIds.includes(s.id));

    if (
      confirm(
        `⚠️ Hapus ${selectedSubmissionIds.length} data riwayat nilai siswa yang dipilih dan IZINKAN SEMUA SISWA TERPILIH MENGERJAKAN ULANG?\n\nData lembar jawaban akan dihapus secara permanen dari Cloud Firestore dan blokir 1x pengerjaan akan dibuka untuk siswa yang dipilih.`
      )
    ) {
      if (onDeleteMultipleSubmissions) {
        await onDeleteMultipleSubmissions(toDeleteTargets);
      } else {
        const toDeleteSet = new Set(selectedSubmissionIds);
        const updated = submissions.filter((s) => !toDeleteSet.has(s.id));
        onUpdateSubmissions(updated);
      }
      setSelectedSubmissionIds([]);
      alert(`✅ Sebanyak ${toDeleteTargets.length} riwayat nilai berhasil dihapus dan akses ujian siswa telah direset.`);
    }
  };

  const handleDeleteAllSubmissions = async () => {
    if (!isAdmin) {
      alert('Akses Ditolak: Hanya Administrator yang berhak menghapus seluruh riwayat nilai siswa.');
      return;
    }
    if (submissions.length === 0) {
      alert('Belum ada data riwayat nilai siswa untuk dihapus.');
      return;
    }
    if (
      confirm(
        `⚠️ PERINGATAN: Apakah Anda yakin ingin MENGHAPUS SEMUA (${submissions.length}) data riwayat nilai ujian siswa?\n\nTindakan ini akan menghapus seluruh rekaman lembar jawaban dan nilai dari sistem dan Cloud Firestore, serta mengizinkan semua siswa untuk mengerjakan kembali jika paket ujian aktif.`
      )
    ) {
      if (onClearAllSubmissions) {
        await onClearAllSubmissions();
      } else {
        onUpdateSubmissions([]);
      }
      setSelectedSubmissionIds([]);
      alert('✅ Seluruh data riwayat nilai berhasil dihapus dan akses ujian telah direset.');
    }
  };

  // Student CRUD actions
  const handleSaveStudent = (saved: RegisteredStudent) => {
    if (!isAdmin) return;
    const exists = students.some((s) => s.id === saved.id || s.nisn === saved.nisn);
    let updated: RegisteredStudent[];
    if (exists) {
      updated = students.map((s) => (s.id === saved.id || s.nisn === saved.nisn ? saved : s));
    } else {
      updated = [saved, ...students];
    }
    onUpdateStudents(updated);
  };

  const handleBatchImportStudents = (newStudents: RegisteredStudent[]) => {
    if (!isAdmin) return;
    const existingNisns = new Set(students.map((s) => s.nisn));
    const toAdd = newStudents.filter((s) => !existingNisns.has(s.nisn));
    const updated = [...toAdd, ...students];
    onUpdateStudents(updated);
  };

  const handleToggleStudentActive = (studentId: string) => {
    if (!canToggleStudentStatus) return;
    const updated = students.map((s) => (s.id === studentId ? { ...s, isActive: !s.isActive } : s));
    onUpdateStudents(updated);
  };

  const handleDeleteStudent = (studentId: string) => {
    if (!isAdmin) return;
    if (confirm('Hapus siswa ini dari daftar peserta ujian terverifikasi?')) {
      const updated = students.filter((s) => s.id !== studentId);
      onUpdateStudents(updated);
      setSelectedStudentIds((prev) => prev.filter((id) => id !== studentId));
    }
  };

  const isAllCurrentPageStudentsSelected =
    paginatedStudents.length > 0 &&
    paginatedStudents.every((s) => selectedStudentIds.includes(s.id));

  const toggleSelectCurrentPageStudents = () => {
    if (isAllCurrentPageStudentsSelected) {
      const pageIdSet = new Set(paginatedStudents.map((s) => s.id));
      setSelectedStudentIds((prev) => prev.filter((id) => !pageIdSet.has(id)));
    } else {
      const combined = Array.from(
        new Set([...selectedStudentIds, ...paginatedStudents.map((s) => s.id)])
      );
      setSelectedStudentIds(combined);
    }
  };

  const selectAllFilteredStudents = () => {
    const combined = Array.from(
      new Set([...selectedStudentIds, ...filteredStudents.map((s) => s.id)])
    );
    setSelectedStudentIds(combined);
  };

  const isAllFilteredStudentsSelected =
    filteredStudents.length > 0 &&
    filteredStudents.every((s) => selectedStudentIds.includes(s.id));

  const toggleSelectAllFilteredStudents = () => {
    if (isAllFilteredStudentsSelected) {
      const filteredIdSet = new Set(filteredStudents.map((s) => s.id));
      setSelectedStudentIds((prev) => prev.filter((id) => !filteredIdSet.has(id)));
    } else {
      const combined = Array.from(
        new Set([...selectedStudentIds, ...filteredStudents.map((s) => s.id)])
      );
      setSelectedStudentIds(combined);
    }
  };

  const toggleSelectStudent = (id: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleDeleteSelectedStudents = () => {
    if (!isAdmin) return;
    if (selectedStudentIds.length === 0) return;
    if (
      confirm(
        `Hapus ${selectedStudentIds.length} data siswa yang dipilih secara permanen dari sistem dan Cloud Firestore?`
      )
    ) {
      const toDeleteSet = new Set(selectedStudentIds);
      const updated = students.filter((s) => !toDeleteSet.has(s.id));
      onUpdateStudents(updated);
      setSelectedStudentIds([]);
    }
  };

  const handleDeleteAllStudents = () => {
    if (!isAdmin) return;
    if (students.length === 0) {
      alert('Belum ada data siswa untuk dihapus.');
      return;
    }
    if (
      confirm(
        `⚠️ PERINGATAN: Apakah Anda yakin ingin MENGHAPUS SEMUA (${students.length}) data siswa?\n\nTindakan ini akan menghapus seluruh data siswa dari sistem dan Cloud Firestore.`
      )
    ) {
      onUpdateStudents([]);
      setSelectedStudentIds([]);
    }
  };

  const handleBulkSetStudentStatus = (isActive: boolean) => {
    if (!canToggleStudentStatus) return;
    if (selectedStudentIds.length === 0) return;
    const toUpdateSet = new Set(selectedStudentIds);
    const updated = students.map((s) =>
      toUpdateSet.has(s.id) ? { ...s, isActive } : s
    );
    onUpdateStudents(updated);
  };

  const handleExportStudentsCSV = () => {
    const headers = 'NISN,Nama Siswa,Kelas,Password/PIN,Status,Jenis Kelamin\n';
    const rows = students
      .map(
        (s) =>
          `"${s.nisn}","${s.name}","${s.studentClass}","${s.password || '-'}","${
            s.isActive ? 'Aktif' : 'Nonaktif'
          }","${s.gender || 'L'}"`
      )
      .join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Daftar_Siswa_CBT_SMAN1_Batu_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };

  // Account Management CRUD actions
  const handleSaveAccount = (saved: AdminAccount) => {
    const exists = adminAccounts.some((a) => a.id === saved.id || a.username === saved.username);
    let updated: AdminAccount[];
    if (exists) {
      updated = adminAccounts.map((a) =>
        a.id === saved.id || a.username === saved.username ? saved : a
      );
    } else {
      updated = [saved, ...adminAccounts];
    }
    onUpdateAdminAccounts(updated);
  };

  const handleDeleteAccount = (accId: string) => {
    if (adminAccounts.length <= 1) {
      alert('Minimal harus ada 1 akun Admin aktif dalam sistem.');
      return;
    }
    const target = adminAccounts.find((a) => a.id === accId);
    if (confirm(`Hapus akun admin/guru "${target?.name} (${target?.username})"?`)) {
      const updated = adminAccounts.filter((a) => a.id !== accId);
      onUpdateAdminAccounts(updated);
    }
  };

  const togglePasswordVisibility = (id: string) => {
    setShowPasswordsMap((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  // Distinct classes present in registered students only (filter dinamis mengikuti isi data)
  const availableStudentClasses = React.useMemo(() => {
    const classSet = new Set<string>();
    students.forEach((s) => {
      if (s.studentClass && s.studentClass.trim()) {
        classSet.add(s.studentClass.trim());
      }
    });
    return sortClassList(Array.from(classSet));
  }, [students]);

  // Unique submissions for the currently selected exam filter
  const uniqueSubmissionsForExam = React.useMemo(() => {
    const seen = new Set<string>();
    const uniqueList: StudentExamSubmission[] = [];
    for (const sub of accessibleSubmissions) {
      const matchExam =
        submissionExamFilter === 'ALL'
          ? true
          : sub.examId === submissionExamFilter ||
            ((submissionExamFilter === 'exam-ct-inf-x-30' || submissionExamFilter === 'exam-ct-informatika-30') &&
              (sub.examId === 'exam-ct-inf-x-30' || sub.examId === 'exam-ct-informatika-30'));
      if (!matchExam) continue;

      const normExamId = sub.examId.replace('exam-ct-informatika-30', 'exam-ct-inf-x-30');
      const key = `${sub.studentNisn.trim()}_${normExamId}`;
      if (!seen.has(key)) {
        seen.add(key);
        uniqueList.push(sub);
      }
    }
    return uniqueList;
  }, [accessibleSubmissions, submissionExamFilter]);

  // Distinct classes present in submissions for current exam filter (filter dinamis mengikuti isi data)
  const availableSubmissionClasses = React.useMemo(() => {
    const classSet = new Set<string>();
    uniqueSubmissionsForExam.forEach((s) => {
      if (s.studentClass && s.studentClass.trim()) {
        classSet.add(s.studentClass.trim());
      }
    });
    return sortClassList(Array.from(classSet));
  }, [uniqueSubmissionsForExam]);

  // Reset filter jika kelas yang dipilih sudah tidak ada lagi di data
  useEffect(() => {
    if (studentClassFilter !== 'ALL' && !availableStudentClasses.includes(studentClassFilter)) {
      setStudentClassFilter('ALL');
    }
  }, [availableStudentClasses, studentClassFilter]);

  useEffect(() => {
    if (selectedClassFilter !== 'ALL' && !availableSubmissionClasses.includes(selectedClassFilter)) {
      setSelectedClassFilter('ALL');
    }
  }, [availableSubmissionClasses, selectedClassFilter]);

  // Navigation items with "Manajemen Akun" (Khusus Administrator)
  const navItems = [
    {
      id: 'exams' as AdminTab,
      label: 'Paket Ujian',
      icon: BookOpen,
      badge: `${accessibleExams.length}`,
    },
    {
      id: 'live' as AdminTab,
      label: 'Live Monitor',
      icon: Radio,
      badge: 'LIVE',
    },
    {
      id: 'questions' as AdminTab,
      label: 'Editor Bank Soal',
      icon: ListOrdered,
      badge: currentExam ? `${currentExam.questions.length}` : undefined,
    },
    {
      id: 'students' as AdminTab,
      label: 'Data Siswa',
      icon: GraduationCap,
      badge: `${students.length}`,
    },
    {
      id: 'submissions' as AdminTab,
      label: 'Riwayat Siswa',
      icon: Users,
      badge: `${accessibleSubmissions.length}`,
    },
    ...(isAdmin
      ? [
          {
            id: 'accounts' as AdminTab,
            label: 'Manajemen Akun',
            icon: UserCog,
            badge: `${adminAccounts.length}`,
          },
        ]
      : []),
  ];

  const renderSimpleNav = () => (
    <nav className="space-y-1">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            id={`admin-nav-${item.id}`}
            onClick={() => {
              setActiveTab(item.id);
              setIsMobileDrawerOpen(false);
            }}
            className={`w-full text-left px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-3 text-xs transition-all cursor-pointer ${
              isActive
                ? 'bg-blue-600 text-white font-semibold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? 'text-white' : item.id === 'live' ? 'text-rose-500 animate-pulse' : 'text-slate-400 dark:text-slate-500'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </div>

            {item.id === 'live' ? (
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-black tracking-wider uppercase shrink-0 flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-rose-500 text-white shadow-xs'
                    : 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping"></span>
                <span>LIVE</span>
              </span>
            ) : item.badge ? (
              <span
                className={`text-[11px] px-2 py-0.5 rounded-full font-bold shrink-0 ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {item.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6">
      {/* Mobile Drawer Backdrop */}
      {isMobileDrawerOpen && (
        <div
          onClick={() => setIsMobileDrawerOpen(false)}
          className="fixed inset-0 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs z-50 lg:hidden transition-opacity"
        />
      )}

      {/* Mobile Sidebar Drawer */}
      <aside
        className={`fixed top-0 left-0 bottom-0 w-64 bg-white dark:bg-slate-900 z-50 p-4 shadow-2xl border-r border-slate-200 dark:border-slate-800 transition-transform duration-300 ease-in-out lg:hidden flex flex-col justify-between ${
          isMobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="flex justify-between items-center mb-3 pb-2 border-b border-slate-100 dark:border-slate-800">
            <span className="font-bold text-xs text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Menu Navigasi
            </span>
            <button
              onClick={() => setIsMobileDrawerOpen(false)}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          {renderSimpleNav()}
        </div>

        {/* Mobile Logged In User Info */}
        {currentAdmin && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{currentAdmin.name}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{currentAdmin.role}</p>
                {isGuru && teacherSubjects.length > 0 && (
                  <p className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold truncate">
                    {teacherSubjects.join(', ')}
                  </p>
                )}
              </div>
              <button
                onClick={onLogoutAdmin}
                className="p-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl"
                title="Keluar / Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* Main Layout (Sidebar + Content) */}
      <div className="flex gap-5 items-start">
        {/* Simple Desktop Left Sidebar */}
        <aside
          className={`hidden lg:flex flex-col justify-between bg-white dark:bg-slate-900 rounded-3xl p-3 border border-slate-200/90 dark:border-slate-800 shadow-sm transition-all duration-300 sticky top-20 shrink-0 ${
            isSidebarOpen ? 'w-56' : 'w-0 p-0 border-0 opacity-0 overflow-hidden pointer-events-none'
          }`}
        >
          {isSidebarOpen && (
            <>
              {renderSimpleNav()}

              {/* Logged in Admin indicator */}
              {currentAdmin && (
                <div className="mt-6 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="px-2.5 py-2 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700/60">
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 pr-1">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {currentAdmin.name}
                        </p>
                        <span className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold block truncate">
                          {currentAdmin.role}
                        </span>
                        {isGuru && teacherSubjects.length > 0 && (
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 block truncate" title={teacherSubjects.join(', ')}>
                            Mapel: {teacherSubjects.join(', ')}
                          </span>
                        )}
                      </div>
                      <button
                        onClick={onLogoutAdmin}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl transition-colors cursor-pointer"
                        title="Keluar / Kunci Panel Admin"
                      >
                        <LogOut className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 space-y-4">
          {/* Top Control Bar */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 border border-slate-200/90 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-4">
            {/* Left: Sidebar Toggle Button + Page Title */}
            <div className="flex items-center gap-3">
              {/* Desktop Toggle Button */}
              <button
                id="toggle-sidebar-btn"
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                className="hidden lg:flex items-center justify-center p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors cursor-pointer shadow-xs"
                title={isSidebarOpen ? 'Sembunyikan Sidebar' : 'Tampilkan Sidebar'}
              >
                {isSidebarOpen ? (
                  <PanelLeftClose className="w-4 h-4" />
                ) : (
                  <PanelLeftOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                )}
              </button>

              {/* Mobile Drawer Trigger Button */}
              <button
                onClick={() => setIsMobileDrawerOpen(true)}
                className="lg:hidden flex items-center justify-center p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors cursor-pointer shadow-xs"
                title="Buka Menu Navigasi"
              >
                <Menu className="w-4 h-4" />
              </button>

              <div>
                <h2 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white tracking-tight">
                  {activeTab === 'exams' && 'Paket Ujian'}
                  {activeTab === 'live' && 'Pemantauan Ujian Realtime (Live Proctor)'}
                  {activeTab === 'questions' && 'Editor Bank Soal'}
                  {activeTab === 'students' && 'Data Siswa & Hak Akses Login'}
                  {activeTab === 'submissions' && 'Riwayat Nilai Siswa'}
                  {activeTab === 'accounts' && 'Manajemen Akun Admin & Guru'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block">
                  {activeTab === 'exams' && 'Daftar paket ujian, token, status aktif, pengaturan KKM, dan kunci waktu selesai.'}
                  {activeTab === 'live' && 'Pantau layar siswa secara langsung, deteksi kecurangan, jawaban benar/salah, dan progres pengerjaan (Quizizz Pro).'}
                  {activeTab === 'questions' && 'Kelola soal dan pembobotan skor opsi jawaban A - E.'}
                  {activeTab === 'students' && 'Kelola daftar siswa yang ditentukan dan berhak login ke sistem ujian CBT.'}
                  {activeTab === 'submissions' && 'Rekapitulasi lembar jawaban siswa dan ekspor Excel.'}
                  {activeTab === 'accounts' && 'Kelola akun guru pengampu, proktor, serta username dan password admin.'}
                </p>
              </div>
            </div>

            {/* Right: Action Buttons */}
            <div className="flex items-center gap-2 flex-wrap">
              {/* Select Exam Dropdown when on Exams or Questions */}
              {(activeTab === 'exams' || activeTab === 'questions') && accessibleExams.length > 0 && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-400 dark:text-slate-500 hidden md:inline">Paket:</span>
                  <select
                    value={selectedExamId}
                    onChange={(e) => {
                      setSelectedExamId(e.target.value);
                      setQuestionsPage(1);
                      setSubmissionsPage(1);
                    }}
                    className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white rounded-xl px-3 py-1.5 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none max-w-[200px] sm:max-w-xs truncate"
                  >
                    {accessibleExams.map((e) => (
                      <option key={e.id} value={e.id} className="dark:bg-slate-800">
                        {formatExamLabel(e)} ({e.questions.length} Soal &bull; Token: {e.token})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {activeTab === 'exams' && (
                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <button
                      onClick={handleDeleteAllExams}
                      disabled={exams.length === 0}
                      className={`text-xs font-semibold px-3 py-2 rounded-xl border flex items-center gap-1.5 transition-all ${
                        exams.length === 0
                          ? 'text-slate-300 dark:text-slate-600 border-slate-100 dark:border-slate-800 cursor-not-allowed'
                          : 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 border-rose-200 dark:border-rose-800 hover:border-rose-300 cursor-pointer'
                      }`}
                      title="Hapus seluruh paket ujian di sistem"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Hapus All</span>
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setEditingExam(null);
                      setIsEditorOpen(true);
                    }}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs px-4 py-2 rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span className="hidden sm:inline">Buat Ujian Baru</span>
                  </button>
                </div>
              )}

              {activeTab === 'questions' && (
                <button
                  onClick={() => setIsWordImportOpen(true)}
                  disabled={!currentExam}
                  className="bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer transition-all shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Upload className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span className="hidden sm:inline">Import Word (.docx)</span>
                </button>
              )}

              {activeTab === 'students' && (
                <div className="flex items-center gap-2">
                  {isAdmin ? (
                    <>
                      <button
                        onClick={() => setIsStudentBatchImportOpen(true)}
                        className="bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer transition-all shadow-xs"
                        title="Import data siswa sekaligus dari Excel / CSV"
                      >
                        <Upload className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span className="hidden sm:inline">Import Cepat (Batch)</span>
                      </button>

                      <button
                        onClick={() => {
                          setEditingStudent(null);
                          setIsStudentEditorOpen(true);
                        }}
                        className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs px-4 py-2 rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>Tambah Siswa</span>
                      </button>
                    </>
                  ) : (
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-semibold">
                      <Lock className="w-3.5 h-3.5" />
                      <span>{isGuru ? 'Kelola Status Aktif/Nonaktif' : 'Mode Baca Siswa'}</span>
                    </div>
                  )}
                </div>
              )}

              {isAdmin && activeTab === 'accounts' && (
                <button
                  onClick={() => {
                    setEditingAccount(null);
                    setIsAccountEditorOpen(true);
                  }}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs px-4 py-2 rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Akun Baru</span>
                </button>
              )}
            </div>
          </div>

          {/* TAB 1: MANAJEMEN PAKET UJIAN */}
          {activeTab === 'exams' && (
            <div className="space-y-4">
              {/* Teacher Scope Banner */}
              {isGuru && (
                <div className="bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0 mt-0.5">
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <div className="space-y-1">
                      <p className="font-bold text-slate-900 dark:text-white">
                        Mode Guru Pengampu: {currentAdmin?.name}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        Hanya paket ujian sesuai mata pelajaran Anda yang ditampilkan. Anda dapat mengubah nama paket soal, token, status aktif, KKM, durasi, dan kunci waktu selesai untuk paket mapel Anda.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {teacherSubjects.length > 0 ? (
                      teacherSubjects.map((subj) => (
                        <span
                          key={subj}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-blue-600 text-white font-bold text-[11px] shadow-xs"
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>{subj}</span>
                        </span>
                      ))
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 font-bold text-[11px]">
                        Belum ada mapel terdaftar di akun Anda
                      </span>
                    )}
                  </div>
                </div>
              )}

              {accessibleExams.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-3xl p-12 text-center border border-slate-200 dark:border-slate-800 shadow-xs">
                  <div className="w-16 h-16 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 rounded-2xl flex items-center justify-center mx-auto mb-4">
                    <BookOpen className="w-8 h-8" />
                  </div>
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-1">
                    {isGuru
                      ? `Belum Ada Paket Ujian: ${teacherSubjects.join(', ') || 'Mapel Anda'}`
                      : 'Belum Ada Paket Ujian'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mb-6">
                    {isGuru
                      ? 'Belum ada paket ujian untuk mata pelajaran yang Anda ampu. Klik tombol di bawah untuk membuat paket ujian baru.'
                      : 'Semua paket ujian telah dihapus atau belum dibuat. Klik tombol di bawah untuk membuat paket ujian baru.'}
                  </p>
                  <button
                    onClick={() => {
                      setEditingExam(null);
                      setIsEditorOpen(true);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Buat Paket Ujian Baru
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {paginatedExams.map((exam) => {
                  const count = exam.questions.length;
                  const examSubmissions = accessibleSubmissions.filter((s) => s.examId === exam.id);
                  const isLocked = exam.blockEarlyExit !== false;
                  const isRenaming = renamingExamId === exam.id;

                  return (
                    <div
                      key={exam.id}
                      className={`bg-white dark:bg-slate-900 rounded-3xl p-5 border shadow-xs flex flex-col justify-between transition-all ${
                        exam.isActive
                          ? 'border-blue-300 dark:border-blue-800/80 ring-1 ring-blue-100 dark:ring-blue-950/40'
                          : 'border-slate-200 dark:border-slate-800 opacity-85'
                      }`}
                    >
                      <div>
                        {/* Top status, lock & token */}
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                                exam.isActive
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {exam.isActive ? 'Ujian Aktif' : 'Nonaktif'}
                            </span>

                            {/* Badge Kunci Waktu (Anak-anak tidak bisa keluar sebelum waktu selesai) */}
                            <button
                              type="button"
                              onClick={() => handleToggleBlockEarlyExit(exam.id)}
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 transition-colors cursor-pointer border ${
                                isLocked
                                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                              }`}
                              title={
                                isLocked
                                  ? 'Siswa tidak bisa keluar/kumpulkan sebelum waktu selesai. Klik untuk ubah.'
                                  : 'Siswa bebas keluar/kumpulkan kapan saja. Klik untuk ubah.'
                              }
                            >
                              <Lock className="w-3 h-3" />
                              <span>{isLocked ? 'Waktu Terkunci' : 'Bebas Keluar'}</span>
                            </button>

                            {/* Badge Batas 1x Mengerjakan (Siswa Tidak Bisa Mengerjakan 2x) */}
                            <button
                              type="button"
                              onClick={() => handleToggleDisallowMultipleAttempts(exam.id)}
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 transition-colors cursor-pointer border ${
                                exam.disallowMultipleAttempts !== false
                                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                              }`}
                              title={
                                exam.disallowMultipleAttempts !== false
                                  ? 'Siswa hanya bisa mengerjakan 1 kali (tidak bisa mengerjakan 2x). Klik untuk ubah.'
                                  : 'Siswa diizinkan mengulang ujian. Klik untuk batasi 1x.'
                              }
                            >
                              <ShieldAlert className="w-3 h-3" />
                              <span>{exam.disallowMultipleAttempts !== false ? '1x Pengerjaan' : 'Boleh Ulang'}</span>
                            </button>

                            {/* Badge Bobot / 1 Jawaban Benar */}
                            <button
                              type="button"
                              onClick={() => handleToggleExamWeightedScoring(exam.id)}
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 transition-colors cursor-pointer border ${
                                exam.useWeightedScoring === false
                                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                                  : 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                              }`}
                              title={
                                exam.useWeightedScoring === false
                                  ? 'Mode: 1 Jawaban Benar (Hanya opsi kunci bernilai 100%, opsi lain 0). Klik untuk aktifkan bobot opsi bertingkat.'
                                  : 'Mode: Bobot Opsi Bertingkat (Setiap opsi A-E memiliki poin). Klik untuk ubah ke 1 jawaban benar.'
                              }
                            >
                              <Sliders className="w-3 h-3" />
                              <span>{exam.useWeightedScoring === false ? '1 Jawaban Benar' : 'Bobot Opsi'}</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 px-2.5 py-0.5 rounded-lg font-mono text-xs font-bold shrink-0">
                            <Key className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                            <span>{exam.token}</span>
                          </div>
                        </div>

                        {/* Subject Pill & Editable Exam Title ("Nama Soal") */}
                        <div className="mb-3 space-y-1.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800 text-[10px] font-bold">
                              <BookOpen className="w-3 h-3" />
                              <span>{exam.subject}</span>
                            </span>
                          </div>

                          {isRenaming ? (
                            <div className="flex items-center gap-1.5 pt-0.5">
                              <input
                                type="text"
                                value={renameExamDraft}
                                onChange={(e) => setRenameExamDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleConfirmRenameExam(exam);
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    handleCancelRenameExam();
                                  }
                                }}
                                autoFocus
                                placeholder="Nama paket soal..."
                                className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 border border-blue-400 dark:border-blue-600 text-slate-900 dark:text-white rounded-xl px-2.5 py-1.5 text-xs font-bold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleConfirmRenameExam(exam)}
                                className="p-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer transition-colors"
                                title="Simpan nama soal"
                              >
                                <Save className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={handleCancelRenameExam}
                                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer transition-colors"
                                title="Batal"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="font-extrabold text-slate-900 dark:text-white text-base leading-snug">
                                {exam.title || exam.subject}
                              </h3>
                              <button
                                type="button"
                                onClick={() => handleStartRenameExam(exam)}
                                className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800/80 transition-colors cursor-pointer"
                                title="Ubah nama paket soal"
                              >
                                <Edit className="w-3 h-3" />
                                <span>Ubah Nama</span>
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Simplified Key Metrics Grid */}
                        <div className="grid grid-cols-2 gap-2 bg-slate-50 dark:bg-slate-800/70 p-3 rounded-2xl border border-slate-100 dark:border-slate-700/60 text-xs mb-3">
                          <div>
                            <span className="text-[11px] text-slate-400 block">Alokasi Durasi</span>
                            <span className="font-bold text-slate-800 dark:text-slate-200">{exam.durationMinutes} Menit</span>
                          </div>
                          <div>
                            <span className="text-[11px] text-slate-400 block">Standar KKM</span>
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">{exam.passingGrade}</span>
                          </div>
                          <div>
                            <span className="text-[11px] text-slate-400 block">Bank Soal</span>
                            <span className="font-bold text-blue-600 dark:text-blue-400">{count} Butir</span>
                          </div>
                          <div>
                            <span className="text-[11px] text-slate-400 block">Peserta Selesai</span>
                            <span className="font-bold text-slate-800 dark:text-slate-200">{examSubmissions.length} Siswa</span>
                          </div>
                        </div>

                        {/* Target Kelas & Rules summary */}
                        <div className="space-y-1 mb-3 text-[11px] text-slate-500 dark:text-slate-400">
                          <p className="truncate">
                            <strong className="text-slate-700 dark:text-slate-300">Target:</strong> {exam.gradeClass}
                          </p>
                          {exam.teacherName && (
                            <p className="truncate">
                              <strong className="text-slate-700 dark:text-slate-300">Pengampu:</strong> {exam.teacherName}
                            </p>
                          )}
                          <div className="flex items-center gap-2 flex-wrap">
                            <span>Kunci Waktu: <strong className={isLocked ? 'text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-slate-400'}>{isLocked ? 'Aktif' : 'Nonaktif'}</strong></span>
                            <span>&bull;</span>
                            <span>Acak: <strong>{exam.shuffleQuestions ? 'Ya' : 'Tidak'}</strong></span>
                            <span>&bull;</span>
                            <span>Nilai: <strong>{exam.showInstantScore ? 'Tampil' : 'Sembunyi'}</strong></span>
                          </div>
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                        <button
                          onClick={() => handleToggleExamActive(exam.id)}
                          className={`text-xs font-semibold px-3 py-1.5 rounded-xl border transition-colors cursor-pointer ${
                            exam.isActive
                              ? 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                              : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100'
                          }`}
                        >
                          {exam.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => {
                              setSelectedExamId(exam.id);
                              setActiveTab('live');
                            }}
                            className="p-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-xl border border-rose-200 dark:border-rose-900 transition-colors cursor-pointer"
                            title="Buka Live Proctor Monitor untuk paket ini"
                          >
                            <Radio className="w-4 h-4 animate-pulse" />
                          </button>
                          <button
                            onClick={() => {
                              setSelectedExamId(exam.id);
                              setActiveTab('questions');
                              setQuestionsPage(1);
                            }}
                            className="p-2 text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                            title="Buka Bank Soal"
                          >
                            <ListOrdered className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              setEditingExam(exam);
                              setIsEditorOpen(true);
                            }}
                            className="p-2 text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                            title="Edit Nama Soal, Token, KKM, Durasi & Pengaturan"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteExam(exam.id)}
                            className="p-2 text-slate-600 dark:text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                            title="Hapus Paket Ujian"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {accessibleExams.length > 6 && (
                <Pagination
                  currentPage={safeExamsPage}
                  totalItems={accessibleExams.length}
                  pageSize={examsPerPage}
                  pageSizeOptions={[6, 12, 24]}
                  onPageChange={(page) => setExamsPage(page)}
                  onPageSizeChange={(size) => {
                    setExamsPerPage(size);
                    setExamsPage(1);
                  }}
                  itemLabel="paket ujian"
                  className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xs"
                />
              )}
            </>
          )}
        </div>
      )}

          {/* TAB: LIVE PROCTORING MONITOR (QUIZIZZ PRO REALTIME) */}
          {activeTab === 'live' && (
            <LiveMonitorTab
              exams={accessibleExams}
              selectedExamId={selectedExamId}
              onSelectExam={(id) => setSelectedExamId(id)}
              onSwitchToExamsTab={() => setActiveTab('exams')}
              submissions={accessibleSubmissions}
              onResetStudentSubmission={onResetStudentSubmission}
            />
          )}

          {/* TAB 2: EDITOR BANK SOAL */}
          {activeTab === 'questions' && currentExam && (
            <div className="space-y-5">
              {/* Active Exam Name & Inline Rename Banner */}
              <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-bold">
                      <BookOpen className="w-3 h-3" />
                      <span>{currentExam.subject}</span>
                    </span>
                    <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400">
                      Token: {currentExam.token}
                    </span>
                  </div>

                  {renamingExamId === currentExam.id ? (
                    <div className="flex items-center gap-2 pt-1 max-w-xl">
                      <input
                        type="text"
                        value={renameExamDraft}
                        onChange={(e) => setRenameExamDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleConfirmRenameExam(currentExam);
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            handleCancelRenameExam();
                          }
                        }}
                        autoFocus
                        placeholder="Masukkan nama paket soal..."
                        className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 border border-blue-400 dark:border-blue-600 text-slate-900 dark:text-white rounded-xl px-3 py-1.5 text-xs sm:text-sm font-bold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleConfirmRenameExam(currentExam)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 shadow-xs cursor-pointer transition-colors"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Simpan</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCancelRenameExam}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold cursor-pointer transition-colors"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <h3 className="font-extrabold text-slate-900 dark:text-white text-sm sm:text-base truncate">
                      {currentExam.title || currentExam.subject}
                    </h3>
                  )}
                </div>

                {renamingExamId !== currentExam.id && (
                  <button
                    type="button"
                    onClick={() => handleStartRenameExam(currentExam)}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800 transition-colors cursor-pointer"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>Ubah Nama Soal</span>
                  </button>
                )}
              </div>
              {/* Quick Bobot Presets / Scoring Mode Banner */}
              <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
                {currentExam.useWeightedScoring === false ? (
                  <>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-300/70 dark:border-emerald-800">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Bobot Jawaban: TIDAK AKTIF (1 Jawaban Benar)
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          (Standar CBT 100% Poin)
                        </span>
                      </div>
                      <p className="text-slate-500 dark:text-slate-400 text-[11px]">
                        Hanya 1 opsi kunci yang mendapat nilai penuh (100%), pilihan lain bernilai 0. Klik tombol <strong>Pilih Kunci</strong> pada butir soal di bawah untuk mengubah kunci jawaban.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleToggleCurrentExamWeightedScoring(true)}
                        className="bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-600 dark:hover:text-blue-400 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-blue-300 px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer shadow-xs flex items-center gap-1.5"
                        title="Ubah sistem penilaian ke sistem bobot nilai bertingkat"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>Aktifkan Bobot Poin</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-300/70 dark:border-amber-800">
                          <Sliders className="w-3.5 h-3.5" />
                          Bobot Jawaban: AKTIF (Nilai Bertingkat)
                        </span>
                      </div>
                      <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-1">
                        Pilih preset nilai opsi untuk menerapkan ke semua butir soal, atau nonaktifkan bobot untuk kembali ke 1 pilihan benar standar.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() =>
                          handleApplyPresetCurrentExam({ A: 10, B: 5, C: 4, D: 3, E: 2 })
                        }
                        className="bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-xl font-bold transition-colors cursor-pointer shadow-xs"
                        title="Preset: A=10, B=5, C=4, D=3, E=2"
                      >
                        10 - 5 - 4 - 3 - 2
                      </button>

                      <button
                        onClick={() =>
                          handleApplyPresetCurrentExam({ A: 5, B: 4, C: 3, D: 2, E: 1 })
                        }
                        className="bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-xl font-bold transition-colors cursor-pointer shadow-xs"
                        title="Preset: A=5, B=4, C=3, D=2, E=1"
                      >
                        5 - 4 - 3 - 2 - 1
                      </button>

                      <button
                        onClick={() => handleToggleCurrentExamWeightedScoring(false)}
                        className="bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 px-3 py-1.5 rounded-xl font-bold transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
                        title="Nonaktifkan bobot dan gunakan sistem 1 jawaban benar (100% poin)"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Nonaktifkan Bobot (1 Jawaban Benar)</span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Quick Question Number Jump Strip */}
              {totalQuestions > 0 && (
                <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Navigasi Cepat Nomor Soal:
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Klik nomor butir soal untuk membuka halaman terkait
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-1">
                    {currentExam.questions.map((q, idx) => {
                      const qNum = q.number || idx + 1;
                      const pageOfThisQuestion = Math.floor(idx / questionsPerPage) + 1;
                      const isCurrentPage = pageOfThisQuestion === safeQuestionsPage;
                      return (
                        <button
                          key={q.id || `jump-${idx}`}
                          type="button"
                          onClick={() => {
                            setQuestionsPage(pageOfThisQuestion);
                            setTimeout(() => {
                              const el = document.getElementById(`question-card-${qNum}`);
                              if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            }, 50);
                          }}
                          className={`w-7 h-7 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center ${
                            isCurrentPage
                              ? 'bg-blue-600 text-white shadow-xs ring-2 ring-blue-300 dark:ring-blue-700'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-blue-100 dark:hover:bg-slate-700'
                          }`}
                          title={`Buka Soal No. ${qNum} (Halaman ${pageOfThisQuestion})`}
                        >
                          {qNum}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Top Pagination for Questions */}
              {totalQuestions > 0 && (
                <Pagination
                  currentPage={safeQuestionsPage}
                  totalItems={totalQuestions}
                  pageSize={questionsPerPage}
                  pageSizeOptions={[5, 10, 20, 50]}
                  onPageChange={(page) => setQuestionsPage(page)}
                  onPageSizeChange={(size) => {
                    setQuestionsPerPage(size);
                    setQuestionsPage(1);
                  }}
                  itemLabel="butir soal"
                  className="bg-white dark:bg-slate-900 px-5 py-3 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs"
                />
              )}

              {/* Questions List Header & Layout Controls */}
              <div className="bg-white dark:bg-slate-900 px-5 py-3.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-slate-900 dark:text-white text-sm">
                    Daftar Butir Soal ({currentExam.questions.length} Butir)
                  </span>
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">
                    &bull; Ditampilkan lengkap tanpa terpotong
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* View Mode Switcher */}
                  <div className="bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setOptionsViewMode('list')}
                      className={`px-2.5 py-1 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                        optionsViewMode === 'list'
                          ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                      title="Tampilan Daftar Penuh (1 Kolom) - Sangat nyaman untuk membaca opsi panjang"
                    >
                      <LayoutList className="w-3.5 h-3.5" />
                      <span>Daftar Penuh</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setOptionsViewMode('grid2')}
                      className={`px-2.5 py-1 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                        optionsViewMode === 'grid2'
                          ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                      title="Tampilan Grid 2 Kolom"
                    >
                      <Columns2 className="w-3.5 h-3.5" />
                      <span>Grid 2 Kolom</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setOptionsViewMode('grid5')}
                      className={`px-2.5 py-1 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                        optionsViewMode === 'grid5'
                          ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                      title="Tampilan Grid Kompak 5 Kolom"
                    >
                      <span>Grid 5 Kolom</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddNewQuestionToCurrentExam}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-3.5 py-1.5 rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Soal</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingExam(currentExam);
                      setIsEditorOpen(true);
                    }}
                    className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    title="Buka modal editor paket ujian dan bobot serentak"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>Modal Editor</span>
                  </button>
                </div>
              </div>

              {/* Questions List */}
              <div className="space-y-4">
                {currentExam.questions.length === 0 ? (
                  <div className="bg-white dark:bg-slate-900 rounded-3xl p-12 text-center border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                    <p className="text-slate-500 dark:text-slate-400 text-sm">
                      Belum ada butir soal pada paket ujian ini.
                    </p>
                    <button
                      onClick={() => setIsWordImportOpen(true)}
                      className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-4 py-2 rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Import Soal dari Word (.docx)</span>
                    </button>
                  </div>
                ) : (
                  paginatedQuestions.map((question, pIdx) => {
                    const globalIdx = currentExam.questions.findIndex((q) => q.id === question.id);
                    const qIdx = globalIdx >= 0 ? globalIdx : (safeQuestionsPage - 1) * questionsPerPage + pIdx;
                    const questionNumber = question.number || qIdx + 1;
                    const isInlineEditing = editingQuestionId === question.id && editQuestionDraft;

                    if (isInlineEditing && editQuestionDraft) {
                      return (
                        <div
                          key={question.id || `q-${qIdx}`}
                          id={`question-card-${questionNumber}`}
                          className="bg-white dark:bg-slate-900 rounded-3xl p-6 border-2 border-blue-500/80 shadow-lg space-y-4 ring-2 ring-blue-500/20"
                        >
                          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-2">
                              <span className="bg-blue-600 text-white text-xs font-bold px-3 py-1 rounded-xl shadow-xs">
                                Edit Soal No. {questionNumber}
                              </span>
                              <span className="text-xs text-amber-600 dark:text-amber-400 font-semibold bg-amber-50 dark:bg-amber-950/50 px-2.5 py-0.5 rounded-lg border border-amber-200 dark:border-amber-800">
                                Mode Edit Aktif
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={handleCancelEditQuestion}
                                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                onClick={handleSaveQuestionDraft}
                                className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>Simpan Soal</span>
                              </button>
                            </div>
                          </div>

                          {/* Question Textarea */}
                          <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                              Teks Soal / Pertanyaan Lengkap:
                            </label>
                            <textarea
                              rows={5}
                              value={editQuestionDraft.text}
                              onChange={(e) => setEditQuestionDraft({ ...editQuestionDraft, text: e.target.value })}
                              placeholder="Ketikkan teks pertanyaan / stimulus lengkap..."
                              className="w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-2xl p-4 text-xs sm:text-sm font-medium leading-relaxed focus:ring-2 focus:ring-blue-500 focus:outline-none"
                            />
                          </div>

                          {/* Options List Editor */}
                          <div className="space-y-3">
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">
                              Pilihan Jawaban (A - E) & Kunci Benar:
                            </label>
                            {editQuestionDraft.options.map((opt) => {
                              const isWeighted = currentExam.useWeightedScoring !== false;
                              const isCorrect = (editQuestionDraft.correctOption || 'A') === opt.key;
                              const score = editQuestionDraft.optionScores[opt.key] ?? 0;
                              return (
                                <div
                                  key={opt.key}
                                  className={`p-3.5 rounded-2xl border transition-all space-y-2.5 ${
                                    isCorrect
                                      ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/30'
                                      : 'border-slate-200 dark:border-slate-700/80 bg-slate-50/40 dark:bg-slate-800/40'
                                  }`}
                                >
                                  <div className="flex items-start gap-3">
                                    <span
                                      className={`w-7 h-7 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 mt-1 ${
                                        isCorrect
                                          ? 'bg-emerald-600 text-white shadow-xs'
                                          : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                                      }`}
                                    >
                                      {opt.key}
                                    </span>
                                    <textarea
                                      rows={2}
                                      value={opt.text}
                                      onChange={(e) => {
                                        const updatedOptions = editQuestionDraft.options.map((o) =>
                                          o.key === opt.key ? { ...o, text: e.target.value } : o
                                        );
                                        setEditQuestionDraft({ ...editQuestionDraft, options: updatedOptions });
                                      }}
                                      placeholder={`Teks pilihan jawaban opsi ${opt.key}...`}
                                      className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl p-2.5 text-xs sm:text-sm font-normal focus:ring-2 focus:ring-blue-500 focus:outline-none resize-y"
                                    />
                                  </div>

                                  <div className="flex items-center justify-between pt-1 pl-10 text-xs">
                                    {isWeighted ? (
                                      <div className="flex items-center gap-2">
                                        <span className="text-slate-500 text-[11px] font-medium">Poin Bobot Opsi {opt.key}:</span>
                                        <input
                                          type="number"
                                          min="0"
                                          max="100"
                                          value={score}
                                          onChange={(e) => {
                                            const newScore = parseInt(e.target.value, 10) || 0;
                                            setEditQuestionDraft({
                                              ...editQuestionDraft,
                                              optionScores: { ...editQuestionDraft.optionScores, [opt.key]: newScore },
                                            });
                                          }}
                                          className="w-16 text-center font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-0.5"
                                        />
                                      </div>
                                    ) : (
                                      <div>
                                        {isCorrect ? (
                                          <span className="text-emerald-700 dark:text-emerald-400 font-bold inline-flex items-center gap-1 text-xs">
                                            <CheckCircle2 className="w-4 h-4" /> Kunci Jawaban Benar (100% Poin)
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditQuestionDraft({
                                                ...editQuestionDraft,
                                                correctOption: opt.key,
                                                optionScores: {
                                                  A: opt.key === 'A' ? 10 : 0,
                                                  B: opt.key === 'B' ? 10 : 0,
                                                  C: opt.key === 'C' ? 10 : 0,
                                                  D: opt.key === 'D' ? 10 : 0,
                                                  E: opt.key === 'E' ? 10 : 0,
                                                },
                                              });
                                            }}
                                            className="px-2.5 py-1 rounded-lg text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/40 border border-blue-200 dark:border-blue-800 cursor-pointer"
                                          >
                                            Jadikan Opsi {opt.key} Sebagai Kunci Benar
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Explanation editor */}
                          <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                              Pembahasan / Keterangan Jawaban:
                            </label>
                            <textarea
                              rows={3}
                              value={editQuestionDraft.explanation || ''}
                              onChange={(e) => setEditQuestionDraft({ ...editQuestionDraft, explanation: e.target.value })}
                              placeholder="Ketikkan penjelasan atau pembahasan guru untuk soal ini..."
                              className="w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-2xl p-3 text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                            />
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={handleCancelEditQuestion}
                              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={handleSaveQuestionDraft}
                              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                            >
                              <Save className="w-4 h-4" />
                              <span>Simpan Perubahan Soal</span>
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={question.id || `q-${qIdx}`}
                        id={`question-card-${questionNumber}`}
                        className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <span className="bg-blue-600 text-white text-xs font-bold px-3 py-1 rounded-xl shadow-xs">
                              Soal No. {questionNumber}
                            </span>
                            {question.category && (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-lg font-medium">
                                {question.category}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleStartEditQuestion(question)}
                              className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                              title="Edit teks pertanyaan, pilihan jawaban, kunci, atau pembahasan"
                            >
                              <Edit className="w-3.5 h-3.5" />
                              <span>Edit Soal</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteQuestion(question.id)}
                              className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                              title="Hapus soal ini"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Question Text - Full Display without Truncation */}
                        <div className="p-4 bg-slate-50/70 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                          <p className="text-slate-900 dark:text-white text-sm sm:text-base font-medium whitespace-pre-line leading-relaxed select-text">
                            {question.text}
                          </p>
                        </div>

                        {/* Options List - FULL DISPLAY WITHOUT ANY TRUNCATION */}
                        <div
                          className={
                            optionsViewMode === 'list'
                              ? 'space-y-2.5 pt-2'
                              : optionsViewMode === 'grid2'
                              ? 'grid grid-cols-1 md:grid-cols-2 gap-3 pt-2'
                              : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2'
                          }
                        >
                          {question.options.map((opt) => {
                            const isWeighted = currentExam.useWeightedScoring !== false;
                            const isCorrect = (question.correctOption || 'A') === opt.key;
                            const score = question.optionScores[opt.key] ?? 0;

                            if (!isWeighted) {
                              return (
                                <div
                                  key={opt.key}
                                  className={`p-4 rounded-2xl border text-xs sm:text-sm flex flex-col justify-between space-y-3 transition-all ${
                                    isCorrect
                                      ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/80 dark:bg-emerald-950/40 ring-1 ring-emerald-400/50'
                                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
                                  }`}
                                >
                                  <div className="flex items-start gap-3">
                                    <span
                                      className={`w-6 h-6 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 ${
                                        isCorrect
                                          ? 'bg-emerald-600 text-white shadow-xs'
                                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                                      }`}
                                    >
                                      {opt.key}
                                    </span>
                                    <p
                                      className={`text-xs sm:text-sm font-medium leading-relaxed flex-1 select-text ${
                                        isCorrect
                                          ? 'text-emerald-950 dark:text-emerald-200 font-semibold'
                                          : 'text-slate-800 dark:text-slate-200'
                                      }`}
                                    >
                                      {opt.text}
                                    </p>
                                  </div>

                                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
                                    {isCorrect ? (
                                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-100/90 dark:bg-emerald-900/60 px-2.5 py-0.5 rounded-md text-[11px]">
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        Kunci Benar (100% Nilai)
                                      </span>
                                    ) : (
                                      <div className="flex items-center justify-between w-full">
                                        <span className="text-slate-400 dark:text-slate-500 font-medium">Salah (0 poin)</span>
                                        <button
                                          type="button"
                                          onClick={() => handleSetCorrectOption(question.id, opt.key)}
                                          className="px-2.5 py-1 rounded-lg font-bold text-[11px] text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/40 border border-blue-200 dark:border-blue-800 transition-colors cursor-pointer"
                                          title={`Jadikan Opsi ${opt.key} sebagai kunci jawaban benar`}
                                        >
                                          Pilih Jadi Kunci
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            }

                            return (
                              <div
                                key={opt.key}
                                className={`p-4 rounded-2xl border text-xs sm:text-sm flex flex-col justify-between space-y-3 transition-all ${
                                  score === 10
                                    ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/40'
                                    : score > 0
                                    ? 'border-blue-100 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/30'
                                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60'
                                }`}
                              >
                                <div className="flex items-start gap-3">
                                  <span
                                    className={`w-6 h-6 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 ${
                                      score === 10
                                        ? 'bg-emerald-600 text-white'
                                        : score > 0
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                                    }`}
                                  >
                                    {opt.key}
                                  </span>
                                  <p className="text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-medium leading-relaxed flex-1 select-text">
                                    {opt.text}
                                  </p>
                                </div>

                                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                                  <span className="text-slate-400 dark:text-slate-500 font-medium">Poin Bobot:</span>
                                  <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    value={score}
                                    onChange={(e) => {
                                      const newScore = parseInt(e.target.value, 10) || 0;
                                      const updatedQuestions = currentExam.questions.map((q, idx) => {
                                        if (idx === qIdx) {
                                          return {
                                            ...q,
                                            optionScores: {
                                              ...q.optionScores,
                                              [opt.key]: newScore,
                                            },
                                          };
                                        }
                                        return q;
                                      });
                                      handleSaveExam({
                                        ...currentExam,
                                        questions: updatedQuestions,
                                      });
                                    }}
                                    className="w-16 text-center font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-1.5 py-1 focus:ring-1 focus:ring-blue-500 focus:outline-none text-slate-900 dark:text-white"
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Explanation */}
                        {question.explanation && (
                          <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl text-xs sm:text-sm text-slate-600 dark:text-slate-300 border border-slate-100 dark:border-slate-800">
                            <span className="font-bold text-slate-800 dark:text-white">Pembahasan Guru: </span>
                            <span className="leading-relaxed select-text">{question.explanation}</span>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Bottom Pagination for Questions */}
              {totalQuestions > questionsPerPage && (
                <Pagination
                  currentPage={safeQuestionsPage}
                  totalItems={totalQuestions}
                  pageSize={questionsPerPage}
                  pageSizeOptions={[5, 10, 20, 50]}
                  onPageChange={(page) => {
                    setQuestionsPage(page);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onPageSizeChange={(size) => {
                    setQuestionsPerPage(size);
                    setQuestionsPage(1);
                  }}
                  itemLabel="butir soal"
                  className="bg-white dark:bg-slate-900 px-5 py-3.5 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xs"
                />
              )}
            </div>
          )}

          {activeTab === 'questions' && !currentExam && (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-12 text-center border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="w-16 h-16 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <ListOrdered className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-1">
                Belum Ada Paket Ujian Tersedia
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mb-6">
                Tidak ada paket ujian aktif atau tersimpan. Silakan buat paket ujian baru terlebih dahulu untuk mulai menyusun butir soal.
              </p>
              <button
                onClick={() => {
                  setActiveTab('exams');
                  setEditingExam(null);
                  setIsEditorOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Buat Paket Ujian Baru
              </button>
            </div>
          )}

          {/* TAB 3: DATA SISWA & HAK AKSES LOGIN */}
          {activeTab === 'students' && (
            <div className="space-y-4">
              {/* Info Banner Khusus Guru / Non-Admin */}
              {!isAdmin && (
                <div className="p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl flex items-center gap-3 text-xs text-amber-800 dark:text-amber-200 animate-in fade-in">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-900/60 flex items-center justify-center shrink-0">
                    <Lock className="w-4 h-4 text-amber-700 dark:text-amber-300" />
                  </div>
                  <div>
                    <p className="font-bold">
                      {isGuru
                        ? 'Hak Akses Guru: Aktifkan / Nonaktifkan Siswa'
                        : 'Hak Akses: Mode Hanya Baca (Read-Only)'}
                    </p>
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      {isGuru ? (
                        <>
                          Anda masuk sebagai <strong>{currentAdmin?.name} ({currentAdmin?.role})</strong>. Guru dapat <strong>mengaktifkan dan menonaktifkan</strong> akses login siswa (satuan atau massal), sedangkan tambah, impor, edit, <strong>hapus data siswa</strong>, dan pengaturan whitelist dikelola oleh <strong>Administrator</strong>.
                        </>
                      ) : (
                        <>
                          Anda masuk sebagai <strong>{currentAdmin?.name} ({currentAdmin?.role})</strong>. Pengelolaan data siswa (tambah siswa, impor Excel, edit data, hapus, dan pembatasan whitelist) khusus dikelola oleh <strong>Administrator</strong>.
                        </>
                      )}
                    </p>
                  </div>
                </div>
              )}

              {/* Whitelist Security Setting Card */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/90 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div
                    className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                      enforceWhitelist
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {enforceWhitelist ? (
                      <ShieldCheck className="w-5 h-5" />
                    ) : (
                      <ShieldAlert className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <span>Restriksi Login Siswa Terdaftar (Whitelist)</span>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                          enforceWhitelist
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {enforceWhitelist ? 'Aktif & Dibatasi' : 'Terbuka / Bebas'}
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {enforceWhitelist
                        ? 'Hanya siswa yang telah terdaftar dan berstatus Aktif di bawah yang diizinkan login ke dalam sistem.'
                        : 'Siswa dapat login dengan mengisi NISN dan Nama secara bebas tanpa verifikasi daftar.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isAdmin ? (
                    <button
                      onClick={() => onToggleEnforceWhitelist(!enforceWhitelist)}
                      className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer shadow-xs ${
                        enforceWhitelist
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {enforceWhitelist ? 'Nonaktifkan Batasan' : 'Wajibkan Siswa Terdaftar'}
                    </button>
                  ) : (
                    <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs font-semibold border border-slate-200 dark:border-slate-700">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Dikelola Administrator</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Controls Bar & Table */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 flex-1">
                    {/* Search */}
                    <div className="relative min-w-[220px]">
                      <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        placeholder="Cari nama atau NISN siswa..."
                        value={searchRegisteredStudent}
                        onChange={(e) => {
                          setSearchRegisteredStudent(e.target.value);
                          setStudentsPage(1);
                        }}
                        className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
                      />
                    </div>

                    {/* Class Filter */}
                    <div className="flex items-center gap-1.5 text-xs">
                      <Filter className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                      <select
                        value={studentClassFilter}
                        onChange={(e) => {
                          setStudentClassFilter(e.target.value);
                          setStudentsPage(1);
                        }}
                        className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3 py-2 text-xs font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      >
                        <option value="ALL" className="dark:bg-slate-800">Semua Kelas ({students.length})</option>
                        {availableStudentClasses.map((cls) => {
                          const count = students.filter((s) => s.studentClass === cls).length;
                          return (
                            <option key={cls} value={cls} className="dark:bg-slate-800">
                              Kelas {cls} ({count})
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    {/* Status Filter */}
                    <div className="flex items-center gap-1 text-xs">
                      <select
                        value={studentStatusFilter}
                        onChange={(e) => {
                          setStudentStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE');
                          setStudentsPage(1);
                        }}
                        className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3 py-2 text-xs font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      >
                        <option value="ALL" className="dark:bg-slate-800">Semua Status</option>
                        <option value="ACTIVE" className="dark:bg-slate-800">Hanya Aktif</option>
                        <option value="INACTIVE" className="dark:bg-slate-800">Hanya Nonaktif</option>
                      </select>
                    </div>

                    {studentSortKey && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-semibold animate-in fade-in">
                        <span>
                          Urutan: {getStudentSortLabel(studentSortKey)} (
                          {studentSortDir === 'asc' ? 'Naik / A-Z' : 'Turun / Z-A'})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setStudentSortKey(null);
                            setStudentsPage(1);
                          }}
                          className="hover:text-rose-600 dark:hover:text-rose-400 ml-0.5 cursor-pointer p-0.5"
                          title="Batal / Reset urutan ke posisi asal"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isAdmin && (
                      <button
                        onClick={() => {
                          setEditingStudent(null);
                          setIsStudentEditorOpen(true);
                        }}
                        className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs px-3.5 py-2 rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Tambah Siswa</span>
                      </button>
                    )}

                    {isAdmin && (
                      <button
                        onClick={() => setIsStudentBatchImportOpen(true)}
                        className="bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-semibold text-xs px-3 py-2 rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer transition-all"
                        title="Import data siswa sekaligus dari Excel / Word"
                      >
                        <Upload className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        <span>Import Excel</span>
                      </button>
                    )}

                    <button
                      onClick={handleExportStudentsCSV}
                      className="bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-semibold text-xs px-3 py-2 rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer transition-all"
                      title="Download data siswa dalam format CSV / Excel"
                    >
                      <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span className="hidden sm:inline">Ekspor CSV</span>
                    </button>

                    {isAdmin && (
                      <button
                        onClick={handleDeleteAllStudents}
                        disabled={students.length === 0}
                        className={`text-xs font-semibold px-3 py-2 rounded-xl border flex items-center gap-1.5 transition-all ${
                          students.length === 0
                            ? 'text-slate-300 dark:text-slate-600 border-slate-100 dark:border-slate-800 cursor-not-allowed'
                            : 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 border-rose-200 dark:border-rose-800 hover:border-rose-300 cursor-pointer'
                        }`}
                        title="Hapus seluruh data siswa di sistem"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Hapus All</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Bulk Selection Action Bar (Administrator: Hapus/Status, Guru: Status Aktif/Nonaktif) */}
                {canToggleStudentStatus && selectedStudentIds.length > 0 && (
                  <div className="bg-blue-50/90 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 animate-in fade-in duration-200">
                    <div className="flex items-center gap-2 text-xs font-bold text-blue-950 dark:text-blue-300">
                      <CheckSquare className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span>
                        {selectedStudentIds.length} dari {students.length} siswa dipilih
                      </span>
                      {selectedStudentIds.length < filteredStudents.length && (
                        <button
                          type="button"
                          onClick={selectAllFilteredStudents}
                          className="text-xs text-blue-700 dark:text-blue-300 underline font-semibold hover:text-blue-900 dark:hover:text-white cursor-pointer ml-1"
                        >
                          (Pilih semua {filteredStudents.length} siswa hasil filter)
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isAdmin && (
                        <button
                          onClick={handleDeleteSelectedStudents}
                          className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs px-3 py-1.5 rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer transition-all"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus Terpilih ({selectedStudentIds.length})</span>
                        </button>
                      )}

                      <button
                        onClick={() => handleBulkSetStudentStatus(true)}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3 py-1.5 rounded-xl shadow-xs flex items-center gap-1 cursor-pointer transition-all"
                        title="Aktifkan status semua siswa terpilih"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Set Aktif</span>
                      </button>

                      <button
                        onClick={() => handleBulkSetStudentStatus(false)}
                        className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-3 py-1.5 rounded-xl shadow-xs flex items-center gap-1 cursor-pointer transition-all"
                        title="Nonaktifkan status semua siswa terpilih"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>Set Nonaktif</span>
                      </button>

                      <button
                        onClick={() => setSelectedStudentIds([])}
                        className="bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 font-semibold text-xs px-3 py-1.5 rounded-xl cursor-pointer transition-all"
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                )}

                {/* Table of Registered Students */}
                <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700">
                        {canToggleStudentStatus && (
                          <th className="py-3 px-3 text-center w-10">
                            <input
                              type="checkbox"
                              checked={isAllCurrentPageStudentsSelected}
                              onChange={toggleSelectCurrentPageStudents}
                              className="w-4 h-4 text-blue-600 rounded border-slate-300 dark:border-slate-600 focus:ring-blue-500 cursor-pointer"
                              title={isAllCurrentPageStudentsSelected ? 'Batal pilih semua di halaman ini' : 'Pilih semua siswa di halaman ini'}
                            />
                          </th>
                        )}
                        {renderStudentSortHeader('no', 'No', 'center', 'w-14')}
                        {renderStudentSortHeader('nisn', 'NISN (Username)', 'left', 'font-mono')}
                        {renderStudentSortHeader('name', 'Nama Lengkap Siswa', 'left')}
                        {renderStudentSortHeader('studentClass', 'Kelas', 'left')}
                        <th className="py-3 px-3.5 font-mono">Password / PIN</th>
                        {renderStudentSortHeader('isActive', 'Status Izin', 'center')}
                        <th className="py-3 px-3.5 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {paginatedStudents.length > 0 ? (
                        paginatedStudents.map((std, idx) => {
                          const isChecked = selectedStudentIds.includes(std.id);
                          const rowNum = (safeStudentsPage - 1) * studentsPerPage + idx + 1;
                          return (
                            <tr
                              key={std.id}
                              className={`transition-colors ${
                                isChecked ? 'bg-blue-50/60 dark:bg-blue-950/40' : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/50'
                              }`}
                            >
                              {canToggleStudentStatus && (
                                <td className="py-3 px-3 text-center w-10">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => toggleSelectStudent(std.id)}
                                    className="w-4 h-4 text-blue-600 rounded border-slate-300 dark:border-slate-600 focus:ring-blue-500 cursor-pointer"
                                  />
                                </td>
                              )}
                              <td className="py-3 px-3.5 text-center font-semibold text-slate-500 dark:text-slate-400">
                                {rowNum}
                              </td>
                              <td className="py-3 px-3.5 font-mono font-bold text-slate-900 dark:text-white">
                                {std.nisn}
                              </td>
                              <td className="py-3 px-3.5 font-semibold text-slate-900 dark:text-white">
                                {std.name}
                                {std.notes && (
                                  <span className="block text-[10px] text-slate-400 dark:text-slate-500 font-normal">
                                    {std.notes}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3.5 text-slate-700 dark:text-slate-300 font-medium">{std.studentClass}</td>
                              <td className="py-3 px-3.5 font-mono text-slate-600 dark:text-slate-400">
                                {std.password ? (
                                  <span className="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 font-semibold text-[11px] text-slate-800 dark:text-slate-200">
                                    {std.password}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 dark:text-slate-500 italic">Gunakan Token</span>
                                )}
                              </td>
                              <td className="py-3 px-3.5 text-center">
                                {canToggleStudentStatus ? (
                                  <button
                                    onClick={() => handleToggleStudentActive(std.id)}
                                    className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border cursor-pointer transition-colors ${
                                      std.isActive
                                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
                                        : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800 hover:bg-rose-100'
                                    }`}
                                    title="Klik untuk mengubah status aktif/nonaktif"
                                  >
                                    {std.isActive ? 'Diizinkan (Aktif)' : 'Diblokir (Nonaktif)'}
                                  </button>
                                ) : (
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border inline-block ${
                                      std.isActive
                                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                        : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                    }`}
                                  >
                                    {std.isActive ? 'Aktif' : 'Nonaktif'}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3.5 text-center">
                                {isAdmin ? (
                                  <div className="flex items-center justify-center gap-1.5">
                                    <button
                                      onClick={() => {
                                        setEditingStudent(std);
                                        setIsStudentEditorOpen(true);
                                      }}
                                      className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                                      title="Edit Data Siswa"
                                    >
                                      <Edit className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteStudent(std.id)}
                                      className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                                      title="Hapus Siswa"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-center gap-1.5">
                                    {isGuru && (
                                      <button
                                        onClick={() => handleToggleStudentActive(std.id)}
                                        className={`px-2.5 py-1 rounded-xl border transition-colors cursor-pointer text-[11px] font-bold ${
                                          std.isActive
                                            ? 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 border-rose-200 dark:border-rose-800'
                                            : 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border-emerald-200 dark:border-emerald-800'
                                        }`}
                                        title={std.isActive ? 'Nonaktifkan siswa ini' : 'Aktifkan siswa ini'}
                                      >
                                        {std.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                                      </button>
                                    )}
                                    <button
                                      onClick={() => {
                                        setEditingStudent(std);
                                        setIsStudentEditorOpen(true);
                                      }}
                                      className="px-2.5 py-1 text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer flex items-center gap-1 text-[11px] font-semibold"
                                      title="Lihat Detail Siswa (Hanya Baca)"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>Lihat</span>
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={canToggleStudentStatus ? 8 : 7} className="text-center py-8 text-slate-400 dark:text-slate-500">
                            Tidak ada siswa yang sesuai dengan filter pencarian.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <Pagination
                  currentPage={safeStudentsPage}
                  totalItems={filteredStudents.length}
                  pageSize={studentsPerPage}
                  pageSizeOptions={[10, 25, 50, 100]}
                  onPageChange={(page) => setStudentsPage(page)}
                  onPageSizeChange={(size) => {
                    setStudentsPerPage(size);
                    setStudentsPage(1);
                  }}
                  itemLabel="siswa"
                  className="pt-2"
                />
              </div>
            </div>
          )}

          {/* TAB 4: RIWAYAT NILAI SISWA */}
          {activeTab === 'submissions' && (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-4">
              {/* Controls Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 flex-1">
                  {/* Search */}
                  <div className="relative min-w-[240px]">
                    <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Cari nama siswa atau NISN..."
                      value={searchStudent}
                      onChange={(e) => setSearchStudent(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                  </div>

                  {/* Exam Filter */}
                  <div className="flex items-center gap-1.5 text-xs">
                    <BookOpen className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                    <select
                      value={submissionExamFilter}
                      onChange={(e) => {
                        setSubmissionExamFilter(e.target.value);
                        setSubmissionsPage(1);
                      }}
                      className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3 py-2 text-xs font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    >
                      <option value="ALL" className="dark:bg-slate-800">Semua Paket Ujian ({accessibleExams.length})</option>
                      {accessibleExams.map((e) => (
                        <option key={e.id} value={e.id} className="dark:bg-slate-800">
                          {formatExamLabel(e)} ({e.token})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Class Filter */}
                  <div className="flex items-center gap-1.5 text-xs">
                    <Filter className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                    <select
                      value={selectedClassFilter}
                      onChange={(e) => {
                        setSelectedClassFilter(e.target.value);
                        setSubmissionsPage(1);
                      }}
                      className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3 py-2 text-xs font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    >
                      <option value="ALL" className="dark:bg-slate-800">Semua Kelas ({uniqueSubmissionsForExam.length})</option>
                      {availableSubmissionClasses.map((cls) => {
                        const count = uniqueSubmissionsForExam.filter((s) => s.studentClass === cls).length;
                        return (
                          <option key={cls} value={cls} className="dark:bg-slate-800">
                            Kelas {cls} ({count})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                    Total: {relevantSubmissions.length} Lembar Jawaban
                  </span>

                  {submissionSortKey && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-semibold animate-in fade-in">
                      <span>
                        Urutan: {getSubmissionSortLabel(submissionSortKey)} (
                        {submissionSortDir === 'asc' ? 'Naik / A-Z' : 'Turun / Z-A'})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSubmissionSortKey(null);
                          setSubmissionsPage(1);
                        }}
                        className="hover:text-rose-600 dark:hover:text-rose-400 ml-0.5 cursor-pointer p-0.5"
                        title="Batal / Reset urutan ke posisi asal"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <button
                      onClick={handleDeleteAllSubmissions}
                      disabled={submissions.length === 0}
                      className="bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-700 dark:text-slate-200 hover:text-rose-600 border border-slate-200 dark:border-slate-700 hover:border-rose-300 font-semibold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer transition-all shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Hapus seluruh data riwayat nilai siswa"
                    >
                      <Trash2 className="w-4 h-4 text-rose-500" />
                      <span className="hidden sm:inline">Hapus Semua</span>
                    </button>
                  )}

                  <button
                    onClick={handleExportExcel}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-4 py-2 rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Ekspor Excel (.xlsx)</span>
                  </button>
                </div>
              </div>

              {/* Multi-select Bulk Actions Bar */}
              {selectedSubmissionIds.length > 0 && (
                <div className="bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 animate-in fade-in">
                  <div className="flex items-center gap-2">
                    <span className="bg-blue-600 text-white text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                      {selectedSubmissionIds.length} Terpilih
                    </span>
                    <span className="text-xs font-bold text-blue-900 dark:text-blue-300">
                      Aksi massal untuk data nilai yang ditandai:
                    </span>
                    {selectedSubmissionIds.length < relevantSubmissions.length && (
                      <button
                        type="button"
                        onClick={selectAllFilteredSubmissions}
                        className="text-xs text-blue-700 dark:text-blue-300 underline font-semibold hover:text-blue-900 dark:hover:text-white cursor-pointer ml-1"
                      >
                        (Pilih semua {relevantSubmissions.length} riwayat terfilter)
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleDeleteSelectedSubmissions}
                      className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs px-3 py-1.5 rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer transition-all"
                      title="Hapus seluruh riwayat nilai yang dipilih"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus Terpilih ({selectedSubmissionIds.length})</span>
                    </button>

                    <button
                      onClick={() => setSelectedSubmissionIds([])}
                      className="bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 font-semibold text-xs px-3 py-1.5 rounded-xl cursor-pointer transition-all"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}

              {/* Submissions Table */}
              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700">
                      <th className="py-3 px-3 text-center w-10">
                        <input
                          type="checkbox"
                          checked={isAllCurrentPageSubmissionsSelected}
                          onChange={toggleSelectCurrentPageSubmissions}
                          className="w-4 h-4 text-blue-600 rounded border-slate-300 dark:border-slate-600 focus:ring-blue-500 cursor-pointer"
                          title={isAllCurrentPageSubmissionsSelected ? 'Batal pilih semua di halaman ini' : 'Pilih semua riwayat di halaman ini'}
                        />
                      </th>
                      {renderSubmissionSortHeader('no', 'No', 'center', 'w-14')}
                      {renderSubmissionSortHeader('studentName', 'Nama Siswa', 'left')}
                      {renderSubmissionSortHeader('studentNisn', 'NISN', 'left', 'font-mono')}
                      {renderSubmissionSortHeader('studentClass', 'Kelas', 'left')}
                      {renderSubmissionSortHeader('subject', 'Mata Pelajaran', 'left')}
                      {renderSubmissionSortHeader('finalScoreScale100', 'Nilai Akhir', 'center')}
                      {renderSubmissionSortHeader('isPassed', 'Status', 'center')}
                      {renderSubmissionSortHeader('tabSwitchCount', 'Pelanggaran', 'center')}
                      {renderSubmissionSortHeader('submittedAt', 'Waktu Selesai', 'left')}
                      <th className="py-3 px-3.5 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {paginatedSubmissions.length > 0 ? (
                      paginatedSubmissions.map((sub, idx) => {
                        const isChecked = selectedSubmissionIds.includes(sub.id);
                        const isPassed = sub.isPassed ?? (sub.finalScoreScale100 >= (currentExam?.passingGrade || 75));
                        const rowNum = (safeSubmissionsPage - 1) * submissionsPerPage + idx + 1;
                        return (
                          <tr
                            key={sub.id}
                            className={`transition-colors ${
                              isChecked ? 'bg-blue-50/60 dark:bg-blue-950/40' : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/50'
                            }`}
                          >
                            <td className="py-3 px-3 text-center w-10">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleSelectSubmission(sub.id)}
                                className="w-4 h-4 text-blue-600 rounded border-slate-300 dark:border-slate-600 focus:ring-blue-500 cursor-pointer"
                              />
                            </td>
                            <td className="py-3 px-3.5 text-center font-semibold text-slate-500 dark:text-slate-400">
                              {rowNum}
                            </td>
                            <td className="py-3 px-3.5 font-bold text-slate-900 dark:text-white">{sub.studentName}</td>
                            <td className="py-3 px-3.5 font-mono text-slate-600 dark:text-slate-400">{sub.studentNisn}</td>
                            <td className="py-3 px-3.5 text-slate-700 dark:text-slate-300 font-medium">{sub.studentClass}</td>
                            <td className="py-3 px-3.5 text-slate-600 dark:text-slate-400">{sub.subject}</td>
                            <td className="py-3 px-3.5 text-center font-mono">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-xl font-bold text-xs ${
                                  isPassed
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                    : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                                }`}
                              >
                                {sub.finalScoreScale100 ?? 0}
                                <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal ml-0.5">/ 100</span>
                              </span>
                              {sub.totalScoreEarned !== undefined && (
                                <span className="block text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 font-sans">
                                  {sub.totalScoreEarned} poin
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3.5 text-center">
                              <span
                                className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border ${
                                  isPassed
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                    : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                                }`}
                              >
                                {isPassed ? 'Tuntas' : 'Remedial'}
                              </span>
                            </td>
                            <td className="py-3 px-3.5 text-center">
                              {(sub.tabSwitchCount || 0) > 0 ? (
                                <span className="bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded-md font-bold text-[11px] border border-amber-200 dark:border-amber-800">
                                  {sub.tabSwitchCount}x Pindah Tab/App
                                </span>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-500">0</span>
                              )}
                            </td>
                            <td className="py-3 px-3.5 text-slate-500 dark:text-slate-400 text-[11px] whitespace-nowrap">
                              {sub.submittedAt
                                ? new Date(sub.submittedAt).toLocaleDateString('id-ID', {
                                    day: 'numeric',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : '-'}
                            </td>
                            <td className="py-3 px-3.5 text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  onClick={() => setViewingSubmission(sub)}
                                  className="px-2 py-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-xl border border-blue-200 dark:border-blue-800 transition-colors cursor-pointer"
                                  title="Lihat Detail Lembar Jawaban"
                                >
                                  Detail
                                </button>
                                <button
                                  onClick={() => handleDeleteSubmission(sub.id)}
                                  className="px-2 py-1 text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/50 rounded-xl border border-amber-200 dark:border-amber-800 transition-colors cursor-pointer flex items-center gap-1"
                                  title="Reset Ujian & Buka Akses Agar Siswa Dapat Mengerjakan Ulang"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Reset</span>
                                </button>
                                <button
                                  onClick={() => handleDeleteSubmission(sub.id)}
                                  className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                                  title="Hapus Riwayat Nilai Siswa Ini & Reset Ujian"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={11} className="text-center py-8 text-slate-400 dark:text-slate-500">
                          Tidak ada data riwayat ujian yang sesuai dengan kriteria filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <Pagination
                currentPage={safeSubmissionsPage}
                totalItems={relevantSubmissions.length}
                pageSize={submissionsPerPage}
                pageSizeOptions={[10, 25, 50, 100]}
                onPageChange={(page) => setSubmissionsPage(page)}
                onPageSizeChange={(size) => {
                  setSubmissionsPerPage(size);
                  setSubmissionsPage(1);
                }}
                itemLabel="lembar jawaban"
                className="pt-2"
              />
            </div>
          )}

          {/* TAB 5: MANAJEMEN AKUN ADMIN & GURU */}
          {activeTab === 'accounts' && (
            <div className="space-y-4">
              {/* Top Security Banner */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/90 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-2xl bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <span>Proteksi Akses Menu Admin & Guru</span>
                      <span className="bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase">
                        Aktif
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Hanya pengguna dengan akun guru atau administrator yang terdaftar di bawah ini yang dapat membuka dan mengelola soal ujian.
                    </p>
                  </div>
                </div>
              </div>

              {/* Accounts Table Card */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative min-w-[240px] flex-1 max-w-sm">
                    <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Cari nama, username, atau peran..."
                      value={searchAccount}
                      onChange={(e) => {
                        setSearchAccount(e.target.value);
                        setAccountsPage(1);
                      }}
                      className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                  </div>

                  <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                    Total: {adminAccounts.length} Akun Terdaftar
                  </span>
                </div>

                {/* Table */}
                <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700">
                        <th className="py-3 px-3.5 text-center w-12">No</th>
                        <th className="py-3 px-3.5">Nama Lengkap Guru / Admin</th>
                        <th className="py-3 px-3.5 font-mono">Username</th>
                        <th className="py-3 px-3.5">Password</th>
                        <th className="py-3 px-3.5">Peran / Hak Akses</th>
                        <th className="py-3 px-3.5">Mata Pelajaran Diampu</th>
                        <th className="py-3 px-3.5">Email Pengampu</th>
                        <th className="py-3 px-3.5 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {paginatedAccounts.length > 0 ? (
                        paginatedAccounts.map((acc, idx) => {
                          const isShowingPass = !!showPasswordsMap[acc.id];
                          const isCurrentActiveUser = currentAdmin?.username === acc.username;
                          const rowNum = (safeAccountsPage - 1) * accountsPerPage + idx + 1;
                          return (
                            <tr
                              key={acc.id}
                              className={`transition-colors ${
                                isCurrentActiveUser
                                  ? 'bg-blue-50/50 dark:bg-blue-950/40'
                                  : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/50'
                              }`}
                            >
                              <td className="py-3 px-3.5 text-center font-semibold text-slate-500 dark:text-slate-400">
                                {rowNum}
                              </td>
                              <td className="py-3 px-3.5 font-bold text-slate-900 dark:text-white">
                                <div className="flex items-center gap-2">
                                  <span>{acc.name}</span>
                                  {isCurrentActiveUser && (
                                    <span className="bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-[10px] font-bold px-2 py-0.5 rounded-full border border-blue-200 dark:border-blue-800">
                                      Anda
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-3.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                                {acc.username}
                              </td>
                              <td className="py-3 px-3.5 font-mono">
                                <div className="flex items-center gap-1.5">
                                  <span className="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 font-semibold text-[11px] text-slate-800 dark:text-slate-200">
                                    {isShowingPass ? acc.password : '••••••••'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => togglePasswordVisibility(acc.id)}
                                    className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 cursor-pointer"
                                    title={isShowingPass ? 'Sembunyikan' : 'Tampilkan Password'}
                                  >
                                    {isShowingPass ? (
                                      <EyeOff className="w-3.5 h-3.5" />
                                    ) : (
                                      <Eye className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                              </td>
                              <td className="py-3 px-3.5">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border ${
                                    acc.role === 'Administrator'
                                      ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                                      : acc.role === 'Proktor'
                                      ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                      : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                                  }`}
                                >
                                  {acc.role}
                                </span>
                              </td>
                              <td className="py-3 px-3.5">
                                {acc.role === 'Administrator' ? (
                                  <span className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                                    Semua Mata Pelajaran
                                  </span>
                                ) : acc.role === 'Proktor' ? (
                                  <span className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                                    Semua (Pengawas)
                                  </span>
                                ) : acc.subjects && acc.subjects.length > 0 ? (
                                  <div className="flex flex-wrap gap-1">
                                    {acc.subjects.map((s) => (
                                      <span
                                        key={s}
                                        className="inline-block px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-bold"
                                      >
                                        {s}
                                      </span>
                                    ))}
                                  </div>
                                ) : acc.subject ? (
                                  <span className="inline-block px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-bold">
                                    {acc.subject}
                                  </span>
                                ) : (
                                  <span className="text-rose-500 text-[11px] italic font-medium">
                                    Belum ditentukan
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3.5 text-slate-600 dark:text-slate-400">
                                {acc.email || '-'}
                              </td>
                              <td className="py-3 px-3.5 text-center">
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    onClick={() => {
                                      setEditingAccount(acc);
                                      setIsAccountEditorOpen(true);
                                    }}
                                    className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                                    title="Edit Akun & Ubah Password"
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteAccount(acc.id)}
                                    disabled={adminAccounts.length <= 1}
                                    className={`p-1.5 rounded-xl border transition-colors ${
                                      adminAccounts.length <= 1
                                        ? 'text-slate-300 dark:text-slate-600 border-slate-100 dark:border-slate-800 cursor-not-allowed'
                                        : 'text-slate-600 dark:text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 border-slate-200 dark:border-slate-700 cursor-pointer'
                                    }`}
                                    title={
                                      adminAccounts.length <= 1
                                        ? 'Tidak dapat menghapus satu-satunya akun admin'
                                        : 'Hapus Akun'
                                    }
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={8} className="text-center py-8 text-slate-400 dark:text-slate-500">
                            Tidak ada akun yang sesuai dengan pencarian.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <Pagination
                  currentPage={safeAccountsPage}
                  totalItems={filteredAccounts.length}
                  pageSize={accountsPerPage}
                  pageSizeOptions={[5, 10, 25]}
                  onPageChange={(page) => setAccountsPage(page)}
                  onPageSizeChange={(size) => {
                    setAccountsPerPage(size);
                    setAccountsPage(1);
                  }}
                  itemLabel="akun admin/guru"
                  className="pt-2"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Exam Modals */}
      <ExamEditorModal
        isOpen={isEditorOpen}
        onClose={() => setIsEditorOpen(false)}
        exam={editingExam}
        onSaveExam={handleSaveExam}
        currentAdmin={currentAdmin}
        availableSubjects={availableCbtSubjects}
      />

      <WordImportModal
        isOpen={isWordImportOpen}
        onClose={() => setIsWordImportOpen(false)}
        onImportQuestions={handleImportQuestions}
        defaultScores={currentExam?.defaultOptionScores || { A: 10, B: 5, C: 4, D: 3, E: 2 }}
        currentQuestionCount={currentExam?.questions.length || 0}
      />

      <StudentDetailModal
        isOpen={!!viewingSubmission}
        onClose={() => setViewingSubmission(null)}
        submission={viewingSubmission}
        exam={
          viewingSubmission
            ? accessibleExams.find((e) => e.id === viewingSubmission.examId) || currentExam
            : currentExam
        }
      />

      {/* Student Management Modals */}
      <StudentEditorModal
        isOpen={isStudentEditorOpen}
        onClose={() => setIsStudentEditorOpen(false)}
        student={editingStudent}
        onSaveStudent={handleSaveStudent}
        isReadOnly={!isAdmin}
      />

      <StudentBatchImportModal
        isOpen={isStudentBatchImportOpen}
        onClose={() => setIsStudentBatchImportOpen(false)}
        onImportStudents={handleBatchImportStudents}
      />

      {/* Account Management Modal */}
      <AccountEditorModal
        isOpen={isAccountEditorOpen}
        onClose={() => setIsAccountEditorOpen(false)}
        account={editingAccount}
        availableSubjects={availableCbtSubjects}
        onSaveAccount={handleSaveAccount}
      />
    </div>
  );
};
