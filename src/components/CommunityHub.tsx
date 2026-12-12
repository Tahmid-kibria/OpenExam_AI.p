import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  Plus,
  Send,
  Trophy,
  Users,
} from 'lucide-react';
import { getTranslations } from '../data/languages';
import { ScrollReveal3D } from './ScrollReveal3D';
import { ScrollTextReveal } from './ScrollTextReveal';
import type { AchievementBadge, StudyRoom, UILanguage } from '../types/workspace';

interface CommunityHubProps {
  language: UILanguage;
  rooms: StudyRoom[];
  achievements: AchievementBadge[];
  studentName: string;
  onCreateRoom: (name: string, subject: string) => void;
  onToggleRoomReady: (roomId: string) => void;
  onSendRoomMessage: (roomId: string, sender: string, text: string) => void;
}

const HACK_TRACKS = [
  {
    num: '01',
    title: 'AI in Education',
    bullets: [
      'A study buddy that explains concepts at your board level',
      'Faster paper checking & ক/খ/গ/ঘ mistake diagnostics',
      'Personalized revision from uploaded class notes',
    ],
  },
  {
    num: '02',
    title: 'Accessible Education',
    bullets: [
      'Bilingual Bangla + English voice-to-text & read aloud',
      'High contrast & text scaling for every device size',
      'Offline-ready NCTB practice on low-bandwidth connections',
    ],
  },
  {
    num: '03',
    title: 'Wellbeing & Productivity',
    bullets: [
      'Flexible daily blocks that bend around real energy levels',
      'Gentle mood check-ins & 1-minute breathing resets',
      'Focus Shield distraction blocker without toxic streak guilt',
    ],
  },
];

export const CommunityHub: React.FC<CommunityHubProps> = ({
  language,
  rooms,
  achievements,
  studentName,
  onCreateRoom,
  onToggleRoomReady,
  onSendRoomMessage,
}) => {
  const t = getTranslations(language);
  const [activeRoomId, setActiveRoomId] = useState(rooms[0]?.id || '');
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomSubject, setNewRoomSubject] = useState('Physics (পদার্থবিজ্ঞান)');
  const [chatText, setChatText] = useState('');
  const [hackProjectTitle, setHackProjectTitle] = useState('OpenExam AI — Bilingual SSC Companion');
  const [selectedTrack, setSelectedTrack] = useState('01 AI in Education');
  const [submittedHack, setSubmittedHack] = useState(false);

  const activeRoom = rooms.find((r) => r.id === activeRoomId) || rooms[0];

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) return;
    onCreateRoom(newRoomName.trim(), newRoomSubject);
    setNewRoomName('');
  };

  const handleChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !chatText.trim()) return;
    onSendRoomMessage(activeRoom.id, studentName || 'Student', chatText.trim());
    setChatText('');
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <ScrollReveal3D direction="left" distancePx={56}>
        <div>
          <ScrollTextReveal
            as="p"
            text={t.communityEyebrow}
            direction="left"
            staggerMs={26}
            className="font-display text-xs font-semibold tracking-[0.2em] uppercase text-[var(--oe-cyan)]"
          />
          <ScrollTextReveal
            as="h1"
            text={t.communityTitle}
            direction="split"
            staggerMs={40}
            className="mt-1 font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-[var(--oe-ink)]"
          />
        </div>
      </ScrollReveal3D>

      {/* Live Peer Study Rooms */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ScrollReveal3D direction="left" distancePx={68} className="lg:col-span-5">
          <div className="h-full oe-win-static">
          <div className="oe-win-bar">
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              {t.navCommunity} ({rooms.length})
            </span>
          </div>
          <div className="p-5 space-y-4">
            <form onSubmit={handleCreate} className="space-y-2.5">
              <input
                type="text"
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                placeholder="New sprint room name..."
                className="oe-input w-full px-3 py-2 text-sm"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newRoomSubject}
                  onChange={(e) => setNewRoomSubject(e.target.value)}
                  className="oe-input flex-1 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="oe-btn-sun px-4 py-2 text-xs inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create</span>
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {rooms.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => setActiveRoomId(room.id)}
                  className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                    activeRoom?.id === room.id
                      ? 'bg-[var(--oe-cyan)]/15 text-[var(--oe-ink)] border-[var(--oe-cyan)]'
                      : 'border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-display font-bold text-sm text-[var(--oe-ink)]">{room.name}</p>
                    <span className="font-mono text-xs tabular-nums text-[var(--oe-cyan)] font-bold">
                      {room.focusMinutesLeft}m
                    </span>
                  </div>
                  <p className="text-xs text-[var(--oe-muted)] mt-0.5">
                    {room.subject} · Host: {room.host} · {room.membersCount} active
                  </p>
                </button>
              ))}
            </div>
          </div>
          </div>
        </ScrollReveal3D>

        {/* Active Room Lounge */}
        {activeRoom && (
          <ScrollReveal3D direction="right" delayMs={55} distancePx={68} className="lg:col-span-7">
            <div className="h-full oe-win-static flex flex-col justify-between">
            <div>
              <div className="oe-win-bar moss justify-between">
                <span>{activeRoom.name}</span>
                <button
                  type="button"
                  onClick={() => onToggleRoomReady(activeRoom.id)}
                  className={`px-3 py-0.5 rounded-full text-[11px] font-bold cursor-pointer ${
                    activeRoom.isReady
                      ? 'bg-[var(--oe-cyan)] text-white'
                      : 'bg-[var(--oe-surface)] text-[var(--oe-ink)] border border-[var(--oe-line)]'
                  }`}
                >
                  {activeRoom.isReady ? 'Ready for Sprint' : 'Mark Ready'}
                </button>
              </div>

              <div className="p-5 space-y-3 max-h-64 overflow-y-auto">
                {activeRoom.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className="rounded-xl border border-[var(--oe-line)] p-3 text-sm"
                  >
                    <div className="flex items-center justify-between text-xs text-[var(--oe-muted)]">
                      <span className="font-display font-bold text-[var(--oe-ink)]">
                        {msg.sender}
                      </span>
                      <span className="font-mono tabular-nums">{msg.time}</span>
                    </div>
                    <p className="mt-1">{msg.text}</p>
                  </div>
                ))}
              </div>
            </div>

            <form
              onSubmit={handleChat}
              className="p-4 border-t border-[var(--oe-line)] flex items-center gap-2"
            >
              <MessageSquare className="w-4 h-4 text-[var(--oe-muted)] shrink-0" />
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Share what chapter you're tackling in this sprint..."
                className="oe-input flex-1 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="oe-btn-ink px-4 py-2 text-xs inline-flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>
            </div>
          </ScrollReveal3D>
        )}
      </div>

      {/* Student Innovation Tracks & Project Showcase */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="font-display text-xs font-semibold tracking-[0.2em] uppercase text-[var(--oe-cyan)]">
              Student Innovation Tracks
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--oe-ink)]">
              Pick the student problem you care about.
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {HACK_TRACKS.map((trk, idx) => (
            <ScrollReveal3D
              key={trk.num}
              direction={idx === 0 ? 'left' : idx === 1 ? 'down' : 'right'}
              delayMs={idx * 45}
              distancePx={64}
            >
              <div className="h-full oe-win-static p-5 space-y-3">
                <span className="font-display text-3xl font-extrabold text-[var(--oe-cyan)]">
                  {trk.num}
                </span>
                <h3 className="font-display text-xl font-extrabold text-[var(--oe-ink)]">{trk.title}</h3>
                <ul className="space-y-1.5 text-xs sm:text-sm text-[var(--oe-muted)]">
                  {trk.bullets.map((b) => (
                    <li key={b}>• {b}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => setSelectedTrack(`${trk.num} ${trk.title}`)}
                  className={`w-full py-2 rounded-full text-xs font-display font-bold border cursor-pointer ${
                    selectedTrack.startsWith(trk.num)
                      ? 'bg-[var(--oe-cyan)] text-white border-transparent'
                      : 'border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)]'
                  }`}
                >
                  {selectedTrack.startsWith(trk.num) ? 'Selected Track' : 'Build in This Track'}
                </button>
              </div>
            </ScrollReveal3D>
          ))}
        </div>

        <ScrollReveal3D direction="up" delayMs={40} distancePx={64}>
          <div className="oe-win-static p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 flex-1">
            <p className="text-xs font-mono text-[var(--oe-cyan)] font-semibold">
              Project Draft · {selectedTrack}
            </p>
            <input
              type="text"
              value={hackProjectTitle}
              onChange={(e) => {
                setHackProjectTitle(e.target.value);
                setSubmittedHack(false);
              }}
              className="oe-input w-full max-w-xl px-3.5 py-2 font-display font-bold text-sm"
            />
          </div>
          <button
            type="button"
            onClick={() => setSubmittedHack(true)}
            className="oe-btn-sun px-5 py-2.5 text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            {submittedHack ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Saved Draft for Review</span>
              </>
            ) : (
              <>
                <Trophy className="w-4 h-4" />
                <span>Lock Innovation Track Draft</span>
              </>
            )}
          </button>
          </div>
        </ScrollReveal3D>
      </div>

      {/* RSIC & Tahmid Kibria Official Portal Links */}
      <ScrollReveal3D direction="left" distancePx={64}>
        <div className="oe-win-static p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <p className="font-display text-xs font-semibold tracking-[0.2em] uppercase text-[var(--oe-cyan)]">
            Leadership & Innovation Hub
          </p>
          <h2 className="font-display text-2xl font-extrabold text-[var(--oe-ink)]">
            Rani Bilashmoni Science & Innovation Club (RSIC)
          </h2>
          <p className="text-sm text-[var(--oe-muted)] max-w-2xl">
            Led by RSIC Team Leader Tahmid Kibria. Visit our official club portal and founder portfolio for robotics, AI research, and student innovation updates.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 shrink-0">
          <a
            href="https://tahmid.html-5.me/"
            target="_blank"
            rel="noopener noreferrer"
            className="oe-btn-sun px-5 py-2.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>Tahmid Kibria</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href="https://rsic.my-board.org/"
            target="_blank"
            rel="noopener noreferrer"
            className="oe-btn-ink px-5 py-2.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>RSIC Portal</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
        </div>
      </ScrollReveal3D>

      {/* Achievements */}
      <div className="space-y-4">
        <h2 className="font-display text-2xl font-extrabold text-[var(--oe-ink)]">Milestones & Steady Habits</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {achievements.map((ach, idx) => (
            <ScrollReveal3D
              key={ach.id}
              direction={(['left', 'down', 'up', 'right'] as const)[idx % 4]}
              delayMs={idx * 45}
              distancePx={64}
            >
              <div
                className={`h-full oe-win-static p-4 space-y-2 ${
                  ach.unlocked ? 'border-[var(--oe-cyan)]/60' : 'opacity-80'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Trophy
                    className={`w-5 h-5 ${
                      ach.unlocked ? 'text-[var(--oe-cyan)] fill-[var(--oe-cyan)]/25' : 'text-[var(--oe-muted)]'
                    }`}
                  />
                  <span className="font-mono text-xs tabular-nums text-[var(--oe-ink)]">
                    {ach.progress}/{ach.target}
                  </span>
                </div>
                <p className="font-display font-bold text-sm text-[var(--oe-ink)]">{ach.title}</p>
                <p className="text-xs text-[var(--oe-muted)]">{ach.description}</p>
              </div>
            </ScrollReveal3D>
          ))}
        </div>
      </div>
    </div>
  );
};
