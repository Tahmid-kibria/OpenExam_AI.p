import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  FileCheck2,
  FileText,
  Keyboard,
  Loader2,
  Plus,
  Printer,
  RotateCcw,
  School,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { ScrollReveal3D } from './ScrollReveal3D';
import { ScrollTextReveal } from './ScrollTextReveal';
import { TeacherSchoolHub, type PendingKhataBatch } from './TeacherSchoolHub';
import { TeacherSuitePro } from './TeacherSuitePro';
import { getLanguageMeta, getTranslations } from '../data/languages';
import { soundEngine } from '../utils/soundEngine';
import type {
  FeeRecord,
  FullKhataGradeResult,
  GradedKhataRecord,
  McqAnswerKey,
  McqOption,
  StudyAlarm,
  TeacherLessonPlan,
  UILanguage,
} from '../types/workspace';

interface TeacherPortalProps {
  activeTab:
    | 'teacher-grader'
    | 'teacher-analytics'
    | 'teacher-papers'
    | 'teacher-school'
    | 'teacher-suite';
  language: UILanguage;
  schoolName?: string;
  answerKeys: McqAnswerKey[];
  gradedKhatas: GradedKhataRecord[];
  fullKhatas: FullKhataGradeResult[];
  pendingBatches: PendingKhataBatch[];
  feeRecords: FeeRecord[];
  lessonPlans: TeacherLessonPlan[];
  onAddAnswerKey: (key: McqAnswerKey) => void;
  onSaveGradedKhata: (record: GradedKhataRecord) => void;
  onDeleteGradedKhata: (id: string) => void;
  onSaveFullKhata: (record: FullKhataGradeResult) => void;
  onDeleteFullKhata: (id: string) => void;
  onAddBatch: (batch: Omit<PendingKhataBatch, 'id'>) => void;
  onUpdateBatchCount: (id: string, delta: number) => void;
  onDeleteBatch: (id: string) => void;
  onAddAlarm: (alarm: Omit<StudyAlarm, 'id'>) => void;
  onAddFeeRecord: (record: Omit<FeeRecord, 'id'>) => void;
  onToggleFeePaid: (id: string) => void;
  onDeleteFeeRecord: (id: string) => void;
  onAddLessonPlan: (plan: Omit<TeacherLessonPlan, 'id'>) => void;
  onToggleLessonDone: (id: string) => void;
  onDeleteLessonPlan: (id: string) => void;
  onNavigateTab: (
    tab:
      | 'teacher-grader'
      | 'teacher-analytics'
      | 'teacher-papers'
      | 'teacher-school'
      | 'teacher-suite'
  ) => void;
  onOpenClassroom?: () => void;
}

interface GeneratedPaperResult {
  title: string;
  mcqs: Array<{
    prompt: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctOption: string;
    explanation: string;
  }>;
  creativeQuestions: Array<{
    stem: string;
    ka: string;
    kha: string;
    ga: string;
    gha: string;
    rubricHint: string;
  }>;
}

const OPTION_KEYS: McqOption[] = ['A', 'B', 'C', 'D'];
const BANGLA_LABELS: Record<McqOption, string> = {
  A: 'ক',
  B: 'খ',
  C: 'গ',
  D: 'ঘ',
};

function parseAnswerStream(
  raw: string,
  total: number
): Record<number, McqOption | null> {
  const cleaned = raw
    .replace(/\d+[\.\)\:\-]/g, ' ')
    .replace(/[^A-Da-d1-4কখগঘ0xX\-]/g, '');
  const result: Record<number, McqOption | null> = {};
  let q = 1;
  for (const ch of cleaned) {
    if (q > total) break;
    const up = ch.toUpperCase();
    if (up === 'A' || ch === '1' || ch === 'ক') {
      result[q] = 'A';
      q++;
    } else if (up === 'B' || ch === '2' || ch === 'খ') {
      result[q] = 'B';
      q++;
    } else if (up === 'C' || ch === '3' || ch === 'গ') {
      result[q] = 'C';
      q++;
    } else if (up === 'D' || ch === '4' || ch === 'ঘ') {
      result[q] = 'D';
      q++;
    } else if (up === 'X' || ch === '0' || ch === '-') {
      result[q] = null;
      q++;
    }
  }
  return result;
}

function nextRollSuggestion(currentRoll: string): string {
  const trimmed = currentRoll.trim();
  const num = Number(trimmed);
  if (trimmed && !Number.isNaN(num) && Number.isFinite(num)) {
    return String(num + 1);
  }
  return trimmed ? `${trimmed}-next` : '103';
}

export const TeacherPortal: React.FC<TeacherPortalProps> = ({
  activeTab,
  language,
  schoolName,
  answerKeys,
  gradedKhatas,
  fullKhatas,
  pendingBatches,
  feeRecords,
  lessonPlans,
  onAddAnswerKey,
  onSaveGradedKhata,
  onDeleteGradedKhata,
  onSaveFullKhata,
  onDeleteFullKhata,
  onAddBatch,
  onUpdateBatchCount,
  onDeleteBatch,
  onAddAlarm,
  onAddFeeRecord,
  onToggleFeePaid,
  onDeleteFeeRecord,
  onAddLessonPlan,
  onToggleLessonDone,
  onDeleteLessonPlan,
  onNavigateTab,
  onOpenClassroom,
}) => {
  const langMeta = getLanguageMeta(language);
  const t = getTranslations(language);
  const [selectedKeyId, setSelectedKeyId] = useState<string>(answerKeys[0]?.id || '');
  const activeKey = useMemo(
    () => answerKeys.find((k) => k.id === selectedKeyId) || answerKeys[0],
    [answerKeys, selectedKeyId]
  );

  // Grader settings & state
  const [useBanglaOptions, setUseBanglaOptions] = useState(false);
  const [graderMode, setGraderMode] = useState<'burst' | 'paste' | 'photo' | 'full-khata'>('burst');
  const [showKeyHint, setShowKeyHint] = useState(true);
  const [studentName, setStudentName] = useState('');
  const [rollNumber, setRollNumber] = useState('103');
  const [cursorQ, setCursorQ] = useState(1);
  const [studentAnswers, setStudentAnswers] = useState<Record<number, McqOption | null>>({});
  const [batchPasteText, setBatchPasteText] = useState('');
  const [saveToast, setSaveToast] = useState<string | null>(null);

  // Photo AI OMR scanner state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [scanPreviewUrl, setScanPreviewUrl] = useState<string | null>(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  // Full Written + MCQ Khata Photo Grader state
  const fullFileInputRef = useRef<HTMLInputElement | null>(null);
  const [fullSubject, setFullSubject] = useState('Physics (পদার্থবিজ্ঞান)');
  const [fullMaxMarks, setFullMaxMarks] = useState(50);
  const [fullPreviewUrl, setFullPreviewUrl] = useState<string | null>(null);
  const [fullLoading, setFullLoading] = useState(false);
  const [fullError, setFullError] = useState<string | null>(null);
  const [fullDraftResult, setFullDraftResult] = useState<FullKhataGradeResult | null>(null);

  // New Answer Key composer state
  const [showKeyCreator, setShowKeyCreator] = useState(false);
  const [newKeyTitle, setNewKeyTitle] = useState('');
  const [newKeySubject, setNewKeySubject] = useState('Physics (পদার্থবিজ্ঞান)');
  const [newKeyClass, setNewKeyClass] = useState('Class 9–10 (SSC)');
  const [newKeyTotal, setNewKeyTotal] = useState(20);
  const [newKeyNeg, setNewKeyNeg] = useState(0);
  const [newKeyPass, setNewKeyPass] = useState(40);
  const [newKeyString, setNewKeyString] = useState('');
  const [newKeyMap, setNewKeyMap] = useState<Record<number, McqOption>>({});

  // Analytics filter state
  const [analyticsKeyFilter, setAnalyticsKeyFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Paper builder state
  const [paperClass, setPaperClass] = useState('Class 9–10 (SSC)');
  const [paperSubject, setPaperSubject] = useState('Physics (পদার্থবিজ্ঞান)');
  const [paperTopic, setPaperTopic] = useState('Force, Work & Energy');
  const [paperMcqCount, setPaperMcqCount] = useState(10);
  const [paperCreativeCount, setPaperCreativeCount] = useState(2);
  const [paperLoading, setPaperLoading] = useState(false);
  const [paperError, setPaperError] = useState<string | null>(null);
  const [generatedPaper, setGeneratedPaper] = useState<GeneratedPaperResult | null>(null);
  const [copiedPaper, setCopiedPaper] = useState(false);

  // Printable Report Card Modal State
  const [reportCard, setReportCard] = useState<{
    studentName: string;
    rollNumber: string;
    subject: string;
    examTitle: string;
    scoreText: string;
    percentage: number;
    letterGrade: string;
    passed: boolean;
    breakdown: string;
    feedback: string;
    gradedAt: string;
  } | null>(null);

  useEffect(() => {
    if (activeKey && cursorQ > activeKey.totalQuestions) {
      setCursorQ(1);
    }
  }, [activeKey, cursorQ]);

  const shortLabelFor = (opt: McqOption) =>
    useBanglaOptions ? BANGLA_LABELS[opt] : opt;

  // Live Score calculation
  const liveScore = useMemo(() => {
    if (!activeKey) {
      return {
        answered: 0,
        correct: 0,
        wrong: 0,
        skipped: 0,
        penalty: 0,
        finalScore: 0,
        pct: 0,
        passed: false,
        wrongQuestions: [] as number[],
      };
    }
    let correct = 0;
    let wrong = 0;
    let skipped = 0;
    const wrongQuestions: number[] = [];

    for (let q = 1; q <= activeKey.totalQuestions; q++) {
      const ans = studentAnswers[q];
      const keyOpt = activeKey.answers[q];
      if (!ans) {
        skipped++;
      } else if (ans === keyOpt) {
        correct++;
      } else {
        wrong++;
        wrongQuestions.push(q);
      }
    }

    const penalty = Number((wrong * activeKey.negativeMark).toFixed(2));
    const finalScore = Math.max(0, Number((correct - penalty).toFixed(2)));
    const pct =
      activeKey.totalQuestions > 0
        ? Math.round((finalScore / activeKey.totalQuestions) * 100)
        : 0;
    const passed = pct >= activeKey.passPercent;

    return {
      answered: correct + wrong,
      correct,
      wrong,
      skipped,
      penalty,
      finalScore,
      pct,
      passed,
      wrongQuestions,
    };
  }, [activeKey, studentAnswers]);

  const handleAssignOption = useCallback(
    (opt: McqOption | null) => {
      if (!activeKey) return;
      const keyAns = activeKey.answers[cursorQ];
      const isMatch = opt === null ? undefined : opt === keyAns;
      void soundEngine.playSelectTick(isMatch);

      setStudentAnswers((prev) => ({
        ...prev,
        [cursorQ]: opt,
      }));
      setCursorQ((q) => (q < activeKey.totalQuestions ? q + 1 : q));
    },
    [activeKey, cursorQ]
  );

  const handleSaveCurrentKhata = useCallback(() => {
    if (!activeKey) return;
    const finalName =
      studentName.trim() ||
      (language === 'bn'
        ? `শিক্ষার্থী রোল ${rollNumber.trim() || '1'}`
        : `Student Roll ${rollNumber.trim() || '1'}`);
    const finalRoll = rollNumber.trim() || '1';

    const record: GradedKhataRecord = {
      id: `khata-${Date.now()}`,
      studentName: finalName,
      rollNumber: finalRoll,
      keyId: activeKey.id,
      examTitle: activeKey.title,
      subject: activeKey.subject,
      totalQuestions: activeKey.totalQuestions,
      answeredCount: liveScore.answered,
      correctCount: liveScore.correct,
      wrongCount: liveScore.wrong,
      skippedCount: liveScore.skipped,
      negativePenalty: liveScore.penalty,
      finalScore: liveScore.finalScore,
      percentage: liveScore.pct,
      passed: liveScore.passed,
      wrongQuestions: liveScore.wrongQuestions,
      answers: { ...studentAnswers },
      gradedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };

    onSaveGradedKhata(record);
    void soundEngine.playCompleteChord();

    setSaveToast(
      `Saved ${finalName} (Roll ${finalRoll}) · ${liveScore.finalScore}/${activeKey.totalQuestions} (${liveScore.pct}%)`
    );
    window.setTimeout(() => setSaveToast(null), 3600);

    setStudentName('');
    setRollNumber((r) => nextRollSuggestion(r));
    setStudentAnswers({});
    setBatchPasteText('');
    setScanPreviewUrl(null);
    setCursorQ(1);
  }, [activeKey, studentName, rollNumber, language, liveScore, studentAnswers, onSaveGradedKhata]);

  useEffect(() => {
    if (activeTab !== 'teacher-grader' || graderMode !== 'burst' || showKeyCreator) {
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
      if (inInput) return;

      const k = e.key.toLowerCase();
      if (k === 'a' || k === '1') {
        e.preventDefault();
        handleAssignOption('A');
      } else if (k === 'b' || k === '2') {
        e.preventDefault();
        handleAssignOption('B');
      } else if (k === 'c' || k === '3') {
        e.preventDefault();
        handleAssignOption('C');
      } else if (k === 'd' || k === '4') {
        e.preventDefault();
        handleAssignOption('D');
      } else if (k === ' ' || k === '0' || k === 's') {
        e.preventDefault();
        handleAssignOption(null);
      } else if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
        e.preventDefault();
        setCursorQ((q) => Math.max(1, q - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (activeKey) setCursorQ((q) => Math.min(activeKey.totalQuestions, q + 1));
      } else if (e.key === 'Enter' && liveScore.answered > 0) {
        e.preventDefault();
        handleSaveCurrentKhata();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    graderMode,
    showKeyCreator,
    activeKey,
    liveScore.answered,
    handleAssignOption,
    handleSaveCurrentKhata,
  ]);

  const handleBatchTextChange = (text: string) => {
    setBatchPasteText(text);
    if (!activeKey) return;
    const parsed = parseAnswerStream(text, activeKey.totalQuestions);
    setStudentAnswers(parsed);
  };

  const handlePhotoUpload = async (file: File) => {
    if (!activeKey) return;
    setScanError(null);
    setScanLoading(true);

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setScanPreviewUrl(dataUrl);
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
      const mimeType = file.type || 'image/png';

      try {
        const resp = await fetch('/api/teacher/scan-khata', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: base64,
            mimeType,
            totalQuestions: activeKey.totalQuestions,
          }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          setScanError(data?.error || 'Could not scan MCQ sheet photo.');
          return;
        }
        if (data.studentName) setStudentName(data.studentName);
        if (data.rollNumber) setRollNumber(data.rollNumber);

        const nextAns: Record<number, McqOption | null> = {};
        for (const item of data.answers || []) {
          const qn = Number(item?.questionNumber);
          const optRaw = String(item?.option || '').trim().toUpperCase();
          if (qn >= 1 && qn <= activeKey.totalQuestions) {
            if (optRaw === 'A' || optRaw === 'B' || optRaw === 'C' || optRaw === 'D') {
              nextAns[qn] = optRaw;
            } else {
              nextAns[qn] = null;
            }
          }
        }
        setStudentAnswers(nextAns);
        setCursorQ(1);
        void soundEngine.playCompleteChord();
      } catch {
        setScanError('Network error while contacting AI Khata Scanner.');
      } finally {
        setScanLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFullKhataPhoto = (file: File) => {
    setFullError(null);
    setFullLoading(true);
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setFullPreviewUrl(dataUrl);
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
      const mimeType = file.type || 'image/png';

      try {
        const resp = await fetch('/api/teacher/grade-full-khata', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: base64,
            mimeType,
            subject: fullSubject,
            maxMarks: fullMaxMarks,
            languageName: langMeta.name,
          }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          setFullError(data?.error || 'Could not grade full exam khata.');
          return;
        }

        const graded: FullKhataGradeResult = {
          id: `full-${Date.now()}`,
          studentName: String(data.studentName || studentName || `Student Roll ${rollNumber}`),
          rollNumber: String(data.rollNumber || rollNumber || '1'),
          subject: fullSubject,
          mcqScoreText: String(data.mcqScoreText || 'Evaluated'),
          creativeScoreText: String(data.creativeScoreText || 'Evaluated'),
          scoredMarks: Number(data.scoredMarks) || 0,
          maxMarks: Number(data.maxMarks) || fullMaxMarks,
          percentage: Number(data.percentage) || 0,
          letterGrade: String(data.letterGrade || 'A'),
          breakdown: Array.isArray(data.breakdown) ? data.breakdown : [],
          teacherFeedback: String(data.teacherFeedback || 'Well organized answers.'),
          gradedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        };

        setFullDraftResult(graded);
        onSaveFullKhata(graded);
        void soundEngine.playCompleteChord();
        setSaveToast(
          `Full Khata Graded: ${graded.studentName} · ${graded.scoredMarks}/${graded.maxMarks} (${graded.letterGrade}) saved to Result Sheet!`
        );
        window.setTimeout(() => setSaveToast(null), 4200);
      } catch {
        setFullError('Network error while grading full exam khata.');
      } finally {
        setFullLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateAnswerKey = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedFromString = parseAnswerStream(newKeyString, newKeyTotal);
    const finalAnswers: Record<number, McqOption> = {};
    for (let q = 1; q <= newKeyTotal; q++) {
      finalAnswers[q] = newKeyMap[q] || parsedFromString[q] || 'A';
    }
    const created: McqAnswerKey = {
      id: `key-${Date.now()}`,
      title: newKeyTitle.trim() || `${newKeySubject} (${newKeyTotal} MCQ)`,
      subject: newKeySubject,
      classLevel: newKeyClass,
      totalQuestions: newKeyTotal,
      negativeMark: newKeyNeg,
      passPercent: newKeyPass,
      answers: finalAnswers,
    };
    onAddAnswerKey(created);
    setSelectedKeyId(created.id);
    setStudentAnswers({});
    setCursorQ(1);
    setShowKeyCreator(false);
    setNewKeyTitle('');
    setNewKeyString('');
    setNewKeyMap({});
  };

  const filteredKhatas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return gradedKhatas.filter((k) => {
      if (analyticsKeyFilter !== 'ALL' && k.keyId !== analyticsKeyFilter) return false;
      if (q) {
        return (
          k.studentName.toLowerCase().includes(q) ||
          k.rollNumber.toLowerCase().includes(q) ||
          k.subject.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [gradedKhatas, analyticsKeyFilter, searchQuery]);

  const analyticsKpis = useMemo(() => {
    if (filteredKhatas.length === 0) {
      return { count: 0, avgPct: 0, passRate: 0, topPct: 0 };
    }
    const avgPct = Math.round(
      filteredKhatas.reduce((acc, k) => acc + k.percentage, 0) / filteredKhatas.length
    );
    const passCount = filteredKhatas.filter((k) => k.passed).length;
    const passRate = Math.round((passCount / filteredKhatas.length) * 100);
    const topPct = Math.max(...filteredKhatas.map((k) => k.percentage));
    return { count: filteredKhatas.length, avgPct, passRate, topPct };
  }, [filteredKhatas]);

  const questionMissStats = useMemo(() => {
    const counts: Record<number, number> = {};
    filteredKhatas.forEach((k) => {
      k.wrongQuestions.forEach((qn) => {
        counts[qn] = (counts[qn] || 0) + 1;
      });
    });
    const maxLen = activeKey?.totalQuestions || 20;
    return Array.from({ length: maxLen }, (_, idx) => {
      const qn = idx + 1;
      return { qn, misses: counts[qn] || 0 };
    });
  }, [filteredKhatas, activeKey]);

  const handleExportCsv = () => {
    const headers = [
      'Roll',
      'Student Name',
      'Exam Title',
      'Subject',
      'Total Questions',
      'Correct',
      'Wrong',
      'Skipped',
      'Penalty',
      'Final Score',
      'Percentage',
      'Result',
      'Wrong Questions',
      'Graded At',
    ];
    const rows = filteredKhatas.map((k) => [
      k.rollNumber,
      `"${k.studentName.replace(/"/g, '""')}"`,
      `"${k.examTitle.replace(/"/g, '""')}"`,
      `"${k.subject.replace(/"/g, '""')}"`,
      k.totalQuestions,
      k.correctCount,
      k.wrongCount,
      k.skippedCount,
      k.negativePenalty,
      k.finalScore,
      `${k.percentage}%`,
      k.passed ? 'PASS' : 'FAIL',
      `"${k.wrongQuestions.join(', ')}"`,
      k.gradedAt,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `openexam-marksheet-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportFullResultsCsv = () => {
    const headers = ['Roll', 'Student Name', 'Subject', 'MCQ', 'Written/Srijonshil', 'Scored', 'Max', 'Pct', 'Grade', 'Feedback', 'Date'];
    const rows = fullKhatas.map((k) => [
      k.rollNumber,
      `"${k.studentName.replace(/"/g, '""')}"`,
      `"${k.subject.replace(/"/g, '""')}"`,
      `"${k.mcqScoreText.replace(/"/g, '""')}"`,
      `"${k.creativeScoreText.replace(/"/g, '""')}"`,
      k.scoredMarks,
      k.maxMarks,
      `${k.percentage}%`,
      k.letterGrade,
      `"${k.teacherFeedback.replace(/"/g, '""')}"`,
      k.gradedAt,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `openexam-full-results-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGeneratePaper = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaperError(null);
    setPaperLoading(true);
    try {
      const resp = await fetch('/api/teacher/generate-paper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classLevel: paperClass,
          subject: paperSubject,
          topic: paperTopic,
          mcqCount: paperMcqCount,
          creativeCount: paperCreativeCount,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setPaperError(data?.error || 'Could not generate exam paper.');
        return;
      }
      setGeneratedPaper(data);
    } catch {
      setPaperError('Network error while generating exam paper.');
    } finally {
      setPaperLoading(false);
    }
  };

  const handleLoadPaperIntoGrader = () => {
    if (!generatedPaper || generatedPaper.mcqs.length === 0) return;
    const ansMap: Record<number, McqOption> = {};
    generatedPaper.mcqs.forEach((m, idx) => {
      const c = String(m.correctOption || 'A').trim().toUpperCase();
      ansMap[idx + 1] =
        c === 'A' || c === 'B' || c === 'C' || c === 'D' ? (c as McqOption) : 'A';
    });
    const newKey: McqAnswerKey = {
      id: `key-ai-${Date.now()}`,
      title: generatedPaper.title || `${paperSubject} AI Set`,
      subject: paperSubject,
      classLevel: paperClass,
      totalQuestions: generatedPaper.mcqs.length,
      negativeMark: 0,
      passPercent: 40,
      answers: ansMap,
    };
    onAddAnswerKey(newKey);
    setSelectedKeyId(newKey.id);
    setStudentAnswers({});
    setCursorQ(1);
    onNavigateTab('teacher-grader');
  };

  const handleCopyPaper = async () => {
    if (!generatedPaper) return;
    const lines: string[] = [generatedPaper.title, '', '--- MCQ SECTION ---'];
    generatedPaper.mcqs.forEach((m, i) => {
      lines.push(
        `${i + 1}. ${m.prompt}\n   A) ${m.optionA}  B) ${m.optionB}  C) ${m.optionC}  D) ${m.optionD}\n   [Key: ${m.correctOption}]`
      );
    });
    if (generatedPaper.creativeQuestions.length > 0) {
      lines.push('', '--- CREATIVE / সৃজনশীল SECTION ---');
      generatedPaper.creativeQuestions.forEach((cq, i) => {
        lines.push(
          `Stem ${i + 1}: ${cq.stem}\n  ক) ${cq.ka}\n  খ) ${cq.kha}\n  গ) ${cq.ga}\n  ঘ) ${cq.gha}\n  Rubric: ${cq.rubricHint}`
        );
      });
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedPaper(true);
      window.setTimeout(() => setCopiedPaper(false), 2200);
    } catch {
      // Clipboard fallback silently ignored
    }
  };

  const totalPendingScripts = pendingBatches.reduce((s, b) => s + Math.max(0, b.countLeft), 0);

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
      {/* Sector Top Sub-Nav Strip */}
      <ScrollReveal3D direction="down" distancePx={48}>
        <div className="oe-win-static p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <ScrollTextReveal
              as="p"
              text={t.teacherEyebrow}
              direction="left"
              staggerMs={24}
              className="text-[11px] font-display font-bold uppercase tracking-[0.2em] text-[var(--oe-cyan)]"
            />
            <ScrollTextReveal
              as="h1"
              text={
                activeTab === 'teacher-grader'
                  ? t.teacherTitleGrader
                  : activeTab === 'teacher-analytics'
                    ? t.teacherTitleMarksheet
                    : activeTab === 'teacher-papers'
                      ? t.teacherTitlePapers
                      : activeTab === 'teacher-suite'
                        ? t.teacherSuiteTitle
                        : t.teacherTitleSchool
              }
              direction="split"
              staggerMs={38}
              className="font-display font-extrabold text-2xl sm:text-3xl text-[var(--oe-ink)] tracking-tight"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'teacher-grader', label: t.navGrader, icon: Zap },
                { id: 'teacher-analytics', label: t.navMarksheet, icon: BarChart3 },
                { id: 'teacher-papers', label: t.navPapers, icon: FileText },
                {
                  id: 'teacher-school',
                  label: `${t.navSchool} (${totalPendingScripts})`,
                  icon: School,
                },
                { id: 'teacher-suite', label: t.navTeacherSuite, icon: Sparkles },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onNavigateTab(tab.id)}
                  className={`oe-nav-pill inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-display font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[var(--oe-cyan)] text-white border-transparent shadow-md'
                      : 'bg-[var(--oe-surface)] text-[var(--oe-ink)] border-[var(--oe-line)] hover:border-[var(--oe-cyan)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
            {onOpenClassroom && (
              <button
                type="button"
                onClick={onOpenClassroom}
                className="oe-nav-pill inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-display font-bold border border-[var(--oe-cyan)]/50 bg-[var(--oe-cyan)]/10 text-[var(--oe-cyan)] hover:bg-[var(--oe-cyan)] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Video className="w-3.5 h-3.5" />
                <span>Google Classroom</span>
              </button>
            )}
          </div>
        </div>
      </ScrollReveal3D>

      {/* ==================== TAB 1: KHATA GRADER (OMR + FULL WRITTEN PHOTO) ==================== */}
      {activeTab === 'teacher-grader' && (
        <div className="space-y-6">
          {/* Answer Key Setup (hidden when Full Written Khata mode is selected to stay focused) */}
          {graderMode !== 'full-khata' && (
            <ScrollReveal3D direction="left" delayMs={40} distancePx={68}>
              <div className="oe-win">
                <div className="oe-win-bar">
                  <span>01 · Answer Key Setup (সঠিক উত্তর সেট)</span>
                </div>
                <div className="p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--oe-muted)]">
                          Active Exam Answer Key
                        </span>
                        <select
                          value={activeKey?.id || ''}
                          onChange={(e) => {
                            setSelectedKeyId(e.target.value);
                            setStudentAnswers({});
                            setCursorQ(1);
                          }}
                          className="mt-1 oe-input w-full px-3.5 py-2 text-sm"
                        >
                          {answerKeys.map((k) => (
                            <option key={k.id} value={k.id}>
                              {k.title} ({k.totalQuestions} Q · -{k.negativeMark})
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="flex items-end gap-2">
                        <button
                          type="button"
                          onClick={() => setUseBanglaOptions((v) => !v)}
                          className="oe-btn-ink px-3.5 py-2 text-xs cursor-pointer"
                        >
                          Labels: {useBanglaOptions ? 'ক · খ · গ · ঘ' : 'A · B · C · D'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowKeyCreator((v) => !v)}
                          className="oe-btn-coral px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{showKeyCreator ? 'Close Key Form' : 'New Answer Key'}</span>
                        </button>
                      </div>
                    </div>

                    {activeKey && (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-3 py-1 rounded-full bg-[#38BDF8]/15 border border-[#38BDF8]/40 text-[var(--oe-cyan)] font-semibold tabular-nums">
                          {activeKey.totalQuestions} MCQs
                        </span>
                        <span className="px-3 py-1 rounded-full bg-[#A855F7]/15 border border-[#C084FC]/40 text-[var(--oe-violet)] font-semibold tabular-nums">
                          Neg: -{activeKey.negativeMark}
                        </span>
                        <span className="px-3 py-1 rounded-full bg-[#FB7185]/15 border border-[#FB7185]/40 text-[var(--oe-coral)] font-semibold tabular-nums">
                          Pass: {activeKey.passPercent}%
                        </span>
                      </div>
                    )}
                  </div>

                  {showKeyCreator && (
                    <form
                      onSubmit={handleCreateAnswerKey}
                      className="mt-4 oe-subcard p-4 sm:p-5 space-y-4"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <label className="block">
                          <span className="text-[var(--oe-muted)] font-semibold">Exam Title</span>
                          <input
                            type="text"
                            value={newKeyTitle}
                            onChange={(e) => setNewKeyTitle(e.target.value)}
                            placeholder="e.g. SSC Chemistry Ch. 5 Quiz"
                            className="mt-1 oe-input w-full px-3 py-2"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[var(--oe-muted)] font-semibold">Subject</span>
                          <input
                            type="text"
                            value={newKeySubject}
                            onChange={(e) => setNewKeySubject(e.target.value)}
                            className="mt-1 oe-input w-full px-3 py-2"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[var(--oe-muted)] font-semibold">Class</span>
                          <input
                            type="text"
                            value={newKeyClass}
                            onChange={(e) => setNewKeyClass(e.target.value)}
                            className="mt-1 oe-input w-full px-3 py-2"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-3 gap-3 text-xs">
                        <label className="block">
                          <span className="text-[var(--oe-muted)] font-semibold">Total MCQs</span>
                          <input
                            type="number"
                            min={5}
                            max={50}
                            value={newKeyTotal}
                            onChange={(e) =>
                              setNewKeyTotal(Math.max(5, Math.min(50, Number(e.target.value) || 20)))
                            }
                            className="mt-1 oe-input w-full px-3 py-2 tabular-nums"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[var(--oe-muted)] font-semibold">Negative Mark</span>
                          <select
                            value={newKeyNeg}
                            onChange={(e) => setNewKeyNeg(Number(e.target.value))}
                            className="mt-1 oe-input w-full px-3 py-2"
                          >
                            <option value={0}>0 (No Penalty)</option>
                            <option value={0.25}>-0.25 per wrong</option>
                            <option value={0.5}>-0.50 per wrong</option>
                          </select>
                        </label>
                        <label className="block">
                          <span className="text-[var(--oe-muted)] font-semibold">Pass %</span>
                          <input
                            type="number"
                            min={20}
                            max={90}
                            value={newKeyPass}
                            onChange={(e) =>
                              setNewKeyPass(Math.max(20, Math.min(90, Number(e.target.value) || 40)))
                            }
                            className="mt-1 oe-input w-full px-3 py-2 tabular-nums"
                          />
                        </label>
                      </div>

                      <label className="block text-xs">
                        <span className="text-[var(--oe-muted)] font-semibold">
                          Quick Paste Answer Key (Accepts A B C D or ক খ গ ঘ)
                        </span>
                        <input
                          type="text"
                          value={newKeyString}
                          onChange={(e) => {
                            setNewKeyString(e.target.value);
                            const parsed = parseAnswerStream(e.target.value, newKeyTotal);
                            const cleanMap: Record<number, McqOption> = {};
                            Object.entries(parsed).forEach(([k, v]) => {
                              if (v) cleanMap[Number(k)] = v;
                            });
                            setNewKeyMap(cleanMap);
                          }}
                          placeholder="Example: ABCD ABCD ক খ গ ঘ ..."
                          className="mt-1 oe-input w-full px-3 py-2 font-mono"
                        />
                      </label>

                      <div>
                        <p className="text-[11px] font-semibold text-[var(--oe-muted)] mb-2">
                          Or tap each question to set correct key (defaults to A if untouched):
                        </p>
                        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                          {Array.from({ length: newKeyTotal }, (_, i) => i + 1).map((qn) => {
                            const current = newKeyMap[qn] || 'A';
                            const nextOpt =
                              OPTION_KEYS[(OPTION_KEYS.indexOf(current) + 1) % 4];
                            return (
                              <button
                                key={qn}
                                type="button"
                                onClick={() =>
                                  setNewKeyMap((prev) => ({ ...prev, [qn]: nextOpt }))
                                }
                                className="oe-btn-ink px-2 py-1.5 text-xs font-mono cursor-pointer tabular-nums"
                              >
                                {qn}:{shortLabelFor(current)}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <button type="submit" className="oe-btn-sun px-5 py-2.5 text-xs cursor-pointer">
                        Save & Activate Answer Key
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </ScrollReveal3D>
          )}

          {/* Main Student Khata Grader Card */}
          <ScrollReveal3D direction="right" delayMs={80} distancePx={68}>
            <div className="oe-win">
              <div className="oe-win-bar deep flex-wrap justify-between gap-2">
                <span>02 · Student Khata Grader (MCQ + Written Photo Evaluator)</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'burst', label: 'Burst Tap / Keys', icon: Keyboard },
                      { id: 'paste', label: 'Paste String', icon: ClipboardCopy },
                      { id: 'photo', label: 'OMR Photo Scan', icon: Camera },
                      { id: 'full-khata', label: 'Full Written + MCQ Photo', icon: FileCheck2 },
                    ] as const
                  ).map((m) => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setGraderMode(m.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          graderMode === m.id
                            ? 'bg-[var(--oe-cyan)] text-white shadow-sm'
                            : 'bg-[var(--oe-surface)] text-[var(--oe-ink)] border border-[var(--oe-line)]'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-5 sm:p-7 space-y-6">
                {/* Student Identity Row */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <label className="sm:col-span-5 block text-xs">
                    <span className="font-semibold text-[var(--oe-muted)]">
                      Student Name (শিক্ষার্থীর নাম)
                    </span>
                    <input
                      type="text"
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      placeholder="Optional — auto-fills from photo/roll"
                      className="mt-1 oe-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </label>
                  <label className="sm:col-span-3 block text-xs">
                    <span className="font-semibold text-[var(--oe-muted)]">
                      Roll Number (রোল নং)
                    </span>
                    <input
                      type="text"
                      value={rollNumber}
                      onChange={(e) => setRollNumber(e.target.value)}
                      className="mt-1 oe-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
                    />
                  </label>
                  <div className="sm:col-span-4 flex flex-wrap gap-2">
                    {graderMode !== 'full-khata' && (
                      <button
                        type="button"
                        onClick={() => setShowKeyHint((v) => !v)}
                        className="oe-btn-ink px-3.5 py-2.5 text-xs cursor-pointer"
                      >
                        {showKeyHint ? 'Key Hint: ON' : 'Key Hint: OFF'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setStudentAnswers({});
                        setBatchPasteText('');
                        setScanPreviewUrl(null);
                        setFullPreviewUrl(null);
                        setFullDraftResult(null);
                        setCursorQ(1);
                      }}
                      className="oe-btn-ink inline-flex items-center gap-1 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Clear</span>
                    </button>
                  </div>
                </div>

                {/* MODE 1: BURST TAP / KEYBOARD */}
                {graderMode === 'burst' && activeKey && (
                  <div className="space-y-5">
                    <div className="oe-subcard p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-[var(--oe-cyan)]/35">
                      <div>
                        <p className="text-xs font-display uppercase tracking-[0.18em] text-[var(--oe-cyan)]">
                          Active Question Cursor
                        </p>
                        <div className="mt-1 flex items-baseline gap-3">
                          <span className="font-display font-extrabold text-3xl sm:text-4xl text-[var(--oe-ink)] tabular-nums">
                            Q{cursorQ}{' '}
                            <span className="text-lg font-semibold text-[var(--oe-muted)]">
                              / {activeKey.totalQuestions}
                            </span>
                          </span>
                          {showKeyHint && (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#A855F7]/15 border border-[#C084FC]/45 text-[var(--oe-violet)]">
                              Correct Key: {shortLabelFor(activeKey.answers[cursorQ])}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-[var(--oe-muted)]">
                          Keyboard: press <kbd className="px-1.5 py-0.5 rounded oe-subcard font-mono">1–4</kbd> or{' '}
                          <kbd className="px-1.5 py-0.5 rounded oe-subcard font-mono">A–D</kbd> to score & auto-advance,{' '}
                          <kbd className="px-1.5 py-0.5 rounded oe-subcard font-mono">Space</kbd> to skip,{' '}
                          <kbd className="px-1.5 py-0.5 rounded oe-subcard font-mono">Enter</kbd> to save script.
                        </p>
                      </div>

                      <div className="grid grid-cols-5 gap-2 sm:gap-2.5">
                        {OPTION_KEYS.map((opt, idx) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => handleAssignOption(opt)}
                            className="oe-btn-ink px-3 sm:px-5 py-3.5 hover:bg-[var(--oe-cyan)] hover:text-white font-display font-extrabold text-base sm:text-lg transition-all cursor-pointer"
                          >
                            <div>{shortLabelFor(opt)}</div>
                            <div className="text-[10px] opacity-70 font-mono">{idx + 1}</div>
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => handleAssignOption(null)}
                          className="oe-btn-ink px-2.5 sm:px-4 py-3.5 hover:bg-rose-500/20 font-display font-bold text-xs transition-all cursor-pointer"
                        >
                          <div>Skip</div>
                          <div className="text-[10px] opacity-70 font-mono">0</div>
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs text-[var(--oe-muted)] mb-2">
                        <span>Click any question box below to jump or fix an answer</span>
                        <span className="tabular-nums">
                          {liveScore.answered}/{activeKey.totalQuestions} filled
                        </span>
                      </div>
                      <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
                        {Array.from({ length: activeKey.totalQuestions }, (_, i) => i + 1).map(
                          (qn) => {
                            const ans = studentAnswers[qn];
                            const keyOpt = activeKey.answers[qn];
                            const isCursor = cursorQ === qn;
                            const isRight = ans && ans === keyOpt;
                            const isWrong = ans && ans !== keyOpt;

                            return (
                              <button
                                key={qn}
                                type="button"
                                onClick={() => setCursorQ(qn)}
                                className={`p-2 rounded-xl border text-center transition-all cursor-pointer tabular-nums ${
                                  isCursor
                                    ? 'ring-2 ring-[var(--oe-cyan)] border-[var(--oe-cyan)] bg-[#A855F7]/20 text-[var(--oe-ink)]'
                                    : isRight
                                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-700 dark:text-emerald-200'
                                      : isWrong
                                        ? 'bg-rose-500/20 border-rose-500/50 text-rose-700 dark:text-rose-200'
                                        : 'border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-muted)] hover:border-[var(--oe-cyan)]'
                                }`}
                              >
                                <div className="text-[10px] opacity-75">#{qn}</div>
                                <div className="font-display font-extrabold text-sm">
                                  {ans ? shortLabelFor(ans) : '—'}
                                </div>
                              </button>
                            );
                          }
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* MODE 2: BATCH STRING PASTE */}
                {graderMode === 'paste' && activeKey && (
                  <div className="space-y-3">
                    <label className="block text-xs">
                      <span className="font-semibold text-[var(--oe-muted)]">
                        Paste or type fast stream ({activeKey.totalQuestions} answers — accepts A/B/C/D, 1/2/3/4, or ক/খ/গ/ঘ, plus 0/- for skip)
                      </span>
                      <textarea
                        rows={3}
                        value={batchPasteText}
                        onChange={(e) => handleBatchTextChange(e.target.value)}
                        placeholder="Example: A B C D A B C D ... or ক খ গ ঘ ক খ ..."
                        className="mt-1.5 oe-input w-full px-4 py-3 font-mono text-sm"
                      />
                    </label>
                    <p className="text-xs text-[var(--oe-cyan)] font-medium">
                      Instant parse: {liveScore.answered} answers mapped, {liveScore.correct} correct, {liveScore.wrong} wrong.
                    </p>
                  </div>
                )}

                {/* MODE 3: AI OMR / KHATA PHOTO SCANNER */}
                {graderMode === 'photo' && activeKey && (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-dashed border-[var(--oe-cyan)]/55 bg-[var(--oe-cyan)]/5 p-6 text-center space-y-3">
                      <Upload className="w-8 h-8 text-[var(--oe-cyan)] mx-auto" />
                      <div className="space-y-1">
                        <p className="font-display font-bold text-base text-[var(--oe-ink)]">
                          Upload Student OMR Sheet or Handwritten MCQ Khata Photo
                        </p>
                        <p className="text-xs text-[var(--oe-muted)]">
                          AI automatically reads student name, roll number, and A/B/C/D or ক/খ/গ/ঘ marked answers.
                        </p>
                      </div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handlePhotoUpload(file);
                        }}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={scanLoading}
                        onClick={() => fileInputRef.current?.click()}
                        className="oe-btn-sun px-5 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer"
                      >
                        {scanLoading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Scanning MCQ Khata...</span>
                          </>
                        ) : (
                          <>
                            <Camera className="w-4 h-4" />
                            <span>Choose Khata Photo</span>
                          </>
                        )}
                      </button>

                      {scanPreviewUrl && (
                        <img
                          src={scanPreviewUrl}
                          alt="Uploaded student khata"
                          className="mx-auto mt-3 max-h-48 rounded-xl border border-[var(--oe-line)] object-contain"
                        />
                      )}

                      {scanError && (
                        <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-300 bg-rose-500/15 px-3 py-1.5 rounded-lg border border-rose-500/40">
                          <AlertCircle className="w-4 h-4" />
                          <span>{scanError}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* MODE 4: 1-CLICK FULL WRITTEN + MCQ KHATA PHOTO EVALUATOR */}
                {graderMode === 'full-khata' && (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <label className="block">
                        <span className="font-semibold text-[var(--oe-muted)]">
                          Exam Subject
                        </span>
                        <input
                          type="text"
                          value={fullSubject}
                          onChange={(e) => setFullSubject(e.target.value)}
                          className="mt-1 oe-input w-full px-3.5 py-2.5 text-sm"
                        />
                      </label>
                      <label className="block">
                        <span className="font-semibold text-[var(--oe-muted)]">
                          Full Marks of Script
                        </span>
                        <input
                          type="number"
                          min={10}
                          max={100}
                          value={fullMaxMarks}
                          onChange={(e) => setFullMaxMarks(Number(e.target.value) || 50)}
                          className="mt-1 oe-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
                        />
                      </label>
                    </div>

                    <div className="rounded-2xl border border-dashed border-[var(--oe-violet)]/55 bg-[var(--oe-violet)]/5 p-6 text-center space-y-3">
                      <FileCheck2 className="w-9 h-9 text-[var(--oe-violet)] mx-auto" />
                      <div className="space-y-1">
                        <p className="font-display font-bold text-base text-[var(--oe-ink)]">
                          1-Click Full Exam Khata Evaluation (MCQ + সৃজনশীল Written + Result Sheet)
                        </p>
                        <p className="text-xs text-[var(--oe-muted)] max-w-xl mx-auto">
                          Upload a photo of a completed exam paper. Gemini grades MCQ and written ক/খ/গ/ঘ parts, computes total marks and letter grade, and logs the student straight onto the Class Result Sheet.
                        </p>
                      </div>
                      <input
                        ref={fullFileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleFullKhataPhoto(f);
                        }}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={fullLoading}
                        onClick={() => fullFileInputRef.current?.click()}
                        className="oe-btn-coral px-6 py-3 text-xs inline-flex items-center gap-2 cursor-pointer"
                      >
                        {fullLoading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>AI Grading Written + MCQ Script...</span>
                          </>
                        ) : (
                          <>
                            <Camera className="w-4 h-4" />
                            <span>Upload Full Exam Khata Photo</span>
                          </>
                        )}
                      </button>

                      {fullPreviewUrl && (
                        <img
                          src={fullPreviewUrl}
                          alt="Uploaded written khata"
                          className="mx-auto mt-3 max-h-48 rounded-xl border border-[var(--oe-line)] object-contain"
                        />
                      )}
                      {fullError && (
                        <p className="text-xs text-rose-600 dark:text-rose-300 font-medium">
                          {fullError}
                        </p>
                      )}
                    </div>

                    {fullDraftResult && (
                      <div className="oe-subcard p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--oe-line)] pb-3">
                          <div>
                            <p className="text-[11px] font-mono text-[var(--oe-cyan)] uppercase">
                              Roll {fullDraftResult.rollNumber} · {fullDraftResult.subject}
                            </p>
                            <h3 className="font-display font-extrabold text-xl text-[var(--oe-ink)]">
                              {fullDraftResult.studentName}
                            </h3>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="text-right">
                              <p className="font-display font-extrabold text-2xl tabular-nums text-[var(--oe-cyan)]">
                                {fullDraftResult.scoredMarks}/{fullDraftResult.maxMarks}
                              </p>
                              <p className="text-[11px] text-[var(--oe-muted)]">
                                MCQ: {fullDraftResult.mcqScoreText} · Written: {fullDraftResult.creativeScoreText}
                              </p>
                            </div>
                            <span className="px-4 py-2 rounded-2xl bg-[var(--oe-violet)] text-white font-display font-extrabold text-lg">
                              {fullDraftResult.letterGrade}
                            </span>
                          </div>
                        </div>

                        {fullDraftResult.breakdown.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                            {fullDraftResult.breakdown.map((b, i) => (
                              <div key={i} className="p-3 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-surface)]">
                                <div className="flex items-center justify-between font-bold text-[var(--oe-ink)]">
                                  <span>{b.questionLabel}</span>
                                  <span className="font-mono text-[var(--oe-cyan)] tabular-nums">
                                    {b.awarded}/{b.outOf}
                                  </span>
                                </div>
                                <p className="text-[var(--oe-muted)] mt-1">{b.remark}</p>
                              </div>
                            ))}
                          </div>
                        )}

                        <p className="text-xs text-[var(--oe-ink)] bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3">
                          <strong>Examiner Feedback:</strong> {fullDraftResult.teacherFeedback}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Live Score Footer Bar (for MCQ modes) */}
                {graderMode !== 'full-khata' && activeKey && (
                  <div className="oe-subcard p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-[var(--oe-cyan)]/35">
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 text-center flex-1">
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-300 font-bold">Correct</p>
                        <p className="font-display font-extrabold text-xl text-[var(--oe-ink)] tabular-nums">
                          {liveScore.correct}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-rose-600 dark:text-rose-300 font-bold">Wrong</p>
                        <p className="font-display font-extrabold text-xl text-[var(--oe-ink)] tabular-nums">
                          {liveScore.wrong}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-[var(--oe-cyan)] font-bold">Skipped</p>
                        <p className="font-display font-extrabold text-xl text-[var(--oe-ink)] tabular-nums">
                          {liveScore.skipped}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-amber-600 dark:text-amber-300 font-bold">Penalty</p>
                        <p className="font-display font-extrabold text-xl text-[var(--oe-ink)] tabular-nums">
                          -{liveScore.penalty}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-[var(--oe-cyan)] font-bold">Final Mark</p>
                        <p className="font-display font-extrabold text-xl text-[var(--oe-cyan)] tabular-nums">
                          {liveScore.finalScore}/{activeKey.totalQuestions}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-[var(--oe-violet)] font-bold">Status</p>
                        <span
                          className={`inline-block mt-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold tabular-nums ${
                            liveScore.passed
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 border border-emerald-500/40'
                              : 'bg-rose-500/20 text-rose-700 dark:text-rose-200 border border-rose-500/40'
                          }`}
                        >
                          {liveScore.pct}% · {liveScore.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleSaveCurrentKhata}
                      className="oe-btn-sun px-6 py-3.5 text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Save Khata & Next Roll</span>
                    </button>
                  </div>
                )}

                {saveToast && (
                  <div className="p-3 rounded-xl border border-emerald-500/45 bg-emerald-500/15 text-emerald-700 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{saveToast}</span>
                  </div>
                )}
              </div>
            </div>
          </ScrollReveal3D>

          {/* Recent Graded Khatas Mini-Feed */}
          <ScrollReveal3D direction="up" delayMs={120} distancePx={64}>
            <div className="oe-win-static p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
                  Recently Graded Khatas ({gradedKhatas.length + fullKhatas.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('teacher-analytics')}
                  className="text-xs font-display font-bold text-[var(--oe-cyan)] hover:underline cursor-pointer"
                >
                  Open Full Marksheet & Result Cards →
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {gradedKhatas.slice(0, 4).map((k) => (
                  <div key={k.id} className="oe-subcard p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-[var(--oe-cyan)]">
                        Roll {k.rollNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          k.passed
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-200'
                            : 'bg-rose-500/20 text-rose-700 dark:text-rose-200'
                        }`}
                      >
                        {k.percentage}%
                      </span>
                    </div>
                    <p className="font-display font-bold text-sm text-[var(--oe-ink)] truncate">
                      {k.studentName}
                    </p>
                    <p className="text-[11px] text-[var(--oe-muted)] tabular-nums">
                      Score: {k.finalScore}/{k.totalQuestions} · Wrong: {k.wrongCount}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </ScrollReveal3D>
        </div>
      )}

      {/* ==================== TAB 2: CLASS MARKSHEET & RESULT CARDS ==================== */}
      {activeTab === 'teacher-analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Khatas Graded', val: analyticsKpis.count + fullKhatas.length, color: 'text-[var(--oe-cyan)]' },
              { label: 'MCQ Class Average', val: `${analyticsKpis.avgPct}%`, color: 'text-[var(--oe-violet)]' },
              { label: 'Pass Rate', val: `${analyticsKpis.passRate}%`, color: 'text-emerald-600 dark:text-emerald-300' },
              { label: 'Top Score', val: `${analyticsKpis.topPct}%`, color: 'text-[var(--oe-coral)]' },
            ].map((stat, idx) => (
              <ScrollReveal3D
                key={stat.label}
                direction={(['left', 'down', 'up', 'right'] as const)[idx % 4]}
                delayMs={idx * 45}
                distancePx={60}
              >
                <div className="h-full oe-win p-5">
                  <p className="text-[11px] font-display uppercase tracking-wider text-[var(--oe-muted)]">
                    {stat.label}
                  </p>
                  <p className={`mt-1 font-display font-extrabold text-3xl tabular-nums ${stat.color}`}>
                    {stat.val}
                  </p>
                </div>
              </ScrollReveal3D>
            ))}
          </div>

          {/* Full Written + MCQ Evaluated Result Sheet */}
          <ScrollReveal3D direction="right" delayMs={40} distancePx={68}>
            <div className="oe-win-static p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
                    Full Exam Result Sheet (MCQ + সৃজনশীল Written Khatas · {fullKhatas.length})
                  </h2>
                  <p className="text-xs text-[var(--oe-muted)]">
                    Scripts evaluated from full paper photos with letter grades and itemized feedback.
                  </p>
                </div>
                {fullKhatas.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportFullResultsCsv}
                    className="oe-btn-ink px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Full Result CSV</span>
                  </button>
                )}
              </div>

              {fullKhatas.length === 0 ? (
                <p className="text-xs text-[var(--oe-muted)] oe-subcard p-4">
                  No full written scripts graded yet. Open <strong>Khata Grader → Full Written + MCQ Photo</strong> to grade a script photo in 1 click.
                </p>
              ) : (
                <div className="overflow-x-auto -mx-2 px-2 sm:mx-0 sm:px-0">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--oe-line)] text-[var(--oe-muted)] uppercase tracking-wider">
                        <th className="py-2 pr-3">Roll</th>
                        <th className="py-2 pr-3">Student</th>
                        <th className="py-2 pr-3">Subject</th>
                        <th className="py-2 pr-3">MCQ / Written</th>
                        <th className="py-2 pr-3">Total Mark</th>
                        <th className="py-2 pr-3">Grade</th>
                        <th className="py-2 pr-3">Feedback</th>
                        <th className="py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--oe-line)]">
                      {fullKhatas.map((fk) => (
                        <tr key={fk.id} className="text-[var(--oe-ink)]">
                          <td className="py-2.5 pr-3 font-mono font-bold text-[var(--oe-cyan)] tabular-nums">
                            {fk.rollNumber}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold">{fk.studentName}</td>
                          <td className="py-2.5 pr-3 text-[var(--oe-muted)]">{fk.subject}</td>
                          <td className="py-2.5 pr-3 text-[var(--oe-muted)]">
                            {fk.mcqScoreText} · {fk.creativeScoreText}
                          </td>
                          <td className="py-2.5 pr-3 font-display font-bold tabular-nums">
                            {fk.scoredMarks}/{fk.maxMarks} ({fk.percentage}%)
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className="px-2.5 py-0.5 rounded-full bg-[var(--oe-violet)]/20 text-[var(--oe-violet)] font-bold">
                              {fk.letterGrade}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-[var(--oe-muted)] max-w-xs truncate">
                            {fk.teacherFeedback}
                          </td>
                          <td className="py-2.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                setReportCard({
                                  studentName: fk.studentName,
                                  rollNumber: fk.rollNumber,
                                  subject: fk.subject,
                                  examTitle: `${fk.subject} Full Written & MCQ Exam`,
                                  scoreText: `${fk.scoredMarks} / ${fk.maxMarks}`,
                                  percentage: fk.percentage,
                                  letterGrade: fk.letterGrade,
                                  passed: fk.percentage >= 40,
                                  breakdown: `${fk.mcqScoreText} · ${fk.creativeScoreText}`,
                                  feedback: fk.teacherFeedback,
                                  gradedAt: fk.gradedAt,
                                })
                              }
                              className="oe-btn-ink inline-flex items-center gap-1 px-2.5 py-1 text-[11px] mr-1.5 cursor-pointer"
                            >
                              <Printer className="w-3 h-3 text-[var(--oe-cyan)]" />
                              <span>{t.teacherPrintCardBtn}</span>
                            </button>
                            <button
                              type="button"
                              aria-label="Delete full khata record"
                              onClick={() => onDeleteFullKhata(fk.id)}
                              className="p-1.5 text-[var(--oe-muted)] hover:text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </ScrollReveal3D>

          {/* Question Miss Heatmap */}
          <ScrollReveal3D direction="left" delayMs={60} distancePx={68}>
            <div className="oe-win p-5 sm:p-6 space-y-3">
              <div>
                <h2 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
                  Hardest Questions Heatmap (কোন প্রশ্নে বেশি ভুল হয়েছে)
                </h2>
                <p className="text-xs text-[var(--oe-muted)]">
                  Highlights which MCQ question numbers students missed most so Sir can review them in class.
                </p>
              </div>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 pt-2">
                {questionMissStats.map((item) => {
                  const high = item.misses >= 2;
                  const med = item.misses === 1;
                  return (
                    <div
                      key={item.qn}
                      className={`p-2.5 rounded-xl border text-center tabular-nums ${
                        high
                          ? 'bg-rose-500/20 border-rose-500/50 text-rose-700 dark:text-rose-200'
                          : med
                            ? 'bg-amber-500/20 border-amber-500/50 text-amber-700 dark:text-amber-200'
                            : 'border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-muted)]'
                      }`}
                    >
                      <div className="text-[10px] opacity-80">Q{item.qn}</div>
                      <div className="font-display font-extrabold text-sm">
                        {item.misses} err
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </ScrollReveal3D>

          {/* Filter + CSV Export + MCQ Table */}
          <ScrollReveal3D direction="up" delayMs={100} distancePx={64}>
            <div className="oe-win-static p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <select
                    value={analyticsKeyFilter}
                    onChange={(e) => setAnalyticsKeyFilter(e.target.value)}
                    className="oe-input px-3.5 py-2 text-xs"
                  >
                    <option value="ALL">All MCQ Exams ({gradedKhatas.length})</option>
                    {answerKeys.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.title}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search student or roll..."
                    className="oe-input px-3.5 py-2 text-xs"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="oe-btn-sun px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download MCQ Marksheet CSV</span>
                </button>
              </div>

              <div className="overflow-x-auto -mx-2 px-2 sm:mx-0 sm:px-0">
                <table className="w-full min-w-[660px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--oe-line)] text-[var(--oe-muted)] uppercase tracking-wider">
                      <th className="py-2.5 pr-3">Roll</th>
                      <th className="py-2.5 pr-3">Student</th>
                      <th className="py-2.5 pr-3">Exam</th>
                      <th className="py-2.5 pr-3">Right / Wrong</th>
                      <th className="py-2.5 pr-3">Final Mark</th>
                      <th className="py-2.5 pr-3">Missed Q#</th>
                      <th className="py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--oe-line)]">
                    {filteredKhatas.map((k) => (
                      <tr key={k.id} className="text-[var(--oe-ink)]">
                        <td className="py-3 pr-3 font-mono font-bold text-[var(--oe-cyan)] tabular-nums">
                          {k.rollNumber}
                        </td>
                        <td className="py-3 pr-3 font-semibold">{k.studentName}</td>
                        <td className="py-3 pr-3 text-[var(--oe-muted)]">{k.examTitle}</td>
                        <td className="py-3 pr-3 tabular-nums">
                          <span className="text-emerald-600 dark:text-emerald-300 font-semibold">
                            {k.correctCount}✓
                          </span>{' '}
                          <span className="text-rose-600 dark:text-rose-300 ml-1 font-semibold">
                            {k.wrongCount}✕
                          </span>
                        </td>
                        <td className="py-3 pr-3 font-display font-bold tabular-nums">
                          {k.finalScore}/{k.totalQuestions} ({k.percentage}%)
                        </td>
                        <td className="py-3 pr-3 font-mono text-[11px] text-rose-600 dark:text-rose-300">
                          {k.wrongQuestions.length > 0 ? k.wrongQuestions.join(', ') : 'None'}
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setReportCard({
                                studentName: k.studentName,
                                rollNumber: k.rollNumber,
                                subject: k.subject,
                                examTitle: k.examTitle,
                                scoreText: `${k.finalScore} / ${k.totalQuestions}`,
                                percentage: k.percentage,
                                letterGrade:
                                  k.percentage >= 80
                                    ? 'A+'
                                    : k.percentage >= 70
                                      ? 'A'
                                      : k.percentage >= 60
                                        ? 'A-'
                                        : k.percentage >= 50
                                          ? 'B'
                                          : k.percentage >= 40
                                            ? 'C'
                                            : 'F',
                                passed: k.passed,
                                breakdown: `Correct: ${k.correctCount} · Wrong: ${k.wrongCount} · Skipped: ${k.skippedCount} · Penalty: -${k.negativePenalty}`,
                                feedback:
                                  k.wrongQuestions.length > 0
                                    ? `Review missed questions: #${k.wrongQuestions.join(', #')}.`
                                    : 'Excellent accuracy across every question!',
                                gradedAt: k.gradedAt,
                              })
                            }
                            className="oe-btn-ink inline-flex items-center gap-1 px-2.5 py-1 text-[11px] mr-1.5 cursor-pointer"
                          >
                            <Printer className="w-3 h-3 text-[var(--oe-cyan)]" />
                            <span>{t.teacherPrintCardBtn}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteGradedKhata(k.id)}
                            aria-label="Delete graded script"
                            className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </ScrollReveal3D>
        </div>
      )}

      {/* ==================== TAB 3: AI PAPER & RUBRIC BUILDER ==================== */}
      {activeTab === 'teacher-papers' && (
        <div className="space-y-6">
          <ScrollReveal3D direction="left" distancePx={68}>
            <form onSubmit={handleGeneratePaper} className="oe-win p-5 sm:p-7 space-y-4">
              <div className="flex items-center gap-2 font-display font-extrabold text-lg text-[var(--oe-ink)]">
                <Sparkles className="w-5 h-5 text-[var(--oe-violet)]" />
                <span>Generate Exam Paper + Auto Answer Key (MCQ + সৃজনশীল ক খ গ ঘ)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                <label className="block">
                  <span className="font-semibold text-[var(--oe-muted)]">Class Level</span>
                  <select
                    value={paperClass}
                    onChange={(e) => setPaperClass(e.target.value)}
                    className="mt-1 oe-input w-full px-3 py-2.5"
                  >
                    <option value="Class 6 (NCTB)">Class 6 (NCTB)</option>
                    <option value="Class 8 (JSC)">Class 8 (JSC)</option>
                    <option value="Class 9–10 (SSC)">Class 9–10 (SSC)</option>
                    <option value="HSC / A-Level">HSC / A-Level</option>
                  </select>
                </label>

                <label className="block">
                  <span className="font-semibold text-[var(--oe-muted)]">Subject</span>
                  <input
                    type="text"
                    value={paperSubject}
                    onChange={(e) => setPaperSubject(e.target.value)}
                    className="mt-1 oe-input w-full px-3 py-2.5"
                  />
                </label>

                <label className="block lg:col-span-2">
                  <span className="font-semibold text-[var(--oe-muted)]">Chapter / Topic</span>
                  <input
                    type="text"
                    value={paperTopic}
                    onChange={(e) => setPaperTopic(e.target.value)}
                    className="mt-1 oe-input w-full px-3 py-2.5"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="font-semibold text-[var(--oe-muted)]">MCQs</span>
                    <input
                      type="number"
                      min={3}
                      max={25}
                      value={paperMcqCount}
                      onChange={(e) => setPaperMcqCount(Number(e.target.value) || 10)}
                      className="mt-1 oe-input w-full px-3 py-2.5 tabular-nums"
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold text-[var(--oe-muted)]">Creative</span>
                    <input
                      type="number"
                      min={1}
                      max={4}
                      value={paperCreativeCount}
                      onChange={(e) => setPaperCreativeCount(Number(e.target.value) || 2)}
                      className="mt-1 oe-input w-full px-3 py-2.5 tabular-nums"
                    />
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={paperLoading}
                  className="oe-btn-sun px-6 py-3 text-xs inline-flex items-center gap-2 cursor-pointer"
                >
                  {paperLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Building Exam Set...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Generate Exam Paper + Answer Key</span>
                    </>
                  )}
                </button>
                {paperError && (
                  <span className="text-xs text-rose-600 dark:text-rose-300">{paperError}</span>
                )}
              </div>
            </form>
          </ScrollReveal3D>

          {generatedPaper && (
            <ScrollReveal3D direction="right" delayMs={60} distancePx={68}>
              <div className="oe-win-static p-5 sm:p-7 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--oe-line)] pb-4">
                  <div>
                    <h2 className="font-display font-extrabold text-xl text-[var(--oe-ink)]">
                      {generatedPaper.title}
                    </h2>
                    <p className="text-xs text-[var(--oe-muted)]">
                      {generatedPaper.mcqs.length} MCQs · {generatedPaper.creativeQuestions.length} Creative Questions
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleLoadPaperIntoGrader}
                      className="oe-btn-coral px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>Load Key into Fast Grader</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyPaper}
                      className="oe-btn-ink px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ClipboardCopy className="w-3.5 h-3.5" />
                      <span>{copiedPaper ? 'Copied!' : 'Copy Paper'}</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  {generatedPaper.mcqs.map((m, idx) => (
                    <div key={idx} className="oe-subcard p-4 space-y-2 text-sm">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-[var(--oe-ink)]">
                          {idx + 1}. {m.prompt}
                        </p>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 shrink-0">
                          Key: {m.correctOption}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-[var(--oe-muted)]">
                        <div>A) {m.optionA}</div>
                        <div>B) {m.optionB}</div>
                        <div>C) {m.optionC}</div>
                        <div>D) {m.optionD}</div>
                      </div>
                      {m.explanation && (
                        <p className="text-xs text-[var(--oe-cyan)]">Note: {m.explanation}</p>
                      )}
                    </div>
                  ))}

                  {generatedPaper.creativeQuestions.map((cq, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-[var(--oe-violet)]/35 bg-[var(--oe-violet)]/10 p-4 space-y-2 text-sm"
                    >
                      <p className="font-display font-bold text-[var(--oe-violet)] text-xs uppercase tracking-wider">
                        Creative Question {idx + 1} (সৃজনশীল)
                      </p>
                      <p className="text-[var(--oe-ink)] font-medium">{cq.stem}</p>
                      <div className="space-y-1 text-xs text-[var(--oe-muted)] pt-1">
                        <p><strong>ক (1):</strong> {cq.ka}</p>
                        <p><strong>খ (2):</strong> {cq.kha}</p>
                        <p><strong>গ (3):</strong> {cq.ga}</p>
                        <p><strong>ঘ (4):</strong> {cq.gha}</p>
                      </div>
                      <p className="text-xs text-amber-700 dark:text-amber-300 pt-1">
                        Examiner Rubric: {cq.rubricHint}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </ScrollReveal3D>
          )}
        </div>
      )}

      {/* ==================== TAB 4: SCHOOL HUB (KHATAS, FEES, LESSONS & SLIDES) ==================== */}
      {activeTab === 'teacher-school' && (
        <TeacherSchoolHub
          language={language}
          pendingBatches={pendingBatches}
          feeRecords={feeRecords}
          lessonPlans={lessonPlans}
          onAddBatch={onAddBatch}
          onUpdateBatchCount={onUpdateBatchCount}
          onDeleteBatch={onDeleteBatch}
          onAddAlarm={onAddAlarm}
          onAddFeeRecord={onAddFeeRecord}
          onToggleFeePaid={onToggleFeePaid}
          onDeleteFeeRecord={onDeleteFeeRecord}
          onAddLessonPlan={onAddLessonPlan}
          onToggleLessonDone={onToggleLessonDone}
          onDeleteLessonPlan={onDeleteLessonPlan}
        />
      )}

      {/* ==================== TAB 5: 10 A-CLASS SCHOOL SUITE PRO ==================== */}
      {activeTab === 'teacher-suite' && (
        <TeacherSuitePro
          language={language}
          gradedKhatas={gradedKhatas}
          fullKhatas={fullKhatas}
          schoolName={schoolName}
        />
      )}

      {/* OFFICIAL PRINTABLE REPORT CARD MODAL */}
      {reportCard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Official Student Report Card"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            id="oe-printable-report"
            className="oe-win-static w-full max-w-xl bg-[var(--oe-bg-elevated)] p-6 sm:p-8 space-y-5 border-2 border-[var(--oe-cyan)]/45"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--oe-line)] pb-4">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[var(--oe-cyan)] font-bold">
                  OpenExam AI · Official Academic Transcript
                </p>
                <h2 className="font-display font-extrabold text-2xl text-[var(--oe-ink)] mt-1">
                  {reportCard.studentName}
                </h2>
                <p className="text-xs text-[var(--oe-muted)] mt-0.5">
                  Roll #{reportCard.rollNumber} · {reportCard.subject}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close report card"
                onClick={() => setReportCard(null)}
                className="oe-no-print p-2 rounded-full border border-[var(--oe-line)] text-[var(--oe-ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="oe-subcard p-3">
                <p className="text-[10px] uppercase tracking-wider text-[var(--oe-muted)]">Score</p>
                <p className="font-display font-extrabold text-xl text-[var(--oe-ink)] tabular-nums mt-0.5">
                  {reportCard.scoreText}
                </p>
              </div>
              <div className="oe-subcard p-3">
                <p className="text-[10px] uppercase tracking-wider text-[var(--oe-muted)]">Percentage</p>
                <p className="font-display font-extrabold text-xl text-[var(--oe-cyan)] tabular-nums mt-0.5">
                  {reportCard.percentage}%
                </p>
              </div>
              <div className="oe-subcard p-3">
                <p className="text-[10px] uppercase tracking-wider text-[var(--oe-muted)]">Grade / Verdict</p>
                <p
                  className={`font-display font-extrabold text-xl mt-0.5 ${
                    reportCard.passed
                      ? 'text-emerald-600 dark:text-emerald-300'
                      : 'text-rose-600 dark:text-rose-300'
                  }`}
                >
                  {reportCard.letterGrade} · {reportCard.passed ? 'PASS' : 'FAIL'}
                </p>
              </div>
            </div>

            <div className="oe-subcard p-4 space-y-2 text-xs">
              <p className="font-bold text-[var(--oe-ink)]">{reportCard.examTitle}</p>
              <p className="text-[var(--oe-muted)] font-mono">{reportCard.breakdown}</p>
              <p className="text-[var(--oe-ink)] pt-1 border-t border-[var(--oe-line)]">
                <strong>Examiner Remark:</strong> {reportCard.feedback}
              </p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[var(--oe-line)] text-xs text-[var(--oe-muted)]">
              <span className="font-mono">Verified {reportCard.gradedAt}</span>
              <div className="oe-no-print flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReportCard(null)}
                  className="oe-btn-ink px-4 py-2 text-xs cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="oe-btn-sun px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save PDF</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
