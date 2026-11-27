import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  QrCode,
  RotateCcw,
  Share2,
  X,
} from 'lucide-react';

interface ShareQrModalProps {
  open: boolean;
  onClose: () => void;
}

function getCurrentSiteUrl(): string {
  if (typeof window === 'undefined') return '';
  return window.location.origin.replace(/\/+$/, '');
}

function isDevPreviewUrl(url: string): boolean {
  return /^https:\/\/ais-dev-/i.test(url.trim());
}

function normalizeInputUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export const ShareQrModal: React.FC<ShareQrModalProps> = ({ open, onClose }) => {
  const [defaultUrl, setDefaultUrl] = useState<string>(() => getCurrentSiteUrl());
  const [inputUrl, setInputUrl] = useState<string>(() => getCurrentSiteUrl());
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const normalizedUrl = normalizeInputUrl(inputUrl);
  const showingDevPreview = isDevPreviewUrl(normalizedUrl);

  useEffect(() => {
    if (!open) return;
    const currentUrl = getCurrentSiteUrl();
    setDefaultUrl(currentUrl);
    setInputUrl((prev) => (prev.trim() ? prev : currentUrl));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (!normalizedUrl) {
      setQrDataUrl('');
      setQrError('접속할 사이트 주소를 입력해주세요.');
      return;
    }

    let cancelled = false;
    setQrError('');

    QRCode.toDataURL(normalizedUrl, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 512,
      color: {
        dark: '#0B0F17',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) {
          setQrError('QR 코드를 생성하지 못했습니다.');
          setQrDataUrl('');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, normalizedUrl]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopy = async () => {
    if (!normalizedUrl) return;
    try {
      await navigator.clipboard.writeText(normalizedUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleResetUrl = () => {
    const currentUrl = getCurrentSiteUrl();
    setDefaultUrl(currentUrl);
    setInputUrl(currentUrl);
  };

  const handleDownloadCard = () => {
    if (!qrDataUrl) return;
    const img = new Image();
    img.onload = () => {
      const width = 640;
      const height = 740;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);

      const qrSize = 512;
      const qrX = (width - qrSize) / 2;
      const qrY = 56;
      ctx.drawImage(img, qrX, qrY, qrSize, qrSize);

      ctx.fillStyle = '#0B0F17';
      ctx.font = '700 30px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('칼바람 증강 내전', width / 2, 632);

      ctx.fillStyle = '#475569';
      ctx.font = '500 20px "Noto Sans KR", sans-serif';
      ctx.fillText('카메라로 QR 코드를 스캔하여 바로 입장', width / 2, 678);

      const link = document.createElement('a');
      link.download = 'aram-custom-qr.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
    };
    img.src = qrDataUrl;
  };

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleNativeShare = async () => {
    if (!canNativeShare || !normalizedUrl) return;
    try {
      await navigator.share({
        title: '칼바람 증강 내전',
        text: '칼바람 증강 내전 실시간 팀 드래프트 & 전적 보드',
        url: normalizedUrl,
      });
    } catch {
      // User cancelled share sheet
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-qr-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-slate-800 bg-[#111827] p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-amber-400">
              <QrCode className="h-4 w-4 shrink-0" />
              <span className="text-xs font-semibold">실시간 내전 초대</span>
            </div>
            <h2
              id="share-qr-title"
              className="font-display text-lg font-bold text-slate-50"
            >
              사이트 QR 코드 공유
            </h2>
            <p className="text-xs text-slate-400">
              카메라로 스캔하면 아래 주소로 바로 접속할 수 있습니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Dev preview notice */}
        {showingDevPreview && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <p className="font-semibold text-amber-300">
                  현재 개발 미리보기 주소입니다
                </p>
                <p className="mt-0.5 text-amber-200/90">
                  다른 사람이 휴대폰 QR로 접속하려면 상단의{' '}
                  <strong className="text-amber-100">공유(Share) 또는 배포(Deploy)</strong>
                  로 먼저 공개한 뒤, 발급된 공개 주소로 접속하거나 아래 주소창에 붙여넣어 주세요.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* QR Code Card */}
        <div className="flex flex-col items-center rounded-2xl bg-white p-5 shadow-inner">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="칼바람 증강 내전 사이트 QR 코드"
              className="h-52 w-52 rounded-lg object-contain"
            />
          ) : (
            <div className="flex h-52 w-52 items-center justify-center rounded-lg bg-slate-100 px-4 text-center text-xs text-slate-500">
              {qrError || 'QR 코드 생성 중...'}
            </div>
          )}
          <div className="mt-3 text-center">
            <div className="text-sm font-bold text-slate-900">
              칼바람 증강 내전
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              QR 스캔하여 바로 접속
            </div>
          </div>
        </div>

        {/* Editable URL bar + Copy */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="share-qr-url-input"
              className="text-[11px] font-medium text-slate-400"
            >
              QR 연결 주소 (배포 후 공개 주소 입력 가능)
            </label>
            {inputUrl !== defaultUrl && defaultUrl && (
              <button
                type="button"
                onClick={handleResetUrl}
                className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200"
              >
                <RotateCcw className="h-3 w-3" />
                현재 주소
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0B0F17] px-2.5 py-1.5">
            <input
              id="share-qr-url-input"
              type="url"
              value={inputUrl}
              onChange={(e) => setInputUrl(e.target.value)}
              placeholder="https://배포된-사이트-주소"
              className="min-w-0 flex-1 bg-transparent font-mono text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCopy}
              disabled={!normalizedUrl}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  복사됨
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  복사
                </>
              )}
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!qrDataUrl}
            onClick={handleDownloadCard}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            QR 이미지 저장
          </button>
          {canNativeShare && (
            <button
              type="button"
              disabled={!normalizedUrl}
              onClick={handleNativeShare}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Share2 className="h-4 w-4" />
              공유
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
