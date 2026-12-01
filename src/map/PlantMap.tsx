import { useEffect, useRef } from 'react';
import { useSim } from '../sim/store';
import { useUI } from '../sim/ui';
import { lineClock } from '../sim/line';
import { camera } from './camera';
import { ChainLayer, ExternalLayer, FlowsLayer, HallLayer, LinksLayer, MachineLayer, PortsLayer, RippleLayer, ServiceLayer, StationsLayer } from './dynamic';
import { Defs, Equipment, Ground, HallFloors } from './static';
import { MachineCam } from './MachineCam';
import { MapUI } from './MapUI';

/** The plant as one continuous drawing. Zoom changes how much of it is spelled out, never which drawing it is. */
export function PlantMap() {
  const hostRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const focus = useUI((s) => s.focusHall);
  const level = useUI((s) => s.level);
  const hovering = useUI((s) => !!s.hover);

  useEffect(() => {
    if (!hostRef.current || !svgRef.current) return;
    return camera.attach(hostRef.current, svgRef.current);
  }, []);

  // The belts run on the line clock, the same one the station views read: a part reaches a station on
  // the drawing as that station's camera shows it coming in. Paused production stops both.
  const running = useSim((s) => s.running);
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const align = () => {
      if (Math.abs(svg.getCurrentTime() - lineClock.now()) > 0.04) svg.setCurrentTime(lineClock.now());
    };
    align();
    if (running) svg.unpauseAnimations();
    else svg.pauseAnimations();
    const t = setInterval(align, 5000);
    return () => clearInterval(t);
  }, [running]);

  // A click on the drawing that is not on a machine lets go of the machine whose sheet is open.
  // It runs before the click reaches what was clicked, so a hall or gate under it is then framed for the whole view.
  const letGo = (e: React.MouseEvent) => {
    if (camera.wasDrag() || !useUI.getState().selected) return;
    if ((e.target as Element).closest('.stn, .mcell')) return;
    useUI.getState().select(null);
    camera.setInset(0);
  };

  return (
    <div className="map-wrap">
      <div ref={hostRef} className={`map-host ${hovering ? 'hovering' : ''}`} data-focus={level === 'floor' || level === 'machine' ? focus ?? '' : ''} onClickCapture={letGo}>
        <svg ref={svgRef} className="map-svg" preserveAspectRatio="xMidYMid meet">
          <Defs />
          <Ground />
          <ChainLayer />
          <HallFloors />
          <Equipment />
          <RippleLayer part="marks" />
          <ServiceLayer />
          <FlowsLayer />
          <LinksLayer />
          <HallLayer />
          <StationsLayer />
          <MachineLayer />
          <PortsLayer />
          <ExternalLayer />
          <RippleLayer part="pins" />
        </svg>
        <MachineCam />
      </div>
      <MapUI />
    </div>
  );
}
