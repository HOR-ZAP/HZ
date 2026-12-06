import React, { useMemo, useState } from 'react';
import {
  Trophy,
  Filter,
  CheckCircle2,
  Clock,
  Calendar,
  Footprints,
  Mountain,
  Flame,
  RotateCcw,
  Sparkles,
  MapPin,
} from 'lucide-react';
import { Hike } from '../types';
import { parseSafeDate } from '../utils/dateUtils';
import {
  enrichHikesForMilestones,
  evaluateMilestonesFromEnriched,
  MilestoneStatus,
} from '../utils/milestonesUtils';
import { useLanguage } from '../i18n/LanguageContext';

interface MilestonesViewProps {
  hikes: Hike[];
  onSelectTripOnMap: (tripId: string) => void;
}

export const MilestonesView: React.FC<MilestonesViewProps> = ({ hikes, onSelectTripOnMap }) => {
  const { t, lang, isEn } = useLanguage();

  // Independent filters for Milestones (default to current calendar year)
  const currentCalendarYear = new Date().getFullYear();
  const [filterYear, setFilterYear] = useState<string>(currentCalendarYear.toString());
  const [filterParticipant, setFilterParticipant] = useState<string>('all');
  const [filterActivity, setFilterActivity] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'completed' | 'pending'>('all');

  // Extract available years and participants from all hikes
  const { availableYears, availableParticipants } = useMemo(() => {
    const years = new Set<number>([currentCalendarYear]);
    const parts = new Set<string>();

    hikes.forEach((h) => {
      const d =
        parseSafeDate(h.rawDate) ||
        parseSafeDate(h.date?.split('–')[0]) ||
        parseSafeDate(h.date?.split('-')[0]);
      if (d && !isNaN(d.getFullYear())) years.add(d.getFullYear());
      if (h.participants) {
        h.participants.split(',').forEach((p) => {
          const clean = p.trim();
          if (clean) parts.add(clean);
        });
      }
    });

    return {
      availableYears: Array.from(years).sort((a, b) => b - a),
      availableParticipants: Array.from(parts).sort(),
    };
  }, [hikes, currentCalendarYear]);

  // Filter hikes independently and enrich chronologically
  const enrichedHikes = useMemo(
    () =>
      enrichHikesForMilestones(hikes, filterYear, filterParticipant, filterActivity, lang),
    [hikes, filterYear, filterParticipant, filterActivity, lang]
  );

  // Evaluate all 31 bilingual milestones
  const milestones = useMemo<MilestoneStatus[]>(
    () => evaluateMilestonesFromEnriched(enrichedHikes, lang),
    [enrichedHikes, lang]
  );

  // Filter milestones by status if selected
  const visibleMilestones = useMemo(() => {
    if (filterStatus === 'completed') return milestones.filter((m) => m.isCompleted);
    if (filterStatus === 'pending') return milestones.filter((m) => !m.isCompleted);
    return milestones;
  }, [milestones, filterStatus]);

  const completedCount = useMemo(
    () => milestones.filter((m) => m.isCompleted).length,
    [milestones]
  );

  const categories = [
    {
      id: 'distance' as const,
      title: t('1. Kilometrové výzvy (Vzdálenost)', '1. Distance Challenges'),
      subtitle: t(
        'Od prvního puchýře až po mezinárodní migraci',
        'From your first blister to cross-continental migration'
      ),
      icon: Footprints,
      accent: 'from-emerald-600 to-teal-600',
      badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    {
      id: 'elevation' as const,
      title: t('2. Výškové milníky (Převýšení & Stoupání)', '2. Elevation & Climbing Milestones'),
      subtitle: t(
        'Vertikální metry, hřebeny a dotek stratosféry',
        'Vertical meters, mountain ridges, and touching the stratosphere'
      ),
      icon: Mountain,
      accent: 'from-indigo-600 to-sky-600',
      badgeBg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    },
    {
      id: 'activity' as const,
      title: t('3. Časové a sezónní milníky (Aktivita)', '3. Seasonal & Consistency Milestones'),
      subtitle: t(
        'Roční období, vícedenní přechody a železná pravidelnost',
        'All four seasons, multi-day traverses, and unstoppable streaks'
      ),
      icon: Flame,
      accent: 'from-amber-600 to-orange-600',
      badgeBg: 'bg-amber-50 text-amber-800 border-amber-200',
    },
  ];

  const hasCustomFilter =
    filterYear !== currentCalendarYear.toString() ||
    filterParticipant !== 'all' ||
    filterActivity !== 'all' ||
    filterStatus !== 'all';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-7">
      {/* Top Header & Independent Filter Bar */}
      <div className="bg-white rounded-3xl border border-stone-200/90 shadow-xs p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 to-emerald-600 text-white flex items-center justify-center shadow-md shrink-0">
              <Trophy className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-stone-900 tracking-tight">
                {t('Horské milníky a výzvy', 'Mountain Milestones & Challenges')}
              </h1>
              <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
                {t(
                  'Přehled splněných trofejí, datumů dosažení a zbývajících cílů',
                  'Overview of unlocked trophies, achievement dates, and upcoming goals'
                )}
              </p>
            </div>
          </div>

          {/* Overall Progress Pill */}
          <div className="bg-stone-50 border border-stone-200/80 rounded-2xl p-3.5 sm:px-5 flex items-center gap-4">
            <div className="flex-1 min-w-[140px]">
              <div className="flex items-center justify-between text-xs font-bold text-stone-700 mb-1.5">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>{t('Celkový postup', 'Overall progress')}</span>
                </span>
                <span className="text-emerald-700 font-extrabold">
                  {completedCount} / {milestones.length} (
                  {Math.round((completedCount / milestones.length) * 100)} %)
                </span>
              </div>
              <div className="w-full h-2.5 bg-stone-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all duration-500"
                  style={{ width: `${(completedCount / milestones.length) * 100}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Independent Filters */}
        <div className="pt-4 border-t border-stone-100 flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-400 mr-1 self-center">
              <Filter className="w-3.5 h-3.5 text-emerald-600" />
              <span>{t('Nezávislé filtry milníků:', 'Milestone filters:')}</span>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-stone-500 mb-1">
                {t('Rok', 'Year')}
              </label>
              <select
                value={filterYear}
                onChange={(e) => setFilterYear(e.target.value)}
                className="bg-stone-50 hover:bg-stone-100/80 border border-stone-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-stone-800 outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              >
                <option value="all">{t('Všechny roky', 'All years')}</option>
                {availableYears.map((y) => (
                  <option key={y} value={y.toString()}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-stone-500 mb-1">
                {t('Účastník', 'Participant')}
              </label>
              <select
                value={filterParticipant}
                onChange={(e) => setFilterParticipant(e.target.value)}
                className="bg-stone-50 hover:bg-stone-100/80 border border-stone-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-stone-800 outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              >
                <option value="all">{t('Všichni účastníci', 'All participants')}</option>
                {availableParticipants.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-stone-500 mb-1">
                {t('Aktivita', 'Activity')}
              </label>
              <select
                value={filterActivity}
                onChange={(e) => setFilterActivity(e.target.value)}
                className="bg-stone-50 hover:bg-stone-100/80 border border-stone-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-stone-800 outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              >
                <option value="all">{t('Všechny aktivity', 'All activities')}</option>
                <option value="hiking">{t('Turistika', 'Hiking')}</option>
                <option value="running">{t('Běh', 'Running')}</option>
                <option value="cycling">{t('Kolo', 'Cycling')}</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-stone-500 mb-1">
                {t('Stav milníku', 'Status')}
              </label>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as 'all' | 'completed' | 'pending')}
                className="bg-stone-50 hover:bg-stone-100/80 border border-stone-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-stone-800 outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              >
                <option value="all">
                  {t('Všechny', 'All')} ({milestones.length})
                </option>
                <option value="completed">
                  {t('Splněné', 'Completed')} ({completedCount})
                </option>
                <option value="pending">
                  {t('Nesplněné', 'Pending')} ({milestones.length - completedCount})
                </option>
              </select>
            </div>

            {hasCustomFilter && (
              <button
                type="button"
                onClick={() => {
                  setFilterYear(currentCalendarYear.toString());
                  setFilterParticipant('all');
                  setFilterActivity('all');
                  setFilterStatus('all');
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('Resetovat filtry', 'Reset filters')}</span>
              </button>
            )}
          </div>

          <div className="text-xs text-stone-500 font-medium">
            {t('Hodnoceno z', 'Evaluated from')}{' '}
            <span className="font-bold text-stone-800">{enrichedHikes.length}</span>{' '}
            {t('výšlapů', 'hikes')}
          </div>
        </div>
      </div>

      {/* Categories */}
      {categories.map((cat) => {
        const catItems = visibleMilestones.filter((m) => m.category === cat.id);
        const allCatItems = milestones.filter((m) => m.category === cat.id);
        const catCompleted = allCatItems.filter((m) => m.isCompleted).length;
        const CatIcon = cat.icon;

        if (catItems.length === 0) return null;

        return (
          <section key={cat.id} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-3">
                <div
                  className={`w-9 h-9 rounded-xl bg-gradient-to-tr ${cat.accent} text-white flex items-center justify-center shadow-xs`}
                >
                  <CatIcon className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-stone-900">{cat.title}</h2>
                  <p className="text-xs text-stone-500">{cat.subtitle}</p>
                </div>
              </div>

              <span
                className={`text-xs font-extrabold px-3 py-1 rounded-full border ${cat.badgeBg}`}
              >
                {t(`Splněno ${catCompleted} z ${allCatItems.length}`, `Completed ${catCompleted} of ${allCatItems.length}`)}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {catItems.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between transition-all ${
                    m.isCompleted
                      ? 'bg-white border-emerald-300/90 shadow-sm ring-1 ring-emerald-500/10'
                      : 'bg-white/80 border-stone-200/90 opacity-90 hover:opacity-100'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Top Row: Emoji + Title + Status Badge */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-11 h-11 rounded-2xl flex items-center justify-center text-2xl shrink-0 border ${
                            m.isCompleted
                              ? 'bg-emerald-50 border-emerald-200 shadow-2xs'
                              : 'bg-stone-100 border-stone-200 grayscale opacity-75'
                          }`}
                        >
                          {m.icon}
                        </div>
                        <div>
                          <h3 className="font-extrabold text-sm sm:text-[15px] text-stone-900 leading-snug">
                            {m.title}
                          </h3>
                          <p className="text-xs font-semibold text-stone-600 mt-0.5">
                            {m.explanation}
                          </p>
                        </div>
                      </div>

                      {m.isCompleted ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>{t('Splněno', 'Done')}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-stone-100 text-stone-500 border border-stone-200 shrink-0">
                          <Clock className="w-3 h-3 text-stone-400" />
                          <span>{t('Výzva', 'Challenge')}</span>
                        </span>
                      )}
                    </div>

                    {/* Humorous Note */}
                    <div
                      className={`text-xs italic p-3 rounded-xl border-l-3 leading-relaxed ${
                        m.isCompleted
                          ? 'bg-emerald-50/50 text-stone-700 border-emerald-500'
                          : 'bg-stone-50 text-stone-500 border-stone-300'
                      }`}
                    >
                      {isEn ? `"${m.humor}"` : `„${m.humor}“`}
                    </div>
                  </div>

                  {/* Bottom Progress & Completion / Remaining Info */}
                  <div className="pt-4 mt-4 border-t border-stone-100 space-y-2">
                    {/* Progress Bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-stone-600">{m.currentLabel}</span>
                        <span className={m.isCompleted ? 'text-emerald-700' : 'text-stone-500'}>
                          {Math.round(m.progressPct)} %
                        </span>
                      </div>
                      <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden border border-stone-200/60">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            m.isCompleted
                              ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                              : 'bg-gradient-to-r from-amber-400 to-orange-500'
                          }`}
                          style={{ width: `${Math.max(m.progressPct > 0 ? 4 : 0, m.progressPct)}%` }}
                        />
                      </div>
                    </div>

                    {/* Fulfilled Date & Trip OR Remaining */}
                    {m.isCompleted ? (
                      <div className="bg-emerald-50/80 border border-emerald-200/70 rounded-xl p-2.5 text-[11px] space-y-1">
                        <div className="flex items-center justify-between gap-2 text-emerald-900 font-bold">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>
                              {t('Splněno:', 'Completed:')} {m.completedDate || t('Ano', 'Yes')}
                            </span>
                          </span>
                        </div>
                        {m.completedTripName && (
                          <div className="flex items-center justify-between gap-2 text-stone-600">
                            <span className="truncate" title={m.completedTripName}>
                              {t('Výšlap:', 'Hike:')}{' '}
                              <strong className="text-stone-800">{m.completedTripName}</strong>
                            </span>
                            {m.completedTripId && (
                              <button
                                type="button"
                                onClick={() => onSelectTripOnMap(m.completedTripId!)}
                                className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 shrink-0 cursor-pointer hover:underline"
                                title={t('Zobrazit tuto trasu na mapě', 'Show this route on map')}
                              >
                                <MapPin className="w-3 h-3" />
                                <span>{t('Mapa', 'Map')}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="bg-amber-50/70 border border-amber-200/70 rounded-xl p-2.5 text-[11px] text-amber-900 font-semibold flex items-start gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span>{m.remainingLabel}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
};
