/* เมนู 26 — บริการนอกสถานที่ (Home Care): ภาพรวม, จัดงาน (Dispatch), งานของฉันวันนี้, ลูกค้าและสถานที่, งานที่เสร็จสิ้น */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const CLOSED = ['completed', 'cancelled_client', 'cancelled_center', 'no_show'];
  const meStaff = () => (E.auth.user() || {}).staffId || '';
  const isDispatcher = () => E.auth.can('homecare', 'edit');
  /* ที่อยู่บ้านลูกค้า: เห็นได้เฉพาะผู้จัดงาน และพนักงานที่ได้รับมอบหมายงานนั้น */
  const canSeeAddr = v => isDispatcher() || (v && (v.staffIds || []).includes(meStaff()));
  const staffNames = v => (v.staffIds || []).map(id => E.fmt.personName(E.store.get('staff', id))).join(', ');
  /* พนักงาน (ไม่ใช่ผู้จัดงาน) เห็นเฉพาะงานและลูกค้าที่ตนได้รับมอบหมาย */
  const visible = v => E.auth.inScope(v.branchId) && (isDispatcher() || (v.staffIds || []).includes(meStaff()));
  const clients = () => {
    const mine = isDispatcher() ? null : new Set(E.store.all('homecare_visits').filter(visible).map(v => v.patientId));
    return E.store.all('patients').filter(p => ['homecare', 'both'].includes(p.customerType) && E.auth.inScope(p.branchId) && (!mine || mine.has(p.id)));
  };
  const locOf = v => E.store.get('service_locations', v.locationId) || {};
  const st = { from: null, to: null };

  function geo() {
    return new Promise(res => {
      if (!navigator.geolocation) return res(null);
      const t = setTimeout(() => res(null), 5000);
      try { navigator.geolocation.getCurrentPosition(p => { clearTimeout(t); res({ lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5), acc: Math.round(p.coords.accuracy) }); }, () => { clearTimeout(t); res(null); }, { timeout: 4500, maximumAge: 60000 }); }
      catch (e) { clearTimeout(t); res(null); }
    });
  }

  /* ---------- ฟอร์มงาน (สร้าง/แก้ไข/มอบหมายพนักงาน) ---------- */
  function visitForm(v) {
    const S = E.store, F = E.fmt, U = E.ui, C = E.calc;
    const isNew = !v;
    const init = v ? JSON.parse(JSON.stringify(v)) : { date: F.addDays(F.today(), 1), start: '09:00', end: '13:00', staffIds: [], distanceKm: 0 };
    const staffField = {
      key: 'staffIds', label: 'พนักงานที่ได้รับมอบหมาย', type: 'custom', full: true,
      render: (vals, form) => {
        const box = U.h('<div></div>');
        const ok = vals.patientId && vals.date && F.isTime(vals.start) && F.isTime(vals.end);
        if (!ok) { box.appendChild(U.h('<p class="small muted">เลือกลูกค้า วันที่ และเวลาก่อน ระบบจะแนะนำพนักงานที่ว่าง</p>')); box.dataset.ids = JSON.stringify(vals.staffIds || []); return box; }
        const sug = E.svc.suggestStaff(Object.assign({ id: v && v.id }, vals));
        box.innerHTML = `<div class="check-list">${sug.map(x => `<label class="chk" style="${x.ok ? '' : 'opacity:.65'}"><input type="checkbox" value="${x.staff.id}" ${(vals.staffIds || []).includes(x.staff.id) ? 'checked' : ''} ${!x.ok && !(vals.staffIds || []).includes(x.staff.id) ? 'disabled' : ''}>
          <b>${esc(F.personName(x.staff))}</b> <span class="small muted">${esc(x.staff.position)} · ${esc((S.get('branches', x.staff.branchId) || {}).code || '')}${x.why.length ? ' · ' + esc(x.why.join(', ')) : ''}</span>
          ${x.ok ? F.badge('ว่าง', 'success') : F.badge('ไม่ว่าง', 'danger') + `<div class="small" style="color:var(--danger)">${esc(x.conflicts[0])}</div>`}</label>`).join('') || '<p class="muted small">ยังไม่มีพนักงานที่เปิดรับงานนอกสถานที่</p>'}</div>
          <button type="button" class="btn sm ghost" style="margin-top:6px">ตรวจสอบพนักงานว่างอีกครั้ง (หลังเปลี่ยนวัน/เวลา)</button>`;
        box.querySelector('button').addEventListener('click', () => form.rebuild());
        return box;
      },
      read: el => el.dataset.ids ? JSON.parse(el.dataset.ids) : [...el.querySelectorAll('input:checked')].map(i => i.value)
    };
    U.formModal({
      title: isNew ? 'สร้างงาน Home Care' : `แก้ไข/มอบหมายงาน ${v.code}`, size: 'lg', values: init,
      fields: vals => [
        { key: 'patientId', label: 'ลูกค้า', type: 'select', required: true, rebuild: true, readonly: !isNew, options: () => clients().filter(p => p.homecareStatus === 'active' || p.id === vals.patientId).map(p => ({ value: p.id, label: `${F.personName(p)} (${(S.get('branches', p.branchId) || {}).code})` })) },
        { key: 'locationId', label: 'สถานที่รับบริการ', type: 'select', required: true, rebuild: true, options: () => S.all('service_locations').filter(l => l.patientId === vals.patientId && l.status !== 'inactive').map(l => ({ value: l.id, label: `${l.name} — ${l.address}` })) },
        { key: 'contract', label: 'สัญญาที่มีผล', type: 'display', display: x => { const c = x.patientId && C.activeContract(x.patientId, 'homecare', x.date); return c ? `${esc(c.code)} · ${esc((S.get('packages', c.packageId) || {}).name || '')} · ${F.money(C.netBase(c))} บาท/${esc(F.labels.unit[(S.get('packages', c.packageId) || {}).unit] || '')}` : (x.patientId ? F.badge('ไม่มีสัญญา Home Care ที่มีผลในวันนั้น', 'danger') : '–'); } },
        { key: 'date', label: 'วันที่', type: 'date', required: true },
        { key: 'start', label: 'เวลาเริ่ม', type: 'time', required: true },
        { key: 'end', label: 'เวลาสิ้นสุด', type: 'time', required: true },
        { key: 'distanceKm', label: 'ระยะทาง (กม. เที่ยวเดียว)', type: 'number', min: 0, step: 0.1 },
        { key: 'requiredSkill', label: 'ทักษะที่ต้องการ', placeholder: 'เช่น ป้อนอาหารทางสายยาง' },
        staffField,
        ...(!isNew && (v.staffIds || []).length ? [{ key: 'substituteReason', label: 'เหตุผลการเปลี่ยนตัว (กรอกเมื่อเปลี่ยนพนักงาน)', full: true }] : []),
        { key: 'note', label: 'หมายเหตุ', type: 'textarea' }
      ],
      validate: x => {
        const e = {};
        if (x.patientId && !C.activeContract(x.patientId, 'homecare', x.date)) e.patientId = 'ลูกค้าไม่มีสัญญา Home Care ที่มีผลในวันที่เลือก';
        if (isNew && x.date < F.today()) e.date = 'สร้างงานย้อนหลังไม่ได้';
        if (x.locationId === '' && x.patientId) { const l = S.first('service_locations', l => l.patientId === x.patientId); if (!l) e.locationId = 'ลูกค้ายังไม่มีสถานที่รับบริการ — เพิ่มที่แท็บ "ลูกค้าและสถานที่"'; }
        if (isNew || !x.distanceKm) { const l = S.get('service_locations', x.locationId); if (l && !x.distanceKm) x.distanceKm = l.distanceKm || 0; }
        return e;
      },
      onSave: x => { const r = E.svc.saveVisit(x, v); U.toast(isNew ? `สร้างงาน ${r.code} แล้ว` : 'บันทึกแล้ว'); E.app.route(); }
    });
  }

  /* ---------- เปลี่ยนสถานะ ---------- */
  async function advance(v, to) {
    const U = E.ui, F = E.fmt;
    try {
      if (to === 'in_service') {
        const g = await geo();
        E.svc.visitTransition(v.id, 'in_service', { geo: g });
        U.toast('Check-in แล้ว' + (g ? ` (พิกัด ${g.lat}, ${g.lng})` : ' (ไม่ได้รับพิกัด GPS)'));
        return E.app.route();
      }
      if (to === 'completed') return checkoutForm(v);
      E.svc.visitTransition(v.id, to);
      U.toast(F.statusText('visitStatus', to)); E.app.route();
    } catch (e) { U.toast(e.message, 'error', 5000); }
  }
  function checkoutForm(v) {
    const U = E.ui, F = E.fmt;
    U.formModal({
      title: `Check-out งาน ${v.code}`, size: 'md', saveLabel: 'Check-out และปิดงาน',
      values: { signoffName: '', distanceKm: v.distanceKm || 0, expenses: 0, note: v.note || '' },
      intro: `<p class="small muted">Check-in เมื่อ ${F.dateTime(v.checkInAt)} — ระบบคำนวณชั่วโมงจริง ค่าบริการ (รายการรอเรียกเก็บ) ค่าตอบแทนพนักงาน และลงค่าเดินทางเป็นค่าใช้จ่ายสาย Home Care อัตโนมัติ</p>`,
      fields: [
        { key: 'signoffName', label: 'ชื่อผู้รับบริการ/ญาติที่ยืนยันการรับบริการ', required: true, full: true },
        { key: 'distanceKm', label: 'ระยะทางจริง (กม. เที่ยวเดียว)', type: 'number', min: 0, step: 0.1 },
        { key: 'expenses', label: 'ค่าใช้จ่ายระหว่างงาน (บาท)', type: 'money', min: 0, help: 'เช่น ค่าทางด่วน ค่าจอดรถ' },
        { key: 'note', label: 'สรุปการดูแล', type: 'textarea', full: true }
      ],
      onSave: async x => {
        const g = await geo();
        const r = E.svc.visitTransition(v.id, 'completed', Object.assign({ geo: g }, x));
        U.alertBox(`ปิดงาน ${r.code} แล้ว\n• ชั่วโมงจริง ${F.hours(E.calc.visitHours(r))}\n• ค่าบริการ ${F.money(r.chargeAmount)} บาท (${r.chargeNote}) — รอเข้าใบแจ้งหนี้ประจำงวด\n• ค่าตอบแทนพนักงาน ${F.money(r.staffPayTotal)} บาท — รอเข้ารอบเงินเดือน\n• ค่าเดินทาง ${F.money(r.travelCost)} บาท — ลงค่าใช้จ่ายแล้ว`, 'ปิดงานเรียบร้อย');
        E.app.route();
      }
    });
  }
  function cancelForm(v) {
    const U = E.ui, F = E.fmt;
    U.formModal({
      title: `ยกเลิกงาน ${v.code}`, size: 'sm', values: { status: 'cancelled_client' },
      fields: [{ key: 'status', label: 'กรณี', type: 'select', required: true, options: ['cancelled_client', 'cancelled_center', 'no_show'].map(k => ({ value: k, label: F.statusText('visitStatus', k) })) },
        { key: 'reason', label: 'เหตุผล', type: 'textarea', required: true }],
      onSave: x => { E.svc.visitTransition(v.id, x.status, { reason: x.reason }); U.toast('บันทึกแล้ว'); E.app.route(); }
    });
  }
  function detail(v) {
    const S = E.store, F = E.fmt, U = E.ui, C = E.calc;
    const p = S.get('patients', v.patientId), l = locOf(v), c = S.get('patient_contracts', v.contractId);
    const addr = canSeeAddr(v);
    U.modal({
      title: `งาน ${v.code}`, size: 'lg',
      body: `<div class="kv"><dt>ลูกค้า</dt><dd><b>${esc(F.personName(p))}</b> ${F.statusBadge('visitStatus', v.status)}</dd>
        <dt>วันเวลา</dt><dd>${F.date(v.date)} ${esc(v.start)}–${esc(v.end)} (${F.hours(C.plannedHours(v))})</dd>
        <dt>สถานที่</dt><dd>${addr ? `${esc(l.name || '')} — ${esc(l.address || '')}${l.landmark ? ` · ${esc(l.landmark)}` : ''}${l.lat ? ` · <a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${l.lat},${l.lng}">เปิดแผนที่</a>` : ''}` : '<span class="muted">ซ่อน — เห็นได้เฉพาะพนักงานที่ได้รับมอบหมายและผู้จัดงาน</span>'}</dd>
        ${addr ? `<dt>ผู้ติดต่อหน้างาน</dt><dd>${esc(l.contactName || '–')} ${esc(l.contactPhone || '')}</dd><dt>ข้อควรระวัง</dt><dd>${esc(l.cautions || '–')}</dd><dt>รพ. ใกล้สุด</dt><dd>${esc(((E.store.get('hospitals', l.hospitalId) || {}).name) || l.nearestHospital || '–')}${l.hospitalId ? ' ' + (E.hospitals ? E.hospitals.tel((E.store.get('hospitals', l.hospitalId) || {}).emergencyPhone) : '') : ''}</dd>` : ''}
        <dt>สัญญา</dt><dd>${c ? esc(c.code) : '–'}</dd><dt>พนักงาน</dt><dd>${esc(staffNames(v) || '— ยังไม่มี —')}</dd>
        <dt>Check-in / out</dt><dd>${v.checkInAt ? F.dateTime(v.checkInAt) : '–'} / ${v.checkOutAt ? F.dateTime(v.checkOutAt) : '–'}${C.visitHours(v) != null ? ` · จริง ${F.hours(C.visitHours(v))}` : ''}${v.checkInGeo ? ` · GPS ${v.checkInGeo.lat}, ${v.checkInGeo.lng}` : ''}</dd>
        ${v.status === 'completed' ? `<dt>ค่าบริการ</dt><dd><b>${F.money(v.chargeAmount)}</b> บาท <span class="small muted">${esc(v.chargeNote || '')}</span> ${v.invoiceId ? F.badge('ออกใบแจ้งหนี้แล้ว', 'success') : F.badge('รอเรียกเก็บ', 'warn')}</dd>
          <dt>ค่าตอบแทนพนักงาน</dt><dd>${F.money(v.staffPayTotal)} บาท · ค่าเดินทาง ${F.money(v.travelCost)} บาท</dd><dt>ผู้ยืนยันรับบริการ</dt><dd>${esc(v.signoffName || '–')}</dd>` : ''}
        ${v.cancelReason ? `<dt>เหตุผลยกเลิก</dt><dd>${esc(v.cancelReason)}</dd>` : ''}
        ${(v.substitutions || []).length ? `<dt>ประวัติเปลี่ยนตัว</dt><dd>${v.substitutions.map(x => `${F.dateTime(x.at)}: ${esc(x.reason)} (${esc(x.by)})`).join('<br>')}</dd>` : ''}
        <dt>หมายเหตุ</dt><dd>${esc(v.note || '–')}</dd></div>`
    });
  }
  const actionsFor = v => {
    const mine = (v.staffIds || []).includes(meStaff());
    const disp = isDispatcher();
    if (CLOSED.includes(v.status)) return [{ label: 'ดู', cls: 'ghost', onClick: () => detail(v) }];
    const a = [];
    if (disp || mine) {
      if (['scheduled'].includes(v.status) && disp) a.push({ label: 'ยืนยัน', onClick: () => advance(v, 'confirmed') });
      if (['scheduled', 'confirmed'].includes(v.status) && (v.staffIds || []).length) a.push({ label: 'เริ่มเดินทาง', onClick: () => advance(v, 'traveling') });
      if (['scheduled', 'confirmed', 'traveling'].includes(v.status) && (v.staffIds || []).length) a.push({ label: 'Check-in', cls: 'primary', onClick: () => advance(v, 'in_service') });
      if (v.status === 'in_service') a.push({ label: 'Check-out', cls: 'primary', onClick: () => advance(v, 'completed') });
    }
    if (disp) { a.push({ label: (v.staffIds || []).length ? 'แก้ไข/เปลี่ยนตัว' : 'มอบหมาย', onClick: () => visitForm(v) }); a.push({ label: 'ยกเลิก', cls: 'danger', onClick: () => cancelForm(v) }); }
    a.push({ label: 'ดู', cls: 'ghost', onClick: () => detail(v) });
    return a;
  };
  const visitCols = (opts = {}) => {
    const S = E.store, F = E.fmt, C = E.calc;
    return [
      { key: 'when', label: 'วันเวลา', render: v => `${F.date(v.date)}<div><b>${esc(v.start)}–${esc(v.end)}</b></div>`, sort: v => v.date + v.start, csv: v => `${v.date} ${v.start}-${v.end}` },
      { key: 'code', label: 'เลขที่งาน' },
      { key: 'pt', label: 'ลูกค้า / สถานที่', render: v => `<b>${esc(F.personName(S.get('patients', v.patientId)))}</b><div class="small muted">${canSeeAddr(v) ? esc((locOf(v).address || '').slice(0, 60)) : 'ที่อยู่ซ่อนไว้'}</div>`, sort: v => F.personName(S.get('patients', v.patientId)), csv: v => F.personName(S.get('patients', v.patientId)) },
      { key: 'staff', label: 'พนักงาน', render: v => (v.staffIds || []).length ? esc(staffNames(v)) : F.badge('ยังไม่มีพนักงาน', 'danger'), csv: v => staffNames(v) },
      { key: 'status', label: 'สถานะ', render: v => {
        let x = F.statusBadge('visitStatus', v.status);
        const now = Date.now(), r = C.visitRange(v);
        if (['scheduled', 'confirmed', 'traveling'].includes(v.status) && !v.checkInAt && (v.staffIds || []).length && now > r.start.getTime() + E.store.settings().hcCheckinLateMin * 60000 && now < r.end.getTime()) x += ' ' + F.badge('ยังไม่ check-in', 'danger');
        return x;
      }, sort: v => v.status, csv: v => F.statusText('visitStatus', v.status) },
      ...(opts.money ? [
        { key: 'hours', label: 'ชม.จริง', align: 'right', render: v => F.round2(C.visitHours(v) || 0), sort: v => C.visitHours(v) || 0, csv: v => F.round2(C.visitHours(v) || 0) },
        { key: 'charge', label: 'ค่าบริการ', align: 'right', render: v => F.money(v.chargeAmount || 0) + (v.chargeAmount ? `<div class="small muted">${v.invoiceId ? 'ออกใบแจ้งหนี้แล้ว' : 'รอเรียกเก็บ'}</div>` : ''), sort: v => v.chargeAmount || 0, csv: v => v.chargeAmount || 0 },
        { key: 'pay', label: 'ค่าตอบแทน', align: 'right', render: v => F.money(v.staffPayTotal || 0), sort: v => v.staffPayTotal || 0, csv: v => v.staffPayTotal || 0 },
        { key: 'travel', label: 'ค่าเดินทาง', align: 'right', render: v => F.money(v.travelCost || 0), sort: v => v.travelCost || 0, csv: v => v.travelCost || 0 }
      ] : [])
    ];
  };

  /* ---------- แท็บ ---------- */
  function overviewTab(el) {
    const S = E.store, F = E.fmt, C = E.calc, U = E.ui, A = E.auth;
    const ids = A.scopeIds(), today = F.today(), m0 = today.slice(0, 8) + '01';
    const hs = C.homecareStats(ids, m0, today);
    const staffN = S.all('staff').filter(s => s.homecareEnabled && s.status === 'active' && (!ids || ids.includes(s.branchId))).length;
    const days = F.daysBetween(m0, today) + 1;
    const avail = staffN * days * 8;
    el.appendChild(U.h(U.kpis([
      ['ลูกค้า Home Care ที่ใช้บริการ', F.int(hs.clients), 'สถานะใช้บริการอยู่', 'accent'],
      ['งานวันนี้', F.int(hs.today), 'ไม่รวมที่ยกเลิก', 'accent'],
      ['งานเสร็จเดือนนี้', F.int(hs.completed), `ยกเลิก/ไม่มาปฏิบัติงาน ${hs.cancelled} งาน`],
      ['ชั่วโมงบริการเดือนนี้', F.hours(hs.hours), `อัตราการใช้ชั่วโมงพนักงาน ${avail ? F.pct(hs.hours / avail * 100) : '–'}`],
      ['ค่าบริการเดือนนี้ (รายงาน)', F.baht(hs.revenue), 'ไม่รวมสัญญารายเดือน/live-in'],
      ['ค่าตอบแทนพนักงาน Home Care', F.baht(hs.staffPay), 'เดือนนี้ — เข้ารอบเงินเดือนเมื่อสร้างงวด'],
      ['รายการรอเรียกเก็บ', F.int(hs.unbilled.length) + ' งาน', F.baht(hs.unbilled.reduce((s, v) => s + (v.chargeAmount || 0), 0))]
    ])));
    el.appendChild(U.h('<h3 style="margin:6px 0 8px">งานวันนี้</h3>'));
    el.appendChild(U.table({ columns: visitCols(), rows: () => S.all('homecare_visits').filter(v => v.date === today && visible(v)), searchFn: false, defaultSort: 'when', actions: actionsFor, emptyText: 'วันนี้ไม่มีงาน Home Care' }));
  }

  function boardTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth;
    const from = st.from || F.today(), to = st.to || F.addDays(F.today(), 7);
    const bar = U.h(`<div class="row" style="margin-bottom:12px"><label>ตั้งแต่ <input type="date" name="from" value="${from}"></label><label>ถึง <input type="date" name="to" value="${to}"></label><div class="spacer"></div></div>`);
    bar.querySelectorAll('input').forEach(i => i.addEventListener('change', () => { st[i.name] = i.value; E.app.route(); }));
    if (isDispatcher()) {
      const b1 = U.h('<button class="btn primary">+ สร้างงาน</button>'); b1.addEventListener('click', () => visitForm(null));
      const b2 = U.h('<button class="btn">สร้างงานจากตารางในสัญญา</button>'); b2.addEventListener('click', genForm);
      bar.append(b1, b2);
    }
    el.appendChild(bar);
    el.appendChild(U.table({
      columns: visitCols(),
      rows: () => S.all('homecare_visits').filter(v => v.date >= from && v.date <= to && visible(v)),
      searchFn: v => v.code + ' ' + F.personName(S.get('patients', v.patientId)) + ' ' + staffNames(v),
      filters: [{ key: 'status', label: 'สถานะ', options: F.options(F.labels.visitStatus) },
        { key: 'un', label: 'พนักงาน', options: [{ value: 'none', label: 'ยังไม่มีพนักงาน' }], test: v => !(v.staffIds || []).length && !CLOSED.includes(v.status) },
        { key: 'staff', label: 'ชื่อพนักงาน', options: () => S.all('staff').filter(s => s.homecareEnabled && A.inScope(s.branchId)).map(s => ({ value: s.id, label: F.personName(s) })), test: (v, x) => (v.staffIds || []).includes(x) }],
      defaultSort: 'when', pageSize: 20, exportName: 'งาน Home Care', actions: actionsFor, onRowClick: detail
    }));
  }
  function genForm() {
    const S = E.store, F = E.fmt, U = E.ui;
    const cs = S.all('patient_contracts').filter(c => c.businessLine === 'homecare' && c.status === 'active' && c.schedule && E.auth.inScope(c.branchId));
    if (!cs.length) return U.alertBox('ยังไม่มีสัญญา Home Care ที่ตั้งตารางบริการประจำ — ตั้งได้ที่แท็บ "ลูกค้าและสถานที่"');
    U.formModal({
      title: 'สร้างงานล่วงหน้าจากตารางในสัญญา', size: 'md', values: { contractIds: cs.map(c => c.id), from: F.today(), to: F.addDays(F.today(), 13) },
      intro: '<p class="small muted">สร้างงานตามวัน/เวลาในสัญญา ข้ามวันที่มีงานอยู่แล้ว — ถ้าพนักงานประจำไม่ว่าง งานจะถูกสร้างแบบ "ยังไม่มีพนักงาน" เพื่อให้จัดคนแทน</p>',
      fields: [
        { key: 'contractIds', label: 'สัญญา', type: 'custom', render: v => U.h(`<div class="check-list">${cs.map(c => `<label class="chk"><input type="checkbox" value="${c.id}" ${v.contractIds.includes(c.id) ? 'checked' : ''}> ${esc(c.code)} — ${esc(F.personName(S.get('patients', c.patientId)))} <span class="small muted">(${schedText(c.schedule)})</span></label>`).join('')}</div>`), read: el => [...el.querySelectorAll('input:checked')].map(i => i.value) },
        { key: 'from', label: 'ตั้งแต่', type: 'date', required: true }, { key: 'to', label: 'ถึง', type: 'date', required: true }
      ],
      validate: v => !v.contractIds.length ? { contractIds: 'เลือกอย่างน้อย 1 สัญญา' } : v.to < v.from ? { to: 'ช่วงวันที่ไม่ถูกต้อง' } : {},
      onSave: v => {
        let made = 0, un = 0, sk = 0;
        v.contractIds.forEach(id => { const r = E.svc.generateVisits(id, v.from, v.to); made += r.made; un += r.unassigned; sk += r.skipped; });
        U.toast(`สร้าง ${made} งาน · ยังไม่มีพนักงาน ${un} · มีอยู่แล้ว ${sk}`, un ? 'warn' : 'success', 6000); E.app.route();
      }
    });
  }
  const schedText = sc => !sc ? 'ยังไม่ตั้ง' : `${(sc.days || []).map(d => E.fmt.labels.weekday[d]).join(' ')} ${sc.start}–${sc.end}`;

  function myTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, C = E.calc;
    const me = meStaff();
    if (!me) { el.appendChild(U.empty('บัญชีนี้ไม่ได้ผูกกับพนักงาน — ลองเข้าระบบด้วยบัญชีพนักงานที่รับงาน Home Care')); return; }
    const s = S.get('staff', me);
    const today = F.today();
    const list = S.all('homecare_visits').filter(v => (v.staffIds || []).includes(me) && v.date >= today && v.date <= F.addDays(today, 7)).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    el.appendChild(U.h(`<p class="muted">${esc(F.personName(s))} · ${s && s.homecareEnabled ? 'รับงานนอกสถานที่' : 'ไม่ได้เปิดรับงานนอกสถานที่'} — งานวันนี้และ 7 วันข้างหน้า</p>`));
    if (!list.length) { el.appendChild(U.empty('ไม่มีงานที่ได้รับมอบหมาย')); return; }
    const grid = U.h('<div class="grid grid-2"></div>');
    list.forEach(v => {
      const p = S.get('patients', v.patientId), l = locOf(v);
      const card = U.h(`<div class="card card-pad visit-card ${v.date === today ? 'today' : ''}"><div class="row"><b>${v.date === today ? 'วันนี้' : F.date(v.date)} ${esc(v.start)}–${esc(v.end)}</b><div class="spacer"></div>${F.statusBadge('visitStatus', v.status)}</div>
        <div style="margin:6px 0"><b>${esc(F.personName(p))}</b> <span class="small muted">${esc(p.careLevel || '')}</span></div>
        <div class="small">${esc(l.address || '')}${l.landmark ? ' · ' + esc(l.landmark) : ''}</div>
        <div class="small muted">ติดต่อ: ${esc(l.contactName || '–')} ${esc(l.contactPhone || '')}${l.cautions ? ' · ⚠ ' + esc(l.cautions) : ''}</div>
        <div class="small muted">ยาที่แพ้: ${esc(p.drugAllergies || '–')} · โรค: ${esc(p.diseases || '–')}</div>
        <div class="row acts" style="margin-top:10px"></div></div>`);
      const acts = card.querySelector('.acts');
      actionsFor(v).filter(a => !['แก้ไข/เปลี่ยนตัว', 'มอบหมาย', 'ยกเลิก'].includes(a.label)).forEach(a => { const b = U.h(`<button class="btn ${a.cls || ''}">${esc(a.label)}</button>`); b.addEventListener('click', () => a.onClick(v)); acts.appendChild(b); });
      if (v.status === 'in_service') {
        const b1 = U.h('<button class="btn">+ บันทึกการดูแล</button>'); b1.addEventListener('click', () => E.care.recordForm({ patientId: p.id }));
        const b2 = U.h('<button class="btn">+ สัญญาณชีพ</button>'); b2.addEventListener('click', () => E.care.vitalsForm({ patientId: p.id }));
        acts.append(b1, b2);
      }
      if (l.lat && canSeeAddr(v)) acts.appendChild(U.h(`<a class="btn ghost" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lng}">นำทาง</a>`));
      grid.appendChild(card);
    });
    el.appendChild(grid);
  }

  function locationForm(p, loc) {
    const U = E.ui, S = E.store;
    U.formModal({
      title: loc ? `แก้ไขสถานที่ ${loc.code}` : `เพิ่มสถานที่รับบริการ — ${E.fmt.personName(p)}`, size: 'lg', values: loc ? JSON.parse(JSON.stringify(loc)) : { name: 'บ้านลูกค้า', address: p.address, contactName: p.emergencyName, contactPhone: p.emergencyPhone, status: 'active' },
      fields: [
        { key: 'name', label: 'ชื่อสถานที่', required: true }, { key: 'address', label: 'ที่อยู่', type: 'textarea', required: true },
        { key: 'landmark', label: 'จุดสังเกต' }, { key: 'distanceKm', label: 'ระยะทางจากศูนย์ (กม.)', type: 'number', min: 0, step: 0.1 },
        { key: 'lat', label: 'ละติจูด', type: 'number', step: 'any', min: -90, max: 90 }, { key: 'lng', label: 'ลองจิจูด', type: 'number', step: 'any', min: -180, max: 180 },
        { key: 'contactName', label: 'ผู้ติดต่อหน้างาน' }, { key: 'contactPhone', label: 'เบอร์โทรผู้ติดต่อ', type: 'phone' },
        { key: 'cautions', label: 'ข้อควรระวัง', type: 'textarea' }, { key: 'hospitalId', label: 'โรงพยาบาลใกล้สุด', type: 'select', options: () => E.store.all('hospitals').filter(h => h.status !== 'inactive').map(h => ({ value: h.id, label: h.name })), help: 'ใช้แนะนำโรงพยาบาลเมื่อเกิดเหตุฉุกเฉินระหว่างงาน' }, { key: 'hospitalDistanceKm', label: 'ระยะทางถึงโรงพยาบาล (กม.)', type: 'number', min: 0, step: 0.1 },
        { key: 'status', label: 'สถานะ', type: 'select', required: true, options: [{ value: 'active', label: 'ใช้งาน' }, { value: 'inactive', label: 'ไม่ใช้งาน' }] }
      ],
      onSave: v => { delete v.id; if (loc) S.update('service_locations', loc.id, v); else S.insert('service_locations', Object.assign(v, { patientId: p.id, branchId: p.branchId })); U.toast('บันทึกแล้ว'); E.app.route(); }
    });
  }
  function scheduleForm(c) {
    const S = E.store, F = E.fmt, U = E.ui;
    const sc = c.schedule || { days: [1, 3, 5], start: '09:00', end: '13:00', staffIds: [], locationId: (S.first('service_locations', l => l.patientId === c.patientId) || {}).id };
    U.formModal({
      title: `ตารางบริการประจำ — สัญญา ${c.code}`, size: 'lg', values: Object.assign({}, sc),
      intro: '<p class="small muted">ใช้สร้างงานล่วงหน้าอัตโนมัติ (ปุ่ม "สร้างงานจากตารางในสัญญา") — ราคาและเงื่อนไขการคิดเงินแก้ที่เมนูรายรับ › สัญญาค่าบริการ</p>',
      fields: [
        { key: 'days', label: 'วันที่ให้บริการ', type: 'custom', render: v => U.h(`<div class="row">${F.labels.weekday.map((d, i) => `<label class="chk"><input type="checkbox" value="${i}" ${(v.days || []).includes(i) ? 'checked' : ''}> ${d}</label>`).join('')}</div>`), read: el => [...el.querySelectorAll('input:checked')].map(i => Number(i.value)) },
        { key: 'start', label: 'เวลาเริ่ม', type: 'time', required: true }, { key: 'end', label: 'เวลาสิ้นสุด', type: 'time', required: true },
        { key: 'locationId', label: 'สถานที่', type: 'select', required: true, options: () => S.all('service_locations').filter(l => l.patientId === c.patientId).map(l => ({ value: l.id, label: l.name })) },
        { key: 'distanceKm', label: 'ระยะทาง (กม.)', type: 'number', min: 0, step: 0.1 },
        { key: 'staffIds', label: 'พนักงานประจำ', type: 'custom', render: v => U.h(`<div class="check-list">${S.all('staff').filter(s => s.homecareEnabled && s.status === 'active').map(s => `<label class="chk"><input type="checkbox" value="${s.id}" ${(v.staffIds || []).includes(s.id) ? 'checked' : ''}> ${esc(F.personName(s))} <span class="small muted">${esc((S.get('branches', s.branchId) || {}).code)}</span></label>`).join('')}</div>`), read: el => [...el.querySelectorAll('input:checked')].map(i => i.value) },
        { key: 'requiredSkill', label: 'ทักษะที่ต้องการ' }
      ],
      validate: v => !v.days.length ? { days: 'เลือกอย่างน้อย 1 วัน' } : v.start === v.end ? { end: 'เวลาไม่ถูกต้อง' } : {},
      onSave: v => { S.update('patient_contracts', c.id, { schedule: v }, { summary: `ตั้งตารางบริการ Home Care ${c.code}` }); U.toast('บันทึกแล้ว'); E.app.route(); }
    });
  }
  function clientsTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, C = E.calc;
    const disp = isDispatcher();
    el.appendChild(U.h(disp ? '<p class="small muted">ลูกค้า Home Care ไม่ต้องมีเตียง · เพิ่มลูกค้าใหม่ที่เมนูข้อมูลผู้สูงอายุ (ประเภท "Home Care") แล้วทำสัญญาที่เมนูรายรับ</p>' : '<p class="small muted">แสดงเฉพาะลูกค้าที่คุณได้รับมอบหมายงาน</p>'));
    el.appendChild(U.table({
      columns: [
        { key: 'name', label: 'ลูกค้า', render: p => `<a href="#/patients/${p.id}"><b>${esc(F.personName(p))}</b></a><div class="small muted">${esc(p.code)} · ${esc(p.careLevel || '')}</div>`, sort: p => F.personName(p), csv: p => F.personName(p) },
        { key: 'branch', label: 'สาขา', render: p => esc((S.get('branches', p.branchId) || {}).code), csv: p => (S.get('branches', p.branchId) || {}).code },
        { key: 'contract', label: 'สัญญา / ราคา', hide: !E.auth.can('revenue', 'view'), render: p => { const c = C.activeContract(p.id, 'homecare'); if (!c) return F.badge('ไม่มีสัญญาที่มีผล', 'danger'); const k = S.get('packages', c.packageId) || {}; return `${esc(c.code)}<div class="small muted">${esc(k.name || '')} · ${F.money(C.netBase(c))}/${esc(F.labels.unit[k.unit] || '')}</div>`; }, csv: p => (C.activeContract(p.id, 'homecare') || {}).code },
        { key: 'sched', label: 'ตารางประจำ', render: p => esc(schedText((C.activeContract(p.id, 'homecare') || {}).schedule)), csv: p => schedText((C.activeContract(p.id, 'homecare') || {}).schedule) },
        { key: 'loc', label: 'สถานที่', render: p => S.all('service_locations').filter(l => l.patientId === p.id).map(l => `<div class="small">${esc(l.name)}${disp ? ' — ' + esc(l.address) : ''}</div>`).join('') || '–', csv: p => S.all('service_locations').filter(l => l.patientId === p.id).length },
        { key: 'next', label: 'งานถัดไป', render: p => { const v = S.all('homecare_visits').filter(x => x.patientId === p.id && x.date >= F.today() && !CLOSED.includes(x.status)).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0]; return v ? `${F.date(v.date)} ${esc(v.start)}` : '–'; }, csv: false },
        { key: 'status', label: 'สถานะ', render: p => F.statusBadge('homecareStatus', p.homecareStatus), csv: p => F.statusText('homecareStatus', p.homecareStatus) }
      ].filter(c => !c.hide),
      rows: clients, searchFn: p => F.personName(p) + ' ' + p.code,
      filters: [{ key: 'homecareStatus', label: 'สถานะ', options: F.options(F.labels.homecareStatus) }],
      exportName: 'ลูกค้า Home Care',
      actions: p => disp ? [
        { label: '+ สถานที่', onClick: () => locationForm(p) },
        ...S.all('service_locations').filter(l => l.patientId === p.id).map(l => ({ label: 'แก้ ' + l.name.slice(0, 12), cls: 'ghost', onClick: () => locationForm(p, l) })),
        ...(C.activeContract(p.id, 'homecare') ? [{ label: 'ตารางประจำ', onClick: () => scheduleForm(C.activeContract(p.id, 'homecare')) }] : [])
      ] : []
    }));
  }

  function doneTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth, C = E.calc;
    el.appendChild(U.h('<p class="small muted">งานที่เสร็จสิ้นและยังไม่เรียกเก็บจะถูกดึงเข้าใบแจ้งหนี้ประจำงวด (เมนูรายรับ › ออกใบแจ้งหนี้ประจำงวด) · ค่าตอบแทนพนักงานเข้ารอบเงินเดือน · ค่าเดินทางลงค่าใช้จ่ายสาย Home Care แล้ว</p>'));
    el.appendChild(U.table({
      columns: visitCols({ money: true }).filter(c => c.key !== 'status'),
      rows: () => S.all('homecare_visits').filter(v => v.status === 'completed' && visible(v)),
      searchFn: v => v.code + ' ' + F.personName(S.get('patients', v.patientId)) + ' ' + staffNames(v),
      filters: [{ key: 'm', label: 'เดือน', value: F.today().slice(0, 7), options: [...new Set(S.all('homecare_visits').filter(v => v.status === 'completed').map(v => v.date.slice(0, 7)))].sort().reverse().map(m => ({ value: m, label: F.monthName(m + '-01') })), test: (v, m) => v.date.startsWith(m) },
        { key: 'bill', label: 'การเรียกเก็บ', options: [{ value: 'un', label: 'รอเรียกเก็บ' }, { value: 'done', label: 'ออกใบแจ้งหนี้แล้ว' }], test: (v, x) => x === 'un' ? !v.invoiceId && v.chargeAmount > 0 : !!v.invoiceId }],
      footer: rows => `<tr><td colspan="4" class="right"><b>รวม ${rows.length} งาน</b></td><td class="num"><b>${F.round2(rows.reduce((s, v) => s + (C.visitHours(v) || 0), 0))}</b></td><td class="num"><b>${F.money(rows.reduce((s, v) => s + (v.chargeAmount || 0), 0))}</b></td><td class="num"><b>${F.money(rows.reduce((s, v) => s + (v.staffPayTotal || 0), 0))}</b></td><td class="num"><b>${F.money(rows.reduce((s, v) => s + (v.travelCost || 0), 0))}</b></td></tr>`,
      defaultSort: 'when', defaultDir: 'desc', pageSize: 20, exportName: 'งาน Home Care ที่เสร็จสิ้น', onRowClick: detail
    }));
  }

  function render(el, params) {
    const U = E.ui, A = E.auth;
    const staffView = A.role() === 'staff';
    el.appendChild(U.h('<div class="page-head"><div><h2>บริการนอกสถานที่ (Home Care)</h2><div class="sub">ลูกค้าไม่ต้องมีเตียง · ระบบกันพนักงานถูกจัดงานซ้อน (รวมเวรในศูนย์ เผื่อเวลาเดินทาง) · ที่อยู่ลูกค้าเห็นเฉพาะผู้ได้รับมอบหมาย</div></div></div>'));
    el.appendChild(U.tabs([
      ...(staffView ? [{ key: 'my', label: 'งานของฉัน', render: myTab }] : [{ key: 'overview', label: 'ภาพรวม', render: overviewTab }]),
      { key: 'board', label: 'จัดงาน (Dispatch)', render: boardTab },
      ...(staffView ? [] : [{ key: 'my', label: 'งานของฉัน', render: myTab }]),
      { key: 'clients', label: 'ลูกค้าและสถานที่', render: clientsTab },
      ...(staffView ? [] : [{ key: 'done', label: 'งานที่เสร็จสิ้น / รอเรียกเก็บ', render: doneTab }])
    ], E.app.pickTab('homecare', params, staffView ? 'my' : 'overview'), k => E.app.setTab('homecare', k)));
  }

  E.homecare = { visitForm, detail };
  E.app.register({ key: 'homecare', phase: 2, render });
})(window.ECEMS);
