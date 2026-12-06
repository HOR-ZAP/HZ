import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import {
  BedDouble,
  Utensils,
  Car,
  Search,
  MapPin,
  Navigation,
  Phone,
  Globe,
  Mail,
  ExternalLink,
  Calendar,
  Users,
  Dog,
  Moon,
  Mountain,
  RefreshCw,
  Route,
  X,
  CheckCircle2,
  AlertCircle,
  Ban,
  List,
  Map as MapIcon,
  Compass,
  Clock,
  Loader2,
  StopCircle,
  Sun,
  Coins,
  RotateCcw,
} from 'lucide-react';
import { Coordinate, Hike, PlannedRoute } from '../types';
import { ToastType } from './Toast';
import {
  PoiSubSection,
  ACCOMMODATION_CATEGORIES,
  AccommodationCategory,
  AccommodationPlace,
  CATEGORY_META_MAP,
  GASTRO_CATEGORIES,
  GastroCategory,
  GastroPlace,
  GASTRO_CATEGORY_META_MAP,
  PARKING_CATEGORIES,
  ParkingCategory,
  ParkingPlace,
  PARKING_CATEGORY_META_MAP,
  GeocodedLocation,
  buildBookingOneNightDogUrl,
  buildGoogleNavigationUrl,
  buildGoogleOneNightDogQueryUrl,
  buildGooglePlaceSearchUrl,
  buildOsmPlaceUrl,
  geocodeLocation,
  getCategoryLabel,
  getCategoryShortLabel,
  getNextDayIso,
  searchAccommodations,
  searchGastroPlaces,
  searchParkingPlaces,
} from '../services/accommodationSearch';
import { createCustomMapaTileLayer } from '../utils/customMapLayer';
import { MapSettingsControl } from './MapSettingsControl';
import { useLanguage } from '../i18n/LanguageContext';

interface AccommodationViewProps {
  hikes: Hike[];
  plannedRoutes: PlannedRoute[];
  onNotify?: (message: string, type?: ToastType) => void;
}

type PetFilterMode = 'no_bans' | 'confirmed_only' | 'all';
type OneNightFilterMode = 'rooms_only' | 'strict_rooms' | 'include_rentals';
type GastroExtraFilterMode = 'all' | 'outdoor_only';
type ParkingFeeFilterMode = 'all' | 'free_only' | 'no_paid';
type ParkingAccessFilterMode = 'all' | 'public_only';

const CZECH_REPUBLIC_CENTER = { lat: 49.8175, lon: 15.473 };
const CZECH_REPUBLIC_BOUNDS: L.LatLngBoundsExpression = [
  [48.55, 12.09],
  [51.06, 18.86],
];

function getTomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

function formatDateLocale(iso: string, isEn: boolean): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const d = parseInt(parts[2], 10);
  const m = parseInt(parts[1], 10);
  const y = parseInt(parts[0], 10);
  if (isEn) {
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  }
  return `${d}. ${m}. ${y}`;
}

function extractHikeCoords(hike: Hike): Coordinate[] {
  const list = hike.routes || hike.maps || [];
  const merged: Coordinate[] = [];
  for (const part of list) {
    if (part.coordinates && part.coordinates.length > 0) {
      merged.push(...part.coordinates);
    }
  }
  return merged;
}

function extractPlannedCoords(route: PlannedRoute): Coordinate[] {
  if (route.routes && route.routes.length > 0) {
    const merged: Coordinate[] = [];
    for (const part of route.routes) {
      if (part.coordinates && part.coordinates.length > 0) {
        merged.push(...part.coordinates);
      }
    }
    if (merged.length > 0) return merged;
  }
  return route.coordinates || [];
}

function computeCenterAndBbox(coords: Coordinate[]): {
  centerLat: number;
  centerLon: number;
  bbox: [number, number, number, number];
} {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;

  for (const c of coords) {
    if (c[0] < minLat) minLat = c[0];
    if (c[0] > maxLat) maxLat = c[0];
    if (c[1] < minLon) minLon = c[1];
    if (c[1] > maxLon) maxLon = c[1];
  }

  const centerLat = (minLat + maxLat) / 2;
  const centerLon = (minLon + maxLon) / 2;
  const padLat = Math.max(0.035, (maxLat - minLat) * 0.15);
  const padLon = Math.max(0.055, (maxLon - minLon) * 0.15);

  return {
    centerLat,
    centerLon,
    bbox: [minLat - padLat, minLon - padLon, maxLat + padLat, maxLon + padLon],
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

interface SearchParametersSnapshot {
  lat: number;
  lon: number;
  radiusKm?: number;
  bbox?: [number, number, number, number];
  label: string;
  referenceCoords?: Coordinate[];
  preferBbox?: boolean;
}

export const AccommodationView: React.FC<AccommodationViewProps> = ({
  hikes,
  plannedRoutes,
  onNotify,
}) => {
  const { lang, isEn, t } = useLanguage();
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup>(L.layerGroup());
  const routeLayerRef = useRef<L.LayerGroup>(L.layerGroup());
  const searchAbortRef = useRef<AbortController | null>(null);
  const abortReasonRef = useRef<'user' | 'timeout' | 'superseded' | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchdogTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userTypingRef = useRef<boolean>(false);
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Active Subsection: 1) Ubytování, 2) Jídlo a pití, 3) Parkování
  const [activeSubSection, setActiveSubSection] = useState<PoiSubSection>('accommodation');
  const activeSubSectionRef = useRef<PoiSubSection>('accommodation');
  activeSubSectionRef.current = activeSubSection;

  // Shared Search & Area State
  const [searchInput, setSearchInput] = useState('');
  const [areaLabel, setAreaLabel] = useState(() => (isEn ? 'All Czechia' : 'Celá ČR'));
  const [searchCenter, setSearchCenter] = useState<{ lat: number; lon: number }>(
    CZECH_REPUBLIC_CENTER
  );
  const [lastSearchParams, setLastSearchParams] = useState<SearchParametersSnapshot | null>(null);
  const [geocodeCandidates, setGeocodeCandidates] = useState<GeocodedLocation[]>([]);
  const [selectedRouteKey, setSelectedRouteKey] = useState<string>('');
  const [activeRouteCoords, setActiveRouteCoords] = useState<Coordinate[] | null>(null);
  const [textFilter, setTextFilter] = useState<string>('');

  // Subsection 1 (Accommodation) Filters & Results
  const [checkinDate, setCheckinDate] = useState<string>(getTomorrowIso);
  const [adults, setAdults] = useState<number>(2);
  const [withDog, setWithDog] = useState<boolean>(false);
  const [petFilterMode, setPetFilterMode] = useState<PetFilterMode>('no_bans');
  const [oneNightFilterMode, setOneNightFilterMode] = useState<OneNightFilterMode>('rooms_only');
  const [selectedAccCategories, setSelectedAccCategories] = useState<AccommodationCategory[]>([]);
  const [accPlaces, setAccPlaces] = useState<AccommodationPlace[]>([]);

  // Subsection 2 (Gastro) Filters & Results
  const [gastroPetFilterMode, setGastroPetFilterMode] = useState<PetFilterMode>('no_bans');
  const [gastroExtraFilter, setGastroExtraFilter] = useState<GastroExtraFilterMode>('all');
  const [selectedGastroCategories, setSelectedGastroCategories] = useState<GastroCategory[]>([]);
  const [gastroPlaces, setGastroPlaces] = useState<GastroPlace[]>([]);

  // Subsection 3 (Parking) Filters & Results
  const [parkingFeeFilter, setParkingFeeFilter] = useState<ParkingFeeFilterMode>('all');
  const [parkingAccessFilter, setParkingAccessFilter] = useState<ParkingAccessFilterMode>('all');
  const [selectedParkingCategories, setSelectedParkingCategories] = useState<ParkingCategory[]>([]);
  const [parkingPlaces, setParkingPlaces] = useState<ParkingPlace[]>([]);

  // UI & Loading State
  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [isDebouncing, setIsDebouncing] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingSeconds, setLoadingSeconds] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cancelledMsg, setCancelledMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [mapMoved, setMapMoved] = useState<boolean>(false);
  const [mobileView, setMobileView] = useState<'list' | 'map'>('list');

  const checkoutDate = useMemo(() => getNextDayIso(checkinDate), [checkinDate]);

  // Routes that actually have GPS coordinates for "Okolo mé trasy"
  const routesWithCoords = useMemo(() => {
    const items: { key: string; label: string; group: string; coords: Coordinate[] }[] = [];
    for (const r of plannedRoutes) {
      const c = extractPlannedCoords(r);
      if (c.length >= 2) {
        items.push({
          key: `planned:${r.id}`,
          label: `${r.name} (${r.distance} km)`,
          group: t('Plánované trasy', 'Planned routes'),
          coords: c,
        });
      }
    }
    for (const h of hikes) {
      const c = extractHikeCoords(h);
      if (c.length >= 2) {
        items.push({
          key: `hike:${h.id}`,
          label: `${h.name} (${h.distance} km)`,
          group: t('Zapsané výšlapy', 'Logged hikes'),
          coords: c,
        });
      }
    }
    return items;
  }, [plannedRoutes, hikes, t]);

  const clearTimers = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (watchdogTimerRef.current) {
      clearTimeout(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
  }, []);

  const cancelActiveSearch = useCallback(
    (reason: 'user' | 'timeout' = 'user') => {
      clearTimers();
      setIsDebouncing(false);
      abortReasonRef.current = reason;
      if (searchAbortRef.current) {
        searchAbortRef.current.abort();
        searchAbortRef.current = null;
      }
      setIsLoading(false);
      if (reason === 'user') {
        setCancelledMsg(
          t(
            'Vyhledávání bylo ručně zastaveno. Můžete upravit oblast nebo hledání spustit znovu.',
            'Search was stopped manually. You can adjust the area or start searching again.'
          )
        );
      } else {
        setCancelledMsg(null);
        setErrorMsg(
          t(
            'Vyhledávání trvalo příliš dlouho a bylo automaticky ukončeno, aby aplikace nezamrzla. Zkuste prosím přiblížit mapu nebo akci zopakovat.',
            'Search took too long and was stopped automatically to keep the app responsive. Try zooming in or retrying.'
          )
        );
      }
    },
    [clearTimers, t]
  );

  const beginAbortableRequest = useCallback((): AbortController => {
    clearTimers();
    setIsDebouncing(false);
    if (searchAbortRef.current) {
      abortReasonRef.current = 'superseded';
      searchAbortRef.current.abort();
    }
    const controller = new AbortController();
    abortReasonRef.current = null;
    searchAbortRef.current = controller;

    watchdogTimerRef.current = setTimeout(() => {
      if (searchAbortRef.current === controller) {
        cancelActiveSearch('timeout');
      }
    }, 14000);

    return controller;
  }, [clearTimers, cancelActiveSearch]);

  useEffect(() => {
    if (!isLoading) {
      setLoadingSeconds(0);
      return;
    }
    setLoadingSeconds(0);
    const interval = setInterval(() => {
      setLoadingSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isLoading]);

  const executeSearch = useCallback(
    async (
      opts: {
        lat: number;
        lon: number;
        radiusKm?: number;
        bbox?: [number, number, number, number];
        label: string;
        referenceCoords?: Coordinate[];
        preferBbox?: boolean;
        fitBounds?: boolean;
        subSectionOverride?: PoiSubSection;
      },
      existingController?: AbortController
    ) => {
      const targetSubSection = opts.subSectionOverride ?? activeSubSectionRef.current;
      const controller = existingController || beginAbortableRequest();

      setHasSearched(true);
      setIsLoading(true);
      setErrorMsg(null);
      setCancelledMsg(null);
      setWarningMsg(null);
      setMapMoved(false);
      setAreaLabel(opts.label);
      setSearchCenter({ lat: opts.lat, lon: opts.lon });
      setLastSearchParams({
        lat: opts.lat,
        lon: opts.lon,
        radiusKm: opts.radiusKm,
        bbox: opts.bbox,
        label: opts.label,
        referenceCoords: opts.referenceCoords,
        preferBbox: opts.preferBbox,
      });

      if (mapInstanceRef.current) {
        if (opts.fitBounds && opts.bbox) {
          mapInstanceRef.current.fitBounds(
            [
              [opts.bbox[0], opts.bbox[1]],
              [opts.bbox[2], opts.bbox[3]],
            ],
            { padding: [24, 24], maxZoom: 13 }
          );
        } else if (opts.fitBounds) {
          mapInstanceRef.current.setView([opts.lat, opts.lon], 12);
        }
      }

      try {
        const searchInputPayload = {
          centerLat: opts.lat,
          centerLon: opts.lon,
          radiusKm: opts.radiusKm ?? 11,
          bbox: opts.bbox,
          referenceCoords: opts.referenceCoords,
          preferBbox: opts.preferBbox,
          signal: controller.signal,
        };

        if (targetSubSection === 'accommodation') {
          const { places: results, warning } = await searchAccommodations(searchInputPayload);
          if (controller.signal.aborted) return;
          setAccPlaces(results);
          setWarningMsg(warning || null);
          setSelectedPlaceId((prev) =>
            prev && results.some((r) => r.id === prev) ? prev : results[0]?.id ?? null
          );
        } else if (targetSubSection === 'gastro') {
          const { places: results, warning } = await searchGastroPlaces(searchInputPayload);
          if (controller.signal.aborted) return;
          setGastroPlaces(results);
          setWarningMsg(warning || null);
          setSelectedPlaceId((prev) =>
            prev && results.some((r) => r.id === prev) ? prev : results[0]?.id ?? null
          );
        } else {
          const { places: results, warning } = await searchParkingPlaces(searchInputPayload);
          if (controller.signal.aborted) return;
          setParkingPlaces(results);
          setWarningMsg(warning || null);
          setSelectedPlaceId((prev) =>
            prev && results.some((r) => r.id === prev) ? prev : results[0]?.id ?? null
          );
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          if (abortReasonRef.current === 'user') {
            setCancelledMsg(
              t(
                'Vyhledávání bylo ručně zastaveno. Můžete upravit oblast nebo hledání spustit znovu.',
                'Search was stopped manually. You can adjust the area or start searching again.'
              )
            );
          } else if (abortReasonRef.current === 'timeout') {
            setErrorMsg(
              t(
                'Vyhledávání trvalo příliš dlouho a bylo automaticky ukončeno, aby aplikace nezamrzla. Zkuste prosím přiblížit mapu nebo akci zopakovat.',
                'Search took too long and was stopped automatically to keep the app responsive. Try zooming in or retrying.'
              )
            );
          }
          return;
        }
        const msg =
          err instanceof Error
            ? err.message
            : t(
                'Nepodařilo se načíst body zájmu. Zkuste to prosím znovu.',
                'Failed to load points of interest. Please try again.'
              );
        if (targetSubSection === 'accommodation') setAccPlaces([]);
        else if (targetSubSection === 'gastro') setGastroPlaces([]);
        else setParkingPlaces([]);
        setErrorMsg(msg);
      } finally {
        if (watchdogTimerRef.current) {
          clearTimeout(watchdogTimerRef.current);
          watchdogTimerRef.current = null;
        }
        if (searchAbortRef.current === controller) {
          searchAbortRef.current = null;
        }
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    },
    [beginAbortableRequest, t]
  );

  // Sync default area label & refresh active search labels when language changes
  const prevLangRef = useRef(lang);
  useEffect(() => {
    if (prevLangRef.current === lang) return;
    prevLangRef.current = lang;
    setAreaLabel((prev) => {
      if (prev === 'Celá ČR' || prev === 'All Czechia') return t('Celá ČR', 'All Czechia');
      if (prev === 'Aktuální výřez mapy' || prev === 'Current map view') return t('Aktuální výřez mapy', 'Current map view');
      if (prev === 'Moje poloha' || prev === 'My location') return t('Moje poloha', 'My location');
      if (prev.startsWith('Okolí trasy: ')) return `${t('Okolí trasy:', 'Along route:')} ${prev.slice('Okolí trasy: '.length)}`;
      if (prev.startsWith('Along route: ')) return `${t('Okolí trasy:', 'Along route:')} ${prev.slice('Along route: '.length)}`;
      return prev;
    });
    if (hasSearched && lastSearchParams) {
      void executeSearch({ ...lastSearchParams, fitBounds: false });
    }
  }, [lang, hasSearched, lastSearchParams, executeSearch, t]);

  // Switch subsection handler: if user has already searched an area/route, immediately fetch the new subsection for that same area
  const handleSwitchSubSection = (next: PoiSubSection) => {
    if (next === activeSubSection) return;
    setActiveSubSection(next);
    activeSubSectionRef.current = next;
    setSelectedPlaceId(null);
    setErrorMsg(null);
    setCancelledMsg(null);

    if (hasSearched && lastSearchParams) {
      void executeSearch({
        ...lastSearchParams,
        fitBounds: false,
        subSectionOverride: next,
      });
    }
  };

  // Reset search, clear results/route/filters, and zoom map back to full Czech Republic
  const handleResetSearch = useCallback(() => {
    clearTimers();
    setIsDebouncing(false);
    userTypingRef.current = false;
    if (searchAbortRef.current) {
      abortReasonRef.current = 'superseded';
      searchAbortRef.current.abort();
      searchAbortRef.current = null;
    }
    setIsLoading(false);
    setHasSearched(false);
    setSearchInput('');
    setAreaLabel(t('Celá ČR', 'All Czechia'));
    setSearchCenter(CZECH_REPUBLIC_CENTER);
    setLastSearchParams(null);
    setGeocodeCandidates([]);
    setSelectedRouteKey('');
    setActiveRouteCoords(null);
    setTextFilter('');
    setSelectedAccCategories([]);
    setSelectedGastroCategories([]);
    setSelectedParkingCategories([]);
    setAccPlaces([]);
    setGastroPlaces([]);
    setParkingPlaces([]);
    setSelectedPlaceId(null);
    setErrorMsg(null);
    setCancelledMsg(null);
    setWarningMsg(null);
    setMapMoved(false);

    routeLayerRef.current.clearLayers();
    markersLayerRef.current.clearLayers();
    if (mapInstanceRef.current) {
      mapInstanceRef.current.fitBounds(CZECH_REPUBLIC_BOUNDS, { padding: [16, 16], animate: true });
      setTimeout(() => setMapMoved(false), 380);
    }
  }, [clearTimers, t]);

  // Initialize Leaflet map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [CZECH_REPUBLIC_CENTER.lat, CZECH_REPUBLIC_CENTER.lon],
      zoom: 7,
      zoomControl: false,
    });
    map.attributionControl.setPrefix(false);
    map.fitBounds(CZECH_REPUBLIC_BOUNDS, { padding: [16, 16], animate: false });

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    createCustomMapaTileLayer().addTo(map);

    routeLayerRef.current.addTo(map);
    markersLayerRef.current.addTo(map);

    map.on('dragend zoomend', () => {
      setMapMoved(true);
    });

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mobileView === 'map' && mapInstanceRef.current) {
      setTimeout(() => {
        mapInstanceRef.current?.invalidateSize();
      }, 60);
    }
  }, [mobileView]);

  useEffect(() => {
    return () => {
      clearTimers();
      abortReasonRef.current = 'superseded';
      searchAbortRef.current?.abort();
    };
  }, [clearTimers]);

  // Draw active reference hike/route polyline on map
  useEffect(() => {
    routeLayerRef.current.clearLayers();
    if (!activeRouteCoords || activeRouteCoords.length < 2) return;
    const latLngs = activeRouteCoords.map((c) => [c[0], c[1]] as [number, number]);
    const shadow = L.polyline(latLngs, {
      color: '#ffffff',
      weight: 7,
      opacity: 0.85,
      lineCap: 'round',
      lineJoin: 'round',
    });
    const line = L.polyline(latLngs, {
      color: '#e11d48',
      weight: 4,
      opacity: 0.95,
      dashArray: '8 6',
      lineCap: 'round',
      lineJoin: 'round',
    });
    routeLayerRef.current.addLayer(shadow);
    routeLayerRef.current.addLayer(line);
  }, [activeRouteCoords]);

  // =========================================================================
  // 1. Filtered Accommodation Places
  // =========================================================================
  const baseEligibleAccPlaces = useMemo(() => {
    return accPlaces.filter((p) => {
      if (withDog) {
        if (petFilterMode === 'confirmed_only' && p.petPolicy !== 'confirmed') return false;
        if (petFilterMode === 'no_bans' && p.petPolicy === 'excluded') return false;
      }

      if (p.oneNightPolicy === 'excluded') return false;
      if (oneNightFilterMode === 'rooms_only' && p.oneNightPolicy === 'rental_unverified') {
        return false;
      }
      if (oneNightFilterMode === 'strict_rooms' && p.oneNightPolicy !== 'ideal') {
        return false;
      }

      if (textFilter.trim()) {
        const q = textFilter.trim().toLowerCase();
        const hay = `${p.name} ${p.city || ''} ${p.address || ''} ${p.categoryLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [accPlaces, withDog, petFilterMode, oneNightFilterMode, textFilter]);

  const accCategoryCounts = useMemo(() => {
    const counts: Partial<Record<AccommodationCategory, number>> = {};
    for (const p of baseEligibleAccPlaces) {
      counts[p.category] = (counts[p.category] || 0) + 1;
    }
    return counts;
  }, [baseEligibleAccPlaces]);

  const filteredAccPlaces = useMemo(() => {
    if (selectedAccCategories.length === 0) return baseEligibleAccPlaces;
    const set = new Set(selectedAccCategories);
    return baseEligibleAccPlaces.filter((p) => set.has(p.category));
  }, [baseEligibleAccPlaces, selectedAccCategories]);

  const confirmedAccPetCount = useMemo(
    () => filteredAccPlaces.filter((p) => p.petPolicy === 'confirmed').length,
    [filteredAccPlaces]
  );

  // =========================================================================
  // 2. Filtered Gastro (Jídlo a pití) Places
  // =========================================================================
  const baseEligibleGastroPlaces = useMemo(() => {
    return gastroPlaces.filter((p) => {
      if (gastroPetFilterMode === 'confirmed_only' && p.petPolicy !== 'confirmed') return false;
      if (gastroPetFilterMode === 'no_bans' && p.petPolicy === 'excluded') return false;
      if (gastroExtraFilter === 'outdoor_only' && !p.outdoorSeating) return false;

      if (textFilter.trim()) {
        const q = textFilter.trim().toLowerCase();
        const hay = `${p.name} ${p.city || ''} ${p.address || ''} ${p.cuisine || ''} ${p.brewery || ''} ${p.categoryLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [gastroPlaces, gastroPetFilterMode, gastroExtraFilter, textFilter]);

  const gastroCategoryCounts = useMemo(() => {
    const counts: Partial<Record<GastroCategory, number>> = {};
    for (const p of baseEligibleGastroPlaces) {
      counts[p.category] = (counts[p.category] || 0) + 1;
    }
    return counts;
  }, [baseEligibleGastroPlaces]);

  const filteredGastroPlaces = useMemo(() => {
    if (selectedGastroCategories.length === 0) return baseEligibleGastroPlaces;
    const set = new Set(selectedGastroCategories);
    return baseEligibleGastroPlaces.filter((p) => set.has(p.category));
  }, [baseEligibleGastroPlaces, selectedGastroCategories]);

  const outdoorGastroCount = useMemo(
    () => filteredGastroPlaces.filter((p) => p.outdoorSeating).length,
    [filteredGastroPlaces]
  );

  // =========================================================================
  // 3. Filtered Parking (Parkování) Places
  // =========================================================================
  const baseEligibleParkingPlaces = useMemo(() => {
    return parkingPlaces.filter((p) => {
      if (parkingFeeFilter === 'free_only' && p.feePolicy !== 'free') return false;
      if (parkingFeeFilter === 'no_paid' && p.feePolicy === 'paid') return false;
      if (parkingAccessFilter === 'public_only' && p.accessPolicy !== 'public') return false;

      if (textFilter.trim()) {
        const q = textFilter.trim().toLowerCase();
        const hay = `${p.name} ${p.city || ''} ${p.address || ''} ${p.surfaceLabel || ''} ${p.categoryLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [parkingPlaces, parkingFeeFilter, parkingAccessFilter, textFilter]);

  const parkingCategoryCounts = useMemo(() => {
    const counts: Partial<Record<ParkingCategory, number>> = {};
    for (const p of baseEligibleParkingPlaces) {
      counts[p.category] = (counts[p.category] || 0) + 1;
    }
    return counts;
  }, [baseEligibleParkingPlaces]);

  const filteredParkingPlaces = useMemo(() => {
    if (selectedParkingCategories.length === 0) return baseEligibleParkingPlaces;
    const set = new Set(selectedParkingCategories);
    return baseEligibleParkingPlaces.filter((p) => set.has(p.category));
  }, [baseEligibleParkingPlaces, selectedParkingCategories]);

  const freeParkingCount = useMemo(
    () => filteredParkingPlaces.filter((p) => p.feePolicy === 'free').length,
    [filteredParkingPlaces]
  );

  // Active total count & selected place across current subsection
  const activeTotalCount =
    activeSubSection === 'accommodation'
      ? filteredAccPlaces.length
      : activeSubSection === 'gastro'
        ? filteredGastroPlaces.length
        : filteredParkingPlaces.length;

  const selectedAccPlace = useMemo(
    () =>
      activeSubSection === 'accommodation'
        ? filteredAccPlaces.find((p) => p.id === selectedPlaceId) || null
        : null,
    [activeSubSection, filteredAccPlaces, selectedPlaceId]
  );

  const selectedGastroPlace = useMemo(
    () =>
      activeSubSection === 'gastro'
        ? filteredGastroPlaces.find((p) => p.id === selectedPlaceId) || null
        : null,
    [activeSubSection, filteredGastroPlaces, selectedPlaceId]
  );

  const selectedParkingPlace = useMemo(
    () =>
      activeSubSection === 'parking'
        ? filteredParkingPlaces.find((p) => p.id === selectedPlaceId) || null
        : null,
    [activeSubSection, filteredParkingPlaces, selectedPlaceId]
  );

  // Render Leaflet markers synced with the active subsection's filtered list
  useEffect(() => {
    const layer = markersLayerRef.current;
    layer.clearLayers();

    if (activeSubSection === 'accommodation') {
      filteredAccPlaces.forEach((place) => {
        const meta = CATEGORY_META_MAP[place.category];
        const isSelected = place.id === selectedPlaceId;
        const isConfirmedPet = place.petPolicy === 'confirmed';

        const size = isSelected ? 34 : 26;
        const borderColor = isSelected ? '#0f172a' : '#ffffff';
        const ringShadow = isSelected
          ? '0 0 0 3px rgba(16, 185, 129, 0.45), 0 4px 12px rgba(15, 23, 42, 0.35)'
          : '0 2px 6px rgba(15, 23, 42, 0.28)';

        const badgeHtml = isConfirmedPet
          ? `<span title="${escapeHtml(t('Ubytování se psem potvrzeno', 'Dog-friendly stay confirmed'))}" style="position:absolute;top:-3px;right:-3px;width:11px;height:11px;border-radius:9999px;background:#16a34a;border:2px solid #ffffff;box-shadow:0 1px 2px rgba(0,0,0,0.3);"></span>`
          : '';

        const shortLabel = getCategoryShortLabel(meta, lang);
        const iconHtml = `
          <div style="position:relative;width:${size}px;height:${size}px;border-radius:9999px;background:${meta.color};border:2.5px solid ${borderColor};box-shadow:${ringShadow};display:flex;align-items:center;justify-content:center;color:#ffffff;font-family:Inter,sans-serif;font-weight:700;font-size:${isSelected ? 12 : 10}px;cursor:pointer;transition:transform 0.15s ease;">
            ${escapeHtml(shortLabel.slice(0, 1))}
            ${badgeHtml}
          </div>
        `;

        const marker = L.marker([place.lat, place.lon], {
          icon: L.divIcon({
            className: '',
            html: iconHtml,
            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2],
          }),
          zIndexOffset: isSelected ? 900 : isConfirmedPet ? 400 : 100,
        });

        marker.bindTooltip(
          `<div style="font-family:Inter,sans-serif;font-size:12px;">
            <strong>${escapeHtml(place.name)}</strong><br/>
            <span style="color:#475569;">${escapeHtml(shortLabel)} · ${place.distanceKm.toFixed(1)} km</span>
          </div>`,
          { direction: 'top', offset: [0, -10] }
        );

        marker.on('click', () => {
          setSelectedPlaceId(place.id);
          itemRefs.current[place.id]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });

        layer.addLayer(marker);
      });
    } else if (activeSubSection === 'gastro') {
      filteredGastroPlaces.forEach((place) => {
        const meta = GASTRO_CATEGORY_META_MAP[place.category];
        const isSelected = place.id === selectedPlaceId;
        const hasGarden = place.outdoorSeating;

        const size = isSelected ? 34 : 26;
        const borderColor = isSelected ? '#0f172a' : '#ffffff';
        const ringShadow = isSelected
          ? '0 0 0 3px rgba(234, 88, 12, 0.45), 0 4px 12px rgba(15, 23, 42, 0.35)'
          : '0 2px 6px rgba(15, 23, 42, 0.28)';

        const badgeHtml = hasGarden
          ? `<span title="${escapeHtml(t('Venkovní zahrádka / posezení', 'Outdoor patio / seating'))}" style="position:absolute;top:-3px;right:-3px;width:11px;height:11px;border-radius:9999px;background:#16a34a;border:2px solid #ffffff;box-shadow:0 1px 2px rgba(0,0,0,0.3);"></span>`
          : '';

        const shortLabel = getCategoryShortLabel(meta, lang);
        const iconHtml = `
          <div style="position:relative;width:${size}px;height:${size}px;border-radius:9999px;background:${meta.color};border:2.5px solid ${borderColor};box-shadow:${ringShadow};display:flex;align-items:center;justify-content:center;color:#ffffff;font-family:Inter,sans-serif;font-weight:700;font-size:${isSelected ? 12 : 10}px;cursor:pointer;transition:transform 0.15s ease;">
            ${escapeHtml(shortLabel.slice(0, 1))}
            ${badgeHtml}
          </div>
        `;

        const marker = L.marker([place.lat, place.lon], {
          icon: L.divIcon({
            className: '',
            html: iconHtml,
            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2],
          }),
          zIndexOffset: isSelected ? 900 : hasGarden ? 400 : 100,
        });

        marker.bindTooltip(
          `<div style="font-family:Inter,sans-serif;font-size:12px;">
            <strong>${escapeHtml(place.name)}</strong><br/>
            <span style="color:#475569;">${escapeHtml(shortLabel)}${place.cuisine ? ` · ${escapeHtml(place.cuisine)}` : ''} · ${place.distanceKm.toFixed(1)} km</span>
          </div>`,
          { direction: 'top', offset: [0, -10] }
        );

        marker.on('click', () => {
          setSelectedPlaceId(place.id);
          itemRefs.current[place.id]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });

        layer.addLayer(marker);
      });
    } else {
      filteredParkingPlaces.forEach((place) => {
        const meta = PARKING_CATEGORY_META_MAP[place.category];
        const isSelected = place.id === selectedPlaceId;
        const isFree = place.feePolicy === 'free';

        const size = isSelected ? 34 : 26;
        const borderColor = isSelected ? '#0f172a' : '#ffffff';
        const ringShadow = isSelected
          ? '0 0 0 3px rgba(37, 99, 235, 0.45), 0 4px 12px rgba(15, 23, 42, 0.35)'
          : '0 2px 6px rgba(15, 23, 42, 0.28)';

        const badgeHtml = isFree
          ? `<span title="${escapeHtml(t('Parkování zdarma (OSM)', 'Free parking (OSM)'))}" style="position:absolute;top:-3px;right:-3px;width:11px;height:11px;border-radius:9999px;background:#16a34a;border:2px solid #ffffff;box-shadow:0 1px 2px rgba(0,0,0,0.3);"></span>`
          : '';

        const shortLabel = getCategoryShortLabel(meta, lang);
        const iconHtml = `
          <div style="position:relative;width:${size}px;height:${size}px;border-radius:7px;background:${meta.color};border:2.5px solid ${borderColor};box-shadow:${ringShadow};display:flex;align-items:center;justify-content:center;color:#ffffff;font-family:Inter,sans-serif;font-weight:800;font-size:${isSelected ? 13 : 11}px;cursor:pointer;transition:transform 0.15s ease;">
            P
            ${badgeHtml}
          </div>
        `;

        const marker = L.marker([place.lat, place.lon], {
          icon: L.divIcon({
            className: '',
            html: iconHtml,
            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2],
          }),
          zIndexOffset: isSelected ? 900 : isFree ? 400 : 100,
        });

        marker.bindTooltip(
          `<div style="font-family:Inter,sans-serif;font-size:12px;">
            <strong>${escapeHtml(place.name)}</strong><br/>
            <span style="color:#475569;">${escapeHtml(shortLabel)}${place.capacity ? ` · ${escapeHtml(place.capacity)}` : ''} · ${place.distanceKm.toFixed(1)} km</span>
          </div>`,
          { direction: 'top', offset: [0, -10] }
        );

        marker.on('click', () => {
          setSelectedPlaceId(place.id);
          itemRefs.current[place.id]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });

        layer.addLayer(marker);
      });
    }
  }, [
    activeSubSection,
    filteredAccPlaces,
    filteredGastroPlaces,
    filteredParkingPlaces,
    selectedPlaceId,
    lang,
    t,
  ]);

  const handleSelectCoordinates = (id: string, lat: number, lon: number) => {
    setSelectedPlaceId(id);
    if (mapInstanceRef.current) {
      mapInstanceRef.current.panTo([lat, lon], { animate: true });
    }
  };

  // Unified abortable geocode + active subsection search runner
  const runLocationQuery = useCallback(
    async (rawQuery: string) => {
      const q = rawQuery.trim();
      if (!q) return;

      setHasSearched(true);
      setSelectedRouteKey('');
      setActiveRouteCoords(null);
      setGeocodeCandidates([]);
      setCancelledMsg(null);
      setErrorMsg(null);
      setIsLoading(true);

      const controller = beginAbortableRequest();

      try {
        const hits = await geocodeLocation(q, controller.signal);
        if (controller.signal.aborted) return;

        if (hits.length === 0) {
          clearTimers();
          if (searchAbortRef.current === controller) searchAbortRef.current = null;
          setIsLoading(false);
          setErrorMsg(
            t(
              `Místo „${q}“ se nepodařilo najít. Zkuste jiný název pohoří nebo obce.`,
              `Could not find "${q}". Try another mountain range or town name.`
            )
          );
          return;
        }
        setGeocodeCandidates(hits.slice(1, 5));
        const best = hits[0];
        await executeSearch(
          {
            lat: best.lat,
            lon: best.lon,
            radiusKm: 11,
            bbox: best.bbox,
            label: best.name,
            fitBounds: true,
          },
          controller
        );
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          if (abortReasonRef.current === 'user') {
            setCancelledMsg(
              t(
                'Vyhledávání bylo ručně zastaveno. Můžete upravit oblast nebo hledání spustit znovu.',
                'Search was stopped manually. You can adjust the area or start searching again.'
              )
            );
          } else if (abortReasonRef.current === 'timeout') {
            setErrorMsg(
              t(
                'Vyhledávání trvalo příliš dlouho a bylo automaticky ukončeno, aby aplikace nezamrzla. Zkuste akci prosím zopakovat.',
                'Search took too long and was stopped automatically to keep the app responsive. Please try again.'
              )
            );
          }
          return;
        }
        if (watchdogTimerRef.current) {
          clearTimeout(watchdogTimerRef.current);
          watchdogTimerRef.current = null;
        }
        setIsLoading(false);
        setErrorMsg(
          err instanceof Error
            ? err.message
            : t(
                'Při hledání lokality došlo k neočekávané chybě. Zkuste to prosím znovu.',
                'An unexpected error occurred while searching for the location. Please try again.'
              )
        );
      }
    },
    [beginAbortableRequest, clearTimers, executeSearch, t]
  );

  // Debounce location search when typing (550 ms)
  useEffect(() => {
    if (!userTypingRef.current) return;
    const trimmed = searchInput.trim();
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (trimmed.length < 3) {
      setIsDebouncing(false);
      return;
    }

    setIsDebouncing(true);
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      userTypingRef.current = false;
      setIsDebouncing(false);
      void runLocationQuery(trimmed);
    }, 550);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [searchInput, runLocationQuery]);

  const handleLocationSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    userTypingRef.current = false;
    setIsDebouncing(false);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    void runLocationQuery(searchInput);
  };

  const handleSearchCurrentMapBounds = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const b = map.getBounds();
    const center = b.getCenter();
    executeSearch({
      lat: center.lat,
      lon: center.lng,
      bbox: [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()],
      label: t('Aktuální výřez mapy', 'Current map view'),
      referenceCoords: activeRouteCoords || undefined,
      preferBbox: true,
      fitBounds: false,
    });
  };

  const handleSelectRouteOrigin = (key: string) => {
    userTypingRef.current = false;
    setSelectedRouteKey(key);
    setGeocodeCandidates([]);
    if (!key) {
      setActiveRouteCoords(null);
      return;
    }
    const found = routesWithCoords.find((r) => r.key === key);
    if (!found) return;
    setActiveRouteCoords(found.coords);
    const { centerLat, centerLon, bbox } = computeCenterAndBbox(found.coords);
    setSearchInput(found.label);
    executeSearch({
      lat: centerLat,
      lon: centerLon,
      bbox,
      label: `${t('Okolí trasy:', 'Along route:')} ${found.label.split(' (')[0]}`,
      referenceCoords: found.coords,
      fitBounds: true,
    });
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      onNotify?.(
        t('Prohlížeč nepodporuje zjištění polohy.', 'Your browser does not support geolocation.'),
        'warning'
      );
      return;
    }
    userTypingRef.current = false;
    setIsLoading(true);
    setErrorMsg(null);
    setCancelledMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSelectedRouteKey('');
        setActiveRouteCoords(null);
        setGeocodeCandidates([]);
        setSearchInput(t('Moje aktuální poloha', 'My current location'));
        executeSearch({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          radiusKm: 10,
          label: t('Moje poloha', 'My location'),
          fitBounds: true,
        });
      },
      () => {
        setIsLoading(false);
        onNotify?.(
          t('Nepodařilo se získat aktuální polohu GPS.', 'Failed to retrieve your current GPS location.'),
          'warning'
        );
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const toggleAccCategory = (cat: AccommodationCategory) => {
    setSelectedAccCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const toggleGastroCategory = (cat: GastroCategory) => {
    setSelectedGastroCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const toggleParkingCategory = (cat: ParkingCategory) => {
    setSelectedParkingCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const areaBookingUrl = useMemo(
    () =>
      buildBookingOneNightDogUrl({
        cityOrArea:
          areaLabel.startsWith('Okolí trasy:') || areaLabel.startsWith('Along route:')
            ? areaLabel.replace(/^(Okolí trasy:|Along route:)/, '').trim()
            : areaLabel === 'Aktuální výřez mapy' ||
                areaLabel === 'Current map view' ||
                areaLabel === 'Moje poloha' ||
                areaLabel === 'My location' ||
                areaLabel === 'Celá ČR' ||
                areaLabel === 'All Czechia'
              ? undefined
              : areaLabel,
        lat: searchCenter.lat,
        lon: searchCenter.lon,
        checkinIso: checkinDate,
        adults,
        withDog,
      }),
    [areaLabel, searchCenter, checkinDate, adults, withDog]
  );

  const canResetSearch =
    hasSearched ||
    Boolean(searchInput.trim()) ||
    Boolean(selectedRouteKey) ||
    Boolean(textFilter.trim()) ||
    selectedAccCategories.length > 0 ||
    selectedGastroCategories.length > 0 ||
    selectedParkingCategories.length > 0;

  const subSectionLoadingLabel =
    activeSubSection === 'accommodation'
      ? t('ubytování', 'accommodation')
      : activeSubSection === 'gastro'
        ? t('restaurace a občerstvení', 'food & drink')
        : t('parkoviště a odstavné plochy', 'parking areas');

  return (
    <div className="flex flex-col md:flex-row w-full h-full md:h-[calc(100vh-64px)] bg-stone-50 overflow-hidden">
      {/* Mobile List / Map Switcher */}
      <div className="md:hidden flex items-center justify-between px-3 py-2 bg-white border-b border-stone-200 shrink-0">
        <div className="text-xs font-semibold text-stone-700 truncate pr-2">
          {hasSearched ? (
            <>
              {areaLabel} · <span className="tabular-nums">{activeTotalCount}</span> {t('míst', 'places')}
            </>
          ) : (
            areaLabel
          )}
        </div>
        <div className="inline-flex bg-stone-100 p-0.5 rounded-lg border border-stone-200 shrink-0">
          <button
            type="button"
            onClick={() => setMobileView('list')}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              mobileView === 'list' ? 'bg-white text-emerald-700 shadow-xs' : 'text-stone-600'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>{t('Seznam', 'List')}</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileView('map')}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              mobileView === 'map' ? 'bg-white text-emerald-700 shadow-xs' : 'text-stone-600'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            <span>{t('Mapa', 'Map')}</span>
          </button>
        </div>
      </div>

      {/* LEFT SIDEBAR: 3 Subsections + Search + Filters + Results */}
      <aside
        className={`${
          mobileView === 'list' ? 'flex' : 'hidden md:flex'
        } flex-col w-full md:w-[420px] lg:w-[445px] h-full bg-white border-r border-stone-200 shrink-0 overflow-hidden`}
      >
        {/* Top Search & Subsection Switcher */}
        <div className="p-3.5 border-b border-stone-200 space-y-2.5 shrink-0 bg-white">
          {/* 3 Subsections Switcher: 1) Ubytování, 2) Jídlo a pití, 3) Parkování */}
          <div className="grid grid-cols-3 gap-1 bg-stone-100 p-1 rounded-xl border border-stone-200">
            <button
              type="button"
              onClick={() => handleSwitchSubSection('accommodation')}
              className={`py-1.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeSubSection === 'accommodation'
                  ? 'bg-white text-emerald-700 shadow-xs border border-stone-200/80'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <BedDouble className="w-3.5 h-3.5 shrink-0" />
              <span>{t('Ubytování', 'Stays')}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchSubSection('gastro')}
              className={`py-1.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeSubSection === 'gastro'
                  ? 'bg-white text-orange-700 shadow-xs border border-stone-200/80'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Utensils className="w-3.5 h-3.5 shrink-0" />
              <span>{t('Jídlo a pití', 'Food & Drink')}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchSubSection('parking')}
              className={`py-1.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeSubSection === 'parking'
                  ? 'bg-white text-blue-700 shadow-xs border border-stone-200/80'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Car className="w-3.5 h-3.5 shrink-0" />
              <span>{t('Parkování', 'Parking')}</span>
            </button>
          </div>

          {/* Subsection Header Title & GPS Button */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {activeSubSection === 'accommodation' && (
                <>
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                    <BedDouble className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-sm font-bold text-stone-900 leading-tight truncate">
                      {withDog
                        ? t('Turistické ubytování se psem', 'Dog-friendly trail stays')
                        : t('Turistické ubytování', 'Trail accommodation')}
                    </h1>
                    <p className="text-[11px] text-stone-500 truncate">
                      {t(
                        'Na 1 noc · chaty, penziony, ubytovny i kempy s chatkami',
                        '1-night stays · huts, guesthouses, hostels & cabins'
                      )}
                    </p>
                  </div>
                </>
              )}

              {activeSubSection === 'gastro' && (
                <>
                  <div className="w-8 h-8 rounded-lg bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-700 shrink-0">
                    <Utensils className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-sm font-bold text-stone-900 leading-tight truncate">
                      {t('Restaurace, hospody a občerstvení', 'Restaurants, pubs & trail stops')}
                    </h1>
                    <p className="text-[11px] text-stone-500 truncate">
                      {t(
                        'Kde se najíst a napít · hospody, zahrádky, bufety, kavárny a bary',
                        'Where to eat & drink · pubs, patios, kiosks, cafés & bars'
                      )}
                    </p>
                  </div>
                </>
              )}

              {activeSubSection === 'parking' && (
                <>
                  <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 shrink-0">
                    <Car className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-sm font-bold text-stone-900 leading-tight truncate">
                      {t('Parkoviště a odstavné plochy', 'Parking lots & trailhead stops')}
                    </h1>
                    <p className="text-[11px] text-stone-500 truncate">
                      {t(
                        'Veřejná parkoviště, odstavná stání u silnice i parkovací domy',
                        'Public lots, roadside lay-bys & multi-storey garages'
                      )}
                    </p>
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {canResetSearch && (
                <button
                  type="button"
                  onClick={handleResetSearch}
                  title={t('Resetovat vyhledávání a zobrazit celou ČR', 'Reset search and show full map')}
                  className="px-2 py-1.5 rounded-lg border border-stone-200 text-stone-600 hover:text-rose-700 hover:bg-rose-50 hover:border-rose-200 transition-colors cursor-pointer inline-flex items-center gap-1 text-[11px] font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t('Reset', 'Reset')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleUseMyLocation}
                title={t('Najít v mém okolí', 'Search near my location')}
                className="p-2 rounded-lg border border-stone-200 text-stone-600 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer shrink-0"
              >
                <Navigation className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search Location Form with Debounce, Clear & Abort Controls */}
          <form onSubmit={handleLocationSearchSubmit} className="flex gap-1.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => {
                  userTypingRef.current = true;
                  setSearchInput(e.target.value);
                }}
                placeholder={t(
                  'Pohoří, vrchol nebo obec (např. Krkonoše)...',
                  'Mountain range, peak, or town (e.g. Krkonoše)...'
                )}
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 text-stone-900"
              />
              {isDebouncing && !isLoading ? (
                <span
                  title={t('Automatické vyhledání za okamžik…', 'Auto-searching in a moment…')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex"
                >
                  <Loader2 className="w-3.5 h-3.5 text-emerald-600 animate-spin" />
                </span>
              ) : (
                searchInput && (
                  <button
                    type="button"
                    onClick={() => {
                      userTypingRef.current = false;
                      setSearchInput('');
                      setGeocodeCandidates([]);
                    }}
                    title={t('Vymazat zadaný text', 'Clear search text')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-stone-400 hover:text-stone-700 rounded cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )
              )}
            </div>
            {isLoading ? (
              <button
                type="button"
                onClick={() => cancelActiveSearch('user')}
                className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
                title={t('Zastavit probíhající vyhledávání', 'Stop ongoing search')}
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
                <span>{t('Zastavit', 'Stop')}</span>
              </button>
            ) : (
              <button
                type="submit"
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t('Hledat', 'Search')}
              </button>
            )}
          </form>

          {/* Alternative geocode suggestions */}
          {geocodeCandidates.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
              <span>{t('Jiné shody:', 'Other matches:')}</span>
              {geocodeCandidates.map((cand, idx) => (
                <button
                  key={`${cand.name}-${idx}`}
                  type="button"
                  onClick={() => {
                    userTypingRef.current = false;
                    setGeocodeCandidates([]);
                    setSearchInput(cand.name);
                    executeSearch({
                      lat: cand.lat,
                      lon: cand.lon,
                      radiusKm: 11,
                      bbox: cand.bbox,
                      label: cand.name,
                      fitBounds: true,
                    });
                  }}
                  className="text-emerald-700 hover:underline cursor-pointer"
                >
                  {cand.name}
                  {cand.label ? ` (${cand.label.split('·')[0].trim()})` : ''}
                </button>
              ))}
            </div>
          )}

          {/* Search Around Saved Hike or Planned Route */}
          {routesWithCoords.length > 0 && (
            <div className="flex items-center gap-2">
              <Route className="w-3.5 h-3.5 text-stone-400 shrink-0" />
              <select
                value={selectedRouteKey}
                onChange={(e) => handleSelectRouteOrigin(e.target.value)}
                className="flex-1 text-xs bg-stone-50 border border-stone-200 rounded-lg px-2.5 py-1.5 text-stone-700 focus:outline-none focus:border-emerald-500"
              >
                <option value="">
                  {t('Hledat okolo uložené trasy ze Zápisníku…', 'Search along a saved journal route…')}
                </option>
                {routesWithCoords.map((item) => (
                  <option key={item.key} value={item.key}>
                    [{item.group}] {item.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* =============================================================== */}
          {/* SUBSECTION 1 CONTROLS: UBYTOVÁNÍ (1 Night + Dog + Categories)   */}
          {/* =============================================================== */}
          {activeSubSection === 'accommodation' && (
            <>
              <div className="bg-stone-50 border border-stone-200 rounded-xl p-2.5 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 flex items-center gap-1 mb-1">
                      <Calendar className="w-3 h-3 text-emerald-600" />
                      <span>{t('Příjezd (1 noc)', 'Check-in (1 night)')}</span>
                    </label>
                    <input
                      type="date"
                      value={checkinDate}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setCheckinDate(e.target.value || getTomorrowIso())}
                      className="w-full text-xs bg-white border border-stone-200 rounded-lg px-2 py-1 text-stone-800 tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 flex items-center gap-1 mb-1">
                      <Users className="w-3 h-3 text-emerald-600" />
                      <span>{t('Hosté · pes (volitelně)', 'Guests · dog (optional)')}</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={adults}
                        onChange={(e) => setAdults(Number(e.target.value))}
                        className="flex-1 text-xs bg-white border border-stone-200 rounded-lg px-2 py-1 text-stone-800 tabular-nums"
                      >
                        {[1, 2, 3, 4, 5, 6].map((n) => (
                          <option key={n} value={n}>
                            {isEn
                              ? `${n} ${n === 1 ? 'guest' : 'guests'}`
                              : `${n} ${n === 1 ? 'osoba' : n < 5 ? 'osoby' : 'osob'}`}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setWithDog((prev) => !prev)}
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                          withDog
                            ? 'text-emerald-700 bg-emerald-50 border-emerald-300 shadow-2xs'
                            : 'text-stone-500 bg-white border-stone-200 hover:bg-stone-100 hover:text-stone-700'
                        }`}
                        title={
                          withDog
                            ? t('Pes zapnut – kliknutím vypnete požadavek na psa', 'Dog enabled – click to turn off dog filter')
                            : t('Bez psa – kliknutím zapnete ubytování se psem', 'No dog – click to enable dog-friendly stays')
                        }
                      >
                        <Dog className="w-3.5 h-3.5" />
                        <span>{withDog ? t('Se psem', 'With dog') : t('Bez psa', 'No dog')}</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-stone-600 pt-0.5 tabular-nums">
                  <span className="inline-flex items-center gap-1 font-medium text-stone-700">
                    <Moon className="w-3 h-3 text-emerald-600" />
                    {formatDateLocale(checkinDate, isEn)} → {formatDateLocale(checkoutDate, isEn)} ({t('1 noc', '1 night')})
                  </span>
                  <a
                    href={areaBookingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-emerald-700 hover:text-emerald-800 font-semibold inline-flex items-center gap-1 hover:underline"
                  >
                    <span>
                      {withDog
                        ? t('Volné na Booking (+ pes)', 'Available on Booking (+ dog)')
                        : t('Volné na Booking', 'Available on Booking')}
                    </span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              <div className="space-y-2">
                {withDog && (
                  <div className="grid grid-cols-3 gap-1 bg-stone-100 p-0.5 rounded-lg border border-stone-200">
                    <button
                      type="button"
                      onClick={() => setPetFilterMode('no_bans')}
                      className={`py-1 px-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                        petFilterMode === 'no_bans'
                          ? 'bg-white text-emerald-700 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      {t('Bez zákazu psů', 'No dog bans')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPetFilterMode('confirmed_only')}
                      className={`py-1 px-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                        petFilterMode === 'confirmed_only'
                          ? 'bg-white text-emerald-700 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      {t('Jen potvrzené OSM', 'OSM confirmed only')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPetFilterMode('all')}
                      className={`py-1 px-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                        petFilterMode === 'all'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      {t('Vše v oblasti', 'All in area')}
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <select
                    value={oneNightFilterMode}
                    onChange={(e) => setOneNightFilterMode(e.target.value as OneNightFilterMode)}
                    className="flex-1 text-[11px] px-2 py-1 bg-stone-50 border border-stone-200 rounded-md text-stone-700 font-medium focus:outline-none focus:border-emerald-500"
                  >
                    <option value="rooms_only">
                      {t('1 noc: jen pokoje, boudy a chatky', '1 night: rooms, huts & cabins only')}
                    </option>
                    <option value="strict_rooms">
                      {t('1 noc: jen hotely, ubytovny a boudy', '1 night: hotels, hostels & huts only')}
                    </option>
                    <option value="include_rentals">
                      {t('Vše vč. chalup a apartmánů', 'All incl. cottages & apartments')}
                    </option>
                  </select>
                  <input
                    type="text"
                    value={textFilter}
                    onChange={(e) => setTextFilter(e.target.value)}
                    placeholder={t('Filtr názvu…', 'Filter name…')}
                    className="w-24 text-[11px] px-2 py-1 bg-stone-50 border border-stone-200 rounded-md focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedAccCategories([])}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer tabular-nums ${
                    selectedAccCategories.length === 0
                      ? 'bg-stone-900 text-white border-stone-900'
                      : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                  }`}
                >
                  {t('Vše', 'All')} ({baseEligibleAccPlaces.length})
                </button>
                {ACCOMMODATION_CATEGORIES.map((cat) => {
                  const count = accCategoryCounts[cat.id] || 0;
                  if (count === 0 && !selectedAccCategories.includes(cat.id)) return null;
                  const isSelected = selectedAccCategories.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleAccCategory(cat.id)}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors inline-flex items-center gap-1.5 cursor-pointer tabular-nums ${
                        isSelected
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: isSelected ? '#ffffff' : cat.color }}
                      />
                      <span>{getCategoryShortLabel(cat, lang)}</span>
                      <span className={isSelected ? 'text-emerald-100' : 'text-stone-400'}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* =============================================================== */}
          {/* SUBSECTION 2 CONTROLS: JÍDLO A PITÍ (Restaurace, hospody, bary) */}
          {/* =============================================================== */}
          {activeSubSection === 'gastro' && (
            <>
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1 bg-stone-100 p-0.5 rounded-lg border border-stone-200">
                  <button
                    type="button"
                    onClick={() => setGastroExtraFilter('all')}
                    className={`py-1 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                      gastroExtraFilter === 'all'
                        ? 'bg-white text-orange-700 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {t('Všechny podniky', 'All venues')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setGastroExtraFilter('outdoor_only')}
                    className={`py-1 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer truncate inline-flex items-center justify-center gap-1 ${
                      gastroExtraFilter === 'outdoor_only'
                        ? 'bg-white text-orange-700 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <Sun className="w-3 h-3" />
                    <span>{t('Jen se zahrádkou', 'Outdoor patio only')}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <select
                    value={gastroPetFilterMode}
                    onChange={(e) => setGastroPetFilterMode(e.target.value as PetFilterMode)}
                    className="flex-1 text-[11px] px-2 py-1 bg-stone-50 border border-stone-200 rounded-md text-stone-700 font-medium focus:outline-none focus:border-orange-500"
                  >
                    <option value="no_bans">
                      {t('Pes: bez zákazu psů v OSM', 'Dog: no dog bans in OSM')}
                    </option>
                    <option value="confirmed_only">
                      {t('Pes: jen výslovně potvrzený vstup', 'Dog: explicitly confirmed only')}
                    </option>
                    <option value="all">{t('Všechny podniky v oblasti', 'All venues in area')}</option>
                  </select>
                  <input
                    type="text"
                    value={textFilter}
                    onChange={(e) => setTextFilter(e.target.value)}
                    placeholder={t('Filtr názvu…', 'Filter name…')}
                    className="w-28 text-[11px] px-2 py-1 bg-stone-50 border border-stone-200 rounded-md focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedGastroCategories([])}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer tabular-nums ${
                    selectedGastroCategories.length === 0
                      ? 'bg-stone-900 text-white border-stone-900'
                      : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                  }`}
                >
                  {t('Vše', 'All')} ({baseEligibleGastroPlaces.length})
                </button>
                {GASTRO_CATEGORIES.map((cat) => {
                  const count = gastroCategoryCounts[cat.id] || 0;
                  if (count === 0 && !selectedGastroCategories.includes(cat.id)) return null;
                  const isSelected = selectedGastroCategories.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleGastroCategory(cat.id)}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors inline-flex items-center gap-1.5 cursor-pointer tabular-nums ${
                        isSelected
                          ? 'bg-orange-600 text-white border-orange-600'
                          : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: isSelected ? '#ffffff' : cat.color }}
                      />
                      <span>{getCategoryShortLabel(cat, lang)}</span>
                      <span className={isSelected ? 'text-orange-100' : 'text-stone-400'}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* =============================================================== */}
          {/* SUBSECTION 3 CONTROLS: PARKOVÁNÍ (Parkoviště a odstavné plochy) */}
          {/* =============================================================== */}
          {activeSubSection === 'parking' && (
            <>
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1 bg-stone-100 p-0.5 rounded-lg border border-stone-200">
                  <button
                    type="button"
                    onClick={() => setParkingFeeFilter('all')}
                    className={`py-1 px-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                      parkingFeeFilter === 'all'
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {t('Všechna stání', 'All lots')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setParkingFeeFilter('no_paid')}
                    className={`py-1 px-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                      parkingFeeFilter === 'no_paid'
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                    title={t('Skryje placená parkoviště', 'Hides paid parking lots')}
                  >
                    {t('Zdarma / bez popl.', 'Free / no fee')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setParkingFeeFilter('free_only')}
                    className={`py-1 px-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                      parkingFeeFilter === 'free_only'
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                    title={t(
                      'Pouze místa s výslovně potvrzeným parkováním zdarma (fee=no)',
                      'Only spots with confirmed free parking (fee=no)'
                    )}
                  >
                    {t('Jen potvrzeně zdarma', 'Confirmed free')}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <select
                    value={parkingAccessFilter}
                    onChange={(e) => setParkingAccessFilter(e.target.value as ParkingAccessFilterMode)}
                    className="flex-1 text-[11px] px-2 py-1 bg-stone-50 border border-stone-200 rounded-md text-stone-700 font-medium focus:outline-none focus:border-blue-500"
                  >
                    <option value="all">
                      {t('Přístup: veřejná + pro návštěvníky', 'Access: public + visitors')}
                    </option>
                    <option value="public_only">
                      {t('Přístup: pouze plně veřejná parkoviště', 'Access: fully public lots only')}
                    </option>
                  </select>
                  <input
                    type="text"
                    value={textFilter}
                    onChange={(e) => setTextFilter(e.target.value)}
                    placeholder={t('Filtr názvu…', 'Filter name…')}
                    className="w-28 text-[11px] px-2 py-1 bg-stone-50 border border-stone-200 rounded-md focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedParkingCategories([])}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer tabular-nums ${
                    selectedParkingCategories.length === 0
                      ? 'bg-stone-900 text-white border-stone-900'
                      : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                  }`}
                >
                  {t('Vše', 'All')} ({baseEligibleParkingPlaces.length})
                </button>
                {PARKING_CATEGORIES.map((cat) => {
                  const count = parkingCategoryCounts[cat.id] || 0;
                  if (count === 0 && !selectedParkingCategories.includes(cat.id)) return null;
                  const isSelected = selectedParkingCategories.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleParkingCategory(cat.id)}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors inline-flex items-center gap-1.5 cursor-pointer tabular-nums ${
                        isSelected
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: isSelected ? '#ffffff' : cat.color }}
                      />
                      <span>{getCategoryShortLabel(cat, lang)}</span>
                      <span className={isSelected ? 'text-blue-100' : 'text-stone-400'}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Summary Strip */}
        <div className="px-3.5 py-2 bg-stone-50 border-b border-stone-200 flex items-center justify-between gap-2 text-[11px] text-stone-600 shrink-0 tabular-nums">
          {hasSearched ? (
            <>
              <div className="flex items-center gap-2 truncate">
                {activeSubSection === 'accommodation' ? (
                  <>
                    <span>
                      {t('Nalezeno', 'Found')}{' '}
                      <strong className="text-stone-900">{filteredAccPlaces.length}</strong>{' '}
                      {t('ubytování', 'stays')}
                    </span>
                    {withDog && (
                      <span className="text-emerald-700 font-medium truncate">
                        · {confirmedAccPetCount} {t('potvrzeno se psem', 'dog-friendly confirmed')}
                      </span>
                    )}
                  </>
                ) : activeSubSection === 'gastro' ? (
                  <>
                    <span>
                      {t('Nalezeno', 'Found')}{' '}
                      <strong className="text-stone-900">{filteredGastroPlaces.length}</strong>{' '}
                      {t('podniků', 'venues')}
                    </span>
                    <span className="text-orange-700 font-medium truncate">
                      · {outdoorGastroCount} {t('se zahrádkou', 'with patio')}
                    </span>
                  </>
                ) : (
                  <>
                    <span>
                      {t('Nalezeno', 'Found')}{' '}
                      <strong className="text-stone-900">{filteredParkingPlaces.length}</strong>{' '}
                      {t('parkovišť', 'parking spots')}
                    </span>
                    <span className="text-blue-700 font-medium truncate">
                      · {freeParkingCount} {t('zdarma', 'free')}
                    </span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={handleResetSearch}
                className="text-stone-500 hover:text-rose-700 font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                title={t('Resetovat vyhledávání a zobrazit celou ČR', 'Reset search and show full map')}
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t('Resetovat', 'Reset')}</span>
              </button>
            </>
          ) : (
            <span>
              {t(
                'Zadejte lokalitu, trasu nebo vyhledejte výřez mapy',
                'Enter a location, choose a route, or search the map area'
              )}
            </span>
          )}
        </div>

        {/* Scrollable Results List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {isLoading && (
            <div className="space-y-2.5">
              <div
                className={`p-3 rounded-xl border text-xs space-y-2 ${
                  loadingSeconds >= 3
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold">
                    <Loader2
                      className={`w-4 h-4 animate-spin shrink-0 ${
                        loadingSeconds >= 3 ? 'text-amber-600' : 'text-emerald-600'
                      }`}
                    />
                    <span className="tabular-nums">
                      {t('Vyhledávám', 'Searching')} {subSectionLoadingLabel} ({loadingSeconds} s)…
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => cancelActiveSearch('user')}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <StopCircle className="w-3.5 h-3.5" />
                    <span>{t('Zastavit', 'Stop')}</span>
                  </button>
                </div>
                {loadingSeconds >= 3 && (
                  <p className="text-[11px] text-amber-800 leading-snug">
                    {t(
                      'Dotaz do mapových serverů trvá déle než obvykle. Můžete vyhledávání ručně zastavit a zkusit menší oblast.',
                      'Map server query is taking longer than usual. You can stop the search manually and try a smaller area.'
                    )}
                  </p>
                )}
              </div>

              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl border border-stone-200 bg-white animate-pulse space-y-2"
                >
                  <div className="h-3.5 bg-stone-200 rounded w-2/3" />
                  <div className="h-2.5 bg-stone-100 rounded w-1/2" />
                  <div className="h-2.5 bg-stone-100 rounded w-5/6" />
                </div>
              ))}
            </div>
          )}

          {!isLoading && cancelledMsg && (
            <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900 space-y-2">
              <div className="flex items-start gap-2">
                <StopCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{cancelledMsg}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  executeSearch({
                    lat: searchCenter.lat,
                    lon: searchCenter.lon,
                    radiusKm: 11,
                    label: areaLabel,
                    referenceCoords: activeRouteCoords || undefined,
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-800 font-semibold hover:bg-amber-100 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t('Spustit hledání znovu', 'Search again')}</span>
              </button>
            </div>
          )}

          {!isLoading && warningMsg && !errorMsg && (
            <div className="px-3 py-2 rounded-lg border border-amber-200 bg-amber-50 text-[11px] text-amber-800 flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <span>{warningMsg}</span>
            </div>
          )}

          {!isLoading && errorMsg && (
            <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-800 space-y-2.5">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  executeSearch({
                    lat: searchCenter.lat,
                    lon: searchCenter.lon,
                    radiusKm: 11,
                    label: areaLabel,
                    referenceCoords: activeRouteCoords || undefined,
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-700 font-semibold hover:bg-rose-100 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t('Zkusit znovu', 'Try again')}</span>
              </button>
            </div>
          )}

          {/* Initial Empty State before any search */}
          {!isLoading && !errorMsg && !cancelledMsg && !hasSearched && (
            <div className="p-5 rounded-xl border border-stone-200 bg-stone-50 text-center space-y-2.5">
              {activeSubSection === 'accommodation' && (
                <>
                  <BedDouble className="w-7 h-7 text-emerald-600 mx-auto" />
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-stone-800">
                      {t('Vyhledejte ubytování se psem na 1 noc', 'Find 1-night dog-friendly stays')}
                    </p>
                    <p className="text-[11px] text-stone-500 leading-relaxed">
                      {t(
                        'Napište název pohoří, vrcholu nebo obce výše, vyberte uloženou trasu ze Zápisníku nebo přibližte mapu ČR a klikněte na „Hledat v zobrazené oblasti“.',
                        'Type a mountain range, peak, or town above, pick a saved route from your Journal, or zoom the map and click "Search visible area".'
                      )}
                    </p>
                  </div>
                </>
              )}

              {activeSubSection === 'gastro' && (
                <>
                  <Utensils className="w-7 h-7 text-orange-600 mx-auto" />
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-stone-800">
                      {t(
                        'Vyhledejte restaurace, hospody, lesní bary a občerstvení',
                        'Find restaurants, pubs, forest bars & refreshments'
                      )}
                    </p>
                    <p className="text-[11px] text-stone-500 leading-relaxed">
                      {t(
                        'Zadejte lokalitu, vyberte plánovanou či absolvovanou trasu nebo posuňte mapu a klikněte na „Hledat v zobrazené oblasti“.',
                        'Enter a location, choose a planned or completed route, or pan the map and click "Search visible area".'
                      )}
                    </p>
                  </div>
                </>
              )}

              {activeSubSection === 'parking' && (
                <>
                  <Car className="w-7 h-7 text-blue-600 mx-auto" />
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-stone-800">
                      {t('Vyhledejte parkoviště a plochy k zaparkování', 'Find trailhead parking & lots')}
                    </p>
                    <p className="text-[11px] text-stone-500 leading-relaxed">
                      {t(
                        'Zadejte výchozí obec či vrchol, vyberte trasu ze Zápisníku nebo přibližte mapu do místa nástupu na túru.',
                        'Enter a starting town or peak, pick a route from your Journal, or zoom the map to your trailhead.'
                      )}
                    </p>
                  </div>
                </>
              )}
            </div>
          )}

          {/* No Results After Search */}
          {!isLoading &&
            !errorMsg &&
            !cancelledMsg &&
            hasSearched &&
            activeTotalCount === 0 && (
              <div className="p-5 rounded-xl border border-stone-200 bg-stone-50 text-center space-y-3">
                <Mountain className="w-7 h-7 text-stone-400 mx-auto" />
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-stone-800">
                    {t('V tomto výběru nebyla nalezena žádná místa', 'No places found in this selection')}
                  </p>
                  <p className="text-[11px] text-stone-500 leading-relaxed">
                    {t(
                      'Zkuste oddálit mapu, vybrat jiný region nebo zrušit aktivní filtry kategorií.',
                      'Try zooming out, choosing a different region, or clearing active category filters.'
                    )}
                  </p>
                </div>
              </div>
            )}

          {/* =============================================================== */}
          {/* LIST 1: ACCOMMODATION CARDS                                     */}
          {/* =============================================================== */}
          {!isLoading &&
            !errorMsg &&
            activeSubSection === 'accommodation' &&
            filteredAccPlaces.map((place) => {
              const meta = CATEGORY_META_MAP[place.category];
              const isSelected = place.id === selectedPlaceId;
              const bookingUrl = buildBookingOneNightDogUrl({
                placeName: place.name,
                cityOrArea: place.city,
                lat: place.lat,
                lon: place.lon,
                checkinIso: checkinDate,
                adults,
                withDog,
              });

              return (
                <div
                  key={place.id}
                  ref={(el) => {
                    itemRefs.current[place.id] = el;
                  }}
                  onClick={() => handleSelectCoordinates(place.id, place.lat, place.lon)}
                  className={`p-3 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50/50 border-emerald-500'
                      : 'bg-white border-stone-200 hover:border-stone-300 hover:bg-stone-50/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: meta.color }}
                        />
                        <h3 className="text-xs font-bold text-stone-900 truncate">
                          {place.name}
                        </h3>
                      </div>

                      <p className="text-[11px] text-stone-500 mt-0.5 tabular-nums truncate">
                        {getCategoryShortLabel(meta, lang)}
                        {' · '}
                        {place.distanceKm.toFixed(1)} km
                        {place.city ? ` · ${place.city}` : ''}
                        {place.elevationM ? ` · ${place.elevationM} ${t('m n.m.', 'm')}` : ''}
                        {place.capacity ? ` · ${place.capacity}` : ''}
                      </p>
                    </div>

                    {place.phone && (
                      <a
                        href={`tel:${place.phone}`}
                        onClick={(e) => e.stopPropagation()}
                        title={`${t('Zavolat', 'Call')} ${place.phone}`}
                        className="p-1.5 rounded-lg border border-stone-200 text-stone-600 hover:text-emerald-700 hover:border-emerald-300 bg-white shrink-0"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        place.petPolicy === 'confirmed'
                          ? 'text-emerald-700'
                          : place.petPolicy === 'excluded'
                            ? 'text-rose-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {place.petPolicy === 'confirmed' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : place.petPolicy === 'excluded' ? (
                        <Ban className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Dog className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {place.petPolicy === 'confirmed'
                          ? t('Se psem potvrzeno', 'Dog-friendly confirmed')
                          : place.petPolicy === 'excluded'
                            ? t('Bez psů (OSM)', 'No dogs (OSM)')
                            : t('Pes: ověřit', 'Dogs: verify')}
                      </span>
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 ${
                        place.oneNightPolicy === 'ideal'
                          ? 'text-stone-700'
                          : place.oneNightPolicy === 'rental_unverified'
                            ? 'text-amber-700 font-medium'
                            : place.oneNightPolicy === 'excluded'
                              ? 'text-rose-700'
                              : 'text-stone-600'
                      }`}
                    >
                      <Moon
                        className={`w-3 h-3 shrink-0 ${
                          place.oneNightPolicy === 'rental_unverified'
                            ? 'text-amber-500'
                            : 'text-stone-400'
                        }`}
                      />
                      <span>
                        {place.oneNightPolicy === 'ideal'
                          ? t('Pokoje běžně na 1 noc', '1-night rooms standard')
                          : place.oneNightPolicy === 'rental_unverified'
                            ? t('Pronájem objektu (často víkend/týden)', 'Whole-unit rental (often weekend/week)')
                            : place.oneNightPolicy === 'excluded'
                              ? t('Vícedenní minimum', 'Multi-night minimum')
                              : t('1 noc ověřit dle termínu', 'Verify 1-night availability')}
                      </span>
                    </span>
                  </div>

                  {isSelected && (
                    <div
                      className="mt-2.5 pt-2 border-t border-emerald-200/70 flex flex-wrap items-center gap-2 text-[11px]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <a
                        href={bookingUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1"
                      >
                        <span>
                          {withDog
                            ? t('Ověřit 1 noc + pes', 'Check 1 night + dog')
                            : t('Ověřit 1 noc', 'Check 1 night')}
                        </span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <a
                        href={buildOsmPlaceUrl(place)}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2 py-1 rounded-md bg-white border border-stone-200 text-stone-700 hover:bg-stone-100 font-medium inline-flex items-center gap-1"
                      >
                        <MapPin className="w-3 h-3 text-emerald-600" />
                        <span>OSM</span>
                      </a>
                      {place.website && (
                        <a
                          href={place.website}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2 py-1 rounded-md bg-white border border-stone-200 text-stone-700 hover:bg-stone-100 font-medium inline-flex items-center gap-1"
                        >
                          <Globe className="w-3 h-3" />
                          <span>{t('Web', 'Website')}</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setMobileView('map');
                          setTimeout(() => {
                            mapInstanceRef.current?.setView([place.lat, place.lon], 14);
                          }, 80);
                        }}
                        className="md:hidden px-2 py-1 rounded-md bg-white border border-stone-200 text-stone-700 font-medium inline-flex items-center gap-1"
                      >
                        <MapIcon className="w-3 h-3" />
                        <span>{t('Na mapě', 'On map')}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

          {/* =============================================================== */}
          {/* LIST 2: GASTRO (JÍDLO A PITÍ) CARDS                             */}
          {/* =============================================================== */}
          {!isLoading &&
            !errorMsg &&
            activeSubSection === 'gastro' &&
            filteredGastroPlaces.map((place) => {
              const meta = GASTRO_CATEGORY_META_MAP[place.category];
              const isSelected = place.id === selectedPlaceId;

              return (
                <div
                  key={place.id}
                  ref={(el) => {
                    itemRefs.current[place.id] = el;
                  }}
                  onClick={() => handleSelectCoordinates(place.id, place.lat, place.lon)}
                  className={`p-3 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-orange-50/50 border-orange-500'
                      : 'bg-white border-stone-200 hover:border-stone-300 hover:bg-stone-50/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: meta.color }}
                        />
                        <h3 className="text-xs font-bold text-stone-900 truncate">
                          {place.name}
                        </h3>
                      </div>

                      <p className="text-[11px] text-stone-500 mt-0.5 tabular-nums truncate">
                        {getCategoryShortLabel(meta, lang)}
                        {' · '}
                        {place.distanceKm.toFixed(1)} km
                        {place.city ? ` · ${place.city}` : ''}
                        {place.elevationM ? ` · ${place.elevationM} ${t('m n.m.', 'm')}` : ''}
                        {place.cuisine ? ` · ${place.cuisine}` : ''}
                      </p>
                    </div>

                    {place.phone && (
                      <a
                        href={`tel:${place.phone}`}
                        onClick={(e) => e.stopPropagation()}
                        title={`${t('Zavolat', 'Call')} ${place.phone}`}
                        className="p-1.5 rounded-lg border border-stone-200 text-stone-600 hover:text-orange-700 hover:border-orange-300 bg-white shrink-0"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                    {place.outdoorSeating && (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <Sun className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('Venkovní zahrádka', 'Outdoor patio')}</span>
                      </span>
                    )}

                    {place.brewery && (
                      <span className="inline-flex items-center gap-1 text-amber-800 font-medium">
                        <span>{t('Pivo', 'Beer')}: {place.brewery}</span>
                      </span>
                    )}

                    {place.petPolicy === 'confirmed' && (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <Dog className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('Pes povolen', 'Dog-friendly')}</span>
                      </span>
                    )}

                    {place.openingHours && (
                      <span className="inline-flex items-center gap-1 text-stone-600 truncate max-w-[220px]">
                        <Clock className="w-3 h-3 shrink-0 text-stone-400" />
                        <span className="truncate">{place.openingHours}</span>
                      </span>
                    )}
                  </div>

                  {isSelected && (
                    <div
                      className="mt-2.5 pt-2 border-t border-orange-200/70 flex flex-wrap items-center gap-2 text-[11px]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <a
                        href={buildGoogleNavigationUrl(place.lat, place.lon)}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 rounded-md bg-orange-600 hover:bg-orange-700 text-white font-semibold inline-flex items-center gap-1"
                      >
                        <Navigation className="w-3 h-3" />
                        <span>{t('Navigovat', 'Navigate')}</span>
                      </a>
                      {place.website && (
                        <a
                          href={place.website}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2 py-1 rounded-md bg-white border border-stone-200 text-stone-700 hover:bg-stone-100 font-medium inline-flex items-center gap-1"
                        >
                          <Globe className="w-3 h-3" />
                          <span>{t('Web', 'Website')}</span>
                        </a>
                      )}
                      <a
                        href={buildOsmPlaceUrl(place)}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2 py-1 rounded-md bg-white border border-stone-200 text-stone-700 hover:bg-stone-100 font-medium inline-flex items-center gap-1"
                      >
                        <MapPin className="w-3 h-3 text-orange-600" />
                        <span>OSM</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileView('map');
                          setTimeout(() => {
                            mapInstanceRef.current?.setView([place.lat, place.lon], 15);
                          }, 80);
                        }}
                        className="md:hidden px-2 py-1 rounded-md bg-white border border-stone-200 text-stone-700 font-medium inline-flex items-center gap-1"
                      >
                        <MapIcon className="w-3 h-3" />
                        <span>{t('Na mapě', 'On map')}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

          {/* =============================================================== */}
          {/* LIST 3: PARKING (PARKOVÁNÍ) CARDS                               */}
          {/* =============================================================== */}
          {!isLoading &&
            !errorMsg &&
            activeSubSection === 'parking' &&
            filteredParkingPlaces.map((place) => {
              const meta = PARKING_CATEGORY_META_MAP[place.category];
              const isSelected = place.id === selectedPlaceId;

              return (
                <div
                  key={place.id}
                  ref={(el) => {
                    itemRefs.current[place.id] = el;
                  }}
                  onClick={() => handleSelectCoordinates(place.id, place.lat, place.lon)}
                  className={`p-3 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50/50 border-blue-500'
                      : 'bg-white border-stone-200 hover:border-stone-300 hover:bg-stone-50/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-4 h-4 rounded text-[10px] font-extrabold text-white flex items-center justify-center shrink-0"
                          style={{ backgroundColor: meta.color }}
                        >
                          P
                        </span>
                        <h3 className="text-xs font-bold text-stone-900 truncate">
                          {place.name}
                        </h3>
                      </div>

                      <p className="text-[11px] text-stone-500 mt-0.5 tabular-nums truncate">
                        {getCategoryShortLabel(meta, lang)}
                        {' · '}
                        {place.distanceKm.toFixed(1)} km
                        {place.city ? ` · ${place.city}` : ''}
                        {place.elevationM ? ` · ${place.elevationM} ${t('m n.m.', 'm')}` : ''}
                        {place.capacity ? ` · ${place.capacity}` : ''}
                        {place.surfaceLabel ? ` · ${place.surfaceLabel}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        place.feePolicy === 'free'
                          ? 'text-emerald-700'
                          : place.feePolicy === 'paid'
                            ? 'text-amber-700'
                            : 'text-stone-600'
                      }`}
                    >
                      {place.feePolicy === 'free' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Coins className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {place.feePolicy === 'free'
                          ? t('Zdarma (OSM)', 'Free (OSM)')
                          : place.feePolicy === 'paid'
                            ? t('Placené stání', 'Paid parking')
                            : t('Poplatek neuveden', 'Fee not listed')}
                      </span>
                    </span>

                    <span className="inline-flex items-center gap-1 text-stone-600">
                      <span>
                        {place.accessPolicy === 'customers'
                          ? t('Pro návštěvníky / hosty', 'For visitors / guests')
                          : t('Veřejně přístupné', 'Public access')}
                      </span>
                    </span>
                  </div>

                  {isSelected && (
                    <div
                      className="mt-2.5 pt-2 border-t border-blue-200/70 flex flex-wrap items-center gap-2 text-[11px]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <a
                        href={buildGoogleNavigationUrl(place.lat, place.lon)}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center gap-1"
                      >
                        <Navigation className="w-3 h-3" />
                        <span>{t('Navigovat na parkoviště', 'Navigate to parking')}</span>
                      </a>
                      <a
                        href={buildOsmPlaceUrl(place)}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2 py-1 rounded-md bg-white border border-stone-200 text-stone-700 hover:bg-stone-100 font-medium inline-flex items-center gap-1"
                      >
                        <MapPin className="w-3 h-3 text-blue-600" />
                        <span>OSM</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileView('map');
                          setTimeout(() => {
                            mapInstanceRef.current?.setView([place.lat, place.lon], 15);
                          }, 80);
                        }}
                        className="md:hidden px-2 py-1 rounded-md bg-white border border-stone-200 text-stone-700 font-medium inline-flex items-center gap-1"
                      >
                        <MapIcon className="w-3 h-3" />
                        <span>{t('Na mapě', 'On map')}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      </aside>

      {/* RIGHT MAP WORKSPACE */}
      <main
        className={`${
          mobileView === 'map' ? 'block' : 'hidden md:block'
        } flex-1 relative h-full w-full`}
      >
        <div ref={mapContainerRef} className="w-full h-full" />

        {/* Map Settings Control (icon-only) + Center All Routes icon */}
        <MapSettingsControl
          className="top-3 left-3"
          onCenterAllRoutes={() => {
            const map = mapInstanceRef.current;
            if (!map) return;

            const allBounds = L.latLngBounds([]);
            if (activeRouteCoords && activeRouteCoords.length > 0) {
              activeRouteCoords.forEach((pt) => allBounds.extend([pt[0], pt[1]]));
            } else {
              routesWithCoords.forEach((r) => {
                r.coords.forEach((pt) => allBounds.extend([pt[0], pt[1]]));
              });
            }

            if (allBounds.isValid()) {
              map.fitBounds(allBounds, { padding: [40, 40], maxZoom: 14 });
            } else {
              map.setView([49.8, 15.5], 7);
            }
          }}
        />

        {/* Mobile Quick Return-to-List Button on Map */}
        <div className="md:hidden absolute top-3 right-3 z-[550]">
          <button
            type="button"
            onClick={() => setMobileView('list')}
            className="bg-emerald-600 hover:bg-emerald-700 text-white h-10 px-3.5 rounded-xl shadow-lg font-bold text-xs flex items-center gap-1.5 border border-emerald-500 active:scale-95 transition-all cursor-pointer"
          >
            <List className="w-4 h-4 shrink-0" />
            <span>
              {t('Seznam', 'List')} ({activeTotalCount})
            </span>
          </button>
        </div>

        {/* Map Top Center Floating Loading + Abort Bar or "Search This Area" Button */}
        {isLoading ? (
          <div className="absolute top-15 sm:top-3 left-1/2 -translate-x-1/2 z-[550] bg-white/95 backdrop-blur-xs border border-stone-200 rounded-full shadow-lg pl-3.5 pr-1.5 py-1.5 flex items-center gap-2.5 text-xs">
            <Loader2 className="w-4 h-4 text-emerald-600 animate-spin shrink-0" />
            <span className="font-semibold text-stone-800 tabular-nums whitespace-nowrap">
              {t('Hledám', 'Searching')} {subSectionLoadingLabel} ({loadingSeconds} s)…
            </span>
            <button
              type="button"
              onClick={() => cancelActiveSearch('user')}
              className="px-2.5 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <StopCircle className="w-3.5 h-3.5" />
              <span>{t('Zastavit', 'Stop')}</span>
            </button>
          </div>
        ) : (
          mapMoved && (
            <div className="absolute top-15 sm:top-3 left-1/2 -translate-x-1/2 z-[500]">
              <button
                type="button"
                onClick={handleSearchCurrentMapBounds}
                className="px-3.5 py-2 rounded-full bg-white hover:bg-stone-50 text-stone-900 border border-stone-300 shadow-lg text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 text-emerald-600" />
                <span>{t('Hledat v zobrazené oblasti', 'Search visible area')}</span>
              </button>
            </div>
          )
        )}

        {/* Compact Category Legend Top Right */}
        <div className="hidden lg:block absolute top-3 right-3 z-[450] bg-white/95 backdrop-blur-xs border border-stone-200 rounded-xl p-2.5 shadow-md text-[11px] space-y-1">
          {activeSubSection === 'accommodation' && (
            <>
              <div className="font-semibold text-stone-700 pb-0.5 border-b border-stone-100">
                {t('Typy ubytování', 'Accommodation types')}
              </div>
              {ACCOMMODATION_CATEGORIES.map((c) => (
                <div key={c.id} className="flex items-center gap-2 text-stone-600">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: c.color }}
                  />
                  <span>{getCategoryShortLabel(c, lang)}</span>
                </div>
              ))}
              <div className="pt-1 border-t border-stone-100 flex items-center gap-1.5 text-emerald-700 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 border border-white shrink-0" />
                <span>{t('Zelená tečka = pes potvrzen', 'Green dot = dog confirmed')}</span>
              </div>
            </>
          )}

          {activeSubSection === 'gastro' && (
            <>
              <div className="font-semibold text-stone-700 pb-0.5 border-b border-stone-100">
                {t('Jídlo a pití', 'Food & Drink')}
              </div>
              {GASTRO_CATEGORIES.map((c) => (
                <div key={c.id} className="flex items-center gap-2 text-stone-600">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: c.color }}
                  />
                  <span>{getCategoryShortLabel(c, lang)}</span>
                </div>
              ))}
              <div className="pt-1 border-t border-stone-100 flex items-center gap-1.5 text-emerald-700 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 border border-white shrink-0" />
                <span>{t('Zelená tečka = venkovní zahrádka', 'Green dot = outdoor patio')}</span>
              </div>
            </>
          )}

          {activeSubSection === 'parking' && (
            <>
              <div className="font-semibold text-stone-700 pb-0.5 border-b border-stone-100">
                {t('Typy parkovišť', 'Parking types')}
              </div>
              {PARKING_CATEGORIES.map((c) => (
                <div key={c.id} className="flex items-center gap-2 text-stone-600">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: c.color }}
                  />
                  <span>{getCategoryShortLabel(c, lang)}</span>
                </div>
              ))}
              <div className="pt-1 border-t border-stone-100 flex items-center gap-1.5 text-emerald-700 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 border border-white shrink-0" />
                <span>{t('Zelená tečka = parkování zdarma', 'Green dot = free parking')}</span>
              </div>
            </>
          )}
        </div>

        {/* ================================================================= */}
        {/* DETAIL DRAWER 1: SELECTED ACCOMMODATION                           */}
        {/* ================================================================= */}
        {selectedAccPlace && (
          <div className="absolute bottom-3 left-3 right-3 sm:left-auto sm:right-4 sm:w-[400px] max-h-[52vh] sm:max-h-[75vh] overflow-y-auto z-[550] bg-white border border-stone-200 rounded-2xl shadow-xl p-3.5 sm:p-4 space-y-2.5 sm:space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                  {getCategoryLabel(CATEGORY_META_MAP[selectedAccPlace.category], lang)}
                </div>
                <h2 className="text-sm font-bold text-stone-900 leading-snug">
                  {selectedAccPlace.name}
                </h2>
                <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
                  {[
                    selectedAccPlace.address || selectedAccPlace.city,
                    `${selectedAccPlace.distanceKm.toFixed(1)} km`,
                    selectedAccPlace.elevationM
                      ? `${selectedAccPlace.elevationM} ${t('m n.m.', 'm')}`
                      : null,
                    selectedAccPlace.capacity,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlaceId(null)}
                className="p-1 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100 cursor-pointer shrink-0"
                title={t('Zavřít detail', 'Close details')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-stone-50 border border-stone-200 rounded-xl p-2.5 space-y-1.5 text-xs">
              <div className="flex items-start gap-2">
                <Dog
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    selectedAccPlace.petPolicy === 'confirmed'
                      ? 'text-emerald-600'
                      : selectedAccPlace.petPolicy === 'excluded'
                        ? 'text-rose-600'
                        : 'text-amber-600'
                  }`}
                />
                <div className="text-stone-700">
                  <span className="font-semibold">{t('Ubytování se psem: ', 'Dog policy: ')}</span>
                  <span>{selectedAccPlace.petNote}</span>
                  {selectedAccPlace.petFee && (
                    <span className="text-stone-500">
                      {' '}
                      ({t('poplatek', 'fee')}: {selectedAccPlace.petFee})
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Moon
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    selectedAccPlace.oneNightPolicy === 'ideal'
                      ? 'text-emerald-600'
                      : selectedAccPlace.oneNightPolicy === 'excluded'
                        ? 'text-rose-600'
                        : 'text-amber-600'
                  }`}
                />
                <div className="text-stone-700">
                  <span className="font-semibold">{t('Pobyt na 1 noc: ', '1-night stay: ')}</span>
                  <span>{selectedAccPlace.oneNightNote}</span>
                </div>
              </div>

              {selectedAccPlace.openingHours && (
                <div className="flex items-start gap-2">
                  <Clock className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
                  <div className="text-stone-600 tabular-nums">{selectedAccPlace.openingHours}</div>
                </div>
              )}
            </div>

            {(selectedAccPlace.phone || selectedAccPlace.email || selectedAccPlace.website) && (
              <div className="flex flex-wrap items-center gap-3 text-xs text-stone-700">
                {selectedAccPlace.phone && (
                  <a
                    href={`tel:${selectedAccPlace.phone}`}
                    className="inline-flex items-center gap-1.5 text-emerald-700 hover:underline font-medium tabular-nums"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{selectedAccPlace.phone}</span>
                  </a>
                )}
                {selectedAccPlace.email && (
                  <a
                    href={`mailto:${selectedAccPlace.email}`}
                    className="inline-flex items-center gap-1.5 text-stone-700 hover:underline"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>{selectedAccPlace.email}</span>
                  </a>
                )}
                {selectedAccPlace.website && (
                  <a
                    href={selectedAccPlace.website}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-stone-700 hover:underline"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>{t('Oficiální web', 'Official website')}</span>
                  </a>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={buildBookingOneNightDogUrl({
                  placeName: selectedAccPlace.name,
                  cityOrArea: selectedAccPlace.city,
                  lat: selectedAccPlace.lat,
                  lon: selectedAccPlace.lon,
                  checkinIso: checkinDate,
                  adults,
                  withDog,
                })}
                target="_blank"
                rel="noreferrer"
                className="flex-1 min-w-[160px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <span>
                  {withDog
                    ? t('Booking (1 noc + pes)', 'Booking (1 night + dog)')
                    : t('Booking (1 noc)', 'Booking (1 night)')}
                </span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              <a
                href={buildOsmPlaceUrl(selectedAccPlace)}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Compass className="w-3.5 h-3.5 text-emerald-600" />
                <span>OpenStreetMap</span>
              </a>

              <a
                href={buildGoogleOneNightDogQueryUrl(selectedAccPlace, withDog)}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold inline-flex items-center gap-1.5"
                title={t('Vyhledat přímý kontakt', 'Search direct contact')}
              >
                <Search className="w-3.5 h-3.5 text-stone-600" />
                <span>{t('Kontakt', 'Contact')}</span>
              </a>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* DETAIL DRAWER 2: SELECTED GASTRO (JÍDLO A PITÍ)                   */}
        {/* ================================================================= */}
        {selectedGastroPlace && (
          <div className="absolute bottom-3 left-3 right-3 sm:left-auto sm:right-4 sm:w-[400px] max-h-[52vh] sm:max-h-[75vh] overflow-y-auto z-[550] bg-white border border-stone-200 rounded-2xl shadow-xl p-3.5 sm:p-4 space-y-2.5 sm:space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-orange-700">
                  {getCategoryLabel(GASTRO_CATEGORY_META_MAP[selectedGastroPlace.category], lang)}
                </div>
                <h2 className="text-sm font-bold text-stone-900 leading-snug">
                  {selectedGastroPlace.name}
                </h2>
                <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
                  {[
                    selectedGastroPlace.address || selectedGastroPlace.city,
                    `${selectedGastroPlace.distanceKm.toFixed(1)} km`,
                    selectedGastroPlace.elevationM
                      ? `${selectedGastroPlace.elevationM} ${t('m n.m.', 'm')}`
                      : null,
                    selectedGastroPlace.cuisine,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlaceId(null)}
                className="p-1 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100 cursor-pointer shrink-0"
                title={t('Zavřít detail', 'Close details')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-stone-50 border border-stone-200 rounded-xl p-2.5 space-y-1.5 text-xs">
              <div className="flex items-start gap-2">
                <Sun
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    selectedGastroPlace.outdoorSeating ? 'text-emerald-600' : 'text-stone-400'
                  }`}
                />
                <div className="text-stone-700">
                  <span className="font-semibold">{t('Posezení: ', 'Seating: ')}</span>
                  <span>
                    {selectedGastroPlace.outdoorSeating
                      ? t('K dispozici venkovní zahrádka / terasa (OSM)', 'Outdoor patio / terrace available (OSM)')
                      : t('Vnitřní posezení (zahrádka v OSM neuvedena)', 'Indoor seating (patio not listed in OSM)')}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Dog
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    selectedGastroPlace.petPolicy === 'confirmed'
                      ? 'text-emerald-600'
                      : selectedGastroPlace.petPolicy === 'excluded'
                        ? 'text-rose-600'
                        : 'text-amber-600'
                  }`}
                />
                <div className="text-stone-700">
                  <span className="font-semibold">{t('Vstup se psem: ', 'Dog policy: ')}</span>
                  <span>{selectedGastroPlace.petNote}</span>
                </div>
              </div>

              {selectedGastroPlace.openingHours && (
                <div className="flex items-start gap-2">
                  <Clock className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
                  <div className="text-stone-600 tabular-nums">
                    <span className="font-semibold text-stone-700">
                      {t('Otevírací doba: ', 'Opening hours: ')}
                    </span>
                    {selectedGastroPlace.openingHours}
                  </div>
                </div>
              )}
            </div>

            {(selectedGastroPlace.phone ||
              selectedGastroPlace.email ||
              selectedGastroPlace.website) && (
              <div className="flex flex-wrap items-center gap-3 text-xs text-stone-700">
                {selectedGastroPlace.phone && (
                  <a
                    href={`tel:${selectedGastroPlace.phone}`}
                    className="inline-flex items-center gap-1.5 text-orange-700 hover:underline font-medium tabular-nums"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{selectedGastroPlace.phone}</span>
                  </a>
                )}
                {selectedGastroPlace.email && (
                  <a
                    href={`mailto:${selectedGastroPlace.email}`}
                    className="inline-flex items-center gap-1.5 text-stone-700 hover:underline"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>{selectedGastroPlace.email}</span>
                  </a>
                )}
                {selectedGastroPlace.website && (
                  <a
                    href={selectedGastroPlace.website}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-stone-700 hover:underline"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>{t('Oficiální web', 'Official website')}</span>
                  </a>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={buildGoogleNavigationUrl(selectedGastroPlace.lat, selectedGastroPlace.lon)}
                target="_blank"
                rel="noreferrer"
                className="flex-1 min-w-[150px] px-3 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>{t('Navigovat', 'Navigate')}</span>
              </a>

              <a
                href={buildOsmPlaceUrl(selectedGastroPlace)}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Compass className="w-3.5 h-3.5 text-orange-600" />
                <span>OpenStreetMap</span>
              </a>

              <a
                href={buildGooglePlaceSearchUrl(
                  selectedGastroPlace.name,
                  selectedGastroPlace.city,
                  t('menu otevírací doba', 'menu opening hours')
                )}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Search className="w-3.5 h-3.5 text-stone-600" />
                <span>{t('Menu / Info', 'Menu / Info')}</span>
              </a>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* DETAIL DRAWER 3: SELECTED PARKING (PARKOVÁNÍ)                     */}
        {/* ================================================================= */}
        {selectedParkingPlace && (
          <div className="absolute bottom-3 left-3 right-3 sm:left-auto sm:right-4 sm:w-[400px] max-h-[52vh] sm:max-h-[75vh] overflow-y-auto z-[550] bg-white border border-stone-200 rounded-2xl shadow-xl p-3.5 sm:p-4 space-y-2.5 sm:space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
                  {getCategoryLabel(PARKING_CATEGORY_META_MAP[selectedParkingPlace.category], lang)}
                </div>
                <h2 className="text-sm font-bold text-stone-900 leading-snug">
                  {selectedParkingPlace.name}
                </h2>
                <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
                  {[
                    selectedParkingPlace.address || selectedParkingPlace.city,
                    `${selectedParkingPlace.distanceKm.toFixed(1)} km`,
                    selectedParkingPlace.elevationM
                      ? `${selectedParkingPlace.elevationM} ${t('m n.m.', 'm')}`
                      : null,
                    selectedParkingPlace.capacity,
                    selectedParkingPlace.surfaceLabel,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlaceId(null)}
                className="p-1 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100 cursor-pointer shrink-0"
                title={t('Zavřít detail', 'Close details')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-stone-50 border border-stone-200 rounded-xl p-2.5 space-y-1.5 text-xs">
              <div className="flex items-start gap-2">
                <Coins
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    selectedParkingPlace.feePolicy === 'free'
                      ? 'text-emerald-600'
                      : selectedParkingPlace.feePolicy === 'paid'
                        ? 'text-amber-600'
                        : 'text-stone-500'
                  }`}
                />
                <div className="text-stone-700">
                  <span className="font-semibold">{t('Poplatek: ', 'Fee: ')}</span>
                  <span>{selectedParkingPlace.feeNote}</span>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Car className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div className="text-stone-700">
                  <span className="font-semibold">{t('Režim parkování: ', 'Access policy: ')}</span>
                  <span>{selectedParkingPlace.accessNote}</span>
                  {selectedParkingPlace.maxstay && (
                    <span className="text-stone-500">
                      {' '}
                      ({t('max. doba', 'max stay')}: {selectedParkingPlace.maxstay})
                    </span>
                  )}
                </div>
              </div>

              {selectedParkingPlace.openingHours && (
                <div className="flex items-start gap-2">
                  <Clock className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
                  <div className="text-stone-600 tabular-nums">
                    {selectedParkingPlace.openingHours}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={buildGoogleNavigationUrl(selectedParkingPlace.lat, selectedParkingPlace.lon)}
                target="_blank"
                rel="noreferrer"
                className="flex-1 min-w-[160px] px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>{t('Navigovat na parkoviště', 'Navigate to parking')}</span>
              </a>

              <a
                href={buildOsmPlaceUrl(selectedParkingPlace)}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Compass className="w-3.5 h-3.5 text-blue-600" />
                <span>OpenStreetMap</span>
              </a>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
