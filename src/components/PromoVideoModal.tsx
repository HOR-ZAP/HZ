import React, { useState } from 'react';
import {
  X,
  Download,
  Play,
  Film,
  Sparkles,
  CheckCircle2,
  MapPin,
  Mountain,
  Compass,
  BarChart3,
  Monitor,
  Smartphone,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

interface PromoVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenLicenseModal?: () => void;
}

export const PromoVideoModal: React.FC<PromoVideoModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { isEn, t, brandFullName } = useLanguage();
  const [copiedLink, setCopiedLink] = useState(false);
  const [aspectFormat, setAspectFormat] = useState<'16:9' | '9:16'>('16:9');

  if (!isOpen) return null;

  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const video16x9Url = `${normalizedBase}promo-horsky-zapisnik.mp4?v=4.2.1`;
  const video9x16Url = `${normalizedBase}promo-horsky-zapisnik-9x16.mp4?v=4.2.1`;
  const activeVideoUrl = aspectFormat === '16:9' ? video16x9Url : video9x16Url;

  const handleCopyShareText = async () => {
    const shareText = isEn
      ? '🏔️ Mountain Journal & Trail Archive — Your personal offline GPX hiking logbook with interactive 2D & 3D maps, elevation profiles, analytics, and Google Drive backup. Try it at: https://hor-zap.github.io/HZ/'
      : '🏔️ Horský zápisník a Archív tras — Váš osobní offline deník GPX výšlapů s interaktivní 2D a 3D mapou, výškovými profily, analytikou a zálohou na vlastní Google Disk. Vyzkoušejte na: https://hor-zap.github.io/HZ/';
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-[2400] flex items-center justify-center bg-stone-950/75 backdrop-blur-xs p-3 sm:p-5 no-print"
      onClick={onClose}
    >
      <div
        className="bg-stone-900 text-white rounded-2xl shadow-2xl border border-stone-700/80 w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-stone-800 bg-stone-950/60 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shrink-0">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-white leading-tight flex flex-wrap items-center gap-2">
                <span>
                  {t('Propagační video', 'Promo Video')} — {brandFullName}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {t(
                    '42 s · 16:9 & 9:16 HD · Hudba (YouTube OK)',
                    '42s · 16:9 & 9:16 HD · Music (YouTube OK)'
                  )}
                </span>
              </h2>
              <p className="text-xs text-stone-400">
                {t(
                  'Prezentace 6 hlavních funkcí: 2D mapa tras, body zájmu, statistiky, systém milníků, 3D dioráma s přeletem a výškový profil se sklonem',
                  'Showcase of 6 core features: 2D trail map, trail services, analytics, milestones, 3D terrain flyover, and slope-colored elevation profile'
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-stone-400 hover:text-white hover:bg-stone-800 transition-colors cursor-pointer shrink-0"
            aria-label={t('Zavřít video', 'Close video')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Video Player Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Format Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex p-1 rounded-xl bg-stone-950/90 border border-stone-800">
              <button
                type="button"
                onClick={() => setAspectFormat('16:9')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  aspectFormat === '16:9'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-stone-400 hover:text-stone-100'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>{t('16:9 Na šířku', '16:9 Landscape')}</span>
                <span className="hidden sm:inline text-[10px] font-semibold opacity-80">
                  (YouTube / Web)
                </span>
              </button>
              <button
                type="button"
                onClick={() => setAspectFormat('9:16')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  aspectFormat === '9:16'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-stone-400 hover:text-stone-100'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>{t('9:16 Na výšku', '9:16 Vertical')}</span>
                <span className="hidden sm:inline text-[10px] font-semibold opacity-80">
                  (Shorts / Reels / TikTok)
                </span>
              </button>
            </div>

            <span className="text-[11px] font-medium text-stone-400">
              {aspectFormat === '16:9'
                ? t(
                    'Rozlišení 1280 × 720 px · YouTube, Facebook, Web',
                    'Resolution 1280 × 720 px · YouTube, Facebook, Web'
                  )
                : t(
                    'Rozlišení 720 × 1280 px · YouTube Shorts, Instagram Reels, TikTok',
                    'Resolution 720 × 1280 px · YouTube Shorts, Instagram Reels, TikTok'
                  )}
            </span>
          </div>

          <div
            className={`relative rounded-xl overflow-hidden bg-black border border-stone-800 shadow-xl ${
              aspectFormat === '16:9'
                ? 'w-full aspect-video'
                : 'w-full max-w-[330px] aspect-[9/16] mx-auto'
            }`}
          >
            <video
              key={activeVideoUrl}
              src={activeVideoUrl}
              controls
              autoPlay
              playsInline
              className="w-full h-full object-contain"
            >
              {t(
                'Váš prohlížeč nepodporuje přehrávání MP4 videa.',
                'Your browser does not support MP4 video playback.'
              )}
            </video>
          </div>

          {/* 6-Scene Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-stone-800/70 border border-stone-700/70">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                <MapPin className="w-3 h-3" />
                <span>1 / 6 · 0:04 – 0:09</span>
              </div>
              <div className="font-bold text-stone-100 mt-1">
                {t('Grafické zobrazení na mapě', 'Interactive Trail Map')}
              </div>
              <p className="text-[11px] text-stone-400 mt-0.5">
                {t(
                  'Přehledné barevné vykreslení všech jednodenních i vícedenních tras napříč pohořími.',
                  'Color-coded rendering of all your day hikes and multi-day treks across mountain ranges.'
                )}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-stone-800/70 border border-stone-700/70">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                <Compass className="w-3 h-3" />
                <span>2 / 6 · 0:10 – 0:15</span>
              </div>
              <div className="font-bold text-stone-100 mt-1">
                {t('Ubytování, občerstvení a parkoviště', 'Stays, Food & Parking')}
              </div>
              <p className="text-[11px] text-stone-400 mt-0.5">
                {t(
                  'Body zájmu v okolí trasy: parkoviště (P), horské chaty a občerstvení (H), ubytování (U) a kempy (K).',
                  'Points of interest around your route: parking (P), mountain huts & dining (H), stays (U), and campsites (K).'
                )}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-stone-800/70 border border-stone-700/70">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                <BarChart3 className="w-3 h-3" />
                <span>3 / 6 · 0:15 – 0:20</span>
              </div>
              <div className="font-bold text-stone-100 mt-1">
                {t('Různé statistiky a grafy', 'Analytics & Charts')}
              </div>
              <p className="text-[11px] text-stone-400 mt-0.5">
                {t(
                  'Aktivní dny, celkové kilometry, osobní rekordy a detailní graf kumulativního převýšení.',
                  'Active days, total kilometers, personal records, and cumulative elevation gain charts.'
                )}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-stone-800/70 border border-stone-700/70">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                <span>4 / 6 · 0:21 – 0:26</span>
              </div>
              <div className="font-bold text-stone-100 mt-1">
                {t('Systém milníků a výzev', 'Milestones & Challenges')}
              </div>
              <p className="text-[11px] text-stone-400 mt-0.5">
                {t(
                  'Motivační milníky s vtipnými komentáři, postupem plnění a proklikem přímo na mapu výšlapu.',
                  'Motivational milestones with playful quotes, progress tracking, and direct links to the unlocking hike.'
                )}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-stone-800/70 border border-stone-700/70">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                <Mountain className="w-3 h-3" />
                <span>5 / 6 · 0:26 – 0:31</span>
              </div>
              <div className="font-bold text-stone-100 mt-1">
                {t('3D dioráma trasy s přeletem', '3D Route Diorama & Flyover')}
              </div>
              <p className="text-[11px] text-stone-400 mt-0.5">
                {t(
                  'Prostorový 3D model horského masivu s označením okolních vrcholů a živým přeletem po trase.',
                  'Interactive 3D mountain terrain model with peak markers and a live animated trail flyover.'
                )}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-stone-800/70 border border-stone-700/70">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                <Play className="w-3 h-3" />
                <span>6 / 6 · 0:32 – 0:37</span>
              </div>
              <div className="font-bold text-stone-100 mt-1">
                {t('Výškový profil se sklonem', 'Slope-Colored Elevation Profile')}
              </div>
              <p className="text-[11px] text-stone-400 mt-0.5">
                {t(
                  'Barevné rozlišení sklonu podle obtížnosti: Rovina (<5 %), Standard (5–10 %), Prudký (10–20 %), Extrém (>20 %).',
                  'Color-coded trail gradient by difficulty: Flat (<5%), Moderate (5–10%), Steep (10–20%), Extreme (>20%).'
                )}
              </p>
            </div>
          </div>

          {/* Actions Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-800">
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={video16x9Url}
                download={
                  isEn ? 'promo-mountain-journal-16x9.mp4' : 'promo-horsky-zapisnik-16x9.mp4'
                }
                className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-extrabold shadow-sm transition-colors cursor-pointer ${
                  aspectFormat === '16:9'
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    : 'bg-stone-800 hover:bg-stone-700 text-stone-100 border border-stone-700'
                }`}
              >
                <Download className="w-4 h-4" />
                <span>{t('Stáhnout 16:9 (YouTube)', 'Download 16:9 (YouTube)')}</span>
              </a>

              <a
                href={video9x16Url}
                download={
                  isEn ? 'promo-mountain-journal-9x16.mp4' : 'promo-horsky-zapisnik-9x16.mp4'
                }
                className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-extrabold shadow-sm transition-colors cursor-pointer ${
                  aspectFormat === '9:16'
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    : 'bg-stone-800 hover:bg-stone-700 text-stone-100 border border-stone-700'
                }`}
              >
                <Download className="w-4 h-4" />
                <span>{t('Stáhnout 9:16 (Shorts / Reels)', 'Download 9:16 (Shorts / Reels)')}</span>
              </a>

              <button
                type="button"
                onClick={() => void handleCopyShareText()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>{t('Propagační text zkopírován!', 'Promo text copied!')}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    <span>{t('Zkopírovat text k příspěvku', 'Copy share post text')}</span>
                  </>
                )}
              </button>
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs text-stone-400">
              <Mountain className="w-3.5 h-3.5 text-emerald-400" />
              <span>hor-zap.github.io/HZ</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
