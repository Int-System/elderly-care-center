/* ECEMS — Business logic Phase 3: อนุมัติกลาง, ใบขอซื้อ/ใบสั่งซื้อ/รับสินค้า, โรงพยาบาล, เหตุฉุกเฉิน, คุณภาพ, เอกสาร */
(function (E) {
  'use strict';
  const S = () => E.store, F = () => E.fmt, C = () => E.calc;
  const V = E.svc;
  const fail = (msg, fields) => { const e = new Error(msg); if (fields) e.fields = fields; throw e; };
  const num = x => Number(x) || 0;
  const r2 = x => Math.round(x * 100) / 100;
  const who = () => E.auth.user() || { id: '', displayName: 'ระบบ (ข้อมูลตัวอย่าง)', role: 'system' };
  const nowIso = () => new Date().toISOString();
  const hist = (rec, action, note) => (rec.history || []).concat([{ at: nowIso(), by: who().displayName, action, note: note || '' }]);
  const supName = id => (S().get('suppliers', id) || {}).name || '';

  /* ================= การอนุมัติกลาง ================= */
  V.submitApproval = ({ docType, docId, branchId, title, amount }) => {
    S().all('approvals').filter(a => a.docId === docId && a.status === 'pending' && !a.historyId).forEach(a => S().update('approvals', a.id, { status: 'cancelled', comment: 'ส่งขออนุมัติใหม่' }, { audit: false }));
    const u = who();
    return S().insert('approvals', { docType, docId, branchId, title, amount: num(amount), status: 'pending', requestedBy: u.displayName, requestedById: u.id, requestedAt: nowIso() },
      { summary: 'ส่งขออนุมัติ: ' + title });
  };
  const closeApprovals = (docId, status, comment) => S().all('approvals').filter(a => a.docId === docId && a.status === 'pending' && !a.historyId)
    .forEach(a => S().update('approvals', a.id, { status, decidedBy: who().displayName, decidedAt: nowIso(), comment: comment || '' }, { audit: false }));
  const HANDLERS = V.HANDLERS = {};
  /* อนุมัติ/ไม่อนุมัติ — ตรวจสิทธิ์ตามวงเงิน แล้วส่งต่อให้ตัวจัดการของเอกสารแต่ละประเภท */
  V.decideApproval = (approvalId, approve, comment) => {
    const a = S().get('approvals', approvalId);
    if (!a) fail('ไม่พบคำขออนุมัติ');
    const chk = C().canDecide(a);
    if (!chk.ok) fail(chk.why);
    if (!approve && !String(comment || '').trim()) fail('กรุณาระบุเหตุผลที่ไม่อนุมัติ');
    if (a.docType === 'contract') return V.decideContract(a.docId, approve, comment);
    if (a.docType === 'contract_price_change') return V.decidePriceChange(a.historyId, approve, comment);
    const h = HANDLERS[a.docType];
    if (!h) fail('ไม่รองรับเอกสารประเภทนี้');
    h(a, approve, comment);
    S().update('approvals', a.id, { status: approve ? 'approved' : 'rejected', decidedBy: who().displayName, decidedById: who().id, decidedAt: nowIso(), comment: comment || '' },
      { action: approve ? 'approve' : 'reject', summary: `${approve ? 'อนุมัติ' : 'ไม่อนุมัติ'}: ${a.title}${comment ? ' — ' + comment : ''}` });
  };

  /* ================= ใบขอซื้อ (PR) ================= */
  const cleanLines = lines => (lines || []).map(l => {
    const it = l.itemId && S().get('inventory_items', l.itemId);
    return { itemId: l.itemId || '', description: it ? it.name : String(l.description || '').trim(), unit: it ? it.unit : (l.unit || ''), qty: num(l.qty), unitPrice: num(l.unitPrice), expenseCategory: it ? C().expenseCatOf(it.category) : (l.expenseCategory || 'ค่าใช้จ่ายอื่น ๆ'), note: l.note || '' };
  }).filter(l => l.itemId || l.description);
  const lineErrors = lines => {
    if (!lines.length) return 'ต้องมีรายการอย่างน้อย 1 รายการ';
    const bad = lines.findIndex(l => !(l.qty > 0) || l.unitPrice < 0);
    if (bad >= 0) return `รายการที่ ${bad + 1}: จำนวนต้องมากกว่า 0 และราคาต้องไม่ติดลบ`;
    const ids = lines.filter(l => l.itemId).map(l => l.itemId);
    if (new Set(ids).size !== ids.length) return 'มีสินค้าซ้ำกันในเอกสาร — รวมเป็นบรรทัดเดียว';
    return '';
  };
  V.savePR = (vals, existing) => {
    if (existing && !['draft', 'rejected'].includes(existing.status)) fail('แก้ไขได้เฉพาะใบขอซื้อสถานะร่างหรือไม่อนุมัติ');
    const lines = cleanLines(vals.lines);
    const e = {};
    if (!vals.branchId) e.branchId = 'กรุณาเลือกสาขา';
    if (!F().isValidDate(vals.date)) e.date = 'วันที่ไม่ถูกต้อง';
    if (vals.neededDate && vals.neededDate < vals.date) e.neededDate = 'วันที่ต้องการต้องไม่ก่อนวันที่ขอ';
    if (!String(vals.reason || '').trim()) e.reason = 'กรุณาระบุเหตุผลการขอซื้อ';
    const le = lineErrors(lines); if (le) e.lines = le;
    if (Object.keys(e).length) fail(Object.values(e)[0], e);
    const total = C().docTotals(lines, 0, 'none').subtotal;
    const data = { branchId: vals.branchId, date: vals.date, neededDate: vals.neededDate || '', supplierId: vals.supplierId || '', reason: vals.reason.trim(), lines, total, note: vals.note || '', attachments: vals.attachments || [] };
    if (existing) return S().update('purchase_requests', existing.id, Object.assign(data, { status: 'draft', history: hist(existing, 'แก้ไข') }), { summary: `แก้ไขใบขอซื้อ ${existing.code}` });
    const u = who();
    return S().insert('purchase_requests', Object.assign(data, { status: 'draft', requestedBy: u.displayName, requestedById: u.id, history: [{ at: nowIso(), by: u.displayName, action: 'สร้าง', note: '' }] }), { summary: `สร้างใบขอซื้อ ${F().money(total)} บาท` });
  };
  V.submitPR = id => {
    const pr = S().get('purchase_requests', id);
    if (!pr || !['draft', 'rejected'].includes(pr.status)) fail('ส่งขออนุมัติได้เฉพาะใบขอซื้อสถานะร่าง');
    S().update('purchase_requests', id, { status: 'pending', submittedAt: nowIso(), history: hist(pr, 'ส่งขออนุมัติ') }, { summary: `ส่งใบขอซื้อ ${pr.code} ขออนุมัติ` });
    return V.submitApproval({ docType: 'purchase_request', docId: id, branchId: pr.branchId, title: `ใบขอซื้อ ${pr.code} — ${pr.reason.slice(0, 40)} (${F().money(pr.total)} บาท)`, amount: pr.total });
  };
  HANDLERS.purchase_request = (a, approve, comment) => {
    const pr = S().get('purchase_requests', a.docId);
    if (!pr || pr.status !== 'pending') fail('ใบขอซื้อนี้ไม่ได้รออนุมัติ');
    S().update('purchase_requests', pr.id, { status: approve ? 'approved' : 'rejected', approvedBy: approve ? who().displayName : '', approvedAt: approve ? nowIso() : '', decisionNote: comment || '', history: hist(pr, approve ? 'อนุมัติ' : 'ไม่อนุมัติ', comment) }, { audit: false });
  };
  V.cancelPR = (id, reason) => {
    const pr = S().get('purchase_requests', id);
    if (!pr || !['draft', 'pending', 'approved', 'rejected'].includes(pr.status)) fail('ยกเลิกใบขอซื้อนี้ไม่ได้ (ออก PO แล้ว)');
    if (!String(reason || '').trim()) fail('กรุณาระบุเหตุผล');
    closeApprovals(id, 'cancelled', 'ยกเลิกเอกสาร');
    return S().update('purchase_requests', id, { status: 'cancelled', cancelReason: reason, history: hist(pr, 'ยกเลิก', reason) }, { action: 'cancel', summary: `ยกเลิกใบขอซื้อ ${pr.code}: ${reason}` });
  };

  /* ================= ใบสั่งซื้อ (PO) ================= */
  const poData = (vals, lines) => {
    const set = S().settings();
    const vatMode = vals.vatMode || 'exclusive';
    const t = C().docTotals(lines, set.vatPct, vatMode);
    return { branchId: vals.branchId, supplierId: vals.supplierId, orderDate: vals.orderDate, expectedDate: vals.expectedDate || '', paymentTerms: vals.paymentTerms || (S().get('suppliers', vals.supplierId) || {}).paymentTerms || '', deliveryAddress: vals.deliveryAddress || '', vatMode, vatPct: vatMode === 'none' ? 0 : set.vatPct, lines, subtotal: t.subtotal, vat: t.vat, total: t.total, note: vals.note || '', attachments: vals.attachments || [] };
  };
  const poErrors = (vals, lines) => {
    const e = {};
    if (!vals.branchId) e.branchId = 'กรุณาเลือกสาขา';
    if (!vals.supplierId) e.supplierId = 'กรุณาเลือกผู้จำหน่าย';
    else { const s = S().get('suppliers', vals.supplierId); if (!s || s.status === 'inactive') e.supplierId = 'ผู้จำหน่ายนี้ปิดใช้งาน'; }
    if (!F().isValidDate(vals.orderDate)) e.orderDate = 'วันที่ไม่ถูกต้อง';
    if (vals.expectedDate && vals.expectedDate < vals.orderDate) e.expectedDate = 'วันรับสินค้าต้องไม่ก่อนวันสั่งซื้อ';
    const le = lineErrors(lines); if (le) e.lines = le;
    return e;
  };
  /* สร้าง PO จาก PR ที่อนุมัติแล้ว (สาขาเดียวกัน) — ยอดไม่เกิน PR + เกณฑ์ % ถือว่าอนุมัติแล้ว ถ้าเกินต้องอนุมัติใหม่ */
  V.createPOFromPRs = (prIds, vals) => {
    const prs = prIds.map(id => S().get('purchase_requests', id)).filter(Boolean);
    if (!prs.length) fail('กรุณาเลือกใบขอซื้อ');
    if (prs.some(p => p.status !== 'approved')) fail('ออก PO ได้เฉพาะใบขอซื้อที่อนุมัติแล้ว');
    if (new Set(prs.map(p => p.branchId)).size > 1) fail('รวม PR ได้เฉพาะสาขาเดียวกัน');
    const lines = cleanLines(vals.lines);
    const v = Object.assign({}, vals, { branchId: prs[0].branchId });
    const e = poErrors(v, lines);
    if (Object.keys(e).length) fail(Object.values(e)[0], e);
    const data = poData(v, lines);
    const prTotal = prs.reduce((s, p) => s + num(p.total), 0);
    const limit = prTotal * (1 + num(S().settings().poTolerancePct) / 100);
    const over = data.subtotal > limit + 0.005;
    const u = who();
    const po = S().insert('purchase_orders', Object.assign(data, {
      prIds: prs.map(p => p.id), status: over ? 'pending' : 'approved', createdById: u.id, receipts: [],
      approvedBy: over ? '' : `ตามใบขอซื้อที่อนุมัติแล้ว (${prs.map(p => p.code).join(', ')})`, approvedAt: over ? '' : nowIso(),
      history: [{ at: nowIso(), by: u.displayName, action: 'สร้างจากใบขอซื้อ', note: prs.map(p => p.code).join(', ') + (over ? ` — ยอดเกินใบขอซื้อ (${F().money(prTotal)}) ต้องอนุมัติใหม่` : '') }]
    }), { summary: `สร้างใบสั่งซื้อจาก ${prs.map(p => p.code).join(', ')} ${F().money(data.total)} บาท` });
    prs.forEach(p => S().update('purchase_requests', p.id, { status: 'ordered', poId: po.id, history: hist(p, 'ออกใบสั่งซื้อ', po.code) }, { audit: false }));
    if (over) V.submitApproval({ docType: 'purchase_order', docId: po.id, branchId: po.branchId, title: `ใบสั่งซื้อ ${po.code} ${supName(po.supplierId)} (${F().money(po.total)} บาท — เกินใบขอซื้อ)`, amount: po.total });
    return po;
  };
  V.savePO = (vals, existing) => {
    if (existing && !['draft', 'rejected'].includes(existing.status)) fail('แก้ไขได้เฉพาะใบสั่งซื้อสถานะร่างหรือไม่อนุมัติ');
    const lines = cleanLines(vals.lines);
    const e = poErrors(vals, lines);
    if (Object.keys(e).length) fail(Object.values(e)[0], e);
    const data = poData(vals, lines);
    if (existing) return S().update('purchase_orders', existing.id, Object.assign(data, { status: 'draft', history: hist(existing, 'แก้ไข') }), { summary: `แก้ไขใบสั่งซื้อ ${existing.code}` });
    const u = who();
    return S().insert('purchase_orders', Object.assign(data, { prIds: [], status: 'draft', createdById: u.id, receipts: [], history: [{ at: nowIso(), by: u.displayName, action: 'สร้าง', note: 'สั่งซื้อตรง (ไม่มีใบขอซื้อ)' }] }),
      { summary: `สร้างใบสั่งซื้อ ${supName(vals.supplierId)} ${F().money(data.total)} บาท` });
  };
  V.submitPO = id => {
    const po = S().get('purchase_orders', id);
    if (!po || !['draft', 'rejected'].includes(po.status)) fail('ส่งขออนุมัติได้เฉพาะใบสั่งซื้อสถานะร่าง');
    S().update('purchase_orders', id, { status: 'pending', history: hist(po, 'ส่งขออนุมัติ') }, { summary: `ส่งใบสั่งซื้อ ${po.code} ขออนุมัติ` });
    return V.submitApproval({ docType: 'purchase_order', docId: id, branchId: po.branchId, title: `ใบสั่งซื้อ ${po.code} ${supName(po.supplierId)} (${F().money(po.total)} บาท)`, amount: po.total });
  };
  HANDLERS.purchase_order = (a, approve, comment) => {
    const po = S().get('purchase_orders', a.docId);
    if (!po || po.status !== 'pending') fail('ใบสั่งซื้อนี้ไม่ได้รออนุมัติ');
    S().update('purchase_orders', po.id, { status: approve ? 'approved' : 'rejected', approvedBy: approve ? who().displayName : '', approvedAt: approve ? nowIso() : '', decisionNote: comment || '', history: hist(po, approve ? 'อนุมัติ' : 'ไม่อนุมัติ', comment) }, { audit: false });
  };
  V.markOrdered = (id, note) => {
    const po = S().get('purchase_orders', id);
    if (!po || po.status !== 'approved') fail('ส่งให้ผู้จำหน่ายได้เฉพาะใบสั่งซื้อที่อนุมัติแล้ว');
    return S().update('purchase_orders', id, { status: 'ordered', orderedAt: nowIso(), history: hist(po, 'ส่งใบสั่งซื้อให้ผู้จำหน่าย', note) }, { summary: `ส่งใบสั่งซื้อ ${po.code} ให้ ${supName(po.supplierId)}` });
  };
  /* รับสินค้า (เต็ม/บางส่วน): เพิ่มสต็อก (IN) + ลงค่าใช้จ่ายตามหมวด อัตโนมัติ */
  V.receivePO = (id, { date, lines, invoiceNo, note }) => {
    const po = S().get('purchase_orders', id);
    if (!po || !['approved', 'ordered', 'partial'].includes(po.status)) fail('รับสินค้าได้เฉพาะใบสั่งซื้อที่อนุมัติ/สั่งซื้อแล้ว');
    if (!F().isValidDate(date)) fail('วันที่รับไม่ถูกต้อง');
    if (date < po.orderDate) fail('วันที่รับต้องไม่ก่อนวันสั่งซื้อ');
    const out = C().outstanding(po);
    const recv = (lines || []).map(x => Object.assign({}, x, { qty: num(x.qty) })).filter(x => x.qty > 0);
    if (!recv.length) fail('กรุณาระบุจำนวนที่รับอย่างน้อย 1 รายการ');
    recv.forEach(x => {
      const o = out[x.idx];
      if (!o) fail('รายการไม่ถูกต้อง');
      if (x.qty > o.remain + 1e-9) fail(`${o.line.description}: รับได้ไม่เกินยอดค้างรับ ${o.remain}`);
      if (x.expiryDate && !F().isValidDate(x.expiryDate)) fail(`${o.line.description}: วันหมดอายุไม่ถูกต้อง`);
    });
    const no = `${po.code}-R${(po.receipts || []).length + 1}`;
    const vatFactor = po.vatMode === 'exclusive' ? 1 + num(po.vatPct) / 100 : 1;
    const movementIds = [], byCat = {};
    recv.forEach(x => {
      const l = po.lines[x.idx];
      const unitNet = po.vatMode === 'included' ? num(l.unitPrice) / (1 + num(po.vatPct) / 100) : num(l.unitPrice);
      if (l.itemId) {
        const m = V.receiveStock({ itemId: l.itemId, branchId: po.branchId, qty: x.qty, lot: x.lot, expiryDate: x.expiryDate, unitCost: r2(unitNet), date, note: `รับตาม ${po.code}`, refType: 'purchase_order', refId: po.id });
        movementIds.push(m.id);
      }
      byCat[l.expenseCategory] = (byCat[l.expenseCategory] || 0) + x.qty * num(l.unitPrice) * vatFactor;
    });
    const expenseIds = Object.entries(byCat).map(([cat, amt]) => {
      const ex = V.autoExpense({ date, branchId: po.branchId, businessLine: 'residential', category: cat, description: `รับสินค้าตาม ${po.code} (${no})`, amount: r2(amt), vendor: supName(po.supplierId), supplierId: po.supplierId, refType: 'purchase_order', refId: po.id, docNo: invoiceNo || '' });
      return ex && ex.id;
    }).filter(Boolean);
    const amount = r2(Object.values(byCat).reduce((s, x) => s + x, 0));
    const receipts = (po.receipts || []).concat([{ no, date, invoiceNo: invoiceNo || '', note: note || '', by: who().displayName, lines: recv.map(x => ({ idx: x.idx, qty: x.qty, lot: x.lot || '', expiryDate: x.expiryDate || '' })), amount, movementIds, expenseIds }]);
    const after = Object.assign({}, po, { receipts });
    const full = C().outstanding(after).every(o => o.remain <= 1e-9);
    return S().update('purchase_orders', po.id, { receipts, status: full ? 'received' : 'partial', receivedDate: date, history: hist(po, full ? 'รับสินค้าครบ' : 'รับสินค้าบางส่วน', `${no} ${F().money(amount)} บาท`) },
      { summary: `รับสินค้าตาม ${po.code} (${no}) ${F().money(amount)} บาท — เพิ่มสต็อกและลงค่าใช้จ่ายแล้ว` });
  };
  V.closePO = (id, reason) => {
    const po = S().get('purchase_orders', id);
    if (!po || po.status !== 'partial') fail('ปิดได้เฉพาะใบสั่งซื้อที่รับสินค้าบางส่วน');
    if (!String(reason || '').trim()) fail('กรุณาระบุเหตุผล');
    return S().update('purchase_orders', id, { status: 'closed', closeReason: reason, history: hist(po, 'ปิด PO (ไม่รับส่วนที่เหลือ)', reason) }, { summary: `ปิดใบสั่งซื้อ ${po.code}: ${reason}` });
  };
  V.cancelPO = (id, reason) => {
    const po = S().get('purchase_orders', id);
    if (!po || !['draft', 'pending', 'approved', 'ordered', 'rejected'].includes(po.status)) fail('ยกเลิกไม่ได้: ใบสั่งซื้อนี้มีการรับสินค้าแล้ว (ใช้ "ปิด PO" แทน)');
    if ((po.receipts || []).length) fail('ยกเลิกไม่ได้: มีการรับสินค้าแล้ว');
    if (!String(reason || '').trim()) fail('กรุณาระบุเหตุผล');
    closeApprovals(id, 'cancelled', 'ยกเลิกเอกสาร');
    (po.prIds || []).forEach(pid => { const pr = S().get('purchase_requests', pid); if (pr && pr.status === 'ordered') S().update('purchase_requests', pid, { status: 'approved', poId: '', history: hist(pr, 'ใบสั่งซื้อถูกยกเลิก — กลับเป็นรอออก PO', po.code) }, { audit: false }); });
    return S().update('purchase_orders', id, { status: 'cancelled', cancelReason: reason, history: hist(po, 'ยกเลิก', reason) }, { action: 'cancel', summary: `ยกเลิกใบสั่งซื้อ ${po.code}: ${reason}` });
  };
  /* ร่างใบขอซื้อจากสินค้าใกล้หมด: สั่งให้ถึง 2 เท่าของขั้นต่ำ */
  V.lowStockLines = branchId => C().lowStock([branchId]).map(x => {
    const it = x.item, need = Math.max(1, Math.ceil(num(it.minQty) * 2 - x.qty));
    const last = C().lastPrice(it.id);
    return { itemId: it.id, qty: need, unitPrice: last ? last.price : num(it.unitCost), supplierId: it.supplierId || '' };
  });

  /* ================= ผู้จำหน่าย ================= */
  V.supplierErrors = (v, existing) => {
    const e = {};
    if (v.phone && !F().validPhone(v.phone)) e.phone = 'รูปแบบเบอร์โทรไม่ถูกต้อง';
    if (v.taxId && !/^\d{13}$/.test(String(v.taxId).replace(/\D/g, ''))) e.taxId = 'เลขประจำตัวผู้เสียภาษีต้องมี 13 หลัก';
    const dup = S().first('suppliers', s => s.id !== (existing && existing.id) && s.name.trim() === String(v.name || '').trim());
    if (dup) e.name = `ชื่อซ้ำกับ ${dup.code}`;
    return e;
  };

  /* ================= โรงพยาบาล ================= */
  V.linkHospital = (branchId, hospitalId, { role, distanceKm, travelMin, note }, existing) => {
    if (!branchId || !hospitalId) fail('กรุณาเลือกสาขาและโรงพยาบาล');
    const dup = S().first('branch_hospitals', l => l.branchId === branchId && l.hospitalId === hospitalId && l.id !== (existing && existing.id));
    if (dup) fail('โรงพยาบาลนี้อยู่ในเครือข่ายของสาขาแล้ว');
    if (num(distanceKm) < 0 || num(travelMin) < 0) fail('ระยะทาง/เวลาต้องไม่ติดลบ');
    if (role === 'primary') S().all('branch_hospitals').filter(l => l.branchId === branchId && l.role === 'primary' && l.id !== (existing && existing.id))
      .forEach(l => S().update('branch_hospitals', l.id, { role: 'backup' }, { summary: 'เปลี่ยนเป็นโรงพยาบาลสำรอง (มีโรงพยาบาลหลักใหม่)' }));
    const data = { branchId, hospitalId, role: role || 'other', distanceKm: num(distanceKm), travelMin: num(travelMin), note: note || '' };
    const h = S().get('hospitals', hospitalId), b = S().get('branches', branchId);
    return existing ? S().update('branch_hospitals', existing.id, data, { summary: `แก้ไขเครือข่าย รพ. ${h.name} — ${b.name}` })
      : S().insert('branch_hospitals', data, { summary: `เพิ่ม ${h.name} เป็น${F().statusText('linkRole', data.role)}ของ ${b.name}` });
  };

  /* ================= เหตุฉุกเฉิน ================= */
  V.saveEmergency = (vals, existing) => {
    const e = {};
    if (!vals.branchId) e.branchId = 'กรุณาเลือกสาขา';
    if (!vals.at || isNaN(new Date(vals.at))) e.at = 'วันเวลาเกิดเหตุไม่ถูกต้อง';
    else if (new Date(vals.at) > new Date(Date.now() + 5 * 60000)) e.at = 'วันเวลาเกิดเหตุต้องไม่เป็นอนาคต';
    if (!vals.type) e.type = 'กรุณาเลือกประเภทเหตุ';
    if (!String(vals.description || '').trim()) e.description = 'กรุณาระบุรายละเอียด';
    if (vals.referredAt && vals.at && new Date(vals.referredAt) < new Date(vals.at)) e.referredAt = 'เวลาส่งต่อต้องหลังเวลาเกิดเหตุ';
    if ((vals.referredAt || vals.status === 'referred') && !vals.hospitalId) e.hospitalId = 'ระบุโรงพยาบาลที่ส่งต่อ';
    if (Object.keys(e).length) fail(Object.values(e)[0], e);
    const v = Object.assign({}, vals, { date: String(vals.at).slice(0, 10) });
    if (v.visitId) { const vis = S().get('homecare_visits', v.visitId); if (vis) { v.patientId = vis.patientId; v.branchId = vis.branchId; v.locationId = vis.locationId; v.place = 'homecare'; } }
    if (v.hospitalId && v.referredAt && (!existing || existing.status === 'open')) v.status = 'referred';
    let rec;
    if (existing) {
      if (existing.status === 'closed') fail('เหตุนี้ปิดแล้ว แก้ไขไม่ได้');
      rec = S().update('emergencies', existing.id, Object.assign(v, { log: (existing.log || []).concat([{ at: nowIso(), by: who().displayName, text: 'แก้ไข/อัปเดตข้อมูล' }]) }), { summary: `อัปเดตเหตุฉุกเฉิน ${existing.code}` });
    } else {
      rec = S().insert('emergencies', Object.assign({ status: 'open', place: 'center', log: [{ at: nowIso(), by: who().displayName, text: 'บันทึกเหตุ' }], attachments: [] }, v, { reportedBy: who().displayName }),
        { summary: `บันทึกเหตุฉุกเฉิน: ${vals.type}` });
    }
    /* เชื่อมกับบันทึกการดูแล: เหตุที่มีผู้สูงอายุ → บันทึกเหตุการณ์ผิดปกติ/ส่งต่อ ปรากฏในประวัติผู้สูงอายุ */
    if (rec.patientId) {
      const at = new Date(rec.at), d = F().localISO(at);
      const syncRec = (type, key, extra) => {
        if (rec[key] && S().get('care_records', rec[key])) return;
        const r = S().insert('care_records', Object.assign({ patientId: rec.patientId, branchId: rec.branchId, type, date: d.slice(0, 10), time: d.slice(11, 16), at: d, refType: 'emergency', refId: rec.id, by: rec.reportedBy || who().displayName, staffId: rec.responsibleStaffId || '' }, extra), { audit: false });
        S().update('emergencies', rec.id, { [key]: r.id }, { audit: false, silent: true });
        rec[key] = r.id;
      };
      syncRec('incident', 'careRecordId', { title: `เหตุฉุกเฉิน ${rec.code}: ${rec.type}`, detail: rec.description, severity: rec.severity });
      if (rec.hospitalId && rec.referredAt) {
        const rd = F().localISO(new Date(rec.referredAt));
        if (!rec.referralRecordId) syncRec('referral', 'referralRecordId', { title: `ส่งต่อ ${(S().get('hospitals', rec.hospitalId) || {}).name}`, detail: `${rec.transport || ''} ${rec.code}`.trim(), hospital: (S().get('hospitals', rec.hospitalId) || {}).name, date: rd.slice(0, 10), time: rd.slice(11, 16), at: rd });
      }
    }
    return S().get('emergencies', rec.id);
  };
  /* สถานะรถรับส่งผู้ป่วยไปโรงพยาบาล: เรียกรถ → รถถึงศูนย์ → รับผู้ป่วยออก (รถญาติ: บันทึก "รับผู้ป่วยออก" ได้เลย)
     ไม่เปลี่ยนสถานะเตียง/ผู้สูงอายุ — เตียงคงไว้จนกว่าจะบันทึกจำหน่ายหรือกลับบ้าน (กันจองเตียงซ้อนระหว่างอยู่ รพ.) */
  V.FAMILY_CAR = 'รถญาติ';
  V.emergencyVehicle = (id, step) => {
    const em = S().get('emergencies', id);
    if (!em) fail('ไม่พบเหตุ');
    if (em.status === 'closed') fail('เหตุนี้ปิดแล้ว');
    const now = nowIso(), by = who().displayName, family = em.transport === V.FAMILY_CAR;
    let vh = Object.assign({}, em.vehicle || {}), text;
    const active = !!vh.calledAt && !vh.cancelledAt;
    if (vh.departedAt && step !== 'none') fail('บันทึกรับผู้ป่วยออกไปแล้ว');
    if (step === 'call') {
      if (family) fail('รถญาติไม่ต้องเรียกรถ — กด "รับผู้ป่วยออกแล้ว" ได้เลย');
      if (!em.transport) fail('ระบุวิธีเดินทางก่อนเรียกรถ (ปุ่ม "อัปเดต/ส่งต่อ")');
      if (active) fail('เรียกรถไปแล้ว');
      vh = { type: em.transport, calledAt: now, calledBy: by };
      text = `เรียกรถ: ${em.transport}`;
    } else if (step === 'arrive') {
      if (!active) fail('ยังไม่ได้เรียกรถ');
      if (vh.arrivedAt) fail('บันทึกรถถึงศูนย์แล้ว');
      vh.arrivedAt = now; vh.arrivedBy = by;
      text = `รถถึงศูนย์ (ใช้เวลา ${Math.max(0, Math.round((Date.parse(now) - Date.parse(vh.calledAt)) / 60000))} นาที)`;
    } else if (step === 'depart') {
      if (!family && !(active && vh.arrivedAt)) fail('บันทึก "รถถึงศูนย์" ก่อน');
      if (!em.hospitalId) fail('ระบุโรงพยาบาลปลายทางก่อน (ปุ่ม "อัปเดต/ส่งต่อ")');
      if (family) vh = { type: V.FAMILY_CAR };
      vh.departedAt = now; vh.departedBy = by;
      text = `รับผู้ป่วยออกไป ${(S().get('hospitals', em.hospitalId) || {}).name || 'โรงพยาบาล'}`;
    } else if (step === 'cancel') {
      if (!active) fail('ไม่มีการเรียกรถที่ยกเลิกได้');
      vh = { type: vh.type, cancelledAt: now, cancelledBy: by, prevCalledAt: vh.calledAt };
      text = 'ยกเลิกการเรียกรถ';
    } else fail('ขั้นตอนไม่ถูกต้อง');
    const patch = { vehicle: vh, log: (em.log || []).concat([{ at: now, by, text }]) };
    if (step === 'depart') { patch.referredAt = em.referredAt || now; patch.status = 'referred'; }
    return S().update('emergencies', id, patch, { summary: `เหตุฉุกเฉิน ${em.code}: ${text}` });
  };
  /* ขั้นของรถตอนนี้: none | called | arrived | departed */
  V.vehicleStage = em => { const v = (em && em.vehicle) || {}; return v.departedAt ? 'departed' : v.calledAt && !v.cancelledAt ? (v.arrivedAt ? 'arrived' : 'called') : 'none'; };

  V.addEmergencyLog = (id, text) => {
    const em = S().get('emergencies', id);
    if (!em) fail('ไม่พบเหตุ');
    if (!String(text || '').trim()) fail('กรุณาระบุข้อความ');
    return S().update('emergencies', id, { log: (em.log || []).concat([{ at: nowIso(), by: who().displayName, text }]) }, { summary: `บันทึกความคืบหน้าเหตุ ${em.code}` });
  };
  V.closeEmergency = (id, { outcome, result }) => {
    const em = S().get('emergencies', id);
    if (!em || em.status === 'closed') fail('เหตุนี้ปิดแล้ว');
    if (!outcome) fail('กรุณาเลือกผลการดำเนินการ', { outcome: 'กรุณาเลือก' });
    if (!String(result || '').trim()) fail('กรุณาสรุปผลการดำเนินการ', { result: 'กรุณาระบุ' });
    return S().update('emergencies', id, { status: 'closed', outcome, result, closedAt: nowIso(), closedBy: who().displayName, log: (em.log || []).concat([{ at: nowIso(), by: who().displayName, text: 'ปิดเหตุ: ' + F().labels.emergencyOutcome[outcome] }]) }, { action: 'close', summary: `ปิดเหตุฉุกเฉิน ${em.code}` });
  };

  /* ================= คุณภาพ ================= */
  V.saveQualityCheck = (vals, existing) => {
    const t = S().get('quality_templates', vals.templateId);
    const e = {};
    if (!vals.branchId) e.branchId = 'กรุณาเลือกสาขา';
    if (!t) e.templateId = 'กรุณาเลือกแม่แบบ';
    if (!F().isValidDate(vals.date)) e.date = 'วันที่ไม่ถูกต้อง';
    else if (vals.date > F().today()) e.date = 'วันที่ตรวจต้องไม่เป็นอนาคต';
    const results = vals.results || [];
    if (t && results.some(r => !r.result)) e.results = 'กรุณาประเมินให้ครบทุกข้อ';
    if (results.some(r => r.result === 'fail' && !String(r.note || '').trim())) e.results = 'ข้อที่ไม่ผ่านต้องระบุสิ่งที่พบ';
    if (Object.keys(e).length) fail(Object.values(e)[0], e);
    const data = { branchId: vals.branchId, templateId: t.id, category: t.category, templateName: t.name, date: vals.date, inspector: vals.inspector || who().displayName, results, note: vals.note || '' };
    data.score = r2(C().checkScore(data) || 0);
    let chk;
    if (existing) chk = S().update('quality_checks', existing.id, data, { summary: `แก้ไขผลตรวจ ${existing.code}` });
    else chk = S().insert('quality_checks', data, { summary: `บันทึกผลตรวจ ${t.name} ${F().pct(data.score)}` });
    let issues = 0;
    if (vals.createIssues) results.forEach((r, i) => {
      if (r.result !== 'fail' || (r.issueId && S().get('complaints', r.issueId))) return;
      const c = S().insert('complaints', { type: 'finding', branchId: chk.branchId, date: chk.date, source: 'ตรวจภายใน', title: `${t.name}: ${r.text}`, detail: r.note, severity: 'medium', status: 'open', ownerName: '', dueDate: F().addDays(chk.date, 14), refType: 'quality_check', refId: chk.id, followups: [] }, { audit: false });
      results[i] = Object.assign({}, r, { issueId: c.id }); issues++;
    });
    if (issues) S().update('quality_checks', chk.id, { results }, { audit: false, summary: '' });
    return { check: S().get('quality_checks', chk.id), issues };
  };
  V.saveComplaint = (vals, existing) => {
    const e = {};
    if (!vals.branchId) e.branchId = 'กรุณาเลือกสาขา';
    if (!F().isValidDate(vals.date)) e.date = 'วันที่ไม่ถูกต้อง';
    if (!String(vals.title || '').trim()) e.title = 'กรุณาระบุเรื่อง';
    if (vals.dueDate && vals.dueDate < vals.date) e.dueDate = 'กำหนดเสร็จต้องไม่ก่อนวันที่รับเรื่อง';
    if (vals.contactPhone && !F().validPhone(vals.contactPhone)) e.contactPhone = 'รูปแบบเบอร์โทรไม่ถูกต้อง';
    if (Object.keys(e).length) fail(Object.values(e)[0], e);
    if (existing) return S().update('complaints', existing.id, vals, { summary: `แก้ไขเรื่อง ${existing.code}` });
    return S().insert('complaints', Object.assign({ status: 'open', followups: [], receivedBy: who().displayName }, vals), { summary: `รับเรื่อง${F().statusText('complaintType', vals.type)}: ${vals.title}` });
  };
  const NEXT_ISSUE = { open: ['in_progress', 'resolved', 'cancelled'], in_progress: ['resolved', 'cancelled'], resolved: ['closed', 'in_progress'] };
  V.issueStep = (id, to, note) => {
    const c = S().get('complaints', id);
    if (!c) fail('ไม่พบเรื่อง');
    if (!(NEXT_ISSUE[c.status] || []).includes(to)) fail(`เปลี่ยนจาก "${F().statusText('complaintStatus', c.status)}" เป็น "${F().statusText('complaintStatus', to)}" ไม่ได้`);
    if (!String(note || '').trim()) fail(to === 'resolved' ? 'กรุณาระบุการแก้ไขที่ทำ' : to === 'closed' ? 'กรุณาระบุผลการติดตาม' : 'กรุณาระบุรายละเอียด');
    const patch = { status: to, followups: (c.followups || []).concat([{ at: nowIso(), by: who().displayName, status: to, note }]) };
    if (to === 'resolved') { patch.resolution = note; patch.resolvedAt = nowIso(); }
    if (to === 'closed') { patch.verifyNote = note; patch.closedAt = nowIso(); }
    return S().update('complaints', id, patch, { summary: `${c.code}: ${F().statusText('complaintStatus', to)}` });
  };

  /* ================= ทะเบียนเอกสาร ================= */
  V.saveDocument = (vals, existing) => {
    if (existing && !['draft', 'rejected'].includes(existing.status)) fail('แก้ไขได้เฉพาะเอกสารสถานะ Draft หรือ Rejected');
    const e = {};
    if (!vals.docType) e.docType = 'กรุณาเลือกประเภท';
    if (!String(vals.title || '').trim()) e.title = 'กรุณาระบุชื่อเอกสาร';
    if (!F().isValidDate(vals.date)) e.date = 'วันที่ไม่ถูกต้อง';
    if (num(vals.amount) < 0) e.amount = 'จำนวนเงินต้องไม่ติดลบ';
    if (Object.keys(e).length) fail(Object.values(e)[0], e);
    const data = Object.assign({}, vals, { amount: num(vals.amount) });
    if (existing) return S().update('documents', existing.id, Object.assign(data, { status: 'draft', history: hist(existing, 'แก้ไข') }), { summary: `แก้ไขเอกสาร ${existing.code}` });
    const u = who();
    return S().insert('documents', Object.assign(data, { status: 'draft', createdById: u.id, history: [{ at: nowIso(), by: u.displayName, action: 'สร้าง (Draft)', note: '' }] }), { summary: `สร้างเอกสาร: ${vals.title}` });
  };
  V.submitDocument = id => {
    const d = S().get('documents', id);
    if (!d || !['draft', 'rejected'].includes(d.status)) fail('ส่งขออนุมัติได้เฉพาะเอกสาร Draft');
    S().update('documents', id, { status: 'pending', history: hist(d, 'ส่งขออนุมัติ (Pending Approval)') }, { summary: `ส่งเอกสาร ${d.code} ขออนุมัติ` });
    return V.submitApproval({ docType: 'document', docId: id, branchId: d.branchId, title: `${F().labels.docType[d.docType] || 'เอกสาร'} ${d.code}: ${d.title}${d.amount ? ` (${F().money(d.amount)} บาท)` : ''}`, amount: d.amount });
  };
  HANDLERS.document = (a, approve, comment) => {
    const d = S().get('documents', a.docId);
    if (!d || d.status !== 'pending') fail('เอกสารนี้ไม่ได้รออนุมัติ');
    S().update('documents', d.id, { status: approve ? 'approved' : 'rejected', approvedBy: approve ? who().displayName : '', approvedAt: approve ? nowIso() : '', history: hist(d, approve ? 'Approved' : 'Rejected', comment) }, { audit: false });
  };
  V.cancelDocument = (id, reason) => {
    const d = S().get('documents', id);
    if (!d || d.status === 'cancelled') fail('เอกสารนี้ถูกยกเลิกแล้ว');
    if (!String(reason || '').trim()) fail('กรุณาระบุเหตุผล');
    closeApprovals(id, 'cancelled', 'ยกเลิกเอกสาร');
    return S().update('documents', id, { status: 'cancelled', cancelReason: reason, history: hist(d, 'Cancelled', reason) }, { action: 'cancel', summary: `ยกเลิกเอกสาร ${d.code}: ${reason}` });
  };
})(window.ECEMS);
