/* เมนู 13 — ผู้จำหน่าย: ทะเบียน, ประวัติการซื้อ, เปรียบเทียบราคาต่อสินค้า */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);

  function detail(s) {
    const S = E.store, F = E.fmt, C = E.calc, U = E.ui, A = E.auth;
    const st = C.supplierStats(s.id);
    const pos = S.all('purchase_orders').filter(p => p.supplierId === s.id && A.inScope(p.branchId)).sort((a, b) => b.orderDate.localeCompare(a.orderDate));
    const items = S.all('inventory_items').filter(i => i.supplierId === s.id);
    U.modal({
      title: `${s.code} ${s.name}`, size: 'lg',
      body: `<div class="grid grid-kpi" style="margin-bottom:12px">${U.kpi('ใบสั่งซื้อ', F.int(st.poCount), 'ใบ (ที่อนุมัติแล้ว)')}${U.kpi('มูลค่าสั่งซื้อรวม', F.money(st.total), 'บาท')}${U.kpi('รับสินค้าแล้ว', F.money(st.received), 'บาท')}${U.kpi('ส่งตรงเวลา', st.onTimePct == null ? '–' : F.pct(st.onTimePct), 'ของ PO ที่รับสินค้าแล้ว')}</div>
        <dl class="kv"><dt>ประเภทสินค้า/บริการ</dt><dd>${(s.categories || []).map(c => F.badge(c, 'teal')).join(' ') || '–'}</dd><dt>ผู้ติดต่อ</dt><dd>${esc(s.contactName || '–')} · ${esc(s.phone || '')} ${esc(s.email || '')}</dd>
        <dt>ที่อยู่</dt><dd>${esc(s.address || '–')}</dd><dt>เงื่อนไขการชำระเงิน</dt><dd>${esc(s.paymentTerms || '–')}</dd><dt>เลขผู้เสียภาษี</dt><dd>${esc(s.taxId || '–')}</dd>
        <dt>สินค้าที่เป็นผู้จำหน่ายหลัก</dt><dd>${items.map(i => esc(i.name)).join(', ') || '–'}</dd></dl>
        <h3 style="margin:14px 0 6px">ประวัติการสั่งซื้อ</h3>
        <table class="tbl"><thead><tr><th>วันที่</th><th>เลขที่</th><th>สาขา</th><th>สถานะ</th><th class="num">ยอดรวม</th></tr></thead><tbody>
        ${pos.slice(0, 30).map(p => `<tr><td>${F.date(p.orderDate)}</td><td>${esc(p.code)}</td><td>${esc((S.get('branches', p.branchId) || {}).code || '')}</td><td>${F.statusBadge('poStatus', p.status)}</td><td class="num">${F.money(p.total)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">ยังไม่มี</td></tr>'}</tbody></table>`
    });
  }

  function listTab(el) {
    const S = E.store, F = E.fmt, C = E.calc, A = E.auth;
    E.crud.mount(el, {
      module: 'suppliers', collection: 'suppliers', title: 'ทะเบียนผู้จำหน่าย', singular: 'ผู้จำหน่าย', branchScoped: false,
      subtitle: 'ใช้ร่วมทุกสาขา · ลบไม่ได้เมื่อมีใบขอซื้อ/ใบสั่งซื้ออ้างอิง (ให้ปิดใช้งานแทน)',
      canCreate: () => A.isHQ(), canEdit: () => A.isHQ(), canDelete: () => A.isHQ(), canDeactivate: () => A.isHQ(), inactiveValue: 'inactive', activeValue: 'active',
      defaults: () => ({ status: 'active', categories: [], paymentTerms: 'เครดิต 30 วัน' }),
      fields: () => [
        { key: 'code', label: 'Vendor ID', placeholder: 'เว้นว่างเพื่อสร้างอัตโนมัติ' },
        { key: 'name', label: 'ชื่อผู้จำหน่าย', required: true },
        { key: 'categories', label: 'ประเภทสินค้า/บริการ', type: 'custom', render: v => E.ui.h(`<div class="row">${F.labels.supplierCategory.map(c => `<label class="chk"><input type="checkbox" value="${esc(c)}" ${(v.categories || []).includes(c) ? 'checked' : ''}> ${esc(c)}</label>`).join('')}</div>`), read: el => [...el.querySelectorAll('input:checked')].map(i => i.value) },
        { key: 'contactName', label: 'ผู้ติดต่อ' }, { key: 'phone', label: 'โทรศัพท์', type: 'phone' }, { key: 'email', label: 'อีเมล', type: 'email' },
        { key: 'paymentTerms', label: 'เงื่อนไขการชำระเงิน', type: 'select', required: true, options: F.options(F.labels.paymentTerms) },
        { key: 'taxId', label: 'เลขประจำตัวผู้เสียภาษี (13 หลัก)' },
        { key: 'address', label: 'ที่อยู่', type: 'textarea' },
        { key: 'status', label: 'สถานะ', type: 'select', required: true, options: [{ value: 'active', label: 'ใช้งาน' }, { value: 'inactive', label: 'ปิดใช้งาน' }] },
        { key: 'note', label: 'หมายเหตุ', type: 'textarea' }
      ],
      validate: (v, r) => Object.assign(!(v.categories || []).length ? { categories: 'เลือกอย่างน้อย 1 ประเภท' } : {}, E.svc.supplierErrors(v, r)),
      columns: [
        { key: 'code', label: 'รหัส' }, { key: 'name', label: 'ผู้จำหน่าย', render: s => `<b>${esc(s.name)}</b><div class="small muted">${esc(s.contactName || '')} ${esc(s.phone || '')}</div>`, csv: s => s.name },
        { key: 'categories', label: 'ประเภท', render: s => (s.categories || []).map(c => F.badge(c, 'teal')).join(' '), csv: s => (s.categories || []).join(', ') },
        { key: 'paymentTerms', label: 'เงื่อนไขชำระ' },
        { key: 'po', label: 'PO', align: 'right', render: s => F.int(C.supplierStats(s.id).poCount), sort: s => C.supplierStats(s.id).poCount, csv: s => C.supplierStats(s.id).poCount },
        { key: 'total', label: 'มูลค่าสั่งซื้อ', align: 'right', render: s => F.money(C.supplierStats(s.id).total), sort: s => C.supplierStats(s.id).total, csv: s => C.supplierStats(s.id).total },
        { key: 'last', label: 'สั่งล่าสุด', render: s => F.date(C.supplierStats(s.id).lastDate), sort: s => C.supplierStats(s.id).lastDate },
        { key: 'status', label: 'สถานะ', render: s => s.status === 'inactive' ? F.badge('ปิดใช้งาน', 'muted') : F.badge('ใช้งาน', 'success') }
      ],
      filters: [{ key: 'cat', label: 'ประเภท', options: F.options(F.labels.supplierCategory), test: (s, v) => (s.categories || []).includes(v) }, { key: 'status', label: 'สถานะ', options: [{ value: 'active', label: 'ใช้งาน' }, { value: 'inactive', label: 'ปิดใช้งาน' }] }],
      searchFn: s => [s.code, s.name, s.contactName, s.phone, (s.categories || []).join(' ')].join(' '),
      rowActions: s => [{ label: 'ประวัติ', cls: 'ghost', onClick: () => detail(s) }]
    });
  }

  /* เปรียบเทียบราคาต่อสินค้าระหว่างผู้จำหน่าย (จาก PO ที่อนุมัติแล้ว) */
  function compareTab(el) {
    const S = E.store, F = E.fmt, C = E.calc, U = E.ui;
    el.appendChild(U.h('<p class="small muted">ราคาต่อหน่วยก่อน VAT จากใบสั่งซื้อที่อนุมัติแล้ว · ใช้ประกอบการเลือกผู้จำหน่ายและตรวจราคาก่อนสั่งซื้อ</p>'));
    const rows = S.all('inventory_items').map(it => {
      const h = C.priceHistory(it.id);
      if (!h.length) return null;
      const bySup = {}; h.forEach(x => { if (!bySup[x.supplierId] || x.date > bySup[x.supplierId].date) bySup[x.supplierId] = x; });
      const prices = h.map(x => x.price);
      return { it, h, last: h[0], min: Math.min(...prices), max: Math.max(...prices), avg: prices.reduce((s, x) => s + x, 0) / prices.length, bySup };
    }).filter(Boolean);
    el.appendChild(U.table({
      columns: [
        { key: 'name', label: 'สินค้า', render: r => `<b>${esc(r.it.name)}</b><div class="small muted">${esc(r.it.code)} · ${esc(F.labels.unit[r.it.unit] || r.it.unit)}</div>`, sort: r => r.it.name, csv: r => r.it.name },
        { key: 'last', label: 'ราคาล่าสุด', align: 'right', render: r => `${F.money(r.last.price)}<div class="small muted">${F.date(r.last.date)}</div>`, sort: r => r.last.price, csv: r => r.last.price },
        { key: 'min', label: 'ต่ำสุด', align: 'right', render: r => F.money(r.min), sort: r => r.min, csv: r => r.min },
        { key: 'max', label: 'สูงสุด', align: 'right', render: r => F.money(r.max), sort: r => r.max, csv: r => r.max },
        { key: 'avg', label: 'เฉลี่ย', align: 'right', render: r => F.money(r.avg), sort: r => r.avg, csv: r => F.round2(r.avg) },
        { key: 'chg', label: 'เปลี่ยนจากต่ำสุด', align: 'right', render: r => { const p = (r.last.price - r.min) / r.min * 100; return p > S.settings().priceAlertPct ? F.badge('+' + F.pct(p), 'danger') : p > 0 ? '+' + F.pct(p) : '–'; }, sort: r => (r.last.price - r.min) / r.min, csv: r => F.round2((r.last.price - r.min) / r.min * 100) },
        { key: 'sup', label: 'ราคาล่าสุดแยกผู้จำหน่าย', render: r => Object.entries(r.bySup).map(([sid, x]) => `<div class="small">${esc((S.get('suppliers', sid) || {}).name || '?')}: <b>${F.money(x.price)}</b> (${F.date(x.date)})</div>`).join(''), csv: r => Object.entries(r.bySup).map(([sid, x]) => `${(S.get('suppliers', sid) || {}).name}: ${x.price}`).join('; ') },
        { key: 'n', label: 'ครั้ง', align: 'right', render: r => r.h.length, sort: r => r.h.length }
      ],
      rows: () => rows, searchFn: r => r.it.name + ' ' + r.it.code, exportName: 'เปรียบเทียบราคา', defaultSort: 'name',
      filters: [{ key: 'cat', label: 'ประเภทสินค้า', options: F.options(F.labels.invCategory), test: (r, v) => r.it.category === v }],
      emptyText: 'ยังไม่มีประวัติราคาจากใบสั่งซื้อ'
    }));
  }

  function render(el, params) {
    const U = E.ui;
    el.appendChild(U.h('<div class="page-head"><div><h2>ผู้จำหน่าย</h2><div class="sub">ทะเบียนผู้จำหน่าย เงื่อนไขการชำระเงิน ประวัติการซื้อ และเปรียบเทียบราคา</div></div></div>'));
    el.appendChild(U.tabs([
      { key: 'list', label: 'ทะเบียนผู้จำหน่าย', render: listTab },
      { key: 'compare', label: 'เปรียบเทียบราคา', render: compareTab }
    ], E.app.pickTab('suppliers', params, 'list'), k => E.app.setTab('suppliers', k)));
  }
  E.suppliers = { detail };
  E.app.register({ key: 'suppliers', phase: 3, render });
})(window.ECEMS);
