/* ECEMS — โครงหน้าจอ (Sidebar/Header), Router, Login และการบูตระบบ */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const modules = {};
  // ลำดับเมนูตามสเปก: เมนู 26 ต่อจากเมนู 4 และเมนู 27 ต่อจากเมนู 6
  const MENU = [
    [1, 'dashboard', 'Dashboard'], [2, 'branches', 'บริหารศูนย์ดูแล'], [3, 'patients', 'ข้อมูลผู้สูงอายุ'],
    [4, 'care', 'ระบบดูแลผู้สูงอายุ'], [26, 'homecare', 'บริการนอกสถานที่'], [5, 'meds', 'ระบบยาและเวชภัณฑ์'],
    [6, 'rooms', 'ห้องพักและเตียง'], [27, 'facility3d', 'ผังศูนย์ 3D'], [7, 'staff', 'พนักงาน'], [8, 'schedule', 'ตารางเวร'],
    [9, 'payroll', 'เงินเดือน'], [10, 'equipment', 'อุปกรณ์'], [11, 'inventory', 'คลังสินค้า'], [12, 'food', 'อาหารและโภชนาการ'],
    [13, 'suppliers', 'ผู้จำหน่าย'], [14, 'purchasing', 'จัดซื้อ'], [15, 'hospitals', 'โรงพยาบาล'], [16, 'emergency', 'เหตุฉุกเฉิน'],
    [17, 'revenue', 'รายรับ'], [18, 'expenses', 'ค่าใช้จ่าย'], [19, 'finance', 'การเงินและต้นทุน'], [20, 'budget', 'งบประมาณ'],
    [21, 'quality', 'บริหารคุณภาพ'], [22, 'documents', 'เอกสารและอนุมัติ'], [23, 'reports', 'รายงาน'], [24, 'users', 'ผู้ใช้งาน'],
    [25, 'settings', 'ตั้งค่าระบบ']
  ];
  // กลุ่มเมนู (UI แบบ A) — ทุกเมนูยังอยู่ครบ 27 เมนู · ไอคอนจาก js/core/icons.js
  const GROUPS = [
    ['ภาพรวม', ['dashboard', 'facility3d', 'reports']],
    ['การดูแลผู้สูงอายุ', ['patients', 'care', 'homecare', 'meds', 'emergency', 'hospitals']],
    ['ศูนย์ ทรัพยากร และบุคลากร', ['branches', 'rooms', 'staff', 'schedule', 'equipment', 'inventory', 'food']],
    ['การเงินและจัดซื้อ', ['revenue', 'expenses', 'payroll', 'finance', 'budget', 'suppliers', 'purchasing']],
    ['บริหารและระบบ', ['quality', 'documents', 'users', 'settings']]
  ];
  const ICON = { dashboard: 'dashboard', facility3d: 'map', reports: 'chart', patients: 'users', care: 'pulse', homecare: 'homeHeart', meds: 'pill', emergency: 'ambulance',
    hospitals: 'hospital', branches: 'building', rooms: 'bed', staff: 'badge', schedule: 'calendar', equipment: 'stethoscope', inventory: 'package', food: 'bowl',
    revenue: 'cash', expenses: 'receipt', payroll: 'wallet', finance: 'pie', budget: 'target', suppliers: 'truck', purchasing: 'cart', quality: 'award',
    documents: 'fileCheck', users: 'userCog', settings: 'settings' };
  const collapsed = new Set();   // กลุ่มที่ย่อไว้ (จำเฉพาะระหว่างเปิดหน้าเว็บ)
  const App = { MENU, GROUPS, ICON, modules };
  App.register = m => { modules[m.key] = m; };
  App.go = hash => { if (location.hash === hash) App.route(); else location.hash = hash; };
  let current = null;
  /* หน้าแรก: พนักงานเจองานของกะก่อน · บทบาทอื่นเจอ Dashboard */
  const home = () => E.auth.role() === 'staff' && modules.today ? 'today' : 'dashboard';
  const canOpen = key => E.auth.can((modules[key] || {}).perm || key, 'view');

  /* ---------- การแสดงผลของเครื่องนี้: ธีม + ขนาดตัวอักษร ---------- */
  const THEMES = [['light', 'สว่าง'], ['dark', 'มืด'], ['auto', 'ตามเวร']];   // ตามเวร = มืดเฉพาะช่วงเวรดึก
  const SIZES = [['md', 'ปกติ'], ['lg', 'ใหญ่'], ['xl', 'ใหญ่มาก']];
  const isDark = () => { const t = E.store.pref('theme') || 'light'; return t === 'dark' || (t === 'auto' && E.calc.currentShift().shift === 'night'); };
  App.applyDisplay = rerender => {
    const h = document.documentElement, th = isDark() ? 'dark' : 'light', fs = E.store.pref('fs') || 'md';
    const changed = (h.dataset.theme || 'light') !== th || (h.dataset.fs || 'md') !== fs;
    h.dataset.theme = th; h.dataset.fs = fs;
    if (E.ui.chartTheme) E.ui.chartTheme();
    const b = document.querySelector('.theme-btn'); if (b) { b.innerHTML = E.icon(th === 'dark' ? 'sun' : 'moon'); b.title = b.ariaLabel = th === 'dark' ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด'; }
    if (changed && rerender && current && !E.ui.openModals && current.key !== 'facility3d') App.route();   // วาดกราฟใหม่ตามธีม (ฉาก 3D ไม่ต้องสร้างใหม่)
  };
  App.setDisplay = (k, v) => { E.store.pref(k, v); App.applyDisplay(true); };
  setInterval(() => { if (E.store.pref('theme') === 'auto') App.applyDisplay(true); }, 60000);
  let printing = false;                                     // พิมพ์บนพื้นขาวเสมอ
  window.addEventListener('beforeprint', () => { printing = document.documentElement.dataset.theme === 'dark'; if (printing) document.documentElement.dataset.theme = 'light'; });
  window.addEventListener('afterprint', () => { if (printing) { document.documentElement.dataset.theme = 'dark'; printing = false; } });

  /* ---------- Login ---------- */
  function renderLogin() {
    const app = document.getElementById('app');
    const users = E.store.all('users').filter(u => u.status !== 'disabled');
    app.innerHTML = '';
    const el = E.ui.h(`<div class="login-wrap"><div class="card login-card">
      <div class="card-pad">
        <div class="row" style="margin-bottom:12px"><span class="avatar lg" style="background:#14b8a6;color:#fff">EC</span>
          <div><h1>ECEMS</h1><div class="muted">ระบบบริหารจัดการธุรกิจศูนย์ดูแลผู้สูงอายุหลายสาขา</div></div></div>
        <div class="alert warn" style="margin-bottom:14px"><div><b>Prototype:</b> ข้อมูลเก็บใน LocalStorage ของ Browser นี้เท่านั้น ไม่แชร์ข้ามเครื่องหรือข้าม Browser
          และไม่รองรับการใช้งานพร้อมกันหลายเครื่อง การเข้าสู่ระบบเป็นแบบจำลอง (ไม่มีรหัสผ่าน) และตรวจสิทธิ์ฝั่ง Browser เท่านั้น
          — ใช้งานจริงต้องมี Backend, ฐานข้อมูลกลาง, Authentication และ Authorization ฝั่ง Server</div></div>
        <h3 style="margin-bottom:8px">เลือกบัญชีทดลองเพื่อเข้าสู่ระบบ</h3>
        <div class="user-pick"></div>
      </div></div></div>`);
    const pick = el.querySelector('.user-pick');
    users.sort((a, b) => E.auth.ROLE_ORDER.indexOf(a.role) - E.auth.ROLE_ORDER.indexOf(b.role)).forEach(u => {
      const br = E.store.get('branches', u.branchId);
      const b = E.ui.h(`<button type="button">${E.ui.avatar(u)}<div><b>${esc(u.displayName)}</b><div class="small muted">${esc(E.fmt.labels.roles[u.role])}${br ? ' · ' + esc(br.name) : ''}</div></div></button>`);
      b.addEventListener('click', () => { E.auth.login(u.id); boot(); });
      pick.appendChild(b);
    });
    app.appendChild(el);
  }

  /* ---------- Shell ---------- */
  function renderShell() {
    const app = document.getElementById('app');
    const u = E.auth.user();
    app.innerHTML = `<div class="app" id="shell">
      <aside class="sidebar" aria-label="เมนูหลัก">
        <div class="brand"><div class="logo">${E.icon('heart')}</div><div class="name">ECEMS<small>${esc(E.store.settings().companyName)}</small></div></div>
        <nav class="nav"></nav>
        <div class="side-foot"><button type="button" class="proto-chip" title="ข้อจำกัดของ Prototype">${E.icon('shield')}<span>Prototype · ข้อมูลอยู่ในเครื่องนี้</span></button></div>
      </aside>
      <div class="backdrop"></div>
      <div class="main">
        <header class="header">
          <button class="burger" aria-label="เปิดเมนู">${E.icon('menu')}</button>
          <div class="titles"><div class="crumb" id="page-crumb"></div><div class="title" id="page-title"></div></div>
          <button type="button" class="hsearch" id="hsearch" aria-label="ค้นหา (Ctrl+K)">${E.icon('search')}<span class="ph">ค้นหาเมนู ผู้สูงอายุ…</span><kbd>Ctrl K</kbd></button>
          <div class="spacer"></div>
          <div class="branch-pick">${E.icon('building')}<select id="branch-filter" aria-label="เลือกสาขา"></select></div>
          <button type="button" class="theme-btn"></button>
          <button class="bell" id="bell" aria-label="การแจ้งเตือน">${E.icon('bell')}<span class="dot hidden"></span></button>
          <div class="user-chip" id="user-chip">${E.ui.avatar(u)}<div class="uname"><div style="font-weight:600;font-size:14px">${esc(u.displayName)}</div><div class="small muted">${esc(E.fmt.labels.roles[u.role])}</div></div></div>
        </header>
        <main class="view" id="view"></main>
      </div><nav class="bottom-nav" aria-label="เมนูลัด"></nav></div>`;
    const nav = app.querySelector('.nav');
    GROUPS.forEach(([gname, keys], gi) => {
      const items = keys.filter(k => MENU.some(m => m[1] === k) && E.auth.can(k, 'view'));
      if (!gi && u.role !== 'super_admin' && u.role !== 'head_office' && canOpen('today')) items.unshift('today');
      if (!items.length) return;
      const grp = E.ui.h(`<div class="nav-group${collapsed.has(gi) ? ' closed' : ''}" data-g="${gi}"><button type="button" class="nav-gh" aria-expanded="${!collapsed.has(gi)}"><span>${esc(gname)}</span>${E.icon('chevronDown')}</button><div class="nav-items"></div></div>`);
      items.forEach(key => {
        const m = modules[key], [no, , label] = MENU.find(x => x[1] === key) || ['', '', m.title];
        grp.querySelector('.nav-items').appendChild(E.ui.h(`<a href="#/${key}" data-key="${key}" title="${no ? 'เมนู ' + no : esc(label)}">${E.icon(ICON[key] || 'checkCircle')}<span>${esc(label)}</span>${m && m.pending ? `<span class="tag" title="อยู่ระหว่างพัฒนา — Phase ${m.phase}">P${m.phase}</span>` : ''}</a>`));
      });
      grp.querySelector('.nav-gh').addEventListener('click', ev => {
        ev.stopPropagation();
        const closed = grp.classList.toggle('closed'); closed ? collapsed.add(gi) : collapsed.delete(gi);
        ev.currentTarget.setAttribute('aria-expanded', String(!closed));
      });
      nav.appendChild(grp);
    });
    const shell = app.querySelector('#shell');
    // เมนูลัดล่างจอ (มือถือ) — 4 เมนูที่ใช้บ่อยตามบทบาท + ปุ่มเมนูทั้งหมด
    const bn = app.querySelector('.bottom-nav');
    const quick = (u.role === 'staff' ? [['today', 'งานกะนี้'], ['patients', 'ผู้สูงอายุ'], ['meds', 'ให้ยา'], ['emergency', 'ฉุกเฉิน']]
      : u.role === 'branch_manager' ? [['dashboard', 'ภาพรวม'], ['today', 'งานกะนี้'], ['patients', 'ผู้สูงอายุ'], ['emergency', 'ฉุกเฉิน']]
        : [['dashboard', 'ภาพรวม'], ['patients', 'ผู้สูงอายุ'], ['rooms', 'เตียง'], ['documents', 'อนุมัติ']]).filter(x => canOpen(x[0]));
    quick.forEach(([k, l]) => bn.appendChild(E.ui.h(`<a href="#/${k}" data-key="${k}">${E.icon(ICON[k] || 'checkCircle')}<span>${l}</span></a>`)));
    const more = E.ui.h(`<button type="button">${E.icon('menu')}<span>เมนู</span></button>`);
    more.addEventListener('click', () => shell.classList.toggle('nav-open')); bn.appendChild(more);
    app.querySelector('.theme-btn').addEventListener('click', () => App.setDisplay('theme', isDark() ? 'light' : 'dark'));
    App.applyDisplay();
    app.querySelector('.burger').addEventListener('click', () => shell.classList.toggle('nav-open'));
    app.querySelector('.backdrop').addEventListener('click', () => shell.classList.remove('nav-open'));
    nav.addEventListener('click', e => { if (e.target.closest('a')) shell.classList.remove('nav-open'); });
    app.querySelector('#hsearch').addEventListener('click', openPalette);
    app.querySelector('.proto-chip').addEventListener('click', showLimits);
    // ตัวเลือกสาขา
    const sel = app.querySelector('#branch-filter');
    const fillBranches = () => {
      const branches = E.auth.allowedBranches();
      sel.innerHTML = (E.auth.isHQ() ? '<option value="all">ทุกสาขา (รวม)</option>' : '') +
        branches.map(b => `<option value="${b.id}">${esc(b.name)}${b.status === 'inactive' ? ' (ปิด)' : ''}</option>`).join('');
      sel.value = E.auth.branchFilter() || '';
      sel.disabled = !E.auth.isHQ();
    };
    fillBranches();
    sel.addEventListener('change', () => { E.auth.setBranchFilter(sel.value); App.route(); });
    App.fillBranches = fillBranches;
    app.querySelector('#bell').addEventListener('click', showAlerts);
    app.querySelector('#user-chip').addEventListener('click', toggleUserMenu);
    updateBell();
  }
  function updateBell() {
    const dot = document.querySelector('#bell .dot');
    if (!dot) return;
    const n = E.calc.alerts(E.auth.scopeIds()).filter(a => a.level !== 'info').length;
    dot.textContent = n; dot.classList.toggle('hidden', !n);
    const t = document.querySelector('.bottom-nav [data-key=today]');
    if (t) { const c = E.today.lateCount(), o = t.querySelector('.n'); if (o) o.remove(); if (c) t.appendChild(E.ui.h(`<span class="n" aria-label="เลยเวลา ${c} งาน">${c > 99 ? '99+' : c}</span>`)); }
  }
  App.updateBell = updateBell;
  function showAlerts() {
    const list = E.calc.alerts(E.auth.scopeIds());
    const body = E.ui.h(`<div class="alert-list">${list.length ? list.map(a => `<a class="alert-item" href="${a.link}" style="color:inherit;text-decoration:none"><span class="lvl ${a.level}"></span><div><b>${esc(a.title)}</b><div class="small muted">${esc(a.detail)}</div></div></a>`).join('') : '<div class="empty">ไม่มีการแจ้งเตือน</div>'}</div>`);
    const m = E.ui.modal({ title: 'ศูนย์การแจ้งเตือน', body, size: 'lg' });
    body.addEventListener('click', e => { if (e.target.closest('a')) m.close(); });
  }
  function toggleUserMenu(ev) {
    const chip = ev.currentTarget;
    const old = chip.querySelector('.user-menu');
    if (old) { old.remove(); return; }
    const me = E.auth.user();
    const seg = (k, opts, cur) => `<span class="disp-seg" data-k="${k}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${l}</button>`).join('')}</span>`;
    const menu = E.ui.h(`<div class="user-menu"><div class="small muted" style="padding:4px 10px">การแสดงผลของเครื่องนี้</div>
      <div class="disp-row"><span>ธีม</span>${seg('theme', THEMES, E.store.pref('theme') || 'light')}</div><div class="disp-row"><span>ตัวอักษร</span>${seg('fs', SIZES, E.store.pref('fs') || 'md')}</div>
      <div class="sep"></div><div class="small muted" style="padding:4px 10px">สลับบัญชีทดลอง (ทดสอบสิทธิ์)</div></div>`);
    menu.querySelectorAll('.disp-seg button').forEach(b => b.addEventListener('click', () => {
      const g = b.parentElement; g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      App.setDisplay(g.dataset.k, b.dataset.v);
    }));
    E.store.all('users').filter(u => u.status !== 'disabled' && u.id !== me.id).forEach(u => {
      const br = E.store.get('branches', u.branchId);
      const b = E.ui.h(`<button type="button">${esc(u.displayName)} <span class="small muted">· ${esc(E.fmt.labels.roles[u.role])}${br ? ' · ' + esc(br.code) : ''}</span></button>`);
      b.addEventListener('click', e => { e.stopPropagation(); E.auth.logout(); E.auth.login(u.id); boot(); E.ui.toast('สลับเป็น ' + u.displayName); });
      menu.appendChild(b);
    });
    menu.appendChild(E.ui.h('<div class="sep"></div>'));
    const out = E.ui.h('<button type="button">ออกจากระบบ</button>');
    out.addEventListener('click', e => { e.stopPropagation(); E.auth.logout(); location.hash = ''; boot(); });
    menu.appendChild(out);
    menu.addEventListener('click', e => e.stopPropagation());
    chip.appendChild(menu);
    setTimeout(() => document.addEventListener('click', function h() { menu.remove(); document.removeEventListener('click', h); }), 0);
  }
  function showLimits() {
    E.ui.modal({
      title: 'ข้อจำกัดของ Prototype', body: `<div class="alert warn" style="display:block">
      <ul style="margin:0;padding-left:18px">
        <li>ข้อมูลเก็บใน <b>LocalStorage ของ Browser นี้เท่านั้น</b> — ไม่แชร์ข้ามเครื่อง/ข้าม Browser</li>
        <li><b>ไม่รองรับ</b>การใช้งานพร้อมกันหลายเครื่อง</li>
        <li>การเข้าสู่ระบบเป็นแบบจำลอง และตรวจสิทธิ์ฝั่ง Browser เท่านั้น</li>
        <li>ล้างข้อมูล Browser = ข้อมูลหาย → กรุณา Backup JSON เป็นประจำ (เมนูตั้งค่าระบบ)</li>
        <li>ข้อมูลสุขภาพเป็นข้อมูลอ่อนไหวตาม PDPA ต้องมีระบบความปลอดภัยที่เหมาะสมก่อนใช้งานจริง</li>
        <li>ใช้งานจริงต้องพัฒนา Backend, Database กลาง, Authentication และ Authorization</li>
      </ul></div>`
    });
  }

  /* ---------- ค้นหากลาง (Ctrl+K): เมนู + ผู้สูงอายุ ตามสิทธิ์และสาขาที่ดูได้ ---------- */
  const KW = { dashboard: 'ภาพรวม หน้าแรก กราฟ', facility3d: 'แผนผัง 3d ผัง เตียง real-time', reports: 'export pdf excel', patients: 'คนไข้ ผู้ป่วย ลูกค้า ทะเบียน',
    care: 'สัญญาณชีพ ความดัน บันทึก', homecare: 'home care นอกสถานที่ เยี่ยมบ้าน', meds: 'ยา ให้ยา mar', emergency: 'ฉุกเฉิน รถพยาบาล 1669 ส่งต่อ', hospitals: 'รพ',
    rooms: 'เตียง ห้อง ผังเตียง', staff: 'พนักงาน พยาบาล', schedule: 'เวร กะ', revenue: 'ใบแจ้งหนี้ รับชำระ invoice', expenses: 'รายจ่าย', payroll: 'เงินเดือน ค่าแรง',
    documents: 'อนุมัติ เอกสาร', settings: 'backup restore สำรอง กู้คืน ตั้งค่า', users: 'สิทธิ์ บัญชี audit log' };
  function openPalette() {
    if (document.querySelector('.cmdk')) return;
    const box = E.ui.h(`<div class="cmdk-back"><div class="cmdk" role="dialog" aria-label="ค้นหา"><div class="cmdk-in">${E.icon('search')}<input type="search" placeholder="พิมพ์ชื่อเมนู ชื่อหรือรหัสผู้สูงอายุ…" aria-label="คำค้นหา"><kbd>Esc</kbd></div><div class="cmdk-list" role="listbox"></div><div class="cmdk-foot small muted">↑ ↓ เลือก · Enter เปิด · ผลลัพธ์ตามสิทธิ์และสาขาที่คุณดูได้</div></div></div>`);
    const input = box.querySelector('input'), list = box.querySelector('.cmdk-list');
    let rows = [], sel = 0;
    const close = () => { box.remove(); document.removeEventListener('keydown', key, true); };
    const go = r => { close(); App.go(r.href); };
    const draw = () => {
      const q = input.value.trim().toLowerCase();
      const menus = MENU.filter(m => E.auth.can(m[1], 'view') && (!q || (m[2] + ' ' + (KW[m[1]] || '') + ' ' + m[1]).toLowerCase().includes(q)))
        .map(m => ({ t: 'เมนู', icon: ICON[m[1]], label: m[2], sub: (GROUPS.find(g => g[1].includes(m[1])) || [''])[0], href: '#/' + m[1] }));
      let pats = [];
      if (q && E.auth.can('patients', 'view')) {
        const ids = E.auth.scopeIds();
        pats = E.store.all('patients').filter(p => (!ids || ids.includes(p.branchId)) && (E.fmt.personName(p) + ' ' + (p.code || '') + ' ' + (p.nickname || '')).toLowerCase().includes(q)).slice(0, 8)
          .map(p => ({ t: 'ผู้สูงอายุ', icon: 'user', label: E.fmt.personName(p), sub: `${p.code || ''} · ${E.fmt.statusText('patientStatus', p.status)} · ${(E.store.get('branches', p.branchId) || {}).name || ''}`, href: '#/patients/' + p.id }));
      }
      rows = (q ? menus.slice(0, 8) : menus.slice(0, 10)).concat(pats); sel = Math.min(sel, Math.max(0, rows.length - 1));
      let last = '';
      list.innerHTML = rows.length ? rows.map((r, i) => { const head = r.t !== last ? `<div class="cmdk-sec">${r.t}</div>` : ''; last = r.t; return `${head}<a class="cmdk-row${i === sel ? ' on' : ''}" role="option" data-i="${i}" href="${r.href}">${E.icon(r.icon)}<span class="l">${esc(r.label)}</span><span class="s">${esc(r.sub)}</span></a>`; }).join('') : '<div class="empty small">ไม่พบผลลัพธ์</div>';
    };
    const key = e => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % (rows.length || 1); draw(); const on = list.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'Enter' && rows[sel]) { e.preventDefault(); go(rows[sel]); }
    };
    input.addEventListener('input', () => { sel = 0; draw(); });
    list.addEventListener('click', e => { const a = e.target.closest('.cmdk-row'); if (a) { e.preventDefault(); go(rows[+a.dataset.i]); } });
    box.addEventListener('mousedown', e => { if (e.target === box) close(); });
    document.addEventListener('keydown', key, true);
    document.body.appendChild(box); draw(); input.focus();
  }
  App.openPalette = openPalette;
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K') && E.auth.user() && document.getElementById('shell')) { e.preventDefault(); openPalette(); }
  });

  /* ---------- Router ---------- */
  App.route = () => {
    const view = document.getElementById('view');
    if (!view) return;
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    let key = parts[0] || home();
    if (!modules[key]) key = home();
    document.querySelectorAll('.nav a,.bottom-nav a').forEach(a => a.classList.toggle('active', a.dataset.key === key));
    const item = MENU.find(m => m[1] === key) || (modules[key].title ? ['', key, modules[key].title] : null), grp = GROUPS.find(g => g[1].includes(key));
    document.getElementById('page-title').textContent = item ? item[2] : '';
    const crumb = document.getElementById('page-crumb'); if (crumb) crumb.textContent = grp ? grp[0] : modules[key].group || '';
    document.querySelectorAll('.nav-group').forEach(g => { if (g.querySelector('a.active') && g.classList.contains('closed')) { g.classList.remove('closed'); collapsed.delete(+g.dataset.g); } });
    document.title = (item ? item[2] + ' · ' : '') + 'ECEMS';
    current = { key, params: parts.slice(1) };
    view.innerHTML = '';
    if (!canOpen(key)) {
      view.appendChild(E.ui.h(`<div class="card card-pad"><h2>ไม่มีสิทธิ์เข้าถึง</h2><p class="muted">บทบาท "${esc(E.fmt.labels.roles[E.auth.role()])}" ไม่มีสิทธิ์ใช้งานเมนูนี้</p><a class="btn" href="#/dashboard">กลับหน้า Dashboard</a></div>`));
      return;
    }
    view.appendChild(E.ui.spinner());
    setTimeout(() => {
      if (current.key !== key || current.params.join('/') !== parts.slice(1).join('/')) return;
      view.innerHTML = '';
      try { modules[key].render(view, current.params); }
      catch (e) { console.error(e); view.innerHTML = `<div class="alert danger">เกิดข้อผิดพลาดในการแสดงผล: ${esc(e.message)}</div>`; }
      updateBell();
      window.scrollTo(0, 0);
    }, 0);
  };

  /* อัปเดตหน้าจออัตโนมัติเมื่อข้อมูลเปลี่ยนจากแท็บอื่น */
  let pending = null;
  E.store.on((c, remote) => {
    if (c === 'ui') { if (remote) App.applyDisplay(true); return; }
    if (c === 'audit_log' && !remote) return;
    if (!remote) { if (c !== 'audit_log') setTimeout(updateBell, 0); return; }
    if (pending) clearTimeout(pending);
    pending = setTimeout(() => {
      pending = null;
      if (!E.auth.user()) return boot();
      if (E.ui.openModals > 0) { E.ui.toast('ข้อมูลถูกแก้ไขจากแท็บอื่น — ปิดหน้าต่างแล้วหน้าจอจะอัปเดต', 'warn'); return; }
      if (c === '*' || c === 'session' || c === 'users' || c === 'branches' || c === 'settings') return boot();
      App.route();
    }, 120);
  });

  function boot() {
    if (!E.store.hasData()) E.seed.run();
    else {
      const up = [], recoded = E.store.upgradeCodes();
      if (recoded) setTimeout(() => E.ui.toast(`เปลี่ยนเป็นเลขรูปแบบใหม่แล้ว: ${[recoded.docs && `เอกสาร ${E.fmt.int(recoded.docs)} รายการ`, recoded.items && `สินค้า ${recoded.items} รายการ`].filter(Boolean).join(' · ')}`, 'info', 6000), 300);
      if (E.store.upgradeNames()) setTimeout(() => E.ui.toast('เปลี่ยนชื่อศูนย์และสาขาเป็นบ้านพรรณ์นลินแล้ว', 'info', 6000), 300);
      if (E.seed.needsPhase2 && E.seed.needsPhase2()) { E.seed.phase2(); up.push('การดูแล ยา เวร Home Care อุปกรณ์ คลัง อาหาร'); }
      if (E.seed.needsPhase3 && E.seed.needsPhase3()) { E.seed.phase3(); up.push('ผู้จำหน่าย จัดซื้อ โรงพยาบาล เหตุฉุกเฉิน คุณภาพ เอกสาร'); }
      if (E.seed.needsPhase4 && E.seed.needsPhase4()) { E.seed.phase4(); up.push('ใบแจ้งหนี้ การรับชำระ ค่าใช้จ่าย เงินเดือน งบประมาณ ย้อนหลัง 6 เดือน'); }
      if (E.seed.needsNursing && E.seed.needsNursing()) { E.seed.nursing(); up.push('แบบประเมิน ใบส่งเวร รายงานให้ญาติ'); }
      if (up.length) setTimeout(() => E.ui.toast('อัปเกรดข้อมูลแล้ว: เพิ่มข้อมูลตัวอย่าง' + up.join(' และ '), 'info', 6000), 300);
    }
    if (!E.store.quotaChars()) E.store.probeQuota();
    App.applyDisplay();
    if (!E.auth.user()) return renderLogin();
    renderShell();
    App.route();
    const u = E.store.usage();
    if (u.pct >= 80) E.ui.toast(`พื้นที่จัดเก็บใช้ไป ${u.pct.toFixed(0)}% — กรุณา Backup และล้างข้อมูลที่ไม่ใช้`, 'warn', 6000);
  }
  App.boot = boot;
  window.addEventListener('hashchange', () => { if (E.auth.user()) App.route(); });
  document.addEventListener('DOMContentLoaded', boot);

  /* จำแท็บที่เปิดอยู่ของแต่ละเมนู (ลิงก์ #/menu/tab เปิดแท็บนั้นครั้งแรก แล้วรีเฟรชหน้าได้โดยไม่เด้งกลับ) */
  const tabState = {};
  App.pickTab = (key, params, dflt) => {
    if (params && params[0]) { tabState[key] = params[0]; history.replaceState(null, '', '#/' + key); current.params = []; }
    return tabState[key] || dflt;
  };
  App.setTab = (key, t) => { tabState[key] = t; };
  E.app = App;
})(window.ECEMS);
