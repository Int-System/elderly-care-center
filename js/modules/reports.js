/* เมนู 23 — ศูนย์รายงาน (Phase 5)
 * รายงานผู้บริหาร 8 รายงาน + รายงานการดำเนินงาน 13 รายงาน — ทุกตัวเลขคำนวณจากข้อมูลจริงผ่าน calc*.js
 * ทุกรายงาน: กรองสาขา/ช่วงวันที่ (+ ตัวกรองในตาราง) · Export CSV (ทั้งรายงาน/รายตาราง) · พิมพ์/PDF พร้อมหัวกระดาษ
 * แสดงเฉพาะรายงาน/ข้อมูลที่ Role มีสิทธิ์ · รายละเอียดข้อมูลสุขภาพแสดงเฉพาะผู้มีสิทธิ์และบันทึกการเข้าดูใน Audit Log */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const S = () => E.store, F = () => E.fmt, C = () => E.calc, U = () => E.ui, A = () => E.auth;
  const COLORS = ['#0f766e', '#14b8a6', '#f97316', '#7c3aed', '#0369a1', '#64748b', '#be123c', '#65a30d'];
  const num = x => Number(x) || 0;
  const sum = (a, f) => a.reduce((s, x) => s + num(f(x)), 0);
  const st = { from: null, to: null, scope: null };
  const ranges = {}; /* ช่วงวันที่จำแยกกลุ่ม: ผู้บริหาร = เดือนที่แล้ว (ปิดงวดแล้ว), การดำเนินงาน = เดือนนี้ */
  let charts = [];

  /* ---------- ตัวช่วย ---------- */
  const brName = id => id ? ((S().get('branches', id) || {}).name || id) : 'สำนักงานใหญ่ (ส่วนกลาง)';
  const brCode = id => id ? ((S().get('branches', id) || {}).code || '') : 'สนญ.';
  const pName = id => { const p = S().get('patients', id); return p ? F().personName(p) : '–'; };
  const sName = id => { const s = S().get('staff', id); return s ? F().personName(s) : '–'; };
  const inIds = (ids, b) => !ids || ids.includes(b || '');
  const inRange = (d, ctx) => d && d.slice(0, 10) >= ctx.from && d.slice(0, 10) <= ctx.to;
  const age = iso => { if (!iso) return null; const b = F().parseISO(iso), t = new Date(); let a = t.getFullYear() - b.getFullYear(); if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) a--; return a; };
  const lbl = (map, k) => F().statusText(map, k);
  const money = () => A().can('revenue', 'view');
  const health = () => A().canViewHealth();
  const FMT = {
    money: v => v == null || !isFinite(v) ? '–' : `<span class="${v < 0 ? 'neg' : ''}">${F().money(v)}</span>`,
    int: v => v == null ? '–' : F().int(v), dec: v => v == null || !isFinite(v) ? '–' : F().money(v),
    pct: v => v == null || !isFinite(v) ? '–' : F().pct(v), date: v => v ? F().date(v) : '–', text: v => esc(v == null || v === '' ? '–' : v)
  };
  const NUMERIC = ['money', 'int', 'dec', 'pct'];
  const csvVal = (f, v) => v == null ? '' : (f === 'money' || f === 'dec') ? C().r2(v) : f === 'pct' ? (isFinite(v) ? C().r2(v) : '') : v;
  const col = (label, v, f = 'text', o = {}) => Object.assign({ label, v, f }, o);
  const scopedBranches = ctx => S().all('branches').filter(b => inIds(ctx.ids, b.id) && A().allowedBranches().some(x => x.id === b.id));

  /* ================= รายงานผู้บริหาร ================= */
  const EXEC = [
    { key: 'overview', title: 'ภาพรวมธุรกิจ', desc: 'ศูนย์ เตียง ผู้สูงอายุ พนักงาน และตัวเลขการเงินหลักของช่วงที่เลือก', perm: () => true,
      build: ctx => {
        const bs = C().bedStats(ctx.ids), ps = C().patientStats(ctx.ids), ss = C().staffStats(ctx.ids), es = C().equipmentStats(ctx.ids), per = C().patientPeriod(ctx.ids, ctx.from, ctx.to);
        const k = [['ศูนย์ที่เปิดดำเนินงาน', F().int(scopedBranches(ctx).filter(b => b.status === 'active').length), `ทั้งหมด ${scopedBranches(ctx).length} ศูนย์`],
          ['เตียงทั้งหมด / ใช้งาน', `${F().int(bs.total)} / ${F().int(bs.occupied)}`, `ว่าง ${bs.available} · อัตราการใช้เตียง ${F().pct(bs.occupancyPct)}`],
          ['ผู้เข้าพักปัจจุบัน', F().int(ps.current), `รอเข้าพัก ${ps.waiting} · Home Care ${ps.homecareActive}`],
          ['รับเข้า / จำหน่ายออก (ช่วงนี้)', `${per.admitted} / ${per.discharged}`, 'คน'],
          ['พนักงานที่ทำงาน', F().int(ss.active), `ผู้ดูแล ${ss.carers} คน`],
          ['อุปกรณ์ / มูลค่าคงคลัง', `${F().int(es.items)} รายการ`, `สินค้าคงคลัง ${F().money(C().inventoryValue(ctx.ids))} บาท`]];
        let P = null;
        if (money()) {
          P = C().pnl(ctx.ids, ctx.from, ctx.to);
          const cp = C().costPerPatient(ctx.ids, ctx.from, ctx.to), ag = C().aging(ctx.ids);
          k.push(['รายรับ', F().money(P.revenue), 'บาท (ใบแจ้งหนี้ที่ออก)', 'accent'], ['รายจ่าย', F().money(P.expense), 'บาท (อนุมัติแล้ว)'], ['กำไร (ขาดทุน)', FMT.money(P.profit), P.margin == null ? '' : `อัตรากำไร ${F().pct(P.margin)}`, P.profit < 0 ? 'danger' : ''],
            ['ต้นทุนต่อผู้สูงอายุ / เดือน', cp.perMonth == null ? '–' : F().money(cp.perMonth), 'บาท'], ['ยอดค้างชำระ', F().money(ag.total), `เกินกำหนด ${F().money(ag.overdue)} บาท`]);
        }
        const rows = scopedBranches(ctx).map(b => { const s = C().bedStats([b.id]), p = C().patientStats([b.id]), t = C().staffStats([b.id]); const f = money() ? C().pnl([b.id], ctx.from, ctx.to) : {}; return { b, s, p, t, f }; });
        const cols = [col('สาขา', r => r.b.name), col('สถานะ', r => lbl('branchStatus', r.b.status)), col('เตียง', r => r.s.total, 'int', { sum: 1 }), col('ใช้งาน', r => r.s.occupied, 'int', { sum: 1 }),
          col('อัตราการใช้เตียง', r => r.s.occupancyPct, 'pct'), col('ผู้เข้าพัก', r => r.p.current, 'int', { sum: 1 }), col('Home Care', r => r.p.homecareActive, 'int', { sum: 1 }), col('พนักงาน', r => r.t.active, 'int', { sum: 1 })];
        if (money()) cols.push(col('รายรับ', r => r.f.revenue, 'money', { sum: 1 }), col('รายจ่ายสาขา', r => r.f.expense, 'money', { sum: 1 }), col('กำไรก่อนปันส่วน', r => r.f.profit, 'money', { sum: 1 }));
        const charts = [{ title: 'อัตราการใช้เตียงแต่ละสาขา (%)', type: 'bar', labels: rows.map(r => r.b.code), datasets: [{ label: '%', data: rows.map(r => C().r2(r.s.occupancyPct || 0)), backgroundColor: '#14b8a6' }], opts: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, max: 100 } } } }];
        if (P) { const cats = C().expenseCatNames(); charts.push({ title: 'สัดส่วนค่าใช้จ่าย', type: 'doughnut', labels: cats, datasets: [{ data: cats.map(c => P.byCat[c]), backgroundColor: COLORS }], opts: { plugins: { legend: { position: 'right' } } } }); }
        return { kpis: k, charts, tables: [{ title: 'สรุปรายสาขา', cols, rows }], note: ctx.ids ? 'มุมมองรายสาขาไม่รวมค่าใช้จ่ายส่วนกลาง' : '' };
      } },
    { key: 'branchperf', title: 'ผลประกอบการทุกสาขา', desc: 'รายรับ รายจ่าย กำไรก่อน/หลังปันส่วนค่าใช้จ่ายส่วนกลาง ต้นทุนต่อคน ลูกหนี้', perm: () => A().can('finance', 'view'),
      build: ctx => {
        const all = C().pnl(null, ctx.from, ctx.to);
        const rows = scopedBranches(ctx).map(b => {
          const x = C().pnl([b.id], ctx.from, ctx.to), cp = C().costPerPatient([b.id], ctx.from, ctx.to), ag = C().aging([b.id]);
          const al = all.revenue ? C().r2(all.exp.central * x.revenue / all.revenue) : 0;
          return { b, x, cp, ag, al, net: x.profit - al };
        });
        const cols = [col('สาขา', r => r.b.name), col('รายรับในศูนย์', r => r.x.rev.residential, 'money', { sum: 1 }), col('รายรับ Home Care', r => r.x.rev.homecare, 'money', { sum: 1 }), col('รวมรายรับ', r => r.x.revenue, 'money', { sum: 1 }),
          col('รายจ่ายสาขา', r => r.x.expense, 'money', { sum: 1 }), col('กำไรระดับสาขา', r => r.x.profit, 'money', { sum: 1 }), col('ปันส่วนส่วนกลาง', r => r.al, 'money', { sum: 1 }), col('กำไรหลังปันส่วน', r => r.net, 'money', { sum: 1 }),
          col('อัตรากำไร', r => r.x.revenue ? r.net / r.x.revenue * 100 : null, 'pct'), col('วันพักจริง', r => r.cp.patientDays, 'int', { sum: 1 }), col('ต้นทุน/คน/เดือน', r => r.cp.perMonth, 'money'), col('ค้างชำระ', r => r.ag.total, 'money', { sum: 1 })];
        return { kpis: [['รายรับรวม', F().money(all.revenue), 'บาท', 'accent'], ['รายจ่ายรวม (รวมส่วนกลาง)', F().money(all.expense), `ส่วนกลาง ${F().money(all.exp.central)} บาท`], ['กำไรสุทธิ', FMT.money(all.profit), all.margin == null ? '' : `อัตรากำไร ${F().pct(all.margin)}`, all.profit < 0 ? 'danger' : ''], ['สาขาที่ขาดทุนหลังปันส่วน', F().int(rows.filter(r => r.net < 0).length), 'สาขา', rows.some(r => r.net < 0) ? 'warn' : '']],
          charts: [{ title: 'รายรับ รายจ่าย กำไรหลังปันส่วน (บาท)', type: 'bar', labels: rows.map(r => r.b.code), datasets: [{ label: 'รายรับ', data: rows.map(r => r.x.revenue), backgroundColor: '#14b8a6' }, { label: 'รายจ่าย+ปันส่วน', data: rows.map(r => C().r2(r.x.expense + r.al)), backgroundColor: '#f97316' }, { label: 'กำไรหลังปันส่วน', data: rows.map(r => C().r2(r.net)), backgroundColor: rows.map(r => r.net < 0 ? '#dc2626' : '#0f766e') }] }],
          tables: [{ title: 'ผลประกอบการรายสาขา', cols, rows }], note: 'ปันส่วนค่าใช้จ่ายส่วนกลางตามสัดส่วนรายรับของสาขาเทียบรายรับรวมทุกสาขา · ต้นทุน/คน/เดือน = ค่าใช้จ่ายสายดูแลในศูนย์ ÷ วันพักจริง × 30.44' };
      } },
    { key: 'pnl', title: 'กำไรขาดทุน', desc: 'งบกำไรขาดทุนรายเดือน (เกณฑ์คงค้าง) แยกรายรับตามสายธุรกิจและค่าใช้จ่ายตามหมวด', perm: () => A().can('finance', 'view'),
      build: ctx => {
        const months = ctx.months, ps = months.map(ym => { const r = clip(ym, ctx); return C().pnl(ctx.ids, r.from, r.to); }), tot = C().pnl(ctx.ids, ctx.from, ctx.to);
        const line = (label, f, kind) => ({ label, kind, vals: ps.map(f), total: f(tot) });
        const rows = [line('รายรับ — ดูแลในศูนย์', p => p.rev.residential), line('รายรับ — Home Care', p => p.rev.homecare), line('รวมรายรับ', p => p.revenue, 'total'),
          ...C().expenseCatNames().map(c => line('ค่าใช้จ่าย — ' + c, p => p.byCat[c] || 0)), line('รวมค่าใช้จ่าย', p => p.expense, 'total'),
          line('กำไร (ขาดทุน)', p => p.profit, 'total'), line('อัตรากำไร (%)', p => p.margin, 'pct'), line('ต้นทุนคงที่', p => p.fixed), line('ต้นทุนผันแปร', p => p.variable)];
        const cols = [col('รายการ', r => r.label, 'text', { html: r => r.kind === 'total' ? `<b>${esc(r.label)}</b>` : esc(r.label) }),
          ...months.map((ym, i) => col(C().ymShort(ym), r => r.vals[i], 'money', { fmtRow: r => r.kind === 'pct' ? 'pct' : 'money' })), col('รวมช่วง', r => r.total, 'money', { fmtRow: r => r.kind === 'pct' ? 'pct' : 'money' })];
        return { kpis: [['รายรับ', F().money(tot.revenue), 'บาท', 'accent'], ['ค่าใช้จ่าย', F().money(tot.expense), 'บาท'], ['กำไร (ขาดทุน)', FMT.money(tot.profit), 'บาท', tot.profit < 0 ? 'danger' : ''], ['อัตรากำไร', FMT.pct(tot.margin), '']],
          charts: [{ title: 'รายรับ ค่าใช้จ่าย และกำไรรายเดือน (บาท)', mixed: true, labels: months.map(C().ymShort), datasets: [{ type: 'bar', label: 'รายรับ', data: ps.map(p => p.revenue), backgroundColor: '#14b8a6' }, { type: 'bar', label: 'ค่าใช้จ่าย', data: ps.map(p => p.expense), backgroundColor: '#f97316' }, { type: 'line', label: 'กำไร', data: ps.map(p => p.profit), borderColor: '#0f766e', backgroundColor: '#0f766e' }] }],
          tables: [{ title: 'งบกำไรขาดทุนรายเดือน', cols, rows, noSort: true }], note: 'เกณฑ์คงค้าง: รายรับตามวันที่ออกใบแจ้งหนี้ (ไม่รวมที่ยกเลิก) · ค่าใช้จ่ายเฉพาะที่อนุมัติแล้ว · เงินมัดจำไม่นับเป็นรายรับ' + pendingNote(ctx) };
      } },
    { key: 'revexp', title: 'รายรับรายจ่าย', desc: 'รายรับตามใบแจ้งหนี้เทียบเงินรับจริง รายจ่ายตามหมวด และกระแสเงินสดรายเดือน', perm: () => A().can('finance', 'view'),
      build: ctx => {
        const rows = ctx.months.map(ym => { const r = clip(ym, ctx); const inv = C().invoiceList(ctx.ids, r.from, r.to), ex = C().expenseList(ctx.ids, r.from, r.to), cm = C().cashMonth(ctx.ids, ym);
          const billed = sum(inv, i => i.total); return { ym, billed, n: inv.length, cashIn: cm.cashIn, dep: cm.depIn - cm.depOut, exp: sum(ex, e => e.amount), cashOut: cm.out, net: billed - sum(ex, e => e.amount), cashNet: cm.net }; });
        const inv = C().invoiceList(ctx.ids, ctx.from, ctx.to), byType = {};
        inv.forEach(i => (i.lines || []).forEach(l => { const k = l.type || 'อื่น ๆ'; byType[k] = (byType[k] || 0) + num(l.amount); }));
        const disc = sum(inv, i => i.discount), tRev = sum(inv, i => i.total);
        const tRows = Object.entries(byType).map(([type, amount]) => ({ type, amount })).sort((a, b) => b.amount - a.amount);
        if (disc) tRows.push({ type: 'หัก ส่วนลด', amount: -disc });
        const P = C().pnl(ctx.ids, ctx.from, ctx.to), cats = C().expenseCatNames();
        return { kpis: [['ออกใบแจ้งหนี้', F().money(tRev), `${inv.length} ใบ (บาท)`, 'accent'], ['รับเงินจริง', F().money(sum(rows, r => r.cashIn)), 'บาท (ไม่รวมหักมัดจำ)'], ['อัตราการเก็บเงิน', FMT.pct(tRev ? sum(rows, r => r.cashIn) / tRev * 100 : null), 'เงินรับ ÷ ใบแจ้งหนี้'], ['ค่าใช้จ่ายอนุมัติ', F().money(P.expense), 'บาท']],
          charts: [{ title: 'ใบแจ้งหนี้ เงินรับจริง และค่าใช้จ่าย (บาท)', type: 'bar', labels: rows.map(r => C().ymShort(r.ym)), datasets: [{ label: 'ใบแจ้งหนี้', data: rows.map(r => r.billed), backgroundColor: '#14b8a6' }, { label: 'เงินรับจริง', data: rows.map(r => r.cashIn), backgroundColor: '#0369a1' }, { label: 'ค่าใช้จ่าย', data: rows.map(r => r.exp), backgroundColor: '#f97316' }] }],
          tables: [
            { title: 'สรุปรายเดือน', rows, cols: [col('เดือน', r => C().ymLabel(r.ym)), col('ใบแจ้งหนี้ (ใบ)', r => r.n, 'int', { sum: 1 }), col('ยอดใบแจ้งหนี้', r => r.billed, 'money', { sum: 1 }), col('รับเงินจริง', r => r.cashIn, 'money', { sum: 1 }), col('มัดจำรับ−คืน', r => r.dep, 'money', { sum: 1 }),
              col('ค่าใช้จ่าย (คงค้าง)', r => r.exp, 'money', { sum: 1 }), col('จ่ายจริง', r => r.cashOut, 'money', { sum: 1 }), col('สุทธิ (คงค้าง)', r => r.net, 'money', { sum: 1 }), col('สุทธิ (เงินสด)', r => r.cashNet, 'money', { sum: 1 })] },
            { title: 'รายรับแยกประเภท', rows: tRows, cols: [col('ประเภทรายรับ', r => r.type), col('จำนวนเงิน', r => r.amount, 'money', { sum: 1 }), col('สัดส่วน', r => tRev ? r.amount / tRev * 100 : null, 'pct')] },
            { title: 'ค่าใช้จ่ายแยกหมวด', rows: cats.map(c => ({ c, a: P.byCat[c] })), cols: [col('หมวด', r => r.c), col('จำนวนเงิน', r => r.a, 'money', { sum: 1 }), col('สัดส่วน', r => P.expense ? r.a / P.expense * 100 : null, 'pct')] }
          ] };
      } },
    { key: 'costpp', title: 'ต้นทุนต่อผู้สูงอายุ', desc: 'วันพักจริง (Patient-days) ต้นทุนและรายรับต่อคนต่อเดือน แยกสาขาและเดือน', perm: () => A().can('finance', 'view'),
      build: ctx => {
        const brs = scopedBranches(ctx), rows = [];
        ctx.months.forEach(ym => { const r = clip(ym, ctx); brs.forEach(b => { const cp = C().costPerPatient([b.id], r.from, r.to); const rev = sum(C().invoiceList([b.id], r.from, r.to, { line: 'residential' }), i => i.total);
          rows.push({ ym, b, cp, revPM: cp.patientDays ? rev / cp.patientDays * 30.4375 : null }); }); });
        const all = C().costPerPatient(ctx.ids, ctx.from, ctx.to);
        return { kpis: [['ต้นทุนเฉลี่ย/คน/เดือน', all.perMonth == null ? '–' : F().money(all.perMonth), 'บาท', 'accent'], ['ต้นทุนต่อวันพัก', all.perDay == null ? '–' : F().money(all.perDay), 'บาท'], ['วันพักจริง', F().int(all.patientDays), `เฉลี่ย ${F().money(all.avgResidents)} คน/วัน`], ['ต้นทุนสายดูแลในศูนย์', F().money(all.cost), 'บาท']],
          charts: [{ title: 'ต้นทุนต่อผู้สูงอายุต่อเดือน (บาท)', type: 'line', labels: ctx.months.map(C().ymShort), datasets: brs.map((b, i) => ({ label: b.code, data: ctx.months.map(ym => { const x = rows.find(r => r.ym === ym && r.b.id === b.id); return x && x.cp.perMonth != null ? C().r2(x.cp.perMonth) : null; }), borderColor: COLORS[i % 8], backgroundColor: COLORS[i % 8] })) }],
          tables: [{ title: 'รายเดือน × สาขา', rows, cols: [col('เดือน', r => C().ymLabel(r.ym), 'text', { sortV: r => r.ym }), col('สาขา', r => r.b.code), col('วันพักจริง', r => r.cp.patientDays, 'int', { sum: 1 }), col('ผู้พักเฉลี่ย/วัน', r => r.cp.avgResidents, 'dec'),
            col('ต้นทุนสายในศูนย์', r => r.cp.cost, 'money', { sum: 1 }), col('ต้นทุน/วันพัก', r => r.cp.perDay, 'money'), col('ต้นทุน/คน/เดือน', r => r.cp.perMonth, 'money'), col('รายรับ/คน/เดือน', r => r.revPM, 'money'), col('ส่วนต่าง/คน/เดือน', r => r.revPM != null && r.cp.perMonth != null ? r.revPM - r.cp.perMonth : null, 'money')],
            filters: [{ key: 'b', label: 'สาขา', options: brs.map(b => ({ value: b.id, label: b.code })), test: (r, v) => r.b.id === v }] }], note: 'นับเฉพาะค่าใช้จ่ายสายดูแลในศูนย์ (ไม่รวม Home Care และส่วนกลาง) · เดือนปัจจุบันคิดถึงวันนี้' };
      } },
    { key: 'compare', title: 'เปรียบเทียบสาขา', desc: 'ตัวชี้วัดการดำเนินงาน การเงิน คุณภาพ และความปลอดภัย เทียบทุกสาขาในตารางเดียว', perm: () => true,
      build: ctx => {
        const brs = scopedBranches(ctx);
        const d = brs.map(b => {
          const ids = [b.id], s = C().bedStats(ids), p = C().patientStats(ids), t = C().staffStats(ids), em = C().emergencyStats(ids, ctx.from, ctx.to), is = C().issueStats(ids);
          const qm = C().qualityMatrix(ids, ctx.from, ctx.to), qv = Object.values(qm), q = qv.length ? sum(qv, x => x.sum) / sum(qv, x => x.n) : null;
          const mas = medAdmins(ids, ctx), comp = mas.length ? mas.filter(m => m.status === 'given').length / mas.length * 100 : null;
          const o = { s, p, t, em, is, q, comp, hc: C().homecareStats(ids, ctx.from, ctx.to) };
          if (money()) { o.f = C().pnl(ids, ctx.from, ctx.to); o.cp = C().costPerPatient(ids, ctx.from, ctx.to); o.ag = C().aging(ids); }
          return o;
        });
        const M = [['เตียงทั้งหมด', x => x.s.total, 'int'], ['อัตราการใช้เตียง', x => x.s.occupancyPct, 'pct'], ['ผู้เข้าพักปัจจุบัน', x => x.p.current, 'int'], ['รอเข้าพัก', x => x.p.waiting, 'int'], ['ลูกค้า Home Care', x => x.p.homecareActive, 'int'],
          ['งาน Home Care เสร็จ (ช่วงนี้)', x => x.hc.completed, 'int'], ['ชั่วโมง Home Care', x => x.hc.hours, 'dec'], ['พนักงานที่ทำงาน', x => x.t.active, 'int'], ['ผู้สูงอายุต่อผู้ดูแล 1 คน', x => x.t.carers ? x.p.current / x.t.carers : null, 'dec'],
          ['ให้ยาตรงตามสั่ง (%)', x => x.comp, 'pct'], ['เหตุฉุกเฉิน (ช่วงนี้)', x => x.em.total, 'int'], ['ส่งต่อโรงพยาบาล', x => x.em.referred, 'int'], ['คะแนนคุณภาพเฉลี่ย', x => x.q, 'pct'], ['เรื่องคุณภาพค้างแก้ไข', x => x.is.open, 'int'], ['เรื่องเลยกำหนด', x => x.is.overdue, 'int']];
        if (money()) M.push(['รายรับ (ช่วงนี้)', x => x.f.revenue, 'money'], ['รายจ่ายสาขา', x => x.f.expense, 'money'], ['กำไรก่อนปันส่วน', x => x.f.profit, 'money'], ['อัตรากำไร', x => x.f.margin, 'pct'], ['ต้นทุน/คน/เดือน', x => x.cp.perMonth, 'money'], ['ยอดค้างชำระ', x => x.ag.total, 'money']);
        const rows = M.map(([label, f, fm]) => ({ label, vals: d.map(f), fm }));
        return { kpis: [], tables: [{ title: 'ตัวชี้วัดเทียบสาขา', rows, noSort: true, cols: [col('ตัวชี้วัด', r => r.label), ...brs.map((b, i) => col(b.code, r => r.vals[i], 'money', { fmtRow: r => r.fm }))] }],
          charts: [{ title: 'อัตราการใช้เตียง / ให้ยาตรงตามสั่ง / คะแนนคุณภาพ (%)', type: 'bar', labels: brs.map(b => b.code), datasets: [{ label: 'อัตราการใช้เตียง', data: d.map(x => C().r2(x.s.occupancyPct || 0)), backgroundColor: '#14b8a6' }, { label: 'ให้ยาตรงตามสั่ง', data: d.map(x => C().r2(x.comp || 0)), backgroundColor: '#0369a1' }, { label: 'คะแนนคุณภาพ', data: d.map(x => C().r2(x.q || 0)), backgroundColor: '#7c3aed' }], opts: { scales: { y: { beginAtZero: true, max: 100 } } } }],
          note: 'ตัวเลขสถานะ (เตียง ผู้เข้าพัก พนักงาน เรื่องค้าง) เป็นค่า ณ ปัจจุบัน · ตัวเลขอื่นตามช่วงวันที่ที่เลือก' };
      } },
    { key: 'budget', title: 'งบประมาณ', desc: 'งบประมาณเทียบค่าใช้จ่ายจริงรายสาขา × หมวด (ปีของวันที่สิ้นสุด)', perm: () => A().can('budget', 'view'),
      build: ctx => {
        const year = Number(ctx.to.slice(0, 4)), cy = Number(F().today().slice(0, 4)), up = year < cy ? 12 : year > cy ? 0 : Number(F().today().slice(5, 7));
        const rows = C().budgetRows(year, ctx.ids, up || 12), mB = Array(12).fill(0), mA = Array(12).fill(0);
        rows.forEach(r => r.budget.forEach((v, i) => { mB[i] += v; mA[i] += r.actual[i]; }));
        const t = rows.reduce((s, r) => { s.b += r.budgetYear; s.bt += r.budgetYtd; s.at += r.actualYtd; return s; }, { b: 0, bt: 0, at: 0 });
        const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
        return { kpis: [[`งบทั้งปี ${year + 543}`, F().money(t.b), 'บาท', 'accent'], ['งบสะสม', F().money(t.bt), up ? `ถึง ${MON[up - 1]}` : ''], ['ใช้จริงสะสม', F().money(t.at), t.bt ? `${F().pct(t.at / t.bt * 100)} ของงบสะสม` : '', t.bt && t.at > t.bt ? 'danger' : ''], ['หมวดเกินงบสะสม', F().int(rows.filter(r => r.budgetYtd > 0 && r.actualYtd > r.budgetYtd).length), 'สาขา × หมวด']],
          charts: [{ title: `งบเทียบใช้จริงรายเดือน ปี ${year + 543} (บาท)`, mixed: true, labels: MON, datasets: [{ type: 'bar', label: 'ใช้จริง', data: mA.map(C().r2), backgroundColor: mA.map((a, i) => mB[i] && a > mB[i] ? '#dc2626' : '#14b8a6') }, { type: 'line', label: 'งบประมาณ', data: mB.map(C().r2), borderColor: '#f97316', backgroundColor: '#f97316' }] }],
          tables: [{ title: 'งบเทียบจริงรายสาขา × หมวด', rows, cols: [col('สาขา', r => brName(r.branchId)), col('หมวด', r => r.category), col('งบทั้งปี', r => r.budgetYear, 'money', { sum: 1 }), col('งบสะสม', r => r.budgetYtd, 'money', { sum: 1 }), col('ใช้จริงสะสม', r => r.actualYtd, 'money', { sum: 1 }),
            col('% ใช้ (สะสม)', r => r.pctYtd === Infinity ? null : r.pctYtd, 'pct'), col('คงเหลือทั้งปี', r => r.remaining, 'money', { sum: 1 })],
            filters: [{ key: 'c', label: 'หมวด', options: C().expenseCatNames().map(x => ({ value: x, label: x })), test: (r, v) => r.category === v }, { key: 'o', label: 'สถานะ', options: [{ value: 'over', label: 'เกินงบสะสม' }], test: r => r.budgetYtd > 0 && r.actualYtd > r.budgetYtd }] }],
          note: 'ปีงบประมาณ = ปีของวันที่สิ้นสุดที่เลือก · ใช้จริง = ค่าใช้จ่ายที่อนุมัติแล้ว' };
      } },
    { key: 'lines', title: 'ผลประกอบการแยกสายธุรกิจ', desc: 'ดูแลในศูนย์ เทียบ บริการนอกสถานที่ (Home Care) รายเดือน พร้อมเศรษฐศาสตร์ต่อชั่วโมง', perm: () => A().can('finance', 'view'),
      build: ctx => {
        const rows = [];
        ctx.months.forEach(ym => { const r = clip(ym, ctx), p = C().pnl(ctx.ids, r.from, r.to); [['residential', 'ดูแลในศูนย์'], ['homecare', 'Home Care']].forEach(([k, n]) => rows.push(Object.assign({ ym, n }, p.lines[k]))); });
        const h = C().hcEconomics(ctx.ids, ctx.from, ctx.to), tot = C().pnl(ctx.ids, ctx.from, ctx.to).lines;
        return { kpis: [['กำไรดูแลในศูนย์', FMT.money(tot.residential.profit), `อัตรากำไร ${FMT.pct(tot.residential.margin)}`, 'accent'], ['กำไร Home Care', FMT.money(tot.homecare.profit), `อัตรากำไร ${FMT.pct(tot.homecare.margin)}`],
            ['Home Care กำไร/ชั่วโมง', h.profitPerHour == null ? '–' : FMT.money(h.profitPerHour), `${F().money(h.hours)} ชม. · ${h.visits} งาน`], ['อัตราการใช้ชั่วโมงทีม Home Care', FMT.pct(h.utilPct), h.beHours == null ? '' : `จุดคุ้มทุน ${F().int(h.beHours)} ชม./เดือน`]],
          charts: [{ title: 'กำไรรายเดือนแยกสายธุรกิจ (บาท)', type: 'bar', labels: ctx.months.map(C().ymShort), datasets: [{ label: 'ดูแลในศูนย์', data: ctx.months.map(ym => (rows.find(r => r.ym === ym && r.n === 'ดูแลในศูนย์') || {}).profit), backgroundColor: '#0f766e' }, { label: 'Home Care', data: ctx.months.map(ym => (rows.find(r => r.ym === ym && r.n === 'Home Care') || {}).profit), backgroundColor: '#f97316' }] }],
          tables: [{ title: 'รายเดือน × สายธุรกิจ', rows, cols: [col('เดือน', r => C().ymLabel(r.ym), 'text', { sortV: r => r.ym }), col('สายธุรกิจ', r => r.n), col('รายรับ', r => r.revenue, 'money', { sum: 1 }), col('ต้นทุนทางตรง', r => r.direct, 'money', { sum: 1 }), col('ปันส่วนส่วนกลาง', r => r.alloc, 'money', { sum: 1 }), col('กำไร (ขาดทุน)', r => r.profit, 'money', { sum: 1 }), col('อัตรากำไร', r => r.margin, 'pct')],
            filters: [{ key: 'n', label: 'สายธุรกิจ', options: [{ value: 'ดูแลในศูนย์', label: 'ดูแลในศูนย์' }, { value: 'Home Care', label: 'Home Care' }] }] }],
          note: (S().settings().centralAllocation === 'revenue' ? 'ปันส่วนค่าใช้จ่ายส่วนกลางตามสัดส่วนรายรับ' : 'ไม่ปันส่วนค่าใช้จ่ายส่วนกลาง') + (ctx.ids ? ' · มุมมองรายสาขาไม่มีค่าใช้จ่ายส่วนกลาง' : '') };
      } }
  ];

  /* ================= รายงานการดำเนินงาน ================= */
  const pStatus = p => p.customerType === 'homecare' ? lbl('homecareStatus', p.homecareStatus) : lbl('patientStatus', p.status);
  function medAdmins(ids, ctx) {
    const rx = {}; S().all('medications').forEach(m => { rx[m.id] = m; });
    return S().all('med_admins').filter(a => a.date >= ctx.from && a.date <= ctx.to && rx[a.orderId] && inIds(ids, rx[a.orderId].branchId)).map(a => Object.assign({ rx: rx[a.orderId] }, a));
  }
  const OPS = [
    { key: 'patients', title: 'ผู้สูงอายุ', desc: 'จำนวนตามสถานะ รับเข้า/จำหน่าย/ย้าย ในช่วง และทะเบียน (ไม่แสดงเลขบัตรและข้อมูลสุขภาพ)', perm: () => A().can('patients', 'view'),
      build: ctx => {
        const ps = C().patientStats(ctx.ids), list = S().all('patients').filter(p => inIds(ctx.ids, p.branchId) && A().inScope(p.branchId));
        const adm = S().all('admissions').filter(a => inIds(ctx.ids, a.branchId) && inRange(a.date, ctx));
        const by = scopedBranches(ctx).map(b => { const x = C().patientStats([b.id]); return { b, x }; });
        return { kpis: [['ในทะเบียน', F().int(ps.total), 'คน', 'accent'], ['เข้าพักปัจจุบัน', F().int(ps.current), `กลับบ้านชั่วคราว ${ps.home_leave}`], ['รอเข้าพัก / จองเตียง', `${ps.waiting} / ${ps.reserved}`, 'คน'], ['ลูกค้า Home Care', F().int(ps.homecareActive), 'คน'], ['รายการเข้า-ออก (ช่วงนี้)', F().int(adm.length), 'รายการ']],
          tables: [
            { title: 'จำนวนตามสถานะแยกสาขา', rows: by, cols: [col('สาขา', r => r.b.name), col('เข้าพัก', r => r.x.admitted, 'int', { sum: 1 }), col('กลับบ้านชั่วคราว', r => r.x.home_leave, 'int', { sum: 1 }), col('จองเตียง', r => r.x.reserved, 'int', { sum: 1 }), col('รอเข้าพัก', r => r.x.waiting, 'int', { sum: 1 }), col('จำหน่ายออก', r => r.x.discharged, 'int', { sum: 1 }), col('Home Care', r => r.x.homecareActive, 'int', { sum: 1 }), col('รวมในทะเบียน', r => r.x.total, 'int', { sum: 1 })] },
            { title: 'รายการรับเข้า / ย้าย / จำหน่าย ในช่วง', rows: adm, cols: [col('วันที่', r => r.date, 'date', { sortV: r => r.date }), col('ผู้สูงอายุ', r => pName(r.patientId)), col('สาขา', r => brCode(r.branchId)), col('รายการ', r => lbl('admissionType', r.type)), col('เตียง', r => r.bedId ? C().bedLabel(S().get('beds', r.bedId)) : '–'), col('หมายเหตุ', r => r.note || '')],
              filters: [{ key: 'type', label: 'รายการ', options: F().options(F().labels.admissionType) }] },
            { title: 'ทะเบียนผู้สูงอายุ', rows: list, cols: [col('รหัส', r => r.code), col('ชื่อ-สกุล', r => F().personName(r)), col('สาขา', r => brCode(r.branchId)), col('ประเภท', r => F().labels.customerType[r.customerType] || ''), col('สถานะ', r => pStatus(r)),
              col('อายุ', r => age(r.birthDate), 'int'), col('ระดับการช่วยเหลือตัวเอง', r => r.careLevel || ''), col('วันที่เข้าพัก', r => r.admitDate, 'date', { sortV: r => r.admitDate || '' }), col('เตียง', r => r.bedId ? C().bedLabel(S().get('beds', r.bedId)) : '–'), col('PDPA', r => r.consent ? 'ยินยอมแล้ว' : 'ยังไม่ยินยอม')],
              filters: [{ key: 'customerType', label: 'ประเภท', options: F().options(F().labels.customerType) }, { key: 's', label: 'สถานะ', options: F().options(F().labels.patientStatus), test: (r, v) => r.status === v }, { key: 'c', label: 'PDPA', options: [{ value: 'n', label: 'ยังไม่ยินยอม' }], test: r => !r.consent }] }
          ] };
      } },
    { key: 'beds', title: 'เตียง', desc: 'สถานะเตียงและอัตราการใช้เตียงรายสาขา พร้อมรายการเตียงทั้งหมด', perm: () => A().can('rooms', 'view'),
      build: ctx => {
        const brs = scopedBranches(ctx), beds = C().beds(ctx.ids).filter(b => A().inScope(b.branchId)), bs = C().bedStats(ctx.ids);
        return { kpis: [['เตียงทั้งหมด', F().int(bs.total), `พร้อมให้บริการ ${bs.serviceable}`, 'accent'], ['มีผู้ใช้งาน', F().int(bs.occupied), ''], ['ว่าง / จอง', `${bs.available} / ${bs.reserved}`, ''], ['อัตราการใช้เตียง', FMT.pct(bs.occupancyPct), `ปิดปรับปรุง ${bs.maintenance} · ไม่พร้อม ${bs.unavailable}`]],
          charts: [{ title: 'สถานะเตียงแยกสาขา', type: 'bar', stacked: true, labels: brs.map(b => b.code), datasets: [['available', 'ว่าง', '#14b8a6'], ['reserved', 'จองแล้ว', '#3b82f6'], ['occupied', 'มีผู้ใช้', '#0f766e'], ['maintenance', 'ปิดปรับปรุง', '#f97316'], ['unavailable', 'ไม่พร้อม', '#64748b']].map(([k, l, c]) => ({ label: l, data: brs.map(b => C().bedStats([b.id])[k]), backgroundColor: c })) }],
          tables: [{ title: 'สรุปรายสาขา', rows: brs.map(b => ({ b, s: C().bedStats([b.id]) })), cols: [col('สาขา', r => r.b.name), col('ทั้งหมด', r => r.s.total, 'int', { sum: 1 }), col('ว่าง', r => r.s.available, 'int', { sum: 1 }), col('จองแล้ว', r => r.s.reserved, 'int', { sum: 1 }), col('มีผู้ใช้', r => r.s.occupied, 'int', { sum: 1 }), col('ปิดปรับปรุง', r => r.s.maintenance, 'int', { sum: 1 }), col('ไม่พร้อม', r => r.s.unavailable, 'int', { sum: 1 }), col('อัตราการใช้เตียง', r => r.s.occupancyPct, 'pct')] },
            { title: 'รายการเตียง', rows: beds, cols: [col('รหัส', r => r.code), col('สาขา', r => brCode(r.branchId)), col('ห้อง / เตียง', r => C().bedLabel(r)), col('ประเภทเตียง', r => r.bedType || ''), ...(money() ? [col('ราคา/เดือน', r => r.price, 'money')] : []), col('สถานะ', r => lbl('bedStatus', r.status)), col('ผู้ใช้งาน', r => r.patientId ? pName(r.patientId) : '–')],
              filters: [{ key: 'status', label: 'สถานะ', options: F().options(F().labels.bedStatus) }, { key: 'branchId', label: 'สาขา', options: brs.map(b => ({ value: b.id, label: b.code })) }] }] };
      } },
    { key: 'staff', title: 'พนักงาน', desc: 'จำนวนตามตำแหน่งและสาขา ทะเบียนพนักงาน และใบรับรองวิชาชีพใกล้หมดอายุ', perm: () => A().can('staff', 'view'),
      build: ctx => {
        const list = C().staff(ctx.ids).filter(s => A().inScope(s.branchId)), ss = C().staffStats(ctx.ids), pos = F().labels.positions.filter(p => list.some(s => s.position === p));
        const lim = F().addDays(F().today(), S().settings().licenseWarnDays), lic = list.filter(s => s.status !== 'resigned' && s.licenseExpiry && s.licenseExpiry <= lim);
        return { kpis: [['พนักงานทั้งหมด', F().int(ss.total), `ทำงาน ${ss.active}`, 'accent'], ['ผู้ดูแล (พยาบาล/ผู้ช่วย/ผู้ดูแล)', F().int(ss.carers), 'คน'], ['ทีม Home Care', F().int(list.filter(s => s.homecareEnabled && s.status === 'active').length), 'คน'], ['ใบรับรองใกล้หมด/หมดอายุ', F().int(lic.length), 'คน', lic.length ? 'warn' : '']],
          tables: [{ title: 'จำนวนตามตำแหน่ง × สาขา (ที่ทำงานอยู่)', rows: pos.map(p => ({ p })), cols: [col('ตำแหน่ง', r => r.p), ...scopedBranches(ctx).map(b => col(b.code, r => list.filter(s => s.position === r.p && s.branchId === b.id && s.status !== 'resigned').length, 'int', { sum: 1 })), col('รวม', r => list.filter(s => s.position === r.p && s.status !== 'resigned').length, 'int', { sum: 1 })] },
            { title: 'ใบรับรองวิชาชีพใกล้หมดอายุ / หมดอายุ', rows: lic, cols: [col('พนักงาน', r => F().personName(r)), col('ตำแหน่ง', r => r.position), col('สาขา', r => brCode(r.branchId)), col('ใบรับรอง', r => r.license), col('หมดอายุ', r => r.licenseExpiry, 'date', { sortV: r => r.licenseExpiry })] },
            { title: 'ทะเบียนพนักงาน', rows: list, cols: [col('รหัส', r => r.code), col('ชื่อ-สกุล', r => F().personName(r)), col('ตำแหน่ง', r => r.position), col('ประเภท', r => r.employmentType), col('สาขา', r => brCode(r.branchId)), col('เริ่มงาน', r => r.startDate, 'date', { sortV: r => r.startDate }), col('อายุงาน (ปี)', r => r.startDate ? F().daysBetween(r.startDate, F().today()) / 365.25 : null, 'dec'), col('Home Care', r => r.homecareEnabled ? 'ได้' : '–'), col('สถานะ', r => lbl('staffStatus', r.status))],
              filters: [{ key: 'position', label: 'ตำแหน่ง', options: pos.map(p => ({ value: p, label: p })) }, { key: 'status', label: 'สถานะ', options: F().options(F().labels.staffStatus) }] }] };
      } },
    { key: 'schedule', title: 'ตารางเวร', desc: 'จำนวนเวรต่อคน (เช้า/บ่าย/ดึก/OT/หยุด/ลา) และกำลังคนเฉลี่ยต่อเวรในช่วงที่เลือก', perm: () => A().can('schedule', 'view'),
      build: ctx => {
        const sh = S().all('shifts').filter(x => inIds(ctx.ids, x.branchId) && A().inScope(x.branchId) && x.date >= ctx.from && x.date <= ctx.to);
        const by = {}; sh.forEach(x => { const o = by[x.staffId] = by[x.staffId] || { staffId: x.staffId, branchId: x.branchId, morning: 0, afternoon: 0, night: 0, off: 0, leave: 0, ot: 0 }; if (o[x.shift] != null) o[x.shift]++; if (x.ot && C().WORK_SHIFTS.includes(x.shift)) o.ot++; });
        const rows = Object.values(by).map(o => Object.assign(o, { work: o.morning + o.afternoon + o.night }));
        const days = Math.max(1, F().daysBetween(ctx.from, ctx.to) + 1);
        const brRows = scopedBranches(ctx).map(b => { const x = sh.filter(s => s.branchId === b.id); const c = k => x.filter(s => s.shift === k).length / days; return { b, m: c('morning'), a: c('afternoon'), n: c('night'), ot: x.filter(s => s.ot).length, leave: x.filter(s => s.shift === 'leave').length }; });
        return { kpis: [['เวรทำงานทั้งหมด', F().int(sum(rows, r => r.work)), `${rows.length} คน · ${days} วัน`, 'accent'], ['เวร OT', F().int(sum(rows, r => r.ot)), 'เวร'], ['วันลา', F().int(sum(rows, r => r.leave)), 'วัน'], ['เฉลี่ยเวร/คน', F().money(rows.length ? sum(rows, r => r.work) / rows.length : 0), 'เวร']],
          tables: [{ title: 'กำลังคนเฉลี่ยต่อวันแยกสาขา', rows: brRows, cols: [col('สาขา', r => r.b.name), col('เวรเช้า (คน/วัน)', r => r.m, 'dec'), col('เวรบ่าย (คน/วัน)', r => r.a, 'dec'), col('เวรดึก (คน/วัน)', r => r.n, 'dec'), col('เวร OT รวม', r => r.ot, 'int', { sum: 1 }), col('วันลารวม', r => r.leave, 'int', { sum: 1 })] },
            { title: 'สรุปเวรรายพนักงาน', rows, cols: [col('พนักงาน', r => sName(r.staffId)), col('ตำแหน่ง', r => (S().get('staff', r.staffId) || {}).position || ''), col('สาขา', r => brCode(r.branchId)), col('เช้า', r => r.morning, 'int', { sum: 1 }), col('บ่าย', r => r.afternoon, 'int', { sum: 1 }), col('ดึก', r => r.night, 'int', { sum: 1 }), col('รวมเวรทำงาน', r => r.work, 'int', { sum: 1 }), col('OT', r => r.ot, 'int', { sum: 1 }), col('หยุด', r => r.off, 'int', { sum: 1 }), col('ลา', r => r.leave, 'int', { sum: 1 })],
              filters: [{ key: 'branchId', label: 'สาขา', options: scopedBranches(ctx).map(b => ({ value: b.id, label: b.code })) }] }] };
      } },
    { key: 'care', title: 'การดูแล', desc: 'จำนวนบันทึกการดูแลตามประเภท สัญญาณชีพ ค่าผิดปกติ เหตุผิดปกติและการส่งต่อ', perm: () => A().can('care', 'view'), healthDetail: true,
      build: ctx => {
        const recs = S().all('care_records').filter(r => inIds(ctx.ids, r.branchId) && A().inScope(r.branchId) && inRange(r.date || r.at, ctx));
        const vit = S().all('vitals').filter(v => inIds(ctx.ids, v.branchId) && A().inScope(v.branchId) && inRange(v.at, ctx));
        const types = Object.keys(F().labels.careRecordType);
        const brRows = scopedBranches(ctx).map(b => { const o = { b, vit: vit.filter(v => v.branchId === b.id).length, abn: vit.filter(v => v.branchId === b.id && C().vitalFlags(v).length).length }; types.forEach(t => { o[t] = recs.filter(r => r.branchId === b.id && r.type === t).length; }); return o; });
        const tables = [{ title: 'จำนวนบันทึกแยกสาขา', rows: brRows, cols: [col('สาขา', r => r.b.name), ...types.map(t => col(lbl('careRecordType', t), r => r[t], 'int', { sum: 1 })), col('วัดสัญญาณชีพ', r => r.vit, 'int', { sum: 1 }), col('ค่าผิดปกติ', r => r.abn, 'int', { sum: 1 })] }];
        if (health()) tables.push({ title: 'เหตุผิดปกติและการส่งต่อ (ข้อมูลสุขภาพ)', health: true, rows: recs.filter(r => ['incident', 'referral'].includes(r.type)), cols: [col('วันที่', r => r.date || (r.at || '').slice(0, 10), 'date', { sortV: r => r.at || r.date }), col('ผู้สูงอายุ', r => pName(r.patientId)), col('สาขา', r => brCode(r.branchId)), col('ประเภท', r => lbl('careRecordType', r.type)), col('เรื่อง', r => r.title || ''), col('ความรุนแรง', r => r.severity ? lbl('severity', r.severity) : '–'), col('ผู้บันทึก', r => r.by || '')] });
        return { kpis: [['บันทึกการดูแล', F().int(recs.length), 'รายการ', 'accent'], ['วัดสัญญาณชีพ', F().int(vit.length), 'ครั้ง'], ['ค่าผิดปกติ', F().int(vit.filter(v => C().vitalFlags(v).length).length), 'ครั้ง', 'warn'], ['เหตุผิดปกติ / ส่งต่อ', `${recs.filter(r => r.type === 'incident').length} / ${recs.filter(r => r.type === 'referral').length}`, '']],
          tables, note: health() ? '' : 'รายละเอียดรายบุคคลแสดงเฉพาะผู้มีสิทธิ์ดูข้อมูลสุขภาพ' };
      } },
    { key: 'meds', title: 'การให้ยา', desc: 'ให้ยาตรงตามสั่ง / ไม่ได้ให้ / ปฏิเสธ แยกสาขา และรายการที่ไม่ได้ให้ยา', perm: () => A().can('meds', 'view'), healthDetail: true,
      build: ctx => {
        const mas = medAdmins(ctx.ids, ctx).filter(a => A().inScope(a.rx.branchId)), st = Object.keys(F().labels.medAdminStatus);
        const brRows = scopedBranches(ctx).map(b => { const x = mas.filter(a => a.rx.branchId === b.id), o = { b, n: x.length }; st.forEach(k => { o[k] = x.filter(a => a.status === k).length; }); o.pct = x.length ? o.given / x.length * 100 : null; return o; });
        const tables = [{ title: 'สรุปการให้ยาแยกสาขา', rows: brRows, cols: [col('สาขา', r => r.b.name), col('รายการทั้งหมด', r => r.n, 'int', { sum: 1 }), ...st.map(k => col(lbl('medAdminStatus', k), r => r[k], 'int', { sum: 1 })), col('ให้ยาตรงตามสั่ง', r => r.pct, 'pct')] }];
        if (health()) tables.push({ title: 'รายการที่ไม่ได้ให้ยา / ปฏิเสธ (ข้อมูลสุขภาพ)', health: true, rows: mas.filter(a => a.status !== 'given'), cols: [col('วันที่', r => r.date, 'date', { sortV: r => r.date + r.time }), col('เวลา', r => r.time), col('ผู้สูงอายุ', r => pName(r.rx.patientId)), col('สาขา', r => brCode(r.rx.branchId)), col('ยา', r => r.rx.name), col('ขนาด', r => r.rx.dose), col('สถานะ', r => lbl('medAdminStatus', r.status)), col('เหตุผล', r => r.reason || r.note || ''), col('ผู้บันทึก', r => sName(r.staffId))],
          filters: [{ key: 'status', label: 'สถานะ', options: F().options(F().labels.medAdminStatus).filter(o => o.value !== 'given') }] });
        const given = mas.filter(a => a.status === 'given').length;
        return { kpis: [['รายการให้ยา (บันทึกแล้ว)', F().int(mas.length), 'รายการ', 'accent'], ['ให้ยาตรงตามสั่ง', FMT.pct(mas.length ? given / mas.length * 100 : null), `${given} รายการ`], ['ไม่ได้ให้ยา', F().int(mas.filter(a => a.status === 'missed').length), 'รายการ', 'warn'], ['ผู้สูงอายุปฏิเสธ', F().int(mas.filter(a => a.status === 'refused').length), 'รายการ']],
          tables, note: 'นับจากรายการที่บันทึกแล้ว (รอบที่ยังไม่บันทึกดูได้ที่เมนูระบบยา)' + (health() ? '' : ' · รายละเอียดรายบุคคลแสดงเฉพาะผู้มีสิทธิ์ดูข้อมูลสุขภาพ') };
      } },
    { key: 'equipment', title: 'อุปกรณ์', desc: 'ทะเบียนอุปกรณ์ สถานะ มูลค่า กำหนดบำรุงรักษา และค่าซ่อม/บำรุงรักษาในช่วง', perm: () => A().can('equipment', 'view'),
      build: ctx => {
        const eq = C().equipment(ctx.ids).filter(e => A().inScope(e.branchId)), es = C().equipmentStats(ctx.ids);
        const logs = S().all('equipment_logs').filter(l => inIds(ctx.ids, l.branchId) && inRange(l.date, ctx));
        const soon = F().addDays(F().today(), S().settings().maintenanceWarnDays);
        return { kpis: [['อุปกรณ์', F().int(es.items), `${F().int(es.units)} ชิ้น`, 'accent'], ['มูลค่ารวม', F().money(es.value), 'บาท'], ['ชำรุด / ส่งซ่อม', `${es.broken} / ${es.repair}`, 'รายการ', es.broken + es.repair ? 'warn' : ''], ['ค่าซ่อม/บำรุงรักษา (ช่วงนี้)', F().money(sum(logs, l => l.cost)), `${logs.length} รายการ`]],
          tables: [{ title: 'ทะเบียนอุปกรณ์', rows: eq, cols: [col('รหัส', r => r.code), col('ชื่อ', r => r.name), col('ประเภท', r => r.type), col('สาขา', r => brCode(r.branchId)), col('จำนวน', r => r.qty, 'int', { sum: 1 }), col('มูลค่า', r => num(r.price) * num(r.qty), 'money', { sum: 1 }), col('สถานะ', r => lbl('equipmentStatus', r.status)), col('บำรุงรักษาครั้งถัดไป', r => r.nextMaintenance, 'date', { sortV: r => r.nextMaintenance || '' }), col('หมดประกัน', r => r.warrantyEnd, 'date', { sortV: r => r.warrantyEnd || '' })],
            filters: [{ key: 'status', label: 'สถานะ', options: F().options(F().labels.equipmentStatus) }, { key: 'm', label: 'บำรุงรักษา', options: [{ value: 'due', label: 'ถึง/ใกล้กำหนด' }], test: r => r.status !== 'disposed' && r.nextMaintenance && r.nextMaintenance <= soon }, { key: 'type', label: 'ประเภท', options: [...new Set(eq.map(e => e.type))].map(x => ({ value: x, label: x })) }] },
            { title: 'ประวัติซ่อม/บำรุงรักษา/โอนย้ายในช่วง', rows: logs, cols: [col('วันที่', r => r.date, 'date', { sortV: r => r.date }), col('อุปกรณ์', r => (S().get('equipment', r.equipmentId) || {}).name || ''), col('สาขา', r => brCode(r.branchId)), col('รายการ', r => lbl('equipmentLogType', r.type)), col('รายละเอียด', r => r.detail || ''), col('ค่าใช้จ่าย', r => r.cost, 'money', { sum: 1 })] }] };
      } },
    { key: 'inventory', title: 'สินค้าคงคลัง', desc: 'คงเหลือและมูลค่า สินค้าใกล้หมด ล็อตใกล้หมดอายุ และการเคลื่อนไหวในช่วง', perm: () => A().can('inventory', 'view'),
      build: ctx => {
        const rows = C().stockRows(ctx.ids).filter(r => A().inScope(r.branchId)), low = C().lowStock(ctx.ids), exp = C().expiringLots(ctx.ids).filter(l => A().inScope(l.branchId));
        const mv = S().all('stock_movements').filter(m => inIds(ctx.ids, m.branchId) && A().inScope(m.branchId) && inRange(m.date, ctx));
        const types = Object.keys(F().labels.moveType), item = id => S().get('inventory_items', id) || {};
        const mvRows = types.map(t => { const x = mv.filter(m => m.type === t); return { t, n: x.length, v: sum(x, m => num(m.qty) * num(m.unitCost || item(m.itemId).unitCost)) }; }).filter(r => r.n);
        const cats = [...new Set(rows.map(r => r.item.category))];
        return { kpis: [['มูลค่าคงคลัง', F().money(sum(rows, r => Math.max(0, r.value))), 'บาท', 'accent'], ['รายการสินค้า × สาขา', F().int(rows.length), ''], ['ใกล้หมด', F().int(low.length), 'รายการ', low.length ? 'warn' : ''], ['ล็อตใกล้หมดอายุ', F().int(exp.length), `ภายใน ${S().settings().expiryWarnDays} วัน`, exp.length ? 'warn' : '']],
          charts: [{ title: 'มูลค่าคงคลังแยกประเภท (บาท)', type: 'doughnut', labels: cats, datasets: [{ data: cats.map(c => C().r2(sum(rows.filter(r => r.item.category === c), r => Math.max(0, r.value)))), backgroundColor: COLORS }], opts: { plugins: { legend: { position: 'right' } } } }],
          tables: [{ title: 'คงเหลือรายสินค้า × สาขา', rows, cols: [col('สินค้า', r => r.item.name), col('ประเภท', r => r.item.category), col('สาขา', r => brCode(r.branchId)), col('คงเหลือ', r => r.qty, 'dec'), col('หน่วย', r => lbl('unit', r.item.unit) || r.item.unit), col('ขั้นต่ำ', r => r.item.minQty, 'int'), col('มูลค่า', r => r.value, 'money', { sum: 1 }), col('หมดอายุใกล้สุด', r => r.nearestExpiry, 'date', { sortV: r => r.nearestExpiry || '9' }), col('สถานะ', r => r.qty <= num(r.item.minQty) ? 'ใกล้หมด' : 'ปกติ')],
            filters: [{ key: 'c', label: 'ประเภท', options: cats.map(c => ({ value: c, label: c })), test: (r, v) => r.item.category === v }, { key: 'l', label: 'สถานะ', options: [{ value: 'low', label: 'ใกล้หมด' }], test: r => r.qty <= num(r.item.minQty) }] },
            { title: 'ล็อตใกล้หมดอายุ / หมดอายุ', rows: exp, cols: [col('สินค้า', r => item(r.itemId).name || ''), col('สาขา', r => brCode(r.branchId)), col('ล็อต', r => r.lot), col('หมดอายุ', r => r.expiry, 'date', { sortV: r => r.expiry }), col('คงเหลือ', r => r.qty, 'dec'), col('มูลค่า', r => num(r.qty) * num(item(r.itemId).unitCost), 'money', { sum: 1 })] },
            { title: 'การเคลื่อนไหวในช่วง', rows: mvRows, cols: [col('ประเภท', r => lbl('moveType', r.t)), col('จำนวนรายการ', r => r.n, 'int', { sum: 1 }), col('มูลค่าโดยประมาณ', r => r.v, 'money', { sum: 1 })] }] };
      } },
    { key: 'purchasing', title: 'จัดซื้อ', desc: 'ใบสั่งซื้อในช่วง ยอดสั่ง/รับ ความตรงเวลา และสรุปตามผู้จำหน่าย', perm: () => A().can('purchasing', 'view'),
      build: ctx => {
        const LIVE = ['approved', 'ordered', 'partial', 'received', 'closed'];
        const pos = S().all('purchase_orders').filter(p => inIds(ctx.ids, p.branchId) && A().inScope(p.branchId) && inRange(p.orderDate, ctx));
        const prs = S().all('purchase_requests').filter(p => inIds(ctx.ids, p.branchId) && A().inScope(p.branchId) && inRange(p.date, ctx));
        const sup = id => (S().get('suppliers', id) || {}).name || '–';
        const onTime = p => (p.receipts || []).length ? (!p.expectedDate || p.receipts[0].date <= p.expectedDate) : null;
        const bySup = {}; pos.filter(p => LIVE.includes(p.status)).forEach(p => { const o = bySup[p.supplierId] = bySup[p.supplierId] || { id: p.supplierId, n: 0, total: 0, recv: 0, ot: 0, rc: 0 }; o.n++; o.total += num(p.total); o.recv += C().poReceivedValue(p); const t = onTime(p); if (t != null) { o.rc++; if (t) o.ot++; } });
        const live = pos.filter(p => LIVE.includes(p.status));
        return { kpis: [['ใบขอซื้อ (PR)', F().int(prs.length), `อนุมัติ ${prs.filter(p => ['approved', 'converted'].includes(p.status) || p.poId).length}`], ['ใบสั่งซื้อ (PO)', F().int(pos.length), `ยกเลิก ${pos.filter(p => p.status === 'cancelled').length}`, 'accent'], ['ยอดสั่งซื้อ', F().money(sum(live, p => p.total)), 'บาท (รวม VAT)'], ['เลยกำหนดรับ', F().int(pos.filter(C().poLate).length), 'ใบ', pos.some(C().poLate) ? 'warn' : '']],
          tables: [{ title: 'สรุปตามผู้จำหน่าย', rows: Object.values(bySup), cols: [col('ผู้จำหน่าย', r => sup(r.id)), col('จำนวน PO', r => r.n, 'int', { sum: 1 }), col('ยอดสั่งซื้อ', r => r.total, 'money', { sum: 1 }), col('รับสินค้าแล้ว (มูลค่า)', r => r.recv, 'money', { sum: 1 }), col('ส่งตรงเวลา', r => r.rc ? r.ot / r.rc * 100 : null, 'pct')] },
            { title: 'ใบสั่งซื้อ', rows: pos, cols: [col('เลขที่', r => r.code), col('วันที่สั่ง', r => r.orderDate, 'date', { sortV: r => r.orderDate }), col('สาขา', r => brCode(r.branchId)), col('ผู้จำหน่าย', r => sup(r.supplierId)), col('กำหนดรับ', r => r.expectedDate, 'date', { sortV: r => r.expectedDate || '' }), col('ยอดรวม', r => r.total, 'money', { sum: 1 }), col('รับแล้ว', r => C().poReceivedValue(r), 'money', { sum: 1 }), col('สถานะ', r => lbl('poStatus', r.status) + (C().poLate(r) ? ' (เลยกำหนด)' : ''))],
              filters: [{ key: 'status', label: 'สถานะ', options: F().options(F().labels.poStatus) }, { key: 'late', label: 'กำหนดรับ', options: [{ value: 'late', label: 'เลยกำหนด' }], test: r => C().poLate(r) }] }] };
      } },
    { key: 'emergency', title: 'โรงพยาบาลและเหตุฉุกเฉิน', desc: 'เหตุฉุกเฉินตามประเภท/ความรุนแรง การส่งต่อตามโรงพยาบาล และเวลาเฉลี่ยถึงการส่งต่อ', perm: () => A().can('emergency', 'view'),
      build: ctx => {
        const ems = S().all('emergencies').filter(e => inIds(ctx.ids, e.branchId) && A().inScope(e.branchId) && inRange(e.date || e.at, ctx)), es = C().emergencyStats(ctx.ids, ctx.from, ctx.to);
        const hos = id => (S().get('hospitals', id) || {}).name || '–';
        const types = [...new Set(ems.map(e => e.type))], byH = {};
        ems.filter(e => e.hospitalId).forEach(e => { byH[e.hospitalId] = (byH[e.hospitalId] || 0) + 1; });
        const net = S().all('branch_hospitals').filter(l => inIds(ctx.ids, l.branchId));
        return { kpis: [['เหตุฉุกเฉิน', F().int(es.total), `วิกฤต/รุนแรง ${es.critical}`, 'accent'], ['ส่งต่อโรงพยาบาล', F().int(es.referred), es.avgReferMin == null ? '' : `เวลาเฉลี่ยถึงการส่งต่อ ${F().int(es.avgReferMin)} นาที`], ['ยังไม่ปิดเหตุ', F().int(es.open), '', es.open ? 'warn' : ''], ['ระหว่างงาน Home Care', F().int(es.homecare), 'เหตุ']],
          tables: [{ title: 'ตามประเภทเหตุ', rows: types.map(t => ({ t })), cols: [col('ประเภท', r => r.t), col('จำนวน', r => ems.filter(e => e.type === r.t).length, 'int', { sum: 1 }), col('ส่งต่อ รพ.', r => ems.filter(e => e.type === r.t && e.hospitalId).length, 'int', { sum: 1 }), col('วิกฤต/รุนแรง', r => ems.filter(e => e.type === r.t && ['high', 'critical'].includes(e.severity)).length, 'int', { sum: 1 })] },
            { title: 'การส่งต่อตามโรงพยาบาล', rows: Object.entries(byH).map(([id, n]) => ({ id, n })), cols: [col('โรงพยาบาล', r => hos(r.id)), col('จำนวนการส่งต่อ', r => r.n, 'int', { sum: 1 })] },
            { title: 'รายการเหตุ', rows: ems, cols: [col('เลขที่', r => r.code), col('วันเวลา', r => (r.at || r.date || '').replace('T', ' '), 'text', { sortV: r => r.at || r.date }), col('สาขา', r => brCode(r.branchId)), col('สถานที่', r => r.place === 'homecare' ? 'Home Care' : 'ในศูนย์'), col('ประเภท', r => r.type), col('ความรุนแรง', r => lbl('severity', r.severity)), ...(health() ? [col('ผู้สูงอายุ', r => r.patientId ? pName(r.patientId) : '–')] : []), col('ส่งต่อ', r => r.hospitalId ? hos(r.hospitalId) : '–'), col('สถานะ', r => lbl('emergencyStatus', r.status)), col('ผล', r => F().labels.emergencyOutcome[r.outcome] || '–')],
              filters: [{ key: 'status', label: 'สถานะ', options: F().options(F().labels.emergencyStatus) }, { key: 'severity', label: 'ความรุนแรง', options: F().options(F().labels.severity) }] },
            { title: 'เครือข่ายโรงพยาบาลของสาขา', rows: net, cols: [col('สาขา', r => brName(r.branchId)), col('โรงพยาบาล', r => hos(r.hospitalId)), col('บทบาท', r => lbl('linkRole', r.role)), col('ระยะทาง (กม.)', r => r.distanceKm, 'dec')] }] };
      } },
    { key: 'quality', title: 'คุณภาพ', desc: 'คะแนนตรวจคุณภาพรายหมวด × สาขา ข้อร้องเรียน/เหตุการณ์ และเรื่องค้างแก้ไข', perm: () => A().can('quality', 'view'),
      build: ctx => {
        const qm = C().qualityMatrix(ctx.ids, ctx.from, ctx.to), cats = Object.keys(F().labels.qualityCategory), brs = scopedBranches(ctx);
        const chk = S().all('quality_checks').filter(c => inIds(ctx.ids, c.branchId) && A().inScope(c.branchId) && inRange(c.date, ctx));
        const cm = S().all('complaints').filter(c => inIds(ctx.ids, c.branchId) && A().inScope(c.branchId) && inRange(c.date, ctx));
        const pass = num(S().settings().qualityPassPct), avg = chk.length ? sum(chk, c => c.score) / chk.length : null;
        return { kpis: [['ครั้งที่ตรวจ', F().int(chk.length), `ต่ำกว่าเกณฑ์ ${chk.filter(c => num(c.score) < pass).length} ครั้ง`, 'accent'], ['คะแนนเฉลี่ย', FMT.pct(avg), `เกณฑ์ผ่าน ${pass}%`], ['ข้อร้องเรียน/เหตุการณ์ (ช่วงนี้)', F().int(cm.length), `ปิดแล้ว ${cm.filter(c => c.status === 'closed').length}`], ['ค้างแก้ไข / เลยกำหนด', `${cm.filter(c => ['open', 'in_progress'].includes(c.status)).length} / ${cm.filter(C().issueOverdue).length}`, '', cm.some(C().issueOverdue) ? 'warn' : '']],
          tables: [{ title: 'คะแนนเฉลี่ยรายหมวด × สาขา (%)', rows: cats.map(k => ({ k })), noSort: true, cols: [col('หมวด', r => F().labels.qualityCategory[r.k]), ...brs.map(b => col(b.code, r => (qm[b.id + '|' + r.k] || {}).avg, 'pct'))] },
            { title: 'ผลการตรวจ', rows: chk, cols: [col('วันที่', r => r.date, 'date', { sortV: r => r.date }), col('สาขา', r => brCode(r.branchId)), col('แบบตรวจ', r => r.templateName), col('ผู้ตรวจ', r => r.inspector), col('คะแนน', r => r.score, 'pct'), col('ผล', r => num(r.score) >= pass ? 'ผ่าน' : 'ต่ำกว่าเกณฑ์')],
              filters: [{ key: 'category', label: 'หมวด', options: F().options(F().labels.qualityCategory) }, { key: 'r', label: 'ผล', options: [{ value: 'fail', label: 'ต่ำกว่าเกณฑ์' }], test: r => num(r.score) < pass }] },
            { title: 'ข้อร้องเรียน / เหตุการณ์ / ข้อบกพร่อง', rows: cm, cols: [col('วันที่', r => r.date, 'date', { sortV: r => r.date }), col('สาขา', r => brCode(r.branchId)), col('ประเภท', r => lbl('complaintType', r.type)), col('เรื่อง', r => r.title), col('ความรุนแรง', r => lbl('severity', r.severity)), col('กำหนดเสร็จ', r => r.dueDate, 'date', { sortV: r => r.dueDate || '' }), col('สถานะ', r => lbl('complaintStatus', r.status) + (C().issueOverdue(r) ? ' (เลยกำหนด)' : ''))],
              filters: [{ key: 'type', label: 'ประเภท', options: F().options(F().labels.complaintType) }, { key: 'status', label: 'สถานะ', options: F().options(F().labels.complaintStatus) }] }] };
      } },
    { key: 'homecare', title: 'บริการนอกสถานที่', desc: 'งาน ชั่วโมง พนักงาน และลูกค้า Home Care ในช่วงที่เลือก', perm: () => A().can('homecare', 'view'),
      build: ctx => {
        const vs = S().all('homecare_visits').filter(v => inIds(ctx.ids, v.branchId) && A().inScope(v.branchId) && inRange(v.date, ctx) && (A().role() !== 'staff' || (v.staffIds || []).includes((A().user() || {}).staffId)));
        const done = vs.filter(v => v.status === 'completed'), hrs = v => C().visitHours(v) || 0, sts = Object.keys(F().labels.visitStatus);
        const bySt = {}; done.forEach(v => (v.staffIds || []).forEach(id => { const o = bySt[id] = bySt[id] || { id, n: 0, h: 0, pay: 0 }; o.n++; o.h += hrs(v); o.pay += num(v.staffPay && v.staffPay[id] != null ? v.staffPay[id] : 0); }));
        const byC = {}; vs.forEach(v => { const o = byC[v.patientId] = byC[v.patientId] || { id: v.patientId, b: v.branchId, n: 0, done: 0, h: 0, rev: 0, cancel: 0 }; o.n++; if (v.status === 'completed') { o.done++; o.h += hrs(v); o.rev += num(v.chargeAmount); } if (/cancel|no_show/.test(v.status)) o.cancel++; });
        return { kpis: [['งานทั้งหมด', F().int(vs.length), `เสร็จ ${done.length}`, 'accent'], ['ชั่วโมงบริการ', F().money(sum(done, hrs)), 'ชม.'], ...(money() ? [['ค่าบริการ (งานที่เสร็จ)', F().money(sum(done, v => v.chargeAmount)), 'บาท']] : []), ['ยกเลิก / ไม่พบลูกค้า', F().int(vs.filter(v => /cancel|no_show/.test(v.status)).length), 'งาน']],
          tables: [{ title: 'ตามสถานะงาน', rows: sts.map(s => ({ s, n: vs.filter(v => v.status === s).length })).filter(r => r.n), cols: [col('สถานะ', r => lbl('visitStatus', r.s)), col('จำนวนงาน', r => r.n, 'int', { sum: 1 })] },
            { title: 'รายพนักงาน (งานที่เสร็จ)', rows: Object.values(bySt), cols: [col('พนักงาน', r => sName(r.id)), col('สาขา', r => brCode((S().get('staff', r.id) || {}).branchId)), col('งาน', r => r.n, 'int', { sum: 1 }), col('ชั่วโมง', r => r.h, 'dec', { sum: 1 })] },
            { title: 'รายลูกค้า', rows: Object.values(byC), cols: [col('ลูกค้า', r => pName(r.id)), col('สาขา', r => brCode(r.b)), col('งานทั้งหมด', r => r.n, 'int', { sum: 1 }), col('เสร็จ', r => r.done, 'int', { sum: 1 }), col('ยกเลิก/ไม่พบ', r => r.cancel, 'int', { sum: 1 }), col('ชั่วโมง', r => r.h, 'dec', { sum: 1 }), ...(money() ? [col('ค่าบริการ', r => r.rev, 'money', { sum: 1 })] : [])] }] };
      } },
    { key: 'contracts', title: 'สัญญาและราคาค่าบริการ', desc: 'ราคาตกลงเทียบราคามาตรฐาน ส่วนลด สัญญาใกล้สิ้นสุด และสัญญารออนุมัติ', perm: () => A().can('revenue', 'view'),
      build: ctx => {
        const cs = S().all('patient_contracts').filter(c => inIds(ctx.ids, c.branchId) && A().inScope(c.branchId) && ['active', 'pending', 'ended'].includes(c.status) && (c.status !== 'ended' || (c.endDate || '') >= ctx.from));
        const lim = F().addDays(F().today(), S().settings().contractEndWarnDays), act = cs.filter(c => C().isEffective(c)), st = C().contractStats(ctx.ids);
        const pk = c => (S().get('packages', c.packageId) || {}).name || '–', gap = c => C().priceGap(c), gapPct = c => num(c.standardPrice) ? gap(c) / num(c.standardPrice) * 100 : null;
        return { kpis: [['สัญญาที่มีผล', F().int(st.active), `รออนุมัติ ${st.pending}`, 'accent'], ['รายได้ตามสัญญา/เดือน', F().money(st.monthlyRevenue), 'บาท'], ['ส่วนลดจากราคามาตรฐาน/เดือน', F().money(st.priceGap), 'บาท'], ['ใกล้สิ้นสุด', F().int(act.filter(c => c.endDate && c.endDate <= lim).length), `ภายใน ${S().settings().contractEndWarnDays} วัน`]],
          tables: [{ title: 'สรุปตามแพ็กเกจ (สัญญาที่มีผล)', rows: [...new Set(act.map(c => c.packageId))].map(id => ({ id, list: act.filter(c => c.packageId === id) })), cols: [col('แพ็กเกจ', r => (S().get('packages', r.id) || {}).name || '–'), col('จำนวนสัญญา', r => r.list.length, 'int', { sum: 1 }), col('ราคามาตรฐานเฉลี่ย', r => sum(r.list, c => c.standardPrice) / r.list.length, 'money'), col('ราคาตกลงเฉลี่ย', r => sum(r.list, c => C().netBase(c)) / r.list.length, 'money'), col('ส่วนลดรวม/เดือน', r => sum(r.list, gap), 'money', { sum: 1 })] },
            { title: 'สัญญาทั้งหมด', rows: cs, cols: [col('เลขที่', r => r.code), col('ผู้รับบริการ', r => pName(r.patientId)), col('สาขา', r => brCode(r.branchId)), col('สายธุรกิจ', r => F().labels.businessLine[r.businessLine]), col('แพ็กเกจ', pk), col('ราคามาตรฐาน', r => r.standardPrice, 'money'), col('ราคาตกลงสุทธิ', r => C().netBase(r), 'money'), col('ส่วนต่าง', gap, 'money', { sum: 1 }), col('ส่วนลด %', gapPct, 'pct'), col('เริ่ม', r => r.startDate, 'date', { sortV: r => r.startDate }), col('สิ้นสุด', r => r.endDate, 'date', { sortV: r => r.endDate || '9' }), col('สถานะ', r => lbl('contractStatus', r.status))],
              filters: [{ key: 'status', label: 'สถานะ', options: F().options(F().labels.contractStatus) }, { key: 'businessLine', label: 'สายธุรกิจ', options: F().options(F().labels.businessLine) }, { key: 'e', label: 'สิ้นสุด', options: [{ value: 'soon', label: 'ใกล้สิ้นสุด' }], test: r => C().isEffective(r) && r.endDate && r.endDate <= lim }, { key: 'd', label: 'ราคา', options: [{ value: 'disc', label: 'ต่ำกว่ามาตรฐาน' }], test: r => gap(r) > 0 }] }] };
      } }
  ];
  const GROUPS = [['exec', 'รายงานผู้บริหาร', EXEC], ['ops', 'รายงานการดำเนินงาน', OPS]];
  const ALL = EXEC.concat(OPS);

  /* ---------- ช่วงเวลา ---------- */
  function clip(ym, ctx) { const r = C().monthRange(ym); return { from: r.from < ctx.from ? ctx.from : r.from, to: r.to > ctx.to ? ctx.to : r.to }; }
  function pendingNote(ctx) {
    const n = S().all('expenses').filter(x => inIds(ctx.ids, x.branchId) && ['draft', 'pending'].includes(x.status) && x.date >= ctx.from && x.date <= ctx.to).length;
    const p = S().all('payroll').filter(r => inIds(ctx.ids, r.branchId) && r.status !== 'approved' && r.status !== 'cancelled' && C().monthRange(r.period).from <= ctx.to && C().monthRange(r.period).to >= ctx.from).length;
    const parts = [n ? `ค่าใช้จ่ายรออนุมัติ ${n} รายการ` : '', p ? `งวดเงินเดือนยังไม่อนุมัติ ${p} งวด` : ''].filter(Boolean);
    return parts.length ? ` · ⚠ ในช่วงนี้ยังมี${parts.join(' และ')} — กำไรอาจสูงกว่าความจริง` : '';
  }
  const PRESETS = () => {
    const t = F().today(), cur = C().ym(t), lm = C().addYm(cur, -1), y = t.slice(0, 4);
    return [['เดือนนี้', C().monthRange(cur).from, t], ['เดือนที่แล้ว', C().monthRange(lm).from, C().monthRange(lm).to], ['3 เดือนล่าสุด', C().monthRange(C().addYm(cur, -3)).from, C().monthRange(lm).to],
      ['6 เดือนล่าสุด', C().monthRange(C().addYm(cur, -6)).from, C().monthRange(lm).to], ['ปีนี้', y + '-01-01', t], ['ปีที่แล้ว', (y - 1) + '-01-01', (y - 1) + '-12-31']];
  };

  /* ---------- ตาราง: แปลงสเปกเป็น U.table / CSV / HTML ---------- */
  const cellFmt = (c, r) => c.fmtRow ? c.fmtRow(r) : c.f;
  const cellHtml = (c, r) => c.html ? c.html(r) : FMT[cellFmt(c, r)](c.v(r));
  function toTable(t, rep, ctx) {
    const cols = t.cols.map((c, i) => ({ key: 'c' + i, label: c.label, align: NUMERIC.includes(c.f) ? 'right' : '', sortable: !t.noSort,
      render: r => cellHtml(c, r), sort: r => { const v = c.sortV ? c.sortV(r) : c.v(r); return v == null ? (NUMERIC.includes(c.f) ? -1e15 : '') : v; }, csv: r => csvVal(cellFmt(c, r), c.v(r)) }));
    const sums = t.cols.some(c => c.sum);
    return U().table({ rows: t.rows, columns: cols, pageSize: t.rows.length > 30 ? 25 : 30, exportName: `${rep.title}_${t.title}_${ctx.from}_${ctx.to}`, filters: t.filters || [],
      emptyText: 'ไม่มีข้อมูลในช่วง/ขอบเขตที่เลือก',
      footer: sums ? rows => `<tr>${t.cols.map((c, i) => i === 0 ? `<td><b>รวม ${F().int(rows.length)} รายการ</b></td>` : `<td class="${NUMERIC.includes(c.f) ? 'num' : ''}">${c.sum ? `<b>${FMT[c.f](sum(rows, r => c.v(r)))}</b>` : ''}</td>`).join('')}</tr>` : null });
  }
  const tableHtml = t => `<h3 style="margin:14px 0 4px">${esc(t.title)}</h3><table><thead><tr>${t.cols.map(c => `<th class="${NUMERIC.includes(c.f) ? 'num' : ''}">${esc(c.label)}</th>`).join('')}</tr></thead><tbody>
    ${t.rows.length ? t.rows.map(r => `<tr>${t.cols.map(c => `<td class="${NUMERIC.includes(c.f) ? 'num' : ''}">${cellHtml(c, r)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${t.cols.length}">ไม่มีข้อมูล</td></tr>`}
    ${t.cols.some(c => c.sum) && t.rows.length ? `<tr>${t.cols.map((c, i) => `<td class="num"><b>${i === 0 ? 'รวม' : c.sum ? FMT[c.f](sum(t.rows, r => c.v(r))) : ''}</b></td>`).join('')}</tr>` : ''}</tbody></table>`;

  /* ---------- หน้าจอ ---------- */
  function scopeOpts() {
    if (!A().isHQ()) { const b = S().get('branches', (A().user() || {}).branchId); return b ? [{ value: b.id, label: b.name }] : []; }
    return [{ value: 'all', label: 'ทุกสาขา (รวม)' }].concat(A().allowedBranches().map(b => ({ value: b.id, label: b.name })));
  }
  /* สถานะตัวกรอง: ล้างเมื่อสลับผู้ใช้ · สาขาเริ่มต้นตามสิทธิ์ · ช่วงวันที่จำแยกกลุ่มรายงาน */
  function ensureState(rep) {
    const uid = (A().user() || {}).id;
    if (st.user !== uid) { st.user = uid; st.scope = null; Object.keys(ranges).forEach(k => delete ranges[k]); }
    const so = scopeOpts();
    if (!so.some(o => o.value === st.scope)) { const g = A().scopeIds(); st.scope = A().isHQ() ? (g ? g[0] : 'all') : (so[0] || {}).value; }
    const grp = EXEC.includes(rep) ? 'exec' : 'ops';
    if (!ranges[grp]) { const p = PRESETS()[grp === 'exec' ? 1 : 0]; ranges[grp] = { from: p[1], to: p[2] }; }
    st.from = ranges[grp].from; st.to = ranges[grp].to;
    return grp;
  }
  function build(rep) {
    ensureState(rep);
    const so = scopeOpts();
    const ids = st.scope === 'all' ? null : [st.scope];
    const ctx = { ids, from: st.from, to: st.to, months: C().ymList(C().ym(st.from), C().ym(st.to)), scopeLabel: (so.find(o => o.value === st.scope) || {}).label || '' };
    const out = rep.build(ctx);
    if (EXEC.includes(rep) && rep.key !== 'pnl' && rep.key !== 'budget' && money()) { const w = pendingNote(ctx); if (w) out.note = out.note ? out.note + w : w.replace(/^ · /, ''); }
    return { ctx, out };
  }

  function printReport(rep, ctx, out, el) {
    const u = A().user() || {};
    const imgs = Array.from(el.querySelectorAll('canvas')).map((cv, i) => { try { return `<div style="margin:8px 0"><b>${esc((out.charts[i] || {}).title || '')}</b><br><img src="${cv.toDataURL('image/png')}" style="max-width:100%;max-height:300px"></div>`; } catch (e) { return ''; } }).join('');
    U().printDoc(`รายงาน${rep.title}`, `<h1>รายงาน${esc(rep.title)}</h1>
      <table class="kv"><tr><td>ขอบเขต</td><td>${esc(ctx.scopeLabel)}</td></tr><tr><td>ช่วงวันที่</td><td>${F().date(ctx.from)} – ${F().date(ctx.to)}</td></tr><tr><td>ผู้พิมพ์</td><td>${esc(u.displayName || '')} (${esc(F().labels.roles[u.role] || '')})</td></tr><tr><td>วันที่พิมพ์</td><td>${F().dateTime(new Date().toISOString())}</td></tr></table>
      ${out.kpis && out.kpis.length ? `<table><tbody>${out.kpis.map(k => `<tr><td>${esc(k[0])}</td><td class="num"><b>${k[1]}</b></td><td>${k[2] || ''}</td></tr>`).join('')}</tbody></table>` : ''}
      ${imgs}${out.tables.map(tableHtml).join('')}${out.note ? `<p class="muted">${esc(out.note)}</p>` : ''}`);
    S().audit('export', 'reports', null, `พิมพ์รายงาน${rep.title} (${ctx.scopeLabel} ${ctx.from}–${ctx.to})`);
  }
  function exportAll(rep, ctx, out) {
    const rows = [['ขอบเขต', ctx.scopeLabel], ['ช่วงวันที่', ctx.from + ' ถึง ' + ctx.to], ['ผู้ออกรายงาน', (A().user() || {}).displayName || ''], ['วันที่ออก', new Date().toISOString().slice(0, 16).replace('T', ' ')], []];
    (out.kpis || []).forEach(k => rows.push([k[0], String(k[1]).replace(/<[^>]+>/g, ''), String(k[2] || '').replace(/<[^>]+>/g, '')]));
    out.tables.forEach(t => { rows.push([], [t.title], t.cols.map(c => c.label)); t.rows.forEach(r => rows.push(t.cols.map(c => csvVal(cellFmt(c, r), c.v(r))))); });
    U().exportCSV(`รายงาน${rep.title}_${ctx.from}_${ctx.to}`, ['รายงาน', rep.title], rows);
    S().audit('export', 'reports', null, `Export CSV รายงาน${rep.title} (${ctx.scopeLabel} ${ctx.from}–${ctx.to})`);
  }

  const REP_ICON = { overview: 'dashboard', branchperf: 'building', pnl: 'up', revexp: 'cash', costpp: 'coin', compare: 'chart', budget: 'target', lines: 'pie', patients: 'users', beds: 'bed', staff: 'badge', schedule: 'calendar', care: 'pulse', meds: 'pill', equipment: 'stethoscope', inventory: 'package', purchasing: 'cart', emergency: 'ambulance', quality: 'award', homecare: 'homeHeart', contracts: 'fileCheck' };
  function catalog(el) {
    el.appendChild(U().h(`<div class="page-head"><div><h2>ศูนย์รายงาน</h2><div class="sub">เลือกรายงาน → กรองสาขาและช่วงวันที่ → Export CSV หรือพิมพ์/PDF · แสดงเฉพาะรายงานที่บทบาทของคุณมีสิทธิ์</div></div></div>`));
    // รายงานที่ปักหมุดไว้ (จำในเครื่องนี้ แยกตามผู้ใช้)
    const pinKey = 'pins_' + (A().user() || {}).id, pins = () => S().pref(pinKey) || [];
    const card = r => {
      const on = pins().includes(r.key);
      const c = U().h(`<a class="card card-pad report-card" href="#/reports/${r.key}" style="color:inherit;text-decoration:none"><span class="ri">${E.icon(REP_ICON[r.key] || 'chart')}</span><b>${esc(r.title)}</b><div class="small muted">${esc(r.desc)}</div>${r.healthDetail ? `<div class="small">${health() ? F().badge('มีข้อมูลสุขภาพ — การเปิดดูถูกบันทึก', 'warn') : F().badge('แสดงเฉพาะสรุป (ไม่มีสิทธิ์ข้อมูลสุขภาพ)', 'muted')}</div>` : ''}<button type="button" class="pinb" aria-pressed="${on}" title="${on ? 'เลิกปักหมุด' : 'ปักหมุดไว้บนสุด'}" aria-label="${on ? 'เลิกปักหมุด' : 'ปักหมุด'} ${esc(r.title)}">${E.icon('star')}</button></a>`);
      c.querySelector('.pinb').addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); S().pref(pinKey, on ? pins().filter(k => k !== r.key) : pins().concat(r.key)); E.app.route(); });
      return c;
    };
    const pinned = pins().map(k => ALL.find(r => r.key === k)).filter(r => r && r.perm());
    if (pinned.length) {
      const box = U().h(`<div style="margin-bottom:18px"><h3>ปักหมุดไว้ <span class="badge tone-muted">${pinned.length} รายงาน</span></h3><div class="grid report-grid"></div></div>`);
      pinned.forEach(r => box.querySelector('.report-grid').appendChild(card(r))); el.appendChild(box);
    }
    GROUPS.forEach(([g, label, list]) => {
      const ok = list.filter(r => r.perm());
      if (!ok.length) return;
      const box = U().h(`<div style="margin-bottom:18px"><h3>${esc(label)} <span class="badge tone-muted">${ok.length} รายงาน</span></h3><div class="grid report-grid"></div></div>`);
      ok.forEach(r => box.querySelector('.report-grid').appendChild(card(r)));
      el.appendChild(box);
    });
    const hidden = ALL.filter(r => !r.perm()).length;
    if (hidden) el.appendChild(U().h(`<p class="small muted">มีอีก ${hidden} รายงานที่บทบาทของคุณไม่มีสิทธิ์ดู</p>`));
  }

  function view(el, rep) {
    charts.forEach(c => c.destroy()); charts = [];
    const grp = ensureState(rep);
    const so = scopeOpts();
    const setRange = (f, t) => { ranges[grp] = { from: f, to: t }; };
    const head = U().h(`<div><div class="page-head"><div><div class="small no-print"><a href="#/reports">‹ ศูนย์รายงาน</a></div><h2>รายงาน${esc(rep.title)}</h2><div class="sub">${esc(rep.desc)}</div></div><div class="spacer"></div>
      <div class="row no-print"><button class="btn r-csv">Export CSV ทั้งรายงาน</button><button class="btn primary r-print">พิมพ์ / PDF</button></div></div>
      <div class="card card-pad no-print" style="margin-bottom:14px"><div class="row" style="flex-wrap:wrap;gap:8px">
        <select class="r-sc" style="width:auto" ${so.length < 2 ? 'disabled' : ''}>${so.map(o => `<option value="${esc(o.value)}" ${o.value === st.scope ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>
        <label class="small muted">ตั้งแต่</label><input type="date" class="r-from" value="${st.from}" style="width:auto"><label class="small muted">ถึง</label><input type="date" class="r-to" value="${st.to}" style="width:auto">
        ${PRESETS().map((p, i) => `<button type="button" class="btn sm ${p[1] === st.from && p[2] === st.to ? 'primary' : 'ghost'}" data-p="${i}">${esc(p[0])}</button>`).join('')}</div></div></div>`);
    el.appendChild(head);
    const go = () => E.app.route();
    head.querySelector('.r-sc').addEventListener('change', e => { st.scope = e.target.value; go(); });
    const fr = head.querySelector('.r-from'), to = head.querySelector('.r-to');
    [fr, to].forEach(x => x.addEventListener('change', () => { if (!F().isValidDate(fr.value) || !F().isValidDate(to.value)) return; if (fr.value > to.value) return U().toast('วันที่เริ่มต้องไม่หลังวันที่สิ้นสุด', 'error'); if (F().daysBetween(fr.value, to.value) > 3 * 366) return U().toast('ช่วงวันที่ยาวเกิน 3 ปี', 'error'); setRange(fr.value, to.value); go(); }));
    head.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => { const p = PRESETS()[b.dataset.p]; setRange(p[1], p[2]); go(); }));
    let res;
    try { res = build(rep); } catch (e) { console.error(e); el.appendChild(U().h(`<div class="alert danger">เกิดข้อผิดพลาดในการสร้างรายงาน: ${esc(e.message)}</div>`)); return; }
    const { ctx, out } = res;
    const body = U().h('<div class="report-body"></div>');
    body.appendChild(U().h(`<div class="print-head"><h2>${esc(S().settings().companyName)} — รายงาน${esc(rep.title)}</h2><div>${esc(ctx.scopeLabel)} · ${F().date(ctx.from)} – ${F().date(ctx.to)} · ผู้พิมพ์ ${esc((A().user() || {}).displayName || '')} · พิมพ์ ${F().dateTime(new Date().toISOString())}</div></div>`));
    if (out.kpis && out.kpis.length) body.appendChild(U().h(U().kpis(out.kpis)));
    if (out.charts && out.charts.length) {
      const g = U().h(`<div class="grid ${out.charts.length > 1 ? 'grid-2' : ''}" style="margin-bottom:14px"></div>`);
      out.charts.forEach(c => {
        const card = U().h(`<div class="card card-pad"><h3>${esc(c.title)}</h3><div class="chart-box" style="height:${out.charts.length > 1 ? 260 : 290}px"><canvas></canvas></div></div>`);
        g.appendChild(card);
        const opts = Object.assign({ maintainAspectRatio: false, animation: false }, c.opts || {});
        if (c.stacked) opts.scales = { x: { stacked: true }, y: { stacked: true, beginAtZero: true } };
        U().chart(card.querySelector('canvas'), c.mixed ? { data: { labels: c.labels, datasets: c.datasets }, options: opts } : { type: c.type, data: { labels: c.labels, datasets: c.datasets }, options: opts }, charts);
      });
      body.appendChild(g);
    }
    out.tables.forEach(t => {
      body.appendChild(U().h(`<h3 style="margin:14px 0 6px">${esc(t.title)}</h3>`));
      body.appendChild(toTable(t, rep, ctx));
    });
    if (out.note) body.appendChild(U().h(`<p class="small muted">${esc(out.note)}</p>`));
    el.appendChild(body);
    head.querySelector('.r-csv').addEventListener('click', () => exportAll(rep, ctx, out));
    head.querySelector('.r-print').addEventListener('click', () => printReport(rep, ctx, out, body));
    if (rep.healthDetail && health() && out.tables.some(t => t.health)) S().audit('view_health', 'reports', null, `เปิดรายงาน${rep.title} (มีรายละเอียดข้อมูลสุขภาพ) ${ctx.scopeLabel} ${ctx.from}–${ctx.to}`);
  }

  function render(el, params) {
    const rep = params[0] && ALL.find(r => r.key === params[0]);
    if (params[0] && !rep) { el.appendChild(U().empty('ไม่พบรายงานนี้', 'กลับศูนย์รายงาน', () => E.app.go('#/reports'))); return; }
    if (rep && !rep.perm()) { el.appendChild(U().empty('บทบาทของคุณไม่มีสิทธิ์ดูรายงานนี้', 'กลับศูนย์รายงาน', () => E.app.go('#/reports'))); return; }
    if (rep) view(el, rep); else catalog(el);
  }
  E.reports = { list: () => ALL.map(r => ({ key: r.key, title: r.title, allowed: r.perm() })), build: key => { const r = ALL.find(x => x.key === key); return r ? build(r) : null; } };
  E.app.register({ key: 'reports', phase: 5, render });
})(window.ECEMS);
