/* เมนู 6 — ห้องพักและเตียง: ผังเตียง Visual, ห้อง, อาคาร/ชั้น, เตียง + ชุดคำสั่งเตียงที่ใช้ร่วมกับหน้าผู้สูงอายุ */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const state = { branchId: null, buildingId: '', tab: 'map', bedFilter: '' };

  /* ---------- ชุดคำสั่งเตียง (ใช้ร่วมกันหลายหน้า) ---------- */
  const BA = {};
  const run = (fn, okMsg) => { try { const r = fn(); E.ui.toast(okMsg); E.app.route(); return r; } catch (e) { E.ui.alertBox(e.message, 'ทำรายการไม่สำเร็จ'); return null; } };
  const ptLabel = p => `${E.fmt.personName(p)} (${p.code}) — ${E.fmt.statusText('patientStatus', p.status) || E.fmt.labels.customerType[p.customerType]}`;
  const contractNote = p => {
    const cs = E.calc.contractsOf(p.id).filter(c => c.businessLine === 'residential' && ['active', 'pending', 'draft'].includes(c.status));
    if (cs.some(c => c.status === 'active')) return '';
    if (cs.length) return `<div class="alert info" style="margin-top:10px">สัญญาของผู้สูงอายุคนนี้อยู่ในสถานะ "${esc(E.fmt.statusText('contractStatus', cs[0].status))}" — ยังเรียกเก็บเงินไม่ได้จนกว่าสัญญาจะมีผล</div>`;
    return `<div class="alert warn" style="margin-top:10px">ยังไม่มีสัญญาค่าบริการ ควรทำสัญญา (ล็อกราคาตกลง) ก่อนรับเข้าพัก — ทำได้ที่หน้าผู้สูงอายุ › แท็บสัญญาและค่าบริการ</div>`;
  };
  function pickPatient(title, candidates, opts) {
    const U = E.ui, F = E.fmt;
    if (!candidates.length) return U.alertBox(opts.emptyText || 'ไม่มีผู้สูงอายุที่เลือกได้', title);
    const fields = [
      { key: 'patientId', label: 'ผู้สูงอายุ', type: 'select', required: true, options: candidates.map(p => ({ value: p.id, label: ptLabel(p) })), rebuild: true },
      { key: 'date', label: opts.dateLabel || 'วันที่', type: 'date', required: true },
      { key: 'info', label: '', type: 'display', full: true, display: v => { const p = E.store.get('patients', v.patientId); return p && opts.showContract ? contractNote(p) : ''; } }
    ];
    const form = U.form(fields, { patientId: opts.patientId || (candidates.length === 1 ? candidates[0].id : ''), date: F.today() });
    U.modal({ title, body: form, footer: [{ label: 'ยกเลิก', onClick: m => m.close() }, { label: opts.okLabel || 'ยืนยัน', cls: 'primary', onClick: m => {
      const v = U.readForm(form);
      const errs = U.validate(fields, v);
      if (opts.maxToday && v.date > F.today()) errs.date = 'วันที่ต้องไม่เกินวันนี้';
      if (!U.showErrors(form, errs)) return;
      if (run(() => opts.onOk(v), opts.doneText) !== null) m.close();
    } }] });
  }
  BA.admit = (bed, patientId) => {
    const S = E.store;
    const cands = S.all('patients').filter(p => E.auth.inScope(p.branchId) && E.auth.allowedBranches().some(b => b.id === p.branchId) &&
      (p.status === 'waiting' || p.status === 'discharged' || (p.customerType === 'homecare' && !p.status) || (p.status === 'reserved' && p.bedId === bed.id)))
      .sort((a, b) => (a.branchId === bed.branchId ? 0 : 2) + (a.status === 'discharged' ? 1 : 0) - (b.branchId === bed.branchId ? 0 : 2) - (b.status === 'discharged' ? 1 : 0));
    pickPatient(`รับผู้สูงอายุเข้าเตียง ${E.calc.bedLabel(bed)}`, cands, {
      patientId: patientId || bed.patientId, dateLabel: 'วันที่เข้าพัก', okLabel: 'รับเข้าพัก', showContract: true, maxToday: true,
      emptyText: 'ไม่มีผู้สูงอายุที่รอเข้าพัก — เพิ่มผู้สูงอายุใหม่ที่เมนู "ข้อมูลผู้สูงอายุ" ก่อน',
      onOk: v => E.svc.admit(v.patientId, bed.id, v.date), doneText: 'รับเข้าพักแล้ว'
    });
  };
  BA.reserve = bed => {
    const cands = E.store.all('patients').filter(p => E.auth.allowedBranches().some(b => b.id === p.branchId) && (p.status === 'waiting' || p.status === 'discharged' || (p.customerType === 'homecare' && !p.status)))
      .sort((a, b) => (a.branchId === bed.branchId ? 0 : 2) + (a.status === 'discharged' ? 1 : 0) - (b.branchId === bed.branchId ? 0 : 2) - (b.status === 'discharged' ? 1 : 0));
    pickPatient(`จองเตียง ${E.calc.bedLabel(bed)}`, cands, { dateLabel: 'วันที่จอง', okLabel: 'จองเตียง', showContract: true, emptyText: 'ไม่มีผู้สูงอายุที่รอเข้าพัก', onOk: v => E.svc.reserve(v.patientId, bed.id, v.date), doneText: 'จองเตียงแล้ว' });
  };
  BA.availableBeds = (exceptPatientId) => E.calc.beds(null).filter(b => E.auth.allowedBranches().some(x => x.id === b.branchId && x.status === 'active') &&
    (b.status === 'available' || (b.status === 'reserved' && b.patientId === exceptPatientId)));
  BA.bedOptionLabel = b => { const L = E.calc.bedLocation(b); return `${L.branch.code} · ${L.building ? L.building.name : ''} ${L.floor ? L.floor.name : ''} · ${L.room.name} (${L.room.type}) · เตียง ${b.bedNo} · ${E.fmt.money(b.price)}`; };
  BA.move = patientId => {
    const U = E.ui, p = E.store.get('patients', patientId);
    const beds = BA.availableBeds(p.id).filter(b => b.id !== p.bedId);
    if (!beds.length) return U.alertBox('ไม่มีเตียงว่างให้ย้าย');
    const fields = [
      { key: 'bedId', label: 'ย้ายไปเตียง', type: 'select', required: true, full: true, options: beds.map(b => ({ value: b.id, label: BA.bedOptionLabel(b) })), help: 'ถ้าเลือกเตียงต่างสาขา จะเป็นการย้ายสาขา (สัญญาที่มีผลจะย้ายตาม)' },
      { key: 'note', label: 'เหตุผล/หมายเหตุ', type: 'textarea', required: true }
    ];
    const form = U.form(fields, {});
    U.modal({ title: `ย้ายห้อง/เตียง — ${E.fmt.personName(p)}`, body: form, footer: [{ label: 'ยกเลิก', onClick: m => m.close() }, { label: 'ย้าย', cls: 'primary', onClick: m => {
      const v = U.readForm(form);
      if (!U.showErrors(form, U.validate(fields, v))) return;
      if (run(() => E.svc.move(p.id, v.bedId, v.note), 'ย้ายเตียงแล้ว') !== null) m.close();
    } }] });
  };
  BA.discharge = patientId => {
    const U = E.ui, F = E.fmt, p = E.store.get('patients', patientId);
    const fields = [
      { key: 'date', label: 'วันที่จำหน่ายออก', type: 'date', required: true },
      { key: 'note', label: 'เหตุผล', type: 'textarea', required: true },
      { key: 'x', type: 'display', label: '', full: true, display: () => '<div class="alert warn">เตียงจะว่างทันที และสัญญาค่าบริการในศูนย์ที่มีผลจะสิ้นสุด ณ วันที่จำหน่าย (คืน/หักเงินมัดจำได้ที่ เมนูรายรับ › เงินมัดจำ และหน้ารับชำระ)</div>' }
    ];
    const form = U.form(fields, { date: F.today() });
    U.modal({ title: `จำหน่ายออก — ${F.personName(p)}`, body: form, footer: [{ label: 'ยกเลิก', onClick: m => m.close() }, { label: 'ยืนยันจำหน่ายออก', cls: 'solid-danger', onClick: m => {
      const v = U.readForm(form);
      const errs = U.validate(fields, v);
      if (v.date > F.today()) errs.date = 'วันที่ต้องไม่เกินวันนี้';
      if (!U.showErrors(form, errs)) return;
      if (run(() => E.svc.discharge(p.id, v.date, v.note), 'จำหน่ายออกแล้ว') !== null) m.close();
    } }] });
  };
  BA.homeLeave = async patientId => {
    const note = await E.ui.promptText('กลับบ้านชั่วคราว', 'เหตุผล/กำหนดกลับ');
    if (note != null) run(() => E.svc.homeLeave(patientId, note), 'บันทึกกลับบ้านชั่วคราวแล้ว (ยังคงเตียงไว้)');
  };
  BA.returnLeave = async patientId => {
    if (await E.ui.confirm('บันทึกว่าผู้สูงอายุกลับเข้าพักแล้ว?')) run(() => E.svc.returnFromLeave(patientId), 'กลับเข้าพักแล้ว');
  };
  BA.cancelReserve = async patientId => {
    const note = await E.ui.promptText('ยกเลิกการจองเตียง', 'เหตุผล', { danger: true, okLabel: 'ยกเลิกการจอง' });
    if (note != null) run(() => E.svc.cancelReserve(patientId, note), 'ยกเลิกการจองแล้ว');
  };
  BA.setStatus = async (bed, status) => {
    if (status === 'available') { if (await E.ui.confirm(`เปิดให้บริการเตียง ${E.calc.bedLabel(bed)}?`)) run(() => E.svc.setBedStatus(bed.id, 'available', ''), 'เตียงพร้อมให้บริการ'); return; }
    const note = await E.ui.promptText(`ตั้งสถานะ "${E.fmt.statusText('bedStatus', status)}"`, 'เหตุผล');
    if (note != null) run(() => E.svc.setBedStatus(bed.id, status, note), 'เปลี่ยนสถานะเตียงแล้ว');
  };
  BA.open = bedId => {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth;
    const bed = S.get('beds', bedId);
    if (!bed) return;
    const L = E.calc.bedLocation(bed);
    const p = bed.patientId ? S.get('patients', bed.patientId) : null;
    const edit = A.can('rooms', 'edit');
    const body = U.h(`<div><dl class="kv">
      <dt>ตำแหน่ง</dt><dd>${esc(L.branch.name)} › ${esc(L.building ? L.building.name : '')} › ${esc(L.floor ? L.floor.name : '')} › ${esc(L.room.name)} › เตียง ${esc(bed.bedNo)}</dd>
      <dt>รหัสเตียง</dt><dd>${esc(bed.code)} · ${esc(bed.bedType)} · ${esc(L.room.type)}</dd>
      <dt>ราคาเตียง/เดือน</dt><dd>${F.money(bed.price)} บาท</dd>
      <dt>สถานะ</dt><dd>${F.statusBadge('bedStatus', bed.status)} ${p && p.status === 'home_leave' ? F.statusBadge('patientStatus', 'home_leave') : ''} ${bed.statusNote ? `<span class="small muted">${esc(bed.statusNote)}</span>` : ''}</dd>
      ${p ? `<dt>ผู้สูงอายุ</dt><dd><a href="#/patients/${p.id}">${esc(F.fullName(p))}</a> (${esc(p.code)}) · อายุ ${F.age(p.birthDate)} ปี · ${esc(p.careLevel || '')}</dd>
      <dt>${p.status === 'reserved' ? 'จองเมื่อ' : 'เข้าพักตั้งแต่'}</dt><dd>${F.date(p.status === 'reserved' ? (S.all('admissions').filter(a => a.patientId === p.id && a.type === 'reserve').slice(-1)[0] || {}).date : p.admitDate)}</dd>` : ''}
      </dl></div>`);
    const btns = [];
    const add = (label, cls, fn) => btns.push({ label, cls, onClick: m => { m.close(); fn(); } });
    if (edit) {
      if (bed.status === 'available') { add('ปิดปรับปรุง', 'ghost', () => BA.setStatus(bed, 'maintenance')); add('ไม่พร้อมใช้งาน', 'ghost', () => BA.setStatus(bed, 'unavailable')); add('จองเตียง', '', () => BA.reserve(bed)); add('รับเข้าพัก', 'primary', () => BA.admit(bed)); }
      if (bed.status === 'reserved' && p) { add('ยกเลิกการจอง', 'danger', () => BA.cancelReserve(p.id)); add('รับเข้าพัก', 'primary', () => BA.admit(bed, p.id)); }
      if (bed.status === 'occupied' && p) {
        add('จำหน่ายออก', 'danger', () => BA.discharge(p.id));
        if (p.status === 'admitted') add('กลับบ้านชั่วคราว', 'ghost', () => BA.homeLeave(p.id)); else add('กลับเข้าพัก', '', () => BA.returnLeave(p.id));
        add('ย้ายห้อง/เตียง', '', () => BA.move(p.id));
      }
      if (['maintenance', 'unavailable'].includes(bed.status)) add('เปิดให้บริการ', 'primary', () => BA.setStatus(bed, 'available'));
    }
    if (p) add('ดูข้อมูลผู้สูงอายุ', '', () => E.app.go('#/patients/' + p.id));
    btns.unshift({ label: 'ปิด', onClick: m => m.close() });
    U.modal({ title: `เตียง ${E.calc.bedLabel(bed)}`, body, footer: btns, size: 'lg' });
  };
  E.beds = BA;
  E.bedMap2D = (el, br) => bedMap(el, br);   // ใช้เป็นผังสำรองของผัง 3D เมื่อเครื่องไม่รองรับ WebGL

  /* ---------- หน้าเมนู ---------- */
  function currentBranch() {
    const branches = E.auth.scopedBranches();
    if (!branches.length) return null;
    if (!branches.some(b => b.id === state.branchId)) state.branchId = (branches.find(b => b.status === 'active') || branches[0]).id;
    return E.store.get('branches', state.branchId);
  }

  function render(el) {
    const U = E.ui, F = E.fmt;
    const br = currentBranch();
    if (!br) { el.appendChild(U.empty('ยังไม่มีสาขา')); return; }
    const branches = E.auth.scopedBranches();
    const head = U.h(`<div class="page-head"><div><h2>ห้องพักและเตียง</h2><div class="sub">โครงสร้าง ศูนย์ › อาคาร › ชั้น › ห้อง › เตียง</div></div><div class="spacer"></div>
      <div class="row">${branches.length > 1 ? `<label class="small muted">สาขา</label><select id="rb" style="width:auto">${branches.map(b => `<option value="${b.id}" ${b.id === br.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>` : `<b>${esc(br.name)}</b>`}</div></div>`);
    el.appendChild(head);
    const sel = head.querySelector('#rb');
    if (sel) sel.addEventListener('change', () => { state.branchId = sel.value; state.buildingId = ''; state.bedFilter = ''; E.app.route(); });
    const st = E.calc.bedStats([br.id]);
    el.appendChild(U.h(bedSummary(st)));
    el.appendChild(U.tabs([
      { key: 'map', label: 'ผังเตียง', render: b => bedMap(b, br) },
      { key: 'rooms', label: 'ห้อง', render: b => roomsTab(b, br) },
      { key: 'beds', label: 'รายการเตียง', render: b => bedsTab(b, br) },
      { key: 'struct', label: 'อาคารและชั้น', render: b => structTab(b, br) }
    ], state.tab, k => { state.tab = k; }));
  }

  /* สรุปเตียงของสาขา: วงแหวนอัตราการใช้เตียง + ตัวเลขแต่ละสถานะ + แถบสัดส่วน */
  function bedSummary(st) {
    const F = E.fmt, pct = Math.max(0, Math.min(100, Number(st.occupancyPct) || 0)), R = 34, len = 2 * Math.PI * R;
    const closed = st.maintenance + st.unavailable;
    const parts = [['occupied', st.occupied], ['reserved', st.reserved], ['available', st.available], ['maintenance', closed]].filter(x => x[1] > 0);
    const item = (cls, label, n, hint) => `<div class="bs-item ${cls}"><div class="l"><i></i>${label}</div><div class="v">${F.int(n)}</div><div class="h">${hint}</div></div>`;
    return `<div class="card bed-sum">
      <div class="bs-ring"><svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="${R}"/>${pct ? `<circle class="on" cx="42" cy="42" r="${R}" stroke-dasharray="${(len * pct / 100).toFixed(1)} ${len.toFixed(1)}" transform="rotate(-90 42 42)"/>` : ''}</svg>
        <div><div class="l">อัตราการใช้เตียง</div><div class="v">${F.pct(st.occupancyPct)}</div><div class="h">ใช้งาน ${F.int(st.occupied)} จาก ${F.int(st.serviceable)} เตียงที่พร้อมให้บริการ</div></div></div>
      <div class="bs-main"><div class="bs-items">
        ${item('available', 'ว่าง', st.available, 'พร้อมรับผู้สูงอายุ')}
        ${item('occupied', 'มีผู้ใช้งาน', st.occupied, 'รวมผู้ที่กลับบ้านชั่วคราว')}
        ${item('reserved', 'จองแล้ว', st.reserved, 'รอวันเข้าพัก')}
        ${item('maintenance', 'ปิด / ไม่พร้อม', closed, `ปิดปรับปรุง ${st.maintenance} · ไม่พร้อม ${st.unavailable}`)}</div>
        <div class="bs-bar" role="img" aria-label="สัดส่วนสถานะเตียงทั้งหมด ${st.total} เตียง">${parts.map(([k, n]) => `<span class="${k}" style="flex:${n}"></span>`).join('')}</div>
        <div class="h">เตียงทั้งหมด ${F.int(st.total)} เตียง</div></div></div>`;
  }

  function bedMap(el, br) {
    const S = E.store, F = E.fmt, U = E.ui;
    const buildings = S.find('buildings', b => b.branchId === br.id && b.isActive !== false);
    if (!buildings.length) { el.appendChild(U.empty('สาขานี้ยังไม่มีอาคาร', E.auth.can('rooms', 'edit') ? 'ไปสร้างอาคารและชั้น' : null, () => { state.tab = 'struct'; E.app.route(); })); return; }
    if (state.buildingId && !buildings.some(b => b.id === state.buildingId)) state.buildingId = '';
    const showHealth = E.auth.canViewHealth();
    const byNo = (a, b) => String(a.bedNo).localeCompare(String(b.bedNo), 'th', { numeric: true });
    const floors = [];
    buildings.filter(b => !state.buildingId || b.id === state.buildingId).forEach(bd =>
      S.find('floors', f => f.buildingId === bd.id && f.isActive !== false).sort((a, b) => a.level - b.level).forEach(fl => {
        const rooms = S.find('rooms', r => r.floorId === fl.id && r.isActive !== false).sort((a, b) => a.name.localeCompare(b.name, 'th', { numeric: true }))
          .map(rm => ({ rm, beds: S.find('beds', x => x.roomId === rm.id && x.isActive !== false).sort(byNo).map(bed => {
            const p = bed.patientId ? S.get('patients', bed.patientId) : null;
            return { bed, p, leave: !!(p && p.status === 'home_leave') };
          }) }));
        floors.push({ bd, fl, rooms });
      }));
    const all = floors.flatMap(f => f.rooms.flatMap(r => r.beds));
    const is = (x, k) => !k || (k === 'leave' ? x.leave : x.bed.status === k);
    const count = (list, k) => list.filter(x => is(x, k)).length;
    if (state.bedFilter && !count(all, state.bedFilter)) state.bedFilter = '';
    // ป้ายสถานะ = คำอธิบายสี + ตัวกรองในที่เดียว (สถานะที่ไม่มีเตียงอยู่จะไม่แสดง ยกเว้น 3 สถานะหลัก)
    const chips = [['', 'ทั้งหมด'], ['available', 'ว่าง'], ['occupied', 'มีผู้ใช้งาน'], ['reserved', 'จองแล้ว'], ['leave', 'กลับบ้านชั่วคราว'], ['maintenance', 'ปิดปรับปรุง'], ['unavailable', 'ไม่พร้อมใช้งาน']]
      .map(([k, l]) => [k, l, count(all, k)]).filter(([k, , n]) => n || ['', 'available', 'occupied', 'reserved'].includes(k));
    const top = U.h(`<div class="bed-tools"><div class="bed-chips" role="group" aria-label="กรองตามสถานะเตียง">${chips.map(([k, l, n]) =>
      `<button type="button" class="bed-chip ${k || 'all'}" data-k="${k}" aria-pressed="${k === state.bedFilter}" ${n ? '' : 'disabled'}>${k ? '<i></i>' : ''}${l}<b>${n}</b></button>`).join('')}</div>
      <div class="spacer"></div>
      ${buildings.length > 1 ? `<select id="bf" aria-label="อาคาร"><option value="">ทุกอาคาร</option>${buildings.map(b => `<option value="${b.id}" ${b.id === state.buildingId ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>` : ''}
      <label class="bed-search">${E.icon('search')}<input type="search" id="bq" placeholder="ค้นหาชื่อผู้สูงอายุหรือห้อง" aria-label="ค้นหาชื่อผู้สูงอายุหรือห้อง"></label></div>`);
    el.appendChild(top);
    const bf = top.querySelector('#bf');
    if (bf) bf.addEventListener('change', e => { state.buildingId = e.target.value; E.app.route(); });
    const wrap = U.h('<div class="bed-map"></div>');
    el.appendChild(wrap);
    const none = U.empty('ไม่พบเตียงที่ตรงกับตัวกรอง');
    none.style.display = 'none';
    el.appendChild(none);

    const LV = { 'ช่วยเหลือตัวเองได้': 'lv1', 'ช่วยเหลือบางส่วน': 'lv2', 'ติดเตียง': 'lv3' };
    const tile = ({ bed, p, leave }) => {
      const stText = F.statusText('bedStatus', bed.status), name = p ? F.personName(p) : '';
      let main = name || stText, sub = '';
      if (bed.status === 'occupied') sub = leave ? 'กลับบ้านชั่วคราว' : showHealth && p && p.careLevel ? `<i class="${LV[p.careLevel] || ''}"></i>${esc(p.careLevel)}` : 'เข้าพัก';
      else if (bed.status === 'reserved') sub = p ? 'จองแล้ว' : '';
      else if (bed.status === 'available') sub = Number(bed.price) ? `${F.int(bed.price)} บาท/เดือน` : 'พร้อมรับผู้สูงอายุ';
      else sub = esc(bed.statusNote || '');
      const b = U.h(`<div class="bed st-${bed.status} ${leave ? 'home-leave' : ''}" role="button" tabindex="0" title="${esc(E.calc.bedLabel(bed) + (name ? ' · ' + name : ' · ' + stText))}" aria-label="${esc(`เตียง ${bed.bedNo} ${stText} ${name}`)}" data-q="${esc(name.toLowerCase())}">
        <span class="no">${esc(bed.bedNo)}</span><span class="tx"><span class="nm">${esc(main)}</span>${sub ? `<span class="sb">${sub}</span>` : ''}</span></div>`);
      b.addEventListener('click', () => BA.open(bed.id));
      b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); BA.open(bed.id); } });
      return b;
    };
    const cards = [], blocks = [];
    floors.forEach(({ bd, fl, rooms }) => {
      const beds = rooms.flatMap(r => r.beds), used = count(beds, 'occupied'), free = count(beds, 'available');
      const block = U.h(`<section class="card floor-block"><div class="fl-head"><h3>${esc(bd.name)} · ${esc(fl.name)}</h3><span class="muted">${rooms.length} ห้อง · ${beds.length} เตียง</span><div class="spacer"></div>
        ${beds.length ? `<span class="fl-use"><span class="bar"><span style="width:${(used / beds.length * 100).toFixed(1)}%"></span></span>ใช้งาน ${used}/${beds.length}</span>${free ? `<span class="free-tag">ว่าง ${free} เตียง</span>` : '<span class="full-tag">ไม่มีเตียงว่าง</span>'}` : ''}</div><div class="rooms-grid"></div></section>`);
      const grid = block.querySelector('.rooms-grid');
      if (!rooms.length) grid.appendChild(U.h('<div class="small muted">ยังไม่มีห้องในชั้นนี้</div>'));
      const mine = rooms.map(({ rm, beds: bs }) => {
        const n = count(bs, 'available');
        const card = U.h(`<div class="room-card"><div class="rh"><b>${esc(rm.name)}</b><span class="muted">${esc(rm.type)}</span>${n ? `<span class="free-tag">ว่าง ${n}</span>` : ''}</div><div class="beds"></div></div>`);
        const bwrap = card.querySelector('.beds');
        if (!bs.length) bwrap.appendChild(U.h('<div class="small muted">ยังไม่มีเตียง</div>'));
        const tiles = bs.map(x => { const t = tile(x); bwrap.appendChild(t); return { t, x }; });
        grid.appendChild(card);
        // ห้อง 1–2 เตียงกว้าง 1 ช่อง, 3–4 เตียงกว้าง 2 ช่อง → ทุกห้องสูงเท่ากันโดยไม่เหลือที่ว่างในการ์ด
        const c = { card, bwrap, tiles, q: rm.name.toLowerCase(), units: Math.max(1, Math.min(3, Math.ceil(bs.length / 2))), show: true };
        cards.push(c);
        return c;
      });
      wrap.appendChild(block);
      blocks.push({ block, grid, cards: mine });
    });

    // เลือกจำนวนคอลัมน์ของแต่ละชั้นให้แถวสุดท้ายเหลือที่ว่างน้อยที่สุด
    const GAP = 12, MIN = 196;
    const layout = () => blocks.forEach(({ grid, cards: cs }) => {
      const w = grid.clientWidth, vis = cs.filter(c => c.show);
      if (!w || !vis.length) return;
      const max = Math.max(1, Math.floor((w + GAP) / (MIN + GAP)));
      let cols = max, best = Infinity;
      for (let n = max; n >= Math.max(1, Math.ceil(max * 0.6)); n--) {
        const units = vis.reduce((s, c) => s + Math.min(c.units, n), 0), waste = (n - units % n) % n;
        if (waste < best) { best = waste; cols = n; }
      }
      grid.style.gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`;
      vis.forEach(c => { const u = Math.min(c.units, cols); c.card.style.gridColumn = `span ${u}`; c.bwrap.style.gridTemplateColumns = `repeat(${u},minmax(0,1fr))`; });
    });
    const apply = () => {
      const q = top.querySelector('#bq').value.trim().toLowerCase(), k = state.bedFilter;
      cards.forEach(c => {
        const roomHit = !q || c.q.includes(q);
        let any = false;
        c.tiles.forEach(({ t, x }) => {
          const nameHit = !!q && t.dataset.q.includes(q), ok = is(x, k) && (roomHit || nameHit);
          any = any || ok;
          t.classList.toggle('dim', !ok);
          t.classList.toggle('hit', nameHit && ok);
        });
        c.show = any || (!k && roomHit);
        c.card.style.display = c.show ? '' : 'none';
      });
      blocks.forEach(b => { b.block.style.display = b.cards.some(c => c.show) || (!q && !k) ? '' : 'none'; });
      none.style.display = (q || k) && !cards.some(c => c.show) ? '' : 'none';
      layout();
    };
    top.querySelectorAll('.bed-chip').forEach(btn => btn.addEventListener('click', () => {
      state.bedFilter = state.bedFilter === btn.dataset.k ? '' : btn.dataset.k;
      top.querySelectorAll('.bed-chip').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.k === state.bedFilter)));
      apply();
    }));
    top.querySelector('#bq').addEventListener('input', apply);
    apply();
    if (window.ResizeObserver) { let lw = 0; new ResizeObserver(() => { const w = wrap.clientWidth; if (w && w !== lw) { lw = w; requestAnimationFrame(layout); } }).observe(wrap); }
    else requestAnimationFrame(layout);
  }

  const nextBedNo = roomId => {
    const used = E.store.find('beds', b => b.roomId === roomId).map(b => String(b.bedNo));
    for (let i = 0; i < 52; i++) { const n = i < 26 ? String.fromCharCode(65 + i) : 'A' + (i - 25); if (!used.includes(n)) return n; }
    return String(used.length + 1);
  };

  function roomsTab(el, br) {
    const S = E.store, F = E.fmt, A = E.auth;
    const bdOpts = () => S.find('buildings', b => b.branchId === br.id && b.isActive !== false).map(b => ({ value: b.id, label: b.name }));
    const flOpts = v => S.find('floors', f => f.buildingId === v.buildingId && f.isActive !== false).sort((a, b) => a.level - b.level).map(f => ({ value: f.id, label: f.name }));
    E.crud.mount(el, {
      module: 'rooms', collection: 'rooms', title: 'ห้อง', singular: 'ห้อง', branchScoped: false,
      rows: () => S.find('rooms', r => r.branchId === br.id),
      canEdit: () => A.canEditBranch(br), canCreate: () => A.canEditBranch(br), canDelete: () => A.canEditBranch(br), canDeactivate: () => A.canEditBranch(br),
      statusField: 'isActive', inactiveValue: false, activeValue: true,
      beforeDeactivate: r => S.find('beds', b => b.roomId === r.id && ['occupied', 'reserved'].includes(b.status)).length ? 'ห้องนี้มีเตียงที่มีผู้ใช้งานหรือถูกจองอยู่' : null,
      defaults: () => ({ bedCount: 2, bedType: 'เตียงไฟฟ้า', price: 8000, type: 'ห้องคู่' }),
      fields: (v, isNew) => [
        { key: 'buildingId', label: 'อาคาร', type: 'select', required: true, options: bdOpts, rebuild: true },
        { key: 'floorId', label: 'ชั้น', type: 'select', required: true, options: flOpts },
        { key: 'code', label: 'รหัสห้อง', placeholder: 'เว้นว่างเพื่อสร้างอัตโนมัติ' },
        { key: 'name', label: 'ชื่อห้อง', required: true, placeholder: 'เช่น ห้อง 101' },
        { key: 'type', label: 'ประเภทห้อง', type: 'select', required: true, options: F.options(F.labels.roomTypes) },
        ...(isNew ? [
          { type: 'section', label: 'กำหนดเตียงในห้อง' },
          { key: 'bedCount', label: 'จำนวนเตียง', type: 'number', required: true, min: 0, max: 20, step: 1 },
          { key: 'bedType', label: 'ประเภทเตียง', type: 'select', required: true, options: F.options(F.labels.bedTypes) },
          { key: 'price', label: 'ราคาเตียง/เดือน (บาท)', type: 'money', required: true, min: 0 }
        ] : [{ key: 'x', type: 'display', label: 'เตียงในห้อง', display: () => `${S.find('beds', b => b.roomId === v.id).length} เตียง — เพิ่ม/แก้ไขที่แท็บ "รายการเตียง"` }]),
        { type: 'section', label: 'ตำแหน่งบนผังชั้น (สำหรับผัง 3D — เว้นว่างให้ระบบจัดวางอัตโนมัติ)' },
        { key: 'layoutX', label: 'ตำแหน่ง X (เมตร)', type: 'number' },
        { key: 'layoutY', label: 'ตำแหน่ง Y (เมตร)', type: 'number' },
        { key: 'width', label: 'กว้าง (เมตร)', type: 'number', min: 0 },
        { key: 'depth', label: 'ยาว (เมตร)', type: 'number', min: 0 },
        { key: 'rotation', label: 'องศาการหมุน', type: 'number', min: 0, max: 359 },
        { key: 'doorSide', label: 'ด้านที่เป็นประตู', type: 'select', options: [{ value: 'N', label: 'เหนือ' }, { value: 'S', label: 'ใต้' }, { value: 'E', label: 'ตะวันออก' }, { value: 'W', label: 'ตะวันตก' }] }
      ],
      validate: (v, rec) => {
        const e = {};
        if (S.all('rooms').some(r => r.id !== (rec && rec.id) && r.floorId === v.floorId && r.name.trim() === (v.name || '').trim())) e.name = 'ชื่อห้องซ้ำในชั้นเดียวกัน';
        if (v.bedCount != null && !Number.isInteger(v.bedCount)) e.bedCount = 'ต้องเป็นจำนวนเต็ม';
        return e;
      },
      beforeSave: (v, rec) => {
        v.branchId = br.id;
        if (rec) return v;
        state._newBeds = { n: v.bedCount || 0, bedType: v.bedType, price: v.price };
        delete v.bedCount; delete v.bedType; delete v.price;
        return v;
      },
      afterSave: (room, isNew) => {
        if (!isNew || !state._newBeds) return;
        for (let i = 0; i < state._newBeds.n; i++) S.insert('beds', { branchId: br.id, roomId: room.id, bedNo: nextBedNo(room.id), bedType: state._newBeds.bedType, price: state._newBeds.price, status: 'available', patientId: null }, { summary: `เพิ่มเตียงใน ${room.name}` });
        state._newBeds = null;
        E.app.route();
      },
      columns: [
        { key: 'code', label: 'รหัส' },
        { key: 'name', label: 'ห้อง' },
        { key: 'loc', label: 'อาคาร / ชั้น', render: r => esc(((S.get('buildings', r.buildingId) || {}).name || '') + ' / ' + ((S.get('floors', r.floorId) || {}).name || '')) },
        { key: 'type', label: 'ประเภท' },
        { key: 'beds', label: 'เตียง', align: 'right', render: r => S.find('beds', b => b.roomId === r.id && b.isActive !== false).length, sort: r => S.find('beds', b => b.roomId === r.id).length },
        { key: 'occ', label: 'ใช้งาน', align: 'right', render: r => S.find('beds', b => b.roomId === r.id && b.status === 'occupied').length },
        { key: 'isActive', label: 'สถานะ', render: r => r.isActive === false ? F.badge('ปิดใช้งาน', 'muted') : F.badge('ใช้งาน', 'success') }
      ],
      filters: [{ key: 'buildingId', label: 'อาคาร', options: () => bdOpts() }]
    });
  }

  function bedsTab(el, br) {
    const S = E.store, F = E.fmt, A = E.auth;
    const roomOpts = () => S.find('rooms', r => r.branchId === br.id && r.isActive !== false).map(r => ({ value: r.id, label: `${r.name} (${r.type}) — ${(S.get('floors', r.floorId) || {}).name || ''}` }));
    E.crud.mount(el, {
      module: 'rooms', collection: 'beds', title: 'รายการเตียง', singular: 'เตียง', branchScoped: false,
      subtitle: 'การรับเข้า/จอง/ย้าย/จำหน่ายออก ทำผ่านผังเตียงหรือหน้าผู้สูงอายุ เพื่อป้องกันการกำหนดเตียงซ้ำ',
      rows: () => S.find('beds', b => b.branchId === br.id),
      canEdit: () => A.canEditBranch(br), canCreate: () => A.canEditBranch(br), canDelete: b => A.canEditBranch(br) && !b.patientId, canDeactivate: () => A.canEditBranch(br),
      statusField: 'isActive', inactiveValue: false, activeValue: true,
      beforeDeactivate: b => ['occupied', 'reserved'].includes(b.status) ? 'เตียงนี้มีผู้ใช้งานหรือถูกจองอยู่' : null,
      defaults: () => ({ bedType: 'เตียงไฟฟ้า', price: 8000, status: 'available' }),
      fields: (v, isNew) => [
        { key: 'roomId', label: 'ห้อง', type: 'select', required: true, options: roomOpts, readonly: !isNew },
        { key: 'bedNo', label: 'หมายเลขเตียง', required: true, placeholder: 'เช่น A, B, 1' },
        { key: 'code', label: 'รหัสเตียง', placeholder: 'เว้นว่างเพื่อสร้างอัตโนมัติ' },
        { key: 'bedType', label: 'ประเภทเตียง', type: 'select', required: true, options: F.options(F.labels.bedTypes) },
        { key: 'price', label: 'ราคาเตียง/เดือน (บาท)', type: 'money', required: true, min: 0 },
        isNew || !['occupied', 'reserved'].includes(v.status)
          ? { key: 'status', label: 'สถานะ', type: 'select', required: true, options: ['available', 'maintenance', 'unavailable'].map(k => ({ value: k, label: F.statusText('bedStatus', k) })) }
          : { key: 'status', label: 'สถานะ', type: 'display', display: () => F.statusBadge('bedStatus', v.status) + ' <span class="small muted">(เปลี่ยนผ่านผังเตียง)</span>' },
        { key: 'statusNote', label: 'หมายเหตุสถานะ' }
      ],
      validate: (v, rec) => {
        const e = {};
        const roomId = rec ? rec.roomId : v.roomId;
        if (S.all('beds').some(b => b.id !== (rec && rec.id) && b.roomId === roomId && String(b.bedNo).trim() === String(v.bedNo || '').trim())) e.bedNo = 'หมายเลขเตียงซ้ำในห้องเดียวกัน';
        if (rec && ['occupied', 'reserved'].includes(rec.status) && v.status !== rec.status) e.status = 'เตียงมีผู้ใช้งานอยู่';
        return e;
      },
      beforeSave: (v, rec) => { v.branchId = br.id; if (rec) { v.roomId = rec.roomId; v.patientId = rec.patientId; } else v.patientId = null; return v; },
      onRowClick: b => BA.open(b.id),
      columns: [
        { key: 'code', label: 'รหัส' },
        { key: 'room', label: 'ห้อง / เตียง', render: b => esc(E.calc.bedLabel(b)) },
        { key: 'bedType', label: 'ประเภทเตียง' },
        { key: 'price', label: 'ราคา/เดือน', align: 'right', render: b => F.money(b.price), sort: b => b.price, csv: b => b.price },
        { key: 'status', label: 'สถานะ', render: b => b.isActive === false ? F.badge('ปิดใช้งาน', 'muted') : F.statusBadge('bedStatus', b.status), csv: b => F.statusText('bedStatus', b.status) },
        { key: 'pt', label: 'ผู้สูงอายุ', render: b => { const p = S.get('patients', b.patientId); return p ? `<a href="#/patients/${p.id}">${esc(F.personName(p))}</a>` : '–'; } }
      ],
      filters: [{ key: 'status', label: 'สถานะ', options: F.options(F.labels.bedStatus) }, { key: 'roomId', label: 'ห้อง', options: roomOpts }]
    });
  }

  function structTab(el, br) {
    const S = E.store, A = E.auth, U = E.ui;
    const canE = () => A.canEditBranch(br);
    const a = U.h('<div></div>'), b = U.h('<div style="margin-top:20px"></div>');
    el.appendChild(a); el.appendChild(b);
    E.crud.mount(a, {
      module: 'rooms', collection: 'buildings', title: 'อาคาร', singular: 'อาคาร', branchScoped: false,
      rows: () => S.find('buildings', x => x.branchId === br.id),
      canEdit: canE, canCreate: canE, canDelete: canE, canDeactivate: canE, statusField: 'isActive', inactiveValue: false, activeValue: true,
      beforeDeactivate: x => S.find('beds', bd => ['occupied', 'reserved'].includes(bd.status) && S.find('rooms', r => r.buildingId === x.id).some(r => r.id === bd.roomId)).length ? 'อาคารนี้ยังมีเตียงที่มีผู้ใช้งานอยู่' : null,
      fields: () => [{ key: 'code', label: 'รหัสอาคาร', placeholder: 'เว้นว่างเพื่อสร้างอัตโนมัติ' }, { key: 'name', label: 'ชื่ออาคาร', required: true }],
      validate: (v, rec) => S.all('buildings').some(x => x.id !== (rec && rec.id) && x.branchId === br.id && x.name.trim() === (v.name || '').trim()) ? { name: 'ชื่ออาคารซ้ำในสาขาเดียวกัน' } : {},
      beforeSave: v => { v.branchId = br.id; return v; },
      columns: [{ key: 'code', label: 'รหัส' }, { key: 'name', label: 'ชื่ออาคาร' },
        { key: 'f', label: 'จำนวนชั้น', align: 'right', render: x => S.find('floors', f => f.buildingId === x.id).length },
        { key: 'r', label: 'จำนวนห้อง', align: 'right', render: x => S.find('rooms', r => r.buildingId === x.id).length },
        { key: 'isActive', label: 'สถานะ', render: x => x.isActive === false ? E.fmt.badge('ปิดใช้งาน', 'muted') : E.fmt.badge('ใช้งาน', 'success') }],
      afterSave: () => E.app.route()
    });
    E.crud.mount(b, {
      module: 'rooms', collection: 'floors', title: 'ชั้น', singular: 'ชั้น', branchScoped: false,
      rows: () => S.find('floors', x => x.branchId === br.id),
      canEdit: canE, canCreate: canE, canDelete: canE, canDeactivate: canE, statusField: 'isActive', inactiveValue: false, activeValue: true,
      beforeDeactivate: x => S.find('beds', bd => ['occupied', 'reserved'].includes(bd.status) && S.find('rooms', r => r.floorId === x.id).some(r => r.id === bd.roomId)).length ? 'ชั้นนี้ยังมีเตียงที่มีผู้ใช้งานอยู่' : null,
      fields: () => [
        { key: 'buildingId', label: 'อาคาร', type: 'select', required: true, options: () => S.find('buildings', x => x.branchId === br.id && x.isActive !== false).map(x => ({ value: x.id, label: x.name })) },
        { key: 'level', label: 'ชั้นที่', type: 'number', required: true, min: -5, max: 100, step: 1 },
        { key: 'name', label: 'ชื่อชั้น', required: true, placeholder: 'เช่น ชั้น 1' },
        { key: 'code', label: 'รหัสชั้น', placeholder: 'เว้นว่างเพื่อสร้างอัตโนมัติ' },
        { key: 'stationX', label: 'จุดพักพนักงาน X (เมตร)', type: 'number', help: 'ใช้ในผัง 3D (เว้นว่างได้)' },
        { key: 'stationY', label: 'จุดพักพนักงาน Y (เมตร)', type: 'number' }
      ],
      validate: (v, rec) => S.all('floors').some(x => x.id !== (rec && rec.id) && x.buildingId === v.buildingId && Number(x.level) === Number(v.level)) ? { level: 'อาคารนี้มีชั้นนี้อยู่แล้ว' } : {},
      beforeSave: v => { v.branchId = br.id; return v; },
      columns: [{ key: 'code', label: 'รหัส' }, { key: 'bd', label: 'อาคาร', render: x => esc((S.get('buildings', x.buildingId) || {}).name || '–') },
        { key: 'name', label: 'ชั้น', sort: x => x.level },
        { key: 'r', label: 'จำนวนห้อง', align: 'right', render: x => S.find('rooms', r => r.floorId === x.id).length },
        { key: 'isActive', label: 'สถานะ', render: x => x.isActive === false ? E.fmt.badge('ปิดใช้งาน', 'muted') : E.fmt.badge('ใช้งาน', 'success') }],
      afterSave: () => E.app.route()
    });
  }

  E.app.register({ key: 'rooms', phase: 1, render });
})(window.ECEMS);
