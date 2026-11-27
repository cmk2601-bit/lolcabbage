import React from 'react';
import { Calendar, Trophy, X } from 'lucide-react';
import { MatchRecord, Player, PlayerStats } from '../types/aram';
import {
  formatPlayerDisplayName,
  formatStakeDisplay,
  getSeriesScore,
  isSameLocalDay,
} from '../utils/grades';
import { GradeBadge } from './GradeBadge';

interface PlayerDetailModalProps {
  player: Player | null;
  todayStats: PlayerStats | undefined;
  totalStats: PlayerStats | undefined;
  matches: MatchRecord[];
  onClose: () => void;
}

export const PlayerDetailModal: React.FC<PlayerDetailModalProps> = ({
  player,
  todayStats,
  totalStats,
  matches,
  onClose,
}) => {
  if (!player) return null;

  const nowTs = Date.now();
  const todayDateLabel = new Date(nowTs).toLocaleDateString('ko-KR', {
    month: 'long',
    day: 'numeric',
  });

  const playerMatches = matches.filter(
    (m) => m.team1Ids.includes(player.id) || m.team2Ids.includes(player.id)
  );

  const renderStatCard = (
    title: string,
    subtitle: string,
    stats: PlayerStats | undefined,
    accentClass: string
  ) => {
    const hasGames = stats && stats.totalSeries > 0;
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0B0F17] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-300">{title}</span>
          <span className="text-[11px] text-slate-500">{subtitle}</span>
        </div>

        {hasGames ? (
          <>
            <div className="flex items-baseline justify-between">
              <span
                className={`font-mono text-2xl font-bold tabular-nums ${accentClass}`}
              >
                {stats.seriesWinRate.toFixed(1)}%
              </span>
              <span className="font-mono text-xs text-slate-300 tabular-nums">
                {stats.seriesWins}승 {stats.seriesLosses}패 ({stats.totalSeries}전)
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-amber-400 transition-all"
                style={{ width: `${Math.min(100, stats.seriesWinRate)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums pt-0.5">
              <span>세트 승률 {stats.setWinRate.toFixed(0)}%</span>
              <span>
                {stats.setWins}승 {stats.setLosses}패
              </span>
            </div>
          </>
        ) : (
          <div className="py-3 text-center text-xs text-slate-500">
            기록된 경기가 없습니다 (0전)
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-detail-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-800 bg-[#111827] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <GradeBadge grade={player.grade} />
            <div className="min-w-0">
              <h2
                id="player-detail-title"
                className="truncate text-base font-semibold text-slate-100"
              >
                {formatPlayerDisplayName(player.name, player.nickname)}
              </h2>
              <p className="text-xs text-slate-400">
                오늘의 승률 및 누적 개인 전적
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5">
          {/* Today vs Cumulative */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {renderStatCard(
              '오늘의 승률',
              todayDateLabel,
              todayStats,
              'text-amber-300'
            )}
            {renderStatCard(
              '누적 승률',
              '전체 기록',
              totalStats,
              'text-sky-300'
            )}
          </div>

          {/* Match List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                참여 매치 기록 ({playerMatches.length}경기)
              </h3>
            </div>

            {playerMatches.length === 0 ? (
              <div className="rounded-lg border border-slate-800 bg-[#0B0F17] py-6 text-center text-xs text-slate-500">
                아직 완료된 매치 기록이 없습니다.
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#0B0F17]">
                {playerMatches.slice(0, 15).map((m) => {
                  const inTeam1 = m.team1Ids.includes(player.id);
                  const myTeam = inTeam1 ? 1 : 2;
                  const won = m.winner === myTeam;
                  const { team1Wins, team2Wins } = getSeriesScore(m.sets);
                  const isToday = isSameLocalDay(m.playedAt, nowTs);
                  const dateText = new Date(m.playedAt).toLocaleString('ko-KR', {
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  return (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span
                          className={`inline-flex h-5 w-6 items-center justify-center rounded font-mono text-[11px] font-bold shrink-0 ${
                            won
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {won ? '승' : '패'}
                        </span>
                        <span className="font-mono text-slate-300">
                          3판2선 · {m.format}:{m.format}
                        </span>
                        <span className="font-mono font-semibold text-slate-200 tabular-nums">
                          ({team1Wins}:{team2Wins})
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[10px]">
                          {m.sets.map((s, sIdx) =>
                            s === null ? null : (
                              <span
                                key={sIdx}
                                className={`rounded px-1 py-0.5 ${
                                  s === myTeam
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-rose-500/15 text-rose-300'
                                }`}
                              >
                                {sIdx + 1}셋{s === myTeam ? '승' : '패'}
                              </span>
                            )
                          )}
                        </span>
                        {m.mainStake && (
                          <span className="font-mono text-amber-300 truncate">
                            · {formatStakeDisplay(m.mainStake)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                        {isToday && (
                          <span className="text-amber-300 font-semibold">
                            오늘
                          </span>
                        )}
                        <span>{dateText}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
