import fs from 'node:fs'; import assert from 'node:assert/strict'; import test from 'node:test';
(0, eval)(fs.readFileSync(new URL('./core.js', import.meta.url), 'utf8'));
const L = globalThis.LJ, S = { cat: 'fashion', mall: false, goal: 15, pack: 6, ads: 5, own: '', relief: false };
const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
const one = (platform, net, qty = 1) => [{ platform, order: '1', key: 'A', name: 'A', qty, net }];
test('shopee by hand: 199 baht', () => {
  const i = L.summarise(one('shopee', 199), { A: 82 }, S).items[0];
  near(i.fee, 199 * 0.2033 + 1.07); near(i.profit, 199 - (199 * 0.2033 + 1.07) - 6 - 9.95 - 82);
});
test('suggested price meets the goal and one baht less does not', () => {
  for (const p of ['shopee', 'lazada', 'tiktok']) for (const cost of [20, 82, 900, 1400, 1600, 5000]) for (const relief of [false, true]) {
    const s = { ...S, relief }, need = L.summarise(one(p, 199), { A: cost }, s).items[0].need;
    const m = x => L.summarise(one(p, x), { A: cost }, s).items[0].margin;
    assert.ok(m(need) >= 0.15 - 1e-9, p + cost); assert.ok(m(need - 1) < 0.15, p + cost + ' minus');
  }
});
test('tiktok growth fee capped at 199 per piece', () => { near(L.summarise(one('tiktok', 10000, 2), { A: 1 }, S).items[0].fee, 10000 * (0.1177 + 0.0321) + 398 + 1.07); });
test('relief lowers fees, not electronics', () => {
  near(L.rateFor('shopee', { ...S, relief: true }).com, 0.1391);
  const t = L.rateFor('tiktok', { ...S, relief: true }); near(t.com + t.cgf, 0.1766, 1e-9);
  near(L.rateFor('shopee', { ...S, cat: 'acc', relief: true }).com, 0.1605);
});
test('impossible goal gives null', () => assert.equal(L.summarise(one('shopee', 199), { A: 82 }, { ...S, goal: 80 }).items[0].need, null));
const SH = ['หมายเลขคำสั่งซื้อ', 'สถานะการสั่งซื้อ', 'ชื่อสินค้า', 'เลขอ้างอิง SKU (SKU Reference No.)', 'ชื่อตัวเลือก', 'จำนวน', 'จำนวนที่ส่งคืน', 'ราคาขายสุทธิ', 'โค้ดส่วนลดชำระโดยผู้ขาย', 'ค่าคอมมิชชั่น', 'Transaction Fee', 'ค่าบริการ'];
test('shopee: order-level fees repeated on each row count once', () => {
  const r = L.parse([SH, ['X1', 'สำเร็จแล้ว', 'a', 'A', '', '1', '0', '300', '0', '68', '13', '0'], ['X1', 'สำเร็จแล้ว', 'b', 'B', '', '1', '0', '100', '0', '68', '13', '0'], ['X2', 'ยกเลิกแล้ว', 'a', 'A', '', '1', '0', '300', '0', '0', '0', '0']], S);
  assert.equal(r.platform, 'shopee'); assert.equal(r.skipped, 1); near(r.lines[0].act, 81 * .75); near(r.lines[1].act, 81 * .25);
});
test('shopee: equal per-row fees add up', () => {
  const r = L.parse([SH, ['X1', '', 'a', 'A', '', '1', '0', '200', '0', '34', '6', '0'], ['X1', '', 'b', 'B', '', '1', '0', '200', '0', '34', '6', '0']], S);
  near(r.lines[0].act + r.lines[1].act, 80);
});
test('shopee: partial return', () => { const r = L.parse([SH, ['X1', '', 'a', 'A', '', '4', '1', '400', '0', '0', '0', '0']], S); assert.equal(r.lines[0].qty, 3); near(r.lines[0].net, 300); assert.equal(r.lines[0].act, undefined); });
test('tiktok: description row skipped, platform discount not charged to seller', () => {
  const h = ['Order ID', 'Order Status', 'Order Substatus', 'Seller SKU', 'Product Name', 'Variation', 'Quantity', 'Sku Quantity of return', 'SKU Subtotal Before Discount', 'SKU Platform Discount', 'SKU Seller Discount', 'SKU Subtotal After Discount'];
  const r = L.parse([h, ['Platform unique order ID.', '', '', '', '', '', '', '', '', '', '', ''], ['576123456789012345', 'Completed', '', 'A', 'a', '', '2', '0', 'THB 500.00', '40', '100', '360']], S);
  assert.equal(r.lines.length, 1); near(r.lines[0].net, 400);
});
test('lazada: one row per piece', () => {
  const h = ['orderItemId', 'sellerSku', 'orderNumber', 'paidPrice', 'unitPrice', 'sellerDiscountTotal', 'itemName', 'variation', 'status'];
  const r = L.parse([h, ['1', 'A', '9', '130', '149', '-19', 'a', '', 'delivered'], ['2', 'A', '9', '130', '149', '-19', 'a', '', 'canceled']], S);
  assert.equal(r.platform, 'lazada'); assert.equal(r.lines.length, 1); near(r.lines[0].net, 130);
});
test('csv in and out', () => {
  assert.deepEqual(L.csvRows('\uFEFFa,"b,""c"""\r\n1,2'), [['a', 'b,"c"'], ['1', '2']]);
  assert.ok(L.toCsv([['=1+1', -5]]).includes("'=1+1,-5"));
  assert.deepEqual(L.parseCosts('A-1\t1,250.50\nB 2 30 บาท\nหัวข้อ'), { 'A-1': 1250.5, 'B 2': 30 });
});
