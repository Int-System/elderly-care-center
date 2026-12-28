/* เมนู 1 — Executive Dashboard (ภาพรวมศูนย์ เตียง ผู้สูงอายุ พนักงาน สัญญา · Phase 4: รายรับ รายจ่าย กำไร ต้นทุน ค้างชำระ) */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  let charts = [];
  const COLORS = ['#0d9488', '#5eead4', '#0369a1', '#7c3aed', '#f59e0b', '#94a3b8', '#e11d48', '#65a30d', '#0f766e'];
  const TEAL = '#14b8a6', TEAL_D = '#0f766e', GRAY = '#cbd5e1';
  const icon = (n, c) => E.icon(n, c);
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const prevRange = (from, to) => {                 // ช่วงเปรียบเทียบ: ≤ 31 วัน → ช่วงวันเดียวกันของเดือนก่อน (ใบแจ้งหนี้ออกรายเดือน) · ยาวกว่านั้น → ช่วงก่อนหน้าที่ยาวเท่ากัน
    const a = new Date(from + 'T00:00'), b = new Date(to + 'T00:00'), n = Math.round((b - a) / 864e5) + 1;
    if (n <= 31) {
      const back = d => { const x = new Date(d.getFullYear(), d.getMonth() - 1, 1), last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(); x.setDate(Math.min(d.getDate(), last)); return x; };
      return { from: iso(back(a)), to: iso(back(b)), label: 'ช่วงเดียวกันเดือนก่อน' };
    }
    const pt = new Date(a); pt.setDate(pt.getDate() - 1); const pf = new Date(pt); pf.setDate(pf.getDate() - (n - 1));
    return { from: iso(pf), to: iso(pt), label: 'ช่วงก่อนหน้า' };
  };
  function delta(cur, prev, goodUp) {
    if (prev == null || cur == null || !isFinite(cur) || !isFinite(prev) || prev === 0) return '';
    const pct = (cur - prev) / Math.abs(prev) * 100, up = pct >= 0.05, dn = pct <= -0.05;
    const cls = !up && !dn ? 'flat' : (up === goodUp ? 'good' : 'bad');
    return `<span class="delta ${cls}" title="เทียบช่วงก่อนหน้า">${icon(up ? 'up' : dn ? 'down' : 'arrowRight')}${Math.abs(pct).toFixed(1)}%</span>`;
  }
  function spark(vals, color) {                    // กราฟเส้นเล็กในการ์ด (ข้อมูลรายเดือนจริง)
    if (!vals || vals.length < 2) return '';
    const mx = Math.max(...vals), mn = Math.min(...vals), r = mx - mn || 1, w = 100 / (vals.length - 1);
    const pts = vals.map((v, i) => [i * w, 30 - (v - mn) / r * 26]);
    const line = pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    return `<svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,32 ${line} 100,32" fill="${color}" opacity=".10"/><polyline points="${line}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
  }
  const hero = (label, value, iconName, tone, extra) => `<div class="card kpi hero"><div class="kpi-ic ic-${tone}" aria-hidden="true">${icon(iconName)}</div><div class="label">${E.fmt.esc(label)}</div><div class="value">${value}</div>${extra || ''}</div>`;

  function chart(canvas, cfg) {
    if (!window.Chart) { canvas.parentElement.innerHTML = '<div class="empty small">ไม่สามารถโหลด Chart.js (ต้องต่ออินเทอร์เน็ต หรือวางไฟล์ไว้ที่ lib/chart.umd.min.js)</div>'; return; }
    E.ui.chartTheme();
    Chart.defaults.plugins.legend.labels.usePointStyle = true; Chart.defaults.plugins.legend.labels.boxWidth = 8; Chart.defaults.elements.bar.borderRadius = 4;
    charts.push(new Chart(canvas, cfg));
  }

  function render(el) {
    charts.forEach(c => c.destroy()); charts = [];
    const F = E.fmt, C = E.calc, S = E.store, A = E.auth, U = E.ui;
    const ids = A.scopeIds();
    const scopeName = ids ? (S.get('branches', ids[0]) || {}).name : 'ทุกสาขา (รวม)';
    const st = render.state || (render.state = { from: F.today().slice(0, 8) + '01', to: F.today() });
    const branches = S.all('branches').filter(b => !ids || ids.includes(b.id));
    const bs = C.bedStats(ids), ps = C.patientStats(ids), ss = C.staffStats(ids), cs = C.contractStats(ids), per = C.patientPeriod(ids, st.from, st.to);
    const ratio = ps.current && ss.carers ? (ps.current / ss.carers) : null;
    const showMoney = A.can('revenue', 'view');

    const me = A.user(), hr = new Date().getHours();
    const hi = hr < 12 ? 'สวัสดีตอนเช้า' : hr < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น';
    el.innerHTML = `
      <div class="print-head"><h2>${esc(S.settings().companyName)}</h2><div>รายงานภาพรวม — ${esc(scopeName)} · พิมพ์ ${F.dateTime(new Date().toISOString())}</div></div>
      <div class="dash-head">
        <div><h2>${hi} คุณ${esc((me.displayName || '').replace(/\s*\(.*\)\s*$/, ''))}</h2><div class="sub muted small">ภาพรวมธุรกิจ · ${esc(scopeName)} · ข้อมูล ณ ${F.date(F.today())} (คำนวณจากข้อมูลจริงในระบบ)</div></div>
        <div class="spacer"></div>
        <div class="row no-print" style="gap:8px"><div class="dash-range">${icon('calendar')}<input type="date" id="d-from" value="${st.from}" aria-label="ตั้งแต่วันที่"><span class="muted">–</span><input type="date" id="d-to" value="${st.to}" aria-label="ถึงวันที่"></div>
          <button class="btn" id="d-print">${icon('printer')}พิมพ์ / PDF</button></div>
      </div>
      <div class="hero-kpis" id="hero"></div>
      <div class="dash-row">
        <div class="card fill">${showMoney
          ? '<div class="card-head"><h3 id="fin-title">รายรับและรายจ่าย 12 เดือน</h3>' + (st.to.slice(0, 7) >= F.today().slice(0, 7) ? '<span class="small muted">เดือนปัจจุบันยังไม่ปิดยอด</span>' : '') + '<a class="small" href="#/finance">การเงินและต้นทุน ›</a></div><div class="chart-box" style="height:290px"><canvas id="c-fin"></canvas></div>'
          : '<div class="card-head"><h3>อัตราการใช้เตียงแต่ละสาขา</h3></div><div class="chart-box" style="height:290px"><canvas id="c-occ"></canvas></div>'}</div>
        <div class="card"><div class="card-head"><h3>ต้องจัดการวันนี้</h3><span class="badge tone-muted" id="todo-n"></span></div><div class="todo-list" id="todo"></div></div>
      </div>
      <div class="dash-row">
        <div class="card"><div class="card-head"><h3>เปรียบเทียบสาขา</h3><a class="small" href="#/reports/compare">รายงานเปรียบเทียบ ›</a></div><div class="tbl-wrap" id="cmp"></div></div>
        <div class="card"><div class="card-head"><h3>การแจ้งเตือน</h3><span class="badge tone-muted" id="al-n"></span></div><div class="alert-list" id="alerts" style="max-height:340px;overflow-y:auto"></div></div>
      </div>
      <div class="sec-title">วิเคราะห์เพิ่มเติม</div>
      <div class="grid grid-2">
        ${showMoney ? '<div class="card"><div class="card-head"><h3>อัตราการใช้เตียงแต่ละสาขา</h3></div><div class="chart-box"><canvas id="c-occ"></canvas></div></div>' : ''}
        <div class="card"><div class="card-head"><h3>สถานะเตียง</h3></div><div class="chart-box"><canvas id="c-beds"></canvas></div></div>
        <div class="card"><div class="card-head"><h3>ผู้สูงอายุแต่ละสาขา</h3></div><div class="chart-box"><canvas id="c-pat"></canvas></div></div>
        <div class="card"><div class="card-head"><h3>พนักงานแต่ละสาขา (ตามตำแหน่ง)</h3></div><div class="chart-box"><canvas id="c-staff"></canvas></div></div>
        ${showMoney ? `<div class="card"><div class="card-head"><h3>สัดส่วนค่าใช้จ่ายแต่ละประเภท (ช่วงที่เลือก)</h3></div><div id="c-cat"></div></div>
        ${ids ? '' : '<div class="card" style="grid-column:1/-1"><div class="card-head"><h3>กำไรขาดทุนแต่ละสาขา (ช่วงที่เลือก · ก่อนปันส่วนค่าใช้จ่ายส่วนกลาง)</h3></div><div class="chart-box"><canvas id="c-bpl"></canvas></div></div>'}` : ''}
      </div>
      <details class="more-kpis"><summary>${icon('chevronRight')}ตัวเลขทั้งหมด <span class="badge tone-muted" id="kpi-n"></span></summary><div class="grid grid-kpi" id="kpis"></div></details>`;

    const hc = C.homecareStats(ids, st.from, st.to), es = C.equipmentStats(ids), doses = C.doses(F.today(), ids);
    const pst = C.purchaseStats(ids, st.from, st.to), ems = C.emergencyStats(ids, st.from, st.to), iss = C.issueStats(ids);
    const k = [
      U.kpi('จำนวนศูนย์ทั้งหมด', F.int(branches.length), `เปิดดำเนินงาน ${branches.filter(b => b.status === 'active').length} ศูนย์`, 'accent'),
      U.kpi('ผู้สูงอายุทั้งหมด (ในทะเบียน)', F.int(ps.total), `จำหน่ายออกแล้ว ${ps.discharged} คน`),
      U.kpi('เข้าพักปัจจุบัน', F.int(ps.current), `กลับบ้านชั่วคราว ${ps.home_leave} คน`, 'accent'),
      U.kpi('รอเข้าพัก / จองเตียง', `${F.int(ps.waiting)} / ${F.int(ps.reserved)}`, 'คน'),
      U.kpi('เตียงทั้งหมด', F.int(bs.total), `พร้อมให้บริการ ${bs.serviceable} เตียง`),
      U.kpi('เตียงว่าง', F.int(bs.available), `จองแล้ว ${bs.reserved} · ปิด/ไม่พร้อม ${bs.maintenance + bs.unavailable}`),
      U.kpi('เตียงที่ใช้งาน', F.int(bs.occupied), 'มีผู้สูงอายุใช้งาน'),
      U.kpi('อัตราการใช้เตียง', F.pct(bs.occupancyPct), 'ใช้งาน ÷ เตียงพร้อมให้บริการ', 'accent'),
      U.kpi('พนักงานทั้งหมด', F.int(ss.total), `ปฏิบัติงาน ${ss.active} · สายดูแล ${ss.carers} คน`),
      U.kpi('ผู้สูงอายุต่อผู้ดูแล 1 คน', ratio ? F.int(ratio * 10) / 10 + '' : '–', 'สายดูแล = พยาบาล/ผู้ช่วย/ผู้ดูแล'),
      U.kpi('ลูกค้า Home Care ที่ใช้บริการ', F.int(ps.homecareActive), `งานวันนี้ ${F.int(hc.today)} งาน`),
      U.kpi('ชั่วโมงบริการ Home Care', F.hours(hc.hours), `งานเสร็จ ${F.int(hc.completed)} งาน (ช่วงที่เลือก)`),
      U.kpi('จำนวนอุปกรณ์ทั้งหมด', F.int(es.items) + ' รายการ', `${F.int(es.units)} ชิ้น · ชำรุด/ส่งซ่อม ${es.broken + es.repair}`),
      U.kpi('มูลค่าสินค้าคงคลัง', F.baht(C.inventoryValue(ids)), `ใกล้หมด ${C.lowStock(ids).length} รายการ`, 'accent'),
      U.kpi('รอบให้ยาวันนี้', `${F.int(doses.filter(d => d.admin).length)} / ${F.int(doses.length)}`, `เลยเวลายังไม่บันทึก ${doses.filter(d => d.status === 'overdue').length} รอบ`, doses.some(d => d.status === 'overdue') ? 'warn' : ''),
      U.kpi('เอกสารรออนุมัติ', F.int(E.store.all('approvals').filter(a => a.status === 'pending' && (!ids || ids.includes(a.branchId))).length), `รอคุณอนุมัติ ${C.myApprovals().filter(a => !ids || ids.includes(a.branchId)).length} รายการ`, C.myApprovals().length ? 'warn' : ''),
      U.kpi('ใบสั่งซื้อค้างรับสินค้า', F.int(pst.poOpen), `เลยกำหนด ${pst.poLate} ใบ · ยอดสั่งซื้อช่วงที่เลือก ${F.money(pst.spend)} บาท`),
      U.kpi('เหตุฉุกเฉิน (ช่วงที่เลือก)', F.int(ems.total), `ยังไม่ปิด ${ems.open} · ส่งต่อ รพ. ${ems.referred}`, ems.open ? 'warn' : ''),
      U.kpi('คุณภาพ: เรื่องค้างแก้ไข', F.int(iss.open), `เลยกำหนด ${iss.overdue} เรื่อง`, iss.overdue ? 'warn' : ''),
      U.kpi('รับเข้า / จำหน่ายออก (ช่วงที่เลือก)', `${F.int(per.admitted)} / ${F.int(per.discharged)}`, `${F.date(st.from)} – ${F.date(st.to)}`)
    ];
    if (showMoney) {
      k.push(U.kpi('รายได้ตามสัญญาต่อเดือน (ประมาณการ)', F.money(cs.monthlyRevenue), `จากสัญญาที่มีผล ${cs.active} ฉบับ (บาท)`, 'accent'));
      k.push(U.kpi('ส่วนลดจากราคามาตรฐาน / เดือน', F.money(cs.priceGap), `รออนุมัติ ${cs.pending} รายการ (บาท)`));
    }
    let fin = null;
    if (showMoney) {
      fin = C.pnl(ids, st.from, st.to);
      const cpp = C.costPerPatient(ids, st.from, st.to), ag = C.aging(ids);
      const rng = `${F.date(st.from)} – ${F.date(st.to)}`;
      k.push(U.kpi('รายรับรวม', F.money(fin.revenue), `ใบแจ้งหนี้ที่ออก ${fin.invoices} ใบ · ${rng}`, 'accent'));
      k.push(U.kpi('รายจ่ายรวม', F.money(fin.expense), `ค่าใช้จ่ายที่อนุมัติ ${fin.expenses} รายการ${ids ? ' (ไม่รวมส่วนกลาง)' : ''}`));
      k.push(U.kpi('กำไร / ขาดทุน', `<span class="${fin.profit < 0 ? 'neg' : ''}">${F.money(fin.profit)}</span>`, (fin.margin == null ? 'บาท' : `อัตรากำไร ${F.pct(fin.margin)}`) + (st.to >= C.monthRange(C.ym(F.today())).from ? ' · เดือนปัจจุบันยังไม่ปิดงวด (เงินเดือนยังไม่ลงบัญชี)' : ''), fin.profit < 0 ? 'danger' : ''));
      k.push(U.kpi('ต้นทุนเฉลี่ยต่อผู้สูงอายุ', cpp.perMonth == null ? '–' : F.money(cpp.perMonth), 'บาท/คน/เดือน (สายดูแลในศูนย์)'));
      k.push(U.kpi('ยอดค้างชำระ', F.money(ag.total), `เกินกำหนด ${F.money(ag.overdue)} บาท · ${ag.count} ใบ`, ag.overdue ? 'warn' : ''));
    }
    // การ์ดหลัก 4 ใบ (ตัวเลขเดียวกับในส่วน "ตัวเลขทั้งหมด" — คำนวณจากข้อมูลจริง)
    const cur12 = C.ym(F.today()), months12 = C.ymList(C.addYm(cur12, -11), cur12);
    const ser12 = showMoney ? months12.map(ym => { const r = C.monthRange(ym); return C.pnl(ids, r.from, r.to); }) : null;
    const meter = bs.serviceable ? `<div class="occ-meter" title="ใช้งาน ${bs.occupied} · จอง ${bs.reserved} · ว่าง ${bs.available}"><i style="width:${bs.occupied / bs.serviceable * 100}%;background:${TEAL}"></i><i style="width:${bs.reserved / bs.serviceable * 100}%;background:#60a5fa"></i><i style="width:${bs.available / bs.serviceable * 100}%;background:#bbf7d0"></i></div>` : '';
    const H = [hero('อัตราการใช้เตียง', F.pct(bs.occupancyPct), 'bed', 'teal', `<div class="hint">ใช้งาน ${F.int(bs.occupied)} / พร้อมให้บริการ ${F.int(bs.serviceable)} · ว่าง ${F.int(bs.available)} เตียง</div>${meter}`)];
    let dropLabels = ['อัตราการใช้เตียง'];
    if (fin) {
      // ช่วงที่เลือกครอบเดือนปัจจุบัน = ค่าใช้จ่ายสิ้นเดือน (เงินเดือน ค่าน้ำไฟ ฯลฯ) อาจยังบันทึกไม่ครบ
      const openMonth = st.to.slice(0, 7) >= F.today().slice(0, 7) ? '<br><span class="badge tone-warn" title="ค่าใช้จ่ายของเดือนนี้อาจยังบันทึกไม่ครบ กำไรจริงอาจต่ำกว่านี้">เดือนนี้ยังไม่ปิดยอด</span>' : '';
      const pr = prevRange(st.from, st.to), pv = C.pnl(ids, pr.from, pr.to), ag = C.aging(ids);
      const cmp = `<span class="small muted">เทียบ ${F.date(pr.from)}–${F.date(pr.to)}</span>`;
      H.push(hero('รายรับรวม', F.money(fin.revenue), 'cash', 'green', `<div class="hint">${delta(fin.revenue, pv.revenue, true)}${cmp}</div>${spark(ser12.slice(-6).map(x => x.revenue), TEAL)}`));
      H.push(hero('กำไร / ขาดทุน', `<span class="${fin.profit < 0 ? 'neg' : ''}">${F.money(fin.profit)}</span>`, 'up', fin.profit < 0 ? 'red' : 'green', `<div class="hint">${delta(fin.profit, pv.profit, true)}${fin.margin == null ? 'บาท' : 'อัตรากำไร ' + F.pct(fin.margin)}${openMonth}</div>${spark(ser12.slice(-6).map(x => x.profit), TEAL_D)}`));
      H.push(hero('ยอดค้างชำระ', F.money(ag.total), 'alert', ag.overdue ? 'red' : 'slate', `<div class="hint">${ag.count} ใบ · เกินกำหนด <b style="color:${ag.overdue ? 'var(--danger)' : 'inherit'}">${F.money(ag.overdue)}</b> บาท</div>${ag.total ? `<div class="occ-meter"><i style="width:${ag.overdue / ag.total * 100}%;background:#f87171"></i><i style="width:${(ag.total - ag.overdue) / ag.total * 100}%;background:#fde68a"></i></div>` : ''}`));
      dropLabels = dropLabels.concat(['รายรับรวม', 'กำไร / ขาดทุน', 'ยอดค้างชำระ']);
    } else {
      const overdue = doses.filter(d => d.status === 'overdue').length;
      H.push(hero('เข้าพักปัจจุบัน', F.int(ps.current), 'users', 'violet', `<div class="hint">กลับบ้านชั่วคราว ${ps.home_leave} · รอเข้าพัก ${ps.waiting} คน</div>`));
      H.push(hero('ผู้สูงอายุต่อผู้ดูแล 1 คน', ratio ? F.int(ratio * 10) / 10 + '' : '–', 'badge', 'blue', `<div class="hint">สายดูแล ${ss.carers} คน (พยาบาล/ผู้ช่วย/ผู้ดูแล)</div>`));
      H.push(hero('รอบให้ยาวันนี้', `${F.int(doses.filter(d => d.admin).length)} / ${F.int(doses.length)}`, 'pill', overdue ? 'red' : 'rose', `<div class="hint">เลยเวลายังไม่บันทึก <b style="color:${overdue ? 'var(--danger)' : 'inherit'}">${overdue}</b> รอบ</div>`));
      dropLabels = dropLabels.concat(['เข้าพักปัจจุบัน', 'ผู้สูงอายุต่อผู้ดูแล 1 คน', 'รอบให้ยาวันนี้']);
    }
    el.querySelector('#hero').innerHTML = H.join('');
    const rest = k.filter(x => !dropLabels.some(l => x.includes(`<div class="label">${esc(l)}</div>`)));
    el.querySelector('#kpis').innerHTML = rest.join('');
    el.querySelector('#kpi-n').textContent = rest.length + ' รายการ';

    // ต้องจัดการวันนี้ — เฉพาะเรื่องที่มีค้างจริง เรียงตามความเร่งด่วน
    const inScope = r => !ids || ids.includes(r.branchId);
    const emOpen = S.all('emergencies').filter(e => e.status !== 'closed' && inScope(e)).length;
    const odDose = doses.filter(d => d.status === 'overdue').length, myAp = C.myApprovals().filter(inScope).length, low = C.lowStock(ids).length;
    const T = [
      [emOpen, 'เหตุฉุกเฉินยังไม่ปิด', 'ติดตามรถรับส่ง / ส่งต่อ รพ.', 'ambulance', 'red', '#/emergency', 'emergency'],
      [odDose, 'ยาเลยเวลายังไม่บันทึก', `รอบให้ยาวันนี้ ${doses.length} รอบ`, 'pill', 'red', '#/meds', 'meds'],
      [myAp, 'เอกสารรอคุณอนุมัติ', 'ใบขอซื้อ ค่าใช้จ่าย สัญญา', 'fileCheck', 'amber', '#/documents', 'documents'],
      [fin ? C.aging(ids).count && C.aging(ids).overdue ? C.aging(ids).count : 0 : 0, 'ใบแจ้งหนี้ค้างชำระ', fin ? `เกินกำหนด ${F.money(C.aging(ids).overdue)} บาท` : '', 'cash', 'amber', '#/revenue/invoices', 'revenue'],
      [low, 'สินค้าใกล้หมด', 'ยา เวชภัณฑ์ อาหาร วัสดุ', 'package', 'amber', '#/inventory', 'inventory'],
      [pst.poLate, 'ใบสั่งซื้อเลยกำหนดรับ', `ค้างรับทั้งหมด ${pst.poOpen} ใบ`, 'truck', 'amber', '#/purchasing', 'purchasing'],
      [es.broken + es.repair, 'อุปกรณ์ชำรุด / ส่งซ่อม', `อุปกรณ์ทั้งหมด ${F.int(es.items)} รายการ`, 'tool', 'sky', '#/equipment', 'equipment'],
      [iss.overdue, 'เรื่องคุณภาพเลยกำหนดแก้ไข', `ค้างแก้ไข ${iss.open} เรื่อง`, 'award', 'sky', '#/quality', 'quality'],
      [ps.waiting, 'ผู้สูงอายุรอเข้าพัก', `ว่าง ${bs.available} เตียง`, 'users', 'violet', '#/patients', 'patients']
    ].filter(t => t[0] > 0 && A.can(t[6], 'view'));
    el.querySelector('#todo-n').textContent = T.length + ' เรื่อง';
    el.querySelector('#todo').innerHTML = T.length ? T.map(t => `<a class="todo" href="${t[5]}"><span class="tic ic-${t[4]}">${icon(t[3])}</span><span class="tt"><b>${esc(t[1])}</b><span>${esc(t[2])}</span></span><span class="tn" style="color:${t[4] === 'red' ? 'var(--danger)' : 'inherit'}">${F.int(t[0])}</span>${icon('chevronRight', 'chev')}</a>`).join('')
      : `<div class="todo-ok">${icon('checkCircle')}<b>ไม่มีเรื่องค้างวันนี้</b><span class="small">ทุกอย่างเรียบร้อยตามข้อมูลในระบบ</span></div>`;

    const al = C.alerts(ids);
    el.querySelector('#al-n').textContent = al.length + ' รายการ';
    el.querySelector('#alerts').innerHTML = al.length ? al.slice(0, 16).map(a => `<a class="alert-item" href="${a.link}" style="color:inherit;text-decoration:none"><span class="lvl ${a.level}"></span><div><b>${esc(a.title)}</b><div class="small muted">${esc(a.detail)}</div></div></a>`).join('') : '<div class="empty">ไม่มีการแจ้งเตือน</div>';

    const rows = branches.map(b => {
      const s = C.bedStats([b.id]), p = C.patientStats([b.id]), t = C.staffStats([b.id]), c = C.contractStats([b.id]);
      return { b, s, p, t, c };
    });
    el.querySelector('#cmp').innerHTML = `<table class="tbl"><thead><tr><th>สาขา</th><th class="num">เตียง</th><th class="num">ใช้งาน</th><th style="min-width:110px">อัตราใช้เตียง</th><th class="num">ผู้เข้าพัก</th><th class="num">พนักงาน</th>${showMoney ? '<th class="num">รายได้ตามสัญญา/ด.</th>' : ''}</tr></thead><tbody>${rows.map(r => {
      const pct = r.s.occupancyPct || 0;
      return `<tr><td><a href="#/branches/${r.b.id}">${esc(r.b.name)}</a></td><td class="num">${r.s.total}</td><td class="num">${r.s.occupied}</td>
        <td><div class="bar ${pct >= 90 ? 'warn' : ''}"><i style="width:${Math.min(100, pct)}%"></i></div><span class="small">${F.pct(r.s.occupancyPct)}</span></td>
        <td class="num">${r.p.current}</td><td class="num">${r.t.total}</td>${showMoney ? `<td class="num">${F.money(r.c.monthlyRevenue)}</td>` : ''}</tr>`;
    }).join('')}</tbody></table>`;

    const labels = rows.map(r => r.b.code);
    chart(el.querySelector('#c-occ'), {
      type: 'bar', data: { labels, datasets: [{ label: 'อัตราการใช้เตียง (%)', data: rows.map(r => r.s.occupancyPct == null ? 0 : +r.s.occupancyPct.toFixed(1)), backgroundColor: rows.map(r => (r.s.occupancyPct || 0) >= S.settings().occupancyWarnPct ? '#f59e0b' : TEAL), maxBarThickness: 42 }] },
      options: { maintainAspectRatio: false, scales: { y: { beginAtZero: true, max: 100 } }, plugins: { legend: { display: false }, tooltip: { callbacks: { title: i => rows[i[0].dataIndex].b.name } } } }
    });
    chart(el.querySelector('#c-beds'), {
      type: 'doughnut', data: { labels: ['ว่าง', 'จองแล้ว', 'มีผู้ใช้งาน', 'ปิดปรับปรุง', 'ไม่พร้อมใช้งาน'], datasets: [{ data: [bs.available, bs.reserved, bs.occupied, bs.maintenance, bs.unavailable], backgroundColor: ['#86efac', '#60a5fa', TEAL, '#cbd5e1', '#f87171'], borderWidth: 2, borderColor: '#fff' }] },
      options: { maintainAspectRatio: false, cutout: '68%', plugins: { legend: { position: 'right' } } }
    });
    chart(el.querySelector('#c-pat'), {
      type: 'bar', data: { labels, datasets: [
        { label: 'เข้าพัก', data: rows.map(r => r.p.admitted), backgroundColor: '#0f766e' },
        { label: 'กลับบ้านชั่วคราว', data: rows.map(r => r.p.home_leave), backgroundColor: '#7c3aed' },
        { label: 'จองเตียง', data: rows.map(r => r.p.reserved), backgroundColor: '#3b82f6' },
        { label: 'รอเข้าพัก', data: rows.map(r => r.p.waiting), backgroundColor: '#f97316' },
        { label: 'Home Care', data: rows.map(r => r.p.homecareActive), backgroundColor: '#5eead4' }] },
      options: { maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } } }
    });
    const positions = E.fmt.labels.positions.filter(p => rows.some(r => r.t.byPos[p]));
    chart(el.querySelector('#c-staff'), {
      type: 'bar', data: { labels, datasets: positions.map((p, i) => ({ label: p, data: rows.map(r => r.t.byPos[p] || 0), backgroundColor: COLORS[i % COLORS.length] })) },
      options: { maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } }, plugins: { legend: { labels: { boxWidth: 12 } } } }
    });

    if (fin) {
      // เริ่มจากเดือนแรกที่มีข้อมูล (สาขาเพิ่งเริ่มใช้ระบบจะได้ไม่เห็นเดือนว่าง) อย่างน้อย 3 เดือน
      const first = ser12.findIndex(x => x.revenue || x.expense), from = first < 0 ? 0 : Math.min(first, 9);
      const months = months12.slice(from), ser = ser12.slice(from);
      el.querySelector('#fin-title').textContent = `รายรับและรายจ่าย ${months.length} เดือนล่าสุด`;
      chart(el.querySelector('#c-fin'), { data: { labels: months.map(C.ymShort), datasets: [
        { type: 'bar', label: 'รายรับ', data: ser.map(x => x.revenue), backgroundColor: TEAL, maxBarThickness: 18, order: 2 },
        { type: 'bar', label: 'รายจ่าย', data: ser.map(x => x.expense), backgroundColor: GRAY, maxBarThickness: 18, order: 2 },
        { type: 'line', label: 'กำไร', data: ser.map(x => x.profit), borderColor: TEAL_D, backgroundColor: TEAL_D, tension: .35, pointRadius: 2, borderWidth: 2, order: 1 }] },
        options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'top', align: 'end' } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { callback: v => Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(1) + ' ล.' : Math.abs(v) >= 1e3 ? (v / 1e3).toFixed(0) + 'k' : v } } } } });
      const cats = C.expenseCatNames();
      el.querySelector('#c-cat').innerHTML = U.hbars(cats.map(c => [c, fin.byCat[c] || 0]), v => F.money(v));
      const cb = el.querySelector('#c-bpl');
      if (cb) {
        const bp = branches.map(b => C.pnl([b.id], st.from, st.to));
        chart(cb, { type: 'bar', data: { labels: branches.map(b => b.code), datasets: [
          { label: 'รายรับ', data: bp.map(x => x.revenue), backgroundColor: TEAL }, { label: 'รายจ่าย', data: bp.map(x => x.expense), backgroundColor: GRAY },
          { label: 'กำไร', data: bp.map(x => x.profit), backgroundColor: bp.map(x => x.profit < 0 ? '#dc2626' : '#0f766e') }] }, options: { maintainAspectRatio: false } });
      }
    }

    const upd = () => {
      const f = el.querySelector('#d-from').value, t = el.querySelector('#d-to').value;
      if (!f || !t || f > t) return U.toast('ช่วงวันที่ไม่ถูกต้อง', 'error');
      st.from = f; st.to = t; render(el);
    };
    el.querySelector('#d-from').addEventListener('change', upd);
    el.querySelector('#d-to').addEventListener('change', upd);
    el.querySelector('#d-print').addEventListener('click', () => window.print());
  }

  E.app.register({ key: 'dashboard', phase: 1, render });
})(window.ECEMS);
