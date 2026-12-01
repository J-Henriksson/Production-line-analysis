import { useEffect } from 'react';
import { SCENARIOS } from './data/scenarios';
import { PlantMap } from './map/PlantMap';
import { camera } from './map/camera';
import { Architecture } from './pages/Architecture';
import { Customers } from './pages/Customers';
import { Policy } from './pages/Policy';
import { Report } from './pages/Report';
import { Ripple } from './pages/Ripple';
import { AgentDrawer } from './panels/AgentDrawer';
import { CaseFile } from './panels/CaseFile';
import { Rail } from './panels/Rail';
import { StationDrawer } from './panels/StationDrawer';
import { SupportDrawer } from './panels/SupportDrawer';
import { TopBar } from './panels/TopBar';
import { prefetchFeedback } from './agent/feedback';
import { TICK, useSim } from './sim/store';
import { Tour } from './tour/Tour';
import { pageFromHash, useUI } from './sim/ui';

export default function App() {
  const page = useUI((s) => s.page);
  const theme = useUI((s) => s.theme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const id = setInterval(() => useSim.getState().tick(), TICK * 1000);
    return () => clearInterval(id);
  }, []);

  // on Databricks, read the customer feedback ahead of time: the Customers tab then opens with it there
  useEffect(() => {
    const t = setTimeout(prefetchFeedback, 1200);
    return () => clearTimeout(t);
  }, []);

  // ?case=seal starts that incident and opens its case file once it has had time to spread
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('case');
    if (!id || !SCENARIOS.some((s) => s.id === id)) return;
    useSim.getState().trigger(id);
    const t = setTimeout(() => useUI.getState().investigate(id), 25_000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const onHash = () => useUI.setState({ page: pageFromHash() });
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input, textarea')) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const ui = useUI.getState();
      const sim = useSim.getState();
      const k = e.key.toLowerCase();
      if (e.key === 'Escape') {
        if (ui.investigating) return;
        if (ui.scenariosOpen) ui.setScenarios(false);
        else if (ui.selected || ui.supportOpen || ui.agentOpen) {
          ui.select(null);
          ui.setSupport(false);
          ui.setAgent(false);
          camera.setInset(0);
        } else if (ui.level === 'machine' && ui.focusHall) camera.fitHall(ui.focusHall);
        else if (ui.level === 'floor') camera.fitPlant();
        else if (ui.level === 'plant') camera.fitChain();
      } else if (k === 'a') {
        e.preventDefault();
        if (ui.page !== 'plant') ui.setPage('plant');
        ui.setAgent(!ui.agentOpen);
      } else if (k === 'd') ui.setScenarios(!ui.scenariosOpen);
      else if (k === 'r') sim.reset();
      else if (k === 't') ui.setTheme(ui.theme === 'light' ? 'dark' : 'light');
      else if (k === 'f') {
        ui.select(null);
        camera.setInset(0);
        camera.fitPlant();
      } else if (/^[1-9]$/.test(e.key)) {
        const sc = SCENARIOS[Number(e.key) - 1];
        if (sc) sim.trigger(sc.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="app">
      <TopBar />
      {/* the plant stays mounted so the camera and any open station survive a page change */}
      <div className={`plant-view ${page === 'plant' ? '' : 'hidden'}`}>
        <Rail />
        <main className="stage">
          <PlantMap />
          <StationDrawer />
          <SupportDrawer />
          <AgentDrawer />
        </main>
      </div>
      {page === 'ripple' && <Ripple />}
      {page === 'plan' && <Policy />}
      {page === 'customers' && <Customers />}
      {page === 'architecture' && <Architecture />}
      {page === 'report' && <Report />}
      <CaseFile />
      <Tour />
    </div>
  );
}
