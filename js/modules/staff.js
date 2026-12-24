/* เมนู 7 — พนักงาน */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);

  function render(el) {
    const S = E.store, F = E.fmt, A = E.auth, C = E.calc;
    const ss = C.staffStats(A.scopeIds());
    const showPay = A.can('payroll', 'view');
    const editBranch = s => A.isHQ() || (A.role() === 'branch_manager' && s.branchId === A.user().branchId);
    const api = E.crud.mount(el, {
      module: 'staff', collection: 'staff', title: 'พนักงาน', singular: 'พนักงาน',
      subtitle: `ทั้งหมด ${ss.total} คน · ทำงาน ${ss.active} · สายดูแล (พยาบาล/ผู้ช่วย/ผู้ดูแล) ${ss.carers} คน`,
      rows: () => S.all('staff').filter(s => A.inScope(s.branchId) && A.allowedBranches().some(b => b.id === s.branchId)),
      canEdit: editBranch, canDelete: editBranch, canDeactivate: editBranch,
      inactiveValue: 'resigned', activeValue: 'active',
      defaults: () => ({ branchId: A.scopeIds() ? A.scopeIds()[0] : (A.user().branchId || (A.allowedBranches()[0] || {}).id), employmentType: 'ประจำ', payType: 'monthly', status: 'active', startDate: F.today(), position: 'ผู้ดูแลผู้สูงอายุ', prefix: 'นางสาว' }),
      beforeDeactivate: s => S.all('branches').some(b => b.managerStaffId === s.id) ? 'พนักงานคนนี้เป็นผู้จัดการสาขา ให้เปลี่ยนผู้จัดการสาขาก่อน' : null,
      fields: (v) => [
        { type: 'section', label: 'ข้อมูลพนักงาน' },
        { key: 'photo', label: 'รูปภาพ', type: 'image' },
        { key: 'code', label: 'รหัสพนักงาน (Employee ID)', placeholder: 'เว้นว่างเพื่อสร้างอัตโนมัติ' },
        { key: 'branchId', label: 'สาขาที่ประจำ', type: 'select', required: true, options: () => A.allowedBranches().filter(b => b.status === 'active' || b.id === v.branchId).map(b => ({ value: b.id, label: b.name })) },
        { key: 'prefix', label: 'คำนำหน้า', type: 'select', options: F.options(['นาย', 'นาง', 'นางสาว']) },
        { key: 'firstName', label: 'ชื่อ', required: true },
        { key: 'lastName', label: 'นามสกุล', required: true },
        { key: 'position', label: 'ตำแหน่ง', type: 'select', required: true, options: F.options(F.labels.positions) },
        { key: 'employmentType', label: 'ประเภทพนักงาน', type: 'select', required: true, options: F.options(F.labels.employmentType) },
        { key: 'phone', label: 'เบอร์โทรศัพท์', type: 'phone', required: true },
        { key: 'address', label: 'ที่อยู่', type: 'textarea' },
        { key: 'startDate', label: 'วันเริ่มงาน', type: 'date', required: true },
        { key: 'dayOff', label: 'วันหยุดประจำสัปดาห์', type: 'select', options: F.options(['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์', 'อาทิตย์']) },
        { key: 'status', label: 'สถานะพนักงาน', type: 'select', required: true, options: F.options(F.labels.staffStatus) },
        ...(showPay ? [
          { type: 'section', label: 'ค่าตอบแทน (ข้อมูลเงินเดือนจำกัดสิทธิ์)' },
          { key: 'payType', label: 'รูปแบบค่าจ้าง', type: 'select', required: true, options: F.options(F.labels.payType), rebuild: true },
          { key: 'rate', label: v.payType === 'daily' ? 'ค่าแรงรายวัน (บาท)' : v.payType === 'hourly' ? 'ค่าแรงรายชั่วโมง (บาท)' : 'เงินเดือน (บาท)', type: 'money', required: true, min: 0 },
          { key: 'otRate', label: 'ค่า OT ต่อชั่วโมง (บาท)', type: 'money', min: 0 }
        ] : []),
        { type: 'section', label: 'ใบรับรองวิชาชีพ' },
        { key: 'license', label: 'ใบรับรองวิชาชีพ / เลขที่' },
        { key: 'licenseExpiry', label: 'วันหมดอายุใบรับรอง', type: 'date' },
        { type: 'section', label: 'บริการนอกสถานที่ (Home Care)' },
        { key: 'homecareEnabled', label: 'รับงานนอกสถานที่ได้', type: 'checkbox', rebuild: true, full: true },
        { key: 'skills', label: 'ทักษะ', show: x => x.homecareEnabled, full: true },
        { key: 'area', label: 'พื้นที่ให้บริการ', show: x => x.homecareEnabled },
        { key: 'vehicle', label: 'ยานพาหนะ', show: x => x.homecareEnabled },
        ...(showPay ? [
          { key: 'hcRate', label: 'ค่าตอบแทนงานนอกสถานที่/ชม.', type: 'money', min: 0, show: x => x.homecareEnabled },
          { key: 'hcAllowance', label: 'เบี้ยเลี้ยง/ค่าเดินทางต่องาน', type: 'money', min: 0, show: x => x.homecareEnabled }
        ] : [])
      ],
      validate: (v, rec) => {
        const e = {};
        if (v.startDate && v.startDate > F.addDays(F.today(), 90)) e.startDate = 'วันเริ่มงานไกลเกินไป';
        if (v.license && !v.licenseExpiry && ['พยาบาล', 'ผู้ช่วยพยาบาล'].includes(v.position)) e.licenseExpiry = 'ระบุวันหมดอายุใบรับรอง';
        if (rec && rec.branchId !== v.branchId && S.all('branches').some(b => b.managerStaffId === rec.id)) e.branchId = 'เป็นผู้จัดการสาขาเดิมอยู่ ย้ายสาขาไม่ได้';
        if (v.status === 'resigned' && rec && S.all('branches').some(b => b.managerStaffId === rec.id)) e.status = 'เป็นผู้จัดการสาขาอยู่';
        return e;
      },
      beforeSave: (v, rec) => { v.isActive = v.status !== 'resigned'; if (!showPay && rec) { v.rate = rec.rate; v.otRate = rec.otRate; v.payType = rec.payType; } return v; },
      columns: [
        { key: 'code', label: 'รหัส' },
        { key: 'name', label: 'ชื่อ–นามสกุล', render: s => `<div class="row" style="gap:8px;flex-wrap:nowrap">${E.ui.avatar(s)}<div><b>${esc(F.fullName(s))}</b><div class="small muted">${esc(s.phone || '')}</div></div></div>`, sort: s => s.firstName, csv: s => F.fullName(s) },
        { key: 'position', label: 'ตำแหน่ง' },
        { key: 'employmentType', label: 'ประเภท' },
        { key: 'branch', label: 'สาขา', render: s => esc((S.get('branches', s.branchId) || {}).code || '–') },
        { key: 'startDate', label: 'วันเริ่มงาน', render: s => F.date(s.startDate), sort: s => s.startDate },
        ...(showPay ? [{ key: 'rate', label: 'ค่าจ้าง', align: 'right', render: s => `${F.money(s.rate)}<div class="small muted">${esc(F.labels.payType[s.payType] || '')}</div>`, sort: s => s.rate, csv: s => s.rate }] : []),
        { key: 'license', label: 'ใบรับรองหมดอายุ', render: s => {
          if (!s.licenseExpiry) return '–';
          const d = F.daysBetween(F.today(), s.licenseExpiry);
          return F.date(s.licenseExpiry) + (d < 0 ? ' ' + F.badge('หมดอายุ', 'danger') : d <= S.settings().licenseWarnDays ? ' ' + F.badge(`อีก ${d} วัน`, 'warn') : '');
        }, sort: s => s.licenseExpiry || '9999' },
        { key: 'hc', label: 'Home Care', render: s => s.homecareEnabled ? F.badge('รับงานได้', 'teal') : '–', sort: s => s.homecareEnabled ? 0 : 1 },
        { key: 'status', label: 'สถานะ', render: s => F.statusBadge('staffStatus', s.status), csv: s => F.statusText('staffStatus', s.status) }
      ],
      filters: [
        { key: 'position', label: 'ตำแหน่ง', options: F.options(F.labels.positions) },
        { key: 'status', label: 'สถานะ', options: F.options(F.labels.staffStatus), value: 'active' },
        ...(A.scopeIds() ? [] : [{ key: 'branchId', label: 'สาขา', options: A.allowedBranches().map(b => ({ value: b.id, label: b.code })) }])
      ]
    });
    return api;
  }

  E.app.register({ key: 'staff', phase: 1, render });
})(window.ECEMS);
