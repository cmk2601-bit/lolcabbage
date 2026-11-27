import React, { useState } from 'react';
import { Check, Copy, Download, RotateCcw, Upload, X } from 'lucide-react';
import { AppState } from '../types/aram';

interface BackupModalProps {
  open: boolean;
  onClose: () => void;
  state: AppState;
  onImport: (json: string) => boolean;
  onResetAll: () => void;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  open,
  onClose,
  state,
  onImport,
  onResetAll,
}) => {
  const [importText, setImportText] = useState('');
  const [copied, setCopied] = useState(false);
  const [importError, setImportError] = useState('');
  const [importSuccess, setImportSuccess] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  if (!open) return null;

  const serialized = JSON.stringify(state, null, 2);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(serialized);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownload = () => {
    const blob = new Blob([serialized], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const dateTag = new Date().toISOString().slice(0, 10);
    a.download = `aram-custom-backup-${dateTag}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSubmit = () => {
    setImportError('');
    setImportSuccess(false);
    if (!importText.trim()) {
      setImportError('불러올 JSON 데이터를 입력하거나 파일을 선택해주세요.');
      return;
    }
    const ok = onImport(importText);
    if (ok) {
      setImportSuccess(true);
      setImportText('');
      setTimeout(() => {
        setImportSuccess(false);
        onClose();
      }, 900);
    } else {
      setImportError('올바른 백업 JSON 형식이 아닙니다.');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportText(reader.result);
        setImportError('');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-800 bg-[#111827] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <h2 id="backup-modal-title" className="text-base font-semibold text-slate-100">
            데이터 백업 및 초기화
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-slate-200">
                현재 인원 및 전적 내보내기
              </h3>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                인원 {state.players.length}명 · 전적 {state.matches.length}경기
              </span>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              모든 데이터는 브라우저에 자동 저장됩니다. 다른 기기로 옮기거나 보관하려면 JSON 파일로 내려받으세요.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                JSON 파일 저장
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-transparent px-3.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    복사됨
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    클립보드 복사
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="border-t border-slate-800 pt-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-slate-200">백업 불러오기</h3>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800">
                <Upload className="h-3.5 w-3.5" />
                파일 선택
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <textarea
              value={importText}
              onChange={(e) => {
                setImportText(e.target.value);
                setImportError('');
              }}
              rows={4}
              placeholder="저장해둔 백업 JSON 내용을 붙여넣거나 위에서 파일을 선택하세요..."
              className="w-full rounded-lg border border-slate-800 bg-[#0B0F17] p-3 font-mono text-xs text-slate-200 placeholder:text-slate-500 focus:border-amber-500/60 focus:outline-none"
            />
            {importError && (
              <p className="text-xs text-rose-400">{importError}</p>
            )}
            {importSuccess && (
              <p className="text-xs text-emerald-400">데이터를 성공적으로 불러왔습니다.</p>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleImportSubmit}
                className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
              >
                불러오기 적용
              </button>
            </div>
          </div>

          <div className="border-t border-slate-800 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-medium text-rose-400">전체 데이터 초기화</h3>
                <p className="text-xs text-slate-400">
                  등록된 모든 인원, 팀 배정, 저장된 전적 기록이 삭제됩니다.
                </p>
              </div>
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-2 text-xs font-medium text-rose-400 transition-colors hover:bg-rose-500/10 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  전체 초기화
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    취소
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetAll();
                      setConfirmReset(false);
                      onClose();
                    }}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap shrink-0"
                  >
                    확인: 모두 삭제
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
