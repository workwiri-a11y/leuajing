// เหลือจริง: ส่วนคำนวณและอ่านไฟล์ (ไม่มีการส่งข้อมูลออกนอกเบราว์เซอร์)
(function (root) {
  // อัตรารวม VAT 7% แล้ว หน่วยเป็น % ของราคาหลังหักส่วนลดร้าน
  // com = ค่าคอมมิชชัน [ร้านทั่วไป, Mall], cgf = ค่าสนับสนุนการเติบโตของ TikTok (สูงสุด 199 บาทต่อชิ้น)
  const CATS = {
    fashion: 'แฟชั่น รองเท้า กระเป๋า',
    fmcg: 'ความงาม อาหาร ของใช้',
    home: 'บ้าน ครัว ไลฟ์สไตล์',
    acc: 'อุปกรณ์เสริมมือถือ',
    phone: 'มือถือ แท็บเล็ต แล็ปท็อป',
  };
  const ELEC = ['acc', 'phone'];
  const RATES = {
    shopee: { name: 'Shopee', asOf: '4 ส.ค. 2569', txn: 3.21, order: 1.07, cap: 13.91,
      com: { fashion: [17.12, 19.26], fmcg: [16.05, 19.26], home: [16.05, 19.26], acc: [16.05, 19.26], phone: [7.49, 7.49] }, cgf: {} },
    lazada: { name: 'Lazada', asOf: '1 ส.ค. 2569', txn: 3.21, order: 0, cap: 12.41,
      com: { fashion: [17.12, 18.73], fmcg: [16.05, 18.73], home: [16.05, 18.73], acc: [16.05, 18.73], phone: [6.96, 6.96] }, cgf: {} },
    tiktok: { name: 'TikTok Shop', asOf: '5 ก.ค. 2569', txn: 3.21, order: 1.07, cap: 17.66,
      com: { fashion: [11.77, 13.91], fmcg: [10.70, 13.91], home: [10.70, 13.91], acc: [10.70, 11.77], phone: [6.42, 5.35] },
      cgf: { fashion: 8.03, fmcg: 8.03, home: 8.03, acc: 6.96, phone: 6.96 } },
  };
  const CGF_CAP = 199;

  // คืนอัตราเป็นสัดส่วน เช่น 0.1712
  function rateFor(platform, s) {
    const r = RATES[platform];
    let com = r.com[s.cat][s.mall ? 1 : 0], cgf = r.cgf[s.cat] || 0;
    if (s.relief && !ELEC.includes(s.cat) && com + cgf > r.cap) {
      // ประกาศบอกเฉพาะเพดานรวม จึงใช้เพดานนั้น โดยลดจากค่าคอมมิชชันก่อน
      com = Math.max(0, r.cap - cgf);
    }
    const own = s.own === '' || s.own == null ? NaN : Number(s.own);
    if (own >= 0) { com = own; cgf = 0; }
    return { com: com / 100, cgf: cgf / 100, txn: r.txn / 100, order: r.order };
  }

  const num = v => {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    const t = String(v ?? '').replace(/[฿,\s]|THB|บาท/gi, '');
    const n = parseFloat(t);
    return isFinite(n) ? n : 0;
  };
  const norm = v => String(v ?? '').replace(/^\uFEFF/, '').toLowerCase().replace(/[\s_()\-./]+/g, '');

  // ชื่อคอลัมน์ในไฟล์ส่งออกของแต่ละแพลตฟอร์ม (ไทยและอังกฤษ) เรียงตามลำดับที่เลือกก่อน
  const COLS = {
    shopee: {
      id: ['หมายเลขคำสั่งซื้อ', 'Order ID'], status: ['สถานะการสั่งซื้อ', 'Order Status'],
      sku: ['เลขอ้างอิง SKU (SKU Reference No.)', 'SKU Reference No.', 'เลขอ้างอิง Parent SKU', 'Parent SKU Reference No.'],
      name: ['ชื่อสินค้า', 'Product Name'], vari: ['ชื่อตัวเลือก', 'Variation Name'],
      qty: ['จำนวน', 'Quantity'], ret: ['จำนวนที่ส่งคืน', 'Returned quantity'],
      net: ['ราคาขายสุทธิ', 'Product Subtotal'], voucher: ['โค้ดส่วนลดชำระโดยผู้ขาย', 'Discount Code by Seller', 'Seller Voucher'],
      com: ['ค่าคอมมิชชั่น', 'ค่าคอมมิชชัน', 'Commission Fee'], txn: ['Transaction Fee', 'ค่าธุรกรรมการชำระเงิน'], svc: ['ค่าบริการ', 'Service Fee'],
    },
    tiktok: {
      id: ['Order ID'], status: ['Order Status'], sub: ['Order Substatus'], sku: ['Seller SKU', 'SKU ID'], name: ['Product Name'], vari: ['Variation'],
      qty: ['Quantity'], ret: ['Sku Quantity of return'],
      gross: ['SKU Subtotal Before Discount'], sdisc: ['SKU Seller Discount'],
    },
    lazada: {
      id: ['orderNumber', 'Order Number'], status: ['status'], sku: ['sellerSku', 'Seller SKU'], name: ['itemName', 'Item Name'], vari: ['variation'],
      gross: ['unitPrice', 'Unit Price'], sdisc: ['sellerDiscountTotal'], net: ['paidPrice', 'Paid Price'],
    },
  };
  const NEED = { shopee: ['id', 'qty', 'net'], tiktok: ['id', 'qty', 'gross'], lazada: ['id', 'gross'] };

  function detect(rows) {
    for (let i = 0; i < Math.min(rows.length, 30); i++) {
      const head = rows[i].map(norm);
      for (const p of ['tiktok', 'lazada', 'shopee']) {
        const ix = {};
        for (const k in COLS[p]) for (const n of COLS[p][k]) {
          const at = head.indexOf(norm(n));
          if (at >= 0) { ix[k] = at; break; }
        }
        if (NEED[p].every(k => k in ix)) return { platform: p, head: i, ix };
      }
    }
    return null;
  }

  // แถวในไฟล์ -> รายการขาย { platform, order, key, name, qty, net, act }
  function parse(rows, settings) {
    const d = detect(rows);
    if (!d) throw new Error('NO_HEADER');
    const { platform, ix } = d, orders = new Map();
    let skipped = 0;
    for (const r of rows.slice(d.head + 1)) {
      const g = k => (k in ix ? r[ix[k]] : undefined), id = String(g('id') ?? '').trim();
      if (!id) continue;
      if (platform === 'tiktok' && !/^\d+$/.test(id)) continue; // แถวคำอธิบายใต้หัวตาราง
      const st = String(g('status') ?? '') + ' ' + String(g('sub') ?? '');
      if (/cancel|ยกเลิก|unpaid|ยังไม่ชำระ|ที่ต้องชำระ|returned|refunded/i.test(st)) { skipped++; continue; }
      const q0 = platform === 'lazada' ? 1 : num(g('qty')), back = Math.min(q0, num(g('ret')));
      const full = platform === 'shopee' ? num(g('net')) : num(g('gross')) - Math.abs(num(g('sdisc')));
      if (q0 <= 0) { skipped++; continue; }
      const qty = q0 - back, net = full * qty / q0;
      if (qty <= 0) { skipped++; continue; }
      const name = String(g('name') ?? '').trim(), vari = String(g('vari') ?? '').trim();
      const sku = String(g('sku') ?? '').trim();
      const line = { platform, order: id, key: sku || (name + (vari ? ' / ' + vari : '')) || 'ไม่ระบุ',
        name: (name || sku) + (vari ? ' / ' + vari : ''), qty, net };
      if (platform === 'shopee') line.raw = { voucher: Math.abs(num(g('voucher'))), com: Math.abs(num(g('com'))), txn: Math.abs(num(g('txn'))), svc: Math.abs(num(g('svc'))) };
      if (!orders.has(id)) orders.set(id, []);
      orders.get(id).push(line);
    }
    const lines = [];
    for (const ls of orders.values()) {
      if (platform === 'shopee') spread(ls, rateFor('shopee', settings));
      for (const l of ls) { delete l.raw; lines.push(l); }
    }
    return { platform, lines, orders: orders.size, skipped };
  }

  // ไฟล์ Shopee อาจพิมพ์ยอดของทั้งออเดอร์ซ้ำทุกแถว: เลือกการตีความที่ใกล้อัตราประกาศกว่า แล้วเฉลี่ยตามยอดขาย
  function spread(ls, rate) {
    const total = ls.reduce((a, l) => a + l.net, 0);
    const once = k => ls.length > 1 && ls.every(l => l.raw[k] === ls[0].raw[k]);
    const sum = k => ls.reduce((a, l) => a + l.raw[k], 0);
    const v = once('voucher') ? ls[0].raw.voucher : sum('voucher');
    const pick = (k, pct) => {
      const s = sum(k);
      if (!once(k)) return s;
      const one = ls[0].raw[k], guess = (total - v) * pct;
      return Math.abs(one - guess) <= Math.abs(s - guess) ? one : s;
    };
    const com = pick('com', rate.com), txn = pick('txn', rate.txn), svc = pick('svc', 0.075);
    for (const l of ls) {
      const w = total > 0 ? l.net / total : 1 / ls.length;
      l.net -= v * w;
      if (com > 0) l.act = (com + txn + svc) * w; // มีค่าคอมมิชชันจริงในไฟล์
    }
  }

  function summarise(lines, costs, s) {
    const size = new Map(), m = new Map();
    for (const l of lines) { const o = l.platform + l.order; size.set(o, (size.get(o) || 0) + l.qty); }
    for (const l of lines) {
      const id = l.platform + '|' + l.key, share = l.qty / size.get(l.platform + l.order), rt = rateFor(l.platform, s);
      if (!m.has(id)) m.set(id, { id, platform: l.platform, key: l.key, name: l.name, qty: 0, net: 0, fee: 0, orders: 0, real: 0 });
      const g = m.get(id), unit = l.net / l.qty;
      g.qty += l.qty; g.net += l.net; g.orders += share;
      if (l.act != null && !s.useRates) { g.fee += l.act + rt.order * share; g.real += l.qty; }
      else g.fee += l.net * (rt.com + rt.txn) + Math.min(unit * rt.cgf, CGF_CAP) * l.qty + rt.order * share;
    }
    const pack = num(s.pack), ads = num(s.ads) / 100, goal = num(s.goal) / 100, items = [];
    for (const g of m.values()) {
      const has = costs[g.key] !== undefined && costs[g.key] !== '' && isFinite(Number(costs[g.key]));
      g.cost = has ? Number(costs[g.key]) : null;
      g.price = g.net / g.qty;
      g.other = pack * g.orders + g.net * ads;
      g.profit = has ? g.net - g.fee - g.other - g.cost * g.qty : null;
      g.margin = has && g.net > 0 ? g.profit / g.net : null;
      g.need = has ? priceFor(g, s, ads, goal, pack) : null;
      items.push(g);
    }
    items.sort((a, b) => (a.profit ?? 1e15) - (b.profit ?? 1e15) || b.net - a.net);
    const known = items.filter(i => i.profit != null), add = k => known.reduce((a, i) => a + i[k], 0);
    return { items, known: known.length, net: add('net'), fee: add('fee'), other: add('other'),
      cost: known.reduce((a, i) => a + i.cost * i.qty, 0), profit: add('profit'),
      losers: known.filter(i => i.profit < 0), lost: known.reduce((a, i) => a + Math.min(0, i.profit), 0) };
  }

  // ราคาที่ต้องตั้ง (หลังหักส่วนลดร้าน) เพื่อให้เหลือกำไรตามเป้า: null = ทำไม่ได้
  function priceFor(g, s, ads, goal, pack) {
    const rt = rateFor(g.platform, s), per = g.orders / g.qty, fixed = g.cost + (pack + rt.order) * per;
    const solve = (pct, extra) => { const d = 1 - pct - ads - goal; return d > 0.005 ? (fixed + extra) / d : null; };
    if (g.real > g.qty / 2 && g.net > 0) return up(solve((g.fee - rt.order * g.orders) / g.net, 0));
    const p = solve(rt.com + rt.txn + rt.cgf, 0);
    if (rt.cgf && (p == null || p * rt.cgf > CGF_CAP)) {
      const q = solve(rt.com + rt.txn, CGF_CAP);
      return up(q != null && q * rt.cgf >= CGF_CAP ? q : p);
    }
    return up(p);
  }
  const up = p => (p == null ? null : Math.ceil(p - 1e-9));

  function csvRows(text) {
    text = text.replace(/^\uFEFF/, '');
    const first = text.slice(0, text.search(/[\r\n]|$/)), sep = ['\t', ';', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
    const out = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"' && cur === '') q = true;
      else if (c === sep) { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); out.push(row); row = []; cur = ''; }
      else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); out.push(row); }
    return out;
  }

  // ตัวอ่าน .xlsx ขนาดเล็ก: ZIP + XML ด้วยความสามารถของเบราว์เซอร์เอง
  const MAX_XML = 120e6;
  async function unzip(buf) {
    const b = new Uint8Array(buf), v = new DataView(buf);
    let e = b.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('BAD_FILE');
    const files = {}; let p = v.getUint32(e + 16, true);
    for (let n = v.getUint16(e + 10, true); n > 0; n--) {
      if (v.getUint32(p, true) !== 0x02014b50) throw new Error('BAD_FILE');
      const nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
      const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl));
      files[name] = { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at };
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return async name => {
      const f = files[name]; if (!f) return null;
      const s = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), raw = b.subarray(s, s + f.size);
      if (f.method === 0) return new TextDecoder().decode(raw);
      const rd = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), td = new TextDecoder();
      let out = '', got = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; got += value.length; if (got > MAX_XML) { rd.cancel(); throw new Error('TOO_BIG'); } out += td.decode(value, { stream: true }); }
      return out + td.decode();
    };
  }
  async function xlsxRows(buf) {
    const get = await unzip(buf), xml = t => new DOMParser().parseFromString(t, 'application/xml');
    const tags = (n, t) => [...n.getElementsByTagNameNS('*', t)];
    const text = n => tags(n, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
    const ss = await get('xl/sharedStrings.xml'), shared = ss ? tags(xml(ss), 'si').map(text) : [];
    const wb = await get('xl/workbook.xml'), rels = await get('xl/_rels/workbook.xml.rels');
    if (!wb || !rels) throw new Error('BAD_FILE');
    const target = {}; for (const r of tags(xml(rels), 'Relationship')) target[r.getAttribute('Id')] = r.getAttribute('Target');
    const sheets = [];
    for (const s of tags(xml(wb), 'sheet')) {
      const id = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      const t = target[id]; if (!t) continue;
      const src = await get(t.startsWith('/') ? t.slice(1) : 'xl/' + t); if (!src) continue;
      const rows = [];
      for (const r of tags(xml(src), 'row')) {
        const row = []; let at = 0;
        for (const c of tags(r, 'c')) {
          const ref = /^[A-Z]+/.exec(c.getAttribute('r') || '');
          if (ref) at = [...ref[0]].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
          const ty = c.getAttribute('t'), val = tags(c, 'v')[0]?.textContent ?? '';
          row[at++] = ty === 's' ? shared[+val] ?? '' : ty === 'inlineStr' ? text(c) : val;
        }
        rows.push(Array.from(row, x => x ?? ''));
      }
      sheets.push(rows);
    }
    return sheets;
  }
  async function readFile(file) {
    if (file.size > 40e6) throw new Error('TOO_BIG');
    const buf = await file.arrayBuffer(), b = new Uint8Array(buf);
    if (b[0] === 0x50 && b[1] === 0x4b) return xlsxRows(buf);
    if (b[0] === 0xd0 && b[1] === 0xcf) throw new Error('OLD_XLS');
    let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { t = new TextDecoder('windows-874').decode(buf); }
    return [csvRows(t)];
  }

  // วางต้นทุนจาก Excel: รหัสสินค้า แล้วตามด้วยต้นทุน บรรทัดละรายการ
  function parseCosts(text) {
    const out = {};
    for (const l of text.split(/\r?\n/)) {
      const m = /^\s*(.+?)\s*(?:\t|,|;|\s{1,})\s*฿?\s*([\d,]+(?:\.\d+)?)\s*(?:บาท)?\s*$/.exec(l);
      if (m) out[m[1].trim()] = num(m[2]);
    }
    return out;
  }
  // กันสูตรแฝงเมื่อเปิดไฟล์ใน Excel
  const cell = v => { let t = String(v ?? ''); if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(t)) t = "'" + t; return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const toCsv = rows => '\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n');

  root.LJ = { CATS, ELEC, RATES, rateFor, detect, parse, summarise, csvRows, readFile, parseCosts, toCsv, num };
})(typeof window === 'undefined' ? globalThis : window);
