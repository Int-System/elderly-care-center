/* ECEMS — สูตรคำนวณ Phase 2: เวร/กำลังคน, ยา, สัญญาณชีพ, คลังสินค้า, อุปกรณ์, Home Care, อาหาร */
(function (E) {
  'use strict';
  const C = E.calc;
  const S = () => E.store, F = () => E.fmt;
  const inIds = (ids, b) => !ids || ids.includes(b);
  const CARER_POS = ['พยาบาล', 'ผู้ช่วยพยาบาล', 'ผู้ดูแลผู้สูงอายุ'];
  C.CARER_POS = CARER_POS;
  C.isCarer = s => s && CARER_POS.includes(s.position);
  const at = (dateIso, hhmm) => { const d = F().parseISO(dateIso); const m = F().toMin(hhmm) || 0; d.setHours(Math.floor(m / 60), m % 60, 0, 0); return d; };
  C.at = at;

  /* ---------- กะและเวลา ---------- */
  C.SHIFTS = ['morning', 'afternoon', 'night'];
  C.shiftRange = (dateIso, shift) => {
    const t = (S().settings().shifts[shift] || '').split('-');
    if (t.length !== 2) return null;
    const start = at(dateIso, t[0]); let end = at(dateIso, t[1]);
    if (end <= start) end = new Date(end.getTime() + 86400000);
    return { start, end };
  };
  /* กะปัจจุบัน: เวรดึกหลังเที่ยงคืนนับเป็นของวันก่อนหน้า */
  C.currentShift = (now) => {
    now = now || new Date();
    const today = F().toISO(now), yest = F().addDays(today, -1);
    for (const d of [today, yest]) for (const sh of C.SHIFTS) {
      const r = C.shiftRange(d, sh);
      if (r && now >= r.start && now < r.end) return { date: d, shift: sh };
    }
    return { date: today, shift: 'morning' };
  };
  C.overlaps2 = (a, b, bufferMin) => {
    const buf = (bufferMin || 0) * 60000;
    return a.start.getTime() < b.end.getTime() + buf && b.start.getTime() < a.end.getTime() + buf;
  };
  C.visitRange = v => {
    const start = at(v.date, v.start); let end = at(v.date, v.end);
    if (end <= start) end = new Date(end.getTime() + 86400000);
    return { start, end };
  };
  const ACTIVE_VISIT = ['scheduled', 'confirmed', 'traveling', 'in_service', 'completed'];
  C.ACTIVE_VISIT = ACTIVE_VISIT;

  /* ตรวจงานซ้อน: งาน Home Care อื่น + เวรในศูนย์ (เผื่อเวลาเดินทาง) */
  C.staffConflicts = (staffId, range, opts = {}) => {
    const buf = S().settings().hcTravelBufferMin || 0;
    const out = [];
    const visits = (opts.visits || S().all('homecare_visits'));
    visits.forEach(v => {
      if (v.id === opts.excludeVisitId || !ACTIVE_VISIT.includes(v.status) || !(v.staffIds || []).includes(staffId)) return;
      if (C.overlaps2(range, C.visitRange(v), buf)) out.push(`ชนกับงาน Home Care ${v.code || ''} ${F().date(v.date)} ${v.start}–${v.end}`);
    });
    if (!opts.ignoreShifts) {
      const d0 = F().toISO(range.start);
      const days = [F().addDays(d0, -1), d0, F().addDays(d0, 1)];
      (opts.shifts || S().all('shifts')).forEach(sh => {
        if (sh.staffId !== staffId || !days.includes(sh.date) || !C.SHIFTS.includes(sh.shift)) return;
        const r = C.shiftRange(sh.date, sh.shift);
        if (r && C.overlaps2(range, r, buf)) out.push(`ชนกับเวร${F().statusText('shiftType', sh.shift)}ในศูนย์ ${F().date(sh.date)}`);
      });
    }
    return out;
  };
  C.shiftOf = (staffId, date) => S().first('shifts', x => x.staffId === staffId && x.date === date);
  C.visitsInShift = (staffId, date, shift) => {
    const r = C.shiftRange(date, shift);
    if (!r) return [];
    const buf = S().settings().hcTravelBufferMin || 0;
    return S().all('homecare_visits').filter(v => ACTIVE_VISIT.includes(v.status) && (v.staffIds || []).includes(staffId) && C.overlaps2(r, C.visitRange(v), buf));
  };
  /* พนักงานสายดูแลที่อยู่เวรในศูนย์ (ไม่นับคนที่ออกงานนอกสถานที่ในกะนั้น) */
  C.staffOnShift = (branchId, date, shift, carersOnly = true) => S().all('shifts')
    .filter(x => x.branchId === branchId && x.date === date && x.shift === shift)
    .map(x => S().get('staff', x.staffId))
    .filter(s => s && s.status === 'active' && (!carersOnly || C.isCarer(s)) && !C.visitsInShift(s.id, date, shift).length);
  C.residentsNow = branchId => S().all('patients').filter(p => p.branchId === branchId && p.status === 'admitted');
  C.staffing = (ids, date, shift) => {
    const set = S().settings();
    return S().all('branches').filter(b => b.status === 'active' && inIds(ids, b.id)).map(b => {
      const carers = C.staffOnShift(b.id, date, shift).length;
      const res = C.residentsNow(b.id).length;
      const limit = shift === 'night' ? set.staffRatioNight : set.staffRatioDay;
      const ratio = carers ? res / carers : null;
      return { branch: b, shift, carers, residents: res, ratio, limit, ok: res === 0 || (carers > 0 && ratio <= limit), need: Math.max(0, Math.ceil(res / limit) - carers) };
    });
  };
  /* การมอบหมายผู้ดูแลประจำกะ */
  C.assignments = (branchId, date, shift) => S().all('care_assignments').filter(a => a.branchId === branchId && a.date === date && a.shift === shift);
  C.assignmentMap = (branchId, date, shift) => {
    const m = {};
    C.assignments(branchId, date, shift).forEach(a => (a.patientIds || []).forEach(pid => { m[pid] = a.staffId; }));
    return m;
  };
  C.caregiverNow = patientId => {
    const p = S().get('patients', patientId); if (!p) return null;
    const cs = C.currentShift();
    const sid = C.assignmentMap(p.branchId, cs.date, cs.shift)[patientId];
    return sid ? S().get('staff', sid) : null;
  };
  C.myPatientIds = (date, shift) => {
    const u = E.auth.user(); if (!u || !u.staffId) return [];
    return S().all('care_assignments').filter(a => a.staffId === u.staffId && a.date === date && a.shift === shift).flatMap(a => a.patientIds || []);
  };

  /* ---------- สัญญาณชีพ ---------- */
  C.vitalFlags = v => {
    const L = S().settings().vitalLimits, f = [];
    const chk = (k, val, lo, hi) => { if (val == null || val === '') return; if ((lo != null && val < lo) || (hi != null && val > hi)) f.push(k); };
    chk('sys', v.sys, L.sysMin, L.sysMax); chk('dia', v.dia, L.diaMin, L.diaMax); chk('temp', v.temp, L.tempMin, L.tempMax);
    chk('pulse', v.pulse, L.pulseMin, L.pulseMax); chk('spo2', v.spo2, L.spo2Min, null);
    return f;
  };
  C.latestVital = patientId => S().all('vitals').filter(v => v.patientId === patientId).sort((a, b) => b.at.localeCompare(a.at))[0] || null;

  /* ---------- ยา ---------- */
  C.orderActiveOn = (o, date) => o.status === 'active' && (!o.startDate || o.startDate <= date) && (!o.endDate || o.endDate >= date);
  C.allergyHit = (patient, drugName) => {
    const a = String(patient && patient.drugAllergies || '').trim();
    if (!a || a === 'ไม่มี' || !drugName) return null;
    const words = a.split(/[,，;/\s]+/).map(w => w.trim().toLowerCase()).filter(w => w.length >= 3 && w !== 'ไม่มี');
    const name = String(drugName).toLowerCase();
    return words.find(w => name.includes(w)) || null;
  };
  C.doses = (date, ids, patientIds) => {
    const today = F().today(), nowMin = F().toMin(F().nowTime()), grace = S().settings().medGraceMin || 30;
    const idx = {};
    S().all('med_admins').forEach(a => { if (a.date === date) idx[a.orderId + '|' + a.time] = a; });
    const out = [];
    S().all('medications').forEach(o => {
      if (!C.orderActiveOn(o, date) || !inIds(ids, o.branchId) || (patientIds && !patientIds.includes(o.patientId))) return;
      const p = S().get('patients', o.patientId);
      if (!p || !C.isResident(p)) { if (date >= today) return; }
      if (p && p.status === 'home_leave' && date >= today) return;
      (o.times || []).forEach(t => {
        const a = idx[o.id + '|' + t];
        let st = a ? a.status : 'upcoming';
        if (!a) {
          if (date < today || (date === today && nowMin > F().toMin(t) + grace)) st = 'overdue';
          else if (date === today && nowMin >= F().toMin(t) - 60) st = 'due';
        }
        out.push({ order: o, patient: p, time: t, admin: a || null, status: st });
      });
    });
    return out.sort((a, b) => a.time.localeCompare(b.time) || F().personName(a.patient).localeCompare(F().personName(b.patient), 'th'));
  };

  /* ---------- แผนการดูแลประจำวัน ---------- */
  C.careTasks = (date, ids, patientIds) => {
    const idx = {};
    S().all('care_records').forEach(r => { if (r.planId && r.date === date) idx[r.planId + '|' + r.time] = r; });
    const today = F().today(), nowMin = F().toMin(F().nowTime());
    const out = [];
    S().all('care_plans').forEach(pl => {
      if (pl.active === false || !inIds(ids, pl.branchId) || (patientIds && !patientIds.includes(pl.patientId))) return;
      const p = S().get('patients', pl.patientId);
      if (!p || p.status !== 'admitted') return;
      (pl.times || []).forEach(t => {
        const r = idx[pl.id + '|' + t];
        out.push({ plan: pl, patient: p, time: t, record: r || null, status: r ? 'done' : (date < today || (date === today && nowMin > F().toMin(t) + 60) ? 'overdue' : 'pending') });
      });
    });
    return out.sort((a, b) => a.time.localeCompare(b.time));
  };

  /* ---------- คลังสินค้า (คำนวณจาก stock movements เท่านั้น) ---------- */
  let stockCache = null;
  S().on(c => { if (c === 'stock_movements' || c === 'inventory_items' || c === '*') stockCache = null; });
  C.stockIndex = () => {
    if (stockCache) return stockCache;
    const bal = {}, lots = {};
    S().all('stock_movements').forEach(m => {
      const k = m.itemId + '|' + m.branchId;
      bal[k] = (bal[k] || 0) + Number(m.qty || 0);
      const lk = k + '|' + (m.lot || '-');
      if (!lots[lk]) lots[lk] = { itemId: m.itemId, branchId: m.branchId, lot: m.lot || '-', expiry: m.expiryDate || '', qty: 0 };
      lots[lk].qty += Number(m.qty || 0);
      if (m.expiryDate && !lots[lk].expiry) lots[lk].expiry = m.expiryDate;
    });
    Object.keys(bal).forEach(k => { bal[k] = Math.round(bal[k] * 1000) / 1000; });
    Object.values(lots).forEach(l => { l.qty = Math.round(l.qty * 1000) / 1000; });
    stockCache = { bal, lots };
    return stockCache;
  };
  C.balance = (itemId, branchId) => C.stockIndex().bal[itemId + '|' + branchId] || 0;
  C.stockedBranches = itemId => Object.keys(C.stockIndex().bal).filter(k => k.startsWith(itemId + '|')).map(k => k.split('|')[1]);
  C.lots = (itemId, branchId) => Object.values(C.stockIndex().lots).filter(l => l.itemId === itemId && l.branchId === branchId && l.qty > 0.0001)
    .sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999'));
  C.stockRows = ids => {
    const out = [];
    Object.entries(C.stockIndex().bal).forEach(([k, q]) => {
      const [itemId, branchId] = k.split('|');
      if (!inIds(ids, branchId)) return;
      const it = S().get('inventory_items', itemId); if (!it) return;
      const lots = C.lots(itemId, branchId);
      out.push({ item: it, branchId, qty: q, value: q * (Number(it.unitCost) || 0), nearestExpiry: (lots.find(l => l.expiry) || {}).expiry || '' });
    });
    return out;
  };
  C.inventoryValue = ids => C.stockRows(ids).reduce((s, r) => s + Math.max(0, r.value), 0);
  C.lowStock = ids => C.stockRows(ids).filter(r => r.item.status !== 'inactive' && r.qty <= (Number(r.item.minQty) || 0));
  C.expiringLots = (ids, days) => {
    const lim = F().addDays(F().today(), days == null ? S().settings().expiryWarnDays : days);
    return Object.values(C.stockIndex().lots).filter(l => l.qty > 0.0001 && l.expiry && l.expiry <= lim && inIds(ids, l.branchId));
  };

  /* ---------- อุปกรณ์ ---------- */
  C.equipment = ids => S().all('equipment').filter(e => inIds(ids, e.branchId));
  C.equipmentStats = ids => {
    const eq = C.equipment(ids).filter(e => e.status !== 'disposed');
    const set = S().settings(), today = F().today();
    return {
      items: eq.length, units: eq.reduce((s, e) => s + (Number(e.qty) || 0), 0),
      value: eq.reduce((s, e) => s + (Number(e.price) || 0) * (Number(e.qty) || 0), 0),
      broken: eq.filter(e => e.status === 'broken').length, repair: eq.filter(e => e.status === 'repair').length,
      maintDue: eq.filter(e => e.nextMaintenance && F().daysBetween(today, e.nextMaintenance) <= set.maintenanceWarnDays),
      warranty: eq.filter(e => e.warrantyEnd && e.warrantyEnd >= today && F().daysBetween(today, e.warrantyEnd) <= set.warrantyWarnDays)
    };
  };

  /* ---------- Home Care ---------- */
  C.visitHours = v => (v.checkInAt && v.checkOutAt) ? Math.max(0, (new Date(v.checkOutAt) - new Date(v.checkInAt)) / 3600000) : null;
  C.plannedHours = v => { const r = C.visitRange(v); return (r.end - r.start) / 3600000; };
  C.visitUnit = v => { const c = S().get('patient_contracts', v.contractId); const k = c && S().get('packages', c.packageId); return k ? k.unit : 'hour'; };
  /* ค่าบริการต่องาน = max(ชม.คิดเงิน × อัตรา × ตัวคูณ, ขั้นต่ำ) + ค่าเดินทาง (สัญญารายเดือน/live-in เรียกเก็บรายเดือน → 0) */
  C.visitCharge = v => {
    const c = S().get('patient_contracts', v.contractId);
    if (!c) return { amount: 0, base: 0, travel: 0, unit: '', note: 'ไม่มีสัญญา' };
    const k = S().get('packages', c.packageId), unit = k ? k.unit : 'hour';
    const rate = C.netBase(c);
    const wd = F().weekdayOf(v.date);
    const mult = (wd === 0 || wd === 6) ? (Number(c.otMultiplier) || 1) : 1;
    const hrs = v.billableHours != null ? Number(v.billableHours) : (C.visitHours(v) != null ? C.visitHours(v) : C.plannedHours(v));
    let base = 0, note = '';
    if (unit === 'hour') { const h = Math.max(hrs, Number(c.minHours) || 0); base = h * rate * mult; note = `${F().round2(h)} ชม. × ${F().money(rate)}${mult !== 1 ? ' × ' + mult : ''}`; }
    else if (unit === 'shift') { const n = Math.max(1, Math.ceil(hrs / (Number(c.shiftHours) || 8))); base = n * rate * mult; note = `${n} กะ × ${F().money(rate)}`; }
    else if (unit === 'day' || unit === 'visit') { base = rate * mult; note = `1 ${F().labels.unit[unit]} × ${F().money(rate)}`; }
    else return { amount: 0, base: 0, travel: 0, unit, note: 'รวมในค่าบริการรายเดือนตามสัญญา' };
    const travel = Number(c.travelPerKm) > 0 ? (Number(v.distanceKm) || 0) * Number(c.travelPerKm) : (Number(c.travelFee) || 0);
    return { amount: F().round2(base + travel), base: F().round2(base), travel: F().round2(travel), unit, note };
  };
  C.visitStaffPay = (v, staffId) => {
    const s = S().get('staff', staffId); if (!s) return 0;
    const h = C.visitHours(v) != null ? C.visitHours(v) : C.plannedHours(v);
    return F().round2(h * (Number(s.hcRate) || 0) + (Number(s.hcAllowance) || 0));
  };
  C.homecareStats = (ids, from, to) => {
    const vs = S().all('homecare_visits').filter(v => inIds(ids, v.branchId));
    const today = F().today();
    const inP = v => v.date >= from && v.date <= to;
    const done = vs.filter(v => v.status === 'completed' && inP(v));
    return {
      clients: S().all('patients').filter(p => p.homecareStatus === 'active' && inIds(ids, p.branchId)).length,
      today: vs.filter(v => v.date === today && ACTIVE_VISIT.includes(v.status)).length,
      inPeriod: vs.filter(v => inP(v)).length,
      completed: done.length,
      hours: done.reduce((s, v) => s + (C.visitHours(v) || 0), 0),
      revenue: done.reduce((s, v) => s + (Number(v.chargeAmount) || 0), 0),
      staffPay: done.reduce((s, v) => s + (Number(v.staffPayTotal) || 0), 0),
      cancelled: vs.filter(v => inP(v) && ['cancelled_client', 'cancelled_center', 'no_show'].includes(v.status)).length,
      unbilled: vs.filter(v => v.status === 'completed' && !v.invoiceId && Number(v.chargeAmount) > 0)
    };
  };

  /* ---------- อาหาร ---------- */
  C.dietOf = p => {
    const d = String(p.dietRestrictions || '');
    return F().labels.dietTypes.find(t => d.includes(t)) || (/ปั่น|สายยาง/.test(d) ? 'อาหารปั่นทางสายยาง' : /อ่อน/.test(d) ? 'อาหารอ่อน' : /เบาหวาน/.test(d) ? 'อาหารเบาหวาน' : /เค็ม/.test(d) ? 'อาหารลดเค็ม' : 'อาหารปกติ');
  };
  C.dietCounts = branchId => {
    const m = {};
    C.residentsNow(branchId).forEach(p => { const d = C.dietOf(p); m[d] = (m[d] || 0) + 1; });
    return m;
  };
  C.menuCostPerServing = menu => (menu && menu.ingredients || []).reduce((s, g) => { const it = S().get('inventory_items', g.itemId); return s + (Number(g.qty) || 0) * (it ? Number(it.unitCost) || 0 : 0); }, 0);
  C.foodCost = (ids, from, to) => S().all('meal_plans').filter(m => m.status === 'prepared' && inIds(ids, m.branchId) && m.date >= from && m.date <= to).reduce((s, m) => s + (Number(m.cost) || 0), 0);

  /* ---------- การแจ้งเตือน Phase 2 (ต่อท้ายของ Phase 1) ---------- */
  const baseAlerts = C.alerts;
  C.alerts = ids => {
    const out = baseAlerts(ids);
    const set = S().settings(), today = F().today(), Fm = F();
    const order = { danger: 0, warn: 1, info: 2 };
    // กำลังคนกะปัจจุบัน + ผู้เข้าพักที่ยังไม่มีผู้ดูแล
    const cs = C.currentShift();
    C.staffing(ids, cs.date, cs.shift).forEach(r => {
      if (!r.ok) out.push({ level: 'danger', title: `พนักงานไม่เพียงพอ: ${r.branch.name} (เวร${Fm.statusText('shiftType', r.shift)})`, detail: `ผู้ดูแล ${r.carers} คน / ผู้เข้าพัก ${r.residents} คน (เกณฑ์ไม่เกิน ${r.limit} คนต่อผู้ดูแล 1 คน) ขาดอีก ${r.need} คน`, link: '#/schedule/daily' });
      const map = C.assignmentMap(r.branch.id, cs.date, cs.shift);
      const un = C.residentsNow(r.branch.id).filter(p => !map[p.id]).length;
      if (un) out.push({ level: 'warn', title: `ผู้เข้าพักยังไม่มีผู้ดูแลกะนี้ ${un} คน: ${r.branch.name}`, detail: 'มอบหมายได้ที่เมนูตารางเวร › มอบหมายผู้ดูแล', link: '#/schedule/assign' });
    });
    // ยาเลยเวลา
    const od = C.doses(today, ids).filter(d => d.status === 'overdue');
    if (od.length) out.push({ level: 'danger', title: `ยาเลยเวลายังไม่ได้บันทึก ${od.length} รายการ`, detail: od.slice(0, 3).map(d => `${Fm.personName(d.patient)} ${d.time} ${d.order.name}`).join(', '), link: '#/meds' });
    // สัญญาณชีพผิดปกติ (24 ชม.)
    const since = Fm.localISO(new Date(Date.now() - 86400000));
    const abn = S().all('vitals').filter(v => v.at >= since && inIds(ids, v.branchId) && C.vitalFlags(v).length);
    if (abn.length) out.push({ level: 'warn', title: `สัญญาณชีพผิดปกติใน 24 ชม. ${abn.length} รายการ`, detail: [...new Set(abn.map(v => Fm.personName(S().get('patients', v.patientId))))].slice(0, 4).join(', '), link: '#/care/vitals' });
    // คลัง
    const low = C.lowStock(ids);
    if (low.length) out.push({ level: low.some(r => /ยา|เวชภัณฑ์/.test(r.item.category)) ? 'danger' : 'warn', title: `ยา/เวชภัณฑ์/สินค้าใกล้หมด ${low.length} รายการ`, detail: low.slice(0, 4).map(r => `${r.item.name} (${Fm.int(r.qty)} ${Fm.labels.unit[r.item.unit] || ''})`).join(', '), link: '#/inventory' });
    const exp = C.expiringLots(ids);
    if (exp.length) out.push({ level: exp.some(l => l.expiry < today) ? 'danger' : 'warn', title: `สินค้าใกล้หมดอายุ/หมดอายุ ${exp.length} ล็อต`, detail: exp.slice(0, 3).map(l => `${(S().get('inventory_items', l.itemId) || {}).name} หมดอายุ ${Fm.date(l.expiry)}`).join(', '), link: '#/inventory/lots' });
    // อุปกรณ์
    const es = C.equipmentStats(ids);
    if (es.broken + es.repair) out.push({ level: es.broken ? 'danger' : 'warn', title: `อุปกรณ์ชำรุด ${es.broken} / ส่งซ่อม ${es.repair} รายการ`, detail: C.equipment(ids).filter(e => ['broken', 'repair'].includes(e.status)).slice(0, 3).map(e => e.name).join(', '), link: '#/equipment' });
    if (es.maintDue.length) out.push({ level: es.maintDue.some(e => e.nextMaintenance < today) ? 'danger' : 'warn', title: `อุปกรณ์ถึงกำหนดบำรุงรักษา ${es.maintDue.length} รายการ`, detail: `ภายใน ${set.maintenanceWarnDays} วัน — ` + es.maintDue.slice(0, 3).map(e => `${e.name} (${Fm.date(e.nextMaintenance)})`).join(', '), link: '#/equipment' });
    if (es.warranty.length) out.push({ level: 'info', title: `อุปกรณ์ใกล้หมดประกัน ${es.warranty.length} รายการ`, detail: es.warranty.slice(0, 3).map(e => `${e.name} (${Fm.date(e.warrantyEnd)})`).join(', '), link: '#/equipment' });
    // Home Care
    const now = Date.now(), vs = S().all('homecare_visits').filter(v => inIds(ids, v.branchId));
    const un = vs.filter(v => ['scheduled', 'confirmed'].includes(v.status) && !(v.staffIds || []).length && C.visitRange(v).start.getTime() - now <= set.hcUnassignedHours * 3600000 && C.visitRange(v).end.getTime() > now);
    if (un.length) out.push({ level: 'danger', title: `งาน Home Care ยังไม่มีพนักงาน ${un.length} งาน`, detail: `ภายใน ${set.hcUnassignedHours} ชม. — ` + un.slice(0, 3).map(v => `${v.code} ${Fm.date(v.date)} ${v.start}`).join(', '), link: '#/homecare/board' });
    const late = vs.filter(v => ['scheduled', 'confirmed', 'traveling'].includes(v.status) && (v.staffIds || []).length && !v.checkInAt && now > C.visitRange(v).start.getTime() + set.hcCheckinLateMin * 60000 && now < C.visitRange(v).end.getTime());
    if (late.length) out.push({ level: 'danger', title: `พนักงานยังไม่ check-in งาน Home Care ${late.length} งาน`, detail: late.slice(0, 3).map(v => `${v.code} นัด ${v.start} — ${(v.staffIds || []).map(id => Fm.personName(S().get('staff', id))).join(', ')}`).join(' · '), link: '#/homecare/board' });
    return out.sort((a, b) => order[a.level] - order[b.level]);
  };
})(window.ECEMS);
