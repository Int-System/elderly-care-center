/* เมนู 24 — ผู้ใช้งาน (Super Admin เท่านั้น) */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  function render(el) {
    const S = E.store, F = E.fmt, A = E.auth;
    E.crud.mount(el, {
      module: 'users', collection: 'users', title: 'ผู้ใช้งาน', singular: 'ผู้ใช้งาน', branchScoped: false,
      subtitle: 'Prototype: ไม่มีรหัสผ่าน (Login จำลอง) — ระบบจริงต้องมี Authentication และตรวจสิทธิ์ที่ Server',
      inactiveValue: 'disabled', activeValue: 'active', deleteMode: 'deactivate',
      canDeactivate: u => u.id !== A.user().id,
      unique: ['username'],
      defaults: () => ({ role: 'staff', status: 'active', approvalLimit: 0 }),
      fields: v => [
        { key: 'username', label: 'ชื่อผู้ใช้ (username)', required: true, help: 'a-z, 0-9, _ . ความยาว 3–30 ตัว' },
        { key: 'displayName', label: 'ชื่อที่แสดง', required: true },
        { key: 'role', label: 'บทบาท (Role)', type: 'select', required: true, options: F.options(F.labels.roles), rebuild: true },
        { key: 'branchId', label: 'สาขา', type: 'select', required: ['branch_manager', 'staff'].includes(v.role), options: () => S.all('branches').map(b => ({ value: b.id, label: b.name })), help: 'Super Admin / สำนักงานใหญ่ ไม่ต้องระบุ (เห็นทุกสาขา)' },
        { key: 'staffId', label: 'ผูกกับพนักงาน', type: 'select', options: x => S.all('staff').filter(s => !x.branchId || s.branchId === x.branchId).map(s => ({ value: s.id, label: `${F.personName(s)} — ${s.position} (${(S.get('branches', s.branchId) || {}).code || ''})` })) },
        { key: 'approvalLimit', label: 'วงเงินอนุมัติ (บาท)', type: 'money', min: 0 },
        { key: 'status', label: 'สถานะ', type: 'select', required: true, options: F.options(F.labels.userStatus) }
      ],
      validate: (v, rec) => {
        const e = {};
        if (v.username && !/^[a-z0-9_.]{3,30}$/.test(v.username)) e.username = 'ใช้ได้เฉพาะ a-z, 0-9, _ . ความยาว 3–30 ตัว';
        if (rec && rec.id === A.user().id && (v.role !== rec.role || v.status !== 'active')) e.role = 'ไม่สามารถเปลี่ยนบทบาท/ระงับบัญชีของตัวเองได้';
        if (rec && rec.role === 'super_admin' && (v.role !== 'super_admin' || v.status !== 'active') && S.all('users').filter(u => u.role === 'super_admin' && u.status === 'active').length <= 1) e.role = 'ต้องมี Super Admin ที่ใช้งานอย่างน้อย 1 บัญชี';
        return e;
      },
      beforeSave: v => { if (['super_admin', 'head_office'].includes(v.role)) v.branchId = ''; v.isActive = v.status === 'active'; return v; },
      columns: [
        { key: 'username', label: 'ชื่อผู้ใช้' },
        { key: 'displayName', label: 'ชื่อที่แสดง' },
        { key: 'role', label: 'บทบาท', render: u => F.badge(F.labels.roles[u.role], u.role === 'super_admin' ? 'purple' : u.role === 'head_office' ? 'teal' : 'info'), csv: u => F.labels.roles[u.role] },
        { key: 'branch', label: 'สาขา', render: u => esc(u.branchId ? (S.get('branches', u.branchId) || {}).name : 'ทุกสาขา') },
        { key: 'staff', label: 'พนักงาน', render: u => esc(u.staffId ? F.personName(S.get('staff', u.staffId)) : '–') },
        { key: 'approvalLimit', label: 'วงเงินอนุมัติ', align: 'right', render: u => F.money(u.approvalLimit), sort: u => u.approvalLimit },
        { key: 'status', label: 'สถานะ', render: u => F.statusBadge('userStatus', u.status) }
      ],
      filters: [{ key: 'role', label: 'บทบาท', options: F.options(F.labels.roles) }],
      rowActions: u => u.status === 'active' && u.id !== A.user().id ? [{ label: 'สลับเป็นผู้ใช้นี้', onClick: () => { A.logout(); A.login(u.id); E.app.boot(); E.ui.toast('สลับเป็น ' + u.displayName); } }] : []
    });
    el.appendChild(E.ui.h(`<div class="card card-pad" style="margin-top:16px"><h3>สิทธิ์ต่อเมนูตามบทบาท</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>เมนู</th>${A.ROLE_ORDER.map(r => `<th>${esc(F.labels.roles[r])}</th>`).join('')}</tr></thead><tbody>
      ${E.app.MENU.map(([no, key, label]) => `<tr><td>${no}. ${esc(label)}</td>${A.MATRIX[key].map(x => `<td>${x === 'edit' ? F.badge('จัดการ', 'success') : x === 'view' ? F.badge('ดู', 'info') : F.badge('ไม่มีสิทธิ์', 'muted')}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div></div>`));
  }
  E.app.register({ key: 'users', phase: 1, render });
})(window.ECEMS);
