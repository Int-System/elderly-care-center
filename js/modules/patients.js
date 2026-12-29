/* เมนู 3 — ข้อมูลผู้สูงอายุ: ทะเบียน, ข้อมูลสุขภาพ (จำกัดสิทธิ์), การเข้าพัก, สัญญา, ประวัติ */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const state = { tab: 'overview' };

  const statusOf = p => {
    const F = E.fmt;
    const parts = [];
    if (p.status) parts.push(F.statusBadge('patientStatus', p.status));
    if (p.homecareStatus) parts.push(F.statusBadge('homecareStatus', p.homecareStatus));
    return parts.join(' ') || '–';
  };
  const bedText = p => p.bedId ? E.calc.bedLabel(E.store.get('beds', p.bedId)) : '–';

  function fields(v, isNew) {
    const F = E.fmt, A = E.auth;
    const health = A.canViewHealth();
    const idField = isNew || A.canSeeFullId()
      ? { key: 'nationalId', label: 'เลขประจำตัวประชาชน', type: 'nationalId', required: true, help: '13 หลัก (ระบบตรวจ checksum) — แสดงแบบปกปิดในหน้าจออื่น' }
      : { key: 'nationalId', label: 'เลขประจำตัวประชาชน', type: 'display', display: x => esc(F.maskId(x.nationalId)) + ' <span class="small muted">(ปกปิดตามสิทธิ์)</span>' };
    const out = [
      { type: 'section', label: 'ข้อมูลส่วนบุคคล' },
      { key: 'photo', label: 'รูปภาพ', type: 'image' },
      { key: 'code', label: 'รหัสผู้สูงอายุ (Patient ID)', placeholder: 'เว้นว่างเพื่อสร้างอัตโนมัติ' },
      { key: 'branchId', label: 'สาขาที่ดูแล', type: 'select', required: true, readonly: !isNew && E.calc.isResident(v), help: !isNew && E.calc.isResident(v) ? 'ย้ายสาขาด้วยปุ่ม "ย้ายห้อง/เตียง"' : '',
        options: () => A.allowedBranches().filter(b => b.status === 'active' || b.id === v.branchId).map(b => ({ value: b.id, label: b.name })) },
      { key: 'prefix', label: 'คำนำหน้า', type: 'select', options: F.options(['นาย', 'นาง', 'นางสาว']) },
      { key: 'firstName', label: 'ชื่อ', required: true },
      { key: 'lastName', label: 'นามสกุล', required: true },
      { key: 'gender', label: 'เพศ', type: 'select', required: true, options: F.options(F.labels.gender) },
      { key: 'birthDate', label: 'วันเกิด', type: 'date', required: true, help: 'อายุคำนวณอัตโนมัติ' },
      idField,
      { key: 'phone', label: 'เบอร์โทรศัพท์', type: 'phone' },
      { key: 'address', label: 'ที่อยู่', type: 'textarea', required: true },
      { key: 'emergencyName', label: 'ผู้ติดต่อฉุกเฉิน', required: true },
      { key: 'emergencyPhone', label: 'เบอร์ผู้ติดต่อฉุกเฉิน', type: 'phone', required: true },
      { key: 'primaryContact', label: 'ความสัมพันธ์ (ผู้ติดต่อหลัก)' },
      { key: 'customerType', label: 'ประเภทลูกค้า', type: 'select', required: true, options: F.options(F.labels.customerType), rebuild: true },
      { key: 'homecareStatus', label: 'สถานะบริการนอกสถานที่', type: 'select', options: F.options(F.labels.homecareStatus), show: x => x.customerType === 'homecare' || x.customerType === 'both' },
      { key: 'careLevel', label: 'ระดับการช่วยเหลือตัวเอง', type: 'select', required: true, options: F.options(F.labels.selfCare) },
      { key: 'consent', label: 'ได้รับความยินยอมให้เก็บและใช้ข้อมูลส่วนบุคคล/สุขภาพ (PDPA)', type: 'checkbox', full: true },
      { key: 'consentDate', label: 'วันที่ให้ความยินยอม', type: 'date' }
    ];
    if (health) out.push(
      { type: 'section', label: 'ข้อมูลสุขภาพ (ข้อมูลอ่อนไหว — จำกัดสิทธิ์การเข้าถึง)' },
      { key: 'diseases', label: 'โรคประจำตัว', type: 'textarea' },
      { key: 'drugAllergies', label: 'ประวัติแพ้ยา', required: true, help: 'ถ้าไม่มีให้กรอก "ไม่มี"' },
      { key: 'regularMeds', label: 'ยาที่ใช้ประจำ', type: 'textarea' },
      { key: 'treatmentHistory', label: 'ประวัติการรักษา', type: 'textarea' },
      { key: 'illnessHistory', label: 'ประวัติการเจ็บป่วย', type: 'textarea' },
      { key: 'dietRestrictions', label: 'ข้อจำกัดด้านอาหาร / ประเภทอาหาร', help: 'เช่น อาหารอ่อน, อาหารลดเค็ม, อาหารเบาหวาน, อาหารปั่นทางสายยาง' },
      { key: 'foodAllergies', label: 'แพ้อาหาร', placeholder: 'เช่น อาหารทะเล, ถั่วลิสง (เว้นว่าง = ไม่มี)' },
      { key: 'specialCare', label: 'ข้อมูลการดูแลเฉพาะบุคคล', type: 'textarea' }
    );
    out.push({ key: 'note', label: 'หมายเหตุ', type: 'textarea' });
    return out;
  }
  function validate(v, rec) {
    const F = E.fmt, e = {};
    if (v.birthDate && v.birthDate > F.today()) e.birthDate = 'วันเกิดต้องไม่เกินวันนี้';
    else if (v.birthDate && F.age(v.birthDate) > 120) e.birthDate = 'อายุเกิน 120 ปี กรุณาตรวจสอบ';
    if (v.nationalId && E.store.all('patients').some(p => p.id !== (rec && rec.id) && p.nationalId === v.nationalId)) e.nationalId = 'เลขประจำตัวประชาชนนี้มีในระบบแล้ว';
    if (v.consent && !v.consentDate) e.consentDate = 'ระบุวันที่ให้ความยินยอม';
    if (rec && ['residential', 'both'].includes(rec.customerType) && v.customerType === 'homecare' && E.calc.isResident(rec)) e.customerType = 'ผู้สูงอายุยังเข้าพักอยู่ในศูนย์';
    return e;
  }
  function beforeSave(v, rec) {
    if (!rec) {
      v.status = v.customerType === 'homecare' ? null : 'waiting';
      v.bedId = null;
      if (!v.homecareStatus && v.customerType !== 'residential') v.homecareStatus = 'active';
    } else if (rec.nationalId && v.nationalId == null) v.nationalId = rec.nationalId;
    if (v.customerType === 'residential') v.homecareStatus = rec ? (rec.homecareStatus === 'active' ? 'ended' : rec.homecareStatus || null) : null;
    if (v.customerType !== 'homecare' && rec && !rec.status) v.status = 'waiting';
    if (v.careLevel) v.selfCareLevel = v.careLevel;
    return v;
  }

  function openEdit(rec, onDone) {
    const U = E.ui, S = E.store;
    const isNew = !rec;
    const init = isNew ? { branchId: E.auth.scopeIds() ? E.auth.scopeIds()[0] : (E.auth.allowedBranches()[0] || {}).id, customerType: 'residential', careLevel: 'ช่วยเหลือตัวเองได้', drugAllergies: 'ไม่มี', consent: true, consentDate: E.fmt.today() } : JSON.parse(JSON.stringify(rec));
    const form = U.form(fields(init, isNew), init);
    U.modal({ title: isNew ? 'เพิ่มผู้สูงอายุ' : `แก้ไขข้อมูล — ${rec.code}`, body: form, size: 'lg', footer: [{ label: 'ยกเลิก', onClick: m => m.close() }, { label: 'บันทึก', cls: 'primary', onClick: m => {
      let v = U.readForm(form);
      const errs = Object.assign(U.validate(fields(v, isNew), v), validate(v, rec));
      if (v.code && S.all('patients').some(p => p.id !== (rec && rec.id) && p.code === v.code)) errs.code = 'รหัสซ้ำ';
      if (!U.showErrors(form, errs)) return;
      v = beforeSave(v, rec); delete v.id;
      const saved = isNew ? S.insert('patients', v, { summary: 'ลงทะเบียนผู้สูงอายุ ' + E.fmt.personName(v) }) : S.update('patients', rec.id, v);
      m.close(); U.toast(isNew ? 'เพิ่มผู้สูงอายุแล้ว' : 'บันทึกแล้ว');
      if (onDone) onDone(saved); else E.app.route();
    } }] });
  }

  function list(el) {
    const S = E.store, F = E.fmt, A = E.auth, U = E.ui, C = E.calc;
    const ps = C.patientStats(A.scopeIds());
    el.appendChild(U.h(`<div class="page-head"><div><h2>ข้อมูลผู้สูงอายุ</h2><div class="sub">ทั้งหมด ${ps.total} คน · เข้าพัก ${ps.current} · รอเข้าพัก ${ps.waiting} · จองเตียง ${ps.reserved} · Home Care ${ps.homecareActive}</div></div><div class="spacer"></div><div class="row" id="pa"></div></div>`));
    if (A.can('patients', 'edit')) {
      const b = U.h('<button class="btn primary">+ เพิ่มผู้สูงอายุ</button>');
      b.addEventListener('click', () => openEdit(null, p => E.app.go('#/patients/' + p.id)));
      el.querySelector('#pa').appendChild(b);
    }
    const showMoney = A.can('revenue', 'view');
    el.appendChild(U.table({
      rows: () => S.all('patients').filter(p => A.inScope(p.branchId) && A.allowedBranches().some(b => b.id === p.branchId)),
      searchPlaceholder: 'ค้นหาชื่อ รหัส ห้อง…',
      searchFn: p => [p.code, p.firstName, p.lastName, bedText(p), p.emergencyName].join(' '),
      exportName: 'ผู้สูงอายุ', onRowClick: p => E.app.go('#/patients/' + p.id), defaultSort: 'code',
      emptyAction: A.can('patients', 'edit') ? { label: '+ เพิ่มผู้สูงอายุ', onClick: () => openEdit(null) } : null,
      columns: [
        { key: 'code', label: 'รหัส' },
        { key: 'name', label: 'ชื่อ–นามสกุล', render: p => `<div class="row" style="gap:8px;flex-wrap:nowrap">${U.avatar(p)}<div><b>${esc(F.fullName(p))}</b><div class="small muted">${esc(F.labels.gender[p.gender] || '')} · ${F.age(p.birthDate)} ปี</div></div></div>`, sort: p => p.firstName, csv: p => F.fullName(p) },
        { key: 'age', label: 'อายุ', align: 'right', render: p => F.age(p.birthDate), sort: p => F.age(p.birthDate) },
        { key: 'nid', label: 'เลขบัตรประชาชน', render: p => F.maskId(p.nationalId), sortable: false },
        { key: 'branch', label: 'สาขา', render: p => esc((S.get('branches', p.branchId) || {}).code || '–') },
        { key: 'bed', label: 'ห้อง / เตียง', render: p => esc(bedText(p)) },
        { key: 'careLevel', label: 'ระดับการช่วยเหลือ', render: p => esc(p.careLevel || '–') },
        { key: 'status', label: 'สถานะ', render: statusOf, sort: p => p.status || p.homecareStatus, csv: p => [F.statusText('patientStatus', p.status), F.statusText('homecareStatus', p.homecareStatus)].filter(Boolean).join(' / ') },
        ...(showMoney ? [{ key: 'fee', label: 'ค่าบริการ/เดือน', align: 'right', render: p => { const c = C.activeContract(p.id, 'residential') || C.activeContract(p.id, 'homecare'); return c ? F.money(C.contractMonthly(c)) : '<span class="muted">ไม่มีสัญญา</span>'; }, sort: p => { const c = C.activeContract(p.id, 'residential'); return c ? C.contractMonthly(c) : 0; } }] : [])
      ],
      filters: [
        { key: 'status', label: 'สถานะ', options: F.options(F.labels.patientStatus).concat([{ value: '_hc', label: 'Home Care (ไม่ได้พักในศูนย์)' }]), test: (p, v) => v === '_hc' ? !p.status : p.status === v },
        { key: 'customerType', label: 'ประเภทลูกค้า', options: F.options(F.labels.customerType) },
        { key: 'careLevel', label: 'ระดับการช่วยเหลือ', options: F.options(F.labels.selfCare) },
        ...(A.scopeIds() ? [] : [{ key: 'branchId', label: 'สาขา', options: A.allowedBranches().map(b => ({ value: b.id, label: b.code })) }])
      ]
    }));
  }

  /* รับเข้าพัก/จองเตียง จากหน้าผู้สูงอายุ: เลือกเตียงว่าง */
  function chooseBed(p, mode) {
    const U = E.ui, F = E.fmt, BA = E.beds;
    const beds = BA.availableBeds(p.id).sort((a, b) => (a.branchId === p.branchId ? 0 : 1) - (b.branchId === p.branchId ? 0 : 1));
    if (!beds.length) return U.alertBox('ไม่มีเตียงว่างในสาขาที่มีสิทธิ์');
    const fields = [
      { key: 'bedId', label: 'เตียง', type: 'select', required: true, full: true, options: beds.map(b => ({ value: b.id, label: BA.bedOptionLabel(b) + (b.status === 'reserved' ? ' (จองไว้แล้ว)' : '') })) },
      { key: 'date', label: mode === 'admit' ? 'วันที่เข้าพัก' : 'วันที่จอง', type: 'date', required: true },
      { key: 'x', type: 'display', label: '', full: true, display: () => {
        const cs = E.calc.contractsOf(p.id).filter(c => c.businessLine === 'residential' && ['active', 'pending', 'draft'].includes(c.status));
        return cs.some(c => c.status === 'active') ? '' : `<div class="alert warn">${cs.length ? 'สัญญายังไม่มีผล (' + F.statusText('contractStatus', cs[0].status) + ')' : 'ยังไม่มีสัญญาค่าบริการ — ควรทำสัญญาเพื่อล็อกราคาตกลงก่อนรับเข้าพัก'}</div>`;
      } }
    ];
    const form = U.form(fields, { bedId: p.status === 'reserved' ? p.bedId : '', date: F.today() });
    U.modal({ title: (mode === 'admit' ? 'รับเข้าพัก — ' : 'จองเตียง — ') + F.personName(p), body: form, footer: [{ label: 'ยกเลิก', onClick: m => m.close() }, { label: mode === 'admit' ? 'รับเข้าพัก' : 'จองเตียง', cls: 'primary', onClick: m => {
      const v = U.readForm(form);
      const errs = U.validate(fields, v);
      if (mode === 'admit' && v.date > F.today()) errs.date = 'วันที่ต้องไม่เกินวันนี้';
      if (!U.showErrors(form, errs)) return;
      try { mode === 'admit' ? E.svc.admit(p.id, v.bedId, v.date) : E.svc.reserve(p.id, v.bedId, v.date); m.close(); U.toast(mode === 'admit' ? 'รับเข้าพักแล้ว' : 'จองเตียงแล้ว'); E.app.route(); }
      catch (e) { U.alertBox(e.message, 'ทำรายการไม่สำเร็จ'); }
    } }] });
  }

  function detail(el, id) {
    const S = E.store, F = E.fmt, A = E.auth, U = E.ui, C = E.calc, BA = E.beds;
    const p = S.get('patients', id);
    if (!p || !A.allowedBranches().some(b => b.id === p.branchId)) { el.appendChild(U.empty('ไม่พบข้อมูลผู้สูงอายุ หรือไม่มีสิทธิ์ดู', 'กลับไปหน้ารายการ', () => E.app.go('#/patients'))); return; }
    const br = S.get('branches', p.branchId);
    const edit = A.can('patients', 'edit');
    const editBed = A.can('rooms', 'edit') || edit;
    const head = U.h(`<div><a href="#/patients" class="small">‹ รายการผู้สูงอายุ</a>
      <div class="card card-pad" style="margin:8px 0 16px"><div class="profile">${U.avatar(p, 'lg')}
        <div style="flex:1;min-width:220px"><h2 style="margin:0">${esc(F.fullName(p))}</h2>
          <div class="muted">${esc(p.code)} · ${esc(F.labels.gender[p.gender] || '')} · อายุ ${F.age(p.birthDate)} ปี · ${esc(F.labels.customerType[p.customerType] || '')}</div>
          <div style="margin-top:6px">${statusOf(p)} ${F.badge(p.careLevel || '–', 'info')}</div></div>
        <div><div class="small muted">สาขา / เตียง</div><b>${esc(br ? br.name : '–')}</b><div>${esc(bedText(p))}</div></div>
      </div><div class="row" id="acts" style="margin-top:12px"></div></div></div>`);
    el.appendChild(head);
    const acts = head.querySelector('#acts');
    const btn = (label, cls, fn) => { const b = U.h(`<button class="btn ${cls || ''}">${esc(label)}</button>`); b.addEventListener('click', fn); acts.appendChild(b); };
    if (edit) btn('แก้ไขข้อมูล', '', () => openEdit(p));
    if (editBed && p.customerType !== 'homecare') {
      if (p.status === 'waiting' || p.status === 'discharged' || !p.status) { btn('รับเข้าพัก', 'primary', () => chooseBed(p, 'admit')); btn('จองเตียง', '', () => chooseBed(p, 'reserve')); }
      if (p.status === 'reserved') { btn('รับเข้าพัก (เตียงที่จอง)', 'primary', () => chooseBed(p, 'admit')); btn('ยกเลิกการจอง', 'danger', () => BA.cancelReserve(p.id)); }
      if (C.isResident(p)) {
        btn('ย้ายห้อง/เตียง/สาขา', '', () => BA.move(p.id));
        if (p.status === 'admitted') btn('กลับบ้านชั่วคราว', 'ghost', () => BA.homeLeave(p.id)); else btn('กลับเข้าพัก', '', () => BA.returnLeave(p.id));
        btn('จำหน่ายออก', 'danger', () => BA.discharge(p.id));
      }
    }
    if (editBed && p.customerType === 'homecare') btn('เปลี่ยนเป็นลูกค้าในศูนย์ด้วย', '', async () => {
      if (!(await U.confirm('เปลี่ยนประเภทลูกค้าเป็น "ทั้งสองแบบ" และตั้งสถานะรอเข้าพัก?'))) return;
      S.update('patients', p.id, { customerType: 'both', status: 'waiting' }); E.app.route();
    });
    const health = A.canViewHealth();
    const tabs = [
      { key: 'overview', label: 'ภาพรวม', render: b => overviewTab(b, p) },
      { key: 'info', label: 'ข้อมูลส่วนบุคคล', render: b => infoTab(b, p) },
      ...(health ? [{ key: 'health', label: 'ข้อมูลสุขภาพ', render: b => healthTab(b, p) }] : []),
      ...(health && A.can('care', 'view') ? [{ key: 'care', label: 'การดูแลและยา', render: b => careTab(b, p) }, { key: 'assess', label: 'แบบประเมิน', render: b => E.assess.patientTab(b, p) }, { key: 'family', label: 'รายงานให้ญาติ', render: b => E.family.patientTab(b, p) }] : []),
      { key: 'stay', label: 'การเข้าพัก', render: b => stayTab(b, p) },
      ...(A.can('revenue', 'view') || A.can('patients', 'edit') ? [{ key: 'contract', label: 'สัญญาและค่าบริการ', render: b => E.contracts.panel(b, p) }] : []),
      { key: 'timeline', label: 'ประวัติรวม', render: b => timelineTab(b, p) },
      { key: 'audit', label: 'ประวัติการแก้ไข', render: b => auditTab(b, p) }
    ];
    if (!tabs.some(t => t.key === state.tab)) state.tab = 'overview';
    el.appendChild(U.tabs(tabs, state.tab, k => { state.tab = k; }));
  }

  /* แท็บภาพรวม: สิ่งที่ต้องรู้ทันทีเมื่อเปิดหน้าผู้สูงอายุ */
  /* การ์ดสัญญาณชีพแบบจอมอนิเตอร์: คลื่นเป็น "ภาพจำลอง" วาดตามชีพจรที่วัดล่าสุด ไม่ใช่สัญญาณจากเครื่องวัด
     วัดเกิน 24 ชม. หรือไม่ได้อยู่ในการดูแล → เส้นนิ่ง เพื่อไม่ให้เข้าใจว่าเป็นค่าปัจจุบัน */
  function wave(kind, bpm, live) {
    const N = 12, W = 60;                                   // 12 จังหวะ เลื่อนทีละ 6 จังหวะ จึงต่อเนื่องไม่กระตุก
    let d = 'M0 22';
    if (!live) d += ` H${W * 6}`;
    else for (let i = 0; i < N; i++) {
      const x = i * W;
      d += kind === 'spo2' ? ` C${x + 8} 28 ${x + 12} 6 ${x + 20} 6 C${x + 28} 6 ${x + 28} 17 ${x + 34} 16 C${x + 40} 15 ${x + 46} 22 ${x + W} 22`
        : ` L${x + 14} 22 L${x + 19} 18 L${x + 24} 22 L${x + 28} 26 L${x + 32} 4 L${x + 36} 33 L${x + 40} 22 L${x + 48} 17 L${x + 54} 22 L${x + W} 22`;
    }
    const sec = (6 * 60 / Math.min(200, Math.max(30, Number(bpm) || 70))).toFixed(2);
    return `<svg class="vt-wave ${live ? '' : 'flat'}" viewBox="0 0 ${W * 5} 36" preserveAspectRatio="none" aria-hidden="true"><path ${live ? `class="run" style="animation-duration:${sec}s"` : ''} d="${d}"/></svg>`;
  }
  function vtBar(val, lo, hi, nLo, nHi) {                   // แถบ + ช่วงปกติตามเกณฑ์ในตั้งค่าระบบ
    if (val == null || val === '') return '<div class="vt-bar"></div>';
    const x = v => Math.min(100, Math.max(0, (v - lo) / (hi - lo) * 100)).toFixed(1);
    return `<div class="vt-bar" aria-hidden="true"><u style="left:${x(nLo)}%;width:${(x(nHi) - x(nLo)).toFixed(1)}%"></u><i style="width:${x(val)}%"></i></div>`;
  }
  function vtDelta(vals, dec) {
    const v = vals.filter(x => x != null && x !== '').map(Number);
    if (v.length < 2) return '<div class="d">&nbsp;</div>';
    const d = v[v.length - 1] - v[v.length - 2], r = Math.abs(d).toFixed(dec || 0);
    return `<div class="d">${Number(r) ? `${d > 0 ? '▲' : '▼'} ${r} จากครั้งก่อน` : 'เท่าครั้งก่อน'}</div>`;
  }
  function overviewTab(el, p) {
    const S = E.store, F = E.fmt, C = E.calc, U = E.ui, A = E.auth, ic = E.icon;
    const health = A.canViewHealth(), care = health && A.can('care', 'view'), today = F.today(), resident = C.isResident(p);
    const has = x => x && !/^(ไม่มี|ไม่แพ้|-|–)$/.test(String(x).trim());
    const root = U.h('<div class="pt-ov"><div class="pt-main"></div><aside class="pt-side"></aside></div>');
    const main = root.querySelector('.pt-main'), side = root.querySelector('.pt-side');
    const card = (host, title, body, cls) => { const c = U.h(`<section class="card pt-card ${cls || ''}"><h3>${title}</h3>${body}</section>`); host.appendChild(c); return c; };
    const act = (c, label, fn) => { const b = U.h(`<button type="button" class="btn sm">${esc(label)}</button>`); b.addEventListener('click', fn); let h = c.querySelector('.pt-acts'); if (!h) { h = U.h('<span class="pt-acts"></span>'); c.querySelector('h3').appendChild(h); } h.appendChild(b); return b; };

    if (health) {
      const warn = [
        has(p.drugAllergies) && ['red', 'warn', 'แพ้ยา', p.drugAllergies], has(p.foodAllergies) && ['red', 'warn', 'แพ้อาหาร', p.foodAllergies],
        has(p.dietRestrictions) && ['amber', 'bowl', 'อาหาร', p.dietRestrictions], has(p.specialCare) && ['blue', 'hand', 'ดูแลเฉพาะ', p.specialCare], has(p.diseases) && ['slate', 'stethoscope', 'โรคประจำตัว', p.diseases]
      ].filter(Boolean);
      if (warn.length) main.appendChild(U.h(`<div class="pt-warn">${warn.map(([tone, icn, l, t]) => `<div class="${tone}">${ic(icn)}<span><small>${l}</small><b>${esc(t)}</b></span></div>`).join('')}</div>`));
    }
    if (care) {
      const list = S.all('vitals').filter(v => v.patientId === p.id).sort((a, b) => a.at.localeCompare(b.at)).slice(-14), v = list[list.length - 1];
      const fl = v ? C.vitalFlags(v) : [], bad = (...k) => k.some(x => fl.includes(x));
      const L = S.settings().vitalLimits, ageH = v ? (Date.now() - new Date(v.at).getTime()) / 36e5 : 0, live = !!v && ageH <= 24 && (resident || p.homecareStatus === 'active'), still = S.pref('vtStill') === 1;
      const t = (icn, label, val, unit, isBad, vals, body, dec) => `<div class="vt ${isBad ? 'bad' : ''}"><div class="l"><b>${ic(icn)}${label}</b>${isBad ? '<span>ผิดปกติ</span>' : ''}</div><div class="v">${val == null || val === '' ? '–' : esc(val)}<small>${unit}</small></div>${body}${vtDelta(vals, dec)}</div>`;
      const has2 = x => x != null && x !== '';
      const c = card(main, `สัญญาณชีพล่าสุด${v ? ' <span class="vt-sim">ภาพจำลอง ไม่ใช่สัญญาณสด</span>' : ''}`, v ? `<div class="vt-grid ${still ? 'still' : ''}">
          ${t('gauge', 'ความดัน', has2(v.sys) ? `${v.sys}/${has2(v.dia) ? v.dia : '–'}` : null, 'mmHg', bad('sys', 'dia'), list.map(x => x.sys), vtBar(v.sys, 60, 220, L.sysMin, L.sysMax))}
          ${t('heart', 'ชีพจร', v.pulse, 'ครั้ง/นาที', bad('pulse'), list.map(x => x.pulse), wave('ecg', v.pulse, live && has2(v.pulse)))}
          ${t('thermo', 'อุณหภูมิ', v.temp, '°C', bad('temp'), list.map(x => x.temp), vtBar(v.temp, 34, 41, L.tempMin, L.tempMax), 1)}
          ${t('lungs', 'ออกซิเจน', v.spo2, '%', bad('spo2'), list.map(x => x.spo2), wave('spo2', v.pulse, live && has2(v.spo2)))}</div>
        <p class="small muted" style="margin:10px 0 0">วัดเมื่อ ${F.dateTime(v.at)} · ${esc(E.care.who(v))} · คลื่นวาดจากค่าที่วัดครั้งนี้${ageH > 24 && live === false ? ' · <b class="vt-old">วัดเกิน 24 ชม. แล้ว ควรวัดใหม่</b>' : ''}</p>` : '<p class="muted">ยังไม่มีการวัดสัญญาณชีพ</p>');
      if (live) {
        const g = c.querySelector('.vt-grid'), b = act(c, '', () => { S.pref('vtStill', g.classList.toggle('still') ? 1 : 0); show(); });
        const show = () => { const off = g.classList.contains('still'); b.innerHTML = ic(off ? 'play' : 'pause'); b.title = off ? 'เล่นภาพเคลื่อนไหว' : 'หยุดภาพเคลื่อนไหว'; b.setAttribute('aria-label', b.title); };
        b.classList.add('vt-play'); show();
      }
      if (A.can('care', 'edit')) act(c, '+ สัญญาณชีพ', () => E.care.vitalsForm({ patientId: p.id }));
      if (v) act(c, 'กราฟแนวโน้ม', () => E.care.trend(p.id));

      const two = U.h('<div class="pt-two"></div>'); main.appendChild(two);
      const doses = C.doses(today, null, [p.id]), dn = doses.filter(d => d.admin).length;
      const tone = { overdue: 'danger', due: 'warn', upcoming: 'muted' }, txt = { overdue: 'เลยเวลา', due: 'ถึงเวลา', upcoming: 'รอเวลา' };
      card(two, `ยาวันนี้ <span class="small muted">ให้แล้ว ${dn}/${doses.length}</span>`, doses.length ? `<ul class="pt-list">${doses.map(d => `<li><time>${esc(d.time)}</time><span><b>${esc(d.order.name)}</b><small>${esc(d.order.dose || '')}${C.allergyHit(p, d.order.name) ? ' · <em>ตรงกับยาที่แพ้</em>' : ''}</small></span>${d.admin ? F.statusBadge('medAdminStatus', d.status) : F.badge(txt[d.status] || d.status, tone[d.status] || 'muted')}</li>`).join('')}</ul>` : '<p class="muted">ไม่มีรอบยาวันนี้</p>')
        .appendChild(U.h('<a class="small" href="#/meds">ไปหน้ารอบให้ยา ›</a>'));
      const tasks = C.careTasks(today, null, [p.id]), td = tasks.filter(x => x.status === 'done').length;
      card(two, `งานดูแลวันนี้ <span class="small muted">ทำแล้ว ${td}/${tasks.length}</span>`, tasks.length ? `<div class="pt-bar"><i style="width:${(td / tasks.length * 100).toFixed(0)}%"></i></div><ul class="pt-list">${tasks.map(x => `<li><time>${esc(x.time)}</time><span><b>${esc(x.plan.task)}</b></span>${x.status === 'done' ? F.badge('ทำแล้ว', 'success') : x.status === 'overdue' ? F.badge('เลยเวลา', 'danger') : F.badge('รอทำ', 'muted')}</li>`).join('')}</ul>` : '<p class="muted">ไม่มีงานตามแผนวันนี้</p>')
        .appendChild(U.h('<a class="small" href="#/care">ไปหน้าตารางการดูแล ›</a>'));
      { const c = card(main, 'ผลประเมินล่าสุด', E.assess.summary(p)); c.appendChild(U.h(`<a class="small" href="#/patients/${p.id}/assess">ดูแนวโน้มและประเมินใหม่ ›</a>`)); }
      const recs = S.find('care_records', r => r.patientId === p.id && r.type !== 'task' && r.type !== 'meal').sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || ''))).slice(0, 4);
      if (recs.length) card(main, 'บันทึกล่าสุด', `<ul class="pt-list wide">${recs.map(r => `<li><time>${F.date(r.date).slice(0, 5)}<br>${esc(r.time || '')}</time><span><b>${esc(E.care.recTitle(r))}</b><small>${esc(E.care.recDetail(r))}</small></span>${F.statusBadge('careRecordType', r.type)}</li>`).join('')}</ul>`);
    }
    if (resident) {
      const cg = C.caregiverNow(p.id);
      card(side, 'ผู้ดูแลกะนี้', cg ? `<div class="pt-person">${U.avatar(cg)}<span><b>${esc(F.personName(cg))}</b><small>${esc(cg.position)}</small></span>${cg.phone ? `<a class="btn sm" href="tel:${esc(cg.phone)}" title="โทรหา">${ic('phone')}${esc(cg.phone)}</a>` : ''}</div>` : '<p class="muted">ยังไม่ได้มอบหมาย</p>');
    }
    card(side, 'ผู้ติดต่อฉุกเฉิน', p.emergencyName ? `<div class="pt-person">${U.avatar({ firstName: p.emergencyName })}<span><b>${esc(p.emergencyName)}</b>${p.primaryContact ? `<small>ผู้ติดต่อหลัก: ${esc(p.primaryContact)}</small>` : ''}</span>${p.emergencyPhone ? `<a class="btn sm" href="tel:${esc(p.emergencyPhone)}" title="โทรหา">${ic('phone')}${esc(p.emergencyPhone)}</a>` : ''}</div>` : '<p class="muted">ยังไม่ได้ระบุ</p>');
    const ct = C.activeContract(p.id, 'residential') || C.activeContract(p.id, 'homecare'), pkg = ct ? S.get('packages', ct.packageId) : null;
    const rows = [
      resident && ['เข้าพักตั้งแต่', `${F.date(p.admitDate)} <span class="muted">(${F.int(F.daysBetween(p.admitDate, today))} วัน)</span>`],
      ['แพ็กเกจ', pkg ? esc(pkg.name) : '<span class="muted">ไม่มีสัญญาที่มีผล</span>'],
      A.can('revenue', 'view') && ct && ['ค่าบริการ/เดือน', `<b>${F.money(C.contractMonthly(ct))}</b> บาท`],
      ct && ct.endDate && ['สัญญาสิ้นสุด', F.date(ct.endDate)],
      p.dischargeDate && !resident && ['จำหน่ายออก', F.date(p.dischargeDate)],
      ['PDPA', p.consent ? F.badge('ให้ความยินยอมแล้ว', 'success') : F.badge('ยังไม่ได้รับความยินยอม', 'warn')]
    ].filter(Boolean);
    card(side, 'การเข้าพักและสัญญา', `<dl class="pt-kv">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`);
    const vis = S.find('homecare_visits', v => v.patientId === p.id && v.date >= today && C.ACTIVE_VISIT.includes(v.status)).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).slice(0, 3);
    if (vis.length) card(side, 'นัด Home Care ถัดไป', `<ul class="pt-list">${vis.map(v => `<li><time>${F.date(v.date).slice(0, 5)}</time><span><b>${esc(v.start)}–${esc(v.end)}</b><small>${esc((v.staffIds || []).map(id => F.personName(S.get('staff', id))).join(', '))}</small></span></li>`).join('')}</ul>`);
    if (!main.children.length) { main.remove(); root.classList.add('solo'); }
    el.appendChild(root);
    if (health) S.audit('view_health', 'patients', p.id, `เปิดดูภาพรวมสุขภาพ ${F.personName(p)}`);
  }

  function infoTab(el, p) {
    const F = E.fmt, A = E.auth;
    el.appendChild(E.ui.h(`<div class="card card-pad"><dl class="kv">
      <dt>รหัส (Patient ID)</dt><dd>${esc(p.code)}</dd>
      <dt>ชื่อ–นามสกุล</dt><dd>${esc(F.fullName(p))}</dd>
      <dt>เพศ / วันเกิด</dt><dd>${esc(F.labels.gender[p.gender] || '–')} · ${F.date(p.birthDate)} (อายุ ${F.age(p.birthDate)} ปี)</dd>
      <dt>เลขประจำตัวประชาชน</dt><dd><span id="nid">${F.maskId(p.nationalId)}</span> ${A.canSeeFullId() ? (p.nationalId ? `<button type="button" class="btn sm ghost" id="nid-show">${E.icon('eye')}แสดงเลขเต็ม</button>` : '') : '<span class="small muted">(ปกปิดตามสิทธิ์)</span>'}</dd>
      <dt>ที่อยู่</dt><dd>${esc(p.address || '–')}</dd>
      <dt>โทรศัพท์</dt><dd>${esc(p.phone || '–')}</dd>
      <dt>ผู้ติดต่อฉุกเฉิน</dt><dd>${esc(p.emergencyName || '–')} · ${esc(p.emergencyPhone || '')}</dd>
      <dt>ผู้ติดต่อหลัก</dt><dd>${esc(p.primaryContact || '–')}</dd>
      <dt>ประเภทลูกค้า</dt><dd>${esc(F.labels.customerType[p.customerType] || '–')}</dd>
      <dt>ความยินยอม PDPA</dt><dd>${p.consent ? F.badge('ให้ความยินยอมแล้ว', 'success') + ' ' + F.date(p.consentDate) : F.badge('ยังไม่ได้รับความยินยอม', 'warn')}</dd>
      <dt>หมายเหตุ</dt><dd>${esc(p.note || '–')}</dd></dl></div>`));
    const show = el.querySelector('#nid-show');
    if (show) show.addEventListener('click', () => {          // เปิดดูเลขเต็มเมื่อจำเป็นเท่านั้น และบันทึกไว้ใน Audit Log
      el.querySelector('#nid').textContent = F.formatId(p.nationalId); show.remove();
      E.store.audit('view_id', 'patients', p.id, `เปิดดูเลขประจำตัวประชาชนเต็ม ${F.personName(p)}`);
    });
  }
  function healthTab(el, p) {
    E.store.audit('view_health', 'patients', p.id, `เปิดดูข้อมูลสุขภาพ ${E.fmt.personName(p)}`);
    el.appendChild(E.ui.h(`<div><div class="alert info" style="margin-bottom:12px">ข้อมูลสุขภาพเป็นข้อมูลอ่อนไหวตาม PDPA — แสดงเฉพาะผู้มีสิทธิ์ และทุกการแก้ไขถูกบันทึกใน Audit Log</div>
      <div class="card card-pad"><dl class="kv">
      <dt>ระดับการช่วยเหลือตัวเอง</dt><dd>${esc(p.careLevel || '–')}</dd>
      <dt>โรคประจำตัว</dt><dd>${esc(p.diseases || '–')}</dd>
      <dt>ประวัติแพ้ยา</dt><dd>${p.drugAllergies && p.drugAllergies !== 'ไม่มี' ? E.fmt.badge(p.drugAllergies, 'danger') : esc(p.drugAllergies || '–')}</dd>
      <dt>ยาที่ใช้ประจำ</dt><dd>${esc(p.regularMeds || '–')}</dd>
      <dt>ประวัติการรักษา</dt><dd>${esc(p.treatmentHistory || '–')}</dd>
      <dt>ประวัติการเจ็บป่วย</dt><dd>${esc(p.illnessHistory || '–')}</dd>
      <dt>ข้อจำกัดด้านอาหาร</dt><dd>${esc(p.dietRestrictions || '–')}</dd>
      <dt>แพ้อาหาร</dt><dd>${p.foodAllergies ? E.fmt.badge(p.foodAllergies, 'danger') : '–'}</dd>
      <dt>การดูแลเฉพาะบุคคล</dt><dd>${esc(p.specialCare || '–')}</dd></dl></div>
      <p class="small muted">บันทึกสัญญาณชีพ การดูแล และการให้ยา ดูได้ที่แท็บ “ภาพรวม” และ “การดูแลและยา”</p></div>`));
  }
  function stayTab(el, p) {
    const S = E.store, F = E.fmt, C = E.calc;
    const bed = S.get('beds', p.bedId), L = bed ? C.bedLocation(bed) : null;
    const c = C.activeContract(p.id, 'residential');
    const pkg = c ? S.get('packages', c.packageId) : null;
    el.appendChild(E.ui.h(`<div class="card card-pad" style="margin-bottom:16px"><h3>การเข้าพักปัจจุบัน</h3><dl class="kv" style="margin-top:8px">
      <dt>สถานะ</dt><dd>${statusOf(p)}</dd>
      <dt>วันที่เข้าพัก</dt><dd>${C.isResident(p) ? F.date(p.admitDate) + ` (${F.int(F.daysBetween(p.admitDate, F.today()))} วัน)` : '–'}</dd>
      <dt>สาขา</dt><dd>${esc(L ? L.branch.name : (S.get('branches', p.branchId) || {}).name || '–')}</dd>
      <dt>อาคาร / ชั้น / ห้อง</dt><dd>${L ? esc(`${L.building ? L.building.name : ''} / ${L.floor ? L.floor.name : ''} / ${L.room.name} (${L.room.type})`) : '–'}</dd>
      <dt>เตียง</dt><dd>${bed ? `${esc(bed.bedNo)} · ${esc(bed.bedType)} <a href="#" id="ob">ดูเตียง</a>` : '–'}</dd>
      <dt>แพ็กเกจ</dt><dd>${pkg ? esc(pkg.name) : '–'}</dd>
      ${E.auth.can('revenue', 'view') ? `<dt>ค่าบริการ/เดือน</dt><dd>${c ? F.money(C.contractMonthly(c)) + ' บาท (' + esc(c.code) + ')' : '<span class="muted">ไม่มีสัญญาที่มีผล</span>'}</dd>` : ''}
      ${p.dischargeDate ? `<dt>จำหน่ายออกล่าสุด</dt><dd>${F.date(p.dischargeDate)}</dd>` : ''}</dl></div>`));
    const ob = el.querySelector('#ob');
    if (ob) ob.addEventListener('click', e => { e.preventDefault(); E.beds.open(bed.id); });
    el.appendChild(E.ui.h('<h3 style="margin:0 0 8px">ประวัติการเข้าพักย้อนหลัง</h3>'));
    el.appendChild(E.ui.table({
      rows: () => S.find('admissions', a => a.patientId === p.id), defaultSort: 'date', defaultDir: 'desc', exportName: 'ประวัติการเข้าพัก_' + p.code, pageSize: 10,
      columns: [
        { key: 'date', label: 'วันที่', render: a => F.date(a.date), sort: a => a.date + a.createdAt },
        { key: 'type', label: 'รายการ', render: a => esc(F.labels.admissionType[a.type] || a.type) },
        { key: 'branch', label: 'สาขา', render: a => esc((S.get('branches', a.branchId) || {}).code || '–') },
        { key: 'from', label: 'จากเตียง', render: a => a.fromBedId ? esc(C.bedLabel(S.get('beds', a.fromBedId))) : '–' },
        { key: 'bed', label: 'เตียง', render: a => a.bedId ? esc(C.bedLabel(S.get('beds', a.bedId))) : '–' },
        { key: 'note', label: 'หมายเหตุ', render: a => esc(a.note || '') },
        { key: 'by', label: 'ผู้บันทึก', render: a => esc(a.createdBy || '') }
      ]
    }));
  }
  function timelineTab(el, p) {
    const S = E.store, F = E.fmt;
    const items = [];
    S.find('admissions', a => a.patientId === p.id).forEach(a => items.push({ at: a.date, t: F.labels.admissionType[a.type], d: a.note || '', tone: 'teal' }));
    S.find('patient_contracts', c => c.patientId === p.id).forEach(c => {
      items.push({ at: c.startDate, t: `สัญญา ${c.code} (${F.labels.businessLine[c.businessLine]})`, d: F.statusText('contractStatus', c.status), tone: 'info' });
      S.find('contract_history', h => h.contractId === c.id).forEach(h => items.push({ at: h.effectiveDate, t: `ปรับราคาสัญญา ${c.code}`, d: `${F.money(h.oldValue)} → ${F.money(h.newValue)} (${F.statusText('approvalStatus', h.status === 'applied' ? 'approved' : h.status)}) ${h.reason}`, tone: 'warn' }));
    });
    const health = E.auth.canViewHealth() && E.auth.can('care', 'view');
    if (health) {
      S.find('care_records', r => r.patientId === p.id && r.type !== 'meal' && r.type !== 'task').forEach(r => items.push({ at: r.date + 'T' + (r.time || ''), t: `${F.statusText('careRecordType', r.type)}: ${E.care.recTitle(r)}`, d: E.care.recDetail(r) + ' — ' + E.care.who(r), tone: ['incident', 'referral'].includes(r.type) ? 'danger' : 'purple' }));
      S.find('vitals', v => v.patientId === p.id && E.calc.vitalFlags(v).length).forEach(v => items.push({ at: v.at, t: 'สัญญาณชีพผิดปกติ', d: `BP ${v.sys || '–'}/${v.dia || '–'} · T ${v.temp || '–'} · P ${v.pulse || '–'} · SpO₂ ${v.spo2 || '–'}`, tone: 'danger' }));
      const ords = S.find('medications', o => o.patientId === p.id);
      ords.forEach(o => items.push({ at: o.startDate, t: `เริ่มใช้ยา ${o.name}`, d: `${o.dose} เวลา ${(o.times || []).join(', ')} (${F.statusText('medOrderStatus', o.status)})`, tone: 'info' }));
      const oid = new Set(ords.map(o => o.id));
      S.find('med_admins', a => oid.has(a.orderId) && a.status !== 'given').forEach(a => items.push({ at: a.date + 'T' + a.time, t: `${F.statusText('medAdminStatus', a.status)}: ${(S.get('medications', a.orderId) || {}).name}`, d: a.reason || '', tone: 'warn' }));
    }
    S.find('homecare_visits', v => v.patientId === p.id && ['completed', 'no_show', 'cancelled_center'].includes(v.status)).forEach(v => items.push({ at: v.date + 'T' + v.start, t: `งาน Home Care ${v.code} — ${F.statusText('visitStatus', v.status)}`, d: `${v.start}–${v.end} · ${(v.staffIds || []).map(id => F.personName(S.get('staff', id))).join(', ')}`, tone: 'teal' }));
    items.sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const shown = items.slice(0, 150);
    el.appendChild(E.ui.h(`<div class="card"><div class="alert-list">${shown.length ? shown.map(i => `<div class="alert-item"><span class="badge tone-${i.tone}" style="min-width:92px;text-align:center">${F.date(String(i.at).slice(0, 10))}${String(i.at).length > 10 && String(i.at).slice(11, 16) ? '<br>' + String(i.at).slice(11, 16) : ''}</span><div><b>${esc(i.t)}</b><div class="small muted">${esc(i.d)}</div></div></div>`).join('') : '<div class="empty">ยังไม่มีประวัติ</div>'}</div>
      <div class="card-pad small muted">รวมการเข้าพัก สัญญา การดูแล (ยกเว้นบันทึกตามแผนและมื้ออาหารประจำ) ค่าสัญญาณชีพผิดปกติ การให้ยาที่ไม่สำเร็จ และงาน Home Care${items.length > 150 ? ` — แสดง 150 จาก ${items.length} รายการล่าสุด` : ''} · เหตุฉุกเฉินและใบแจ้งหนี้ดูได้ที่เมนูเหตุฉุกเฉินและรายรับ</div></div>`));
  }
  /* แท็บการดูแลและยา: สัญญาณชีพล่าสุด, ยาที่ใช้อยู่, บันทึกล่าสุด */
  function careTab(el, p) {
    const S = E.store, F = E.fmt, C = E.calc, U = E.ui, A = E.auth;
    const edit = A.can('care', 'edit');
    const v = C.latestVital(p.id);
    const ords = S.find('medications', o => o.patientId === p.id && o.status === 'active');
    const cg = C.caregiverNow(p.id);
    const acts = U.h('<div class="row" style="margin-bottom:12px"></div>');
    if (edit) {
      [['+ บันทึกการดูแล', () => E.care.recordForm({ patientId: p.id })], ['+ สัญญาณชีพ', () => E.care.vitalsForm({ patientId: p.id })], ['เหตุการณ์ผิดปกติ', () => E.care.recordForm({ patientId: p.id, type: 'incident' })]]
        .forEach(([l, fn]) => { const b = U.h(`<button class="btn">${l}</button>`); b.addEventListener('click', fn); acts.appendChild(b); });
    }
    if (E.emergency && E.auth.can('emergency', 'edit') && p.status !== 'discharged') { const eb = U.h('<button class="btn danger">⚠ เหตุฉุกเฉิน</button>'); eb.addEventListener('click', () => E.emergency.form(null, { branchId: p.branchId, patientId: p.id })); acts.appendChild(eb); }
    const tb = U.h('<button class="btn ghost">กราฟแนวโน้มสัญญาณชีพ</button>'); tb.addEventListener('click', () => E.care.trend(p.id)); acts.appendChild(tb);
    el.appendChild(acts);
    const ems = E.store.find('emergencies', x => x.patientId === p.id).sort((a, b) => b.at.localeCompare(a.at));
    if (ems.length) el.appendChild(U.h(`<div class="card" style="margin-bottom:12px"><h3>เหตุฉุกเฉิน (${ems.length})</h3>${ems.slice(0, 5).map(x => `<div class="small"><a href="#/emergency/list">${E.fmt.esc(x.code)}</a> ${E.fmt.dateTime(x.at)} · ${E.fmt.esc(x.type)} · ${E.fmt.statusBadge('emergencyStatus', x.status)}${x.hospitalId ? ' → ' + E.fmt.esc((E.store.get('hospitals', x.hospitalId) || {}).name || '') : ''}</div>`).join('')}</div>`));
    const flags = v ? C.vitalFlags(v) : [];
    el.appendChild(U.h(`<div class="grid grid-2" style="margin-bottom:12px">
      <div class="card card-pad"><h3>สัญญาณชีพล่าสุด</h3>${v ? `<dl class="kv" style="margin-top:8px"><dt>เมื่อ</dt><dd>${F.dateTime(v.at)} · ${esc(E.care.who(v))}</dd>
        <dt>ความดัน</dt><dd>${v.sys != null ? `${v.sys}/${v.dia}` : '–'} mmHg</dd><dt>อุณหภูมิ</dt><dd>${v.temp != null ? v.temp : '–'} °C</dd><dt>ชีพจร</dt><dd>${v.pulse != null ? v.pulse : '–'}</dd><dt>SpO₂</dt><dd>${v.spo2 != null ? v.spo2 + '%' : '–'}</dd>
        <dt>ประเมิน</dt><dd>${flags.length ? F.badge('ผิดปกติ: ' + flags.join(', '), 'danger') : F.badge('ปกติ', 'success')}</dd></dl>` : '<p class="muted">ยังไม่มีข้อมูล</p>'}</div>
      <div class="card card-pad"><h3>ผู้ดูแลกะนี้</h3><p>${cg ? `<b>${esc(F.personName(cg))}</b> <span class="muted">(${esc(cg.position)})</span>` : '<span class="muted">ยังไม่ได้มอบหมาย</span>'}</p>
        <h3 style="margin-top:10px">ยาที่ใช้อยู่ (${ords.length})</h3>${ords.length ? `<ul style="margin:6px 0 0;padding-left:18px">${ords.map(o => `<li><b>${esc(o.name)}</b> ${esc(o.dose)} · ${esc((o.times || []).join(', '))}${C.allergyHit(p, o.name) ? ' ' + F.badge('ตรงกับยาที่แพ้', 'danger') : ''}</li>`).join('')}</ul>` : '<p class="muted">–</p>'}
        <a class="small" href="#/meds/orders">จัดการคำสั่งใช้ยา ›</a></div></div>`));
    el.appendChild(U.table({
      columns: [
        { key: 'at', label: 'วันเวลา', render: r => F.date(r.date) + ' ' + esc(r.time || ''), sort: r => r.date + (r.time || '') },
        { key: 'type', label: 'ประเภท', render: r => F.statusBadge('careRecordType', r.type), csv: r => F.statusText('careRecordType', r.type) },
        { key: 'title', label: 'รายการ', render: r => esc(E.care.recTitle(r)), csv: r => E.care.recTitle(r) },
        { key: 'detail', label: 'รายละเอียด', render: r => esc(E.care.recDetail(r)), csv: r => E.care.recDetail(r) },
        { key: 'by', label: 'ผู้บันทึก', render: r => esc(E.care.who(r)), csv: r => E.care.who(r) }
      ],
      rows: () => S.find('care_records', r => r.patientId === p.id),
      filters: [{ key: 'type', label: 'ประเภท', options: F.options(F.labels.careRecordType) }],
      defaultSort: 'at', defaultDir: 'desc', pageSize: 10, exportName: 'บันทึกการดูแล_' + p.code
    }));
    S.audit('view_health', 'patients', p.id, `เปิดดูข้อมูลการดูแลและยา ${F.personName(p)}`);
  }

  function auditTab(el, p) {
    const S = E.store, F = E.fmt;
    const ids = new Set([p.id, ...S.find('patient_contracts', c => c.patientId === p.id).map(c => c.id), ...S.find('admissions', a => a.patientId === p.id).map(a => a.id)]);
    const label = k => ({ firstName: 'ชื่อ', lastName: 'นามสกุล', status: 'สถานะ', bedId: 'เตียง', branchId: 'สาขา', careLevel: 'ระดับการช่วยเหลือ', agreedPrice: 'ราคาตกลง', nationalId: 'เลขบัตรประชาชน' }[k] || k);
    const val = (k, v) => k === 'nationalId' && !E.auth.canSeeFullId() ? F.maskId(v) : (v && typeof v === 'object' ? JSON.stringify(v) : String(v == null ? '–' : v));
    el.appendChild(E.ui.table({
      rows: () => S.all('audit_log').filter(a => ids.has(a.recordId)), defaultSort: 'at', defaultDir: 'desc', exportName: 'ประวัติการแก้ไข_' + p.code, pageSize: 10,
      columns: [
        { key: 'at', label: 'วันเวลา', render: a => F.dateTime(a.at), sort: a => a.at },
        { key: 'userName', label: 'ผู้ทำรายการ' },
        { key: 'action', label: 'การกระทำ' },
        { key: 'summary', label: 'รายละเอียด', render: a => esc(a.summary) + (a.changes ? `<div class="small muted">${Object.entries(a.changes).slice(0, 6).map(([k, v]) => `${esc(label(k))}: ${esc(val(k, v[0]))} → ${esc(val(k, v[1]))}`).join('<br>')}</div>` : '') }
      ]
    }));
  }

  E.patients = { openEdit };
  E.app.register({ key: 'patients', phase: 1, render: (el, params) => {
    if (params[1]) { state.tab = params[1]; params.length = 1; history.replaceState(null, '', '#/patients/' + params[0]); }   // ลิงก์ #/patients/<id>/<tab>
    return params[0] ? detail(el, params[0]) : list(el);
  } });
})(window.ECEMS);
