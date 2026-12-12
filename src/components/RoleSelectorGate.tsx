import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  Cloud,
  Compass,
  Edit3,
  Eye,
  EyeOff,
  Globe,
  GraduationCap,
  Heart,
  KeyRound,
  Lightbulb,
  Loader2,
  Lock,
  MailCheck,
  MapPin,
  PartyPopper,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { getTranslations } from '../data/languages';
import { WORLD_COUNTRIES, type CityGeo, type CountryGeo } from '../data/worldLocations';
import { AuthBackdrop3D } from './AuthBackdrop3D';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  GoogleAddressMap,
  GoogleAddressSearch,
  GoogleMapsProvider,
  type SelectedGooglePlace,
} from './GoogleAddressMap';
import { signInWithGoogleAccount } from '../services/googleAccountAuth';
import { syncFirebaseUserProfile } from '../firebase';
import type {
  AuthUser,
  UILanguage,
  UserProfileMetadata,
  UserRole,
} from '../types/workspace';

interface RoleSelectorGateProps {
  language: UILanguage;
  currentRole: UserRole | null;
  authUser: AuthUser | null;
  guestId: string;
  initialTab?: 'login' | 'signup' | 'guest';
  workspaceSnapshot: Record<string, unknown>;
  onAuthSuccess: (payload: {
    token: string;
    user: AuthUser;
    workspace: Record<string, unknown> | null;
  }) => void;
  onContinueAsGuest: (role: UserRole) => void;
  onSelectRoleOnly?: (role: UserRole) => void;
  onClose?: () => void;
}

type InstitutionKind = 'School' | 'College' | 'Madrasa' | 'University';

const STUDENT_CLASSES_BY_INSTITUTION: Record<InstitutionKind, string[]> = {
  School: [
    'Class 6',
    'Class 7',
    'Class 8 (JSC)',
    'Class 9–10 (SSC)',
    'O-Level / IGCSE',
  ],
  College: [
    'Class 11–12 (HSC)',
    'A-Level / IB',
    'Degree / Honours 1st Year',
  ],
  Madrasa: [
    'Dakhil (Class 6–8)',
    'Dakhil (Class 9–10)',
    'Alim (Class 11–12)',
    'Fazil / Kamil',
  ],
  University: [
    'Undergraduate (1st Year)',
    'Undergraduate (2nd–4th Year)',
    'Masters / Postgrad',
    'Medical / Engineering Admission',
  ],
};

const JUNIOR_NO_GROUP_CLASSES = new Set([
  'Class 6',
  'Class 7',
  'Class 8 (JSC)',
  'Dakhil (Class 6–8)',
]);

const TEACHER_CLASSES = [
  'Class 6–8',
  'Class 9–10 (SSC)',
  'Class 11–12 (HSC)',
  'O / A-Level',
  'Admission Prep',
  'University',
];

const SUBJECT_SUGGESTIONS = [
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

const EDUCATION_BOARDS = [
  'Dhaka Board',
  'Chattogram Board',
  'Rajshahi Board',
  'Sylhet Board',
  'Cumilla Board',
  'Jashore Board',
  'Barishal Board',
  'Dinajpur Board',
  'Mymensingh Board',
  'Madrasa Board',
  'Technical Board',
  'Cambridge / Edexcel',
  'CBSE / ICSE',
  'Public / Private University',
  'National / International',
];

const INSTITUTION_PLACEHOLDERS: Record<InstitutionKind, string> = {
  School: 'e.g. Rani Bilashmoni Govt. Boys High School / Viqarunnisa',
  College: 'e.g. Notre Dame College / Dhaka College',
  Madrasa: 'e.g. Tamirul Millat Kamil Madrasa',
  University: 'e.g. Dhaka University / BUET / North South University',
};

const EMAIL_TYPO_DOMAINS: Record<string, string> = {
  'gamil.com': 'gmail.com',
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'hotmal.com': 'hotmail.com',
  'hotmai.com': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
};

function suggestEmailTypoFix(email: string): string | null {
  const trimmed = email.trim().toLowerCase();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 0) return null;
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  const fixedDomain = EMAIL_TYPO_DOMAINS[domain];
  return fixedDomain ? `${local}@${fixedDomain}` : null;
}

// Clean kinetic focus shell (avoids dual-text overlays that overlap on mobile keyboards & autofill)
const AnimatedFieldShell: React.FC<{
  activeValue: string;
  children: React.ReactNode;
}> = ({ activeValue, children }) => {
  const [focused, setFocused] = useState(false);
  const progress = Math.min(100, activeValue.trim().length * 8);

  return (
    <div
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      className={`relative rounded-xl transition-all duration-200 ${
        focused
          ? 'ring-2 ring-[#38BDF8]/75 shadow-[0_0_24px_rgba(56,189,248,0.22)]'
          : ''
      }`}
    >
      {/* Left-side animated vertical focus beam */}
      <motion.div
        aria-hidden="true"
        animate={{
          scaleY: focused ? 1 : 0,
          opacity: focused ? 1 : 0,
        }}
        transition={{ duration: 0.2 }}
        className="pointer-events-none absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-gradient-to-b from-[#38BDF8] via-[#A855F7] to-[#10B981] z-20"
      />

      {children}

      <div className="pointer-events-none absolute left-3 right-3 bottom-0 h-[2px] overflow-hidden rounded-full bg-transparent z-20">
        <motion.div
          className="h-full bg-gradient-to-r from-[#38BDF8] via-[#A855F7] to-[#10B981]"
          animate={{
            width: focused ? `${Math.max(18, progress)}%` : activeValue ? '100%' : '0%',
            opacity: focused || activeValue ? 0.92 : 0,
          }}
          transition={{ duration: 0.25 }}
        />
      </div>
    </div>
  );
};

export const RoleSelectorGate: React.FC<RoleSelectorGateProps> = ({
  language,
  currentRole,
  authUser,
  guestId,
  initialTab = 'login',
  workspaceSnapshot,
  onAuthSuccess,
  onContinueAsGuest,
  onSelectRoleOnly,
  onClose,
}) => {
  const t = getTranslations(language);
  const [tab, setTab] = useState<'login' | 'signup' | 'guest'>(initialTab);

  // Login State (NO Student/Teacher selection — ID/Email/Phone/Username + Password only)
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Multi-Step Sign Up State
  const [signupStep, setSignupStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [showSignupPass, setShowSignupPass] = useState(false);

  const [signupRole, setSignupRole] = useState<UserRole>(currentRole ?? 'student');

  // Rich Student Profile State
  const [institutionType, setInstitutionType] = useState<InstitutionKind>('School');
  const [institutionName, setInstitutionName] = useState('');
  const [classLevel, setClassLevel] = useState('Class 9–10 (SSC)');
  const [groupStream, setGroupStream] =
    useState<NonNullable<UserProfileMetadata['groupStream']>>('Science');
  const [department, setDepartment] = useState('');
  const [boardName, setBoardName] = useState('Dhaka Board');
  const [rollOrSection, setRollOrSection] = useState('');
  const [targetGpa, setTargetGpa] = useState('5.00');
  const [examTerm, setExamTerm] = useState('Pre-Test / Board');
  const [studyGoal, setStudyGoal] = useState('');
  const [weakSubjects, setWeakSubjects] = useState('');

  // Student Study Habits & Favorite Subjects
  const [dailyStudyHours, setDailyStudyHours] = useState<number>(3);
  const [weeklyStudyDays, setWeeklyStudyDays] = useState<number>(6);
  const [favoriteSubjects, setFavoriteSubjects] = useState<string[]>(['Physics', 'General Math']);

  // Rich Teacher Profile State
  const [designation, setDesignation] = useState('Senior Lecturer');
  const [primarySubject, setPrimarySubject] = useState('Physics');
  const [secondarySubjects, setSecondarySubjects] = useState('');
  const [classesTaught, setClassesTaught] = useState<string[]>(['Class 9–10 (SSC)']);
  const [experienceYears, setExperienceYears] = useState('5+ Years');
  const [teachingBio, setTeachingBio] = useState('');

  // Step 4: Country Search + 3D Earth + Google Maps Street/Campus Address State
  const [countrySearch, setCountrySearch] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<CountryGeo>(WORLD_COUNTRIES[0]);
  const [citySearch, setCitySearch] = useState('');
  const [selectedCity, setSelectedCity] = useState<CityGeo>(WORLD_COUNTRIES[0].cities[0]);
  const [streetAddress, setStreetAddress] = useState('');
  const [placeId, setPlaceId] = useState<string | undefined>(undefined);
  const [customLatLng, setCustomLatLng] = useState<{ lat: number; lng: number } | null>(null);
  const [globeZoomMode, setGlobeZoomMode] = useState<'idle' | 'country' | 'city'>('idle');

  // Verification OTP, Typo Fix, Celebration & Suspenseful Login Overlays
  const [otpInput, setOtpInput] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [editingPendingEmail, setEditingPendingEmail] = useState(false);
  const [correctedPendingEmail, setCorrectedPendingEmail] = useState('');

  const [celebrationPayload, setCelebrationPayload] = useState<{
    token: string;
    user: AuthUser;
    workspace: Record<string, unknown> | null;
  } | null>(null);

  const [loginSuspense, setLoginSuspense] = useState<{
    phase: 1 | 2 | 3;
    payload: {
      token: string;
      user: AuthUser;
      workspace: Record<string, unknown> | null;
    };
  } | null>(null);

  // Status feedback
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleAccountPending, setGoogleAccountPending] = useState<{
    idToken: string;
    email: string;
    name: string;
    photoUrl?: string;
  } | null>(null);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState<string | null>(null);
  const [createdUserCode, setCreatedUserCode] = useState<string | null>(null);

  const availableClassesForInstitution = STUDENT_CLASSES_BY_INSTITUTION[institutionType];
  const hideGroupStream =
    institutionType === 'University' || JUNIOR_NO_GROUP_CLASSES.has(classLevel);

  const emailTypoSuggestion = useMemo(
    () => suggestEmailTypoFix(signupEmail),
    [signupEmail]
  );

  const pendingEmailTypoSuggestion = useMemo(
    () => (pendingVerifyEmail ? suggestEmailTypoFix(pendingVerifyEmail) : null),
    [pendingVerifyEmail]
  );

  const activeLat = customLatLng?.lat ?? (globeZoomMode === 'city' ? selectedCity.lat : selectedCountry.lat);
  const activeLng = customLatLng?.lng ?? (globeZoomMode === 'city' ? selectedCity.lng : selectedCountry.lng);

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return WORLD_COUNTRIES;
    return WORLD_COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.nativeName.toLowerCase().includes(q) ||
        c.continent.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q)
    );
  }, [countrySearch]);

  const filteredCities = useMemo(() => {
    const q = citySearch.trim().toLowerCase();
    if (!q) return selectedCountry.cities;
    return selectedCountry.cities.filter(
      (city) =>
        city.name.toLowerCase().includes(q) ||
        city.regionLabel.toLowerCase().includes(q)
    );
  }, [selectedCountry, citySearch]);

  // Personalized Study Blueprint Advice from daily hours + weekly days + favorites + weak subject
  const studyAdvice = useMemo(() => {
    const weeklyHours = Math.round(dailyStudyHours * weeklyStudyDays * 10) / 10;
    const favText =
      favoriteSubjects.length > 0 ? favoriteSubjects.slice(0, 2).join(' & ') : 'your favorite topic';
    const weakText = weakSubjects.trim() || 'challenging chapters';
    const paceNote =
      dailyStudyHours < 2
        ? `At ${dailyStudyHours}h/day (${weeklyHours}h/wk), focus strictly on 2 high-yield blocks: 25m ${favText} warmup + 45m active practice on ${weakText}.`
        : dailyStudyHours <= 4
          ? `Strong rhythm (${weeklyHours}h/week)! Run two 50m deep blocks: tackle ${weakText} first when fresh, reward yourself with ${favText}, and log 10–15 MCQs before sleep.`
          : `Intensive scholar schedule (${weeklyHours}h/week): split into morning concept mastery (${weakText}), afternoon Srijonshil/past-paper timed drills, and 20m ${favText} rapid revision with breaks every 50 minutes.`;
    return { weeklyHours, paceNote };
  }, [dailyStudyHours, weeklyStudyDays, favoriteSubjects, weakSubjects]);

  // Live Signup Completion Percentage
  const completionPct = useMemo(() => {
    let score = 0;
    if (fullName.trim().length >= 2) score += 12;
    if (signupEmail.includes('@')) score += 12;
    if (googleAccountPending || signupPassword.length >= 8) score += 12;
    if (username.trim().length >= 3) score += 8;
    if (phone.trim().length >= 6) score += 6;
    if (signupStep >= 2) score += 10;
    if (institutionName.trim().length >= 2) score += 10;
    if (signupRole === 'student') {
      if (classLevel) score += 6;
      if (favoriteSubjects.length > 0 || studyGoal.trim() || weakSubjects.trim()) score += 8;
    } else {
      if (primarySubject.trim()) score += 6;
      if (classesTaught.length > 0) score += 8;
    }
    if (globeZoomMode !== 'idle') score += 8;
    if (globeZoomMode === 'city' || customLatLng || signupStep >= 5) score += 8;
    return Math.min(100, Math.max(8, score));
  }, [
    fullName,
    signupEmail,
    signupPassword,
    googleAccountPending,
    username,
    phone,
    signupStep,
    institutionName,
    signupRole,
    classLevel,
    favoriteSubjects.length,
    studyGoal,
    weakSubjects,
    primarySubject,
    classesTaught.length,
    globeZoomMode,
    customLatLng,
  ]);

  const handleSelectInstitution = (kind: InstitutionKind) => {
    setInstitutionType(kind);
    const validList = STUDENT_CLASSES_BY_INSTITUTION[kind];
    if (!validList.includes(classLevel)) {
      setClassLevel(validList[0]);
    }
    if (kind === 'Madrasa') {
      setBoardName('Madrasa Board');
    } else if (kind === 'University') {
      setBoardName('Public / Private University');
    } else if (boardName === 'Madrasa Board' || boardName === 'Public / Private University') {
      setBoardName('Dhaka Board');
    }
  };

  const toggleFavoriteSubject = (subj: string) => {
    setFavoriteSubjects((prev) =>
      prev.includes(subj) ? prev.filter((s) => s !== subj) : [...prev, subj]
    );
  };

  const toggleTeacherClass = (cls: string) => {
    setClassesTaught((prev) =>
      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
    );
  };

  const handlePickCountry = (country: CountryGeo) => {
    setSelectedCountry(country);
    setSelectedCity(country.cities[0]);
    setCustomLatLng(null);
    setStreetAddress('');
    setPlaceId(undefined);
    setCitySearch('');
    setGlobeZoomMode('country');
  };

  const handlePickCity = (city: CityGeo) => {
    setSelectedCity(city);
    setCustomLatLng(null);
    setStreetAddress(`${city.name}, ${selectedCountry.name}`);
    setGlobeZoomMode('city');
  };

  const handleSelectGooglePlace = (place: SelectedGooglePlace) => {
    setStreetAddress(place.address);
    setPlaceId(place.placeId);
    setCustomLatLng({ lat: place.lat, lng: place.lng });
    setGlobeZoomMode('city');
  };

  const triggerSuspensefulLogin = (payload: {
    token: string;
    user: AuthUser;
    workspace: Record<string, unknown> | null;
  }) => {
    setLoginSuspense({ phase: 1, payload });
    window.setTimeout(() => {
      setLoginSuspense((prev) => (prev ? { ...prev, phase: 2 } : null));
    }, 520);
    window.setTimeout(() => {
      setLoginSuspense((prev) => (prev ? { ...prev, phase: 3 } : null));
    }, 1050);
    window.setTimeout(() => {
      setLoginSuspense(null);
      onAuthSuccess(payload);
    }, 1580);
  };

  const triggerVerificationCelebration = (payload: {
    token: string;
    user: AuthUser;
    workspace: Record<string, unknown> | null;
  }) => {
    setPendingVerifyEmail(null);
    setInfoMsg(null);
    setErrorMsg(null);
    setCelebrationPayload(payload);
    window.setTimeout(() => {
      setCelebrationPayload(null);
      onAuthSuccess(payload);
    }, 2300);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: loginIdentifier.trim(),
          password: loginPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.requiresVerification) {
          setPendingVerifyEmail(data.email || loginIdentifier.trim());
        }
        throw new Error(data.error || 'Login failed.');
      }
      triggerSuspensefulLogin({
        token: data.token,
        user: data.user,
        workspace: data.workspace ?? null,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    const profilePayload: UserProfileMetadata = {
      institutionType,
      institutionName: institutionName.trim() || 'OpenExam Academy',
      classLevel: signupRole === 'student' ? classLevel : `${designation} · ${primarySubject}`,
      groupStream:
        signupRole === 'student'
          ? hideGroupStream
            ? 'General'
            : groupStream
          : 'General',
      department:
        signupRole === 'student' && institutionType === 'University'
          ? department.trim() || undefined
          : undefined,
      boardName,
      rollOrSection: rollOrSection.trim() || undefined,
      targetGpa: signupRole === 'student' ? targetGpa : undefined,
      examTerm: signupRole === 'student' ? examTerm : undefined,
      studyGoal: studyGoal.trim() || undefined,
      weakSubjects: weakSubjects.trim() || undefined,
      dailyStudyHours: signupRole === 'student' ? dailyStudyHours : undefined,
      weeklyStudyDays: signupRole === 'student' ? weeklyStudyDays : undefined,
      favoriteSubjects: signupRole === 'student' ? favoriteSubjects : undefined,
      designation: signupRole === 'teacher' ? designation : undefined,
      primarySubject: signupRole === 'teacher' ? primarySubject : undefined,
      secondarySubjects: signupRole === 'teacher' ? secondarySubjects.trim() || undefined : undefined,
      classesTaught: signupRole === 'teacher' ? classesTaught : undefined,
      experienceYears: signupRole === 'teacher' ? experienceYears : undefined,
      teachingBio: teachingBio.trim() || undefined,
      country: selectedCountry.name,
      countryCode: selectedCountry.code,
      city: selectedCity.name,
      streetAddress: streetAddress.trim() || undefined,
      placeId,
      lat: activeLat,
      lng: activeLng,
      timezone: selectedCity.timezone || selectedCountry.timezone,
      profileCompletionPct: completionPct,
    };

    const existingPrefs =
      workspaceSnapshot.prefs && typeof workspaceSnapshot.prefs === 'object'
        ? (workspaceSnapshot.prefs as Record<string, unknown>)
        : {};

    const seededWorkspace = {
      ...workspaceSnapshot,
      prefs: {
        ...existingPrefs,
        studentName: fullName.trim() || 'Student',
        avatarDataUrl:
          (typeof existingPrefs.avatarDataUrl === 'string' && existingPrefs.avatarDataUrl) ||
          googleAccountPending?.photoUrl ||
          existingPrefs.avatarDataUrl,
        schoolName: profilePayload.institutionName || existingPrefs.schoolName,
        classLevel: profilePayload.classLevel || existingPrefs.classLevel,
        boardName: profilePayload.boardName || existingPrefs.boardName,
        rollNumber: profilePayload.rollOrSection || existingPrefs.rollNumber,
        dailyStudyHours,
        weeklyStudyDays,
        favoriteSubjects,
        dailyTargetMinutes: Math.max(30, Math.round(dailyStudyHours * 60)),
        goalStatement:
          (signupRole === 'student' ? studyGoal.trim() : teachingBio.trim()) ||
          existingPrefs.goalStatement,
      },
    };

    try {
      if (googleAccountPending) {
        const res = await fetch('/api/auth/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            idToken: googleAccountPending.idToken,
            mode: 'signup',
            name: fullName.trim(),
            username: username.trim() || undefined,
            phone: phone.trim() || undefined,
            role: signupRole,
            profile: profilePayload,
            workspace: seededWorkspace,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.token || !data.user) {
          throw new Error(data.error || 'Could not finish Google account setup.');
        }
        setGoogleAccountPending(null);
        triggerVerificationCelebration({
          token: data.token,
          user: data.user,
          workspace: data.workspace ?? null,
        });
        return;
      }

      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: fullName.trim(),
          username: username.trim() || undefined,
          phone: phone.trim() || undefined,
          email: signupEmail.trim(),
          password: signupPassword,
          role: signupRole,
          profile: profilePayload,
          workspace: seededWorkspace,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not create account.');
      }
      setPendingVerifyEmail(data.email || signupEmail.trim());
      setCreatedUserCode(data.userCode || null);
      setOtpInput('');
      setInfoMsg(
        data.message ||
          `Verification code & link sent to ${signupEmail.trim()}. Enter the 6-digit code below or click the email link!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Signup failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAccountAuth = async (mode: 'login' | 'signup') => {
    setErrorMsg(null);
    setInfoMsg(null);
    setGoogleLoading(true);
    try {
      const hintEmail =
        mode === 'login' && loginIdentifier.includes('@')
          ? loginIdentifier.trim()
          : mode === 'signup' && signupEmail.includes('@')
            ? signupEmail.trim()
            : undefined;
      const gResult = await signInWithGoogleAccount(hintEmail);
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken: gResult.idToken,
          mode: 'login',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Google authentication failed.');
      }

      if (data.token && data.user) {
        setGoogleAccountPending(null);
        void syncFirebaseUserProfile({
          displayName: data.user.name || gResult.name,
          role: data.user.role === 'teacher' ? 'teacher' : 'student',
          language,
          classLevel: data.user.profile?.classLevel || classLevel,
        }).catch(() => {});
        triggerSuspensefulLogin({
          token: data.token,
          user: data.user,
          workspace: data.workspace ?? null,
        });
        return;
      }

      if (data.needsProfileCompletion && data.googleProfile) {
        const gp = data.googleProfile as {
          email: string;
          name: string;
          picture?: string;
        };
        setGoogleAccountPending({
          idToken: gResult.idToken,
          email: gp.email,
          name: gp.name,
          photoUrl: gp.picture || gResult.photoUrl,
        });
        setFullName((prev) => prev.trim() || gp.name || '');
        setSignupEmail(gp.email);
        if (!username.trim()) {
          const autoHandle = gp.email
            .split('@')[0]
            .toLowerCase()
            .replace(/[^a-z0-9._-]/g, '')
            .slice(0, 24);
          if (autoHandle.length >= 3) {
            setUsername(autoHandle);
          }
        }
        setTab('signup');
        setSignupStep(2);
        setInfoMsg(
          `Verified with Google (${gp.email}). Choose Student or Teacher below — no password or email code needed!`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleQuickGoogleSignup = async () => {
    if (!googleAccountPending) return;
    setErrorMsg(null);
    setGoogleLoading(true);
    try {
      const existingPrefs =
        workspaceSnapshot.prefs && typeof workspaceSnapshot.prefs === 'object'
          ? (workspaceSnapshot.prefs as Record<string, unknown>)
          : {};
      const quickProfile: UserProfileMetadata = {
        institutionType,
        institutionName: institutionName.trim() || 'OpenExam Academy',
        classLevel: signupRole === 'student' ? classLevel : `${designation} · ${primarySubject}`,
        boardName,
        country: selectedCountry.name,
        countryCode: selectedCountry.code,
        city: selectedCity.name,
        lat: activeLat,
        lng: activeLng,
        timezone: selectedCity.timezone || selectedCountry.timezone,
        profileCompletionPct: completionPct,
      };
      const seededWorkspace = {
        ...workspaceSnapshot,
        prefs: {
          ...existingPrefs,
          studentName: fullName.trim() || googleAccountPending.name,
          avatarDataUrl:
            (typeof existingPrefs.avatarDataUrl === 'string' && existingPrefs.avatarDataUrl) ||
            googleAccountPending.photoUrl ||
            existingPrefs.avatarDataUrl,
          schoolName: quickProfile.institutionName || existingPrefs.schoolName,
          classLevel: quickProfile.classLevel || existingPrefs.classLevel,
          boardName: quickProfile.boardName || existingPrefs.boardName,
        },
      };

      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken: googleAccountPending.idToken,
          mode: 'signup',
          name: fullName.trim() || googleAccountPending.name,
          username: username.trim() || undefined,
          phone: phone.trim() || undefined,
          role: signupRole,
          profile: quickProfile,
          workspace: seededWorkspace,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || 'Could not complete Google Sign Up.');
      }
      setGoogleAccountPending(null);
      triggerVerificationCelebration({
        token: data.token,
        user: data.user,
        workspace: data.workspace ?? null,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Sign Up failed.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const targetEmail = (pendingVerifyEmail || signupEmail).trim();
    const cleanCode = otpInput.replace(/\D/g, '').slice(0, 6);
    if (!targetEmail || cleanCode.length !== 6) {
      setErrorMsg('Please enter the 6-digit code sent to your email.');
      return;
    }
    setVerifyingOtp(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail, code: cleanCode }),
      });
      const data = await res.json();
      if (!res.ok || !data.verified) {
        throw new Error(data.error || 'Invalid verification code.');
      }
      triggerVerificationCelebration({
        token: data.token,
        user: data.user,
        workspace: data.workspace ?? null,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleChangePendingEmail = async (overrideEmail?: string) => {
    const oldEmail = (pendingVerifyEmail || signupEmail).trim();
    const nextEmail = (overrideEmail ?? correctedPendingEmail).trim();
    if (!oldEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(nextEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    setResending(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/change-pending-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oldEmail, newEmail: nextEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not update email address.');
      }
      setPendingVerifyEmail(data.email);
      setSignupEmail(data.email);
      setEditingPendingEmail(false);
      setCorrectedPendingEmail('');
      setInfoMsg(data.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update email.');
    } finally {
      setResending(false);
    }
  };

  const handleResendVerification = async () => {
    const targetEmail = (pendingVerifyEmail || signupEmail).trim();
    if (!targetEmail || !targetEmail.includes('@')) return;
    setResending(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not resend verification code.');
      }
      setInfoMsg(data.message || `Fresh 6-digit code & link sent to ${targetEmail}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Resend failed.');
    } finally {
      setResending(false);
    }
  };

  const validateAndNext = () => {
    setErrorMsg(null);
    if (signupStep === 1) {
      if (fullName.trim().length < 2) {
        setErrorMsg('Please enter your full name first (minimum 2 characters).');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(signupEmail.trim())) {
        setErrorMsg('Please enter a valid email address for verification.');
        return;
      }
      if (!googleAccountPending && signupPassword.length < 8) {
        setErrorMsg('Please choose a password with at least 8 characters.');
        return;
      }
      setSignupStep(2);
      return;
    }
    if (signupStep === 2) {
      setSignupStep(3);
      return;
    }
    if (signupStep === 3) {
      if (institutionName.trim().length < 2) {
        setErrorMsg(
          signupRole === 'teacher'
            ? 'Please enter your school, college, or coaching name.'
            : `Please enter your ${institutionType.toLowerCase()} name.`
        );
        return;
      }
      setSignupStep(4);
      return;
    }
    if (signupStep === 4) {
      setSignupStep(5);
    }
  };

  const stepLabels = ['Identity', 'Role', 'Academics', 'Location & Map', 'Verify'];
  const eyebrowBadge =
    tab === 'signup'
      ? 'OpenExam AI · SIGN UP'
      : tab === 'login'
        ? 'OpenExam AI · LOG IN'
        : 'OpenExam AI · GUEST ID';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="OpenExam AI Fullscreen Auth Studio"
      className="fixed inset-0 z-50 overflow-y-auto bg-[#030716]"
    >
      {/* Dedicated Fullscreen 3D Animated Objects Behind Login & Sign Up */}
      <AuthBackdrop3D mode={tab} role={signupRole} signupStep={signupStep} />

      <div className="relative z-10 min-h-[100dvh] flex flex-col items-center p-2.5 sm:p-6 lg:p-8">
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className={`my-auto w-full ${
            tab === 'signup' ? 'max-w-4xl' : 'max-w-3xl'
          } rounded-[20px] sm:rounded-[24px] bg-[var(--oe-bg-elevated)]/92 text-[var(--oe-ink)] border border-[var(--oe-line)] shadow-[0_28px_90px_rgba(2,6,23,0.78)] p-4 sm:p-8 space-y-5 sm:space-y-6 relative overflow-hidden`}
        >
          {currentRole && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close account studio"
              className="absolute top-3.5 right-3.5 sm:top-5 sm:right-5 p-2 rounded-full border border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)] cursor-pointer z-20"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {/* Suspenseful Multi-Phase Login Unlock Overlay */}
          <AnimatePresence>
            {loginSuspense && (
              <motion.div
                key="login-suspense"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 overflow-y-auto bg-[#050B1E]/96 flex flex-col items-center justify-center p-6 sm:p-8 text-center space-y-6"
              >
                <div className="relative flex items-center justify-center">
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 3, repeat: Infinity, ease: 'linear' }}
                    className="w-28 h-28 rounded-full border-2 border-dashed border-[#38BDF8]/70"
                  />
                  <motion.div
                    animate={{ rotate: -360 }}
                    transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
                    className="absolute w-20 h-20 rounded-full border-2 border-[#A855F7]/80 border-t-transparent"
                  />
                  <motion.div
                    initial={{ scale: 0.6 }}
                    animate={{ scale: loginSuspense.phase === 3 ? 1.15 : 1 }}
                    className="absolute w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0284C7] to-[#7C3AED] text-white flex items-center justify-center shadow-xl"
                  >
                    {loginSuspense.phase === 3 ? (
                      <ShieldCheck className="w-6 h-6 text-emerald-300" />
                    ) : (
                      <Cloud className="w-6 h-6" />
                    )}
                  </motion.div>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={loginSuspense.phase}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className="space-y-2 max-w-md"
                  >
                    <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#38BDF8]">
                      {loginSuspense.phase === 1
                        ? 'PHASE 1/3 · VERIFYING IDENTITY'
                        : loginSuspense.phase === 2
                          ? 'PHASE 2/3 · LOADING TURSO CLOUD'
                          : 'ACCESS GRANTED'}
                    </p>
                    <h3 className="font-display font-extrabold text-2xl text-white">
                      {loginSuspense.phase === 1
                        ? 'Authenticating Encrypted Credentials...'
                        : loginSuspense.phase === 2
                          ? `Detected ${loginSuspense.payload.user.role === 'teacher' ? 'Teacher / Sir Portal' : 'Student Workspace'}...`
                          : `Welcome Back, ${loginSuspense.payload.user.name}!`}
                    </h3>
                    <p className="text-xs text-slate-300">
                      {loginSuspense.phase === 3
                        ? `Opening your ${loginSuspense.payload.user.userCode || ''} synced environment.`
                        : 'Connecting your study notes, syllabus plan & profile settings.'}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Celebratory Congratulations Verification Screen */}
          <AnimatePresence>
            {celebrationPayload && (
              <motion.div
                key="verify-celebration"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 overflow-y-auto bg-[#050E22]/96 flex flex-col items-center justify-center p-6 sm:p-8 text-center space-y-5"
              >
                {/* Floating celebratory particles */}
                {Array.from({ length: 14 }).map((_, i) => (
                  <motion.span
                    key={`conf-${i}`}
                    initial={{ opacity: 0, y: 20, x: 0, scale: 0 }}
                    animate={{
                      opacity: [0, 1, 0],
                      y: [-10, -110 - (i % 4) * 30],
                      x: ((i % 2 === 0 ? 1 : -1) * (30 + i * 16)),
                      scale: [0.4, 1.2, 0.7],
                      rotate: i * 45,
                    }}
                    transition={{ duration: 1.8, repeat: Infinity, delay: i * 0.08 }}
                    className={`pointer-events-none absolute w-2.5 h-2.5 rounded-sm ${
                      i % 3 === 0 ? 'bg-emerald-400' : i % 3 === 1 ? 'bg-sky-400' : 'bg-amber-400'
                    }`}
                  />
                ))}

                <motion.div
                  initial={{ scale: 0, rotate: -25 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                  className="w-20 h-20 rounded-3xl bg-gradient-to-br from-emerald-400 to-sky-500 text-slate-950 flex items-center justify-center shadow-[0_0_40px_rgba(16,185,129,0.5)]"
                >
                  <PartyPopper className="w-10 h-10" />
                </motion.div>

                <div className="space-y-2 max-w-md">
                  <p className="text-xs font-mono uppercase tracking-[0.2em] text-emerald-400 font-bold">
                    CONGRATULATIONS! ACCOUNT VERIFIED
                  </p>
                  <h3 className="font-display font-extrabold text-3xl text-white">
                    Welcome to OpenExam AI, {celebrationPayload.user.name}!
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-300">
                    Your Turso Cloud ID{' '}
                    <span className="font-mono font-bold text-amber-300">
                      {celebrationPayload.user.userCode}
                    </span>{' '}
                    is now active as{' '}
                    <strong className="text-sky-300">
                      {celebrationPayload.user.role === 'teacher' ? 'Teacher / Sir' : 'Student'}
                    </strong>
                    .
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const p = celebrationPayload;
                    setCelebrationPayload(null);
                    onAuthSuccess(p);
                  }}
                  className="oe-btn-sun px-7 py-3 text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Enter Your Workspace</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Studio Header + Mode Tabs */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--oe-line)] pb-5 pr-11 sm:pr-12">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wider text-[var(--oe-cyan)]">
                <Sparkles className="w-3.5 h-3.5 text-[var(--oe-violet)]" />
                <span>{eyebrowBadge}</span>
              </div>
              <h2 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-[var(--oe-ink)]">
                {tab === 'login'
                  ? 'Welcome Back — Sign In'
                  : tab === 'signup'
                    ? 'Create Your Academic Passport'
                    : 'Temporary Guest Access'}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--oe-muted)]">
                {tab === 'login'
                  ? 'Enter your User ID, Email, Phone, or Username — your Student or Teacher dashboard opens automatically.'
                  : tab === 'signup'
                    ? 'Complete your academic profile, study routine & campus location on 3D Earth + Google Maps.'
                    : 'Quick local preview without an account. Browser data clears if site data is wiped.'}
              </p>
            </div>

            {/* Spring-Animated 3-Way Mode Switcher */}
            <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-surface)] shrink-0">
              {[
                { id: 'login' as const, label: 'Log In', icon: KeyRound },
                { id: 'signup' as const, label: 'Sign Up', icon: UserPlus },
                { id: 'guest' as const, label: 'Guest ID', icon: AlertTriangle },
              ].map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className={`relative min-h-[40px] inline-flex items-center justify-center gap-1.5 py-2 px-2 sm:px-3.5 rounded-xl text-[11px] sm:text-xs font-display font-bold cursor-pointer transition-colors ${
                      active ? 'text-white' : 'text-[var(--oe-muted)] hover:text-[var(--oe-ink)]'
                    }`}
                  >
                    {active && (
                      <motion.div
                        layoutId="authModeActivePill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className={`absolute inset-0 rounded-xl shadow-sm ${
                          item.id === 'guest'
                            ? 'bg-amber-500'
                            : 'bg-gradient-to-r from-[#0284C7] to-[#7C3AED]'
                        }`}
                      />
                    )}
                    <Icon className="w-3.5 h-3.5 relative z-10" />
                    <span className="relative z-10">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Existing Signed-In Session Banner (Role Locked — switch only via verified Profile wizard) */}
          {authUser && (
            <div className="oe-subcard p-4 flex flex-wrap items-center justify-between gap-3 border-emerald-500/35 bg-emerald-500/5">
              <div className="flex items-center gap-2.5 text-xs">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                <div>
                  <p className="font-bold text-[var(--oe-ink)]">
                    Signed in as {authUser.name}
                    {authUser.userCode ? ` (${authUser.userCode})` : ''}
                  </p>
                  <p className="text-[11px] text-[var(--oe-muted)]">
                    {authUser.email} · Role Locked: {authUser.role === 'teacher' ? t.teacherRole : t.studentRole}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold ${
                    authUser.role === 'teacher'
                      ? 'bg-[#E11D48] text-white'
                      : 'bg-[#0284C7] text-white'
                  }`}
                >
                  <Lock className="w-3 h-3" />
                  <span>{authUser.role === 'teacher' ? t.teacherRole : t.studentRole}</span>
                </span>
                {onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="oe-btn-ink px-3 py-1.5 text-xs cursor-pointer"
                  >
                    Return to Workspace
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Error & Pending Verification (with 6-digit OTP + Typo Edit!) */}
          <AnimatePresence mode="wait">
            {errorMsg && (
              <motion.div
                key="auth-error"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="p-3.5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300 space-y-2"
              >
                <p className="font-semibold">{errorMsg}</p>
              </motion.div>
            )}
          </AnimatePresence>

          {pendingVerifyEmail && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-4 rounded-2xl border border-emerald-500/45 bg-emerald-500/10 text-xs space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <MailCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-display font-bold text-sm text-[var(--oe-ink)]">
                      Verify your email: <span className="font-mono text-emerald-400">{pendingVerifyEmail}</span>
                    </p>
                    <p className="text-[var(--oe-muted)]">
                      {infoMsg || 'Enter the 6-digit code sent to your inbox (check Spam/Promotions if missing) OR click the link inside the email.'}
                    </p>
                    {createdUserCode && (
                      <p className="font-mono text-[11px] text-[var(--oe-ink)]">
                        Your OpenExam User ID: <strong className="text-[#38BDF8]">{createdUserCode}</strong>
                      </p>
                    )}
                    {pendingEmailTypoSuggestion && (
                      <div className="pt-1 flex flex-wrap items-center gap-2 text-amber-400">
                        <span>Typo detected in email domain?</span>
                        <button
                          type="button"
                          onClick={() => void handleChangePendingEmail(pendingEmailTypoSuggestion)}
                          className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-[11px] cursor-pointer"
                        >
                          Fix to {pendingEmailTypoSuggestion} & Resend
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEditingPendingEmail((v) => !v);
                    setCorrectedPendingEmail(pendingVerifyEmail);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--oe-line)] bg-[var(--oe-surface)] text-[11px] font-bold text-[var(--oe-ink)] cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>Change Email</span>
                </button>
              </div>

              {editingPendingEmail && (
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                  <input
                    type="email"
                    value={correctedPendingEmail}
                    onChange={(e) => setCorrectedPendingEmail(e.target.value)}
                    placeholder="Enter corrected email (e.g. name@gmail.com)"
                    className="oe-input w-full sm:flex-1 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={resending}
                    onClick={() => void handleChangePendingEmail()}
                    className="oe-btn-sun w-full sm:w-auto px-4 py-2 text-xs cursor-pointer disabled:opacity-60"
                  >
                    {resending ? 'Updating...' : 'Save & Send Code'}
                  </button>
                </div>
              )}

              {/* 6-Digit Code Direct Verification Row */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit code"
                  className="oe-input w-full sm:w-44 px-3.5 py-2 text-sm font-mono tracking-[0.22em] font-bold text-center"
                />
                <button
                  type="button"
                  disabled={verifyingOtp || otpInput.length !== 6}
                  onClick={() => void handleVerifyOtp()}
                  className="oe-btn-sun px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {verifyingOtp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>Verify 6-Digit Code</span>
                </button>
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={resending}
                  className="oe-btn-ink px-3 py-2 text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                >
                  {resending ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                  <span>Resend Code & Link</span>
                </button>
              </div>
            </motion.div>
          )}

          {/* Animated Tab Content */}
          <AnimatePresence mode="wait">
            {/* =======================================================
                TAB 1: CLEAN LOG IN (NO TEACHER/STUDENT PROMPT!)
                Only ID / Email / Phone / Username + Password
               ======================================================= */}
            {tab === 'login' && (
              <motion.div
                key="tab-login"
                initial={{ opacity: 0, x: -24, scale: 0.98 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 24, scale: 0.98 }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
              >
                <form onSubmit={handleLogin} className="lg:col-span-7 space-y-4">
                  <label className="block space-y-1.5 text-xs">
                    <span className="font-bold text-[var(--oe-ink)]">
                      User ID / Email / Phone / Username
                    </span>
                    <AnimatedFieldShell activeValue={loginIdentifier}>
                      <div className="relative">
                        <User className="w-4 h-4 text-[var(--oe-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-20" />
                        <input
                          type="text"
                          required
                          autoFocus
                          value={loginIdentifier}
                          onChange={(e) => setLoginIdentifier(e.target.value)}
                          placeholder="OE-849201, @username, +8801..., or email"
                          className="oe-input w-full pl-10 pr-4 py-3 text-base sm:text-sm"
                        />
                      </div>
                    </AnimatedFieldShell>
                  </label>

                  <label className="block space-y-1.5 text-xs">
                    <span className="font-bold text-[var(--oe-ink)]">Password</span>
                    <AnimatedFieldShell activeValue={loginPassword}>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-[var(--oe-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-20" />
                        <input
                          type={showLoginPass ? 'text' : 'password'}
                          required
                          minLength={8}
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="oe-input w-full pl-10 pr-11 py-3 text-base sm:text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPass((v) => !v)}
                          aria-label="Toggle password visibility"
                          className="absolute right-3 top-1/2 -translate-y-1/2 z-20 text-[var(--oe-muted)] hover:text-[var(--oe-ink)] cursor-pointer p-1"
                        >
                          {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </AnimatedFieldShell>
                  </label>

                  <motion.button
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    disabled={loading || googleLoading}
                    className="w-full oe-btn-sun py-3.5 text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cloud className="w-4 h-4" />}
                    <span>{loading ? 'Checking Credentials...' : 'Log In to OpenExam AI'}</span>
                    {!loading && <ArrowRight className="w-4 h-4" />}
                  </motion.button>

                  <div className="relative flex items-center gap-3 py-1">
                    <span className="h-px flex-1 bg-[var(--oe-line)]" />
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--oe-muted)]">
                      or instant Google sign-in
                    </span>
                    <span className="h-px flex-1 bg-[var(--oe-line)]" />
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <GoogleSignInButton
                      onClick={() => void handleGoogleAccountAuth('login')}
                      disabled={loading || googleLoading}
                      label={googleLoading ? 'Connecting Google...' : 'Continue with Google'}
                    />
                    <span className="text-[11px] text-[var(--oe-muted)]">
                      One-click login for existing accounts, or fast Google Sign Up for new users.
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[var(--oe-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                      Auto-detects Student or Teacher role from Turso Cloud
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setTab('signup');
                        setSignupStep(1);
                        setErrorMsg(null);
                      }}
                      className="font-bold text-[var(--oe-cyan)] hover:underline cursor-pointer"
                    >
                      New here? Create Account →
                    </button>
                  </div>
                </form>

                {/* Animated Visual Showcase Card beside Login */}
                <div className="lg:col-span-5 oe-subcard p-5 space-y-4 border-sky-500/25 bg-gradient-to-br from-sky-500/10 via-violet-500/5 to-transparent">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-[#0284C7]/20 text-[var(--oe-cyan)] flex items-center justify-center">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-display font-extrabold text-sm text-[var(--oe-ink)]">
                        One Login, Every Identifier
                      </p>
                      <p className="text-[11px] text-[var(--oe-muted)]">
                        Instant Turso DB cloud sync
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    {[
                      { label: 'User ID', val: 'OE-XXXXXX' },
                      { label: 'Username', val: '@yourhandle' },
                      { label: 'Email', val: 'you@gmail.com' },
                      { label: 'Phone', val: '+8801...' },
                    ].map((item) => (
                      <div key={item.label} className="p-2.5 rounded-xl bg-[var(--oe-surface)] border border-[var(--oe-line)]">
                        <p className="text-[10px] text-[var(--oe-muted)]">{item.label}</p>
                        <p className="font-mono font-bold text-[var(--oe-ink)]">{item.val}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {/* =======================================================
                TAB 2: MULTI-STEP 3D ANIMATED SIGN UP WIZARD
               ======================================================= */}
            {tab === 'signup' && (
              <motion.div
                key="tab-signup"
                initial={{ opacity: 0, x: 24, scale: 0.98 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -24, scale: 0.98 }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-5"
              >
                {/* Animated % Completion & Step Tracker */}
                <div className="oe-subcard p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 font-display font-extrabold text-[var(--oe-ink)]">
                      <span>Step {signupStep} of 5 · {stepLabels[signupStep - 1]}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[var(--oe-muted)]">Profile Progress</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-sky-500/15 text-[var(--oe-cyan)] font-mono font-extrabold text-xs">
                        {completionPct}% Done
                      </span>
                    </div>
                  </div>

                  {/* Smooth Progress Bar */}
                  <div className="h-2.5 w-full rounded-full bg-[var(--oe-surface)] border border-[var(--oe-line)] overflow-hidden">
                    <motion.div
                      className="h-full rounded-full bg-gradient-to-r from-[#0284C7] via-[#7C3AED] to-[#10B981]"
                      initial={{ width: '10%' }}
                      animate={{ width: `${completionPct}%` }}
                      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </div>

                  {/* Clickable Step Pills (Scrollable Strip on Phones · 5-Column Grid on Tablet/Desktop) */}
                  <div className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-5 gap-1.5 pb-0.5">
                    {stepLabels.map((lbl, idx) => {
                      const sNum = (idx + 1) as 1 | 2 | 3 | 4 | 5;
                      const done = signupStep > sNum;
                      const active = signupStep === sNum;
                      return (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => {
                            if (sNum <= signupStep) {
                              setErrorMsg(null);
                              setSignupStep(sNum);
                            }
                          }}
                          className={`min-h-[34px] py-1.5 px-2.5 sm:px-2 rounded-lg text-[11px] font-display font-bold whitespace-nowrap shrink-0 sm:shrink sm:truncate transition-all cursor-pointer ${
                            active
                              ? 'bg-[#0284C7] text-white shadow-sm'
                              : done
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                                : 'bg-[var(--oe-surface)] text-[var(--oe-muted)]'
                          }`}
                        >
                          {sNum}. {lbl}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Google Verified Sign-Up Banner */}
                {googleAccountPending && (
                  <div className="p-3.5 rounded-2xl border border-emerald-500/45 bg-emerald-500/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5">
                      {googleAccountPending.photoUrl ? (
                        <img
                          src={googleAccountPending.photoUrl}
                          alt={googleAccountPending.name}
                          className="w-9 h-9 rounded-full object-cover ring-2 ring-emerald-400/60"
                        />
                      ) : (
                        <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                      )}
                      <div>
                        <p className="font-display font-bold text-[var(--oe-ink)]">
                          Google Account Verified: {googleAccountPending.email}
                        </p>
                        <p className="text-[11px] text-[var(--oe-muted)]">
                          No password or email verification code needed. Choose your role & finish anytime!
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={googleLoading}
                        onClick={() => void handleQuickGoogleSignup()}
                        className="oe-btn-sun px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        {googleLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                        <span>Instant Finish as {signupRole === 'teacher' ? 'Teacher' : 'Student'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setGoogleAccountPending(null)}
                        className="px-2.5 py-1.5 rounded-lg border border-[var(--oe-line)] bg-[var(--oe-surface)] text-[11px] text-[var(--oe-muted)] hover:text-[var(--oe-ink)] cursor-pointer"
                      >
                        Use Password Instead
                      </button>
                    </div>
                  </div>
                )}

                {/* Animated Step Body */}
                <form onSubmit={handleSignupSubmit}>
                  <AnimatePresence mode="wait">
                    {/* STEP 1: Name & Identity Credentials FIRST */}
                    {signupStep === 1 && (
                      <motion.div
                        key="step-1"
                        initial={{ opacity: 0, y: 18, scale: 0.99 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -14, scale: 0.99 }}
                        transition={{ duration: 0.3 }}
                        className="space-y-4"
                      >
                        {!googleAccountPending && (
                          <div className="p-3.5 rounded-2xl border border-sky-500/30 bg-sky-500/5 flex flex-wrap items-center justify-between gap-3">
                            <div className="text-xs space-y-0.5">
                              <p className="font-display font-extrabold text-[var(--oe-ink)]">
                                Fast Google Account Sign Up
                              </p>
                              <p className="text-[11px] text-[var(--oe-muted)]">
                                Auto-fill name & verified email — skip password and OTP code.
                              </p>
                            </div>
                            <GoogleSignInButton
                              onClick={() => void handleGoogleAccountAuth('signup')}
                              disabled={loading || googleLoading}
                              label={googleLoading ? 'Connecting Google...' : 'Sign up with Google'}
                            />
                          </div>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                          <label className="block space-y-1 sm:col-span-2">
                            <span className="font-bold text-[var(--oe-ink)]">
                              Your Full Name *
                            </span>
                            <AnimatedFieldShell activeValue={fullName}>
                              <input
                                type="text"
                                required
                                autoFocus
                                minLength={2}
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                placeholder="e.g. Tahmid Kibria"
                                className="oe-input w-full px-4 py-3 text-base sm:text-sm"
                              />
                            </AnimatedFieldShell>
                          </label>

                          <label className="block space-y-1">
                            <span className="font-bold text-[var(--oe-muted)]">
                              Username (for fast login)
                            </span>
                            <AnimatedFieldShell activeValue={username}>
                              <div className="relative">
                                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 z-20 font-mono text-[var(--oe-muted)]">@</span>
                                <input
                                  type="text"
                                  value={username}
                                  onChange={(e) =>
                                    setUsername(e.target.value.replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase())
                                  }
                                  placeholder="tahmid.kibria"
                                  className="oe-input w-full pl-8 pr-3.5 py-2.5 text-base sm:text-sm font-mono"
                                />
                              </div>
                            </AnimatedFieldShell>
                          </label>

                          <label className="block space-y-1">
                            <span className="font-bold text-[var(--oe-muted)]">
                              Phone Number (optional)
                            </span>
                            <AnimatedFieldShell activeValue={phone}>
                              <div className="relative">
                                <Phone className="w-3.5 h-3.5 text-[var(--oe-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 z-20" />
                                <input
                                  type="tel"
                                  value={phone}
                                  onChange={(e) => setPhone(e.target.value)}
                                  placeholder="+88017XXXXXXXX"
                                  className="oe-input w-full pl-9 pr-3.5 py-2.5 text-base sm:text-sm font-mono"
                                />
                              </div>
                            </AnimatedFieldShell>
                          </label>

                          <div className="space-y-1">
                            <label className="block space-y-1">
                              <span className="font-bold text-[var(--oe-ink)]">
                                {googleAccountPending
                                  ? 'Google Verified Email *'
                                  : 'Email Address (for verification code & link) *'}
                              </span>
                              <AnimatedFieldShell activeValue={signupEmail}>
                                <input
                                  type="email"
                                  required
                                  readOnly={Boolean(googleAccountPending)}
                                  value={signupEmail}
                                  onChange={(e) => {
                                    if (!googleAccountPending) setSignupEmail(e.target.value);
                                  }}
                                  placeholder="you@gmail.com"
                                  className={`oe-input w-full px-3.5 py-2.5 text-base sm:text-sm ${
                                    googleAccountPending ? 'opacity-80 cursor-not-allowed' : ''
                                  }`}
                                />
                              </AnimatedFieldShell>
                            </label>
                            {!googleAccountPending && emailTypoSuggestion && (
                              <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-[11px] text-amber-400">
                                <span>Did you mean <strong>{emailTypoSuggestion}</strong>?</span>
                                <button
                                  type="button"
                                  onClick={() => setSignupEmail(emailTypoSuggestion)}
                                  className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-bold cursor-pointer"
                                >
                                  Fix Email
                                </button>
                              </div>
                            )}
                          </div>

                          {googleAccountPending ? (
                            <div className="p-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 flex items-center gap-2.5 text-xs">
                              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                              <div>
                                <p className="font-bold text-[var(--oe-ink)]">Secured by Google Sign-In</p>
                                <p className="text-[11px] text-[var(--oe-muted)]">
                                  No password needed for your Google account.
                                </p>
                              </div>
                            </div>
                          ) : (
                            <label className="block space-y-1">
                              <span className="font-bold text-[var(--oe-ink)]">
                                Password (8+ characters) *
                              </span>
                              <AnimatedFieldShell activeValue={signupPassword}>
                                <div className="relative">
                                  <input
                                    type={showSignupPass ? 'text' : 'password'}
                                    required
                                    minLength={8}
                                    value={signupPassword}
                                    onChange={(e) => setSignupPassword(e.target.value)}
                                    placeholder="Create strong password"
                                    className="oe-input w-full pl-3.5 pr-10 py-2.5 text-base sm:text-sm"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowSignupPass((v) => !v)}
                                    aria-label="Show password"
                                    className="absolute right-3 top-1/2 -translate-y-1/2 z-20 text-[var(--oe-muted)] cursor-pointer p-1"
                                  >
                                    {showSignupPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                  </button>
                                </div>
                              </AnimatedFieldShell>
                            </label>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                          <span className="text-[11px] text-[var(--oe-muted)]">
                            Next: Choose whether you are a Student or Teacher
                          </span>
                          <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            type="button"
                            onClick={validateAndNext}
                            className="oe-btn-sun w-full sm:w-auto px-6 py-2.5 text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <span>Continue to Role</span>
                            <ArrowRight className="w-4 h-4" />
                          </motion.button>
                        </div>
                      </motion.div>
                    )}

                    {/* STEP 2: Role Selection AFTER Name */}
                    {signupStep === 2 && (
                      <motion.div
                        key="step-2"
                        initial={{ opacity: 0, y: 18, scale: 0.99 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -14, scale: 0.99 }}
                        transition={{ duration: 0.3 }}
                        className="space-y-4"
                      >
                        <div className="text-center space-y-1">
                          <h3 className="font-display font-extrabold text-lg sm:text-xl text-[var(--oe-ink)]">
                            Hi {fullName.split(' ')[0] || 'there'}! Are you joining as a Student or Teacher?
                          </h3>
                          <p className="text-xs text-[var(--oe-muted)]">
                            We customize the next step & your full OpenExam AI workspace based on your choice.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <motion.button
                            type="button"
                            whileHover={{ scale: 1.02, y: -3 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => setSignupRole('student')}
                            className={`text-left p-5 rounded-2xl border-2 transition-all space-y-3 cursor-pointer ${
                              signupRole === 'student'
                                ? 'border-[#0284C7] bg-[#0284C7]/15 shadow-lg'
                                : 'border-[var(--oe-line)] bg-[var(--oe-surface)] hover:border-[#38BDF8]'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="w-12 h-12 rounded-2xl bg-[#0284C7]/20 text-[var(--oe-cyan)] flex items-center justify-center">
                                <GraduationCap className="w-6 h-6" />
                              </div>
                              {signupRole === 'student' && (
                                <CheckCircle2 className="w-5 h-5 text-[#0284C7]" />
                              )}
                            </div>
                            <div>
                              <p className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
                                {t.studentRole}
                              </p>
                              <p className="text-xs text-[var(--oe-muted)] mt-1 leading-relaxed">
                                School, College & University learners: AI Syllabus Strategist, Class Notes, Exam Mirror, Focus Shield & Leaderboards.
                              </p>
                            </div>
                          </motion.button>

                          <motion.button
                            type="button"
                            whileHover={{ scale: 1.02, y: -3 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => setSignupRole('teacher')}
                            className={`text-left p-5 rounded-2xl border-2 transition-all space-y-3 cursor-pointer ${
                              signupRole === 'teacher'
                                ? 'border-[#E11D48] bg-[#E11D48]/15 shadow-lg'
                                : 'border-[var(--oe-line)] bg-[var(--oe-surface)] hover:border-[#FB7185]'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="w-12 h-12 rounded-2xl bg-[#E11D48]/20 text-[var(--oe-coral)] flex items-center justify-center">
                                <CheckSquare className="w-6 h-6" />
                              </div>
                              {signupRole === 'teacher' && (
                                <CheckCircle2 className="w-5 h-5 text-[#E11D48]" />
                              )}
                            </div>
                            <div>
                              <p className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
                                {t.teacherRole}
                              </p>
                              <p className="text-xs text-[var(--oe-muted)] mt-1 leading-relaxed">
                                Teachers, Lecturers & Mentors: AI OMR Khata Scanner, Creative Paper Builder, Class Marksheets, Attendance & Tuition Tracker.
                              </p>
                            </div>
                          </motion.button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                          <button
                            type="button"
                            onClick={() => setSignupStep(1)}
                            className="oe-btn-ink px-4 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Back</span>
                          </button>
                          <button
                            type="button"
                            onClick={validateAndNext}
                            className="oe-btn-sun flex-1 sm:flex-none px-5 sm:px-6 py-2.5 text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <span className="truncate">
                              Next: {signupRole === 'teacher' ? 'Teacher & Subject' : 'Academic Profile'}
                            </span>
                            <ArrowRight className="w-4 h-4 shrink-0" />
                          </button>
                        </div>
                      </motion.div>
                    )}

                    {/* STEP 3: FIXED STUDENT ACADEMICS + STUDY HABITS & ADVICE OR TEACHER PROFILE */}
                    {signupStep === 3 && (
                      <motion.div
                        key="step-3"
                        initial={{ opacity: 0, y: 18, scale: 0.99 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -14, scale: 0.99 }}
                        transition={{ duration: 0.3 }}
                        className="space-y-4"
                      >
                        {signupRole === 'student' ? (
                          <div className="space-y-4 text-xs">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <div className="flex items-center gap-2 text-sm font-display font-extrabold text-[var(--oe-cyan)]">
                                <BookOpen className="w-4 h-4" />
                                <span>Student Academic Details</span>
                              </div>
                              <span className="text-[11px] text-[var(--oe-muted)]">
                                Classes automatically match {institutionType}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              {(['School', 'College', 'Madrasa', 'University'] as const).map((kind) => (
                                <button
                                  key={kind}
                                  type="button"
                                  onClick={() => handleSelectInstitution(kind)}
                                  className={`py-2 px-3 rounded-xl border font-bold cursor-pointer transition-all ${
                                    institutionType === kind
                                      ? 'bg-[#0284C7] text-white border-transparent shadow-sm'
                                      : 'bg-[var(--oe-surface)] border-[var(--oe-line)] text-[var(--oe-ink)]'
                                  }`}
                                >
                                  {kind}
                                </button>
                              ))}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                              <label className="block space-y-1 sm:col-span-2 lg:col-span-2">
                                <span className="font-bold text-[var(--oe-ink)]">
                                  {institutionType} Name *
                                </span>
                                <AnimatedFieldShell activeValue={institutionName}>
                                  <input
                                    type="text"
                                    required
                                    value={institutionName}
                                    onChange={(e) => setInstitutionName(e.target.value)}
                                    placeholder={INSTITUTION_PLACEHOLDERS[institutionType]}
                                    className="oe-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                                  />
                                </AnimatedFieldShell>
                              </label>

                              <label className="block space-y-1">
                                <span className="font-bold text-[var(--oe-muted)]">
                                  {institutionType === 'University' ? 'Degree / Year Level' : 'Class / Level'}
                                </span>
                                <select
                                  value={classLevel}
                                  onChange={(e) => setClassLevel(e.target.value)}
                                  className="oe-input w-full px-3.5 py-2.5 text-sm font-semibold"
                                >
                                  {availableClassesForInstitution.map((c) => (
                                    <option key={c} value={c}>
                                      {c}
                                    </option>
                                  ))}
                                </select>
                              </label>

                              {institutionType === 'University' ? (
                                <label className="block space-y-1">
                                  <span className="font-bold text-[var(--oe-muted)]">Department / Major</span>
                                  <input
                                    type="text"
                                    value={department}
                                    onChange={(e) => setDepartment(e.target.value)}
                                    placeholder="e.g. CSE, EEE, Economics, BBA"
                                    className="oe-input w-full px-3.5 py-2.5 text-sm"
                                  />
                                </label>
                              ) : !hideGroupStream ? (
                                <label className="block space-y-1">
                                  <span className="font-bold text-[var(--oe-muted)]">Group / Stream</span>
                                  <select
                                    value={groupStream}
                                    onChange={(e) =>
                                      setGroupStream(
                                        e.target.value as NonNullable<UserProfileMetadata['groupStream']>
                                      )
                                    }
                                    className="oe-input w-full px-3.5 py-2.5 text-sm font-semibold"
                                  >
                                    <option value="Science">Science</option>
                                    <option value="Commerce">Business Studies / Commerce</option>
                                    <option value="Arts">Humanities / Arts</option>
                                    <option value="General">General</option>
                                  </select>
                                </label>
                              ) : (
                                <div className="p-2.5 rounded-xl bg-[var(--oe-surface)] border border-[var(--oe-line)] flex items-center gap-2 text-[11px] text-[var(--oe-muted)]">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                                  <span>{classLevel} follows a unified general curriculum (no stream split).</span>
                                </div>
                              )}

                              <label className="block space-y-1">
                                <span className="font-bold text-[var(--oe-muted)]">
                                  {institutionType === 'University' ? 'University Track' : 'Education Board'}
                                </span>
                                <select
                                  value={boardName}
                                  onChange={(e) => setBoardName(e.target.value)}
                                  className="oe-input w-full px-3.5 py-2.5 text-sm font-semibold"
                                >
                                  {EDUCATION_BOARDS.map((b) => (
                                    <option key={b} value={b}>
                                      {b}
                                    </option>
                                  ))}
                                </select>
                              </label>

                              <label className="block space-y-1">
                                <span className="font-bold text-[var(--oe-muted)]">Section & Roll / ID</span>
                                <input
                                  type="text"
                                  value={rollOrSection}
                                  onChange={(e) => setRollOrSection(e.target.value)}
                                  placeholder="e.g. Sec-A · Roll 104"
                                  className="oe-input w-full px-3.5 py-2.5 text-sm"
                                />
                              </label>

                              <label className="block space-y-1">
                                <span className="font-bold text-[var(--oe-muted)]">Upcoming Exam Term</span>
                                <select
                                  value={examTerm}
                                  onChange={(e) => setExamTerm(e.target.value)}
                                  className="oe-input w-full px-3.5 py-2.5 text-sm font-semibold"
                                >
                                  <option value="Half-Yearly">Half-Yearly Exam</option>
                                  <option value="Annual">Annual Exam</option>
                                  <option value="Pre-Test / Board">Pre-Test / Board Exam</option>
                                  <option value="Admission">University / College Admission</option>
                                  <option value="Semester Final">Semester Final</option>
                                </select>
                              </label>

                              <label className="block space-y-1">
                                <span className="font-bold text-[var(--oe-muted)]">Target GPA / CGPA</span>
                                <input
                                  type="text"
                                  value={targetGpa}
                                  onChange={(e) => setTargetGpa(e.target.value)}
                                  placeholder="5.00"
                                  className="oe-input w-full px-3.5 py-2.5 text-sm font-mono"
                                />
                              </label>

                              <label className="block space-y-1">
                                <span className="font-bold text-[var(--oe-muted)]">Needs Extra Practice</span>
                                <input
                                  type="text"
                                  value={weakSubjects}
                                  onChange={(e) => setWeakSubjects(e.target.value)}
                                  placeholder="e.g. Higher Math, Physics Ch. 4"
                                  className="oe-input w-full px-3.5 py-2.5 text-sm"
                                />
                              </label>
                            </div>

                            {/* Student Daily/Weekly Study Habits & Favorite Subjects */}
                            <div className="oe-subcard p-4 space-y-3.5 border-sky-500/30 bg-sky-500/5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-display font-extrabold text-xs sm:text-sm text-[var(--oe-ink)] inline-flex items-center gap-1.5">
                                  <Clock className="w-4 h-4 text-[var(--oe-cyan)]" />
                                  <span>Your Study Routine & Favorite Subjects</span>
                                </span>
                                <span className="font-mono text-[11px] font-bold text-emerald-500">
                                  {studyAdvice.weeklyHours} hrs/week plan
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                  <div className="flex justify-between font-bold text-[var(--oe-muted)]">
                                    <span>How many hours do you study per day?</span>
                                    <span className="font-mono text-[var(--oe-cyan)]">{dailyStudyHours}h / day</span>
                                  </div>
                                  <input
                                    type="range"
                                    min={1}
                                    max={8}
                                    step={0.5}
                                    value={dailyStudyHours}
                                    onChange={(e) => setDailyStudyHours(Number(e.target.value))}
                                    className="w-full accent-[#0284C7]"
                                  />
                                  <div className="flex flex-wrap gap-1.5">
                                    {[1.5, 2.5, 3, 4, 6].map((h) => (
                                      <button
                                        key={h}
                                        type="button"
                                        onClick={() => setDailyStudyHours(h)}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border cursor-pointer ${
                                          dailyStudyHours === h
                                            ? 'bg-[#0284C7] text-white border-transparent'
                                            : 'bg-[var(--oe-surface)] border-[var(--oe-line)] text-[var(--oe-ink)]'
                                        }`}
                                      >
                                        {h}h
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                <div className="space-y-1.5">
                                  <div className="flex justify-between font-bold text-[var(--oe-muted)]">
                                    <span className="inline-flex items-center gap-1">
                                      <Calendar className="w-3.5 h-3.5" />
                                      Study days per week?
                                    </span>
                                    <span className="font-mono text-[var(--oe-violet)]">{weeklyStudyDays} days/wk</span>
                                  </div>
                                  <div className="grid grid-cols-5 gap-1.5 pt-1">
                                    {[3, 4, 5, 6, 7].map((days) => (
                                      <button
                                        key={days}
                                        type="button"
                                        onClick={() => setWeeklyStudyDays(days)}
                                        className={`py-2 rounded-xl border text-xs font-mono font-bold cursor-pointer transition-all ${
                                          weeklyStudyDays === days
                                            ? 'bg-[#7C3AED] text-white border-transparent shadow-sm'
                                            : 'bg-[var(--oe-surface)] border-[var(--oe-line)] text-[var(--oe-ink)]'
                                        }`}
                                      >
                                        {days}d
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                <span className="font-bold text-[var(--oe-muted)] inline-flex items-center gap-1.5">
                                  <Heart className="w-3.5 h-3.5 text-rose-500" />
                                  <span>Which subjects do you like best?</span>
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                  {SUBJECT_SUGGESTIONS.map((subj) => {
                                    const picked = favoriteSubjects.includes(subj);
                                    return (
                                      <button
                                        key={subj}
                                        type="button"
                                        onClick={() => toggleFavoriteSubject(subj)}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-all ${
                                          picked
                                            ? 'bg-emerald-600 text-white border-transparent shadow-sm'
                                            : 'bg-[var(--oe-surface)] border-[var(--oe-line)] text-[var(--oe-ink)]'
                                        }`}
                                      >
                                        {picked ? '♥ ' : ''}{subj}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* Live Personalized Weekly Advice */}
                              <div className="p-3 rounded-xl bg-[var(--oe-surface)] border border-emerald-500/35 flex items-start gap-2.5 text-[11px]">
                                <Lightbulb className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                                <p className="text-[var(--oe-ink)] leading-relaxed">
                                  <strong className="text-emerald-500">Recommended Strategy: </strong>
                                  {studyAdvice.paceNote}
                                </p>
                              </div>
                            </div>

                            <label className="block space-y-1">
                              <span className="font-bold text-[var(--oe-muted)]">Study Goal Statement</span>
                              <input
                                type="text"
                                value={studyGoal}
                                onChange={(e) => setStudyGoal(e.target.value)}
                                placeholder="e.g. Achieve Golden GPA 5.00 with strong concept mastery"
                                className="oe-input w-full px-3.5 py-2.5 text-sm"
                              />
                            </label>
                          </div>
                        ) : (
                          <div className="space-y-4 text-xs">
                            <div className="flex items-center gap-2 text-sm font-display font-extrabold text-[var(--oe-coral)]">
                              <Building2 className="w-4 h-4" />
                              <span>Teacher / Sir Institution & Subject Profile</span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                              <label className="block space-y-1 sm:col-span-2">
                                <span className="font-bold text-[var(--oe-ink)]">
                                  School / College / Coaching Name *
                                </span>
                                <AnimatedFieldShell activeValue={institutionName}>
                                  <input
                                    type="text"
                                    required
                                    value={institutionName}
                                    onChange={(e) => setInstitutionName(e.target.value)}
                                    placeholder="e.g. Viqarunnisa Noon School & College"
                                    className="oe-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                                  />
                                </AnimatedFieldShell>
                              </label>

                              <label className="block space-y-1">
                                <span className="font-bold text-[var(--oe-muted)]">Designation / Title</span>
                                <select
                                  value={designation}
                                  onChange={(e) => setDesignation(e.target.value)}
                                  className="oe-input w-full px-3.5 py-2.5 text-sm font-semibold"
                                >
                                  <option value="Senior Lecturer">Senior Lecturer</option>
                                  <option value="Assistant Teacher">Assistant Teacher</option>
                                  <option value="Senior Teacher">Senior Teacher</option>
                                  <option value="Department Head">Department Head</option>
                                  <option value="Assistant Professor">Assistant Professor</option>
                                  <option value="Coaching Mentor">Coaching Mentor</option>
                                </select>
                              </label>

                              <label className="block space-y-1">
                                <span className="font-bold text-[var(--oe-ink)]">Primary Subject Taught</span>
                                <input
                                  type="text"
                                  value={primarySubject}
                                  onChange={(e) => setPrimarySubject(e.target.value)}
                                  placeholder="e.g. Physics"
                                  className="oe-input w-full px-3.5 py-2.5 text-sm"
                                />
                              </label>

                              <label className="block space-y-1">
                                <span className="font-bold text-[var(--oe-muted)]">Secondary Subjects</span>
                                <input
                                  type="text"
                                  value={secondarySubjects}
                                  onChange={(e) => setSecondarySubjects(e.target.value)}
                                  placeholder="e.g. Higher Math, ICT"
                                  className="oe-input w-full px-3.5 py-2.5 text-sm"
                                />
                              </label>

                              <label className="block space-y-1">
                                <span className="font-bold text-[var(--oe-muted)]">Teaching Experience</span>
                                <select
                                  value={experienceYears}
                                  onChange={(e) => setExperienceYears(e.target.value)}
                                  className="oe-input w-full px-3.5 py-2.5 text-sm font-semibold"
                                >
                                  <option value="1–2 Years">1–2 Years</option>
                                  <option value="3–5 Years">3–5 Years</option>
                                  <option value="5+ Years">5+ Years</option>
                                  <option value="10+ Years">10+ Years</option>
                                  <option value="15+ Years">15+ Years</option>
                                </select>
                              </label>
                            </div>

                            <div className="space-y-1.5">
                              <span className="font-bold text-[var(--oe-muted)]">Quick Pick Primary Subject</span>
                              <div className="flex flex-wrap gap-1.5">
                                {SUBJECT_SUGGESTIONS.map((subj) => (
                                  <button
                                    key={subj}
                                    type="button"
                                    onClick={() => setPrimarySubject(subj)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-all ${
                                      primarySubject === subj
                                        ? 'bg-[#E11D48] text-white border-transparent'
                                        : 'bg-[var(--oe-surface)] border-[var(--oe-line)] text-[var(--oe-ink)]'
                                    }`}
                                  >
                                    {subj}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <span className="font-bold text-[var(--oe-muted)]">Classes You Teach</span>
                              <div className="flex flex-wrap gap-2">
                                {TEACHER_CLASSES.map((cls) => {
                                  const picked = classesTaught.includes(cls);
                                  return (
                                    <button
                                      key={cls}
                                      type="button"
                                      onClick={() => toggleTeacherClass(cls)}
                                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-all ${
                                        picked
                                          ? 'bg-[#0284C7] text-white border-transparent shadow-sm'
                                          : 'bg-[var(--oe-surface)] border-[var(--oe-line)] text-[var(--oe-ink)]'
                                      }`}
                                    >
                                      {picked ? '✓ ' : ''}{cls}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <label className="block space-y-1">
                                <span className="font-bold text-[var(--oe-muted)]">Education Board / Curriculum</span>
                                <select
                                  value={boardName}
                                  onChange={(e) => setBoardName(e.target.value)}
                                  className="oe-input w-full px-3.5 py-2.5 text-sm font-semibold"
                                >
                                  {EDUCATION_BOARDS.map((b) => (
                                    <option key={b} value={b}>
                                      {b}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="block space-y-1">
                                <span className="font-bold text-[var(--oe-muted)]">Teaching Focus / Bio</span>
                                <input
                                  type="text"
                                  value={teachingBio}
                                  onChange={(e) => setTeachingBio(e.target.value)}
                                  placeholder="e.g. Srijonshil Mastery & OMR Rapid Feedback"
                                  className="oe-input w-full px-3.5 py-2.5 text-sm"
                                />
                              </label>
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                          <button
                            type="button"
                            onClick={() => setSignupStep(2)}
                            className="oe-btn-ink px-4 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Back</span>
                          </button>
                          <button
                            type="button"
                            onClick={validateAndNext}
                            className="oe-btn-sun flex-1 sm:flex-none px-5 sm:px-6 py-2.5 text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <span>Next: Location & 3D Earth</span>
                            <Globe className="w-4 h-4 shrink-0" />
                          </button>
                        </div>
                      </motion.div>
                    )}

                    {/* STEP 4: LOCATION & MAP (COUNTRY + CITY + GOOGLE MAPS CAMPUS SEARCH + PHOTOREALISTIC 3D EARTH) */}
                    {signupStep === 4 && (
                      <motion.div
                        key="step-4"
                        initial={{ opacity: 0, y: 18, scale: 0.99 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -14, scale: 0.99 }}
                        transition={{ duration: 0.35 }}
                        className="space-y-4"
                      >
                        <GoogleMapsProvider language={language} region={selectedCountry.code}>
                          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                            {/* Left: Country Search + City Picker + Google Places Campus/Street Address */}
                            <div className="lg:col-span-5 space-y-3.5 text-xs">
                              {/* 1. Country Search */}
                              <div className="oe-subcard p-3.5 space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="font-display font-extrabold text-[var(--oe-ink)] inline-flex items-center gap-1.5">
                                    <Globe className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
                                    1. Select Country
                                  </span>
                                  <span className="font-mono text-[10px] text-[var(--oe-cyan)]">
                                    {selectedCountry.code} · {selectedCountry.dialCode}
                                  </span>
                                </div>

                                <div className="relative">
                                  <Search className="w-3.5 h-3.5 text-[var(--oe-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                                  <input
                                    type="text"
                                    value={countrySearch}
                                    onChange={(e) => setCountrySearch(e.target.value)}
                                    placeholder="Search country (e.g. Bangladesh, Japan, UK)..."
                                    className="oe-input w-full pl-8 pr-3 py-2 text-xs"
                                  />
                                </div>

                                <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                                  {filteredCountries.map((country) => {
                                    const active = selectedCountry.code === country.code;
                                    return (
                                      <button
                                        key={country.code}
                                        type="button"
                                        onClick={() => handlePickCountry(country)}
                                        className={`w-full text-left px-3 py-1.5 rounded-xl flex items-center justify-between gap-2 transition-all cursor-pointer ${
                                          active
                                            ? 'bg-[#0284C7] text-white font-bold shadow-sm'
                                            : 'bg-[var(--oe-surface)] hover:bg-[var(--oe-cyan)]/10 text-[var(--oe-ink)]'
                                        }`}
                                      >
                                        <span className="truncate">{country.name}</span>
                                        <span className="font-mono text-[10px] shrink-0">
                                          {country.code}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* 2. City Selector */}
                              <div className="oe-subcard p-3.5 space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="font-display font-extrabold text-[var(--oe-ink)] inline-flex items-center gap-1.5">
                                    <Compass className="w-3.5 h-3.5 text-emerald-500" />
                                    2. Select City
                                  </span>
                                  <span className="text-[10px] text-emerald-500 font-bold">
                                    {selectedCity.name}
                                  </span>
                                </div>

                                <div className="relative">
                                  <Compass className="w-3.5 h-3.5 text-[var(--oe-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                                  <input
                                    type="text"
                                    value={citySearch}
                                    onChange={(e) => setCitySearch(e.target.value)}
                                    placeholder={`Filter city in ${selectedCountry.name}...`}
                                    className="oe-input w-full pl-8 pr-3 py-2 text-xs"
                                  />
                                </div>

                                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                                  {filteredCities.map((city) => {
                                    const active = selectedCity.name === city.name && globeZoomMode === 'city' && !customLatLng;
                                    return (
                                      <button
                                        key={city.name}
                                        type="button"
                                        onClick={() => handlePickCity(city)}
                                        className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                                          active
                                            ? 'bg-gradient-to-r from-[#0284C7] to-[#7C3AED] text-white border-transparent shadow-sm'
                                            : 'bg-[var(--oe-surface)] border-[var(--oe-line)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)]'
                                        }`}
                                      >
                                        {city.name}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* 3. Exact Street / School / Campus Google Maps Search */}
                              <div className="oe-subcard p-3.5 space-y-2 border-sky-500/30">
                                <div className="flex items-center justify-between">
                                  <span className="font-display font-extrabold text-[var(--oe-ink)] inline-flex items-center gap-1.5">
                                    <MapPin className="w-3.5 h-3.5 text-rose-500" />
                                    3. Street / Campus Address (Google Maps)
                                  </span>
                                </div>
                                <GoogleAddressSearch
                                  value={streetAddress}
                                  countryCode={selectedCountry.code}
                                  countryName={selectedCountry.name}
                                  onChangeValue={setStreetAddress}
                                  onPlaceSelect={handleSelectGooglePlace}
                                />
                              </div>
                            </div>

                            {/* Right: Real Interactive Google 3D Earth & Satellite Map */}
                            <div className="lg:col-span-7 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0284C7]/15 border border-[#0284C7]/35 text-xs font-display font-bold text-[var(--oe-cyan)]">
                                  <Globe className="w-3.5 h-3.5 shrink-0" />
                                  <span>Google 3D Earth & Maps</span>
                                </div>

                                <div className="flex items-center gap-2">
                                  {globeZoomMode !== 'idle' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCustomLatLng(null);
                                        setGlobeZoomMode('idle');
                                      }}
                                      className="px-2.5 py-1 rounded-lg border border-[var(--oe-line)] bg-[var(--oe-surface)] hover:border-[var(--oe-cyan)] text-[11px] font-display font-bold text-[var(--oe-ink)] cursor-pointer transition-colors"
                                    >
                                      Full World View
                                    </button>
                                  )}
                                  <span className="text-[11px] font-mono text-[var(--oe-muted)]">
                                    {globeZoomMode === 'idle'
                                      ? 'Global Orbit'
                                      : `${selectedCity.name}, ${selectedCountry.code}`}
                                  </span>
                                </div>
                              </div>

                              <GoogleAddressMap
                                lat={activeLat}
                                lng={activeLng}
                                zoom={
                                  customLatLng
                                    ? 15
                                    : globeZoomMode === 'city'
                                      ? 12
                                      : globeZoomMode === 'country'
                                        ? 6
                                        : 2
                                }
                                countryName={selectedCountry.name}
                                cityName={selectedCity.name}
                                regionLabel={selectedCity.regionLabel}
                                timezone={selectedCity.timezone || selectedCountry.timezone}
                                zoomMode={globeZoomMode}
                                streetAddress={streetAddress}
                                role={signupRole}
                                heightClass="h-[310px] sm:h-[420px]"
                                showStreetToggle={true}
                              />

                              <p className="text-[11px] text-[var(--oe-muted)] text-center">
                                {globeZoomMode === 'idle'
                                  ? 'Select your country, city, or street address on the left to zoom directly there on Google Maps.'
                                  : 'Pan, zoom, or toggle Hybrid · Satellite · Streets · 3D Tilt · 3D Earth.'}
                              </p>
                            </div>
                          </div>
                        </GoogleMapsProvider>

                        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                          <button
                            type="button"
                            onClick={() => setSignupStep(3)}
                            className="oe-btn-ink px-4 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Back</span>
                          </button>
                          <button
                            type="button"
                            onClick={validateAndNext}
                            className="oe-btn-sun flex-1 sm:flex-none px-5 sm:px-6 py-2.5 text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <span>Review & Finish ({completionPct}%)</span>
                            <ArrowRight className="w-4 h-4 shrink-0" />
                          </button>
                        </div>
                      </motion.div>
                    )}

                    {/* STEP 5: ANIMATED ACADEMIC PASSPORT REVIEW & EMAIL VERIFY */}
                    {signupStep === 5 && (
                      <motion.div
                        key="step-5"
                        initial={{ opacity: 0, scale: 0.96, y: 12 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96 }}
                        transition={{ duration: 0.35 }}
                        className="space-y-4"
                      >
                        <div className="oe-subcard p-5 border-sky-500/35 bg-gradient-to-br from-sky-500/10 via-violet-500/10 to-emerald-500/5 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--oe-line)] pb-3">
                            <div className="flex items-center gap-3">
                              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0284C7] to-[#7C3AED] text-white font-display font-extrabold text-xl flex items-center justify-center shadow-md">
                                {(fullName || 'O').slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <p className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
                                  {fullName}
                                </p>
                                <p className="text-xs text-[var(--oe-muted)] font-mono">
                                  {signupEmail} {username ? `· @${username}` : ''}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-3 py-1 rounded-full text-xs font-display font-bold ${
                                  signupRole === 'teacher'
                                    ? 'bg-[#E11D48] text-white'
                                    : 'bg-[#0284C7] text-white'
                                }`}
                              >
                                {signupRole === 'teacher' ? t.teacherRole : t.studentRole}
                              </span>
                              <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 text-xs font-mono font-bold">
                                <Award className="w-3.5 h-3.5 inline mr-1" />
                                {completionPct}% Ready
                              </span>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                            <div className="p-3 rounded-xl bg-[var(--oe-surface)] border border-[var(--oe-line)]">
                              <p className="text-[10px] uppercase tracking-wider text-[var(--oe-muted)] font-bold">
                                Institution & Board
                              </p>
                              <p className="font-bold text-[var(--oe-ink)] mt-0.5">
                                {institutionName}
                              </p>
                              <p className="text-[11px] text-[var(--oe-muted)]">{boardName}</p>
                            </div>

                            <div className="p-3 rounded-xl bg-[var(--oe-surface)] border border-[var(--oe-line)]">
                              <p className="text-[10px] uppercase tracking-wider text-[var(--oe-muted)] font-bold">
                                {signupRole === 'teacher' ? 'Subjects & Classes' : 'Class & Study Routine'}
                              </p>
                              <p className="font-bold text-[var(--oe-ink)] mt-0.5">
                                {signupRole === 'teacher'
                                  ? `${designation} · ${primarySubject}`
                                  : `${classLevel}${!hideGroupStream ? ` (${groupStream})` : department ? ` (${department})` : ''}`}
                              </p>
                              <p className="text-[11px] text-[var(--oe-muted)]">
                                {signupRole === 'teacher'
                                  ? classesTaught.join(', ')
                                  : `${dailyStudyHours}h/day × ${weeklyStudyDays} days (${studyAdvice.weeklyHours}h/wk)`}
                              </p>
                            </div>

                            <div className="p-3 rounded-xl bg-[var(--oe-surface)] border border-[var(--oe-line)]">
                              <p className="text-[10px] uppercase tracking-wider text-[var(--oe-muted)] font-bold">
                                Location & Campus
                              </p>
                              <p className="font-bold text-[var(--oe-ink)] mt-0.5 truncate">
                                {streetAddress || `${selectedCity.name}, ${selectedCountry.name}`}
                              </p>
                              <p className="text-[11px] font-mono text-[var(--oe-muted)]">
                                {activeLat.toFixed(3)}°N, {activeLng.toFixed(3)}°E
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => setSignupStep(4)}
                            className="oe-btn-ink px-4 py-3 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Back to Location & Map</span>
                          </button>

                          <button
                            type="submit"
                            disabled={loading || googleLoading}
                            className="flex-1 sm:flex-none oe-btn-sun px-7 py-3.5 text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                          >
                            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <MailCheck className="w-4 h-4" />}
                            <span>
                              {loading
                                ? googleAccountPending
                                  ? 'Activating Google Account...'
                                  : 'Creating Verified Turso Account...'
                                : googleAccountPending
                                  ? 'Complete Google Sign Up & Enter Workspace'
                                  : 'Finish Sign Up & Send Verification Code'}
                            </span>
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </form>
              </motion.div>
            )}

            {/* =======================================================
                TAB 3: GUEST ID (Browser-Only Warning)
               ======================================================= */}
            {tab === 'guest' && (
              <motion.div
                key="tab-guest"
                initial={{ opacity: 0, y: 14, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -14, scale: 0.98 }}
                transition={{ duration: 0.28 }}
                className="space-y-4"
              >
                <div className="p-4 rounded-2xl border border-amber-500/45 bg-amber-500/10 space-y-2">
                  <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-display font-extrabold text-sm">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Temporary Guest ID: {guestId}</span>
                  </div>
                  <p className="text-xs text-[var(--oe-ink)] leading-relaxed">
                    <strong>Important Warning:</strong> Guest mode saves only in this browser. If your browser crashes, clears site data/cookies, or you open another device, your <strong>Guest ID ({guestId})</strong> and all study plans, notes, and teacher records will be permanently lost.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => onContinueAsGuest('student')}
                    className="group text-left rounded-2xl border border-[#0284C7]/45 bg-[#0284C7]/10 p-5 space-y-2.5 hover:border-[#38BDF8] transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <GraduationCap className="w-5 h-5 text-[var(--oe-cyan)]" />
                      <ArrowRight className="w-4 h-4 text-[var(--oe-cyan)] group-hover:translate-x-1 transition-transform" />
                    </div>
                    <p className="font-display font-extrabold text-base text-[var(--oe-ink)]">
                      Continue as Guest ({t.studentRole})
                    </p>
                    <p className="text-[11px] text-[var(--oe-muted)]">
                      Local-only Student session · Not backed up to Turso
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onContinueAsGuest('teacher')}
                    className="group text-left rounded-2xl border border-[#E11D48]/45 bg-[#E11D48]/10 p-5 space-y-2.5 hover:border-[#FB7185] transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <CheckSquare className="w-5 h-5 text-[var(--oe-coral)]" />
                      <ArrowRight className="w-4 h-4 text-[var(--oe-coral)] group-hover:translate-x-1 transition-transform" />
                    </div>
                    <p className="font-display font-extrabold text-base text-[var(--oe-ink)]">
                      Continue as Guest ({t.teacherRole})
                    </p>
                    <p className="text-[11px] text-[var(--oe-muted)]">
                      Local-only Teacher session · Not backed up to Turso
                    </p>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </div>
  );
};
