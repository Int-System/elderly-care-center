/* ECEMS — ชั้นข้อมูล (Data Access Layer)
 * ตอนนี้อ่าน/เขียน LocalStorage  —  ออกแบบให้เปลี่ยนไปเรียก Backend API ได้ภายหลัง
 * โดยโมดูลอื่นเรียกผ่าน E.store เท่านั้น ห้ามแตะ localStorage ตรง ๆ */
(function (E) {
  'use strict';
  const PREFIX = 'ecems_';
  const DATA_VERSION = 4;
  const COLLECTIONS = [
    'branches', 'buildings', 'floors', 'rooms', 'beds',
    'patients', 'admissions', 'packages', 'service_items', 'patient_contracts', 'contract_history', 'approvals',
    'staff', 'users', 'audit_log',
    // Phase 2
    'care_plans', 'care_records', 'vitals', 'medications', 'med_admins',
    'shifts', 'shift_swaps', 'care_assignments', 'service_locations', 'homecare_visits', 'staff_presence',
    'equipment', 'equipment_logs', 'inventory_items', 'stock_movements', 'menu_items', 'meal_plans', 'expenses',
    // Phase 3
    'suppliers', 'purchase_requests', 'purchase_orders', 'hospitals', 'branch_hospitals', 'emergencies',
    'quality_templates', 'quality_checks', 'complaints', 'documents',
    // Phase 4 — การเงิน (revenue = ใบแจ้งหนี้ พร้อมการรับชำระในแต่ละใบ)
    'revenue', 'deposits', 'payroll', 'budget',
    // งานพยาบาลต่อยอด
    'assessments', 'handovers', 'family_reports'
  ];
  const AUDIT_MAX = 3000;
  const QUOTA = 5 * 1024 * 1024;

  const DEFAULT_SETTINGS = {
    companyName: 'บ้านพรรณ์นลิน',
    companyAddress: '',
    companyPhone: '',
    companyTaxId: '',
    dateEra: 'ce',
    occupancyWarnPct: 90,
    contractEndWarnDays: 30,
    licenseWarnDays: 60,
    expiryWarnDays: 30,
    maintenanceWarnDays: 14,
    discountApprovalPct: 10,
    staffRatioDay: 6,
    staffRatioNight: 10,
    hqCanViewHealth: true,
    prorationPolicy: 'daily',
    homeLeavePolicy: 'full',
    shifts: { morning: '07:00-15:00', afternoon: '15:00-23:00', night: '23:00-07:00' },
    vitalLimits: { sysMin: 90, sysMax: 160, diaMin: 50, diaMax: 100, tempMin: 35.5, tempMax: 37.5, pulseMin: 50, pulseMax: 110, spo2Min: 94 },
    medGraceMin: 30,
    warrantyWarnDays: 30,
    hcTravelBufferMin: 30,
    hcUnassignedHours: 48,
    hcCheckinLateMin: 15,
    // Phase 7 — ผังศูนย์ 3D (นาที)
    f3dDurMed: 5, f3dDurVital: 5, f3dDurMeal: 20, f3dDurTurn: 5, f3dDurBath: 15, f3dDurRound: 3, f3dDurClean: 8,
    f3dRoundMin: 120, f3dPresenceMin: 15, f3dMeals: '07:30,11:30,14:30,17:00',
    priceAlertPct: 10,          // เตือนเมื่อราคาซื้อแพงกว่าครั้งก่อนเกิน %
    vatPct: 7,
    poTolerancePct: 5,          // PO จาก PR ที่อนุมัติแล้ว ยอดเกิน PR ได้ไม่เกิน % นี้ โดยไม่ต้องอนุมัติซ้ำ
    poLateDays: 0,              // เตือนเมื่อเลยวันที่คาดว่าจะได้รับสินค้า
    attachMaxKB: 400,
    // รอบประเมินซ้ำ (วัน)
    assessAdlDays: 90, assessBradenDays: 30, assessMorseDays: 30, assessMnaDays: 90, assessHighDays: 14,
    qualityPassPct: 80,
    // Phase 4 — การเงิน
    ssoRate: 5,                 // ประกันสังคม ฝั่งลูกจ้าง (%)
    ssoEmployerRate: 5,         // ประกันสังคม ฝั่งนายจ้าง (%) — ลงเป็นค่าใช้จ่าย
    ssoMaxWage: 17500,          // ฐานค่าจ้างสูงสุดที่ใช้คำนวณประกันสังคม (บาท/เดือน)
    otHoursPerShift: 8,         // เวรที่ทำเครื่องหมาย OT นับเป็นชั่วโมง OT กี่ชั่วโมง
    workHoursPerDay: 8,
    budgetWarnPct: 90,
    receivableWarnDays: 30,     // แจ้งเตือนหนี้ค้างชำระเกินกี่วันหลังครบกำหนด
    centralAllocation: 'revenue', // ปันส่วนค่าใช้จ่ายส่วนกลาง: none | revenue
    openingCash: 0,             // เงินสดยกมา ณ วันเริ่มใช้ระบบ
    paymentMethods: ['เงินโอน', 'เงินสด', 'บัตรเครดิต', 'เช็ค', 'QR พร้อมเพย์'],
    expenseCats: [
      { name: 'ค่าแรงพนักงาน', subs: [['เงินเดือน', 1], ['ค่าแรงรายวัน', 0], ['OT', 0], ['เบี้ยเลี้ยง', 0], ['ค่าตอบแทน Home Care', 0], ['โบนัส', 1], ['สวัสดิการ', 1], ['ประกันสังคม', 1]] },
      { name: 'ค่าอุปกรณ์', subs: [['ซื้ออุปกรณ์', 1], ['ซ่อมแซม', 1], ['บำรุงรักษา', 1]] },
      { name: 'ค่าอาหาร', subs: [['วัตถุดิบ', 0], ['อาหารประจำวัน', 0], ['อาหารเฉพาะโรค', 0], ['น้ำดื่ม', 0]] },
      { name: 'ค่ายาและเวชภัณฑ์', subs: [['ยาสามัญ', 0], ['ยาประจำตัว', 0], ['เวชภัณฑ์', 0], ['อุปกรณ์การแพทย์สิ้นเปลือง', 0]] },
      { name: 'ค่าทำความสะอาด', subs: [['น้ำยาทำความสะอาด', 0], ['อุปกรณ์ทำความสะอาด', 0], ['ค่าจ้างแม่บ้าน', 1], ['ค่าบริการภายนอก', 1]] },
      { name: 'ค่าอาคารและสาธารณูปโภค', subs: [['ค่าไฟฟ้า', 1], ['ค่าน้ำ', 1], ['ค่าอินเทอร์เน็ต', 1], ['ค่าเช่า', 1], ['ค่าซ่อมแซมอาคาร', 1]] },
      { name: 'ค่าใช้จ่ายอื่น ๆ', subs: [['ค่าน้ำมัน', 0], ['ค่าขนส่ง', 0], ['ค่าเดินทาง', 0], ['ค่าใช้จ่ายเบ็ดเตล็ด', 1]] }
    ],
    codeV: 4,                                     // รุ่นรูปแบบรหัส: 2 = ปี ค.ศ. 2 หลัก + เดือน เช่น CT-2601-0001 · 3 = สินค้าคงคลังใช้ ITM · 4 = แปลงเลขเอกสารเดิมด้วย
    prefixes: {
      branches: 'BR-{000}', buildings: 'BD-{000}', floors: 'FL-{000}', rooms: 'RM-{0000}', beds: 'BED-{0000}',
      patients: 'PT-{00000}', staff: 'EMP-{0000}', packages: 'PKG-{000}', service_items: 'SVC-{000}',
      patient_contracts: 'CT-{YY}{MM}-{0000}', admissions: 'ADM-{YY}{MM}-{0000}', approvals: 'APV-{YY}{MM}-{0000}',
      medications: 'RX-{00000}', service_locations: 'LOC-{0000}', homecare_visits: 'HV-{YY}{MM}-{0000}',
      equipment: 'EQ-{0000}', inventory_items: 'ITM-{0000}', menu_items: 'MENU-{000}', expenses: 'EXP-{YY}{MM}-{0000}',
      suppliers: 'VD-{000}', purchase_requests: 'PR-{YY}{MM}-{0000}', purchase_orders: 'PO-{YY}{MM}-{0000}', hospitals: 'HOS-{000}',
      emergencies: 'EM-{YY}{MM}-{0000}', quality_templates: 'QT-{00}', quality_checks: 'QC-{YY}{MM}-{0000}', complaints: 'CP-{YY}{MM}-{0000}',
      documents: 'DOC-{YY}{MM}-{0000}',
      revenue: 'INV-{YY}{MM}-{0000}', receipts: 'RC-{YY}{MM}-{0000}', deposits: 'DP-{YY}{MM}-{0000}', payroll: 'PAY-{YY}{MM}-{0000}'
    }
  };

  /* รูปแบบเดิม (ปี พ.ศ. นับใหม่ทุกปี) ที่อาจบันทึกค้างอยู่ในเครื่อง → ใช้รูปแบบใหม่แทน ส่วนรูปแบบที่ผู้ใช้ตั้งเองคงไว้ */
  const isOldPrefix = (v, def) => !!def && new RegExp('^' + def.split('-')[0] + '-\\{YYYY\\}-\\{0+\\}$').test(v);
  /* เดือนในเลขที่เอกสารมาจากวันที่ของเอกสาร (ไม่มีวันที่ = วันนี้) */
  const CODE_DATE = {
    patient_contracts: 'startDate', admissions: 'date', approvals: 'requestedAt', homecare_visits: 'date', expenses: 'date', purchase_requests: 'date', purchase_orders: 'orderDate',
    emergencies: 'at', quality_checks: 'date', complaints: 'date', documents: 'date', revenue: 'issueDate', deposits: 'date', payroll: 'payDate'
  };

  const cache = {};
  let settingsCache = null;
  const listeners = [];
  const tabId = Math.random().toString(36).slice(2);
  let channel = null;
  try { channel = new BroadcastChannel('ecems'); } catch (e) { channel = null; }

  const S = { COLLECTIONS, PREFIX, DATA_VERSION };
  const key = c => PREFIX + c;
  const clone = o => o == null ? o : JSON.parse(JSON.stringify(o));

  function load(c) {
    if (!cache[c]) {
      try { cache[c] = JSON.parse(localStorage.getItem(key(c)) || '[]'); }
      catch (e) { cache[c] = []; }
      if (!Array.isArray(cache[c])) cache[c] = [];
    }
    return cache[c];
  }
  function persist(c) {
    try { localStorage.setItem(key(c), JSON.stringify(cache[c])); }
    catch (e) {
      if (E.ui) E.ui.toast('บันทึกไม่สำเร็จ: พื้นที่จัดเก็บของ Browser เต็ม กรุณา Backup แล้วลบข้อมูลที่ไม่ใช้', 'error');
      throw e;
    }
  }
  function emit(c, remote) {
    listeners.forEach(fn => { try { fn(c, !!remote); } catch (e) { console.error(e); } });
    if (!remote && channel) { try { channel.postMessage({ c, from: tabId }); } catch (e) { /* ignore */ } }
  }
  function invalidate(c) {
    if (c === 'settings') settingsCache = null;
    else if (c === '*') { Object.keys(cache).forEach(k => delete cache[k]); settingsCache = null; }
    else delete cache[c];
  }
  if (channel) channel.onmessage = ev => {
    const m = ev.data || {};
    if (m.from === tabId) return;
    invalidate(m.c); emit(m.c, true);
  };
  window.addEventListener('storage', ev => {
    if (!ev.key || !ev.key.startsWith(PREFIX)) return;
    const c = ev.key.slice(PREFIX.length);
    invalidate(c === 'session' ? 'session' : c);
    emit(c, true);
  });

  S.uuid = () => {
    try { if (crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) { /* ignore */ }
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  };
  const actor = () => {
    const u = E.auth && E.auth.user && E.auth.user();
    return u ? { id: u.id, name: u.displayName } : { id: 'system', name: 'ระบบ' };
  };

  S.on = fn => listeners.push(fn);
  S.off = fn => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
  S.all = c => load(c);
  S.get = (c, id) => id ? (load(c).find(r => r.id === id) || null) : null;
  S.find = (c, pred) => load(c).filter(pred);
  S.first = (c, pred) => load(c).find(pred) || null;

  /* ---------- Audit log ---------- */
  function diff(before, after) {
    const out = {};
    const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
    keys.forEach(k => {
      if (['updatedAt', 'updatedBy', 'version', 'photo', 'image'].includes(k)) return;
      const a = JSON.stringify(before ? before[k] : undefined), b = JSON.stringify(after ? after[k] : undefined);
      if (a !== b) out[k] = [before ? before[k] : null, after ? after[k] : null];
    });
    return out;
  }
  S.audit = (action, collection, recordId, summary, changes) => {
    const log = load('audit_log');
    const a = actor();
    log.push({
      id: S.uuid(), at: new Date().toISOString(), userId: a.id, userName: a.name,
      action, collection, recordId: recordId || null, summary: summary || '', changes: changes || null
    });
    if (log.length > AUDIT_MAX) log.splice(0, log.length - AUDIT_MAX);
    persist('audit_log');
    emit('audit_log');
  };

  /* ---------- CRUD ---------- */
  S.insert = (c, rec, opts = {}) => {
    const list = load(c);
    const a = actor();
    const now = new Date().toISOString();
    const r = Object.assign({ id: S.uuid(), isActive: true }, rec, { createdAt: now, createdBy: a.name, updatedAt: now, updatedBy: a.name, version: 1 });
    if (!r.code && S.settings().prefixes[c]) r.code = S.nextCode(c, codeDate(c, r));
    list.push(r);
    persist(c);
    if (opts.audit !== false) S.audit('create', c, r.id, opts.summary || ('เพิ่ม ' + (r.code || r.name || r.id)), null);
    if (!opts.silent) emit(c);
    return r;
  };
  S.update = (c, id, patch, opts = {}) => {
    const list = load(c);
    const i = list.findIndex(r => r.id === id);
    if (i < 0) throw new Error('ไม่พบรายการ');
    const before = clone(list[i]);
    const a = actor();
    list[i] = Object.assign({}, list[i], patch, { updatedAt: new Date().toISOString(), updatedBy: a.name, version: (list[i].version || 1) + 1 });
    persist(c);
    const ch = diff(before, list[i]);
    if (opts.audit !== false && Object.keys(ch).length) S.audit(opts.action || 'update', c, id, opts.summary || ('แก้ไข ' + (list[i].code || list[i].name || id)), ch);
    if (!opts.silent) emit(c);
    return list[i];
  };
  S.remove = (c, id, opts = {}) => {
    const list = load(c);
    const i = list.findIndex(r => r.id === id);
    if (i < 0) return false;
    const before = list[i];
    list.splice(i, 1);
    persist(c);
    if (opts.audit !== false) S.audit('delete', c, id, opts.summary || ('ลบ ' + (before.code || before.name || id)), diff(before, null));
    if (!opts.silent) emit(c);
    return true;
  };
  S.replaceAll = (c, arr) => { cache[c] = arr; persist(c); };
  S.notify = c => emit(c);

  /* ---------- รหัสอัตโนมัติ ---------- */
  // codes: ระบุรายการรหัสที่มีอยู่เอง (เช่น เลขที่ใบเสร็จที่เก็บอยู่ภายในใบแจ้งหนี้)
  // {YYYY}/{YY} = ปี ค.ศ. · {MM} = เดือน — เลขลำดับนับแยกตามส่วนหน้า จึงเริ่ม 1 ใหม่เมื่อเดือนเปลี่ยน
  function codeParts(c, dateIso) {
    const pat = (S.settings().prefixes || {})[c];
    if (!pat) return null;
    const d = dateIso ? (E.fmt.parseISO(dateIso) || new Date()) : new Date();
    const y = String(d.getFullYear());
    const p = pat.replace('{YYYY}', y).replace('{YY}', y.slice(2)).replace('{MM}', String(d.getMonth() + 1).padStart(2, '0'));
    const m = p.match(/\{(0+)\}/);
    return m ? { head: p.slice(0, m.index), tail: p.slice(m.index + m[0].length), len: m[1].length } : { fixed: p };
  }
  function codeMax(k, codes) {
    let max = 0;
    codes.forEach(code => {
      code = code || '';
      if (code.startsWith(k.head) && code.endsWith(k.tail)) {
        const n = parseInt(code.slice(k.head.length, code.length - k.tail.length), 10);
        if (n > max) max = n;
      }
    });
    return max;
  }
  const codeOf = (k, n) => k.head + String(n).padStart(k.len, '0') + k.tail;
  function codeDate(c, r) {
    const v = String(r[CODE_DATE[c]] || '');
    if (v.length <= 10) return v;
    const d = new Date(v);                                  // วันเวลาแบบ UTC → วันที่ตามเวลาท้องถิ่น
    return isNaN(d) ? v : E.fmt.toISO(d);
  }
  S.nextCode = (c, dateIso, codes) => {
    const k = codeParts(c, dateIso);
    if (!k) return '';
    return k.fixed || codeOf(k, codeMax(k, codes || load(c).map(r => r.code)) + 1);
  };
  // ให้เลขหลายรายการพร้อมกันโดยเรียงตามวันที่ (ใช้ตอนสร้างข้อมูลตัวอย่าง) — นับต่อจากเลขที่มีอยู่ใน codes
  S.numberByDate = (c, list, codes, set) => {
    const ctr = {}, put = set || ((r, code) => { r.code = code; });
    list.map((r, i) => ({ r, i, d: codeDate(c, r) || String(r.date || '') })).sort((a, b) => a.d.localeCompare(b.d) || a.i - b.i).forEach(({ r, d }) => {
      const k = codeParts(c, d);
      if (ctr[k.head] === undefined) ctr[k.head] = codeMax(k, codes || []);
      put(r, codeOf(k, ++ctr[k.head]));
    });
  };

  /* ---------- ความสัมพันธ์ (ป้องกันการลบข้อมูลที่ถูกอ้างอิง) ---------- */
  const REFS = [
    ['buildings', 'branchId', 'branches', 'อาคาร'], ['floors', 'buildingId', 'buildings', 'ชั้น'],
    ['rooms', 'floorId', 'floors', 'ห้อง'], ['beds', 'roomId', 'rooms', 'เตียง'], ['beds', 'branchId', 'branches', 'เตียง'],
    ['patients', 'branchId', 'branches', 'ผู้สูงอายุ'], ['patients', 'bedId', 'beds', 'ผู้สูงอายุที่ใช้เตียง'],
    ['beds', 'patientId', 'patients', 'เตียง'], ['admissions', 'patientId', 'patients', 'ประวัติการเข้าพัก'],
    ['admissions', 'bedId', 'beds', 'ประวัติการเข้าพัก'], ['admissions', 'toBedId', 'beds', 'ประวัติการเข้าพัก'],
    ['patient_contracts', 'patientId', 'patients', 'สัญญาบริการ'], ['patient_contracts', 'packageId', 'packages', 'สัญญาบริการ'],
    ['patient_contracts', 'branchId', 'branches', 'สัญญาบริการ'], ['staff', 'branchId', 'branches', 'พนักงาน'],
    ['users', 'staffId', 'staff', 'บัญชีผู้ใช้'], ['users', 'branchId', 'branches', 'บัญชีผู้ใช้'],
    ['branches', 'managerStaffId', 'staff', 'สาขา (ผู้จัดการ)'],
    ['care_plans', 'patientId', 'patients', 'แผนการดูแล'], ['care_records', 'patientId', 'patients', 'บันทึกการดูแล'],
    ['vitals', 'patientId', 'patients', 'สัญญาณชีพ'], ['medications', 'patientId', 'patients', 'คำสั่งใช้ยา'],
    ['med_admins', 'orderId', 'medications', 'ประวัติการให้ยา'], ['medications', 'drugItemId', 'inventory_items', 'คำสั่งใช้ยา'],
    ['shifts', 'staffId', 'staff', 'ตารางเวร'], ['staff_presence', 'staffId', 'staff', 'การยืนยันตำแหน่งในผัง 3D'], ['staff_presence', 'bedId', 'beds', 'การยืนยันตำแหน่งในผัง 3D'], ['care_assignments', 'staffId', 'staff', 'การมอบหมายผู้ดูแล'],
    ['service_locations', 'patientId', 'patients', 'สถานที่รับบริการ'], ['homecare_visits', 'patientId', 'patients', 'งาน Home Care'],
    ['homecare_visits', 'locationId', 'service_locations', 'งาน Home Care'], ['homecare_visits', 'contractId', 'patient_contracts', 'งาน Home Care'],
    ['equipment', 'branchId', 'branches', 'อุปกรณ์'], ['equipment_logs', 'equipmentId', 'equipment', 'ประวัติอุปกรณ์'],
    ['stock_movements', 'itemId', 'inventory_items', 'รายการเคลื่อนไหวสินค้า'], ['stock_movements', 'branchId', 'branches', 'รายการเคลื่อนไหวสินค้า'],
    ['meal_plans', 'menuId', 'menu_items', 'ตารางอาหาร'], ['meal_plans', 'branchId', 'branches', 'ตารางอาหาร'],
    ['expenses', 'branchId', 'branches', 'ค่าใช้จ่าย'],
    ['inventory_items', 'supplierId', 'suppliers', 'สินค้า (ผู้จำหน่ายหลัก)'], ['purchase_requests', 'supplierId', 'suppliers', 'ใบขอซื้อ'],
    ['purchase_orders', 'supplierId', 'suppliers', 'ใบสั่งซื้อ'], ['purchase_requests', 'branchId', 'branches', 'ใบขอซื้อ'],
    ['purchase_orders', 'branchId', 'branches', 'ใบสั่งซื้อ'], ['expenses', 'supplierId', 'suppliers', 'ค่าใช้จ่าย'],
    ['branch_hospitals', 'hospitalId', 'hospitals', 'เครือข่ายโรงพยาบาลของสาขา'], ['branch_hospitals', 'branchId', 'branches', 'เครือข่ายโรงพยาบาล'],
    ['emergencies', 'hospitalId', 'hospitals', 'เหตุฉุกเฉิน'], ['emergencies', 'patientId', 'patients', 'เหตุฉุกเฉิน'],
    ['emergencies', 'branchId', 'branches', 'เหตุฉุกเฉิน'], ['service_locations', 'hospitalId', 'hospitals', 'สถานที่รับบริการ Home Care'],
    ['quality_checks', 'templateId', 'quality_templates', 'ผลการตรวจคุณภาพ'], ['quality_checks', 'branchId', 'branches', 'ผลการตรวจคุณภาพ'],
    ['complaints', 'branchId', 'branches', 'ข้อร้องเรียน/ปัญหา'], ['complaints', 'patientId', 'patients', 'ข้อร้องเรียน/ปัญหา'],
    ['documents', 'branchId', 'branches', 'เอกสาร'],
    ['revenue', 'patientId', 'patients', 'ใบแจ้งหนี้'], ['revenue', 'branchId', 'branches', 'ใบแจ้งหนี้'], ['revenue', 'contractId', 'patient_contracts', 'ใบแจ้งหนี้'],
    ['deposits', 'patientId', 'patients', 'เงินมัดจำ'], ['payroll', 'branchId', 'branches', 'งวดเงินเดือน'], ['budget', 'branchId', 'branches', 'งบประมาณ'],
    ['assessments', 'patientId', 'patients', 'ผลประเมิน'], ['family_reports', 'patientId', 'patients', 'รายงานให้ญาติ'], ['handovers', 'branchId', 'branches', 'ใบส่งเวร']
  ];
  // อ้างอิงแบบรายการ (array)
  const ARRAY_REFS = [
    ['homecare_visits', 'staffIds', 'staff', 'งาน Home Care'], ['care_assignments', 'patientIds', 'patients', 'การมอบหมายผู้ดูแล']
  ];
  S.references = (c, id) => {
    const out = {};
    REFS.filter(r => r[2] === c).forEach(([from, field, , label]) => {
      const n = load(from).filter(x => x[field] === id).length;
      if (n) out[label] = (out[label] || 0) + n;
    });
    ARRAY_REFS.filter(r => r[2] === c).forEach(([from, field, , label]) => {
      const n = load(from).filter(x => Array.isArray(x[field]) && x[field].includes(id)).length;
      if (n) out[label] = (out[label] || 0) + n;
    });
    if (c === 'inventory_items') {
      const k = load('purchase_requests').filter(x => (x.lines || []).some(l => l.itemId === id)).length + load('purchase_orders').filter(x => (x.lines || []).some(l => l.itemId === id)).length;
      if (k) out['ใบขอซื้อ/ใบสั่งซื้อ'] = k;
      const n = load('menu_items').filter(x => (x.ingredients || []).some(g => g.itemId === id)).length;
      if (n) out['สูตรอาหาร'] = n;
    }
    if (c === 'service_items') {
      const n = load('patient_contracts').filter(x => (x.addons || []).some(a => a.serviceItemId === id)).length;
      if (n) out['สัญญา (บริการเสริม)'] = n;
    }
    return Object.entries(out).map(([k, v]) => `${k} ${v} รายการ`);
  };

  /* ---------- Settings ---------- */
  S.settings = () => {
    if (!settingsCache) {
      let s = {};
      try { s = JSON.parse(localStorage.getItem(key('settings')) || '{}') || {}; } catch (e) { s = {}; }
      settingsCache = Object.assign({}, clone(DEFAULT_SETTINGS), s);
      const px = Object.assign({}, s.prefixes || {});
      if (!s.codeV) Object.keys(px).forEach(k => { if (isOldPrefix(px[k], DEFAULT_SETTINGS.prefixes[k])) px[k] = DEFAULT_SETTINGS.prefixes[k]; });
      if ((s.codeV || 0) < 3 && /^INV-\{0+\}$/.test(px.inventory_items || '')) px.inventory_items = DEFAULT_SETTINGS.prefixes.inventory_items;
      settingsCache.codeV = DEFAULT_SETTINGS.codeV;
      settingsCache.prefixes = Object.assign({}, DEFAULT_SETTINGS.prefixes, px);
      settingsCache.shifts = Object.assign({}, DEFAULT_SETTINGS.shifts, s.shifts || {});
      settingsCache.vitalLimits = Object.assign({}, DEFAULT_SETTINGS.vitalLimits, s.vitalLimits || {});
    }
    return settingsCache;
  };
  S.saveSettings = (patch, opts = {}) => {
    const before = clone(S.settings());
    const next = Object.assign({}, before, patch);
    localStorage.setItem(key('settings'), JSON.stringify(next));
    settingsCache = null;
    if (opts.audit !== false) S.audit('update', 'settings', null, 'แก้ไขการตั้งค่าระบบ', diff(before, next));
    emit('settings');
  };
  /* ข้อมูลเดิม/ไฟล์ Backup เก่า: แปลงรหัสครั้งเดียว (รายการต่าง ๆ อ้างกันด้วย id จึงไม่กระทบความเชื่อมโยง)
     1) สินค้า INV-0001 → ITM-0001   2) เลขเอกสารปี พ.ศ. CT-2569-0001 → CT-2601-0001 เรียงตามวันที่ของเอกสาร และแก้เลขที่อ้างในข้อความ
     ชุดที่ผู้ใช้ตั้งรูปแบบเองจะไม่ถูกแปลง · Audit Log คงข้อความเดิมไว้เป็นประวัติ */
  S.upgradeCodes = () => {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(key('settings')) || 'null'); } catch (e) { raw = null; }
    if (!raw || (raw.codeV || 0) >= DEFAULT_SETTINGS.codeV) return null;
    const P = S.settings().prefixes, D = DEFAULT_SETTINGS.prefixes, out = { items: 0, docs: 0 };
    const items = load('inventory_items'), used = new Set(items.map(i => i.code));
    if (P.inventory_items === D.inventory_items) items.forEach(i => {
      const m = /^INV-(\d+)$/.exec(i.code || '');
      if (m && !used.has('ITM-' + m[1])) { i.code = 'ITM-' + m[1]; out.items++; }
    });
    if (out.items) persist('inventory_items');

    const map = {}, renumber = (c, list, get, set) => {
      if (P[c] !== D[c]) return;
      const old = new RegExp('^' + D[c].split('-')[0] + '-25[6-9]\\d-\\d+$');      // ปี พ.ศ. 2560–2599 เท่านั้น — เลขใหม่ของปี 2025 คือ 2501–2512 จึงไม่ปนกัน
      S.numberByDate(c, list.filter(r => old.test(get(r) || '')), list.map(get), (r, code) => { map[get(r)] = code; set(r, code); });
    };
    Object.keys(CODE_DATE).forEach(c => renumber(c, load(c), r => r.code, (r, code) => { r.code = code; }));
    renumber('receipts', load('revenue').flatMap(i => i.payments || []), p => p.no, (p, code) => { p.no = code; });
    out.docs = Object.keys(map).length;
    if (out.docs) COLLECTIONS.filter(c => c !== 'audit_log').forEach(c => {
      const list = load(c), txt = JSON.stringify(list), next = txt.replace(/\b[A-Z]{2,4}-25[6-9]\d-\d{3,}\b/g, x => map[x] || x);
      if (next !== txt) cache[c] = JSON.parse(next);
      if (next !== txt || CODE_DATE[c]) persist(c);
    });
    localStorage.setItem(key('settings'), JSON.stringify(S.settings()));
    if (out.items) S.audit('update', 'inventory_items', null, `เปลี่ยนรหัสสินค้า INV- เป็น ITM- ${out.items} รายการ (ไม่ให้ซ้ำกับใบแจ้งหนี้)`);
    if (out.docs) S.audit('update', 'system', null, `เปลี่ยนเลขที่เอกสารปี พ.ศ. เป็นรูปแบบปี ค.ศ. + เดือน ${out.docs} รายการ`);
    return out.items || out.docs ? out : null;
  };
  /* ---------- ชื่อศูนย์และสาขา ----------
   * ที่อยู่มาจากข้อมูลที่ผู้ใช้ให้มา · เขต โทรศัพท์ และพิกัดที่ยังไม่ยืนยันเว้นว่างไว้ ไม่ใส่ค่าสมมติในชื่อศูนย์จริง */
  S.BRANCH_INFO = [
    { name: 'บ้านพรรณ์นลิน สาขามณฑล 7', address: '22/8 ม.6 หมู่บ้านมณฑล 7 ซอย 1 ถนนคลองทวีวัฒนา', postcode: '10160', subdistrict: '', district: '', province: 'กรุงเทพมหานคร', phone: '', email: '', lat: null, lng: null },
    { name: 'บ้านพรรณ์นลิน สาขามณฑล 3', address: '17/16 หมู่บ้านมณฑล 3', postcode: '10160', subdistrict: 'หนองค้างพลู', district: 'หนองแขม', province: 'กรุงเทพมหานคร', phone: '', email: '', lat: null, lng: null },
    { name: 'บ้านพรรณ์นลิน สาขาอรุณสุนทรี', address: 'รอยืนยันที่ตั้ง (โซนพุทธมณฑล/บางแค)', postcode: '', subdistrict: '', district: '', province: 'กรุงเทพมหานคร', phone: '', email: '', lat: null, lng: null }
  ];
  const OLD_COMPANY = { companyName: 'สุขใจแคร์ กรุ๊ป (สำนักงานใหญ่)', companyAddress: '99/9 ถนนตัวอย่าง แขวงตัวอย่าง เขตตัวอย่าง กรุงเทพมหานคร 10000', companyPhone: '020000000' };
  const OLD_BRANCH = [
    { name: 'สุขใจแคร์ สาขา A นนทบุรี', address: '100/5 หมู่ 2 ถนนสุขใจ', subdistrict: 'บางกระสอ', district: 'เมืองนนทบุรี', province: 'นนทบุรี', phone: '025550100', email: 'brancha@sukjaicare.example', lat: 13.8621, lng: 100.5144 },
    { name: 'สุขใจแคร์ สาขา B บางนา', address: '123/6 หมู่ 3 ถนนสุขใจ', subdistrict: 'บางนาเหนือ', district: 'บางนา', province: 'กรุงเทพมหานคร', phone: '025550211', email: 'branchb@sukjaicare.example', lat: 13.6683, lng: 100.6045 },
    { name: 'สุขใจแคร์ สาขา C เชียงใหม่', address: '146/7 หมู่ 4 ถนนสุขใจ', subdistrict: 'ช้างเผือก', district: 'เมืองเชียงใหม่', province: 'เชียงใหม่', phone: '025550322', email: 'branchc@sukjaicare.example', lat: 18.8053, lng: 98.9852 }
  ];
  const OLD_HOSPITAL = {
    'โรงพยาบาลรัฐตัวอย่างนนทบุรี': 'โรงพยาบาลรัฐตัวอย่าง 1', 'โรงพยาบาลเอกชนสมมติ แคราย': 'โรงพยาบาลเอกชนสมมติ 1', 'คลินิกเวชกรรมตัวอย่าง บางกระสอ': 'คลินิกเวชกรรมตัวอย่าง',
    'โรงพยาบาลเอกชนสมมติ บางนา': 'โรงพยาบาลเอกชนสมมติ 2', 'โรงพยาบาลรัฐตัวอย่าง สมุทรปราการ': 'โรงพยาบาลรัฐตัวอย่าง 2',
    'โรงพยาบาลมหาวิทยาลัยสมมติ เชียงใหม่': 'โรงพยาบาลมหาวิทยาลัยสมมติ', 'โรงพยาบาลเอกชนตัวอย่าง ช้างเผือก': 'โรงพยาบาลเอกชนสมมติ 3', 'ศูนย์บริการสาธารณสุขตัวอย่าง ช้างเผือก': 'ศูนย์บริการสาธารณสุขตัวอย่าง'
  };
  /* ข้อมูลเดิมในเครื่องที่ยังใช้ชื่อสมมติ → เปลี่ยนเฉพาะช่องที่ยังเป็นค่าเริ่มต้นเดิม ช่องที่ผู้ใช้แก้เองไม่แตะ */
  S.upgradeNames = () => {
    const set = S.settings(), ck = Object.keys(OLD_COMPANY).filter(k => set[k] === OLD_COMPANY[k]);
    const hit = OLD_BRANCH.map((o, i) => [load('branches').find(b => b.name === o.name), o, S.BRANCH_INFO[i]]).filter(x => x[0]);
    if (!ck.length && !hit.length) return null;
    if (ck.length) { ck.forEach(k => { set[k] = DEFAULT_SETTINGS[k]; }); localStorage.setItem(key('settings'), JSON.stringify(set)); }
    if (hit.length) {
      hit.forEach(([b, o, n]) => { if (b.address === o.address && !b.postcode) b.postcode = n.postcode; Object.keys(o).forEach(k => { if (b[k] === o[k]) b[k] = n[k]; }); });
      persist('branches');
      const map = Object.assign({}, OLD_HOSPITAL); hit.forEach(([, o, n]) => { map[o.name] = n.name; });
      COLLECTIONS.filter(c => c !== 'audit_log').forEach(c => {
        const txt = JSON.stringify(load(c)); let next = txt;
        Object.keys(map).forEach(k => { next = next.split(k).join(map[k]); });
        if (next !== txt) { cache[c] = JSON.parse(next); persist(c); }
      });
    }
    S.audit('update', 'system', null, `เปลี่ยนชื่อศูนย์ตัวอย่างเป็นบ้านพรรณ์นลิน (${hit.length} สาขา)`);
    return { branches: hit.length, company: ck.length };
  };
  S.DEFAULT_SETTINGS = DEFAULT_SETTINGS;
  S.hasData = () => localStorage.getItem(key('settings')) !== null && localStorage.getItem(key('branches')) !== null;

  /* ---------- การแสดงผลของเครื่องนี้ (ธีม ขนาดตัวอักษร รายงานที่ปักหมุด) — ไม่ใช่ข้อมูลธุรกิจ จึงไม่ลง Audit และไม่อยู่ใน Backup ---------- */
  S.pref = (k, v) => {
    let p = {};
    try { p = JSON.parse(localStorage.getItem(key('ui')) || '{}') || {}; } catch (e) { p = {}; }
    if (v === undefined) return p[k];
    p[k] = v;
    try { localStorage.setItem(key('ui'), JSON.stringify(p)); } catch (e) { /* พื้นที่เต็ม — ใช้ค่าเดิมต่อ */ }
    return v;
  };

  /* ---------- Session (ผู้ใช้ปัจจุบัน) ---------- */
  S.session = () => { try { return JSON.parse(localStorage.getItem(key('session')) || 'null'); } catch (e) { return null; } };
  S.setSession = s => { if (s) localStorage.setItem(key('session'), JSON.stringify(s)); else localStorage.removeItem(key('session')); };

  /* ---------- Backup / Restore / Reset ---------- */
  S.exportAll = () => {
    const data = {};
    COLLECTIONS.forEach(c => { data[c] = load(c); });
    return { app: 'ECEMS', dataVersion: DATA_VERSION, exportedAt: new Date().toISOString(), settings: S.settings(), data };
  };
  S.validateBackup = obj => {
    const errs = [];
    if (!obj || typeof obj !== 'object') return ['ไฟล์ไม่ใช่ JSON ที่ถูกต้อง'];
    if (obj.app !== 'ECEMS') errs.push('ไฟล์นี้ไม่ใช่ไฟล์ Backup ของ ECEMS');
    if (typeof obj.dataVersion !== 'number' || obj.dataVersion > DATA_VERSION) errs.push('เวอร์ชันข้อมูลไม่รองรับ');
    if (!obj.data || typeof obj.data !== 'object') errs.push('ไม่พบส่วนข้อมูล (data)');
    else {
      ['branches', 'users'].forEach(c => { if (!Array.isArray(obj.data[c]) || !obj.data[c].length) errs.push(`ไม่พบข้อมูลที่จำเป็น: ${c}`); });
      Object.entries(obj.data).forEach(([c, arr]) => {
        if (!COLLECTIONS.includes(c)) return;
        if (!Array.isArray(arr)) errs.push(`${c} ต้องเป็นรายการ (array)`);
        else if (arr.some(r => !r || typeof r !== 'object' || !r.id)) errs.push(`${c} มีรายการที่ไม่มี id`);
        else {
          const ids = new Set(arr.map(r => r.id));
          if (ids.size !== arr.length) errs.push(`${c} มี id ซ้ำ`);
        }
      });
    }
    return errs;
  };
  S.backupSummary = obj => COLLECTIONS.filter(c => obj.data && Array.isArray(obj.data[c])).map(c => ({ c, n: obj.data[c].length }));
  S.restore = obj => {
    const errs = S.validateBackup(obj);
    if (errs.length) throw new Error(errs.join('\n'));
    S.clearAll(true);
    COLLECTIONS.forEach(c => { cache[c] = Array.isArray(obj.data[c]) ? obj.data[c] : []; persist(c); });
    localStorage.setItem(key('settings'), JSON.stringify(obj.settings || DEFAULT_SETTINGS));
    settingsCache = null;
    S.upgradeCodes(); S.upgradeNames();
    S.audit('restore', 'system', null, 'กู้คืนข้อมูลจากไฟล์ Backup (' + (obj.exportedAt || '') + ')');
    emit('*');
  };
  S.clearAll = keepSession => {
    Object.keys(localStorage).filter(k => k.startsWith(PREFIX) && k !== PREFIX + '_quota' && !(keepSession && k === key('session'))).forEach(k => localStorage.removeItem(k));
    invalidate('*');
  };

  /* ขนาดพื้นที่จริงของ Browser นี้ — วัดครั้งเดียวด้วยการลองเขียนข้อมูลทดสอบ (ภาษาไทย) แล้วลบทิ้ง
   * Browser แต่ละตัวให้พื้นที่ไม่เท่ากัน (ประมาณ 2.5–5 ล้านตัวอักษร) · ถ้าวัดไม่ได้ใช้ค่าปลอดภัย 5 MB (UTF-16) */
  const QUOTA_KEY = PREFIX + '_quota';
  const usedChars = () => Object.keys(localStorage).reduce((n, k) => n + k.length + (localStorage.getItem(k) || '').length, 0);
  S.probeQuota = () => {
    const probeKey = PREFIX + '_probe';
    let lo = 0, hi = 12e6;
    try {
      while (hi - lo > 64e3) {
        const mid = Math.floor((lo + hi) / 2);
        try { localStorage.setItem(probeKey, 'ก'.repeat(mid)); lo = mid; } catch (e) { hi = mid; }
        localStorage.removeItem(probeKey);
      }
    } catch (e) { return null; }
    const chars = usedChars() + lo;
    try { localStorage.setItem(QUOTA_KEY, JSON.stringify({ chars, at: new Date().toISOString() })); } catch (e) { /* ignore */ }
    return chars;
  };
  S.quotaChars = () => {
    try { const q = JSON.parse(localStorage.getItem(QUOTA_KEY) || 'null'); if (q && q.chars > 0) return q.chars; } catch (e) { /* ignore */ }
    return null;
  };
  S.usage = () => {
    const chars = usedChars(), q = S.quotaChars();
    const quota = q ? q * 2 : QUOTA;
    return { bytes: chars * 2, quota, pct: chars * 2 / quota * 100, measured: !!q };
  };

  E.store = S;
})(window.ECEMS);
