import type { VoiceItem } from './types';

export type Extracted = VoiceItem['extracted'];

const NUM: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
  eighty: 80, ninety: 90, a: 1, an: 1,
};

const UNIT = 'bag|bags|carton|cartons|piece|pieces|dozen|dozens|litre|litres|liter|liters|kg|kilo|kilos|pack|packs|bottle|bottles|cup|cups|bucket|buckets';

const STOP = new Set([
  'i', 'we', 'sell', 'sold', 'sale', 'the', 'of', 'for', 'at', 'each', 'per', 'to', 'from', 'and',
  'carry', 'carried', 'paid', 'pay', 'gave', 'give', 'collected', 'received', 'bought', 'buy',
  'purchase', 'today', 'naira', 'money', 'cash', 'credit', 'customer', 'he', 'she', 'go', 'will',
  'my', 'me', 'him', 'her', 'total', 'unit', 'deposit', 'spent', 'transport', 'fuel', 'rent',
  ...UNIT.split('|'),
]);

// Spoken numbers ("forty five thousand") become digits so the rest is one pattern.
function wordsToDigits(text: string) {
  const out: string[] = [];
  let cur = 0;
  let total = 0;
  let hit = false;
  const flush = () => {
    if (hit) out.push(String(total + cur));
    cur = 0;
    total = 0;
    hit = false;
  };
  for (const raw of text.split(/\s+/)) {
    const w = raw.replace(/[^a-z]/g, '');
    if (w in NUM) { cur += NUM[w]; hit = true; continue; }
    if (w === 'hundred') { cur = Math.max(1, cur) * 100; hit = true; continue; }
    if (w === 'thousand') { total += Math.max(1, cur) * 1000; cur = 0; hit = true; continue; }
    flush();
    out.push(raw);
  }
  flush();
  return out.join(' ');
}

function title(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Turns a dictated sentence into a ledger draft. Used for both live speech
 * and typed notes; nothing here is saved until the trader confirms it.
 */
export function parseNote(raw: string): { transcript: string; confidence: number; extracted: Extracted } {
  const text = wordsToDigits(raw.replace(/\u20a6/g, ' ').replace(/,/g, '').toLowerCase())
    .replace(/\s+/g, ' ')
    .trim();

  const kind: Extracted['kind'] =
    /^(i |we )?(paid|pay|spent|bought|buy|purchase)\b/.test(text) ||
    /\b(transport|fuel|rent|diesel|airtime)\b/.test(text)
      ? 'expense'
      : 'sale';

  const qm = text.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${UNIT})`));
  const qty = qm ? Number(qm[1]) : 1;

  let price = 0;
  const each = text.match(/(\d{2,})\s*(?:naira\s*)?(?:each|per)\b/);
  const at = text.match(/(?:at|@|per|for)\s+(\d{2,})/);
  price = Number(each?.[1] ?? at?.[1] ?? 0);
  if (!price) {
    const nums = (text.match(/\d{2,}/g) ?? []).map(Number).filter(n => n !== qty);
    price = nums.length ? Math.max(...nums) : 0;
  }

  const pm = text.match(/(?:carry|carried|pay|paid|gave|give|collected|received|deposit)\s+(\d{2,})/);
  const cm = text.match(/(?:to|for)\s+([a-z]{3,})\b/);
  const customerName = cm && !STOP.has(cm[1]) ? title(cm[1]) : undefined;

  const amountPaid = pm
    ? Number(pm[1])
    : kind === 'expense' || !customerName
      ? qty * price
      : 0;

  const description = text
    .split(' ')
    .filter(w => w && !/^\d/.test(w) && !STOP.has(w))
    .slice(0, 5)
    .map(title)
    .join(' ');

  let confidence = 0.55;
  if (price > 0) confidence += 0.22;
  if (qm) confidence += 0.1;
  if (customerName) confidence += 0.07;
  if (description) confidence += 0.05;

  return {
    transcript: raw.trim(),
    confidence: Math.min(0.97, Number(confidence.toFixed(2))),
    extracted: {
      kind,
      description,
      qty,
      unitPrice: price,
      customerName: kind === 'sale' ? customerName : undefined,
      amountPaid,
    },
  };
}

/** Empty draft for someone who would rather type than speak. */
export function blankDraft(durationSec = 0) {
  return {
    durationSec,
    transcript: 'Typed by hand',
    confidence: 0.5,
    extracted: {
      kind: 'sale',
      description: '',
      qty: 1,
      unitPrice: 0,
      amountPaid: 0,
    } satisfies Extracted as Extracted,
  };
}
