/* เมนู 10 — อุปกรณ์และเครื่องมือทางการแพทย์ */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const brName = id => (E.store.get('branches', id) || {}).name || '–';
  const brCode = id => (E.store.get('branches', id) || {}).code || '–';

  function logForm(eq, type) {
    const F = E.fmt, U = E.ui, V = E.svc;
    U.formModal({
      title: `${type === 'repair' ? 'บันทึกการซ่อม' : 'บันทึกการบำรุงรักษา'} — ${eq.name}`, size: 'md',
      values: { date: F.today(), statusAfter: type === 'repair' ? 'active' : eq.status, nextMaintenance: type === 'maintenance' ? F.addDays(F.today(), 180) : eq.nextMaintenance, cost: 0 },
      fields: [
        { key: 'date', label: 'วันที่', type: 'date', required: true },
        { key: 'cost', label: 'ค่าใช้จ่าย (บาท)', type: 'money', min: 0, help: 'มากกว่า 0 จะลงเป็นค่าใช้จ่ายหมวด "ค่าอุปกรณ์" ของสาขาอัตโนมัติ' },
        { key: 'vendor', label: 'ผู้ให้บริการ/ร้านซ่อม' },
        { key: 'statusAfter', label: 'สถานะหลังดำเนินการ', type: 'select', required: true, options: F.options(F.labels.equipmentStatus) },
        { key: 'nextMaintenance', label: 'กำหนดบำรุงรักษาครั้งถัดไป', type: 'date' },
        { key: 'detail', label: 'รายละเอียด', type: 'textarea', required: true }
      ],
      onSave: v => { V.equipmentLog(eq.id, Object.assign({ type }, v)); U.toast('บันทึกแล้ว' + (v.cost > 0 ? ' และลงค่าใช้จ่ายอัตโนมัติ' : '')); E.app.route(); }
    });
  }
  function transferForm(eq) {
    const U = E.ui;
    U.formModal({
      title: `โอนย้ายอุปกรณ์ — ${eq.name}`, size: 'md', values: {},
      fields: [
        { key: 'from', label: 'จากสาขา', type: 'display', display: () => esc(brName(eq.branchId)) },
        { key: 'toBranchId', label: 'ไปสาขา', type: 'select', required: true, options: () => E.store.all('branches').filter(b => b.status === 'active' && b.id !== eq.branchId).map(b => ({ value: b.id, label: b.name })) },
        { key: 'note', label: 'เหตุผล', type: 'textarea', required: true }
      ],
      onSave: v => { E.svc.transferEquipment(eq.id, v.toBranchId, v.note); U.toast('โอนย้ายแล้ว'); E.app.route(); }
    });
  }
  function statusForm(eq) {
    const F = E.fmt, U = E.ui;
    U.formModal({
      title: `เปลี่ยนสถานะ — ${eq.name}`, size: 'md', values: { status: eq.status },
      fields: [
        { key: 'status', label: 'สถานะใหม่', type: 'select', required: true, options: F.options(F.labels.equipmentStatus) },
        { key: 'note', label: 'รายละเอียด/อาการ', type: 'textarea', required: true }
      ],
      onSave: v => { E.svc.setEquipmentStatus(eq.id, v.status, v.note); U.toast('อัปเดตสถานะแล้ว'); E.app.route(); }
    });
  }
  function history(eq) {
    const S = E.store, F = E.fmt, U = E.ui;
    const body = U.h(`<div><div class="kv"><dt>อุปกรณ์</dt><dd><b>${esc(eq.code)} ${esc(eq.name)}</b> (${esc(eq.type)}) × ${F.int(eq.qty)}</dd>
      <dt>สาขา</dt><dd>${esc(brName(eq.branchId))} · ${esc(eq.location || '')}</dd><dt>สถานะ</dt><dd>${F.statusBadge('equipmentStatus', eq.status)}</dd>
      <dt>ประกันถึง</dt><dd>${F.date(eq.warrantyEnd)}</dd><dt>บำรุงรักษา</dt><dd>ล่าสุด ${F.date(eq.lastMaintenance)} · ครั้งถัดไป ${F.date(eq.nextMaintenance)}</dd></div></div>`);
    body.appendChild(U.table({
      columns: [
        { key: 'date', label: 'วันที่', render: l => F.date(l.date), sort: l => l.date },
        { key: 'type', label: 'ประเภท', render: l => F.statusBadge('equipmentLogType', l.type), csv: l => F.statusText('equipmentLogType', l.type) },
        { key: 'detail', label: 'รายละเอียด', render: l => esc(l.detail) + (l.vendor ? `<div class="small muted">${esc(l.vendor)}</div>` : '') },
        { key: 'cost', label: 'ค่าใช้จ่าย', align: 'right', render: l => l.cost ? F.money(l.cost) : '–', csv: l => l.cost },
        { key: 'by', label: 'ผู้บันทึก' }
      ], rows: () => S.all('equipment_logs').filter(l => l.equipmentId === eq.id), defaultSort: 'date', defaultDir: 'desc', searchFn: false, pageSize: 10, exportName: 'ประวัติอุปกรณ์_' + eq.code
    }));
    U.modal({ title: 'ประวัติอุปกรณ์', body, size: 'xl' });
  }

  function render(el, params) {
    const S = E.store, F = E.fmt, C = E.calc, U = E.ui, A = E.auth;
    const ids = A.scopeIds(), edit = A.can('equipment', 'edit');
    const st = C.equipmentStats(ids), set = S.settings(), today = F.today();
    const editable = eq => edit && (A.isHQ() || eq.branchId === A.user().branchId);
    const tabs = U.tabs([
      { key: 'list', label: 'ทะเบียนอุปกรณ์', render: b => {
        b.appendChild(U.h(U.kpis([
          ['อุปกรณ์ทั้งหมด', F.int(st.items) + ' รายการ', `${F.int(st.units)} ชิ้น (ไม่รวมที่จำหน่ายออก)`, 'accent'],
          ['มูลค่าตามราคาซื้อ', F.baht(st.value), ''],
          ['ชำรุด / ส่งซ่อม', `${st.broken} / ${st.repair}`, 'รายการ', st.broken ? 'warn' : ''],
          ['ถึงกำหนดบำรุงรักษา', F.int(st.maintDue.length), `ภายใน ${set.maintenanceWarnDays} วัน`],
          ['ใกล้หมดประกัน', F.int(st.warranty.length), `ภายใน ${set.warrantyWarnDays} วัน`]
        ])));
        const host = U.h('<div></div>'); b.appendChild(host);
        E.crud.mount(host, {
          module: 'equipment', collection: 'equipment', title: 'ทะเบียนอุปกรณ์', singular: 'อุปกรณ์',
          rows: () => C.equipment(ids),
          canEdit: editable, canDelete: editable, canDeactivate: editable, inactiveValue: 'disposed', activeValue: 'active',
          defaults: () => ({ branchId: U.branchOne(), status: 'active', qty: 1, purchaseDate: today, type: 'อื่น ๆ' }),
          fields: v => [
            { key: 'code', label: 'รหัสอุปกรณ์', placeholder: 'เว้นว่างเพื่อสร้างอัตโนมัติ' },
            { key: 'name', label: 'ชื่ออุปกรณ์', required: true },
            { key: 'type', label: 'ประเภท', type: 'select', required: true, options: F.options(F.labels.equipmentTypes) },
            { key: 'qty', label: 'จำนวน', type: 'number', required: true, min: 1, step: 1 },
            { key: 'price', label: 'ราคาซื้อต่อหน่วย (บาท)', type: 'money', required: true, min: 0 },
            { key: 'purchaseDate', label: 'วันที่ซื้อ', type: 'date', required: true },
            { key: 'branchId', label: 'สาขาที่จัดเก็บ', type: 'select', required: true, options: () => A.allowedBranches().filter(b => b.status === 'active' || b.id === v.branchId).map(b => ({ value: b.id, label: b.name })), readonly: !!v.id, help: v.id ? 'เปลี่ยนสาขาด้วยปุ่ม "โอนย้าย" เพื่อเก็บประวัติ' : '' },
            { key: 'location', label: 'ตำแหน่งจัดเก็บ' },
            { key: 'serialNo', label: 'Serial No.' },
            { key: 'status', label: 'สถานะ', type: 'select', required: true, options: F.options(F.labels.equipmentStatus) },
            { key: 'warrantyEnd', label: 'วันหมดประกัน', type: 'date' },
            { key: 'vendor', label: 'ผู้จำหน่าย' },
            { key: 'lastMaintenance', label: 'บำรุงรักษาล่าสุด', type: 'date' },
            { key: 'nextMaintenance', label: 'บำรุงรักษาครั้งถัดไป', type: 'date' },
            { key: 'note', label: 'หมายเหตุ', type: 'textarea' }
          ],
          validate: (v, rec) => {
            const e = {};
            if (v.purchaseDate > today) e.purchaseDate = 'วันที่ซื้อต้องไม่เป็นวันในอนาคต';
            if (v.warrantyEnd && v.purchaseDate && v.warrantyEnd < v.purchaseDate) e.warrantyEnd = 'วันหมดประกันต้องไม่ก่อนวันที่ซื้อ';
            if (rec && rec.branchId !== v.branchId) e.branchId = 'ใช้ปุ่ม "โอนย้าย"';
            return e;
          },
          beforeSave: v => { v.isActive = v.status !== 'disposed'; return v; },
          rowActions: eq => editable(eq) && eq.status !== 'disposed' ? [
            { label: 'ซ่อม', onClick: () => logForm(eq, 'repair') },
            { label: 'บำรุงรักษา', onClick: () => logForm(eq, 'maintenance') },
            { label: 'โอนย้าย', onClick: () => transferForm(eq) },
            { label: 'สถานะ', onClick: () => statusForm(eq) },
            { label: 'ประวัติ', cls: 'ghost', onClick: () => history(eq) }
          ] : [{ label: 'ประวัติ', cls: 'ghost', onClick: () => history(eq) }],
          columns: [
            { key: 'code', label: 'รหัส' },
            { key: 'name', label: 'อุปกรณ์', render: e => `<b>${esc(e.name)}</b><div class="small muted">${esc(e.type)}</div>`, sort: e => e.name, csv: e => e.name },
            { key: 'branch', label: 'สาขา', render: e => esc(brCode(e.branchId)), csv: e => brCode(e.branchId) },
            { key: 'qty', label: 'จำนวน', align: 'right' },
            { key: 'price', label: 'ราคาซื้อ', align: 'right', render: e => F.money(e.price), csv: e => e.price },
            { key: 'warrantyEnd', label: 'ประกันถึง', render: e => !e.warrantyEnd ? '–' : F.date(e.warrantyEnd) + (e.warrantyEnd < today ? ' ' + F.badge('หมดประกัน', 'muted') : F.daysBetween(today, e.warrantyEnd) <= set.warrantyWarnDays ? ' ' + F.badge('ใกล้หมด', 'warn') : ''), sort: e => e.warrantyEnd || '9999', csv: e => e.warrantyEnd },
            { key: 'nextMaintenance', label: 'บำรุงรักษาครั้งถัดไป', render: e => !e.nextMaintenance ? '–' : F.date(e.nextMaintenance) + (e.status !== 'disposed' && e.nextMaintenance < today ? ' ' + F.badge('เลยกำหนด', 'danger') : e.status !== 'disposed' && F.daysBetween(today, e.nextMaintenance) <= set.maintenanceWarnDays ? ' ' + F.badge('ใกล้ถึง', 'warn') : ''), sort: e => e.nextMaintenance || '9999', csv: e => e.nextMaintenance },
            { key: 'status', label: 'สถานะ', render: e => F.statusBadge('equipmentStatus', e.status), csv: e => F.statusText('equipmentStatus', e.status) }
          ],
          filters: [
            { key: 'type', label: 'ประเภท', options: F.options(F.labels.equipmentTypes) },
            { key: 'status', label: 'สถานะ', options: F.options(F.labels.equipmentStatus) },
            { key: 'alert', label: 'เตือน', options: [{ value: 'maint', label: 'ถึงกำหนดบำรุงรักษา' }, { value: 'warranty', label: 'ใกล้หมดประกัน' }, { value: 'broken', label: 'ชำรุด/ส่งซ่อม' }],
              test: (e, v) => v === 'maint' ? st.maintDue.some(x => x.id === e.id) : v === 'warranty' ? st.warranty.some(x => x.id === e.id) : ['broken', 'repair'].includes(e.status) },
            ...(ids && ids.length === 1 ? [] : [{ key: 'branchId', label: 'สาขา', options: A.allowedBranches().filter(b => !ids || ids.includes(b.id)).map(b => ({ value: b.id, label: b.code })) }])
          ]
        });
      } },
      { key: 'logs', label: 'ประวัติซ่อม/บำรุงรักษา/โอนย้าย', render: b => b.appendChild(U.table({
        columns: [
          { key: 'date', label: 'วันที่', render: l => F.date(l.date), sort: l => l.date, csv: l => l.date },
          { key: 'eq', label: 'อุปกรณ์', render: l => esc((S.get('equipment', l.equipmentId) || {}).name || '–'), csv: l => (S.get('equipment', l.equipmentId) || {}).name },
          { key: 'type', label: 'ประเภท', render: l => F.statusBadge('equipmentLogType', l.type), csv: l => F.statusText('equipmentLogType', l.type) },
          { key: 'branch', label: 'สาขา', render: l => esc(brCode(l.branchId)), csv: l => brCode(l.branchId) },
          { key: 'detail', label: 'รายละเอียด', render: l => esc(l.detail) },
          { key: 'cost', label: 'ค่าใช้จ่าย', align: 'right', render: l => l.cost ? F.money(l.cost) + (l.expenseId ? '<div class="small muted">ลงค่าใช้จ่ายแล้ว</div>' : '') : '–', sort: l => l.cost || 0, csv: l => l.cost }
        ],
        rows: () => S.all('equipment_logs').filter(l => !ids || ids.includes(l.branchId)),
        filters: [{ key: 'type', label: 'ประเภท', options: F.options(F.labels.equipmentLogType) }],
        footer: rows => `<tr><td colspan="5" class="right"><b>รวมค่าใช้จ่าย</b></td><td class="num"><b>${F.money(rows.reduce((s, l) => s + (l.cost || 0), 0))}</b></td></tr>`,
        defaultSort: 'date', defaultDir: 'desc', exportName: 'ประวัติอุปกรณ์'
      })) }
    ], E.app.pickTab('equipment', params, 'list'), k => E.app.setTab('equipment', k));
    el.appendChild(U.h('<div class="page-head"><div><h2>อุปกรณ์และเครื่องมือทางการแพทย์</h2><div class="sub">ซ่อม/บำรุงรักษาที่มีค่าใช้จ่ายลงเป็นค่าใช้จ่ายหมวด "ค่าอุปกรณ์" อัตโนมัติ · โอนย้ายระหว่างสาขาเก็บประวัติทุกครั้ง</div></div></div>'));
    el.appendChild(tabs);
  }

  E.app.register({ key: 'equipment', phase: 2, render });
})(window.ECEMS);
