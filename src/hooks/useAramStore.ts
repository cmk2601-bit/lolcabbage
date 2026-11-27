import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AdminRecord,
  AppState,
  DepositRecord,
  DraftPickMode,
  Grade,
  MatchFormat,
  MatchRecord,
  Player,
  PlayerSnapshot,
  PlayerStats,
  RpsChoice,
  SetResult,
  SharedOverlay,
  SharedTab,
  SideBet,
  SideBetSnapshot,
  TeamSide,
  WaitingSort,
} from '../types/aram';
import {
  buildDraftSchedule,
  calculatePlayerStats,
  calculateTodayPlayerStats,
  formatPlayerDisplayName,
  formatSideCostPoint,
  formatStakeDisplay,
  getRpsChoiceLabel,
  getSeriesScore,
  normalizeGrade,
  resolveRpsWinner,
} from '../utils/grades';

const BOOTSTRAPPED_ADMIN_EMAIL = 'cmk2601@gmail.com';
const SIMPLE_ID_DOMAIN = 'aram-member.local';
export const MAX_PARTICIPANTS = 10;

let cachedVisitorId = '';

function getActorId(): string {
  if (auth.currentUser?.uid) {
    return auth.currentUser.uid;
  }
  if (cachedVisitorId) return cachedVisitorId;
  try {
    const existing = sessionStorage.getItem('aram_open_visitor_id');
    if (existing && /^[a-zA-Z0-9_-]{4,64}$/.test(existing)) {
      cachedVisitorId = existing;
      return existing;
    }
    const created = `visitor_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
    sessionStorage.setItem('aram_open_visitor_id', created);
    cachedVisitorId = created;
    return created;
  } catch {
    cachedVisitorId = `visitor_${Math.random().toString(36).slice(2, 10)}`;
    return cachedVisitorId;
  }
}

function normalizeAuthEmail(
  rawIdentifier: string
): { email: string; error?: undefined } | { email?: undefined; error: string } {
  const trimmed = rawIdentifier.trim().toLowerCase();
  if (!trimmed) {
    return { error: '아이디(또는 이메일)를 입력해주세요.' };
  }
  if (trimmed.includes('@')) {
    if (
      trimmed.length > 180 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
    ) {
      return { error: '올바른 이메일 형식으로 입력해주세요.' };
    }
    return { email: trimmed };
  }
  if (!/^[a-z0-9._-]{3,24}$/.test(trimmed)) {
    return {
      error: '아이디는 영문 소문자, 숫자, 점(.), _, - 조합 3~24자로 입력해주세요.',
    };
  }
  return { email: `${trimmed}@${SIMPLE_ID_DOMAIN}` };
}

interface LobbyDocData {
  format: MatchFormat;
  mainStake: string;
  team1Ids: string[];
  team2Ids: string[];
  waitlistIds: string[];
  excludedIds: string[];
  team1CaptainId: string;
  team2CaptainId: string;
  draftMode: DraftPickMode;
  draftModeConfirmed: boolean;
  rpsTeam1Choice: RpsChoice | '';
  rpsTeam2Choice: RpsChoice | '';
  rpsLastTieText: string;
  rpsWinnerTeam: 0 | TeamSide;
  draftTurnIndex: number;
  draftPendingIds: string[];
  statsResetAt: number;
  playerStatsResetMap: Record<string, number>;
  currentSets: [SetResult, SetResult, SetResult];
  currentMatchRecordedId: string | null;
  matchStarted: boolean;
  depositStatus: Record<string, DepositRecord>;
  activeTab: SharedTab;
  activeOverlay: SharedOverlay;
  selectedPlayerId: string;
  waitingSort: WaitingSort;
}

const DEFAULT_LOBBY: LobbyDocData = {
  format: 5,
  mainStake: '',
  team1Ids: [],
  team2Ids: [],
  waitlistIds: [],
  excludedIds: [],
  team1CaptainId: '',
  team2CaptainId: '',
  draftMode: 'alternating',
  draftModeConfirmed: false,
  rpsTeam1Choice: '',
  rpsTeam2Choice: '',
  rpsLastTieText: '',
  rpsWinnerTeam: 0,
  draftTurnIndex: 0,
  draftPendingIds: [],
  statsResetAt: 0,
  playerStatsResetMap: {},
  currentSets: [null, null, null],
  currentMatchRecordedId: null,
  matchStarted: false,
  depositStatus: {},
  activeTab: 'draft',
  activeOverlay: '',
  selectedPlayerId: '',
  waitingSort: 'recent',
};

function parseRpsChoice(raw: unknown): RpsChoice | '' {
  return raw === 'rock' || raw === 'paper' || raw === 'scissors' ? raw : '';
}

function parseSharedTab(raw: unknown): SharedTab {
  return raw === 'stats' || raw === 'history' ? raw : 'draft';
}

function parseSharedOverlay(raw: unknown): SharedOverlay {
  return raw === 'mode' || raw === 'rps' || raw === 'victory' ? raw : '';
}

function parseWaitingSort(raw: unknown): WaitingSort {
  return raw === 'grade' || raw === 'winrate' ? raw : 'recent';
}

function parseDepositStatus(raw: unknown): Record<string, DepositRecord> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, DepositRecord> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (Object.keys(result).length >= 10) break;
    if (!k || k.length > 128) continue;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const rec = v as Record<string, unknown>;
      result[k] = {
        toId: typeof rec.toId === 'string' ? rec.toId.slice(0, 128) : '',
        paid: Boolean(rec.paid),
      };
    }
  }
  return result;
}

function parseLobbyDoc(data: Record<string, unknown>): LobbyDocData {
  const format: MatchFormat =
    data.format === 3 || data.format === 4 || data.format === 5
      ? data.format
      : 5;
  const rawResetMap =
    data.playerStatsResetMap &&
    typeof data.playerStatsResetMap === 'object' &&
    !Array.isArray(data.playerStatsResetMap)
      ? (data.playerStatsResetMap as Record<string, unknown>)
      : {};
  const playerStatsResetMap: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawResetMap)) {
    if (typeof v === 'number' && v >= 0) {
      playerStatsResetMap[k] = v;
    }
  }
  const parsedSets = setsFromFirestore(data.currentSets);
  const parsedTeam1Ids = Array.isArray(data.team1Ids)
    ? data.team1Ids.filter((id): id is string => typeof id === 'string')
    : [];
  const parsedTeam2Ids = Array.isArray(data.team2Ids)
    ? data.team2Ids.filter((id): id is string => typeof id === 'string')
    : [];
  return {
    format,
    mainStake: typeof data.mainStake === 'string' ? data.mainStake : '',
    team1Ids: parsedTeam1Ids,
    team2Ids: parsedTeam2Ids,
    waitlistIds: Array.isArray(data.waitlistIds)
      ? data.waitlistIds.filter((id): id is string => typeof id === 'string')
      : [],
    excludedIds: Array.isArray(data.excludedIds)
      ? data.excludedIds.filter((id): id is string => typeof id === 'string')
      : [],
    // Top player (index 0) of Team 1 and Team 2 automatically becomes captain
    team1CaptainId: parsedTeam1Ids[0] ?? '',
    team2CaptainId: parsedTeam2Ids[0] ?? '',
    draftMode: data.draftMode === 'snake' ? 'snake' : 'alternating',
    draftModeConfirmed: Boolean(data.draftModeConfirmed),
    rpsTeam1Choice: parseRpsChoice(data.rpsTeam1Choice),
    rpsTeam2Choice: parseRpsChoice(data.rpsTeam2Choice),
    rpsLastTieText:
      typeof data.rpsLastTieText === 'string' ? data.rpsLastTieText : '',
    rpsWinnerTeam:
      data.rpsWinnerTeam === 1 || data.rpsWinnerTeam === 2
        ? data.rpsWinnerTeam
        : 0,
    draftTurnIndex:
      typeof data.draftTurnIndex === 'number' && data.draftTurnIndex >= 0
        ? data.draftTurnIndex
        : 0,
    draftPendingIds: Array.isArray(data.draftPendingIds)
      ? data.draftPendingIds.filter(
          (id): id is string => typeof id === 'string'
        )
      : [],
    statsResetAt:
      typeof data.statsResetAt === 'number' && data.statsResetAt >= 0
        ? data.statsResetAt
        : 0,
    playerStatsResetMap,
    currentSets: parsedSets,
    currentMatchRecordedId:
      typeof data.currentMatchRecordedId === 'string' &&
      data.currentMatchRecordedId.length > 0
        ? data.currentMatchRecordedId
        : null,
    matchStarted:
      Boolean(data.matchStarted) || parsedSets.some((s) => s !== null),
    depositStatus: parseDepositStatus(data.depositStatus),
    activeTab: parseSharedTab(data.activeTab),
    activeOverlay: parseSharedOverlay(data.activeOverlay),
    selectedPlayerId:
      typeof data.selectedPlayerId === 'string'
        ? data.selectedPlayerId.slice(0, 128)
        : '',
    waitingSort: parseWaitingSort(data.waitingSort),
  };
}

function buildLobbyFirestorePayload(next: LobbyDocData, actorId: string) {
  const team1Ids = next.team1Ids.slice(0, 5);
  const team2Ids = next.team2Ids.slice(0, 5);
  const cleanDepositStatus = parseDepositStatus(next.depositStatus);
  return {
    format: next.format,
    mainStake: next.mainStake.slice(0, 50),
    team1Ids,
    team2Ids,
    waitlistIds: next.waitlistIds.slice(0, 50),
    excludedIds: next.excludedIds.slice(0, 200),
    // Top player (index 0) of each team is always automatically captain
    team1CaptainId: team1Ids[0] ?? '',
    team2CaptainId: team2Ids[0] ?? '',
    draftMode: next.draftMode,
    draftModeConfirmed: next.draftModeConfirmed,
    rpsTeam1Choice: next.rpsTeam1Choice,
    rpsTeam2Choice: next.rpsTeam2Choice,
    rpsLastTieText: next.rpsLastTieText.slice(0, 60),
    rpsWinnerTeam: next.rpsWinnerTeam,
    draftTurnIndex: Math.max(0, Math.min(20, next.draftTurnIndex)),
    draftPendingIds: next.draftPendingIds.slice(0, 5),
    statsResetAt: next.statsResetAt,
    playerStatsResetMap: next.playerStatsResetMap,
    currentSets: setsToFirestore(next.currentSets),
    currentMatchRecordedId: next.currentMatchRecordedId ?? '',
    matchStarted: Boolean(next.matchStarted),
    depositStatus: cleanDepositStatus,
    activeTab: parseSharedTab(next.activeTab),
    activeOverlay: parseSharedOverlay(next.activeOverlay),
    selectedPlayerId: next.selectedPlayerId.slice(0, 128),
    waitingSort: parseWaitingSort(next.waitingSort),
    updatedBy: actorId,
    updatedAt: serverTimestamp(),
  };
}

function generateId(prefix: string): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${raw}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function tsToMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function setsToFirestore(sets: [SetResult, SetResult, SetResult]): number[] {
  return sets.map((s) => (s === 1 ? 1 : s === 2 ? 2 : 0));
}

function setsFromFirestore(raw: unknown): [SetResult, SetResult, SetResult] {
  if (!Array.isArray(raw)) return [null, null, null];
  const mapVal = (v: unknown): SetResult => (v === 1 ? 1 : v === 2 ? 2 : null);
  return [mapVal(raw[0]), mapVal(raw[1]), mapVal(raw[2])];
}

export function useAramStore() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [players, setPlayers] = useState<Player[]>([]);
  const playersRef = useRef<Player[]>(players);
  playersRef.current = players;
  const [playersLoaded, setPlayersLoaded] = useState(false);
  const [lobby, setLobby] = useState<LobbyDocData>(DEFAULT_LOBBY);
  const [lobbyLoaded, setLobbyLoaded] = useState(false);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [rawSideBets, setRawSideBets] = useState<
    Array<Omit<SideBet, 'acceptorIds'>>
  >([]);
  const [acceptorsByBet, setAcceptorsByBet] = useState<
    Record<string, string[]>
  >({});

  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [presenceMap, setPresenceMap] = useState<
    Record<string, { online: boolean; lastSeenAt: number }>
  >({});
  const [presenceNow, setPresenceNow] = useState<number>(() => Date.now());

  // Admin mode lock & passcode state (strictly in memory)
  const [adminMode, setAdminMode] = useState(false);
  const [adminSessionToken, setAdminSessionToken] = useState<string | null>(
    null
  );
  const [adminPasscodeConfigured, setAdminPasscodeConfigured] = useState(true);
  const [adminPasscodeViaEnv, setAdminPasscodeViaEnv] = useState(false);

  // Simple Signup / Login state (strictly in memory)
  const [authFormLoading, setAuthFormLoading] = useState(false);
  const [authFormError, setAuthFormError] = useState('');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setIsAdminDoc(false);
        setAdmins([]);
        setAdminMode(false);
        setAdminSessionToken(null);
      }
    });
    return () => unsub();
  }, []);

  const isBootstrappedAdmin = Boolean(
    authUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL &&
      authUser?.emailVerified
  );
  // Admin mode is strictly restricted to the owner account only
  const isAdmin = isBootstrappedAdmin;
  const adminUnlocked = Boolean(adminSessionToken);
  const isAdminActive = isAdmin && adminUnlocked && adminMode;

  const refreshAdminPasscodeStatus = useCallback(async () => {
    if (!auth.currentUser || !isAdmin) return;
    try {
      const idToken = await auth.currentUser.getIdToken();
      const res = await fetch('/api/admin/passcode/status', {
        headers: {
          Authorization: `Bearer ${idToken}`,
          ...(adminSessionToken ? { 'X-Admin-Session': adminSessionToken } : {}),
        },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        configured: boolean;
        viaEnv: boolean;
        unlocked: boolean;
      };
      setAdminPasscodeConfigured(data.configured);
      setAdminPasscodeViaEnv(data.viaEnv);
      if (!data.unlocked && adminSessionToken) {
        setAdminSessionToken(null);
        setAdminMode(false);
      }
    } catch {
      // Ignore transient errors
    }
  }, [isAdmin, adminSessionToken]);

  useEffect(() => {
    if (isAdmin) {
      refreshAdminPasscodeStatus();
    }
  }, [isAdmin, refreshAdminPasscodeStatus]);

  // Sync owner admin flag (no non-owner /admins reads)
  useEffect(() => {
    setIsAdminDoc(isBootstrappedAdmin);
  }, [isBootstrappedAdmin]);

  // Listen to all /admins if user is verified admin
  useEffect(() => {
    if (!authReady || !authUser || !isAdmin) {
      setAdmins([]);
      return;
    }
    const path = 'admins';
    const unsub = onSnapshot(
      collection(db, 'admins'),
      (snap) => {
        const list: AdminRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            uid: typeof data.uid === 'string' ? data.uid : d.id,
            grantedBy: typeof data.grantedBy === 'string' ? data.grantedBy : '',
            createdAt: tsToMillis(data.createdAt),
          };
        });
        setAdmins(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return () => unsub();
  }, [authReady, authUser, isAdmin]);

  // Listen to /players (public non-PII roster — readable without login)
  useEffect(() => {
    if (!authReady) return;
    const path = 'players';
    const q = query(collection(db, 'players'), where('lobbyId', '==', 'main'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Player[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            uid: typeof data.uid === 'string' ? data.uid : d.id,
            name: typeof data.name === 'string' ? data.name : '',
            nickname: typeof data.nickname === 'string' ? data.nickname : '',
            grade: normalizeGrade(data.grade),
            isGuest: Boolean(data.isGuest),
            createdAt: tsToMillis(data.createdAt),
          };
        });
        list.sort((a, b) => a.createdAt - b.createdAt);
        setPlayers(list);
        setPlayersLoaded(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return () => unsub();
  }, [authReady]);

  // Real-time online/offline presence heartbeat & listener
  useEffect(() => {
    if (!authReady || !authUser) return;
    const uid = authUser.uid;
    const presenceRef = doc(db, 'presence', uid);
    const path = `presence/${uid}`;

    const writePresence = (online: boolean) => {
      if (!auth.currentUser || auth.currentUser.uid !== uid) return;
      setDoc(presenceRef, {
        lobbyId: 'main',
        uid,
        online,
        lastSeenAt: serverTimestamp(),
      }).catch((error) => {
        // Ignore transient network errors on page unload
        if (online) {
          handleFirestoreError(error, OperationType.WRITE, path);
        }
      });
    };

    writePresence(true);
    const heartbeatTimer = window.setInterval(() => {
      writePresence(true);
    }, 25_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        writePresence(true);
      }
    };
    const handleFocus = () => {
      writePresence(true);
    };
    const handlePageHide = () => {
      writePresence(false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(heartbeatTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [authReady, authUser]);

  useEffect(() => {
    if (!authReady) return;
    const path = 'presence';
    const q = query(collection(db, 'presence'), where('lobbyId', '==', 'main'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const next: Record<string, { online: boolean; lastSeenAt: number }> = {};
        for (const d of snap.docs) {
          const data = d.data();
          next[d.id] = {
            online: Boolean(data.online),
            lastSeenAt: tsToMillis(data.lastSeenAt),
          };
        }
        setPresenceMap(next);
        setPresenceNow(Date.now());
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    const tick = window.setInterval(() => {
      setPresenceNow(Date.now());
    }, 15_000);
    return () => {
      unsub();
      window.clearInterval(tick);
    };
  }, [authReady]);

  // Listen to /lobbies/main (public non-PII live draft state)
  useEffect(() => {
    if (!authReady) return;
    const path = 'lobbies/main';
    const unsub = onSnapshot(
      doc(db, 'lobbies', 'main'),
      (snap) => {
        if (!snap.exists()) {
          setLobby(DEFAULT_LOBBY);
          setLobbyLoaded(true);
          return;
        }
        const data = snap.data() as Record<string, unknown>;
        setLobby(parseLobbyDoc(data));
        setLobbyLoaded(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      }
    );
    return () => unsub();
  }, [authReady]);

  // Listen to /matches (public non-PII match history)
  useEffect(() => {
    if (!authReady) return;
    const path = 'matches';
    const q = query(collection(db, 'matches'), where('lobbyId', '==', 'main'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: MatchRecord[] = snap.docs.map((d) => {
          const data = d.data();
          const format: MatchFormat =
            data.format === 3 || data.format === 4 || data.format === 5
              ? data.format
              : 5;
          return {
            id: d.id,
            format,
            mainStake:
              typeof data.mainStake === 'string' ? data.mainStake : '',
            team1Ids: Array.isArray(data.team1Ids) ? data.team1Ids : [],
            team2Ids: Array.isArray(data.team2Ids) ? data.team2Ids : [],
            team1Snapshot: Array.isArray(data.team1Snapshot)
              ? data.team1Snapshot
              : [],
            team2Snapshot: Array.isArray(data.team2Snapshot)
              ? data.team2Snapshot
              : [],
            sets: setsFromFirestore(data.sets),
            winner: data.winner === 2 ? 2 : 1,
            sideBets: Array.isArray(data.sideBets) ? data.sideBets : [],
            playedAt: tsToMillis(data.playedAt),
          };
        });
        list.sort((a, b) => b.playedAt - a.playedAt);
        setMatches(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return () => unsub();
  }, [authReady]);

  // Listen to /lobbies/main/sideBets (public non-PII side bets)
  useEffect(() => {
    if (!authReady) return;
    const path = 'lobbies/main/sideBets';
    const q = query(
      collection(db, 'lobbies', 'main', 'sideBets'),
      where('lobbyId', '==', 'main')
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            requesterId:
              typeof data.requesterId === 'string' ? data.requesterId : '',
            requesterTeam: (data.requesterTeam === 2 ? 2 : 1) as TeamSide,
            acceptorTeam: (data.acceptorTeam === 1 ? 1 : 2) as TeamSide,
            selectedAcceptorIds: Array.isArray(data.selectedAcceptorIds)
              ? data.selectedAcceptorIds.filter(
                  (id): id is string => typeof id === 'string'
                )
              : [],
            cost: typeof data.cost === 'string' ? data.cost : '',
            winnerSide:
              data.winnerSide === 'requester' || data.winnerSide === 'acceptor'
                ? (data.winnerSide as 'requester' | 'acceptor')
                : null,
            createdAt: tsToMillis(data.createdAt),
          };
        });
        list.sort((a, b) => b.createdAt - a.createdAt);
        setRawSideBets(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return () => unsub();
  }, [authReady]);

  const betIdsKey = useMemo(
    () => rawSideBets.map((b) => b.id).join(','),
    [rawSideBets]
  );

  // Listen to acceptors subcollection for each active side bet
  useEffect(() => {
    if (!authReady || rawSideBets.length === 0) {
      setAcceptorsByBet({});
      return;
    }

    const unsubs = rawSideBets.map((bet) => {
      const path = `lobbies/main/sideBets/${bet.id}/acceptors`;
      const q = query(
        collection(db, 'lobbies', 'main', 'sideBets', bet.id, 'acceptors'),
        where('lobbyId', '==', 'main')
      );
      return onSnapshot(
        q,
        (snap) => {
          const ids = snap.docs.map((d) => d.id);
          setAcceptorsByBet((prev) => ({
            ...prev,
            [bet.id]: ids,
          }));
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, path);
        }
      );
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, betIdsKey]);

  const sideBets: SideBet[] = useMemo(
    () =>
      rawSideBets.map((b) => ({
        ...b,
        acceptorIds: acceptorsByBet[b.id] ?? [],
      })),
    [rawSideBets, acceptorsByBet]
  );

  const playerMap = useMemo(() => {
    const map = new Map<string, Player>();
    for (const p of players) {
      map.set(p.id, p);
    }
    return map;
  }, [players]);

  const currentPlayerProfile = useMemo(
    () => (authUser ? playerMap.get(authUser.uid) ?? null : null),
    [authUser, playerMap]
  );

  const statsMap = useMemo(() => {
    const map = new Map<string, PlayerStats>();
    for (const p of players) {
      const cutoff = Math.max(
        lobby.statsResetAt,
        lobby.playerStatsResetMap[p.id] ?? 0
      );
      map.set(p.id, calculatePlayerStats(p.id, matches, cutoff));
    }
    return map;
  }, [players, matches, lobby.statsResetAt, lobby.playerStatsResetMap]);

  const todayStatsMap = useMemo(() => {
    const map = new Map<string, PlayerStats>();
    const nowTs = Date.now();
    for (const p of players) {
      const cutoff = Math.max(
        lobby.statsResetAt,
        lobby.playerStatsResetMap[p.id] ?? 0
      );
      map.set(p.id, calculateTodayPlayerStats(p.id, matches, nowTs, cutoff));
    }
    return map;
  }, [players, matches, lobby.statsResetAt, lobby.playerStatsResetMap]);

  const team1Players = useMemo(
    () =>
      lobby.team1Ids
        .map((id) => playerMap.get(id))
        .filter((p): p is Player => Boolean(p)),
    [lobby.team1Ids, playerMap]
  );

  const team2Players = useMemo(
    () =>
      lobby.team2Ids
        .map((id) => playerMap.get(id))
        .filter((p): p is Player => Boolean(p)),
    [lobby.team2Ids, playerMap]
  );

  const waitlistPlayers = useMemo(() => {
    const assigned = new Set([...lobby.team1Ids, ...lobby.team2Ids]);
    return lobby.waitlistIds
      .filter((id) => !assigned.has(id))
      .map((id) => playerMap.get(id))
      .filter((p): p is Player => Boolean(p));
  }, [lobby.waitlistIds, lobby.team1Ids, lobby.team2Ids, playerMap]);

  const excludedPlayers = useMemo(() => {
    const active = new Set([
      ...lobby.team1Ids,
      ...lobby.team2Ids,
      ...lobby.waitlistIds,
    ]);
    return lobby.excludedIds
      .filter((id) => !active.has(id))
      .map((id) => playerMap.get(id))
      .filter((p): p is Player => Boolean(p));
  }, [
    lobby.excludedIds,
    lobby.team1Ids,
    lobby.team2Ids,
    lobby.waitlistIds,
    playerMap,
  ]);

  const participantPlayers = useMemo(() => {
    const nonParticipants = new Set([
      ...lobby.team1Ids,
      ...lobby.team2Ids,
      ...lobby.waitlistIds,
      ...lobby.excludedIds,
    ]);
    return players.filter((p) => !nonParticipants.has(p.id));
  }, [
    players,
    lobby.team1Ids,
    lobby.team2Ids,
    lobby.waitlistIds,
    lobby.excludedIds,
  ]);

  const onlinePlayerIds = useMemo(() => {
    const ONLINE_TTL_MS = 65_000;
    const set = new Set<string>();
    if (authUser?.uid) {
      set.add(authUser.uid);
    }
    for (const [uid, entry] of Object.entries(presenceMap)) {
      if (entry.online && presenceNow - entry.lastSeenAt <= ONLINE_TTL_MS) {
        set.add(uid);
      }
    }
    return set;
  }, [authUser?.uid, presenceMap, presenceNow]);

  const state: AppState = useMemo(
    () => ({
      format: lobby.format,
      mainStake: lobby.mainStake,
      players,
      team1Ids: lobby.team1Ids,
      team2Ids: lobby.team2Ids,
      waitlistIds: lobby.waitlistIds,
      excludedIds: lobby.excludedIds,
      team1CaptainId: lobby.team1CaptainId,
      team2CaptainId: lobby.team2CaptainId,
      draftMode: lobby.draftMode,
      draftModeConfirmed: lobby.draftModeConfirmed,
      rpsTeam1Choice: lobby.rpsTeam1Choice,
      rpsTeam2Choice: lobby.rpsTeam2Choice,
      rpsLastTieText: lobby.rpsLastTieText,
      rpsWinnerTeam: lobby.rpsWinnerTeam,
      draftTurnIndex: lobby.draftTurnIndex,
      draftPendingIds: lobby.draftPendingIds,
      statsResetAt: lobby.statsResetAt,
      playerStatsResetMap: lobby.playerStatsResetMap,
      currentSets: lobby.currentSets,
      currentMatchRecordedId: lobby.currentMatchRecordedId,
      matchStarted: lobby.matchStarted,
      depositStatus: lobby.depositStatus,
      activeTab: lobby.activeTab,
      activeOverlay: lobby.activeOverlay,
      selectedPlayerId: lobby.selectedPlayerId,
      waitingSort: lobby.waitingSort,
      sideBets,
      matches,
    }),
    [lobby, players, sideBets, matches]
  );

  // Auth actions
  const loginWithGoogle = useCallback(async () => {
    setAuthFormError('');
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signupWithIdPassword = useCallback(
    async (
      identifier: string,
      password: string,
      name: string,
      nickname: string,
      grade: Grade
    ): Promise<{ ok: boolean; error?: string }> => {
      const normalized = normalizeAuthEmail(identifier);
      if (normalized.error || !normalized.email) {
        const msg = normalized.error || '아이디를 확인해주세요.';
        setAuthFormError(msg);
        return { ok: false, error: msg };
      }
      if (password.length < 6 || password.length > 64) {
        const msg = '비밀번호는 6자 이상 64자 이하로 입력해주세요.';
        setAuthFormError(msg);
        return { ok: false, error: msg };
      }
      const cleanName = name.trim().slice(0, 30);
      const cleanNick = nickname.trim().slice(0, 30);
      if (!cleanName) {
        const msg = '이름을 입력해주세요.';
        setAuthFormError(msg);
        return { ok: false, error: msg };
      }

      setAuthFormLoading(true);
      setAuthFormError('');
      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          normalized.email,
          password
        );
        const uid = cred.user.uid;
        const batch = writeBatch(db);
        batch.set(doc(db, 'users', uid), {
          uid,
          email: normalized.email,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'players', uid), {
          lobbyId: 'main',
          uid,
          name: cleanName,
          nickname: cleanNick,
          grade,
          isGuest: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        return { ok: true };
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        let msg = '회원가입에 실패했습니다. 잠시 후 다시 시도해주세요.';
        if (code === 'auth/email-already-in-use') {
          msg =
            '이미 사용 중인 아이디입니다. 다른 아이디를 입력하거나 로그인 탭을 이용해주세요.';
        } else if (code === 'auth/weak-password') {
          msg = '비밀번호는 6자 이상으로 입력해주세요.';
        } else if (code === 'auth/invalid-email') {
          msg = '올바른 아이디 또는 이메일 형식으로 입력해주세요.';
        } else if (
          code === 'auth/operation-not-allowed' ||
          code === 'auth/admin-restricted-operation'
        ) {
          msg =
            'Firebase Console → Authentication → Sign-in method에서 "이메일/비밀번호(Email/Password)" 로그인을 사용 설정하면 간편 회원가입을 바로 이용할 수 있습니다.';
        }
        setAuthFormError(msg);
        return { ok: false, error: msg };
      } finally {
        setAuthFormLoading(false);
      }
    },
    []
  );

  const loginWithIdPassword = useCallback(
    async (
      identifier: string,
      password: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const normalized = normalizeAuthEmail(identifier);
      if (normalized.error || !normalized.email) {
        const msg = normalized.error || '아이디를 확인해주세요.';
        setAuthFormError(msg);
        return { ok: false, error: msg };
      }
      if (!password) {
        const msg = '비밀번호를 입력해주세요.';
        setAuthFormError(msg);
        return { ok: false, error: msg };
      }

      setAuthFormLoading(true);
      setAuthFormError('');
      try {
        await signInWithEmailAndPassword(auth, normalized.email, password);
        return { ok: true };
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        let msg = '로그인에 실패했습니다. 아이디와 비밀번호를 확인해주세요.';
        if (
          code === 'auth/invalid-credential' ||
          code === 'auth/user-not-found' ||
          code === 'auth/wrong-password'
        ) {
          msg = '아이디 또는 비밀번호가 일치하지 않습니다.';
        } else if (code === 'auth/too-many-requests') {
          msg =
            '로그인 시도가 너무 많습니다. 잠시 후 다시 시도해주세요.';
        } else if (
          code === 'auth/operation-not-allowed' ||
          code === 'auth/admin-restricted-operation'
        ) {
          msg =
            'Firebase Console → Authentication → Sign-in method에서 "이메일/비밀번호(Email/Password)" 로그인을 사용 설정해주세요.';
        }
        setAuthFormError(msg);
        return { ok: false, error: msg };
      } finally {
        setAuthFormLoading(false);
      }
    },
    []
  );

  const logout = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (uid) {
      try {
        await setDoc(doc(db, 'presence', uid), {
          lobbyId: 'main',
          uid,
          online: false,
          lastSeenAt: serverTimestamp(),
        });
      } catch {
        // Proceed with sign out even if presence update fails
      }
      try {
        sessionStorage.removeItem(`aram_login_waitlisted_${uid}`);
      } catch {
        // Ignore storage error
      }
    }
    if (adminSessionToken) {
      fetch('/api/admin/passcode/logout', {
        method: 'POST',
        headers: { 'X-Admin-Session': adminSessionToken },
      }).catch(() => {});
    }
    setAdminSessionToken(null);
    setAdminMode(false);
    setAuthFormError('');
    await signOut(auth);
  }, [adminSessionToken]);

  // Admin passcode verification & setup
  const verifyAndUnlockAdmin = useCallback(
    async (
      passcode: string
    ): Promise<{ ok: boolean; error?: string; needsSetup?: boolean }> => {
      if (!auth.currentUser || !isAdmin) {
        return {
          ok: false,
          error: '관리자 권한이 있는 계정에서만 잠금을 해제할 수 있습니다.',
        };
      }
      try {
        const idToken = await auth.currentUser.getIdToken();
        const res = await fetch('/api/admin/passcode/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ passcode }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          adminSessionToken?: string;
          error?: string;
          needsSetup?: boolean;
        };
        if (!res.ok || !data.adminSessionToken) {
          if (data.needsSetup) setAdminPasscodeConfigured(false);
          return {
            ok: false,
            error: data.error || '관리자 비밀번호가 일치하지 않습니다.',
            needsSetup: data.needsSetup,
          };
        }
        setAdminSessionToken(data.adminSessionToken);
        setAdminPasscodeConfigured(true);
        setAdminMode(true);
        return { ok: true };
      } catch {
        return { ok: false, error: '관리자 인증 서버 연결에 실패했습니다.' };
      }
    },
    [isAdmin]
  );

  const setupAndUnlockAdmin = useCallback(
    async (passcode: string): Promise<{ ok: boolean; error?: string }> => {
      if (!auth.currentUser || !isAdmin) {
        return { ok: false, error: '관리자 계정에서만 설정할 수 있습니다.' };
      }
      try {
        const idToken = await auth.currentUser.getIdToken();
        const res = await fetch('/api/admin/passcode/setup', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ passcode }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          adminSessionToken?: string;
          error?: string;
        };
        if (!res.ok || !data.adminSessionToken) {
          return {
            ok: false,
            error: data.error || '관리자 비밀번호 설정에 실패했습니다.',
          };
        }
        setAdminSessionToken(data.adminSessionToken);
        setAdminPasscodeConfigured(true);
        setAdminMode(true);
        return { ok: true };
      } catch {
        return { ok: false, error: '서버와 통신 중 오류가 발생했습니다.' };
      }
    },
    [isAdmin]
  );

  const lockAdminMode = useCallback(() => {
    if (adminSessionToken) {
      fetch('/api/admin/passcode/logout', {
        method: 'POST',
        headers: { 'X-Admin-Session': adminSessionToken },
      }).catch(() => {});
    }
    setAdminSessionToken(null);
    setAdminMode(false);
  }, [adminSessionToken]);

  // Member Signup (creates /users/{uid} + /players/{uid})
  const registerMemberProfile = useCallback(
    async (name: string, nickname: string, grade: Grade) => {
      if (!auth.currentUser) return;
      const uid = auth.currentUser.uid;
      const email = auth.currentUser.email || `${uid}@quick.local`;
      const cleanName = name.trim().slice(0, 30);
      const cleanNick = nickname.trim().slice(0, 30);
      if (!cleanName) return;

      const batch = writeBatch(db);
      batch.set(doc(db, 'users', uid), {
        uid,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'players', uid), {
        lobbyId: 'main',
        uid,
        name: cleanName,
        nickname: cleanNick,
        grade,
        isGuest: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `players/${uid}`);
      }
    },
    []
  );

  // Owner-only edit of own name & nickname
  const updateOwnProfile = useCallback(
    async (name: string, nickname: string) => {
      if (!auth.currentUser) return;
      const uid = auth.currentUser.uid;
      const cleanName = name.trim().slice(0, 30);
      const cleanNick = nickname.trim().slice(0, 30);
      if (!cleanName) return;

      const path = `players/${uid}`;
      try {
        await updateDoc(doc(db, 'players', uid), {
          name: cleanName,
          nickname: cleanNick,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    []
  );

  // Atomic read-merge-write helper for /lobbies/main so concurrent participants never overwrite each other
  const mutateLobby = useCallback(
    async (updater: (current: LobbyDocData) => LobbyDocData | null) => {
      const actorId = getActorId();
      const lobbyRef = doc(db, 'lobbies', 'main');
      const path = 'lobbies/main';
      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(lobbyRef);
          const base = snap.exists()
            ? parseLobbyDoc(snap.data() as Record<string, unknown>)
            : DEFAULT_LOBBY;
          const next = updater(base);
          if (!next) return;
          tx.set(lobbyRef, buildLobbyFirestorePayload(next, actorId));
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    []
  );

  // Helper to persist /lobbies/main (collaborative in open mode)
  const writeLobby = useCallback(async (next: LobbyDocData) => {
    const actorId = getActorId();
    const path = 'lobbies/main';
    try {
      await setDoc(
        doc(db, 'lobbies', 'main'),
        buildLobbyFirestorePayload(next, actorId)
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }, []);

  // Shared real-time screen controls synced to all participants
  const setSharedTab = useCallback(
    async (tab: SharedTab) => {
      await mutateLobby((cur) =>
        cur.activeTab === tab ? null : { ...cur, activeTab: tab }
      );
    },
    [mutateLobby]
  );

  const setActiveOverlay = useCallback(
    async (overlay: SharedOverlay) => {
      await mutateLobby((cur) =>
        cur.activeOverlay === overlay ? null : { ...cur, activeOverlay: overlay }
      );
    },
    [mutateLobby]
  );

  const setSharedSelectedPlayerId = useCallback(
    async (playerId: string) => {
      const cleanId = playerId.trim().slice(0, 128);
      await mutateLobby((cur) =>
        cur.selectedPlayerId === cleanId
          ? null
          : { ...cur, selectedPlayerId: cleanId }
      );
    },
    [mutateLobby]
  );

  const setSharedWaitingSort = useCallback(
    async (sort: WaitingSort) => {
      await mutateLobby((cur) =>
        cur.waitingSort === sort ? null : { ...cur, waitingSort: sort }
      );
    },
    [mutateLobby]
  );

  // Automatically place a newly logged-in / signed-up user into 대기자 명단 first
  useEffect(() => {
    if (
      !authReady ||
      !authUser ||
      !playersLoaded ||
      !lobbyLoaded ||
      !currentPlayerProfile
    ) {
      return;
    }
    const uid = authUser.uid;
    const sessionKey = `aram_login_waitlisted_${uid}`;
    try {
      if (sessionStorage.getItem(sessionKey) === '1') {
        return;
      }
      sessionStorage.setItem(sessionKey, '1');
    } catch {
      // Proceed if sessionStorage is unavailable
    }

    mutateLobby((cur) => {
      if (
        cur.team1Ids.includes(uid) ||
        cur.team2Ids.includes(uid) ||
        cur.waitlistIds.includes(uid)
      ) {
        return null;
      }
      return {
        ...cur,
        excludedIds: cur.excludedIds.filter((id) => id !== uid),
        waitlistIds: [...cur.waitlistIds, uid],
      };
    });
  }, [
    authReady,
    authUser,
    playersLoaded,
    lobbyLoaded,
    currentPlayerProfile,
    mutateLobby,
  ]);

  // Add guest player -> automatically lands in 대기자 명단 (no login required)
  const addPlayer = useCallback(
    async (name: string, nickname: string, grade: Grade) => {
      const cleanName = name.trim().slice(0, 30);
      const cleanNick = nickname.trim().slice(0, 30);
      if (!cleanName) return;
      const guestId = generateId('guest');
      const path = `players/${guestId}`;
      try {
        await setDoc(doc(db, 'players', guestId), {
          lobbyId: 'main',
          uid: guestId,
          name: cleanName,
          nickname: cleanNick,
          grade,
          isGuest: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await mutateLobby((cur) => ({
          ...cur,
          excludedIds: cur.excludedIds.filter((id) => id !== guestId),
          waitlistIds: cur.waitlistIds.includes(guestId)
            ? cur.waitlistIds
            : [...cur.waitlistIds, guestId],
        }));
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [mutateLobby]
  );

  // Player updates:
  // - Registered user's name & nickname: strictly owner-only
  // - Registered user's grade (tier): strictly Admin Mode only
  // - Guest name, nickname & grade (tier): editable in open mode without login
  const updatePlayer = useCallback(
    async (
      id: string,
      updates: Partial<Pick<Player, 'name' | 'nickname' | 'grade'>>
    ) => {
      const target = playerMap.get(id);
      if (!target) return;

      const path = `players/${id}`;

      try {
        if (target.isGuest) {
          const payload: Record<string, unknown> = {
            updatedAt: serverTimestamp(),
          };
          if (updates.name !== undefined) {
            payload.name = updates.name.trim().slice(0, 30) || target.name;
          }
          if (updates.nickname !== undefined) {
            payload.nickname = updates.nickname.trim().slice(0, 30);
          }
          if (updates.grade !== undefined) {
            payload.grade = updates.grade;
          }
          await updateDoc(doc(db, 'players', id), payload);
          return;
        }

        // Registered user requires signed-in owner or admin
        if (!auth.currentUser) return;
        const isSelf = id === auth.currentUser.uid;
        const payload: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        let hasChange = false;

        if (isSelf && updates.name !== undefined) {
          payload.name = updates.name.trim().slice(0, 30) || target.name;
          hasChange = true;
        }
        if (isSelf && updates.nickname !== undefined) {
          payload.nickname = updates.nickname.trim().slice(0, 30);
          hasChange = true;
        }
        if (isAdminActive && updates.grade !== undefined) {
          payload.grade = updates.grade;
          hasChange = true;
        }

        if (hasChange) {
          await updateDoc(doc(db, 'players', id), payload);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [playerMap, isAdminActive]
  );

  // ADMIN ONLY: 일반 계정 / 게스트 삭제
  const deletePlayer = useCallback(
    async (id: string) => {
      if (!auth.currentUser || !isAdminActive) return;
      try {
        if (
          lobby.team1Ids.includes(id) ||
          lobby.team2Ids.includes(id) ||
          lobby.waitlistIds.includes(id) ||
          lobby.excludedIds.includes(id) ||
          lobby.team1CaptainId === id ||
          lobby.team2CaptainId === id ||
          Boolean(lobby.depositStatus[id])
        ) {
          const nextDepositStatus = { ...lobby.depositStatus };
          delete nextDepositStatus[id];
          await writeLobby({
            ...lobby,
            team1Ids: lobby.team1Ids.filter((pid) => pid !== id),
            team2Ids: lobby.team2Ids.filter((pid) => pid !== id),
            waitlistIds: lobby.waitlistIds.filter((pid) => pid !== id),
            excludedIds: lobby.excludedIds.filter((pid) => pid !== id),
            team1CaptainId: lobby.team1CaptainId === id ? '' : lobby.team1CaptainId,
            team2CaptainId: lobby.team2CaptainId === id ? '' : lobby.team2CaptainId,
            depositStatus: nextDepositStatus,
          });
        }
        await deleteDoc(doc(db, 'players', id));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `players/${id}`);
      }
    },
    [isAdminActive, lobby, writeLobby]
  );

  const canCurrentUserDraftTeam = useCallback(
    (team: TeamSide): boolean => {
      const captainId = team === 1 ? lobby.team1CaptainId : lobby.team2CaptainId;
      if (!captainId) return false;
      const captain = playerMap.get(captainId);
      if (!captain) return false;
      if (!auth.currentUser) return true;
      return captain.id === auth.currentUser.uid || Boolean(captain.isGuest);
    },
    [lobby.team1CaptainId, lobby.team2CaptainId, playerMap]
  );

  const isMatchFinished = useMemo(
    () => getSeriesScore(lobby.currentSets).seriesWinner !== null,
    [lobby.currentSets]
  );

  const isDraftLocked = useMemo(
    () =>
      !isMatchFinished &&
      (lobby.rpsWinnerTeam !== 0 ||
        lobby.draftTurnIndex > 0 ||
        lobby.draftPendingIds.length > 0 ||
        lobby.team1Ids.length > 1 ||
        lobby.team2Ids.length > 1),
    [
      isMatchFinished,
      lobby.rpsWinnerTeam,
      lobby.draftTurnIndex,
      lobby.draftPendingIds.length,
      lobby.team1Ids.length,
      lobby.team2Ids.length,
    ]
  );

  const draftSchedule = useMemo(() => {
    if (lobby.rpsWinnerTeam === 0) return [];
    return buildDraftSchedule(
      lobby.format,
      lobby.rpsWinnerTeam,
      lobby.draftMode
    );
  }, [lobby.format, lobby.rpsWinnerTeam, lobby.draftMode]);

  const currentDraftTurn = useMemo(() => {
    if (lobby.rpsWinnerTeam === 0) return null;
    return draftSchedule[lobby.draftTurnIndex] ?? null;
  }, [lobby.rpsWinnerTeam, draftSchedule, lobby.draftTurnIndex]);

  const setFormat = useCallback(
    async (nextFormat: MatchFormat) => {
      if (isDraftLocked && !isAdminActive) return;
      const nextTeam1 = lobby.team1Ids.slice(0, nextFormat);
      const nextTeam2 = lobby.team2Ids.slice(0, nextFormat);
      await writeLobby({
        ...lobby,
        format: nextFormat,
        team1Ids: nextTeam1,
        team2Ids: nextTeam2,
        team1CaptainId: nextTeam1.includes(lobby.team1CaptainId)
          ? lobby.team1CaptainId
          : '',
        team2CaptainId: nextTeam2.includes(lobby.team2CaptainId)
          ? lobby.team2CaptainId
          : '',
        matchStarted: false,
      });
    },
    [lobby, isDraftLocked, isAdminActive, writeLobby]
  );

  const setDraftMode = useCallback(
    async (mode: DraftPickMode) => {
      if (!isAdminActive && (lobby.draftTurnIndex > 0 || lobby.draftPendingIds.length > 0)) {
        return;
      }
      await writeLobby({
        ...lobby,
        draftMode: mode,
      });
    },
    [lobby, isAdminActive, writeLobby]
  );

  const confirmDraftModeSelection = useCallback(async () => {
    if (!lobby.team1CaptainId || !lobby.team2CaptainId) return;
    const isCaptainOrGuestCap =
      canCurrentUserDraftTeam(1) || canCurrentUserDraftTeam(2);
    if (!isAdminActive && !isCaptainOrGuestCap) return;
    await mutateLobby((cur) => ({
      ...cur,
      draftModeConfirmed: true,
      activeOverlay: 'rps',
    }));
  }, [
    lobby.team1CaptainId,
    lobby.team2CaptainId,
    isAdminActive,
    canCurrentUserDraftTeam,
    mutateLobby,
  ]);

  const submitRpsChoice = useCallback(
    async (team: TeamSide, choice: RpsChoice) => {
      if (!lobby.team1CaptainId || !lobby.team2CaptainId) return;
      if (lobby.rpsWinnerTeam !== 0) return;
      if (!isAdminActive && !canCurrentUserDraftTeam(team)) return;

      const actorId = getActorId();
      const lobbyRef = doc(db, 'lobbies', 'main');

      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(lobbyRef);
          const base = snap.exists()
            ? parseLobbyDoc(snap.data() as Record<string, unknown>)
            : lobby;

          if (base.rpsWinnerTeam !== 0) return;

          const curC1 = base.rpsTeam1Choice;
          const curC2 = base.rpsTeam2Choice;

          // Lock choice once submitted in the current round
          if (team === 1 && curC1) return;
          if (team === 2 && curC2) return;

          const nextC1: RpsChoice | '' = team === 1 ? choice : curC1;
          const nextC2: RpsChoice | '' = team === 2 ? choice : curC2;

          if (nextC1 && nextC2) {
            const winner = resolveRpsWinner(nextC1, nextC2);
            if (winner === 0) {
              const prevMatch = base.rpsLastTieText.match(/^(\d+)차전/);
              const tieRound = prevMatch ? Number(prevMatch[1]) + 1 : 1;
              const tieText = `${tieRound}차전 · ${getRpsChoiceLabel(
                nextC1
              )} vs ${getRpsChoiceLabel(nextC2)} · 무승부`;
              tx.set(
                lobbyRef,
                buildLobbyFirestorePayload(
                  {
                    ...base,
                    draftModeConfirmed: true,
                    rpsTeam1Choice: '',
                    rpsTeam2Choice: '',
                    rpsLastTieText: tieText.slice(0, 60),
                    rpsWinnerTeam: 0,
                    draftTurnIndex: 0,
                    draftPendingIds: [],
                    matchStarted: false,
                    activeOverlay: 'rps',
                  },
                  actorId
                )
              );
            } else {
              tx.set(
                lobbyRef,
                buildLobbyFirestorePayload(
                  {
                    ...base,
                    draftModeConfirmed: true,
                    rpsTeam1Choice: nextC1,
                    rpsTeam2Choice: nextC2,
                    rpsLastTieText: '',
                    rpsWinnerTeam: winner,
                    draftTurnIndex: 0,
                    draftPendingIds: [],
                    matchStarted: false,
                    activeOverlay: 'rps',
                  },
                  actorId
                )
              );
            }
          } else {
            tx.set(
              lobbyRef,
              buildLobbyFirestorePayload(
                {
                  ...base,
                  draftModeConfirmed: true,
                  rpsTeam1Choice: nextC1,
                  rpsTeam2Choice: nextC2,
                  matchStarted: false,
                  activeOverlay: 'rps',
                },
                actorId
              )
            );
          }
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'lobbies/main');
      }
    },
    [lobby, isAdminActive, canCurrentUserDraftTeam]
  );

  // Players in 대기자 명단 or 명단 제외 can NEVER be assigned straight to Team 1/2 — they must join 참여자 명단 first
  const assignToTeam = useCallback(
    async (playerId: string, team: TeamSide) => {
      if (
        lobby.waitlistIds.includes(playerId) ||
        lobby.excludedIds.includes(playerId)
      ) {
        return;
      }

      if (isAdminActive) {
        const targetIds = team === 1 ? lobby.team1Ids : lobby.team2Ids;
        if (targetIds.includes(playerId)) return;
        if (targetIds.length >= lobby.format) return;

        const nextTeam1 =
          team === 1
            ? [...lobby.team1Ids.filter((id) => id !== playerId), playerId]
            : lobby.team1Ids.filter((id) => id !== playerId);
        const nextTeam2 =
          team === 2
            ? [...lobby.team2Ids.filter((id) => id !== playerId), playerId]
            : lobby.team2Ids.filter((id) => id !== playerId);

        const nextCap1 = nextTeam1[0] ?? '';
        const nextCap2 = nextTeam2[0] ?? '';
        const shouldOpenMode =
          Boolean(nextCap1 && nextCap2) &&
          !lobby.draftModeConfirmed &&
          lobby.rpsWinnerTeam === 0 &&
          nextTeam1.length === 1 &&
          nextTeam2.length === 1;

        await writeLobby({
          ...lobby,
          team1Ids: nextTeam1,
          team2Ids: nextTeam2,
          team1CaptainId: nextCap1,
          team2CaptainId: nextCap2,
          activeOverlay: shouldOpenMode ? 'mode' : lobby.activeOverlay,
        });
        return;
      }

      if (isMatchFinished) return;

      // Placing the first (top) player into an empty Team 1 or Team 2 automatically makes them captain
      const isTargetEmpty =
        team === 1
          ? lobby.team1Ids.length === 0
          : lobby.team2Ids.length === 0;
      if (isTargetEmpty && !isDraftLocked) {
        if (
          lobby.team1Ids.includes(playerId) ||
          lobby.team2Ids.includes(playerId)
        ) {
          return;
        }
        const nextTeam1 = team === 1 ? [playerId] : lobby.team1Ids;
        const nextTeam2 = team === 2 ? [playerId] : lobby.team2Ids;
        const nextCap1 = nextTeam1[0] ?? '';
        const nextCap2 = nextTeam2[0] ?? '';
        await writeLobby({
          ...lobby,
          team1Ids: nextTeam1,
          team2Ids: nextTeam2,
          team1CaptainId: nextCap1,
          team2CaptainId: nextCap2,
          draftModeConfirmed: false,
          rpsTeam1Choice: '',
          rpsTeam2Choice: '',
          rpsLastTieText: '',
          rpsWinnerTeam: 0,
          draftTurnIndex: 0,
          draftPendingIds: [],
          matchStarted: false,
          activeOverlay: nextCap1 && nextCap2 ? 'mode' : '',
        });
        return;
      }

      if (!lobby.team1CaptainId || !lobby.team2CaptainId) return;
      if (lobby.rpsWinnerTeam === 0 || !currentDraftTurn) return;
      if (currentDraftTurn.team !== team) return;
      if (!canCurrentUserDraftTeam(team)) return;

      // Must come strictly from 참여자 명단 (not waitlist, not excluded, not already on a team)
      if (
        lobby.team1Ids.includes(playerId) ||
        lobby.team2Ids.includes(playerId) ||
        lobby.waitlistIds.includes(playerId) ||
        lobby.excludedIds.includes(playerId)
      ) {
        return;
      }

      if (lobby.draftPendingIds.length >= currentDraftTurn.count) return;
      const targetIds = team === 1 ? lobby.team1Ids : lobby.team2Ids;
      if (targetIds.length >= lobby.format) return;

      const nextTeam1 =
        team === 1 ? [...lobby.team1Ids, playerId] : lobby.team1Ids;
      const nextTeam2 =
        team === 2 ? [...lobby.team2Ids, playerId] : lobby.team2Ids;

      await writeLobby({
        ...lobby,
        team1Ids: nextTeam1,
        team2Ids: nextTeam2,
        team1CaptainId: nextTeam1[0] ?? '',
        team2CaptainId: nextTeam2[0] ?? '',
        draftPendingIds: [...lobby.draftPendingIds, playerId],
        activeOverlay: '',
      });
    },
    [
      lobby,
      isAdminActive,
      isMatchFinished,
      isDraftLocked,
      currentDraftTurn,
      canCurrentUserDraftTeam,
      writeLobby,
    ]
  );

  // Undo a pick ONLY while still pending (or anytime for Admin)
  const cancelPendingPick = useCallback(
    async (playerId: string) => {
      if (!isAdminActive && isMatchFinished) return;
      if (!lobby.draftPendingIds.includes(playerId)) return;
      if (
        !isAdminActive &&
        (!currentDraftTurn || !canCurrentUserDraftTeam(currentDraftTurn.team))
      ) {
        return;
      }

      await writeLobby({
        ...lobby,
        team1Ids: lobby.team1Ids.filter((id) => id !== playerId),
        team2Ids: lobby.team2Ids.filter((id) => id !== playerId),
        draftPendingIds: lobby.draftPendingIds.filter((id) => id !== playerId),
      });
    },
    [
      lobby,
      isAdminActive,
      isMatchFinished,
      currentDraftTurn,
      canCurrentUserDraftTeam,
      writeLobby,
    ]
  );

  // Confirm current turn's picks -> locks them permanently until 3-set series ends, passes turn
  const confirmDraftTurn = useCallback(async () => {
    if (!isAdminActive && isMatchFinished) return;
    if (
      !currentDraftTurn ||
      (!isAdminActive && !canCurrentUserDraftTeam(currentDraftTurn.team))
    ) {
      return;
    }
    const readyByQuota = lobby.draftPendingIds.length >= currentDraftTurn.count;
    const readyByEmptyPool =
      lobby.draftPendingIds.length > 0 && participantPlayers.length === 0;
    if (!isAdminActive && !readyByQuota && !readyByEmptyPool) return;

    await writeLobby({
      ...lobby,
      draftPendingIds: [],
      draftTurnIndex: lobby.draftTurnIndex + 1,
    });
  }, [
    lobby,
    isAdminActive,
    isMatchFinished,
    currentDraftTurn,
    canCurrentUserDraftTeam,
    participantPlayers.length,
    writeLobby,
  ]);

  // Once confirmed on a team, players CANNOT be unassigned until 3-set match completes (Admin can anytime)
  const unassignPlayer = useCallback(
    async (playerId: string) => {
      if (lobby.draftPendingIds.includes(playerId) && !isAdminActive) {
        await cancelPendingPick(playerId);
        return;
      }
      if (!isMatchFinished && !isAdminActive) return;

      const nextT1 = lobby.team1Ids.filter((id) => id !== playerId);
      const nextT2 = lobby.team2Ids.filter((id) => id !== playerId);
      await writeLobby({
        ...lobby,
        team1Ids: nextT1,
        team2Ids: nextT2,
        draftPendingIds: lobby.draftPendingIds.filter((id) => id !== playerId),
        team1CaptainId:
          lobby.team1CaptainId === playerId ? '' : lobby.team1CaptainId,
        team2CaptainId:
          lobby.team2CaptainId === playerId ? '' : lobby.team2CaptainId,
        matchStarted:
          nextT1.length === lobby.format && nextT2.length === lobby.format
            ? lobby.matchStarted
            : false,
      });
    },
    [lobby, isMatchFinished, isAdminActive, cancelPendingPick, writeLobby]
  );

  const moveToWaitlist = useCallback(
    async (playerId: string) => {
      await mutateLobby((cur) => {
        const seriesDone =
          getSeriesScore(cur.currentSets).seriesWinner !== null;
        if (
          !seriesDone &&
          !isAdminActive &&
          (cur.team1Ids.includes(playerId) || cur.team2Ids.includes(playerId))
        ) {
          return null;
        }
        if (cur.waitlistIds.includes(playerId) && !cur.excludedIds.includes(playerId)) {
          return null;
        }
        const nextT1 = cur.team1Ids.filter((id) => id !== playerId);
        const nextT2 = cur.team2Ids.filter((id) => id !== playerId);
        return {
          ...cur,
          team1Ids: nextT1,
          team2Ids: nextT2,
          draftPendingIds: cur.draftPendingIds.filter((id) => id !== playerId),
          waitlistIds: cur.waitlistIds.includes(playerId)
            ? cur.waitlistIds
            : [...cur.waitlistIds, playerId],
          excludedIds: cur.excludedIds.filter((id) => id !== playerId),
          team1CaptainId:
            cur.team1CaptainId === playerId ? '' : cur.team1CaptainId,
          team2CaptainId:
            cur.team2CaptainId === playerId ? '' : cur.team2CaptainId,
          matchStarted:
            nextT1.length === cur.format && nextT2.length === cur.format
              ? cur.matchStarted
              : false,
        };
      });
    },
    [isAdminActive, mutateLobby]
  );

  // Move to 참여자 명단 (hard cap MAX_PARTICIPANTS = 10 when entering from 대기자 명단 / 명단 제외)
  const returnToParticipants = useCallback(
    async (playerId: string) => {
      await mutateLobby((cur) => {
        const seriesDone =
          getSeriesScore(cur.currentSets).seriesWinner !== null;
        const isCurrentlyOnTeam =
          cur.team1Ids.includes(playerId) || cur.team2Ids.includes(playerId);
        if (!seriesDone && !isAdminActive && isCurrentlyOnTeam) {
          return null;
        }
        if (!isCurrentlyOnTeam) {
          const nonParticipants = new Set([
            ...cur.team1Ids,
            ...cur.team2Ids,
            ...cur.waitlistIds,
            ...cur.excludedIds,
          ]);
          const currentParticipantCount = playersRef.current.filter(
            (p) => !nonParticipants.has(p.id)
          ).length;
          if (currentParticipantCount >= MAX_PARTICIPANTS) {
            return null;
          }
        }
        const nextT1 = cur.team1Ids.filter((id) => id !== playerId);
        const nextT2 = cur.team2Ids.filter((id) => id !== playerId);
        return {
          ...cur,
          team1Ids: nextT1,
          team2Ids: nextT2,
          draftPendingIds: cur.draftPendingIds.filter((id) => id !== playerId),
          waitlistIds: cur.waitlistIds.filter((id) => id !== playerId),
          excludedIds: cur.excludedIds.filter((id) => id !== playerId),
          team1CaptainId:
            cur.team1CaptainId === playerId ? '' : cur.team1CaptainId,
          team2CaptainId:
            cur.team2CaptainId === playerId ? '' : cur.team2CaptainId,
          matchStarted:
            nextT1.length === cur.format && nextT2.length === cur.format
              ? cur.matchStarted
              : false,
        };
      });
    },
    [isAdminActive, mutateLobby]
  );

  const excludeFromWaitlist = useCallback(
    async (playerId: string) => {
      await mutateLobby((cur) => {
        const seriesDone =
          getSeriesScore(cur.currentSets).seriesWinner !== null;
        if (
          !seriesDone &&
          !isAdminActive &&
          (cur.team1Ids.includes(playerId) || cur.team2Ids.includes(playerId))
        ) {
          return null;
        }
        const nextT1 = cur.team1Ids.filter((id) => id !== playerId);
        const nextT2 = cur.team2Ids.filter((id) => id !== playerId);
        const nextWaitlist = cur.waitlistIds.filter((id) => id !== playerId);
        const nextExcluded = cur.excludedIds.includes(playerId)
          ? cur.excludedIds
          : [...cur.excludedIds, playerId];
        return {
          ...cur,
          team1Ids: nextT1,
          team2Ids: nextT2,
          draftPendingIds: cur.draftPendingIds.filter((id) => id !== playerId),
          waitlistIds: nextWaitlist,
          excludedIds: nextExcluded,
          team1CaptainId:
            cur.team1CaptainId === playerId ? '' : cur.team1CaptainId,
          team2CaptainId:
            cur.team2CaptainId === playerId ? '' : cur.team2CaptainId,
          matchStarted:
            nextT1.length === cur.format && nextT2.length === cur.format
              ? cur.matchStarted
              : false,
        };
      });
    },
    [isAdminActive, mutateLobby]
  );

  const assignCaptain = useCallback(
    async (playerId: string, team: TeamSide) => {
      if (isDraftLocked && !isAdminActive) return;

      if (
        lobby.waitlistIds.includes(playerId) ||
        lobby.excludedIds.includes(playerId)
      ) {
        return;
      }

      if (!isAdminActive) {
        if (
          lobby.team1Ids.includes(playerId) ||
          lobby.team2Ids.includes(playerId)
        ) {
          return;
        }
        if (team === 1 && lobby.team1CaptainId) return;
        if (team === 2 && lobby.team2CaptainId) return;
      }

      const cleanTeam1 = lobby.team1Ids.filter((id) => id !== playerId);
      const cleanTeam2 = lobby.team2Ids.filter((id) => id !== playerId);

      const nextTeam1 =
        team === 1 ? [playerId, ...cleanTeam1].slice(0, lobby.format) : cleanTeam1;
      const nextTeam2 =
        team === 2 ? [playerId, ...cleanTeam2].slice(0, lobby.format) : cleanTeam2;

      const nextTeam1CaptainId =
        team === 1
          ? playerId
          : lobby.team1CaptainId === playerId
          ? ''
          : lobby.team1CaptainId;
      const nextTeam2CaptainId =
        team === 2
          ? playerId
          : lobby.team2CaptainId === playerId
          ? ''
          : lobby.team2CaptainId;

      await writeLobby({
        ...lobby,
        team1Ids: nextTeam1,
        team2Ids: nextTeam2,
        waitlistIds: lobby.waitlistIds.filter((id) => id !== playerId),
        team1CaptainId: nextTeam1CaptainId,
        team2CaptainId: nextTeam2CaptainId,
        draftModeConfirmed: false,
        rpsTeam1Choice: '',
        rpsTeam2Choice: '',
        rpsLastTieText: '',
        rpsWinnerTeam: 0,
        draftTurnIndex: 0,
        draftPendingIds: [],
        matchStarted: false,
        activeOverlay:
          nextTeam1CaptainId && nextTeam2CaptainId ? 'mode' : '',
      });
    },
    [lobby, isDraftLocked, isAdminActive, writeLobby]
  );

  const clearCaptain = useCallback(
    async (team: TeamSide) => {
      if (isDraftLocked && !isAdminActive) return;
      const currentCaptainId =
        team === 1 ? lobby.team1CaptainId : lobby.team2CaptainId;
      if (!currentCaptainId) return;
      const currentCaptain = playerMap.get(currentCaptainId);
      if (
        auth.currentUser &&
        currentCaptain &&
        !currentCaptain.isGuest &&
        currentCaptain.id !== auth.currentUser.uid &&
        !isAdminActive
      ) {
        return;
      }
      await writeLobby({
        ...lobby,
        team1Ids:
          team === 1
            ? lobby.team1Ids.filter((id) => id !== currentCaptainId)
            : lobby.team1Ids,
        team2Ids:
          team === 2
            ? lobby.team2Ids.filter((id) => id !== currentCaptainId)
            : lobby.team2Ids,
        team1CaptainId: team === 1 ? '' : lobby.team1CaptainId,
        team2CaptainId: team === 2 ? '' : lobby.team2CaptainId,
        draftModeConfirmed: false,
        rpsTeam1Choice: '',
        rpsTeam2Choice: '',
        rpsLastTieText: '',
        rpsWinnerTeam: 0,
        draftTurnIndex: 0,
        draftPendingIds: [],
        matchStarted: false,
        activeOverlay: '',
      });
    },
    [lobby, isDraftLocked, playerMap, isAdminActive, writeLobby]
  );

  const swapTeams = useCallback(async () => {
    if (isDraftLocked && !isAdminActive) return;
    await writeLobby({
      ...lobby,
      team1Ids: lobby.team2Ids,
      team2Ids: lobby.team1Ids,
      team1CaptainId: lobby.team2CaptainId,
      team2CaptainId: lobby.team1CaptainId,
      rpsTeam1Choice: lobby.rpsTeam2Choice,
      rpsTeam2Choice: lobby.rpsTeam1Choice,
      rpsWinnerTeam:
        lobby.rpsWinnerTeam === 1 ? 2 : lobby.rpsWinnerTeam === 2 ? 1 : 0,
    });
  }, [lobby, isDraftLocked, isAdminActive, writeLobby]);

  // Full redraft reset button: resets teams, captains, draft mode confirmation, RPS, sets & deposit checks anytime
  const clearTeams = useCallback(async () => {
    await writeLobby({
      ...lobby,
      team1Ids: [],
      team2Ids: [],
      team1CaptainId: '',
      team2CaptainId: '',
      draftModeConfirmed: false,
      rpsTeam1Choice: '',
      rpsTeam2Choice: '',
      rpsLastTieText: '',
      rpsWinnerTeam: 0,
      draftTurnIndex: 0,
      draftPendingIds: [],
      currentSets: [null, null, null],
      currentMatchRecordedId: null,
      matchStarted: false,
      depositStatus: {},
      activeOverlay: '',
    });
  }, [lobby, writeLobby]);

  const startActiveMatch = useCallback(async () => {
    const uid = auth.currentUser?.uid ?? '';
    await mutateLobby((cur) => {
      const isInActiveMatch =
        !uid || cur.team1Ids.includes(uid) || cur.team2Ids.includes(uid);
      if (!isInActiveMatch && !isAdminActive) return null;

      const teamsReady =
        cur.team1Ids.length === cur.format &&
        cur.team2Ids.length === cur.format &&
        cur.draftPendingIds.length === 0;
      if (!teamsReady && !isAdminActive) return null;

      return {
        ...cur,
        matchStarted: true,
        activeOverlay: '',
      };
    });
  }, [isAdminActive, mutateLobby]);

  const buildSideBetSnapshots = useCallback(
    (bets: SideBet[]): SideBetSnapshot[] =>
      bets.map((b) => {
        const req = playerMap.get(b.requesterId);
        const effectiveAcceptors = b.selectedAcceptorIds.filter((aid) =>
          b.acceptorIds.includes(aid)
        );
        const acceptorNames = effectiveAcceptors
          .map((aid) => playerMap.get(aid))
          .filter((p): p is Player => Boolean(p))
          .map((p) => formatPlayerDisplayName(p.name, p.nickname));
        return {
          id: b.id,
          requesterName: req
            ? formatPlayerDisplayName(req.name, req.nickname)
            : '알 수 없음',
          requesterTeam: b.requesterTeam,
          acceptorNames,
          acceptorTeam: b.acceptorTeam,
          cost: formatSideCostPoint(b.cost),
          winnerSide: b.winnerSide,
        };
      }),
    [playerMap]
  );

  const recordSetWinner = useCallback(
    async (setIndex: 0 | 1 | 2, winner: TeamSide | null) => {
      const signedInUid = auth.currentUser?.uid ?? '';
      const actorId = getActorId();
      const isInActiveMatch =
        !signedInUid ||
        lobby.team1Ids.includes(signedInUid) ||
        lobby.team2Ids.includes(signedInUid);
      if (!isInActiveMatch && !isAdminActive) return;

      const isMatchActive =
        lobby.matchStarted || lobby.currentSets.some((s) => s !== null);
      if (!isMatchActive && !isAdminActive) return;

      // Enforce sequential 1 -> 2 -> 3 set input while still allowing editing already-recorded sets
      if (!isAdminActive) {
        const cur0 = lobby.currentSets[0];
        const cur1 = lobby.currentSets[1];
        const cur2 = lobby.currentSets[2];
        const isCurrently2to0 =
          (cur0 === 1 && cur1 === 1) || (cur0 === 2 && cur1 === 2);

        if (setIndex === 1 && cur0 === null && cur1 === null) return;
        if (setIndex === 2) {
          if (isCurrently2to0) return;
          if ((cur0 === null || cur1 === null) && cur2 === null) return;
        }
      }

      const nextSets: [SetResult, SetResult, SetResult] = [
        ...lobby.currentSets,
      ];
      nextSets[setIndex] = nextSets[setIndex] === winner ? null : winner;

      const { team1Wins, team2Wins, seriesWinner } = getSeriesScore(nextSets);

      if ((team1Wins >= 2 || team2Wins >= 2) && setIndex < 2) {
        const firstTwoT1 =
          (nextSets[0] === 1 ? 1 : 0) + (nextSets[1] === 1 ? 1 : 0);
        const firstTwoT2 =
          (nextSets[0] === 2 ? 1 : 0) + (nextSets[1] === 2 ? 1 : 0);
        if (firstTwoT1 === 2 || firstTwoT2 === 2) {
          nextSets[2] = null;
        }
      }

      const toSnapshots = (ids: string[]): PlayerSnapshot[] =>
        ids
          .map((id) => playerMap.get(id))
          .filter((p): p is Player => Boolean(p))
          .map((p) => ({
            id: p.id,
            name: p.name,
            nickname: p.nickname,
            grade: p.grade,
          }));

      // Automatically settle side bets when the BO3 series finishes (or clear when reverted)
      const settledSideBets: SideBet[] = sideBets.map((bet) => {
        if (seriesWinner === null) {
          return { ...bet, winnerSide: null };
        }
        const validSelected = bet.selectedAcceptorIds.filter((aid) =>
          bet.acceptorIds.includes(aid)
        );
        if (validSelected.length === 0) {
          return bet;
        }
        const autoWinner: 'requester' | 'acceptor' =
          bet.requesterTeam === seriesWinner ? 'requester' : 'acceptor';
        return { ...bet, winnerSide: autoWinner };
      });

      const batch = writeBatch(db);
      for (const bet of settledSideBets) {
        const prevBet = sideBets.find((b) => b.id === bet.id);
        if (prevBet && prevBet.winnerSide !== bet.winnerSide) {
          batch.update(doc(db, 'lobbies', 'main', 'sideBets', bet.id), {
            winnerSide: bet.winnerSide ?? '',
            updatedAt: serverTimestamp(),
          });
        }
      }

      let nextRecordedId = lobby.currentMatchRecordedId;

      if (seriesWinner !== null) {
        const matchId = lobby.currentMatchRecordedId || generateId('match');
        const isExisting = Boolean(lobby.currentMatchRecordedId);
        nextRecordedId = matchId;

        if (isExisting) {
          batch.update(doc(db, 'matches', matchId), {
            format: lobby.format,
            mainStake: formatStakeDisplay(lobby.mainStake),
            team1Ids: lobby.team1Ids.slice(0, 5),
            team2Ids: lobby.team2Ids.slice(0, 5),
            team1Snapshot: toSnapshots(lobby.team1Ids),
            team2Snapshot: toSnapshots(lobby.team2Ids),
            sets: setsToFirestore(nextSets),
            winner: seriesWinner,
            sideBets: buildSideBetSnapshots(settledSideBets),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(doc(db, 'matches', matchId), {
            lobbyId: 'main',
            format: lobby.format,
            mainStake: formatStakeDisplay(lobby.mainStake),
            team1Ids: lobby.team1Ids.slice(0, 5),
            team2Ids: lobby.team2Ids.slice(0, 5),
            team1Snapshot: toSnapshots(lobby.team1Ids),
            team2Snapshot: toSnapshots(lobby.team2Ids),
            sets: setsToFirestore(nextSets),
            winner: seriesWinner,
            sideBets: buildSideBetSnapshots(settledSideBets),
            recordedBy: actorId,
            playedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else if (lobby.currentMatchRecordedId) {
        if (isAdminActive) {
          batch.delete(doc(db, 'matches', lobby.currentMatchRecordedId));
          nextRecordedId = null;
        }
      }

      const prevSeriesWinner = getSeriesScore(lobby.currentSets).seriesWinner;
      const nextOverlay: SharedOverlay =
        seriesWinner !== null
          ? prevSeriesWinner !== seriesWinner
            ? 'victory'
            : lobby.activeOverlay
          : lobby.activeOverlay === 'victory'
          ? ''
          : lobby.activeOverlay;

      const nextDepositStatus =
        seriesWinner === null || seriesWinner !== prevSeriesWinner
          ? {}
          : lobby.depositStatus;

      batch.set(
        doc(db, 'lobbies', 'main'),
        buildLobbyFirestorePayload(
          {
            ...lobby,
            currentSets: nextSets,
            currentMatchRecordedId: nextRecordedId ?? null,
            matchStarted: true,
            depositStatus: nextDepositStatus,
            activeOverlay: nextOverlay,
          },
          actorId
        )
      );

      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'lobbies/main');
      }
    },
    [isAdminActive, lobby, playerMap, sideBets, buildSideBetSnapshots]
  );

  // Real-time post-match deposit check-off (who on losing team paid whom on winning team)
  const updateDepositStatus = useCallback(
    async (fromPlayerId: string, patch: Partial<DepositRecord>) => {
      if (!fromPlayerId) return;
      await mutateLobby((cur) => {
        const prev = cur.depositStatus[fromPlayerId] ?? {
          toId: '',
          paid: false,
        };
        const nextRecord: DepositRecord = {
          toId:
            patch.toId !== undefined
              ? patch.toId.slice(0, 128)
              : prev.toId,
          paid: patch.paid !== undefined ? Boolean(patch.paid) : prev.paid,
        };
        return {
          ...cur,
          depositStatus: {
            ...cur.depositStatus,
            [fromPlayerId]: nextRecord,
          },
        };
      });
    },
    [mutateLobby]
  );

  const setMainStake = useCallback(
    async (stake: string) => {
      const cleanStake = stake.slice(0, 50);
      await mutateLobby((cur) => ({
        ...cur,
        mainStake: cleanStake,
      }));
      if (lobby.currentMatchRecordedId) {
        try {
          await updateDoc(doc(db, 'matches', lobby.currentMatchRecordedId), {
            mainStake: formatStakeDisplay(cleanStake),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.UPDATE,
            `matches/${lobby.currentMatchRecordedId}`
          );
        }
      }
    },
    [lobby.currentMatchRecordedId, mutateLobby]
  );

  const syncSideBetsToRecordedMatch = useCallback(
    async (nextSideBets: SideBet[]) => {
      if (!lobby.currentMatchRecordedId) return;
      try {
        await updateDoc(doc(db, 'matches', lobby.currentMatchRecordedId), {
          sideBets: buildSideBetSnapshots(nextSideBets),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.UPDATE,
          `matches/${lobby.currentMatchRecordedId}`
        );
      }
    },
    [lobby.currentMatchRecordedId, buildSideBetSnapshots]
  );

  const addSideBet = useCallback(
    async (requesterId: string, cost: string) => {
      const cleanCost = cost.trim().slice(0, 30);
      if (!requesterId || !cleanCost) return;

      const requesterTeam: TeamSide = lobby.team2Ids.includes(requesterId)
        ? 2
        : 1;
      const acceptorTeam: TeamSide = requesterTeam === 1 ? 2 : 1;
      const betId = generateId('bet');

      try {
        await setDoc(doc(db, 'lobbies', 'main', 'sideBets', betId), {
          lobbyId: 'main',
          requesterId,
          requesterTeam,
          acceptorTeam,
          selectedAcceptorIds: [],
          cost: cleanCost,
          winnerSide: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.CREATE,
          `lobbies/main/sideBets/${betId}`
        );
      }
    },
    [lobby.team2Ids]
  );

  const toggleSideBetAcceptor = useCallback(
    async (betId: string, playerId: string) => {
      const targetBet = sideBets.find((b) => b.id === betId);
      if (!targetBet) return;
      const signedInUid = auth.currentUser?.uid ?? '';
      const requester = playerMap.get(targetBet.requesterId);
      const canManageAcceptors =
        !signedInUid ||
        targetBet.requesterId === signedInUid ||
        Boolean(requester?.isGuest) ||
        isAdminActive;
      if (signedInUid && playerId !== signedInUid && !canManageAcceptors) return;

      const alreadyAccepted = targetBet.acceptorIds.includes(playerId);
      const path = `lobbies/main/sideBets/${betId}/acceptors/${playerId}`;
      const { seriesWinner } = getSeriesScore(lobby.currentSets);

      try {
        let nextAcceptorIds = targetBet.acceptorIds;
        let nextSelectedIds = targetBet.selectedAcceptorIds;
        let nextWinnerSide = targetBet.winnerSide;

        if (alreadyAccepted) {
          await deleteDoc(
            doc(
              db,
              'lobbies',
              'main',
              'sideBets',
              betId,
              'acceptors',
              playerId
            )
          );
          nextAcceptorIds = targetBet.acceptorIds.filter(
            (id) => id !== playerId
          );
          if (targetBet.selectedAcceptorIds.includes(playerId)) {
            nextSelectedIds = targetBet.selectedAcceptorIds.filter(
              (id) => id !== playerId
            );
            const validAfter = nextSelectedIds.filter((id) =>
              nextAcceptorIds.includes(id)
            );
            nextWinnerSide =
              seriesWinner !== null && validAfter.length > 0
                ? targetBet.requesterTeam === seriesWinner
                  ? 'requester'
                  : 'acceptor'
                : null;
            await updateDoc(doc(db, 'lobbies', 'main', 'sideBets', betId), {
              selectedAcceptorIds: nextSelectedIds,
              winnerSide: nextWinnerSide ?? '',
              updatedAt: serverTimestamp(),
            });
          }
        } else {
          await setDoc(
            doc(
              db,
              'lobbies',
              'main',
              'sideBets',
              betId,
              'acceptors',
              playerId
            ),
            {
              lobbyId: 'main',
              betId,
              playerId,
              createdAt: serverTimestamp(),
            }
          );
          nextAcceptorIds = [...targetBet.acceptorIds, playerId];
        }

        const nextBets = sideBets.map((b) =>
          b.id === betId
            ? {
                ...b,
                acceptorIds: nextAcceptorIds,
                selectedAcceptorIds: nextSelectedIds,
                winnerSide: nextWinnerSide,
              }
            : b
        );
        await syncSideBetsToRecordedMatch(nextBets);
      } catch (error) {
        handleFirestoreError(
          error,
          alreadyAccepted ? OperationType.DELETE : OperationType.CREATE,
          path
        );
      }
    },
    [
      isAdminActive,
      sideBets,
      playerMap,
      lobby.currentSets,
      syncSideBetsToRecordedMatch,
    ]
  );

  const toggleSelectSideBetAcceptor = useCallback(
    async (betId: string, acceptorId: string) => {
      const bet = sideBets.find((b) => b.id === betId);
      if (!bet) return;
      const signedInUid = auth.currentUser?.uid ?? '';
      const requester = playerMap.get(bet.requesterId);
      const canChoose =
        !signedInUid ||
        bet.requesterId === signedInUid ||
        Boolean(requester?.isGuest) ||
        isAdminActive;
      if (!canChoose) return;
      if (!bet.acceptorIds.includes(acceptorId)) return;

      const isAlreadySelected = bet.selectedAcceptorIds.includes(acceptorId);
      const nextSelected = isAlreadySelected
        ? bet.selectedAcceptorIds.filter((id) => id !== acceptorId)
        : Array.from(new Set([...bet.selectedAcceptorIds, acceptorId])).slice(
            0,
            10
          );

      const { seriesWinner } = getSeriesScore(lobby.currentSets);
      const validNextSelected = nextSelected.filter((id) =>
        bet.acceptorIds.includes(id)
      );
      const nextWinnerSide: 'requester' | 'acceptor' | null =
        seriesWinner !== null && validNextSelected.length > 0
          ? bet.requesterTeam === seriesWinner
            ? 'requester'
            : 'acceptor'
          : null;

      const path = `lobbies/main/sideBets/${betId}`;
      try {
        await updateDoc(doc(db, 'lobbies', 'main', 'sideBets', betId), {
          selectedAcceptorIds: nextSelected,
          winnerSide: nextWinnerSide ?? '',
          updatedAt: serverTimestamp(),
        });

        const nextBets = sideBets.map((b) =>
          b.id === betId
            ? {
                ...b,
                selectedAcceptorIds: nextSelected,
                winnerSide: nextWinnerSide,
              }
            : b
        );
        await syncSideBetsToRecordedMatch(nextBets);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [
      sideBets,
      playerMap,
      isAdminActive,
      lobby.currentSets,
      syncSideBetsToRecordedMatch,
    ]
  );

  const setSideBetWinner = useCallback(
    async (betId: string, winnerSide: 'requester' | 'acceptor' | null) => {
      const bet = sideBets.find((b) => b.id === betId);
      if (!bet) return;
      const nextWinner = bet.winnerSide === winnerSide ? null : winnerSide;
      const path = `lobbies/main/sideBets/${betId}`;
      try {
        await updateDoc(doc(db, 'lobbies', 'main', 'sideBets', betId), {
          winnerSide: nextWinner ?? '',
          updatedAt: serverTimestamp(),
        });
        const nextBets = sideBets.map((b) =>
          b.id === betId ? { ...b, winnerSide: nextWinner } : b
        );
        await syncSideBetsToRecordedMatch(nextBets);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [sideBets, syncSideBetsToRecordedMatch]
  );

  const deleteSideBet = useCallback(
    async (betId: string) => {
      const bet = sideBets.find((b) => b.id === betId);
      if (!bet) return;
      const signedInUid = auth.currentUser?.uid ?? '';
      const requester = playerMap.get(bet.requesterId);
      if (
        signedInUid &&
        bet.requesterId !== signedInUid &&
        !requester?.isGuest &&
        !isAdminActive
      ) {
        return;
      }

      const path = `lobbies/main/sideBets/${betId}`;
      try {
        const accSnap = await getDocs(
          query(
            collection(db, 'lobbies', 'main', 'sideBets', betId, 'acceptors'),
            where('lobbyId', '==', 'main')
          )
        );
        for (const d of accSnap.docs) {
          await deleteDoc(d.ref);
        }
        await deleteDoc(doc(db, 'lobbies', 'main', 'sideBets', betId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [isAdminActive, sideBets, playerMap]
  );

  const startNextMatch = useCallback(
    async (keepTeams: boolean) => {
      try {
        for (const bet of sideBets) {
          const accSnap = await getDocs(
            query(
              collection(
                db,
                'lobbies',
                'main',
                'sideBets',
                bet.id,
                'acceptors'
              ),
              where('lobbyId', '==', 'main')
            )
          );
          for (const d of accSnap.docs) {
            await deleteDoc(d.ref);
          }
          await deleteDoc(doc(db, 'lobbies', 'main', 'sideBets', bet.id));
        }

        await writeLobby({
          ...lobby,
          team1Ids: keepTeams ? lobby.team1Ids : [],
          team2Ids: keepTeams ? lobby.team2Ids : [],
          team1CaptainId: keepTeams ? lobby.team1CaptainId : '',
          team2CaptainId: keepTeams ? lobby.team2CaptainId : '',
          draftModeConfirmed: keepTeams ? lobby.draftModeConfirmed : false,
          rpsTeam1Choice: keepTeams ? lobby.rpsTeam1Choice : '',
          rpsTeam2Choice: keepTeams ? lobby.rpsTeam2Choice : '',
          rpsLastTieText: '',
          rpsWinnerTeam: keepTeams ? lobby.rpsWinnerTeam : 0,
          draftTurnIndex: keepTeams ? lobby.draftTurnIndex : 0,
          draftPendingIds: [],
          currentSets: [null, null, null],
          currentMatchRecordedId: null,
          matchStarted: false,
          depositStatus: {},
          activeOverlay: '',
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'lobbies/main');
      }
    },
    [sideBets, lobby, writeLobby]
  );

  // ADMIN ONLY: 전적 기록 지우기
  const deleteMatch = useCallback(
    async (matchId: string) => {
      if (!isAdminActive) return;
      try {
        await deleteDoc(doc(db, 'matches', matchId));
        if (lobby.currentMatchRecordedId === matchId) {
          await writeLobby({
            ...lobby,
            currentSets: [null, null, null],
            currentMatchRecordedId: null,
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `matches/${matchId}`);
      }
    },
    [isAdminActive, lobby, writeLobby]
  );

  const clearAllMatches = useCallback(async () => {
    if (!auth.currentUser || !isAdminActive) return;
    try {
      const batch = writeBatch(db);
      for (const m of matches) {
        batch.delete(doc(db, 'matches', m.id));
      }
      if (lobby.currentMatchRecordedId) {
        batch.set(
          doc(db, 'lobbies', 'main'),
          buildLobbyFirestorePayload(
            { ...lobby, currentMatchRecordedId: null },
            auth.currentUser.uid
          )
        );
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'matches');
    }
  }, [isAdminActive, matches, lobby]);

  // ADMIN ONLY: 승률 통계 지우기 (개인 또는 전체)
  const resetPlayerStats = useCallback(
    async (playerId: string) => {
      if (!auth.currentUser || !isAdminActive) return;
      const now = Date.now();
      await writeLobby({
        ...lobby,
        playerStatsResetMap: {
          ...lobby.playerStatsResetMap,
          [playerId]: now,
        },
      });
    },
    [isAdminActive, lobby, writeLobby]
  );

  const resetAllStats = useCallback(async () => {
    if (!auth.currentUser || !isAdminActive) return;
    await writeLobby({
      ...lobby,
      statsResetAt: Date.now(),
      playerStatsResetMap: {},
    });
  }, [isAdminActive, lobby, writeLobby]);

  const grantAdmin = useCallback(async (_targetUid: string) => {
    // Owner-only Admin Mode: granting admin privileges to other accounts is disabled
    return;
  }, []);

  const revokeAdmin = useCallback(
    async (targetUid: string) => {
      if (!auth.currentUser || !isAdminActive) return;
      if (targetUid === auth.currentUser.uid) return;
      try {
        await deleteDoc(doc(db, 'admins', targetUid));
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.DELETE,
          `admins/${targetUid}`
        );
      }
    },
    [isAdminActive]
  );

  return {
    authUser,
    authReady,
    playersLoaded,
    currentPlayerProfile,
    isAdmin,
    adminMode,
    setAdminMode,
    adminUnlocked,
    adminPasscodeConfigured,
    adminPasscodeViaEnv,
    isAdminActive,
    admins,
    state,
    playerMap,
    statsMap,
    todayStatsMap,
    team1Players,
    team2Players,
    participantPlayers,
    waitlistPlayers,
    excludedPlayers,
    onlinePlayerIds,
    authFormLoading,
    authFormError,
    loginWithGoogle,
    signupWithIdPassword,
    loginWithIdPassword,
    logout,
    verifyAndUnlockAdmin,
    setupAndUnlockAdmin,
    lockAdminMode,
    registerMemberProfile,
    updateOwnProfile,
    setFormat,
    addPlayer,
    updatePlayer,
    deletePlayer,
    assignToTeam,
    unassignPlayer,
    moveToWaitlist,
    returnToParticipants,
    excludeFromWaitlist,
    assignCaptain,
    clearCaptain,
    setDraftMode,
    confirmDraftModeSelection,
    submitRpsChoice,
    cancelPendingPick,
    confirmDraftTurn,
    swapTeams,
    clearTeams,
    startActiveMatch,
    recordSetWinner,
    updateDepositStatus,
    setMainStake,
    setSharedTab,
    setActiveOverlay,
    setSharedSelectedPlayerId,
    setSharedWaitingSort,
    addSideBet,
    toggleSideBetAcceptor,
    toggleSelectSideBetAcceptor,
    setSideBetWinner,
    deleteSideBet,
    startNextMatch,
    deleteMatch,
    clearAllMatches,
    resetPlayerStats,
    resetAllStats,
    grantAdmin,
    revokeAdmin,
  };
}
