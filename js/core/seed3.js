/* ECEMS — ข้อมูลตัวอย่าง Phase 3 (ผู้จำหน่าย จัดซื้อ โรงพยาบาล เหตุฉุกเฉิน คุณภาพ เอกสาร)
 * ข้อมูลสมมติทั้งหมด — ชื่อโรงพยาบาล/บริษัท/เบอร์โทร ไม่ใช่ของจริง · สร้างผ่าน services เพื่อให้สต็อก ค่าใช้จ่าย และบันทึกการดูแลเชื่อมโยงกันจริง */
(function (E) {
  'use strict';
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const prev = E.seed.run;
  E.seed.run = () => { prev(); phase3(); E.store.notify('*'); };
  E.seed.needsPhase3 = () => E.store.hasData() && localStorage.getItem(E.store.PREFIX + 'inventory_items') !== null && localStorage.getItem(E.store.PREFIX + 'suppliers') === null;
  E.seed.phase3 = () => { phase3(); E.store.notify('*'); };

  function phase3() {
    const S = E.store, F = E.fmt, C = E.calc, V = E.svc;
    const R = rng(20263);
    const pick = a => a[Math.floor(R() * a.length)];
    const int = (a, b) => a + Math.floor(R() * (b - a + 1));
    const today = F.today(), daysAgo = n => F.addDays(today, -n);
    const q = { audit: false, silent: true };
    const auditStart = S.all('audit_log').length;
    const branches = S.all('branches').filter(b => b.status === 'active');
    const users = S.all('users'), staff = S.all('staff');
    const userOf = name => users.find(u => u.username === name) || {};
    const stamp = (u, at) => ({ at: at || new Date().toISOString(), by: u.displayName || 'ระบบ', action: '', note: '' });
    const isoAt = (date, hhmm) => F.localISO(C.at(date, hhmm));

    /* ---------- ผู้จำหน่าย ---------- */
    const supDefs = [
      ['บจก.เภสัชภัณฑ์สมมติ', ['ยา'], 'เครดิต 30 วัน', 'คุณพรทิพย์ (ฝ่ายขาย)', '025550801'],
      ['หจก.เวชภัณฑ์ตัวอย่าง', ['เวชภัณฑ์'], 'เครดิต 30 วัน', 'คุณสมชาย (ฝ่ายขาย)', '025550802'],
      ['ร้านค้าส่งอาหารสมมติ', ['อาหารและวัตถุดิบ'], 'เครดิต 7 วัน', 'คุณมาลี', '025550803'],
      ['บจก.ทำความสะอาดตัวอย่าง', ['อุปกรณ์ทำความสะอาด', 'ของใช้ประจำวัน'], 'เครดิต 15 วัน', 'คุณวีระ', '025550804'],
      ['ร้านเครื่องเขียนสมมติ', ['วัสดุสำนักงาน'], 'เงินสด', 'คุณนิดา', '025550805'],
      ['บจก.เครื่องมือแพทย์สมมติ', ['เครื่องมือแพทย์', 'งานซ่อมบำรุง'], 'เครดิต 45 วัน', 'คุณอนันต์ (วิศวกรบริการ)', '025550806'],
      ['หจก.ช่างอาคารตัวอย่าง', ['งานซ่อมบำรุง', 'บริการภายนอก'], 'เครดิต 15 วัน', 'คุณประเสริฐ', '025550807'],
      ['สหกรณ์ผักปลอดภัยเชียงใหม่ (สมมติ)', ['อาหารและวัตถุดิบ'], 'เงินสด', 'คุณบัวคำ', '053555808']
    ];
    supDefs.forEach(([name, categories, paymentTerms, contactName, phone], i) => S.insert('suppliers', {
      name, categories, paymentTerms, contactName, phone, email: `sales${i + 1}@supplier.example`, taxId: '', address: i === 7 ? 'อ.เมืองเชียงใหม่ จ.เชียงใหม่' : `${100 + i * 11}/${i + 2} ถนนตัวอย่าง กรุงเทพมหานคร`,
      status: 'active', rating: 3 + (i % 3), note: ''
    }, q));
    const sup = name => S.first('suppliers', s => s.name === name);
    S.all('inventory_items').forEach(it => { const s = it.supplierName && sup(it.supplierName); if (s) S.update('inventory_items', it.id, { supplierId: s.id }, q); });
    const items = S.all('inventory_items');
    const itemBy = name => items.find(i => i.name === name);

    /* ---------- โรงพยาบาล (สมมติ) ---------- */
    const hosDefs = [
      // [name, type, services, branchIdx, role, km, min, dLat, dLng, phone, er]
      ['โรงพยาบาลรัฐตัวอย่างนนทบุรี', 'โรงพยาบาลรัฐ', ['ห้องฉุกเฉิน 24 ชม.', 'ICU', 'อายุรกรรม', 'ศัลยกรรม', 'ออร์โธปิดิกส์', 'รถพยาบาล'], 0, 'primary', 3.2, 10, 0.012, 0.010, '025551101', '025551199'],
      ['โรงพยาบาลเอกชนสมมติ แคราย', 'โรงพยาบาลเอกชน', ['ห้องฉุกเฉิน 24 ชม.', 'ICU', 'โรคหัวใจ', 'ระบบประสาท', 'รถพยาบาล'], 0, 'backup', 5.8, 18, -0.020, 0.018, '025551201', '025551299'],
      ['คลินิกเวชกรรมตัวอย่าง บางกระสอ', 'คลินิก', ['อายุรกรรม', 'กายภาพบำบัด'], 0, 'other', 1.1, 5, 0.004, -0.003, '025551301', ''],
      ['โรงพยาบาลเอกชนสมมติ บางนา', 'โรงพยาบาลเอกชน', ['ห้องฉุกเฉิน 24 ชม.', 'ICU', 'โรคหัวใจ', 'ไตเทียม', 'รถพยาบาล'], 1, 'primary', 2.6, 9, 0.010, -0.008, '025552101', '025552199'],
      ['โรงพยาบาลรัฐตัวอย่าง สมุทรปราการ', 'โรงพยาบาลรัฐ', ['ห้องฉุกเฉิน 24 ชม.', 'อายุรกรรม', 'ศัลยกรรม', 'ออร์โธปิดิกส์', 'รถพยาบาล'], 1, 'backup', 7.4, 22, -0.030, 0.025, '025552201', '025552299'],
      ['โรงพยาบาลมหาวิทยาลัยสมมติ เชียงใหม่', 'โรงพยาบาลมหาวิทยาลัย', ['ห้องฉุกเฉิน 24 ชม.', 'ICU', 'ระบบประสาท', 'โรคหัวใจ', 'ไตเทียม', 'รถพยาบาล'], 2, 'primary', 4.0, 14, 0.015, -0.012, '053553101', '053553199'],
      ['โรงพยาบาลเอกชนตัวอย่าง ช้างเผือก', 'โรงพยาบาลเอกชน', ['ห้องฉุกเฉิน 24 ชม.', 'อายุรกรรม', 'ออร์โธปิดิกส์', 'กายภาพบำบัด'], 2, 'backup', 2.2, 8, -0.008, 0.006, '053553201', '053553299'],
      ['ศูนย์บริการสาธารณสุขตัวอย่าง ช้างเผือก', 'ศูนย์บริการสาธารณสุข', ['อายุรกรรม'], 2, 'other', 1.5, 6, 0.003, 0.004, '053553301', '']
    ];
    hosDefs.forEach(([name, type, services, bi, role, km, min, dLat, dLng, phone, er]) => {
      const b = branches[bi]; if (!b) return;
      const h = S.insert('hospitals', { name, type, services, hasER: services.includes('ห้องฉุกเฉิน 24 ชม.'), phone, emergencyPhone: er, address: `${b.district || ''} ${b.province || ''}`.trim(), lat: +(b.lat + dLat).toFixed(5), lng: +(b.lng + dLng).toFixed(5), status: 'active', note: 'ข้อมูลสมมติ' }, q);
      S.insert('branch_hospitals', { branchId: b.id, hospitalId: h.id, role, distanceKm: km, travelMin: min, note: '' }, q);
    });
    S.all('service_locations').forEach(l => { const h = C.primaryHospital(l.branchId); if (h) S.update('service_locations', l.id, { hospitalId: h.id, nearestHospital: h.name, hospitalDistanceKm: +(2 + R() * 6).toFixed(1) }, q); });

    /* ---------- จัดซื้อ ---------- */
    const mgr = bi => userOf('manager' + String.fromCharCode(97 + bi));
    const hq = userOf('hq');
    const kitchen = bi => staff.find(s => s.branchId === branches[bi].id && s.position === 'พนักงานครัว') || staff.find(s => s.branchId === branches[bi].id);
    const line = (name, qty, price, extra) => { const it = itemBy(name); return Object.assign(it ? { itemId: it.id, description: it.name, unit: it.unit, expenseCategory: C.expenseCatOf(it.category) } : { itemId: '', description: name, unit: '', expenseCategory: 'ค่าใช้จ่ายอื่น ๆ' }, { qty, unitPrice: price, note: '' }, extra || {}); };
    /* วันหมดอายุตัวอย่าง: ยา/เวชภัณฑ์ 18 เดือน, ข้าว/น้ำมัน 10 เดือน, ของสดไม่ระบุล็อต */
    const expiryFor = (itemId, date) => { const it = itemId && S.get('inventory_items', itemId); if (!it) return ''; if (['ยา', 'เวชภัณฑ์'].includes(it.category)) return F.addDays(date, 540); if (['ข้าวหอมมะลิ', 'น้ำมันรำข้าว'].includes(it.name)) return F.addDays(date, 300); return ''; };
    const totals = (lines, mode) => C.docTotals(lines, S.settings().vatPct, mode || 'exclusive');
    const mkPR = (bi, date, reason, lines, status, opts = {}) => {
      const u = opts.by || mgr(bi);
      const total = totals(lines, 'none').subtotal;
      const pr = S.insert('purchase_requests', { branchId: branches[bi].id, date, neededDate: opts.neededDate || F.addDays(date, 7), supplierId: opts.supplierId || '', reason, lines, total, status: 'draft', note: '', attachments: [],
        requestedBy: opts.requestedBy || u.displayName, requestedById: opts.requestedBy ? '' : (u.id || ''), history: [Object.assign(stamp(u, isoAt(date, '09:00')), { action: 'สร้าง' })] }, q);
      if (status === 'draft') return pr;
      const apv = S.insert('approvals', { docType: 'purchase_request', docId: pr.id, branchId: pr.branchId, title: `ใบขอซื้อ ${pr.code} — ${reason.slice(0, 40)} (${F.money(total)} บาท)`, amount: total, status: status === 'ordered' ? 'approved' : status, requestedBy: pr.requestedBy, requestedById: pr.requestedById, requestedAt: isoAt(date, '09:10') }, q);
      const hist = [...pr.history, Object.assign(stamp(u, isoAt(date, '09:10')), { action: 'ส่งขออนุมัติ' })];
      if (status !== 'pending') {
        const d = opts.decider || (total > 50000 ? hq : mgr(bi));
        const ok = status !== 'rejected';
        S.update('approvals', apv.id, { decidedBy: d.displayName, decidedById: d.id, decidedAt: isoAt(F.addDays(date, 1), '10:00'), comment: opts.comment || '' }, q);
        hist.push(Object.assign(stamp(d, isoAt(F.addDays(date, 1), '10:00')), { action: ok ? 'อนุมัติ' : 'ไม่อนุมัติ', note: opts.comment || '' }));
        S.update('purchase_requests', pr.id, ok ? { approvedBy: d.displayName, approvedAt: isoAt(F.addDays(date, 1), '10:00') } : { decisionNote: opts.comment || '' }, q);
      }
      S.update('purchase_requests', pr.id, { status, history: hist }, q);
      return S.get('purchase_requests', pr.id);
    };
    const mkPO = (bi, supplierName, date, lines, status, opts = {}) => {
      const s = sup(supplierName), mode = opts.vatMode || 'exclusive', t = totals(lines, mode), u = opts.by || mgr(bi);
      const po = S.insert('purchase_orders', { branchId: branches[bi].id, supplierId: s.id, orderDate: date, expectedDate: opts.expected || F.addDays(date, 5), paymentTerms: s.paymentTerms, deliveryAddress: branches[bi].address, vatMode: mode, vatPct: mode === 'none' ? 0 : S.settings().vatPct,
        lines, subtotal: t.subtotal, vat: t.vat, total: t.total, prIds: opts.prIds || [], receipts: [], note: opts.note || '', attachments: [], createdById: u.id || '',
        status: status === 'pending' ? 'pending' : status === 'draft' ? 'draft' : 'approved', approvedBy: ['pending', 'draft'].includes(status) ? '' : (opts.prIds && opts.prIds.length ? 'ตามใบขอซื้อที่อนุมัติแล้ว' : (t.total > 50000 ? hq : mgr(bi)).displayName), approvedAt: isoAt(date, '11:00'),
        history: [Object.assign(stamp(u, isoAt(date, '10:30')), { action: opts.prIds && opts.prIds.length ? 'สร้างจากใบขอซื้อ' : 'สร้าง' })] }, q);
      if (status === 'pending') S.insert('approvals', { docType: 'purchase_order', docId: po.id, branchId: po.branchId, title: `ใบสั่งซื้อ ${po.code} ${s.name} (${F.money(po.total)} บาท)`, amount: po.total, status: 'pending', requestedBy: u.displayName, requestedById: u.id || '', requestedAt: isoAt(date, '10:40') }, q);
      if (['ordered', 'partial', 'received'].includes(status)) S.update('purchase_orders', po.id, { status: 'ordered', orderedAt: isoAt(date, '11:30') }, q);
      (opts.prIds || []).forEach(id => S.update('purchase_requests', id, { status: 'ordered', poId: po.id }, q));
      if (status === 'received' || status === 'partial') {
        const recvLines = lines.map((l, idx) => ({ idx, qty: status === 'received' ? l.qty : Math.max(1, Math.floor(l.qty / 2)), lot: l.itemId ? 'L' + date.replace(/-/g, '').slice(2) + idx : '', expiryDate: expiryFor(l.itemId, date) }));
        V.receivePO(po.id, { date: opts.receiveDate || F.addDays(date, 3), lines: status === 'partial' ? recvLines.filter((x, i) => i % 2 === 0) : recvLines, invoiceNo: 'IV' + int(10000, 99999) });
      }
      return S.get('purchase_orders', po.id);
    };
    // ประวัติการซื้อย้อนหลัง (รับครบแล้ว) — เพิ่มสต็อกและลงค่าใช้จ่ายจริง
    branches.forEach((b, bi) => {
      [62, 33].forEach((ago, k) => {
        mkPO(bi, bi === 2 && k ? 'สหกรณ์ผักปลอดภัยเชียงใหม่ (สมมติ)' : 'ร้านค้าส่งอาหารสมมติ', daysAgo(ago), [line('ข้าวหอมมะลิ', 50, k ? 39 : 38), line('ไข่ไก่', 300, 4), line('ผักรวม', 20, k ? 48 : 45), line('น้ำมันรำข้าว', 6, 65)], 'received', { vatMode: 'none' });
        mkPO(bi, 'บจก.ทำความสะอาดตัวอย่าง', daysAgo(ago - 3), [line('น้ำยาถูพื้นฆ่าเชื้อ', 6, 89), line('ถุงขยะสีดำ', 10, 55), line('กระดาษทิชชูม้วน', 48, 8)], 'received');
      });
      mkPO(bi, 'หจก.เวชภัณฑ์ตัวอย่าง', daysAgo(45), [line('ผ้าอ้อมผู้ใหญ่ ไซซ์ L', 200, 14), line('ถุงมือยางทางการแพทย์', 10, 118)], 'received');
    });
    // ตัวอย่างเอกสารในแต่ละสถานะ
    const k0 = kitchen(1);
    const lowLines = V.lowStockLines(branches[0].id).slice(0, 5).map(l => line((S.get('inventory_items', l.itemId) || {}).name, l.qty, l.unitPrice));
    mkPR(0, daysAgo(1), 'สั่งยาและวัตถุดิบที่ใกล้หมด (จากรายงานสินค้าใกล้หมด)', lowLines.length ? lowLines : [line('Metformin 500 mg', 300, 1.2), line('อกไก่', 10, 95)], 'pending');
    mkPR(1, daysAgo(0), 'วัตถุดิบเมนูพิเศษวันพ่อ', [line('เนื้อปลานิล', 10, 115), line('ฟักทอง', 8, 30), line('กล้วยน้ำว้า', 120, 3)], 'pending', { requestedBy: k0 ? `${F.personName(k0)} (${k0.position})` : 'พนักงานครัว' });
    mkPR(0, daysAgo(2), 'ที่นอนลมป้องกันแผลกดทับ 5 ชุด สำหรับผู้สูงอายุติดเตียงรายใหม่', [line('ที่นอนลมป้องกันแผลกดทับ พร้อมปั๊ม', 5, 17500, { expenseCategory: 'ค่าอุปกรณ์', unit: 'set' })], 'pending', { neededDate: F.addDays(today, 14) });
    const prOk = mkPR(2, daysAgo(4), 'เวชภัณฑ์สำหรับเดือนถัดไป', [line('ผ้าก๊อซปลอดเชื้อ', 40, 25), line('แอลกอฮอล์ 70%', 12, 45), line('สายให้อาหารทางจมูก', 10, 85)], 'approved', { supplierId: sup('หจก.เวชภัณฑ์ตัวอย่าง').id });
    mkPR(1, daysAgo(9), 'เครื่องพิมพ์สีสำหรับสำนักงาน', [line('เครื่องพิมพ์เลเซอร์สี', 1, 18900, { expenseCategory: 'ค่าใช้จ่ายอื่น ๆ', unit: 'set' })], 'rejected', { comment: 'ใช้เครื่องพิมพ์ส่วนกลางได้ ขอให้ทบทวนความจำเป็น', decider: mgr(1) });
    mkPR(2, today, 'กระดาษ A4 และวัสดุสำนักงาน', [line('กระดาษ A4', 10, 118)], 'draft');
    const prForPO = mkPR(1, daysAgo(12), 'ยาประจำเดือน', [line('Amlodipine 5 mg', 500, 1.5), line('Losartan 50 mg', 400, 2.2), line('Paracetamol 500 mg', 1000, 0.5)], 'approved');
    mkPO(1, 'บจก.เภสัชภัณฑ์สมมติ', daysAgo(10), prForPO.lines.map(l => Object.assign({}, l)), 'partial', { prIds: [prForPO.id], expected: daysAgo(5), receiveDate: daysAgo(6) });
    mkPO(0, 'บจก.เภสัชภัณฑ์สมมติ', daysAgo(8), [line('Simvastatin 20 mg', 300, 2), line('Aspirin 81 mg', 500, 0.8)], 'ordered', { expected: daysAgo(3), note: 'ผู้จำหน่ายแจ้งสินค้าขาดชั่วคราว' });
    mkPO(2, 'ร้านเครื่องเขียนสมมติ', daysAgo(1), [line('กระดาษ A4', 10, 115)], 'approved', { vatMode: 'none' });
    mkPO(1, 'บจก.เครื่องมือแพทย์สมมติ', daysAgo(1), [line('สัญญาบำรุงรักษาเครื่องผลิตออกซิเจนรายปี', 4, 9800, { expenseCategory: 'ค่าอุปกรณ์', unit: 'set' }), line('เครื่องวัดความดันดิจิทัล (ทดแทน)', 6, 2150, { expenseCategory: 'ค่าอุปกรณ์', unit: 'set' })], 'pending', { by: mgr(1) });
    void prOk;

    /* ---------- เหตุฉุกเฉิน (ผ่าน service เพื่อเชื่อมบันทึกการดูแล) ---------- */
    const residents = S.all('patients').filter(p => ['admitted', 'home_leave'].includes(p.status));
    const respOf = b => (staff.filter(s => s.branchId === b && ['พยาบาล', 'ผู้ช่วยพยาบาล'].includes(s.position))[0] || {}).id || '';
    const emDefs = [
      [80, 'หกล้ม/บาดเจ็บ', 'medium', true, 'ลื่นล้มในห้องน้ำ ปวดสะโพกขวา ขยับขาได้น้อย', 'ประเมินเบื้องต้น ดามไม้ ไม่ให้ลุกเดิน', 'referred_returned', 'เอกซเรย์ไม่พบกระดูกหัก แพทย์ให้ยาแก้ปวดและพักฟื้น'],
      [66, 'หายใจลำบาก', 'high', true, 'หอบเหนื่อย SpO₂ 88% ขณะพัก', 'ให้ออกซิเจน 3 ลิตร/นาที จัดท่านั่ง', 'hospitalized', 'วินิจฉัยปอดอักเสบ รับไว้รักษาตัว 5 วัน กลับศูนย์แล้ว'],
      [51, 'ไข้สูง/ติดเชื้อ', 'medium', false, 'ไข้ 38.9°C หนาวสั่น', 'เช็ดตัวลดไข้ ให้ยาลดไข้ตามแผน แจ้งแพทย์ทางโทรศัพท์', 'treated_onsite', 'ไข้ลดลงภายใน 24 ชม. เฝ้าระวังต่อ 3 วัน'],
      [37, 'น้ำตาลในเลือดผิดปกติ', 'high', false, 'ซึม เหงื่อออก DTX 52 mg/dL', 'ให้น้ำหวานทางปาก ตรวจซ้ำ 15 นาที DTX 98', 'treated_onsite', 'ปรับเวลาอาหารว่างก่อนนอน แจ้งแพทย์ทบทวนยา'],
      [24, 'เจ็บหน้าอก', 'critical', true, 'เจ็บแน่นหน้าอกร้าวไปแขนซ้าย เหงื่อออก', 'โทร 1669 ให้นอนพัก วัดสัญญาณชีพทุก 5 นาที', 'referred_returned', 'ตรวจคลื่นหัวใจไม่พบกล้ามเนื้อหัวใจขาดเลือดเฉียบพลัน นัดติดตามแผนกหัวใจ'],
      [15, 'สำลัก', 'medium', false, 'สำลักอาหารขณะรับประทานมื้อกลางวัน', 'จัดท่า ดูดเสมหะ ประเมินการหายใจ', 'treated_onsite', 'ปรับเป็นอาหารอ่อน ส่งประเมินการกลืน'],
      [6, 'หกล้ม/บาดเจ็บ', 'low', false, 'ล้มจากเก้าอี้รถเข็น มีแผลถลอกที่ศอก', 'ทำแผล ประเมินอาการทางระบบประสาท', 'treated_onsite', 'แผลแห้งดี ทบทวนการใช้เข็มขัดรัดรถเข็น']
    ];
    emDefs.forEach(([ago, type, severity, refer, desc, aid, outcome, result], i) => {
      const p = residents[(i * 7 + 3) % residents.length]; if (!p) return;
      const at = isoAt(daysAgo(ago), `${String(int(7, 21)).padStart(2, '0')}:${pick(['05', '20', '35', '50'])}`);
      const h = refer ? C.primaryHospital(p.branchId) : null;
      const em = V.saveEmergency({ branchId: p.branchId, patientId: p.id, at, type, severity, description: desc, firstAid: aid, responsibleStaffId: respOf(p.branchId),
        hospitalId: h ? h.id : '', referredAt: h ? F.localISO(new Date(new Date(at).getTime() + int(15, 40) * 60000)) : '', transport: h ? (severity === 'critical' ? 'สายด่วน 1669' : 'รถของศูนย์') : '', familyNotified: true, familyNotifiedAt: F.localISO(new Date(new Date(at).getTime() + 20 * 60000)) });
      V.closeEmergency(em.id, { outcome, result });
    });
    // เหตุที่ยังไม่ปิด: ส่งต่อเมื่อวาน รอผลการรักษา
    const pOpen = residents[11 % residents.length];
    if (pOpen) {
      const h = C.primaryHospital(pOpen.branchId);
      const at = isoAt(daysAgo(1), '19:40');
      V.saveEmergency({ branchId: pOpen.branchId, patientId: pOpen.id, at, type: 'หมดสติ/ซึมลง', severity: 'high', description: 'ปลุกตื่นยาก ตอบสนองช้า ความดัน 180/100', firstAid: 'จัดท่านอนตะแคง ให้ออกซิเจน ประเมิน GCS', responsibleStaffId: respOf(pOpen.branchId),
        hospitalId: h ? h.id : '', referredAt: F.localISO(new Date(new Date(at).getTime() + 25 * 60000)), transport: 'สายด่วน 1669', familyNotified: true, familyNotifiedAt: F.localISO(new Date(new Date(at).getTime() + 15 * 60000)) });
    }
    // เหตุระหว่างงาน Home Care
    const hv = S.all('homecare_visits').filter(v => v.status === 'completed' && v.date < daysAgo(10)).slice(-1)[0];
    if (hv) {
      const em = V.saveEmergency({ branchId: hv.branchId, visitId: hv.id, at: isoAt(hv.date, hv.start.slice(0, 2) + ':45'), type: 'ความดันผิดปกติ', severity: 'medium', description: 'ความดัน 185/105 ปวดศีรษะ', firstAid: 'ให้นั่งพัก วัดซ้ำทุก 15 นาที โทรปรึกษาพยาบาลศูนย์', responsibleStaffId: (hv.staffIds || [])[0] || '', familyNotified: true });
      V.closeEmergency(em.id, { outcome: 'treated_onsite', result: 'ความดันลดลง 150/90 ภายใน 1 ชม. แนะนำญาติพาพบแพทย์ตามนัด' });
    }

    /* ---------- คุณภาพ ---------- */
    const tplDefs = [
      ['cleanliness', 'ตรวจความสะอาดประจำเดือน', ['ห้องพักสะอาด ไม่มีกลิ่น', 'ห้องน้ำแห้ง สะอาด มีราวจับ', 'ผ้าปูที่นอนเปลี่ยนตามรอบ', 'พื้นทางเดินไม่มีสิ่งกีดขวาง', 'ถังขยะติดเชื้อแยกถูกต้อง', 'จุดล้างมือมีเจลแอลกอฮอล์']],
      ['equipment', 'ตรวจอุปกรณ์การแพทย์', ['เครื่องวัดความดันสอบเทียบแล้ว', 'เครื่องดูดเสมหะพร้อมใช้', 'ถังออกซิเจนมีแรงดันเพียงพอ', 'รถเข็นเบรกใช้งานได้', 'ที่นอนลมไม่รั่ว', 'กล่องยาฉุกเฉินครบตามรายการ']],
      ['safety', 'ตรวจความปลอดภัยอาคาร', ['ถังดับเพลิงไม่หมดอายุ', 'ทางหนีไฟไม่มีสิ่งกีดขวาง', 'ไฟฉุกเฉินทำงาน', 'กริ่งเรียกพยาบาลทุกเตียงทำงาน', 'ราวกันตกเตียงแข็งแรง', 'ซ้อมอพยพตามรอบ']],
      ['food', 'ตรวจคุณภาพอาหารและครัว', ['วัตถุดิบไม่หมดอายุ', 'อุณหภูมิตู้เย็น 0–4°C', 'แยกเขียงอาหารดิบ/สุก', 'อาหารเฉพาะโรคตรงตามรายชื่อ', 'พนักงานครัวสวมหมวกและผ้ากันเปื้อน', 'เก็บตัวอย่างอาหารรายมื้อ']],
      ['care', 'ตรวจคุณภาพการดูแล', ['บันทึกสัญญาณชีพครบตามรอบ', 'พลิกตัวผู้ป่วยติดเตียงทุก 2 ชม.', 'ให้ยาตรงเวลาและบันทึกครบ', 'ไม่มีแผลกดทับรายใหม่', 'ประเมินความเสี่ยงการล้มรายเดือน', 'ญาติได้รับแจ้งอาการตามรอบ']]
    ];
    const tpls = tplDefs.map(([category, name, its]) => S.insert('quality_templates', { category, name, items: its.map(text => ({ text, weight: 1 })), status: 'active', note: '' }, q));
    const inspectors = ['คุณวิภาวดี (สำนักงานใหญ่)', 'ทีมตรวจคุณภาพ HQ'];
    branches.forEach((b, bi) => {
      [2, 1, 0].forEach(m => {
        tpls.forEach((t, ti) => {
          const date = F.addDays(today, -(m * 30 + 3 + ti * 2 + bi));
          const results = t.items.map((x, xi) => {
            const fail = R() < (bi === 1 && t.category === 'care' ? 0.28 : 0.1) + (m === 0 ? 0 : 0.04);
            return { text: x.text, weight: x.weight, result: fail ? 'fail' : (xi === 5 && R() < 0.1 ? 'na' : 'pass'), note: fail ? pick(['พบบางจุดไม่เป็นไปตามมาตรฐาน', 'ต้องปรับปรุง', 'พบ 1–2 จุดบกพร่อง']) : '' };
          });
          if (m === 0) V.saveQualityCheck({ branchId: b.id, templateId: t.id, date, inspector: pick(inspectors), results, note: '', createIssues: true });
          else { const data = { branchId: b.id, templateId: t.id, category: t.category, templateName: t.name, date, inspector: pick(inspectors), results, note: '' }; data.score = Math.round((C.checkScore(data) || 0) * 100) / 100; S.insert('quality_checks', data, q); }
        });
      });
    });
    // ปรับสถานะข้อบกพร่องจากการตรวจให้หลากหลาย
    S.all('complaints').forEach((c, i) => {
      if (i % 3 === 0) S.update('complaints', c.id, { status: 'in_progress', ownerName: 'หัวหน้าพยาบาลสาขา', followups: [{ at: new Date().toISOString(), by: 'หัวหน้าพยาบาลสาขา', status: 'in_progress', note: 'มอบหมายผู้รับผิดชอบและวางแผนแก้ไข' }] }, q);
      else if (i % 3 === 1) S.update('complaints', c.id, { status: 'resolved', resolution: 'แก้ไขแล้ว อบรมทบทวนพนักงาน', resolvedAt: new Date().toISOString(), followups: [{ at: new Date().toISOString(), by: 'ผู้จัดการสาขา', status: 'resolved', note: 'แก้ไขแล้ว อบรมทบทวนพนักงาน' }] }, q);
    });
    const cpDefs = [
      [0, 'complaint', 'ญาติ', 'อาหารเย็นเสิร์ฟช้ากว่าเวลา', 'ญาติแจ้งว่าอาหารเย็นมาถึงหลัง 18:30 หลายวัน', 'medium', 'closed', 20],
      [1, 'complaint', 'ญาติ', 'ไม่ได้รับแจ้งเมื่อผู้สูงอายุมีไข้', 'ญาติทราบภายหลังจากการเยี่ยม ต้องการให้แจ้งทันที', 'high', 'in_progress', 8],
      [1, 'incident', 'พนักงาน', 'ให้ยาผิดเวลา 1 มื้อ', 'พบการให้ยาความดันช้า 2 ชม. เนื่องจากสับสนรอบเวร', 'medium', 'resolved', 12],
      [2, 'suggestion', 'ผู้สูงอายุ', 'อยากให้มีกิจกรรมทำสวนสัปดาห์ละครั้ง', '', 'low', 'open', 3],
      [0, 'complaint', 'ลูกค้า Home Care', 'พนักงานมาถึงช้ากว่านัด 40 นาที', 'รถติดแต่ไม่ได้โทรแจ้งล่วงหน้า', 'medium', 'open', 2],
      [2, 'incident', 'พนักงาน', 'ประตูหนีไฟชั้น 2 ล็อกจากด้านใน', 'พบระหว่างเดินตรวจกะดึก', 'high', 'closed', 40],
      [1, 'complaint', 'ญาติ', 'ห้องน้ำรวมชั้น 1 มีกลิ่น', '', 'low', 'open', 18]
    ];
    cpDefs.forEach(([bi, type, source, title, detail, severity, status, ago]) => {
      const b = branches[bi]; if (!b) return;
      const date = daysAgo(ago), due = F.addDays(date, severity === 'high' ? 3 : 10);
      const f = [];
      if (status !== 'open') f.push({ at: isoAt(F.addDays(date, 1), '10:00'), by: 'ผู้จัดการสาขา', status: 'in_progress', note: 'รับเรื่องและมอบหมายผู้รับผิดชอบ' });
      if (['resolved', 'closed'].includes(status)) f.push({ at: isoAt(F.addDays(date, 3), '15:00'), by: 'ผู้จัดการสาขา', status: 'resolved', note: 'ปรับขั้นตอนการทำงานและอบรมพนักงาน' });
      if (status === 'closed') f.push({ at: isoAt(F.addDays(date, 10), '11:00'), by: 'ทีมตรวจคุณภาพ HQ', status: 'closed', note: 'ติดตามผล 1 สัปดาห์ ไม่พบปัญหาซ้ำ' });
      S.insert('complaints', { type, branchId: b.id, date, source, title, detail, severity, status, ownerName: status === 'open' ? '' : 'ผู้จัดการสาขา', dueDate: due, contactName: source === 'ญาติ' ? 'ญาติผู้สูงอายุ' : '', contactPhone: '',
        resolution: ['resolved', 'closed'].includes(status) ? 'ปรับขั้นตอนการทำงานและอบรมพนักงาน' : '', verifyNote: status === 'closed' ? 'ติดตามผล 1 สัปดาห์ ไม่พบปัญหาซ้ำ' : '', followups: f, receivedBy: 'ผู้จัดการสาขา' }, q);
    });

    /* ---------- ทะเบียนเอกสาร ---------- */
    const docDefs = [
      [0, 'staff', 'สำเนาใบประกอบวิชาชีพพยาบาล (ต่ออายุ)', 'approved', 0, 40],
      [1, 'patient', 'หนังสือยินยอมเปิดเผยข้อมูลสุขภาพ (PDPA) ผู้สูงอายุรายใหม่', 'approved', 0, 20],
      [2, 'stock_issue', 'ใบเบิกเวชภัณฑ์สำหรับห้องปฐมพยาบาล', 'pending', 3800, 1],
      [0, 'expense', 'ใบเสนอราคาซ่อมระบบปรับอากาศชั้น 2', 'pending', 42800, 2],
      [1, 'quality', 'แผนปรับปรุงคุณภาพการดูแล ไตรมาส 4', 'draft', 0, 0],
      [2, 'other', 'สัญญาเช่าพื้นที่จอดรถเพิ่มเติม', 'rejected', 96000, 15],
      [0, 'homecare', 'แบบฟอร์มประเมินบ้านก่อนรับบริการ Home Care', 'approved', 0, 30]
    ];
    docDefs.forEach(([bi, docType, title, status, amount, ago]) => {
      const b = branches[bi]; if (!b) return;
      const u = mgr(bi), date = daysAgo(ago);
      const h = [{ at: isoAt(date, '09:00'), by: u.displayName, action: 'สร้าง (Draft)', note: '' }];
      const d = S.insert('documents', { docType, title, branchId: b.id, date, amount, refNo: '', description: '', attachments: [], status: 'draft', createdById: u.id || '', history: h }, q);
      if (status === 'draft') return;
      h.push({ at: isoAt(date, '09:30'), by: u.displayName, action: 'ส่งขออนุมัติ (Pending Approval)', note: '' });
      const decider = hq;
      const apv = S.insert('approvals', { docType: 'document', docId: d.id, branchId: b.id, title: `${F.labels.docType[docType]} ${d.code}: ${title}${amount ? ` (${F.money(amount)} บาท)` : ''}`, amount, status, requestedBy: u.displayName, requestedById: u.id || '', requestedAt: isoAt(date, '09:30') }, q);
      if (status !== 'pending') {
        const note = status === 'rejected' ? 'ยังไม่จำเป็นในปีงบประมาณนี้' : '';
        S.update('approvals', apv.id, { decidedBy: decider.displayName, decidedById: decider.id, decidedAt: isoAt(F.addDays(date, 1), '14:00'), comment: note }, q);
        h.push({ at: isoAt(F.addDays(date, 1), '14:00'), by: decider.displayName, action: status === 'approved' ? 'Approved' : 'Rejected', note });
      }
      S.update('documents', d.id, { status, history: h, approvedBy: status === 'approved' ? decider.displayName : '' }, q);
    });

    // ไม่เก็บ Audit รายตัวของการสร้างข้อมูลตัวอย่าง (ประหยัดพื้นที่) — เก็บสรุปรายการเดียว
    S.replaceAll('audit_log', S.all('audit_log').slice(0, auditStart));
    S.audit('seed', 'system', null, 'สร้างข้อมูลตัวอย่าง Phase 3 (ผู้จำหน่าย จัดซื้อ โรงพยาบาล เหตุฉุกเฉิน คุณภาพ เอกสาร)');
  }
})(window.ECEMS);
