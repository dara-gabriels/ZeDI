import type { BillCategory } from './api';

export interface BillPlan {
  name: string;
  code: string;
  amountKobo: number;
}

export interface BillBiller {
  name: string;
  code: string;
  type?: 'prepaid' | 'postpaid';
}

export interface BillServiceDef {
  id: string;
  name: string;
  category: BillCategory;
  icon: string;
  idLabel: string;
  inputMode?: 'numeric' | 'text' | 'email';
  maxLength?: number;
  hasNetworkPicker?: boolean;
  requiresCustomerValidation: boolean;
  billers?: BillBiller[];   // shown before details step (e.g. electricity DisCos)
  plans?: BillPlan[];
}

export const NETWORKS = ['MTN', 'Airtel', 'Glo', '9mobile'] as const;
export type Network = (typeof NETWORKS)[number];

/** Phone prefix → network (§2.11) */
const PREFIX_MAP: Record<string, Network> = {
  '0803': 'MTN',   '0806': 'MTN',   '0703': 'MTN',   '0706': 'MTN',
  '0813': 'MTN',   '0816': 'MTN',   '0810': 'MTN',   '0814': 'MTN',
  '0903': 'MTN',   '0906': 'MTN',   '0913': 'MTN',   '0916': 'MTN',
  '0802': 'Airtel','0808': 'Airtel','0708': 'Airtel', '0812': 'Airtel',
  '0701': 'Airtel','0902': 'Airtel','0907': 'Airtel', '0901': 'Airtel',
  '0805': 'Glo',   '0807': 'Glo',   '0705': 'Glo',   '0815': 'Glo',
  '0811': 'Glo',   '0905': 'Glo',   '0915': 'Glo',
  '0809': '9mobile','0817': '9mobile','0818': '9mobile',
  '0909': '9mobile','0908': '9mobile',
};

export function detectNetwork(phone: string): Network | null {
  const normalised = phone.replace(/^(\+234|234)/, '0');
  return PREFIX_MAP[normalised.slice(0, 4)] ?? null;
}

/** All electricity DisCos — all 11 (§2.12) */
const ELECTRICITY_BILLERS: BillBiller[] = [
  { name: 'Ikeja Electric — Prepaid',              code: 'IKEDC_PREPAID',   type: 'prepaid' },
  { name: 'Ikeja Electric — Postpaid',             code: 'IKEDC_POSTPAID',  type: 'postpaid' },
  { name: 'Eko Electric (EKEDC) — Prepaid',        code: 'EKEDC_PREPAID',   type: 'prepaid' },
  { name: 'Eko Electric (EKEDC) — Postpaid',       code: 'EKEDC_POSTPAID',  type: 'postpaid' },
  { name: 'Abuja Electric (AEDC) — Prepaid',       code: 'AEDC_PREPAID',    type: 'prepaid' },
  { name: 'Abuja Electric (AEDC) — Postpaid',      code: 'AEDC_POSTPAID',   type: 'postpaid' },
  { name: 'Ibadan Electric (IBEDC) — Prepaid',     code: 'IBEDC_PREPAID',   type: 'prepaid' },
  { name: 'Ibadan Electric (IBEDC) — Postpaid',    code: 'IBEDC_POSTPAID',  type: 'postpaid' },
  { name: 'Port Harcourt Electric (PHED)',          code: 'PHED_PREPAID',    type: 'prepaid' },
  { name: 'Kano Electric (KEDCO) — Prepaid',       code: 'KEDCO_PREPAID',   type: 'prepaid' },
  { name: 'Kano Electric (KEDCO) — Postpaid',      code: 'KEDCO_POSTPAID',  type: 'postpaid' },
  { name: 'Enugu Electric (EEDC) — Prepaid',       code: 'EEDC_PREPAID',    type: 'prepaid' },
  { name: 'Enugu Electric (EEDC) — Postpaid',      code: 'EEDC_POSTPAID',   type: 'postpaid' },
  { name: 'Jos Electric (JED) — Prepaid',          code: 'JED_PREPAID',     type: 'prepaid' },
  { name: 'Jos Electric (JED) — Postpaid',         code: 'JED_POSTPAID',    type: 'postpaid' },
  { name: 'Kaduna Electric — Prepaid',             code: 'KADUNA_PREPAID',  type: 'prepaid' },
  { name: 'Kaduna Electric — Postpaid',            code: 'KADUNA_POSTPAID', type: 'postpaid' },
  { name: 'Benin Electric (BEDC) — Prepaid',       code: 'BEDC_PREPAID',    type: 'prepaid' },
  { name: 'Benin Electric (BEDC) — Postpaid',      code: 'BEDC_POSTPAID',   type: 'postpaid' },
  { name: 'Yola Electric (YEDC) — Prepaid',        code: 'YEDC_PREPAID',    type: 'prepaid' },
  { name: 'Yola Electric (YEDC) — Postpaid',       code: 'YEDC_POSTPAID',   type: 'postpaid' },
];

export const BILL_SERVICES: BillServiceDef[] = [
  {
    id: 'netflix',
    name: 'Netflix',
    category: 'streaming',
    icon: 'Tv',
    idLabel: 'Email Address',
    inputMode: 'email',
    requiresCustomerValidation: true,
    plans: [
      { name: 'Standard with ads', code: 'NETFLIX_SD_ADS', amountKobo: 290000 },
      { name: 'Standard',          code: 'NETFLIX_SD',     amountKobo: 400000 },
      { name: 'Premium',           code: 'NETFLIX_PREM',   amountKobo: 550000 },
    ],
  },
  {
    id: 'dstv',
    name: 'DSTV',
    category: 'cable',
    icon: 'Tv',
    idLabel: 'Smart Card Number',
    inputMode: 'numeric',
    requiresCustomerValidation: true,
    plans: [
      { name: 'Padi',     code: 'DSTV_PADI',    amountKobo:  240000 },
      { name: 'Yanga',    code: 'DSTV_YANGA',   amountKobo:  350000 },
      { name: 'Confam',   code: 'DSTV_CONFAM',  amountKobo:  620000 },
      { name: 'Compact',  code: 'DSTV_COMPACT', amountKobo: 1050000 },
      { name: 'Premium',  code: 'DSTV_PREMIUM', amountKobo: 2450000 },
    ],
  },
  {
    id: 'gotv',
    name: 'GOtv',
    category: 'cable',
    icon: 'Tv',
    idLabel: 'IUC Number',
    inputMode: 'numeric',
    requiresCustomerValidation: true,
    plans: [
      { name: 'Smallie', code: 'GOTV_SMALLIE', amountKobo:  140000 },
      { name: 'Jinja',   code: 'GOTV_JINJA',   amountKobo:  210000 },
      { name: 'Jolli',   code: 'GOTV_JOLLI',   amountKobo:  330000 },
      { name: 'Max',     code: 'GOTV_MAX',      amountKobo:  450000 },
      { name: 'Supa',    code: 'GOTV_SUPA',     amountKobo:  640000 },
    ],
  },
  {
    id: 'airtime',
    name: 'Airtime',
    category: 'airtime',
    icon: 'Phone',
    idLabel: 'Phone Number',
    inputMode: 'numeric',
    maxLength: 11,
    hasNetworkPicker: true,
    requiresCustomerValidation: false,
  },
  {
    id: 'data',
    name: 'Mobile Data',
    category: 'data',
    icon: 'Wifi',
    idLabel: 'Phone Number',
    inputMode: 'numeric',
    maxLength: 11,
    hasNetworkPicker: true,
    requiresCustomerValidation: false,
    plans: [
      { name: '500MB – 1 day',  code: 'DATA_500MB_1D',  amountKobo:  10000 },
      { name: '1GB – 1 day',    code: 'DATA_1GB_1D',    amountKobo:  30000 },
      { name: '2GB – 2 days',   code: 'DATA_2GB_2D',    amountKobo:  50000 },
      { name: '5GB – 30 days',  code: 'DATA_5GB_30D',   amountKobo: 150000 },
      { name: '10GB – 30 days', code: 'DATA_10GB_30D',  amountKobo: 300000 },
      { name: '20GB – 30 days', code: 'DATA_20GB_30D',  amountKobo: 500000 },
    ],
  },
  {
    id: 'electricity',
    name: 'Electricity',
    category: 'electricity',
    icon: 'Zap',
    idLabel: 'Meter Number',
    inputMode: 'numeric',
    requiresCustomerValidation: true,
    billers: ELECTRICITY_BILLERS,
  },
  {
    id: 'bet9ja',
    name: 'Bet9ja',
    category: 'betting',
    icon: 'TrendingUp',
    idLabel: 'User ID',
    requiresCustomerValidation: true,
  },
  {
    id: 'sportybet',
    name: 'SportyBet',
    category: 'betting',
    icon: 'TrendingUp',
    idLabel: 'User ID',
    requiresCustomerValidation: true,
  },
  {
    id: '1xbet',
    name: '1xBet',
    category: 'betting',
    icon: 'TrendingUp',
    idLabel: 'Account Number',
    requiresCustomerValidation: true,
  },
];
