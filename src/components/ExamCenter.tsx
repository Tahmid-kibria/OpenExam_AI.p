import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  Loader2,
  Search,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react';
import {
  CURRICULUM_CATALOG,
  OFFLINE_MCQ_BANK,
  SAMPLE_CREATIVE_BUCKETS,
} from '../data/openexamCatalog';
import { getLanguageMeta, getTranslations } from '../data/languages';
import { StudentPowerTools } from './StudentPowerTools';
import { ConceptLab } from './ConceptLab';
import { ScrollReveal3D } from './ScrollReveal3D';
import { ScrollTextReveal } from './ScrollTextReveal';
import type {
  CreativeBucketScore,
  McqQuestion,
  MistakeCategory,
  MistakeRecord,
  UILanguage,
} from '../types/workspace';

interface ExamCenterProps {
  language: UILanguage;
  initialSubTab?: 'exam' | 'mirror' | 'lab' | 'mistakes';
  targetGpa?: number;
  mistakes: MistakeRecord[];
  parentMode: boolean;
  hideAnswersForParent: boolean;
  onToggleParentMode: () => void;
  onToggleHideAnswers: () => void;
  onRecordMistake: (m: Omit<MistakeRecord, 'id' | 'createdAt' | 'status' | 'correctStreak'>) => void;
  onOverrideMistakeCategory: (id: string, category: MistakeCategory) => void;
  onMarkMistakeStreak: (id: string) => void;
}

const CATEGORY_LABELS: Record<MistakeCategory, string> = {
  concept_gap: 'Concept Gap',
  recall_error: 'Recall Error',
  calculation_error: 'Calculation Slip',
  misread: 'Misread / Incomplete',
};

export const ExamCenter: React.FC<ExamCenterProps> = ({
  language,
  initialSubTab = 'exam',
  targetGpa = 5.0,
  mistakes,
  parentMode,
  hideAnswersForParent,
  onToggleParentMode,
  onToggleHideAnswers,
  onRecordMistake,
  onOverrideMistakeCategory,
  onMarkMistakeStreak,
}) => {
  const langMeta = getLanguageMeta(language);
  const t = getTranslations(language);
  const [subTab, setSubTab] = useState<'exam' | 'mirror' | 'lab' | 'mistakes'>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Curriculum picker + search
  const [classLevel, setClassLevel] = useState('Class 9–10 (SSC)');
  const [subjectSearch, setSubjectSearch] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('Physics (পদার্থবিজ্ঞান)');
  const [topicInput, setTopicInput] = useState('গতি (Motion) & Current Electricity');

  // Exam session state
  const [examQuestions, setExamQuestions] = useState<McqQuestion[]>(() =>
    OFFLINE_MCQ_BANK.filter((q) => q.subject === 'Physics (পদার্থবিজ্ঞান)')
  );
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, 'A' | 'B' | 'C' | 'D'>>({});
  const [submitted, setSubmitted] = useState(false);
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiMessage, setAiMessage] = useState<string | null>(null);

  // Live Srijonshil (ক·খ·গ·ঘ) Evaluator state
  const [creativeBuckets, setCreativeBuckets] = useState<CreativeBucketScore[]>(SAMPLE_CREATIVE_BUCKETS);
  const [srijonStem, setSrijonStem] = useState(
    'A 1200 kg car accelerates uniformly from 36 km/h to 72 km/h in 5 seconds along a straight highway.'
  );
  const [ansKa, setAnsKa] = useState('Acceleration is the rate of change of velocity with respect to time.');
  const [ansKha, setAnsKha] = useState('When velocity increases uniformly, net force stays constant.');
  const [ansGa, setAnsGa] = useState('u = 36, v = 72, t = 5s, so a = (72-36)/5 = 7.2 m/s^2.');
  const [ansGha, setAnsGha] = useState('Kinetic energy rises as speed increases.');
  const [srijonLoading, setSrijonLoading] = useState(false);
  const [srijonSummary, setSrijonSummary] = useState<string | null>(null);
  const [labNotice, setLabNotice] = useState<string | null>(null);

  // Mistake Analyzer Filter
  const [mistakeFilter, setMistakeFilter] = useState<'all' | 'open' | 'fixed'>('all');

  useEffect(() => {
    if (submitted || subTab !== 'exam') return;
    const id = window.setInterval(() => setSecondsElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [submitted, subTab]);

  // Keyboard shortcuts during MCQ exam (1-4 / A-D / Left / Right)
  useEffect(() => {
    if (subTab !== 'exam' || submitted) return;
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      const currentQ = examQuestions[currentIdx];
      if (!currentQ) return;

      const keyMap: Record<string, 'A' | 'B' | 'C' | 'D'> = {
        '1': 'A',
        a: 'A',
        A: 'A',
        '2': 'B',
        b: 'B',
        B: 'B',
        '3': 'C',
        c: 'C',
        C: 'C',
        '4': 'D',
        d: 'D',
        D: 'D',
      };

      if (keyMap[e.key]) {
        e.preventDefault();
        setAnswers((prev) => ({ ...prev, [currentQ.id]: keyMap[e.key] }));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentIdx((i) => Math.min(examQuestions.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [subTab, submitted, examQuestions, currentIdx]);

  const filteredSubjects = useMemo(() => {
    const list = CURRICULUM_CATALOG[classLevel] || [];
    const q = subjectSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.subject.toLowerCase().includes(q) ||
        s.chapters.some((c) => c.toLowerCase().includes(q))
    );
  }, [classLevel, subjectSearch]);

  const handleLoadOfflineSet = (subj: string) => {
    setSelectedSubject(subj);
    const matching = OFFLINE_MCQ_BANK.filter(
      (q) => q.subject === subj || q.classLevel === classLevel
    );
    setExamQuestions(matching.length > 0 ? matching.slice(0, 6) : OFFLINE_MCQ_BANK.slice(0, 6));
    setAnswers({});
    setCurrentIdx(0);
    setSubmitted(false);
    setSecondsElapsed(0);
    setAiMessage(null);
  };

  const handleGenerateAiExam = async () => {
    setAiGenerating(true);
    setAiMessage(null);
    try {
      const res = await fetch('/api/ai/generate-mcqs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classLevel,
          subject: selectedSubject,
          topic: topicInput,
          count: 5,
          languageName: langMeta.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI MCQ generation failed.');
      if (Array.isArray(data.questions) && data.questions.length > 0) {
        const mapped: McqQuestion[] = data.questions.map(
          (
            raw: {
              prompt?: string;
              optionA?: string;
              optionB?: string;
              optionC?: string;
              optionD?: string;
              correctOption?: string;
              explanation?: string;
              mistakeType?: string;
            },
            idx: number
          ) => {
            const normCorrect = (['A', 'B', 'C', 'D'].includes(String(raw.correctOption || '').toUpperCase())
              ? String(raw.correctOption).toUpperCase()
              : 'A') as 'A' | 'B' | 'C' | 'D';
            return {
              id: `ai-q-${Date.now()}-${idx}`,
              classLevel,
              subject: selectedSubject,
              chapter: topicInput || 'AI Exam Set',
              prompt: raw.prompt || 'Untitled question',
              options: {
                A: raw.optionA || 'Option A',
                B: raw.optionB || 'Option B',
                C: raw.optionC || 'Option C',
                D: raw.optionD || 'Option D',
              },
              correctOption: normCorrect,
              explanation: raw.explanation || 'Review syllabus formula.',
              citation: `OpenExam AI · ${selectedSubject}`,
              mistakeCategory: 'concept_gap',
              difficulty: 'medium',
            };
          }
        );
        setExamQuestions(mapped);
        setAnswers({});
        setCurrentIdx(0);
        setSubmitted(false);
        setSecondsElapsed(0);
      }
    } catch (err) {
      setAiMessage(
        err instanceof Error
          ? `${err.message} (Offline NCTB exam bank remains ready below.)`
          : 'Could not reach AI MCQ endpoint.'
      );
    } finally {
      setAiGenerating(false);
    }
  };

  const handleDrillWeakTopics = async () => {
    const openMistakes = mistakes.filter((m) => m.status === 'open');
    const weakTopicsSummary =
      openMistakes.length > 0
        ? Array.from(new Set(openMistakes.map((m) => `${m.subject} (${m.chapter})`))).slice(0, 3).join(', ')
        : topicInput;
    const primarySubject = openMistakes[0]?.subject || selectedSubject;
    setSelectedSubject(primarySubject);
    setTopicInput(`Weak-Topic Repair: ${weakTopicsSummary}`);
    setSubTab('exam');
    setAiGenerating(true);
    setAiMessage(null);

    try {
      const res = await fetch('/api/ai/generate-mcqs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classLevel,
          subject: primarySubject,
          topic: `Fix these weak concepts: ${weakTopicsSummary}`,
          count: 5,
          languageName: langMeta.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Using targeted offline weak-topic repair bank.');
      if (Array.isArray(data.questions) && data.questions.length > 0) {
        const mapped: McqQuestion[] = data.questions.map(
          (
            raw: {
              prompt?: string;
              optionA?: string;
              optionB?: string;
              optionC?: string;
              optionD?: string;
              correctOption?: string;
              explanation?: string;
            },
            idx: number
          ) => {
            const normCorrect = (['A', 'B', 'C', 'D'].includes(String(raw.correctOption || '').toUpperCase())
              ? String(raw.correctOption).toUpperCase()
              : 'A') as 'A' | 'B' | 'C' | 'D';
            return {
              id: `weak-ai-${Date.now()}-${idx}`,
              classLevel,
              subject: primarySubject,
              chapter: weakTopicsSummary,
              prompt: raw.prompt || 'Weak topic check question',
              options: {
                A: raw.optionA || 'Option A',
                B: raw.optionB || 'Option B',
                C: raw.optionC || 'Option C',
                D: raw.optionD || 'Option D',
              },
              correctOption: normCorrect,
              explanation: raw.explanation || 'Review core concept in Mistake Analyzer.',
              citation: `Weak-Topic Repair · ${primarySubject}`,
              mistakeCategory: 'concept_gap',
              difficulty: 'medium',
            };
          }
        );
        setExamQuestions(mapped);
        setAnswers({});
        setCurrentIdx(0);
        setSubmitted(false);
        setSecondsElapsed(0);
      }
    } catch {
      const openSubjects = new Set(openMistakes.map((m) => m.subject));
      const targeted = OFFLINE_MCQ_BANK.filter(
        (q) => openSubjects.has(q.subject) || q.subject === primarySubject
      );
      setExamQuestions(targeted.length > 0 ? targeted.slice(0, 5) : OFFLINE_MCQ_BANK.slice(0, 5));
      setAnswers({});
      setCurrentIdx(0);
      setSubmitted(false);
      setSecondsElapsed(0);
      setAiMessage(`Loaded targeted ${primarySubject} weak-topic repair questions.`);
    } finally {
      setAiGenerating(false);
    }
  };

  const handleSubmitExam = () => {
    setSubmitted(true);
    examQuestions.forEach((q) => {
      const picked = answers[q.id];
      if (!picked || picked !== q.correctOption) {
        onRecordMistake({
          questionPrompt: q.prompt,
          subject: q.subject,
          chapter: q.chapter,
          yourAnswer: picked ? `${picked} (${q.options[picked]})` : 'Skipped',
          correctAnswer: `${q.correctOption} (${q.options[q.correctOption]})`,
          why: q.explanation,
          category: q.mistakeCategory,
        });
      }
    });
  };

  const score = useMemo(
    () =>
      examQuestions.reduce(
        (acc, q) => acc + (answers[q.id] === q.correctOption ? 1 : 0),
        0
      ),
    [examQuestions, answers]
  );

  const visibleMistakes = useMemo(() => {
    if (mistakeFilter === 'all') return mistakes;
    return mistakes.filter((m) => m.status === mistakeFilter);
  }, [mistakes, mistakeFilter]);

  const currentQuestion = examQuestions[currentIdx];

  const handleEvaluateSrijonshil = async (e: React.FormEvent) => {
    e.preventDefault();
    setSrijonLoading(true);
    setSrijonSummary(null);

    try {
      const res = await fetch('/api/student/evaluate-srijonshil', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: selectedSubject,
          stem: srijonStem,
          ansKa,
          ansKha,
          ansGa,
          ansGha,
          languageName: langMeta.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Using structured board rubric evaluator.');

      if (Array.isArray(data.buckets) && data.buckets.length > 0) {
        const mapped: CreativeBucketScore[] = data.buckets.map(
          (
            b: {
              part?: string;
              labelEn?: string;
              maxMarks?: number;
              scoredMarks?: number;
              diagnostic?: string;
              repairTip?: string;
            },
            idx: number
          ) => {
            const parts: Array<'ক' | 'খ' | 'গ' | 'ঘ'> = ['ক', 'খ', 'গ', 'ঘ'];
            const p = parts[idx] || 'ক';
            return {
              part: p,
              labelEn: b.labelEn || SAMPLE_CREATIVE_BUCKETS[idx]?.labelEn || p,
              labelBn: SAMPLE_CREATIVE_BUCKETS[idx]?.labelBn || p,
              maxMarks: Number(b.maxMarks) || SAMPLE_CREATIVE_BUCKETS[idx]?.maxMarks || 1,
              scoredMarks: Math.max(0, Math.min(Number(b.maxMarks) || 4, Number(b.scoredMarks) || 0)),
              diagnostic: b.diagnostic || 'Reviewed against board rubric.',
              repairTip: b.repairTip || 'Verify formula units and concluding comparison.',
            };
          }
        );
        setCreativeBuckets(mapped);
        setSrijonSummary(data.topFixSummary || `Scored ${data.totalScored}/10 across ক–ঘ.`);
      }
    } catch {
      // Deterministic structural rubric evaluator fallback (catches km/h conversion, 2-para খ, formula & numeric comparison in ঘ)
      const kaOk = ansKa.trim().length >= 12;
      const khaHasReason = ansKha.trim().length >= 45 && /because|due|since|যেহেতু|কারণ/i.test(ansKha);
      const gaMissingSi = /km\/h/i.test(srijonStem) && !/3\.6|1000|3600|m\/s/i.test(ansGa);
      const gaScored = ansGa.trim().length < 15 ? 0 : gaMissingSi ? 2 : 3;
      const ghaHasNumbers = /\d/.test(ansGha) && ansGha.trim().length >= 50;
      const ghaScored = ansGha.trim().length < 15 ? 1 : ghaHasNumbers ? 4 : 2;

      const evaluated: CreativeBucketScore[] = [
        {
          part: 'ক',
          labelEn: 'Knowledge (জ্ঞানমূলক)',
          labelBn: 'জ্ঞানমূলক',
          maxMarks: 1,
          scoredMarks: kaOk ? 1 : 0,
          diagnostic: kaOk
            ? 'Direct knowledge statement is crisp and complete.'
            : 'Too brief — state the full standard definition in 1 complete sentence.',
          repairTip: 'Lead directly with the exact textbook definition without filler.',
        },
        {
          part: 'খ',
          labelEn: 'Comprehension (অনুধাবনমূলক)',
          labelBn: 'অনুধাবনমূলক',
          maxMarks: 2,
          scoredMarks: ansKha.trim().length < 15 ? 0 : khaHasReason ? 2 : 1,
          diagnostic: khaHasReason
            ? 'Clear direct claim paired with causal physical explanation.'
            : 'Missing the explicit causal link ("because / since") for the 2nd mark.',
          repairTip: 'Write two distinct lines: 1 mark direct answer + 1 mark physical cause.',
        },
        {
          part: 'গ',
          labelEn: 'Application (প্রয়োগমূলক)',
          labelBn: 'প্রয়োগমূলক',
          maxMarks: 3,
          scoredMarks: gaScored,
          diagnostic: gaMissingSi
            ? 'Stem uses km/h, but SI conversion (÷ 3.6 → m/s) was skipped — classic 1-mark slip!'
            : 'Formula selection and unit scaling look consistent.',
          repairTip: 'Box unit conversions (km/h ÷ 3.6 = m/s) at line 1 before solving.',
        },
        {
          part: 'ঘ',
          labelEn: 'Higher Order (উচ্চতর দক্ষতা)',
          labelBn: 'উচ্চতর দক্ষতা',
          maxMarks: 4,
          scoredMarks: ghaScored,
          diagnostic: ghaHasNumbers
            ? 'Strong analytical verdict backed by calculated numbers.'
            : 'Qualitative claim without calculated comparison costs 2 marks in ঘ.',
          repairTip: 'Always prove your verdict with a quantitative ratio or calculated delta.',
        },
      ];
      setCreativeBuckets(evaluated);
      const total = evaluated.reduce((s, b) => s + b.scoredMarks, 0);
      setSrijonSummary(
        `Instant Rubric Evaluation: ${total}/10 · ${
          gaMissingSi
            ? 'Detected km/h → m/s unit trap in গ! Test it in the Visual Concept Lab.'
            : 'Add quantitative comparison in ঘ for full 10/10 marks.'
        }`
      );
    } finally {
      setSrijonLoading(false);
    }
  };

  const openMistakesCount = mistakes.filter((m) => m.status === 'open').length;
  const recoverableMarks = Math.min(20, openMistakesCount * 3 + 2);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <ScrollReveal3D direction="left" distancePx={56}>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <ScrollTextReveal
              as="p"
              text={t.examsEyebrow}
              direction="left"
              staggerMs={26}
              className="font-display text-xs font-semibold tracking-[0.2em] uppercase text-[var(--oe-cyan)]"
            />
            <ScrollTextReveal
              as="h1"
              text={t.examsTitle}
              direction="split"
              staggerMs={40}
              className="mt-1 font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-[var(--oe-ink)]"
            />
          </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'exam', label: t.examsTabPractice },
              { id: 'lab', label: 'Visual Concept Lab' },
              { id: 'mirror', label: t.examsTabMirror },
              { id: 'mistakes', label: `${t.examsTabMistakes} (${openMistakesCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`px-4 py-2 rounded-full text-xs font-display font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === tab.id
                  ? 'bg-[var(--oe-cyan)] text-white border-transparent shadow-md'
                  : 'border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
          </div>
        </div>
      </ScrollReveal3D>

      {/* High-ROI Exam Mark Recovery Strip */}
      <ScrollReveal3D direction="down" distancePx={54}>
        <div className="oe-win-static px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="font-display font-extrabold text-[var(--oe-cyan)]">
              Mark-Yield Pulse
            </span>
            <span aria-hidden="true" className="text-[var(--oe-muted)]">·</span>
            <span className="text-[var(--oe-ink)]">
              Fixing <strong className="tabular-nums">{openMistakesCount}</strong> open snag(s) + unit traps unlocks an estimated{' '}
              <strong className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                +{recoverableMarks} board marks
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSubTab('lab')}
              className="text-xs font-display font-bold text-[var(--oe-violet)] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Open Visual Lab</span>
            </button>
            <span aria-hidden="true" className="text-[var(--oe-muted)]">·</span>
            <button
              type="button"
              onClick={handleDrillWeakTopics}
              className="text-xs font-display font-bold text-[var(--oe-coral)] hover:underline cursor-pointer whitespace-nowrap"
            >
              Drill Weak Topics →
            </button>
          </div>
        </div>
      </ScrollReveal3D>

      {/* TAB 1: MCQ Practice Engine */}
      {subTab === 'exam' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Subject Catalog & Search */}
          <ScrollReveal3D direction="left" distancePx={68} className="lg:col-span-4">
            <div className="h-full oe-win-static">
            <div className="oe-win-bar">
              <span>Syllabus Catalog</span>
            </div>
            <div className="p-5 space-y-4">
              <select
                aria-label="Select Class Level"
                value={classLevel}
                onChange={(e) => {
                  const nextClass = e.target.value;
                  setClassLevel(nextClass);
                  const first = CURRICULUM_CATALOG[nextClass]?.[0];
                  if (first) handleLoadOfflineSet(first.subject);
                }}
                className="oe-input w-full px-3 py-2 text-sm font-display font-semibold"
              >
                {Object.keys(CURRICULUM_CATALOG).map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--oe-muted)]" />
                <input
                  type="search"
                  value={subjectSearch}
                  onChange={(e) => setSubjectSearch(e.target.value)}
                  placeholder="Search subject or chapter..."
                  className="oe-input w-full pl-9 pr-3 py-2 text-xs"
                />
              </div>

              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {filteredSubjects.map((s) => (
                  <button
                    key={s.subject}
                    type="button"
                    onClick={() => handleLoadOfflineSet(s.subject)}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      selectedSubject === s.subject
                        ? 'bg-[var(--oe-cyan)]/15 text-[var(--oe-ink)] border-[var(--oe-cyan)] font-bold'
                        : 'border-[var(--oe-line)] bg-[var(--oe-surface)] hover:border-[var(--oe-cyan)]/60 text-[var(--oe-ink)]'
                    }`}
                  >
                    <p>{s.subject}</p>
                    <p className="text-[10px] text-[var(--oe-muted)] truncate mt-0.5">
                      {s.chapters.slice(0, 3).join(' · ')}
                    </p>
                  </button>
                ))}
              </div>

              <div className="pt-3 border-t border-[var(--oe-line)] space-y-2.5">
                <label className="block text-xs font-semibold text-[var(--oe-muted)]">
                  Custom Topic for AI Exam Generation
                </label>
                <input
                  type="text"
                  value={topicInput}
                  onChange={(e) => setTopicInput(e.target.value)}
                  className="oe-input w-full px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={handleGenerateAiExam}
                  disabled={aiGenerating}
                  className="w-full oe-btn-sun py-2.5 text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {aiGenerating ? 'Generating 5 Fresh MCQs...' : t.examsGenerateBtn}
                  </span>
                </button>
                {aiMessage && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-300">
                    {aiMessage}
                  </p>
                )}
              </div>
            </div>
            </div>
          </ScrollReveal3D>

          {/* Right: Active Exam Stage */}
          <ScrollReveal3D direction="right" delayMs={60} distancePx={68} className="lg:col-span-8">
            <div className="h-full oe-win-static">
            <div className="oe-win-bar deep justify-between">
              <span>{selectedSubject} · Mock Practice</span>
              <span className="font-mono tabular-nums">
                {Math.floor(secondsElapsed / 60)}m {String(secondsElapsed % 60).padStart(2, '0')}s
              </span>
            </div>

            {submitted ? (
              <div className="p-6 space-y-6">
                <div className="oe-subcard border-[var(--oe-cyan)]/40 bg-[var(--oe-cyan)]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-widest text-[var(--oe-cyan)] font-bold">
                      Exam Result
                    </p>
                    <h2 className="font-display text-3xl font-extrabold tabular-nums mt-1 text-[var(--oe-ink)]">
                      {score} / {examQuestions.length} Correct (
                      {Math.round((score / Math.max(1, examQuestions.length)) * 100)}%)
                    </h2>
                    <p className="text-xs text-[var(--oe-muted)] mt-1">
                      Missed questions were logged automatically into your Mistake Analyzer.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitted(false);
                      setAnswers({});
                      setCurrentIdx(0);
                      setSecondsElapsed(0);
                    }}
                    className="oe-btn-sun px-5 py-2.5 text-xs shrink-0 cursor-pointer"
                  >
                    Retake Set
                  </button>
                </div>

                <div className="space-y-3 max-h-[380px] overflow-y-auto">
                  {examQuestions.map((q, idx) => {
                    const picked = answers[q.id];
                    const isRight = picked === q.correctOption;
                    return (
                      <div key={q.id} className="oe-subcard p-4 space-y-1.5 text-sm">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-display font-bold text-[var(--oe-ink)]">
                            {idx + 1}. {q.prompt}
                          </p>
                          {isRight ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                          ) : (
                            <XCircle className="w-5 h-5 text-rose-500 shrink-0" />
                          )}
                        </div>
                        <p className="text-xs text-[var(--oe-muted)]">
                          Your answer: <strong>{picked || 'Skipped'}</strong> · Correct:{' '}
                          <strong>
                            {q.correctOption} ({q.options[q.correctOption]})
                          </strong>
                        </p>
                        <p className="text-xs oe-subcard p-2.5 text-[var(--oe-ink)]">
                          {q.explanation}
                        </p>
                        <p className="text-[11px] font-mono text-[var(--oe-cyan)]">{q.citation}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : currentQuestion ? (
              <div className="p-6 space-y-6">
                {/* Palette Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {examQuestions.map((q, i) => {
                      const answered = Boolean(answers[q.id]);
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => setCurrentIdx(i)}
                          className={`w-8 h-8 rounded-lg font-mono text-xs font-bold border transition-colors cursor-pointer ${
                            i === currentIdx
                              ? 'bg-[var(--oe-cyan)] text-white border-transparent'
                              : answered
                                ? 'bg-[var(--oe-cyan)]/15 text-[var(--oe-cyan)] border-[var(--oe-cyan)]/50'
                                : 'border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)]'
                          }`}
                        >
                          {i + 1}
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-[11px] font-mono text-[var(--oe-muted)]">
                    Keys: 1-4 / A-D · ← →
                  </span>
                </div>

                {/* Question Card */}
                <div>
                  <span className="text-xs font-mono text-[var(--oe-cyan)] font-semibold">
                    {currentQuestion.chapter} · {currentQuestion.difficulty}
                  </span>
                  <h2 className="mt-1.5 font-display text-xl font-bold leading-snug text-[var(--oe-ink)]">
                    {currentQuestion.prompt}
                  </h2>
                </div>

                {/* Options */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(['A', 'B', 'C', 'D'] as const).map((opt) => {
                    const chosen = answers[currentQuestion.id] === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({ ...prev, [currentQuestion.id]: opt }))
                        }
                        className={`text-left p-4 rounded-xl border transition-all flex items-start gap-3 cursor-pointer ${
                          chosen
                            ? 'bg-[var(--oe-cyan)] text-white border-transparent font-semibold shadow-md'
                            : 'border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)]'
                        }`}
                      >
                        <span className="w-7 h-7 rounded-full border border-current flex items-center justify-center font-mono text-xs font-bold shrink-0">
                          {opt}
                        </span>
                        <span className="text-sm">{currentQuestion.options[opt]}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Nav Footer */}
                <div className="flex items-center justify-between pt-3 border-t border-[var(--oe-line)]">
                  <button
                    type="button"
                    disabled={currentIdx === 0}
                    onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                    className="oe-btn-ink inline-flex items-center gap-1 px-4 py-2 rounded-full text-xs disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Previous</span>
                  </button>

                  {currentIdx < examQuestions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setCurrentIdx((i) => i + 1)}
                      className="oe-btn-ink inline-flex items-center gap-1 px-5 py-2 text-xs cursor-pointer"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSubmitExam}
                      className="oe-btn-sun px-6 py-2.5 text-xs cursor-pointer"
                    >
                      Submit & Diagnose
                    </button>
                  )}
                </div>
              </div>
            ) : null}
            </div>
          </ScrollReveal3D>
        </div>
      )}

      {/* TAB 2: Interactive Visual Concept Lab */}
      {subTab === 'lab' && (
        <div className="space-y-4">
          {labNotice && (
            <div className="oe-win-static px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
              <span>{labNotice}</span>
              <button
                type="button"
                onClick={() => setLabNotice(null)}
                className="text-[var(--oe-muted)] hover:text-[var(--oe-ink)] cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}
          <ConceptLab
            language={language}
            onLogDiscovery={(topic, formula) => {
              setLabNotice(`Saved "${topic}" (${formula}) to your exam readiness insight log.`);
            }}
          />
        </div>
      )}

      {/* TAB 3: Live Srijonshil (ক খ গ ঘ) Lost-Mark Mirror & Guardian View */}
      {subTab === 'mirror' && (
        <div className="space-y-6">
          <ScrollReveal3D direction="down" distancePx={56}>
            <div className="oe-win-static flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <h2 className="font-display text-lg font-extrabold text-[var(--oe-ink)]">
                Live Srijonshil Coach (সৃজনশীল ক · খ · গ · ঘ) + Guardian Mirror
              </h2>
              <p className="text-xs text-[var(--oe-muted)]">
                Write or test your ক, খ, গ, ঘ answers below — AI pinpoints exact fractional lost marks and pairs with Tonight’s 3 repair drills.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onToggleParentMode}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                  parentMode
                    ? 'bg-[var(--oe-cyan)] text-white border-transparent'
                    : 'border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)]'
                }`}
              >
                {parentMode ? 'Guardian View: ON' : 'Switch to Guardian View'}
              </button>
              <button
                type="button"
                onClick={onToggleHideAnswers}
                className="oe-btn-ink inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs cursor-pointer"
              >
                {hideAnswersForParent ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Answers Hidden</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    <span>Show Repair Keys</span>
                  </>
                )}
              </button>
            </div>
            </div>
          </ScrollReveal3D>

          {/* Interactive Srijonshil Evaluator Form */}
          <ScrollReveal3D direction="up" delayMs={40} distancePx={64}>
            <form onSubmit={handleEvaluateSrijonshil} className="oe-win-static p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-extrabold text-sm text-[var(--oe-ink)]">
                Test Your Creative (সৃজনশীল) Answer Across ক · খ · গ · ঘ
              </h3>
              <button
                type="submit"
                disabled={srijonLoading}
                className="oe-btn-sun px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {srijonLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>{srijonLoading ? 'Evaluating Rubric...' : 'Evaluate Srijonshil (10 Marks)'}</span>
              </button>
            </div>

            <input
              type="text"
              value={srijonStem}
              onChange={(e) => setSrijonStem(e.target.value)}
              aria-label="Creative Question Stem"
              placeholder="Creative stem (উদ্দীপক)..."
              className="oe-input w-full px-3.5 py-2 text-xs"
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <textarea
                rows={2}
                value={ansKa}
                onChange={(e) => setAnsKa(e.target.value)}
                placeholder="ক (Knowledge · 1 mark)..."
                className="oe-input p-3 resize-none"
              />
              <textarea
                rows={2}
                value={ansKha}
                onChange={(e) => setAnsKha(e.target.value)}
                placeholder="খ (Comprehension · 2 marks)..."
                className="oe-input p-3 resize-none"
              />
              <textarea
                rows={2}
                value={ansGa}
                onChange={(e) => setAnsGa(e.target.value)}
                placeholder="গ (Application · 3 marks)..."
                className="oe-input p-3 resize-none"
              />
              <textarea
                rows={2}
                value={ansGha}
                onChange={(e) => setAnsGha(e.target.value)}
                placeholder="ঘ (Higher Order · 4 marks)..."
                className="oe-input p-3 resize-none"
              />
            </div>

            {srijonSummary && (
              <p className="text-xs font-semibold text-[var(--oe-cyan)]">
                {srijonSummary}
              </p>
            )}
            </form>
          </ScrollReveal3D>

          {/* 4 Bucket Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {creativeBuckets.map((b, idx) => (
              <ScrollReveal3D
                key={b.part}
                direction={(['left', 'down', 'up', 'right'] as const)[idx % 4]}
                delayMs={idx * 45}
                distancePx={64}
              >
                <div className="h-full oe-win-static p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="w-10 h-10 rounded-xl bg-[var(--oe-cyan)]/15 border border-[var(--oe-cyan)]/40 text-[var(--oe-cyan)] font-display text-xl font-extrabold flex items-center justify-center">
                    {b.part}
                  </span>
                  <span className="font-mono text-lg font-bold tabular-nums text-[var(--oe-ink)]">
                    {b.scoredMarks}/{b.maxMarks}
                  </span>
                </div>
                <div>
                  <h3 className="font-display font-bold text-sm text-[var(--oe-ink)]">{b.labelEn}</h3>
                  <p className="text-xs text-[var(--oe-muted)] mt-1 leading-relaxed">
                    {b.diagnostic}
                  </p>
                </div>
                {!hideAnswersForParent && (
                  <p className="text-xs p-2.5 rounded-xl bg-[var(--oe-cyan)]/10 border border-[var(--oe-cyan)]/30 text-[var(--oe-ink)] font-medium">
                    Repair: {b.repairTip}
                  </p>
                )}
                </div>
              </ScrollReveal3D>
            ))}
          </div>

          {/* Tonight's 3 Guardian Repair Card */}
          <ScrollReveal3D direction="up" delayMs={60} distancePx={64}>
            <div className="oe-win-static">
            <div className="oe-win-bar moss">
              <span>Tonight’s 3 — Parent-Friendly Repair Questions</span>
            </div>
            <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  num: '1',
                  topic: 'Unit Conversion Guardrail',
                  prompt: 'Convert 72 km/h cleanly to m/s before calculating acceleration.',
                  answerKey: '72 × 1000 / 3600 = 20 m/s.',
                },
                {
                  num: '2',
                  topic: '২ নং অনুধাবন (খ) Structure',
                  prompt: 'Why does copper resistance rise with temperature? (2-part rubric)',
                  answerKey: 'Line 1: Direct yes/effect. Line 2: Thermal lattice vibration increases electron collisions.',
                },
                {
                  num: '3',
                  topic: 'উচ্চতর দক্ষতা (ঘ) Verdict',
                  prompt: 'Compare kinetic energy efficiency between Object A and B with numbers.',
                  answerKey: 'Compute ½mv² ratio explicitly before writing concluding judgement.',
                },
              ].map((q) => (
                <div key={q.num} className="oe-subcard p-4 space-y-2">
                  <span className="text-[11px] font-mono font-bold text-[var(--oe-cyan)]">
                    TONIGHT #{q.num} · {q.topic}
                  </span>
                  <p className="font-display font-bold text-sm text-[var(--oe-ink)]">{q.prompt}</p>
                  {hideAnswersForParent ? (
                    <p className="text-xs italic text-[var(--oe-muted)]">
                      Answer key masked in Guardian Privacy Mode.
                    </p>
                  ) : (
                    <p className="text-xs text-[var(--oe-muted)]">
                      Check key: {q.answerKey}
                    </p>
                  )}
                </div>
              ))}
            </div>
            </div>
          </ScrollReveal3D>
        </div>
      )}

      {/* TAB 3: Mistake Analyzer */}
      {subTab === 'mistakes' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {(['all', 'open', 'fixed'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setMistakeFilter(f)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border uppercase cursor-pointer ${
                    mistakeFilter === f
                      ? 'bg-[var(--oe-cyan)] text-white border-transparent'
                      : 'border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleDrillWeakTopics}
                className="oe-btn-coral px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t.examsWeakDrillBtn}</span>
              </button>
              <p className="text-xs text-[var(--oe-muted)] flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
                2 consecutive right reviews turn an Open mistake into Fixed.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleMistakes.map((m, mIdx) => (
              <ScrollReveal3D
                key={m.id}
                direction={(['left', 'right', 'down', 'up'] as const)[mIdx % 4]}
                delayMs={Math.min(180, mIdx * 45)}
                distancePx={64}
              >
                <div className="h-full oe-win-static p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-mono text-[var(--oe-cyan)] font-semibold">
                      {m.subject} · {m.chapter}
                    </span>
                    <h3 className="font-display font-bold text-sm mt-0.5 text-[var(--oe-ink)]">
                      {m.questionPrompt}
                    </h3>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase shrink-0 ${
                      m.status === 'fixed'
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 border border-emerald-500/35'
                        : 'bg-amber-500/20 text-amber-700 dark:text-amber-200 border border-amber-500/35'
                    }`}
                  >
                    {m.status} ({m.correctStreak}/2)
                  </span>
                </div>

                <div className="text-xs space-y-1 text-[var(--oe-muted)]">
                  <p>
                    <AlertTriangle className="w-3.5 h-3.5 inline mr-1 text-amber-500" />
                    Picked: <strong className="text-[var(--oe-ink)]">{m.yourAnswer}</strong> → Correct:{' '}
                    <strong className="text-[var(--oe-ink)]">{m.correctAnswer}</strong>
                  </p>
                  <p>{m.why}</p>
                </div>

                <div className="pt-2 border-t border-[var(--oe-line)] flex flex-wrap items-center justify-between gap-2">
                  <select
                    aria-label="Override mistake category"
                    value={m.category}
                    onChange={(e) =>
                      onOverrideMistakeCategory(m.id, e.target.value as MistakeCategory)
                    }
                    className="oe-input px-2.5 py-1 text-xs font-medium"
                  >
                    {(Object.keys(CATEGORY_LABELS) as MistakeCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>

                  {m.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => onMarkMistakeStreak(m.id)}
                      className="oe-btn-ink inline-flex items-center gap-1 px-3.5 py-1.5 text-xs cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
                      <span>Log Correct Review</span>
                    </button>
                  )}
                </div>
                </div>
              </ScrollReveal3D>
            ))}
          </div>
        </div>
      )}

      {/* A-Class Student Power Tools: Flashcards, GPA 5.00 Calculator & Hall Checklist */}
      <StudentPowerTools language={language} targetGpa={targetGpa} />
    </div>
  );
};
