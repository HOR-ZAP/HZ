import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  Wifi,
  WifiOff,
  CloudOff,
  Download,
  Trash2,
  HardDrive,
  CheckCircle2,
  Map as MapIcon,
  Smartphone,
  Share,
  Layers,
  Cloud,
  Lock,
} from 'lucide-react';
import { Hike, PlannedRoute } from '../types';
import { ProFeatureId } from '../services/licensing';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  OfflineTileCacheStats,
  OfflineDownloadProgress,
  getOfflineTileCacheStats,
  clearOfflineTileCache,
  downloadOfflineMapArea,
  collectCoordsFromHike,
  collectCoordsFromPlannedRoute,
  collectCoordsFromAll,
  formatBytesCz,
} from '../utils/offlineManager';
import {
  resolveVectorTileTemplate,
  TERRARIUM_DEM_URL,
  SENTINEL2_TILE_URL,
} from '../utils/customMapLayer';
import { useLanguage } from '../i18n/LanguageContext';

interface OfflineModalProps {
  isOpen: boolean;
  onClose: () => void;
  isOnline: boolean;
  isManualOffline: boolean;
  onToggleManualOffline: (enabled: boolean) => void;
  isDriveConnected: boolean;
  isPro: boolean;
  hikes: Hike[];
  plannedRoutes: PlannedRoute[];
  selectedTrip: Hike | null;
  selectedPlannedRoute: PlannedRoute | null;
  onOpenAccountModal: (tab?: 'drive' | 'license', feature?: ProFeatureId) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'warning') => void;
}

export const OfflineModal: React.FC<OfflineModalProps> = ({
  isOpen,
  onClose,
  isOnline,
  isManualOffline,
  onToggleManualOffline,
  isDriveConnected,
  isPro,
  hikes,
  plannedRoutes,
  selectedTrip,
  selectedPlannedRoute,
  onOpenAccountModal,
  onNotify,
}) => {
  const { t, brandName } = useLanguage();
  const { canInstall, isInstalled, isIOS, install } = usePWAInstall();
  const [cacheStats, setCacheStats] = useState<OfflineTileCacheStats | null>(null);
  const [includeSatellite, setIncludeSatellite] = useState<boolean>(false);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [downloadLabel, setDownloadLabel] = useState<string>('');
  const [downloadProgress, setDownloadProgress] = useState<OfflineDownloadProgress | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const isOffline = !isOnline || isManualOffline;

  const refreshStats = async () => {
    const stats = await getOfflineTileCacheStats();
    setCacheStats(stats);
  };

  useEffect(() => {
    if (isOpen) {
      void refreshStats();
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const selectedRouteInfo = useMemo(() => {
    if (selectedTrip) {
      const coords = collectCoordsFromHike(selectedTrip);
      if (coords.length > 0) {
        return { label: selectedTrip.name, coords };
      }
    }
    if (selectedPlannedRoute) {
      const coords = collectCoordsFromPlannedRoute(selectedPlannedRoute);
      if (coords.length > 0) {
        return { label: selectedPlannedRoute.name, coords };
      }
    }
    return null;
  }, [selectedTrip, selectedPlannedRoute]);

  const allCoords = useMemo(
    () => collectCoordsFromAll(hikes, plannedRoutes),
    [hikes, plannedRoutes]
  );

  if (!isOpen) return null;

  const handleStartDownload = async (coords: [number, number][], label: string) => {
    if (!isPro) {
      onClose();
      onOpenAccountModal('license', 'offline_maps');
      return;
    }
    if (isOffline) {
      onNotify(
        t(
          'Pro stažení mapových podkladů vypněte offline režim a připojte se k internetu.',
          'To download map tiles, turn off offline mode and connect to the internet.'
        ),
        'warning'
      );
      return;
    }
    if (coords.length === 0) {
      onNotify(
        t(
          'Nebyly nalezeny žádné GPX souřadnice ke stažení mapy.',
          'No GPX coordinates were found to download map tiles for.'
        ),
        'warning'
      );
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsDownloading(true);
    setDownloadLabel(label);
    setDownloadProgress({ done: 0, total: 0, downloaded: 0, skipped: 0, failed: 0 });

    try {
      const vectorTemplate = await resolveVectorTileTemplate();
      const result = await downloadOfflineMapArea(coords, {
        vectorTemplate,
        terrariumUrl: TERRARIUM_DEM_URL,
        satelliteUrl: SENTINEL2_TILE_URL,
        includeSatellite,
        signal: controller.signal,
        onProgress: (p) => setDownloadProgress({ ...p }),
      });

      await refreshStats();

      if (controller.signal.aborted) {
        onNotify(t('Stahování offline map bylo zrušeno.', 'Offline map download was cancelled.'), 'warning');
      } else {
        onNotify(
          t(
            `Offline mapa připravena (${result.downloaded} nových dlaždic, ${result.skipped} již uloženo).`,
            `Offline map ready (${result.downloaded} new tiles, ${result.skipped} already cached).`
          ),
          'success'
        );
      }
    } catch (err: unknown) {
      const e = err as Error;
      onNotify(
        t(
          `Chyba při stahování mapy: ${e?.message || 'Zkuste to znovu'}`,
          `Map download failed: ${e?.message || 'Please try again'}`
        ),
        'error'
      );
    } finally {
      abortControllerRef.current = null;
      setIsDownloading(false);
    }
  };

  const handleCancelDownload = () => {
    abortControllerRef.current?.abort();
  };

  const handleClearTileCache = async () => {
    await clearOfflineTileCache();
    await refreshStats();
    onNotify(t('Mezipaměť offline map byla vymazána.', 'Offline map cache cleared.'), 'success');
  };

  const handleInstallApp = async () => {
    const accepted = await install();
    if (accepted) {
      onNotify(
        t(
          `${brandName} byl nainstalován do vašeho zařízení.`,
          `${brandName} has been installed on your device.`
        ),
        'success'
      );
    }
  };

  const progressPct =
    downloadProgress && downloadProgress.total > 0
      ? Math.min(100, Math.round((downloadProgress.done / downloadProgress.total) * 100))
      : 0;

  return (
    <div
      className="absolute md:fixed inset-0 z-[2100] flex items-center justify-center bg-stone-900/60 backdrop-blur-xs p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-stone-200 w-full max-w-lg max-h-[90%] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-stone-200 bg-stone-50/80 shrink-0">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                isOffline
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {isOffline ? <CloudOff className="w-5 h-5" /> : <Wifi className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-base font-extrabold text-stone-900 leading-tight">
                {t('Offline režim a mapy', 'Offline Mode & Maps')}
              </h2>
              <p className="text-xs text-stone-500">
                {isManualOffline
                  ? t('Ručně přepnuto do offline režimu', 'Manually switched to offline mode')
                  : !isOnline
                  ? t('Zařízení nemá připojení k internetu', 'Device has no internet connection')
                  : isDriveConnected
                  ? t(
                      'Online · lokální databáze + Google Disk připojen',
                      'Online · local database + Google Drive connected'
                    )
                  : t(
                      'Online · lokální úložiště v zařízení (IndexedDB)',
                      'Online · local device storage (IndexedDB)'
                    )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-200/70 transition-colors cursor-pointer"
            aria-label={t('Zavřít', 'Close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 space-y-5 overflow-y-auto">
          {/* 1. Manual Offline Mode Switch */}
          <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-stone-50 border border-stone-200">
            <div className="min-w-0">
              <div className="text-sm font-bold text-stone-800 flex items-center gap-1.5">
                {isManualOffline ? (
                  <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
                ) : (
                  <Wifi className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
                <span>{t('Ruční offline režim', 'Manual offline mode')}</span>
              </div>
              <p className="text-xs text-stone-500 mt-0.5 leading-snug">
                {t(
                  'Vypne síťové požadavky a pracuje pouze z uložených dat a stažených map v zařízení.',
                  'Disables network requests and works exclusively from locally stored data and cached maps.'
                )}
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={isManualOffline}
              onClick={() => onToggleManualOffline(!isManualOffline)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                isManualOffline ? 'bg-amber-500' : 'bg-stone-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                  isManualOffline ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* 2. Local Data & Google Drive Backup Status */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
              {t('Uložená data v zařízení (IndexedDB)', 'Stored data on device (IndexedDB)')}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 text-center">
                <div className="text-lg font-extrabold text-stone-900">{hikes.length}</div>
                <div className="text-[11px] text-stone-500 font-medium">{t('Výšlapů', 'Hikes')}</div>
              </div>
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 text-center">
                <div className="text-lg font-extrabold text-stone-900">{plannedRoutes.length}</div>
                <div className="text-[11px] text-stone-500 font-medium">{t('Plánů', 'Planned')}</div>
              </div>
              <div className="p-3 rounded-xl border text-center bg-emerald-50/70 border-emerald-200/80 text-emerald-900">
                <div className="text-sm font-extrabold pt-0.5">100 %</div>
                <div className="text-[11px] font-medium opacity-80">Offline ready</div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs text-stone-500 px-1">
              <span className="flex items-center gap-1.5 text-emerald-700 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {t(
                  'Všechny záznamy se ukládají okamžitě do zařízení',
                  'All records are saved immediately on your device'
                )}
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAccountModal('drive');
                }}
                className="text-emerald-700 hover:text-emerald-800 font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>{t('Google Disk', 'Google Drive')}</span>
              </button>
            </div>
          </div>

          {/* 3. Offline Map Tile Cache & Pre-Downloader */}
          <div className="space-y-3 pt-1 border-t border-stone-100">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400 flex items-center gap-1.5">
                <MapIcon className="w-3.5 h-3.5" />
                <span>{t('Offline mapové podklady (2D i 3D)', 'Offline map tiles (2D & 3D)')}</span>
              </div>
              {cacheStats && (
                <span className="text-[11px] font-semibold text-stone-500 flex items-center gap-1">
                  <HardDrive className="w-3.5 h-3.5 text-stone-400" />
                  {cacheStats.totalTiles} {t('dlaždic', 'tiles')}
                  {cacheStats.usageBytes !== null && ` · ${formatBytesCz(cacheStats.usageBytes)}`}
                </span>
              )}
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              {t(
                'Všechny prohlédnuté mapy se ukládají automaticky. Před túrou si můžete předem stáhnout vektorové podklady i výškový reliéf (DEM) pro vybranou trasu nebo celý archív.',
                'All viewed maps are cached automatically. Before heading out, you can pre-download vector map tiles and elevation relief (DEM) for a selected route or your entire archive.'
              )}
            </p>

            {/* Satellite include checkbox */}
            <label className="flex items-center gap-2 text-xs text-stone-700 font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeSatellite}
                onChange={(e) => setIncludeSatellite(e.target.checked)}
                disabled={isDownloading}
                className="rounded border-stone-300 text-emerald-600 focus:ring-emerald-500"
              />
              <Layers className="w-3.5 h-3.5 text-stone-400" />
              <span>
                {t(
                  'Zahrnout také satelitní snímky (větší velikost)',
                  'Also include satellite imagery (larger download)'
                )}
              </span>
            </label>

            {/* Download Progress */}
            {isDownloading && downloadProgress && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-emerald-900">
                  <span className="truncate pr-2">
                    {t('Stahuji:', 'Downloading:')} {downloadLabel}
                  </span>
                  <span className="shrink-0">{progressPct} %</span>
                </div>
                <div className="w-full h-2 rounded-full bg-emerald-200/80 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 transition-all duration-150"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-emerald-800">
                  <span>
                    {downloadProgress.done} / {downloadProgress.total} {t('dlaždic', 'tiles')}
                    {downloadProgress.skipped > 0
                      ? ` (${downloadProgress.skipped} ${t('v paměti', 'cached')})`
                      : ''}
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelDownload}
                    className="font-bold text-red-600 hover:text-red-700 cursor-pointer"
                  >
                    {t('Zrušit', 'Cancel')}
                  </button>
                </div>
              </div>
            )}

            {/* Download Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {selectedRouteInfo && (
                <button
                  type="button"
                  disabled={(isPro && isOffline) || isDownloading}
                  onClick={() =>
                    void handleStartDownload(selectedRouteInfo.coords, selectedRouteInfo.label)
                  }
                  className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  {isPro ? (
                    <Download className="w-4 h-4 shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 shrink-0 text-amber-200" />
                  )}
                  <span className="truncate">
                    {t('Stáhnout vybranou trasu', 'Download selected route')}
                    {!isPro ? ' (PRO)' : ''}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={(isPro && (isOffline || allCoords.length === 0)) || isDownloading}
                onClick={() =>
                  void handleStartDownload(
                    allCoords,
                    t('Všechny trasy v archívu', 'All trails in archive')
                  )
                }
                className={`flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                  selectedRouteInfo
                    ? 'bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-200'
                    : 'sm:col-span-2 bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                {isPro ? (
                  <Download className="w-4 h-4 shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                )}
                <span>
                  {t('Stáhnout mapy všech tras', 'Download maps for all routes')}
                  {!isPro ? ' (PRO)' : ''}
                </span>
              </button>
            </div>

            {cacheStats && cacheStats.totalTiles > 0 && (
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-stone-500">
                  {t('Mapa:', 'Map:')} {cacheStats.vectorTiles} · {t('Reliéf DEM:', 'DEM Relief:')}{' '}
                  {cacheStats.demTiles}
                  {cacheStats.satelliteTiles > 0
                    ? ` · ${t('Satelit:', 'Satellite:')} ${cacheStats.satelliteTiles}`
                    : ''}
                </span>
                <button
                  type="button"
                  disabled={isDownloading}
                  onClick={() => void handleClearTileCache()}
                  className="text-[11px] font-bold text-red-600 hover:text-red-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('Vymazat mapy', 'Clear map cache')}</span>
                </button>
              </div>
            )}
          </div>

          {/* 4. Mandatory In-App PWA Install Section (auto-hidden when already installed) */}
          {!isInstalled && (
            <div className="pt-3 border-t border-stone-100 space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5" />
                <span>{t('Aplikace do telefonu (PWA)', 'Install as App (PWA)')}</span>
              </div>

              {canInstall ? (
                <button
                  type="button"
                  onClick={() => void handleInstallApp()}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4 text-emerald-400" />
                  <span>
                    {t(
                      `Nainstalovat ${brandName} na plochu`,
                      `Install ${brandName} to your device`
                    )}
                  </span>
                </button>
              ) : isIOS ? (
                <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-700 flex items-start gap-2.5">
                  <Share className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    {t(
                      <>
                        Pro plný offline provoz na iPhonu klepněte v Safari na{' '}
                        <strong className="text-stone-900">Sdílet</strong> a zvolte{' '}
                        <strong className="text-stone-900">Přidat na plochu</strong>.
                      </>,
                      <>
                        For full offline use on iPhone, tap{' '}
                        <strong className="text-stone-900">Share</strong> in Safari and choose{' '}
                        <strong className="text-stone-900">Add to Home Screen</strong>.
                      </>
                    )}
                  </span>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-600">
                  {t(
                    'Aplikaci můžete kdykoli nainstalovat z nabídky prohlížeče (ikona instalace v adresním řádku), aby se spouštěla na celou obrazovku i bez internetu.',
                    'You can install the app anytime from your browser menu (the install icon in the address bar) to launch it full-screen even without internet.'
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
