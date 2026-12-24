/* เมนู 18 — ค่าใช้จ่าย (Phase 4): บันทึก → ส่งขออนุมัติ → อนุมัติ (ผ่านกล่องอนุมัติกลาง) · ยกเลิก (Void) พร้อมเหตุผล
 * รายการอัตโนมัติจากรับสินค้า/ซ่อมอุปกรณ์/ค่าเดินทาง Home Care/เงินเดือน แสดงรวมที่นี่ (แก้ที่เอกสารต้นทาง) */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const S = () => E.store, F = () => E.fmt, C = () => E.calc, U = () => E.ui, A = () => E.auth;
  const canEdit = () => A().can('expenses', 'edit');
  const brName = id => id ? ((S().get('branches', id) || {}).code || '') : 'สำนักงานใหญ่';
  const visible = x => A().isHQ() ? A().inScope(x.branchId) || (!x.branchId && !A().scopeIds()) : x.branchId === (A().user() || {}).branchId;
  const pendingApv = id => S().first('approvals', a => a.docId === id && a.status === 'pending');
  const tryDo = (fn, ok) => { try { const r = fn(); if (ok) U().toast(ok); E.app.route(); return r; } catch (e) { U().alertBox(e.message, 'ทำรายการไม่สำเร็จ'); return null; } };
  const HQ = '__hq';
  const SRC = { purchase_order: 'รับสินค้าตามใบสั่งซื้อ', equipment_log: 'ซ่อม/บำรุงรักษาอุปกรณ์', homecare_visit: 'ค่าเดินทางงาน Home Care', payroll: 'งวดเงินเดือน' };
  const lineLabel = x => F().labels.expenseLine[C().expenseLine(x)];

  function form(existing) {
    const isHQ = A().isHQ();
    const branches = A().allowedBranches().filter(b => b.status === 'active');
    const opts = (isHQ ? [{ value: HQ, label: 'สำนักงานใหญ่ (ค่าใช้จ่ายส่วนกลาง)' }] : []).concat(branches.map(b => ({ value: b.id, label: b.name })));
    const init = existing ? Object.assign({}, existing, { branchId: existing.branchId || HQ }) : { date: F().today(), branchId: isHQ ? (A().scopeIds() || [branches[0] && branches[0].id])[0] : (A().user() || {}).branchId, businessLine: 'residential', category: C().expenseCatNames()[0], qty: 1, attachments: [] };
    U().formModal({
      title: existing ? `แก้ไขค่าใช้จ่าย ${existing.code}` : 'บันทึกค่าใช้จ่าย', size: 'lg', saveLabel: 'บันทึกร่าง',
      values: init,
      fields: v => [
        { key: 'date', label: 'วันที่เอกสาร', type: 'date', required: true },
        { key: 'branchId', label: 'สาขา / ศูนย์ต้นทุน', type: 'select', required: true, options: opts, rebuild: true, help: isHQ ? 'สำนักงานใหญ่ = ค่าใช้จ่ายส่วนกลาง (ปันส่วนได้ในรายงานกำไรขาดทุน)' : '' },
        ...(v.branchId && v.branchId !== HQ ? [{ key: 'businessLine', label: 'สายธุรกิจ', type: 'select', required: true, options: F().options(F().labels.businessLine) }] : []),
        { key: 'category', label: 'หมวด', type: 'select', required: true, rebuild: true, options: C().expenseCatNames().map(x => ({ value: x, label: x })) },
        { key: 'subcategory', label: 'หมวดย่อย', type: 'select', required: true, options: () => C().expenseSubs(v.category).map(x => ({ value: x, label: `${x} (${C().costType(v.category, x) === 'fixed' ? 'คงที่' : 'ผันแปร'})` })) },
        { key: 'description', label: 'รายละเอียด', required: true, full: true },
        { key: 'qty', label: 'จำนวน', type: 'number', required: true, min: 0.01, step: 0.01 },
        { key: 'unitPrice', label: 'ราคาต่อหน่วย (บาท)', type: 'money', required: true, min: 0 },
        { key: 'total', label: 'ยอดรวม', type: 'display', display: x => `<b>${F().money((Number(x.qty) || 0) * (Number(x.unitPrice) || 0))}</b> บาท` },
        { key: 'supplierId', label: 'ผู้จำหน่าย (จากทะเบียน)', type: 'select', options: () => S().all('suppliers').filter(s => s.status !== 'inactive').map(s => ({ value: s.id, label: s.name })) },
        { key: 'vendor', label: 'ผู้จำหน่าย (กรณีไม่อยู่ในทะเบียน)' },
        { key: 'docNo', label: 'เลขที่ใบกำกับ/ใบเสร็จของผู้ขาย' },
        U().filesField('attachments', 'เอกสารแนบ (ใบเสร็จ/ใบกำกับภาษี)', { full: true }),
        { key: 'note', label: 'หมายเหตุ', type: 'textarea', full: true },
        { key: 'bud', label: 'งบประมาณเดือนนี้', type: 'display', full: true, display: x => {
          if (!x.category || !x.date || !F().isValidDate(x.date)) return '';
          const b = C().budgetCheck(x.branchId === HQ ? '' : (x.branchId || ''), x.category, x.date, (Number(x.qty) || 0) * (Number(x.unitPrice) || 0) - (existing && existing.status === 'approved' ? existing.amount : 0));
          if (!b) return '<span class="small muted">ไม่ได้ตั้งงบหมวดนี้ในเดือนนี้</span>';
          return `<div class="alert ${b.pct >= 100 ? 'danger' : b.pct >= S().settings().budgetWarnPct ? 'warn' : 'success'} small" style="display:block">ถ้าอนุมัติรายการนี้ ${esc(x.category)} เดือนนี้จะใช้ ${F().money(b.used)} จากงบ ${F().money(b.budget)} บาท (${F().pct(b.pct)})${b.pct >= 100 ? ' — เกินงบ' : ''}</div>`;
        } }
      ],
      onSave: v => {
        delete v.total; delete v.bud;
        if (v.branchId === HQ) v.branchId = '';
        const r = E.svc.saveExpense(v, existing);
        U().toast(`บันทึกร่าง ${r.code} แล้ว — กด "ส่งขออนุมัติ" เมื่อพร้อม`);
        E.app.route(); setTimeout(() => detail(r.id), 50);
      }
    });
  }

  function detail(id) {
    const x = S().get('expenses', id);
    if (!x) return;
    const apv = pendingApv(id), sup = x.supplierId && S().get('suppliers', x.supplierId);
    const body = `<dl class="kv"><dt>สถานะ</dt><dd>${F().statusBadge('expenseStatus', x.status)}${x.auto ? ' ' + F().badge('สร้างอัตโนมัติ', 'info') : ''}</dd>
      <dt>เลขที่เอกสาร</dt><dd>${esc(x.code)}${x.docNo ? ` <span class="small muted">อ้างอิงผู้ขาย ${esc(x.docNo)}</span>` : ''}</dd>
      <dt>วันที่ / สาขา</dt><dd>${F().date(x.date)} · ${esc(brName(x.branchId))} · ${esc(lineLabel(x))}</dd>
      <dt>หมวด / หมวดย่อย</dt><dd>${esc(x.category)} / ${esc(x.subcategory || '–')} <span class="small muted">(${C().costType(x.category, x.subcategory) === 'fixed' ? 'ต้นทุนคงที่' : 'ต้นทุนผันแปร'})</span></dd>
      <dt>รายละเอียด</dt><dd>${esc(x.description)}</dd>
      <dt>จำนวน × ราคา</dt><dd>${F().money(x.qty || 1)} × ${F().money(x.unitPrice != null ? x.unitPrice : x.amount)} = <b>${F().money(x.amount)} บาท</b></dd>
      <dt>ผู้จำหน่าย</dt><dd>${esc(sup ? sup.name : (x.vendor || '–'))}</dd>
      <dt>ผู้บันทึก / ผู้อนุมัติ</dt><dd>${esc(x.recordedBy || '–')} / ${esc(x.approvedBy || '–')}${x.decisionNote ? ` <span class="small muted">(${esc(x.decisionNote)})</span>` : ''}</dd>
      ${x.refType ? `<dt>ที่มา</dt><dd>${esc(SRC[x.refType] || x.refType)}</dd>` : ''}
      ${apv ? `<dt>รออนุมัติโดย</dt><dd>${esc(C().approverRule(apv))}</dd>` : ''}
      ${x.status === 'cancelled' ? `<dt>เหตุผลยกเลิก</dt><dd>${esc(x.voidReason || '')}</dd>` : ''}
      <dt>เอกสารแนบ</dt><dd>${U().attachmentsHtml(x.attachments)}</dd>${x.note ? `<dt>หมายเหตุ</dt><dd>${esc(x.note)}</dd>` : ''}</dl>
      ${(x.history || []).length ? `<h3>ประวัติ</h3><ul class="small">${x.history.map(h => `<li>${F().dateTime(h.at)} — ${esc(h.by)}: ${esc(h.action)}${h.note ? ' (' + esc(h.note) + ')' : ''}</li>`).join('')}</ul>` : ''}`;
    const footer = [{ label: 'ปิด', onClick: m => m.close() }];
    if (canEdit() && !x.auto) {
      if (x.status === 'draft') footer.push({ label: 'ลบร่าง', cls: 'danger', onClick: async m => { if (await U().confirm(`ลบร่าง ${x.code}?`, { danger: true })) { if (tryDo(() => E.svc.deleteExpenseDraft(id), 'ลบร่างแล้ว') !== null) m.close(); } } });
      if (['draft', 'rejected'].includes(x.status)) {
        footer.push({ label: 'แก้ไข', onClick: m => { m.close(); form(x); } });
        footer.push({ label: 'ส่งขออนุมัติ', cls: 'primary', onClick: m => { if (tryDo(() => E.svc.submitExpense(id), 'ส่งขออนุมัติแล้ว')) m.close(); } });
      }
      if (['approved', 'pending'].includes(x.status)) footer.push({ label: 'ยกเลิก (Void)', cls: 'danger', onClick: async m => {
        const r = await U().promptText(`ยกเลิกค่าใช้จ่าย ${x.code}`, 'เหตุผลการยกเลิก', { danger: true, okLabel: 'ยืนยันยกเลิก' });
        if (r != null && tryDo(() => E.svc.voidExpense(id, r), 'ยกเลิกรายการแล้ว')) m.close();
      } });
    }
    if (apv && E.calc.canDecide(apv).ok) {
      footer.push({ label: 'ไม่อนุมัติ', cls: 'danger', onClick: m => { m.close(); E.approvals.decide(apv, false); } });
      footer.push({ label: 'อนุมัติ', cls: 'primary', onClick: m => { m.close(); E.approvals.decide(apv, true); } });
    }
    U().modal({ title: `ค่าใช้จ่าย ${x.code}`, size: 'lg', body, footer });
  }

  function listTab(el) {
    const ids = A().scopeIds(), cur = C().ym(F().today()), mr = C().monthRange(cur), pm = C().monthRange(C().addYm(cur, -1));
    const rows = S().all('expenses').filter(visible);
    const sum = (list) => list.reduce((s, x) => s + Number(x.amount), 0);
    const ap = rows.filter(x => x.status === 'approved');
    const thisM = ap.filter(x => x.date >= mr.from && x.date <= mr.to), lastM = ap.filter(x => x.date >= pm.from && x.date <= pm.to);
    el.appendChild(U().h(U().kpis([
      ['ค่าใช้จ่ายเดือนนี้ (อนุมัติแล้ว)', F().money(sum(thisM)), `${thisM.length} รายการ (บาท)`, 'accent'],
      ['เดือนก่อน', F().money(sum(lastM)), `${lastM.length} รายการ (บาท)`],
      ['รออนุมัติ', F().int(rows.filter(x => x.status === 'pending').length), F().money(sum(rows.filter(x => x.status === 'pending'))) + ' บาท', rows.some(x => x.status === 'pending') ? 'warn' : ''],
      ['ร่าง / ไม่อนุมัติ', `${rows.filter(x => x.status === 'draft').length} / ${rows.filter(x => x.status === 'rejected').length}`, 'รายการ']
    ])));
    if (canEdit()) {
      const bar = U().h('<div class="row" style="margin-bottom:10px"><button class="btn primary">+ บันทึกค่าใช้จ่าย</button><span class="small muted">ขั้นตอน: บันทึกร่าง → ส่งขออนุมัติ → อนุมัติ (ตามวงเงิน) → นับเป็นค่าใช้จ่าย · รายการที่อนุมัติแล้วลบไม่ได้ ยกเลิก (Void) พร้อมเหตุผลเท่านั้น</span></div>');
      bar.firstElementChild.addEventListener('click', () => form(null));
      el.appendChild(bar);
    }
    const ymOpts = Array.from({ length: 9 }, (_, i) => { const ym = C().addYm(cur, -i); return { value: ym, label: C().ymLabel(ym) }; });
    el.appendChild(U().table({
      rows: () => rows, defaultSort: 'date', defaultDir: 'desc', exportName: 'ค่าใช้จ่าย', onRowClick: x => detail(x.id),
      searchFn: x => [x.code, x.description, x.vendor, x.subcategory, x.docNo].join(' '),
      columns: [
        { key: 'code', label: 'เลขที่' },
        { key: 'date', label: 'วันที่', render: x => F().date(x.date), sort: x => x.date + x.code, csv: x => x.date },
        { key: 'br', label: 'สาขา', render: x => esc(brName(x.branchId)), sort: x => brName(x.branchId) },
        { key: 'line', label: 'สายธุรกิจ', render: x => esc(lineLabel(x)), csv: lineLabel },
        { key: 'category', label: 'หมวด / หมวดย่อย', render: x => `${esc(x.category)}<div class="small muted">${esc(x.subcategory || '')}</div>`, csv: x => x.category + ' / ' + (x.subcategory || '') },
        { key: 'description', label: 'รายละเอียด', render: x => esc(x.description) + (x.auto ? ` <span class="badge tone-info">อัตโนมัติ</span>` : '') },
        { key: 'vendor', label: 'ผู้จำหน่าย', render: x => esc(x.vendor || '–') },
        { key: 'amount', label: 'ยอดรวม', align: 'right', render: x => F().money(x.amount), sort: x => Number(x.amount), csv: x => x.amount },
        { key: 'status', label: 'สถานะ', render: x => F().statusBadge('expenseStatus', x.status), csv: x => F().statusText('expenseStatus', x.status) }
      ],
      footer: list => `<tr><td colspan="7" class="right"><b>รวม (เฉพาะที่อนุมัติแล้ว)</b></td><td class="num"><b>${F().money(sum(list.filter(x => x.status === 'approved')))}</b></td><td></td></tr>`,
      filters: [
        { key: 'm', label: 'เดือน', options: ymOpts, value: cur, test: (x, v) => x.date.slice(0, 7) === v },
        { key: 'status', label: 'สถานะ', options: F().options(F().labels.expenseStatus) },
        { key: 'category', label: 'หมวด', options: C().expenseCatNames().map(x => ({ value: x, label: x })) },
        { key: 'ln', label: 'สายธุรกิจ', options: F().options(F().labels.expenseLine), test: (x, v) => C().expenseLine(x) === v },
        { key: 'src', label: 'ที่มา', options: [{ value: 'manual', label: 'บันทึกเอง' }, { value: 'auto', label: 'สร้างอัตโนมัติ' }], test: (x, v) => (v === 'auto') === !!x.auto },
        ...(A().isHQ() && !ids ? [{ key: 'b', label: 'สาขา', options: [{ value: '__hq', label: 'สำนักงานใหญ่' }].concat(A().allowedBranches().map(b => ({ value: b.id, label: b.code }))), test: (x, v) => v === '__hq' ? !x.branchId : x.branchId === v }] : [])
      ]
    }));
  }

  function summaryTab(el) {
    const ids = A().scopeIds(), cur = C().ym(F().today());
    const months = C().ymList(C().addYm(cur, -6), cur);
    const cats = C().expenseCatNames();
    const scope = A().isHQ() ? ids : [(A().user() || {}).branchId];
    const data = months.map(ym => { const r = C().monthRange(ym); return C().expenseByCat(C().expenseList(scope, r.from, r.to)); });
    el.appendChild(U().h(`<div class="card card-pad" style="margin-bottom:14px"><h3>ค่าใช้จ่ายรายเดือนแยกหมวด (อนุมัติแล้ว, บาท)</h3><div class="chart-box" style="height:300px"><canvas></canvas></div></div>`));
    const cv = el.querySelector('canvas');
    U().chart(cv, { type: 'bar', data: { labels: months.map(C().ymShort), datasets: cats.map((c, i) => ({ label: c, data: data.map(d => d[c]), backgroundColor: ['#0f766e', '#14b8a6', '#f97316', '#7c3aed', '#0369a1', '#64748b', '#be123c'][i % 7] })) },
      options: { maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } }, plugins: { legend: { labels: { boxWidth: 12 } } } } });
    el.appendChild(U().h(`<div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>หมวด</th>${months.map(m => `<th class="num">${esc(C().ymShort(m))}</th>`).join('')}<th class="num">รวม</th></tr></thead><tbody>
      ${cats.map(c => `<tr><td>${esc(c)}</td>${data.map(d => `<td class="num">${F().money(d[c])}</td>`).join('')}<td class="num"><b>${F().money(data.reduce((s, d) => s + d[c], 0))}</b></td></tr>`).join('')}</tbody>
      <tfoot><tr><td><b>รวม</b></td>${data.map(d => `<td class="num"><b>${F().money(cats.reduce((s, c) => s + d[c], 0))}</b></td>`).join('')}<td class="num"><b>${F().money(data.reduce((s, d) => s + cats.reduce((a, c) => a + d[c], 0), 0))}</b></td></tr></tfoot></table></div></div>`));
  }

  function render(el, params) {
    el.appendChild(U().h(`<div class="page-head"><div><h2>ค่าใช้จ่าย</h2><div class="sub">ทุกหมวดแยกสาขาและสายธุรกิจ (ในศูนย์ / Home Care / ส่วนกลาง) · หมวดและการจัดเป็นต้นทุนคงที่/ผันแปรตั้งค่าได้ที่ ตั้งค่าระบบ › การเงิน</div></div></div>`));
    el.appendChild(U().tabs([{ key: 'list', label: 'รายการค่าใช้จ่าย', render: listTab }, { key: 'summary', label: 'สรุปรายเดือนแยกหมวด', render: summaryTab }], params[0] || 'list', k => history.replaceState(null, '', '#/expenses/' + k)));
  }
  E.expenses = { detail, form };
  E.app.register({ key: 'expenses', phase: 4, render });
})(window.ECEMS);
