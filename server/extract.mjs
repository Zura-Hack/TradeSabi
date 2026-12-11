const NUM = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90,
};

const UNITS = 'bag|bags|carton|cartons|piece|pieces|paint|paints|basket|baskets|dozen|dozens|cup|cups|kilo|kilos|kg|litre|litres|pack|packs|sack|sacks|tin|tins|bottle|bottles|roll|rolls|yard|yards';

// "forty-five thousand" -> "45000", so the spoken numbers reduce to plain digits
function digitize(s) {
  const out = [];
  let total = 0;
  let cur = 0;
  let hit = false;
  for (const tok of s.toLowerCase().split(/[\s-]+/)) {
    const t = tok.replace(/[^a-z0-9]/g, '');
    if (/^\d+$/.test(t)) { cur += Number(t); hit = true; }
    else if (NUM[t]) { cur += NUM[t]; hit = true; }
    else if (t === 'hundred') { cur = (cur || 1) * 100; hit = true; }
    else if (t === 'thousand') { total += (cur || 1) * 1000; cur = 0; hit = true; }
    else {
      if (hit) out.push(String(total + cur));
      total = 0;
      cur = 0;
      hit = false;
      out.push(tok);
    }
  }
  if (hit) out.push(String(total + cur));
  return out.join(' ');
}

// shortcut: rule parser only handles one item per note and English/Pidgin number words.
// Upgrade to the LLM path (LLM_API_KEY) for anything richer.
export function rules(text) {
  const s = digitize(text.replace(/,/g, ''));
  const kind = /^\s*(i\s+)?(bought|buy|purchase)/i.test(text) ? 'purchase' : 'sale';
  const qm = s.match(new RegExp(`\\b(\\d+)\\s+(${UNITS})\\b\\s*(?:of\\s+)?([a-z]+)?`, 'i'));
  const pm = s.match(/\b(?:at|each|per|for)\s+(\d+)/i) ?? s.match(/\b(\d+)\s*(?:each|per)\b/i);
  const paidM = s.match(/\b(?:carry|paid|pay)\s+(\d+)/i);
  const customer =
    s.match(/\b(?:to|for)\s+([a-z]+)\b(?!\s*\d)/i)?.[1] ??
    s.match(/\bcarry\s+\d+\s+(?:for\s+)?([a-z]+)/i)?.[1] ??
    null;

  const qty = qm ? Number(qm[1]) : 1;
  const unit_price = pm ? Number(pm[1]) : null;
  return {
    kind,
    item: qm?.[3] && !NUM[qm[3]] ? qm[3] : null,
    qty,
    unit_price,
    customer: customer && !NUM[customer] && !['each', 'per', 'the', 'am', 'and', 'carry', 'paid'].includes(customer) ? customer : null,
    amount_paid: paidM ? Number(paidM[1]) : null,
  };
}

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['kind', 'item', 'qty', 'unit_price', 'customer', 'amount_paid'],
  properties: {
    kind: { type: 'string', enum: ['sale', 'purchase'] },
    item: { type: ['string', 'null'] },
    qty: { type: 'number' },
    unit_price: { type: ['number', 'null'] },
    customer: { type: ['string', 'null'] },
    amount_paid: { type: ['number', 'null'] },
  },
};

async function llm(text) {
  const res = await fetch((process.env.LLM_BASE_URL ?? 'https://api.openai.com/v1') + '/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.LLM_API_KEY}` },
    body: JSON.stringify({
      model: process.env.LLM_MODEL ?? 'gpt-4o-mini',
      temperature: 0,
      response_format: { type: 'json_schema', json_schema: { name: 'entry', strict: true, schema: SCHEMA } },
      messages: [
        { role: 'system', content: 'Extract one sales ledger entry from a Nigerian trader\'s note. Prices are naira. amount_paid is what the customer handed over now, null if unpaid.' },
        { role: 'user', content: text },
      ],
    }),
  });
  if (!res.ok) throw new Error(`llm ${res.status}: ${await res.text()}`);
  return JSON.parse((await res.json()).choices[0].message.content);
}

export async function extract(text) {
  if (!process.env.LLM_API_KEY) return rules(text);
  try {
    return await llm(text);
  } catch (err) {
    // A dead LLM must not kill a demo: fall back to the offline parser.
    console.error('llm failed, using rules:', err.message);
    return rules(text);
  }
}
