/* เมนู 12 — อาหารและโภชนาการ: ตารางอาหาร, อาหารเฉพาะโรค/แพ้อาหาร, เมนูและสูตร, บันทึกการรับประทาน, ต้นทุนอาหาร */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];
  const st = { week: null, date: null, meal: null, month: null };
  const mondayOf = iso => { const d = E.fmt.parseISO(iso); const wd = (d.getDay() + 6) % 7; return E.fmt.addDays(iso, -wd); };

  /* ---------- ตารางอาหาร ---------- */
  function planForm(br, date, meal, plan) {
    const S = E.store, F = E.fmt, U = E.ui, C = E.calc;
    const dc = C.dietCounts(br), total = Object.values(dc).reduce((s, x) => s + x, 0);
    U.formModal({
      title: plan ? `แก้ไขรายการอาหาร ${F.labels.mealType[plan.meal]} ${F.date(plan.date)}` : `เพิ่มรายการอาหาร ${F.labels.mealType[meal]} ${F.date(date)}`, size: 'md',
      values: plan ? JSON.parse(JSON.stringify(plan)) : { date, meal, servings: total + 2, diet: 'อาหารปกติ' },
      intro: `<p class="small muted">ผู้เข้าพักปัจจุบัน ${total} คน: ${Object.entries(dc).map(([k, n]) => `${esc(k)} ${n}`).join(' · ') || '–'}</p>`,
      fields: v => [
        { key: 'diet', label: 'ประเภทอาหาร', type: 'select', required: true, options: F.options(F.labels.dietTypes), rebuild: true, help: 'จำนวนที่แนะนำ = ผู้เข้าพักที่ใช้อาหารประเภทนี้ + สำรอง 2 ที่' },
        { key: 'menuId', label: 'เมนู', type: 'select', required: true, options: () => S.all('menu_items').filter(m => m.status !== 'inactive' && (!v.diet || (m.diets || []).includes(v.diet))).sort((a, b) => (a.meal === v.meal ? 0 : 1) - (b.meal === v.meal ? 0 : 1)).map(m => ({ value: m.id, label: `${m.name} (${F.money(C.menuCostPerServing(m))}/ที่)${m.meal !== v.meal ? ' · เมนู' + F.labels.mealType[m.meal] : ''}` })) },
        { key: 'servings', label: 'จำนวนที่ต้องจัดเตรียม (ที่)', type: 'number', required: true, min: 1, step: 1, help: `แนะนำ ${(dc[v.diet] || 0) + 2} ที่` },
        { key: 'note', label: 'หมายเหตุ', type: 'textarea' }
      ],
      onSave: v => {
        delete v.id;
        if (plan) S.update('meal_plans', plan.id, v, { summary: `แก้ไขตารางอาหาร ${F.date(plan.date)}` });
        else S.insert('meal_plans', Object.assign(v, { branchId: br, status: 'planned', cost: 0 }), { summary: `เพิ่มตารางอาหาร ${F.date(date)} ${F.labels.mealType[meal]}` });
        U.toast('บันทึกแล้ว'); E.app.route();
      }
    });
  }
  function planDetail(pl) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth;
    const edit = A.can('food', 'edit');
    const menu = S.get('menu_items', pl.menuId) || {};
    const needs = E.svc.mealNeeds(pl);
    const short = needs.filter(n => n.qty > n.balance + 1e-9);
    const body = `<div class="kv"><dt>มื้อ</dt><dd>${F.labels.mealType[pl.meal]} ${F.date(pl.date)} · ${esc((S.get('branches', pl.branchId) || {}).name || '')}</dd>
      <dt>เมนู</dt><dd><b>${esc(menu.name || '–')}</b> (${esc(pl.diet || '')})</dd><dt>จำนวน</dt><dd>${F.int(pl.servings)} ที่</dd>
      <dt>สถานะ</dt><dd>${pl.status === 'prepared' ? F.badge('เบิกวัตถุดิบแล้ว', 'success') + ` ${esc(pl.preparedBy || '')}` : F.badge('วางแผน', 'info')}</dd>
      <dt>ต้นทุน</dt><dd>${pl.status === 'prepared' ? `<b>${F.money(pl.cost)}</b> บาท (จริง)` : `${F.money(needs.reduce((s, n) => s + n.cost, 0))} บาท (ประมาณการ)`}</dd></div>
      <table class="tbl" style="margin-top:10px"><thead><tr><th>วัตถุดิบ</th><th class="num">ต้องใช้</th><th class="num">คงเหลือในคลังสาขา</th><th class="num">ต้นทุน</th></tr></thead><tbody>
      ${needs.map(n => `<tr><td>${esc(n.item ? n.item.name : '?')}</td><td class="num">${F.round2(n.qty)} ${esc(F.labels.unit[n.item && n.item.unit] || '')}</td><td class="num" style="${pl.status !== 'prepared' && n.qty > n.balance ? 'color:var(--danger);font-weight:700' : ''}">${F.round2(n.balance)}</td><td class="num">${F.money(n.cost)}</td></tr>`).join('')}</tbody></table>
      ${pl.status !== 'prepared' && short.length ? `<div class="alert danger" style="margin-top:10px">วัตถุดิบไม่พอ ${short.length} รายการ — รับสินค้าเข้าคลังก่อน หรือลดจำนวนที่</div>` : ''}`;
    const footer = [{ label: 'ปิด', onClick: m => m.close() }];
    if (edit && pl.status !== 'prepared') {
      footer.unshift({ label: 'ลบ', cls: 'danger', onClick: async m => { if (!(await U.confirm('ลบรายการอาหารนี้?', { okLabel: 'ลบ', danger: true }))) return; S.remove('meal_plans', pl.id); m.close(); E.app.route(); } });
      footer.unshift({ label: 'แก้ไข', onClick: m => { m.close(); planForm(pl.branchId, pl.date, pl.meal, pl); } });
      footer.push({ label: 'เบิกวัตถุดิบ / จัดเตรียมแล้ว', cls: 'primary', onClick: m => { try { const r = E.svc.prepareMeal(pl.id); U.toast(`ตัดสต็อกวัตถุดิบแล้ว ต้นทุน ${F.money(r.cost)} บาท`); m.close(); E.app.route(); } catch (e) { U.toast(e.message, 'error', 6000); } } });
    }
    U.modal({ title: 'รายการอาหาร', body, footer, size: 'lg' });
  }
  function planTab(el) {
    const S = E.store, F = E.fmt, C = E.calc, U = E.ui, A = E.auth;
    const edit = A.can('food', 'edit');
    const br = U.branchOne(); if (!br) return;
    const wk = st.week || mondayOf(F.today());
    const dates = Array.from({ length: 7 }, (_, i) => F.addDays(wk, i));
    const bar = U.h('<div class="row" style="margin-bottom:12px"></div>');
    bar.appendChild(U.branchSelect(() => E.app.route()));
    const prev = U.h('<button class="btn sm">‹ สัปดาห์ก่อน</button>'); prev.addEventListener('click', () => { st.week = F.addDays(wk, -7); E.app.route(); });
    const next = U.h('<button class="btn sm">สัปดาห์ถัดไป ›</button>'); next.addEventListener('click', () => { st.week = F.addDays(wk, 7); E.app.route(); });
    bar.append(prev, U.h(`<b>${F.date(dates[0])} – ${F.date(dates[6])}</b>`), next, U.h('<div class="spacer"></div>'));
    if (edit) {
      const cp = U.h('<button class="btn">คัดลอกจากสัปดาห์ก่อน</button>');
      cp.addEventListener('click', async () => {
        const src = S.all('meal_plans').filter(p => p.branchId === br && p.date >= F.addDays(wk, -7) && p.date < wk);
        if (!src.length) return U.toast('สัปดาห์ก่อนไม่มีตารางอาหาร', 'warn');
        if (!(await U.confirm(`คัดลอก ${src.length} รายการไปสัปดาห์นี้ (ข้ามมื้อที่มีรายการอยู่แล้ว)? จำนวนที่จะปรับตามผู้เข้าพักปัจจุบัน`, { okLabel: 'คัดลอก' }))) return;
        const dc = C.dietCounts(br); let n = 0;
        src.forEach(p => { const d = F.addDays(p.date, 7); if (S.first('meal_plans', x => x.branchId === br && x.date === d && x.meal === p.meal && x.diet === p.diet)) return; S.insert('meal_plans', { branchId: br, date: d, meal: p.meal, menuId: p.menuId, diet: p.diet, servings: (p.diet === 'อาหารปกติ' ? Object.entries(dc).filter(([k]) => k !== 'อาหารปั่นทางสายยาง').reduce((s, [, x]) => s + x, 0) : (dc[p.diet] || 0)) + 2, status: 'planned', cost: 0 }, { audit: false, silent: true }); n++; });
        S.notify('meal_plans'); S.audit('copy', 'meal_plans', null, `คัดลอกตารางอาหาร ${n} รายการ`); U.toast(`คัดลอกแล้ว ${n} รายการ`); E.app.route();
      });
      bar.appendChild(cp);
    }
    el.appendChild(bar);
    const plans = S.all('meal_plans').filter(p => p.branchId === br && p.date >= dates[0] && p.date <= dates[6]);
    const today = F.today();
    let html = `<div class="card" style="overflow:auto"><table class="tbl roster meal-grid"><thead><tr><th class="sticky">มื้อ</th>${dates.map(d => `<th class="${d === today ? 'today' : ''}">${F.labels.weekday[F.weekdayOf(d)]} ${Number(d.slice(8))}/${Number(d.slice(5, 7))}</th>`).join('')}</tr></thead><tbody>`;
    MEALS.forEach(m => {
      html += `<tr><td class="sticky"><b>${F.labels.mealType[m]}</b></td>`;
      dates.forEach(d => {
        const ps = plans.filter(p => p.date === d && p.meal === m);
        html += `<td class="meal-cell">${ps.map(p => `<div class="meal-item ${p.status}" data-id="${p.id}"><b>${esc((S.get('menu_items', p.menuId) || {}).name || '?')}</b><div class="small muted">${esc(p.diet || '')} · ${p.servings} ที่${p.status === 'prepared' ? ' · ' + F.money(p.cost) : ''}</div></div>`).join('')}
          ${edit ? `<button class="btn sm ghost add" data-d="${d}" data-m="${m}">+</button>` : ''}</td>`;
      });
      html += '</tr>';
    });
    const dayCost = d => plans.filter(p => p.date === d && p.status === 'prepared').reduce((s, p) => s + p.cost, 0);
    html += `<tr class="sum"><td class="sticky"><b>ต้นทุนจริง</b></td>${dates.map(d => `<td class="num">${dayCost(d) ? F.money(dayCost(d)) : '–'}</td>`).join('')}</tr></tbody></table></div>`;
    const wrap = U.h(`<div>${html}<p class="small muted">สีเขียว = เบิกวัตถุดิบ/จัดเตรียมแล้ว (ตัดสต็อกและคิดต้นทุนจริง) · คลิกรายการเพื่อดูวัตถุดิบที่ต้องใช้เทียบกับคลัง</p></div>`);
    wrap.querySelectorAll('.meal-item').forEach(x => x.addEventListener('click', () => planDetail(S.get('meal_plans', x.dataset.id))));
    wrap.querySelectorAll('button.add').forEach(b => b.addEventListener('click', () => planForm(br, b.dataset.d, b.dataset.m)));
    el.appendChild(wrap);
  }

  function dietsTab(el) {
    const S = E.store, F = E.fmt, C = E.calc, U = E.ui, A = E.auth;
    const ids = A.scopeIds();
    const brs = A.allowedBranches().filter(b => b.status === 'active' && (!ids || ids.includes(b.id)));
    el.appendChild(U.h(`<div class="card card-pad" style="margin-bottom:12px"><h3>จำนวนผู้เข้าพักแยกประเภทอาหาร</h3><table class="tbl" style="margin-top:8px"><thead><tr><th>สาขา</th>${F.labels.dietTypes.map(d => `<th class="num">${esc(d)}</th>`).join('')}<th class="num">รวม</th></tr></thead><tbody>
      ${brs.map(b => { const dc = C.dietCounts(b.id); return `<tr><td>${esc(b.code)}</td>${F.labels.dietTypes.map(d => `<td class="num">${dc[d] || '–'}</td>`).join('')}<td class="num"><b>${Object.values(dc).reduce((s, x) => s + x, 0)}</b></td></tr>`; }).join('')}</tbody></table></div>`));
    const health = A.canViewHealth ? A.canViewHealth() : true;
    el.appendChild(U.table({
      columns: [
        { key: 'name', label: 'ผู้สูงอายุ', render: p => `<a href="#/patients/${p.id}">${esc(F.personName(p))}</a><div class="small muted">${esc(E.care.bedOf(p))}</div>`, sort: p => F.personName(p), csv: p => F.personName(p) },
        { key: 'diet', label: 'ประเภทอาหาร', render: p => F.badge(C.dietOf(p), C.dietOf(p) === 'อาหารปกติ' ? 'muted' : 'teal'), sort: p => C.dietOf(p), csv: p => C.dietOf(p) },
        { key: 'restr', label: 'ข้อจำกัดด้านอาหาร / แพ้อาหาร', render: p => health ? esc(p.dietRestrictions || '–') : '<span class="muted">จำกัดสิทธิ์</span>', csv: p => health ? p.dietRestrictions : '' },
        { key: 'food', label: 'แพ้อาหาร', render: p => p.foodAllergies && health ? F.badge(p.foodAllergies, 'danger') : '–', csv: p => health ? p.foodAllergies || '' : '' },
        { key: 'level', label: 'ระดับการช่วยเหลือตัวเอง', render: p => esc(p.careLevel || '–') }
      ],
      rows: () => S.all('patients').filter(p => p.status === 'admitted' && (!ids || ids.includes(p.branchId))),
      searchFn: p => F.personName(p) + ' ' + (p.dietRestrictions || '') + ' ' + C.dietOf(p),
      filters: [{ key: 'diet', label: 'ประเภทอาหาร', options: F.options(F.labels.dietTypes), test: (p, v) => C.dietOf(p) === v }],
      defaultSort: 'diet', exportName: 'อาหารเฉพาะโรคและการแพ้อาหาร'
    }));
  }

  function menusTab(el) {
    const S = E.store, F = E.fmt, C = E.calc, U = E.ui, A = E.auth;
    const edit = A.can('food', 'edit');
    const ingField = {
      key: 'ingredients', label: 'วัตถุดิบต่อ 1 ที่', type: 'custom', full: true,
      render: v => {
        const box = U.h('<div><table class="tbl addon-table"><thead><tr><th>วัตถุดิบ (จากคลังสินค้า)</th><th class="num">ปริมาณต่อที่</th><th></th></tr></thead><tbody></tbody></table><button type="button" class="btn sm">+ เพิ่มวัตถุดิบ</button></div>');
        const tb = box.querySelector('tbody');
        const opts = S.all('inventory_items').filter(i => i.category === 'อาหารและวัตถุดิบ' || i.category === 'เวชภัณฑ์').map(i => `<option value="${i.id}">${esc(i.name)} (${esc(F.labels.unit[i.unit] || '')})</option>`).join('');
        const add = (g = {}) => {
          const tr = U.h(`<tr><td><select><option value="">— เลือก —</option>${opts}</select></td><td><input type="number" min="0" step="any" style="width:110px;text-align:right" value="${g.qty == null ? '' : g.qty}"></td><td><button type="button" class="btn sm danger">ลบ</button></td></tr>`);
          tr.querySelector('select').value = g.itemId || '';
          tr.querySelector('button').addEventListener('click', () => tr.remove());
          tb.appendChild(tr);
        };
        (v.ingredients || []).forEach(add);
        if (!(v.ingredients || []).length) add();
        box.querySelector('button.btn.sm:not(.danger)').addEventListener('click', () => add());
        return box;
      },
      read: el => [...el.querySelectorAll('tbody tr')].map(tr => ({ itemId: tr.querySelector('select').value, qty: Number(tr.querySelector('input').value) })).filter(g => g.itemId && g.qty > 0)
    };
    const dietField = { key: 'diets', label: 'เหมาะกับอาหารประเภท', type: 'custom', full: true,
      render: v => U.h(`<div class="row">${F.labels.dietTypes.map(d => `<label class="chk"><input type="checkbox" value="${esc(d)}" ${(v.diets || []).includes(d) ? 'checked' : ''}> ${esc(d)}</label>`).join('')}</div>`),
      read: el => [...el.querySelectorAll('input:checked')].map(i => i.value) };
    E.crud.mount(el, {
      module: 'food', collection: 'menu_items', title: 'เมนูและสูตรอาหาร', singular: 'เมนู', branchScoped: false,
      subtitle: 'ต้นทุนต่อที่คำนวณจากราคาวัตถุดิบในคลังสินค้า · ใช้ร่วมทุกสาขา',
      canCreate: () => edit, canEdit: () => edit, canDelete: () => edit, canDeactivate: () => edit, inactiveValue: 'inactive', activeValue: 'active',
      defaults: () => ({ meal: 'lunch', diets: ['อาหารปกติ'], ingredients: [], status: 'active' }),
      fields: () => [
        { key: 'code', label: 'รหัสเมนู', placeholder: 'เว้นว่างเพื่อสร้างอัตโนมัติ' },
        { key: 'name', label: 'ชื่อเมนู', required: true },
        { key: 'meal', label: 'มื้อ', type: 'select', required: true, options: Object.entries(F.labels.mealType).map(([value, label]) => ({ value, label })) },
        dietField, ingField,
        { key: 'note', label: 'หมายเหตุ/วิธีปรุงสำหรับผู้สูงอายุ', type: 'textarea' }
      ],
      validate: v => { const e = {}; if (!(v.ingredients || []).length) e.ingredients = 'ต้องมีวัตถุดิบอย่างน้อย 1 รายการ'; if (!(v.diets || []).length) e.diets = 'เลือกอย่างน้อย 1 ประเภท'; return e; },
      columns: [
        { key: 'code', label: 'รหัส' }, { key: 'name', label: 'เมนู' },
        { key: 'meal', label: 'มื้อ', render: m => esc(F.labels.mealType[m.meal] || ''), csv: m => F.labels.mealType[m.meal] },
        { key: 'diets', label: 'ประเภทอาหาร', render: m => (m.diets || []).map(d => F.badge(d, 'teal')).join(' '), csv: m => (m.diets || []).join(', ') },
        { key: 'ing', label: 'วัตถุดิบ', render: m => esc((m.ingredients || []).map(g => (S.get('inventory_items', g.itemId) || {}).name).join(', ')), csv: m => (m.ingredients || []).map(g => (S.get('inventory_items', g.itemId) || {}).name).join(', ') },
        { key: 'cost', label: 'ต้นทุน/ที่', align: 'right', render: m => F.money(C.menuCostPerServing(m)), sort: m => C.menuCostPerServing(m), csv: m => F.round2(C.menuCostPerServing(m)) },
        { key: 'status', label: 'สถานะ', render: m => m.status === 'inactive' ? F.badge('ปิดใช้งาน', 'muted') : F.badge('ใช้งาน', 'success') }
      ],
      filters: [{ key: 'meal', label: 'มื้อ', options: Object.entries(F.labels.mealType).map(([value, label]) => ({ value, label })) }]
    });
  }

  function intakeTab(el) {
    const S = E.store, F = E.fmt, C = E.calc, U = E.ui, A = E.auth;
    const edit = A.can('care', 'edit');
    const br = U.branchOne(); if (!br) return;
    const date = st.date || F.today(), hour = new Date().getHours();
    const meal = st.meal || (hour < 10 ? 'breakfast' : hour < 14 ? 'lunch' : hour < 16 ? 'snack' : 'dinner');
    const bar = U.h('<div class="row" style="margin-bottom:12px"></div>');
    bar.appendChild(U.branchSelect(() => E.app.route()));
    const di = U.h(`<input type="date" value="${date}" max="${F.today()}">`); di.addEventListener('change', () => { st.date = di.value; E.app.route(); });
    const mi = U.h(`<select>${MEALS.map(m => `<option value="${m}" ${m === meal ? 'selected' : ''}>${F.labels.mealType[m]}</option>`).join('')}</select>`); mi.addEventListener('change', () => { st.meal = mi.value; E.app.route(); });
    bar.append(di, mi);
    el.appendChild(bar);
    const res = C.residentsNow(br).sort((a, b) => C.bedLabel(S.get('beds', a.bedId)).localeCompare(C.bedLabel(S.get('beds', b.bedId)), 'th', { numeric: true }));
    const done = {}; S.all('care_records').forEach(r => { if (r.type === 'meal' && r.date === date && r.meal === meal && r.branchId === br) done[r.patientId] = r; });
    const tbl = U.h(`<div class="card"><table class="tbl"><thead><tr><th>ผู้สูงอายุ</th><th>ประเภทอาหาร</th><th>ปริมาณที่รับประทาน</th><th class="num">น้ำดื่ม (มล.)</th><th>หมายเหตุ</th></tr></thead><tbody></tbody></table></div>`);
    res.forEach(p => {
      const r = done[p.id];
      const tr = U.h(`<tr data-p="${p.id}"><td>${esc(F.personName(p))}<div class="small muted">${esc(C.bedLabel(S.get('beds', p.bedId)))}</div></td><td>${esc(C.dietOf(p))}</td>
        <td>${r ? F.statusBadge('portion', r.portion) + `<div class="small muted">${esc(E.care.who(r))}</div>` : `<select ${edit ? '' : 'disabled'}><option value="">— ยังไม่บันทึก —</option>${Object.entries(F.labels.portion).map(([k, [l]]) => `<option value="${k}">${l}</option>`).join('')}</select>`}</td>
        <td class="num">${r ? (r.fluidMl || '–') : `<input type="number" min="0" step="50" style="width:90px;text-align:right" ${edit ? '' : 'disabled'}>`}</td><td>${r ? esc(r.detail || '') : `<input type="text" ${edit ? '' : 'disabled'}>`}</td></tr>`);
      tbl.querySelector('tbody').appendChild(tr);
    });
    el.appendChild(tbl);
    if (edit && res.some(p => !done[p.id])) {
      const b = U.h('<div class="row" style="margin-top:10px"><button class="btn primary">บันทึกการรับประทานอาหาร</button><span class="small muted">บันทึกเฉพาะแถวที่เลือกปริมาณแล้ว — ผลจะแสดงในบันทึกการดูแลของผู้สูงอายุแต่ละคน</span></div>');
      b.querySelector('button').addEventListener('click', () => {
        const u = E.auth.user(); let n = 0;
        tbl.querySelectorAll('tbody tr').forEach(tr => {
          const sel = tr.querySelector('select'); if (!sel || !sel.value) return;
          const p = S.get('patients', tr.dataset.p), ins = tr.querySelectorAll('input');
          S.insert('care_records', { patientId: p.id, branchId: br, type: 'meal', meal, portion: sel.value, fluidMl: ins[0].value ? Number(ins[0].value) : null, detail: ins[1].value.trim(), date, time: F.nowTime(), title: F.labels.mealType[meal], at: date + 'T' + F.nowTime(), staffId: u.staffId || '', by: u.displayName }, { audit: false, silent: true });
          n++;
        });
        if (!n) return U.toast('ยังไม่ได้เลือกปริมาณอาหาร', 'warn');
        S.notify('care_records'); S.audit('create', 'care_records', null, `บันทึกการรับประทาน${F.labels.mealType[meal]} ${F.date(date)} ${n} คน`);
        U.toast(`บันทึกแล้ว ${n} คน`); E.app.route();
      });
      el.appendChild(b);
    }
    const low = Object.values(done).filter(r => ['little', 'none'].includes(r.portion));
    if (low.length) el.appendChild(U.h(`<div class="alert warn" style="margin-top:10px">ทานน้อย/ไม่ทาน ${low.length} คน: ${low.map(r => esc(F.personName(S.get('patients', r.patientId)))).join(', ')} — ควรแจ้งพยาบาลติดตาม</div>`));
  }

  function costTab(el) {
    const S = E.store, F = E.fmt, C = E.calc, U = E.ui, A = E.auth;
    const ids = A.scopeIds();
    const ym = st.month || F.today().slice(0, 7);
    const from = ym + '-01', to = `${ym}-${String(F.daysInMonth(ym)).padStart(2, '0')}`;
    const bar = U.h(`<div class="row" style="margin-bottom:12px"><label>เดือน <input type="month" value="${ym}"></label><span class="small muted">ต้นทุนจากรายการอาหารที่เบิกวัตถุดิบแล้ว (ตัดสต็อกจริง)</span></div>`);
    bar.querySelector('input').addEventListener('change', e => { st.month = e.target.value; E.app.route(); });
    el.appendChild(bar);
    const brs = A.allowedBranches().filter(b => b.status === 'active' && (!ids || ids.includes(b.id)));
    const plans = S.all('meal_plans').filter(p => p.status === 'prepared' && p.date >= from && p.date <= to && brs.some(b => b.id === p.branchId));
    const days = [...new Set(plans.map(p => p.date))].sort();
    const rows = brs.map(b => {
      const ps = plans.filter(p => p.branchId === b.id), cost = ps.reduce((s, p) => s + p.cost, 0), serv = ps.reduce((s, p) => s + p.servings, 0);
      const nd = new Set(ps.map(p => p.date)).size, res = C.residentsNow(b.id).length;
      return { b, cost, serv, nd, perDay: nd ? cost / nd : 0, perServ: serv ? cost / serv : 0, perRes: nd && res ? cost / nd / res : 0 };
    });
    el.appendChild(U.h(`<div class="card" style="margin-bottom:12px"><table class="tbl"><thead><tr><th>สาขา</th><th class="num">ต้นทุนอาหารเดือนนี้</th><th class="num">จำนวนวัน</th><th class="num">เฉลี่ย/วัน</th><th class="num">จำนวนที่</th><th class="num">ต้นทุน/ที่</th><th class="num">ต่อผู้เข้าพัก/วัน</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${esc(r.b.name)}</td><td class="num"><b>${F.money(r.cost)}</b></td><td class="num">${r.nd}</td><td class="num">${F.money(r.perDay)}</td><td class="num">${F.int(r.serv)}</td><td class="num">${F.money(r.perServ)}</td><td class="num">${r.perRes ? F.money(r.perRes) : '–'}</td></tr>`).join('')}
      <tr class="sum"><td><b>รวม</b></td><td class="num"><b>${F.money(rows.reduce((s, r) => s + r.cost, 0))}</b></td><td colspan="5"></td></tr></tbody></table></div>`));
    const box = U.h('<div class="card card-pad"><h3>ต้นทุนอาหารรายวันแยกสาขา</h3><div class="chart-box" style="height:280px"><canvas></canvas></div></div>');
    el.appendChild(box);
    if (!window.Chart || !days.length) { box.querySelector('.chart-box').innerHTML = `<p class="muted small">${days.length ? 'ไม่สามารถโหลด Chart.js ได้' : 'ยังไม่มีข้อมูลในเดือนนี้'}</p>`; return; }
    const colors = ['#0f766e', '#f97316', '#1d4ed8', '#6d28d9', '#b91c1c'];
    setTimeout(() => box.isConnected && new Chart(box.querySelector('canvas'), { type: 'bar', data: { labels: days.map(d => Number(d.slice(8))), datasets: brs.map((b, i) => ({ label: b.code, backgroundColor: colors[i % colors.length], data: days.map(d => F.round2(plans.filter(p => p.branchId === b.id && p.date === d).reduce((s, p) => s + p.cost, 0))) })) },
      options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true, ticks: { callback: v => v.toLocaleString('th-TH') } } }, plugins: { legend: { position: 'bottom' } } } }), 0);
  }

  function render(el, params) {
    const U = E.ui;
    el.appendChild(U.h('<div class="page-head"><div><h2>อาหารและโภชนาการ</h2><div class="sub">จำนวนที่ต้องจัดเตรียมคำนวณจากผู้เข้าพักจริงแยกประเภทอาหาร · เบิกวัตถุดิบแล้วตัดสต็อกและคิดต้นทุนอัตโนมัติ</div></div></div>'));
    el.appendChild(U.tabs([
      { key: 'plan', label: 'ตารางอาหาร', render: planTab },
      { key: 'diets', label: 'อาหารเฉพาะโรค / แพ้อาหาร', render: dietsTab },
      { key: 'menus', label: 'เมนูและสูตร', render: menusTab },
      { key: 'intake', label: 'บันทึกการรับประทาน', render: intakeTab },
      { key: 'cost', label: 'ต้นทุนอาหาร', render: costTab }
    ], E.app.pickTab('food', params, 'plan'), k => E.app.setTab('food', k)));
  }

  E.app.register({ key: 'food', phase: 2, render });
})(window.ECEMS);
