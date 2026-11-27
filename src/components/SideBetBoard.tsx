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
      <div className="border-b border-slate-800/80 px-5 py-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              사이드 게임 신청 및 수락 현황표
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {!teamsReady
                ? '1팀과 2팀에 각각 최소 1명 이상 배정되면 사이드 게임을 신청할 수 있습니다.'
                : '신청자가 올리면 반대팀이 먼저 수락을 누르고, 신청자가 최종 상대를 복수 선택해 확정합니다. 승패는 3판 2선승 종료 시 자동으로 정해집니다.'}
            </p>
          </div>

          <div className="font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
            신청 {sideBets.length}건 · 최종 확정 {confirmedBetCount}건
          </div>
        </div>

        {/* Application Form */}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-end">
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

            <div className="sm:col-span-5">
              <label
                htmlFor="sidebet-cost"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                1인당 사이드 비용 (Point 단위 자유 입력)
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
                  className="w-full rounded-lg border border-slate-700/90 bg-[#0B0F17] py-2 pl-3 pr-14 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none disabled:opacity-40"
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
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                사이드 신청
              </button>
            </div>
          </div>
        </form>

        {/* Per-Requester Total Summary */}
        {requesterSummaryList.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800/80 bg-[#0B0F17]/75 px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-slate-400 shrink-0">
              신청자별 토탈
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {requesterSummaryList.map(([reqId, info]) => {
                const p = playerMap.get(reqId);
                const label = p
                  ? formatPlayerDisplayName(p.name, p.nickname)
                  : '미배정';
                return (
                  <span
                    key={reqId}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-[#111827] px-2.5 py-1 font-mono tabular-nums"
                  >
                    <span
                      className={`font-semibold ${
                        info.requesterTeam === 1
                          ? 'text-sky-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {info.requesterTeam}팀
                    </span>
                    <span className="font-sans font-medium text-slate-100">
                      {label}
                    </span>
                    <span className="font-bold text-amber-300">
                      토탈 {info.totalPoints.toLocaleString('ko-KR')} Point
                    </span>
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Side Game Table */}
      <div className="overflow-x-auto">
        {sideBets.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-slate-500">
            등록된 사이드 게임이 없습니다. 위에서 사이드 비용(Point)을 입력해
            신청하세요.
          </div>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0B0F17]/60 text-xs font-medium text-slate-400">
                <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">상태</th>
                <th className="py-2.5 px-3 whitespace-nowrap">
                  신청자 (신청자 토탈)
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap">
                  1인당 / 항목 토탈
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap">
                  수락자 (반대팀 수락 → 신청자 복수 확정)
                </th>
                <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                  자동 승패
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-xs">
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
                const selfAlreadyAccepted =
                  Boolean(currentUid) && bet.acceptorIds.includes(currentUid);
                const opposingPlayers =
                  bet.acceptorTeam === 1 ? team1Players : team2Players;

                const canSelectAcceptor =
                  isOpenVisitor ||
                  bet.requesterId === currentUid ||
                  Boolean(req?.isGuest) ||
                  isAdminActive;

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
                    <td className="py-3 pl-5 pr-3 whitespace-nowrap align-middle">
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
                          {confirmedCount}명 최종 수락
                        </span>
                      ) : appliedCount > 0 ? (
                        <span className="inline-flex items-center gap-1 font-medium text-sky-300 font-mono tabular-nums">
                          <Clock className="h-3.5 w-3.5" />
                          신청자 확인 대기 ({appliedCount}명)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-400">
                          <Clock className="h-3.5 w-3.5" />
                          반대팀 수락 대기
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap align-middle">
                      <div className="flex flex-col gap-1">
                        <div>
                          <span
                            className={`mr-1.5 font-mono font-semibold ${
                              bet.requesterTeam === 1
                                ? 'text-sky-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {bet.requesterTeam}팀
                          </span>
                          <span className="font-medium text-slate-100">
                            {req
                              ? formatPlayerDisplayName(req.name, req.nickname)
                              : '미배정'}
                          </span>
                        </div>
                        {reqTotalInfo && reqTotalInfo.totalPoints > 0 && (
                          <span className="inline-flex w-fit items-center rounded border border-amber-500/40 bg-amber-500/12 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                            신청자 토탈{' '}
                            {reqTotalInfo.totalPoints.toLocaleString('ko-KR')}{' '}
                            Point
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap align-middle">
                      <div className="flex flex-col gap-1">
                        <span className="font-semibold text-amber-300">
                          {formatSideCostPoint(bet.cost)}
                          {confirmedCount >= 2 && (
                            <span className="ml-1 text-[11px] font-normal text-slate-400">
                              (1인당)
                            </span>
                          )}
                        </span>
                        {rowTotalLabel && (
                          <span className="text-[11px] font-semibold text-amber-200/90">
                            항목 {rowTotalLabel}{' '}
                            <span className="font-normal text-slate-400">
                              (×{confirmedCount}명)
                            </span>
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-3 align-middle">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Step 1: Opposing team player clicks 수락 / 수락 취소 */}
                        {isOpposingSelf && (
                          <button
                            type="button"
                            onClick={() =>
                              onToggleSideBetAcceptor(bet.id, currentUid)
                            }
                            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                              selfAlreadyAccepted
                                ? 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                                : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                            }`}
                          >
                            {selfAlreadyAccepted ? '수락 취소' : '수락'}
                          </button>
                        )}

                        {/* Open visitor / Admin selector to toggle opposing-team acceptors without requiring login */}
                        {(isOpenVisitor || isAdminActive) &&
                          opposingPlayers.length > 0 && (
                            <select
                              aria-label={`${bet.acceptorTeam}팀 수락자 토글`}
                              value=""
                              onChange={(e) => {
                                const pid = e.target.value;
                                if (pid) {
                                  onToggleSideBetAcceptor(bet.id, pid);
                                }
                              }}
                              className="rounded-md border border-emerald-500/40 bg-[#0B0F17] px-2 py-1 text-[11px] font-medium text-emerald-300 focus:border-amber-500 focus:outline-none"
                            >
                              <option value="">
                                {bet.acceptorTeam}팀 수락 추가/취소
                              </option>
                              {opposingPlayers.map((op) => {
                                const accepted = bet.acceptorIds.includes(op.id);
                                return (
                                  <option key={op.id} value={op.id}>
                                    {accepted ? '✓ ' : '+ '}
                                    {formatPlayerDisplayName(
                                      op.name,
                                      op.nickname
                                    )}
                                    {accepted ? ' (취소)' : ' (수락)'}
                                  </option>
                                );
                              })}
                            </select>
                          )}

                        {/* Step 2: List of opposing players who clicked 수락 -> Requester clicks to confirm multiple */}
                        {bet.acceptorIds.length === 0 ? (
                          <span className="text-slate-500">
                            {bet.acceptorTeam}팀 수락 대기중
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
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
                                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs transition-colors whitespace-nowrap ${
                                    isChosen
                                      ? 'border-amber-400/80 bg-amber-500/20 text-amber-200 font-semibold'
                                      : 'border-emerald-500/45 bg-emerald-500/10 text-emerald-200 hover:border-amber-400/70 hover:bg-amber-500/15'
                                  }`}
                                  title={
                                    isChosen
                                      ? '클릭하여 최종 수락 해제'
                                      : '클릭하여 신청자 최종 수락 (복수 선택 가능)'
                                  }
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
                                        : 'text-emerald-300'
                                    }`}
                                  >
                                    {isChosen ? '확정' : '수락하기'}
                                  </span>
                                </button>
                              ) : (
                                <span
                                  key={aid}
                                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs whitespace-nowrap ${
                                    isChosen
                                      ? 'border-amber-400/60 bg-amber-500/15 text-amber-200 font-semibold'
                                      : 'border-slate-700 bg-[#0B0F17] text-slate-300'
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
                                    {isChosen ? '최종 수락' : '대기중'}
                                  </span>
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap align-middle">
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
        )}
      </div>
    </section>
  );
};
