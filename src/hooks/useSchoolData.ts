import {
  SCHOOL_DEFAULTS,
  applySchoolSettings,
  sanitizeSchool,
  type SchoolSettings,
} from '../domain/schoolSettings';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_GRADING_KEY, subjectFromTemplate } from '../domain/curriculum';
import {
  computeSubjectGrades,
  computeViewSummary,
  evaluateExamCompliance,
  evaluatePromotionStatus,
  groupGradesBySubject,
  resolveScopeSubjectRows,
} from '../domain/grading';
import { isListLoaded } from '../domain/listLoaded';
import type {
  AcademicProfile,
  GradeEntry,
  GradingKeyThresholds,
  Subject,
  SubjectComputation,
  SubjectTemplate,
  ViewScope,
} from '../domain/types';
import {
  auth,
  db,
  isFirebaseConfigured,
  signInWithGoogle,
  signOutUser,
} from '../services/firebase';
import { OperationType, handleFirestoreError, saveErrorText } from '../services/firestoreErrors';
import {
  addWahlpflichtSubject,
  buildExamSubjectSyncUpdates,
  buildRecomputedSubjectPatch,
  buildUpdatedProfileSnapshot,
  clampFinite,
  createDefaultProfile,
  deleteGrade,
  deleteSubject as deleteSubjectInFirestore,
  ensureUserWorkspaceSeeded,
  makeCustomSubjectId,
  makeSeededSubjectId,
  sanitizeGradePoints,
  saveExamGrades,
  saveGrade,
  saveProfileSettings,
  saveSubject,
  toggleArchiveSubject,
  toggleExamSubject,
  type CustomSubjectInput,
  type GradeInput,
} from '../services/gradeRepository';
import {
  loadLocalGrades,
  loadLocalProfile,
  loadLocalSubjects,
  saveLocalGrades,
  saveLocalProfile,
  saveLocalSubjects,
} from '../services/localStore';

const LOCAL_OWNER_ID = 'local';
const GUEST_OWNER_ID = 'guest';

function makeLocalRandomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function isPopupOrIframeError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code ?? '';
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/unauthorized-domain'
  );
}

export function useSchoolData() {
  const isLocalMode = !isFirebaseConfigured;

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(!isLocalMode);
  const [dataLoading, setDataLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [needsBrowserLink, setNeedsBrowserLink] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [localSubjects, setLocalSubjects] = useState<Subject[]>(() =>
    isLocalMode ? loadLocalSubjects() : []
  );
  const [localGrades, setLocalGrades] = useState<GradeEntry[]>(() =>
    isLocalMode ? loadLocalGrades() : []
  );
  const [localProfile, setLocalProfile] = useState<AcademicProfile | null>(() =>
    isLocalMode ? loadLocalProfile() : null
  );

  const [remoteSubjects, setRemoteSubjects] = useState<Subject[]>([]);
  const [remoteGrades, setRemoteGrades] = useState<GradeEntry[]>([]);
  const [remoteProfile, setRemoteProfile] = useState<AcademicProfile | null>(null);
  // Account whose list has really arrived; an empty list alone does not say that.
  const [subjectsLoadedFor, setSubjectsLoadedFor] = useState<string | null>(null);
  const [gradesLoadedFor, setGradesLoadedFor] = useState<string | null>(null);

  const [activeScope, setActiveScopeState] = useState<ViewScope>(() =>
    isLocalMode ? (loadLocalProfile()?.activeSchoolYear ?? '1') : '1'
  );

  const isEmbeddedFrame = useMemo(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  }, []);

  const localSubjectsRef = useRef<Subject[]>(localSubjects);
  const localGradesRef = useRef<GradeEntry[]>(localGrades);
  const localProfileRef = useRef<AcademicProfile | null>(localProfile);
  localSubjectsRef.current = localSubjects;
  localGradesRef.current = localGrades;
  localProfileRef.current = localProfile;

  const seededRef = useRef<string | null>(null);
  const scopeHydratedForUidRef = useRef<string | null>(null);
  const userChangedScopeRef = useRef(false);
  const activeScopeRef = useRef<ViewScope>(activeScope);
  activeScopeRef.current = activeScope;

  const commitLocalState = useCallback(
    (
      nextSubjects: Subject[],
      nextGrades: GradeEntry[],
      nextProfile: AcademicProfile
    ) => {
      localSubjectsRef.current = nextSubjects;
      localGradesRef.current = nextGrades;
      localProfileRef.current = nextProfile;
      setLocalSubjects(nextSubjects);
      setLocalGrades(nextGrades);
      setLocalProfile(nextProfile);
      saveLocalSubjects(nextSubjects);
      saveLocalGrades(nextGrades);
      saveLocalProfile(nextProfile);
    },
    []
  );

  useEffect(() => {
    if (isLocalMode || !auth || !db) {
      setAuthLoading(false);
      setDataLoading(false);
      return;
    }

    const firestore = db;
    let unsubSubjects: Unsubscribe | null = null;
    let unsubGrades: Unsubscribe | null = null;
    let unsubProfile: Unsubscribe | null = null;
    let cancelled = false;

    const cleanupListeners = () => {
      unsubSubjects?.();
      unsubGrades?.();
      unsubProfile?.();
      unsubSubjects = null;
      unsubGrades = null;
      unsubProfile = null;
    };

    const unsubAuth = onAuthStateChanged(auth, async (currentUser) => {
      cleanupListeners();
      setSubjectsLoadedFor(null);
      setGradesLoadedFor(null);
      setUser(currentUser);
      setAuthLoading(false);

      if (!currentUser) {
        seededRef.current = null;
        scopeHydratedForUidRef.current = null;
        userChangedScopeRef.current = false;
        setRemoteSubjects([]);
        setRemoteGrades([]);
        setRemoteProfile(null);
        setDataLoading(false);
        return;
      }

      setAuthError(null);
      setNeedsBrowserLink(false);
      setDataLoading(true);

      try {
        if (seededRef.current !== currentUser.uid) {
          const workspace = await ensureUserWorkspaceSeeded(currentUser.uid);
          if (cancelled) return;

          seededRef.current = currentUser.uid;
          setRemoteSubjects(workspace.subjects);
          setRemoteGrades(workspace.grades);
          setRemoteProfile(workspace.profile);
          if (
            scopeHydratedForUidRef.current !== currentUser.uid &&
            !userChangedScopeRef.current
          ) {
            scopeHydratedForUidRef.current = currentUser.uid;
            setActiveScopeState(workspace.profile.activeSchoolYear);
          }
        }

        if (cancelled) return;

        let firstSubjects = true;
        unsubSubjects = onSnapshot(
          query(collection(firestore, 'subjects'), where('ownerId', '==', currentUser.uid)),
          // Needed to hear the server confirm what the cache already said.
          { includeMetadataChanges: true },
          (snap) => {
            // docChanges() leaves out metadata-only events: those keep the list as it is.
            if (firstSubjects || snap.docChanges().length > 0) {
              firstSubjects = false;
              const list = snap.docs.map(
                (d) => ({ id: d.id, ...(d.data() as Omit<Subject, 'id'>) })
              );
              setRemoteSubjects(list);
            }
            // Stays set once complete: going offline later takes nothing away.
            if (isListLoaded(snap, currentUser.uid, auth?.currentUser?.uid)) {
              setSubjectsLoadedFor(currentUser.uid);
            }
            setDataLoading(false);
          },
          (err) => {
            setSubjectsLoadedFor(null);
            handleFirestoreError(err, OperationType.LIST, 'subjects');
          }
        );

        let firstGrades = true;
        unsubGrades = onSnapshot(
          query(collection(firestore, 'grades'), where('ownerId', '==', currentUser.uid)),
          // Needed to hear the server confirm what the cache already said.
          { includeMetadataChanges: true },
          (snap) => {
            // docChanges() leaves out metadata-only events: those keep the list as it is.
            if (firstGrades || snap.docChanges().length > 0) {
              firstGrades = false;
              const list = snap.docs.map(
                (d) => ({ id: d.id, ...(d.data() as Omit<GradeEntry, 'id'>) })
              );
              setRemoteGrades(list);
            }
            // Stays set once complete: going offline later takes nothing away.
            if (isListLoaded(snap, currentUser.uid, auth?.currentUser?.uid)) {
              setGradesLoadedFor(currentUser.uid);
            }
          },
          (err) => {
            setGradesLoadedFor(null);
            handleFirestoreError(err, OperationType.LIST, 'grades');
          }
        );

        unsubProfile = onSnapshot(
          doc(firestore, 'academicProfiles', currentUser.uid),
          (snap) => {
            if (snap.exists()) {
              const prof = snap.data() as AcademicProfile;
              setRemoteProfile(prof);
              if (
                scopeHydratedForUidRef.current !== currentUser.uid &&
                !userChangedScopeRef.current
              ) {
                scopeHydratedForUidRef.current = currentUser.uid;
                setActiveScopeState(prof.activeSchoolYear);
              }
            }
          },
          (err) =>
            handleFirestoreError(err, OperationType.GET, `academicProfiles/${currentUser.uid}`)
        );
      } catch (err) {
        if (!cancelled) {
          setDataLoading(false);
          setActionError(
            err instanceof Error
              ? 'Daten konnten nicht geladen werden. Bitte prüfe deine Verbindung.'
              : 'Unbekannter Ladefehler.'
          );
        }
      }
    });

    return () => {
      cancelled = true;
      cleanupListeners();
      unsubAuth();
    };
  }, [isLocalMode]);

  const subjects = isLocalMode ? localSubjects : user ? remoteSubjects : [];
  const grades = isLocalMode ? localGrades : user ? remoteGrades : [];
  const profile: AcademicProfile = useMemo(() => {
    if (isLocalMode) {
      return localProfile ?? createDefaultProfile(LOCAL_OWNER_ID, new Date().toISOString());
    }
    if (user && remoteProfile) return remoteProfile;
    return createDefaultProfile(user?.uid ?? GUEST_OWNER_ID, new Date().toISOString());
  }, [isLocalMode, localProfile, user, remoteProfile]);

  const school = useMemo(() => sanitizeSchool(profile.school, SCHOOL_DEFAULTS), [profile.school]);
  // During rendering, because everything below and every view calculates with it.
  applySchoolSettings(school);
  const shownScope = activeScope === 'all' && !school.finals ? '2' : activeScope;

  const dataReady =
    isLocalMode ||
    (user !== null && subjectsLoadedFor === user.uid && gradesLoadedFor === user.uid);

  const gradesBySubject = useMemo(() => groupGradesBySubject(grades), [grades]);

  const computationsBySubjectId = useMemo(() => {
    const map: Record<string, SubjectComputation> = {};
    for (const s of subjects) {
      map[s.id] = computeSubjectGrades(s, gradesBySubject[s.id] ?? []);
    }
    return map;
  }, [subjects, gradesBySubject]);

  const scopeRows = useMemo(
    () => resolveScopeSubjectRows(shownScope, subjects, computationsBySubjectId),
    [shownScope, subjects, computationsBySubjectId, school]
  );

  const summary = useMemo(
    () => computeViewSummary(shownScope, subjects, gradesBySubject),
    [shownScope, subjects, gradesBySubject]
  );

  const examCompliance = useMemo(() => evaluateExamCompliance(subjects), [subjects, school]);

  const promotionStatus = useMemo(
    () => evaluatePromotionStatus(shownScope, subjects, computationsBySubjectId),
    [shownScope, subjects, computationsBySubjectId, school]
  );

  const ensureAuthenticatedContext = useCallback(async () => {
    if (!auth) {
      throw new Error('Firebase ist nicht konfiguriert.');
    }

    let activeUser = auth.currentUser;
    let currentSubjects = remoteSubjects;
    let currentGrades = remoteGrades;
    let currentProfile = remoteProfile;

    if (!activeUser) {
      try {
        activeUser = await signInWithGoogle();
        setAuthError(null);
        setNeedsBrowserLink(false);
      } catch (err) {
        if (err instanceof Error && err.message === 'redirecting-to-localhost') {
          throw err;
        }
        const popupBlocked = isPopupOrIframeError(err);
        setNeedsBrowserLink(popupBlocked || isEmbeddedFrame);
        setAuthError(
          popupBlocked
            ? 'Das Anmeldefenster wurde blockiert oder geschlossen. Öffne die App direkt im Browser, um dich mit Google anzumelden.'
            : 'Anmeldung fehlgeschlagen. Bitte versuche es erneut.'
        );
        throw err;
      }

      const seeded = await ensureUserWorkspaceSeeded(activeUser.uid);
      seededRef.current = activeUser.uid;
      scopeHydratedForUidRef.current = activeUser.uid;
      currentSubjects = seeded.subjects;
      currentGrades = seeded.grades;
      currentProfile = seeded.profile;
      setRemoteSubjects(seeded.subjects);
      setRemoteGrades(seeded.grades);
      setRemoteProfile(seeded.profile);
    } else if (seededRef.current !== activeUser.uid) {
      const seeded = await ensureUserWorkspaceSeeded(activeUser.uid);
      seededRef.current = activeUser.uid;
      currentSubjects = seeded.subjects;
      currentGrades = seeded.grades;
      currentProfile = seeded.profile;
    }

    const syncedProfile: AcademicProfile | null = currentProfile
      ? { ...currentProfile, activeSchoolYear: activeScopeRef.current }
      : null;

    return {
      uid: activeUser.uid,
      subjects: currentSubjects,
      grades: currentGrades,
      profile: syncedProfile,
    };
  }, [remoteSubjects, remoteGrades, remoteProfile, isEmbeddedFrame]);

  const runMutation = useCallback(async (fn: () => Promise<void>): Promise<boolean> => {
    setActionError(null);
    setSaving(true);
    try {
      await fn();
      return true;
    } catch (err) {
      if (err instanceof Error && err.message === 'redirecting-to-localhost') return false;
      if (!isPopupOrIframeError(err)) {
        setActionError(saveErrorText(err));
      }
      return false;
    } finally {
      setSaving(false);
    }
  }, []);

  const signIn = useCallback(async () => {
    if (isLocalMode) return;
    setAuthError(null);
    try {
      await signInWithGoogle();
      setNeedsBrowserLink(false);
    } catch (err) {
      if (err instanceof Error && err.message === 'redirecting-to-localhost') return;
      const popupBlocked = isPopupOrIframeError(err);
      setNeedsBrowserLink(popupBlocked || isEmbeddedFrame);
      setAuthError(
        popupBlocked
          ? 'Das Anmeldefenster wurde blockiert oder geschlossen. Öffne die App direkt im Browser, um dich mit Google anzumelden.'
          : 'Anmeldung fehlgeschlagen. Bitte versuche es erneut.'
      );
    }
  }, [isLocalMode, isEmbeddedFrame]);

  const signOut = useCallback(async () => {
    setActionError(null);
    await signOutUser();
  }, []);

  const setActiveScope = useCallback(
    (scope: ViewScope) => {
      userChangedScopeRef.current = true;
      activeScopeRef.current = scope;
      setActiveScopeState(scope);

      if (isLocalMode) {
        const nowIso = new Date().toISOString();
        const nextProfile = buildUpdatedProfileSnapshot(
          LOCAL_OWNER_ID,
          localProfileRef.current,
          localSubjectsRef.current,
          localGradesRef.current,
          nowIso,
          { activeSchoolYear: scope }
        );
        localProfileRef.current = nextProfile;
        setLocalProfile(nextProfile);
        saveLocalProfile(nextProfile);
        return;
      }

      if (auth?.currentUser) {
        void saveProfileSettings(
          auth.currentUser.uid,
          { activeSchoolYear: scope },
          remoteSubjects,
          remoteGrades,
          remoteProfile
        ).catch(() => {
          // Non-blocking UI scope preference sync
        });
      }
    },
    [isLocalMode, remoteSubjects, remoteGrades, remoteProfile]
  );

  const addOrUpdateGrade = useCallback(
    (input: GradeInput): Promise<boolean> =>
      runMutation(async () => {
        if (isLocalMode) {
          const nowIso = new Date().toISOString();
          const curSubjects = localSubjectsRef.current;
          const curGrades = localGradesRef.current;
          const curProfile = localProfileRef.current
            ? { ...localProfileRef.current, activeSchoolYear: activeScopeRef.current }
            : null;

          const subject = curSubjects.find((s) => s.id === input.subjectId);
          if (!subject) {
            throw new Error(`Subject ${input.subjectId} not found`);
          }

          const existing = input.id ? curGrades.find((g) => g.id === input.id) : undefined;
          const gradeId = existing ? existing.id : `${LOCAL_OWNER_ID}_grade_${makeLocalRandomId()}`;
          const cleanValue = Math.round(clampFinite(input.value, 1, 6, 4));
          const { achievedPoints, maxPoints } = sanitizeGradePoints(
            input.achievedPoints,
            input.maxPoints
          );

          const record: GradeEntry = {
            id: gradeId,
            ownerId: LOCAL_OWNER_ID,
            subjectId: subject.id,
            schoolYear: subject.schoolYear,
            type: input.type,
            value: cleanValue,
            title:
              input.title.trim().slice(0, 100) ||
              (input.type === 'SA' ? 'Schulaufgabe' : 'Ex'),
            date: input.date.slice(0, 20),
            achievedPoints,
            maxPoints,
            note: input.note ? input.note.trim().slice(0, 300) || null : null,
            createdAt: existing?.createdAt ?? nowIso,
            updatedAt: nowIso,
          };

          const nextGrades = existing
            ? curGrades.map((g) => (g.id === gradeId ? record : g))
            : [...curGrades, record];
          const subjectGrades = nextGrades.filter((g) => g.subjectId === subject.id);
          const subjectPatch = buildRecomputedSubjectPatch(subject, subjectGrades, nowIso);
          const nextSubjects = curSubjects.map((s) =>
            s.id === subject.id ? { ...s, ...subjectPatch } : s
          );
          const nextProfile = buildUpdatedProfileSnapshot(
            LOCAL_OWNER_ID,
            curProfile,
            nextSubjects,
            nextGrades,
            nowIso
          );
          commitLocalState(nextSubjects, nextGrades, nextProfile);
          return;
        }

        const ctx = await ensureAuthenticatedContext();
        await saveGrade(ctx.uid, input, ctx.subjects, ctx.grades, ctx.profile);
      }),
    [isLocalMode, runMutation, commitLocalState, ensureAuthenticatedContext]
  );

  const removeGrade = useCallback(
    (gradeId: string): Promise<boolean> =>
      runMutation(async () => {
        if (isLocalMode) {
          const nowIso = new Date().toISOString();
          const curSubjects = localSubjectsRef.current;
          const curGrades = localGradesRef.current;
          const curProfile = localProfileRef.current
            ? { ...localProfileRef.current, activeSchoolYear: activeScopeRef.current }
            : null;

          const existing = curGrades.find((g) => g.id === gradeId);
          if (!existing) return;

          const nextGrades = curGrades.filter((g) => g.id !== gradeId);
          const nextSubjects = curSubjects.map((s) => {
            if (s.id !== existing.subjectId) return s;
            const patch = buildRecomputedSubjectPatch(
              s,
              nextGrades.filter((g) => g.subjectId === s.id),
              nowIso
            );
            return { ...s, ...patch };
          });
          const nextProfile = buildUpdatedProfileSnapshot(
            LOCAL_OWNER_ID,
            curProfile,
            nextSubjects,
            nextGrades,
            nowIso
          );
          commitLocalState(nextSubjects, nextGrades, nextProfile);
          return;
        }

        const ctx = await ensureAuthenticatedContext();
        await deleteGrade(ctx.uid, gradeId, ctx.subjects, ctx.grades, ctx.profile);
      }),
    [isLocalMode, runMutation, commitLocalState, ensureAuthenticatedContext]
  );

  const addOrUpdateSubject = useCallback(
    (input: CustomSubjectInput): Promise<boolean> =>
      runMutation(async () => {
        if (isLocalMode) {
          const nowIso = new Date().toISOString();
          const curSubjects = localSubjectsRef.current;
          const curGrades = localGradesRef.current;
          const curProfile = localProfileRef.current
            ? { ...localProfileRef.current, activeSchoolYear: activeScopeRef.current }
            : null;

          const existing = input.id
            ? curSubjects.find((s) => s.id === input.id)
            : undefined;
          const subjectId = existing
            ? existing.id
            : makeCustomSubjectId(LOCAL_OWNER_ID, makeLocalRandomId());

          const resolvedSchoolYear = existing?.schoolYear ?? input.schoolYear;
          const weightSA = Math.round(clampFinite(input.weightSA, 0, 10, 2));
          const weightEx = Math.round(clampFinite(input.weightEx, 0, 10, 1));
          const baseSubject: Subject = {
            id: subjectId,
            ownerId: LOCAL_OWNER_ID,
            templateKey: existing?.templateKey ?? null,
            schoolYear: resolvedSchoolYear,
            name: input.name.trim().slice(0, 100),
            shortName: (input.shortName.trim() || input.name.trim().slice(0, 4))
              .toUpperCase()
              .slice(0, 12),
            category: input.category,
            weeklyHours: clampFinite(input.weeklyHours, 0.5, 20, 2),
            closesInYear1: resolvedSchoolYear === 1 ? input.closesInYear1 : false,
            isPromotionSubject: input.isPromotionSubject,
            isExamEligible: input.isExamEligible,
            isExamSubject: input.isExamSubject,
            weightSA,
            weightEx,
            sortOrder: existing?.sortOrder ?? 200 + curSubjects.length,
            archived: existing?.archived ?? false,
            examWrittenGrade: input.isExamSubject
              ? (existing?.examWrittenGrade ?? null)
              : null,
            examOralGrade: input.isExamSubject
              ? (existing?.examOralGrade ?? null)
              : null,
            computedSaAvg: existing?.computedSaAvg ?? null,
            computedExAvg: existing?.computedExAvg ?? null,
            computedExactAvg: existing?.computedExactAvg ?? null,
            computedFinalGrade: existing?.computedFinalGrade ?? null,
            computedExamFinalGrade: existing?.computedExamFinalGrade ?? null,
            gradeCount: existing?.gradeCount ?? 0,
            createdAt: existing?.createdAt ?? nowIso,
            updatedAt: nowIso,
          };

          const patch = buildRecomputedSubjectPatch(
            baseSubject,
            curGrades.filter((g) => g.subjectId === subjectId),
            nowIso
          );
          const fullSubject: Subject = { ...baseSubject, ...patch };

          const syncedPeers =
            existing &&
            existing.isExamSubject !== input.isExamSubject
              ? buildExamSubjectSyncUpdates(
                  existing.id,
                  input.isExamSubject,
                  curSubjects
                ).filter((p) => p.id !== existing.id)
              : [];

          let nextSubjects = existing
            ? curSubjects.map((s) => (s.id === fullSubject.id ? fullSubject : s))
            : [...curSubjects, fullSubject];

          for (const peer of syncedPeers) {
            const peerPatch = buildRecomputedSubjectPatch(
              peer,
              curGrades.filter((g) => g.subjectId === peer.id),
              nowIso
            );
            const updatedPeer = { ...peer, ...peerPatch };
            nextSubjects = nextSubjects.map((s) =>
              s.id === peer.id ? updatedPeer : s
            );
          }

          const nextProfile = buildUpdatedProfileSnapshot(
            LOCAL_OWNER_ID,
            curProfile,
            nextSubjects,
            curGrades,
            nowIso
          );
          commitLocalState(nextSubjects, curGrades, nextProfile);
          return;
        }

        const ctx = await ensureAuthenticatedContext();
        await saveSubject(ctx.uid, input, ctx.subjects, ctx.grades, ctx.profile);
      }),
    [isLocalMode, runMutation, commitLocalState, ensureAuthenticatedContext]
  );

  const addWahlpflicht = useCallback(
    (template: SubjectTemplate, weeklyHours: number): Promise<boolean> =>
      runMutation(async () => {
        if (isLocalMode) {
          const nowIso = new Date().toISOString();
          const curSubjects = localSubjectsRef.current;
          const curGrades = localGradesRef.current;
          const curProfile = localProfileRef.current
            ? { ...localProfileRef.current, activeSchoolYear: activeScopeRef.current }
            : null;

          const id = makeSeededSubjectId(
            LOCAL_OWNER_ID,
            template.schoolYear,
            template.templateKey
          );
          const existing = curSubjects.find((s) => s.id === id);
          const cleanHours = clampFinite(weeklyHours, 0.5, 20, template.weeklyHours);
          const subject: Subject = existing
            ? { ...existing, weeklyHours: cleanHours, archived: false, updatedAt: nowIso }
            : {
                id,
                ...subjectFromTemplate(template, LOCAL_OWNER_ID, nowIso, {
                  weeklyHours: cleanHours,
                }),
              };

          const nextSubjects = existing
            ? curSubjects.map((s) => (s.id === id ? subject : s))
            : [...curSubjects, subject];
          const nextProfile = buildUpdatedProfileSnapshot(
            LOCAL_OWNER_ID,
            curProfile,
            nextSubjects,
            curGrades,
            nowIso
          );
          commitLocalState(nextSubjects, curGrades, nextProfile);
          return;
        }

        const ctx = await ensureAuthenticatedContext();
        await addWahlpflichtSubject(
          ctx.uid,
          template,
          weeklyHours,
          ctx.subjects,
          ctx.grades,
          ctx.profile
        );
      }),
    [isLocalMode, runMutation, commitLocalState, ensureAuthenticatedContext]
  );

  const deleteSubject = useCallback(
    (subjectId: string): Promise<boolean> =>
      runMutation(async () => {
        if (isLocalMode) {
          const nowIso = new Date().toISOString();
          const curSubjects = localSubjectsRef.current;
          const curGrades = localGradesRef.current;
          const curProfile = localProfileRef.current
            ? { ...localProfileRef.current, activeSchoolYear: activeScopeRef.current }
            : null;

          if (!curSubjects.some((s) => s.id === subjectId)) return;

          const nextSubjects = curSubjects.filter((s) => s.id !== subjectId);
          const nextGrades = curGrades.filter((g) => g.subjectId !== subjectId);
          const nextProfile = buildUpdatedProfileSnapshot(
            LOCAL_OWNER_ID,
            curProfile,
            nextSubjects,
            nextGrades,
            nowIso
          );
          commitLocalState(nextSubjects, nextGrades, nextProfile);
          return;
        }

        const ctx = await ensureAuthenticatedContext();
        await deleteSubjectInFirestore(
          ctx.uid,
          subjectId,
          ctx.subjects,
          ctx.grades,
          ctx.profile
        );
      }),
    [isLocalMode, runMutation, commitLocalState, ensureAuthenticatedContext]
  );

  const setExamSubject = useCallback(
    (subjectId: string, isExamSubject: boolean): Promise<boolean> =>
      runMutation(async () => {
        if (isLocalMode) {
          const nowIso = new Date().toISOString();
          const curSubjects = localSubjectsRef.current;
          const curGrades = localGradesRef.current;
          const curProfile = localProfileRef.current
            ? { ...localProfileRef.current, activeSchoolYear: activeScopeRef.current }
            : null;

          const synced = buildExamSubjectSyncUpdates(subjectId, isExamSubject, curSubjects);
          if (synced.length === 0) return;

          const updatedMap = new Map<string, Subject>();
          for (const s of synced) {
            const patch = buildRecomputedSubjectPatch(
              s,
              curGrades.filter((g) => g.subjectId === s.id),
              nowIso
            );
            updatedMap.set(s.id, { ...s, ...patch });
          }

          const nextSubjects = curSubjects.map((s) => updatedMap.get(s.id) ?? s);
          const nextProfile = buildUpdatedProfileSnapshot(
            LOCAL_OWNER_ID,
            curProfile,
            nextSubjects,
            curGrades,
            nowIso
          );
          commitLocalState(nextSubjects, curGrades, nextProfile);
          return;
        }

        const ctx = await ensureAuthenticatedContext();
        await toggleExamSubject(
          ctx.uid,
          subjectId,
          isExamSubject,
          ctx.subjects,
          ctx.grades,
          ctx.profile
        );
      }),
    [isLocalMode, runMutation, commitLocalState, ensureAuthenticatedContext]
  );

  const setSubjectArchived = useCallback(
    (subjectId: string, archived: boolean): Promise<boolean> =>
      runMutation(async () => {
        if (isLocalMode) {
          const nowIso = new Date().toISOString();
          const curSubjects = localSubjectsRef.current;
          const curGrades = localGradesRef.current;
          const curProfile = localProfileRef.current
            ? { ...localProfileRef.current, activeSchoolYear: activeScopeRef.current }
            : null;

          const nextSubjects = curSubjects.map((s) =>
            s.id === subjectId ? { ...s, archived, updatedAt: nowIso } : s
          );
          const nextProfile = buildUpdatedProfileSnapshot(
            LOCAL_OWNER_ID,
            curProfile,
            nextSubjects,
            curGrades,
            nowIso
          );
          commitLocalState(nextSubjects, curGrades, nextProfile);
          return;
        }

        const ctx = await ensureAuthenticatedContext();
        await toggleArchiveSubject(
          ctx.uid,
          subjectId,
          archived,
          ctx.subjects,
          ctx.grades,
          ctx.profile
        );
      }),
    [isLocalMode, runMutation, commitLocalState, ensureAuthenticatedContext]
  );

  const updateExamGrades = useCallback(
    (subjectId: string, written: number | null, oral: number | null): Promise<boolean> =>
      runMutation(async () => {
        if (isLocalMode) {
          const nowIso = new Date().toISOString();
          const curSubjects = localSubjectsRef.current;
          const curGrades = localGradesRef.current;
          const curProfile = localProfileRef.current
            ? { ...localProfileRef.current, activeSchoolYear: activeScopeRef.current }
            : null;

          const target = curSubjects.find((s) => s.id === subjectId);
          if (!target) return;

          const cleanWritten =
            written === null ? null : Math.round(clampFinite(written, 1, 6, 4));
          const cleanOral =
            cleanWritten === null || oral === null
              ? null
              : Math.round(clampFinite(oral, 1, 6, 4));

          const mutated: Subject = {
            ...target,
            examWrittenGrade: cleanWritten,
            examOralGrade: cleanOral,
          };
          const patch = buildRecomputedSubjectPatch(
            mutated,
            curGrades.filter((g) => g.subjectId === subjectId),
            nowIso
          );
          const updated: Subject = { ...mutated, ...patch };
          const nextSubjects = curSubjects.map((s) =>
            s.id === subjectId ? updated : s
          );
          const nextProfile = buildUpdatedProfileSnapshot(
            LOCAL_OWNER_ID,
            curProfile,
            nextSubjects,
            curGrades,
            nowIso
          );
          commitLocalState(nextSubjects, curGrades, nextProfile);
          return;
        }

        const ctx = await ensureAuthenticatedContext();
        await saveExamGrades(
          ctx.uid,
          subjectId,
          written,
          oral,
          ctx.subjects,
          ctx.grades,
          ctx.profile
        );
      }),
    [isLocalMode, runMutation, commitLocalState, ensureAuthenticatedContext]
  );

  const updateSettings = useCallback(
    (
      patch: { gradingKeyThresholds: GradingKeyThresholds } | { school: SchoolSettings }
    ): Promise<boolean> =>
      runMutation(async () => {
        if (isLocalMode) {
          const nowIso = new Date().toISOString();
          const curSubjects = localSubjectsRef.current;
          const curGrades = localGradesRef.current;
          const curProfile = localProfileRef.current
            ? { ...localProfileRef.current, activeSchoolYear: activeScopeRef.current }
            : null;

          const nextProfile = buildUpdatedProfileSnapshot(
            LOCAL_OWNER_ID,
            curProfile,
            curSubjects,
            curGrades,
            nowIso,
            patch
          );
          commitLocalState(curSubjects, curGrades, nextProfile);
          return;
        }

        const ctx = await ensureAuthenticatedContext();
        await saveProfileSettings(
          ctx.uid,
          patch,
          ctx.subjects,
          ctx.grades,
          ctx.profile
        );
      }),
    [isLocalMode, runMutation, commitLocalState, ensureAuthenticatedContext]
  );

  return {
    user,
    isLocalMode,
    authLoading,
    dataLoading,
    dataReady,
    saving,
    authError,
    needsBrowserLink,
    actionError,
    clearActionError: () => setActionError(null),
    isEmbeddedFrame,
    subjects,
    grades,
    gradesBySubject,
    profile,
    gradingKey: profile.gradingKeyThresholds ?? DEFAULT_GRADING_KEY,
    school,
    activeScope: shownScope,
    setActiveScope,
    scopeRows,
    summary,
    examCompliance,
    promotionStatus,
    computationsBySubjectId,
    actions: {
      signIn,
      signOut,
      addOrUpdateGrade,
      removeGrade,
      addOrUpdateSubject,
      addWahlpflicht,
      deleteSubject,
      setExamSubject,
      setSubjectArchived,
      updateExamGrades,
      updateGradingKey: (gradingKeyThresholds: GradingKeyThresholds) =>
        updateSettings({ gradingKeyThresholds }),
      updateSchool: (next: SchoolSettings) => updateSettings({ school: next }),
    },
  };
}
