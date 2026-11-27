import React from 'react';
import { ArrowRight, Check, Crown, Scale, Users, X } from 'lucide-react';
import { DraftPickMode, MatchFormat, Player } from '../types/aram';
import { formatPlayerDisplayName } from '../utils/grades';
import { GradeBadge } from './GradeBadge';

interface DraftModeModalProps {
  open: boolean;
  onClose: () => void;
  format: MatchFormat;
  draftMode: DraftPickMode;
  team1Captain: Player;
  team2Captain: Player;
  canChooseMode: boolean;
  onSelectMode: (mode: DraftPickMode) => void;
  onConfirmMode: () => void;
}

export const DraftModeModal: React.FC<DraftModeModalProps> = ({
  open,
  onClose,
  format,
  draftMode,
  team1Captain,
  team2Captain,
  canChooseMode,
  onSelectMode,
  onConfirmMode,
}) => {
  if (!open) return null;

  const snakePreview =
    format === 3
      ? '승자 1명 → 패자 2명 → 승자 1명'
      : format === 4
      ? '승자 1명 → 패자 2명 → 승자 2명 → 패자 1명'
      : '승자 1명 → 패자 2명 → 승자 2명 → 패자 2명 → 승자 1명';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-2.5 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="draft-mode-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-2xl border-2 border-amber-400/45 bg-[#0D1322] shadow-[0_24px_80px_rgba(0,0,0,0.8)] overflow-hidden">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-slate-800 bg-[#111827] px-4 py-3 sm:px-5 sm:py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Crown className="h-5 w-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2
                id="draft-mode-modal-title"
                className="font-display text-sm sm:text-lg font-extrabold tracking-tight text-slate-100"
              >
                팀원 뽑기 진행 방식 선택
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400">
                1·2팀장이 정해졌습니다. 뽑기 방식을 고르면 바로 가위바위보 창이 열립니다.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0B0F17] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white whitespace-nowrap shrink-0"
          >
            <X className="h-3.5 w-3.5" />
            창 접기
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4 sm:space-y-5">
          {/* Captains Summary */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-500/35 bg-sky-500/8 px-4 py-3">
              <div className="flex items-center gap-2 min-w-0">
                <Crown className="h-4 w-4 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <span className="block text-[11px] font-bold text-sky-300">
                    1팀장 (블루)
                  </span>
                  <span className="block truncate text-sm font-semibold text-slate-100">
                    {formatPlayerDisplayName(
                      team1Captain.name,
                      team1Captain.nickname
                    )}
                  </span>
                </div>
              </div>
              <GradeBadge grade={team1Captain.grade} />
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/8 px-4 py-3">
              <div className="flex items-center gap-2 min-w-0">
                <Crown className="h-4 w-4 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <span className="block text-[11px] font-bold text-rose-300">
                    2팀장 (레드)
                  </span>
                  <span className="block truncate text-sm font-semibold text-slate-100">
                    {formatPlayerDisplayName(
                      team2Captain.name,
                      team2Captain.nickname
                    )}
                  </span>
                </div>
              </div>
              <GradeBadge grade={team2Captain.grade} />
            </div>
          </div>

          {/* Mode Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={!canChooseMode}
              onClick={() => onSelectMode('alternating')}
              className={`text-left rounded-xl border-2 p-4 transition-all space-y-2 disabled:cursor-not-allowed ${
                draftMode === 'alternating'
                  ? 'border-amber-400 bg-amber-500/12 shadow-[0_0_24px_rgba(245,158,11,0.14)]'
                  : 'border-slate-800 bg-[#0B0F17] hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-100">
                  <Users className="h-4 w-4 text-amber-400" />
                  1명씩 번갈아 뽑기
                </span>
                {draftMode === 'alternating' && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300">
                    <Check className="h-3.5 w-3.5" />
                    선택됨
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                가위바위보 승리 팀장부터 시작해서 1명씩 번갈아 팀원을 선택합니다.
              </p>
              <p className="font-mono text-[11px] font-semibold text-amber-200/90">
                승자 1명 → 패자 1명 → 승자 1명 → 패자 1명
              </p>
            </button>

            <button
              type="button"
              disabled={!canChooseMode}
              onClick={() => onSelectMode('snake')}
              className={`text-left rounded-xl border-2 p-4 transition-all space-y-2 disabled:cursor-not-allowed ${
                draftMode === 'snake'
                  ? 'border-amber-400 bg-amber-500/12 shadow-[0_0_24px_rgba(245,158,11,0.14)]'
                  : 'border-slate-800 bg-[#0B0F17] hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-100">
                  <Scale className="h-4 w-4 text-amber-400" />
                  공평 뽑기 (1-2-2-1)
                </span>
                {draftMode === 'snake' && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300">
                    <Check className="h-3.5 w-3.5" />
                    선택됨
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                선공 이점을 보정하기 위해 승자 1명 후 패자 2명, 이후 2명씩 번갈아 뽑습니다.
              </p>
              <p className="font-mono text-[11px] font-semibold text-amber-200/90">
                {snakePreview}
              </p>
            </button>
          </div>

          {/* Footer CTA */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B0F17] px-4 py-3">
            <p className="text-xs text-slate-400">
              {canChooseMode
                ? '팀 드래프트 화면의 참여자들에게 진행 방식과 가위바위보가 실시간 공유됩니다.'
                : '팀장 또는 관리자가 진행 방식을 확정하면 가위바위보 창이 실시간으로 열립니다.'}
            </p>
            <button
              type="button"
              disabled={!canChooseMode}
              onClick={onConfirmMode}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <span>선택 완료 · 가위바위보 시작</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
