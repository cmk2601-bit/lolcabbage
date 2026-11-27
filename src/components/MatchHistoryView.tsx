import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, History, Trash2, Trophy } from 'lucide-react';
import { MatchRecord } from '../types/aram';
import {
  formatPlayerDisplayName,
  formatSideCostPoint,
  formatStakeDisplay,
  formatTotalSideCostPoint,
  getSeriesScore,
} from '../utils/grades';
import { GradeBadge } from './GradeBadge';

interface MatchHistoryViewProps {
  matches: MatchRecord[];
  isAdminActive: boolean;
  onDeleteMatch: (matchId: string) => void;
  onClearAllMatches: () => void;
  onGoToDraft: () => void;
}

export const MatchHistoryView: React.FC<MatchHistoryViewProps> = ({
  matches,
  isAdminActive,
  onDeleteMatch,
  onClearAllMatches,
  onGoToDraft,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Default: expand the most recent BO3 game so details are immediately visible while older games stay neatly grouped
  useEffect(() => {
    if (matches.length === 0) return;
    setExpandedIds((prev) => {
      if (Object.keys(prev).length > 0) return prev;
      return { [matches[0].id]: true };
    });
  }, [matches]);

  const toggleExpanded = (matchId: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [matchId]: !prev[matchId],
    }));
  };

  const allExpanded =
    matches.length > 0 && matches.every((m) => Boolean(expandedIds[m.id]));

  const handleToggleExpandAll = () => {
    if (allExpanded) {
      setExpandedIds({});
    } else {
      const next: Record<string, boolean> = {};
      for (const m of matches) {
        next[m.id] = true;
      }
      setExpandedIds(next);
    }
  };

  const formatTimestamp = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleString('ko-KR', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (matches.length === 0) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#111827] px-6 py-16 text-center space-y-3">
        <History className="mx-auto h-9 w-9 text-slate-600" />
        <h2 className="text-base font-semibold text-slate-200">
          저장된 전적 기록이 없습니다
        </h2>
        <p className="text-sm text-slate-400">
          3판 2선승 매치에서 2승을 기록하면 1·2·3세트가 한 경기로 묶여 자동으로 저장됩니다.
        </p>
        <button
          type="button"
          onClick={onGoToDraft}
          className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
        >
          드래프트로 이동
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            3판 2선승 매치 전적 ({matches.length}경기)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            각 3판 2선승 경기가 1·2·3세트 결과와 함께 한 게임으로 묶여 표시됩니다. 경기를 눌러 팀 구성과 사이드 내역을 펼쳐볼 수 있습니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleExpandAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 whitespace-nowrap"
          >
            {allExpanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                전체 접기
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                전체 펼치기
              </>
            )}
          </button>

          {isAdminActive &&
            (confirmClearAll ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAllMatches();
                    setConfirmClearAll(false);
                  }}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap"
                >
                  전체 전적 삭제 확인
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap"
                >
                  취소
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                전체 전적 지우기 (관리자)
              </button>
            ))}
        </div>
      </div>

      <div className="space-y-3">
        {matches.map((match, idx) => {
          const { team1Wins, team2Wins } = getSeriesScore(match.sets);
          const isTeam1Winner = match.winner === 1;
          const isConfirming = confirmDeleteId === match.id;
          const isExpanded = Boolean(expandedIds[match.id]);
          const formattedStake = formatStakeDisplay(match.mainStake);
          const gameNumber = matches.length - idx;
          const sideBetCount = match.sideBets?.length ?? 0;

          return (
            <article
              key={match.id}
              className="rounded-xl border border-slate-800/90 bg-[#111827] overflow-hidden"
            >
              {/* Unified BO3 1-Game Summary Header */}
              <div className="px-3.5 sm:px-5 py-3 sm:py-4 space-y-2.5 sm:space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => toggleExpanded(match.id)}
                    className="flex flex-1 flex-wrap items-center gap-x-2 sm:gap-x-3 gap-y-1 text-left min-w-0 group"
                  >
                    <span className="inline-flex items-center rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 font-mono text-xs font-bold text-amber-300 tabular-nums shrink-0">
                      #{gameNumber} 경기
                    </span>

                    <span className="font-mono text-xs font-semibold text-slate-200 whitespace-nowrap">
                      3판 2선승 · {match.format}:{match.format}
                    </span>

                    <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-[#0B0F17] px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums whitespace-nowrap">
                      <span className="text-sky-400">1팀 {team1Wins}</span>
                      <span className="text-slate-600">:</span>
                      <span className="text-rose-400">{team2Wins} 2팀</span>
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap ${
                        isTeam1Winner ? 'text-sky-300' : 'text-rose-300'
                      }`}
                    >
                      <Trophy className="h-3.5 w-3.5 text-amber-400" />
                      {match.winner}팀 최종 승리
                    </span>

                    {formattedStake && (
                      <span className="font-mono text-xs font-semibold text-amber-200 tabular-nums whitespace-nowrap">
                        메인 {formattedStake}
                      </span>
                    )}

                    <span className="font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                      {formatTimestamp(match.playedAt)}
                    </span>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleExpanded(match.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-[#0B0F17] px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:border-slate-500 hover:text-slate-100 whitespace-nowrap"
                    >
                      {isExpanded ? (
                        <>
                          <span>상세 접기</span>
                          <ChevronUp className="h-3.5 w-3.5" />
                        </>
                      ) : (
                        <>
                          <span>팀·사이드 보기</span>
                          <ChevronDown className="h-3.5 w-3.5" />
                        </>
                      )}
                    </button>

                    {isAdminActive &&
                      (isConfirming ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteMatch(match.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-500"
                          >
                            삭제 확인
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
                          >
                            취소
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(match.id)}
                          className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-800 hover:text-rose-400"
                          title="이 경기 전적 삭제"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ))}
                  </div>
                </div>

                {/* Bundled 1세트 · 2세트 · 3세트 Strip (Always Visible inside the 1-Game BO3 Card) */}
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2 pt-0.5">
                  {[0, 1, 2].map((setIdx) => {
                    const winner = match.sets[setIdx];
                    const isSetTeam1 = winner === 1;
                    const isSetTeam2 = winner === 2;

                    return (
                      <div
                        key={setIdx}
                        className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2 rounded-lg border px-2 sm:px-3 py-1.5 sm:py-2 text-xs ${
                          isSetTeam1
                            ? 'border-sky-500/35 bg-sky-500/8'
                            : isSetTeam2
                            ? 'border-rose-500/35 bg-rose-500/8'
                            : 'border-slate-800/80 bg-[#0B0F17]/60'
                        }`}
                      >
                        <span className="font-mono text-[11px] font-medium text-slate-400 whitespace-nowrap">
                          {setIdx + 1}세트
                        </span>
                        {winner === null ? (
                          <span className="text-[11px] text-slate-500 whitespace-nowrap">
                            미진행
                          </span>
                        ) : (
                          <span
                            className={`font-mono text-xs font-bold whitespace-nowrap ${
                              isSetTeam1 ? 'text-sky-300' : 'text-rose-300'
                            }`}
                          >
                            {winner}팀 승
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {!isExpanded && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                      <span className="truncate">
                        <strong className="text-sky-400 font-semibold">1팀</strong>{' '}
                        {match.team1Snapshot
                          .map((p) => formatPlayerDisplayName(p.name, p.nickname))
                          .join(', ')}
                      </span>
                      <span className="text-slate-600">vs</span>
                      <span className="truncate">
                        <strong className="text-rose-400 font-semibold">2팀</strong>{' '}
                        {match.team2Snapshot
                          .map((p) => formatPlayerDisplayName(p.name, p.nickname))
                          .join(', ')}
                      </span>
                    </div>
                    {sideBetCount > 0 && (
                      <span className="font-mono text-amber-300/90 shrink-0 tabular-nums">
                        사이드 {sideBetCount}건
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Expanded Details: Team Rosters + Side Bets */}
              {isExpanded && (
                <>
                  <div className="grid grid-cols-1 divide-y divide-slate-800/70 border-t border-slate-800/80 md:grid-cols-2 md:divide-x md:divide-y-0">
                    <div className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-sky-400">
                          1팀 (블루) · {isTeam1Winner ? '최종 승리' : '패배'}
                        </span>
                        <span className="font-mono text-xs text-slate-400 tabular-nums">
                          {team1Wins}세트 승
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {match.team1Snapshot.map((p) => (
                          <div
                            key={p.id}
                            className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#0B0F17] px-2 py-1 text-xs text-slate-200"
                          >
                            <GradeBadge grade={p.grade} size="sm" />
                            <span>
                              {formatPlayerDisplayName(p.name, p.nickname)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-rose-400">
                          2팀 (레드) · {!isTeam1Winner ? '최종 승리' : '패배'}
                        </span>
                        <span className="font-mono text-xs text-slate-400 tabular-nums">
                          {team2Wins}세트 승
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {match.team2Snapshot.map((p) => (
                          <div
                            key={p.id}
                            className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#0B0F17] px-2 py-1 text-xs text-slate-200"
                          >
                            <GradeBadge grade={p.grade} size="sm" />
                            <span>
                              {formatPlayerDisplayName(p.name, p.nickname)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {match.sideBets && match.sideBets.length > 0 && (
                    <div className="border-t border-slate-800/80 bg-[#0B0F17]/50 px-3.5 sm:px-5 py-3 space-y-2">
                      <div className="text-xs font-medium text-slate-400">
                        사이드 게임 내역 ({match.sideBets.length}건)
                      </div>
                      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                        {match.sideBets.map((bet) => {
                          const acceptors =
                            Array.isArray(bet.acceptorNames) &&
                            bet.acceptorNames.length > 0
                              ? bet.acceptorNames
                              : bet.acceptorName
                              ? [bet.acceptorName]
                              : [];

                          return (
                            <div
                              key={bet.id}
                              className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 sm:gap-2 rounded-md border border-slate-800 bg-[#111827] px-2.5 sm:px-3 py-2 text-xs"
                            >
                              <div className="min-w-0 truncate text-slate-200">
                                <span
                                  className={`font-mono font-semibold ${
                                    bet.requesterTeam === 1
                                      ? 'text-sky-400'
                                      : 'text-rose-400'
                                  }`}
                                >
                                  {bet.requesterTeam}팀
                                </span>{' '}
                                {bet.requesterName}
                                <span className="mx-1.5 text-slate-500">
                                  vs
                                </span>
                                {acceptors.length > 0 ? (
                                  <>
                                    <span
                                      className={`font-mono font-semibold ${
                                        bet.acceptorTeam === 1
                                          ? 'text-sky-400'
                                          : 'text-rose-400'
                                      }`}
                                    >
                                      {bet.acceptorTeam}팀
                                    </span>{' '}
                                    {acceptors.join(', ')}
                                  </>
                                ) : (
                                  <span className="text-slate-500">미수락</span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                                <span className="font-semibold text-amber-300">
                                  {formatSideCostPoint(bet.cost)}
                                </span>
                                {acceptors.length >= 2 &&
                                  formatTotalSideCostPoint(
                                    bet.cost,
                                    acceptors.length
                                  ) && (
                                    <span className="rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-bold text-amber-200">
                                      총{' '}
                                      {formatTotalSideCostPoint(
                                        bet.cost,
                                        acceptors.length
                                      )}
                                    </span>
                                  )}
                                {bet.winnerSide && (
                                  <span className="text-[11px] font-semibold text-emerald-400">
                                    {bet.winnerSide === 'requester'
                                      ? '신청자 승'
                                      : '수락자 승'}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
};
