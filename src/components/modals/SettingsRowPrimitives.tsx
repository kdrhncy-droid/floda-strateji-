import React from 'react';
import { sound } from '../../utils/soundEngine';

interface SettingsSectionProps {
  title: string;
  description?: string;
  rightSlot?: React.ReactNode;
  testId?: string;
  children: React.ReactNode;
}

export const SettingsSection: React.FC<SettingsSectionProps> = ({
  title,
  description,
  rightSlot,
  testId,
  children,
}) => (
  <section
    data-testid={testId}
    className="rounded-xl bg-[#13100d] border border-[#caa15a]/25 overflow-hidden"
  >
    <div className="px-3.5 py-2.5 border-b border-[#29221a] bg-[#16120e]/80 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <h3 className="text-xs font-display font-bold text-[#e5c27b] tracking-wide truncate">
          {title}
        </h3>
        {description && (
          <p className="text-[11px] text-[#a79a84] mt-0.5 leading-snug">
            {description}
          </p>
        )}
      </div>
      {rightSlot && <div className="shrink-0">{rightSlot}</div>}
    </div>
    <div className="divide-y divide-[#241e17]">{children}</div>
  </section>
);

interface SettingsToggleRowProps {
  title: string;
  description: string;
  checked: boolean;
  onChange: () => void;
  icon?: React.ReactNode;
  testId?: string;
}

export const SettingsToggleRow: React.FC<SettingsToggleRowProps> = ({
  title,
  description,
  checked,
  onChange,
  icon,
  testId,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    data-testid={testId}
    onClick={() => {
      sound.playClick();
      onChange();
    }}
    className="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 hover:bg-[#1a1510]/80 transition-colors cursor-pointer"
  >
    <div className="min-w-0 flex-1">
      <div className="text-xs font-semibold text-[#f3ead7] flex items-center gap-1.5">
        {icon}
        <span className="truncate">{title}</span>
      </div>
      <div className="text-[11px] text-[#a79a84] mt-0.5 leading-snug">
        {description}
      </div>
    </div>
    <span
      aria-hidden="true"
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 ${
        checked
          ? 'bg-[#c89d54] border-[#e4be77]'
          : 'bg-[#221d17] border-[#42382c]'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full shadow-sm transition-transform duration-200 ${
          checked
            ? 'translate-x-5.5 bg-[#14100c]'
            : 'translate-x-1 bg-[#9f927d]'
        }`}
      />
    </span>
  </button>
);

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  title?: string;
}

interface SettingsSegmentedRowProps<T extends string> {
  title: string;
  description?: string;
  value: T;
  options: ReadonlyArray<SegmentedOption<T>>;
  onChange: (value: T) => void;
}

export function SettingsSegmentedRow<T extends string>({
  title,
  description,
  value,
  options,
  onChange,
}: SettingsSegmentedRowProps<T>) {
  return (
    <div className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold text-[#f3ead7]">{title}</div>
        {description && (
          <div className="text-[11px] text-[#a79a84] mt-0.5 leading-snug">
            {description}
          </div>
        )}
      </div>
      <div
        role="group"
        aria-label={title}
        className="inline-grid grid-flow-col auto-cols-fr gap-1 p-1 rounded-xl bg-[#0e0b08] border border-[#322a20] shrink-0"
      >
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={active}
              title={opt.title}
              onClick={() => {
                sound.playClick();
                onChange(opt.value);
              }}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#c89d54] text-[#110f0d] shadow-sm'
                  : 'text-[#cfc3ae] hover:text-[#faf3e3] hover:bg-[#1b1611]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
