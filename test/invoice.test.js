var test = require('node:test');
var assert = require('node:assert/strict');
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var reports = require('../lib/reports');

test('invoice matches billed totals and GST for mixed slabs and a capped coupon', function () {
  var o = order([
    { id: 1, name: 'Rice', hsn: '1006', price: 1000, qty: 1 },
    { id: 2, name: 'Tea', hsn: '0902', price: 1000, qty: 1 }
  ], 'SAVE10');
  var result = invoice.computeInvoiceFigures(o);
  assert.equal(result.total, o.total);
  assert.equal(result.tax, o.tax);
  assert.equal(result.discount, o.discount);
  assert.deepEqual(result.rows.map(function (r) { return r.gstPercent; }), [5, 18]);
  assert.deepEqual(result.rows.map(function (r) { return r.lineTax; }), [46.25, 166.5]);
  assert.equal(result.cgst + result.sgst, o.tax);
});

function order(items, coupon) {
  var totals = pricing.computeTotals(items, coupon || '');
  return Object.assign({ id: 1, date: '01/01/2021', customer: 'Test', items: items, coupon: coupon || '' }, totals);
}

test('invoice uses the HSN slab for line GST', function () {
  var o = order([{ id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 }]);
  var result = invoice.computeInvoiceFigures(o);
  assert.equal(o.total, 105);
  assert.equal(result.tax, 5);
  assert.equal(result.total, 105);
  assert.equal(result.rows[0].gstPercent, 5);
  assert.equal(result.cgst, 2.5);
  assert.equal(result.sgst, 2.5);
});

test('invoice displays the billed capped coupon and post-discount tax', function () {
  var o = order([{ id: 1, name: 'Tea', hsn: '0902', price: 2000, qty: 1 }], 'SAVE10');
  var result = invoice.computeInvoiceFigures(o);
  assert.equal(o.discount, 150);
  assert.equal(o.total, 2183);
  assert.equal(result.discount, 150);
  assert.equal(result.tax, 333);
  assert.equal(result.total, 2183);
});

test('reconciliation matches invoice and ledger for a newly priced order', function () {
  var o = order([{ id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 }]);
  var result = reports.getGstReconciliation({ orders: [o] });
  assert.equal(result.mismatchCount, 0);
  assert.equal(result.rows[0].delta, 0);
  assert.doesNotMatch(invoice.render(o), /Accountant Reconciliation Notice/);
});

test('invoice computes a matching total for an undiscounted 18% line', function () {
  var o = order([{ id: 1, name: 'Tea', hsn: '0902', price: 100, qty: 2 }]);
  var result = invoice.computeInvoiceFigures(o);
  assert.equal(result.total, o.total);
  assert.equal(result.tax, o.tax);
});

test('invoice retains recorded amounts even if coupon rules change', function () {
  var o = order([{ id: 1, name: 'Tea', hsn: '0902', price: 100, qty: 1 }]);
  o.coupon = 'SAVE10';
  o.discount = 10;
  o.tax = 16.2;
  o.total = 106.2;
  var result = invoice.computeInvoiceFigures(o);
  assert.equal(result.discount, 10);
  assert.equal(result.tax, 16.2);
  assert.equal(result.total, 106.2);
  assert.equal(result.rows[0].lineTax, 16.2);
});
