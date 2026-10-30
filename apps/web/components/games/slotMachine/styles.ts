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
  background: #0d1016;
  border: 1px solid var(--mj-gold-deep);
  box-shadow:
    inset 0 0 0 4px #0d1016,
    inset 0 0 0 5px rgba(224,176,85,.35),
    0 32px 64px -24px rgba(0,0,0,.85),
    0 0 0 1px rgba(0,0,0,.6); }

/* Marquee bulbs: flat discs that chase in three phases, and flash together on a win. */
.slot__bulbs { display: flex; justify-content: space-between; gap: 4px;
  margin: 0 4px 12px; }
.slot__bulbs i { width: 6px; height: 6px; border-radius: 50%; background: #4a3a1c;
  animation: slot-bulb 0.6s steps(1, end) infinite; }
@keyframes slot-bulb { 0%, 66% { background: #4a3a1c; box-shadow: none; }
  33% { background: var(--mj-gold-soft); box-shadow: 0 0 8px rgba(240,203,133,.8); } }
.slot__cabinet--win .slot__bulbs i { animation: slot-bulb-win 0.32s steps(1, end) infinite;
  animation-delay: 0s !important; }
@keyframes slot-bulb-win { 0% { background: var(--mj-gold-soft); box-shadow: 0 0 10px rgba(240,203,133,.9); }
  50% { background: #4a3a1c; box-shadow: none; } }

.slot__marquee { display: flex; align-items: center; justify-content: space-between;
  gap: 12px; margin-bottom: 14px; padding: 0 4px; }
.slot__title { margin: 0; font-family: var(--mj-display); font-size: 17px; font-weight: 800;
  letter-spacing: .14em; text-transform: uppercase; color: var(--mj-gold);
  text-shadow: 0 0 18px rgba(224,176,85,.35); }
.slot__meta { display: flex; gap: 8px; }
.slot__chip { padding: 4px 10px; font-family: var(--mj-num); font-size: 11px; font-weight: 700;
  letter-spacing: .04em; text-transform: uppercase; color: var(--mj-muted);
  background: #151a22; border: 1px solid rgba(224,176,85,.22); border-radius: 999px;
  font-variant-numeric: tabular-nums; }
.slot__chip--win { color: #141419; background: var(--mj-gold); border-color: var(--mj-gold); }

.slot__screen { position: relative; width: 100%; aspect-ratio: 5 / 3;
  border-radius: 14px; overflow: hidden; background: #06080c;
  border: 2px solid var(--mj-gold-deep);
  box-shadow: 0 0 0 4px #07090d, 0 0 0 5px rgba(224,176,85,.28),
    inset 0 0 40px rgba(0,0,0,.9); }
.slot__canvas { display: block; width: 100%; height: 100%; }

.slot__flash { position: absolute; inset: auto 0 0 0; padding: 10px;
  text-align: center; font-family: var(--mj-display); font-size: 15px; font-weight: 800;
  letter-spacing: .06em; text-transform: uppercase;
  color: #141419; background: var(--mj-gold); border-top: 1px solid var(--mj-gold-soft);
  pointer-events: none; animation: slot-flash-in .35s ease both; }
@keyframes slot-flash-in { from { transform: translateY(100%); } to { transform: translateY(0); } }

.slot__panel { display: flex; flex-direction: column; gap: 16px; width: 100%;
  max-width: 760px; min-width: 0; flex: 0 0 auto; padding: 16px; box-sizing: border-box;
  background: var(--mj-panel); border: var(--mj-edge); border-radius: var(--mj-r-lg); }
@media (min-width: 1024px) { .slot__panel { width: 340px; } }

.slot__label { display: flex; justify-content: space-between; align-items: baseline;
  margin-bottom: 8px; font-size: 11px; font-weight: 700; letter-spacing: .1em;
  text-transform: uppercase; color: var(--mj-dim); }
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
  cursor: pointer; transition: background var(--mj-t), color var(--mj-t), transform var(--mj-t); }
.slot__mod:hover:not(:disabled) { color: #fff; background: var(--mj-line); }
.slot__mod:active:not(:disabled) { transform: translateY(1px); }
.slot__mod:focus-visible { outline: none; box-shadow: var(--mj-ring); }
.slot__mod:disabled { opacity: .45; cursor: not-allowed; }

.slot__spin { position: relative; width: 100%; padding: 12px; overflow: hidden;
  font-family: var(--mj-display); font-size: 17px; font-weight: 800; letter-spacing: .16em;
  text-transform: uppercase; color: var(--mj-on-accent);
  background: var(--mj-accent-deep); border: none;
  border-radius: var(--mj-r-lg); cursor: pointer;
  box-shadow: 0 12px 24px -8px rgba(31,87,214,.6), inset 0 1px 0 rgba(255,255,255,.16);
  transition: background var(--mj-t), box-shadow var(--mj-t), transform var(--mj-t); }
.slot__spin:hover:not(:disabled) { background: var(--mj-accent-mid);
  box-shadow: 0 16px 30px -8px rgba(31,87,214,.75), inset 0 1px 0 rgba(255,255,255,.16); }
.slot__spin:active:not(:disabled) { transform: translateY(2px); }
.slot__spin:focus-visible { outline: none; box-shadow: var(--mj-ring); }
.slot__spin:disabled { color: var(--mj-muted);
  background: var(--mj-line); box-shadow: none; cursor: not-allowed; }
.slot__spin--busy { animation: slot-pulse 1s ease-in-out infinite; }
@keyframes slot-pulse { 50% { opacity: .72; } }

.slot__row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.slot__toggle { padding: 8px 8px; font-family: inherit; font-size: 12px; font-weight: 800;
  color: var(--mj-muted); background: var(--mj-sunken); border: 1px solid var(--mj-line); border-radius: var(--mj-r-lg);
  cursor: pointer; }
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
  background: rgba(224,176,85,.08); border: 1px solid rgba(224,176,85,.3); }
.slot__line-name { display: flex; align-items: center; gap: 8px; color: var(--mj-gold-soft); }
.slot__swatch { width: 10px; height: 10px; border-radius: var(--mj-r-sm); }
.slot__line-pay { color: var(--mj-gold); font-family: var(--mj-num); font-variant-numeric: tabular-nums; }

.slot__paytable { border-top: 1px solid rgba(224,176,85,.18); padding-top: 14px; }
.slot__paytable-grid { display: grid; grid-template-columns: 1fr auto auto auto; gap: 4px 10px;
  font-size: 11px; font-variant-numeric: tabular-nums; }
.slot__paytable-head { font-weight: 800; letter-spacing: .08em; text-transform: uppercase;
  color: var(--mj-dim); }
.slot__paytable-sym { display: flex; align-items: center; gap: 6px; color: var(--mj-muted);
  font-weight: 700; }
.slot__paytable-val { text-align: right; color: var(--mj-muted); font-family: var(--mj-num); }
.slot__foot { margin: 0; font-size: 10px; line-height: 1.5; color: var(--mj-line-2); }
@media (prefers-reduced-motion: reduce) {
  .slot__bulbs i, .slot__cabinet--win .slot__bulbs i { animation: none; background: #6b5427; }
}
@media (max-width: 1023px) {
  .slot__cabinet { padding: 12px; }
  .slot__bulbs { margin-bottom: 8px; }
  .slot__bulbs i:nth-child(even) { display: none; }
  .slot { gap: 10px; padding: 0; }
  .slot__panel { gap: 12px; padding: 12px; }
  .slot__spin { order: -2; min-height: 56px; }
  .slot__error { order: -1; }
  .slot__input { min-height: 44px; font-size: 16px; }
}
`;

