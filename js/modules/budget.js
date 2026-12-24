/* เมนู 20 — งบประมาณ (Phase 4): ตั้งงบรายสาขา × หมวด × เดือน · เทียบงบกับค่าใช้จ่ายจริง (อนุมัติแล้ว) · คัดลอกจากปีก่อน */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const S = () => E.store, F = () => E.fmt, C = () => E.calc, U = () => E.ui, A = () => E.auth;
  const canEdit = () => A().can('budget', 'edit');
  const state = { year: null };
  const brLabel = id => id ? ((S().get('branches', id) || {}).name || id) : 'สำนักงานใหญ่ (ส่วนกลาง)';
  const scopeIds = () => A().isHQ() ? A().scopeIds() : [(A().user() || {}).branchId];
  const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const curYear = () => Number(F().today().slice(0, 4));
  const uptoFor = y => y < curYear() ? 12 : y > curYear() ? 0 : Number(F().today().slice(5, 7));
  const pctBar = p => {
    if (p == null) return '<span class="muted">–</span>';
    const warn = S().settings().budgetWarnPct, v = p === Infinity ? 100 : Math.min(100, p);
    const tone = p >= 100 ? 'var(--danger)' : p >= warn ? 'var(--warn)' : 'var(--primary)';
    return `<div style="display:flex;align-items:center;gap:6px;justify-content:flex-end"><div style="width:70px;height:7px;background:var(--border);border-radius:4px;overflow:hidden"><div style="width:${v}%;height:100%;background:${tone}"></div></div><span style="color:${tone};min-width:52px;text-align:right">${p === Infinity ? 'ไม่มีงบ' : F().pct(p)}</span></div>`;
  };

  function yearBar(el, extra) {
    const years = new Set(S().all('budget').map(b => Number(b.year)));
    [curYear() - 1, curYear(), curYear() + 1].forEach(y => years.add(y));
    const bar = U().h(`<div class="row" style="margin-bottom:12px"><label class="small">ปีงบประมาณ</label><select style="width:auto">${Array.from(years).sort().map(y => `<option value="${y}" ${y === state.year ? 'selected' : ''}>${y + 543} (${y})</option>`).join('')}</select><span class="spacer"></span></div>`);
    bar.querySelector('select').addEventListener('change', e => { state.year = Number(e.target.value); E.app.route(); });
    (extra || []).forEach(b => bar.appendChild(b));
    el.appendChild(bar);
  }

  function compareTab(el) {
    const ids = scopeIds(), y = state.year, up = uptoFor(y);
    const copy = canEdit() ? U().h(`<button class="btn">คัดลอกงบจากปี ${y - 1 + 543}</button>`) : null;
    if (copy) copy.addEventListener('click', async () => {
      const pct = await U().promptText(`คัดลอกงบปี ${y - 1 + 543} → ${y + 543}`, 'ปรับเพิ่ม/ลด (%) เช่น 5 หรือ -3 · งบที่มีอยู่แล้วจะไม่ถูกทับ', { value: '0', okLabel: 'คัดลอก' });
      if (pct == null) return;
      if (!isFinite(Number(pct))) return U().toast('กรุณาใส่ตัวเลข', 'error');
      try { const r = E.svc.copyBudget(y - 1, y, Number(pct), ids); U().toast(`คัดลอกแล้ว ${r.n} รายการ${r.skip ? ` (ข้าม ${r.skip} รายการที่มีอยู่แล้ว)` : ''}`); E.app.route(); } catch (e) { U().alertBox(e.message, 'คัดลอกไม่สำเร็จ'); }
    });
    yearBar(el, copy ? [copy] : []);
    const rows = C().budgetRows(y, ids, up || 12);
    const tot = rows.reduce((s, r) => { s.bY += r.budgetYear; s.aY += r.actualYear; s.bT += r.budgetYtd; s.aT += r.actualYtd; return s; }, { bY: 0, aY: 0, bT: 0, aT: 0 });
    const over = rows.filter(r => r.pctYtd != null && r.pctYtd >= 100 && r.budgetYtd > 0).length;
    el.appendChild(U().h(U().kpis([
      [`งบทั้งปี ${y + 543}`, F().money(tot.bY), 'บาท', 'accent'],
      [up ? `งบสะสมถึง ${MONTHS[up - 1]}` : 'งบสะสม', F().money(tot.bT), 'บาท'],
      [up ? `ใช้จริงสะสมถึง ${MONTHS[up - 1]}` : 'ใช้จริง', F().money(tot.aT), tot.bT ? `${F().pct(tot.aT / tot.bT * 100)} ของงบสะสม` : 'บาท', tot.bT && tot.aT > tot.bT ? 'danger' : ''],
      ['หมวดที่ใช้เกินงบสะสม', F().int(over), 'หมวด × สาขา', over ? 'danger' : '']
    ])));
    if (!rows.length) { el.appendChild(U().empty(`ยังไม่มีงบประมาณปี ${y + 543}`, canEdit() ? 'ไปที่แท็บตั้งงบประมาณ' : null, () => E.app.go('#/budget/edit'))); return; }
    // กราฟรายเดือน งบ vs จริง
    const mB = Array(12).fill(0), mA = Array(12).fill(0);
    rows.forEach(r => r.budget.forEach((v, i) => { mB[i] += v; mA[i] += r.actual[i]; }));
    const card = U().h('<div class="card card-pad" style="margin-bottom:14px"><h3>งบประมาณเทียบค่าใช้จ่ายจริงรายเดือน (บาท)</h3><div class="chart-box" style="height:260px"><canvas></canvas></div></div>');
    el.appendChild(card);
    U().chart(card.querySelector('canvas'), { data: { labels: MONTHS, datasets: [
      { type: 'bar', label: 'ใช้จริง', data: mA.map(C().r2), backgroundColor: mA.map((a, i) => mB[i] && a > mB[i] ? '#dc2626' : '#14b8a6') },
      { type: 'line', label: 'งบประมาณ', data: mB.map(C().r2), borderColor: '#f97316', backgroundColor: '#f97316', tension: .2 }] }, options: { maintainAspectRatio: false, scales: { y: { beginAtZero: true } } } });
    el.appendChild(U().table({
      rows: () => rows, exportName: `งบเทียบจริง_${y}`, searchFn: r => brLabel(r.branchId) + ' ' + r.category, onRowClick: r => monthDetail(r),
      columns: [
        { key: 'br', label: 'สาขา', render: r => esc(brLabel(r.branchId)), sort: r => r.branchId || 'zz' },
        { key: 'category', label: 'หมวด' },
        { key: 'budgetYear', label: 'งบทั้งปี', align: 'right', render: r => F().money(r.budgetYear), sort: r => r.budgetYear },
        { key: 'budgetYtd', label: 'งบสะสม', align: 'right', render: r => F().money(r.budgetYtd), sort: r => r.budgetYtd },
        { key: 'actualYtd', label: 'ใช้จริงสะสม', align: 'right', render: r => F().money(r.actualYtd), sort: r => r.actualYtd },
        { key: 'pctYtd', label: '% ใช้ (สะสม)', align: 'right', render: r => pctBar(r.pctYtd), sort: r => r.pctYtd === Infinity ? 1e9 : (r.pctYtd || 0), csv: r => r.pctYtd == null || r.pctYtd === Infinity ? '' : C().r2(r.pctYtd) },
        { key: 'remaining', label: 'คงเหลือทั้งปี', align: 'right', render: r => `<span class="${r.remaining < 0 ? 'neg' : ''}">${F().money(r.remaining)}</span>`, sort: r => r.remaining, csv: r => r.remaining },
        { key: 'pctYear', label: '% ใช้ทั้งปี', align: 'right', render: r => pctBar(r.pctYear), sort: r => r.pctYear === Infinity ? 1e9 : (r.pctYear || 0), csv: r => r.pctYear == null || r.pctYear === Infinity ? '' : C().r2(r.pctYear) }
      ],
      footer: list => { const t = list.reduce((s, r) => { s.a += r.budgetYear; s.b += r.budgetYtd; s.c += r.actualYtd; s.d += r.remaining; return s; }, { a: 0, b: 0, c: 0, d: 0 }); return `<tr><td colspan="2"><b>รวม</b></td><td class="num"><b>${F().money(t.a)}</b></td><td class="num"><b>${F().money(t.b)}</b></td><td class="num"><b>${F().money(t.c)}</b></td><td class="num">${pctBar(t.b ? t.c / t.b * 100 : null)}</td><td class="num"><b>${F().money(t.d)}</b></td><td></td></tr>`; },
      filters: [
        { key: 'category', label: 'หมวด', options: C().expenseCatNames().map(x => ({ value: x, label: x })) },
        { key: 'st', label: 'สถานะ', options: [{ value: 'over', label: 'เกินงบสะสม' }, { value: 'warn', label: `ใช้ ≥ ${S().settings().budgetWarnPct}%` }, { value: 'nobud', label: 'มีค่าใช้จ่ายแต่ไม่มีงบ' }],
          test: (r, v) => v === 'over' ? r.pctYtd >= 100 && r.budgetYtd > 0 : v === 'warn' ? r.pctYtd >= S().settings().budgetWarnPct : r.pctYear === Infinity },
        ...(A().isHQ() && !A().scopeIds() ? [{ key: 'branchId', label: 'สาขา', options: [{ value: '', label: 'สำนักงานใหญ่' }].concat(A().allowedBranches().map(b => ({ value: b.id, label: b.code }))), test: (r, v) => r.branchId === v }] : [])
      ]
    }));
  }

  function monthDetail(r) {
    U().modal({ title: `${r.category} — ${brLabel(r.branchId)} ปี ${state.year + 543}`, size: 'lg', body: `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>เดือน</th><th class="num">งบประมาณ</th><th class="num">ใช้จริง</th><th class="num">ผลต่าง</th><th class="num">% ใช้</th></tr></thead><tbody>
      ${MONTHS.map((m, i) => `<tr><td>${m}</td><td class="num">${F().money(r.budget[i])}</td><td class="num">${F().money(r.actual[i])}</td><td class="num ${r.budget[i] - r.actual[i] < 0 ? 'neg' : ''}">${F().money(r.budget[i] - r.actual[i])}</td><td class="num">${pctBar(r.budget[i] ? r.actual[i] / r.budget[i] * 100 : (r.actual[i] ? Infinity : null))}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td><b>รวม</b></td><td class="num"><b>${F().money(r.budgetYear)}</b></td><td class="num"><b>${F().money(r.actualYear)}</b></td><td class="num"><b>${F().money(r.remaining)}</b></td><td class="num">${pctBar(r.pctYear)}</td></tr></tfoot></table></div>
      ${r.rec && r.rec.note ? `<p class="small muted">หมายเหตุ: ${esc(r.rec.note)}</p>` : ''}<p class="small muted">ใช้จริง = ค่าใช้จ่ายที่อนุมัติแล้ว (รวมรายการอัตโนมัติ เช่น เงินเดือน รับสินค้า)</p>`,
      footer: [{ label: 'ปิด', onClick: m => m.close() }].concat(canEdit() ? [{ label: 'แก้งบ', cls: 'primary', onClick: m => { m.close(); state.editBranch = r.branchId; E.app.go('#/budget/edit'); } }] : []) });
  }

  function editTab(el) {
    if (!canEdit()) { el.appendChild(U().empty('เฉพาะสำนักงานใหญ่แก้ไขงบประมาณได้ — ผู้จัดการสาขาดูงบเทียบจริงได้ที่แท็บแรก')); return; }
    yearBar(el);
    const y = state.year;
    const opts = [{ id: '', name: 'สำนักงานใหญ่ (ส่วนกลาง)' }].concat(A().allowedBranches().filter(b => A().inScope(b.id)));
    if (state.editBranch == null || !opts.some(o => o.id === state.editBranch)) state.editBranch = (opts[1] || opts[0]).id;
    const cats = C().expenseCatNames();
    const box = U().h(`<div class="card card-pad"><div class="row" style="margin-bottom:10px"><label class="small">สาขา / ศูนย์ต้นทุน</label><select class="eb" style="width:auto">${opts.map(o => `<option value="${esc(o.id)}" ${o.id === state.editBranch ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select>
      <span class="small muted">ใส่งบรายเดือน (บาท) · ช่องว่าง = 0 · กด "เท่ากันทุกเดือน" เพื่อกระจายยอดทั้งปี</span><span class="spacer"></span><button class="btn primary save">บันทึกงบ</button></div>
      <div class="tbl-wrap"><table class="tbl budget-grid"><thead><tr><th>หมวด</th>${MONTHS.map(m => `<th class="num">${m}</th>`).join('')}<th class="num">รวมปี</th><th></th></tr></thead><tbody></tbody><tfoot><tr><td><b>รวม</b></td>${MONTHS.map((_, i) => `<td class="num ft" data-i="${i}"></td>`).join('')}<td class="num ftall"></td><td></td></tr></tfoot></table></div></div>`);
    box.querySelector('.eb').addEventListener('change', e => { state.editBranch = e.target.value; E.app.route(); });
    const tb = box.querySelector('tbody');
    cats.forEach(c => {
      const rec = S().first('budget', b => Number(b.year) === y && (b.branchId || '') === state.editBranch && b.category === c);
      const tr = U().h(`<tr data-cat="${esc(c)}"><td>${esc(c)}</td>${MONTHS.map((_, i) => `<td><input type="number" min="0" step="100" value="${rec && Number(rec.months[i]) ? rec.months[i] : ''}" aria-label="${esc(c)} ${MONTHS[i]}"></td>`).join('')}<td class="num tot"></td><td><button type="button" class="btn sm ghost eq" title="ใส่ยอดทั้งปีแล้วกระจายเท่ากัน 12 เดือน">เท่ากันทุกเดือน</button></td></tr>`);
      tr.querySelector('.eq').addEventListener('click', async () => {
        const v = await U().promptText(`งบทั้งปี — ${c}`, 'ยอดทั้งปี (บาท)', { value: String(C().r2(Array.from(tr.querySelectorAll('input')).reduce((s, x) => s + (Number(x.value) || 0), 0))) });
        if (v == null || !isFinite(Number(v)) || Number(v) < 0) return;
        const per = Math.round(Number(v) / 12);
        tr.querySelectorAll('input').forEach((x, i) => { x.value = i === 11 ? Math.round(Number(v) - per * 11) : per; });
        recalc();
      });
      tb.appendChild(tr);
    });
    const recalc = () => {
      const col = Array(12).fill(0);
      tb.querySelectorAll('tr').forEach(tr => { let s = 0; tr.querySelectorAll('input').forEach((x, i) => { const n = Number(x.value) || 0; s += n; col[i] += n; }); tr.querySelector('.tot').textContent = F().money(s); });
      box.querySelectorAll('.ft').forEach(td => { td.textContent = F().money(col[td.dataset.i]); });
      box.querySelector('.ftall').innerHTML = `<b>${F().money(col.reduce((a, b) => a + b, 0))}</b>`;
    };
    tb.addEventListener('input', recalc);
    recalc();
    box.querySelector('.save').addEventListener('click', () => {
      try {
        let n = 0;
        tb.querySelectorAll('tr').forEach(tr => {
          const months = Array.from(tr.querySelectorAll('input')).map(x => Number(x.value) || 0);
          if (months.some(x => x < 0)) throw new Error(`${tr.dataset.cat}: งบต้องไม่ติดลบ`);
          const exists = S().first('budget', b => Number(b.year) === y && (b.branchId || '') === state.editBranch && b.category === tr.dataset.cat);
          if (!exists && months.every(x => !x)) return;
          if (exists && exists.months.every((v, i) => Number(v) === months[i])) return;
          E.svc.saveBudget({ year: y, branchId: state.editBranch, category: tr.dataset.cat, months });
          n++;
        });
        U().toast(n ? `บันทึกงบแล้ว ${n} หมวด` : 'ไม่มีการเปลี่ยนแปลง', n ? 'success' : 'info');
        E.app.route();
      } catch (e) { U().alertBox(e.message, 'บันทึกไม่สำเร็จ'); }
    });
    el.appendChild(box);
  }

  function render(el, params) {
    if (!state.year) state.year = curYear();
    el.appendChild(U().h(`<div class="page-head"><div><h2>งบประมาณ</h2><div class="sub">ตั้งงบรายสาขา × หมวด × เดือน (ปีรวมอัตโนมัติ) · เทียบกับค่าใช้จ่ายจริงที่อนุมัติแล้ว · แจ้งเตือนเมื่อใช้ ≥ ${S().settings().budgetWarnPct}% หรือเกินงบ</div></div></div>`));
    el.appendChild(U().tabs([{ key: 'compare', label: 'งบเทียบค่าใช้จ่ายจริง', render: compareTab }, { key: 'edit', label: 'ตั้งงบประมาณ', render: editTab }], params[0] || 'compare', k => history.replaceState(null, '', '#/budget/' + k)));
  }
  E.app.register({ key: 'budget', phase: 4, render });
})(window.ECEMS);
