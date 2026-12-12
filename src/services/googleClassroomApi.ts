import { clearCachedClassroomToken } from './googleClassroomAuth';

const CLASSROOM_BASE = 'https://classroom.googleapis.com/v1';

export class ClassroomAuthExpiredError extends Error {
  constructor(message = 'Google Classroom session expired. Please sign in with Google again.') {
    super(message);
    this.name = 'ClassroomAuthExpiredError';
  }
}

export interface ClassroomCourse {
  id: string;
  name: string;
  section?: string;
  descriptionHeading?: string;
  description?: string;
  room?: string;
  ownerId?: string;
  creationTime?: string;
  updateTime?: string;
  enrollmentCode?: string;
  courseState?: 'ACTIVE' | 'ARCHIVED' | 'PROVISIONED' | 'DECLINED' | 'SUSPENDED';
  alternateLink?: string;
  teacherGroupEmail?: string;
  courseGroupEmail?: string;
  calendarId?: string;
}

export interface ClassroomUserProfile {
  id: string;
  name?: {
    givenName?: string;
    familyName?: string;
    fullName?: string;
  };
  emailAddress?: string;
  photoUrl?: string;
}

export interface ClassroomPerson {
  courseId: string;
  userId: string;
  profile?: ClassroomUserProfile;
}

export interface ClassroomMaterial {
  driveFile?: {
    driveFile?: { id?: string; title?: string; alternateLink?: string; thumbnailUrl?: string };
    shareMode?: string;
  };
  youtubeVideo?: {
    id?: string;
    title?: string;
    alternateLink?: string;
    thumbnailUrl?: string;
  };
  link?: {
    url: string;
    title?: string;
    thumbnailUrl?: string;
  };
  form?: {
    formUrl?: string;
    responseUrl?: string;
    title?: string;
  };
}

export interface ClassroomAnnouncement {
  courseId: string;
  id: string;
  text?: string;
  materials?: ClassroomMaterial[];
  state?: 'PUBLISHED' | 'DRAFT' | 'DELETED';
  alternateLink?: string;
  creationTime?: string;
  updateTime?: string;
  creatorUserId?: string;
}

export interface ClassroomTopic {
  courseId: string;
  topicId: string;
  name: string;
  updateTime?: string;
}

export interface ClassroomCourseWork {
  courseId: string;
  id: string;
  title: string;
  description?: string;
  materials?: ClassroomMaterial[];
  state?: 'PUBLISHED' | 'DRAFT' | 'DELETED';
  alternateLink?: string;
  creationTime?: string;
  updateTime?: string;
  dueDate?: { year: number; month: number; day: number };
  dueTime?: { hours?: number; minutes?: number };
  maxPoints?: number;
  workType?: 'ASSIGNMENT' | 'SHORT_ANSWER_QUESTION' | 'MULTIPLE_CHOICE_QUESTION';
  topicId?: string;
}

export interface ClassroomCourseWorkMaterial {
  courseId: string;
  id: string;
  title: string;
  description?: string;
  materials?: ClassroomMaterial[];
  state?: 'PUBLISHED' | 'DRAFT' | 'DELETED';
  alternateLink?: string;
  creationTime?: string;
  updateTime?: string;
  topicId?: string;
}

export interface ClassroomStudentSubmission {
  courseId: string;
  courseWorkId: string;
  id: string;
  userId: string;
  state: 'NEW' | 'CREATED' | 'TURNED_IN' | 'RETURNED' | 'RECLAIMED_BY_STUDENT';
  late?: boolean;
  draftGrade?: number;
  assignedGrade?: number;
  alternateLink?: string;
  updateTime?: string;
  assignmentSubmission?: {
    attachments?: ClassroomMaterial[];
  };
}

export interface ClassroomInvitation {
  id: string;
  userId: string;
  courseId: string;
  role: 'STUDENT' | 'TEACHER' | 'OWNER';
}

interface ClassroomDirectoryEntry {
  enrollmentCode: string;
  courseId: string;
  courseName: string;
  section?: string;
  teacherName?: string;
}

async function classroomFetch<T>(
  accessToken: string,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const url = path.startsWith('http') ? path : `${CLASSROOM_BASE}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });

  if (res.status === 401) {
    clearCachedClassroomToken();
    throw new ClassroomAuthExpiredError();
  }

  if (res.status === 204) {
    return {} as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      (data as { error?: { message?: string } })?.error?.message ||
      `Google Classroom request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export async function listCourses(
  accessToken: string,
  params?: { teacherId?: 'me'; studentId?: 'me'; pageSize?: number }
): Promise<ClassroomCourse[]> {
  const qs = new URLSearchParams();
  if (params?.teacherId) qs.set('teacherId', params.teacherId);
  if (params?.studentId) qs.set('studentId', params.studentId);
  qs.set('pageSize', String(params?.pageSize || 30));
  const data = await classroomFetch<{ courses?: ClassroomCourse[] }>(
    accessToken,
    `/courses?${qs.toString()}`
  );
  return data.courses || [];
}

export async function createCourse(
  accessToken: string,
  payload: {
    name: string;
    section?: string;
    room?: string;
    descriptionHeading?: string;
    description?: string;
    courseState?: 'ACTIVE' | 'PROVISIONED';
  }
): Promise<ClassroomCourse> {
  return classroomFetch<ClassroomCourse>(accessToken, '/courses', {
    method: 'POST',
    body: JSON.stringify({
      name: payload.name,
      section: payload.section || undefined,
      room: payload.room || undefined,
      descriptionHeading: payload.descriptionHeading || payload.name,
      description: payload.description || undefined,
      ownerId: 'me',
      courseState: payload.courseState || 'ACTIVE',
    }),
  });
}

export async function updateCourseState(
  accessToken: string,
  courseId: string,
  courseState: 'ACTIVE' | 'ARCHIVED'
): Promise<ClassroomCourse> {
  return classroomFetch<ClassroomCourse>(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}?updateMask=courseState`,
    {
      method: 'PATCH',
      body: JSON.stringify({ courseState }),
    }
  );
}

export async function deleteCourse(accessToken: string, courseId: string): Promise<void> {
  await classroomFetch(accessToken, `/courses/${encodeURIComponent(courseId)}`, {
    method: 'DELETE',
  });
}

export async function listCourseTeachers(
  accessToken: string,
  courseId: string
): Promise<ClassroomPerson[]> {
  const data = await classroomFetch<{ teachers?: ClassroomPerson[] }>(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/teachers?pageSize=30`
  );
  return data.teachers || [];
}

export async function listCourseStudents(
  accessToken: string,
  courseId: string
): Promise<ClassroomPerson[]> {
  const data = await classroomFetch<{ students?: ClassroomPerson[] }>(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/students?pageSize=60`
  );
  return data.students || [];
}

export async function joinCourseWithCode(
  accessToken: string,
  courseId: string,
  enrollmentCode: string
): Promise<ClassroomPerson> {
  const qs = new URLSearchParams({ enrollmentCode: enrollmentCode.trim() });
  return classroomFetch<ClassroomPerson>(
    accessToken,
    `/courses/${encodeURIComponent(courseId.trim())}/students?${qs.toString()}`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    }
  );
}

export async function removeStudentFromCourse(
  accessToken: string,
  courseId: string,
  userId: string
): Promise<void> {
  await classroomFetch(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/students/${encodeURIComponent(userId)}`,
    { method: 'DELETE' }
  );
}

export async function listMyInvitations(accessToken: string): Promise<ClassroomInvitation[]> {
  const data = await classroomFetch<{ invitations?: ClassroomInvitation[] }>(
    accessToken,
    '/invitations?userId=me&pageSize=30'
  );
  return data.invitations || [];
}

export async function createInvitation(
  accessToken: string,
  payload: { courseId: string; userId: string; role: 'STUDENT' | 'TEACHER' }
): Promise<ClassroomInvitation> {
  return classroomFetch<ClassroomInvitation>(accessToken, '/invitations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function acceptInvitation(accessToken: string, invitationId: string): Promise<void> {
  await classroomFetch(
    accessToken,
    `/invitations/${encodeURIComponent(invitationId)}:accept`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    }
  );
}

export async function declineInvitation(accessToken: string, invitationId: string): Promise<void> {
  await classroomFetch(accessToken, `/invitations/${encodeURIComponent(invitationId)}`, {
    method: 'DELETE',
  });
}

export async function listAnnouncements(
  accessToken: string,
  courseId: string
): Promise<ClassroomAnnouncement[]> {
  const data = await classroomFetch<{ announcements?: ClassroomAnnouncement[] }>(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/announcements?pageSize=25`
  );
  return data.announcements || [];
}

export async function createAnnouncement(
  accessToken: string,
  courseId: string,
  payload: { text: string; linkUrl?: string; linkTitle?: string }
): Promise<ClassroomAnnouncement> {
  const materials: ClassroomMaterial[] | undefined = payload.linkUrl?.trim()
    ? [
        {
          link: {
            url: payload.linkUrl.trim(),
            title: payload.linkTitle?.trim() || 'Live Class / Resource Link',
          },
        },
      ]
    : undefined;

  return classroomFetch<ClassroomAnnouncement>(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/announcements`,
    {
      method: 'POST',
      body: JSON.stringify({
        text: payload.text.trim(),
        state: 'PUBLISHED',
        ...(materials ? { materials } : {}),
      }),
    }
  );
}

export async function deleteAnnouncement(
  accessToken: string,
  courseId: string,
  announcementId: string
): Promise<void> {
  await classroomFetch(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/announcements/${encodeURIComponent(announcementId)}`,
    { method: 'DELETE' }
  );
}

export async function listTopics(accessToken: string, courseId: string): Promise<ClassroomTopic[]> {
  const data = await classroomFetch<{ topic?: ClassroomTopic[] }>(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/topics?pageSize=30`
  );
  return data.topic || [];
}

export async function createTopic(
  accessToken: string,
  courseId: string,
  name: string
): Promise<ClassroomTopic> {
  return classroomFetch<ClassroomTopic>(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/topics`,
    {
      method: 'POST',
      body: JSON.stringify({ name: name.trim() }),
    }
  );
}

export async function listCourseWork(
  accessToken: string,
  courseId: string
): Promise<ClassroomCourseWork[]> {
  const data = await classroomFetch<{ courseWork?: ClassroomCourseWork[] }>(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/courseWork?pageSize=30`
  );
  return data.courseWork || [];
}

export async function createCourseWork(
  accessToken: string,
  courseId: string,
  payload: {
    title: string;
    description?: string;
    maxPoints?: number;
    dueDateIso?: string;
    topicId?: string;
    linkUrl?: string;
    linkTitle?: string;
  }
): Promise<ClassroomCourseWork> {
  let dueDate: { year: number; month: number; day: number } | undefined;
  let dueTime: { hours: number; minutes: number } | undefined;
  if (payload.dueDateIso && /^\d{4}-\d{2}-\d{2}$/.test(payload.dueDateIso)) {
    const [y, m, d] = payload.dueDateIso.split('-').map(Number);
    dueDate = { year: y, month: m, day: d };
    dueTime = { hours: 23, minutes: 59 };
  }

  const materials: ClassroomMaterial[] | undefined = payload.linkUrl?.trim()
    ? [
        {
          link: {
            url: payload.linkUrl.trim(),
            title: payload.linkTitle?.trim() || 'Assignment Reference',
          },
        },
      ]
    : undefined;

  return classroomFetch<ClassroomCourseWork>(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/courseWork`,
    {
      method: 'POST',
      body: JSON.stringify({
        title: payload.title.trim(),
        description: payload.description?.trim() || undefined,
        workType: 'ASSIGNMENT',
        state: 'PUBLISHED',
        ...(typeof payload.maxPoints === 'number' && payload.maxPoints >= 0
          ? { maxPoints: payload.maxPoints }
          : {}),
        ...(dueDate ? { dueDate, dueTime } : {}),
        ...(payload.topicId ? { topicId: payload.topicId } : {}),
        ...(materials ? { materials } : {}),
      }),
    }
  );
}

export async function deleteCourseWork(
  accessToken: string,
  courseId: string,
  courseWorkId: string
): Promise<void> {
  await classroomFetch(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/courseWork/${encodeURIComponent(courseWorkId)}`,
    { method: 'DELETE' }
  );
}

export async function listCourseWorkMaterials(
  accessToken: string,
  courseId: string
): Promise<ClassroomCourseWorkMaterial[]> {
  const data = await classroomFetch<{ courseWorkMaterial?: ClassroomCourseWorkMaterial[] }>(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/courseWorkMaterials?pageSize=30`
  );
  return data.courseWorkMaterial || [];
}

export async function createCourseWorkMaterial(
  accessToken: string,
  courseId: string,
  payload: {
    title: string;
    description?: string;
    topicId?: string;
    linkUrl?: string;
    linkTitle?: string;
  }
): Promise<ClassroomCourseWorkMaterial> {
  const materials: ClassroomMaterial[] | undefined = payload.linkUrl?.trim()
    ? [
        {
          link: {
            url: payload.linkUrl.trim(),
            title: payload.linkTitle?.trim() || payload.title.trim(),
          },
        },
      ]
    : undefined;

  return classroomFetch<ClassroomCourseWorkMaterial>(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/courseWorkMaterials`,
    {
      method: 'POST',
      body: JSON.stringify({
        title: payload.title.trim(),
        description: payload.description?.trim() || undefined,
        state: 'PUBLISHED',
        ...(payload.topicId ? { topicId: payload.topicId } : {}),
        ...(materials ? { materials } : {}),
      }),
    }
  );
}

export async function deleteCourseWorkMaterial(
  accessToken: string,
  courseId: string,
  materialId: string
): Promise<void> {
  await classroomFetch(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/courseWorkMaterials/${encodeURIComponent(materialId)}`,
    { method: 'DELETE' }
  );
}

export async function listStudentSubmissions(
  accessToken: string,
  courseId: string,
  courseWorkId: string,
  userId?: 'me' | string
): Promise<ClassroomStudentSubmission[]> {
  const qs = new URLSearchParams({ pageSize: '50' });
  if (userId) qs.set('userId', userId);
  const data = await classroomFetch<{ studentSubmissions?: ClassroomStudentSubmission[] }>(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/courseWork/${encodeURIComponent(courseWorkId)}/studentSubmissions?${qs.toString()}`
  );
  return data.studentSubmissions || [];
}

export async function addStudentSubmissionLink(
  accessToken: string,
  courseId: string,
  courseWorkId: string,
  submissionId: string,
  url: string,
  title?: string
): Promise<ClassroomStudentSubmission> {
  return classroomFetch<ClassroomStudentSubmission>(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/courseWork/${encodeURIComponent(courseWorkId)}/studentSubmissions/${encodeURIComponent(submissionId)}:modifyAttachments`,
    {
      method: 'POST',
      body: JSON.stringify({
        addAttachments: [
          {
            link: {
              url: url.trim(),
              title: title?.trim() || 'Student Answer / Work Link',
            },
          },
        ],
      }),
    }
  );
}

export async function turnInStudentSubmission(
  accessToken: string,
  courseId: string,
  courseWorkId: string,
  submissionId: string
): Promise<void> {
  await classroomFetch(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/courseWork/${encodeURIComponent(courseWorkId)}/studentSubmissions/${encodeURIComponent(submissionId)}:turnIn`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    }
  );
}

export async function reclaimStudentSubmission(
  accessToken: string,
  courseId: string,
  courseWorkId: string,
  submissionId: string
): Promise<void> {
  await classroomFetch(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/courseWork/${encodeURIComponent(courseWorkId)}/studentSubmissions/${encodeURIComponent(submissionId)}:reclaim`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    }
  );
}

export async function gradeStudentSubmission(
  accessToken: string,
  courseId: string,
  courseWorkId: string,
  submissionId: string,
  grade: number,
  finalizeReturn = false
): Promise<ClassroomStudentSubmission> {
  const updateMask = finalizeReturn ? 'draftGrade,assignedGrade' : 'draftGrade';
  return classroomFetch<ClassroomStudentSubmission>(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/courseWork/${encodeURIComponent(courseWorkId)}/studentSubmissions/${encodeURIComponent(submissionId)}?updateMask=${encodeURIComponent(updateMask)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        draftGrade: grade,
        ...(finalizeReturn ? { assignedGrade: grade } : {}),
      }),
    }
  );
}

export async function registerCourseCodeInDirectory(
  entry: ClassroomDirectoryEntry
): Promise<void> {
  if (!entry.enrollmentCode?.trim() || !entry.courseId?.trim()) return;
  try {
    await fetch('/api/classroom/directory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    });
  } catch {
    // Best-effort directory registration
  }
}

export async function lookupCourseByEnrollmentCode(
  code: string
): Promise<ClassroomDirectoryEntry | null> {
  const clean = code.trim();
  if (!clean) return null;
  try {
    const res = await fetch(
      `/api/classroom/directory?code=${encodeURIComponent(clean)}`
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { entry?: ClassroomDirectoryEntry | null };
    return data.entry || null;
  } catch {
    return null;
  }
}
