/* เมนู 19 — การเงินและต้นทุน (Phase 4): กำไรขาดทุน (เกณฑ์คงค้าง) รายสาขา/สายธุรกิจ · ต้นทุนต่อผู้สูงอายุ · จุดคุ้มทุน
 * · เศรษฐศาสตร์ Home Care · กระแสเงินสด (เกณฑ์เงินสด) + ประมาณการ 3 เดือน — ทุกตัวเลขมาจาก calc4.js */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const S = () => E.store, F = () => E.fmt, C = () => E.calc, U = () => E.ui, A = () => E.auth;
  const COLORS = ['#0f766e', '#14b8a6', '#f97316', '#7c3aed', '#0369a1', '#64748b', '#be123c', '#65a30d'];
  let charts = [];
  const st = { scope: null, preset: 'last', fromYm: null, toYm: null, tab: 'pnl' };

  const chart = (canvas, cfg) => U().chart(canvas, cfg, charts);
  const money = v => v == null ? '–' : `<span class="${v < 0 ? 'neg' : ''}">${F().money(v)}</span>`;
  const pct = v => v == null || !isFinite(v) ? '–' : F().pct(v);
  const delta = (cur, prev) => {
    if (prev == null || !prev) return '';
    const d = (cur - prev) / Math.abs(prev) * 100;
    return `<span class="${d < 0 ? 'neg' : 'pos'}">${d >= 0 ? '▲' : '▼'} ${F().pct(Math.abs(d))}</span> เทียบช่วงก่อน`;
  };

  /* ---------- ขอบเขตและช่วงเวลา ---------- */
  function scopeOpts() {
    if (!A().isHQ()) { const b = S().get('branches', (A().user() || {}).branchId); return [{ value: b.id, label: b.name }]; }
    return [{ value: 'all', label: 'ทุกสาขา + ส่วนกลาง (รวม)' }].concat(A().allowedBranches().map(b => ({ value: b.id, label: b.name })), [{ value: 'hq', label: 'สำนักงานใหญ่ (ค่าใช้จ่ายส่วนกลาง)' }]);
  }
  const idsOf = sc => sc === 'all' ? null : sc === 'hq' ? [''] : [sc];
  function period() {
    const cur = C().ym(F().today());
    const map = { cur: [cur, cur], last: [C().addYm(cur, -1), C().addYm(cur, -1)], q: [C().addYm(cur, -3), C().addYm(cur, -1)], h: [C().addYm(cur, -6), C().addYm(cur, -1)], ytd: [cur.slice(0, 4) + '-01', cur] };
    const [f, t] = st.preset === 'custom' ? [st.fromYm, st.toYm] : map[st.preset];
    const n = C().ymList(f, t).length;
    return { fromYm: f, toYm: t, from: C().monthRange(f).from, to: C().monthRange(t).to, n, prevFrom: C().monthRange(C().addYm(f, -n)).from, prevTo: C().monthRange(C().addYm(t, -n)).to,
      label: f === t ? C().ymLabel(f) : `${C().ymLabel(f)} – ${C().ymLabel(t)}` };
  }
  /* เตือนเมื่อมีรายการยังไม่อนุมัติในช่วง → กำไรอาจสูงกว่าความจริง */
  function pendingWarn(ids, p) {
    const inIds = b => !ids || ids.includes(b || '');
    const ex = S().all('expenses').filter(x => inIds(x.branchId) && ['draft', 'pending'].includes(x.status) && x.date >= p.from && x.date <= p.to);
    const months = C().ymList(p.fromYm, p.toYm).filter(ym => ym < C().ym(F().today()));
    const brs = S().all('branches').filter(b => b.status === 'active' && inIds(b.id) && b.id);
    const noPay = [];
    months.forEach(ym => brs.forEach(b => { if (!S().first('payroll', r => r.branchId === b.id && r.period === ym && r.status === 'approved')) noPay.push(`${b.code} ${C().ymShort(ym)}`); }));
    if (!ex.length && !noPay.length) return '';
    return `<div class="alert warn" style="margin-bottom:12px">ตัวเลขในช่วงนี้ยังไม่ครบ — กำไรอาจสูงกว่าความจริง:
      ${ex.length ? `<br>• ค่าใช้จ่ายยังไม่อนุมัติ ${ex.length} รายการ รวม ${F().money(ex.reduce((s, x) => s + Number(x.amount), 0))} บาท (<a href="#/expenses">ดู</a>)` : ''}
      ${noPay.length ? `<br>• เงินเดือนยังไม่อนุมัติ: ${esc(noPay.join(', '))} (<a href="#/payroll">ดู</a>)` : ''}</div>`;
  }

  /* ---------- แท็บ: กำไรขาดทุน ---------- */
  function pnlTab(el, ids, p) {
    const P = C().pnl(ids, p.from, p.to), prev = C().pnl(ids, p.prevFrom, p.prevTo);
    { const w = pendingWarn(ids, p); if (w) el.appendChild(U().h(w)); }
    el.appendChild(U().h(U().kpis([
      ['รายรับ (ใบแจ้งหนี้ที่ออก)', F().money(P.revenue), delta(P.revenue, prev.revenue) || 'บาท', 'accent'],
      ['ค่าใช้จ่าย (อนุมัติแล้ว)', F().money(P.expense), delta(P.expense, prev.expense) || 'บาท'],
      ['กำไร (ขาดทุน)', money(P.profit), delta(P.profit, prev.profit) || 'บาท', P.profit < 0 ? 'danger' : ''],
      ['อัตรากำไร', pct(P.margin), prev.margin != null ? `ช่วงก่อน ${pct(prev.margin)}` : '']
    ])));
    const cats = C().expenseCatNames();
    const prevCat = prev.byCat;
    const stmt = U().h(`<div class="grid grid-2" style="align-items:start;margin-bottom:14px">
      <div class="card card-pad"><h3>งบกำไรขาดทุน — ${esc(p.label)}</h3><div class="tbl-wrap"><table class="tbl pl-table"><thead><tr><th>รายการ</th><th class="num">ช่วงนี้</th><th class="num">ช่วงก่อน</th></tr></thead><tbody>
        <tr><td><b>รายรับ</b></td><td></td><td></td></tr>
        <tr class="sub"><td>ดูแลในศูนย์</td><td class="num">${F().money(P.rev.residential)}</td><td class="num">${F().money(prev.rev.residential)}</td></tr>
        <tr class="sub"><td>Home Care</td><td class="num">${F().money(P.rev.homecare)}</td><td class="num">${F().money(prev.rev.homecare)}</td></tr>
        <tr class="total"><td>รวมรายรับ</td><td class="num">${F().money(P.revenue)}</td><td class="num">${F().money(prev.revenue)}</td></tr>
        <tr><td><b>ค่าใช้จ่าย</b></td><td></td><td></td></tr>
        ${cats.map(c => `<tr class="sub"><td>${esc(c)}</td><td class="num">${F().money(P.byCat[c])}</td><td class="num">${F().money(prevCat[c])}</td></tr>`).join('')}
        <tr class="total"><td>รวมค่าใช้จ่าย</td><td class="num">${F().money(P.expense)}</td><td class="num">${F().money(prev.expense)}</td></tr>
        <tr class="total"><td>กำไร (ขาดทุน) สุทธิ</td><td class="num">${money(P.profit)}</td><td class="num">${money(prev.profit)}</td></tr>
        <tr class="sub"><td>ต้นทุนคงที่ / ผันแปร</td><td class="num">${F().money(P.fixed)} / ${F().money(P.variable)}</td><td class="num">${F().money(prev.fixed)} / ${F().money(prev.variable)}</td></tr>
      </tbody></table></div><p class="small muted">เกณฑ์คงค้าง: รายรับนับตามวันที่ออกใบแจ้งหนี้ (ไม่รวมที่ยกเลิก) · ค่าใช้จ่ายนับเฉพาะที่อนุมัติแล้ว · เงินมัดจำไม่นับเป็นรายรับ</p></div>
      <div class="card card-pad"><h3>สัดส่วนค่าใช้จ่ายแยกหมวด</h3><div class="chart-box" style="height:300px"><canvas class="c-cat"></canvas></div></div></div>`);
    el.appendChild(stmt);
    chart(stmt.querySelector('.c-cat'), { type: 'doughnut', data: { labels: cats, datasets: [{ data: cats.map(c => P.byCat[c]), backgroundColor: COLORS }] }, options: { maintainAspectRatio: false, plugins: { legend: { position: 'right', labels: { boxWidth: 12 } } } } });

    // สายธุรกิจ
    const L = P.lines, alloc = S().settings().centralAllocation === 'revenue';
    el.appendChild(U().h(`<div class="card card-pad" style="margin-bottom:14px"><h3>กำไรขาดทุนแยกสายธุรกิจ</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>สายธุรกิจ</th><th class="num">รายรับ</th><th class="num">ต้นทุนทางตรง</th><th class="num">ปันส่วนค่าใช้จ่ายส่วนกลาง</th><th class="num">กำไร (ขาดทุน)</th><th class="num">อัตรากำไร</th></tr></thead><tbody>
      ${[['ดูแลในศูนย์', L.residential], ['Home Care', L.homecare]].map(([n, x]) => `<tr><td>${n}</td><td class="num">${F().money(x.revenue)}</td><td class="num">${F().money(x.direct)}</td><td class="num">${F().money(x.alloc)}</td><td class="num">${money(x.profit)}</td><td class="num">${pct(x.margin)}</td></tr>`).join('')}
      ${P.unallocated ? `<tr><td>ค่าใช้จ่ายส่วนกลาง (ไม่ปันส่วน)</td><td></td><td class="num">${F().money(P.unallocated)}</td><td></td><td class="num">${money(-P.unallocated)}</td><td></td></tr>` : ''}</tbody></table></div>
      <p class="small muted">${alloc ? 'ค่าใช้จ่ายส่วนกลาง (สำนักงานใหญ่) ปันส่วนตามสัดส่วนรายรับของแต่ละสายธุรกิจ' : 'ไม่ปันส่วนค่าใช้จ่ายส่วนกลาง'} — เปลี่ยนได้ที่ ตั้งค่าระบบ › การเงิน${ids && ids[0] ? ' · มุมมองรายสาขาไม่รวมค่าใช้จ่ายส่วนกลาง (ดูการปันส่วนรายสาขาในตารางเปรียบเทียบสาขา)' : ''}</p></div>`));

    // แนวโน้ม 12 เดือน
    const months = C().ymList(C().addYm(p.toYm, -11), p.toYm);
    const series = months.map(ym => { const r = C().monthRange(ym); return C().pnl(ids, r.from, r.to); });
    const tr = U().h('<div class="card card-pad" style="margin-bottom:14px"><h3>รายรับ ค่าใช้จ่าย และกำไร ย้อนหลัง 12 เดือน (บาท)</h3><div class="chart-box" style="height:280px"><canvas></canvas></div></div>');
    el.appendChild(tr);
    chart(tr.querySelector('canvas'), { data: { labels: months.map(C().ymShort), datasets: [
      { type: 'bar', label: 'รายรับ', data: series.map(x => x.revenue), backgroundColor: '#14b8a6' },
      { type: 'bar', label: 'ค่าใช้จ่าย', data: series.map(x => x.expense), backgroundColor: '#f97316' },
      { type: 'line', label: 'กำไร', data: series.map(x => x.profit), borderColor: '#0f766e', backgroundColor: '#0f766e', tension: .25 }] }, options: { maintainAspectRatio: false, scales: { y: { beginAtZero: true } } } });

    // เปรียบเทียบสาขา (เฉพาะ HQ มุมมองรวม)
    if (A().isHQ() && !ids) {
      const all = C().pnl(null, p.from, p.to);
      const rows = A().allowedBranches().map(b => {
        const x = C().pnl([b.id], p.from, p.to), cp = C().costPerPatient([b.id], p.from, p.to), bs = C().bedStats([b.id]);
        const share = all.revenue ? x.revenue / all.revenue : 0, al = C().r2(all.exp.central * share);
        return { b, x, cp, bs, al, net: C().r2(x.profit - al) };
      });
      el.appendChild(U().h(`<div class="card card-pad"><h3>เปรียบเทียบผลการดำเนินงานแต่ละสาขา — ${esc(p.label)}</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>สาขา</th><th class="num">รายรับ</th><th class="num">ค่าใช้จ่ายสาขา</th><th class="num">กำไรระดับสาขา</th><th class="num">ปันส่วนส่วนกลาง</th><th class="num">กำไรหลังปันส่วน</th><th class="num">อัตรากำไร</th><th class="num">อัตราการใช้เตียง</th><th class="num">ต้นทุน/คน/เดือน</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td>${esc(r.b.name)}</td><td class="num">${F().money(r.x.revenue)}</td><td class="num">${F().money(r.x.expense)}</td><td class="num">${money(r.x.profit)}</td><td class="num">${F().money(r.al)}</td><td class="num"><b>${money(r.net)}</b></td><td class="num">${pct(r.x.revenue ? r.net / r.x.revenue * 100 : null)}</td><td class="num">${pct(r.bs.occupancyPct)}</td><td class="num">${r.cp.perMonth == null ? '–' : F().money(r.cp.perMonth)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td><b>รวม</b></td><td class="num"><b>${F().money(all.revenue)}</b></td><td class="num"><b>${F().money(C().r2(all.expense - all.exp.central))}</b></td><td class="num"><b>${money(C().r2(all.revenue - all.expense + all.exp.central))}</b></td><td class="num"><b>${F().money(all.exp.central)}</b></td><td class="num"><b>${money(all.profit)}</b></td><td class="num"><b>${pct(all.margin)}</b></td><td></td><td></td></tr></tfoot></table></div>
        <p class="small muted">ปันส่วนค่าใช้จ่ายส่วนกลางตามสัดส่วนรายรับของสาขา · ต้นทุน/คน/เดือน = ค่าใช้จ่ายสายดูแลในศูนย์ ÷ จำนวนวันพักจริง × 30.44</p></div>`));
    }
  }

  /* ---------- แท็บ: ต้นทุนและจุดคุ้มทุน ---------- */
  function costTab(el, ids, p) {
    if (ids && ids[0] === '') { el.appendChild(U().empty('มุมมองสำนักงานใหญ่ไม่มีผู้สูงอายุ — เลือกสาขาหรือ "ทุกสาขา"')); return; }
    const cp = C().costPerPatient(ids, p.from, p.to), be = C().breakEven(ids, p.from, p.to), bs = C().bedStats(ids);
    const revPM = be.revPM, gap = cp.perMonth != null ? revPM - cp.perMonth : null;
    { const w = pendingWarn(ids, p); if (w) el.appendChild(U().h(w)); }
    el.appendChild(U().h(U().kpis([
      ['ต้นทุนเฉลี่ยต่อผู้สูงอายุ / เดือน', cp.perMonth == null ? '–' : F().money(cp.perMonth), `ต่อวัน ${cp.perDay == null ? '–' : F().money(cp.perDay)} บาท`, 'accent'],
      ['รายรับเฉลี่ยต่อผู้สูงอายุ / เดือน', F().money(revPM), gap == null ? '' : `ส่วนต่างต่อคน ${money(gap)} บาท`],
      ['วันพักจริง (Patient-days)', F().int(cp.patientDays), `เฉลี่ย ${F().money(cp.avgResidents)} คน/วัน`],
      ['จุดคุ้มทุน', be.people == null ? 'ไม่คุ้มทุน' : `${F().int(be.people)} คน`, be.pct == null ? 'รายรับต่อคนไม่พอครอบคลุมต้นทุนผันแปร' : `= ${pct(be.pct)} ของเตียงพร้อมให้บริการ (${be.beds} เตียง)`, be.people != null && be.current >= be.people ? '' : 'warn']
    ])));
    const box = U().h(`<div class="grid grid-2" style="align-items:start">
      <div class="card card-pad"><h3>การคำนวณจุดคุ้มทุน (สายดูแลในศูนย์)</h3><dl class="kv">
        <dt>ต้นทุนคงที่ต่อเดือน</dt><dd>${F().money(be.fixedPM)} บาท</dd>
        <dt>รายรับเฉลี่ย/คน/เดือน</dt><dd>${F().money(be.revPM)} บาท</dd>
        <dt>ต้นทุนผันแปร/คน/เดือน</dt><dd>${F().money(be.varPM)} บาท</dd>
        <dt>กำไรส่วนเกินต่อคน</dt><dd>${money(be.unit)} บาท</dd>
        <dt>จุดคุ้มทุน</dt><dd><b>${be.people == null ? 'คำนวณไม่ได้' : F().int(be.people) + ' คน'}</b> (ต้นทุนคงที่ ÷ กำไรส่วนเกินต่อคน ปัดขึ้น)</dd>
        <dt>ผู้เข้าพักปัจจุบัน</dt><dd>${F().int(be.current)} คน · อัตราการใช้เตียง ${pct(bs.occupancyPct)}${be.people != null ? ` — ${be.current >= be.people ? `<span class="pos">สูงกว่าจุดคุ้มทุน ${be.current - be.people} คน</span>` : `<span class="neg">ต่ำกว่าจุดคุ้มทุน ${be.people - be.current} คน</span>`}` : ''}</dd></dl>
        <p class="small muted">ต้นทุนคงที่/ผันแปรตามหมวดย่อยที่ตั้งไว้ใน ตั้งค่าระบบ › การเงิน · ไม่รวมค่าใช้จ่ายส่วนกลาง</p></div>
      <div class="card card-pad"><h3>โครงสร้างต้นทุนต่อผู้สูงอายุ / เดือน</h3><div class="chart-box" style="height:280px"><canvas></canvas></div></div></div>`);
    el.appendChild(box);
    const ex = C().expenseList(ids, p.from, p.to, { line: 'residential' }), bc = C().expenseByCat(ex), cats = C().expenseCatNames();
    const k = cp.patientDays ? 30.4375 / cp.patientDays : 0;
    chart(box.querySelector('canvas'), { type: 'bar', data: { labels: cats, datasets: [{ label: 'บาท/คน/เดือน', data: cats.map(c => C().r2(bc[c] * k)), backgroundColor: COLORS }] }, options: { indexAxis: 'y', maintainAspectRatio: false, plugins: { legend: { display: false } } } });
  }

  /* ---------- แท็บ: Home Care ---------- */
  function hcTab(el, ids, p) {
    if (ids && ids[0] === '') { el.appendChild(U().empty('เลือกสาขาหรือ "ทุกสาขา" เพื่อดู Home Care')); return; }
    const h = C().hcEconomics(ids, p.from, p.to), L = C().pnl(ids, p.from, p.to).lines.homecare;
    el.appendChild(U().h(U().kpis([
      ['รายได้ Home Care (งานที่เสร็จ)', F().money(h.revenue), `${F().int(h.visits)} งาน · ${F().money(h.hours)} ชม.`, 'accent'],
      ['ต้นทุนทางตรง', F().money(h.cost), 'ค่าแรง/ค่าตอบแทน/ค่าเดินทาง ฯลฯ ที่ลงสาย Home Care'],
      ['กำไรต่อชั่วโมง', h.profitPerHour == null ? '–' : money(h.profitPerHour), `รายได้ ${h.revPerHour == null ? '–' : F().money(h.revPerHour)} − ต้นทุน ${h.costPerHour == null ? '–' : F().money(h.costPerHour)} บาท/ชม.`, h.profitPerHour < 0 ? 'danger' : ''],
      ['อัตราการใช้ชั่วโมงพนักงาน', pct(h.utilPct), `${F().money(h.hours)} จาก ${F().money(h.availHours)} ชม. (${h.staff} คน)`, h.utilPct != null && h.utilPct < 50 ? 'warn' : '']
    ])));
    el.appendChild(U().h(`<div class="card card-pad"><h3>เศรษฐศาสตร์ Home Care — ${esc(p.label)}</h3><dl class="kv">
      <dt>ชั่วโมงบริการต่อเดือน (เฉลี่ย)</dt><dd>${F().money(h.hoursPM)} ชม.</dd>
      <dt>ต้นทุนคงที่ / ผันแปร</dt><dd>${F().money(h.fixed)} / ${F().money(h.variable)} บาท</dd>
      <dt>จุดคุ้มทุน</dt><dd><b>${h.beHours == null ? 'คำนวณไม่ได้ (รายได้ต่อชั่วโมงไม่พอครอบคลุมต้นทุนผันแปร)' : F().int(h.beHours) + ' ชม./เดือน'}</b>${h.beHours != null ? ` — ปัจจุบัน ${F().money(h.hoursPM)} ชม./เดือน ${h.hoursPM >= h.beHours ? '<span class="pos">(เกินจุดคุ้มทุน)</span>' : '<span class="neg">(ต่ำกว่าจุดคุ้มทุน)</span>'}` : ''}</dd>
      <dt>กำไรสายธุรกิจ (ตามใบแจ้งหนี้)</dt><dd>รายรับ ${F().money(L.revenue)} − ต้นทุนตรง ${F().money(L.direct)} − ปันส่วน ${F().money(L.alloc)} = <b>${money(L.profit)}</b> บาท</dd></dl>
      <p class="small muted">ค่าแรงของพนักงานทีม Home Care แบ่งเข้าสาย Home Care ตามสัดส่วนชั่วโมงที่ออกงานนอกสถานที่ · อัตราการใช้ชั่วโมง = ชั่วโมงบริการจริง ÷ ชั่วโมงทำงานที่มี (หักวันหยุดประจำสัปดาห์)</p></div>`));
  }

  /* ---------- แท็บ: กระแสเงินสด ---------- */
  function cashTab(el, ids) {
    const cur = C().ym(F().today());
    const hist = C().cashflow(ids, C().addYm(cur, -6), cur), fc = C().cashForecast(ids, 3), rows = hist.concat(fc);
    const last = hist[hist.length - 1];
    el.appendChild(U().h(U().kpis([
      ['เงินสดคงเหลือ (ประมาณ)', money(last.balance), ids ? 'สะสมจากต้นช่วง 7 เดือน (ไม่รวมยอดยกมา)' : `รวมยอดยกมา ${F().money(S().settings().openingCash)} บาท`, 'accent'],
      ['เงินเข้าเดือนนี้', F().money(last.totalIn), `รับชำระ ${F().money(last.cashIn)} + มัดจำ ${F().money(last.depIn)}`],
      ['เงินออกเดือนนี้', F().money(last.totalOut), `ค่าใช้จ่าย ${F().money(last.out)} + คืนมัดจำ ${F().money(last.depOut)}`],
      ['เงินมัดจำคงเหลือ (หนี้สิน)', F().money(C().depositLiability(ids)), 'ต้องคืนเมื่อสิ้นสุดสัญญา']
    ])));
    const card = U().h('<div class="card card-pad" style="margin-bottom:14px"><h3>กระแสเงินสด 7 เดือนล่าสุด + ประมาณการ 3 เดือน (บาท)</h3><div class="chart-box" style="height:300px"><canvas></canvas></div></div>');
    el.appendChild(card);
    chart(card.querySelector('canvas'), { data: { labels: rows.map(r => C().ymShort(r.ym) + (r.forecast ? '*' : '')), datasets: [
      { type: 'bar', label: 'เงินเข้า', data: rows.map(r => r.totalIn), backgroundColor: rows.map(r => r.forecast ? 'rgba(20,184,166,.4)' : '#14b8a6') },
      { type: 'bar', label: 'เงินออก', data: rows.map(r => r.totalOut), backgroundColor: rows.map(r => r.forecast ? 'rgba(249,115,22,.4)' : '#f97316') },
      { type: 'line', label: 'คงเหลือสะสม', data: rows.map(r => r.balance), borderColor: '#0f766e', backgroundColor: '#0f766e', segment: { borderDash: c => rows[c.p1DataIndex].forecast ? [6, 4] : undefined } }] }, options: { maintainAspectRatio: false } });
    el.appendChild(U().table({
      rows: rows, searchFn: false, exportName: 'กระแสเงินสด', pageSize: 15,
      columns: [
        { key: 'ym', label: 'เดือน', render: r => esc(C().ymLabel(r.ym)) + (r.forecast ? ' <span class="badge tone-info">ประมาณการ</span>' : ''), sort: r => r.ym, csv: r => r.ym + (r.forecast ? ' (ประมาณการ)' : '') },
        { key: 'totalIn', label: 'เงินเข้า', align: 'right', render: r => F().money(r.totalIn) },
        { key: 'totalOut', label: 'เงินออก', align: 'right', render: r => F().money(r.totalOut) },
        { key: 'net', label: 'สุทธิ', align: 'right', render: r => money(r.net), csv: r => r.net },
        { key: 'balance', label: 'คงเหลือสะสม', align: 'right', render: r => money(r.balance), csv: r => r.balance }
      ]
    }));
    el.appendChild(U().h(`<p class="small muted">เกณฑ์เงินสด: เงินเข้า = รับชำระจริง (ไม่รวมการหักเงินมัดจำ) + รับเงินมัดจำ · เงินออก = ค่าใช้จ่ายที่อนุมัติ (ตามวันที่เอกสาร) + คืนเงินมัดจำ
      · ประมาณการ = ค่าบริการตามสัญญาที่มีผล + Home Care เฉลี่ย 3 เดือน × อัตราการเก็บเงินได้จริง (${F().pct((fc[0] || {}).rate * 100)}) และเงินออกเฉลี่ย 3 เดือนล่าสุด · ยอดยกมาตั้งได้ที่ ตั้งค่าระบบ › การเงิน</p>`));
  }

  function render(el, params) {
    charts.forEach(c => c.destroy()); charts = [];
    const opts = scopeOpts();
    if (!st.scope || !opts.some(o => o.value === st.scope)) { const g = A().scopeIds(); st.scope = g ? g[0] : opts[0].value; }
    if (!st.fromYm) { const cur = C().ym(F().today()); st.fromYm = C().addYm(cur, -3); st.toYm = C().addYm(cur, -1); }
    const ids = idsOf(st.scope), p = period();
    if (params[0]) st.tab = params[0];
    const head = U().h(`<div><div class="page-head"><div><h2>การเงินและต้นทุน</h2><div class="sub">${esc(opts.find(o => o.value === st.scope).label)} · ${esc(p.label)} · คำนวณจากใบแจ้งหนี้ การรับชำระ และค่าใช้จ่ายจริงในระบบ</div></div>
      <div class="spacer"></div><button class="btn no-print" onclick="window.print()">พิมพ์ / PDF</button></div>
      <div class="row no-print" style="margin-bottom:12px;flex-wrap:wrap"><select class="f-sc" style="width:auto">${opts.map(o => `<option value="${esc(o.value)}" ${o.value === st.scope ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>
      <select class="f-pr" style="width:auto">${[['cur', 'เดือนนี้ (ยังไม่จบเดือน)'], ['last', 'เดือนที่แล้ว'], ['q', '3 เดือนล่าสุด'], ['h', '6 เดือนล่าสุด'], ['ytd', 'ตั้งแต่ต้นปี'], ['custom', 'กำหนดเอง']].map(([v, l]) => `<option value="${v}" ${v === st.preset ? 'selected' : ''}>${l}</option>`).join('')}</select>
      ${st.preset === 'custom' ? `<input type="month" class="f-from" value="${st.fromYm}" style="width:auto"><span>–</span><input type="month" class="f-to" value="${st.toYm}" style="width:auto">` : ''}</div></div>`);
    head.querySelector('.f-sc').addEventListener('change', e => { st.scope = e.target.value; E.app.route(); });
    head.querySelector('.f-pr').addEventListener('change', e => { st.preset = e.target.value; E.app.route(); });
    const fr = head.querySelector('.f-from'), to = head.querySelector('.f-to');
    if (fr) [fr, to].forEach(x => x.addEventListener('change', () => { if (fr.value && to.value) { st.fromYm = fr.value <= to.value ? fr.value : to.value; st.toYm = fr.value <= to.value ? to.value : fr.value; E.app.route(); } }));
    el.appendChild(head);
    el.appendChild(U().tabs([
      { key: 'pnl', label: 'กำไรขาดทุน', render: b => pnlTab(b, ids, p) },
      { key: 'cost', label: 'ต้นทุนและจุดคุ้มทุน', render: b => costTab(b, ids, p) },
      { key: 'homecare', label: 'Home Care', render: b => hcTab(b, ids, p) },
      { key: 'cash', label: 'กระแสเงินสด', render: b => cashTab(b, ids) }
    ], st.tab, k => { st.tab = k; history.replaceState(null, '', '#/finance/' + k); }));
  }
  E.app.register({ key: 'finance', phase: 4, render });
})(window.ECEMS);
