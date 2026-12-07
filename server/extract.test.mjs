import test from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './extract.mjs';

test('spoken naira amount', () => {
  const e = rules('I sell three bag rice, forty-five thousand each, carry two thousand');
  assert.equal(e.kind, 'sale');
  assert.equal(e.qty, 3);
  assert.equal(e.unit_price, 45000);
  assert.equal(e.amount_paid, 2000);
});

test('digits with customer', () => {
  const e = rules('sold 2 cartons indomie at 8500 to Chidi');
  assert.equal(e.qty, 2);
  assert.equal(e.unit_price, 8500);
  assert.equal(e.customer, 'chidi');
});

test('customer named before the payment', () => {
  const e = rules('sold 3 bags rice at 45000 to Chidi, carry 20000');
  assert.equal(e.customer, 'chidi');
  assert.equal(e.amount_paid, 20000);
});

test('purchase', () => {
  const e = rules('I bought 10 bags of cement for 9000');
  assert.equal(e.kind, 'purchase');
  assert.equal(e.qty, 10);
  assert.equal(e.unit_price, 9000);
});

test('thousand range', () => {
  const e = rules('sold one dozen egg at two thousand five hundred');
  assert.equal(e.qty, 1);
  assert.equal(e.unit_price, 2500);
});
