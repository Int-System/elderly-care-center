/* เมนู 11 — คลังสินค้า (ยอดคงเหลือคำนวณจากรายการเคลื่อนไหว stock_movements เท่านั้น) */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const unitOf = it => E.fmt.labels.unit[it && it.unit] || (it && it.unit) || '';
  const brCode = id => (E.store.get('branches', id) || {}).code || '–';

  /* ---------- ฟอร์มรายการเคลื่อนไหว ---------- */
  const itemOptions = (filter) => E.store.all('inventory_items').filter(i => i.status !== 'inactive' && (!filter || filter(i))).sort((a, b) => a.code.localeCompare(b.code)).map(i => ({ value: i.id, label: `${i.code} ${i.name} (${unitOf(i)})` }));
  const branchOptions = () => E.auth.allowedBranches().filter(b => b.status === 'active' && E.auth.inScope(b.id)).map(b => ({ value: b.id, label: b.name }));
  const balHelp = v => v.itemId && v.branchId ? `คงเหลือปัจจุบัน: ${E.fmt.int(E.calc.balance(v.itemId, v.branchId))} ${unitOf(E.store.get('inventory_items', v.itemId))}` : '';

  function openMove(kind, preset = {}) {
    const S = E.store, F = E.fmt, V = E.svc, U = E.ui;
    const def = Object.assign({ branchId: U.branchOne(), date: F.today() }, preset);
    const titles = { in: 'รับสินค้าเข้า', out: 'เบิกสินค้าออก', transfer: 'โอนสินค้าระหว่างสาขา', adjust: 'ตรวจนับ / ปรับยอด' };
    const fields = v => [
      { key: 'itemId', label: 'สินค้า', type: 'select', required: true, options: () => itemOptions(), rebuild: true, full: true },
      { key: 'branchId', label: kind === 'transfer' ? 'สาขาต้นทาง' : 'สาขา', type: 'select', required: true, options: branchOptions, rebuild: true },
      ...(kind === 'transfer' ? [{ key: 'toBranchId', label: 'สาขาปลายทาง', type: 'select', required: true, options: () => E.store.all('branches').filter(b => b.status === 'active' && b.id !== v.branchId).map(b => ({ value: b.id, label: b.name })) }] : []),
      { key: 'info', label: 'ยอดคงเหลือ', type: 'display', display: x => esc(balHelp(x) || 'เลือกสินค้าและสาขา') },
      ...(kind === 'adjust' ? [{ key: 'counted', label: 'จำนวนที่นับได้จริง', type: 'number', required: true, min: 0 }]
        : [{ key: 'qty', label: 'จำนวน', type: 'number', required: true, min: 0.001 }]),
      ...(kind === 'in' ? [
        { key: 'lot', label: 'Lot / Batch', placeholder: 'เช่น L2601-01' },
        { key: 'expiryDate', label: 'วันหมดอายุ', type: 'date' },
        { key: 'unitCost', label: 'ราคาต่อหน่วย (บาท)', type: 'money', min: 0, placeholder: 'เว้นว่าง = ราคามาตรฐาน' },
        { key: 'date', label: 'วันที่รับ', type: 'date', required: true }
      ] : []),
      { key: 'note', label: kind === 'adjust' ? 'เหตุผลการปรับยอด' : kind === 'out' ? 'เบิกไปใช้ที่/วัตถุประสงค์' : 'หมายเหตุ', required: kind === 'adjust' || kind === 'out', full: true }
    ];
    U.formModal({
      title: titles[kind], fields, values: def, size: 'md',
      intro: kind === 'out' ? '<p class="small muted">ระบบตัดล็อตที่หมดอายุก่อนออกก่อน (FEFO) อัตโนมัติ และไม่ให้เบิกเกินยอดคงเหลือ</p>' : '',
      onSave: v => {
        if (kind === 'in') V.receiveStock(v);
        if (kind === 'out') V.consumeStock(Object.assign({ type: 'out' }, v));
        if (kind === 'transfer') V.transferStock({ itemId: v.itemId, fromBranchId: v.branchId, toBranchId: v.toBranchId, qty: v.qty, note: v.note });
        if (kind === 'adjust') { const r = V.adjustStock(v); if (!r) U.toast('ยอดตรงกับระบบ ไม่ต้องปรับ', 'info'); }
        U.toast('บันทึกแล้ว');
        E.app.route();
      }
    });
  }

  /* บัตรคุมสินค้า (Stock card) พร้อมยอดคงเหลือสะสม */
  function stockCard(itemId, branchId) {
    const S = E.store, F = E.fmt, U = E.ui;
    const it = S.get('inventory_items', itemId);
    let bal = 0;
    const rows = S.all('stock_movements').filter(m => m.itemId === itemId && m.branchId === branchId).sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || '').localeCompare(b.createdAt || ''))
      .map(m => { bal += Number(m.qty); return Object.assign({}, m, { bal: Math.round(bal * 1000) / 1000 }); }).reverse();
    const lots = E.calc.lots(itemId, branchId);
    const body = U.h(`<div><div class="kv"><dt>สินค้า</dt><dd><b>${esc(it.code)} ${esc(it.name)}</b></dd><dt>สาขา</dt><dd>${esc((S.get('branches', branchId) || {}).name || '')}</dd>
      <dt>คงเหลือ</dt><dd><b>${F.int(E.calc.balance(itemId, branchId))}</b> ${esc(unitOf(it))} · ขั้นต่ำ ${F.int(it.minQty)} · มูลค่า ${F.money(E.calc.balance(itemId, branchId) * it.unitCost)} บาท</dd>
      <dt>ล็อตคงเหลือ</dt><dd>${lots.length ? lots.map(l => `${esc(l.lot)}: ${F.int(l.qty)}${l.expiry ? ` (หมดอายุ ${F.date(l.expiry)})` : ''}`).join(' · ') : '–'}</dd></div></div>`);
    body.appendChild(U.table({
      columns: [
        { key: 'date', label: 'วันที่', render: m => F.date(m.date), sort: m => m.date },
        { key: 'type', label: 'รายการ', render: m => F.statusBadge('moveType', m.type), csv: m => F.statusText('moveType', m.type) },
        { key: 'lot', label: 'Lot' },
        { key: 'in', label: 'รับ', align: 'right', render: m => m.qty > 0 ? F.int(m.qty) : '', csv: m => m.qty > 0 ? m.qty : '' },
        { key: 'out', label: 'จ่าย', align: 'right', render: m => m.qty < 0 ? F.int(-m.qty) : '', csv: m => m.qty < 0 ? -m.qty : '' },
        { key: 'bal', label: 'คงเหลือ', align: 'right', render: m => `<b>${F.int(m.bal)}</b>`, csv: m => m.bal },
        { key: 'note', label: 'หมายเหตุ', render: m => esc(m.note || '') + (m.by ? `<div class="small muted">${esc(m.by)}</div>` : '') }
      ], rows: () => rows, pageSize: 10, searchFn: false, exportName: `บัตรคุมสินค้า_${it.code}_${brCode(branchId)}`, sortable: false
    }));
    U.modal({ title: 'บัตรคุมสินค้า (Stock Card)', body, size: 'xl' });
  }

  function render(el, params) {
    const S = E.store, F = E.fmt, C = E.calc, U = E.ui, A = E.auth;
    const ids = A.scopeIds();
    const edit = A.can('inventory', 'edit');
    const rows = C.stockRows(ids);
    const low = C.lowStock(ids), exp = C.expiringLots(ids);
    const head = U.h(`<div><div class="page-head"><div><h2>คลังสินค้า</h2><div class="sub">ยอดคงเหลือคำนวณจากรายการรับ–เบิก–โอน–ปรับยอดทั้งหมด (ไม่แก้ตัวเลขตรง ๆ)</div></div><div class="spacer"></div><div class="row acts"></div></div>
      ${U.kpis([
        ['รายการสินค้า', F.int(S.all('inventory_items').filter(i => i.status !== 'inactive').length), `${rows.length} รายการ × สาขา ที่มีสต็อก`, 'accent'],
        ['มูลค่าสินค้าคงคลัง', F.baht(C.inventoryValue(ids)), 'Σ คงเหลือ × ราคาต่อหน่วย', 'accent'],
        ['สินค้าใกล้หมด', F.int(low.length), 'คงเหลือ ≤ จำนวนขั้นต่ำ', low.length ? 'warn' : ''],
        ['ล็อตใกล้หมดอายุ / หมดอายุ', F.int(exp.length), `ภายใน ${S.settings().expiryWarnDays} วัน`]
      ])}</div>`);
    el.appendChild(head);
    if (edit) {
      [['in', '+ รับเข้า', 'primary'], ['out', 'เบิกออก', ''], ['transfer', 'โอนระหว่างสาขา', ''], ['adjust', 'ตรวจนับ/ปรับยอด', '']].forEach(([k, l, c]) => {
        const b = U.h(`<button class="btn ${c}">${l}</button>`); b.addEventListener('click', () => openMove(k)); head.querySelector('.acts').appendChild(b);
      });
    }
    const cats = F.options(F.labels.invCategory);
    const brFilter = ids && ids.length === 1 ? [] : [{ key: 'branchId', label: 'สาขา', options: A.allowedBranches().filter(b => !ids || ids.includes(b.id)).map(b => ({ value: b.id, label: b.code })) }];
    el.appendChild(U.tabs([
      { key: 'stock', label: 'ยอดคงเหลือ', render: b => b.appendChild(U.table({
        columns: [
          { key: 'code', label: 'รหัส', render: r => esc(r.item.code), sort: r => r.item.code, csv: r => r.item.code },
          { key: 'name', label: 'สินค้า', render: r => `<b>${esc(r.item.name)}</b><div class="small muted">${esc(r.item.category)}</div>`, sort: r => r.item.name, csv: r => r.item.name },
          { key: 'branch', label: 'สาขา', render: r => esc(brCode(r.branchId)), csv: r => brCode(r.branchId) },
          { key: 'qty', label: 'คงเหลือ', align: 'right', render: r => `<b>${F.int(r.qty)}</b> ${esc(unitOf(r.item))}`, sort: r => r.qty, csv: r => r.qty },
          { key: 'min', label: 'ขั้นต่ำ', align: 'right', render: r => F.int(r.item.minQty), sort: r => r.item.minQty, csv: r => r.item.minQty },
          { key: 'cost', label: 'ราคา/หน่วย', align: 'right', render: r => F.money(r.item.unitCost), sort: r => r.item.unitCost, csv: r => r.item.unitCost },
          { key: 'value', label: 'มูลค่า', align: 'right', render: r => F.money(r.value), sort: r => r.value, csv: r => F.round2(r.value) },
          { key: 'exp', label: 'หมดอายุใกล้สุด', render: r => !r.nearestExpiry ? '–' : F.date(r.nearestExpiry) + (r.nearestExpiry < F.today() ? ' ' + F.badge('หมดอายุ', 'danger') : F.daysBetween(F.today(), r.nearestExpiry) <= S.settings().expiryWarnDays ? ' ' + F.badge('ใกล้หมดอายุ', 'warn') : ''), sort: r => r.nearestExpiry || '9999', csv: r => r.nearestExpiry },
          { key: 'st', label: 'สถานะ', render: r => r.qty <= 0 ? F.badge('หมด', 'danger') : r.qty <= r.item.minQty ? F.badge('ใกล้หมด', 'warn') : F.badge('ปกติ', 'success'), sort: r => r.qty / (r.item.minQty || 1), csv: r => r.qty <= r.item.minQty ? 'ใกล้หมด' : 'ปกติ' }
        ],
        rows: () => C.stockRows(ids), searchFn: r => r.item.code + ' ' + r.item.name + ' ' + r.item.category,
        filters: [{ key: 'category', label: 'หมวด', options: cats, test: (r, v) => r.item.category === v },
          { key: 'level', label: 'สถานะ', options: [{ value: 'low', label: 'ใกล้หมด/หมด' }, { value: 'ok', label: 'ปกติ' }], test: (r, v) => v === 'low' ? r.qty <= r.item.minQty : r.qty > r.item.minQty }, ...brFilter],
        exportName: 'ยอดคงเหลือสินค้า', defaultSort: 'code', onRowClick: r => stockCard(r.item.id, r.branchId),
        actions: r => edit ? [{ label: 'รับเข้า', onClick: () => openMove('in', { itemId: r.item.id, branchId: r.branchId }) }, { label: 'เบิก', onClick: () => openMove('out', { itemId: r.item.id, branchId: r.branchId }) }, { label: 'บัตรคุม', cls: 'ghost', onClick: () => stockCard(r.item.id, r.branchId) }] : [{ label: 'บัตรคุม', cls: 'ghost', onClick: () => stockCard(r.item.id, r.branchId) }]
      })) },
      { key: 'moves', label: 'ประวัติการเคลื่อนไหว', render: b => b.appendChild(U.table({
        columns: [
          { key: 'date', label: 'วันที่', render: m => F.date(m.date), sort: m => m.date + (m.createdAt || ''), csv: m => m.date },
          { key: 'type', label: 'ประเภท', render: m => F.statusBadge('moveType', m.type), csv: m => F.statusText('moveType', m.type) },
          { key: 'item', label: 'สินค้า', render: m => esc((S.get('inventory_items', m.itemId) || {}).name || '–'), sort: m => (S.get('inventory_items', m.itemId) || {}).name, csv: m => (S.get('inventory_items', m.itemId) || {}).name },
          { key: 'branch', label: 'สาขา', render: m => esc(brCode(m.branchId)), csv: m => brCode(m.branchId) },
          { key: 'lot', label: 'Lot', render: m => esc(m.lot || '-') + (m.expiryDate ? `<div class="small muted">หมดอายุ ${F.date(m.expiryDate)}</div>` : '') },
          { key: 'qty', label: 'จำนวน', align: 'right', render: m => `<b style="color:${m.qty < 0 ? 'var(--warn)' : 'var(--success)'}">${m.qty > 0 ? '+' : ''}${F.int(m.qty)}</b> ${esc(unitOf(S.get('inventory_items', m.itemId)))}`, sort: m => m.qty, csv: m => m.qty },
          { key: 'value', label: 'มูลค่า', align: 'right', render: m => F.money(Math.abs(m.qty) * (m.unitCost || 0)), csv: m => F.round2(Math.abs(m.qty) * (m.unitCost || 0)) },
          { key: 'note', label: 'รายละเอียด', render: m => esc(m.note || '') + (m.by ? `<div class="small muted">${esc(m.by)}</div>` : '') }
        ],
        rows: () => S.all('stock_movements').filter(m => !ids || ids.includes(m.branchId)),
        searchFn: m => ((S.get('inventory_items', m.itemId) || {}).name || '') + ' ' + (m.note || '') + ' ' + (m.lot || ''),
        filters: [{ key: 'type', label: 'ประเภท', options: F.options(F.labels.moveType) }, ...brFilter,
          { key: 'cat', label: 'หมวด', options: cats, test: (m, v) => (S.get('inventory_items', m.itemId) || {}).category === v }],
        exportName: 'ประวัติการเคลื่อนไหวสินค้า', defaultSort: 'date', defaultDir: 'desc', pageSize: 20
      })) },
      { key: 'lots', label: 'ล็อตและวันหมดอายุ', render: b => {
        b.appendChild(U.h(`<p class="small muted">แสดงล็อตที่ยังมีของคงเหลือ เรียงตามวันหมดอายุ — เตือนล่วงหน้า ${S.settings().expiryWarnDays} วัน (ตั้งค่าได้)</p>`));
        b.appendChild(U.table({
          columns: [
            { key: 'exp', label: 'วันหมดอายุ', render: l => l.expiry ? F.date(l.expiry) : '–', sort: l => l.expiry || '9999', csv: l => l.expiry },
            { key: 'left', label: 'เหลือ (วัน)', align: 'right', render: l => { if (!l.expiry) return '–'; const d = F.daysBetween(F.today(), l.expiry); return d < 0 ? F.badge('หมดอายุแล้ว', 'danger') : d <= S.settings().expiryWarnDays ? F.badge(d + ' วัน', 'warn') : d; }, sort: l => l.expiry ? F.daysBetween(F.today(), l.expiry) : 99999, csv: l => l.expiry ? F.daysBetween(F.today(), l.expiry) : '' },
            { key: 'item', label: 'สินค้า', render: l => esc((S.get('inventory_items', l.itemId) || {}).name || ''), csv: l => (S.get('inventory_items', l.itemId) || {}).name },
            { key: 'lot', label: 'Lot' },
            { key: 'branch', label: 'สาขา', render: l => esc(brCode(l.branchId)), csv: l => brCode(l.branchId) },
            { key: 'qty', label: 'คงเหลือ', align: 'right', render: l => `${F.int(l.qty)} ${esc(unitOf(S.get('inventory_items', l.itemId)))}`, sort: l => l.qty, csv: l => l.qty }
          ],
          rows: () => Object.values(C.stockIndex().lots).filter(l => l.qty > 0.0001 && l.expiry && (!ids || ids.includes(l.branchId))),
          filters: [{ key: 'w', label: 'ช่วง', value: 'warn', options: [{ value: 'warn', label: 'ใกล้หมดอายุ/หมดอายุ' }], test: (l) => F.daysBetween(F.today(), l.expiry) <= S.settings().expiryWarnDays }, ...brFilter],
          searchFn: l => ((S.get('inventory_items', l.itemId) || {}).name || '') + ' ' + l.lot,
          exportName: 'ล็อตและวันหมดอายุ', defaultSort: 'exp',
          actions: l => edit ? [{ label: 'เบิกออก/ทำลาย', cls: 'ghost', onClick: () => openMove('out', { itemId: l.itemId, branchId: l.branchId, qty: l.qty, note: l.expiry < F.today() ? `ทำลายสินค้าหมดอายุ ล็อต ${l.lot}` : '' }) }] : []
        }));
      } },
      { key: 'items', label: 'ทะเบียนสินค้า', render: b => E.crud.mount(b, {
        module: 'inventory', collection: 'inventory_items', title: 'ทะเบียนสินค้า', singular: 'สินค้า', branchScoped: false,
        subtitle: 'ข้อมูลหลักของสินค้า (ใช้ร่วมทุกสาขา) — ยอดคงเหลือแยกตามสาขาอยู่ที่แท็บ "ยอดคงเหลือ"',
        canCreate: () => edit, canEdit: () => edit, canDelete: () => edit, canDeactivate: () => edit, inactiveValue: 'inactive', activeValue: 'active',
        defaults: () => ({ category: 'ยา', unit: 'tablet', minQty: 10, unitCost: 0, status: 'active' }),
        fields: () => [
          { key: 'code', label: 'รหัสสินค้า (Item Code)', placeholder: 'เว้นว่างเพื่อสร้างอัตโนมัติ' },
          { key: 'name', label: 'ชื่อสินค้า', required: true },
          { key: 'category', label: 'ประเภทสินค้า', type: 'select', required: true, options: cats },
          { key: 'unit', label: 'หน่วยนับ', type: 'select', required: true, options: Object.entries(F.labels.unit).filter(([k]) => !['month', 'day', 'hour', 'shift', 'visit'].includes(k)).map(([value, label]) => ({ value, label })) },
          { key: 'minQty', label: 'จำนวนขั้นต่ำ (ต่อสาขา)', type: 'number', required: true, min: 0 },
          { key: 'unitCost', label: 'ราคาต่อหน่วย (บาท)', type: 'money', required: true, min: 0 },
          { key: 'supplierId', label: 'ผู้จำหน่ายหลัก', type: 'select', options: () => E.store.all('suppliers').filter(s => s.status !== 'inactive').map(s => ({ value: s.id, label: s.name })), help: 'จากทะเบียนผู้จำหน่าย (เมนู 13)' },
          { key: 'storage', label: 'ที่จัดเก็บ' },
          { key: 'note', label: 'หมายเหตุ', type: 'textarea' }
        ],
        columns: [
          { key: 'code', label: 'รหัส' }, { key: 'name', label: 'ชื่อสินค้า' }, { key: 'category', label: 'ประเภท' },
          { key: 'unit', label: 'หน่วย', render: i => esc(unitOf(i)) },
          { key: 'minQty', label: 'ขั้นต่ำ', align: 'right' }, { key: 'unitCost', label: 'ราคา/หน่วย', align: 'right', render: i => F.money(i.unitCost) },
          { key: 'total', label: 'คงเหลือรวม', align: 'right', render: i => F.int(C.stockRows(ids).filter(r => r.item.id === i.id).reduce((s, r) => s + r.qty, 0)) },
          { key: 'supplierId', label: 'ผู้จำหน่าย', render: i => esc((E.store.get('suppliers', i.supplierId) || {}).name || i.supplierName || '–'), csv: i => (E.store.get('suppliers', i.supplierId) || {}).name || i.supplierName || '' },
          { key: 'status', label: 'สถานะ', render: i => i.status === 'inactive' ? F.badge('ปิดใช้งาน', 'muted') : F.badge('ใช้งาน', 'success') }
        ],
        filters: [{ key: 'category', label: 'ประเภท', options: cats }]
      }) }
    ], E.app.pickTab('inventory', params, 'stock'), k => E.app.setTab('inventory', k)));
  }

  E.inventory = { openMove, stockCard };
  E.app.register({ key: 'inventory', phase: 2, render });
})(window.ECEMS);
