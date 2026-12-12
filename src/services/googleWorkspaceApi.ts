import { clearCachedClassroomToken } from './googleClassroomAuth';
import { ClassroomAuthExpiredError } from './googleClassroomApi';

const TASKS_BASE = 'https://tasks.googleapis.com/tasks/v1';
const CALENDAR_BASE = 'https://www.googleapis.com/calendar/v3';
const DOCS_BASE = 'https://docs.googleapis.com/v1';
const DRIVE_BASE = 'https://www.googleapis.com/drive/v3';

export interface GoogleTaskList {
  id: string;
  title: string;
  updated?: string;
}

export interface GoogleTaskItem {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  due?: string;
  completed?: string;
  updated?: string;
  webViewLink?: string;
}

export interface GoogleCalendarSummary {
  id: string;
  summary: string;
  primary?: boolean;
  timeZone?: string;
  accessRole?: string;
}

export interface GoogleCalendarEvent {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  status?: string;
  start?: { dateTime?: string; date?: string; timeZone?: string };
  end?: { dateTime?: string; date?: string; timeZone?: string };
}

export interface GoogleDriveDocSummary {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface GoogleDocContent {
  documentId: string;
  title: string;
  revisionId?: string;
  body?: {
    content?: Array<{
      endIndex?: number;
      paragraph?: {
        elements?: Array<{
          textRun?: { content?: string };
        }>;
      };
      table?: {
        tableRows?: Array<{
          tableCells?: Array<{
            content?: Array<{
              paragraph?: {
                elements?: Array<{
                  textRun?: { content?: string };
                }>;
              };
            }>;
          }>;
        }>;
      };
    }>;
  };
}

async function workspaceFetch<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });

  if (res.status === 401) {
    clearCachedClassroomToken();
    throw new ClassroomAuthExpiredError(
      'Your Google Workspace OAuth session expired. Please sign in with Google again.'
    );
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let parsed: unknown = undefined;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = undefined;
    }
  }

  if (!res.ok) {
    const errObj =
      parsed && typeof parsed === 'object' && 'error' in parsed
        ? (parsed as { error?: { message?: string; status?: string } }).error
        : undefined;
    const msg =
      errObj?.message ||
      (typeof text === 'string' && text.trim()) ||
      `Google Workspace API error (${res.status})`;
    throw new Error(msg);
  }

  return (parsed ?? {}) as T;
}

// ==================== GOOGLE TASKS API ====================

export async function listGoogleTaskLists(accessToken: string): Promise<GoogleTaskList[]> {
  const data = await workspaceFetch<{ items?: GoogleTaskList[] }>(
    `${TASKS_BASE}/users/@me/lists?maxResults=25`,
    accessToken
  );
  return data.items || [];
}

export async function listGoogleTasks(
  accessToken: string,
  taskListId = '@default'
): Promise<GoogleTaskItem[]> {
  const data = await workspaceFetch<{ items?: GoogleTaskItem[] }>(
    `${TASKS_BASE}/lists/${encodeURIComponent(taskListId)}/tasks?showCompleted=true&showHidden=true&maxResults=100`,
    accessToken
  );
  return data.items || [];
}

export async function createGoogleTask(
  accessToken: string,
  taskListId: string,
  payload: { title: string; notes?: string; dueDateIso?: string }
): Promise<GoogleTaskItem> {
  const body: Record<string, unknown> = {
    title: payload.title.trim(),
  };
  if (payload.notes?.trim()) {
    body.notes = payload.notes.trim();
  }
  if (payload.dueDateIso && /^\d{4}-\d{2}-\d{2}$/.test(payload.dueDateIso)) {
    body.due = `${payload.dueDateIso}T23:59:00.000Z`;
  }
  return workspaceFetch<GoogleTaskItem>(
    `${TASKS_BASE}/lists/${encodeURIComponent(taskListId)}/tasks`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
}

export async function updateGoogleTask(
  accessToken: string,
  taskListId: string,
  taskId: string,
  patch: { status?: 'needsAction' | 'completed'; title?: string; notes?: string }
): Promise<GoogleTaskItem> {
  return workspaceFetch<GoogleTaskItem>(
    `${TASKS_BASE}/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }
  );
}

export async function deleteGoogleTask(
  accessToken: string,
  taskListId: string,
  taskId: string
): Promise<void> {
  await workspaceFetch<void>(
    `${TASKS_BASE}/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
    accessToken,
    { method: 'DELETE' }
  );
}

// ==================== GOOGLE CALENDAR API ====================

export async function listGoogleCalendars(
  accessToken: string
): Promise<GoogleCalendarSummary[]> {
  const data = await workspaceFetch<{ items?: GoogleCalendarSummary[] }>(
    `${CALENDAR_BASE}/users/me/calendarList?maxResults=25`,
    accessToken
  );
  return data.items || [];
}

export async function listGoogleCalendarEvents(
  accessToken: string,
  calendarId = 'primary',
  timeMinIso?: string
): Promise<GoogleCalendarEvent[]> {
  const minIso = timeMinIso || new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin: minIso,
    maxResults: '40',
  });
  const data = await workspaceFetch<{ items?: GoogleCalendarEvent[] }>(
    `${CALENDAR_BASE}/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`,
    accessToken
  );
  return data.items || [];
}

export async function createGoogleCalendarEvent(
  accessToken: string,
  calendarId = 'primary',
  payload: {
    summary: string;
    description?: string;
    location?: string;
    dateIso: string; // YYYY-MM-DD
    startTime?: string; // HH:mm
    durationMinutes?: number;
    allDay?: boolean;
  }
): Promise<GoogleCalendarEvent> {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const body: Record<string, unknown> = {
    summary: payload.summary.trim(),
    description: payload.description?.trim() || undefined,
    location: payload.location?.trim() || undefined,
  };

  if (payload.allDay) {
    const startDt = new Date(`${payload.dateIso}T00:00:00`);
    const endDt = new Date(startDt.getTime() + 24 * 60 * 60 * 1000);
    const endDateIso = endDt.toISOString().slice(0, 10);
    body.start = { date: payload.dateIso };
    body.end = { date: endDateIso };
  } else {
    const cleanTime = /^\d{2}:\d{2}$/.test(payload.startTime || '')
      ? payload.startTime!
      : '16:00';
    const startDt = new Date(`${payload.dateIso}T${cleanTime}:00`);
    const mins = Math.max(15, payload.durationMinutes || 45);
    const endDt = new Date(startDt.getTime() + mins * 60 * 1000);
    body.start = { dateTime: startDt.toISOString(), timeZone: tz };
    body.end = { dateTime: endDt.toISOString(), timeZone: tz };
  }

  return workspaceFetch<GoogleCalendarEvent>(
    `${CALENDAR_BASE}/calendars/${encodeURIComponent(calendarId)}/events`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
}

export async function deleteGoogleCalendarEvent(
  accessToken: string,
  calendarId: string,
  eventId: string
): Promise<void> {
  await workspaceFetch<void>(
    `${CALENDAR_BASE}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    accessToken,
    { method: 'DELETE' }
  );
}

// ==================== GOOGLE DOCS & DRIVE API ====================

export async function listGoogleDocs(accessToken: string): Promise<GoogleDriveDocSummary[]> {
  const params = new URLSearchParams({
    q: "mimeType='application/vnd.google-apps.document' and trashed=false",
    orderBy: 'modifiedTime desc',
    pageSize: '25',
    fields: 'files(id,name,modifiedTime,webViewLink)',
  });
  const data = await workspaceFetch<{ files?: GoogleDriveDocSummary[] }>(
    `${DRIVE_BASE}/files?${params.toString()}`,
    accessToken
  );
  return data.files || [];
}

export async function getGoogleDoc(
  accessToken: string,
  documentId: string
): Promise<GoogleDocContent> {
  return workspaceFetch<GoogleDocContent>(
    `${DOCS_BASE}/documents/${encodeURIComponent(documentId)}`,
    accessToken
  );
}

export function extractGoogleDocPlainText(doc: GoogleDocContent): string {
  const blocks = doc.body?.content || [];
  const chunks: string[] = [];
  for (const block of blocks) {
    if (block.paragraph?.elements) {
      let line = '';
      for (const el of block.paragraph.elements) {
        if (el.textRun?.content) {
          line += el.textRun.content;
        }
      }
      if (line) chunks.push(line);
    } else if (block.table?.tableRows) {
      for (const row of block.table.tableRows) {
        const cellTexts: string[] = [];
        for (const cell of row.tableCells || []) {
          let cellStr = '';
          for (const cBlock of cell.content || []) {
            for (const el of cBlock.paragraph?.elements || []) {
              if (el.textRun?.content) cellStr += el.textRun.content.replace(/\n/g, ' ');
            }
          }
          cellTexts.push(cellStr.trim());
        }
        chunks.push(`${cellTexts.join(' | ')}\n`);
      }
    }
  }
  return chunks.join('').trim();
}

export async function createGoogleDoc(
  accessToken: string,
  title: string,
  initialBodyText?: string
): Promise<{ documentId: string; title: string; webViewLink: string }> {
  const created = await workspaceFetch<GoogleDocContent>(
    `${DOCS_BASE}/documents`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ title: title.trim() || 'OpenExam Study Notes' }),
    }
  );

  const cleanBody = (initialBodyText || '').trim();
  if (cleanBody) {
    await workspaceFetch(
      `${DOCS_BASE}/documents/${encodeURIComponent(created.documentId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              insertText: {
                location: { index: 1 },
                text: `${cleanBody}\n`,
              },
            },
          ],
        }),
      }
    );
  }

  return {
    documentId: created.documentId,
    title: created.title,
    webViewLink: `https://docs.google.com/document/d/${created.documentId}/edit`,
  };
}

export async function appendTextToGoogleDoc(
  accessToken: string,
  documentId: string,
  textToAppend: string
): Promise<void> {
  const doc = await getGoogleDoc(accessToken, documentId);
  const content = doc.body?.content || [];
  const lastBlock = content[content.length - 1];
  const insertIndex = Math.max(1, (lastBlock?.endIndex || 2) - 1);

  await workspaceFetch(
    `${DOCS_BASE}/documents/${encodeURIComponent(documentId)}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              location: { index: insertIndex },
              text: `\n${textToAppend.trim()}\n`,
            },
          },
        ],
      }),
    }
  );
}

export async function deleteGoogleDoc(accessToken: string, documentId: string): Promise<void> {
  await workspaceFetch<void>(
    `${DRIVE_BASE}/files/${encodeURIComponent(documentId)}`,
    accessToken,
    { method: 'DELETE' }
  );
}
