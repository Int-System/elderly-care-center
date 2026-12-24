/* ECEMS — Business logic Phase 4: ใบแจ้งหนี้/รับชำระ/เงินมัดจำ, ค่าใช้จ่าย, เงินเดือน, งบประมาณ
 * เอกสารการเงินที่อนุมัติหรือรับชำระแล้ว "ห้ามลบ" — ยกเลิก (Void) พร้อมเหตุผลเท่านั้น และบันทึก Audit ทุกครั้ง */
(function (E) {
  'use strict';
  const S = () => E.store, F = () => E.fmt, C = () => E.calc;
  const V = E.svc;
  const fail = (msg, fields) => { const e = new Error(msg); if (fields) e.fields = fields; throw e; };
  const num = x => Number(x) || 0;
  const r2 = x => Math.round((num(x) + Number.EPSILON) * 100) / 100;
  const who = () => E.auth.user() || { id: '', displayName: 'ระบบ (ข้อมูลตัวอย่าง)', role: 'system' };
  const nowIso = () => new Date().toISOString();
  const hist = (rec, action, note) => (rec.history || []).concat([{ at: nowIso(), by: who().displayName, action, note: note || '' }]);
  const pname = p => p ? F().personName(p) : '–';
  const needReason = r => { if (!String(r || '').trim()) fail('กรุณาระบุเหตุผล'); };
  const validDate = d => d && F().isValidDate(d);

  /* ================= ใบแจ้งหนี้ ================= */
  const cleanLines = lines => (lines || []).map(l => ({ type: l.type || 'อื่น ๆ', desc: String(l.desc || '').trim(), qty: num(l.qty), price: r2(l.price), amount: r2(num(l.qty) * num(l.price)) }))
    .filter(l => l.desc || l.amount);
  const syncStatus = inv => {
    const paid = C().invPaid(inv);
    const status = inv.status === 'cancelled' ? 'cancelled' : C().invStatus(inv);
    return { paid, status, paidDate: status === 'paid' ? ((inv.payments || []).filter(p => !p.void).map(p => p.date).sort().pop() || '') : '' };
  };
  const invoiceTitle = inv => `${inv.code} ${pname(S().get('patients', inv.patientId))}`;

  /* ออกใบแจ้งหนี้ประจำงวดจากสัญญา (ตามตัวอย่างที่ตรวจแล้ว) — contractIds: เลือกเฉพาะบางสัญญา */
  V.generatePeriodInvoices = (branchId, period, opts = {}) => {
    if (!/^\d{4}-\d{2}$/.test(period || '')) fail('กรุณาเลือกงวด');
    const issueDate = opts.issueDate || F().today();
    if (!validDate(issueDate)) fail('วันที่ออกเอกสารไม่ถูกต้อง');
    const rows = C().periodInvoicePreview(branchId, period).filter(r => !r.skip && (!opts.contractIds || opts.contractIds.includes(r.contract.id)));
    if (!rows.length) fail('ไม่มีรายการที่ต้องออกใบแจ้งหนี้ในงวดนี้');
    const created = rows.map(r => {
      const c = r.contract;
      const inv = S().insert('revenue', {
        code: opts.code ? opts.code() : undefined, kind: 'period', period, patientId: c.patientId, contractId: c.id, branchId, businessLine: c.businessLine,
        issueDate, dueDate: F().addDays(issueDate, num(c.creditDays)), lines: r.lines, subtotal: r.subtotal, discount: r.discount, total: r.total,
        hasBase: r.hasBase, visitIds: r.visitIds, note: r.notes.join(' · '), payer: c.payerName || '', payments: [], paid: 0, status: r.total > 0 ? 'unpaid' : 'paid'
      }, { audit: opts.audit !== false, silent: true, summary: `ออกใบแจ้งหนี้งวด ${C().ymShort(period)} ${pname(r.patient)} ${F().money(r.total)} บาท` });
      r.visitIds.forEach(id => S().update('homecare_visits', id, { invoiceId: inv.id }, { audit: false, silent: true }));
      return inv;
    });
    S().notify('revenue'); S().notify('homecare_visits');
    return created;
  };
  V.invoiceErrors = (v, lines) => {
    const e = {};
    if (!v.patientId) e.patientId = 'กรุณาเลือกผู้สูงอายุ/ลูกค้า';
    if (!validDate(v.issueDate)) e.issueDate = 'วันที่ไม่ถูกต้อง';
    if (v.dueDate && v.dueDate < v.issueDate) e.dueDate = 'วันครบกำหนดต้องไม่ก่อนวันที่ออก';
    if (!lines.length) e.lines = 'ต้องมีรายการอย่างน้อย 1 รายการ';
    if (lines.some(l => !l.desc)) e.lines = 'กรุณากรอกรายละเอียดทุกรายการ';
    if (lines.some(l => l.qty <= 0 || l.price < 0)) e.lines = 'จำนวนต้องมากกว่า 0 และราคาต้องไม่ติดลบ';
    if (num(v.discount) < 0) e.discount = 'ส่วนลดต้องไม่ติดลบ';
    return e;
  };
  /* ใบแจ้งหนี้เฉพาะครั้ง (บริการเสริมแบบใช้จริง ค่ายา ค่าเวชภัณฑ์ ฯลฯ) */
  V.createInvoice = vals => {
    const lines = cleanLines(vals.lines);
    const e = V.invoiceErrors(vals, lines);
    const t = C().invLineTotals(lines, vals.discount);
    if (num(vals.discount) > t.subtotal) e.discount = 'ส่วนลดมากกว่ายอดรวม';
    if (Object.keys(e).length) fail(Object.values(e)[0], e);
    const p = S().get('patients', vals.patientId);
    if (!p) fail('ไม่พบผู้สูงอายุ');
    if (!E.auth.inScope(p.branchId) || !E.auth.allowedBranches().some(b => b.id === p.branchId)) fail('ไม่มีสิทธิ์ออกเอกสารให้สาขานี้');
    const c = vals.contractId ? S().get('patient_contracts', vals.contractId) : null;
    return S().insert('revenue', {
      kind: 'oneoff', period: C().ym(vals.issueDate), patientId: p.id, contractId: c ? c.id : '', branchId: p.branchId, businessLine: vals.businessLine || (c && c.businessLine) || 'residential',
      issueDate: vals.issueDate, dueDate: vals.dueDate || F().addDays(vals.issueDate, c ? num(c.creditDays) : 7), lines, subtotal: t.subtotal, discount: t.discount, total: t.total,
      hasBase: false, visitIds: [], note: vals.note || '', payer: (c && c.payerName) || vals.payer || '', payments: [], paid: 0, status: t.total > 0 ? 'unpaid' : 'paid'
    }, { summary: `ออกใบแจ้งหนี้เฉพาะครั้ง ${pname(p)} ${F().money(t.total)} บาท` });
  };
  V.cancelInvoice = (id, reason) => {
    const inv = S().get('revenue', id);
    if (!inv) fail('ไม่พบใบแจ้งหนี้');
    if (inv.status === 'cancelled') fail('ใบแจ้งหนี้นี้ยกเลิกแล้ว');
    needReason(reason);
    if ((inv.payments || []).some(p => !p.void)) fail('มีการรับชำระแล้ว — ต้องยกเลิกใบเสร็จทั้งหมดก่อน จึงยกเลิกใบแจ้งหนี้ได้');
    (inv.visitIds || []).forEach(vid => { const v = S().get('homecare_visits', vid); if (v && v.invoiceId === inv.id) S().update('homecare_visits', vid, { invoiceId: '' }, { audit: false }); });
    return S().update('revenue', id, { status: 'cancelled', paid: 0, cancelReason: reason, cancelledBy: who().displayName, cancelledAt: nowIso() },
      { action: 'cancel', summary: `ยกเลิก (Void) ใบแจ้งหนี้ ${invoiceTitle(inv)}: ${reason}` });
  };
  V.allReceiptNos = () => { const a = []; S().all('revenue').forEach(i => (i.payments || []).forEach(p => a.push(p.no))); return a; };
  V.nextReceiptNo = date => S().nextCode('receipts', date, V.allReceiptNos());
  /* รับชำระ (หลายงวดได้) — หักเงินมัดจำได้ถ้ายอดมัดจำพอ */
  V.receivePayment = (invoiceId, v, opts = {}) => {
    const inv = S().get('revenue', invoiceId);
    if (!inv) fail('ไม่พบใบแจ้งหนี้');
    if (inv.status === 'cancelled') fail('ใบแจ้งหนี้ถูกยกเลิกแล้ว');
    const bal = C().invBalance(inv), amt = r2(v.amount);
    const e = {};
    if (!validDate(v.date)) e.date = 'วันที่ไม่ถูกต้อง';
    else if (v.date > F().today()) e.date = 'วันที่รับชำระต้องไม่เป็นวันในอนาคต';
    else if (v.date < inv.issueDate) e.date = 'วันที่รับชำระต้องไม่ก่อนวันที่ออกใบแจ้งหนี้';
    if (!(amt > 0)) e.amount = 'จำนวนเงินต้องมากกว่า 0';
    else if (amt > bal + 0.001) e.amount = `เกินยอดค้างชำระ (${F().money(bal)} บาท)`;
    if (!v.method) e.method = 'กรุณาเลือกวิธีชำระ';
    if (v.method === 'หักเงินมัดจำ' && !e.amount && amt > C().depositBalance(inv.patientId) + 0.001) e.amount = `เงินมัดจำคงเหลือไม่พอ (${F().money(C().depositBalance(inv.patientId))} บาท)`;
    if (Object.keys(e).length) fail(Object.values(e)[0], e);
    const no = V.nextReceiptNo(v.date);
    let depositId = '';
    if (v.method === 'หักเงินมัดจำ') depositId = S().insert('deposits', { type: 'apply', patientId: inv.patientId, contractId: inv.contractId, branchId: inv.branchId, date: v.date, amount: amt, method: '', invoiceId: inv.id, note: `หักชำระ ${inv.code} (ใบเสร็จ ${no})` }, { audit: false, silent: opts.silent }).id;
    const payments = (inv.payments || []).concat([{ no, date: v.date, amount: amt, method: v.method, ref: v.ref || '', note: v.note || '', by: who().displayName, at: nowIso(), depositId }]);
    const next = Object.assign({}, inv, { payments });
    return S().update('revenue', inv.id, Object.assign({ payments }, syncStatus(next)), { audit: opts.audit !== false, silent: opts.silent, action: 'payment', summary: `รับชำระ ${invoiceTitle(inv)} ${F().money(amt)} บาท (${v.method}) ใบเสร็จ ${no}` });
  };
  V.voidPayment = (invoiceId, receiptNo, reason) => {
    const inv = S().get('revenue', invoiceId);
    if (!inv) fail('ไม่พบใบแจ้งหนี้');
    needReason(reason);
    const p = (inv.payments || []).find(x => x.no === receiptNo);
    if (!p || p.void) fail('ไม่พบใบเสร็จ หรือยกเลิกไปแล้ว');
    if (p.depositId) { const d = S().get('deposits', p.depositId); if (d && !d.void) S().update('deposits', d.id, { void: true, voidReason: reason }, { audit: false }); }
    const payments = inv.payments.map(x => x.no === receiptNo ? Object.assign({}, x, { void: true, voidReason: reason, voidBy: who().displayName, voidAt: nowIso() }) : x);
    return S().update('revenue', inv.id, Object.assign({ payments }, syncStatus(Object.assign({}, inv, { payments }))), { action: 'cancel', summary: `ยกเลิกใบเสร็จ ${receiptNo} (${invoiceTitle(inv)}): ${reason}` });
  };

  /* ================= เงินมัดจำ ================= */
  V.depositTxn = (type, v, opts = {}) => {
    const p = S().get('patients', v.patientId);
    const e = {};
    if (!p) e.patientId = 'กรุณาเลือกผู้สูงอายุ';
    if (!validDate(v.date)) e.date = 'วันที่ไม่ถูกต้อง'; else if (v.date > F().today()) e.date = 'วันที่ต้องไม่เป็นวันในอนาคต';
    if (!(num(v.amount) > 0)) e.amount = 'จำนวนเงินต้องมากกว่า 0';
    if (type === 'refund' && p && num(v.amount) > C().depositBalance(p.id) + 0.001) e.amount = `เกินยอดมัดจำคงเหลือ (${F().money(C().depositBalance(p.id))} บาท)`;
    if (type === 'receive' && !v.method) e.method = 'กรุณาเลือกวิธีรับเงิน';
    if (Object.keys(e).length) fail(Object.values(e)[0], e);
    return S().insert('deposits', { type, patientId: p.id, contractId: v.contractId || '', branchId: p.branchId, date: v.date, amount: r2(v.amount), method: v.method || '', invoiceId: '', note: v.note || '' },
      { audit: opts.audit !== false, silent: opts.silent, summary: `${type === 'receive' ? 'รับเงินมัดจำ' : 'คืนเงินมัดจำ'} ${pname(p)} ${F().money(v.amount)} บาท` });
  };
  V.voidDeposit = (id, reason) => {
    const d = S().get('deposits', id);
    if (!d || d.void) fail('ไม่พบรายการ หรือยกเลิกแล้ว');
    needReason(reason);
    if (d.type === 'apply') fail('รายการหักมัดจำ ให้ยกเลิกที่ใบเสร็จของใบแจ้งหนี้');
    if (d.type === 'receive' && C().depositBalance(d.patientId) - num(d.amount) < -0.001) fail('ยกเลิกไม่ได้ — เงินมัดจำนี้ถูกหักชำระหรือคืนไปแล้ว');
    return S().update('deposits', id, { void: true, voidReason: reason, voidBy: who().displayName }, { action: 'cancel', summary: `ยกเลิกรายการเงินมัดจำ ${d.code}: ${reason}` });
  };

  /* ================= ค่าใช้จ่าย ================= */
  V.expenseErrors = v => {
    const e = {};
    if (!validDate(v.date)) e.date = 'วันที่ไม่ถูกต้อง';
    else if (v.date > F().addDays(F().today(), 31)) e.date = 'วันที่ล่วงหน้าเกิน 31 วัน';
    if (v.branchId && !S().get('branches', v.branchId)) e.branchId = 'ไม่พบสาขา';
    if (!v.branchId && !E.auth.isHQ()) e.branchId = 'ค่าใช้จ่ายส่วนกลางบันทึกได้เฉพาะสำนักงานใหญ่';
    if (v.branchId && !E.auth.isHQ() && v.branchId !== (E.auth.user() || {}).branchId) e.branchId = 'บันทึกได้เฉพาะสาขาของคุณ';
    if (!C().expenseCatNames().includes(v.category)) e.category = 'กรุณาเลือกหมวด';
    else if (v.subcategory && !C().expenseSubs(v.category).includes(v.subcategory)) e.subcategory = 'หมวดย่อยไม่อยู่ในหมวดนี้';
    if (!v.subcategory) e.subcategory = 'กรุณาเลือกหมวดย่อย';
    if (!String(v.description || '').trim()) e.description = 'กรุณากรอกรายละเอียด';
    if (!(num(v.qty) > 0)) e.qty = 'จำนวนต้องมากกว่า 0';
    if (v.unitPrice === '' || v.unitPrice == null || num(v.unitPrice) < 0) e.unitPrice = 'ราคาต่อหน่วยต้องไม่ติดลบ';
    else if (!(num(v.qty) * num(v.unitPrice) > 0)) e.unitPrice = 'ยอดรวมต้องมากกว่า 0';
    return e;
  };
  V.saveExpense = (v, existing, opts = {}) => {
    if (existing && !['draft', 'rejected'].includes(existing.status)) fail('แก้ไขได้เฉพาะรายการสถานะร่างหรือไม่อนุมัติ');
    const e = V.expenseErrors(v);
    if (Object.keys(e).length) fail(Object.values(e)[0], e);
    const sup = v.supplierId ? S().get('suppliers', v.supplierId) : null;
    const rec = { date: v.date, branchId: v.branchId || '', businessLine: v.branchId ? (v.businessLine === 'central' ? 'residential' : (v.businessLine || 'residential')) : 'central', category: v.category, subcategory: v.subcategory,
      description: String(v.description).trim(), qty: num(v.qty), unitPrice: r2(v.unitPrice), amount: r2(num(v.qty) * num(v.unitPrice)), supplierId: v.supplierId || '', vendor: sup ? sup.name : (v.vendor || ''),
      docNo: v.docNo || '', attachments: v.attachments || [], note: v.note || '' };
    if (existing) return S().update('expenses', existing.id, Object.assign(rec, { status: 'draft', history: hist(existing, 'แก้ไข') }), { summary: `แก้ไขค่าใช้จ่าย ${existing.code}` });
    return S().insert('expenses', Object.assign(rec, { status: 'draft', recordedBy: who().displayName, approvedBy: '', refType: '', refId: '', auto: false, history: hist({}, 'บันทึกร่าง') }),
      { audit: opts.audit !== false, silent: opts.silent, summary: `บันทึกค่าใช้จ่าย ${rec.category} ${F().money(rec.amount)} บาท` });
  };
  V.submitExpense = id => {
    const x = S().get('expenses', id);
    if (!x || !['draft', 'rejected'].includes(x.status)) fail('ส่งขออนุมัติได้เฉพาะรายการร่างหรือไม่อนุมัติ');
    S().update('expenses', id, { status: 'pending', history: hist(x, 'ส่งขออนุมัติ') }, { audit: false });
    const bn = x.branchId ? (S().get('branches', x.branchId) || {}).code : 'สำนักงานใหญ่';
    return V.submitApproval({ docType: 'expense', docId: id, branchId: x.branchId || '', title: `ค่าใช้จ่าย ${x.code} ${bn} ${x.category}/${x.subcategory}: ${x.description.slice(0, 40)} (${F().money(x.amount)} บาท)`, amount: x.amount });
  };
  V.HANDLERS.expense = (a, approve, comment) => {
    const x = S().get('expenses', a.docId);
    if (!x || x.status !== 'pending') fail('รายการนี้ไม่ได้รออนุมัติ');
    S().update('expenses', x.id, { status: approve ? 'approved' : 'rejected', approvedBy: approve ? who().displayName : '', approvedAt: approve ? nowIso() : '', decisionNote: comment || '', history: hist(x, approve ? 'อนุมัติ' : 'ไม่อนุมัติ', comment) }, { audit: false });
  };
  V.deleteExpenseDraft = id => {
    const x = S().get('expenses', id);
    if (!x || x.status !== 'draft' || x.auto) fail('ลบได้เฉพาะรายการร่างที่บันทึกเอง — รายการที่อนุมัติแล้วให้ยกเลิก (Void)');
    return S().remove('expenses', id, { summary: `ลบร่างค่าใช้จ่าย ${x.code}` });
  };
  V.voidExpense = (id, reason) => {
    const x = S().get('expenses', id);
    if (!x) fail('ไม่พบรายการ');
    needReason(reason);
    if (x.status === 'cancelled') fail('รายการนี้ยกเลิกแล้ว');
    if (x.auto) fail(`รายการนี้สร้างอัตโนมัติจาก${x.refType === 'payroll' ? 'งวดเงินเดือน' : x.refType === 'purchase_order' ? 'การรับสินค้า' : x.refType === 'homecare_visit' ? 'งาน Home Care' : 'เอกสารต้นทาง'} — ให้ยกเลิกที่เอกสารต้นทาง`);
    if (x.status === 'pending') S().all('approvals').filter(a => a.docId === id && a.status === 'pending').forEach(a => S().update('approvals', a.id, { status: 'cancelled', comment: 'ยกเลิกรายการ' }, { audit: false }));
    return S().update('expenses', id, { status: 'cancelled', voidReason: reason, voidBy: who().displayName, voidAt: nowIso(), history: hist(x, 'ยกเลิก (Void)', reason) }, { action: 'cancel', summary: `ยกเลิก (Void) ค่าใช้จ่าย ${x.code}: ${reason}` });
  };

  /* ================= เงินเดือน ================= */
  const MANUAL = ['allowance', 'bonus', 'welfare', 'deduct', 'deductNote'];
  const payrollStaff = (branchId, period) => {
    const mr = C().monthRange(period);
    return S().all('staff').filter(s => s.branchId === branchId && s.status !== 'resigned' && (!s.startDate || s.startDate <= mr.to))
      .sort((a, b) => F().labels.positions.indexOf(a.position) - F().labels.positions.indexOf(b.position) || String(a.code).localeCompare(String(b.code)));
  };
  V.createPayrollRun = (branchId, period, opts = {}) => {
    if (!S().get('branches', branchId)) fail('กรุณาเลือกสาขา');
    if (!/^\d{4}-\d{2}$/.test(period || '')) fail('กรุณาเลือกงวด');
    if (period > C().ym(F().today())) fail('สร้างงวดล่วงหน้าไม่ได้');
    if (S().first('payroll', r => r.branchId === branchId && r.period === period && r.status !== 'cancelled')) fail('มีงวดเงินเดือนของสาขานี้ในเดือนนี้แล้ว');
    const runId = S().uuid();
    const lines = payrollStaff(branchId, period).map(s => C().payrollLine(s, period, runId));
    if (!lines.length) fail('ไม่มีพนักงานในสาขานี้');
    const mr = C().monthRange(period);
    return S().insert('payroll', { id: runId, code: opts.code, branchId, period, payDate: opts.payDate || mr.to, status: 'draft', lines, note: '', calculatedAt: nowIso(), history: hist({}, 'สร้างงวดและคำนวณ') },
      { audit: opts.audit !== false, silent: opts.silent, summary: `สร้างงวดเงินเดือน ${C().ymShort(period)} ${(S().get('branches', branchId) || {}).name}` });
  };
  const editable = run => { if (!run || !['draft', 'rejected'].includes(run.status)) fail('แก้ไขได้เฉพาะงวดสถานะร่างหรือไม่อนุมัติ'); };
  /* คำนวณใหม่จากตารางเวรและงาน Home Care ล่าสุด — คงค่าที่กรอกเอง (เบี้ยเลี้ยง โบนัส สวัสดิการ รายการหัก) */
  V.recalcPayroll = id => {
    const run = S().get('payroll', id); editable(run);
    const keep = {}; run.lines.forEach(l => { keep[l.staffId] = l; });
    const lines = payrollStaff(run.branchId, run.period).map(s => {
      const l = C().payrollLine(s, run.period, run.id), k = keep[s.id];
      if (k) MANUAL.forEach(f => { l[f] = k[f]; });
      l.net = C().payslipNet(l);
      return l;
    });
    return S().update('payroll', id, { lines, calculatedAt: nowIso(), status: 'draft', history: hist(run, 'คำนวณใหม่') }, { summary: `คำนวณเงินเดือนใหม่ ${run.code}` });
  };
  V.updatePayslip = (id, staffId, patch) => {
    const run = S().get('payroll', id); editable(run);
    const e = {};
    ['allowance', 'bonus', 'welfare', 'deduct'].forEach(k => { if (patch[k] != null && num(patch[k]) < 0) e[k] = 'ต้องไม่ติดลบ'; });
    if (num(patch.deduct) > 0 && !String(patch.deductNote || '').trim()) e.deductNote = 'กรุณาระบุรายการหัก';
    if (Object.keys(e).length) fail(Object.values(e)[0], e);
    const lines = run.lines.map(l => {
      if (l.staffId !== staffId) return l;
      const n = Object.assign({}, l); MANUAL.forEach(f => { if (patch[f] != null) n[f] = f === 'deductNote' ? String(patch[f]) : r2(patch[f]); });
      n.net = C().payslipNet(n);
      if (n.net < 0) fail('ยอดสุทธิติดลบ — ตรวจรายการหัก');
      return n;
    });
    return S().update('payroll', id, { lines }, { summary: `แก้สลิป ${run.code} ${(lines.find(l => l.staffId === staffId) || {}).name}` });
  };
  V.submitPayroll = id => {
    const run = S().get('payroll', id); editable(run);
    const t = C().payrollTotals(run);
    S().update('payroll', id, { status: 'pending', history: hist(run, 'ส่งขออนุมัติ') }, { audit: false });
    return V.submitApproval({ docType: 'payroll', docId: id, branchId: run.branchId, title: `เงินเดือน ${run.code} งวด ${C().ymShort(run.period)} ${(S().get('branches', run.branchId) || {}).name} — ${t.people} คน สุทธิ ${F().money(t.net)} บาท (ต้นทุนรวม ${F().money(t.gross + t.employerSso)})`, amount: r2(t.gross + t.employerSso) });
  };
  /* อนุมัติ → ลงค่าใช้จ่ายค่าแรงอัตโนมัติ (แยกหมวดย่อยและสายธุรกิจ) + ผูกงาน Home Care กับงวด */
  /* แยกยอดค่าแรงของงวดเป็นค่าใช้จ่ายตามหมวดย่อย × สายธุรกิจ (ทีม Home Care → สาย Home Care) */
  V.payrollExpenseRows = run => {
    const set = S().settings();
    const acc = {};
    const add = (sub, line, amt) => { if (!(num(amt) >= 0.005)) return; const k = sub + '|' + line; acc[k] = r2(num(acc[k]) + num(amt)); };
    run.lines.forEach(l => {
      const share = C().hcShare(l);                       // ค่าแรงประจำแบ่งตามสัดส่วนชั่วโมงงาน Home Care : เวรในศูนย์
      const split = (sub, amt) => { add(sub, 'homecare', num(amt) * share); add(sub, 'residential', num(amt) * (1 - share)); };
      split(l.payType === 'monthly' || !l.payType ? 'เงินเดือน' : 'ค่าแรงรายวัน', l.base);
      split('OT', l.ot); add('ค่าตอบแทน Home Care', 'homecare', l.hcPay); split('เบี้ยเลี้ยง', l.allowance);
      split('โบนัส', l.bonus); split('สวัสดิการ', l.welfare); split('ประกันสังคม', C().sso(num(l.base) + num(l.ot), set.ssoEmployerRate));
    });
    const date = run.payDate <= F().today() ? run.payDate : F().today();
    return Object.entries(acc).map(([k, amt]) => {
      const [sub, line] = k.split('|');
      return { date, branchId: run.branchId, businessLine: line, category: 'ค่าแรงพนักงาน', subcategory: sub, description: `${sub} งวด ${C().ymShort(run.period)} (${run.code})${sub === 'ประกันสังคม' ? ' — ส่วนนายจ้าง' : ''}`,
        qty: 1, unitPrice: amt, amount: amt, refType: 'payroll', refId: run.id, status: 'approved', recordedBy: 'ระบบ (จากงวดเงินเดือน)', auto: true };
    });
  };
  V.applyPayroll = (run, approver, opts = {}) => {
    const ids = V.payrollExpenseRows(run).map(x => S().insert('expenses', Object.assign(x, { approvedBy: approver }), { audit: false, silent: opts.silent }).id);
    run.lines.forEach(l => (l.hcVisits || []).forEach(vid => S().update('homecare_visits', vid, { payrollId: run.id }, { audit: false, silent: true })));
    if (!opts.silent) S().notify('homecare_visits');
    return S().update('payroll', run.id, { status: 'approved', approvedBy: approver, approvedAt: nowIso(), expenseIds: ids, history: hist(run, 'อนุมัติ (ลงค่าใช้จ่ายอัตโนมัติ)') }, { audit: false, silent: opts.silent });
  };
  V.HANDLERS.payroll = (a, approve, comment) => {
    const run = S().get('payroll', a.docId);
    if (!run || run.status !== 'pending') fail('งวดนี้ไม่ได้รออนุมัติ');
    if (approve) return V.applyPayroll(run, who().displayName);
    S().update('payroll', run.id, { status: 'rejected', history: hist(run, 'ไม่อนุมัติ', comment) }, { audit: false });
  };
  V.cancelPayroll = (id, reason) => {
    const run = S().get('payroll', id);
    if (!run || run.status === 'cancelled') fail('ไม่พบงวด หรือยกเลิกแล้ว');
    needReason(reason);
    if (run.status === 'pending') S().all('approvals').filter(a => a.docId === id && a.status === 'pending').forEach(a => S().update('approvals', a.id, { status: 'cancelled', comment: 'ยกเลิกงวด' }, { audit: false }));
    if (run.status === 'approved') {
      (run.expenseIds || []).forEach(eid => { const x = S().get('expenses', eid); if (x && x.status !== 'cancelled') S().update('expenses', eid, { status: 'cancelled', voidReason: `ยกเลิกงวดเงินเดือน ${run.code}: ${reason}` }, { audit: false }); });
      S().all('homecare_visits').filter(v => v.payrollId === run.id).forEach(v => S().update('homecare_visits', v.id, { payrollId: '' }, { audit: false }));
    }
    return S().update('payroll', id, { status: 'cancelled', voidReason: reason, history: hist(run, run.status === 'approved' ? 'ยกเลิก (Void) — กลับรายการค่าใช้จ่าย' : 'ยกเลิก', reason) }, { action: 'cancel', summary: `ยกเลิกงวดเงินเดือน ${run.code}: ${reason}` });
  };

  /* ================= งบประมาณ ================= */
  V.saveBudget = (v, opts = {}) => {
    if (!opts.system && !E.auth.can('budget', 'edit')) fail('ไม่มีสิทธิ์แก้ไขงบประมาณ');
    const year = Number(v.year), months = (v.months || []).map(x => r2(x));
    const e = {};
    if (!(year >= 2000 && year <= 2100)) e.year = 'ปีไม่ถูกต้อง';
    if (!C().expenseCatNames().includes(v.category)) e.category = 'กรุณาเลือกหมวด';
    if (v.branchId && !S().get('branches', v.branchId)) e.branchId = 'ไม่พบสาขา';
    if (months.length !== 12 || months.some(x => x < 0 || !isFinite(x))) e.months = 'งบแต่ละเดือนต้องเป็นตัวเลขไม่ติดลบ';
    if (Object.keys(e).length) fail(Object.values(e)[0], e);
    const cur = S().first('budget', b => Number(b.year) === year && (b.branchId || '') === (v.branchId || '') && b.category === v.category);
    const bn = v.branchId ? (S().get('branches', v.branchId) || {}).code : 'สำนักงานใหญ่';
    if (cur) return S().update('budget', cur.id, { months, note: v.note || cur.note || '' }, { audit: opts.audit !== false, silent: opts.silent, summary: `แก้งบประมาณ ${year} ${bn} ${v.category}` });
    return S().insert('budget', { year, branchId: v.branchId || '', category: v.category, months, note: v.note || '' }, { audit: opts.audit !== false, silent: opts.silent, summary: `ตั้งงบประมาณ ${year} ${bn} ${v.category}` });
  };
  /* คัดลอกงบจากปีก่อน (ปรับ ±%) — ไม่ทับงบที่มีอยู่แล้ว */
  V.copyBudget = (fromYear, toYear, pct, ids) => {
    if (!E.auth.can('budget', 'edit')) fail('ไม่มีสิทธิ์แก้ไขงบประมาณ');
    const src = C().budgetList(fromYear, ids);
    if (!src.length) fail(`ไม่พบงบประมาณปี ${fromYear}`);
    let n = 0, skip = 0;
    src.forEach(b => {
      if (S().first('budget', x => Number(x.year) === Number(toYear) && (x.branchId || '') === (b.branchId || '') && x.category === b.category)) { skip++; return; }
      V.saveBudget({ year: toYear, branchId: b.branchId, category: b.category, months: b.months.map(m => Math.round(num(m) * (1 + num(pct) / 100))), note: `คัดลอกจากปี ${fromYear} (${num(pct) >= 0 ? '+' : ''}${num(pct)}%)` }, { audit: false, silent: true });
      n++;
    });
    S().audit('create', 'budget', null, `คัดลอกงบประมาณ ${fromYear} → ${toYear} (${n} รายการ${skip ? `, ข้าม ${skip} รายการที่มีอยู่แล้ว` : ''})`);
    S().notify('budget');
    return { n, skip };
  };
})(window.ECEMS);
