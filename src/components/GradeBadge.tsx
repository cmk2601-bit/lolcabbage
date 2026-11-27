import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Grade } from '../types/aram';
import { GRADE_META, GRADES } from '../utils/grades';

interface GradeBadgeProps {
  grade: Grade;
  size?: 'sm' | 'md';
}

export const GradeBadge: React.FC<GradeBadgeProps> = ({ grade, size = 'md' }) => {
  const meta = GRADE_META[grade];
  const sizeClass = size === 'sm' ? 'w-6 h-6 text-xs' : 'w-7 h-7 text-xs';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-md border font-mono font-bold tabular-nums shrink-0 select-none ${sizeClass} ${meta.badgeClass}`}
      title={`${grade}등급 (${meta.label})`}
    >
      {grade}
    </span>
  );
};

interface GradePickerButtonsProps {
  value: Grade;
  onChange: (grade: Grade) => void;
}

export const GradePickerButtons: React.FC<GradePickerButtonsProps> = ({
  value,
  onChange,
}) => {
  return (
    <div className="flex items-center gap-1" role="group" aria-label="등급 선택">
      {GRADES.map((g) => {
        const active = value === g;
        const meta = GRADE_META[g];
        return (
          <button
            key={g}
            type="button"
            onClick={() => onChange(g)}
            className={`h-8 w-8 rounded-md border font-mono text-xs font-bold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              active
                ? `${meta.badgeClass} ring-1 ring-inset ring-current`
                : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
            }`}
            aria-pressed={active}
            title={`${g}등급 (${meta.label})`}
          >
            {g}
          </button>
        );
      })}
    </div>
  );
};

interface GradeInlineSelectProps {
  value: Grade;
  onChange: (grade: Grade) => void;
}

export const GradeInlineSelect: React.FC<GradeInlineSelectProps> = ({
  value,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const meta = GRADE_META[value];

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center gap-0.5 h-7 px-1.5 rounded-md border font-mono text-xs font-bold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${meta.badgeClass} hover:brightness-110`}
        title={`등급 변경 (현재 ${value})`}
        aria-expanded={open}
      >
        <span>{value}</span>
        <ChevronDown className="w-3 h-3 opacity-70" />
      </button>

      {open && (
        <div className="absolute left-0 top-8 z-30 w-36 rounded-lg border border-slate-700/80 bg-[#111827] p-1 shadow-xl">
          {GRADES.map((g) => {
            const gMeta = GRADE_META[g];
            const isSelected = g === value;
            return (
              <button
                key={g}
                type="button"
                onClick={() => {
                  onChange(g);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                  isSelected
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-300 hover:bg-slate-800/60'
                }`}
              >
                <span className={`font-mono font-bold ${gMeta.textClass}`}>
                  {g} 등급
                </span>
                <span className="text-[11px] text-slate-400">{gMeta.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
