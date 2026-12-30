'use client';

import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

import { useInjectedStyles } from '@/lib/useInjectedStyles';

// Reusable bet-panel controls. Each comes in two looks:
//   default — the site's own tokens (--mj-accent-deep fill, --mj-on-accent text)
//   stake   — the green Stake-style look every game shares, kept to its own classes so
//             it can be rolled out to other games by passing the variant.
// Nothing here touches the global --mj-* tokens.

export type PanelVariant = 'default' | 'stake';

const STYLE_ID = 'panel-controls';
const CSS = `
.pbtn { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%;
  height: 48px; padding: 0 16px; border: 0; border-radius: 6px; font: inherit; font-weight: 700;
  font-size: 15px; cursor: pointer; transition: background-color .12s, transform .06s, box-shadow .06s; }
.pbtn:focus-visible { outline: none; box-shadow: var(--mj-ring); }
.pbtn:disabled { opacity: .5; cursor: not-allowed; }
.pbtn--default { color: var(--mj-on-accent); background: var(--mj-accent-deep); }
.pbtn--default:not(:disabled):hover { background: var(--mj-accent-mid); }
.pbtn--stake { color: #220a03; background: #ff7a59; box-shadow: 0 4px 0 #c4553a; }
.pbtn--stake:not(:disabled):hover { background: #ff9478; }
.pbtn--stake:not(:disabled):active { transform: translateY(2px); box-shadow: 0 2px 0 #c4553a; }
.pbtn--stake:focus-visible { box-shadow: 0 4px 0 #c4553a, 0 0 0 2px #6a5590; }

.sbtn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 40px;
  height: 36px; padding: 0 12px; border: 0; border-radius: 4px; font: inherit; font-weight: 600;
  font-size: 13px; cursor: pointer; transition: background-color .12s; }
.sbtn:focus-visible { outline: none; box-shadow: var(--mj-ring); }
.sbtn:disabled { opacity: .5; cursor: not-allowed; }
.sbtn--default { color: var(--mj-text); background: var(--mj-hover); }
.sbtn--default:not(:disabled):hover { background: var(--mj-line-2); }
.sbtn--stake { color: #ffffff; background: #342648; }
.sbtn--stake:not(:disabled):hover { background: #41305a; }
.sbtn--stake[aria-pressed="true"], .sbtn--stake[aria-selected="true"] { background: #6a5590; }
.sbtn--stake:focus-visible { box-shadow: 0 0 0 2px #6a5590; }

.pfield { display: grid; gap: 6px; }
.pfield__label { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; font-weight: 600; }
.pfield--default .pfield__label { color: var(--mj-muted); }
.pfield--stake .pfield__label { color: #b9a9c9; }
.pfield__row { display: flex; align-items: stretch; gap: 6px; }
.pinput { flex: 1 1 auto; min-width: 0; height: 40px; padding: 0 12px; border-radius: 4px; font-family: var(--mj-num);
  font-size: 14px; font-variant-numeric: tabular-nums; outline: none; transition: border-color .12s; }
.pinput--default { color: var(--mj-text); background: var(--mj-panel-2); border: 2px solid var(--mj-line-2); }
.pinput--default:focus { border-color: var(--mj-accent); }
.pinput--stake { color: #ffffff; background: #150e1d; border: 2px solid #342648; }
.pinput--stake:hover { border-color: #41305a; }
.pinput--stake:focus { border-color: #6a5590; }
.pinput:disabled { opacity: .6; }

.ptabs { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 4px; padding: 4px; border-radius: 6px; }
.ptabs--default { background: var(--mj-panel-2); }
.ptabs--stake { background: #150e1d; }
.ptabs .sbtn { width: 100%; }
.ptabs--stake .sbtn--stake { background: transparent; }
.ptabs--stake .sbtn--stake:not(:disabled):hover { background: #2a1f3a; }
.ptabs--stake .sbtn--stake[aria-selected="true"] { background: #342648; }
`;

function useControls() {
  useInjectedStyles(STYLE_ID, CSS);
}

export interface PrimaryButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: PanelVariant;
}

/** The panel's main action (Spin, Bet): full width, 48px. */
export function PrimaryButton({ variant = 'default', className, type = 'button', ...rest }: PrimaryButtonProps) {
  useControls();
  return <button type={type} className={`pbtn pbtn--${variant}${className ? ` ${className}` : ''}`} {...rest} />;
}

/** Small actions beside a field (½, 2×) and tab buttons. */
export function SecondaryButton({ variant = 'default', className, type = 'button', ...rest }: PrimaryButtonProps) {
  useControls();
  return <button type={type} className={`sbtn sbtn--${variant}${className ? ` ${className}` : ''}`} {...rest} />;
}

export interface PanelInputProps extends InputHTMLAttributes<HTMLInputElement> {
  variant?: PanelVariant;
  label: ReactNode;
  /** Right-aligned note in the label row (a currency, a limit). */
  hint?: ReactNode;
  /** Buttons after the input, inside the same row. */
  addon?: ReactNode;
}

export function PanelInput({ variant = 'default', label, hint, addon, id, className, ...rest }: PanelInputProps) {
  useControls();
  return (
    <div className={`pfield pfield--${variant}`}>
      <label className="pfield__label" htmlFor={id}>
        <span>{label}</span>
        {hint && <span>{hint}</span>}
      </label>
      <div className="pfield__row">
        <input id={id} className={`pinput pinput--${variant}${className ? ` ${className}` : ''}`} {...rest} />
        {addon}
      </div>
    </div>
  );
}

export interface TabsProps<T extends string> {
  variant?: PanelVariant;
  value: T;
  options: ReadonlyArray<{ value: T; label: ReactNode }>;
  onChange: (value: T) => void;
  disabled?: boolean;
  label: string;
}

export function Tabs<T extends string>({ variant = 'default', value, options, onChange, disabled, label }: TabsProps<T>) {
  useControls();
  return (
    <div className={`ptabs ptabs--${variant}`} role="tablist" aria-label={label}>
      {options.map((o) => (
        <SecondaryButton
          key={o.value}
          variant={variant}
          role="tab"
          aria-selected={value === o.value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </SecondaryButton>
      ))}
    </div>
  );
}
