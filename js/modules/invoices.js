/* เมนู 17 — รายรับ (Phase 4): ใบแจ้งหนี้ประจำงวด/เฉพาะครั้ง, รับชำระ + ใบเสร็จ, ยอดค้างชำระ/อายุหนี้, เงินมัดจำ
 * แท็บเหล่านี้ถูกเรียกจาก revenue.js · เอกสารที่ออกแล้วไม่ลบ — ยกเลิก (Void) พร้อมเหตุผลเท่านั้น */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const IV = {};
  const canEdit = () => E.auth.can('revenue', 'edit');
  const S = () => E.store, F = () => E.fmt, C = () => E.calc, U = () => E.ui, A = () => E.auth;
  const inScope = r => A().inScope(r.branchId) && A().allowedBranches().some(b => b.id === r.branchId);
  const pt = id => S().get('patients', id);
  const pName = id => { const p = pt(id); return p ? F().personName(p) : '–'; };
  const brCode = id => id ? ((S().get('branches', id) || {}).code || '') : 'สนญ.';
  const tryDo = (fn, okMsg) => { try { const r = fn(); if (okMsg) U().toast(typeof okMsg === 'function' ? okMsg(r) : okMsg); E.app.route(); return r; } catch (e) { U().alertBox(e.message, 'ทำรายการไม่สำเร็จ'); return null; } };
  const ymOptions = (n = 12) => { const cur = C().ym(F().today()); return Array.from({ length: n }, (_, i) => { const ym = C().addYm(cur, -i); return { value: ym, label: C().ymLabel(ym) }; }); };
  const branchOpts = () => A().allowedBranches().filter(b => A().inScope(b.id)).map(b => ({ value: b.id, label: b.code }));
  const statusHtml = inv => {
    const st = C().invStatus(inv), od = C().invOverdueDays(inv);
    return F().statusBadge('invoiceStatus', st) + (od > 0 ? ` <span class="badge tone-danger">เกินกำหนด ${od} วัน</span>` : '');
  };
  const payerOf = inv => { const c = S().get('patient_contracts', inv.contractId); return { name: inv.payer || (c && c.payerName) || pName(inv.patientId), phone: (c && c.payerPhone) || '', address: (c && c.payerAddress) || '' }; };

  /* ---------- ตารางรายการในใบแจ้งหนี้ ---------- */
  const linesHtml = inv => `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>ประเภท</th><th>รายละเอียด</th><th class="num">จำนวน</th><th class="num">ราคา/หน่วย</th><th class="num">จำนวนเงิน</th></tr></thead><tbody>
    ${(inv.lines || []).map(l => `<tr><td>${esc(l.type)}</td><td>${esc(l.desc)}</td><td class="num">${F().money(l.qty)}</td><td class="num">${F().money(l.price)}</td><td class="num">${F().money(l.amount)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td colspan="4" class="right">รวม</td><td class="num">${F().money(inv.subtotal != null ? inv.subtotal : inv.total)}</td></tr>
    ${Number(inv.discount) ? `<tr><td colspan="4" class="right">ส่วนลด</td><td class="num">−${F().money(inv.discount)}</td></tr>` : ''}
    <tr><td colspan="4" class="right"><b>ยอดสุทธิ</b></td><td class="num"><b>${F().money(inv.total)}</b></td></tr></tfoot></table></div>`;

  /* ---------- พิมพ์ใบแจ้งหนี้ / ใบเสร็จ ---------- */
  IV.printInvoice = inv => {
    const p = pt(inv.patientId), pay = payerOf(inv), br = S().get('branches', inv.branchId) || {};
    U().printDoc(`ใบแจ้งหนี้ ${inv.code}`, `<h1>ใบแจ้งหนี้ (Invoice)${inv.status === 'cancelled' ? ' — ยกเลิกแล้ว' : ''}</h1>
      <table class="kv"><tr><td>เลขที่</td><td>${esc(inv.code)}</td></tr><tr><td>วันที่ออก / ครบกำหนด</td><td>${F().date(inv.issueDate)} / ${F().date(inv.dueDate)}</td></tr>
      <tr><td>สาขา</td><td>${esc(br.name || '')}</td></tr><tr><td>ผู้รับบริการ</td><td>${esc(p ? F().personName(p) + ' (' + p.code + ')' : '')}</td></tr>
      <tr><td>ผู้ชำระเงิน</td><td>${esc(pay.name)} ${pay.phone ? 'โทร ' + esc(F().phone ? F().phone(pay.phone) : pay.phone) : ''}<br>${esc(pay.address)}</td></tr>
      <tr><td>งวด</td><td>${esc(inv.kind === 'oneoff' ? 'เฉพาะครั้ง' : C().ymLabel(inv.period))}</td></tr></table>
      <table><thead><tr><th>รายละเอียด</th><th class="num">จำนวน</th><th class="num">ราคา/หน่วย</th><th class="num">จำนวนเงิน</th></tr></thead><tbody>
      ${(inv.lines || []).map(l => `<tr><td>${esc(l.desc)}</td><td class="num">${F().money(l.qty)}</td><td class="num">${F().money(l.price)}</td><td class="num">${F().money(l.amount)}</td></tr>`).join('')}
      ${Number(inv.discount) ? `<tr><td colspan="3" class="num">ส่วนลด</td><td class="num">−${F().money(inv.discount)}</td></tr>` : ''}
      <tr><td colspan="3" class="num"><b>ยอดสุทธิ</b></td><td class="num"><b>${F().money(inv.total)}</b></td></tr>
      <tr><td colspan="3" class="num">ชำระแล้ว</td><td class="num">${F().money(C().invPaid(inv))}</td></tr>
      <tr><td colspan="3" class="num"><b>คงค้าง</b></td><td class="num"><b>${F().money(C().invBalance(inv))}</b></td></tr></tbody></table>
      ${inv.note ? `<p>หมายเหตุ: ${esc(inv.note)}</p>` : ''}<div class="sign"><div>ผู้ออกเอกสาร</div><div>ผู้รับเอกสาร</div></div>`);
  };
  IV.printReceipt = (inv, p) => {
    const pay = payerOf(inv), pat = pt(inv.patientId), br = S().get('branches', inv.branchId) || {};
    U().printDoc(`ใบเสร็จรับเงิน ${p.no}`, `<h1>ใบเสร็จรับเงิน (Receipt)${p.void ? ' — ยกเลิกแล้ว' : ''}</h1>
      <table class="kv"><tr><td>เลขที่ใบเสร็จ</td><td>${esc(p.no)}</td></tr><tr><td>วันที่รับเงิน</td><td>${F().date(p.date)}</td></tr>
      <tr><td>ได้รับเงินจาก</td><td>${esc(pay.name)}</td></tr><tr><td>ค่าบริการของ</td><td>${esc(pat ? F().personName(pat) : '')} · ${esc(br.name || '')}</td></tr>
      <tr><td>ชำระตามใบแจ้งหนี้</td><td>${esc(inv.code)} (ยอดสุทธิ ${F().money(inv.total)} บาท)</td></tr>
      <tr><td>จำนวนเงิน</td><td><b>${F().money(p.amount)} บาท</b></td></tr><tr><td>วิธีชำระ</td><td>${esc(p.method)}${p.ref ? ' · ' + esc(p.ref) : ''}</td></tr>
      ${p.void ? `<tr><td>ยกเลิก</td><td>${esc(p.voidReason || '')}</td></tr>` : ''}</table><div class="sign"><div>ผู้รับเงิน</div><div>ผู้จ่ายเงิน</div></div>`);
  };

  /* ---------- รายละเอียดใบแจ้งหนี้ ---------- */
  IV.detail = id => {
    const inv = S().get('revenue', id);
    if (!inv) return;
    const c = S().get('patient_contracts', inv.contractId), pay = payerOf(inv), bal = C().invBalance(inv);
    const pays = inv.payments || [];
    const body = U().h(`<div><dl class="kv"><dt>สถานะ</dt><dd>${statusHtml(inv)}</dd>
      <dt>ผู้รับบริการ</dt><dd><a href="#/patients/${esc(inv.patientId)}">${esc(pName(inv.patientId))}</a> · ${esc(brCode(inv.branchId))} · ${esc(F().labels.businessLine[inv.businessLine] || '')}</dd>
      <dt>สัญญาอ้างอิง</dt><dd>${c ? esc(c.code) : '–'}</dd><dt>ผู้ชำระเงิน</dt><dd>${esc(pay.name)}${pay.phone ? ' · ' + esc(pay.phone) : ''}</dd>
      <dt>ประเภท / งวด</dt><dd>${esc(F().labels.invoiceKind[inv.kind] || '')} · ${esc(C().ymLabel(inv.period))}</dd>
      <dt>วันที่ออก / ครบกำหนด</dt><dd>${F().date(inv.issueDate)} / ${F().date(inv.dueDate)}</dd>
      ${inv.note ? `<dt>หมายเหตุ</dt><dd>${esc(inv.note)}</dd>` : ''}
      ${inv.status === 'cancelled' ? `<dt>เหตุผลยกเลิก</dt><dd>${esc(inv.cancelReason || '')} <span class="small muted">โดย ${esc(inv.cancelledBy || '')}</span></dd>` : ''}</dl>
      ${linesHtml(inv)}
      <div class="grid grid-kpi" style="margin:12px 0">${U().kpi('ยอดสุทธิ', F().money(inv.total))}${U().kpi('ชำระแล้ว', F().money(C().invPaid(inv)))}${U().kpi('คงค้าง', F().money(bal), '', bal > 0 ? 'warn' : '')}</div>
      <h3>การรับชำระ</h3>${pays.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>ใบเสร็จ</th><th>วันที่</th><th>วิธีชำระ</th><th class="num">จำนวนเงิน</th><th>สถานะ</th><th></th></tr></thead><tbody>
      ${pays.map(p => `<tr><td>${esc(p.no)}</td><td>${F().date(p.date)}</td><td>${esc(p.method)}${p.ref ? `<div class="small muted">${esc(p.ref)}</div>` : ''}</td><td class="num">${F().money(p.amount)}</td>
        <td>${p.void ? `${F().badge('ยกเลิก', 'muted')}<div class="small muted">${esc(p.voidReason || '')}</div>` : F().badge('ใช้ได้', 'success')}</td>
        <td class="actions"><button type="button" class="btn sm ghost" data-print="${esc(p.no)}">พิมพ์ใบเสร็จ</button>${!p.void && canEdit() ? `<button type="button" class="btn sm danger" data-void="${esc(p.no)}">ยกเลิก</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">ยังไม่มีการรับชำระ</p>'}</div>`);
    const footer = [{ label: 'ปิด', onClick: m => m.close() }, { label: 'พิมพ์ใบแจ้งหนี้ / PDF', onClick: () => IV.printInvoice(S().get('revenue', id)) }];
    if (canEdit() && inv.status !== 'cancelled') {
      footer.push({ label: 'ยกเลิก (Void)', cls: 'danger', onClick: async m => {
        const r = await U().promptText(`ยกเลิกใบแจ้งหนี้ ${inv.code}`, 'เหตุผลการยกเลิก', { danger: true, okLabel: 'ยืนยันยกเลิก' });
        if (r == null) return;
        if (tryDo(() => E.svc.cancelInvoice(id, r), 'ยกเลิกใบแจ้งหนี้แล้ว')) m.close();
      } });
      if (bal > 0) footer.push({ label: 'รับชำระ', cls: 'primary', onClick: m => { m.close(); IV.paymentForm(id); } });
    }
    const m = U().modal({ title: `ใบแจ้งหนี้ ${inv.code}`, size: 'lg', body, footer });
    body.querySelectorAll('[data-print]').forEach(b => b.addEventListener('click', () => IV.printReceipt(inv, pays.find(p => p.no === b.dataset.print))));
    body.querySelectorAll('[data-void]').forEach(b => b.addEventListener('click', async () => {
      const r = await U().promptText(`ยกเลิกใบเสร็จ ${b.dataset.void}`, 'เหตุผลการยกเลิก', { danger: true, okLabel: 'ยืนยันยกเลิก' });
      if (r == null) return;
      if (tryDo(() => E.svc.voidPayment(id, b.dataset.void, r), 'ยกเลิกใบเสร็จแล้ว')) { m.close(); IV.detail(id); }
    }));
  };

  /* ---------- รับชำระ ---------- */
  IV.paymentForm = id => {
    const inv = S().get('revenue', id), bal = C().invBalance(inv), dep = C().depositBalance(inv.patientId);
    const methods = S().settings().paymentMethods.map(x => ({ value: x, label: x }));
    if (dep > 0) methods.push({ value: 'หักเงินมัดจำ', label: `หักเงินมัดจำ (คงเหลือ ${F().money(dep)} บาท)` });
    U().formModal({
      title: `รับชำระ ${inv.code} — ${pName(inv.patientId)}`, size: 'md', saveLabel: 'บันทึกและออกใบเสร็จ',
      intro: `<div class="alert info">ยอดคงค้าง <b>${F().money(bal)}</b> บาท · รับชำระบางส่วนได้ (หลายงวด)</div>`,
      values: { date: F().today(), amount: bal, method: methods[0].value },
      fields: [
        { key: 'date', label: 'วันที่รับเงิน', type: 'date', required: true },
        { key: 'amount', label: 'จำนวนเงิน (บาท)', type: 'money', required: true, min: 0.01 },
        { key: 'method', label: 'วิธีชำระ', type: 'select', required: true, options: methods },
        { key: 'ref', label: 'เลขอ้างอิง (เลขที่โอน/เช็ค)' },
        { key: 'note', label: 'หมายเหตุ', type: 'textarea', full: true }
      ],
      onSave: v => {
        const r = E.svc.receivePayment(id, v);
        const p = r.payments[r.payments.length - 1];
        U().toast(`รับชำระแล้ว — ใบเสร็จ ${p.no}`);
        E.app.route();
        setTimeout(() => IV.detail(id), 50);
      }
    });
  };

  /* ---------- ตัวแก้ไขรายการ (ใบแจ้งหนี้เฉพาะครั้ง) ---------- */
  function linesEditor(vals) {
    const types = F().labels.revenueType;
    const items = S().all('service_items').filter(s => s.status !== 'inactive');
    const box = U().h(`<div><div style="overflow:auto"><table class="tbl lines-table"><thead><tr><th style="width:150px">ประเภทรายรับ</th><th style="min-width:200px">รายละเอียด</th><th class="num" style="width:80px">จำนวน</th><th class="num" style="width:110px">ราคา/หน่วย</th><th class="num" style="width:110px">จำนวนเงิน</th><th></th></tr></thead><tbody></tbody>
      <tfoot><tr><td colspan="4" class="right"><b>รวม</b></td><td class="num"><b class="sum">0.00</b></td><td></td></tr></tfoot></table></div>
      <div class="row" style="margin-top:6px"><button type="button" class="btn sm add">+ เพิ่มรายการ</button><select class="pick" style="width:auto"><option value="">+ เพิ่มจากรายการบริการ…</option>${items.map(s => `<option value="${esc(s.id)}">${esc(s.name)} (${F().money(s.price)})</option>`).join('')}</select></div></div>`);
    const tb = box.querySelector('tbody');
    const recalc = () => { let sum = 0; tb.querySelectorAll('tr').forEach(tr => { const a = (Number(tr.querySelector('.q').value) || 0) * (Number(tr.querySelector('.p').value) || 0); tr.querySelector('.a').textContent = F().money(a); sum += a; }); box.querySelector('.sum').textContent = F().money(sum); };
    const add = l => {
      const tr = U().h(`<tr><td><select class="t">${types.map(t => `<option ${t === l.type ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></td><td><input class="d" value="${esc(l.desc || '')}"></td>
        <td><input class="q" type="number" min="0" step="1" value="${l.qty == null ? 1 : l.qty}" style="text-align:right"></td><td><input class="p" type="number" min="0" step="0.01" value="${l.price == null ? '' : l.price}" style="text-align:right"></td>
        <td class="num a"></td><td><button type="button" class="btn sm danger">ลบ</button></td></tr>`);
      tr.querySelector('.danger').addEventListener('click', () => { tr.remove(); recalc(); });
      tr.addEventListener('input', recalc);
      tb.appendChild(tr); recalc();
    };
    (vals.lines && vals.lines.length ? vals.lines : [{}]).forEach(add);
    box.querySelector('.add').addEventListener('click', () => add({}));
    box.querySelector('.pick').addEventListener('change', e => { const s = S().get('service_items', e.target.value); if (s) add({ type: s.revenueType, desc: s.name, qty: 1, price: s.price }); e.target.value = ''; });
    return box;
  }
  const readLines = box => Array.from(box.querySelectorAll('tbody tr')).map(tr => ({ type: tr.querySelector('.t').value, desc: tr.querySelector('.d').value.trim(), qty: Number(tr.querySelector('.q').value) || 0, price: Number(tr.querySelector('.p').value) || 0 }));

  IV.oneoffForm = patientId => {
    const patients = S().all('patients').filter(p => inScope(p)).sort((a, b) => F().personName(a).localeCompare(F().personName(b), 'th'));
    U().formModal({
      title: 'ออกใบแจ้งหนี้เฉพาะครั้ง', size: 'lg', saveLabel: 'ออกใบแจ้งหนี้',
      intro: '<p class="small muted">ใช้สำหรับบริการเสริมแบบใช้จริง ค่ายา ค่าเวชภัณฑ์ หรือค่าบริการอื่นที่ไม่อยู่ในใบแจ้งหนี้ประจำงวด</p>',
      values: { patientId: patientId || '', issueDate: F().today(), businessLine: 'residential', lines: [] },
      fields: v => [
        { key: 'patientId', label: 'ผู้สูงอายุ / ลูกค้า', type: 'select', required: true, rebuild: true, readonly: !!patientId, options: patients.map(p => ({ value: p.id, label: `${F().personName(p)} (${p.code} · ${brCode(p.branchId)})` })) },
        { key: 'contractId', label: 'สัญญาอ้างอิง', type: 'select', options: () => S().all('patient_contracts').filter(c => c.patientId === v.patientId && ['active', 'ended'].includes(c.status)).map(c => ({ value: c.id, label: `${c.code} (${F().labels.businessLine[c.businessLine]})` })) },
        { key: 'businessLine', label: 'สายธุรกิจ', type: 'select', required: true, options: F().options(F().labels.businessLine) },
        { key: 'issueDate', label: 'วันที่ออก', type: 'date', required: true },
        { key: 'dueDate', label: 'วันครบกำหนด', type: 'date', help: 'เว้นว่าง = ตามเครดิตเทอมในสัญญา (ไม่มีสัญญา 7 วัน)' },
        { key: 'lines', label: 'รายการ', type: 'custom', full: true, render: linesEditor, read: readLines },
        { key: 'discount', label: 'ส่วนลด (บาท)', type: 'money', min: 0 },
        { key: 'note', label: 'หมายเหตุ', type: 'textarea' }
      ],
      onSave: v => { const r = E.svc.createInvoice(v); U().toast(`ออกใบแจ้งหนี้ ${r.code} แล้ว`); E.app.route(); setTimeout(() => IV.detail(r.id), 50); }
    });
  };

  /* ---------- ออกใบแจ้งหนี้ประจำงวด (ตัวอย่างก่อนยืนยัน) ---------- */
  IV.generate = () => {
    const brs = A().allowedBranches().filter(b => b.status === 'active' && A().inScope(b.id));
    if (!brs.length) return U().toast('ไม่มีสาขาที่เลือกได้', 'error');
    const st = { branchId: U().branchOne() || brs[0].id, period: C().ym(F().today()), issueDate: F().today() };
    const body = U().h(`<div><div class="form-grid" style="margin-bottom:10px">
      <div class="field"><label class="lbl">สาขา</label><select class="g-br">${brs.map(b => `<option value="${esc(b.id)}" ${b.id === st.branchId ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>
      <div class="field"><label class="lbl">งวด</label><input type="month" class="g-ym" value="${st.period}"></div>
      <div class="field"><label class="lbl">วันที่ออกเอกสาร</label><input type="date" class="g-dt" value="${st.issueDate}"></div></div>
      <div class="alert info small">ระบบดึงจากสัญญาที่มีผล: ราคาตกลง (คิดตามสัดส่วนวันเมื่อเข้า/ออกกลางเดือน) + บริการเสริมประจำ + งาน Home Care ที่เสร็จสิ้นและยังไม่เรียกเก็บ − ส่วนลด · สัญญาที่ออกใบแจ้งหนี้งวดนี้แล้วจะถูกข้าม (ป้องกันออกซ้ำ)</div>
      <div class="g-prev"></div></div>`);
    let rows = [];
    const draw = () => {
      rows = C().periodInvoicePreview(st.branchId, st.period);
      const box = body.querySelector('.g-prev');
      const ok = rows.filter(r => !r.skip);
      box.innerHTML = rows.length ? `<div class="tbl-wrap" style="max-height:48vh;overflow:auto"><table class="tbl"><thead><tr><th><input type="checkbox" class="g-all" checked aria-label="เลือกทั้งหมด"></th><th>ผู้สูงอายุ / ลูกค้า</th><th>สัญญา</th><th>รายการ</th><th class="num">รวม</th><th class="num">ส่วนลด</th><th class="num">ยอดสุทธิ</th></tr></thead><tbody>
        ${rows.map((r, i) => `<tr class="${r.skip ? 'muted' : ''}"><td>${r.skip ? '' : `<input type="checkbox" class="g-ck" data-i="${i}" checked>`}</td><td>${esc(r.name || F().personName(r.patient))}</td><td>${esc(r.contract.code)}<div class="small muted">${esc(F().labels.businessLine[r.contract.businessLine])}</div></td>
          <td>${r.skip ? `<span class="badge tone-muted">${esc(r.skip)}</span>` : r.lines.map(l => `<div class="small">${esc(l.desc)} — ${F().money(l.amount)}</div>`).join('') + (r.notes.length ? `<div class="small" style="color:var(--warn)">${esc(r.notes.join(' · '))}</div>` : '')}</td>
          <td class="num">${r.skip ? '' : F().money(r.subtotal)}</td><td class="num">${r.skip ? '' : F().money(r.discount)}</td><td class="num"><b>${r.skip ? '' : F().money(r.total)}</b></td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="6" class="right">รวม ${ok.length} ใบ</td><td class="num"><b class="g-sum">${F().money(ok.reduce((s, r) => s + r.total, 0))}</b></td></tr></tfoot></table></div>` : '<div class="empty">ไม่มีสัญญาที่ต้องเรียกเก็บในงวดนี้</div>';
      const upd = () => { const sel = Array.from(box.querySelectorAll('.g-ck:checked')).map(x => rows[x.dataset.i]); const s = box.querySelector('.g-sum'); if (s) s.textContent = F().money(sel.reduce((a, r) => a + r.total, 0)); };
      const all = box.querySelector('.g-all');
      if (all) all.addEventListener('change', () => { box.querySelectorAll('.g-ck').forEach(x => { x.checked = all.checked; }); upd(); });
      box.querySelectorAll('.g-ck').forEach(x => x.addEventListener('change', upd));
    };
    body.querySelector('.g-br').addEventListener('change', e => { st.branchId = e.target.value; draw(); });
    body.querySelector('.g-ym').addEventListener('change', e => { if (e.target.value) { st.period = e.target.value; draw(); } });
    body.querySelector('.g-dt').addEventListener('change', e => { st.issueDate = e.target.value; });
    draw();
    U().modal({ title: 'ออกใบแจ้งหนี้ประจำงวด', size: 'xl', body, footer: [
      { label: 'ยกเลิก', onClick: m => m.close() },
      { label: 'ยืนยันออกใบแจ้งหนี้', cls: 'primary', onClick: async m => {
        const ids = Array.from(body.querySelectorAll('.g-ck:checked')).map(x => rows[x.dataset.i].contract.id);
        if (!ids.length) return U().toast('ยังไม่ได้เลือกรายการ', 'error');
        if (!(await U().confirm(`ออกใบแจ้งหนี้ ${ids.length} ใบ งวด ${C().ymLabel(st.period)} ลงวันที่ ${F().date(st.issueDate)}?`))) return;
        const r = tryDo(() => E.svc.generatePeriodInvoices(st.branchId, st.period, { issueDate: st.issueDate, contractIds: ids }), x => `ออกใบแจ้งหนี้แล้ว ${x.length} ใบ`);
        if (r) m.close();
      } }
    ] });
  };

  /* ---------- คอลัมน์ ---------- */
  const invColumns = (withPatient = true) => [
    { key: 'code', label: 'เลขที่' },
    { key: 'issueDate', label: 'วันที่ออก', render: i => F().date(i.issueDate), sort: i => i.issueDate, csv: i => i.issueDate },
    ...(withPatient ? [{ key: 'pt', label: 'ผู้รับบริการ', render: i => esc(pName(i.patientId)) }, { key: 'br', label: 'สาขา', render: i => esc(brCode(i.branchId)) }] : []),
    { key: 'period', label: 'งวด / ประเภท', render: i => `${esc(C().ymShort(i.period))} <span class="small muted">${esc(F().labels.invoiceKind[i.kind] || '')}</span>`, sort: i => i.period, csv: i => i.period },
    { key: 'line', label: 'สายธุรกิจ', render: i => esc(F().labels.businessLine[i.businessLine] || '') },
    { key: 'total', label: 'ยอดสุทธิ', align: 'right', render: i => F().money(i.total), sort: i => Number(i.total), csv: i => i.total },
    { key: 'paid', label: 'ชำระแล้ว', align: 'right', render: i => F().money(C().invPaid(i)), sort: i => C().invPaid(i), csv: i => C().invPaid(i) },
    { key: 'bal', label: 'คงค้าง', align: 'right', render: i => F().money(C().invBalance(i)), sort: i => C().invBalance(i), csv: i => C().invBalance(i) },
    { key: 'dueDate', label: 'ครบกำหนด', render: i => F().date(i.dueDate), sort: i => i.dueDate, csv: i => i.dueDate },
    { key: 'status', label: 'สถานะ', render: statusHtml, sort: i => C().invStatus(i), csv: i => F().statusText('invoiceStatus', C().invStatus(i)) }
  ];
  const sumFooter = cols => rows => `<tr><td colspan="${cols}" class="right"><b>รวม ${F().int(rows.length)} ใบ</b></td><td class="num"><b>${F().money(rows.reduce((s, i) => s + (i.status === 'cancelled' ? 0 : Number(i.total)), 0))}</b></td><td class="num"><b>${F().money(rows.reduce((s, i) => s + C().invPaid(i), 0))}</b></td><td class="num"><b>${F().money(rows.reduce((s, i) => s + C().invBalance(i), 0))}</b></td><td colspan="2"></td></tr>`;

  /* ---------- แท็บ: ใบแจ้งหนี้ ---------- */
  IV.invoicesTab = el => {
    const ids = A().scopeIds(), cur = C().ym(F().today()), mr = C().monthRange(cur);
    const issued = C().invoiceList(ids, mr.from, mr.to), pays = C().paymentList(ids, mr.from, mr.to).filter(x => C().isCashPayment(x.p)), ag = C().aging(ids);
    const hcWait = S().all('homecare_visits').filter(v => (!ids || ids.includes(v.branchId)) && v.status === 'completed' && !v.invoiceId && Number(v.chargeAmount) > 0);
    el.appendChild(U().h(U().kpis([
      ['ออกใบแจ้งหนี้เดือนนี้', F().money(issued.reduce((s, i) => s + Number(i.total), 0)), `${issued.length} ใบ (บาท · เกณฑ์คงค้าง)`, 'accent'],
      ['รับชำระเดือนนี้', F().money(pays.reduce((s, x) => s + x.p.amount, 0)), `${pays.length} ใบเสร็จ (บาท · เงินสดรับ)`],
      ['ยอดค้างชำระทั้งหมด', F().money(ag.total), `${ag.count} ใบ · เกินกำหนด ${F().money(ag.overdue)} บาท`, ag.overdue ? 'warn' : ''],
      ['งาน Home Care รอเรียกเก็บ', F().int(hcWait.length) + ' งาน', `${F().money(hcWait.reduce((s, v) => s + Number(v.chargeAmount), 0))} บาท`]
    ])));
    if (canEdit()) {
      const bar = U().h('<div class="row" style="margin-bottom:10px"><button class="btn primary">ออกใบแจ้งหนี้ประจำงวด</button><button class="btn">+ ใบแจ้งหนี้เฉพาะครั้ง</button><span class="small muted">ใบที่ออกแล้วแก้ไขไม่ได้ — ยกเลิก (Void) แล้วออกใหม่</span></div>');
      bar.children[0].addEventListener('click', IV.generate);
      bar.children[1].addEventListener('click', () => IV.oneoffForm(null));
      el.appendChild(bar);
    }
    el.appendChild(U().table({
      rows: () => S().all('revenue').filter(inScope), columns: invColumns(true), onRowClick: i => IV.detail(i.id), defaultSort: 'code', defaultDir: 'desc', exportName: 'ใบแจ้งหนี้',
      searchFn: i => [i.code, pName(i.patientId), (pt(i.patientId) || {}).code, payerOf(i).name].join(' '), footer: sumFooter(6),
      filters: [
        { key: 'st', label: 'สถานะ', options: F().options(F().labels.invoiceStatus), test: (i, v) => C().invStatus(i) === v },
        { key: 'od', label: 'กำหนดชำระ', options: [{ value: 'over', label: 'เกินกำหนด' }, { value: 'notdue', label: 'ยังไม่ครบกำหนด' }], test: (i, v) => v === 'over' ? C().invOverdueDays(i) > 0 : (C().invBalance(i) > 0 && C().invOverdueDays(i) === 0) },
        { key: 'period', label: 'งวด', options: ymOptions(9) },
        { key: 'kind', label: 'ประเภท', options: F().options(F().labels.invoiceKind) },
        { key: 'businessLine', label: 'สายธุรกิจ', options: F().options(F().labels.businessLine) },
        ...(ids ? [] : [{ key: 'branchId', label: 'สาขา', options: branchOpts() }])
      ]
    }));
  };

  /* ---------- แท็บ: การรับชำระ ---------- */
  IV.paymentsTab = el => {
    const ids = A().scopeIds(), cur = C().ym(F().today()), mr = C().monthRange(cur);
    const all = C().paymentList(ids, null, null, { includeVoid: true }).filter(x => inScope(x.inv));
    const m = all.filter(x => !x.p.void && x.p.date >= mr.from && x.p.date <= mr.to);
    el.appendChild(U().h(U().kpis([
      ['รับชำระเดือนนี้ (เงินสด/โอน)', F().money(m.filter(x => C().isCashPayment(x.p)).reduce((s, x) => s + x.p.amount, 0)), 'บาท', 'accent'],
      ['หักจากเงินมัดจำเดือนนี้', F().money(m.filter(x => !C().isCashPayment(x.p)).reduce((s, x) => s + x.p.amount, 0)), 'บาท (ไม่ใช่เงินสดรับใหม่)'],
      ['จำนวนใบเสร็จเดือนนี้', F().int(m.length), 'ใบ'],
      ['ใบเสร็จที่ยกเลิก (ทั้งหมด)', F().int(all.filter(x => x.p.void).length), 'ใบ']
    ])));
    el.appendChild(U().table({
      rows: () => all, defaultSort: 'date', defaultDir: 'desc', exportName: 'ประวัติการรับเงิน', onRowClick: x => IV.detail(x.inv.id),
      searchFn: x => [x.p.no, x.inv.code, pName(x.inv.patientId), x.p.ref].join(' '),
      columns: [
        { key: 'date', label: 'วันที่รับเงิน', render: x => F().date(x.p.date), sort: x => x.p.date + x.p.no, csv: x => x.p.date },
        { key: 'no', label: 'เลขที่ใบเสร็จ', render: x => esc(x.p.no), sort: x => x.p.no, csv: x => x.p.no },
        { key: 'inv', label: 'ใบแจ้งหนี้', render: x => esc(x.inv.code), sort: x => x.inv.code, csv: x => x.inv.code },
        { key: 'pt', label: 'ผู้รับบริการ', render: x => esc(pName(x.inv.patientId)) },
        { key: 'br', label: 'สาขา', render: x => esc(brCode(x.inv.branchId)) },
        { key: 'method', label: 'วิธีชำระ', render: x => esc(x.p.method), sort: x => x.p.method, csv: x => x.p.method },
        { key: 'amount', label: 'จำนวนเงิน', align: 'right', render: x => F().money(x.p.amount), sort: x => x.p.amount, csv: x => x.p.amount },
        { key: 'st', label: 'สถานะ', render: x => x.p.void ? F().badge('ยกเลิก', 'muted') : F().badge('ใช้ได้', 'success'), csv: x => x.p.void ? 'ยกเลิก' : 'ใช้ได้' }
      ],
      actions: x => [{ label: 'พิมพ์', onClick: () => IV.printReceipt(x.inv, x.p) }],
      footer: rows => `<tr><td colspan="6" class="right"><b>รวม (ไม่นับที่ยกเลิก)</b></td><td class="num"><b>${F().money(rows.filter(x => !x.p.void).reduce((s, x) => s + x.p.amount, 0))}</b></td><td colspan="2"></td></tr>`,
      filters: [
        { key: 'm', label: 'เดือน', options: ymOptions(9), test: (x, v) => x.p.date.slice(0, 7) === v },
        { key: 'method', label: 'วิธีชำระ', options: S().settings().paymentMethods.concat(['หักเงินมัดจำ']).map(x => ({ value: x, label: x })), test: (x, v) => x.p.method === v },
        { key: 'v', label: 'สถานะ', options: [{ value: 'ok', label: 'ใช้ได้' }, { value: 'void', label: 'ยกเลิก' }], test: (x, v) => (v === 'void') === !!x.p.void },
        ...(ids ? [] : [{ key: 'b', label: 'สาขา', options: branchOpts(), test: (x, v) => x.inv.branchId === v }])
      ]
    }));
  };

  /* ---------- แท็บ: ยอดค้างชำระ + อายุหนี้ ---------- */
  IV.agingTab = el => {
    const ids = A().scopeIds(), ag = C().aging(ids);
    el.appendChild(U().h(U().kpis(C().AGING.map(([k, l]) => [l, F().money(ag[k]), 'บาท', k === 'current' ? '' : k === 'd30' ? 'warn' : 'danger']).concat([['รวมค้างชำระ', F().money(ag.total), `${ag.count} ใบ`, 'accent']]))));
    const rec = C().receivables(ids).filter(r => inScope(r.inv));
    const byP = {};
    rec.forEach(r => { const k = r.inv.patientId; const o = byP[k] = byP[k] || { patientId: k, branchId: r.inv.branchId, n: 0, balance: 0, days: 0 }; o.n++; o.balance += r.balance; o.days = Math.max(o.days, r.days); });
    const grid = U().h('<div class="grid grid-2" style="align-items:start"><div></div><div></div></div>');
    grid.children[0].appendChild(U().h('<h3>รายผู้สูงอายุ / ลูกค้า</h3>'));
    grid.children[0].appendChild(U().table({
      rows: Object.values(byP), defaultSort: 'balance', defaultDir: 'desc', exportName: 'ค้างชำระรายบุคคล', pageSize: 10, onRowClick: o => E.app.go('#/patients/' + o.patientId),
      searchFn: o => pName(o.patientId),
      columns: [
        { key: 'pt', label: 'ผู้รับบริการ', render: o => esc(pName(o.patientId)) }, { key: 'br', label: 'สาขา', render: o => esc(brCode(o.branchId)) },
        { key: 'n', label: 'ใบค้าง', align: 'right' },
        { key: 'balance', label: 'ยอดค้าง', align: 'right', render: o => F().money(o.balance), sort: o => o.balance, csv: o => C().r2(o.balance) },
        { key: 'days', label: 'ค้างนานสุด', align: 'right', render: o => o.days > 0 ? `<span style="color:${o.days > 60 ? 'var(--danger)' : 'var(--warn)'}">${o.days} วัน</span>` : 'ยังไม่ครบกำหนด', sort: o => o.days, csv: o => o.days }
      ]
    }));
    grid.children[1].appendChild(U().h('<h3>รายใบแจ้งหนี้</h3>'));
    grid.children[1].appendChild(U().table({
      rows: rec, defaultSort: 'days', defaultDir: 'desc', exportName: 'อายุหนี้', pageSize: 10, onRowClick: r => IV.detail(r.inv.id),
      searchFn: r => [r.inv.code, pName(r.inv.patientId)].join(' '),
      columns: [
        { key: 'code', label: 'เลขที่', render: r => esc(r.inv.code), sort: r => r.inv.code, csv: r => r.inv.code },
        { key: 'pt', label: 'ผู้รับบริการ', render: r => esc(pName(r.inv.patientId)) },
        { key: 'due', label: 'ครบกำหนด', render: r => F().date(r.inv.dueDate), sort: r => r.inv.dueDate, csv: r => r.inv.dueDate },
        { key: 'days', label: 'เกินกำหนด', align: 'right', render: r => r.days > 0 ? r.days + ' วัน' : '–', sort: r => r.days, csv: r => r.days },
        { key: 'balance', label: 'คงค้าง', align: 'right', render: r => F().money(r.balance), sort: r => r.balance, csv: r => r.balance }
      ],
      filters: [{ key: 'b', label: 'อายุหนี้', options: C().AGING.map(([k, l]) => ({ value: k, label: l })), test: (r, v) => C().agingKey(r.days) === v }]
    }));
    el.appendChild(grid);
  };

  /* ---------- แท็บ: เงินมัดจำ ---------- */
  const depForm = type => {
    const patients = S().all('patients').filter(p => inScope(p) && (type === 'receive' || C().depositBalance(p.id) > 0));
    if (!patients.length) return U().toast(type === 'refund' ? 'ไม่มีผู้ที่มีเงินมัดจำคงเหลือ' : 'ไม่มีผู้สูงอายุในสาขาที่เลือก', 'info');
    U().formModal({
      title: type === 'receive' ? 'รับเงินมัดจำ' : 'คืนเงินมัดจำ', size: 'md', saveLabel: 'บันทึก',
      intro: '<div class="alert info small">เงินมัดจำเป็นหนี้สินของศูนย์ ไม่นับเป็นรายรับ · หักชำระใบแจ้งหนี้ได้ที่หน้ารับชำระ (วิธีชำระ "หักเงินมัดจำ")</div>',
      values: { date: F().today(), method: 'เงินโอน' },
      fields: v => [
        { key: 'patientId', label: 'ผู้สูงอายุ / ลูกค้า', type: 'select', required: true, rebuild: true, options: patients.map(p => ({ value: p.id, label: `${F().personName(p)} (${p.code})${type === 'refund' ? ' — คงเหลือ ' + F().money(C().depositBalance(p.id)) : ''}` })) },
        { key: 'contractId', label: 'สัญญา', type: 'select', options: () => S().all('patient_contracts').filter(c => c.patientId === v.patientId).map(c => ({ value: c.id, label: c.code })) },
        { key: 'date', label: 'วันที่', type: 'date', required: true },
        { key: 'amount', label: 'จำนวนเงิน (บาท)', type: 'money', required: true, min: 0.01 },
        { key: 'method', label: type === 'receive' ? 'วิธีรับเงิน' : 'วิธีคืนเงิน', type: 'select', required: true, options: S().settings().paymentMethods.map(x => ({ value: x, label: x })) },
        { key: 'note', label: 'หมายเหตุ', type: 'textarea', full: true }
      ],
      onSave: v => { E.svc.depositTxn(type, v); U().toast('บันทึกแล้ว'); E.app.route(); }
    });
  };
  IV.depositsTab = el => {
    const ids = A().scopeIds();
    const list = S().all('deposits').filter(inScope);
    const bal = {};
    list.filter(d => !d.void).forEach(d => { bal[d.patientId] = (bal[d.patientId] || 0) + (d.type === 'receive' ? 1 : -1) * Number(d.amount); });
    el.appendChild(U().h(U().kpis([
      ['เงินมัดจำคงเหลือ (หนี้สิน)', F().money(C().depositLiability(ids)), 'บาท — ไม่นับเป็นรายรับ', 'accent'],
      ['จำนวนผู้ที่มีเงินมัดจำ', F().int(Object.values(bal).filter(x => x > 0.004).length), 'คน'],
      ['รับเงินมัดจำ 30 วันล่าสุด', F().money(list.filter(d => !d.void && d.type === 'receive' && d.date >= F().addDays(F().today(), -30)).reduce((s, d) => s + Number(d.amount), 0)), 'บาท'],
      ['คืนเงินมัดจำ 30 วันล่าสุด', F().money(list.filter(d => !d.void && d.type === 'refund' && d.date >= F().addDays(F().today(), -30)).reduce((s, d) => s + Number(d.amount), 0)), 'บาท']
    ])));
    if (canEdit()) {
      const bar = U().h('<div class="row" style="margin-bottom:10px"><button class="btn primary">+ รับเงินมัดจำ</button><button class="btn">คืนเงินมัดจำ</button></div>');
      bar.children[0].addEventListener('click', () => depForm('receive'));
      bar.children[1].addEventListener('click', () => depForm('refund'));
      el.appendChild(bar);
    }
    el.appendChild(U().table({
      rows: () => list, defaultSort: 'date', defaultDir: 'desc', exportName: 'เงินมัดจำ',
      searchFn: d => [d.code, pName(d.patientId), d.note].join(' '),
      columns: [
        { key: 'code', label: 'เลขที่' }, { key: 'date', label: 'วันที่', render: d => F().date(d.date), sort: d => d.date, csv: d => d.date },
        { key: 'pt', label: 'ผู้สูงอายุ / ลูกค้า', render: d => `<a href="#/patients/${esc(d.patientId)}">${esc(pName(d.patientId))}</a>`, csv: d => pName(d.patientId) },
        { key: 'br', label: 'สาขา', render: d => esc(brCode(d.branchId)) },
        { key: 'type', label: 'รายการ', render: d => F().statusBadge('depositType', d.type), csv: d => F().statusText('depositType', d.type) },
        { key: 'amount', label: 'จำนวนเงิน', align: 'right', render: d => (d.type === 'receive' ? '' : '−') + F().money(d.amount), sort: d => Number(d.amount), csv: d => (d.type === 'receive' ? 1 : -1) * d.amount },
        { key: 'bal', label: 'คงเหลือของคนนี้', align: 'right', render: d => F().money(bal[d.patientId] || 0), sort: d => bal[d.patientId] || 0, csv: d => C().r2(bal[d.patientId] || 0) },
        { key: 'note', label: 'หมายเหตุ', render: d => esc(d.note || '') + (d.void ? `<div class="small">${F().badge('ยกเลิก', 'muted')} ${esc(d.voidReason || '')}</div>` : '') }
      ],
      actions: d => (canEdit() && !d.void && d.type !== 'apply') ? [{ label: 'ยกเลิก', cls: 'danger', onClick: async () => {
        const r = await U().promptText(`ยกเลิกรายการ ${d.code}`, 'เหตุผลการยกเลิก', { danger: true });
        if (r != null) tryDo(() => E.svc.voidDeposit(d.id, r), 'ยกเลิกแล้ว');
      } }] : [],
      filters: [{ key: 'type', label: 'รายการ', options: F().options(F().labels.depositType) }, ...(ids ? [] : [{ key: 'branchId', label: 'สาขา', options: branchOpts() }])]
    }));
  };

  /* ---------- ส่วนในหน้าผู้สูงอายุ ---------- */
  IV.patientPanel = (el, p) => {
    if (!E.auth.can('revenue', 'view')) return;
    const box = U().h('<div style="margin-top:18px"><div class="row" style="margin-bottom:8px"><h3 style="margin:0">ใบแจ้งหนี้และการชำระเงิน</h3><span class="spacer"></span></div></div>');
    if (canEdit()) {
      const b = U().h('<button class="btn sm">+ ใบแจ้งหนี้เฉพาะครั้ง</button>');
      b.addEventListener('click', () => IV.oneoffForm(p.id));
      box.firstElementChild.appendChild(b);
    }
    box.appendChild(U().table({ rows: () => S().find('revenue', i => i.patientId === p.id), columns: invColumns(false), onRowClick: i => IV.detail(i.id), defaultSort: 'code', defaultDir: 'desc', exportName: 'ใบแจ้งหนี้_' + p.code, searchFn: false, pageSize: 10, footer: sumFooter(4), emptyText: 'ยังไม่มีใบแจ้งหนี้' }));
    el.appendChild(box);
  };

  E.invoices = IV;
})(window.ECEMS);
