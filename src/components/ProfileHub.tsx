import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpenCheck,
  Camera,
  Check,
  CheckCircle2,
  CheckSquare,
  Clock,
  Cloud,
  Download,
  Globe,
  GraduationCap,
  IdCard,
  Layers,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Moon,
  Palette,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  User,
  Volume2,
  X,
} from 'lucide-react';
import { LANGUAGES_20, getTranslations } from '../data/languages';
import { ScrollReveal3D } from './ScrollReveal3D';
import {
  GoogleAddressMap,
  GoogleAddressSearch,
  GoogleMapsProvider,
  type SelectedGooglePlace,
} from './GoogleAddressMap';
import { soundEngine } from '../utils/soundEngine';
import type { AuthUser, UILanguage, UserPreferences, UserRole } from '../types/workspace';

interface ProfileHubProps {
  language: UILanguage;
  role: UserRole;
  prefs: UserPreferences;
  authUser: AuthUser | null;
  guestId: string;
  lastCloudSyncAt: string | null;
  todayStudyMinutes?: number;
  userRank?: number;
  onUpdatePref: <K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) => void;
  onSelectRole: (role: UserRole) => void;
  onOpenAuthModal: () => void;
  onSyncCloudNow: () => Promise<boolean>;
  onSendEmailSummary: () => Promise<boolean>;
  onSignOut: () => void;
  onResetWorkspace: () => void;
  onImportBackupJson?: (data: Record<string, unknown>) => void;
}

type SettingsTab = 'profile' | 'appearance' | 'audio' | 'exam' | 'backup';

const AVATAR_GRADIENTS: Record<UserPreferences['avatarAccent'], string> = {
  ocean: 'from-[#0284C7] via-[#2563EB] to-[#38BDF8]',
  violet: 'from-[#7C3AED] via-[#A855F7] to-[#EC4899]',
  coral: 'from-[#E11D48] via-[#F97316] to-[#F59E0B]',
  emerald: 'from-[#059669] via-[#10B981] to-[#0EA5E9]',
};

const COVER_BANNERS: Record<UserPreferences['avatarAccent'], string> = {
  ocean: 'from-[#0284C7]/20 via-[#38BDF8]/10 to-transparent',
  violet: 'from-[#7C3AED]/20 via-[#EC4899]/10 to-transparent',
  coral: 'from-[#E11D48]/20 via-[#F59E0B]/10 to-transparent',
  emerald: 'from-[#059669]/20 via-[#0EA5E9]/10 to-transparent',
};

interface ThemeAccentStyle {
  label: string;
  background: string;
  border: string;
  glow: string;
  badgeBg: string;
  badgeText: string;
  cardBackground: string;
}

const THEME_ACCENT_STYLES: Record<UserPreferences['avatarAccent'], ThemeAccentStyle> = {
  ocean: {
    label: 'Deep Ocean Blue',
    background:
      'linear-gradient(135deg, rgba(2, 132, 199, 0.45) 0%, rgba(37, 99, 235, 0.28) 45%, rgba(56, 189, 248, 0.38) 100%)',
    border: '1px solid rgba(56, 189, 248, 0.7)',
    glow: '0 12px 36px -8px rgba(2, 132, 199, 0.42)',
    badgeBg: 'rgba(2, 132, 199, 0.28)',
    badgeText: '#38bdf8',
    cardBackground:
      'linear-gradient(135deg, rgba(2, 132, 199, 0.25) 0%, rgba(14, 165, 233, 0.16) 100%)',
  },
  violet: {
    label: 'Electric Violet Neon',
    background:
      'linear-gradient(135deg, rgba(124, 58, 237, 0.48) 0%, rgba(168, 85, 247, 0.32) 45%, rgba(236, 72, 153, 0.40) 100%)',
    border: '1px solid rgba(192, 132, 252, 0.75)',
    glow: '0 12px 36px -8px rgba(168, 85, 247, 0.45)',
    badgeBg: 'rgba(124, 58, 237, 0.30)',
    badgeText: '#c084fc',
    cardBackground:
      'linear-gradient(135deg, rgba(124, 58, 237, 0.26) 0%, rgba(236, 72, 153, 0.18) 100%)',
  },
  coral: {
    label: 'Sunset Coral Ember',
    background:
      'linear-gradient(135deg, rgba(225, 29, 72, 0.46) 0%, rgba(249, 115, 22, 0.30) 45%, rgba(245, 158, 11, 0.38) 100%)',
    border: '1px solid rgba(251, 146, 60, 0.75)',
    glow: '0 12px 36px -8px rgba(244, 63, 94, 0.44)',
    badgeBg: 'rgba(225, 29, 72, 0.28)',
    badgeText: '#fb923c',
    cardBackground:
      'linear-gradient(135deg, rgba(225, 29, 72, 0.25) 0%, rgba(249, 115, 22, 0.18) 100%)',
  },
  emerald: {
    label: 'Aurora Emerald Jade',
    background:
      'linear-gradient(135deg, rgba(5, 150, 105, 0.46) 0%, rgba(16, 185, 129, 0.30) 45%, rgba(14, 165, 233, 0.36) 100%)',
    border: '1px solid rgba(52, 211, 153, 0.75)',
    glow: '0 12px 36px -8px rgba(16, 185, 129, 0.42)',
    badgeBg: 'rgba(5, 150, 105, 0.28)',
    badgeText: '#34d399',
    cardBackground:
      'linear-gradient(135deg, rgba(5, 150, 105, 0.25) 0%, rgba(16, 185, 129, 0.18) 100%)',
  },
};

const FAVORITE_SUBJECT_CHOICES = [
  'Physics',
  'Higher Math',
  'General Math',
  'Chemistry',
  'Biology',
  'ICT',
  'English',
  'Bangla',
  'Accounting',
  'Economics',
];

const ROLE_CHANGE_CLASSES = [
  'Class 6',
  'Class 7',
  'Class 8 (JSC)',
  'Class 9–10 (SSC)',
  'HSC / A-Level',
  'Admission Prep',
  'Honours / University',
];

export const ProfileHub: React.FC<ProfileHubProps> = ({
  language,
  role,
  prefs,
  authUser,
  guestId,
  lastCloudSyncAt,
  todayStudyMinutes = 0,
  userRank = 1,
  onUpdatePref,
  onSelectRole,
  onOpenAuthModal,
  onSyncCloudNow,
  onSendEmailSummary,
  onSignOut,
  onResetWorkspace,
  onImportBackupJson,
}) => {
  const t = getTranslations(language);
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');
  const [confirmReset, setConfirmReset] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [campusLocation, setCampusLocation] = useState<{
    address: string;
    cityName: string;
    countryName: string;
    countryCode?: string;
    lat: number;
    lng: number;
    zoom: number;
  }>(() => {
    try {
      const saved = localStorage.getItem('ox-campus-location-v4');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage read error
    }
    return {
      address: authUser?.profile?.streetAddress || prefs.schoolName || 'Dhaka, Bangladesh',
      cityName: authUser?.profile?.city || 'Dhaka',
      countryName: authUser?.profile?.country || 'Bangladesh',
      countryCode: authUser?.profile?.countryCode || 'BD',
      lat: typeof authUser?.profile?.lat === 'number' ? authUser.profile.lat : 23.8103,
      lng: typeof authUser?.profile?.lng === 'number' ? authUser.profile.lng : 90.4125,
      zoom: typeof authUser?.profile?.lat === 'number' ? 15 : 12,
    };
  });
  const [campusSearchInput, setCampusSearchInput] = useState<string>(
    () => authUser?.profile?.streetAddress || campusLocation.address || ''
  );

  const handleSelectCampusPlace = (place: SelectedGooglePlace) => {
    const next = {
      address: place.address,
      cityName: place.displayName || campusLocation.cityName,
      countryName: campusLocation.countryName,
      countryCode: campusLocation.countryCode,
      lat: place.lat,
      lng: place.lng,
      zoom: 16,
    };
    setCampusLocation(next);
    setCampusSearchInput(place.address);
    try {
      localStorage.setItem('ox-campus-location-v4', JSON.stringify(next));
    } catch {
      // ignore storage write error
    }
    if (place.displayName) {
      onUpdatePref('schoolName', place.displayName);
    }
    setStatusNotice(`Campus pinned on Google Maps: ${place.address}`);
  };

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  // Strict Multi-Step Role Change Wizard State (Detailed Info + Confirmation 1/2 + Confirmation 2/2)
  const [roleWizardOpen, setRoleWizardOpen] = useState(false);
  const [roleWizardStep, setRoleWizardStep] = useState<1 | 2 | 3>(1);
  const [roleWizardError, setRoleWizardError] = useState<string | null>(null);
  const [rcFullName, setRcFullName] = useState('');
  const [rcAccountCheck, setRcAccountCheck] = useState('');
  const [rcReason, setRcReason] = useState('');
  const [rcInstitution, setRcInstitution] = useState('');
  const [rcBoard, setRcBoard] = useState(prefs.boardName || 'NCTB');
  // Target: Teacher fields
  const [rcDesignation, setRcDesignation] = useState('Senior Lecturer');
  const [rcPrimarySubject, setRcPrimarySubject] = useState('');
  const [rcSecondarySubjects, setRcSecondarySubjects] = useState('');
  const [rcClassesTaught, setRcClassesTaught] = useState<string[]>(['Class 9–10 (SSC)']);
  const [rcExperience, setRcExperience] = useState('3–5 Years');
  const [rcTeacherIdProof, setRcTeacherIdProof] = useState('');
  // Target: Student fields
  const [rcStudentClass, setRcStudentClass] = useState(prefs.classLevel || 'Class 9–10 (SSC)');
  const [rcStudentGroup, setRcStudentGroup] = useState('Science');
  const [rcStudentRoll, setRcStudentRoll] = useState(prefs.rollNumber || '');
  const [rcStudentTargetGpa, setRcStudentTargetGpa] = useState(String(prefs.targetGpa || 5));
  const [rcStudentGoal, setRcStudentGoal] = useState(prefs.goalStatement || '');
  // Confirmations
  const [rcAckInfo, setRcAckInfo] = useState(false);
  const [rcConfirm1Checked, setRcConfirm1Checked] = useState(false);
  const [rcConfirm2Phrase, setRcConfirm2Phrase] = useState('');

  const targetRole: UserRole = role === 'student' ? 'teacher' : 'student';
  const requiredFinalPhrase =
    targetRole === 'teacher' ? 'SWITCH TO TEACHER' : 'SWITCH TO STUDENT';

  const openRoleChangeWizard = () => {
    setRoleWizardError(null);
    setRoleWizardStep(1);
    setRcFullName(authUser?.name || prefs.studentName || '');
    setRcAccountCheck('');
    setRcReason('');
    setRcInstitution(prefs.schoolName || '');
    setRcBoard(prefs.boardName || 'NCTB');
    setRcDesignation('Senior Lecturer');
    setRcPrimarySubject(prefs.favoriteSubjects?.[0] || '');
    setRcSecondarySubjects('');
    setRcClassesTaught(['Class 9–10 (SSC)']);
    setRcExperience('3–5 Years');
    setRcTeacherIdProof('');
    setRcStudentClass(prefs.classLevel || 'Class 9–10 (SSC)');
    setRcStudentGroup('Science');
    setRcStudentRoll(prefs.rollNumber || '');
    setRcStudentTargetGpa(String(prefs.targetGpa || 5));
    setRcStudentGoal(prefs.goalStatement || '');
    setRcAckInfo(false);
    setRcConfirm1Checked(false);
    setRcConfirm2Phrase('');
    setRoleWizardOpen(true);
  };

  const toggleRcTeacherClass = (cls: string) => {
    setRcClassesTaught((prev) =>
      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
    );
  };

  const handleValidateRoleForm = () => {
    setRoleWizardError(null);
    if (rcFullName.trim().length < 2) {
      setRoleWizardError('Please enter your full name for identity verification.');
      return;
    }
    const cleanAccount = rcAccountCheck.trim().toLowerCase();
    if (authUser) {
      const validEmail = authUser.email.trim().toLowerCase();
      const validCode = (authUser.userCode || '').trim().toLowerCase();
      if (!cleanAccount || (cleanAccount !== validEmail && (!validCode || cleanAccount !== validCode))) {
        setRoleWizardError(
          `Account check failed: enter your exact signed-in email (${authUser.email})${
            authUser.userCode ? ` or User ID (${authUser.userCode})` : ''
          }.`
        );
        return;
      }
    } else {
      const validGuest = guestId.trim().toLowerCase();
      if (!cleanAccount || cleanAccount !== validGuest) {
        setRoleWizardError(`Guest verification failed: enter your exact Guest ID (${guestId}).`);
        return;
      }
    }
    if (rcReason.trim().length < 15) {
      setRoleWizardError('Please write a detailed reason for changing your role (at least 15 characters).');
      return;
    }
    if (rcInstitution.trim().length < 2) {
      setRoleWizardError('Please enter your School, College, or Institution name.');
      return;
    }
    if (targetRole === 'teacher') {
      if (rcPrimarySubject.trim().length < 2) {
        setRoleWizardError('Please enter your primary teaching subject.');
        return;
      }
      if (rcClassesTaught.length === 0) {
        setRoleWizardError('Please select at least one class level you teach.');
        return;
      }
      if (rcTeacherIdProof.trim().length < 3) {
        setRoleWizardError('Please enter your Teacher / Staff / Institute ID code.');
        return;
      }
    } else {
      if (rcStudentRoll.trim().length < 1) {
        setRoleWizardError('Please enter your Student Roll / Registration ID.');
        return;
      }
      if (rcStudentGoal.trim().length < 4) {
        setRoleWizardError('Please enter your Study Goal statement.');
        return;
      }
    }
    if (!rcAckInfo) {
      setRoleWizardError('Please check the accuracy confirmation box before continuing.');
      return;
    }
    setRoleWizardStep(2);
  };

  const handleConfirmStep1 = () => {
    setRoleWizardError(null);
    if (!rcConfirm1Checked) {
      setRoleWizardError('Check Confirmation (1/2) to proceed to the final step.');
      return;
    }
    setRoleWizardStep(3);
  };

  const handleCompleteRoleSwitch = () => {
    setRoleWizardError(null);
    if (rcConfirm2Phrase.trim().toUpperCase() !== requiredFinalPhrase) {
      setRoleWizardError(`Type exact phrase "${requiredFinalPhrase}" to complete role change.`);
      return;
    }
    onUpdatePref('studentName', rcFullName.trim());
    onUpdatePref('schoolName', rcInstitution.trim());
    onUpdatePref('boardName', rcBoard.trim());
    if (targetRole === 'teacher') {
      onUpdatePref('classLevel', `${rcDesignation} · ${rcPrimarySubject.trim()}`);
      onUpdatePref('rollNumber', rcTeacherIdProof.trim());
      onUpdatePref(
        'goalStatement',
        `Teaching ${rcPrimarySubject.trim()}${
          rcSecondarySubjects.trim() ? `, ${rcSecondarySubjects.trim()}` : ''
        } (${rcClassesTaught.join(', ')})`
      );
    } else {
      onUpdatePref('classLevel', `${rcStudentClass} (${rcStudentGroup})`);
      onUpdatePref('rollNumber', rcStudentRoll.trim());
      onUpdatePref(
        'targetGpa',
        Math.min(5, Math.max(1, Number(rcStudentTargetGpa) || 5))
      );
      onUpdatePref('goalStatement', rcStudentGoal.trim());
    }
    onSelectRole(targetRole);
    setRoleWizardOpen(false);
    setStatusNotice(
      `Verified role switch complete: now active in ${
        targetRole === 'teacher' ? t.teacherRole : t.studentRole
      } mode.`
    );
  };

  const dailyStudyHours = Number(prefs.dailyStudyHours ?? Math.max(1, Math.round((prefs.dailyTargetMinutes || 180) / 60)));
  const weeklyStudyDays = Number(prefs.weeklyStudyDays ?? 6);
  const favoriteSubjects = Array.isArray(prefs.favoriteSubjects) ? prefs.favoriteSubjects : [];
  const coverAccent = prefs.coverAccent || prefs.avatarAccent || 'ocean';

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setStatusNotice('Please select an image file (JPG, PNG, or WebP).');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const minSide = Math.min(img.width, img.height);
        const sx = Math.max(0, Math.floor((img.width - minSide) / 2));
        const sy = Math.max(0, Math.floor((img.height - minSide) / 2));
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        onUpdatePref('avatarDataUrl', dataUrl);
        setStatusNotice('Profile photo updated & compressed cleanly!');
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const toggleFavoriteSubject = (subject: string) => {
    const exists = favoriteSubjects.includes(subject);
    const next = exists
      ? favoriteSubjects.filter((s) => s !== subject)
      : [...favoriteSubjects, subject].slice(0, 6);
    onUpdatePref('favoriteSubjects', next);
  };

  const initials = (prefs.studentName || 'O')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

  const completionPct = Math.min(
    100,
    Math.round((todayStudyMinutes / Math.max(30, prefs.dailyTargetMinutes)) * 100)
  );

  const handleExportBackup = () => {
    const payload: Record<string, unknown> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('ox-')) {
        try {
          payload[k] = JSON.parse(localStorage.getItem(k) || 'null');
        } catch {
          payload[k] = localStorage.getItem(k);
        }
      }
    }
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), data: payload }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `OpenExam-AI-Backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusNotice('Workspace backup downloaded.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { data?: Record<string, unknown> };
      const map = parsed.data && typeof parsed.data === 'object' ? parsed.data : (parsed as Record<string, unknown>);
      for (const [key, val] of Object.entries(map)) {
        if (key.startsWith('ox-')) {
          localStorage.setItem(key, JSON.stringify(val));
        }
      }
      onImportBackupJson?.(map);
      setStatusNotice('Backup restored successfully! Reloading values...');
    } catch {
      setStatusNotice('Invalid JSON backup file.');
    }
  };

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'profile', label: t.tabProfile, icon: User },
    { id: 'appearance', label: t.tabAppearance, icon: Palette },
    { id: 'audio', label: t.tabAudio, icon: Volume2 },
    { id: 'exam', label: t.tabExamDefaults, icon: BookOpenCheck },
    { id: 'backup', label: t.tabBackup, icon: Shield },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <ScrollReveal3D direction="down" distancePx={54}>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="font-display text-xs font-bold tracking-[0.18em] uppercase text-[var(--oe-cyan)]">
              {t.profileEyebrow}
            </p>
            <h1 className="mt-1 font-display font-extrabold text-2xl sm:text-4xl tracking-tight text-[var(--oe-ink)]">
              {t.profileTitle}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 ${
                role === 'teacher'
                  ? 'bg-[#E11D48] text-white border-transparent shadow-sm'
                  : 'bg-[#0284C7] text-white border-transparent shadow-sm'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>
                {role === 'teacher' ? t.teacherRole : t.studentRole} · Locked
              </span>
            </span>
            <button
              type="button"
              onClick={openRoleChangeWizard}
              className="oe-btn-ink px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
              <span>Switch to {targetRole === 'teacher' ? t.teacherRole : t.studentRole}</span>
            </button>
          </div>
        </div>
      </ScrollReveal3D>

      {/* Account, Turso Cloud & Role Status Panel (Moved cleanly inside Profile from Navbar) */}
      <ScrollReveal3D direction="left" delayMs={25} distancePx={62}>
        {authUser ? (
          <div className="oe-win-static p-4 sm:p-5 border-emerald-500/35 bg-emerald-500/5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="space-y-0.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display font-extrabold text-sm text-[var(--oe-ink)]">
                    {authUser.role === 'teacher' ? t.teacherRole : t.studentRole} · Cloud Account
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-mono text-[10px] font-bold">
                    VERIFIED{authUser.userCode ? ` · ${authUser.userCode}` : ''}
                  </span>
                </div>
                <p className="text-[var(--oe-muted)]">
                  {authUser.email}
                  {authUser.username ? ` · @${authUser.username}` : ''}
                  {lastCloudSyncAt ? ` · Last synced ${new Date(lastCloudSyncAt).toLocaleTimeString()}` : ''}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={cloudBusy}
                onClick={async () => {
                  setCloudBusy(true);
                  const ok = await onSyncCloudNow();
                  setCloudBusy(false);
                  setStatusNotice(ok ? 'Synced workspace to Turso Database!' : 'Could not sync right now.');
                }}
                className="oe-btn-sun px-3 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>Sync Cloud</span>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="oe-btn-ink px-3 py-2 text-xs inline-flex items-center gap-1.5 text-rose-500 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="oe-win-static p-4 sm:p-5 border-amber-500/40 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 text-xs">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-display font-extrabold text-sm text-[var(--oe-ink)]">
                  {role === 'teacher' ? t.teacherRole : t.studentRole} · Guest ({guestId})
                </p>
                <p className="text-[var(--oe-muted)]">
                  Sign in or create a verified Turso Cloud account to sync notes, study plans, and khata records across devices.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="oe-btn-sun px-4 py-2 text-xs whitespace-nowrap cursor-pointer"
              >
                Sign In / Create Cloud Account
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="oe-btn-ink px-3 py-2 text-xs inline-flex items-center gap-1.5 text-rose-500 cursor-pointer hover:bg-rose-500/10"
                title="Log out and return to login page"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log Out</span>
              </button>
            </div>
          </div>
        )}
      </ScrollReveal3D>

      {/* Hero Profile Banner */}
      <ScrollReveal3D direction="right" delayMs={40} distancePx={64}>
        <div
          style={{
            background: THEME_ACCENT_STYLES[coverAccent].background,
            borderColor: THEME_ACCENT_STYLES[coverAccent].border.replace('1px solid ', ''),
            boxShadow: THEME_ACCENT_STYLES[coverAccent].glow,
          }}
          className="oe-win-static p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-5 items-center relative overflow-hidden transition-all duration-300"
        >
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*"
            onChange={handleAvatarUpload}
            className="hidden"
          />

          <div className="md:col-span-6 flex items-center gap-4">
            <div className="relative shrink-0">
              <div
                className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-gradient-to-br ${
                  AVATAR_GRADIENTS[prefs.avatarAccent] || AVATAR_GRADIENTS.ocean
                } text-white font-display font-extrabold text-2xl flex items-center justify-center shadow-lg ring-2 ring-white/25`}
              >
                {prefs.avatarDataUrl ? (
                  <img
                    src={prefs.avatarDataUrl}
                    alt={prefs.studentName || 'Profile avatar'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  initials || <User className="w-7 h-7" />
                )}
              </div>
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                title="Upload profile picture"
                aria-label="Upload profile picture"
                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-[var(--oe-bg-elevated)] border border-[var(--oe-line)] text-[var(--oe-cyan)] flex items-center justify-center shadow-md hover:scale-105 transition-transform cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[var(--oe-ink)] truncate">
                  {prefs.studentName || 'Student'}
                </h2>
                <span className="text-[11px] font-mono font-bold text-[var(--oe-cyan)]">
                  {authUser?.userCode ? authUser.userCode : `#${prefs.rollNumber || '101'}`}
                </span>
                {authUser?.username && (
                  <span className="text-[11px] font-mono text-[var(--oe-muted)]">
                    @{authUser.username}
                  </span>
                )}
                <span
                  className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full"
                  style={{
                    background: THEME_ACCENT_STYLES[coverAccent].badgeBg,
                    color: THEME_ACCENT_STYLES[coverAccent].badgeText,
                    border: `1px solid ${THEME_ACCENT_STYLES[coverAccent].badgeText}50`,
                  }}
                >
                  Theme: {THEME_ACCENT_STYLES[coverAccent].label}
                </span>
              </div>
              <p className="text-xs text-[var(--oe-muted)] truncate">
                {prefs.classLevel} · {prefs.schoolName} · {prefs.boardName}
                {authUser?.profile?.city && authUser?.profile?.country
                  ? ` · ${authUser.profile.city}, ${authUser.profile.country}`
                  : ''}
              </p>
              <p className="mt-1 text-xs text-[var(--oe-ink)]/85 line-clamp-1">
                {prefs.goalStatement}
              </p>
            </div>
          </div>

          <div className="md:col-span-6 grid grid-cols-3 gap-2.5 text-center">
            <div className="oe-subcard p-3">
              <p className="text-[11px] text-[var(--oe-muted)]">Today</p>
              <p className="font-display font-extrabold text-lg tabular-nums text-[var(--oe-cyan)]">
                {todayStudyMinutes}m
              </p>
              <p className="text-[10px] text-[var(--oe-muted)] tabular-nums">{completionPct}% goal</p>
            </div>
            <div className="oe-subcard p-3">
              <p className="text-[11px] text-[var(--oe-muted)]">Weekly Pace</p>
              <p className="font-display font-extrabold text-lg tabular-nums text-[var(--oe-violet)]">
                {dailyStudyHours * weeklyStudyDays}h
              </p>
              <p className="text-[10px] text-[var(--oe-muted)]">
                {dailyStudyHours}h × {weeklyStudyDays}d
              </p>
            </div>
            <div className="oe-subcard p-3">
              <p className="text-[11px] text-[var(--oe-muted)]">Live Rank</p>
              <p className="font-display font-extrabold text-lg tabular-nums text-emerald-500">
                #{userRank}
              </p>
              <p className="text-[10px] text-[var(--oe-muted)]">{prefs.language.toUpperCase()}</p>
            </div>
          </div>
        </div>
      </ScrollReveal3D>

      {/* Multi-Tab Settings Navigation */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`oe-nav-pill px-4 py-2.5 rounded-2xl text-xs font-display font-bold inline-flex items-center gap-2 border cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-[#0284C7] to-[#7C3AED] text-white border-transparent shadow-md'
                  : 'bg-[var(--oe-surface)] border-[var(--oe-line)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {statusNotice && (
        <div className="oe-subcard px-4 py-3 text-xs font-semibold text-emerald-600 dark:text-emerald-300 flex items-center justify-between">
          <span className="inline-flex items-center gap-2">
            <Check className="w-4 h-4" />
            {statusNotice}
          </span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-xs underline cursor-pointer"
          >
            OK
          </button>
        </div>
      )}

      {/* TAB 1: Profile, Photo, Study Routine & Digital ID Card */}
      {activeTab === 'profile' && (
        <ScrollReveal3D direction="up" distancePx={64}>
        <div className="oe-win-static p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--oe-line)] pb-4">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--oe-cyan)]" />
              <h3 className="font-display font-extrabold text-base text-[var(--oe-ink)]">
                Profile Photo, Avatar & Banner Theme
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="oe-btn-sun px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{prefs.avatarDataUrl ? 'Change Photo' : 'Upload Photo'}</span>
              </button>
              {prefs.avatarDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdatePref('avatarDataUrl', '');
                    setStatusNotice('Profile photo removed.');
                  }}
                  className="oe-btn-ink px-2.5 py-1.5 text-xs inline-flex items-center gap-1 text-rose-500 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              )}
              <div className="h-5 w-px bg-[var(--oe-line)] mx-1" />
              <span className="text-[11px] font-bold text-[var(--oe-muted)]">Theme:</span>
              {(['ocean', 'violet', 'coral', 'emerald'] as const).map((accent) => {
                const isActive = coverAccent === accent;
                return (
                  <button
                    key={accent}
                    type="button"
                    onClick={() => {
                      onUpdatePref('avatarAccent', accent);
                      onUpdatePref('coverAccent', accent);
                      setStatusNotice(`Theme updated to ${THEME_ACCENT_STYLES[accent].label}!`);
                    }}
                    title={`Set theme to ${THEME_ACCENT_STYLES[accent].label}`}
                    aria-label={`Avatar and Cover ${accent}`}
                    className={`w-7 h-7 rounded-full bg-gradient-to-br ${AVATAR_GRADIENTS[accent]} cursor-pointer transition-all transform ${
                      isActive
                        ? 'ring-2 ring-offset-2 ring-[var(--oe-cyan)] scale-125 shadow-lg'
                        : 'opacity-70 hover:opacity-100 hover:scale-110'
                    }`}
                  />
                );
              })}
              <span
                className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full"
                style={{
                  background: THEME_ACCENT_STYLES[coverAccent].badgeBg,
                  color: THEME_ACCENT_STYLES[coverAccent].badgeText,
                  border: `1px solid ${THEME_ACCENT_STYLES[coverAccent].badgeText}50`,
                }}
              >
                {THEME_ACCENT_STYLES[coverAccent].label}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <label className="block">
              <span className="font-bold text-[var(--oe-muted)]">Full Name</span>
              <input
                type="text"
                value={prefs.studentName}
                onChange={(e) => onUpdatePref('studentName', e.target.value)}
                className="oe-input mt-1 w-full px-3.5 py-2.5 text-sm"
              />
            </label>

            <label className="block">
              <span className="font-bold text-[var(--oe-muted)]">Roll / Teacher ID</span>
              <input
                type="text"
                value={prefs.rollNumber}
                onChange={(e) => onUpdatePref('rollNumber', e.target.value)}
                className="oe-input mt-1 w-full px-3.5 py-2.5 text-sm font-mono"
              />
            </label>

            <label className="block">
              <span className="font-bold text-[var(--oe-muted)]">
                {role === 'teacher' ? 'Subject / Designation' : 'Class / Exam Track'}
              </span>
              <input
                type="text"
                value={prefs.classLevel}
                onChange={(e) => onUpdatePref('classLevel', e.target.value)}
                className="oe-input mt-1 w-full px-3.5 py-2.5 text-sm"
              />
            </label>

            <label className="block">
              <span className="font-bold text-[var(--oe-muted)]">School / Institution</span>
              <input
                type="text"
                value={prefs.schoolName}
                onChange={(e) => onUpdatePref('schoolName', e.target.value)}
                className="oe-input mt-1 w-full px-3.5 py-2.5 text-sm"
              />
            </label>

            <label className="block">
              <span className="font-bold text-[var(--oe-muted)]">Education Board / Curriculum</span>
              <input
                type="text"
                value={prefs.boardName}
                onChange={(e) => onUpdatePref('boardName', e.target.value)}
                className="oe-input mt-1 w-full px-3.5 py-2.5 text-sm"
              />
            </label>

            <label className="block">
              <span className="font-bold text-[var(--oe-muted)]">Target GPA</span>
              <input
                type="number"
                min={1}
                max={5}
                step={0.1}
                value={prefs.targetGpa}
                onChange={(e) => onUpdatePref('targetGpa', Math.min(5, Math.max(1, Number(e.target.value) || 5)))}
                className="oe-input mt-1 w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
              />
            </label>
          </div>

          {/* Study Routine & Liked Subjects */}
          <div className="oe-subcard p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-display font-extrabold text-[var(--oe-ink)]">
                <Clock className="w-4 h-4 text-[var(--oe-cyan)]" />
                <span>Study Routine &amp; Favorite Subjects</span>
              </span>
              <span className="text-[11px] font-mono font-bold text-[var(--oe-cyan)]">
                {dailyStudyHours * weeklyStudyDays} hrs/week ({dailyStudyHours}h × {weeklyStudyDays}d)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <label className="block">
                <div className="flex justify-between font-bold text-[var(--oe-muted)]">
                  <span>Daily Study Hours</span>
                  <span className="font-mono text-[var(--oe-cyan)]">
                    {dailyStudyHours} hr{dailyStudyHours > 1 ? 's' : ''} ({dailyStudyHours * 60} min)
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={0.5}
                  value={dailyStudyHours}
                  onChange={(e) => {
                    const hrs = Number(e.target.value);
                    onUpdatePref('dailyStudyHours', hrs);
                    onUpdatePref('dailyTargetMinutes', Math.round(hrs * 60));
                  }}
                  className="mt-2.5 w-full accent-[#0284C7]"
                />
              </label>

              <div>
                <span className="font-bold text-[var(--oe-muted)]">Study Days Per Week</span>
                <div className="grid grid-cols-5 gap-1.5 mt-2">
                  {[3, 4, 5, 6, 7].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onUpdatePref('weeklyStudyDays', d)}
                      className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                        weeklyStudyDays === d
                          ? 'bg-[var(--oe-cyan)] text-white border-transparent'
                          : 'border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)]'
                      }`}
                    >
                      {d}d
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <span className="text-xs font-bold text-[var(--oe-muted)]">
                Liked / Favorite Subjects (select up to 6)
              </span>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {FAVORITE_SUBJECT_CHOICES.map((subj) => {
                  const picked = favoriteSubjects.includes(subj);
                  return (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => toggleFavoriteSubject(subj)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        picked
                          ? 'bg-[var(--oe-violet)] text-white border-transparent shadow-sm'
                          : 'border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)]'
                      }`}
                    >
                      {picked ? '✓ ' : ''}
                      {subj}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <label className="block">
              <span className="font-bold text-[var(--oe-muted)]">Exam / Teaching Goal</span>
              <input
                type="text"
                value={prefs.goalStatement}
                onChange={(e) => onUpdatePref('goalStatement', e.target.value)}
                className="oe-input mt-1 w-full px-3.5 py-2.5 text-sm"
              />
            </label>

            <label className="block">
              <div className="flex justify-between font-bold text-[var(--oe-muted)]">
                <span>Fine-Tune Daily Target</span>
                <span className="font-mono text-[var(--oe-cyan)]">{prefs.dailyTargetMinutes} min</span>
              </div>
              <input
                type="range"
                min={30}
                max={480}
                step={15}
                value={prefs.dailyTargetMinutes}
                onChange={(e) => {
                  const mins = Number(e.target.value);
                  onUpdatePref('dailyTargetMinutes', mins);
                  onUpdatePref('dailyStudyHours', Math.round((mins / 60) * 2) / 2);
                }}
                className="mt-3 w-full accent-[#0284C7]"
              />
            </label>
          </div>

          <label className="block text-xs">
            <span className="font-bold text-[var(--oe-muted)]">Short Academic Bio</span>
            <textarea
              rows={2}
              value={prefs.bio}
              onChange={(e) => onUpdatePref('bio', e.target.value)}
              className="oe-input mt-1 w-full px-3.5 py-2.5 text-sm resize-y"
            />
          </label>

          {/* Compact Digital Academic Pass Card */}
          <div
            style={{
              background: THEME_ACCENT_STYLES[coverAccent].cardBackground,
              borderColor: THEME_ACCENT_STYLES[coverAccent].border.replace('1px solid ', ''),
              boxShadow: THEME_ACCENT_STYLES[coverAccent].glow,
            }}
            className="oe-subcard p-4 sm:p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all duration-300"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className={`w-12 h-12 rounded-xl overflow-hidden bg-gradient-to-br ${
                  AVATAR_GRADIENTS[prefs.avatarAccent] || AVATAR_GRADIENTS.ocean
                } text-white font-display font-extrabold text-lg flex items-center justify-center shrink-0`}
              >
                {prefs.avatarDataUrl ? (
                  <img
                    src={prefs.avatarDataUrl}
                    alt={prefs.studentName || 'Academic Pass'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  initials || <IdCard className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[10px] font-display font-extrabold uppercase tracking-[0.14em] text-[var(--oe-cyan)]">
                    <IdCard className="w-3.5 h-3.5" />
                    <span>Digital Academic Pass</span>
                  </span>
                  <span className="text-[11px] font-mono font-bold text-[var(--oe-ink)]">
                    {authUser?.userCode || guestId}
                  </span>
                  {authUser?.username && (
                    <span className="text-[11px] font-mono text-[var(--oe-muted)]">
                      @{authUser.username}
                    </span>
                  )}
                </div>
                <p className="text-sm font-display font-extrabold text-[var(--oe-ink)] truncate">
                  {prefs.studentName || 'Student'} · {role === 'teacher' ? 'Verified Educator' : prefs.classLevel}
                </p>
                <p className="text-[11px] text-[var(--oe-muted)] flex items-center gap-1 truncate">
                  <MapPin className="w-3 h-3 text-[var(--oe-cyan)] shrink-0" />
                  <span className="truncate">
                    {authUser?.profile?.streetAddress
                      ? authUser.profile.streetAddress
                      : authUser?.profile?.city && authUser?.profile?.country
                        ? `${authUser.profile.city}, ${authUser.profile.country}`
                        : prefs.schoolName}
                  </span>
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span
                className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                  authUser?.emailVerified
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-500'
                }`}
              >
                {authUser?.emailVerified ? 'Verified Cloud ID' : 'Local Guest ID'}
              </span>
              <span className="px-3 py-1 rounded-full text-[11px] font-mono font-bold border border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)]">
                {dailyStudyHours * weeklyStudyDays}h/wk
              </span>
            </div>
          </div>

          {/* Interactive Campus & Exam Center Google Maps Locator */}
          <div className="oe-subcard p-4 sm:p-5 space-y-3 border border-[var(--oe-cyan)]/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-rose-500 shrink-0" />
                <h4 className="font-display font-extrabold text-sm text-[var(--oe-ink)]">
                  Campus &amp; Exam Center Map (Google Maps)
                </h4>
              </div>
              <span className="text-[11px] font-mono text-[var(--oe-cyan)]">
                {campusLocation.lat.toFixed(4)}°, {campusLocation.lng.toFixed(4)}°
              </span>
            </div>

            <GoogleMapsProvider language={language} region={campusLocation.countryCode}>
              <div className="space-y-3">
                <GoogleAddressSearch
                  value={campusSearchInput}
                  countryCode={campusLocation.countryCode}
                  countryName={campusLocation.countryName}
                  onChangeValue={setCampusSearchInput}
                  onPlaceSelect={handleSelectCampusPlace}
                />
                <GoogleAddressMap
                  lat={campusLocation.lat}
                  lng={campusLocation.lng}
                  zoom={campusLocation.zoom}
                  cityName={campusLocation.cityName}
                  countryName={campusLocation.countryName}
                  streetAddress={campusLocation.address}
                  role={role}
                />
              </div>
            </GoogleMapsProvider>
          </div>
        </div>
        </ScrollReveal3D>
      )}

      {/* TAB 2: Appearance, Liquid Glass & 3D Controls */}
      {activeTab === 'appearance' && (
        <ScrollReveal3D direction="left" distancePx={64}>
        <div className="oe-win-static p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-[var(--oe-line)] pb-2.5">
              <Sliders className="w-4 h-4 text-[var(--oe-cyan)]" />
              <h3 className="font-display font-extrabold text-base text-[var(--oe-ink)]">
                {t.profileAppearanceLabel}
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onUpdatePref('theme', 'light')}
                className={`oe-nav-pill p-3 rounded-xl border text-xs font-display font-bold inline-flex items-center justify-center gap-2 cursor-pointer ${
                  prefs.theme === 'light'
                    ? 'bg-[#0284C7] text-white border-transparent shadow-sm'
                    : 'border-[var(--oe-line)] bg-[var(--oe-surface-strong)] text-[var(--oe-ink)]'
                }`}
              >
                <Sun className="w-4 h-4" />
                <span>{t.lightMode}</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdatePref('theme', 'dark')}
                className={`oe-nav-pill p-3 rounded-xl border text-xs font-display font-bold inline-flex items-center justify-center gap-2 cursor-pointer ${
                  prefs.theme === 'dark'
                    ? 'bg-[#38BDF8] text-[#05091E] border-transparent shadow-sm'
                    : 'border-[var(--oe-line)] bg-[var(--oe-surface-strong)] text-[var(--oe-ink)]'
                }`}
              >
                <Moon className="w-4 h-4" />
                <span>{t.darkMode}</span>
              </button>
            </div>

            <label className="block text-xs space-y-1.5">
              <span className="font-bold text-[var(--oe-muted)] inline-flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
                <span>{t.profileLangLabel}</span>
              </span>
              <select
                value={prefs.language}
                onChange={(e) => onUpdatePref('language', e.target.value as UserPreferences['language'])}
                className="oe-input w-full px-3.5 py-2.5 text-sm font-semibold"
              >
                {LANGUAGES_20.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.shortCode} · {l.nativeName} ({l.name})
                  </option>
                ))}
              </select>
            </label>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-[var(--oe-muted)]">Base Font Size</span>
                <span className="font-mono tabular-nums text-[var(--oe-ink)]">{prefs.fontSizePx}px</span>
              </div>
              <input
                type="range"
                min={14}
                max={20}
                value={prefs.fontSizePx}
                onChange={(e) => onUpdatePref('fontSizePx', Number(e.target.value))}
                className="w-full accent-[#0284C7]"
              />
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-[var(--oe-line)] pb-2.5">
              <Layers className="w-4 h-4 text-[var(--oe-violet)]" />
              <h3 className="font-display font-extrabold text-base text-[var(--oe-ink)]">
                Liquid Glass & 3D Scene
              </h3>
            </div>

            <div className="space-y-1.5 text-xs">
              <span className="font-bold text-[var(--oe-muted)]">Frosted Glass Blur Intensity</span>
              <div className="grid grid-cols-3 gap-2">
                {(['subtle', 'balanced', 'deep'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => onUpdatePref('glassDepth', lvl)}
                    className={`oe-nav-pill py-2 rounded-xl border text-xs font-bold capitalize cursor-pointer ${
                      prefs.glassDepth === lvl
                        ? 'bg-[var(--oe-cyan)] text-white border-transparent'
                        : 'border-[var(--oe-line)] bg-[var(--oe-subcard)] text-[var(--oe-ink)]'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <span className="font-bold text-[var(--oe-muted)]">3D Floating Objects</span>
              <div className="grid grid-cols-3 gap-2">
                {(['full', 'soft', 'off'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => onUpdatePref('bg3dIntensity', lvl)}
                    className={`oe-nav-pill py-2 rounded-xl border text-xs font-bold capitalize cursor-pointer ${
                      prefs.bg3dIntensity === lvl
                        ? 'bg-[var(--oe-violet)] text-white border-transparent'
                        : 'border-[var(--oe-line)] bg-[var(--oe-subcard)] text-[var(--oe-ink)]'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <label className="flex items-center justify-between text-xs font-semibold text-[var(--oe-ink)] cursor-pointer">
                <span>High Contrast Glass Borders</span>
                <input
                  type="checkbox"
                  checked={prefs.highContrast}
                  onChange={(e) => onUpdatePref('highContrast', e.target.checked)}
                  className="w-4 h-4 accent-[#0284C7]"
                />
              </label>

              <label className="flex items-center justify-between text-xs font-semibold text-[var(--oe-ink)] cursor-pointer">
                <span>Reduce 3D Motion & Scroll Effects</span>
                <input
                  type="checkbox"
                  checked={prefs.reduceMotion}
                  onChange={(e) => onUpdatePref('reduceMotion', e.target.checked)}
                  className="w-4 h-4 accent-[#0284C7]"
                />
              </label>
            </div>
          </div>
        </div>
        </ScrollReveal3D>
      )}

      {/* TAB 3: Audio, Alarms & Notifications */}
      {activeTab === 'audio' && (
        <ScrollReveal3D direction="right" distancePx={64}>
        <div className="oe-win-static p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-[var(--oe-line)] pb-3">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[var(--oe-cyan)]" />
              <h3 className="font-display font-extrabold text-base text-[var(--oe-ink)]">
                Sound Engine, Alarm Bell & Break Rhythm
              </h3>
            </div>
            <button
              type="button"
              onClick={() => void soundEngine.playAlarmBell()}
              className="oe-btn-sun px-3.5 py-2 text-xs cursor-pointer inline-flex items-center gap-1.5"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Test Alarm Sound</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
            <div className="space-y-4">
              <div>
                <div className="flex justify-between font-bold mb-1">
                  <span className="text-[var(--oe-muted)]">Master Audio & Bell Volume</span>
                  <span className="font-mono text-[var(--oe-cyan)]">{prefs.sfxVolume}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={prefs.sfxVolume}
                  onChange={(e) => {
                    const vol = Number(e.target.value);
                    onUpdatePref('sfxVolume', vol);
                    soundEngine.setOptions({ volume: vol / 100 });
                  }}
                  className="w-full accent-[#0284C7]"
                />
              </div>

              <div className="space-y-1.5">
                <span className="font-bold text-[var(--oe-muted)]">Alarm Chime Style</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['chime', 'bell', 'pulse'] as const).map((tone) => (
                    <button
                      key={tone}
                      type="button"
                      onClick={() => {
                        onUpdatePref('alarmTone', tone);
                        void soundEngine.playAlarmBell();
                      }}
                      className={`py-2 rounded-xl border font-bold capitalize cursor-pointer ${
                        prefs.alarmTone === tone
                          ? 'bg-[var(--oe-cyan)] text-white border-transparent'
                          : 'border-[var(--oe-line)] bg-[var(--oe-subcard)] text-[var(--oe-ink)]'
                      }`}
                    >
                      {tone}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <label className="block">
                <span className="font-bold text-[var(--oe-muted)]">Study Break Interval Reminder</span>
                <select
                  value={prefs.breakIntervalMinutes}
                  onChange={(e) => onUpdatePref('breakIntervalMinutes', Number(e.target.value))}
                  className="oe-input mt-1 w-full px-3.5 py-2.5 text-sm font-semibold"
                >
                  <option value={25}>Every 25 minutes (Pomodoro)</option>
                  <option value={45}>Every 45 minutes (Deep Block)</option>
                  <option value={60}>Every 60 minutes (Exam Sprint)</option>
                </select>
              </label>

              <label className="flex items-center justify-between font-semibold text-[var(--oe-ink)] cursor-pointer">
                <span>Interactive UI Click & Transition Chimes</span>
                <input
                  type="checkbox"
                  checked={prefs.clickSfxEnabled}
                  onChange={(e) => onUpdatePref('clickSfxEnabled', e.target.checked)}
                  className="w-4 h-4 accent-[#0284C7]"
                />
              </label>

              <label className="flex items-center justify-between font-semibold text-[var(--oe-ink)] cursor-pointer">
                <span>Daily Study & Homework Digest Alerts</span>
                <input
                  type="checkbox"
                  checked={prefs.dailyDigestEnabled}
                  onChange={(e) => onUpdatePref('dailyDigestEnabled', e.target.checked)}
                  className="w-4 h-4 accent-[#0284C7]"
                />
              </label>
            </div>
          </div>
        </div>
        </ScrollReveal3D>
      )}

      {/* TAB 4: Exam & AI Preferences */}
      {activeTab === 'exam' && (
        <ScrollReveal3D direction="down" distancePx={64}>
        <div className="oe-win-static p-5 sm:p-6 space-y-5 text-xs">
          <div className="flex items-center gap-2 border-b border-[var(--oe-line)] pb-3">
            <BookOpenCheck className="w-4 h-4 text-[var(--oe-violet)]" />
            <h3 className="font-display font-extrabold text-base text-[var(--oe-ink)]">
              Exam Engine, Marking & AI Tutor Rules
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <span className="font-bold text-[var(--oe-muted)]">AI Tutor Explanation Depth</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['concise', 'detailed', 'board'] as const).map((depth) => (
                    <button
                      key={depth}
                      type="button"
                      onClick={() => onUpdatePref('aiDepth', depth)}
                      className={`py-2 rounded-xl border font-bold capitalize cursor-pointer ${
                        prefs.aiDepth === depth
                          ? 'bg-[var(--oe-violet)] text-white border-transparent'
                          : 'border-[var(--oe-line)] bg-[var(--oe-subcard)] text-[var(--oe-ink)]'
                      }`}
                    >
                      {depth}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="font-bold text-[var(--oe-muted)]">Default MCQ Negative Penalty</span>
                <select
                  value={prefs.defaultNegMark}
                  onChange={(e) => onUpdatePref('defaultNegMark', Number(e.target.value))}
                  className="oe-input mt-1 w-full px-3.5 py-2.5 text-sm font-semibold"
                >
                  <option value={0}>0.00 (No negative marking)</option>
                  <option value={0.25}>-0.25 (Standard Admission)</option>
                  <option value={0.5}>-0.50 (Strict Mode)</option>
                </select>
              </label>
            </div>

            <div className="space-y-3.5">
              <label className="flex items-center justify-between font-semibold text-[var(--oe-ink)] cursor-pointer">
                <span>Use Bangla Labels (ক/খ/গ/ঘ) alongside A/B/C/D</span>
                <input
                  type="checkbox"
                  checked={prefs.defaultBanglaMcq}
                  onChange={(e) => onUpdatePref('defaultBanglaMcq', e.target.checked)}
                  className="w-4 h-4 accent-[#0284C7]"
                />
              </label>

              <label className="flex items-center justify-between font-semibold text-[var(--oe-ink)] cursor-pointer">
                <span>Auto Read-Aloud AI Explanations</span>
                <input
                  type="checkbox"
                  checked={prefs.autoReadAloud}
                  onChange={(e) => onUpdatePref('autoReadAloud', e.target.checked)}
                  className="w-4 h-4 accent-[#0284C7]"
                />
              </label>

              <label className="flex items-center justify-between font-semibold text-[var(--oe-ink)] cursor-pointer">
                <span>Guardian / Parent Mode (Hide Practice Answers)</span>
                <input
                  type="checkbox"
                  checked={prefs.hideAnswersForParent}
                  onChange={(e) => {
                    onUpdatePref('parentMode', e.target.checked);
                    onUpdatePref('hideAnswersForParent', e.target.checked);
                  }}
                  className="w-4 h-4 accent-[#0284C7]"
                />
              </label>

              <label className="block">
                <span className="font-bold text-[var(--oe-muted)]">Private Journal Lock PIN</span>
                <input
                  type="text"
                  maxLength={8}
                  value={prefs.journalPin}
                  onChange={(e) => onUpdatePref('journalPin', e.target.value)}
                  className="oe-input mt-1 w-36 px-3 py-2 text-sm font-mono"
                />
              </label>
            </div>
          </div>
        </div>
        </ScrollReveal3D>
      )}

      {/* TAB 5: Cloud Sync, Backup, Export & Reset */}
      {activeTab === 'backup' && (
        <ScrollReveal3D direction="up" distancePx={64}>
        <div className="oe-win-static p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-2 border-b border-[var(--oe-line)] pb-3">
            <Shield className="w-4 h-4 text-emerald-500" />
            <h3 className="font-display font-extrabold text-base text-[var(--oe-ink)]">
              Turso Cloud Account, Email Backup & Reset
            </h3>
          </div>

          {authUser ? (
            <div className="oe-subcard p-4 border-emerald-500/40 bg-emerald-500/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-display font-extrabold text-emerald-600 dark:text-emerald-300">
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    Verified Turso Cloud Account · {authUser.email}
                    {authUser.userCode ? ` (${authUser.userCode})` : ''}
                  </span>
                </div>
                <p className="text-xs text-[var(--oe-muted)]">
                  Role: <strong>{authUser.role === 'teacher' ? 'Teacher' : 'Student'}</strong>
                  {authUser.username ? ` · @${authUser.username}` : ''}
                  {authUser.profile?.city && authUser.profile?.country
                    ? ` · ${authUser.profile.city}, ${authUser.profile.country}`
                    : ''}
                  {lastCloudSyncAt ? ` · Last synced ${new Date(lastCloudSyncAt).toLocaleTimeString()}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={async () => {
                    setCloudBusy(true);
                    const ok = await onSyncCloudNow();
                    setCloudBusy(false);
                    setStatusNotice(ok ? 'Synced workspace to Turso Database!' : 'Could not sync right now.');
                  }}
                  className="oe-btn-sun px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span>Sync to Turso</span>
                </button>
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={async () => {
                    setCloudBusy(true);
                    const ok = await onSendEmailSummary();
                    setCloudBusy(false);
                    setStatusNotice(ok ? `Summary emailed to ${authUser.email}!` : 'Email delivery unavailable right now.');
                  }}
                  className="oe-btn-ink px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Mail className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
                  <span>Email My Summary</span>
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="oe-btn-ink px-3.5 py-2 text-xs inline-flex items-center gap-1.5 text-rose-500 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="oe-subcard p-4 border-amber-500/45 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-display font-extrabold text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Guest Mode Active ({guestId}) · Browser-Only Data</span>
                </div>
                <p className="text-xs text-[var(--oe-ink)]">
                  If this browser crashes or app data is cleared, your Guest ID and work will be lost. Sign up & verify email to save permanently in Turso Cloud.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="oe-btn-sun px-4 py-2.5 text-xs whitespace-nowrap cursor-pointer"
                >
                  Verify Email & Save to Cloud
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="oe-btn-ink px-3 py-2.5 text-xs inline-flex items-center gap-1.5 text-rose-500 cursor-pointer hover:bg-rose-500/10"
                  title="Log out and return to login page"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Log Out</span>
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="oe-subcard p-4 space-y-3">
              <p className="font-display font-bold text-sm text-[var(--oe-ink)]">
                Export or Restore Full Data
              </p>
              <p className="text-xs text-[var(--oe-muted)]">
                Save your syllabus, class notes, graded khatas, marksheets, attendance, alarms, and flashcards to a portable JSON file.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="oe-btn-sun px-4 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.exportBackupBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="oe-btn-ink px-4 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t.importBackupBtn}</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </div>
            </div>

            <div className="oe-subcard p-4 space-y-3 border-rose-500/30">
              <p className="font-display font-bold text-sm text-rose-500">
                Reset Workspace Data
              </p>
              <p className="text-xs text-[var(--oe-muted)]">
                Clears saved tasks, smart notes, alarms, and preferences back to clean defaults.
              </p>
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="oe-btn-ink px-4 py-2.5 text-xs inline-flex items-center gap-1.5 text-rose-500 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t.profileResetBtn}</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResetWorkspace();
                      setConfirmReset(false);
                      setStatusNotice('Workspace reset to defaults.');
                    }}
                    className="oe-btn-coral px-4 py-2 text-xs cursor-pointer"
                  >
                    Confirm Full Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="oe-btn-ink px-3 py-2 text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        </ScrollReveal3D>
      )}

      {/* Strict 3-Stage Verified Role Change Modal (Detailed Info + Confirmation 1/2 + Confirmation 2/2) */}
      {roleWizardOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Verified Role Switch Process"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="oe-win-static w-full max-w-2xl bg-[var(--oe-bg-elevated)] text-[var(--oe-ink)] p-5 sm:p-7 space-y-5 my-auto border border-[var(--oe-line)] shadow-2xl">
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[var(--oe-line)] pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-[var(--oe-cyan)] uppercase tracking-wider">
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    Verified Role Switch ·{' '}
                    {roleWizardStep === 1
                      ? 'Step 1: Required Verification Info'
                      : roleWizardStep === 2
                        ? 'Confirmation 1 of 2'
                        : 'Confirmation 2 of 2 (Final)'}
                  </span>
                </div>
                <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[var(--oe-ink)]">
                  Switch from {role === 'teacher' ? t.teacherRole : t.studentRole} to{' '}
                  {targetRole === 'teacher' ? t.teacherRole : t.studentRole}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close role change dialog"
                onClick={() => setRoleWizardOpen(false)}
                className="p-2 rounded-full border border-[var(--oe-line)] hover:bg-[var(--oe-surface)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 3-Step Indicator */}
            <div className="grid grid-cols-3 gap-2 text-[11px] font-display font-bold">
              {[
                { step: 1, label: '1. Identity & Role Info' },
                { step: 2, label: '2. Confirm (1/2)' },
                { step: 3, label: '3. Confirm (2/2)' },
              ].map((item) => (
                <div
                  key={item.step}
                  className={`py-2 px-3 rounded-xl border text-center ${
                    roleWizardStep === item.step
                      ? 'bg-[#0284C7] text-white border-transparent shadow-sm'
                      : roleWizardStep > item.step
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/35'
                        : 'bg-[var(--oe-surface)] text-[var(--oe-muted)] border-[var(--oe-line)]'
                  }`}
                >
                  {item.label}
                </div>
              ))}
            </div>

            {roleWizardError && (
              <div className="p-3.5 rounded-xl border border-rose-500/45 bg-rose-500/10 text-xs font-semibold text-rose-600 dark:text-rose-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{roleWizardError}</span>
              </div>
            )}

            {/* STAGE 1: Full Verification Info Form */}
            {roleWizardStep === 1 && (
              <div className="space-y-4 text-xs max-h-[60vh] overflow-y-auto pr-1">
                <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-[var(--oe-ink)]">
                  <strong>Protected Role Lock:</strong> Switching between Student and Teacher changes your entire workspace, AI tools, and academic dashboard. Please complete all verification details below.
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-bold text-[var(--oe-ink)]">Full Legal Name Verification *</span>
                    <input
                      type="text"
                      value={rcFullName}
                      onChange={(e) => setRcFullName(e.target.value)}
                      placeholder="Enter your full name"
                      className="oe-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="font-bold text-[var(--oe-ink)]">
                      {authUser
                        ? `Confirm Email or User ID (${authUser.userCode || authUser.email}) *`
                        : `Confirm Active Guest ID (${guestId}) *`}
                    </span>
                    <input
                      type="text"
                      value={rcAccountCheck}
                      onChange={(e) => setRcAccountCheck(e.target.value)}
                      placeholder={authUser ? authUser.email : guestId}
                      className="oe-input w-full px-3.5 py-2.5 text-sm font-mono"
                    />
                  </label>

                  <label className="block space-y-1 sm:col-span-2">
                    <span className="font-bold text-[var(--oe-ink)]">
                      Institution / School / College / Coaching Name *
                    </span>
                    <input
                      type="text"
                      value={rcInstitution}
                      onChange={(e) => setRcInstitution(e.target.value)}
                      placeholder="e.g. Dhaka Collegiate School / Viqarunnisa Noon"
                      className="oe-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </label>

                  <label className="block space-y-1 sm:col-span-2">
                    <span className="font-bold text-[var(--oe-ink)]">
                      Detailed Reason for Changing Role (min 15 characters) *
                    </span>
                    <textarea
                      rows={2}
                      value={rcReason}
                      onChange={(e) => setRcReason(e.target.value)}
                      placeholder={`Explain why you are switching to ${
                        targetRole === 'teacher' ? 'Teacher / Sir' : 'Student'
                      } mode...`}
                      className="oe-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </label>
                </div>

                {targetRole === 'teacher' ? (
                  <div className="oe-subcard p-4 space-y-3 border-[#E11D48]/35 bg-[#E11D48]/5">
                    <p className="font-display font-extrabold text-sm text-[var(--oe-coral)] flex items-center gap-1.5">
                      <CheckSquare className="w-4 h-4" />
                      <span>Required Teacher Verification Info</span>
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="font-bold text-[var(--oe-muted)]">Designation / Title</span>
                        <select
                          value={rcDesignation}
                          onChange={(e) => setRcDesignation(e.target.value)}
                          className="oe-input w-full px-3 py-2 text-sm font-semibold"
                        >
                          <option value="Senior Lecturer">Senior Lecturer</option>
                          <option value="Assistant Teacher">Assistant Teacher</option>
                          <option value="Subject Coordinator">Subject Coordinator</option>
                          <option value="Professor / Head">Professor / Head</option>
                          <option value="Private / Batch Tutor">Private / Batch Tutor</option>
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-[var(--oe-ink)]">Primary Subject Taught *</span>
                        <input
                          type="text"
                          value={rcPrimarySubject}
                          onChange={(e) => setRcPrimarySubject(e.target.value)}
                          placeholder="e.g. Physics"
                          className="oe-input w-full px-3 py-2 text-sm"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-[var(--oe-ink)]">Teacher / Employee / Board ID *</span>
                        <input
                          type="text"
                          value={rcTeacherIdProof}
                          onChange={(e) => setRcTeacherIdProof(e.target.value)}
                          placeholder="e.g. TCH-2041 or Index No."
                          className="oe-input w-full px-3 py-2 text-sm font-mono"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-[var(--oe-muted)]">Teaching Experience</span>
                        <select
                          value={rcExperience}
                          onChange={(e) => setRcExperience(e.target.value)}
                          className="oe-input w-full px-3 py-2 text-sm font-semibold"
                        >
                          <option value="1–2 Years">1–2 Years</option>
                          <option value="3–5 Years">3–5 Years</option>
                          <option value="5+ Years">5+ Years</option>
                          <option value="10+ Years">10+ Years</option>
                          <option value="15+ Years">15+ Years</option>
                        </select>
                      </label>
                      <label className="block space-y-1 sm:col-span-2">
                        <span className="font-bold text-[var(--oe-muted)]">Secondary Subjects &amp; Board</span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={rcSecondarySubjects}
                            onChange={(e) => setRcSecondarySubjects(e.target.value)}
                            placeholder="Secondary subjects (optional)"
                            className="oe-input w-full px-3 py-2 text-sm"
                          />
                          <input
                            type="text"
                            value={rcBoard}
                            onChange={(e) => setRcBoard(e.target.value)}
                            placeholder="Education Board (e.g. NCTB)"
                            className="oe-input w-full px-3 py-2 text-sm"
                          />
                        </div>
                      </label>
                    </div>
                    <div className="space-y-1.5">
                      <span className="font-bold text-[var(--oe-ink)]">Select Classes You Teach *</span>
                      <div className="flex flex-wrap gap-1.5">
                        {ROLE_CHANGE_CLASSES.map((cls) => {
                          const active = rcClassesTaught.includes(cls);
                          return (
                            <button
                              key={cls}
                              type="button"
                              onClick={() => toggleRcTeacherClass(cls)}
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                                active
                                  ? 'bg-[#0284C7] text-white border-transparent'
                                  : 'bg-[var(--oe-surface)] border-[var(--oe-line)] text-[var(--oe-ink)]'
                              }`}
                            >
                              {active ? '✓ ' : ''}
                              {cls}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="oe-subcard p-4 space-y-3 border-[#0284C7]/35 bg-[#0284C7]/5">
                    <p className="font-display font-extrabold text-sm text-[var(--oe-cyan)] flex items-center gap-1.5">
                      <GraduationCap className="w-4 h-4" />
                      <span>Required Student Academic Info</span>
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="font-bold text-[var(--oe-muted)]">Class / Exam Level *</span>
                        <select
                          value={rcStudentClass}
                          onChange={(e) => setRcStudentClass(e.target.value)}
                          className="oe-input w-full px-3 py-2 text-sm font-semibold"
                        >
                          {ROLE_CHANGE_CLASSES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-[var(--oe-muted)]">Group / Stream</span>
                        <select
                          value={rcStudentGroup}
                          onChange={(e) => setRcStudentGroup(e.target.value)}
                          className="oe-input w-full px-3 py-2 text-sm font-semibold"
                        >
                          <option value="Science">Science</option>
                          <option value="Commerce">Business Studies / Commerce</option>
                          <option value="Arts">Humanities / Arts</option>
                          <option value="General">General</option>
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-[var(--oe-ink)]">Roll / Registration ID *</span>
                        <input
                          type="text"
                          value={rcStudentRoll}
                          onChange={(e) => setRcStudentRoll(e.target.value)}
                          placeholder="e.g. Sec-A · Roll 104"
                          className="oe-input w-full px-3 py-2 text-sm font-mono"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-[var(--oe-muted)]">Education Board &amp; Target GPA</span>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={rcBoard}
                            onChange={(e) => setRcBoard(e.target.value)}
                            placeholder="NCTB"
                            className="oe-input w-full px-3 py-2 text-sm"
                          />
                          <input
                            type="number"
                            min={1}
                            max={5}
                            step={0.1}
                            value={rcStudentTargetGpa}
                            onChange={(e) => setRcStudentTargetGpa(e.target.value)}
                            className="oe-input w-full px-3 py-2 text-sm font-mono"
                          />
                        </div>
                      </label>
                      <label className="block space-y-1 sm:col-span-2">
                        <span className="font-bold text-[var(--oe-ink)]">Study Goal Statement *</span>
                        <input
                          type="text"
                          value={rcStudentGoal}
                          onChange={(e) => setRcStudentGoal(e.target.value)}
                          placeholder="e.g. Achieve Golden GPA 5.00 in Board Exam"
                          className="oe-input w-full px-3 py-2 text-sm"
                        />
                      </label>
                    </div>
                  </div>
                )}

                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-surface)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rcAckInfo}
                    onChange={(e) => setRcAckInfo(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#0284C7]"
                  />
                  <span className="text-[var(--oe-ink)] leading-snug">
                    I verify that every piece of information entered above is accurate and belongs to my account.
                  </span>
                </label>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setRoleWizardOpen(false)}
                    className="oe-btn-ink px-4 py-2.5 text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleValidateRoleForm}
                    className="oe-btn-sun px-5 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Next: Confirmation (1/2)</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STAGE 2: Confirmation 1 of 2 */}
            {roleWizardStep === 2 && (
              <div className="space-y-4 text-xs">
                <div className="oe-subcard p-4 space-y-3 border-[#0284C7]/35 bg-[#0284C7]/5">
                  <div className="flex items-center justify-between border-b border-[var(--oe-line)] pb-2.5">
                    <span className="font-display font-extrabold text-sm text-[var(--oe-ink)]">
                      Confirmation 1 of 2 · Review Your Submitted Details
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300 font-mono font-bold text-[10px]">
                      {role.toUpperCase()} → {targetRole.toUpperCase()}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="p-2.5 rounded-xl bg-[var(--oe-surface)] border border-[var(--oe-line)]">
                      <p className="text-[10px] text-[var(--oe-muted)]">Verified Name &amp; Account</p>
                      <p className="font-bold text-[var(--oe-ink)] mt-0.5">{rcFullName}</p>
                      <p className="font-mono text-[11px] text-[var(--oe-cyan)]">{rcAccountCheck}</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[var(--oe-surface)] border border-[var(--oe-line)]">
                      <p className="text-[10px] text-[var(--oe-muted)]">Institution &amp; Board</p>
                      <p className="font-bold text-[var(--oe-ink)] mt-0.5">{rcInstitution}</p>
                      <p className="text-[11px] text-[var(--oe-muted)]">{rcBoard}</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[var(--oe-surface)] border border-[var(--oe-line)] sm:col-span-2">
                      <p className="text-[10px] text-[var(--oe-muted)]">
                        {targetRole === 'teacher' ? 'Teacher Verification Summary' : 'Student Academic Summary'}
                      </p>
                      <p className="font-bold text-[var(--oe-ink)] mt-0.5">
                        {targetRole === 'teacher'
                          ? `${rcDesignation} · ${rcPrimarySubject} · ID: ${rcTeacherIdProof}`
                          : `${rcStudentClass} (${rcStudentGroup}) · Roll: ${rcStudentRoll} · Target GPA ${rcStudentTargetGpa}`}
                      </p>
                      <p className="text-[11px] text-[var(--oe-muted)] mt-0.5">
                        Reason: {rcReason}
                      </p>
                    </div>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 p-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rcConfirm1Checked}
                    onChange={(e) => setRcConfirm1Checked(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-emerald-600"
                  />
                  <span className="font-semibold text-[var(--oe-ink)] leading-snug">
                    Confirmation 1/2: I have carefully reviewed all details above and confirm I want to proceed to the final step.
                  </span>
                </label>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRoleWizardError(null);
                      setRoleWizardStep(1);
                    }}
                    className="oe-btn-ink px-4 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Edit Info</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmStep1}
                    className="oe-btn-sun px-5 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Confirm (1/2) — Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STAGE 3: Confirmation 2 of 2 (Final Typed Phrase Check) */}
            {roleWizardStep === 3 && (
              <div className="space-y-4 text-xs">
                <div className="oe-subcard p-4 space-y-2 border-rose-500/45 bg-rose-500/10">
                  <p className="font-display font-extrabold text-sm text-rose-500 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Confirmation 2 of 2 · Final Role Lock Authorization</span>
                  </p>
                  <p className="text-[var(--oe-ink)] leading-relaxed">
                    Once confirmed, your active OpenExam AI workspace &amp; {authUser ? 'Turso Cloud role' : 'session role'} will switch to{' '}
                    <strong>{targetRole === 'teacher' ? t.teacherRole : t.studentRole}</strong> and lock again.
                  </p>
                </div>

                <label className="block space-y-1.5">
                  <span className="font-bold text-[var(--oe-ink)]">
                    Type <code className="px-2 py-0.5 rounded bg-[var(--oe-surface)] border border-[var(--oe-line)] font-mono text-[var(--oe-cyan)]">{requiredFinalPhrase}</code> below to complete Confirmation 2/2:
                  </span>
                  <input
                    type="text"
                    autoFocus
                    value={rcConfirm2Phrase}
                    onChange={(e) => setRcConfirm2Phrase(e.target.value)}
                    placeholder={requiredFinalPhrase}
                    className="oe-input w-full px-4 py-3 text-sm font-mono font-bold uppercase"
                  />
                </label>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRoleWizardError(null);
                      setRoleWizardStep(2);
                    }}
                    className="oe-btn-ink px-4 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Review</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCompleteRoleSwitch}
                    className="oe-btn-coral px-5 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      Confirm (2/2) — Switch to {targetRole === 'teacher' ? t.teacherRole : t.studentRole}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
