import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock,
  AlertCircle,
  Bell,
  BookOpen,
  BookOpenCheck,
  Calendar as CalendarIcon,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Flame,
  Loader2,
  MessageSquareHeart,
  PlayCircle,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import { getLanguageMeta, getTranslations } from '../data/languages';
import { ScrollReveal3D } from './ScrollReveal3D';
import { ScrollTextReveal } from './ScrollTextReveal';
import { soundEngine } from '../utils/soundEngine';
import { YouTubeChapterPanel } from './YouTubeChapterPanel';
import type {
  ExamEvent,
  HomeworkItem,
  MoodLevel,
  SmartClassNote,
  StudyAlarm,
  StudyTask,
  SyllabusPlanSummary,
  UILanguage,
} from '../types/workspace';

interface StudyPlannerProps {
  language: UILanguage;
  classLevel: string;
  tasks: StudyTask[];
  exams: ExamEvent[];
  latestMood: MoodLevel;
  syllabusSummary: SyllabusPlanSummary | null;
  smartNotes: SmartClassNote[];
  homework: HomeworkItem[];
  alarms: StudyAlarm[];
  onSaveSyllabusSummary: (summary: SyllabusPlanSummary) => void;
  onAddSmartNote: (note: SmartClassNote) => void;
  onDeleteSmartNote: (id: string) => void;
  onAddHomework: (hw: Omit<HomeworkItem, 'id'>) => void;
  onToggleHomework: (id: string) => void;
  onDeleteHomework: (id: string) => void;
  onAddAlarm: (alarm: Omit<StudyAlarm, 'id'>) => void;
  onToggleAlarm: (id: string) => void;
  onDeleteAlarm: (id: string) => void;
  onAddTask: (task: Omit<StudyTask, 'id'>) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onRescheduleMissed: () => void;
  onAddExam: (exam: Omit<ExamEvent, 'id'>) => void;
  onOpenFocusWithSubject: (subject: string) => void;
  externalToolTabHint?: { tab: 'syllabus' | 'notes' | 'alarms' | 'schedule' | 'youtube'; key: number } | null;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const MISSED_REASON_CHIPS = [
  'Too much school homework today',
  'Felt tired or had a headache',
  'Got stuck on a tough Math / Physics chapter',
  'Family errand or class coaching took longer',
];

function readImageAsBase64(
  file: File
): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      if (comma === -1) {
        reject(new Error('Could not read image file.'));
        return;
      }
      resolve({
        base64: result.slice(comma + 1),
        mimeType: file.type || 'image/png',
        previewUrl: result,
      });
    };
    reader.onerror = () => reject(new Error('Failed to load file.'));
    reader.readAsDataURL(file);
  });
}

export const StudyPlanner: React.FC<StudyPlannerProps> = ({
  language,
  classLevel,
  tasks,
  exams,
  latestMood,
  syllabusSummary,
  smartNotes,
  homework,
  alarms,
  onSaveSyllabusSummary,
  onAddSmartNote,
  onDeleteSmartNote,
  onAddHomework,
  onToggleHomework,
  onDeleteHomework,
  onAddAlarm,
  onToggleAlarm,
  onDeleteAlarm,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onRescheduleMissed,
  onAddExam,
  onOpenFocusWithSubject,
  externalToolTabHint,
}) => {
  const langMeta = getLanguageMeta(language);
  const t = getTranslations(language);
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [activeToolTab, setActiveToolTab] = useState<'syllabus' | 'notes' | 'alarms' | 'schedule' | 'youtube'>('syllabus');
  const [ytHint, setYtHint] = useState<{ subject: string; chapter: string } | null>(null);

  useEffect(() => {
    if (externalToolTabHint?.tab) {
      setActiveToolTab(externalToolTabHint.tab);
    }
  }, [externalToolTabHint]);

  const openYouTubeForChapter = (subj: string, chap: string) => {
    setYtHint({ subject: subj, chapter: chap });
    setActiveToolTab('youtube');
  };

  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  // Syllabus & Routine AI Strategist state
  const [examTerm, setExamTerm] = useState<SyllabusPlanSummary['term']>('Half-Yearly');
  const [syllabusText, setSyllabusText] = useState('');
  const [routineText, setRoutineText] = useState('');
  const [syllabusImg, setSyllabusImg] = useState<{ base64: string; mimeType: string; previewUrl: string; name: string } | null>(null);
  const [routineImg, setRoutineImg] = useState<{ base64: string; mimeType: string; previewUrl: string; name: string } | null>(null);
  const [syllabusLoading, setSyllabusLoading] = useState(false);
  const [syllabusError, setSyllabusError] = useState<string | null>(null);
  const [suggestedDailyTasks, setSuggestedDailyTasks] = useState<
    Array<{ title: string; subject: string; timeSlot: string; minutes: number }>
  >([]);
  const syllabusInputRef = useRef<HTMLInputElement | null>(null);
  const routineInputRef = useRef<HTMLInputElement | null>(null);

  // Missed-Day Coach Modal
  const [showMissedCoach, setShowMissedCoach] = useState(false);
  const [missedReason, setMissedReason] = useState('');
  const [missedLoading, setMissedLoading] = useState(false);
  const [missedError, setMissedError] = useState<string | null>(null);
  const [coachReply, setCoachReply] = useState<{
    coachMessage: string;
    rescheduledBlocks: Array<{ dayOffset: number; subject: string; title: string; timeSlot: string; minutes: number }>;
  } | null>(null);

  // Class Khata Photo -> Smart Notes
  const [noteSubject, setNoteSubject] = useState('Physics (পদার্থবিজ্ঞান)');
  const [noteExtraText, setNoteExtraText] = useState('');
  const [noteImg, setNoteImg] = useState<{ base64: string; mimeType: string; previewUrl: string; name: string } | null>(null);
  const [noteLoading, setNoteLoading] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const noteInputRef = useRef<HTMLInputElement | null>(null);

  // Homework & Alarms drafts
  const [hwTitle, setHwTitle] = useState('');
  const [hwSubject, setHwSubject] = useState('General Math');
  const [hwDue, setHwDue] = useState(todayIso);
  const [alarmLabel, setAlarmLabel] = useState('Morning Wake-Up & Revision');
  const [alarmTime, setAlarmTime] = useState('06:00');
  const [alarmKind, setAlarmKind] = useState<StudyAlarm['kind']>('wakeup');

  // Quick Task Form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskSubject, setTaskSubject] = useState('Physics (পদার্থবিজ্ঞান)');
  const [taskSlot, setTaskSlot] = useState('4:00 – 4:40');
  const [taskMinutes, setTaskMinutes] = useState(40);
  const [taskTag, setTaskTag] = useState<StudyTask['tag']>('Focus');

  // Exam Form
  const [showExamForm, setShowExamForm] = useState(false);
  const [examSubject, setExamSubject] = useState('Physics (পদার্থবিজ্ঞান)');
  const [examTitle, setExamTitle] = useState('');
  const [examDate, setExamDate] = useState(todayIso);

  // Adaptive Study Time-Budget Builder
  const [hoursBudget, setHoursBudget] = useState<1 | 2 | 3>(2);
  const [rescueLoading, setRescueLoading] = useState(false);
  const [rescueNotice, setRescueNotice] = useState<string | null>(null);
  const [rescueBlocks, setRescueBlocks] = useState<
    Array<{ timeSlot: string; title: string; tag: string; minutes: number }>
  >([]);

  const monthDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ iso: string | null; day: number | null }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ iso: null, day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ iso, day: d });
    }
    return cells;
  }, [calendarMonth]);

  const tasksForSelectedDay = useMemo(
    () => tasks.filter((t) => t.scheduledDate === selectedDate),
    [tasks, selectedDate]
  );

  const missedTasks = useMemo(
    () =>
      tasks.filter((t) => t.status === 'missed' || (t.status === 'pending' && t.scheduledDate < todayIso)),
    [tasks, todayIso]
  );

  // Syllabus & Routine AI Handler
  const handleAnalyzeSyllabus = async (e: React.FormEvent) => {
    e.preventDefault();
    setSyllabusError(null);
    setSyllabusLoading(true);
    try {
      const res = await fetch('/api/student/analyze-syllabus-routine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examTerm,
          classLevel,
          syllabusText,
          routineText,
          syllabusImageBase64: syllabusImg?.base64 || '',
          syllabusMimeType: syllabusImg?.mimeType || 'image/png',
          routineImageBase64: routineImg?.base64 || '',
          routineMimeType: routineImg?.mimeType || 'image/png',
          languageName: langMeta.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not analyze syllabus & routine.');

      const summary: SyllabusPlanSummary = {
        term: examTerm,
        todayTargetSummary: data.todayTargetSummary || 'Focused revision set ready.',
        subjects: Array.isArray(data.subjects) ? data.subjects : [],
        updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      };
      onSaveSyllabusSummary(summary);
      setSuggestedDailyTasks(Array.isArray(data.dailyTasks) ? data.dailyTasks : []);
      void soundEngine.playCompleteChord();
    } catch (err) {
      setSyllabusError(err instanceof Error ? err.message : 'Syllabus analysis failed.');
    } finally {
      setSyllabusLoading(false);
    }
  };

  const handleImportSyllabusPlan = () => {
    if (!syllabusSummary) return;
    syllabusSummary.subjects.forEach((s) => {
      if (s.subject) {
        onAddExam({
          subject: s.subject,
          title: `${syllabusSummary.term}: ${s.subject}`,
          examDate: /^\d{4}-\d{2}-\d{2}$/.test(s.examDate) ? s.examDate : todayIso,
          readinessPct: 60,
          syllabusTopics: s.chapters || [],
        });
      }
    });
    suggestedDailyTasks.forEach((dt) => {
      onAddTask({
        title: dt.title || 'Syllabus study block',
        subject: dt.subject || 'Core Study',
        scheduledDate: todayIso,
        timeSlot: dt.timeSlot || '5:00 – 5:40',
        minutes: Number(dt.minutes) || 40,
        tag: 'Focus',
        status: 'pending',
        priority: 'high',
      });
    });
    setSuggestedDailyTasks([]);
    setActiveToolTab('schedule');
  };

  // Missed-Day Coach Handler
  const handleAskMissedCoach = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!missedReason.trim()) return;
    setMissedError(null);
    setMissedLoading(true);
    try {
      const res = await fetch('/api/student/recover-missed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: missedReason.trim(),
          missedTasks: missedTasks.map((t) => `${t.subject}: ${t.title}`),
          languageName: langMeta.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not contact Adaptive Coach.');
      setCoachReply(data);
    } catch {
      const targetTasks = missedTasks.slice(0, 3);
      setCoachReply({
        coachMessage: `Totally understandable ("${missedReason.trim()}"). Zero guilt — I split your missed work into two light, achievable blocks across Tomorrow and Day +2 so you catch up calmly.`,
        rescheduledBlocks:
          targetTasks.length > 0
            ? targetTasks.map((mt, idx) => ({
                dayOffset: idx === 0 ? 1 : 2,
                subject: mt.subject,
                title: `Gentle catch-up: ${mt.title}`,
                timeSlot: idx === 0 ? '4:30 – 5:00' : '5:15 – 5:45',
                minutes: Math.min(30, mt.minutes || 30),
              }))
            : [
                {
                  dayOffset: 1,
                  subject: 'Core Revision',
                  title: '25-min calm formula & class note recap',
                  timeSlot: '5:00 – 5:25',
                  minutes: 25,
                },
                {
                  dayOffset: 2,
                  subject: 'Practice Set',
                  title: '10 quick MCQs to rebuild momentum',
                  timeSlot: '5:30 – 5:55',
                  minutes: 25,
                },
              ],
      });
    } finally {
      setMissedLoading(false);
    }
  };

  const handleApplyCoachSchedule = () => {
    onRescheduleMissed();
    if (coachReply?.rescheduledBlocks?.length) {
      coachReply.rescheduledBlocks.forEach((b) => {
        const d = new Date();
        d.setDate(d.getDate() + Math.max(1, Number(b.dayOffset) || 1));
        onAddTask({
          title: b.title,
          subject: b.subject || 'Recovery Block',
          scheduledDate: d.toISOString().slice(0, 10),
          timeSlot: b.timeSlot || '5:00 – 5:35',
          minutes: Number(b.minutes) || 35,
          tag: 'Review',
          status: 'pending',
          priority: 'high',
        });
      });
    }
    setShowMissedCoach(false);
    setCoachReply(null);
    setMissedReason('');
  };

  // Class Khata -> Smart Notes Handler
  const handleConvertKhataToNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    setNoteError(null);
    setNoteLoading(true);
    try {
      const res = await fetch('/api/student/khata-to-notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: noteImg?.base64 || '',
          mimeType: noteImg?.mimeType || 'image/png',
          subject: noteSubject,
          extraText: noteExtraText,
          languageName: langMeta.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not convert class note.');
      onAddSmartNote({
        id: `sn-${Date.now()}`,
        subject: noteSubject,
        title: data.title || `${noteSubject} Smart Note`,
        summaryBullets: data.summaryBullets || [],
        keyFormulasOrTerms: data.keyFormulasOrTerms || [],
        homeworkTasks: data.homeworkTasks || [],
        examSuggestions: data.examSuggestions || [],
        createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      });
      setNoteImg(null);
      setNoteExtraText('');
      void soundEngine.playCompleteChord();
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : 'Class note conversion failed.');
    } finally {
      setNoteLoading(false);
    }
  };

  // Homework & Alarm Handlers
  const handleCreateHomework = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hwTitle.trim()) return;
    onAddHomework({
      subject: hwSubject.trim() || 'General',
      title: hwTitle.trim(),
      dueDate: hwDue,
      done: false,
    });
    setHwTitle('');
  };

  const handleCreateAlarm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!alarmLabel.trim()) return;
    onAddAlarm({
      label: alarmLabel.trim(),
      time24: alarmTime,
      kind: alarmKind,
      enabled: true,
    });
    void soundEngine.playSelectTick(true);
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    onAddTask({
      title: taskTitle.trim(),
      subject: taskSubject.trim() || 'General Study',
      scheduledDate: selectedDate,
      timeSlot: taskSlot,
      minutes: taskMinutes,
      tag: taskTag,
      status: 'pending',
      priority: 'medium',
    });
    setTaskTitle('');
  };

  const handleCreateExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examTitle.trim()) return;
    onAddExam({
      subject: examSubject,
      title: examTitle.trim(),
      examDate,
      readinessPct: 68,
      syllabusTopics: ['Core Concepts', 'Past Paper Practice'],
    });
    setExamTitle('');
    setShowExamForm(false);
  };

  const handleGenerateRescue = async () => {
    setRescueLoading(true);
    setRescueNotice(null);
    const nextExam = exams[0];
    const daysLeft = nextExam
      ? Math.max(1, Math.ceil((new Date(nextExam.examDate).getTime() - Date.now()) / 86400000))
      : 5;

    try {
      const res = await fetch('/api/ai/rescue-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: nextExam?.subject || taskSubject,
          hoursAvailable: hoursBudget,
          daysUntilExam: daysLeft,
          weakTopics: nextExam?.syllabusTopics || ['Unit conversions', 'Board short questions'],
          mood: latestMood,
          languageName: langMeta.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI service unavailable');
      if (Array.isArray(data.blocks) && data.blocks.length > 0) {
        setRescueBlocks(data.blocks);
      } else {
        throw new Error('Empty schedule returned');
      }
    } catch (err) {
      setRescueNotice(
        err instanceof Error ? `${err.message} — built structured study blocks below.` : 'Showing structured blocks.'
      );
      const localBlocks =
        hoursBudget === 1
          ? [
              { timeSlot: '4:00 – 4:30', title: `${nextExam?.subject || taskSubject}: Priority concept recap`, tag: 'Focus', minutes: 30 },
              { timeSlot: '4:35 – 5:00', title: '8 targeted board MCQs + mistake check', tag: 'Practice', minutes: 25 },
            ]
          : hoursBudget === 2
            ? [
                { timeSlot: '4:00 – 4:45', title: `${nextExam?.subject || taskSubject}: Core formulas & derivations`, tag: 'Focus', minutes: 45 },
                { timeSlot: '4:50 – 5:05', title: 'Screen-free water & stretch break', tag: 'Rest', minutes: 15 },
                { timeSlot: '5:05 – 5:45', title: '15 timed board MCQs & ক/খ/গ/ঘ outline', tag: 'Practice', minutes: 40 },
              ]
            : [
                { timeSlot: '4:00 – 4:50', title: `${nextExam?.subject || taskSubject}: Deep syllabus sprint`, tag: 'Focus', minutes: 50 },
                { timeSlot: '4:55 – 5:10', title: '1-min breathing & hydration break', tag: 'Rest', minutes: 15 },
                { timeSlot: '5:10 – 6:00', title: '20 timed exam questions + Mistake Mirror', tag: 'Practice', minutes: 50 },
                { timeSlot: '6:10 – 6:55', title: 'Class notes & pre-exam suggestions recap', tag: 'Review', minutes: 45 },
              ];
      setRescueBlocks(localBlocks);
    } finally {
      setRescueLoading(false);
    }
  };

  const applyRescueBlocksToDay = () => {
    rescueBlocks.forEach((b) => {
      const normalizedTag: StudyTask['tag'] =
        b.tag === 'Rest' || b.tag === 'Practice' || b.tag === 'Review' || b.tag === 'Plan'
          ? b.tag
          : 'Focus';
      onAddTask({
        title: b.title,
        subject: exams[0]?.subject || taskSubject,
        scheduledDate: selectedDate,
        timeSlot: b.timeSlot,
        minutes: Number(b.minutes) || 30,
        tag: normalizedTag,
        status: 'pending',
        priority: 'high',
      });
    });
    setRescueBlocks([]);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header + Missed Day Coach Trigger */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
      <ScrollReveal3D direction="left" distancePx={56}>
        <div>
          <ScrollTextReveal
            as="p"
            text={t.plannerEyebrow}
            direction="left"
            staggerMs={26}
            className="font-display text-xs font-bold tracking-[0.18em] uppercase text-[var(--oe-cyan)]"
          />
          <ScrollTextReveal
            as="h1"
            text={t.plannerTitle}
            direction="split"
            staggerMs={40}
            className="mt-1 font-display font-extrabold text-2xl sm:text-4xl tracking-tight text-[var(--oe-ink)]"
          />
        </div>
      </ScrollReveal3D>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowMissedCoach((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-200 text-xs font-display font-bold hover:bg-rose-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquareHeart className="w-4 h-4" />
            <span>
              {t.missedCoachBtn}
              {missedTasks.length > 0 ? ` (${missedTasks.length})` : ''}
            </span>
          </button>
        </div>
      </div>

      {/* Sub-Navigation Pills (Horizontal Touch Strip on Phones · Wrap on Tablets/Desktop) */}
      <div className="flex overflow-x-auto no-scrollbar sm:flex-wrap gap-2 pb-1 -mx-1 px-1">
        {(
          [
            { id: 'syllabus', label: t.plannerTabSyllabus, icon: BookOpen },
            { id: 'notes', label: `${t.plannerTabNotes} (${smartNotes.length})`, icon: Camera },
            { id: 'alarms', label: `${t.plannerTabAlarms} (${alarms.filter((a) => a.enabled).length})`, icon: AlarmClock },
            { id: 'schedule', label: t.plannerTabSchedule, icon: CalendarIcon },
            { id: 'youtube', label: '5. YT Classes & Suggestions', icon: PlayCircle },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeToolTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveToolTab(tab.id)}
              className={`min-h-[40px] inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-display font-bold border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#05091E] border-transparent shadow-sm'
                  : 'border-[var(--oe-line)] bg-[var(--oe-surface-strong)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Adaptive Missed-Day Coach Drawer */}
      {showMissedCoach && (
        <ScrollReveal3D direction="down" distancePx={58}>
          <div className="oe-win-static p-5 sm:p-6 space-y-4 border-rose-500/40">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
                Why couldn’t you finish today’s study?
              </h2>
              <p className="text-xs text-[var(--oe-muted)] mt-0.5">
                Tell OpenExam AI what got in the way — it will adapt calmly and shift missed chapters onto upcoming days.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowMissedCoach(false)}
              className="text-xs font-semibold text-[var(--oe-muted)] hover:text-[var(--oe-ink)] cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {MISSED_REASON_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setMissedReason(chip)}
                className="text-xs px-3 py-1.5 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-surface-strong)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)] cursor-pointer"
              >
                {chip}
              </button>
            ))}
          </div>

          <form onSubmit={handleAskMissedCoach} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              required
              value={missedReason}
              onChange={(e) => setMissedReason(e.target.value)}
              placeholder="Write what happened today (e.g. had extra coaching & felt exhausted)..."
              className="oe-input flex-1 px-3.5 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={missedLoading}
              className="oe-btn-coral px-5 py-2.5 text-xs inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              {missedLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              <span>{missedLoading ? 'Rescheduling...' : 'Adapt & Cover Missed Study'}</span>
            </button>
          </form>

          {missedError && (
            <p className="text-xs text-rose-600 dark:text-rose-300">{missedError}</p>
          )}

          {coachReply && (
            <div className="oe-subcard p-4 space-y-3">
              <p className="text-sm font-medium text-[var(--oe-ink)]">{coachReply.coachMessage}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {coachReply.rescheduledBlocks.map((blk, idx) => (
                  <div key={idx} className="p-3 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-surface-strong)]">
                    <p className="text-[11px] font-mono text-[var(--oe-cyan)]">
                      +{blk.dayOffset}d · {blk.timeSlot} · {blk.minutes}m
                    </p>
                    <p className="font-display font-bold text-xs text-[var(--oe-ink)] mt-0.5">
                      {blk.subject}: {blk.title}
                    </p>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={handleApplyCoachSchedule}
                className="oe-btn-sun px-4 py-2 text-xs cursor-pointer"
              >
                Apply Rescheduled Blocks to Calendar
              </button>
            </div>
          )}
          </div>
        </ScrollReveal3D>
      )}

      {/* ==================== TAB 1: SYLLABUS & EXAM ROUTINE PHOTO AI ==================== */}
      {activeToolTab === 'syllabus' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <ScrollReveal3D direction="left" distancePx={68} className="lg:col-span-6">
            <form onSubmit={handleAnalyzeSyllabus} className="h-full oe-win-static p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--oe-line)] pb-3">
              <div>
                <h2 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
                  Upload Syllabus & Exam Routine
                </h2>
                <p className="text-xs text-[var(--oe-muted)]">
                  Half-Yearly / Annual / Pre-Test photo or text → today’s targets & exam suggestions
                </p>
              </div>
              <select
                aria-label="Exam Term"
                value={examTerm}
                onChange={(e) => setExamTerm(e.target.value as SyllabusPlanSummary['term'])}
                className="oe-input px-3 py-1.5 text-xs font-bold"
              >
                <option value="Half-Yearly">Half-Yearly (অর্ধবার্ষিক)</option>
                <option value="Annual">Annual (বার্ষিক)</option>
                <option value="Pre-Test / Board">Pre-Test / Board</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="oe-subcard p-3.5 space-y-2">
                <p className="text-xs font-bold text-[var(--oe-ink)]">1. Syllabus Photo</p>
                <input
                  ref={syllabusInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const data = await readImageAsBase64(file);
                    setSyllabusImg({ ...data, name: file.name });
                  }}
                />
                <button
                  type="button"
                  onClick={() => syllabusInputRef.current?.click()}
                  className="oe-btn-ink w-full py-2 px-3 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
                  <span className="truncate">{syllabusImg ? syllabusImg.name : 'Choose Syllabus Photo'}</span>
                </button>
                {syllabusImg && (
                  <img src={syllabusImg.previewUrl} alt="Syllabus preview" className="max-h-24 rounded-lg mx-auto object-contain" />
                )}
              </div>

              <div className="oe-subcard p-3.5 space-y-2">
                <p className="text-xs font-bold text-[var(--oe-ink)]">2. Exam Routine Photo</p>
                <input
                  ref={routineInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const data = await readImageAsBase64(file);
                    setRoutineImg({ ...data, name: file.name });
                  }}
                />
                <button
                  type="button"
                  onClick={() => routineInputRef.current?.click()}
                  className="oe-btn-ink w-full py-2 px-3 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CalendarIcon className="w-3.5 h-3.5 text-[var(--oe-violet)]" />
                  <span className="truncate">{routineImg ? routineImg.name : 'Choose Routine Photo'}</span>
                </button>
                {routineImg && (
                  <img src={routineImg.previewUrl} alt="Routine preview" className="max-h-24 rounded-lg mx-auto object-contain" />
                )}
              </div>
            </div>

            <textarea
              rows={2}
              value={syllabusText}
              onChange={(e) => setSyllabusText(e.target.value)}
              placeholder="Optional: Paste chapters/syllabus topics (e.g. Physics Ch 2-5, Chemistry Ch 3-6, Math Trig)..."
              className="oe-input w-full px-3.5 py-2.5 text-xs resize-y"
            />
            <textarea
              rows={2}
              value={routineText}
              onChange={(e) => setRoutineText(e.target.value)}
              placeholder="Optional: Paste exam dates (e.g. Physics 2026-12-18, Math 2026-12-21)..."
              className="oe-input w-full px-3.5 py-2.5 text-xs resize-y"
            />

            <button
              type="submit"
              disabled={syllabusLoading}
              className="oe-btn-sun w-full py-3 text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {syllabusLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>
                {syllabusLoading ? 'Reading Syllabus & Building Pre-Exam Plan...' : 'Analyze Syllabus & Tell Me What to Study Today'}
              </span>
            </button>

            {syllabusError && (
              <p className="text-xs text-rose-600 dark:text-rose-300 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{syllabusError}</span>
              </p>
            )}
            </form>
          </ScrollReveal3D>

          {/* AI Output: Today's Target + Subject Pre-Exam Suggestions */}
          <ScrollReveal3D direction="right" delayMs={60} distancePx={68} className="lg:col-span-6">
            <div className="h-full oe-win-static p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--oe-line)] pb-3">
              <div>
                <h2 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
                  Today’s AI Target & Pre-Exam Suggestions
                </h2>
                <p className="text-xs text-[var(--oe-muted)]">
                  {syllabusSummary ? `${syllabusSummary.term} · Updated ${syllabusSummary.updatedAt}` : 'Upload a syllabus photo or paste topics on the left'}
                </p>
              </div>
              {syllabusSummary && (
                <button
                  type="button"
                  onClick={handleImportSyllabusPlan}
                  className="oe-btn-coral px-3.5 py-2 text-xs whitespace-nowrap cursor-pointer"
                >
                  + Import to Calendar
                </button>
              )}
            </div>

            {syllabusSummary ? (
              <div className="space-y-4 max-h-[500px] overflow-y-auto pr-1">
                <div className="p-4 rounded-2xl border border-[#0284C7]/40 bg-[#0284C7]/10">
                  <p className="text-[11px] font-display font-bold uppercase tracking-wider text-[var(--oe-cyan)]">
                    What to Study Today
                  </p>
                  <p className="text-sm font-semibold text-[var(--oe-ink)] mt-1 leading-relaxed">
                    {syllabusSummary.todayTargetSummary}
                  </p>
                </div>

                {syllabusSummary.subjects.map((sub, i) => (
                  <div key={i} className="oe-subcard p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-extrabold text-sm text-[var(--oe-ink)]">
                        {sub.subject}
                      </h3>
                      <span className="font-mono text-xs font-bold text-[var(--oe-coral)]">
                        {sub.examDate || 'Upcoming'}
                      </span>
                    </div>
                    {sub.chapters?.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-mono text-[var(--oe-muted)]">
                          Tap any chapter for best YouTube classes & suggestions:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {sub.chapters.map((ch) => (
                            <button
                              key={ch}
                              type="button"
                              onClick={() => openYouTubeForChapter(sub.subject, ch)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-semibold border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-200 hover:bg-rose-500 hover:text-white transition-colors cursor-pointer"
                            >
                              <PlayCircle className="w-3 h-3 shrink-0" />
                              <span>{ch}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {sub.importantSuggestions?.length > 0 && (
                      <div className="pt-1 space-y-1">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--oe-violet)]">
                          Pre-Exam High-Priority Suggestions
                        </p>
                        <ul className="space-y-1 text-xs text-[var(--oe-ink)]">
                          {sub.importantSuggestions.map((sg, idx) => (
                            <li key={idx}>• {sg}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="oe-subcard p-8 text-center space-y-2">
                <FileText className="w-8 h-8 text-[var(--oe-cyan)] mx-auto" />
                <p className="font-display font-bold text-sm text-[var(--oe-ink)]">
                  No syllabus analyzed yet
                </p>
                <p className="text-xs text-[var(--oe-muted)]">
                  Snap a photo of your Half-Yearly or Annual syllabus & routine to automatically get daily targets and pre-exam suggestions.
                </p>
              </div>
            )}
            </div>
          </ScrollReveal3D>
        </div>
      )}

      {/* ==================== TAB 2: CLASS KHATA PHOTO -> SMART NOTES ==================== */}
      {activeToolTab === 'notes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <ScrollReveal3D direction="left" distancePx={68} className="lg:col-span-5">
            <form onSubmit={handleConvertKhataToNotes} className="h-full oe-win-static p-5 sm:p-6 space-y-4">
            <h2 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
              Class Khata / Board Photo → Smart Notes
            </h2>
            <p className="text-xs text-[var(--oe-muted)]">
              Snap what your teacher wrote on the whiteboard or in your notebook today. AI creates clean revision notes, detects homework, and highlights exam suggestions.
            </p>

            <input
              type="text"
              value={noteSubject}
              onChange={(e) => setNoteSubject(e.target.value)}
              placeholder="Subject (e.g. Physics Ch. 4)"
              className="oe-input w-full px-3.5 py-2.5 text-sm"
            />

            <div className="oe-subcard p-4 text-center space-y-2">
              <input
                ref={noteInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const data = await readImageAsBase64(file);
                  setNoteImg({ ...data, name: file.name });
                }}
              />
              <button
                type="button"
                onClick={() => noteInputRef.current?.click()}
                className="oe-btn-ink px-4 py-2 text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                <Camera className="w-4 h-4 text-[var(--oe-cyan)]" />
                <span>{noteImg ? noteImg.name : 'Upload Class Khata / Board Photo'}</span>
              </button>
              {noteImg && (
                <img src={noteImg.previewUrl} alt="Class note preview" className="max-h-40 mx-auto rounded-xl object-contain" />
              )}
            </div>

            <textarea
              rows={3}
              value={noteExtraText}
              onChange={(e) => setNoteExtraText(e.target.value)}
              placeholder="Optional: Type extra points or homework sir gave in class..."
              className="oe-input w-full px-3.5 py-2.5 text-xs resize-y"
            />

            <button
              type="submit"
              disabled={noteLoading}
              className="oe-btn-sun w-full py-3 text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {noteLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{noteLoading ? 'Generating Smart Notes...' : 'Generate Smart Notes & Exam Suggestions'}</span>
            </button>

            {noteError && <p className="text-xs text-rose-600 dark:text-rose-300">{noteError}</p>}
            </form>
          </ScrollReveal3D>

          <div className="lg:col-span-7 space-y-4">
            {smartNotes.length === 0 ? (
              <ScrollReveal3D direction="right" delayMs={50} distancePx={68}>
                <div className="oe-win-static p-8 text-center space-y-2">
                  <BookOpenCheck className="w-8 h-8 text-[var(--oe-violet)] mx-auto" />
                  <p className="font-display font-bold text-sm text-[var(--oe-ink)]">
                    Your Smart Notes & Exam Suggestions Library
                  </p>
                  <p className="text-xs text-[var(--oe-muted)]">
                    Every class photo you scan is saved here with key formulas, detected homework, and likely exam questions.
                  </p>
                </div>
              </ScrollReveal3D>
            ) : (
              smartNotes.map((note, noteIdx) => (
                <ScrollReveal3D
                  key={note.id}
                  direction={(['right', 'down', 'up', 'left'] as const)[noteIdx % 4]}
                  delayMs={Math.min(180, noteIdx * 45)}
                  distancePx={64}
                >
                  <div className="oe-win-static p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-mono text-[var(--oe-cyan)]">
                        {note.subject} · {note.createdAt}
                      </p>
                      <h3 className="font-display font-extrabold text-base text-[var(--oe-ink)]">
                        {note.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openYouTubeForChapter(note.subject, note.title)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-500/15 border border-rose-500/35 text-rose-600 dark:text-rose-200 hover:bg-rose-500 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        <PlayCircle className="w-3 h-3" />
                        <span>YT Class</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSmartNote(note.id)}
                        className="p-1.5 rounded-lg text-[var(--oe-muted)] hover:text-rose-500 cursor-pointer"
                        aria-label="Delete note"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {note.summaryBullets.length > 0 && (
                    <ul className="space-y-1 text-xs text-[var(--oe-ink)]">
                      {note.summaryBullets.map((b, idx) => (
                        <li key={idx}>• {b}</li>
                      ))}
                    </ul>
                  )}

                  {note.keyFormulasOrTerms.length > 0 && (
                    <div className="oe-subcard p-3 text-xs">
                      <p className="font-bold text-[var(--oe-violet)] mb-1">Key Formulas & Terms</p>
                      <p className="text-[var(--oe-ink)]">{note.keyFormulasOrTerms.join(' · ')}</p>
                    </div>
                  )}

                  {note.examSuggestions.length > 0 && (
                    <div className="p-3 rounded-xl border border-[#0284C7]/35 bg-[#0284C7]/10 text-xs space-y-1">
                      <p className="font-bold text-[var(--oe-cyan)]">Pre-Exam Important Suggestions</p>
                      {note.examSuggestions.map((s, idx) => (
                        <p key={idx} className="text-[var(--oe-ink)]">★ {s}</p>
                      ))}
                    </div>
                  )}

                  {note.homeworkTasks.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--oe-line)]">
                      <span className="text-xs text-[var(--oe-muted)]">
                        Detected Homework: {note.homeworkTasks.join('; ')}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          note.homeworkTasks.forEach((ht) =>
                            onAddHomework({ subject: note.subject, title: ht, dueDate: todayIso, done: false })
                          )
                        }
                        className="oe-btn-ink px-3 py-1.5 text-xs cursor-pointer"
                      >
                        + Add to Homework List
                      </button>
                    </div>
                  )}
                  </div>
                </ScrollReveal3D>
              ))
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 3: HOMEWORK TRACKER + MORNING/SCHOOL ALARMS ==================== */}
      {activeToolTab === 'alarms' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Homework Reminders */}
          <ScrollReveal3D direction="left" distancePx={68} className="lg:col-span-6">
            <div className="h-full oe-win-static p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--oe-line)] pb-3">
              <div className="flex items-center gap-2">
                <BookOpenCheck className="w-5 h-5 text-[var(--oe-cyan)]" />
                <h2 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
                  School Homework Reminders
                </h2>
              </div>
              <span className="font-mono text-xs text-[var(--oe-muted)] tabular-nums">
                {homework.filter((h) => !h.done).length} pending
              </span>
            </div>

            <form onSubmit={handleCreateHomework} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                required
                value={hwTitle}
                onChange={(e) => setHwTitle(e.target.value)}
                placeholder="Homework task (e.g. Solve Ex 3.1 Q 1–6)..."
                className="oe-input sm:col-span-6 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={hwSubject}
                onChange={(e) => setHwSubject(e.target.value)}
                placeholder="Subject"
                className="oe-input sm:col-span-3 px-3 py-2 text-xs"
              />
              <input
                type="date"
                value={hwDue}
                onChange={(e) => setHwDue(e.target.value)}
                className="oe-input sm:col-span-3 px-2.5 py-2 text-xs font-mono"
              />
              <button type="submit" className="oe-btn-sun sm:col-span-12 py-2.5 text-xs cursor-pointer">
                + Save Homework Reminder
              </button>
            </form>

            <div className="space-y-2 max-h-80 overflow-y-auto">
              {homework.map((hw) => (
                <div
                  key={hw.id}
                  className={`oe-subcard p-3.5 flex items-center justify-between gap-3 ${
                    hw.done ? 'opacity-60' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onToggleHomework(hw.id)}
                    className="flex items-start gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
                  >
                    <CheckCircle2
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        hw.done ? 'text-emerald-500' : 'text-[var(--oe-muted)]'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className={`text-sm font-bold text-[var(--oe-ink)] ${hw.done ? 'line-through' : ''}`}>
                        {hw.title}
                      </p>
                      <p className="text-[11px] font-mono text-[var(--oe-muted)]">
                        {hw.subject} · Due {hw.dueDate}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteHomework(hw.id)}
                    className="p-1.5 text-[var(--oe-muted)] hover:text-rose-500 cursor-pointer"
                    aria-label="Delete homework"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            </div>
          </ScrollReveal3D>

          {/* Real Ringing Web Audio Alarms (Morning Wake-Up, School Prep, Study) */}
          <ScrollReveal3D direction="right" delayMs={60} distancePx={68} className="lg:col-span-6">
            <div className="h-full oe-win-static p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--oe-line)] pb-3">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-[var(--oe-violet)]" />
                <h2 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
                  Morning Wake-up, School & Study Alarms
                </h2>
              </div>
              <button
                type="button"
                onClick={() => void soundEngine.playAlarmBell()}
                className="oe-btn-ink px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
                <span>Test Chime</span>
              </button>
            </div>

            <form onSubmit={handleCreateAlarm} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                required
                value={alarmLabel}
                onChange={(e) => setAlarmLabel(e.target.value)}
                placeholder="Alarm label (e.g. Morning Wake-Up)"
                className="oe-input sm:col-span-5 px-3 py-2 text-xs"
              />
              <input
                type="time"
                value={alarmTime}
                onChange={(e) => setAlarmTime(e.target.value)}
                className="oe-input sm:col-span-3 px-2.5 py-2 text-xs font-mono"
              />
              <select
                value={alarmKind}
                onChange={(e) => setAlarmKind(e.target.value as StudyAlarm['kind'])}
                className="oe-input sm:col-span-4 px-2.5 py-2 text-xs"
              >
                <option value="wakeup">Morning Wake-up</option>
                <option value="school">School Prep</option>
                <option value="study">Evening Study</option>
                <option value="teacher-khata">Teacher Khata Alert</option>
              </select>
              <button type="submit" className="oe-btn-sun sm:col-span-12 py-2.5 text-xs cursor-pointer">
                + Add Real Ringing Alarm
              </button>
            </form>

            <div className="space-y-2 max-h-80 overflow-y-auto">
              {alarms.map((al) => (
                <div key={al.id} className="oe-subcard p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-mono font-extrabold text-lg tabular-nums text-[var(--oe-ink)]">
                      {al.time24}
                    </p>
                    <p className="text-xs font-semibold text-[var(--oe-muted)]">
                      {al.label} · {al.kind}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleAlarm(al.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        al.enabled
                          ? 'bg-[#0284C7] text-white border-transparent'
                          : 'border-[var(--oe-line)] text-[var(--oe-muted)]'
                      }`}
                    >
                      {al.enabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAlarm(al.id)}
                      className="p-1.5 text-[var(--oe-muted)] hover:text-rose-500 cursor-pointer"
                      aria-label="Delete alarm"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            </div>
          </ScrollReveal3D>
        </div>
      )}

      {/* ==================== TAB 4: ADAPTIVE DAY BUILDER, COUNTDOWNS & CALENDAR ==================== */}
      {activeToolTab === 'schedule' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Realistic Day Builder */}
            <ScrollReveal3D direction="left" distancePx={68} className="lg:col-span-7">
              <div className="h-full oe-win-static">
              <div className="oe-win-bar">
                <span>Smart Study Rescue · Realistic Day Builder</span>
              </div>
              <div className="p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-extrabold text-[var(--oe-ink)]">
                      How much time do you have today?
                    </h2>
                    <p className="text-xs sm:text-sm text-[var(--oe-muted)] mt-0.5">
                      Shapes blocks around your mood ({latestMood}) and closest exam.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {([1, 2, 3] as const).map((hr) => (
                      <button
                        key={hr}
                        type="button"
                        onClick={() => setHoursBudget(hr)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-display font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          hoursBudget === hr
                            ? 'bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#05091E] border-transparent'
                            : 'border-[var(--oe-line)] bg-[var(--oe-surface-strong)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)]'
                        }`}
                      >
                        {hr} {hr === 1 ? 'hour' : 'hours'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleGenerateRescue}
                    disabled={rescueLoading}
                    className="oe-btn-ink inline-flex items-center gap-2 px-5 py-2.5 text-sm disabled:opacity-60 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-[var(--oe-cyan)]" />
                    <span>
                      {rescueLoading
                        ? 'Building study schedule...'
                        : `Generate ${hoursBudget}h Study Plan`}
                    </span>
                  </button>

                  {rescueBlocks.length > 0 && (
                    <button
                      type="button"
                      onClick={applyRescueBlocksToDay}
                      className="oe-btn-sun inline-flex items-center gap-1.5 px-4 py-2.5 text-xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add All to {selectedDate}</span>
                    </button>
                  )}
                </div>

                {rescueNotice && (
                  <p className="text-xs text-[var(--oe-muted)] flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{rescueNotice}</span>
                  </p>
                )}

                {rescueBlocks.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {rescueBlocks.map((blk, i) => (
                      <div
                        key={`${blk.timeSlot}-${i}`}
                        className="oe-subcard p-3.5 flex items-start justify-between gap-3"
                      >
                        <div>
                          <span className="font-mono text-[11px] font-semibold text-[var(--oe-muted)] tabular-nums">
                            {blk.timeSlot} · {blk.minutes}m
                          </span>
                          <p className="text-sm font-display font-bold mt-0.5 text-[var(--oe-ink)]">
                            {blk.title}
                          </p>
                        </div>
                        <span className="text-[11px] font-bold uppercase text-[var(--oe-cyan)] shrink-0">
                          {blk.tag}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              </div>
            </ScrollReveal3D>

            {/* Exam Countdowns */}
            <ScrollReveal3D direction="right" delayMs={60} distancePx={68} className="lg:col-span-5">
              <div className="h-full oe-win-static">
              <div className="oe-win-bar moss flex justify-between">
                <span>Exam Countdowns</span>
                <button
                  type="button"
                  onClick={() => setShowExamForm((v) => !v)}
                  className="text-[11px] underline cursor-pointer"
                >
                  {showExamForm ? 'Close' : '+ Add Exam'}
                </button>
              </div>
              <div className="p-5 sm:p-6 space-y-3.5">
                {showExamForm && (
                  <form onSubmit={handleCreateExam} className="space-y-2.5 pb-3 border-b border-[var(--oe-line)]">
                    <input
                      type="text"
                      required
                      value={examTitle}
                      onChange={(e) => setExamTitle(e.target.value)}
                      placeholder="Exam title (e.g. SSC Physics Model Test)"
                      className="oe-input w-full px-3 py-2 text-sm"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={examSubject}
                        onChange={(e) => setExamSubject(e.target.value)}
                        placeholder="Subject"
                        className="oe-input px-3 py-2 text-sm"
                      />
                      <input
                        type="date"
                        value={examDate}
                        onChange={(e) => setExamDate(e.target.value)}
                        className="oe-input px-3 py-2 text-sm"
                      />
                    </div>
                    <button type="submit" className="oe-btn-sun px-4 py-1.5 text-xs cursor-pointer">
                      Save Exam
                    </button>
                  </form>
                )}

                {exams.map((ex) => {
                  const daysLeft = Math.max(
                    0,
                    Math.ceil((new Date(ex.examDate).getTime() - Date.now()) / 86400000)
                  );
                  return (
                    <div
                      key={ex.id}
                      className="oe-subcard p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--oe-cyan)] truncate">
                          {ex.subject}
                        </p>
                        <p className="font-display font-bold text-sm truncate text-[var(--oe-ink)]">
                          {ex.title}
                        </p>
                        <p className="text-[11px] font-mono text-[var(--oe-muted)] mt-0.5 tabular-nums">
                          {ex.examDate} · Readiness {ex.readinessPct}%
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#0284C7] text-white font-mono text-xs font-bold tabular-nums shrink-0">
                        <Flame className="w-3 h-3" />
                        {daysLeft}d left
                      </span>
                    </div>
                  );
                })}
              </div>
              </div>
            </ScrollReveal3D>
          </div>

          {/* Monthly Interactive Calendar + Selected Date Tasks */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <ScrollReveal3D direction="down" delayMs={40} distancePx={64} className="lg:col-span-5">
              <div className="h-full oe-win-static">
              <div className="oe-win-bar deep justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarIcon className="w-3.5 h-3.5" />
                  {calendarMonth.toLocaleString('en-US', { month: 'long', year: 'numeric' })}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Previous month"
                    onClick={() =>
                      setCalendarMonth(
                        new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1)
                      )
                    }
                    className="p-1 rounded hover:bg-slate-500/15 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next month"
                    onClick={() =>
                      setCalendarMonth(
                        new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1)
                      )
                    }
                    className="p-1 rounded hover:bg-slate-500/15 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-3 sm:p-5">
                <div className="grid grid-cols-7 gap-1 text-center text-[10px] sm:text-[11px] font-mono uppercase text-[var(--oe-muted)] mb-2">
                  {WEEKDAYS.map((w) => (
                    <div key={w}>{w}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                  {monthDays.map((cell, idx) => {
                    if (!cell.iso || !cell.day) {
                      return <div key={`empty-${idx}`} className="h-10 sm:h-11" />;
                    }
                    const dayTasks = tasks.filter((t) => t.scheduledDate === cell.iso);
                    const hasExam = exams.some((e) => e.examDate === cell.iso);
                    const isSelected = cell.iso === selectedDate;
                    const isToday = cell.iso === todayIso;
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        onClick={() => setSelectedDate(cell.iso!)}
                        className={`h-10 sm:h-11 rounded-xl flex flex-col items-center justify-center text-xs font-mono tabular-nums transition-colors relative cursor-pointer ${
                          isSelected
                            ? 'bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#05091E] font-bold shadow-sm'
                            : isToday
                              ? 'border-2 border-[var(--oe-cyan)] bg-[#0284C7]/10 text-[var(--oe-ink)] font-bold'
                              : 'border border-[var(--oe-line)] bg-[var(--oe-surface-strong)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)]'
                        }`}
                      >
                        <span>{cell.day}</span>
                        {(dayTasks.length > 0 || hasExam) && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                              hasExam ? 'bg-amber-400' : isSelected ? 'bg-white dark:bg-[#05091E]' : 'bg-[var(--oe-cyan)]'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
              </div>
            </ScrollReveal3D>

            <ScrollReveal3D direction="up" delayMs={80} distancePx={64} className="lg:col-span-7">
              <div className="h-full oe-win-static">
              <div className="oe-win-bar justify-between">
                <span>Schedule for {selectedDate}</span>
                <span className="font-mono">{tasksForSelectedDay.length} blocks</span>
              </div>

              <div className="p-5 sm:p-6 space-y-5">
                <form onSubmit={handleCreateTask} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <input
                    type="text"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="Next study task (e.g. Solve 10 Chemistry mole questions)"
                    className="oe-input sm:col-span-5 px-3.5 py-2.5 text-sm"
                  />
                  <input
                    type="text"
                    value={taskSubject}
                    onChange={(e) => setTaskSubject(e.target.value)}
                    placeholder="Subject"
                    className="oe-input sm:col-span-3 px-3 py-2.5 text-sm"
                  />
                  <select
                    value={taskTag}
                    onChange={(e) => setTaskTag(e.target.value as StudyTask['tag'])}
                    className="oe-input sm:col-span-2 px-2.5 py-2.5 text-sm"
                  >
                    <option value="Focus">Focus</option>
                    <option value="Practice">Practice</option>
                    <option value="Review">Review</option>
                    <option value="Rest">Rest</option>
                    <option value="Plan">Plan</option>
                  </select>
                  <button
                    type="submit"
                    className="sm:col-span-2 oe-btn-sun py-2.5 px-3 text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </form>

                <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--oe-muted)]">
                  <label className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Slot:</span>
                    <input
                      type="text"
                      value={taskSlot}
                      onChange={(e) => setTaskSlot(e.target.value)}
                      className="oe-input w-28 px-2 py-1 font-mono text-xs"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <span>Duration:</span>
                    <select
                      value={taskMinutes}
                      onChange={(e) => setTaskMinutes(Number(e.target.value))}
                      className="oe-input px-2 py-1 font-mono text-xs"
                    >
                      <option value={20}>20m</option>
                      <option value={30}>30m</option>
                      <option value={40}>40m</option>
                      <option value={60}>60m</option>
                    </select>
                  </label>
                </div>

                {tasksForSelectedDay.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--oe-line)] p-6 text-center text-sm text-[var(--oe-muted)]">
                    No study blocks scheduled for {selectedDate}. Add one above or generate a Smart Study plan.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {tasksForSelectedDay.map((t) => (
                      <div
                        key={t.id}
                        className={`oe-subcard p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 transition-opacity ${
                          t.status === 'completed' ? 'opacity-65' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onToggleTask(t.id)}
                          className="flex items-start gap-3 text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <CheckCircle2
                            className={`w-5 h-5 mt-0.5 shrink-0 ${
                              t.status === 'completed' ? 'text-emerald-500' : 'text-[var(--oe-muted)]'
                            }`}
                          />
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-display font-bold text-[var(--oe-ink)] break-words ${
                                t.status === 'completed' ? 'line-through' : ''
                              }`}
                            >
                              {t.title}
                            </p>
                            <p className="text-xs font-mono text-[var(--oe-muted)] mt-0.5 tabular-nums">
                              {t.timeSlot} · {t.minutes}m · {t.subject}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center justify-end gap-2 shrink-0 pl-8 sm:pl-0">
                          <button
                            type="button"
                            onClick={() => openYouTubeForChapter(t.subject, t.title)}
                            className="min-h-[34px] px-2.5 py-1 rounded-xl text-[11px] font-bold bg-rose-500/15 border border-rose-500/35 text-rose-600 dark:text-rose-200 hover:bg-rose-500 hover:text-white transition-colors inline-flex items-center gap-1 cursor-pointer"
                          >
                            <PlayCircle className="w-3 h-3" />
                            <span>YT Class</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenFocusWithSubject(t.subject)}
                            className="min-h-[34px] px-2.5 py-1 rounded-xl text-[11px] font-bold bg-[#0284C7]/15 border border-[#0284C7]/35 text-[var(--oe-cyan)] hover:bg-[#0284C7] hover:text-white transition-colors cursor-pointer"
                          >
                            Focus
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${t.title}`}
                            onClick={() => onDeleteTask(t.id)}
                            className="p-2 rounded-lg text-[var(--oe-muted)] hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              </div>
            </ScrollReveal3D>
          </div>
        </div>
      )}

      {/* ==================== TAB 5: YOUTUBE BEST CLASSES & CHAPTER SUGGESTIONS ==================== */}
      {activeToolTab === 'youtube' && (
        <YouTubeChapterPanel
          language={language}
          classLevel={classLevel}
          initialSubject={ytHint?.subject}
          initialChapter={ytHint?.chapter}
          syllabusSummary={syllabusSummary}
          exams={exams}
          smartNotes={smartNotes}
          onAddChapterTask={(subj, chap, videoTitle) => {
            onAddTask({
              title: videoTitle
                ? `Watch YT Class: ${chap} (${videoTitle.slice(0, 48)})`
                : `Study YT Class: ${chap}`,
              subject: subj,
              scheduledDate: selectedDate,
              timeSlot: '18:00 – 18:45',
              minutes: 45,
              tag: 'Focus',
              status: 'pending',
              priority: 'high',
            });
          }}
        />
      )}
    </div>
  );
};
