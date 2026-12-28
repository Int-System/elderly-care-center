/* เมนู 17 — รายรับ (Phase 1: แพ็กเกจ, รายการบริการ, สัญญาค่าบริการรายผู้ป่วย) + คอมโพเนนต์สัญญาที่ใช้ในหน้าผู้สูงอายุ */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const state = { tab: 'contracts' };
  const CT = {};
  const canEdit = () => E.auth.can('revenue', 'edit');

  /* ---------- ตัวแก้ไขบริการเสริม ---------- */
  function addonEditor(vals) {
    const S = E.store, F = E.fmt;
    const items = S.all('service_items').filter(s => s.status !== 'inactive');
    const wrap = E.ui.h(`<div><table class="tbl addon-table"><thead><tr><th>รายการ</th><th class="num">จำนวน</th><th class="num">ราคาตกลง/หน่วย</th><th>ความถี่</th><th class="num">รวม/เดือน</th><th></th></tr></thead><tbody></tbody></table>
      <button type="button" class="btn sm" style="margin-top:6px">+ เพิ่มบริการเสริม</button></div>`);
    const tb = wrap.querySelector('tbody');
    const addRow = a => {
      const tr = E.ui.h(`<tr><td><select class="ai">${'<option value="">— เลือก —</option>' + items.map(s => `<option value="${s.id}" ${s.id === a.serviceItemId ? 'selected' : ''}>${esc(s.name)} (${F.money(s.price)}/${esc(F.labels.unit[s.unit] || s.unit)})</option>`).join('')}</select></td>
        <td><input class="aq" type="number" min="0" step="1" value="${a.qty == null ? 1 : a.qty}" style="width:80px;text-align:right"></td>
        <td><input class="ap" type="number" min="0" step="0.01" value="${a.unitPrice == null ? '' : a.unitPrice}" style="width:120px;text-align:right"></td>
        <td><select class="af">${Object.entries(F.labels.frequency).map(([k, l]) => `<option value="${k}" ${k === (a.frequency || 'monthly') ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
        <td class="num at"></td><td><button type="button" class="btn sm danger">ลบ</button></td></tr>`);
      const upd = () => { const q = Number(tr.querySelector('.aq').value) || 0, p = Number(tr.querySelector('.ap').value) || 0; tr.querySelector('.at').textContent = tr.querySelector('.af').value === 'monthly' ? F.money(q * p) : 'ตามจริง'; };
      tr.querySelector('.ai').addEventListener('change', e => { const s = S.get('service_items', e.target.value); if (s) tr.querySelector('.ap').value = s.price; upd(); });
      tr.addEventListener('input', upd); tr.addEventListener('change', upd);
      tr.querySelector('.danger').addEventListener('click', () => { tr.remove(); wrap.dispatchEvent(new Event('input', { bubbles: true })); });
      tb.appendChild(tr); upd();
    };
    (vals.addons || []).forEach(addRow);
    wrap.querySelector('.btn.sm:not(.danger)').addEventListener('click', () => addRow({}));
    return wrap;
  }
  function readAddons(wrap) {
    return Array.from(wrap.querySelectorAll('tbody tr')).map(tr => {
      const id = tr.querySelector('.ai').value, s = E.store.get('service_items', id);
      return { serviceItemId: id, name: s ? s.name : '', qty: Number(tr.querySelector('.aq').value) || 0, unitPrice: tr.querySelector('.ap').value === '' ? null : Number(tr.querySelector('.ap').value), frequency: tr.querySelector('.af').value };
    });
  }

  /* ---------- ฟอร์มสัญญา ---------- */
  function pkgOptions(v) {
    const S = E.store, F = E.fmt;
    const p = S.get('patients', v.patientId);
    return S.all('packages').filter(k => k.businessLine === v.businessLine && (k.status === 'active' || k.id === v.packageId) && (!k.branchId || !p || k.branchId === p.branchId))
      .map(k => ({ value: k.id, label: `${k.code} ${k.name} — ${F.money(k.price)}/${F.labels.unit[k.unit] || k.unit}` }));
  }
  function summaryHtml(v) {
    const F = E.fmt, C = E.calc, set = E.store.settings();
    if (!v.agreedPrice) return '<span class="muted">กรอกราคาตกลงเพื่อดูสรุป</span>';
    const d = C.discountPct(v), need = C.needsApproval(v);
    return `<div class="alert ${need ? 'warn' : 'success'}" style="display:block">
      ราคามาตรฐาน <b>${F.money(v.standardPrice)}</b> · ราคาหลังส่วนลด <b>${F.money(C.netBase(v))}</b> · ต่างจากมาตรฐาน <b>${F.pct(d)}</b><br>
      บริการเสริมประจำ ${F.money(C.addonsMonthly(v))} · <b>ยอดเรียกเก็บประจำงวด ≈ ${F.money(C.contractMonthly(v))} บาท</b>
      ${need ? `<br>⚠️ ต่ำกว่าราคามาตรฐานเกิน ${set.discountApprovalPct}% ${E.auth.canApprove() ? '— คุณมีสิทธิ์สำนักงานใหญ่ สัญญาจะมีผลทันทีพร้อมบันทึกผู้อนุมัติ' : '— เมื่อยื่นแล้วต้องรอสำนักงานใหญ่อนุมัติก่อนสัญญามีผล'}` : ''}</div>`;
  }
  CT.openForm = (patientId, existing, onDone) => {
    const S = E.store, F = E.fmt, U = E.ui, C = E.calc;
    if (existing && !['draft', 'pending'].includes(existing.status)) return U.alertBox('แก้ไขได้เฉพาะสัญญาสถานะร่างหรือรออนุมัติ — สัญญาที่มีผลให้ใช้ "ปรับราคา"');
    const fixed = !!patientId || !!existing;
    const patients = S.all('patients').filter(p => E.auth.allowedBranches().some(b => b.id === p.branchId) && E.auth.inScope(p.branchId));
    const pt = S.get('patients', patientId || (existing && existing.patientId));
    const init = existing ? JSON.parse(JSON.stringify(existing)) : {
      patientId: patientId || '', businessLine: pt && pt.customerType === 'homecare' ? 'homecare' : 'residential', discountType: 'none', discountValue: 0, addons: [],
      billingDay: 1, creditDays: 7, startDate: pt && pt.admitDate && E.calc.isResident(pt) ? pt.admitDate : F.today(),
      payerName: pt ? (pt.emergencyName || '').replace(/ \(.*\)$/, '') : '', payerRelation: pt ? pt.primaryContact : '', payerPhone: pt ? pt.emergencyPhone : '', payerAddress: pt ? pt.address : ''
    };
    const fields = [
      { key: 'patientId', label: 'ผู้สูงอายุ', type: 'select', required: true, readonly: fixed, rebuild: true, options: () => patients.map(p => ({ value: p.id, label: `${F.personName(p)} (${p.code})` })) },
      { key: 'businessLine', label: 'สายธุรกิจ', type: 'select', required: true, rebuild: true, options: F.options(F.labels.businessLine) },
      { key: 'packageId', label: 'แพ็กเกจ', type: 'select', required: true, full: true, options: pkgOptions },
      { key: 'std', label: 'ราคามาตรฐาน (ดึงจากแพ็กเกจ)', type: 'display', display: v => { const k = S.get('packages', v.packageId); return k ? `${F.money(k.price)} บาท/${esc(F.labels.unit[k.unit] || k.unit)}` : '–'; } },
      { key: 'agreedPrice', label: 'ราคาตกลง (บาท)', type: 'money', required: true, min: 0, help: 'ราคาที่ตกลงกับผู้สูงอายุ/ครอบครัว — ล็อกไว้ตลอดสัญญา' },
      { key: 'priceReason', label: 'เหตุผลที่ราคาต่างจากมาตรฐาน', full: true },
      { key: 'discountType', label: 'ส่วนลดประจำ', type: 'select', required: true, options: F.options(F.labels.discountType) },
      { key: 'discountValue', label: 'มูลค่าส่วนลด', type: 'number', min: 0 },
      { key: 'addons', label: 'บริการเสริมประจำ', type: 'custom', render: addonEditor, read: readAddons },
      { key: 'calc', label: 'สรุปค่าบริการ', type: 'display', full: true, display: v => `<div id="ct-sum">${summaryHtml(Object.assign({}, v, { standardPrice: (S.get('packages', v.packageId) || {}).price }))}</div>` },
      { type: 'section', label: 'การเรียกเก็บเงิน' },
      { key: 'deposit', label: 'เงินมัดจำ (บาท)', type: 'money', min: 0, help: 'เป็นหนี้สิน ไม่นับเป็นรายรับ' },
      { key: 'billingCycle', label: 'รอบเรียกเก็บ', type: 'select', required: true, options: F.options(F.labels.billingCycle) },
      { key: 'billingDay', label: 'วันออกบิล (วันที่ของเดือน)', type: 'number', min: 1, max: 28, step: 1 },
      { key: 'creditDays', label: 'เครดิตเทอม (วัน)', type: 'number', min: 0, max: 120, step: 1 },
      { key: 'startDate', label: 'วันเริ่มสัญญา', type: 'date', required: true },
      { key: 'endDate', label: 'วันสิ้นสุดสัญญา', type: 'date', help: 'เว้นว่าง = ไม่กำหนด' },
      { type: 'section', label: 'ผู้ชำระเงิน' },
      { key: 'payerName', label: 'ชื่อผู้ชำระเงิน', required: true },
      { key: 'payerRelation', label: 'ความสัมพันธ์' },
      { key: 'payerPhone', label: 'เบอร์โทร', type: 'phone', required: true },
      { key: 'payerAddress', label: 'ที่อยู่ออกบิล', type: 'textarea' },
      { key: 'note', label: 'หมายเหตุ / อ้างอิงเอกสารสัญญา', type: 'textarea' }
    ];
    const form = U.form(fields, init);
    const refresh = () => {
      const v = U.readForm(form);
      v.standardPrice = (S.get('packages', v.packageId) || {}).price;
      const el = form.querySelector('#ct-sum'); if (el) el.innerHTML = summaryHtml(v);
    };
    form.addEventListener('input', refresh);
    form.addEventListener('change', e => {
      if (e.target.name === 'packageId') {
        const k = S.get('packages', e.target.value);
        if (k) {
          form.querySelector('[name=agreedPrice]').value = k.price;
          const dep = form.querySelector('[name=deposit]');
          if (dep && !dep.value && k.businessLine === 'residential') dep.value = k.price;
          const cyc = form.querySelector('[name=billingCycle]');
          if (cyc && !cyc.value) cyc.value = ['hour', 'visit', 'shift'].includes(k.unit) ? 'per_visit' : 'monthly';
        }
      }
      refresh();
    });
    const save = (m, asDraft) => {
      const v = U.readForm(form);
      const k = S.get('packages', v.packageId);
      v.standardPrice = k ? k.price : null;
      v.addons = (v.addons || []).filter(a => a.serviceItemId || a.unitPrice != null);
      const errs = Object.assign(U.validate(fields, v), E.svc.contractErrors(v, existing));
      if (k && E.store.get('patients', v.patientId) && k.branchId && k.branchId !== E.store.get('patients', v.patientId).branchId) errs.packageId = 'แพ็กเกจนี้ใช้ได้เฉพาะสาขาอื่น';
      if (!U.showErrors(form, errs)) return;
      delete v.std; delete v.calc; delete v.id;
      try {
        const c = E.svc.saveContract(v, existing, asDraft);
        m.close();
        U.toast(c.status === 'pending' ? 'ส่งขออนุมัติแล้ว — สัญญาจะมีผลเมื่อสำนักงานใหญ่อนุมัติ' : (c.status === 'draft' ? 'บันทึกร่างแล้ว' : 'สัญญามีผลแล้ว'), c.status === 'pending' ? 'warn' : 'success', 4500);
        if (onDone) onDone(c); else E.app.route();
      } catch (e) { U.alertBox(e.message, 'บันทึกไม่สำเร็จ'); }
    };
    U.modal({ title: existing ? `แก้ไขสัญญา ${existing.code}` : 'ทำสัญญาค่าบริการ', body: form, size: 'lg', footer: [
      { label: 'ยกเลิก', onClick: m => m.close() },
      { label: 'บันทึกร่าง', onClick: m => save(m, true) },
      { label: 'บันทึกและยื่น', cls: 'primary', onClick: m => save(m, false) }
    ] });
  };

  /* ---------- ดูสัญญา + การดำเนินการ ---------- */
  CT.view = id => {
    const S = E.store, F = E.fmt, U = E.ui, C = E.calc, A = E.auth;
    const c = S.get('patient_contracts', id);
    if (!c) return;
    const p = S.get('patients', c.patientId), k = S.get('packages', c.packageId), br = S.get('branches', c.branchId);
    const hist = S.find('contract_history', h => h.contractId === c.id).sort((a, b) => String(b.at || b.createdAt).localeCompare(String(a.at || a.createdAt)));
    const apv = S.find('approvals', a => a.docId === c.id);
    const body = U.h(`<div>
      <div class="row" style="margin-bottom:10px">${F.statusBadge('contractStatus', c.status)} ${F.badge(F.labels.businessLine[c.businessLine], 'teal')} <span class="muted small">เวอร์ชันราคา ${c.contractVersion || 1}</span></div>
      <dl class="kv">
        <dt>ผู้สูงอายุ</dt><dd>${p ? `<a href="#/patients/${p.id}">${esc(F.fullName(p))}</a> (${esc(p.code)})` : '–'}</dd>
        <dt>สาขา</dt><dd>${esc(br ? br.name : '–')}</dd>
        <dt>แพ็กเกจ</dt><dd>${k ? esc(`${k.code} ${k.name}`) : '–'}</dd>
        <dt>ราคามาตรฐาน (ณ วันทำสัญญา)</dt><dd>${F.money(c.standardPrice)} บาท</dd>
        <dt>ราคาตกลง</dt><dd><b>${F.money(c.agreedPrice)} บาท</b> ${c.priceReason ? `<span class="small muted">— ${esc(c.priceReason)}</span>` : ''}</dd>
        <dt>ส่วนลดประจำ</dt><dd>${c.discountType === 'none' || !c.discountValue ? 'ไม่มี' : (c.discountType === 'percent' ? c.discountValue + '%' : F.money(c.discountValue) + ' บาท')}</dd>
        <dt>ต่างจากราคามาตรฐาน</dt><dd>${F.pct(C.discountPct(c))}</dd>
        <dt>บริการเสริมประจำ</dt><dd>${(c.addons || []).length ? (c.addons).map(a => `${esc(a.name)} × ${a.qty} @ ${F.money(a.unitPrice)} (${F.labels.frequency[a.frequency]})`).join('<br>') : 'ไม่มี'}</dd>
        <dt>ยอดเรียกเก็บประจำงวด</dt><dd><b>${F.money(C.contractMonthly(c))} บาท</b> · ${esc(F.labels.billingCycle[c.billingCycle] || '')} · ออกบิลวันที่ ${c.billingDay || '–'} · เครดิต ${c.creditDays || 0} วัน</dd>
        <dt>เงินมัดจำ</dt><dd>${F.money(c.deposit)} บาท</dd>
        <dt>ระยะเวลา</dt><dd>${F.date(c.startDate)} – ${c.endDate ? F.date(c.endDate) : 'ไม่กำหนด'} ${c.endReason ? `<span class="small muted">(${esc(c.endReason)})</span>` : ''}</dd>
        <dt>ผู้ชำระเงิน</dt><dd>${esc(c.payerName || '–')} ${c.payerRelation ? '(' + esc(c.payerRelation) + ')' : ''} · ${esc(c.payerPhone || '')}<div class="small muted">${esc(c.payerAddress || '')}</div></dd>
        <dt>อนุมัติ</dt><dd>${c.approvedBy ? `${esc(c.approvedBy)} · ${F.dateTime(c.approvedAt)} ${c.approvalNote ? '— ' + esc(c.approvalNote) : ''}` : (c.rejectedBy ? `ไม่อนุมัติโดย ${esc(c.rejectedBy)} — ${esc(c.approvalNote || '')}` : '–')}</dd>
        <dt>ผู้บันทึก</dt><dd>${esc(c.createdBy || '')} · ${F.dateTime(c.createdAt)}</dd>
      </dl>
      <h3 style="margin:16px 0 6px">ประวัติราคา</h3>
      ${hist.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>วันที่มีผล</th><th class="num">ราคาเดิม</th><th class="num">ราคาใหม่</th><th>เหตุผล</th><th>ผู้ปรับ</th><th>สถานะ</th></tr></thead><tbody>${hist.map(h => `<tr><td>${F.date(h.effectiveDate)}</td><td class="num">${F.money(h.oldValue)}</td><td class="num">${F.money(h.newValue)}</td><td>${esc(h.reason)}</td><td>${esc(h.by || '')}</td><td>${h.status === 'applied' ? F.badge('มีผลแล้ว', 'success') : F.statusBadge('approvalStatus', h.status === 'rejected' ? 'rejected' : 'pending')}</td></tr>`).join('')}</tbody></table></div>` : '<div class="small muted">ยังไม่เคยปรับราคา</div>'}
      ${apv.length ? `<h3 style="margin:16px 0 6px">การขออนุมัติ</h3>${apv.map(a => `<div class="small">${esc(a.code || '')} ${F.statusBadge('approvalStatus', a.status)} ${esc(a.title)} · ขอโดย ${esc(a.requestedBy)} ${F.dateTime(a.requestedAt)} ${a.decidedBy ? '· ตัดสินโดย ' + esc(a.decidedBy) : ''}</div>`).join('')}` : ''}
    </div>`);
    const btns = [{ label: 'ปิด', onClick: m => m.close() }];
    const act = (label, cls, fn) => btns.push({ label, cls, onClick: async m => { const ok = await fn(); if (ok !== false) { m.close(); E.app.route(); } } });
    const tryDo = (fn, msg) => { try { fn(); U.toast(msg); return true; } catch (e) { U.alertBox(e.message, 'ทำรายการไม่สำเร็จ'); return false; } };
    const pendHist = hist.find(h => h.status === 'pending');
    if (canEdit()) {
      if (c.status === 'pending' && A.canApprove()) {
        act('ไม่อนุมัติ', 'danger', async () => { const r = await U.promptText('ไม่อนุมัติสัญญา', 'เหตุผล', { danger: true, okLabel: 'ไม่อนุมัติ' }); return r == null ? false : tryDo(() => E.svc.decideContract(c.id, false, r), 'บันทึกไม่อนุมัติแล้ว'); });
        act('อนุมัติ', 'primary', async () => (await U.confirm(`อนุมัติสัญญา ${c.code}?\nราคาตกลง ${F.money(c.agreedPrice)} (ต่ำกว่ามาตรฐาน ${F.pct(C.discountPct(c))})`)) ? tryDo(() => E.svc.decideContract(c.id, true, ''), 'อนุมัติแล้ว — สัญญามีผล') : false);
      }
      if (['draft', 'pending'].includes(c.status)) {
        act('ยกเลิกสัญญา', 'danger', async () => { const r = await U.promptText('ยกเลิกสัญญา', 'เหตุผล', { danger: true }); return r == null ? false : tryDo(() => E.svc.cancelContract(c.id, r), 'ยกเลิกแล้ว'); });
        btns.push({ label: 'แก้ไข', onClick: m => { m.close(); CT.openForm(null, c); } });
      }
      if (c.status === 'draft') act('ยื่นสัญญา', 'primary', () => tryDo(() => { const r = E.svc.submitDraft(c.id); if (r.status === 'pending') U.toast('ส่งขออนุมัติแล้ว', 'warn'); }, 'ยื่นสัญญาแล้ว'));
      if (c.status === 'active') {
        if (pendHist && A.canApprove()) {
          act('ไม่อนุมัติการปรับราคา', 'danger', async () => { const r = await U.promptText('ไม่อนุมัติการปรับราคา', 'เหตุผล', { danger: true }); return r == null ? false : tryDo(() => E.svc.decidePriceChange(pendHist.id, false, r), 'บันทึกแล้ว'); });
          act('อนุมัติการปรับราคา', 'primary', async () => (await U.confirm(`อนุมัติปรับราคาเป็น ${F.money(pendHist.newValue)}?`)) ? tryDo(() => E.svc.decidePriceChange(pendHist.id, true, ''), 'อนุมัติแล้ว — ราคาใหม่มีผล') : false);
        }
        act('สิ้นสุดสัญญา', 'danger', () => endDialog(c));
        if (!pendHist) btns.push({ label: 'ปรับราคา', cls: 'primary', onClick: m => { m.close(); priceDialog(c); } });
      }
    }
    U.modal({ title: `สัญญา ${c.code}`, body, footer: btns, size: 'lg' });
  };
  function priceDialog(c) {
    const U = E.ui, F = E.fmt;
    const fields = [
      { key: 'cur', label: 'ราคาตกลงปัจจุบัน', type: 'display', display: () => F.money(c.agreedPrice) + ' บาท (มาตรฐาน ' + F.money(c.standardPrice) + ')' },
      { key: 'newPrice', label: 'ราคาตกลงใหม่ (บาท)', type: 'money', required: true, min: 0 },
      { key: 'effectiveDate', label: 'วันที่มีผล', type: 'date', required: true },
      { key: 'reason', label: 'เหตุผล', type: 'textarea', required: true },
      { key: 'x', label: '', type: 'display', full: true, display: () => '<div class="small muted">ระบบจะเก็บประวัติราคาเดิม→ใหม่ ไม่แก้ทับ และใบแจ้งหนี้ที่ออกไปแล้วไม่เปลี่ยนตาม ถ้าราคาใหม่ต่ำกว่ามาตรฐานเกินเกณฑ์ต้องรอ HQ อนุมัติ</div>' }
    ];
    const form = U.form(fields, { newPrice: c.agreedPrice, effectiveDate: E.fmt.addMonths(E.fmt.today().slice(0, 8) + '01', 1) });
    U.modal({ title: `ปรับราคาสัญญา ${c.code}`, body: form, footer: [{ label: 'ยกเลิก', onClick: m => m.close() }, { label: 'บันทึกการปรับราคา', cls: 'primary', onClick: m => {
      const v = U.readForm(form);
      const errs = U.validate(fields, v);
      if (v.newPrice === c.agreedPrice) errs.newPrice = 'ราคาเท่าเดิม';
      if (!U.showErrors(form, errs)) return;
      try { const r = E.svc.changePrice(c.id, v.newPrice, v.effectiveDate, v.reason); m.close(); U.toast(r === 'pending' ? 'ส่งขออนุมัติการปรับราคาแล้ว' : 'ปรับราคาแล้ว (สร้างเวอร์ชันใหม่)', r === 'pending' ? 'warn' : 'success'); E.app.route(); }
      catch (e) { U.alertBox(e.message, 'ทำรายการไม่สำเร็จ'); }
    } }] });
  }
  function endDialog(c) {
    return new Promise(resolve => {
      const U = E.ui;
      const fields = [{ key: 'endDate', label: 'วันที่สิ้นสุด', type: 'date', required: true }, { key: 'reason', label: 'เหตุผล', type: 'textarea', required: true }];
      const form = U.form(fields, { endDate: E.fmt.today() });
      let done = false;
      U.modal({ title: `สิ้นสุดสัญญา ${c.code}`, body: form, onClose: () => { if (!done) resolve(false); }, footer: [{ label: 'ยกเลิก', onClick: m => m.close() }, { label: 'สิ้นสุดสัญญา', cls: 'solid-danger', onClick: m => {
        const v = U.readForm(form);
        if (!U.showErrors(form, U.validate(fields, v))) return;
        try { E.svc.endContract(c.id, v.endDate, v.reason); done = true; m.close(); U.toast('สิ้นสุดสัญญาแล้ว'); resolve(true); }
        catch (e) { U.alertBox(e.message, 'ทำรายการไม่สำเร็จ'); }
      } }] });
    });
  }

  function contractColumns(withPatient) {
    const S = E.store, F = E.fmt, C = E.calc;
    return [
      { key: 'code', label: 'เลขที่สัญญา' },
      ...(withPatient ? [{ key: 'pt', label: 'ผู้สูงอายุ', render: c => { const p = S.get('patients', c.patientId); return p ? `<span class="nowrap">${esc(F.personName(p))}</span><div class="small muted">${esc(p.code)}</div>` : '–'; }, sort: c => F.personName(S.get('patients', c.patientId)) },
        { key: 'br', label: 'สาขา', render: c => esc((S.get('branches', c.branchId) || {}).code || '–') }] : []),
      { key: 'line', label: 'สายธุรกิจ', render: c => esc(F.labels.businessLine[c.businessLine]) },
      { key: 'pkg', label: 'แพ็กเกจ', render: c => esc((S.get('packages', c.packageId) || {}).name || '–') },
      { key: 'std', label: 'ราคามาตรฐาน', align: 'right', render: c => F.money(c.standardPrice), sort: c => c.standardPrice, csv: c => c.standardPrice },
      { key: 'agreed', label: 'ราคาตกลง', align: 'right', render: c => F.money(c.agreedPrice) + (Number(c.agreedPrice) !== Number(c.standardPrice) ? ' <span class="badge tone-warn">กำหนดเอง</span>' : ''), sort: c => c.agreedPrice, csv: c => c.agreedPrice },
      { key: 'disc', label: 'ต่างจากมาตรฐาน', align: 'right', render: c => F.pct(C.discountPct(c)), sort: c => C.discountPct(c) },
      { key: 'monthly', label: 'ยอด/งวด', align: 'right', render: c => F.money(C.contractMonthly(c)), sort: c => C.contractMonthly(c), csv: c => C.contractMonthly(c) },
      { key: 'period', label: 'ระยะเวลา', render: c => `${F.date(c.startDate)} – ${c.endDate ? F.date(c.endDate) : '…'}`, sort: c => c.startDate },
      { key: 'status', label: 'สถานะ', render: c => F.statusBadge('contractStatus', c.status) + (S.first('contract_history', h => h.contractId === c.id && h.status === 'pending') ? ' <span class="badge tone-warn">รออนุมัติปรับราคา</span>' : ''), csv: c => F.statusText('contractStatus', c.status) }
    ];
  }

  /* แท็บสัญญาในหน้าผู้สูงอายุ */
  CT.panel = (el, p) => {
    const S = E.store, F = E.fmt, C = E.calc, U = E.ui;
    const act = ['residential', 'homecare'].map(l => C.activeContract(p.id, l)).filter(Boolean);
    el.appendChild(U.h(`<div class="grid grid-kpi" style="margin-bottom:16px">${act.length ? act.map(c => U.kpi(`สัญญาที่มีผล (${F.labels.businessLine[c.businessLine]})`, F.money(C.contractMonthly(c)), `${esc(c.code)} · ราคาตกลง ${F.money(c.agreedPrice)} · มัดจำ ${F.money(c.deposit)} บาท`, 'accent')).join('') : U.kpi('สัญญาที่มีผล', 'ไม่มี', 'ทำสัญญาเพื่อล็อกราคาตกลงรายคน', 'pending')}
      ${E.auth.can('revenue', 'view') ? U.kpi('ยอดค้างชำระ', F.money(C.patientBalance(p.id)), 'บาท — รวมทุกใบที่ยังไม่ชำระครบ', C.patientBalance(p.id) > 0 ? 'warn' : '') + U.kpi('เงินมัดจำคงเหลือ', F.money(C.depositBalance(p.id)), 'บาท (หนี้สิน ไม่ใช่รายรับ)') : ''}</div>`));
    if (canEdit()) {
      const b = U.h('<div class="row" style="margin-bottom:10px"><button class="btn primary">+ ทำสัญญาใหม่</button></div>');
      b.querySelector('button').addEventListener('click', () => CT.openForm(p.id));
      el.appendChild(b);
    }
    el.appendChild(U.table({ rows: () => S.find('patient_contracts', c => c.patientId === p.id), columns: contractColumns(false), onRowClick: c => CT.view(c.id), defaultSort: 'period', defaultDir: 'desc', exportName: 'สัญญา_' + p.code, searchFn: false }));
    if (E.invoices) E.invoices.patientPanel(el, p);
  };

  /* ---------- หน้าเมนู ---------- */
  function contractsTab(el) {
    const S = E.store, F = E.fmt, A = E.auth, U = E.ui;
    const cs = E.calc.contractStats(A.scopeIds());
    const pendings = S.all('approvals').filter(a => a.status === 'pending' && A.inScope(a.branchId) && ['contract', 'contract_price_change'].includes(a.docType));
    el.appendChild(U.h(`<div class="grid grid-kpi" style="margin-bottom:16px">${U.kpi('สัญญาที่มีผล', F.int(cs.active), 'ฉบับ', 'accent')}${U.kpi('รายได้ตามสัญญา/เดือน', F.money(cs.monthlyRevenue), 'บาท (เฉพาะรอบรายเดือน)')}${U.kpi('ส่วนลดจากราคามาตรฐาน/เดือน', F.money(cs.priceGap), 'บาท')}${U.kpi('รออนุมัติ', F.int(cs.pending), 'สัญญา/การปรับราคา')}</div>`));
    if (pendings.length) {
      const box = U.h(`<div class="card" style="margin-bottom:16px"><div class="card-head"><h3>รายการรออนุมัติ</h3>${A.canApprove() ? '' : '<span class="small muted">— รอสำนักงานใหญ่พิจารณา</span>'}</div><div class="alert-list"></div></div>`);
      pendings.forEach(a => {
        const it = U.h(`<a href="#" class="alert-item" style="color:inherit;text-decoration:none"><span class="lvl warn"></span><div><b>${esc(a.title)}</b><div class="small muted">${esc(a.code || '')} · ขอโดย ${esc(a.requestedBy)} · ${F.dateTime(a.requestedAt)}</div></div></a>`);
        it.addEventListener('click', e => { e.preventDefault(); CT.view(a.docId); });
        box.querySelector('.alert-list').appendChild(it);
      });
      el.appendChild(box);
    }
    if (canEdit()) {
      const b = U.h('<div class="row" style="margin-bottom:10px"><button class="btn primary">+ ทำสัญญาใหม่</button><span class="small muted">หรือทำจากหน้าผู้สูงอายุ › แท็บสัญญาและค่าบริการ</span></div>');
      b.querySelector('button').addEventListener('click', () => CT.openForm(null));
      el.appendChild(b);
    }
    el.appendChild(U.table({
      rows: () => S.all('patient_contracts').filter(c => A.inScope(c.branchId) && A.allowedBranches().some(b => b.id === c.branchId)),
      columns: contractColumns(true), onRowClick: c => CT.view(c.id), defaultSort: 'code', defaultDir: 'desc', exportName: 'สัญญาค่าบริการ',
      searchFn: c => { const p = S.get('patients', c.patientId); return [c.code, p && p.firstName, p && p.lastName, p && p.code, c.payerName].join(' '); },
      filters: [
        { key: 'status', label: 'สถานะ', options: F.options(F.labels.contractStatus) },
        { key: 'businessLine', label: 'สายธุรกิจ', options: F.options(F.labels.businessLine) },
        { key: 'custom', label: 'ราคา', options: [{ value: 'custom', label: 'ราคากำหนดเอง' }, { value: 'std', label: 'ราคามาตรฐาน' }], test: (c, v) => (Number(c.agreedPrice) !== Number(c.standardPrice)) === (v === 'custom') },
        ...(A.scopeIds() ? [] : [{ key: 'branchId', label: 'สาขา', options: A.allowedBranches().map(b => ({ value: b.id, label: b.code })) }])
      ]
    }));
  }
  function packagesTab(el) {
    const F = E.fmt, A = E.auth;
    E.crud.mount(el, {
      module: 'revenue', collection: 'packages', title: 'แพ็กเกจ (ราคามาตรฐาน)', singular: 'แพ็กเกจ', branchScoped: false,
      subtitle: 'เปลี่ยนราคามาตรฐานแล้วมีผลกับสัญญาใหม่เท่านั้น สัญญาเดิมยังใช้ราคาตกลงเดิม · กำหนด/แก้ราคาได้เฉพาะสำนักงานใหญ่',
      rows: () => E.store.all('packages').filter(k => !k.branchId || A.allowedBranches().some(b => b.id === k.branchId)),
      canCreate: () => A.isHQ(), canEdit: () => A.isHQ(), canDelete: () => A.isHQ(), canDeactivate: () => A.isHQ(), inactiveValue: 'inactive',
      defaults: () => ({ businessLine: 'residential', unit: 'month', status: 'active', effectiveDate: F.today(), branchId: '' }),
      fields: () => [
        { key: 'code', label: 'รหัสแพ็กเกจ', placeholder: 'เว้นว่างเพื่อสร้างอัตโนมัติ' },
        { key: 'name', label: 'ชื่อแพ็กเกจ', required: true },
        { key: 'businessLine', label: 'สายธุรกิจ', type: 'select', required: true, options: F.options(F.labels.businessLine) },
        { key: 'branchId', label: 'สาขาที่ใช้ได้', type: 'select', options: () => E.store.all('branches').map(b => ({ value: b.id, label: b.name })), help: 'เว้นว่าง = ทุกสาขา' },
        { key: 'careLevel', label: 'ระดับการดูแล', type: 'select', options: F.options(F.labels.selfCare) },
        { key: 'roomType', label: 'ประเภทห้อง (เฉพาะในศูนย์)', type: 'select', options: F.options(F.labels.roomTypes) },
        { key: 'unit', label: 'หน่วยคิดเงิน', type: 'select', required: true, options: ['month', 'day', 'hour', 'shift', 'visit'].map(k => ({ value: k, label: F.labels.unit[k] })) },
        { key: 'price', label: 'ราคามาตรฐาน (บาท)', type: 'money', required: true, min: 0 },
        { key: 'effectiveDate', label: 'วันที่มีผล', type: 'date', required: true },
        { key: 'status', label: 'สถานะ', type: 'select', required: true, options: [{ value: 'active', label: 'ใช้งาน' }, { value: 'inactive', label: 'ปิดใช้งาน' }] },
        { key: 'includes', label: 'บริการที่รวมในแพ็กเกจ', type: 'textarea' }
      ],
      validate: v => (v.price != null && v.price <= 0) ? { price: 'ราคาต้องมากกว่า 0' } : {},
      beforeSave: v => { v.isActive = v.status !== 'inactive'; return v; },
      columns: [
        { key: 'code', label: 'รหัส' }, { key: 'name', label: 'ชื่อแพ็กเกจ' },
        { key: 'line', label: 'สายธุรกิจ', render: k => esc(F.labels.businessLine[k.businessLine]) },
        { key: 'br', label: 'สาขา', render: k => esc(k.branchId ? (E.store.get('branches', k.branchId) || {}).code : 'ทุกสาขา') },
        { key: 'careLevel', label: 'ระดับการดูแล' },
        { key: 'price', label: 'ราคามาตรฐาน', align: 'right', render: k => F.money(k.price) + ' / ' + esc(F.labels.unit[k.unit] || k.unit), sort: k => k.price, csv: k => k.price },
        { key: 'used', label: 'สัญญาที่มีผล', align: 'right', render: k => E.store.find('patient_contracts', c => c.packageId === k.id && c.status === 'active').length },
        { key: 'status', label: 'สถานะ', render: k => k.status === 'inactive' ? F.badge('ปิดใช้งาน', 'muted') : F.badge('ใช้งาน', 'success') }
      ],
      filters: [{ key: 'businessLine', label: 'สายธุรกิจ', options: F.options(F.labels.businessLine) }]
    });
  }
  function servicesTab(el) {
    const F = E.fmt, A = E.auth;
    E.crud.mount(el, {
      module: 'revenue', collection: 'service_items', title: 'รายการบริการ (บริการเสริม)', singular: 'รายการบริการ', branchScoped: false,
      subtitle: 'ใช้เป็นบริการเสริมในสัญญา · การผูกกับสินค้าคงคลังจะเปิดใช้เมื่อมีโมดูลคลังสินค้า (Phase 2)',
      canCreate: () => A.isHQ(), canEdit: () => A.isHQ(), canDelete: () => A.isHQ(), canDeactivate: () => A.isHQ(), inactiveValue: 'inactive',
      defaults: () => ({ unit: 'month', status: 'active', revenueType: 'ค่าบริการพิเศษ' }),
      fields: () => [
        { key: 'code', label: 'รหัส', placeholder: 'เว้นว่างเพื่อสร้างอัตโนมัติ' },
        { key: 'name', label: 'ชื่อบริการ', required: true },
        { key: 'revenueType', label: 'ประเภทรายรับ', type: 'select', required: true, options: F.options(F.labels.revenueType) },
        { key: 'unit', label: 'หน่วย', type: 'select', required: true, options: F.options(F.labels.unit) },
        { key: 'price', label: 'ราคามาตรฐาน (บาท)', type: 'money', required: true, min: 0 },
        { key: 'status', label: 'สถานะ', type: 'select', required: true, options: [{ value: 'active', label: 'ใช้งาน' }, { value: 'inactive', label: 'ปิดใช้งาน' }] }
      ],
      beforeSave: v => { v.isActive = v.status !== 'inactive'; return v; },
      columns: [
        { key: 'code', label: 'รหัส' }, { key: 'name', label: 'ชื่อบริการ' }, { key: 'revenueType', label: 'ประเภทรายรับ' },
        { key: 'price', label: 'ราคามาตรฐาน', align: 'right', render: s => F.money(s.price) + ' / ' + esc(F.labels.unit[s.unit] || s.unit), sort: s => s.price, csv: s => s.price },
        { key: 'status', label: 'สถานะ', render: s => s.status === 'inactive' ? F.badge('ปิดใช้งาน', 'muted') : F.badge('ใช้งาน', 'success') }
      ]
    });
  }
  function render(el) {
    const U = E.ui;
    el.appendChild(U.h('<div class="page-head"><div><h2>รายรับ</h2><div class="sub">สัญญาค่าบริการรายผู้ป่วย · ออกใบแจ้งหนี้ประจำงวดจากสัญญาและงาน Home Care · รับชำระและใบเสร็จ · ยอดค้างชำระ · เงินมัดจำ</div></div></div>'));
    el.appendChild(U.tabs([
      { key: 'contracts', label: 'สัญญาค่าบริการ', render: contractsTab },
      { key: 'invoices', label: 'ใบแจ้งหนี้', render: b => E.invoices.invoicesTab(b) },
      { key: 'payments', label: 'การรับชำระ', render: b => E.invoices.paymentsTab(b) },
      { key: 'aging', label: 'ค้างชำระ / อายุหนี้', render: b => E.invoices.agingTab(b) },
      { key: 'deposits', label: 'เงินมัดจำ', render: b => E.invoices.depositsTab(b) },
      { key: 'packages', label: 'แพ็กเกจ', render: packagesTab },
      { key: 'services', label: 'รายการบริการ', render: servicesTab }
    ], params0 || state.tab, k => { state.tab = k; }));
  }
  let params0 = null;
  E.contracts = CT;
  E.app.register({ key: 'revenue', phase: 1, render: (el, params) => { params0 = params[0] || null; render(el); params0 = null; } });
})(window.ECEMS);
