/* เมนู 25 — ตั้งค่าระบบ: ข้อมูลบริษัท, เกณฑ์/นโยบาย, รหัสเอกสาร, Backup/Restore/Reset, Audit Log */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const state = { tab: 'general' };

  function settingsForm(el, fields, title, opts = {}) {
    const U = E.ui, S = E.store;
    const edit = E.auth.can('settings', 'edit');
    const vals = Object.assign({}, S.settings(), S.settings().shifts && { shiftMorning: S.settings().shifts.morning, shiftAfternoon: S.settings().shifts.afternoon, shiftNight: S.settings().shifts.night });
    Object.entries(S.settings().vitalLimits || {}).forEach(([k, x]) => { vals['vl_' + k] = x; });
    if (opts.load) opts.load(vals);
    const form = U.form(edit ? fields : fields.map(f => Object.assign({}, f, { readonly: true })), vals);
    const card = U.h(`<div class="card card-pad"><h3 style="margin-bottom:12px">${esc(title)}</h3></div>`);
    card.appendChild(form);
    if (edit) {
      const b = U.h('<div class="row" style="margin-top:14px"><button class="btn primary">บันทึกการตั้งค่า</button></div>');
      b.querySelector('button').addEventListener('click', () => {
        const v = U.readForm(form, true);
        if (!U.showErrors(form, Object.assign(U.validate(fields, v), opts.check ? opts.check(v) : {}))) return;
        if (opts.save) opts.save(v);
        const vl = Object.keys(v).filter(k => k.startsWith('vl_'));
        if (vl.length) { v.vitalLimits = Object.assign({}, S.settings().vitalLimits); vl.forEach(k => { v.vitalLimits[k.slice(3)] = Number(v[k]); delete v[k]; }); }
        if (v.shiftMorning !== undefined) { v.shifts = { morning: v.shiftMorning, afternoon: v.shiftAfternoon, night: v.shiftNight }; delete v.shiftMorning; delete v.shiftAfternoon; delete v.shiftNight; }
        S.saveSettings(v);
        U.toast('บันทึกการตั้งค่าแล้ว');
        E.app.boot();
      });
      card.appendChild(b);
    } else card.appendChild(U.h('<p class="small muted">บทบาทของคุณดูการตั้งค่าได้อย่างเดียว</p>'));
    el.appendChild(card);
  }

  function general(el) {
    const F = E.fmt;
    settingsForm(el, [
      { key: 'companyName', label: 'ชื่อบริษัท / สำนักงานใหญ่', required: true, full: true },
      { key: 'companyAddress', label: 'ที่อยู่', type: 'textarea' },
      { key: 'companyPhone', label: 'โทรศัพท์', type: 'phone' },
      { key: 'companyTaxId', label: 'เลขประจำตัวผู้เสียภาษี' },
      { key: 'dateEra', label: 'รูปแบบปีในวันที่ (DD/MM/YYYY)', type: 'select', required: true, options: [{ value: 'ce', label: 'ค.ศ. (เช่น ' + F.today().slice(0, 4) + ')' }, { value: 'be', label: 'พ.ศ. (เช่น ' + (Number(F.today().slice(0, 4)) + 543) + ')' }] },
      { key: 'shiftMorning', label: 'เวรเช้า', help: 'รูปแบบ HH:MM-HH:MM' }, { key: 'shiftAfternoon', label: 'เวรบ่าย' }, { key: 'shiftNight', label: 'เวรดึก' }
    ], 'ข้อมูลบริษัทและการแสดงผล');
  }
  function policies(el) {
    const n = (key, label, help, min = 0, max = 365) => ({ key, label, type: 'number', required: true, min, max, step: 1, help });
    settingsForm(el, [
      { type: 'section', label: 'เกณฑ์แจ้งเตือน' },
      n('occupancyWarnPct', 'เตียงใกล้เต็ม เมื่ออัตราใช้เตียง ≥ (%)', '', 1, 100),
      n('contractEndWarnDays', 'เตือนสัญญาใกล้สิ้นสุดล่วงหน้า (วัน)'),
      n('licenseWarnDays', 'เตือนใบรับรองวิชาชีพใกล้หมดอายุ (วัน)'),
      n('expiryWarnDays', 'เตือนสินค้าใกล้หมดอายุ (วัน)'),
      n('maintenanceWarnDays', 'เตือนอุปกรณ์ใกล้ครบกำหนดบำรุงรักษา (วัน)'),
      n('warrantyWarnDays', 'เตือนอุปกรณ์ใกล้หมดประกัน (วัน)'),
      n('medGraceMin', 'ยาเลยเวลาเกิน (นาที) ถือว่า "เลยเวลา"', '', 0, 240),
      n('staffRatioDay', 'ผู้สูงอายุต่อผู้ดูแล 1 คน (กลางวัน) ไม่เกิน', 'ใช้คำนวณกำลังคนในตารางเวรและแจ้งเตือนพนักงานไม่เพียงพอ', 1, 50),
      n('staffRatioNight', 'ผู้สูงอายุต่อผู้ดูแล 1 คน (กลางคืน) ไม่เกิน', '', 1, 50),
      { type: 'section', label: 'จัดซื้อ คุณภาพ และเอกสาร' },
      n('priceAlertPct', 'เตือนราคาซื้อแพงกว่าครั้งก่อนเกิน (%)', 'ตรวจราคาในใบขอซื้อ/ใบสั่งซื้อ', 0, 100),
      n('vatPct', 'อัตรา VAT (%)', '', 0, 30),
      n('poTolerancePct', 'PO เกินยอดใบขอซื้อได้ไม่เกิน (%) โดยไม่ต้องอนุมัติใหม่', '', 0, 50),
      n('poLateDays', 'ถือว่า PO เลยกำหนดรับเมื่อเกินกำหนด (วัน)', '', 0, 60),
      n('qualityPassPct', 'เกณฑ์ผ่านการตรวจคุณภาพ (%)', '', 1, 100),
      n('attachMaxKB', 'ขนาดไฟล์แนบสูงสุด (KB ต่อไฟล์)', 'Prototype เก็บไฟล์ใน LocalStorage — ไม่ควรเกิน 500', 50, 2000),
      { type: 'section', label: 'รอบประเมินผู้สูงอายุ' },
      n('assessAdlDays', 'ประเมิน ADL ซ้ำทุก (วัน)', '', 1), n('assessBradenDays', 'ประเมินแผลกดทับ (Braden) ซ้ำทุก (วัน)', '', 1),
      n('assessMorseDays', 'ประเมินหกล้ม (Morse) ซ้ำทุก (วัน)', 'หลังหกล้มระบบให้ประเมินใหม่ทันที', 1), n('assessMnaDays', 'ประเมินโภชนาการ (MNA) ซ้ำทุก (วัน)', '', 1),
      n('assessHighDays', 'กลุ่มเสี่ยงสูงประเมินซ้ำทุก (วัน)', 'ใช้กับ Braden, Morse และ MNA', 1),
      { type: 'section', label: 'เกณฑ์สัญญาณชีพผิดปกติ' },
      { key: 'vl_sysMin', label: 'ความดันตัวบน ต่ำกว่า (mmHg)', type: 'number', required: true }, { key: 'vl_sysMax', label: 'ความดันตัวบน สูงกว่า (mmHg)', type: 'number', required: true },
      { key: 'vl_diaMin', label: 'ความดันตัวล่าง ต่ำกว่า', type: 'number', required: true }, { key: 'vl_diaMax', label: 'ความดันตัวล่าง สูงกว่า', type: 'number', required: true },
      { key: 'vl_tempMin', label: 'อุณหภูมิ ต่ำกว่า (°C)', type: 'number', step: 0.1, required: true }, { key: 'vl_tempMax', label: 'อุณหภูมิ สูงกว่า (°C)', type: 'number', step: 0.1, required: true },
      { key: 'vl_pulseMin', label: 'ชีพจร ต่ำกว่า (ครั้ง/นาที)', type: 'number', required: true }, { key: 'vl_pulseMax', label: 'ชีพจร สูงกว่า (ครั้ง/นาที)', type: 'number', required: true },
      { key: 'vl_spo2Min', label: 'ออกซิเจนปลายนิ้ว ต่ำกว่า (%)', type: 'number', required: true },
      { type: 'section', label: 'Home Care' },
      n('hcTravelBufferMin', 'เผื่อเวลาเดินทางระหว่างงาน (นาที)', 'ใช้ตรวจงานซ้อนของพนักงาน', 0, 240),
      n('hcUnassignedHours', 'เตือนงานยังไม่มีพนักงานล่วงหน้า (ชม.)', '', 1, 240),
      n('hcCheckinLateMin', 'เตือนยังไม่ check-in หลังเวลานัด (นาที)', '', 1, 240),
      { type: 'section', label: 'นโยบายสัญญาและการคิดเงิน' },
      n('discountApprovalPct', 'ราคาตกลงต่ำกว่ามาตรฐานเกิน (%) ต้องให้ HQ อนุมัติ', '', 0, 100),
      { key: 'prorationPolicy', label: 'เข้า/ออกกลางเดือน', type: 'select', required: true, options: [{ value: 'daily', label: 'คิดตามจำนวนวันจริง' }, { value: 'full', label: 'คิดเต็มเดือน' }], help: 'ใช้ตอนออกใบแจ้งหนี้ประจำงวด' },
      { key: 'homeLeavePolicy', label: 'กลับบ้านชั่วคราว', type: 'select', required: true, options: [{ value: 'full', label: 'คิดเต็ม' }, { value: 'bed_only', label: 'เก็บเฉพาะค่าเตียง' }, { value: 'percent50', label: 'ลด 50%' }] },
      { type: 'section', label: 'ผังศูนย์ 3D — ระยะเวลากิจกรรม (นาที) และรอบการดูแล' },
      n('f3dDurMed', 'ให้ยา', '', 1, 120), n('f3dDurVital', 'วัดสัญญาณชีพ', '', 1, 120), n('f3dDurMeal', 'ป้อนอาหาร', '', 1, 120),
      n('f3dDurTurn', 'พลิกตัว', '', 1, 120), n('f3dDurBath', 'เช็ดตัว', '', 1, 120), n('f3dDurRound', 'ตรวจเยี่ยม/พูดคุย', '', 1, 120),
      n('f3dDurClean', 'ทำความสะอาดห้อง (แม่บ้าน)', '', 1, 120),
      n('f3dRoundMin', 'รอบตรวจเยี่ยมทุก (นาที)', '0 = ไม่มีรอบตรวจเยี่ยม', 0, 720),
      n('f3dPresenceMin', 'การยืนยัน "อยู่ที่เตียงนี้" มีผล (นาที)', 'หลังจากนี้กลับไปแสดงตามการมอบหมายงาน', 1, 240),
      { key: 'f3dMeals', label: 'เวลามื้ออาหารและอาหารว่าง', help: 'คั่นด้วยจุลภาค เช่น 07:30,11:30,14:30,17:00', full: true },
      { type: 'section', label: 'ความเป็นส่วนตัว' },
      { key: 'hqCanViewHealth', label: 'สำนักงานใหญ่ดูข้อมูลสุขภาพผู้สูงอายุได้', type: 'checkbox', full: true }
    ], 'เกณฑ์แจ้งเตือนและนโยบาย');
  }
  /* การเงิน (Phase 4): ประกันสังคม OT งบประมาณ ลูกหนี้ การปันส่วน ยอดเงินสดยกมา วิธีชำระ หมวดค่าใช้จ่าย */
  function finance(el) {
    const S = E.store, C = E.calc;
    const n = (key, label, help, min = 0, max = 100, step = 1) => ({ key, label, type: 'number', required: true, min, max, step, help });
    const catsText = cats => cats.map(c => c.subs.map(([sub, fx]) => `${c.name} > ${sub} | ${fx ? 'คงที่' : 'ผันแปร'}`).join('\n')).join('\n');
    const parseCats = txt => {
      const out = [], errs = [];
      txt.split(/\r?\n/).map(l => l.trim()).filter(Boolean).forEach((l, i) => {
        const m = l.match(/^(.+?)\s*>\s*(.+?)\s*(?:\|\s*(คงที่|ผันแปร))?$/);
        if (!m) { errs.push(`บรรทัด ${i + 1}: ใช้รูปแบบ "หมวด > หมวดย่อย | คงที่/ผันแปร"`); return; }
        let c = out.find(x => x.name === m[1].trim());
        if (!c) out.push(c = { name: m[1].trim(), subs: [] });
        if (!c.subs.some(x => x[0] === m[2].trim())) c.subs.push([m[2].trim(), m[3] === 'คงที่' ? 1 : 0]);
      });
      return { out, errs };
    };
    settingsForm(el, [
      { type: 'section', label: 'เงินเดือนและประกันสังคม' },
      n('ssoRate', 'ประกันสังคม ส่วนลูกจ้าง (%)', '', 0, 20, 0.1), n('ssoEmployerRate', 'ประกันสังคม ส่วนนายจ้าง (%)', 'นับเป็นต้นทุนค่าแรง', 0, 20, 0.1),
      n('ssoMaxWage', 'ฐานค่าจ้างสูงสุดที่ใช้คำนวณ (บาท/เดือน)', '', 0, 1000000, 1),
      n('workHoursPerDay', 'ชั่วโมงทำงานต่อวัน', 'ใช้คิดค่าแรงรายชั่วโมงและชั่วโมงที่มีของทีม Home Care', 1, 24), n('otHoursPerShift', 'ชั่วโมง OT ต่อเวรล่วงเวลา 1 เวร', '', 1, 24),
      { type: 'section', label: 'ลูกหนี้ งบประมาณ และรายงาน' },
      n('receivableWarnDays', 'เตือนค้างชำระเกินกำหนด (วัน)', '', 0, 365), n('budgetWarnPct', 'เตือนเมื่อใช้งบ ≥ (%)', '', 1, 100),
      { key: 'centralAllocation', label: 'ค่าใช้จ่ายส่วนกลาง (สำนักงานใหญ่)', type: 'select', required: true, options: [{ value: 'revenue', label: 'ปันส่วนตามสัดส่วนรายรับ' }, { value: 'none', label: 'ไม่ปันส่วน (แสดงแยก)' }] },
      { key: 'openingCash', label: 'ยอดเงินสดยกมา (บาท)', type: 'money', required: true, min: 0, help: 'จุดเริ่มต้นของกระแสเงินสดรวมทุกสาขา' },
      { key: '_pm', label: 'วิธีชำระเงิน (บรรทัดละ 1 วิธี)', type: 'textarea', required: true, rows: 5, help: '"หักเงินมัดจำ" มีให้เลือกอัตโนมัติเมื่อมีเงินมัดจำคงเหลือ' },
      { type: 'section', label: 'หมวดค่าใช้จ่าย' },
      { key: '_cats', label: 'หมวด > หมวดย่อย | คงที่/ผันแปร (บรรทัดละ 1 หมวดย่อย)', type: 'textarea', required: true, full: true, rows: 14,
        help: 'คงที่/ผันแปร ใช้คำนวณจุดคุ้มทุน · ลบหมวด/หมวดย่อยที่มีรายการค่าใช้จ่ายอยู่แล้วไม่ได้' }
    ], 'การเงิน', {
      load: v => { v._pm = (S.settings().paymentMethods || []).join('\n'); v._cats = catsText(C.expenseCats()); },
      check: v => {
        const e = {};
        const pm = String(v._pm || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
        if (!pm.length) e._pm = 'ต้องมีอย่างน้อย 1 วิธี';
        if (pm.includes('หักเงินมัดจำ')) e._pm = '"หักเงินมัดจำ" เป็นวิธีของระบบ ไม่ต้องใส่';
        const r = parseCats(String(v._cats || ''));
        if (r.errs.length) e._cats = r.errs.slice(0, 3).join(' · ');
        else {
          const used = new Set(S.all('expenses').map(x => x.category + ' > ' + (x.subcategory || '')));
          const now = new Set(r.out.flatMap(c => c.subs.map(([sb]) => c.name + ' > ' + sb)));
          const lost = Array.from(used).filter(k => !now.has(k) && !k.endsWith(' > '));
          if (lost.length) e._cats = 'มีค่าใช้จ่ายใช้หมวดเหล่านี้อยู่: ' + lost.slice(0, 4).join(', ');
        }
        return e;
      },
      save: v => {
        v.paymentMethods = String(v._pm).split(/\r?\n/).map(x => x.trim()).filter(Boolean);
        v.expenseCats = parseCats(String(v._cats)).out;
        delete v._pm; delete v._cats;
      }
    });
  }
  function prefixes(el) {
    const S = E.store, U = E.ui;
    const P = S.settings().prefixes;
    const label = { branches: 'สาขา', buildings: 'อาคาร', floors: 'ชั้น', rooms: 'ห้อง', beds: 'เตียง', patients: 'ผู้สูงอายุ', staff: 'พนักงาน', packages: 'แพ็กเกจ', service_items: 'รายการบริการ', patient_contracts: 'สัญญาค่าบริการ', admissions: 'ประวัติการเข้าพัก', approvals: 'คำขออนุมัติ',
      medications: 'คำสั่งใช้ยา', service_locations: 'สถานที่รับบริการ', homecare_visits: 'งาน Home Care', equipment: 'อุปกรณ์', inventory_items: 'สินค้าคงคลัง', menu_items: 'เมนูอาหาร', expenses: 'ค่าใช้จ่าย',
      suppliers: 'ผู้จำหน่าย', purchase_requests: 'ใบขอซื้อ', purchase_orders: 'ใบสั่งซื้อ', hospitals: 'โรงพยาบาล', emergencies: 'เหตุฉุกเฉิน', quality_templates: 'แม่แบบ Checklist', quality_checks: 'ผลตรวจคุณภาพ', complaints: 'ข้อร้องเรียน/ปัญหา', documents: 'ทะเบียนเอกสาร' };
    Object.assign(label, { revenue: 'ใบแจ้งหนี้', receipts: 'ใบเสร็จรับเงิน', deposits: 'เงินมัดจำ', payroll: 'งวดเงินเดือน', expenses: 'ค่าใช้จ่าย', budget: 'งบประมาณ' });
    const fields = Object.keys(P).map(k => ({ key: k, label: label[k] || k, required: true, help: 'ตัวอย่างถัดไป: ' + (k === 'receipts' && E.svc.nextReceiptNo ? E.svc.nextReceiptNo(E.fmt.today()) : S.nextCode(k)) }));
    const edit = E.auth.can('settings', 'edit');
    const form = U.form(edit ? fields : fields.map(f => Object.assign({}, f, { readonly: true })), P);
    const card = U.h('<div class="card card-pad"><h3>รูปแบบรหัสเอกสาร</h3><p class="small muted">{000} = เลขลำดับ (จำนวนหลักตามจำนวน 0) · {YY} = ปี ค.ศ. 2 หลัก · {YYYY} = ปี ค.ศ. 4 หลัก · {MM} = เดือน (ตามวันที่ของเอกสาร) — เลขลำดับเริ่ม 1 ใหม่เมื่อปีหรือเดือนในรหัสเปลี่ยน · มีผลกับรายการที่สร้างใหม่เท่านั้น</p></div>');
    card.appendChild(form);
    if (edit) {
      const b = U.h('<div class="row" style="margin-top:14px"><button class="btn primary">บันทึก</button></div>');
      b.querySelector('button').addEventListener('click', () => {
        const v = U.readForm(form, true);
        const errs = U.validate(fields, v);
        Object.entries(v).forEach(([k, x]) => { if (x && !/\{0+\}/.test(x)) errs[k] = 'ต้องมี {000} สำหรับเลขลำดับ'; });
        if (!U.showErrors(form, errs)) return;
        S.saveSettings({ prefixes: Object.assign({}, P, v) }); U.toast('บันทึกแล้ว'); E.app.route();
      });
      card.appendChild(b);
    }
    el.appendChild(card);
  }

  function data(el) {
    const S = E.store, U = E.ui, F = E.fmt;
    const isSuper = E.auth.isSuper();
    const u = S.usage();
    el.appendChild(U.h(`<div class="grid grid-2">
      <div class="card card-pad"><h3>พื้นที่จัดเก็บ (LocalStorage)</h3>
        <div class="bar storage-meter ${u.pct >= 80 ? 'danger' : u.pct >= 60 ? 'warn' : ''}" style="margin:12px 0 6px"><i style="width:${Math.min(100, u.pct)}%"></i></div>
        <div class="small">ใช้ไป ${(u.bytes / 1024).toFixed(0)} KB จาก${u.measured ? 'พื้นที่ที่ Browser นี้อนุญาต (วัดจริง)' : 'ประมาณ'} ${(u.quota / 1024 / 1024).toFixed(1)} MB (${u.pct.toFixed(1)}%) ${u.pct >= 80 ? F.badge('ใกล้เต็ม — กรุณา Backup', 'danger') : ''}</div>
        <div class="alert warn" style="margin-top:12px"><div>ข้อมูลอยู่ใน Browser นี้เท่านั้น ถ้าล้างข้อมูล Browser หรือเปลี่ยนเครื่อง ข้อมูลจะหาย กรุณา Backup เป็นประจำ</div></div>
        <table class="tbl" style="margin-top:10px"><tbody>${S.COLLECTIONS.map(c => `<tr><td>ecems_${c}</td><td class="num">${F.int(S.all(c).length)} รายการ</td></tr>`).join('')}</tbody></table></div>
      <div class="grid" style="align-content:start">
        <div class="card card-pad"><h3>Backup JSON</h3><p class="small muted">ดาวน์โหลดข้อมูลทั้งระบบเป็นไฟล์ .json (มีข้อมูลส่วนบุคคลและข้อมูลสุขภาพ — เก็บไฟล์ในที่ปลอดภัย)</p><button class="btn primary" id="bk">ดาวน์โหลด Backup</button></div>
        <div class="card card-pad"><h3>Restore JSON</h3><p class="small muted">ระบบจะตรวจโครงสร้างและเวอร์ชันไฟล์ และแสดงสรุปก่อนยืนยัน ข้อมูลปัจจุบันจะถูกแทนที่ทั้งหมด</p>${isSuper ? '<input type="file" id="rs" accept=".json,application/json">' : '<p class="small">เฉพาะ Super Admin</p>'}</div>
        <div class="card card-pad"><h3>Reset Demo Data</h3><p class="small muted">ลบข้อมูลทั้งหมดแล้วสร้างข้อมูลตัวอย่างใหม่ (ยืนยัน 2 ชั้น)</p>${isSuper ? '<button class="btn solid-danger" id="rz">Reset ข้อมูลตัวอย่าง</button>' : '<p class="small">เฉพาะ Super Admin</p>'}</div>
      </div></div>`));
    el.querySelector('#bk').addEventListener('click', () => {
      const obj = S.exportAll();
      const ts = new Date(); const pad = n => String(n).padStart(2, '0');
      U.downloadText(`ecems-backup-${F.toISO(ts)}-${pad(ts.getHours())}${pad(ts.getMinutes())}.json`, JSON.stringify(obj, null, 1), 'application/json');
      S.audit('backup', 'system', null, 'ดาวน์โหลด Backup JSON');
      U.toast('ดาวน์โหลด Backup แล้ว');
    });
    const rs = el.querySelector('#rs');
    if (rs) rs.addEventListener('change', () => {
      const file = rs.files[0]; if (!file) return;
      if (file.size > 20 * 1024 * 1024) { U.alertBox('ไฟล์ใหญ่เกินไป'); rs.value = ''; return; }
      const r = new FileReader();
      r.onload = async () => {
        let obj;
        try { obj = JSON.parse(r.result); } catch (e) { U.alertBox('ไฟล์ไม่ใช่ JSON ที่ถูกต้อง', 'นำเข้าไม่สำเร็จ'); rs.value = ''; return; }
        const errs = S.validateBackup(obj);
        if (errs.length) { U.alertBox('ไฟล์ไม่ผ่านการตรวจสอบ:\n• ' + errs.join('\n• '), 'นำเข้าไม่สำเร็จ'); rs.value = ''; return; }
        const sum = S.backupSummary(obj).map(x => `${x.c}: ${x.n} รายการ`).join('\n');
        const ok = await U.confirm(`ไฟล์ Backup วันที่ ${F.dateTime(obj.exportedAt)}\n\n${sum}\n\nข้อมูลปัจจุบันทั้งหมดจะถูกแทนที่ ดำเนินการต่อ?`, { title: 'ยืนยันการกู้คืนข้อมูล', okLabel: 'กู้คืนข้อมูล', danger: true });
        rs.value = '';
        if (!ok) return;
        try {
          const me = E.auth.user();
          S.restore(obj);
          if (!S.get('users', me.id)) { S.setSession(null); }
          U.toast('กู้คืนข้อมูลแล้ว'); E.app.boot();
        } catch (e) { U.alertBox(e.message, 'กู้คืนไม่สำเร็จ'); }
      };
      r.readAsText(file);
    });
    const rz = el.querySelector('#rz');
    if (rz) rz.addEventListener('click', async () => {
      if (!(await U.confirm('ลบข้อมูลทั้งหมดในเครื่องนี้ แล้วสร้างข้อมูลตัวอย่างใหม่?', { okLabel: 'ต่อไป', danger: true }))) return;
      const t = await U.promptText('ยืนยันขั้นที่ 2', 'พิมพ์คำว่า RESET เพื่อยืนยัน', { danger: true, okLabel: 'Reset' });
      if (t !== 'RESET') { if (t != null) U.toast('ข้อความยืนยันไม่ถูกต้อง — ยกเลิกการ Reset', 'warn'); return; }
      E.seed.run();
      S.setSession(null);
      const admin = S.first('users', x => x.role === 'super_admin');
      if (admin) E.auth.login(admin.id);
      U.toast('สร้างข้อมูลตัวอย่างใหม่แล้ว'); location.hash = '#/dashboard'; E.app.boot();
    });
  }

  function audit(el) {
    const S = E.store, F = E.fmt, L = F.labels;
    if (!E.auth.isHQ()) { el.appendChild(E.ui.h('<div class="alert warn">Audit Log ดูได้เฉพาะสำนักงานใหญ่และผู้ดูแลระบบ</div>')); return; }
    const all = S.all('audit_log');
    const coll = [...new Set(all.map(a => a.collection))].sort((a, b) => cName(a).localeCompare(cName(b), 'th'));
    const users = [...new Set(all.map(a => a.userName))].sort();
    const acts = [...new Set(all.map(a => a.action))].sort();
    function cName(c) { return L.collectionName[c] || c; }
    const aName = a => L.auditAction[a] || a;
    const fmtV = (k, v) => k === 'nationalId' && !E.auth.canSeeFullId() ? F.maskId(v) : (v && typeof v === 'object' ? JSON.stringify(v) : (v == null ? '–' : String(v)));
    const rng = state.auditRange || (state.auditRange = { from: F.addDays(F.today(), -29), to: F.today() });
    const inR = a => a.at.slice(0, 10) >= rng.from && a.at.slice(0, 10) <= rng.to;
    const sel = all.filter(inR), n = k => sel.filter(a => a.action === k).length;
    el.appendChild(E.ui.h('<p class="small muted" style="margin-top:0">บันทึกทุกการเพิ่ม/แก้ไข/ลบ/อนุมัติ/ยกเลิก/เข้าสู่ระบบ การเปิดดูข้อมูลสุขภาพ และการ Export/พิมพ์รายงาน (เก็บล่าสุด 3,000 รายการ) — ใน Prototype ผู้ใช้ที่เข้าถึง Browser แก้ไข LocalStorage ได้ จึงยังไม่ใช่หลักฐานที่เชื่อถือได้ ระบบจริงต้องเก็บ Audit Log ที่ Server แบบแก้ไขไม่ได้</p>'));
    el.appendChild(E.ui.h(E.ui.kpis([['รายการในช่วง', F.int(sel.length), `${F.date(rng.from)} – ${F.date(rng.to)}`, 'accent'], ['เปิดดูข้อมูลสุขภาพ', F.int(n('view_health')), 'ครั้ง (PDPA)'],
      ['Export / พิมพ์', F.int(n('export') + n('backup')), 'ครั้ง'], ['ผู้ใช้ที่มีการทำรายการ', F.int(new Set(sel.map(a => a.userName)).size), 'คน']])));
    const bar = E.ui.h(`<div class="row" style="gap:6px"><label class="small muted">ตั้งแต่</label><input type="date" class="a-from" value="${rng.from}" style="width:auto"><label class="small muted">ถึง</label><input type="date" class="a-to" value="${rng.to}" style="width:auto"></div>`);
    bar.querySelectorAll('input').forEach(i => i.addEventListener('change', () => {
      const f = bar.querySelector('.a-from').value, t = bar.querySelector('.a-to').value;
      if (!F.isValidDate(f) || !F.isValidDate(t)) return;
      if (f > t) return E.ui.toast('วันที่เริ่มต้องไม่หลังวันที่สิ้นสุด', 'error');
      state.auditRange = { from: f, to: t }; E.app.route();
    }));
    el.appendChild(E.ui.table({
      rows: () => S.all('audit_log').filter(inR), defaultSort: 'at', defaultDir: 'desc', exportName: `audit_log_${rng.from}_${rng.to}`, pageSize: 25, toolbar: bar,
      searchFn: a => [a.summary, a.userName, cName(a.collection), aName(a.action)].join(' '),
      columns: [
        { key: 'at', label: 'วันเวลา', render: a => F.dateTime(a.at), sort: a => a.at, csv: a => a.at },
        { key: 'userName', label: 'ผู้ใช้' },
        { key: 'action', label: 'การกระทำ', render: a => a.action === 'view_health' ? F.badge(aName(a.action), 'warn') : esc(aName(a.action)), csv: a => aName(a.action) },
        { key: 'collection', label: 'โมดูล', render: a => esc(cName(a.collection)), csv: a => cName(a.collection) },
        { key: 'summary', label: 'รายละเอียด', render: a => esc(a.summary) + (a.changes ? `<div class="small muted">${Object.entries(a.changes).slice(0, 5).map(([k, v]) => `${esc(k)}: ${esc(fmtV(k, v[0]))} → ${esc(fmtV(k, v[1]))}`.slice(0, 160)).join('<br>')}${Object.keys(a.changes).length > 5 ? '<br>…' : ''}</div>` : ''), csv: a => a.summary }
      ],
      filters: [
        { key: 'userName', label: 'ผู้ใช้', options: users.map(u => ({ value: u, label: u })) },
        { key: 'collection', label: 'โมดูล', options: coll.map(c => ({ value: c, label: cName(c) })) },
        { key: 'action', label: 'การกระทำ', options: acts.map(c => ({ value: c, label: aName(c) })) }
      ]
    }));
  }

  function render(el) {
    const U = E.ui;
    el.appendChild(U.h('<div class="page-head"><div><h2>ตั้งค่าระบบ</h2><div class="sub">ข้อมูลบริษัท เกณฑ์แจ้งเตือน นโยบาย รหัสเอกสาร การสำรองข้อมูล และ Audit Log</div></div></div>'));
    el.appendChild(U.tabs([
      { key: 'general', label: 'ทั่วไป', render: general },
      { key: 'policy', label: 'เกณฑ์และนโยบาย', render: policies },
      { key: 'finance', label: 'การเงิน', render: finance },
      { key: 'prefix', label: 'รหัสเอกสาร', render: prefixes },
      { key: 'data', label: 'Backup / Restore / Reset', render: data },
      { key: 'audit', label: 'Audit Log', render: audit }
    ], state.tab, k => { state.tab = k; }));
  }
  E.app.register({ key: 'settings', phase: 1, render });
})(window.ECEMS);
