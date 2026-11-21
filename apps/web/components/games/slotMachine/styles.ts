export const STYLE_ID = 'mj-slot-machine-styles';

export const CSS = `
.slot { display: flex; flex-direction: column; align-items: center; gap: 24px;
  width: 100%; max-width: 1180px; margin-inline: auto; padding: 10px;
  box-sizing: border-box; color: var(--mj-text);
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
@media (min-width: 1024px) {
  .slot { flex-direction: row; align-items: flex-start; justify-content: center; }
}

.slot__cabinet { position: relative; width: 100%; max-width: 760px; min-width: 0;
  padding: 14px 16px 16px; box-sizing: border-box; border-radius: 20px;
  background: #12161e;
  border: 2px solid var(--mj-gold-deep);
  box-shadow: inset 0 0 0 4px #12161e, inset 0 0 0 6px #3d2f15, 0 6px 0 #07090d; }

.slot__marquee { display: flex; align-items: center; justify-content: space-between;
  gap: 12px; margin-bottom: 14px; padding: 0 4px; }
.slot__title { margin: 0; font-family: var(--mj-display); font-size: 17px; font-weight: 800;
color: var(--mj-gold); }
.slot__meta { display: flex; gap: 8px; }
.slot__chip { padding: 4px 10px; font-family: var(--mj-num); font-size: 11px; font-weight: 700;
color: var(--mj-muted);
  background: #1a2029; border: 1px solid #4a3a1b; border-radius: 999px;
  font-variant-numeric: tabular-nums; }
.slot__chip--win { color: #141419; background: var(--mj-gold); border-color: var(--mj-gold); }

.slot__screen { position: relative; width: 100%; aspect-ratio: 5 / 3;
  border-radius: 14px; overflow: hidden; background: #07090d;
  border: 3px solid var(--mj-gold-deep);
  box-shadow: 0 0 0 4px #07090d, 0 0 0 6px #5a4520; }
.slot__canvas { display: block; width: 100%; height: 100%; }
.slot__bigwin { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: flex;
  flex-direction: column; align-items: center; gap: 4px; padding: 16px 24px; white-space: nowrap;
  background: #0d1016; border: 2px solid var(--mj-gold); border-radius: var(--mj-r-lg); }
.slot__bigwin span { font-family: var(--mj-display); font-size: 14px; color: var(--mj-gold); }
.slot__bigwin b { font-family: var(--mj-num); font-size: 28px; color: #fff; }


.slot__panel { display: flex; flex-direction: column; gap: 16px; width: 100%;
  max-width: 760px; min-width: 0; flex: 0 0 auto; padding: 16px; box-sizing: border-box;
  background: var(--mj-panel); border: 1px solid var(--mj-line); border-radius: var(--mj-r-lg);
  box-shadow: 0 4px 0 #07090d; }
@media (min-width: 1024px) { .slot__panel { width: 340px; } }

.slot__label { display: flex; justify-content: space-between; align-items: baseline;
  margin-bottom: 8px; font-size: 11px; font-weight: 700;color: var(--mj-dim); }
.slot__label b { font-size: 13px; color: var(--mj-gold); letter-spacing: 0;
  font-variant-numeric: tabular-nums; }

.slot__inputs { display: flex; gap: 6px; }
.slot__input { flex: 1 1 auto; min-width: 0; width: 100%; box-sizing: border-box;
  padding: 8px 8px; font-family: inherit; font-size: 15px; font-weight: 700;
  font-variant-numeric: tabular-nums; color: var(--mj-text); background: var(--mj-sunken);
  border: 1px solid var(--mj-line); border-radius: var(--mj-r-lg); outline: none;
  transition: border-color var(--mj-t), box-shadow var(--mj-t); }
.slot__input:focus-visible { border-color: var(--mj-accent); box-shadow: var(--mj-ring); }
.slot__input:disabled { opacity: .5; cursor: not-allowed; }

.slot__quick { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px;
  margin-top: 8px; }
.slot__mod { padding: 10px 4px; font-family: inherit; font-size: 12px; font-weight: 800;
  color: var(--mj-muted); background: var(--mj-sunken); border: 1px solid var(--mj-line); border-radius: var(--mj-r-lg);
  box-shadow: 0 2px 0 #000;
  cursor: pointer; transition: background var(--mj-t), color var(--mj-t), transform var(--mj-t), box-shadow var(--mj-t); }
.slot__mod:hover:not(:disabled) { color: #fff; background: var(--mj-line); }
.slot__mod:active:not(:disabled) { transform: translateY(2px); box-shadow: 0 0 0 #000; }
.slot__mod:focus-visible { outline: none; box-shadow: var(--mj-ring); }
.slot__mod:disabled { opacity: .45; cursor: not-allowed; box-shadow: none; }

.slot__spin { position: relative; width: 100%; padding: 12px; overflow: hidden;
  font-family: var(--mj-display); font-size: 17px; font-weight: 800;color: var(--mj-on-accent);
  background: var(--mj-accent-deep); border: none;
  border-radius: var(--mj-r-lg); cursor: pointer;
  box-shadow: inset 0 1px 0 rgba(255,255,255,.16), 0 4px 0 #123a94;
  transition: background var(--mj-t), box-shadow var(--mj-t), transform var(--mj-t); }
.slot__spin:hover:not(:disabled) { background: var(--mj-accent-mid);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.16), 0 4px 0 #123a94; }
.slot__spin:active:not(:disabled) { transform: translateY(4px);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.16), 0 0 0 #123a94; }
.slot__spin:focus-visible { outline: none; box-shadow: var(--mj-ring), 0 4px 0 #123a94; }
.slot__spin:disabled { color: var(--mj-muted);
  background: var(--mj-line); box-shadow: none; cursor: not-allowed; }
.slot__spin--busy { animation: slot-pulse 1s ease-in-out infinite; }
@keyframes slot-pulse { 50% { opacity: .72; } }

.slot__row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.slot__toggle { padding: 8px 8px; font-family: inherit; font-size: 12px; font-weight: 800;
  color: var(--mj-muted); background: var(--mj-sunken); border: 1px solid var(--mj-line); border-radius: var(--mj-r-lg);
  box-shadow: 0 2px 0 #000; cursor: pointer; }
.slot__toggle:active { transform: translateY(2px); box-shadow: none; }
.slot__toggle:hover { color: #fff; background: var(--mj-line); }
.slot__toggle:focus-visible { outline: none; box-shadow: var(--mj-ring); }
.slot__toggle[aria-pressed="true"] { color: var(--mj-on-accent); background: var(--mj-accent-deep); border-color: var(--mj-accent-deep); }

.slot__error { display: flex; align-items: center; justify-content: space-between; gap: 10px;
  margin: 0; padding: 10px; font-size: 12px; font-weight: 700; text-align: left;
  color: #d69199; background: rgba(239,68,68,.14); border: 1px solid rgba(239,68,68,.4);
  border-radius: var(--mj-r-lg); }
.slot__deposit { flex: 0 0 auto; padding: 6px 8px; font-family: inherit; font-size: 11px;
  font-weight: 800; letter-spacing: .04em; color: var(--mj-on-accent); background: var(--mj-accent-deep); border: 0;
  border-radius: var(--mj-r); cursor: pointer; }
.slot__deposit:hover { background: var(--mj-accent-mid); }
.slot__deposit:focus-visible { outline: none; box-shadow: var(--mj-ring); }

.slot__lines { display: flex; flex-direction: column; gap: 6px; margin: 0; padding: 0;
  list-style: none; }
.slot__line { display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 8px 10px; font-size: 12px; font-weight: 700; border-radius: var(--mj-r);
  background: #1d1a12; border: 1px solid #5a4520; }
.slot__line-name { display: flex; align-items: center; gap: 8px; color: var(--mj-gold-soft); }
.slot__swatch { width: 10px; height: 10px; border-radius: var(--mj-r-sm); }
.slot__line-pay { color: var(--mj-gold); font-family: var(--mj-num); font-variant-numeric: tabular-nums; }

.slot__paytable { border-top: 1px solid rgba(224,176,85,.18); padding-top: 14px; }
.slot__paytable-grid { display: grid; grid-template-columns: 1fr auto auto auto; gap: 4px 10px;
  font-size: 11px; font-variant-numeric: tabular-nums; }
.slot__paytable-head { font-weight: 800; color: var(--mj-dim); }
.slot__paytable-sym { display: flex; align-items: center; gap: 6px; color: var(--mj-muted);
  font-weight: 700; }
.slot__paytable-val { text-align: right; color: var(--mj-muted); font-family: var(--mj-num); }
.slot__foot { margin: 0; font-size: 10px; line-height: 1.5; color: var(--mj-line-2); }
@media (prefers-reduced-motion: reduce) {
}
@media (max-width: 1023px) {
  .slot__cabinet { padding: 12px; }
  .slot { gap: 10px; padding: 0; }
  .slot__panel { gap: 12px; padding: 12px; }
  .slot__spin { order: -2; min-height: 56px; }
  .slot__error { order: -1; }
  .slot__input { min-height: 44px; font-size: 16px; }
}
`;

