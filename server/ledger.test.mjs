import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';

process.env.DB_PATH = join(tmpdir(), `tradesabi-test-${randomUUID()}.db`);
const { add, summary, reply, markSeen, setPending, getPending, clearPending, naira } = await import('./ledger.mjs');

const trader = '2348000000001';

test('sale with a named customer becomes a debt', () => {
  add(trader, { item: 'rice', qty: 3, unit_price: 45000, customer: 'Chidi', amount_paid: 20000 });
  const s = summary(trader);
  assert.equal(s.todayCount, 1);
  assert.equal(s.todaySales, 135000);
  assert.deepEqual(s.debts, [{ customer: 'Chidi', owed: 115000 }]);
});

test('walk-in sale is treated as paid and creates no debt', () => {
  add(trader, { item: 'garri', qty: 1, unit_price: 5000 });
  assert.equal(summary(trader).debts.length, 1);
});

test('overpayment is capped at the amount sold', () => {
  const before = summary(trader).debts;
  add(trader, { item: 'milk', qty: 1, unit_price: 2000, amount_paid: 99999 });
  assert.deepEqual(summary(trader).debts, before);
});

test('duplicate message ids are ignored', () => {
  assert.equal(markSeen('wamid.abc'), true);
  assert.equal(markSeen('wamid.abc'), false);
});

test('pending draft survives until cleared', () => {
  const draft = { kind: 'sale', item: 'beans', qty: 2, unit_price: 30000, customer: 'Amina', amount_paid: 0 };
  setPending(trader, draft);
  assert.deepEqual(getPending(trader), draft);
  clearPending(trader);
  assert.equal(getPending(trader), null);
});

test('reply includes the entry, the debt and the day total', () => {
  const text = reply(trader, 'Sold 1 garri @ N5,000 = N5,000');
  assert.match(text, /Owed to you: ₦115,000/);
  assert.match(text, /Today: ₦142,000/);
});

test('naira formats with grouping', () => {
  assert.equal(naira(135000), '₦135,000');
});
