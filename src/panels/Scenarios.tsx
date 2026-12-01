import { useEffect } from 'react';
import { STATION_BY_ID } from '../data/plant';
import { SCENARIOS } from '../data/scenarios';
import { useSim } from '../sim/store';
import { useUI } from '../sim/ui';
import { Icon } from '../components/Icon';
import { hasWalk, useTour } from '../tour/tour';

/** Scenario controls: start or clear a flaw. A scenario with a walk of its own is told step by step when it is started. */
export function Scenarios() {
  const open = useUI((s) => s.scenariosOpen);
  const incidents = useSim((s) => s.incidents);
  const auto = useSim((s) => s.auto);
  const running = useSim((s) => s.running);
  const { trigger, resolve, reset, setAuto, setRunning } = useSim.getState();
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest('.top-pop')) useUI.getState().setScenarios(false);
    };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [open]);
  if (!open) return null;
  return (
    <div className="scen">
      <div className="scen-demo">
        <div>
          <div className="scen-t">The demo</div>
          <div className="scen-d">The whole story, told by the app itself, in about three minutes</div>
        </div>
        <button
          className="btn solid sm"
          onClick={() => {
            useUI.getState().setScenarios(false);
            useTour.getState().start();
          }}
        >
          Run
        </button>
      </div>
      <div className="scen-h">Introduce a flaw</div>
      {SCENARIOS.map((sc, i) => {
        const inc = incidents[sc.id];
        const active = inc && inc.resolvedAt == null;
        const walk = hasWalk(sc.id);
        // with a walk, Start plays it: how the flaw travels through the plant and is fixed from Ripple
        const start = () => {
          if (!walk) return trigger(sc.id);
          useUI.getState().setScenarios(false);
          useTour.getState().start({ walk: sc.id });
        };
        return (
          <div key={sc.id} className="scen-row">
            <kbd>{i + 1}</kbd>
            <div>
              <div className="scen-t">{sc.short}</div>
              <div className="scen-d">{STATION_BY_ID[sc.origin].name} · Hall {sc.hall}{walk && ' · shown step by step: how it spreads, and the fix in Ripple'}</div>
            </div>
            {active ? (
              <button className="btn line sm" onClick={() => resolve(sc.id)}>Clear</button>
            ) : (
              <button className="btn solid sm" onClick={start} title={walk ? 'Walks this flaw from the check that let it through to the fix. → moves on, ← goes back, Esc leaves' : undefined}>Start</button>
            )}
          </div>
        );
      })}
      <div className="scen-f">
        <label>
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Start the seal flaw on load
        </label>
        <button className="btn line sm" onClick={() => setRunning(!running)} title={running ? 'Pause' : 'Run'}><Icon name={running ? 'pause' : 'play'} size={12} /></button>
        <button className="btn line sm" onClick={() => reset()}><Icon name="reset" size={12} /> Reset <kbd>R</kbd></button>
      </div>
    </div>
  );
}
