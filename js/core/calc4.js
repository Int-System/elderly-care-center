/* ECEMS — สูตรการเงิน Phase 4 (ECEMS_PROMPT.md หัวข้อ 8)
 * ใบแจ้งหนี้/รับชำระ/อายุหนี้ · เงินมัดจำ · ค่าใช้จ่าย (คงที่/ผันแปร, สายธุรกิจ) · Patient-days
 * กำไรขาดทุน · จุดคุ้มทุน · Home Care ต่อชั่วโมง · กระแสเงินสด · งบประมาณ · เงินเดือน
 * ทุกหน้าเรียกใช้สูตรจากที่นี่ — ห้ามคำนวณซ้ำในโมดูล */
(function (E) {
  'use strict';
  const C = E.calc;
  const S = () => E.store, F = () => E.fmt;
  const num = x => Number(x) || 0;
  const r2 = x => Math.round((num(x) + Number.EPSILON) * 100) / 100;
  const inIds = (ids, b) => !ids || ids.includes(b || '');
  const sum = (arr, f) => arr.reduce((s, x) => s + num(f ? f(x) : x), 0);
  const AVG_MONTH = 30.4375;
  C.r2 = r2;

  /* ---------- งวด (YYYY-MM) ---------- */
  C.ym = iso => String(iso || '').slice(0, 7);
  C.monthRange = ym => {
    const [y, m] = ym.split('-').map(Number);
    const days = new Date(y, m, 0).getDate();
    return { from: ym + '-01', to: `${ym}-${String(days).padStart(2, '0')}`, days };
  };
  C.addYm = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  C.ymList = (fromYm, toYm) => { const out = []; for (let x = fromYm; x <= toYm && out.length < 120; x = C.addYm(x, 1)) out.push(x); return out; };
  C.ymLabel = ym => F().monthName(ym + '-01');
  C.ymShort = ym => { const [y, m] = ym.split('-').map(Number); return `${['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'][m - 1]} ${String(y + 543).slice(2)}`; };
  C.overlapDays = (aFrom, aTo, bFrom, bTo) => {
    const s = aFrom > bFrom ? aFrom : bFrom, e = aTo < bTo ? aTo : bTo;
    return s > e ? 0 : F().daysBetween(s, e) + 1;
  };

  /* ---------- หมวดค่าใช้จ่าย (ตั้งค่าได้) ---------- */
  C.expenseCats = () => S().settings().expenseCats || S().DEFAULT_SETTINGS.expenseCats;
  C.expenseCatNames = () => C.expenseCats().map(c => c.name);
  C.expenseSubs = cat => ((C.expenseCats().find(c => c.name === cat) || {}).subs || []).map(x => x[0]);
  C.costType = (cat, sub) => {
    const c = C.expenseCats().find(x => x.name === cat);
    if (!c) return 'variable';
    const s = c.subs.find(x => x[0] === sub);
    if (s) return s[1] ? 'fixed' : 'variable';
    const fixedN = c.subs.filter(x => x[1]).length;        // หมวดย่อยไม่รู้จัก → ตามเสียงข้างมากของหมวด
    return fixedN * 2 > c.subs.length ? 'fixed' : 'variable';
  };
  /* สายธุรกิจของค่าใช้จ่าย: ไม่มีสาขา = สำนักงานใหญ่ (ส่วนกลาง) */
  C.expenseLine = e => (!e.branchId || e.businessLine === 'central') ? 'central' : (e.businessLine || 'residential');
  C.expenseList = (ids, from, to, opts = {}) => S().all('expenses').filter(e => (opts.status ? e.status === opts.status : e.status === 'approved') &&
    inIds(ids, e.branchId) && (!from || e.date >= from) && (!to || e.date <= to) && (!opts.line || C.expenseLine(e) === opts.line));
  C.expenseByCat = list => { const o = {}; C.expenseCatNames().forEach(n => { o[n] = 0; }); list.forEach(e => { o[e.category] = r2(num(o[e.category]) + num(e.amount)); }); return o; };

  /* ---------- ใบแจ้งหนี้ (ecems_revenue) ---------- */
  C.invoiceList = (ids, from, to, opts = {}) => S().all('revenue').filter(i => i.status !== 'cancelled' && inIds(ids, i.branchId) &&
    (!from || i.issueDate >= from) && (!to || i.issueDate <= to) && (!opts.line || (i.businessLine || 'residential') === opts.line));
  C.invPaid = inv => r2(sum((inv.payments || []).filter(p => !p.void), p => p.amount));
  C.invBalance = inv => inv.status === 'cancelled' ? 0 : r2(num(inv.total) - C.invPaid(inv));
  C.invStatus = inv => {
    if (inv.status === 'cancelled') return 'cancelled';
    const paid = C.invPaid(inv);
    return paid >= num(inv.total) - 0.005 ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
  };
  C.invOverdueDays = (inv, asOf) => (C.invBalance(inv) > 0 && inv.dueDate) ? Math.max(0, F().daysBetween(inv.dueDate, asOf || F().today())) : 0;
  C.invLineTotals = (lines, discount) => {
    const subtotal = r2(sum(lines || [], l => l.amount));
    const disc = r2(Math.min(subtotal, Math.max(0, num(discount))));
    return { subtotal, discount: disc, total: r2(subtotal - disc) };
  };
  C.receivables = (ids, asOf) => S().all('revenue').filter(i => i.status !== 'cancelled' && inIds(ids, i.branchId) && C.invBalance(i) > 0.004)
    .map(i => ({ inv: i, balance: C.invBalance(i), days: C.invOverdueDays(i, asOf) }));
  C.AGING = [['current', 'ยังไม่ครบกำหนด'], ['d30', '1–30 วัน'], ['d60', '31–60 วัน'], ['d90', '61–90 วัน'], ['d90p', 'เกิน 90 วัน']];
  C.agingKey = days => days <= 0 ? 'current' : days <= 30 ? 'd30' : days <= 60 ? 'd60' : days <= 90 ? 'd90' : 'd90p';
  C.aging = (ids, asOf) => {
    const o = { current: 0, d30: 0, d60: 0, d90: 0, d90p: 0, total: 0, count: 0, overdue: 0, overdueCount: 0 };
    C.receivables(ids, asOf).forEach(r => {
      o[C.agingKey(r.days)] = r2(o[C.agingKey(r.days)] + r.balance); o.total = r2(o.total + r.balance); o.count++;
      if (r.days > 0) { o.overdue = r2(o.overdue + r.balance); o.overdueCount++; }
    });
    return o;
  };
  C.patientBalance = patientId => r2(sum(S().all('revenue').filter(i => i.patientId === patientId), C.invBalance));
  /* รายการรับชำระทั้งหมด (เก็บอยู่ในใบแจ้งหนี้) */
  C.paymentList = (ids, from, to, opts = {}) => {
    const out = [];
    S().all('revenue').forEach(inv => {
      if (!inIds(ids, inv.branchId)) return;
      (inv.payments || []).forEach(p => {
        if ((opts.includeVoid || !p.void) && (!from || p.date >= from) && (!to || p.date <= to)) out.push({ inv, p });
      });
    });
    return out;
  };
  C.isCashPayment = p => p.method !== 'หักเงินมัดจำ';

  /* ---------- เงินมัดจำ (หนี้สิน ไม่นับเป็นรายรับ) ---------- */
  const DEP_SIGN = { receive: 1, apply: -1, refund: -1 };
  C.depositBalance = (patientId, contractId) => r2(sum(S().all('deposits').filter(d => d.patientId === patientId && !d.void && (!contractId || d.contractId === contractId)), d => DEP_SIGN[d.type] * num(d.amount)));
  C.depositLiability = ids => r2(sum(S().all('deposits').filter(d => !d.void && inIds(ids, d.branchId)), d => DEP_SIGN[d.type] * num(d.amount)));

  /* ---------- Patient-days (เฉพาะในศูนย์ ไม่นับวันกลับบ้านชั่วคราว) ---------- */
  let stayCache = null;
  S().on && S().on(c => { if (c === 'admissions' || c === '*') stayCache = null; });
  C.stayIntervals = () => {
    if (stayCache) return stayCache;
    const by = {};
    S().all('admissions').forEach(a => { (by[a.patientId] = by[a.patientId] || []).push(a); });
    const out = [];
    Object.entries(by).forEach(([pid, list]) => {
      list.sort((a, b) => a.date.localeCompare(b.date) || String(a.createdAt).localeCompare(String(b.createdAt)));
      let cur = null;
      const close = d => { if (cur) { cur.to = F().addDays(d, -1); if (cur.to >= cur.from) out.push(cur); cur = null; } };
      list.forEach(a => {
        if (a.type === 'admit' || a.type === 'transfer') { close(a.date); cur = { patientId: pid, branchId: a.branchId, from: a.date, to: null }; }
        else if (a.type === 'return') { if (!cur) cur = { patientId: pid, branchId: a.branchId, from: a.date, to: null }; }
        else if (a.type === 'home_leave' || a.type === 'discharge') close(a.date);
      });
      if (cur) out.push(cur);
    });
    stayCache = out;
    return out;
  };
  C.patientDays = (ids, from, to) => {
    const cap = to < F().today() ? to : F().today();
    return sum(C.stayIntervals().filter(s => inIds(ids, s.branchId)), s => C.overlapDays(s.from, s.to || cap, from, cap));
  };
  /* วันกลับบ้านชั่วคราวของผู้สูงอายุในช่วง (ใช้คิดเงินตามนโยบาย) */
  C.homeLeaveDays = (patientId, from, to) => {
    const list = S().all('admissions').filter(a => a.patientId === patientId && ['home_leave', 'return', 'discharge'].includes(a.type))
      .sort((a, b) => a.date.localeCompare(b.date) || String(a.createdAt).localeCompare(String(b.createdAt)));
    let start = null, days = 0;
    list.forEach(a => {
      if (a.type === 'home_leave') start = a.date;
      else if (start) { days += C.overlapDays(start, F().addDays(a.date, -1), from, to); start = null; }
    });
    if (start) days += C.overlapDays(start, to, from, to);
    return days;
  };

  /* ---------- ใบแจ้งหนี้ประจำงวดจากสัญญา (ตัวอย่างก่อนยืนยัน) ----------
   * ยอด = ราคาตกลง × สัดส่วนวัน + บริการเสริมประจำ + งาน Home Care ที่เสร็จสิ้นและยังไม่เรียกเก็บ − ส่วนลด */
  const pkgOf = c => S().get('packages', c.packageId);
  C.isMonthlyContract = c => { const k = pkgOf(c); return c.billingCycle === 'monthly' && (!k || k.unit === 'month'); };
  C.periodBilled = (contractId, period) => S().first('revenue', i => i.contractId === contractId && i.period === period && i.kind === 'period' && i.status !== 'cancelled' && i.hasBase);
  C.unbilledVisits = (contractId, toDate) => S().all('homecare_visits').filter(v => v.contractId === contractId && v.status === 'completed' && !v.invoiceId && num(v.chargeAmount) > 0 && (!toDate || v.date <= toDate))
    .sort((a, b) => a.date.localeCompare(b.date));
  C.periodInvoicePreview = (branchId, period) => {
    const set = S().settings(), mr = C.monthRange(period), pname = p => p ? F().personName(p) : '–';
    const out = [];
    S().all('patient_contracts').filter(c => c.branchId === branchId && ['active', 'ended'].includes(c.status)).forEach(c => {
      const p = S().get('patients', c.patientId), k = pkgOf(c);
      const row = { contract: c, patient: p, lines: [], discount: 0, notes: [], visitIds: [], hasBase: false, skip: '' };
      const s = c.startDate > mr.from ? c.startDate : mr.from, e = (c.endDate && c.endDate < mr.to) ? c.endDate : mr.to;
      if (C.isMonthlyContract(c)) {
        if (s > e) return;
        if (c.status === 'ended' && c.endDate && c.endDate < mr.from) return;
        if (C.periodBilled(c.id, period)) { row.skip = 'ออกใบแจ้งหนี้งวดนี้แล้ว'; out.push(row); return; }
        const days = F().daysBetween(s, e) + 1;
        const factor = (set.prorationPolicy === 'full' || days >= mr.days) ? 1 : days / mr.days;
        const pkgName = k ? k.name : 'ค่าบริการ';
        const type = c.businessLine === 'homecare' ? 'ค่าบริการนอกสถานที่' : 'ค่าดูแลรายเดือน';
        row.lines.push({ type, desc: `${pkgName} งวด ${C.ymShort(period)}${factor < 1 ? ` (${days}/${mr.days} วัน)` : ''}`, qty: 1, price: r2(num(c.agreedPrice) * factor), amount: r2(num(c.agreedPrice) * factor) });
        row.discount = r2((num(c.agreedPrice) - C.netBase(c)) * factor);
        (c.addons || []).filter(a => a.frequency === 'monthly' && num(a.qty) * num(a.unitPrice) > 0).forEach(a => {
          const it = S().get('service_items', a.serviceItemId);
          const amt = r2(num(a.qty) * num(a.unitPrice) * factor);
          row.lines.push({ type: (it && it.revenueType) || 'ค่าบริการพิเศษ', desc: `${a.name || (it && it.name) || 'บริการเสริม'}${factor < 1 ? ' (ตามสัดส่วนวัน)' : ''}`, qty: num(a.qty), price: r2(num(a.unitPrice) * factor), amount: amt });
        });
        if (c.businessLine === 'residential') {
          const leave = C.homeLeaveDays(c.patientId, s, e);
          if (leave > 0 && set.homeLeavePolicy !== 'full') {
            const daily = C.netBase(c) / mr.days;
            let cut = 0, how = '';
            if (set.homeLeavePolicy === 'percent50') { cut = daily * leave * 0.5; how = 'ลด 50%'; }
            if (set.homeLeavePolicy === 'bed_only') {
              const bed = S().get('beds', p && p.bedId);
              const bedDaily = bed ? num(bed.price) / mr.days : 0;
              cut = Math.max(0, daily - bedDaily) * leave; how = 'เก็บเฉพาะค่าเตียง';
            }
            if (cut > 0) { row.discount = r2(row.discount + cut); row.notes.push(`กลับบ้านชั่วคราว ${leave} วัน (${how})`); }
          }
        }
        if ((c.addons || []).some(a => a.frequency === 'per_use')) row.notes.push('บริการเสริมแบบใช้จริง: เพิ่มด้วยใบแจ้งหนี้เฉพาะครั้ง');
        row.hasBase = true;
      }
      if (c.businessLine === 'homecare') {
        C.unbilledVisits(c.id, mr.to).forEach(v => {
          row.lines.push({ type: 'ค่าบริการนอกสถานที่', desc: `งาน ${v.code} ${F().date(v.date)}${v.chargeNote ? ' — ' + v.chargeNote : ''}`, qty: 1, price: r2(num(v.chargeAmount) - num(v.chargeTravel)), amount: r2(num(v.chargeAmount) - num(v.chargeTravel)) });
          if (num(v.chargeTravel) > 0) row.lines.push({ type: 'ค่าเดินทาง', desc: `ค่าเดินทาง ${v.code}`, qty: 1, price: r2(v.chargeTravel), amount: r2(v.chargeTravel) });
          row.visitIds.push(v.id);
        });
      }
      if (!row.lines.length) return;
      Object.assign(row, C.invLineTotals(row.lines, row.discount));
      row.name = pname(p);
      out.push(row);
    });
    return out.sort((a, b) => (a.skip ? 1 : 0) - (b.skip ? 1 : 0) || String(a.name).localeCompare(String(b.name), 'th'));
  };

  /* ---------- กำไรขาดทุน (เกณฑ์คงค้าง) ---------- */
  C.pnl = (ids, from, to) => {
    const inv = C.invoiceList(ids, from, to), ex = C.expenseList(ids, from, to);
    const rev = { residential: r2(sum(inv.filter(i => (i.businessLine || 'residential') === 'residential'), i => i.total)), homecare: r2(sum(inv.filter(i => i.businessLine === 'homecare'), i => i.total)) };
    const exp = { residential: 0, homecare: 0, central: 0 };
    let fixed = 0, variable = 0;
    ex.forEach(e => { exp[C.expenseLine(e)] = r2(exp[C.expenseLine(e)] + num(e.amount)); if (C.costType(e.category, e.subcategory) === 'fixed') fixed += num(e.amount); else variable += num(e.amount); });
    const revenue = r2(rev.residential + rev.homecare), expense = r2(exp.residential + exp.homecare + exp.central);
    const alloc = { residential: 0, homecare: 0 };
    if (S().settings().centralAllocation === 'revenue' && revenue > 0) { alloc.residential = r2(exp.central * rev.residential / revenue); alloc.homecare = r2(exp.central - alloc.residential); }
    const line = k => { const profit = r2(rev[k] - exp[k] - alloc[k]); return { revenue: rev[k], direct: exp[k], alloc: alloc[k], profit, margin: rev[k] ? profit / rev[k] * 100 : null }; };
    const profit = r2(revenue - expense);
    return { revenue, expense, profit, margin: revenue ? profit / revenue * 100 : null, rev, exp, alloc, fixed: r2(fixed), variable: r2(variable),
      lines: { residential: line('residential'), homecare: line('homecare') }, unallocated: S().settings().centralAllocation === 'revenue' && revenue > 0 ? 0 : exp.central,
      byCat: C.expenseByCat(ex), invoices: inv.length, expenses: ex.length };
  };
  C.costPerPatient = (ids, from, to) => {
    const pd = C.patientDays(ids, from, to);
    const cost = r2(sum(C.expenseList(ids, from, to, { line: 'residential' }), e => e.amount));
    const perDay = pd ? cost / pd : null;
    return { patientDays: pd, cost, perDay, perMonth: perDay == null ? null : perDay * AVG_MONTH, avgResidents: pd / Math.max(1, F().daysBetween(from, to < F().today() ? to : F().today()) + 1) };
  };
  /* จุดคุ้มทุน (คน) = ต้นทุนคงที่ต่อเดือน ÷ (รายรับเฉลี่ยต่อคนต่อเดือน − ต้นทุนผันแปรต่อคนต่อเดือน) ปัดขึ้น */
  C.breakEven = (ids, from, to) => {
    const months = (F().daysBetween(from, to) + 1) / AVG_MONTH;
    const ex = C.expenseList(ids, from, to, { line: 'residential' });
    const fixed = sum(ex.filter(e => C.costType(e.category, e.subcategory) === 'fixed'), e => e.amount);
    const variable = sum(ex, e => e.amount) - fixed;
    const pd = C.patientDays(ids, from, to);
    const revenue = sum(C.invoiceList(ids, from, to, { line: 'residential' }), i => i.total);
    const revPM = pd ? revenue / pd * AVG_MONTH : 0, varPM = pd ? variable / pd * AVG_MONTH : 0, fixedPM = fixed / months;
    const unit = revPM - varPM;
    const people = unit > 0 ? Math.ceil(fixedPM / unit) : null;
    const beds = C.bedStats(ids).serviceable;
    return { fixed: r2(fixed), variable: r2(variable), fixedPM: r2(fixedPM), revPM: r2(revPM), varPM: r2(varPM), unit: r2(unit), people, beds,
      pct: people != null && beds ? people / beds * 100 : null, current: C.bedStats(ids).occupied, avgResidents: pd / Math.max(1, months * AVG_MONTH), patientDays: pd };
  };
  /* Home Care: ชั่วโมง รายได้/ต้นทุน/กำไรต่อชั่วโมง อัตราการใช้ชั่วโมงพนักงาน จุดคุ้มทุน (ชม./เดือน) */
  C.hcEconomics = (ids, from, to) => {
    const set = S().settings();
    const vs = S().all('homecare_visits').filter(v => inIds(ids, v.branchId) && v.status === 'completed' && v.date >= from && v.date <= to);
    const hours = sum(vs, v => C.visitHours(v) || 0);
    const revenue = sum(vs, v => v.chargeAmount);
    const ex = C.expenseList(ids, from, to, { line: 'homecare' });
    const fixed = sum(ex.filter(e => C.costType(e.category, e.subcategory) === 'fixed'), e => e.amount);
    const cost = sum(ex, e => e.amount), variable = cost - fixed;
    const cap = to < F().today() ? to : F().today();
    const staff = S().all('staff').filter(s => s.homecareEnabled && s.status === 'active' && inIds(ids, s.branchId));
    const offIdx = s => F().labels.weekdayFull.indexOf(s.dayOff);
    let avail = 0;
    staff.forEach(s => { for (let d = from; d <= cap; d = F().addDays(d, 1)) if (F().weekdayOf(d) !== offIdx(s)) avail += num(set.workHoursPerDay) || 8; });
    const months = (F().daysBetween(from, to) + 1) / AVG_MONTH;
    const revH = hours ? revenue / hours : null, varH = hours ? variable / hours : null;
    const unit = revH != null ? revH - varH : null;
    return { visits: vs.length, hours, revenue: r2(revenue), cost: r2(cost), fixed: r2(fixed), variable: r2(variable), profit: r2(revenue - cost),
      revPerHour: revH, costPerHour: hours ? cost / hours : null, profitPerHour: hours ? (revenue - cost) / hours : null,
      availHours: avail, utilPct: avail ? hours / avail * 100 : null, staff: staff.length,
      beHours: unit > 0 ? Math.ceil(fixed / months / unit) : null, hoursPM: hours / months };
  };

  /* ---------- กระแสเงินสด (เกณฑ์เงินสด) ---------- */
  C.cashMonth = (ids, ym) => {
    const { from, to } = C.monthRange(ym);
    const pays = C.paymentList(ids, from, to).filter(x => C.isCashPayment(x.p));
    const dep = S().all('deposits').filter(d => !d.void && inIds(ids, d.branchId) && d.date >= from && d.date <= to);
    const cashIn = r2(sum(pays, x => x.p.amount)), depIn = r2(sum(dep.filter(d => d.type === 'receive'), d => d.amount));
    const out = r2(sum(C.expenseList(ids, from, to), e => e.amount)), depOut = r2(sum(dep.filter(d => d.type === 'refund'), d => d.amount));
    return { ym, cashIn, depIn, totalIn: r2(cashIn + depIn), out, depOut, totalOut: r2(out + depOut), net: r2(cashIn + depIn - out - depOut) };
  };
  C.cashflow = (ids, fromYm, toYm) => {
    let bal = ids ? 0 : num(S().settings().openingCash);
    return C.ymList(fromYm, toYm).map(ym => { const m = C.cashMonth(ids, ym); bal = r2(bal + m.net); return Object.assign(m, { balance: bal }); });
  };
  /* ประมาณการ n เดือน: รับ = ค่าบริการตามสัญญาที่มีผล × อัตราเก็บเงินได้จริง (3 เดือนล่าสุด) + Home Care เฉลี่ย · จ่าย = ค่าใช้จ่ายเฉลี่ย 3 เดือนล่าสุด */
  C.cashForecast = (ids, n = 3) => {
    const cur = C.ym(F().today());
    const last3 = [C.addYm(cur, -3), C.addYm(cur, -2), C.addYm(cur, -1)];
    const hist = last3.map(ym => C.cashMonth(ids, ym));
    const billed = sum(last3, ym => { const r = C.monthRange(ym); return sum(C.invoiceList(ids, r.from, r.to), i => i.total); });
    const collected = sum(hist, h => h.cashIn);
    const rate = billed ? Math.min(1.1, collected / billed) : 1;
    const contracts = S().all('patient_contracts').filter(c => inIds(ids, c.branchId) && C.isEffective(c) && C.isMonthlyContract(c));
    const monthly = sum(contracts, c => C.contractMonthly(c));
    const hcAvg = sum(last3, ym => { const r = C.monthRange(ym); return sum(C.invoiceList(ids, r.from, r.to, { line: 'homecare' }).filter(i => !i.hasBase), i => i.total); }) / 3;
    const outAvg = sum(hist, h => h.totalOut) / 3;
    let bal = (C.cashflow(ids, C.addYm(cur, -24), cur).slice(-1)[0] || { balance: 0 }).balance;
    return Array.from({ length: n }, (_, i) => {
      const ym = C.addYm(cur, i + 1), inn = r2((monthly + hcAvg) * rate), out = r2(outAvg);
      bal = r2(bal + inn - out);
      return { ym, totalIn: inn, totalOut: out, net: r2(inn - out), balance: bal, rate, forecast: true };
    });
  };

  /* ---------- งบประมาณ (ต่อสาขา × หมวด × ปี เก็บ 12 เดือน) ---------- */
  C.budgetList = (year, ids) => S().all('budget').filter(b => Number(b.year) === Number(year) && inIds(ids, b.branchId));
  C.actualMatrix = (year, ids) => {
    const m = {};
    C.expenseList(ids, `${year}-01-01`, `${year}-12-31`).forEach(e => {
      const k = (e.branchId || '') + '|' + e.category;
      (m[k] = m[k] || Array(12).fill(0))[Number(e.date.slice(5, 7)) - 1] += num(e.amount);
    });
    return m;
  };
  /* uptoMonth = 1..12 (นับเดือนที่ผ่านมาแล้วสำหรับยอดสะสม) */
  C.budgetRows = (year, ids, uptoMonth) => {
    const act = C.actualMatrix(year, ids);
    const keys = new Set([...C.budgetList(year, ids).map(b => (b.branchId || '') + '|' + b.category), ...Object.keys(act)]);
    return Array.from(keys).map(k => {
      const [branchId, category] = k.split('|');
      const rec = S().first('budget', b => Number(b.year) === Number(year) && (b.branchId || '') === branchId && b.category === category) || null;
      const budget = rec ? rec.months.map(num) : Array(12).fill(0), actual = (act[k] || Array(12).fill(0)).map(r2);
      const up = uptoMonth || 12;
      const bY = sum(budget), aY = sum(actual), bT = sum(budget.slice(0, up)), aT = sum(actual.slice(0, up));
      return { key: k, branchId, category, rec, budget, actual, budgetYear: r2(bY), actualYear: r2(aY), budgetYtd: r2(bT), actualYtd: r2(aT),
        remaining: r2(bY - aY), pctYear: bY ? aY / bY * 100 : (aY ? Infinity : null), pctYtd: bT ? aT / bT * 100 : (aT ? Infinity : null) };
    }).sort((a, b) => a.branchId.localeCompare(b.branchId) || C.expenseCatNames().indexOf(a.category) - C.expenseCatNames().indexOf(b.category));
  };
  /* งบของเดือน: ยอดใช้จริงเทียบงบ — ใช้เตือนตอนบันทึกค่าใช้จ่าย */
  C.budgetCheck = (branchId, category, dateIso, extra) => {
    const year = Number(dateIso.slice(0, 4)), mi = Number(dateIso.slice(5, 7)) - 1;
    const rec = S().first('budget', b => Number(b.year) === year && (b.branchId || '') === (branchId || '') && b.category === category);
    if (!rec || !num(rec.months[mi])) return null;
    const mr = C.monthRange(dateIso.slice(0, 7));
    const used = sum(C.expenseList(branchId ? [branchId] : [''], mr.from, mr.to).filter(e => e.category === category), e => e.amount) + num(extra);
    return { budget: num(rec.months[mi]), used: r2(used), pct: used / num(rec.months[mi]) * 100 };
  };

  /* ---------- เงินเดือน ---------- */
  C.WORK_SHIFTS = ['morning', 'afternoon', 'night'];
  C.sso = (wage, rate) => { const set = S().settings(); return Math.round(Math.min(num(wage), num(set.ssoMaxWage)) * num(rate == null ? set.ssoRate : rate) / 100); };
  C.payslipGross = l => r2(num(l.base) + num(l.ot) + num(l.hcPay) + num(l.allowance) + num(l.bonus) + num(l.welfare));
  C.payslipNet = l => r2(C.payslipGross(l) - num(l.sso) - num(l.deduct));
  /* คำนวณค่าจ้างของพนักงาน 1 คนในงวด — วันทำงาน/OT จากตารางเวร, ค่าตอบแทน Home Care จากงานที่เสร็จสิ้นและยังไม่เข้ารอบ */
  C.payrollLine = (s, period, runId) => {
    const set = S().settings(), mr = C.monthRange(period);
    const from = s.startDate && s.startDate > mr.from ? s.startDate : mr.from;
    const shifts = S().all('shifts').filter(x => x.staffId === s.id && x.date >= from && x.date <= mr.to);
    let workDays, otShifts = 0, leaveDays = 0, est = false;
    if (shifts.length) {
      workDays = shifts.filter(x => C.WORK_SHIFTS.includes(x.shift)).length;
      otShifts = shifts.filter(x => x.ot && C.WORK_SHIFTS.includes(x.shift)).length;
      leaveDays = shifts.filter(x => x.shift === 'leave').length;
    } else {                                      // ไม่มีตารางเวรในงวด → ประมาณจากวันทำงานปกติ (หักวันหยุดประจำสัปดาห์)
      est = true; workDays = 0;
      const off = F().labels.weekdayFull.indexOf(s.dayOff);
      for (let d = from; d <= mr.to; d = F().addDays(d, 1)) if (F().weekdayOf(d) !== off) workDays++;
    }
    const employedDays = from > mr.to ? 0 : F().daysBetween(from, mr.to) + 1;
    const rate = num(s.rate);
    const base = s.payType === 'daily' ? rate * workDays : s.payType === 'hourly' ? rate * (num(set.workHoursPerDay) || 8) * workDays : rate * Math.min(1, employedDays / mr.days);
    const otHours = otShifts * num(set.otHoursPerShift);
    const visits = S().all('homecare_visits').filter(v => v.status === 'completed' && (v.staffIds || []).includes(s.id) && v.date <= mr.to && (!v.payrollId || v.payrollId === runId) && v.staffPay && v.staffPay[s.id] != null);
    const hcPay = sum(visits, v => v.staffPay[s.id]);
    const hcHours = sum(visits, v => C.visitHours(v) != null ? C.visitHours(v) : C.plannedHours(v));
    const l = { staffId: s.id, name: F().personName(s), position: s.position, payType: s.payType, hc: !!s.homecareEnabled, workDays, leaveDays, otHours, est,
      base: r2(base), ot: r2(otHours * num(s.otRate)), hcPay: r2(hcPay), hcHours: r2(hcHours), hcVisits: visits.map(v => v.id), allowance: 0, bonus: 0, welfare: 0, deduct: 0, deductNote: '' };
    l.sso = C.sso(l.base + l.ot);
    l.net = C.payslipNet(l);
    return l;
  };
  /* สัดส่วนเวลาที่ทำงาน Home Care (ใช้แบ่งค่าแรงประจำของทีม Home Care ระหว่างสองสายธุรกิจ) */
  C.hcShare = l => { if (!l.hc) return 0; const h = num(l.hcHours), c = num(l.workDays) * (num(S().settings().workHoursPerDay) || 8); return h + c > 0 ? h / (h + c) : 0; };
  C.payrollTotals = run => {
    const t = { base: 0, ot: 0, hcPay: 0, allowance: 0, bonus: 0, welfare: 0, sso: 0, deduct: 0, gross: 0, net: 0, employerSso: 0, people: (run.lines || []).length };
    (run.lines || []).forEach(l => {
      ['base', 'ot', 'hcPay', 'allowance', 'bonus', 'welfare', 'sso', 'deduct'].forEach(k => { t[k] += num(l[k]); });
      t.gross += C.payslipGross(l); t.net += C.payslipNet(l); t.employerSso += C.sso(num(l.base) + num(l.ot), S().settings().ssoEmployerRate);
    });
    Object.keys(t).forEach(k => { t[k] = r2(t[k]); });
    return t;
  };
  C.payrollRuns = (ids, fromYm, toYm) => S().all('payroll').filter(r => inIds(ids, r.branchId) && (!fromYm || r.period >= fromYm) && (!toYm || r.period <= toYm));

  /* ---------- การแจ้งเตือนการเงิน ---------- */
  const base = C.alerts;
  C.alerts = ids => {
    const out = base(ids);
    const set = S().settings(), today = F().today(), cur = C.ym(today);
    if (E.auth.user() && !E.auth.can('revenue', 'view')) return out;
    const recv = C.receivables(ids, today).filter(r => r.days > num(set.receivableWarnDays));
    if (recv.length) out.push({ level: recv.some(r => r.days > 60) ? 'danger' : 'warn', title: `รายรับค้างชำระเกิน ${set.receivableWarnDays} วัน ${recv.length} ใบ`, detail: `รวม ${F().money(sum(recv, r => r.balance))} บาท · ${recv.slice(0, 2).map(r => r.inv.code).join(', ')}`, link: '#/revenue/aging' });
    const hcOld = S().all('homecare_visits').filter(v => inIds(ids, v.branchId) && v.status === 'completed' && !v.invoiceId && num(v.chargeAmount) > 0 && v.date < cur + '-01');
    if (hcOld.length) out.push({ level: 'warn', title: `งาน Home Care รอเรียกเก็บเงิน ${hcOld.length} งาน`, detail: `จากงวดก่อน รวม ${F().money(sum(hcOld, v => v.chargeAmount))} บาท`, link: '#/revenue/invoices' });
    S().all('branches').filter(b => b.status === 'active' && inIds(ids, b.id)).forEach(b => {
      const due = S().all('patient_contracts').filter(c => c.branchId === b.id && C.isEffective(c) && C.isMonthlyContract(c) && !C.periodBilled(c.id, cur));
      if (due.length && Number(today.slice(8, 10)) >= 3) out.push({ level: 'warn', title: `ยังไม่ออกใบแจ้งหนี้งวด ${C.ymShort(cur)}: ${b.name}`, detail: `${due.length} สัญญา`, link: '#/revenue/invoices' });
      const prev = C.addYm(cur, -1);
      if (E.auth.can('payroll', 'view') && !S().first('payroll', r => r.branchId === b.id && r.period === prev && r.status !== 'cancelled') && Number(today.slice(8, 10)) >= 3)
        out.push({ level: 'warn', title: `ยังไม่ทำเงินเดือนงวด ${C.ymShort(prev)}: ${b.name}`, detail: 'สร้างงวดได้ที่เมนูเงินเดือน', link: '#/payroll' });
    });
    if (E.auth.can('budget', 'view')) {
      const mi = Number(today.slice(5, 7));
      C.budgetRows(Number(today.slice(0, 4)), ids, mi).forEach(r => {
        const b = r.budget[mi - 1], a = r.actual[mi - 1];
        if (!b) return;
        const pct = a / b * 100, bn = r.branchId ? (S().get('branches', r.branchId) || {}).code : 'สำนักงานใหญ่';
        if (pct >= 100) out.push({ level: 'danger', title: `ค่าใช้จ่ายเกินงบ: ${r.category} (${bn})`, detail: `เดือนนี้ใช้ ${F().money(a)} จากงบ ${F().money(b)} บาท (${F().pct(pct)})`, link: '#/budget' });
        else if (pct >= num(set.budgetWarnPct)) out.push({ level: 'warn', title: `ใช้งบใกล้หมด: ${r.category} (${bn})`, detail: `${F().pct(pct)} ของงบเดือนนี้`, link: '#/budget' });
      });
    }
    return out;
  };

  /* Phase 5 — แจ้งเตือน PDPA + เรียงระดับความสำคัญของแจ้งเตือนทั้งหมด (ทุก Phase) อีกครั้ง */
  const base5 = C.alerts;
  C.alerts = ids => {
    const out = base5(ids);
    if (!E.auth.user() || E.auth.can('patients', 'view')) {
      const no = C.patients(ids).filter(p => p.status !== 'discharged' && !(p.customerType === 'homecare' && p.homecareStatus === 'ended') && !p.consent);
      if (no.length) out.push({ level: 'warn', title: `ยังไม่บันทึกความยินยอม PDPA ${no.length} คน`, detail: no.slice(0, 3).map(p => F().personName(p)).join(', ') + (no.length > 3 ? ' …' : '') + ' — ต้องได้รับความยินยอมก่อนเก็บ/ใช้ข้อมูลสุขภาพ', link: '#/patients' });
    }
    const order = { danger: 0, warn: 1, info: 2 };
    /* ซ่อนแจ้งเตือนที่ลิงก์ไปเมนูที่บทบาทนี้ไม่มีสิทธิ์เปิด (เช่น พนักงานไม่เห็นเรื่องสัญญา/จัดซื้อ) */
    const okLink = a => { const k = (a.link || '').replace('#/', '').split('/')[0]; return !E.auth.user() || !k || E.auth.can(k, 'view'); };
    return out.filter(okLink).map((a, i) => [a, i]).sort((x, y) => (order[x[0].level] - order[y[0].level]) || x[1] - y[1]).map(x => x[0]);
  };
})(window.ECEMS);
