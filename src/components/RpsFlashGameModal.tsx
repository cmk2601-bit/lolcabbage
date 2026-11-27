import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crown,
  Eye,
  Lock,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Player, RpsChoice, TeamSide } from '../types/aram';
import { formatPlayerDisplayName, getRpsChoiceLabel } from '../utils/grades';
import {
  playRpsPumpBeatSound,
  playRpsSelectSound,
  playRpsTieSound,
  playRpsWinSound,
} from '../utils/rpsSound';
import { GradeBadge } from './GradeBadge';

interface RpsFlashGameModalProps {
  open: boolean;
  onClose: () => void;
  onCloseForAll: () => void;
  currentUid: string;
  team1Captain: Player;
  team2Captain: Player;
  canDraftTeam1: boolean;
  canDraftTeam2: boolean;
  isAdminActive?: boolean;
  rpsTeam1Choice: RpsChoice | '';
  rpsTeam2Choice: RpsChoice | '';
  rpsLastTieText: string;
  rpsWinnerTeam: 0 | TeamSide;
  onSubmitRpsChoice: (team: TeamSide, choice: RpsChoice) => void;
}

type ArenaPhase = 'waiting' | 'pumping' | 'tie_reveal' | 'win_reveal';

function parseChoiceFromLabel(label: string): RpsChoice | null {
  const trimmed = label.trim();
  if (trimmed === '가위') return 'scissors';
  if (trimmed === '바위') return 'rock';
  if (trimmed === '보') return 'paper';
  return null;
}

function parseTieChoices(
  tieText: string
): { round: number; c1: RpsChoice; c2: RpsChoice } | null {
  if (!tieText) return null;
  const roundMatch = tieText.match(/^(\d+)차전/);
  const round = roundMatch ? Number(roundMatch[1]) : 1;
  const vsMatch = tieText.match(/(가위|바위|보)\s*vs\s*(가위|바위|보)/);
  if (!vsMatch) return null;
  const c1 = parseChoiceFromLabel(vsMatch[1]);
  const c2 = parseChoiceFromLabel(vsMatch[2]);
  if (!c1 || !c2) return null;
  return { round, c1, c2 };
}

const RpsHandArt: React.FC<{
  choice: RpsChoice;
  side: TeamSide;
  sizeClass?: string;
}> = ({ choice, side, sizeClass = 'h-24 w-24' }) => {
  const fillColor = side === 1 ? '#38BDF8' : '#FB7185';
  const shadeColor = side === 1 ? '#0284C7' : '#E11D48';
  const cuffColor = side === 1 ? '#0369A1' : '#BE123C';
  const flip = side === 2 ? 'scale(-1, 1)' : '';

  return (
    <svg
      viewBox="0 0 120 120"
      className={sizeClass}
      style={flip ? { transform: flip } : undefined}
      aria-hidden="true"
    >
      {/* Arcade cartoon hand outline style */}
      {choice === 'rock' && (
        <g stroke="#0F172A" strokeWidth="4.5" strokeLinejoin="round" strokeLinecap="round">
          {/* Cuff */}
          <rect x="16" y="48" width="18" height="34" rx="6" fill={cuffColor} />
          {/* Fist body */}
          <rect x="30" y="34" width="64" height="58" rx="22" fill={fillColor} />
          {/* Knuckle ridges */}
          <path d="M56 34 C64 34 68 48 56 50 L44 50" fill={shadeColor} />
          <path d="M70 36 C78 36 82 50 70 52 L56 52" fill={shadeColor} />
          <path d="M84 40 C92 40 94 56 82 58 L70 58" fill={shadeColor} />
          {/* Thumb tucked across */}
          <path
            d="M42 64 C42 54 64 52 72 60 C77 65 73 76 62 76 L44 76 Z"
            fill="#F8FAFC"
          />
          {/* Highlight */}
          <path
            d="M40 44 C48 39 58 39 64 41"
            fill="none"
            stroke="#E0F2FE"
            strokeWidth="3"
            opacity="0.7"
          />
        </g>
      )}

      {choice === 'scissors' && (
        <g stroke="#0F172A" strokeWidth="4.5" strokeLinejoin="round" strokeLinecap="round">
          {/* Cuff */}
          <rect x="14" y="54" width="18" height="32" rx="6" fill={cuffColor} />
          {/* Extended index & middle fingers forming V horizontally */}
          <rect x="58" y="30" width="48" height="17" rx="8.5" transform="rotate(-12 64 38)" fill={fillColor} />
          <rect x="58" y="52" width="48" height="17" rx="8.5" transform="rotate(10 64 60)" fill="#F8FAFC" />
          {/* Palm base */}
          <rect x="28" y="42" width="46" height="48" rx="18" fill={fillColor} />
          {/* Curled ring/pinky fingers */}
          <rect x="52" y="68" width="26" height="12" rx="6" fill={shadeColor} />
          <rect x="48" y="79" width="24" height="11" rx="5.5" fill={shadeColor} />
          {/* Thumb */}
          <path
            d="M44 52 C52 46 66 50 66 59 C66 66 56 69 44 66 Z"
            fill="#F8FAFC"
          />
        </g>
      )}

      {choice === 'paper' && (
        <g stroke="#0F172A" strokeWidth="4.5" strokeLinejoin="round" strokeLinecap="round">
          {/* Cuff */}
          <rect x="12" y="54" width="16" height="32" rx="6" fill={cuffColor} />
          {/* 4 Spread fingers */}
          <rect x="54" y="24" width="42" height="14" rx="7" transform="rotate(-14 58 31)" fill={fillColor} />
          <rect x="60" y="41" width="48" height="14" rx="7" transform="rotate(-3 62 48)" fill="#F8FAFC" />
          <rect x="59" y="58" width="46" height="14" rx="7" transform="rotate(6 62 65)" fill={fillColor} />
          <rect x="54" y="74" width="38" height="13" rx="6.5" transform="rotate(15 58 80)" fill={shadeColor} />
          {/* Thumb up */}
          <rect x="34" y="20" width="15" height="34" rx="7.5" transform="rotate(-22 42 42)" fill="#F8FAFC" />
          {/* Palm */}
          <rect x="26" y="42" width="44" height="48" rx="18" fill={fillColor} />
          {/* Palm crease */}
          <path
            d="M42 56 C50 60 52 70 46 77"
            fill="none"
            stroke="#0F172A"
            strokeWidth="3"
            opacity="0.4"
          />
        </g>
      )}
    </svg>
  );
};

const CHOICE_OPTIONS: Array<{
  value: RpsChoice;
  label: string;
  sub: string;
}> = [
  { value: 'scissors', label: '가위', sub: '보 승리' },
  { value: 'rock', label: '바위', sub: '가위 승리' },
  { value: 'paper', label: '보', sub: '바위 승리' },
];

export const RpsFlashGameModal: React.FC<RpsFlashGameModalProps> = ({
  open,
  onClose,
  onCloseForAll,
  currentUid,
  team1Captain,
  team2Captain,
  canDraftTeam1,
  canDraftTeam2,
  isAdminActive = false,
  rpsTeam1Choice,
  rpsTeam2Choice,
  rpsLastTieText,
  rpsWinnerTeam,
  onSubmitRpsChoice,
}) => {
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [phase, setPhase] = useState<ArenaPhase>(() =>
    rpsWinnerTeam !== 0 && rpsTeam1Choice && rpsTeam2Choice
      ? 'win_reveal'
      : 'waiting'
  );
  const [beatWord, setBeatWord] = useState<'가위' | '바위' | '보!'>('가위');
  const [revealedHands, setRevealedHands] = useState<{
    c1: RpsChoice;
    c2: RpsChoice;
    winner: 0 | TeamSide;
  } | null>(() =>
    rpsWinnerTeam !== 0 && rpsTeam1Choice && rpsTeam2Choice
      ? { c1: rpsTeam1Choice, c2: rpsTeam2Choice, winner: rpsWinnerTeam }
      : null
  );

  // Local-only memory of own pick in this browser tab (never shared to other clients)
  const [localOwnPick, setLocalOwnPick] = useState<{
    team: TeamSide;
    choice: RpsChoice;
  } | null>(null);

  const prevWinnerRef = useRef<0 | TeamSide>(rpsWinnerTeam);
  const prevTieTextRef = useRef<string>(rpsLastTieText);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const onCloseForAllRef = useRef(onCloseForAll);
  onCloseForAllRef.current = onCloseForAll;
  const timersRef = useRef<number[]>([]);

  const clearArenaTimers = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearArenaTimers();
  }, []);

  const parsedTieInfo = useMemo(
    () => parseTieChoices(rpsLastTieText),
    [rpsLastTieText]
  );

  const currentRound = useMemo(() => {
    if (phase === 'tie_reveal' && parsedTieInfo) {
      return parsedTieInfo.round;
    }
    return parsedTieInfo ? parsedTieInfo.round + 1 : 1;
  }, [phase, parsedTieInfo]);

  // Clear local pick whenever round resets or choices clear
  useEffect(() => {
    if (!rpsTeam1Choice && !rpsTeam2Choice) {
      setLocalOwnPick(null);
    }
  }, [rpsTeam1Choice, rpsTeam2Choice]);

  // Sync win_reveal if reopening modal when winner is already decided
  useEffect(() => {
    if (
      open &&
      rpsWinnerTeam !== 0 &&
      rpsTeam1Choice &&
      rpsTeam2Choice &&
      timersRef.current.length === 0
    ) {
      setRevealedHands({
        c1: rpsTeam1Choice,
        c2: rpsTeam2Choice,
        winner: rpsWinnerTeam,
      });
      setPhase('win_reveal');
    }
  }, [open, rpsWinnerTeam, rpsTeam1Choice, rpsTeam2Choice]);

  // Trigger dramatic Flash-game pump & reveal on LIVE tie or win
  useEffect(() => {
    const runClashSequence = (
      c1: RpsChoice,
      c2: RpsChoice,
      winner: 0 | TeamSide
    ) => {
      clearArenaTimers();
      setRevealedHands({ c1, c2, winner });
      setPhase('pumping');
      setBeatWord('가위');
      playRpsPumpBeatSound(soundEnabledRef.current, false);

      timersRef.current.push(
        window.setTimeout(() => {
          setBeatWord('바위');
          playRpsPumpBeatSound(soundEnabledRef.current, false);
        }, 320)
      );

      timersRef.current.push(
        window.setTimeout(() => {
          setBeatWord('보!');
          playRpsPumpBeatSound(soundEnabledRef.current, true);
        }, 640)
      );

      timersRef.current.push(
        window.setTimeout(() => {
          if (winner === 0) {
            setPhase('tie_reveal');
            playRpsTieSound(soundEnabledRef.current);
          } else {
            setPhase('win_reveal');
            playRpsWinSound(soundEnabledRef.current);
          }
        }, 960)
      );

      if (winner === 0) {
        timersRef.current.push(
          window.setTimeout(() => {
            clearArenaTimers();
            setPhase('waiting');
            setRevealedHands(null);
          }, 2760)
        );
      } else {
        timersRef.current.push(
          window.setTimeout(() => {
            timersRef.current = [];
            onCloseForAllRef.current();
          }, 3460)
        );
      }
    };

    if (
      rpsWinnerTeam !== 0 &&
      prevWinnerRef.current === 0 &&
      rpsTeam1Choice &&
      rpsTeam2Choice
    ) {
      prevWinnerRef.current = rpsWinnerTeam;
      prevTieTextRef.current = rpsLastTieText;
      runClashSequence(rpsTeam1Choice, rpsTeam2Choice, rpsWinnerTeam);
      return;
    }

    if (rpsWinnerTeam === 0 && prevWinnerRef.current !== 0) {
      prevWinnerRef.current = 0;
      prevTieTextRef.current = rpsLastTieText;
      clearArenaTimers();
      setPhase('waiting');
      setRevealedHands(null);
      return;
    }

    if (
      rpsWinnerTeam === 0 &&
      rpsLastTieText &&
      rpsLastTieText !== prevTieTextRef.current
    ) {
      prevTieTextRef.current = rpsLastTieText;
      const parsed = parseTieChoices(rpsLastTieText);
      if (parsed) {
        runClashSequence(parsed.c1, parsed.c2, 0);
        return;
      }
    }

    prevWinnerRef.current = rpsWinnerTeam;
    prevTieTextRef.current = rpsLastTieText;
  }, [rpsWinnerTeam, rpsTeam1Choice, rpsTeam2Choice, rpsLastTieText]);

  if (!open) return null;

  const team1Submitted = Boolean(rpsTeam1Choice);
  const team2Submitted = Boolean(rpsTeam2Choice);
  const submittedCount = (team1Submitted ? 1 : 0) + (team2Submitted ? 1 : 0);

  const effectiveCanDraftTeam1 = canDraftTeam1 || isAdminActive;
  const effectiveCanDraftTeam2 = canDraftTeam2 || isAdminActive;

  const isRegisteredTeam1 =
    !team1Captain.isGuest && team1Captain.id === currentUid;
  const isRegisteredTeam2 =
    !team2Captain.isGuest && team2Captain.id === currentUid;
  const isSpectator = !effectiveCanDraftTeam1 && !effectiveCanDraftTeam2;

  const handleCaptainPick = (team: TeamSide, choice: RpsChoice) => {
    if (phase !== 'waiting' || rpsWinnerTeam !== 0) return;
    if (team === 1 && (team1Submitted || !effectiveCanDraftTeam1)) return;
    if (team === 2 && (team2Submitted || !effectiveCanDraftTeam2)) return;

    playRpsSelectSound(soundEnabled);
    // Store local hint ONLY if user is logged into that registered captain account (prevents screen-peeking for Guests)
    if (
      (team === 1 && isRegisteredTeam1) ||
      (team === 2 && isRegisteredTeam2)
    ) {
      setLocalOwnPick({ team, choice });
    }
    onSubmitRpsChoice(team, choice);
  };

  const renderFighterStage = (side: TeamSide) => {
    const isTeam1 = side === 1;
    const captain = isTeam1 ? team1Captain : team2Captain;
    const submitted = isTeam1 ? team1Submitted : team2Submitted;
    const revealedChoice = revealedHands
      ? isTeam1
        ? revealedHands.c1
        : revealedHands.c2
      : null;
    const isWinner =
      phase === 'win_reveal' && revealedHands?.winner === side;
    const isLoser =
      phase === 'win_reveal' &&
      revealedHands?.winner !== undefined &&
      revealedHands.winner !== 0 &&
      revealedHands.winner !== side;

    return (
      <div
        className={`flex flex-col items-center rounded-xl border p-2 sm:p-4 min-w-0 transition-all ${
          isWinner
            ? isTeam1
              ? 'border-sky-400 bg-sky-500/15 shadow-[0_0_24px_rgba(56,189,248,0.2)]'
              : 'border-rose-400 bg-rose-500/15 shadow-[0_0_24px_rgba(251,113,133,0.2)]'
            : isLoser
            ? 'border-slate-800/80 bg-[#0B0F17]/60 opacity-65'
            : isTeam1
            ? 'border-sky-500/35 bg-[#0B0F17]/80'
            : 'border-rose-500/35 bg-[#0B0F17]/80'
        }`}
      >
        <div className="flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs font-bold">
          <Crown className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-amber-400 shrink-0" />
          <span className={isTeam1 ? 'text-sky-300' : 'text-rose-300'}>
            {side}팀장
          </span>
          <GradeBadge grade={captain.grade} size="sm" />
        </div>
        <p className="mt-0.5 sm:mt-1 text-xs sm:text-sm font-bold text-slate-100 truncate max-w-full px-1">
          {formatPlayerDisplayName(captain.name, captain.nickname)}
        </p>

        {/* Hand Stage Slot */}
        <div className="mt-2 sm:mt-3 flex h-20 w-20 sm:h-32 sm:w-32 items-center justify-center rounded-xl sm:rounded-2xl border border-slate-800 bg-[#111827]/90 relative overflow-hidden">
          {phase === 'pumping' ? (
            <div
              className={
                isTeam1 ? 'animate-rps-pump-left' : 'animate-rps-pump-right'
              }
            >
              <RpsHandArt
                choice="rock"
                side={side}
                sizeClass="h-14 w-14 sm:h-24 sm:w-24"
              />
            </div>
          ) : (phase === 'tie_reveal' || phase === 'win_reveal') &&
            revealedChoice ? (
            <div
              className={`flex flex-col items-center ${
                isTeam1 ? 'animate-rps-slam-left' : 'animate-rps-slam-right'
              }`}
            >
              <RpsHandArt
                choice={revealedChoice}
                side={side}
                sizeClass="h-12 w-12 sm:h-20 sm:w-20"
              />
              <span className="mt-0.5 text-[11px] sm:text-xs font-extrabold text-slate-100">
                {getRpsChoiceLabel(revealedChoice)}
              </span>
            </div>
          ) : submitted ? (
            <div className="flex flex-col items-center gap-1 sm:gap-1.5 text-center px-1 sm:px-2">
              <div
                className={`flex h-9 w-9 sm:h-12 sm:w-12 items-center justify-center rounded-lg sm:rounded-xl border-2 ${
                  isTeam1
                    ? 'border-sky-400/60 bg-sky-500/15 text-sky-300'
                    : 'border-rose-400/60 bg-rose-500/15 text-rose-300'
                }`}
              >
                <Lock className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <span
                className={`text-[11px] sm:text-xs font-bold leading-tight ${
                  isTeam1 ? 'text-sky-300' : 'text-rose-300'
                }`}
              >
                선택 완료
              </span>
              <span className="hidden sm:inline text-[10px] text-slate-400">
                서로 비공개
              </span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1 sm:gap-1.5 text-center px-1 sm:px-2">
              <div className="flex h-9 w-9 sm:h-12 sm:w-12 items-center justify-center rounded-lg sm:rounded-xl border border-dashed border-slate-700 bg-slate-900/70 font-mono text-base sm:text-xl font-black text-slate-500">
                ?
              </div>
              <span className="text-[10px] sm:text-xs font-medium text-slate-400 leading-tight">
                선택 대기
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderCaptainControls = (side: TeamSide) => {
    const isTeam1 = side === 1;
    const canOperate = isTeam1 ? effectiveCanDraftTeam1 : effectiveCanDraftTeam2;
    const submitted = isTeam1 ? team1Submitted : team2Submitted;
    const isRegisteredSelf = isTeam1 ? isRegisteredTeam1 : isRegisteredTeam2;
    const myRememberedPick =
      localOwnPick?.team === side ? localOwnPick.choice : null;

    return (
      <div
        className={`rounded-xl border p-2.5 sm:p-3.5 space-y-2 sm:space-y-2.5 ${
          isTeam1
            ? 'border-sky-500/30 bg-sky-950/15'
            : 'border-rose-500/30 bg-rose-950/15'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-bold ${
              isTeam1 ? 'text-sky-300' : 'text-rose-300'
            }`}
          >
            <Crown className="h-3.5 w-3.5 text-amber-400" />
            {side}팀장 컨트롤
          </span>
          <span className="text-[11px] font-medium text-slate-400">
            {phase !== 'waiting'
              ? '결과 공개 중'
              : submitted
              ? '비공개 잠금 완료'
              : '선택 대기'}
          </span>
        </div>

        {phase !== 'waiting' || rpsWinnerTeam !== 0 ? (
          <div className="rounded-lg border border-slate-800 bg-[#0B0F17]/75 py-2.5 sm:py-3 text-center text-xs text-slate-300">
            {phase === 'pumping'
              ? '가위 · 바위 · 보 공개 중...'
              : phase === 'tie_reveal'
              ? '무승부! 잠시 후 다시 선택합니다'
              : revealedHands?.winner === side
              ? '승리! 먼저 팀원을 뽑습니다'
              : '아쉽게 패배했습니다'}
          </div>
        ) : !canOperate ? (
          <div className="rounded-lg border border-slate-800 bg-[#0B0F17]/75 py-2.5 sm:py-3 text-center text-xs text-slate-400">
            {submitted
              ? '비밀 카드 제출 완료 (상대 비공개)'
              : `${side}팀장이 고르는 중입니다...`}
          </div>
        ) : submitted ? (
          <div className="rounded-lg border border-slate-700/80 bg-[#0B0F17]/90 py-2.5 sm:py-3 px-3 text-center space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
              <Lock className="h-3.5 w-3.5" />
              비밀 카드가 잠겼습니다!
            </p>
            <p className="text-[11px] text-slate-400">
              {isRegisteredSelf && myRememberedPick
                ? `내 선택: ${getRpsChoiceLabel(
                    myRememberedPick
                  )} (상대 팀장에게는 보이지 않습니다)`
                : '서로 선택이 완료되면 동시에 공개됩니다.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            {CHOICE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleCaptainPick(side, opt.value)}
                className={`group flex flex-col items-center justify-center rounded-xl border border-b-4 py-2 sm:py-2.5 px-1.5 sm:px-2 transition-all active:translate-y-0.5 active:border-b-2 ${
                  isTeam1
                    ? 'border-sky-500/50 bg-[#0B0F17] hover:bg-sky-500/15 hover:border-sky-400'
                    : 'border-rose-500/50 bg-[#0B0F17] hover:bg-rose-500/15 hover:border-rose-400'
                }`}
              >
                <RpsHandArt
                  choice={opt.value}
                  side={side}
                  sizeClass="h-9 w-9 sm:h-11 sm:w-11 transition-transform group-hover:scale-110"
                />
                <span className="mt-1 text-xs font-extrabold text-slate-100">
                  {opt.label}
                </span>
                <span className="text-[10px] text-slate-400">{opt.sub}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-2.5 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rps-flash-modal-title"
    >
      <div className="w-full max-w-3xl max-h-[92dvh] flex flex-col rounded-2xl border-2 border-amber-400/45 bg-[#0D1322] shadow-[0_24px_80px_rgba(0,0,0,0.8)] overflow-hidden">
        {/* Top Arcade Window Bar */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#111827] px-3.5 py-2.5 sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-2">
            <Crown className="h-4 w-4 sm:h-5 sm:w-5 text-amber-400 shrink-0" />
            <h2
              id="rps-flash-modal-title"
              className="font-display text-sm sm:text-lg font-extrabold tracking-tight text-slate-100"
            >
              가위바위보 선공 결정전
            </h2>
            <span className="font-mono text-[11px] sm:text-xs font-bold text-amber-300 whitespace-nowrap">
              ROUND {currentRound}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0B0F17] px-2 py-1 sm:px-2.5 sm:py-1.5 text-[11px] sm:text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap"
              title="게임 효과음 켜기/끄기"
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-slate-500" />
              )}
              <span className="hidden sm:inline">
                {soundEnabled ? '효과음 ON' : '효과음 OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={rpsWinnerTeam !== 0 ? onCloseForAll : onClose}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0B0F17] px-2 py-1 sm:px-2.5 sm:py-1.5 text-[11px] sm:text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white whitespace-nowrap"
              aria-label="가위바위보 창 닫기"
            >
              <X className="h-3.5 w-3.5" />
              <span>닫기</span>
            </button>
          </div>
        </div>

        {/* Role & Privacy Status Strip */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-800/80 bg-[#0B0F17] px-3.5 py-2 sm:px-5 sm:py-2.5 text-[11px] sm:text-xs">
          <div className="flex items-center gap-1.5 text-slate-300 min-w-0">
            {isSpectator ? (
              <>
                <Eye className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span className="truncate">
                  관전 모드 · 실시간 대결 중계
                </span>
              </>
            ) : (
              <>
                <Lock className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span className="leading-snug">
                  {isRegisteredTeam1
                    ? '1팀장(파랑) · 선택 비공개'
                    : isRegisteredTeam2
                    ? '2팀장(빨강) · 선택 비공개'
                    : '양쪽 선택 전까지 비공개로 잠깁니다'}
                </span>
              </>
            )}
          </div>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap shrink-0">
            제출 {submittedCount}/2
          </span>
        </div>

        {/* Scrollable Flash-Game Arena Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5 space-y-3 sm:space-y-5 bg-[radial-gradient(ellipse_at_top,_rgba(245,158,11,0.08),_transparent_65%)]">
          {/* Fighter vs Fighter Stage (stays side-by-side even on mobile) */}
          <div className="grid grid-cols-[1fr_auto_1fr] gap-2 sm:gap-4 items-center">
            {renderFighterStage(1)}

            {/* Center VS / Clash Banner */}
            <div className="flex flex-col items-center justify-center px-0.5 sm:px-2 py-1 sm:py-2 text-center min-w-[54px] sm:min-w-[140px]">
              {phase === 'pumping' ? (
                <div className="animate-rps-pop space-y-0.5 sm:space-y-1">
                  <span className="block font-display text-xl sm:text-4xl font-black tracking-tight text-amber-300">
                    {beatWord}
                  </span>
                  <span className="hidden sm:block text-[11px] font-semibold text-slate-400">
                    동시 공개 카운트!
                  </span>
                </div>
              ) : phase === 'tie_reveal' ? (
                <div className="animate-rps-pop space-y-1">
                  <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 sm:px-3 sm:py-1 font-display text-xs sm:text-lg font-black text-amber-300 whitespace-nowrap">
                    무승부!
                  </span>
                  <p className="hidden sm:block text-[11px] font-medium text-slate-300">
                    잠시 후 다시 대결합니다
                  </p>
                </div>
              ) : phase === 'win_reveal' && revealedHands?.winner ? (
                <div className="animate-rps-pop space-y-1">
                  <div className="mx-auto inline-flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-500/20 text-amber-300">
                    <Trophy className="h-4 w-4 sm:h-5 sm:w-5" />
                  </div>
                  <p
                    className={`font-display text-xs sm:text-xl font-black whitespace-nowrap ${
                      revealedHands.winner === 1
                        ? 'text-sky-300'
                        : 'text-rose-300'
                    }`}
                  >
                    {revealedHands.winner}팀 승리!
                  </p>
                  <p className="hidden sm:block text-[11px] font-semibold text-amber-200">
                    선공 확정 · 먼저 팀원 뽑기
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="mx-auto flex h-9 w-9 sm:h-12 sm:w-12 items-center justify-center rounded-full border-2 border-amber-400/50 bg-amber-500/15 font-display text-xs sm:text-base font-black text-amber-300">
                    VS
                  </div>
                  <p className="text-[10px] sm:text-[11px] font-medium text-slate-400 leading-tight">
                    {submittedCount === 0
                      ? '선택 대기'
                      : submittedCount === 1
                      ? '1명 완료'
                      : '판정 중'}
                  </p>
                </div>
              )}
            </div>

            {renderFighterStage(2)}
          </div>

          {/* Bottom Control Deck or Start Draft CTA */}
          {phase === 'win_reveal' && rpsWinnerTeam !== 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-100">
                <Sparkles className="h-4 w-4 text-amber-400 shrink-0" />
                <span>
                  <strong
                    className={
                      rpsWinnerTeam === 1 ? 'text-sky-300' : 'text-rose-300'
                    }
                  >
                    {rpsWinnerTeam}팀장
                  </strong>
                  이 선공으로 결정되었습니다! 잠시 후 모든 화면에서 닫힙니다.
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseForAll}
                className="w-full sm:w-auto rounded-lg bg-amber-500 px-5 py-2 text-xs sm:text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
              >
                팀원 뽑기 시작하기
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:gap-4 sm:grid-cols-2">
              {renderCaptainControls(1)}
              {renderCaptainControls(2)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
