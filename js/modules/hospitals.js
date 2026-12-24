/* เมนู 15 — โรงพยาบาล: ทะเบียนโรงพยาบาล + เครือข่ายต่อสาขา (หลัก/สำรอง/อื่น ๆ) */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const tel = p => p ? `<a href="tel:${esc(String(p).replace(/[^\d+]/g, ''))}">${esc(p)}</a>` : '–';
  const mapUrl = h => `https://www.google.com/maps/search/?api=1&query=${h.lat},${h.lng}`;

  function linkForm(branchId, link) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth;
    const used = new Set(S.all('branch_hospitals').filter(l => l.branchId === branchId && (!link || l.id !== link.id)).map(l => l.hospitalId));
    U.formModal({
      title: link ? 'แก้ไขโรงพยาบาลในเครือข่าย' : `เพิ่มโรงพยาบาลในเครือข่าย — ${(S.get('branches', branchId) || {}).name}`, size: 'md',
      values: link ? Object.assign({}, link) : { branchId, role: C0().branchHospitals(branchId).some(x => x.link.role === 'primary') ? 'backup' : 'primary' },
      fields: [
        ...(link || branchId ? [] : [{ key: 'branchId', label: 'สาขา', type: 'select', required: true, options: A.allowedBranches().map(b => ({ value: b.id, label: b.name })) }]),
        { key: 'hospitalId', label: 'โรงพยาบาล', type: 'select', required: true, readonly: !!link, options: S.all('hospitals').filter(h => h.status !== 'inactive' && (!used.has(h.id) || (link && h.id === link.hospitalId))).map(h => ({ value: h.id, label: `${h.name} (${h.type})` })) },
        { key: 'role', label: 'บทบาท', type: 'select', required: true, options: F.options(F.labels.linkRole), help: 'ตั้งเป็น "หลัก" แล้ว โรงพยาบาลหลักเดิมของสาขาจะเปลี่ยนเป็นสำรองอัตโนมัติ' },
        { key: 'distanceKm', label: 'ระยะทาง (กม.)', type: 'number', min: 0, step: '0.1' }, { key: 'travelMin', label: 'เวลาเดินทาง (นาที)', type: 'number', min: 0 },
        { key: 'note', label: 'หมายเหตุ (เช่น ข้อตกลงรับส่งต่อ, แผนกที่ติดต่อ)', type: 'textarea' }
      ],
      onSave: v => { E.svc.linkHospital(branchId, link ? link.hospitalId : v.hospitalId, v, link); U.toast('บันทึกเครือข่ายโรงพยาบาลแล้ว'); E.app.route(); }
    });
  }
  const C0 = () => E.calc;

  function networkTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth, C = E.calc;
    const ed = A.can('hospitals', 'edit');
    el.appendChild(U.h('<p class="small muted">โรงพยาบาลหลัก/สำรองของแต่ละสาขา — ใช้ในหน้าจอเหตุฉุกเฉินและงาน Home Care · กดเบอร์เพื่อโทรได้จากมือถือ · สายด่วนการแพทย์ฉุกเฉิน <a href="tel:1669"><b>1669</b></a></p>'));
    A.allowedBranches().filter(b => b.status === 'active').forEach(b => {
      const list = C.branchHospitals(b.id);
      const card = U.h(`<div class="card" style="margin-bottom:14px"><div class="row" style="margin-bottom:8px"><h3 style="margin:0">${esc(b.name)}</h3><div class="spacer"></div>${list.some(x => x.link.role === 'primary') ? '' : F.badge('ยังไม่กำหนดโรงพยาบาลหลัก', 'warn')}${ed ? '<button class="btn sm primary add">+ เพิ่มโรงพยาบาล</button>' : ''}</div><div class="list"></div></div>`);
      if (ed) card.querySelector('.add').addEventListener('click', () => linkForm(b.id, null));
      card.querySelector('.list').appendChild(U.table({
        columns: [
          { key: 'role', label: 'บทบาท', render: x => F.statusBadge('linkRole', x.link.role), sort: x => ({ primary: 0, backup: 1, other: 2 })[x.link.role], csv: x => F.statusText('linkRole', x.link.role) },
          { key: 'name', label: 'โรงพยาบาล', render: x => `<b>${esc(x.hospital.name)}</b><div class="small muted">${esc(x.hospital.type)}${x.hospital.hasER ? ' · มีห้องฉุกเฉิน 24 ชม.' : ''}</div>`, sort: x => x.hospital.name, csv: x => x.hospital.name },
          { key: 'er', label: 'เบอร์ฉุกเฉิน', render: x => tel(x.hospital.emergencyPhone), csv: x => x.hospital.emergencyPhone },
          { key: 'phone', label: 'เบอร์ทั่วไป', render: x => tel(x.hospital.phone), csv: x => x.hospital.phone },
          { key: 'km', label: 'ระยะทาง', align: 'right', render: x => x.link.distanceKm ? `${x.link.distanceKm} กม.` : '–', sort: x => x.link.distanceKm, csv: x => x.link.distanceKm },
          { key: 'min', label: 'เวลา', align: 'right', render: x => x.link.travelMin ? `${x.link.travelMin} นาที` : '–', sort: x => x.link.travelMin, csv: x => x.link.travelMin },
          { key: 'svc', label: 'บริการ', render: x => `<span class="small">${esc((x.hospital.services || []).join(', '))}</span>`, csv: x => (x.hospital.services || []).join(', ') },
          { key: 'map', label: 'แผนที่', sortable: false, render: x => x.hospital.lat ? `<a href="${mapUrl(x.hospital)}" target="_blank" rel="noopener">เปิดแผนที่</a>` : '–', csv: x => x.hospital.lat ? `${x.hospital.lat},${x.hospital.lng}` : '' }
        ],
        rows: () => list, pageSize: 20, defaultSort: 'role', exportName: `เครือข่ายโรงพยาบาล_${b.code}`, emptyText: 'ยังไม่มีโรงพยาบาลในเครือข่าย',
        actions: ed ? x => [{ label: 'แก้ไข', onClick: () => linkForm(b.id, x.link) }, { label: 'นำออก', cls: 'danger', onClick: async () => {
          if (!(await U.confirm(`นำ ${x.hospital.name} ออกจากเครือข่ายของ ${b.name}?`, { danger: true }))) return;
          S.remove('branch_hospitals', x.link.id, { summary: `นำ ${x.hospital.name} ออกจากเครือข่าย ${b.name}` }); U.toast('นำออกแล้ว'); E.app.route();
        } }] : null
      }));
      el.appendChild(card);
    });
  }

  function listTab(el) {
    const S = E.store, F = E.fmt, A = E.auth;
    const linksOf = h => S.all('branch_hospitals').filter(l => l.hospitalId === h.id);
    E.crud.mount(el, {
      module: 'hospitals', collection: 'hospitals', title: 'ทะเบียนโรงพยาบาล', singular: 'โรงพยาบาล', branchScoped: false,
      subtitle: 'ใช้ร่วมทุกสาขา · ลบไม่ได้เมื่อมีเหตุฉุกเฉิน/เครือข่ายสาขาอ้างอิง',
      inactiveValue: 'inactive', activeValue: 'active', canDeactivate: () => A.can('hospitals', 'edit'), canDelete: () => A.isHQ(),
      defaults: () => ({ status: 'active', type: 'โรงพยาบาลรัฐ', services: [], hasER: true }),
      fields: () => [
        { key: 'code', label: 'รหัส', placeholder: 'เว้นว่างเพื่อสร้างอัตโนมัติ' }, { key: 'name', label: 'ชื่อโรงพยาบาล', required: true },
        { key: 'type', label: 'ประเภท', type: 'select', required: true, options: F.options(F.labels.hospitalType) },
        { key: 'hasER', label: 'มีบริการฉุกเฉิน 24 ชม.', type: 'checkbox' },
        { key: 'phone', label: 'เบอร์โทรทั่วไป', type: 'phone', required: true }, { key: 'emergencyPhone', label: 'เบอร์โทรฉุกเฉิน', type: 'phone' },
        { key: 'services', label: 'บริการ', type: 'custom', full: true, render: v => E.ui.h(`<div class="row">${F.labels.hospitalService.map(c => `<label class="chk"><input type="checkbox" value="${esc(c)}" ${(v.services || []).includes(c) ? 'checked' : ''}> ${esc(c)}</label>`).join('')}</div>`), read: el => [...el.querySelectorAll('input:checked')].map(i => i.value) },
        { key: 'address', label: 'ที่อยู่', type: 'textarea' },
        { key: 'lat', label: 'ละติจูด', type: 'number', step: 'any', min: -90, max: 90 }, { key: 'lng', label: 'ลองจิจูด', type: 'number', step: 'any', min: -180, max: 180 },
        { key: 'status', label: 'สถานะ', type: 'select', required: true, options: [{ value: 'active', label: 'ใช้งาน' }, { value: 'inactive', label: 'ปิดใช้งาน' }] },
        { key: 'note', label: 'หมายเหตุ', type: 'textarea' }
      ],
      validate: v => ((v.lat == null) !== (v.lng == null)) ? { lng: 'ระบุพิกัดให้ครบทั้งละติจูดและลองจิจูด' } : {},
      columns: [
        { key: 'code', label: 'รหัส' }, { key: 'name', label: 'โรงพยาบาล', render: h => `<b>${esc(h.name)}</b><div class="small muted">${esc(h.address || '')}</div>`, csv: h => h.name },
        { key: 'type', label: 'ประเภท' },
        { key: 'er', label: 'ฉุกเฉิน', render: h => h.hasER ? `${F.badge('24 ชม.', 'success')} ${tel(h.emergencyPhone)}` : '–', csv: h => h.emergencyPhone },
        { key: 'phone', label: 'โทร', render: h => tel(h.phone), csv: h => h.phone },
        { key: 'links', label: 'สาขาที่เชื่อม', render: h => linksOf(h).map(l => `${esc((S.get('branches', l.branchId) || {}).code || '')} ${F.statusBadge('linkRole', l.role)}`).join('<br>') || '–', csv: h => linksOf(h).map(l => `${(S.get('branches', l.branchId) || {}).code}:${l.role}`).join('; ') },
        { key: 'em', label: 'ส่งต่อ (ครั้ง)', align: 'right', render: h => F.int(S.all('emergencies').filter(e => e.hospitalId === h.id).length), sort: h => S.all('emergencies').filter(e => e.hospitalId === h.id).length },
        { key: 'status', label: 'สถานะ', render: h => h.status === 'inactive' ? F.badge('ปิดใช้งาน', 'muted') : F.badge('ใช้งาน', 'success') }
      ],
      filters: [{ key: 'type', label: 'ประเภท', options: F.options(F.labels.hospitalType) }, { key: 'branch', label: 'สาขา', options: A.allowedBranches().map(b => ({ value: b.id, label: b.code })), test: (h, v) => linksOf(h).some(l => l.branchId === v) }],
      searchFn: h => [h.code, h.name, h.type, h.address, h.phone, (h.services || []).join(' ')].join(' '),
      rowActions: h => h.lat ? [{ label: 'แผนที่', cls: 'ghost', onClick: () => window.open(mapUrl(h), '_blank', 'noopener') }] : []
    });
  }

  function render(el, params) {
    const U = E.ui;
    el.appendChild(U.h('<div class="page-head"><div><h2>โรงพยาบาล</h2><div class="sub">โรงพยาบาลใกล้เคียงและเครือข่ายส่งต่อของแต่ละสาขา (หลัก / สำรอง)</div></div></div>'));
    el.appendChild(U.tabs([
      { key: 'network', label: 'เครือข่ายแต่ละสาขา', render: networkTab },
      { key: 'list', label: 'ทะเบียนโรงพยาบาล', render: listTab }
    ], E.app.pickTab('hospitals', params, 'network'), k => E.app.setTab('hospitals', k)));
  }
  E.hospitals = { tel, mapUrl };
  E.app.register({ key: 'hospitals', phase: 3, render });
})(window.ECEMS);
