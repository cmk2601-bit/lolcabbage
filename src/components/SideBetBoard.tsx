import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Plus,
  Trash2,
  Trophy,
  UserCheck,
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
          <div className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-12 sm:gap-3 items-end">
            <div className="col-span-2 sm:col-span-4">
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
                className="w-full rounded-lg border border-slate-700/90 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-amber-500 focus:outline-none disabled:opacity-40"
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

            <div className="col-span-1 sm:col-span-5 min-w-0">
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
                  className="w-full rounded-lg border border-slate-700/90 bg-[#0B0F17] py-2 pl-3 pr-12 sm:pr-14 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none disabled:opacity-40"
                />
                <span className="pointer-events-none absolute right-2.5 sm:right-3 top-1/2 -translate-y-1/2 text-[11px] sm:text-xs font-semibold text-amber-300">
                  Point
                </span>
              </div>
            </div>

            <div className="col-span-1 sm:col-span-3">
              <button
                type="submit"
                disabled={!canApply || !requesterId || !cost.trim()}
                className="inline-flex sm:w-full items-center justify-center gap-1 sm:gap-1.5 rounded-lg bg-amber-500 px-2.5 sm:px-3 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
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

      {/* Responsive Side Game List: Vertical cards on mobile (<lg), Horizontal table on desktop (lg+) */}
      {sideBets.length === 0 ? (
        <div className="px-4 py-8 text-center text-xs text-slate-500">
          등록된 사이드 게임이 없습니다. 위에서 신청자와 비용(Point)을 입력해
          올려두세요.
        </div>
      ) : (
        <>
          {/* Mobile / Tablet Compact Horizontal-Friendly Cards (< lg) */}
          <div className="lg:hidden p-2.5 sm:p-3 space-y-2">
            {sideBets.map((bet) => {
              const req = playerMap.get(bet.requesterId);
              const reqTotalInfo = requesterTotals.get(bet.requesterId);
              const validSelectedIds = bet.selectedAcceptorIds.filter((id) =>
                bet.acceptorIds.includes(id)
              );
              const appliedCount = bet.acceptorIds.length;
              const confirmedCount = validSelectedIds.length;
              const isConfirmed = confirmedCount > 0;
              const opposingPlayers =
                bet.acceptorTeam === 1 ? team1Players : team2Players;

              const canSelectAcceptor =
                isOpenVisitor ||
                bet.requesterId === currentUid ||
                Boolean(req?.isGuest) ||
                isAdminActive;

              const canToggleAnyOpposing =
                isOpenVisitor || Boolean(req?.isGuest) || isAdminActive;

              const toggleableOpposingPlayers = canToggleAnyOpposing
                ? opposingPlayers
                : opposingPlayers.filter(
                    (op) => op.id === currentUid || Boolean(op.isGuest)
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
                  className="rounded-lg border border-slate-800/90 bg-[#0B0F17]/75 overflow-hidden"
                >
                  {/* Compact Card Top: Requester + Cost + Status on tight horizontal row */}
                  <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 bg-[#111827]/75 px-3 py-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold shrink-0 ${
                          bet.requesterTeam === 1
                            ? 'border-sky-500/40 bg-sky-500/12 text-sky-300'
                            : 'border-rose-500/40 bg-rose-500/12 text-rose-300'
                        }`}
                      >
                        {bet.requesterTeam}팀
                      </span>
                      <span className="text-sm font-bold text-slate-100 truncate">
                        {req
                          ? formatPlayerDisplayName(req.name, req.nickname)
                          : '미배정'}
                      </span>
                      <span className="font-mono text-xs font-extrabold text-amber-300 tabular-nums whitespace-nowrap">
                        {formatSideCostPoint(bet.cost)}
                      </span>
                      {rowTotalLabel ? (
                        <span className="font-mono text-[11px] font-semibold text-amber-200/90 tabular-nums whitespace-nowrap">
                          (총 {rowTotalLabel})
                        </span>
                      ) : (
                        reqTotalInfo &&
                        reqTotalInfo.totalPoints > 0 && (
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                            (토탈{' '}
                            {reqTotalInfo.totalPoints.toLocaleString('ko-KR')}{' '}
                            P)
                          </span>
                        )
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {bet.winnerSide ? (
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                            bet.winnerSide === 'requester'
                              ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                              : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          <Trophy className="h-2.5 w-2.5 text-amber-400" />
                          {bet.winnerSide === 'requester'
                            ? '신청자 승'
                            : '수락자 승'}
                        </span>
                      ) : isConfirmed ? (
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 tabular-nums whitespace-nowrap">
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          {confirmedCount}명 확정
                        </span>
                      ) : appliedCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded border border-sky-500/35 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300 tabular-nums whitespace-nowrap">
                          <Clock className="h-2.5 w-2.5" />
                          대기 {appliedCount}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 whitespace-nowrap">
                          대기중
                        </span>
                      )}

                      {canDeleteBet && (
                        <button
                          type="button"
                          onClick={() => onDeleteSideBet(bet.id)}
                          className="rounded p-1 text-slate-500 transition-colors hover:bg-slate-800 hover:text-rose-400 shrink-0"
                          title="사이드 게임 삭제"
                          aria-label="사이드 게임 삭제"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Compact Horizontal Acceptor Strip */}
                  <div className="px-3 py-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 whitespace-nowrap">
                        <UserCheck className="h-3 w-3 text-amber-400 shrink-0" />
                        <span>
                          수락자{' '}
                          <span className="font-mono text-slate-400 tabular-nums">
                            ({confirmedCount}/{appliedCount})
                          </span>
                        </span>
                      </span>

                      {toggleableOpposingPlayers.length > 0 && (
                        <select
                          aria-label={`${bet.acceptorTeam}팀 수락자 선택`}
                          value=""
                          onChange={(e) => {
                            const pid = e.target.value;
                            if (pid) {
                              onToggleSideBetAcceptor(bet.id, pid);
                            }
                          }}
                          className="min-w-0 max-w-[175px] rounded-md border border-emerald-500/40 bg-[#111827] px-2 py-1 text-[11px] font-medium text-emerald-300 focus:border-amber-500 focus:outline-none"
                        >
                          <option value="">
                            {bet.acceptorTeam}팀 수락자 선택/취소
                          </option>
                          {toggleableOpposingPlayers.map((op) => {
                            const listed = bet.acceptorIds.includes(op.id);
                            return (
                              <option key={op.id} value={op.id}>
                                {listed ? '✓ ' : '+ '}
                                {formatPlayerDisplayName(op.name, op.nickname)}
                                {listed ? ' (취소)' : ' (추가)'}
                              </option>
                            );
                          })}
                        </select>
                      )}
                    </div>

                    {bet.acceptorIds.length === 0 ? (
                      <div className="text-[11px] text-slate-500 py-0.5">
                        {bet.acceptorTeam}팀 수락자 대기중
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {bet.acceptorIds.map((aid) => {
                          const acc = playerMap.get(aid);
                          const accLabel = acc
                            ? formatPlayerDisplayName(acc.name, acc.nickname)
                            : '수락자';
                          const isChosen = validSelectedIds.includes(aid);

                          return canSelectAcceptor ? (
                            <button
                              key={aid}
                              type="button"
                              onClick={() =>
                                onToggleSelectSideBetAcceptor(bet.id, aid)
                              }
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors whitespace-nowrap ${
                                isChosen
                                  ? 'border-amber-400/75 bg-amber-500/20 text-amber-200 font-semibold'
                                  : 'border-emerald-500/45 bg-emerald-500/10 text-emerald-200 hover:border-amber-400/70 hover:bg-amber-500/15'
                              }`}
                            >
                              {isChosen ? (
                                <UserCheck className="h-3 w-3 text-amber-300 shrink-0" />
                              ) : (
                                <Check className="h-3 w-3 text-emerald-400 shrink-0" />
                              )}
                              <span>{accLabel}</span>
                              <span
                                className={`text-[10px] font-bold ${
                                  isChosen
                                    ? 'text-amber-300'
                                    : 'text-emerald-300'
                                }`}
                              >
                                {isChosen ? '수락완료' : '수락'}
                              </span>
                            </button>
                          ) : (
                            <span
                              key={aid}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] whitespace-nowrap ${
                                isChosen
                                  ? 'border-amber-400/60 bg-amber-500/15 text-amber-200 font-semibold'
                                  : 'border-slate-700 bg-[#111827] text-slate-300'
                              }`}
                            >
                              {isChosen ? (
                                <UserCheck className="h-3 w-3 text-amber-300 shrink-0" />
                              ) : (
                                <Check className="h-3 w-3 text-emerald-400 shrink-0" />
                              )}
                              <span>{accLabel}</span>
                              <span
                                className={`text-[10px] ${
                                  isChosen
                                    ? 'text-amber-300'
                                    : 'text-slate-400'
                                }`}
                              >
                                {isChosen ? '확정' : '대기'}
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Horizontal Table (lg+) */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0B0F17]/60 text-xs font-semibold text-slate-400">
                  <th className="py-3 pl-5 pr-3 whitespace-nowrap">상태</th>
                  <th className="py-3 px-3 whitespace-nowrap">
                    신청자 (신청자 토탈)
                  </th>
                  <th className="py-3 px-3 whitespace-nowrap">
                    1인당 / 항목 토탈
                  </th>
                  <th className="py-3 px-3 whitespace-nowrap">
                    수락자 (선택 → 신청자 수락)
                  </th>
                  <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                    자동 승패
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-xs">
                {sideBets.map((bet) => {
                  const req = playerMap.get(bet.requesterId);
                  const reqTotalInfo = requesterTotals.get(bet.requesterId);
                  const validSelectedIds = bet.selectedAcceptorIds.filter(
                    (id) => bet.acceptorIds.includes(id)
                  );
                  const appliedCount = bet.acceptorIds.length;
                  const confirmedCount = validSelectedIds.length;
                  const isConfirmed = confirmedCount > 0;
                  const opposingPlayers =
                    bet.acceptorTeam === 1 ? team1Players : team2Players;

                  const canSelectAcceptor =
                    isOpenVisitor ||
                    bet.requesterId === currentUid ||
                    Boolean(req?.isGuest) ||
                    isAdminActive;

                  const canToggleAnyOpposing =
                    isOpenVisitor || Boolean(req?.isGuest) || isAdminActive;

                  const toggleableOpposingPlayers = canToggleAnyOpposing
                    ? opposingPlayers
                    : opposingPlayers.filter(
                        (op) => op.id === currentUid || Boolean(op.isGuest)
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
                    <tr
                      key={bet.id}
                      className="transition-colors hover:bg-slate-800/30"
                    >
                      <td className="py-3.5 pl-5 pr-3 whitespace-nowrap align-middle">
                        {bet.winnerSide ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                            <Trophy className="h-3.5 w-3.5 text-amber-400" />
                            {bet.winnerSide === 'requester'
                              ? '신청자 승'
                              : '수락자 승'}
                          </span>
                        ) : isConfirmed ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-400 font-mono tabular-nums">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {confirmedCount}명 수락 완료
                          </span>
                        ) : appliedCount > 0 ? (
                          <span className="inline-flex items-center gap-1 font-medium text-sky-300 font-mono tabular-nums">
                            <Clock className="h-3.5 w-3.5" />
                            수락 대기 ({appliedCount}명)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-400">
                            <Clock className="h-3.5 w-3.5" />
                            명단 대기 중
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap align-middle">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-mono text-xs font-bold ${
                                bet.requesterTeam === 1
                                  ? 'text-sky-400'
                                  : 'text-rose-400'
                              }`}
                            >
                              {bet.requesterTeam}팀
                            </span>
                            <span className="text-sm font-semibold text-slate-100">
                              {req
                                ? formatPlayerDisplayName(
                                    req.name,
                                    req.nickname
                                  )
                                : '미배정'}
                            </span>
                          </div>
                          {reqTotalInfo && reqTotalInfo.totalPoints > 0 && (
                            <span className="inline-flex w-fit items-center rounded border border-amber-500/40 bg-amber-500/12 px-2 py-0.5 font-mono text-xs font-bold text-amber-300 tabular-nums">
                              신청자 토탈{' '}
                              {reqTotalInfo.totalPoints.toLocaleString('ko-KR')}{' '}
                              Point
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 font-mono tabular-nums whitespace-nowrap align-middle">
                        <div className="flex flex-col gap-1">
                          <span className="text-[13px] font-bold text-amber-300">
                            {formatSideCostPoint(bet.cost)}
                            {confirmedCount >= 2 && (
                              <span className="ml-1 text-[11px] font-normal text-slate-400">
                                (1인당)
                              </span>
                            )}
                          </span>
                          {rowTotalLabel && (
                            <span className="text-xs font-semibold text-amber-200/90">
                              항목 {rowTotalLabel}{' '}
                              <span className="font-normal text-slate-400">
                                (×{confirmedCount}명)
                              </span>
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 align-middle">
                        <div className="flex flex-wrap items-center gap-2">
                          {toggleableOpposingPlayers.length > 0 && (
                            <select
                              aria-label={`${bet.acceptorTeam}팀 수락자 선택`}
                              value=""
                              onChange={(e) => {
                                const pid = e.target.value;
                                if (pid) {
                                  onToggleSideBetAcceptor(bet.id, pid);
                                }
                              }}
                              className="rounded-md border border-emerald-500/40 bg-[#0B0F17] px-2.5 py-1.5 text-xs font-medium text-emerald-300 focus:border-amber-500 focus:outline-none"
                            >
                              <option value="">
                                {bet.acceptorTeam}팀 수락자 선택/취소
                              </option>
                              {toggleableOpposingPlayers.map((op) => {
                                const listed = bet.acceptorIds.includes(op.id);
                                return (
                                  <option key={op.id} value={op.id}>
                                    {listed ? '✓ ' : '+ '}
                                    {formatPlayerDisplayName(
                                      op.name,
                                      op.nickname
                                    )}
                                    {listed ? ' (취소)' : ' (추가)'}
                                  </option>
                                );
                              })}
                            </select>
                          )}

                          {/* Listed acceptors -> Requester clicks 수락 */}
                          {bet.acceptorIds.length === 0 ? (
                            <span className="text-xs text-slate-500">
                              {bet.acceptorTeam}팀 명단 대기중
                            </span>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              {bet.acceptorIds.map((aid) => {
                                const acc = playerMap.get(aid);
                                const accLabel = acc
                                  ? formatPlayerDisplayName(
                                      acc.name,
                                      acc.nickname
                                    )
                                  : '수락자';
                                const isChosen = validSelectedIds.includes(aid);

                                return canSelectAcceptor ? (
                                  <button
                                    key={aid}
                                    type="button"
                                    onClick={() =>
                                      onToggleSelectSideBetAcceptor(bet.id, aid)
                                    }
                                    className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[13px] transition-colors whitespace-nowrap ${
                                      isChosen
                                        ? 'border-amber-400/80 bg-amber-500/20 text-amber-200 font-semibold'
                                        : 'border-emerald-500/45 bg-emerald-500/10 text-emerald-200 hover:border-amber-400/70 hover:bg-amber-500/15'
                                    }`}
                                    title={
                                      isChosen
                                        ? '클릭하여 수락 취소'
                                        : '클릭하여 신청자 최종 수락'
                                    }
                                  >
                                    {isChosen ? (
                                      <UserCheck className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                                    ) : (
                                      <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                                    )}
                                    <span>{accLabel}</span>
                                    <span
                                      className={`text-[11px] font-bold ${
                                        isChosen
                                          ? 'text-amber-300'
                                          : 'text-emerald-300'
                                      }`}
                                    >
                                      {isChosen ? '수락 완료' : '수락'}
                                    </span>
                                  </button>
                                ) : (
                                  <span
                                    key={aid}
                                    className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[13px] whitespace-nowrap ${
                                      isChosen
                                        ? 'border-amber-400/60 bg-amber-500/15 text-amber-200 font-semibold'
                                        : 'border-slate-700 bg-[#0B0F17] text-slate-300'
                                    }`}
                                  >
                                    {isChosen ? (
                                      <UserCheck className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                                    ) : (
                                      <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                                    )}
                                    <span>{accLabel}</span>
                                    <span
                                      className={`text-[11px] ${
                                        isChosen
                                          ? 'text-amber-300'
                                          : 'text-slate-400'
                                      }`}
                                    >
                                      {isChosen ? '최종 수락' : '수락 대기'}
                                    </span>
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap align-middle">
                        <div className="inline-flex items-center justify-end gap-2">
                          {bet.winnerSide ? (
                            <span
                              className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                                bet.winnerSide === 'requester'
                                  ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                                  : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              {bet.winnerSide === 'requester'
                                ? '신청자 승 (자동)'
                                : '수락자 승 (자동)'}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-500">
                              {isConfirmed ? '경기 종료 시 자동' : '확정 대기'}
                            </span>
                          )}
                          {canDeleteBet && (
                            <button
                              type="button"
                              onClick={() => onDeleteSideBet(bet.id)}
                              className="rounded p-1 text-slate-500 transition-colors hover:bg-slate-800 hover:text-rose-400"
                              title="사이드 게임 삭제"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
};
