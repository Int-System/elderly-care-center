/* ECEMS — สูตรคำนวณกลาง (ทุกหน้าต้องเรียกใช้จากที่นี่ ห้ามเขียนสูตรซ้ำ) */
(function (E) {
  'use strict';
  const C = {};
  const S = () => E.store;
  const F = () => E.fmt;
  const inIds = (ids, branchId) => !ids || ids.includes(branchId);
  const active = r => r.isActive !== false;

  /* ---------- เตียง ---------- */
  C.beds = ids => {
    const offB = new Set(S().all('buildings').filter(x => x.isActive === false).map(x => x.id));
    const offF = new Set(S().all('floors').filter(x => x.isActive === false || offB.has(x.buildingId)).map(x => x.id));
    const off = new Set(S().all('rooms').filter(r => r.isActive === false || offF.has(r.floorId) || offB.has(r.buildingId)).map(r => r.id));
    return S().all('beds').filter(b => active(b) && !off.has(b.roomId) && inIds(ids, b.branchId));
  };
  C.bedStats = ids => {
    const beds = C.beds(ids);
    const st = { total: beds.length, available: 0, reserved: 0, occupied: 0, maintenance: 0, unavailable: 0 };
    beds.forEach(b => { if (st[b.status] != null) st[b.status]++; });
    st.serviceable = st.total - st.maintenance - st.unavailable;          // เตียงพร้อมให้บริการ
    st.occupancyPct = st.serviceable > 0 ? st.occupied / st.serviceable * 100 : null; // อัตราการใช้เตียง
    return st;
  };
  C.bedLabel = bed => {
    if (!bed) return '–';
    const room = S().get('rooms', bed.roomId);
    return (room ? room.name : '?') + ' / เตียง ' + bed.bedNo;
  };
  C.bedLocation = bed => {
    if (!bed) return null;
    const room = S().get('rooms', bed.roomId);
    const floor = room && S().get('floors', room.floorId);
    const building = floor && S().get('buildings', floor.buildingId);
    const branch = S().get('branches', bed.branchId);
    return { bed, room, floor, building, branch };
  };

  /* ---------- ผู้สูงอายุ ---------- */
  C.isResident = p => ['admitted', 'home_leave'].includes(p.status);
  C.patients = ids => S().all('patients').filter(p => inIds(ids, p.branchId));
  C.patientStats = ids => {
    const ps = C.patients(ids);
    const st = { total: ps.length, current: 0, admitted: 0, home_leave: 0, waiting: 0, reserved: 0, discharged: 0, homecareActive: 0 };
    ps.forEach(p => {
      if (st[p.status] != null) st[p.status]++;
      if (C.isResident(p)) st.current++;
      if (p.homecareStatus === 'active') st.homecareActive++;
    });
    return st;
  };
  C.patientPeriod = (ids, from, to) => {
    const adm = S().all('admissions').filter(a => inIds(ids, a.branchId) && a.date >= from && a.date <= to);
    return { admitted: adm.filter(a => a.type === 'admit').length, discharged: adm.filter(a => a.type === 'discharge').length };
  };

  /* ---------- สัญญาและค่าบริการ ---------- */
  C.contractsOf = (patientId) => S().all('patient_contracts').filter(c => c.patientId === patientId);
  C.isEffective = (c, onDate) => {
    const d = onDate || F().today();
    return c.status === 'active' && (!c.startDate || c.startDate <= d) && (!c.endDate || c.endDate >= d);
  };
  C.activeContract = (patientId, line = 'residential', onDate) =>
    C.contractsOf(patientId).find(c => c.businessLine === line && C.isEffective(c, onDate)) || null;
  // ราคาหลังส่วนลดประจำ (ไม่รวมบริการเสริม)
  C.netBase = c => {
    const agreed = Number(c.agreedPrice) || 0;
    if (c.discountType === 'percent') return agreed * (1 - (Number(c.discountValue) || 0) / 100);
    if (c.discountType === 'amount') return Math.max(0, agreed - (Number(c.discountValue) || 0));
    return agreed;
  };
  // ส่วนลดเทียบราคามาตรฐาน (%)
  C.discountPct = c => {
    const std = Number(c.standardPrice) || 0;
    if (std <= 0) return 0;
    return (std - C.netBase(c)) / std * 100;
  };
  C.needsApproval = c => C.discountPct(c) > (Number(S().settings().discountApprovalPct) || 0) + 1e-9;
  C.addonsMonthly = c => (c.addons || []).filter(a => a.frequency === 'monthly')
    .reduce((s, a) => s + (Number(a.qty) || 0) * (Number(a.unitPrice) || 0), 0);
  // ยอดเรียกเก็บประจำงวดโดยประมาณ (ราคาตกลง − ส่วนลด + บริการเสริมประจำ)
  C.contractMonthly = c => F().round2(C.netBase(c) + C.addonsMonthly(c));
  C.priceGap = c => (Number(c.standardPrice) || 0) - C.netBase(c);
  C.overlaps = (a, b) => {
    const aS = a.startDate || '0000-01-01', aE = a.endDate || '9999-12-31';
    const bS = b.startDate || '0000-01-01', bE = b.endDate || '9999-12-31';
    return aS <= bE && bS <= aE;
  };
  C.contractStats = ids => {
    const cs = S().all('patient_contracts').filter(c => inIds(ids, c.branchId));
    const eff = cs.filter(c => C.isEffective(c));
    return {
      active: eff.length,
      pending: cs.filter(c => c.status === 'pending').length + S().all('contract_history').filter(h => h.status === 'pending' && cs.some(c => c.id === h.contractId)).length,
      monthlyRevenue: eff.reduce((s, c) => s + (c.billingCycle === 'monthly' ? C.contractMonthly(c) : 0), 0),
      priceGap: eff.reduce((s, c) => s + Math.max(0, C.priceGap(c)), 0)
    };
  };

  /* ---------- พนักงาน ---------- */
  C.staff = ids => S().all('staff').filter(s => inIds(ids, s.branchId));
  C.staffStats = ids => {
    const st = C.staff(ids).filter(s => s.status !== 'resigned');
    const byPos = {};
    st.forEach(s => { byPos[s.position] = (byPos[s.position] || 0) + 1; });
    const carers = st.filter(s => ['พยาบาล', 'ผู้ช่วยพยาบาล', 'ผู้ดูแลผู้สูงอายุ'].includes(s.position) && s.status === 'active').length;
    return { total: st.length, active: st.filter(s => s.status === 'active').length, byPos, carers };
  };

  /* ---------- การแจ้งเตือน ---------- */
  C.alerts = ids => {
    const set = S().settings();
    const today = F().today();
    const out = [];
    const branches = S().all('branches').filter(b => b.status === 'active' && inIds(ids, b.id));
    branches.forEach(b => {
      const st = C.bedStats([b.id]);
      if (st.occupancyPct != null && st.occupancyPct >= set.occupancyWarnPct)
        out.push({ level: 'warn', title: `เตียงใกล้เต็ม: ${b.name}`, detail: `ใช้งาน ${F().pct(st.occupancyPct)} (ว่าง ${st.available} เตียง)`, link: '#/rooms' });
      if (st.available > 0)
        out.push({ level: 'info', title: `เตียงว่าง ${st.available} เตียง: ${b.name}`, detail: 'พร้อมรับผู้สูงอายุใหม่', link: '#/rooms' });
      if (st.maintenance + st.unavailable > 0)
        out.push({ level: 'info', title: `เตียงไม่พร้อมให้บริการ ${st.maintenance + st.unavailable} เตียง: ${b.name}`, detail: `ปิดปรับปรุง ${st.maintenance} · ไม่พร้อมใช้งาน ${st.unavailable}`, link: '#/rooms' });
    });
    const ps = C.patients(ids);
    const waiting = ps.filter(p => p.status === 'waiting');
    if (waiting.length) out.push({ level: 'warn', title: `ผู้สูงอายุรอเข้าพัก ${waiting.length} คน`, detail: waiting.slice(0, 3).map(p => F().personName(p)).join(', ') + (waiting.length > 3 ? ' …' : ''), link: '#/patients' });
    const noContract = ps.filter(p => C.isResident(p) && !C.activeContract(p.id, 'residential'));
    if (noContract.length) out.push({ level: 'danger', title: `ผู้เข้าพักไม่มีสัญญาที่มีผล ${noContract.length} คน`, detail: 'ออกใบแจ้งหนี้ประจำงวดไม่ได้ — ' + noContract.slice(0, 3).map(p => F().personName(p)).join(', '), link: '#/patients/' + noContract[0].id });
    const cs = S().all('patient_contracts').filter(c => inIds(ids, c.branchId));
    const pend = cs.filter(c => c.status === 'pending');
    const pendHist = S().all('contract_history').filter(h => h.status === 'pending' && cs.some(c => c.id === h.contractId));
    if (pend.length + pendHist.length) out.push({ level: 'warn', title: `สัญญา/การปรับราคารออนุมัติ ${pend.length + pendHist.length} รายการ`, detail: `ส่วนลดเกิน ${set.discountApprovalPct}% ต้องให้สำนักงานใหญ่อนุมัติ`, link: '#/revenue/contracts' });
    const endSoon = cs.filter(c => c.status === 'active' && c.endDate && c.endDate >= today && F().daysBetween(today, c.endDate) <= set.contractEndWarnDays);
    if (endSoon.length) out.push({ level: 'warn', title: `สัญญาใกล้สิ้นสุด ${endSoon.length} ฉบับ`, detail: `ภายใน ${set.contractEndWarnDays} วัน`, link: '#/revenue/contracts' });
    const lic = C.staff(ids).filter(s => s.status === 'active' && s.licenseExpiry && F().daysBetween(today, s.licenseExpiry) <= set.licenseWarnDays);
    if (lic.length) out.push({ level: lic.some(s => s.licenseExpiry < today) ? 'danger' : 'warn', title: `ใบรับรองวิชาชีพใกล้หมดอายุ/หมดอายุ ${lic.length} คน`, detail: lic.slice(0, 3).map(s => F().personName(s) + ' (' + F().date(s.licenseExpiry) + ')').join(', '), link: '#/staff' });
    const order = { danger: 0, warn: 1, info: 2 };
    return out.sort((a, b) => order[a.level] - order[b.level]);
  };

  E.calc = C;
})(window.ECEMS);
