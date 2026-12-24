/* เมนู 5 — ระบบยาและเวชภัณฑ์: รอบให้ยา, คำสั่งใช้ยา, ประวัติการให้ยา, ยาในคลัง */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const bedOf = p => E.care ? E.care.bedOf(p) : '';
  const meStaff = () => (E.auth.user() || {}).staffId || '';

  function doseForm(d, status) {
    const F = E.fmt, U = E.ui, V = E.svc;
    if (status === 'given') {
      const hit = E.calc.allergyHit(d.patient, d.order.name);
      const go = () => {
        try {
          const r = V.recordDose({ orderId: d.order.id, date: d.date, time: d.time, status: 'given' });
          U.toast(r.warning || `ให้ยา ${d.order.name} แล้ว`, r.warning ? 'warn' : 'success', r.warning ? 6000 : 3000);
          E.app.route();
        } catch (e) { U.toast(e.message, 'error', 5000); }
      };
      if (hit) return U.confirm(`⚠ ผู้สูงอายุมีประวัติแพ้ยา "${hit}"\nยืนยันว่าตรวจสอบกับพยาบาล/แพทย์แล้วและให้ยา ${d.order.name}?`, { okLabel: 'ยืนยันให้ยา', danger: true }).then(ok => ok && go());
      return go();
    }
    U.formModal({
      title: `บันทึกไม่ได้ให้ยา — ${d.order.name} ${d.time}`, size: 'md', values: { status: 'missed' },
      intro: `<p class="small muted">${esc(F.personName(d.patient))} · ${esc(bedOf(d.patient))}</p>`,
      fields: [
        { key: 'status', label: 'กรณี', type: 'select', required: true, options: Object.entries(F.labels.medAdminStatus).filter(([k]) => k !== 'given').map(([value, [label]]) => ({ value, label })) },
        { key: 'reason', label: 'เหตุผล', type: 'textarea', required: true, full: true }
      ],
      onSave: v => { V.recordDose({ orderId: d.order.id, date: d.date, time: d.time, status: v.status, reason: v.reason }); U.toast('บันทึกแล้ว'); E.app.route(); }
    });
  }

  let roundState = { date: null, mine: null };
  function roundsTab(el) {
    const S = E.store, F = E.fmt, C = E.calc, U = E.ui, A = E.auth;
    const edit = A.can('meds', 'edit');
    const date = roundState.date || F.today();
    const cs = C.currentShift();
    const isStaff = A.role() === 'staff' && meStaff();
    const mine = isStaff ? (roundState.mine == null ? true : roundState.mine) : false;
    const doses = C.doses(date, A.scopeIds(), mine ? C.myPatientIds(cs.date, cs.shift) : null).map(d => Object.assign(d, { date }));
    const cnt = k => doses.filter(d => d.status === k).length;
    const bar = U.h(`<div class="row" style="margin-bottom:12px"><label>วันที่ <input type="date" value="${date}"></label>
      ${isStaff ? `<label class="chk"><input type="checkbox" ${mine ? 'checked' : ''}> เฉพาะผู้สูงอายุที่ฉันดูแลกะนี้</label>` : ''}
      <div class="spacer"></div><span class="badge tone-danger">เลยเวลา ${cnt('overdue')}</span><span class="badge tone-warn">ถึงเวลา ${cnt('due')}</span><span class="badge tone-success">ให้แล้ว ${cnt('given')}</span><span class="badge">ทั้งหมด ${doses.length} รอบ</span></div>`);
    bar.querySelector('input[type=date]').addEventListener('change', e => { roundState.date = e.target.value; E.app.route(); });
    const chk = bar.querySelector('input[type=checkbox]'); if (chk) chk.addEventListener('change', e => { roundState.mine = e.target.checked; E.app.route(); });
    el.appendChild(bar);
    if (!doses.length) { el.appendChild(U.empty('ไม่มีรอบให้ยาในวันที่เลือก')); return; }
    const times = [...new Set(doses.map(d => d.time))].sort();
    times.forEach(t => {
      const list = doses.filter(d => d.time === t);
      const pending = list.filter(d => ['due', 'overdue', 'upcoming'].includes(d.status));
      const card = U.h(`<div class="card" style="margin-bottom:12px"><div class="card-pad row" style="padding-bottom:6px"><h3>รอบ ${t} น.</h3>
        <span class="small muted">${list.length} รายการ · บันทึกแล้ว ${list.length - pending.length}</span><div class="spacer"></div></div><div class="tbl-wrap"></div></div>`);
      if (edit && pending.length && date <= F.today()) {
        const b = U.h(`<button class="btn sm">ให้ยาทั้งรอบที่เหลือ (${pending.length})</button>`);
        b.addEventListener('click', async () => {
          const allergic = pending.filter(d => C.allergyHit(d.patient, d.order.name));
          const ok = await U.confirm(`บันทึก "ให้ยาแล้ว" ${pending.length - allergic.length} รายการในรอบ ${t} น.?${allergic.length ? `\n\nข้าม ${allergic.length} รายการที่มีประวัติแพ้ยา (ต้องบันทึกทีละรายการ)` : ''}`, { okLabel: 'บันทึก' });
          if (!ok) return;
          let n = 0; const warns = [];
          pending.filter(d => !allergic.includes(d)).forEach(d => { try { const r = E.svc.recordDose({ orderId: d.order.id, date, time: t, status: 'given' }); n++; if (r.warning) warns.push(r.warning); } catch (e) { warns.push(e.message); } });
          U.toast(`บันทึกแล้ว ${n} รายการ${warns.length ? ' · มีคำเตือน ' + warns.length + ' รายการ' : ''}`, warns.length ? 'warn' : 'success', 5000);
          E.app.route();
        });
        card.querySelector('.row').appendChild(b);
      }
      const tbl = U.h('<table class="tbl"><thead><tr><th>ผู้สูงอายุ</th><th>ยา / ขนาด</th><th>วิธีใช้</th><th>สถานะ</th><th class="actions"></th></tr></thead><tbody></tbody></table>');
      list.forEach(d => {
        const hit = C.allergyHit(d.patient, d.order.name);
        const st = d.admin ? F.statusBadge('medAdminStatus', d.admin.status) + `<div class="small muted">${esc(d.admin.by || F.personName(S.get('staff', d.admin.staffId)) || '')}${d.admin.reason ? ' · ' + esc(d.admin.reason) : ''}</div>`
          : d.status === 'overdue' ? F.badge('เลยเวลา', 'danger') : d.status === 'due' ? F.badge('ถึงเวลาให้ยา', 'warn') : F.badge('รอรอบ', 'info');
        const tr = U.h(`<tr><td><a href="#/patients/${d.patient.id}">${esc(F.personName(d.patient))}</a><div class="small muted">${esc(bedOf(d.patient))}</div>${d.patient.drugAllergies && d.patient.drugAllergies !== 'ไม่มี' ? `<div>${F.badge('แพ้ ' + d.patient.drugAllergies, 'danger')}</div>` : ''}</td>
          <td><b>${esc(d.order.name)}</b> ${hit ? F.badge('⚠ ตรงกับยาที่แพ้', 'danger') : ''}<div class="small muted">${esc(d.order.dose)}</div></td><td class="small">${esc(d.order.route || '')} ${esc(d.order.instruction || '')}</td><td>${st}</td><td class="actions"></td></tr>`);
        if (edit && !d.admin && date <= F.today()) {
          const a = U.h('<button class="btn sm primary">ให้ยาแล้ว</button>'); a.addEventListener('click', () => doseForm(d, 'given'));
          const b = U.h('<button class="btn sm ghost">ไม่ได้ให้</button>'); b.addEventListener('click', () => doseForm(d, 'missed'));
          tr.querySelector('.actions').append(a, b);
        }
        tbl.querySelector('tbody').appendChild(tr);
      });
      card.querySelector('.tbl-wrap').appendChild(tbl);
      el.appendChild(card);
    });
  }

  function ordersTab(el) {
    const S = E.store, F = E.fmt, A = E.auth, C = E.calc, U = E.ui;
    const canOrder = A.can('meds', 'edit') && (A.role() !== 'staff' || /พยาบาล/.test((S.get('staff', meStaff()) || {}).position || ''));
    const host = U.h('<div></div>'); el.appendChild(host);
    if (!canOrder && A.can('meds', 'edit')) el.prepend(U.h('<div class="alert info">เพิ่ม/แก้ไขคำสั่งใช้ยาได้เฉพาะพยาบาล ผู้จัดการสาขา และสำนักงานใหญ่</div>'));
    E.crud.mount(host, {
      module: 'meds', collection: 'medications', title: 'คำสั่งใช้ยา (Medication Orders)', singular: 'คำสั่งใช้ยา',
      subtitle: 'ตารางให้ยาประจำวันสร้างจากคำสั่งใช้ยาที่ "ใช้อยู่" · ผูกกับสินค้าในคลังเพื่อตัดสต็อกเมื่อให้ยา',
      rows: () => S.all('medications').filter(o => A.inScope(o.branchId)),
      canCreate: () => canOrder, canEdit: () => canOrder, canDelete: o => canOrder && !S.first('med_admins', a => a.orderId === o.id), canDeactivate: () => canOrder,
      inactiveValue: 'stopped', activeValue: 'active',
      defaults: () => ({ status: 'active', startDate: F.today(), times: ['08:00'], qtyPerDose: 1, route: 'รับประทาน', drugType: 'ยาเม็ด', dose: '1 เม็ด', responsibleStaffId: meStaff() }),
      fields: v => [
        { key: 'patientId', label: 'ผู้สูงอายุ', type: 'select', required: true, options: E.care.ptOptions, full: true, rebuild: true },
        { key: 'allergy', label: 'ประวัติแพ้ยา', type: 'display', display: x => { const p = S.get('patients', x.patientId); return p ? (p.drugAllergies && p.drugAllergies !== 'ไม่มี' ? F.badge('แพ้ ' + p.drugAllergies, 'danger') : 'ไม่มี') : '–'; } },
        { key: 'drugItemId', label: 'ยาในคลัง (ตัดสต็อกอัตโนมัติ)', type: 'select', options: () => S.all('inventory_items').filter(i => i.category === 'ยา' || i.category === 'เวชภัณฑ์').map(i => ({ value: i.id, label: `${i.code} ${i.name}` })), help: 'เว้นว่างได้ถ้าเป็นยาที่ญาตินำมาเอง' },
        { key: 'name', label: 'ชื่อยา', required: true, help: 'ถ้าเลือกยาในคลังแล้วเว้นว่าง ระบบใช้ชื่อตามคลัง' },
        { key: 'drugType', label: 'ประเภทยา', type: 'select', required: true, options: F.options(F.labels.drugType) },
        { key: 'dose', label: 'ขนาดยา', required: true, placeholder: 'เช่น 1 เม็ด, 5 มล.' },
        { key: 'qtyPerDose', label: 'จำนวนที่ตัดสต็อกต่อครั้ง', type: 'number', min: 0, step: 0.5 },
        { key: 'route', label: 'วิธีให้ยา', type: 'select', required: true, options: F.options(F.labels.drugRoute) },
        { key: 'instruction', label: 'วิธีรับประทาน/คำแนะนำ', placeholder: 'เช่น หลังอาหาร' },
        E.care.timesField('times', 'เวลาที่ต้องให้ยา (คั่นด้วยจุลภาค)'),
        { key: 'startDate', label: 'วันเริ่มใช้ยา', type: 'date', required: true },
        { key: 'endDate', label: 'วันสิ้นสุด (เว้นว่าง = ใช้ต่อเนื่อง)', type: 'date' },
        { key: 'responsibleStaffId', label: 'ผู้รับผิดชอบ', type: 'select', options: () => S.all('staff').filter(s => s.status === 'active' && C.isCarer(s) && (!v.patientId || s.branchId === (S.get('patients', v.patientId) || {}).branchId)).map(s => ({ value: s.id, label: `${F.personName(s)} (${s.position})` })) },
        { key: 'prescriber', label: 'แพทย์ผู้สั่ง' },
        { key: 'status', label: 'สถานะ', type: 'select', required: true, options: F.options(F.labels.medOrderStatus) },
        { key: 'allergyAck', label: 'ยืนยันว่าตรวจสอบกับแพทย์แล้ว (ต้องติ๊กเมื่อชื่อยาตรงกับประวัติแพ้ยาของผู้สูงอายุ)', type: 'checkbox', full: true }
      ],
      validate: v => {
        if (!v.name && v.drugItemId) v.name = (S.get('inventory_items', v.drugItemId) || {}).name;
        const e = E.svc.medOrderErrors(v);
        const hit = C.allergyHit(S.get('patients', v.patientId), v.name);
        if (hit && !v.allergyAck) e.allergyAck = `⚠ ผู้สูงอายุแพ้ยา "${hit}" — ต้องยืนยันก่อนบันทึก`;
        return e;
      },
      beforeSave: v => { if (!v.name && v.drugItemId) v.name = (S.get('inventory_items', v.drugItemId) || {}).name; v.branchId = (S.get('patients', v.patientId) || {}).branchId; v.isActive = v.status !== 'stopped'; return v; },
      columns: [
        { key: 'code', label: 'รหัส' },
        { key: 'pt', label: 'ผู้สูงอายุ', render: o => { const p = S.get('patients', o.patientId); return p ? `${esc(F.personName(p))}<div class="small muted">${esc(bedOf(p))}</div>` : '–'; }, sort: o => F.personName(S.get('patients', o.patientId)), csv: o => F.personName(S.get('patients', o.patientId)) },
        { key: 'name', label: 'ยา', render: o => `<b>${esc(o.name)}</b><div class="small muted">${esc(o.dose)} · ${esc(o.route || '')}</div>`, csv: o => o.name },
        { key: 'times', label: 'เวลา', render: o => esc((o.times || []).join(', ')), csv: o => (o.times || []).join(' ') },
        { key: 'period', label: 'ช่วงใช้ยา', render: o => `${F.date(o.startDate)} – ${o.endDate ? F.date(o.endDate) : 'ต่อเนื่อง'}`, sort: o => o.startDate, csv: o => o.startDate + ' - ' + (o.endDate || '') },
        { key: 'stock', label: 'คงเหลือในคลังสาขา', align: 'right', render: o => { if (!o.drugItemId) return '<span class="muted small">ไม่ผูกคลัง</span>'; const it = S.get('inventory_items', o.drugItemId); const b = C.balance(o.drugItemId, o.branchId); return `${F.int(b)} ${esc(F.labels.unit[it.unit] || '')}${b <= it.minQty ? ' ' + F.badge('ใกล้หมด', 'warn') : ''}`; }, csv: o => o.drugItemId ? C.balance(o.drugItemId, o.branchId) : '' },
        { key: 'status', label: 'สถานะ', render: o => F.statusBadge('medOrderStatus', o.status) + (o.status === 'active' && o.endDate && o.endDate < F.today() ? ' ' + F.badge('เลยวันสิ้นสุด', 'muted') : ''), csv: o => F.statusText('medOrderStatus', o.status) }
      ],
      filters: [{ key: 'status', label: 'สถานะ', options: F.options(F.labels.medOrderStatus), value: 'active' }],
      searchFn: o => F.personName(S.get('patients', o.patientId)) + ' ' + o.name + ' ' + o.code
    });
  }

  function historyTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth;
    const ord = id => S.get('medications', id) || {};
    el.appendChild(U.table({
      columns: [
        { key: 'date', label: 'วันที่/รอบ', render: a => `${F.date(a.date)} <b>${a.time}</b>`, sort: a => a.date + a.time, csv: a => a.date + ' ' + a.time },
        { key: 'pt', label: 'ผู้สูงอายุ', render: a => esc(F.personName(S.get('patients', ord(a.orderId).patientId))), csv: a => F.personName(S.get('patients', ord(a.orderId).patientId)) },
        { key: 'drug', label: 'ยา', render: a => esc(ord(a.orderId).name || '–') + `<div class="small muted">${esc(ord(a.orderId).dose || '')}</div>`, csv: a => ord(a.orderId).name },
        { key: 'status', label: 'ผล', render: a => F.statusBadge('medAdminStatus', a.status), csv: a => F.statusText('medAdminStatus', a.status) },
        { key: 'reason', label: 'เหตุผล', render: a => esc(a.reason || '') },
        { key: 'by', label: 'ผู้ให้ยา/บันทึก', render: a => esc(a.by || F.personName(S.get('staff', a.staffId)) || '–') + (a.givenAt ? `<div class="small muted">${F.dateTime(a.givenAt)}</div>` : ''), csv: a => a.by || F.personName(S.get('staff', a.staffId)) }
      ],
      rows: () => S.all('med_admins').filter(a => A.inScope(ord(a.orderId).branchId || a.branchId)),
      searchFn: a => F.personName(S.get('patients', ord(a.orderId).patientId)) + ' ' + (ord(a.orderId).name || '') + ' ' + (a.reason || ''),
      filters: [{ key: 'status', label: 'ผล', options: F.options(F.labels.medAdminStatus) },
        { key: 'd', label: 'ช่วง', value: '7', options: [{ value: '1', label: 'วันนี้' }, { value: '7', label: '7 วันล่าสุด' }, { value: '30', label: '30 วันล่าสุด' }], test: (a, v) => a.date >= F.addDays(F.today(), -(Number(v) - 1)) }],
      defaultSort: 'date', defaultDir: 'desc', pageSize: 25, exportName: 'ประวัติการให้ยา'
    }));
  }

  function stockTab(el) {
    const F = E.fmt, C = E.calc, U = E.ui, A = E.auth, S = E.store;
    const ids = A.scopeIds();
    el.appendChild(U.h('<p class="small muted">ยาและเวชภัณฑ์ในคลังของสาขา — "ใช้ต่อวัน" คำนวณจากคำสั่งใช้ยาที่ใช้อยู่ · รับเข้า/เบิกได้ที่เมนูคลังสินค้า</p>'));
    const perDay = {};
    S.all('medications').forEach(o => { if (C.orderActiveOn(o, F.today()) && o.drugItemId) { const k = o.drugItemId + '|' + o.branchId; perDay[k] = (perDay[k] || 0) + (Number(o.qtyPerDose) || 0) * (o.times || []).length; } });
    el.appendChild(U.table({
      columns: [
        { key: 'name', label: 'รายการ', render: r => `<b>${esc(r.item.name)}</b><div class="small muted">${esc(r.item.category)}</div>`, sort: r => r.item.name, csv: r => r.item.name },
        { key: 'branch', label: 'สาขา', render: r => esc((S.get('branches', r.branchId) || {}).code), csv: r => (S.get('branches', r.branchId) || {}).code },
        { key: 'qty', label: 'คงเหลือ', align: 'right', render: r => `${F.int(r.qty)} ${esc(F.labels.unit[r.item.unit] || '')}`, sort: r => r.qty, csv: r => r.qty },
        { key: 'use', label: 'ใช้ต่อวัน', align: 'right', render: r => F.int(perDay[r.item.id + '|' + r.branchId] || 0), sort: r => perDay[r.item.id + '|' + r.branchId] || 0, csv: r => perDay[r.item.id + '|' + r.branchId] || 0 },
        { key: 'days', label: 'พอใช้อีก (วัน)', align: 'right', render: r => { const u = perDay[r.item.id + '|' + r.branchId]; if (!u) return '–'; const d = Math.floor(r.qty / u); return d <= 7 ? F.badge(d + ' วัน', 'danger') : d <= 14 ? F.badge(d + ' วัน', 'warn') : d; }, sort: r => { const u = perDay[r.item.id + '|' + r.branchId]; return u ? r.qty / u : 99999; }, csv: r => { const u = perDay[r.item.id + '|' + r.branchId]; return u ? Math.floor(r.qty / u) : ''; } },
        { key: 'st', label: 'สถานะ', render: r => r.qty <= r.item.minQty ? F.badge('ใกล้หมด', 'warn') : F.badge('ปกติ', 'success'), sort: r => r.qty - r.item.minQty, csv: r => r.qty <= r.item.minQty ? 'ใกล้หมด' : 'ปกติ' }
      ],
      rows: () => C.stockRows(ids).filter(r => r.item.category === 'ยา' || r.item.category === 'เวชภัณฑ์'),
      searchFn: r => r.item.name, filters: [{ key: 'cat', label: 'หมวด', options: F.options(['ยา', 'เวชภัณฑ์']), test: (r, v) => r.item.category === v }],
      defaultSort: 'days', exportName: 'ยาและเวชภัณฑ์คงเหลือ', onRowClick: r => E.inventory.stockCard(r.item.id, r.branchId)
    }));
  }

  function render(el, params) {
    const U = E.ui;
    el.appendChild(U.h('<div class="page-head"><div><h2>ระบบยาและเวชภัณฑ์</h2><div class="sub">เตือนเมื่อสั่งยาที่ผู้สูงอายุแพ้ · ให้ยาแล้วตัดสต็อกยาของสาขาอัตโนมัติ · ไม่ได้ให้ยาต้องระบุเหตุผล</div></div></div>'));
    el.appendChild(U.tabs([
      { key: 'rounds', label: 'รอบให้ยา', render: roundsTab },
      { key: 'orders', label: 'คำสั่งใช้ยา', render: ordersTab },
      { key: 'history', label: 'ประวัติการให้ยา', render: historyTab },
      { key: 'stock', label: 'ยาและเวชภัณฑ์คงเหลือ', render: stockTab }
    ], E.app.pickTab('meds', params, 'rounds'), k => E.app.setTab('meds', k)));
  }

  E.meds = { doseForm };
  E.app.register({ key: 'meds', phase: 2, render });
})(window.ECEMS);
