/* เมนู 14 — จัดซื้อ: ใบขอซื้อ (PR) → อนุมัติ → ใบสั่งซื้อ (PO) → รับสินค้า (เต็ม/บางส่วน: เพิ่มสต็อก + ลงค่าใช้จ่ายอัตโนมัติ) */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const brCode = id => (E.store.get('branches', id) || {}).code || '';
  const supName = id => (E.store.get('suppliers', id) || {}).name || '–';
  const canEdit = () => E.auth.can('purchasing', 'edit');
  const pendingApproval = docId => E.store.first('approvals', a => a.docId === docId && a.status === 'pending');

  /* ---------- ตัวแก้ไขรายการสินค้า (ใช้ทั้ง PR และ PO) ---------- */
  function linesField(opts = {}) {
    return {
      key: 'lines', label: 'รายการ', type: 'custom', full: true,
      render: vals => {
        const S = E.store, F = E.fmt, C = E.calc, U = E.ui;
        const items = S.all('inventory_items').filter(i => i.status !== 'inactive');
        const box = U.h(`<div><div style="overflow:auto"><table class="tbl lines-table"><thead><tr><th style="min-width:220px">สินค้า / รายการ</th><th class="num" style="width:90px">จำนวน</th><th style="width:70px">หน่วย</th><th class="num" style="width:110px">ราคา/หน่วย${opts.vatNote ? ' *' : ''}</th><th class="num" style="width:110px">รวม</th><th></th></tr></thead><tbody></tbody>
          <tfoot><tr><td colspan="4" class="right"><b>รวม</b></td><td class="num"><b class="sum">0.00</b></td><td></td></tr></tfoot></table></div>
          <div class="row" style="margin-top:6px"><button type="button" class="btn sm add">+ เพิ่มรายการ</button>${opts.lowStockBtn ? '<button type="button" class="btn sm ghost low">+ เพิ่มจากสินค้าใกล้หมดของสาขา</button>' : ''}<span class="small muted">${opts.vatNote || ''}</span></div></div>`);
        const tb = box.querySelector('tbody');
        const itemOpts = `<option value="">— เลือกสินค้าในคลัง —</option><option value="__other">อื่น ๆ (ไม่ใช่สินค้าคงคลัง เช่น ครุภัณฑ์/บริการ)</option>${F.labels.invCategory.map(cat => `<optgroup label="${esc(cat)}">${items.filter(i => i.category === cat).map(i => `<option value="${i.id}">${esc(i.code)} ${esc(i.name)}</option>`).join('')}</optgroup>`).join('')}`;
        const recalc = () => {
          let sum = 0;
          tb.querySelectorAll('tr.ln').forEach(tr => {
            const q = Number(tr.querySelector('.q').value) || 0, p = Number(tr.querySelector('.p').value) || 0;
            sum += q * p;
            tr.querySelector('.amt').textContent = F.money(q * p);
            const id = tr.querySelector('.it').value;
            const chk = id && id !== '__other' ? C.priceCheck(id, p, { excludePoId: opts.excludePoId }) : null;
            tr.querySelector('.pc').innerHTML = chk ? (chk.warn ? `<span class="badge tone-danger" title="ครั้งก่อน ${F.money(chk.last.price)} (${esc(chk.last.poCode || '')})">แพงกว่าครั้งก่อน ${F.pct(chk.diffPct)}</span>` : `<span class="small muted">ครั้งก่อน ${F.money(chk.last.price)}</span>`) : '';
          });
          box.querySelector('.sum').textContent = F.money(sum);
        };
        const add = (l = {}) => {
          const tr = U.h(`<tr class="ln"><td><select class="it">${itemOpts}</select><input type="text" class="desc" placeholder="ระบุรายการ" style="margin-top:4px"><select class="cat" style="margin-top:4px">${F.labels.expenseCategory.map(c => `<option>${esc(c)}</option>`).join('')}</select><div class="pc"></div></td>
            <td><input type="number" class="q" min="0" step="any" style="text-align:right"></td><td class="u small"></td><td><input type="number" class="p" min="0" step="0.01" style="text-align:right"></td><td class="num amt"></td><td><button type="button" class="btn sm danger">ลบ</button></td></tr>`);
          const sel = tr.querySelector('.it'), desc = tr.querySelector('.desc'), cat = tr.querySelector('.cat');
          const sync = () => {
            const other = sel.value === '__other';
            desc.style.display = cat.style.display = other ? '' : 'none';
            const it = S.get('inventory_items', sel.value);
            tr.querySelector('.u').textContent = it ? (F.labels.unit[it.unit] || it.unit) : '';
          };
          sel.value = l.itemId || (l.description ? '__other' : '');
          desc.value = l.itemId ? '' : (l.description || ''); cat.value = l.expenseCategory || 'ค่าใช้จ่ายอื่น ๆ';
          tr.querySelector('.q').value = l.qty == null ? '' : l.qty; tr.querySelector('.p').value = l.unitPrice == null ? '' : l.unitPrice;
          sel.addEventListener('change', () => { sync(); const it = S.get('inventory_items', sel.value); if (it && !tr.querySelector('.p').value) { const lp = C.lastPrice(it.id); tr.querySelector('.p').value = lp ? lp.price : it.unitCost; } recalc(); });
          tr.querySelectorAll('input').forEach(i => i.addEventListener('input', recalc));
          tr.querySelector('button').addEventListener('click', () => { tr.remove(); recalc(); });
          sync(); tb.appendChild(tr);
        };
        (vals.lines || []).forEach(add);
        if (!(vals.lines || []).length) add();
        box.querySelector('.add').addEventListener('click', () => { add(); });
        if (opts.lowStockBtn) box.querySelector('.low').addEventListener('click', () => {
          const br = opts.branchOf ? opts.branchOf() : '';
          if (!br) return U.toast('เลือกสาขาก่อน', 'warn');
          const ls = E.svc.lowStockLines(br);
          if (!ls.length) return U.toast('สาขานี้ไม่มีสินค้าใกล้หมด', 'info');
          const have = new Set([...tb.querySelectorAll('.it')].map(s => s.value));
          tb.querySelectorAll('tr.ln').forEach(tr => { if (!tr.querySelector('.it').value) tr.remove(); });
          ls.filter(l => !have.has(l.itemId)).forEach(add); recalc();
        });
        recalc();
        return box;
      },
      read: el => [...el.querySelectorAll('tr.ln')].map(tr => {
        const id = tr.querySelector('.it').value;
        return { itemId: id && id !== '__other' ? id : '', description: id === '__other' ? tr.querySelector('.desc').value.trim() : '', expenseCategory: tr.querySelector('.cat').value, qty: Number(tr.querySelector('.q').value) || 0, unitPrice: Number(tr.querySelector('.p').value) || 0, _blank: !id };
      }).filter(l => !l._blank).map(l => { delete l._blank; return l; })
    };
  }
  const linesTable = (lines, po) => {
    const F = E.fmt, C = E.calc;
    const out = po ? C.outstanding(po) : null;
    return `<table class="tbl"><thead><tr><th>#</th><th>รายการ</th><th class="num">จำนวน</th><th>หน่วย</th><th class="num">ราคา/หน่วย</th><th class="num">รวม</th>${po ? '<th class="num">รับแล้ว</th><th class="num">ค้างรับ</th>' : ''}</tr></thead><tbody>
      ${lines.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.description)}${l.itemId ? '' : ` <span class="small muted">(${esc(l.expenseCategory)})</span>`}</td><td class="num">${F.round2(l.qty)}</td><td>${esc(F.labels.unit[l.unit] || l.unit || '')}</td><td class="num">${F.money(l.unitPrice)}</td><td class="num">${F.money(C.lineAmount(l))}</td>
        ${po ? `<td class="num">${F.round2(out[i].received)}</td><td class="num">${out[i].remain ? `<b>${F.round2(out[i].remain)}</b>` : '–'}</td>` : ''}</tr>`).join('')}</tbody></table>`;
  };
  const historyHtml = h => (h || []).length ? `<ul class="timeline">${h.slice().reverse().map(x => `<li><span class="small muted">${E.fmt.dateTime(x.at)}</span> <b>${esc(x.action)}</b> — ${esc(x.by)}${x.note ? `<div class="small">${esc(x.note)}</div>` : ''}</li>`).join('')}</ul>` : '<span class="muted">–</span>';
  const approvalBox = docId => {
    const a = pendingApproval(docId);
    if (!a) return '';
    const chk = E.calc.canDecide(a);
    return `<div class="alert warn" style="margin:10px 0">รออนุมัติ: ${esc(E.calc.approverRule(a))} · ส่งโดย ${esc(a.requestedBy)} ${E.fmt.dateTime(a.requestedAt)}${chk.ok ? '' : ` — <b>คุณอนุมัติไม่ได้:</b> ${esc(chk.why)}`}</div>`;
  };
  const approvalButtons = (docId, m) => {
    const a = pendingApproval(docId);
    if (!a || !E.calc.canDecide(a).ok) return [];
    return [
      { label: 'ไม่อนุมัติ', cls: 'danger', onClick: () => { m.close(); E.approvals.decide(a, false); } },
      { label: 'อนุมัติ', cls: 'primary', onClick: () => { m.close(); E.approvals.decide(a, true); } }
    ];
  };
  const run = (fn, ok) => { try { const r = fn(); if (ok) E.ui.toast(ok); E.app.route(); return r; } catch (e) { E.ui.toast(e.message, 'error', 5000); } };
  const askReason = async (title, fn) => { const r = await E.ui.promptText(title, 'เหตุผล', { required: true }); if (r == null) return; run(() => fn(r), 'บันทึกแล้ว'); };

  /* ================= ใบขอซื้อ ================= */
  function prForm(pr) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth;
    const brs = A.allowedBranches().filter(b => b.status === 'active');
    let form;
    const m = U.formModal({
      title: pr ? `แก้ไขใบขอซื้อ ${pr.code}` : 'สร้างใบขอซื้อ (PR)', size: 'xl',
      values: pr ? JSON.parse(JSON.stringify(pr)) : { branchId: U.branchOne(), date: F.today(), neededDate: F.addDays(F.today(), 7), lines: [] },
      fields: [
        { key: 'branchId', label: 'สาขาที่ต้องการสินค้า', type: 'select', required: true, options: brs.map(b => ({ value: b.id, label: b.name })) },
        { key: 'date', label: 'วันที่ขอ', type: 'date', required: true }, { key: 'neededDate', label: 'วันที่ต้องการ', type: 'date' },
        { key: 'supplierId', label: 'ผู้จำหน่ายที่แนะนำ (ถ้ามี)', type: 'select', options: () => S.all('suppliers').filter(s => s.status !== 'inactive').map(s => ({ value: s.id, label: s.name })) },
        { key: 'reason', label: 'เหตุผลการขอซื้อ', required: true, full: true },
        linesField({ lowStockBtn: true, branchOf: () => form && form.querySelector('[name=branchId]').value, vatNote: '* ราคาประมาณการต่อหน่วย (ก่อน VAT) — ระบบเทียบกับราคาซื้อครั้งก่อน' }),
        U.filesField('attachments', 'เอกสารแนบ (ใบเสนอราคา ฯลฯ)'),
        { key: 'note', label: 'หมายเหตุ', type: 'textarea' }
      ],
      saveLabel: 'บันทึกร่าง',
      onSave: v => { const r = E.svc.savePR(v, pr); U.toast(`บันทึก ${r.code} (ร่าง) แล้ว — กด "ส่งขออนุมัติ" ในหน้ารายละเอียด`); E.app.route(); setTimeout(() => prDetail(S.get('purchase_requests', r.id)), 50); }
    });
    form = m && m.el ? m.el.querySelector('form') : document.querySelector('.modal:last-of-type form');
  }
  function prDetail(pr) {
    const S = E.store, F = E.fmt, U = E.ui;
    const po = pr.poId && S.get('purchase_orders', pr.poId);
    const footer = [];
    const m = U.modal({
      title: `ใบขอซื้อ ${pr.code}`, size: 'lg',
      body: `<dl class="kv"><dt>สถานะ</dt><dd>${F.statusBadge('prStatus', pr.status)}${po ? ` → ${esc(po.code)} ${F.statusBadge('poStatus', po.status)}` : ''}</dd>
        <dt>สาขา</dt><dd>${esc((S.get('branches', pr.branchId) || {}).name || '')}</dd><dt>วันที่ขอ / ต้องการ</dt><dd>${F.date(pr.date)} / ${F.date(pr.neededDate)}</dd>
        <dt>ผู้ขอซื้อ</dt><dd>${esc(pr.requestedBy)}</dd><dt>ผู้อนุมัติ</dt><dd>${esc(pr.approvedBy || '–')}${pr.decisionNote ? ` <span class="small muted">(${esc(pr.decisionNote)})</span>` : ''}</dd>
        <dt>ผู้จำหน่ายที่แนะนำ</dt><dd>${esc(pr.supplierId ? supName(pr.supplierId) : '–')}</dd><dt>เหตุผล</dt><dd>${esc(pr.reason)}</dd>
        ${pr.cancelReason ? `<dt>เหตุผลยกเลิก</dt><dd>${esc(pr.cancelReason)}</dd>` : ''}<dt>เอกสารแนบ</dt><dd>${U.attachmentsHtml(pr.attachments)}</dd></dl>
        ${approvalBox(pr.id)}${linesTable(pr.lines)}<p class="right"><b>รวมประมาณการ ${F.money(pr.total)} บาท</b></p>
        <h3 style="margin-top:10px">ประวัติการดำเนินการ</h3>${historyHtml(pr.history)}`,
      footer: [{ label: 'ปิด', onClick: x => x.close() }]
    });
    const ed = canEdit();
    const acts = m.el ? m.el.querySelector('.modal-foot, .modal-footer') : null;
    const btns = [];
    if (ed && ['draft', 'rejected'].includes(pr.status)) {
      btns.push(['แก้ไข', '', () => { m.close(); prForm(pr); }]);
      btns.push(['ส่งขออนุมัติ', 'primary', () => { m.close(); run(() => E.svc.submitPR(pr.id), `ส่ง ${pr.code} ขออนุมัติแล้ว`); }]);
    }
    if (ed && pr.status === 'approved') btns.push(['ออกใบสั่งซื้อ', 'primary', () => { m.close(); poFromPRForm([pr]); }]);
    if (ed && ['draft', 'pending', 'approved', 'rejected'].includes(pr.status)) btns.push(['ยกเลิก', 'danger', () => { m.close(); askReason(`ยกเลิกใบขอซื้อ ${pr.code}`, r => E.svc.cancelPR(pr.id, r)); }]);
    approvalButtons(pr.id, m).forEach(b => btns.push([b.label, b.cls, b.onClick]));
    btns.push(['พิมพ์', 'ghost', () => printPR(pr)]);
    addFooter(m, acts, btns);
  }
  /* ปุ่มใน footer ของ modal (U.modal รับ footer ตอนสร้าง — เติมเพิ่มภายหลังเพื่อใช้ m.close ได้) */
  function addFooter(m, acts, btns) {
    const foot = acts || (m.el && m.el.querySelector('footer')) || [...document.querySelectorAll('.modal')].pop().querySelector('.modal-foot, footer');
    if (!foot) return;
    btns.forEach(([label, cls, fn]) => { const b = E.ui.h(`<button class="btn ${cls}">${esc(label)}</button>`); b.addEventListener('click', fn); foot.insertBefore(b, foot.lastElementChild); });
  }
  function printPR(pr) {
    const S = E.store, F = E.fmt;
    E.ui.printDoc(`ใบขอซื้อ ${pr.code}`, `<h1>ใบขอซื้อ (Purchase Request)</h1><table class="kv"><tr><td>เลขที่</td><td>${esc(pr.code)}</td></tr><tr><td>สาขา</td><td>${esc((S.get('branches', pr.branchId) || {}).name)}</td></tr><tr><td>วันที่ขอ / ต้องการ</td><td>${F.date(pr.date)} / ${F.date(pr.neededDate)}</td></tr><tr><td>ผู้ขอซื้อ</td><td>${esc(pr.requestedBy)}</td></tr><tr><td>สถานะ</td><td>${esc(F.statusText('prStatus', pr.status))}</td></tr><tr><td>เหตุผล</td><td>${esc(pr.reason)}</td></tr></table>
      ${linesTable(pr.lines)}<p style="text-align:right"><b>รวมประมาณการ ${F.money(pr.total)} บาท</b></p><div class="sign"><div>ผู้ขอซื้อ</div><div>ผู้อนุมัติ ${esc(pr.approvedBy || '')}</div></div>`);
  }
  function prTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth;
    if (canEdit()) {
      const bar = U.h('<div class="row" style="margin-bottom:10px"><button class="btn primary">+ สร้างใบขอซื้อ</button><button class="btn">ออก PO จากใบขอซื้อที่อนุมัติแล้ว</button><span class="small muted">PR วงเงินไม่เกินวงเงินผู้จัดการสาขาอนุมัติที่สาขาได้ เกินกว่านั้นส่งสำนักงานใหญ่</span></div>');
      bar.querySelectorAll('button')[0].addEventListener('click', () => prForm(null));
      bar.querySelectorAll('button')[1].addEventListener('click', () => {
        const ok = S.all('purchase_requests').filter(p => p.status === 'approved' && A.inScope(p.branchId));
        if (!ok.length) return U.toast('ไม่มีใบขอซื้อที่อนุมัติแล้วรอออก PO', 'info');
        pickPRs(ok);
      });
      el.appendChild(bar);
    }
    el.appendChild(U.table({
      columns: [
        { key: 'code', label: 'เลขที่' }, { key: 'date', label: 'วันที่', render: p => F.date(p.date), sort: p => p.date },
        { key: 'branch', label: 'สาขา', render: p => esc(brCode(p.branchId)), csv: p => brCode(p.branchId) },
        { key: 'reason', label: 'เหตุผล / รายการ', render: p => `${esc(p.reason)}<div class="small muted">${p.lines.length} รายการ: ${esc(p.lines.slice(0, 3).map(l => l.description).join(', '))}${p.lines.length > 3 ? '…' : ''}</div>`, csv: p => p.reason },
        { key: 'by', label: 'ผู้ขอ', render: p => esc(p.requestedBy), csv: p => p.requestedBy },
        { key: 'total', label: 'ยอดประมาณการ', align: 'right', render: p => F.money(p.total), sort: p => p.total, csv: p => p.total },
        { key: 'status', label: 'สถานะ', render: p => F.statusBadge('prStatus', p.status) + (p.status === 'pending' && pendingApproval(p.id) && E.calc.canDecide(pendingApproval(p.id)).ok ? ' ' + F.badge('รอคุณอนุมัติ', 'danger') : ''), csv: p => F.statusText('prStatus', p.status) }
      ],
      rows: () => S.all('purchase_requests').filter(p => A.inScope(p.branchId)),
      searchFn: p => [p.code, p.reason, p.requestedBy, p.lines.map(l => l.description).join(' ')].join(' '),
      filters: [{ key: 'status', label: 'สถานะ', options: F.options(F.labels.prStatus) }, ...(A.scopeIds() ? [] : [{ key: 'branchId', label: 'สาขา', options: A.allowedBranches().map(b => ({ value: b.id, label: b.code })) }])],
      defaultSort: 'code', defaultDir: 'desc', exportName: 'ใบขอซื้อ', onRowClick: prDetail
    }));
  }
  function pickPRs(list) {
    const U = E.ui, F = E.fmt;
    U.formModal({
      title: 'เลือกใบขอซื้อเพื่อออก PO', size: 'md', values: { ids: [] },
      intro: '<p class="small muted">รวมได้หลายใบเฉพาะสาขาเดียวกัน</p>',
      fields: [{ key: 'ids', label: 'ใบขอซื้อที่อนุมัติแล้ว', type: 'custom', render: () => U.h(`<div class="check-list">${list.map(p => `<label class="chk"><input type="checkbox" value="${p.id}"> <b>${esc(p.code)}</b> ${esc(brCode(p.branchId))} · ${esc(p.reason)} <span class="small muted">${F.money(p.total)} บาท</span></label>`).join('')}</div>`), read: el => [...el.querySelectorAll('input:checked')].map(i => i.value) }],
      validate: v => !v.ids.length ? { ids: 'เลือกอย่างน้อย 1 ใบ' } : new Set(v.ids.map(id => E.store.get('purchase_requests', id).branchId)).size > 1 ? { ids: 'เลือกได้เฉพาะสาขาเดียวกัน' } : {},
      saveLabel: 'ถัดไป', onSave: v => { setTimeout(() => poFromPRForm(v.ids.map(id => E.store.get('purchase_requests', id))), 50); }
    });
  }

  /* ================= ใบสั่งซื้อ ================= */
  const poFields = (opts) => {
    const S = E.store, F = E.fmt, A = E.auth, U = E.ui;
    return [
      ...(opts.fixedBranch ? [{ key: 'branchName', label: 'สาขา', type: 'display', display: () => esc((S.get('branches', opts.fixedBranch) || {}).name) }] : [{ key: 'branchId', label: 'สาขา', type: 'select', required: true, options: A.allowedBranches().filter(b => b.status === 'active').map(b => ({ value: b.id, label: b.name })) }]),
      { key: 'supplierId', label: 'ผู้จำหน่าย', type: 'select', required: true, rebuild: true, options: () => S.all('suppliers').filter(s => s.status !== 'inactive').map(s => ({ value: s.id, label: `${s.name} (${s.paymentTerms || ''})` })) },
      { key: 'orderDate', label: 'วันที่สั่งซื้อ', type: 'date', required: true }, { key: 'expectedDate', label: 'กำหนดรับสินค้า', type: 'date' },
      { key: 'vatMode', label: 'VAT', type: 'select', required: true, options: [{ value: 'exclusive', label: `ราคายังไม่รวม VAT (บวก ${S.settings().vatPct}%)` }, { value: 'included', label: 'ราคารวม VAT แล้ว' }, { value: 'none', label: 'ไม่มี VAT' }] },
      { key: 'paymentTerms', label: 'เงื่อนไขการชำระเงิน', type: 'select', options: F.options(F.labels.paymentTerms), help: 'เว้นว่าง = ตามทะเบียนผู้จำหน่าย' },
      linesField({ excludePoId: opts.poId }),
      { key: 'note', label: 'หมายเหตุถึงผู้จำหน่าย', type: 'textarea' },
      U.filesField('attachments', 'เอกสารแนบ')
    ];
  };
  function poForm(po) {
    const F = E.fmt, U = E.ui;
    U.formModal({
      title: po ? `แก้ไขใบสั่งซื้อ ${po.code}` : 'สร้างใบสั่งซื้อตรง (ไม่มีใบขอซื้อ)', size: 'xl',
      intro: po ? '' : '<p class="small muted">ใบสั่งซื้อตรงต้องส่งขออนุมัติตามวงเงินก่อนส่งผู้จำหน่าย</p>',
      values: po ? JSON.parse(JSON.stringify(po)) : { branchId: U.branchOne(), orderDate: F.today(), expectedDate: F.addDays(F.today(), 5), vatMode: 'exclusive', lines: [] },
      fields: poFields({ poId: po && po.id }), saveLabel: 'บันทึกร่าง',
      onSave: v => { const r = E.svc.savePO(v, po); U.toast(`บันทึก ${r.code} (ร่าง) แล้ว`); E.app.route(); setTimeout(() => poDetail(E.store.get('purchase_orders', r.id)), 50); }
    });
  }
  function poFromPRForm(prs) {
    const F = E.fmt, U = E.ui, S = E.store;
    const total = prs.reduce((s, p) => s + p.total, 0);
    const lines = [];
    prs.forEach(p => p.lines.forEach(l => { const ex = l.itemId && lines.find(x => x.itemId === l.itemId); if (ex) ex.qty += l.qty; else lines.push(Object.assign({}, l)); }));
    U.formModal({
      title: `ออกใบสั่งซื้อจาก ${prs.map(p => p.code).join(', ')}`, size: 'xl',
      intro: `<div class="alert info">ยอดรวมใบขอซื้อ ${F.money(total)} บาท — ถ้ายอด PO (ก่อน VAT) ไม่เกิน ${F.money(total * (1 + S.settings().poTolerancePct / 100))} บาท ถือว่าอนุมัติแล้วตามใบขอซื้อ ถ้าเกินต้องส่งอนุมัติใหม่</div>`,
      values: { supplierId: prs[0].supplierId || '', orderDate: F.today(), expectedDate: F.addDays(F.today(), 5), vatMode: 'exclusive', lines },
      fields: poFields({ fixedBranch: prs[0].branchId }), saveLabel: 'สร้างใบสั่งซื้อ',
      onSave: v => { const po = E.svc.createPOFromPRs(prs.map(p => p.id), v); U.toast(po.status === 'pending' ? `สร้าง ${po.code} แล้ว — ยอดเกินใบขอซื้อ ส่งอนุมัติใหม่` : `สร้าง ${po.code} แล้ว (อนุมัติตามใบขอซื้อ)`, po.status === 'pending' ? 'warn' : 'success', 5000); E.app.go('#/purchasing/po'); setTimeout(() => poDetail(S.get('purchase_orders', po.id)), 80); }
    });
  }
  function poDetail(po) {
    const S = E.store, F = E.fmt, U = E.ui, C = E.calc;
    const sup = S.get('suppliers', po.supplierId) || {};
    const m = U.modal({
      title: `ใบสั่งซื้อ ${po.code}`, size: 'xl',
      body: `<dl class="kv"><dt>สถานะ</dt><dd>${F.statusBadge('poStatus', po.status)}${C.poLate(po) ? ' ' + F.badge('เลยกำหนดรับสินค้า', 'danger') : ''}</dd>
        <dt>ผู้จำหน่าย</dt><dd><b>${esc(sup.name || '')}</b> · ${esc(sup.contactName || '')} ${esc(sup.phone || '')} · ${esc(po.paymentTerms || '')}</dd>
        <dt>สาขา</dt><dd>${esc((S.get('branches', po.branchId) || {}).name || '')}</dd><dt>วันที่สั่ง / กำหนดรับ</dt><dd>${F.date(po.orderDate)} / ${F.date(po.expectedDate)}</dd>
        <dt>อ้างอิงใบขอซื้อ</dt><dd>${(po.prIds || []).map(id => esc((S.get('purchase_requests', id) || {}).code || '')).join(', ') || 'สั่งซื้อตรง'}</dd><dt>ผู้อนุมัติ</dt><dd>${esc(po.approvedBy || '–')}${po.decisionNote ? ` <span class="small muted">(${esc(po.decisionNote)})</span>` : ''}</dd>
        ${po.cancelReason || po.closeReason ? `<dt>เหตุผล${po.cancelReason ? 'ยกเลิก' : 'ปิด'}</dt><dd>${esc(po.cancelReason || po.closeReason)}</dd>` : ''}<dt>เอกสารแนบ</dt><dd>${U.attachmentsHtml(po.attachments)}</dd></dl>
        ${approvalBox(po.id)}${linesTable(po.lines, po)}
        <p class="right">ก่อน VAT ${F.money(po.subtotal)} · VAT ${F.money(po.vat)} · <b>รวม ${F.money(po.total)} บาท</b></p>
        ${(po.receipts || []).length ? `<h3>การรับสินค้า</h3><table class="tbl"><thead><tr><th>เลขที่รับ</th><th>วันที่</th><th>ใบกำกับ/ใบส่งของ</th><th>รายการ</th><th class="num">มูลค่า (รวม VAT)</th><th>ผู้รับ</th></tr></thead><tbody>${po.receipts.map(r => `<tr><td>${esc(r.no)}</td><td>${F.date(r.date)}</td><td>${esc(r.invoiceNo || '–')}</td><td class="small">${r.lines.map(x => `${esc(po.lines[x.idx].description)} × ${F.round2(x.qty)}${x.lot ? ` (ล็อต ${esc(x.lot)}${x.expiryDate ? ' หมดอายุ ' + F.date(x.expiryDate) : ''})` : ''}`).join('<br>')}</td><td class="num">${F.money(r.amount)}</td><td>${esc(r.by)}</td></tr>`).join('')}</tbody></table>
          <p class="small muted">รับสินค้าแล้วเพิ่มสต็อกในคลังสาขาและลงค่าใช้จ่ายตามหมวดอัตโนมัติ</p>` : ''}
        <h3 style="margin-top:10px">ประวัติการดำเนินการ</h3>${historyHtml(po.history)}`,
      footer: [{ label: 'ปิด', onClick: x => x.close() }]
    });
    const ed = canEdit(), btns = [];
    if (ed && ['draft', 'rejected'].includes(po.status)) {
      btns.push(['แก้ไข', '', () => { m.close(); poForm(po); }]);
      btns.push(['ส่งขออนุมัติ', 'primary', () => { m.close(); run(() => E.svc.submitPO(po.id), `ส่ง ${po.code} ขออนุมัติแล้ว`); }]);
    }
    if (ed && po.status === 'approved') btns.push(['ส่งให้ผู้จำหน่ายแล้ว', '', () => { m.close(); run(() => E.svc.markOrdered(po.id), 'บันทึกการส่งใบสั่งซื้อแล้ว'); }]);
    if (ed && ['approved', 'ordered', 'partial'].includes(po.status)) btns.push(['รับสินค้า', 'primary', () => { m.close(); receiveForm(po); }]);
    if (ed && po.status === 'partial') btns.push(['ปิด PO (ไม่รับส่วนที่เหลือ)', 'ghost', () => { m.close(); askReason(`ปิดใบสั่งซื้อ ${po.code}`, r => E.svc.closePO(po.id, r)); }]);
    if (ed && ['draft', 'pending', 'approved', 'ordered', 'rejected'].includes(po.status) && !(po.receipts || []).length) btns.push(['ยกเลิก', 'danger', () => { m.close(); askReason(`ยกเลิกใบสั่งซื้อ ${po.code}`, r => E.svc.cancelPO(po.id, r)); }]);
    approvalButtons(po.id, m).forEach(b => btns.push([b.label, b.cls, b.onClick]));
    if (!['draft', 'cancelled'].includes(po.status)) btns.push(['พิมพ์ / PDF', 'ghost', () => printPO(po)]);
    addFooter(m, null, btns);
  }
  function printPO(po) {
    const S = E.store, F = E.fmt;
    const sup = S.get('suppliers', po.supplierId) || {}, br = S.get('branches', po.branchId) || {};
    E.ui.printDoc(`ใบสั่งซื้อ ${po.code}`, `<h1>ใบสั่งซื้อ (Purchase Order)</h1>
      <table class="kv"><tr><td>เลขที่</td><td><b>${esc(po.code)}</b></td></tr><tr><td>วันที่สั่งซื้อ / กำหนดส่ง</td><td>${F.date(po.orderDate)} / ${F.date(po.expectedDate)}</td></tr>
      <tr><td>ผู้จำหน่าย</td><td>${esc(sup.name || '')}<br>${esc(sup.address || '')} โทร ${esc(sup.phone || '')}${sup.taxId ? ' · เลขผู้เสียภาษี ' + esc(sup.taxId) : ''}</td></tr>
      <tr><td>ส่งสินค้าที่</td><td>${esc(br.name || '')} ${esc(po.deliveryAddress || br.address || '')}</td></tr><tr><td>เงื่อนไขการชำระเงิน</td><td>${esc(po.paymentTerms || '')}</td></tr></table>
      <table><thead><tr><th>#</th><th>รายการ</th><th class="num">จำนวน</th><th>หน่วย</th><th class="num">ราคา/หน่วย</th><th class="num">จำนวนเงิน</th></tr></thead><tbody>${po.lines.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.description)}</td><td class="num">${F.round2(l.qty)}</td><td>${esc(F.labels.unit[l.unit] || l.unit || '')}</td><td class="num">${F.money(l.unitPrice)}</td><td class="num">${F.money(E.calc.lineAmount(l))}</td></tr>`).join('')}
      <tr><td colspan="5" class="num">รวมก่อน VAT</td><td class="num">${F.money(po.subtotal)}</td></tr><tr><td colspan="5" class="num">VAT ${po.vatPct || 0}%</td><td class="num">${F.money(po.vat)}</td></tr><tr><td colspan="5" class="num"><b>รวมทั้งสิ้น</b></td><td class="num"><b>${F.money(po.total)}</b></td></tr></tbody></table>
      ${po.note ? `<p>หมายเหตุ: ${esc(po.note)}</p>` : ''}<div class="sign"><div>ผู้สั่งซื้อ</div><div>ผู้อนุมัติ ${esc(po.approvedBy || '')}</div><div>ผู้จำหน่าย (ยืนยันรับคำสั่งซื้อ)</div></div>`);
  }
  function receiveForm(po) {
    const F = E.fmt, U = E.ui, C = E.calc, S = E.store;
    const out = C.outstanding(po).filter(o => o.remain > 0);
    U.formModal({
      title: `รับสินค้าตาม ${po.code} — ${supName(po.supplierId)}`, size: 'xl', values: { date: F.today(), invoiceNo: '' },
      intro: '<p class="small muted">ระบุจำนวนที่รับจริง (รับบางส่วนได้) · สินค้าในคลังจะเพิ่มสต็อกตามล็อต/วันหมดอายุ และลงค่าใช้จ่ายตามหมวดอัตโนมัติ</p>',
      fields: [
        { key: 'date', label: 'วันที่รับ', type: 'date', required: true }, { key: 'invoiceNo', label: 'เลขที่ใบกำกับภาษี/ใบส่งของ' },
        { key: 'lines', label: 'รายการรับ', type: 'custom', full: true, render: () => U.h(`<table class="tbl"><thead><tr><th>รายการ</th><th class="num">ค้างรับ</th><th class="num" style="width:110px">รับครั้งนี้</th><th style="width:120px">ล็อต</th><th style="width:150px">วันหมดอายุ</th></tr></thead><tbody>
          ${out.map(o => { const it = o.line.itemId && S.get('inventory_items', o.line.itemId); const exp = it && ['ยา', 'เวชภัณฑ์', 'อาหารและวัตถุดิบ'].includes(it.category); return `<tr data-idx="${o.idx}"><td>${esc(o.line.description)}${it ? '' : ' <span class="small muted">(ไม่เข้าคลัง)</span>'}</td><td class="num">${F.round2(o.remain)} ${esc(F.labels.unit[o.line.unit] || '')}</td><td><input type="number" class="q" min="0" step="any" value="${o.remain}" style="text-align:right"></td><td>${it ? '<input type="text" class="lot" placeholder="ล็อต">' : '–'}</td><td>${exp ? '<input type="date" class="exp">' : '–'}</td></tr>`; }).join('')}</tbody></table>`),
          read: el => [...el.querySelectorAll('tr[data-idx]')].map(tr => ({ idx: Number(tr.dataset.idx), qty: Number(tr.querySelector('.q').value) || 0, lot: tr.querySelector('.lot') ? tr.querySelector('.lot').value.trim() : '', expiryDate: tr.querySelector('.exp') ? tr.querySelector('.exp').value : '' })) },
        { key: 'note', label: 'หมายเหตุ (เช่น สินค้าชำรุด/ขาด)', type: 'textarea' }
      ],
      saveLabel: 'บันทึกรับสินค้า',
      onSave: v => { const r = E.svc.receivePO(po.id, v); U.toast(r.status === 'received' ? `รับสินค้าครบ ${r.code} แล้ว — เพิ่มสต็อกและลงค่าใช้จ่ายแล้ว` : `รับสินค้าบางส่วน ${r.code} แล้ว`); E.app.route(); }
    });
  }
  function poTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth, C = E.calc;
    if (canEdit()) {
      const bar = U.h('<div class="row" style="margin-bottom:10px"><button class="btn">+ ใบสั่งซื้อตรง (ไม่มี PR)</button></div>');
      bar.querySelector('button').addEventListener('click', () => poForm(null));
      el.appendChild(bar);
    }
    el.appendChild(U.table({
      columns: [
        { key: 'code', label: 'เลขที่' }, { key: 'orderDate', label: 'วันที่สั่ง', render: p => F.date(p.orderDate), sort: p => p.orderDate },
        { key: 'branch', label: 'สาขา', render: p => esc(brCode(p.branchId)), csv: p => brCode(p.branchId) },
        { key: 'sup', label: 'ผู้จำหน่าย', render: p => esc(supName(p.supplierId)), sort: p => supName(p.supplierId), csv: p => supName(p.supplierId) },
        { key: 'exp', label: 'กำหนดรับ', render: p => F.date(p.expectedDate) + (C.poLate(p) ? ' ' + F.badge('เลยกำหนด', 'danger') : ''), sort: p => p.expectedDate || '', csv: p => p.expectedDate },
        { key: 'total', label: 'ยอดรวม (รวม VAT)', align: 'right', render: p => F.money(p.total), sort: p => p.total, csv: p => p.total },
        { key: 'recv', label: 'รับแล้ว', align: 'right', render: p => (p.receipts || []).length ? F.money((p.receipts || []).reduce((s, r) => s + r.amount, 0)) : '–', sort: p => (p.receipts || []).reduce((s, r) => s + r.amount, 0), csv: p => (p.receipts || []).reduce((s, r) => s + r.amount, 0) },
        { key: 'status', label: 'สถานะ', render: p => F.statusBadge('poStatus', p.status) + (p.status === 'pending' && pendingApproval(p.id) && C.canDecide(pendingApproval(p.id)).ok ? ' ' + F.badge('รอคุณอนุมัติ', 'danger') : ''), csv: p => F.statusText('poStatus', p.status) }
      ],
      rows: () => S.all('purchase_orders').filter(p => A.inScope(p.branchId)),
      searchFn: p => [p.code, supName(p.supplierId), p.lines.map(l => l.description).join(' ')].join(' '),
      filters: [{ key: 'status', label: 'สถานะ', options: F.options(F.labels.poStatus) }, { key: 'supplierId', label: 'ผู้จำหน่าย', options: S.all('suppliers').map(s => ({ value: s.id, label: s.name })) },
        { key: 'late', label: 'กำหนดรับ', options: [{ value: 'late', label: 'เลยกำหนด' }], test: p => C.poLate(p) }, ...(A.scopeIds() ? [] : [{ key: 'branchId', label: 'สาขา', options: A.allowedBranches().map(b => ({ value: b.id, label: b.code })) }])],
      defaultSort: 'code', defaultDir: 'desc', exportName: 'ใบสั่งซื้อ', onRowClick: poDetail,
      footer: rows => `<tr><td colspan="5" class="right"><b>รวม ${rows.length} ใบ</b></td><td class="num"><b>${F.money(rows.reduce((s, p) => s + p.total, 0))}</b></td><td colspan="2"></td></tr>`
    }));
  }
  function receiveTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth, C = E.calc;
    el.appendChild(U.h('<p class="small muted">รายการที่ยังค้างรับจากใบสั่งซื้อที่อนุมัติ/สั่งซื้อแล้ว — กด "รับสินค้า" เพื่อบันทึกการรับเข้าคลัง</p>'));
    const rows = [];
    S.all('purchase_orders').filter(p => ['approved', 'ordered', 'partial'].includes(p.status) && A.inScope(p.branchId)).forEach(po => C.outstanding(po).filter(o => o.remain > 0).forEach(o => rows.push({ po, o })));
    el.appendChild(U.table({
      columns: [
        { key: 'po', label: 'ใบสั่งซื้อ', render: r => `<b>${esc(r.po.code)}</b><div class="small muted">${esc(supName(r.po.supplierId))} · ${esc(brCode(r.po.branchId))}</div>`, sort: r => r.po.code, csv: r => r.po.code },
        { key: 'item', label: 'รายการ', render: r => esc(r.o.line.description), csv: r => r.o.line.description },
        { key: 'ord', label: 'สั่ง', align: 'right', render: r => F.round2(r.o.ordered) }, { key: 'rec', label: 'รับแล้ว', align: 'right', render: r => F.round2(r.o.received) },
        { key: 'rem', label: 'ค้างรับ', align: 'right', render: r => `<b>${F.round2(r.o.remain)}</b> ${esc(F.labels.unit[r.o.line.unit] || '')}`, sort: r => r.o.remain, csv: r => r.o.remain },
        { key: 'exp', label: 'กำหนดรับ', render: r => F.date(r.po.expectedDate) + (C.poLate(r.po) ? ' ' + F.badge('เลยกำหนด', 'danger') : ''), sort: r => r.po.expectedDate || '', csv: r => r.po.expectedDate },
        { key: 'st', label: 'สถานะ PO', render: r => F.statusBadge('poStatus', r.po.status), csv: r => F.statusText('poStatus', r.po.status) }
      ],
      rows: () => rows, searchFn: r => r.po.code + ' ' + r.o.line.description + ' ' + supName(r.po.supplierId), exportName: 'สินค้าค้างรับ', defaultSort: 'exp',
      actions: r => canEdit() ? [{ label: 'รับสินค้า', cls: 'primary', onClick: () => receiveForm(r.po) }] : [], emptyText: 'ไม่มีสินค้าค้างรับ'
    }));
  }

  function render(el, params) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth, C = E.calc;
    const ids = A.scopeIds(), m0 = F.today().slice(0, 8) + '01';
    const st = C.purchaseStats(ids, m0, F.today());
    el.appendChild(U.h('<div class="page-head"><div><h2>จัดซื้อ</h2><div class="sub">ใบขอซื้อ → อนุมัติตามวงเงิน → ใบสั่งซื้อ → รับสินค้า (เพิ่มสต็อก + ลงค่าใช้จ่ายอัตโนมัติ) · ตรวจราคาเทียบการซื้อครั้งก่อน</div></div></div>'));
    el.appendChild(U.h(U.kpis([
      ['PR รออนุมัติ', F.int(st.prPending), 'ใบ', st.prPending ? 'warn' : ''], ['PR อนุมัติแล้ว รอออก PO', F.int(st.prApproved), 'ใบ'],
      ['PO รออนุมัติ', F.int(st.poPending), 'ใบ', st.poPending ? 'warn' : ''], ['PO ค้างรับสินค้า', F.int(st.poOpen), `เลยกำหนด ${st.poLate} ใบ`, st.poLate ? 'warn' : ''],
      ['ยอดสั่งซื้อเดือนนี้', F.baht(st.spend), 'PO ที่อนุมัติแล้ว', 'accent'], ['รับสินค้าเดือนนี้', F.baht(st.received), 'ลงค่าใช้จ่ายแล้ว']
    ])));
    el.appendChild(U.tabs([
      { key: 'pr', label: 'ใบขอซื้อ (PR)', render: prTab },
      { key: 'po', label: 'ใบสั่งซื้อ (PO)', render: poTab },
      { key: 'receive', label: 'รับสินค้า', render: receiveTab }
    ], E.app.pickTab('purchasing', params, 'pr'), k => E.app.setTab('purchasing', k)));
  }

  E.purchasing = { prDetail, poDetail, prForm, newPRFromLowStock: branchId => { E.ui.setBranchOne && E.ui.setBranchOne(branchId); prForm(null); } };
  E.app.register({ key: 'purchasing', phase: 3, render });
})(window.ECEMS);
