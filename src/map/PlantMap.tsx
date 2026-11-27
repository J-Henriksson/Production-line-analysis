import { useEffect, useRef } from 'react';
import { useUI } from '../sim/ui';
import { camera } from './camera';
import { ExternalLayer, FlowsLayer, HallLayer, LinksLayer, PortsLayer, RippleLayer, StationsLayer } from './dynamic';
import { Defs, Equipment, Ground, HallFloors } from './static';
import { MapUI } from './MapUI';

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

  return (
    <div className="map-wrap">
      <div ref={hostRef} className={`map-host ${hovering ? 'hovering' : ''}`} data-focus={level === 'floor' ? focus ?? '' : ''}>
        <svg ref={svgRef} className="map-svg" preserveAspectRatio="xMidYMid meet">
          <Defs />
          <Ground />
          <HallFloors />
          <Equipment />
          <RippleLayer part="marks" />
          <FlowsLayer />
          <LinksLayer />
          <HallLayer />
          <StationsLayer />
          <PortsLayer />
          <ExternalLayer />
          <RippleLayer part="pins" />
        </svg>
      </div>
      <MapUI />
    </div>
  );
}
