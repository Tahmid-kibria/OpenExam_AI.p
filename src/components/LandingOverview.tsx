import React, { useState } from 'react';
import {
  AlarmClock,
  ArrowRight,
  BookOpen,
  Camera,
  CheckSquare,
  ChevronDown,
  ExternalLink,
  GraduationCap,
  Layers,
  Presentation,
  Sparkles,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { ScrollReveal3D } from './ScrollReveal3D';
import { ScrollTextReveal } from './ScrollTextReveal';
import { getTranslations } from '../data/languages';
import type { AppSection, UILanguage, UserRole } from '../types/workspace';

interface LandingOverviewProps {
  language: UILanguage;
  role: UserRole;
  onNavigateSection: (section: AppSection) => void;
  onOpenExamSubTab?: (tab: 'exam' | 'mirror' | 'lab' | 'mistakes') => void;
  onStartOnboarding: () => void;
}

export const LandingOverview: React.FC<LandingOverviewProps> = ({
  language,
  role,
  onNavigateSection,
  onOpenExamSubTab,
}) => {
  const [openFaqIdx, setOpenFaqIdx] = useState<number>(0);
  const t = getTranslations(language);

  const faqItems = [
    { q: t.faq1Q, a: t.faq1A },
    { q: t.faq2Q, a: t.faq2A },
    { q: t.faq3Q, a: t.faq3A },
    { q: t.faq4Q, a: t.faq4A },
  ];

  const bentoCards: Array<{
    title: string;
    desc: string;
    actionLabel: string;
    target: AppSection;
    examTab?: 'exam' | 'mirror' | 'lab' | 'mistakes';
    accent: string;
    icon: React.FC<{ className?: string }>;
  }> =
    role === 'teacher'
      ? [
          {
            title: t.tcCard1Title,
            desc: t.tcCard1Desc,
            actionLabel: t.tcCard1Btn,
            target: 'teacher-papers',
            accent: 'text-[#0284C7] dark:text-[#38BDF8]',
            icon: BookOpen,
          },
          {
            title: t.tcCard2Title,
            desc: t.tcCard2Desc,
            actionLabel: t.tcCard2Btn,
            target: 'teacher-grader',
            accent: 'text-[#E11D48] dark:text-[#FB7185]',
            icon: Camera,
          },
          {
            title: t.tcCard3Title,
            desc: t.tcCard3Desc,
            actionLabel: t.tcCard3Btn,
            target: 'teacher-suite',
            accent: 'text-[#7C3AED] dark:text-[#C084FC]',
            icon: Sparkles,
          },
          {
            title: t.tcCard4Title,
            desc: t.tcCard4Desc,
            actionLabel: t.tcCard4Btn,
            target: 'teacher-school',
            accent: 'text-amber-600 dark:text-amber-300',
            icon: Presentation,
          },
          {
            title: t.tcCard5Title,
            desc: t.tcCard5Desc,
            actionLabel: t.tcCard5Btn,
            target: 'teacher-analytics',
            accent: 'text-emerald-600 dark:text-emerald-300',
            icon: Layers,
          },
          {
            title: t.tcCard6Title,
            desc: t.tcCard6Desc,
            actionLabel: t.tcCard6Btn,
            target: 'teacher-school',
            accent: 'text-[#0284C7] dark:text-[#38BDF8]',
            icon: CheckSquare,
          },
        ]
      : [
          {
            title: t.stCard1Title,
            desc: t.stCard1Desc,
            actionLabel: t.stCard1Btn,
            target: 'planner',
            accent: 'text-[#0284C7] dark:text-[#38BDF8]',
            icon: BookOpen,
          },
          {
            title: t.stCard2Title,
            desc: t.stCard2Desc,
            actionLabel: t.stCard2Btn,
            target: 'planner',
            accent: 'text-[#7C3AED] dark:text-[#C084FC]',
            icon: Camera,
          },
          {
            title: t.stCard3Title,
            desc: t.stCard3Desc,
            actionLabel: t.stCard3Btn,
            target: 'ai',
            accent: 'text-[#E11D48] dark:text-[#FB7185]',
            icon: GraduationCap,
          },
          {
            title: t.stCard4Title,
            desc: t.stCard4Desc,
            actionLabel: t.stCard4Btn,
            target: 'planner',
            accent: 'text-amber-600 dark:text-amber-300',
            icon: AlarmClock,
          },
          {
            title: t.stCard5Title,
            desc: t.stCard5Desc,
            actionLabel: t.stCard5Btn,
            target: 'leaderboard',
            accent: 'text-emerald-600 dark:text-emerald-300',
            icon: Trophy,
          },
          {
            title: `${t.stCard6Title} & Visual Concept Lab`,
            desc: `${t.stCard6Desc} Includes live Physics/Math formula sandboxes and interactive ক·খ·গ·ঘ rubric grading.`,
            actionLabel: t.stCard6Btn,
            target: 'exams',
            examTab: 'mirror',
            accent: 'text-[#0284C7] dark:text-[#38BDF8]',
            icon: UserCheck,
          },
        ];

  return (
    <div className="space-y-12 sm:space-y-20 pb-14 sm:pb-20">
      {/* Section 1: 6-Tile Academic Bento Matrix with Directional Left / Center / Right Scroll Animation */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <ScrollReveal3D direction="left" distancePx={76}>
            <div>
              <ScrollTextReveal
                as="p"
                text={role === 'teacher' ? t.overviewEyebrowTeacher : t.overviewEyebrowStudent}
                direction="left"
                staggerMs={26}
                className="text-xs font-display font-bold tracking-wider uppercase text-[var(--oe-cyan)]"
              />
              <ScrollTextReveal
                as="h2"
                text={t.overviewTitle}
                direction="split"
                staggerMs={42}
                durationMs={600}
                className="mt-1 font-display font-extrabold tracking-tight text-2xl sm:text-4xl text-[var(--oe-ink)]"
              />
            </div>
          </ScrollReveal3D>

          {role === 'student' && onOpenExamSubTab && (
            <ScrollReveal3D direction="right" distancePx={72}>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenExamSubTab('lab')}
                  className="oe-btn-ink px-3.5 py-2 text-xs cursor-pointer whitespace-nowrap"
                >
                  Open Visual Concept Lab
                </button>
                <button
                  type="button"
                  onClick={() => onOpenExamSubTab('mirror')}
                  className="oe-btn-ink px-3.5 py-2 text-xs cursor-pointer whitespace-nowrap"
                >
                  Test Srijonshil ক·খ·গ·ঘ
                </button>
              </div>
            </ScrollReveal3D>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {bentoCards.map((card, i) => {
            const Icon = card.icon;
            const handleOpen = () => {
              if (card.examTab && onOpenExamSubTab) {
                onOpenExamSubTab(card.examTab);
              } else {
                onNavigateSection(card.target);
              }
            };
            const dir = i % 3 === 0 ? 'left' : i % 3 === 2 ? 'right' : 'up';
            return (
              <ScrollReveal3D
                key={`${role}-${i}`}
                delayMs={(i % 3) * 65}
                direction={dir}
                distancePx={82}
                variant={i % 3 === 1 ? 'zoom' : 'cascade'}
              >
                <div
                  onClick={handleOpen}
                  className="oe-win p-5 sm:p-6 h-full flex flex-col justify-between gap-4 sm:gap-5 cursor-pointer group"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Icon className={`w-6 h-6 transition-transform duration-200 group-hover:scale-110 ${card.accent}`} />
                      <span className="font-mono text-xs text-[var(--oe-muted)] tabular-nums">
                        0{i + 1}
                      </span>
                    </div>
                    <ScrollTextReveal
                      as="h3"
                      text={card.title}
                      direction={dir === 'left' ? 'left' : dir === 'right' ? 'right' : 'up'}
                      staggerMs={28}
                      baseDelayMs={(i % 3) * 40}
                      className="font-display font-extrabold text-xl text-[var(--oe-ink)]"
                    />
                    <p className="text-sm text-[var(--oe-muted)] leading-relaxed">
                      {card.desc}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpen();
                    }}
                    className="self-start inline-flex items-center gap-1.5 text-xs font-display font-bold text-[var(--oe-cyan)] group-hover:underline cursor-pointer"
                  >
                    <span>{card.actionLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                  </button>
                </div>
              </ScrollReveal3D>
            );
          })}
        </div>
      </section>

      {/* Section 2: RSIC & Tahmid Kibria Engineering Showcase (Split Left / Right Scroll Choreography) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="oe-win-static p-5 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-center">
          <ScrollReveal3D direction="left" distancePx={86} className="lg:col-span-5">
            <div className="space-y-2">
              <ScrollTextReveal
                as="p"
                text="OpenExam × RSIC"
                direction="split"
                staggerMs={60}
                durationMs={620}
                className="font-display font-extrabold text-3xl sm:text-4xl xl:text-[2.75rem] leading-[1.22] tracking-tight"
                wordClassName="oe-tri-text"
              />
              <ScrollTextReveal
                as="p"
                text={t.rsicByline}
                direction="left"
                staggerMs={24}
                baseDelayMs={80}
                className="text-xs uppercase tracking-widest text-[var(--oe-muted)]"
              />
              <div className="pt-2 flex flex-wrap gap-4 text-xs">
                <a
                  href="https://tahmid.html-5.me/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="oe-footer-link text-[var(--oe-cyan)] font-semibold"
                >
                  <span>{t.portfolioLink}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href="https://rsic.my-board.org/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="oe-footer-link text-[var(--oe-violet)] font-semibold"
                >
                  <span>{t.rsicSiteLink}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </ScrollReveal3D>

          <ScrollReveal3D direction="right" distancePx={86} delayMs={80} className="lg:col-span-7">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <ScrollTextReveal
                as="p"
                text={t.rsicDesc}
                direction="right"
                staggerMs={16}
                baseDelayMs={90}
                className="text-sm text-[var(--oe-muted)] max-w-lg leading-relaxed"
              />
              <button
                type="button"
                onClick={() => onNavigateSection('community')}
                className="oe-btn-sun px-5 py-3 text-xs whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.rsicBtn}
              </button>
            </div>
          </ScrollReveal3D>
        </div>
      </section>

      {/* Section 3: Clean Accordion FAQ (Alternating Left / Right Scroll Choreography) */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6">
        <ScrollReveal3D direction="down" variant="zoom">
          <ScrollTextReveal
            as="h2"
            text={t.faqHeading}
            direction="split"
            staggerMs={38}
            className="font-display font-extrabold text-2xl sm:text-3xl text-center text-[var(--oe-ink)] mb-6"
          />
        </ScrollReveal3D>

        <div className="oe-win-static divide-y divide-[var(--oe-line)]">
          {faqItems.map((item, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <ScrollReveal3D
                key={idx}
                direction={idx % 2 === 0 ? 'left' : 'right'}
                distancePx={64}
                delayMs={idx * 45}
              >
                <div className="px-4 sm:px-6 py-3.5 sm:py-4">
                  <h3>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                      className="w-full min-h-[44px] flex items-center justify-between gap-3 sm:gap-4 text-left font-display font-bold text-sm sm:text-base text-[var(--oe-ink)] cursor-pointer transition-colors hover:text-[var(--oe-cyan)]"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 text-[var(--oe-cyan)] transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </h3>
                  {isOpen && (
                    <p className="mt-2.5 text-sm text-[var(--oe-muted)] leading-relaxed">
                      {item.a}
                    </p>
                  )}
                </div>
              </ScrollReveal3D>
            );
          })}
        </div>
      </section>
    </div>
  );
};
