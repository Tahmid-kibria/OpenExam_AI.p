import React, { useEffect, useMemo, useState } from 'react';
import {
  HeartHandshake,
  Lock,
  Search,
  Sparkles,
  Unlock,
  Wind,
} from 'lucide-react';
import { getTranslations } from '../data/languages';
import { MOOD_SUGGESTIONS } from '../data/openexamCatalog';
import { ScrollReveal3D } from './ScrollReveal3D';
import { ScrollTextReveal } from './ScrollTextReveal';
import type { JournalEntry, MoodCheckIn, MoodLevel, UILanguage } from '../types/workspace';

interface WellbeingSanctuaryProps {
  language: UILanguage;
  moods: MoodCheckIn[];
  journal: JournalEntry[];
  journalLocked: boolean;
  journalPin: string;
  onAddMood: (mood: MoodLevel, energy: number, note: string) => void;
  onAddJournal: (entry: Omit<JournalEntry, 'id' | 'createdAt'>) => void;
  onToggleJournalLock: (locked: boolean) => void;
  onCompleteBreathReset: () => void;
}

const GENTLE_PROMPTS = [
  'What tiny step made studying feel steadier today?',
  'Is there one topic I am overthinking that would shrink in 15 minutes?',
  'What do I want to leave behind before going to sleep tonight?',
];

export const WellbeingSanctuary: React.FC<WellbeingSanctuaryProps> = ({
  language,
  moods,
  journal,
  journalLocked,
  journalPin,
  onAddMood,
  onAddJournal,
  onToggleJournalLock,
  onCompleteBreathReset,
}) => {
  const t = getTranslations(language);
  // Check-in state
  const [selectedMood, setSelectedMood] = useState<MoodLevel>('Okay');
  const [energy, setEnergy] = useState(3);
  const [moodNote, setMoodNote] = useState('');

  // Breathing reset (1-minute: cycles of 4s inhale, 4s hold, 6s exhale)
  const [breathingActive, setBreathingActive] = useState(false);
  const [breathSecLeft, setBreathSecLeft] = useState(60);
  const [breathCompletedMsg, setBreathCompletedMsg] = useState(false);

  // Private journal
  const [pinAttempt, setPinAttempt] = useState('');
  const [unlockedThisSession, setUnlockedThisSession] = useState(!journalLocked);
  const [pinError, setPinError] = useState('');
  const [journalTitle, setJournalTitle] = useState('');
  const [journalText, setJournalText] = useState('');
  const [activePrompt, setActivePrompt] = useState(GENTLE_PROMPTS[0]);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setUnlockedThisSession(!journalLocked);
  }, [journalLocked]);

  useEffect(() => {
    if (!breathingActive) return;
    const id = window.setInterval(() => {
      setBreathSecLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setBreathingActive(false);
          setBreathCompletedMsg(true);
          onCompleteBreathReset();
          return 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [breathingActive, onCompleteBreathReset]);

  const cyclePos = (60 - breathSecLeft) % 14;
  const breathCue =
    !breathingActive
      ? 'Tap to begin 1-min reset'
      : cyclePos < 4
        ? 'Breathe in slowly...'
        : cyclePos < 8
          ? 'Hold softly...'
          : 'Exhale & drop shoulders...';
  const orbScale =
    !breathingActive
      ? 1
      : cyclePos < 4
        ? 1 + (cyclePos / 4) * 0.32
        : cyclePos < 8
          ? 1.32
          : 1.32 - ((cyclePos - 8) / 6) * 0.32;

  const handleSaveCheckIn = (e: React.FormEvent) => {
    e.preventDefault();
    onAddMood(selectedMood, energy, moodNote.trim() || 'Logged daily check-in.');
    setMoodNote('');
  };

  const handleUnlockJournal = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinAttempt === journalPin) {
      setUnlockedThisSession(true);
      setPinError('');
      setPinAttempt('');
    } else {
      setPinError(`Incorrect PIN (default is ${journalPin})`);
    }
  };

  const handleSaveJournal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!journalText.trim()) return;
    onAddJournal({
      title: journalTitle.trim() || 'Quiet study reflection',
      content: journalText.trim(),
      promptUsed: activePrompt,
      moodTag: selectedMood,
    });
    setJournalTitle('');
    setJournalText('');
  };

  const filteredJournal = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return journal;
    return journal.filter(
      (j) =>
        j.title.toLowerCase().includes(q) ||
        j.content.toLowerCase().includes(q) ||
        j.moodTag.toLowerCase().includes(q)
    );
  }, [journal, searchQuery]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <ScrollReveal3D direction="left" distancePx={56}>
        <div>
          <ScrollTextReveal
            as="p"
            text={t.wellbeingEyebrow}
            direction="left"
            staggerMs={26}
            className="font-display text-xs font-semibold tracking-[0.2em] uppercase text-[var(--oe-cyan)]"
          />
          <ScrollTextReveal
            as="h1"
            text={t.wellbeingTitle}
            direction="split"
            staggerMs={40}
            className="mt-1 font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-[var(--oe-ink)]"
          />
          <p className="mt-2 text-sm text-[var(--oe-muted)] max-w-2xl">
            Small, low-pressure tools for study stress and busy exam weeks. No streaks, no pressure—not a substitute for clinical care.
          </p>
        </div>
      </ScrollReveal3D>

      {/* Top Row: Daily Check-In + 1-Minute Breathing Reset */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Daily Check-In */}
        <ScrollReveal3D direction="left" distancePx={68} className="lg:col-span-7">
          <div className="h-full oe-win-static">
          <div className="oe-win-bar moss">
            <span>Daily Mood & Energy Check-in</span>
          </div>
          <form onSubmit={handleSaveCheckIn} className="p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="font-display text-xl font-extrabold">How are you arriving?</h2>
              <div className="flex flex-wrap gap-2 mt-3">
                {(['Rough', 'Low', 'Okay', 'Good', 'Great'] as MoodLevel[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSelectedMood(m)}
                    className={`px-4 py-2 rounded-full text-sm font-display font-bold border transition-colors cursor-pointer ${
                      selectedMood === m
                        ? 'bg-[var(--oe-cyan)] text-white border-transparent'
                        : 'border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--oe-cyan)]/40 bg-[var(--oe-cyan)]/10 p-3.5 text-sm text-[var(--oe-ink)]">
              {MOOD_SUGGESTIONS[selectedMood]}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <div className="flex justify-between text-xs font-medium mb-1">
                  <span>Energy Level</span>
                  <span className="font-mono tabular-nums">{energy}/5</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={energy}
                  onChange={(e) => setEnergy(Number(e.target.value))}
                  className="w-full accent-[#38BDF8]"
                />
              </div>
              <input
                type="text"
                value={moodNote}
                onChange={(e) => setMoodNote(e.target.value)}
                placeholder="Optional one-line note..."
                className="oe-input px-3.5 py-2 text-sm"
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <button type="submit" className="oe-btn-ink px-5 py-2.5 text-sm cursor-pointer">
                {t.wellbeingSaveBtn}
              </button>
              <span className="text-xs font-mono text-[var(--oe-muted)] tabular-nums">
                {moods.length} check-in(s) logged
              </span>
            </div>

            {/* Recent Mood History */}
            <div className="pt-3 border-t border-[var(--oe-line)] space-y-2 max-h-40 overflow-y-auto">
              {moods.slice(0, 4).map((mc) => (
                <div key={mc.id} className="flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <span className="font-display font-bold mr-2">{mc.mood}</span>
                    <span className="text-[var(--oe-muted)] truncate">{mc.note}</span>
                  </div>
                  <span className="font-mono text-[var(--oe-muted)] shrink-0 tabular-nums">
                    E{mc.energy}/5 · {mc.timestamp}
                  </span>
                </div>
              ))}
            </div>
          </form>
          </div>
        </ScrollReveal3D>

        {/* Interactive 1-Minute Breathing Reset */}
        <ScrollReveal3D direction="right" delayMs={55} distancePx={68} className="lg:col-span-5">
          <div className="h-full oe-win-static">
          <div className="oe-win-bar deep">
            <span className="inline-flex items-center gap-1.5">
              <Wind className="w-3.5 h-3.5" />
              1-Minute Breathing Reset
            </span>
          </div>
          <div className="p-6 flex flex-col items-center text-center justify-between gap-5 min-h-[340px]">
            <p className="text-xs text-[var(--oe-muted)]">
              4s Inhale · 4s Hold · 6s Soft Exhale
            </p>

            <button
              type="button"
              onClick={() => {
                setBreathCompletedMsg(false);
                setBreathingActive((v) => !v);
              }}
              className="relative w-44 h-44 rounded-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0284C7] to-[#6366F1] text-white border-4 border-[#38BDF8] shadow-[0_0_44px_rgba(56,189,248,0.35)] transition-transform duration-700 cursor-pointer"
              style={{ transform: `scale(${orbScale})` }}
            >
              <span className="font-mono text-2xl font-bold tabular-nums">
                {breathSecLeft}s
              </span>
              <span className="text-xs font-display font-bold px-3 mt-1">
                {breathCue}
              </span>
            </button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setBreathCompletedMsg(false);
                  setBreathingActive((v) => !v);
                }}
                className="oe-btn-sun px-5 py-2 text-xs cursor-pointer"
              >
                {breathingActive ? 'Pause' : 'Start Reset'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setBreathingActive(false);
                  setBreathSecLeft(60);
                }}
                className="oe-btn-ink px-4 py-2 rounded-full text-xs cursor-pointer"
              >
                Reset
              </button>
            </div>

            {breathCompletedMsg && (
              <p className="text-xs font-semibold text-[var(--oe-cyan)]">
                Nice pause. Take a sip of water before your next step.
              </p>
            )}
          </div>
          </div>
        </ScrollReveal3D>
      </div>

      {/* Private PIN-Protected Study Journal + Burnout Care Note */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ScrollReveal3D direction="down" delayMs={40} distancePx={64} className="lg:col-span-8">
          <div className="h-full oe-win-static">
          <div className="oe-win-bar justify-between">
            <span>Private Study Journal</span>
            <button
              type="button"
              onClick={() => {
                const nextLocked = !journalLocked;
                onToggleJournalLock(nextLocked);
                if (nextLocked) setUnlockedThisSession(false);
              }}
              className="inline-flex items-center gap-1 text-[11px] underline cursor-pointer"
            >
              {journalLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              <span>{journalLocked ? 'Lock Active' : 'Enable PIN Lock'}</span>
            </button>
          </div>

          {!unlockedThisSession ? (
            <form onSubmit={handleUnlockJournal} className="p-8 text-center space-y-4 max-w-sm mx-auto">
              <Lock className="w-8 h-8 mx-auto text-[var(--oe-cyan)]" />
              <h3 className="font-display text-lg font-bold text-[var(--oe-ink)]">Journal is Locked</h3>
              <p className="text-xs text-[var(--oe-muted)]">
                Enter your local privacy PIN to read or write entries (default: {journalPin}).
              </p>
              <input
                type="password"
                value={pinAttempt}
                onChange={(e) => setPinAttempt(e.target.value)}
                placeholder="Enter PIN"
                className="oe-input w-full px-3.5 py-2 text-center font-mono"
              />
              {pinError && <p className="text-xs text-rose-500">{pinError}</p>}
              <button type="submit" className="oe-btn-ink px-6 py-2 text-xs cursor-pointer">
                Unlock Journal
              </button>
            </form>
          ) : (
            <div className="p-5 sm:p-6 space-y-5">
              {/* Prompts */}
              <div className="flex flex-wrap gap-2">
                {GENTLE_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setActivePrompt(p)}
                    className={`text-left text-xs px-3 py-1.5 rounded-full border transition-colors cursor-pointer ${
                      activePrompt === p
                        ? 'bg-[var(--oe-cyan)]/20 text-[var(--oe-ink)] border-[var(--oe-cyan)] font-semibold'
                        : 'border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-muted)] hover:border-[var(--oe-cyan)]'
                    }`}
                  >
                    <Sparkles className="w-3 h-3 inline mr-1 text-[var(--oe-cyan)]" />
                    {p}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSaveJournal} className="space-y-3">
                <input
                  type="text"
                  value={journalTitle}
                  onChange={(e) => setJournalTitle(e.target.value)}
                  placeholder="Entry title (optional)"
                  className="oe-input w-full px-3.5 py-2 text-sm font-display font-semibold"
                />
                <textarea
                  rows={3}
                  value={journalText}
                  onChange={(e) => setJournalText(e.target.value)}
                  placeholder={activePrompt}
                  className="oe-input w-full px-3.5 py-2.5 text-sm resize-y"
                />
                <button type="submit" className="oe-btn-sun px-5 py-2 text-xs cursor-pointer">
                  Save Private Entry
                </button>
              </form>

              <div className="pt-3 border-t border-[var(--oe-line)] space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--oe-muted)]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search past reflections..."
                    className="oe-input w-full pl-9 pr-3 py-2 text-xs"
                  />
                </div>

                <div className="space-y-2.5 max-h-56 overflow-y-auto">
                  {filteredJournal.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-xl border border-[var(--oe-line)] p-3.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-display font-bold text-sm">{entry.title}</p>
                        <span className="text-[11px] font-mono text-[var(--oe-muted)]">
                          {entry.moodTag} · {entry.createdAt}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-[var(--oe-muted)] leading-relaxed">
                        {entry.content}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
          </div>
        </ScrollReveal3D>

        {/* Burnout Awareness & Real Support Card */}
        <ScrollReveal3D direction="up" delayMs={80} distancePx={64} className="lg:col-span-4">
          <div className="h-full oe-win-static">
          <div className="oe-win-bar moss">
            <span className="inline-flex items-center gap-1.5">
              <HeartHandshake className="w-3.5 h-3.5" />
              Burnout & Care Note
            </span>
          </div>
          <div className="p-5 sm:p-6 space-y-4 text-sm text-[var(--oe-muted)] leading-relaxed">
            <p className="font-display font-bold text-base text-[var(--oe-ink)]">
              You don’t have to sort it all today.
            </p>
            <p>
              Notice early signs of study burnout: persistent exhaustion, dread opening familiar notes, or studying twice as long while retaining half as much.
            </p>
            <div className="rounded-xl border border-[var(--oe-line)] p-3.5 space-y-1.5 text-xs">
              <p className="font-display font-bold text-[var(--oe-ink)]">
                If things feel heavier than study stress:
              </p>
              <p>• Talk with a trusted teacher, school counsellor, or parent.</p>
              <p>• Step away from timers for the evening and prioritize sleep.</p>
              <p>• In emergencies, contact local crisis or medical services right away.</p>
            </div>
          </div>
          </div>
        </ScrollReveal3D>
      </div>
    </div>
  );
};
