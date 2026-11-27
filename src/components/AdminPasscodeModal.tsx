import React, { useEffect, useState } from 'react';
import { KeyRound, Lock, Shield, X } from 'lucide-react';

interface AdminPasscodeModalProps {
  open: boolean;
  configured: boolean;
  onClose: () => void;
  onVerify: (
    passcode: string
  ) => Promise<{ ok: boolean; error?: string; needsSetup?: boolean }>;
  onSetup: (passcode: string) => Promise<{ ok: boolean; error?: string }>;
}

export const AdminPasscodeModal: React.FC<AdminPasscodeModalProps> = ({
  open,
  configured,
  onClose,
  onVerify,
  onSetup,
}) => {
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [setupMode, setSetupMode] = useState(!configured);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setPasscode('');
    setConfirmPasscode('');
    setErrorMsg('');
    setSetupMode(!configured);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, configured, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const trimmed = passcode.trim();
    if (!trimmed) {
      setErrorMsg('비밀번호를 입력해주세요.');
      return;
    }

    if (setupMode) {
      if (trimmed.length < 4) {
        setErrorMsg('비밀번호는 4자 이상 입력해주세요.');
        return;
      }
      if (trimmed !== confirmPasscode.trim()) {
        setErrorMsg('입력한 비밀번호가 서로 일치하지 않습니다.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await onSetup(trimmed);
        if (res.ok) {
          onClose();
        } else {
          setErrorMsg(res.error || '비밀번호 설정에 실패했습니다.');
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await onVerify(trimmed);
      if (res.ok) {
        onClose();
      } else if (res.needsSetup) {
        setSetupMode(true);
        setErrorMsg('아직 관리자 비밀번호가 설정되지 않았습니다. 초기 비밀번호를 설정해주세요.');
      } else {
        setErrorMsg(res.error || '관리자 비밀번호가 일치하지 않습니다.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="관리자 모드 비밀번호 인증"
    >
      <div
        className="w-full max-w-sm rounded-xl border border-slate-800 bg-[#111827] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              {setupMode ? '관리자 비밀번호 초기 설정' : '관리자 모드 비밀번호 인증'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs leading-relaxed text-slate-400">
            {setupMode
              ? '관리자 계정 전용 초기 설정입니다. 사용할 관리자 비밀번호를 입력해 등록하면 즉시 암호화되어 저장됩니다.'
              : '관리자 계정 확인 후 관리자 비밀번호를 입력해야 팀 배정·정산·등급 수정 모드가 활성화됩니다.'}
          </p>

          <div>
            <label
              htmlFor="admin-passcode-input"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              관리자 비밀번호
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                id="admin-passcode-input"
                type="password"
                autoFocus
                autoComplete="off"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="비밀번호 입력"
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] py-2.5 pl-9 pr-3 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          {setupMode && (
            <div>
              <label
                htmlFor="admin-passcode-confirm"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                비밀번호 확인
              </label>
              <input
                id="admin-passcode-confirm"
                type="password"
                autoComplete="off"
                value={confirmPasscode}
                onChange={(e) => setConfirmPasscode(e.target.value)}
                placeholder="비밀번호 다시 입력"
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2.5 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>
          )}

          {errorMsg && (
            <p className="text-xs text-rose-400">{errorMsg}</p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={submitting || !passcode.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
            >
              <Lock className="h-3.5 w-3.5" />
              {submitting
                ? '확인 중...'
                : setupMode
                ? '비밀번호 등록 및 잠금 해제'
                : '잠금 해제'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
