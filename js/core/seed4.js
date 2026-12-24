/* ECEMS — ข้อมูลตัวอย่าง Phase 4 (การเงิน) ย้อนหลัง 6 เดือน + เดือนปัจจุบัน
 * ใบแจ้งหนี้สร้างจากสัญญาจริงด้วยสูตรเดียวกับหน้าจอ (C.periodInvoicePreview) · เงินเดือนคำนวณด้วย C.payrollLine
 * ค่าใช้จ่ายรายเดือนเป็นตัวเลขสมมติ · เก็บแบบกระชับ (ไม่มีฟิลด์ว่าง) เพื่อประหยัดพื้นที่ LocalStorage */
(function (E) {
  'use strict';
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const prev = E.seed.run;
  E.seed.run = () => { prev(); phase4(); E.store.notify('*'); };
  E.seed.needsPhase4 = () => E.store.hasData() && localStorage.getItem(E.store.PREFIX + 'suppliers') !== null && localStorage.getItem(E.store.PREFIX + 'revenue') === null;
  E.seed.phase4 = () => { phase4(); E.store.notify('*'); };

  function phase4() {
    const S = E.store, F = E.fmt, C = E.calc, V = E.svc;
    const R = rng(20264);
    const pick = a => a[Math.floor(R() * a.length)];
    const int = (a, b) => a + Math.floor(R() * (b - a + 1));
    const chance = p => R() < p;
    const r2 = C.r2;
    const today = F.today(), cur = C.ym(today);
    const months = C.ymList(C.addYm(cur, -6), cur);
    const nowIso = new Date().toISOString();
    const SYS = 'ระบบ (ข้อมูลตัวอย่าง)';
    const auditStart = S.all('audit_log').length;
    let seq = 0;
    const id = p => p + '-' + (++seq).toString(36) + '-' + Math.floor(R() * 1e8).toString(36);
    const compact = (o, zeros) => { Object.keys(o).forEach(k => { const v = o[k]; if (k !== 'payments' && (v === '' || v === null || v === undefined || v === false || (zeros && v === 0) || (Array.isArray(v) && !v.length))) delete o[k]; }); return o; };
    const codeOf = (key, date, n) => {
      const pat = S.settings().prefixes[key], be = Number(date.slice(0, 4)) + 543;
      const p = pat.replace('{YYYY}', be).replace('{YY}', String(be).slice(2)).replace('{MM}', date.slice(5, 7));
      const m = p.match(/\{(0+)\}/);
      return p.slice(0, m.index) + String(n).padStart(m[1].length, '0') + p.slice(m.index + m[0].length);
    };
    const numberBy = (list, key, dateOf, set) => {     // เลขที่เอกสารเรียงตามวันที่ แยกตามปี พ.ศ.
      const ctr = {};
      list.slice().sort((a, b) => dateOf(a).localeCompare(dateOf(b))).forEach(x => { const y = dateOf(x).slice(0, 4); ctr[y] = (ctr[y] || 0) + 1; set(x, codeOf(key, dateOf(x), ctr[y])); });
    };
    const branches = S.all('branches').filter(b => b.status === 'active');
    const users = S.all('users'), userOf = n => users.find(u => u.username === n) || {};
    const hq = userOf('hq'), mgrs = { [branches[0].id]: userOf('managera'), [branches[1] && branches[1].id]: userOf('managerb') };
    const mgrName = bid => (mgrs[bid] || {}).displayName || 'ผู้จัดการสาขา';
    const methods = ['เงินโอน', 'เงินโอน', 'เงินโอน', 'QR พร้อมเพย์', 'เงินสด', 'บัตรเครดิต'];
    const capToday = d => d > today ? today : d;

    /* ================= ใบแจ้งหนี้ + เงินมัดจำ + รับชำระ ================= */
    const invoices = [], deposits = [];
    const visits = S.all('homecare_visits');                 // แก้ invoiceId/payrollId ในหน่วยความจำ แล้วบันทึกครั้งเดียว
    const vIdx = {}; visits.forEach(v => { vIdx[v.id] = v; });
    const markVisits = (ids, field, val) => ids.forEach(x => { if (vIdx[x]) vIdx[x][field] = val; });
    const realBilled = S.all('revenue');                     // ว่างตอนสร้างข้อมูล — ใช้ periodBilled ไม่ได้ จึงคุมซ้ำเอง
    const billed = new Set(realBilled.map(i => i.contractId + '|' + i.period));
    months.forEach(ym => {
      const mr = C.monthRange(ym);
      branches.forEach(b => {
        C.periodInvoicePreview(b.id, ym).filter(r => !r.skip).forEach(r => {
          const c = r.contract;
          if (r.hasBase && billed.has(c.id + '|' + ym)) return;
          const issue = r.hasBase ? (c.startDate > mr.from ? c.startDate : mr.from) : C.monthRange(C.addYm(ym, 1)).from;   // รายเดือนเก็บล่วงหน้า · รายงานเก็บหลังจบงวด
          if (issue > today) return;
          if (r.hasBase) billed.add(c.id + '|' + ym);
          invoices.push(compact({ id: id('inv'), kind: 'period', period: ym, patientId: c.patientId, contractId: c.id, branchId: b.id, businessLine: c.businessLine,
            issueDate: issue, dueDate: F.addDays(issue, Number(c.creditDays) || 7), lines: r.lines, subtotal: r.subtotal, discount: r.discount, total: r.total,
            hasBase: r.hasBase, visitIds: r.visitIds, note: r.notes.join(' · '), payments: [] }, true));
          markVisits(r.visitIds, 'invoiceId', invoices[invoices.length - 1].id);
        });
      });
    });
    // ใบแจ้งหนี้เฉพาะครั้ง (บริการเสริมแบบใช้จริง)
    const extras = [['ค่ายา', 'ยานอกบัญชี (ตามใบสั่งแพทย์)', 1, 850], ['ค่าเวชภัณฑ์', 'แผ่นปิดแผลกดทับ (กล่อง)', 2, 690], ['ค่าบริการพิเศษ', 'รถรับส่งพบแพทย์ โรงพยาบาลหลัก', 1, 1200], ['ค่าบริการพิเศษ', 'กายภาพบำบัดเพิ่มเติม (ครั้ง)', 4, 450]];
    S.all('patient_contracts').filter(c => c.businessLine === 'residential' && c.status === 'active').slice(0, 14).forEach((c, i) => {
      const [type, desc, qty, price] = extras[i % extras.length], ym = months[1 + (i % (months.length - 1))];
      const issue = F.addDays(C.monthRange(ym).from, int(9, 24));
      if (issue > today || issue < c.startDate) return;
      const amount = r2(qty * price);
      invoices.push(compact({ id: id('inv'), kind: 'oneoff', period: ym, patientId: c.patientId, contractId: c.id, branchId: c.branchId, businessLine: 'residential', issueDate: issue, dueDate: F.addDays(issue, 7),
        lines: [{ type, desc, qty, price, amount }], subtotal: amount, total: amount, payments: [] }));
    });
    // เงินมัดจำ: รับตอนเริ่มสัญญา · สัญญาที่สิ้นสุดแล้ว หักชำระใบสุดท้าย และคืนส่วนที่เหลือ
    const depBal = {};
    S.all('patient_contracts').filter(c => ['active', 'ended'].includes(c.status) && Number(c.deposit) > 0).forEach(c => {
      deposits.push(compact({ id: id('dp'), type: 'receive', patientId: c.patientId, contractId: c.id, branchId: c.branchId, date: c.startDate, amount: Number(c.deposit), method: pick(['เงินโอน', 'เงินโอน', 'เงินสด']), note: `เงินมัดจำตามสัญญา ${c.code}` }));
      depBal[c.id] = Number(c.deposit);
    });
    const ctById = {}; S.all('patient_contracts').forEach(c => { ctById[c.id] = c; });
    const lastInvOf = {};
    invoices.forEach(inv => { const c = ctById[inv.contractId]; if (c && c.status === 'ended' && (!lastInvOf[c.id] || lastInvOf[c.id].issueDate < inv.issueDate)) lastInvOf[c.id] = inv; });
    const pay = (inv, date, amount, method, extra) => { inv.payments.push(compact(Object.assign({ no: '', date: capToday(date), amount: r2(amount), method }, extra || {}))); };
    invoices.forEach(inv => {
      const c = ctById[inv.contractId] || {}, credit = Number(c.creditDays) || 7, age = F.daysBetween(inv.issueDate, today);
      let bal = inv.total;
      if (lastInvOf[c.id] === inv && depBal[c.id] > 0) {                       // ใบสุดท้ายของสัญญาที่สิ้นสุด → หักเงินมัดจำ
        const amt = Math.min(depBal[c.id], bal), d = capToday(F.addDays(c.endDate || inv.issueDate, 3));
        const dp = compact({ id: id('dp'), type: 'apply', patientId: inv.patientId, contractId: c.id, branchId: inv.branchId, date: d, amount: r2(amt), invoiceId: inv.id, note: 'หักชำระใบแจ้งหนี้งวดสุดท้าย' });
        deposits.push(dp); pay(inv, d, amt, 'หักเงินมัดจำ', { depositId: dp.id }); depBal[c.id] -= amt; bal = r2(bal - amt);
        if (bal > 0) pay(inv, d, bal, 'เงินโอน'); bal = 0;
        if (depBal[c.id] > 0 && F.addDays(d, 7) <= today) deposits.push(compact({ id: id('dp'), type: 'refund', patientId: inv.patientId, contractId: c.id, branchId: inv.branchId, date: F.addDays(d, 7), amount: r2(depBal[c.id]), method: 'เงินโอน', note: 'คืนเงินมัดจำส่วนที่เหลือหลังสิ้นสุดสัญญา' }));
        return;
      }
      const plan = age > 45 ? (chance(0.015) ? 'none' : chance(0.04) ? 'partial' : chance(0.18) ? 'two' : 'full')
        : age > 20 ? (chance(0.07) ? 'none' : chance(0.12) ? 'partial' : 'full')
          : (chance(0.2) ? 'none' : chance(0.08) ? 'partial' : 'full');
      if (plan === 'none' || bal <= 0) return;
      const m = pick(methods), d1 = F.addDays(inv.issueDate, int(0, credit + 2));
      if (d1 > today) return;
      if (plan === 'full') pay(inv, d1, bal, m, m === 'เงินโอน' ? { ref: 'โอนผ่านธนาคาร' } : null);
      else if (plan === 'partial') pay(inv, d1, Math.round(bal * pick([0.3, 0.5, 0.6]) / 100) * 100, m);
      else { const a = Math.round(bal * 0.6 / 100) * 100; pay(inv, d1, a, m); const d2 = F.addDays(d1, int(10, 25)); if (d2 <= today) pay(inv, d2, bal - a, m); }
    });
    numberBy(invoices, 'revenue', i => i.issueDate, (i, code) => { i.code = code; });
    const allPays = []; invoices.forEach(i => i.payments.forEach(p => allPays.push(p)));
    numberBy(allPays, 'receipts', p => p.date, (p, code) => { p.no = code; });
    invoices.forEach(i => {
      const paid = r2(i.payments.reduce((s, p) => s + p.amount, 0));
      i.paid = paid; i.status = paid >= i.total - 0.005 ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
      if (i.status === 'paid') i.paidDate = i.payments.map(p => p.date).sort().pop();
    });
    numberBy(deposits, 'deposits', d => d.date, (d, code) => { d.code = code; });
    invoices.sort((a, b) => a.code.localeCompare(b.code));
    S.replaceAll('revenue', invoices); S.replaceAll('deposits', deposits);

    /* ================= ค่าใช้จ่าย ================= */
    const expenses = [];
    const exp = (o) => expenses.push(compact(Object.assign({ id: id('ex'), qty: 1, status: 'approved', recordedBy: 'บัญชีสาขา', approvedBy: o.branchId ? mgrName(o.branchId) : (hq.displayName || 'สำนักงานใหญ่') },
      o, { unitPrice: o.unitPrice != null ? o.unitPrice : r2(o.amount), amount: r2(o.amount != null ? o.amount : o.qty * o.unitPrice), businessLine: o.branchId ? (o.businessLine || 'residential') : 'central' })));
    const sup = n => S.first('suppliers', s => s.name.includes(n)) || {};
    const rent = [85000, 120000, 95000];
    months.forEach((ym, mi) => {
      const mr = C.monthRange(ym), dt = d => `${ym}-${String(Math.min(d, mr.days)).padStart(2, '0')}`;
      const ok = d => dt(d) <= today;
      branches.forEach((b, bi) => {
        const res = Math.max(5, C.patientDays([b.id], mr.from, mr.to) / mr.days);
        const v = x => Math.round(x * (0.92 + R() * 0.16));
        const e = (day, cat, sub, desc, amount, more) => { if (ok(day)) exp(Object.assign({ date: dt(day), branchId: b.id, category: cat, subcategory: sub, description: desc, amount: v(amount) }, more || {})); };
        const fixedE = (day, sub, desc, amount, vendor) => { if (ok(day)) exp({ date: dt(day), branchId: b.id, category: 'ค่าอาคารและสาธารณูปโภค', subcategory: sub, description: desc, amount, vendor }); };
        fixedE(1, 'ค่าเช่า', `ค่าเช่าอาคาร ${C.ymShort(ym)}`, rent[bi % 3], 'ผู้ให้เช่าอาคาร (สมมติ)');
        fixedE(5, 'ค่าอินเทอร์เน็ต', 'อินเทอร์เน็ตและโทรศัพท์', 1890, 'ผู้ให้บริการอินเทอร์เน็ต (สมมติ)');
        e(22, 'ค่าอาคารและสาธารณูปโภค', 'ค่าไฟฟ้า', `ค่าไฟฟ้า ${C.ymShort(ym)}`, 16000 + res * 950);
        e(22, 'ค่าอาคารและสาธารณูปโภค', 'ค่าน้ำ', `ค่าน้ำประปา ${C.ymShort(ym)}`, 3200 + res * 130);
        e(2, 'ค่าอาหาร', 'วัตถุดิบ', 'วัตถุดิบอาหารสด (ตลาด) ครึ่งเดือนแรก', res * 1150, { vendor: 'ตลาดสด (สมมติ)' });
        e(16, 'ค่าอาหาร', 'วัตถุดิบ', 'วัตถุดิบอาหารสด (ตลาด) ครึ่งเดือนหลัง', res * 1150, { vendor: 'ตลาดสด (สมมติ)' });
        e(10, 'ค่าอาหาร', 'อาหารเฉพาะโรค', 'อาหารทางการแพทย์ (สูตรเบาหวาน/สายยาง)', res * 260);
        e(3, 'ค่าอาหาร', 'น้ำดื่ม', 'น้ำดื่มถังและขวด', 2200 + res * 25);
        e(8, 'ค่ายาและเวชภัณฑ์', 'ยาสามัญ', 'ยาสามัญประจำบ้าน', res * 330, { supplierId: sup('เภสัช').id, vendor: sup('เภสัช').name });
        e(12, 'ค่ายาและเวชภัณฑ์', 'อุปกรณ์การแพทย์สิ้นเปลือง', 'ผ้าอ้อมผู้ใหญ่ ถุงมือ สำลี', res * 520, { supplierId: sup('เวชภัณฑ์').id, vendor: sup('เวชภัณฑ์').name });
        e(9, 'ค่าทำความสะอาด', 'ค่าบริการภายนอก', 'ค่าซักรีดผ้าปูที่นอน/ชุดผู้สูงอายุ', 7000 + res * 160, { vendor: 'ร้านซักรีด (สมมติ)' });
        e(14, 'ค่าทำความสะอาด', 'น้ำยาทำความสะอาด', 'น้ำยาฆ่าเชื้อและทำความสะอาดพื้น', 3800, { supplierId: sup('ทำความสะอาด').id, vendor: sup('ทำความสะอาด').name });
        e(20, 'ค่าใช้จ่ายอื่น ๆ', 'ค่าน้ำมัน', 'น้ำมันรถตู้รับส่งผู้สูงอายุ', 4200);
        e(25, 'ค่าใช้จ่ายอื่น ๆ', 'ค่าใช้จ่ายเบ็ดเตล็ด', 'ค่าใช้จ่ายเบ็ดเตล็ด/กิจกรรมผู้สูงอายุ', 2400);
        if ((mi + bi) % 3 === 0) e(18, 'ค่าอาคารและสาธารณูปโภค', 'ค่าซ่อมแซมอาคาร', pick(['ซ่อมท่อน้ำห้องน้ำ', 'ทาสีผนังทางเดิน', 'ซ่อมประตูห้องพัก', 'ล้างแอร์ทั้งอาคาร']), int(3, 12) * 1000, { vendor: (sup('ช่างอาคาร').name || '') });
        if ((mi * 3 + bi) % 5 === 1) e(11, 'ค่าอุปกรณ์', 'ซื้ออุปกรณ์', pick(['รถเข็นผู้ป่วย 1 คัน', 'เครื่องวัดความดันดิจิทัล 2 เครื่อง', 'ที่นอนลมป้องกันแผลกดทับ', 'ราวช่วยเดินห้องน้ำ']), int(4, 16) * 1000, { supplierId: sup('เครื่องมือแพทย์').id, vendor: sup('เครื่องมือแพทย์').name });
      });
      // สำนักงานใหญ่ (ค่าใช้จ่ายส่วนกลาง)
      const h = (day, cat, sub, desc, amount) => { if (ok(day)) exp({ date: dt(day), branchId: '', category: cat, subcategory: sub, description: desc, amount: Math.round(amount * (0.95 + R() * 0.1)), recordedBy: 'ฝ่ายบัญชีสำนักงานใหญ่' }); };
      h(1, 'ค่าอาคารและสาธารณูปโภค', 'ค่าเช่า', 'ค่าเช่าสำนักงานใหญ่', 45000);
      h(25, 'ค่าแรงพนักงาน', 'เงินเดือน', 'เงินเดือนทีมสำนักงานใหญ่ (บัญชี จัดซื้อ บุคคล)', 168000);
      h(22, 'ค่าอาคารและสาธารณูปโภค', 'ค่าไฟฟ้า', 'ค่าไฟฟ้าสำนักงานใหญ่', 6200);
      h(5, 'ค่าอาคารและสาธารณูปโภค', 'ค่าอินเทอร์เน็ต', 'อินเทอร์เน็ต/ระบบคลาวด์/โทรศัพท์', 4500);
      h(15, 'ค่าใช้จ่ายอื่น ๆ', 'ค่าเดินทาง', 'ค่าเดินทางตรวจเยี่ยมสาขา', 7800);
    });
    // ตัวอย่างสถานะต่าง ๆ ในเดือนปัจจุบัน
    const B = i => (branches[i] || branches[0]).id, d0 = capToday(F.addDays(today, -1));
    exp({ date: d0, branchId: B(0), category: 'ค่าอาคารและสาธารณูปโภค', subcategory: 'ค่าซ่อมแซมอาคาร', description: 'ซ่อมเครื่องปรับอากาศห้องพักชั้น 2', amount: 6500, status: 'draft', recordedBy: mgrName(B(0)), approvedBy: '' });
    exp({ date: d0, branchId: B(1), category: 'ค่าอุปกรณ์', subcategory: 'ซื้ออุปกรณ์', description: 'ที่นอนลมป้องกันแผลกดทับ 2 ชุด', qty: 2, unitPrice: 9000, status: 'pending', recordedBy: mgrName(B(1)), approvedBy: '' });
    exp({ date: d0, branchId: B(0), category: 'ค่าใช้จ่ายอื่น ๆ', subcategory: 'ค่าใช้จ่ายเบ็ดเตล็ด', description: 'จัดกิจกรรมวันพ่อสำหรับผู้สูงอายุและครอบครัว', amount: 4800, status: 'pending', recordedBy: mgrName(B(0)), approvedBy: '' });
    exp({ date: capToday(F.addDays(today, -4)), branchId: B(2), category: 'ค่าอุปกรณ์', subcategory: 'ซื้ออุปกรณ์', description: 'โทรทัศน์ห้องนั่งเล่นรวม 65 นิ้ว', amount: 25900, status: 'rejected', recordedBy: 'ผู้จัดการสาขา', approvedBy: '', decisionNote: 'ยังไม่จำเป็น — เลื่อนไปพิจารณาไตรมาสหน้า' });
    exp({ date: capToday(F.addDays(today, -2)), branchId: B(0), category: 'ค่าอุปกรณ์', subcategory: 'ซื้ออุปกรณ์', description: 'เครื่องผลิตออกซิเจน 5 ลิตร (ทดแทนเครื่องชำรุด)', amount: 32000, approvedBy: hq.displayName || 'สำนักงานใหญ่' });
    exp({ date: C.monthRange(C.addYm(cur, -1)).from.replace(/01$/, '20'), branchId: B(0), category: 'ค่าใช้จ่ายอื่น ๆ', subcategory: 'ค่าน้ำมัน', description: 'น้ำมันรถตู้ (บันทึกซ้ำ)', amount: 4200, status: 'cancelled', voidReason: 'บันทึกซ้ำกับรายการค่าน้ำมันของเดือนเดียวกัน', voidBy: mgrName(B(0)) });

    /* ================= เงินเดือน (มิ.ย.–พ.ย. อนุมัติแล้ว · พ.ย. บางสาขารออนุมัติ/ร่าง) ================= */
    const runs = [];
    months.slice(0, -1).forEach((ym, mi) => {
      branches.forEach((b, bi) => {
        const runId = id('pay'), mr = C.monthRange(ym);
        const staff = S.all('staff').filter(s => s.branchId === b.id && s.status !== 'resigned' && (!s.startDate || s.startDate <= mr.to))
          .sort((a, b2) => F.labels.positions.indexOf(a.position) - F.labels.positions.indexOf(b2.position) || String(a.code).localeCompare(String(b2.code)));
        const lines = staff.map(s => {
          const l = C.payrollLine(s, ym, runId);
          if (C.isCarer(s) && chance(0.35)) { l.otHours = 8 * int(1, 3); l.ot = r2(l.otHours * (Number(s.otRate) || 0)); }
          if (s.position === 'พนักงานขับรถ' || chance(0.15)) l.allowance = 600;
          if (mi === 4 && chance(0.3)) l.bonus = 1000;
          if (chance(0.05)) { l.deduct = 2000; l.deductNote = 'หักคืนเงินเบิกล่วงหน้า'; }
          l.sso = C.sso(l.base + l.ot); l.net = C.payslipNet(l);
          return l;
        });
        const last = mi === months.length - 2;
        const status = last && bi === 1 ? 'pending' : 'approved';
        const run = { id: runId, code: '', branchId: b.id, period: ym, payDate: mr.to, status, lines, calculatedAt: nowIso, createdAt: nowIso, createdBy: SYS };
        runs.push(run);
        if (status === 'approved') {
          run.approvedBy = hq.displayName || 'สำนักงานใหญ่'; run.approvedAt = mr.to + 'T17:00:00';
          lines.forEach(l => markVisits(l.hcVisits || [], 'payrollId', runId));
        }
      });
    });
    numberBy(runs, 'payroll', r => r.payDate, (r, code) => { r.code = code; });
    runs.forEach(run => {
      if (run.status === 'approved') {
        run.expenseIds = V.payrollExpenseRows(run).map(x => { exp(Object.assign(x, { approvedBy: run.approvedBy, recordedBy: x.recordedBy })); return expenses[expenses.length - 1].id; });
      }
      run.lines = run.lines.map(l => { l = Object.assign({}, l); if (run.status === 'approved') { delete l.hcVisits; delete l.position; } return compact(l, true); });
    });
    const maxExp = S.all('expenses').reduce((m, x) => Math.max(m, parseInt(String(x.code || '').split('-').pop(), 10) || 0), 0);
    let en = maxExp;
    expenses.sort((a, b) => a.date.localeCompare(b.date)).forEach(x => { x.code = codeOf('expenses', x.date, ++en); });
    S.replaceAll('expenses', S.all('expenses').concat(expenses));
    S.replaceAll('payroll', runs);
    S.replaceAll('homecare_visits', visits);

    // คำขออนุมัติที่ค้าง (ค่าใช้จ่าย + เงินเดือน)
    const apv = (docType, rec, title, amount, by) => S.insert('approvals', { docType, docId: rec.id, branchId: rec.branchId, title, amount, status: 'pending', requestedBy: by.displayName || 'ผู้จัดการสาขา', requestedById: by.id || '', requestedAt: F.localISO(new Date(Date.now() - 3600e3 * int(2, 30))) }, { audit: false, silent: true });
    expenses.filter(x => x.status === 'pending').forEach(x => apv('expense', x, `ค่าใช้จ่าย ${x.code} ${(S.get('branches', x.branchId) || {}).code} ${x.category}/${x.subcategory}: ${x.description} (${F.money(x.amount)} บาท)`, x.amount, mgrs[x.branchId] || {}));
    runs.filter(r => r.status === 'pending').forEach(r => { const t = C.payrollTotals(r); apv('payroll', r, `เงินเดือน ${r.code} งวด ${C.ymShort(r.period)} ${(S.get('branches', r.branchId) || {}).name} — ${t.people} คน สุทธิ ${F.money(t.net)} บาท (ต้นทุนรวม ${F.money(t.gross + t.employerSso)})`, r2(t.gross + t.employerSso), mgrs[r.branchId] || {}); });

    /* ================= งบประมาณปีปัจจุบัน (ตั้งจากค่าเฉลี่ยจริง มิ.ย.–พ.ย.) ================= */
    const year = Number(today.slice(0, 4)), firstM = Number(months[0].slice(5, 7));
    const hist = months.slice(0, -1);
    const avg = {};
    S.all('expenses').filter(x => x.status === 'approved' && hist.includes(x.date.slice(0, 7))).forEach(x => { const k = (x.branchId || '') + '|' + x.category; avg[k] = (avg[k] || 0) + Number(x.amount) / hist.length; });
    const budgets = [];
    Object.entries(avg).forEach(([k, a]) => {
      const [branchId, category] = k.split('|');
      const f = 1 + (R() * 0.14 - 0.03);
      const monthly = Math.max(1000, Math.round(a * f / 1000) * 1000);
      const startsThisYear = Number(months[0].slice(0, 4)) === year;
      const ms = Array.from({ length: 12 }, (_, i) => (!startsThisYear || i + 1 >= firstM) ? monthly : 0);
      budgets.push({ id: id('bg'), year, branchId, category, months: ms, note: 'ตั้งจากค่าเฉลี่ยค่าใช้จ่ายจริง (ข้อมูลตัวอย่าง)', createdAt: nowIso, createdBy: SYS });
    });
    // งบค่าอุปกรณ์เดือนนี้ของสาขาแรกตั้งไว้ต่ำ → แสดงการแจ้งเตือนเกินงบ
    const tight = budgets.find(b => b.branchId === B(0) && b.category === 'ค่าอุปกรณ์');
    if (tight) tight.months[Number(today.slice(5, 7)) - 1] = 20000;
    S.replaceAll('budget', budgets);

    S.saveSettings({ openingCash: 1500000 }, { audit: false });
    S.replaceAll('audit_log', S.all('audit_log').slice(0, auditStart));
    S.audit('create', 'system', null, `สร้างข้อมูลตัวอย่าง Phase 4: ใบแจ้งหนี้ ${invoices.length} ใบ ค่าใช้จ่าย ${expenses.length} รายการ เงินเดือน ${runs.length} งวด งบประมาณ ${budgets.length} รายการ`);
  }
})(window.ECEMS);
