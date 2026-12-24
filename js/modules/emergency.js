/* เมนู 16 — เหตุฉุกเฉิน: หน้าจอด่วน (ข้อมูลสำคัญผู้สูงอายุ + เบอร์ รพ. หลัก/สำรอง + 1669), บันทึก/ติดตาม/ปิดเหตุ, สถิติ
 * เหตุที่มีผู้สูงอายุ → สร้างบันทึกเหตุการณ์ผิดปกติ/การส่งต่อในระบบดูแลอัตโนมัติ */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const tel = p => E.hospitals ? E.hospitals.tel(p) : esc(p || '');
  const pname = id => { const p = E.store.get('patients', id); return p ? E.fmt.personName(p) : '–'; };
  const hname = id => (E.store.get('hospitals', id) || {}).name || '–';
  const sevTone = { low: 'muted', medium: 'warn', high: 'danger', critical: 'danger' };

  /* ---------- ฟอร์มบันทึก/อัปเดตเหตุ ---------- */
  function emForm(em, preset = {}) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth, C = E.calc;
    const now = F.localISO(new Date()).slice(0, 16);
    const base = em ? Object.assign({}, em, { at: (em.at || '').slice(0, 16), referredAt: (em.referredAt || '').slice(0, 16), familyNotifiedAt: (em.familyNotifiedAt || '').slice(0, 16) })
      : Object.assign({ branchId: U.branchOne(), at: now, severity: 'medium', familyNotified: false }, preset);
    const patientsOf = br => S.all('patients').filter(p => p.branchId === br && (['admitted', 'home_leave', 'reserved'].includes(p.status) || p.homecareStatus === 'active')).sort((a, b) => F.personName(a).localeCompare(F.personName(b), 'th'));
    U.formModal({
      title: em ? `อัปเดตเหตุฉุกเฉิน ${em.code}` : 'บันทึกเหตุฉุกเฉิน', size: 'xl', values: base,
      intro: em ? '' : '<div class="alert danger">กรณีวิกฤต: โทร <a href="tel:1669"><b>1669</b></a> และให้การปฐมพยาบาลก่อน แล้วจึงบันทึกข้อมูล</div>',
      fields: v => {
        const hs = C.suggestHospitals(v.branchId, v.locationId || (v.visitId && (S.get('homecare_visits', v.visitId) || {}).locationId));
        return [
          { type: 'section', label: 'เหตุการณ์' },
          { key: 'branchId', label: 'สาขา', type: 'select', required: true, rebuild: true, readonly: !!(em || preset.visitId), options: A.allowedBranches().filter(b => b.status === 'active').map(b => ({ value: b.id, label: b.name })) },
          { key: 'patientId', label: 'ผู้สูงอายุที่เกี่ยวข้อง', type: 'select', readonly: !!preset.visitId, options: patientsOf(v.branchId).map(p => ({ value: p.id, label: `${F.personName(p)} (${p.code})` })), help: 'เว้นว่างได้ถ้าเป็นเหตุทั่วไป เช่น ไฟไหม้/ไฟดับ' },
          { key: 'at', label: 'วันเวลาเกิดเหตุ', type: 'custom', required: true, render: vv => U.h(`<input type="datetime-local" value="${esc(vv.at || '')}" max="${now}">`), read: el => el.value },
          { key: 'type', label: 'ประเภทเหตุ', type: 'select', required: true, options: F.options(F.labels.emergencyType) },
          { key: 'severity', label: 'ความรุนแรง', type: 'select', required: true, options: F.options(F.labels.severity) },
          { key: 'responsibleStaffId', label: 'ผู้รับผิดชอบ', type: 'select', options: S.all('staff').filter(s => s.branchId === v.branchId && s.status === 'active').map(s => ({ value: s.id, label: `${F.personName(s)} (${s.position})` })) },
          { key: 'description', label: 'รายละเอียดเหตุการณ์/อาการ', type: 'textarea', required: true, full: true },
          { key: 'firstAid', label: 'การช่วยเหลือเบื้องต้น', type: 'textarea', full: true },
          { type: 'section', label: 'การส่งต่อโรงพยาบาล' },
          { key: 'hospitalId', label: 'โรงพยาบาลที่ส่งต่อ', type: 'select', options: hs.map(x => ({ value: x.hospital.id, label: `${x.hospital.name} — ${x.link.role === 'location' ? 'ใกล้บ้านลูกค้า' : F.statusText('linkRole', x.link.role)}${x.link.distanceKm ? ` ${x.link.distanceKm} กม.` : ''}` })).concat(S.all('hospitals').filter(h => h.status !== 'inactive' && !hs.some(x => x.hospital.id === h.id)).map(h => ({ value: h.id, label: h.name }))) },
          { key: 'referredAt', label: 'เวลาส่งต่อ', type: 'custom', render: vv => U.h(`<input type="datetime-local" value="${esc(vv.referredAt || '')}">`), read: el => el.value },
          { key: 'transport', label: 'การเดินทาง', type: 'select', options: F.options(F.labels.transport) },
          { type: 'section', label: 'การแจ้งญาติและเอกสาร' },
          { key: 'familyNotified', label: 'แจ้งญาติ/ผู้ติดต่อหลักแล้ว', type: 'checkbox' },
          { key: 'familyNotifiedAt', label: 'เวลาแจ้งญาติ', type: 'custom', render: vv => U.h(`<input type="datetime-local" value="${esc(vv.familyNotifiedAt || '')}">`), read: el => el.value },
          U.filesField('attachments', 'เอกสารประกอบ (รูปถ่าย ใบส่งตัว ฯลฯ)')
        ];
      },
      validate: v => v.familyNotifiedAt && v.at && v.familyNotifiedAt < v.at ? { familyNotifiedAt: 'เวลาแจ้งญาติต้องหลังเวลาเกิดเหตุ' } : {},
      saveLabel: em ? 'บันทึก' : 'บันทึกเหตุ',
      onSave: v => {
        if (preset.visitId) v.visitId = preset.visitId;
        const r = E.svc.saveEmergency(v, em);
        U.toast(`${em ? 'อัปเดต' : 'บันทึก'}เหตุ ${r.code} แล้ว${r.patientId ? ' — ลงบันทึกเหตุการณ์ผิดปกติในระบบดูแลแล้ว' : ''}`, 'success', 5000);
        E.app.route(); setTimeout(() => detail(S.get('emergencies', r.id)), 60);
      }
    });
  }

  function closeForm(em) {
    const F = E.fmt, U = E.ui;
    U.formModal({
      title: `ปิดเหตุ ${em.code}`, size: 'md', values: {},
      fields: [{ key: 'outcome', label: 'ผลการดำเนินการ', type: 'select', required: true, options: F.options(F.labels.emergencyOutcome) }, { key: 'result', label: 'สรุปผล / การติดตาม', type: 'textarea', required: true }],
      saveLabel: 'ปิดเหตุ', onSave: v => { E.svc.closeEmergency(em.id, v); U.toast(`ปิดเหตุ ${em.code} แล้ว`); E.app.route(); }
    });
  }

  function detail(em) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth;
    const p = em.patientId && S.get('patients', em.patientId);
    const st = em.responsibleStaffId && S.get('staff', em.responsibleStaffId);
    const visit = em.visitId && S.get('homecare_visits', em.visitId);
    const ed = A.can('emergency', 'edit') && em.status !== 'closed';
    const m = U.modal({
      title: `เหตุฉุกเฉิน ${em.code}`, size: 'lg',
      body: `<dl class="kv"><dt>สถานะ</dt><dd>${F.statusBadge('emergencyStatus', em.status)} ${F.badge(F.statusText('severity', em.severity), sevTone[em.severity])}</dd>
        <dt>วันเวลา</dt><dd>${F.dateTime(em.at)}</dd><dt>สาขา / สถานที่</dt><dd>${esc((S.get('branches', em.branchId) || {}).name || '')} · ${em.place === 'homecare' ? `บริการนอกสถานที่${visit ? ` (${esc(visit.code)})` : ''}` : 'ในศูนย์'}</dd>
        <dt>ผู้สูงอายุ</dt><dd>${p ? `<a href="#/patients/${p.id}">${esc(F.personName(p))}</a> (${esc(p.code)})` : '–'}</dd>
        <dt>ประเภท</dt><dd>${esc(em.type)}</dd><dt>รายละเอียด</dt><dd>${esc(em.description)}</dd><dt>ปฐมพยาบาล</dt><dd>${esc(em.firstAid || '–')}</dd>
        <dt>ผู้รับผิดชอบ</dt><dd>${st ? esc(F.personName(st) + ' (' + st.position + ')') : '–'} · ผู้บันทึก ${esc(em.reportedBy || '')}</dd>
        <dt>ส่งต่อ</dt><dd>${em.hospitalId ? `${esc(hname(em.hospitalId))} · ${F.dateTime(em.referredAt)} · ${esc(em.transport || '')}` : 'ไม่ส่งต่อ'}</dd>
        <dt>รถรับส่ง</dt><dd>${vehHtml(em, ed)}</dd>
        <dt>แจ้งญาติ</dt><dd>${em.familyNotified ? `แจ้งแล้ว ${F.dateTime(em.familyNotifiedAt)}` : F.badge('ยังไม่แจ้ง', 'warn')}</dd>
        ${em.status === 'closed' ? `<dt>ผลการดำเนินการ</dt><dd>${F.statusBadge('emergencyOutcome', em.outcome)} ${esc(em.result || '')}<div class="small muted">ปิดโดย ${esc(em.closedBy || '')} ${F.dateTime(em.closedAt)}</div></dd>` : ''}
        <dt>เอกสารประกอบ</dt><dd>${U.attachmentsHtml(em.attachments)}</dd>
        <dt>เชื่อมโยง</dt><dd class="small">${em.careRecordId ? 'บันทึกเหตุการณ์ผิดปกติในระบบดูแล ✓' : ''}${em.referralRecordId ? ' · บันทึกการส่งต่อโรงพยาบาล ✓' : ''}</dd></dl>
        <h3 style="margin-top:12px">ลำดับเหตุการณ์ / ความคืบหน้า</h3><ul class="timeline">${(em.log || []).slice().reverse().map(x => `<li><span class="small muted">${F.dateTime(x.at)}</span> ${esc(x.text)} — <span class="small">${esc(x.by)}</span></li>`).join('')}</ul>`,
      footer: [{ label: 'ปิดหน้าต่าง', onClick: x => x.close() }]
    });
    m.el.querySelectorAll('[data-veh]').forEach(b => b.addEventListener('click', async () => {
      const step = b.dataset.veh;
      if (step === 'cancel' && !(await U.confirm('ยกเลิกการเรียกรถ? (ใช้เมื่อเรียกรถผิดหรือไม่ต้องใช้รถแล้ว)', { title: 'ยกเลิกการเรียกรถ' }))) return;
      try { const r = E.svc.emergencyVehicle(em.id, step); U.toast(b.dataset.done); m.close(); detail(r); }
      catch (e) { U.toast(e.message, 'error'); }
    }));
    const foot = m.el.querySelector('.modal-foot');
    const add = (label, cls, fn) => { const b = U.h(`<button class="btn ${cls}">${esc(label)}</button>`); b.addEventListener('click', () => { m.close(); fn(); }); foot.insertBefore(b, foot.lastElementChild); };
    add('พิมพ์ / PDF', 'ghost', () => printEm(em));
    if (ed) {
      add('บันทึกความคืบหน้า', '', async () => { const t = await U.promptText(`ความคืบหน้า ${em.code}`, 'ข้อความ'); if (t == null) return; try { E.svc.addEmergencyLog(em.id, t); U.toast('บันทึกแล้ว'); E.app.route(); } catch (e) { U.toast(e.message, 'error'); } });
      add('อัปเดต/ส่งต่อ', '', () => emForm(em));
      add('ปิดเหตุ', 'primary', () => closeForm(em));
    }
  }
  /* กล่อง 3 ขั้นของรถรับส่ง + ปุ่มขั้นถัดไป (รถญาติ: มีเฉพาะ "รับผู้ป่วยออก") */
  function vehHtml(em, ed) {
    const F = E.fmt, V = E.svc, v = em.vehicle || {}, stg = V.vehicleStage(em), family = em.transport === V.FAMILY_CAR;
    const hm = x => x ? F.dateTime(x).split(' ').pop() : '';
    const mins = (a, b) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 60000));
    const box = (ok, label, sub) => `<div class="veh-step ${ok ? 'ok' : ''}"><b>${ok ? '✓' : '○'} ${label}</b><span class="small muted">${sub}</span></div>`;
    const steps = family ? [box(!!v.departedAt, 'รับผู้ป่วยออก (รถญาติ)', v.departedAt ? `${hm(v.departedAt)} · ${esc(v.departedBy || '')}` : 'รอบันทึก')]
      : [box(stg !== 'none', 'เรียกรถแล้ว', v.calledAt && !v.cancelledAt ? `${hm(v.calledAt)} · ${esc(v.calledBy || '')}` : 'ยังไม่เรียก'),
        box(!!v.arrivedAt, 'รถถึงศูนย์', v.arrivedAt ? `${hm(v.arrivedAt)} · ใช้เวลา ${mins(v.calledAt, v.arrivedAt)} นาที` : 'รอรถ'),
        box(!!v.departedAt, 'รับผู้ป่วยออก', v.departedAt ? `${hm(v.departedAt)} · ไป ${esc(hname(em.hospitalId))}` : 'รอบันทึก')];
    const btn = (step, label, cls, done) => `<button class="btn sm ${cls}" data-veh="${step}" data-done="${done}">${label}</button>`;
    let acts = '';
    if (ed && stg !== 'departed') {
      if (family) acts = btn('depart', '🚗 รับผู้ป่วยออกแล้ว', 'primary', 'บันทึกรับผู้ป่วยออกแล้ว');
      else if (stg === 'none') acts = btn('call', '🚑 เรียกรถแล้ว', 'danger', 'บันทึกเรียกรถแล้ว — ผัง 3D แสดงรถกำลังมา');
      else if (stg === 'called') acts = btn('arrive', 'รถถึงศูนย์แล้ว', 'primary', 'บันทึกรถถึงศูนย์แล้ว') + btn('cancel', 'ยกเลิกการเรียกรถ', 'ghost', 'ยกเลิกการเรียกรถแล้ว');
      else acts = btn('depart', 'รับผู้ป่วยออกแล้ว', 'primary', 'บันทึกรับผู้ป่วยออกแล้ว — เตียงคงไว้จนกว่าจะจำหน่าย/กลับบ้าน') + btn('cancel', 'ยกเลิกการเรียกรถ', 'ghost', 'ยกเลิกการเรียกรถแล้ว');
    }
    const note = !em.transport ? '<div class="small muted">ระบุ "การเดินทาง" ก่อน (ปุ่ม อัปเดต/ส่งต่อ)</div>'
      : `<div class="small muted">การเดินทาง: ${esc(em.transport)}${v.cancelledAt ? ` · ยกเลิกการเรียกรถเมื่อ ${hm(v.cancelledAt)}` : ''} · เตียงคงสถานะเดิมจนกว่าจะบันทึกจำหน่าย/กลับบ้าน</div>`;
    return `<div class="veh-steps">${steps.join('')}</div>${note}${acts ? `<div class="row" style="gap:6px;margin-top:6px">${acts}</div>` : ''}`;
  }
  function printEm(em) {
    const S = E.store, F = E.fmt;
    const p = em.patientId && S.get('patients', em.patientId);
    E.ui.printDoc(`รายงานเหตุฉุกเฉิน ${em.code}`, `<h1>รายงานเหตุฉุกเฉิน ${esc(em.code)}</h1><table class="kv">
      <tr><td>วันเวลาเกิดเหตุ</td><td>${F.dateTime(em.at)}</td></tr><tr><td>สาขา</td><td>${esc((S.get('branches', em.branchId) || {}).name || '')}</td></tr>
      <tr><td>ผู้สูงอายุ</td><td>${p ? esc(F.personName(p) + ' (' + p.code + ')') : '–'}</td></tr><tr><td>ประเภท / ความรุนแรง</td><td>${esc(em.type)} / ${esc(F.statusText('severity', em.severity))}</td></tr>
      <tr><td>รายละเอียด</td><td>${esc(em.description)}</td></tr><tr><td>ปฐมพยาบาล</td><td>${esc(em.firstAid || '–')}</td></tr>
      <tr><td>ส่งต่อ</td><td>${em.hospitalId ? `${esc(hname(em.hospitalId))} ${F.dateTime(em.referredAt)} (${esc(em.transport || '')})` : 'ไม่ส่งต่อ'}</td></tr>
      <tr><td>แจ้งญาติ</td><td>${em.familyNotified ? F.dateTime(em.familyNotifiedAt) : 'ยังไม่แจ้ง'}</td></tr>
      <tr><td>ผลการดำเนินการ</td><td>${em.status === 'closed' ? esc(F.statusText('emergencyOutcome', em.outcome) + ' — ' + (em.result || '')) : 'ยังไม่ปิดเหตุ'}</td></tr></table>
      <h3>ลำดับเหตุการณ์</h3><table><thead><tr><th>เวลา</th><th>รายการ</th><th>ผู้บันทึก</th></tr></thead><tbody>${(em.log || []).map(x => `<tr><td>${F.dateTime(x.at)}</td><td>${esc(x.text)}</td><td>${esc(x.by)}</td></tr>`).join('')}</tbody></table>
      <div class="sign"><div>ผู้รายงาน ${esc(em.reportedBy || '')}</div><div>หัวหน้าพยาบาล / ผู้จัดการสาขา</div></div>`);
  }

  /* ---------- หน้าจอด่วน ---------- */
  function quickTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth, C = E.calc;
    const brSel = U.branchSelect(() => E.app.route());
    const br = U.branchOne();
    const bar = U.h('<div class="row" style="margin-bottom:12px"><label>สาขา</label></div>');
    bar.appendChild(brSel);
    const pSel = U.h(`<select style="min-width:280px"><option value="">— ค้นหา/เลือกผู้สูงอายุ —</option>${S.all('patients').filter(p => p.branchId === br && (['admitted', 'home_leave'].includes(p.status) || p.homecareStatus === 'active')).sort((a, b) => F.personName(a).localeCompare(F.personName(b), 'th')).map(p => `<option value="${p.id}">${esc(F.personName(p))} · ${esc(p.code)}${p.customerType === 'homecare' ? ' (Home Care)' : ''}</option>`).join('')}</select>`);
    bar.appendChild(U.h('<label>ผู้สูงอายุ</label>')); bar.appendChild(pSel);
    if (A.can('emergency', 'edit')) { const b = U.h('<button class="btn danger">⚠ บันทึกเหตุฉุกเฉิน</button>'); b.addEventListener('click', () => emForm(null, { branchId: br, patientId: pSel.value })); bar.appendChild(b); }
    el.appendChild(bar);
    const hs = C.branchHospitals(br);
    el.appendChild(U.h(`<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin-bottom:14px">
      <div class="card kpi danger"><div class="label">สายด่วนการแพทย์ฉุกเฉิน</div><div class="value"><a href="tel:1669">1669</a></div><div class="hint">สพฉ. — ทั่วประเทศ 24 ชม.</div></div>
      ${hs.filter(x => x.link.role !== 'other').map(x => `<div class="card kpi ${x.link.role === 'primary' ? 'accent' : ''}"><div class="label">${esc(F.statusText('linkRole', x.link.role))}: ${esc(x.hospital.name)}</div><div class="value" style="font-size:22px">${tel(x.hospital.emergencyPhone || x.hospital.phone)}</div><div class="hint">${x.link.distanceKm || '–'} กม. · ${x.link.travelMin || '–'} นาที${x.hospital.lat ? ` · <a href="${E.hospitals.mapUrl(x.hospital)}" target="_blank" rel="noopener">แผนที่</a>` : ''}</div></div>`).join('') || '<div class="alert warn">สาขานี้ยังไม่กำหนดโรงพยาบาลหลัก — ตั้งค่าที่เมนูโรงพยาบาล</div>'}</div>`));
    const info = U.h('<div></div>');
    el.appendChild(info);
    const show = () => {
      const p = S.get('patients', pSel.value);
      if (!p) { info.innerHTML = '<p class="muted">เลือกผู้สูงอายุเพื่อดูข้อมูลสำคัญสำหรับส่งต่อ (โรคประจำตัว ยาแพ้ ยาที่ใช้ ผู้ติดต่อฉุกเฉิน)</p>'; return; }
      const health = A.canViewHealth();
      if (health) S.audit('view_health', 'patients', p.id, `เปิดข้อมูลสุขภาพในหน้าจอเหตุฉุกเฉิน: ${p.code}`);
      const meds = S.all('medications').filter(o => o.patientId === p.id && C.orderActiveOn(o, F.today()));
      const bed = p.bedId && S.get('beds', p.bedId);
      const loc = S.first('service_locations', l => l.patientId === p.id && l.isPrimary) || S.first('service_locations', l => l.patientId === p.id);
      info.innerHTML = `<div class="card"><div class="row"><h3 style="margin:0">${esc(F.personName(p))}</h3><span class="muted">${esc(p.code)} · อายุ ${F.age(p.birthDate)} ปี · ${esc(F.labels.gender[p.gender] || '')}</span><div class="spacer"></div>${p.drugAllergies && health ? F.badge('แพ้ยา: ' + p.drugAllergies, 'danger') : ''}</div>
        <dl class="kv" style="margin-top:10px"><dt>ตำแหน่ง</dt><dd>${bed ? esc(bed.code) : loc ? `บ้านลูกค้า: ${esc(loc.address || '')}` : '–'}</dd>
        <dt>ผู้ติดต่อฉุกเฉิน</dt><dd><b>${esc(p.emergencyName || '–')}</b> ${tel(p.emergencyPhone)}</dd>
        ${health ? `<dt>โรคประจำตัว</dt><dd>${esc(p.diseases || '–')}</dd><dt>ประวัติแพ้ยา</dt><dd><b class="text-danger">${esc(p.drugAllergies || 'ไม่มีข้อมูล')}</b></dd><dt>แพ้อาหาร</dt><dd>${esc(p.foodAllergies || '–')}</dd>
        <dt>ระดับการช่วยเหลือตัวเอง</dt><dd>${esc(F.labels.selfCare[p.careLevel] || p.careLevel || '–')}</dd>
        <dt>ยาที่ใช้ปัจจุบัน</dt><dd>${meds.map(o => `${esc(o.name)} ${esc(o.dose || '')} (${(o.times || []).join(', ')})`).join('<br>') || esc(p.regularMeds || '–')}</dd><dt>การดูแลเฉพาะ</dt><dd>${esc(p.specialCare || '–')}</dd>`
        : '<dt>ข้อมูลสุขภาพ</dt><dd class="muted">บทบาทของคุณไม่มีสิทธิ์ดูข้อมูลสุขภาพ</dd>'}</dl>
        <p class="small muted">ข้อมูลอ่อนไหวตาม PDPA — การเปิดดูถูกบันทึกใน Audit Log</p></div>`;
    };
    pSel.addEventListener('change', show); show();
  }

  function listTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth;
    el.appendChild(U.table({
      columns: [
        { key: 'code', label: 'เลขที่' }, { key: 'at', label: 'วันเวลา', render: e => F.dateTime(e.at), sort: e => e.at, csv: e => e.at },
        { key: 'branch', label: 'สาขา', render: e => esc((S.get('branches', e.branchId) || {}).code || ''), csv: e => (S.get('branches', e.branchId) || {}).code },
        { key: 'patient', label: 'ผู้สูงอายุ', render: e => esc(e.patientId ? pname(e.patientId) : '–') + (e.place === 'homecare' ? ' ' + F.badge('Home Care', 'teal') : ''), csv: e => e.patientId ? pname(e.patientId) : '' },
        { key: 'type', label: 'ประเภท' }, { key: 'severity', label: 'ความรุนแรง', render: e => F.badge(F.statusText('severity', e.severity), sevTone[e.severity]), sort: e => ['low', 'medium', 'high', 'critical'].indexOf(e.severity), csv: e => F.statusText('severity', e.severity) },
        { key: 'hospital', label: 'ส่งต่อ', render: e => e.hospitalId ? esc(hname(e.hospitalId)) : '–', csv: e => e.hospitalId ? hname(e.hospitalId) : '' },
        { key: 'status', label: 'สถานะ', render: e => F.statusBadge('emergencyStatus', e.status), csv: e => F.statusText('emergencyStatus', e.status) },
        { key: 'outcome', label: 'ผล', render: e => e.outcome ? F.statusBadge('emergencyOutcome', e.outcome) : '–', csv: e => e.outcome ? F.statusText('emergencyOutcome', e.outcome) : '' }
      ],
      rows: () => S.all('emergencies').filter(e => A.inScope(e.branchId)),
      searchFn: e => [e.code, e.type, e.description, e.patientId ? pname(e.patientId) : '', e.hospitalId ? hname(e.hospitalId) : ''].join(' '),
      filters: [{ key: 'status', label: 'สถานะ', options: F.options(F.labels.emergencyStatus) }, { key: 'type', label: 'ประเภท', options: F.options(F.labels.emergencyType) }, { key: 'severity', label: 'ความรุนแรง', options: F.options(F.labels.severity) },
        ...(A.scopeIds() ? [] : [{ key: 'branchId', label: 'สาขา', options: A.allowedBranches().map(b => ({ value: b.id, label: b.code })) }])],
      defaultSort: 'at', defaultDir: 'desc', exportName: 'เหตุฉุกเฉิน', onRowClick: detail, emptyText: 'ยังไม่มีเหตุฉุกเฉิน'
    }));
  }

  function statsTab(el) {
    const F = E.fmt, U = E.ui, A = E.auth, C = E.calc;
    const from = F.addDays(F.today(), -180), st = C.emergencyStats(A.scopeIds(), from, F.today());
    el.appendChild(U.h(`<p class="small muted">ย้อนหลัง 180 วัน (${F.date(from)} – ${F.date(F.today())})</p>`));
    el.appendChild(U.h(U.kpis([['เหตุทั้งหมด', F.int(st.total), 'ครั้ง'], ['ยังไม่ปิด', F.int(st.open), 'เหตุ', st.open ? 'warn' : ''], ['ส่งต่อโรงพยาบาล', F.int(st.referred), st.total ? F.pct(st.referred / st.total * 100) + ' ของเหตุทั้งหมด' : ''],
      ['ความรุนแรงสูง/วิกฤต', F.int(st.critical), 'ครั้ง', st.critical ? 'warn' : ''], ['เวลาเฉลี่ยถึงการส่งต่อ', st.avgReferMin == null ? '–' : F.int(st.avgReferMin) + ' นาที', 'จากเวลาเกิดเหตุ'], ['เหตุระหว่าง Home Care', F.int(st.homecare), 'ครั้ง']])));
    const box = U.h('<div class="card"><h3>จำนวนเหตุตามประเภท</h3><div class="chart-box" style="height:280px"><canvas></canvas></div></div>');
    el.appendChild(box);
    const entries = Object.entries(st.byType).sort((a, b) => b[1] - a[1]);
    setTimeout(() => { if (!box.isConnected || !window.Chart) { if (!window.Chart) box.querySelector('.chart-box').innerHTML = entries.map(([k, n]) => `<div>${esc(k)}: <b>${n}</b></div>`).join('') || '<span class="muted">ไม่มีข้อมูล</span>'; return; }
      new Chart(box.querySelector('canvas'), { type: 'bar', data: { labels: entries.map(e => e[0]), datasets: [{ label: 'ครั้ง', data: entries.map(e => e[1]), backgroundColor: '#0f9488' }] }, options: { indexAxis: 'y', maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { ticks: { precision: 0 } } } } }); }, 30);
  }

  function render(el, params) {
    const U = E.ui, S = E.store, A = E.auth, F = E.fmt;
    const open = S.all('emergencies').filter(e => e.status !== 'closed' && A.inScope(e.branchId));
    el.appendChild(U.h(`<div class="page-head"><div><h2>เหตุฉุกเฉิน</h2><div class="sub">ข้อมูลสำคัญสำหรับส่งต่อ · บันทึกและติดตามเหตุ · เชื่อมกับบันทึกการดูแลและโรงพยาบาลในเครือข่าย</div></div><div class="spacer"></div><a class="btn danger" href="tel:1669">📞 1669</a></div>`));
    if (open.length) el.appendChild(U.h(`<div class="alert danger" style="margin-bottom:12px">เหตุที่ยังไม่ปิด ${open.length} เหตุ: ${open.map(e => `<b>${esc(e.code)}</b> ${esc(e.type)} (${F.statusText('emergencyStatus', e.status)})`).join(' · ')}</div>`));
    el.appendChild(U.tabs([
      { key: 'quick', label: 'หน้าจอด่วน', render: quickTab },
      { key: 'list', label: `รายการเหตุ${open.length ? ` (${open.length})` : ''}`, render: listTab },
      { key: 'stats', label: 'สถิติ', render: statsTab }
    ], E.app.pickTab('emergency', params, open.length ? 'list' : 'quick'), k => E.app.setTab('emergency', k)));
  }
  E.emergency = { form: emForm, detail };
  E.app.register({ key: 'emergency', phase: 3, render });
})(window.ECEMS);
