/* เมนู 2 — บริหารศูนย์ดูแล (สาขา): รายการ, รายละเอียด, แผนที่, เปรียบเทียบสาขา */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);

  function counts(b) {
    const S = E.store;
    return {
      buildings: S.find('buildings', x => x.branchId === b.id && x.isActive !== false).length,
      floors: S.find('floors', x => x.branchId === b.id && x.isActive !== false).length,
      rooms: S.find('rooms', x => x.branchId === b.id && x.isActive !== false).length,
      beds: E.calc.bedStats([b.id]).total
    };
  }
  const mapUrl = b => `https://www.google.com/maps?q=${b.lat},${b.lng}`;
  const hasGps = b => isFinite(parseFloat(b.lat)) && isFinite(parseFloat(b.lng));

  function fields(v, isNew) {
    const F = E.fmt;
    const staffOpts = () => E.store.all('staff').filter(s => s.status !== 'resigned' && (isNew || s.branchId === v.id))
      .map(s => ({ value: s.id, label: `${F.personName(s)} — ${s.position}` }));
    return [
      { type: 'section', label: 'ข้อมูลศูนย์' },
      { key: 'code', label: 'รหัสสาขา', placeholder: 'เว้นว่างเพื่อสร้างอัตโนมัติ (BR-xxx)', help: 'ห้ามซ้ำกับสาขาอื่น' },
      { key: 'name', label: 'ชื่อศูนย์', required: true },
      { key: 'status', label: 'สถานะสาขา', type: 'select', required: true, options: F.options(F.labels.branchStatus) },
      { key: 'openDate', label: 'วันที่เริ่มดำเนินงาน', type: 'date' },
      { key: 'openTime', label: 'เวลาเปิด', type: 'time' },
      { key: 'closeTime', label: 'เวลาปิด', type: 'time' },
      { key: 'managerStaffId', label: 'ผู้จัดการสาขา', type: 'select', options: staffOpts, help: isNew ? 'กำหนดได้หลังเพิ่มพนักงานของสาขา' : 'เลือกจากพนักงานของสาขานี้' },
      { key: 'image', label: 'รูปภาพศูนย์', type: 'image' },
      { type: 'section', label: 'ที่อยู่และการติดต่อ' },
      { key: 'address', label: 'ที่อยู่', full: true, required: true },
      { key: 'subdistrict', label: 'ตำบล/แขวง' },
      { key: 'district', label: 'อำเภอ/เขต', required: true },
      { key: 'province', label: 'จังหวัด', required: true },
      { key: 'postcode', label: 'รหัสไปรษณีย์' },
      { key: 'phone', label: 'เบอร์โทรศัพท์', type: 'phone', required: true },
      { key: 'email', label: 'อีเมล', type: 'email' },
      { key: 'lat', label: 'ละติจูด (GPS)', type: 'number', min: -90, max: 90, step: 'any' },
      { key: 'lng', label: 'ลองจิจูด (GPS)', type: 'number', min: -180, max: 180, step: 'any' },
      { key: 'note', label: 'หมายเหตุ', type: 'textarea' }
    ];
  }

  const view = { mode: null };   // การ์ด/ตาราง (จำไว้ระหว่างใช้งาน)
  function drawCards(host, api) {
    const F = E.fmt, C = E.calc, U = E.ui;
    host.innerHTML = '';
    E.auth.allowedBranches().slice().sort((a, b) => a.code.localeCompare(b.code)).forEach(b => {
      const s = C.bedStats([b.id]), p = C.patientStats([b.id]), t = C.staffStats([b.id]), mgr = E.store.get('staff', b.managerStaffId);
      const c = U.h(`<article class="card br-card ${b.status !== 'active' ? 'off' : ''}">
        ${b.image ? `<img class="br-img" src="${esc(b.image)}" alt="">` : ''}
        <div class="br-top"><div><a href="#/branches/${b.id}"><h3>${esc(b.name)}</h3></a><div class="small muted">${[b.code, b.district, b.province].filter(Boolean).map(esc).join(' · ')}</div></div>${F.statusBadge('branchStatus', b.status)}</div>
        <div class="br-mid">${U.ring(s.occupancyPct, F.pct(s.occupancyPct))}<div class="br-facts">
          <div class="${s.available ? 'free' : ''}"><b>${F.int(s.available)}</b><span>เตียงว่าง จาก ${F.int(s.total)}</span></div>
          <div><b>${F.int(p.current)}</b><span>ผู้เข้าพัก</span></div>
          <div><b>${F.int(t.active)}</b><span>พนักงาน</span></div>
          <div><b>${F.int(p.waiting + p.reserved)}</b><span>รอเข้าพัก / จอง</span></div></div></div>
        <div class="br-mgr">${mgr ? `${U.avatar(mgr)}<span><b>${esc(F.personName(mgr))}</b><small>ผู้จัดการสาขา</small></span>` : '<span class="muted">ยังไม่กำหนดผู้จัดการสาขา</span>'}${b.phone ? `<a class="btn sm" href="tel:${esc(b.phone)}">${E.icon('phone')}${esc(b.phone)}</a>` : ''}</div>
        <div class="br-acts"><a class="btn sm" href="#/branches/${b.id}">ดูรายละเอียด</a><span class="spacer"></span></div></article>`);
      const acts = c.querySelector('.br-acts');
      api.actionsFor(b).forEach(a => { const x = U.h(`<button type="button" class="btn sm ${a.cls || 'ghost'}">${esc(a.label)}</button>`); x.addEventListener('click', () => a.onClick(b)); acts.appendChild(x); });
      host.appendChild(c);
    });
  }

  function list(el) {
    const F = E.fmt, A = E.auth;
    if (!view.mode) view.mode = A.allowedBranches().length > 12 ? 'table' : 'cards';
    const cards = E.ui.h('<div class="br-grid"></div>');
    E.crud.mount(el, {
      module: 'branches', collection: 'branches', title: 'บริหารศูนย์ดูแล', singular: 'สาขา',
      subtitle: 'จำนวนอาคาร/ชั้น/ห้อง/เตียง คำนวณจากผังห้องและเตียงจริง — จัดการโครงสร้างได้ที่เมนู "ห้องพักและเตียง"',
      branchScoped: false,
      rows: () => A.allowedBranches(),
      fields, inactiveValue: 'inactive', deleteMode: 'both',
      canCreate: () => A.isHQ(), canEdit: b => A.canEditBranch(b), canDelete: () => A.isHQ(), canDeactivate: () => A.isHQ(),
      defaults: () => ({ status: 'active', openTime: '08:00', closeTime: '20:00', openDate: F.today() }),
      beforeDeactivate: b => {
        const cur = E.calc.patientStats([b.id]).current;
        return cur ? `สาขานี้ยังมีผู้เข้าพัก ${cur} คน ต้องย้ายสาขาหรือจำหน่ายออกก่อน` : null;
      },
      validate: (v, rec) => {
        const e = {};
        if ((v.lat == null) !== (v.lng == null)) e[v.lat == null ? 'lat' : 'lng'] = 'กรอกละติจูดและลองจิจูดให้ครบทั้งคู่';
        if (v.openTime && v.closeTime && v.openTime >= v.closeTime) e.closeTime = 'เวลาปิดต้องหลังเวลาเปิด';
        if (rec && v.status === 'inactive' && rec.status !== 'inactive' && E.calc.patientStats([rec.id]).current) e.status = 'ยังมีผู้เข้าพักในสาขานี้ ปิดใช้งานไม่ได้';
        return e;
      },
      beforeSave: v => { v.isActive = v.status !== 'inactive'; return v; },
      afterSave: () => { if (E.app.fillBranches) E.app.fillBranches(); },
      onRowClick: b => E.app.go('#/branches/' + b.id),
      columns: [
        { key: 'code', label: 'รหัส' },
        { key: 'name', label: 'ชื่อศูนย์', render: b => `<b>${esc(b.name)}</b><div class="small muted">${[b.district, b.province].filter(Boolean).map(esc).join(' · ')}</div>`, sort: b => b.name },
        { key: 'manager', label: 'ผู้จัดการสาขา', render: b => esc(F.personName(E.store.get('staff', b.managerStaffId))) },
        { key: 'beds', label: 'เตียง', align: 'right', render: b => F.int(counts(b).beds), sort: b => counts(b).beds },
        { key: 'occ', label: 'อัตราใช้เตียง', align: 'right', render: b => F.pct(E.calc.bedStats([b.id]).occupancyPct), sort: b => E.calc.bedStats([b.id]).occupancyPct || 0 },
        { key: 'cur', label: 'ผู้เข้าพัก', align: 'right', render: b => F.int(E.calc.patientStats([b.id]).current), sort: b => E.calc.patientStats([b.id]).current },
        { key: 'phone', label: 'โทรศัพท์' },
        { key: 'status', label: 'สถานะ', render: b => F.statusBadge('branchStatus', b.status), csv: b => F.statusText('branchStatus', b.status) }
      ],
      filters: [{ key: 'status', label: 'สถานะ', options: F.options(F.labels.branchStatus) }],
      onRefresh: api => drawCards(cards, api),
      toolbar: (bar, api) => {
        const b = E.ui.h('<button class="btn">เปรียบเทียบสาขา</button>');
        b.addEventListener('click', compare);
        bar.prepend(b);
        const seg = E.ui.h(`<div class="seg view-seg" role="group" aria-label="รูปแบบการแสดงผล"><button type="button" class="btn" data-v="cards">${E.icon('grid')}การ์ด</button><button type="button" class="btn" data-v="table">${E.icon('list')}ตาราง</button></div>`);
        const set = m => { view.mode = m; cards.hidden = m !== 'cards'; api.table().hidden = m !== 'table'; seg.querySelectorAll('button').forEach(x => { x.classList.toggle('on', x.dataset.v === m); x.setAttribute('aria-pressed', String(x.dataset.v === m)); }); };
        seg.querySelectorAll('button').forEach(x => x.addEventListener('click', () => set(x.dataset.v)));
        bar.prepend(seg);
        drawCards(cards, api); api.table().before(cards); set(view.mode);
      }
    });
  }

  function compare() {
    const F = E.fmt, C = E.calc;
    const rows = E.auth.allowedBranches().map(b => ({ b, c: counts(b), s: C.bedStats([b.id]), p: C.patientStats([b.id]), t: C.staffStats([b.id]), k: C.contractStats([b.id]) }));
    const money = E.auth.can('revenue', 'view');
    const lm = C.addYm(C.ym(F.today()), -1), lr = C.monthRange(lm);
    if (money) rows.forEach(r => { r.f = C.pnl([r.b.id], lr.from, lr.to); r.cp = C.costPerPatient([r.b.id], lr.from, lr.to); });
    const line = (label, fn, num = true) => `<tr><th style="text-align:left">${label}</th>${rows.map(r => `<td class="${num ? 'num' : ''}">${fn(r)}</td>`).join('')}</tr>`;
    const body = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th></th>${rows.map(r => `<th class="num">${esc(r.b.code)}<div class="small muted" style="font-weight:400">${esc(r.b.name)}</div></th>`).join('')}</tr></thead><tbody>
      ${line('สถานะ', r => F.statusBadge('branchStatus', r.b.status), false)}
      ${line('อาคาร / ชั้น / ห้อง', r => `${r.c.buildings} / ${r.c.floors} / ${r.c.rooms}`)}
      ${line('เตียงทั้งหมด', r => F.int(r.s.total))}
      ${line('เตียงว่าง', r => F.int(r.s.available))}
      ${line('เตียงที่ใช้งาน', r => F.int(r.s.occupied))}
      ${line('อัตราการใช้เตียง', r => F.pct(r.s.occupancyPct))}
      ${line('ผู้เข้าพักปัจจุบัน', r => F.int(r.p.current))}
      ${line('รอเข้าพัก / จองเตียง', r => `${r.p.waiting} / ${r.p.reserved}`)}
      ${line('ลูกค้า Home Care', r => F.int(r.p.homecareActive))}
      ${line('พนักงาน (ทำงาน)', r => F.int(r.t.active))}
      ${line('ผู้สูงอายุต่อผู้ดูแล 1 คน', r => r.t.carers ? (r.p.current / r.t.carers).toFixed(1) : '–')}
      ${money ? line('รายได้ตามสัญญา/เดือน (บาท)', r => F.money(r.k.monthlyRevenue)) : ''}
      ${money ? line('รายได้ตามสัญญาต่อเตียงที่ใช้งาน', r => r.s.occupied ? F.money(r.k.monthlyRevenue / r.s.occupied) : '–') : ''}
      ${money ? line(`รายรับ ${C.ymShort(lm)} (บาท)`, r => F.money(r.f.revenue)) : ''}
      ${money ? line(`ค่าใช้จ่าย ${C.ymShort(lm)} (บาท)`, r => F.money(r.f.expense)) : ''}
      ${money ? line(`กำไร (ขาดทุน) ${C.ymShort(lm)} ก่อนปันส่วน`, r => `<span class="${r.f.profit < 0 ? 'neg' : ''}">${F.money(r.f.profit)}</span>`) : ''}
      ${money ? line('ต้นทุนต่อผู้สูงอายุ/เดือน', r => r.cp.perMonth == null ? '–' : F.money(r.cp.perMonth)) : ''}
      ${money ? line('ยอดค้างชำระ (บาท)', r => F.money(C.aging([r.b.id]).total)) : ''}
      </tbody></table></div>${money ? `<p class="small muted">ตัวเลขการเงินเป็นของเดือน ${esc(C.ymLabel(lm))} (เดือนที่ปิดแล้ว) · รายละเอียดและการปันส่วนค่าใช้จ่ายส่วนกลางดูที่ <a href="#/finance">การเงินและต้นทุน</a></p>` : ''}`;
    E.ui.modal({ title: 'เปรียบเทียบผลการดำเนินงานแต่ละสาขา', body, size: 'lg' });
  }

  function detail(el, id) {
    const S = E.store, F = E.fmt, C = E.calc, A = E.auth, U = E.ui;
    const b = S.get('branches', id);
    if (!b || !A.allowedBranches().some(x => x.id === id)) { el.appendChild(U.empty('ไม่พบสาขา หรือไม่มีสิทธิ์ดูสาขานี้', 'กลับไปหน้ารายการ', () => E.app.go('#/branches'))); return; }
    const c = counts(b), s = C.bedStats([b.id]), p = C.patientStats([b.id]), t = C.staffStats([b.id]), k = C.contractStats([b.id]);
    const mgr = S.get('staff', b.managerStaffId);
    el.innerHTML = `
      <div class="page-head"><div><a href="#/branches" class="small">‹ รายการสาขา</a><h2>${esc(b.name)}</h2><div class="sub">${esc(b.code)} · ${F.statusBadge('branchStatus', b.status)}</div></div><div class="spacer"></div>
        <div class="row" id="acts"></div></div>
      <div class="grid grid-kpi">
        ${U.kpi('อาคาร / ชั้น / ห้อง', `${c.buildings} / ${c.floors} / ${c.rooms}`)}
        ${U.kpi('เตียงทั้งหมด', F.int(s.total), `ว่าง ${s.available} · จอง ${s.reserved} · ปิด ${s.maintenance + s.unavailable}`)}
        ${U.kpi('อัตราการใช้เตียง', F.pct(s.occupancyPct), `ใช้งาน ${s.occupied} จาก ${s.serviceable} เตียงพร้อมบริการ`, 'accent')}
        ${U.kpi('ผู้เข้าพักปัจจุบัน', F.int(p.current), `รอเข้าพัก ${p.waiting} · จอง ${p.reserved}`)}
        ${U.kpi('พนักงาน', F.int(t.total), `สายดูแล ${t.carers} คน`)}
        ${A.can('revenue', 'view') ? U.kpi('รายได้ตามสัญญา/เดือน', F.money(k.monthlyRevenue), `สัญญาที่มีผล ${k.active} ฉบับ (บาท)`) : ''}
      </div>
      <div class="grid grid-2" style="margin-top:16px">
        <div class="card card-pad"><div class="profile" style="margin-bottom:12px">${b.image ? `<img src="${esc(b.image)}" alt="" style="width:120px;height:80px;object-fit:cover;border-radius:8px">` : ''}<h3>ข้อมูลศูนย์</h3></div>
          <dl class="kv">
            <dt>ที่อยู่</dt><dd>${esc([b.address, b.subdistrict && (/^กรุงเทพ/.test(b.province) ? 'แขวง' : 'ต.') + b.subdistrict, b.district && (/^กรุงเทพ/.test(b.province) ? 'เขต' : 'อ.') + b.district, b.province, b.postcode].filter(Boolean).join(' '))}</dd>
            <dt>โทรศัพท์</dt><dd>${esc(b.phone || '–')}</dd><dt>อีเมล</dt><dd>${esc(b.email || '–')}</dd>
            <dt>ผู้จัดการสาขา</dt><dd>${mgr ? `${esc(F.fullName(mgr))} <span class="small muted">(${esc(mgr.phone)})</span>` : '–'}</dd>
            <dt>เริ่มดำเนินงาน</dt><dd>${F.date(b.openDate)}</dd><dt>เวลาเปิด–ปิด</dt><dd>${esc(b.openTime || '–')} – ${esc(b.closeTime || '–')} น.</dd>
            <dt>พิกัด GPS</dt><dd>${hasGps(b) ? `${b.lat}, ${b.lng} · <a href="${mapUrl(b)}" target="_blank" rel="noopener">เปิดใน Google Maps ↗</a>` : '–'}</dd>
            <dt>หมายเหตุ</dt><dd>${esc(b.note || '–')}</dd>
          </dl></div>
        <div class="card"><div class="card-head"><h3>ตำแหน่งบนแผนที่</h3></div><div class="card-pad" id="map"></div></div>
      </div>
      <div class="card" style="margin-top:16px"><div class="card-head"><h3>สรุปตามอาคารและชั้น</h3><div class="spacer"></div><a class="btn sm" href="#/rooms">ไปผังเตียง</a></div><div class="tbl-wrap" id="floors"></div></div>`;
    const mapEl = el.querySelector('#map');
    if (hasGps(b)) {
      const btn = U.h('<div><p class="small muted" style="margin-top:0">การแสดงแผนที่จะโหลดข้อมูลจาก Google Maps (ต้องต่ออินเทอร์เน็ต)</p><button class="btn">แสดงแผนที่</button></div>');
      btn.querySelector('button').addEventListener('click', () => { mapEl.innerHTML = `<iframe class="map-frame" loading="lazy" referrerpolicy="no-referrer" src="https://maps.google.com/maps?q=${b.lat},${b.lng}&z=15&output=embed" title="แผนที่"></iframe>`; });
      mapEl.appendChild(btn);
    } else mapEl.innerHTML = '<div class="empty small">ยังไม่ได้ระบุพิกัด GPS</div>';
    const rows = [];
    S.find('buildings', x => x.branchId === b.id).forEach(bd => S.find('floors', f => f.buildingId === bd.id).sort((a, z) => a.level - z.level).forEach(f => {
      const rooms = S.find('rooms', r => r.floorId === f.id && r.isActive !== false);
      const beds = S.find('beds', x => rooms.some(r => r.id === x.roomId) && x.isActive !== false);
      const st = st0 => beds.filter(x => x.status === st0).length;
      rows.push(`<tr><td>${esc(bd.name)}</td><td>${esc(f.name)}</td><td class="num">${rooms.length}</td><td class="num">${beds.length}</td><td class="num">${st('available')}</td><td class="num">${st('reserved')}</td><td class="num">${st('occupied')}</td><td class="num">${st('maintenance') + st('unavailable')}</td></tr>`);
    }));
    el.querySelector('#floors').innerHTML = rows.length ? `<table class="tbl"><thead><tr><th>อาคาร</th><th>ชั้น</th><th class="num">ห้อง</th><th class="num">เตียง</th><th class="num">ว่าง</th><th class="num">จอง</th><th class="num">ใช้งาน</th><th class="num">ปิด/ไม่พร้อม</th></tr></thead><tbody>${rows.join('')}</tbody></table>` : '<div class="empty">ยังไม่มีอาคาร — สร้างได้ที่เมนู "ห้องพักและเตียง"</div>';
    const acts = el.querySelector('#acts');
    if (A.can('branches', 'edit') && A.canEditBranch(b)) {
      const e = U.h('<button class="btn primary">แก้ไขข้อมูลสาขา</button>');
      e.addEventListener('click', () => {
        const form = U.form(fields(b, false), b);
        U.modal({ title: 'แก้ไขสาขา — ' + b.code, body: form, size: 'lg', footer: [{ label: 'ยกเลิก', onClick: m => m.close() }, { label: 'บันทึก', cls: 'primary', onClick: m => {
          const v = U.readForm(form);
          const errs = U.validate(fields(v, false), v);
          if (v.code && S.all('branches').some(x => x.id !== b.id && x.code === v.code)) errs.code = 'รหัสซ้ำ';
          if ((v.lat == null) !== (v.lng == null)) errs.lat = 'กรอกละติจูดและลองจิจูดให้ครบทั้งคู่';
          if (v.status === 'inactive' && b.status !== 'inactive' && p.current) errs.status = 'ยังมีผู้เข้าพักในสาขานี้ ปิดใช้งานไม่ได้';
          if (!U.showErrors(form, errs)) return;
          v.isActive = v.status !== 'inactive'; delete v.id;
          S.update('branches', b.id, v); m.close(); U.toast('บันทึกแล้ว');
          if (E.app.fillBranches) E.app.fillBranches();
          E.app.route();
        } }] });
      });
      acts.appendChild(e);
    }
  }

  E.app.register({ key: 'branches', phase: 1, render: (el, params) => params[0] ? detail(el, params[0]) : list(el) });
})(window.ECEMS);
