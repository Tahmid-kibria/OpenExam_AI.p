import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Compass,
  ExternalLink,
  Flame,
  Globe,
  ImagePlus,
  Loader2,
  MapPin,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Play,
  PlayCircle,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { LOGO_ASSET_PATH } from '../types/loader';
import { GoogleAddressMap, GoogleMapsProvider } from './GoogleAddressMap';
import type { YouTubeClassVideo } from './YouTubeChapterPanel';
import { getLanguageMeta } from '../data/languages';
import type {
  AppSection,
  ExamEvent,
  HomeworkItem,
  MoodLevel,
  StudyAlarm,
  StudyTask,
  SyllabusPlanSummary,
  UILanguage,
  UserRole,
} from '../types/workspace';

export interface AgentToolAction {
  name: string;
  args: Record<string, unknown>;
}

export interface AgentMapLocation {
  lat: number;
  lng: number;
  cityName: string;
  countryName: string;
  regionLabel?: string;
  timezone?: string;
  streetAddress?: string;
  zoomMode: 'idle' | 'country' | 'city';
  zoom: number;
  label: string;
}

interface AgentMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imagePreview?: string;
  actions?: AgentToolAction[];
  actionLogs?: string[];
  videos?: YouTubeClassVideo[];
  mapLocations?: AgentMapLocation[];
  streaming?: boolean;
  error?: boolean;
}

interface OpenExamAgentDrawerProps {
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  hideLauncher?: boolean;
  activeSection?: AppSection;
  language: UILanguage;
  role: UserRole;
  studentName: string;
  classLevel: string;
  latestMood: MoodLevel;
  tasks: StudyTask[];
  exams: ExamEvent[];
  homework: HomeworkItem[];
  alarms: StudyAlarm[];
  syllabusSummary: SyllabusPlanSummary | null;
  onExecuteActions: (actions: AgentToolAction[]) => string[];
}

interface QuickCommand {
  label: string;
  prompt: string;
  icon: React.FC<{ className?: string }>;
  accent: string;
}

const STUDENT_QUICK_COMMANDS: QuickCommand[] = [
  {
    label: 'Plan Today’s Schedule',
    prompt: 'আজকের ক্যালেন্ডারে Physics ও Math পড়া সাজিয়ে দাও',
    icon: Calendar,
    accent: 'text-[#38BDF8]',
  },
  {
    label: 'Best YT Class',
    prompt: 'Physics গতি (Motion) অধ্যায়ের সেরা YouTube ক্লাস ও সাজেশন দাও',
    icon: PlayCircle,
    accent: 'text-rose-400',
  },
  {
    label: '3D Earth & Map',
    prompt: 'Dhaka University ও Gazipur ম্যাপে 3D Earth এবং Street Map দেখাও',
    icon: MapPin,
    accent: 'text-emerald-400',
  },
  {
    label: '6 AM Alarm',
    prompt: 'আগামীকাল সকাল ৬:০০ টায় Morning Study অ্যালার্ম সেট করো',
    icon: Sparkles,
    accent: 'text-amber-400',
  },
  {
    label: 'Exam Suggestions',
    prompt: 'আমার আসন্ন পরীক্ষার জন্য প্রি-এক্সাম সাজেশন ও নোট সেভ করো',
    icon: BookOpen,
    accent: 'text-violet-400',
  },
  {
    label: '25m Focus Mode',
    prompt: '২৫ মিনিটের Focus Timer চালু করো ও Distraction ব্লক করো',
    icon: Flame,
    accent: 'text-emerald-400',
  },
];

const TEACHER_QUICK_COMMANDS: QuickCommand[] = [
  {
    label: 'Add Lesson Plan',
    prompt: 'Add a lesson plan for Class 10 Physics Laws of Motion',
    icon: BookOpen,
    accent: 'text-[#38BDF8]',
  },
  {
    label: '3D Campus Map',
    prompt: 'Show Viqarunnisa Noon School Dhaka on 3D Earth & Street Map',
    icon: MapPin,
    accent: 'text-emerald-400',
  },
  {
    label: 'Record Fee Entry',
    prompt: 'Record fee payment for Rahat Islam, March Paid 1500 BDT',
    icon: Sparkles,
    accent: 'text-emerald-400',
  },
  {
    label: 'Khata Grader + Alert',
    prompt: 'Open Teacher Khata Grader and set a 5 PM khata check alarm',
    icon: Calendar,
    accent: 'text-amber-400',
  },
  {
    label: 'YT Lecture Finder',
    prompt: 'Find best SSC Physics Newton Laws lecture on YouTube',
    icon: PlayCircle,
    accent: 'text-rose-400',
  },
];

const ACTION_HUMAN_LABELS: Record<string, string> = {
  manage_calendar_task: 'Calendar Updated',
  manage_exam_countdown: 'Exam Countdown Synced',
  manage_homework: 'Homework Updated',
  manage_alarm: 'Alarm Configured',
  save_smart_note: 'Smart Note Saved',
  update_syllabus_plan: 'Syllabus Plan Saved',
  find_youtube_classes: 'YT Lectures Loaded',
  open_location_map: '3D Earth & Map Opened',
  wellbeing_and_focus_action: 'Focus & Shield Updated',
  manage_app_preferences: 'App Preferences Updated',
  teacher_workspace_action: 'Teacher Tool Updated',
  navigate_to_section: 'Workspace Opened',
};

export const OpenExamAgentDrawer: React.FC<OpenExamAgentDrawerProps> = ({
  isOpen,
  onOpen,
  onClose,
  hideLauncher = false,
  activeSection = 'overview',
  language,
  role,
  studentName,
  classLevel,
  latestMood,
  tasks,
  exams,
  homework,
  alarms,
  syllabusSummary,
  onExecuteActions,
}) => {
  const langMeta = getLanguageMeta(language);
  const [expanded, setExpanded] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [listening, setListening] = useState(false);
  const [playingVideoId, setPlayingVideoId] = useState<string | null>(null);
  const [attachedImage, setAttachedImage] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
    name: string;
  } | null>(null);

  const [messages, setMessages] = useState<AgentMessage[]>([
    {
      id: 'agent-welcome',
      role: 'assistant',
      text: `Hi ${studentName || 'there'}! I’m OpenExam AI v2.4 — your ultra-fast all-access workspace agent.\n\nSpeak or type in বাংলা, Banglish, or English: I can schedule tasks, set alarms, save notes & exam suggestions, embed YouTube classes, switch themes/languages, open 3D Earth & Street Maps (no Map API key needed), or jump anywhere in the app.`,
    },
  ]);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [isOpen, messages, loading]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      if (comma === -1) return;
      setAttachedImage({
        base64: result.slice(comma + 1),
        mimeType: file.type || 'image/png',
        previewUrl: result,
        name: file.name,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleVoiceInput = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) return;

    const rec = new Rec();
    rec.lang = langMeta.speechLang;
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) setInput((p) => (p ? `${p} ${transcript}` : transcript));
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const handleSpeak = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = /[\u0980-\u09FF]/.test(text) ? 'bn-BD' : langMeta.speechLang;
    window.speechSynthesis.speak(u);
  };

  const handleSend = async (customText?: string) => {
    const textToSend = (customText ?? input).trim();
    if (!textToSend && !attachedImage) return;
    if (loading) return;

    const currentImg = attachedImage;
    const userMsg: AgentMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: textToSend || `Photo attached: ${currentImg?.name}`,
      imagePreview: currentImg?.previewUrl,
    };

    const historySnapshot = messages
      .filter((m) => !m.error && m.id !== 'agent-welcome')
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    const streamId = `a-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      userMsg,
      {
        id: streamId,
        role: 'assistant',
        text: '',
        streaming: true,
      },
    ]);
    if (!customText) setInput('');
    setAttachedImage(null);
    setLoading(true);
    setStatusText('Connecting OpenExam AI v2.4...');

    const todayIso = new Date().toISOString().slice(0, 10);
    const tomorrowIso = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

    const requestBody = {
      message: textToSend,
      imageBase64: currentImg?.base64,
      mimeType: currentImg?.mimeType,
      history: historySnapshot,
      context: {
        role,
        activeSection,
        languageName: langMeta.name,
        studentName: studentName || 'Student',
        classLevel,
        todayIso,
        tomorrowIso,
        latestMood,
        tasksSummary: tasks
          .slice(0, 10)
          .map((t) => `[${t.scheduledDate} ${t.timeSlot}] ${t.subject}: ${t.title} (${t.status})`)
          .join(' | '),
        examsSummary: exams
          .slice(0, 6)
          .map((e) => `${e.subject} - ${e.title} on ${e.examDate}`)
          .join(' | '),
        homeworkSummary: homework
          .slice(0, 6)
          .map((h) => `${h.subject}: ${h.title} (due ${h.dueDate}, ${h.done ? 'done' : 'pending'})`)
          .join(' | '),
        alarmsSummary: alarms
          .slice(0, 6)
          .map((a) => `${a.time24} ${a.label} (${a.enabled ? 'ON' : 'OFF'})`)
          .join(' | '),
        syllabusSummaryText: syllabusSummary
          ? `${syllabusSummary.term}: ${syllabusSummary.todayTargetSummary}`
          : 'None',
      },
    };

    let gotDoneEvent = false;
    let receivedAnyChunk = false;

    try {
      const res = await fetch('/api/ai/agent/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !res.body || !contentType.includes('text/event-stream')) {
        let errMessage = `Request failed (${res.status})`;
        if (!contentType.includes('text/event-stream')) {
          try {
            const errJson = await res.json();
            if (errJson?.error) errMessage = String(errJson.error);
          } catch {
            // Fall through to fallback endpoint
          }
        }
        if (res.status >= 400 && res.status < 500) {
          throw new Error(errMessage);
        }
        throw new Error('SSE_FALLBACK');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const applyStreamEvent = (eventName: string, dataStr: string) => {
        if (!dataStr) return;
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(dataStr) as Record<string, unknown>;
        } catch {
          return;
        }

        if (eventName === 'status' && typeof parsed.text === 'string') {
          setStatusText(parsed.text);
        } else if (eventName === 'chunk' && typeof parsed.text === 'string') {
          receivedAnyChunk = true;
          const delta = parsed.text;
          setMessages((prev) =>
            prev.map((m) => (m.id === streamId ? { ...m, text: `${m.text}${delta}` } : m))
          );
        } else if (eventName === 'actions' && Array.isArray(parsed.actions)) {
          const batch = parsed.actions as AgentToolAction[];
          const logs = batch.length > 0 ? onExecuteActions(batch) : [];
          setMessages((prev) =>
            prev.map((m) =>
              m.id === streamId
                ? {
                    ...m,
                    actions: [...(m.actions || []), ...batch],
                    actionLogs: [...(m.actionLogs || []), ...logs],
                  }
                : m
            )
          );
        } else if (eventName === 'videos' && Array.isArray(parsed.videos)) {
          const vids = parsed.videos as YouTubeClassVideo[];
          setMessages((prev) =>
            prev.map((m) => (m.id === streamId ? { ...m, videos: vids } : m))
          );
          if (vids.length > 0) {
            setPlayingVideoId(vids[0].videoId);
          }
        } else if (eventName === 'maps' && Array.isArray(parsed.maps)) {
          const maps = parsed.maps as AgentMapLocation[];
          setMessages((prev) =>
            prev.map((m) => (m.id === streamId ? { ...m, mapLocations: maps } : m))
          );
        } else if (eventName === 'done') {
          gotDoneEvent = true;
          const finalReply = typeof parsed.reply === 'string' ? parsed.reply : '';
          const finalActions = Array.isArray(parsed.actions)
            ? (parsed.actions as AgentToolAction[])
            : [];
          const finalVideos = Array.isArray(parsed.videos)
            ? (parsed.videos as YouTubeClassVideo[])
            : [];
          const finalMaps = Array.isArray(parsed.maps)
            ? (parsed.maps as AgentMapLocation[])
            : [];
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id !== streamId) return m;
              const nextActions = m.actions && m.actions.length > 0 ? m.actions : finalActions;
              const nextLogs =
                m.actionLogs && m.actionLogs.length > 0
                  ? m.actionLogs
                  : finalActions.length > 0 && (!m.actions || m.actions.length === 0)
                    ? onExecuteActions(finalActions)
                    : m.actionLogs;
              return {
                ...m,
                text: m.text.trim() ? m.text : finalReply || 'Done!',
                actions: nextActions,
                actionLogs: nextLogs,
                videos: m.videos && m.videos.length > 0 ? m.videos : finalVideos,
                mapLocations:
                  m.mapLocations && m.mapLocations.length > 0 ? m.mapLocations : finalMaps,
                streaming: false,
              };
            })
          );
        } else if (eventName === 'error') {
          throw new Error(
            typeof parsed.error === 'string' ? parsed.error : 'OpenExam AI v2.4 stream error.'
          );
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let boundary = buffer.indexOf('\n\n');
        while (boundary !== -1) {
          const rawBlock = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          let evName = 'message';
          const dataLines: string[] = [];
          for (const line of rawBlock.split('\n')) {
            if (line.startsWith('event:')) {
              evName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trim());
            }
          }
          if (dataLines.length > 0) {
            applyStreamEvent(evName, dataLines.join('\n'));
          }
          boundary = buffer.indexOf('\n\n');
        }
      }

      if (!gotDoneEvent) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === streamId
              ? { ...m, text: m.text || 'Done!', streaming: false }
              : m
          )
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'SSE_FALLBACK' && !receivedAnyChunk) {
        try {
          const fallbackRes = await fetch('/api/ai/agent', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(requestBody),
          });
          const data = await fallbackRes.json();
          if (!fallbackRes.ok) {
            throw new Error(data.error || `Request failed (${fallbackRes.status})`);
          }
          const actions = Array.isArray(data.actions) ? (data.actions as AgentToolAction[]) : [];
          const videos = Array.isArray(data.videos) ? (data.videos as YouTubeClassVideo[]) : [];
          const maps = Array.isArray(data.maps) ? (data.maps as AgentMapLocation[]) : [];
          const appliedLogs = actions.length > 0 ? onExecuteActions(actions) : [];
          setMessages((prev) =>
            prev.map((m) =>
              m.id === streamId
                ? {
                    ...m,
                    text: data.reply || 'Done!',
                    actions,
                    actionLogs: appliedLogs,
                    videos,
                    mapLocations: maps,
                    streaming: false,
                  }
                : m
            )
          );
          if (videos.length > 0) {
            setPlayingVideoId(videos[0].videoId);
          }
          return;
        } catch (fallbackErr) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === streamId
                ? {
                    ...m,
                    text:
                      fallbackErr instanceof Error
                        ? fallbackErr.message
                        : 'OpenExam AI v2.4 could not connect right now.',
                    streaming: false,
                    error: true,
                  }
                : m
            )
          );
          return;
        }
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === streamId
            ? {
                ...m,
                text:
                  err instanceof Error
                    ? err.message
                    : 'OpenExam AI v2.4 could not connect right now.',
                streaming: false,
                error: true,
              }
            : m
        )
      );
    } finally {
      setLoading(false);
      setStatusText('');
    }
  };

  const quickCommands = role === 'teacher' ? TEACHER_QUICK_COMMANDS : STUDENT_QUICK_COMMANDS;
  const pendingTasksCount = tasks.filter((t) => t.status !== 'completed').length;
  const activeAlarmsCount = alarms.filter((a) => a.enabled).length;
  const nearestExam = exams[0];

  return (
    <>
      {/* Sleek Floating Launcher with Custom v2.4 Agent Logo */}
      {!isOpen && !hideLauncher && (
        <button
          type="button"
          onClick={onOpen}
          aria-label="Open OpenExam AI v2.4 Free Chat Agent"
          className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-3 sm:bottom-5 sm:right-5 z-40 group inline-flex items-center justify-center gap-2 w-12 h-12 sm:w-auto sm:h-auto sm:pl-2 sm:pr-4 sm:py-1.5 rounded-full bg-gradient-to-r from-[#0284C7] via-[#4F46E5] to-[#E11D48] text-white font-display font-extrabold text-xs sm:text-sm shadow-[0_10px_28px_rgba(2,132,199,0.45)] hover:shadow-[0_18px_46px_rgba(99,102,241,0.58)] hover:scale-[1.03] active:scale-[0.97] transition-all cursor-pointer border border-white/30"
        >
          <span className="relative w-10 h-10 sm:w-9 sm:h-9 rounded-full overflow-hidden ring-2 ring-white/50 bg-white flex items-center justify-center shrink-0">
            <img
              src={LOGO_ASSET_PATH}
              alt="OpenExam AI v2.4"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
            />
          </span>
          <span className="hidden sm:inline tracking-tight">OpenExam AI v2.4</span>
        </button>
      )}

      {/* Backdrop on Expanded Mode or Mobile Sheet */}
      {isOpen && (
        <div
          onClick={onClose}
          aria-hidden="true"
          className={`fixed inset-0 z-40 bg-slate-950/55 backdrop-blur-sm transition-opacity ${
            expanded ? 'block' : 'sm:hidden'
          }`}
        />
      )}

      {/* Flagship Studio Window (Bottom-Sheet on Mobile · Floating Glass Drawer on Tablet/Desktop · Command Center when Expanded) */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="OpenExam AI v2.4 Workspace Agent"
          className={`fixed z-50 flex flex-col overflow-hidden border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)]/95 text-[var(--oe-ink)] shadow-[0_28px_80px_rgba(2,8,30,0.62)] backdrop-blur-2xl transition-all duration-200 ${
            expanded
              ? 'inset-2 sm:inset-5 lg:inset-6 lg:mx-auto lg:max-w-5xl rounded-[22px] sm:rounded-[24px]'
              : 'inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] top-[max(3.25rem,env(safe-area-inset-top))] sm:inset-auto sm:bottom-5 sm:right-5 sm:w-[min(520px,calc(100vw-40px))] sm:h-[min(740px,calc(100dvh-40px))] rounded-[22px] sm:rounded-[24px]'
          }`}
        >
          {/* Prismatic Top Hairline */}
          <div className="h-[2.5px] w-full bg-gradient-to-r from-[#0284C7] via-[#7C3AED] to-[#E11D48] shrink-0" />

          {/* Clean Editorial Window Header with Custom v2.4 Logo */}
          <div className="flex items-center justify-between gap-2.5 sm:gap-3 px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-[var(--oe-line)] bg-gradient-to-r from-[#0284C7]/10 via-[#6366F1]/8 to-transparent shrink-0">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="relative w-10 h-10 rounded-2xl overflow-hidden bg-white ring-1 ring-[var(--oe-line)] flex items-center justify-center shrink-0 shadow-[0_8px_20px_rgba(2,132,199,0.28)]">
                <img
                  src={LOGO_ASSET_PATH}
                  alt="OpenExam AI Logo"
                  className="w-full h-full object-cover"
                />
                <span
                  aria-hidden="true"
                  className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-white"
                />
              </div>

              <div className="min-w-0">
                <div className="flex items-baseline gap-1.5 sm:gap-2">
                  <h2 className="font-display font-extrabold text-sm sm:text-lg tracking-tight text-[var(--oe-ink)] truncate">
                    OpenExam AI
                  </h2>
                  <span className="font-mono text-[10px] sm:text-[11px] font-bold text-[var(--oe-cyan)] shrink-0">
                    v2.4 · Fast
                  </span>
                </div>
                <p className="text-[11px] text-[var(--oe-muted)] truncate">
                  {role === 'teacher' ? 'Teacher Workspace' : `${classLevel} · ${langMeta.nativeName}`} · All Skills
                </p>
              </div>
            </div>

            <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setMessages([
                    {
                      id: `reset-${Date.now()}`,
                      role: 'assistant',
                      text: 'Fresh session ready. Tell me what to schedule, explain, map on 3D Earth, search on YouTube, or organize in your workspace.',
                    },
                  ])
                }
                title="Clear conversation"
                aria-label="Clear conversation"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl inline-flex items-center justify-center text-[var(--oe-muted)] hover:text-[var(--oe-ink)] hover:bg-[var(--oe-surface-strong)] transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                title={expanded ? 'Compact drawer' : 'Expand studio workspace'}
                aria-label="Toggle workspace size"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl inline-flex items-center justify-center text-[var(--oe-muted)] hover:text-[var(--oe-ink)] hover:bg-[var(--oe-surface-strong)] transition-colors cursor-pointer"
              >
                {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close OpenExam AI v2.4"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl inline-flex items-center justify-center text-[var(--oe-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Main Body Split (Single Column Drawer OR Dual-Pane Expanded Studio on Tablet/Desktop) */}
          <div className="flex-1 min-h-0 flex overflow-hidden">
            {expanded && (
              <aside className="hidden md:flex md:w-72 lg:w-80 flex-col border-r border-[var(--oe-line)] bg-[var(--oe-surface)] p-4 space-y-5 overflow-y-auto shrink-0">
                <div className="space-y-2.5">
                  <p className="text-[11px] font-display font-bold uppercase tracking-[0.16em] text-[var(--oe-cyan)]">
                    Live Workspace Sync
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="oe-subcard p-3">
                      <p className="text-[11px] text-[var(--oe-muted)]">Open Tasks</p>
                      <p className="font-display font-extrabold text-lg tabular-nums text-[var(--oe-ink)]">
                        {pendingTasksCount}
                      </p>
                    </div>
                    <div className="oe-subcard p-3">
                      <p className="text-[11px] text-[var(--oe-muted)]">Active Alarms</p>
                      <p className="font-display font-extrabold text-lg tabular-nums text-[var(--oe-ink)]">
                        {activeAlarmsCount}
                      </p>
                    </div>
                  </div>
                  {nearestExam && (
                    <div className="oe-subcard p-3 text-xs space-y-0.5">
                      <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--oe-muted)]">
                        Next Exam Countdown
                      </p>
                      <p className="font-display font-bold text-[var(--oe-ink)] truncate">
                        {nearestExam.subject} · {nearestExam.title}
                      </p>
                      <p className="font-mono text-[11px] text-[var(--oe-cyan)]">
                        {nearestExam.examDate}
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <p className="text-[11px] font-display font-bold uppercase tracking-[0.16em] text-[var(--oe-violet)]">
                    One-Tap Commands
                  </p>
                  <div className="space-y-1.5">
                    {quickCommands.map((cmd) => {
                      const Icon = cmd.icon;
                      return (
                        <button
                          key={cmd.label}
                          type="button"
                          onClick={() => void handleSend(cmd.prompt)}
                          className="w-full text-left p-2.5 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)] hover:border-[var(--oe-cyan)] transition-colors flex items-center gap-2.5 cursor-pointer"
                        >
                          <Icon className={`w-4 h-4 shrink-0 ${cmd.accent}`} />
                          <div className="min-w-0">
                            <p className="font-display font-bold text-xs text-[var(--oe-ink)] truncate">
                              {cmd.label}
                            </p>
                            <p className="text-[11px] text-[var(--oe-muted)] truncate">
                              {cmd.prompt}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </aside>
            )}

            {/* Right / Main Chat Column */}
            <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
              {/* Compact Horizontal Quick Actions Ribbon */}
              <div
                className={`px-3.5 py-2 border-b border-[var(--oe-line)] flex gap-2 overflow-x-auto no-scrollbar bg-[var(--oe-surface)] shrink-0 ${
                  expanded ? 'md:hidden' : ''
                }`}
              >
                {quickCommands.map((cmd) => {
                  const Icon = cmd.icon;
                  return (
                    <button
                      key={cmd.label}
                      type="button"
                      onClick={() => void handleSend(cmd.prompt)}
                      className="min-h-[34px] text-xs px-3 py-1.5 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-surface-strong)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${cmd.accent}`} />
                      <span className="font-display font-semibold">{cmd.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Conversation Feed */}
              <div
                ref={scrollRef}
                className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-5 space-y-3.5 overscroll-contain"
              >
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[94%] sm:max-w-[88%] rounded-2xl px-3.5 sm:px-4 py-2.5 sm:py-3 text-[13px] sm:text-sm leading-relaxed shadow-sm ${
                        m.role === 'user'
                          ? 'rounded-br-sm bg-gradient-to-br from-[#0284C7] via-[#2563EB] to-[#6366F1] text-white'
                          : m.error
                            ? 'rounded-bl-sm border border-amber-500/45 bg-amber-500/12 text-amber-900 dark:text-amber-100'
                            : 'rounded-bl-sm border border-[var(--oe-line)] bg-[var(--oe-surface-strong)] text-[var(--oe-ink)]'
                      }`}
                    >
                      {m.imagePreview && (
                        <img
                          src={m.imagePreview}
                          alt="Attached study material"
                          className="max-h-44 rounded-xl mb-2.5 object-contain border border-white/20"
                        />
                      )}

                      {m.error && (
                        <p className="text-xs font-bold flex items-center gap-1.5 mb-1.5 text-amber-600 dark:text-amber-300">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>Connection Notice</span>
                        </p>
                      )}

                      {m.streaming && !m.text ? (
                        <div className="inline-flex items-center gap-2 text-xs font-mono text-[var(--oe-cyan)] py-0.5">
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          <span>{statusText || 'Thinking & syncing workspace...'}</span>
                        </div>
                      ) : (
                        <p className="whitespace-pre-wrap break-words">
                          {m.text}
                          {m.streaming && (
                            <span className="inline-block w-1.5 h-3.5 ml-1 align-middle bg-[var(--oe-cyan)] animate-pulse rounded-xs" />
                          )}
                        </p>
                      )}

                      {/* Clean Workspace Action Confirmation Summary */}
                      {m.actions && m.actions.length > 0 && (
                        <div className="mt-3 pt-2.5 border-t border-[var(--oe-line)] space-y-1.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-display font-bold text-emerald-600 dark:text-emerald-300">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {m.actions.length} Workspace{' '}
                              {m.actions.length === 1 ? 'Update Applied' : 'Updates Applied'}
                            </span>
                          </div>
                          <div className="space-y-1 pl-5 text-xs text-[var(--oe-muted)]">
                            {(m.actionLogs && m.actionLogs.length > 0
                              ? m.actionLogs
                              : m.actions.map((a) => ACTION_HUMAN_LABELS[a.name] || a.name)
                            ).map((log, i) => (
                              <p key={i} className="leading-snug">
                                • {log}
                              </p>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Interactive API-Free 3D Earth & Street Map inside Chat */}
                      {m.mapLocations && m.mapLocations.length > 0 && (
                        <div className="mt-3.5 space-y-3">
                          {m.mapLocations.slice(0, 2).map((loc, idx) => (
                            <div key={`${loc.lat}-${loc.lng}-${idx}`} className="space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <span className="inline-flex items-center gap-1.5 font-display font-bold text-[var(--oe-cyan)]">
                                  <Globe className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    {loc.label} ({loc.cityName}, {loc.countryName})
                                  </span>
                                </span>
                                <a
                                  href={`https://www.openstreetmap.org/?mlat=${loc.lat}&mlon=${loc.lng}#map=14/${loc.lat}/${loc.lng}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-semibold text-[var(--oe-cyan)] hover:underline"
                                >
                                  <span>Open Map</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              </div>
                              <GoogleMapsProvider language={language}>
                                <GoogleAddressMap
                                  lat={loc.lat}
                                  lng={loc.lng}
                                  zoom={loc.zoom}
                                  cityName={loc.cityName}
                                  countryName={loc.countryName}
                                  regionLabel={loc.regionLabel}
                                  timezone={loc.timezone}
                                  zoomMode={loc.zoomMode}
                                  streetAddress={loc.streetAddress}
                                  role={role}
                                  heightClass="h-[230px] sm:h-[260px]"
                                  showStreetToggle={true}
                                />
                              </GoogleMapsProvider>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Embedded YouTube Theater + Class Playlist */}
                      {m.videos && m.videos.length > 0 && (
                        <div className="mt-3.5 space-y-2.5">
                          {playingVideoId && m.videos.some((v) => v.videoId === playingVideoId) && (
                            <div className="aspect-video w-full rounded-xl overflow-hidden bg-black border border-[var(--oe-line)] shadow-md">
                              <iframe
                                src={`https://www.youtube.com/embed/${playingVideoId}?rel=0&modestbranding=1`}
                                title="OpenExam AI v2.4 Class Player"
                                className="w-full h-full"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                allowFullScreen
                              />
                            </div>
                          )}

                          <div
                            className={`grid gap-2 ${
                              expanded ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                            }`}
                          >
                            {m.videos.slice(0, 4).map((v) => {
                              const active = playingVideoId === v.videoId;
                              return (
                                <div
                                  key={v.videoId}
                                  className={`p-2 rounded-xl border transition-colors flex items-center gap-2.5 ${
                                    active
                                      ? 'border-rose-500/60 bg-rose-500/10'
                                      : 'border-[var(--oe-line)] bg-[var(--oe-bg-elevated)]'
                                  }`}
                                >
                                  <img
                                    src={v.thumbnail}
                                    alt={v.title}
                                    className="w-20 sm:w-24 aspect-video rounded-lg object-cover shrink-0 bg-slate-900"
                                    loading="lazy"
                                  />
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <p className="font-display font-bold text-xs text-[var(--oe-ink)] line-clamp-1">
                                      {v.title}
                                    </p>
                                    <p className="text-[11px] font-mono text-[var(--oe-muted)] truncate">
                                      {v.channelName} · {v.duration}
                                    </p>
                                    <div className="flex items-center gap-2 pt-0.5">
                                      <button
                                        type="button"
                                        onClick={() => setPlayingVideoId(v.videoId)}
                                        className="min-h-[28px] inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-rose-500 hover:bg-rose-600 text-white text-[11px] font-bold cursor-pointer transition-colors"
                                      >
                                        <Play className="w-2.5 h-2.5 fill-current" />
                                        <span>{active ? 'Playing' : 'Watch'}</span>
                                      </button>
                                      <a
                                        href={v.watchUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="min-h-[28px] inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--oe-cyan)] hover:underline"
                                      >
                                        <ExternalLink className="w-3 h-3" />
                                        <span>YouTube</span>
                                      </a>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {m.role === 'assistant' && !m.error && !m.streaming && m.text && (
                        <div className="mt-2 flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => handleSpeak(m.text)}
                            className="min-h-[30px] inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--oe-cyan)] hover:underline cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Read Aloud</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {/* Interactive Welcome Capabilities Showcase before user's first prompt */}
                {messages.length <= 1 && !loading && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    {[
                      {
                        title: 'Calendar & Alarms',
                        desc: 'Add tasks, shift missed study, or set morning alarms.',
                        icon: Calendar,
                        prompt: quickCommands[0].prompt,
                      },
                      {
                        title: '3D Earth & Map',
                        desc: 'Explore campuses & cities with no Map API key needed.',
                        icon: MapPin,
                        prompt: quickCommands[2]?.prompt || quickCommands[1].prompt,
                      },
                      {
                        title: 'YT & All Features',
                        desc: 'Embed lectures, save notes, switch themes or sections.',
                        icon: Compass,
                        prompt: quickCommands[1].prompt,
                      },
                    ].map((card) => {
                      const Icon = card.icon;
                      return (
                        <button
                          key={card.title}
                          type="button"
                          onClick={() => void handleSend(card.prompt)}
                          className="oe-subcard p-3 text-left hover:border-[var(--oe-cyan)] transition-colors space-y-1 cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 font-display font-bold text-xs text-[var(--oe-cyan)]">
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span>{card.title}</span>
                          </div>
                          <p className="text-[11px] text-[var(--oe-muted)] leading-snug">
                            {card.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Mobile-Ergonomic Bottom Composer */}
              <div className="p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-[var(--oe-line)] bg-[var(--oe-surface)] space-y-2 shrink-0">
                {attachedImage && (
                  <div className="inline-flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-surface-strong)] text-xs">
                    <img
                      src={attachedImage.previewUrl}
                      alt="Attachment preview"
                      className="w-9 h-9 rounded-lg object-cover"
                    />
                    <span className="max-w-[160px] truncate font-mono">{attachedImage.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachedImage(null)}
                      aria-label="Remove attachment"
                      className="p-1 text-rose-500 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                  <textarea
                    rows={1}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                    placeholder="Ask OpenExam AI v2.4 in বাংলা or English..."
                    className="oe-input w-full sm:flex-1 px-3.5 py-2.5 text-base sm:text-sm resize-none min-h-[44px] max-h-28 leading-snug"
                  />

                  <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <input
                        ref={fileRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        title="Attach question, khata, or syllabus photo"
                        aria-label="Attach photo"
                        className="oe-input w-11 h-11 inline-flex items-center justify-center hover:border-[var(--oe-cyan)] shrink-0 cursor-pointer"
                      >
                        <ImagePlus className="w-4 h-4 text-[var(--oe-cyan)]" />
                      </button>
                      <button
                        type="button"
                        onClick={handleVoiceInput}
                        title="Voice input"
                        aria-label="Voice input"
                        className={`w-11 h-11 rounded-xl border inline-flex items-center justify-center shrink-0 cursor-pointer ${
                          listening
                            ? 'bg-rose-500 text-white border-transparent'
                            : 'oe-input hover:border-[var(--oe-cyan)]'
                        }`}
                      >
                        {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleSend()}
                      disabled={loading}
                      aria-label="Send to OpenExam AI v2.4"
                      className="oe-btn-sun h-11 px-4 sm:px-4.5 inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span className="sm:hidden">{loading ? 'Streaming' : 'Send'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
