/* ECEMS — ผู้ใช้งาน สิทธิ์ และขอบเขตสาขา
 * ⚠️ Prototype ตรวจสิทธิ์ฝั่ง Browser เท่านั้น ระบบจริงต้องตรวจสิทธิ์ที่ Server ทุกครั้ง */
(function (E) {
  'use strict';
  const ROLE_ORDER = ['super_admin', 'head_office', 'branch_manager', 'staff'];
  // สิทธิ์ต่อเมนู [super_admin, head_office, branch_manager, staff]
  const MATRIX = {
    dashboard: ['edit', 'edit', 'view', 'view'],
    branches: ['edit', 'edit', 'view', 'view'],
    patients: ['edit', 'edit', 'edit', 'view'],
    care: ['edit', 'edit', 'edit', 'edit'],
    meds: ['edit', 'edit', 'edit', 'edit'],
    homecare: ['edit', 'edit', 'edit', 'view'],
    rooms: ['edit', 'edit', 'edit', 'view'],
    facility3d: ['view', 'view', 'view', 'view'],
    staff: ['edit', 'edit', 'edit', 'none'],
    schedule: ['edit', 'edit', 'edit', 'view'],
    payroll: ['edit', 'edit', 'edit', 'none'],
    equipment: ['edit', 'edit', 'edit', 'view'],
    inventory: ['edit', 'edit', 'edit', 'view'],
    food: ['edit', 'edit', 'edit', 'view'],
    suppliers: ['edit', 'edit', 'view', 'none'],
    purchasing: ['edit', 'edit', 'edit', 'none'],
    hospitals: ['edit', 'edit', 'edit', 'view'],
    emergency: ['edit', 'edit', 'edit', 'edit'],
    revenue: ['edit', 'edit', 'edit', 'none'],
    expenses: ['edit', 'edit', 'edit', 'none'],
    finance: ['edit', 'edit', 'view', 'none'],
    budget: ['edit', 'edit', 'view', 'none'],
    quality: ['edit', 'edit', 'edit', 'view'],
    documents: ['edit', 'edit', 'edit', 'view'],
    reports: ['edit', 'edit', 'view', 'none'],
    users: ['edit', 'none', 'none', 'none'],
    settings: ['edit', 'view', 'none', 'none']
  };

  const A = { ROLE_ORDER, MATRIX };
  A.user = () => {
    const s = E.store.session();
    if (!s || !s.userId) return null;
    const u = E.store.get('users', s.userId);
    return u && u.status !== 'disabled' ? u : null;
  };
  A.role = () => (A.user() || {}).role || null;
  A.isHQ = () => ['super_admin', 'head_office'].includes(A.role());
  A.isSuper = () => A.role() === 'super_admin';
  A.access = mod => {
    const r = A.role();
    const row = MATRIX[mod];
    if (!r || !row) return 'none';
    if ((mod === 'care' || mod === 'meds') && !A.canViewHealth()) return 'none';   // ปิดสิทธิ์ข้อมูลสุขภาพของสำนักงานใหญ่ → ปิดทั้งเมนูดูแลและยา
    return row[ROLE_ORDER.indexOf(r)] || 'none';
  };
  A.can = (mod, level = 'view') => {
    const a = A.access(mod);
    return level === 'view' ? a !== 'none' : a === 'edit';
  };

  A.login = userId => {
    const u = E.store.get('users', userId);
    if (!u || u.status === 'disabled') throw new Error('บัญชีนี้ไม่สามารถใช้งานได้');
    E.store.setSession({ userId, branchFilter: 'all', at: new Date().toISOString() });
    E.store.audit('login', 'users', userId, 'เข้าสู่ระบบ: ' + u.displayName);
  };
  A.logout = () => {
    const u = A.user();
    if (u) E.store.audit('logout', 'users', u.id, 'ออกจากระบบ: ' + u.displayName);
    E.store.setSession(null);
  };

  /* ขอบเขตสาขา: HQ เลือกได้ทุกสาขา/รายสาขา, ผู้จัดการและพนักงานเห็นเฉพาะสาขาตน */
  A.branchFilter = () => {
    const u = A.user();
    if (!u) return null;
    if (!A.isHQ()) return u.branchId || null;
    const s = E.store.session() || {};
    const f = s.branchFilter || 'all';
    if (f !== 'all' && !E.store.get('branches', f)) return 'all';
    return f;
  };
  A.setBranchFilter = id => {
    const s = E.store.session() || {};
    s.branchFilter = id;
    E.store.setSession(s);
  };
  A.scopeIds = () => {
    const f = A.branchFilter();
    return (!f || f === 'all') ? null : [f];
  };
  A.inScope = branchId => {
    const ids = A.scopeIds();
    return !ids || ids.includes(branchId);
  };
  A.allowedBranches = () => E.store.all('branches').filter(b => A.isHQ() || b.id === (A.user() || {}).branchId);
  A.scopedBranches = () => E.store.all('branches').filter(b => A.inScope(b.id));
  A.canEditBranch = b => A.isHQ() || (A.role() === 'branch_manager' && b && b.id === (A.user() || {}).branchId);
  A.canSeeFullId = () => ['super_admin', 'branch_manager'].includes(A.role());
  A.canViewHealth = () => A.role() !== 'head_office' || !!E.store.settings().hqCanViewHealth;
  A.canApprove = () => A.isHQ();

  E.auth = A;
})(window.ECEMS);
