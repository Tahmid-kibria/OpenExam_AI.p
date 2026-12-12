import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Bell,
  ChevronDown,
  ExternalLink,
  Globe,
  Maximize2,
  Menu,
  Moon,
  Sparkles,
  Sun,
  User,
  X,
} from 'lucide-react';
import { Background3DCanvas } from './components/Background3DCanvas';
import { HelloLoader } from './components/HelloLoader';
import { RoleSelectorGate } from './components/RoleSelectorGate';
import { ScrollReveal3D } from './components/ScrollReveal3D';
import { ScrollTextReveal } from './components/ScrollTextReveal';
import { HeaderPixieLoop } from './components/HeaderPixieLoop';
import { HeroObservatory } from './components/HeroObservatory';
import { LandingOverview } from './components/LandingOverview';
import { StudyPlanner } from './components/StudyPlanner';
import { StudyAI } from './components/StudyAI';
import { ExamCenter } from './components/ExamCenter';
import { FocusShield } from './components/FocusShield';
import { WellbeingSanctuary } from './components/WellbeingSanctuary';
import { CommunityHub } from './components/CommunityHub';
import { LeaderboardHub } from './components/LeaderboardHub';
import { ProfileHub } from './components/ProfileHub';
import { TeacherPortal } from './components/TeacherPortal';
import { GoogleClassroomHub } from './components/GoogleClassroomHub';
import { KineticTextOverlay } from './components/KineticTextOverlay';
import { OpenExamAgentDrawer, type AgentToolAction } from './components/OpenExamAgentDrawer';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import type { PendingKhataBatch } from './components/TeacherSchoolHub';
import { onAuthStateChanged } from 'firebase/auth';
import { googleLoginAuth, signOutGoogleAccount } from './services/googleAccountAuth';
import { auth as firebaseAuth, syncFirebaseWorkspaceSummary } from './firebase';
import { startAdaptiveFrameWatchdog, useDevicePerfTier } from './utils/deviceTier';
import {
  DEFAULT_LOADER_CONFIG,
  LOGO_ASSET_PATH,
} from './types/loader';
import type {
  AchievementBadge,
  AppSection,
  AuthUser,
  DistractionDomain,
  ExamEvent,
  FeeRecord,
  FocusSessionLog,
  FullKhataGradeResult,
  GradedKhataRecord,
  HomeworkItem,
  JournalEntry,
  McqAnswerKey,
  MistakeCategory,
  MistakeRecord,
  MoodCheckIn,
  MoodLevel,
  SmartClassNote,
  StudyAlarm,
  StudyRoom,
  StudyTask,
  SyllabusPlanSummary,
  TeacherLessonPlan,
  UILanguage,
  UserPreferences,
  UserRole,
} from './types/workspace';
import {
  DEFAULT_PREFERENCES,
  INITIAL_ACHIEVEMENTS,
  INITIAL_BLOCKLIST,
  INITIAL_EXAMS,
  INITIAL_FOCUS_LOGS,
  INITIAL_GRADED_KHATAS,
  INITIAL_JOURNAL,
  INITIAL_MISTAKES,
  INITIAL_MOODS,
  INITIAL_ROOMS,
  INITIAL_TASKS,
  INITIAL_TEACHER_KEYS,
  MOOD_SUGGESTIONS,
} from './data/openexamCatalog';
import {
  getLanguageMeta,
  getTranslations,
  LANGUAGES_20,
} from './data/languages';
import { soundEngine } from './utils/soundEngine';

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const AUTH_TOKEN_STORAGE_KEY = 'ox-auth-token-v1';
const AUTH_USER_STORAGE_KEY = 'ox-auth-user-v1';
const USER_ROLE_STORAGE_KEY = 'ox-user-role-v1';
const LAST_SYNC_STORAGE_KEY = 'ox-last-cloud-sync-v1';
const ACTIVE_SECTION_STORAGE_KEY = 'ox-active-section-v1';
const EXPLICIT_LOGOUT_STORAGE_KEY = 'ox-logged-out-v1';

const VALID_APP_SECTIONS = new Set<AppSection>([
  'overview',
  'planner',
  'ai',
  'exams',
  'focus',
  'wellbeing',
  'community',
  'classroom',
  'leaderboard',
  'profile',
  'teacher-grader',
  'teacher-analytics',
  'teacher-papers',
  'teacher-school',
  'teacher-suite',
]);

function loadStoredAuthSession(): {
  token: string | null;
  user: AuthUser | null;
  role: UserRole | null;
  lastSyncAt: string | null;
} {
  try {
    const rawToken = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    const rawUser = localStorage.getItem(AUTH_USER_STORAGE_KEY);
    const rawRole = localStorage.getItem(USER_ROLE_STORAGE_KEY);
    const rawSync = localStorage.getItem(LAST_SYNC_STORAGE_KEY);

    let parsedUser: AuthUser | null = null;
    if (rawUser) {
      const candidate = JSON.parse(rawUser) as Partial<AuthUser> | null;
      if (candidate && typeof candidate.id === 'string' && typeof candidate.email === 'string') {
        parsedUser = candidate as AuthUser;
      }
    }

    const token = rawToken && rawToken.trim() && parsedUser ? rawToken.trim() : null;
    const user = token ? parsedUser : null;
    const storedRole: UserRole | null =
      rawRole === 'teacher' || rawRole === 'student'
        ? rawRole
        : user?.role === 'teacher' || user?.role === 'student'
          ? user.role
          : null;

    return {
      token,
      user,
      role: storedRole,
      lastSyncAt: rawSync || null,
    };
  } catch {
    return { token: null, user: null, role: null, lastSyncAt: null };
  }
}

function persistAuthSession(opts: {
  token: string;
  user: AuthUser;
  role: UserRole;
  lastSyncAt?: string | null;
}) {
  try {
    localStorage.removeItem(EXPLICIT_LOGOUT_STORAGE_KEY);
    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, opts.token);
    localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(opts.user));
    localStorage.setItem(USER_ROLE_STORAGE_KEY, opts.role);
    if (opts.lastSyncAt) {
      localStorage.setItem(LAST_SYNC_STORAGE_KEY, opts.lastSyncAt);
    }
  } catch {
    // Ignore storage quota errors
  }
}

function clearPersistedAuthSession() {
  try {
    localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    localStorage.removeItem(AUTH_USER_STORAGE_KEY);
    localStorage.removeItem(USER_ROLE_STORAGE_KEY);
    localStorage.removeItem(LAST_SYNC_STORAGE_KEY);
    localStorage.removeItem(ACTIVE_SECTION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

const todayIso = () => new Date().toISOString().slice(0, 10);
const tomorrowIso = () => new Date(Date.now() + 86400000).toISOString().slice(0, 10);

const INITIAL_HOMEWORK: HomeworkItem[] = [
  {
    id: 'hw-1',
    subject: 'Physics (পদার্থবিজ্ঞান)',
    title: 'Solve 5 numericals from Motion & Velocity',
    dueDate: tomorrowIso(),
    done: false,
  },
  {
    id: 'hw-2',
    subject: 'General Math (সাধারণ গণিত)',
    title: 'Complete Exercise 9.1 Trigonometry 1–6',
    dueDate: todayIso(),
    done: false,
  },
];

const INITIAL_ALARMS: StudyAlarm[] = [
  {
    id: 'alm-wake',
    label: 'Morning Study & School Wake-Up',
    time24: '06:00',
    kind: 'wakeup',
    enabled: false,
  },
  {
    id: 'alm-school',
    label: 'School Bag & Uniform Ready',
    time24: '07:15',
    kind: 'school',
    enabled: false,
  },
  {
    id: 'alm-study',
    label: 'Evening Focused Revision Block',
    time24: '17:30',
    kind: 'study',
    enabled: true,
  },
];

const INITIAL_BATCHES: PendingKhataBatch[] = [
  {
    id: 'batch-1',
    subject: 'Physics Ch. 2–4 Weekly Script',
    classLevel: 'Class 9–10 (SSC)',
    countLeft: 18,
    dueDate: tomorrowIso(),
  },
  {
    id: 'batch-2',
    subject: 'Math Model Test #03',
    classLevel: 'Class 9–10 (SSC)',
    countLeft: 12,
    dueDate: tomorrowIso(),
  },
];

const INITIAL_FEES: FeeRecord[] = [
  {
    id: 'fee-1',
    studentName: 'Nusrat Jahan',
    rollNumber: '101',
    month: 'December 2026',
    amountPaid: 1500,
    dueAmount: 0,
    paidDate: todayIso(),
    status: 'Paid',
  },
  {
    id: 'fee-2',
    studentName: 'Arafat Hossain',
    rollNumber: '102',
    month: 'December 2026',
    amountPaid: 1000,
    dueAmount: 500,
    paidDate: todayIso(),
    status: 'Partial',
  },
];

const INITIAL_LESSONS: TeacherLessonPlan[] = [
  {
    id: 'lp-1',
    date: todayIso(),
    classLevel: 'Class 9–10 (SSC)',
    subject: 'Physics (পদার্থবিজ্ঞান)',
    topic: 'Newton Laws of Motion & Conservation of Momentum',
    done: false,
  },
  {
    id: 'lp-2',
    date: tomorrowIso(),
    classLevel: 'Class 9–10 (SSC)',
    subject: 'General Math (সাধারণ গণিত)',
    topic: 'Trigonometric Ratios & Angle Proofs',
    done: false,
  },
];

export default function App() {
  const initialSession = useMemo(() => loadStoredAuthSession(), []);

  const [showSplash, setShowSplash] = useState(true);
  const [splashKey, setSplashKey] = useState(0);

  const [userRole, setUserRole] = useState<UserRole | null>(initialSession.role);
  const [showRoleGate, setShowRoleGate] = useState(false);
  const [authGateKey, setAuthGateKey] = useState(0);
  const [authGateInitialTab, setAuthGateInitialTab] = useState<'login' | 'signup' | 'guest'>('login');

  const [activeSection, setActiveSection] = useState<AppSection>(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      if (p.get('cjc') || p.get('cid')) return 'classroom';
      const saved = localStorage.getItem(ACTIVE_SECTION_STORAGE_KEY) as AppSection | null;
      if (saved && VALID_APP_SECTIONS.has(saved)) {
        if (saved.startsWith('teacher-') && initialSession.role !== 'teacher') {
          return 'overview';
        }
        return saved;
      }
    } catch {
      // ignore
    }
    return initialSession.role === 'teacher' ? 'teacher-grader' : 'overview';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [gmapsQuotaExceeded, setGmapsQuotaExceeded] = useState(false);

  const effectiveRole: UserRole = userRole ?? 'student';

  // Persistent Workspace State
  const [prefs, setPrefs] = useState<UserPreferences>(() =>
    loadStored('ox-prefs-v4', DEFAULT_PREFERENCES)
  );
  const [tasks, setTasks] = useState<StudyTask[]>(() =>
    loadStored('ox-tasks-v4', INITIAL_TASKS)
  );
  const [exams, setExams] = useState<ExamEvent[]>(() =>
    loadStored('ox-exams-v4', INITIAL_EXAMS)
  );
  const [mistakes, setMistakes] = useState<MistakeRecord[]>(() =>
    loadStored('ox-mistakes-v4', INITIAL_MISTAKES)
  );
  const [blocklist, setBlocklist] = useState<DistractionDomain[]>(() =>
    loadStored('ox-blocklist-v4', INITIAL_BLOCKLIST)
  );
  const [focusLogs, setFocusLogs] = useState<FocusSessionLog[]>(() =>
    loadStored('ox-focus-logs-v4', INITIAL_FOCUS_LOGS)
  );
  const [moods, setMoods] = useState<MoodCheckIn[]>(() =>
    loadStored('ox-moods-v4', INITIAL_MOODS)
  );
  const [journal, setJournal] = useState<JournalEntry[]>(() =>
    loadStored('ox-journal-v4', INITIAL_JOURNAL)
  );
  const [rooms, setRooms] = useState<StudyRoom[]>(() =>
    loadStored('ox-rooms-v4', INITIAL_ROOMS)
  );
  const [achievements, setAchievements] = useState<AchievementBadge[]>(() =>
    loadStored('ox-achievements-v4', INITIAL_ACHIEVEMENTS)
  );
  const [syllabusSummary, setSyllabusSummary] = useState<SyllabusPlanSummary | null>(() =>
    loadStored('ox-syllabus-v4', null)
  );
  const [smartNotes, setSmartNotes] = useState<SmartClassNote[]>(() =>
    loadStored('ox-smart-notes-v4', [])
  );
  const [homework, setHomework] = useState<HomeworkItem[]>(() =>
    loadStored('ox-homework-v4', INITIAL_HOMEWORK)
  );
  const [alarms, setAlarms] = useState<StudyAlarm[]>(() =>
    loadStored('ox-alarms-v4', INITIAL_ALARMS)
  );
  const [teacherKeys, setTeacherKeys] = useState<McqAnswerKey[]>(() =>
    loadStored('ox-teacher-keys-v4', INITIAL_TEACHER_KEYS)
  );
  const [gradedKhatas, setGradedKhatas] = useState<GradedKhataRecord[]>(() =>
    loadStored('ox-graded-khatas-v4', INITIAL_GRADED_KHATAS)
  );
  const [fullKhatas, setFullKhatas] = useState<FullKhataGradeResult[]>(() =>
    loadStored('ox-full-khatas-v4', [])
  );
  const [pendingBatches, setPendingBatches] = useState<PendingKhataBatch[]>(() =>
    loadStored('ox-pending-batches-v4', INITIAL_BATCHES)
  );
  const [feeRecords, setFeeRecords] = useState<FeeRecord[]>(() =>
    loadStored('ox-fee-records-v4', INITIAL_FEES)
  );
  const [lessonPlans, setLessonPlans] = useState<TeacherLessonPlan[]>(() =>
    loadStored('ox-lesson-plans-v4', INITIAL_LESSONS)
  );
  const [userRank, setUserRank] = useState<number>(3);
  const [focusSubjectHint, setFocusSubjectHint] = useState('Physics (পদার্থবিজ্ঞান)');
  const [examSubTabHint, setExamSubTabHint] = useState<'exam' | 'mirror' | 'lab' | 'mistakes'>('exam');
  const [plannerTabHint, setPlannerTabHint] = useState<{
    tab: 'syllabus' | 'notes' | 'alarms' | 'schedule' | 'youtube';
    key: number;
  } | null>(null);
  const [agentOpen, setAgentOpen] = useState(false);
  const [ringingAlarm, setRingingAlarm] = useState<StudyAlarm | null>(null);
  const firedMinuteRef = useRef<string>('');
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  // Persistent Turso + Firebase Cloud Auth State (stays signed in across reloads until explicit Sign Out)
  const [authToken, setAuthToken] = useState<string | null>(initialSession.token);
  const [authUser, setAuthUser] = useState<AuthUser | null>(initialSession.user);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(initialSession.lastSyncAt);
  const authTokenRef = useRef<string | null>(initialSession.token);
  useEffect(() => {
    authTokenRef.current = authToken;
  }, [authToken]);
  const [authBanner, setAuthBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  useEffect(() => {
    if (!authBanner) return;
    const id = window.setTimeout(() => setAuthBanner(null), 5000);
    return () => window.clearTimeout(id);
  }, [authBanner]);
  const [guestId] = useState<string>(() => {
    try {
      const existing = localStorage.getItem('ox-guest-id-v1');
      if (existing) return existing;
      const generated = `GUEST-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;
      localStorage.setItem('ox-guest-id-v1', generated);
      return generated;
    } catch {
      return `GUEST-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;
    }
  });
  const hydratingCloudRef = useRef<boolean>(false);

  // Onboarding draft state
  const [onboardName, setOnboardName] = useState(prefs.studentName);
  const [onboardClass, setOnboardClass] = useState(prefs.classLevel);
  const [onboardMood, setOnboardMood] = useState<MoodLevel>('Good');

  // Persist slices to localStorage
  useEffect(() => localStorage.setItem('ox-prefs-v4', JSON.stringify(prefs)), [prefs]);
  useEffect(() => localStorage.setItem('ox-tasks-v4', JSON.stringify(tasks)), [tasks]);
  useEffect(() => localStorage.setItem('ox-exams-v4', JSON.stringify(exams)), [exams]);
  useEffect(() => localStorage.setItem('ox-mistakes-v4', JSON.stringify(mistakes)), [mistakes]);
  useEffect(() => localStorage.setItem('ox-blocklist-v4', JSON.stringify(blocklist)), [blocklist]);
  useEffect(() => localStorage.setItem('ox-focus-logs-v4', JSON.stringify(focusLogs)), [focusLogs]);
  useEffect(() => localStorage.setItem('ox-moods-v4', JSON.stringify(moods)), [moods]);
  useEffect(() => localStorage.setItem('ox-journal-v4', JSON.stringify(journal)), [journal]);
  useEffect(() => localStorage.setItem('ox-rooms-v4', JSON.stringify(rooms)), [rooms]);
  useEffect(
    () => localStorage.setItem('ox-achievements-v4', JSON.stringify(achievements)),
    [achievements]
  );
  useEffect(
    () => localStorage.setItem('ox-syllabus-v4', JSON.stringify(syllabusSummary)),
    [syllabusSummary]
  );
  useEffect(
    () => localStorage.setItem('ox-smart-notes-v4', JSON.stringify(smartNotes)),
    [smartNotes]
  );
  useEffect(() => localStorage.setItem('ox-homework-v4', JSON.stringify(homework)), [homework]);
  useEffect(() => localStorage.setItem('ox-alarms-v4', JSON.stringify(alarms)), [alarms]);
  useEffect(
    () => localStorage.setItem('ox-teacher-keys-v4', JSON.stringify(teacherKeys)),
    [teacherKeys]
  );
  useEffect(
    () => localStorage.setItem('ox-graded-khatas-v4', JSON.stringify(gradedKhatas)),
    [gradedKhatas]
  );
  useEffect(
    () => localStorage.setItem('ox-full-khatas-v4', JSON.stringify(fullKhatas)),
    [fullKhatas]
  );
  useEffect(
    () => localStorage.setItem('ox-pending-batches-v4', JSON.stringify(pendingBatches)),
    [pendingBatches]
  );
  useEffect(
    () => localStorage.setItem('ox-fee-records-v4', JSON.stringify(feeRecords)),
    [feeRecords]
  );
  useEffect(
    () => localStorage.setItem('ox-lesson-plans-v4', JSON.stringify(lessonPlans)),
    [lessonPlans]
  );

  // Sync theme (dark/light), language dir (RTL/LTR), and accessibility classes onto <html>
  const langMeta = getLanguageMeta(prefs.language);
  const t = getTranslations(prefs.language);
  const perfTier = useDevicePerfTier();

  useEffect(() => {
    return startAdaptiveFrameWatchdog();
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.remove('dark', 'oe-high-contrast', 'oe-reduce-motion');
    if (prefs.theme === 'dark') html.classList.add('dark');
    if (prefs.highContrast) html.classList.add('oe-high-contrast');
    if (prefs.reduceMotion) html.classList.add('oe-reduce-motion');
    const blurMap = { subtle: '12px', balanced: '24px', deep: '38px' };
    const effectiveBlur =
      perfTier === 'low'
        ? '0px'
        : perfTier === 'mid'
          ? '8px'
          : blurMap[prefs.glassDepth] || '24px';
    html.style.setProperty('--oe-glass-blur', effectiveBlur);
    html.style.fontSize = `${prefs.fontSizePx}px`;
    html.lang = prefs.language;
    html.dir = langMeta.rtl ? 'rtl' : 'ltr';
    soundEngine.setOptions({
      sfxEnabled: prefs.clickSfxEnabled,
      volume: (prefs.sfxVolume ?? 70) / 100,
    });
  }, [prefs, langMeta.rtl, perfTier]);

  // Listen for Google Maps quota exceeded runtime event
  useEffect(() => {
    const onQuotaExceeded = () => setGmapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Real-time Alarm Checker (rings Web Audio bell when matching HH:MM)
  useEffect(() => {
    const checkAlarms = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      if (firedMinuteRef.current === hhmm) return;
      const hit = alarms.find((a) => a.enabled && a.time24 === hhmm);
      if (hit) {
        firedMinuteRef.current = hhmm;
        setRingingAlarm(hit);
        void soundEngine.playAlarmBell();
      }
    };
    const id = window.setInterval(checkAlarms, 15000);
    return () => window.clearInterval(id);
  }, [alarms]);

  // Close header dropdowns on outside click or Esc
  const primaryNavItems: Array<{ id: AppSection; label: string }> = useMemo(
    () =>
      effectiveRole === 'teacher'
        ? [
            { id: 'overview', label: t.navHome },
            { id: 'teacher-grader', label: t.navGrader },
            { id: 'teacher-analytics', label: t.navMarksheet },
            { id: 'teacher-papers', label: t.navPapers },
            { id: 'teacher-school', label: t.navSchool },
            { id: 'teacher-suite', label: t.navTeacherSuite },
            { id: 'classroom', label: t.navClassroom },
            { id: 'leaderboard', label: t.navLeaderboard },
          ]
        : [
            { id: 'overview', label: t.navHome },
            { id: 'planner', label: t.navPlanner },
            { id: 'ai', label: t.navAI },
            { id: 'exams', label: t.navExams },
            { id: 'classroom', label: t.navClassroom },
            { id: 'leaderboard', label: t.navLeaderboard },
          ],
    [effectiveRole, t]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);

      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setLangMenuOpen(false);
        setMoreMenuOpen(false);
        setShowOnboarding(false);
        setShowShortcutsModal(false);
        if (userRole) setShowRoleGate(false);
        return;
      }

      if (inInput) return;

      if (e.key === '?') {
        e.preventDefault();
        setShowShortcutsModal((v) => !v);
        return;
      }

      if (e.altKey && e.key >= '1' && e.key <= '6') {
        const idx = Number(e.key) - 1;
        const item = primaryNavItems[idx];
        if (item) {
          e.preventDefault();
          setActiveSection(item.id);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [primaryNavItems, userRole]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (langMenuOpen && langMenuRef.current && target && !langMenuRef.current.contains(target)) {
        setLangMenuOpen(false);
      }
      if (moreMenuOpen && moreMenuRef.current && target && !moreMenuRef.current.contains(target)) {
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [langMenuOpen, moreMenuOpen]);

  const handleSplashComplete = useCallback(() => {
    soundEngine.stopAmbientMusic();
    setShowSplash(false);
  }, []);

  const handleReplayFullscreen = async () => {
    await soundEngine.unlock();
    setSplashKey((k) => k + 1);
    setShowSplash(true);
  };

  const navigateTo = (section: AppSection) => {
    if (section.startsWith('teacher-') && userRole !== 'teacher') {
      setActiveSection('profile');
      setMobileMenuOpen(false);
      setLangMenuOpen(false);
      setMoreMenuOpen(false);
      setAuthBanner({
        kind: 'error',
        text: 'Role is locked to Student. Complete the 2-step verified role switch inside Profile to enter Teacher mode.',
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (section === 'exams') {
      setExamSubTabHint('exam');
    }
    setActiveSection(section);
    setMobileMenuOpen(false);
    setLangMenuOpen(false);
    setMoreMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openExamSubTab = (tab: 'exam' | 'mirror' | 'lab' | 'mistakes') => {
    setExamSubTabHint(tab);
    setActiveSection('exams');
    setMobileMenuOpen(false);
    setLangMenuOpen(false);
    setMoreMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const workspaceSnapshot = useMemo(
    () => ({
      prefs,
      tasks,
      exams,
      mistakes,
      blocklist,
      focusLogs,
      moods,
      journal,
      rooms,
      achievements,
      syllabusSummary,
      smartNotes,
      homework,
      alarms,
      teacherKeys,
      gradedKhatas,
      fullKhatas,
      pendingBatches,
      feeRecords,
      lessonPlans,
    }),
    [
      prefs,
      tasks,
      exams,
      mistakes,
      blocklist,
      focusLogs,
      moods,
      journal,
      rooms,
      achievements,
      syllabusSummary,
      smartNotes,
      homework,
      alarms,
      teacherKeys,
      gradedKhatas,
      fullKhatas,
      pendingBatches,
      feeRecords,
      lessonPlans,
    ]
  );

  const hydrateWorkspaceFromCloud = useCallback((ws: Record<string, unknown> | null) => {
    if (!ws || typeof ws !== 'object') return;
    hydratingCloudRef.current = true;
    try {
      if (ws.prefs && typeof ws.prefs === 'object') setPrefs(ws.prefs as UserPreferences);
      if (Array.isArray(ws.tasks)) setTasks(ws.tasks as StudyTask[]);
      if (Array.isArray(ws.exams)) setExams(ws.exams as ExamEvent[]);
      if (Array.isArray(ws.mistakes)) setMistakes(ws.mistakes as MistakeRecord[]);
      if (Array.isArray(ws.blocklist)) setBlocklist(ws.blocklist as DistractionDomain[]);
      if (Array.isArray(ws.focusLogs)) setFocusLogs(ws.focusLogs as FocusSessionLog[]);
      if (Array.isArray(ws.moods)) setMoods(ws.moods as MoodCheckIn[]);
      if (Array.isArray(ws.journal)) setJournal(ws.journal as JournalEntry[]);
      if (Array.isArray(ws.rooms)) setRooms(ws.rooms as StudyRoom[]);
      if (Array.isArray(ws.achievements)) setAchievements(ws.achievements as AchievementBadge[]);
      if ('syllabusSummary' in ws) {
        setSyllabusSummary((ws.syllabusSummary as SyllabusPlanSummary | null) ?? null);
      }
      if (Array.isArray(ws.smartNotes)) setSmartNotes(ws.smartNotes as SmartClassNote[]);
      if (Array.isArray(ws.homework)) setHomework(ws.homework as HomeworkItem[]);
      if (Array.isArray(ws.alarms)) setAlarms(ws.alarms as StudyAlarm[]);
      if (Array.isArray(ws.teacherKeys)) setTeacherKeys(ws.teacherKeys as McqAnswerKey[]);
      if (Array.isArray(ws.gradedKhatas)) setGradedKhatas(ws.gradedKhatas as GradedKhataRecord[]);
      if (Array.isArray(ws.fullKhatas)) setFullKhatas(ws.fullKhatas as FullKhataGradeResult[]);
      if (Array.isArray(ws.pendingBatches)) setPendingBatches(ws.pendingBatches as PendingKhataBatch[]);
      if (Array.isArray(ws.feeRecords)) setFeeRecords(ws.feeRecords as FeeRecord[]);
      if (Array.isArray(ws.lessonPlans)) setLessonPlans(ws.lessonPlans as TeacherLessonPlan[]);
    } finally {
      window.setTimeout(() => {
        hydratingCloudRef.current = false;
      }, 600);
    }
  }, []);

  const handleAuthSuccess = useCallback(
    (payload: {
      token: string;
      user: AuthUser;
      workspace: Record<string, unknown> | null;
    }) => {
      const syncTs = new Date().toISOString();
      persistAuthSession({
        token: payload.token,
        user: payload.user,
        role: payload.user.role,
        lastSyncAt: syncTs,
      });
      setAuthToken(payload.token);
      setAuthUser(payload.user);
      setUserRole(payload.user.role);
      setShowRoleGate(false);
      if (payload.workspace) {
        hydrateWorkspaceFromCloud(payload.workspace);
      }
      const p = payload.user.profile;
      setPrefs((prev) => {
        const nextDailyHours =
          typeof p?.dailyStudyHours === 'number' && p.dailyStudyHours > 0
            ? p.dailyStudyHours
            : prev.dailyStudyHours;
        const nextWeeklyDays =
          typeof p?.weeklyStudyDays === 'number' && p.weeklyStudyDays > 0
            ? p.weeklyStudyDays
            : prev.weeklyStudyDays;
        const nextFavSubjects =
          Array.isArray(p?.favoriteSubjects) && p.favoriteSubjects.length > 0
            ? p.favoriteSubjects
            : prev.favoriteSubjects;
        const nextDailyMins =
          typeof p?.dailyStudyHours === 'number' && p.dailyStudyHours > 0
            ? Math.round(p.dailyStudyHours * 60)
            : prev.dailyTargetMinutes;

        return {
          ...prev,
          studentName: payload.user.name || prev.studentName,
          avatarDataUrl: prev.avatarDataUrl || payload.user.avatarUrl || prev.avatarDataUrl,
          schoolName: p?.institutionName || prev.schoolName,
          classLevel: p?.classLevel || prev.classLevel,
          boardName: p?.boardName || prev.boardName,
          rollNumber: p?.rollOrSection || prev.rollNumber,
          goalStatement: p?.studyGoal || p?.teachingBio || prev.goalStatement,
          dailyStudyHours: nextDailyHours,
          weeklyStudyDays: nextWeeklyDays,
          favoriteSubjects: nextFavSubjects,
          dailyTargetMinutes: nextDailyMins,
        };
      });
      setLastCloudSyncAt(syncTs);
      setActiveSection(payload.user.role === 'teacher' ? 'teacher-grader' : 'overview');
      setAuthBanner({
        kind: 'success',
        text: `Signed in${payload.user.userCode ? ` (${payload.user.userCode})` : ''} & synced with Turso Cloud as ${
          payload.user.role === 'teacher' ? 'Teacher' : 'Student'
        }.`,
      });
    },
    [hydrateWorkspaceFromCloud]
  );

  // Keep auth session & active section mirrored in localStorage across reloads
  useEffect(() => {
    try {
      if (authToken && authUser) {
        persistAuthSession({
          token: authToken,
          user: authUser,
          role: userRole ?? authUser.role,
          lastSyncAt: lastCloudSyncAt,
        });
      } else if (userRole) {
        localStorage.setItem(USER_ROLE_STORAGE_KEY, userRole);
      }
    } catch {
      // Ignore storage errors
    }
  }, [authToken, authUser, userRole, lastCloudSyncAt]);

  useEffect(() => {
    try {
      if (userRole) {
        localStorage.setItem(ACTIVE_SECTION_STORAGE_KEY, activeSection);
      }
    } catch {
      // Ignore storage errors
    }
  }, [activeSection, userRole]);

  // Verify & silently refresh saved login session on reload (never logs out on transient errors)
  useEffect(() => {
    let cancelled = false;
    const savedToken = initialSession.token;

    const trySilentFirebaseSessionRestore = async (): Promise<boolean> => {
      try {
        if (localStorage.getItem(EXPLICIT_LOGOUT_STORAGE_KEY) === '1') return false;
      } catch {
        // Ignore
      }
      try {
        await Promise.allSettled([
          googleLoginAuth.authStateReady(),
          firebaseAuth.authStateReady(),
        ]);
        const fbUser = googleLoginAuth.currentUser || firebaseAuth.currentUser;
        if (!fbUser || !fbUser.emailVerified) return false;
        const idToken = await fbUser.getIdToken(true);
        if (!idToken || cancelled) return false;
        const gRes = await fetch('/api/auth/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken, mode: 'login' }),
        });
        if (!gRes.ok || cancelled) return false;
        const gData = await gRes.json();
        if (gData?.token && gData?.user && !cancelled) {
          persistAuthSession({
            token: gData.token,
            user: gData.user,
            role: gData.user.role,
            lastSyncAt: new Date().toISOString(),
          });
          setAuthToken(gData.token);
          setAuthUser(gData.user);
          setUserRole(gData.user.role);
          setShowRoleGate(false);
          return true;
        }
      } catch {
        // Ignore network/transient errors
      }
      return false;
    };

    if (savedToken) {
      (async () => {
        try {
          const res = await fetch('/api/auth/me', {
            headers: { Authorization: `Bearer ${savedToken}` },
          });
          if (cancelled) return;
          if (res.ok) {
            const data = await res.json();
            if (data?.user) {
              const nextToken = typeof data.token === 'string' && data.token ? data.token : savedToken;
              persistAuthSession({
                token: nextToken,
                user: data.user,
                role: data.user.role,
              });
              setAuthToken(nextToken);
              setAuthUser(data.user);
              setUserRole(data.user.role);
            }
            return;
          }
          if (res.status === 401 || res.status === 403) {
            const recovered = await trySilentFirebaseSessionRestore();
            if (!recovered && !cancelled) {
              clearPersistedAuthSession();
              setAuthToken(null);
              setAuthUser(null);
              setUserRole(null);
              setShowRoleGate(true);
              setAuthBanner({
                kind: 'error',
                text: 'Your session expired. Please sign in again.',
              });
            }
          }
        } catch {
          // Keep cached browser session intact during offline/server-restart reloads
        }
      })();
      return () => {
        cancelled = true;
      };
    }

    const unsubscribe = onAuthStateChanged(googleLoginAuth, (fbUser) => {
      if (cancelled || authTokenRef.current) return;
      try {
        if (localStorage.getItem(EXPLICIT_LOGOUT_STORAGE_KEY) === '1') {
          void signOutGoogleAccount();
          return;
        }
      } catch {
        // Ignore
      }
      if (!fbUser || !fbUser.emailVerified) return;
      void (async () => {
        try {
          const idToken = await fbUser.getIdToken();
          if (!idToken || cancelled || authTokenRef.current) return;
          const res = await fetch('/api/auth/google', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken, mode: 'login' }),
          });
          if (!res.ok || cancelled || authTokenRef.current) return;
          const data = await res.json();
          if (data?.token && data?.user && !cancelled && !authTokenRef.current) {
            handleAuthSuccess({
              token: data.token,
              user: data.user,
              workspace: data.workspace ?? null,
            });
          }
        } catch {
          // Ignore silent recovery errors
        }
      })();
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [initialSession.token, handleAuthSuccess]);

  // Automatic Email Verification when returning via ?verify_token=... link
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verifyToken = params.get('verify_token');
    if (!verifyToken) return;

    window.history.replaceState({}, '', window.location.pathname);
    setShowSplash(false);

    (async () => {
      try {
        const res = await fetch(
          `/api/auth/verify-email?token=${encodeURIComponent(verifyToken)}`
        );
        const data = await res.json();
        if (!res.ok || !data.verified) {
          throw new Error(data.error || 'Email verification link is invalid or expired.');
        }
        handleAuthSuccess({
          token: data.token,
          user: data.user,
          workspace: data.workspace ?? null,
        });
        setAuthBanner({
          kind: 'success',
          text: `Congratulations! Your account is verified — welcome to OpenExam AI, ${data.user.name}!`,
        });
      } catch (err) {
        setShowRoleGate(true);
        setAuthBanner({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Email verification failed.',
        });
      }
    })();
  }, [handleAuthSuccess]);

  // Debounced Auto-Sync of Verified User Workspace to Turso Database
  const syncWorkspaceToCloud = useCallback(async (): Promise<boolean> => {
    if (!authToken || !authUser) return false;
    try {
      const res = await fetch('/api/workspace', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ workspace: workspaceSnapshot }),
      });
      if (!res.ok) return false;
      const data = await res.json();
      setLastCloudSyncAt(data.updatedAt || new Date().toISOString());
      return true;
    } catch {
      return false;
    }
  }, [authToken, authUser, workspaceSnapshot]);

  useEffect(() => {
    if (!authToken || !authUser || hydratingCloudRef.current) return;
    const timer = window.setTimeout(() => {
      void syncWorkspaceToCloud();
      void syncFirebaseWorkspaceSummary({
        language: prefs.language,
        classLevel: prefs.classLevel,
        taskCount: tasks.length,
        examCount: exams.length,
        noteCount: smartNotes.length,
      }).catch(() => {});
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [
    authToken,
    authUser,
    workspaceSnapshot,
    syncWorkspaceToCloud,
    prefs.language,
    prefs.classLevel,
    tasks.length,
    exams.length,
    smartNotes.length,
  ]);

  const notifyImportantEmail = useCallback(
    async (
      eventType: string,
      title: string,
      summary: string,
      details: string[] = []
    ): Promise<boolean> => {
      if (!authToken || !authUser) return false;
      try {
        const res = await fetch('/api/workspace/important-email', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ eventType, title, summary, details }),
        });
        const data = await res.json();
        return Boolean(data.sent);
      } catch {
        return false;
      }
    },
    [authToken, authUser]
  );

  const handleSelectRole = (selected: UserRole) => {
    try {
      localStorage.removeItem(EXPLICIT_LOGOUT_STORAGE_KEY);
      localStorage.setItem(USER_ROLE_STORAGE_KEY, selected);
    } catch {
      // Ignore storage errors
    }
    setUserRole(selected);
    setShowRoleGate(false);
    setMobileMenuOpen(false);
    if (authToken && authUser && authUser.role !== selected) {
      fetch('/api/auth/role', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ role: selected }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.user && data?.token) {
            persistAuthSession({
              token: data.token,
              user: data.user,
              role: data.user.role,
            });
            setAuthToken(data.token);
            setAuthUser(data.user);
          }
        })
        .catch(() => {});
    }
    if (selected === 'teacher') {
      setActiveSection('teacher-grader');
    } else {
      setActiveSection('overview');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSignOut = async () => {
    try {
      localStorage.setItem(EXPLICIT_LOGOUT_STORAGE_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    clearPersistedAuthSession();
    authTokenRef.current = null;
    setAuthToken(null);
    setAuthUser(null);
    setUserRole(null);
    setLastCloudSyncAt(null);
    setActiveSection('overview');
    try {
      await signOutGoogleAccount();
    } catch {
      // Ignore non-fatal sign out errors
    }
    setAuthGateInitialTab('login');
    setAuthGateKey((k) => k + 1);
    setShowRoleGate(true);
    setAuthBanner({
      kind: 'success',
      text: 'Signed out cleanly. Sign back in anytime to sync with Turso Cloud.',
    });
  };

  const updatePref = <K extends keyof UserPreferences>(
    key: K,
    value: UserPreferences[K]
  ) => {
    setPrefs((prev) => ({ ...prev, [key]: value }));
  };

  const handleResetWorkspace = () => {
    localStorage.removeItem('ox-prefs-v4');
    localStorage.removeItem('ox-tasks-v4');
    localStorage.removeItem('ox-exams-v4');
    localStorage.removeItem('ox-mistakes-v4');
    localStorage.removeItem('ox-smart-notes-v4');
    localStorage.removeItem('ox-homework-v4');
    localStorage.removeItem('ox-alarms-v4');
    localStorage.removeItem('ox-syllabus-v4');
    setPrefs(DEFAULT_PREFERENCES);
    setTasks(INITIAL_TASKS);
    setExams(INITIAL_EXAMS);
    setMistakes(INITIAL_MISTAKES);
    setSmartNotes([]);
    setHomework(INITIAL_HOMEWORK);
    setAlarms(INITIAL_ALARMS);
    setSyllabusSummary(null);
  };

  // Workspace Mutations
  const handleAddTask = (task: Omit<StudyTask, 'id'>) => {
    setTasks((prev) => [{ ...task, id: `task-${Date.now()}` }, ...prev]);
  };

  const handleToggleTask = (id: string) => {
    setTasks((prev) =>
      prev.map((tItem) =>
        tItem.id === id
          ? { ...tItem, status: tItem.status === 'completed' ? 'pending' : 'completed' }
          : tItem
      )
    );
  };

  const handleDeleteTask = (id: string) => {
    setTasks((prev) => prev.filter((tItem) => tItem.id !== id));
  };

  const handleRescheduleMissed = () => {
    const tmr = tomorrowIso();
    const tdy = todayIso();
    setTasks((prev) =>
      prev.map((tItem) =>
        tItem.status === 'missed' || (tItem.status === 'pending' && tItem.scheduledDate < tdy)
          ? { ...tItem, status: 'pending', scheduledDate: tmr }
          : tItem
      )
    );
  };

  const handleAddExam = (exam: Omit<ExamEvent, 'id'>) => {
    setExams((prev) => [...prev, { ...exam, id: `exam-${Date.now()}` }]);
  };

  const handleRecordMistake = (
    m: Omit<MistakeRecord, 'id' | 'createdAt' | 'status' | 'correctStreak'>
  ) => {
    setMistakes((prev) => [
      {
        ...m,
        id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        status: 'open',
        correctStreak: 0,
        createdAt: todayIso(),
      },
      ...prev,
    ]);
  };

  const handleOverrideMistakeCategory = (id: string, category: MistakeCategory) => {
    setMistakes((prev) => prev.map((m) => (m.id === id ? { ...m, category } : m)));
  };

  const handleMarkMistakeStreak = (id: string) => {
    setMistakes((prev) => {
      const next = prev.map((m) => {
        if (m.id !== id) return m;
        const streak = m.correctStreak + 1;
        return {
          ...m,
          correctStreak: streak,
          status: streak >= 2 ? ('fixed' as const) : m.status,
        };
      });
      const fixedCount = next.filter((x) => x.status === 'fixed').length;
      setAchievements((achs) =>
        achs.map((a) =>
          a.id === 'ach-4'
            ? {
                ...a,
                progress: Math.min(a.target, fixedCount),
                unlocked: fixedCount >= a.target,
              }
            : a
        )
      );
      return next;
    });
  };

  const handleToggleDomain = (domain: string) => {
    setBlocklist((prev) =>
      prev.map((d) => (d.domain === domain ? { ...d, blocked: !d.blocked } : d))
    );
  };

  const handleAddDomain = (domain: string, category: DistractionDomain['category']) => {
    setBlocklist((prev) =>
      prev.some((d) => d.domain === domain)
        ? prev
        : [{ domain, category, blocked: true }, ...prev]
    );
  };

  const handleRemoveDomain = (domain: string) => {
    setBlocklist((prev) => prev.filter((d) => d.domain !== domain));
  };

  const handleLogFocusSession = useCallback(
    (log: Omit<FocusSessionLog, 'id' | 'timestamp'>) => {
      setFocusLogs((prev) => [
        {
          ...log,
          id: `fl-${Date.now()}`,
          timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
        },
        ...prev,
      ]);
    },
    []
  );

  const handleAddMood = (mood: MoodLevel, energy: number, note: string) => {
    setMoods((prev) => [
      {
        id: `mc-${Date.now()}`,
        mood,
        energy,
        note,
        suggestedPace: MOOD_SUGGESTIONS[mood],
        timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
      },
      ...prev,
    ]);
  };

  const handleAddJournal = (entry: Omit<JournalEntry, 'id' | 'createdAt'>) => {
    setJournal((prev) => [
      {
        ...entry,
        id: `jr-${Date.now()}`,
        createdAt: todayIso(),
      },
      ...prev,
    ]);
  };

  const handleCompleteBreathReset = useCallback(() => {
    setAchievements((prev) =>
      prev.map((a) => (a.id === 'ach-3' ? { ...a, progress: 1, unlocked: true } : a))
    );
  }, []);

  const handleCreateRoom = (name: string, subject: string) => {
    setRooms((prev) => [
      {
        id: `room-${Date.now()}`,
        name,
        subject,
        host: prefs.studentName || 'Student',
        membersCount: 1,
        focusMinutesLeft: 25,
        isReady: true,
        messages: [
          {
            id: `msg-${Date.now()}`,
            sender: prefs.studentName || 'Student',
            text: `Opened sprint room for ${subject}. Let's focus cleanly.`,
            time: new Date().toTimeString().slice(0, 5),
          },
        ],
      },
      ...prev,
    ]);
  };

  const handleToggleRoomReady = (roomId: string) => {
    setRooms((prev) =>
      prev.map((r) => (r.id === roomId ? { ...r, isReady: !r.isReady } : r))
    );
  };

  const handleSendRoomMessage = (roomId: string, sender: string, text: string) => {
    setRooms((prev) =>
      prev.map((r) =>
        r.id === roomId
          ? {
              ...r,
              messages: [
                ...r.messages,
                {
                  id: `m-${Date.now()}`,
                  sender,
                  text,
                  time: new Date().toTimeString().slice(0, 5),
                },
              ],
            }
          : r
      )
    );
  };

  const handleFinishOnboarding = (e: React.FormEvent) => {
    e.preventDefault();
    setPrefs((prev) => ({
      ...prev,
      studentName: onboardName.trim() || 'Student',
      classLevel: onboardClass,
    }));
    handleAddMood(onboardMood, 4, 'Completed OpenExam onboarding check-in.');
    setShowOnboarding(false);
    navigateTo('planner');
  };

  // Autonomous Tool Execution Handler for OpenExam AI v2.4 Agent
  const executeAgentActions = useCallback(
    (actions: AgentToolAction[]): string[] => {
      const summaries: string[] = [];
      const resolveDate = (raw: unknown): string => {
        const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
        if (!s || s === 'today') return todayIso();
        if (s === 'tomorrow') return tomorrowIso();
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
        return todayIso();
      };

      for (const act of actions) {
        const a = act.args || {};

        if (act.name === 'manage_calendar_task') {
          const action = String(a.action || 'add');
          const dateIso = resolveDate(a.dateIso);
          const q = String(a.targetQuery || a.title || '').trim().toLowerCase();

          if (action === 'add') {
            const title = String(a.title || 'Focused Study Block').trim();
            const subject = String(a.subject || 'General Study').trim();
            const rawTag = String(a.tag || 'Focus');
            const tag: StudyTask['tag'] =
              rawTag === 'Practice' || rawTag === 'Review' || rawTag === 'Rest' || rawTag === 'Plan'
                ? rawTag
                : 'Focus';
            const rawPrio = String(a.priority || 'high');
            const priority: StudyTask['priority'] =
              rawPrio === 'medium' || rawPrio === 'low'
                ? rawPrio
                : rawPrio === 'normal'
                  ? 'medium'
                  : rawPrio === 'gentle'
                    ? 'low'
                    : 'high';
            handleAddTask({
              title,
              subject,
              scheduledDate: dateIso,
              timeSlot: String(a.timeSlot || '17:00 – 17:45'),
              minutes: Math.max(15, Math.min(180, Number(a.minutes) || 40)),
              tag,
              status: 'pending',
              priority,
            });
            summaries.push(`Scheduled "${title}" on ${dateIso}`);
          } else if (action === 'reschedule' && q) {
            setTasks((prev) =>
              prev.map((tItem) =>
                tItem.title.toLowerCase().includes(q) || tItem.subject.toLowerCase().includes(q)
                  ? {
                      ...tItem,
                      scheduledDate: dateIso,
                      timeSlot: typeof a.timeSlot === 'string' && a.timeSlot ? a.timeSlot : tItem.timeSlot,
                      status: 'pending',
                    }
                  : tItem
              )
            );
            summaries.push(`Moved matching task to ${dateIso}`);
          } else if (action === 'complete' && q) {
            setTasks((prev) =>
              prev.map((tItem) =>
                tItem.title.toLowerCase().includes(q) || tItem.subject.toLowerCase().includes(q)
                  ? { ...tItem, status: 'completed' }
                  : tItem
              )
            );
            summaries.push(`Completed task matching "${q}"`);
          } else if (action === 'delete' && q) {
            setTasks((prev) =>
              prev.filter(
                (tItem) =>
                  !tItem.title.toLowerCase().includes(q) && !tItem.subject.toLowerCase().includes(q)
              )
            );
            summaries.push(`Removed task matching "${q}"`);
          } else if (action === 'clear_day') {
            setTasks((prev) => prev.filter((tItem) => tItem.scheduledDate !== dateIso));
            summaries.push(`Cleared schedule on ${dateIso}`);
          }
        } else if (act.name === 'manage_exam_countdown') {
          const action = String(a.action || 'add');
          const title = String(a.title || 'Upcoming Exam').trim();
          if (action === 'remove') {
            setExams((prev) => prev.filter((ex) => !ex.title.toLowerCase().includes(title.toLowerCase())));
            summaries.push(`Removed exam "${title}"`);
          } else {
            handleAddExam({
              title,
              subject: String(a.subject || 'General'),
              examDate: resolveDate(a.examDate || tomorrowIso()),
              readinessPct: 72,
              syllabusTopics: Array.isArray(a.syllabusTopics)
                ? a.syllabusTopics.map(String)
                : ['Core Chapters'],
            });
            summaries.push(`Added exam "${title}"`);
          }
        } else if (act.name === 'manage_homework') {
          const action = String(a.action || 'add');
          const title = String(a.title || 'Homework Task').trim();
          if (action === 'complete') {
            setHomework((prev) =>
              prev.map((h) => (h.title.toLowerCase().includes(title.toLowerCase()) ? { ...h, done: true } : h))
            );
            summaries.push(`Marked homework done`);
          } else if (action === 'delete') {
            setHomework((prev) =>
              prev.filter((h) => !h.title.toLowerCase().includes(title.toLowerCase()))
            );
            summaries.push(`Deleted homework "${title}"`);
          } else {
            setHomework((prev) => [
              {
                id: `hw-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                subject: String(a.subject || 'Study'),
                title,
                dueDate: resolveDate(a.dueDate || tomorrowIso()),
                done: false,
              },
              ...prev,
            ]);
            summaries.push(`Added homework "${title}"`);
          }
        } else if (act.name === 'manage_alarm') {
          const action = String(a.action || 'add');
          const label = String(a.label || 'Study Alarm').trim();
          if (action === 'delete') {
            setAlarms((prev) => prev.filter((al) => !al.label.toLowerCase().includes(label.toLowerCase())));
            summaries.push(`Deleted alarm "${label}"`);
          } else if (action === 'toggle') {
            setAlarms((prev) =>
              prev.map((al) =>
                al.label.toLowerCase().includes(label.toLowerCase())
                  ? { ...al, enabled: !al.enabled }
                  : al
              )
            );
            summaries.push(`Toggled alarm "${label}"`);
          } else {
            const rawKind = String(a.kind || 'study');
            const kind: StudyAlarm['kind'] =
              rawKind === 'wakeup' || rawKind === 'school' || rawKind === 'teacher-khata'
                ? rawKind
                : 'study';
            const time24 = /^\d{2}:\d{2}$/.test(String(a.time24 || '')) ? String(a.time24) : '06:00';
            setAlarms((prev) => [
              {
                id: `alm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                label,
                time24,
                kind,
                enabled: true,
              },
              ...prev,
            ]);
            summaries.push(`Set ${time24} alarm "${label}"`);
          }
        } else if (act.name === 'save_smart_note') {
          const title = String(a.title || 'AI Study Note').trim();
          setSmartNotes((prev) => [
            {
              id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              subject: String(a.subject || 'General'),
              title,
              summaryBullets: Array.isArray(a.summaryBullets) ? a.summaryBullets.map(String) : [],
              keyFormulasOrTerms: Array.isArray(a.keyFormulasOrTerms) ? a.keyFormulasOrTerms.map(String) : [],
              examSuggestions: Array.isArray(a.examSuggestions) ? a.examSuggestions.map(String) : [],
              homeworkTasks: Array.isArray(a.homeworkTasks) ? a.homeworkTasks.map(String) : [],
              createdAt: todayIso(),
            },
            ...prev,
          ]);
          summaries.push(`Saved Smart Note "${title}"`);
        } else if (act.name === 'update_syllabus_plan') {
          const rawTerm = String(a.term || 'Half-Yearly');
          const term: SyllabusPlanSummary['term'] =
            rawTerm === 'Annual' || rawTerm === 'Pre-Test / Board' ? rawTerm : 'Half-Yearly';
          const subs = Array.isArray(a.subjects)
            ? a.subjects.map((s) => {
                const o = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
                return {
                  subject: String(o.subject || 'Subject'),
                  examDate: String(o.examDate || tomorrowIso()),
                  chapters: Array.isArray(o.chapters) ? o.chapters.map(String) : [],
                  importantSuggestions: Array.isArray(o.importantSuggestions)
                    ? o.importantSuggestions.map(String)
                    : [],
                };
              })
            : syllabusSummary?.subjects || [];
          setSyllabusSummary({
            term,
            todayTargetSummary: String(a.todayTargetSummary || 'Focused syllabus plan active'),
            subjects: subs,
            updatedAt: todayIso(),
          });
          summaries.push(`Updated Syllabus Plan`);
        } else if (act.name === 'wellbeing_and_focus_action') {
          const action = String(a.action || 'log_mood');
          if (action === 'log_mood') {
            const rawMood = String(a.mood || 'Okay');
            const normalizedMood: MoodLevel =
              rawMood === 'Great' || rawMood === 'Good' || rawMood === 'Okay' || rawMood === 'Low' || rawMood === 'Rough'
                ? rawMood
                : rawMood === 'Steady'
                  ? 'Good'
                  : 'Okay';
            handleAddMood(normalizedMood, Math.max(1, Math.min(5, Number(a.energy) || 4)), String(a.note || 'Logged via OpenExam AI v2.4'));
            summaries.push(`Logged mood (${normalizedMood})`);
          } else if (action === 'add_journal') {
            handleAddJournal({
              title: 'OpenExam AI v2.4 Reflection',
              content: String(a.note || 'Staying calm and consistent.'),
              promptUsed: 'OpenExam AI v2.4 Check-in',
              moodTag: moods[0]?.mood || 'Okay',
            });
            summaries.push(`Saved journal reflection`);
          } else if (action === 'block_website' && a.domain) {
            handleAddDomain(String(a.domain), 'Custom');
            summaries.push(`Blocked ${String(a.domain)}`);
          } else if (action === 'start_focus') {
            if (a.subject) setFocusSubjectHint(String(a.subject));
            navigateTo('focus');
            summaries.push(`Opened Focus Shield`);
          }
        } else if (act.name === 'teacher_workspace_action') {
          const action = String(a.action || '');
          if (action === 'add_fee') {
            const paid = Number(a.amountPaid) || 0;
            const due = Number(a.dueAmount) || 0;
            setFeeRecords((prev) => [
              {
                id: `fee-${Date.now()}`,
                studentName: String(a.studentName || 'Student'),
                rollNumber: '—',
                month: String(a.month || 'Current Month'),
                amountPaid: paid,
                dueAmount: due,
                status: due === 0 ? 'Paid' : paid > 0 ? 'Partial' : 'Due',
                paidDate: todayIso(),
              },
              ...prev,
            ]);
            summaries.push(`Recorded fee for ${String(a.studentName || 'Student')}`);
          } else if (action === 'add_lesson_plan') {
            setLessonPlans((prev) => [
              {
                id: `lp-${Date.now()}`,
                date: tomorrowIso(),
                classLevel: String(a.classLevel || prefs.classLevel),
                subject: String(a.subject || 'Physics'),
                topic: String(a.topic || 'Core Lecture'),
                done: false,
              },
              ...prev,
            ]);
            summaries.push(`Added lesson plan "${String(a.topic || 'Core Lecture')}"`);
          } else if (action === 'add_pending_batch') {
            setPendingBatches((prev) => [
              {
                id: `batch-${Date.now()}`,
                title: String(a.batchTitle || 'Exam Scripts Batch'),
                classLevel: String(a.classLevel || prefs.classLevel),
                subject: String(a.subject || 'Physics'),
                countLeft: Math.max(1, Number(a.countLeft) || 15),
                dueDate: tomorrowIso(),
              },
              ...prev,
            ]);
            summaries.push(`Added pending khata batch`);
          }
        } else if (act.name === 'manage_app_preferences') {
          if (a.theme === 'light' || a.theme === 'dark') {
            updatePref('theme', a.theme);
            summaries.push(`Switched theme to ${a.theme} mode`);
          }
          if (typeof a.language === 'string') {
            const code = a.language.trim().toLowerCase() as UILanguage;
            const matched = LANGUAGES_20.find((l) => l.code === code);
            if (matched) {
              updatePref('language', matched.code);
              summaries.push(`Switched language to ${matched.nativeName}`);
            }
          }
          if (typeof a.dailyTargetMinutes === 'number' && Number.isFinite(a.dailyTargetMinutes)) {
            const mins = Math.max(30, Math.min(480, Math.round(a.dailyTargetMinutes)));
            updatePref('dailyTargetMinutes', mins);
            summaries.push(`Set daily goal to ${mins} min`);
          }
          if (a.openOnboarding === true) {
            setShowOnboarding(true);
            summaries.push('Opened quick onboarding');
          }
          if (a.replayIntro === true) {
            void handleReplayFullscreen();
            summaries.push('Replaying fullscreen intro');
          }
        } else if (act.name === 'navigate_to_section') {
          const allowedSections: AppSection[] = [
            'overview',
            'planner',
            'ai',
            'exams',
            'classroom',
            'focus',
            'wellbeing',
            'community',
            'leaderboard',
            'profile',
            'teacher-grader',
            'teacher-analytics',
            'teacher-papers',
            'teacher-school',
            'teacher-suite',
          ];
          const rawSection = String(a.section || 'overview') as AppSection;
          const section: AppSection = allowedSections.includes(rawSection) ? rawSection : 'overview';
          const rawSubHint = String(a.subHint || '').toLowerCase();
          const subHint = rawSubHint === 'homework' ? 'schedule' : rawSubHint;
          if (
            section === 'planner' &&
            (subHint === 'youtube' ||
              subHint === 'syllabus' ||
              subHint === 'notes' ||
              subHint === 'alarms' ||
              subHint === 'schedule')
          ) {
            setPlannerTabHint({ tab: subHint, key: Date.now() });
          } else if (
            section === 'exams' &&
            (subHint === 'exam' || subHint === 'mirror' || subHint === 'lab' || subHint === 'mistakes')
          ) {
            setExamSubTabHint(subHint);
          }
          navigateTo(section);
          summaries.push(`Opened ${section}`);
        }
      }

      return summaries;
    },
    [prefs.classLevel, syllabusSummary?.subjects]
  );

  // Derived metrics for HeroObservatory & LeaderboardHub
  const latestMood = moods[0]?.mood || 'Okay';
  const completedTasksToday = useMemo(
    () => tasks.filter((tItem) => tItem.status === 'completed'),
    [tasks]
  );
  const focusMinutesToday = useMemo(
    () => focusLogs.reduce((s, f) => s + (Number(f.completedMinutes) || 0), 0),
    [focusLogs]
  );
  const todayStudyMinutes = useMemo(
    () =>
      completedTasksToday.reduce((s, tItem) => s + (Number(tItem.minutes) || 0), 0) +
      focusMinutesToday,
    [completedTasksToday, focusMinutesToday]
  );
  const pendingHomeworkCount = useMemo(
    () => homework.filter((h) => !h.done).length,
    [homework]
  );
  const nextAlarmLabel = useMemo(() => {
    const active = alarms.find((a) => a.enabled);
    return active ? `${active.time24} · ${active.label}` : t.noActiveAlarm;
  }, [alarms, t.noActiveAlarm]);
  const pendingKhatasCount = useMemo(
    () => pendingBatches.reduce((s, b) => s + Math.max(0, b.countLeft), 0),
    [pendingBatches]
  );
  const nextLessonTitle = useMemo(() => {
    const next = lessonPlans.find((l) => !l.done);
    return next ? `${next.subject}: ${next.topic}` : 'Add tomorrow lesson plan';
  }, [lessonPlans]);

  const studentAccuracyPct = useMemo(() => {
    const fixed = mistakes.filter((m) => m.status === 'fixed').length;
    const total = Math.max(1, mistakes.length);
    return Math.min(98, Math.max(68, Math.round(70 + (fixed / total) * 28)));
  }, [mistakes]);

  const isAuthGateOpen = !showSplash && (userRole === null || showRoleGate);

  return (
    <div className="relative min-h-screen flex flex-col overflow-x-clip">
      {/* Role-Themed Tri-Chromatic 3D Background Canvas (only active inside workspace) */}
      {!showSplash && !isAuthGateOpen && (
        <Background3DCanvas
          reduceMotion={prefs.reduceMotion}
          themeMode={prefs.theme}
          role={effectiveRole}
          intensity={prefs.bg3dIntensity}
        />
      )}

      <div className="relative z-10 min-h-screen flex flex-col">
        {/* Liquid Glass Intro Loader (Synced directly to Light / Dark main theme) */}
        <AnimatePresence>
          {showSplash && (
            <motion.div
              key={`splash-${splashKey}`}
              initial={{ opacity: 1 }}
              exit={{
                opacity: 0,
                scale: 1.03,
                transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
              }}
              className="fixed inset-0 z-50"
            >
              {(() => {
                let countryCode: string | null = authUser?.profile?.countryCode ?? null;
                let countryName: string | null = authUser?.profile?.country ?? null;
                if (!countryCode && !countryName) {
                  try {
                    const savedCampus = localStorage.getItem('ox-campus-location-v4');
                    if (savedCampus) {
                      const parsed = JSON.parse(savedCampus) as {
                        countryCode?: string;
                        countryName?: string;
                      };
                      countryCode = parsed.countryCode || null;
                      countryName = parsed.countryName || null;
                    }
                  } catch {
                    // Ignore
                  }
                }
                if (!countryCode && !countryName) {
                  try {
                    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
                    const tzMap: Record<string, string> = {
                      'Asia/Dhaka': 'BD',
                      'Asia/Kolkata': 'IN',
                      'Asia/Calcutta': 'IN',
                      'Asia/Karachi': 'PK',
                      'Asia/Riyadh': 'SA',
                      'Asia/Dubai': 'AE',
                      'Africa/Cairo': 'EG',
                      'Asia/Tokyo': 'JP',
                      'Asia/Seoul': 'KR',
                      'Asia/Shanghai': 'CN',
                      'Asia/Kuala_Lumpur': 'MY',
                      'Asia/Jakarta': 'ID',
                      'Asia/Bangkok': 'TH',
                      'Asia/Ho_Chi_Minh': 'VN',
                      'Asia/Saigon': 'VN',
                      'Europe/Berlin': 'DE',
                      'Europe/Paris': 'FR',
                      'Europe/Madrid': 'ES',
                      'Europe/Rome': 'IT',
                      'Europe/Istanbul': 'TR',
                      'Europe/Moscow': 'RU',
                      'America/Sao_Paulo': 'BR',
                    };
                    countryCode = tzMap[tz] || null;
                  } catch {
                    // Ignore
                  }
                }
                return (
                  <HelloLoader
                    config={{
                      ...DEFAULT_LOADER_CONFIG,
                      loop: false,
                      theme: prefs.theme === 'light' ? 'light' : 'navy',
                    }}
                    isPlaying={true}
                    runKey={splashKey}
                    isFullscreen={true}
                    enableAudio={true}
                    isLoggedIn={Boolean(authUser)}
                    userCountryCode={countryCode}
                    userCountryName={countryName}
                    userLanguageId={prefs.language}
                    onComplete={handleSplashComplete}
                    onSkip={handleSplashComplete}
                    onToggleTheme={() =>
                      updatePref('theme', prefs.theme === 'dark' ? 'light' : 'dark')
                    }
                  />
                );
              })()}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Initial Account, Verification & Role Gate (Student / Teacher / Guest ID) */}
        {!showSplash && (userRole === null || showRoleGate) && (
          <RoleSelectorGate
            key={authGateKey}
            initialTab={authGateInitialTab}
            language={prefs.language}
            currentRole={userRole}
            authUser={authUser}
            guestId={guestId}
            workspaceSnapshot={workspaceSnapshot}
            onAuthSuccess={handleAuthSuccess}
            onContinueAsGuest={(roleChoice) => handleSelectRole(roleChoice)}
            onSelectRoleOnly={(roleChoice) => handleSelectRole(roleChoice)}
            onClose={() => {
              if (userRole !== null) {
                setShowRoleGate(false);
              }
            }}
          />
        )}

        {/* Google Maps Platform Quota Exceeded Sticky Banner */}
        {gmapsQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm sticky top-0 z-50 shadow-sm flex flex-wrap items-center justify-center gap-3">
            <div className="flex items-center gap-2 text-center">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
              <span>
                Google Maps Platform quota reached. If you are the app owner, visit{' '}
                <a
                  href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold text-amber-950 hover:text-amber-800"
                >
                  maps developer site
                </a>{' '}
                for instructions to update your account.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setGmapsQuotaExceeded(false)}
              className="px-2.5 py-0.5 rounded-md bg-amber-900/10 hover:bg-amber-900/20 text-amber-950 font-semibold text-xs cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Verification / Cloud Auth Banner (Auto-dismissing compact toast) */}
        {authBanner && !showSplash && (
          <div className="fixed top-[62px] sm:top-20 inset-x-2.5 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-40 sm:w-[min(560px,calc(100%-32px))] oe-win-static px-3.5 py-2 shadow-xl flex items-center justify-between gap-2.5 border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)]/95">
            <span
              className={`text-[11px] sm:text-xs font-semibold leading-snug ${
                authBanner.kind === 'error'
                  ? 'text-rose-600 dark:text-rose-300'
                  : 'text-emerald-600 dark:text-emerald-300'
              }`}
            >
              {authBanner.text}
            </span>
            <button
              type="button"
              onClick={() => setAuthBanner(null)}
              className="text-[11px] sm:text-xs font-bold text-[var(--oe-muted)] hover:text-[var(--oe-ink)] cursor-pointer shrink-0 px-1.5 py-1"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Active Ringing Web Audio Alarm Floating Banner */}
        {ringingAlarm && (
          <div className="fixed bottom-20 inset-x-3 sm:inset-x-auto sm:right-5 z-50 sm:max-w-sm oe-win-static bg-[var(--oe-bg-elevated)] border-2 border-[var(--oe-coral)] p-4 shadow-2xl space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[var(--oe-coral)] font-display font-extrabold text-sm">
                <Bell className="w-4 h-4 animate-bounce" />
                <span>Alarm · {ringingAlarm.time24}</span>
              </div>
              <button
                type="button"
                onClick={() => setRingingAlarm(null)}
                className="oe-btn-coral px-3 py-1.5 text-xs cursor-pointer"
              >
                Dismiss
              </button>
            </div>
            <p className="text-sm font-semibold text-[var(--oe-ink)]">
              {ringingAlarm.label}
            </p>
          </div>
        )}

        {!showSplash && !isAuthGateOpen && (
          <>
            {/* Single-Row Optical Liquid Glass Floating Navigation Bar */}
            <header
              role="banner"
              className="fixed top-2.5 sm:top-3 inset-x-2 sm:inset-x-4 xl:inset-x-auto xl:left-1/2 xl:-translate-x-1/2 z-40 xl:w-[min(1280px,calc(100%-24px))]"
            >
          <div className="relative flex items-center justify-between gap-2 sm:gap-3 px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-full bg-[var(--oe-header-bg)] text-[var(--oe-ink)] backdrop-blur-2xl shadow-[0_12px_36px_rgba(15,23,42,0.16)] dark:shadow-[0_14px_38px_rgba(0,0,0,0.5)] border border-[var(--oe-line)]">
            {/* Pixel-Art Sparkle Loop Across Header */}
            <HeaderPixieLoop
              themeMode={prefs.theme}
              role={effectiveRole}
              reduceMotion={prefs.reduceMotion}
            />
            <div aria-hidden="true" className="oe-aurora-sweep-line pointer-events-none absolute inset-x-6 top-0 h-[1.5px] rounded-full opacity-85" />

            {/* Left: Brand Wordmark with Subtle Loop Shimmer */}
            <button
              type="button"
              onClick={() => navigateTo('overview')}
              className="relative z-10 flex items-center gap-1.5 sm:gap-2 pl-0.5 pr-1 shrink-0 whitespace-nowrap cursor-pointer"
            >
              <img
                src={LOGO_ASSET_PATH}
                alt="OpenExam AI"
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg object-cover bg-white ring-1 ring-[var(--oe-line)] shrink-0 shadow-sm"
              />
              <span
                aria-label="OpenExam AI"
                className="font-display font-extrabold text-[13px] sm:text-[15px] tracking-tight whitespace-nowrap inline-flex items-center"
              >
                {'OpenExam'.split('').map((ch, idx) => (
                  <span
                    key={`oe-c-${idx}`}
                    aria-hidden="true"
                    className="oe-brand-text-loop oe-brand-letter-wave"
                    style={{ animationDelay: `${idx * 75}ms` }}
                  >
                    {ch}
                  </span>
                ))}
                <span className="hidden min-[340px]:inline-flex items-center">
                  <span aria-hidden="true" className="w-[0.26em]" />
                  {'AI'.split('').map((ch, idx) => (
                    <span
                      key={`oe-ai-${idx}`}
                      aria-hidden="true"
                      className="oe-brand-text-loop oe-brand-letter-wave"
                      style={{ animationDelay: `${(8 + idx) * 75}ms` }}
                    >
                      {ch}
                    </span>
                  ))}
                </span>
              </span>
            </button>

            {/* Center: Concise Single-Row Workspace Links (Desktop xl+) */}
            <nav
              role="navigation"
              aria-label="Primary Workspace Navigation"
              className="relative z-10 hidden xl:flex items-center justify-center gap-0.5 2xl:gap-1 min-w-0 flex-1"
            >
              <div className="flex items-center gap-0.5 2xl:gap-1 min-w-0 overflow-x-auto no-scrollbar">
                {primaryNavItems.map((item, idx) => {
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTo(item.id)}
                      className={`oe-nav-pill px-2.5 2xl:px-3 py-1.5 rounded-full text-[11.5px] 2xl:text-xs font-display font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? effectiveRole === 'teacher'
                            ? 'bg-gradient-to-r from-[#E11D48] to-[#F59E0B] text-white shadow-sm'
                            : 'bg-[var(--oe-cyan)] text-white shadow-sm'
                          : 'text-[var(--oe-muted)] hover:text-[var(--oe-ink)] hover:bg-[var(--oe-cyan)]/10'
                      }`}
                    >
                      <span
                        className={active ? 'oe-nav-text-loop-active' : 'oe-nav-text-loop'}
                        style={{ animationDelay: `${idx * 220}ms` }}
                      >
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Student Extra Tools Popover (Focus, Wellbeing, Community) */}
              {effectiveRole === 'student' && (
                <div className="relative shrink-0" ref={moreMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen((v) => !v);
                      setLangMenuOpen(false);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 2xl:px-3 py-1.5 rounded-full text-[11.5px] 2xl:text-xs font-display font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      ['focus', 'wellbeing', 'community'].includes(activeSection)
                        ? 'bg-[var(--oe-violet)] text-white'
                        : 'text-[var(--oe-muted)] hover:text-[var(--oe-ink)] hover:bg-[var(--oe-cyan)]/10'
                    }`}
                  >
                    <span>{t.moreLabel}</span>
                    <ChevronDown className="w-3 h-3" />
                  </button>

                  {moreMenuOpen && (
                    <div className="absolute right-0 mt-3 w-52 rounded-2xl bg-[var(--oe-bg-elevated)] border border-[var(--oe-line)] shadow-2xl p-1.5 z-50 space-y-1">
                      {(
                        [
                          { id: 'focus', label: t.navFocus },
                          { id: 'wellbeing', label: t.navWellbeing },
                          { id: 'community', label: t.navCommunity },
                        ] as const
                      ).map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => navigateTo(sub.id)}
                          className={`w-full text-left px-3 py-2 rounded-xl text-xs font-display font-semibold cursor-pointer ${
                            activeSection === sub.id
                              ? 'bg-[var(--oe-cyan)] text-white'
                              : 'text-[var(--oe-ink)] hover:bg-[var(--oe-cyan)]/10'
                          }`}
                        >
                          {sub.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </nav>

            {/* Right: Light/Dark Mode Toggle + 20-Language Dropdown + Role + Profile + Mobile Menu */}
            <div className="relative z-10 flex items-center gap-1 sm:gap-1.5 shrink-0">
              {/* Light / Dark Mode Switch */}
              <button
                type="button"
                onClick={() => updatePref('theme', prefs.theme === 'dark' ? 'light' : 'dark')}
                aria-label={prefs.theme === 'dark' ? t.lightMode : t.darkMode}
                title={prefs.theme === 'dark' ? t.lightMode : t.darkMode}
                className="inline-flex items-center justify-center gap-1 w-8 h-8 sm:w-auto sm:h-9 sm:px-2.5 rounded-full border border-[var(--oe-line)] bg-[var(--oe-surface)] text-xs font-display font-bold text-[var(--oe-ink)] hover:border-[var(--oe-cyan)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {prefs.theme === 'dark' ? (
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-indigo-600" />
                )}
                <span className="hidden 2xl:inline">
                  {prefs.theme === 'dark' ? t.lightMode : t.darkMode}
                </span>
              </button>

              {/* Working 20-Language Selector Dropdown */}
              <div className="relative" ref={langMenuRef}>
                <button
                  type="button"
                  aria-expanded={langMenuOpen}
                  aria-haspopup="listbox"
                  onClick={() => {
                    setLangMenuOpen((v) => !v);
                    setMoreMenuOpen(false);
                  }}
                  aria-label="Choose interface language"
                  className="inline-flex items-center gap-1 px-2 sm:px-2.5 h-8 sm:h-9 rounded-full border border-[var(--oe-line)] bg-[var(--oe-surface)] text-[11px] sm:text-xs font-display font-bold text-[var(--oe-ink)] hover:border-[var(--oe-cyan)] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5 text-[var(--oe-cyan)] shrink-0" />
                  <span>{langMeta.shortCode}</span>
                  <ChevronDown className="hidden sm:block w-3 h-3 opacity-70" />
                </button>

                {langMenuOpen && (
                  <div
                    role="listbox"
                    aria-label="20 Global Languages"
                    className="absolute right-0 mt-3 w-[min(19rem,calc(100vw-24px))] sm:w-80 max-h-[65dvh] overflow-y-auto rounded-2xl bg-[var(--oe-bg-elevated)] border border-[var(--oe-line)] shadow-2xl p-2 z-50 grid grid-cols-2 gap-1"
                  >
                    {LANGUAGES_20.map((lang) => {
                      const active = prefs.language === lang.code;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => {
                            updatePref('language', lang.code);
                            setLangMenuOpen(false);
                          }}
                          className={`text-left px-2.5 py-2 rounded-xl text-xs transition-colors flex items-center justify-between gap-1 cursor-pointer ${
                            active
                              ? 'bg-[var(--oe-cyan)] text-white font-bold'
                              : 'text-[var(--oe-ink)] hover:bg-[var(--oe-cyan)]/10'
                          }`}
                        >
                          <span className="truncate">{lang.nativeName}</span>
                          <span className="font-mono text-[10px] opacity-75 shrink-0">
                            {lang.shortCode}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Profile, Account & Role Settings Button */}
              <button
                type="button"
                onClick={() => navigateTo('profile')}
                aria-label={t.navProfile}
                title={
                  authUser
                    ? `${t.navProfile} · ${authUser.email} (${effectiveRole === 'teacher' ? t.teacherRole : t.studentRole})`
                    : `${t.navProfile} · Guest (${guestId})`
                }
                className={`relative inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full border shrink-0 cursor-pointer transition-colors ${
                  activeSection === 'profile'
                    ? 'bg-[var(--oe-cyan)] text-white border-transparent'
                    : 'border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)]'
                }`}
              >
                {prefs.avatarDataUrl ? (
                  <img
                    src={prefs.avatarDataUrl}
                    alt={prefs.studentName || 'Profile'}
                    className="w-full h-full rounded-full object-cover"
                  />
                ) : (
                  <User className="w-3.5 h-3.5" />
                )}
                <span
                  aria-hidden="true"
                  className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-[var(--oe-bg-elevated)] ${
                    authUser ? 'bg-emerald-500' : 'bg-amber-400'
                  }`}
                />
              </button>

              {/* Mobile & Tablet Hamburger */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Toggle navigation menu"
                className="xl:hidden inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)] shrink-0 cursor-pointer"
              >
                {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </header>

        {/* Responsive Mobile & Tablet Drawer Menu (Works in both Light & Dark Modes) */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-30 bg-[var(--oe-bg)]/95 backdrop-blur-2xl text-[var(--oe-ink)] pt-20 sm:pt-24 px-4 sm:px-8 pb-[max(2rem,env(safe-area-inset-bottom))] flex flex-col gap-3 overflow-y-auto xl:hidden">
            <div className="max-w-2xl w-full mx-auto flex flex-col gap-3">
              {/* Featured Agent Quick Launch */}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setAgentOpen(true);
                }}
                className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-[#0284C7] via-[#4F46E5] to-[#E11D48] text-white font-display font-extrabold text-sm flex items-center justify-between shadow-lg cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5">
                  <img
                    src={LOGO_ASSET_PATH}
                    alt="OpenExam AI v2.4"
                    className="w-7 h-7 rounded-full object-cover ring-1 ring-white/50 bg-white"
                  />
                  <span>OpenExam AI v2.4 · Free Agent</span>
                </span>
                <span className="text-[11px] font-mono opacity-90">Launch</span>
              </button>

              <PWAInstallButton
                variant="drawer"
                label="Install OpenExam AI mobile App"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(
                  effectiveRole === 'teacher'
                    ? [
                        { id: 'overview' as AppSection, label: t.navHome },
                        { id: 'teacher-grader' as AppSection, label: t.navGrader },
                        { id: 'teacher-analytics' as AppSection, label: t.navMarksheet },
                        { id: 'teacher-papers' as AppSection, label: t.navPapers },
                        { id: 'teacher-school' as AppSection, label: t.navSchool },
                        { id: 'teacher-suite' as AppSection, label: t.navTeacherSuite },
                        { id: 'classroom' as AppSection, label: `Google ${t.navClassroom}` },
                        { id: 'leaderboard' as AppSection, label: t.navLeaderboard },
                        { id: 'community' as AppSection, label: t.navCommunity },
                        { id: 'profile' as AppSection, label: t.navProfile },
                      ]
                    : [
                        { id: 'overview' as AppSection, label: t.navHome },
                        { id: 'planner' as AppSection, label: t.navPlanner },
                        { id: 'ai' as AppSection, label: t.navAI },
                        { id: 'exams' as AppSection, label: t.navExams },
                        { id: 'classroom' as AppSection, label: `Google ${t.navClassroom}` },
                        { id: 'leaderboard' as AppSection, label: t.navLeaderboard },
                        { id: 'focus' as AppSection, label: t.navFocus },
                        { id: 'wellbeing' as AppSection, label: t.navWellbeing },
                        { id: 'community' as AppSection, label: t.navCommunity },
                        { id: 'profile' as AppSection, label: t.navProfile },
                      ]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`min-h-[48px] text-left font-display text-base sm:text-lg font-extrabold py-3 px-4 rounded-2xl border cursor-pointer ${
                      activeSection === item.id
                        ? 'bg-[var(--oe-cyan)] text-white border-transparent'
                        : 'bg-[var(--oe-surface)] text-[var(--oe-ink)] border-[var(--oe-line)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Mobile & Tablet 20-Language Picker inside Drawer */}
              <div className="mt-1 p-3.5 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-surface)] space-y-2">
                <div className="flex items-center justify-between text-xs font-display font-bold text-[var(--oe-cyan)]">
                  <span className="inline-flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5" />
                    <span>{t.languageLabel} (20)</span>
                  </span>
                  <span>{langMeta.nativeName}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 max-h-48 overflow-y-auto">
                  {LANGUAGES_20.map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => {
                        updatePref('language', lang.code);
                      }}
                      className={`min-h-[38px] px-2.5 py-2 rounded-xl text-xs text-left flex items-center justify-between gap-1 cursor-pointer ${
                        prefs.language === lang.code
                          ? 'bg-[var(--oe-cyan)] text-white font-bold'
                          : 'bg-[var(--oe-bg-elevated)] text-[var(--oe-ink)] border border-[var(--oe-line)]'
                      }`}
                    >
                      <span className="truncate">{lang.nativeName}</span>
                      <span className="font-mono text-[10px] opacity-75">{lang.shortCode}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleReplayFullscreen();
                }}
                className="mt-1 oe-btn-ink inline-flex items-center justify-center gap-2 py-3 text-sm font-display font-bold cursor-pointer"
              >
                <Maximize2 className="w-4 h-4 text-[var(--oe-cyan)]" />
                <span>{t.replayIntro}</span>
              </button>

              <div className="pt-2 flex items-center gap-2 border-t border-[var(--oe-line)]/50">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigateTo('profile');
                  }}
                  className="flex-1 oe-btn-ink inline-flex items-center justify-center gap-2 py-2.5 text-xs font-display font-bold cursor-pointer"
                >
                  <User className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
                  <span className="truncate">{authUser ? authUser.name : `Guest (${guestId})`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void handleSignOut();
                  }}
                  className="oe-btn-ink inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-display font-bold text-rose-500 cursor-pointer hover:bg-rose-500/10"
                >
                  <span>Log Out</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Workspace Stage */}
        <main role="main" className={`flex-1 ${activeSection === 'overview' ? '' : 'pt-20 sm:pt-24'}`}>
          {activeSection === 'overview' && (
            <>
              <HeroObservatory
                language={prefs.language}
                role={effectiveRole}
                themeMode={prefs.theme}
                reduceMotion={prefs.reduceMotion}
                studentName={prefs.studentName}
                todayStudyMinutes={todayStudyMinutes}
                dailyTargetMinutes={prefs.dailyTargetMinutes}
                pendingHomeworkCount={pendingHomeworkCount}
                nextAlarmLabel={nextAlarmLabel}
                userRank={userRank}
                pendingKhatasCount={pendingKhatasCount}
                nextLessonTitle={nextLessonTitle}
                onNavigate={navigateTo}
                onOpenConceptLab={() => openExamSubTab('lab')}
                onOpenOnboarding={() => setShowOnboarding(true)}
                onReplayIntro={handleReplayFullscreen}
              />
              <LandingOverview
                language={prefs.language}
                role={effectiveRole}
                onNavigateSection={navigateTo}
                onOpenExamSubTab={openExamSubTab}
                onStartOnboarding={() => setShowOnboarding(true)}
              />
            </>
          )}

          {activeSection === 'planner' && (
            <StudyPlanner
              language={prefs.language}
              classLevel={prefs.classLevel}
              tasks={tasks}
              exams={exams}
              latestMood={latestMood}
              syllabusSummary={syllabusSummary}
              smartNotes={smartNotes}
              homework={homework}
              alarms={alarms}
              onSaveSyllabusSummary={(summary) => {
                setSyllabusSummary(summary);
                void notifyImportantEmail(
                  'syllabus_plan',
                  'New Study Plan & Exam Routine Saved',
                  summary.todayTargetSummary || 'Your AI syllabus roadmap has been saved to Turso Cloud.',
                  [`Exam Term: ${summary.term}`, `Subjects Covered: ${summary.subjects.length}`]
                );
              }}
              onAddSmartNote={(note) => setSmartNotes((prev) => [note, ...prev])}
              onDeleteSmartNote={(id) =>
                setSmartNotes((prev) => prev.filter((n) => n.id !== id))
              }
              onAddHomework={(hw) =>
                setHomework((prev) => [{ ...hw, id: `hw-${Date.now()}` }, ...prev])
              }
              onToggleHomework={(id) =>
                setHomework((prev) =>
                  prev.map((h) => (h.id === id ? { ...h, done: !h.done } : h))
                )
              }
              onDeleteHomework={(id) =>
                setHomework((prev) => prev.filter((h) => h.id !== id))
              }
              onAddAlarm={(alm) =>
                setAlarms((prev) => [{ ...alm, id: `alm-${Date.now()}` }, ...prev])
              }
              onToggleAlarm={(id) =>
                setAlarms((prev) =>
                  prev.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a))
                )
              }
              onDeleteAlarm={(id) =>
                setAlarms((prev) => prev.filter((a) => a.id !== id))
              }
              onAddTask={handleAddTask}
              onToggleTask={handleToggleTask}
              onDeleteTask={handleDeleteTask}
              onRescheduleMissed={handleRescheduleMissed}
              onAddExam={handleAddExam}
              onOpenFocusWithSubject={(subj) => {
                setFocusSubjectHint(subj);
                navigateTo('focus');
              }}
              externalToolTabHint={plannerTabHint}
            />
          )}

          {activeSection === 'ai' && (
            <StudyAI
              language={prefs.language}
              classLevel={prefs.classLevel}
              latestMood={latestMood}
              exams={exams}
              mistakes={mistakes}
              syllabusSummary={syllabusSummary}
              onOpenAgent={() => setAgentOpen(true)}
            />
          )}

          {activeSection === 'exams' && (
            <ExamCenter
              language={prefs.language}
              initialSubTab={examSubTabHint}
              targetGpa={prefs.targetGpa}
              mistakes={mistakes}
              parentMode={prefs.parentMode}
              hideAnswersForParent={prefs.hideAnswersForParent}
              onToggleParentMode={() => updatePref('parentMode', !prefs.parentMode)}
              onToggleHideAnswers={() =>
                updatePref('hideAnswersForParent', !prefs.hideAnswersForParent)
              }
              onRecordMistake={handleRecordMistake}
              onOverrideMistakeCategory={handleOverrideMistakeCategory}
              onMarkMistakeStreak={handleMarkMistakeStreak}
            />
          )}

          {activeSection === 'classroom' && (
            <GoogleClassroomHub
              language={prefs.language}
              role={effectiveRole}
              userEmail={authUser?.email}
              userName={prefs.studentName || authUser?.name}
              studyTasks={tasks}
              exams={exams}
              smartNotes={smartNotes}
              onAddTask={handleAddTask}
              onImportHomework={(hw) =>
                setHomework((prev) => [{ ...hw, id: `hw-${Date.now()}` }, ...prev])
              }
              onOpenPlanner={() => navigateTo('planner')}
            />
          )}

          {activeSection === 'focus' && (
            <FocusShield
              language={prefs.language}
              activeSubject={focusSubjectHint}
              blocklist={blocklist}
              logs={focusLogs}
              onToggleDomain={handleToggleDomain}
              onAddDomain={handleAddDomain}
              onRemoveDomain={handleRemoveDomain}
              onLogSession={handleLogFocusSession}
            />
          )}

          {activeSection === 'wellbeing' && (
            <WellbeingSanctuary
              language={prefs.language}
              moods={moods}
              journal={journal}
              journalLocked={prefs.journalLocked}
              journalPin={prefs.journalPin}
              onAddMood={handleAddMood}
              onAddJournal={handleAddJournal}
              onToggleJournalLock={(locked) => updatePref('journalLocked', locked)}
              onCompleteBreathReset={handleCompleteBreathReset}
            />
          )}

          {activeSection === 'community' && (
            <CommunityHub
              language={prefs.language}
              rooms={rooms}
              achievements={achievements}
              studentName={prefs.studentName}
              onCreateRoom={handleCreateRoom}
              onToggleRoomReady={handleToggleRoomReady}
              onSendRoomMessage={handleSendRoomMessage}
            />
          )}

          {activeSection === 'leaderboard' && (
            <LeaderboardHub
              language={prefs.language}
              studentName={prefs.studentName}
              classLevel={prefs.classLevel}
              schoolName={prefs.schoolName}
              todayStudyMinutes={todayStudyMinutes}
              topicsDoneToday={completedTasksToday.length}
              accuracyPct={studentAccuracyPct}
              streakDays={7}
              onSyncComplete={(rank) => setUserRank(rank)}
            />
          )}

          {activeSection === 'profile' && (
            <ProfileHub
              language={prefs.language}
              role={effectiveRole}
              prefs={prefs}
              authUser={authUser}
              guestId={guestId}
              lastCloudSyncAt={lastCloudSyncAt}
              todayStudyMinutes={todayStudyMinutes}
              userRank={userRank}
              onUpdatePref={updatePref}
              onSelectRole={handleSelectRole}
              onOpenAuthModal={() => {
                setAuthGateInitialTab('login');
                setAuthGateKey((k) => k + 1);
                setShowRoleGate(true);
              }}
              onSyncCloudNow={syncWorkspaceToCloud}
              onSendEmailSummary={() =>
                notifyImportantEmail(
                  'cloud_backup',
                  'Your OpenExam AI Progress Summary',
                  `Here is your current academic snapshot from OpenExam AI (${effectiveRole} mode).`,
                  [
                    `Study Today: ${todayStudyMinutes} minutes`,
                    `Open Study Tasks: ${tasks.filter((x) => x.status !== 'completed').length}`,
                    `Saved Smart Notes: ${smartNotes.length}`,
                    `Graded Khatas: ${gradedKhatas.length + fullKhatas.length}`,
                  ]
                )
              }
              onSignOut={handleSignOut}
              onResetWorkspace={handleResetWorkspace}
              onImportBackupJson={(map) => {
                if (map['ox-prefs-v4']) setPrefs(map['ox-prefs-v4'] as UserPreferences);
                if (map['ox-tasks-v4']) setTasks(map['ox-tasks-v4'] as StudyTask[]);
                if (map['ox-exams-v4']) setExams(map['ox-exams-v4'] as ExamEvent[]);
                if (map['ox-homework-v4']) setHomework(map['ox-homework-v4'] as HomeworkItem[]);
                if (map['ox-alarms-v4']) setAlarms(map['ox-alarms-v4'] as StudyAlarm[]);
              }}
            />
          )}

          {(activeSection === 'teacher-grader' ||
            activeSection === 'teacher-analytics' ||
            activeSection === 'teacher-papers' ||
            activeSection === 'teacher-school' ||
            activeSection === 'teacher-suite') && (
            <TeacherPortal
              activeTab={activeSection}
              language={prefs.language}
              schoolName={prefs.schoolName}
              answerKeys={teacherKeys}
              gradedKhatas={gradedKhatas}
              fullKhatas={fullKhatas}
              pendingBatches={pendingBatches}
              feeRecords={feeRecords}
              lessonPlans={lessonPlans}
              onAddAnswerKey={(k) => setTeacherKeys((prev) => [k, ...prev])}
              onSaveGradedKhata={(rec) => {
                setGradedKhatas((prev) => [rec, ...prev]);
                void notifyImportantEmail(
                  'khata_graded',
                  `Graded Script Saved: ${rec.studentName}`,
                  `OMR / MCQ khata graded for ${rec.studentName} (Roll ${rec.rollNumber}).`,
                  [`Subject: ${rec.subject}`, `Score: ${rec.finalScore}/${rec.totalQuestions} (${rec.percentage}%)`]
                );
              }}
              onDeleteGradedKhata={(id) =>
                setGradedKhatas((prev) => prev.filter((k) => k.id !== id))
              }
              onSaveFullKhata={(rec) => {
                setFullKhatas((prev) => [rec, ...prev]);
                void notifyImportantEmail(
                  'khata_graded',
                  `Full Exam Khata Graded: ${rec.studentName}`,
                  `Written & MCQ evaluation saved for ${rec.studentName} (Roll ${rec.rollNumber}).`,
                  [`Subject: ${rec.subject}`, `Result: ${rec.scoredMarks}/${rec.maxMarks} (${rec.letterGrade})`]
                );
              }}
              onDeleteFullKhata={(id) =>
                setFullKhatas((prev) => prev.filter((k) => k.id !== id))
              }
              onAddBatch={(b) =>
                setPendingBatches((prev) => [{ ...b, id: `batch-${Date.now()}` }, ...prev])
              }
              onUpdateBatchCount={(id, delta) =>
                setPendingBatches((prev) =>
                  prev.map((b) =>
                    b.id === id ? { ...b, countLeft: Math.max(0, b.countLeft + delta) } : b
                  )
                )
              }
              onDeleteBatch={(id) =>
                setPendingBatches((prev) => prev.filter((b) => b.id !== id))
              }
              onAddAlarm={(alm) =>
                setAlarms((prev) => [{ ...alm, id: `alm-${Date.now()}` }, ...prev])
              }
              onAddFeeRecord={(rec) =>
                setFeeRecords((prev) => [{ ...rec, id: `fee-${Date.now()}` }, ...prev])
              }
              onToggleFeePaid={(id) =>
                setFeeRecords((prev) =>
                  prev.map((f) =>
                    f.id === id
                      ? { ...f, amountPaid: f.amountPaid + f.dueAmount, dueAmount: 0, status: 'Paid' }
                      : f
                  )
                )
              }
              onDeleteFeeRecord={(id) =>
                setFeeRecords((prev) => prev.filter((f) => f.id !== id))
              }
              onAddLessonPlan={(lp) =>
                setLessonPlans((prev) => [{ ...lp, id: `lp-${Date.now()}` }, ...prev])
              }
              onToggleLessonDone={(id) =>
                setLessonPlans((prev) =>
                  prev.map((l) => (l.id === id ? { ...l, done: !l.done } : l))
                )
              }
              onDeleteLessonPlan={(id) =>
                setLessonPlans((prev) => prev.filter((l) => l.id !== id))
              }
              onNavigateTab={(tab) => navigateTo(tab)}
              onOpenClassroom={() => navigateTo('classroom')}
            />
          )}
        </main>

        {/* Dual-Theme Animated Liquid Glass Footer */}
        <footer
          role="contentinfo"
          className="relative mt-10 sm:mt-12 bg-[var(--oe-surface-strong)] backdrop-blur-2xl text-[var(--oe-ink)] border-t border-[var(--oe-line)] pt-10 sm:pt-14 px-4 sm:px-8 overflow-hidden"
        >
          <div aria-hidden="true" className="oe-aurora-sweep-line pointer-events-none absolute inset-x-0 top-0 h-[2px]" />

          <div className="max-w-6xl mx-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6 sm:gap-8 text-sm">
            <ScrollReveal3D direction="left" distancePx={60} className="col-span-2 sm:col-span-3 lg:col-span-1">
              <div className="space-y-2.5">
                <span className="oe-brand-text-loop inline-block font-display font-extrabold text-xl tracking-tight">
                  OpenExam AI
                </span>
                <ScrollTextReveal
                  as="p"
                  text={t.footerTagline}
                  direction="up"
                  staggerMs={14}
                  className="text-xs text-[var(--oe-muted)] leading-relaxed max-w-md"
                />
              </div>
            </ScrollReveal3D>

            <ScrollReveal3D direction="up" delayMs={40}>
              <div className="flex flex-col items-start gap-2">
                <h4 className="font-display text-xs uppercase tracking-[0.18em] text-[var(--oe-cyan)] mb-0.5">
                  {t.studentSection}
                </h4>
                <button type="button" onClick={() => navigateTo('planner')} className="oe-footer-link text-[var(--oe-muted)] hover:text-[var(--oe-ink)] cursor-pointer">
                  {t.navPlanner}
                </button>
                <button type="button" onClick={() => navigateTo('exams')} className="oe-footer-link text-[var(--oe-muted)] hover:text-[var(--oe-ink)] cursor-pointer">
                  {t.navExams}
                </button>
                <button type="button" onClick={() => navigateTo('leaderboard')} className="oe-footer-link text-[var(--oe-muted)] hover:text-[var(--oe-ink)] cursor-pointer">
                  {t.navLeaderboard}
                </button>
              </div>
            </ScrollReveal3D>

            <ScrollReveal3D direction="down" delayMs={70}>
              <div className="flex flex-col items-start gap-2">
                <h4 className="font-display text-xs uppercase tracking-[0.18em] text-[var(--oe-cyan)] mb-0.5">
                  {t.wellbeingSection}
                </h4>
                <button type="button" onClick={() => navigateTo('ai')} className="oe-footer-link text-[var(--oe-muted)] hover:text-[var(--oe-ink)] cursor-pointer">
                  {t.navAI}
                </button>
                <button type="button" onClick={() => navigateTo('focus')} className="oe-footer-link text-[var(--oe-muted)] hover:text-[var(--oe-ink)] cursor-pointer">
                  {t.navFocus}
                </button>
                <button type="button" onClick={() => navigateTo('wellbeing')} className="oe-footer-link text-[var(--oe-muted)] hover:text-[var(--oe-ink)] cursor-pointer">
                  {t.navWellbeing}
                </button>
              </div>
            </ScrollReveal3D>

            <ScrollReveal3D direction="up" delayMs={100}>
              <div className="flex flex-col items-start gap-2">
                <h4 className="font-display text-xs uppercase tracking-[0.18em] text-[var(--oe-violet)] mb-0.5">
                  {t.teacherSection}
                </h4>
                <button type="button" onClick={() => navigateTo('teacher-grader')} className="oe-footer-link text-[var(--oe-coral)] font-semibold cursor-pointer">
                  {t.navGrader}
                </button>
                <button type="button" onClick={() => navigateTo('teacher-suite')} className="oe-footer-link text-[var(--oe-muted)] hover:text-[var(--oe-ink)] cursor-pointer">
                  {t.navTeacherSuite}
                </button>
                <button type="button" onClick={() => navigateTo('teacher-papers')} className="oe-footer-link text-[var(--oe-muted)] hover:text-[var(--oe-ink)] cursor-pointer">
                  {t.navPapers}
                </button>
                <button type="button" onClick={() => navigateTo('classroom')} className="oe-footer-link text-[var(--oe-cyan)] font-semibold cursor-pointer">
                  Google {t.navClassroom}
                </button>
              </div>
            </ScrollReveal3D>

            <ScrollReveal3D direction="right" distancePx={60} delayMs={130}>
              <div className="flex flex-col items-start gap-2">
                <h4 className="font-display text-xs uppercase tracking-[0.18em] text-[var(--oe-cyan)] mb-0.5">
                  {t.creditsSection}
                </h4>
                <p className="text-xs text-[var(--oe-cyan)] font-semibold leading-snug">
                  {t.rsicByline}
                </p>
                <div className="flex flex-wrap gap-3 text-xs">
                  <a
                    href="https://tahmid.html-5.me/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="oe-footer-link text-[var(--oe-muted)] hover:text-[var(--oe-ink)]"
                  >
                    <span>tahmid.html-5.me</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href="https://rsic.my-board.org/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="oe-footer-link text-[var(--oe-muted)] hover:text-[var(--oe-ink)]"
                  >
                    <span>rsic.my-board.org</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <button
                  type="button"
                  onClick={handleReplayFullscreen}
                  className="oe-footer-link text-xs text-[var(--oe-muted)] hover:text-[var(--oe-ink)] cursor-pointer pt-0.5"
                >
                  {t.replayIntro}
                </button>
              </div>
            </ScrollReveal3D>
          </div>

          <ScrollReveal3D direction="up" variant="zoom">
            <div className="relative mt-6 sm:mt-8 flex items-center justify-center overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-12 top-1/2 -translate-y-1/2 h-24 rounded-full bg-gradient-to-r from-[#0284C7]/20 via-[#7C3AED]/22 to-[#E11D48]/20 blur-2xl animate-pulse"
              />
              <div
                aria-hidden="true"
                className="oe-mega-wordmark relative z-10 transition-transform duration-500 hover:scale-[1.015]"
              >
                OpenExam AI
              </div>
            </div>
          </ScrollReveal3D>

          <div className="max-w-6xl mx-auto py-5 pb-24 sm:pb-6 border-t border-[var(--oe-line)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--oe-muted)]">
            <span>© 2026 OpenExam AI · {t.rsicByline}</span>
            <span>{t.footerBottomTag}</span>
          </div>
        </footer>
          </>
        )}

        {/* Onboarding Quick Quiz Modal */}
        {showOnboarding && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Personalize OpenExam AI"
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
          >
            <form
              onSubmit={handleFinishOnboarding}
              className="oe-win-static w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 bg-[var(--oe-bg-elevated)] text-[var(--oe-ink)]"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-display font-extrabold text-lg">
                  <Sparkles className="w-5 h-5 text-[var(--oe-cyan)]" />
                  <span>{t.onboardingTitle}</span>
                </div>
                <button
                  type="button"
                  aria-label="Close onboarding"
                  onClick={() => setShowOnboarding(false)}
                  className="p-1.5 rounded-full hover:bg-[var(--oe-cyan)]/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-sm">
                <label className="block">
                  <span className="text-xs font-semibold text-[var(--oe-muted)]">Your Name</span>
                  <input
                    type="text"
                    value={onboardName}
                    onChange={(e) => setOnboardName(e.target.value)}
                    className="mt-1 oe-input w-full px-3.5 py-2"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-[var(--oe-muted)]">
                    Class / Exam Track
                  </span>
                  <select
                    value={onboardClass}
                    onChange={(e) => setOnboardClass(e.target.value)}
                    className="mt-1 oe-input w-full px-3.5 py-2"
                  >
                    <option value="Class 6">Class 6 (NCTB)</option>
                    <option value="Class 8 (JSC)">Class 8 (JSC)</option>
                    <option value="Class 9–10 (SSC)">Class 9–10 (SSC)</option>
                    <option value="HSC / A-Level">HSC / A-Level</option>
                  </select>
                </label>

                <div>
                  <span className="text-xs font-semibold text-[var(--oe-muted)]">
                    How is your energy right now?
                  </span>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {(['Rough', 'Low', 'Okay', 'Good', 'Great'] as MoodLevel[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setOnboardMood(m)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                          onboardMood === m
                            ? 'bg-[var(--oe-cyan)] text-white border-transparent'
                            : 'border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button type="submit" className="w-full oe-btn-sun py-3 text-sm cursor-pointer">
                Open Syllabus Strategist & Planner
              </button>
            </form>
          </div>
        )}

        {/* Keyboard Shortcuts Modal */}
        {showShortcutsModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Keyboard Shortcuts"
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
          >
            <div className="oe-win-static w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 bg-[var(--oe-bg-elevated)] text-[var(--oe-ink)]">
              <div className="flex items-center justify-between">
                <span className="font-display font-extrabold text-lg">{t.shortcutsTitle}</span>
                <button
                  type="button"
                  aria-label="Close shortcuts"
                  onClick={() => setShowShortcutsModal(false)}
                  className="p-1.5 rounded-full hover:bg-[var(--oe-cyan)]/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2 text-xs">
                {[
                  ['Alt + 1 .. 6', 'Switch workspace sections'],
                  ['1 – 4 or A – D', 'Pick MCQ option during practice'],
                  ['← / → Arrows', 'Previous / Next question or slide'],
                  ['?', 'Toggle this shortcuts card'],
                  ['Esc', 'Close modals & menus'],
                ].map(([k, desc]) => (
                  <div key={k} className="flex items-center justify-between py-1.5 border-b border-[var(--oe-line)]">
                    <span className="text-[var(--oe-muted)]">{desc}</span>
                    <kbd className="px-2 py-0.5 rounded bg-[var(--oe-cyan)]/15 border border-[var(--oe-cyan)]/40 text-[var(--oe-cyan)] font-mono font-bold">
                      {k}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Kinetic Upward Text-Creation Input Animation */}
        <KineticTextOverlay disabled={prefs.reduceMotion} />

        {/* PWA Offline Status Toast */}
        <OfflineIndicator />

        {/* Global Free-Access Autonomous Agent: OpenExam AI v2.4 */}
        {!showSplash && !isAuthGateOpen && (
          <OpenExamAgentDrawer
            isOpen={agentOpen}
            onOpen={() => setAgentOpen(true)}
            onClose={() => setAgentOpen(false)}
            hideLauncher={mobileMenuOpen}
            activeSection={activeSection}
            language={prefs.language}
            role={effectiveRole}
            studentName={prefs.studentName}
            classLevel={prefs.classLevel}
            latestMood={latestMood}
            tasks={tasks}
            exams={exams}
            homework={homework}
            alarms={alarms}
            syllabusSummary={syllabusSummary}
            onExecuteActions={executeAgentActions}
          />
        )}
      </div>
    </div>
  );
}
