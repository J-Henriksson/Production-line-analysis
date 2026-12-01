import { useEffect } from 'react';
import { STATION_BY_ID } from '../data/plant';
import { SCENARIOS } from '../data/scenarios';
import { useSim } from '../sim/store';
import { useUI } from '../sim/ui';
import { Icon } from '../components/Icon';
import { useTour } from '../tour/tour';

/** Scenario controls: start or clear a flaw. */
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
        return (
          <div key={sc.id} className="scen-row">
            <kbd>{i + 1}</kbd>
            <div>
              <div className="scen-t">{sc.short}</div>
              <div className="scen-d">{STATION_BY_ID[sc.origin].name} · Hall {sc.hall}</div>
            </div>
            {active ? (
              <button className="btn line sm" onClick={() => resolve(sc.id)}>Clear</button>
            ) : (
              <button className="btn solid sm" onClick={() => trigger(sc.id)}>Start</button>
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
