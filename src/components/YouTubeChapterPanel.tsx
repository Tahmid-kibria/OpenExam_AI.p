import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  Lightbulb,
  Loader2,
  Play,
  PlayCircle,
  Plus,
  Search,
  Sparkles,
  Tv,
} from 'lucide-react';
import { CURRICULUM_CATALOG, OFFLINE_MCQ_BANK } from '../data/openexamCatalog';
import { getLanguageMeta } from '../data/languages';
import type {
  ExamEvent,
  SmartClassNote,
  SyllabusPlanSummary,
  UILanguage,
} from '../types/workspace';
import { ScrollReveal3D } from './ScrollReveal3D';

export interface YouTubeClassVideo {
  videoId: string;
  title: string;
  channelName: string;
  channelVerified: boolean;
  duration: string;
  durationSeconds: number;
  views: string;
  publishedTime: string;
  thumbnail: string;
  embedUrl: string;
  watchUrl: string;
  isOneShot: boolean;
}

export interface ChapterSuggestionPack {
  chapterOverview: string;
  keyConcepts: string[];
  examSuggestions: string[];
  studyChecklist: string[];
  recommendedQueries: string[];
}

interface YouTubeChapterPanelProps {
  language: UILanguage;
  classLevel: string;
  initialSubject?: string;
  initialChapter?: string;
  syllabusSummary?: SyllabusPlanSummary | null;
  exams?: ExamEvent[];
  smartNotes?: SmartClassNote[];
  compact?: boolean;
  onAddChapterTask?: (subject: string, chapter: string, videoTitle?: string) => void;
  onAskAiAboutChapter?: (subject: string, chapter: string) => void;
}

type LectureFilter = 'all' | 'oneshot' | 'bangla' | 'english';

const FILTER_OPTIONS: Array<{ id: LectureFilter; label: string }> = [
  { id: 'all', label: 'Best Full Class' },
  { id: 'oneshot', label: 'One-Shot Revision' },
  { id: 'bangla', label: 'Bangla Lecture' },
  { id: 'english', label: 'English Lecture' },
];

export const YouTubeChapterPanel: React.FC<YouTubeChapterPanelProps> = ({
  language,
  classLevel,
  initialSubject,
  initialChapter,
  syllabusSummary,
  exams = [],
  smartNotes = [],
  compact = false,
  onAddChapterTask,
  onAskAiAboutChapter,
}) => {
  const langMeta = getLanguageMeta(language);

  const catalogSubjects = useMemo(() => {
    const base =
      CURRICULUM_CATALOG[classLevel] ||
      CURRICULUM_CATALOG['Class 9–10 (SSC)'] ||
      Object.values(CURRICULUM_CATALOG)[0] ||
      [];
    const merged = base.map((item) => ({ ...item, chapters: [...item.chapters] }));

    if (syllabusSummary?.subjects?.length) {
      for (const s of syllabusSummary.subjects) {
        if (!s.subject) continue;
        const existing = merged.find(
          (m) =>
            m.subject.toLowerCase().includes(s.subject.toLowerCase()) ||
            s.subject.toLowerCase().includes(m.subject.toLowerCase())
        );
        if (existing) {
          for (const ch of s.chapters || []) {
            if (ch && !existing.chapters.includes(ch)) {
              existing.chapters.unshift(ch);
            }
          }
        } else {
          merged.unshift({
            subject: s.subject,
            group: 'My Syllabus',
            chapters: s.chapters || [],
          });
        }
      }
    }
    return merged;
  }, [classLevel, syllabusSummary]);

  const [subject, setSubject] = useState(
    () =>
      initialSubject ||
      syllabusSummary?.subjects?.[0]?.subject ||
      exams[0]?.subject ||
      catalogSubjects[0]?.subject ||
      'Physics (পদার্থবিজ্ঞান)'
  );

  const activeSubjectChapters = useMemo(() => {
    const match = catalogSubjects.find(
      (c) =>
        c.subject.toLowerCase() === subject.toLowerCase() ||
        c.subject.toLowerCase().includes(subject.toLowerCase()) ||
        subject.toLowerCase().includes(c.subject.toLowerCase())
    );
    return match?.chapters || catalogSubjects[0]?.chapters || [];
  }, [catalogSubjects, subject]);

  const [chapter, setChapter] = useState(
    () =>
      initialChapter ||
      syllabusSummary?.subjects?.[0]?.chapters?.[0] ||
      activeSubjectChapters[0] ||
      'গতি (Motion)'
  );
  const [filter, setFilter] = useState<LectureFilter>('all');
  const [customQuery, setCustomQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [videos, setVideos] = useState<YouTubeClassVideo[]>([]);
  const [activeVideo, setActiveVideo] = useState<YouTubeClassVideo | null>(null);
  const [suggestions, setSuggestions] = useState<ChapterSuggestionPack | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean>(true);
  const [lastSearchedQuery, setLastSearchedQuery] = useState<string>('');
  const [addedNotice, setAddedNotice] = useState<string | null>(null);

  const fetchChapterClasses = useCallback(
    async (opts?: {
      subj?: string;
      chap?: string;
      flt?: LectureFilter;
      queryOverride?: string;
    }) => {
      const targetSubject = (opts?.subj ?? subject).trim();
      const targetChapter = (opts?.chap ?? chapter).trim();
      const targetFilter = opts?.flt ?? filter;
      const override = (opts?.queryOverride ?? '').trim();

      if (!targetChapter && !override && !targetSubject) return;
      setLoading(true);
      setError(null);

      try {
        const res = await fetch('/api/youtube/chapter-classes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            classLevel,
            subject: targetSubject,
            chapter: targetChapter,
            filter: targetFilter,
            customQuery: override || undefined,
            languageName: langMeta.name,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Could not load YouTube classes.');
        }

        const list = Array.isArray(data.videos) ? (data.videos as YouTubeClassVideo[]) : [];
        setVideos(list);
        setActiveVideo(list[0] || null);
        setSuggestions(data.suggestions || null);
        setAiConfigured(Boolean(data.aiConfigured));
        setLastSearchedQuery(data.query || '');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch YouTube classes.');
      } finally {
        setLoading(false);
      }
    },
    [subject, chapter, filter, classLevel, langMeta.name]
  );

  // Sync external chapter/subject jumps (e.g. from Syllabus tab or StudyAI subject switcher)
  useEffect(() => {
    if (initialSubject && initialChapter) {
      setSubject(initialSubject);
      setChapter(initialChapter);
      setCustomQuery('');
      void fetchChapterClasses({
        subj: initialSubject,
        chap: initialChapter,
        flt: filter,
        queryOverride: '',
      });
    } else if (initialSubject) {
      setSubject(initialSubject);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSubject, initialChapter]);

  // Initial load on first open so student immediately gets classes for their current chapter
  useEffect(() => {
    if (videos.length === 0 && !loading) {
      void fetchChapterClasses();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Local syllabus, smart notes & curriculum bank suggestions matching this subject/chapter
  const localSuggestions = useMemo(() => {
    const subjLower = subject.toLowerCase();
    const chapLower = chapter.toLowerCase();

    const syllabusMatch = syllabusSummary?.subjects?.find(
      (s) =>
        s.subject.toLowerCase().includes(subjLower) ||
        subjLower.includes(s.subject.toLowerCase())
    );
    const noteMatches = smartNotes.filter(
      (n) =>
        n.subject.toLowerCase().includes(subjLower) ||
        n.title.toLowerCase().includes(chapLower)
    );
    const mcqCitations = OFFLINE_MCQ_BANK.filter(
      (q) =>
        q.subject.toLowerCase().includes(subjLower) ||
        (chapLower && q.chapter.toLowerCase().includes(chapLower))
    ).slice(0, 4);

    return {
      syllabusTips: syllabusMatch?.importantSuggestions || [],
      noteTips: noteMatches.flatMap((n) => n.examSuggestions || []).slice(0, 4),
      noteFormulas: noteMatches.flatMap((n) => n.keyFormulasOrTerms || []).slice(0, 6),
      mcqTopics: mcqCitations.map((q) => `${q.chapter}: ${q.citation}`),
    };
  }, [subject, chapter, syllabusSummary, smartNotes]);

  const handleSelectSubject = (nextSubj: string) => {
    setSubject(nextSubj);
    const found = catalogSubjects.find((c) => c.subject === nextSubj);
    const firstChap = found?.chapters?.[0] || chapter;
    setChapter(firstChap);
    setCustomQuery('');
    void fetchChapterClasses({ subj: nextSubj, chap: firstChap, flt: filter, queryOverride: '' });
  };

  const handleSelectChapter = (nextChap: string) => {
    setChapter(nextChap);
    setCustomQuery('');
    void fetchChapterClasses({ subj: subject, chap: nextChap, flt: filter, queryOverride: '' });
  };

  const handleFilterChange = (nextFilter: LectureFilter) => {
    setFilter(nextFilter);
    void fetchChapterClasses({
      subj: subject,
      chap: chapter,
      flt: nextFilter,
      queryOverride: customQuery,
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchChapterClasses({
      subj: subject,
      chap: chapter,
      flt: filter,
      queryOverride: customQuery,
    });
  };

  return (
    <div className="space-y-5">
      {/* Search & Chapter Control Card */}
      <ScrollReveal3D direction="down" distancePx={56}>
        <div className="oe-win-static p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--oe-line)] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center shrink-0">
              <PlayCircle className="w-5 h-5 text-rose-500" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-base sm:text-lg text-[var(--oe-ink)]">
                YouTube Chapter Classroom & Pre-Exam Suggestions
              </h2>
              <p className="text-xs text-[var(--oe-muted)]">
                Pick any chapter you are studying — watches the best ranked YouTube classes right here with chapter suggestions.
              </p>
            </div>
          </div>

          {lastSearchedQuery && (
            <span className="text-[11px] font-mono text-[var(--oe-muted)] truncate max-w-xs">
              Query: {lastSearchedQuery}
            </span>
          )}
        </div>

        {/* Subject Chips */}
        <div className="space-y-2">
          <p className="text-[11px] font-display font-bold uppercase tracking-wider text-[var(--oe-cyan)]">
            1. Subject ({classLevel})
          </p>
          <div className="flex overflow-x-auto no-scrollbar sm:flex-wrap gap-1.5 pb-1">
            {catalogSubjects.map((c) => {
              const active = c.subject === subject;
              return (
                <button
                  key={c.subject}
                  type="button"
                  onClick={() => handleSelectSubject(c.subject)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-display font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#05091E] border-transparent'
                      : 'border-[var(--oe-line)] bg-[var(--oe-surface-strong)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)]'
                  }`}
                >
                  {c.subject}
                </button>
              );
            })}
          </div>
        </div>

        {/* Chapter Chips */}
        {activeSubjectChapters.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-display font-bold uppercase tracking-wider text-[var(--oe-violet)]">
              2. Pick Chapter
            </p>
            <div className="flex overflow-x-auto no-scrollbar sm:flex-wrap gap-1.5 pb-1">
              {activeSubjectChapters.map((ch) => {
                const active = ch === chapter && !customQuery;
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => handleSelectChapter(ch)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-rose-500 text-white border-transparent shadow-sm'
                        : 'border-[var(--oe-line)] bg-[var(--oe-surface-strong)] text-[var(--oe-ink)] hover:border-rose-400'
                    }`}
                  >
                    {ch}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Custom Chapter Search + Lecture Mode Filter */}
        <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
          <input
            type="text"
            value={chapter}
            onChange={(e) => {
              setChapter(e.target.value);
              setCustomQuery('');
            }}
            placeholder="Or type any chapter / topic (e.g. ট্রানজিস্টর, Photosynthesis, Ch 4)..."
            className="oe-input sm:col-span-6 px-3.5 py-2.5 text-sm"
          />
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject"
            className="oe-input sm:col-span-3 px-3 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={loading}
            className="sm:col-span-3 oe-btn-sun py-2.5 px-4 text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>{loading ? 'Finding Classes...' : 'Find Best YT Class'}</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {FILTER_OPTIONS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => handleFilterChange(f.id)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-display font-bold border transition-colors cursor-pointer ${
                  filter === f.id
                    ? 'bg-[var(--oe-cyan)] text-white dark:text-[#05091E] border-transparent'
                    : 'border-[var(--oe-line)] bg-[var(--oe-surface-strong)] text-[var(--oe-muted)] hover:text-[var(--oe-ink)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {addedNotice && (
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-300 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {addedNotice}
            </span>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        </div>
      </ScrollReveal3D>

      {/* Main Split: Embedded Player + Video Playlist */}
      <div className={`grid grid-cols-1 ${compact ? 'lg:grid-cols-12' : 'lg:grid-cols-12'} gap-5`}>
        {/* Left: Active Embedded Class Video + Chapter Suggestions */}
        <div className="lg:col-span-7 space-y-5">
          <ScrollReveal3D direction="left" delayMs={40} distancePx={64}>
            <div className="oe-win-static overflow-hidden">
            {activeVideo ? (
              <>
                <div className="aspect-video w-full bg-black">
                  <iframe
                    key={activeVideo.videoId}
                    src={activeVideo.embedUrl}
                    title={activeVideo.title}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                </div>
                <div className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[var(--oe-cyan)]">
                        <span className="font-bold">{activeVideo.channelName}</span>
                        {activeVideo.duration && <span>· {activeVideo.duration}</span>}
                        {activeVideo.views && <span>· {activeVideo.views}</span>}
                        {activeVideo.isOneShot && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-500 font-bold">
                            One-Shot / Full Class
                          </span>
                        )}
                      </div>
                      <h3 className="font-display font-extrabold text-base sm:text-lg text-[var(--oe-ink)] leading-snug">
                        {activeVideo.title}
                      </h3>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={activeVideo.watchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="oe-btn-ink px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-rose-500" />
                      <span>Open on YouTube</span>
                    </a>

                    {onAddChapterTask && (
                      <button
                        type="button"
                        onClick={() => {
                          onAddChapterTask(subject, chapter, activeVideo.title);
                          setAddedNotice(`Added "${chapter}" YT class to today’s study schedule.`);
                          setTimeout(() => setAddedNotice(null), 4000);
                        }}
                        className="oe-btn-sun px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Chapter to Study Plan</span>
                      </button>
                    )}

                    {onAskAiAboutChapter && (
                      <button
                        type="button"
                        onClick={() => onAskAiAboutChapter(subject, chapter)}
                        className="oe-btn-coral px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Ask AI Teacher</span>
                      </button>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="p-10 text-center space-y-3">
                {loading ? (
                  <>
                    <Loader2 className="w-8 h-8 text-[var(--oe-cyan)] animate-spin mx-auto" />
                    <p className="text-sm font-display font-bold text-[var(--oe-ink)]">
                      Finding best YouTube classes for {chapter || subject}...
                    </p>
                  </>
                ) : (
                  <>
                    <Tv className="w-8 h-8 text-rose-500 mx-auto" />
                    <p className="text-sm font-display font-bold text-[var(--oe-ink)]">
                      Select a subject & chapter above to start watching
                    </p>
                  </>
                )}
              </div>
            )}
            </div>
          </ScrollReveal3D>

          {/* Chapter Suggestions Card (AI + Syllabus + Notes) */}
          <ScrollReveal3D direction="up" delayMs={80} distancePx={64}>
            <div className="oe-win-static p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--oe-line)] pb-3">
              <div className="flex items-center gap-2">
                <Lightbulb className="w-5 h-5 text-amber-500 shrink-0" />
                <div>
                  <h3 className="font-display font-extrabold text-base text-[var(--oe-ink)]">
                    Chapter Study Guide & Pre-Exam Suggestions
                  </h3>
                  <p className="text-xs text-[var(--oe-muted)]">
                    {subject} · {chapter || 'Selected Topic'}
                  </p>
                </div>
              </div>
              {suggestions && (
                <span className="text-[11px] font-mono font-bold text-[var(--oe-cyan)]">
                  AI Verified
                </span>
              )}
            </div>

            {suggestions ? (
              <div className="space-y-4">
                {suggestions.chapterOverview && (
                  <p className="text-xs sm:text-sm text-[var(--oe-ink)] leading-relaxed">
                    {suggestions.chapterOverview}
                  </p>
                )}

                {suggestions.keyConcepts.length > 0 && (
                  <div className="oe-subcard p-3.5 space-y-1.5">
                    <p className="text-[11px] font-display font-bold uppercase tracking-wider text-[var(--oe-cyan)]">
                      Key Concepts & Formulas to Master
                    </p>
                    <ul className="space-y-1 text-xs text-[var(--oe-ink)]">
                      {suggestions.keyConcepts.map((kc, i) => (
                        <li key={i}>• {kc}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {suggestions.examSuggestions.length > 0 && (
                  <div className="p-3.5 rounded-xl border border-[#0284C7]/35 bg-[#0284C7]/10 space-y-1.5">
                    <p className="text-[11px] font-display font-bold uppercase tracking-wider text-[var(--oe-violet)]">
                      High-Probability Exam Questions & Traps
                    </p>
                    <ul className="space-y-1 text-xs text-[var(--oe-ink)]">
                      {suggestions.examSuggestions.map((es, i) => (
                        <li key={i}>★ {es}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {suggestions.studyChecklist.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-display font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
                      How to Watch & Practice Effectively
                    </p>
                    <ul className="space-y-1 text-xs text-[var(--oe-muted)]">
                      {suggestions.studyChecklist.map((step, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {suggestions.recommendedQueries.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-[11px] font-mono text-[var(--oe-muted)]">
                      Try refined YouTube lecture searches:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {suggestions.recommendedQueries.map((rq) => (
                        <button
                          key={rq}
                          type="button"
                          onClick={() => {
                            setCustomQuery(rq);
                            void fetchChapterClasses({ queryOverride: rq });
                          }}
                          className="text-xs px-2.5 py-1 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-surface-strong)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)] cursor-pointer"
                        >
                          {rq}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {(localSuggestions.syllabusTips.length > 0 ||
                  localSuggestions.noteTips.length > 0 ||
                  localSuggestions.noteFormulas.length > 0 ||
                  localSuggestions.mcqTopics.length > 0) && (
                  <div className="space-y-3">
                    {localSuggestions.syllabusTips.length > 0 && (
                      <div className="p-3.5 rounded-xl border border-[#0284C7]/35 bg-[#0284C7]/10 space-y-1">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--oe-cyan)]">
                          From Your Uploaded Syllabus Suggestions
                        </p>
                        {localSuggestions.syllabusTips.map((tip, i) => (
                          <p key={i} className="text-xs text-[var(--oe-ink)]">★ {tip}</p>
                        ))}
                      </div>
                    )}
                    {localSuggestions.noteFormulas.length > 0 && (
                      <div className="oe-subcard p-3 text-xs">
                        <p className="font-bold text-[var(--oe-violet)] mb-1">Key Formulas from Class Notes</p>
                        <p className="text-[var(--oe-ink)]">{localSuggestions.noteFormulas.join(' · ')}</p>
                      </div>
                    )}
                    {localSuggestions.noteTips.length > 0 && (
                      <div className="oe-subcard p-3 space-y-1 text-xs">
                        <p className="font-bold text-[var(--oe-coral)]">Class Note Exam Highlights</p>
                        {localSuggestions.noteTips.map((nt, i) => (
                          <p key={i} className="text-[var(--oe-ink)]">• {nt}</p>
                        ))}
                      </div>
                    )}
                    {localSuggestions.mcqTopics.length > 0 && (
                      <div className="oe-subcard p-3 space-y-1 text-xs">
                        <p className="font-bold text-[var(--oe-ink)]">Board Textbook Citations</p>
                        {localSuggestions.mcqTopics.map((mc, i) => (
                          <p key={i} className="text-[var(--oe-muted)]">• {mc}</p>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {!aiConfigured && (
                  <div className="p-3.5 rounded-xl border border-amber-500/35 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                    <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      YouTube video classes load live automatically. Configure{' '}
                      <code className="font-mono font-bold">GEMINI_API_KEY</code> in Settings → Secrets to also generate live AI pre-exam question suggestions for any custom chapter.
                    </span>
                  </div>
                )}
              </div>
            )}
            </div>
          </ScrollReveal3D>
        </div>

        {/* Right: Ranked Best YouTube Classes Playlist */}
        <ScrollReveal3D direction="right" delayMs={60} distancePx={64} className="lg:col-span-5">
          <div className="oe-win-static p-4 sm:p-5 space-y-3 h-fit">
          <div className="flex items-center justify-between border-b border-[var(--oe-line)] pb-3">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-rose-500" />
              <h3 className="font-display font-extrabold text-sm sm:text-base text-[var(--oe-ink)]">
                Best Ranked YouTube Classes ({videos.length})
              </h3>
            </div>
            <BookOpen className="w-4 h-4 text-[var(--oe-cyan)]" />
          </div>

          {loading && videos.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Loader2 className="w-6 h-6 animate-spin text-[var(--oe-cyan)] mx-auto" />
              <p className="text-xs text-[var(--oe-muted)]">Searching top lectures on YouTube...</p>
            </div>
          ) : videos.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--oe-muted)]">
              No video classes loaded yet. Try searching with a shorter chapter keyword above.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[380px] lg:max-h-[680px] overflow-y-auto pr-1">
              {videos.map((v, idx) => {
                const isPlaying = activeVideo?.videoId === v.videoId;
                return (
                  <button
                    key={v.videoId}
                    type="button"
                    onClick={() => setActiveVideo(v)}
                    className={`w-full text-left p-2.5 rounded-2xl border transition-all flex gap-2.5 sm:gap-3 cursor-pointer ${
                      isPlaying
                        ? 'border-rose-500 bg-rose-500/10 shadow-sm'
                        : 'border-[var(--oe-line)] bg-[var(--oe-surface-strong)] hover:border-[var(--oe-cyan)]'
                    }`}
                  >
                    <div className="relative w-28 sm:w-36 aspect-video rounded-xl overflow-hidden bg-slate-900 shrink-0">
                      <img
                        src={v.thumbnail}
                        alt={v.title}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-white font-mono text-[10px] tabular-nums">
                        {v.duration}
                      </span>
                      {isPlaying ? (
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-rose-600 text-white font-display font-bold text-[10px] inline-flex items-center gap-1">
                          <Play className="w-2.5 h-2.5 fill-current" />
                          Playing
                        </span>
                      ) : (
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-white font-mono text-[10px]">
                          #{idx + 1}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 flex flex-col justify-between py-0.5">
                      <p className="font-display font-bold text-xs text-[var(--oe-ink)] line-clamp-2 leading-snug">
                        {v.title}
                      </p>
                      <div className="space-y-0.5 mt-1">
                        <p className="text-[11px] font-semibold text-[var(--oe-cyan)] truncate">
                          {v.channelName}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-[var(--oe-muted)]">
                          {v.views && <span>{v.views}</span>}
                          {v.publishedTime && (
                            <span className="inline-flex items-center gap-0.5">
                              <Clock className="w-2.5 h-2.5" />
                              {v.publishedTime}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          </div>
        </ScrollReveal3D>
      </div>
    </div>
  );
};
