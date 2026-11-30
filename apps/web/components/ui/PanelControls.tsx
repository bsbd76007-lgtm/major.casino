'use client';

import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

import { useInjectedStyles } from '@/lib/useInjectedStyles';

// Reusable bet-panel controls. Each comes in two looks:
//   default — the site's own tokens (--mj-accent-deep fill, --mj-on-accent text)
//   beaver  — the green panel look Beaver Dam uses, kept to its own classes so
//             it can be rolled out to other games by passing the variant.
// Nothing here touches the global --mj-* tokens.

export type PanelVariant = 'default' | 'beaver';

const STYLE_ID = 'panel-controls';
const CSS = `
.pbtn { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%;
  height: 48px; padding: 0 16px; border: 0; border-radius: 6px; font: inherit; font-weight: 700;
  font-size: 15px; cursor: pointer; transition: background-color .12s, transform .06s, box-shadow .06s; }
.pbtn:focus-visible { outline: none; box-shadow: var(--mj-ring); }
.pbtn:disabled { opacity: .5; cursor: not-allowed; }
.pbtn--default { color: var(--mj-on-accent); background: var(--mj-accent-deep); }
.pbtn--default:not(:disabled):hover { background: var(--mj-accent-mid); }
.pbtn--beaver { color: #05080f; background: #00e701; box-shadow: 0 4px 0 #00a301; }
.pbtn--beaver:not(:disabled):hover { background: #1fff20; }
.pbtn--beaver:not(:disabled):active { transform: translateY(2px); box-shadow: 0 2px 0 #00a301; }
.pbtn--beaver:focus-visible { box-shadow: 0 4px 0 #00a301, 0 0 0 2px #557086; }

.sbtn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 40px;
  height: 36px; padding: 0 12px; border: 0; border-radius: 4px; font: inherit; font-weight: 600;
  font-size: 13px; cursor: pointer; transition: background-color .12s; }
.sbtn:focus-visible { outline: none; box-shadow: var(--mj-ring); }
.sbtn:disabled { opacity: .5; cursor: not-allowed; }
.sbtn--default { color: var(--mj-text); background: var(--mj-hover); }
.sbtn--default:not(:disabled):hover { background: var(--mj-line-2); }
.sbtn--beaver { color: #ffffff; background: #2f4553; }
.sbtn--beaver:not(:disabled):hover { background: #3d5564; }
.sbtn--beaver[aria-pressed="true"], .sbtn--beaver[aria-selected="true"] { background: #557086; }
.sbtn--beaver:focus-visible { box-shadow: 0 0 0 2px #557086; }

.pfield { display: grid; gap: 6px; }
.pfield__label { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; font-weight: 600; }
.pfield--default .pfield__label { color: var(--mj-muted); }
.pfield--beaver .pfield__label { color: #b1bad3; }
.pfield__row { display: flex; align-items: stretch; gap: 6px; }
.pinput { flex: 1 1 auto; min-width: 0; height: 40px; padding: 0 12px; border-radius: 4px; font-family: var(--mj-num);
  font-size: 14px; font-variant-numeric: tabular-nums; outline: none; transition: border-color .12s; }
.pinput--default { color: var(--mj-text); background: var(--mj-panel-2); border: 2px solid var(--mj-line-2); }
.pinput--default:focus { border-color: var(--mj-accent); }
.pinput--beaver { color: #ffffff; background: #0f212e; border: 2px solid #2f4553; }
.pinput--beaver:hover { border-color: #3d5564; }
.pinput--beaver:focus { border-color: #557086; }
.pinput:disabled { opacity: .6; }

.ptabs { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 4px; padding: 4px; border-radius: 6px; }
.ptabs--default { background: var(--mj-panel-2); }
.ptabs--beaver { background: #0f212e; }
.ptabs .sbtn { width: 100%; }
.ptabs--beaver .sbtn--beaver { background: transparent; }
.ptabs--beaver .sbtn--beaver:not(:disabled):hover { background: #213743; }
.ptabs--beaver .sbtn--beaver[aria-selected="true"] { background: #2f4553; }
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
