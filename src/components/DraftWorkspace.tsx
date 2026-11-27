import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  Download,
  ExternalLink,
  Gamepad2,
  GripVertical,
  Lock,
  MessageSquare,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Scale,
  Search,
  Shield,
  Trash2,
  Trophy,
  UserMinus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import cabbageDiscordImg from '../assets/images/cabbage_discord_icon_1795663202833.jpg';
import opggDesktopImg from '../assets/images/opgg_desktop_icon_1795663203230.jpg';
import {
  DepositRecord,
  DraftPickMode,
  Grade,
  MatchFormat,
  Player,
  PlayerStats,
  RpsChoice,
  SetResult,
  SharedOverlay,
  SideBet,
  TeamSide,
  WaitingSort,
} from '../types/aram';
import {
  buildDraftSchedule,
  formatPlayerDisplayName,
  formatSideCostPoint,
  formatStakeShortP,
  formatTotalSideCostPoint,
  getAverageGradeLabel,
  getGradeScore,
  getSeriesScore,
  getTeamAverageWinRate,
  parsePlayerInput,
  predictMatchOutcome,
} from '../utils/grades';
import { DraftModeModal } from './DraftModeModal';
import {
  GradeBadge,
  GradeInlineSelect,
  GradePickerButtons,
} from './GradeBadge';
import { RpsFlashGameModal } from './RpsFlashGameModal';
import { SideBetBoard } from './SideBetBoard';

interface DraftWorkspaceProps {
  currentUid: string;
  isAdmin: boolean;
  adminUnlocked: boolean;
  adminMode: boolean;
  isAdminActive: boolean;
  onToggleAdminMode: (next: boolean) => void;
  onRequestAdminUnlock: () => void;
  format: MatchFormat;
  mainStake: string;
  players: Player[];
  participantPlayers: Player[];
  waitlistPlayers: Player[];
  excludedPlayers: Player[];
  onlinePlayerIds: Set<string>;
  team1Players: Player[];
  team2Players: Player[];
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
  statsMap: Map<string, PlayerStats>;
  currentSets: [SetResult, SetResult, SetResult];
  currentMatchRecordedId: string | null;
  matchStarted: boolean;
  depositStatus: Record<string, DepositRecord>;
  activeOverlay: SharedOverlay;
  sideBets: SideBet[];
  onSetFormat: (format: MatchFormat) => void;
  onSetMainStake: (stake: string) => void;
  onAddPlayer: (name: string, nickname: string, grade: Grade) => void;
  onUpdatePlayer: (
    id: string,
    updates: Partial<Pick<Player, 'name' | 'nickname' | 'grade'>>
  ) => void;
  onDeletePlayer: (id: string) => void;
  onAssignToTeam: (playerId: string, team: TeamSide) => void;
  onUnassignPlayer: (playerId: string) => void;
  onMoveToWaitlist: (playerId: string) => void;
  onReturnToParticipants: (playerId: string) => void;
  onExcludeFromWaitlist: (playerId: string) => void;
  onAssignCaptain: (playerId: string, team: TeamSide) => void;
  onClearCaptain: (team: TeamSide) => void;
  onSetDraftMode: (mode: DraftPickMode) => void;
  onConfirmDraftMode: () => void;
  onSubmitRpsChoice: (team: TeamSide, choice: RpsChoice) => void;
  onCancelPendingPick: (playerId: string) => void;
  onConfirmDraftTurn: () => void;
  onSwapTeams: () => void;
  onClearTeams: () => void;
  onStartActiveMatch: () => void;
  onRecordSetWinner: (setIndex: 0 | 1 | 2, winner: TeamSide | null) => void;
  onUpdateDepositStatus: (
    fromPlayerId: string,
    patch: Partial<DepositRecord>
  ) => void;
  onSetActiveOverlay: (overlay: SharedOverlay) => void;
  onAddSideBet: (requesterId: string, cost: string) => void;
  onToggleSideBetAcceptor: (betId: string, playerId: string) => void;
  onToggleSelectSideBetAcceptor: (betId: string, acceptorId: string) => void;
  onDeleteSideBet: (betId: string) => void;
  onStartNextMatch: (keepTeams: boolean) => void;
  onSelectPlayer: (playerId: string) => void;
}

const MAX_PARTICIPANTS = 10;

type DropZone = 'participants' | 'waitlist' | 'team1' | 'team2';

export const DraftWorkspace: React.FC<DraftWorkspaceProps> = ({
  currentUid,
  isAdmin,
  adminUnlocked,
  adminMode,
  isAdminActive,
  onToggleAdminMode,
  onRequestAdminUnlock,
  format,
  mainStake,
  players,
  participantPlayers,
  waitlistPlayers,
  excludedPlayers,
  onlinePlayerIds,
  team1Players,
  team2Players,
  team1CaptainId,
  team2CaptainId,
  draftMode,
  draftModeConfirmed,
  rpsTeam1Choice,
  rpsTeam2Choice,
  rpsLastTieText,
  rpsWinnerTeam,
  draftTurnIndex,
  draftPendingIds,
  statsMap,
  currentSets,
  currentMatchRecordedId,
  matchStarted,
  depositStatus,
  activeOverlay,
  sideBets,
  onSetFormat,
  onSetMainStake,
  onAddPlayer,
  onUpdatePlayer,
  onDeletePlayer,
  onAssignToTeam,
  onUnassignPlayer,
  onMoveToWaitlist,
  onReturnToParticipants,
  onExcludeFromWaitlist,
  onSetDraftMode,
  onConfirmDraftMode,
  onSubmitRpsChoice,
  onCancelPendingPick,
  onConfirmDraftTurn,
  onClearTeams,
  onStartActiveMatch,
  onRecordSetWinner,
  onUpdateDepositStatus,
  onSetActiveOverlay,
  onAddSideBet,
  onToggleSideBetAcceptor,
  onToggleSelectSideBetAcceptor,
  onDeleteSideBet,
  onStartNextMatch,
  onSelectPlayer,
}) => {
  // Guest add state (Normal mode, located below Waitlist)
  const [nameInput, setNameInput] = useState('');
  const [nicknameInput, setNicknameInput] = useState('');
  const [gradeInput, setGradeInput] = useState<Grade>('3');

  const [waitingSort, setWaitingSort] = useState<WaitingSort>('recent');
  const [searchQuery, setSearchQuery] = useState('');
  const [excludedOpen, setExcludedOpen] = useState(false);
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editNickname, setEditNickname] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmFullReset, setConfirmFullReset] = useState(false);
  const [dragState, setDragState] = useState<{
    playerId: string;
    from: DropZone;
  } | null>(null);
  const [dragOverZone, setDragOverZone] = useState<DropZone | null>(null);

  const nameInputRef = useRef<HTMLInputElement>(null);

  const playerById = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players]
  );

  const team1Captain = team1CaptainId ? playerById.get(team1CaptainId) : undefined;
  const team2Captain = team2CaptainId ? playerById.get(team2CaptainId) : undefined;

  const isParticipantListFull = participantPlayers.length >= MAX_PARTICIPANTS;

  // Team captains (or open visitors without login) can pick/drag players for their team
  const canDraftTeam1 =
    Boolean(team1Captain) &&
    (!currentUid ||
      team1Captain!.id === currentUid ||
      Boolean(team1Captain!.isGuest));
  const canDraftTeam2 =
    Boolean(team2Captain) &&
    (!currentUid ||
      team2Captain!.id === currentUid ||
      Boolean(team2Captain!.isGuest));

  // Guests can have their tier adjusted by participants; registered accounts are Admin-only
  const canEditPlayerGrade = (player: Player) =>
    Boolean(player.isGuest) || isAdminActive;

  const handleAddGuestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const { name, nickname } = parsePlayerInput(nameInput, nicknameInput);
    if (!name) return;
    onAddPlayer(name, nickname, gradeInput);
    setNameInput('');
    setNicknameInput('');
    nameInputRef.current?.focus();
  };

  const canEditPlayerIdentity = (player: Player) =>
    player.id === currentUid || player.isGuest;

  const startEditing = (player: Player) => {
    if (!canEditPlayerIdentity(player)) return;
    setEditingPlayerId(player.id);
    setEditName(player.name);
    setEditNickname(player.nickname);
  };

  const saveEditing = (player: Player) => {
    if (!canEditPlayerIdentity(player)) return;
    const parsed = parsePlayerInput(editName, editNickname);
    if (parsed.name) {
      onUpdatePlayer(player.id, {
        name: parsed.name,
        nickname: parsed.nickname,
      });
    }
    setEditingPlayerId(null);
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

    if (waitingSort === 'grade') {
      list.sort((a, b) => getGradeScore(b.grade) - getGradeScore(a.grade));
    } else if (waitingSort === 'winrate') {
      list.sort((a, b) => {
        const sa = statsMap.get(a.id);
        const sb = statsMap.get(b.id);
        const rateDiff = (sb?.seriesWinRate ?? 0) - (sa?.seriesWinRate ?? 0);
        if (rateDiff !== 0) return rateDiff;
        return (sb?.totalSeries ?? 0) - (sa?.totalSeries ?? 0);
      });
    }
    return list;
  }, [participantPlayers, searchQuery, waitingSort, statsMap]);

  const team1Full = team1Players.length >= format;
  const team2Full = team2Players.length >= format;
  const team1Summary = getAverageGradeLabel(team1Players);
  const team2Summary = getAverageGradeLabel(team2Players);
  const team1AvgWinRate = getTeamAverageWinRate(team1Players, statsMap);
  const team2AvgWinRate = getTeamAverageWinRate(team2Players, statsMap);

  const { team1Wins, team2Wins, seriesWinner } = getSeriesScore(currentSets);
  const isMatchFinished = seriesWinner !== null;
  const formattedMainStakeShort = formatStakeShortP(mainStake);

  const isInActiveMatch = useMemo(
    () =>
      Boolean(currentUid) &&
      (team1Players.some((p) => p.id === currentUid) ||
        team2Players.some((p) => p.id === currentUid)),
    [team1Players, team2Players, currentUid]
  );
  const canControlMatch = !currentUid || isInActiveMatch || isAdminActive;
  const bothTeamsReady =
    team1Players.length === format &&
    team2Players.length === format &&
    draftPendingIds.length === 0;
  const isMatchActive = matchStarted || currentSets.some((s) => s !== null);
  const is2to0Series =
    (currentSets[0] === 1 && currentSets[1] === 1) ||
    (currentSets[0] === 2 && currentSets[1] === 2);
  const activeSetStepIndex: 0 | 1 | 2 | null =
    !isMatchActive || isMatchFinished
      ? null
      : currentSets[0] === null
      ? 0
      : currentSets[1] === null
      ? 1
      : !is2to0Series && currentSets[2] === null
      ? 2
      : null;

  const bothCaptainsAssigned = Boolean(team1Captain && team2Captain);
  const isDraftLocked =
    !isMatchFinished &&
    (rpsWinnerTeam !== 0 ||
      draftTurnIndex > 0 ||
      draftPendingIds.length > 0 ||
      team1Players.length > 1 ||
      team2Players.length > 1);
  const uiDraftLocked = isDraftLocked && !isAdminActive;

  const hasResettableState =
    team1Players.length > 0 ||
    team2Players.length > 0 ||
    Boolean(team1CaptainId) ||
    Boolean(team2CaptainId) ||
    rpsWinnerTeam !== 0 ||
    draftModeConfirmed ||
    matchStarted ||
    currentSets.some(Boolean);

  useEffect(() => {
    if (!hasResettableState) {
      setConfirmFullReset(false);
    }
  }, [hasResettableState]);

  const draftSchedule = useMemo(() => {
    if (rpsWinnerTeam === 0) return [];
    return buildDraftSchedule(format, rpsWinnerTeam, draftMode);
  }, [format, rpsWinnerTeam, draftMode]);

  const currentDraftTurn =
    rpsWinnerTeam !== 0 ? (draftSchedule[draftTurnIndex] ?? null) : null;
  const currentTurnCanPickMore =
    Boolean(currentDraftTurn) &&
    draftPendingIds.length < (currentDraftTurn?.count ?? 0);

  const canPickTeam1Now =
    !isMatchFinished &&
    bothCaptainsAssigned &&
    canDraftTeam1 &&
    !team1Full &&
    rpsWinnerTeam !== 0 &&
    currentDraftTurn?.team === 1 &&
    currentTurnCanPickMore;

  const canPickTeam2Now =
    !isMatchFinished &&
    bothCaptainsAssigned &&
    canDraftTeam2 &&
    !team2Full &&
    rpsWinnerTeam !== 0 &&
    currentDraftTurn?.team === 2 &&
    currentTurnCanPickMore;

  const canAdminAssignTeam1 = isAdminActive && !team1Full;
  const canAdminAssignTeam2 = isAdminActive && !team2Full;

  const currentTurnReadyToConfirm =
    Boolean(currentDraftTurn) &&
    (isAdminActive ||
      draftPendingIds.length >= (currentDraftTurn?.count ?? 0) ||
      (draftPendingIds.length > 0 && participantPlayers.length === 0));

  const currentTurnCaptainAuthorized =
    isAdminActive ||
    (currentDraftTurn?.team === 1
      ? canDraftTeam1
      : currentDraftTurn?.team === 2
      ? canDraftTeam2
      : false);

  const isModeSelectPending =
    bothCaptainsAssigned && !draftModeConfirmed && rpsWinnerTeam === 0;
  const isRpsPending =
    bothCaptainsAssigned && draftModeConfirmed && rpsWinnerTeam === 0;

  // Only draft mode & RPS overlays are synced in real time; closing an overlay or viewing victory screen stays local per user
  const [localDismissedOverlay, setLocalDismissedOverlay] =
    useState<SharedOverlay>('');
  useEffect(() => {
    if (activeOverlay !== localDismissedOverlay) {
      setLocalDismissedOverlay('');
    }
  }, [activeOverlay, localDismissedOverlay]);

  const modeModalOpen =
    activeOverlay === 'mode' &&
    localDismissedOverlay !== 'mode' &&
    isModeSelectPending;
  const rpsModalOpen =
    activeOverlay === 'rps' &&
    localDismissedOverlay !== 'rps' &&
    bothCaptainsAssigned &&
    draftModeConfirmed;
  const [victoryModalOpen, setVictoryModalOpen] = useState(false);

  const handleOpenSharedOverlay = (target: 'mode' | 'rps') => {
    setLocalDismissedOverlay('');
    if (activeOverlay !== target) {
      onSetActiveOverlay(target);
    }
  };

  useEffect(() => {
    if (seriesWinner === null) {
      setVictoryModalOpen(false);
    }
  }, [seriesWinner]);

  const canPlaceTopCaptainTeam1 =
    !uiDraftLocked && !isMatchFinished && team1Players.length === 0;
  const canPlaceTopCaptainTeam2 =
    !uiDraftLocked && !isMatchFinished && team2Players.length === 0;

  const canDropToZone = (from: DropZone, to: DropZone): boolean => {
    if (from === to) return false;
    // Waitlist players can NEVER move straight into Team 1 or Team 2 — must move to 참여자 명단 first
    if (from === 'waitlist' && (to === 'team1' || to === 'team2')) return false;
    // Hard cap: 참여자 명단 holds at most 10 people when entering from waitlist
    if (from === 'waitlist' && to === 'participants' && isParticipantListFull) {
      return false;
    }

    if (isAdminActive) {
      if (to === 'team1') return !team1Full;
      if (to === 'team2') return !team2Full;
      return true;
    }

    if (from === 'participants' && to === 'team1') {
      return canPlaceTopCaptainTeam1 || canPickTeam1Now;
    }
    if (from === 'participants' && to === 'team2') {
      return canPlaceTopCaptainTeam2 || canPickTeam2Now;
    }
    if (from === 'team1' || from === 'team2') {
      if (to !== 'participants') return false;
      if (isMatchFinished) return true;
      const isCaptainBeforeDraft =
        !uiDraftLocked &&
        Boolean(
          dragState &&
            (dragState.playerId === team1CaptainId ||
              dragState.playerId === team2CaptainId)
        );
      if (isCaptainBeforeDraft) return true;
      // Only pending (unconfirmed) picks can be dragged back out by current captain
      const fromTeam: TeamSide = from === 'team1' ? 1 : 2;
      const canUndo =
        (fromTeam === 1 ? canDraftTeam1 : canDraftTeam2) &&
        Boolean(dragState && draftPendingIds.includes(dragState.playerId));
      return canUndo;
    }
    // participants <-> waitlist
    return true;
  };

  const handleRowDragStart = (
    e: React.DragEvent,
    playerId: string,
    from: DropZone
  ) => {
    setDragState({ playerId, from });
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData(
      'application/json',
      JSON.stringify({ playerId, from })
    );
  };

  const handleRowDragEnd = () => {
    setDragState(null);
    setDragOverZone(null);
  };

  const handleZoneDragOver = (e: React.DragEvent, zone: DropZone) => {
    if (!dragState) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = canDropToZone(dragState.from, zone)
      ? 'move'
      : 'none';
    if (dragOverZone !== zone) {
      setDragOverZone(zone);
    }
  };

  const handleZoneDragLeave = (e: React.DragEvent, zone: DropZone) => {
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    if (dragOverZone === zone) {
      setDragOverZone(null);
    }
  };

  const handleZoneDrop = (e: React.DragEvent, targetZone: DropZone) => {
    e.preventDefault();
    let payload = dragState;
    if (!payload) {
      try {
        const raw = e.dataTransfer.getData('application/json');
        if (raw) {
          payload = JSON.parse(raw) as { playerId: string; from: DropZone };
        }
      } catch {
        payload = null;
      }
    }
    setDragState(null);
    setDragOverZone(null);
    if (!payload || !canDropToZone(payload.from, targetZone)) return;

    if (targetZone === 'team1') {
      onAssignToTeam(payload.playerId, 1);
    } else if (targetZone === 'team2') {
      onAssignToTeam(payload.playerId, 2);
    } else if (targetZone === 'waitlist') {
      onMoveToWaitlist(payload.playerId);
    } else if (targetZone === 'participants') {
      if (
        (payload.from === 'team1' || payload.from === 'team2') &&
        draftPendingIds.includes(payload.playerId)
      ) {
        onCancelPendingPick(payload.playerId);
      } else {
        onReturnToParticipants(payload.playerId);
      }
    }
  };

  const getZoneHighlightClass = (zone: DropZone, validClass: string) => {
    if (!dragState || dragOverZone !== zone) return '';
    return canDropToZone(dragState.from, zone)
      ? validClass
      : 'ring-2 ring-rose-500/50';
  };

  const formatWinRateText = (playerId: string) => {
    const st = statsMap.get(playerId);
    if (!st || st.totalSeries === 0) return '0전';
    return `승률 ${st.seriesWinRate.toFixed(0)}% · ${st.seriesWins}승 ${st.seriesLosses}패`;
  };

  const renderPresenceIndicator = (player: Player) => {
    if (player.isGuest) return null;
    const isOnline = onlinePlayerIds.has(player.id);
    return (
      <span
        title={isOnline ? '로그인중 (사이트 접속중)' : '로그아웃 (미접속)'}
        aria-label={isOnline ? '로그인중' : '로그아웃'}
        className={`inline-block h-2 w-2 rounded-full shrink-0 ${
          isOnline
            ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.85)]'
            : 'bg-slate-600 ring-1 ring-slate-500/50'
        }`}
      />
    );
  };

  const renderTeamRosterCard = (
    side: TeamSide,
    roster: Player[],
    summary: ReturnType<typeof getAverageGradeLabel>,
    avgWinRateInfo: { avgWinRate: number | null; playedCount: number }
  ) => {
    const isTeam1 = side === 1;
    const dropZone: DropZone = isTeam1 ? 'team1' : 'team2';
    const canDraftThisTeam = isTeam1 ? canDraftTeam1 : canDraftTeam2;
    const accentText = isTeam1 ? 'text-sky-400' : 'text-rose-400';
    const captainTextColor = isTeam1 ? 'text-sky-300' : 'text-rose-300';
    const headerBorder = isTeam1 ? 'border-sky-500/25' : 'border-rose-500/25';
    const slotCount = Math.max(0, format - roster.length);
    const captainId = isTeam1 ? team1CaptainId : team2CaptainId;
    const captainPlayer = isTeam1 ? team1Captain : team2Captain;

    const avgWinRateLabel =
      avgWinRateInfo.avgWinRate !== null
        ? `${avgWinRateInfo.avgWinRate.toFixed(0)}%`
        : '-';

    return (
      <section
        onDragOver={(e) => handleZoneDragOver(e, dropZone)}
        onDragLeave={(e) => handleZoneDragLeave(e, dropZone)}
        onDrop={(e) => handleZoneDrop(e, dropZone)}
        className={`rounded-xl border bg-[#111827] ${headerBorder} flex flex-col transition-shadow ${getZoneHighlightClass(
          dropZone,
          isTeam1 ? 'ring-2 ring-sky-400/75' : 'ring-2 ring-rose-400/75'
        )}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-3.5">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className={`text-base sm:text-lg font-bold tracking-tight ${accentText}`}>
              {isTeam1 ? '1팀 (블루)' : '2팀 (레드)'}
            </h3>
            <span className="font-mono text-xs sm:text-[13px] font-semibold text-slate-400 tabular-nums whitespace-nowrap">
              {roster.length}/{format}명
            </span>
          </div>
          <div className="text-xs sm:text-[13px] font-semibold text-slate-200 font-mono tabular-nums whitespace-nowrap">
            평균 {summary.approxGrade} · 평균 승률 {avgWinRateLabel}
          </div>
        </div>

        {/* Captain Bar (shown only when captain is assigned, no clear button) */}
        {captainPlayer && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/60 bg-[#0B0F17]/60 px-4 py-2 text-xs">
            <div className="flex items-center gap-1.5 min-w-0">
              <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span className={`truncate font-semibold ${captainTextColor}`}>
                {side}팀장:{' '}
                {formatPlayerDisplayName(
                  captainPlayer.name,
                  captainPlayer.nickname
                )}
              </span>
            </div>

            {uiDraftLocked && (
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 shrink-0">
                <Lock className="h-3 w-3" />
                3세트 종료 전 고정
              </span>
            )}
          </div>
        )}

        <div className="divide-y divide-slate-800/60 p-2 flex-1">
          {roster.map((player) => {
            const st = statsMap.get(player.id);
            const isEditing = editingPlayerId === player.id;
            const canEditThis = canEditPlayerIdentity(player);
            const isSelf = player.id === currentUid;
            const isCaptain = player.id === captainId;
            const isPendingPick = draftPendingIds.includes(player.id);
            const canUnassignCaptain = isCaptain && !uiDraftLocked;
            const canDragRow =
              !isEditing &&
              (canUnassignCaptain ||
                (isPendingPick && (canDraftThisTeam || isAdminActive)) ||
                isMatchFinished ||
                isAdminActive);

            return (
              <div
                key={player.id}
                draggable={canDragRow}
                onDragStart={(e) => handleRowDragStart(e, player.id, dropZone)}
                onDragEnd={handleRowDragEnd}
                className={`flex items-center justify-between gap-2 rounded-lg px-2 sm:px-3 py-2.5 sm:py-3 transition-colors hover:bg-slate-800/35 ${
                  canDragRow ? 'cursor-grab active:cursor-grabbing' : ''
                }`}
              >
                <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
                  {canDragRow && (
                    <span
                      title="드래그하여 선택 취소"
                      className="text-slate-600 hover:text-slate-400 shrink-0"
                    >
                      <GripVertical className="h-3.5 w-3.5" />
                    </span>
                  )}
                  {canEditPlayerGrade(player) ? (
                    <GradeInlineSelect
                      value={player.grade}
                      onChange={(nextGrade) =>
                        onUpdatePlayer(player.id, { grade: nextGrade })
                      }
                    />
                  ) : (
                    <GradeBadge grade={player.grade} />
                  )}
                  {isEditing ? (
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveEditing(player);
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
                          if (e.key === 'Enter') saveEditing(player);
                          if (e.key === 'Escape') setEditingPlayerId(null);
                        }}
                        placeholder="닉네임"
                        className="w-24 rounded border border-slate-700 bg-[#0B0F17] px-2 py-1 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => saveEditing(player)}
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
                        {isCaptain && (
                          <span
                            title={`${side}팀 팀장`}
                            className="inline-flex shrink-0"
                          >
                            <Crown className="h-3.5 w-3.5 text-amber-400" />
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectPlayer(player.id)}
                          className="truncate text-left text-sm sm:text-[15px] font-semibold text-slate-100 transition-colors hover:text-amber-300 hover:underline underline-offset-2"
                          title="클릭하여 오늘의 승률 및 누적 승률 보기"
                        >
                          {formatPlayerDisplayName(player.name, player.nickname)}
                        </button>
                        {renderPresenceIndicator(player)}
                        {isCaptain && (
                          <span
                            className={`text-xs font-bold shrink-0 ${captainTextColor}`}
                          >
                            {side}팀장
                          </span>
                        )}
                        {isPendingPick && (
                          <span className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 shrink-0">
                            확인 전
                          </span>
                        )}
                        {isSelf && (
                          <span className="text-[11px] font-medium text-sky-300 shrink-0">
                            나
                          </span>
                        )}
                        {canEditThis && (
                          <button
                            type="button"
                            onClick={() => startEditing(player)}
                            className="rounded p-1 text-slate-500 transition-colors hover:bg-slate-800 hover:text-slate-200 shrink-0"
                            title="이름/닉네임 수정"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
                        {st && st.totalSeries > 0
                          ? `승률 ${st.seriesWinRate.toFixed(0)}% (${st.seriesWins}승 ${st.seriesLosses}패)`
                          : '기록 없음 (0전)'}
                      </p>
                    </div>
                  )}
                </div>

                {!isEditing && (
                  <div className="flex items-center gap-1 shrink-0">
                    {isPendingPick && (canDraftThisTeam || isAdminActive) && (
                      <button
                        type="button"
                        onClick={() => onCancelPendingPick(player.id)}
                        className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-300 transition-colors hover:bg-amber-500/20 whitespace-nowrap shrink-0"
                        title="확인 버튼을 누르기 전까지 선택 취소 가능"
                      >
                        선택 취소
                      </button>
                    )}
                    {!isPendingPick &&
                      (canUnassignCaptain || isMatchFinished || isAdminActive) && (
                      <button
                        type="button"
                        onClick={() => onUnassignPlayer(player.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 px-2 py-1 text-xs text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100 whitespace-nowrap shrink-0"
                        title="참여자 명단으로 되돌리기"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        <span>제외</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {Array.from({ length: slotCount }).map((_, idx) => {
            const slotNumber = roster.length + idx + 1;
            return (
              <div
                key={`empty-${side}-${idx}`}
                className="flex items-center justify-between gap-2 px-3 py-3 text-xs text-slate-500"
              >
                <span>
                  {isTeam1 ? '1팀' : '2팀'} 빈 자리 {slotNumber}
                </span>
                <span className="text-[11px] text-slate-600">
                  {!bothCaptainsAssigned
                    ? '팀 구성 대기'
                    : rpsWinnerTeam === 0
                    ? '가위바위보 대기'
                    : currentDraftTurn?.team === side
                    ? `${side}팀장 선택 차례`
                    : '상대 팀장 선택 대기'}
                </span>
              </div>
            );
          })}
        </div>

        {/* Per-Team Draft Turn & Confirm Bar (1팀은 1팀 아래, 2팀은 2팀 아래) */}
        {rpsWinnerTeam !== 0 && currentDraftTurn && (() => {
          const isThisTeamTurn = currentDraftTurn.team === side;
          return (
            <div
              className={`border-t px-4 py-3 transition-colors ${
                isThisTeamTurn
                  ? isTeam1
                    ? 'border-sky-500/35 bg-sky-500/10'
                    : 'border-rose-500/35 bg-rose-500/10'
                  : 'border-slate-800/80 bg-[#0B0F17]/60'
              }`}
            >
              {isThisTeamTurn ? (
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0 space-y-0.5">
                    <p
                      className={`flex items-center gap-1.5 text-xs sm:text-sm font-extrabold ${
                        isTeam1 ? 'text-sky-300' : 'text-rose-300'
                      }`}
                    >
                      <Crown className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">{side}팀 뽑는 차례</span>
                      <span className="font-mono text-xs font-bold text-slate-200 tabular-nums shrink-0">
                        {draftPendingIds.length}/{currentDraftTurn.count}명
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-400">
                      참여자 명단에서 선택 후 확인을 눌러주세요
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={
                      !currentTurnCaptainAuthorized || !currentTurnReadyToConfirm
                    }
                    onClick={onConfirmDraftTurn}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-slate-950 shadow-md shadow-amber-500/15 transition-all hover:bg-amber-400 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-35 whitespace-nowrap shrink-0"
                  >
                    <Check className="h-4 w-4 stroke-[3]" />
                    확인 ({draftPendingIds.length}/{currentDraftTurn.count})
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 py-1 text-xs text-slate-500">
                  <span className="font-medium">
                    현재 {currentDraftTurn.team}팀 뽑는 차례
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    대기 중
                  </span>
                </div>
              )}
            </div>
          );
        })()}
      </section>
    );
  };

  return (
    <div className="space-y-6">
      {/* Workspace Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800/90 bg-[#111827] px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-4">
          <div
            className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B0F17] p-1"
            role="group"
            aria-label="팀 인원 규모 선택"
          >
            {([3, 4, 5] as MatchFormat[]).map((fmt) => {
              const active = format === fmt;
              return (
                <button
                  key={fmt}
                  type="button"
                  disabled={uiDraftLocked}
                  onClick={() => onSetFormat(fmt)}
                  className={`rounded-md px-3.5 py-1.5 font-mono text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-50 ${
                    active
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                  title={
                    uiDraftLocked
                      ? '3세트 종료 전까지 인원 규모를 바꿀 수 없습니다'
                      : `${fmt}:${fmt} 내전`
                  }
                >
                  {fmt}:{fmt}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] sm:text-xs text-slate-400 font-mono tabular-nums">
            <span>등록 {players.length}명</span>
            <span aria-hidden="true">·</span>
            <span>참여 {participantPlayers.length}명</span>
            <span aria-hidden="true">·</span>
            <span>대기 {waitlistPlayers.length}명</span>
            {excludedPlayers.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-500">
                  제외 {excludedPlayers.length}명
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="text-sky-400">
              1팀 {team1Players.length}/{format}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-rose-400">
              2팀 {team2Players.length}/{format}
            </span>
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-sans text-slate-400">
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <span className="inline-block h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.85)]" />
                로그인중
              </span>
              <span className="inline-flex items-center gap-1 text-slate-500">
                <span className="inline-block h-2 w-2 rounded-full bg-slate-600 ring-1 ring-slate-500/50" />
                로그아웃
              </span>
            </span>
          </div>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!adminUnlocked) {
                  onRequestAdminUnlock();
                } else {
                  onToggleAdminMode(!adminMode);
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isAdminActive
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
              title="관리자 모드에서는 모든 팀 배정·수정·잠금 해제·계정/기록 삭제를 자유롭게 할 수 있습니다"
            >
              <Shield className="h-3.5 w-3.5" />
              {isAdminActive
                ? '관리자 모드 ON'
                : adminUnlocked
                ? '관리자 모드 OFF'
                : '관리자 모드 잠금'}
            </button>
          </div>
        )}
      </div>

      {/* Full-Width Centered BO3 Main Game Scoreboard */}
      <section className="rounded-xl border border-slate-800/90 bg-[#111827] p-3.5 sm:p-5 space-y-3 sm:space-y-4">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 sm:gap-4 border-b border-slate-800/80 pb-3 sm:pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2">
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-100">
                3판 2선승 메인 게임
              </h2>
              <div className="inline-flex items-center gap-1.5 sm:gap-2 rounded-md border border-amber-500/40 bg-amber-500/12 px-2.5 sm:px-3 py-0.5 sm:py-1">
                <span className="text-[11px] sm:text-sm font-semibold text-amber-200/90">
                  포인트
                </span>
                <span className="font-mono text-xs sm:text-base font-extrabold text-amber-300 tabular-nums whitespace-nowrap">
                  {formattedMainStakeShort || '미설정'}
                </span>
              </div>
            </div>
            <p className="hidden sm:block text-xs text-slate-400">
              1팀·2팀 구성 완료 후 경기 시작을 누르면 아래에서 게임 참여자가 1·2·3세트 승패를 차례대로 기록·수정할 수 있습니다. 2승 달성 시 전적·승률 및 사이드 게임 승패가 자동 반영됩니다.
            </p>
          </div>

          {/* Enlarged BO3 Score */}
          <div className="flex w-full sm:w-auto items-center justify-center gap-4 sm:gap-5 rounded-xl border border-slate-700/80 bg-[#0B0F17] px-4 sm:px-7 py-2.5 sm:py-3">
            <span className="text-sm sm:text-lg font-extrabold text-sky-400">
              1팀
            </span>
            <span className="font-mono text-4xl sm:text-6xl font-black text-sky-300 tabular-nums leading-none">
              {team1Wins}
            </span>
            <span className="font-mono text-2xl sm:text-4xl font-bold text-slate-500 leading-none">
              :
            </span>
            <span className="font-mono text-4xl sm:text-6xl font-black text-rose-300 tabular-nums leading-none">
              {team2Wins}
            </span>
            <span className="text-sm sm:text-lg font-extrabold text-rose-400">
              2팀
            </span>
          </div>
        </div>

        {/* Main Game Point Input Row */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 sm:gap-3 rounded-lg border border-slate-800/80 bg-[#0B0F17]/70 px-3 sm:px-4 py-2 sm:py-2.5">
          <div className="flex items-center gap-2">
            <label
              htmlFor="main-stake-input"
              className="text-xs font-medium text-slate-300 whitespace-nowrap"
            >
              메인 Point
            </label>
            <div className="relative flex-1 sm:flex-none">
              <input
                id="main-stake-input"
                type="text"
                inputMode="decimal"
                maxLength={50}
                value={mainStake}
                onChange={(e) => onSetMainStake(e.target.value)}
                placeholder="예: 1, 3, 5, 10"
                className="w-full sm:w-36 rounded-md border border-slate-700 bg-[#111827] py-1.5 sm:py-1 pl-2.5 pr-12 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-amber-300">
                Point
              </span>
            </div>
            {mainStake && (
              <button
                type="button"
                onClick={() => onSetMainStake('')}
                className="rounded px-1.5 py-1 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-slate-200 shrink-0"
              >
                지우기
              </button>
            )}
          </div>

          <div className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap sm:items-center">
            {[
              ['1', '1 P'],
              ['3', '3 P'],
              ['5', '5 P'],
              ['10', '10 P'],
            ].map(([val, shortLabel]) => {
              const active = mainStake.replace(/,/g, '').trim() === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => onSetMainStake(val)}
                  className={`rounded-md border px-2 sm:px-3 py-1.5 sm:py-1 font-mono text-xs transition-colors whitespace-nowrap ${
                    active
                      ? 'border-amber-500/60 bg-amber-500/15 text-amber-300 font-semibold'
                      : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <span className="sm:hidden">{shortLabel}</span>
                  <span className="hidden sm:inline">{val} Point</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 1·2·3세트 승리 팀 현황 (승부 예측 위) */}
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
          {([0, 1, 2] as Array<0 | 1 | 2>).map((idx) => {
            const winner = currentSets[idx];
            const set3Closed = idx === 2 && is2to0Series;
            const isCurrentStep = activeSetStepIndex === idx;

            return (
              <div
                key={idx}
                className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-1 rounded-lg border px-2.5 sm:px-3.5 py-2 sm:py-2.5 transition-colors ${
                  winner === 1
                    ? 'border-sky-500/45 bg-sky-500/12'
                    : winner === 2
                    ? 'border-rose-500/45 bg-rose-500/12'
                    : isCurrentStep
                    ? 'border-amber-500/45 bg-amber-500/8'
                    : 'border-slate-800 bg-[#0B0F17]/75'
                }`}
              >
                <span className="font-mono text-[11px] sm:text-xs font-bold text-slate-300 whitespace-nowrap">
                  {idx + 1}세트
                </span>
                <span
                  className={`text-xs sm:text-sm font-extrabold whitespace-nowrap ${
                    winner === 1
                      ? 'text-sky-300'
                      : winner === 2
                      ? 'text-rose-300'
                      : set3Closed
                      ? 'text-slate-500'
                      : isCurrentStep
                      ? 'text-amber-300'
                      : 'text-slate-500'
                  }`}
                >
                  {set3Closed
                    ? '2:0 종료'
                    : winner === 1
                    ? '1팀 승리'
                    : winner === 2
                    ? '2팀 승리'
                    : isCurrentStep
                    ? '진행 중'
                    : '미진행'}
                </span>
              </div>
            );
          })}
        </div>

        {/* Match Prediction (승부 예측) */}
        {(() => {
          const prediction = predictMatchOutcome(
            team1Players,
            team2Players,
            statsMap
          );
          if (!prediction) {
            return (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#0B0F17]/60 px-4 py-2.5 text-xs text-slate-400">
                <span className="font-semibold text-slate-300">승부 예측</span>
                <span>
                  1팀과 2팀에 인원이 배정되면 평균 등급과 승률을 바탕으로 승부 예측이 표시됩니다.
                </span>
              </div>
            );
          }

          return (
            <div className="rounded-lg border border-slate-800/90 bg-[#0B0F17]/80 px-4 py-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                    승부 예측
                  </span>
                  <span
                    className={`text-xs sm:text-sm font-bold ${
                      prediction.favoredTeam === 1
                        ? 'text-sky-300'
                        : prediction.favoredTeam === 2
                        ? 'text-rose-300'
                        : 'text-amber-200'
                    }`}
                  >
                    {prediction.verdictLabel}
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-300">
                    ({prediction.expectedScore})
                  </span>
                </div>
                <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                  {prediction.reasonText}
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between font-mono text-xs font-bold tabular-nums">
                  <span className="text-sky-400">
                    1팀 {prediction.team1Prob}%
                  </span>
                  <span className="text-rose-400">
                    {prediction.team2Prob}% 2팀
                  </span>
                </div>
                <div className="relative flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-sky-500 transition-all duration-300"
                    style={{ width: `${prediction.team1Prob}%` }}
                  />
                  <div
                    className="h-full bg-rose-500 transition-all duration-300"
                    style={{ width: `${prediction.team2Prob}%` }}
                  />
                  <div
                    className="pointer-events-none absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-slate-950/70"
                    aria-hidden="true"
                  />
                </div>
              </div>
            </div>
          );
        })()}

        {/* Series Result Banner */}
        {seriesWinner !== null && (
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 ${
              seriesWinner === 1
                ? 'border-sky-500/40 bg-sky-500/10'
                : 'border-rose-500/40 bg-rose-500/10'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Trophy
                className={`h-4 w-4 shrink-0 ${
                  seriesWinner === 1 ? 'text-sky-400' : 'text-rose-400'
                }`}
              />
              <div>
                <p className="text-sm font-semibold text-slate-100">
                  {seriesWinner}팀 {team1Wins}:{team2Wins} 최종 승리
                </p>
                <p className="text-xs text-slate-300">
                  {currentMatchRecordedId
                    ? '전적 기록·승률 및 사이드 게임 승패가 자동 저장되었습니다.'
                    : '시리즈 종료'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setVictoryModalOpen(true)}
                className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/25 whitespace-nowrap shrink-0"
              >
                승리 화면 보기
              </button>
              <button
                type="button"
                onClick={() => onStartNextMatch(true)}
                className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-white whitespace-nowrap shrink-0"
              >
                같은 팀으로 리매치
              </button>
              <button
                type="button"
                onClick={() => onStartNextMatch(false)}
                className="rounded-lg border border-slate-600 bg-[#0B0F17] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                팀 비우고 새 매치
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Below Main Game:
          Desktop (lg): Left col = 참여자/대기자/게스트/바로가기 (col 1, row-span-2), Right col = 1·2팀+세트/입금 (col 2, row 1) + 사이드 배팅 (col 2, row 2)
          Mobile (<lg):
            - 세트 진행 전/중: order-1 = 1·2팀+세트 -> order-2 = 참여자/대기자/게스트 -> order-3 = 사이드 배팅
            - 세트 종료 후: order-1 = 1·2팀+세트+입금체크 -> order-2 = 사이드 배팅(수락표) -> order-3 = 참여자/대기자/게스트 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(300px,360px)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] items-start">
        {/* Left Column on desktop / Mobile order switches below SideBetBoard once sets finish */}
        <div
          className={`space-y-5 min-w-0 lg:order-none lg:col-start-1 lg:row-start-1 lg:row-span-2 ${
            seriesWinner !== null ? 'order-3' : 'order-2'
          }`}
        >
          {/* Participant Pool Card (참여자 명단) */}
          <section
            onDragOver={(e) => handleZoneDragOver(e, 'participants')}
            onDragLeave={(e) => handleZoneDragLeave(e, 'participants')}
            onDrop={(e) => handleZoneDrop(e, 'participants')}
            className={`rounded-xl border border-slate-800/90 bg-[#111827] flex flex-col transition-shadow ${getZoneHighlightClass(
              'participants',
              'ring-2 ring-emerald-400/70'
            )}`}
          >
            <div className="border-b border-slate-800/80 px-4 py-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h2 className="text-sm sm:text-base font-semibold text-slate-100 whitespace-nowrap">
                    참여자 명단
                  </h2>
                  <span
                    className={`font-mono text-xs tabular-nums whitespace-nowrap ${
                      isParticipantListFull
                        ? 'font-semibold text-amber-300'
                        : 'text-slate-400'
                    }`}
                  >
                    {participantPlayers.length}/{MAX_PARTICIPANTS}명
                  </span>
                  {isParticipantListFull && (
                    <span className="rounded border border-amber-500/40 bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 whitespace-nowrap">
                      정원 마감
                    </span>
                  )}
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
                      ['winrate', '승률순'],
                    ] as Array<[WaitingSort, string]>
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setWaitingSort(key)}
                      className={`rounded px-1.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                        waitingSort === key
                          ? 'bg-slate-800 text-slate-100'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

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
              {players.length === 0 ? (
                <div className="px-6 py-12 text-center space-y-2">
                  <Users className="mx-auto h-8 w-8 text-slate-600" />
                  <p className="text-sm font-medium text-slate-300">
                    아래에서 게스트를 추가하거나 로그인하면 이곳에 표시됩니다
                  </p>
                </div>
              ) : participantPlayers.length === 0 ? (
                <div className="px-6 py-8 text-center text-xs text-slate-400">
                  현재 미배정 참여자가 없습니다. (1·2팀 배정 완료 또는 대기자 명단 이동)
                </div>
              ) : filteredParticipants.length === 0 ? (
                <div className="px-6 py-8 text-center text-xs text-slate-400">
                  검색 결과가 없습니다.
                </div>
              ) : (
                filteredParticipants.map((player) => {
                  const isEditing = editingPlayerId === player.id;
                  const isDeleting = confirmDeleteId === player.id;
                  const canEditThis = canEditPlayerIdentity(player);
                  const isSelf = player.id === currentUid;

                  return (
                    <div
                      key={player.id}
                      draggable={!isEditing}
                      onDragStart={(e) =>
                        handleRowDragStart(e, player.id, 'participants')
                      }
                      onDragEnd={handleRowDragEnd}
                      className={`flex flex-col gap-2 px-3.5 py-2.5 transition-colors hover:bg-slate-800/30 ${
                        !isEditing ? 'cursor-grab active:cursor-grabbing' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {!isEditing && (
                          <span
                            title="드래그하여 대기자 명단·팀으로 이동"
                            className="text-slate-600 hover:text-slate-400 shrink-0"
                          >
                            <GripVertical className="h-3.5 w-3.5" />
                          </span>
                        )}
                        {canEditPlayerGrade(player) ? (
                          <GradeInlineSelect
                            value={player.grade}
                            onChange={(nextGrade) =>
                              onUpdatePlayer(player.id, { grade: nextGrade })
                            }
                          />
                        ) : (
                          <GradeBadge grade={player.grade} />
                        )}

                        {isEditing ? (
                          <div className="flex items-center gap-1.5 flex-1 min-w-0">
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveEditing(player);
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
                                if (e.key === 'Enter') saveEditing(player);
                                if (e.key === 'Escape') setEditingPlayerId(null);
                              }}
                              placeholder="닉네임"
                              className="w-24 rounded border border-slate-700 bg-[#0B0F17] px-2 py-1 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => saveEditing(player)}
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
                              <button
                                type="button"
                                onClick={() => onSelectPlayer(player.id)}
                                className="truncate text-left text-sm font-medium text-slate-100 transition-colors hover:text-amber-300 hover:underline underline-offset-2"
                                title="클릭하여 오늘의 승률 및 누적 승률 보기"
                              >
                                {formatPlayerDisplayName(
                                  player.name,
                                  player.nickname
                                )}
                              </button>
                              {renderPresenceIndicator(player)}
                              {isSelf && (
                                <span className="text-[11px] font-medium text-sky-300 shrink-0">
                                  나
                                </span>
                              )}
                              {canEditThis && (
                                <button
                                  type="button"
                                  onClick={() => startEditing(player)}
                                  className="rounded p-1 text-slate-500 transition-colors hover:bg-slate-800 hover:text-slate-200 shrink-0"
                                  title="이름/닉네임 수정"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                            <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                              {formatWinRateText(player.id)}
                            </p>
                          </div>
                        )}
                      </div>

                      {!isEditing && (
                        <div className="flex flex-wrap items-center justify-end gap-1">
                          {isDeleting && isAdminActive ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeletePlayer(player.id);
                                  setConfirmDeleteId(null);
                                }}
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
                              {(() => {
                                const canAssignTeam1Btn =
                                  canPlaceTopCaptainTeam1 ||
                                  canPickTeam1Now ||
                                  canAdminAssignTeam1;
                                const canAssignTeam2Btn =
                                  canPlaceTopCaptainTeam2 ||
                                  canPickTeam2Now ||
                                  canAdminAssignTeam2;
                                return (
                                  <>
                                    <button
                                      type="button"
                                      disabled={!canAssignTeam1Btn}
                                      onClick={() => onAssignToTeam(player.id, 1)}
                                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                        !canAssignTeam1Btn
                                          ? 'cursor-not-allowed border-slate-800 text-slate-600'
                                          : 'border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20'
                                      }`}
                                      title={
                                        canPlaceTopCaptainTeam1
                                          ? '1팀으로 뽑기'
                                          : isAdminActive
                                          ? team1Full
                                            ? '1팀 정원 초과'
                                            : '관리자 권한으로 1팀 배정'
                                          : !bothCaptainsAssigned
                                          ? '1·2팀 첫 번째 인원을 먼저 뽑아주세요'
                                          : rpsWinnerTeam === 0
                                          ? '가위바위보로 선공 팀을 먼저 정하세요'
                                          : !currentDraftTurn
                                          ? '팀 뽑기가 완료되었습니다'
                                          : currentDraftTurn.team !== 1
                                          ? '현재 2팀 차례입니다 (확인 버튼 대기)'
                                          : !canDraftTeam1
                                          ? '1팀 팀장만 뽑을 수 있습니다'
                                          : !currentTurnCanPickMore
                                          ? '선택한 인원을 확인 버튼으로 확정하세요'
                                          : team1Full
                                          ? '1팀 정원 초과'
                                          : '1팀으로 뽑기'
                                      }
                                    >
                                      {team1Full
                                        ? '1팀 만석'
                                        : isAdminActive &&
                                          !canPickTeam1Now &&
                                          !canPlaceTopCaptainTeam1
                                        ? '1팀 배정'
                                        : '1팀 뽑기'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={!canAssignTeam2Btn}
                                      onClick={() => onAssignToTeam(player.id, 2)}
                                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                        !canAssignTeam2Btn
                                          ? 'cursor-not-allowed border-slate-800 text-slate-600'
                                          : 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                                      }`}
                                      title={
                                        canPlaceTopCaptainTeam2
                                          ? '2팀으로 뽑기'
                                          : isAdminActive
                                          ? team2Full
                                            ? '2팀 정원 초과'
                                            : '관리자 권한으로 2팀 배정'
                                          : !bothCaptainsAssigned
                                          ? '1·2팀 첫 번째 인원을 먼저 뽑아주세요'
                                          : rpsWinnerTeam === 0
                                          ? '가위바위보로 선공 팀을 먼저 정하세요'
                                          : !currentDraftTurn
                                          ? '팀 뽑기가 완료되었습니다'
                                          : currentDraftTurn.team !== 2
                                          ? '현재 1팀 차례입니다 (확인 버튼 대기)'
                                          : !canDraftTeam2
                                          ? '2팀 팀장만 뽑을 수 있습니다'
                                          : !currentTurnCanPickMore
                                          ? '선택한 인원을 확인 버튼으로 확정하세요'
                                          : team2Full
                                          ? '2팀 정원 초과'
                                          : '2팀으로 뽑기'
                                      }
                                    >
                                      {team2Full
                                        ? '2팀 만석'
                                        : isAdminActive &&
                                          !canPickTeam2Now &&
                                          !canPlaceTopCaptainTeam2
                                        ? '2팀 배정'
                                        : '2팀 뽑기'}
                                    </button>
                                  </>
                                );
                              })()}
                              <button
                                type="button"
                                onClick={() => onMoveToWaitlist(player.id)}
                                className="rounded-md border border-slate-700 px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                                title="대기자 명단으로 이동"
                              >
                                대기
                              </button>
                              <button
                                type="button"
                                onClick={() => onExcludeFromWaitlist(player.id)}
                                className="rounded-md border border-slate-700/80 px-2 py-1 text-xs font-medium text-slate-400 transition-colors hover:border-rose-500/45 hover:bg-rose-500/10 hover:text-rose-300 whitespace-nowrap shrink-0"
                                title="참여자 명단에서 제외 (아래 제외 목록에서 언제든 복귀 가능)"
                              >
                                제외
                              </button>
                              {isAdminActive && !isSelf && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(player.id)}
                                  className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-800 hover:text-rose-400"
                                  title="계정 삭제 (관리자 전용)"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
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

          {/* Separate Waitlist Card (대기자 명단) */}
          <section
            onDragOver={(e) => handleZoneDragOver(e, 'waitlist')}
            onDragLeave={(e) => handleZoneDragLeave(e, 'waitlist')}
            onDrop={(e) => handleZoneDrop(e, 'waitlist')}
            className={`rounded-xl border border-slate-800/90 bg-[#111827] flex flex-col transition-shadow ${getZoneHighlightClass(
              'waitlist',
              'ring-2 ring-amber-400/75'
            )}`}
          >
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

            <div className="divide-y divide-slate-800/60 max-h-[320px] overflow-y-auto">
              {waitlistPlayers.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-slate-500">
                  다음 게임 대기 중이거나 휴식 중인 인원이 없습니다. (여기로 드래그하여 대기 이동)
                </div>
              ) : (
                waitlistPlayers.map((player, idx) => {
                  const isSelf = player.id === currentUid;
                  return (
                    <div
                      key={player.id}
                      draggable
                      onDragStart={(e) =>
                        handleRowDragStart(e, player.id, 'waitlist')
                      }
                      onDragEnd={handleRowDragEnd}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 transition-colors hover:bg-slate-800/30 cursor-grab active:cursor-grabbing"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          title="드래그하여 참여자 명단으로 이동"
                          className="text-slate-600 hover:text-slate-400 shrink-0"
                        >
                          <GripVertical className="h-3.5 w-3.5" />
                        </span>
                        <span className="font-mono text-xs font-semibold text-amber-300 tabular-nums w-6 shrink-0">
                          #{idx + 1}
                        </span>
                        {canEditPlayerGrade(player) ? (
                          <GradeInlineSelect
                            value={player.grade}
                            onChange={(nextGrade) =>
                              onUpdatePlayer(player.id, { grade: nextGrade })
                            }
                          />
                        ) : (
                          <GradeBadge grade={player.grade} />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => onSelectPlayer(player.id)}
                              className="truncate text-left text-sm font-medium text-slate-100 transition-colors hover:text-amber-300 hover:underline underline-offset-2"
                              title="클릭하여 오늘의 승률 및 누적 승률 보기"
                            >
                              {formatPlayerDisplayName(
                                player.name,
                                player.nickname
                              )}
                            </button>
                            {renderPresenceIndicator(player)}
                            {isSelf && (
                              <span className="text-[11px] font-medium text-sky-300 shrink-0">
                                나
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {formatWinRateText(player.id)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isParticipantListFull}
                          onClick={() => onReturnToParticipants(player.id)}
                          className={`rounded-md border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            isParticipantListFull
                              ? 'cursor-not-allowed border-slate-800 text-slate-600'
                              : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                          }`}
                          title={
                            isParticipantListFull
                              ? `참여자 명단은 최대 ${MAX_PARTICIPANTS}명까지 참여할 수 있습니다`
                              : '참여자 명단으로 이동 (팀 배정은 참여자 명단에서만 가능)'
                          }
                        >
                          {isParticipantListFull ? '정원 마감' : '참여'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onExcludeFromWaitlist(player.id)}
                          className="rounded-md border border-slate-700/80 px-2 py-1 text-xs font-medium text-slate-400 transition-colors hover:border-rose-500/45 hover:bg-rose-500/10 hover:text-rose-300 whitespace-nowrap shrink-0"
                          title="대기자 명단에서 제외 (계정·전적은 유지되며 아래에서 언제든 복귀 가능)"
                        >
                          제외
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {excludedPlayers.length > 0 && (
              <div className="border-t border-slate-800/80 bg-[#0B0F17]/60">
                <button
                  type="button"
                  onClick={() => setExcludedOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-medium text-slate-400 transition-colors hover:text-slate-200"
                >
                  <span>
                    명단 제외 인원 ({excludedPlayers.length}명)
                  </span>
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
                          <button
                            type="button"
                            onClick={() => onSelectPlayer(player.id)}
                            className="truncate text-left font-medium text-slate-400 hover:text-amber-300 hover:underline underline-offset-2"
                            title="클릭하여 승률 보기"
                          >
                            {formatPlayerDisplayName(
                              player.name,
                              player.nickname
                            )}
                          </button>
                          {renderPresenceIndicator(player)}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onMoveToWaitlist(player.id)}
                            className="rounded border border-slate-700 px-2 py-0.5 text-[11px] font-medium text-amber-300 transition-colors hover:bg-slate-800 whitespace-nowrap"
                          >
                            대기 복귀
                          </button>
                          <button
                            type="button"
                            disabled={isParticipantListFull}
                            onClick={() => onReturnToParticipants(player.id)}
                            className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                              isParticipantListFull
                                ? 'cursor-not-allowed border-slate-800 text-slate-600'
                                : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                            }`}
                            title={
                              isParticipantListFull
                                ? `참여자 명단은 최대 ${MAX_PARTICIPANTS}명까지 참여할 수 있습니다`
                                : '참여자 명단으로 바로 복귀'
                            }
                          >
                            {isParticipantListFull ? '정원 마감' : '참여'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Guest Quick Add (Moved below 대기자 명단, available in normal mode) */}
          <section className="rounded-xl border border-slate-800/90 bg-[#111827] p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-semibold text-slate-100">
                게스트 인원 추가
              </h2>
              <span className="text-[11px] text-slate-400">
                추가 시 대기자 명단 등록
              </span>
            </div>

            <form onSubmit={handleAddGuestSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="player-name-input"
                    className="mb-1 block text-xs font-medium text-slate-300"
                  >
                    이름
                  </label>
                  <input
                    ref={nameInputRef}
                    id="player-name-input"
                    type="text"
                    maxLength={30}
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="예: 홍길동"
                    className="w-full rounded-lg border border-slate-700/90 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="player-nickname-input"
                    className="mb-1 block text-xs font-medium text-slate-300"
                  >
                    닉네임 (괄호 안 표기)
                  </label>
                  <input
                    id="player-nickname-input"
                    type="text"
                    maxLength={30}
                    value={nicknameInput}
                    onChange={(e) => setNicknameInput(e.target.value)}
                    placeholder="예: 칼바람장인"
                    className="w-full rounded-lg border border-slate-700/90 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
                <div className="space-y-1">
                  <span className="block text-xs font-medium text-slate-300">
                    등급 (1 ~ 5)
                  </span>
                  <GradePickerButtons
                    value={gradeInput}
                    onChange={setGradeInput}
                  />
                </div>

                <button
                  type="submit"
                  disabled={!nameInput.trim()}
                  className="mt-auto inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  게스트 추가
                </button>
              </div>
            </form>
          </section>

          {/* Community & Utility Quick Links (Directly below 게스트 인원 추가) */}
          <section
            aria-label="바로가기 링크"
            className="grid grid-cols-2 gap-3"
          >
            <a
              href="https://discord.gg/wGmSbwpUSv"
              target="_blank"
              rel="noopener noreferrer"
              className="group flex flex-col items-center justify-center gap-2.5 rounded-xl border border-slate-800/90 bg-[#111827] px-3 py-4 text-center transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-500/50 hover:bg-[#151e30] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <div className="relative h-14 w-14 overflow-hidden rounded-xl border border-slate-700/80 bg-[#0B0F17] flex items-center justify-center shrink-0">
                <img
                  src={cabbageDiscordImg}
                  alt="양배추 디스코드 아이콘"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-105"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
                <MessageSquare className="h-6 w-6 text-emerald-400 hidden" />
              </div>
              <div className="space-y-0.5">
                <div className="inline-flex items-center gap-1 text-sm font-bold text-slate-100 group-hover:text-emerald-300 transition-colors whitespace-nowrap">
                  <span>디스코드</span>
                  <ExternalLink className="h-3 w-3 text-slate-500 group-hover:text-emerald-300 transition-colors" />
                </div>
                <p className="text-[11px] text-slate-400 whitespace-nowrap">
                  내전 채널 바로가기
                </p>
              </div>
            </a>

            <a
              href="https://op.gg/desktop/ko/downloads"
              target="_blank"
              rel="noopener noreferrer"
              className="group flex flex-col items-center justify-center gap-2.5 rounded-xl border border-slate-800/90 bg-[#111827] px-3 py-4 text-center transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-500/50 hover:bg-[#151e30] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <div className="relative h-14 w-14 overflow-hidden rounded-xl border border-slate-700/80 bg-[#0B0F17] flex items-center justify-center shrink-0">
                <img
                  src={opggDesktopImg}
                  alt="OP.GG 다운로드 아이콘"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-105"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
                <Download className="h-6 w-6 text-sky-400 hidden" />
              </div>
              <div className="space-y-0.5">
                <div className="inline-flex items-center gap-1 text-sm font-bold text-slate-100 group-hover:text-sky-300 transition-colors whitespace-nowrap">
                  <span>OP.GG 다운로드</span>
                  <ExternalLink className="h-3 w-3 text-slate-500 group-hover:text-sky-300 transition-colors" />
                </div>
                <p className="text-[11px] text-slate-400 whitespace-nowrap">
                  데스크톱 앱 설치
                </p>
              </div>
            </a>
          </section>
        </div>

        {/* Right-Top on desktop / Top on mobile: 팀 구성 + 전체 팀 리셋 -> 1팀 & 2팀 (각 팀 아래 확인 버튼) -> 경기 시작 / 세트 승패(세로 1->2->3) & 입금 체크(컴팩트) */}
        <div className="space-y-4 min-w-0 order-1 lg:order-none lg:col-start-2 lg:row-start-1">
          {/* Team Section Header Bar with 전체 팀 리셋 */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-800/90 bg-[#111827] px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-slate-100">팀 현황</span>
              <span className="font-mono text-sky-400 tabular-nums">
                1팀 {team1Players.length}/{format}
              </span>
              <span className="text-slate-600">vs</span>
              <span className="font-mono text-rose-400 tabular-nums">
                2팀 {team2Players.length}/{format}
              </span>
              {rpsWinnerTeam !== 0 && (
                <span className="rounded border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                  {draftMode === 'snake'
                    ? '공평 뽑기 (1-2-2-1)'
                    : '1명씩 번갈아 뽑기'}
                </span>
              )}
            </div>

            {confirmFullReset && hasResettableState ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearTeams();
                    setConfirmFullReset(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-500 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  전체 팀 다시 뽑기 확인
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmFullReset(false)}
                  className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  취소
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmFullReset(true)}
                disabled={!hasResettableState}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-amber-500/50 hover:bg-slate-800 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
                title="현재 팀·팀장·가위바위보·세트 기록을 초기화하고 처음부터 팀을 다시 뽑습니다"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                전체 팀 리셋
              </button>
            )}
          </div>

          {/* Team 1 vs Team 2 Side-by-Side (each with its own bottom turn/confirm bar) */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 items-start">
            {renderTeamRosterCard(1, team1Players, team1Summary, team1AvgWinRate)}
            {renderTeamRosterCard(2, team2Players, team2Summary, team2AvgWinRate)}
          </div>

          {/* Mode select / RPS / Match Start Bar */}
          {(() => {
            const draftModeLabel =
              draftMode === 'snake'
                ? '공평 뽑기 (1-2-2-1)'
                : '1명씩 번갈아 뽑기';

            if (isModeSelectPending || isRpsPending) {
              return (
                <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-amber-500/40 bg-[#111827] px-4 py-4 sm:px-6 sm:py-4 text-center">
                  <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
                    <p className="text-sm font-bold text-amber-200">
                      {isRpsPending && activeOverlay === 'rps'
                        ? '가위바위보 진행 중'
                        : '팀장 구성 완료 · 선공 결정'}
                    </p>
                    <span className="text-[11px] text-slate-400">
                      뽑기 방식을 고른 뒤 가위바위보를 시작하세요
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <div
                      className="inline-flex flex-wrap items-center justify-center gap-1 rounded-lg border border-slate-800 bg-[#0B0F17] p-1"
                      role="group"
                      aria-label="팀원 뽑기 진행 방식"
                    >
                      {(
                        [
                          ['alternating', '1명씩 번갈아 뽑기'],
                          ['snake', '공평 뽑기 (1-2-2-1)'],
                        ] as Array<[DraftPickMode, string]>
                      ).map(([modeKey, label]) => {
                        const active = draftMode === modeKey;
                        return (
                          <button
                            key={modeKey}
                            type="button"
                            onClick={() => onSetDraftMode(modeKey)}
                            className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                                : 'text-slate-400 hover:text-slate-200 border border-transparent'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setLocalDismissedOverlay('');
                        if (isRpsPending) {
                          handleOpenSharedOverlay('rps');
                        } else {
                          onConfirmDraftMode();
                        }
                      }}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-2.5 text-sm font-extrabold text-slate-950 shadow-md shadow-amber-500/15 transition-colors hover:bg-amber-400 active:scale-[0.99] whitespace-nowrap shrink-0"
                    >
                      <Gamepad2 className="h-4 w-4" />
                      {isRpsPending && activeOverlay === 'rps'
                        ? '가위바위보 창 열기'
                        : '가위바위보 시작'}
                    </button>
                  </div>
                </div>
              );
            }

            // Teams are completely picked -> Match Start Button before sets unlock
            if (bothTeamsReady && !isMatchActive) {
              return (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-emerald-500/45 bg-emerald-500/8 px-5 py-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm sm:text-base font-extrabold text-emerald-300">
                        팀 구성 완료 ({format} vs {format})
                      </span>
                      {rpsWinnerTeam !== 0 && (
                        <span className="text-xs text-slate-400">
                          · {draftModeLabel}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-300">
                      {canControlMatch
                        ? '경기 시작 버튼을 누르면 1세트 · 2세트 · 3세트 승패를 차례대로 기록할 수 있습니다.'
                        : '현재 게임에 참여 중인 1팀·2팀 인원만 경기 시작 버튼을 누를 수 있습니다.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={!canControlMatch}
                    onClick={onStartActiveMatch}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-9 py-4 text-base sm:text-lg font-extrabold text-slate-950 shadow-lg shadow-emerald-500/15 transition-all hover:bg-emerald-400 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0 sm:min-w-[220px]"
                  >
                    <Play className="h-5 w-5 fill-current" />
                    경기 시작
                  </button>
                </div>
              );
            }

            if (rpsWinnerTeam !== 0 && !currentDraftTurn && !isMatchActive) {
              return (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#111827] px-5 py-3 text-xs text-slate-300">
                  <span>
                    진행 방식:{' '}
                    <strong className="text-amber-300">{draftModeLabel}</strong>
                  </span>
                  <span className="font-semibold text-slate-400">
                    1팀과 2팀 인원이 모두 채워지면 경기 시작 버튼이 표시됩니다.
                  </span>
                </div>
              );
            }

            return null;
          })()}

          {/* Active: Full-width spacious Set Winner Input | Finished: Compact vertical Set Record (1->2->3) + Roomier Deposit Check-off Side-by-Side */}
          {(isMatchActive || seriesWinner !== null) && (() => {
            const isCompactFinished = seriesWinner !== null;
            return (
            <div
              className={`grid grid-cols-1 gap-4 items-start ${
                isMatchActive && isCompactFinished
                  ? 'md:grid-cols-[290px_minmax(0,1fr)]'
                  : ''
              }`}
            >
              {/* Set Results: Vertical 1->2->3 (comfortable max-w-md during play, compact 290px beside deposit check once finished) */}
              {isMatchActive && (
                <section
                  className={
                    isCompactFinished
                      ? 'w-full md:max-w-[290px] rounded-xl border border-slate-800/90 bg-[#111827] p-3 space-y-2'
                      : 'w-full max-w-md rounded-xl border border-slate-800/90 bg-[#111827] p-4 space-y-3'
                  }
                >
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 ${
                      isCompactFinished ? 'pb-2' : 'pb-2.5'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <h3
                        className={`font-bold text-slate-100 whitespace-nowrap ${
                          isCompactFinished ? 'text-xs' : 'text-sm'
                        }`}
                      >
                        {isMatchFinished
                          ? '세트 승패 기록'
                          : '세트 승패 입력'}
                      </h3>
                      {activeSetStepIndex !== null && (
                        <span
                          className={`rounded border border-amber-500/40 bg-amber-500/12 font-mono font-bold text-amber-300 whitespace-nowrap ${
                            isCompactFinished
                              ? 'px-1.5 py-0.5 text-[10px]'
                              : 'px-2 py-0.5 text-[11px]'
                          }`}
                        >
                          {isCompactFinished
                            ? `${activeSetStepIndex + 1}세트`
                            : `${activeSetStepIndex + 1}세트 차례`}
                        </span>
                      )}
                    </div>

                    {canControlMatch ? (
                      <span
                        className={`inline-flex items-center gap-1 font-medium text-emerald-300 whitespace-nowrap ${
                          isCompactFinished ? 'text-[10px]' : 'text-[11px]'
                        }`}
                      >
                        <Pencil
                          className={
                            isCompactFinished ? 'h-2.5 w-2.5' : 'h-3 w-3'
                          }
                        />
                        수정 가능
                      </span>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-1 font-medium text-slate-400 whitespace-nowrap ${
                          isCompactFinished ? 'text-[10px]' : 'text-[11px]'
                        }`}
                      >
                        <Lock
                          className={`text-amber-400 ${
                            isCompactFinished ? 'h-2.5 w-2.5' : 'h-3 w-3'
                          }`}
                        />
                        참여자 전용
                      </span>
                    )}
                  </div>

                  {/* Always Vertical 1세트 -> 2세트 -> 3세트 Stack */}
                  <div
                    className={`flex flex-col ${
                      isCompactFinished ? 'gap-1.5' : 'gap-2.5'
                    }`}
                  >
                    {([0, 1, 2] as Array<0 | 1 | 2>).map((idx) => {
                      const winner = currentSets[idx];
                      const set3Closed = idx === 2 && is2to0Series;
                      const isCurrentStep = activeSetStepIndex === idx;

                      const isUnlocked =
                        isAdminActive ||
                        idx === 0 ||
                        (idx === 1 &&
                          (currentSets[0] !== null ||
                            currentSets[1] !== null)) ||
                        (idx === 2 &&
                          !set3Closed &&
                          ((currentSets[0] !== null &&
                            currentSets[1] !== null) ||
                            currentSets[2] !== null));

                      const disabled =
                        !canControlMatch ||
                        !isUnlocked ||
                        (set3Closed && !isAdminActive);

                      return (
                        <div
                          key={idx}
                          className={`rounded-lg border transition-colors ${
                            isCompactFinished ? 'px-2.5 py-2' : 'px-3.5 py-2.5'
                          } ${
                            winner === 1
                              ? 'border-sky-500/45 bg-sky-500/10'
                              : winner === 2
                              ? 'border-rose-500/45 bg-rose-500/10'
                              : isCurrentStep
                              ? 'border-amber-500/50 bg-amber-500/8 ring-1 ring-amber-400/25'
                              : 'border-slate-800 bg-[#0B0F17]/75'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`font-mono font-bold text-slate-200 whitespace-nowrap ${
                                  isCompactFinished ? 'text-[11px]' : 'text-xs'
                                }`}
                              >
                                {idx + 1}세트
                              </span>
                              <span
                                className={`font-semibold truncate ${
                                  isCompactFinished ? 'text-[10px]' : 'text-xs'
                                } ${
                                  winner === 1
                                    ? 'text-sky-300'
                                    : winner === 2
                                    ? 'text-rose-300'
                                    : isCurrentStep
                                    ? 'text-amber-300'
                                    : 'text-slate-500'
                                }`}
                              >
                                {set3Closed
                                  ? '2:0 종료'
                                  : winner === 1
                                  ? isCompactFinished
                                    ? '1팀 승'
                                    : '1팀 승리'
                                  : winner === 2
                                  ? isCompactFinished
                                    ? '2팀 승'
                                    : '2팀 승리'
                                  : !isUnlocked
                                  ? '대기'
                                  : '선택'}
                              </span>
                            </div>

                            <div
                              className={`flex items-center shrink-0 ${
                                isCompactFinished ? 'gap-1' : 'gap-1.5'
                              }`}
                            >
                              <button
                                type="button"
                                disabled={disabled}
                                onClick={() => onRecordSetWinner(idx, 1)}
                                className={`rounded-md font-bold transition-colors whitespace-nowrap ${
                                  isCompactFinished
                                    ? 'px-2.5 py-1 text-[11px]'
                                    : 'px-3.5 py-1.5 text-xs'
                                } ${
                                  winner === 1
                                    ? 'bg-sky-500 text-slate-950 shadow-sm'
                                    : 'border border-slate-700/80 bg-slate-900 text-slate-300 hover:border-sky-500/50 hover:text-sky-300 disabled:cursor-not-allowed disabled:opacity-35'
                                }`}
                              >
                                1팀 승
                              </button>
                              <button
                                type="button"
                                disabled={disabled}
                                onClick={() => onRecordSetWinner(idx, 2)}
                                className={`rounded-md font-bold transition-colors whitespace-nowrap ${
                                  isCompactFinished
                                    ? 'px-2.5 py-1 text-[11px]'
                                    : 'px-3.5 py-1.5 text-xs'
                                } ${
                                  winner === 2
                                    ? 'bg-rose-500 text-white shadow-sm'
                                    : 'border border-slate-700/80 bg-slate-900 text-slate-300 hover:border-rose-500/50 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-35'
                                }`}
                              >
                                2팀 승
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Roomier Post-match Deposit Check-off (진 팀 -> 이긴 팀 명단 선택) */}
              {seriesWinner !== null && (() => {
                const winningSide: TeamSide = seriesWinner;
                const losingSide: TeamSide = seriesWinner === 1 ? 2 : 1;
                const winningPlayers = winningSide === 1 ? team1Players : team2Players;
                const losingPlayers = losingSide === 1 ? team1Players : team2Players;
                const paidCount = losingPlayers.filter((p) =>
                  Boolean(depositStatus[p.id]?.paid)
                ).length;
                const allPaid =
                  losingPlayers.length > 0 && paidCount === losingPlayers.length;

                return (
                  <section className="w-full max-w-2xl rounded-xl border border-slate-800/90 bg-[#111827] overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-3.5 sm:px-5 py-3 sm:py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <Wallet className="h-4 w-4 sm:h-4.5 sm:w-4.5 text-amber-400 shrink-0" />
                        <h3 className="text-sm sm:text-base font-bold text-slate-100">
                          입금 체크
                        </h3>
                        <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold">
                          <span
                            className={
                              losingSide === 1 ? 'text-sky-400' : 'text-rose-400'
                            }
                          >
                            {losingSide}팀(패)
                          </span>
                          <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-slate-500" />
                          <span
                            className={
                              winningSide === 1 ? 'text-sky-400' : 'text-rose-400'
                            }
                          >
                            {winningSide}팀(승)
                          </span>
                        </span>
                        {formattedMainStakeShort && (
                          <span className="rounded border border-amber-500/35 bg-amber-500/10 px-1.5 sm:px-2 py-0.5 font-mono text-[10px] sm:text-[11px] font-bold text-amber-300 tabular-nums">
                            {formattedMainStakeShort}
                          </span>
                        )}
                      </div>

                      <span
                        className={`font-mono text-xs sm:text-sm font-bold tabular-nums whitespace-nowrap ${
                          allPaid ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        입금 {paidCount}/{losingPlayers.length}명
                      </span>
                    </div>

                    {losingPlayers.length === 0 ? (
                      <div className="px-4 sm:px-5 py-6 text-center text-xs text-slate-500">
                        패배 팀 인원이 없습니다.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-800/60">
                        {losingPlayers.map((payer) => {
                          const rec = depositStatus[payer.id] ?? {
                            toId: '',
                            paid: false,
                          };
                          const isPaid = Boolean(rec.paid);
                          const selectedReceiverId = winningPlayers.some(
                            (p) => p.id === rec.toId
                          )
                            ? rec.toId
                            : '';

                          return (
                            <div
                              key={payer.id}
                              className={`flex items-center justify-between gap-1.5 sm:gap-3 px-3 sm:px-5 py-2.5 sm:py-3 transition-colors ${
                                isPaid
                                  ? 'bg-emerald-500/6'
                                  : 'hover:bg-slate-800/25'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={isPaid}
                                  aria-label={`${formatPlayerDisplayName(
                                    payer.name,
                                    payer.nickname
                                  )} 입금 완료 체크`}
                                  onClick={() =>
                                    onUpdateDepositStatus(payer.id, {
                                      paid: !isPaid,
                                    })
                                  }
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                                    isPaid
                                      ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                                      : 'border-slate-600 bg-[#0B0F17] text-transparent hover:border-amber-400'
                                  }`}
                                >
                                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                                </button>

                                <span
                                  className={`text-xs sm:text-sm font-semibold truncate ${
                                    isPaid
                                      ? 'text-emerald-300'
                                      : 'text-slate-100'
                                  }`}
                                >
                                  {formatPlayerDisplayName(
                                    payer.name,
                                    payer.nickname
                                  )}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                                <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-slate-500 shrink-0" />

                                <select
                                  aria-label={`${formatPlayerDisplayName(
                                    payer.name,
                                    payer.nickname
                                  )} 입금 받는 사람`}
                                  value={selectedReceiverId}
                                  onChange={(e) =>
                                    onUpdateDepositStatus(payer.id, {
                                      toId: e.target.value,
                                    })
                                  }
                                  className={`w-[98px] sm:w-auto sm:min-w-[160px] sm:max-w-[210px] rounded-md border px-1.5 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium focus:border-amber-500 focus:outline-none ${
                                    isPaid
                                      ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                                      : 'border-slate-700 bg-[#0B0F17] text-slate-200'
                                  }`}
                                >
                                  <option value="">받는 사람</option>
                                  {winningPlayers.map((receiver) => (
                                    <option key={receiver.id} value={receiver.id}>
                                      {formatPlayerDisplayName(
                                        receiver.name,
                                        receiver.nickname
                                      )}
                                    </option>
                                  ))}
                                </select>

                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateDepositStatus(payer.id, {
                                      paid: !isPaid,
                                    })
                                  }
                                  className={`inline-flex items-center gap-1 rounded-md border px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                                    isPaid
                                      ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                                      : 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                                  }`}
                                >
                                  {isPaid ? (
                                    <>
                                      <Check className="h-3 w-3 sm:h-3.5 sm:w-3.5 stroke-[2.5]" />
                                      <span className="sm:hidden">완료</span>
                                      <span className="hidden sm:inline">
                                        입금 완료
                                      </span>
                                    </>
                                  ) : (
                                    '미입금'
                                  )}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })()}
            </div>
            );
          })()}
        </div>

        {/* Right-Bottom on desktop / Mobile: below Guest Add before match finishes, directly below Deposit Check once sets finish */}
        <div
          className={`min-w-0 lg:order-none lg:col-start-2 lg:row-start-2 ${
            seriesWinner !== null ? 'order-2' : 'order-3'
          }`}
        >
          <SideBetBoard
            currentUid={currentUid}
            isAdminActive={isAdminActive}
            team1Players={team1Players}
            team2Players={team2Players}
            sideBets={sideBets}
            onAddSideBet={onAddSideBet}
            onToggleSideBetAcceptor={onToggleSideBetAcceptor}
            onToggleSelectSideBetAcceptor={onToggleSelectSideBetAcceptor}
            onDeleteSideBet={onDeleteSideBet}
          />
        </div>
      </div>

      {/* Victory Screen Modal (개인별 로컬 표시) */}
      {victoryModalOpen && seriesWinner !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="victory-modal-title"
          onClick={() => setVictoryModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-lg max-h-[92dvh] flex flex-col rounded-2xl border bg-[#111827] shadow-2xl overflow-hidden ${
              seriesWinner === 1
                ? 'border-sky-500/50'
                : 'border-rose-500/50'
            }`}
          >
            {/* Header */}
            <div
              className={`shrink-0 relative px-6 py-6 text-center border-b border-slate-800/80 ${
                seriesWinner === 1
                  ? 'bg-gradient-to-b from-sky-500/20 via-sky-500/5 to-transparent'
                  : 'bg-gradient-to-b from-rose-500/20 via-rose-500/5 to-transparent'
              }`}
            >
              <button
                type="button"
                onClick={() => setVictoryModalOpen(false)}
                className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                aria-label="승리 화면 닫기"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
                <Trophy className="h-6 w-6" />
              </div>

              <p className="text-xs font-semibold tracking-wider text-amber-300">
                3판 2선승 시리즈 종료
              </p>
              <h2
                id="victory-modal-title"
                className={`mt-1 text-2xl sm:text-3xl font-black tracking-tight ${
                  seriesWinner === 1 ? 'text-sky-300' : 'text-rose-300'
                }`}
              >
                {seriesWinner === 1 ? '1팀 (블루) 최종 승리!' : '2팀 (레드) 최종 승리!'}
              </h2>

              <div className="mt-4 inline-flex items-center gap-4 rounded-xl border border-slate-700/80 bg-[#0B0F17] px-5 py-2.5">
                <span className="text-sm font-bold text-sky-400">1팀</span>
                <span className="font-mono text-4xl font-black text-sky-300 tabular-nums">
                  {team1Wins}
                </span>
                <span className="font-mono text-xl font-bold text-slate-500">:</span>
                <span className="font-mono text-4xl font-black text-rose-300 tabular-nums">
                  {team2Wins}
                </span>
                <span className="text-sm font-bold text-rose-400">2팀</span>
                {formattedMainStakeShort && (
                  <>
                    <span className="h-5 w-px bg-slate-800" />
                    <span className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                      메인 {formattedMainStakeShort}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5 max-h-[60vh] overflow-y-auto">
              {/* Set breakdown */}
              <div className="grid grid-cols-3 gap-2">
                {currentSets.map((setWinner, idx) => (
                  <div
                    key={idx}
                    className={`rounded-lg border px-3 py-2 text-center ${
                      setWinner === 1
                        ? 'border-sky-500/35 bg-sky-500/10'
                        : setWinner === 2
                        ? 'border-rose-500/35 bg-rose-500/10'
                        : 'border-slate-800 bg-[#0B0F17]'
                    }`}
                  >
                    <div className="text-[11px] font-mono text-slate-400">
                      {idx + 1}세트
                    </div>
                    <div
                      className={`mt-0.5 text-xs font-bold ${
                        setWinner === 1
                          ? 'text-sky-300'
                          : setWinner === 2
                          ? 'text-rose-300'
                          : 'text-slate-600'
                      }`}
                    >
                      {setWinner === 1
                        ? '1팀 승'
                        : setWinner === 2
                        ? '2팀 승'
                        : '미진행'}
                    </div>
                  </div>
                ))}
              </div>

              {/* Winning Team Roster */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-300">
                  승리 팀 로스터 ({seriesWinner === 1 ? '1팀 블루' : '2팀 레드'})
                </h3>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {(seriesWinner === 1 ? team1Players : team2Players).map((p) => {
                    const isCap =
                      (seriesWinner === 1 && p.id === team1CaptainId) ||
                      (seriesWinner === 2 && p.id === team2CaptainId);
                    return (
                      <div
                        key={p.id}
                        className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0B0F17] px-3 py-2"
                      >
                        <GradeBadge grade={p.grade} size="sm" />
                        <span className="truncate text-xs font-medium text-slate-100">
                          {formatPlayerDisplayName(p.name, p.nickname)}
                        </span>
                        {isCap && (
                          <Crown className="h-3.5 w-3.5 text-amber-400 shrink-0 ml-auto" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Settled Side Bets */}
              {sideBets.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-300">
                    사이드 게임 정산 결과 ({sideBets.length}건)
                  </h3>
                  <div className="space-y-1.5">
                    {sideBets.map((bet) => {
                      const req = playerById.get(bet.requesterId);
                      const chosenIds = bet.selectedAcceptorIds.filter((id) =>
                        bet.acceptorIds.includes(id)
                      );
                      const chosenNames = chosenIds
                        .map((id) => {
                          const p = playerById.get(id);
                          return p
                            ? formatPlayerDisplayName(p.name, p.nickname)
                            : '알 수 없음';
                        })
                        .join(', ');
                      const totalLabel =
                        chosenIds.length >= 2
                          ? formatTotalSideCostPoint(bet.cost, chosenIds.length)
                          : null;
                      const winLabel =
                        bet.winnerSide === 'requester'
                          ? '신청자 승'
                          : bet.winnerSide === 'acceptor'
                          ? '수락자 승'
                          : '미정';
                      return (
                        <div
                          key={bet.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B0F17] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 truncate text-slate-200">
                            <span className="font-semibold">
                              {req
                                ? formatPlayerDisplayName(req.name, req.nickname)
                                : '신청자'}
                            </span>
                            <span className="text-slate-500 mx-1.5">vs</span>
                            <span className="text-slate-300">
                              {chosenNames || '확정된 수락자 없음'}
                            </span>
                            {bet.cost && (
                              <span className="ml-2 font-mono text-amber-300">
                                {totalLabel
                                  ? `토탈 ${totalLabel} (${formatSideCostPoint(
                                      bet.cost
                                    )}×${chosenIds.length})`
                                  : formatSideCostPoint(bet.cost)}
                              </span>
                            )}
                          </div>
                          <span
                            className={`font-semibold shrink-0 ${
                              bet.winnerSide === 'requester'
                                ? 'text-sky-300'
                                : bet.winnerSide === 'acceptor'
                                ? 'text-rose-300'
                                : 'text-slate-500'
                            }`}
                          >
                            {winLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="shrink-0 flex flex-wrap items-center justify-end gap-2 border-t border-slate-800/80 bg-[#0B0F17]/60 px-6 py-4">
              <button
                type="button"
                onClick={() => {
                  setVictoryModalOpen(false);
                  onStartNextMatch(true);
                }}
                className="rounded-lg bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-white whitespace-nowrap"
              >
                같은 팀으로 리매치
              </button>
              <button
                type="button"
                onClick={() => {
                  setVictoryModalOpen(false);
                  onStartNextMatch(false);
                }}
                className="rounded-lg border border-slate-600 bg-[#111827] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
              >
                팀 비우고 새 매치
              </button>
              <button
                type="button"
                onClick={() => setVictoryModalOpen(false)}
                className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200 whitespace-nowrap"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}

      {bothCaptainsAssigned && team1Captain && team2Captain && (
        <>
          <DraftModeModal
            open={modeModalOpen}
            onClose={() => setLocalDismissedOverlay('mode')}
            format={format}
            draftMode={draftMode}
            team1Captain={team1Captain}
            team2Captain={team2Captain}
            canChooseMode={canDraftTeam1 || canDraftTeam2 || isAdminActive}
            onSelectMode={onSetDraftMode}
            onConfirmMode={onConfirmDraftMode}
          />
          <RpsFlashGameModal
            open={rpsModalOpen}
            onClose={() => setLocalDismissedOverlay('rps')}
            onCloseForAll={() => {
              setLocalDismissedOverlay('');
              onSetActiveOverlay('');
            }}
            currentUid={currentUid}
            team1Captain={team1Captain}
            team2Captain={team2Captain}
            canDraftTeam1={canDraftTeam1}
            canDraftTeam2={canDraftTeam2}
            isAdminActive={isAdminActive}
            rpsTeam1Choice={rpsTeam1Choice}
            rpsTeam2Choice={rpsTeam2Choice}
            rpsLastTieText={rpsLastTieText}
            rpsWinnerTeam={rpsWinnerTeam}
            onSubmitRpsChoice={onSubmitRpsChoice}
          />
        </>
      )}
    </div>
  );
};
