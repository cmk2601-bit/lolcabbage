import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownWideNarrow,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Flame,
  GripVertical,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Trophy,
  Unlock,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Grade } from '../types/aram';
import { formatPlayerDisplayName, getGradeScore } from '../utils/grades';
import {
  GradeBadge,
  GradeInlineSelect,
  GradePickerButtons,
} from './GradeBadge';

type DamageRosterStatus = 'participant' | 'waitlist' | 'excluded';
type DamageRosterSort = 'recent' | 'grade';

interface DamageRosterPlayer {
  id: string;
  name: string;
  nickname: string;
  grade: Grade;
  status: DamageRosterStatus;
  percentOffset: number;
  percentLocked: boolean;
  orderIndex: number;
  createdAt: number;
}

interface DamageBetEntry {
  id: string;
  rosterId: string;
  nickname: string;
  baseDamage: string;
  percentOffset: number;
  percentLocked: boolean;
  orderIndex: number;
  createdAt: number;
}

interface DamageMemoItem {
  id: string;
  nickname: string;
  memo: string;
  orderIndex: number;
  createdAt: number;
}

const MAX_PARTICIPANTS = 10;
const ROOM_ID = 'main';
const ROSTER_COLLECTION = 'damageRoster';
const ENTRIES_COLLECTION = 'damageEntries';
const MEMOS_COLLECTION = 'damageMemos';

const VALID_GRADES = new Set<Grade>(['1', '2', '3', '4', '5']);
const VALID_STATUSES = new Set<DamageRosterStatus>([
  'participant',
  'waitlist',
  'excluded',
]);

function tsToMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

function clampOrderIndex(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1_000_000, Math.round(value)));
}

function parseDamageValue(raw: string): number {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return 0;
  const num = Number(digits);
  return Number.isFinite(num) && num > 0 ? Math.min(num, 99_999_999) : 0;
}

function formatDamageInput(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return '';
  const num = Number(digits);
  if (!Number.isFinite(num)) return '';
  return Math.min(num, 99_999_999).toLocaleString('ko-KR');
}

function clampPercentOffset(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-100, Math.min(500, Math.round(value)));
}

function sanitizePercentDraft(raw: string): string {
  const trimmed = raw.replace(/\s+/g, '');
  let sign = '';
  let body = trimmed;
  if (body.startsWith('-') || body.startsWith('+')) {
    sign = body[0];
    body = body.slice(1);
  }
  const digits = body.replace(/[^0-9]/g, '').slice(0, 3);
  return `${sign}${digits}`;
}

function parsePercentDraft(raw: string): number | null {
  const clean = sanitizePercentDraft(raw);
  if (!clean || clean === '-' || clean === '+') return null;
  const parsed = Number(clean);
  if (!Number.isFinite(parsed)) return null;
  return clampPercentOffset(parsed);
}

function formatPercentInputDisplay(value: number): string {
  if (value > 0) return `+${value}`;
  return String(value);
}

function computeAdjustedDamage(
  baseDamage: number,
  percentOffset: number
): number {
  if (baseDamage <= 0) return 0;
  const multiplier = Math.max(0, 1 + percentOffset / 100);
  return Math.round(baseDamage * multiplier);
}

const MAX_POINT_ABS = 999_999_999;
const POINT_STEP_OPTIONS = [1, 10, 100, 1000, 5000, 10000] as const;

function clampPointValue(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value);
  if (rounded === 0) return 0;
  return Math.max(-MAX_POINT_ABS, Math.min(MAX_POINT_ABS, rounded));
}

function parsePointValue(raw: string): number {
  const cleaned = raw.replace(/[\s,]+/g, '');
  const match = cleaned.match(/^([+-]?)([0-9]+)/);
  if (!match) return 0;
  const sign = match[1] === '-' ? -1 : 1;
  const digits = match[2].slice(0, 9);
  const num = Number(digits);
  if (!Number.isFinite(num) || num === 0) return 0;
  return clampPointValue(sign * num);
}

function sanitizePointDraft(raw: string): string {
  const cleaned = raw.replace(/[\s,]+/g, '');
  let sign = '';
  let body = cleaned;
  if (body.startsWith('-') || body.startsWith('+')) {
    sign = body[0];
    body = body.slice(1);
  }
  const digits = body.replace(/[^0-9]/g, '').slice(0, 9);
  return `${sign}${digits}`;
}

function parsePointDraft(raw: string): number | null {
  const clean = sanitizePointDraft(raw);
  if (!clean || clean === '-' || clean === '+') return null;
  const parsed = Number(clean);
  if (!Number.isFinite(parsed)) return null;
  return clampPointValue(parsed);
}

function formatPointDisplay(value: number): string {
  const safe = clampPointValue(value);
  if (safe > 0) return `+${safe.toLocaleString('ko-KR')}`;
  if (safe < 0) return `-${Math.abs(safe).toLocaleString('ko-KR')}`;
  return '0';
}

function formatPointEditable(value: number): string {
  const safe = clampPointValue(value);
  if (safe > 0) return `+${safe}`;
  if (safe < 0) return `-${Math.abs(safe)}`;
  return '0';
}

function makeDocId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export const DamageBetView: React.FC = () => {
  // Real-time Firestore state (completely separate from Team Draft roster & tiers)
  const [roster, setRoster] = useState<DamageRosterPlayer[]>([]);
  const [entries, setEntries] = useState<DamageBetEntry[]>([]);
  const [memos, setMemos] = useState<DamageMemoItem[]>([]);
  const [loadedRoster, setLoadedRoster] = useState(false);
  const [loadedEntries, setLoadedEntries] = useState(false);
  const [loadedMemos, setLoadedMemos] = useState(false);

  // Local typing drafts so live keystrokes stay smooth while syncing in real time
  const [nicknameDrafts, setNicknameDrafts] = useState<Record<string, string>>(
    {}
  );
  const [damageDrafts, setDamageDrafts] = useState<Record<string, string>>({});
  const [percentDrafts, setPercentDrafts] = useState<Record<string, string>>(
    {}
  );
  const [memoTextDrafts, setMemoTextDrafts] = useState<Record<string, string>>(
    {}
  );
  const [pointStep, setPointStep] = useState<number>(1);
  const [confirmClearMemos, setConfirmClearMemos] = useState(false);
  const pendingFocusMemoIdRef = useRef<string | null>(null);
  const memoNickRefs = useRef<Record<string, HTMLSelectElement | null>>({});
  const debounceTimersRef = useRef<Record<string, number>>({});

  const [confirmResetAll, setConfirmResetAll] = useState(false);

  // Drag-and-drop reordering state for scoreboard rows
  const [draggedEntryId, setDraggedEntryId] = useState<string | null>(null);
  const [dragOverEntryId, setDragOverEntryId] = useState<string | null>(null);
  const touchDragRef = useRef<{
    draggedId: string | null;
    overId: string | null;
  }>({ draggedId: null, overId: null });

  // Roster panel UI state (strictly local UI view state)
  const [rosterSort, setRosterSort] = useState<DamageRosterSort>('recent');
  const [searchQuery, setSearchQuery] = useState('');
  const [excludedOpen, setExcludedOpen] = useState(false);
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editNickname, setEditNickname] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Independent guest add form state
  const [guestName, setGuestName] = useState('');
  const [guestNickname, setGuestNickname] = useState('');
  const [guestGrade, setGuestGrade] = useState<Grade>('3');
  const [guestTargetStatus, setGuestTargetStatus] = useState<
    'participant' | 'waitlist'
  >('participant');
  const guestNameRef = useRef<HTMLInputElement>(null);

  // Cleanup pending debounce timers on unmount
  useEffect(() => {
    const timers = debounceTimersRef.current;
    return () => {
      Object.values(timers).forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // Real-time listener: /damageRoster
  useEffect(() => {
    const q = query(
      collection(db, ROSTER_COLLECTION),
      where('roomId', '==', ROOM_ID)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: DamageRosterPlayer[] = snap.docs
          .map((d) => {
            const data = d.data();
            const grade = VALID_GRADES.has(data.grade as Grade)
              ? (data.grade as Grade)
              : '3';
            const status = VALID_STATUSES.has(data.status as DamageRosterStatus)
              ? (data.status as DamageRosterStatus)
              : 'waitlist';
            return {
              id: d.id,
              name:
                typeof data.name === 'string' ? data.name.slice(0, 30) : '이름없음',
              nickname:
                typeof data.nickname === 'string'
                  ? data.nickname.slice(0, 30)
                  : '',
              grade,
              status,
              percentOffset:
                typeof data.percentOffset === 'number'
                  ? clampPercentOffset(data.percentOffset)
                  : 0,
              percentLocked: Boolean(data.percentLocked),
              orderIndex:
                typeof data.orderIndex === 'number'
                  ? clampOrderIndex(data.orderIndex)
                  : 0,
              createdAt: tsToMillis(data.createdAt),
            };
          })
          .sort((a, b) => {
            if (a.orderIndex !== b.orderIndex) return a.orderIndex - b.orderIndex;
            return a.createdAt - b.createdAt;
          });
        setRoster(list);
        setLoadedRoster(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, ROSTER_COLLECTION);
      }
    );
    return () => unsub();
  }, []);

  // Real-time listener: /damageEntries
  useEffect(() => {
    const q = query(
      collection(db, ENTRIES_COLLECTION),
      where('roomId', '==', ROOM_ID)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: DamageBetEntry[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              rosterId:
                typeof data.rosterId === 'string'
                  ? data.rosterId.slice(0, 128)
                  : '',
              nickname:
                typeof data.nickname === 'string'
                  ? data.nickname.slice(0, 40)
                  : '',
              baseDamage:
                typeof data.baseDamage === 'string'
                  ? data.baseDamage.replace(/[^0-9]/g, '').slice(0, 8)
                  : '',
              percentOffset:
                typeof data.percentOffset === 'number'
                  ? clampPercentOffset(data.percentOffset)
                  : 0,
              percentLocked: Boolean(data.percentLocked),
              orderIndex:
                typeof data.orderIndex === 'number'
                  ? clampOrderIndex(data.orderIndex)
                  : 0,
              createdAt: tsToMillis(data.createdAt),
            };
          })
          .sort((a, b) => {
            if (a.orderIndex !== b.orderIndex) return a.orderIndex - b.orderIndex;
            return a.createdAt - b.createdAt;
          });
        setEntries(list);
        setLoadedEntries(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, ENTRIES_COLLECTION);
      }
    );
    return () => unsub();
  }, []);

  // Real-time listener: /damageMemos
  useEffect(() => {
    const q = query(
      collection(db, MEMOS_COLLECTION),
      where('roomId', '==', ROOM_ID)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: DamageMemoItem[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              nickname:
                typeof data.nickname === 'string'
                  ? data.nickname.slice(0, 40)
                  : '',
              memo:
                typeof data.memo === 'string' ? data.memo.slice(0, 1000) : '',
              orderIndex:
                typeof data.orderIndex === 'number'
                  ? clampOrderIndex(data.orderIndex)
                  : 0,
              createdAt: tsToMillis(data.createdAt),
            };
          })
          .sort((a, b) => {
            if (a.orderIndex !== b.orderIndex) return a.orderIndex - b.orderIndex;
            return a.createdAt - b.createdAt;
          });
        setMemos(list);
        setLoadedMemos(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, MEMOS_COLLECTION);
      }
    );
    return () => unsub();
  }, []);

  const scheduleDebounced = (key: string, fn: () => void, delayMs = 240) => {
    const prev = debounceTimersRef.current[key];
    if (prev !== undefined) {
      window.clearTimeout(prev);
    }
    debounceTimersRef.current[key] = window.setTimeout(() => {
      delete debounceTimersRef.current[key];
      fn();
    }, delayMs);
  };

  const cancelDebounced = (key: string) => {
    const prev = debounceTimersRef.current[key];
    if (prev !== undefined) {
      window.clearTimeout(prev);
      delete debounceTimersRef.current[key];
    }
  };

  const participantPlayers = useMemo(
    () => roster.filter((p) => p.status === 'participant'),
    [roster]
  );

  const waitlistPlayers = useMemo(
    () => roster.filter((p) => p.status === 'waitlist'),
    [roster]
  );

  const excludedPlayers = useMemo(
    () => roster.filter((p) => p.status === 'excluded'),
    [roster]
  );

  const isParticipantListFull = participantPlayers.length >= MAX_PARTICIPANTS;

  const nextRosterOrderIndex = useMemo(() => {
    if (roster.length === 0) return 0;
    return clampOrderIndex(
      Math.max(...roster.map((r) => r.orderIndex)) + 1
    );
  }, [roster]);

  const nextEntryOrderIndex = useMemo(() => {
    if (entries.length === 0) return 0;
    return clampOrderIndex(
      Math.max(...entries.map((e) => e.orderIndex)) + 1
    );
  }, [entries]);

  const nextMemoOrderIndex = useMemo(() => {
    if (memos.length === 0) return 0;
    return clampOrderIndex(
      Math.max(...memos.map((m) => m.orderIndex)) + 1
    );
  }, [memos]);

  const startEditingPlayer = (player: DamageRosterPlayer) => {
    setEditingPlayerId(player.id);
    setEditName(player.name);
    setEditNickname(player.nickname);
  };

  const saveEditingPlayer = async (player: DamageRosterPlayer) => {
    const cleanName = editName.trim().slice(0, 30);
    const cleanNick = editNickname.trim().slice(0, 30);
    setEditingPlayerId(null);
    if (!cleanName) return;

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, ROSTER_COLLECTION, player.id), {
        name: cleanName,
        nickname: cleanNick,
        updatedAt: serverTimestamp(),
      });
      const nextLabel = formatPlayerDisplayName(cleanName, cleanNick).slice(
        0,
        40
      );
      entries
        .filter((e) => e.rosterId === player.id)
        .forEach((e) => {
          batch.update(doc(db, ENTRIES_COLLECTION, e.id), {
            nickname: nextLabel,
            updatedAt: serverTimestamp(),
          });
        });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${ROSTER_COLLECTION}/${player.id}`
      );
    }
  };

  const handleUpdateRosterGrade = async (playerId: string, nextGrade: Grade) => {
    try {
      await updateDoc(doc(db, ROSTER_COLLECTION, playerId), {
        grade: nextGrade,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${ROSTER_COLLECTION}/${playerId}`
      );
    }
  };

  const handleSetRosterStatus = async (
    playerId: string,
    nextStatus: DamageRosterStatus
  ) => {
    if (nextStatus === 'participant') {
      const currentParticipants = roster.filter(
        (p) => p.status === 'participant' && p.id !== playerId
      ).length;
      if (currentParticipants >= MAX_PARTICIPANTS) return;
    }
    try {
      await updateDoc(doc(db, ROSTER_COLLECTION, playerId), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${ROSTER_COLLECTION}/${playerId}`
      );
    }
  };

  const handleDeleteRosterPlayer = async (playerId: string) => {
    if (editingPlayerId === playerId) setEditingPlayerId(null);
    if (confirmDeleteId === playerId) setConfirmDeleteId(null);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, ROSTER_COLLECTION, playerId));
      entries
        .filter((e) => e.rosterId === playerId)
        .forEach((e) => {
          batch.update(doc(db, ENTRIES_COLLECTION, e.id), {
            rosterId: '',
            updatedAt: serverTimestamp(),
          });
        });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `${ROSTER_COLLECTION}/${playerId}`
      );
    }
  };

  const handleAddGuestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = guestName.trim().slice(0, 30);
    const cleanNick = guestNickname.trim().slice(0, 30);
    if (!cleanName) return;

    const assignedStatus: DamageRosterStatus =
      guestTargetStatus === 'participant' && !isParticipantListFull
        ? 'participant'
        : 'waitlist';

    const newId = makeDocId('dmg_p');
    setGuestName('');
    setGuestNickname('');
    guestNameRef.current?.focus();

    try {
      await setDoc(doc(db, ROSTER_COLLECTION, newId), {
        roomId: ROOM_ID,
        name: cleanName,
        nickname: cleanNick,
        grade: guestGrade,
        status: assignedStatus,
        percentOffset: 0,
        percentLocked: false,
        orderIndex: nextRosterOrderIndex,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `${ROSTER_COLLECTION}/${newId}`
      );
    }
  };

  const filteredParticipants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? participantPlayers.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.nickname.toLowerCase().includes(q)
        )
      : [...participantPlayers];

    if (rosterSort === 'grade') {
      list.sort((a, b) => getGradeScore(b.grade) - getGradeScore(a.grade));
    }
    return list;
  }, [participantPlayers, searchQuery, rosterSort]);

  // Damage Bet Actions
  const entryRosterIdSet = useMemo(
    () =>
      new Set(
        entries
          .map((e) => e.rosterId)
          .filter((id): id is string => Boolean(id))
      ),
    [entries]
  );

  const clearPercentDraft = (id: string) => {
    setPercentDrafts((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const clearDamageDraft = (id: string) => {
    setDamageDrafts((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const clearNicknameDraft = (id: string) => {
    setNicknameDrafts((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const persistEntryPatch = async (
    entry: DamageBetEntry,
    patch: Partial<{
      nickname: string;
      baseDamage: string;
      percentOffset: number;
      percentLocked: boolean;
    }>
  ) => {
    const entryUpdate: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.nickname !== undefined) {
      const cleanNick = patch.nickname.trim().slice(0, 40);
      if (!cleanNick) return;
      entryUpdate.nickname = cleanNick;
    }
    if (patch.baseDamage !== undefined) {
      entryUpdate.baseDamage = patch.baseDamage
        .replace(/[^0-9]/g, '')
        .slice(0, 8);
    }
    if (patch.percentOffset !== undefined) {
      entryUpdate.percentOffset = clampPercentOffset(patch.percentOffset);
    }
    if (patch.percentLocked !== undefined) {
      entryUpdate.percentLocked = Boolean(patch.percentLocked);
    }

    const shouldSyncRoster =
      Boolean(entry.rosterId) &&
      roster.some((r) => r.id === entry.rosterId) &&
      (patch.percentOffset !== undefined || patch.percentLocked !== undefined);

    try {
      if (shouldSyncRoster) {
        const batch = writeBatch(db);
        batch.update(doc(db, ENTRIES_COLLECTION, entry.id), entryUpdate);
        const rosterUpdate: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (patch.percentOffset !== undefined) {
          rosterUpdate.percentOffset = clampPercentOffset(patch.percentOffset);
        }
        if (patch.percentLocked !== undefined) {
          rosterUpdate.percentLocked = Boolean(patch.percentLocked);
        }
        batch.update(doc(db, ROSTER_COLLECTION, entry.rosterId), rosterUpdate);
        await batch.commit();
      } else {
        await updateDoc(doc(db, ENTRIES_COLLECTION, entry.id), entryUpdate);
      }
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${ENTRIES_COLLECTION}/${entry.id}`
      );
    }
  };


  const handleToggleRosterPlayerInBoard = async (
    player: DamageRosterPlayer
  ) => {
    const existing = entries.find((e) => e.rosterId === player.id);
    if (existing) {
      try {
        await deleteDoc(doc(db, ENTRIES_COLLECTION, existing.id));
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.DELETE,
          `${ENTRIES_COLLECTION}/${existing.id}`
        );
      }
      return;
    }

    const label = formatPlayerDisplayName(player.name, player.nickname).slice(
      0,
      40
    );
    const newId = makeDocId('dmg_e');
    try {
      await setDoc(doc(db, ENTRIES_COLLECTION, newId), {
        roomId: ROOM_ID,
        rosterId: player.id,
        nickname: label,
        baseDamage: '',
        percentOffset: clampPercentOffset(player.percentOffset),
        percentLocked: Boolean(player.percentLocked),
        orderIndex: nextEntryOrderIndex,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `${ENTRIES_COLLECTION}/${newId}`
      );
    }
  };

  const handleImportParticipants = async () => {
    if (participantPlayers.length === 0) return;
    const existingRosterIds = new Set(
      entries.map((e) => e.rosterId).filter(Boolean)
    );
    const existingNicks = new Set(
      entries.map((e) => e.nickname.trim().toLowerCase())
    );
    const toAdd = participantPlayers.filter((p) => {
      const label = formatPlayerDisplayName(p.name, p.nickname).slice(0, 40);
      return (
        !existingRosterIds.has(p.id) &&
        !existingNicks.has(label.trim().toLowerCase())
      );
    });
    if (toAdd.length === 0) return;

    try {
      const batch = writeBatch(db);
      let order = nextEntryOrderIndex;
      for (const p of toAdd) {
        const label = formatPlayerDisplayName(p.name, p.nickname).slice(0, 40);
        const newId = makeDocId('dmg_e');
        batch.set(doc(db, ENTRIES_COLLECTION, newId), {
          roomId: ROOM_ID,
          rosterId: p.id,
          nickname: label,
          baseDamage: '',
          percentOffset: clampPercentOffset(p.percentOffset),
          percentLocked: Boolean(p.percentLocked),
          orderIndex: clampOrderIndex(order++),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, ENTRIES_COLLECTION);
    }
  };

  const handleNicknameChange = (entry: DamageBetEntry, raw: string) => {
    const val = raw.slice(0, 40);
    setNicknameDrafts((prev) => ({ ...prev, [entry.id]: val }));
    const clean = val.trim();
    if (clean) {
      scheduleDebounced(`nick:${entry.id}`, () => {
        void persistEntryPatch(entry, { nickname: clean });
      });
    }
  };

  const handleCommitNickname = (entry: DamageBetEntry) => {
    cancelDebounced(`nick:${entry.id}`);
    const draft = nicknameDrafts[entry.id];
    clearNicknameDraft(entry.id);
    if (draft === undefined) return;
    const clean = draft.trim().slice(0, 40);
    if (clean && clean !== entry.nickname) {
      void persistEntryPatch(entry, { nickname: clean });
    }
  };

  const handleDamageChange = (entry: DamageBetEntry, raw: string) => {
    const digits = raw.replace(/[^0-9]/g, '').slice(0, 8);
    setDamageDrafts((prev) => ({ ...prev, [entry.id]: digits }));
    scheduleDebounced(`dmg:${entry.id}`, () => {
      void persistEntryPatch(entry, { baseDamage: digits });
    });
  };

  const handleCommitDamage = (entry: DamageBetEntry) => {
    cancelDebounced(`dmg:${entry.id}`);
    const draft = damageDrafts[entry.id];
    clearDamageDraft(entry.id);
    if (draft !== undefined && draft !== entry.baseDamage) {
      void persistEntryPatch(entry, { baseDamage: draft });
    }
  };

  const handleAdjustPercent = (entry: DamageBetEntry, delta: number) => {
    if (entry.percentLocked) return;
    cancelDebounced(`pct:${entry.id}`);
    clearPercentDraft(entry.id);
    const next = clampPercentOffset(entry.percentOffset + delta);
    void persistEntryPatch(entry, { percentOffset: next });
  };

  const handlePercentInputChange = (entry: DamageBetEntry, raw: string) => {
    if (entry.percentLocked) return;
    const clean = sanitizePercentDraft(raw);
    setPercentDrafts((prev) => ({ ...prev, [entry.id]: clean }));
    const parsed = parsePercentDraft(clean);
    if (parsed !== null) {
      scheduleDebounced(`pct:${entry.id}`, () => {
        void persistEntryPatch(entry, { percentOffset: parsed });
      });
    } else if (clean === '') {
      scheduleDebounced(`pct:${entry.id}`, () => {
        void persistEntryPatch(entry, { percentOffset: 0 });
      });
    }
  };

  const handleCommitPercentDraft = (
    entry: DamageBetEntry,
    lockAfterCommit = false
  ) => {
    cancelDebounced(`pct:${entry.id}`);
    const draft = percentDrafts[entry.id];
    const nextVal =
      draft !== undefined
        ? parsePercentDraft(draft) ?? 0
        : entry.percentOffset;
    clearPercentDraft(entry.id);
    if (
      nextVal !== entry.percentOffset ||
      (lockAfterCommit && !entry.percentLocked)
    ) {
      void persistEntryPatch(entry, {
        percentOffset: nextVal,
        ...(lockAfterCommit ? { percentLocked: true } : {}),
      });
    }
  };

  const handleTogglePercentLock = (entry: DamageBetEntry) => {
    cancelDebounced(`pct:${entry.id}`);
    const draft = percentDrafts[entry.id];
    const nextVal =
      draft !== undefined
        ? parsePercentDraft(draft) ?? 0
        : entry.percentOffset;
    clearPercentDraft(entry.id);
    void persistEntryPatch(entry, {
      percentOffset: nextVal,
      percentLocked: !entry.percentLocked,
    });
  };

  const handleRemoveEntry = async (id: string) => {
    cancelDebounced(`nick:${id}`);
    cancelDebounced(`dmg:${id}`);
    cancelDebounced(`pct:${id}`);
    clearNicknameDraft(id);
    clearDamageDraft(id);
    clearPercentDraft(id);
    try {
      await deleteDoc(doc(db, ENTRIES_COLLECTION, id));
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `${ENTRIES_COLLECTION}/${id}`
      );
    }
  };

  // Real-time Notepad (참여자 선택 + 메모장) helpers
  const memoParticipantOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: string[] = [];
    participantPlayers.forEach((p) => {
      const label = formatPlayerDisplayName(p.name, p.nickname)
        .trim()
        .slice(0, 40);
      if (label && !seen.has(label)) {
        seen.add(label);
        options.push(label);
      }
    });
    entries.forEach((e) => {
      const label = e.nickname.trim().slice(0, 40);
      if (label && !seen.has(label)) {
        seen.add(label);
        options.push(label);
      }
    });
    return options;
  }, [participantPlayers, entries]);

  const clearMemoTextDraft = (id: string) => {
    setMemoTextDrafts((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const persistMemoPatch = async (
    id: string,
    patch: Partial<Pick<DamageMemoItem, 'nickname' | 'memo' | 'orderIndex'>>
  ) => {
    try {
      await updateDoc(doc(db, MEMOS_COLLECTION, id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${MEMOS_COLLECTION}/${id}`
      );
    }
  };

  useEffect(() => {
    const targetId = pendingFocusMemoIdRef.current;
    if (!targetId) return;
    const selectEl = memoNickRefs.current[targetId];
    if (selectEl) {
      selectEl.focus();
      pendingFocusMemoIdRef.current = null;
    }
  }, [memos]);

  const handleAddBlankMemo = async () => {
    const newId = makeDocId('dm');
    pendingFocusMemoIdRef.current = newId;
    setConfirmClearMemos(false);
    try {
      await setDoc(doc(db, MEMOS_COLLECTION, newId), {
        roomId: ROOM_ID,
        nickname: '',
        memo: '0',
        orderIndex: nextMemoOrderIndex,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      pendingFocusMemoIdRef.current = null;
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `${MEMOS_COLLECTION}/${newId}`
      );
    }
  };

  const handleSelectMemoNick = (item: DamageMemoItem, raw: string) => {
    const clean = raw.slice(0, 40);
    if (clean !== item.nickname) {
      void persistMemoPatch(item.id, { nickname: clean });
    }
  };

  const handleAdjustPoint = (item: DamageMemoItem, delta: number) => {
    cancelDebounced(`mtext:${item.id}`);
    const draft = memoTextDrafts[item.id];
    const currentVal =
      draft !== undefined
        ? parsePointDraft(draft) ?? parsePointValue(item.memo)
        : parsePointValue(item.memo);
    clearMemoTextDraft(item.id);
    const nextVal = clampPointValue(currentVal + delta);
    void persistMemoPatch(item.id, { memo: String(nextVal) });
  };

  const handlePointInputChange = (item: DamageMemoItem, raw: string) => {
    const clean = sanitizePointDraft(raw);
    setMemoTextDrafts((prev) => ({ ...prev, [item.id]: clean }));
    const parsed = parsePointDraft(clean);
    if (parsed !== null) {
      scheduleDebounced(`mtext:${item.id}`, () => {
        void persistMemoPatch(item.id, { memo: String(parsed) });
      });
    } else if (clean === '') {
      scheduleDebounced(`mtext:${item.id}`, () => {
        void persistMemoPatch(item.id, { memo: '0' });
      });
    }
  };

  const handleCommitPointInput = (item: DamageMemoItem) => {
    cancelDebounced(`mtext:${item.id}`);
    const draft = memoTextDrafts[item.id];
    clearMemoTextDraft(item.id);
    if (draft === undefined) return;
    const nextVal = parsePointDraft(draft) ?? 0;
    const nextStr = String(nextVal);
    if (nextStr !== item.memo) {
      void persistMemoPatch(item.id, { memo: nextStr });
    }
  };

  const handleResetAllPoints = async () => {
    if (memos.length === 0) return;
    memos.forEach((m) => {
      cancelDebounced(`mtext:${m.id}`);
    });
    setMemoTextDrafts({});
    try {
      const batch = writeBatch(db);
      memos.forEach((m) => {
        batch.update(doc(db, MEMOS_COLLECTION, m.id), {
          memo: '0',
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, MEMOS_COLLECTION);
    }
  };

  const handleDeleteMemo = async (id: string) => {
    cancelDebounced(`mtext:${id}`);
    clearMemoTextDraft(id);
    try {
      await deleteDoc(doc(db, MEMOS_COLLECTION, id));
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `${MEMOS_COLLECTION}/${id}`
      );
    }
  };

  const handleClearAllMemos = async () => {
    setConfirmClearMemos(false);
    if (memos.length === 0) return;
    memos.forEach((m) => {
      cancelDebounced(`mtext:${m.id}`);
    });
    setMemoTextDrafts({});
    try {
      const batch = writeBatch(db);
      memos.forEach((m) => {
        batch.delete(doc(db, MEMOS_COLLECTION, m.id));
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, MEMOS_COLLECTION);
    }
  };

  const totalPointsNet = useMemo(
    () =>
      memos.reduce((sum, item) => {
        const draft = memoTextDrafts[item.id];
        const val =
          draft !== undefined
            ? parsePointDraft(draft) ?? 0
            : parsePointValue(item.memo);
        return sum + val;
      }, 0),
    [memos, memoTextDrafts]
  );

  const hasAnyNonZeroPoint = useMemo(
    () =>
      memos.some((item) => {
        const draft = memoTextDrafts[item.id];
        const val =
          draft !== undefined
            ? parsePointDraft(draft) ?? 0
            : parsePointValue(item.memo);
        return val !== 0;
      }),
    [memos, memoTextDrafts]
  );

  const { rankedPoints, pointRankById, maxPointRank } = useMemo(() => {
    const withValues = memos.map((item) => {
      const draft = memoTextDrafts[item.id];
      const value =
        draft !== undefined
          ? parsePointDraft(draft) ?? 0
          : parsePointValue(item.memo);
      return { item, value };
    });

    const sorted = [...withValues].sort((a, b) => {
      if (b.value !== a.value) return b.value - a.value;
      if (a.item.orderIndex !== b.item.orderIndex) {
        return a.item.orderIndex - b.item.orderIndex;
      }
      return a.item.createdAt - b.item.createdAt;
    });

    const rankMap: Record<string, number> = {};
    const list: Array<{ item: DamageMemoItem; value: number; rank: number }> =
      [];
    let prevValue: number | null = null;
    let currentRank = 0;

    sorted.forEach((entry, idx) => {
      if (prevValue === null || entry.value !== prevValue) {
        currentRank = idx + 1;
        prevValue = entry.value;
      }
      rankMap[entry.item.id] = currentRank;
      list.push({ ...entry, rank: currentRank });
    });

    return {
      rankedPoints: list,
      pointRankById: rankMap,
      maxPointRank: currentRank,
    };
  }, [memos, memoTextDrafts]);

  const handleSortPointsByRank = async () => {
    if (rankedPoints.length <= 1) return;
    try {
      const batch = writeBatch(db);
      rankedPoints.forEach((entry, idx) => {
        batch.update(doc(db, MEMOS_COLLECTION, entry.item.id), {
          orderIndex: clampOrderIndex(idx),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, MEMOS_COLLECTION);
    }
  };

  const handleResetDamagesOnly = async () => {
    if (entries.length === 0) return;
    setDamageDrafts({});
    try {
      const batch = writeBatch(db);
      entries.forEach((e) => {
        cancelDebounced(`dmg:${e.id}`);
        batch.update(doc(db, ENTRIES_COLLECTION, e.id), {
          baseDamage: '',
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, ENTRIES_COLLECTION);
    }
  };

  const handleResetUnlockedPercents = async () => {
    setPercentDrafts({});
    const unlockedEntries = entries.filter(
      (e) => !e.percentLocked && e.percentOffset !== 0
    );
    const unlockedRoster = roster.filter(
      (p) => !p.percentLocked && p.percentOffset !== 0
    );
    if (unlockedEntries.length === 0 && unlockedRoster.length === 0) return;

    try {
      const batch = writeBatch(db);
      unlockedEntries.forEach((e) => {
        cancelDebounced(`pct:${e.id}`);
        batch.update(doc(db, ENTRIES_COLLECTION, e.id), {
          percentOffset: 0,
          updatedAt: serverTimestamp(),
        });
      });
      unlockedRoster.forEach((p) => {
        batch.update(doc(db, ROSTER_COLLECTION, p.id), {
          percentOffset: 0,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, ENTRIES_COLLECTION);
    }
  };

  const handleClearAllEntries = async () => {
    setConfirmResetAll(false);
    setNicknameDrafts({});
    setDamageDrafts({});
    setPercentDrafts({});
    if (entries.length === 0) return;
    try {
      const batch = writeBatch(db);
      entries.forEach((e) => {
        cancelDebounced(`nick:${e.id}`);
        cancelDebounced(`dmg:${e.id}`);
        cancelDebounced(`pct:${e.id}`);
        batch.delete(doc(db, ENTRIES_COLLECTION, e.id));
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, ENTRIES_COLLECTION);
    }
  };

  // Effective live values (merging in-progress local drafts so UI stays instant)
  const effectiveEntries = useMemo(
    () =>
      entries.map((e) => {
        const effDamage =
          damageDrafts[e.id] !== undefined ? damageDrafts[e.id] : e.baseDamage;
        const pctDraft = percentDrafts[e.id];
        const parsedDraftPct =
          pctDraft !== undefined ? parsePercentDraft(pctDraft) : null;
        const effPct =
          pctDraft !== undefined
            ? parsedDraftPct ?? (pctDraft === '' ? 0 : e.percentOffset)
            : e.percentOffset;
        const effNick =
          nicknameDrafts[e.id] !== undefined
            ? nicknameDrafts[e.id]
            : e.nickname;
        return {
          ...e,
          nickname: effNick,
          baseDamage: effDamage,
          percentOffset: effPct,
        };
      }),
    [entries, nicknameDrafts, damageDrafts, percentDrafts]
  );

  // Live computed damages & competition ranks (1등 = highest final damage)
  const computedMap = useMemo(() => {
    const items = effectiveEntries.map((e) => {
      const raw = parseDamageValue(e.baseDamage);
      const finalDamage = computeAdjustedDamage(raw, e.percentOffset);
      const diff = finalDamage - raw;
      return {
        id: e.id,
        raw,
        finalDamage,
        diff,
        nickname: e.nickname,
        percentOffset: e.percentOffset,
      };
    });

    const rankedPool = items
      .filter((it) => it.raw > 0)
      .sort((a, b) => b.finalDamage - a.finalDamage);

    const rankById = new Map<string, number>();
    let lastScore = -1;
    let lastRank = 0;
    rankedPool.forEach((it, idx) => {
      if (it.finalDamage === lastScore) {
        rankById.set(it.id, lastRank);
      } else {
        lastRank = idx + 1;
        lastScore = it.finalDamage;
        rankById.set(it.id, lastRank);
      }
    });

    const map = new Map<
      string,
      {
        raw: number;
        finalDamage: number;
        diff: number;
        rank: number | null;
      }
    >();
    for (const it of items) {
      map.set(it.id, {
        raw: it.raw,
        finalDamage: it.finalDamage,
        diff: it.diff,
        rank: rankById.get(it.id) ?? null,
      });
    }

    return { map, rankedPool };
  }, [effectiveEntries]);

  const handleSortByRank = async () => {
    if (entries.length <= 1) return;
    const sorted = [...entries].sort((a, b) => {
      const ca = computedMap.map.get(a.id);
      const cb = computedMap.map.get(b.id);
      const fa = ca?.raw ? ca.finalDamage : -1;
      const fb = cb?.raw ? cb.finalDamage : -1;
      return fb - fa;
    });

    try {
      const batch = writeBatch(db);
      sorted.forEach((entry, idx) => {
        batch.update(doc(db, ENTRIES_COLLECTION, entry.id), {
          orderIndex: clampOrderIndex(idx),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, ENTRIES_COLLECTION);
    }
  };

  const handleReorderEntries = async (fromId: string, toId: string) => {
    if (fromId === toId) return;
    const fromIdx = entries.findIndex((e) => e.id === fromId);
    const toIdx = entries.findIndex((e) => e.id === toId);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;

    const reordered = [...entries];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);

    // Optimistic local update for snappy feedback
    setEntries(
      reordered.map((entry, idx) => ({
        ...entry,
        orderIndex: clampOrderIndex(idx),
      }))
    );

    try {
      const batch = writeBatch(db);
      let hasChanges = false;
      reordered.forEach((entry, idx) => {
        const nextOrder = clampOrderIndex(idx);
        if (entry.orderIndex !== nextOrder) {
          hasChanges = true;
          batch.update(doc(db, ENTRIES_COLLECTION, entry.id), {
            orderIndex: nextOrder,
            updatedAt: serverTimestamp(),
          });
        }
      });
      if (hasChanges) {
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, ENTRIES_COLLECTION);
    }
  };

  const rankedCount = computedMap.rankedPool.length;
  const maxRankValue = useMemo(() => {
    let max = 0;
    computedMap.map.forEach((v) => {
      if (v.rank !== null && v.rank > max) max = v.rank;
    });
    return max;
  }, [computedMap]);

  const getRankBadgeStyle = (rank: number | null) => {
    if (rank === null) {
      return 'border-slate-800 bg-[#0B0F17] text-slate-500';
    }
    if (rank === 1) {
      return 'border-amber-400/70 bg-amber-500/20 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.18)]';
    }
    if (rank === 2) {
      return 'border-slate-300/50 bg-slate-300/15 text-slate-200';
    }
    if (rank === 3) {
      return 'border-orange-500/50 bg-orange-500/15 text-orange-300';
    }
    if (rankedCount >= 4 && rank === maxRankValue) {
      return 'border-rose-500/45 bg-rose-500/15 text-rose-300';
    }
    return 'border-slate-700/80 bg-[#0B0F17] text-slate-300';
  };

  const isLoading = !loadedRoster || !loadedEntries;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[410px_minmax(0,1fr)] items-start">
      {/* Left Column on desktop / Below on mobile: 딜량내기 전용 실시간 독립 명단 */}
      <div className="space-y-4 min-w-0 order-2 lg:order-1">
        {/* 참여자 명단 (딜량내기 전용 — 팀 드래프트와 미공유, 딜량내기끼리 실시간 공유) */}
        <section className="rounded-xl border border-slate-800/90 bg-[#111827] flex flex-col">
          <div className="border-b border-slate-800/80 px-4 py-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Users className="h-4 w-4 text-amber-400 shrink-0" />
                <h2 className="text-sm sm:text-base font-semibold text-slate-100 whitespace-nowrap">
                  참여자 명단
                </h2>
                <span className="font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
                  {participantPlayers.length}/{MAX_PARTICIPANTS}명
                </span>
              </div>

              <div
                className="inline-flex items-center rounded-md border border-slate-800 bg-[#0B0F17] p-0.5 shrink-0"
                role="group"
                aria-label="참여자 정렬"
              >
                {(
                  [
                    ['recent', '등록순'],
                    ['grade', '등급순'],
                  ] as Array<[DamageRosterSort, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRosterSort(key)}
                    className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      rosterSort === key
                        ? 'bg-slate-800 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[11px] text-slate-500">
              딜량내기 전용 실시간 공유 명단입니다. 팀 드래프트 참여자·티어와 공유되지 않습니다.
            </p>

            {participantPlayers.length > 0 && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="이름 또는 닉네임 검색..."
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0F17] py-1.5 pl-8 pr-3 text-xs text-slate-200 placeholder:text-slate-500 focus:border-amber-500/60 focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="divide-y divide-slate-800/60 max-h-[420px] overflow-y-auto">
            {isLoading ? (
              <div className="px-6 py-10 text-center text-xs text-slate-500">
                딜량내기 명단 불러오는 중...
              </div>
            ) : roster.length === 0 ? (
              <div className="px-6 py-10 text-center space-y-2">
                <Users className="mx-auto h-7 w-7 text-slate-600" />
                <p className="text-xs font-medium text-slate-300">
                  아래에서 게스트 인원을 추가하면 딜량내기 명단에 실시간 공유됩니다
                </p>
              </div>
            ) : filteredParticipants.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500">
                {searchQuery.trim()
                  ? '검색 결과가 없습니다.'
                  : '현재 딜량내기 참여자 명단이 비어 있습니다.'}
              </div>
            ) : (
              filteredParticipants.map((player) => {
                const isEditing = editingPlayerId === player.id;
                const isDeleting = confirmDeleteId === player.id;
                const inDamageBoard = entryRosterIdSet.has(player.id);

                return (
                  <div
                    key={player.id}
                    className="flex flex-col gap-2 px-3.5 py-2.5 transition-colors hover:bg-slate-800/30"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <GradeInlineSelect
                        value={player.grade}
                        onChange={(nextGrade) =>
                          void handleUpdateRosterGrade(player.id, nextGrade)
                        }
                      />

                      {isEditing ? (
                        <div className="flex items-center gap-1.5 flex-1 min-w-0">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter')
                                void saveEditingPlayer(player);
                              if (e.key === 'Escape') setEditingPlayerId(null);
                            }}
                            placeholder="이름"
                            className="w-20 rounded border border-slate-700 bg-[#0B0F17] px-2 py-1 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                          />
                          <input
                            type="text"
                            value={editNickname}
                            onChange={(e) => setEditNickname(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter')
                                void saveEditingPlayer(player);
                              if (e.key === 'Escape') setEditingPlayerId(null);
                            }}
                            placeholder="닉네임"
                            className="w-24 rounded border border-slate-700 bg-[#0B0F17] px-2 py-1 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void saveEditingPlayer(player)}
                            className="rounded p-1 text-emerald-400 hover:bg-slate-800"
                            title="저장"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPlayerId(null)}
                            className="rounded p-1 text-slate-400 hover:bg-slate-800"
                            title="취소"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="truncate text-sm font-medium text-slate-100">
                              {formatPlayerDisplayName(
                                player.name,
                                player.nickname
                              )}
                            </span>
                            {player.percentOffset !== 0 && (
                              <span
                                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold shrink-0 ${
                                  player.percentOffset > 0
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-rose-500/15 text-rose-300'
                                }`}
                              >
                                {player.percentLocked && (
                                  <Lock className="h-2.5 w-2.5" />
                                )}
                                {player.percentOffset > 0
                                  ? `+${player.percentOffset}%`
                                  : `${player.percentOffset}%`}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => startEditingPlayer(player)}
                              className="rounded p-1 text-slate-500 transition-colors hover:bg-slate-800 hover:text-slate-200 shrink-0"
                              title="이름/닉네임 수정"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {!isEditing && (
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        {isDeleting ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                void handleDeleteRosterPlayer(player.id)
                              }
                              className="rounded-md bg-rose-600 px-2 py-1 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap"
                            >
                              삭제
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap"
                            >
                              취소
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                void handleToggleRosterPlayerInBoard(player)
                              }
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                inDamageBoard
                                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                                  : 'border-amber-500/45 bg-amber-500/12 text-amber-300 hover:bg-amber-500/20'
                              }`}
                            >
                              {inDamageBoard ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  등록됨
                                </>
                              ) : (
                                <>
                                  <Plus className="h-3 w-3" />
                                  딜량 추가
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleSetRosterStatus(
                                  player.id,
                                  'waitlist'
                                )
                              }
                              className="rounded-md border border-slate-700 px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                            >
                              대기
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleSetRosterStatus(
                                  player.id,
                                  'excluded'
                                )
                              }
                              className="rounded-md border border-slate-700/80 px-2 py-1 text-xs font-medium text-slate-400 transition-colors hover:border-rose-500/45 hover:bg-rose-500/10 hover:text-rose-300 whitespace-nowrap shrink-0"
                            >
                              제외
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(player.id)}
                              className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-800 hover:text-rose-400"
                              title="명단에서 삭제"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* 대기자 명단 (딜량내기 전용) */}
        <section className="rounded-xl border border-slate-800/90 bg-[#111827] flex flex-col">
          <div className="border-b border-slate-800/80 px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-400 shrink-0" />
              <h2 className="text-sm sm:text-base font-semibold text-slate-100">
                대기자 명단
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
              {waitlistPlayers.length}명 대기중
            </span>
          </div>

          <div className="divide-y divide-slate-800/60 max-h-[300px] overflow-y-auto">
            {waitlistPlayers.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-500">
                딜량내기 대기 중인 인원이 없습니다.
              </div>
            ) : (
              waitlistPlayers.map((player, idx) => (
                <div
                  key={player.id}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 transition-colors hover:bg-slate-800/30"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="font-mono text-xs font-semibold text-amber-300 tabular-nums w-6 shrink-0">
                      #{idx + 1}
                    </span>
                    <GradeInlineSelect
                      value={player.grade}
                      onChange={(nextGrade) =>
                        void handleUpdateRosterGrade(player.id, nextGrade)
                      }
                    />
                    <span className="truncate text-sm font-medium text-slate-100 min-w-0 flex-1">
                      {formatPlayerDisplayName(player.name, player.nickname)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isParticipantListFull}
                      onClick={() =>
                        void handleSetRosterStatus(player.id, 'participant')
                      }
                      className={`rounded-md border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        isParticipantListFull
                          ? 'cursor-not-allowed border-slate-800 text-slate-600'
                          : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {isParticipantListFull ? '정원 마감' : '참여'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleSetRosterStatus(player.id, 'excluded')
                      }
                      className="rounded-md border border-slate-700/80 px-2 py-1 text-xs font-medium text-slate-400 transition-colors hover:border-rose-500/45 hover:bg-rose-500/10 hover:text-rose-300 whitespace-nowrap shrink-0"
                    >
                      제외
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {excludedPlayers.length > 0 && (
            <div className="border-t border-slate-800/80 bg-[#0B0F17]/60">
              <button
                type="button"
                onClick={() => setExcludedOpen((prev) => !prev)}
                className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-medium text-slate-400 transition-colors hover:text-slate-200"
              >
                <span>명단 제외 인원 ({excludedPlayers.length}명)</span>
                {excludedOpen ? (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                )}
              </button>

              {excludedOpen && (
                <div className="divide-y divide-slate-800/50 border-t border-slate-800/70 max-h-[200px] overflow-y-auto">
                  {excludedPlayers.map((player) => (
                    <div
                      key={player.id}
                      className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <GradeBadge grade={player.grade} />
                        <span className="truncate font-medium text-slate-400">
                          {formatPlayerDisplayName(
                            player.name,
                            player.nickname
                          )}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void handleSetRosterStatus(player.id, 'waitlist')
                          }
                          className="rounded border border-slate-700 px-2 py-0.5 text-[11px] font-medium text-amber-300 transition-colors hover:bg-slate-800 whitespace-nowrap"
                        >
                          대기 복귀
                        </button>
                        <button
                          type="button"
                          disabled={isParticipantListFull}
                          onClick={() =>
                            void handleSetRosterStatus(player.id, 'participant')
                          }
                          className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            isParticipantListFull
                              ? 'cursor-not-allowed border-slate-800 text-slate-600'
                              : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {isParticipantListFull ? '정원 마감' : '참여'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleDeleteRosterPlayer(player.id)
                          }
                          className="rounded p-1 text-slate-500 transition-colors hover:bg-slate-800 hover:text-rose-400"
                          title="삭제"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* 게스트 인원 추가 (딜량내기 전용) */}
        <section className="rounded-xl border border-slate-800/90 bg-[#111827] p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-semibold text-slate-100">
              게스트 인원 추가
            </h2>
            <div
              className="inline-flex items-center rounded-md border border-slate-800 bg-[#0B0F17] p-0.5"
              role="group"
              aria-label="등록 위치 선택"
            >
              <button
                type="button"
                onClick={() => setGuestTargetStatus('participant')}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  guestTargetStatus === 'participant'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                참여자 등록
              </button>
              <button
                type="button"
                onClick={() => setGuestTargetStatus('waitlist')}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  guestTargetStatus === 'waitlist'
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                대기자 등록
              </button>
            </div>
          </div>

          <form onSubmit={handleAddGuestSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="damage-guest-name"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  이름
                </label>
                <input
                  ref={guestNameRef}
                  id="damage-guest-name"
                  type="text"
                  maxLength={30}
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="예: 홍길동"
                  className="w-full rounded-lg border border-slate-700/90 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="damage-guest-nickname"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  닉네임 (괄호 안 표기)
                </label>
                <input
                  id="damage-guest-nickname"
                  type="text"
                  maxLength={30}
                  value={guestNickname}
                  onChange={(e) => setGuestNickname(e.target.value)}
                  placeholder="예: 칼바람장인"
                  className="w-full rounded-lg border border-slate-700/90 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
              <div className="space-y-1">
                <span className="block text-xs font-medium text-slate-300">
                  딜량내기 등급 (1 ~ 5 · 별도)
                </span>
                <GradePickerButtons
                  value={guestGrade}
                  onChange={setGuestGrade}
                />
              </div>

              <button
                type="submit"
                disabled={!guestName.trim()}
                className="mt-auto inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                게스트 추가
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Right Column on desktop / Top on mobile: 실시간 공유 딜량내기 순위표 */}
      <div className="space-y-4 min-w-0 order-1 lg:order-2">
        <section className="rounded-xl border border-slate-800/90 bg-[#111827] overflow-hidden">
          <div className="border-b border-slate-800/80 px-4 py-3.5 sm:px-5 sm:py-4 space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Flame className="h-5 w-5 text-amber-400 shrink-0" />
                  <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-100">
                    딜량내기 순위표
                  </h1>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    ({entries.length}명)
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-400">
                  닉네임과 딜량을 입력하고 밸런스 %를{' '}
                  <strong className="text-slate-200">
                    직접 입력하거나 + / - 5%
                  </strong>
                  로 맞춘 뒤 <strong className="text-amber-300">고정</strong>해
                  두면 매 판 딜량만 새로 넣어 실시간으로 등수를 함께 볼 수 있습니다.
                </p>
              </div>

              {participantPlayers.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleImportParticipants()}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20 whitespace-nowrap"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  참여자 전체 넣기
                </button>
              )}
            </div>

            {/* Live Ranking Summary Strip (1등 · 2등 · 3등 · 꼴등) */}
            {computedMap.rankedPool.length > 0 && (
              <div className="rounded-lg border border-slate-800/80 bg-[#0B0F17]/80 px-3 py-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <Trophy className="h-3.5 w-3.5" />
                    실시간 순위 요약
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleSortByRank()}
                    className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/12 px-2.5 py-1 text-[11px] font-semibold text-amber-300 transition-colors hover:bg-amber-500/20 whitespace-nowrap"
                  >
                    <ArrowDownWideNarrow className="h-3.5 w-3.5" />
                    등수순 정렬
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {computedMap.rankedPool.map((item) => {
                    const rank = computedMap.map.get(item.id)?.rank ?? null;
                    const isLast =
                      rankedCount >= 2 && rank === maxRankValue && rank !== 1;
                    return (
                      <div
                        key={item.id}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs ${
                          rank === 1
                            ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                            : isLast
                            ? 'border-rose-500/40 bg-rose-500/12 text-rose-200'
                            : 'border-slate-700/80 bg-[#111827] text-slate-200'
                        }`}
                      >
                        <span className="font-mono font-extrabold tabular-nums">
                          {rank}등
                        </span>
                        <span className="font-semibold max-w-[110px] truncate">
                          {item.nickname}
                        </span>
                        <span className="font-mono font-bold text-amber-300 tabular-nums">
                          {item.finalDamage.toLocaleString('ko-KR')}
                        </span>
                        {item.percentOffset !== 0 && (
                          <span
                            className={`font-mono text-[10px] font-bold ${
                              item.percentOffset > 0
                                ? 'text-emerald-300'
                                : 'text-rose-300'
                            }`}
                          >
                            ({item.percentOffset > 0 ? '+' : ''}
                            {item.percentOffset}%)
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Action Toolbar above list */}
          {entries.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#0B0F17]/50 px-4 py-2 text-xs">
              <div className="flex items-center gap-2 text-slate-400">
                <span className="font-mono tabular-nums">
                  입력 완료 {rankedCount}/{entries.length}명
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleSortByRank()}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  <ArrowDownWideNarrow className="h-3.5 w-3.5 text-amber-400" />
                  등수순 정렬
                </button>
                <button
                  type="button"
                  onClick={() => void handleResetDamagesOnly()}
                  title="고정된 밸런스 %는 유지하고 딜량만 초기화합니다"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3" />
                  딜량만 초기화
                </button>
                {entries.some(
                  (e) => !e.percentLocked && e.percentOffset !== 0
                ) && (
                  <button
                    type="button"
                    onClick={() => void handleResetUnlockedPercents()}
                    title="고정되지 않은 밸런스 %만 0%로 초기화합니다"
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 px-2.5 py-1 text-[11px] font-medium text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200 whitespace-nowrap"
                  >
                    미고정 % 초기화
                  </button>
                )}
                {confirmResetAll ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleClearAllEntries()}
                      className="rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 whitespace-nowrap"
                    >
                      전체 비우기 확인
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetAll(false)}
                      className="rounded-md border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800 whitespace-nowrap"
                    >
                      취소
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetAll(true)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 px-2.5 py-1 text-[11px] font-medium text-slate-400 transition-colors hover:border-rose-500/45 hover:bg-rose-500/10 hover:text-rose-300 whitespace-nowrap"
                  >
                    <Trash2 className="h-3 w-3" />
                    명단 비우기
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Entries List */}
          {isLoading ? (
            <div className="px-6 py-14 text-center text-xs text-slate-500">
              실시간 딜량내기 데이터 불러오는 중...
            </div>
          ) : entries.length === 0 ? (
            <div className="px-6 py-14 text-center space-y-2.5">
              <Flame className="mx-auto h-9 w-9 text-slate-700" />
              <p className="text-sm font-semibold text-slate-300">
                딜량내기 참가자를 추가해 주세요
              </p>
              <p className="text-xs text-slate-500">
                왼쪽 딜량내기 참여자 명단에서{' '}
                <span className="text-amber-300 font-medium">딜량 추가</span>{' '}
                또는 상단의{' '}
                <span className="text-amber-300 font-medium">
                  참여자 전체 넣기
                </span>
                를 눌러 바로 시작할 수 있습니다.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {entries.map((entry, entryIndex) => {
                const effNick =
                  nicknameDrafts[entry.id] !== undefined
                    ? nicknameDrafts[entry.id]
                    : entry.nickname;
                const effDamage =
                  damageDrafts[entry.id] !== undefined
                    ? damageDrafts[entry.id]
                    : entry.baseDamage;
                const effPctDisplay =
                  percentDrafts[entry.id] !== undefined
                    ? percentDrafts[entry.id]
                    : formatPercentInputDisplay(entry.percentOffset);
                const effPctNum =
                  percentDrafts[entry.id] !== undefined
                    ? parsePercentDraft(percentDrafts[entry.id]) ??
                      (percentDrafts[entry.id] === '' ? 0 : entry.percentOffset)
                    : entry.percentOffset;

                const calc = computedMap.map.get(entry.id) ?? {
                  raw: 0,
                  finalDamage: 0,
                  diff: 0,
                  rank: null,
                };
                const isLast =
                  rankedCount >= 2 &&
                  calc.rank === maxRankValue &&
                  calc.rank !== 1;

                const isDragging = draggedEntryId === entry.id;
                const isDragOver =
                  dragOverEntryId === entry.id &&
                  draggedEntryId !== null &&
                  draggedEntryId !== entry.id;
                const draggedIdx = draggedEntryId
                  ? entries.findIndex((e) => e.id === draggedEntryId)
                  : -1;
                const dropEdgeClass = isDragOver
                  ? draggedIdx > entryIndex
                    ? 'shadow-[inset_0_2px_0_0_rgba(251,191,36,0.95)] bg-amber-500/[0.08]'
                    : 'shadow-[inset_0_-2px_0_0_rgba(251,191,36,0.95)] bg-amber-500/[0.08]'
                  : '';

                return (
                  <div
                    key={entry.id}
                    data-damage-entry-id={entry.id}
                    onDragOver={(e) => {
                      if (!draggedEntryId) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverEntryId !== entry.id) {
                        setDragOverEntryId(entry.id);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const fromId =
                        draggedEntryId || e.dataTransfer.getData('text/plain');
                      setDraggedEntryId(null);
                      setDragOverEntryId(null);
                      if (fromId && fromId !== entry.id) {
                        void handleReorderEntries(fromId, entry.id);
                      }
                    }}
                    className={`p-3.5 sm:px-5 sm:py-3.5 transition-colors hover:bg-slate-800/20 ${
                      calc.rank === 1 ? 'bg-amber-500/[0.04]' : ''
                    } ${isDragging ? 'opacity-45 bg-slate-800/40' : ''} ${dropEdgeClass}`}
                  >
                    <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between xl:gap-3">
                      {/* Drag Handle + Rank Badge + Editable Nickname + Delete */}
                      <div className="flex items-center gap-2 min-w-0 xl:w-[235px] shrink-0">
                        <div
                          data-drag-handle="true"
                          draggable
                          title="드래그하여 위·아래 순서 이동"
                          aria-label={`${entry.nickname} 순서 이동 핸들`}
                          onDragStart={(e) => {
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', entry.id);
                            const rowEl = (
                              e.currentTarget as HTMLElement
                            ).closest(
                              '[data-damage-entry-id]'
                            ) as HTMLElement | null;
                            if (rowEl && e.dataTransfer.setDragImage) {
                              e.dataTransfer.setDragImage(rowEl, 36, 28);
                            }
                            setDraggedEntryId(entry.id);
                          }}
                          onDragEnd={() => {
                            setDraggedEntryId(null);
                            setDragOverEntryId(null);
                          }}
                          onTouchStart={(e) => {
                            if (e.touches.length !== 1) return;
                            touchDragRef.current = {
                              draggedId: entry.id,
                              overId: entry.id,
                            };
                            setDraggedEntryId(entry.id);
                            setDragOverEntryId(entry.id);
                          }}
                          onTouchMove={(e) => {
                            if (
                              !touchDragRef.current.draggedId ||
                              e.touches.length !== 1
                            ) {
                              return;
                            }
                            const touch = e.touches[0];
                            const el = document.elementFromPoint(
                              touch.clientX,
                              touch.clientY
                            ) as HTMLElement | null;
                            const row = el?.closest(
                              '[data-damage-entry-id]'
                            ) as HTMLElement | null;
                            const targetId =
                              row?.getAttribute('data-damage-entry-id') ?? null;
                            if (
                              targetId &&
                              targetId !== touchDragRef.current.overId
                            ) {
                              touchDragRef.current.overId = targetId;
                              setDragOverEntryId(targetId);
                            }
                          }}
                          onTouchEnd={() => {
                            const { draggedId, overId } = touchDragRef.current;
                            touchDragRef.current = {
                              draggedId: null,
                              overId: null,
                            };
                            setDraggedEntryId(null);
                            setDragOverEntryId(null);
                            if (draggedId && overId && draggedId !== overId) {
                              void handleReorderEntries(draggedId, overId);
                            }
                          }}
                          onTouchCancel={() => {
                            touchDragRef.current = {
                              draggedId: null,
                              overId: null,
                            };
                            setDraggedEntryId(null);
                            setDragOverEntryId(null);
                          }}
                          className="flex items-center gap-1.5 shrink-0 cursor-grab active:cursor-grabbing touch-none select-none group"
                        >
                          <div className="flex h-8 w-6 shrink-0 items-center justify-center rounded text-slate-500 transition-colors group-hover:bg-slate-800 group-hover:text-amber-300">
                            <GripVertical className="h-4 w-4" />
                          </div>

                          <div
                            className={`flex h-9 w-12 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-extrabold tabular-nums ${getRankBadgeStyle(
                              calc.rank
                            )}`}
                          >
                            {calc.rank !== null ? `${calc.rank}등` : '-'}
                          </div>
                        </div>

                        <div className="min-w-0 flex-1">
                          <input
                            type="text"
                            maxLength={40}
                            value={effNick}
                            onChange={(e) =>
                              handleNicknameChange(entry, e.target.value)
                            }
                            onBlur={() => handleCommitNickname(entry)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                handleCommitNickname(entry);
                                e.currentTarget.blur();
                              }
                            }}
                            aria-label="닉네임"
                            className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-1 text-sm font-bold text-slate-100 hover:border-slate-700/80 focus:border-amber-500 focus:bg-[#0B0F17] focus:outline-none truncate"
                          />
                          {isLast && (
                            <span className="ml-1.5 text-[10px] font-bold text-rose-400">
                              현재 꼴등
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleRemoveEntry(entry.id)}
                          className="xl:hidden rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-800 hover:text-rose-400 shrink-0"
                          title="삭제"
                          aria-label={`${entry.nickname} 삭제`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Damage Input + % Controls + Calculated Final Damage */}
                      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between xl:flex-1 xl:justify-end xl:gap-3">
                        {/* Manual Damage Input */}
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap shrink-0">
                            기본 딜량
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={formatDamageInput(effDamage)}
                            onChange={(e) =>
                              handleDamageChange(entry, e.target.value)
                            }
                            onBlur={() => handleCommitDamage(entry)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                handleCommitDamage(entry);
                                e.currentTarget.blur();
                              }
                            }}
                            placeholder="딜량 입력"
                            aria-label={`${entry.nickname} 기본 딜량`}
                            className="w-full sm:w-[132px] rounded-lg border border-slate-700/90 bg-[#0B0F17] px-2.5 py-1.5 text-right font-mono text-sm font-semibold text-slate-100 placeholder:text-slate-600 tabular-nums focus:border-amber-500 focus:outline-none"
                          />
                        </div>

                        {/* -5% [Numeric Input %] +5% + 고정(Lock) Controls */}
                        <div
                          className={`flex flex-wrap sm:inline-flex items-center gap-1 rounded-lg border p-1 transition-colors ${
                            entry.percentLocked
                              ? 'border-amber-500/45 bg-amber-500/[0.06]'
                              : 'border-slate-800 bg-[#0B0F17]'
                          }`}
                        >
                          <button
                            type="button"
                            disabled={entry.percentLocked}
                            onClick={() => handleAdjustPercent(entry, -5)}
                            className="flex-1 sm:flex-none rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-1 font-mono text-xs font-bold text-rose-300 transition-colors hover:bg-rose-500/20 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 whitespace-nowrap"
                          >
                            -5%
                          </button>

                          <div
                            className={`relative flex items-center rounded-md border transition-colors ${
                              entry.percentLocked
                                ? 'border-amber-500/50 bg-[#0B0F17]'
                                : effPctNum > 0
                                ? 'border-emerald-500/40 bg-emerald-500/12'
                                : effPctNum < 0
                                ? 'border-rose-500/40 bg-rose-500/12'
                                : 'border-slate-700/80 bg-slate-900/90'
                            }`}
                          >
                            <input
                              type="text"
                              inputMode="text"
                              maxLength={4}
                              disabled={entry.percentLocked}
                              value={effPctDisplay}
                              onFocus={(e) => {
                                if (!entry.percentLocked) {
                                  e.currentTarget.select();
                                }
                              }}
                              onChange={(e) =>
                                handlePercentInputChange(entry, e.target.value)
                              }
                              onBlur={() => handleCommitPercentDraft(entry)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  handleCommitPercentDraft(entry, true);
                                  e.currentTarget.blur();
                                }
                              }}
                              aria-label={`${entry.nickname} 딜량 밸런스 조정 퍼센트`}
                              title={
                                entry.percentLocked
                                  ? '고정됨 (자물쇠 버튼을 눌러 해제 후 수정)'
                                  : '숫자 직접 입력 후 Enter를 누르면 고정됩니다 (예: -15, +10)'
                              }
                              className={`w-[54px] bg-transparent py-1 pl-1.5 pr-4 text-right font-mono text-xs font-extrabold tabular-nums focus:outline-none disabled:cursor-not-allowed ${
                                effPctNum > 0
                                  ? 'text-emerald-300'
                                  : effPctNum < 0
                                  ? 'text-rose-300'
                                  : 'text-slate-200'
                              }`}
                            />
                            <span
                              className={`pointer-events-none absolute right-1.5 font-mono text-[11px] font-bold ${
                                effPctNum > 0
                                  ? 'text-emerald-300/80'
                                  : effPctNum < 0
                                  ? 'text-rose-300/80'
                                  : 'text-slate-400'
                              }`}
                            >
                              %
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={entry.percentLocked}
                            onClick={() => handleAdjustPercent(entry, 5)}
                            className="flex-1 sm:flex-none rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 font-mono text-xs font-bold text-emerald-300 transition-colors hover:bg-emerald-500/20 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 whitespace-nowrap"
                          >
                            +5%
                          </button>

                          <button
                            type="button"
                            onClick={() => handleTogglePercentLock(entry)}
                            title={
                              entry.percentLocked
                                ? '고정 해제 (밸런스 % 다시 수정)'
                                : '현재 밸런스 % 고정'
                            }
                            aria-pressed={entry.percentLocked}
                            className={`inline-flex items-center justify-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                              entry.percentLocked
                                ? 'border-amber-400/70 bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                                : 'border-slate-700 bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                            }`}
                          >
                            {entry.percentLocked ? (
                              <>
                                <Lock className="h-3 w-3" />
                                고정됨
                              </>
                            ) : (
                              <>
                                <Unlock className="h-3 w-3" />
                                고정
                              </>
                            )}
                          </button>
                        </div>

                        {/* Calculated Final Damage Result */}
                        <div className="flex items-center justify-between sm:justify-end gap-2 rounded-lg border border-slate-800/90 bg-[#0B0F17]/80 px-3 py-1.5 sm:min-w-[148px]">
                          <span className="text-[11px] font-medium text-slate-400 sm:hidden">
                            계산 딜량
                          </span>
                          <div className="text-right">
                            <div
                              className={`font-mono text-base font-black tabular-nums leading-tight ${
                                calc.raw === 0
                                  ? 'text-slate-600'
                                  : calc.rank === 1
                                  ? 'text-amber-300'
                                  : 'text-slate-100'
                              }`}
                            >
                              {calc.raw > 0
                                ? calc.finalDamage.toLocaleString('ko-KR')
                                : '0'}
                            </div>
                            {calc.raw > 0 && effPctNum !== 0 && (
                              <div
                                className={`font-mono text-[10px] font-semibold tabular-nums ${
                                  calc.diff >= 0
                                    ? 'text-emerald-400'
                                    : 'text-rose-400'
                                }`}
                              >
                                {calc.diff >= 0 ? '+' : ''}
                                {calc.diff.toLocaleString('ko-KR')}
                              </div>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleRemoveEntry(entry.id)}
                          className="hidden xl:inline-flex rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-800 hover:text-rose-400 shrink-0"
                          title="삭제"
                          aria-label={`${entry.nickname} 삭제`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Real-time Win/Loss Point Checker Section */}
        <section className="rounded-2xl border border-slate-800/90 bg-[#111827] shadow-xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-800/80 px-4 py-3 sm:px-5">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <Coins className="h-4 w-4 text-amber-400 shrink-0" />
              <h2 className="text-sm font-bold text-slate-100">포인트 체크</h2>
              <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-300 tabular-nums">
                {memos.length}명
              </span>
              {memos.length > 0 && (
                <span
                  className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${
                    totalPointsNet === 0
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-amber-500/15 text-amber-300'
                  }`}
                  title="전체 포인트 합계 (승패 정산이 맞으면 0)"
                >
                  합계 {formatPointDisplay(totalPointsNet)}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0B0F17] px-2 py-1 text-[11px] font-semibold text-slate-400">
                <span>단위</span>
                <select
                  value={pointStep}
                  onChange={(e) => setPointStep(Number(e.target.value))}
                  aria-label="포인트 증감 단위"
                  className="cursor-pointer bg-transparent font-mono text-xs font-bold text-amber-300 focus:outline-none"
                >
                  {POINT_STEP_OPTIONS.map((step) => (
                    <option
                      key={step}
                      value={step}
                      className="bg-[#0B0F17] text-slate-100"
                    >
                      ±{step.toLocaleString('ko-KR')}
                    </option>
                  ))}
                </select>
              </label>

              {hasAnyNonZeroPoint && memos.length > 1 && (
                <button
                  type="button"
                  onClick={() => void handleSortPointsByRank()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-300 transition-colors hover:bg-slate-800 hover:text-amber-300"
                  title="포인트가 높은 순서대로 카드 정렬"
                >
                  <ArrowDownWideNarrow className="h-3.5 w-3.5" />
                  등수순 정렬
                </button>
              )}

              {hasAnyNonZeroPoint && (
                <button
                  type="button"
                  onClick={() => void handleResetAllPoints()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
                  title="닉네임은 유지하고 점수만 모두 0으로 초기화"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  점수 초기화
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleAddBlankMemo()}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20"
              >
                <Plus className="h-3.5 w-3.5" />
                추가
              </button>

              {memos.length > 0 &&
                (confirmClearMemos ? (
                  <div className="flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2 py-1">
                    <span className="text-[11px] font-semibold text-rose-300">
                      전체 삭제?
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleClearAllMemos()}
                      className="rounded bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-rose-400"
                    >
                      삭제
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearMemos(false)}
                      className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-300 hover:bg-slate-700"
                    >
                      취소
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearMemos(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-400 transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    비우기
                  </button>
                ))}
            </div>
          </div>

          {/* Live Point Ranking Summary Bar */}
          {loadedMemos && hasAnyNonZeroPoint && rankedPoints.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-800/80 bg-[#0B0F17]/65 px-4 py-2.5 sm:px-5">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 shrink-0 mr-1">
                <Trophy className="h-3.5 w-3.5" />
                현재 순위
              </span>
              {rankedPoints.map(({ item, value, rank }) => {
                const isFirst = rank === 1 && value > 0;
                const isLastNeg =
                  value < 0 && maxPointRank > 1 && rank === maxPointRank;
                const rankBadgeClass = isFirst
                  ? 'bg-amber-400/20 text-amber-300 border-amber-400/50'
                  : rank === 2
                  ? 'bg-slate-400/15 text-slate-200 border-slate-500/40'
                  : rank === 3
                  ? 'bg-orange-500/15 text-orange-300 border-orange-500/40'
                  : isLastNeg
                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                  : 'bg-slate-800 text-slate-400 border-slate-700';

                return (
                  <div
                    key={item.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800/90 bg-[#111827]/90 px-2.5 py-1"
                  >
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-extrabold leading-none tabular-nums ${rankBadgeClass}`}
                    >
                      {rank}등
                    </span>
                    <span className="text-sm font-bold text-slate-100 max-w-[110px] truncate">
                      {item.nickname || '미선택'}
                    </span>
                    <span
                      className={`font-mono text-sm font-black tabular-nums ${
                        value > 0
                          ? 'text-emerald-400'
                          : value < 0
                          ? 'text-rose-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {formatPointDisplay(value)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Compact High-Readability Point Cards */}
          {!loadedMemos ? (
            <div className="px-4 py-6 text-center text-xs text-slate-500">
              포인트 보드 불러오는 중...
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5 p-3.5 sm:p-4">
              {memos.map((item) => {
                const isEditing = item.id in memoTextDrafts;
                const savedVal = parsePointValue(item.memo);
                const liveVal = isEditing
                  ? parsePointDraft(memoTextDrafts[item.id]) ?? 0
                  : savedVal;
                const inputDisplay = isEditing
                  ? memoTextDrafts[item.id]
                  : formatPointDisplay(savedVal);

                const hasCustomSavedNick =
                  Boolean(item.nickname) &&
                  !memoParticipantOptions.includes(item.nickname);

                const cardToneClass =
                  liveVal > 0
                    ? 'border-emerald-500/40 bg-emerald-950/15'
                    : liveVal < 0
                    ? 'border-rose-500/40 bg-rose-950/15'
                    : 'border-slate-800/90 bg-[#0B0F17]/90';

                const numberToneClass =
                  liveVal > 0
                    ? 'text-emerald-400'
                    : liveVal < 0
                    ? 'text-rose-400'
                    : 'text-slate-300';

                const rank = pointRankById[item.id];
                const isFirst = hasAnyNonZeroPoint && rank === 1 && liveVal > 0;
                const isLastNeg =
                  hasAnyNonZeroPoint &&
                  liveVal < 0 &&
                  maxPointRank > 1 &&
                  rank === maxPointRank;

                const rankChipClass = isFirst
                  ? 'border-amber-400/60 bg-amber-400/20 text-amber-300'
                  : rank === 2
                  ? 'border-slate-500/50 bg-slate-400/15 text-slate-200'
                  : rank === 3
                  ? 'border-orange-500/50 bg-orange-500/15 text-orange-300'
                  : isLastNeg
                  ? 'border-rose-500/50 bg-rose-500/15 text-rose-300'
                  : 'border-slate-700 bg-slate-800 text-slate-400';

                return (
                  <div
                    key={item.id}
                    className={`flex flex-col rounded-xl border overflow-hidden transition-colors focus-within:border-amber-400/70 ${cardToneClass}`}
                  >
                    {/* Top: Rank Badge + Large Participant Selector */}
                    <div className="flex items-center gap-1.5 border-b border-slate-800/80 bg-slate-900/75 px-2 py-2">
                      {hasAnyNonZeroPoint && rank !== undefined && (
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-xs font-black leading-none tabular-nums shrink-0 ${rankChipClass}`}
                        >
                          {rank}등
                        </span>
                      )}
                      <select
                        ref={(el) => {
                          memoNickRefs.current[item.id] = el;
                        }}
                        value={item.nickname}
                        onChange={(e) =>
                          handleSelectMemoNick(item, e.target.value)
                        }
                        aria-label="포인트 참여자 선택"
                        className={`flex-1 min-w-0 cursor-pointer truncate bg-transparent text-base sm:text-lg font-extrabold tracking-tight focus:outline-none ${
                          item.nickname ? 'text-amber-200' : 'text-slate-400'
                        }`}
                      >
                        <option
                          value=""
                          className="bg-[#0B0F17] text-slate-400"
                        >
                          참여자 선택
                        </option>
                        {hasCustomSavedNick && (
                          <option
                            value={item.nickname}
                            className="bg-[#0B0F17] text-amber-200"
                          >
                            {item.nickname}
                          </option>
                        )}
                        {memoParticipantOptions.map((name) => (
                          <option
                            key={name}
                            value={name}
                            className="bg-[#0B0F17] text-slate-100"
                          >
                            {name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleDeleteMemo(item.id)}
                        className="rounded p-0.5 text-slate-500 transition-colors hover:bg-slate-800 hover:text-rose-400 shrink-0"
                        title="카드 삭제"
                        aria-label="카드 삭제"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Center: Big High-Contrast Signed Point Number (Direct Editable) */}
                    <div className="px-2 py-3.5">
                      <input
                        type="text"
                        inputMode="text"
                        value={inputDisplay}
                        onFocus={(e) => {
                          const editable = formatPointEditable(savedVal);
                          setMemoTextDrafts((prev) => ({
                            ...prev,
                            [item.id]: editable,
                          }));
                          const target = e.currentTarget;
                          window.requestAnimationFrame(() => {
                            target.select();
                          });
                        }}
                        onChange={(e) =>
                          handlePointInputChange(item, e.target.value)
                        }
                        onBlur={() => handleCommitPointInput(item)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.currentTarget.blur();
                          }
                        }}
                        placeholder="0"
                        aria-label={`${item.nickname || '참여자'} 포인트 입력`}
                        className={`w-full bg-transparent text-center font-mono text-2xl sm:text-3xl font-black tabular-nums tracking-tight focus:outline-none ${numberToneClass}`}
                      />
                    </div>

                    {/* Bottom: Tactile - / + Quick Buttons */}
                    <div className="grid grid-cols-2 border-t border-slate-800/80 divide-x divide-slate-800/80">
                      <button
                        type="button"
                        onClick={() => handleAdjustPoint(item, -pointStep)}
                        className="flex items-center justify-center bg-rose-500/10 py-2 font-mono text-sm font-black text-rose-300 transition-colors hover:bg-rose-500/20 active:bg-rose-500/30"
                        title={`-${pointStep.toLocaleString('ko-KR')}`}
                        aria-label={`${item.nickname || '참여자'} -${pointStep}`}
                      >
                        -{pointStep.toLocaleString('ko-KR')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAdjustPoint(item, pointStep)}
                        className="flex items-center justify-center bg-emerald-500/10 py-2 font-mono text-sm font-black text-emerald-300 transition-colors hover:bg-emerald-500/20 active:bg-emerald-500/30"
                        title={`+${pointStep.toLocaleString('ko-KR')}`}
                        aria-label={`${item.nickname || '참여자'} +${pointStep}`}
                      >
                        +{pointStep.toLocaleString('ko-KR')}
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Quick Add Card */}
              <button
                type="button"
                onClick={() => void handleAddBlankMemo()}
                className="flex min-h-[144px] flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-700/90 bg-[#0B0F17]/40 px-2 py-3 text-sm font-bold text-slate-400 transition-colors hover:border-amber-400/60 hover:bg-amber-500/5 hover:text-amber-300"
              >
                <Plus className="h-5 w-5" />
                <span>참여자 추가</span>
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
