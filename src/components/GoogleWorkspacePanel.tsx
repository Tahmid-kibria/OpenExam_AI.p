import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Circle,
  ExternalLink,
  FilePlus2,
  FileText,
  ListTodo,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  appendTextToGoogleDoc,
  createGoogleCalendarEvent,
  createGoogleDoc,
  createGoogleTask,
  deleteGoogleCalendarEvent,
  deleteGoogleDoc,
  deleteGoogleTask,
  extractGoogleDocPlainText,
  getGoogleDoc,
  listGoogleCalendarEvents,
  listGoogleCalendars,
  listGoogleDocs,
  listGoogleTaskLists,
  listGoogleTasks,
  updateGoogleTask,
  type GoogleCalendarEvent,
  type GoogleCalendarSummary,
  type GoogleDriveDocSummary,
  type GoogleTaskItem,
  type GoogleTaskList,
} from '../services/googleWorkspaceApi';
import { ClassroomAuthExpiredError } from '../services/googleClassroomApi';
import { clearCachedClassroomToken } from '../services/googleClassroomAuth';
import { ScrollReveal3D } from './ScrollReveal3D';
import type { ExamEvent, SmartClassNote, StudyTask } from '../types/workspace';

interface GoogleWorkspacePanelProps {
  accessToken: string;
  onAuthExpired: () => void;
  studyTasks?: StudyTask[];
  exams?: ExamEvent[];
  smartNotes?: SmartClassNote[];
  onImportTaskToPlanner?: (task: Omit<StudyTask, 'id'>) => void;
  onToast?: (msg: string) => void;
}

type WorkspaceSubTab = 'tasks' | 'calendar' | 'docs';

interface PendingWorkspaceConfirm {
  title: string;
  description: string;
  itemsSummary?: string[];
  confirmLabel: string;
  tone: 'primary' | 'danger';
  onConfirm: () => Promise<void>;
}

function formatEventWhen(ev: GoogleCalendarEvent): string {
  const start = ev.start?.dateTime || ev.start?.date || '';
  if (!start) return 'Unscheduled';
  if (start.length === 10) return `${start} (All day)`;
  try {
    return new Date(start).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return start.slice(0, 16).replace('T', ' ');
  }
}

export const GoogleWorkspacePanel: React.FC<GoogleWorkspacePanelProps> = ({
  accessToken,
  onAuthExpired,
  studyTasks = [],
  exams = [],
  smartNotes = [],
  onImportTaskToPlanner,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<WorkspaceSubTab>('tasks');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [localToast, setLocalToast] = useState<string | null>(null);

  // Confirmation modal state
  const [confirmState, setConfirmState] = useState<PendingWorkspaceConfirm | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Google Tasks state
  const [taskLists, setTaskLists] = useState<GoogleTaskList[]>([]);
  const [selectedTaskListId, setSelectedTaskListId] = useState<string>('@default');
  const [googleTasks, setGoogleTasks] = useState<GoogleTaskItem[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskNotes, setNewTaskNotes] = useState('');
  const [newTaskDue, setNewTaskDue] = useState(() => new Date().toISOString().slice(0, 10));

  // Google Calendar state
  const [calendars, setCalendars] = useState<GoogleCalendarSummary[]>([]);
  const [selectedCalendarId, setSelectedCalendarId] = useState<string>('primary');
  const [events, setEvents] = useState<GoogleCalendarEvent[]>([]);
  const [loadingCal, setLoadingCal] = useState(false);
  const [evSummary, setEvSummary] = useState('');
  const [evDate, setEvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evTime, setEvTime] = useState('16:00');
  const [evDuration, setEvDuration] = useState(45);
  const [evDescription, setEvDescription] = useState('');
  const [evLocation, setEvLocation] = useState('');

  // Google Docs state
  const [docs, setDocs] = useState<GoogleDriveDocSummary[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [selectedDocTitle, setSelectedDocTitle] = useState<string>('');
  const [selectedDocText, setSelectedDocText] = useState<string>('');
  const [loadingDocBody, setLoadingDocBody] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocBody, setNewDocBody] = useState('');
  const [appendText, setAppendText] = useState('');

  const showNotice = useCallback(
    (msg: string) => {
      setLocalToast(msg);
      onToast?.(msg);
      window.setTimeout(() => {
        setLocalToast((prev) => (prev === msg ? null : prev));
      }, 4500);
    },
    [onToast]
  );

  const handleErr = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof ClassroomAuthExpiredError) {
        clearCachedClassroomToken();
        onAuthExpired();
        setErrorMsg(err.message);
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : fallback);
    },
    [onAuthExpired]
  );

  const loadTasksData = useCallback(
    async (listIdOverride?: string) => {
      setLoadingTasks(true);
      setErrorMsg(null);
      try {
        const lists = await listGoogleTaskLists(accessToken);
        setTaskLists(lists);
        const targetId =
          listIdOverride ||
          (lists.some((l) => l.id === selectedTaskListId)
            ? selectedTaskListId
            : lists[0]?.id || '@default');
        setSelectedTaskListId(targetId);
        const items = await listGoogleTasks(accessToken, targetId);
        setGoogleTasks(items);
      } catch (err) {
        handleErr(err, 'Could not load Google Tasks.');
      } finally {
        setLoadingTasks(false);
      }
    },
    [accessToken, selectedTaskListId, handleErr]
  );

  const loadCalendarData = useCallback(
    async (calIdOverride?: string) => {
      setLoadingCal(true);
      setErrorMsg(null);
      try {
        const cals = await listGoogleCalendars(accessToken);
        setCalendars(cals);
        const targetCal =
          calIdOverride ||
          (cals.some((c) => c.id === selectedCalendarId)
            ? selectedCalendarId
            : cals.find((c) => c.primary)?.id || 'primary');
        setSelectedCalendarId(targetCal);
        const evs = await listGoogleCalendarEvents(accessToken, targetCal);
        setEvents(evs);
      } catch (err) {
        handleErr(err, 'Could not load Google Calendar events.');
      } finally {
        setLoadingCal(false);
      }
    },
    [accessToken, selectedCalendarId, handleErr]
  );

  const loadDocsData = useCallback(async () => {
    setLoadingDocs(true);
    setErrorMsg(null);
    try {
      const list = await listGoogleDocs(accessToken);
      setDocs(list);
    } catch (err) {
      handleErr(err, 'Could not list Google Docs.');
    } finally {
      setLoadingDocs(false);
    }
  }, [accessToken, handleErr]);

  useEffect(() => {
    if (!accessToken) return;
    if (subTab === 'tasks') void loadTasksData();
    else if (subTab === 'calendar') void loadCalendarData();
    else if (subTab === 'docs') void loadDocsData();
  }, [accessToken, subTab, loadTasksData, loadCalendarData, loadDocsData]);

  const executeConfirm = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    setErrorMsg(null);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } catch (err) {
      setConfirmState(null);
      handleErr(err, 'Google Workspace action failed.');
    } finally {
      setConfirmBusy(false);
    }
  };

  // === TASKS ACTIONS (Confirmation Gated) ===
  const requestCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTaskTitle.trim();
    if (!clean) return;
    setConfirmState({
      title: `Create Google Task "${clean}"?`,
      description: 'Adds this study task to your selected Google Tasks list.',
      itemsSummary: [
        `Title: ${clean}`,
        ...(newTaskDue ? [`Due Date: ${newTaskDue}`] : []),
        ...(newTaskNotes.trim() ? [`Notes: ${newTaskNotes.trim().slice(0, 80)}`] : []),
      ],
      confirmLabel: 'Create Google Task',
      tone: 'primary',
      onConfirm: async () => {
        await createGoogleTask(accessToken, selectedTaskListId, {
          title: clean,
          notes: newTaskNotes.trim() || undefined,
          dueDateIso: newTaskDue || undefined,
        });
        setNewTaskTitle('');
        setNewTaskNotes('');
        await loadTasksData(selectedTaskListId);
        showNotice(`Created Google Task "${clean}".`);
      },
    });
  };

  const requestSyncStudyTaskToGoogle = (st: StudyTask) => {
    setConfirmState({
      title: `Sync "${st.title}" to Google Tasks?`,
      description: 'Creates a matching task inside your Google Tasks list.',
      itemsSummary: [
        `Subject: ${st.subject}`,
        `Date: ${st.scheduledDate} (${st.timeSlot})`,
      ],
      confirmLabel: 'Sync to Google Tasks',
      tone: 'primary',
      onConfirm: async () => {
        await createGoogleTask(accessToken, selectedTaskListId, {
          title: `[${st.subject}] ${st.title}`,
          notes: `OpenExam Study Block · ${st.timeSlot} · ${st.minutes} min`,
          dueDateIso: st.scheduledDate,
        });
        await loadTasksData(selectedTaskListId);
        showNotice(`Synced "${st.title}" to Google Tasks.`);
      },
    });
  };

  const requestToggleGoogleTask = (task: GoogleTaskItem) => {
    const nextStatus: 'needsAction' | 'completed' =
      task.status === 'completed' ? 'needsAction' : 'completed';
    setConfirmState({
      title:
        nextStatus === 'completed'
          ? `Mark "${task.title}" as completed?`
          : `Reopen Google Task "${task.title}"?`,
      description: 'Updates this task status in your Google Tasks account.',
      confirmLabel: nextStatus === 'completed' ? 'Mark Completed' : 'Reopen Task',
      tone: 'primary',
      onConfirm: async () => {
        await updateGoogleTask(accessToken, selectedTaskListId, task.id, {
          status: nextStatus,
        });
        await loadTasksData(selectedTaskListId);
        showNotice(
          nextStatus === 'completed'
            ? `Completed "${task.title}".`
            : `Reopened "${task.title}".`
        );
      },
    });
  };

  const requestDeleteGoogleTask = (task: GoogleTaskItem) => {
    setConfirmState({
      title: `Delete Google Task "${task.title}"?`,
      description: 'Permanently removes this task from Google Tasks.',
      confirmLabel: 'Delete Task',
      tone: 'danger',
      onConfirm: async () => {
        await deleteGoogleTask(accessToken, selectedTaskListId, task.id);
        await loadTasksData(selectedTaskListId);
        showNotice(`Deleted Google Task "${task.title}".`);
      },
    });
  };

  // === CALENDAR ACTIONS (Confirmation Gated) ===
  const requestCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = evSummary.trim();
    if (!clean) return;
    setConfirmState({
      title: `Schedule "${clean}" on Google Calendar?`,
      description: 'Creates a study or exam event on your selected Google Calendar.',
      itemsSummary: [
        `Date & Time: ${evDate} at ${evTime} (${evDuration} min)`,
        ...(evLocation.trim() ? [`Location: ${evLocation.trim()}`] : []),
      ],
      confirmLabel: 'Add to Calendar',
      tone: 'primary',
      onConfirm: async () => {
        await createGoogleCalendarEvent(accessToken, selectedCalendarId, {
          summary: clean,
          description: evDescription.trim() || undefined,
          location: evLocation.trim() || undefined,
          dateIso: evDate,
          startTime: evTime,
          durationMinutes: evDuration,
        });
        setEvSummary('');
        setEvDescription('');
        setEvLocation('');
        await loadCalendarData(selectedCalendarId);
        showNotice(`Scheduled "${clean}" on Google Calendar.`);
      },
    });
  };

  const requestAddExamToCalendar = (ex: ExamEvent) => {
    setConfirmState({
      title: `Add exam "${ex.title}" to Google Calendar?`,
      description: `Creates an exam day reminder on ${ex.examDate} for ${ex.subject}.`,
      itemsSummary: [`Subject: ${ex.subject}`, `Exam Date: ${ex.examDate}`],
      confirmLabel: 'Add Exam Event',
      tone: 'primary',
      onConfirm: async () => {
        await createGoogleCalendarEvent(accessToken, selectedCalendarId, {
          summary: `Exam: ${ex.subject} — ${ex.title}`,
          description: `OpenExam Exam Countdown · Target Syllabus: ${ex.syllabusTopics?.join(', ') || 'Full'}`,
          dateIso: ex.examDate,
          allDay: true,
        });
        await loadCalendarData(selectedCalendarId);
        showNotice(`Added "${ex.title}" to Google Calendar.`);
      },
    });
  };

  const requestDeleteEvent = (ev: GoogleCalendarEvent) => {
    setConfirmState({
      title: `Delete calendar event "${ev.summary || 'Untitled Event'}"?`,
      description: 'Permanently removes this event from Google Calendar.',
      itemsSummary: [`When: ${formatEventWhen(ev)}`],
      confirmLabel: 'Delete Event',
      tone: 'danger',
      onConfirm: async () => {
        await deleteGoogleCalendarEvent(accessToken, selectedCalendarId, ev.id);
        await loadCalendarData(selectedCalendarId);
        showNotice('Calendar event deleted.');
      },
    });
  };

  // === DOCS ACTIONS (Confirmation Gated for mutations) ===
  const handleOpenDoc = async (docItem: GoogleDriveDocSummary) => {
    setSelectedDocId(docItem.id);
    setSelectedDocTitle(docItem.name);
    setLoadingDocBody(true);
    setErrorMsg(null);
    try {
      const full = await getGoogleDoc(accessToken, docItem.id);
      setSelectedDocTitle(full.title || docItem.name);
      setSelectedDocText(extractGoogleDocPlainText(full));
    } catch (err) {
      handleErr(err, 'Could not read Google Doc contents.');
    } finally {
      setLoadingDocBody(false);
    }
  };

  const requestCreateDoc = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newDocTitle.trim();
    if (!title) return;
    setConfirmState({
      title: `Create Google Doc "${title}"?`,
      description: 'Creates a new Google Docs document in your Google Drive.',
      itemsSummary: [
        `Title: ${title}`,
        `Initial Text: ${newDocBody.trim() ? `${newDocBody.trim().length} characters` : 'Blank document'}`,
      ],
      confirmLabel: 'Create Google Doc',
      tone: 'primary',
      onConfirm: async () => {
        const created = await createGoogleDoc(accessToken, title, newDocBody);
        setNewDocTitle('');
        setNewDocBody('');
        await loadDocsData();
        await handleOpenDoc({ id: created.documentId, name: created.title, webViewLink: created.webViewLink });
        showNotice(`Created Google Doc "${created.title}".`);
      },
    });
  };

  const requestExportNoteToDoc = (note: SmartClassNote) => {
    const bodyText = [
      `Subject: ${note.subject}`,
      `Date: ${note.createdAt.slice(0, 10)}`,
      '',
      'Summary:',
      ...(note.summaryBullets || []).map((b) => `- ${b}`),
      '',
      'Key Formulas & Concepts:',
      ...(note.keyFormulasOrTerms || []).map((f) => `- ${f}`),
      '',
      'Homework & Practice Tasks:',
      ...(note.homeworkTasks || []).map((h) => `- ${h}`),
      '',
      'Exam Suggestions:',
      ...(note.examSuggestions || []).map((s) => `- ${s}`),
    ].join('\n');

    setConfirmState({
      title: `Export Smart Note "${note.title}" to Google Docs?`,
      description: 'Creates a formatted Google Doc containing this note, formulas, and exam suggestions.',
      itemsSummary: [
        `Subject: ${note.subject}`,
        `Key Points: ${note.summaryBullets?.length || 0}`,
      ],
      confirmLabel: 'Export to Google Docs',
      tone: 'primary',
      onConfirm: async () => {
        const created = await createGoogleDoc(
          accessToken,
          `${note.subject} — ${note.title}`,
          bodyText
        );
        await loadDocsData();
        showNotice(`Exported "${note.title}" to Google Docs (${created.title}).`);
      },
    });
  };

  const requestAppendToDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDocId || !appendText.trim()) return;
    const textVal = appendText.trim();
    setConfirmState({
      title: `Append text to "${selectedDocTitle}"?`,
      description: 'Inserts this paragraph at the end of the selected Google Doc.',
      itemsSummary: [textVal.slice(0, 140)],
      confirmLabel: 'Append to Doc',
      tone: 'primary',
      onConfirm: async () => {
        await appendTextToGoogleDoc(accessToken, selectedDocId, textVal);
        setAppendText('');
        const full = await getGoogleDoc(accessToken, selectedDocId);
        setSelectedDocText(extractGoogleDocPlainText(full));
        showNotice(`Updated "${selectedDocTitle}".`);
      },
    });
  };

  const requestDeleteDoc = (docItem: GoogleDriveDocSummary) => {
    setConfirmState({
      title: `Delete Google Doc "${docItem.name}"?`,
      description: 'Permanently deletes this Google Doc from your Google Drive.',
      confirmLabel: 'Delete Document',
      tone: 'danger',
      onConfirm: async () => {
        await deleteGoogleDoc(accessToken, docItem.id);
        if (selectedDocId === docItem.id) {
          setSelectedDocId(null);
          setSelectedDocTitle('');
          setSelectedDocText('');
        }
        await loadDocsData();
        showNotice(`Deleted Google Doc "${docItem.name}".`);
      },
    });
  };

  return (
    <div className="oe-win-static p-5 sm:p-6 space-y-5">
      {/* Header & Workspace Tool Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[var(--oe-line)] pb-4">
        <div>
          <p className="text-[11px] font-display font-bold uppercase tracking-[0.16em] text-[var(--oe-cyan)]">
            Google Workspace Live Sync
          </p>
          <h2 className="font-display font-extrabold text-lg sm:text-xl text-[var(--oe-ink)]">
            Google Tasks, Calendar & Docs Study Companion
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-surface)]">
          <button
            type="button"
            onClick={() => setSubTab('tasks')}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              subTab === 'tasks'
                ? 'bg-[var(--oe-cyan)] text-white'
                : 'text-[var(--oe-muted)] hover:text-[var(--oe-ink)]'
            }`}
          >
            <ListTodo className="w-3.5 h-3.5" />
            <span>Google Tasks</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('calendar')}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              subTab === 'calendar'
                ? 'bg-[var(--oe-cyan)] text-white'
                : 'text-[var(--oe-muted)] hover:text-[var(--oe-ink)]'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Google Calendar</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('docs')}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              subTab === 'docs'
                ? 'bg-[var(--oe-cyan)] text-white'
                : 'text-[var(--oe-muted)] hover:text-[var(--oe-ink)]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Google Docs</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl border border-rose-500/40 bg-rose-500/10 flex items-start justify-between gap-3 text-xs text-rose-700 dark:text-rose-200"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-bold underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {localToast && (
        <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 flex items-center justify-between gap-2 text-xs text-emerald-700 dark:text-emerald-200 font-semibold">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {localToast}
          </span>
          <button type="button" onClick={() => setLocalToast(null)} className="underline cursor-pointer">
            Close
          </button>
        </div>
      )}

      {/* ==================== SUB-TAB 1: GOOGLE TASKS ==================== */}
      {subTab === 'tasks' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <ScrollReveal3D direction="left" distancePx={64} className="lg:col-span-7">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <select
                  aria-label="Select Google Task list"
                  value={selectedTaskListId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedTaskListId(id);
                    void loadTasksData(id);
                  }}
                  className="oe-input px-3 py-1.5 text-xs font-semibold"
                >
                  {taskLists.length === 0 ? (
                    <option value="@default">My Tasks</option>
                  ) : (
                    taskLists.map((tl) => (
                      <option key={tl.id} value={tl.id}>
                        {tl.title}
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  onClick={() => void loadTasksData(selectedTaskListId)}
                  disabled={loadingTasks}
                  className="oe-btn-ink px-3 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingTasks ? 'animate-spin' : ''}`} />
                  <span>Sync</span>
                </button>
              </div>
              <span className="text-xs font-mono text-[var(--oe-muted)]">
                {googleTasks.length} task(s)
              </span>
            </div>

            {/* Add Google Task Form */}
            <form onSubmit={requestCreateTask} className="oe-subcard p-3.5 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  required
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="New Google Task (e.g. Complete Physics Ch. 4 worksheet)"
                  className="oe-input sm:col-span-6 px-3 py-2 text-xs"
                />
                <input
                  type="date"
                  value={newTaskDue}
                  onChange={(e) => setNewTaskDue(e.target.value)}
                  className="oe-input sm:col-span-3 px-2.5 py-2 text-xs font-mono"
                />
                <button
                  type="submit"
                  className="sm:col-span-3 oe-btn-sun py-2 px-3 text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Task</span>
                </button>
              </div>
              <input
                type="text"
                value={newTaskNotes}
                onChange={(e) => setNewTaskNotes(e.target.value)}
                placeholder="Optional study notes or chapter details..."
                className="oe-input w-full px-3 py-1.5 text-xs"
              />
            </form>

            {/* Google Tasks List */}
            {loadingTasks && googleTasks.length === 0 ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-[var(--oe-muted)]">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--oe-cyan)]" />
                <span>Loading Google Tasks...</span>
              </div>
            ) : googleTasks.length === 0 ? (
              <p className="text-xs text-[var(--oe-muted)] py-6 text-center border border-dashed border-[var(--oe-line)] rounded-xl">
                No tasks found in this Google Task list yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                {googleTasks.map((gt) => {
                  const done = gt.status === 'completed';
                  return (
                    <div
                      key={gt.id}
                      className={`oe-subcard p-3 flex items-start justify-between gap-3 ${
                        done ? 'opacity-65' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => requestToggleGoogleTask(gt)}
                        className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                      >
                        {done ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        ) : (
                          <Circle className="w-4 h-4 text-[var(--oe-cyan)] shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <p
                            className={`text-xs sm:text-sm font-bold text-[var(--oe-ink)] break-words ${
                              done ? 'line-through' : ''
                            }`}
                          >
                            {gt.title}
                          </p>
                          {gt.notes && (
                            <p className="text-[11px] text-[var(--oe-muted)] line-clamp-2 mt-0.5">
                              {gt.notes}
                            </p>
                          )}
                          {gt.due && (
                            <p className="text-[10px] font-mono text-[var(--oe-cyan)] mt-0.5">
                              Due {gt.due.slice(0, 10)}
                            </p>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {onImportTaskToPlanner && !done && (
                          <button
                            type="button"
                            onClick={() => {
                              onImportTaskToPlanner({
                                title: gt.title,
                                subject: 'Google Task',
                                scheduledDate: gt.due ? gt.due.slice(0, 10) : new Date().toISOString().slice(0, 10),
                                timeSlot: '17:00 – 17:40',
                                minutes: 40,
                                tag: 'Focus',
                                status: 'pending',
                                priority: 'high',
                              });
                              showNotice(`Imported "${gt.title}" into OpenExam Study Planner.`);
                            }}
                            className="px-2 py-1 rounded-lg text-[10px] font-bold bg-[#0284C7]/15 text-[var(--oe-cyan)] hover:bg-[#0284C7] hover:text-white transition-colors cursor-pointer"
                          >
                            + Planner
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Delete ${gt.title}`}
                          onClick={() => requestDeleteGoogleTask(gt)}
                          className="p-1.5 rounded-lg text-[var(--oe-muted)] hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          </ScrollReveal3D>

          {/* Right: Push OpenExam Study Tasks to Google Tasks */}
          <ScrollReveal3D direction="right" delayMs={50} distancePx={64} className="lg:col-span-5">
          <div className="h-full oe-subcard p-4 space-y-3">
            <h3 className="text-xs font-display font-bold uppercase tracking-wider text-[var(--oe-violet)]">
              Push OpenExam Study Blocks to Google Tasks
            </h3>
            {studyTasks.length === 0 ? (
              <p className="text-xs text-[var(--oe-muted)]">
                Add study tasks in the Study Planner to sync them directly into Google Tasks.
              </p>
            ) : (
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {studyTasks.slice(0, 12).map((st) => (
                  <div
                    key={st.id}
                    className="p-2.5 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[var(--oe-ink)] truncate">{st.title}</p>
                      <p className="text-[10px] font-mono text-[var(--oe-muted)]">
                        {st.subject} · {st.scheduledDate}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => requestSyncStudyTaskToGoogle(st)}
                      className="oe-btn-ink px-2.5 py-1.5 text-[11px] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Upload className="w-3 h-3 text-[var(--oe-cyan)]" />
                      <span>Sync</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          </ScrollReveal3D>
        </div>
      )}

      {/* ==================== SUB-TAB 2: GOOGLE CALENDAR ==================== */}
      {subTab === 'calendar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <ScrollReveal3D direction="left" distancePx={64} className="lg:col-span-7">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <select
                  aria-label="Select Google Calendar"
                  value={selectedCalendarId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedCalendarId(id);
                    void loadCalendarData(id);
                  }}
                  className="oe-input px-3 py-1.5 text-xs font-semibold max-w-[240px]"
                >
                  {calendars.length === 0 ? (
                    <option value="primary">Primary Calendar</option>
                  ) : (
                    calendars.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.summary} {c.primary ? '(Primary)' : ''}
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  onClick={() => void loadCalendarData(selectedCalendarId)}
                  disabled={loadingCal}
                  className="oe-btn-ink px-3 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingCal ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
              <span className="text-xs font-mono text-[var(--oe-muted)]">
                {events.length} upcoming
              </span>
            </div>

            {/* Create Calendar Event Form */}
            <form onSubmit={requestCreateEvent} className="oe-subcard p-3.5 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  required
                  type="text"
                  value={evSummary}
                  onChange={(e) => setEvSummary(e.target.value)}
                  placeholder="Schedule study block / class / mock test..."
                  className="oe-input sm:col-span-5 px-3 py-2 text-xs"
                />
                <input
                  type="date"
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="oe-input sm:col-span-3 px-2 py-2 text-xs font-mono"
                />
                <input
                  type="time"
                  value={evTime}
                  onChange={(e) => setEvTime(e.target.value)}
                  className="oe-input sm:col-span-2 px-2 py-2 text-xs font-mono"
                />
                <select
                  aria-label="Duration minutes"
                  value={evDuration}
                  onChange={(e) => setEvDuration(Number(e.target.value))}
                  className="oe-input sm:col-span-2 px-2 py-2 text-xs font-mono"
                >
                  <option value={30}>30m</option>
                  <option value={45}>45m</option>
                  <option value={60}>60m</option>
                  <option value={90}>90m</option>
                </select>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={evLocation}
                  onChange={(e) => setEvLocation(e.target.value)}
                  placeholder="Location or Meet link (optional)"
                  className="oe-input flex-1 px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={evDescription}
                  onChange={(e) => setEvDescription(e.target.value)}
                  placeholder="Notes / syllabus topics..."
                  className="oe-input flex-1 px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="oe-btn-sun px-4 py-1.5 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  <span>Schedule</span>
                </button>
              </div>
            </form>

            {loadingCal && events.length === 0 ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-[var(--oe-muted)]">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--oe-cyan)]" />
                <span>Loading Google Calendar events...</span>
              </div>
            ) : events.length === 0 ? (
              <p className="text-xs text-[var(--oe-muted)] py-6 text-center border border-dashed border-[var(--oe-line)] rounded-xl">
                No upcoming events on this calendar.
              </p>
            ) : (
              <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="oe-subcard p-3 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-bold text-[var(--oe-ink)] truncate">
                        {ev.summary || '(Untitled Event)'}
                      </p>
                      <p className="text-[11px] font-mono text-[var(--oe-cyan)]">
                        {formatEventWhen(ev)}
                        {ev.location ? ` · ${ev.location}` : ''}
                      </p>
                      {ev.description && (
                        <p className="text-[11px] text-[var(--oe-muted)] line-clamp-2">
                          {ev.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {ev.htmlLink && (
                        <a
                          href={ev.htmlLink}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg text-[var(--oe-cyan)] hover:bg-[var(--oe-cyan)]/10"
                          title="Open in Google Calendar"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        aria-label={`Delete ${ev.summary || 'event'}`}
                        onClick={() => requestDeleteEvent(ev)}
                        className="p-1.5 rounded-lg text-[var(--oe-muted)] hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          </ScrollReveal3D>

          {/* Right: Push Upcoming Exams to Google Calendar */}
          <ScrollReveal3D direction="right" delayMs={50} distancePx={64} className="lg:col-span-5">
          <div className="h-full oe-subcard p-4 space-y-3">
            <h3 className="text-xs font-display font-bold uppercase tracking-wider text-[var(--oe-violet)]">
              Add OpenExam Countdown Exams to Google Calendar
            </h3>
            {exams.length === 0 ? (
              <p className="text-xs text-[var(--oe-muted)]">
                Add exams in your Study Planner to sync exam dates directly to Google Calendar.
              </p>
            ) : (
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {exams.map((ex) => (
                  <div
                    key={ex.id}
                    className="p-2.5 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[var(--oe-ink)] truncate">{ex.title}</p>
                      <p className="text-[10px] font-mono text-[var(--oe-muted)]">
                        {ex.subject} · {ex.examDate}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => requestAddExamToCalendar(ex)}
                      className="oe-btn-ink px-2.5 py-1.5 text-[11px] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <CalendarPlus className="w-3 h-3 text-[var(--oe-cyan)]" />
                      <span>Add</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          </ScrollReveal3D>
        </div>
      )}

      {/* ==================== SUB-TAB 3: GOOGLE DOCS ==================== */}
      {subTab === 'docs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Create Doc + Export Smart Notes + Docs List */}
          <ScrollReveal3D direction="left" distancePx={64} className="lg:col-span-5">
          <div className="space-y-4">
            <form onSubmit={requestCreateDoc} className="oe-subcard p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-display font-bold text-[var(--oe-ink)] flex items-center gap-1.5">
                  <FilePlus2 className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
                  New Study Google Doc
                </span>
                <button
                  type="button"
                  onClick={() => void loadDocsData()}
                  disabled={loadingDocs}
                  className="text-[11px] font-semibold text-[var(--oe-cyan)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingDocs ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
              <input
                required
                type="text"
                value={newDocTitle}
                onChange={(e) => setNewDocTitle(e.target.value)}
                placeholder="Document title (e.g. SSC Physics Chapter 4 Notes)"
                className="oe-input w-full px-3 py-2 text-xs"
              />
              <textarea
                rows={3}
                value={newDocBody}
                onChange={(e) => setNewDocBody(e.target.value)}
                placeholder="Initial study notes, formulas, or essay outline..."
                className="oe-input w-full px-3 py-2 text-xs resize-none"
              />
              <button
                type="submit"
                className="oe-btn-sun w-full py-2 px-3 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Create Google Doc</span>
              </button>
            </form>

            {smartNotes.length > 0 && (
              <div className="oe-subcard p-3.5 space-y-2">
                <p className="text-[11px] font-display font-bold uppercase tracking-wider text-[var(--oe-violet)]">
                  Export Smart Class Notes to Google Docs
                </p>
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {smartNotes.slice(0, 6).map((note) => (
                    <div
                      key={note.id}
                      className="p-2 rounded-lg border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)] flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate font-semibold text-[var(--oe-ink)]">
                        {note.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => requestExportNoteToDoc(note)}
                        className="text-[11px] font-bold text-[var(--oe-cyan)] hover:underline shrink-0 cursor-pointer"
                      >
                        Export Doc
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
              {loadingDocs && docs.length === 0 ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-[var(--oe-muted)]">
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--oe-cyan)]" />
                  <span>Loading your Google Docs...</span>
                </div>
              ) : docs.length === 0 ? (
                <p className="text-xs text-[var(--oe-muted)] py-5 text-center border border-dashed border-[var(--oe-line)] rounded-xl">
                  No Google Docs found yet. Create one above!
                </p>
              ) : (
                docs.map((d) => {
                  const active = selectedDocId === d.id;
                  return (
                    <div
                      key={d.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                        active
                          ? 'border-[var(--oe-cyan)] bg-[var(--oe-cyan)]/10'
                          : 'border-[var(--oe-line)] bg-[var(--oe-bg-elevated)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void handleOpenDoc(d)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p className="text-xs font-bold text-[var(--oe-ink)] truncate">{d.name}</p>
                        {d.modifiedTime && (
                          <p className="text-[10px] font-mono text-[var(--oe-muted)]">
                            Updated {d.modifiedTime.slice(0, 10)}
                          </p>
                        )}
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        {d.webViewLink && (
                          <a
                            href={d.webViewLink}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded-lg text-[var(--oe-cyan)] hover:bg-[var(--oe-cyan)]/10"
                            title="Open in Google Docs"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          aria-label={`Delete ${d.name}`}
                          onClick={() => requestDeleteDoc(d)}
                          className="p-1.5 rounded-lg text-[var(--oe-muted)] hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
          </ScrollReveal3D>

          {/* Right: Live Google Doc Reader & Appender */}
          <ScrollReveal3D direction="right" delayMs={50} distancePx={64} className="lg:col-span-7">
          <div className="h-full oe-subcard p-4 flex flex-col justify-between gap-4 min-h-[360px]">
            {!selectedDocId ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-xs text-[var(--oe-muted)] space-y-2">
                <FileText className="w-8 h-8 text-[var(--oe-cyan)] opacity-70" />
                <p className="font-display font-bold text-sm text-[var(--oe-ink)]">
                  Select a Google Doc to preview or append study notes
                </p>
                <p>
                  Read live contents directly via Google Docs API or append AI explanations & class
                  formulas.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-2 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--oe-line)] pb-2">
                    <h3 className="font-display font-bold text-sm text-[var(--oe-ink)] truncate">
                      {selectedDocTitle}
                    </h3>
                    <a
                      href={`https://docs.google.com/document/d/${selectedDocId}/edit`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-semibold text-[var(--oe-cyan)] hover:underline inline-flex items-center gap-1 shrink-0"
                    >
                      <span>Open in Docs</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  {loadingDocBody ? (
                    <div className="py-10 flex items-center justify-center gap-2 text-xs text-[var(--oe-muted)]">
                      <Loader2 className="w-4 h-4 animate-spin text-[var(--oe-cyan)]" />
                      <span>Reading document...</span>
                    </div>
                  ) : (
                    <pre className="flex-1 max-h-[260px] overflow-y-auto whitespace-pre-wrap font-body text-xs text-[var(--oe-ink)] bg-[var(--oe-bg-elevated)] rounded-xl border border-[var(--oe-line)] p-3.5 leading-relaxed">
                      {selectedDocText || '(Empty document)'}
                    </pre>
                  )}
                </div>

                <form onSubmit={requestAppendToDoc} className="space-y-2 pt-2 border-t border-[var(--oe-line)]">
                  <textarea
                    rows={2}
                    value={appendText}
                    onChange={(e) => setAppendText(e.target.value)}
                    placeholder="Append new notes, formulas, or revision summary to this Google Doc..."
                    className="oe-input w-full px-3 py-2 text-xs resize-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={!appendText.trim()}
                      className="oe-btn-sun px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Append to Google Doc</span>
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
          </ScrollReveal3D>
        </div>
      )}

      {/* Mandatory User Confirmation Dialog for all Workspace Mutations & Deletions */}
      {confirmState && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={confirmState.title}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="oe-win-static w-full max-w-md p-5 sm:p-6 space-y-4 bg-[var(--oe-bg-elevated)] text-[var(--oe-ink)]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 font-display font-extrabold text-base sm:text-lg">
                <AlertTriangle
                  className={`w-5 h-5 shrink-0 ${
                    confirmState.tone === 'danger' ? 'text-[var(--oe-coral)]' : 'text-[var(--oe-cyan)]'
                  }`}
                />
                <span>{confirmState.title}</span>
              </div>
              <button
                type="button"
                aria-label="Cancel action"
                disabled={confirmBusy}
                onClick={() => setConfirmState(null)}
                className="p-1.5 rounded-full hover:bg-[var(--oe-cyan)]/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-[var(--oe-muted)] leading-relaxed">
              {confirmState.description}
            </p>

            {confirmState.itemsSummary && confirmState.itemsSummary.length > 0 && (
              <ul className="space-y-1 text-xs font-mono p-3 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)]">
                {confirmState.itemsSummary.map((line, idx) => (
                  <li key={idx} className="truncate">
                    · {line}
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmState(null)}
                className="oe-btn-ink min-h-[40px] px-4 py-2 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void executeConfirm()}
                className={`min-h-[40px] px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer ${
                  confirmState.tone === 'danger' ? 'oe-btn-coral' : 'oe-btn-sun'
                }`}
              >
                {confirmBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{confirmState.confirmLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
