import { getMetaValue, setMetaValue } from './localStore';
import { Language, pickLang } from '../i18n/LanguageContext';

export const FREE_MAX_HIKES = 10;
export const FREE_MAX_PLANNED = 3;
export const TRIAL_DAYS = 7;
export const LIFETIME_PRICE_CZK = 250;
export const LIFETIME_PRICE_EUR = 10;

export type LicenseTier = 'free' | 'trial' | 'pro';

export type ProFeatureId =
  | 'unlimited_hikes'
  | 'unlimited_planned'
  | 'drive_sync'
  | 'route3d'
  | 'accommodation'
  | 'offline_maps'
  | 'exports'
  | 'participants_notify';

export interface LicenseState {
  tier: LicenseTier;
  trialUsed: boolean;
  trialStartedAt?: string;
  trialEndsAt?: string;
  licenseKey?: string;
  activationId?: string;
  customerEmail?: string;
  activatedAt?: string;
  isDemo?: boolean;
}

export interface PublicBillingConfig {
  checkoutUrl: string;
  polarOrganizationId: string;
  priceLifetimeCzk: number;
  priceLifetimeEur: number;
  supportEmail: string;
  operatorName: string;
  operatorIco: string;
  operatorAddress: string;
}

export const PRO_FEATURE_META: Record<
  ProFeatureId,
  { title: string; description: string; titleEn: string; descriptionEn: string }
> = {
  unlimited_hikes: {
    title: 'Neomezený počet výšlapů',
    description: `Bezplatná verze umožňuje uložit až ${FREE_MAX_HIKES} výšlapů. S doživotní PRO licencí můžete archivovat neomezený počet tras.`,
    titleEn: 'Unlimited hikes',
    descriptionEn: `The free tier allows up to ${FREE_MAX_HIKES} hikes. With a lifetime PRO license, you can archive unlimited trails.`,
  },
  unlimited_planned: {
    title: 'Neomezené plánované trasy',
    description: `Bezplatná verze umožňuje uložit až ${FREE_MAX_PLANNED} plánované trasy. PRO odemyká neomezené plánování.`,
    titleEn: 'Unlimited planned routes',
    descriptionEn: `The free tier allows up to ${FREE_MAX_PLANNED} planned routes. PRO unlocks unlimited route planning.`,
  },
  drive_sync: {
    title: 'Záloha a synchronizace na vlastní Google Disk',
    description:
      'Uložte celý archív do svého soukromého Google Disku a přeneste data jedním kliknutím mezi telefonem a počítačem.',
    titleEn: 'Backup & sync to your Google Drive',
    descriptionEn:
      'Save your entire archive to your private Google Drive and sync data between phone and desktop in one click.',
  },
  route3d: {
    title: '3D terénní pohled a průlet trasou',
    description:
      'Prohlížejte si své i plánované trasy na realistickém 3D výškovém modelu terénu s interaktivním průletem.',
    titleEn: '3D terrain view & route flyover',
    descriptionEn:
      'Explore your logged and planned trails on a realistic 3D elevation terrain model with an interactive flyover.',
  },
  accommodation: {
    title: 'Zázemí na trase (ubytování, jídlo, parkování)',
    description:
      'Vyhledávejte turistické ubytování, restaurace a parkoviště přímo v okolí svých tras.',
    titleEn: 'Trail services (stays, food, parking)',
    descriptionEn:
      'Find hiker accommodations, restaurants, and parking spots right around your routes.',
  },
  offline_maps: {
    title: 'Stahování offline mapových balíčků do hor',
    description:
      'Předem si stáhněte mapové podklady a výškový reliéf (DEM) pro vybranou trasu nebo celý archív, aby mapa fungovala i bez signálu.',
    titleEn: 'Offline map packs for the mountains',
    descriptionEn:
      'Pre-download map tiles and elevation relief (DEM) for a route or your entire archive so maps work without signal.',
  },
  exports: {
    title: 'Tisk, PDF sestavy a export do Excelu (XLSX)',
    description:
      'Generujte tiskové kroniky výšlapů do PDF a exportujte přehledné tabulky do Excelu.',
    titleEn: 'Print, PDF reports & Excel (XLSX) export',
    descriptionEn:
      'Generate printable PDF hike chronicles and export structured spreadsheets to Excel.',
  },
  participants_notify: {
    title: 'Účastníci a e-mailové notifikace milníků',
    description:
      'Spravujte profily parťáků z výšlapů a posílejte jim diplomy při dosažení turistických milníků.',
    titleEn: 'Participants & milestone email notifications',
    descriptionEn:
      'Manage hiking buddy profiles and send them certificates when they reach trail milestones.',
  },
};

export function getProFeatureMeta(
  featureId: ProFeatureId,
  lang?: Language
): { title: string; description: string } {
  const item = PRO_FEATURE_META[featureId];
  return {
    title: pickLang(item.title, item.titleEn, lang),
    description: pickLang(item.description, item.descriptionEn, lang),
  };
}

const META_LICENSE_KEY = 'license_state_v1';
const LOCAL_STORAGE_FALLBACK_KEY = 'hz_license_state_v1';

export const DEFAULT_LICENSE_STATE: LicenseState = {
  tier: 'free',
  trialUsed: false,
};

function sanitizeHttpsUrl(raw: string | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // invalid URL
  }
  return '';
}

function getStaticFallbackConfig(): PublicBillingConfig {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  return {
    checkoutUrl: sanitizeHttpsUrl(env.VITE_CHECKOUT_URL),
    polarOrganizationId: (env.VITE_POLAR_ORGANIZATION_ID || '').trim(),
    priceLifetimeCzk: LIFETIME_PRICE_CZK,
    priceLifetimeEur: LIFETIME_PRICE_EUR,
    supportEmail: (env.VITE_SUPPORT_EMAIL || '').trim(),
    operatorName: (env.VITE_OPERATOR_NAME || '').trim(),
    operatorIco: (env.VITE_OPERATOR_ICO || '').trim(),
    operatorAddress: (env.VITE_OPERATOR_ADDRESS || '').trim(),
  };
}

/**
 * Verifies a self-contained offline license key with format:
 * HZ-V4-<4..8 ALPHANUM>-<4..8 ALPHANUM>-<4 CHAR CHECKSUM>
 * Works 100% offline and on static hosting (GitHub Pages / Cloudflare Pages) with zero server cost.
 */
export function verifyOfflineChecksumKey(rawKey: string): boolean {
  const clean = rawKey.trim().toUpperCase();
  const match = /^HZ-V4-([A-Z0-9]{4,8})-([A-Z0-9]{4,8})-([A-Z0-9]{4})$/.exec(clean);
  if (!match) return false;
  const [, partA, partB, providedChecksum] = match;
  const payload = `HZV4:${partA}:${partB}:LIFETIME250`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const expectedChecksum = (hash >>> 0).toString(36).toUpperCase().padStart(4, '0').slice(-4);
  return providedChecksum === expectedChecksum;
}

/**
 * Direct client-side Polar.sh Customer Portal License Key API activation/validation.
 * Public by design (no secret API key needed) — requires only the public organization_id.
 * Automatically falls back from /activate to /validate if the benefit has no activation limit.
 */
async function verifyDirectlyWithPolar(
  rawLicenseKey: string,
  organizationId: string,
  label = 'Horsky Zapisnik Web'
): Promise<{ valid: boolean; activationId?: string; message?: string }> {
  const key = rawLicenseKey.trim();
  const orgId = organizationId.trim();
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  const apiBase =
    env.VITE_POLAR_SANDBOX === 'true' ? 'https://sandbox-api.polar.sh' : 'https://api.polar.sh';

  const isExpired = (expiresAt?: string | null): boolean => {
    if (!expiresAt) return false;
    const ts = Date.parse(expiresAt);
    return Number.isFinite(ts) && ts <= Date.now();
  };

  const extractDetail = (data: unknown): string => {
    if (!data || typeof data !== 'object') return '';
    const d = data as { detail?: unknown; error?: unknown };
    if (typeof d.detail === 'string') return d.detail;
    if (Array.isArray(d.detail)) {
      return d.detail
        .map((item) =>
          item && typeof item === 'object' && 'msg' in item
            ? String((item as { msg?: unknown }).msg || '')
            : String(item)
        )
        .filter(Boolean)
        .join(' ');
    }
    if (typeof d.error === 'string') return d.error;
    return '';
  };

  try {
    // 1. Try /activate first (registers a device slot when activation limit is configured)
    const activateRes = await fetch(`${apiBase}/v1/customer-portal/license-keys/activate`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        key,
        organization_id: orgId,
        label,
      }),
    });

    const activateData = (await activateRes.json().catch(() => ({}))) as {
      id?: string;
      license_key?: { status?: string; expires_at?: string | null };
      detail?: unknown;
      error?: unknown;
    };

    if (activateRes.ok && activateData.license_key) {
      if (
        activateData.license_key.status === 'granted' &&
        !isExpired(activateData.license_key.expires_at)
      ) {
        return { valid: true, activationId: activateData.id };
      }
      return {
        valid: false,
        message: pickLang(
          'Tento licenční klíč již není aktivní nebo vypršel.',
          'This license key is no longer active or has expired.'
        ),
      };
    }

    const detail = extractDetail(activateData);
    const detailLower = detail.toLowerCase();

    // 2. If the Polar benefit does not require activation (no activation limit set), call /validate
    if (
      activateRes.status === 403 &&
      (detailLower.includes('does not require activation') ||
        detailLower.includes('not support activation') ||
        detailLower.includes('no activation limit'))
    ) {
      const validateRes = await fetch(`${apiBase}/v1/customer-portal/license-keys/validate`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          key,
          organization_id: orgId,
        }),
      });

      const validateData = (await validateRes.json().catch(() => ({}))) as {
        status?: string;
        expires_at?: string | null;
        detail?: unknown;
        error?: unknown;
      };

      if (validateRes.ok && validateData.status === 'granted' && !isExpired(validateData.expires_at)) {
        return { valid: true };
      }

      return {
        valid: false,
        message: pickLang(
          'Licenční klíč nebyl ověřen nebo již není aktivní.',
          'The license key could not be verified or is no longer active.'
        ),
      };
    }

    if (detailLower.includes('limit') || detailLower.includes('activation')) {
      return {
        valid: false,
        message: pickLang(
          'Licenční klíč již vyčerpal maximální počet aktivovaných zařízení.',
          'This license key has reached its maximum number of activated devices.'
        ),
      };
    }

    if (activateRes.status === 404 || detailLower.includes('not found')) {
      return {
        valid: false,
        message: pickLang(
          'Licenční klíč nebyl nalezen. Zkontrolujte prosím přesný tvar klíče z e-mailu.',
          'License key not found. Please check the exact key from your email.'
        ),
      };
    }

    return {
      valid: false,
      message:
        detail ||
        pickLang(
          'Licenční klíč nebyl rozpoznán. Zkontrolujte prosím překlepy.',
          'License key was not recognized. Please check for typos.'
        ),
    };
  } catch {
    return {
      valid: false,
      message: pickLang(
        'Nelze se spojit s licenčním serverem Polar. Zkontrolujte připojení k internetu.',
        'Could not connect to the Polar license server. Please check your internet connection.'
      ),
    };
  }
}

/**
 * Direct client-side Lemon Squeezy Public License API activation (legacy fallback).
 */
async function verifyDirectlyWithLemonSqueezy(
  licenseKey: string,
  instanceName = 'HorskyZapisnikWeb'
): Promise<{ valid: boolean; customerEmail?: string; message?: string }> {
  try {
    const body = new URLSearchParams({
      license_key: licenseKey,
      instance_name: instanceName,
    });
    const res = await fetch('https://api.lemonsqueezy.com/v1/licenses/activate', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    const data = (await res.json()) as {
      activated?: boolean;
      valid?: boolean;
      error?: string;
      license_key?: { status?: string };
      meta?: { customer_email?: string };
    };

    if (
      res.ok &&
      (data.activated || data.valid) &&
      (!data.license_key?.status || data.license_key.status === 'active')
    ) {
      return {
        valid: true,
        customerEmail:
          typeof data.meta?.customer_email === 'string' ? data.meta.customer_email : undefined,
      };
    }

    return {
      valid: false,
      message:
        data.error ||
        pickLang(
          'Licenční klíč nebyl rozpoznán nebo již vyčerpal počet aktivací.',
          'License key was not recognized or has reached its activation limit.'
        ),
    };
  } catch {
    return {
      valid: false,
      message: pickLang(
        'Nelze se spojit s licenčním serverem. Zkontrolujte připojení k internetu.',
        'Could not connect to the license server. Please check your internet connection.'
      ),
    };
  }
}

export function hasProAccess(state: LicenseState): boolean {
  if (state.tier === 'pro') return true;
  if (state.tier === 'trial' && state.trialEndsAt) {
    return Date.now() < new Date(state.trialEndsAt).getTime();
  }
  return false;
}

export function getTrialDaysRemaining(state: LicenseState): number {
  if (state.tier !== 'trial' || !state.trialEndsAt) return 0;
  const diffMs = new Date(state.trialEndsAt).getTime() - Date.now();
  if (diffMs <= 0) return 0;
  return Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

export function loadLicenseStateSync(): LicenseState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_FALLBACK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LicenseState;
      if (parsed && typeof parsed === 'object' && parsed.tier) {
        return normalizeLicenseState(parsed);
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_LICENSE_STATE;
}

function normalizeLicenseState(state: LicenseState): LicenseState {
  if (state.tier === 'trial' && state.trialEndsAt) {
    if (Date.now() >= new Date(state.trialEndsAt).getTime()) {
      return {
        ...state,
        tier: 'free',
        trialUsed: true,
      };
    }
  }
  return state;
}

export async function loadLicenseState(): Promise<LicenseState> {
  const fromDb = await getMetaValue<LicenseState>(META_LICENSE_KEY);
  if (fromDb && fromDb.tier) {
    const normalized = normalizeLicenseState(fromDb);
    try {
      localStorage.setItem(LOCAL_STORAGE_FALLBACK_KEY, JSON.stringify(normalized));
    } catch {
      // ignore
    }
    return normalized;
  }
  return loadLicenseStateSync();
}

export async function saveLicenseState(state: LicenseState): Promise<void> {
  const normalized = normalizeLicenseState(state);
  try {
    localStorage.setItem(LOCAL_STORAGE_FALLBACK_KEY, JSON.stringify(normalized));
  } catch {
    // ignore
  }
  await setMetaValue(META_LICENSE_KEY, normalized);
}

export async function activateSevenDayTrial(current: LicenseState): Promise<LicenseState> {
  if (current.trialUsed) {
    throw new Error(
      pickLang(
        '7denní zkušební verze PRO již byla na tomto zařízení využita.',
        'The 7-day PRO trial has already been used on this device.'
      )
    );
  }
  const now = new Date();
  const ends = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
  const next: LicenseState = {
    ...current,
    tier: 'trial',
    trialUsed: true,
    trialStartedAt: now.toISOString(),
    trialEndsAt: ends.toISOString(),
  };
  await saveLicenseState(next);
  return next;
}

export async function activateLicenseKeyOnServer(
  licenseKey: string,
  email?: string,
  current?: LicenseState,
  polarOrganizationId?: string
): Promise<{ state: LicenseState; message: string }> {
  const trimmedKey = licenseKey.trim();
  const normalizedKey = trimmedKey.toUpperCase();
  if (trimmedKey.length < 4 || trimmedKey.length > 128) {
    throw new Error(
      pickLang('Neplatný formát licenčního klíče.', 'Invalid license key format.')
    );
  }

  const finalizeActivation = async (opts: {
    customerEmail?: string;
    activationId?: string;
    isDemo?: boolean;
    activatedAt?: string;
    message: string;
  }) => {
    const next: LicenseState = {
      tier: 'pro',
      trialUsed: current?.trialUsed ?? false,
      trialStartedAt: current?.trialStartedAt,
      trialEndsAt: current?.trialEndsAt,
      licenseKey: trimmedKey,
      activationId: opts.activationId,
      customerEmail: opts.customerEmail || email?.trim() || undefined,
      activatedAt: opts.activatedAt || new Date().toISOString(),
      isDemo: Boolean(opts.isDemo),
    };
    await saveLicenseState(next);
    return { state: next, message: opts.message };
  };

  // 1. Instant offline verification for self-contained signed HZ-V4-... key
  if (verifyOfflineChecksumKey(normalizedKey)) {
    return finalizeActivation({
      isDemo: false,
      message: pickLang(
        'Doživotní licence Horský zápisník PRO byla úspěšně aktivována.',
        'Mountain Journal PRO lifetime license has been activated.'
      ),
    });
  }

  // 2. Try backend API (/api/license/verify) when running on Node.js / Cloud Run
  let backendReachable = false;
  try {
    const res = await fetch('/api/license/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        licenseKey: trimmedKey,
        email: email?.trim() || '',
        instanceName: 'HorskyZapisnikWeb',
      }),
    });

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      backendReachable = true;
      const data = (await res.json()) as {
        valid?: boolean;
        activationId?: string;
        customerEmail?: string;
        activatedAt?: string;
        isDemo?: boolean;
        message?: string;
      };

      if (res.ok && data.valid) {
        return finalizeActivation({
          activationId: data.activationId,
          customerEmail: data.customerEmail,
          activatedAt: data.activatedAt,
          isDemo: data.isDemo,
          message:
            data.message ||
            pickLang(
              'Doživotní licence PRO byla aktivována.',
              'Lifetime PRO license has been activated.'
            ),
        });
      }

      if (res.status === 400) {
        throw new Error(
          data.message || pickLang('Licenční klíč nebyl rozpoznán.', 'License key was not recognized.')
        );
      }
    }
  } catch (err: unknown) {
    if (backendReachable && err instanceof Error) {
      throw err;
    }
    // If /api/license/verify is not present (e.g. static GitHub Pages hosting), fall through to direct provider verification
  }

  // 3. Polar.sh Customer Portal public License Key API (primary for GitHub Pages static hosting)
  const resolvedPolarOrgId = (
    polarOrganizationId ||
    getStaticFallbackConfig().polarOrganizationId ||
    ''
  ).trim();

  if (resolvedPolarOrgId) {
    const polarResult = await verifyDirectlyWithPolar(trimmedKey, resolvedPolarOrgId);
    if (polarResult.valid) {
      return finalizeActivation({
        activationId: polarResult.activationId,
        isDemo: false,
        message: pickLang(
          'Doživotní licence Horský zápisník PRO byla ověřena přes Polar a aktivována.',
          'Mountain Journal PRO lifetime license was verified via Polar and activated.'
        ),
      });
    }
    throw new Error(
      polarResult.message ||
        pickLang(
          'Licenční klíč nebyl rozpoznán. Zkontrolujte prosím překlepy nebo kontaktujte podporu.',
          'License key was not recognized. Please check for typos or contact support.'
        )
    );
  }

  // 4. Legacy Lemon Squeezy direct fallback (if Polar org ID is not configured)
  const lsResult = await verifyDirectlyWithLemonSqueezy(trimmedKey);
  if (lsResult.valid) {
    return finalizeActivation({
      customerEmail: lsResult.customerEmail,
      isDemo: false,
      message: pickLang(
        'Doživotní licence Horský zápisník PRO byla ověřena a aktivována.',
        'Mountain Journal PRO lifetime license has been verified and activated.'
      ),
    });
  }

  throw new Error(
    lsResult.message ||
      pickLang(
        'Licenční klíč nebyl rozpoznán. Zkontrolujte prosím překlepy nebo kontaktujte podporu.',
        'License key was not recognized. Please check for typos or contact support.'
      )
  );
}

export async function deactivateToFree(current: LicenseState): Promise<LicenseState> {
  const next: LicenseState = {
    tier: 'free',
    trialUsed: current.trialUsed,
    trialStartedAt: current.trialStartedAt,
    trialEndsAt: current.trialEndsAt,
  };
  await saveLicenseState(next);
  return next;
}

export async function fetchPublicBillingConfig(): Promise<PublicBillingConfig> {
  const fallback = getStaticFallbackConfig();
  try {
    const res = await fetch('/api/config/public');
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      return fallback;
    }
    const data = (await res.json()) as Partial<PublicBillingConfig>;
    return {
      checkoutUrl: sanitizeHttpsUrl(data.checkoutUrl) || fallback.checkoutUrl,
      polarOrganizationId:
        typeof data.polarOrganizationId === 'string' && data.polarOrganizationId.trim()
          ? data.polarOrganizationId.trim()
          : fallback.polarOrganizationId,
      priceLifetimeCzk:
        typeof data.priceLifetimeCzk === 'number' ? data.priceLifetimeCzk : LIFETIME_PRICE_CZK,
      priceLifetimeEur:
        typeof data.priceLifetimeEur === 'number' ? data.priceLifetimeEur : LIFETIME_PRICE_EUR,
      supportEmail:
        typeof data.supportEmail === 'string' && data.supportEmail.trim()
          ? data.supportEmail.trim()
          : fallback.supportEmail,
      operatorName:
        typeof data.operatorName === 'string' && data.operatorName.trim()
          ? data.operatorName.trim()
          : fallback.operatorName,
      operatorIco:
        typeof data.operatorIco === 'string' && data.operatorIco.trim()
          ? data.operatorIco.trim()
          : fallback.operatorIco,
      operatorAddress:
        typeof data.operatorAddress === 'string' && data.operatorAddress.trim()
          ? data.operatorAddress.trim()
          : fallback.operatorAddress,
    };
  } catch {
    return fallback;
  }
}
