/* เมนู 22 — เอกสารและอนุมัติ: กล่องรออนุมัติ (ทุกประเภทเอกสาร), ประวัติการอนุมัติ, ทะเบียนเอกสาร Draft → Pending → Approved/Rejected/Cancelled
 * กติกา: อนุมัติตามวงเงินของผู้ใช้ · ผู้ขออนุมัติเอกสารของตนเองไม่ได้ · ไม่อนุมัติต้องระบุเหตุผล · ทุกขั้นตอนบันทึกใน Audit Log */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const brCode = id => (E.store.get('branches', id) || {}).code || 'HQ';
  const isApprover = () => ['super_admin', 'head_office', 'branch_manager'].includes(E.auth.role());
  const TYPE_LABEL = { expense: 'ค่าใช้จ่าย', payroll: 'งวดเงินเดือน', contract: 'สัญญาบริการ', contract_price_change: 'ปรับราคาสัญญา', purchase_request: 'ใบขอซื้อ', purchase_order: 'ใบสั่งซื้อ', document: 'เอกสาร' };

  /* เปิดเอกสารต้นทางของคำขออนุมัติ */
  function openDoc(a) {
    const S = E.store;
    if (a.docType === 'purchase_request') { const r = S.get('purchase_requests', a.docId); if (r) return E.purchasing.prDetail(r); }
    if (a.docType === 'purchase_order') { const r = S.get('purchase_orders', a.docId); if (r) return E.purchasing.poDetail(r); }
    if (a.docType === 'document') { const r = S.get('documents', a.docId); if (r) return docDetail(r); }
    if (['contract', 'contract_price_change'].includes(a.docType) && E.contracts) return E.contracts.view(a.docId);
    if (a.docType === 'expense' && E.expenses) return E.expenses.detail(a.docId);
    if (a.docType === 'payroll' && E.payroll) return E.payroll.detail(a.docId);
    E.ui.toast('ไม่พบเอกสารต้นทาง', 'warn');
  }
  /* อนุมัติ / ไม่อนุมัติ — ใช้ร่วมจากทุกเมนู */
  async function decide(a, approve) {
    const U = E.ui, F = E.fmt;
    let comment = '';
    if (approve) { if (!(await U.confirm(`อนุมัติ ${a.title}?`, { okLabel: 'อนุมัติ' }))) return; }
    else { comment = await U.promptText(`ไม่อนุมัติ: ${a.title}`, 'เหตุผลที่ไม่อนุมัติ', { required: true, danger: true, okLabel: 'ไม่อนุมัติ' }); if (comment == null) return; }
    try { E.svc.decideApproval(a.id, approve, comment); U.toast(approve ? 'อนุมัติแล้ว' : 'บันทึกไม่อนุมัติแล้ว', approve ? 'success' : 'warn'); E.app.route(); E.app.updateBell && E.app.updateBell(); }
    catch (e) { U.toast(e.message, 'error', 5000); }
    void F;
  }

  const apvColumns = (withDecision) => {
    const F = E.fmt, C = E.calc;
    return [
      { key: 'requestedAt', label: 'วันที่ส่ง', render: a => F.dateTime(a.requestedAt), sort: a => a.requestedAt || '', csv: a => a.requestedAt },
      { key: 'type', label: 'ประเภท', render: a => F.badge(TYPE_LABEL[a.docType] || a.docType, 'teal'), sort: a => a.docType, csv: a => TYPE_LABEL[a.docType] || a.docType },
      { key: 'title', label: 'รายการ', render: a => `${esc(a.title)}<div class="small muted">ผู้ขอ ${esc(a.requestedBy || '')}</div>`, csv: a => a.title },
      { key: 'branch', label: 'สาขา', render: a => esc(brCode(a.branchId)), csv: a => brCode(a.branchId) },
      { key: 'amount', label: 'จำนวนเงิน', align: 'right', render: a => a.amount ? F.money(a.amount) : '–', sort: a => a.amount || 0, csv: a => a.amount || 0 },
      ...(withDecision ? [
        { key: 'status', label: 'สถานะ', render: a => F.statusBadge('approvalStatus', a.status), csv: a => F.statusText('approvalStatus', a.status) },
        { key: 'decided', label: 'ผู้พิจารณา', render: a => a.decidedBy ? `${esc(a.decidedBy)}<div class="small muted">${F.dateTime(a.decidedAt)}</div>` : '–', csv: a => a.decidedBy || '' },
        { key: 'comment', label: 'ความเห็น', render: a => esc(a.comment || ''), csv: a => a.comment || '' }
      ] : [
        { key: 'rule', label: 'ผู้มีสิทธิ์อนุมัติ', render: a => `<span class="small">${esc(C.approverRule(a))}</span>`, sortable: false, csv: a => C.approverRule(a) },
        { key: 'age', label: 'รอมาแล้ว', align: 'right', render: a => { const d = F.daysBetween((a.requestedAt || '').slice(0, 10), F.today()); return d > 2 ? F.badge(d + ' วัน', 'warn') : d + ' วัน'; }, sort: a => a.requestedAt, csv: a => F.daysBetween((a.requestedAt || '').slice(0, 10), F.today()) }
      ])
    ];
  };

  function inboxTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth, C = E.calc;
    const u = A.user() || {};
    const approver = ['super_admin', 'head_office', 'branch_manager'].includes(u.role);
    const mine = C.myApprovals();
    const others = S.all('approvals').filter(a => a.status === 'pending' && A.inScope(a.branchId) && !mine.includes(a) && (approver || a.requestedById === u.id));
    el.appendChild(U.h(`<p class="small muted">วงเงินอนุมัติของคุณ: <b>${u.role === 'super_admin' ? 'ไม่จำกัด' : ['head_office', 'branch_manager'].includes(u.role) ? F.money(u.approvalLimit || 0) + ' บาท' : 'ไม่มีสิทธิ์อนุมัติ'}</b>${u.role === 'branch_manager' ? ' (เฉพาะสาขาตน)' : ''} · สัญญาบริการที่ส่วนลดเกินเกณฑ์อนุมัติได้เฉพาะสำนักงานใหญ่ · ผู้ขออนุมัติเอกสารของตนเองไม่ได้</p>`));
    if (!approver) el.appendChild(U.h('<p class="small muted">บทบาทของคุณไม่มีสิทธิ์อนุมัติ — แสดงเฉพาะคำขอที่คุณส่ง</p>'));
    else el.appendChild(U.h(`<h3>รออนุมัติโดยคุณ (${mine.length})</h3>`));
    if (approver) 
    el.appendChild(U.table({
      columns: apvColumns(false), rows: () => mine, searchFn: a => a.title + ' ' + a.requestedBy, defaultSort: 'requestedAt', exportName: 'รออนุมัติ', onRowClick: openDoc, emptyText: 'ไม่มีเอกสารรอคุณอนุมัติ 🎉',
      filters: [{ key: 'docType', label: 'ประเภท', options: Object.entries(TYPE_LABEL).map(([value, label]) => ({ value, label })) }],
      actions: a => [{ label: 'เปิด', onClick: () => openDoc(a) }, { label: 'ไม่อนุมัติ', cls: 'danger', onClick: () => decide(a, false) }, { label: 'อนุมัติ', cls: 'primary', onClick: () => decide(a, true) }]
    }));
    if (others.length || !approver) {
      el.appendChild(U.h(`<h3 style="margin-top:18px">${approver ? 'รออนุมัติโดยผู้อื่น' : 'คำขอของฉันที่รออนุมัติ'} (${others.length})</h3>`));
      el.appendChild(U.table({ columns: apvColumns(false).concat([{ key: 'why', label: 'เหตุที่คุณอนุมัติไม่ได้', render: a => `<span class="small muted">${esc(C.canDecide(a).why || '')}</span>`, sortable: false, csv: a => C.canDecide(a).why || '' }]),
        rows: () => others, searchFn: a => a.title, defaultSort: 'requestedAt', exportName: 'รออนุมัติโดยผู้อื่น', onRowClick: openDoc }));
    }
  }
  function historyTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth;
    el.appendChild(U.table({
      columns: apvColumns(true), rows: () => S.all('approvals').filter(a => (A.inScope(a.branchId) || (!a.branchId && A.isHQ())) && (isApprover() || a.requestedById === (A.user() || {}).id)),
      searchFn: a => [a.title, a.requestedBy, a.decidedBy, a.comment].join(' '), defaultSort: 'requestedAt', defaultDir: 'desc', exportName: 'ประวัติการอนุมัติ', onRowClick: openDoc,
      filters: [{ key: 'status', label: 'สถานะ', options: F.options(F.labels.approvalStatus) }, { key: 'docType', label: 'ประเภท', options: Object.entries(TYPE_LABEL).map(([value, label]) => ({ value, label })) },
        ...(A.scopeIds() ? [] : [{ key: 'branchId', label: 'สาขา', options: A.allowedBranches().map(b => ({ value: b.id, label: b.code })) }])]
    }));
  }

  /* ---------- ทะเบียนเอกสาร ---------- */
  function docForm(d) {
    const F = E.fmt, U = E.ui, A = E.auth;
    U.formModal({
      title: d ? `แก้ไขเอกสาร ${d.code}` : 'สร้างเอกสาร', size: 'lg',
      values: d ? JSON.parse(JSON.stringify(d)) : { branchId: U.branchOne(), date: F.today(), docType: 'other', amount: 0 },
      fields: [
        { key: 'docType', label: 'ประเภทเอกสาร', type: 'select', required: true, options: F.options(F.labels.docType).filter(o => !['purchase_request', 'purchase_order', 'contract', 'contract_price_change'].includes(o.value)), help: 'ใบขอซื้อ/ใบสั่งซื้อสร้างที่เมนูจัดซื้อ · สัญญาบริการสร้างที่เมนูรายรับ' },
        { key: 'branchId', label: 'สาขา', type: 'select', required: true, options: A.allowedBranches().filter(b => b.status === 'active').map(b => ({ value: b.id, label: b.name })) },
        { key: 'title', label: 'ชื่อเอกสาร', required: true, full: true },
        { key: 'date', label: 'วันที่เอกสาร', type: 'date', required: true }, { key: 'refNo', label: 'เลขที่อ้างอิงภายนอก' },
        { key: 'amount', label: 'จำนวนเงิน (ถ้ามี — ใช้กำหนดผู้มีสิทธิ์อนุมัติ)', type: 'money', min: 0 },
        { key: 'description', label: 'รายละเอียด', type: 'textarea', full: true },
        U.filesField('attachments', 'ไฟล์เอกสาร')
      ],
      saveLabel: 'บันทึก (Draft)',
      onSave: v => { const r = E.svc.saveDocument(v, d); U.toast(`บันทึก ${r.code} แล้ว (Draft)`); E.app.route(); setTimeout(() => docDetail(E.store.get('documents', r.id)), 60); }
    });
  }
  function docDetail(d) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth, C = E.calc;
    const a = S.first('approvals', x => x.docId === d.id && x.status === 'pending');
    const m = U.modal({
      title: `${F.statusText('docType', d.docType)} ${d.code}`, size: 'lg',
      body: `<dl class="kv"><dt>สถานะ</dt><dd>${F.statusBadge('docStatus', d.status)}</dd><dt>ชื่อเอกสาร</dt><dd><b>${esc(d.title)}</b></dd>
        <dt>สาขา / วันที่</dt><dd>${esc((S.get('branches', d.branchId) || {}).name || '')} · ${F.date(d.date)}</dd><dt>เลขอ้างอิง</dt><dd>${esc(d.refNo || '–')}</dd>
        <dt>จำนวนเงิน</dt><dd>${d.amount ? F.money(d.amount) + ' บาท' : '–'}</dd><dt>รายละเอียด</dt><dd>${esc(d.description || '–')}</dd>
        <dt>ผู้อนุมัติ</dt><dd>${esc(d.approvedBy || '–')}</dd>${d.cancelReason ? `<dt>เหตุผลยกเลิก</dt><dd>${esc(d.cancelReason)}</dd>` : ''}<dt>ไฟล์</dt><dd>${U.attachmentsHtml(d.attachments)}</dd></dl>
        ${a ? `<div class="alert warn" style="margin:10px 0">รออนุมัติ: ${esc(C.approverRule(a))}${C.canDecide(a).ok ? '' : ` — คุณอนุมัติไม่ได้: ${esc(C.canDecide(a).why)}`}</div>` : ''}
        <h3>ประวัติการดำเนินการ</h3><ul class="timeline">${(d.history || []).slice().reverse().map(x => `<li><span class="small muted">${F.dateTime(x.at)}</span> <b>${esc(x.action)}</b> — ${esc(x.by)}${x.note ? `<div class="small">${esc(x.note)}</div>` : ''}</li>`).join('')}</ul>`,
      footer: [{ label: 'ปิดหน้าต่าง', onClick: x => x.close() }]
    });
    const foot = m.el.querySelector('.modal-foot');
    const add = (label, cls, fn) => { const b = U.h(`<button class="btn ${cls}">${esc(label)}</button>`); b.addEventListener('click', () => { m.close(); fn(); }); foot.insertBefore(b, foot.lastElementChild); };
    const ed = A.can('documents', 'edit');
    add('พิมพ์ / PDF', 'ghost', () => U.printDoc(`${d.code} ${d.title}`, `<h1>${esc(F.statusText('docType', d.docType))}</h1><table class="kv"><tr><td>เลขที่</td><td>${esc(d.code)}</td></tr><tr><td>ชื่อเอกสาร</td><td>${esc(d.title)}</td></tr><tr><td>วันที่</td><td>${F.date(d.date)}</td></tr><tr><td>สาขา</td><td>${esc((S.get('branches', d.branchId) || {}).name || '')}</td></tr><tr><td>จำนวนเงิน</td><td>${d.amount ? F.money(d.amount) + ' บาท' : '–'}</td></tr><tr><td>สถานะ</td><td>${esc(F.statusText('docStatus', d.status))}</td></tr><tr><td>รายละเอียด</td><td>${esc(d.description || '')}</td></tr></table>
      <h3>ประวัติ</h3><table><thead><tr><th>เวลา</th><th>การดำเนินการ</th><th>โดย</th><th>หมายเหตุ</th></tr></thead><tbody>${(d.history || []).map(x => `<tr><td>${F.dateTime(x.at)}</td><td>${esc(x.action)}</td><td>${esc(x.by)}</td><td>${esc(x.note || '')}</td></tr>`).join('')}</tbody></table><div class="sign"><div>ผู้จัดทำ</div><div>ผู้อนุมัติ ${esc(d.approvedBy || '')}</div></div>`));
    if (ed && d.status !== 'cancelled') add('ยกเลิกเอกสาร', 'danger', async () => { const r = await U.promptText(`ยกเลิก ${d.code}`, 'เหตุผล', { required: true }); if (r == null) return; try { E.svc.cancelDocument(d.id, r); U.toast('ยกเลิกแล้ว — ยังเก็บประวัติไว้'); E.app.route(); } catch (e) { U.toast(e.message, 'error'); } });
    if (ed && ['draft', 'rejected'].includes(d.status)) {
      add('แก้ไข', '', () => docForm(d));
      add('ส่งขออนุมัติ', 'primary', () => { try { E.svc.submitDocument(d.id); U.toast(`ส่ง ${d.code} ขออนุมัติแล้ว`); E.app.route(); } catch (e) { U.toast(e.message, 'error'); } });
    }
    if (a && C.canDecide(a).ok) { add('ไม่อนุมัติ', 'danger', () => decide(a, false)); add('อนุมัติ', 'primary', () => decide(a, true)); }
  }
  function registerTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth;
    if (A.can('documents', 'edit')) { const b = U.h('<div class="row" style="margin-bottom:10px"><button class="btn primary">+ สร้างเอกสาร</button></div>'); b.querySelector('button').addEventListener('click', () => docForm(null)); el.appendChild(b); }
    /* รวมเอกสารจากโมดูลอื่นในทะเบียนเดียว (อ่านอย่างเดียว เปิดไปยังเมนูต้นทาง) */
    const rows = () => [
      ...S.all('documents').filter(d => A.inScope(d.branchId)).map(d => ({ src: 'doc', rec: d, code: d.code, docType: d.docType, title: d.title, branchId: d.branchId, date: d.date, amount: d.amount, status: d.status })),
      ...S.all('purchase_requests').filter(d => A.can('purchasing', 'view') && A.inScope(d.branchId)).map(d => ({ src: 'pr', rec: d, code: d.code, docType: 'purchase_request', title: d.reason, branchId: d.branchId, date: d.date, amount: d.total, status: { draft: 'draft', pending: 'pending', approved: 'approved', ordered: 'approved', rejected: 'rejected', cancelled: 'cancelled' }[d.status] })),
      ...S.all('purchase_orders').filter(d => A.can('purchasing', 'view') && A.inScope(d.branchId)).map(d => ({ src: 'po', rec: d, code: d.code, docType: 'purchase_order', title: (S.get('suppliers', d.supplierId) || {}).name || '', branchId: d.branchId, date: d.orderDate, amount: d.total, status: { draft: 'draft', pending: 'pending', rejected: 'rejected', cancelled: 'cancelled' }[d.status] || 'approved' }))
    ];
    el.appendChild(U.table({
      columns: [
        { key: 'code', label: 'เลขที่' }, { key: 'date', label: 'วันที่', render: r => F.date(r.date), sort: r => r.date },
        { key: 'docType', label: 'ประเภท', render: r => esc(F.statusText('docType', r.docType)), csv: r => F.statusText('docType', r.docType) },
        { key: 'title', label: 'ชื่อ/รายละเอียด', render: r => esc(r.title), csv: r => r.title },
        { key: 'branch', label: 'สาขา', render: r => esc(brCode(r.branchId)), csv: r => brCode(r.branchId) },
        { key: 'amount', label: 'จำนวนเงิน', align: 'right', render: r => r.amount ? F.money(r.amount) : '–', sort: r => r.amount || 0, csv: r => r.amount || 0 },
        { key: 'status', label: 'สถานะ', render: r => F.statusBadge('docStatus', r.status), csv: r => F.statusText('docStatus', r.status) }
      ],
      rows, searchFn: r => [r.code, r.title, F.statusText('docType', r.docType)].join(' '), defaultSort: 'date', defaultDir: 'desc', exportName: 'ทะเบียนเอกสาร',
      filters: [{ key: 'docType', label: 'ประเภท', options: F.options(F.labels.docType) }, { key: 'status', label: 'สถานะ', options: F.options(F.labels.docStatus) },
        ...(A.scopeIds() ? [] : [{ key: 'branchId', label: 'สาขา', options: A.allowedBranches().map(b => ({ value: b.id, label: b.code })) }])],
      onRowClick: r => r.src === 'doc' ? docDetail(r.rec) : r.src === 'pr' ? E.purchasing.prDetail(r.rec) : E.purchasing.poDetail(r.rec)
    }));
  }

  function render(el, params) {
    const U = E.ui, C = E.calc;
    const n = C.myApprovals().length;
    el.appendChild(U.h('<div class="page-head"><div><h2>เอกสารและอนุมัติ</h2><div class="sub">กล่องอนุมัติรวมทุกประเภทเอกสาร · อนุมัติตามวงเงิน · ทะเบียนเอกสาร Draft → Pending Approval → Approved / Rejected / Cancelled</div></div></div>'));
    el.appendChild(U.tabs([
      { key: 'inbox', label: isApprover() ? `รออนุมัติของฉัน${n ? ` (${n})` : ''}` : 'คำขอของฉัน', render: inboxTab },
      { key: 'register', label: 'ทะเบียนเอกสาร', render: registerTab },
      { key: 'history', label: 'ประวัติการอนุมัติ', render: historyTab }
    ], E.app.pickTab('documents', params, 'inbox'), k => E.app.setTab('documents', k)));
  }
  E.approvals = { decide, openDoc };
  E.documents = { docDetail, docForm };
  E.app.register({ key: 'documents', phase: 3, render });
})(window.ECEMS);
