import React, { useState } from 'react';
import {
  Download,
  History,
  KeyRound,
  Lock,
  RotateCcw,
  Shield,
  ShieldOff,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { AdminRecord, AppState, Grade, Player } from '../types/aram';
import { formatPlayerDisplayName } from '../utils/grades';
import { GradeBadge, GradeInlineSelect } from './GradeBadge';

interface AdminViewProps {
  currentUid: string;
  adminUnlocked: boolean;
  adminMode: boolean;
  onRequestUnlock: () => void;
  onToggleAdminMode: (next: boolean) => void;
  onLockAdminMode: () => void;
  players: Player[];
  admins: AdminRecord[];
  state: AppState;
  onUpdatePlayer: (
    id: string,
    updates: Partial<Pick<Player, 'name' | 'nickname' | 'grade'>>
  ) => void;
  onDeletePlayer: (id: string) => void;
  onClearAllMatches: () => void;
  onResetAllStats: () => void;
  onResetPlayerStats: (playerId: string) => void;
  onGrantAdmin: (uid: string) => void;
  onRevokeAdmin: (uid: string) => void;
}

export const AdminView: React.FC<AdminViewProps> = ({
  currentUid,
  adminUnlocked,
  adminMode,
  onRequestUnlock,
  onToggleAdminMode,
  onLockAdminMode,
  players,
  admins,
  state,
  onUpdatePlayer,
  onDeletePlayer,
  onClearAllMatches,
  onResetAllStats,
  onResetPlayerStats,
  onGrantAdmin,
  onRevokeAdmin,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmResetId, setConfirmResetId] = useState<string | null>(null);
  const [confirmClearMatches, setConfirmClearMatches] = useState(false);
  const [confirmResetAllStats, setConfirmResetAllStats] = useState(false);

  const isUnlockedAndActive = adminUnlocked && adminMode;
  const adminUidSet = new Set(admins.map((a) => a.uid));

  const handleDownloadBackup = () => {
    const serialized = JSON.stringify(state, null, 2);
    const blob = new Blob([serialized], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aram-custom-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!adminUnlocked) {
    return (
      <section className="mx-auto max-w-md rounded-xl border border-slate-800 bg-[#111827] p-7 text-center space-y-4">
        <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
          <Lock className="h-5 w-5" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-base font-semibold text-slate-100">
            관리자 모드 잠금됨
          </h2>
          <p className="text-xs leading-relaxed text-slate-400">
            관리자 계정으로 로그인되었습니다. 비밀번호를 입력하면 전적 기록 지우기, 승률 통계 지우기, 일반 계정 지우기를 실행할 수 있습니다.
          </p>
        </div>
        <button
          type="button"
          onClick={onRequestUnlock}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
        >
          <KeyRound className="h-4 w-4" />
          관리자 비밀번호 입력하기
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Admin Mode Switch Card */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#111827] px-6 py-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-amber-400" />
            <h2 className="text-base font-semibold text-slate-100">
              관리자 모드 제어판
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            관리자 모드는 지정된 본인 계정 전용입니다. 켜져 있을 때 전적 기록 지우기, 승률 통계 지우기, 일반 계정 지우기를 실행할 수 있습니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            JSON 내보내기
          </button>
          <button
            type="button"
            onClick={() => onToggleAdminMode(!adminMode)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              adminMode
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            {adminMode ? '관리자 모드 ON' : '관리자 모드 OFF'}
          </button>
          <button
            type="button"
            onClick={onLockAdminMode}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap"
            title="비밀번호 다시 잠그기"
          >
            <Lock className="h-3.5 w-3.5" />
            잠금
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Admin Destructive Controls: 전적 기록 지우기 / 승률 통계 지우기 */}
        <section className="lg:col-span-4 rounded-xl border border-rose-500/25 bg-[#111827] p-5 space-y-4">
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-slate-100">
              데이터 초기화 (관리자 전용)
            </h3>
            <p className="text-xs text-slate-400">
              일반 모드에서는 사용할 수 없는 전적 기록 및 승률 통계 초기화 기능입니다.
            </p>
          </div>

          <div className="space-y-3">
            {/* 전적 기록 지우기 */}
            <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <History className="h-3.5 w-3.5 text-rose-400" />
                  전적 기록 지우기
                </div>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {state.matches.length}경기
                </span>
              </div>
              {confirmClearMatches ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!isUnlockedAndActive || state.matches.length === 0}
                    onClick={() => {
                      onClearAllMatches();
                      setConfirmClearMatches(false);
                    }}
                    className="flex-1 rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-40"
                  >
                    전체 전적 삭제 확인
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearMatches(false)}
                    className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                  >
                    취소
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!isUnlockedAndActive || state.matches.length === 0}
                  onClick={() => setConfirmClearMatches(true)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  저장된 전적 모두 지우기
                </button>
              )}
            </div>

            {/* 승률 통계 지우기 */}
            <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
                  승률 통계 지우기
                </div>
                <span className="font-mono text-[11px] text-slate-400">
                  개인/전체
                </span>
              </div>
              {confirmResetAllStats ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!isUnlockedAndActive}
                    onClick={() => {
                      onResetAllStats();
                      setConfirmResetAllStats(false);
                    }}
                    className="flex-1 rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-40"
                  >
                    승률 초기화 확인
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetAllStats(false)}
                    className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                  >
                    취소
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!isUnlockedAndActive}
                  onClick={() => setConfirmResetAllStats(true)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  전체 승률 통계 지우기
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Account Deletion, Stats Reset & Admin Role Management Table */}
        <section className="lg:col-span-8 rounded-xl border border-slate-800 bg-[#111827] overflow-hidden">
          <div className="border-b border-slate-800 px-5 py-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-100">
                계정 관리 · 개인 통계 지우기 ({players.length}명)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                관리자 모드는 지정된 본인 계정만 접근할 수 있으며, 일반 계정 삭제와 등급 조정·승률 통계 초기화를 실행할 수 있습니다.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0B0F17]/60 text-xs font-medium text-slate-400">
                  <th className="py-2.5 pl-5 pr-3">등급</th>
                  <th className="py-2.5 px-3">이름 (닉네임)</th>
                  <th className="py-2.5 px-3">계정 구분</th>
                  <th className="py-2.5 px-3">관리자 권한</th>
                  <th className="py-2.5 px-3 text-right">승률 통계</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">계정 지우기</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-xs">
                {players.map((p) => {
                  const isSelf = p.id === currentUid;
                  const hasAdminRole = adminUidSet.has(p.id);
                  const isDeleting = confirmDeleteId === p.id;
                  const isResetting = confirmResetId === p.id;

                  return (
                    <tr
                      key={p.id}
                      className="transition-colors hover:bg-slate-800/30"
                    >
                      <td className="py-3 pl-5 pr-3">
                        {isUnlockedAndActive ? (
                          <GradeInlineSelect
                            value={p.grade}
                            onChange={(nextGrade) =>
                              onUpdatePlayer(p.id, { grade: nextGrade })
                            }
                          />
                        ) : (
                          <GradeBadge grade={p.grade} />
                        )}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-100">
                        {formatPlayerDisplayName(p.name, p.nickname)}
                        {isSelf && (
                          <span className="ml-1.5 text-[11px] text-amber-300">
                            (본인)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-400">
                        {p.isGuest ? '게스트 (미가입)' : '가입 회원'}
                      </td>
                      <td className="py-3 px-3">
                        {isSelf ? (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-300">
                            <UserCheck className="h-3.5 w-3.5" />
                            단독 관리자
                          </span>
                        ) : hasAdminRole ? (
                          <button
                            type="button"
                            disabled={!isUnlockedAndActive}
                            onClick={() => onRevokeAdmin(p.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20 disabled:opacity-40"
                          >
                            <ShieldOff className="h-3 w-3" />
                            이전 권한 정리
                          </button>
                        ) : (
                          <span className="text-slate-500">접근 불가</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        {isResetting ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onResetPlayerStats(p.id);
                                setConfirmResetId(null);
                              }}
                              className="rounded bg-amber-500 px-2 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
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
                            disabled={!isUnlockedAndActive}
                            onClick={() => setConfirmResetId(p.id)}
                            className="rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:border-amber-500/50 hover:text-amber-300 disabled:opacity-30"
                          >
                            통계 지우기
                          </button>
                        )}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        {isSelf ? (
                          <span className="text-slate-600">-</span>
                        ) : isDeleting ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onDeletePlayer(p.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-500"
                            >
                              삭제
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                            >
                              취소
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!isUnlockedAndActive}
                            onClick={() => setConfirmDeleteId(p.id)}
                            className="rounded p-1 text-slate-500 transition-colors hover:bg-slate-800 hover:text-rose-400 disabled:opacity-30"
                            title="계정 지우기"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
