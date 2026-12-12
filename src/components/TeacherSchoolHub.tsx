import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock,
  BookOpen,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Maximize2,
  Minus,
  Plus,
  Presentation,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { ScrollReveal3D } from './ScrollReveal3D';
import { getLanguageMeta, getTranslations } from '../data/languages';
import { soundEngine } from '../utils/soundEngine';
import type {
  FeeRecord,
  StudyAlarm,
  TeacherLessonPlan,
  UILanguage,
} from '../types/workspace';

export interface PendingKhataBatch {
  id: string;
  subject: string;
  classLevel: string;
  countLeft: number;
  dueDate: string;
}

interface PresentationSlide {
  slideNumber: number;
  title: string;
  bullets: string[];
  boardVisualHint: string;
  classQuestion: string;
  speakerNote: string;
}

interface GeneratedDeck {
  deckTitle: string;
  slides: PresentationSlide[];
}

interface TeacherSchoolHubProps {
  language: UILanguage;
  pendingBatches: PendingKhataBatch[];
  feeRecords: FeeRecord[];
  lessonPlans: TeacherLessonPlan[];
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
}

export const TeacherSchoolHub: React.FC<TeacherSchoolHubProps> = ({
  language,
  pendingBatches,
  feeRecords,
  lessonPlans,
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
}) => {
  const langMeta = getLanguageMeta(language);
  const t = getTranslations(language);

  // 1. Pending Khata Queue + Alarm state
  const [batchSubject, setBatchSubject] = useState('Physics (পদার্থবিজ্ঞান)');
  const [batchClass, setBatchClass] = useState('Class 9–10 (SSC)');
  const [batchCount, setBatchCount] = useState(25);
  const [batchDue, setBatchDue] = useState(() =>
    new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  );
  const [khataAlarmTime, setKhataAlarmTime] = useState('20:00');
  const [alarmToast, setAlarmToast] = useState<string | null>(null);

  // 2. Tuition & Fee Ledger OCR state
  const feeFileRef = useRef<HTMLInputElement | null>(null);
  const [feeNoteText, setFeeNoteText] = useState('');
  const [feeOcrLoading, setFeeOcrLoading] = useState(false);
  const [feeError, setFeeError] = useState<string | null>(null);
  const [feeStatusFilter, setFeeStatusFilter] = useState<'All' | 'Paid' | 'Partial' | 'Due'>('All');
  const [manualName, setManualName] = useState('');
  const [manualRoll, setManualRoll] = useState('');
  const [manualMonth, setManualMonth] = useState('December 2026');
  const [manualPaid, setManualPaid] = useState('1500');
  const [manualDue, setManualDue] = useState('0');
  const [manualPaidDate, setManualPaidDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  // 3. Teaching Schedule ("When to Teach What")
  const [lessonDate, setLessonDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [lessonClass, setLessonClass] = useState('Class 9–10 (SSC)');
  const [lessonSubject, setLessonSubject] = useState('Physics (পদার্থবিজ্ঞান)');
  const [lessonTopic, setLessonTopic] = useState('Newton Laws of Motion & Momentum');

  // 4. AI Classroom Lecture & Presentation Slide Builder
  const [slideClass, setSlideClass] = useState('Class 9–10 (SSC)');
  const [slideSubject, setSlideSubject] = useState('Physics (পদার্থবিজ্ঞান)');
  const [slideTopic, setSlideTopic] = useState('Work, Power & Conservation of Energy');
  const [slideLoading, setSlideLoading] = useState(false);
  const [slideError, setSlideError] = useState<string | null>(null);
  const [deck, setDeck] = useState<GeneratedDeck | null>(null);
  const [presenterOpen, setPresenterOpen] = useState(false);
  const [presenterIdx, setPresenterIdx] = useState(0);

  const totalPendingKhatas = useMemo(
    () => pendingBatches.reduce((sum, b) => sum + Math.max(0, b.countLeft), 0),
    [pendingBatches]
  );

  const feeSummary = useMemo(() => {
    const collected = feeRecords.reduce((s, r) => s + (Number(r.amountPaid) || 0), 0);
    const due = feeRecords.reduce((s, r) => s + (Number(r.dueAmount) || 0), 0);
    const paidCount = feeRecords.filter((r) => r.status === 'Paid').length;
    const dueCount = feeRecords.filter((r) => r.status !== 'Paid').length;
    return { collected, due, paidCount, dueCount };
  }, [feeRecords]);

  const visibleFees = useMemo(() => {
    if (feeStatusFilter === 'All') return feeRecords;
    return feeRecords.filter((r) => r.status === feeStatusFilter);
  }, [feeRecords, feeStatusFilter]);

  useEffect(() => {
    if (!presenterOpen || !deck) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPresenterOpen(false);
      } else if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setPresenterIdx((i) => Math.min(deck.slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPresenterIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [presenterOpen, deck]);

  const handleAddBatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAddBatch({
      subject: batchSubject.trim() || 'Subject',
      classLevel: batchClass.trim() || 'Class 9–10',
      countLeft: Math.max(1, Number(batchCount) || 1),
      dueDate: batchDue,
    });
    void soundEngine.playSelectTick(true);
  };

  const handleCreateKhataAlarm = () => {
    onAddAlarm({
      label: `Check ${totalPendingKhatas || batchCount} Pending Khatas (${batchSubject})`,
      time24: khataAlarmTime,
      kind: 'teacher-khata',
      enabled: true,
    });
    void soundEngine.playCompleteChord();
    setAlarmToast(`Teacher khata alarm set for ${khataAlarmTime} (Web Audio bell active).`);
    window.setTimeout(() => setAlarmToast(null), 3500);
  };

  const runFeeOcr = async (imageBase64?: string, mimeType?: string) => {
    if (!imageBase64 && !feeNoteText.trim()) {
      setFeeError('Please upload a fee register photo or paste tuition payment notes.');
      return;
    }
    setFeeError(null);
    setFeeOcrLoading(true);
    try {
      const resp = await fetch('/api/teacher/parse-fees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: imageBase64 || '',
          mimeType: mimeType || 'image/png',
          rawNote: feeNoteText.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setFeeError(data?.error || 'Could not parse tuition fee ledger.');
        return;
      }
      const entries = Array.isArray(data?.entries) ? data.entries : [];
      if (entries.length === 0) {
        setFeeError('No clear student payment rows detected. Try clearer text or image.');
        return;
      }
      entries.forEach((entry: Partial<FeeRecord>) => {
        const paid = Number(entry.amountPaid) || 0;
        const due = Number(entry.dueAmount) || 0;
        const status: FeeRecord['status'] =
          entry.status === 'Paid' || entry.status === 'Partial' || entry.status === 'Due'
            ? entry.status
            : due <= 0
              ? 'Paid'
              : paid > 0
                ? 'Partial'
                : 'Due';
        onAddFeeRecord({
          studentName: String(entry.studentName || 'Student'),
          rollNumber: String(entry.rollNumber || '—'),
          month: String(entry.month || manualMonth),
          amountPaid: paid,
          dueAmount: due,
          paidDate: String(entry.paidDate || manualPaidDate),
          status,
        });
      });
      setFeeNoteText('');
      void soundEngine.playCompleteChord();
    } catch {
      setFeeError('Network error while reading fee ledger.');
    } finally {
      setFeeOcrLoading(false);
    }
  };

  const handleFeeFileChange = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      const commaIdx = url.indexOf(',');
      const base64 = commaIdx >= 0 ? url.slice(commaIdx + 1) : '';
      void runFeeOcr(base64, file.type || 'image/png');
    };
    reader.readAsDataURL(file);
  };

  const handleAddManualFee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) return;
    const paid = Math.max(0, Number(manualPaid) || 0);
    const due = Math.max(0, Number(manualDue) || 0);
    const status: FeeRecord['status'] =
      due === 0 ? 'Paid' : paid > 0 ? 'Partial' : 'Due';
    onAddFeeRecord({
      studentName: manualName.trim(),
      rollNumber: manualRoll.trim() || '—',
      month: manualMonth.trim() || 'Current Month',
      amountPaid: paid,
      dueAmount: due,
      paidDate: manualPaidDate,
      status,
    });
    setManualName('');
    setManualRoll('');
    void soundEngine.playSelectTick(true);
  };

  const handleExportFeesCsv = () => {
    const headers = ['Roll', 'Student Name', 'Month', 'Paid (BDT)', 'Due (BDT)', 'Paid Date', 'Status'];
    const rows = feeRecords.map((f) => [
      f.rollNumber,
      `"${f.studentName.replace(/"/g, '""')}"`,
      `"${f.month.replace(/"/g, '""')}"`,
      f.amountPaid,
      f.dueAmount,
      f.paidDate,
      f.status,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `openexam-fee-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddLessonSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonTopic.trim()) return;
    onAddLessonPlan({
      date: lessonDate,
      classLevel: lessonClass,
      subject: lessonSubject,
      topic: lessonTopic.trim(),
      done: false,
    });
    setLessonTopic('');
    void soundEngine.playSelectTick(true);
  };

  const generateSlidesFor = async (cls: string, subj: string, topic: string) => {
    setSlideError(null);
    setSlideLoading(true);
    try {
      const resp = await fetch('/api/teacher/generate-presentation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classLevel: cls,
          subject: subj,
          topic,
          languageName: langMeta.name,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setSlideError(data?.error || 'Could not generate presentation slides.');
        return;
      }
      setDeck({
        deckTitle: data?.deckTitle || `${subj} — ${topic}`,
        slides: Array.isArray(data?.slides) ? data.slides : [],
      });
      setPresenterIdx(0);
      void soundEngine.playCompleteChord();
    } catch {
      setSlideError('Network error while generating presentation.');
    } finally {
      setSlideLoading(false);
    }
  };

  const activeSlide = deck?.slides[presenterIdx];

  return (
    <div className="space-y-6">
      {/* SECTION A: PENDING KHATAS TRACKER + GRADING ALARMS */}
      <ScrollReveal3D direction="left" distancePx={68}>
        <div className="oe-win">
          <div className="oe-win-bar justify-between flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
              01 · {t.scriptsPending} ({totalPendingKhatas})
            </span>
            <div className="flex items-center gap-2">
              <input
                type="time"
                aria-label="Khata grading alarm time"
                value={khataAlarmTime}
                onChange={(e) => setKhataAlarmTime(e.target.value)}
                className="oe-input px-2.5 py-1 text-xs font-mono"
              />
              <button
                type="button"
                onClick={handleCreateKhataAlarm}
                className="oe-btn-coral px-3 py-1 text-[11px] inline-flex items-center gap-1 cursor-pointer"
              >
                <AlarmClock className="w-3 h-3" />
                <span>Set Khata Alarm</span>
              </button>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            {alarmToast && (
              <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{alarmToast}</span>
              </div>
            )}

            <form
              onSubmit={handleAddBatchSubmit}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end text-xs"
            >
              <label className="sm:col-span-4 block">
                <span className="font-semibold text-[var(--oe-muted)]">Subject / Exam Batch</span>
                <input
                  type="text"
                  value={batchSubject}
                  onChange={(e) => setBatchSubject(e.target.value)}
                  className="mt-1 oe-input w-full px-3 py-2 text-sm"
                />
              </label>
              <label className="sm:col-span-3 block">
                <span className="font-semibold text-[var(--oe-muted)]">Class</span>
                <input
                  type="text"
                  value={batchClass}
                  onChange={(e) => setBatchClass(e.target.value)}
                  className="mt-1 oe-input w-full px-3 py-2 text-sm"
                />
              </label>
              <label className="sm:col-span-2 block">
                <span className="font-semibold text-[var(--oe-muted)]">Khatas Left</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={batchCount}
                  onChange={(e) => setBatchCount(Number(e.target.value) || 1)}
                  className="mt-1 oe-input w-full px-3 py-2 text-sm font-mono tabular-nums"
                />
              </label>
              <label className="sm:col-span-2 block">
                <span className="font-semibold text-[var(--oe-muted)]">Return Date</span>
                <input
                  type="date"
                  value={batchDue}
                  onChange={(e) => setBatchDue(e.target.value)}
                  className="mt-1 oe-input w-full px-2.5 py-2 text-xs font-mono"
                />
              </label>
              <button
                type="submit"
                className="sm:col-span-1 oe-btn-sun py-2.5 px-3 text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {pendingBatches.map((b) => (
                <div
                  key={b.id}
                  className="oe-subcard p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-mono text-[var(--oe-cyan)] font-bold">
                        {b.classLevel} · Due {b.dueDate}
                      </p>
                      <h3 className="font-display font-bold text-sm text-[var(--oe-ink)] truncate">
                        {b.subject}
                      </h3>
                    </div>
                    <button
                      type="button"
                      aria-label="Remove khata batch"
                      onClick={() => onDeleteBatch(b.id)}
                      className="p-1 text-[var(--oe-muted)] hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-extrabold text-2xl tabular-nums text-[var(--oe-ink)]">
                      {b.countLeft}{' '}
                      <span className="text-xs font-normal text-[var(--oe-muted)]">left</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateBatchCount(b.id, -5)}
                        className="oe-btn-ink px-2.5 py-1 text-[11px] font-mono cursor-pointer"
                      >
                        -5
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateBatchCount(b.id, -1)}
                        className="oe-btn-ink p-1.5 cursor-pointer"
                        aria-label="Mark 1 khata checked"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateBatchCount(b.id, 1)}
                        className="oe-btn-ink p-1.5 cursor-pointer"
                        aria-label="Add 1 khata"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </ScrollReveal3D>

      {/* SECTION B: TUITION & SCHOOL FEE LEDGER OCR ("কে বেতন দিছে, কবে দিছে, কত বাকি") */}
      <ScrollReveal3D direction="right" distancePx={68} delayMs={40}>
        <div className="oe-win">
          <div className="oe-win-bar deep justify-between flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
              02 · Tuition & School Fee Ledger OCR (বেতন ও ফি হিসাব)
            </span>
            <button
              type="button"
              onClick={handleExportFeesCsv}
              className="oe-btn-ink px-3 py-1 text-[11px] inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>Export Fee CSV</span>
            </button>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            {/* Summary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: 'Total Collected', value: `৳${feeSummary.collected}`, tone: 'text-emerald-600 dark:text-emerald-300' },
                { label: 'Total Due', value: `৳${feeSummary.due}`, tone: 'text-rose-600 dark:text-rose-300' },
                { label: 'Students Paid', value: feeSummary.paidCount, tone: 'text-[var(--oe-cyan)]' },
                { label: 'Pending / Partial', value: feeSummary.dueCount, tone: 'text-amber-600 dark:text-amber-300' },
              ].map((stat) => (
                <div key={stat.label} className="oe-subcard p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--oe-muted)]">
                    {stat.label}
                  </p>
                  <p className={`mt-1 font-display font-extrabold text-2xl tabular-nums ${stat.tone}`}>
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            {/* AI Register Photo / Quick Text OCR */}
            <div className="rounded-2xl border border-dashed border-[var(--oe-cyan)]/55 bg-[var(--oe-cyan)]/5 p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-display font-bold text-sm text-[var(--oe-ink)]">
                    Snap Fee Register Photo or Paste Rough Payment Notes
                  </p>
                  <p className="text-xs text-[var(--oe-muted)]">
                    AI reads names, roll numbers, paid amounts, remaining dues & payment dates into the table below.
                  </p>
                </div>
                <input
                  ref={feeFileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFeeFileChange(f);
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={feeOcrLoading}
                  onClick={() => feeFileRef.current?.click()}
                  className="oe-btn-sun px-4 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {feeOcrLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                  <span>Scan Fee Register Photo</span>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={feeNoteText}
                  onChange={(e) => setFeeNoteText(e.target.value)}
                  placeholder='Example: "Nusrat Roll 101 paid 1500 Dec 10; Arafat Roll 102 paid 1000, 500 due; Sami Roll 104 due 1500"'
                  className="oe-input flex-1 px-3.5 py-2 text-xs sm:text-sm"
                />
                <button
                  type="button"
                  disabled={feeOcrLoading}
                  onClick={() => void runFeeOcr()}
                  className="oe-btn-ink px-4 py-2 text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
                  <span>{feeOcrLoading ? 'Extracting...' : 'Extract with AI'}</span>
                </button>
              </div>
              {feeError && (
                <p className="text-xs text-rose-600 dark:text-rose-300 font-medium">{feeError}</p>
              )}
            </div>

            {/* Manual Fee Row Entry */}
            <form
              onSubmit={handleAddManualFee}
              className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end text-xs"
            >
              <label className="col-span-2 sm:col-span-3 block">
                <span className="font-semibold text-[var(--oe-muted)]">Student Name</span>
                <input
                  type="text"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="Student full name"
                  className="mt-1 oe-input w-full px-3 py-2 text-xs"
                />
              </label>
              <label className="sm:col-span-1 block">
                <span className="font-semibold text-[var(--oe-muted)]">Roll</span>
                <input
                  type="text"
                  value={manualRoll}
                  onChange={(e) => setManualRoll(e.target.value)}
                  placeholder="105"
                  className="mt-1 oe-input w-full px-2.5 py-2 text-xs font-mono"
                />
              </label>
              <label className="sm:col-span-2 block">
                <span className="font-semibold text-[var(--oe-muted)]">Month</span>
                <input
                  type="text"
                  value={manualMonth}
                  onChange={(e) => setManualMonth(e.target.value)}
                  className="mt-1 oe-input w-full px-2.5 py-2 text-xs"
                />
              </label>
              <label className="sm:col-span-2 block">
                <span className="font-semibold text-[var(--oe-muted)]">Paid (৳)</span>
                <input
                  type="number"
                  value={manualPaid}
                  onChange={(e) => setManualPaid(e.target.value)}
                  className="mt-1 oe-input w-full px-2.5 py-2 text-xs font-mono tabular-nums"
                />
              </label>
              <label className="sm:col-span-1 block">
                <span className="font-semibold text-[var(--oe-muted)]">Due (৳)</span>
                <input
                  type="number"
                  value={manualDue}
                  onChange={(e) => setManualDue(e.target.value)}
                  className="mt-1 oe-input w-full px-2.5 py-2 text-xs font-mono tabular-nums"
                />
              </label>
              <label className="sm:col-span-2 block">
                <span className="font-semibold text-[var(--oe-muted)]">Date</span>
                <input
                  type="date"
                  value={manualPaidDate}
                  onChange={(e) => setManualPaidDate(e.target.value)}
                  className="mt-1 oe-input w-full px-2 py-2 text-xs font-mono"
                />
              </label>
              <button
                type="submit"
                className="col-span-2 sm:col-span-1 oe-btn-ink py-2 px-3 text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>

            {/* Filter & Fee Table */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {(['All', 'Paid', 'Partial', 'Due'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setFeeStatusFilter(st)}
                    className={`px-3 py-1 rounded-full text-xs font-display font-bold border cursor-pointer ${
                      feeStatusFilter === st
                        ? 'bg-[var(--oe-cyan)] text-white border-transparent'
                        : 'border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto -mx-2 px-2 sm:mx-0 sm:px-0">
                <table className="w-full min-w-[620px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--oe-line)] text-[var(--oe-muted)] uppercase tracking-wider">
                      <th className="py-2 pr-3">Roll</th>
                      <th className="py-2 pr-3">Student</th>
                      <th className="py-2 pr-3">Month</th>
                      <th className="py-2 pr-3">Paid</th>
                      <th className="py-2 pr-3">Due</th>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--oe-line)]">
                    {visibleFees.map((f) => (
                      <tr key={f.id} className="text-[var(--oe-ink)]">
                        <td className="py-2.5 pr-3 font-mono font-bold text-[var(--oe-cyan)] tabular-nums">
                          {f.rollNumber}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold">{f.studentName}</td>
                        <td className="py-2.5 pr-3 text-[var(--oe-muted)]">{f.month}</td>
                        <td className="py-2.5 pr-3 font-mono tabular-nums text-emerald-600 dark:text-emerald-300 font-bold">
                          ৳{f.amountPaid}
                        </td>
                        <td className="py-2.5 pr-3 font-mono tabular-nums text-rose-600 dark:text-rose-300 font-bold">
                          ৳{f.dueAmount}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[var(--oe-muted)]">
                          {f.paidDate}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              f.status === 'Paid'
                                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-200'
                                : f.status === 'Partial'
                                  ? 'bg-amber-500/20 text-amber-700 dark:text-amber-200'
                                  : 'bg-rose-500/20 text-rose-700 dark:text-rose-200'
                            }`}
                          >
                            {f.status}
                          </span>
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          {f.status !== 'Paid' && (
                            <button
                              type="button"
                              onClick={() => onToggleFeePaid(f.id)}
                              className="mr-2 px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-200 text-[10px] font-bold cursor-pointer"
                            >
                              Mark Paid
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label="Delete fee row"
                            onClick={() => onDeleteFeeRecord(f.id)}
                            className="p-1 text-[var(--oe-muted)] hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </ScrollReveal3D>

      {/* SECTION C: TEACHING SCHEDULE ("কবে কী পড়াতে হবে") + AI CLASSROOM PRESENTATION BUILDER */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ScrollReveal3D direction="left" distancePx={64} delayMs={50} className="lg:col-span-5">
          <div className="oe-win h-full">
            <div className="oe-win-bar moss">
              <Calendar className="w-3.5 h-3.5" />
              <span>03 · Teaching Syllabus Log (কবে কী পড়াবেন)</span>
            </div>
            <div className="p-5 space-y-4">
              <form onSubmit={handleAddLessonSubmit} className="space-y-2.5 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={lessonDate}
                    onChange={(e) => setLessonDate(e.target.value)}
                    className="oe-input px-2.5 py-2 font-mono"
                  />
                  <input
                    type="text"
                    value={lessonClass}
                    onChange={(e) => setLessonClass(e.target.value)}
                    placeholder="Class"
                    className="oe-input px-2.5 py-2"
                  />
                </div>
                <input
                  type="text"
                  value={lessonSubject}
                  onChange={(e) => setLessonSubject(e.target.value)}
                  placeholder="Subject"
                  className="oe-input w-full px-3 py-2"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={lessonTopic}
                    onChange={(e) => setLessonTopic(e.target.value)}
                    placeholder="Topic to cover in class..."
                    className="oe-input flex-1 px-3 py-2"
                  />
                  <button
                    type="submit"
                    className="oe-btn-sun px-4 py-2 text-xs cursor-pointer shrink-0"
                  >
                    + Plan
                  </button>
                </div>
              </form>

              <div className="space-y-2.5 max-h-80 overflow-y-auto">
                {lessonPlans.map((lp) => (
                  <div key={lp.id} className="oe-subcard p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleLessonDone(lp.id)}
                        className="text-left flex items-start gap-2 cursor-pointer"
                      >
                        <span
                          className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                            lp.done
                              ? 'bg-emerald-500 border-emerald-500 text-white'
                              : 'border-[var(--oe-line)]'
                          }`}
                        >
                          {lp.done && <Check className="w-3 h-3" />}
                        </span>
                        <div>
                          <p className="text-[11px] font-mono text-[var(--oe-cyan)]">
                            {lp.date} · {lp.classLevel} · {lp.subject}
                          </p>
                          <p
                            className={`text-xs font-display font-bold ${
                              lp.done
                                ? 'line-through text-[var(--oe-muted)]'
                                : 'text-[var(--oe-ink)]'
                            }`}
                          >
                            {lp.topic}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        aria-label="Delete lesson item"
                        onClick={() => onDeleteLessonPlan(lp.id)}
                        className="p-1 text-[var(--oe-muted)] hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSlideClass(lp.classLevel);
                        setSlideSubject(lp.subject);
                        setSlideTopic(lp.topic);
                        void generateSlidesFor(lp.classLevel, lp.subject, lp.topic);
                      }}
                      className="text-[11px] font-display font-bold text-[var(--oe-violet)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Presentation className="w-3 h-3" />
                      <span>Build AI Lecture Slides for This Topic →</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </ScrollReveal3D>

        {/* SECTION D: AI LECTURE & PRESENTATION SLIDE DECK BUILDER */}
        <ScrollReveal3D direction="right" distancePx={64} delayMs={90} className="lg:col-span-7">
          <div className="oe-win h-full">
            <div className="oe-win-bar navy justify-between flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5">
                <Presentation className="w-3.5 h-3.5 text-[var(--oe-violet)]" />
                04 · {t.buildSlides} ({langMeta.nativeName})
              </span>
              {deck && deck.slides.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPresenterIdx(0);
                    setPresenterOpen(true);
                  }}
                  className="oe-btn-coral px-3 py-1 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>Present Fullscreen</span>
                </button>
              )}
            </div>

            <div className="p-5 space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void generateSlidesFor(slideClass, slideSubject, slideTopic);
                }}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs items-end"
              >
                <label className="sm:col-span-3 block">
                  <span className="font-semibold text-[var(--oe-muted)]">Class</span>
                  <input
                    type="text"
                    value={slideClass}
                    onChange={(e) => setSlideClass(e.target.value)}
                    className="mt-1 oe-input w-full px-3 py-2"
                  />
                </label>
                <label className="sm:col-span-3 block">
                  <span className="font-semibold text-[var(--oe-muted)]">Subject</span>
                  <input
                    type="text"
                    value={slideSubject}
                    onChange={(e) => setSlideSubject(e.target.value)}
                    className="mt-1 oe-input w-full px-3 py-2"
                  />
                </label>
                <label className="sm:col-span-4 block">
                  <span className="font-semibold text-[var(--oe-muted)]">Lesson Topic</span>
                  <input
                    type="text"
                    value={slideTopic}
                    onChange={(e) => setSlideTopic(e.target.value)}
                    className="mt-1 oe-input w-full px-3 py-2"
                  />
                </label>
                <button
                  type="submit"
                  disabled={slideLoading}
                  className="sm:col-span-2 oe-btn-sun py-2.5 px-3 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {slideLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{slideLoading ? 'Building...' : 'Build Deck'}</span>
                </button>
              </form>

              {slideError && (
                <p className="text-xs text-rose-600 dark:text-rose-300">{slideError}</p>
              )}

              {deck && deck.slides.length > 0 ? (
                <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-extrabold text-base text-[var(--oe-ink)]">
                      {deck.deckTitle}
                    </h3>
                    <span className="text-[11px] font-mono text-[var(--oe-muted)]">
                      {deck.slides.length} Slides
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {deck.slides.map((s, idx) => (
                      <div key={s.slideNumber || idx} className="oe-subcard p-3.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-[var(--oe-cyan)]">
                            Slide {s.slideNumber || idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setPresenterIdx(idx);
                              setPresenterOpen(true);
                            }}
                            className="text-[11px] font-semibold text-[var(--oe-violet)] hover:underline cursor-pointer"
                          >
                            Present →
                          </button>
                        </div>
                        <p className="font-display font-bold text-sm text-[var(--oe-ink)]">
                          {s.title}
                        </p>
                        <ul className="space-y-1 text-[var(--oe-muted)]">
                          {s.bullets.map((b, bi) => (
                            <li key={bi}>• {b}</li>
                          ))}
                        </ul>
                        {s.boardVisualHint && (
                          <p className="text-[11px] text-[var(--oe-cyan)] font-medium">
                            Board Diagram: {s.boardVisualHint}
                          </p>
                        )}
                        {s.classQuestion && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300">
                            Ask Class: {s.classQuestion}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="oe-subcard p-8 text-center space-y-2">
                  <BookOpen className="w-7 h-7 mx-auto text-[var(--oe-violet)]" />
                  <p className="font-display font-bold text-sm text-[var(--oe-ink)]">
                    Generate Classroom Slides in One Click
                  </p>
                  <p className="text-xs text-[var(--oe-muted)] max-w-md mx-auto">
                    Includes board diagram hints, classroom check questions, and speaker notes ready for projection in {langMeta.nativeName}.
                  </p>
                </div>
              )}
            </div>
          </div>
        </ScrollReveal3D>
      </div>

      {/* FULLSCREEN INTERACTIVE SLIDE PRESENTER MODAL */}
      {presenterOpen && deck && activeSlide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={deck.deckTitle}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-lg flex items-center justify-center p-4"
        >
          <div className="oe-win-static w-full max-w-4xl bg-[var(--oe-bg-elevated)] p-6 sm:p-10 space-y-6">
            <div className="flex items-center justify-between gap-4 border-b border-[var(--oe-line)] pb-4">
              <div>
                <p className="text-xs font-mono uppercase tracking-widest text-[var(--oe-cyan)]">
                  {deck.deckTitle} · Slide {presenterIdx + 1} / {deck.slides.length}
                </p>
                <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[var(--oe-ink)] mt-1">
                  {activeSlide.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close slide presenter"
                onClick={() => setPresenterOpen(false)}
                className="p-2 rounded-full border border-[var(--oe-line)] text-[var(--oe-ink)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-7 space-y-3">
                <ul className="space-y-3 text-base sm:text-lg text-[var(--oe-ink)]">
                  {activeSlide.bullets.map((b, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="mt-2 w-2 h-2 rounded-full bg-[var(--oe-cyan)] shrink-0" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="md:col-span-5 space-y-3 text-xs">
                {activeSlide.boardVisualHint && (
                  <div className="oe-subcard p-4 space-y-1">
                    <p className="font-display font-bold uppercase tracking-wider text-[var(--oe-cyan)]">
                      Whiteboard Visual
                    </p>
                    <p className="text-sm text-[var(--oe-ink)]">{activeSlide.boardVisualHint}</p>
                  </div>
                )}
                {activeSlide.classQuestion && (
                  <div className="oe-subcard p-4 space-y-1">
                    <p className="font-display font-bold uppercase tracking-wider text-[var(--oe-violet)]">
                      Ask the Class
                    </p>
                    <p className="text-sm text-[var(--oe-ink)]">{activeSlide.classQuestion}</p>
                  </div>
                )}
                {activeSlide.speakerNote && (
                  <div className="oe-subcard p-4 space-y-1">
                    <p className="font-display font-bold uppercase tracking-wider text-[var(--oe-muted)]">
                      Teacher Speaker Note
                    </p>
                    <p className="text-xs text-[var(--oe-muted)] leading-relaxed">
                      {activeSlide.speakerNote}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-[var(--oe-line)]">
              <button
                type="button"
                disabled={presenterIdx === 0}
                onClick={() => setPresenterIdx((i) => Math.max(0, i - 1))}
                className="oe-btn-ink px-4 py-2 text-xs inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous Slide</span>
              </button>
              <span className="text-xs font-mono text-[var(--oe-muted)]">
                Use ← / → Arrow Keys
              </span>
              <button
                type="button"
                disabled={presenterIdx >= deck.slides.length - 1}
                onClick={() => setPresenterIdx((i) => Math.min(deck.slides.length - 1, i + 1))}
                className="oe-btn-sun px-4 py-2 text-xs inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <span>Next Slide</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
