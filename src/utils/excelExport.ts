import * as XLSX from 'xlsx';
import { Hike } from '../types';
import { formatCzechDate } from './dateUtils';
import { getStoredLanguage, Language, pickLang } from '../i18n/LanguageContext';

export function exportHikesToExcel(
  hikes: Hike[],
  filename?: string,
  lang: Language = getStoredLanguage()
) {
  if (hikes.length === 0) return;

  const isEn = lang === 'en';
  const resolvedFilename =
    filename ||
    (isEn ? 'mountain-journal-hikes.xlsx' : 'horsky-zapisnik-vyslapy.xlsx');
  const legLabel = isEn ? 'Leg' : 'Úsek';

  const excelData = hikes.map((hike) => {
    const routes = hike.routes || hike.maps || [];
    const mapLinks = routes
      .map((r, i) => (r.link || r.url ? `${legLabel} ${i + 1}: ${r.link || r.url}` : ''))
      .filter(Boolean)
      .join(' | ');

    const photoLinks = routes
      .map((r, i) => (r.photosUrl || r.photos ? `${legLabel} ${i + 1}: ${r.photosUrl || r.photos}` : ''))
      .filter(Boolean)
      .join(' | ');

    const ytLinks = routes
      .map((r, i) => (r.youtube || r.video ? `${legLabel} ${i + 1}: ${r.youtube || r.video}` : ''))
      .filter(Boolean)
      .join(' | ');

    const dist = typeof hike.distance === 'string' ? parseFloat(hike.distance) || 0 : hike.distance;

    if (isEn) {
      return {
        Name: hike.name,
        'Distance (km)': dist,
        'Start Date': formatCzechDate(hike.date || hike.rawDate),
        'End Date': hike.dateTo || hike.endDate ? formatCzechDate(hike.dateTo || hike.endDate) : '',
        Participants: hike.participants || '',
        'Map Links': mapLinks || '',
        'Photo Links': photoLinks || '',
        'YouTube Videos': ytLinks || '',
        Notes: hike.note || '',
      };
    }

    return {
      'Název': hike.name,
      'Vzdálenost (km)': dist,
      'Datum od': formatCzechDate(hike.date || hike.rawDate),
      'Datum do': hike.dateTo || hike.endDate ? formatCzechDate(hike.dateTo || hike.endDate) : '',
      'Účastníci': hike.participants || '',
      'Odkazy na mapy': mapLinks || '',
      'Odkazy na fotky': photoLinks || '',
      'YouTube videa': ytLinks || '',
      'Poznámka': hike.note || '',
    };
  });

  const ws = XLSX.utils.json_to_sheet(excelData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    ws,
    pickLang('Výšlapy Horský zápisník', 'Mountain Journal Hikes', lang)
  );
  XLSX.writeFile(wb, resolvedFilename);
}
