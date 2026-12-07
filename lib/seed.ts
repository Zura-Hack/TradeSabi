import type { AuthEvent, Db, Transaction, Line } from './types';
import { daysAgo, uid } from './format';

let s = 42;
const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));

const at = (days: number, hour = 10) => {
  const d = new Date(daysAgo(days));
  d.setHours(hour, int(0, 59), 0, 0);
  return d.toISOString();
};

const CATS = [
  { id: 'grains', name: 'Grains' },
  { id: 'oils', name: 'Oils' },
  { id: 'provisions', name: 'Provisions' },
  { id: 'household', name: 'Household' },
];

const PRODUCTS = [
  ['rice50', 'Rice (50kg bag)', 'grains', 52000, 59000, 24, 6, 'bag'],
  ['rice25', 'Rice (25kg bag)', 'grains', 28000, 32000, 15, 5, 'bag'],
  ['beans', 'Beans (50kg bag)', 'grains', 47000, 55000, 8, 4, 'bag'],
  ['garri', 'Garri (10kg)', 'grains', 6500, 8200, 40, 10, 'bag'],
  ['oil5', 'Vegetable oil (5L)', 'oils', 7800, 9500, 30, 8, 'jerrycan'],
  ['oil10', 'Vegetable oil (10L)', 'oils', 15000, 18500, 12, 5, 'jerrycan'],
  ['flour', 'Golden Penny flour (50kg)', 'grains', 41000, 47500, 10, 4, 'bag'],
  ['semovita', 'Semovita (10kg)', 'provisions', 11500, 14000, 18, 6, 'bag'],
  ['milk', 'Peak milk (carton)', 'provisions', 21000, 24500, 3, 4, 'carton'],
  ['sugar', 'Sugar (50kg)', 'provisions', 39000, 45000, 2, 3, 'bag'],
  ['detergent', 'Ariel detergent (carton)', 'household', 13500, 16500, 20, 6, 'carton'],
  ['water', 'Bottled water (pack)', 'household', 1500, 2200, 60, 15, 'pack'],
] as const;

const CUSTOMERS = [
  ['Chidi Okafor', '08031234567', 'Buys rice in bulk every Monday.'],
  ['Amina Yusuf', '08062345678', 'Runs a small restaurant on Adeta Road.'],
  ['Tunde Bakare', '08093456789', 'Hotel supplier, settles end of month.'],
  ['Ngozi Eze', '08124567890', 'Pays in two instalments.'],
  ['Musa Ibrahim', '08155678901', ''],
  ['Blessing Adeyemi', '08186789012', 'New customer, referred by Amina.'],
  ['Segun Ojo', '08197890123', ''],
  ['Hauwa Bello', '08208901234', 'Event caterer.'],
] as const;

const SUPPLIERS = [
  ['Dangote Distributors', '08031230001', 'Rice, flour and sugar.'],
  ['Grand Cereals Depot', '08031230002', 'Semovita and oils.'],
  ['Adebayo Household Goods', '08031230003', 'Detergent and water.'],
] as const;

const EXP_CATS = [
  { id: 'rent', name: 'Rent' },
  { id: 'transport', name: 'Transport' },
  { id: 'utilities', name: 'Utilities' },
  { id: 'salaries', name: 'Staff salaries' },
  { id: 'stock', name: 'Stock purchase' },
  { id: 'misc', name: 'Miscellaneous' },
];

export function buildSeed(): Db {
  s = 42;
  const customers = CUSTOMERS.map(([name, phone, notes], i) => ({
    id: `CUS-${101 + i}`, name, phone, notes, createdAt: daysAgo(120 - i * 5),
  }));
  const suppliers = SUPPLIERS.map(([name, phone, notes], i) => ({ id: `SUP-${201 + i}`, name, phone, notes }));
  const products = PRODUCTS.map(([id, name, categoryId, costPrice, price, stock, lowStockAt, unit], i) => ({
    id, name, categoryId, costPrice, price, stock, lowStockAt, unit,
  }));

  const transactions: Transaction[] = [];
  let seq = 2084;

  for (let d = 55; d >= 0; d--) {
    const count = d === 0 ? 3 : int(1, 3);
    for (let k = 0; k < count; k++) {
      const p = pick(products);
      const qty = p.unit === 'pack' ? int(3, 12) : int(1, 4);
      const lines: Line[] = [{ productId: p.id, description: p.name, qty, unitPrice: p.price }];
      const amount = qty * p.price;
      const cust = rnd() > 0.25 ? pick(customers) : undefined;
      const method = pick(['cash', 'transfer', 'pos', 'credit'] as const);
      const paidNow = method === 'credit' ? (rnd() > 0.6 ? Math.round(amount * 0.4 / 500) * 500 : 0) : amount;
      const id = `TS-${seq++}`;
      const date = at(d, int(8, 18));
      transactions.push({
        id, kind: 'sale', date, lines, amount, method,
        customerId: cust?.id,
        notes: cust ? undefined : 'Walk-in customer',
        createdAt: date,
      });
      if (paidNow > 0) {
        transactions.push({
          id: `${id}-P`, kind: 'payment', date, lines: [], amount: paidNow,
          method: method === 'credit' ? 'cash' : method, saleId: id,
          customerId: cust?.id, createdAt: date,
        });
      }
    }
    if (d % 4 === 0) {
      const cat = pick(EXP_CATS.filter(c => c.id !== 'stock'));
      const amount = cat.id === 'rent' ? 120000 : int(2, 18) * 1000;
      transactions.push({
        id: `EX-${9000 + d}`, kind: 'expense', date: at(d, 9), lines: [],
        amount, method: pick(['cash', 'transfer'] as const), categoryId: cat.id,
        notes: cat.name, createdAt: at(d, 9),
      });
    }
    if (d % 12 === 0) {
      const amount = int(180, 420) * 1000;
      transactions.push({
        id: `EX-${9500 + d}`, kind: 'expense', date: at(d, 8), lines: [],
        amount, method: rnd() > 0.5 ? 'transfer' : 'credit', categoryId: 'stock',
        supplierId: pick(suppliers).id, notes: 'Restock purchase', createdAt: at(d, 8),
      });
    }
  }

  // Guarantee a few known debts so the demo has a story.
  const chidi = customers[0], aminа = customers[1], ngozi = customers[3];
  const debtSeed: [string, string, number, number][] = [
    ['TS-2201', chidi.id, 2 * 59000, 40000],
    ['TS-2202', aminа.id, 1 * 24500, 0],
    ['TS-2203', ngozi.id, 3 * 14000, 20000],
  ];
  debtSeed.forEach(([id, customerId, amount, paid], i) => {
    const date = at(i + 1, 11);
    transactions.push({
      id, kind: 'sale', date, amount, method: 'credit', customerId,
      lines: [{ description: 'Bulk order', qty: 1, unitPrice: amount }], createdAt: date,
    });
    if (paid > 0) {
      transactions.push({
        id: `${id}-P`, kind: 'payment', date: at(i, 15), lines: [], amount: paid,
        method: 'cash', saleId: id, customerId, createdAt: at(i, 15),
      });
    }
  });

  // Seeded sign-in history so the login/user analytics have a trend to read.
  const DEMO_EMAIL = 'olayinkaawal00@gmail.com';
  const authEvents: AuthEvent[] = [
    {
      id: 'AU-900', kind: 'signup', email: DEMO_EMAIL, userId: 'USR-001',
      method: 'demo', success: true, at: at(30, 8), device: 'mobile', source: 'signup_page',
    },
  ];
  const loginDays = [29, 27, 24, 21, 18, 17, 15, 14, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 3, 2, 2, 1, 1, 0, 0];
  loginDays.forEach((d, i) => {
    authEvents.push({
      id: `AU-${1000 + i}`,
      kind: i % 8 === 7 ? 'logout' : 'login',
      email: DEMO_EMAIL,
      userId: 'USR-001',
      method: 'password',
      success: true,
      at: at(d, [7, 8, 9, 12, 17, 19, 21][i % 7]),
      device: i % 3 === 0 ? 'desktop' : 'mobile',
      source: 'login_page',
    });
  });
  authEvents.push({
    id: 'AU-950', kind: 'failed_login', email: DEMO_EMAIL, userId: 'USR-001',
    method: 'password', success: false, at: at(12, 20), device: 'mobile',
    source: 'login_page', reason: 'invalid_password',
  });
  authEvents.sort((a, b) => b.at.localeCompare(a.at));

  return {
    version: 3,
    user: {
      id: 'USR-001', name: 'Lawal Olayinka Awal', email: DEMO_EMAIL, role: 'Owner',
      phone: '0803 123 4567', location: 'Ilorin, Kwara State', timezone: 'Africa/Lagos',
      createdAt: at(30, 8), lastLoginAt: at(0, 8),
      loginCount: loginDays.filter((_, i) => i % 8 !== 7).length,
    },
    business: {
      name: 'Awal Stores', type: 'General provisions', phone: '0803 123 4567',
      address: '12 Adeta Road, Ilorin, Kwara State', currency: 'NGN',
    },
    settings: {
      theme: 'system', language: 'en', dateFormat: 'dmy', currencyFormat: 'symbol',
      notify: { lowStock: true, debts: true, voice: true, payments: true },
    },
    categories: CATS,
    expenseCategories: EXP_CATS,
    customers,
    suppliers,
    products,
    transactions,
    stockMoves: [],
    voiceItems: [
      {
        id: 'VX-301', at: at(0, 14), durationSec: 11, confidence: 0.94, status: 'awaiting',
        transcript: 'I sold two bags of rice to Chidi for one hundred and eighteen thousand, he paid eighty thousand.',
        extracted: { kind: 'sale', description: 'Rice (50kg bag)', qty: 2, unitPrice: 59000, customerName: 'Chidi Okafor', amountPaid: 80000, productId: 'rice50' },
      },
      {
        id: 'VX-300', at: at(0, 11), durationSec: 8, confidence: 0.81, status: 'awaiting',
        transcript: 'Bought five cartons of milk from the depot, forty thousand naira, I paid cash.',
        extracted: { kind: 'expense', description: 'Peak milk (carton)', qty: 5, unitPrice: 8000, amountPaid: 40000, productId: 'milk' },
      },
      {
        id: 'VX-299', at: at(1, 17), durationSec: 6, confidence: 0.72, status: 'awaiting',
        transcript: 'Amina carried three jerrycans of oil, she go pay next week.',
        extracted: { kind: 'sale', description: 'Vegetable oil (5L)', qty: 3, unitPrice: 9500, customerName: 'Amina Yusuf', amountPaid: 0, productId: 'oil5' },
      },
    ],
    notifications: [
      { id: uid('NT'), type: 'voice', title: 'Voice note needs review', body: '3 transactions are waiting for your confirmation.', at: at(0, 14), read: false },
      { id: uid('NT'), type: 'stock', title: 'Low stock: Peak milk', body: '3 cartons left, at your reorder level of 4. Time to restock.', at: at(0, 9), read: false },
      { id: uid('NT'), type: 'debt', title: 'Payment received', body: 'Ngozi Eze paid ₦20,000 towards TS-2203.', at: at(1, 15), read: false },
      { id: uid('NT'), type: 'debt', title: 'Overdue balance', body: 'Chidi Okafor owes ₦78,000 — 6 days old.', at: at(2, 10), read: true },
      { id: uid('NT'), type: 'system', title: 'Welcome to TradeSabi', body: 'Your demo workspace is ready. All data here is sample data.', at: at(6, 8), read: true },
    ],
    authEvents,
    onboarded: true,
  };
}
