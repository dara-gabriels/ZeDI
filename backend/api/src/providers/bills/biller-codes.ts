/**
 * Canonical biller codes used across the app.
 * Frontend sends these codes; backend resolves them to provider-specific IDs.
 *
 * Flutterwave biller codes: https://developer.flutterwave.com/reference/bill-payment
 * VTPass service IDs: https://vtpass.com/documentation/
 */
import type { BillCategory } from './bills.adapter';

/** Phone-number prefix → network map for airtime auto-detection (§2.11) */
export const PHONE_PREFIX_NETWORK: Record<string, string> = {
  '0803': 'MTN', '0806': 'MTN', '0703': 'MTN', '0706': 'MTN',
  '0813': 'MTN', '0816': 'MTN', '0810': 'MTN', '0814': 'MTN',
  '0903': 'MTN', '0906': 'MTN', '0913': 'MTN', '0916': 'MTN',
  '0802': 'AIRTEL', '0808': 'AIRTEL', '0708': 'AIRTEL', '0812': 'AIRTEL',
  '0701': 'AIRTEL', '0902': 'AIRTEL', '0907': 'AIRTEL', '0901': 'AIRTEL',
  '0805': 'GLO', '0807': 'GLO', '0705': 'GLO', '0815': 'GLO',
  '0811': 'GLO', '0905': 'GLO', '0915': 'GLO',
  '0809': '9MOBILE', '0817': '9MOBILE', '0818': '9MOBILE',
  '0909': '9MOBILE', '0908': '9MOBILE',
};

/** Detect network from phone number. Returns null if ambiguous/unknown. */
export function detectNetwork(phone: string): string | null {
  const prefix = phone.replace(/^(\+234|234)/, '0').slice(0, 4);
  return PHONE_PREFIX_NETWORK[prefix] ?? null;
}

/** All 11 electricity DisCos with Flutterwave biller codes (§2.12) */
export const DISCO_BILLERS: Array<{
  id: string;
  name: string;
  prepaidCode: string;
  postpaidCode: string;
}> = [
  { id: 'ikeja',    name: 'Ikeja Electric',              prepaidCode: 'IKEDC_PREPAID',   postpaidCode: 'IKEDC_POSTPAID' },
  { id: 'eko',      name: 'Eko Electric (EKEDC)',         prepaidCode: 'EKEDC_PREPAID',   postpaidCode: 'EKEDC_POSTPAID' },
  { id: 'aedc',     name: 'Abuja Electric (AEDC)',        prepaidCode: 'AEDC_PREPAID',    postpaidCode: 'AEDC_POSTPAID' },
  { id: 'ibedc',    name: 'Ibadan Electric (IBEDC)',      prepaidCode: 'IBEDC_PREPAID',   postpaidCode: 'IBEDC_POSTPAID' },
  { id: 'phed',     name: 'Port Harcourt Electric (PHED)',prepaidCode: 'PHED_PREPAID',    postpaidCode: 'PHED_POSTPAID' },
  { id: 'kedco',    name: 'Kano Electric (KEDCO)',        prepaidCode: 'KEDCO_PREPAID',   postpaidCode: 'KEDCO_POSTPAID' },
  { id: 'eedc',     name: 'Enugu Electric (EEDC)',        prepaidCode: 'EEDC_PREPAID',    postpaidCode: 'EEDC_POSTPAID' },
  { id: 'jed',      name: 'Jos Electric (JED)',           prepaidCode: 'JED_PREPAID',     postpaidCode: 'JED_POSTPAID' },
  { id: 'kaduna',   name: 'Kaduna Electric',              prepaidCode: 'KADUNA_PREPAID',  postpaidCode: 'KADUNA_POSTPAID' },
  { id: 'bedc',     name: 'Benin Electric (BEDC)',        prepaidCode: 'BEDC_PREPAID',    postpaidCode: 'BEDC_POSTPAID' },
  { id: 'yedc',     name: 'Yola Electric (YEDC)',         prepaidCode: 'YEDC_PREPAID',    postpaidCode: 'YEDC_POSTPAID' },
];

/** Services routed to VTPass (betting) */
export const VTPASS_SERVICE_IDS: Record<string, string> = {
  'bet9ja':    'bet9ja',
  'sportybet': 'sportybet',
  '1xbet':     '1xbet',
};

/**
 * VTpass serviceIDs for airtime/data/cable, used by VTpassBillsProvider as a
 * transfer-style fallback (see failover-bills.provider.ts). Verified against
 * VTpass's published API docs during this rebuild (2026):
 *   - Airtime: https://vtpass.com/documentation/mtn-airtime-vtu-api/ (serviceID: "mtn"), same pattern confirmed for glo/airtel/9mobile pages.
 *   - Data: https://vtpass.com/documentation/mtn-data/ and sibling pages (serviceID: "mtn-data" etc.)
 *   - Cable: https://vtpass.com/documentation/gotv-subscription-api/ (serviceID: "gotv", confirmed via the Variation Codes API example); dstv/startimes follow the same documented naming convention but weren't independently confirmed with a live example — verify against `GET /api/services?identifier=tv-subscription` before relying on them.
 *
 * Deliberately does NOT include electricity or streaming — VTpass's exact
 * per-DISCO serviceID slugs (e.g. is Ikeja Electric "ikeja-electric" or
 * "ikedc"?) weren't confirmed against a live example during this pass, and
 * getting that wrong on an electricity payment — the highest-volume bill
 * category — is a real-money risk worth a 5-minute verification call to
 * `GET /api/services?identifier=electricity-bill` before enabling, not a
 * guess. See docs/rebuild-plan/12-PHASE-2-BILLS-NIN-SMS-FAILOVER.md.
 */
export const VTPASS_AIRTIME_SERVICE_IDS: Record<string, string> = {
  MTN: 'mtn',
  AIRTEL: 'airtel',
  GLO: 'glo',
  '9MOBILE': 'etisalat',
};

export const VTPASS_DATA_SERVICE_IDS: Record<string, string> = {
  MTN: 'mtn-data',
  AIRTEL: 'airtel-data',
  GLO: 'glo-data',
  '9MOBILE': 'etisalat-data',
};

export const VTPASS_CABLE_SERVICE_IDS: Record<string, string> = {
  GOTV: 'gotv',
  DSTV: 'dstv',
  STARTIMES: 'startimes',
};

/** Categories where the VTpass serviceID mapping above is confirmed enough
 *  to trust in an automatic failover. Electricity/streaming excluded — see
 *  the comment above VTPASS_AIRTIME_SERVICE_IDS. Betting is ALSO excluded,
 *  for a different reason: FlutterwaveBillsProvider already routes betting
 *  entirely through VTpass internally (see vtpassPay/vtpassValidate in that
 *  file) — so "primary" and "secondary" would both hit VTpass, and retrying
 *  the same provider's failed call a second time isn't failover, it's just
 *  a redundant retry against the one path that already failed. */
export const SAFE_BILLS_FAILOVER_CATEGORIES: ReadonlySet<BillCategory> = new Set<BillCategory>([
  'airtime',
  'data',
  'cable',
]);

/** Services routed to Flutterwave */
export const FLUTTERWAVE_BILLER_TYPES: Record<string, string> = {
  airtime:     'AIRTIME',
  data:        'DATA_BUNDLE',
  cable:       'CABLE',
  streaming:   'STREAMING',
  electricity: 'ELECTRICITY',
};
