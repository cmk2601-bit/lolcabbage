import React, { useEffect, useRef, useState } from 'react';
import { UserCog, X } from 'lucide-react';
import { Player } from '../types/aram';
import { parsePlayerInput } from '../utils/grades';
import { GradeBadge } from './GradeBadge';

interface OwnProfilePopoverProps {
  profile: Player;
  onUpdateOwnProfile: (name: string, nickname: string) => void;
}

export const OwnProfilePopover: React.FC<OwnProfilePopoverProps> = ({
  profile,
  onUpdateOwnProfile,
}) => {
  const [open, setOpen] = useState(false);
  const [selfName, setSelfName] = useState(profile.name);
  const [selfNickname, setSelfNickname] = useState(profile.nickname);
  const [savedNotice, setSavedNotice] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSelfName(profile.name);
    setSelfNickname(profile.nickname);
  }, [profile.name, profile.nickname]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parsePlayerInput(selfName, selfNickname);
    if (!parsed.name) return;
    onUpdateOwnProfile(parsed.name, parsed.nickname);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
          open
            ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
            : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
        }`}
        aria-expanded={open}
        title="내 프로필 수정 (본인만 수정 가능)"
      >
        <UserCog className="h-3.5 w-3.5" />
        <span>내 프로필</span>
      </button>

      {open && (
        <div
          className="fixed sm:absolute right-4 sm:right-0 top-14 sm:top-10 z-40 w-[min(360px,calc(100vw-2rem))] rounded-xl border border-slate-700/90 bg-[#111827] p-5 shadow-2xl space-y-4"
          role="dialog"
          aria-label="내 프로필 수정"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <GradeBadge grade={profile.grade} size="sm" />
              <h2 className="text-sm font-semibold text-slate-100 truncate">
                내 프로필 (본인만 수정 가능)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 shrink-0"
              aria-label="닫기"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="header-self-name-input"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  내 이름
                </label>
                <input
                  id="header-self-name-input"
                  type="text"
                  maxLength={30}
                  value={selfName}
                  onChange={(e) => setSelfName(e.target.value)}
                  placeholder="이름 입력"
                  className="w-full rounded-lg border border-slate-700/90 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="header-self-nickname-input"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  내 닉네임 (괄호 표기)
                </label>
                <input
                  id="header-self-nickname-input"
                  type="text"
                  maxLength={30}
                  value={selfNickname}
                  onChange={(e) => setSelfNickname(e.target.value)}
                  placeholder="닉네임 입력"
                  className="w-full rounded-lg border border-slate-700/90 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[11px] leading-snug text-slate-400">
                {savedNotice
                  ? '프로필이 저장되었습니다.'
                  : '이름·닉네임은 다른 사람이나 관리자도 대신 바꿀 수 없습니다.'}
              </span>
              <button
                type="submit"
                disabled={!selfName.trim()}
                className="rounded-lg bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-white disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                내 정보 저장
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
