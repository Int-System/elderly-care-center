/* ECEMS — ข้อมูลตัวอย่าง (ชื่อ ที่อยู่ เลขบัตร เบอร์โทร สมมติขึ้นทั้งหมด)
 * ใช้ตัวสุ่มแบบกำหนด seed เพื่อให้ Reset แล้วได้ข้อมูลชุดเดิมทุกครั้ง (วันที่อิงจากวันปัจจุบัน) */
(function (E) {
  'use strict';
  const SD = {};
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  SD.run = () => {
    const S = E.store, F = E.fmt;
    const R = rng(20261211);
    const pick = a => a[Math.floor(R() * a.length)];
    const int = (a, b) => a + Math.floor(R() * (b - a + 1));
    const today = F.today();
    const daysAgo = n => F.addDays(today, -n);
    const now = new Date().toISOString();
    let seq = 0;
    const id = p => p + '-' + (++seq).toString(36) + '-' + Math.floor(R() * 1e8).toString(36);
    const base = (o) => Object.assign({ isActive: true, createdAt: now, createdBy: 'ระบบ (ข้อมูลตัวอย่าง)', updatedAt: now, updatedBy: 'ระบบ (ข้อมูลตัวอย่าง)', version: 1 }, o);
    const thaiId = () => { const d = [int(1, 3)]; for (let i = 0; i < 11; i++) d.push(int(0, 9)); let s = 0; for (let i = 0; i < 12; i++) s += d[i] * (13 - i); d.push((11 - s % 11) % 10); return d.join(''); };
    const phone = () => '0' + pick(['8', '9', '6']) + String(int(10000000, 99999999));

    const maleFirst = ['สมชาย', 'สมศักดิ์', 'ประเสริฐ', 'วิชัย', 'บุญมี', 'สมบัติ', 'ประยูร', 'ชาญ', 'สุรชัย', 'มานพ', 'เสถียร', 'บุญส่ง', 'อำนวย', 'ทองดี', 'สุพจน์', 'ประสิทธิ์', 'วีระ', 'เฉลิม', 'สง่า', 'ไพโรจน์'];
    const femaleFirst = ['สมศรี', 'บุญเรือน', 'มาลี', 'ประไพ', 'สุนีย์', 'ทองใบ', 'บุญมา', 'จำเนียร', 'ละเอียด', 'สมใจ', 'อุไร', 'วันเพ็ญ', 'ประนอม', 'สายใจ', 'บัวผัน', 'ลำดวน', 'พเยาว์', 'จันทร์เพ็ญ', 'สุดา', 'ราตรี'];
    const youngM = ['ธนากร', 'ภานุวัฒน์', 'กิตติพงษ์', 'ณัฐวุฒิ', 'อนุชา', 'ศุภชัย', 'วรวุฒิ', 'ชยพล', 'พีรพัฒน์', 'เอกชัย'];
    const youngF = ['กมลวรรณ', 'ศิริพร', 'ปวีณา', 'สุภาพร', 'นภัสสร', 'จิราพร', 'วิไลวรรณ', 'อรุณี', 'พิมพ์ชนก', 'ธิดารัตน์', 'กนกพร', 'ชลธิชา', 'ปิยะนุช', 'รัตนา', 'อัมพร', 'เบญจวรรณ'];
    const last = ['ใจดี', 'มีสุข', 'ศรีสวัสดิ์', 'บุญประเสริฐ', 'วงศ์ไทย', 'ทองคำ', 'แสงทอง', 'สุขสมบูรณ์', 'พรหมมา', 'รักษาวงศ์', 'เจริญผล', 'ชัยมงคล', 'นาคสวัสดิ์', 'ปัญญาดี', 'สมบูรณ์ชัย', 'กลิ่นหอม', 'อินทร์แก้ว', 'ศรีวิไล', 'คงมั่น', 'พึ่งบุญ', 'ยิ้มแย้ม', 'บุญยืน', 'แก้วมณี', 'ทรัพย์มาก'];
    const diseases = ['ความดันโลหิตสูง', 'เบาหวานชนิดที่ 2', 'ไขมันในเลือดสูง', 'ข้อเข่าเสื่อม', 'อัมพฤกษ์ซีกซ้าย', 'สมองเสื่อม (ระยะต้น)', 'พาร์กินสัน', 'โรคหัวใจขาดเลือด', 'ไตเสื่อมระยะ 3', 'ต้อกระจก'];
    const allergies = ['ไม่มี', 'ไม่มี', 'ไม่มี', 'Penicillin', 'Aspirin', 'Sulfa', 'Ibuprofen'];
    const meds = ['Amlodipine 5 mg', 'Metformin 500 mg', 'Simvastatin 20 mg', 'Aspirin 81 mg', 'Omeprazole 20 mg', 'Levodopa/Carbidopa', 'Donepezil 5 mg', 'Losartan 50 mg'];
    const diets = ['อาหารปกติ', 'อาหารอ่อน', 'อาหารลดเค็ม', 'อาหารเบาหวาน', 'อาหารปั่นทางสายยาง', 'อาหารลดไขมัน'];

    /* ---------- สาขา ---------- */
    const branchDefs = [
      { code: 'BR-001', name: 'สุขใจแคร์ สาขา A นนทบุรี', province: 'นนทบุรี', district: 'เมืองนนทบุรี', sub: 'บางกระสอ', lat: 13.8621, lng: 100.5144, open: daysAgo(1460),
        plan: [{ b: 'อาคาร 1', floors: [[['single', 2], ['double', 4], ['quad', 2]], [['single', 4], ['double', 2], ['quad', 1]]] }],
        occupy: 25, reserve: 1, maint: 1, unavail: 0 },
      { code: 'BR-002', name: 'สุขใจแคร์ สาขา B บางนา', province: 'กรุงเทพมหานคร', district: 'บางนา', sub: 'บางนาเหนือ', lat: 13.6683, lng: 100.6045, open: daysAgo(980),
        plan: [{ b: 'อาคาร A', floors: [[['quad', 2], ['double', 3], ['single', 2]], [['quad', 3], ['double', 2], ['single', 2]]] },
               { b: 'อาคาร B', floors: [[['quad', 2], ['double', 2], ['single', 4]]] }],
        occupy: 40, reserve: 2, maint: 1, unavail: 1 },
      { code: 'BR-003', name: 'สุขใจแคร์ สาขา C เชียงใหม่', province: 'เชียงใหม่', district: 'เมืองเชียงใหม่', sub: 'ช้างเผือก', lat: 18.8053, lng: 98.9852, open: daysAgo(540),
        plan: [{ b: 'อาคารหลัก', floors: [[['quad', 2], ['double', 2]], [['quad', 2], ['double', 2], ['single', 2]], [['quad', 1], ['double', 3], ['single', 4]]] }],
        occupy: 30, reserve: 1, maint: 0, unavail: 0 }
    ];
    const roomSpec = {
      single: { type: 'ห้องเดี่ยว', beds: 1, bedType: 'เตียงไฟฟ้า', price: 12000 },
      double: { type: 'ห้องคู่', beds: 2, bedType: 'เตียงไฟฟ้า', price: 8000 },
      quad: { type: 'ห้องรวม 4 เตียง', beds: 4, bedType: 'เตียงปรับมือหมุน', price: 5000 }
    };
    const branches = [], buildings = [], floors = [], rooms = [], beds = [];
    let bdN = 0, flN = 0, rmN = 0, bedN = 0;
    branchDefs.forEach((d, bi) => {
      const br = base({ id: id('br'), code: d.code, name: d.name, image: '', address: `${100 + bi * 23}/${bi + 5} หมู่ ${bi + 2} ถนนสุขใจ`, province: d.province, district: d.district, subdistrict: d.sub,
        lat: d.lat, lng: d.lng, phone: '02' + String(5550100 + bi * 111), email: `branch${String.fromCharCode(97 + bi)}@sukjaicare.example`, managerStaffId: null, openDate: d.open,
        openTime: '08:00', closeTime: '20:00', status: 'active', note: '' });
      branches.push(br);
      d.plan.forEach(pb => {
        const bd = base({ id: id('bd'), code: 'BD-' + String(++bdN).padStart(3, '0'), branchId: br.id, name: pb.b });
        buildings.push(bd);
        pb.floors.forEach((roomsDef, fi) => {
          const fl = base({ id: id('fl'), code: 'FL-' + String(++flN).padStart(3, '0'), branchId: br.id, buildingId: bd.id, name: 'ชั้น ' + (fi + 1), level: fi + 1, stationX: null, stationY: null });
          floors.push(fl);
          let rIndex = 0;
          roomsDef.forEach(([kind, count]) => {
            for (let k = 0; k < count; k++) {
              const sp = roomSpec[kind];
              rIndex++;
              const rm = base({ id: id('rm'), code: 'RM-' + String(++rmN).padStart(4, '0'), branchId: br.id, buildingId: bd.id, floorId: fl.id,
                name: `ห้อง ${fi + 1}${String(rIndex).padStart(2, '0')}`, type: sp.type, layoutX: null, layoutY: null, width: null, depth: null, rotation: null, doorSide: null });
              rooms.push(rm);
              for (let n = 0; n < sp.beds; n++) {
                beds.push(base({ id: id('bed'), code: 'BED-' + String(++bedN).padStart(4, '0'), branchId: br.id, roomId: rm.id, bedNo: String.fromCharCode(65 + n),
                  bedType: sp.bedType, price: sp.price, status: 'available', patientId: null, statusNote: '' }));
              }
            }
          });
        });
      });
    });

    /* ---------- แพ็กเกจและรายการบริการ ---------- */
    const pk = (code, name, line, careLevel, roomType, unit, price, includes) => base({ id: id('pkg'), code, name, businessLine: line, branchId: '', careLevel, roomType, unit, price, includes, effectiveDate: daysAgo(400), status: 'active' });
    const packages = [
      pk('PKG-001', 'ดูแลทั่วไป (ช่วยเหลือตัวเองได้)', 'residential', 'ช่วยเหลือตัวเองได้', 'ห้องรวม 4 เตียง', 'month', 22000, 'ห้องพัก อาหาร 3 มื้อ + ว่าง 2 มื้อ ดูแลกิจวัตรพื้นฐาน กิจกรรมประจำวัน'),
      pk('PKG-002', 'ดูแลใกล้ชิด (ช่วยเหลือบางส่วน)', 'residential', 'ช่วยเหลือบางส่วน', 'ห้องคู่', 'month', 30000, 'ทุกอย่างในแพ็กเกจทั่วไป + ช่วยอาบน้ำ แต่งตัว ป้อนอาหาร วัดสัญญาณชีพวันละ 2 ครั้ง'),
      pk('PKG-003', 'ดูแลผู้ป่วยติดเตียง', 'residential', 'ติดเตียง', 'ห้องคู่', 'month', 38000, 'พยาบาลดูแล 24 ชม. พลิกตัวทุก 2 ชม. ดูแลแผลกดทับ อาหารทางสายยาง'),
      pk('PKG-004', 'ห้องเดี่ยวพิเศษ (ดูแลใกล้ชิด)', 'residential', 'ช่วยเหลือบางส่วน', 'ห้องเดี่ยว', 'month', 45000, 'ห้องเดี่ยว ห้องน้ำในตัว + บริการแพ็กเกจดูแลใกล้ชิด'),
      pk('PKG-005', 'Home Care รายชั่วโมง', 'homecare', 'ช่วยเหลือบางส่วน', '', 'hour', 250, 'ผู้ดูแลไปดูแลที่บ้าน ขั้นต่ำ 4 ชม./ครั้ง'),
      pk('PKG-006', 'Home Care อยู่ประจำ (live-in)', 'homecare', 'ติดเตียง', '', 'month', 28000, 'ผู้ดูแลพักอาศัยที่บ้านลูกค้า 6 วัน/สัปดาห์')
    ];
    const pkgByLevel = { 'ช่วยเหลือตัวเองได้': packages[0], 'ช่วยเหลือบางส่วน': packages[1], 'ติดเตียง': packages[2] };
    const svc = (code, name, revenueType, unit, price) => base({ id: id('svc'), code, name, revenueType, unit, price, inventoryItemId: null, status: 'active' });
    const services = [
      svc('SVC-001', 'ผ้าอ้อมผู้ใหญ่', 'ค่าเวชภัณฑ์', 'pack', 450),
      svc('SVC-002', 'กายภาพบำบัด', 'ค่าบริการพิเศษ', 'visit', 600),
      svc('SVC-003', 'อาหารเสริมทางสายยาง', 'ค่าบริการพิเศษ', 'month', 3500),
      svc('SVC-004', 'ซักรีดพิเศษ', 'ค่าบริการพิเศษ', 'month', 1000),
      svc('SVC-005', 'ค่าเดินทาง Home Care', 'ค่าเดินทาง', 'visit', 200)
    ];

    /* ---------- พนักงาน ---------- */
    const staff = [];
    let empN = 0;
    const mkStaff = (br, position, overrides) => {
      const female = ['พยาบาล', 'ผู้ช่วยพยาบาล', 'แม่บ้าน'].includes(position) ? R() < 0.85 : R() < 0.55;
      const s = base(Object.assign({
        id: id('emp'), code: 'EMP-' + String(++empN).padStart(4, '0'), branchId: br.id, photo: '',
        prefix: female ? 'นางสาว' : 'นาย', firstName: female ? pick(youngF) : pick(youngM), lastName: pick(last),
        gender: female ? 'F' : 'M', position, employmentType: 'ประจำ', phone: phone(), address: `${int(1, 300)} ${br.district} ${br.province}`,
        startDate: daysAgo(int(60, 1400)), payType: 'monthly', rate: 0, otRate: 0, dayOff: pick(['อาทิตย์', 'จันทร์', 'พุธ', 'เสาร์']),
        license: '', licenseExpiry: '', homecareEnabled: false, skills: '', area: '', vehicle: '', hcRate: null, hcAllowance: null, status: 'active'
      }, overrides));
      staff.push(s); return s;
    };
    const salary = { 'ผู้จัดการสาขา': 45000, 'พยาบาล': 28000, 'ผู้ช่วยพยาบาล': 17000, 'ผู้ดูแลผู้สูงอายุ': 13500, 'แม่บ้าน': 11000, 'พนักงานครัว': 12000, 'ธุรการ': 15000, 'พนักงานขับรถ': 13000 };
    branches.forEach((br, bi) => {
      const nBeds = beds.filter(b => b.branchId === br.id).length;
      const plan = [['ผู้จัดการสาขา', 1], ['พยาบาล', 3], ['ผู้ช่วยพยาบาล', 3], ['ผู้ดูแลผู้สูงอายุ', Math.ceil(nBeds / 3.5)], ['แม่บ้าน', 2], ['พนักงานครัว', 1], ['ธุรการ', 1], ['พนักงานขับรถ', 1]];
      plan.forEach(([pos, n]) => {
        for (let i = 0; i < n; i++) {
          const o = { rate: salary[pos] + int(0, 6) * 500, otRate: pos === 'พยาบาล' ? 250 : 120 };
          if (pos === 'พยาบาล') Object.assign(o, { license: 'ใบประกอบวิชาชีพการพยาบาล', licenseExpiry: F.addDays(today, i === 0 && bi === 1 ? 25 : int(200, 1500)) });
          if (pos === 'ผู้ช่วยพยาบาล') Object.assign(o, { license: 'ประกาศนียบัตรผู้ช่วยพยาบาล', licenseExpiry: F.addDays(today, i === 1 && bi === 0 ? -10 : int(300, 1200)) });
          if (pos === 'ผู้ดูแลผู้สูงอายุ') {
            Object.assign(o, { payType: i % 3 === 2 ? 'daily' : 'monthly' });
            if (o.payType === 'daily') o.rate = 520;
            if (i < 2) Object.assign(o, { homecareEnabled: true, skills: 'ดูแลผู้สูงอายุ, วัดสัญญาณชีพ, ป้อนอาหารทางสายยาง', area: br.district, vehicle: 'จักรยานยนต์', hcRate: 120, hcAllowance: 150 });
          }
          if (pos === 'ผู้ดูแลผู้สูงอายุ' && i === 3 && bi === 2) o.status = 'leave';
          const s = mkStaff(br, pos, o);
          if (pos === 'ผู้จัดการสาขา') br.managerStaffId = s.id;
        }
      });
    });
    mkStaff(branches[0], 'ผู้ดูแลผู้สูงอายุ', { status: 'resigned', rate: 13000, startDate: daysAgo(900) });

    /* ---------- ผู้สูงอายุ / การเข้าพัก / สัญญา ---------- */
    const patients = [], admissions = [], contracts = [], history = [], approvals = [];
    let ptN = 0;
    const mkPatient = (br, o) => {
      const female = R() < 0.6;
      const level = pick(['ช่วยเหลือตัวเองได้', 'ช่วยเหลือตัวเองได้', 'ช่วยเหลือบางส่วน', 'ช่วยเหลือบางส่วน', 'ติดเตียง']);
      const dz = []; for (let i = 0; i < int(1, 3); i++) { const x = pick(diseases); if (!dz.includes(x)) dz.push(x); }
      const rel = pick(['บุตร', 'บุตรสาว', 'หลาน', 'คู่สมรส']);
      const p = base(Object.assign({
        id: id('pt'), code: 'PT-' + String(++ptN).padStart(5, '0'), branchId: br.id, photo: '', prefix: female ? 'นาง' : 'นาย',
        firstName: female ? pick(femaleFirst) : pick(maleFirst), lastName: pick(last), gender: female ? 'F' : 'M',
        birthDate: F.addDays(today, -int(65 * 365, 95 * 365)), nationalId: thaiId(), address: `${int(1, 400)}/${int(1, 99)} ${br.district} ${br.province}`,
        phone: R() < 0.5 ? phone() : '', emergencyName: `${pick(youngF.concat(youngM))} ${pick(last)} (${rel})`, emergencyPhone: phone(),
        primaryContact: rel, customerType: 'residential', status: 'waiting', homecareStatus: null, bedId: null, admitDate: null, dischargeDate: null,
        careLevel: level, diseases: dz.join(', '), drugAllergies: pick(allergies), regularMeds: [pick(meds), pick(meds)].filter((v, i, a) => a.indexOf(v) === i).join(', '),
        treatmentHistory: R() < 0.4 ? 'เคยผ่าตัดเปลี่ยนข้อเข่า' : '', dietRestrictions: level === 'ติดเตียง' ? 'อาหารปั่นทางสายยาง' : pick(diets),
        selfCareLevel: level, illnessHistory: R() < 0.3 ? 'เคยหกล้ม สะโพกร้าว' : '', specialCare: level === 'ติดเตียง' ? 'พลิกตัวทุก 2 ชม. ดูแลแผลกดทับ' : '',
        consent: true, consentDate: daysAgo(int(10, 700)), note: ''
      }, o));
      patients.push(p); return p;
    };
    const adm = (p, type, date, extra) => admissions.push(base(Object.assign({ id: id('adm'), code: '', type, patientId: p.id, branchId: p.branchId, date, note: '' }, extra)));
    const mkContract = (p, pkg, start, o) => {
      const c = base(Object.assign({
        id: id('ct'), code: '', patientId: p.id, branchId: p.branchId, businessLine: pkg.businessLine, packageId: pkg.id,
        standardPrice: pkg.price, agreedPrice: pkg.price, priceReason: '', discountType: 'none', discountValue: 0, addons: [], deposit: pkg.businessLine === 'residential' ? pkg.price : 0,
        billingCycle: pkg.unit === 'hour' ? 'per_visit' : 'monthly', billingDay: 1, creditDays: 7,
        payerName: p.emergencyName.replace(/ \(.*\)$/, ''), payerRelation: p.primaryContact, payerPhone: p.emergencyPhone, payerAddress: p.address,
        startDate: start, endDate: '', status: 'active', contractVersion: 1, note: '', approvedBy: '', approvedAt: ''
      }, o));
      contracts.push(c); return c;
    };

    let customCount = 0, addonCount = 0, histCount = 0, pendingCount = 0;
    branchDefs.forEach((d, bi) => {
      const br = branches[bi];
      const bBeds = beds.filter(b => b.branchId === br.id);
      const order = bBeds.slice().sort(() => R() - 0.5);
      let k = 0;
      for (let i = 0; i < d.occupy; i++) {
        const bed = order[k++];
        const p = mkPatient(br, {});
        const admitDate = daysAgo(int(20, 700));
        Object.assign(p, { status: i === 3 || (bi === 1 && i === 10) ? 'home_leave' : 'admitted', bedId: bed.id, admitDate });
        bed.status = 'occupied'; bed.patientId = p.id;
        adm(p, 'admit', admitDate, { bedId: bed.id, toBedId: bed.id });
        if (p.status === 'home_leave') adm(p, 'home_leave', daysAgo(3), { bedId: bed.id, note: 'กลับบ้านช่วงเทศกาล' });
        const pkg = bed && rooms.find(r => r.id === bed.roomId).type === 'ห้องเดี่ยว' && p.careLevel !== 'ติดเตียง' ? packages[3] : pkgByLevel[p.careLevel];
        const o = {};
        if (customCount < 7 && i % 6 === 1) { o.agreedPrice = Math.round(pkg.price * 0.95 / 100) * 100; o.priceReason = pick(['ลูกค้าเก่า (ต่อสัญญา)', 'พี่น้องเข้าพักพร้อมกัน', 'ส่วนลดชำระล่วงหน้า 6 เดือน']); customCount++; }
        if (addonCount < 5 && i % 7 === 2) { o.addons = [{ serviceItemId: services[0].id, name: services[0].name, qty: 4, unitPrice: 450, frequency: 'monthly' }].concat(i % 2 ? [{ serviceItemId: services[1].id, name: services[1].name, qty: 4, unitPrice: 550, frequency: 'monthly' }] : []); addonCount++; }
        const c = mkContract(p, pkg, admitDate, o);
        if (histCount < 3 && i % 9 === 4) {
          const oldP = c.agreedPrice - 1000;
          history.push(base({ id: id('hist'), contractId: c.id, field: 'agreedPrice', oldValue: oldP, newValue: c.agreedPrice, effectiveDate: daysAgo(int(10, 90)), reason: 'ปรับราคาประจำปีตามประกาศ', status: 'applied', by: 'ผู้ดูแลระบบ', at: now }));
          c.contractVersion = 2; histCount++;
        }
      }
      // จองเตียง
      for (let i = 0; i < d.reserve; i++) {
        const bed = order[k++];
        const p = mkPatient(br, { status: 'reserved', bedId: bed.id });
        bed.status = 'reserved'; bed.patientId = p.id;
        adm(p, 'reserve', daysAgo(int(1, 6)), { bedId: bed.id, toBedId: bed.id });
        const pkg = pkgByLevel[p.careLevel];
        const disc = pendingCount < 2;
        const c = mkContract(p, pkg, F.addDays(today, int(3, 10)), disc ? { agreedPrice: Math.round(pkg.price * 0.85 / 100) * 100, priceReason: 'โปรโมชันเปิดสาขา / ต่อรองราคา', status: 'pending' } : {});
        if (disc) {
          pendingCount++;
          approvals.push(base({ id: id('apv'), code: '', docType: 'contract', docId: c.id, historyId: null, branchId: br.id,
            title: `สัญญา {ct} ${p.firstName} ${p.lastName} — ส่วนลด 15.0%`, amount: c.agreedPrice, status: 'pending', requestedBy: 'ผู้จัดการสาขา', requestedAt: now }));
        }
      }
      for (let i = 0; i < d.maint; i++) { const b = order[k++]; b.status = 'maintenance'; b.statusNote = 'ซ่อมมอเตอร์ปรับระดับเตียง'; }
      for (let i = 0; i < d.unavail; i++) { const b = order[k++]; b.status = 'unavailable'; b.statusNote = 'รอเปลี่ยนที่นอนลม'; }
      // รอเข้าพัก
      for (let i = 0; i < (bi === 1 ? 2 : 1); i++) mkPatient(br, { status: 'waiting' });
      // จำหน่ายออก
      for (let i = 0; i < (bi === 2 ? 1 : 3); i++) {
        const p = mkPatient(br, {});
        const a = daysAgo(int(200, 600)), dd = F.addDays(a, int(60, 180));
        const bed = pick(bBeds);
        Object.assign(p, { status: 'discharged', admitDate: a, dischargeDate: dd });
        adm(p, 'admit', a, { bedId: bed.id, toBedId: bed.id });
        adm(p, 'discharge', dd, { bedId: bed.id, note: pick(['ครอบครัวรับกลับไปดูแลเอง', 'ย้ายไปอยู่กับบุตรต่างจังหวัด', 'ส่งต่อโรงพยาบาลระยะยาว']) });
        mkContract(p, pkgByLevel[p.careLevel], a, { status: 'ended', endDate: dd, endReason: 'จำหน่ายออก' });
      }
      // ลูกค้า Home Care
      for (let i = 0; i < (bi === 1 ? 4 : 2); i++) {
        const p = mkPatient(br, { customerType: 'homecare', status: null, homecareStatus: i === 3 ? 'paused' : 'active' });
        const pkg = p.careLevel === 'ติดเตียง' ? packages[5] : packages[4];
        mkContract(p, pkg, daysAgo(int(15, 200)), { deposit: 0, billingCycle: pkg.unit === 'hour' ? 'per_visit' : 'monthly',
          addons: pkg.unit === 'hour' ? [{ serviceItemId: services[4].id, name: services[4].name, qty: 1, unitPrice: 200, frequency: 'per_use' }] : [] });
      }
    });
    // สัญญาที่ใกล้สิ้นสุด 1 ฉบับ (ทดสอบแจ้งเตือน)
    const endSoon = contracts.find(c => c.status === 'active' && c.businessLine === 'homecare');
    if (endSoon) endSoon.endDate = F.addDays(today, 18);

    /* ---------- ผู้ใช้งานทดลอง ---------- */
    const mgr = bi => staff.find(s => s.id === branches[bi].managerStaffId);
    const carer = bi => staff.find(s => s.branchId === branches[bi].id && s.position === 'ผู้ดูแลผู้สูงอายุ');
    const nurse = bi => staff.find(s => s.branchId === branches[bi].id && s.position === 'พยาบาล');
    const mkUser = (username, displayName, role, branchId, staffId, approvalLimit) => base({ id: id('usr'), username, displayName, role, branchId: branchId || '', staffId: staffId || '', approvalLimit: approvalLimit || 0, status: 'active', photo: '' });
    const users = [
      mkUser('admin', 'ผู้ดูแลระบบ (Super Admin)', 'super_admin', '', '', 10000000),
      mkUser('hq', 'คุณวิภาวดี (สำนักงานใหญ่)', 'head_office', '', '', 1000000)
    ];
    branches.forEach((br, bi) => {
      const m = mgr(bi);
      users.push(mkUser('manager' + String.fromCharCode(97 + bi), `${m.firstName} ${m.lastName} (ผจก. ${br.code})`, 'branch_manager', br.id, m.id, 50000));
    });
    [0, 1].forEach(bi => {
      const c = carer(bi);
      users.push(mkUser('carer' + String.fromCharCode(97 + bi), `${c.firstName} ${c.lastName} (ผู้ดูแล ${branches[bi].code})`, 'staff', branches[bi].id, c.id, 0));
    });
    const n0 = nurse(0);
    users.push(mkUser('nursea', `${n0.firstName} ${n0.lastName} (พยาบาล BR-001)`, 'staff', branches[0].id, n0.id, 0));

    /* ---------- บันทึก ---------- */
    S.clearAll(true);
    S.numberByDate('admissions', admissions); S.numberByDate('patient_contracts', contracts); S.numberByDate('approvals', approvals);
    approvals.forEach(a => { a.title = a.title.replace('{ct}', contracts.find(c => c.id === a.docId).code); });
    const put = (c, arr) => S.replaceAll(c, arr);
    put('branches', branches); put('buildings', buildings); put('floors', floors); put('rooms', rooms); put('beds', beds);
    put('packages', packages); put('service_items', services); put('staff', staff); put('patients', patients);
    put('admissions', admissions); put('patient_contracts', contracts); put('contract_history', history); put('approvals', approvals);
    put('users', users); put('audit_log', []);
    localStorage.setItem(S.PREFIX + 'settings', JSON.stringify(Object.assign({}, S.DEFAULT_SETTINGS, { seededAt: now })));
    S.audit('seed', 'system', null, 'สร้างข้อมูลตัวอย่าง (Demo Data)');
    const sess = S.session();
    if (sess && !users.some(u => u.id === sess.userId)) S.setSession(null);
    S.notify('*');
  };

  E.seed = SD;
})(window.ECEMS);
