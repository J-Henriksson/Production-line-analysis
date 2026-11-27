import { useEffect, useRef } from 'react';
import { useSim } from '../sim/store';
import { useUI } from '../sim/ui';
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

  // The belts run on the same clock as the counters: when production is paused, the parts stop too.
  const running = useSim((s) => s.running);
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    if (running) svg.unpauseAnimations();
    else svg.pauseAnimations();
  }, [running]);

  return (
    <div className="map-wrap">
      <div ref={hostRef} className={`map-host ${hovering ? 'hovering' : ''}`} data-focus={level === 'floor' || level === 'machine' ? focus ?? '' : ''}>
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
