/* ECEMS — Business logic ที่ใช้ร่วมกันหลายหน้า: การเข้าพัก/เตียง และสัญญาค่าบริการ */
(function (E) {
  'use strict';
  const S = () => E.store, F = () => E.fmt, C = () => E.calc;
  const V = {};
  const fail = msg => { throw new Error(msg); };
  const pname = p => F().personName(p);

  function logAdmission(type, p, extra) {
    S().insert('admissions', Object.assign({ type, patientId: p.id, branchId: p.branchId, date: F().today() }, extra),
      { summary: `${F().labels.admissionType[type]}: ${pname(p)}` });
  }
  function bedOk(bed, patientId) {
    if (!bed) fail('ไม่พบเตียง');
    if (bed.isActive === false) fail('เตียงนี้ถูกปิดใช้งาน');
    if (bed.status === 'available') return;
    if (bed.status === 'reserved' && bed.patientId === patientId) return;
    fail(`เตียง ${C().bedLabel(bed)} ไม่ว่าง (สถานะ: ${F().statusText('bedStatus', bed.status)})`);
  }
  function freeBed(bedId) {
    const b = S().get('beds', bedId);
    if (b) S().update('beds', b.id, { status: 'available', patientId: null }, { summary: `เตียง ${C().bedLabel(b)} ว่าง` });
  }

  /* ---------- เตียงและการเข้าพัก ---------- */
  V.reserve = (patientId, bedId, date) => {
    const p = S().get('patients', patientId), bed = S().get('beds', bedId);
    if (!p) fail('ไม่พบผู้สูงอายุ');
    if (C().isResident(p)) fail('ผู้สูงอายุคนนี้เข้าพักอยู่แล้ว ให้ใช้ "ย้ายเตียง" แทน');
    bedOk(bed, patientId);
    if (p.bedId && p.bedId !== bedId) { const old = S().get('beds', p.bedId); if (old && old.status === 'reserved' && old.patientId === p.id) freeBed(old.id); }
    S().update('beds', bed.id, { status: 'reserved', patientId: p.id }, { summary: `จองเตียง ${C().bedLabel(bed)} ให้ ${pname(p)}` });
    S().update('patients', p.id, { status: 'reserved', bedId: bed.id, branchId: bed.branchId, customerType: p.customerType === 'homecare' ? 'both' : (p.customerType || 'residential') });
    logAdmission('reserve', S().get('patients', p.id), { bedId: bed.id, toBedId: bed.id, date: date || F().today() });
  };
  V.cancelReserve = (patientId, note) => {
    const p = S().get('patients', patientId);
    if (!p || p.status !== 'reserved') fail('ผู้สูงอายุไม่ได้อยู่ในสถานะจองเตียง');
    const bedId = p.bedId;
    if (bedId) freeBed(bedId);
    S().update('patients', p.id, { status: 'waiting', bedId: null });
    logAdmission('cancel_reserve', p, { bedId, note: note || '' });
  };
  V.admit = (patientId, bedId, date) => {
    const p = S().get('patients', patientId), bed = S().get('beds', bedId);
    if (!p) fail('ไม่พบผู้สูงอายุ');
    if (C().isResident(p)) fail('ผู้สูงอายุคนนี้เข้าพักอยู่แล้ว');
    if (!F().isValidDate(date || F().today())) fail('วันที่ไม่ถูกต้อง');
    bedOk(bed, patientId);
    const other = S().first('beds', b => b.patientId === p.id && b.id !== bed.id && ['occupied', 'reserved'].includes(b.status));
    if (other) freeBed(other.id);
    S().update('beds', bed.id, { status: 'occupied', patientId: p.id }, { summary: `รับ ${pname(p)} เข้าเตียง ${C().bedLabel(bed)}` });
    S().update('patients', p.id, { status: 'admitted', bedId: bed.id, branchId: bed.branchId, admitDate: date || F().today(), dischargeDate: null, customerType: p.customerType === 'homecare' ? 'both' : (p.customerType || 'residential') });
    logAdmission('admit', S().get('patients', p.id), { bedId: bed.id, toBedId: bed.id, date: date || F().today() });
  };
  V.move = (patientId, newBedId, note) => {
    const p = S().get('patients', patientId), bed = S().get('beds', newBedId);
    if (!p || !C().isResident(p)) fail('ย้ายเตียงได้เฉพาะผู้ที่เข้าพักอยู่');
    if (p.bedId === newBedId) fail('เป็นเตียงเดิม');
    bedOk(bed, patientId);
    const oldBed = S().get('beds', p.bedId);
    const transfer = oldBed && oldBed.branchId !== bed.branchId;
    if (oldBed) freeBed(oldBed.id);
    S().update('beds', bed.id, { status: 'occupied', patientId: p.id }, { summary: `ย้าย ${pname(p)} เข้าเตียง ${C().bedLabel(bed)}` });
    S().update('patients', p.id, { bedId: bed.id, branchId: bed.branchId });
    logAdmission(transfer ? 'transfer' : 'move', S().get('patients', p.id), { fromBedId: oldBed ? oldBed.id : null, bedId: bed.id, toBedId: bed.id, note: note || '' });
    if (transfer) {
      const c = C().activeContract(p.id, 'residential');
      if (c) S().update('patient_contracts', c.id, { branchId: bed.branchId }, { summary: `ย้ายสัญญา ${c.code} ไปสาขาใหม่ตามการย้ายสาขา` });
    }
    return { transfer };
  };
  V.homeLeave = (patientId, note) => {
    const p = S().get('patients', patientId);
    if (!p || p.status !== 'admitted') fail('ทำได้เฉพาะผู้ที่อยู่ในสถานะเข้าพัก');
    S().update('patients', p.id, { status: 'home_leave' });
    logAdmission('home_leave', p, { bedId: p.bedId, note: note || '' });
  };
  V.returnFromLeave = patientId => {
    const p = S().get('patients', patientId);
    if (!p || p.status !== 'home_leave') fail('ผู้สูงอายุไม่ได้อยู่ในสถานะกลับบ้านชั่วคราว');
    S().update('patients', p.id, { status: 'admitted' });
    logAdmission('return', p, { bedId: p.bedId });
  };
  V.discharge = (patientId, date, note) => {
    const p = S().get('patients', patientId);
    if (!p || !C().isResident(p)) fail('จำหน่ายออกได้เฉพาะผู้ที่เข้าพักอยู่');
    const d = date || F().today();
    if (!F().isValidDate(d)) fail('วันที่ไม่ถูกต้อง');
    if (p.admitDate && d < p.admitDate) fail('วันที่จำหน่ายต้องไม่ก่อนวันที่เข้าพัก');
    const bedId = p.bedId;
    if (bedId) freeBed(bedId);
    S().update('patients', p.id, { status: 'discharged', bedId: null, dischargeDate: d, customerType: p.customerType === 'both' ? 'homecare' : p.customerType });
    logAdmission('discharge', p, { bedId, date: d, note: note || '' });
    C().contractsOf(p.id).filter(c => c.businessLine === 'residential' && ['active', 'pending', 'draft'].includes(c.status)).forEach(c => {
      S().update('patient_contracts', c.id, { status: c.status === 'active' ? 'ended' : 'cancelled', endDate: c.status === 'active' ? d : c.endDate, endReason: 'จำหน่ายออก' }, { summary: `สิ้นสุดสัญญา ${c.code} (จำหน่ายออก)` });
      S().all('approvals').filter(a => a.docId === c.id && a.status === 'pending').forEach(a => S().update('approvals', a.id, { status: 'cancelled' }));
    });
  };
  V.setBedStatus = (bedId, status, note) => {
    const bed = S().get('beds', bedId);
    if (!bed) fail('ไม่พบเตียง');
    if (['occupied', 'reserved'].includes(bed.status)) fail('เตียงมีผู้ใช้งาน/ถูกจองอยู่ เปลี่ยนสถานะไม่ได้ ให้ย้ายหรือยกเลิกก่อน');
    if (!['available', 'maintenance', 'unavailable'].includes(status)) fail('สถานะไม่ถูกต้อง');
    S().update('beds', bed.id, { status, statusNote: note || '' }, { summary: `เปลี่ยนสถานะเตียง ${C().bedLabel(bed)} เป็น ${F().statusText('bedStatus', status)}` });
  };

  /* ---------- สัญญาค่าบริการ ---------- */
  V.contractErrors = (vals, existing) => {
    const errs = {};
    if (vals.agreedPrice != null && !(vals.agreedPrice > 0)) errs.agreedPrice = 'ราคาตกลงต้องมากกว่า 0';
    if (vals.startDate && vals.endDate && vals.endDate < vals.startDate) errs.endDate = 'วันสิ้นสุดต้องไม่ก่อนวันเริ่ม';
    if (vals.discountType === 'percent' && (vals.discountValue < 0 || vals.discountValue > 100)) errs.discountValue = 'เปอร์เซ็นต์ต้องอยู่ระหว่าง 0–100';
    if (vals.discountType === 'amount' && vals.discountValue < 0) errs.discountValue = 'ส่วนลดต้องไม่ติดลบ';
    if (vals.agreedPrice != null && Number(vals.agreedPrice) !== Number(vals.standardPrice) && !vals.priceReason) errs.priceReason = 'กรุณาระบุเหตุผลที่ราคาต่างจากราคามาตรฐาน';
    (vals.addons || []).forEach(a => { if (!a.serviceItemId || !(a.qty > 0) || !(a.unitPrice >= 0)) errs.addons = 'บริการเสริมต้องเลือกรายการ และจำนวน/ราคาต้องถูกต้อง'; });
    const clash = S().all('patient_contracts').find(c => c.id !== (existing && existing.id) && c.patientId === vals.patientId &&
      c.businessLine === vals.businessLine && ['active', 'pending'].includes(c.status) && C().overlaps(c, vals));
    if (clash) errs.startDate = `ช่วงวันที่ทับกับสัญญา ${clash.code} (${F().statusText('contractStatus', clash.status)}) ในสายธุรกิจเดียวกัน`;
    return errs;
  };
  /* สร้าง/แก้ไขสัญญา — asDraft: เก็บเป็นร่าง, ไม่งั้นยื่น (มีผลทันที หรือรออนุมัติถ้าส่วนลดเกินเกณฑ์) */
  V.saveContract = (vals, existing, asDraft) => {
    const p = S().get('patients', vals.patientId);
    if (!p) fail('ไม่พบผู้สูงอายุ');
    const needs = C().needsApproval(vals);
    const status = asDraft ? 'draft' : (needs && !E.auth.canApprove() ? 'pending' : 'active');
    const data = Object.assign({}, vals, { status, branchId: vals.branchId || p.branchId });
    if (status === 'active' && needs) Object.assign(data, { approvedBy: E.auth.user().displayName, approvedAt: new Date().toISOString(), approvalNote: 'อนุมัติโดยผู้บันทึก (สิทธิ์สำนักงานใหญ่)' });
    let c;
    if (existing) {
      if (!['draft', 'pending'].includes(existing.status)) fail('แก้ไขได้เฉพาะสัญญาสถานะร่างหรือรออนุมัติ — สัญญาที่มีผลแล้วให้ใช้ "ปรับราคา"');
      c = S().update('patient_contracts', existing.id, data, { summary: `แก้ไขสัญญา ${existing.code}` });
    } else {
      c = S().insert('patient_contracts', Object.assign({ code: S().nextCode('patient_contracts', vals.startDate) }, data), { summary: `ทำสัญญาใหม่ ${pname(p)}` });
    }
    if (status === 'pending') V.requestApproval(c, `สัญญา ${c.code} ${pname(p)} — ส่วนลด ${F().pct(C().discountPct(c))}`, C().contractMonthly(c));
    else S().all('approvals').filter(a => a.docId === c.id && a.status === 'pending' && !a.historyId).forEach(a => S().update('approvals', a.id, { status: 'cancelled', comment: 'ไม่ต้องอนุมัติแล้ว' }));
    return c;
  };
  V.requestApproval = (c, title, amount, historyId) => {
    const existing = S().first('approvals', a => a.docId === c.id && a.status === 'pending' && (a.historyId || null) === (historyId || null));
    if (existing) return existing;
    return S().insert('approvals', {
      code: S().nextCode('approvals'), docType: historyId ? 'contract_price_change' : 'contract', docId: c.id, historyId: historyId || null,
      branchId: c.branchId, title, amount, status: 'pending', requestedBy: E.auth.user().displayName, requestedAt: new Date().toISOString()
    }, { summary: 'ส่งขออนุมัติ: ' + title });
  };
  V.decideContract = (contractId, approve, comment) => {
    if (!E.auth.canApprove()) fail('เฉพาะสำนักงานใหญ่เท่านั้นที่อนุมัติได้');
    const c = S().get('patient_contracts', contractId);
    if (!c || c.status !== 'pending') fail('สัญญานี้ไม่ได้รออนุมัติ');
    const who = E.auth.user().displayName, at = new Date().toISOString();
    if (approve) {
      const clash = S().all('patient_contracts').find(x => x.id !== c.id && x.patientId === c.patientId && x.businessLine === c.businessLine && x.status === 'active' && C().overlaps(x, c));
      if (clash) fail(`อนุมัติไม่ได้: ช่วงวันที่ทับกับสัญญา ${clash.code} ที่มีผลอยู่`);
    }
    S().update('patient_contracts', c.id, approve ? { status: 'active', approvedBy: who, approvedAt: at, approvalNote: comment || '' } : { status: 'cancelled', rejectedBy: who, rejectedAt: at, approvalNote: comment || '' },
      { action: approve ? 'approve' : 'reject', summary: `${approve ? 'อนุมัติ' : 'ไม่อนุมัติ'}สัญญา ${c.code}` });
    S().all('approvals').filter(a => a.docId === c.id && a.status === 'pending' && !a.historyId)
      .forEach(a => S().update('approvals', a.id, { status: approve ? 'approved' : 'rejected', decidedBy: who, decidedAt: at, comment: comment || '' }));
  };
  /* ปรับราคา: ห้ามแก้ทับ → เก็บประวัติ (เวอร์ชันใหม่) พร้อมวันที่มีผลและเหตุผล */
  V.changePrice = (contractId, newPrice, effectiveDate, reason) => {
    const c = S().get('patient_contracts', contractId);
    if (!c || c.status !== 'active') fail('ปรับราคาได้เฉพาะสัญญาที่มีผล');
    if (!(newPrice > 0)) fail('ราคาใหม่ต้องมากกว่า 0');
    if (!reason) fail('กรุณาระบุเหตุผล');
    if (!F().isValidDate(effectiveDate)) fail('วันที่มีผลไม่ถูกต้อง');
    if (c.startDate && effectiveDate < c.startDate) fail('วันที่มีผลต้องไม่ก่อนวันเริ่มสัญญา');
    if (S().first('contract_history', h => h.contractId === c.id && h.status === 'pending')) fail('มีการปรับราคาที่รออนุมัติอยู่แล้ว');
    const trial = Object.assign({}, c, { agreedPrice: newPrice });
    const needs = C().needsApproval(trial) && !E.auth.canApprove();
    const h = S().insert('contract_history', {
      contractId: c.id, field: 'agreedPrice', oldValue: c.agreedPrice, newValue: newPrice, effectiveDate, reason,
      status: needs ? 'pending' : 'applied', by: E.auth.user().displayName, at: new Date().toISOString(), versionFrom: c.contractVersion || 1
    }, { summary: `ปรับราคาสัญญา ${c.code}: ${F().money(c.agreedPrice)} → ${F().money(newPrice)}` });
    if (needs) { V.requestApproval(c, `ปรับราคาสัญญา ${c.code} เป็น ${F().money(newPrice)} (ส่วนลด ${F().pct(C().discountPct(trial))})`, newPrice, h.id); return 'pending'; }
    V.applyPrice(c, h);
    return 'applied';
  };
  V.applyPrice = (c, h) => {
    S().update('patient_contracts', c.id, { agreedPrice: h.newValue, priceReason: h.reason, contractVersion: (c.contractVersion || 1) + 1, priceEffectiveDate: h.effectiveDate },
      { summary: `ปรับราคาสัญญา ${c.code} (เวอร์ชัน ${(c.contractVersion || 1) + 1})` });
  };
  V.decidePriceChange = (historyId, approve, comment) => {
    if (!E.auth.canApprove()) fail('เฉพาะสำนักงานใหญ่เท่านั้นที่อนุมัติได้');
    const h = S().get('contract_history', historyId);
    if (!h || h.status !== 'pending') fail('รายการนี้ไม่ได้รออนุมัติ');
    const c = S().get('patient_contracts', h.contractId);
    const who = E.auth.user().displayName, at = new Date().toISOString();
    S().update('contract_history', h.id, { status: approve ? 'applied' : 'rejected', decidedBy: who, decidedAt: at, comment: comment || '' }, { action: approve ? 'approve' : 'reject' });
    if (approve && c && c.status === 'active') V.applyPrice(c, h);
    S().all('approvals').filter(a => a.historyId === h.id && a.status === 'pending')
      .forEach(a => S().update('approvals', a.id, { status: approve ? 'approved' : 'rejected', decidedBy: who, decidedAt: at, comment: comment || '' }));
  };
  V.endContract = (contractId, endDate, reason) => {
    const c = S().get('patient_contracts', contractId);
    if (!c || c.status !== 'active') fail('สิ้นสุดได้เฉพาะสัญญาที่มีผล');
    if (!F().isValidDate(endDate)) fail('วันที่ไม่ถูกต้อง');
    if (c.startDate && endDate < c.startDate) fail('วันสิ้นสุดต้องไม่ก่อนวันเริ่ม');
    S().update('patient_contracts', c.id, { status: 'ended', endDate, endReason: reason || '' }, { summary: `สิ้นสุดสัญญา ${c.code}` });
  };
  V.cancelContract = (contractId, reason) => {
    const c = S().get('patient_contracts', contractId);
    if (!c || !['draft', 'pending'].includes(c.status)) fail('ยกเลิกได้เฉพาะสัญญาร่างหรือรออนุมัติ — สัญญาที่มีผลให้ใช้ "สิ้นสุดสัญญา"');
    S().update('patient_contracts', c.id, { status: 'cancelled', cancelReason: reason || '' }, { summary: `ยกเลิกสัญญา ${c.code}` });
    S().all('approvals').filter(a => a.docId === c.id && a.status === 'pending').forEach(a => S().update('approvals', a.id, { status: 'cancelled' }));
  };
  V.submitDraft = contractId => {
    const c = S().get('patient_contracts', contractId);
    if (!c || c.status !== 'draft') fail('ยื่นได้เฉพาะสัญญาร่าง');
    const errs = V.contractErrors(c, c);
    if (Object.keys(errs).length) fail(Object.values(errs).join('\n'));
    return V.saveContract(c, c, false);
  };

  E.svc = V;
})(window.ECEMS);
