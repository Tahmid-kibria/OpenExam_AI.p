// Interactive location map & address search with optional Google Maps JS SDK support and API-free fallback.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Globe,
  Layers,
  Loader2,
  MapPin,
  Orbit,
  RefreshCw,
  Satellite,
  Search,
} from 'lucide-react';
import { EarthGlobe3D } from './EarthGlobe3D';
import { WORLD_COUNTRIES } from '../data/worldLocations';

const GOOGLE_MAPS_API_KEY = (
  import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
).trim();

function isQuotaError(err: unknown): boolean {
  if (!err) return false;
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  const lower = msg.toLowerCase();
  return (
    lower.includes('resource_exhausted') ||
    lower.includes('over_query_limit') ||
    lower.includes('overquotamaperror') ||
    lower.includes('quotaexceeded') ||
    lower.includes('quota exceeded') ||
    /\b429\b/.test(lower)
  );
}

function supportsWebGL2(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

export interface SelectedGooglePlace {
  address: string;
  displayName?: string;
  placeId?: string;
  lat: number;
  lng: number;
}

interface AutocompleteHookReturn {
  suggestions: google.maps.places.AutocompleteSuggestion[];
  isLoading: boolean;
  error: Error | null;
  retry: () => void;
  resetSession: () => void;
}

function useAutocompleteSuggestions(
  inputString: string,
  regionCode?: string
): AutocompleteHookReturn {
  const placesLib = useMapsLibrary('places');

  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const trimmed = inputString.trim();
  const safeRegion =
    regionCode && /^[A-Za-z]{2}$/.test(regionCode)
      ? regionCode.toLowerCase()
      : '';

  useEffect(() => {
    if (!placesLib) return;

    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions((prev) => (prev.length > 0 ? [] : prev));
      setError(null);
      setIsLoading(false);
      return;
    }

    const requestKey = `${trimmed}::${safeRegion}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      const request: google.maps.places.AutocompleteRequest = {
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        ...(safeRegion ? { includedRegionCodes: [safeRegion] } : {}),
      };

      setIsLoading(true);
      setError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions(request)
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions || []);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setError(err instanceof Error ? err : new Error(String(err)));
        });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed) {
        if (lastFetchedKeyRef.current === requestKey) {
          lastFetchedKeyRef.current = null;
        }
        setIsLoading(false);
      }
    };
  }, [placesLib, trimmed, safeRegion, retryCount]);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setError(null);
    setRetryCount((c) => c + 1);
  }, []);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setError(null);
    setSuggestions([]);
    setIsLoading(false);
  }, []);

  return { suggestions, isLoading, error, retry, resetSession };
}

interface GoogleMapsProviderProps {
  children: React.ReactNode;
  language?: string;
  region?: string;
}

export const GoogleMapsProvider: React.FC<GoogleMapsProviderProps> = ({
  children,
  language,
  region,
}) => {
  if (!GOOGLE_MAPS_API_KEY) {
    return <>{children}</>;
  }
  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      version="weekly"
      libraries={['places', 'marker']}
      language={language || undefined}
      region={region || undefined}
    >
      {children}
    </APIProvider>
  );
};

interface GoogleAddressSearchProps {
  value: string;
  countryCode?: string;
  countryName?: string;
  onChangeValue: (val: string) => void;
  onPlaceSelect: (place: SelectedGooglePlace) => void;
}

export const GoogleAddressSearch: React.FC<GoogleAddressSearchProps> = ({
  value,
  countryCode,
  countryName,
  onChangeValue,
  onPlaceSelect,
}) => {
  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <FreeAddressAutocompleteInner
        value={value}
        countryCode={countryCode}
        countryName={countryName}
        onChangeValue={onChangeValue}
        onPlaceSelect={onPlaceSelect}
      />
    );
  }

  return (
    <GooglePlacesAutocompleteInner
      value={value}
      countryCode={countryCode}
      countryName={countryName}
      onChangeValue={onChangeValue}
      onPlaceSelect={onPlaceSelect}
    />
  );
};

interface FreePlaceOption {
  id: string;
  label: string;
  sublabel: string;
  lat: number;
  lng: number;
}

const FreeAddressAutocompleteInner: React.FC<GoogleAddressSearchProps> = ({
  value,
  countryCode,
  countryName,
  onChangeValue,
  onPlaceSelect,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [remoteOptions, setRemoteOptions] = useState<FreePlaceOption[]>([]);

  const localOptions = useMemo<FreePlaceOption[]>(() => {
    const q = value.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: FreePlaceOption[] = [];
    for (const c of WORLD_COUNTRIES) {
      if (countryCode && c.code.toLowerCase() !== countryCode.toLowerCase() && !c.name.toLowerCase().includes(q)) {
        continue;
      }
      for (const city of c.cities) {
        if (city.name.toLowerCase().includes(q) || city.regionLabel.toLowerCase().includes(q)) {
          results.push({
            id: `local-${c.code}-${city.name}`,
            label: `${city.name}, ${c.name}`,
            sublabel: city.regionLabel,
            lat: city.lat,
            lng: city.lng,
          });
        }
      }
    }
    return results.slice(0, 4);
  }, [value, countryCode]);

  useEffect(() => {
    const q = value.trim();
    if (!isOpen || q.length < 3) {
      setRemoteOptions([]);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      try {
        const scopedQuery = countryName && !q.toLowerCase().includes(countryName.toLowerCase())
          ? `${q}, ${countryName}`
          : q;
        const url = `https://nominatim.openstreetmap.org/search?format=json&limit=4&q=${encodeURIComponent(
          scopedQuery
        )}`;
        const res = await fetch(url, { headers: { 'Accept-Language': 'en' } });
        if (!res.ok || cancelled) return;
        const items = (await res.json()) as Array<{
          place_id?: number;
          display_name?: string;
          name?: string;
          lat?: string;
          lon?: string;
        }>;
        if (cancelled || !Array.isArray(items)) return;
        setRemoteOptions(
          items
            .filter((it) => it.lat && it.lon && it.display_name)
            .map((it, idx) => ({
              id: `osm-${it.place_id ?? idx}`,
              label: it.name || it.display_name!.split(',')[0] || q,
              sublabel: it.display_name!,
              lat: Number(it.lat),
              lng: Number(it.lon),
            }))
        );
      } catch {
        if (!cancelled) setRemoteOptions([]);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }, 360);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, value, countryName]);

  const combined = useMemo(() => {
    const seen = new Set<string>();
    const merged: FreePlaceOption[] = [];
    for (const opt of [...remoteOptions, ...localOptions]) {
      const k = opt.sublabel.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      merged.push(opt);
    }
    return merged.slice(0, 5);
  }, [remoteOptions, localOptions]);

  return (
    <div className="relative space-y-1.5">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[var(--oe-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={value}
          onFocus={() => setIsOpen(true)}
          onBlur={() => window.setTimeout(() => setIsOpen(false), 180)}
          onChange={(e) => {
            setIsOpen(true);
            onChangeValue(e.target.value);
          }}
          placeholder={`Search school, campus, or area in ${countryName || 'your city'}...`}
          className="oe-input w-full pl-8 pr-8 py-2 text-xs"
        />
        {isLoading && (
          <Loader2 className="w-3.5 h-3.5 text-[var(--oe-cyan)] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
        )}
      </div>

      {isOpen && combined.length > 0 && (
        <ul className="absolute left-0 right-0 z-30 max-h-48 overflow-y-auto rounded-xl border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)] shadow-2xl p-1 space-y-0.5">
          {combined.map((opt) => (
            <li key={opt.id}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChangeValue(opt.sublabel || opt.label);
                  onPlaceSelect({
                    address: opt.sublabel || opt.label,
                    displayName: opt.label,
                    placeId: opt.id,
                    lat: opt.lat,
                    lng: opt.lng,
                  });
                  setIsOpen(false);
                }}
                className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[var(--oe-cyan)]/15 text-xs text-[var(--oe-ink)] flex items-start gap-2 cursor-pointer transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 text-[var(--oe-cyan)] shrink-0 mt-0.5" />
                <span className="min-w-0 leading-snug">
                  <span className="font-bold block truncate">{opt.label}</span>
                  {opt.sublabel && opt.sublabel !== opt.label && (
                    <span className="text-[10px] text-[var(--oe-muted)] block truncate">
                      {opt.sublabel}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const GooglePlacesAutocompleteInner: React.FC<GoogleAddressSearchProps> = ({
  value,
  countryCode,
  countryName,
  onChangeValue,
  onPlaceSelect,
}) => {
  const placesLib = useMapsLibrary('places');
  const [isOpen, setIsOpen] = useState(false);
  const [fetchingDetails, setFetchingDetails] = useState(false);

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(isOpen ? value : '', countryCode);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const pred = suggestion.placePrediction;
      if (!placesLib || !pred) return;

      setFetchingDetails(true);
      try {
        const place = pred.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'id'],
        });

        const loc = place.location;
        if (loc) {
          const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
          const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
          const formatted =
            place.formattedAddress || place.displayName || pred.text.text;
          onChangeValue(formatted);
          onPlaceSelect({
            address: formatted,
            displayName: place.displayName || undefined,
            placeId: place.id || pred.placeId || undefined,
            lat,
            lng,
          });
        }
        setIsOpen(false);
        resetSession();
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Google Place details fetch failed:', err);
      } finally {
        setFetchingDetails(false);
      }
    },
    [placesLib, onChangeValue, onPlaceSelect, resetSession]
  );

  return (
    <div className="relative space-y-1.5">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[var(--oe-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={value}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setIsOpen(true);
            onChangeValue(e.target.value);
          }}
          placeholder={`Search street, campus, or area in ${countryName || 'your city'}...`}
          className="oe-input w-full pl-8 pr-8 py-2 text-xs"
        />
        {(isLoading || fetchingDetails) && (
          <Loader2 className="w-3.5 h-3.5 text-[var(--oe-cyan)] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/35 text-[11px] text-amber-600 dark:text-amber-300"
        >
          <span>Address suggestions paused.</span>
          <button
            type="button"
            onClick={retry}
            className="inline-flex items-center gap-1 font-bold underline cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {isOpen && suggestions.length > 0 && (
        <ul className="absolute left-0 right-0 z-30 max-h-48 overflow-y-auto rounded-xl border border-[var(--oe-line)] bg-[var(--oe-bg-elevated)] shadow-2xl p-1 space-y-0.5">
          {suggestions.map((suggestion) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onClick={() => void handleSelectSuggestion(suggestion)}
                  className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[var(--oe-cyan)]/15 text-xs text-[var(--oe-ink)] flex items-start gap-2 cursor-pointer transition-colors"
                >
                  <MapPin className="w-3.5 h-3.5 text-[var(--oe-cyan)] shrink-0 mt-0.5" />
                  <span className="leading-snug">{pred.text.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

interface GoogleMapViewportProps {
  lat: number;
  lng: number;
  zoom: number;
  cityName?: string;
  countryName?: string;
  regionLabel?: string;
  timezone?: string;
  zoomMode?: 'idle' | 'country' | 'city';
  streetAddress?: string;
  role?: 'student' | 'teacher';
  heightClass?: string;
  showStreetToggle?: boolean;
}

const MapCameraSync: React.FC<{
  lat: number;
  lng: number;
  zoom: number;
  tiltEnabled: boolean;
}> = ({ lat, lng, zoom, tiltEnabled }) => {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    const targetTilt = tiltEnabled && zoom >= 10 ? 45 : 0;
    const targetHeading = tiltEnabled && zoom >= 10 ? 18 : 0;
    if (typeof map.moveCamera === 'function') {
      map.moveCamera({
        center: { lat, lng },
        zoom,
        tilt: targetTilt,
        heading: targetHeading,
      });
    } else {
      map.panTo({ lat, lng });
      map.setZoom(zoom);
    }
  }, [map, lat, lng, zoom, tiltEnabled]);
  return null;
};

export const GoogleAddressMap: React.FC<GoogleMapViewportProps> = ({
  lat,
  lng,
  zoom,
  cityName,
  countryName,
  regionLabel,
  timezone,
  zoomMode,
  streetAddress,
  role = 'student',
  heightClass,
  showStreetToggle = false,
}) => {
  const [hasWebGL2] = useState<boolean>(() => supportsWebGL2());
  const [viewMode, setViewMode] = useState<
    '3d-earth' | 'hybrid' | 'satellite' | 'roadmap'
  >(() =>
    GOOGLE_MAPS_API_KEY
      ? 'hybrid'
      : supportsWebGL2()
        ? '3d-earth'
        : 'hybrid'
  );
  const [apiFreeLayer, setApiFreeLayer] = useState<'earth' | 'street'>('earth');
  const [tiltEnabled, setTiltEnabled] = useState(true);
  const [googleMapUnavailable, setGoogleMapUnavailable] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [markerRef, marker] = useAdvancedMarkerRef();

  const effectiveZoomMode: 'idle' | 'country' | 'city' =
    zoomMode || (zoom >= 9 ? 'city' : zoom >= 4 ? 'country' : 'idle');

  useEffect(() => {
    const onAuthOrQuota = () => setGoogleMapUnavailable(true);
    window.addEventListener('gmp-quota-exceeded', onAuthOrQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onAuthOrQuota);
  }, []);

  // API-Free Interactive 3D Earth (with optional Street Map tab when explicitly enabled inside AI agent chat)
  if (!GOOGLE_MAPS_API_KEY || googleMapUnavailable) {
    const delta = effectiveZoomMode === 'city' ? 0.045 : effectiveZoomMode === 'country' ? 2.4 : 30;
    const osmBbox = `${(lng - delta).toFixed(4)},${(lat - delta * 0.65).toFixed(4)},${(lng + delta).toFixed(4)},${(lat + delta * 0.65).toFixed(4)}`;
    const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(
      osmBbox
    )}&layer=mapnik&marker=${lat.toFixed(5)},${lng.toFixed(5)}`;

    return (
      <div className="space-y-2">
        {showStreetToggle && (
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex p-0.5 rounded-xl border border-[var(--oe-line)] bg-[var(--oe-surface)]">
              <button
                type="button"
                onClick={() => setApiFreeLayer('earth')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-display font-bold cursor-pointer ${
                  apiFreeLayer === 'earth'
                    ? 'bg-[#0284C7] text-white'
                    : 'text-[var(--oe-muted)] hover:text-[var(--oe-ink)]'
                }`}
              >
                <Globe className="w-3 h-3" />
                <span>3D Earth</span>
              </button>
              <button
                type="button"
                onClick={() => setApiFreeLayer('street')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-display font-bold cursor-pointer ${
                  apiFreeLayer === 'street'
                    ? 'bg-[#0284C7] text-white'
                    : 'text-[var(--oe-muted)] hover:text-[var(--oe-ink)]'
                }`}
              >
                <Layers className="w-3 h-3" />
                <span>Street Map</span>
              </button>
            </div>
            <span className="text-[10px] font-mono text-[var(--oe-muted)]">
              {lat.toFixed(3)}°, {lng.toFixed(3)}°
            </span>
          </div>
        )}

        {showStreetToggle && apiFreeLayer === 'street' ? (
          <div
            className={`relative w-full ${
              heightClass || 'h-[320px] sm:h-[400px]'
            } rounded-2xl overflow-hidden border border-sky-400/35 bg-slate-950 shadow-inner`}
          >
            <iframe
              title={streetAddress || cityName || countryName || 'Interactive Map'}
              src={osmEmbedUrl}
              className="w-full h-full border-0"
              loading="lazy"
            />
          </div>
        ) : (
          <EarthGlobe3D
            lat={lat}
            lng={lng}
            countryName={countryName || 'World'}
            cityName={cityName || countryName || 'Campus'}
            regionLabel={regionLabel}
            timezone={timezone}
            streetAddress={streetAddress}
            zoomMode={effectiveZoomMode}
            role={role}
            heightClass={heightClass}
          />
        )}
      </div>
    );
  }

  return (
    <div className={`relative w-full ${heightClass || 'h-[360px] sm:h-[420px]'} rounded-2xl overflow-hidden border border-sky-400/35 shadow-inner bg-slate-950`}>
      {viewMode === '3d-earth' && hasWebGL2 ? (
        <EarthGlobe3D
          lat={lat}
          lng={lng}
          countryName={countryName || 'World'}
          cityName={cityName || countryName || 'Campus'}
          regionLabel={regionLabel}
          timezone={timezone}
          streetAddress={streetAddress}
          zoomMode={effectiveZoomMode}
          role={role}
          heightClass="h-full"
          hideChrome={true}
        />
      ) : (
        <Map
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={{ lat, lng }}
          defaultZoom={zoom}
          mapTypeId={viewMode === '3d-earth' ? 'hybrid' : viewMode}
          gestureHandling="greedy"
          disableDefaultUI={false}
          streetViewControl={false}
          fullscreenControl={false}
          mapTypeControl={false}
          className="w-full h-full"
        >
          <MapCameraSync
            lat={lat}
            lng={lng}
            zoom={zoom}
            tiltEnabled={tiltEnabled}
          />
          <AdvancedMarker
            ref={markerRef}
            position={{ lat, lng }}
            clickable={true}
            onClick={() => setInfoOpen((o) => !o)}
            title={streetAddress || `${cityName || ''}, ${countryName || ''}`}
          >
            <Pin
              background={role === 'teacher' ? '#E11D48' : '#0284C7'}
              borderColor="#FFFFFF"
              glyphColor="#FACC15"
              scale={1.25}
            />
          </AdvancedMarker>
          {infoOpen && marker && (
            <InfoWindow
              anchor={marker}
              maxWidth={240}
              onCloseClick={() => setInfoOpen(false)}
            >
              <div className="text-slate-900 space-y-1 p-0.5">
                <p className="text-xs font-bold leading-snug">
                  {cityName || countryName || 'Campus Location'}
                </p>
                {streetAddress && (
                  <p className="text-[11px] text-slate-600 leading-snug">
                    {streetAddress}
                  </p>
                )}
                <p className="text-[10px] font-mono text-sky-700">
                  {lat.toFixed(4)}°, {lng.toFixed(4)}°
                </p>
              </div>
            </InfoWindow>
          )}
        </Map>
      )}

      {/* Google 3D Earth + Satellite + Streets Layer Controls */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-950/92 border border-white/15 p-1 shadow-lg">
        {hasWebGL2 && (
          <button
            type="button"
            onClick={() => setViewMode('3d-earth')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-display font-bold cursor-pointer transition-colors ${
              viewMode === '3d-earth'
                ? 'bg-gradient-to-r from-[#0284C7] to-[#7C3AED] text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Globe className="w-3 h-3" />
            <span>Google 3D Earth</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setViewMode('hybrid')}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-display font-bold cursor-pointer transition-colors ${
            viewMode === 'hybrid'
              ? 'bg-[#0284C7] text-white'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Satellite className="w-3 h-3" />
          <span>Hybrid</span>
        </button>
        <button
          type="button"
          onClick={() => setViewMode('satellite')}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-display font-bold cursor-pointer transition-colors ${
            viewMode === 'satellite'
              ? 'bg-[#0284C7] text-white'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <span>Satellite</span>
        </button>
        <button
          type="button"
          onClick={() => setViewMode('roadmap')}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-display font-bold cursor-pointer transition-colors ${
            viewMode === 'roadmap'
              ? 'bg-[#0284C7] text-white'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Layers className="w-3 h-3" />
          <span>Streets</span>
        </button>
        <button
          type="button"
          onClick={() => setTiltEnabled((v) => !v)}
          title="Toggle 3D camera pitch & angle"
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-mono font-bold cursor-pointer transition-colors ${
            tiltEnabled
              ? 'bg-violet-600 text-white'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Orbit className="w-3 h-3" />
          <span>3D Tilt</span>
        </button>
      </div>

      {/* Selected Campus / City Coordinates Footer Chip */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-10 max-w-[82%] rounded-xl bg-slate-950/92 border border-sky-400/35 px-3 py-2 shadow-xl">
        <p className="text-xs font-display font-bold text-white truncate flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>{streetAddress || `${cityName}, ${countryName}`}</span>
        </p>
        <p className="text-[10px] font-mono text-sky-300 mt-0.5">
          {viewMode === '3d-earth' ? 'Google 3D Earth' : viewMode.toUpperCase()} · {lat.toFixed(4)}°, {lng.toFixed(4)}° · Zoom {zoom}×
          {tiltEnabled && (viewMode === '3d-earth' || zoom >= 10) ? ' · 3D Angle' : ''}
        </p>
      </div>
    </div>
  );
};
