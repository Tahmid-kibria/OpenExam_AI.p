import React, { useCallback, useEffect, useState } from 'react';
import { Award, Flame, RefreshCw, Target, Trophy, Users } from 'lucide-react';
import { getTranslations } from '../data/languages';
import { ScrollReveal3D } from './ScrollReveal3D';
import { ScrollTextReveal } from './ScrollTextReveal';
import type { LeaderboardEntry, UILanguage } from '../types/workspace';

interface LeaderboardHubProps {
  language: UILanguage;
  studentName: string;
  classLevel: string;
  schoolName: string;
  todayStudyMinutes: number;
  topicsDoneToday: number;
  accuracyPct: number;
  streakDays: number;
  onSyncComplete?: (rank: number) => void;
}

export const LeaderboardHub: React.FC<LeaderboardHubProps> = ({
  language,
  studentName,
  classLevel,
  schoolName,
  todayStudyMinutes,
  topicsDoneToday,
  accuracyPct,
  streakDays,
  onSyncComplete,
}) => {
  const t = getTranslations(language);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const myXp = todayStudyMinutes * 10 + topicsDoneToday * 45 + streakDays * 25;

  const fetchBoard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/leaderboard');
      const data = await res.json();
      if (Array.isArray(data.entries)) {
        setEntries(data.entries);
        const rankIdx = data.entries.findIndex((e: LeaderboardEntry) => e.id === 'local-user');
        if (rankIdx >= 0 && onSyncComplete) {
          onSyncComplete(rankIdx + 1);
        }
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, [onSyncComplete]);

  const handleSyncProgress = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch('/api/leaderboard/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'local-user',
          name: studentName || 'Student',
          classLevel,
          school: schoolName || 'OpenExam Academy',
          todayMinutes: todayStudyMinutes,
          weeklyMinutes: todayStudyMinutes * 4,
          streakDays,
          topicsDoneToday,
          accuracyPct,
          xp: myXp,
        }),
      });
      const data = await res.json();
      if (Array.isArray(data.entries)) {
        setEntries(data.entries);
        const rankIdx = data.entries.findIndex((e: LeaderboardEntry) => e.id === 'local-user');
        if (rankIdx >= 0 && onSyncComplete) {
          onSyncComplete(rankIdx + 1);
        }
      }
    } catch {
      // ignore
    } finally {
      setSyncing(false);
    }
  }, [studentName, classLevel, schoolName, todayStudyMinutes, streakDays, topicsDoneToday, accuracyPct, myXp, onSyncComplete]);

  useEffect(() => {
    void fetchBoard();
  }, [fetchBoard]);

  const myRank = Math.max(1, entries.findIndex((e) => e.id === 'local-user') + 1 || entries.length + 1);
  const aboveEntry = myRank > 1 ? entries[myRank - 2] : null;
  const xpGap = aboveEntry ? Math.max(10, aboveEntry.xp - myXp) : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <ScrollReveal3D direction="left" distancePx={56}>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <ScrollTextReveal
              as="p"
              text={t.leaderboardEyebrow}
              direction="left"
              staggerMs={26}
              className="font-display text-xs font-bold tracking-[0.18em] uppercase text-[var(--oe-cyan)]"
            />
            <ScrollTextReveal
              as="h1"
              text={t.leaderboardTitle}
              direction="split"
              staggerMs={40}
              className="mt-1 font-display font-extrabold text-2xl sm:text-4xl tracking-tight text-[var(--oe-ink)]"
            />
          </div>

          <button
            type="button"
            disabled={syncing}
            onClick={handleSyncProgress}
            className="oe-btn-sun px-5 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing...' : t.leaderboardSyncBtn}</span>
          </button>
        </div>
      </ScrollReveal3D>

      {/* Personal Rank Motivation Strip */}
      <ScrollReveal3D direction="right" distancePx={56} delayMs={40}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="oe-win-static p-4">
            <p className="text-[11px] uppercase tracking-wider text-[var(--oe-muted)]">{t.leaderboardRankLabel}</p>
            <p className="mt-1 font-display font-extrabold text-3xl text-[var(--oe-cyan)] tabular-nums">
              #{myRank}
            </p>
          </div>
          <div className="oe-win-static p-4">
            <p className="text-[11px] uppercase tracking-wider text-[var(--oe-muted)]">{t.leaderboardStudiedLabel}</p>
            <p className="mt-1 font-display font-extrabold text-3xl text-[var(--oe-ink)] tabular-nums">
              {todayStudyMinutes}m
            </p>
          </div>
          <div className="oe-win-static p-4">
            <p className="text-[11px] uppercase tracking-wider text-[var(--oe-muted)]">Verified XP</p>
            <p className="mt-1 font-display font-extrabold text-3xl text-[var(--oe-violet)] tabular-nums">
              {myXp}
            </p>
          </div>
          <div className="oe-win-static p-4">
            <p className="text-[11px] uppercase tracking-wider text-[var(--oe-muted)]">Next Rank Target</p>
            <p className="mt-1 font-display font-bold text-sm text-[var(--oe-coral)]">
              {aboveEntry
                ? `${xpGap} XP behind ${aboveEntry.name.split(' ')[0]}`
                : 'Leading the board!'}
            </p>
          </div>
        </div>
      </ScrollReveal3D>

      {/* Top 3 Podium Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {entries.slice(0, 3).map((entry, idx) => (
          <ScrollReveal3D
            key={entry.id}
            direction={idx === 0 ? 'left' : idx === 2 ? 'right' : 'down'}
            delayMs={idx * 65}
            distancePx={70}
          >
            <div
              className={`oe-win p-5 space-y-3 h-full ${
                idx === 0 ? 'border-amber-400/60' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-display font-extrabold text-lg text-[var(--oe-ink)]">
                  <Trophy
                    className={`w-5 h-5 ${
                      idx === 0 ? 'text-amber-400' : idx === 1 ? 'text-slate-400' : 'text-amber-700'
                    }`}
                  />
                  <span>Rank #{idx + 1}</span>
                </span>
                <span className="font-mono text-xs font-bold text-[var(--oe-cyan)] tabular-nums">
                  {entry.xp} XP
                </span>
              </div>
              <div>
                <h2 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
                  {entry.name}
                </h2>
                <p className="text-xs text-[var(--oe-muted)]">
                  {entry.classLevel} · {entry.school}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--oe-line)] text-center text-xs tabular-nums">
                <div>
                  <p className="text-[10px] text-[var(--oe-muted)]">Today</p>
                  <p className="font-mono font-bold text-[var(--oe-ink)]">{entry.todayMinutes}m</p>
                </div>
                <div>
                  <p className="text-[10px] text-[var(--oe-muted)]">Topics</p>
                  <p className="font-mono font-bold text-[var(--oe-ink)]">{entry.topicsDoneToday}</p>
                </div>
                <div>
                  <p className="text-[10px] text-[var(--oe-muted)]">Accuracy</p>
                  <p className="font-mono font-bold text-emerald-600 dark:text-emerald-300">
                    {entry.accuracyPct}%
                  </p>
                </div>
              </div>
            </div>
          </ScrollReveal3D>
        ))}
      </div>

      {/* Full Live Leaderboard Table */}
      <ScrollReveal3D direction="up" distancePx={56}>
      <div className="oe-win-static p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-display font-extrabold text-lg text-[var(--oe-ink)]">
            <Users className="w-5 h-5 text-[var(--oe-cyan)]" />
            <span>Class & Global Rankings</span>
          </div>
          <span className="text-xs text-[var(--oe-muted)]">
            {loading ? 'Loading...' : `${entries.length} active learners`}
          </span>
        </div>

        <div className="overflow-x-auto -mx-2 px-2 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--oe-line)] text-[var(--oe-muted)] uppercase tracking-wider">
                <th className="py-2.5 pr-3">Rank</th>
                <th className="py-2.5 pr-3">Student</th>
                <th className="py-2.5 pr-3">Today</th>
                <th className="py-2.5 pr-3">Weekly</th>
                <th className="py-2.5 pr-3">Topics</th>
                <th className="py-2.5 pr-3">Accuracy</th>
                <th className="py-2.5 pr-3">Streak</th>
                <th className="py-2.5 text-right">XP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--oe-line)]">
              {entries.map((entry, idx) => {
                const isSelf = entry.id === 'local-user';
                return (
                  <tr
                    key={entry.id}
                    className={isSelf ? 'bg-[#0284C7]/10 font-semibold' : ''}
                  >
                    <td className="py-3 pr-3 font-mono font-bold tabular-nums text-[var(--oe-cyan)]">
                      #{idx + 1}
                    </td>
                    <td className="py-3 pr-3">
                      <p className="font-display font-bold text-sm text-[var(--oe-ink)]">
                        {entry.name} {isSelf ? '(You)' : ''}
                      </p>
                      <p className="text-[11px] text-[var(--oe-muted)]">
                        {entry.classLevel} · {entry.school}
                      </p>
                    </td>
                    <td className="py-3 pr-3 font-mono tabular-nums text-[var(--oe-ink)]">
                      {entry.todayMinutes}m
                    </td>
                    <td className="py-3 pr-3 font-mono tabular-nums text-[var(--oe-muted)]">
                      {entry.weeklyMinutes}m
                    </td>
                    <td className="py-3 pr-3 font-mono tabular-nums text-[var(--oe-ink)]">
                      <span className="inline-flex items-center gap-1">
                        <Target className="w-3 h-3 text-[var(--oe-violet)]" />
                        {entry.topicsDoneToday}
                      </span>
                    </td>
                    <td className="py-3 pr-3 font-mono tabular-nums text-emerald-600 dark:text-emerald-300">
                      {entry.accuracyPct}%
                    </td>
                    <td className="py-3 pr-3 font-mono tabular-nums text-amber-600 dark:text-amber-300">
                      <span className="inline-flex items-center gap-1">
                        <Flame className="w-3 h-3" />
                        {entry.streakDays}d
                      </span>
                    </td>
                    <td className="py-3 text-right font-mono font-bold tabular-nums text-[var(--oe-ink)]">
                      <span className="inline-flex items-center gap-1">
                        <Award className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
                        {entry.xp}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      </ScrollReveal3D>
    </div>
  );
};
