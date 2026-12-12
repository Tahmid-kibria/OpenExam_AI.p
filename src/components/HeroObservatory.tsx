import React from 'react';
import {
  AlarmClock,
  ArrowRight,
  BookOpenCheck,
  Camera,
  CheckSquare,
  Compass,
  GraduationCap,
  Lock,
  Play,
  Presentation,
  Trophy,
  Video,
} from 'lucide-react';
import { ScrollReveal3D } from './ScrollReveal3D';
import { ScrollTextReveal } from './ScrollTextReveal';
import { PWAInstallButton } from './PWAInstallButton';
import { getTranslations } from '../data/languages';
import type { AppSection, ThemeMode, UILanguage, UserRole } from '../types/workspace';

interface HeroObservatoryProps {
  language: UILanguage;
  role: UserRole;
  themeMode: ThemeMode;
  reduceMotion: boolean;
  studentName: string;
  todayStudyMinutes: number;
  dailyTargetMinutes: number;
  pendingHomeworkCount: number;
  nextAlarmLabel: string;
  userRank: number;
  pendingKhatasCount: number;
  nextLessonTitle: string;
  onNavigate: (section: AppSection) => void;
  onOpenConceptLab?: () => void;
  onOpenOnboarding: () => void;
  onReplayIntro: () => void;
}

export const HeroObservatory: React.FC<HeroObservatoryProps> = ({
  language,
  role,
  studentName,
  todayStudyMinutes,
  dailyTargetMinutes,
  pendingHomeworkCount,
  nextAlarmLabel,
  userRank,
  pendingKhatasCount,
  nextLessonTitle,
  onNavigate,
  onOpenConceptLab,
  onOpenOnboarding,
  onReplayIntro,
}) => {
  const t = getTranslations(language);
  const isTeacher = role === 'teacher';

  const progressPct = Math.min(
    100,
    Math.round((todayStudyMinutes / Math.max(30, dailyTargetMinutes)) * 100)
  );

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-20 sm:pt-24 pb-8 sm:pb-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-stretch">
        {/* Left Column: Asymmetric Editorial Command Intro */}
        <ScrollReveal3D direction="left" distancePx={68} className="lg:col-span-7 flex flex-col justify-between">
          <div className="flex flex-col justify-between space-y-6 py-2 h-full">
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-1 sm:gap-2.5 text-xs font-medium text-[var(--oe-muted)]">
                <span>{t.heroBadge}</span>
                <div className="flex flex-wrap items-center gap-2">
                  <span aria-hidden="true" className="hidden sm:inline">·</span>
                  <a
                    href="https://tahmid.html-5.me/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-[#38BDF8]/60 hover:text-[var(--oe-ink)]"
                  >
                    tahmid.html-5.me
                  </a>
                  <span aria-hidden="true">·</span>
                  <a
                    href="https://rsic.my-board.org/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-[#A855F7]/60 hover:text-[var(--oe-ink)]"
                  >
                    rsic.my-board.org
                  </a>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('profile')}
                title="Role is locked. Open Profile to verify & manage account role."
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl border text-xs font-display font-bold cursor-pointer transition-colors ${
                  isTeacher
                    ? 'border-[#E11D48]/45 bg-[#E11D48]/15 text-[var(--oe-coral)] hover:bg-[#E11D48]/20'
                    : 'border-[#0284C7]/45 bg-[#0284C7]/15 text-[var(--oe-cyan)] hover:bg-[#0284C7]/20'
                }`}
              >
                {isTeacher ? (
                  <CheckSquare className="w-4 h-4" />
                ) : (
                  <GraduationCap className="w-4 h-4" />
                )}
                <span>{isTeacher ? t.teacherRole : t.studentRole}</span>
                <span className="inline-flex items-center gap-1 pl-1.5 ml-0.5 border-l border-current/25 text-[10px] opacity-85">
                  <Lock className="w-3 h-3" />
                  <span>Locked</span>
                </span>
              </button>

              <ScrollTextReveal
                as="h1"
                text={isTeacher ? t.heroTitleTeacher : t.heroTitleStudent}
                direction="up"
                staggerMs={32}
                durationMs={580}
                className="font-display font-extrabold tracking-[-0.04em] leading-[1.06] text-[var(--oe-ink)]"
                style={{ fontSize: 'clamp(1.75rem, 4.4vw, 3.65rem)', textWrap: 'balance' }}
              />

              <ScrollTextReveal
                as="p"
                text={isTeacher ? t.heroDescTeacher : t.heroDescStudent}
                direction="left"
                staggerMs={14}
                baseDelayMs={120}
                durationMs={480}
                className="text-sm sm:text-base text-[var(--oe-muted)] max-w-2xl leading-relaxed"
              />
            </div>

            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                {isTeacher ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigate('teacher-grader')}
                      className="oe-btn-coral w-full min-[420px]:w-auto min-h-[44px] px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>{t.gradeKhatas}</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('teacher-school')}
                      className="oe-btn-ink w-full min-[420px]:w-auto min-h-[44px] px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Presentation className="w-4 h-4 text-[var(--oe-violet)] shrink-0" />
                      <span>{t.schoolHubCta}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('classroom')}
                      className="oe-btn-ink w-full min-[420px]:w-auto min-h-[44px] px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Video className="w-4 h-4 text-[var(--oe-cyan)] shrink-0" />
                      <span>Google Classroom</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigate('planner')}
                      className="oe-btn-sun w-full min-[420px]:w-auto min-h-[44px] px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>{t.uploadSyllabus}</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                    <button
                      type="button"
                      onClick={() => (onOpenConceptLab ? onOpenConceptLab() : onNavigate('exams'))}
                      className="oe-btn-ink flex-1 min-[420px]:flex-none min-h-[44px] px-3.5 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Compass className="w-4 h-4 text-[var(--oe-violet)] shrink-0" />
                      <span>Visual Concept Lab</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenOnboarding}
                      className="oe-btn-ink flex-1 min-[420px]:flex-none min-h-[44px] px-3.5 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-sm inline-flex items-center justify-center cursor-pointer"
                    >
                      {t.getStarted}
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('classroom')}
                      className="oe-btn-ink min-h-[44px] px-3.5 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Video className="w-4 h-4 text-[var(--oe-cyan)] shrink-0" />
                      <span>{t.navClassroom}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('leaderboard')}
                      className="oe-btn-ink min-h-[44px] px-3.5 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>
                        {t.navLeaderboard} #{userRank}
                      </span>
                    </button>
                  </>
                )}

                <PWAInstallButton
                  variant="hero"
                  label="Install OpenExam AI mobile App"
                />

                <button
                  type="button"
                  onClick={onReplayIntro}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-display font-semibold text-[var(--oe-muted)] hover:text-[var(--oe-ink)] cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{t.replayIntro}</span>
                </button>
              </div>
            </div>
          </div>
        </ScrollReveal3D>

        {/* Right Column: Clean Interactive Study / Faculty Deck Card (No inline 3D box) */}
        <ScrollReveal3D direction="right" distancePx={68} className="lg:col-span-5 flex flex-col">
          <div className="oe-win flex-1 flex flex-col justify-between p-5 sm:p-6 gap-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--oe-line)] pb-3.5">
              <div>
                <p className="text-[11px] font-display font-bold uppercase tracking-wider text-[var(--oe-cyan)]">
                  {isTeacher ? t.heroDeckTeacher : `${studentName} · ${t.heroDeckStudent}`}
                </p>
                <p className="text-sm font-display font-extrabold text-[var(--oe-ink)]">
                  {isTeacher ? t.heroSubTeacher : t.heroSubStudent}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(isTeacher ? 'teacher-grader' : 'profile')}
                className="text-xs font-semibold px-3 py-1.5 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-surface-strong)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)] cursor-pointer whitespace-nowrap"
              >
                {isTeacher ? t.openGrader : t.editProfile}
              </button>
            </div>

            <div className="my-auto space-y-3 py-2">
              {isTeacher ? (
                <>
                  <div className="p-4 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-surface-strong)] flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-[var(--oe-muted)]">{t.scriptsPending}</p>
                      <p className="font-display font-extrabold text-2xl tabular-nums text-[var(--oe-coral)]">
                        {pendingKhatasCount} {t.khatasUnit}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('teacher-grader')}
                      className="oe-btn-coral px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
                    >
                      {t.scanNow}
                    </button>
                  </div>

                  <div className="p-4 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-surface-strong)] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-[var(--oe-muted)]">{t.nextLecture}</p>
                      <p className="font-display font-bold text-sm text-[var(--oe-ink)] truncate">
                        {nextLessonTitle}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('teacher-school')}
                      className="oe-btn-ink px-3.5 py-2 text-xs cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {t.buildSlides}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="p-4 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-surface-strong)] space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--oe-muted)]">{t.studyGoal}</span>
                      <span className="font-mono font-bold tabular-nums text-[var(--oe-cyan)]">
                        {todayStudyMinutes} / {dailyTargetMinutes}m ({progressPct}%)
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-500/20 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#0284C7] via-[#7C3AED] to-[#E11D48] transition-all"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate('planner')}
                      className="text-left p-3.5 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-surface-strong)] hover:border-[var(--oe-cyan)] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 text-xs text-[var(--oe-muted)]">
                        <BookOpenCheck className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
                        <span>{t.homeworkDue}</span>
                      </div>
                      <p className="mt-1.5 font-display font-extrabold text-lg tabular-nums text-[var(--oe-ink)]">
                        {pendingHomeworkCount} {t.dueUnit}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigate('planner')}
                      className="text-left p-3.5 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-surface-strong)] hover:border-[var(--oe-violet)] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 text-xs text-[var(--oe-muted)]">
                        <AlarmClock className="w-3.5 h-3.5 text-[var(--oe-violet)]" />
                        <span>{t.nextAlarm}</span>
                      </div>
                      <p className="mt-1.5 font-display font-bold text-sm truncate text-[var(--oe-ink)]">
                        {nextAlarmLabel}
                      </p>
                    </button>
                  </div>
                </>
              )}
            </div>

            <div className="pt-3 border-t border-[var(--oe-line)] flex items-center justify-between gap-2">
              <span className="text-xs text-[var(--oe-muted)] truncate">
                {isTeacher ? t.heroReadyTeacher : t.heroReadyStudent}
              </span>
              <button
                type="button"
                onClick={() => onNavigate(isTeacher ? 'teacher-grader' : 'ai')}
                className="inline-flex items-center gap-1.5 text-xs font-display font-bold text-[var(--oe-cyan)] hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{isTeacher ? t.uploadKhataCta : t.askScanCta}</span>
              </button>
            </div>
          </div>
        </ScrollReveal3D>
      </div>
    </section>
  );
};
