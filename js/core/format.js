/* ECEMS — รูปแบบการแสดงผล, ตรวจสอบข้อมูล และป้ายสถานะกลาง */
window.ECEMS = window.ECEMS || {};
(function (E) {
  'use strict';
  const pad = n => String(n).padStart(2, '0');
  const F = {};

  F.esc = s => s == null ? '' : String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const moneyFmt = new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const intFmt = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 0 });
  F.money = n => (n == null || n === '' || !isFinite(n)) ? '–' : moneyFmt.format(Number(n));
  F.baht = n => (n == null || n === '' || !isFinite(n)) ? '–' : moneyFmt.format(Number(n)) + ' ฿';
  F.int = n => (n == null || n === '' || !isFinite(n)) ? '–' : intFmt.format(Math.round(Number(n)));
  F.pct = (n, d = 1) => (n == null || !isFinite(n)) ? '–' : Number(n).toFixed(d) + '%';
  F.round2 = n => Math.round((Number(n) || 0) * 100) / 100;

  F.toISO = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  F.today = () => F.toISO(new Date());
  F.parseISO = s => {
    if (!s) return null;
    const p = String(s).slice(0, 10).split('-').map(Number);
    if (p.length !== 3 || p.some(isNaN)) return null;
    return new Date(p[0], p[1] - 1, p[2]);
  };
  F.addDays = (iso, n) => { const d = F.parseISO(iso); d.setDate(d.getDate() + n); return F.toISO(d); };
  F.addMonths = (iso, n) => { const d = F.parseISO(iso); d.setMonth(d.getMonth() + n); return F.toISO(d); };
  F.daysBetween = (a, b) => Math.round((F.parseISO(b) - F.parseISO(a)) / 86400000);
  F.isValidDate = s => { const d = F.parseISO(s); return !!d && !isNaN(d) && F.toISO(d) === String(s).slice(0, 10); };
  F.era = () => (E.store && E.store.settings().dateEra) || 'ce';
  F.date = iso => {
    const d = F.parseISO(iso);
    if (!d || isNaN(d)) return '–';
    return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + (d.getFullYear() + (F.era() === 'be' ? 543 : 0));
  };
  F.dateTime = ts => {
    if (!ts) return '–';
    const d = new Date(ts);
    if (isNaN(d)) return '–';
    return F.date(F.toISO(d)) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  };
  F.age = birth => {
    const b = F.parseISO(birth);
    if (!b) return null;
    const n = new Date();
    let a = n.getFullYear() - b.getFullYear();
    if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
    return a;
  };

  const digits = v => String(v || '').replace(/\D/g, '');
  F.validThaiId = id => {
    const s = digits(id);
    if (!/^\d{13}$/.test(s)) return false;
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += Number(s[i]) * (13 - i);
    return (11 - (sum % 11)) % 10 === Number(s[12]);
  };
  F.formatId = id => { const s = digits(id); return s.length === 13 ? `${s[0]}-${s.slice(1, 5)}-${s.slice(5, 10)}-${s.slice(10, 12)}-${s[12]}` : (id || '–'); };
  F.maskId = id => { const s = digits(id); return s.length === 13 ? `${s[0]}-xxxx-xxxxx-${s.slice(10, 12)}-${s[12]}` : (s ? 'x'.repeat(s.length) : '–'); };
  F.validPhone = p => /^0\d{8,9}$/.test(String(p || '').replace(/[\s-]/g, ''));
  F.validEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || ''));
  F.initials = name => String(name || '').trim().split(/\s+/).filter(Boolean).map(w => w[0] + '.').join(' ');
  F.fullName = p => p ? [p.prefix, p.firstName, p.lastName].filter(Boolean).join(' ').replace(/^(นาย|นาง|นางสาว) /, '$1') : '–';
  F.personName = p => p ? [p.firstName, p.lastName].filter(Boolean).join(' ') : '–';

  /* ---------- ป้ายสถานะกลาง ---------- */
  const L = {};
  L.bedStatus = {
    available: ['ว่าง', 'success'], reserved: ['จองแล้ว', 'info'], occupied: ['มีผู้ใช้งาน', 'teal'],
    maintenance: ['ปิดปรับปรุง', 'muted'], unavailable: ['ไม่พร้อมใช้งาน', 'danger']
  };
  L.patientStatus = {
    waiting: ['รอเข้าพัก', 'warn'], reserved: ['จองเตียง', 'info'], admitted: ['เข้าพัก', 'success'],
    home_leave: ['กลับบ้านชั่วคราว', 'purple'], discharged: ['จำหน่ายออก', 'muted']
  };
  L.homecareStatus = { active: ['ใช้บริการ Home Care', 'teal'], paused: ['พักบริการชั่วคราว', 'warn'], ended: ['สิ้นสุดบริการ', 'muted'] };
  L.contractStatus = { draft: ['ร่าง', 'muted'], pending: ['รออนุมัติ', 'warn'], active: ['มีผล', 'success'], ended: ['สิ้นสุด', 'muted'], cancelled: ['ยกเลิก', 'danger'] };
  L.approvalStatus = { pending: ['รออนุมัติ', 'warn'], approved: ['อนุมัติแล้ว', 'success'], rejected: ['ไม่อนุมัติ', 'danger'], cancelled: ['ยกเลิก', 'muted'] };
  L.branchStatus = { active: ['เปิดดำเนินงาน', 'success'], inactive: ['ปิดใช้งาน', 'muted'] };
  L.staffStatus = { active: ['ทำงาน', 'success'], leave: ['ลางาน', 'warn'], resigned: ['ลาออก', 'muted'] };
  L.userStatus = { active: ['ใช้งาน', 'success'], disabled: ['ระงับ', 'muted'] };
  L.businessLine = { residential: 'ดูแลในศูนย์', homecare: 'บริการนอกสถานที่' };
  L.customerType = { residential: 'ดูแลในศูนย์', homecare: 'บริการนอกสถานที่', both: 'ทั้งสองแบบ' };
  L.roles = { super_admin: 'Super Admin', head_office: 'สำนักงานใหญ่', branch_manager: 'ผู้จัดการสาขา', staff: 'พนักงาน' };
  L.selfCare = ['ช่วยเหลือตัวเองได้', 'ช่วยเหลือบางส่วน', 'ติดเตียง'];
  L.positions = ['ผู้จัดการสาขา', 'พยาบาล', 'ผู้ช่วยพยาบาล', 'ผู้ดูแลผู้สูงอายุ', 'แม่บ้าน', 'พนักงานครัว', 'ธุรการ', 'พนักงานขับรถ', 'อื่น ๆ'];
  L.employmentType = ['ประจำ', 'สัญญาจ้าง', 'พาร์ทไทม์'];
  L.payType = { monthly: 'รายเดือน', daily: 'รายวัน', hourly: 'รายชั่วโมง' };
  L.unit = { month: 'เดือน', day: 'วัน', hour: 'ชั่วโมง', shift: 'กะ', visit: 'ครั้ง', piece: 'ชิ้น', pack: 'ห่อ' };
  L.frequency = { monthly: 'ทุกเดือน', per_use: 'ตามการใช้จริง' };
  L.billingCycle = { monthly: 'รายเดือน', weekly: 'รายสัปดาห์', per_visit: 'รายงาน/รายครั้ง' };
  L.discountType = { none: 'ไม่มี', percent: 'เปอร์เซ็นต์ (%)', amount: 'จำนวนเงิน (บาท)' };
  L.roomTypes = ['ห้องเดี่ยว', 'ห้องคู่', 'ห้องรวม 4 เตียง', 'ห้องพิเศษ VIP', 'ห้องแยกโรค'];
  L.bedTypes = ['เตียงไฟฟ้า', 'เตียงปรับมือหมุน', 'เตียงธรรมดา'];
  L.gender = { M: 'ชาย', F: 'หญิง' };
  L.admissionType = {
    reserve: 'จองเตียง', cancel_reserve: 'ยกเลิกการจอง', admit: 'รับเข้าพัก', move: 'ย้ายเตียง', transfer: 'ย้ายสาขา',
    home_leave: 'กลับบ้านชั่วคราว', return: 'กลับเข้าพัก', discharge: 'จำหน่ายออก'
  };
  L.revenueType = ['ค่าดูแลรายเดือน', 'ค่าห้องพัก', 'ค่าบริการรายวัน', 'ค่าบริการพิเศษ', 'ค่ายา', 'ค่าเวชภัณฑ์', 'ค่าบริการนอกสถานที่', 'ค่าเดินทาง', 'อื่น ๆ'];
  /* ---------- Phase 2 ---------- */
  L.unit = Object.assign(L.unit, { tablet: 'เม็ด', bottle: 'ขวด', tube: 'หลอด', kg: 'กก.', g: 'กรัม', l: 'ลิตร', ml: 'มล.', box: 'กล่อง', bag: 'ถุง', serving: 'ที่', egg: 'ฟอง', bunch: 'กำ', roll: 'ม้วน', set: 'ชุด', ream: 'รีม', can: 'กระป๋อง', capsule: 'แคปซูล', fruit: 'ผล' });
  L.careRecordType = {
    care: ['การดูแลทั่วไป', 'teal'], task: ['ตามตารางการดูแล', 'success'], meal: ['การรับประทานอาหาร', 'info'], activity: ['กิจกรรมประจำวัน', 'purple'],
    excretion: ['การขับถ่าย', 'muted'], incident: ['เหตุการณ์ผิดปกติ', 'danger'], referral: ['ส่งต่อโรงพยาบาล', 'warn']
  };
  L.medAdminStatus = { given: ['ให้ยาแล้ว', 'success'], missed: ['ไม่ได้ให้ยา', 'danger'], refused: ['ผู้สูงอายุปฏิเสธ', 'warn'], held: ['งดยาตามแพทย์สั่ง', 'muted'] };
  L.medOrderStatus = { active: ['ใช้อยู่', 'success'], paused: ['พักยา', 'warn'], stopped: ['หยุดยา', 'muted'] };
  L.drugType = ['ยาเม็ด', 'ยาแคปซูล', 'ยาน้ำ', 'ยาฉีด', 'ยาทา', 'ยาหยอด', 'ยาพ่น', 'อื่น ๆ'];
  L.drugRoute = ['รับประทาน', 'ทางสายยาง', 'ฉีด', 'ทาภายนอก', 'หยอดตา', 'พ่นสูด', 'อมใต้ลิ้น'];
  L.shiftType = { morning: ['เช้า', 'info'], afternoon: ['บ่าย', 'warn'], night: ['ดึก', 'purple'], off: ['หยุด', 'muted'], leave: ['ลา', 'danger'] };
  L.shiftShort = { morning: 'ช', afternoon: 'บ', night: 'ด', off: 'ห', leave: 'ล' };
  L.visitStatus = {
    scheduled: ['นัดหมาย', 'info'], confirmed: ['ยืนยันแล้ว', 'teal'], traveling: ['กำลังเดินทาง', 'purple'], in_service: ['กำลังให้บริการ', 'warn'],
    completed: ['เสร็จสิ้น', 'success'], cancelled_client: ['ยกเลิกโดยลูกค้า', 'muted'], cancelled_center: ['ยกเลิกโดยศูนย์', 'muted'], no_show: ['พนักงานไม่มาปฏิบัติงาน', 'danger']
  };
  L.equipmentStatus = { active: ['ใช้งาน', 'success'], broken: ['ชำรุด', 'danger'], repair: ['ส่งซ่อม', 'warn'], disposed: ['จำหน่ายออก', 'muted'] };
  L.equipmentTypes = ['เตียงผู้ป่วย', 'รถเข็น', 'เครื่องวัดความดัน', 'เครื่องวัดออกซิเจน', 'เครื่องผลิตออกซิเจน', 'เครื่องดูดเสมหะ', 'ที่นอนลม', 'อุปกรณ์ช่วยเดิน', 'เครื่องชั่งน้ำหนัก', 'อื่น ๆ'];
  L.equipmentLogType = { repair: ['ซ่อม', 'warn'], maintenance: ['บำรุงรักษา', 'info'], transfer: ['โอนย้าย', 'purple'], status: ['เปลี่ยนสถานะ', 'muted'] };
  L.invCategory = ['อาหารและวัตถุดิบ', 'ยา', 'เวชภัณฑ์', 'อุปกรณ์ทำความสะอาด', 'ของใช้ประจำวัน', 'วัสดุสำนักงาน', 'อื่น ๆ'];
  L.moveType = { in: ['รับเข้า', 'success'], out: ['เบิกออก', 'warn'], use: ['ใช้ (ยา/อาหาร)', 'info'], transfer_out: ['โอนออก', 'purple'], transfer_in: ['โอนเข้า', 'teal'], adjust: ['ปรับยอด', 'muted'] };
  L.mealType = { breakfast: 'อาหารเช้า', lunch: 'อาหารกลางวัน', dinner: 'อาหารเย็น', snack: 'อาหารว่าง' };
  L.dietTypes = ['อาหารปกติ', 'อาหารอ่อน', 'อาหารลดเค็ม', 'อาหารเบาหวาน', 'อาหารปั่นทางสายยาง', 'อาหารลดไขมัน'];
  L.portion = { all: ['ทานหมด', 'success'], most: ['เกือบหมด', 'success'], half: ['ครึ่งหนึ่ง', 'warn'], little: ['ทานน้อย', 'warn'], none: ['ไม่ทาน', 'danger'], tube: ['ทางสายยาง', 'info'] };
  L.expenseCategory = ['ค่าแรงพนักงาน', 'ค่าอุปกรณ์', 'ค่าอาหาร', 'ค่ายาและเวชภัณฑ์', 'ค่าทำความสะอาด', 'ค่าอาคารและสาธารณูปโภค', 'ค่าใช้จ่ายอื่น ๆ'];
  L.hcSkill = ['ผู้ดูแลผู้สูงอายุ', 'ผู้ช่วยพยาบาล', 'พยาบาล'];
  /* --- Phase 3 --- */
  L.prStatus = { draft: ['ร่าง', 'muted'], pending: ['รออนุมัติ', 'warn'], approved: ['อนุมัติแล้ว', 'success'], rejected: ['ไม่อนุมัติ', 'danger'], ordered: ['ออก PO แล้ว', 'teal'], cancelled: ['ยกเลิก', 'muted'] };
  L.poStatus = { draft: ['ร่าง', 'muted'], pending: ['รออนุมัติ', 'warn'], approved: ['อนุมัติแล้ว (รอส่ง)', 'info'], ordered: ['สั่งซื้อแล้ว', 'teal'], partial: ['รับบางส่วน', 'purple'], received: ['รับครบแล้ว', 'success'], closed: ['ปิด PO', 'muted'], cancelled: ['ยกเลิก', 'muted'] };
  L.docStatus = { draft: ['Draft', 'muted'], pending: ['Pending Approval', 'warn'], approved: ['Approved', 'success'], rejected: ['Rejected', 'danger'], cancelled: ['Cancelled', 'muted'] };
  L.docType = { purchase_request: 'ใบขอซื้อ', purchase_order: 'ใบสั่งซื้อ', stock_issue: 'ใบเบิกสินค้า', invoice: 'ใบแจ้งหนี้', receipt: 'ใบเสร็จ', expense: 'เอกสารค่าใช้จ่าย', staff: 'เอกสารพนักงาน', patient: 'เอกสารผู้สูงอายุ', contract: 'สัญญาบริการ', contract_price_change: 'การปรับราคาสัญญา', homecare: 'ใบงานนอกสถานที่', emergency: 'รายงานเหตุฉุกเฉิน', quality: 'เอกสารคุณภาพ', other: 'อื่น ๆ' };
  L.supplierCategory = ['ยา', 'เวชภัณฑ์', 'อาหารและวัตถุดิบ', 'อุปกรณ์ทำความสะอาด', 'ของใช้ประจำวัน', 'วัสดุสำนักงาน', 'เครื่องมือแพทย์', 'งานซ่อมบำรุง', 'บริการภายนอก', 'สาธารณูปโภค', 'อื่น ๆ'];
  L.paymentTerms = ['เงินสด', 'เครดิต 7 วัน', 'เครดิต 15 วัน', 'เครดิต 30 วัน', 'เครดิต 45 วัน', 'เครดิต 60 วัน'];
  L.hospitalType = ['โรงพยาบาลรัฐ', 'โรงพยาบาลเอกชน', 'โรงพยาบาลมหาวิทยาลัย', 'คลินิก', 'ศูนย์บริการสาธารณสุข'];
  L.hospitalService = ['ห้องฉุกเฉิน 24 ชม.', 'ICU', 'อายุรกรรม', 'ศัลยกรรม', 'ออร์โธปิดิกส์', 'ระบบประสาท', 'โรคหัวใจ', 'ไตเทียม', 'กายภาพบำบัด', 'รถพยาบาล'];
  L.linkRole = { primary: ['โรงพยาบาลหลัก', 'teal'], backup: ['โรงพยาบาลสำรอง', 'info'], other: ['อื่น ๆ', 'muted'] };
  L.emergencyType = ['หกล้ม/บาดเจ็บ', 'หายใจลำบาก', 'หมดสติ/ซึมลง', 'เจ็บหน้าอก', 'ไข้สูง/ติดเชื้อ', 'ความดันผิดปกติ', 'น้ำตาลในเลือดผิดปกติ', 'สำลัก', 'ชัก', 'เลือดออก', 'อื่น ๆ'];
  L.severity = { low: ['เล็กน้อย', 'info'], medium: ['ปานกลาง', 'warn'], high: ['รุนแรง', 'danger'], critical: ['วิกฤต', 'danger'] };
  /* --- Phase 4 --- */
  L.invoiceStatus = { unpaid: ['ยังไม่ชำระ', 'warn'], partial: ['ชำระบางส่วน', 'purple'], paid: ['ชำระแล้ว', 'success'], cancelled: ['ยกเลิก (Void)', 'muted'] };
  L.invoiceKind = { period: 'ประจำงวด', oneoff: 'เฉพาะครั้ง' };
  L.expenseStatus = { draft: ['ร่าง', 'muted'], pending: ['รออนุมัติ', 'warn'], approved: ['อนุมัติแล้ว', 'success'], rejected: ['ไม่อนุมัติ', 'danger'], cancelled: ['ยกเลิก (Void)', 'muted'] };
  L.payrollStatus = { draft: ['ร่าง / ตรวจแก้', 'muted'], pending: ['รออนุมัติ', 'warn'], approved: ['อนุมัติแล้ว', 'success'], rejected: ['ไม่อนุมัติ', 'danger'], cancelled: ['ยกเลิก', 'muted'] };
  L.depositType = { receive: ['รับเงินมัดจำ', 'teal'], apply: ['หักชำระใบแจ้งหนี้', 'info'], refund: ['คืนเงินมัดจำ', 'purple'] };
  L.expenseLine = { residential: 'ดูแลในศูนย์', homecare: 'บริการนอกสถานที่', central: 'ส่วนกลาง (สำนักงานใหญ่)' };
  L.emergencyStatus = { open: ['กำลังดำเนินการ', 'warn'], referred: ['ส่งต่อโรงพยาบาล', 'purple'], closed: ['ปิดเหตุ', 'success'] };
  L.emergencyOutcome = { treated_onsite: 'ดูแลที่ศูนย์/บ้าน หายเป็นปกติ', referred_returned: 'ส่งต่อ รพ. และกลับมาแล้ว', hospitalized: 'รักษาตัวใน รพ.', transferred: 'ย้ายไปสถานพยาบาลอื่น', other: 'อื่น ๆ' };
  L.transport = ['รถของศูนย์', 'รถพยาบาลของโรงพยาบาล', 'สายด่วน 1669', 'รถญาติ', 'อื่น ๆ'];
  L.qualityCategory = { cleanliness: 'ความสะอาด', equipment: 'อุปกรณ์', safety: 'ความปลอดภัย', food: 'คุณภาพอาหาร', care: 'คุณภาพการดูแล' };
  L.complaintType = { complaint: ['ข้อร้องเรียน', 'danger'], incident: ['เหตุการณ์ผิดปกติ', 'warn'], finding: ['ข้อบกพร่องจากการตรวจ', 'purple'], suggestion: ['ข้อเสนอแนะ', 'info'] };
  L.complaintStatus = { open: ['รับเรื่อง', 'danger'], in_progress: ['กำลังแก้ไข', 'warn'], resolved: ['แก้ไขแล้ว รอติดตามผล', 'info'], closed: ['ปิดเรื่อง (ติดตามผลแล้ว)', 'success'], cancelled: ['ยกเลิก', 'muted'] };
  L.complaintSource = ['ญาติ', 'ผู้สูงอายุ', 'พนักงาน', 'ตรวจภายใน', 'หน่วยงานภายนอก', 'ลูกค้า Home Care'];
  L.weekday = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
  L.weekdayFull = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  /* Phase 5 — ชื่อภาษาไทยสำหรับ Audit Log */
  L.auditAction = { create: 'เพิ่ม', update: 'แก้ไข', delete: 'ลบ', cancel: 'ยกเลิก', close: 'ปิด', payment: 'รับชำระ', login: 'เข้าสู่ระบบ', logout: 'ออกจากระบบ',
    view_health: 'เปิดดูข้อมูลสุขภาพ', view_id: 'เปิดดูเลขประจำตัวประชาชน', export: 'Export/พิมพ์', backup: 'สำรองข้อมูล', restore: 'กู้คืนข้อมูล', seed: 'สร้างข้อมูลตัวอย่าง', copy: 'คัดลอก',
    generate: 'สร้างอัตโนมัติ', transfer: 'โอนย้าย', auto_assign: 'จัดงานอัตโนมัติ', use: 'ใช้สินค้า', issue: 'เบิกสินค้า', approve: 'อนุมัติ', reject: 'ไม่อนุมัติ', void: 'ยกเลิก (Void)' };
  L.collectionName = { system: 'ระบบ', reports: 'รายงาน', branches: 'สาขา', buildings: 'อาคาร', floors: 'ชั้น', rooms: 'ห้อง', beds: 'เตียง', patients: 'ผู้สูงอายุ',
    admissions: 'การเข้าพัก/ย้าย', packages: 'แพ็กเกจ', service_items: 'รายการบริการ', patient_contracts: 'สัญญาบริการ', contract_history: 'ประวัติสัญญา', approvals: 'การอนุมัติ',
    staff: 'พนักงาน', users: 'ผู้ใช้งาน', audit_log: 'Audit Log', care_plans: 'แผนการดูแล', care_records: 'บันทึกการดูแล', vitals: 'สัญญาณชีพ', medications: 'คำสั่งยา',
    med_admins: 'การให้ยา', shifts: 'ตารางเวร', shift_swaps: 'แลกเวร', care_assignments: 'มอบหมายผู้ดูแล', service_locations: 'สถานที่ Home Care', homecare_visits: 'งาน Home Care',
    equipment: 'อุปกรณ์', equipment_logs: 'ประวัติอุปกรณ์', inventory_items: 'สินค้าคงคลัง', stock_movements: 'เคลื่อนไหวสต็อก', menu_items: 'เมนูอาหาร', meal_plans: 'แผนอาหาร',
    expenses: 'ค่าใช้จ่าย', suppliers: 'ผู้จำหน่าย', purchase_requests: 'ใบขอซื้อ', purchase_orders: 'ใบสั่งซื้อ', hospitals: 'โรงพยาบาล', branch_hospitals: 'เครือข่ายโรงพยาบาล',
    emergencies: 'เหตุฉุกเฉิน', quality_templates: 'แบบตรวจคุณภาพ', quality_checks: 'ผลตรวจคุณภาพ', complaints: 'ข้อร้องเรียน', documents: 'เอกสาร', revenue: 'ใบแจ้งหนี้/รับชำระ',
    deposits: 'เงินมัดจำ', payroll: 'เงินเดือน', budget: 'งบประมาณ', settings: 'ตั้งค่าระบบ' };
  F.labels = L;

  /* เวลา */
  F.nowTime = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  F.toMin = t => { if (!t) return null; const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
  F.fromMin = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
  F.isTime = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(t || ''));
  F.localISO = d => F.toISO(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  F.hours = h => (h == null || !isFinite(h)) ? '–' : (Math.round(h * 100) / 100).toLocaleString('th-TH') + ' ชม.';
  F.monthName = iso => { const d = F.parseISO(iso); return d ? d.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' }) : '–'; };
  F.weekdayOf = iso => { const d = F.parseISO(iso); return d ? d.getDay() : null; };
  F.daysInMonth = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };

  F.badge = (text, tone) => `<span class="badge tone-${tone || 'muted'}">${F.esc(text)}</span>`;
  F.statusBadge = (map, key) => {
    const v = L[map] && L[map][key];
    return v ? (Array.isArray(v) ? F.badge(v[0], v[1]) : F.badge(v, 'muted')) : (key ? F.badge(key, 'muted') : '–');
  };
  F.statusText = (map, key) => { const v = L[map] && L[map][key]; return v ? (Array.isArray(v) ? v[0] : v) : (key || ''); };
  F.options = obj => Array.isArray(obj)
    ? obj.map(v => ({ value: v, label: v }))
    : Object.entries(obj).map(([value, l]) => ({ value, label: Array.isArray(l) ? l[0] : l }));

  E.fmt = F;
})(window.ECEMS);
