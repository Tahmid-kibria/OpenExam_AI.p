import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ClipboardCopy,
  Clock,
  Download,
  FileText,
  Grid,
  Megaphone,
  MessageSquare,
  Mic,
  Pause,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  Users,
} from 'lucide-react';
import { ScrollReveal3D } from './ScrollReveal3D';
import { getTranslations } from '../data/languages';
import { soundEngine } from '../utils/soundEngine';
import type {
  AttendanceRecord,
  FullKhataGradeResult,
  GradedKhataRecord,
  QuestionBankItem,
  TeacherHomeworkAssign,
  TimetableSlot,
  UILanguage,
  VivaGradeRecord,
} from '../types/workspace';

interface TeacherSuiteProProps {
  language: UILanguage;
  gradedKhatas: GradedKhataRecord[];
  fullKhatas: FullKhataGradeResult[];
  schoolName?: string;
}

type SuiteToolId =
  | 'attendance'
  | 'seating'
  | 'circular'
  | 'merit'
  | 'homework'
  | 'viva'
  | 'qbank'
  | 'ptm'
  | 'timetable'
  | 'bell';

function loadKey<T>(k: string, fb: T): T {
  try {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : fb;
  } catch {
    return fb;
  }
}

const todayIso = () => new Date().toISOString().slice(0, 10);

function getNctbGrade(pct: number): { letter: string; gp: number } {
  if (pct >= 80) return { letter: 'A+', gp: 5.0 };
  if (pct >= 70) return { letter: 'A', gp: 4.0 };
  if (pct >= 60) return { letter: 'A-', gp: 3.5 };
  if (pct >= 50) return { letter: 'B', gp: 3.0 };
  if (pct >= 40) return { letter: 'C', gp: 2.0 };
  if (pct >= 33) return { letter: 'D', gp: 1.0 };
  return { letter: 'F', gp: 0.0 };
}

const INITIAL_ATTENDANCE: AttendanceRecord[] = [
  { id: 'att-1', date: todayIso(), rollNumber: '101', studentName: 'Nusrat Jahan', status: 'Present' },
  { id: 'att-2', date: todayIso(), rollNumber: '102', studentName: 'Arafat Hossain', status: 'Present' },
  { id: 'att-3', date: todayIso(), rollNumber: '103', studentName: 'Tahmid Hasan', status: 'Late' },
  { id: 'att-4', date: todayIso(), rollNumber: '104', studentName: 'Mehedi Islam', status: 'Absent' },
  { id: 'att-5', date: todayIso(), rollNumber: '105', studentName: 'Sadia Afrin', status: 'Present' },
];

const INITIAL_HW: TeacherHomeworkAssign[] = [
  {
    id: 'thw-1',
    classLevel: 'Class 9–10 (SSC)',
    subject: 'Physics (পদার্থবিজ্ঞান)',
    title: 'Solve 5 Projectile & Equation of Motion numericals',
    dueDate: todayIso(),
    submittedRolls: ['101', '102', '105'],
  },
];

const INITIAL_VIVA: VivaGradeRecord[] = [
  { id: 'vv-1', rollNumber: '101', studentName: 'Nusrat Jahan', subject: 'Physics Lab', vivaMarks: 9, practicalMarks: 14, maxMarks: 25, note: 'Clear Vernier caliper zero-error explanation' },
  { id: 'vv-2', rollNumber: '102', studentName: 'Arafat Hossain', subject: 'Physics Lab', vivaMarks: 8, practicalMarks: 12, maxMarks: 25, note: 'Good circuit assembly, revise Ohm graph' },
];

const INITIAL_QBANK: QuestionBankItem[] = [
  {
    id: 'qb-1',
    subject: 'Physics (পদার্থবিজ্ঞান)',
    type: 'MCQ',
    stem: 'একটি বস্তু স্থির অবস্থা থেকে 4 m/s² সুষম ত্বরণে চললে 5 সেকেন্ড পর বেগ কত হবে?',
    answerHint: 'v = u + at = 0 + 4×5 = 20 m/s',
    tags: 'Motion, Ch-2, SSC',
  },
  {
    id: 'qb-2',
    subject: 'General Math (সাধারণ গণিত)',
    type: 'Srijonshil',
    stem: 'উদ্দীপক: tanθ = 3/4 যেখানে θ সূক্ষ্মকোণ। (ক) sinθ নির্ণয় কর (খ) sec²θ - tan²θ প্রমাণ কর।',
    answerHint: 'অতিভুজ = 5, sinθ = 3/5',
    tags: 'Trigonometry, Ch-9',
  },
];

const INITIAL_TIMETABLE: TimetableSlot[] = [
  { id: 'tt-1', day: 'Sun', period: '1st (09:00)', classLevel: 'Class 10', subject: 'Physics', room: 'Room 204' },
  { id: 'tt-2', day: 'Sun', period: '3rd (10:40)', classLevel: 'Class 9', subject: 'General Math', room: 'Room 108' },
  { id: 'tt-3', day: 'Mon', period: '2nd (09:50)', classLevel: 'Class 10', subject: 'Higher Math', room: 'Lab 02' },
];

export const TeacherSuitePro: React.FC<TeacherSuiteProProps> = ({
  language,
  gradedKhatas,
  fullKhatas,
  schoolName = 'RSIC Academy',
}) => {
  const t = getTranslations(language);
  const [tool, setTool] = useState<SuiteToolId>('attendance');
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  // 1. Attendance state
  const [attendance, setAttendance] = useState<AttendanceRecord[]>(() =>
    loadKey('ox-suite-att-v1', INITIAL_ATTENDANCE)
  );
  const [attDate, setAttDate] = useState(todayIso());
  const [newAttRoll, setNewAttRoll] = useState('');
  const [newAttName, setNewAttName] = useState('');

  // 2. Seating Plan state
  const [seatRoom, setSeatRoom] = useState('Hall A · Room 301');
  const [seatRows, setSeatRows] = useState(5);
  const [seatCols, setSeatCols] = useState(4);
  const [seatStartRoll, setSeatStartRoll] = useState(101);
  const [zigzagMode, setZigzagMode] = useState(true);

  // 3. Circular Notice state
  const [circType, setCircType] = useState<'Exam Routine' | 'PTM Invite' | 'Fee Reminder' | 'Holiday'>('Exam Routine');
  const [circClass, setCircClass] = useState('Class 9–10 (SSC)');
  const [circBody, setCircBody] = useState(
    'All students are notified that Half-Yearly Practical & Model Tests begin next Sunday at 09:00 AM. Admit cards and proper school uniform are mandatory.'
  );

  // 5. Homework Tracker state
  const [hwList, setHwList] = useState<TeacherHomeworkAssign[]>(() =>
    loadKey('ox-suite-hw-v1', INITIAL_HW)
  );
  const [newHwTitle, setNewHwTitle] = useState('');
  const [newHwSubj, setNewHwSubj] = useState('Physics (পদার্থবিজ্ঞান)');

  // 6. Viva Grader state
  const [vivaList, setVivaList] = useState<VivaGradeRecord[]>(() =>
    loadKey('ox-suite-viva-v1', INITIAL_VIVA)
  );
  const [newVivaRoll, setNewVivaRoll] = useState('');
  const [newVivaName, setNewVivaName] = useState('');

  // 7. Question Bank state
  const [qBank, setQBank] = useState<QuestionBankItem[]>(() =>
    loadKey('ox-suite-qbank-v1', INITIAL_QBANK)
  );
  const [qbSearch, setQbSearch] = useState('');
  const [qbStem, setQbStem] = useState('');
  const [qbHint, setQbHint] = useState('');
  const [qbType, setQbType] = useState<'MCQ' | 'Srijonshil'>('MCQ');

  // 8. PTM Feedback state
  const [ptmStudent, setPtmStudent] = useState('Nusrat Jahan (Roll 101)');
  const [ptmScore, setPtmScore] = useState(86);
  const [ptmFocusArea, setPtmFocusArea] = useState('Organic equations & numerical unit conversions');

  // 9. Timetable state
  const [timetable, setTimetable] = useState<TimetableSlot[]>(() =>
    loadKey('ox-suite-tt-v1', INITIAL_TIMETABLE)
  );
  const [ttDay, setTtDay] = useState<TimetableSlot['day']>('Tue');
  const [ttPeriod, setTtPeriod] = useState('4th (11:30)');
  const [ttSubj, setTtSubj] = useState('Chemistry');
  const [ttRoom, setTtRoom] = useState('Room 205');

  // 10. Proctoring Exam Bell Clock state
  const [examMinutes, setExamMinutes] = useState(45);
  const [secondsLeft, setSecondsLeft] = useState(45 * 60);
  const [clockRunning, setClockRunning] = useState(false);

  useEffect(() => localStorage.setItem('ox-suite-att-v1', JSON.stringify(attendance)), [attendance]);
  useEffect(() => localStorage.setItem('ox-suite-hw-v1', JSON.stringify(hwList)), [hwList]);
  useEffect(() => localStorage.setItem('ox-suite-viva-v1', JSON.stringify(vivaList)), [vivaList]);
  useEffect(() => localStorage.setItem('ox-suite-qbank-v1', JSON.stringify(qBank)), [qBank]);
  useEffect(() => localStorage.setItem('ox-suite-tt-v1', JSON.stringify(timetable)), [timetable]);

  useEffect(() => {
    if (!clockRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev === 301 || prev === 1) {
          void soundEngine.playAlarmBell();
        }
        if (prev <= 1) {
          setClockRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [clockRunning]);

  const flashCopy = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedMsg(`${label} copied`);
    window.setTimeout(() => setCopiedMsg(null), 2200);
  };

  // Merit analytics combined from gradedKhatas + fullKhatas
  const meritRows = useMemo(() => {
    const merged = [
      ...gradedKhatas.map((g) => ({
        name: g.studentName,
        roll: g.rollNumber,
        subject: g.subject,
        pct: g.percentage,
        scoreText: `${g.finalScore}/${g.totalQuestions}`,
      })),
      ...fullKhatas.map((f) => ({
        name: f.studentName,
        roll: f.rollNumber,
        subject: f.subject,
        pct: f.percentage,
        scoreText: `${f.scoredMarks}/${f.maxMarks}`,
      })),
    ];
    return merged
      .map((r) => ({ ...r, ...getNctbGrade(r.pct) }))
      .sort((a, b) => b.pct - a.pct);
  }, [gradedKhatas, fullKhatas]);

  const toolsMeta: Array<{
    id: SuiteToolId;
    label: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'attendance', label: '1. Attendance', icon: Users },
    { id: 'seating', label: '2. Hall Seating', icon: Grid },
    { id: 'circular', label: '3. Notice Maker', icon: Megaphone },
    { id: 'merit', label: '4. Merit & GPA', icon: Award },
    { id: 'homework', label: '5. Homework Tracker', icon: ClipboardCheck },
    { id: 'viva', label: '6. Viva & Practical', icon: Mic },
    { id: 'qbank', label: '7. Question Vault', icon: BookOpen },
    { id: 'ptm', label: '8. PTM Remarks', icon: MessageSquare },
    { id: 'timetable', label: '9. Class Routine', icon: Calendar },
    { id: 'bell', label: '10. Exam Bell Clock', icon: Bell },
  ];

  const attPresent = attendance.filter((a) => a.status === 'Present').length;
  const attAbsent = attendance.filter((a) => a.status === 'Absent').length;
  const attLate = attendance.filter((a) => a.status === 'Late').length;

  const formattedClock = `${String(Math.floor(secondsLeft / 3600)).padStart(2, '0')}:${String(
    Math.floor((secondsLeft % 3600) / 60)
  ).padStart(2, '0')}:${String(secondsLeft % 60).padStart(2, '0')}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-display font-bold uppercase tracking-wider text-[var(--oe-coral)]">
            {t.teacherSuiteEyebrow}
          </p>
          <h2 className="font-display font-extrabold text-xl sm:text-3xl text-[var(--oe-ink)]">
            {t.teacherSuiteTitle}
          </h2>
        </div>

        {copiedMsg && (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-500">
            <Check className="w-3.5 h-3.5" />
            {copiedMsg}
          </span>
        )}
      </div>

      {/* 10 Feature Selector Grid */}
      <ScrollReveal3D direction="down" distancePx={52}>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {toolsMeta.map((item) => {
          const Icon = item.icon;
          const active = tool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTool(item.id)}
              className={`oe-nav-pill px-3 py-2.5 rounded-xl border text-left text-xs font-display font-bold flex items-center gap-2 cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-[#E11D48] to-[#F59E0B] text-white border-transparent shadow-md'
                  : 'bg-[var(--oe-surface)] border-[var(--oe-line)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
      </ScrollReveal3D>

      {/* 1. ATTENDANCE REGISTER */}
      {tool === 'attendance' && (
        <ScrollReveal3D direction="left" distancePx={64}>
        <div className="oe-win-static p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--oe-line)] pb-3">
            <div>
              <h3 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
                Smart Attendance Register
              </h3>
              <p className="text-xs text-[var(--oe-muted)] tabular-nums">
                Date: {attDate} · Present: {attPresent} · Late: {attLate} · Absent: {attAbsent}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="date"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="oe-input px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const abs = attendance.filter((a) => a.status === 'Absent');
                  const msg =
                    abs.length === 0
                      ? `All students present on ${attDate}.`
                      : `Absentee List (${attDate}): ` +
                        abs.map((a) => `Roll ${a.rollNumber} (${a.studentName})`).join(', ');
                  flashCopy(msg, 'Absentee SMS');
                }}
                className="oe-btn-ink px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ClipboardCopy className="w-3.5 h-3.5" />
                <span>Copy Absentee Alert</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Roll (e.g. 106)"
              value={newAttRoll}
              onChange={(e) => setNewAttRoll(e.target.value)}
              className="oe-input px-3 py-2 text-xs w-full sm:w-28"
            />
            <input
              type="text"
              placeholder="Student full name"
              value={newAttName}
              onChange={(e) => setNewAttName(e.target.value)}
              className="oe-input px-3 py-2 text-xs w-full sm:flex-1 sm:min-w-[160px]"
            />
            <button
              type="button"
              onClick={() => {
                if (!newAttRoll.trim() || !newAttName.trim()) return;
                setAttendance((p) => [
                  ...p,
                  {
                    id: `att-${Date.now()}`,
                    date: attDate,
                    rollNumber: newAttRoll.trim(),
                    studentName: newAttName.trim(),
                    status: 'Present',
                  },
                ]);
                setNewAttRoll('');
                setNewAttName('');
              }}
              className="oe-btn-sun px-4 py-2 text-xs inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Student</span>
            </button>
          </div>

          <div className="divide-y divide-[var(--oe-line)]">
            {attendance.map((row) => (
              <div key={row.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-[var(--oe-cyan)] w-10">#{row.rollNumber}</span>
                  <span className="font-semibold text-[var(--oe-ink)]">{row.studentName}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {(['Present', 'Late', 'Absent'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() =>
                        setAttendance((p) => p.map((a) => (a.id === row.id ? { ...a, status: st } : a)))
                      }
                      className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                        row.status === st
                          ? st === 'Present'
                            ? 'bg-emerald-600 text-white'
                            : st === 'Late'
                              ? 'bg-amber-500 text-white'
                              : 'bg-rose-600 text-white'
                          : 'bg-[var(--oe-subcard)] text-[var(--oe-muted)]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-label="Remove student"
                    onClick={() => setAttendance((p) => p.filter((a) => a.id !== row.id))}
                    className="p-1 text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
        </ScrollReveal3D>
      )}

      {/* 2. EXAM HALL SEATING PLAN */}
      {tool === 'seating' && (
        <ScrollReveal3D direction="right" distancePx={64}>
        <div className="oe-win-static p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--oe-line)] pb-3">
            <h3 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
              Anti-Cheating Exam Hall Seating Plan Generator
            </h3>
            <button
              type="button"
              onClick={() => window.print()}
              className="oe-btn-ink px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Seat Chart</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <label className="col-span-2 sm:col-span-1 block">
              <span className="font-bold text-[var(--oe-muted)]">Room</span>
              <input value={seatRoom} onChange={(e) => setSeatRoom(e.target.value)} className="oe-input mt-1 w-full px-3 py-2" />
            </label>
            <label className="block">
              <span className="font-bold text-[var(--oe-muted)]">Rows</span>
              <input type="number" min={2} max={10} value={seatRows} onChange={(e) => setSeatRows(Math.max(2, Number(e.target.value) || 4))} className="oe-input mt-1 w-full px-3 py-2 font-mono" />
            </label>
            <label className="block">
              <span className="font-bold text-[var(--oe-muted)]">Columns</span>
              <input type="number" min={2} max={8} value={seatCols} onChange={(e) => setSeatCols(Math.max(2, Number(e.target.value) || 4))} className="oe-input mt-1 w-full px-3 py-2 font-mono" />
            </label>
            <label className="block">
              <span className="font-bold text-[var(--oe-muted)]">Start Roll</span>
              <input type="number" value={seatStartRoll} onChange={(e) => setSeatStartRoll(Number(e.target.value) || 101)} className="oe-input mt-1 w-full px-3 py-2 font-mono" />
            </label>
            <label className="flex items-end pb-2 gap-2 font-bold text-[var(--oe-ink)] cursor-pointer">
              <input type="checkbox" checked={zigzagMode} onChange={(e) => setZigzagMode(e.target.checked)} className="w-4 h-4 accent-[#0284C7]" />
              <span>Zigzag Shuffle</span>
            </label>
          </div>

          <div id="oe-printable-report" className="p-4 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-subcard)] space-y-3">
            <p className="text-center font-display font-extrabold text-sm text-[var(--oe-ink)]">
              {schoolName} · {seatRoom} ({seatRows * seatCols} Seats)
            </p>
            <div
              className="grid gap-2"
              style={{ gridTemplateColumns: `repeat(${Math.min(8, Math.max(2, seatCols))}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: seatRows * seatCols }).map((_, idx) => {
                const r = Math.floor(idx / seatCols);
                const c = idx % seatCols;
                const orderedIdx = zigzagMode && r % 2 === 1 ? r * seatCols + (seatCols - 1 - c) : idx;
                const roll = seatStartRoll + orderedIdx;
                return (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)] text-center"
                  >
                    <p className="text-[10px] text-[var(--oe-muted)]">R{r + 1}·C{c + 1}</p>
                    <p className="font-mono font-extrabold text-sm text-[var(--oe-cyan)]">#{roll}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        </ScrollReveal3D>
      )}

      {/* 3. GUARDIAN NOTICE & CIRCULAR STUDIO */}
      {tool === 'circular' && (
        <ScrollReveal3D direction="up" distancePx={64}>
        <div className="oe-win-static p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--oe-line)] pb-3">
            <h3 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
              Official Guardian Notice & Circular Studio
            </h3>
            <button
              type="button"
              onClick={() =>
                flashCopy(
                  `${schoolName} — OFFICIAL NOTICE (${circType})\nTarget: ${circClass}\nDate: ${todayIso()}\n\n${circBody}\n\n— Class Teacher / Examiner`,
                  'Circular Notice'
                )
              }
              className="oe-btn-sun px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ClipboardCopy className="w-3.5 h-3.5" />
              <span>Copy Ready Circular</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {(['Exam Routine', 'PTM Invite', 'Fee Reminder', 'Holiday'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => {
                  setCircType(kind);
                  if (kind === 'PTM Invite') {
                    setCircBody('Dear Guardians, a Parent-Teacher Meeting will be held this Saturday at 10:30 AM to review recent Model Test marksheets and syllabus progress.');
                  } else if (kind === 'Fee Reminder') {
                    setCircBody('Kind reminder to clear pending monthly tuition & exam registration fees before the 10th of the month at the school office.');
                  } else if (kind === 'Holiday') {
                    setCircBody('Classes will remain suspended tomorrow on account of scheduled school observance. Regular study blocks resume the following morning.');
                  }
                }}
                className={`py-2 rounded-xl border font-bold cursor-pointer ${
                  circType === kind ? 'bg-[var(--oe-cyan)] text-white border-transparent' : 'bg-[var(--oe-subcard)] border-[var(--oe-line)] text-[var(--oe-ink)]'
                }`}
              >
                {kind}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="block">
              <span className="font-bold text-[var(--oe-muted)]">Target Class / Batch</span>
              <input value={circClass} onChange={(e) => setCircClass(e.target.value)} className="oe-input mt-1 w-full px-3 py-2" />
            </label>
          </div>

          <textarea
            rows={4}
            value={circBody}
            onChange={(e) => setCircBody(e.target.value)}
            className="oe-input w-full p-3.5 text-sm"
          />
        </div>
        </ScrollReveal3D>
      )}

      {/* 4. MERIT RANK & GPA 5.00 ANALYTICS */}
      {tool === 'merit' && (
        <ScrollReveal3D direction="down" distancePx={64}>
        <div className="oe-win-static p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--oe-line)] pb-3">
            <div>
              <h3 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
                Live Class Merit List & NCTB GPA Calculator
              </h3>
              <p className="text-xs text-[var(--oe-muted)]">
                Automatically synced from your graded MCQ & Srijonshil khatas ({meritRows.length} scripts).
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const csv = [
                  'Rank,Roll,Name,Subject,Score,Percentage,Grade,GPA',
                  ...meritRows.map(
                    (r, idx) =>
                      `${idx + 1},${r.roll},"${r.name}","${r.subject}",${r.scoreText},${r.pct}%,${r.letter},${r.gp.toFixed(2)}`
                  ),
                ].join('\n');
                const blob = new Blob([csv], { type: 'text/csv' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `Class-Merit-List-${todayIso()}.csv`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="oe-btn-sun px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Merit CSV</span>
            </button>
          </div>

          <div className="overflow-x-auto -mx-2 px-2 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[560px] text-xs text-left">
              <thead>
                <tr className="border-b border-[var(--oe-line)] text-[var(--oe-muted)] uppercase">
                  <th className="py-2 pr-3">Merit</th>
                  <th className="py-2 pr-3">Roll</th>
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Subject</th>
                  <th className="py-2 pr-3">Score</th>
                  <th className="py-2 pr-3">Grade / GPA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--oe-line)]">
                {meritRows.map((row, idx) => (
                  <tr key={`${row.roll}-${idx}`}>
                    <td className="py-2.5 pr-3 font-mono font-extrabold text-[var(--oe-cyan)]">#{idx + 1}</td>
                    <td className="py-2.5 pr-3 font-mono">{row.roll}</td>
                    <td className="py-2.5 pr-3 font-bold text-[var(--oe-ink)]">{row.name}</td>
                    <td className="py-2.5 pr-3 text-[var(--oe-muted)]">{row.subject}</td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums">
                      {row.scoreText} ({row.pct}%)
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-bold text-emerald-500">
                      {row.letter} ({row.gp.toFixed(2)})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        </ScrollReveal3D>
      )}

      {/* 5. HOMEWORK SUBMISSION TRACKER */}
      {tool === 'homework' && (
        <ScrollReveal3D direction="left" distancePx={64}>
        <div className="oe-win-static p-5 sm:p-6 space-y-4">
          <h3 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
            Class Homework Assignment & Roll Submission Tracker
          </h3>
          <div className="flex flex-wrap gap-2">
            <input
              placeholder="Subject"
              value={newHwSubj}
              onChange={(e) => setNewHwSubj(e.target.value)}
              className="oe-input px-3 py-2 text-xs w-full sm:w-44"
            />
            <input
              placeholder="Homework task description..."
              value={newHwTitle}
              onChange={(e) => setNewHwTitle(e.target.value)}
              className="oe-input px-3 py-2 text-xs w-full sm:flex-1 sm:min-w-[200px]"
            />
            <button
              type="button"
              onClick={() => {
                if (!newHwTitle.trim()) return;
                setHwList((p) => [
                  {
                    id: `thw-${Date.now()}`,
                    classLevel: 'Class 9–10',
                    subject: newHwSubj,
                    title: newHwTitle.trim(),
                    dueDate: todayIso(),
                    submittedRolls: [],
                  },
                  ...p,
                ]);
                setNewHwTitle('');
              }}
              className="oe-btn-sun px-4 py-2 text-xs cursor-pointer inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Assign</span>
            </button>
          </div>

          <div className="space-y-3">
            {hwList.map((hw) => {
              const rolls = attendance.map((a) => a.rollNumber);
              return (
                <div key={hw.id} className="oe-subcard p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold text-[var(--oe-cyan)]">{hw.subject} · Due {hw.dueDate}</p>
                      <p className="font-display font-bold text-sm text-[var(--oe-ink)]">{hw.title}</p>
                    </div>
                    <span className="font-mono text-xs font-bold text-emerald-500">
                      {hw.submittedRolls.length}/{rolls.length} submitted
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {rolls.map((r) => {
                      const done = hw.submittedRolls.includes(r);
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() =>
                            setHwList((p) =>
                              p.map((x) =>
                                x.id === hw.id
                                  ? {
                                      ...x,
                                      submittedRolls: done
                                        ? x.submittedRolls.filter((sr) => sr !== r)
                                        : [...x.submittedRolls, r],
                                    }
                                  : x
                              )
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold cursor-pointer ${
                            done
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[var(--oe-bg-elevated)] border border-[var(--oe-line)] text-[var(--oe-muted)]'
                          }`}
                        >
                          #{r} {done ? '✓' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        </ScrollReveal3D>
      )}

      {/* 6. ORAL VIVA & PRACTICAL MARKS */}
      {tool === 'viva' && (
        <ScrollReveal3D direction="right" distancePx={64}>
        <div className="oe-win-static p-5 sm:p-6 space-y-4">
          <h3 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
            Oral Viva & Practical Notebook Marks Grader (Out of 25)
          </h3>

          <div className="flex flex-wrap gap-2">
            <input
              placeholder="Roll"
              value={newVivaRoll}
              onChange={(e) => setNewVivaRoll(e.target.value)}
              className="oe-input px-3 py-2 text-xs w-full sm:w-24"
            />
            <input
              placeholder="Student name"
              value={newVivaName}
              onChange={(e) => setNewVivaName(e.target.value)}
              className="oe-input px-3 py-2 text-xs w-full sm:flex-1 sm:min-w-[160px]"
            />
            <button
              type="button"
              onClick={() => {
                if (!newVivaRoll.trim() || !newVivaName.trim()) return;
                setVivaList((p) => [
                  ...p,
                  {
                    id: `vv-${Date.now()}`,
                    rollNumber: newVivaRoll.trim(),
                    studentName: newVivaName.trim(),
                    subject: 'Science Practical',
                    vivaMarks: 8,
                    practicalMarks: 13,
                    maxMarks: 25,
                    note: 'Satisfactory practical record',
                  },
                ]);
                setNewVivaRoll('');
                setNewVivaName('');
              }}
              className="oe-btn-sun px-4 py-2 text-xs cursor-pointer"
            >
              Add Examinee
            </button>
          </div>

          <div className="space-y-2.5">
            {vivaList.map((v) => (
              <div key={v.id} className="oe-subcard p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center text-xs">
                <div className="sm:col-span-4">
                  <p className="font-bold text-[var(--oe-ink)]">#{v.rollNumber} · {v.studentName}</p>
                  <input
                    value={v.note}
                    onChange={(e) =>
                      setVivaList((p) => p.map((x) => (x.id === v.id ? { ...x, note: e.target.value } : x)))
                    }
                    className="oe-input mt-1 w-full px-2.5 py-1 text-[11px]"
                  />
                </div>
                <label className="sm:col-span-3 block">
                  <span className="text-[var(--oe-muted)]">Viva (/10): {v.vivaMarks}</span>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    value={v.vivaMarks}
                    onChange={(e) =>
                      setVivaList((p) => p.map((x) => (x.id === v.id ? { ...x, vivaMarks: Number(e.target.value) } : x)))
                    }
                    className="w-full accent-[#0284C7]"
                  />
                </label>
                <label className="sm:col-span-3 block">
                  <span className="text-[var(--oe-muted)]">Practical (/15): {v.practicalMarks}</span>
                  <input
                    type="range"
                    min={0}
                    max={15}
                    value={v.practicalMarks}
                    onChange={(e) =>
                      setVivaList((p) => p.map((x) => (x.id === v.id ? { ...x, practicalMarks: Number(e.target.value) } : x)))
                    }
                    className="w-full accent-[#7C3AED]"
                  />
                </label>
                <div className="sm:col-span-2 text-right font-mono font-extrabold text-sm text-emerald-500">
                  {v.vivaMarks + v.practicalMarks}/{v.maxMarks}
                </div>
              </div>
            ))}
          </div>
        </div>
        </ScrollReveal3D>
      )}

      {/* 7. QUESTION BANK & STEM VAULT */}
      {tool === 'qbank' && (
        <ScrollReveal3D direction="up" distancePx={64}>
        <div className="oe-win-static p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
              Question Bank & Srijonshil Stem Vault
            </h3>
            <input
              placeholder="Search topic or stem..."
              value={qbSearch}
              onChange={(e) => setQbSearch(e.target.value)}
              className="oe-input px-3 py-1.5 text-xs w-full sm:w-56"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
            <select
              value={qbType}
              onChange={(e) => setQbType(e.target.value as 'MCQ' | 'Srijonshil')}
              className="oe-input sm:col-span-2 px-3 py-2 font-bold"
            >
              <option value="MCQ">MCQ</option>
              <option value="Srijonshil">Srijonshil</option>
            </select>
            <input
              placeholder="Paste question stem (উদ্দীপক / MCQ)..."
              value={qbStem}
              onChange={(e) => setQbStem(e.target.value)}
              className="oe-input sm:col-span-5 px-3 py-2"
            />
            <input
              placeholder="Answer / Rubric hint"
              value={qbHint}
              onChange={(e) => setQbHint(e.target.value)}
              className="oe-input sm:col-span-3 px-3 py-2"
            />
            <button
              type="button"
              onClick={() => {
                if (!qbStem.trim()) return;
                setQBank((p) => [
                  {
                    id: `qb-${Date.now()}`,
                    subject: 'SSC Board Stem',
                    type: qbType,
                    stem: qbStem.trim(),
                    answerHint: qbHint.trim() || 'Board rubric',
                    tags: qbType,
                  },
                  ...p,
                ]);
                setQbStem('');
                setQbHint('');
              }}
              className="oe-btn-sun sm:col-span-2 py-2 text-xs cursor-pointer"
            >
              Save Stem
            </button>
          </div>

          <div className="space-y-2.5">
            {qBank
              .filter((q) => !qbSearch.trim() || q.stem.toLowerCase().includes(qbSearch.toLowerCase()))
              .map((q) => (
                <div key={q.id} className="oe-subcard p-3.5 flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <span className="font-mono font-bold text-[var(--oe-cyan)]">{q.type} · {q.subject}</span>
                    <p className="font-semibold text-[var(--oe-ink)]">{q.stem}</p>
                    <p className="text-[var(--oe-muted)]">Hint: {q.answerHint}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => flashCopy(`${q.stem}\n[Answer Hint: ${q.answerHint}]`, 'Question stem')}
                    className="oe-btn-ink px-2.5 py-1.5 text-[11px] shrink-0 cursor-pointer"
                  >
                    Copy
                  </button>
                </div>
              ))}
          </div>
        </div>
        </ScrollReveal3D>
      )}

      {/* 8. PTM GUARDIAN REMARK BUILDER */}
      {tool === 'ptm' && (
        <ScrollReveal3D direction="down" distancePx={64}>
        <div className="oe-win-static p-5 sm:p-6 space-y-4">
          <h3 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
            Parent-Teacher Meeting (PTM) Remark Builder
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="block">
              <span className="font-bold text-[var(--oe-muted)]">Student & Roll</span>
              <input value={ptmStudent} onChange={(e) => setPtmStudent(e.target.value)} className="oe-input mt-1 w-full px-3 py-2" />
            </label>
            <label className="block">
              <span className="font-bold text-[var(--oe-muted)]">Average Score (%)</span>
              <input type="number" min={0} max={100} value={ptmScore} onChange={(e) => setPtmScore(Number(e.target.value) || 0)} className="oe-input mt-1 w-full px-3 py-2 font-mono" />
            </label>
            <label className="block">
              <span className="font-bold text-[var(--oe-muted)]">Key Improvement Area</span>
              <input value={ptmFocusArea} onChange={(e) => setPtmFocusArea(e.target.value)} className="oe-input mt-1 w-full px-3 py-2" />
            </label>
          </div>

          {(() => {
            const gradeInfo = getNctbGrade(ptmScore);
            const reportText = `PTM Guardian Progress Summary — ${schoolName}\nStudent: ${ptmStudent}\nCurrent Standing: ${ptmScore}% (Grade ${gradeInfo.letter}, GPA ${gradeInfo.gp.toFixed(2)})\nStrengths: Active classroom attendance and consistent participation.\nAction Focus: Please encourage 45 minutes daily revision on ${ptmFocusArea} using OpenExam AI practice sets before the upcoming exam.`;
            return (
              <div className="oe-subcard p-4 space-y-3">
                <pre className="whitespace-pre-wrap text-xs text-[var(--oe-ink)] font-sans leading-relaxed">
                  {reportText}
                </pre>
                <button
                  type="button"
                  onClick={() => flashCopy(reportText, 'PTM Guardian Note')}
                  className="oe-btn-sun px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ClipboardCopy className="w-3.5 h-3.5" />
                  <span>Copy PTM Report</span>
                </button>
              </div>
            );
          })()}
        </div>
        </ScrollReveal3D>
      )}

      {/* 9. WEEKLY TIMETABLE */}
      {tool === 'timetable' && (
        <ScrollReveal3D direction="left" distancePx={64}>
        <div className="oe-win-static p-5 sm:p-6 space-y-4">
          <h3 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
            Weekly Classroom Period Routine
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            <select value={ttDay} onChange={(e) => setTtDay(e.target.value as TimetableSlot['day'])} className="oe-input px-3 py-2 font-bold">
              {(['Sun', 'Mon', 'Tue', 'Wed', 'Thu'] as const).map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <input placeholder="Period" value={ttPeriod} onChange={(e) => setTtPeriod(e.target.value)} className="oe-input px-3 py-2" />
            <input placeholder="Subject" value={ttSubj} onChange={(e) => setTtSubj(e.target.value)} className="oe-input px-3 py-2" />
            <input placeholder="Room" value={ttRoom} onChange={(e) => setTtRoom(e.target.value)} className="oe-input px-3 py-2" />
            <button
              type="button"
              onClick={() => {
                if (!ttSubj.trim()) return;
                setTimetable((p) => [
                  ...p,
                  { id: `tt-${Date.now()}`, day: ttDay, period: ttPeriod, classLevel: 'Class 9–10', subject: ttSubj, room: ttRoom },
                ]);
              }}
              className="oe-btn-sun py-2 text-xs cursor-pointer"
            >
              Add Period
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {timetable.map((slot) => (
              <div key={slot.id} className="oe-subcard p-3.5 flex items-center justify-between text-xs">
                <div>
                  <p className="font-mono font-bold text-[var(--oe-cyan)]">{slot.day} · {slot.period}</p>
                  <p className="font-display font-bold text-sm text-[var(--oe-ink)]">{slot.subject}</p>
                  <p className="text-[var(--oe-muted)]">{slot.classLevel} · {slot.room}</p>
                </div>
                <button
                  type="button"
                  aria-label="Delete period"
                  onClick={() => setTimetable((p) => p.filter((s) => s.id !== slot.id))}
                  className="p-1 text-rose-500 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
        </ScrollReveal3D>
      )}

      {/* 10. EXAM HALL PROCTORING CLOCK & BELL */}
      {tool === 'bell' && (
        <ScrollReveal3D direction="right" distancePx={64}>
        <div className="oe-win-static p-6 sm:p-8 text-center space-y-5">
          <div className="inline-flex items-center gap-2 text-xs font-display font-bold uppercase tracking-wider text-[var(--oe-coral)]">
            <Clock className="w-4 h-4" />
            <span>Live Exam Hall Proctoring Timer & Audio Bell</span>
          </div>

          <p className="font-mono font-extrabold text-5xl sm:text-7xl tabular-nums text-[var(--oe-ink)]">
            {formattedClock}
          </p>

          <div className="flex flex-wrap justify-center gap-2">
            {[15, 30, 45, 90, 150].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setClockRunning(false);
                  setExamMinutes(m);
                  setSecondsLeft(m * 60);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border cursor-pointer ${
                  examMinutes === m ? 'bg-[var(--oe-cyan)] text-white border-transparent' : 'bg-[var(--oe-subcard)] border-[var(--oe-line)] text-[var(--oe-ink)]'
                }`}
              >
                {m}m
              </button>
            ))}
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setClockRunning((r) => !r)}
              className="oe-btn-sun px-6 py-3 text-xs inline-flex items-center gap-2 cursor-pointer"
            >
              {clockRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{clockRunning ? 'Pause Exam Clock' : 'Start Exam Clock'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setClockRunning(false);
                setSecondsLeft(examMinutes * 60);
              }}
              className="oe-btn-ink px-4 py-3 text-xs inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={() => void soundEngine.playAlarmBell()}
              className="oe-btn-coral px-5 py-3 text-xs inline-flex items-center gap-2 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              <span>Ring Hall Bell</span>
            </button>
          </div>
          <p className="text-xs text-[var(--oe-muted)]">
            Automatically rings warning chime at 05:00 remaining and final bell at 00:00.
          </p>
        </div>
        </ScrollReveal3D>
      )}
    </div>
  );
};
