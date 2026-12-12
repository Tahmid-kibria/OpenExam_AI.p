import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ClipboardList,
  Layers,
  Plus,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { getTranslations } from '../data/languages';
import type { FlashcardItem, UILanguage } from '../types/workspace';
import { ScrollReveal3D } from './ScrollReveal3D';

interface StudentPowerToolsProps {
  language: UILanguage;
  targetGpa?: number;
}

interface SubjectMarkRow {
  id: string;
  subject: string;
  mark: number;
  isOptional4th: boolean;
}

interface HallCheckItem {
  id: string;
  label: string;
  checked: boolean;
}

function loadJson<T>(k: string, fb: T): T {
  try {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : fb;
  } catch {
    return fb;
  }
}

function markToGp(mark: number): { letter: string; gp: number } {
  if (mark >= 80) return { letter: 'A+', gp: 5.0 };
  if (mark >= 70) return { letter: 'A', gp: 4.0 };
  if (mark >= 60) return { letter: 'A-', gp: 3.5 };
  if (mark >= 50) return { letter: 'B', gp: 3.0 };
  if (mark >= 40) return { letter: 'C', gp: 2.0 };
  if (mark >= 33) return { letter: 'D', gp: 1.0 };
  return { letter: 'F', gp: 0.0 };
}

const INITIAL_FLASHCARDS: FlashcardItem[] = [
  {
    id: 'fc-1',
    subject: 'Physics (পদার্থবিজ্ঞান)',
    front: 'Newton Second Law & Momentum Rate Formula?',
    back: 'F = ma = (mv - mu) / t. SI Unit: Newton (N).',
    mastered: false,
  },
  {
    id: 'fc-2',
    subject: 'Chemistry (রসায়ন)',
    front: 'Avogadro Number (1 Mole particles)?',
    back: '6.022 × 10²³ molecules / atoms / ions.',
    mastered: true,
  },
  {
    id: 'fc-3',
    subject: 'General Math (গণিত)',
    front: 'sin²θ + cos²θ = ? এবং sec²θ - tan²θ = ?',
    back: 'Both equal 1 (for acute angle θ).',
    mastered: false,
  },
];

const INITIAL_SUBJECT_MARKS: SubjectMarkRow[] = [
  { id: 'sm-1', subject: 'Bangla (1st + 2nd)', mark: 82, isOptional4th: false },
  { id: 'sm-2', subject: 'English (1st + 2nd)', mark: 80, isOptional4th: false },
  { id: 'sm-3', subject: 'General Math', mark: 88, isOptional4th: false },
  { id: 'sm-4', subject: 'Physics', mark: 85, isOptional4th: false },
  { id: 'sm-5', subject: 'Chemistry', mark: 76, isOptional4th: false },
  { id: 'sm-6', subject: 'Higher Math (4th Sub)', mark: 84, isOptional4th: true },
];

const INITIAL_CHECKLIST: HallCheckItem[] = [
  { id: 'hc-1', label: 'Admit Card & Registration Card inside clear file', checked: true },
  { id: 'hc-2', label: '2–3 tested smooth Black Ballpoint Pens + Pencil & Scale', checked: true },
  { id: 'hc-3', label: 'Approved Non-Programmable Scientific Calculator', checked: false },
  { id: 'hc-4', label: 'Rapid Formula Sheet & Theorem Quick Recap', checked: false },
  { id: 'hc-5', label: 'Water bottle & Wrist Watch (non-smart)', checked: false },
];

export const StudentPowerTools: React.FC<StudentPowerToolsProps> = ({
  language,
  targetGpa = 5.0,
}) => {
  const t = getTranslations(language);
  const [tab, setTab] = useState<'flashcards' | 'gpa' | 'checklist'>('flashcards');

  // Flashcards state
  const [cards, setCards] = useState<FlashcardItem[]>(() =>
    loadJson('ox-student-flashcards-v1', INITIAL_FLASHCARDS)
  );
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [newSubj, setNewSubj] = useState('Physics');
  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');

  // GPA Calculator state
  const [marks, setMarks] = useState<SubjectMarkRow[]>(() =>
    loadJson('ox-student-gpa-v1', INITIAL_SUBJECT_MARKS)
  );

  // Hall Checklist state
  const [checklist, setChecklist] = useState<HallCheckItem[]>(() =>
    loadJson('ox-student-hallcheck-v1', INITIAL_CHECKLIST)
  );
  const [newCheck, setNewCheck] = useState('');

  useEffect(() => localStorage.setItem('ox-student-flashcards-v1', JSON.stringify(cards)), [cards]);
  useEffect(() => localStorage.setItem('ox-student-gpa-v1', JSON.stringify(marks)), [marks]);
  useEffect(() => localStorage.setItem('ox-student-hallcheck-v1', JSON.stringify(checklist)), [checklist]);

  const currentCard = cards[cardIdx % Math.max(1, cards.length)];
  const masteredCount = cards.filter((c) => c.mastered).length;

  const gpaStats = useMemo(() => {
    const core = marks.filter((m) => !m.isOptional4th);
    const opt = marks.find((m) => m.isOptional4th);
    const anyFail = core.some((m) => markToGp(m.mark).gp === 0);
    if (anyFail || core.length === 0) {
      return { gpa: 0, failCount: core.filter((m) => markToGp(m.mark).gp === 0).length };
    }
    const coreSum = core.reduce((s, m) => s + markToGp(m.mark).gp, 0);
    const bonus = opt ? Math.max(0, markToGp(opt.mark).gp - 2.0) : 0;
    const rawGpa = Math.min(5.0, (coreSum + bonus) / core.length);
    return { gpa: Number(rawGpa.toFixed(2)), failCount: 0 };
  }, [marks]);

  const checkPct = Math.round(
    (checklist.filter((c) => c.checked).length / Math.max(1, checklist.length)) * 100
  );

  return (
    <ScrollReveal3D direction="up" distancePx={64}>
      <div className="oe-win-static p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--oe-line)] pb-4">
        <h3 className="font-display font-extrabold text-lg text-[var(--oe-ink)]">
          {t.studentToolsTitle}
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'flashcards' as const, label: t.tabFlashcards, icon: Layers },
            { id: 'gpa' as const, label: t.tabGpaCalc, icon: Award },
            { id: 'checklist' as const, label: t.tabExamChecklist, icon: ClipboardList },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`oe-nav-pill px-3.5 py-2 rounded-xl text-xs font-display font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                  tab === item.id
                    ? 'bg-[var(--oe-cyan)] text-white border-transparent'
                    : 'bg-[var(--oe-subcard)] border-[var(--oe-line)] text-[var(--oe-ink)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. SMART ACTIVE RECALL FLASHCARDS */}
      {tab === 'flashcards' && currentCard && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-[var(--oe-muted)]">
            <span>Mastered: {masteredCount}/{cards.length}</span>
            <span className="font-mono">Card {(cardIdx % cards.length) + 1} / {cards.length}</span>
          </div>

          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="w-full min-h-[160px] p-6 rounded-2xl border border-[var(--oe-cyan)]/40 bg-gradient-to-br from-[#0284C7]/10 via-[#7C3AED]/10 to-transparent text-center flex flex-col items-center justify-center gap-2 cursor-pointer transition-transform active:scale-[0.985]"
          >
            <span className="text-[11px] font-display font-bold uppercase tracking-wider text-[var(--oe-cyan)]">
              {currentCard.subject} · {flipped ? 'Answer' : 'Prompt (Tap to Flip)'}
            </span>
            <p className="font-display font-extrabold text-lg sm:text-xl text-[var(--oe-ink)]">
              {flipped ? currentCard.back : currentCard.front}
            </p>
            <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--oe-muted)]">
              <RotateCw className="w-3 h-3" /> Tap card to flip
            </span>
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setCards((p) => p.map((c) => (c.id === currentCard.id ? { ...c, mastered: !c.mastered } : c)));
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  currentCard.mastered
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[var(--oe-subcard)] border border-[var(--oe-line)] text-[var(--oe-ink)]'
                }`}
              >
                {currentCard.mastered ? 'Mastered ✓' : 'Mark Mastered'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setFlipped(false);
                  setCardIdx((i) => (i + 1) % cards.length);
                }}
                className="oe-btn-sun px-4 py-2 text-xs cursor-pointer"
              >
                Next Card
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs pt-2 border-t border-[var(--oe-line)]">
            <input placeholder="Subject" value={newSubj} onChange={(e) => setNewSubj(e.target.value)} className="oe-input sm:col-span-3 px-3 py-2" />
            <input placeholder="Question / Formula prompt" value={newFront} onChange={(e) => setNewFront(e.target.value)} className="oe-input sm:col-span-4 px-3 py-2" />
            <input placeholder="Answer / Definition" value={newBack} onChange={(e) => setNewBack(e.target.value)} className="oe-input sm:col-span-3 px-3 py-2" />
            <button
              type="button"
              onClick={() => {
                if (!newFront.trim() || !newBack.trim()) return;
                setCards((p) => [{ id: `fc-${Date.now()}`, subject: newSubj, front: newFront.trim(), back: newBack.trim(), mastered: false }, ...p]);
                setNewFront('');
                setNewBack('');
                setCardIdx(0);
              }}
              className="oe-btn-ink sm:col-span-2 py-2 text-xs cursor-pointer inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
        </div>
      )}

      {/* 2. LIVE NCTB GPA 5.00 CALCULATOR */}
      {tab === 'gpa' && (
        <div className="space-y-4">
          <div className="oe-subcard p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[var(--oe-muted)]">Calculated Board GPA (with 4th Subject Bonus)</p>
              <p className="font-display font-extrabold text-3xl tabular-nums text-[var(--oe-cyan)]">
                GPA {gpaStats.gpa.toFixed(2)} / 5.00
              </p>
            </div>
            <div className="text-right text-xs">
              <p className="font-bold text-[var(--oe-ink)]">Target: GPA {targetGpa.toFixed(2)}</p>
              <p className={gpaStats.gpa >= targetGpa ? 'text-emerald-500 font-bold' : 'text-amber-500 font-bold'}>
                {gpaStats.failCount > 0
                  ? `${gpaStats.failCount} subject(s) below 33%`
                  : gpaStats.gpa >= targetGpa
                    ? 'Target GPA Achieved!'
                    : `Need +${(targetGpa - gpaStats.gpa).toFixed(2)} GP more`}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {marks.map((row) => {
              const g = markToGp(row.mark);
              return (
                <div key={row.id} className="oe-subcard p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-[var(--oe-ink)] truncate">{row.subject}</p>
                    <p className="text-[11px] font-mono text-[var(--oe-cyan)]">
                      {g.letter} · GP {g.gp.toFixed(2)} {row.isOptional4th ? '· 4th Bonus' : ''}
                    </p>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={row.mark}
                    onChange={(e) =>
                      setMarks((p) =>
                        p.map((x) =>
                          x.id === row.id
                            ? { ...x, mark: Math.min(100, Math.max(0, Number(e.target.value) || 0)) }
                            : x
                        )
                      )
                    }
                    className="oe-input w-20 px-2.5 py-1.5 text-center font-mono font-bold"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. EXAM-DAY HALL READINESS CHECKLIST */}
      {tab === 'checklist' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[var(--oe-muted)]">Hall Bag & Mind Readiness</span>
            <span className="font-mono font-bold text-emerald-500">{checkPct}% Ready</span>
          </div>
          <div className="h-2 rounded-full bg-slate-500/20 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#0284C7] to-emerald-500 transition-all"
              style={{ width: `${checkPct}%` }}
            />
          </div>

          <div className="space-y-2 text-xs">
            {checklist.map((item) => (
              <div key={item.id} className="oe-subcard p-3 flex items-center justify-between gap-2">
                <label className="flex items-center gap-2.5 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={() =>
                      setChecklist((p) => p.map((x) => (x.id === item.id ? { ...x, checked: !x.checked } : x)))
                    }
                    className="w-4 h-4 accent-[#0284C7]"
                  />
                  <span className={item.checked ? 'line-through text-[var(--oe-muted)]' : 'font-semibold text-[var(--oe-ink)]'}>
                    {item.label}
                  </span>
                </label>
                <button
                  type="button"
                  aria-label="Remove checklist item"
                  onClick={() => setChecklist((p) => p.filter((x) => x.id !== item.id))}
                  className="p-1 text-rose-500 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex gap-2 text-xs">
            <input
              placeholder="Add personal exam hall item (e.g. Geometry Box)..."
              value={newCheck}
              onChange={(e) => setNewCheck(e.target.value)}
              className="oe-input flex-1 px-3 py-2"
            />
            <button
              type="button"
              onClick={() => {
                if (!newCheck.trim()) return;
                setChecklist((p) => [...p, { id: `hc-${Date.now()}`, label: newCheck.trim(), checked: false }]);
                setNewCheck('');
              }}
              className="oe-btn-sun px-4 py-2 cursor-pointer"
            >
              Add Item
            </button>
          </div>
        </div>
      )}
      </div>
    </ScrollReveal3D>
  );
};
