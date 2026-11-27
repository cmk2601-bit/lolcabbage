import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Plus,
  Trash2,
  Trophy,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { Player, SideBet } from '../types/aram';
import {
  formatPlayerDisplayName,
  formatSideCostPoint,
  formatTotalSideCostPoint,
  parseSideCostNumber,
} from '../utils/grades';

interface SideBetBoardProps {
  currentUid: string;
  isAdminActive: boolean;
  team1Players: Player[];
  team2Players: Player[];
  sideBets: SideBet[];
  onAddSideBet: (requesterId: string, cost: string) => void;
  onToggleSideBetAcceptor: (betId: string, playerId: string) => void;
  onToggleSelectSideBetAcceptor: (betId: string, acceptorId: string) => void;
  onDeleteSideBet: (betId: string) => void;
}

export const SideBetBoard: React.FC<SideBetBoardProps> = ({
  currentUid,
  isAdminActive,
  team1Players,
  team2Players,
  sideBets,
  onAddSideBet,
  onToggleSideBetAcceptor,
  onToggleSelectSideBetAcceptor,
  onDeleteSideBet,
}) => {
  const [requesterId, setRequesterId] = useState('');
  const [cost, setCost] = useState('');

  const allAssigned = [...team1Players, ...team2Players];
  const playerMap = new Map(allAssigned.map((p) => [p.id, p]));
  const teamsReady = team1Players.length > 0 && team2Players.length > 0;
  const isOpenVisitor = !currentUid;
  const selfIsAssigned = Boolean(currentUid) && playerMap.has(currentUid);
  const selfTeam =
    currentUid && team1Players.some((p) => p.id === currentUid)
      ? 1
      : currentUid && team2Players.some((p) => p.id === currentUid)
      ? 2
      : null;
  const hasGuestsAssigned = allAssigned.some((p) => p.isGuest);
  const canApply =
    teamsReady &&
    (isOpenVisitor || selfIsAssigned || hasGuestsAssigned || isAdminActive);

  useEffect(() => {
    if (!teamsReady) {
      setRequesterId('');
      return;
    }
    if (requesterId && playerMap.has(requesterId)) {
      return;
    }
    if (selfIsAssigned) {
      setRequesterId(currentUid);
      return;
    }
    setRequesterId(allAssigned[0]?.id ?? '');
  }, [team1Players, team2Players, currentUid, selfIsAssigned, teamsReady]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canApply || !requesterId || !cost.trim()) return;
    onAddSideBet(requesterId, cost);
    setCost('');
  };

  const confirmedBetCount = sideBets.filter((b) =>
    b.selectedAcceptorIds.some((id) => b.acceptorIds.includes(id))
  ).length;

  // Per-requester total confirmed points across all side bets
  const requesterTotals = new Map<
    string,
    { requesterTeam: 1 | 2; totalPoints: number; confirmedAcceptors: number }
  >();
  for (const bet of sideBets) {
    const validCount = bet.selectedAcceptorIds.filter((id) =>
      bet.acceptorIds.includes(id)
    ).length;
    const unit = parseSideCostNumber(bet.cost);
    const existing = requesterTotals.get(bet.requesterId) ?? {
      requesterTeam: bet.requesterTeam,
      totalPoints: 0,
      confirmedAcceptors: 0,
    };
    requesterTotals.set(bet.requesterId, {
      requesterTeam: bet.requesterTeam,
      totalPoints:
        validCount > 0 && unit !== null
          ? Number((existing.totalPoints + unit * validCount).toFixed(2))
          : existing.totalPoints,
      confirmedAcceptors: existing.confirmedAcceptors + validCount,
    });
  }

  const requesterSummaryList = Array.from(requesterTotals.entries()).filter(
    ([, info]) => info.totalPoints > 0
  );

  return (
    <section className="rounded-xl border border-slate-800/90 bg-[#111827] overflow-hidden">
      {/* Header & Application Form */}
      <div className="border-b border-slate-800/80 px-3.5 py-3.5 sm:px-5 sm:py-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-semibold text-slate-100">
              사이드 게임
            </h3>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 leading-relaxed">
              {!teamsReady
                ? '1팀과 2팀에 각각 최소 1명 이상 배정되면 사이드 게임을 올릴 수 있습니다.'
                : '① 신청자가 올림 → ② 수락할 반대팀이 명단 올림 → ③ 신청자가 최종 수락 (승패는 경기 종료 시 자동 반영)'}
            </p>
          </div>

          <div className="font-mono text-[11px] sm:text-xs text-slate-400 tabular-nums whitespace-nowrap">
            신청 {sideBets.length}건 · 확정 {confirmedBetCount}건
          </div>
        </div>

        {/* Step 1: Requester Posts Side Game */}
        <form onSubmit={handleSubmit} className="space-y-2.5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:gap-3 items-end">
            <div className="sm:col-span-4">
              <label
                htmlFor="sidebet-requester"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                신청자
              </label>
              <select
                id="sidebet-requester"
                disabled={!canApply}
                value={requesterId}
                onChange={(e) => setRequesterId(e.target.value)}
                className="w-full rounded-lg border border-slate-700/90 bg-[#0B0F17] px-3 py-2.5 sm:py-2 text-sm sm:text-xs text-slate-100 focus:border-amber-500 focus:outline-none disabled:opacity-40"
              >
                {!teamsReady && <option value="">팀 배정 후 신청 가능</option>}
                {team1Players.length > 0 && (
                  <optgroup label="1팀 (블루)">
                    {team1Players.map((p) => (
                      <option key={p.id} value={p.id}>
                        [1팀] {formatPlayerDisplayName(p.name, p.nickname)}
                        {p.id === currentUid ? ' (나)' : ''}
                      </option>
                    ))}
                  </optgroup>
                )}
                {team2Players.length > 0 && (
                  <optgroup label="2팀 (레드)">
                    {team2Players.map((p) => (
                      <option key={p.id} value={p.id}>
                        [2팀] {formatPlayerDisplayName(p.name, p.nickname)}
                        {p.id === currentUid ? ' (나)' : ''}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div className="sm:col-span-5">
              <label
                htmlFor="sidebet-cost"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                1인당 사이드 비용 (Point)
              </label>
              <div className="relative">
                <input
                  id="sidebet-cost"
                  type="text"
                  inputMode="decimal"
                  disabled={!canApply}
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  placeholder="예: 1, 3, 5, 10"
                  className="w-full rounded-lg border border-slate-700/90 bg-[#0B0F17] py-2.5 sm:py-2 pl-3 pr-14 font-mono text-sm sm:text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none disabled:opacity-40"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-amber-300">
                  Point
                </span>
              </div>
            </div>

            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={!canApply || !requesterId || !cost.trim()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2.5 sm:py-2 text-sm sm:text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
              >
                <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                사이드 올리기
              </button>
            </div>
          </div>

          {/* Quick Point Presets (1만원 / 3만원 / 5만원 / 10만원) */}
          <div className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap sm:items-center">
            <span className="hidden sm:inline text-[11px] text-slate-500 mr-0.5">
              빠른 선택
            </span>
            {[
              ['1', '1만원'],
              ['3', '3만원'],
              ['5', '5만원'],
              ['10', '10만원'],
            ].map(([val, label]) => {
              const active = cost.replace(/,/g, '').trim() === val;
              return (
                <button
                  key={val}
                  type="button"
                  disabled={!canApply}
                  onClick={() => setCost(val)}
                  className={`rounded-lg border px-2.5 py-2 sm:py-1 text-xs sm:text-[11px] font-semibold transition-colors disabled:opacity-40 whitespace-nowrap ${
                    active
                      ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                      : 'border-slate-800 bg-[#0B0F17] text-slate-300 hover:border-slate-700 hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </form>

        {/* Per-Requester Total Summary */}
        {requesterSummaryList.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 rounded-lg border border-slate-800/80 bg-[#0B0F17]/75 px-3 py-2.5 sm:px-3.5 text-xs">
            <span className="font-semibold text-slate-400 shrink-0 text-[11px] sm:text-xs">
              신청자별 확정 토탈
            </span>
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-1.5 sm:gap-2">
              {requesterSummaryList.map(([reqId, info]) => {
                const p = playerMap.get(reqId);
                const label = p
                  ? formatPlayerDisplayName(p.name, p.nickname)
                  : '미배정';
                return (
                  <span
                    key={reqId}
                    className="inline-flex items-center justify-between sm:justify-start gap-1.5 rounded-md border border-slate-700/80 bg-[#111827] px-2.5 py-1.5 sm:py-1 font-mono text-xs tabular-nums"
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span
                        className={`font-semibold shrink-0 ${
                          info.requesterTeam === 1
                            ? 'text-sky-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {info.requesterTeam}팀
                      </span>
                      <span className="font-sans font-medium text-slate-100 truncate">
                        {label}
                      </span>
                    </span>
                    <span className="font-bold text-amber-300 shrink-0">
                      {info.totalPoints.toLocaleString('ko-KR')} P
                    </span>
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Vertical Card List for ALL screen sizes (zero horizontal scrolling anywhere) */}
      {sideBets.length === 0 ? (
        <div className="px-4 py-8 text-center text-xs text-slate-500">
          등록된 사이드 게임이 없습니다. 위에서 신청자와 비용(Point)을 입력해
          올려두세요.
        </div>
      ) : (
        <div className="p-3 sm:p-4 space-y-3">
          {sideBets.map((bet) => {
            const req = playerMap.get(bet.requesterId);
            const reqTotalInfo = requesterTotals.get(bet.requesterId);
            const validSelectedIds = bet.selectedAcceptorIds.filter((id) =>
              bet.acceptorIds.includes(id)
            );
            const appliedCount = bet.acceptorIds.length;
            const confirmedCount = validSelectedIds.length;
            const isConfirmed = confirmedCount > 0;
            const isOpposingSelf =
              Boolean(currentUid) &&
              selfTeam !== null &&
              selfTeam === bet.acceptorTeam &&
              bet.requesterId !== currentUid;
            const selfAlreadyListed =
              Boolean(currentUid) && bet.acceptorIds.includes(currentUid);
            const opposingPlayers =
              bet.acceptorTeam === 1 ? team1Players : team2Players;

            const canSelectAcceptor =
              isOpenVisitor ||
              bet.requesterId === currentUid ||
              Boolean(req?.isGuest) ||
              isAdminActive;

            const canToggleAnyOpposing =
              isOpenVisitor ||
              bet.requesterId === currentUid ||
              Boolean(req?.isGuest) ||
              isAdminActive;

            const guestOpposingPlayers = opposingPlayers.filter(
              (op) => op.isGuest
            );

            const canDeleteBet =
              isOpenVisitor ||
              bet.requesterId === currentUid ||
              Boolean(req?.isGuest) ||
              isAdminActive;

            const rowTotalLabel =
              confirmedCount >= 2
                ? formatTotalSideCostPoint(bet.cost, confirmedCount)
                : null;

            return (
              <div
                key={bet.id}
                className="rounded-xl border border-slate-800/90 bg-[#0B0F17]/75 overflow-hidden"
              >
                {/* Card Top: Vertical Requester Summary on Mobile -> Compact Row on sm+ */}
                <div className="border-b border-slate-800/80 bg-[#111827]/70 px-3.5 py-3 space-y-2.5 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-3">
                  {/* Mobile top meta row (status + delete) & Requester identity stacked cleanly */}
                  <div className="space-y-2 sm:space-y-1 min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-bold shrink-0 ${
                            bet.requesterTeam === 1
                              ? 'border-sky-500/40 bg-sky-500/12 text-sky-300'
                              : 'border-rose-500/40 bg-rose-500/12 text-rose-300'
                          }`}
                        >
                          {bet.requesterTeam}팀 신청자
                        </span>

                        {bet.winnerSide ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${
                              bet.winnerSide === 'requester'
                                ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                                : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            <Trophy className="h-3 w-3 text-amber-400" />
                            {bet.winnerSide === 'requester'
                              ? '신청자 승'
                              : '수락자 승'}
                          </span>
                        ) : isConfirmed ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300 tabular-nums whitespace-nowrap">
                            <CheckCircle2 className="h-3 w-3" />
                            {confirmedCount}명 수락 완료
                          </span>
                        ) : appliedCount > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-300 tabular-nums whitespace-nowrap">
                            <Clock className="h-3 w-3" />
                            수락 대기 ({appliedCount}명)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-300 whitespace-nowrap">
                            <Clock className="h-3 w-3" />
                            명단 대기 중
                          </span>
                        )}
                      </div>

                      {canDeleteBet && (
                        <button
                          type="button"
                          onClick={() => onDeleteSideBet(bet.id)}
                          className="sm:hidden rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-800 hover:text-rose-400 shrink-0"
                          title="사이드 게임 삭제"
                          aria-label="사이드 게임 삭제"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
                      <span className="text-base sm:text-sm font-bold text-slate-100 truncate">
                        {req
                          ? formatPlayerDisplayName(req.name, req.nickname)
                          : '미배정'}
                      </span>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums sm:hidden">
                        <span className="font-extrabold text-amber-300">
                          1인당 {formatSideCostPoint(bet.cost)}
                        </span>
                        {rowTotalLabel && (
                          <span className="text-[11px] font-semibold text-amber-200/90">
                            · 총 {rowTotalLabel} (×{confirmedCount}명)
                          </span>
                        )}
                        {!rowTotalLabel &&
                          reqTotalInfo &&
                          reqTotalInfo.totalPoints > 0 && (
                            <span className="text-[11px] text-slate-400">
                              · 신청자 토탈{' '}
                              {reqTotalInfo.totalPoints.toLocaleString('ko-KR')}{' '}
                              P
                            </span>
                          )}
                      </div>
                    </div>
                  </div>

                  {/* Desktop right cost + delete */}
                  <div className="hidden sm:flex items-center gap-2 shrink-0">
                    <div className="text-right font-mono tabular-nums">
                      <span className="text-sm font-extrabold text-amber-300">
                        {formatSideCostPoint(bet.cost)}
                      </span>
                      {rowTotalLabel ? (
                        <span className="block text-[10px] font-semibold text-amber-200/85">
                          총 {rowTotalLabel} (×{confirmedCount}명)
                        </span>
                      ) : reqTotalInfo && reqTotalInfo.totalPoints > 0 ? (
                        <span className="block text-[10px] text-slate-400">
                          신청자 토탈{' '}
                          {reqTotalInfo.totalPoints.toLocaleString('ko-KR')} P
                        </span>
                      ) : null}
                    </div>

                    {canDeleteBet && (
                      <button
                        type="button"
                        onClick={() => onDeleteSideBet(bet.id)}
                        className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-800 hover:text-rose-400"
                        title="사이드 게임 삭제"
                        aria-label="사이드 게임 삭제"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Card Body: Clear Vertical Step 1 (명단 올리기) -> Step 2 (신청자 수락) */}
                <div className="p-3.5 space-y-3.5">
                  {/* Step 1: Opposing team puts their name on requester's list (Vertical rows on mobile) */}
                  <div className="space-y-2">
                    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                        <UserPlus className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        <span>
                          1.{' '}
                          <span
                            className={
                              bet.acceptorTeam === 1
                                ? 'text-sky-400'
                                : 'text-rose-400'
                            }
                          >
                            {bet.acceptorTeam}팀
                          </span>{' '}
                          명단 올리기
                        </span>
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {canToggleAnyOpposing
                          ? '수락할 사람 이름을 눌러 명단에 올리세요'
                          : isOpposingSelf
                          ? '수락 의사가 있으면 명단에 올리세요'
                          : '반대팀 참여자가 명단을 올립니다'}
                      </span>
                    </div>

                    {canToggleAnyOpposing ? (
                      <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center">
                        {opposingPlayers.map((op) => {
                          const isListed = bet.acceptorIds.includes(op.id);
                          return (
                            <button
                              key={op.id}
                              type="button"
                              onClick={() =>
                                onToggleSideBetAcceptor(bet.id, op.id)
                              }
                              className={`flex w-full sm:w-auto items-center justify-between sm:justify-start gap-1.5 rounded-lg border px-3 py-2 sm:px-2.5 sm:py-1.5 text-xs font-semibold transition-colors ${
                                isListed
                                  ? 'border-emerald-500/60 bg-emerald-500/18 text-emerald-200'
                                  : 'border-slate-700/90 bg-[#111827] text-slate-200 hover:border-emerald-500/50 hover:text-emerald-200'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5 min-w-0">
                                {isListed ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                                ) : (
                                  <Plus className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                                )}
                                <span className="truncate">
                                  {formatPlayerDisplayName(
                                    op.name,
                                    op.nickname
                                  )}
                                </span>
                              </span>
                              <span
                                className={`sm:hidden text-[11px] font-bold shrink-0 ${
                                  isListed
                                    ? 'text-emerald-300'
                                    : 'text-slate-400'
                                }`}
                              >
                                {isListed ? '명단 올라감' : '명단 올리기'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center">
                        {isOpposingSelf && (
                          <button
                            type="button"
                            onClick={() =>
                              onToggleSideBetAcceptor(bet.id, currentUid)
                            }
                            className={`inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-lg border px-3.5 py-2.5 sm:py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                              selfAlreadyListed
                                ? 'border-rose-500/45 bg-rose-500/12 text-rose-300 hover:bg-rose-500/20'
                                : 'border-emerald-500/55 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                            }`}
                          >
                            {selfAlreadyListed ? (
                              '내 이름 명단에서 내리기'
                            ) : (
                              <>
                                <UserPlus className="h-3.5 w-3.5" />
                                명단에 내 이름 올리기
                              </>
                            )}
                          </button>
                        )}
                        {guestOpposingPlayers.map((op) => {
                          const isListed = bet.acceptorIds.includes(op.id);
                          return (
                            <button
                              key={op.id}
                              type="button"
                              onClick={() =>
                                onToggleSideBetAcceptor(bet.id, op.id)
                              }
                              className={`flex w-full sm:w-auto items-center justify-between sm:justify-start gap-1.5 rounded-lg border px-3 py-2 sm:px-2.5 sm:py-1.5 text-xs font-semibold transition-colors ${
                                isListed
                                  ? 'border-emerald-500/60 bg-emerald-500/18 text-emerald-200'
                                  : 'border-slate-700/90 bg-[#111827] text-slate-200 hover:border-emerald-500/50 hover:text-emerald-200'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5 min-w-0">
                                {isListed ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                                ) : (
                                  <Plus className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                                )}
                                <span className="truncate">
                                  {formatPlayerDisplayName(
                                    op.name,
                                    op.nickname
                                  )}
                                </span>
                              </span>
                              <span
                                className={`sm:hidden text-[11px] font-bold shrink-0 ${
                                  isListed
                                    ? 'text-emerald-300'
                                    : 'text-slate-400'
                                }`}
                              >
                                {isListed ? '명단 올라감' : '명단 올리기'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Step 2: Requester sees the list and presses 수락 (Vertical card per acceptor on mobile) */}
                  <div className="border-t border-slate-800/70 pt-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                        <UserCheck className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                        <span>
                          2. 신청자 수락 ({confirmedCount}/{appliedCount}명 확정)
                        </span>
                      </span>
                      {bet.winnerSide && (
                        <span className="text-[11px] font-semibold text-slate-400">
                          경기 결과 자동 반영됨
                        </span>
                      )}
                    </div>

                    {bet.acceptorIds.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-800 bg-[#111827]/50 px-3 py-2.5 text-center text-xs text-slate-500">
                        아직 명단에 올라온 {bet.acceptorTeam}팀 인원이 없습니다.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {bet.acceptorIds.map((aid) => {
                          const acc = playerMap.get(aid);
                          const accLabel = acc
                            ? formatPlayerDisplayName(acc.name, acc.nickname)
                            : '수락자';
                          const isChosen = validSelectedIds.includes(aid);

                          return (
                            <div
                              key={aid}
                              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border px-3 py-2.5 sm:py-2 transition-colors ${
                                isChosen
                                  ? 'border-amber-400/60 bg-amber-500/12'
                                  : 'border-slate-800 bg-[#111827]/80'
                              }`}
                            >
                              <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`font-mono text-[11px] font-bold shrink-0 ${
                                      bet.acceptorTeam === 1
                                        ? 'text-sky-400'
                                        : 'text-rose-400'
                                    }`}
                                  >
                                    {bet.acceptorTeam}팀
                                  </span>
                                  <span className="text-sm font-semibold text-slate-100 truncate">
                                    {accLabel}
                                  </span>
                                </div>
                                <span
                                  className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                                    isChosen
                                      ? 'text-amber-300'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {isChosen ? '수락됨' : '대기중'}
                                </span>
                              </div>

                              {canSelectAcceptor ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onToggleSelectSideBetAcceptor(bet.id, aid)
                                  }
                                  className={`inline-flex w-full sm:w-auto items-center justify-center gap-1 rounded-lg border px-3.5 py-2 sm:py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                                    isChosen
                                      ? 'border-amber-400/70 bg-amber-500 text-slate-950 hover:bg-amber-400'
                                      : 'border-emerald-500/55 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                                  }`}
                                >
                                  {isChosen ? (
                                    <>
                                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                                      수락 완료
                                    </>
                                  ) : (
                                    '수락'
                                  )}
                                </button>
                              ) : (
                                <span
                                  className={`inline-flex w-full sm:w-auto items-center justify-center rounded-md border px-2.5 py-1.5 sm:py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                                    isChosen
                                      ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                                      : 'border-slate-700 bg-[#0B0F17] text-slate-400'
                                  }`}
                                >
                                  {isChosen ? '최종 수락됨' : '신청자 확인중'}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
