import React, { useEffect, useRef } from 'react';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

interface SidebarAdRailProps {
  side: 'left' | 'right';
}

const ADSENSE_SCRIPT_ID = 'google-adsense-script';
const ADFIT_SCRIPT_ID = 'kakao-adfit-script';

export const SidebarAdRail: React.FC<SidebarAdRailProps> = ({ side }) => {
  const pushedRef = useRef(false);

  const adsenseClient = (
    import.meta.env.VITE_ADSENSE_CLIENT_ID as string | undefined
  )?.trim();
  const adsenseSlot = (
    side === 'left'
      ? (import.meta.env.VITE_ADSENSE_LEFT_SLOT_ID as string | undefined)
      : (import.meta.env.VITE_ADSENSE_RIGHT_SLOT_ID as string | undefined)
  )?.trim();

  const adfitUnit = (
    side === 'left'
      ? (import.meta.env.VITE_KAKAO_ADFIT_LEFT_UNIT as string | undefined)
      : (import.meta.env.VITE_KAKAO_ADFIT_RIGHT_UNIT as string | undefined)
  )?.trim();

  const hasAdsense = Boolean(adsenseClient && adsenseSlot);
  const hasAdfit = !hasAdsense && Boolean(adfitUnit);

  useEffect(() => {
    if (!hasAdsense || !adsenseClient) return;

    if (!document.getElementById(ADSENSE_SCRIPT_ID)) {
      const script = document.createElement('script');
      script.id = ADSENSE_SCRIPT_ID;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
        adsenseClient
      )}`;
      document.head.appendChild(script);
    }

    if (!pushedRef.current) {
      pushedRef.current = true;
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch {
        // AdSense script will initialize slot once loaded
      }
    }
  }, [hasAdsense, adsenseClient]);

  useEffect(() => {
    if (!hasAdfit) return;
    if (!document.getElementById(ADFIT_SCRIPT_ID)) {
      const script = document.createElement('script');
      script.id = ADFIT_SCRIPT_ID;
      script.async = true;
      script.src = 'https://t1.daumcdn.net/kas/static/ba.min.js';
      document.head.appendChild(script);
    }
  }, [hasAdfit]);

  if (hasAdsense && adsenseClient && adsenseSlot) {
    return (
      <div className="w-[160px] rounded-xl border border-slate-800/70 bg-[#111827]/70 p-2">
        <div className="mb-1.5 text-center font-mono text-[10px] tracking-wider text-slate-500 uppercase">
          AD
        </div>
        <ins
          className="adsbygoogle block h-[600px] w-[144px] mx-auto"
          data-ad-client={adsenseClient}
          data-ad-slot={adsenseSlot}
          data-ad-format="vertical"
          data-full-width-responsive="false"
        />
      </div>
    );
  }

  if (hasAdfit && adfitUnit) {
    return (
      <div className="w-[160px] rounded-xl border border-slate-800/70 bg-[#111827]/70 overflow-hidden">
        <div className="py-1 text-center font-mono text-[10px] tracking-wider text-slate-500 uppercase border-b border-slate-800/60">
          AD
        </div>
        <ins
          className="kakao_ad_area block"
          data-ad-unit={adfitUnit}
          data-ad-width="160"
          data-ad-height="600"
        />
      </div>
    );
  }

  return (
    <div className="flex h-[600px] w-[160px] flex-col items-center justify-between rounded-xl border border-dashed border-slate-800/90 bg-[#111827]/55 p-4 text-center">
      <span className="rounded border border-slate-700/80 bg-[#0B0F17] px-2 py-0.5 font-mono text-[10px] font-semibold tracking-widest text-slate-400">
        AD · 160×600
      </span>

      <div className="space-y-2">
        <p className="text-xs font-semibold text-slate-300">
          {side === 'left' ? '좌측 수익형 광고' : '우측 수익형 광고'}
        </p>
        <p className="text-[11px] leading-relaxed text-slate-500">
          Google AdSense 또는
          <br />
          카카오 애드핏 연동 시
          <br />
          실제 광고가 송출됩니다
        </p>
      </div>

      <span className="font-mono text-[10px] text-slate-600">
        {side === 'left' ? 'LEFT RAIL' : 'RIGHT RAIL'}
      </span>
    </div>
  );
};
