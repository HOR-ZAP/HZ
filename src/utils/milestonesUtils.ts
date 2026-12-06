import { Hike } from '../types';
import {
  calculateDistanceKm,
  getSegmentDistanceKm,
  isTransferStep,
  getEffectiveHikeDistanceKm,
} from './gpxParser';
import { parseSafeDate, formatCzechDate, getDisplayDateRange } from './dateUtils';
import { Language, getStoredLanguage } from '../i18n/LanguageContext';

export interface DailySegmentMetric {
  distKm: number;
  ascentM: number;
  label: string;
}

export interface EnrichedHike {
  hike: Hike;
  distKm: number;
  ascentM: number;
  dailySegments: DailySegmentMetric[];
  maxDailyDistKm: number;
  maxDailyAscentM: number;
  maxEleM: number;
  startDate: Date;
  endDate: Date;
  durationDays: number;
  activeDates: Date[];
}

export interface MilestoneStatus {
  id: string;
  category: 'distance' | 'elevation' | 'activity';
  icon: string;
  title: string;
  explanation: string;
  humor: string;
  isCompleted: boolean;
  completedDate?: string;
  completedTripName?: string;
  completedTripId?: string;
  progressPct: number;
  currentLabel: string;
  remainingLabel: string;
}

const MONTH_NAMES_CZ = [
  'Leden',
  'Únor',
  'Březen',
  'Duben',
  'Květen',
  'Červen',
  'Červenec',
  'Srpen',
  'Září',
  'Říjen',
  'Listopad',
  'Prosinec',
];

const MONTH_NAMES_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function getMondayKey(d: Date): number {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0, 0);
  const day = copy.getDay();
  const diff = copy.getDate() - day + (day === 0 ? -6 : 1);
  copy.setDate(diff);
  return copy.getTime();
}

function toDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function enrichHikesForMilestones(
  hikes: Hike[],
  filterYear: string = 'all',
  filterParticipant: string = 'all',
  filterActivity: string = 'all',
  lang?: Language
): EnrichedHike[] {
  const effectiveLang = lang ?? getStoredLanguage();
  const isEn = effectiveLang === 'en';

  const matching = hikes.filter((trip) => {
    const d =
      parseSafeDate(trip.rawDate) ||
      parseSafeDate(trip.date?.split('–')[0]) ||
      parseSafeDate(trip.date?.split('-')[0]);

    if (filterYear !== 'all') {
      if (!d || d.getFullYear().toString() !== filterYear) return false;
    }
    if (filterParticipant !== 'all') {
      if (!trip.participants) return false;
      const parts = trip.participants
        .split(',')
        .map((p) => p.trim().toLowerCase())
        .filter(Boolean);
      if (!parts.includes(filterParticipant.trim().toLowerCase())) {
        return false;
      }
    }
    if (filterActivity !== 'all') {
      if (trip.activity !== filterActivity) return false;
    }
    return true;
  });

  const mapped: EnrichedHike[] = matching.map((trip) => {
    const startD =
      parseSafeDate(trip.rawDate) ||
      parseSafeDate(trip.date?.split('–')[0]) ||
      parseSafeDate(trip.date?.split(' - ')[0]) ||
      new Date(0);

    let endD =
      parseSafeDate(trip.endDate) ||
      parseSafeDate(trip.dateTo) ||
      parseSafeDate(trip.date?.split('–')[1]) ||
      parseSafeDate(trip.date?.split(' - ')[1]) ||
      new Date(startD);

    if (isNaN(endD.getTime()) || endD < startD) {
      endD = new Date(startD);
    }

    const normStart = new Date(startD.getFullYear(), startD.getMonth(), startD.getDate(), 12, 0, 0);
    const normEnd = new Date(endD.getFullYear(), endD.getMonth(), endD.getDate(), 12, 0, 0);

    const diffDays =
      normStart.getTime() > 0
        ? Math.max(1, Math.round((normEnd.getTime() - normStart.getTime()) / 86400000) + 1)
        : 1;

    const activeDates: Date[] = [];
    if (normStart.getTime() > 0 && diffDays <= 60) {
      const cur = new Date(normStart);
      while (cur <= normEnd) {
        activeDates.push(new Date(cur));
        cur.setDate(cur.getDate() + 1);
      }
    } else if (normStart.getTime() > 0) {
      activeDates.push(normStart);
    }

    let distKm = getEffectiveHikeDistanceKm(trip);
    if (isNaN(distKm)) distKm = 0;

    let ascentM = 0;
    let maxEleM = 0;
    let calcDistKm = 0;

    const routes = trip.routes || trip.maps || [];
    const isMultiDayTrip = diffDays > 1 || routes.length > 1;
    const dailySegments: DailySegmentMetric[] = [];

    routes.forEach((m, mIdx) => {
      let segAsc = 0;
      if (m.coordinates && m.coordinates.length > 0) {
        for (let i = 0; i < m.coordinates.length; i++) {
          const pt = m.coordinates[i];
          const ele = pt.length >= 3 && typeof pt[2] === 'number' && !isNaN(pt[2]) ? pt[2] : null;
          if (ele !== null && ele > maxEleM) {
            maxEleM = ele;
          }
          if (i > 0) {
            const prev = m.coordinates[i - 1];
            if (isTransferStep(prev, pt, false)) continue;
            calcDistKm += calculateDistanceKm(prev[0], prev[1], pt[0], pt[1]);
            const prevEle =
              prev.length >= 3 && typeof prev[2] === 'number' && !isNaN(prev[2]) ? prev[2] : null;
            if (ele !== null && prevEle !== null && ele > prevEle) {
              const diffEle = ele - prevEle;
              ascentM += diffEle;
              segAsc += diffEle;
            }
          }
        }
      }

      if (!isMultiDayTrip || routes.length > 1) {
        const segDist =
          getSegmentDistanceKm(m, routes.length, isMultiDayTrip ? undefined : trip.distance) ?? 0;
        const segLabel =
          routes.length > 1
            ? `${trip.name} (${isEn ? 'Leg' : 'Úsek'} ${mIdx + 1})`
            : trip.name;
        dailySegments.push({
          distKm: segDist,
          ascentM: segAsc,
          label: segLabel,
        });
      }
    });

    if (distKm === 0 && calcDistKm > 0) {
      distKm = calcDistKm;
    }

    if (!isMultiDayTrip && dailySegments.length === 0) {
      dailySegments.push({
        distKm,
        ascentM,
        label: trip.name,
      });
    }

    const maxDailyDistKm = dailySegments.reduce((max, s) => Math.max(max, s.distKm), 0);
    const maxDailyAscentM = dailySegments.reduce((max, s) => Math.max(max, s.ascentM), 0);

    return {
      hike: trip,
      distKm,
      ascentM,
      dailySegments,
      maxDailyDistKm,
      maxDailyAscentM,
      maxEleM,
      startDate: normStart,
      endDate: normEnd,
      durationDays: diffDays,
      activeDates,
    };
  });

  mapped.sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
  return mapped;
}

export function evaluateMilestonesFromEnriched(
  enrichedHikes: EnrichedHike[],
  lang?: Language
): MilestoneStatus[] {
  const effectiveLang = lang ?? getStoredLanguage();
  const isEn = effectiveLang === 'en';
  const locale = isEn ? 'en-US' : 'cs-CZ';
  const t = (cs: string, en: string) => (isEn ? en : cs);
  const monthNames = isEn ? MONTH_NAMES_EN : MONTH_NAMES_CZ;

  const totalKm = enrichedHikes.reduce((acc, h) => acc + h.distKm, 0);
  const totalAscent = enrichedHikes.reduce((acc, h) => acc + h.ascentM, 0);
  const maxSingleKm = enrichedHikes.reduce((max, h) => Math.max(max, h.maxDailyDistKm), 0);
  const maxSingleAscent = enrichedHikes.reduce((max, h) => Math.max(max, h.maxDailyAscentM), 0);
  const maxElevationPoint = enrichedHikes.reduce((max, h) => Math.max(max, h.maxEleM), 0);
  const maxDurationDays = enrichedHikes.reduce((max, h) => Math.max(max, h.durationDays), 0);

  const evalCumulativeKm = (
    id: string,
    icon: string,
    title: string,
    explanation: string,
    humor: string,
    targetKm: number
  ): MilestoneStatus => {
    let runningKm = 0;
    let unlockedBy: EnrichedHike | null = null;
    for (const item of enrichedHikes) {
      runningKm += item.distKm;
      if (runningKm >= targetKm && !unlockedBy) {
        unlockedBy = item;
        break;
      }
    }
    const isCompleted = unlockedBy !== null;
    const pct = Math.min(100, (totalKm / targetKm) * 100);
    const remaining = Math.max(0, targetKm - totalKm);

    return {
      id,
      category: 'distance',
      icon,
      title,
      explanation,
      humor,
      isCompleted,
      completedDate: unlockedBy ? getDisplayDateRange(unlockedBy.hike) : undefined,
      completedTripName: unlockedBy?.hike.name,
      completedTripId: unlockedBy?.hike.id,
      progressPct: pct,
      currentLabel: `${totalKm.toFixed(1)} / ${targetKm} km`,
      remainingLabel: isCompleted
        ? t(`Splněno (${totalKm.toFixed(1)} km celkem)`, `Completed (${totalKm.toFixed(1)} km total)`)
        : t(`Zbývá ještě ${remaining.toFixed(1)} km`, `${remaining.toFixed(1)} km to go`),
    };
  };

  const evalSingleKm = (
    id: string,
    icon: string,
    title: string,
    explanation: string,
    humor: string,
    targetKm: number
  ): MilestoneStatus => {
    let unlockedBy: EnrichedHike | null = null;
    let unlockedSegment: DailySegmentMetric | null = null;

    for (const h of enrichedHikes) {
      const seg = h.dailySegments.find((s) => s.distKm > targetKm);
      if (seg) {
        unlockedBy = h;
        unlockedSegment = seg;
        break;
      }
    }

    const isCompleted = unlockedBy !== null && unlockedSegment !== null;
    const pct = isCompleted ? 100 : Math.min(99, (maxSingleKm / targetKm) * 100);
    const diff = Math.max(0.1, targetKm - maxSingleKm);

    return {
      id,
      category: 'distance',
      icon,
      title,
      explanation,
      humor,
      isCompleted,
      completedDate: unlockedBy ? getDisplayDateRange(unlockedBy.hike) : undefined,
      completedTripName:
        unlockedBy && unlockedSegment
          ? `${unlockedSegment.label} (${unlockedSegment.distKm.toFixed(1)} km)`
          : undefined,
      completedTripId: unlockedBy?.hike.id,
      progressPct: pct,
      currentLabel: t(
        `Nejdelší denní trasa: ${maxSingleKm.toFixed(1)} / ${targetKm} km`,
        `Longest single-day route: ${maxSingleKm.toFixed(1)} / ${targetKm} km`
      ),
      remainingLabel:
        isCompleted && unlockedSegment
          ? t(
              `Splněno denní trasou ${unlockedSegment.distKm.toFixed(1)} km`,
              `Completed with a ${unlockedSegment.distKm.toFixed(1)} km day route`
            )
          : t(
              `V jednom dni chybí ještě ${diff.toFixed(1)} km (nejdelší denní zatím ${maxSingleKm.toFixed(1)} km)`,
              `Need ${diff.toFixed(1)} km more in a single day (best so far: ${maxSingleKm.toFixed(1)} km)`
            ),
    };
  };

  const evalSingleAscent = (
    id: string,
    icon: string,
    title: string,
    explanation: string,
    humor: string,
    targetM: number
  ): MilestoneStatus => {
    let unlockedBy: EnrichedHike | null = null;
    let unlockedSegment: DailySegmentMetric | null = null;

    for (const h of enrichedHikes) {
      const seg = h.dailySegments.find((s) => s.ascentM > targetM);
      if (seg) {
        unlockedBy = h;
        unlockedSegment = seg;
        break;
      }
    }

    const isCompleted = unlockedBy !== null && unlockedSegment !== null;
    const pct = isCompleted ? 100 : Math.min(99, (maxSingleAscent / targetM) * 100);
    const diff = Math.max(1, Math.ceil(targetM - maxSingleAscent));

    return {
      id,
      category: 'elevation',
      icon,
      title,
      explanation,
      humor,
      isCompleted,
      completedDate: unlockedBy ? getDisplayDateRange(unlockedBy.hike) : undefined,
      completedTripName:
        unlockedBy && unlockedSegment
          ? `${unlockedSegment.label} (+${Math.round(unlockedSegment.ascentM)} m)`
          : undefined,
      completedTripId: unlockedBy?.hike.id,
      progressPct: pct,
      currentLabel: t(
        `Max. denní stoupání: ${Math.round(maxSingleAscent).toLocaleString(locale)} / ${targetM.toLocaleString(locale)} m`,
        `Max daily ascent: ${Math.round(maxSingleAscent).toLocaleString(locale)} / ${targetM.toLocaleString(locale)} m`
      ),
      remainingLabel:
        isCompleted && unlockedSegment
          ? t(
              `Splněno denním stoupáním +${Math.round(unlockedSegment.ascentM)} m`,
              `Completed with +${Math.round(unlockedSegment.ascentM)} m daily ascent`
            )
          : t(
              `V jednom dni chybí ještě ${diff.toLocaleString(locale)} m stoupání`,
              `Need ${diff.toLocaleString(locale)} m more ascent in a single day`
            ),
    };
  };

  const evalCumulativeAscent = (
    id: string,
    icon: string,
    title: string,
    explanation: string,
    humor: string,
    targetM: number
  ): MilestoneStatus => {
    let runningAsc = 0;
    let unlockedBy: EnrichedHike | null = null;
    for (const item of enrichedHikes) {
      runningAsc += item.ascentM;
      if (runningAsc >= targetM && !unlockedBy) {
        unlockedBy = item;
        break;
      }
    }
    const isCompleted = unlockedBy !== null;
    const pct = Math.min(100, (totalAscent / targetM) * 100);
    const remaining = Math.max(0, Math.ceil(targetM - totalAscent));

    return {
      id,
      category: 'elevation',
      icon,
      title,
      explanation,
      humor,
      isCompleted,
      completedDate: unlockedBy ? getDisplayDateRange(unlockedBy.hike) : undefined,
      completedTripName: unlockedBy?.hike.name,
      completedTripId: unlockedBy?.hike.id,
      progressPct: pct,
      currentLabel: `${Math.round(totalAscent).toLocaleString(locale)} / ${targetM.toLocaleString(locale)} m`,
      remainingLabel: isCompleted
        ? t(
            `Splněno (${Math.round(totalAscent).toLocaleString(locale)} m celkem)`,
            `Completed (${Math.round(totalAscent).toLocaleString(locale)} m total)`
          )
        : t(
            `Zbývá nastoupat ještě ${remaining.toLocaleString(locale)} m`,
            `${remaining.toLocaleString(locale)} m of ascent remaining`
          ),
    };
  };

  const evalPeakAltitude = (
    id: string,
    icon: string,
    title: string,
    explanation: string,
    humor: string,
    targetM: number
  ): MilestoneStatus => {
    const unlockedBy = enrichedHikes.find((h) => h.maxEleM > targetM) || null;
    const isCompleted = unlockedBy !== null;
    const pct = isCompleted ? 100 : Math.min(99, (maxElevationPoint / targetM) * 100);
    const diff = Math.max(1, Math.ceil(targetM - maxElevationPoint));
    const unit = t('m n. m.', 'm a.s.l.');

    return {
      id,
      category: 'elevation',
      icon,
      title,
      explanation,
      humor,
      isCompleted,
      completedDate: unlockedBy ? getDisplayDateRange(unlockedBy.hike) : undefined,
      completedTripName: unlockedBy
        ? `${unlockedBy.hike.name} (${Math.round(unlockedBy.maxEleM)} ${unit})`
        : undefined,
      completedTripId: unlockedBy?.hike.id,
      progressPct: pct,
      currentLabel: t(
        `Nejvyšší bod: ${Math.round(maxElevationPoint).toLocaleString(locale)} / ${targetM.toLocaleString(locale)} m n. m.`,
        `Highest point: ${Math.round(maxElevationPoint).toLocaleString(locale)} / ${targetM.toLocaleString(locale)} m a.s.l.`
      ),
      remainingLabel: isCompleted
        ? t(
            `Splněno výstupem do ${Math.round(unlockedBy.maxEleM)} m n. m.`,
            `Completed by reaching ${Math.round(unlockedBy.maxEleM)} m a.s.l.`
          )
        : t(
            `Zbývá vystoupat o ${diff.toLocaleString(locale)} výškových metrů výše`,
            `Need to climb ${diff.toLocaleString(locale)} vertical meters higher`
          ),
    };
  };

  const evalSeasonalMonths = (
    id: string,
    icon: string,
    title: string,
    explanation: string,
    humor: string,
    allowedMonthsZeroBased: number[],
    monthDesc: string
  ): MilestoneStatus => {
    const unlockedBy =
      enrichedHikes.find((h) =>
        h.activeDates.some((d) => allowedMonthsZeroBased.includes(d.getMonth()))
      ) || null;
    const isCompleted = unlockedBy !== null;

    return {
      id,
      category: 'activity',
      icon,
      title,
      explanation,
      humor,
      isCompleted,
      completedDate: unlockedBy ? getDisplayDateRange(unlockedBy.hike) : undefined,
      completedTripName: unlockedBy?.hike.name,
      completedTripId: unlockedBy?.hike.id,
      progressPct: isCompleted ? 100 : 0,
      currentLabel: isCompleted ? t('1 / 1 výšlap', '1 / 1 hike') : t('0 / 1 výšlap', '0 / 1 hike'),
      remainingLabel: isCompleted
        ? t('Splněno v požadovaném období', 'Completed in the required season')
        : t(`Zbývá: 1 výšlap ${monthDesc}`, `Remaining: 1 hike ${monthDesc}`),
    };
  };

  const evalMultiDay = (
    id: string,
    icon: string,
    title: string,
    explanation: string,
    humor: string,
    minDays: number
  ): MilestoneStatus => {
    const unlockedBy = enrichedHikes.find((h) => h.durationDays >= minDays) || null;
    const isCompleted = unlockedBy !== null;
    const pct = isCompleted ? 100 : Math.min(95, (maxDurationDays / minDays) * 100);
    const missingDays = Math.max(1, minDays - maxDurationDays);

    return {
      id,
      category: 'activity',
      icon,
      title,
      explanation,
      humor,
      isCompleted,
      completedDate: unlockedBy ? getDisplayDateRange(unlockedBy.hike) : undefined,
      completedTripName: unlockedBy
        ? `${unlockedBy.hike.name} (${unlockedBy.durationDays} ${
            isEn
              ? unlockedBy.durationDays === 1
                ? 'day'
                : 'days'
              : unlockedBy.durationDays <= 4
              ? 'dny'
              : 'dnů'
          })`
        : undefined,
      completedTripId: unlockedBy?.hike.id,
      progressPct: pct,
      currentLabel: t(
        `Nejdelší akce: ${maxDurationDays} / ${minDays} dnů`,
        `Longest trip: ${maxDurationDays} / ${minDays} days`
      ),
      remainingLabel: isCompleted
        ? t(`Splněno (${unlockedBy.durationDays} dnů)`, `Completed (${unlockedBy.durationDays} days)`)
        : t(
            `Zbývá: výšlap o délce alespoň ${minDays} dnů (chybí ${missingDays} ${
              missingDays === 1 ? 'den' : missingDays <= 4 ? 'dny' : 'dnů'
            } oproti nejdelšímu)`,
            `Remaining: a trip lasting at least ${minDays} days (${missingDays} more ${
              missingDays === 1 ? 'day' : 'days'
            } than your longest)`
          ),
    };
  };

  const evalWeekendDouble = (): MilestoneStatus => {
    const dayMap = new Map<string, EnrichedHike>();
    enrichedHikes.forEach((h) => {
      h.activeDates.forEach((d) => {
        const key = toDayKey(d);
        if (!dayMap.has(key)) {
          dayMap.set(key, h);
        }
      });
    });

    let unlockedSundayHike: EnrichedHike | null = null;
    let unlockedSundayDate: Date | null = null;
    let hasAnyWeekendHike = false;

    for (const h of enrichedHikes) {
      for (const d of h.activeDates) {
        const dow = d.getDay();
        if (dow === 6 || dow === 0) hasAnyWeekendHike = true;
        if (dow === 6) {
          const sun = new Date(d);
          sun.setDate(sun.getDate() + 1);
          const sunHike = dayMap.get(toDayKey(sun));
          if (sunHike) {
            unlockedSundayHike = sunHike;
            unlockedSundayDate = sun;
            break;
          }
        }
      }
      if (unlockedSundayHike) break;
    }

    const isCompleted = unlockedSundayHike !== null;
    return {
      id: 'weekend_double',
      category: 'activity',
      icon: '🔥',
      title: t('Víkendový dvojboj', 'Weekend Double'),
      explanation: t('Výšlapy v sobotu i v neděli za sebou.', 'Back-to-back hikes on both Saturday and Sunday.'),
      humor: t(
        'Protože motto „Bolest přejde, krása hor zůstane“ bereš doslova a v pondělí v práci chodíš po schodech výhradně pozadu.',
        'Because you take "pain fades, mountain views stay" literally — and walk downstairs backwards at work on Monday.'
      ),
      isCompleted,
      completedDate: unlockedSundayDate
        ? formatCzechDate(toDayKey(unlockedSundayDate))
        : unlockedSundayHike
        ? getDisplayDateRange(unlockedSundayHike.hike)
        : undefined,
      completedTripName: unlockedSundayHike?.hike.name,
      completedTripId: unlockedSundayHike?.hike.id,
      progressPct: isCompleted ? 100 : hasAnyWeekendHike ? 50 : 0,
      currentLabel: isCompleted
        ? t('2 / 2 víkendové dny', '2 / 2 weekend days')
        : hasAnyWeekendHike
        ? t('1 / 2 víkendové dny', '1 / 2 weekend days')
        : t('0 / 2 víkendové dny', '0 / 2 weekend days'),
      remainingLabel: isCompleted
        ? t('Splněno (sobota i neděle za sebou)', 'Completed (Saturday & Sunday back-to-back)')
        : hasAnyWeekendHike
        ? t(
            'Zbývá: přidat druhý víkendový den hned po sobě (sobota + neděle)',
            'Remaining: hike both Saturday and Sunday in the same weekend'
          )
        : t(
            'Zbývá: absolvovat výšlap v sobotu i v neděli během jednoho víkendu',
            'Remaining: complete a hike on both Saturday and Sunday of one weekend'
          ),
    };
  };

  const weekMap = new Map<number, EnrichedHike>();
  enrichedHikes.forEach((h) => {
    h.activeDates.forEach((d) => {
      if (d.getTime() <= 0) return;
      const wKey = getMondayKey(d);
      if (!weekMap.has(wKey)) {
        weekMap.set(wKey, h);
      }
    });
  });

  const sortedWeeks = Array.from(weekMap.keys()).sort((a, b) => a - b);
  let maxWeeklyStreak = 0;
  let curStreak = 0;
  const streakUnlockHike: Record<number, EnrichedHike | undefined> = {};

  for (let i = 0; i < sortedWeeks.length; i++) {
    if (i === 0) {
      curStreak = 1;
    } else {
      const diffDays = Math.round((sortedWeeks[i] - sortedWeeks[i - 1]) / 86400000);
      if (diffDays === 7) {
        curStreak += 1;
      } else {
        curStreak = 1;
      }
    }
    if (curStreak > maxWeeklyStreak) {
      maxWeeklyStreak = curStreak;
    }
    if (curStreak >= 10 && !streakUnlockHike[10]) {
      streakUnlockHike[10] = weekMap.get(sortedWeeks[i]);
    }
    if (curStreak >= 20 && !streakUnlockHike[20]) {
      streakUnlockHike[20] = weekMap.get(sortedWeeks[i]);
    }
    if (curStreak >= 30 && !streakUnlockHike[30]) {
      streakUnlockHike[30] = weekMap.get(sortedWeeks[i]);
    }
  }

  const evalWeeklyStreak = (
    id: string,
    icon: string,
    title: string,
    explanation: string,
    humor: string,
    targetWeeks: number
  ): MilestoneStatus => {
    const unlockedBy = streakUnlockHike[targetWeeks] || null;
    const isCompleted = unlockedBy !== null;
    const pct = Math.min(100, (maxWeeklyStreak / targetWeeks) * 100);
    const remaining = Math.max(0, targetWeeks - maxWeeklyStreak);

    return {
      id,
      category: 'activity',
      icon,
      title,
      explanation,
      humor,
      isCompleted,
      completedDate: unlockedBy ? getDisplayDateRange(unlockedBy.hike) : undefined,
      completedTripName: unlockedBy?.hike.name,
      completedTripId: unlockedBy?.hike.id,
      progressPct: pct,
      currentLabel: t(
        `Nejdelší šňůra: ${maxWeeklyStreak} / ${targetWeeks} týdnů`,
        `Longest streak: ${maxWeeklyStreak} / ${targetWeeks} weeks`
      ),
      remainingLabel: isCompleted
        ? t(`Splněno (${maxWeeklyStreak} týdnů v řadě)`, `Completed (${maxWeeklyStreak} weeks in a row)`)
        : t(
            `Zbývá ještě ${remaining} ${
              remaining === 1 ? 'týden' : remaining <= 4 ? 'týdny' : 'týdnů'
            } v řadě`,
            `${remaining} more consecutive ${remaining === 1 ? 'week' : 'weeks'} to go`
          ),
    };
  };

  const evalAll12Months = (): MilestoneStatus => {
    const monthsByYear = new Map<number, Set<number>>();
    let unlockedBy: EnrichedHike | null = null;
    let unlockedYear: number | null = null;

    for (const h of enrichedHikes) {
      for (const d of h.activeDates) {
        if (d.getTime() <= 0) continue;
        const y = d.getFullYear();
        const m = d.getMonth();
        if (!monthsByYear.has(y)) {
          monthsByYear.set(y, new Set());
        }
        const mSet = monthsByYear.get(y)!;
        mSet.add(m);
        if (mSet.size === 12 && !unlockedBy) {
          unlockedBy = h;
          unlockedYear = y;
          break;
        }
      }
      if (unlockedBy) break;
    }

    let bestYear: number | null = null;
    let bestSet = new Set<number>();
    monthsByYear.forEach((set, yr) => {
      if (set.size > bestSet.size) {
        bestSet = set;
        bestYear = yr;
      }
    });

    const isCompleted = unlockedBy !== null;
    const count = isCompleted ? 12 : bestSet.size;
    const missingMonths: string[] = [];
    for (let m = 0; m < 12; m++) {
      if (!bestSet.has(m)) {
        missingMonths.push(monthNames[m]);
      }
    }

    return {
      id: 'all_12_months',
      category: 'activity',
      icon: '🌍',
      title: t('Celoroční maniak', 'Year-Round Maniac'),
      explanation: t(
        'Zaznamenaný alespoň jeden výšlap v každém z 12 měsíců v roce.',
        'At least one logged hike in every single one of the 12 months in a year.'
      ),
      humor: t(
        'Podařilo se ti ignorovat roční období a prokázat, že na túru je vhodné vyrazit v jakémkoli počasí. Ocenění za naprostou meteorologickou ignoranci je tvoje.',
        'You completely ignored the seasons and proved that any weather is hiking weather. The award for total meteorological defiance is yours.'
      ),
      isCompleted,
      completedDate: unlockedBy ? getDisplayDateRange(unlockedBy.hike) : undefined,
      completedTripName: unlockedBy
        ? `${unlockedBy.hike.name} (${t('rok', 'year')} ${unlockedYear})`
        : undefined,
      completedTripId: unlockedBy?.hike.id,
      progressPct: (count / 12) * 100,
      currentLabel: t(
        `${count} / 12 měsíců${bestYear && !isCompleted ? ` (rok ${bestYear})` : ''}`,
        `${count} / 12 months${bestYear && !isCompleted ? ` (year ${bestYear})` : ''}`
      ),
      remainingLabel: isCompleted
        ? t(`Splněno všech 12 měsíců v roce ${unlockedYear}`, `Completed all 12 months in ${unlockedYear}`)
        : count === 0
        ? t('Zbývá: 12 měsíců', 'Remaining: 12 months')
        : t(
            `Zbývá ještě ${12 - count} ${
              12 - count === 1 ? 'měsíc' : 12 - count <= 4 ? 'měsíce' : 'měsíců'
            } (${missingMonths.join(', ')})`,
            `${12 - count} more ${12 - count === 1 ? 'month' : 'months'} to go (${missingMonths.join(', ')})`
          ),
    };
  };

  const firstHike = enrichedHikes[0] || null;
  const mFirstHike: MilestoneStatus = {
    id: 'first_hike',
    category: 'distance',
    icon: '🥾',
    title: t('První túra', 'First Trail'),
    explanation: t('Splněno při 1. úspěšném výšlapu.', 'Unlocked on your very 1st logged hike.'),
    humor: t(
      'Vítej na cestě! První puchýř na patě a zjištění, že tvoje pohorky po třech letech ve skříni strašně tlačí, jsou oficiálně za tebou.',
      'Welcome to the trail! Your first heel blister and the discovery that boots stored for three years somehow shrank are officially behind you.'
    ),
    isCompleted: firstHike !== null,
    completedDate: firstHike ? getDisplayDateRange(firstHike.hike) : undefined,
    completedTripName: firstHike?.hike.name,
    completedTripId: firstHike?.hike.id,
    progressPct: firstHike ? 100 : 0,
    currentLabel: firstHike ? t('1 / 1 výšlap', '1 / 1 hike') : t('0 / 1 výšlap', '0 / 1 hike'),
    remainingLabel: firstHike
      ? t('Splněno 1. výšlapem', 'Completed with your 1st hike')
      : t('Zbývá: 1 výšlap', 'Remaining: 1 hike'),
  };

  return [
    mFirstHike,
    evalCumulativeKm(
      'km_25',
      '🥉',
      t('Začátečník s ambicí', 'Ambitious Beginner'),
      t('Celkově ušlých 25 km.', '25 km walked in total.'),
      t(
        'Už víš, kde máš svaly, o kterých jsi dřív ani netušil, že existují.',
        'You now know the exact location of muscles you never even knew existed.'
      ),
      25
    ),
    evalCumulativeKm(
      'km_50',
      '🥉',
      t('Padesátník', 'Fifty Club'),
      t('Celkově ušlých 50 km.', '50 km walked in total.'),
      t(
        'Polovina stovky v nohou. Tělo sice začíná protestovat, ale motivace jít příští víkend znova je ještě silnější než ranní kofeinový abstinenční příznak.',
        'Halfway to a hundred. Your legs are protesting, yet the urge to hit the trail next weekend beats morning caffeine withdrawal.'
      ),
      50
    ),
    evalCumulativeKm(
      'km_100',
      '🥈',
      t('Stovkař', 'Centurion'),
      t('Celkově ušlých 100 km.', '100 km walked in total.'),
      t(
        'Úctyhodná porce. Tvoje boty už mluví, nohy mají vlastní rozum a mapy.cz (nebo mapy.com) v telefonu jsou tvoje nová životní láska.',
        'A respectable haul. Your boots have stories, your legs have a mind of their own, and trail maps on your phone are your new true love.'
      ),
      100
    ),
    evalSingleKm(
      'single_20',
      '🥇',
      t('Dvacetikilometrový test', '20 km Endurance Test'),
      t('Jednorázová trasa delší než 20 km.', 'Single-day route longer than 20 km.'),
      t(
        'Zjistil jsi, že svačina, co jsi měl sbalenou, byla vlastně snědená už na pátém kilometru.',
        'You learned the hard way that the snacks packed for the whole day were actually gone by kilometer five.'
      ),
      20
    ),
    evalSingleKm(
      'single_30',
      '🥇',
      t('Dálkový plazec', 'Long-Distance Crawler'),
      t('Jednorázová trasa delší než 30 km.', 'Single-day route longer than 30 km.'),
      t(
        'Pro ty, kterým denní světlo nestačí. Zjistil jsi, že podzimní tma v lese hluboko od civilizace má nečekaně „kouzelnou“ atmosféru plnou zvuků, které určitě nebyli medvědi.',
        'For those who run out of daylight. Deep forest darkness far from civilization has a "magical" atmosphere full of noises that were definitely not bears.'
      ),
      30
    ),
    evalCumulativeKm(
      'km_500',
      '👑',
      t('Magický půllitr', 'Magic Half-Thousand'),
      t('Celkově ušlých 500 km.', '500 km walked in total.'),
      t(
        'Klub vyvolených. Tvoje trasy na mapě už dávno netvoří čáry, ale vypadají jako kompletní pavučina psychopatického kartografa.',
        'Welcome to the elite club. Your routes on the map no longer look like lines — they resemble the web of an obsessed cartographer.'
      ),
      500
    ),
    evalCumulativeKm(
      'km_1000',
      '💎',
      t('Kilometrový gigant', 'Kilometer Giant'),
      t('Celkově ušlých 1000 km.', '1,000 km walked in total.'),
      t(
        'Tohle už se dá vykazovat jako regulérní migrace. Pokud nepřestaneš, brzy budeš moct učit ptáky lítat na jih.',
        'This officially qualifies as seasonal migration. Keep going and you will soon be teaching birds how to fly south.'
      ),
      1000
    ),
    evalCumulativeKm(
      'km_1500',
      '🌌',
      t('Chodec nekonečna', 'Infinity Walker'),
      t('Celkově ušlých 1500 km.', '1,500 km walked in total.'),
      t(
        'Tvé nohy teď patří do seznamu národních památek a pohorky mají právo na vlastní občanský průkaz.',
        'Your legs now belong on the national heritage list and your hiking boots deserve their own passport.'
      ),
      1500
    ),
    evalSingleAscent(
      'asc_500',
      '🟢',
      t('První kopeček', 'First Real Hill'),
      t('Jednorázové stoupání D+ > 500 m.', 'Single-day ascent D+ > 500 m.'),
      t(
        'První pořádný test plic a stehenních svalů. Zjistil jsi, že kopeček v popisu trasy na internetu byl ve skutečnosti vertikální stěna.',
        'First true test of lungs and quads. That "gentle climb" in the online route description turned out to be a vertical wall.'
      ),
      500
    ),
    evalSingleAscent(
      'asc_1000',
      '⛰️',
      t('Pokořitel tisícovky', '1,000 m Vertical'),
      t('Jednorázové stoupání D+ > 1000 m.', 'Single-day ascent D+ > 1,000 m.'),
      t(
        'Tři sta metrů převýšení za hodinu do kopce? Tvoje tepová frekvence se na chvíli dotkla vesmíru, ale hřeben a výhled stály za ten tichý pláč.',
        'Climbing 300 vertical meters per hour? Your heart rate briefly touched outer space, but the ridge view was worth every quiet tear.'
      ),
      1000
    ),
    evalSingleAscent(
      'asc_1500',
      '🏔️',
      t('Kamzíkův sen', 'Chamois Dream'),
      t('Jednorázové stoupání D+ > 1500 m.', 'Single-day ascent D+ > 1,500 m.'),
      t(
        'Začínáš podezřívat gravitaci z osobní msty a začínáš zvažovat, že tvá kolena ti brzy napíšou výpověď.',
        'You suspect gravity has a personal vendetta against you, and your knees are drafting a formal resignation letter.'
      ),
      1500
    ),
    evalCumulativeAscent(
      'asc_total_10k',
      '🦅',
      t('Hřebenový dravec', 'Ridge Predator'),
      t('Celkově nastoupáno 10 000 m.', '10,000 m of total elevation gain.'),
      t(
        'Součet stoupání už oficiálně překonal výšku několika dopravních letadel. Gratulace, tvé nohy jsou teď certifikovaný vysokohorský výtah.',
        'Your total climb has officially surpassed commercial airliner cruising altitude. Congrats — your legs are now a certified alpine elevator.'
      ),
      10000
    ),
    evalCumulativeAscent(
      'asc_total_20k',
      '🦅',
      t('Dvojitý Mount Everest', 'Double Mount Everest'),
      t('Celkově nastoupáno 20 000 m.', '20,000 m of total elevation gain.'),
      t(
        'Odteď se můžeš bavit s horolezci na stejné úrovni, i když to chodíš s batohem a psem v Česku a na Slovensku.',
        'You can now talk shop with Himalayan mountaineers as an equal — even if you earned it with a daypack on local ridges.'
      ),
      20000
    ),
    evalCumulativeAscent(
      'asc_total_30k',
      '🦅',
      t('Stratosférický chodec', 'Stratospheric Hiker'),
      t('Celkově nastoupáno 30 000 m.', '30,000 m of total elevation gain.'),
      t(
        'Už jsi výš než oblaka, tvoje nadmořská výška je omezena jen tím, kam ještě vede turistická značka.',
        'You are well above the clouds now — limited only by how high the trail blazes go.'
      ),
      30000
    ),
    evalCumulativeAscent(
      'asc_total_40k',
      '🦅',
      t('Oběžná dráha', 'Low Earth Orbit'),
      t('Celkově nastoupáno 40 000 m.', '40,000 m of total elevation gain.'),
      t(
        'Brzy si na tebe budou stěžovat satelity, že jim zavazíš v letové dráze.',
        'Satellites will soon be filing complaints that you are blocking their flight path.'
      ),
      40000
    ),
    evalCumulativeAscent(
      'asc_total_50k',
      '🦅',
      t('Vládce stratosféry (a všeho pod ní)', 'Ruler of the Stratosphere'),
      t('Celkově nastoupáno 50 000 m.', '50,000 m of total elevation gain.'),
      t(
        'Tvé tělo se plně adaptovalo a zvažuje, že si začne účtovat mýtné za každý metr, který na něm nastoupáš.',
        'Your body has fully adapted and is considering charging a toll for every vertical meter you climb.'
      ),
      50000
    ),
    evalPeakAltitude(
      'peak_1500',
      '🏔️',
      t('Vysokohorák', 'High-Mountain Explorer'),
      t('Návštěva bodu nad 1500 m n. m.', 'Reached an altitude above 1,500 m a.s.l.'),
      t(
        'Vzduch nahoře je sice řidší, ale tvoje ego a radost z výhledu na inverzi v údolí rostou do gigantických rozměrů.',
        'The air is thinner up here, yet your joy gazing down at the valley cloud inversion grows to epic proportions.'
      ),
      1500
    ),
    evalPeakAltitude(
      'peak_2000',
      '🏔️',
      t('Dotek nebes', 'Touch the Sky'),
      t('Návštěva bodu nad 2000 m n. m.', 'Reached an altitude above 2,000 m a.s.l.'),
      t(
        'Vítej tam, kde lišky dávají dobrou noc a mraky ti doslova protékají mezi prsty.',
        'Welcome to the alpine sky where the clouds literally drift right between your fingers.'
      ),
      2000
    ),
    evalSeasonalMonths(
      'season_winter',
      '❄️',
      t('Zimní vlk', 'Winter Wolf'),
      t('Výšlap uskutečněný v lednu.', 'A hike completed in January.'),
      t(
        'Zatímco normální lidé sedí u kamen, pijí čaj a kynou, ty se s čepicí zmrzlých nudlí u nosu brodíš závějí a tvrdíš všem, jak je venku vlastně krásně.',
        'While sensible people sip tea by the fireplace, you wade through snowdrifts with frozen eyelashes insisting it is lovely outside.'
      ),
      [0],
      t('v lednu', 'in January')
    ),
    evalSeasonalMonths(
      'season_spring',
      '🌱',
      t('Jarní blátochod', 'Spring Mud Walker'),
      t('Výšlap uskutečněný v dubnu.', 'A hike completed in April.'),
      t(
        'Optimismus první jarní oblevy tě zahřeje přesně do té chvíle, než ti bota poprvé zajede pět centimetrů do bažiny, co se dřív tvářila jako cesta.',
        'Spring thaw optimism keeps you warm right until your boot sinks ankle-deep into a bog disguised as a trail.'
      ),
      [3],
      t('v dubnu', 'in April')
    ),
    evalSeasonalMonths(
      'season_summer',
      '☀️',
      t('Letní horkovzdušný balon', 'Summer Heatwave'),
      t('Výšlap uskutečněný v červenci.', 'A hike completed in July.'),
      t(
        'Sbalil sis vodu pro slona, ale stejně máš na hřebeni pocit, že se z tebe stal sušený plátek ovoce.',
        'You packed enough water for an elephant, yet on the sunny ridge you still feel like a piece of dried fruit.'
      ),
      [6],
      t('v červenci', 'in July')
    ),
    evalSeasonalMonths(
      'season_autumn',
      '🍂',
      t('Podzimní inverze', 'Autumn Inversion'),
      t('Výšlap uskutečněný v říjnu.', 'A hike completed in October.'),
      t(
        'Barevné listí, klid a vůně mlhy. A taky ta úžasná schopnost obléknout si bundu a zase ji po pěti minutách sundat, protože se při stoupání vaříš.',
        'Golden leaves, quiet trails, misty ridges — plus the fine art of putting on a jacket and taking it right back off five minutes into every climb.'
      ),
      [9],
      t('v říjnu', 'in October')
    ),
    evalMultiDay(
      'multiday_2',
      '🏨',
      t('Vícedenní přechod', 'Multi-Day Traverse'),
      t('Zaznamenaný výšlap trvající min. 2 dny.', 'Logged trip lasting at least 2 days.'),
      t(
        'Žádné spaní pod širákem a jehličí ve vlasech – večer tě čeká teplá sprcha, měkká postel v penzionu a pocit, že civilizace má něco do sebe.',
        'No pine needles in your hair — a warm shower, a cozy guesthouse bed, and a hot dinner prove civilization has its perks.'
      ),
      2
    ),
    evalMultiDay(
      'multiday_6',
      '🏨',
      t('Zkušený kočovník', 'Seasoned Nomad'),
      t('Zaznamenaný výšlap trvající víc než 5 dnů.', 'Logged trip lasting more than 5 days.'),
      t(
        'Týdenní šňůra výšlapů, kde sice poctivě šlapeš od rána do večera, ale díky večernímu zázemí máš vždy vypráno, usušeno a voníš mýdlem.',
        'A full week of dawn-to-dusk hiking, yet thanks to evening lodging your gear is dry and you still smell like soap.'
      ),
      6
    ),
    evalMultiDay(
      'multiday_11',
      '🏨',
      t('Expediční vůdce', 'Expedition Leader'),
      t('Zaznamenaný výšlap trvající víc než 10 dnů.', 'Logged trip lasting more than 10 days.'),
      t(
        'Desetidenní maraton v nohách, ale protože se spí v suchu a pod střechou, tvoje vybavení i morálka drží pohromadě lépe než leckterá předpověď počasí.',
        'Over ten days on your feet — and with a roof overhead each night, your morale holds up far better than any mountain weather forecast.'
      ),
      11
    ),
    evalWeekendDouble(),
    evalWeeklyStreak(
      'streak_10w',
      '🗓️',
      t('Železný základ (10 týdnů)', 'Iron Foundation (10 Weeks)'),
      t('Výšlapy po 10 týdnů v řadě.', 'Hikes for 10 consecutive weeks.'),
      t(
        'První velký test vytrvalosti. Tvoje okolí už chápe, že víkend bez hřebene prostě neexistuje.',
        'The first major test of consistency. Friends and family now accept that a weekend without a ridge simply does not exist.'
      ),
      10
    ),
    evalWeeklyStreak(
      'streak_20w',
      '🗓️',
      t('Půlroční mašina (20 týdnů)', 'Half-Year Machine (20 Weeks)'),
      t('Výšlapy po 20 týdnů v řadě.', 'Hikes for 20 consecutive weeks.'),
      t(
        'Polovina roku v neustálém pohybu. Boty v předsíni už pomalu odmítají chodit do skříně, protože vědí, že brzy půjdou ven zas.',
        'Nearly half a year in constant motion. Your boots refuse to stay in the closet because they know they are heading right back out.'
      ),
      20
    ),
    evalWeeklyStreak(
      'streak_30w',
      '🗓️',
      t('Nezastavitelný kolos (30 týdnů)', 'Unstoppable Force (30 Weeks)'),
      t('Výšlapy po 30 týdnů v řadě.', 'Hikes for 30 consecutive weeks.'),
      t(
        'Absolutní špička disciplíny. Víkend bez výšlapu v tobě už vyvolává abstinenční příznaky a lehkou paniku.',
        'Peak trail discipline. A weekend without a hike now triggers genuine withdrawal symptoms and mild panic.'
      ),
      30
    ),
    evalAll12Months(),
  ];
}

export function evaluateMilestonesForParticipant(
  hikes: Hike[],
  participantName: string,
  filterYear: string = new Date().getFullYear().toString(),
  lang?: Language
): MilestoneStatus[] {
  const enriched = enrichHikesForMilestones(hikes, filterYear, participantName, 'all', lang);
  return evaluateMilestonesFromEnriched(enriched, lang);
}
