import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  CalendarPlus,
  Check,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  FileText,
  FolderPlus,
  GraduationCap,
  Link2,
  Loader2,
  LogOut,
  MailPlus,
  Megaphone,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { ScrollReveal3D } from './ScrollReveal3D';
import { GoogleSignInButton } from './GoogleSignInButton';
import { GoogleWorkspacePanel } from './GoogleWorkspacePanel';
import {
  clearCachedClassroomToken,
  getCachedClassroomToken,
  initGoogleClassroomAuth,
  signInWithGoogleClassroom,
  signOutGoogleClassroom,
} from '../services/googleClassroomAuth';
import {
  acceptInvitation,
  addStudentSubmissionLink,
  ClassroomAuthExpiredError,
  createAnnouncement,
  createCourse,
  createCourseWork,
  createCourseWorkMaterial,
  createInvitation,
  createTopic,
  declineInvitation,
  deleteAnnouncement,
  deleteCourse,
  deleteCourseWork,
  deleteCourseWorkMaterial,
  gradeStudentSubmission,
  joinCourseWithCode,
  listAnnouncements,
  listCourses,
  listCourseStudents,
  listCourseTeachers,
  listCourseWork,
  listCourseWorkMaterials,
  listMyInvitations,
  listStudentSubmissions,
  listTopics,
  lookupCourseByEnrollmentCode,
  reclaimStudentSubmission,
  registerCourseCodeInDirectory,
  removeStudentFromCourse,
  turnInStudentSubmission,
  updateCourseState,
  type ClassroomAnnouncement,
  type ClassroomCourse,
  type ClassroomCourseWork,
  type ClassroomCourseWorkMaterial,
  type ClassroomInvitation,
  type ClassroomMaterial,
  type ClassroomPerson,
  type ClassroomStudentSubmission,
  type ClassroomTopic,
} from '../services/googleClassroomApi';
import type {
  ExamEvent,
  HomeworkItem,
  SmartClassNote,
  StudyTask,
  UILanguage,
  UserRole,
} from '../types/workspace';

interface GoogleClassroomHubProps {
  language: UILanguage;
  role: UserRole;
  userEmail?: string;
  userName?: string;
  studyTasks?: StudyTask[];
  exams?: ExamEvent[];
  smartNotes?: SmartClassNote[];
  onAddTask?: (task: Omit<StudyTask, 'id'>) => void;
  onImportHomework?: (hw: Omit<HomeworkItem, 'id'>) => void;
  onOpenPlanner?: () => void;
}

interface PendingConfirmState {
  title: string;
  description: string;
  itemsSummary?: string[];
  confirmLabel: string;
  tone: 'primary' | 'danger';
  onConfirm: () => Promise<void>;
}

type CourseInnerTab = 'stream' | 'classwork' | 'materials' | 'people';

function formatDueDate(cw: ClassroomCourseWork): string {
  if (!cw.dueDate) return 'No due date';
  const mm = String(cw.dueDate.month).padStart(2, '0');
  const dd = String(cw.dueDate.day).padStart(2, '0');
  return `${cw.dueDate.year}-${mm}-${dd}`;
}

function formatDueIso(cw: ClassroomCourseWork): string {
  if (!cw.dueDate) return new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const mm = String(cw.dueDate.month).padStart(2, '0');
  const dd = String(cw.dueDate.day).padStart(2, '0');
  return `${cw.dueDate.year}-${mm}-${dd}`;
}

function formatShortTime(iso?: string): string {
  if (!iso) return '';
  return iso.slice(0, 16).replace('T', ' ');
}

function parseClassroomJoinInput(raw: string): { code: string; courseId: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { code: '', courseId: '' };
  let code = trimmed;
  let courseId = '';
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const url = new URL(trimmed);
      const cjc = url.searchParams.get('cjc') || url.searchParams.get('code') || '';
      const cid = url.searchParams.get('cid') || '';
      const cMatch = url.pathname.match(/\/c\/([^/]+)/);
      if (cjc) code = cjc;
      if (cid) courseId = cid;
      else if (cMatch?.[1]) courseId = cMatch[1];
    }
  } catch {
    // Keep raw text as enrollment code
  }
  return { code: code.trim(), courseId: courseId.trim() };
}

function renderMaterialLinks(materials?: ClassroomMaterial[]) {
  if (!materials || materials.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2 pt-1.5">
      {materials.map((mat, idx) => {
        const href =
          mat.link?.url ||
          mat.youtubeVideo?.alternateLink ||
          mat.driveFile?.driveFile?.alternateLink ||
          mat.form?.formUrl;
        const label =
          mat.link?.title ||
          mat.youtubeVideo?.title ||
          mat.driveFile?.driveFile?.title ||
          mat.form?.title ||
          'Open Attachment';
        if (!href) return null;
        return (
          <a
            key={`${href}-${idx}`}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)] text-xs font-semibold text-[var(--oe-cyan)] hover:border-[var(--oe-cyan)] transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate max-w-[220px]">{label}</span>
          </a>
        );
      })}
    </div>
  );
}

export const GoogleClassroomHub: React.FC<GoogleClassroomHubProps> = ({
  role,
  userEmail,
  userName,
  studyTasks = [],
  exams = [],
  smartNotes = [],
  onAddTask,
  onImportHomework,
  onOpenPlanner,
}) => {
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(() => getCachedClassroomToken());
  const [needsAuth, setNeedsAuth] = useState<boolean>(() => !getCachedClassroomToken());
  const [isSigningIn, setIsSigningIn] = useState(false);

  const [hubSection, setHubSection] = useState<'classroom' | 'workspace'>('classroom');
  const [viewMode, setViewMode] = useState<'teacher' | 'student'>(
    role === 'teacher' ? 'teacher' : 'student'
  );
  const [teachingCourses, setTeachingCourses] = useState<ClassroomCourse[]>([]);
  const [studentCourses, setStudentCourses] = useState<ClassroomCourse[]>([]);
  const [invitations, setInvitations] = useState<ClassroomInvitation[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(false);

  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [innerTab, setInnerTab] = useState<CourseInnerTab>('stream');
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [announcements, setAnnouncements] = useState<ClassroomAnnouncement[]>([]);
  const [courseWork, setCourseWork] = useState<ClassroomCourseWork[]>([]);
  const [materials, setMaterials] = useState<ClassroomCourseWorkMaterial[]>([]);
  const [topics, setTopics] = useState<ClassroomTopic[]>([]);
  const [teachers, setTeachers] = useState<ClassroomPerson[]>([]);
  const [students, setStudents] = useState<ClassroomPerson[]>([]);
  const [mySubmissionsByCw, setMySubmissionsByCw] = useState<
    Record<string, ClassroomStudentSubmission>
  >({});
  const [submissionsByCw, setSubmissionsByCw] = useState<
    Record<string, ClassroomStudentSubmission[]>
  >({});
  const [expandedCwId, setExpandedCwId] = useState<string | null>(null);

  // Teacher Create Class Modal / Panel
  const [showCreateClass, setShowCreateClass] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [newClassSection, setNewClassSection] = useState('');
  const [newClassRoom, setNewClassRoom] = useState('');
  const [newClassDesc, setNewClassDesc] = useState('');

  // Teacher Stream Announcement / Live Session Composer
  const [annText, setAnnText] = useState('');
  const [annLinkUrl, setAnnLinkUrl] = useState('');
  const [annLinkTitle, setAnnLinkTitle] = useState('Join Live Class');

  // Teacher Topic + Assignment + Material Composers
  const [newTopicName, setNewTopicName] = useState('');
  const [cwTitle, setCwTitle] = useState('');
  const [cwDesc, setCwDesc] = useState('');
  const [cwPoints, setCwPoints] = useState('20');
  const [cwDueDate, setCwDueDate] = useState(() =>
    new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
  );
  const [cwTopicId, setCwTopicId] = useState('');
  const [cwLinkUrl, setCwLinkUrl] = useState('');

  const [matTitle, setMatTitle] = useState('');
  const [matDesc, setMatDesc] = useState('');
  const [matLinkUrl, setMatLinkUrl] = useState('');
  const [matTopicId, setMatTopicId] = useState('');

  // Teacher Roster Invite & Grade Inputs
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'STUDENT' | 'TEACHER'>('STUDENT');
  const [gradeDrafts, setGradeDrafts] = useState<Record<string, string>>({});

  // Student Join Form & Submission Link Drafts
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinCourseIdInput, setJoinCourseIdInput] = useState('');
  const [needsManualCourseId, setNeedsManualCourseId] = useState(false);
  const [submissionLinkDrafts, setSubmissionLinkDrafts] = useState<Record<string, string>>({});

  // Status, Copy, & Confirmation Dialog
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<PendingConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 4500);
  }, []);

  const handleApiError = useCallback((err: unknown, fallback: string) => {
    if (err instanceof ClassroomAuthExpiredError) {
      setAccessToken(null);
      setNeedsAuth(true);
    }
    setErrorMsg(err instanceof Error ? err.message : fallback);
  }, []);

  useEffect(() => {
    setViewMode(role === 'teacher' ? 'teacher' : 'student');
  }, [role]);

  useEffect(() => {
    const unsub = initGoogleClassroomAuth(
      (u, tok) => {
        setGoogleUser(u);
        setAccessToken(tok);
        setNeedsAuth(false);
      },
      (u) => {
        setGoogleUser(u);
        const tok = getCachedClassroomToken();
        setAccessToken(tok);
        setNeedsAuth(!tok);
      }
    );
    return unsub;
  }, []);

  // Pre-fill join code or course ID if shared via URL query params (?cjc=...&cid=...)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const cjc = params.get('cjc');
      const cid = params.get('cid');
      if (cjc) setJoinCodeInput(cjc);
      if (cid) {
        setJoinCourseIdInput(cid);
        setNeedsManualCourseId(true);
      }
    } catch {
      // ignore invalid URL
    }
  }, []);

  const visibleCourses = useMemo(
    () => (viewMode === 'teacher' ? teachingCourses : studentCourses),
    [viewMode, teachingCourses, studentCourses]
  );

  const selectedCourse = useMemo(
    () => visibleCourses.find((c) => c.id === selectedCourseId) || null,
    [visibleCourses, selectedCourseId]
  );

  const loadAllCourses = useCallback(
    async (tok: string) => {
      setLoadingCourses(true);
      setErrorMsg(null);
      try {
        const [tList, sList, invList] = await Promise.all([
          listCourses(tok, { teacherId: 'me' }),
          listCourses(tok, { studentId: 'me' }),
          listMyInvitations(tok).catch(() => []),
        ]);
        setTeachingCourses(tList);
        setStudentCourses(sList);
        setInvitations(invList);

        // Register teacher courses into the code directory so students can join by short code alone
        for (const c of tList) {
          if (c.enrollmentCode && c.id) {
            void registerCourseCodeInDirectory({
              enrollmentCode: c.enrollmentCode,
              courseId: c.id,
              courseName: c.name,
              section: c.section,
              teacherName: userName || googleUser?.displayName || 'Teacher',
            });
          }
        }

        const primaryPool = viewMode === 'teacher' ? tList : sList;
        setSelectedCourseId((prev) =>
          prev && primaryPool.some((c) => c.id === prev) ? prev : primaryPool[0]?.id || ''
        );
      } catch (err) {
        handleApiError(err, 'Could not load Google Classroom courses.');
      } finally {
        setLoadingCourses(false);
      }
    },
    [viewMode, userName, googleUser?.displayName, handleApiError]
  );

  useEffect(() => {
    if (accessToken && !needsAuth) {
      void loadAllCourses(accessToken);
    }
  }, [accessToken, needsAuth, loadAllCourses]);

  useEffect(() => {
    if (!visibleCourses.some((c) => c.id === selectedCourseId)) {
      setSelectedCourseId(visibleCourses[0]?.id || '');
    }
  }, [visibleCourses, selectedCourseId]);

  const loadCourseDetail = useCallback(
    async (tok: string, courseId: string, mode: 'teacher' | 'student') => {
      if (!courseId) return;
      setLoadingDetail(true);
      setErrorMsg(null);
      try {
        const [anns, cws, mats, tps, tchs, studs] = await Promise.all([
          listAnnouncements(tok, courseId).catch(() => []),
          listCourseWork(tok, courseId).catch(() => []),
          listCourseWorkMaterials(tok, courseId).catch(() => []),
          listTopics(tok, courseId).catch(() => []),
          listCourseTeachers(tok, courseId).catch(() => []),
          listCourseStudents(tok, courseId).catch(() => []),
        ]);
        setAnnouncements(anns);
        setCourseWork(cws);
        setMaterials(mats);
        setTopics(tps);
        setTeachers(tchs);
        setStudents(studs);

        if (mode === 'student' && cws.length > 0) {
          const pairs = await Promise.all(
            cws.slice(0, 12).map(async (cw) => {
              const subs = await listStudentSubmissions(tok, courseId, cw.id, 'me').catch(
                () => []
              );
              return [cw.id, subs[0]] as const;
            })
          );
          const nextMap: Record<string, ClassroomStudentSubmission> = {};
          for (const [cwId, sub] of pairs) {
            if (sub) nextMap[cwId] = sub;
          }
          setMySubmissionsByCw(nextMap);
        }
      } catch (err) {
        handleApiError(err, 'Could not load class details.');
      } finally {
        setLoadingDetail(false);
      }
    },
    [handleApiError]
  );

  useEffect(() => {
    if (accessToken && selectedCourseId) {
      void loadCourseDetail(accessToken, selectedCourseId, viewMode);
    } else {
      setAnnouncements([]);
      setCourseWork([]);
      setMaterials([]);
      setTopics([]);
      setTeachers([]);
      setStudents([]);
    }
  }, [accessToken, selectedCourseId, viewMode, loadCourseDetail]);

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setErrorMsg(null);
    try {
      const res = await signInWithGoogleClassroom(userEmail);
      setGoogleUser(res.user);
      setAccessToken(res.accessToken);
      setNeedsAuth(false);
      showToast(`Connected Google Classroom as ${res.user.email || res.user.displayName}`);
    } catch (err) {
      handleApiError(err, 'Google sign-in could not be completed.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await signOutGoogleClassroom();
    setAccessToken(null);
    setGoogleUser(null);
    setNeedsAuth(true);
    setTeachingCourses([]);
    setStudentCourses([]);
    setInvitations([]);
    setSelectedCourseId('');
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 2200);
    } catch {
      // Fallback ignored
    }
  };

  const executeConfirm = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    setErrorMsg(null);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } catch (err) {
      handleApiError(err, 'Google Classroom operation failed.');
      setConfirmState(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const requireToken = (): string | null => {
    const tok = accessToken || getCachedClassroomToken();
    if (!tok) {
      clearCachedClassroomToken();
      setAccessToken(null);
      setNeedsAuth(true);
      return null;
    }
    return tok;
  };

  // === TEACHER HANDLERS (All mutating actions gated with Confirmation Dialog) ===
  const requestCreateClass = (e: React.FormEvent) => {
    e.preventDefault();
    const tok = requireToken();
    if (!tok) return;
    const cleanName = newClassName.trim();
    if (!cleanName) return;

    setConfirmState({
      title: `Create Google Classroom "${cleanName}"?`,
      description:
        'This will create a new course in your Google Classroom account and generate a student join code.',
      itemsSummary: [
        `Class Name: ${cleanName}`,
        ...(newClassSection.trim() ? [`Section: ${newClassSection.trim()}`] : []),
        ...(newClassRoom.trim() ? [`Room / Live Link: ${newClassRoom.trim()}`] : []),
      ],
      confirmLabel: 'Create Class',
      tone: 'primary',
      onConfirm: async () => {
        const created = await createCourse(tok, {
          name: cleanName,
          section: newClassSection.trim(),
          room: newClassRoom.trim(),
          description: newClassDesc.trim(),
          courseState: 'ACTIVE',
        });
        if (created.enrollmentCode) {
          await registerCourseCodeInDirectory({
            enrollmentCode: created.enrollmentCode,
            courseId: created.id,
            courseName: created.name,
            section: created.section,
            teacherName: userName || googleUser?.displayName || 'Teacher',
          });
        }
        setNewClassName('');
        setNewClassSection('');
        setNewClassRoom('');
        setNewClassDesc('');
        setShowCreateClass(false);
        await loadAllCourses(tok);
        setSelectedCourseId(created.id);
        showToast(
          created.enrollmentCode
            ? `Class created! Share code "${created.enrollmentCode}" with your students.`
            : `Class "${created.name}" created in Google Classroom.`
        );
      },
    });
  };

  const requestToggleCourseState = (course: ClassroomCourse) => {
    const tok = requireToken();
    if (!tok) return;
    const nextState: 'ACTIVE' | 'ARCHIVED' =
      course.courseState === 'ARCHIVED' || course.courseState === 'PROVISIONED'
        ? 'ACTIVE'
        : 'ARCHIVED';
    setConfirmState({
      title: `${nextState === 'ACTIVE' ? 'Activate' : 'Archive'} "${course.name}"?`,
      description:
        nextState === 'ACTIVE'
          ? 'Activating makes this class visible and ready for students to participate.'
          : 'Archiving moves the class to archived courses. Students cannot submit new work.',
      confirmLabel: nextState === 'ACTIVE' ? 'Activate Class' : 'Archive Class',
      tone: nextState === 'ARCHIVED' ? 'danger' : 'primary',
      onConfirm: async () => {
        await updateCourseState(tok, course.id, nextState);
        await loadAllCourses(tok);
        showToast(`Class "${course.name}" is now ${nextState}.`);
      },
    });
  };

  const requestDeleteCourse = (course: ClassroomCourse) => {
    const tok = requireToken();
    if (!tok) return;
    setConfirmState({
      title: `Permanently delete "${course.name}"?`,
      description:
        'This action permanently deletes the course and its stream from Google Classroom and cannot be undone.',
      itemsSummary: [`Course ID: ${course.id}`, `Section: ${course.section || 'Default'}`],
      confirmLabel: 'Delete Permanently',
      tone: 'danger',
      onConfirm: async () => {
        await deleteCourse(tok, course.id);
        await loadAllCourses(tok);
        showToast(`Deleted "${course.name}".`);
      },
    });
  };

  const requestPostAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    const tok = requireToken();
    if (!tok || !selectedCourse) return;
    if (!annText.trim()) return;

    setConfirmState({
      title: `Post announcement to "${selectedCourse.name}"?`,
      description: 'All students in this Google Classroom will see this announcement in their class stream.',
      itemsSummary: [
        annText.trim().slice(0, 140),
        ...(annLinkUrl.trim() ? [`Link: ${annLinkUrl.trim()}`] : []),
      ],
      confirmLabel: 'Post Announcement',
      tone: 'primary',
      onConfirm: async () => {
        await createAnnouncement(tok, selectedCourse.id, {
          text: annText.trim(),
          linkUrl: annLinkUrl.trim() || undefined,
          linkTitle: annLinkTitle.trim() || 'Join Live Class',
        });
        setAnnText('');
        setAnnLinkUrl('');
        await loadCourseDetail(tok, selectedCourse.id, viewMode);
        showToast('Announcement posted to Google Classroom stream.');
      },
    });
  };

  const requestDeleteAnnouncement = (ann: ClassroomAnnouncement) => {
    const tok = requireToken();
    if (!tok || !selectedCourse) return;
    setConfirmState({
      title: 'Delete this class announcement?',
      description: 'The announcement will be permanently removed from Google Classroom.',
      itemsSummary: [ann.text ? ann.text.slice(0, 120) : 'Announcement item'],
      confirmLabel: 'Delete Announcement',
      tone: 'danger',
      onConfirm: async () => {
        await deleteAnnouncement(tok, selectedCourse.id, ann.id);
        await loadCourseDetail(tok, selectedCourse.id, viewMode);
        showToast('Announcement deleted.');
      },
    });
  };

  const requestCreateTopic = () => {
    const tok = requireToken();
    if (!tok || !selectedCourse || !newTopicName.trim()) return;
    const topicLabel = newTopicName.trim();
    setConfirmState({
      title: `Create topic "${topicLabel}"?`,
      description: `Adds a new Classwork topic inside "${selectedCourse.name}".`,
      confirmLabel: 'Create Topic',
      tone: 'primary',
      onConfirm: async () => {
        const created = await createTopic(tok, selectedCourse.id, topicLabel);
        setNewTopicName('');
        setCwTopicId(created.topicId);
        setMatTopicId(created.topicId);
        await loadCourseDetail(tok, selectedCourse.id, viewMode);
        showToast(`Topic "${created.name}" created.`);
      },
    });
  };

  const requestCreateAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    const tok = requireToken();
    if (!tok || !selectedCourse || !cwTitle.trim()) return;
    const pts = Number(cwPoints);
    setConfirmState({
      title: `Publish assignment "${cwTitle.trim()}"?`,
      description: `Publishes this assignment to all enrolled students in "${selectedCourse.name}".`,
      itemsSummary: [
        `Max Points: ${Number.isFinite(pts) ? pts : 0}`,
        `Due Date: ${cwDueDate}`,
      ],
      confirmLabel: 'Publish Assignment',
      tone: 'primary',
      onConfirm: async () => {
        await createCourseWork(tok, selectedCourse.id, {
          title: cwTitle.trim(),
          description: cwDesc.trim(),
          maxPoints: Number.isFinite(pts) ? pts : undefined,
          dueDateIso: cwDueDate,
          topicId: cwTopicId || undefined,
          linkUrl: cwLinkUrl.trim() || undefined,
        });
        setCwTitle('');
        setCwDesc('');
        setCwLinkUrl('');
        await loadCourseDetail(tok, selectedCourse.id, viewMode);
        showToast('Assignment published to Google Classroom.');
      },
    });
  };

  const requestDeleteAssignment = (cw: ClassroomCourseWork) => {
    const tok = requireToken();
    if (!tok || !selectedCourse) return;
    setConfirmState({
      title: `Delete assignment "${cw.title}"?`,
      description: 'Deletes this assignment and its student submission records from Google Classroom.',
      confirmLabel: 'Delete Assignment',
      tone: 'danger',
      onConfirm: async () => {
        await deleteCourseWork(tok, selectedCourse.id, cw.id);
        await loadCourseDetail(tok, selectedCourse.id, viewMode);
        showToast('Assignment removed.');
      },
    });
  };

  const requestCreateMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    const tok = requireToken();
    if (!tok || !selectedCourse || !matTitle.trim()) return;
    setConfirmState({
      title: `Publish material "${matTitle.trim()}"?`,
      description: `Shares this study resource with students in "${selectedCourse.name}".`,
      confirmLabel: 'Publish Material',
      tone: 'primary',
      onConfirm: async () => {
        await createCourseWorkMaterial(tok, selectedCourse.id, {
          title: matTitle.trim(),
          description: matDesc.trim(),
          topicId: matTopicId || undefined,
          linkUrl: matLinkUrl.trim() || undefined,
        });
        setMatTitle('');
        setMatDesc('');
        setMatLinkUrl('');
        await loadCourseDetail(tok, selectedCourse.id, viewMode);
        showToast('Study material published.');
      },
    });
  };

  const requestDeleteMaterial = (mat: ClassroomCourseWorkMaterial) => {
    const tok = requireToken();
    if (!tok || !selectedCourse) return;
    setConfirmState({
      title: `Delete material "${mat.title}"?`,
      description: 'Removes this study material from Google Classroom.',
      confirmLabel: 'Delete Material',
      tone: 'danger',
      onConfirm: async () => {
        await deleteCourseWorkMaterial(tok, selectedCourse.id, mat.id);
        await loadCourseDetail(tok, selectedCourse.id, viewMode);
        showToast('Material deleted.');
      },
    });
  };

  const handleLoadTeacherSubmissions = async (cwId: string) => {
    const tok = requireToken();
    if (!tok || !selectedCourse) return;
    if (expandedCwId === cwId) {
      setExpandedCwId(null);
      return;
    }
    setExpandedCwId(cwId);
    try {
      const subs = await listStudentSubmissions(tok, selectedCourse.id, cwId);
      setSubmissionsByCw((prev) => ({ ...prev, [cwId]: subs }));
      const nextDrafts: Record<string, string> = {};
      for (const s of subs) {
        const val = s.assignedGrade ?? s.draftGrade;
        if (typeof val === 'number') nextDrafts[s.id] = String(val);
      }
      setGradeDrafts((prev) => ({ ...prev, ...nextDrafts }));
    } catch (err) {
      handleApiError(err, 'Could not load student submissions.');
    }
  };

  const requestSaveGrade = (cw: ClassroomCourseWork, sub: ClassroomStudentSubmission, finalize: boolean) => {
    const tok = requireToken();
    if (!tok || !selectedCourse) return;
    const raw = Number(gradeDrafts[sub.id]);
    if (!Number.isFinite(raw) || raw < 0) {
      setErrorMsg('Enter a valid non-negative grade number.');
      return;
    }
    const studentObj = students.find((s) => s.userId === sub.userId);
    const sName = studentObj?.profile?.name?.fullName || sub.userId;

    setConfirmState({
      title: `${finalize ? 'Assign & Return' : 'Save Draft'} grade ${raw} for ${sName}?`,
      description: `Updates student marks on "${cw.title}" in Google Classroom.`,
      confirmLabel: finalize ? 'Return Grade' : 'Save Draft Grade',
      tone: 'primary',
      onConfirm: async () => {
        await gradeStudentSubmission(tok, selectedCourse.id, cw.id, sub.id, raw, finalize);
        const refreshed = await listStudentSubmissions(tok, selectedCourse.id, cw.id);
        setSubmissionsByCw((prev) => ({ ...prev, [cw.id]: refreshed }));
        showToast(`Saved grade ${raw} for ${sName}.`);
      },
    });
  };

  const requestSendInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const tok = requireToken();
    if (!tok || !selectedCourse) return;
    const email = inviteEmail.trim();
    if (!email || !email.includes('@')) {
      setErrorMsg('Enter a valid Google account email to invite.');
      return;
    }
    setConfirmState({
      title: `Invite ${email} as ${inviteRole === 'STUDENT' ? 'Student' : 'Co-Teacher'}?`,
      description: `Sends a Google Classroom course invitation for "${selectedCourse.name}".`,
      confirmLabel: 'Send Invitation',
      tone: 'primary',
      onConfirm: async () => {
        await createInvitation(tok, {
          courseId: selectedCourse.id,
          userId: email,
          role: inviteRole,
        });
        setInviteEmail('');
        showToast(`Invitation sent to ${email}.`);
      },
    });
  };

  const requestRemoveStudent = (person: ClassroomPerson) => {
    const tok = requireToken();
    if (!tok || !selectedCourse) return;
    const name = person.profile?.name?.fullName || person.profile?.emailAddress || person.userId;
    setConfirmState({
      title: `Remove ${name} from "${selectedCourse.name}"?`,
      description: 'Removes this student from the Google Classroom roster.',
      confirmLabel: 'Remove Student',
      tone: 'danger',
      onConfirm: async () => {
        await removeStudentFromCourse(tok, selectedCourse.id, person.userId);
        await loadCourseDetail(tok, selectedCourse.id, viewMode);
        showToast(`Removed ${name} from the class.`);
      },
    });
  };

  // === STUDENT HANDLERS ===
  const requestJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const tok = requireToken();
    if (!tok) return;
    const parsed = parseClassroomJoinInput(joinCodeInput);
    const cleanCode = parsed.code;
    if (!cleanCode) return;

    let resolvedCourseId = joinCourseIdInput.trim() || parsed.courseId;
    let resolvedCourseName = 'Google Classroom';
    if (!resolvedCourseId) {
      const dirEntry = await lookupCourseByEnrollmentCode(cleanCode);
      if (dirEntry?.courseId) {
        resolvedCourseId = dirEntry.courseId;
        resolvedCourseName = dirEntry.courseName || resolvedCourseName;
      }
    }

    if (!resolvedCourseId) {
      setNeedsManualCourseId(true);
      setErrorMsg(
        'This class code was not created inside OpenExam yet. Paste the Course ID (from the Google Classroom link or your teacher) alongside the Class Code to join.'
      );
      return;
    }

    setConfirmState({
      title: `Join "${resolvedCourseName}"?`,
      description: `You will enroll as a student using class join code "${cleanCode}".`,
      itemsSummary: [`Course ID: ${resolvedCourseId}`, `Class Code: ${cleanCode}`],
      confirmLabel: 'Join Class',
      tone: 'primary',
      onConfirm: async () => {
        await joinCourseWithCode(tok, resolvedCourseId, cleanCode);
        setJoinCodeInput('');
        setJoinCourseIdInput('');
        setNeedsManualCourseId(false);
        await loadAllCourses(tok);
        setSelectedCourseId(resolvedCourseId);
        showToast(`Joined ${resolvedCourseName} successfully!`);
      },
    });
  };

  const requestAcceptInvitation = (inv: ClassroomInvitation) => {
    const tok = requireToken();
    if (!tok) return;
    setConfirmState({
      title: `Accept class invitation (${inv.role})?`,
      description: `Enrolls your Google account into Course ID ${inv.courseId}.`,
      confirmLabel: 'Accept & Join',
      tone: 'primary',
      onConfirm: async () => {
        await acceptInvitation(tok, inv.id);
        await loadAllCourses(tok);
        setSelectedCourseId(inv.courseId);
        showToast('Joined class via invitation!');
      },
    });
  };

  const requestDeclineInvitation = (inv: ClassroomInvitation) => {
    const tok = requireToken();
    if (!tok) return;
    setConfirmState({
      title: 'Decline this class invitation?',
      description: `Declines the invitation for Course ID ${inv.courseId}.`,
      confirmLabel: 'Decline Invitation',
      tone: 'danger',
      onConfirm: async () => {
        await declineInvitation(tok, inv.id);
        await loadAllCourses(tok);
        showToast('Invitation declined.');
      },
    });
  };

  const requestAttachAndTurnIn = (cw: ClassroomCourseWork, sub: ClassroomStudentSubmission) => {
    const tok = requireToken();
    if (!tok || !selectedCourse) return;
    const linkVal = (submissionLinkDrafts[cw.id] || '').trim();
    const isAlreadyTurnedIn = sub.state === 'TURNED_IN';

    setConfirmState({
      title: isAlreadyTurnedIn
        ? `Unsubmit "${cw.title}"?`
        : `Turn in "${cw.title}" to your teacher?`,
      description: isAlreadyTurnedIn
        ? 'Reclaims your submission so you can edit or attach another link before turning in again.'
        : linkVal
          ? `Attaches your work link (${linkVal}) and marks the assignment as Turned In.`
          : 'Marks this assignment as Turned In on Google Classroom.',
      confirmLabel: isAlreadyTurnedIn ? 'Unsubmit Work' : 'Turn In Assignment',
      tone: 'primary',
      onConfirm: async () => {
        if (isAlreadyTurnedIn) {
          await reclaimStudentSubmission(tok, selectedCourse.id, cw.id, sub.id);
        } else {
          if (linkVal) {
            await addStudentSubmissionLink(tok, selectedCourse.id, cw.id, sub.id, linkVal);
          }
          await turnInStudentSubmission(tok, selectedCourse.id, cw.id, sub.id);
          setSubmissionLinkDrafts((p) => ({ ...p, [cw.id]: '' }));
        }
        await loadCourseDetail(tok, selectedCourse.id, viewMode);
        showToast(isAlreadyTurnedIn ? 'Assignment reclaimed.' : 'Assignment turned in!');
      },
    });
  };

  const teacherDisplayName =
    teachers[0]?.profile?.name?.fullName || teachers[0]?.profile?.emailAddress || 'Teacher';

  const topicMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const tp of topics) m[tp.topicId] = tp.name;
    return m;
  }, [topics]);

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <ScrollReveal3D direction="down" distancePx={54}>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--oe-line)] pb-5">
          <div className="space-y-1.5">
            <p className="text-xs font-display font-bold uppercase tracking-[0.18em] text-[var(--oe-cyan)]">
              Google Classroom Live Integration
            </p>
            <h1
              className="font-display font-extrabold text-[var(--oe-ink)]"
              style={{ fontSize: 'clamp(1.65rem, 3.2vw, 2.45rem)', textWrap: 'balance' }}
            >
              {viewMode === 'teacher'
                ? 'Host Live Classes, Publish Assignments & Grade Students'
                : 'Join Teacher Classes, Read Stream & Turn In Assignments'}
            </h1>
            <p className="text-sm text-[var(--oe-muted)] max-w-2xl">
              Real Google Classroom sync powered by Firebase Google OAuth — teachers create classes
              with live join codes, and students join directly with a class code or invitation.
            </p>
          </div>

          {/* Hub Switcher (Classroom vs Tasks/Calendar/Docs) + Role Mode Switcher */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center p-1 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-surface)]">
              <button
                type="button"
                onClick={() => setHubSection('classroom')}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-display font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  hubSection === 'classroom'
                    ? 'bg-gradient-to-r from-[#0284C7] to-[#7C3AED] text-white'
                    : 'text-[var(--oe-muted)] hover:text-[var(--oe-ink)]'
                }`}
              >
                Google Classroom
              </button>
              <button
                type="button"
                onClick={() => setHubSection('workspace')}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-display font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  hubSection === 'workspace'
                    ? 'bg-gradient-to-r from-[#0284C7] to-[#7C3AED] text-white'
                    : 'text-[var(--oe-muted)] hover:text-[var(--oe-ink)]'
                }`}
              >
                Tasks · Calendar · Docs
              </button>
            </div>

            {hubSection === 'classroom' && (
              <div className="flex items-center p-1 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-surface)]">
                <button
                  type="button"
                  onClick={() => setViewMode('teacher')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-display font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === 'teacher'
                      ? 'bg-gradient-to-r from-[#E11D48] to-[#F59E0B] text-white'
                      : 'text-[var(--oe-muted)] hover:text-[var(--oe-ink)]'
                  }`}
                >
                  Teacher ({teachingCourses.length})
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('student')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-display font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === 'student'
                      ? 'bg-[var(--oe-cyan)] text-white'
                      : 'text-[var(--oe-muted)] hover:text-[var(--oe-ink)]'
                  }`}
                >
                  Student ({studentCourses.length})
                </button>
              </div>
            )}

            {!needsAuth && accessToken && (
              <>
                <button
                  type="button"
                  onClick={() => void loadAllCourses(accessToken)}
                  disabled={loadingCourses}
                  className="oe-btn-ink min-h-[42px] px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingCourses ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleGoogleSignOut()}
                  className="oe-btn-ink min-h-[42px] px-3.5 py-2 text-xs inline-flex items-center gap-1.5 text-[var(--oe-coral)] cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Disconnect</span>
                </button>
              </>
            )}
          </div>
        </div>
      </ScrollReveal3D>

      {errorMsg && (
        <div
          role="alert"
          className="oe-win-static p-4 border border-rose-500/40 bg-rose-500/10 flex items-start justify-between gap-3 text-xs sm:text-sm text-rose-700 dark:text-rose-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-bold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {toastMsg && (
        <div className="oe-win-static p-3.5 border border-emerald-500/40 bg-emerald-500/10 flex items-center justify-between gap-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-200 font-semibold">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-xs underline cursor-pointer shrink-0"
          >
            Close
          </button>
        </div>
      )}

      {/* Auth Gate when OAuth access token is not in memory */}
      {(needsAuth || !accessToken) && (
        <ScrollReveal3D direction="up" distancePx={64}>
        <div className="oe-win-static p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-display font-bold uppercase tracking-wider text-[var(--oe-cyan)]">
              <ShieldCheck className="w-4 h-4" />
              <span>Google Classroom OAuth Connection</span>
            </div>
            <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[var(--oe-ink)]">
              Connect your Google account for Classroom, Tasks, Calendar & Docs
            </h2>
            <p className="text-sm text-[var(--oe-muted)] leading-relaxed">
              Sign in with Google once per session to sync your Google Classroom courses, Google
              Tasks study to-dos, Google Calendar exam reminders, and Google Docs study notes. Your
              access token remains strictly in active browser memory.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <GoogleSignInButton
                onClick={() => void handleGoogleSignIn()}
                disabled={isSigningIn}
                label={isSigningIn ? 'Connecting Google Classroom...' : 'Sign in with Google'}
              />
              {googleUser?.email && (
                <span className="text-xs text-[var(--oe-muted)]">
                  Previous session: {googleUser.email}
                </span>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
            <div className="p-4 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)] space-y-1">
              <p className="font-display font-bold text-sm text-[var(--oe-ink)]">
                For Teachers (Class Control)
              </p>
              <p className="text-xs text-[var(--oe-muted)] leading-relaxed">
                Create classes with a shareable join code, invite students by Gmail, post live Meet
                links & assignments, and grade submissions directly.
              </p>
            </div>
            <div className="p-4 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)] space-y-1">
              <p className="font-display font-bold text-sm text-[var(--oe-ink)]">
                For Students (Instant Class Join)
              </p>
              <p className="text-xs text-[var(--oe-muted)] leading-relaxed">
                Join with your teacher’s class code or invitation, read announcements, attach and
                turn in homework, and sync due dates to OpenExam Planner.
              </p>
            </div>
          </div>
        </div>
        </ScrollReveal3D>
      )}

      {/* Connected Google Account Bar + Main Workspace */}
      {!needsAuth && accessToken && (
        <div className="space-y-6">
          {/* Connected Account Summary Strip (clean text metadata, zero pill clutter) */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-surface)] text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              {googleUser?.photoURL ? (
                <img
                  src={googleUser.photoURL}
                  alt={googleUser.displayName || 'Google account'}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full object-cover border border-[var(--oe-line)] shrink-0"
                />
              ) : (
                <GraduationCap className="w-4 h-4 text-[var(--oe-cyan)] shrink-0" />
              )}
              <div className="min-w-0">
                <span className="font-display font-bold text-[var(--oe-ink)] truncate">
                  {googleUser?.displayName || 'Google Classroom Account'}
                </span>
                <span className="mx-1.5 text-[var(--oe-muted)]">·</span>
                <span className="text-[var(--oe-muted)] truncate">{googleUser?.email}</span>
              </div>
            </div>

            <div className="flex items-center gap-3 text-[var(--oe-muted)] font-mono tabular-nums">
              <span>{teachingCourses.length} Teaching</span>
              <span aria-hidden="true">·</span>
              <span>{studentCourses.length} Enrolled</span>
              {invitations.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[var(--oe-cyan)] font-bold">
                    {invitations.length} Invite(s)
                  </span>
                </>
              )}
            </div>
          </div>

          {hubSection === 'workspace' ? (
            <GoogleWorkspacePanel
              accessToken={accessToken}
              onAuthExpired={() => {
                setAccessToken(null);
                setNeedsAuth(true);
              }}
              studyTasks={studyTasks}
              exams={exams}
              smartNotes={smartNotes}
              onImportTaskToPlanner={onAddTask}
              onToast={showToast}
            />
          ) : (
          <>
          {/* Pending Invitations Inbox (Visible whenever user has Google Classroom invites) */}
          {invitations.length > 0 && (
            <ScrollReveal3D direction="down" distancePx={56}>
            <div className="oe-win-static p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-extrabold text-base text-[var(--oe-ink)] flex items-center gap-2">
                  <MailPlus className="w-4 h-4 text-[var(--oe-cyan)]" />
                  <span>Pending Google Classroom Invitations ({invitations.length})</span>
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {invitations.map((inv) => (
                  <div
                    key={inv.id}
                    className="p-3.5 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 text-xs space-y-0.5">
                      <p className="font-display font-bold text-sm text-[var(--oe-ink)] truncate">
                        Course ID: {inv.courseId}
                      </p>
                      <p className="text-[var(--oe-muted)]">
                        Invited as {inv.role === 'TEACHER' ? 'Co-Teacher' : 'Student'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => requestAcceptInvitation(inv)}
                        className="oe-btn-sun min-h-[38px] px-3 py-1.5 text-xs cursor-pointer whitespace-nowrap"
                      >
                        Accept & Join
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDeclineInvitation(inv)}
                        className="oe-btn-ink min-h-[38px] px-2.5 py-1.5 text-xs text-[var(--oe-coral)] cursor-pointer whitespace-nowrap"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            </ScrollReveal3D>
          )}

          {/* Teacher: Create Class Panel OR Student: Join Class by Code Panel */}
          {viewMode === 'teacher' ? (
            <ScrollReveal3D direction="left" distancePx={62}>
            <div className="oe-win-static p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-extrabold text-base sm:text-lg text-[var(--oe-ink)]">
                    Your Teaching Classes
                  </h2>
                  <p className="text-xs text-[var(--oe-muted)]">
                    Create a class to generate a join code, then select any class below to post
                    live lessons, homework, and marks.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateClass((v) => !v)}
                  className="oe-btn-coral min-h-[42px] px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {showCreateClass ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  <span>{showCreateClass ? 'Close Form' : 'Create New Class'}</span>
                </button>
              </div>

              {showCreateClass && (
                <form
                  onSubmit={requestCreateClass}
                  className="pt-4 border-t border-[var(--oe-line)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
                >
                  <input
                    required
                    type="text"
                    placeholder="Class Name * (e.g. Physics SSC 2026)"
                    value={newClassName}
                    onChange={(e) => setNewClassName(e.target.value)}
                    className="oe-input px-3.5 py-2.5 text-xs sm:text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Section / Batch (e.g. Batch A)"
                    value={newClassSection}
                    onChange={(e) => setNewClassSection(e.target.value)}
                    className="oe-input px-3.5 py-2.5 text-xs sm:text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Room or Meet Link"
                    value={newClassRoom}
                    onChange={(e) => setNewClassRoom(e.target.value)}
                    className="oe-input px-3.5 py-2.5 text-xs sm:text-sm"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Short Subject Note"
                      value={newClassDesc}
                      onChange={(e) => setNewClassDesc(e.target.value)}
                      className="oe-input px-3.5 py-2.5 text-xs sm:text-sm flex-1 min-w-0"
                    />
                    <button
                      type="submit"
                      className="oe-btn-sun min-h-[42px] px-4 py-2 text-xs cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Create
                    </button>
                  </div>
                </form>
              )}
            </div>
            </ScrollReveal3D>
          ) : (
            <ScrollReveal3D direction="left" distancePx={62}>
            <form
              onSubmit={(e) => void requestJoinByCode(e)}
              className="oe-win-static p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-extrabold text-base sm:text-lg text-[var(--oe-ink)]">
                    Join a Teacher’s Class
                  </h2>
                  <p className="text-xs text-[var(--oe-muted)]">
                    Enter your teacher’s Google Classroom join code (or paste an invite link) to
                    join immediately.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNeedsManualCourseId((v) => !v)}
                  className="text-xs font-semibold text-[var(--oe-cyan)] hover:underline text-left cursor-pointer whitespace-nowrap"
                >
                  {needsManualCourseId ? 'Hide Course ID field' : 'Have Course ID too?'}
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  required
                  type="text"
                  placeholder="Enter Class Code (e.g. abc2x9q) or Classroom link"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value)}
                  className="oe-input px-3.5 py-2.5 text-sm flex-1 font-mono"
                />
                {needsManualCourseId && (
                  <input
                    type="text"
                    placeholder="Course ID (from teacher or URL)"
                    value={joinCourseIdInput}
                    onChange={(e) => setJoinCourseIdInput(e.target.value)}
                    className="oe-input px-3.5 py-2.5 text-sm sm:w-56 font-mono"
                  />
                )}
                <button
                  type="submit"
                  className="oe-btn-sun min-h-[44px] px-5 py-2.5 text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Join Class</span>
                </button>
              </div>
            </form>
            </ScrollReveal3D>
          )}

          {/* Main 2-Zone Classroom Workspace: Left Class List | Right Active Class Stream & Tools */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Sidebar: Course Selector */}
            <ScrollReveal3D direction="left" delayMs={40} distancePx={68} className="lg:col-span-4">
            <aside className="space-y-3">
              {loadingCourses ? (
                <div className="oe-win-static p-6 flex items-center justify-center gap-2 text-sm text-[var(--oe-muted)]">
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--oe-cyan)]" />
                  <span>Loading your classes...</span>
                </div>
              ) : visibleCourses.length === 0 ? (
                <div className="oe-win-static p-6 text-center space-y-2">
                  <BookOpen className="w-7 h-7 mx-auto text-[var(--oe-muted)] opacity-70" />
                  <p className="font-display font-bold text-sm text-[var(--oe-ink)]">
                    {viewMode === 'teacher'
                      ? 'No teaching classes found yet'
                      : 'You have not joined any classes yet'}
                  </p>
                  <p className="text-xs text-[var(--oe-muted)]">
                    {viewMode === 'teacher'
                      ? 'Click "Create New Class" above to start your first live classroom.'
                      : 'Enter your teacher’s class code above or accept a pending invitation.'}
                  </p>
                </div>
              ) : (
                visibleCourses.map((course) => {
                  const active = course.id === selectedCourseId;
                  return (
                    <button
                      key={course.id}
                      type="button"
                      onClick={() => setSelectedCourseId(course.id)}
                      className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                        active
                          ? 'border-[var(--oe-cyan)] bg-[var(--oe-surface-strong)] shadow-md'
                          : 'border-[var(--oe-line)] bg-[var(--oe-surface)] hover:border-[var(--oe-cyan)]/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display font-extrabold text-sm sm:text-base text-[var(--oe-ink)] leading-snug">
                          {course.name}
                        </h3>
                        <span
                          className={`text-[11px] font-mono font-bold shrink-0 ${
                            course.courseState === 'ACTIVE'
                              ? 'text-emerald-600 dark:text-emerald-300'
                              : 'text-amber-600 dark:text-amber-300'
                          }`}
                        >
                          {course.courseState || 'ACTIVE'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--oe-muted)]">
                        <span>{course.section || 'General Batch'}</span>
                        {course.room && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-[160px]">{course.room}</span>
                          </>
                        )}
                      </div>

                      {viewMode === 'teacher' && course.enrollmentCode && (
                        <div className="pt-1 flex items-center justify-between gap-2 border-t border-[var(--oe-line)] text-xs">
                          <span className="text-[var(--oe-muted)]">Join Code</span>
                          <span className="font-mono font-bold text-[var(--oe-cyan)] tabular-nums">
                            {course.enrollmentCode}
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </aside>
            </ScrollReveal3D>

            {/* Right Main Panel: Selected Course Stream, Assignments, Materials, People */}
            <ScrollReveal3D direction="right" delayMs={70} distancePx={68} className="lg:col-span-8">
            <div className="space-y-4">
              {!selectedCourse ? (
                <div className="oe-win-static p-8 text-center text-sm text-[var(--oe-muted)]">
                  Select a class on the left to open the classroom stream, assignments, and roster.
                </div>
              ) : (
                <div className="oe-win-static p-4 sm:p-6 space-y-5">
                  {/* Course Banner Header */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[var(--oe-line)] pb-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--oe-muted)]">
                        <span>{selectedCourse.section || 'Class Stream'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{selectedCourse.courseState || 'ACTIVE'}</span>
                        {viewMode === 'student' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Teacher: {teacherDisplayName}</span>
                          </>
                        )}
                      </div>
                      <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[var(--oe-ink)]">
                        {selectedCourse.name}
                      </h2>
                      {selectedCourse.description && (
                        <p className="text-xs sm:text-sm text-[var(--oe-muted)]">
                          {selectedCourse.description}
                        </p>
                      )}
                      {selectedCourse.room && /^https?:\/\//i.test(selectedCourse.room) && (
                        <a
                          href={selectedCourse.room}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--oe-cyan)] hover:underline pt-1"
                        >
                          <Video className="w-3.5 h-3.5" />
                          <span>Open Class Meet / Room Link</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {viewMode === 'teacher' && selectedCourse.enrollmentCode && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(
                              `code-${selectedCourse.id}`,
                              selectedCourse.enrollmentCode || ''
                            )
                          }
                          className="oe-btn-sun min-h-[40px] px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          {copiedKey === `code-${selectedCourse.id}` ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <ClipboardCopy className="w-3.5 h-3.5" />
                          )}
                          <span>
                            Code: <span className="font-mono">{selectedCourse.enrollmentCode}</span>
                          </span>
                        </button>
                      )}

                      {selectedCourse.alternateLink && (
                        <a
                          href={selectedCourse.alternateLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="oe-btn-ink min-h-[40px] px-3.5 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <span>Open in Google</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}

                      {viewMode === 'teacher' && (
                        <>
                          <button
                            type="button"
                            onClick={() => requestToggleCourseState(selectedCourse)}
                            title={
                              selectedCourse.courseState === 'ARCHIVED' ||
                              selectedCourse.courseState === 'PROVISIONED'
                                ? 'Activate Class'
                                : 'Archive Class'
                            }
                            className="oe-btn-ink min-h-[40px] px-3 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Archive className="w-3.5 h-3.5" />
                            <span>
                              {selectedCourse.courseState === 'ARCHIVED' ||
                              selectedCourse.courseState === 'PROVISIONED'
                                ? 'Activate'
                                : 'Archive'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDeleteCourse(selectedCourse)}
                            aria-label="Delete Course"
                            className="oe-btn-ink min-h-[40px] px-3 py-2 text-xs text-[var(--oe-coral)] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Inner Navigation Tabs */}
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-[var(--oe-line)] pb-3">
                    {(
                      [
                        { id: 'stream', label: `Stream (${announcements.length})`, icon: Megaphone },
                        { id: 'classwork', label: `Assignments (${courseWork.length})`, icon: FileText },
                        { id: 'materials', label: `Materials (${materials.length})`, icon: BookOpen },
                        {
                          id: 'people',
                          label: `People (${teachers.length + students.length})`,
                          icon: Users,
                        },
                      ] as const
                    ).map((tab) => {
                      const Icon = tab.icon;
                      const active = innerTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setInnerTab(tab.id)}
                          className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-display font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-[var(--oe-cyan)] text-white'
                              : 'bg-[var(--oe-bg-elevated)] text-[var(--oe-muted)] hover:text-[var(--oe-ink)] border border-[var(--oe-line)]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {loadingDetail && (
                    <div className="py-4 flex items-center gap-2 text-xs text-[var(--oe-muted)]">
                      <Loader2 className="w-4 h-4 animate-spin text-[var(--oe-cyan)]" />
                      <span>Syncing Google Classroom data...</span>
                    </div>
                  )}

                  {/* TAB 1: STREAM & LIVE CLASS ANNOUNCEMENTS */}
                  {innerTab === 'stream' && (
                    <div className="space-y-4">
                      {viewMode === 'teacher' && (
                        <form
                          onSubmit={requestPostAnnouncement}
                          className="p-4 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)] space-y-3"
                        >
                          <p className="text-xs font-display font-bold text-[var(--oe-ink)] flex items-center gap-1.5">
                            <Video className="w-4 h-4 text-[var(--oe-coral)]" />
                            <span>Announce Live Class or Post Notice to Students</span>
                          </p>
                          <textarea
                            required
                            rows={2}
                            placeholder="Write class instructions, topic for today's live session, or homework notice..."
                            value={annText}
                            onChange={(e) => setAnnText(e.target.value)}
                            className="oe-input w-full px-3.5 py-2.5 text-sm"
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <input
                              type="url"
                              placeholder="Optional Google Meet / YouTube / Resource URL"
                              value={annLinkUrl}
                              onChange={(e) => setAnnLinkUrl(e.target.value)}
                              className="oe-input px-3 py-2 text-xs sm:col-span-6"
                            />
                            <input
                              type="text"
                              placeholder="Link Button Title"
                              value={annLinkTitle}
                              onChange={(e) => setAnnLinkTitle(e.target.value)}
                              className="oe-input px-3 py-2 text-xs sm:col-span-3"
                            />
                            <button
                              type="submit"
                              className="oe-btn-sun min-h-[40px] px-4 py-2 text-xs inline-flex items-center justify-center gap-1.5 sm:col-span-3 cursor-pointer whitespace-nowrap"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>Post Now</span>
                            </button>
                          </div>
                        </form>
                      )}

                      {announcements.length === 0 ? (
                        <p className="text-sm text-[var(--oe-muted)] py-6 text-center">
                          No announcements in this class stream yet.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {announcements.map((ann) => (
                            <article
                              key={ann.id}
                              className="p-4 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)] space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-xs font-mono text-[var(--oe-muted)] tabular-nums">
                                  {formatShortTime(ann.creationTime)}
                                </span>
                                {viewMode === 'teacher' && (
                                  <button
                                    type="button"
                                    onClick={() => requestDeleteAnnouncement(ann)}
                                    aria-label="Delete announcement"
                                    className="text-xs text-[var(--oe-coral)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete</span>
                                  </button>
                                )}
                              </div>
                              <p className="text-sm text-[var(--oe-ink)] whitespace-pre-line leading-relaxed">
                                {ann.text || '(Attachment post)'}
                              </p>
                              {renderMaterialLinks(ann.materials)}
                            </article>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 2: ASSIGNMENTS & SUBMISSIONS / GRADING */}
                  {innerTab === 'classwork' && (
                    <div className="space-y-5">
                      {viewMode === 'teacher' && (
                        <div className="space-y-3 p-4 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)]">
                          <div className="flex flex-col sm:flex-row gap-2 pb-3 border-b border-[var(--oe-line)]">
                            <input
                              type="text"
                              placeholder="New Topic / Chapter (e.g. Chapter 3: Force)"
                              value={newTopicName}
                              onChange={(e) => setNewTopicName(e.target.value)}
                              className="oe-input px-3 py-2 text-xs flex-1"
                            />
                            <button
                              type="button"
                              onClick={requestCreateTopic}
                              className="oe-btn-ink min-h-[38px] px-3.5 py-1.5 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              <FolderPlus className="w-3.5 h-3.5" />
                              <span>Add Topic</span>
                            </button>
                          </div>

                          <form onSubmit={requestCreateAssignment} className="space-y-3">
                            <p className="text-xs font-display font-bold text-[var(--oe-ink)]">
                              Create New Assignment / Classwork
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <input
                                required
                                type="text"
                                placeholder="Assignment Title *"
                                value={cwTitle}
                                onChange={(e) => setCwTitle(e.target.value)}
                                className="oe-input px-3 py-2 text-xs sm:text-sm"
                              />
                              <select
                                value={cwTopicId}
                                onChange={(e) => setCwTopicId(e.target.value)}
                                className="oe-input px-3 py-2 text-xs sm:text-sm"
                              >
                                <option value="">No Topic</option>
                                {topics.map((tp) => (
                                  <option key={tp.topicId} value={tp.topicId}>
                                    {tp.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <textarea
                              rows={2}
                              placeholder="Instructions or questions for students..."
                              value={cwDesc}
                              onChange={(e) => setCwDesc(e.target.value)}
                              className="oe-input w-full px-3 py-2 text-xs sm:text-sm"
                            />
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                              <input
                                type="number"
                                min={0}
                                max={1000}
                                placeholder="Max Marks"
                                value={cwPoints}
                                onChange={(e) => setCwPoints(e.target.value)}
                                className="oe-input px-3 py-2 text-xs sm:col-span-3"
                              />
                              <input
                                type="date"
                                value={cwDueDate}
                                onChange={(e) => setCwDueDate(e.target.value)}
                                className="oe-input px-3 py-2 text-xs sm:col-span-4"
                              />
                              <input
                                type="url"
                                placeholder="Reference URL (optional)"
                                value={cwLinkUrl}
                                onChange={(e) => setCwLinkUrl(e.target.value)}
                                className="oe-input px-3 py-2 text-xs sm:col-span-5"
                              />
                            </div>
                            <button
                              type="submit"
                              className="oe-btn-sun min-h-[40px] px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Publish Assignment</span>
                            </button>
                          </form>
                        </div>
                      )}

                      {courseWork.length === 0 ? (
                        <p className="text-sm text-[var(--oe-muted)] py-6 text-center">
                          No assignments posted in this class yet.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {courseWork.map((cw) => {
                            const mySub = mySubmissionsByCw[cw.id];
                            const subsList = submissionsByCw[cw.id] || [];
                            const isExpanded = expandedCwId === cw.id;
                            return (
                              <div
                                key={cw.id}
                                className="p-4 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)] space-y-3"
                              >
                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                                  <div className="space-y-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--oe-muted)] tabular-nums">
                                      {cw.topicId && topicMap[cw.topicId] && (
                                        <>
                                          <span className="font-semibold text-[var(--oe-cyan)]">
                                            {topicMap[cw.topicId]}
                                          </span>
                                          <span aria-hidden="true">·</span>
                                        </>
                                      )}
                                      <span>Due: {formatDueDate(cw)}</span>
                                      {typeof cw.maxPoints === 'number' && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span>{cw.maxPoints} pts</span>
                                        </>
                                      )}
                                      {viewMode === 'student' && mySub && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span
                                            className={`font-bold ${
                                              mySub.state === 'RETURNED' || mySub.state === 'TURNED_IN'
                                                ? 'text-emerald-600 dark:text-emerald-300'
                                                : 'text-amber-600 dark:text-amber-300'
                                            }`}
                                          >
                                            {mySub.state === 'TURNED_IN'
                                              ? 'Turned In'
                                              : mySub.state === 'RETURNED'
                                                ? `Graded: ${mySub.assignedGrade ?? mySub.draftGrade ?? '—'}`
                                                : 'Assigned'}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                    <h3 className="font-display font-extrabold text-base text-[var(--oe-ink)]">
                                      {cw.title}
                                    </h3>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    {viewMode === 'teacher' ? (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => void handleLoadTeacherSubmissions(cw.id)}
                                          className="oe-btn-ink min-h-[36px] px-3 py-1.5 text-xs cursor-pointer whitespace-nowrap"
                                        >
                                          {isExpanded ? 'Hide Submissions' : 'Grade Submissions'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => requestDeleteAssignment(cw)}
                                          aria-label="Delete assignment"
                                          className="oe-btn-ink min-h-[36px] px-2.5 py-1.5 text-xs text-[var(--oe-coral)] cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </>
                                    ) : (
                                      onImportHomework && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            onImportHomework({
                                              subject: selectedCourse.name,
                                              title: cw.title,
                                              dueDate: formatDueIso(cw),
                                              done: mySub?.state === 'TURNED_IN' || mySub?.state === 'RETURNED',
                                            });
                                            showToast(`Added "${cw.title}" to your OpenExam Study Planner!`);
                                          }}
                                          className="oe-btn-ink min-h-[36px] px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                        >
                                          <CalendarPlus className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
                                          <span>Add to Planner</span>
                                        </button>
                                      )
                                    )}
                                  </div>
                                </div>

                                {cw.description && (
                                  <p className="text-xs sm:text-sm text-[var(--oe-muted)] whitespace-pre-line">
                                    {cw.description}
                                  </p>
                                )}
                                {renderMaterialLinks(cw.materials)}

                                {/* Student Turn-In Controls */}
                                {viewMode === 'student' && mySub && (
                                  <div className="pt-3 border-t border-[var(--oe-line)] flex flex-col sm:flex-row gap-2">
                                    <input
                                      type="url"
                                      placeholder="Attach Drive / Doc / Notes URL before turning in..."
                                      value={submissionLinkDrafts[cw.id] || ''}
                                      onChange={(e) =>
                                        setSubmissionLinkDrafts((p) => ({
                                          ...p,
                                          [cw.id]: e.target.value,
                                        }))
                                      }
                                      disabled={mySub.state === 'TURNED_IN'}
                                      className="oe-input px-3 py-2 text-xs flex-1"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => requestAttachAndTurnIn(cw, mySub)}
                                      className={`min-h-[38px] px-4 py-1.5 text-xs cursor-pointer whitespace-nowrap ${
                                        mySub.state === 'TURNED_IN' ? 'oe-btn-ink' : 'oe-btn-sun'
                                      }`}
                                    >
                                      {mySub.state === 'TURNED_IN' ? 'Unsubmit Work' : 'Turn In'}
                                    </button>
                                  </div>
                                )}

                                {/* Teacher Grading Drawer */}
                                {viewMode === 'teacher' && isExpanded && (
                                  <div className="pt-3 border-t border-[var(--oe-line)] space-y-2">
                                    <p className="text-xs font-display font-bold text-[var(--oe-cyan)]">
                                      Student Submissions ({subsList.length})
                                    </p>
                                    {subsList.length === 0 ? (
                                      <p className="text-xs text-[var(--oe-muted)]">
                                        No student submissions found yet.
                                      </p>
                                    ) : (
                                      <div className="space-y-2">
                                        {subsList.map((sub) => {
                                          const st = students.find((s) => s.userId === sub.userId);
                                          const stName =
                                            st?.profile?.name?.fullName ||
                                            st?.profile?.emailAddress ||
                                            sub.userId;
                                          return (
                                            <div
                                              key={sub.id}
                                              className="p-3 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                                            >
                                              <div className="space-y-1 min-w-0">
                                                <p className="font-bold text-[var(--oe-ink)] truncate">
                                                  {stName}
                                                </p>
                                                <p className="text-[var(--oe-muted)] font-mono">
                                                  Status: {sub.state}
                                                  {typeof sub.assignedGrade === 'number'
                                                    ? ` · Grade: ${sub.assignedGrade}`
                                                    : typeof sub.draftGrade === 'number'
                                                      ? ` · Draft: ${sub.draftGrade}`
                                                      : ''}
                                                </p>
                                                {renderMaterialLinks(
                                                  sub.assignmentSubmission?.attachments
                                                )}
                                              </div>
                                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                                <input
                                                  type="number"
                                                  min={0}
                                                  max={cw.maxPoints || 100}
                                                  placeholder="Marks"
                                                  value={gradeDrafts[sub.id] || ''}
                                                  onChange={(e) =>
                                                    setGradeDrafts((p) => ({
                                                      ...p,
                                                      [sub.id]: e.target.value,
                                                    }))
                                                  }
                                                  className="oe-input px-2.5 py-1.5 text-xs w-20 font-mono tabular-nums"
                                                />
                                                <button
                                                  type="button"
                                                  onClick={() => requestSaveGrade(cw, sub, false)}
                                                  className="oe-btn-ink min-h-[34px] px-3 py-1 text-xs cursor-pointer"
                                                >
                                                  Save Draft
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => requestSaveGrade(cw, sub, true)}
                                                  className="oe-btn-sun min-h-[34px] px-3 py-1 text-xs cursor-pointer"
                                                >
                                                  Return Grade
                                                </button>
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 3: STUDY MATERIALS */}
                  {innerTab === 'materials' && (
                    <div className="space-y-4">
                      {viewMode === 'teacher' && (
                        <form
                          onSubmit={requestCreateMaterial}
                          className="p-4 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)] space-y-3"
                        >
                          <p className="text-xs font-display font-bold text-[var(--oe-ink)] flex items-center gap-1.5">
                            <Link2 className="w-4 h-4 text-[var(--oe-cyan)]" />
                            <span>Share Lecture Notes, PDF, or Video Material</span>
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              required
                              type="text"
                              placeholder="Material Title *"
                              value={matTitle}
                              onChange={(e) => setMatTitle(e.target.value)}
                              className="oe-input px-3 py-2 text-xs sm:text-sm"
                            />
                            <select
                              value={matTopicId}
                              onChange={(e) => setMatTopicId(e.target.value)}
                              className="oe-input px-3 py-2 text-xs sm:text-sm"
                            >
                              <option value="">No Topic</option>
                              {topics.map((tp) => (
                                <option key={tp.topicId} value={tp.topicId}>
                                  {tp.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <input
                            type="text"
                            placeholder="Short description..."
                            value={matDesc}
                            onChange={(e) => setMatDesc(e.target.value)}
                            className="oe-input w-full px-3 py-2 text-xs sm:text-sm"
                          />
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="url"
                              placeholder="Google Drive / Slides / YouTube Lecture URL"
                              value={matLinkUrl}
                              onChange={(e) => setMatLinkUrl(e.target.value)}
                              className="oe-input px-3 py-2 text-xs flex-1"
                            />
                            <button
                              type="submit"
                              className="oe-btn-sun min-h-[40px] px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
                            >
                              Publish Material
                            </button>
                          </div>
                        </form>
                      )}

                      {materials.length === 0 ? (
                        <p className="text-sm text-[var(--oe-muted)] py-6 text-center">
                          No study materials shared yet.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {materials.map((mat) => (
                            <div
                              key={mat.id}
                              className="p-4 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)] space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  {mat.topicId && topicMap[mat.topicId] && (
                                    <p className="text-xs font-semibold text-[var(--oe-cyan)]">
                                      {topicMap[mat.topicId]}
                                    </p>
                                  )}
                                  <h3 className="font-display font-bold text-base text-[var(--oe-ink)]">
                                    {mat.title}
                                  </h3>
                                </div>
                                {viewMode === 'teacher' && (
                                  <button
                                    type="button"
                                    onClick={() => requestDeleteMaterial(mat)}
                                    className="text-xs text-[var(--oe-coral)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete</span>
                                  </button>
                                )}
                              </div>
                              {mat.description && (
                                <p className="text-xs sm:text-sm text-[var(--oe-muted)]">
                                  {mat.description}
                                </p>
                              )}
                              {renderMaterialLinks(mat.materials)}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 4: ROSTER, INVITATIONS & SHARE CODE */}
                  {innerTab === 'people' && (
                    <div className="space-y-5">
                      {viewMode === 'teacher' && (
                        <div className="p-4 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)] space-y-4">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--oe-line)]">
                            <div className="space-y-0.5 text-xs">
                              <p className="font-display font-bold text-sm text-[var(--oe-ink)]">
                                Student Join Details
                              </p>
                              <p className="text-[var(--oe-muted)]">
                                Class Code:{' '}
                                <span className="font-mono font-bold text-[var(--oe-cyan)]">
                                  {selectedCourse.enrollmentCode || 'Unavailable'}
                                </span>{' '}
                                · Course ID:{' '}
                                <span className="font-mono">{selectedCourse.id}</span>
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyText(
                                  `bundle-${selectedCourse.id}`,
                                  `Join "${selectedCourse.name}" on OpenExam Google Classroom\nClass Code: ${selectedCourse.enrollmentCode || ''}\nCourse ID: ${selectedCourse.id}\nLink: ${window.location.origin}/?cjc=${encodeURIComponent(selectedCourse.enrollmentCode || '')}&cid=${encodeURIComponent(selectedCourse.id)}`
                                )
                              }
                              className="oe-btn-ink min-h-[38px] px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              {copiedKey === `bundle-${selectedCourse.id}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                              ) : (
                                <ClipboardCopy className="w-3.5 h-3.5" />
                              )}
                              <span>Copy Student Join Link</span>
                            </button>
                          </div>

                          <form onSubmit={requestSendInvite} className="flex flex-col sm:flex-row gap-2">
                            <input
                              required
                              type="email"
                              placeholder="Invite student or co-teacher by Google email..."
                              value={inviteEmail}
                              onChange={(e) => setInviteEmail(e.target.value)}
                              className="oe-input px-3 py-2 text-xs sm:text-sm flex-1"
                            />
                            <select
                              value={inviteRole}
                              onChange={(e) =>
                                setInviteRole(e.target.value as 'STUDENT' | 'TEACHER')
                              }
                              className="oe-input px-3 py-2 text-xs sm:w-36"
                            >
                              <option value="STUDENT">Student</option>
                              <option value="TEACHER">Co-Teacher</option>
                            </select>
                            <button
                              type="submit"
                              className="oe-btn-sun min-h-[40px] px-4 py-2 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Send Invite</span>
                            </button>
                          </form>
                        </div>
                      )}

                      <div className="space-y-2">
                        <h3 className="text-xs font-display font-bold uppercase tracking-wider text-[var(--oe-cyan)]">
                          Teachers ({teachers.length})
                        </h3>
                        <div className="divide-y divide-[var(--oe-line)] rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)]">
                          {teachers.map((tch) => (
                            <div
                              key={tch.userId}
                              className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                {tch.profile?.photoUrl ? (
                                  <img
                                    src={
                                      tch.profile.photoUrl.startsWith('//')
                                        ? `https:${tch.profile.photoUrl}`
                                        : tch.profile.photoUrl
                                    }
                                    alt={tch.profile?.name?.fullName || 'Teacher'}
                                    referrerPolicy="no-referrer"
                                    className="w-7 h-7 rounded-full object-cover shrink-0"
                                  />
                                ) : (
                                  <div className="w-7 h-7 rounded-full bg-[var(--oe-cyan)]/15 text-[var(--oe-cyan)] font-bold flex items-center justify-center shrink-0">
                                    {(tch.profile?.name?.fullName || 'T').slice(0, 1)}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <p className="font-bold text-[var(--oe-ink)] truncate">
                                    {tch.profile?.name?.fullName || tch.userId}
                                  </p>
                                  {tch.profile?.emailAddress && (
                                    <p className="text-[var(--oe-muted)] truncate">
                                      {tch.profile.emailAddress}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-xs font-display font-bold uppercase tracking-wider text-[var(--oe-violet)]">
                          Enrolled Students ({students.length})
                        </h3>
                        {students.length === 0 ? (
                          <p className="text-xs text-[var(--oe-muted)] py-4">
                            No students enrolled yet. Share the Class Code or send an invitation.
                          </p>
                        ) : (
                          <div className="divide-y divide-[var(--oe-line)] rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)]">
                            {students.map((st) => (
                              <div
                                key={st.userId}
                                className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {st.profile?.photoUrl ? (
                                    <img
                                      src={
                                        st.profile.photoUrl.startsWith('//')
                                          ? `https:${st.profile.photoUrl}`
                                          : st.profile.photoUrl
                                      }
                                      alt={st.profile?.name?.fullName || 'Student'}
                                      referrerPolicy="no-referrer"
                                      className="w-7 h-7 rounded-full object-cover shrink-0"
                                    />
                                  ) : (
                                    <div className="w-7 h-7 rounded-full bg-[var(--oe-violet)]/15 text-[var(--oe-violet)] font-bold flex items-center justify-center shrink-0">
                                      {(st.profile?.name?.fullName || 'S').slice(0, 1)}
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="font-bold text-[var(--oe-ink)] truncate">
                                      {st.profile?.name?.fullName || st.userId}
                                    </p>
                                    {st.profile?.emailAddress && (
                                      <p className="text-[var(--oe-muted)] truncate">
                                        {st.profile.emailAddress}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                {viewMode === 'teacher' && (
                                  <button
                                    type="button"
                                    onClick={() => requestRemoveStudent(st)}
                                    className="text-xs text-[var(--oe-coral)] hover:underline cursor-pointer shrink-0"
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {viewMode === 'student' && onOpenPlanner && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={onOpenPlanner}
                    className="oe-btn-ink min-h-[40px] px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
                    <span>Open OpenExam Study Planner</span>
                  </button>
                </div>
              )}
            </div>
            </ScrollReveal3D>
          </div>
          </>
          )}
        </div>
      )}

      {/* Mandatory User Confirmation Dialog for all Mutating / Destructive Classroom API Operations */}
      {confirmState && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={confirmState.title}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="oe-win-static w-full max-w-md p-5 sm:p-6 space-y-4 bg-[var(--oe-bg-elevated)] text-[var(--oe-ink)]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 font-display font-extrabold text-lg">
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

            <p className="text-sm text-[var(--oe-muted)] leading-relaxed">
              {confirmState.description}
            </p>

            {confirmState.itemsSummary && confirmState.itemsSummary.length > 0 && (
              <ul className="space-y-1 text-xs font-mono p-3 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)]">
                {confirmState.itemsSummary.map((line, i) => (
                  <li key={i} className="truncate">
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
                className="oe-btn-ink min-h-[42px] px-4 py-2 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void executeConfirm()}
                className={`min-h-[42px] px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer ${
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
    </section>
  );
};
