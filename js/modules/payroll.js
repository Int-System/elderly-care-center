/* เมนู 9 — เงินเดือน (Phase 4): สร้างงวด → คำนวณ (จากตารางเวร + งาน Home Care) → ตรวจ/แก้ → ส่งอนุมัติ → อนุมัติ (ลงค่าใช้จ่ายอัตโนมัติ) → พิมพ์สลิป */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const S = () => E.store, F = () => E.fmt, C = () => E.calc, U = () => E.ui, A = () => E.auth;
  const canEdit = () => A().can('payroll', 'edit');
  const brName = id => (S().get('branches', id) || {}).name || '';
  const staffOf = l => S().get('staff', l.staffId) || {};
  const nameOf = l => l.name || F().personName(staffOf(l));
  const posOf = l => l.position || staffOf(l).position || '';
  const payTypeOf = l => l.payType || staffOf(l).payType || 'monthly';
  const tryDo = (fn, ok) => { try { const r = fn(); if (ok) U().toast(ok); E.app.route(); return r; } catch (e) { U().alertBox(e.message, 'ทำรายการไม่สำเร็จ'); return null; } };
  const pendingApv = id => S().first('approvals', a => a.docId === id && a.status === 'pending');
  const num = x => Number(x) || 0;

  function printSlips(run, only) {
    const lines = (run.lines || []).filter(l => !only || l.staffId === only);
    U().printDoc(`สลิปเงินเดือน ${run.code}`, lines.map((l, i) => `<div style="${i ? 'page-break-before:always' : ''}"><h1>สลิปเงินเดือน (Payslip)</h1>
      <table class="kv"><tr><td>งวด</td><td>${esc(C().ymLabel(run.period))} · ${esc(run.code)}</td></tr><tr><td>สาขา</td><td>${esc(brName(run.branchId))}</td></tr>
      <tr><td>พนักงาน</td><td>${esc(nameOf(l))} (${esc(staffOf(l).code || '')}) · ${esc(posOf(l))}</td></tr><tr><td>วันจ่าย</td><td>${F().date(run.payDate)}</td></tr></table>
      <table><thead><tr><th>รายได้</th><th class="num">บาท</th><th>รายการหัก</th><th class="num">บาท</th></tr></thead><tbody>
      <tr><td>${payTypeOf(l) === 'monthly' ? 'เงินเดือน' : 'ค่าแรง'} (${num(l.workDays)} วันทำงาน${l.est ? ' — ประมาณ' : ''})</td><td class="num">${F().money(l.base)}</td><td>ประกันสังคม</td><td class="num">${F().money(l.sso)}</td></tr>
      <tr><td>OT ${num(l.otHours)} ชม.</td><td class="num">${F().money(l.ot)}</td><td>${esc(l.deductNote || 'รายการหักอื่น')}</td><td class="num">${F().money(l.deduct)}</td></tr>
      <tr><td>ค่าตอบแทนงาน Home Care</td><td class="num">${F().money(l.hcPay)}</td><td></td><td></td></tr>
      <tr><td>เบี้ยเลี้ยง</td><td class="num">${F().money(l.allowance)}</td><td></td><td></td></tr>
      <tr><td>โบนัส</td><td class="num">${F().money(l.bonus)}</td><td></td><td></td></tr><tr><td>สวัสดิการ</td><td class="num">${F().money(l.welfare)}</td><td></td><td></td></tr>
      <tr><td><b>รวมรายได้</b></td><td class="num"><b>${F().money(C().payslipGross(l))}</b></td><td><b>รวมรายการหัก</b></td><td class="num"><b>${F().money(num(l.sso) + num(l.deduct))}</b></td></tr>
      <tr><td colspan="3"><b>เงินได้สุทธิ</b></td><td class="num"><b>${F().money(C().payslipNet(l))}</b></td></tr></tbody></table>
      <div class="sign"><div>ผู้จ่ายเงิน</div><div>ผู้รับเงิน</div></div></div>`).join(''));
  }

  function slipForm(run, l) {
    U().formModal({
      title: `แก้สลิป ${nameOf(l)} — ${run.code}`, size: 'md',
      intro: `<div class="alert info small">ค่าจ้าง/OT/ค่าตอบแทน Home Care คำนวณจากตารางเวรและงาน Home Care (กด "คำนวณใหม่" เพื่อดึงข้อมูลล่าสุด) · แก้ได้เฉพาะรายการด้านล่าง</div>
        <p class="small">ค่าจ้าง ${F().money(l.base)} · OT ${F().money(l.ot)} · Home Care ${F().money(l.hcPay)} · ประกันสังคม ${F().money(l.sso)}</p>`,
      values: { allowance: l.allowance || 0, bonus: l.bonus || 0, welfare: l.welfare || 0, deduct: l.deduct || 0, deductNote: l.deductNote || '' },
      fields: [
        { key: 'allowance', label: 'เบี้ยเลี้ยง', type: 'money', min: 0 }, { key: 'bonus', label: 'โบนัส', type: 'money', min: 0 },
        { key: 'welfare', label: 'สวัสดิการ', type: 'money', min: 0 }, { key: 'deduct', label: 'รายการหักอื่น', type: 'money', min: 0 },
        { key: 'deductNote', label: 'รายละเอียดรายการหัก', full: true }
      ],
      onSave: v => { E.svc.updatePayslip(run.id, l.staffId, v); U().toast('บันทึกแล้ว'); E.app.route(); setTimeout(() => detail(run.id), 50); }
    });
  }

  function detail(id) {
    const run = S().get('payroll', id);
    if (!run) return;
    const t = C().payrollTotals(run), ed = canEdit() && ['draft', 'rejected'].includes(run.status) && A().inScope(run.branchId);
    const apv = pendingApv(id);
    const body = U().h(`<div><dl class="kv"><dt>สถานะ</dt><dd>${F().statusBadge('payrollStatus', run.status)}${run.approvedBy ? ` <span class="small muted">อนุมัติโดย ${esc(run.approvedBy)}</span>` : ''}</dd>
      <dt>สาขา / งวด</dt><dd>${esc(brName(run.branchId))} · ${esc(C().ymLabel(run.period))} · วันจ่าย ${F().date(run.payDate)}</dd>
      ${apv ? `<dt>รออนุมัติโดย</dt><dd>${esc(C().approverRule(apv))}</dd>` : ''}${run.voidReason ? `<dt>เหตุผลยกเลิก</dt><dd>${esc(run.voidReason)}</dd>` : ''}</dl>
      ${(run.lines || []).some(l => l.est) ? '<div class="alert warn small">บางรายการไม่มีตารางเวรในงวดนี้ — วันทำงานประมาณจากวันทำงานปกติ (หักวันหยุดประจำสัปดาห์) ตรวจสอบก่อนอนุมัติ</div>' : ''}
      <div class="grid grid-kpi" style="margin:10px 0">${U().kpi('จำนวนพนักงาน', F().int(t.people))}${U().kpi('รวมรายได้', F().money(t.gross))}${U().kpi('ประกันสังคม (ลูกจ้าง/นายจ้าง)', `${F().money(t.sso)} / ${F().money(t.employerSso)}`)}${U().kpi('เงินได้สุทธิรวม', F().money(t.net), '', 'accent')}${U().kpi('ต้นทุนค่าแรงรวม', F().money(t.gross + t.employerSso), 'รายได้รวม + ประกันสังคมนายจ้าง')}</div>
      <div class="tbl-wrap" style="max-height:52vh;overflow:auto"><table class="tbl"><thead><tr><th>พนักงาน</th><th class="num">วันทำงาน</th><th class="num">ค่าจ้าง</th><th class="num">OT</th><th class="num">Home Care</th><th class="num">เบี้ยเลี้ยง+โบนัส+สวัสดิการ</th><th class="num">ประกันสังคม</th><th class="num">หักอื่น</th><th class="num">สุทธิ</th><th></th></tr></thead><tbody>
      ${(run.lines || []).map(l => `<tr><td>${esc(nameOf(l))}<div class="small muted">${esc(posOf(l))} · ${esc(F().labels.payType[payTypeOf(l)] || '')}${l.hc ? ' · ทีม Home Care' : ''}</div></td>
        <td class="num">${num(l.workDays)}${l.est ? '<span title="ประมาณ">*</span>' : ''}${num(l.leaveDays) ? `<div class="small muted">ลา ${l.leaveDays}</div>` : ''}</td><td class="num">${F().money(l.base)}</td>
        <td class="num">${F().money(l.ot)}${num(l.otHours) ? `<div class="small muted">${l.otHours} ชม.</div>` : ''}</td><td class="num">${F().money(l.hcPay)}</td>
        <td class="num">${F().money(num(l.allowance) + num(l.bonus) + num(l.welfare))}</td><td class="num">${F().money(l.sso)}</td>
        <td class="num">${F().money(l.deduct)}${l.deductNote ? `<div class="small muted">${esc(l.deductNote)}</div>` : ''}</td><td class="num"><b>${F().money(C().payslipNet(l))}</b></td>
        <td class="actions">${ed ? `<button type="button" class="btn sm ghost" data-edit="${esc(l.staffId)}">แก้</button>` : ''}<button type="button" class="btn sm ghost" data-slip="${esc(l.staffId)}">สลิป</button></td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="2"><b>รวม</b></td><td class="num"><b>${F().money(t.base)}</b></td><td class="num"><b>${F().money(t.ot)}</b></td><td class="num"><b>${F().money(t.hcPay)}</b></td><td class="num"><b>${F().money(t.allowance + t.bonus + t.welfare)}</b></td><td class="num"><b>${F().money(t.sso)}</b></td><td class="num"><b>${F().money(t.deduct)}</b></td><td class="num"><b>${F().money(t.net)}</b></td><td></td></tr></tfoot></table></div>
      ${(run.history || []).length ? `<h3 style="margin-top:12px">ประวัติ</h3><ul class="small">${run.history.map(h => `<li>${F().dateTime(h.at)} — ${esc(h.by)}: ${esc(h.action)}${h.note ? ' (' + esc(h.note) + ')' : ''}</li>`).join('')}</ul>` : ''}</div>`);
    const footer = [{ label: 'ปิด', onClick: m => m.close() }, { label: 'พิมพ์สลิปทั้งหมด / PDF', onClick: () => printSlips(S().get('payroll', id)) }];
    if (ed) {
      footer.push({ label: 'คำนวณใหม่', onClick: m => { if (tryDo(() => E.svc.recalcPayroll(id), 'คำนวณใหม่แล้ว')) { m.close(); detail(id); } } });
      footer.push({ label: 'ส่งขออนุมัติ', cls: 'primary', onClick: async m => { if (await U().confirm(`ส่งงวด ${run.code} ขออนุมัติ? ต้นทุนค่าแรงรวม ${F().money(t.gross + t.employerSso)} บาท`)) { if (tryDo(() => E.svc.submitPayroll(id), 'ส่งขออนุมัติแล้ว')) m.close(); } } });
    }
    if (canEdit() && run.status !== 'cancelled' && A().inScope(run.branchId) && (run.status !== 'approved' || A().isHQ())) footer.push({ label: run.status === 'approved' ? 'ยกเลิก (Void)' : 'ยกเลิกงวด', cls: 'danger', onClick: async m => {
      const r = await U().promptText(`ยกเลิกงวด ${run.code}`, run.status === 'approved' ? 'เหตุผล (ระบบจะกลับรายการค่าใช้จ่ายค่าแรงของงวดนี้)' : 'เหตุผล', { danger: true });
      if (r != null && tryDo(() => E.svc.cancelPayroll(id, r), 'ยกเลิกงวดแล้ว')) m.close();
    } });
    if (apv && C().canDecide(apv).ok) {
      footer.push({ label: 'ไม่อนุมัติ', cls: 'danger', onClick: m => { m.close(); E.approvals.decide(apv, false); } });
      footer.push({ label: 'อนุมัติ', cls: 'primary', onClick: m => { m.close(); E.approvals.decide(apv, true); } });
    }
    const m = U().modal({ title: `งวดเงินเดือน ${run.code}`, size: 'xl', body, footer });
    body.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => { m.close(); slipForm(run, run.lines.find(l => l.staffId === b.dataset.edit)); }));
    body.querySelectorAll('[data-slip]').forEach(b => b.addEventListener('click', () => printSlips(run, b.dataset.slip)));
  }

  function createForm() {
    const brs = A().allowedBranches().filter(b => b.status === 'active' && A().inScope(b.id));
    const cur = C().ym(F().today());
    U().formModal({
      title: 'สร้างงวดเงินเดือน', size: 'md', saveLabel: 'สร้างและคำนวณ',
      intro: '<div class="alert info small">ระบบคำนวณจาก: วันทำงานและเวร OT ในตารางเวร · ค่าตอบแทนงาน Home Care ที่เสร็จสิ้นและยังไม่เข้ารอบ · ประกันสังคมตามอัตราในตั้งค่าระบบ</div>',
      values: { branchId: U().branchOne() || (brs[0] || {}).id, period: C().addYm(cur, -1) },
      fields: [
        { key: 'branchId', label: 'สาขา', type: 'select', required: true, options: brs.map(b => ({ value: b.id, label: b.name })) },
        { key: 'period', label: 'งวด', type: 'select', required: true, options: Array.from({ length: 6 }, (_, i) => { const ym = C().addYm(cur, -i); return { value: ym, label: C().ymLabel(ym) }; }) }
      ],
      onSave: v => { const r = E.svc.createPayrollRun(v.branchId, v.period); U().toast(`สร้างงวด ${r.code} แล้ว`); E.app.route(); setTimeout(() => detail(r.id), 50); }
    });
  }

  function runsTab(el) {
    const ids = A().scopeIds();
    const runs = S().all('payroll').filter(r => A().inScope(r.branchId) && A().allowedBranches().some(b => b.id === r.branchId));
    const last = C().addYm(C().ym(F().today()), -1);
    const lastRuns = runs.filter(r => r.period === last && r.status === 'approved');
    const lt = lastRuns.reduce((s, r) => { const t = C().payrollTotals(r); s.net += t.net; s.cost += t.gross + t.employerSso; s.n += t.people; return s; }, { net: 0, cost: 0, n: 0 });
    el.appendChild(U().h(U().kpis([
      [`เงินได้สุทธิ ${C().ymShort(last)} (อนุมัติแล้ว)`, F().money(lt.net), `${lt.n} คน`, 'accent'],
      [`ต้นทุนค่าแรง ${C().ymShort(last)}`, F().money(lt.cost), 'รวมประกันสังคมนายจ้าง (บาท)'],
      ['งวดรออนุมัติ', F().int(runs.filter(r => r.status === 'pending').length), 'งวด', runs.some(r => r.status === 'pending') ? 'warn' : ''],
      ['งวดร่าง / ไม่อนุมัติ', F().int(runs.filter(r => ['draft', 'rejected'].includes(r.status)).length), 'งวด']
    ])));
    if (canEdit()) {
      const bar = U().h('<div class="row" style="margin-bottom:10px"><button class="btn primary">+ สร้างงวดเงินเดือน</button><span class="small muted">อนุมัติแล้วระบบลงค่าใช้จ่ายหมวดค่าแรงพนักงานให้อัตโนมัติ (แยกเงินเดือน/ค่าแรงรายวัน/OT/Home Care/ประกันสังคมนายจ้าง)</span></div>');
      bar.firstElementChild.addEventListener('click', createForm);
      el.appendChild(bar);
    }
    el.appendChild(U().table({
      rows: () => runs, defaultSort: 'period', defaultDir: 'desc', exportName: 'งวดเงินเดือน', onRowClick: r => detail(r.id), searchFn: r => r.code + ' ' + brName(r.branchId),
      columns: [
        { key: 'code', label: 'เลขที่' }, { key: 'period', label: 'งวด', render: r => esc(C().ymLabel(r.period)), sort: r => r.period + r.branchId, csv: r => r.period },
        { key: 'br', label: 'สาขา', render: r => esc(brName(r.branchId)) },
        { key: 'n', label: 'พนักงาน', align: 'right', render: r => (r.lines || []).length, sort: r => (r.lines || []).length },
        { key: 'gross', label: 'รวมรายได้', align: 'right', render: r => F().money(C().payrollTotals(r).gross), sort: r => C().payrollTotals(r).gross, csv: r => C().payrollTotals(r).gross },
        { key: 'net', label: 'สุทธิ', align: 'right', render: r => F().money(C().payrollTotals(r).net), sort: r => C().payrollTotals(r).net, csv: r => C().payrollTotals(r).net },
        { key: 'cost', label: 'ต้นทุนค่าแรงรวม', align: 'right', render: r => { const t = C().payrollTotals(r); return F().money(t.gross + t.employerSso); }, sort: r => C().payrollTotals(r).gross, csv: r => { const t = C().payrollTotals(r); return C().r2(t.gross + t.employerSso); } },
        { key: 'status', label: 'สถานะ', render: r => F().statusBadge('payrollStatus', r.status), csv: r => F().statusText('payrollStatus', r.status) }
      ],
      filters: [{ key: 'status', label: 'สถานะ', options: F().options(F().labels.payrollStatus) }, ...(ids ? [] : [{ key: 'branchId', label: 'สาขา', options: A().allowedBranches().map(b => ({ value: b.id, label: b.code })) }])]
    }));
  }

  /* รายงานค่าแรงแยกสาขาและรายเดือน (เฉพาะงวดที่อนุมัติแล้ว) */
  function reportTab(el) {
    const cur = C().ym(F().today()), months = C().ymList(C().addYm(cur, -6), C().addYm(cur, -1));
    const brs = A().allowedBranches().filter(b => A().inScope(b.id));
    const cell = (b, ym) => { const r = S().first('payroll', x => x.branchId === b.id && x.period === ym && x.status === 'approved'); if (!r) return null; const t = C().payrollTotals(r); return { net: t.net, cost: t.gross + t.employerSso, n: t.people, ot: t.ot, hc: t.hcPay }; };
    const grid = brs.map(b => months.map(ym => cell(b, ym)));
    el.appendChild(U().h(`<div class="card card-pad" style="margin-bottom:14px"><h3>ต้นทุนค่าแรงรายเดือนแยกสาขา (บาท · รวมประกันสังคมนายจ้าง)</h3><div class="chart-box" style="height:280px"><canvas></canvas></div></div>`));
    const cv = el.querySelector('canvas');
    U().chart(cv, { type: 'bar', data: { labels: months.map(C().ymShort), datasets: brs.map((b, i) => ({ label: b.code, data: grid[i].map(c => c ? C().r2(c.cost) : 0), backgroundColor: ['#0f766e', '#14b8a6', '#f97316', '#7c3aed', '#0369a1'][i % 5] })) }, options: { maintainAspectRatio: false, scales: { y: { beginAtZero: true } } } });
    const t = U().h(`<div class="card"><div class="tbl-toolbar"><b>ตารางสรุป</b><div class="spacer"></div><button class="btn sm">Export CSV</button></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>สาขา</th>${months.map(m => `<th class="num">${esc(C().ymShort(m))}</th>`).join('')}<th class="num">รวม</th></tr></thead><tbody>
      ${brs.map((b, i) => `<tr><td>${esc(b.name)}</td>${grid[i].map(c => `<td class="num">${c ? `${F().money(c.cost)}<div class="small muted">${c.n} คน · OT ${F().money(c.ot)}</div>` : '<span class="muted">ยังไม่อนุมัติ</span>'}</td>`).join('')}<td class="num"><b>${F().money(grid[i].reduce((s, c) => s + (c ? c.cost : 0), 0))}</b></td></tr>`).join('')}</tbody></table></div></div>`);
    t.querySelector('button').addEventListener('click', () => U().exportCSV('รายงานค่าแรง', ['สาขา', ...months, 'รวม'], brs.map((b, i) => [b.name, ...grid[i].map(c => c ? C().r2(c.cost) : ''), C().r2(grid[i].reduce((s, c) => s + (c ? c.cost : 0), 0))])));
    el.appendChild(t);
  }

  function render(el, params) {
    el.appendChild(U().h(`<div class="page-head"><div><h2>เงินเดือน</h2><div class="sub">เงินเดือน/ค่าแรงรายวัน (จากตารางเวร) · OT · ค่าตอบแทน Home Care · เบี้ยเลี้ยง โบนัส สวัสดิการ · ประกันสังคม ${S().settings().ssoRate}% (ฐานสูงสุด ${F().money(S().settings().ssoMaxWage)} บาท) · ยอดสุทธิ</div></div></div>`));
    el.appendChild(U().tabs([{ key: 'runs', label: 'งวดเงินเดือน', render: runsTab }, { key: 'report', label: 'รายงานค่าแรงแยกสาขา', render: reportTab }], params[0] || 'runs', k => history.replaceState(null, '', '#/payroll/' + k)));
  }
  E.payroll = { detail };
  E.app.register({ key: 'payroll', phase: 4, render });
})(window.ECEMS);
