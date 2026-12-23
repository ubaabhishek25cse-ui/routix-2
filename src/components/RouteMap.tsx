import L from 'leaflet';
import { Crosshair, Eye, MapPin, Maximize2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CoordinateMode, Customer, Depot, DistanceUnit, OptimizationRun } from '../types';

interface RouteMapProps {
  coordinateMode: CoordinateMode;
  distanceUnit: DistanceUnit;
  depots: Depot[];
  customers: Customer[];
  run: OptimizationRun | null;
  focusedVehicleCode: string | null;
  onFocusVehicle: (code: string | null) => void;
  onAddPointFromMap?: (kind: 'customer' | 'depot', latOrY: number, lngOrX: number) => void;
}

type MapStyle = 'osm' | 'street' | 'dark' | 'grid';
type PlacementMode = 'none' | 'customer' | 'depot';

const TILE_URLS: Record<'osm' | 'street' | 'dark', { url: string; attr: string; subdomains?: string }> = {
  osm: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attr: '&copy; OpenStreetMap contributors',
  },
  street: {
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    attr: '&copy; OpenStreetMap &copy; CARTO',
    subdomains: 'abcd',
  },
  dark: {
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attr: '&copy; OpenStreetMap &copy; CARTO',
    subdomains: 'abcd',
  },
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default function RouteMap({
  coordinateMode,
  distanceUnit,
  depots,
  customers,
  run,
  focusedVehicleCode,
  onFocusVehicle,
  onAddPointFromMap,
}: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const lastBoundsKeyRef = useRef<string>('');
  const placementModeRef = useRef<PlacementMode>('none');
  const onAddRef = useRef(onAddPointFromMap);
  const tileLoadedRef = useRef(false);
  const tileErrorsRef = useRef(0);

  const [mapStyle, setMapStyle] = useState<MapStyle>('osm');
  const [placementMode, setPlacementMode] = useState<PlacementMode>('none');
  const [showLabels, setShowLabels] = useState(true);

  placementModeRef.current = placementMode;
  onAddRef.current = onAddPointFromMap;

  const activeStyle: MapStyle = coordinateMode === 'planar' ? 'grid' : mapStyle;
  const showTiles = activeStyle !== 'grid';

  const points = useMemo(() => {
    const pts: Array<[number, number]> = [];
    for (const d of depots) {
      pts.push(coordinateMode === 'geo' ? [d.lat ?? d.y, d.lng ?? d.x] : [d.y, d.x]);
    }
    for (const c of customers) {
      pts.push(coordinateMode === 'geo' ? [c.lat ?? c.y, c.lng ?? c.x] : [c.y, c.x]);
    }
    return pts.filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b));
  }, [depots, customers, coordinateMode]);

  // Mount Leaflet map
  useEffect(() => {
    if (!showTiles || !containerRef.current) return;

    const el = containerRef.current;
    const map = L.map(el, {
      center: [12.9716, 77.5946],
      zoom: 12,
      zoomControl: true,
    });

    tileLoadedRef.current = false;
    tileErrorsRef.current = 0;

    const cfg = TILE_URLS[activeStyle];
    const tiles = L.tileLayer(cfg.url, {
      attribution: cfg.attr,
      ...(cfg.subdomains ? { subdomains: cfg.subdomains } : {}),
      maxZoom: 19,
    });

    tiles.on('tileload', () => {
      tileLoadedRef.current = true;
    });

    tiles.on('tileerror', () => {
      tileErrorsRef.current += 1;
      if (!tileLoadedRef.current && tileErrorsRef.current >= 6) {
        setMapStyle((prev) => (prev === 'osm' ? 'street' : 'grid'));
      }
    });

    tiles.addTo(map);
    tileLayerRef.current = tiles;

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;
    lastBoundsKeyRef.current = '';

    map.on('click', (evt: L.LeafletMouseEvent) => {
      if (placementModeRef.current !== 'none' && onAddRef.current) {
        onAddRef.current(
          placementModeRef.current,
          Number(evt.latlng.lat.toFixed(4)),
          Number(evt.latlng.lng.toFixed(4))
        );
      }
    });

    // Ensure Leaflet always computes full container dimensions
    const raf = requestAnimationFrame(() => map.invalidateSize());
    const t = window.setTimeout(() => map.invalidateSize(), 180);
    const ro = new ResizeObserver(() => {
      map.invalidateSize();
    });
    ro.observe(el);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      layerGroupRef.current = null;
    };
    // Only re-create map when toggling between tile mode and grid mode
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showTiles]);

  // Swap tile URL cleanly when switching between osm, street & dark
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !showTiles) return;
    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
    }
    tileLoadedRef.current = false;
    tileErrorsRef.current = 0;
    const cfg = TILE_URLS[activeStyle];
    const nextLayer = L.tileLayer(cfg.url, {
      attribution: cfg.attr,
      ...(cfg.subdomains ? { subdomains: cfg.subdomains } : {}),
      maxZoom: 19,
    });
    nextLayer.on('tileload', () => {
      tileLoadedRef.current = true;
    });
    nextLayer.on('tileerror', () => {
      tileErrorsRef.current += 1;
      if (!tileLoadedRef.current && tileErrorsRef.current >= 6) {
        setMapStyle((prev) => (prev === 'osm' ? 'street' : 'grid'));
      }
    });
    nextLayer.addTo(map);
    tileLayerRef.current = nextLayer;
  }, [activeStyle, showTiles]);

  // Cursor feedback
  useEffect(() => {
    if (!containerRef.current) return;
    containerRef.current.style.cursor = placementMode === 'none' ? '' : 'crosshair';
  }, [placementMode, showTiles]);

  // Render routes & markers
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group || !showTiles) return;

    group.clearLayers();
    const isDarkTiles = activeStyle === 'dark';

    // 1. Route lines
    if (run) {
      for (const route of run.routes) {
        if (!route.used) continue;
        const isDimmed =
          focusedVehicleCode !== null && focusedVehicleCode !== route.vehicleCode;

        if (!isDimmed) {
          L.polyline(route.coords, {
            color: isDarkTiles ? '#09090b' : '#ffffff',
            weight: 6.5,
            opacity: 0.9,
            interactive: false,
          }).addTo(group);
        }

        const line = L.polyline(route.coords, {
          color: route.color,
          weight: focusedVehicleCode === route.vehicleCode ? 4.5 : 3.5,
          opacity: isDimmed ? 0.16 : 0.96,
          lineJoin: 'round',
          lineCap: 'round',
        });

        line.bindPopup(
          `<div style="min-width:175px;font-size:12px;line-height:1.45;">
            <div style="font-weight:700;color:#fafafa;margin-bottom:2px;">${escapeHtml(route.vehicleCode)} · ${escapeHtml(route.depotCode)}</div>
            <div style="font-family:JetBrains Mono,monospace;font-size:10px;color:#a1a1aa;margin-bottom:4px;">${escapeHtml(route.routeString)}</div>
            <div style="color:#e4e4e7;font-variant-numeric:tabular-nums;">${route.load}/${route.capacity} units · ${route.distance.toFixed(2)} ${distanceUnit}</div>
          </div>`
        );

        line.on('click', () => {
          onFocusVehicle(focusedVehicleCode === route.vehicleCode ? null : route.vehicleCode);
        });
        line.addTo(group);
      }
    }

    // 2. Customer markers
    if (run && run.routes.some((r) => r.used)) {
      const assigned = new Set(Object.keys(run.customerAssignments));
      for (const route of run.routes) {
        if (!route.used) continue;
        const isDimmed =
          focusedVehicleCode !== null && focusedVehicleCode !== route.vehicleCode;
        for (const s of route.customers) {
          const lat = s.lat ?? s.y;
          const lng = s.lng ?? s.x;
          const marker = L.circleMarker([lat, lng], {
            radius: focusedVehicleCode === route.vehicleCode ? 9 : 7.5,
            fillColor: route.color,
            fillOpacity: isDimmed ? 0.2 : 0.98,
            color: s.windowViolation ? '#ef4444' : isDarkTiles ? '#09090b' : '#ffffff',
            weight: 2.2,
          });
          marker.bindPopup(
            `<div style="min-width:175px;font-size:12px;line-height:1.45;">
              <div style="font-weight:700;color:#fafafa;">${escapeHtml(s.code)} — ${escapeHtml(s.name)}</div>
              <div style="color:#a1a1aa;">${escapeHtml(s.vehicleCode)} · Stop #${s.sequence} · ${s.demand} units</div>
              <div style="color:#e4e4e7;font-variant-numeric:tabular-nums;">${s.legDistance.toFixed(2)} ${distanceUnit} leg</div>
            </div>`
          );
          if (showLabels && !isDimmed) {
            marker.bindTooltip(`${s.sequence}: ${s.code}`, {
              permanent: true,
              direction: 'top',
              offset: [0, -9],
              className: 'routix-marker-label',
            });
          }
          marker.addTo(group);
        }
      }
      for (const c of customers) {
        if (!assigned.has(c.code)) drawUnassigned(group, c, showLabels);
      }
    } else {
      for (const c of customers) drawUnassigned(group, c, showLabels);
    }

    // 3. Depot markers on top
    for (const d of depots) {
      const lat = d.lat ?? d.y;
      const lng = d.lng ?? d.x;
      const marker = L.circleMarker([lat, lng], {
        radius: 10,
        fillColor: isDarkTiles ? '#f4f4f5' : '#09090b',
        fillOpacity: 1,
        color: isDarkTiles ? '#09090b' : '#ffffff',
        weight: 2.8,
      });
      marker.bindPopup(
        `<div style="min-width:155px;font-size:12px;line-height:1.45;">
          <div style="font-weight:700;color:#fafafa;">${escapeHtml(d.code)} — ${escapeHtml(d.name)}</div>
          <div style="color:#a1a1aa;">Cap ${d.capacity}</div>
        </div>`
      );
      if (showLabels) {
        marker.bindTooltip(`DEPOT ${d.code}`, {
          permanent: true,
          direction: 'bottom',
          offset: [0, 10],
          className: 'routix-depot-label',
        });
      }
      marker.addTo(group);
    }

    const key = points.map(([la, lo]) => `${la.toFixed(3)},${lo.toFixed(3)}`).join('|');
    if (points.length > 0 && key !== lastBoundsKeyRef.current) {
      map.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: 13 });
      lastBoundsKeyRef.current = key;
    }
  }, [depots, customers, run, focusedVehicleCode, showLabels, points, showTiles, activeStyle, distanceUnit, onFocusVehicle]);

  const handleFitBounds = () => {
    if (mapRef.current && points.length > 0) {
      mapRef.current.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: 13 });
    }
  };

  // Planar / Grid SVG projection
  const grid = useMemo(() => {
    if (points.length === 0) {
      return { minY: 0, maxY: 100, minX: 0, maxX: 100, project: () => ({ x: 410, y: 250 }) };
    }
    const ys = points.map((p) => p[0]);
    const xs = points.map((p) => p[1]);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const spanY = Math.max(maxY - minY, coordinateMode === 'geo' ? 0.02 : 10);
    const spanX = Math.max(maxX - minX, coordinateMode === 'geo' ? 0.02 : 10);
    const padY = spanY * 0.14;
    const padX = spanX * 0.12;
    const w = 820;
    const h = 500;
    const project = (yVal: number, xVal: number) => ({
      x: ((xVal - (minX - padX)) / (spanX + padX * 2)) * w,
      y: h - ((yVal - (minY - padY)) / (spanY + padY * 2)) * h,
    });
    return {
      minY: minY - padY,
      maxY: maxY + padY,
      minX: minX - padX,
      maxX: maxX + padX,
      project,
    };
  }, [points, coordinateMode]);

  const handleGridClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (placementMode === 'none' || !onAddPointFromMap) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const xVal = grid.minX + nx * (grid.maxX - grid.minX);
    const yVal = grid.maxY - ny * (grid.maxY - grid.minY);
    const prec = coordinateMode === 'geo' ? 4 : 1;
    onAddPointFromMap(placementMode, Number(yVal.toFixed(prec)), Number(xVal.toFixed(prec)));
  };

  const activeRoutes = run ? run.routes.filter((r) => r.used) : [];

  return (
    <div className="bg-[#111114] border border-zinc-800/80 rounded-xl overflow-hidden flex flex-col">
      {/* Compact Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-zinc-800/80">
        <div className="flex items-center gap-2.5">
          <h2 className="text-sm font-semibold text-zinc-100 whitespace-nowrap">Map</h2>
          {placementMode !== 'none' && (
            <button
              type="button"
              onClick={() => setPlacementMode('none')}
              className="text-xs text-sky-400 hover:underline whitespace-nowrap"
            >
              Placing {placementMode} · Done
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onAddPointFromMap && (
            <div className="flex items-center gap-0.5 p-0.5 bg-zinc-900 border border-zinc-800 rounded-lg">
              <button
                type="button"
                onClick={() =>
                  setPlacementMode(placementMode === 'customer' ? 'none' : 'customer')
                }
                className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap flex items-center gap-1 ${
                  placementMode === 'customer'
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <MapPin className="w-3 h-3" />
                Stop
              </button>
              <button
                type="button"
                onClick={() => setPlacementMode(placementMode === 'depot' ? 'none' : 'depot')}
                className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap flex items-center gap-1 ${
                  placementMode === 'depot'
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Crosshair className="w-3 h-3" />
                Depot
              </button>
            </div>
          )}

          {coordinateMode === 'geo' && (
            <div className="flex items-center gap-0.5 p-0.5 bg-zinc-900 border border-zinc-800 rounded-lg">
              {(
                [
                  { id: 'osm', label: 'OSM' },
                  { id: 'street', label: 'Street' },
                  { id: 'dark', label: 'Dark' },
                  { id: 'grid', label: 'Grid' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMapStyle(item.id)}
                  className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    activeStyle === item.id
                      ? 'bg-zinc-700 text-zinc-50'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className={`px-2 py-1 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap flex items-center gap-1 ${
              showLabels
                ? 'border-zinc-600 bg-zinc-800 text-zinc-100'
                : 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:text-zinc-100'
            }`}
            aria-label="Toggle labels"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>

          {showTiles && (
            <button
              type="button"
              onClick={handleFitBounds}
              className="p-1.5 border border-zinc-800 rounded-lg bg-zinc-900/60 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
              aria-label="Fit map bounds"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Route Toggle Strip */}
      {activeRoutes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-3.5 py-2 border-b border-zinc-800/70 bg-[#0c0c0f]">
          <button
            type="button"
            onClick={() => onFocusVehicle(null)}
            className={`px-2 py-0.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              focusedVehicleCode === null
                ? 'bg-zinc-100 text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            All
          </button>
          {activeRoutes.map((route) => {
            const active = focusedVehicleCode === route.vehicleCode;
            return (
              <button
                key={route.vehicleCode}
                type="button"
                onClick={() => onFocusVehicle(active ? null : route.vehicleCode)}
                className={`px-2 py-0.5 text-xs font-mono rounded-md border transition-colors whitespace-nowrap flex items-center gap-1.5 tabular-nums ${
                  active
                    ? 'bg-zinc-800 border-zinc-500 text-zinc-50'
                    : focusedVehicleCode === null
                      ? 'bg-zinc-900/70 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                      : 'bg-zinc-950 border-zinc-800/60 text-zinc-600 hover:text-zinc-300'
                }`}
              >
                <span
                  className="inline-block w-2 h-2 rounded-full"
                  style={{ backgroundColor: route.color }}
                />
                {route.vehicleCode}
                <span className="text-zinc-500">{route.distance.toFixed(1)}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Map Viewport */}
      <div className="relative h-[480px] lg:h-[540px] w-full isolate bg-[#18181b]">
        {showTiles ? (
          <div ref={containerRef} className="w-full h-full" />
        ) : (
          <svg
            viewBox="0 0 820 500"
            className={`w-full h-full bg-[#09090b] ${placementMode === 'none' ? '' : 'cursor-crosshair'}`}
            onClick={handleGridClick}
          >
            <defs>
              <pattern id="routixGrid" width="41" height="41" patternUnits="userSpaceOnUse">
                <path d="M 41 0 L 0 0 0 41" fill="none" stroke="#1f1f23" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="820" height="500" fill="url(#routixGrid)" />

            {activeRoutes.map((route) => {
              const isDimmed =
                focusedVehicleCode !== null && focusedVehicleCode !== route.vehicleCode;
              const pts = route.coords
                .map(([yVal, xVal]) => {
                  const p = grid.project(yVal, xVal);
                  return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                })
                .join(' ');
              return (
                <polyline
                  key={route.vehicleCode}
                  points={pts}
                  fill="none"
                  stroke={route.color}
                  strokeWidth={focusedVehicleCode === route.vehicleCode ? 4 : 2.8}
                  strokeOpacity={isDimmed ? 0.14 : 0.94}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  onClick={(e) => {
                    e.stopPropagation();
                    onFocusVehicle(
                      focusedVehicleCode === route.vehicleCode ? null : route.vehicleCode
                    );
                  }}
                  style={{ cursor: 'pointer' }}
                />
              );
            })}

            {run && run.routes.some((r) => r.used)
              ? activeRoutes.flatMap((route) => {
                  const isDimmed =
                    focusedVehicleCode !== null && focusedVehicleCode !== route.vehicleCode;
                  return route.customers.map((s) => {
                    const p = grid.project(s.lat ?? s.y, s.lng ?? s.x);
                    return (
                      <g key={s.code} opacity={isDimmed ? 0.2 : 1}>
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={customers.length > 30 ? 5.5 : 7}
                          fill={route.color}
                          stroke={s.windowViolation ? '#ef4444' : '#09090b'}
                          strokeWidth={1.8}
                        />
                        {showLabels && !isDimmed && customers.length <= 28 && (
                          <text
                            x={p.x}
                            y={p.y - 10}
                            textAnchor="middle"
                            fontSize={9.5}
                            fontFamily="JetBrains Mono, monospace"
                            fill="#f4f4f5"
                          >
                            {s.sequence}:{s.code}
                          </text>
                        )}
                      </g>
                    );
                  });
                })
              : customers.map((c) => {
                  const p = grid.project(c.lat ?? c.y, c.lng ?? c.x);
                  return (
                    <g key={c.code}>
                      <circle cx={p.x} cy={p.y} r={5.5} fill="#71717a" stroke="#09090b" strokeWidth={1.5} />
                      {showLabels && customers.length <= 28 && (
                        <text
                          x={p.x}
                          y={p.y - 9}
                          textAnchor="middle"
                          fontSize={9.5}
                          fontFamily="JetBrains Mono, monospace"
                          fill="#a1a1aa"
                        >
                          {c.code}
                        </text>
                      )}
                    </g>
                  );
                })}

            {depots.map((d) => {
              const p = grid.project(d.lat ?? d.y, d.lng ?? d.x);
              return (
                <g key={d.code}>
                  <circle cx={p.x} cy={p.y} r={9} fill="#f4f4f5" stroke="#09090b" strokeWidth={2.5} />
                  {showLabels && (
                    <text
                      x={p.x}
                      y={p.y + 21}
                      textAnchor="middle"
                      fontSize={10}
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight={700}
                      fill="#f4f4f5"
                    >
                      {d.code}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}

function drawUnassigned(group: L.LayerGroup, c: Customer, showLabels: boolean) {
  const lat = c.lat ?? c.y;
  const lng = c.lng ?? c.x;
  const marker = L.circleMarker([lat, lng], {
    radius: 6.5,
    fillColor: '#52525b',
    fillOpacity: 0.95,
    color: '#ffffff',
    weight: 2,
  });
  marker.bindPopup(
    `<div style="min-width:150px;font-size:12px;">
      <div style="font-weight:700;color:#fafafa;">${escapeHtml(c.code)} — ${escapeHtml(c.name)}</div>
      <div style="color:#a1a1aa;">Demand ${c.demand}</div>
    </div>`
  );
  if (showLabels) {
    marker.bindTooltip(`${c.code}`, {
      permanent: true,
      direction: 'top',
      offset: [0, -8],
      className: 'routix-marker-label',
    });
  }
  marker.addTo(group);
}
