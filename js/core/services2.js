/* ECEMS — Business logic Phase 2: คลังสินค้า, อุปกรณ์, ยา, เวร/มอบหมายผู้ดูแล, Home Care, อาหาร */
(function (E) {
  'use strict';
  const S = () => E.store, F = () => E.fmt, C = () => E.calc;
  const V = E.svc;
  const fail = msg => { throw new Error(msg); };
  const pname = p => F().personName(p);
  const itemName = id => (S().get('inventory_items', id) || {}).name || '–';
  const brName = id => (S().get('branches', id) || {}).name || '–';
  const me = () => { const u = E.auth.user(); return u ? u.displayName : 'ระบบ'; };
  const num = x => Number(x) || 0;

  /* ---------- ค่าใช้จ่ายอัตโนมัติ (หน้าค่าใช้จ่ายเต็มรูปแบบมาใน Phase 4) ---------- */
  const DEFAULT_SUB = { 'ค่าอาหาร': 'วัตถุดิบ', 'ค่ายาและเวชภัณฑ์': 'เวชภัณฑ์', 'ค่าทำความสะอาด': 'น้ำยาทำความสะอาด', 'ค่าอุปกรณ์': 'ซื้ออุปกรณ์', 'ค่าใช้จ่ายอื่น ๆ': 'ค่าใช้จ่ายเบ็ดเตล็ด' };
  V.autoExpense = (o) => {
    if (!(num(o.amount) > 0)) return null;
    if (!o.subcategory) o = Object.assign({}, o, { subcategory: DEFAULT_SUB[o.category] || '' });
    return S().insert('expenses', Object.assign({
      date: F().today(), branchId: '', businessLine: 'residential', category: 'ค่าใช้จ่ายอื่น ๆ', subcategory: '', description: '',
      qty: 1, unitPrice: num(o.amount), amount: num(o.amount), vendor: '', refType: '', refId: '', status: 'approved',
      recordedBy: me(), approvedBy: 'ระบบ (สร้างอัตโนมัติ)', attachments: [], auto: true
    }, o), { summary: `ลงค่าใช้จ่ายอัตโนมัติ: ${o.description} ${F().money(o.amount)} บาท` });
  };

  /* ---------- คลังสินค้า: ทุกการเปลี่ยนยอดต้องผ่าน stock_movements ---------- */
  const mv = (o, summary) => {
    const audit = o.audit !== false; o = Object.assign({}, o); delete o.audit;
    return S().insert('stock_movements', Object.assign({ date: F().today(), lot: '-', expiryDate: '', unitCost: null, refType: '', refId: '', note: '', by: me() }, o), { summary, audit });
  };
  V.receiveStock = ({ itemId, branchId, qty, lot, expiryDate, unitCost, note, date, refType, refId }) => {
    const it = S().get('inventory_items', itemId);
    if (!it) fail('ไม่พบสินค้า');
    if (!branchId) fail('กรุณาเลือกสาขา');
    if (!(num(qty) > 0)) fail('จำนวนต้องมากกว่า 0');
    if (expiryDate && !F().isValidDate(expiryDate)) fail('วันหมดอายุไม่ถูกต้อง');
    return mv({ type: 'in', itemId, branchId, qty: num(qty), lot: (lot || '').trim() || '-', expiryDate: expiryDate || '', unitCost: unitCost != null && unitCost !== '' ? num(unitCost) : it.unitCost, note: note || '', date: date || F().today(), refType: refType || '', refId: refId || '' },
      `รับเข้า ${it.name} ${qty} ${F().labels.unit[it.unit] || ''} (${brName(branchId)})`);
  };
  /* ตัดสต็อกแบบ FEFO (หมดอายุก่อนออกก่อน) — คืนรายการ movement ที่สร้าง */
  V.consumeStock = ({ itemId, branchId, qty, type = 'out', note, date, refType, refId, lot, allowShort = false }) => {
    const it = S().get('inventory_items', itemId);
    if (!it) fail('ไม่พบสินค้า');
    qty = num(qty);
    if (!(qty > 0)) fail('จำนวนต้องมากกว่า 0');
    const bal = C().balance(itemId, branchId);
    if (qty > bal + 1e-9 && !allowShort) fail(`${it.name} คงเหลือ ${F().int(bal)} ${F().labels.unit[it.unit] || ''} ไม่พอเบิก ${qty}`);
    let lots = C().lots(itemId, branchId);
    if (lot) lots = lots.filter(l => l.lot === lot);
    let left = Math.min(qty, Math.max(0, bal)); const out = [];
    for (const l of lots) {
      if (left <= 1e-9) break;
      const q = Math.min(left, l.qty);
      out.push(mv({ type, itemId, branchId, qty: -q, lot: l.lot, expiryDate: l.expiry, unitCost: it.unitCost, note: note || '', date: date || F().today(), refType: refType || '', refId: refId || '', audit: false }, ''));
      left -= q;
    }
    if (left > 1e-9 && bal > 0) out.push(mv({ type, itemId, branchId, qty: -left, unitCost: it.unitCost, note: note || '', date: date || F().today(), refType: refType || '', refId: refId || '', audit: false }, ''));
    S().audit(type === 'use' ? 'use' : 'issue', 'stock_movements', out[0] && out[0].id, `${F().statusText('moveType', type)} ${it.name} ${qty} ${F().labels.unit[it.unit] || ''} (${brName(branchId)})${note ? ' — ' + note : ''}`);
    return out;
  };
  V.transferStock = ({ itemId, fromBranchId, toBranchId, qty, note }) => {
    if (!fromBranchId || !toBranchId) fail('กรุณาเลือกสาขาต้นทางและปลายทาง');
    if (fromBranchId === toBranchId) fail('สาขาต้นทางและปลายทางต้องต่างกัน');
    const ref = S().uuid();
    const outs = V.consumeStock({ itemId, branchId: fromBranchId, qty, type: 'transfer_out', note: `โอนไป ${brName(toBranchId)}${note ? ' — ' + note : ''}`, refType: 'transfer', refId: ref });
    outs.forEach(o => mv({ type: 'transfer_in', itemId, branchId: toBranchId, qty: -o.qty, lot: o.lot, expiryDate: o.expiryDate, unitCost: o.unitCost, note: `รับโอนจาก ${brName(fromBranchId)}${note ? ' — ' + note : ''}`, refType: 'transfer', refId: ref, audit: false }, ''));
    S().audit('transfer', 'stock_movements', ref, `โอน ${itemName(itemId)} ${qty} จาก ${brName(fromBranchId)} ไป ${brName(toBranchId)}`);
  };
  V.adjustStock = ({ itemId, branchId, counted, note }) => {
    if (counted === '' || counted == null || num(counted) < 0) fail('จำนวนที่นับได้ต้องไม่ติดลบ');
    const bal = C().balance(itemId, branchId), d = Math.round((num(counted) - bal) * 1000) / 1000;
    if (!note) fail('กรุณาระบุเหตุผลการปรับยอด');
    if (Math.abs(d) < 1e-9) return null;
    if (d < 0) return V.consumeStock({ itemId, branchId, qty: -d, type: 'adjust', note: 'ตรวจนับ: ' + note });
    return mv({ type: 'adjust', itemId, branchId, qty: d, note: 'ตรวจนับ: ' + note }, `ปรับยอด ${itemName(itemId)} +${d} (${brName(branchId)})`);
  };

  /* ---------- อุปกรณ์ ---------- */
  V.equipmentLog = (eqId, o) => {
    const eq = S().get('equipment', eqId);
    if (!eq) fail('ไม่พบอุปกรณ์');
    if (!o.date || !F().isValidDate(o.date)) fail('วันที่ไม่ถูกต้อง');
    if (num(o.cost) < 0) fail('ค่าใช้จ่ายต้องไม่ติดลบ');
    if (o.nextMaintenance && o.nextMaintenance < o.date) fail('วันบำรุงรักษาครั้งถัดไปต้องไม่ก่อนวันที่ทำรายการ');
    const log = S().insert('equipment_logs', { equipmentId: eq.id, branchId: eq.branchId, type: o.type, date: o.date, detail: o.detail || '', vendor: o.vendor || '', cost: num(o.cost), statusAfter: o.statusAfter || eq.status, by: me() },
      { summary: `${F().statusText('equipmentLogType', o.type)} ${eq.name}` });
    const patch = {};
    if (o.statusAfter && o.statusAfter !== eq.status) patch.status = o.statusAfter;
    if (o.type === 'maintenance') patch.lastMaintenance = o.date;
    if (o.nextMaintenance) patch.nextMaintenance = o.nextMaintenance;
    if (Object.keys(patch).length) S().update('equipment', eq.id, patch, { summary: `อัปเดตอุปกรณ์ ${eq.name}` });
    if (num(o.cost) > 0) {
      const ex = V.autoExpense({ date: o.date, branchId: eq.branchId, category: 'ค่าอุปกรณ์', subcategory: o.type === 'repair' ? 'ซ่อมแซม' : 'บำรุงรักษา', description: `${F().statusText('equipmentLogType', o.type)} ${eq.name} (${eq.code})${o.detail ? ' — ' + o.detail : ''}`, amount: num(o.cost), vendor: o.vendor || '', refType: 'equipment_log', refId: log.id });
      S().update('equipment_logs', log.id, { expenseId: ex.id }, { audit: false });
    }
    return log;
  };
  V.setEquipmentStatus = (eqId, status, note) => {
    const eq = S().get('equipment', eqId);
    if (!eq) fail('ไม่พบอุปกรณ์');
    if (eq.status === status) return;
    S().insert('equipment_logs', { equipmentId: eq.id, branchId: eq.branchId, type: 'status', date: F().today(), detail: `${F().statusText('equipmentStatus', eq.status)} → ${F().statusText('equipmentStatus', status)}${note ? ' — ' + note : ''}`, cost: 0, statusAfter: status, by: me() }, { audit: false });
    S().update('equipment', eq.id, { status }, { summary: `เปลี่ยนสถานะ ${eq.name} เป็น ${F().statusText('equipmentStatus', status)}` });
  };
  V.transferEquipment = (eqId, toBranchId, note) => {
    const eq = S().get('equipment', eqId);
    if (!eq) fail('ไม่พบอุปกรณ์');
    if (!toBranchId || toBranchId === eq.branchId) fail('กรุณาเลือกสาขาปลายทางที่ต่างจากเดิม');
    if (eq.status === 'disposed') fail('อุปกรณ์ที่จำหน่ายออกแล้วโอนย้ายไม่ได้');
    S().insert('equipment_logs', { equipmentId: eq.id, branchId: toBranchId, fromBranchId: eq.branchId, type: 'transfer', date: F().today(), detail: `โอนจาก ${brName(eq.branchId)} ไป ${brName(toBranchId)}${note ? ' — ' + note : ''}`, cost: 0, statusAfter: eq.status, by: me() }, { audit: false });
    S().update('equipment', eq.id, { branchId: toBranchId }, { summary: `โอนย้าย ${eq.name} ไป ${brName(toBranchId)}` });
  };

  /* ---------- ยา ---------- */
  V.medOrderErrors = (v) => {
    const e = {};
    if (!v.patientId) e.patientId = 'กรุณาเลือกผู้สูงอายุ';
    if (!v.name) e.name = 'กรุณาระบุชื่อยา';
    if (!v.dose) e.dose = 'กรุณาระบุขนาดยา';
    const times = (v.times || []).filter(Boolean);
    if (!times.length) e.times = 'กรุณาระบุเวลาให้ยาอย่างน้อย 1 เวลา';
    else if (times.some(t => !F().isTime(t))) e.times = 'รูปแบบเวลาไม่ถูกต้อง (HH:MM)';
    if (!v.startDate) e.startDate = 'กรุณาระบุวันเริ่มใช้ยา';
    if (v.endDate && v.startDate && v.endDate < v.startDate) e.endDate = 'วันสิ้นสุดต้องไม่ก่อนวันเริ่ม';
    if (v.qtyPerDose !== '' && v.qtyPerDose != null && num(v.qtyPerDose) < 0) e.qtyPerDose = 'ต้องไม่ติดลบ';
    return e;
  };
  /* บันทึกการให้ยา 1 รอบ — ถ้าให้ยาแล้วและผูกกับคลัง จะตัดสต็อกอัตโนมัติ */
  V.recordDose = ({ orderId, date, time, status, reason, note, staffId }) => {
    const o = S().get('medications', orderId);
    if (!o) fail('ไม่พบคำสั่งใช้ยา');
    if (!E.fmt.labels.medAdminStatus[status]) fail('สถานะไม่ถูกต้อง');
    if (status !== 'given' && !String(reason || '').trim()) fail('กรุณาระบุเหตุผลที่ไม่ได้ให้ยา');
    if (S().first('med_admins', a => a.orderId === orderId && a.date === date && a.time === time)) fail('รอบยานี้ถูกบันทึกไปแล้ว');
    const p = S().get('patients', o.patientId);
    const u = E.auth.user();
    const a = S().insert('med_admins', { orderId, patientId: o.patientId, branchId: o.branchId, date, time, status, reason: reason || '', note: note || '',
      givenAt: new Date().toISOString(), staffId: staffId || (u && u.staffId) || '', by: me() }, { summary: `${F().statusText('medAdminStatus', status)}: ${o.name} ${time} — ${pname(p)}` });
    let warning = '';
    if (status === 'given' && o.drugItemId && num(o.qtyPerDose) > 0) {
      const bal = C().balance(o.drugItemId, o.branchId);
      if (bal + 1e-9 < num(o.qtyPerDose)) warning = `บันทึกการให้ยาแล้ว แต่ ${itemName(o.drugItemId)} ในคลังสาขาเหลือ ${bal} — ไม่ได้ตัดสต็อก กรุณาตรวจสอบคลัง`;
      else {
        const m = V.consumeStock({ itemId: o.drugItemId, branchId: o.branchId, qty: num(o.qtyPerDose), type: 'use', note: `ให้ยา ${pname(p)} ${time}`, refType: 'med_admin', refId: a.id });
        S().update('med_admins', a.id, { movementIds: m.map(x => x.id) }, { audit: false, silent: true });
      }
    }
    return { admin: a, warning };
  };
  /* เลิกทำการบันทึกให้ยา (กดผิด) — เฉพาะผู้บันทึกเอง ภายใน 5 นาที · คืนสต็อกด้วยรายการเคลื่อนไหวใหม่ ไม่ลบของเดิม และลง Audit Log */
  V.UNDO_MIN = 5;
  V.undoDose = adminId => {
    const a = S().get('med_admins', adminId);
    if (!a) fail('รายการนี้ถูกยกเลิกไปแล้ว');
    if (a.by !== me()) fail('เลิกทำได้เฉพาะผู้ที่บันทึกรายการนี้');
    if (Date.now() - new Date(a.givenAt).getTime() > V.UNDO_MIN * 60000) fail(`เลยเวลาเลิกทำ (${V.UNDO_MIN} นาที)`);
    const o = S().get('medications', a.orderId) || {}, p = S().get('patients', a.patientId);
    (a.movementIds || []).forEach(id => {
      const m = S().get('stock_movements', id);
      if (m) mv({ type: 'use', itemId: m.itemId, branchId: m.branchId, qty: -m.qty, lot: m.lot, expiryDate: m.expiryDate, unitCost: m.unitCost, note: `คืนสต็อก — เลิกทำการให้ยา ${pname(p)} ${a.time}`, refType: 'med_admin_undo', refId: a.id, audit: false }, '');
    });
    S().remove('med_admins', a.id, { summary: `เลิกทำการบันทึก${F().statusText('medAdminStatus', a.status)}: ${o.name || ''} ${a.time} — ${pname(p)}` });
    return true;
  };
  /* งานดูแลตามแผน: บันทึกว่าทำแล้ว / เลิกทำ */
  V.completeTask = ({ planId, date, time, doneTime, detail }) => {
    const pl = S().get('care_plans', planId); if (!pl) fail('ไม่พบแผนการดูแล');
    if (S().first('care_records', r => r.planId === planId && r.date === date && r.time === time)) fail('งานนี้ถูกบันทึกไปแล้ว');
    const p = S().get('patients', pl.patientId), u = E.auth.user() || {};
    return S().insert('care_records', { patientId: pl.patientId, branchId: p.branchId, type: 'task', planId, date, time, title: pl.task, detail: detail || '', at: `${date}T${doneTime}`, staffId: u.staffId || '', by: me(), loggedAt: new Date().toISOString() },
      { summary: `ดูแลตามแผน: ${pl.task} — ${pname(p)}` });
  };
  V.undoTask = id => {
    const r = S().get('care_records', id);
    if (!r || r.type !== 'task') fail('รายการนี้ถูกยกเลิกไปแล้ว');
    if (r.by !== me()) fail('เลิกทำได้เฉพาะผู้ที่บันทึกรายการนี้');
    if (!r.loggedAt || Date.now() - new Date(r.loggedAt).getTime() > V.UNDO_MIN * 60000) fail(`เลยเวลาเลิกทำ (${V.UNDO_MIN} นาที)`);
    S().remove('care_records', id, { summary: `เลิกทำการบันทึกงานดูแล: ${r.title} — ${pname(S().get('patients', r.patientId))}` });
    return true;
  };

  /* ---------- ตารางเวร ---------- */
  V.setShift = (staffId, date, shift, opts = {}) => {
    const s = S().get('staff', staffId);
    if (!s) fail('ไม่พบพนักงาน');
    if (!F().labels.shiftType[shift] && shift !== '') fail('กะไม่ถูกต้อง');
    const cur = C().shiftOf(staffId, date);
    if (C().SHIFTS.includes(shift)) {
      if (s.status !== 'active') fail(`${pname(s)} ไม่ได้อยู่ในสถานะทำงาน`);
      const r = C().shiftRange(date, shift);
      const cf = C().staffConflicts(staffId, r, { ignoreShifts: true });
      if (cf.length) fail(`${pname(s)} — ${cf[0]}`);
    }
    if (!shift) { if (cur) S().remove('shifts', cur.id, { summary: `ลบเวร ${pname(s)} ${F().date(date)}`, silent: opts.silent }); return null; }
    if (cur) return cur.shift === shift ? cur : S().update('shifts', cur.id, { shift, ot: !!opts.ot }, { summary: `เปลี่ยนเวร ${pname(s)} ${F().date(date)} เป็น${F().statusText('shiftType', shift)}`, silent: opts.silent });
    return S().insert('shifts', { staffId, branchId: s.branchId, date, shift, ot: !!opts.ot, note: opts.note || '' }, { summary: `จัดเวร ${pname(s)} ${F().date(date)} ${F().statusText('shiftType', shift)}`, silent: opts.silent });
  };
  V.requestSwap = ({ requesterId, receiverId, date, reason }) => {
    if (!requesterId || !receiverId || requesterId === receiverId) fail('กรุณาเลือกพนักงาน 2 คนที่ต่างกัน');
    const a = C().shiftOf(requesterId, date), b = C().shiftOf(receiverId, date);
    if (!a && !b) fail('ทั้งสองคนไม่มีเวรในวันนั้น');
    if ((a && a.shift) === (b && b.shift)) fail('ทั้งสองคนอยู่กะเดียวกัน ไม่ต้องสลับ');
    if (S().first('shift_swaps', x => x.status === 'pending' && x.date === date && [x.requesterId, x.receiverId].some(id => [requesterId, receiverId].includes(id)))) fail('มีคำขอสลับเวรของพนักงานนี้ในวันเดียวกันรออนุมัติอยู่แล้ว');
    const s = S().get('staff', requesterId);
    return S().insert('shift_swaps', { branchId: s.branchId, requesterId, receiverId, date, requesterShift: a ? a.shift : 'off', receiverShift: b ? b.shift : 'off', reason: reason || '', status: 'pending', requestedBy: me(), requestedAt: new Date().toISOString() },
      { summary: `ขอสลับเวร ${pname(s)} ↔ ${pname(S().get('staff', receiverId))} ${F().date(date)}` });
  };
  V.decideSwap = (swapId, approve, note) => {
    const w = S().get('shift_swaps', swapId);
    if (!w || w.status !== 'pending') fail('คำขอนี้ไม่ได้อยู่ในสถานะรออนุมัติ');
    if (approve) {
      V.setShift(w.requesterId, w.date, w.receiverShift === 'off' ? 'off' : w.receiverShift, { silent: true });
      V.setShift(w.receiverId, w.date, w.requesterShift === 'off' ? 'off' : w.requesterShift, { silent: true });
      // ย้ายการมอบหมายผู้ดูแลตามเวร
      S().all('care_assignments').filter(a => a.date === w.date && [w.requesterId, w.receiverId].includes(a.staffId)).forEach(a => {
        S().update('care_assignments', a.id, { staffId: a.staffId === w.requesterId ? w.receiverId : w.requesterId }, { audit: false, silent: true });
      });
    }
    S().update('shift_swaps', w.id, { status: approve ? 'approved' : 'rejected', decidedBy: me(), decidedAt: new Date().toISOString(), decisionNote: note || '' },
      { summary: `${approve ? 'อนุมัติ' : 'ไม่อนุมัติ'}การสลับเวร ${F().date(w.date)}` });
    S().notify('shifts'); S().notify('care_assignments');
  };
  /* มอบหมายผู้ดูแล: ผู้สูงอายุ 1 คนมีผู้ดูแลหลักได้ 1 คนต่อกะ */
  V.setAssignment = (branchId, date, shift, staffId, patientIds, opts = {}) => {
    const s = S().get('staff', staffId);
    if (!s) fail('ไม่พบพนักงาน');
    const sh = C().shiftOf(staffId, date);
    if (!opts.force && (!sh || sh.shift !== shift)) fail(`${pname(s)} ไม่ได้อยู่เวร${F().statusText('shiftType', shift)}วันที่ ${F().date(date)}`);
    patientIds = [...new Set(patientIds || [])];
    C().assignments(branchId, date, shift).forEach(a => {
      if (a.staffId === staffId) return;
      const rest = (a.patientIds || []).filter(id => !patientIds.includes(id));
      if (rest.length !== (a.patientIds || []).length) S().update('care_assignments', a.id, { patientIds: rest }, { audit: false, silent: true });
    });
    const cur = S().first('care_assignments', a => a.branchId === branchId && a.date === date && a.shift === shift && a.staffId === staffId);
    const r = cur ? S().update('care_assignments', cur.id, { patientIds }, { summary: `มอบหมายผู้ดูแล ${pname(s)} ${F().date(date)} เวร${F().statusText('shiftType', shift)} ${patientIds.length} คน`, silent: opts.silent })
      : S().insert('care_assignments', { branchId, date, shift, staffId, patientIds }, { summary: `มอบหมายผู้ดูแล ${pname(s)} ${F().date(date)} เวร${F().statusText('shiftType', shift)} ${patientIds.length} คน`, silent: opts.silent });
    return r;
  };
  /* จัดอัตโนมัติ: กระจายผู้เข้าพักตามลำดับห้องให้ผู้ดูแลในเวร (พยาบาลรับน้อยกว่า เพราะดูแลภาพรวม) */
  V.autoAssign = (branchId, date, shift) => {
    const carers = C().staffOnShift(branchId, date, shift);
    if (!carers.length) fail('ไม่มีผู้ดูแลในเวรนี้ กรุณาจัดตารางเวรก่อน');
    const res = C().residentsNow(branchId).sort((a, b) => C().bedLabel(S().get('beds', a.bedId)).localeCompare(C().bedLabel(S().get('beds', b.bedId)), 'th', { numeric: true }));
    const hands = carers.filter(s => s.position !== 'พยาบาล'); const pool = hands.length ? hands : carers;
    const per = Math.ceil(res.length / pool.length);
    const buckets = pool.map((s, i) => ({ s, ids: res.slice(i * per, (i + 1) * per).map(p => p.id) }));
    C().assignments(branchId, date, shift).forEach(a => S().remove('care_assignments', a.id, { audit: false, silent: true }));
    buckets.forEach(b => { if (b.ids.length) S().insert('care_assignments', { branchId, date, shift, staffId: b.s.id, patientIds: b.ids }, { audit: false, silent: true }); });
    S().audit('auto_assign', 'care_assignments', null, `จัดผู้ดูแลอัตโนมัติ ${brName(branchId)} ${F().date(date)} เวร${F().statusText('shiftType', shift)} (${res.length} คน / ผู้ดูแล ${pool.length} คน)`);
    S().notify('care_assignments');
  };
  V.copyAssignments = (branchId, fromDate, toDate, shift) => {
    const src = C().assignments(branchId, fromDate, shift);
    if (!src.length) fail('วันต้นทางยังไม่มีการมอบหมายในเวรนี้');
    let copied = 0, skipped = [];
    const resIds = C().residentsNow(branchId).map(p => p.id);
    src.forEach(a => {
      const sh = C().shiftOf(a.staffId, toDate);
      if (!sh || sh.shift !== shift) { skipped.push(pname(S().get('staff', a.staffId))); return; }
      V.setAssignment(branchId, toDate, shift, a.staffId, (a.patientIds || []).filter(id => resIds.includes(id)), { silent: true });
      copied++;
    });
    S().notify('care_assignments');
    return { copied, skipped };
  };

  /* ---------- Home Care ---------- */
  V.visitErrors = (v, existingId) => {
    const e = {};
    if (!v.patientId) e.patientId = 'กรุณาเลือกลูกค้า';
    if (!v.locationId) e.locationId = 'กรุณาเลือกสถานที่รับบริการ';
    if (!v.date || !F().isValidDate(v.date)) e.date = 'วันที่ไม่ถูกต้อง';
    if (!F().isTime(v.start)) e.start = 'เวลาไม่ถูกต้อง';
    if (!F().isTime(v.end)) e.end = 'เวลาไม่ถูกต้อง';
    if (F().isTime(v.start) && F().isTime(v.end) && v.start === v.end) e.end = 'เวลาสิ้นสุดต้องหลังเวลาเริ่ม';
    if (num(v.distanceKm) < 0) e.distanceKm = 'ต้องไม่ติดลบ';
    if (!e.date && !e.start && !e.end) {
      const r = C().visitRange(v);
      (v.staffIds || []).forEach(sid => {
        const cf = C().staffConflicts(sid, r, { excludeVisitId: existingId });
        if (cf.length) e.staffIds = `${pname(S().get('staff', sid))}: ${cf[0]}`;
      });
    }
    return e;
  };
  V.saveVisit = (vals, existing) => {
    const errs = V.visitErrors(vals, existing && existing.id);
    if (Object.keys(errs).length) { const er = new Error(Object.values(errs)[0]); er.fields = errs; throw er; }
    const p = S().get('patients', vals.patientId);
    const c = C().activeContract(vals.patientId, 'homecare', vals.date);
    if (!c && !vals.contractId) { const er = new Error(`${pname(p)} ไม่มีสัญญา Home Care ที่มีผลในวันที่ ${F().date(vals.date)} — ต่อสัญญาที่เมนูรายรับก่อน`); er.fields = { patientId: er.message }; throw er; }
    const data = Object.assign({}, vals, { branchId: p.branchId, contractId: vals.contractId || (c ? c.id : '') });
    if (existing) {
      if (['completed', 'cancelled_client', 'cancelled_center', 'no_show'].includes(existing.status)) fail('งานที่ปิดแล้วแก้ไขไม่ได้');
      const prev = existing.staffIds || [];
      if (prev.length && JSON.stringify(prev.slice().sort()) !== JSON.stringify((data.staffIds || []).slice().sort())) {
        if (!vals.substituteReason) fail('เปลี่ยนพนักงานที่ได้รับมอบหมายแล้ว ต้องระบุเหตุผลการเปลี่ยนตัว');
        data.substitutions = (existing.substitutions || []).concat([{ at: new Date().toISOString(), from: prev, to: data.staffIds, reason: vals.substituteReason, by: me() }]);
      }
      delete data.substituteReason;
      return S().update('homecare_visits', existing.id, data, { summary: `แก้ไขงาน ${existing.code}` });
    }
    delete data.substituteReason;
    return S().insert('homecare_visits', Object.assign({ status: (data.staffIds || []).length ? 'confirmed' : 'scheduled', checkInAt: '', checkOutAt: '', checkInGeo: null, checkOutGeo: null, signoffName: '', note: '', expenses: 0 }, data),
      { summary: `สร้างงาน Home Care ${pname(p)} ${F().date(vals.date)} ${vals.start}–${vals.end}` });
  };
  const NEXT = { scheduled: ['confirmed', 'traveling', 'in_service'], confirmed: ['traveling', 'in_service'], traveling: ['in_service'], in_service: ['completed'] };
  V.visitTransition = (visitId, to, extra = {}) => {
    const v = S().get('homecare_visits', visitId);
    if (!v) fail('ไม่พบงาน');
    const cancel = ['cancelled_client', 'cancelled_center', 'no_show'].includes(to);
    if (cancel) {
      if (['completed', 'cancelled_client', 'cancelled_center', 'no_show'].includes(v.status)) fail('งานนี้ปิดไปแล้ว');
      if (!String(extra.reason || '').trim()) fail('กรุณาระบุเหตุผล');
      return S().update('homecare_visits', v.id, { status: to, cancelReason: extra.reason, cancelledAt: new Date().toISOString(), cancelledBy: me() }, { summary: `${F().statusText('visitStatus', to)}: ${v.code}` });
    }
    if (!(NEXT[v.status] || []).includes(to)) fail(`เปลี่ยนสถานะจาก "${F().statusText('visitStatus', v.status)}" เป็น "${F().statusText('visitStatus', to)}" ไม่ได้`);
    if (to !== 'confirmed' && !(v.staffIds || []).length) fail('งานนี้ยังไม่มีพนักงาน');
    const patch = { status: to };
    const nowIso = extra.at || new Date().toISOString();
    if (to === 'in_service') { patch.checkInAt = nowIso; patch.checkInGeo = extra.geo || null; }
    if (to === 'completed') {
      if (!v.checkInAt) fail('ยังไม่ได้ check-in');
      if (new Date(nowIso) <= new Date(v.checkInAt)) fail('เวลา check-out ต้องหลังเวลา check-in');
      patch.checkOutAt = nowIso; patch.checkOutGeo = extra.geo || null;
      if (extra.signoffName != null) patch.signoffName = extra.signoffName;
      if (extra.note != null) patch.note = extra.note;
      if (extra.distanceKm != null && extra.distanceKm !== '') patch.distanceKm = num(extra.distanceKm);
      if (extra.expenses != null && extra.expenses !== '') patch.expenses = num(extra.expenses);
    }
    let r = S().update('homecare_visits', v.id, patch, { summary: `${F().statusText('visitStatus', to)}: ${v.code}` });
    if (to === 'completed') r = V.closeVisit(r.id);
    return r;
  };
  /* ปิดงาน: คำนวณค่าบริการ (รายการรอเรียกเก็บ) ค่าตอบแทนพนักงาน และลงค่าเดินทางเป็นค่าใช้จ่าย */
  V.closeVisit = (visitId) => {
    const v = S().get('homecare_visits', visitId);
    const ch = C().visitCharge(v);
    const pay = {}; (v.staffIds || []).forEach(id => { pay[id] = C().visitStaffPay(v, id); });
    const payTotal = Object.values(pay).reduce((s, x) => s + x, 0);
    const travelCost = F().round2(num(v.distanceKm) * 2 * 4 + num(v.expenses)); // ไป-กลับ × 4 บาท/กม. + ค่าใช้จ่ายระหว่างงาน
    const patch = { chargeAmount: ch.amount, chargeBase: ch.base, chargeTravel: ch.travel, chargeNote: ch.note, billable: ch.amount > 0, invoiceId: '', staffPay: pay, staffPayTotal: payTotal, payrollId: '', travelCost };
    if (travelCost > 0 && !v.expenseId) {
      const ex = V.autoExpense({ date: v.date, branchId: v.branchId, businessLine: 'homecare', category: 'ค่าใช้จ่ายอื่น ๆ', subcategory: 'ค่าเดินทาง', description: `ค่าเดินทางงาน Home Care ${v.code}`, amount: travelCost, refType: 'homecare_visit', refId: v.id });
      patch.expenseId = ex.id;
    }
    return S().update('homecare_visits', v.id, patch, { audit: false });
  };
  V.suggestStaff = (visit) => {
    const p = S().get('patients', visit.patientId), loc = S().get('service_locations', visit.locationId);
    const r = C().visitRange(visit);
    const need = (visit.requiredSkill || '').trim();
    return S().all('staff').filter(s => s.status === 'active' && s.homecareEnabled).map(s => {
      const conflicts = C().staffConflicts(s.id, r, { excludeVisitId: visit.id });
      let score = 0; const why = [];
      if (p && s.branchId === p.branchId) { score += 3; why.push('สาขาเดียวกัน'); }
      if (loc && s.area && (loc.address || '').includes(s.area)) { score += 2; why.push('พื้นที่ใกล้'); }
      if (need && (s.skills || '').includes(need)) { score += 2; why.push('ทักษะตรง'); }
      const past = S().all('homecare_visits').filter(v => v.patientId === visit.patientId && v.status === 'completed' && (v.staffIds || []).includes(s.id)).length;
      if (past) { score += Math.min(3, past / 5); why.push(`เคยดูแลลูกค้านี้ ${past} ครั้ง`); }
      return { staff: s, ok: !conflicts.length, conflicts, score, why };
    }).sort((a, b) => (b.ok - a.ok) || (b.score - a.score));
  };
  /* สร้างงานล่วงหน้าตามตารางในสัญญา (contract.schedule = {days:[0-6], start, end, staffIds, locationId}) */
  V.generateVisits = (contractId, fromDate, toDate) => {
    const c = S().get('patient_contracts', contractId);
    if (!c || c.status !== 'active') fail('สัญญาไม่อยู่ในสถานะมีผล');
    const sc = c.schedule;
    if (!sc || !(sc.days || []).length || !F().isTime(sc.start) || !F().isTime(sc.end)) fail('สัญญานี้ยังไม่ได้กำหนดตารางบริการประจำ');
    if (!sc.locationId) fail('ตารางบริการยังไม่ได้ระบุสถานที่');
    if (toDate < fromDate) fail('ช่วงวันที่ไม่ถูกต้อง');
    if (F().daysBetween(fromDate, toDate) > 62) fail('สร้างได้ครั้งละไม่เกิน 62 วัน');
    let made = 0, unassigned = 0, skipped = 0;
    for (let d = fromDate; d <= toDate; d = F().addDays(d, 1)) {
      if (!sc.days.includes(F().weekdayOf(d))) continue;
      if (c.endDate && d > c.endDate) break;
      if (d < c.startDate) continue;
      if (S().first('homecare_visits', v => v.contractId === c.id && v.date === d && !['cancelled_client', 'cancelled_center'].includes(v.status))) { skipped++; continue; }
      const base = { patientId: c.patientId, contractId: c.id, locationId: sc.locationId, date: d, start: sc.start, end: sc.end, distanceKm: num(sc.distanceKm), requiredSkill: sc.requiredSkill || '' };
      const r = C().visitRange(base);
      const staffIds = (sc.staffIds || []).filter(id => { const s = S().get('staff', id); return s && s.status === 'active' && !C().staffConflicts(id, r).length; });
      if ((sc.staffIds || []).length && !staffIds.length) unassigned++;
      S().insert('homecare_visits', Object.assign(base, { branchId: c.branchId, staffIds, status: staffIds.length ? 'confirmed' : 'scheduled', checkInAt: '', checkOutAt: '', signoffName: '', note: 'สร้างจากตารางในสัญญา', expenses: 0 }), { audit: false, silent: true });
      made++;
    }
    S().audit('generate', 'homecare_visits', c.id, `สร้างงานจากสัญญา ${c.code}: ${made} งาน (ยังไม่มีพนักงาน ${unassigned}, มีอยู่แล้ว ${skipped})`);
    S().notify('homecare_visits');
    return { made, unassigned, skipped };
  };

  /* ---------- อาหาร ---------- */
  V.mealNeeds = (plan) => {
    const menu = S().get('menu_items', plan.menuId);
    if (!menu) return [];
    const n = num(plan.servings);
    return (menu.ingredients || []).map(g => {
      const it = S().get('inventory_items', g.itemId);
      const qty = Math.round(num(g.qty) * n * 1000) / 1000;
      return { item: it, itemId: g.itemId, qty, cost: qty * (it ? num(it.unitCost) : 0), balance: C().balance(g.itemId, plan.branchId) };
    });
  };
  V.prepareMeal = (planId) => {
    const pl = S().get('meal_plans', planId);
    if (!pl) fail('ไม่พบรายการ');
    if (pl.status === 'prepared') fail('รายการนี้เบิกวัตถุดิบไปแล้ว');
    if (!(num(pl.servings) > 0)) fail('จำนวนที่ต้องจัดเตรียมต้องมากกว่า 0');
    const needs = V.mealNeeds(pl);
    const short = needs.filter(n => n.qty > n.balance + 1e-9);
    if (short.length) fail('วัตถุดิบไม่พอ: ' + short.map(n => `${n.item ? n.item.name : '?'} ต้องใช้ ${n.qty} มี ${n.balance}`).join(', '));
    const menu = S().get('menu_items', pl.menuId);
    needs.forEach(n => V.consumeStock({ itemId: n.itemId, branchId: pl.branchId, qty: n.qty, type: 'use', note: `${F().labels.mealType[pl.meal]} ${F().date(pl.date)} — ${menu.name} ${pl.servings} ที่`, date: pl.date, refType: 'meal_plan', refId: pl.id }));
    return S().update('meal_plans', pl.id, { status: 'prepared', cost: F().round2(needs.reduce((s, n) => s + n.cost, 0)), preparedAt: new Date().toISOString(), preparedBy: me() },
      { summary: `เบิกวัตถุดิบ ${menu.name} ${pl.servings} ที่ (${brName(pl.branchId)})` });
  };
})(window.ECEMS);
