import React, { useState, useRef, useEffect } from 'react';
import {
  BookOpen,
  MapPin,
  BarChart3,
  Printer,
  Cloud,
  Download,
  Upload,
  FileSpreadsheet,
  FileUp,
  Menu,
  X,
  Trophy,
  Route,
  Compass,
  WifiOff,
  Smartphone,
  Crown,
  Lock,
  HardDrive,
  Film,
  HelpCircle,
  Globe,
  ChevronDown,
  Check,
} from 'lucide-react';
import { HikerIcon } from './ParticipantsView';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { LicenseTier, ProFeatureId } from '../services/licensing';
import { useLanguage } from '../i18n/LanguageContext';

export type ActiveTab =
  | 'journal'
  | 'map'
  | 'route3d'
  | 'planned'
  | 'planned3d'
  | 'accommodation'
  | 'analytics'
  | 'milestones'
  | 'participants'
  | 'print';

interface NavbarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  isDriveConnected: boolean;
  isOffline: boolean;
  isManualOffline: boolean;
  isPro: boolean;
  licenseTier: LicenseTier;
  trialDaysLeft: number;
  onOpenOfflineModal: () => void;
  onOpenAccountModal: (tab?: 'drive' | 'license', feature?: ProFeatureId) => void;
  totalDistance?: number;
  totalTrips?: number;
  onNewHikeClick?: () => void;
  onExportJson: () => void;
  onExportExcel: () => void;
  onImportJson: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onImportGpx: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onOpenPromoVideo?: () => void;
  onOpenManual?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  isDriveConnected,
  isOffline,
  isManualOffline,
  isPro,
  licenseTier,
  trialDaysLeft,
  onOpenOfflineModal,
  onOpenAccountModal,
  onExportJson,
  onExportExcel,
  onImportJson,
  onImportGpx,
  onOpenPromoVideo,
  onOpenManual,
}) => {
  const { lang, setLang, t, brandName, brandSubtitle, logoDataUrl } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dataMenuOpen, setDataMenuOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const gpxInputRef = useRef<HTMLInputElement>(null);
  const dataMenuRef = useRef<HTMLDivElement>(null);
  const langMenuRef = useRef<HTMLDivElement>(null);
  const { canInstall, isInstalled, install } = usePWAInstall();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dataMenuRef.current && !dataMenuRef.current.contains(event.target as Node)) {
        setDataMenuOpen(false);
      }
      if (langMenuRef.current && !langMenuRef.current.contains(event.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLangMenuOpen(false);
        setDataMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const navItems = [
    {
      id: 'map' as ActiveTab,
      label: t('Mapa a trasy', 'Map & Trails'),
      icon: MapPin,
      desc: t('Interaktivní zobrazení', 'Interactive map view'),
    },
    {
      id: 'planned' as ActiveTab,
      label: t('Plánované trasy', 'Planned'),
      icon: Route,
      desc: t('Plánování a GPX', 'Planning & GPX'),
    },
    {
      id: 'journal' as ActiveTab,
      label: t('Zápisník', 'Journal'),
      icon: BookOpen,
      desc: t('Zadávání a správa', 'Log & manage hikes'),
    },
    {
      id: 'accommodation' as ActiveTab,
      label: t('Zázemí na trase', 'Trail POIs'),
      icon: Compass,
      desc: t('Ubytování, jídlo a parkování', 'Stays, huts & parking'),
    },
    {
      id: 'analytics' as ActiveTab,
      label: t('Analytika', 'Analytics'),
      icon: BarChart3,
      desc: t('Statistiky a rekordy', 'Stats & records'),
    },
    {
      id: 'milestones' as ActiveTab,
      label: t('Milníky', 'Milestones'),
      icon: Trophy,
      desc: t('Výzvy a trofeje', 'Challenges & trophies'),
    },
  ];

  return (
    <header className="bg-white border-b border-stone-200 sticky top-0 z-[1500] shadow-xs select-none shrink-0">
      <div className="max-w-7xl mx-auto px-3 sm:px-6">
        <div className="flex items-center justify-between h-16 gap-2">
          {/* Brand */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setActiveTab('map')}
              className="flex items-center gap-2.5 text-left group cursor-pointer"
            >
              <img
                src={logoDataUrl}
                alt={`${brandName} logo`}
                className="w-11 h-11 rounded-full object-contain shadow-sm group-hover:scale-105 transition-transform shrink-0"
              />
              <div>
                <div className="font-extrabold text-stone-900 tracking-tight text-base sm:text-lg flex items-center gap-1.5 whitespace-nowrap">
                  {brandName}
                </div>
                <div className="text-[11px] text-stone-500 hidden xl:block whitespace-nowrap">
                  {brandSubtitle}
                </div>
              </div>
            </button>
          </div>

          {/* Desktop Navigation Tabs */}
          <nav className="hidden md:flex items-center gap-1 bg-stone-100/90 p-1 rounded-xl border border-stone-200/80">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                activeTab === item.id ||
                (item.id === 'map' && activeTab === 'route3d') ||
                (item.id === 'planned' && activeTab === 'planned3d');
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-white text-emerald-700 shadow-xs border border-stone-200/80 font-bold'
                      : 'text-stone-600 hover:text-stone-900 hover:bg-white/60'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-emerald-600' : 'text-stone-400'}`} />
                  <span>{item.label}</span>
                  {item.id === 'accommodation' && !isPro && (
                    <Lock className="w-3 h-3 text-amber-500 shrink-0" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Status & Quick Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* PRO / Account / Google Drive Button */}
            <button
              type="button"
              onClick={() => onOpenAccountModal(isPro ? 'drive' : 'license')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer active:scale-95 ${
                licenseTier === 'pro'
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-xs'
                  : licenseTier === 'trial' && isPro
                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                  : 'bg-stone-900 hover:bg-stone-800 text-white border-stone-900 shadow-xs'
              }`}
              title={
                licenseTier === 'pro'
                  ? t(
                      'Horský zápisník PRO · Správa licence a Google Disk zálohy',
                      'Mountain Journal PRO · License management & Google Drive backup'
                    )
                  : licenseTier === 'trial' && isPro
                  ? t(
                      `Zkušební verze PRO (zbývá ${trialDaysLeft} d.) · Klikněte pro aktivaci nebo zálohu`,
                      `PRO Trial (${trialDaysLeft} d left) · Click to activate or manage backup`
                    )
                  : t(
                      'Odemknout Horský zápisník PRO (250 Kč jednorázově) nebo 7 dní zdarma',
                      'Unlock Mountain Journal PRO (€10 one-time) or start 7-day free trial'
                    )
              }
            >
              <Crown
                className={`w-3.5 h-3.5 shrink-0 ${
                  licenseTier === 'pro'
                    ? 'text-amber-300'
                    : licenseTier === 'trial' && isPro
                    ? 'text-amber-600'
                    : 'text-amber-400'
                }`}
              />
              <span className="text-[11px] whitespace-nowrap">
                {licenseTier === 'pro'
                  ? 'PRO'
                  : licenseTier === 'trial' && isPro
                  ? `PRO · ${trialDaysLeft}d`
                  : 'PRO'}
              </span>
            </button>

            {/* Offline / Local Storage Status Button */}
            <button
              type="button"
              onClick={onOpenOfflineModal}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer active:scale-95 ${
                isOffline
                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                  : isDriveConnected
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                  : 'bg-stone-50 hover:bg-stone-100 text-stone-700 border-stone-200'
              }`}
              title={
                isManualOffline
                  ? t(
                      'Ruční offline režim – klikněte pro nastavení a stažení map',
                      'Manual offline mode – click to manage offline maps'
                    )
                  : isOffline
                  ? t(
                      'Offline režim (bez signálu) – klikněte pro správu',
                      'Offline mode (no signal) – click to manage'
                    )
                  : isDriveConnected
                  ? t(
                      'Google Disk připojen – klikněte pro offline režim a mapy',
                      'Google Drive connected – click for offline mode & maps'
                    )
                  : t(
                      'Lokální paměť v zařízení – klikněte pro offline režim a mapy',
                      'Local device storage – click for offline mode & maps'
                    )
              }
            >
              {isOffline ? (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="text-[11px]">Offline</span>
                </>
              ) : isDriveConnected ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                  <Cloud className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="text-[11px] hidden sm:inline">{t('Disk', 'Drive')}</span>
                </>
              ) : (
                <>
                  <HardDrive className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="text-[11px] hidden sm:inline">{t('Lokální', 'Local')}</span>
                </>
              )}
            </button>

            {/* Desktop Tisk a PDF Button */}
            <button
              type="button"
              onClick={() => setActiveTab('print')}
              className={`hidden md:flex bg-white hover:bg-stone-50 border ${
                activeTab === 'print'
                  ? 'border-emerald-500 text-emerald-700 ring-2 ring-emerald-500/20'
                  : 'border-stone-200 text-stone-700'
              } px-2.5 py-2 rounded-xl text-xs font-semibold transition-all items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap`}
              title={t('Tisk a PDF sestava', 'Print & PDF Report')}
            >
              <Printer className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="hidden lg:inline">{t('Tisk a PDF', 'Print & PDF')}</span>
              {!isPro && <Lock className="w-3 h-3 text-amber-500 shrink-0" />}
            </button>

            {/* Desktop Účastníci Button (Hiker icon, placed between Tisk and Export) */}
            <button
              type="button"
              onClick={() => setActiveTab('participants')}
              className={`hidden md:flex bg-white hover:bg-stone-50 border ${
                activeTab === 'participants'
                  ? 'border-emerald-500 text-emerald-700 ring-2 ring-emerald-500/20'
                  : 'border-stone-200 text-stone-700'
              } p-2 rounded-xl text-xs transition-all items-center justify-center gap-1 shadow-xs cursor-pointer`}
              title={t(
                'Účastníci a e-mailové notifikace milníků',
                'Participants & milestone email notifications'
              )}
            >
              <HikerIcon
                className={`w-4 h-4 ${
                  activeTab === 'participants' ? 'text-emerald-600' : 'text-stone-600'
                }`}
              />
              {!isPro && <Lock className="w-3 h-3 text-amber-500 shrink-0" />}
            </button>

            {/* Desktop Data & GPX Menu */}
            <div
              ref={dataMenuRef}
              className="hidden md:block relative"
              onMouseEnter={() => setDataMenuOpen(true)}
              onMouseLeave={() => setDataMenuOpen(false)}
            >
              <button
                type="button"
                onClick={() => setDataMenuOpen((prev) => !prev)}
                className={`bg-white hover:bg-stone-50 border ${
                  dataMenuOpen ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-stone-200'
                } text-stone-700 p-2 rounded-xl text-xs transition-all flex items-center justify-center shadow-xs cursor-pointer`}
                title={t('Záloha, GPX a export dat', 'Backup, GPX & data export')}
              >
                <Download className="w-4 h-4 text-stone-600" />
              </button>

              {/* Dropdown with hover bridge (pt-1.5) and high z-index */}
              {dataMenuOpen && (
                <div className="absolute right-0 top-full pt-1.5 w-60 z-[1600]">
                  <div className="bg-white border border-stone-200 rounded-xl shadow-2xl p-2 space-y-1 text-xs">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 px-2.5 py-1">
                      {t('GPX soubory', 'GPX files')}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDataMenuOpen(false);
                        gpxInputRef.current?.click();
                      }}
                      className="w-full text-left px-2.5 py-2 hover:bg-emerald-50 rounded-lg flex items-center gap-2.5 text-stone-700 hover:text-emerald-800 font-semibold transition-colors cursor-pointer"
                    >
                      <FileUp className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{t('Nahrát GPX soubor', 'Upload GPX file')}</span>
                    </button>

                    <div className="border-t border-stone-100 my-1"></div>

                    <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 px-2.5 py-1">
                      {t('Záloha a export dat', 'Backup & export')}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDataMenuOpen(false);
                        onExportJson();
                      }}
                      className="w-full text-left px-2.5 py-2 hover:bg-stone-50 rounded-lg flex items-center gap-2.5 text-stone-700 font-medium transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{t('Export JSON (Záloha)', 'Export JSON (Backup)')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDataMenuOpen(false);
                        onExportExcel();
                      }}
                      className="w-full text-left px-2.5 py-2 hover:bg-stone-50 rounded-lg flex items-center justify-between gap-2 text-stone-700 font-medium transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{t('Export XLSX (Excel)', 'Export XLSX (Excel)')}</span>
                      </span>
                      {!isPro && <Lock className="w-3 h-3 text-amber-500 shrink-0" />}
                    </button>
                    <div className="border-t border-stone-100 my-1"></div>
                    <button
                      type="button"
                      onClick={() => {
                        setDataMenuOpen(false);
                        fileInputRef.current?.click();
                      }}
                      className="w-full text-left px-2.5 py-2 hover:bg-stone-50 rounded-lg flex items-center gap-2.5 text-stone-700 font-medium transition-colors cursor-pointer"
                    >
                      <Upload className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>{t('Importovat JSON', 'Import JSON')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDataMenuOpen(false);
                        onOpenAccountModal('drive');
                      }}
                      className="w-full text-left px-2.5 py-2 hover:bg-emerald-50 rounded-lg flex items-center justify-between gap-2 text-stone-700 hover:text-emerald-800 font-semibold transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <Cloud className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{t('Záloha na Google Disk', 'Google Drive backup')}</span>
                      </span>
                      {!isPro && <Lock className="w-3 h-3 text-amber-500 shrink-0" />}
                    </button>
                    <div className="border-t border-stone-100 my-1"></div>
                    <button
                      type="button"
                      onClick={() => {
                        setDataMenuOpen(false);
                        onOpenOfflineModal();
                      }}
                      className="w-full text-left px-2.5 py-2 hover:bg-amber-50 rounded-lg flex items-center gap-2.5 text-stone-700 hover:text-amber-900 font-semibold transition-colors cursor-pointer"
                    >
                      <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>{t('Offline režim a mapy', 'Offline mode & maps')}</span>
                    </button>
                    {onOpenManual && (
                      <button
                        type="button"
                        onClick={() => {
                          setDataMenuOpen(false);
                          onOpenManual();
                        }}
                        className="w-full text-left px-2.5 py-2 hover:bg-emerald-50 rounded-lg flex items-center gap-2.5 text-stone-700 hover:text-emerald-800 font-semibold transition-colors cursor-pointer"
                      >
                        <HelpCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{t('Uživatelský manuál', 'User Manual')}</span>
                      </button>
                    )}
                    {onOpenPromoVideo && (
                      <button
                        type="button"
                        onClick={() => {
                          setDataMenuOpen(false);
                          onOpenPromoVideo();
                        }}
                        className="w-full text-left px-2.5 py-2 hover:bg-emerald-50 rounded-lg flex items-center gap-2.5 text-stone-700 hover:text-emerald-800 font-semibold transition-colors cursor-pointer"
                      >
                        <Film className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{t('Propagační video (MP4)', 'Promo video (MP4)')}</span>
                      </button>
                    )}
                    {canInstall && !isInstalled && (
                      <button
                        type="button"
                        onClick={() => {
                          setDataMenuOpen(false);
                          void install();
                        }}
                        className="w-full text-left px-2.5 py-2 hover:bg-emerald-50 rounded-lg flex items-center gap-2.5 text-emerald-700 font-bold transition-colors cursor-pointer"
                      >
                        <Smartphone className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{t('Nainstalovat aplikaci', 'Install app')}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Desktop User Manual Button */}
            {onOpenManual && (
              <button
                type="button"
                onClick={onOpenManual}
                className="hidden md:flex bg-white hover:bg-emerald-50 border border-stone-200 hover:border-emerald-300 text-stone-700 hover:text-emerald-800 p-2 rounded-xl text-xs transition-all items-center justify-center shadow-xs cursor-pointer"
                title={t('Uživatelský manuál a nápověda', 'User Manual & Help')}
                aria-label={t('Uživatelský manuál a nápověda', 'User Manual & Help')}
              >
                <HelpCircle className="w-4 h-4 text-emerald-600 shrink-0" />
              </button>
            )}

            {/* Language Dropdown Menu (between Manual and Version) */}
            <div ref={langMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setLangMenuOpen((prev) => !prev)}
                className={`bg-white hover:bg-stone-50 border ${
                  langMenuOpen
                    ? 'border-emerald-500 text-emerald-700 ring-2 ring-emerald-500/20'
                    : 'border-stone-200 hover:border-emerald-300 text-stone-700'
                } px-2 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1 shadow-xs cursor-pointer`}
                title={t('Vybrat jazyk aplikace', 'Select application language')}
                aria-label={t('Vybrat jazyk aplikace', 'Select application language')}
                aria-haspopup="menu"
                aria-expanded={langMenuOpen}
              >
                <Globe className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="text-[11px] leading-none uppercase">{lang === 'cs' ? 'CZ' : 'EN'}</span>
                <ChevronDown
                  className={`w-3 h-3 text-stone-400 transition-transform ${
                    langMenuOpen ? 'rotate-180 text-emerald-600' : ''
                  }`}
                />
              </button>

              {langMenuOpen && (
                <div
                  role="menu"
                  aria-label={t('Výběr jazyka', 'Language selection')}
                  className="absolute right-0 top-full mt-1.5 w-40 bg-white border border-stone-200 rounded-xl shadow-2xl p-1.5 z-[1600] space-y-0.5 text-xs"
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 px-2.5 py-1">
                    {t('Jazyk', 'Language')}
                  </div>
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={lang === 'cs'}
                    onClick={() => {
                      setLang('cs');
                      setLangMenuOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      lang === 'cs'
                        ? 'bg-emerald-50 text-emerald-800 font-bold'
                        : 'text-stone-700 hover:bg-stone-50 font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-[10px] font-extrabold text-stone-400 w-5">CZ</span>
                      <span>Čeština</span>
                    </span>
                    {lang === 'cs' && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                  </button>
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={lang === 'en'}
                    onClick={() => {
                      setLang('en');
                      setLangMenuOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      lang === 'en'
                        ? 'bg-emerald-50 text-emerald-800 font-bold'
                        : 'text-stone-700 hover:bg-stone-50 font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-[10px] font-extrabold text-stone-400 w-5">EN</span>
                      <span>English</span>
                    </span>
                    {lang === 'en' && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                  </button>
                </div>
              )}
            </div>

            {/* Version Label next to Language Selector */}
            <span
              className="hidden xl:inline-block text-[10px] font-medium text-stone-400 select-none ml-0.5"
              title={t('Verze aplikace 4.3', 'App version 4.3')}
            >
              v4.3
            </span>

            {/* Hidden File Inputs (shared between desktop and mobile) */}
            <input
              type="file"
              ref={gpxInputRef}
              accept=".gpx"
              className="hidden"
              onChange={onImportGpx}
            />
            <input
              type="file"
              ref={fileInputRef}
              accept=".json"
              className="hidden"
              onChange={onImportJson}
            />

            {/* Mobile Hamburger Button */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-50"
              title={t('Nástroje, účastníci a záloha dat', 'Tools, participants & data backup')}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Quick Navigation Strip (1-tap access to all primary sections) */}
        <div className="md:hidden flex items-center gap-1 pb-2 overflow-x-auto no-scrollbar">
          {[
            { id: 'map' as ActiveTab, shortLabel: t('Mapa', 'Map'), icon: MapPin },
            { id: 'planned' as ActiveTab, shortLabel: t('Plánované', 'Planned'), icon: Route },
            { id: 'journal' as ActiveTab, shortLabel: t('Zápisník', 'Journal'), icon: BookOpen },
            { id: 'accommodation' as ActiveTab, shortLabel: t('Zázemí', 'POIs'), icon: Compass },
            { id: 'analytics' as ActiveTab, shortLabel: t('Analytika', 'Analytics'), icon: BarChart3 },
            { id: 'milestones' as ActiveTab, shortLabel: t('Milníky', 'Milestones'), icon: Trophy },
          ].map((item) => {
            const Icon = item.icon;
            const isActive =
              activeTab === item.id ||
              (item.id === 'map' && activeTab === 'route3d') ||
              (item.id === 'planned' && activeTab === 'planned3d');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200/80'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Mobile Navigation Dropdown */}
        {mobileMenuOpen && (
          <div className="md:hidden py-3 border-t border-stone-200 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  setActiveTab('map');
                  setMobileMenuOpen(false);
                }}
                className={`flex items-center gap-2 p-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                  activeTab === 'map'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-stone-50 text-stone-700 hover:bg-stone-100'
                }`}
              >
                <MapPin className="w-4 h-4" />
                <span>{t('Mapa a trasy', 'Map & Trails')}</span>
              </button>

              <button
                onClick={() => {
                  setActiveTab('journal');
                  setMobileMenuOpen(false);
                }}
                className={`flex items-center gap-2 p-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                  activeTab === 'journal'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-stone-50 text-stone-700 hover:bg-stone-100'
                }`}
              >
                <BookOpen className="w-4 h-4" />
                <span>{t('Zápisník', 'Journal')}</span>
              </button>

              <button
                onClick={() => {
                  setActiveTab('planned');
                  setMobileMenuOpen(false);
                }}
                className={`flex items-center gap-2 p-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                  activeTab === 'planned'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-stone-50 text-stone-700 hover:bg-stone-100'
                }`}
              >
                <Route className="w-4 h-4" />
                <span>{t('Plánované trasy', 'Planned Routes')}</span>
              </button>

              <button
                onClick={() => {
                  setActiveTab('accommodation');
                  setMobileMenuOpen(false);
                }}
                className={`flex items-center gap-2 p-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                  activeTab === 'accommodation'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-stone-50 text-stone-700 hover:bg-stone-100'
                }`}
              >
                <Compass className="w-4 h-4" />
                <span>{t('Zázemí na trase', 'Trail POIs')}</span>
              </button>

              <button
                onClick={() => {
                  setActiveTab('print');
                  setMobileMenuOpen(false);
                }}
                className={`flex items-center gap-2 p-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                  activeTab === 'print'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-stone-50 text-stone-700 hover:bg-stone-100'
                }`}
              >
                <Printer className="w-4 h-4 text-emerald-600" />
                <span>{t('Tisk a PDF sestava', 'Print & PDF Report')}</span>
              </button>

              <button
                onClick={() => {
                  setActiveTab('participants');
                  setMobileMenuOpen(false);
                }}
                className={`flex items-center gap-2 p-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                  activeTab === 'participants'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-stone-50 text-stone-700 hover:bg-stone-100'
                }`}
              >
                <HikerIcon className="w-4 h-4 text-emerald-600" />
                <span>{t('Účastníci (notifikace)', 'Participants (alerts)')}</span>
              </button>
            </div>

            {/* Záloha, GPX a export dat inside Mobile Menu */}
            <div className="pt-2 border-t border-stone-100 space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  {t('GPX soubory, záloha a export dat', 'GPX files, backup & export')}
                </div>
                <span className="text-[10px] font-medium text-stone-400 select-none">v4.3</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    gpxInputRef.current?.click();
                  }}
                  className="flex items-center gap-2 p-2.5 rounded-xl text-xs font-semibold bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/70 text-left"
                >
                  <FileUp className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{t('Nahrát GPX', 'Upload GPX')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onExportJson();
                  }}
                  className="flex items-center gap-2 p-2.5 rounded-xl text-xs font-semibold bg-stone-50 hover:bg-stone-100 text-stone-700 text-left"
                >
                  <Download className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Export JSON</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onExportExcel();
                  }}
                  className="flex items-center gap-2 p-2.5 rounded-xl text-xs font-semibold bg-stone-50 hover:bg-stone-100 text-stone-700 text-left"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Export XLSX</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="flex items-center gap-2 p-2.5 rounded-xl text-xs font-semibold bg-stone-50 hover:bg-stone-100 text-stone-700 text-left"
                >
                  <Upload className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>Import JSON</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAccountModal('drive');
                  }}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-left col-span-2"
                >
                  <span className="flex items-center gap-2">
                    <Cloud className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{t('Google Disk záloha & PRO licence', 'Google Drive backup & PRO license')}</span>
                  </span>
                  {!isPro && <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenOfflineModal();
                  }}
                  className={`flex items-center gap-2 p-2.5 rounded-xl text-xs font-bold text-left border ${
                    isOffline
                      ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                      : 'bg-stone-50 hover:bg-stone-100 text-stone-800 border-stone-200'
                  } ${canInstall && !isInstalled ? '' : 'col-span-2'}`}
                >
                  <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{t('Offline režim a mapy', 'Offline mode & maps')}</span>
                </button>

                {canInstall && !isInstalled && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      void install();
                    }}
                    className="flex items-center gap-2 p-2.5 rounded-xl text-xs font-bold bg-stone-900 hover:bg-stone-800 text-white text-left"
                  >
                    <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{t('Nainstalovat', 'Install')}</span>
                  </button>
                )}
                {onOpenManual && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenManual();
                    }}
                    className="flex items-center gap-2 p-2.5 rounded-xl text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-left col-span-2"
                  >
                    <HelpCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{t('Uživatelský manuál (Průvodce funkcemi)', 'User Manual (Feature Guide)')}</span>
                  </button>
                )}
                {onOpenPromoVideo && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenPromoVideo();
                    }}
                    className="flex items-center gap-2 p-2.5 rounded-xl text-xs font-bold bg-stone-900 hover:bg-stone-800 text-white text-left col-span-2"
                  >
                    <Film className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{t('Propagační video (Přehrát / Stáhnout MP4)', 'Promo Video (Watch / Download MP4)')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
