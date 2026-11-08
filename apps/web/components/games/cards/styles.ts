// Shared table and card styles for the card games. The felt is one flat
// green; cards are white plates with a hard edge, and the turn is a plain
// 3D flip — no glow, no gradient.
export const CARD_STYLE_ID = 'mj-card-table-styles';
export const CARD_CSS = `
.ctable { position: relative; display: flex; flex-direction: column; gap: 16px; padding: 20px;
  min-height: 380px; background: #101216; border: 1px solid var(--mj-line); border-radius: var(--mj-r-lg);
  isolation: isolate; }
.ctable__ring { display: none; }
.ctable__row { display: flex; justify-content: center; align-items: flex-start; gap: 24px; flex-wrap: wrap; }
.ctable__zone { display: flex; flex-direction: column; align-items: center; gap: 10px; min-width: 140px;
  padding: 12px; border: 1.5px dashed rgba(255,255,255,.18); border-radius: 8px; }
.ctable__zone--win { border: 2px solid #22c55e; background: rgba(34,197,94,.08); }
.ctable__zone--lose { opacity: .7; }
.ctable__label { font-size: 11px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase;
  color: rgba(255,255,255,.72); }
.ctable__total { min-width: 32px; padding: 2px 8px; font-family: var(--mj-num); font-size: 15px; font-weight: 800;
  text-align: center; color: var(--mj-text); background: var(--mj-panel-2); border-radius: 3px; }
.ctable__hand { display: flex; gap: 8px; min-height: 130px; }
.ctable__hand--fan .pcard + .pcard { margin-left: -46px; }
.ctable__note { margin: 0; font-size: 12px; text-align: center; color: rgba(255,255,255,.55); }
.ctable__verdict { align-self: center; padding: 6px 12px; font-size: 13px; font-weight: 800;
  letter-spacing: .06em; text-transform: uppercase; color: var(--mj-text); background: var(--mj-panel-2); border-radius: var(--mj-r); }

.pcard { --w: 92px; display: inline-block; width: var(--w); height: calc(var(--w) * 1.4); flex: none;
  perspective: 600px; }
.pcard--sm { --w: 60px; }
.pcard--lg { --w: 128px; }
.pcard__inner { position: relative; display: block; width: 100%; height: 100%;
  transform-style: preserve-3d; transition: transform .5s cubic-bezier(.3,.7,.2,1); }
.pcard--up .pcard__inner { transform: rotateY(180deg); }
.pcard__back, .pcard__face { position: absolute; inset: 0; backface-visibility: hidden;
  border-radius: calc(var(--w) * .09); border: 1.5px solid #0a0f14; box-sizing: border-box; }
.pcard__back { display: grid; place-items: center; background: #1f57d6; }
.pcard__back-frame { width: 76%; height: 82%; border: 1.5px solid #5a86ec; border-radius: 4px; }
.pcard__face { display: flex; align-items: center; justify-content: center; color: #16171c;
  background: #fbfaf7; transform: rotateY(180deg); }
.pcard__face--red { color: #c8283c; }
.pcard__index { position: absolute; top: 4px; left: 5px; display: flex; flex-direction: column; align-items: center;
  line-height: 1; }
.pcard__index b { font-family: var(--mj-num); font-size: calc(var(--w) * .2); font-weight: 800; }
.pcard__index--flip { top: auto; left: auto; right: 5px; bottom: 4px; transform: rotate(180deg); }
.pcard__pip { width: calc(var(--w) * .46); height: calc(var(--w) * .46); }
.pcard--win .pcard__face { border: 3px solid #22c55e; }
.pcard--lose .pcard__face { border-color: #0a0f14; filter: saturate(.6) brightness(.9); }
.pcard--deal { animation: pcard-in .24s ease-out both; }
@keyframes pcard-in { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: none; } }

.cbj-actions { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.cbj-actions button { min-height: 52px; font: inherit; font-size: 15px; font-weight: 800; color: var(--mj-text);
  background: var(--mj-panel-2); border: 1px solid var(--mj-line); border-radius: var(--mj-r); cursor: pointer; }
.cbj-actions button:first-child { color: var(--mj-on-accent); background: var(--mj-accent-deep); border-color: transparent; }
.cbj-actions button:disabled { opacity: .45; cursor: not-allowed; }
.cbets { display: grid; gap: 8px; }
.cbets--3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.cbets--2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.cbets--4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.cbet { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 10px 6px; font: inherit;
  color: var(--mj-text); background: var(--mj-panel-2); border: 2px solid var(--mj-line); border-radius: var(--mj-r);
  cursor: pointer; transition: border-color var(--mj-t), background var(--mj-t); }
.cbet b { font-size: 13px; font-weight: 800; }
.cbet small { font-family: var(--mj-num); font-size: 12px; color: var(--mj-muted); }
.cbet:hover:not(:disabled) { border-color: var(--mj-line-2); }
.cbet[aria-pressed="true"] { border-color: var(--mj-accent); background: color-mix(in srgb, var(--mj-accent-deep) 18%, var(--mj-panel-2)); }
.cbet:disabled { opacity: .5; cursor: not-allowed; }
.cbet--red b { color: #e5485a; }
.cbet__suit { color: var(--mj-text); }
.cbet__suit--red { color: #e5485a; }
.cpay { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; margin: 0; font-size: 13px; }
.cpay dt { color: var(--mj-muted); }
.cpay dd { margin: 0; font-family: var(--mj-num); font-weight: 700; text-align: right; }
.cpay .cpay--hit { color: #22c55e; }

@media (max-width: 560px) {
  .ctable { padding: 12px; min-height: 280px; }
  .ctable__row { gap: 12px; }
  .ctable__zone { min-width: 0; flex: 1 1 0; padding: 8px; }
  .pcard { --w: 66px; }
  .pcard--lg { --w: 96px; }
  .pcard--sm { --w: 44px; }
  .ctable__hand { min-height: 94px; gap: 4px; }
  .ctable__hand--fan .pcard + .pcard { margin-left: -32px; }
}
@media (prefers-reduced-motion: reduce) {
  .pcard__inner { transition: none; }
  .pcard--deal { animation: none; }
}
`;
