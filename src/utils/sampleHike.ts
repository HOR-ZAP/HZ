import { HikeActivity, RoutePart } from '../types';
import { calculateCoordsDistanceKm, parseGpxXml } from './gpxParser';
import { pickLang } from '../i18n/LanguageContext';

export interface SampleHikePayload {
  name: string;
  distance: number;
  date: string;
  participants: string;
  note: string;
  activity: HikeActivity;
  routes: RoutePart[];
}

export interface SamplePlannedRoutePayload {
  name: string;
  distance: number;
  link: string;
  note: string;
  color: string;
  routes: RoutePart[];
}

interface SampleGpxAsset {
  assetFile: string;
  gpxName: string;
}

const SAMPLE_GPX_ASSETS = {
  kralickySneznik: {
    assetFile: '3_8d2a64f1.txt',
    gpxName: 'kralicky-sneznik-stribrnice.gpx',
  },
  lysaHora: {
    assetFile: '2_e079fbcf.txt',
    gpxName: 'beskydy-lysa-hora.gpx',
  },
  sumavaPlechy: {
    assetFile: '1_0608bb7b.txt',
    gpxName: 'sumava-plechy-tristolicnik.gpx',
  },
} as const satisfies Record<string, SampleGpxAsset>;

function daysAgoIso(daysAgo: number): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

async function fetchSampleGpx(asset: SampleGpxAsset): Promise<{
  gpxData: string;
  coordinates: ReturnType<typeof parseGpxXml>;
  distanceKm: number;
}> {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const url = `${normalizedBase}assets/aistudio/${asset.assetFile}`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      pickLang(
        `Nepodařilo se načíst ukázkový GPX soubor (${asset.gpxName}).`,
        `Failed to load sample GPX file (${asset.gpxName}).`
      )
    );
  }

  const gpxData = await response.text();
  const coordinates = parseGpxXml(gpxData);
  if (coordinates.length < 2) {
    throw new Error(
      pickLang(
        `Ukázkový GPX soubor (${asset.gpxName}) neobsahuje platné souřadnice.`,
        `Sample GPX file (${asset.gpxName}) does not contain valid coordinates.`
      )
    );
  }

  const distanceKm = Math.round(calculateCoordsDistanceKm(coordinates) * 10) / 10;
  return { gpxData, coordinates, distanceKm };
}

export async function loadSampleHikesPayloads(): Promise<SampleHikePayload[]> {
  const [sneznikGpx, lysaGpx] = await Promise.all([
    fetchSampleGpx(SAMPLE_GPX_ASSETS.kralickySneznik),
    fetchSampleGpx(SAMPLE_GPX_ASSETS.lysaHora),
  ]);

  return [
    {
      name: pickLang(
        'Ukázka: Králický Sněžník ze Stříbrnic',
        'Sample: Králický Sněžník Loop from Stříbrnice'
      ),
      distance: sneznikGpx.distanceKm,
      date: daysAgoIso(7),
      participants: pickLang('Turista', 'Hiker'),
      note: pickLang(
        'Ukázkový horský okruh ze Stříbrnic na vrchol Králického Sněžníku (1 415 m n. m.) s převýšením přes 950 m. Tuto trasu můžete kdykoli upravit nebo smazat.',
        'Sample mountain loop from Stříbrnice to the summit of Králický Sněžník (1,415 m) with over 950 m elevation gain. You can edit or delete this hike anytime.'
      ),
      activity: 'hiking',
      routes: [
        {
          distance: sneznikGpx.distanceKm,
          link: '',
          url: '',
          gpxData: sneznikGpx.gpxData,
          gpxName: SAMPLE_GPX_ASSETS.kralickySneznik.gpxName,
          hasGpx: true,
          coordinates: sneznikGpx.coordinates,
          visible: true,
          photosUrl: '',
          photos: '',
          youtube: '',
          video: '',
        },
      ],
    },
    {
      name: pickLang(
        'Ukázka: Beskydy – okruh na Lysou horu',
        'Sample: Beskydy – Lysá hora Summit Loop'
      ),
      distance: lysaGpx.distanceKm,
      date: daysAgoIso(21),
      participants: pickLang('Turista', 'Hiker'),
      note: pickLang(
        'Ukázkový beskydský výstup na královnu Moravskoslezských Beskyd – Lysou horu (1 320 m n. m.). Tuto trasu můžete kdykoli upravit nebo smazat.',
        'Sample climb to the highest peak of the Moravian-Silesian Beskids – Lysá hora (1,320 m). You can edit or delete this hike anytime.'
      ),
      activity: 'hiking',
      routes: [
        {
          distance: lysaGpx.distanceKm,
          link: '',
          url: '',
          gpxData: lysaGpx.gpxData,
          gpxName: SAMPLE_GPX_ASSETS.lysaHora.gpxName,
          hasGpx: true,
          coordinates: lysaGpx.coordinates,
          visible: true,
          photosUrl: '',
          photos: '',
          youtube: '',
          video: '',
        },
      ],
    },
  ];
}

export async function loadSamplePlannedRoutePayload(): Promise<SamplePlannedRoutePayload> {
  const sumavaGpx = await fetchSampleGpx(SAMPLE_GPX_ASSETS.sumavaPlechy);

  return {
    name: pickLang(
      'Ukázkový plán: Šumava – Plechý a Třístoličník',
      'Sample Plan: Šumava – Plechý & Třístoličník Ridge'
    ),
    distance: sumavaGpx.distanceKm,
    link: '',
    note: pickLang(
      'Ukázková plánovaná šumavská hřebenovka z Nové Pece kolem Plešného jezera přes Plechý (1 370 m n. m.) a Třístoličník až do Nového Údolí.',
      'Sample planned Bohemian Forest ridge trek from Nová Pec past Plešné Lake over Plechý (1,370 m) and Třístoličník to Nové Údolí.'
    ),
    color: '#0284c7',
    routes: [
      {
        distance: sumavaGpx.distanceKm,
        link: '',
        url: '',
        gpxData: sumavaGpx.gpxData,
        gpxName: SAMPLE_GPX_ASSETS.sumavaPlechy.gpxName,
        hasGpx: true,
        coordinates: sumavaGpx.coordinates,
        visible: true,
      },
    ],
  };
}
