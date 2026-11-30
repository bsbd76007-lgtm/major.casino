// Beaver Dam's look, scoped to .bd so the site's --mj-* tokens and rules stay
// untouched everywhere else. Flat fills only. Spacing stays on the site ramp.
export const STYLE_ID = 'beaver-dam';

export const CSS = `
.bd { display: grid; gap: 12px; padding: 16px; border-radius: 8px; background: #0f212e; color: #ffffff; }
.bd__head { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.bd__title { margin: 0; font-size: 20px; font-weight: 800; }
.bd__head-tools { display: flex; align-items: center; gap: 8px; margin-left: auto; }
.bd__banner { margin: 0; padding: 8px 12px; border-radius: 6px; background: #213743; color: #b1bad3; font-size: 13px; }

.bd__layout { display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: 16px; align-items: start; }
.bd__panel { display: grid; gap: 14px; padding: 16px; border-radius: 8px; background: #1a2c38; }
.bd__stage { display: grid; gap: 10px; min-width: 0; }
@media (max-width: 820px) {
  .bd { padding: 12px; }
  .bd__layout { grid-template-columns: minmax(0, 1fr); }
  .bd__stage { order: 1; }
  .bd__panel { order: 2; }
}

.bd__check { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: #b1bad3;
  font-size: 13px; font-weight: 600; }
.bd__switch { position: relative; width: 40px; height: 22px; border: 0; border-radius: 11px; background: #2f4553;
  cursor: pointer; transition: background-color .12s; }
.bd__switch::after { content: ''; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%;
  background: #ffffff; transition: transform .12s; }
.bd__switch[aria-checked="true"] { background: #00e701; }
.bd__switch[aria-checked="true"]::after { transform: translateX(18px); }
.bd__switch:focus-visible { outline: none; box-shadow: 0 0 0 2px #557086; }
.bd__switch:disabled { opacity: .5; cursor: not-allowed; }
.bd__error { margin: 0; color: #ff6b6b; font-size: 13px; }
.bd__note { margin: 0; color: #b1bad3; font-size: 12px; }

.bd__hud { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-height: 32px; }
.bd__chip { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; border-radius: 14px;
  background: #213743; color: #b1bad3; font-size: 12px; font-weight: 700; }
.bd__chip b { color: #ffffff; font-family: var(--mj-num); font-variant-numeric: tabular-nums; }
.bd__chip--free { background: #00e701; color: #05080f; }
.bd__chip--free b { color: #05080f; }
.bd__chip--mult { background: #e0b055; color: #05080f; }
.bd__chip--mult b { color: #05080f; }
.bd__win { margin-left: auto; font-family: var(--mj-num); font-variant-numeric: tabular-nums; font-size: 18px; font-weight: 800; }
.bd__win--on { color: #00e701; }

.bd__board-wrap { position: relative; width: 100%; max-width: 560px; margin: 0 auto; }
.bd__board { position: relative; width: 100%; aspect-ratio: 1 / 1; overflow: hidden; border-radius: 8px;
  background: #13303f; border: 2px solid #2f4553; touch-action: manipulation; }
.bd__tile { position: absolute; top: 0; left: 0; padding: 2px; box-sizing: border-box; }
.bd__tile-face { width: 100%; height: 100%; padding: 4px; box-sizing: border-box; border-radius: 6px; background: #1d4152; }
.bd__tile-face--blank { background: #183746; }
.bd__tile-face--hot { background: #2c5a6e; }
.bd__beaver { position: absolute; top: 0; left: 0; z-index: 2; pointer-events: none; }
.bd__meter { display: flex; align-items: center; gap: 8px; color: #b1bad3; font-size: 12px; font-weight: 600; }
.bd__meter-bar { flex: 1 1 auto; height: 6px; border-radius: 3px; background: #213743; overflow: hidden; }
.bd__meter-fill { height: 100%; background: #c08552; transition: width .25s; }

.bd__overlay { position: absolute; inset: 0; z-index: 3; display: grid; place-items: center; pointer-events: none; }
.bd__overlay-card { padding: 16px 24px; border-radius: 8px; background: #0f212e; border: 2px solid #00e701;
  text-align: center; font-size: 20px; font-weight: 800; }
.bd__overlay-card small { display: block; margin-top: 4px; color: #b1bad3; font-size: 13px; font-weight: 600; }
.bd__overlay-card--gold { border-color: #e0b055; }
.bd__overlay-card .bd__amount { display: block; margin-top: 6px; font-family: var(--mj-num); font-size: 24px; color: #00e701; }

.bd__modal { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; padding: 16px; background: rgba(5, 8, 15, .7); }
.bd__dialog { display: grid; gap: 12px; width: min(460px, 100%); max-height: calc(100vh - 32px); overflow: auto; padding: 20px;
  border-radius: 8px; background: #1a2c38; color: #ffffff; }
.bd__dialog h2 { margin: 0; font-size: 18px; }
.bd__dialog-row { display: flex; gap: 8px; }
.bd__mono { font-family: var(--mj-num); font-size: 12px; word-break: break-all; color: #b1bad3; }
.bd__ok { margin: 0; color: #00e701; font-weight: 700; }
.bd__bad { margin: 0; color: #ff6b6b; font-weight: 700; }
.bd__mini { display: grid; gap: 2px; width: 100%; max-width: 240px; }
.bd__mini-row { display: grid; gap: 2px; }
.bd__mini-cell { aspect-ratio: 1 / 1; border-radius: 3px; background: #183746; }
.bd__link { padding: 0; border: 0; background: none; color: #b1bad3; font: inherit; font-size: 12px; text-decoration: underline; cursor: pointer; }
`;
