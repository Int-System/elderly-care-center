/* ECEMS — ข้อมูลตัวอย่าง Phase 2 (ต่อจากข้อมูล Phase 1 โดยอ่านจาก store แล้วสร้างข้อมูลที่เชื่อมโยงกัน)
 * ข้อมูลสมมติทั้งหมด · ใช้ตัวสุ่มแบบกำหนด seed เพื่อให้ได้ชุดเดิมทุกครั้ง */
(function (E) {
  'use strict';
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const phase1 = E.seed.run;

  E.seed.run = () => {
    phase1();
    phase2();
    E.store.notify('*');
  };

  /* อัปเกรดข้อมูลเดิมจาก Phase 1: ยังไม่มีข้อมูลของโมดูล Phase 2 → สร้างข้อมูลตัวอย่างเฉพาะส่วนใหม่ */
  E.seed.needsPhase2 = () => E.store.hasData() && localStorage.getItem(E.store.PREFIX + 'inventory_items') === null;
  E.seed.phase2 = () => { phase2(); E.store.notify('*'); };

  function phase2() {
    const S = E.store, F = E.fmt, C = E.calc;
    const R = rng(20262);
    const pick = a => a[Math.floor(R() * a.length)];
    const int = (a, b) => a + Math.floor(R() * (b - a + 1));
    const today = F.today(), nowD = new Date(), nowMin = nowD.getHours() * 60 + nowD.getMinutes();
    const daysAgo = n => F.addDays(today, -n);
    const nowIso = nowD.toISOString();
    let seq = 0;
    const id = p => p + '-' + (++seq).toString(36) + '-' + Math.floor(R() * 1e8).toString(36);
    const meta = { createdAt: nowIso, createdBy: 'ระบบ (ข้อมูลตัวอย่าง)' };
    const base = o => Object.assign({ isActive: true, createdAt: nowIso, createdBy: meta.createdBy, updatedAt: nowIso, updatedBy: meta.createdBy, version: 1 }, o);
    const yr = nowD.getFullYear();
    const iso = (date, hhmm) => F.localISO(C.at(date, hhmm));
    const pn = p => F.personName(p);

    const branches = S.all('branches'), staff = S.all('staff'), patients = S.all('patients'), contracts = S.all('patient_contracts'), packages = S.all('packages');
    const residents = patients.filter(p => C.isResident(p));
    const byBranch = (arr, b) => arr.filter(x => x.branchId === b.id);

    /* ---------- สินค้าคงคลัง ---------- */
    const itemDefs = [
      // [code, name, category, unit, unitCost, minQty(per branch), supplier]
      ['ITM-0001', 'Amlodipine 5 mg', 'ยา', 'tablet', 1.5, 120, 'บจก.เภสัชภัณฑ์สมมติ'],
      ['ITM-0002', 'Metformin 500 mg', 'ยา', 'tablet', 1.2, 150, 'บจก.เภสัชภัณฑ์สมมติ'],
      ['ITM-0003', 'Simvastatin 20 mg', 'ยา', 'tablet', 2, 100, 'บจก.เภสัชภัณฑ์สมมติ'],
      ['ITM-0004', 'Aspirin 81 mg', 'ยา', 'tablet', 0.8, 100, 'บจก.เภสัชภัณฑ์สมมติ'],
      ['ITM-0005', 'Omeprazole 20 mg', 'ยา', 'capsule', 2.5, 100, 'บจก.เภสัชภัณฑ์สมมติ'],
      ['ITM-0006', 'Levodopa/Carbidopa', 'ยา', 'tablet', 6, 60, 'บจก.เภสัชภัณฑ์สมมติ'],
      ['ITM-0007', 'Donepezil 5 mg', 'ยา', 'tablet', 9, 60, 'บจก.เภสัชภัณฑ์สมมติ'],
      ['ITM-0008', 'Losartan 50 mg', 'ยา', 'tablet', 2.2, 120, 'บจก.เภสัชภัณฑ์สมมติ'],
      ['ITM-0009', 'Paracetamol 500 mg', 'ยา', 'tablet', 0.5, 200, 'บจก.เภสัชภัณฑ์สมมติ'],
      ['ITM-0010', 'ผ้าอ้อมผู้ใหญ่ ไซซ์ L', 'เวชภัณฑ์', 'piece', 14, 200, 'หจก.เวชภัณฑ์ตัวอย่าง'],
      ['ITM-0011', 'ถุงมือยางทางการแพทย์', 'เวชภัณฑ์', 'box', 120, 10, 'หจก.เวชภัณฑ์ตัวอย่าง'],
      ['ITM-0012', 'แอลกอฮอล์ 70%', 'เวชภัณฑ์', 'bottle', 45, 10, 'หจก.เวชภัณฑ์ตัวอย่าง'],
      ['ITM-0013', 'ผ้าก๊อซปลอดเชื้อ', 'เวชภัณฑ์', 'pack', 25, 30, 'หจก.เวชภัณฑ์ตัวอย่าง'],
      ['ITM-0014', 'สายให้อาหารทางจมูก', 'เวชภัณฑ์', 'piece', 85, 8, 'หจก.เวชภัณฑ์ตัวอย่าง'],
      ['ITM-0015', 'อาหารทางการแพทย์ (ผง)', 'เวชภัณฑ์', 'can', 520, 6, 'หจก.เวชภัณฑ์ตัวอย่าง'],
      ['ITM-0016', 'ข้าวหอมมะลิ', 'อาหารและวัตถุดิบ', 'kg', 38, 30, 'ร้านค้าส่งอาหารสมมติ'],
      ['ITM-0017', 'ไข่ไก่', 'อาหารและวัตถุดิบ', 'egg', 4, 90, 'ร้านค้าส่งอาหารสมมติ'],
      ['ITM-0018', 'อกไก่', 'อาหารและวัตถุดิบ', 'kg', 95, 8, 'ร้านค้าส่งอาหารสมมติ'],
      ['ITM-0019', 'เนื้อปลานิล', 'อาหารและวัตถุดิบ', 'kg', 110, 6, 'ร้านค้าส่งอาหารสมมติ'],
      ['ITM-0020', 'หมูสับ', 'อาหารและวัตถุดิบ', 'kg', 140, 6, 'ร้านค้าส่งอาหารสมมติ'],
      ['ITM-0021', 'ผักรวม', 'อาหารและวัตถุดิบ', 'kg', 45, 10, 'ร้านค้าส่งอาหารสมมติ'],
      ['ITM-0022', 'เต้าหู้ไข่', 'อาหารและวัตถุดิบ', 'piece', 12, 20, 'ร้านค้าส่งอาหารสมมติ'],
      ['ITM-0023', 'ฟักทอง', 'อาหารและวัตถุดิบ', 'kg', 30, 6, 'ร้านค้าส่งอาหารสมมติ'],
      ['ITM-0024', 'กล้วยน้ำว้า', 'อาหารและวัตถุดิบ', 'fruit', 3, 60, 'ร้านค้าส่งอาหารสมมติ'],
      ['ITM-0025', 'นมจืดพร่องมันเนย', 'อาหารและวัตถุดิบ', 'box', 12, 60, 'ร้านค้าส่งอาหารสมมติ'],
      ['ITM-0026', 'น้ำมันรำข้าว', 'อาหารและวัตถุดิบ', 'l', 65, 5, 'ร้านค้าส่งอาหารสมมติ'],
      ['ITM-0027', 'น้ำยาถูพื้นฆ่าเชื้อ', 'อุปกรณ์ทำความสะอาด', 'bottle', 89, 6, 'บจก.ทำความสะอาดตัวอย่าง'],
      ['ITM-0028', 'ถุงขยะสีดำ', 'อุปกรณ์ทำความสะอาด', 'pack', 55, 10, 'บจก.ทำความสะอาดตัวอย่าง'],
      ['ITM-0029', 'สบู่เหลวอาบน้ำ', 'ของใช้ประจำวัน', 'bottle', 95, 8, 'บจก.ทำความสะอาดตัวอย่าง'],
      ['ITM-0030', 'กระดาษทิชชูม้วน', 'ของใช้ประจำวัน', 'roll', 8, 48, 'บจก.ทำความสะอาดตัวอย่าง'],
      ['ITM-0031', 'กระดาษ A4', 'วัสดุสำนักงาน', 'ream', 115, 5, 'ร้านเครื่องเขียนสมมติ']
    ];
    const items = itemDefs.map(([code, name, category, unit, unitCost, minQty, supplierName]) => base({ id: id('inv'), code, name, category, unit, unitCost, minQty, supplierName, supplierId: '', storage: category === 'ยา' ? 'ตู้ยา' : category === 'อาหารและวัตถุดิบ' ? 'ห้องครัว' : 'ห้องเก็บของ', status: 'active', note: '' }));
    const itemByName = n => items.find(i => i.name === n);
    const moves = [];
    const outTotals = {}; // itemId|branchId -> total out qty
    const addOut = (type, item, br, qty, date, note, refType, refId) => {
      if (!(qty > 0)) return;
      moves.push({ id: id('mv'), type, itemId: item.id, branchId: br, qty: -Math.round(qty * 1000) / 1000, lot: 'L' + yr + '-' + item.code.slice(-2), expiryDate: '', unitCost: item.unitCost, note, date, refType: refType || '', refId: refId || '' });
      const k = item.id + '|' + br; outTotals[k] = (outTotals[k] || 0) + qty;
    };

    /* ---------- ยา: คำสั่งใช้ยาจากยาประจำของผู้เข้าพัก ---------- */
    const nurseOf = br => staff.filter(s => s.branchId === br && s.position === 'พยาบาล' && s.status === 'active');
    const medications = [], medAdmins = [];
    let rxN = 0;
    const timesFor = name => /Metformin|Levodopa/.test(name) ? ['08:00', '18:00'] : /Simvastatin|Donepezil/.test(name) ? ['20:00'] : /Omeprazole/.test(name) ? ['07:00'] : ['08:00'];
    patients.filter(p => C.isResident(p) || p.status === 'discharged').forEach(p => {
      const names = String(p.regularMeds || '').split(',').map(x => x.trim()).filter(Boolean);
      names.forEach(n => {
        const it = itemByName(n);
        const nurse = pick(nurseOf(p.branchId)) || {};
        const disc = p.status === 'discharged';
        medications.push(base({ id: id('rx'), code: 'RX-' + String(++rxN).padStart(5, '0'), patientId: p.id, branchId: p.branchId, drugItemId: it ? it.id : '', name: n,
          drugType: /mg|Carbidopa/.test(n) ? 'ยาเม็ด' : 'อื่น ๆ', dose: '1 ' + (it && it.unit === 'capsule' ? 'แคปซูล' : 'เม็ด'), qtyPerDose: 1, route: 'รับประทาน', instruction: /Metformin/.test(n) ? 'หลังอาหารทันที' : 'หลังอาหาร',
          times: timesFor(n), responsibleStaffId: nurse.id || '', prescriber: 'นพ.สมมติ แพทย์ประจำ', startDate: disc ? p.admitDate : F.addDays(p.admitDate || daysAgo(30), 1), endDate: disc ? p.dischargeDate : '', status: disc ? 'stopped' : 'active', note: '' }));
      });
    });
    // ยาเสริมระยะสั้น (Paracetamol) 3 คน
    residents.slice(0, 3).forEach(p => {
      medications.push(base({ id: id('rx'), code: 'RX-' + String(++rxN).padStart(5, '0'), patientId: p.id, branchId: p.branchId, drugItemId: itemByName('Paracetamol 500 mg').id, name: 'Paracetamol 500 mg',
        drugType: 'ยาเม็ด', dose: '1 เม็ด', qtyPerDose: 1, route: 'รับประทาน', instruction: 'เมื่อมีไข้หรือปวด ทุก 6 ชม.', times: ['08:00', '14:00', '20:00'], responsibleStaffId: (nurseOf(p.branchId)[0] || {}).id || '',
        prescriber: 'นพ.สมมติ แพทย์ประจำ', startDate: daysAgo(2), endDate: F.addDays(today, 3), status: 'active', note: 'ยาระยะสั้น' }));
    });
    const carersOf = br => staff.filter(s => s.branchId === br && C.isCarer(s) && s.status === 'active');
    // ประวัติการให้ยา 5 วัน (วันนี้บันทึกถึง 2 ชม.ก่อนหน้า ส่วนที่เลยเวลาแต่ยังไม่บันทึกจะขึ้นแจ้งเตือน)
    const medUse = {};
    medications.filter(o => o.status === 'active').forEach(o => {
      const p = patients.find(x => x.id === o.patientId);
      for (let d = 4; d >= 0; d--) {
        const date = daysAgo(d);
        if (date < o.startDate || (o.endDate && date > o.endDate)) continue;
        if (p.status === 'home_leave' && d <= 3) continue;
        o.times.forEach(t => {
          if (d === 0 && (F.toMin(t) > nowMin - 120 || R() < 0.03)) return; // บางรอบวันนี้ยังไม่บันทึก → แจ้งเตือนยาเลยเวลา
          const r = R();
          const status = r < 0.94 ? 'given' : r < 0.97 ? 'refused' : 'missed';
          const who = pick(carersOf(o.branchId).filter(s => s.position !== 'ผู้ดูแลผู้สูงอายุ')) || pick(carersOf(o.branchId));
          medAdmins.push({ id: id('ma'), orderId: o.id, date, time: t, status, reason: status === 'refused' ? 'ผู้สูงอายุไม่ยอมทาน จะลองใหม่รอบถัดไป' : status === 'missed' ? 'ผู้สูงอายุหลับลึก ปลุกไม่ตื่น แจ้งพยาบาลแล้ว' : '',
            staffId: who ? who.id : '' });
          if (status === 'given' && o.drugItemId) { const k = o.drugItemId + '|' + o.branchId + '|' + date; medUse[k] = (medUse[k] || 0) + 1; }
        });
      }
    });
    Object.entries(medUse).forEach(([k, q]) => { const [itemId, br, date] = k.split('|'); addOut('use', items.find(i => i.id === itemId), br, q, date, 'ใช้ยาตามรอบให้ยา (สรุปรายวัน)'); });

    /* ---------- แผนการดูแล + บันทึกการดูแล + สัญญาณชีพ ---------- */
    const carePlans = [], careRecords = [], vitals = [];
    residents.forEach(p => {
      const mk = (task, times, category) => carePlans.push(base({ id: id('cp'), patientId: p.id, branchId: p.branchId, task, category, times, durationMin: /พลิกตัว|ยา/.test(task) ? 5 : /อาบน้ำ/.test(task) ? 20 : 10, active: true, note: '' }));
      mk('วัดสัญญาณชีพ', ['08:00', '16:00'], 'care');
      if (p.careLevel === 'ติดเตียง') { mk('พลิกตัวป้องกันแผลกดทับ', ['06:00', '10:00', '14:00', '18:00', '22:00'], 'care'); mk('ทำความสะอาดร่างกาย/เช็ดตัว', ['07:00'], 'care'); }
      else if (p.careLevel === 'ช่วยเหลือบางส่วน') mk('ช่วยอาบน้ำ แต่งตัว', ['07:30'], 'care');
      else mk('กิจกรรมกายภาพ/ออกกำลังกายเบา ๆ', ['10:00'], 'activity');
    });
    // บันทึกตามแผน ย้อนหลัง 2 วัน + วันนี้ถึงปัจจุบัน
    const assignee = {}; // เติมหลังจัดเวร
    const recBy = (p) => pick(carersOf(p.branchId)) || {};
    carePlans.forEach(pl => {
      const p = patients.find(x => x.id === pl.patientId);
      if (p.status !== 'admitted') return;
      for (let d = 1; d >= 0; d--) {
        const date = daysAgo(d);
        pl.times.forEach(t => {
          if (d === 0 && F.toMin(t) > nowMin - 30) return;
          if (R() < 0.05) return; // บางรายการไม่ได้บันทึก (เลยเวลา)
          const s = recBy(p);
          careRecords.push({ id: id('cr'), patientId: p.id, branchId: p.branchId, type: 'task', planId: pl.id, date, time: t, at: iso(date, F.fromMin(F.toMin(t) + int(0, 20))), staffId: s.id || '' });
        });
      }
    });
    // สัญญาณชีพ 5 วัน (เช้า) + เย็นวันนี้
    residents.filter(p => p.status === 'admitted').forEach((p, i) => {
      const bp = p.diseases.includes('ความดัน') ? 140 : 122;
      for (let d = 4; d >= 0; d--) {
        const date = daysAgo(d);
        if (d === 0 && nowMin < 8 * 60 + 20) continue;
        let sys = bp + int(-12, 14), dia = Math.round(sys * 0.6) + int(-4, 6), temp = Math.round((36.4 + R() * 0.8) * 10) / 10, pulse = int(62, 92), spo2 = int(95, 99);
        if (d === 0 && (i === 5 || i === 47)) { sys = 172; dia = 102; }
        if (d === 0 && i === 21) { temp = 38.1; pulse = 108; }
        if (d === 1 && i === 3) spo2 = 92;
        const s = recBy(p);
        vitals.push({ id: id('vt'), patientId: p.id, branchId: p.branchId, at: iso(date, '08:' + String(int(0, 25)).padStart(2, '0')), sys, dia, temp, pulse, spo2,
          weight: d % 7 === 0 ? Math.round((48 + (p.id.length % 7) * 3 + R() * 2) * 10) / 10 : null, sugar: p.diseases.includes('เบาหวาน') ? int(95, 165) : null, note: '', staffId: s.id || '' });
      }
    });
    // บันทึกอื่น ๆ: อาหาร ขับถ่าย กิจกรรม เหตุการณ์ผิดปกติ ส่งต่อ รพ.
    const portions = ['all', 'all', 'all', 'most', 'most', 'half', 'little'];
    residents.filter(p => p.status === 'admitted').forEach(p => {
      for (let d = 1; d >= 0; d--) {
        const date = daysAgo(d);
        [['breakfast', '07:30'], ['lunch', '11:30'], ['dinner', '17:00']].forEach(([meal, t]) => {
          if (d === 0 && F.toMin(t) > nowMin - 30) return;
          const s = recBy(p);
          const portion = p.careLevel === 'ติดเตียง' && /สายยาง/.test(p.dietRestrictions) ? 'tube' : pick(portions);
          careRecords.push({ id: id('cr'), patientId: p.id, branchId: p.branchId, type: 'meal', meal, portion, date, time: t, fluidMl: int(150, 300), at: iso(date, t), staffId: s.id || '' });
        });
        if (R() < 0.6) { const s = recBy(p); careRecords.push({ id: id('cr'), patientId: p.id, branchId: p.branchId, type: 'excretion', date, time: '09:00', title: 'การขับถ่าย', detail: pick(['ถ่ายปกติ 1 ครั้ง', 'ปัสสาวะปกติ', 'ท้องผูก 2 วัน แจ้งพยาบาล', 'เปลี่ยนผ้าอ้อม 4 ครั้ง']), stool: pick(['ปกติ', 'ปกติ', 'แข็ง', 'ไม่ถ่าย']), urine: 'ปกติ', at: iso(date, '09:00'), staffId: s.id || '' }); }
      }
    });
    const ev = (p, type, d, t, title, detail, extra) => { const s = recBy(p); careRecords.push(Object.assign({ id: id('cr'), patientId: p.id, branchId: p.branchId, type, date: daysAgo(d), time: t, title, detail, at: iso(daysAgo(d), t), staffId: s.id || '' }, extra || {})); };
    const adm = residents.filter(p => p.status === 'admitted');
    if (adm[2]) ev(adm[2], 'incident', 1, '03:40', 'ลื่นล้มในห้องน้ำ', 'พบนั่งอยู่ที่พื้นห้องน้ำ ไม่มีบาดแผล รู้สึกตัวดี วัดสัญญาณชีพปกติ แจ้งญาติแล้ว', { severity: 'ปานกลาง', action: 'ติดแถบกันลื่นเพิ่ม เฝ้าระวัง 24 ชม.' });
    if (adm[8]) ev(adm[8], 'incident', 4, '14:10', 'สำลักอาหาร', 'สำลักระหว่างทานข้าว ช่วยเหลือตามขั้นตอน อาการดีขึ้นภายใน 5 นาที', { severity: 'ต่ำ', action: 'ปรับเป็นอาหารอ่อน' });
    if (adm[14]) ev(adm[14], 'referral', 3, '21:30', 'ส่งต่อโรงพยาบาล — ไข้สูง หายใจเหนื่อย', 'ไข้ 38.9°C SpO₂ 91% ส่งต่อโรงพยาบาลด้วยรถของศูนย์ แพทย์ให้ยาและกลับมาพักต่อ', { hospital: 'โรงพยาบาลสมมติ (ใกล้ศูนย์)', departAt: '21:45', result: 'กลับมาพักที่ศูนย์ในวันถัดไป' });
    adm.slice(0, 12).forEach((p, i) => ev(p, 'activity', i % 2, '10:00', pick(['กิจกรรมร้องเพลง', 'ฝึกเดินกับนักกายภาพ', 'กิจกรรมวาดภาพระบายสี', 'สวดมนต์ทำสมาธิ']), 'เข้าร่วมกิจกรรม ให้ความร่วมมือดี'));

    /* ---------- Home Care: สถานที่ + ตารางในสัญญา + งานย้อนหลัง 3 เดือน / ล่วงหน้า 2 สัปดาห์ ---------- */
    const hcClients = patients.filter(p => p.customerType === 'homecare' || p.customerType === 'both');
    const locations = [], visits = [];
    const AREA = { lat: 13.72, lng: 100.35 };      // จุดกลางโดยประมาณของย่าน ใช้กับที่อยู่ลูกค้าสมมติเท่านั้น
    let locN = 0;
    const hcStaffOf = br => staff.filter(s => s.branchId === br && s.homecareEnabled && s.status === 'active');
    hcClients.forEach((p, i) => {
      const br = branches.find(b => b.id === p.branchId);
      const loc = base({ id: id('loc'), code: 'LOC-' + String(++locN).padStart(4, '0'), patientId: p.id, branchId: p.branchId, name: 'บ้านลูกค้า', address: p.address, landmark: pick(['ตรงข้ามร้านสะดวกซื้อ', 'ซอยถัดจากวัด', 'หมู่บ้านจัดสรร ประตู 2', 'ใกล้ตลาดสด']),
        lat: (br.lat || AREA.lat) + (R() - 0.5) * 0.06, lng: (br.lng || AREA.lng) + (R() - 0.5) * 0.06, distanceKm: int(3, 18), contactName: p.emergencyName, contactPhone: p.emergencyPhone, cautions: pick(['มีสุนัขในบ้าน', 'บ้าน 2 ชั้น ผู้สูงอายุอยู่ชั้นล่าง', 'จอดรถหน้าบ้านไม่ได้ ให้จอดในซอย', '']), nearestHospital: 'โรงพยาบาลสมมติ (ใกล้บ้านลูกค้า)', status: 'active' });
      locations.push(loc);
      if (i === 1) locations.push(base({ id: id('loc'), code: 'LOC-' + String(++locN).padStart(4, '0'), patientId: p.id, branchId: p.branchId, name: 'บ้านบุตรสาว (ช่วงวันหยุด)', address: `${int(10, 90)} ${br.district ? br.district + ' ' : ''}${br.province}`, landmark: 'คอนโดชั้น 5', lat: (br.lat || AREA.lat) + 0.02, lng: (br.lng || AREA.lng) - 0.02, distanceKm: int(5, 15), contactName: p.emergencyName, contactPhone: p.emergencyPhone, cautions: 'แลกบัตรที่นิติบุคคล', nearestHospital: '', status: 'active' }));
      const c = contracts.find(x => x.patientId === p.id && x.businessLine === 'homecare');
      if (!c) return;
      const pkg = packages.find(k => k.id === c.packageId);
      const team = hcStaffOf(p.branchId);
      const live = pkg.unit === 'month';
      const sid = team.length ? team[i % team.length].id : '';
      c.minHours = live ? 0 : 4; c.otMultiplier = 1.5; c.travelPerKm = 0; c.travelFee = live ? 0 : 200;
      c.schedule = live ? { days: [1, 2, 3, 4, 5, 6], start: '08:00', end: '18:00', staffIds: sid ? [sid] : [], locationId: loc.id, distanceKm: loc.distanceKm, requiredSkill: 'ป้อนอาหารทางสายยาง' }
        : { days: i % 2 ? [2, 4] : [1, 3, 5], start: i % 2 ? '13:00' : '09:00', end: i % 2 ? '17:00' : '13:00', staffIds: sid ? [sid] : [], locationId: loc.id, distanceKm: loc.distanceKm, requiredSkill: '' };
    });
    // สร้างงาน: เรียงตามลูกค้า แล้วตรวจไม่ให้พนักงานซ้อน
    const busy = {}; // staffId|date -> [[startMin,endMin]]
    const clash = (sid, date, a, b) => (busy[sid + '|' + date] || []).some(([x, y]) => a < y + 30 && x < b + 30);
    const book = (sid, date, a, b) => { (busy[sid + '|' + date] = busy[sid + '|' + date] || []).push([a, b]); };
    hcClients.forEach((p, i) => {
      const c = contracts.find(x => x.patientId === p.id && x.businessLine === 'homecare' && x.schedule);
      if (!c) return;
      const sc = c.schedule;
      const from = c.startDate > daysAgo(90) ? c.startDate : daysAgo(90);
      const to = p.homecareStatus === 'paused' ? daysAgo(20) : F.addDays(today, 14);
      for (let d = from; d <= to; d = F.addDays(d, 1)) {
        if (!sc.days.includes(F.weekdayOf(d))) continue;
        if (c.endDate && d > c.endDate) break;
        const a = F.toMin(sc.start), b = F.toMin(sc.end);
        let staffIds = sc.staffIds.filter(s => !clash(s, d, a, b));
        if (!staffIds.length) { const alt = hcStaffOf(p.branchId).find(s => !clash(s.id, d, a, b)); if (alt) staffIds = [alt.id]; }
        const past = d < today || (d === today && b <= nowMin);
        const nowIn = d === today && a <= nowMin && nowMin < b;
        let status = past ? 'completed' : nowIn ? 'in_service' : (F.daysBetween(today, d) <= 3 ? 'confirmed' : 'scheduled');
        if (past && R() < 0.05) status = 'cancelled_client';
        if (past && status === 'completed' && R() < 0.01) status = 'no_show';
        // งานที่ยังไม่มีพนักงาน 1 งาน (พรุ่งนี้) เพื่อทดสอบแจ้งเตือน
        if (!staffIds.length && (past || nowIn)) continue;
        staffIds.forEach(s => book(s, d, a, b));
        const v = { id: id('hv'), code: '', patientId: p.id, branchId: p.branchId, contractId: c.id, locationId: sc.locationId, date: d, start: sc.start, end: sc.end,
          staffIds, status: staffIds.length ? status : 'scheduled', distanceKm: sc.distanceKm, requiredSkill: sc.requiredSkill || '', checkInAt: '', checkOutAt: '', signoffName: '', expenses: 0,
          createdAt: nowIso, createdBy: meta.createdBy, updatedAt: nowIso, updatedBy: meta.createdBy, version: 1, isActive: true };
        if (status === 'completed' || status === 'in_service') {
          v.checkInAt = iso(d, F.fromMin(a + int(-5, 10)));
          if (status === 'completed') { v.checkOutAt = iso(d, F.fromMin(b + int(-5, 15))); v.signoffName = p.emergencyName.replace(/ \(.*\)$/, ''); }
        }
        if (status === 'cancelled_client') v.cancelReason = pick(['ลูกค้าไปโรงพยาบาลกับญาติ', 'ญาติอยู่ดูแลเอง', 'ลูกค้าไม่สบาย ขอเลื่อน']);
        if (status === 'no_show') v.cancelReason = 'พนักงานป่วยกะทันหัน หาคนแทนไม่ทัน';
        visits.push(v);
      }
    });
    // งานนอกตาราง: พรุ่งนี้ยังไม่มีพนักงาน (ทดสอบแจ้งเตือน) + วันนี้กำลังเดินทาง
    const hourly = hcClients.filter(p => p.homecareStatus === 'active').map(p => contracts.find(x => x.patientId === p.id && x.businessLine === 'homecare' && x.schedule && x.schedule.days.length < 6)).filter(Boolean);
    const extraVisit = (c, d, a, b, staffIds, status, note) => {
      staffIds.forEach(s => book(s, d, a, b));
      visits.push({ id: id('hv'), code: '', patientId: c.patientId, branchId: c.branchId, contractId: c.id, locationId: c.schedule.locationId, date: d, start: F.fromMin(a), end: F.fromMin(b),
        staffIds, status, distanceKm: c.schedule.distanceKm, checkInAt: '', checkOutAt: '', signoffName: '', note, expenses: 0 });
    };
    if (hourly[0]) extraVisit(hourly[0], F.addDays(today, 1), 600, 840, [], 'scheduled', 'ลูกค้าขอเพิ่มบริการนอกตาราง');
    const st = Math.ceil((nowMin + 30) / 15) * 15;
    if (hourly[1] && st + 180 < 1440) {
      const free = hcStaffOf(hourly[1].branchId).find(s => !clash(s.id, today, st, st + 180));
      if (free) extraVisit(hourly[1], today, st, st + 180, [free.id], 'traveling', 'งานด่วนตามคำขอญาติ');
    }
    // ชั่วคราวใส่ใน store เพื่อใช้สูตรคำนวณค่าบริการ/ค่าตอบแทนจาก calc
    S.replaceAll('patient_contracts', contracts);
    visits.filter(v => v.status === 'completed').forEach(v => {
      const ch = C.visitCharge(v);
      const pay = {}; v.staffIds.forEach(s => { pay[s] = C.visitStaffPay(v, s); });
      Object.assign(v, { chargeAmount: ch.amount, chargeBase: ch.base, chargeTravel: ch.travel, chargeNote: ch.note, billable: ch.amount > 0, invoiceId: '', staffPay: pay, staffPayTotal: Object.values(pay).reduce((s, x) => s + x, 0), payrollId: '', travelCost: F.round2(v.distanceKm * 2 * 4) });
    });

    /* ---------- ตารางเวร: เดือนนี้ + 14 วันข้างหน้า (หมุนกะรายสัปดาห์ตามสัดส่วนที่ต้องใช้) ---------- */
    const shifts = [];
    const monthStart = today.slice(0, 8) + '01', until = F.addDays(today, 14);
    const dayOffIdx = s => F.labels.weekdayFull.indexOf(s.dayOff);
    branches.forEach(br => {
      const cs = carersOf(br.id).filter(s => !s.homecareEnabled);
      const others = staff.filter(s => s.branchId === br.id && s.status === 'active' && !C.isCarer(s));
      const hc = hcStaffOf(br.id);
      const pattern = ['morning', 'morning', 'morning', 'morning', 'morning', 'afternoon', 'afternoon', 'afternoon', 'afternoon', 'afternoon', 'night', 'night', 'night'];
      for (let d = monthStart; d <= until; d = F.addDays(d, 1)) {
        const wd = F.weekdayOf(d), wk = Math.floor(F.daysBetween('2026-01-04', d) / 7);
        cs.forEach((s, i) => {
          if (dayOffIdx(s) === wd) { shifts.push({ id: id('sh'), staffId: s.id, branchId: br.id, date: d, shift: 'off', ot: false, note: '' }); return; }
          const sh = pattern[(i * 5 + wk * 4) % pattern.length];
          shifts.push({ id: id('sh'), staffId: s.id, branchId: br.id, date: d, shift: sh, ot: false, note: '' });
        });
        others.forEach(s => shifts.push({ id: id('sh'), staffId: s.id, branchId: br.id, date: d, shift: dayOffIdx(s) === wd ? 'off' : 'morning', ot: false, note: '' }));
        // ทีม Home Care: เข้าเวรเช้าในศูนย์เฉพาะวันที่ไม่มีงานนอกสถานที่
        hc.forEach(s => {
          const free = !(busy[s.id + '|' + d] || []).length;
          shifts.push({ id: id('sh'), staffId: s.id, branchId: br.id, date: d, shift: dayOffIdx(s) === wd ? 'off' : free ? 'morning' : 'off', ot: false, note: free ? '' : 'ออกงาน Home Care' });
        });
      }
    });
    const swaps = [];
    const bA = carersOf(branches[0].id).filter(s => !s.homecareEnabled);
    if (bA.length > 3) {
      const dd = F.addDays(today, 2);
      const a = shifts.find(x => x.staffId === bA[0].id && x.date === dd), b = shifts.find(x => x.staffId === bA[3].id && x.date === dd);
      if (a && b && a.shift !== b.shift) swaps.push(base({ id: id('sw'), branchId: branches[0].id, requesterId: bA[0].id, receiverId: bA[3].id, date: dd, requesterShift: a.shift, receiverShift: b.shift, reason: 'มีนัดพบแพทย์ช่วงเช้า', status: 'pending', requestedBy: pn(bA[0]), requestedAt: nowIso }));
    }

    /* ---------- มอบหมายผู้ดูแล: เมื่อวาน วันนี้ พรุ่งนี้ ทุกกะ ---------- */
    S.replaceAll('shifts', shifts); S.replaceAll('homecare_visits', visits);
    const assigns = [];
    [-1, 0, 1].forEach(off => {
      const date = F.addDays(today, off);
      branches.forEach(br => {
        C.SHIFTS.forEach(sh => {
          const on = shifts.filter(x => x.branchId === br.id && x.date === date && x.shift === sh).map(x => staff.find(s => s.id === x.staffId)).filter(s => s && C.isCarer(s));
          const hands = on.filter(s => s.position !== 'พยาบาล'); const pool = hands.length ? hands : on;
          if (!pool.length) return;
          const res = residents.filter(p => p.branchId === br.id && p.status === 'admitted');
          const per = Math.ceil(res.length / pool.length);
          pool.forEach((s, i) => { const ids = res.slice(i * per, (i + 1) * per).map(p => p.id); if (ids.length) assigns.push({ id: id('ca'), branchId: br.id, date, shift: sh, staffId: s.id, patientIds: ids }); });
        });
      });
    });

    /* ---------- อุปกรณ์ ≥ 20 รายการ ---------- */
    const eqDefs = [
      ['เตียงผู้ป่วยไฟฟ้า 3 ไกร์', 'เตียงผู้ป่วย', 28000, 'ใช้งาน'], ['รถเข็นผู้ป่วยพับได้', 'รถเข็น', 4500, 'ใช้งาน'], ['เครื่องวัดความดันดิจิทัล', 'เครื่องวัดความดัน', 2200, 'ใช้งาน'],
      ['เครื่องวัดออกซิเจนปลายนิ้ว', 'เครื่องวัดออกซิเจน', 900, 'ใช้งาน'], ['เครื่องผลิตออกซิเจน 5 ลิตร', 'เครื่องผลิตออกซิเจน', 26000, 'ใช้งาน'], ['เครื่องดูดเสมหะ', 'เครื่องดูดเสมหะ', 8500, 'ใช้งาน'],
      ['ที่นอนลมป้องกันแผลกดทับ', 'ที่นอนลม', 5500, 'ใช้งาน'], ['วอล์คเกอร์ 4 ขา', 'อุปกรณ์ช่วยเดิน', 1200, 'ใช้งาน'], ['เครื่องชั่งน้ำหนักดิจิทัล', 'เครื่องชั่งน้ำหนัก', 1500, 'ใช้งาน']
    ];
    const equipment = [], eqLogs = [], expenses = [];
    let eqN = 0;
    branches.forEach((br, bi) => {
      eqDefs.forEach((d, k) => {
        if (bi === 2 && k === 8) return;
        const qty = d[1] === 'เตียงผู้ป่วย' ? int(6, 12) : d[1] === 'รถเข็น' || d[1] === 'อุปกรณ์ช่วยเดิน' || d[1] === 'เครื่องวัดออกซิเจน' ? int(3, 8) : d[1] === 'ที่นอนลม' ? int(4, 8) : int(1, 3);
        const bought = daysAgo(int(120, 1100));
        const e = base({ id: id('eq'), code: 'EQ-' + String(++eqN).padStart(4, '0'), name: d[0], type: d[1], qty, price: d[2], purchaseDate: bought, branchId: br.id, location: pick(['ห้องพยาบาล', 'ห้องเก็บอุปกรณ์', 'ชั้น 1', 'ชั้น 2']), serialNo: 'SN' + int(100000, 999999), status: 'active',
          warrantyEnd: F.addDays(bought, 730), lastMaintenance: daysAgo(int(20, 150)), nextMaintenance: F.addDays(today, int(20, 160)), vendor: 'บจก.เครื่องมือแพทย์สมมติ', note: '' });
        equipment.push(e);
      });
    });
    const setEq = (i, o) => { if (equipment[i]) Object.assign(equipment[i], o); };
    setEq(4, { status: 'broken', note: 'เครื่องไม่จ่ายออกซิเจน มีเสียงดัง' });
    setEq(14, { status: 'repair', note: 'ส่งซ่อมมอเตอร์' });
    setEq(1, { nextMaintenance: F.addDays(today, 5) });
    setEq(10, { nextMaintenance: F.addDays(today, -3) });
    setEq(20, { nextMaintenance: F.addDays(today, 9) });
    setEq(6, { warrantyEnd: F.addDays(today, 21) });
    setEq(23, { status: 'disposed', note: 'ชำรุดซ่อมไม่คุ้ม จำหน่ายออก' });
    equipment.forEach((e, i) => {
      const L = (type, d, detail, cost, statusAfter) => {
        const lg = { id: id('el'), equipmentId: e.id, branchId: e.branchId, type, date: daysAgo(d), detail, vendor: cost ? e.vendor : '', cost, statusAfter };
        if (cost > 0) {
          const ex = base({ id: id('exp'), code: '', date: lg.date, branchId: e.branchId, businessLine: 'residential', category: 'ค่าอุปกรณ์', subcategory: type === 'repair' ? 'ซ่อมแซม' : 'บำรุงรักษา', description: `${F.statusText('equipmentLogType', type)} ${e.name} (${e.code})`, qty: 1, unitPrice: cost, amount: cost, vendor: e.vendor, refType: 'equipment_log', refId: lg.id, status: 'approved', recordedBy: 'ระบบ (ข้อมูลตัวอย่าง)', approvedBy: 'ระบบ (สร้างอัตโนมัติ)', attachments: [], auto: true });
          expenses.push(ex); lg.expenseId = ex.id;
        }
        eqLogs.push(lg);
      };
      if (i % 3 === 0) L('maintenance', int(20, 150), 'ตรวจเช็กประจำ ทำความสะอาด สอบเทียบ', int(3, 12) * 100, 'active');
      if (i % 7 === 2) L('repair', int(30, 200), 'เปลี่ยนอะไหล่ที่ชำรุด', int(8, 40) * 100, 'active');
      if (e.status === 'broken') L('status', 2, 'ใช้งาน → ชำรุด — ' + e.note, 0, 'broken');
      if (e.status === 'repair') L('status', 6, 'ชำรุด → ส่งซ่อม — ' + e.note, 0, 'repair');
    });
    const tr = equipment[2];
    if (tr) eqLogs.push({ id: id('el'), equipmentId: tr.id, branchId: tr.branchId, fromBranchId: branches[1].id, type: 'transfer', date: daysAgo(40), detail: `โอนจาก ${branches[1].name} ไป ${branches[0].name} — สาขาปลายทางขาดเครื่อง`, cost: 0, statusAfter: 'active' });

    /* ---------- เมนูอาหาร + ตารางอาหาร ---------- */
    const I = n => itemByName(n).id;
    const mi = (code, name, meal, diets, ingredients) => base({ id: id('menu'), code, name, meal, diets, ingredients, note: '', status: 'active' });
    const menus = [
      mi('MENU-001', 'ข้าวต้มปลา', 'breakfast', ['อาหารปกติ', 'อาหารอ่อน', 'อาหารลดเค็ม', 'อาหารเบาหวาน'], [{ itemId: I('ข้าวหอมมะลิ'), qty: 0.06 }, { itemId: I('เนื้อปลานิล'), qty: 0.05 }, { itemId: I('ผักรวม'), qty: 0.02 }]),
      mi('MENU-002', 'โจ๊กหมูสับใส่ไข่', 'breakfast', ['อาหารปกติ', 'อาหารอ่อน'], [{ itemId: I('ข้าวหอมมะลิ'), qty: 0.05 }, { itemId: I('หมูสับ'), qty: 0.04 }, { itemId: I('ไข่ไก่'), qty: 1 }]),
      mi('MENU-003', 'ข้าวสวย แกงจืดเต้าหู้หมูสับ', 'lunch', ['อาหารปกติ', 'อาหารลดเค็ม', 'อาหารเบาหวาน'], [{ itemId: I('ข้าวหอมมะลิ'), qty: 0.08 }, { itemId: I('เต้าหู้ไข่'), qty: 0.5 }, { itemId: I('หมูสับ'), qty: 0.04 }, { itemId: I('ผักรวม'), qty: 0.05 }]),
      mi('MENU-004', 'ข้าวสวย ไก่ผัดผักรวม', 'lunch', ['อาหารปกติ', 'อาหารลดไขมัน'], [{ itemId: I('ข้าวหอมมะลิ'), qty: 0.08 }, { itemId: I('อกไก่'), qty: 0.07 }, { itemId: I('ผักรวม'), qty: 0.06 }, { itemId: I('น้ำมันรำข้าว'), qty: 0.01 }]),
      mi('MENU-005', 'ข้าวสวย ปลานึ่งซีอิ๊ว ฟักทองผัดไข่', 'dinner', ['อาหารปกติ', 'อาหารเบาหวาน', 'อาหารลดไขมัน'], [{ itemId: I('ข้าวหอมมะลิ'), qty: 0.08 }, { itemId: I('เนื้อปลานิล'), qty: 0.08 }, { itemId: I('ฟักทอง'), qty: 0.06 }, { itemId: I('ไข่ไก่'), qty: 1 }]),
      mi('MENU-006', 'ข้าวต้มไก่ฉีก', 'dinner', ['อาหารอ่อน', 'อาหารลดเค็ม'], [{ itemId: I('ข้าวหอมมะลิ'), qty: 0.06 }, { itemId: I('อกไก่'), qty: 0.05 }, { itemId: I('ผักรวม'), qty: 0.02 }]),
      mi('MENU-007', 'กล้วยน้ำว้า + นมจืด', 'snack', ['อาหารปกติ', 'อาหารอ่อน', 'อาหารลดไขมัน'], [{ itemId: I('กล้วยน้ำว้า'), qty: 1 }, { itemId: I('นมจืดพร่องมันเนย'), qty: 1 }]),
      mi('MENU-008', 'ฟักทองนึ่ง', 'snack', ['อาหารเบาหวาน', 'อาหารลดเค็ม'], [{ itemId: I('ฟักทอง'), qty: 0.08 }]),
      mi('MENU-009', 'อาหารปั่นผสมอาหารทางการแพทย์', 'lunch', ['อาหารปั่นทางสายยาง'], [{ itemId: I('อาหารทางการแพทย์ (ผง)'), qty: 0.06 }, { itemId: I('อกไก่'), qty: 0.03 }, { itemId: I('ฟักทอง'), qty: 0.03 }])
    ];
    const mealPlans = [];
    const dietCount = br => { const m = {}; residents.filter(p => p.branchId === br && p.status === 'admitted').forEach(p => { const d = C.dietOf(p); m[d] = (m[d] || 0) + 1; }); return m; };
    branches.forEach(br => {
      const dc = dietCount(br.id), total = Object.values(dc).reduce((s, x) => s + x, 0), tube = dc['อาหารปั่นทางสายยาง'] || 0;
      for (let d = -6; d <= 7; d++) {
        const date = F.addDays(today, d), k = (d + 7) % 2;
        const plans = [['breakfast', k ? menus[0] : menus[1], total - tube], ['lunch', k ? menus[2] : menus[3], total - tube], ['lunch', menus[8], tube], ['dinner', k ? menus[4] : menus[5], total - tube], ['snack', k ? menus[6] : menus[7], total - tube]];
        plans.forEach(([meal, menu, n]) => {
          if (!n) return;
          const servings = n + 2; // เผื่อพนักงาน/สำรอง
          const pl = { id: id('mp'), branchId: br.id, date, meal, menuId: menu.id, diet: menu.diets[0], servings, status: 'planned', cost: 0, note: '', createdAt: nowIso, createdBy: meta.createdBy, updatedAt: nowIso, version: 1, isActive: true };
          const mealTime = { breakfast: 6 * 60, lunch: 10 * 60 + 30, dinner: 16 * 60, snack: 14 * 60 }[meal];
          if (d < 0 || (d === 0 && nowMin >= mealTime)) {
            let cost = 0;
            menu.ingredients.forEach(g => { const it = items.find(x => x.id === g.itemId); const q = Math.round(g.qty * servings * 1000) / 1000; cost += q * it.unitCost; addOut('use', it, br.id, q, date, menu.name, 'meal_plan', pl.id); });
            Object.assign(pl, { status: 'prepared', cost: F.round2(cost), preparedAt: iso(date, F.fromMin(mealTime)), preparedBy: 'พนักงานครัว' });
          }
          mealPlans.push(pl);
        });
      }
    });

    /* ---------- เบิกของใช้ทั่วไป (เวชภัณฑ์/ทำความสะอาด/ของใช้) ย้อนหลัง ---------- */
    branches.forEach(br => {
      const nres = residents.filter(p => p.branchId === br.id).length;
      for (let w = 4; w >= 0; w--) {
        const date = daysAgo(w * 7 + 1);
        [['ผ้าอ้อมผู้ใหญ่ ไซซ์ L', nres * 6], ['ถุงมือยางทางการแพทย์', 2], ['แอลกอฮอล์ 70%', 2], ['ผ้าก๊อซปลอดเชื้อ', 5], ['น้ำยาถูพื้นฆ่าเชื้อ', 2], ['ถุงขยะสีดำ', 3], ['สบู่เหลวอาบน้ำ', 2], ['กระดาษทิชชูม้วน', 12], ['กระดาษ A4', 1]].forEach(([n, q]) =>
          addOut('out', itemByName(n), br.id, q, date, 'เบิกใช้ประจำสัปดาห์', '', ''));
      }
    });

    /* ---------- รับสินค้าเข้า: ยอดรับ = ยอดใช้ทั้งหมด + ยอดคงเหลือเป้าหมาย (บางรายการตั้งใจให้ใกล้หมด) ---------- */
    const lowSet = { 0: ['ITM-0002', 'ITM-0010', 'ITM-0018'], 1: ['ITM-0007', 'ITM-0013'], 2: ['ITM-0015', 'ITM-0028'] };
    const ins = [];
    branches.forEach((br, bi) => {
      items.forEach((it, k) => {
        const used = outTotals[it.id + '|' + br.id] || 0;
        const low = (lowSet[bi] || []).includes(it.code);
        const target = low ? Math.max(1, Math.floor(it.minQty * 0.5)) : Math.ceil(it.minQty * (1.5 + R() * 2));
        const food = it.category === 'อาหารและวัตถุดิบ';
        const expiry = it.category === 'ยา' || it.category === 'เวชภัณฑ์' ? F.addDays(today, int(200, 700)) : food ? F.addDays(today, int(35, 120)) : '';
        ins.push({ id: id('mv'), type: 'in', itemId: it.id, branchId: br.id, qty: Math.round((used + target) * 1000) / 1000, lot: 'L' + yr + '-' + it.code.slice(-2), expiryDate: expiry, unitCost: it.unitCost,
          note: 'รับสินค้าเข้า (ยอดตั้งต้นข้อมูลตัวอย่าง)', date: daysAgo(60 - (k % 5)), refType: '', refId: '' });
      });
    });
    // ล็อตใกล้หมดอายุ / หมดอายุ
    const extraLot = (bi, code, qty, expiryOffset, lotNo) => { const it = items.find(i => i.code === code); ins.push({ id: id('mv'), type: 'in', itemId: it.id, branchId: branches[bi].id, qty, lot: lotNo, expiryDate: F.addDays(today, expiryOffset), unitCost: it.unitCost, note: 'รับสินค้าเข้า', date: daysAgo(150), refType: '', refId: '' }); };
    extraLot(0, 'ITM-0009', 100, 12, 'PCM-2201');
    extraLot(1, 'ITM-0025', 24, 6, 'MLK-0512');
    extraLot(1, 'ITM-0012', 4, 25, 'ALC-0098');
    extraLot(2, 'ITM-0004', 60, -4, 'ASP-1180');
    // ตรวจนับปรับยอด 1 รายการ
    const allMoves = ins.concat(moves);
    const tis = items.find(i => i.code === 'ITM-0030');
    allMoves.push({ id: id('mv'), type: 'adjust', itemId: tis.id, branchId: branches[0].id, qty: -6, lot: 'L' + yr + '-30', expiryDate: '', unitCost: tis.unitCost, note: 'ตรวจนับ: ของเสียหายจากน้ำรั่ว', date: daysAgo(10), refType: '', refId: '' });
    // โอนระหว่างสาขา 1 รายการ
    const gl = items.find(i => i.code === 'ITM-0011');
    allMoves.push({ id: id('mv'), type: 'transfer_out', itemId: gl.id, branchId: branches[1].id, qty: -3, lot: 'L' + yr + '-11', expiryDate: '', unitCost: gl.unitCost, note: `โอนไป ${branches[2].name}`, date: daysAgo(15), refType: 'transfer', refId: 'tr-demo-1' });
    allMoves.push({ id: id('mv'), type: 'transfer_in', itemId: gl.id, branchId: branches[2].id, qty: 3, lot: 'L' + yr + '-11', expiryDate: '', unitCost: gl.unitCost, note: `รับโอนจาก ${branches[1].name}`, date: daysAgo(15), refType: 'transfer', refId: 'tr-demo-1' });
    allMoves.sort((a, b) => a.date.localeCompare(b.date));

    /* ---------- บันทึก ---------- */
    /* ตัดฟิลด์ว่าง/ฟิลด์ระบบของรายการจำนวนมาก เพื่อประหยัดพื้นที่ LocalStorage */
    const BULK = ['stock_movements', 'med_admins', 'care_records', 'vitals', 'homecare_visits', 'shifts', 'care_assignments', 'meal_plans', 'medications', 'care_plans'];
    const slim = r => { const o = {}; Object.keys(r).forEach(k => { const v = r[k]; if (v === '' || v === null || v === undefined || v === false) return; if (['createdAt', 'createdBy', 'updatedAt', 'updatedBy', 'version', 'isActive'].includes(k)) return; o[k] = v; }); return o; };
    S.numberByDate('homecare_visits', visits); S.numberByDate('expenses', expenses);
    const put = (c, arr) => S.replaceAll(c, BULK.includes(c) ? arr.map(slim) : arr);
    put('inventory_items', items); put('stock_movements', allMoves);
    put('medications', medications); put('med_admins', medAdmins);
    put('care_plans', carePlans); put('care_records', careRecords); put('vitals', vitals);
    put('service_locations', locations); put('homecare_visits', visits); put('patient_contracts', contracts);
    put('shifts', shifts); put('shift_swaps', swaps); put('care_assignments', assigns);
    put('equipment', equipment); put('equipment_logs', eqLogs); put('expenses', expenses);
    put('menu_items', menus); put('meal_plans', mealPlans);
    // ผูกรายการบริการ "ผ้าอ้อม" กับคลัง
    const svcs = S.all('service_items'); const diaper = svcs.find(s => s.code === 'SVC-001'); if (diaper) { diaper.inventoryItemId = itemByName('ผ้าอ้อมผู้ใหญ่ ไซซ์ L').id; put('service_items', svcs); }
    S.audit('seed', 'system', null, 'สร้างข้อมูลตัวอย่าง Phase 2 (การดูแล ยา เวร Home Care อุปกรณ์ คลัง อาหาร)');
  }
})(window.ECEMS);
