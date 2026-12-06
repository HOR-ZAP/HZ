import React from 'react';
import {
  BookOpen,
  MapPin,
  Mountain,
  Route,
  Compass,
  BarChart3,
  WifiOff,
  HelpCircle,
} from 'lucide-react';
import { ActiveTab } from '../components/Navbar';
import {
  FREE_MAX_HIKES,
  FREE_MAX_PLANNED,
  TRIAL_DAYS,
  LIFETIME_PRICE_CZK,
  LIFETIME_PRICE_EUR,
} from '../services/licensing';

export interface ManualChapterData {
  id: string;
  number: string;
  shortTitle: string;
  title: string;
  summary: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords: string[];
  actionLabel?: string;
  actionType?: 'tab' | 'offline' | 'account-drive' | 'account-license';
  actionTab?: ActiveTab;
  steps?: { title: string; text: string }[];
  controls?: { control: string; action: string; note?: string }[];
  controlsHeading?: string;
  tips?: string[];
  images?: { file: string; caption: string; alt: string }[];
  comparisonRows?: { feature: string; free: string; pro: string }[];
  faqs?: { question: string; answer: string }[];
}

export const CHAPTERS_EN: ManualChapterData[] = [
  {
    id: 'quick-start',
    number: '01',
    shortTitle: 'Quick Start',
    title: 'Quick Start & Core Navigation',
    summary:
      'Mountain Journal is your private hiking logbook and GPX trail archive. It runs right in your browser with no account required and stores all your data safely on your device (IndexedDB).',
    icon: BookOpen,
    keywords: [
      'start',
      'getting started',
      'sample',
      'gpx',
      'install',
      'pwa',
      'mobile',
      'privacy',
      'navbar',
      'navigation',
    ],
    actionLabel: 'Open Journal',
    actionType: 'tab',
    actionTab: 'journal',
    steps: [
      {
        title: '1. Try sample hikes or upload your own GPX',
        text: 'On first launch, you can load sample hikes (Králický Sněžník, Lysá hora, Šumava) with one click, or immediately upload your own GPX file exported from Mapy.cz, Garmin Connect, Strava, or a sports watch.',
      },
      {
        title: '2. Top navigation bar overview',
        text: 'The main navigation switches between Map & Trails (2D), Planned Routes, Journal, Trail Services, Analytics, and Milestones. On the right you will find your PRO license badge, Offline / Local storage status, Print & PDF, Participants, Language switcher (CZ / EN), and the Data menu (GPX, JSON, Excel).',
      },
      {
        title: '3. Install on phone or desktop (PWA)',
        text: 'In the Data menu (top right) or your mobile browser menu, choose "Install App". Mountain Journal will launch from your home screen like a native app and works fully offline.',
      },
    ],
    tips: [
      'Your data is never sent to third-party servers — unless you explicitly enable backup to your own Google Drive, everything stays strictly on your device.',
      'On mobile phones, you can switch between main tabs with a single tap in the quick bar below the top edge.',
    ],
  },
  {
    id: 'map-and-profile',
    number: '02',
    shortTitle: 'Map & Profile',
    title: 'Map & Trails (2D) & Elevation Profile',
    summary:
      'The interactive 2D map displays your entire hiking archive at once. Filter day hikes and multi-day treks and inspect their exact gradient and elevation gain.',
    icon: MapPin,
    keywords: [
      'map',
      '2d',
      'filter',
      'elevation profile',
      'slope',
      'gradient',
      'difficulty',
      'contours',
      'basemap',
      'colors',
    ],
    actionLabel: 'Go to Map & Trails',
    actionType: 'tab',
    actionTab: 'map',
    images: [
      {
        file: 'assets/aistudio/image_4aa19c4a.png',
        alt: 'Interactive 2D map displaying all logged trails',
        caption: 'All logged hikes rendered on a single map with distinct colors for each trail.',
      },
      {
        file: 'assets/aistudio/image_4d68c92a.png',
        alt: 'Elevation profile with color-coded gradient difficulty',
        caption: 'Interactive slope-colored elevation profile: Flat (<5%), Moderate (5–10%), Steep (10–20%), and Extreme (>20%).',
      },
    ],
    steps: [
      {
        title: 'Selecting and filtering trails',
        text: 'Click any trail on the map or in the sidebar to view its details, distance, elevation gain/loss, notes, and links to photos or YouTube videos. Top filters narrow the view by year, month, participant, or activity type.',
      },
      {
        title: 'Switching map layers',
        text: 'Use the map settings button to switch between the custom vector topographic map (with contour lines and hiking trails), OpenTopoMap, satellite imagery, and hillshade overlays.',
      },
      {
        title: 'Using the elevation profile',
        text: 'Open a trail detail card to inspect its elevation profile. Hovering or tapping along the chart highlights the exact spot, altitude, and slope percentage directly on the map.',
      },
    ],
    controlsHeading: 'Slope color scale in the elevation profile',
    controls: [
      { control: 'Green — Flat', action: 'Slope under 5%', note: 'Easy flat or gently rolling section' },
      { control: 'Blue — Moderate', action: 'Slope 5% to 10%', note: 'Standard hiking climb or descent' },
      { control: 'Orange — Steep', action: 'Slope 10% to 20%', note: 'Challenging mountain ascent or steep downhill' },
      { control: 'Red — Extreme', action: 'Slope over 20%', note: 'Very steep ridges, ski slopes, or scrambles' },
    ],
  },
  {
    id: 'terrain-3d',
    number: '03',
    shortTitle: '3D Diorama',
    title: '3D Route Diorama & Terrain Flyover',
    summary:
      'Explore any logged or planned trail on a realistic 3D mountain terrain model with automatic peak labels, saddles, lookout towers, and a smooth animated flyover.',
    icon: Mountain,
    keywords: [
      '3d',
      'diorama',
      'flyover',
      'terrain',
      'peaks',
      'camera',
      'mouse',
      'controls',
      'north',
      'relief',
    ],
    actionLabel: 'Open Map (pick a trail for 3D)',
    actionType: 'tab',
    actionTab: 'map',
    images: [
      {
        file: 'assets/aistudio/image_71f7a5c7.png',
        alt: '3D mountain route diorama with peaks, start, and finish markers',
        caption: '3D terrain model with nearby mountain peaks automatically labeled plus clear START / FINISH markers.',
      },
    ],
    steps: [
      {
        title: 'How to open the 3D view',
        text: 'Select any trail with GPX data in Map & Trails (or Planned Routes) and click the "3D View" button. The app builds the terrain relief model and labels nearby peaks automatically.',
      },
      {
        title: 'Live animated route flyover',
        text: 'Press Play to launch an automated camera flyover along the entire GPX route from start to finish. During playback you see live distance, altitude, and slope — pause or adjust speed anytime.',
      },
      {
        title: 'Customizing the 3D scene',
        text: 'Use the 3D toolbar to adjust vertical exaggeration, toggle peak labels, switch the map texture, or reset the camera to frame the full massif.',
      },
    ],
    controlsHeading: '3D camera controls (mouse & touch)',
    controls: [
      { control: 'Left-click + drag', action: 'Rotate diorama and tilt camera', note: 'Touch: drag with one finger' },
      { control: 'Right-click + drag', action: 'Pan terrain sideways', note: 'Touch: drag with two fingers' },
      { control: 'Scroll wheel', action: 'Zoom in and out', note: 'Touch: pinch with two fingers' },
      { control: 'NORTH compass button', action: 'Align view back to north', note: 'Helpful for quick orientation' },
    ],
  },
  {
    id: 'journal-and-planned',
    number: '04',
    shortTitle: 'Journal & Planning',
    title: 'Hike Journal & Planned Routes',
    summary:
      'Keep a complete chronicle of all completed hikes including multi-day treks, and prepare upcoming routes in advance before moving them into your journal with one click.',
    icon: Route,
    keywords: [
      'journal',
      'form',
      'add',
      'edit',
      'multi-day',
      'stage',
      'planned',
      'planning',
      'gpx',
      'youtube',
      'photos',
    ],
    actionLabel: 'Open Planned Routes',
    actionType: 'tab',
    actionTab: 'planned',
    steps: [
      {
        title: 'Logging a new hike in the Journal',
        text: 'Enter the title, date (or date range for multi-day trips), activity type, and participants. Upload one or more GPX files — distance, elevation gain/loss, and highest point are calculated automatically.',
      },
      {
        title: 'Multi-day treks and daily legs',
        text: 'Attach multiple daily legs (stages) to a single hike. Mountain Journal tracks both your longest single-day stage and the total cumulative distance of the entire trek.',
      },
      {
        title: 'Planning routes before you go',
        text: 'In Planned Routes, upload a prepared GPX route (e.g. from Mapy.cz). Inspect the elevation profile, steep gradients, 3D terrain, and nearby huts ahead of time. Once completed, convert the plan directly into a logged hike.',
      },
    ],
    tips: [
      'Each hike can store personal trip notes along with external links to photo albums and YouTube videos.',
      'Quick GPX upload is always available in the top Data menu → Upload GPX file.',
    ],
  },
  {
    id: 'accommodation-poi',
    number: '05',
    shortTitle: 'Trail Services',
    title: 'Trail Services (Stays, Dining & Parking)',
    summary:
      'Plan full trip logistics without switching apps. Find trailhead parking, mountain huts, restaurants, guesthouses, and campsites right along your route.',
    icon: Compass,
    keywords: [
      'services',
      'accommodation',
      'stays',
      'food',
      'dining',
      'restaurant',
      'hut',
      'parking',
      'camp',
      'poi',
    ],
    actionLabel: 'Open Trail Services',
    actionType: 'tab',
    actionTab: 'accommodation',
    images: [
      {
        file: 'assets/aistudio/image_d2416586.png',
        alt: 'Map of trail services around mountain routes — parking, huts, stays, and campsites',
        caption: 'Clear pins for parking (P), mountain huts & dining (H), accommodations (U), and campsites (K).',
      },
    ],
    steps: [
      {
        title: 'Searching around a route or map area',
        text: 'Pick a logged or planned trail, or pan the map to any mountain region and run a search. The app loads live OpenStreetMap points of interest along your chosen radius.',
      },
      {
        title: 'Filtering and place details',
        text: 'Filter to only the categories you need. Click any map marker to see the place name, distance from trail, amenities, website, booking links, and external navigation.',
      },
    ],
    controlsHeading: 'Trail services map pin legend',
    controls: [
      { control: 'P (blue pin)', action: 'Parking lots & trailhead spaces', note: 'Ideal for finding car access points' },
      { control: 'H (dark / green pin)', action: 'Mountain huts, chalets & dining', note: 'Restaurants, pubs, and alpine buffets' },
      { control: 'U (purple pin)', action: 'Guesthouses, hotels & lodges', note: 'Overnight stays on multi-day treks' },
      { control: 'K (orange pin)', action: 'Campsites & bivouac areas', note: 'Spots for tents and campervans' },
    ],
  },
  {
    id: 'analytics-milestones',
    number: '06',
    shortTitle: 'Analytics & Milestones',
    title: 'Analytics, Milestones, Participants & Print (PDF)',
    summary:
      'Track long-term progress with interactive charts, unlock playful hiking challenges, compare stats with buddies, and print a clean PDF chronicle of your year.',
    icon: BarChart3,
    keywords: [
      'analytics',
      'stats',
      'chart',
      'records',
      'milestones',
      'badges',
      'challenges',
      'participants',
      'print',
      'pdf',
      'chronicle',
    ],
    actionLabel: 'Open Analytics',
    actionType: 'tab',
    actionTab: 'analytics',
    images: [
      {
        file: 'assets/aistudio/image_76312a11.png',
        alt: 'Analytics dashboard with personal records and cumulative elevation chart',
        caption: 'Analytics tracks active days, distance, personal records, and renders a detailed cumulative elevation chart.',
      },
      {
        file: 'assets/aistudio/image_2a7fd957.png',
        alt: 'Hiking milestone cards with completion status and progress bars',
        caption: 'Milestones evaluate automatically and link straight to the hike where you unlocked each achievement.',
      },
    ],
    steps: [
      {
        title: 'Analytics and cumulative elevation chart',
        text: 'View active days, average daily distance, total kilometers, highest peak reached, and longest single-day and multi-day hikes. Use the bottom slider to zoom into any date range.',
      },
      {
        title: 'Milestones with one-click map links',
        text: 'Milestones (e.g. First Hike, 50 km Club, Century Club, 20 km Test, Elevation milestones, and more) unlock automatically in chronological order. Click "Map" on any unlocked milestone to jump straight to that hike.',
      },
      {
        title: 'Participants and Print / PDF chronicle',
        text: 'The hiker icon in the top bar opens your hiking buddies directory with individual stats and downloadable milestone certificates. The "Print & PDF" button generates a clean printable report for any active filter.',
      },
    ],
  },
  {
    id: 'offline-and-backup',
    number: '07',
    shortTitle: 'Offline & Backups',
    title: 'Offline Mode, Google Drive & Backups',
    summary:
      'Mountains rarely have reliable signal — Mountain Journal works fully offline, lets you pre-download map tiles, and backs up safely to your own Google Drive or JSON files.',
    icon: WifiOff,
    keywords: [
      'offline',
      'signal',
      'download map',
      'tiles',
      'google drive',
      'backup',
      'sync',
      'json',
      'excel',
      'xlsx',
      'export',
      'import',
    ],
    actionLabel: 'Open Offline Mode & Maps',
    actionType: 'offline',
    steps: [
      {
        title: 'Pre-downloading offline maps before a trip',
        text: 'Click the Local / Drive / Offline pill in the top bar (or Data → Offline Mode & Maps). Select a specific route or your entire archive to cache vector map tiles and elevation data (DEM) locally.',
      },
      {
        title: 'Manual offline mode in the field',
        text: 'Toggle Manual Offline Mode to force zero network requests — the app switches instantly to cached maps and local data, saving battery and mobile data in weak-signal areas.',
      },
      {
        title: 'Backup & sync to your private Google Drive',
        text: 'Open Account / PRO → Google Drive and sign in with your Google account. Save your entire archive to a single private file on your Drive and restore it on your phone or another computer in one click.',
      },
      {
        title: 'JSON and Excel (XLSX) export',
        text: 'From the Data menu (top right), download a complete JSON backup anytime for archiving or transfer, or export a structured Excel spreadsheet (XLSX) of your hikes.',
      },
    ],
    tips: [
      'Regular backups (JSON or Google Drive) protect your archive if you clear browser data or change phones.',
      'JSON backup export and import are always 100% free on every plan.',
    ],
  },
  {
    id: 'plans-and-faq',
    number: '08',
    shortTitle: 'Free vs. PRO & FAQ',
    title: 'Free Tier vs. PRO License & FAQ',
    summary: `Use Mountain Journal for free with no time limit, or test every PRO feature free for ${TRIAL_DAYS} days. A lifetime PRO license is a one-time payment of €${LIFETIME_PRICE_EUR} (${LIFETIME_PRICE_CZK} CZK) with no subscription.`,
    icon: HelpCircle,
    keywords: [
      'license',
      'pro',
      'free',
      'trial',
      'price',
      'key',
      'faq',
      'questions',
      'mapy.cz',
      'help',
    ],
    actionLabel: 'Open License & Google Drive Settings',
    actionType: 'account-license',
    comparisonRows: [
      {
        feature: 'Logged hikes archive',
        free: `Up to ${FREE_MAX_HIKES} hikes`,
        pro: 'Unlimited',
      },
      {
        feature: 'Planned routes',
        free: `Up to ${FREE_MAX_PLANNED} routes`,
        pro: 'Unlimited',
      },
      {
        feature: '2D map, slope-colored elevation profile, Analytics & Milestones',
        free: 'Full access',
        pro: 'Full access',
      },
      {
        feature: 'JSON backup export & restore',
        free: 'Yes (free)',
        pro: 'Yes (free)',
      },
      {
        feature: '3D terrain diorama & animated flyover',
        free: 'Included in 7-day trial',
        pro: 'Unlimited',
      },
      {
        feature: 'Trail services (stays, huts, parking)',
        free: 'Included in 7-day trial',
        pro: 'Unlimited',
      },
      {
        feature: 'Offline map packs for the mountains',
        free: 'Included in 7-day trial',
        pro: 'Unlimited',
      },
      {
        feature: 'Google Drive backup & sync',
        free: 'Included in 7-day trial',
        pro: 'Unlimited',
      },
      {
        feature: 'Print / PDF chronicle, Excel (XLSX) & participant notifications',
        free: 'Included in 7-day trial',
        pro: 'Unlimited',
      },
    ],
    faqs: [
      {
        question: 'How do I import a GPX trail from Mapy.cz, Garmin, or Strava?',
        answer:
          'Export your activity or planned route as a GPX file, then upload it in Mountain Journal via Data → Upload GPX file or directly inside the Journal / Planned Routes form.',
      },
      {
        question: 'How do I activate my purchased PRO license key?',
        answer:
          'Click the "PRO" button in the top bar, paste the license key from your confirmation email into the activation field, and submit. All PRO features unlock immediately.',
      },
      {
        question: 'What happens to my data after the 7-day trial ends?',
        answer:
          'None of your hikes are ever deleted. You can keep viewing all saved trails on the 2D map, in the Journal, and exporting to JSON — only PRO tools and adding hikes above the free limit are locked.',
      },
      {
        question: 'How do I transfer my hikes from desktop to phone?',
        answer:
          'The fastest way is Google Drive backup (PRO / Drive button in the top bar) — click "Save Backup" on desktop and "Restore from Google Drive" on your phone. Without Drive, you can always use Export JSON and Import JSON.',
      },
    ],
  },
];
