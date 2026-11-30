import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownWideNarrow,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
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
  percentOffset?: number;
  percentLocked?: boolean;
  createdAt: number;
}

interface DamageBetEntry {
  id: string;
  rosterId?: string;
  nickname: string;
  baseDamage: string;
  percentOffset: number;
  percentLocked?: boolean;
}

const MAX_PARTICIPANTS = 10;
const ROSTER_STORAGE_KEY = 'aram_damage_bet_roster_v2';
const ENTRIES_STORAGE_KEY = 'aram_damage_bet_entries_v2';

const VALID_GRADES = new Set<Grade>(['1', '2', '3', '4', '5']);
const VALID_STATUSES = new Set<DamageRosterStatus>([
  'participant',
  'waitlist',
  'excluded',
]);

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

function computeAdjustedDamage(baseDamage: number, percentOffset: number): number {
  if (baseDamage <= 0) return 0;
  const multiplier = Math.max(0, 1 + percentOffset / 100);
  return Math.round(baseDamage * multiplier);
}

function loadSavedRoster(): DamageRosterPlayer[] {
  try {
    const raw = localStorage.getItem(ROSTER_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is DamageRosterPlayer =>
          item &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.name === 'string'
      )
      .map((item) => ({
        id: item.id,
        name: item.name.slice(0, 30),
        nickname:
          typeof item.nickname === 'string' ? item.nickname.slice(0, 30) : '',
        grade: VALID_GRADES.has(item.grade) ? item.grade : '3',
        status: VALID_STATUSES.has(item.status) ? item.status : 'waitlist',
        percentOffset:
          typeof item.percentOffset === 'number' &&
          Number.isFinite(item.percentOffset)
            ? clampPercentOffset(item.percentOffset)
            : 0,
        percentLocked: Boolean(item.percentLocked),
        createdAt:
          typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
            ? item.createdAt
            : Date.now(),
      }));
  } catch {
    return [];
  }
}

function loadSavedEntries(): DamageBetEntry[] {
  try {
    const raw = localStorage.getItem(ENTRIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is DamageBetEntry =>
          item &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.nickname === 'string'
      )
      .map((item) => ({
        id: item.id,
        rosterId: typeof item.rosterId === 'string' ? item.rosterId : undefined,
        nickname: item.nickname.slice(0, 40),
        baseDamage:
          typeof item.baseDamage === 'string'
            ? item.baseDamage.replace(/[^0-9]/g, '').slice(0, 8)
            : '',
        percentOffset:
          typeof item.percentOffset === 'number' &&
          Number.isFinite(item.percentOffset)
            ? clampPercentOffset(item.percentOffset)
            : 0,
        percentLocked: Boolean(item.percentLocked),
      }));
  } catch {
    return [];
  }
}

export const DamageBetView: React.FC = () => {
  // Completely independent local roster (never shares participants or tiers with Team Draft)
  const [roster, setRoster] = useState<DamageRosterPlayer[]>(loadSavedRoster);

  // Damage Bet Board state (strictly local per browser)
  const [entries, setEntries] = useState<DamageBetEntry[]>(loadSavedEntries);
  const [percentDrafts, setPercentDrafts] = useState<Record<string, string>>(
    {}
  );
  const [newNickname, setNewNickname] = useState('');
  const [newDamage, setNewDamage] = useState('');
  const [newPercentDraft, setNewPercentDraft] = useState('');
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  // Roster panel UI state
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
  const newNickRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(ROSTER_STORAGE_KEY, JSON.stringify(roster));
    } catch {
      // Ignore storage quota errors
    }
  }, [roster]);

  useEffect(() => {
    try {
      localStorage.setItem(ENTRIES_STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // Ignore storage quota errors
    }
  }, [entries]);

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

  const startEditingPlayer = (player: DamageRosterPlayer) => {
    setEditingPlayerId(player.id);
    setEditName(player.name);
    setEditNickname(player.nickname);
  };

  const saveEditingPlayer = (player: DamageRosterPlayer) => {
    const cleanName = editName.trim().slice(0, 30);
    const cleanNick = editNickname.trim().slice(0, 30);
    if (cleanName) {
      setRoster((prev) =>
        prev.map((p) =>
          p.id === player.id
            ? { ...p, name: cleanName, nickname: cleanNick }
            : p
        )
      );
      const nextLabel = formatPlayerDisplayName(cleanName, cleanNick);
      setEntries((prev) =>
        prev.map((e) =>
          e.rosterId === player.id ? { ...e, nickname: nextLabel } : e
        )
      );
    }
    setEditingPlayerId(null);
  };

  const handleUpdateRosterGrade = (playerId: string, nextGrade: Grade) => {
    setRoster((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, grade: nextGrade } : p))
    );
  };

  const handleSetRosterStatus = (
    playerId: string,
    nextStatus: DamageRosterStatus
  ) => {
    setRoster((prev) => {
      if (nextStatus === 'participant') {
        const currentParticipants = prev.filter(
          (p) => p.status === 'participant' && p.id !== playerId
        ).length;
        if (currentParticipants >= MAX_PARTICIPANTS) return prev;
      }
      return prev.map((p) =>
        p.id === playerId ? { ...p, status: nextStatus } : p
      );
    });
  };

  const handleDeleteRosterPlayer = (playerId: string) => {
    setRoster((prev) => prev.filter((p) => p.id !== playerId));
    setEntries((prev) =>
      prev.map((e) =>
        e.rosterId === playerId ? { ...e, rosterId: undefined } : e
      )
    );
    if (editingPlayerId === playerId) setEditingPlayerId(null);
    if (confirmDeleteId === playerId) setConfirmDeleteId(null);
  };

  const handleAddGuestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = guestName.trim().slice(0, 30);
    const cleanNick = guestNickname.trim().slice(0, 30);
    if (!cleanName) return;

    const assignedStatus: DamageRosterStatus =
      guestTargetStatus === 'participant' && !isParticipantListFull
        ? 'participant'
        : 'waitlist';

    const newMember: DamageRosterPlayer = {
      id: `dmg_p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName,
      nickname: cleanNick,
      grade: guestGrade,
      status: assignedStatus,
      createdAt: Date.now(),
    };

    setRoster((prev) => [...prev, newMember]);
    setGuestName('');
    setGuestNickname('');
    guestNameRef.current?.focus();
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

  const syncRosterBalance = (
    rosterId: string | undefined,
    patch: Partial<Pick<DamageRosterPlayer, 'percentOffset' | 'percentLocked'>>
  ) => {
    if (!rosterId) return;
    setRoster((prev) =>
      prev.map((p) => (p.id === rosterId ? { ...p, ...patch } : p))
    );
  };

  const clearPercentDraft = (id: string) => {
    setPercentDrafts((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleManualAddEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNick = newNickname.trim().slice(0, 40);
    if (!cleanNick) return;
    const cleanDigits = newDamage.replace(/[^0-9]/g, '').slice(0, 8);
    const parsedPct = parsePercentDraft(newPercentDraft);
    const initialPct = parsedPct ?? 0;
    const id = `dmg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setEntries((prev) => [
      ...prev,
      {
        id,
        nickname: cleanNick,
        baseDamage: cleanDigits,
        percentOffset: initialPct,
        percentLocked: parsedPct !== null && initialPct !== 0,
      },
    ]);
    setNewNickname('');
    setNewDamage('');
    setNewPercentDraft('');
    newNickRef.current?.focus();
  };

  const handleToggleRosterPlayerInBoard = (player: DamageRosterPlayer) => {
    const exists = entries.some((e) => e.rosterId === player.id);
    if (exists) {
      setEntries((prev) => prev.filter((e) => e.rosterId !== player.id));
      return;
    }
    const label = formatPlayerDisplayName(player.name, player.nickname);
    const id = `dmg_${player.id}_${Date.now().toString(36)}`;
    setEntries((prev) => [
      ...prev,
      {
        id,
        rosterId: player.id,
        nickname: label,
        baseDamage: '',
        percentOffset: player.percentOffset ?? 0,
        percentLocked: Boolean(player.percentLocked),
      },
    ]);
  };

  const handleImportParticipants = () => {
    if (participantPlayers.length === 0) return;
    setEntries((prev) => {
      const existingRosterIds = new Set(
        prev.map((e) => e.rosterId).filter(Boolean)
      );
      const existingNicks = new Set(
        prev.map((e) => e.nickname.trim().toLowerCase())
      );
      const additions: DamageBetEntry[] = [];
      for (const p of participantPlayers) {
        const label = formatPlayerDisplayName(p.name, p.nickname);
        if (
          existingRosterIds.has(p.id) ||
          existingNicks.has(label.trim().toLowerCase())
        ) {
          continue;
        }
        additions.push({
          id: `dmg_${p.id}_${Math.random().toString(36).slice(2, 6)}`,
          rosterId: p.id,
          nickname: label,
          baseDamage: '',
          percentOffset: p.percentOffset ?? 0,
          percentLocked: Boolean(p.percentLocked),
        });
      }
      return additions.length > 0 ? [...prev, ...additions] : prev;
    });
  };

  const handleUpdateEntry = (
    id: string,
    patch: Partial<
      Pick<
        DamageBetEntry,
        'nickname' | 'baseDamage' | 'percentOffset' | 'percentLocked'
      >
    >
  ) => {
    const target = entries.find((e) => e.id === id);
    setEntries((prev) =>
      prev.map((e) => (e.id === id ? { ...e, ...patch } : e))
    );
    if (
      target?.rosterId &&
      ('percentOffset' in patch || 'percentLocked' in patch)
    ) {
      const rosterPatch: Partial<
        Pick<DamageRosterPlayer, 'percentOffset' | 'percentLocked'>
      > = {};
      if ('percentOffset' in patch && patch.percentOffset !== undefined) {
        rosterPatch.percentOffset = patch.percentOffset;
      }
      if ('percentLocked' in patch) {
        rosterPatch.percentLocked = patch.percentLocked;
      }
      syncRosterBalance(target.rosterId, rosterPatch);
    }
  };

  const handleAdjustPercent = (id: string, delta: number) => {
    const target = entries.find((e) => e.id === id);
    if (!target || target.percentLocked) return;
    const next = clampPercentOffset(target.percentOffset + delta);
    clearPercentDraft(id);
    handleUpdateEntry(id, { percentOffset: next });
  };

  const handlePercentInputChange = (id: string, raw: string) => {
    const target = entries.find((e) => e.id === id);
    if (!target || target.percentLocked) return;
    const clean = sanitizePercentDraft(raw);
    setPercentDrafts((prev) => ({ ...prev, [id]: clean }));
    const parsed = parsePercentDraft(clean);
    if (parsed !== null) {
      handleUpdateEntry(id, { percentOffset: parsed });
    } else if (clean === '') {
      handleUpdateEntry(id, { percentOffset: 0 });
    }
  };

  const handleCommitPercentDraft = (id: string, lockAfterCommit = false) => {
    const target = entries.find((e) => e.id === id);
    if (!target) return;
    const draft = percentDrafts[id];
    const nextVal =
      draft !== undefined
        ? parsePercentDraft(draft) ?? 0
        : target.percentOffset;
    clearPercentDraft(id);
    handleUpdateEntry(id, {
      percentOffset: nextVal,
      ...(lockAfterCommit ? { percentLocked: true } : {}),
    });
  };

  const handleTogglePercentLock = (id: string) => {
    const target = entries.find((e) => e.id === id);
    if (!target) return;
    const draft = percentDrafts[id];
    const nextVal =
      draft !== undefined
        ? parsePercentDraft(draft) ?? 0
        : target.percentOffset;
    clearPercentDraft(id);
    handleUpdateEntry(id, {
      percentOffset: nextVal,
      percentLocked: !target.percentLocked,
    });
  };

  const handleRemoveEntry = (id: string) => {
    clearPercentDraft(id);
    setEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const handleResetDamagesOnly = () => {
    setEntries((prev) => prev.map((e) => ({ ...e, baseDamage: '' })));
  };

  const handleResetUnlockedPercents = () => {
    setPercentDrafts({});
    setEntries((prev) =>
      prev.map((e) => (e.percentLocked ? e : { ...e, percentOffset: 0 }))
    );
    setRoster((prev) =>
      prev.map((p) => (p.percentLocked ? p : { ...p, percentOffset: 0 }))
    );
  };

  const handleClearAllEntries = () => {
    setPercentDrafts({});
    setEntries([]);
    setConfirmResetAll(false);
  };

  // Live computed damages & competition ranks (1등 = highest final damage)
  const computedMap = useMemo(() => {
    const items = entries.map((e) => {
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
  }, [entries]);

  const handleSortByRank = () => {
    setEntries((prev) => {
      const copy = [...prev];
      copy.sort((a, b) => {
        const ca = computedMap.map.get(a.id);
        const cb = computedMap.map.get(b.id);
        const fa = ca?.raw ? ca.finalDamage : -1;
        const fb = cb?.raw ? cb.finalDamage : -1;
        return fb - fa;
      });
      return copy;
    });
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

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[410px_minmax(0,1fr)] items-start">
      {/* Left Column on desktop / Below on mobile: 딜량내기 전용 독립 참여자·대기자·게스트 추가 */}
      <div className="space-y-4 min-w-0 order-2 lg:order-1">
        {/* 참여자 명단 (딜량내기 전용 — 팀 드래프트와 미공유) */}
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
              딜량내기 전용 명단입니다. 팀 드래프트 참여자·티어와 공유되지 않습니다.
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
            {roster.length === 0 ? (
              <div className="px-6 py-10 text-center space-y-2">
                <Users className="mx-auto h-7 w-7 text-slate-600" />
                <p className="text-xs font-medium text-slate-300">
                  아래에서 게스트 인원을 추가하면 딜량내기 명단에 표시됩니다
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
                          handleUpdateRosterGrade(player.id, nextGrade)
                        }
                      />

                      {isEditing ? (
                        <div className="flex items-center gap-1.5 flex-1 min-w-0">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveEditingPlayer(player);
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
                              if (e.key === 'Enter') saveEditingPlayer(player);
                              if (e.key === 'Escape') setEditingPlayerId(null);
                            }}
                            placeholder="닉네임"
                            className="w-24 rounded border border-slate-700 bg-[#0B0F17] px-2 py-1 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => saveEditingPlayer(player)}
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
                            {(player.percentOffset ?? 0) !== 0 && (
                              <span
                                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold shrink-0 ${
                                  (player.percentOffset ?? 0) > 0
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-rose-500/15 text-rose-300'
                                }`}
                              >
                                {player.percentLocked && (
                                  <Lock className="h-2.5 w-2.5" />
                                )}
                                {(player.percentOffset ?? 0) > 0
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
                              onClick={() => handleDeleteRosterPlayer(player.id)}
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
                                handleToggleRosterPlayerInBoard(player)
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
                                handleSetRosterStatus(player.id, 'waitlist')
                              }
                              className="rounded-md border border-slate-700 px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                            >
                              대기
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleSetRosterStatus(player.id, 'excluded')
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
                        handleUpdateRosterGrade(player.id, nextGrade)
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
                        handleSetRosterStatus(player.id, 'participant')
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
                        handleSetRosterStatus(player.id, 'excluded')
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
                            handleSetRosterStatus(player.id, 'waitlist')
                          }
                          className="rounded border border-slate-700 px-2 py-0.5 text-[11px] font-medium text-amber-300 transition-colors hover:bg-slate-800 whitespace-nowrap"
                        >
                          대기 복귀
                        </button>
                        <button
                          type="button"
                          disabled={isParticipantListFull}
                          onClick={() =>
                            handleSetRosterStatus(player.id, 'participant')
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
                          onClick={() => handleDeleteRosterPlayer(player.id)}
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

      {/* Right Column on desktop / Top on mobile: 딜량내기 계산기 & 실시간 등수 보드 */}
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
                  <strong className="text-slate-200">직접 입력하거나 + / - 5%</strong>
                  로 맞춘 뒤 <strong className="text-amber-300">고정</strong>해 두면 매 판 딜량만 새로 넣어 등수를 계산할 수 있습니다.
                </p>
              </div>

              {participantPlayers.length > 0 && (
                <button
                  type="button"
                  onClick={handleImportParticipants}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20 whitespace-nowrap"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  참여자 전체 넣기
                </button>
              )}
            </div>

            {/* Manual Nickname, Damage & Fixed Balance % Entry Form */}
            <form
              onSubmit={handleManualAddEntry}
              className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_140px_118px_auto] items-end rounded-lg border border-slate-800/80 bg-[#0B0F17]/75 p-3"
            >
              <div>
                <label
                  htmlFor="damage-entry-nick"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  닉네임
                </label>
                <input
                  ref={newNickRef}
                  id="damage-entry-nick"
                  type="text"
                  maxLength={40}
                  value={newNickname}
                  onChange={(e) => setNewNickname(e.target.value)}
                  placeholder="닉네임 또는 이름 입력"
                  className="w-full rounded-lg border border-slate-700/90 bg-[#111827] px-3 py-2 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="damage-entry-val"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  딜량 (선택)
                </label>
                <input
                  id="damage-entry-val"
                  type="text"
                  inputMode="numeric"
                  value={formatDamageInput(newDamage)}
                  onChange={(e) =>
                    setNewDamage(
                      e.target.value.replace(/[^0-9]/g, '').slice(0, 8)
                    )
                  }
                  placeholder="예: 45,200"
                  className="w-full rounded-lg border border-slate-700/90 bg-[#111827] px-3 py-2 font-mono text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 tabular-nums focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="damage-entry-pct"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  밸런스 % (선택)
                </label>
                <div className="relative">
                  <input
                    id="damage-entry-pct"
                    type="text"
                    inputMode="text"
                    maxLength={4}
                    value={newPercentDraft}
                    onChange={(e) =>
                      setNewPercentDraft(sanitizePercentDraft(e.target.value))
                    }
                    placeholder="예: -10, +15"
                    className="w-full rounded-lg border border-slate-700/90 bg-[#111827] pl-3 pr-7 py-2 font-mono text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 tabular-nums focus:border-amber-500 focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-slate-400">
                    %
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={!newNickname.trim()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs sm:text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                추가
              </button>
            </form>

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
                    onClick={handleSortByRank}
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
                  onClick={handleSortByRank}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  <ArrowDownWideNarrow className="h-3.5 w-3.5 text-amber-400" />
                  등수순 정렬
                </button>
                <button
                  type="button"
                  onClick={handleResetDamagesOnly}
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
                    onClick={handleResetUnlockedPercents}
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
                      onClick={handleClearAllEntries}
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
          {entries.length === 0 ? (
            <div className="px-6 py-14 text-center space-y-2.5">
              <Flame className="mx-auto h-9 w-9 text-slate-700" />
              <p className="text-sm font-semibold text-slate-300">
                딜량내기 참가자를 추가해 주세요
              </p>
              <p className="text-xs text-slate-500">
                위에서 닉네임을 직접 입력하거나, 왼쪽 딜량내기 참여자 명단에서{' '}
                <span className="text-amber-300 font-medium">딜량 추가</span> /{' '}
                <span className="text-amber-300 font-medium">
                  참여자 전체 넣기
                </span>
                를 눌러 바로 시작할 수 있습니다.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {entries.map((entry) => {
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

                return (
                  <div
                    key={entry.id}
                    className={`p-3.5 sm:px-5 sm:py-3.5 transition-colors hover:bg-slate-800/20 ${
                      calc.rank === 1 ? 'bg-amber-500/[0.04]' : ''
                    }`}
                  >
                    <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between xl:gap-3">
                      {/* Rank Badge + Editable Nickname + Delete */}
                      <div className="flex items-center gap-2.5 min-w-0 xl:w-[220px] shrink-0">
                        <div
                          className={`flex h-9 w-12 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-extrabold tabular-nums ${getRankBadgeStyle(
                            calc.rank
                          )}`}
                        >
                          {calc.rank !== null ? `${calc.rank}등` : '-'}
                        </div>

                        <div className="min-w-0 flex-1">
                          <input
                            type="text"
                            maxLength={40}
                            value={entry.nickname}
                            onChange={(e) =>
                              handleUpdateEntry(entry.id, {
                                nickname: e.target.value,
                              })
                            }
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
                          onClick={() => handleRemoveEntry(entry.id)}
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
                            value={formatDamageInput(entry.baseDamage)}
                            onChange={(e) =>
                              handleUpdateEntry(entry.id, {
                                baseDamage: e.target.value
                                  .replace(/[^0-9]/g, '')
                                  .slice(0, 8),
                              })
                            }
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
                            disabled={Boolean(entry.percentLocked)}
                            onClick={() => handleAdjustPercent(entry.id, -5)}
                            className="flex-1 sm:flex-none rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-1 font-mono text-xs font-bold text-rose-300 transition-colors hover:bg-rose-500/20 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 whitespace-nowrap"
                          >
                            -5%
                          </button>

                          <div
                            className={`relative flex items-center rounded-md border transition-colors ${
                              entry.percentLocked
                                ? 'border-amber-500/50 bg-[#0B0F17]'
                                : entry.percentOffset > 0
                                ? 'border-emerald-500/40 bg-emerald-500/12'
                                : entry.percentOffset < 0
                                ? 'border-rose-500/40 bg-rose-500/12'
                                : 'border-slate-700/80 bg-slate-900/90'
                            }`}
                          >
                            <input
                              type="text"
                              inputMode="text"
                              maxLength={4}
                              disabled={Boolean(entry.percentLocked)}
                              value={
                                percentDrafts[entry.id] !== undefined
                                  ? percentDrafts[entry.id]
                                  : formatPercentInputDisplay(
                                      entry.percentOffset
                                    )
                              }
                              onFocus={(e) => {
                                if (!entry.percentLocked) {
                                  e.currentTarget.select();
                                }
                              }}
                              onChange={(e) =>
                                handlePercentInputChange(
                                  entry.id,
                                  e.target.value
                                )
                              }
                              onBlur={() => handleCommitPercentDraft(entry.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  handleCommitPercentDraft(entry.id, true);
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
                                entry.percentOffset > 0
                                  ? 'text-emerald-300'
                                  : entry.percentOffset < 0
                                  ? 'text-rose-300'
                                  : 'text-slate-200'
                              }`}
                            />
                            <span
                              className={`pointer-events-none absolute right-1.5 font-mono text-[11px] font-bold ${
                                entry.percentOffset > 0
                                  ? 'text-emerald-300/80'
                                  : entry.percentOffset < 0
                                  ? 'text-rose-300/80'
                                  : 'text-slate-400'
                              }`}
                            >
                              %
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={Boolean(entry.percentLocked)}
                            onClick={() => handleAdjustPercent(entry.id, 5)}
                            className="flex-1 sm:flex-none rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 font-mono text-xs font-bold text-emerald-300 transition-colors hover:bg-emerald-500/20 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 whitespace-nowrap"
                          >
                            +5%
                          </button>

                          <button
                            type="button"
                            onClick={() => handleTogglePercentLock(entry.id)}
                            title={
                              entry.percentLocked
                                ? '고정 해제 (밸런스 % 다시 수정)'
                                : '현재 밸런스 % 고정'
                            }
                            aria-pressed={Boolean(entry.percentLocked)}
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
                            {calc.raw > 0 && entry.percentOffset !== 0 && (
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
                          onClick={() => handleRemoveEntry(entry.id)}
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
      </div>
    </div>
  );
};
