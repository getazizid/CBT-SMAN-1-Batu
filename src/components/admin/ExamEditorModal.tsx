import React, { useState, useEffect } from 'react';
import {
  Clock,
  FileEdit,
  Key,
  Layers,
  Plus,
  Save,
  Trash2,
  X,
  Sliders,
  Sparkles,
  Info,
  Shuffle,
  Lock,
  ShieldAlert,
  CheckCircle2,
} from 'lucide-react';
import { AdminAccount, Exam, OptionKey, OptionScoreMap, Question, QuestionOption } from '../../types';
import {
  ALL_SCHOOL_CLASSES,
  KELAS_X_OPTIONS,
  KELAS_XI_OPTIONS,
  KELAS_XII_OPTIONS,
  parseTargetClasses,
  sortClassList
} from '../../utils/constants';
import { Pagination } from '../common/Pagination';

interface ExamEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  exam: Exam | null;
  onSaveExam: (exam: Exam) => void;
  currentAdmin?: AdminAccount | null;
  availableSubjects?: string[];
}

export const ExamEditorModal: React.FC<ExamEditorModalProps> = ({
  isOpen,
  onClose,
  exam,
  onSaveExam,
  currentAdmin,
  availableSubjects = [],
}) => {
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  const [academicYear, setAcademicYear] = useState('2025/2026 Ganjil');
  const [durationMinutes, setDurationMinutes] = useState(90);
  const [token, setToken] = useState('OSIS2026');
  const [passingGrade, setPassingGrade] = useState(75);
  const [teacherName, setTeacherName] = useState('Tim Pembina OSIS & Kesiswaan SMAN 1 Batu');
  const [useWeightedScoring, setUseWeightedScoring] = useState<boolean>(false);
  const [defaultOptionScores, setDefaultOptionScores] = useState<OptionScoreMap>({
    A: 10,
    B: 8,
    C: 6,
    D: 4,
    E: 2,
  });
  const [questions, setQuestions] = useState<Question[]>([]);
  const [isActive, setIsActive] = useState<boolean>(true);
  const [showInstantScore, setShowInstantScore] = useState<boolean>(true);
  const [shuffleQuestions, setShuffleQuestions] = useState<boolean>(false);
  const [shuffleOptions, setShuffleOptions] = useState<boolean>(false);
  const [blockEarlyExit, setBlockEarlyExit] = useState<boolean>(true);
  const [disallowMultipleAttempts, setDisallowMultipleAttempts] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'settings' | 'questions'>('settings');

  const [questionsPage, setQuestionsPage] = useState(1);
  const [questionsPerPage, setQuestionsPerPage] = useState(5);

  const totalQuestions = questions.length;
  const safeQuestionsPage = Math.min(
    questionsPage,
    Math.max(1, Math.ceil(totalQuestions / questionsPerPage))
  );
  const paginatedQuestions = questions.slice(
    (safeQuestionsPage - 1) * questionsPerPage,
    safeQuestionsPage * questionsPerPage
  );

  // Sync state whenever exam prop or isOpen changes so existing data is always loaded
  useEffect(() => {
    const isGuru = currentAdmin?.role === 'Guru Pengampu';
    const guruSubjects = (currentAdmin?.subjects && currentAdmin.subjects.length > 0)
      ? currentAdmin.subjects.map((s) => s.trim()).filter(Boolean)
      : (currentAdmin?.subject ? currentAdmin.subject.split(',').map((s) => s.trim()).filter(Boolean) : []);

    if (exam) {
      setTitle(exam.title || '');
      if (isGuru && guruSubjects.length > 0) {
        const matched = guruSubjects.find(
          (gs) => gs.toLowerCase() === (exam.subject || '').trim().toLowerCase()
        );
        if (matched) {
          setSubject(matched);
        } else if (guruSubjects.length === 1) {
          setSubject(guruSubjects[0]);
        } else {
          setSubject(exam.subject || guruSubjects[0]);
        }
      } else {
        setSubject(exam.subject || '');
      }
      setSelectedClasses(parseTargetClasses(exam.gradeClass));
      setAcademicYear(exam.academicYear || '2025/2026 Ganjil');
      setDurationMinutes(exam.durationMinutes || 90);
      setToken(exam.token || 'OSIS2026');
      setPassingGrade(exam.passingGrade || 75);
      setTeacherName(exam.teacherName || 'Tim Pembina OSIS & Kesiswaan SMAN 1 Batu');
      setDefaultOptionScores(
        exam.defaultOptionScores || { A: 10, B: 8, C: 6, D: 4, E: 2 }
      );
      setUseWeightedScoring(exam.useWeightedScoring ?? false);
      setQuestions(exam.questions ? [...exam.questions] : []);
      setIsActive(exam.isActive ?? true);
      setShowInstantScore(exam.showInstantScore ?? true);
      setShuffleQuestions(exam.shuffleQuestions ?? false);
      setShuffleOptions(exam.shuffleOptions ?? false);
      setBlockEarlyExit(exam.blockEarlyExit ?? true);
      setDisallowMultipleAttempts(exam.disallowMultipleAttempts ?? true);
    } else {
      setTitle('');
      setSelectedClasses([...ALL_SCHOOL_CLASSES]);
      setAcademicYear('2025/2026 Ganjil');
      setDurationMinutes(90);
      setToken('BATU' + Math.floor(1000 + Math.random() * 9000));
      setPassingGrade(75);

      if (isGuru && guruSubjects.length > 0) {
        setSubject(guruSubjects[0]);
      } else if (availableSubjects && availableSubjects.length > 0) {
        setSubject(availableSubjects[0]);
      } else {
        setSubject('');
      }

      setTeacherName(currentAdmin?.name || 'Guru SMAN 1 Batu');
      setDefaultOptionScores({ A: 10, B: 0, C: 0, D: 0, E: 0 });
      setUseWeightedScoring(false);
      setQuestions([]);
      setIsActive(true);
      setShowInstantScore(true);
      setShuffleQuestions(false);
      setShuffleOptions(false);
      setBlockEarlyExit(true);
      setDisallowMultipleAttempts(true);
    }
    setActiveTab('settings');
  }, [exam, isOpen, currentAdmin, availableSubjects]);

  if (!isOpen) return null;

  const handleApplyPresetToAll = (preset: OptionScoreMap) => {
    setDefaultOptionScores(preset);
    const updated = questions.map((q) => ({
      ...q,
      optionScores: { ...preset },
    }));
    setQuestions(updated);
  };

  const handleAddQuestion = () => {
    if (questions.length >= 50) {
      alert('Kapasitas maksimal bank soal adalah 50 butir.');
      return;
    }

    const nextNum = questions.length + 1;
    const newQ: Question = {
      id: `q-${Date.now()}-${nextNum}`,
      number: nextNum,
      text: `Pertanyaan nomor ${nextNum}...`,
      options: [
        { key: 'A', text: 'Pilihan Jawaban A' },
        { key: 'B', text: 'Pilihan Jawaban B' },
        { key: 'C', text: 'Pilihan Jawaban C' },
        { key: 'D', text: 'Pilihan Jawaban D' },
        { key: 'E', text: 'Pilihan Jawaban E' },
      ],
      optionScores: { ...defaultOptionScores },
      correctOption: 'A',
      explanation: 'Penjelasan materi soal.',
    };

    setQuestions([...questions, newQ]);
    setQuestionsPage(Math.ceil((questions.length + 1) / questionsPerPage));
  };

  const handleRemoveQuestion = (index: number) => {
    const updated = questions.filter((_, i) => i !== index).map((q, idx) => ({
      ...q,
      number: idx + 1,
    }));
    setQuestions(updated);
  };

  const handleUpdateQuestion = (index: number, field: keyof Question, value: any) => {
    const updated = [...questions];
    updated[index] = { ...updated[index], [field]: value };
    setQuestions(updated);
  };

  const handleUpdateOptionText = (qIndex: number, optKey: OptionKey, text: string) => {
    const updated = [...questions];
    const q = updated[qIndex];
    const opts = q.options.map((o) => (o.key === optKey ? { ...o, text } : o));
    updated[qIndex] = { ...q, options: opts };
    setQuestions(updated);
  };

  const handleUpdateOptionScore = (qIndex: number, optKey: OptionKey, score: number) => {
    const updated = [...questions];
    const q = updated[qIndex];
    updated[qIndex] = {
      ...q,
      optionScores: {
        ...q.optionScores,
        [optKey]: score,
      },
    };
    setQuestions(updated);
  };

  const handleSetQuestionCorrectOption = (qIndex: number, optKey: OptionKey) => {
    const updated = [...questions];
    const q = updated[qIndex];
    if (!q) return;
    const newScores: OptionScoreMap = {
      A: optKey === 'A' ? 10 : 0,
      B: optKey === 'B' ? 10 : 0,
      C: optKey === 'C' ? 10 : 0,
      D: optKey === 'D' ? 10 : 0,
      E: optKey === 'E' ? 10 : 0,
    };
    updated[qIndex] = {
      ...q,
      correctOption: optKey,
      optionScores: newScores,
    };
    setQuestions(updated);
  };

  const toggleClass = (cls: string) => {
    setSelectedClasses((prev) =>
      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
    );
  };

  const handleSelectAllClasses = () => {
    setSelectedClasses([...ALL_SCHOOL_CLASSES]);
  };

  const handleSelectGradeX = () => {
    setSelectedClasses((prev) => Array.from(new Set([...prev, ...KELAS_X_OPTIONS])));
  };

  const handleSelectGradeXI = () => {
    setSelectedClasses((prev) => Array.from(new Set([...prev, ...KELAS_XI_OPTIONS])));
  };

  const handleSelectGradeXII = () => {
    setSelectedClasses((prev) => Array.from(new Set([...prev, ...KELAS_XII_OPTIONS])));
  };

  const handleClearClasses = () => {
    setSelectedClasses([]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let finalSubject = subject.trim();
    if (currentAdmin?.role === 'Guru Pengampu') {
      const guruSubjects = (currentAdmin.subjects && currentAdmin.subjects.length > 0)
        ? currentAdmin.subjects.map((s) => s.trim()).filter(Boolean)
        : (currentAdmin.subject ? currentAdmin.subject.split(',').map((s) => s.trim()).filter(Boolean) : []);
      if (guruSubjects.length === 1) {
        finalSubject = guruSubjects[0];
      } else if (guruSubjects.length > 1) {
        const matched = guruSubjects.find(
          (gs) => gs.toLowerCase() === finalSubject.toLowerCase()
        );
        if (matched) {
          finalSubject = matched;
        }
      }
    }

    if (!title.trim() || !finalSubject) {
      alert('Harap isi nama paket soal dan mata pelajaran.');
      return;
    }

    if (selectedClasses.length === 0) {
      alert('Pilih minimal 1 target kelas untuk paket ujian ini.');
      return;
    }

    const formattedGradeClass =
      selectedClasses.length === ALL_SCHOOL_CLASSES.length
        ? 'Semua Kelas (X, XI, XII)'
        : sortClassList(selectedClasses).join(', ');

    const saved: Exam = {
      id: exam?.id || `exam-${Date.now()}`,
      title: title.trim(),
      subject: finalSubject,
      gradeClass: formattedGradeClass,
      academicYear,
      durationMinutes: Number(durationMinutes),
      token: token.trim().toUpperCase(),
      passingGrade: Number(passingGrade),
      teacherName: teacherName.trim(),
      defaultOptionScores,
      questions,
      shuffleQuestions,
      shuffleOptions,
      showInstantScore,
      showExplanationAfter: exam?.showExplanationAfter ?? true,
      allowReview: exam?.allowReview ?? true,
      maxCheatViolations: 3,
      isActive,
      blockEarlyExit,
      disallowMultipleAttempts,
      useWeightedScoring,
      createdAt: exam?.createdAt || new Date().toISOString(),
    };

    onSaveExam(saved);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-colors duration-200">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-5xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200/90 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white flex items-center justify-center font-bold">
              <FileEdit className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-900 dark:text-white text-base">
                {exam ? 'Edit Paket Ujian & Bobot Nilai' : 'Buat Paket Ujian Baru'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pengaturan umum, alokasi waktu, token, dan bobot opsi (A/B/C/D/E)
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="px-6 pt-3 bg-slate-50/50 dark:bg-slate-850 border-b border-slate-200 dark:border-slate-800 flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`px-4 py-2 text-xs font-semibold rounded-t-xl transition-all cursor-pointer ${
              activeTab === 'settings'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 border-t border-x border-slate-200 dark:border-slate-700 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            1. Pengaturan Ujian & Token
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('questions')}
            className={`px-4 py-2 text-xs font-semibold rounded-t-xl transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'questions'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 border-t border-x border-slate-200 dark:border-slate-700 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>2. Editor Soal & Bobot Opsi</span>
            <span className="bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[10px] px-2 py-0.5 rounded-full font-bold">
              {questions.length} / 50
            </span>
          </button>
        </div>

        {/* Body content */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === 'settings' ? (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Nama Paket Soal / Judul Ujian
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Contoh: UH 1 Berpikir Komputasional / PTS Matematika Kelas X"
                    required
                    className="w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3.5 py-2 text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">
                      Mata Pelajaran <span className="text-rose-500">*</span>
                    </label>
                    {currentAdmin?.role === 'Guru Pengampu' && (
                      <span className="text-[10px] text-blue-600 dark:text-blue-400 font-bold">
                        Terkunci sesuai mapel guru
                      </span>
                    )}
                  </div>
                  {currentAdmin?.role === 'Guru Pengampu' ? (
                    (() => {
                      const guruSubjects = (currentAdmin.subjects && currentAdmin.subjects.length > 0)
                        ? currentAdmin.subjects
                        : (currentAdmin.subject ? currentAdmin.subject.split(',').map((s) => s.trim()).filter(Boolean) : []);
                      if (guruSubjects.length > 1) {
                        const selectOptions =
                          subject && !guruSubjects.some((gs) => gs.toLowerCase() === subject.trim().toLowerCase())
                            ? [subject, ...guruSubjects]
                            : guruSubjects;
                        return (
                          <select
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            className="w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3.5 py-2 text-xs font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          >
                            {selectOptions.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        );
                      }
                      const lockedSubj = guruSubjects[0] || currentAdmin.subject || subject;
                      return (
                        <div className="relative">
                          <input
                            type="text"
                            value={lockedSubj}
                            readOnly
                            className="w-full bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold rounded-xl px-3.5 py-2 text-xs cursor-not-allowed"
                          />
                          <span className="absolute right-3 top-2 text-[10px] bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-bold px-2 py-0.5 rounded-md">
                            Hak Akses Terkunci
                          </span>
                        </div>
                      );
                    })()
                  ) : (
                    <div className="space-y-1.5">
                      <input
                        type="text"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="Contoh: Pendidikan Karakter & Literasi"
                        required
                        className="w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3.5 py-2 text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
                      />
                      {availableSubjects && availableSubjects.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] text-slate-400 shrink-0">Pilih cepat:</span>
                          <select
                            onChange={(e) => {
                              if (e.target.value) {
                                setSubject(e.target.value);
                                e.target.value = '';
                              }
                            }}
                            defaultValue=""
                            className="text-[11px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-slate-700 dark:text-slate-300"
                          >
                            <option value="" disabled>-- Pilih dari Mapel CBT --</option>
                            {availableSubjects.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Target Classes Selection Box */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-900 dark:text-white uppercase">
                      Target Kelas Peserta Ujian (Centangan)
                    </label>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Centang kelas yang berhak mengikuti paket ujian ini. Hanya siswa dari kelas terpilih yang dapat mengakses ujian.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 text-[11px] font-bold px-2.5 py-1 rounded-full border border-blue-200 dark:border-blue-800">
                      {selectedClasses.length === ALL_SCHOOL_CLASSES.length
                        ? 'Semua 36 Kelas Terpilih'
                        : `${selectedClasses.length} / 36 Kelas Terpilih`}
                    </span>
                    <button
                      type="button"
                      onClick={handleSelectAllClasses}
                      className="px-2 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 shadow-xs cursor-pointer"
                    >
                      Pilih Semua
                    </button>
                    <button
                      type="button"
                      onClick={handleSelectGradeX}
                      className="px-2 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 shadow-xs cursor-pointer"
                    >
                      + Semua X
                    </button>
                    <button
                      type="button"
                      onClick={handleSelectGradeXI}
                      className="px-2 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 shadow-xs cursor-pointer"
                    >
                      + Semua XI
                    </button>
                    <button
                      type="button"
                      onClick={handleSelectGradeXII}
                      className="px-2 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 shadow-xs cursor-pointer"
                    >
                      + Semua XII
                    </button>
                    <button
                      type="button"
                      onClick={handleClearClasses}
                      className="px-2 py-1 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 text-[11px] font-semibold rounded-lg border border-rose-200 dark:border-rose-800 shadow-xs cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  {/* Tingkat X */}
                  <div>
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Tingkat Kelas X (X-1 s/d X-12):
                    </span>
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-1.5">
                      {KELAS_X_OPTIONS.map((cls) => {
                        const isChecked = selectedClasses.includes(cls);
                        return (
                          <button
                            key={cls}
                            type="button"
                            onClick={() => toggleClass(cls)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center justify-between gap-1.5 cursor-pointer ${
                              isChecked
                                ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                            }`}
                          >
                            <span>{cls}</span>
                            <span className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[9px] font-bold ${
                              isChecked ? 'bg-white text-blue-600' : 'border border-slate-300 dark:border-slate-600'
                            }`}>
                              {isChecked ? '✓' : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Tingkat XI */}
                  <div>
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Tingkat Kelas XI (XI-1 s/d XI-12):
                    </span>
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-1.5">
                      {KELAS_XI_OPTIONS.map((cls) => {
                        const isChecked = selectedClasses.includes(cls);
                        return (
                          <button
                            key={cls}
                            type="button"
                            onClick={() => toggleClass(cls)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center justify-between gap-1.5 cursor-pointer ${
                              isChecked
                                ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                            }`}
                          >
                            <span>{cls}</span>
                            <span className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[9px] font-bold ${
                              isChecked ? 'bg-white text-blue-600' : 'border border-slate-300 dark:border-slate-600'
                            }`}>
                              {isChecked ? '✓' : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Tingkat XII */}
                  <div>
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Tingkat Kelas XII (XII-1 s/d XII-12):
                    </span>
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-1.5">
                      {KELAS_XII_OPTIONS.map((cls) => {
                        const isChecked = selectedClasses.includes(cls);
                        return (
                          <button
                            key={cls}
                            type="button"
                            onClick={() => toggleClass(cls)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center justify-between gap-1.5 cursor-pointer ${
                              isChecked
                                ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                            }`}
                          >
                            <span>{cls}</span>
                            <span className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[9px] font-bold ${
                              isChecked ? 'bg-white text-blue-600' : 'border border-slate-300 dark:border-slate-600'
                            }`}>
                              {isChecked ? '✓' : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Durasi Pengerjaan (Menit)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={300}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3.5 py-2 text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    KKM (Passing Grade)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={passingGrade}
                    onChange={(e) => setPassingGrade(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3.5 py-2 text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Token Masuk Ujian
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={token}
                      onChange={(e) => setToken(e.target.value.toUpperCase())}
                      className="w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3.5 py-2 text-xs font-mono font-bold uppercase tracking-wider focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setToken('BATU' + Math.floor(1000 + Math.random() * 9000))}
                      className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-xl transition-colors cursor-pointer border border-slate-200 dark:border-slate-700"
                    >
                      Acak
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Guru Pengampu
                  </label>
                  <input
                    type="text"
                    value={teacherName}
                    onChange={(e) => setTeacherName(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3.5 py-2 text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Scoring Mode & Option Weights Setting */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4">
                <div className="flex items-center gap-2">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold ${
                    !useWeightedScoring
                      ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                      : 'bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300'
                  }`}>
                    <Sliders className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wide">
                      Pengaturan Bobot Pada Jawaban
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Tentukan apakah penilaian menggunakan 1 kunci jawaban benar (tanpa bobot opsi) atau pembobotan nilai per opsi.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {/* Option 1: 1 Jawaban Benar (Nonaktif Bobot) */}
                  <div
                    onClick={() => {
                      setUseWeightedScoring(false);
                      handleApplyPresetToAll({ A: 10, B: 0, C: 0, D: 0, E: 0 });
                    }}
                    className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 select-none ${
                      !useWeightedScoring
                        ? 'bg-blue-50/80 dark:bg-blue-950/40 border-blue-400 dark:border-blue-700 text-blue-950 dark:text-blue-200 shadow-xs ring-1 ring-blue-500/20'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="weighted-scoring-mode"
                      id="mode-single-correct"
                      checked={!useWeightedScoring}
                      onChange={() => {
                        setUseWeightedScoring(false);
                        handleApplyPresetToAll({ A: 10, B: 0, C: 0, D: 0, E: 0 });
                      }}
                      className="w-4 h-4 text-blue-600 cursor-pointer mt-0.5"
                    />
                    <div>
                      <label htmlFor="mode-single-correct" className="text-xs font-bold text-slate-900 dark:text-white cursor-pointer flex items-center gap-1.5">
                        <span>Tidak Aktif Bobot (1 Jawaban Benar)</span>
                        {!useWeightedScoring && (
                          <span className="bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 text-[10px] font-semibold px-1.5 py-0.2 rounded">
                            Aktif
                          </span>
                        )}
                      </label>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                        Standar pilihan ganda: Hanya 1 jawaban benar (100% poin), opsi salah lainnya bernilai 0. Cocok untuk ujian Informatika & mata pelajaran umum.
                      </p>
                    </div>
                  </div>

                  {/* Option 2: Bobot Bertingkat */}
                  <div
                    onClick={() => setUseWeightedScoring(true)}
                    className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 select-none ${
                      useWeightedScoring
                        ? 'bg-purple-50/80 dark:bg-purple-950/40 border-purple-400 dark:border-purple-700 text-purple-950 dark:text-purple-200 shadow-xs ring-1 ring-purple-500/20'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="weighted-scoring-mode"
                      id="mode-weighted"
                      checked={useWeightedScoring}
                      onChange={() => setUseWeightedScoring(true)}
                      className="w-4 h-4 text-purple-600 cursor-pointer mt-0.5"
                    />
                    <div>
                      <label htmlFor="mode-weighted" className="text-xs font-bold text-slate-900 dark:text-white cursor-pointer flex items-center gap-1.5">
                        <span>Aktifkan Bobot Poin Per Opsi</span>
                        {useWeightedScoring && (
                          <span className="bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 text-[10px] font-semibold px-1.5 py-0.2 rounded">
                            Aktif
                          </span>
                        )}
                      </label>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                        Skor bertingkat: Tiap opsi A–E memiliki bobot poin tersendiri (misal 10, 8, 6, 4, 2). Cocok untuk asesmen psikologi, minat bakat, atau OSIS.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Show Option Score Inputs only when useWeightedScoring is true */}
                {useWeightedScoring ? (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Preset Bobot Bawaan:</span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleApplyPresetToAll({ A: 10, B: 5, C: 4, D: 3, E: 2 })}
                          className="bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-blue-600 dark:text-blue-400 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold px-2 py-1 rounded-lg transition-colors cursor-pointer"
                        >
                          Set A:10, B:5, C:4, D:3, E:2
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-5 gap-2 pt-1">
                      {(['A', 'B', 'C', 'D', 'E'] as OptionKey[]).map((k) => (
                        <div key={k} className="bg-white dark:bg-slate-800 p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                          <span className="text-[11px] font-bold text-slate-900 dark:text-white block">Opsi {k}</span>
                          <input
                            type="number"
                            value={defaultOptionScores[k]}
                            onChange={(e) =>
                              setDefaultOptionScores({
                                ...defaultOptionScores,
                                [k]: Number(e.target.value),
                              })
                            }
                            className="w-full text-center font-bold text-purple-600 dark:text-purple-400 text-xs mt-1 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 rounded-lg py-1 focus:ring-1 focus:ring-purple-500 focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-3 bg-emerald-50/60 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800/60 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Mode 1 Jawaban Benar aktif: Penilaian otomatis menggunakan kunci jawaban master (jawaban benar = 100%, lainnya = 0).</span>
                  </div>
                )}
              </div>

              {/* Randomization / Anti-Cheat Section */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 flex items-center justify-center font-bold">
                    <Shuffle className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wide">
                      Pengacakan Soal & Pilihan Jawaban (Anti-Mencontek)
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Hasil akhir, penilaian, dan analisis butir soal tetap 100% tersinkronisasi akurat dengan kunci jawaban master.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {/* Shuffle Questions Toggle Card */}
                  <div
                    onClick={() => setShuffleQuestions(!shuffleQuestions)}
                    className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 select-none ${
                      shuffleQuestions
                        ? 'bg-purple-50/80 dark:bg-purple-950/40 border-purple-300 dark:border-purple-800 text-purple-950 dark:text-purple-200 shadow-xs'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      id="shuffle-questions-toggle"
                      checked={shuffleQuestions}
                      onChange={(e) => setShuffleQuestions(e.target.checked)}
                      className="w-4 h-4 text-purple-600 rounded cursor-pointer mt-0.5"
                    />
                    <div>
                      <label htmlFor="shuffle-questions-toggle" className="text-xs font-bold text-slate-900 dark:text-white cursor-pointer flex items-center gap-1.5">
                        <span>Acak Urutan Soal</span>
                        {shuffleQuestions && (
                          <span className="bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 text-[10px] font-semibold px-1.5 py-0.2 rounded">
                            Aktif
                          </span>
                        )}
                      </label>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                        Setiap siswa menerima urutan butir soal yang berbeda secara acak saat ujian berlangsung.
                      </p>
                    </div>
                  </div>

                  {/* Shuffle Options Toggle Card */}
                  <div
                    onClick={() => setShuffleOptions(!shuffleOptions)}
                    className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 select-none ${
                      shuffleOptions
                        ? 'bg-purple-50/80 dark:bg-purple-950/40 border-purple-300 dark:border-purple-800 text-purple-950 dark:text-purple-200 shadow-xs'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      id="shuffle-options-toggle"
                      checked={shuffleOptions}
                      onChange={(e) => setShuffleOptions(e.target.checked)}
                      className="w-4 h-4 text-purple-600 rounded cursor-pointer mt-0.5"
                    />
                    <div>
                      <label htmlFor="shuffle-options-toggle" className="text-xs font-bold text-slate-900 dark:text-white cursor-pointer flex items-center gap-1.5">
                        <span>Acak Pilihan Opsi (A-E)</span>
                        {shuffleOptions && (
                          <span className="bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 text-[10px] font-semibold px-1.5 py-0.2 rounded">
                            Aktif
                          </span>
                        )}
                      </label>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                        Pilihan ganda A, B, C, D, E pada setiap soal diacak secara dinamis bagi setiap peserta.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Pengaturan & Kebijakan Ujian */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3.5">
                <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wide">
                  Kebijakan & Keamanan Ujian
                </h4>

                {/* Kunci Ujian: Anak-anak tidak bisa keluar sebelum waktu selesai */}
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    id="block-early-exit-toggle"
                    checked={blockEarlyExit}
                    onChange={(e) => setBlockEarlyExit(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded cursor-pointer mt-0.5"
                  />
                  <div>
                    <label htmlFor="block-early-exit-toggle" className="text-xs font-bold text-slate-900 dark:text-white cursor-pointer flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-amber-500" />
                      <span>Kunci Ujian: Siswa Tidak Bisa Keluar / Kumpulkan Sebelum Waktu Selesai</span>
                    </label>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Mencegah siswa keluar atau mengumpulkan ujian lebih awal. Tombol kumpulkan terkunci dan lembar ujian baru otomatis dikirim saat waktu habis (00:00).
                    </p>
                  </div>
                </div>

                {/* Batasi 1x Mengerjakan (Siswa Tidak Bisa Mengerjakan 2x) */}
                <div className="flex items-start gap-3 pt-2 border-t border-slate-200 dark:border-slate-700/60">
                  <input
                    type="checkbox"
                    id="disallow-multiple-attempts-toggle"
                    checked={disallowMultipleAttempts}
                    onChange={(e) => setDisallowMultipleAttempts(e.target.checked)}
                    className="w-4 h-4 text-rose-600 rounded cursor-pointer mt-0.5"
                  />
                  <div>
                    <label htmlFor="disallow-multiple-attempts-toggle" className="text-xs font-bold text-slate-900 dark:text-white cursor-pointer flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
                      <span>Batasi 1 Kali Pengerjaan: Siswa Tidak Bisa Mengerjakan Ujian 2x</span>
                      {disallowMultipleAttempts && (
                        <span className="bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 text-[10px] font-semibold px-1.5 py-0.2 rounded">
                          Terkunci 1x
                        </span>
                      )}
                    </label>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Mencegah siswa yang sudah selesai mengumpulkan ujian untuk login atau mengerjakan ulang. Siswa yang mencoba masuk kembali akan otomatis ditolak sistem.
                    </p>
                  </div>
                </div>

                {/* Status Aktif */}
                <div className="flex items-center gap-3 pt-2 border-t border-slate-200 dark:border-slate-700/60">
                  <input
                    type="checkbox"
                    id="active-toggle"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded cursor-pointer"
                  />
                  <label htmlFor="active-toggle" className="text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                    Aktifkan Paket Ujian Ini (Dapat Diakses Siswa di Halaman Depan)
                  </label>
                </div>

                {/* Tampilkan Nilai */}
                <div className="flex items-start gap-3 pt-2 border-t border-slate-200 dark:border-slate-700/60">
                  <input
                    type="checkbox"
                    id="instant-score-toggle"
                    checked={showInstantScore}
                    onChange={(e) => setShowInstantScore(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded cursor-pointer mt-0.5"
                  />
                  <div>
                    <label htmlFor="instant-score-toggle" className="text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                      Tampilkan Nilai ke Siswa Setelah Selesai Mengerjakan Ujian
                    </label>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Jika dinonaktifkan, siswa hanya melihat tanda terima bahwa ujian telah berhasil dikirim tanpa menampilkan skor/kelulusan.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Questions Tab */
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-extrabold text-slate-900 dark:text-white text-sm">
                    Daftar Butir Soal ({questions.length} / 50)
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Setiap opsi memiliki pengaturan nilai bobot tersendiri.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleAddQuestion}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs px-4 py-2 rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Soal Baru</span>
                </button>
              </div>

              {totalQuestions > 0 && (
                <Pagination
                  currentPage={safeQuestionsPage}
                  totalItems={totalQuestions}
                  pageSize={questionsPerPage}
                  pageSizeOptions={[5, 10, 20]}
                  onPageChange={(page) => setQuestionsPage(page)}
                  onPageSizeChange={(size) => {
                    setQuestionsPerPage(size);
                    setQuestionsPage(1);
                  }}
                  itemLabel="butir soal"
                  className="pb-1"
                />
              )}

              {questions.length === 0 ? (
                <div className="text-center py-12 bg-slate-50 dark:bg-slate-800/40 rounded-3xl border-2 border-dashed border-slate-200 dark:border-slate-700">
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Belum ada soal pada paket ini.</p>
                  <button
                    type="button"
                    onClick={handleAddQuestion}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-4 py-2 rounded-xl"
                  >
                    Tambah Soal Pertama
                  </button>
                </div>
              ) : (
                <div className="space-y-5">
                  {paginatedQuestions.map((q, pIdx) => {
                    const qIdx = (safeQuestionsPage - 1) * questionsPerPage + pIdx;
                    return (
                    <div
                      key={q.id || qIdx}
                      className="bg-white dark:bg-slate-850 rounded-3xl p-5 border border-slate-200 dark:border-slate-700/80 shadow-xs space-y-4 relative"
                    >
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                        <span className="font-bold text-xs text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-2.5 py-1 rounded-xl border border-blue-100 dark:border-blue-900">
                          Nomor {q.number}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleRemoveQuestion(qIdx)}
                          className="text-rose-500 dark:text-rose-400 hover:text-rose-700 p-1.5 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/50 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      </div>

                      {/* Question text */}
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                          Teks Pertanyaan
                        </label>
                        <textarea
                          rows={5}
                          value={q.text}
                          onChange={(e) => handleUpdateQuestion(qIdx, 'text', e.target.value)}
                          className="w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-2xl p-3 text-xs sm:text-sm leading-relaxed focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>

                      {/* Options & Weight / Key Editor */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase">
                            {useWeightedScoring
                              ? 'Opsi Jawaban & Bobot Nilai Poin Tiap Opsi'
                              : 'Opsi Jawaban & Pilihan Kunci Jawaban Benar'}
                          </label>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            !useWeightedScoring
                              ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                              : 'bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300'
                          }`}>
                            {!useWeightedScoring ? 'Mode: 1 Jawaban Benar' : 'Mode: Bobot Bertingkat'}
                          </span>
                        </div>

                        {(['A', 'B', 'C', 'D', 'E'] as OptionKey[]).map((optKey) => {
                          const currentOpt = q.options.find((o) => o.key === optKey);
                          const optScore = q.optionScores[optKey] ?? 0;
                          const isCorrect = q.correctOption === optKey;
                          return (
                            <div
                              key={optKey}
                              className={`flex items-start gap-2 p-2 rounded-2xl border transition-all ${
                                !useWeightedScoring && isCorrect
                                  ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/30'
                                  : 'border-transparent'
                              }`}
                            >
                              <span className={`w-7 h-7 rounded-xl font-bold text-xs flex items-center justify-center shrink-0 mt-1 ${
                                !useWeightedScoring && isCorrect
                                  ? 'bg-emerald-600 text-white shadow-xs'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                              }`}>
                                {optKey}
                              </span>

                              <textarea
                                rows={2}
                                value={currentOpt?.text || ''}
                                onChange={(e) => handleUpdateOptionText(qIdx, optKey, e.target.value)}
                                placeholder={`Teks pilihan opsi ${optKey}...`}
                                className="flex-1 bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none resize-y leading-relaxed"
                              />

                              {useWeightedScoring ? (
                                <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1 shrink-0">
                                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Nilai:</span>
                                  <input
                                    type="number"
                                    value={optScore}
                                    onChange={(e) => handleUpdateOptionScore(qIdx, optKey, Number(e.target.value))}
                                    className="w-12 text-center font-bold text-xs text-blue-700 dark:text-blue-400 bg-transparent focus:outline-none"
                                  />
                                  <span className="text-[10px] text-slate-400">p</span>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSetQuestionCorrectOption(qIdx, optKey)}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all flex items-center gap-1 cursor-pointer ${
                                    isCorrect
                                      ? 'bg-emerald-600 text-white shadow-xs ring-1 ring-emerald-500'
                                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                                  }`}
                                  title={isCorrect ? 'Opsi ini adalah kunci jawaban benar' : 'Klik untuk jadikan opsi ini sebagai kunci jawaban'}
                                >
                                  {isCorrect && <CheckCircle2 className="w-3.5 h-3.5" />}
                                  <span>{isCorrect ? 'Kunci Benar' : 'Pilih Kunci'}</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Explanation */}
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                          Pembahasan / Penjelasan Soal (Opsional)
                        </label>
                        <input
                          type="text"
                          value={q.explanation || ''}
                          onChange={(e) => handleUpdateQuestion(qIdx, 'explanation', e.target.value)}
                          placeholder="Penjelasan materi untuk ditampilkan di laporan nilai siswa..."
                          className="w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3 py-1.5 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {totalQuestions > questionsPerPage && (
              <Pagination
                currentPage={safeQuestionsPage}
                totalItems={totalQuestions}
                pageSize={questionsPerPage}
                pageSizeOptions={[5, 10, 20]}
                onPageChange={(page) => setQuestionsPage(page)}
                onPageSizeChange={(size) => {
                  setQuestionsPerPage(size);
                  setQuestionsPage(1);
                }}
                itemLabel="butir soal"
                className="pt-2"
              />
            )}
          </div>
          )}

          {/* Footer Action */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50 -mx-6 -mb-6 p-6 rounded-b-3xl">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Batal
            </button>

            <button
              type="submit"
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs px-5 py-2.5 rounded-xl shadow-xs flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>Simpan Pengaturan Ujian</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
