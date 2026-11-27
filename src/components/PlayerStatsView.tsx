import React, { useMemo, useState } from 'react';
import { ArrowDownUp, RotateCcw, Search, Trophy } from 'lucide-react';
import { Grade, Player, PlayerStats } from '../types/aram';
import { formatPlayerDisplayName, getGradeScore } from '../utils/grades';
import { GradeBadge, GradeInlineSelect } from './GradeBadge';

interface PlayerStatsViewProps {
  players: Player[];
  statsMap: Map<string, PlayerStats>;
  isAdminActive: boolean;
  onUpdatePlayer: (
    id: string,
    updates: Partial<Pick<Player, 'name' | 'nickname' | 'grade'>>
  ) => void;
  onResetPlayerStats: (playerId: string) => void;
  onResetAllStats: () => void;
  onSelectPlayer: (playerId: string) => void;
  onGoToDraft: () => void;
}

type SortKey = 'winrate' | 'wins' | 'games' | 'grade' | 'name';

export const PlayerStatsView: React.FC<PlayerStatsViewProps> = ({
  players,
  statsMap,
  isAdminActive,
  onUpdatePlayer,
  onResetPlayerStats,
  onResetAllStats,
  onSelectPlayer,
  onGoToDraft,
}) => {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('winrate');
  const [sortAsc, setSortAsc] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [confirmResetId, setConfirmResetId] = useState<string | null>(null);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(key === 'name');
    }
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? players.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.nickname.toLowerCase().includes(q)
        )
      : [...players];

    filtered.sort((a, b) => {
      const sa = statsMap.get(a.id);
      const sb = statsMap.get(b.id);
      let cmp = 0;

      if (sortKey === 'winrate') {
        const ra = sa?.totalSeries ? sa.seriesWinRate : -1;
        const rb = sb?.totalSeries ? sb.seriesWinRate : -1;
        cmp = rb - ra;
        if (cmp === 0) cmp = (sb?.seriesWins ?? 0) - (sa?.seriesWins ?? 0);
      } else if (sortKey === 'wins') {
        cmp = (sb?.seriesWins ?? 0) - (sa?.seriesWins ?? 0);
      } else if (sortKey === 'games') {
        cmp = (sb?.totalSeries ?? 0) - (sa?.totalSeries ?? 0);
      } else if (sortKey === 'grade') {
        cmp = getGradeScore(b.grade) - getGradeScore(a.grade);
      } else if (sortKey === 'name') {
        cmp = a.name.localeCompare(b.name, 'ko');
      }

      return sortAsc ? -cmp : cmp;
    });

    return filtered;
  }, [players, statsMap, search, sortKey, sortAsc]);

  if (players.length === 0) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#111827] px-6 py-16 text-center space-y-3">
        <Trophy className="mx-auto h-9 w-9 text-slate-600" />
        <h2 className="text-base font-semibold text-slate-200">
          등록된 참가자가 없습니다
        </h2>
        <p className="text-sm text-slate-400">
          드래프트 화면에서 인원을 추가하고 3판 2선승 매치를 진행하면 개인별 승률이 자동 집계됩니다.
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
    <section className="rounded-xl border border-slate-800/90 bg-[#111827] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            참가자별 개인 승률 통계
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            3판 2선승 시리즈 기준 승률과 세트별 승률이 실시간으로 계산됩니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isAdminActive &&
            (confirmResetAll ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onResetAllStats();
                    setConfirmResetAll(false);
                  }}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap"
                >
                  전체 승률 통계 지우기 확인
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetAll(false)}
                  className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap"
                >
                  취소
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmResetAll(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                승률 통계 전체 지우기 (관리자)
              </button>
            ))}

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="이름 또는 닉네임 검색..."
              className="w-full rounded-lg border border-slate-800 bg-[#0B0F17] py-1.5 pl-8 pr-3 text-xs text-slate-200 placeholder:text-slate-500 focus:border-amber-500/60 focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-800 bg-[#0B0F17]/60 text-xs font-medium text-slate-400">
              <th className="py-3 pl-5 pr-3 w-14">순위</th>
              <th className="py-3 px-3 w-24">
                <button
                  type="button"
                  onClick={() => handleSort('grade')}
                  className="inline-flex items-center gap-1 hover:text-slate-200"
                >
                  등급 <ArrowDownUp className="h-3 w-3" />
                </button>
              </th>
              <th className="py-3 px-3">
                <button
                  type="button"
                  onClick={() => handleSort('name')}
                  className="inline-flex items-center gap-1 hover:text-slate-200"
                >
                  이름 (닉네임) <ArrowDownUp className="h-3 w-3" />
                </button>
              </th>
              <th className="py-3 px-3 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('games')}
                  className="inline-flex items-center gap-1 hover:text-slate-200"
                >
                  매치 전적 <ArrowDownUp className="h-3 w-3" />
                </button>
              </th>
              <th className="py-3 px-3 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('winrate')}
                  className="inline-flex items-center gap-1 hover:text-slate-200"
                >
                  매치 승률 <ArrowDownUp className="h-3 w-3" />
                </button>
              </th>
              <th className="py-3 px-3 text-right">세트 전적</th>
              <th className="py-3 px-3 text-right">최근 5경기</th>
              {isAdminActive && (
                <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                  통계 지우기
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 text-sm">
            {rows.map((player, idx) => {
              const st = statsMap.get(player.id);
              const totalSeries = st?.totalSeries ?? 0;
              const winRate = st?.seriesWinRate ?? 0;
              const totalSets = st?.totalSets ?? 0;
              const isConfirming = confirmResetId === player.id;

              return (
                <tr
                  key={player.id}
                  className="transition-colors hover:bg-slate-800/30"
                >
                  <td className="py-3 pl-5 pr-3 font-mono text-xs text-slate-400 tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="py-3 px-3">
                    {player.isGuest || isAdminActive ? (
                      <GradeInlineSelect
                        value={player.grade}
                        onChange={(nextGrade: Grade) =>
                          onUpdatePlayer(player.id, { grade: nextGrade })
                        }
                      />
                    ) : (
                      <GradeBadge grade={player.grade} />
                    )}
                  </td>
                  <td className="py-3 px-3 font-medium text-slate-100">
                    <button
                      type="button"
                      onClick={() => onSelectPlayer(player.id)}
                      className="text-left transition-colors hover:text-amber-300 hover:underline underline-offset-2"
                      title="클릭하여 오늘의 승률 및 누적 승률 보기"
                    >
                      {formatPlayerDisplayName(player.name, player.nickname)}
                    </button>
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs text-slate-300 tabular-nums whitespace-nowrap">
                    {totalSeries > 0
                      ? `${st?.seriesWins}승 ${st?.seriesLosses}패 (${totalSeries}전)`
                      : '0전'}
                  </td>
                  <td className="py-3 px-3 text-right">
                    {totalSeries > 0 ? (
                      <div className="inline-flex items-center justify-end gap-2.5">
                        <div className="hidden sm:block h-1.5 w-20 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full rounded-full ${
                              winRate >= 60
                                ? 'bg-amber-400'
                                : winRate >= 50
                                ? 'bg-sky-400'
                                : 'bg-slate-500'
                            }`}
                            style={{ width: `${Math.min(100, winRate)}%` }}
                          />
                        </div>
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums w-12 text-right ${
                            winRate >= 60
                              ? 'text-amber-300'
                              : winRate >= 50
                              ? 'text-sky-300'
                              : 'text-slate-300'
                          }`}
                        >
                          {winRate.toFixed(1)}%
                        </span>
                      </div>
                    ) : (
                      <span className="font-mono text-xs text-slate-500">-</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
                    {totalSets > 0
                      ? `${st?.setWins}승 ${st?.setLosses}패 (${st?.setWinRate.toFixed(0)}%)`
                      : '-'}
                  </td>
                  <td className="py-3 px-3 text-right">
                    {st && st.recentForm.length > 0 ? (
                      <div className="inline-flex items-center gap-1 font-mono text-xs">
                        {st.recentForm.map((res, i) => (
                          <span
                            key={i}
                            className={`inline-flex h-5 w-5 items-center justify-center rounded border text-[11px] font-bold ${
                              res === 'W'
                                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                            }`}
                          >
                            {res === 'W' ? '승' : '패'}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="font-mono text-xs text-slate-500">-</span>
                    )}
                  </td>
                  {isAdminActive && (
                    <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                      {isConfirming ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onResetPlayerStats(player.id);
                              setConfirmResetId(null);
                            }}
                            className="rounded bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-500"
                          >
                            초기화
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmResetId(null)}
                            className="rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                          >
                            취소
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmResetId(player.id)}
                          className="rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 transition-colors hover:border-rose-500/50 hover:text-rose-300"
                        >
                          통계 지우기
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};
