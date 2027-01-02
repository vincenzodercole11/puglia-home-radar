import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Layers, Maximize, Ruler, X } from 'lucide-react';
import { MAP_PRESETS } from '../data/taxonomy';
import { EnrichedListing, MacroAreaId } from '../types';
import { clusterPoints } from '../utils/mapClusters';

interface PugliaMapProps {
  listings: EnrichedListing[];
  totalUnfilteredCount: number;
  fitTrigger: number;
  isVisible?: boolean;
  selectedId: string | null;
  activeMacroAreas: MacroAreaId[];
  onSelectListing: (listing: EnrichedListing) => void;
  onSelectMacroPreset: (area: MacroAreaId | 'all') => void;
  onResetFilters: () => void;
  onNotify?: (msg: string) => void;
}

type TileStyle = 'topo' | 'osm' | 'dark' | 'satellite';
type PinColorMode = 'alerts' | 'heatmap_sqm' | 'heatmap_rent_sqm';

const TILE_LAYERS: Record<TileStyle, { label: string; url: string; attribution: string }> = {
  topo: {
    label: 'Chiara',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri, OpenStreetMap contributors',
  },
  osm: {
    label: 'Strade',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
  },
  dark: {
    label: 'Scura',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
  },
  satellite: {
    label: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri World Imagery',
  },
};

function getPinClassAndBadge(
  item: EnrichedListing,
  mode: PinColorMode
): { cls: string; badge: string } {
  if (mode === 'heatmap_rent_sqm') {
    const r = item.zoneRentEurSqmMonth;
    const badge = `${r.toFixed(1).replace('.', ',')}€/mq·m`;
    if (r >= 10.5) return { cls: 'radar-pin-heat-1', badge };
    if (r >= 9.2) return { cls: 'radar-pin-heat-2', badge };
    if (r >= 8.0) return { cls: 'radar-pin-heat-3', badge };
    if (r >= 6.8) return { cls: 'radar-pin-heat-4', badge };
    return { cls: 'radar-pin-heat-5', badge };
  }

  if (mode === 'heatmap_sqm') {
    const sqmPrice = item.pricePerSqm;
    const badge = `${sqmPrice}€/mq`;
    if (sqmPrice < 950) return { cls: 'radar-pin-heat-1', badge };
    if (sqmPrice < 1450) return { cls: 'radar-pin-heat-2', badge };
    if (sqmPrice < 1950) return { cls: 'radar-pin-heat-3', badge };
    if (sqmPrice < 2550) return { cls: 'radar-pin-heat-4', badge };
    return { cls: 'radar-pin-heat-5', badge };
  }

  const types = item.alerts.map((a) => a.type);
  if (types.includes('strong_drop')) {
    return { cls: 'radar-pin-drop', badge: `▼${item.dropFromInitialPct}%` };
  }
  if (types.includes('cross_provider_diff') && item.dropFromInitialPct > 0) {
    return { cls: 'radar-pin-arb', badge: `▼${item.dropFromInitialPct}%·2P` };
  }
  if (types.includes('price_drop')) {
    return { cls: 'radar-pin-mild-drop', badge: `▼${item.dropFromInitialPct}%` };
  }
  if (types.includes('cross_provider_diff')) {
    return { cls: 'radar-pin-arb', badge: `≠Portali` };
  }
  if (types.includes('auction_deadline')) {
    return { cls: 'radar-pin-arb', badge: '⚖️ASTA' };
  }
  if (types.includes('below_zone_avg')) {
    return { cls: 'radar-pin-value', badge: `${item.vsZoneAvgPct}%/mq` };
  }
  return { cls: 'radar-pin-default', badge: item.daysOnMarket <= 7 ? 'NUOVO' : `${item.sqm}mq` };
}

const pick = ({ x, y }: L.Point) => ({ x, y });

function isValidCoord(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= 35 &&
    lat <= 47 &&
    lng >= 6 &&
    lng <= 20
  );
}

export const PugliaMap: React.FC<PugliaMapProps> = ({
  listings,
  totalUnfilteredCount,
  fitTrigger,
  isVisible = true,
  selectedId,
  activeMacroAreas,
  onSelectListing,
  onSelectMacroPreset,
  onResetFilters,
  onNotify,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const focusRingsLayerRef = useRef<L.LayerGroup | null>(null);
  const gpsLayerRef = useRef<L.LayerGroup | null>(null);
  const rulerLayerRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectListing);
  onSelectRef.current = onSelectListing;

  const [tileStyle, setTileStyle] = useState<TileStyle>('topo');
  const [pinMode, setPinMode] = useState<PinColorMode>('alerts');
  const [showFocusZones, setShowFocusZones] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(8);
  const [showTools, setShowTools] = useState<boolean>(false);
  const [measureMode, setMeasureMode] = useState<boolean>(false);
  const [measurePts, setMeasurePts] = useState<L.LatLng[]>([]);
  const [measuredText, setMeasuredText] = useState<string | null>(null);

  const measureModeRef = useRef(measureMode);
  measureModeRef.current = measureMode;

  // Safely apply bounds or center ONLY when map container has real > 0 pixel dimensions, stopping any active animation first!
  const safelyFrameListings = (targetListings: EnrichedListing[], zones: MacroAreaId[]) => {
    const map = mapRef.current;
    const el = containerRef.current;
    if (!map || !el || el.clientWidth < 20 || el.clientHeight < 20) return;

    try {
      map.stop();
      map.invalidateSize({ animate: false });

      const valid = targetListings.filter((l) => isValidCoord(l.lat, l.lng));

      if (valid.length === 0) {
        const preset = (zones.length === 1 && MAP_PRESETS.find((p) => p.id === zones[0])) || MAP_PRESETS[0];
        map.setView(preset.center, preset.zoom, { animate: false });
        return;
      }

      if (valid.length === 1) {
        map.setView([valid[0].lat, valid[0].lng], 14, { animate: false });
        return;
      }

      const bounds = L.latLngBounds(valid.map((l) => [l.lat, l.lng] as [number, number]));
      if (bounds.isValid()) {
        if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
          map.setView(bounds.getCenter(), 14, { animate: false });
        } else {
          map.fitBounds(bounds.pad(0.06), { maxZoom: 14, animate: false });
        }
      }
    } catch {
      // Never allow Leaflet projection edge cases to crash React
    }
  };

  // Initialize Leaflet map once (with zoomAnimation disabled on programmatic transitions to prevent _animatingZoom lockups)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [40.95, 16.95],
      zoom: 8,
      zoomControl: false,
      fadeAnimation: false,
    });

    map.attributionControl.setPrefix(false);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    map.on('zoomend', () => setZoom(map.getZoom()));

    const tile = L.tileLayer(TILE_LAYERS[tileStyle].url, {
      attribution: TILE_LAYERS[tileStyle].attribution,
      maxZoom: 19,
    }).addTo(map);

    const focusRings = L.layerGroup().addTo(map);
    const gpsLayer = L.layerGroup().addTo(map);
    const rulerLayer = L.layerGroup().addTo(map);
    const markers = L.layerGroup().addTo(map);

    mapRef.current = map;
    tileLayerRef.current = tile;
    focusRingsLayerRef.current = focusRings;
    gpsLayerRef.current = gpsLayer;
    rulerLayerRef.current = rulerLayer;
    markersLayerRef.current = markers;

    map.on('click', (ev: L.LeafletMouseEvent) => {
      if (!measureModeRef.current) return;
      setMeasurePts((prev) => (prev.length >= 2 ? [ev.latlng] : [...prev, ev.latlng]));
    });

    const resizeObserver = new ResizeObserver(() => {
      if (el.clientWidth > 20 && el.clientHeight > 20) {
        map.stop();
        map.invalidateSize({ animate: false });
      }
    });
    resizeObserver.observe(el);

    setTimeout(() => {
      if (el.clientWidth > 20 && el.clientHeight > 20) {
        map.invalidateSize({ animate: false });
      }
    }, 150);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Render Distance Ruler
  useEffect(() => {
    const group = rulerLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (measurePts.length === 0) {
      setMeasuredText(null);
      return;
    }

    measurePts.forEach((pt) => {
      L.circleMarker(pt, {
        radius: 6,
        color: '#f59e0b',
        fillColor: '#fbbf24',
        fillOpacity: 1,
        weight: 2,
      }).addTo(group);
    });

    if (measurePts.length === 2) {
      const distMeters = measurePts[0].distanceTo(measurePts[1]);
      const label =
        distMeters < 1000
          ? `${Math.round(distMeters)} metri`
          : `${(distMeters / 1000).toFixed(2)} km`;
      setMeasuredText(label);
      L.polyline(measurePts, { color: '#f59e0b', weight: 3, dashArray: '8 6' }).addTo(group);
    } else {
      setMeasuredText('Tocca il 2° punto sulla mappa...');
    }
  }, [measurePts]);

  // Switch tile style
  useEffect(() => {
    if (!mapRef.current) return;
    tileLayerRef.current?.remove();
    tileLayerRef.current = L.tileLayer(TILE_LAYERS[tileStyle].url, {
      attribution: TILE_LAYERS[tileStyle].attribution,
      maxZoom: 19,
    }).addTo(mapRef.current);
  }, [tileStyle]);

  // Draw 7 Puglia Macrozone radar perimeters
  useEffect(() => {
    const group = focusRingsLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showFocusZones) return;

    MAP_PRESETS.forEach((preset) => {
      if (preset.id === 'all' || !preset.radiusMeters) return;
      const isFocused = activeMacroAreas.includes(preset.id);
      L.circle(preset.center, {
        radius: preset.radiusMeters,
        color: preset.colorHex,
        weight: isFocused ? 2.5 : 1.5,
        dashArray: isFocused ? undefined : '6 6',
        fillColor: preset.colorHex,
        fillOpacity: isFocused ? 0.1 : 0.04,
        interactive: false,
      }).addTo(group);
    });
  }, [showFocusZones, activeMacroAreas]);

  // SINGLE UNIFIED VIEWPORT EFFECT (eliminates flyTo vs fitBounds collision!)
  const filterSignature = `${activeMacroAreas.join('+')}|${fitTrigger}|${listings.map((l) => l.id).join(',')}`;
  const isFirstRenderRef = useRef(true);
  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    if (!isVisible) return;
    const timer = setTimeout(() => {
      safelyFrameListings(listings, activeMacroAreas);
    }, 50);
    return () => clearTimeout(timer);
  }, [filterSignature, isVisible]);

  // Center on selected listing without flyTo animation lock
  useEffect(() => {
    const map = mapRef.current;
    const el = containerRef.current;
    if (!map || !el || !selectedId || el.clientWidth < 20 || el.clientHeight < 20) return;
    const found = listings.find((l) => l.id === selectedId);
    if (found && isValidCoord(found.lat, found.lng)) {
      map.stop();
      const targetZoom = Math.max(map.getZoom(), 13);
      map.setView([found.lat, found.lng], targetZoom, { animate: false });
    }
  }, [selectedId]);

  // Segnaposto: quelli che a questo zoom si coprirebbero diventano un gruppo con il numero di annunci
  useEffect(() => {
    const map = mapRef.current;
    const group = markersLayerRef.current;
    if (!map || !group) return;
    group.clearLayers();

    const points = listings
      .filter((l) => l.id !== selectedId && isValidCoord(l.lat, l.lng))
      .map((item) => ({ item, ...pick(map.project([item.lat, item.lng], zoom)) }));
    const singles = listings.filter((l) => l.id === selectedId && isValidCoord(l.lat, l.lng));

    clusterPoints(points, 92, 44).forEach((members) => {
      if (members.length === 1 || zoom >= map.getMaxZoom() - 1) {
        singles.push(...members.map((m) => m.item));
        return;
      }
      const items = members.map((m) => m.item);
      const bounds = L.latLngBounds(items.map((l) => [l.lat, l.lng] as [number, number]));
      const from = Math.round(Math.min(...items.map((l) => l.currentPrice)) / 1000);
      L.marker([items[0].lat, items[0].lng], {
        icon: L.divIcon({
          className: 'radar-pin-wrapper',
          html: `<div class="radar-cluster" role="button" aria-label="${items.length} annunci da ${from} mila euro">${items.length}<small>da ${from}k</small></div>`,
          iconSize: [58, 58],
          iconAnchor: [29, 29],
        }),
      })
        .on('click', () => {
          const target = Math.max(map.getBoundsZoom(bounds.pad(0.2)), map.getZoom() + 2);
          map.stop();
          map.setView(bounds.getCenter(), Math.min(target, map.getMaxZoom()), { animate: false });
        })
        .addTo(group);
    });

    singles.forEach((item) => {
      const priceShort = `${Math.round(item.currentPrice / 1000)}k €`;
      const { cls, badge } = getPinClassAndBadge(item, pinMode);
      const safeTitle = (item.title || '').replace(/"/g, '&quot;');

      const html = `
        <div class="radar-pin ${cls}${item.id === selectedId ? ' is-selected' : ''}" data-pin-id="${item.id}" title="${safeTitle}">
          <span>${priceShort}</span>
          <span class="radar-pin-badge">${badge}</span>
        </div>
      `;

      const icon = L.divIcon({
        className: 'radar-pin-wrapper',
        html,
        iconSize: [128, 34],
        iconAnchor: [64, 17],
      });

      const marker = L.marker([item.lat, item.lng], {
        icon,
        interactive: true,
        zIndexOffset: item.id === selectedId ? 1000 : item.dropFromInitialPct >= 10 ? 500 : 100,
      });

      marker.on('click', () => {
        if (measureModeRef.current) {
          setMeasurePts((prev) =>
            prev.length >= 2
              ? [L.latLng(item.lat, item.lng)]
              : [...prev, L.latLng(item.lat, item.lng)]
          );
          return;
        }
        onSelectRef.current(item);
      });

      marker.addTo(group);
    });
  }, [listings, pinMode, selectedId, zoom]);

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      onNotify?.('Geolocalizzazione GPS non supportata dal browser.');
      return;
    }
    onNotify?.('📍 Ricerca posizione GPS in corso...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const map = mapRef.current;
        const gpsGroup = gpsLayerRef.current;
        if (gpsGroup) {
          gpsGroup.clearLayers();
          L.circle([lat, lng], {
            radius: 3500,
            color: '#38bdf8',
            weight: 2,
            fillColor: '#38bdf8',
            fillOpacity: 0.12,
            interactive: false,
          }).addTo(gpsGroup);
          L.circleMarker([lat, lng], {
            radius: 8,
            color: '#ffffff',
            weight: 2.5,
            fillColor: '#0284c7',
            fillOpacity: 1,
          })
            .bindTooltip('La tua posizione GPS', { direction: 'top' })
            .addTo(gpsGroup);
        }
        map?.stop();
        map?.setView([lat, lng], 13, { animate: false });
        const userLatLng = L.latLng(lat, lng);
        const nearby = listings.filter(
          (l) => isValidCoord(l.lat, l.lng) && userLatLng.distanceTo([l.lat, l.lng]) <= 5000
        ).length;
        onNotify?.(`📍 Posizione trovata! ${nearby} immobili monitorati entro 5 km da te.`);
      },
      () => {
        onNotify?.('Impossibile leggere il GPS: verifica i permessi di posizione.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div
      className={`relative h-full w-full overflow-hidden bg-slate-900 lg:rounded-2xl lg:border lg:border-slate-800 lg:shadow-2xl ${
        tileStyle === 'dark' ? 'map-tiles-dark' : ''
      }`}
    >
      {/* Top Floating Controls */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 z-[500] flex flex-col gap-1.5">
        <div className="no-scrollbar pointer-events-auto flex items-center gap-1 overflow-x-auto rounded-xl border border-slate-700/80 bg-slate-950/90 p-1 shadow-xl backdrop-blur-md">
          {MAP_PRESETS.map((preset) => {
            const active =
              preset.id === 'all' ? activeMacroAreas.length === 0 : activeMacroAreas.includes(preset.id);
            return (
              <button
                key={preset.id}
                aria-pressed={active}
                onClick={() => onSelectMacroPreset(preset.id)}
                className={`shrink-0 rounded-lg px-3 py-2 text-[11px] font-bold transition ${
                  active
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
                title={preset.description}
              >
                {preset.shortLabel}
              </button>
            );
          })}
        </div>

        <div className="pointer-events-auto flex flex-col gap-2 self-end">
          <button
            onClick={() => setShowTools((v) => !v)}
            aria-expanded={showTools}
            aria-label="Opzioni mappa"
            className={`flex h-12 w-12 items-center justify-center rounded-xl border shadow-lg ${
              showTools || pinMode !== 'alerts'
                ? 'border-amber-500 bg-amber-500 text-slate-950'
                : 'border-slate-700 bg-slate-950 text-slate-100'
            }`}
          >
            <Layers className="h-6 w-6" />
          </button>
          <button
            onClick={handleLocateMe}
            aria-label="Vicino a me"
            className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-700 bg-slate-950 text-sky-300 shadow-lg"
          >
            <Crosshair className="h-6 w-6" />
          </button>
          <button
            onClick={() => safelyFrameListings(listings, activeMacroAreas)}
            aria-label="Inquadra tutti gli annunci"
            className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-700 bg-slate-950 text-slate-100 shadow-lg"
          >
            <Maximize className="h-6 w-6" />
          </button>
        </div>
      </div>

      {showTools && (
        <div className="absolute right-[68px] top-[60px] z-[550] w-64 space-y-3 rounded-2xl border border-slate-700 bg-slate-950 p-3.5 text-sm text-slate-200 shadow-2xl">
          <div>
            <div className="mb-1.5 font-semibold text-white">Cosa mostrare</div>
            {(
              [
                ['alerts', 'Prezzo e avvisi'],
                ['heatmap_sqm', 'Prezzo al mq'],
                ['heatmap_rent_sqm', 'Affitto al mq'],
              ] as [PinColorMode, string][]
            ).map(([mode, label]) => (
              <label key={mode} className="flex min-h-10 items-center gap-2.5">
                <input
                  type="radio"
                  name="pin-mode"
                  checked={pinMode === mode}
                  onChange={() => setPinMode(mode)}
                  className="h-4 w-4 accent-amber-500"
                />
                {label}
              </label>
            ))}
          </div>
          <div>
            <div className="mb-1.5 font-semibold text-white">Sfondo</div>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(TILE_LAYERS) as TileStyle[]).map((style) => (
                <button
                  key={style}
                  onClick={() => setTileStyle(style)}
                  aria-pressed={tileStyle === style}
                  className={`rounded-lg py-2.5 font-medium ${
                    tileStyle === style ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-200'
                  }`}
                >
                  {TILE_LAYERS[style].label}
                </button>
              ))}
            </div>
          </div>
          <label className="flex min-h-10 items-center gap-2.5">
            <input
              type="checkbox"
              checked={showFocusZones}
              onChange={(e) => setShowFocusZones(e.target.checked)}
              className="h-4 w-4 accent-amber-500"
            />
            Mostra i confini delle zone
          </label>
          <button
            onClick={() => {
              setMeasureMode(true);
              setMeasurePts([]);
              setShowTools(false);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 py-2.5 font-medium"
          >
            <Ruler className="h-4 w-4" />
            Misura una distanza
          </button>
        </div>
      )}

      {/* Empty State Overlay when filters return 0 listings */}
      {listings.length === 0 && totalUnfilteredCount > 0 && (
        <div className="pointer-events-auto absolute inset-x-4 top-1/2 z-[650] mx-auto max-w-sm -translate-y-1/2 rounded-2xl border border-rose-500/50 bg-slate-950/95 p-5 text-center shadow-2xl backdrop-blur-md">
          <div className="text-sm font-extrabold text-white">
            Nessun immobile con questi filtri
          </div>
          <p className="mt-1 text-xs text-slate-400">
            La combinazione selezionata ha restituito 0 risultati sui {totalUnfilteredCount} immobili attivi.
          </p>
          <button
            onClick={onResetFilters}
            className="mt-3 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
          >
            Azzera Filtri e Mostra Tutti ({totalUnfilteredCount})
          </button>
        </div>
      )}

      {measureMode && (
        <div className="pointer-events-auto absolute bottom-14 left-1/2 z-[600] flex -translate-x-1/2 items-center gap-2 rounded-xl border border-amber-500/60 bg-slate-950/95 px-3.5 py-2 text-xs font-bold text-amber-200 shadow-2xl">
          <Ruler className="h-4 w-4 text-amber-400" />
          <span>{measuredText || 'Tocca 2 punti o 2 pin sulla mappa per misurare la distanza'}</span>
          <button
            onClick={() => {
              setMeasurePts([]);
              setMeasureMode(false);
            }}
            className="ml-1 rounded-lg bg-slate-800 p-1 text-slate-300 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="pointer-events-auto absolute bottom-3 left-3 z-[500] hidden sm:flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-[11px] text-slate-300 shadow-lg backdrop-blur-md">
        {pinMode === 'heatmap_rent_sqm' ? (
          <>
            <span className="font-bold text-slate-200">Affitto Medio Zona (€/mq/mese):</span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600"></span> ≥10,5€
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-green-600"></span> 9,2-10,4€
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-600"></span> 8,0-9,1€
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-600"></span> 6,8-7,9€
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-600"></span> &lt;6,8€
            </span>
          </>
        ) : pinMode === 'heatmap_sqm' ? (
          <>
            <span className="font-bold text-slate-200">Heatmap €/mq:</span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600"></span> &lt;950€
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-green-600"></span> 950-1.450€
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-600"></span> 1.450-1.950€
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-600"></span> 1.950-2.550€
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-600"></span> &gt;2.550€
            </span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500"></span> Ribasso ≥10%
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500"></span> Ribasso
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-violet-500"></span> Arbitraggio / Asta
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500"></span> Sotto €/mq Zona
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500"></span> Standard
            </span>
          </>
        )}
      </div>

      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
};
