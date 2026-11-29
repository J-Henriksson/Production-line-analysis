import { ORG } from '../data/plant';
import { fmtClock, useSim } from '../sim/store';
import { useUI, type Page } from '../sim/ui';
import { usePolicy } from '../sim/policy';
import { Icon, Mark } from '../components/Icon';
import { Scenarios } from './Scenarios';

const NAV: { id: Page; label: string }[] = [
  { id: 'plant', label: 'Plant' },
  { id: 'ripple', label: 'Ripple' },
  { id: 'plan', label: 'Inspection plan' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'report', label: 'Report' },
];

export function TopBar() {
  const page = useUI((s) => s.page);
  const setPage = useUI((s) => s.setPage);
  const scenariosOpen = useUI((s) => s.scenariosOpen);
  const theme = useUI((s) => s.theme);
  const open = useSim((s) => Object.values(s.incidents).filter((i) => i.resolvedAt == null).length);
  return (
    <header className="top">
      <button className="brand" onClick={() => setPage('plant')}>
        <Mark />
        <span>{ORG.product}</span>
      </button>
      <nav className="nav">
        {NAV.map((n) => (
          <button key={n.id} className={page === n.id ? 'on' : ''} onClick={() => setPage(n.id)}>
            {n.label}
            {n.id === 'ripple' && open > 0 && <i className="nav-n">{open}</i>}
          </button>
        ))}
      </nav>
      <div className="top-fill" />
      <div className="top-site">
        <span>{ORG.company}</span>
        <b>{ORG.site}</b>
      </div>
      <Clock />
      <Threshold />
      <button className="top-theme" onClick={() => useUI.getState().setTheme(theme === 'light' ? 'dark' : 'light')} title="Switch between light and dark (T)">
        <i className={theme} />{theme === 'light' ? 'Dark mode' : 'Light mode'}
      </button>
      <div className="top-pop">
        <button className="btn solid ask-btn" onClick={() => { const ui = useUI.getState(); ui.setPage('plant'); ui.setAgent(!ui.agentOpen); }} title="Ask the detective (A)" aria-label="Ask the detective">
          <Icon name="search" size={12} />
          <span>Ask the detective</span>
        </button>
      </div>
      <div className="top-pop">
        <button className={`btn line scen-btn ${scenariosOpen ? 'on' : ''}`} onClick={() => useUI.getState().setScenarios(!scenariosOpen)} title="Scenarios (D)" aria-label="Scenarios">
          <Icon name="play" size={12} />
          <span>Scenarios</span>
        </button>
        <Scenarios />
      </div>
    </header>
  );
}

function Clock() {
  const now = useSim((s) => s.clock0 + s.t * 1000);
  return (
    <div className="top-clock">
      <span>Shift B</span>
      <b className="mono">{fmtClock(now)}</b>
    </div>
  );
}

/** Every station has its own limit (Inspection plan). This shifts all of them at once. */
function Threshold() {
  const off = usePolicy((s) => s.offset);
  const setOff = usePolicy((s) => s.setOffset);
  return (
    <label className="top-thr" title="Every station has its own alert limit, set in the inspection plan. Drag right to tighten all of them, left to loosen.">
      <span>All limits</span>
      <input type="range" min={-0.1} max={0.1} step={0.01} value={off} onChange={(e) => setOff(Number(e.target.value))} />
      <b className="mono">{off === 0 ? '±0.00' : `${off > 0 ? '+' : '−'}${Math.abs(off).toFixed(2)}`}</b>
    </label>
  );
}
