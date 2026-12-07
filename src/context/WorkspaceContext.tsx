import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  clearCachedGmailToken,
  db,
  getCachedGmailToken,
  handleFirestoreError,
  OperationType,
  parseGoogleOAuthError,
  signInWithGoogleWorkspace,
  signInWithOrdinaryGoogle,
  signOutFirebase,
  subscribeFirebaseAuth,
  testFirestoreConnection,
  type OAuthConnectError,
} from '../lib/firebase';
import type {
  AccessibilitySettings,
  College,
  CommunicationLog,
  CrmPipelineEntry,
  CrmStage,
  FollowUpTask,
  LanguageRegionSettings,
  OpportunityScoreResult,
  OutreachChannel,
  OutreachDirection,
  OutreachStatus,
  Proposal,
  ThemeMode,
  TrainingProgram,
  UserSessionProfile,
} from '../types/campus';

export type WorkspaceTab =
  | 'home'
  | 'discover'
  | 'college'
  | 'scores'
  | 'placements'
  | 'compare'
  | 'outreach'
  | 'crm'
  | 'insights'
  | 'profile';

export interface DiscoverySearchSeed {
  query?: string;
  state?: string;
  type?: string;
  branch?: string;
}

const PROFILE_STORAGE_KEY = 'campusintel_user_profile';
const THEME_STORAGE_KEY = 'campusintel_theme_mode';
const ACCESSIBILITY_STORAGE_KEY = 'campusintel_accessibility';
const REGION_STORAGE_KEY = 'campusintel_language_region';

export const DEFAULT_INSTITUTIONAL_OFFICER: Omit<UserSessionProfile, 'signedIn' | 'authMethod' | 'onboardingCompleted'> = {
  displayName: 'Dr. Ananya Rao',
  email: 'officer.tpo@he-directorate.gov.in',
  designation: 'State Institutional Partnership & Placement Officer',
  department: 'Directorate of Technical Education & Employability',
  organization: 'National Higher Education Skill & Placement Mission',
  careerFocus: 'Core & Emerging Engineering Placements',
  bio: 'Coordinating multi-year institutional placement analytics, industry-aligned skill readiness tracks, and verified academic outreach across accredited engineering campuses.',
  photoDataUrl: null,
};

function loadJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

interface WorkspaceContextValue {
  activeTab: WorkspaceTab;
  setActiveTab: (tab: WorkspaceTab) => void;
  selectedCollegeId: string;
  setSelectedCollegeId: (id: string) => void;
  selectedBranch: string;
  setSelectedBranch: (branch: string) => void;
  selectedAcademicYear: string;
  setSelectedAcademicYear: (year: string) => void;
  compareCollegeId: string;
  setCompareCollegeId: (id: string) => void;
  collegeSubTab: 'overview' | 'branches' | 'placements' | 'map' | 'contacts' | 'score' | 'proposal';
  setCollegeSubTab: (tab: 'overview' | 'branches' | 'placements' | 'map' | 'contacts' | 'score' | 'proposal') => void;
  openCollegeProfile: (
    collegeId: string,
    subTab?: 'overview' | 'branches' | 'placements' | 'map' | 'contacts' | 'score' | 'proposal',
  ) => void;
  openOutreachForCollege: (collegeId: string, branch?: string) => void;
  discoverySeed: DiscoverySearchSeed | null;
  setDiscoverySeed: (seed: DiscoverySearchSeed | null) => void;

  colleges: College[];
  scores: OpportunityScoreResult[];
  trainingCatalog: TrainingProgram[];
  proposals: Proposal[];
  communicationLogs: CommunicationLog[];
  crmPipeline: CrmPipelineEntry[];
  followups: FollowUpTask[];
  loadingWorkspace: boolean;
  refreshWorkspace: () => Promise<void>;

  // Session Profile, Onboarding, Theme & Accessibility
  sessionProfile: UserSessionProfile | null;
  signInWithEmailProfile: (params: { displayName: string; email: string }) => void;
  completeOnboarding: (params: {
    designation: string;
    department: string;
    organization: string;
    careerFocus?: string;
    bio?: string;
  }) => void;
  updateSessionProfile: (updates: Partial<UserSessionProfile>) => void;
  signOutSession: () => Promise<void>;
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  accessibility: AccessibilitySettings;
  setAccessibility: (settings: AccessibilitySettings) => void;
  languageRegion: LanguageRegionSettings;
  setLanguageRegion: (settings: LanguageRegionSettings) => void;
  liveAnnouncement: string;
  announce: (msg: string) => void;

  // Auth & Gmail OAuth
  authReady: boolean;
  firebaseUser: User | null;
  gmailAccessToken: string | null;
  oauthError: OAuthConnectError | null;
  clearOAuthError: () => void;
  signInWithGoogleAccount: () => Promise<{ ok: boolean; error?: OAuthConnectError }>;
  connectGmailWorkspace: () => Promise<{ ok: boolean; error?: OAuthConnectError }>;
  disconnectGmailWorkspace: () => Promise<void>;
  firestoreConnected: boolean;
  firestoreLiveSynced: boolean;

  // Live Mutations (SQLite + Firestore synced when signed in)
  createOrUpdateOutreachLog: (log: Omit<CommunicationLog, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => Promise<CommunicationLog>;
  updateOutreachLog: (
    id: string,
    updates: Partial<Pick<CommunicationLog, 'status' | 'subjectOrTitle' | 'content' | 'notes' | 'callOutcome' | 'direction'>>,
  ) => Promise<void>;
  deleteOutreachLog: (id: string) => Promise<void>;
  updateCrmEntry: (
    collegeId: string,
    updates: Partial<Pick<CrmPipelineEntry, 'stage' | 'priority' | 'nextFollowUpDate' | 'notes' | 'doNotContact'>>,
  ) => Promise<void>;
  createFollowUp: (task: {
    collegeId: string;
    collegeName: string;
    branch: string;
    title: string;
    dueDate: string;
    dueTime: string;
    channel: OutreachChannel;
    priority: 'High' | 'Medium' | 'Low';
    notes?: string;
  }) => Promise<FollowUpTask>;
  toggleFollowUpStatus: (id: string, status: 'Pending' | 'Completed') => Promise<void>;
  deleteFollowUp: (id: string) => Promise<void>;
  saveProposalMeta: (proposal: Proposal) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function sanitizeFirestoreId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('home');
  const [selectedCollegeId, setSelectedCollegeId] = useState<string>('vnrvjiet-hyderabad');
  const [selectedBranch, setSelectedBranch] = useState<string>('ECE');
  const [selectedAcademicYear, setSelectedAcademicYear] = useState<string>('2024-25');
  const [compareCollegeId, setCompareCollegeId] = useState<string>('cbit-hyderabad');
  const [collegeSubTab, setCollegeSubTab] = useState<
    'overview' | 'branches' | 'placements' | 'map' | 'contacts' | 'score' | 'proposal'
  >('overview');
  const [discoverySeed, setDiscoverySeed] = useState<DiscoverySearchSeed | null>(null);

  const [sessionProfile, setSessionProfile] = useState<UserSessionProfile | null>(() => {
    try {
      const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as UserSessionProfile;
      return parsed && parsed.signedIn ? parsed : null;
    } catch {
      return null;
    }
  });

  const [theme, setThemeState] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      return saved === 'light' ? 'light' : 'default';
    } catch {
      return 'default';
    }
  });

  const [accessibility, setAccessibilityState] = useState<AccessibilitySettings>(() =>
    loadJsonStorage<AccessibilitySettings>(ACCESSIBILITY_STORAGE_KEY, {
      textScale: 'standard',
      highContrast: false,
      reducedMotion: false,
    }),
  );

  const [languageRegion, setLanguageRegionState] = useState<LanguageRegionSettings>(() =>
    loadJsonStorage<LanguageRegionSettings>(REGION_STORAGE_KEY, {
      language: 'English (India)',
      region: 'India (IST · UTC+05:30)',
      dateFormat: 'DD MMM YYYY',
    }),
  );

  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');

  const [colleges, setColleges] = useState<College[]>([]);
  const [scores, setScores] = useState<OpportunityScoreResult[]>([]);
  const [trainingCatalog, setTrainingCatalog] = useState<TrainingProgram[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [sqlLogs, setSqlLogs] = useState<CommunicationLog[]>([]);
  const [fsLogs, setFsLogs] = useState<CommunicationLog[]>([]);
  const [sqlPipeline, setSqlPipeline] = useState<CrmPipelineEntry[]>([]);
  const [fsPipeline, setFsPipeline] = useState<Record<string, Partial<CrmPipelineEntry>>>({});
  const [sqlFollowups, setSqlFollowups] = useState<FollowUpTask[]>([]);
  const [fsFollowups, setFsFollowups] = useState<FollowUpTask[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = useState<boolean>(true);

  const [authReady, setAuthReady] = useState<boolean>(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [gmailAccessToken, setGmailAccessToken] = useState<string | null>(getCachedGmailToken());
  const [oauthError, setOAuthError] = useState<OAuthConnectError | null>(null);
  const [firestoreConnected, setFirestoreConnected] = useState<boolean>(false);
  const [firestoreLiveSynced, setFirestoreLiveSynced] = useState<boolean>(false);

  // Sync HTML attributes for Default/Light themes and Accessibility settings
  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute('data-theme', theme === 'light' ? 'light' : 'default');
    html.setAttribute('data-text-scale', accessibility.textScale);
    html.setAttribute('data-high-contrast', String(accessibility.highContrast));
    html.setAttribute('data-reduced-motion', String(accessibility.reducedMotion));
  }, [theme, accessibility]);

  const persistSessionProfile = useCallback((next: UserSessionProfile | null) => {
    setSessionProfile(next);
    try {
      if (next) {
        window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
      } else {
        window.localStorage.removeItem(PROFILE_STORAGE_KEY);
      }
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => {
    const safeMode: ThemeMode = mode === 'light' ? 'light' : 'default';
    setThemeState(safeMode);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, safeMode);
    } catch {
      // ignore
    }
  }, []);

  const setAccessibility = useCallback((settings: AccessibilitySettings) => {
    setAccessibilityState(settings);
    try {
      window.localStorage.setItem(ACCESSIBILITY_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, []);

  const setLanguageRegion = useCallback((settings: LanguageRegionSettings) => {
    setLanguageRegionState(settings);
    try {
      window.localStorage.setItem(REGION_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, []);

  const announce = useCallback((msg: string) => {
    setLiveAnnouncement(msg);
  }, []);

  const refreshWorkspace = useCallback(async () => {
    try {
      const [colRes, scoreRes, propRes, logRes, crmRes, fuRes] = await Promise.all([
        fetch('/api/colleges?limit=100'),
        fetch('/api/scores'),
        fetch('/api/proposals'),
        fetch('/api/outreach/logs'),
        fetch('/api/pipeline'),
        fetch('/api/followups'),
      ]);

      if (colRes.ok) {
        const d = await colRes.json();
        setColleges(d.colleges || []);
      }
      if (scoreRes.ok) {
        const d = await scoreRes.json();
        setScores(d.scores || []);
        setTrainingCatalog(d.catalog || []);
      }
      if (propRes.ok) {
        const d = await propRes.json();
        setProposals(d.proposals || []);
      }
      if (logRes.ok) {
        const d = await logRes.json();
        setSqlLogs(d.logs || []);
      }
      if (crmRes.ok) {
        const d = await crmRes.json();
        setSqlPipeline(d.pipeline || []);
      }
      if (fuRes.ok) {
        const d = await fuRes.json();
        setSqlFollowups(d.followups || []);
      }
    } catch (err) {
      console.error('Failed to refresh workspace data:', err);
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    refreshWorkspace();
    testFirestoreConnection().then((res) => setFirestoreConnected(res.connected));
    const unsubAuth = subscribeFirebaseAuth(({ ready, user, accessToken }) => {
      setAuthReady(ready);
      setFirebaseUser(user);
      setGmailAccessToken(accessToken || getCachedGmailToken());
      if (user) {
        setSessionProfile((prev) => {
          if (prev?.signedIn && prev.email) return prev;
          const merged: UserSessionProfile = {
            signedIn: true,
            authMethod: 'google',
            displayName: user.displayName || prev?.displayName || 'Institutional Officer',
            email: user.email || prev?.email || '',
            designation: prev?.designation || '',
            department: prev?.department || '',
            organization: prev?.organization || '',
            careerFocus: prev?.careerFocus || 'Engineering Placements & Academic Partnerships',
            bio: prev?.bio || '',
            photoDataUrl: prev?.photoDataUrl || user.photoURL || null,
            onboardingCompleted: Boolean(prev?.onboardingCompleted),
          };
          try {
            window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(merged));
          } catch {
            // ignore
          }
          return merged;
        });
      }
    });
    return () => unsubAuth();
  }, [refreshWorkspace]);

  // Ensure user profile doc exists & attach real-time Firestore listeners once signed in & verified
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) {
      setFirestoreLiveSynced(false);
      setFsLogs([]);
      setFsPipeline({});
      setFsFollowups([]);
      return;
    }

    const uid = sanitizeFirestoreId(firebaseUser.uid);
    const userRef = doc(db, 'users', uid);
    getDoc(userRef)
      .then((snap) => {
        if (!snap.exists()) {
          return setDoc(userRef, {
            uid,
            displayName: (firebaseUser.displayName || 'Workspace Member').slice(0, 120),
            email: (firebaseUser.email || '').slice(0, 180),
            role: 'member',
            createdAt: new Date().toISOString(),
          });
        }
        return undefined;
      })
      .catch((err) => console.warn('User profile sync skipped:', err));

    const logsQ = query(collection(db, 'communicationLogs'), where('ownerUid', '==', uid), limit(100));
    const crmQ = query(collection(db, 'crmPipeline'), where('ownerUid', '==', uid), limit(100));
    const fuQ = query(collection(db, 'followups'), where('ownerUid', '==', uid), limit(100));

    const unsubLogs = onSnapshot(
      logsQ,
      (snap) => {
        const items: CommunicationLog[] = snap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            ownerUid: String(v.ownerUid || ''),
            collegeId: String(v.collegeId || ''),
            collegeName: String(v.collegeName || ''),
            branch: String(v.branch || 'CSE'),
            academicYear: v.academicYear ? String(v.academicYear) : undefined,
            recipientName: String(v.recipientName || 'Placement Cell'),
            recipientContact: String(v.recipientContact || ''),
            channel: (v.channel as OutreachChannel) || 'gmail',
            direction: v.direction === 'inbound' ? 'inbound' : 'outbound',
            status: (v.status as OutreachStatus) || 'Logged',
            subjectOrTitle: String(v.subjectOrTitle || ''),
            content: String(v.content || ''),
            notes: v.notes ? String(v.notes) : '',
            callOutcome: v.callOutcome ? String(v.callOutcome) : undefined,
            sources: Array.isArray(v.sourceLabels)
              ? v.sourceLabels.map((lbl: string) => ({ title: String(lbl), sourceType: 'firestore' }))
              : [],
            ragCitations: [],
            tavilyQuery: v.tavilyQuery ? String(v.tavilyQuery) : undefined,
            tavilyStatus: v.tavilyStatus ? String(v.tavilyStatus) : undefined,
            modelUsed: v.modelUsed ? String(v.modelUsed) : undefined,
            createdAt: String(v.createdAt || new Date().toISOString()),
            updatedAt: String(v.updatedAt || new Date().toISOString()),
          };
        });
        setFsLogs(items);
        setFirestoreLiveSynced(true);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'communicationLogs');
        } catch {
          setFirestoreLiveSynced(false);
        }
      },
    );

    const unsubCrm = onSnapshot(
      crmQ,
      (snap) => {
        const map: Record<string, Partial<CrmPipelineEntry>> = {};
        for (const d of snap.docs) {
          const v = d.data();
          const cid = String(v.collegeId || d.id);
          map[cid] = {
            stage: v.stage as CrmStage,
            manualStageOverride: Boolean(v.manualStageOverride),
            priority: (v.priority as 'High' | 'Medium' | 'Low') || 'Medium',
            opportunityScore: Number(v.opportunityScore ?? 75),
            primaryBranch: String(v.primaryBranch || 'CSE'),
            lastContactedAt: v.lastContactedAt ? String(v.lastContactedAt) : null,
            lastChannel: (v.lastChannel as OutreachChannel) || null,
            latestActivitySummary: String(v.latestActivitySummary || ''),
            latestLogId: v.latestLogId ? String(v.latestLogId) : null,
            nextFollowUpDate: v.nextFollowUpDate ? String(v.nextFollowUpDate) : null,
            notes: v.notes ? String(v.notes) : '',
            doNotContact: Boolean(v.doNotContact),
            updatedAt: String(v.updatedAt || new Date().toISOString()),
          };
        }
        setFsPipeline(map);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'crmPipeline');
        } catch {
          // handled silently in non-blocking sync mode
        }
      },
    );

    const unsubFu = onSnapshot(
      fuQ,
      (snap) => {
        const items: FollowUpTask[] = snap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            collegeId: String(v.collegeId || ''),
            collegeName: String(v.collegeName || ''),
            branch: String(v.branch || 'ALL'),
            title: String(v.title || ''),
            dueDate: String(v.dueDate || ''),
            dueTime: String(v.dueTime || '11:00 AM'),
            channel: (v.channel as OutreachChannel) || 'gmail',
            status: (v.status as 'Pending' | 'Completed') || 'Pending',
            priority: (v.priority as 'High' | 'Medium' | 'Low') || 'Medium',
            notes: v.notes ? String(v.notes) : '',
            createdAt: String(v.createdAt || new Date().toISOString()),
          };
        });
        setFsFollowups(items);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'followups');
        } catch {
          // handled silently
        }
      },
    );

    return () => {
      unsubLogs();
      unsubCrm();
      unsubFu();
    };
  }, [authReady, firebaseUser]);

  // Merge SQLite & live Firestore logs (Firestore takes precedence when matching ID)
  const communicationLogs = useMemo(() => {
    const byId: Record<string, CommunicationLog> = {};
    for (const l of sqlLogs) byId[l.id] = l;
    for (const l of fsLogs) {
      byId[l.id] = byId[l.id] ? { ...byId[l.id], ...l, sources: l.sources.length ? l.sources : byId[l.id].sources } : l;
    }
    return Object.values(byId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [sqlLogs, fsLogs]);

  // Merge SQLite CRM & Firestore live CRM
  const crmPipeline = useMemo(() => {
    return sqlPipeline.map((entry) => {
      const override = fsPipeline[entry.collegeId];
      return override ? { ...entry, ...override } : entry;
    });
  }, [sqlPipeline, fsPipeline]);

  // Merge SQLite & Firestore follow-ups
  const followups = useMemo(() => {
    const byId: Record<string, FollowUpTask> = {};
    for (const f of sqlFollowups) byId[f.id] = f;
    for (const f of fsFollowups) byId[f.id] = f;
    return Object.values(byId).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [sqlFollowups, fsFollowups]);

  const signInWithEmailProfile = useCallback(
    ({ displayName, email }: { displayName: string; email: string }) => {
      const existing = loadJsonStorage<Partial<UserSessionProfile>>(PROFILE_STORAGE_KEY, {});
      const profile: UserSessionProfile = {
        signedIn: true,
        authMethod: 'email',
        displayName: displayName.trim() || DEFAULT_INSTITUTIONAL_OFFICER.displayName,
        email: email.trim() || DEFAULT_INSTITUTIONAL_OFFICER.email,
        designation: existing.designation || '',
        department: existing.department || '',
        organization: existing.organization || '',
        careerFocus: existing.careerFocus || DEFAULT_INSTITUTIONAL_OFFICER.careerFocus,
        bio: existing.bio || '',
        photoDataUrl: existing.photoDataUrl || null,
        onboardingCompleted: Boolean(existing.onboardingCompleted && existing.email === email.trim()),
      };
      persistSessionProfile(profile);
    },
    [persistSessionProfile],
  );

  const completeOnboarding = useCallback(
    (params: {
      designation: string;
      department: string;
      organization: string;
      careerFocus?: string;
      bio?: string;
    }) => {
      const base = sessionProfile || {
        signedIn: true,
        authMethod: 'email' as const,
        displayName: DEFAULT_INSTITUTIONAL_OFFICER.displayName,
        email: DEFAULT_INSTITUTIONAL_OFFICER.email,
        designation: '',
        department: '',
        organization: '',
        careerFocus: DEFAULT_INSTITUTIONAL_OFFICER.careerFocus,
        bio: DEFAULT_INSTITUTIONAL_OFFICER.bio,
        photoDataUrl: null,
        onboardingCompleted: false,
      };
      persistSessionProfile({
        ...base,
        signedIn: true,
        designation: params.designation.trim() || DEFAULT_INSTITUTIONAL_OFFICER.designation,
        department: params.department.trim() || DEFAULT_INSTITUTIONAL_OFFICER.department,
        organization: params.organization.trim() || DEFAULT_INSTITUTIONAL_OFFICER.organization,
        careerFocus: params.careerFocus?.trim() || base.careerFocus || DEFAULT_INSTITUTIONAL_OFFICER.careerFocus,
        bio: params.bio?.trim() ?? base.bio,
        onboardingCompleted: true,
      });
    },
    [persistSessionProfile, sessionProfile],
  );

  const updateSessionProfile = useCallback(
    (updates: Partial<UserSessionProfile>) => {
      if (!sessionProfile) return;
      persistSessionProfile({ ...sessionProfile, ...updates });
    },
    [persistSessionProfile, sessionProfile],
  );

  const signInWithGoogleAccount = useCallback(async () => {
    setOAuthError(null);
    try {
      const res = await signInWithOrdinaryGoogle();
      setFirebaseUser(res.user);
      setSessionProfile((prev) => {
        const next: UserSessionProfile = {
          signedIn: true,
          authMethod: 'google',
          displayName: res.user.displayName || prev?.displayName || DEFAULT_INSTITUTIONAL_OFFICER.displayName,
          email: res.user.email || prev?.email || DEFAULT_INSTITUTIONAL_OFFICER.email,
          designation: prev?.designation || '',
          department: prev?.department || '',
          organization: prev?.organization || '',
          careerFocus: prev?.careerFocus || DEFAULT_INSTITUTIONAL_OFFICER.careerFocus,
          bio: prev?.bio || '',
          photoDataUrl: prev?.photoDataUrl || res.user.photoURL || null,
          onboardingCompleted: Boolean(prev?.onboardingCompleted),
        };
        try {
          window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      return { ok: true };
    } catch (err) {
      const parsed = parseGoogleOAuthError(err);
      setOAuthError(parsed);
      return { ok: false, error: parsed };
    }
  }, []);

  const connectGmailWorkspace = useCallback(async () => {
    setOAuthError(null);
    try {
      const res = await signInWithGoogleWorkspace();
      setFirebaseUser(res.user);
      setGmailAccessToken(res.accessToken);
      setSessionProfile((prev) => {
        const next: UserSessionProfile = {
          signedIn: true,
          authMethod: 'google',
          displayName: res.user.displayName || prev?.displayName || DEFAULT_INSTITUTIONAL_OFFICER.displayName,
          email: res.user.email || prev?.email || DEFAULT_INSTITUTIONAL_OFFICER.email,
          designation: prev?.designation || '',
          department: prev?.department || '',
          organization: prev?.organization || '',
          careerFocus: prev?.careerFocus || DEFAULT_INSTITUTIONAL_OFFICER.careerFocus,
          bio: prev?.bio || '',
          photoDataUrl: prev?.photoDataUrl || res.user.photoURL || null,
          onboardingCompleted: Boolean(prev?.onboardingCompleted),
        };
        try {
          window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      return { ok: true };
    } catch (err) {
      const parsed = parseGoogleOAuthError(err);
      setOAuthError(parsed);
      return { ok: false, error: parsed };
    }
  }, []);

  const disconnectGmailWorkspace = useCallback(async () => {
    clearCachedGmailToken();
    setGmailAccessToken(null);
    await signOutFirebase();
  }, []);

  const signOutSession = useCallback(async () => {
    clearCachedGmailToken();
    setGmailAccessToken(null);
    persistSessionProfile(null);
    setActiveTab('home');
    await signOutFirebase().catch(() => undefined);
  }, [persistSessionProfile]);

  const syncCrmToFirestore = useCallback(
    async (
      collegeId: string,
      patch: Partial<CrmPipelineEntry> & {
        collegeName: string;
        stage: CrmStage;
        manualStageOverride: boolean;
        priority: 'High' | 'Medium' | 'Low';
        opportunityScore: number;
        primaryBranch: string;
        latestActivitySummary: string;
        doNotContact: boolean;
      },
    ) => {
      if (!firebaseUser?.emailVerified) return;
      const uid = sanitizeFirestoreId(firebaseUser.uid);
      const cid = sanitizeFirestoreId(collegeId);
      const ref = doc(db, 'crmPipeline', cid);
      const now = new Date().toISOString();

      try {
        const snap = await getDoc(ref);
        const existingCrm = sqlPipeline.find((p) => p.collegeId === collegeId);
        const payload: Record<string, unknown> = {
          ownerUid: uid,
          collegeId: cid,
          collegeName: patch.collegeName.slice(0, 240),
          city: (patch.city || existingCrm?.city || 'India').slice(0, 100),
          state: (patch.state || existingCrm?.state || 'India').slice(0, 100),
          stage: patch.stage,
          manualStageOverride: Boolean(patch.manualStageOverride),
          priority: patch.priority,
          opportunityScore: Math.max(0, Math.min(100, Number(patch.opportunityScore ?? 75))),
          primaryBranch: (patch.primaryBranch || 'CSE').slice(0, 40),
          latestActivitySummary: (patch.latestActivitySummary || '').slice(0, 400),
          doNotContact: Boolean(patch.doNotContact),
          updatedAt: now,
        };
        if (patch.lastContactedAt) payload.lastContactedAt = patch.lastContactedAt.slice(0, 64);
        if (patch.lastChannel) payload.lastChannel = patch.lastChannel.slice(0, 32);
        if (patch.latestLogId) payload.latestLogId = sanitizeFirestoreId(patch.latestLogId);
        if (patch.nextFollowUpDate) payload.nextFollowUpDate = patch.nextFollowUpDate.slice(0, 32);
        if (typeof patch.notes === 'string') payload.notes = patch.notes.slice(0, 2000);

        if (!snap.exists()) {
          await setDoc(ref, payload);
        } else {
          const { ownerUid: _o, collegeId: _c, collegeName: _n, city: _ci, state: _st, ...updateOnly } = payload;
          await updateDoc(ref, updateOnly);
        }
      } catch (err) {
        console.warn('Firestore CRM sync warning:', err);
      }
    },
    [firebaseUser, sqlPipeline],
  );

  const createOrUpdateOutreachLog = useCallback(
    async (input: Omit<CommunicationLog, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
      const id = sanitizeFirestoreId(input.id || `log_${Date.now()}`);
      const now = new Date().toISOString();
      const direction: OutreachDirection = input.direction === 'inbound' ? 'inbound' : 'outbound';
      const record: CommunicationLog = {
        ...input,
        direction,
        id,
        createdAt: now,
        updatedAt: now,
      };

      await fetch('/api/outreach/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record),
      });

      if (firebaseUser?.emailVerified) {
        const uid = sanitizeFirestoreId(firebaseUser.uid);
        const fsDoc: Record<string, unknown> = {
          ownerUid: uid,
          collegeId: sanitizeFirestoreId(record.collegeId),
          collegeName: record.collegeName.slice(0, 240),
          branch: (record.branch || 'CSE').slice(0, 40),
          recipientName: (record.recipientName || 'Placement Cell').slice(0, 160),
          channel: record.channel,
          direction,
          status: record.status,
          subjectOrTitle: record.subjectOrTitle.slice(0, 300),
          content: record.content.slice(0, 12000),
          createdAt: now,
          updatedAt: now,
        };
        if (record.academicYear) fsDoc.academicYear = record.academicYear.slice(0, 32);
        if (record.recipientContact) fsDoc.recipientContact = record.recipientContact.slice(0, 180);
        if (record.notes) fsDoc.notes = record.notes.slice(0, 2000);
        if (record.callOutcome) fsDoc.callOutcome = record.callOutcome.slice(0, 80);
        if (record.tavilyQuery) fsDoc.tavilyQuery = record.tavilyQuery.slice(0, 300);
        if (record.tavilyStatus) fsDoc.tavilyStatus = record.tavilyStatus.slice(0, 40);
        if (record.modelUsed) fsDoc.modelUsed = record.modelUsed.slice(0, 80);
        if (record.sources?.length) {
          fsDoc.sourceLabels = record.sources.slice(0, 10).map((s) => s.title.slice(0, 120));
        }

        try {
          await setDoc(doc(db, 'communicationLogs', id), fsDoc);
          const existingCrm = crmPipeline.find((c) => c.collegeId === record.collegeId);
          let nextStage: CrmStage = existingCrm?.stage || 'Identified';
          if (!existingCrm?.manualStageOverride) {
            if (record.status === 'Replied' || direction === 'inbound') nextStage = 'In Conversation';
            else if (record.status === 'Follow-up Needed') nextStage = 'Follow-Up Due';
            else if (record.status === 'Sent' || record.status === 'Logged' || record.status === 'Approved') {
              nextStage = record.subjectOrTitle.toLowerCase().includes('proposal') ? 'Proposal Sent' : 'Outreach Sent';
            }
          }
          await syncCrmToFirestore(record.collegeId, {
            collegeName: record.collegeName,
            city: existingCrm?.city,
            state: existingCrm?.state,
            stage: nextStage,
            manualStageOverride: Boolean(existingCrm?.manualStageOverride),
            priority: existingCrm?.priority || 'High',
            opportunityScore: existingCrm?.opportunityScore ?? 80,
            primaryBranch: record.branch || existingCrm?.primaryBranch || 'CSE',
            lastContactedAt: now,
            lastChannel: record.channel,
            latestActivitySummary: `${direction === 'inbound' ? 'INBOUND' : 'OUTBOUND'} · ${record.channel.toUpperCase()} (${record.branch}) · ${record.status}: ${record.subjectOrTitle.slice(0, 64)}`,
            latestLogId: id,
            doNotContact: Boolean(existingCrm?.doNotContact),
          });
        } catch (err) {
          console.warn('Firestore outreach write warning:', err);
        }
      }

      await refreshWorkspace();
      return record;
    },
    [crmPipeline, firebaseUser, refreshWorkspace, syncCrmToFirestore],
  );

  const updateOutreachLog = useCallback(
    async (
      id: string,
      updates: Partial<Pick<CommunicationLog, 'status' | 'subjectOrTitle' | 'content' | 'notes' | 'callOutcome' | 'direction'>>,
    ) => {
      await fetch(`/api/outreach/logs/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });

      if (firebaseUser?.emailVerified) {
        try {
          const ref = doc(db, 'communicationLogs', sanitizeFirestoreId(id));
          const snap = await getDoc(ref);
          if (snap.exists()) {
            const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
            if (updates.status !== undefined) patch.status = updates.status;
            if (updates.direction !== undefined) patch.direction = updates.direction;
            if (updates.subjectOrTitle !== undefined) patch.subjectOrTitle = updates.subjectOrTitle.slice(0, 300);
            if (updates.content !== undefined) patch.content = updates.content.slice(0, 12000);
            if (updates.notes !== undefined) patch.notes = updates.notes.slice(0, 2000);
            if (updates.callOutcome !== undefined) patch.callOutcome = updates.callOutcome.slice(0, 80);
            await updateDoc(ref, patch);
          }
        } catch (err) {
          console.warn('Firestore outreach update warning:', err);
        }
      }
      await refreshWorkspace();
    },
    [firebaseUser, refreshWorkspace],
  );

  const deleteOutreachLog = useCallback(
    async (id: string) => {
      await fetch(`/api/outreach/logs/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (firebaseUser?.emailVerified) {
        try {
          await deleteDoc(doc(db, 'communicationLogs', sanitizeFirestoreId(id)));
        } catch (err) {
          console.warn('Firestore outreach delete warning:', err);
        }
      }
      await refreshWorkspace();
    },
    [firebaseUser, refreshWorkspace],
  );

  const updateCrmEntry = useCallback(
    async (
      collegeId: string,
      updates: Partial<Pick<CrmPipelineEntry, 'stage' | 'priority' | 'nextFollowUpDate' | 'notes' | 'doNotContact'>>,
    ) => {
      await fetch(`/api/pipeline/${encodeURIComponent(collegeId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });

      const current = crmPipeline.find((c) => c.collegeId === collegeId);
      if (current && firebaseUser?.emailVerified) {
        await syncCrmToFirestore(collegeId, {
          collegeName: current.collegeName,
          city: current.city,
          state: current.state,
          stage: updates.stage ?? current.stage,
          manualStageOverride: updates.stage ? true : current.manualStageOverride,
          priority: updates.priority ?? current.priority,
          opportunityScore: current.opportunityScore,
          primaryBranch: current.primaryBranch,
          lastContactedAt: current.lastContactedAt,
          lastChannel: current.lastChannel,
          latestActivitySummary: current.latestActivitySummary,
          latestLogId: current.latestLogId,
          nextFollowUpDate: updates.nextFollowUpDate ?? current.nextFollowUpDate,
          notes: updates.notes ?? current.notes,
          doNotContact: updates.doNotContact ?? current.doNotContact,
        });
      }

      await refreshWorkspace();
    },
    [crmPipeline, firebaseUser, refreshWorkspace, syncCrmToFirestore],
  );

  const createFollowUp = useCallback(
    async (task: {
      collegeId: string;
      collegeName: string;
      branch: string;
      title: string;
      dueDate: string;
      dueTime: string;
      channel: OutreachChannel;
      priority: 'High' | 'Medium' | 'Low';
      notes?: string;
    }) => {
      const id = sanitizeFirestoreId(`fu_${Date.now()}`);
      const now = new Date().toISOString();
      const created: FollowUpTask = {
        id,
        ...task,
        status: 'Pending',
        notes: task.notes || '',
        createdAt: now,
      };
      await fetch('/api/followups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(created),
      });

      if (firebaseUser?.emailVerified) {
        try {
          await setDoc(doc(db, 'followups', id), {
            ownerUid: sanitizeFirestoreId(firebaseUser.uid),
            collegeId: sanitizeFirestoreId(task.collegeId),
            collegeName: task.collegeName.slice(0, 240),
            branch: (task.branch || 'ALL').slice(0, 40),
            title: task.title.slice(0, 240),
            dueDate: task.dueDate.slice(0, 32),
            dueTime: task.dueTime.slice(0, 32),
            channel: task.channel,
            status: 'Pending',
            priority: task.priority,
            notes: (task.notes || '').slice(0, 1000),
            createdAt: now,
          });
        } catch (err) {
          console.warn('Firestore followup create warning:', err);
        }
      }

      await refreshWorkspace();
      return created;
    },
    [firebaseUser, refreshWorkspace],
  );

  const toggleFollowUpStatus = useCallback(
    async (id: string, status: 'Pending' | 'Completed') => {
      await fetch(`/api/followups/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });

      if (firebaseUser?.emailVerified) {
        try {
          const ref = doc(db, 'followups', sanitizeFirestoreId(id));
          const snap = await getDoc(ref);
          if (snap.exists()) {
            await updateDoc(ref, { status });
          }
        } catch (err) {
          console.warn('Firestore followup update warning:', err);
        }
      }
      await refreshWorkspace();
    },
    [firebaseUser, refreshWorkspace],
  );

  const deleteFollowUp = useCallback(
    async (id: string) => {
      await fetch(`/api/followups/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (firebaseUser?.emailVerified) {
        try {
          await deleteDoc(doc(db, 'followups', sanitizeFirestoreId(id)));
        } catch (err) {
          console.warn('Firestore followup delete warning:', err);
        }
      }
      await refreshWorkspace();
    },
    [firebaseUser, refreshWorkspace],
  );

  const saveProposalMeta = useCallback(
    async (proposal: Proposal) => {
      if (firebaseUser?.emailVerified) {
        const pid = sanitizeFirestoreId(proposal.id);
        const ref = doc(db, 'proposals', pid);
        const now = new Date().toISOString();
        try {
          const snap = await getDoc(ref);
          if (!snap.exists()) {
            await setDoc(ref, {
              ownerUid: sanitizeFirestoreId(firebaseUser.uid),
              refNumber: proposal.refNumber.slice(0, 64),
              collegeId: sanitizeFirestoreId(proposal.collegeId),
              collegeName: proposal.collegeName.slice(0, 240),
              title: proposal.title.slice(0, 300),
              branchFocus: (proposal.branchFocus || 'CSE').slice(0, 80),
              version: Math.max(1, proposal.version),
              status: proposal.status,
              createdAt: proposal.createdAt || now,
              updatedAt: now,
            });
          } else {
            await updateDoc(ref, {
              title: proposal.title.slice(0, 300),
              branchFocus: (proposal.branchFocus || 'CSE').slice(0, 80),
              version: Math.max(1, proposal.version),
              status: proposal.status,
              updatedAt: now,
            });
          }
        } catch (err) {
          console.warn('Firestore proposal sync warning:', err);
        }
      }
      await refreshWorkspace();
    },
    [firebaseUser, refreshWorkspace],
  );

  const openCollegeProfile = useCallback(
    (
      collegeId: string,
      subTab: 'overview' | 'branches' | 'placements' | 'map' | 'contacts' | 'score' | 'proposal' = 'overview',
    ) => {
      setSelectedCollegeId(collegeId);
      setCollegeSubTab(subTab);
      setActiveTab('college');
    },
    [],
  );

  const openOutreachForCollege = useCallback((collegeId: string, branch?: string) => {
    setSelectedCollegeId(collegeId);
    if (branch) setSelectedBranch(branch);
    setActiveTab('outreach');
  }, []);

  const clearOAuthError = useCallback(() => setOAuthError(null), []);

  const value: WorkspaceContextValue = {
    activeTab,
    setActiveTab,
    selectedCollegeId,
    setSelectedCollegeId,
    selectedBranch,
    setSelectedBranch,
    selectedAcademicYear,
    setSelectedAcademicYear,
    compareCollegeId,
    setCompareCollegeId,
    collegeSubTab,
    setCollegeSubTab,
    openCollegeProfile,
    openOutreachForCollege,
    discoverySeed,
    setDiscoverySeed,
    colleges,
    scores,
    trainingCatalog,
    proposals,
    communicationLogs,
    crmPipeline,
    followups,
    loadingWorkspace,
    refreshWorkspace,
    sessionProfile,
    signInWithEmailProfile,
    completeOnboarding,
    updateSessionProfile,
    signOutSession,
    theme,
    setTheme,
    accessibility,
    setAccessibility,
    languageRegion,
    setLanguageRegion,
    liveAnnouncement,
    announce,
    authReady,
    firebaseUser,
    gmailAccessToken,
    oauthError,
    clearOAuthError,
    signInWithGoogleAccount,
    connectGmailWorkspace,
    disconnectGmailWorkspace,
    firestoreConnected,
    firestoreLiveSynced,
    createOrUpdateOutreachLog,
    updateOutreachLog,
    deleteOutreachLog,
    updateCrmEntry,
    createFollowUp,
    toggleFollowUpStatus,
    deleteFollowUp,
    saveProposalMeta,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }
  return ctx;
}
