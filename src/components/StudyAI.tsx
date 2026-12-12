import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Brain,
  GraduationCap,
  ImagePlus,
  Mic,
  MicOff,
  PlayCircle,
  Send,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import { getLanguageMeta, getTranslations, LANGUAGES_20 } from '../data/languages';
import { YouTubeChapterPanel } from './YouTubeChapterPanel';
import { ScrollReveal3D } from './ScrollReveal3D';
import { ScrollTextReveal } from './ScrollTextReveal';
import type {
  ExamEvent,
  MistakeRecord,
  MoodLevel,
  SyllabusPlanSummary,
  UILanguage,
} from '../types/workspace';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imagePreview?: string;
  error?: boolean;
}

interface StudyAIProps {
  language: UILanguage;
  classLevel: string;
  latestMood: MoodLevel;
  exams: ExamEvent[];
  mistakes: MistakeRecord[];
  syllabusSummary?: SyllabusPlanSummary | null;
  onOpenAgent?: () => void;
}

const TEACHER_PRESETS = [
  {
    label: 'Teach Physics step-by-step like a Sir',
    prompt: 'Act like my classroom Physics teacher. Teach me Newton’s Laws & Momentum from scratch with simple daily-life examples, formulas, and ask me 1 quick check question at the end.',
  },
  {
    label: 'Teach Math problem method',
    prompt: 'Teach me Trigonometry identities and Logarithm shortcuts step-by-step like a classroom teacher, highlighting where students make calculation slips.',
  },
  {
    label: 'Pre-Exam Question Suggestions',
    prompt: 'Based on my upcoming exam & open mistakes, give me 4 high-probability board/school creative & MCQ suggestions with key points to memorize.',
  },
  {
    label: 'সৃজনশীল (ক/খ/গ/ঘ) লেখার কৌশল',
    prompt: 'বাংলা ও বিজ্ঞানের সৃজনশীল প্রশ্নের ক, খ, গ, ঘ অংশে কীভাবে ১০/১০ পূর্ণ নম্বর পাওয়া যায় উদাহরণসহ শিক্ষক হিসেবে বুঝিয়ে দিন।',
  },
];

export const StudyAI: React.FC<StudyAIProps> = ({
  language,
  classLevel,
  latestMood,
  exams,
  mistakes,
  syllabusSummary,
  onOpenAgent,
}) => {
  const langMeta = getLanguageMeta(language);
  const t = getTranslations(language);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-ai',
      role: 'assistant',
      text: `Hello! I am your OpenExam AI Classroom Teacher (${classLevel} · ${
        exams[0]?.subject || 'General Study'
      }). I track ${mistakes.filter((m) => m.status === 'open').length} open mistake(s) and reply in ${langMeta.nativeName}. Ask me to teach Physics/Math/Chemistry step-by-step, start an Oral Viva drill, or snap a question/khata photo!`,
    },
  ]);

  const [prompt, setPrompt] = useState('');
  const [subject, setSubject] = useState(exams[0]?.subject || 'Physics (পদার্থবিজ্ঞান)');
  const [mode, setMode] = useState<'explain' | 'solve' | 'mcq_only' | 'viva'>('explain');
  const [voiceLang, setVoiceLang] = useState<string>(langMeta.speechLang);
  const [listening, setListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showYouTube, setShowYouTube] = useState(false);
  const [ytChapterHint, setYtChapterHint] = useState<string | undefined>(undefined);

  useEffect(() => {
    setVoiceLang(langMeta.speechLang);
  }, [langMeta.speechLang]);

  const [attachedImage, setAttachedImage] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
    name: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      if (comma === -1) return;
      const base64 = result.slice(comma + 1);
      setAttachedImage({
        base64,
        mimeType: file.type || 'image/png',
        previewUrl: result,
        name: file.name,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleVoiceToggle = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };

    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) {
      setMessages((prev) => [
        ...prev,
        {
          id: `sys-${Date.now()}`,
          role: 'assistant',
          text: 'Speech recognition is not available in this browser. You can type or upload a photo anytime.',
        },
      ]);
      return;
    }

    const recognition = new Rec();
    recognition.lang = voiceLang;
    recognition.interimResults = false;
    setListening(true);

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setPrompt((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const handleReadAloud = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const hasBangla = /[\u0980-\u09FF]/.test(text);
    utter.lang = hasBangla ? 'bn-BD' : voiceLang;
    window.speechSynthesis.speak(utter);
  };

  const handleSend = async (customPrompt?: string) => {
    const textToSend = (customPrompt ?? prompt).trim();
    if (!textToSend && !attachedImage) return;
    if (loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: textToSend || `Analyze attached image: ${attachedImage?.name}`,
      imagePreview: attachedImage?.previewUrl,
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!customPrompt) setPrompt('');
    const currentImage = attachedImage;
    setAttachedImage(null);
    setLoading(true);

    try {
      const endpoint = currentImage ? '/api/ai/analyze-image' : '/api/ai/ask';
      const syllabusHint = syllabusSummary?.todayTargetSummary
        ? ` | Syllabus target: ${syllabusSummary.todayTargetSummary.slice(0, 100)}`
        : '';
      const payload = currentImage
        ? {
            imageBase64: currentImage.base64,
            mimeType: currentImage.mimeType,
            languageName: langMeta.name,
            prompt: textToSend || 'Extract and solve the question(s) in this image.',
          }
        : {
            question: textToSend,
            mode,
            subject,
            mood: latestMood,
            upcomingExam: exams[0] ? `${exams[0].title} (${exams[0].examDate})${syllabusHint}` : '',
            language: langMeta.name,
          };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.answer || 'No response returned.',
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text:
            err instanceof Error
              ? `${err.message} Check GEMINI_API_KEY in workspace secrets to enable live AI tutoring.`
              : 'Failed to reach AI endpoint.',
          error: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
      <ScrollReveal3D direction="left" distancePx={56}>
        <div>
          <ScrollTextReveal
            as="p"
            text={`${t.aiEyebrow} · ${langMeta.nativeName}`}
            direction="left"
            staggerMs={26}
            className="font-display text-xs font-bold tracking-[0.18em] uppercase text-[var(--oe-cyan)]"
          />
          <ScrollTextReveal
            as="h1"
            text={t.aiTitle}
            direction="split"
            staggerMs={40}
            className="mt-1 font-display font-extrabold text-2xl sm:text-4xl tracking-tight text-[var(--oe-ink)]"
          />
        </div>
      </ScrollReveal3D>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setYtChapterHint(syllabusSummary?.subjects?.[0]?.chapters?.[0] || undefined);
              setShowYouTube((v) => !v);
            }}
            className={`px-4 py-2.5 text-xs rounded-xl border font-display font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
              showYouTube
                ? 'bg-rose-600 text-white border-transparent'
                : 'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-200 hover:bg-rose-500 hover:text-white'
            }`}
          >
            <PlayCircle className="w-4 h-4" />
            <span>{showYouTube ? 'Hide YT Chapter Classes' : 'YT Best Class & Suggestions'}</span>
          </button>

          {onOpenAgent && (
            <button
              type="button"
              onClick={onOpenAgent}
              className="oe-btn-sun px-4 py-2.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>OpenExam AI v2.4</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setMode('viva');
              void handleSend(
                `Start a live Oral Viva session in ${langMeta.name} for ${subject} (${classLevel}). Ask me Viva Question #1 clearly and wait for my spoken or typed answer.`
              );
            }}
            className="oe-btn-coral px-4 py-2.5 text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{t.aiVivaBtn}</span>
          </button>
        </div>
      </div>

      {showYouTube && (
        <ScrollReveal3D direction="down" distancePx={60}>
          <YouTubeChapterPanel
            language={language}
            classLevel={classLevel}
            initialSubject={subject}
            initialChapter={ytChapterHint}
            syllabusSummary={syllabusSummary}
            exams={exams}
            compact
            onAskAiAboutChapter={(subj, chap) => {
              setSubject(subj);
              setShowYouTube(false);
              void handleSend(
                `Teach me Subject: ${subj}, Chapter: "${chap}" (${classLevel}) step-by-step in ${langMeta.name}, including key formulas and likely exam questions.`
              );
            }}
          />
        </ScrollReveal3D>
      )}

      {/* 3-Step Context Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            step: '01 · Spot Weaknesses',
            desc: `Tracks ${mistakes.filter((m) => m.status === 'open').length} open snag(s) across ${classLevel}`,
          },
          {
            step: '02 · Classroom Teaching',
            desc: `Explains ${subject} step-by-step tuned to your "${latestMood}" energy`,
          },
          {
            step: '03 · Voice & Photo Ready',
            desc: `Supports 20 global languages, voice dictation, and khata/question photos`,
          },
        ].map((item, idx) => (
          <ScrollReveal3D
            key={item.step}
            direction={idx === 0 ? 'left' : idx === 1 ? 'down' : 'right'}
            delayMs={idx * 45}
            distancePx={64}
          >
            <div className="oe-win-static p-4 h-full">
              <p className="font-display font-extrabold text-sm text-[var(--oe-cyan)]">{item.step}</p>
              <p className="text-xs text-[var(--oe-muted)] mt-1">{item.desc}</p>
            </div>
          </ScrollReveal3D>
        ))}
      </div>

      {/* Main Chat + Paper Upload Workspace */}
      <ScrollReveal3D direction="up" delayMs={80} distancePx={68}>
        <div className="oe-win-static">
        <div className="oe-win-bar justify-between flex-wrap gap-2">
          <span className="inline-flex items-center gap-1.5">
            <Brain className="w-3.5 h-3.5" />
            OpenExam AI Subject Teacher
          </span>
          <div className="flex flex-wrap items-center gap-2 text-[11px] w-full sm:w-auto">
            <select
              aria-label="Study AI Mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as 'explain' | 'solve' | 'mcq_only' | 'viva')}
              className="oe-input flex-1 sm:flex-none px-2.5 py-1.5 text-xs font-semibold"
            >
              <option value="explain">Classroom Teacher Mode</option>
              <option value="solve">Step-by-Step + ক/খ/গ/ঘ Traps</option>
              <option value="mcq_only">Quick Exam Check</option>
              <option value="viva">{t.aiVivaBtn}</option>
            </select>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              aria-label="Active subject context"
              className="oe-input w-full sm:w-44 px-2.5 py-1.5 text-xs font-semibold"
            />
          </div>
        </div>

        {/* Interactive Teacher Presets */}
        <div className="px-3.5 sm:px-5 pt-3 sm:pt-4 flex overflow-x-auto no-scrollbar sm:flex-wrap gap-2">
          {TEACHER_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => handleSend(preset.prompt)}
              className="text-xs px-3 py-1.5 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-surface-strong)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)] transition-colors cursor-pointer text-left inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <GraduationCap className="w-3.5 h-3.5 text-[var(--oe-cyan)] shrink-0" />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>

        {/* Messages Feed */}
        <div className="p-3.5 sm:p-5 space-y-4 max-h-[58dvh] sm:max-h-[430px] overflow-y-auto">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[92%] sm:max-w-[85%] rounded-2xl p-3.5 sm:p-4 text-[13px] sm:text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-gradient-to-br from-[#0284C7] to-[#6366F1] text-white border border-white/20'
                    : m.error
                      ? 'border border-amber-500/50 bg-amber-500/15 text-amber-900 dark:text-amber-100'
                      : 'border border-[var(--oe-line)] bg-[var(--oe-surface-strong)] text-[var(--oe-ink)]'
                }`}
              >
                {m.imagePreview && (
                  <img
                    src={m.imagePreview}
                    alt="Uploaded study question"
                    className="max-h-48 rounded-lg mb-2 object-contain"
                  />
                )}
                {m.error && (
                  <p className="text-xs font-bold flex items-center gap-1 mb-1 text-amber-600 dark:text-amber-300">
                    <AlertCircle className="w-3.5 h-3.5" />
                    AI Service Notice
                  </p>
                )}
                <p className="whitespace-pre-wrap">{m.text}</p>
                {m.role === 'assistant' && !m.error && (
                  <button
                    type="button"
                    onClick={() => handleReadAloud(m.text)}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--oe-cyan)] hover:underline cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Read Aloud</span>
                  </button>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="text-xs font-mono text-[var(--oe-muted)] flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
              <span>Preparing explanation in {langMeta.nativeName}...</span>
            </div>
          )}
        </div>

        {/* Input Composer */}
        <div className="p-4 sm:p-5 border-t border-[var(--oe-line)] space-y-3">
          {attachedImage && (
            <div className="inline-flex items-center gap-3 px-3 py-2 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-surface-strong)] text-xs text-[var(--oe-ink)]">
              <img
                src={attachedImage.previewUrl}
                alt="Selected preview"
                className="w-10 h-10 rounded object-cover"
              />
              <span className="font-mono max-w-[200px] truncate">{attachedImage.name}</span>
              <button
                type="button"
                aria-label="Remove attached image"
                onClick={() => setAttachedImage(null)}
                className="text-rose-500 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-end gap-2">
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={`Ask anything about Physics, Math, Chemistry, or attach a question photo (${langMeta.nativeName})...`}
              className="oe-input w-full sm:flex-1 px-3.5 py-2.5 text-base sm:text-sm resize-none sm:order-2"
            />

            <div className="flex items-center justify-between sm:justify-start gap-2 sm:order-1 shrink-0">
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload question paper or handwritten problem photo"
                  aria-label="Upload photo"
                  className="oe-input w-11 h-11 inline-flex items-center justify-center hover:border-[var(--oe-cyan)] shrink-0 cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4 text-[var(--oe-cyan)]" />
                </button>

                <select
                  aria-label="Voice recognition language"
                  value={voiceLang}
                  onChange={(e) => setVoiceLang(e.target.value)}
                  className="oe-input h-11 px-2.5 text-xs font-mono shrink-0"
                >
                  {LANGUAGES_20.map((l) => (
                    <option key={l.code} value={l.speechLang}>
                      {l.shortCode}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handleVoiceToggle}
                  aria-label="Speak question via voice input"
                  className={`w-11 h-11 rounded-xl border inline-flex items-center justify-center shrink-0 cursor-pointer ${
                    listening
                      ? 'bg-[#0284C7] text-white border-transparent'
                      : 'oe-input hover:border-[var(--oe-cyan)]'
                  }`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleSend()}
                disabled={loading}
                className="sm:hidden oe-btn-sun h-11 px-4 inline-flex items-center gap-1.5 text-xs shrink-0 disabled:opacity-60 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{t.aiAskBtn}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleSend()}
              disabled={loading}
              className="hidden sm:inline-flex sm:order-3 oe-btn-sun h-11 px-5 items-center gap-1.5 text-sm shrink-0 disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{t.aiAskBtn}</span>
            </button>
          </div>
        </div>
        </div>
      </ScrollReveal3D>
    </div>
  );
};
