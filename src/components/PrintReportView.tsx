import React, { useMemo, useState } from 'react';
import {
  Printer,
  Download,
  ArrowLeft,
  Route,
  Users,
  Calendar,
  Filter,
  RotateCcw,
  Trophy,
  Target,
} from 'lucide-react';
import { Hike, Coordinate, FilterState } from '../types';
import { ACTIVITY_OPTIONS } from './ActivityBadge';
import {
  createShapeDataUrl,
  createProfileDataUrl,
  exportFilteredHikesToPdf,
  formatFilterSummary,
} from '../utils/pdfCanvas';
import { parseSafeDate, getDisplayDateRange } from '../utils/dateUtils';
import {
  MilestoneStatus,
  enrichHikesForMilestones,
  evaluateMilestonesFromEnriched,
} from '../utils/milestonesUtils';
import { useLanguage } from '../i18n/LanguageContext';

interface PrintReportViewProps {
  hikes: Hike[];
  filterState: FilterState;
  onFilterChange: (newFilters: Partial<FilterState>) => void;
  onBack: () => void;
  onNotify?: (message: string, type?: 'success' | 'warning' | 'error') => void;
}

export const PrintReportView: React.FC<PrintReportViewProps> = ({
  hikes,
  filterState,
  onFilterChange,
  onBack,
  onNotify,
}) => {
  const { lang, isEn, t, brandName, brandFullName, logoBannerUrl } = useLanguage();
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // Extract available years and participants for filter bar
  const { availableYears, availableParticipants } = useMemo(() => {
    const years = new Set<number>();
    const parts = new Set<string>();

    hikes.forEach((t) => {
      const d =
        parseSafeDate(t.rawDate) ||
        parseSafeDate(t.date?.split('–')[0]) ||
        parseSafeDate(t.date?.split('-')[0]);
      if (d && !isNaN(d.getFullYear())) years.add(d.getFullYear());
      if (t.participants) {
        t.participants.split(',').forEach((p) => {
          const clean = p.trim();
          if (clean) parts.add(clean);
        });
      }
    });

    return {
      availableYears: Array.from(years).sort((a, b) => b - a),
      availableParticipants: Array.from(parts).sort(),
    };
  }, [hikes]);

  // Filter hikes using the same filters selected in "Mapa a trasy" and sort OLDEST to NEWEST
  const filteredTrips = useMemo(() => {
    return hikes
      .filter((trip) => {
        const d =
          parseSafeDate(trip.rawDate) ||
          parseSafeDate(trip.date?.split('–')[0]) ||
          parseSafeDate(trip.date?.split('-')[0]);

        if (filterState.year !== 'all') {
          if (!d || d.getFullYear().toString() !== filterState.year) return false;
        }
        if (filterState.month !== 'all') {
          if (!d || (d.getMonth() + 1).toString() !== filterState.month) return false;
        }
        if (filterState.participant !== 'all') {
          if (
            !trip.participants ||
            !trip.participants.toLowerCase().includes(filterState.participant.toLowerCase())
          ) {
            return false;
          }
        }
        if (filterState.activity && filterState.activity !== 'all') {
          if (trip.activity !== filterState.activity) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dateA =
          parseSafeDate(a.rawDate) ||
          parseSafeDate(a.date?.split('–')[0]) ||
          parseSafeDate(a.date?.split('-')[0]) ||
          new Date(0);
        const dateB =
          parseSafeDate(b.rawDate) ||
          parseSafeDate(b.date?.split('–')[0]) ||
          parseSafeDate(b.date?.split('-')[0]) ||
          new Date(0);
        return dateA.getTime() - dateB.getTime();
      });
  }, [hikes, filterState]);

  // Evaluate milestones for the filtered trips
  const {
    evaluatedMilestones,
    completedMilestonesCount,
    milestonesByTripId,
    unmatchedCompletedMilestones,
    uncompletedMilestones,
  } = useMemo(() => {
    const enriched = enrichHikesForMilestones(filteredTrips, 'all', 'all');
    const allMilestones = evaluateMilestonesFromEnriched(enriched);
    const completed = allMilestones.filter((m) => m.isCompleted);
    const uncompleted = allMilestones.filter((m) => !m.isCompleted);

    const byTrip = new Map<string, MilestoneStatus[]>();
    const unmatched: MilestoneStatus[] = [];
    const tripIdSet = new Set(filteredTrips.map((t) => t.id));

    completed.forEach((m) => {
      if (m.completedTripId && tripIdSet.has(m.completedTripId)) {
        const list = byTrip.get(m.completedTripId) || [];
        list.push(m);
        byTrip.set(m.completedTripId, list);
      } else {
        unmatched.push(m);
      }
    });

    return {
      evaluatedMilestones: allMilestones,
      completedMilestonesCount: completed.length,
      milestonesByTripId: byTrip,
      unmatchedCompletedMilestones: unmatched,
      uncompletedMilestones: uncompleted,
    };
  }, [filteredTrips, lang]);

  // Pre-generate thumbnails for filtered trips
  const renderedItems = useMemo(() => {
    return filteredTrips.map((hike, index) => {
      const routes = hike.routes || hike.maps || [];
      let allCoords: Coordinate[] = [];
      routes.forEach((m) => {
        if (m.coordinates) allCoords = allCoords.concat(m.coordinates);
      });

      let shapeImg = '';
      let profileImg = '';

      if (allCoords.length > 0) {
        shapeImg = createShapeDataUrl(allCoords);

        const ptsWithEle = allCoords.filter(
          (p) => p.length >= 3 && typeof p[2] === 'number' && !isNaN(p[2])
        );
        if (ptsWithEle.length > 1) {
          let minE = Infinity;
          let maxE = -Infinity;
          ptsWithEle.forEach((p) => {
            const ele = p[2] as number;
            if (ele < minE) minE = ele;
            if (ele > maxE) maxE = ele;
          });
          profileImg = createProfileDataUrl(ptsWithEle, minE, maxE);
        }
      }

      return {
        hike,
        index: index + 1,
        shapeImg,
        profileImg,
        unlockedMilestones: milestonesByTripId.get(hike.id) || [],
      };
    });
  }, [filteredTrips, milestonesByTripId]);

  const totalKm = useMemo(() => {
    return filteredTrips.reduce((acc, h) => {
      const d = typeof h.distance === 'string' ? parseFloat(h.distance) : h.distance;
      return acc + (isNaN(d) ? 0 : d);
    }, 0);
  }, [filteredTrips]);

  const handleSavePdf = () => {
    if (filteredTrips.length === 0 && evaluatedMilestones.length === 0) {
      onNotify?.(
        t('Žádné trasy neodpovídají zvoleným filtrům.', 'No trails match the selected filters.'),
        'warning'
      );
      return;
    }
    setIsGeneratingPdf(true);
    setTimeout(() => {
      try {
        exportFilteredHikesToPdf(filteredTrips, filterState, {
          autoPrint: false,
          filename: `${
            isEn ? 'mountain-journal-report' : 'horsky-zapisnik-sestava'
          }-${new Date().toISOString().slice(0, 10)}.pdf`,
          milestones: evaluatedMilestones,
          lang,
        });
        onNotify?.(
          t(
            `PDF sestava (${filteredTrips.length} tras + milníky) byla uložena.`,
            `PDF report (${filteredTrips.length} trails + milestones) saved.`
          ),
          'success'
        );
      } catch (err) {
        console.error('PDF export error:', err);
        onNotify?.(
          t('Chyba při generování PDF souboru.', 'Failed to generate PDF file.'),
          'error'
        );
      } finally {
        setIsGeneratingPdf(false);
      }
    }, 50);
  };

  const handlePrint = () => {
    if (filteredTrips.length === 0 && evaluatedMilestones.length === 0) {
      onNotify?.(
        t('Žádné trasy neodpovídají zvoleným filtrům.', 'No trails match the selected filters.'),
        'warning'
      );
      return;
    }
    const t0 = Date.now();
    try {
      window.focus();
      window.print();
    } catch {
      // ignore
    }
    const elapsed = Date.now() - t0;
    // In sandboxed iframes where window.print() does not open a modal dialog,
    // automatically generate and download an auto-print PDF document.
    if (elapsed < 250) {
      setIsGeneratingPdf(true);
      setTimeout(() => {
        try {
          exportFilteredHikesToPdf(filteredTrips, filterState, {
            autoPrint: true,
            filename: `${
              isEn ? 'mountain-journal-print' : 'horsky-zapisnik-tisk'
            }-${new Date().toISOString().slice(0, 10)}.pdf`,
            milestones: evaluatedMilestones,
            lang,
          });
          onNotify?.(
            t(
              'Přímý tisk je v náhledovém okně omezen – byl stažen PDF dokument připravený k tisku.',
              'Direct printing is restricted in preview – a print-ready PDF document was downloaded.'
            ),
            'success'
          );
        } finally {
          setIsGeneratingPdf(false);
        }
      }, 50);
    }
  };

  const hasActiveFilter =
    filterState.year !== 'all' ||
    filterState.month !== 'all' ||
    filterState.participant !== 'all' ||
    (Boolean(filterState.activity) && filterState.activity !== 'all');

  const renderCompletedMilestoneCard = (milestone: MilestoneStatus) => (
    <div
      key={`milestone-${milestone.id}`}
      className="border-2 border-amber-400 rounded-2xl p-4 sm:p-5 bg-gradient-to-r from-amber-50/95 via-yellow-50/90 to-amber-50/95 break-inside-avoid shadow-xs relative overflow-hidden"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-amber-200/80 pb-2.5 mb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-500 text-white text-[11px] font-extrabold uppercase tracking-wider shadow-2xs">
            <Trophy className="w-3.5 h-3.5" />
            {t('Splněný milník', 'Completed Milestone')}
          </span>
          <span className="text-xs font-bold text-amber-900">
            {milestone.currentLabel}
          </span>
        </div>
        {milestone.completedDate && (
          <span className="text-xs font-bold text-amber-800 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-amber-600" />
            {t('Splněno:', 'Completed:')} {milestone.completedDate}
          </span>
        )}
      </div>

      <div className="flex items-start gap-3.5">
        <div className="w-12 h-12 rounded-2xl bg-white border-2 border-amber-300 flex items-center justify-center text-2xl shrink-0 shadow-2xs">
          {milestone.icon}
        </div>
        <div className="space-y-1 flex-1 min-w-0">
          <h4 className="text-base font-black text-slate-900 leading-snug">
            {milestone.title}
          </h4>
          <p className="text-xs font-semibold text-slate-700">
            {milestone.explanation}
          </p>
          {milestone.completedTripName && (
            <p className="text-xs font-bold text-emerald-800">
              {t('Pokořeno na trase:', 'Unlocked on trail:')} {milestone.completedTripName}
            </p>
          )}
          {milestone.humor && (
            <p className="text-xs italic text-amber-900/90 pt-1">
              {isEn ? `“${milestone.humor}”` : `„${milestone.humor}“`}
            </p>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="bg-white min-h-screen text-slate-900">
      {/* Top action bar - hidden on print */}
      <div className="no-print sticky top-0 z-50 bg-emerald-700 text-white shadow-md">
        <div className="max-w-5xl mx-auto p-3 px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={onBack}
            className="flex items-center gap-2 bg-white/15 hover:bg-white/25 text-white px-3.5 py-2 rounded-xl font-bold text-xs transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('Zpět na mapu', 'Back to Map')}</span>
          </button>

          <div className="text-center hidden md:block">
            <div className="font-extrabold text-sm">
              {t(
                `${brandName} – Tisková sestava a PDF`,
                `${brandName} – Print Report & PDF`
              )}
            </div>
            <div className="text-[11px] text-emerald-100">
              {t(
                `Chronologicky od nejstarší • ${filteredTrips.length} výšlapů (${totalKm.toFixed(1)} km) • Splněno ${completedMilestonesCount}/${evaluatedMilestones.length} milníků`,
                `Oldest to newest • ${filteredTrips.length} hikes (${totalKm.toFixed(1)} km) • ${completedMilestonesCount}/${evaluatedMilestones.length} milestones completed`
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSavePdf}
              disabled={isGeneratingPdf || (filteredTrips.length === 0 && evaluatedMilestones.length === 0)}
              className="flex items-center gap-2 bg-white hover:bg-emerald-50 disabled:opacity-60 text-emerald-800 px-4 py-2 rounded-xl font-extrabold text-xs shadow-md transition-all cursor-pointer"
            >
              <Download className="w-4 h-4 text-emerald-600" />
              <span>
                {isGeneratingPdf
                  ? t('Generuji PDF...', 'Generating PDF...')
                  : t('Uložit do PDF', 'Save as PDF')}
              </span>
            </button>

            <button
              onClick={handlePrint}
              disabled={isGeneratingPdf || (filteredTrips.length === 0 && evaluatedMilestones.length === 0)}
              className="flex items-center gap-2 bg-emerald-900/60 hover:bg-emerald-900/80 disabled:opacity-60 text-white border border-emerald-400/40 px-4 py-2 rounded-xl font-extrabold text-xs shadow-md transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>{t('Vytisknout', 'Print')}</span>
            </button>
          </div>
        </div>

        {/* Synchronized Filter Bar from Mapa a trasy */}
        <div className="bg-emerald-800/90 border-t border-emerald-600/50 px-4 sm:px-6 py-2.5">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-emerald-100 font-semibold">
              <Filter className="w-3.5 h-3.5 text-emerald-300" />
              <span>{t('Filtry sestavy (podle Mapy a tras):', 'Report filters (synced with Map & Trails):')}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                <label className="text-[11px] text-emerald-200 font-medium">{t('Rok:', 'Year:')}</label>
                <select
                  value={filterState.year}
                  onChange={(e) => onFilterChange({ year: e.target.value })}
                  className="bg-emerald-950/60 border border-emerald-500/40 text-white rounded-lg px-2.5 py-1 text-xs font-semibold outline-none"
                >
                  <option value="all">{t('Všechny', 'All')}</option>
                  {availableYears.map((y) => (
                    <option key={y} value={y.toString()}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <label className="text-[11px] text-emerald-200 font-medium">{t('Měsíc:', 'Month:')}</label>
                <select
                  value={filterState.month}
                  onChange={(e) => onFilterChange({ month: e.target.value })}
                  className="bg-emerald-950/60 border border-emerald-500/40 text-white rounded-lg px-2.5 py-1 text-xs font-semibold outline-none"
                >
                  <option value="all">{t('Všechny', 'All')}</option>
                  <option value="1">{t('Leden', 'January')}</option>
                  <option value="2">{t('Únor', 'February')}</option>
                  <option value="3">{t('Březen', 'March')}</option>
                  <option value="4">{t('Duben', 'April')}</option>
                  <option value="5">{t('Květen', 'May')}</option>
                  <option value="6">{t('Červen', 'June')}</option>
                  <option value="7">{t('Červenec', 'July')}</option>
                  <option value="8">{t('Srpen', 'August')}</option>
                  <option value="9">{t('Září', 'September')}</option>
                  <option value="10">{t('Říjen', 'October')}</option>
                  <option value="11">{t('Listopad', 'November')}</option>
                  <option value="12">{t('Prosinec', 'December')}</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <label className="text-[11px] text-emerald-200 font-medium">{t('Účastník:', 'Participant:')}</label>
                <select
                  value={filterState.participant}
                  onChange={(e) => onFilterChange({ participant: e.target.value })}
                  className="bg-emerald-950/60 border border-emerald-500/40 text-white rounded-lg px-2.5 py-1 text-xs font-semibold outline-none"
                >
                  <option value="all">{t('Všichni', 'All')}</option>
                  {availableParticipants.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <label className="text-[11px] text-emerald-200 font-medium">{t('Aktivita:', 'Activity:')}</label>
                <select
                  value={filterState.activity || 'all'}
                  onChange={(e) => onFilterChange({ activity: e.target.value })}
                  className="bg-emerald-950/60 border border-emerald-500/40 text-white rounded-lg px-2.5 py-1 text-xs font-semibold outline-none"
                >
                  <option value="all">{t('Všechny', 'All')}</option>
                  {ACTIVITY_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {isEn ? opt.labelEn : opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {hasActiveFilter && (
                <button
                  onClick={() =>
                    onFilterChange({ year: 'all', month: 'all', participant: 'all', activity: 'all' })
                  }
                  className="flex items-center gap-1 bg-white/15 hover:bg-white/25 text-white px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                  title={t('Zrušit všechny filtry', 'Reset all filters')}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{t('Všechny trasy', 'All trails')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Printable Document Body */}
      <div className="max-w-4xl mx-auto p-6 sm:p-10 space-y-6">
        {/* Title Header */}
        <div className="text-center space-y-1.5 border-b border-slate-200 pb-5">
          <div className="w-24 h-24 mx-auto rounded-full overflow-hidden flex items-center justify-center mb-2">
            <img
              src={logoBannerUrl}
              alt={`${brandName} logo`}
              className="w-full h-full object-cover scale-[1.08] mix-blend-multiply"
            />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            {brandFullName}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 font-semibold">
            {t(
              `Chronologický přehled výšlapů (od nejstaršího) a milníků • Celkem ${filteredTrips.length} tras (${totalKm.toFixed(1)} km) • Splněno ${completedMilestonesCount}/${evaluatedMilestones.length} milníků`,
              `Chronological overview of hikes (oldest to newest) & milestones • ${filteredTrips.length} trails (${totalKm.toFixed(1)} km) • ${completedMilestonesCount}/${evaluatedMilestones.length} milestones completed`
            )}
          </p>
          <p className="text-xs text-slate-500 font-medium">
            {formatFilterSummary(filterState, lang)}
          </p>
        </div>

        {/* Chronological list of hike cards + interleaved completed milestones */}
        {renderedItems.length === 0 ? (
          <div className="text-center py-12 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-slate-500 text-sm">
            {t('Žádné trasy neodpovídají zvoleným filtrům.', 'No trails match the selected filters.')}
          </div>
        ) : (
          <div className="space-y-5">
            {renderedItems.map(({ hike, index, shapeImg, profileImg, unlockedMilestones }) => (
              <React.Fragment key={hike.id}>
                {/* Hike Card */}
                <div className="border border-slate-200 rounded-2xl p-4 sm:p-5 bg-white break-inside-avoid space-y-3 shadow-2xs">
                  <div className="flex items-baseline justify-between border-b border-slate-100 pb-2.5">
                    <h3 className="text-base font-bold text-slate-900">
                      {index}. {hike.name}
                    </h3>
                    <span className="text-xs text-slate-500 font-medium flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-stone-400" />
                      {getDisplayDateRange(hike)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                    <span className="flex items-center gap-1 font-semibold text-emerald-800">
                      <Route className="w-3.5 h-3.5 text-emerald-600" />
                      {t('Vzdálenost:', 'Distance:')} {hike.distance} km
                    </span>
                    {hike.participants && (
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-stone-400" />
                        {t('Účastníci:', 'Participants:')} {hike.participants}
                      </span>
                    )}
                  </div>

                  {/* Thumbnails row */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {/* Shape preview */}
                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 text-center">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                        {t('Tvar trasy', 'Route shape')}
                      </div>
                      {shapeImg ? (
                        <img
                          src={shapeImg}
                          alt={t('Tvar trasy', 'Route shape')}
                          className="max-h-28 mx-auto rounded-lg object-contain"
                        />
                      ) : (
                        <div className="h-24 flex items-center justify-center text-xs text-slate-400 italic">
                          {t('Bez mapových bodů', 'No map points')}
                        </div>
                      )}
                    </div>

                    {/* Elevation profile preview */}
                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 text-center">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                        {t('Výškový profil', 'Elevation profile')}
                      </div>
                      {profileImg ? (
                        <img
                          src={profileImg}
                          alt={t('Výškový profil', 'Elevation profile')}
                          className="max-h-28 mx-auto rounded-lg object-contain"
                        />
                      ) : (
                        <div className="h-24 flex items-center justify-center text-xs text-slate-400 italic">
                          {t('Bez výškových dat', 'No elevation data')}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Note if present */}
                  {hike.note && (
                    <div className="text-xs text-slate-600 italic bg-slate-50 p-2.5 rounded-lg border-l-2 border-emerald-500">
                      {hike.note}
                    </div>
                  )}
                </div>

                {/* Milestones unlocked on this hike (interleaved chronologically by completion date) */}
                {unlockedMilestones.map((m) => renderCompletedMilestoneCard(m))}
              </React.Fragment>
            ))}

            {/* Fallback for any completed milestones not tied to a specific rendered trip ID */}
            {unmatchedCompletedMilestones.map((m) => renderCompletedMilestoneCard(m))}
          </div>
        )}

        {/* Uncompleted Milestones at the end ("Nesplněné milníky") */}
        {uncompletedMilestones.length > 0 && (
          <div className="pt-6 border-t-2 border-slate-200 space-y-4">
            <div className="flex items-center justify-between bg-slate-100 border border-slate-200 rounded-2xl px-4 py-3 break-inside-avoid">
              <div className="flex items-center gap-2.5">
                <Target className="w-5 h-5 text-slate-600" />
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-800">
                    {t('Nesplněné milníky', 'Upcoming milestones')} ({uncompletedMilestones.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    {t(
                      'Milníky, které na své pokoření teprve čekají',
                      'Milestones waiting to be unlocked'
                    )}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {uncompletedMilestones.map((m) => (
                <div
                  key={m.id}
                  className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/80 break-inside-avoid space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-xl shrink-0 opacity-80">{m.icon}</span>
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-800 truncate">
                          {m.title}
                        </h4>
                        <p className="text-[11px] text-slate-500 leading-tight">
                          {m.explanation}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-extrabold text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-md shrink-0">
                      {Math.round(m.progressPct)} %
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all"
                      style={{ width: `${Math.max(0, Math.min(100, m.progressPct))}%` }}
                    />
                  </div>

                  <div className="flex flex-col gap-0.5 text-[11px]">
                    <span className="font-semibold text-slate-700">{m.currentLabel}</span>
                    <span className="text-slate-500">{m.remainingLabel}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
