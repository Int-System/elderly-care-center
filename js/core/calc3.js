/* ECEMS — สูตรคำนวณ Phase 3: จัดซื้อ/ราคา, ผู้จำหน่าย, โรงพยาบาล, เหตุฉุกเฉิน, คุณภาพ, การอนุมัติ + การแจ้งเตือนเพิ่ม */
(function (E) {
  'use strict';
  const C = E.calc;
  const S = () => E.store, F = () => E.fmt;
  const inIds = (ids, b) => !ids || ids.includes(b);
  const num = x => Number(x) || 0;
  const r2 = x => Math.round(x * 100) / 100;

  /* ---------- จัดซื้อ ---------- */
  C.lineAmount = l => r2(num(l.qty) * num(l.unitPrice));
  C.docTotals = (lines, vatPct, vatMode) => {
    const subtotal = r2((lines || []).reduce((s, l) => s + C.lineAmount(l), 0));
    const p = num(vatPct);
    if (vatMode === 'none' || !p) return { subtotal, vat: 0, total: subtotal };
    if (vatMode === 'included') { const vat = r2(subtotal * p / (100 + p)); return { subtotal: r2(subtotal - vat), vat, total: subtotal }; }
    const vat = r2(subtotal * p / 100);
    return { subtotal, vat, total: r2(subtotal + vat) };
  };
  const PO_LIVE = ['approved', 'ordered', 'partial', 'received', 'closed'];
  /* ประวัติราคาซื้อของสินค้า: จาก PO ที่อนุมัติแล้ว (ราคาก่อน VAT ต่อหน่วย) */
  C.priceHistory = (itemId, opts = {}) => {
    const out = [];
    S().all('purchase_orders').forEach(po => {
      if (!PO_LIVE.includes(po.status) || po.id === opts.excludePoId) return;
      (po.lines || []).forEach(l => { if (l.itemId === itemId && num(l.unitPrice) > 0) out.push({ date: po.orderDate, price: num(l.unitPrice), qty: num(l.qty), supplierId: po.supplierId, poId: po.id, poCode: po.code, branchId: po.branchId }); });
    });
    return out.sort((a, b) => b.date.localeCompare(a.date));
  };
  C.lastPrice = (itemId, opts) => {
    const h = C.priceHistory(itemId, opts)[0];
    if (h) return h;
    const it = S().get('inventory_items', itemId);
    return it && num(it.unitCost) > 0 ? { date: '', price: num(it.unitCost), supplierId: it.supplierId || '', poCode: 'ราคามาตรฐานในทะเบียนสินค้า' } : null;
  };
  /* ตรวจราคาเทียบครั้งก่อน: เตือนเมื่อแพงกว่าเกินเกณฑ์ (%) */
  C.priceCheck = (itemId, unitPrice, opts) => {
    if (!itemId || !(num(unitPrice) > 0)) return null;
    const last = C.lastPrice(itemId, opts);
    if (!last) return null;
    const diffPct = (num(unitPrice) - last.price) / last.price * 100;
    return { last, diffPct, warn: diffPct > num(S().settings().priceAlertPct) };
  };
  C.received = (po, idx) => (po.receipts || []).reduce((s, r) => s + (r.lines || []).filter(x => x.idx === idx).reduce((a, x) => a + num(x.qty), 0), 0);
  C.outstanding = po => (po.lines || []).map((l, idx) => ({ idx, line: l, ordered: num(l.qty), received: C.received(po, idx), remain: Math.max(0, r2(num(l.qty) - C.received(po, idx))) }));
  C.poReceivedValue = po => r2(C.outstanding(po).reduce((s, x) => s + x.received * num(x.line.unitPrice), 0));
  C.poLate = po => ['approved', 'ordered', 'partial'].includes(po.status) && po.expectedDate && po.expectedDate < F().addDays(F().today(), -num(S().settings().poLateDays));
  C.supplierStats = supplierId => {
    const pos = S().all('purchase_orders').filter(p => p.supplierId === supplierId && PO_LIVE.includes(p.status));
    const recv = pos.filter(p => (p.receipts || []).length);
    const onTime = recv.filter(p => !p.expectedDate || (p.receipts[0] && p.receipts[0].date <= p.expectedDate)).length;
    return {
      poCount: pos.length, total: r2(pos.reduce((s, p) => s + num(p.total), 0)), received: r2(pos.reduce((s, p) => s + C.poReceivedValue(p), 0)),
      lastDate: pos.map(p => p.orderDate).sort().pop() || '', onTimePct: recv.length ? onTime / recv.length * 100 : null, items: new Set(pos.flatMap(p => (p.lines || []).map(l => l.itemId).filter(Boolean))).size
    };
  };
  C.purchaseStats = (ids, from, to) => {
    const inP = d => d >= from && d <= to;
    const prs = S().all('purchase_requests').filter(p => inIds(ids, p.branchId));
    const pos = S().all('purchase_orders').filter(p => inIds(ids, p.branchId));
    return {
      prPending: prs.filter(p => p.status === 'pending').length, prApproved: prs.filter(p => p.status === 'approved').length,
      poOpen: pos.filter(p => ['approved', 'ordered', 'partial'].includes(p.status)).length, poPending: pos.filter(p => p.status === 'pending').length,
      poLate: pos.filter(C.poLate).length,
      spend: r2(pos.filter(p => PO_LIVE.includes(p.status) && inP(p.orderDate)).reduce((s, p) => s + num(p.total), 0)),
      received: r2(pos.reduce((s, p) => s + (p.receipts || []).filter(r => inP(r.date)).reduce((a, r) => a + num(r.amount), 0), 0))
    };
  };
  /* หมวดค่าใช้จ่ายจากประเภทสินค้า (ใช้ตอนรับสินค้าตาม PO) */
  C.expenseCatOf = invCategory => ({ 'อาหารและวัตถุดิบ': 'ค่าอาหาร', 'ยา': 'ค่ายาและเวชภัณฑ์', 'เวชภัณฑ์': 'ค่ายาและเวชภัณฑ์', 'อุปกรณ์ทำความสะอาด': 'ค่าทำความสะอาด' }[invCategory] || 'ค่าใช้จ่ายอื่น ๆ');

  /* ---------- การอนุมัติ ----------
   * สัญญา/ปรับราคา: เฉพาะสำนักงานใหญ่
   * เอกสารอื่น: Super Admin ทุกวงเงิน · สำนักงานใหญ่/ผู้จัดการสาขา (เฉพาะสาขาตน) ภายในวงเงินอนุมัติของบัญชี
   * ผู้ขอไม่อนุมัติเอกสารของตนเอง (ยกเว้น Super Admin) */
  C.approverRule = a => {
    if (['contract', 'contract_price_change'].includes(a.docType)) return 'สำนักงานใหญ่';
    const mgrMax = Math.max(0, ...S().all('users').filter(u => u.role === 'branch_manager' && u.status !== 'disabled').map(u => num(u.approvalLimit)));
    return num(a.amount) <= mgrMax ? `ผู้จัดการสาขา (วงเงิน ≤ ${F().money(mgrMax)}) หรือสำนักงานใหญ่` : 'สำนักงานใหญ่ (เกินวงเงินผู้จัดการสาขา)';
  };
  C.canDecide = (a, user) => {
    const u = user || E.auth.user();
    if (!u || !a || a.status !== 'pending') return { ok: false, why: 'ไม่ได้อยู่ในสถานะรออนุมัติ' };
    if (u.role === 'super_admin') return { ok: true };
    if (a.requestedById && a.requestedById === u.id) return { ok: false, why: 'ผู้ขออนุมัติเอกสารของตนเองไม่ได้' };
    if (['contract', 'contract_price_change'].includes(a.docType)) return u.role === 'head_office' ? { ok: true } : { ok: false, why: 'เฉพาะสำนักงานใหญ่' };
    if (!['head_office', 'branch_manager'].includes(u.role)) return { ok: false, why: 'บทบาทนี้ไม่มีสิทธิ์อนุมัติ' };
    if (u.role === 'branch_manager' && a.branchId !== u.branchId) return { ok: false, why: 'อนุมัติได้เฉพาะเอกสารของสาขาตน' };
    if (num(a.amount) > num(u.approvalLimit)) return { ok: false, why: `เกินวงเงินอนุมัติของคุณ (${F().money(u.approvalLimit)} บาท)` };
    return { ok: true };
  };
  C.myApprovals = () => S().all('approvals').filter(a => a.status === 'pending' && C.canDecide(a).ok);

  /* ---------- โรงพยาบาล ---------- */
  const ROLE_ORDER = { primary: 0, backup: 1, other: 2 };
  C.branchHospitals = branchId => S().all('branch_hospitals').filter(l => l.branchId === branchId)
    .map(l => ({ link: l, hospital: S().get('hospitals', l.hospitalId) })).filter(x => x.hospital && x.hospital.status !== 'inactive')
    .sort((a, b) => (ROLE_ORDER[a.link.role] - ROLE_ORDER[b.link.role]) || (num(a.link.distanceKm) - num(b.link.distanceKm)));
  C.primaryHospital = branchId => (C.branchHospitals(branchId).find(x => x.link.role === 'primary') || {}).hospital || null;
  /* รพ. ที่แนะนำสำหรับผู้สูงอายุ/งาน: Home Care ใช้ รพ. ของสถานที่ลูกค้าก่อน */
  C.suggestHospitals = (branchId, locationId) => {
    const out = [];
    const loc = locationId && S().get('service_locations', locationId);
    if (loc && loc.hospitalId) { const h = S().get('hospitals', loc.hospitalId); if (h) out.push({ hospital: h, link: { role: 'location', distanceKm: loc.hospitalDistanceKm || '', travelMin: '' } }); }
    C.branchHospitals(branchId).forEach(x => { if (!out.some(o => o.hospital.id === x.hospital.id)) out.push(x); });
    return out;
  };

  /* ---------- เหตุฉุกเฉิน ---------- */
  C.emergencyStats = (ids, from, to) => {
    const es = S().all('emergencies').filter(e => inIds(ids, e.branchId) && e.date >= from && e.date <= to);
    const byType = {}; es.forEach(e => { byType[e.type] = (byType[e.type] || 0) + 1; });
    const ref = es.filter(e => e.hospitalId && e.referredAt);
    const resp = ref.map(e => (new Date(e.referredAt) - new Date(e.at)) / 60000).filter(x => x >= 0);
    return { total: es.length, open: S().all('emergencies').filter(e => inIds(ids, e.branchId) && e.status !== 'closed').length, referred: ref.length, byType, homecare: es.filter(e => e.visitId).length, avgReferMin: resp.length ? resp.reduce((s, x) => s + x, 0) / resp.length : null, critical: es.filter(e => ['high', 'critical'].includes(e.severity)).length };
  };

  /* ---------- คุณภาพ ---------- */
  C.checkScore = chk => {
    const rs = (chk.results || []).filter(r => r.result !== 'na');
    if (!rs.length) return null;
    const w = rs.reduce((s, r) => s + (num(r.weight) || 1), 0);
    return rs.reduce((s, r) => s + (r.result === 'pass' ? (num(r.weight) || 1) : 0), 0) / w * 100;
  };
  C.qualityMatrix = (ids, from, to) => {
    const out = {};
    S().all('quality_checks').filter(c => inIds(ids, c.branchId) && c.date >= from && c.date <= to).forEach(c => {
      const k = c.branchId + '|' + c.category; const sc = num(c.score);
      (out[k] = out[k] || { n: 0, sum: 0, last: null }); out[k].n++; out[k].sum += sc; if (!out[k].last || c.date > out[k].last.date) out[k].last = c;
    });
    Object.values(out).forEach(x => { x.avg = x.sum / x.n; });
    return out;
  };
  C.issueOverdue = c => ['open', 'in_progress'].includes(c.status) && c.dueDate && c.dueDate < F().today();
  C.issueStats = ids => {
    const cs = S().all('complaints').filter(c => inIds(ids, c.branchId));
    return { open: cs.filter(c => ['open', 'in_progress'].includes(c.status)).length, resolved: cs.filter(c => c.status === 'resolved').length, overdue: cs.filter(C.issueOverdue).length, complaints30: cs.filter(c => c.type === 'complaint' && c.date >= F().addDays(F().today(), -30)).length };
  };

  /* ---------- การแจ้งเตือนเพิ่ม ---------- */
  const base = C.alerts;
  C.alerts = ids => {
    const out = base(ids);
    const set = S().settings(), today = F().today();
    if (E.auth.user()) {
      const mine = C.myApprovals().filter(a => inIds(ids, a.branchId));
      if (mine.length) out.unshift({ level: 'warn', title: `เอกสารรออนุมัติของคุณ ${mine.length} รายการ`, detail: mine.slice(0, 3).map(a => a.title).join(' · '), link: '#/documents/inbox' });
      const allPending = S().all('approvals').filter(a => a.status === 'pending' && inIds(ids, a.branchId)).length - mine.length;
      if (allPending > 0 && E.auth.isHQ()) out.push({ level: 'info', title: `เอกสารรออนุมัติโดยผู้อื่น ${allPending} รายการ`, detail: 'ตามวงเงินและสาขาที่รับผิดชอบ', link: '#/documents/all' });
    }
    const late = S().all('purchase_orders').filter(p => inIds(ids, p.branchId) && C.poLate(p));
    if (late.length) out.push({ level: 'warn', title: `ใบสั่งซื้อเลยกำหนดรับสินค้า ${late.length} ใบ`, detail: late.slice(0, 3).map(p => `${p.code} (${F().date(p.expectedDate)})`).join(', '), link: '#/purchasing/po' });
    const prApproved = S().all('purchase_requests').filter(p => inIds(ids, p.branchId) && p.status === 'approved');
    if (prApproved.length) out.push({ level: 'info', title: `ใบขอซื้ออนุมัติแล้ว รอออก PO ${prApproved.length} ใบ`, detail: prApproved.slice(0, 3).map(p => p.code).join(', '), link: '#/purchasing/pr' });
    const em = S().all('emergencies').filter(e => inIds(ids, e.branchId) && e.status !== 'closed');
    if (em.length) out.unshift({ level: 'danger', title: `เหตุฉุกเฉินที่ยังไม่ปิด ${em.length} เหตุ`, detail: em.slice(0, 3).map(e => `${e.code} ${e.type}`).join(', '), link: '#/emergency/list' });
    const od = S().all('complaints').filter(c => inIds(ids, c.branchId) && C.issueOverdue(c));
    if (od.length) out.push({ level: 'warn', title: `ข้อร้องเรียน/ปัญหาเลยกำหนดแก้ไข ${od.length} เรื่อง`, detail: od.slice(0, 3).map(c => `${c.code} ${c.title}`).join(', '), link: '#/quality/issues' });
    const lowQ = S().all('quality_checks').filter(c => inIds(ids, c.branchId) && c.date >= F().addDays(today, -30) && num(c.score) < num(set.qualityPassPct));
    if (lowQ.length) out.push({ level: 'warn', title: `ผลตรวจคุณภาพต่ำกว่าเกณฑ์ ${lowQ.length} ครั้ง (30 วัน)`, detail: `เกณฑ์ผ่าน ${set.qualityPassPct}%`, link: '#/quality/checks' });
    S().all('branches').filter(b => b.status === 'active' && inIds(ids, b.id) && !C.primaryHospital(b.id))
      .forEach(b => out.push({ level: 'warn', title: `ยังไม่กำหนดโรงพยาบาลหลัก: ${b.name}`, detail: 'กำหนดได้ที่เมนูโรงพยาบาล', link: '#/hospitals/network' }));
    return out;
  };
})(window.ECEMS);
