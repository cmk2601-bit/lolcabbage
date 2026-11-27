import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  LogIn,
  LogOut,
  QrCode,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { Grade } from '../types/aram';
import { parsePlayerInput } from '../utils/grades';
import { GradePickerButtons } from './GradeBadge';

interface LoginScreenProps {
  onLoginGoogle: () => Promise<void>;
  onSignupIdPassword: (
    identifier: string,
    password: string,
    name: string,
    nickname: string,
    grade: Grade
  ) => Promise<{ ok: boolean; error?: string }>;
  onLoginIdPassword: (
    identifier: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onOpenShareQr?: () => void;
  authFormLoading: boolean;
  authFormError: string;
  isModal?: boolean;
  onClose?: () => void;
  notice?: string;
}

type AuthTab = 'login' | 'signup';

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onLoginGoogle,
  onSignupIdPassword,
  onLoginIdPassword,
  onOpenShareQr,
  authFormLoading,
  authFormError,
  isModal = false,
  onClose,
  notice,
}) => {
  const [tab, setTab] = useState<AuthTab>('login');
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const userAgent =
    typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isInAppBrowser =
    /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\/|Discord|DaumApps|wv\)/i.test(
      userAgent
    );
  const isAndroid = /Android/i.test(userAgent);
  const isIos = /iPhone|iPad|iPod/i.test(userAgent);

  const handleCopyCurrentUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleOpenInChromeAndroid = () => {
    const url = window.location.href;
    const stripped = url.replace(/^https?:\/\//i, '');
    const scheme = url.startsWith('http://') ? 'http' : 'https';
    window.location.href = `intent://${stripped}#Intent;scheme=${scheme};package=com.android.chrome;end`;
  };

  useEffect(() => {
    if (!isModal || !onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModal, onClose]);

  // Login tab fields
  const [loginId, setLoginId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Simple Signup tab fields
  const [signupId, setSignupId] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupPasswordConfirm, setSignupPasswordConfirm] = useState('');
  const [signupName, setSignupName] = useState('');
  const [signupNickname, setSignupNickname] = useState('');
  const [signupGrade, setSignupGrade] = useState<Grade>('3');

  const handleSwitchTab = (next: AuthTab) => {
    setTab(next);
    setErrorMsg('');
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setGoogleLoading(true);
    const startedAt = Date.now();
    try {
      await onLoginGoogle();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const elapsed = Date.now() - startedAt;
      if (code === 'auth/popup-closed-by-user') {
        if (elapsed < 800) {
          setErrorMsg(
            isInAppBrowser
              ? '인앱 브라우저(카톡·디스코드 등)에서는 Google 로그인 팝업이 자동 차단됩니다. 크롬(Chrome)이나 사파리(Safari)로 열어 로그인해주세요.'
              : '로그인 창이 즉시 닫혔습니다. 브라우저 팝업 차단을 해제하거나(아이폰: 설정 → Safari → 팝업 차단 끄기) 크롬/사파리에서 다시 시도해주세요.'
          );
        }
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg(
          isIos
            ? 'Safari 팝업 차단이 켜져 있습니다. [설정 → Safari → 팝업 차단 끄기] 후 다시 시도해주세요. (오류: auth/popup-blocked)'
            : '브라우저에서 팝업이 차단되었습니다. 주소창의 팝업 차단 허용 후 다시 시도해주세요. (오류: auth/popup-blocked)'
        );
      } else if (code === 'auth/unauthorized-domain') {
        const host =
          typeof window !== 'undefined' ? window.location.hostname : '';
        setErrorMsg(
          `현재 주소(${host})가 Firebase 승인 도메인에 등록되어 있지 않습니다. Firebase Console → Authentication → Settings → Authorized domains에 이 도메인을 추가해주세요. (오류: auth/unauthorized-domain)`
        );
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Firebase Console → Authentication → Sign-in method에서 Google 로그인이 활성화되어 있지 않습니다. (오류: auth/operation-not-allowed)'
        );
      } else if (code === 'auth/cancelled-popup-request') {
        setErrorMsg(
          '이전 로그인 창 요청이 남아 있습니다. 잠시 후 버튼을 한 번만 눌러 다시 시도해주세요. (오류: auth/cancelled-popup-request)'
        );
      } else if (code === 'auth/web-storage-unsupported') {
        setErrorMsg(
          '브라우저 쿠키 또는 저장소가 차단되어 있습니다. 시크릿 모드를 끄거나 쿠키를 허용해주세요. (오류: auth/web-storage-unsupported)'
        );
      } else if (code === 'auth/network-request-failed') {
        setErrorMsg(
          '네트워크 연결이 불안정합니다. 인터넷 상태를 확인한 뒤 다시 시도해주세요. (오류: auth/network-request-failed)'
        );
      } else {
        const detail = code || (err instanceof Error ? err.message : 'unknown');
        setErrorMsg(
          isInAppBrowser
            ? `인앱 브라우저에서는 Google 로그인이 차단됩니다. 크롬이나 사파리로 열어 시도해주세요. (오류: ${detail})`
            : `Google 로그인에 실패했습니다. (오류: ${detail})`
        );
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const res = await onLoginIdPassword(loginId, loginPassword);
    if (!res.ok && res.error) {
      setErrorMsg(res.error);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (signupPassword !== signupPasswordConfirm) {
      setErrorMsg('비밀번호 확인이 일치하지 않습니다.');
      return;
    }
    const parsed = parsePlayerInput(signupName, signupNickname);
    if (!parsed.name) {
      setErrorMsg('이름을 입력해주세요.');
      return;
    }
    const res = await onSignupIdPassword(
      signupId,
      signupPassword,
      parsed.name,
      parsed.nickname,
      signupGrade
    );
    if (!res.ok && res.error) {
      setErrorMsg(res.error);
    }
  };

  const displayError = errorMsg || authFormError;

  const card = (
    <div
      className={`relative w-full max-w-md rounded-2xl border border-slate-800/90 bg-[#111827]/95 p-6 sm:p-7 shadow-2xl space-y-5 ${
        isModal ? 'max-h-[92vh] overflow-y-auto' : ''
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      {isModal && onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
        >
          <X className="h-4 w-4" />
        </button>
      )}
      <div className="space-y-1.5 text-center">
        <p className="font-mono text-xs font-semibold tracking-wider text-amber-400">
          ARAM AUGMENT CUSTOM
        </p>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-50">
          칼바람 증강 내전
        </h1>
        <p className="text-xs sm:text-sm leading-relaxed text-slate-400">
          간편 회원가입 또는 로그인으로 실시간 팀 드래프트와 명단 관리에 참여할 수 있습니다.
        </p>
      </div>

      {notice && (
        <p className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-center text-xs leading-relaxed text-amber-200">
          {notice}
        </p>
      )}

        {/* Tab Switcher: 아이디 로그인 (좌) / 간편 회원가입 (우) */}
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-[#0B0F17] p-1">
          <button
            type="button"
            onClick={() => handleSwitchTab('login')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
              tab === 'login'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <LogIn className="h-3.5 w-3.5" />
            아이디 로그인
          </button>
          <button
            type="button"
            onClick={() => handleSwitchTab('signup')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
              tab === 'signup'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            간편 회원가입
          </button>
        </div>

        {tab === 'signup' ? (
          <form
            onSubmit={handleSignupSubmit}
            className="rounded-xl border border-slate-800/90 bg-[#0B0F17]/80 p-4 space-y-3.5"
          >
            <div>
              <label
                htmlFor="signup-id"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                아이디 (영문·숫자 3~24자 또는 이메일)
              </label>
              <input
                id="signup-id"
                type="text"
                required
                autoComplete="username"
                maxLength={100}
                value={signupId}
                onChange={(e) => setSignupId(e.target.value)}
                placeholder="예: gildong123"
                className="w-full rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="signup-password"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  비밀번호 (6자 이상)
                </label>
                <input
                  id="signup-password"
                  type="password"
                  required
                  minLength={6}
                  maxLength={64}
                  autoComplete="new-password"
                  value={signupPassword}
                  onChange={(e) => setSignupPassword(e.target.value)}
                  placeholder="6자 이상 입력"
                  className="w-full rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="signup-password-confirm"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  비밀번호 확인
                </label>
                <input
                  id="signup-password-confirm"
                  type="password"
                  required
                  minLength={6}
                  maxLength={64}
                  autoComplete="new-password"
                  value={signupPasswordConfirm}
                  onChange={(e) => setSignupPasswordConfirm(e.target.value)}
                  placeholder="비밀번호 재입력"
                  className="w-full rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="signup-profile-name"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  이름 (필수)
                </label>
                <input
                  id="signup-profile-name"
                  type="text"
                  required
                  maxLength={30}
                  value={signupName}
                  onChange={(e) => setSignupName(e.target.value)}
                  placeholder="예: 홍길동"
                  className="w-full rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="signup-profile-nickname"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  롤 닉네임 (선택)
                </label>
                <input
                  id="signup-profile-nickname"
                  type="text"
                  maxLength={30}
                  value={signupNickname}
                  onChange={(e) => setSignupNickname(e.target.value)}
                  placeholder="예: 칼바람장인"
                  className="w-full rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-300">
                희망 등급 (1: 최상 ~ 5: 입문)
              </span>
              <GradePickerButtons value={signupGrade} onChange={setSignupGrade} />
            </div>

            <button
              type="submit"
              disabled={
                authFormLoading ||
                googleLoading ||
                !signupId.trim() ||
                !signupPassword ||
                !signupName.trim()
              }
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" />
              {authFormLoading ? '회원가입 처리 중...' : '간편 회원가입 완료하고 입장'}
            </button>
          </form>
        ) : (
          <form
            onSubmit={handleLoginSubmit}
            className="rounded-xl border border-slate-800/90 bg-[#0B0F17]/80 p-4 space-y-3.5"
          >
            <div>
              <label
                htmlFor="login-id"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                아이디 (또는 이메일)
              </label>
              <input
                id="login-id"
                type="text"
                required
                autoComplete="username"
                maxLength={100}
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                placeholder="가입한 아이디 입력"
                className="w-full rounded-lg border border-slate-700 bg-[#111827] px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                비밀번호
              </label>
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                maxLength={64}
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="비밀번호 입력"
                className="w-full rounded-lg border border-slate-700 bg-[#111827] px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={
                authFormLoading ||
                googleLoading ||
                !loginId.trim() ||
                !loginPassword
              }
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" />
              {authFormLoading ? '로그인 중...' : '로그인'}
            </button>
          </form>
        )}

        {displayError && (
          <p className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-300">
            {displayError}
          </p>
        )}

        <div className="relative flex items-center justify-center">
          <div className="w-full border-t border-slate-800" />
          <span className="absolute bg-[#111827] px-3 text-[11px] font-medium text-slate-500">
            또는
          </span>
        </div>

        {/* Google Login */}
        <div className="space-y-2.5">
          {isInAppBrowser && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2 text-xs text-amber-200">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  카톡·디스코드 등 인앱 브라우저에서는 Google 로그인이 차단됩니다.{' '}
                  <strong>크롬(Chrome)이나 사파리(Safari)</strong>로 열어 로그인해주세요.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {isAndroid && (
                  <button
                    type="button"
                    onClick={handleOpenInChromeAndroid}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    크롬으로 열기
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCopyCurrentUrl}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-[#0B0F17] px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-slate-800"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      링크 복사됨
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      현재 주소 복사
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={googleLoading || authFormLoading}
            onClick={handleGoogleLogin}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-semibold text-slate-100 transition-colors hover:border-slate-600 hover:bg-slate-800 disabled:opacity-50"
          >
            <LogIn className="h-4 w-4 text-amber-400" />
            {googleLoading
              ? 'Google 로그인 중...'
              : 'Google 계정으로 로그인 / 회원가입'}
          </button>
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <span>관리자 모드는 지정된 Google 계정으로 로그인 시 이용할 수 있습니다.</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3.5 border-t border-slate-800/80 pt-4 text-xs text-slate-400">
          {onOpenShareQr && (
            <>
              <button
                type="button"
                onClick={onOpenShareQr}
                className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 transition-colors"
              >
                <QrCode className="h-3.5 w-3.5" />
                QR 공유
              </button>
              <span aria-hidden="true" className="text-slate-700">
                ·
              </span>
            </>
          )}
          <a
            href="https://discord.gg/wGmSbwpUSv"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-emerald-300 transition-colors"
          >
            디스코드 채널
          </a>
          <span aria-hidden="true" className="text-slate-700">
            ·
          </span>
          <a
            href="https://op.gg/desktop/ko/downloads"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-sky-300 transition-colors"
          >
            OP.GG 다운로드
          </a>
        </div>
      </div>
  );

  if (isModal) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label="로그인 및 회원가입"
        onClick={onClose}
      >
        {card}
      </div>
    );
  }

  return (
    <div className="min-h-screen text-slate-100 flex items-center justify-center p-6">
      {card}
    </div>
  );
};

interface SignupScreenProps {
  user: User;
  onRegister: (name: string, nickname: string, grade: Grade) => Promise<void>;
  onLogout: () => Promise<void>;
}

export const SignupScreen: React.FC<SignupScreenProps> = ({
  user,
  onRegister,
  onLogout,
}) => {
  const [name, setName] = useState(user.displayName?.slice(0, 30) || '');
  const [nickname, setNickname] = useState('');
  const [grade, setGrade] = useState<Grade>('3');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parsePlayerInput(name, nickname);
    if (!parsed.name) return;
    setSubmitting(true);
    try {
      await onRegister(parsed.name, parsed.nickname, grade);
    } finally {
      setSubmitting(false);
    }
  };

  const accountLabel = user.email
    ? `${user.email} 계정으로 내전 명단에 등록합니다.`
    : '내전 참가자 명단에 등록합니다.';

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#111827] p-7 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-xl font-bold tracking-tight text-slate-100">
              참가자 프로필 등록
            </h1>
            <p className="text-xs text-slate-400">{accountLabel}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            로그아웃
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="signup-name"
              className="mb-1 block text-xs font-medium text-slate-300"
            >
              이름 (필수)
            </label>
            <input
              id="signup-name"
              type="text"
              required
              maxLength={30}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="예: 홍길동"
              className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="signup-nickname"
              className="mb-1 block text-xs font-medium text-slate-300"
            >
              롤 닉네임 (괄호 안 표기)
            </label>
            <input
              id="signup-nickname"
              type="text"
              maxLength={30}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="예: 칼바람장인"
              className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-300">
              희망 등급 (1: 최상 ~ 5: 입문)
            </span>
            <GradePickerButtons value={grade} onChange={setGrade} />
            <p className="text-[11px] text-slate-500">
              가입 시 로그인 후 먼저 대기자 명단에 등록되며, 일반 계정의 등급(티어) 설정은 관리자만 할 수 있습니다.
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting || !name.trim()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            {submitting ? '등록 중...' : '등록 완료하고 입장하기'}
          </button>
        </form>
      </div>
    </div>
  );
};
