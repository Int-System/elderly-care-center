/* เมนู 27 — ผังศูนย์ 3D Real-time (Phase 7)
 * สร้างภาพ 3 มิติของแต่ละสาขาจากข้อมูลจริง: ห้อง เตียง (สีตามสถานะ) ผู้สูงอายุนอนหายใจบนเตียง
 * พนักงานเดินจากจุดพักไปดูแลผู้สูงอายุที่ตัวเองรับผิดชอบตามเวลาจริง (คำนวณใน calc5.js — ไม่ใช่แอนิเมชันเล่นวน)
 * three.js r147 (UMD) โหลดเมื่อเปิดเมนูนี้: ใช้ไฟล์ใน lib/ ก่อน ถ้าไม่มีโหลดจาก CDN · ไม่รองรับ WebGL → ผังเตียง 2D
 */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const S = () => E.store, F = () => E.fmt, C = () => E.calc, U = () => E.ui, A = () => E.auth;
  const CDN = 'https://cdn.jsdelivr.net/npm/three@0.147.0/';
  const LIBS = [
    ['lib/three.min.js', CDN + 'build/three.min.js', () => window.THREE],
    ['lib/OrbitControls.js', CDN + 'examples/js/controls/OrbitControls.js', () => window.THREE && window.THREE.OrbitControls],
    ['lib/CSS2DRenderer.js', CDN + 'examples/js/renderers/CSS2DRenderer.js', () => window.THREE && window.THREE.CSS2DRenderer]
  ];
  /* ---------- ชุดสี (เลือกได้ในแถบเครื่องมือ · เก็บใน settings.f3dPalette) ---------- */
  const R = (body, pants, ring, accent) => ({ body, pants, ring, accent: accent == null ? ring : accent });
  const PALETTES = {
    vivid: { name: 'A · สดใส', sky: ['#8fd3ee', '#e4f4fa'], exposure: 1.0,
      grass: 0xa8d58f, plinth: 0xd5dde2, slab: 0xe8edf1, wood: 0xe8b67a, tile: 0xe3ebf1, wall: 0xffffff, cap: 0x0d9488, guide: 0x2dd4bf, headb: 0x0f766e, sofa: 0x0d9488, rug: 0xfde68a, sheet: 0xffffff, frame: 0xdfe6ea,
      beds: { available: 0x16a34a, reserved: 0x0ea5e9, occupied: 0x0d9488, maintenance: 0x94a3b8, unavailable: 0xdc2626 },
      roles: { nurse: R(0xffffff, 0xffffff, 0xe11d48), asst: R(0x2563eb, 0x1e3a8a, 0x2563eb, 0xffffff), care: R(0x7c3aed, 0x3b0764, 0x7c3aed), mgr: R(0x1e293b, 0x0f172a, 0xf59e0b), house: R(0xdb2777, 0x334155, 0xdb2777), kitchen: R(0xf97316, 0x334155, 0xf97316), other: R(0x64748b, 0x334155, 0x64748b) } },
    clinical: { name: 'B · โรงพยาบาลทันสมัย', sky: ['#bfdbfe', '#eff6ff'], exposure: 1.05,
      grass: 0xbfe3c9, plinth: 0xdbe4ea, slab: 0xeef3f7, wood: 0x9fd9cc, tile: 0xeef3f8, wall: 0xffffff, cap: 0x0369a1, guide: 0x38bdf8, headb: 0x0369a1, sofa: 0x0ea5e9, rug: 0xe0f2fe, sheet: 0xffffff, frame: 0xe2e8f0,
      beds: { available: 0x10b981, reserved: 0x6366f1, occupied: 0x0284c7, maintenance: 0x94a3b8, unavailable: 0xef4444 },
      roles: { nurse: R(0xffffff, 0xffffff, 0x0ea5e9), asst: R(0x38bdf8, 0x0c4a6e, 0x0284c7, 0xffffff), care: R(0x14b8a6, 0x134e4a, 0x0f766e), mgr: R(0x0f172a, 0x0f172a, 0x0ea5e9), house: R(0xf472b6, 0x334155, 0xdb2777), kitchen: R(0xfb923c, 0x334155, 0xea580c), other: R(0x94a3b8, 0x334155, 0x64748b) } },
    warm: { name: 'C · อบอุ่นแบบรีสอร์ต', sky: ['#fbd9a8', '#fdf3e4'], exposure: 1.0,
      grass: 0x9cc27a, plinth: 0xe0d2bf, slab: 0xf3e8d8, wood: 0xc98b55, tile: 0xefe2cf, wall: 0xfffaf2, cap: 0xb45309, guide: 0xf59e0b, headb: 0x7c2d12, sofa: 0xb45309, rug: 0xfed7aa, sheet: 0xfffbf5, frame: 0xe7dccd,
      beds: { available: 0x65a30d, reserved: 0x0891b2, occupied: 0xc2410c, maintenance: 0xa8a29e, unavailable: 0xb91c1c },
      roles: { nurse: R(0xffffff, 0xffffff, 0xbe123c), asst: R(0x0891b2, 0x164e63, 0x0891b2, 0xffffff), care: R(0x7e22ce, 0x3b0764, 0x7e22ce), mgr: R(0x3f2d20, 0x1c1917, 0xd97706), house: R(0xdb2777, 0x44403c, 0xdb2777), kitchen: R(0xea580c, 0x44403c, 0xea580c), other: R(0x78716c, 0x44403c, 0x78716c) } },
    dark: { name: 'D · ศูนย์ควบคุม (จอ TV)', sky: ['#050b18', '#13203a'], exposure: 1.15, dark: true,
      grass: 0x1c3326, plinth: 0x1e293b, slab: 0x1e293b, wood: 0x3b4a63, tile: 0x243247, wall: 0x475569, cap: 0x22d3ee, guide: 0x22d3ee, headb: 0x0e7490, sofa: 0x155e75, rug: 0x334155, sheet: 0xcbd5e1, frame: 0x64748b,
      beds: { available: 0x22c55e, reserved: 0x818cf8, occupied: 0x06b6d4, maintenance: 0x64748b, unavailable: 0xf43f5e },
      roles: { nurse: R(0xf8fafc, 0xf8fafc, 0x22d3ee), asst: R(0x3b82f6, 0x1e3a8a, 0x3b82f6, 0xffffff), care: R(0xa855f7, 0x3b0764, 0xa855f7), mgr: R(0x64748b, 0x1e293b, 0xfacc15), house: R(0xec4899, 0x334155, 0xec4899), kitchen: R(0xfb923c, 0x334155, 0xfb923c), other: R(0x94a3b8, 0x334155, 0x94a3b8) } }
  };
  const palette = () => PALETTES[S().settings().f3dPalette] || PALETTES.vivid;
  const ROLE_OF = { 'พยาบาล': 'nurse', 'ผู้ช่วยพยาบาล': 'asst', 'ผู้ดูแลผู้สูงอายุ': 'care', 'ผู้จัดการสาขา': 'mgr', 'แม่บ้าน': 'house', 'พนักงานครัว': 'kitchen' };
  const I = n => E.icon(n);   // ไอคอนเส้นชุดเดียวกับทั้งระบบ
  const ROLE_INFO = { nurse: [I('stethoscope'), 'พยาบาล'], asst: [I('syringe'), 'ผู้ช่วยพยาบาล'], care: [I('hand'), 'ผู้ดูแลผู้สูงอายุ'], mgr: [I('award'), 'ผู้จัดการ'], house: [I('broom'), 'แม่บ้าน'], kitchen: [I('chef'), 'ครัว'], other: [I('user'), 'อื่น ๆ'] };
  const FLAG_ICON = { vital: 'pulse', med_overdue: 'clock', med_due: 'pill', incident: 'warn', away: 'hospital' };
  const roleOf = pos => ROLE_OF[pos] || 'other';
  const hex = n => '#' + n.toString(16).padStart(6, '0');
  const pad = n => String(n).padStart(2, '0');
  const hms = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); };
  const hm = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };

  const st = { branchId: null, buildingId: null, floor: null, mode: 'live', simDate: null, simMs: null, speed: 10, playing: true, mask: false, labels: true, filter: '', carer: '', level: '' };
  let viewer = null;

  /* ---------- โหลด three.js ---------- */
  const loadScript = src => new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src;
    s.onload = res; s.onerror = () => { s.remove(); rej(new Error(src)); };
    document.head.appendChild(s);
  });
  let libPromise = null;
  const loadLibs = () => libPromise || (libPromise = (async () => {
    for (const [local, cdn, ok] of LIBS) {
      if (ok()) continue;
      try { await loadScript(local); } catch (e) { /* ไม่มีไฟล์ในเครื่อง → CDN */ }
      if (!ok()) { try { await loadScript(cdn); } catch (e) { /* แจ้งด้านล่าง */ } }
      if (!ok()) throw new Error('โหลด three.js ไม่สำเร็จ (ไม่มีไฟล์ใน lib/ และเชื่อมต่อ CDN ไม่ได้)');
    }
  })().catch(e => { libPromise = null; throw e; }));
  const webglOK = () => { try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl'))); } catch (e) { return false; } };

  /* ---------- หน้า ---------- */
  function render(el, params) {
    if (params && params[0] === 'here' && params[1]) return confirmHere(params[1]);
    const branches = A().scopedBranches();
    if (!branches.length) { el.appendChild(U().empty('ยังไม่มีสาขา')); return; }
    if (!branches.some(b => b.id === st.branchId)) st.branchId = (branches.find(b => b.status === 'active') || branches[0]).id;
    const buildings = C().f3dBuildings(st.branchId);
    if (!buildings.some(b => b.id === st.buildingId)) st.buildingId = buildings.length ? buildings[0].id : null;
    const floors = st.buildingId ? C().f3dFloors(st.buildingId) : [];
    if (st.floor !== 'all' && !floors.some(f => f.id === st.floor)) st.floor = floors.length ? floors[0].id : null;
    const key = [st.branchId, st.buildingId, st.floor, (A().user() || {}).id, A().canViewHealth(), S().settings().f3dPalette || 'vivid'].join('|');   // เปลี่ยนผู้ใช้/สิทธิ์ → สร้างใหม่
    if (viewer && !viewer.disposed && viewer.key === key) {
      const old = viewer.root.querySelector('.page-head');
      if (old) old.replaceWith(head(branches, buildings, floors));
      el.appendChild(viewer.root); viewer.attached(); return;
    }
    if (viewer) viewer.dispose();
    viewer = null;
    const root = U().h('<div class="f3d"></div>');
    el.appendChild(root);
    root.appendChild(head(branches, buildings, floors));
    if (!floors.length) {
      root.appendChild(U().empty('สาขานี้ยังไม่มีอาคาร/ชั้น/ห้อง', A().can('rooms', 'edit') ? 'ไปสร้างอาคาร ชั้น และห้อง' : null, () => E.app.go('#/rooms')));
      return;
    }
    const body = U().h('<div></div>'); root.appendChild(body);
    body.appendChild(U().spinner());
    if (!webglOK()) { fallback(body, 'Browser หรือเครื่องนี้ไม่รองรับ WebGL'); return; }
    loadLibs().then(() => {
      if (!root.isConnected) return;
      body.innerHTML = '';
      try { viewer = createViewer(root, body, key); }
      catch (e) { console.error(e); fallback(body, e.message); }
    }).catch(e => { if (root.isConnected) { body.innerHTML = ''; fallback(body, e.message); } });
  }

  function head(branches, buildings, floors) {
    const br = S().get('branches', st.branchId);
    const h = U().h(`<div class="page-head f3d-head"><div><h2>ผังศูนย์ 3D</h2></div>${branches.length > 1 ? '' : `<span class="sub">${esc(br.name)}</span>`}<div class="spacer"></div>
      <div class="row">
        ${branches.length > 1 ? `<select class="f-br" style="width:auto" aria-label="สาขา">${branches.map(b => `<option value="${b.id}" ${b.id === st.branchId ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>` : ''}
        ${buildings.length > 1 ? `<select class="f-bd" style="width:auto" aria-label="อาคาร">${buildings.map(b => `<option value="${b.id}" ${b.id === st.buildingId ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>` : ''}
        ${floors.length ? `<select class="f-fl" style="width:auto" aria-label="ชั้น">${floors.map(f => `<option value="${f.id}" ${f.id === st.floor ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}${floors.length > 1 ? `<option value="all" ${st.floor === 'all' ? 'selected' : ''}>ทุกชั้น (แยกชั้น)</option>` : ''}</select>` : ''}
      </div></div>`);
    const on = (sel, fn) => { const x = h.querySelector(sel); if (x) x.addEventListener('change', () => { fn(x.value); E.app.route(); }); };
    on('.f-br', v => { st.branchId = v; st.buildingId = null; st.floor = null; });
    on('.f-bd', v => { st.buildingId = v; st.floor = null; });
    on('.f-fl', v => { st.floor = v; });
    return h;
  }

  function fallback(el, why) {
    el.appendChild(U().h(`<div class="alert warn" style="margin-bottom:12px">แสดงผัง 3D ไม่ได้: ${esc(why)} — แสดงผังเตียง 2D แทน
      <div class="small">ใช้งานออฟไลน์: วางไฟล์ three.js r147 (three.min.js, OrbitControls.js, CSS2DRenderer.js) ในโฟลเดอร์ lib/ — ดู README</div></div>`));
    const br = S().get('branches', st.branchId);
    const box = U().h('<div></div>'); el.appendChild(box);
    if (E.bedMap2D && br) E.bedMap2D(box, br);
  }

  /* ลิงก์ QR ประจำเตียง: #/facility3d/here/<bedId> */
  function confirmHere(bedId) {
    try { E.svc.confirmPresence(bedId); U().toast('ยืนยันตำแหน่งแล้ว: อยู่ที่ ' + C().bedLabel(S().get('beds', bedId))); }
    catch (e) { U().toast(e.message, 'error'); }
    setTimeout(() => E.app.go('#/facility3d'), 0);
  }

  /* ================== ตัวแสดงผล 3D ================== */
  function createViewer(root, body, key) {
    const T = window.THREE, G = C().F3D;
    if (T.ColorManagement) T.ColorManagement.legacyMode = false;   // สี hex = sRGB จริง (เดิมจางเพราะถูกตีความเป็น linear)
    const P = palette(), BED_COLORS = P.beds, roleColor = pos => P.roles[roleOf(pos)];
    const br = S().get('branches', st.branchId);
    const v = { key, root, disposed: false };
    const canHealth = A().canViewHealth();
    const me = A().user();
    const levels = (F().labels.selfCare || []);

    body.innerHTML = `
      <div class="f3d-toolbar">
        <div class="seg" role="group" aria-label="โหมด">
          <button class="btn sm" data-mode="live">Real-time</button><button class="btn sm" data-mode="sim">จำลอง 24 ชม.</button><button class="btn sm" data-mode="tv">จอแสดงผล (TV)</button>
        </div>
        <div class="seg" role="group" aria-label="มุมกล้อง">
          <button class="btn sm" data-cam="high">มุมสูง</button><button class="btn sm" data-cam="top">มองบน (2D)</button><button class="btn sm" data-cam="walk">เดินชม</button>
        </div>
        <button class="btn sm f-explode" hidden title="แยกชั้นออกจากกันให้มองเห็นทุกชั้น">${I('layers')}แยกชั้น</button>
        <div class="spacer"></div>
        <label class="f3d-find">${I('search')}<input type="search" class="f-q" placeholder="ค้นหาชื่อผู้สูงอายุ" title="พิมพ์ชื่อแล้วกด Enter" aria-label="ค้นหาชื่อผู้สูงอายุ" list="f3d-names"></label>
        <details class="f3d-opt"><summary class="btn sm">${I('sliders')}ตัวเลือก<span class="n" hidden></span></summary>
          <div class="pop">
            <h4>แสดงเฉพาะ</h4>
            <label>เตียง<select class="f-filter"><option value="">ทุกเตียง</option><option value="available">เฉพาะเตียงว่าง</option><option value="alert">เฉพาะผู้มีแจ้งเตือน</option></select></label>
            <label>ผู้ดูแล<select class="f-carer"><option value="">ผู้ดูแลทุกคน</option></select></label>
            <label>ระดับการดูแล<select class="f-level"><option value="">ทุกระดับการดูแล</option>${levels.map(l => `<option>${esc(l)}</option>`).join('')}</select></label>
            <button type="button" class="btn sm ghost f-clear" hidden>ล้างตัวกรอง</button>
            <h4>การแสดงผล</h4>
            <label class="chk"><input type="checkbox" class="f-lbl" checked> แสดงป้ายชื่อ</label>
            <label class="chk"><input type="checkbox" class="f-mask"> ปกปิดชื่อ</label>
            <label class="chk" title="ระบายสีพื้นห้องตามจำนวนงานใน 1 ชม. ข้างหน้า + งานเลยเวลา + แจ้งเตือน"><input type="checkbox" class="f-load"> ระบายสีตามภาระงาน</label>
            <label>ชุดสี<select class="f-pal">${Object.keys(PALETTES).map(k => `<option value="${k}" ${PALETTES[k] === P ? 'selected' : ''}>${esc(PALETTES[k].name)}</option>`).join('')}</select></label>
            <label title="ประหยัด = ปิดเงา ลดความละเอียด จำกัด 30 ภาพ/วินาที · อัตโนมัติ = สลับเป็นประหยัดเองเมื่อภาพกระตุก">คุณภาพ<select class="f-qual"><option value="auto">อัตโนมัติ</option><option value="high">สูง</option><option value="eco">ประหยัด</option></select></label>
            <div class="small muted o-stat"></div>
          </div></details>
        <datalist id="f3d-names"></datalist>
      </div>
      <div class="f3d-sim" hidden>
        <span class="badge tone-warn">โหมดจำลอง — ไม่บันทึกหรือเปลี่ยนข้อมูลจริง</span>
        <input type="date" class="f-sdate" style="width:auto"><button class="btn sm f-play"></button>
        <input type="range" class="f-slider" min="0" max="1439" step="1" style="flex:1;min-width:160px" aria-label="เวลา">
        <b class="f-stime">--:--</b>
        <select class="f-speed" style="width:auto" aria-label="ความเร็ว"><option value="1">1×</option><option value="10">10×</option><option value="60">60×</option></select>
      </div>
      <div class="f3d-summary"></div>
      <div class="f3d-main">
        <div class="f3d-stage">
          <div class="f3d-hud"><div class="clock">--:--:--</div><div class="small mode"></div><div class="small upd"></div><div class="small emg" hidden></div><div class="small q"></div></div>
          <details class="f3d-legend"><summary>${I('palette')}คำอธิบายสี</summary>
            <div>${Object.keys(BED_COLORS).map(k => `<span><i style="background:${hex(BED_COLORS[k])}"></i>${esc(F().statusText('bedStatus', k))}</span>`).join('')}</div>
            <div>${Object.keys(ROLE_INFO).map(k => `<span><i class="p" style="background:${hex(P.roles[k].ring)}"></i>${ROLE_INFO[k][0]} ${esc(ROLE_INFO[k][1])}</span>`).join('')}</div>
            <div><span><i class="p" style="background:#fbbf24"></i>กำลังดูแล / เลือก</span><span><i class="p" style="background:#f97316"></i>งานเลยเวลา</span><span><i class="p" style="background:#ef4444"></i>แจ้งเตือน</span><span><i class="p" style="background:#22c55e"></i>ดูแลแล้ว</span></div>
            <div class="lg-load">ภาระงาน: <span class="ramp"></span> น้อย → มาก</div>
          </details>
          <details class="f3d-feed"><summary><b>${I('bolt')}เกิดอะไรขึ้นตอนนี้</b><span class="last"></span></summary><ul class="list"></ul></details>
          <div class="f3d-tip" role="tooltip"></div>
          <canvas class="f3d-mini" title="แผนที่ย่อ — คลิกเพื่อย้ายกล้องไปจุดนั้น" aria-label="แผนที่ย่อ"></canvas>
          <div class="f3d-tvbar" hidden><button class="btn sm f3d-tourbtn" title="กล้องพาชมทีละโซน และหยุดที่เตียงที่มีเหตุฉุกเฉิน/แจ้งเตือน/งานเลยเวลา">${I('video')}<span class="tx"> พาทัวร์: เปิด</span></button><button class="btn sm f3d-snd" title="เสียงเตือนเบา ๆ เมื่อมีงานเลยเวลาหรือแจ้งเตือนใหม่">${I('bell')}<span class="tx"> เสียงเตือน: เปิด</span></button><button class="btn sm f3d-exit-tv" title="ออกจากโหมดจอแสดงผล">✕<span class="tx"> ออกจากโหมดจอแสดงผล</span></button></div>
          <div class="f3d-ding" aria-live="polite"></div><div class="f3d-tour" hidden aria-live="polite"></div>
        </div>
        <aside class="f3d-panel card card-pad"></aside>
      </div>
      <div class="f3d-tl card"><div class="tl-head"><b>${I('clock')}งานที่กำลังจะมา</b><span class="small muted">ย้อน 30 นาที → ล่วงหน้า 2 ชม. · ตัวเลข = จำนวนราย · คลิกเพื่อไปที่เตียง</span>
        <span class="tl-key small"><i class="k done"></i>ทำแล้ว <i class="k now"></i>ถึงเวลา <i class="k late"></i>เลยเวลา <i class="k"></i>กำลังจะมา</span></div><div class="tl-body"></div></div>
      <p class="small muted" style="margin-top:8px">ตำแหน่งพนักงานมาจาก <b>การยืนยัน "อยู่ที่เตียงนี้"</b> ล่าสุด หรือ <b>จำลองจากการมอบหมายงาน/ตารางยา/แผนการดูแล</b> — ไม่ใช่ GPS ภายในอาคาร ·
        Real-time ซิงก์ได้เฉพาะแท็บใน Browser เดียวกันบนเครื่องนี้ (ใช้งานหลายเครื่องต้องมี Backend + WebSocket)</p>`;
    const $ = s => body.querySelector(s);
    const stage = $('.f3d-stage'), panel = $('.f3d-panel');

    /* ---- three.js พื้นฐาน ---- */
    const renderer = new T.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = P.exposure;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    const labelR = new T.CSS2DRenderer();
    Object.assign(labelR.domElement.style, { position: 'absolute', left: '0', top: '0' });
    labelR.domElement.className = 'f3d-labels';
    stage.prepend(labelR.domElement); stage.prepend(renderer.domElement);
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(42, 1, 0.1, 600);
    const controls = new T.OrbitControls(camera, labelR.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI / 2 - 0.05; controls.minDistance = 2; controls.maxDistance = 220;
    controls.autoRotateSpeed = 0.6;
    const hemi = new T.HemisphereLight(0xffffff, 0xb9c7cf, 0.75), amb = new T.AmbientLight(0xffffff, 0.18);
    scene.add(hemi, amb);
    const sun = new T.DirectionalLight(0xfff4e5, 1.0);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
    scene.add(sun, sun.target);

    /* พื้นผิว (วาดด้วย canvas — ไม่ต้องโหลดไฟล์ภาพ) */
    const texs = [];
    const canvasTex = (w, h, draw, rep) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
      const tx = new T.CanvasTexture(c); tx.encoding = T.sRGBEncoding;
      tx.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      if (rep) tx.wrapS = tx.wrapT = T.RepeatWrapping;
      texs.push(tx); return tx;
    };
    const sky = canvasTex(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, P.sky[0]); gr.addColorStop(0.6, P.sky[1]); gr.addColorStop(1, P.sky[1]); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    scene.background = sky;
    const woodTex = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, w, h);
      const rows = 8, rh = h / rows;
      for (let i = 0; i < rows; i++) {
        const tone = [0, 10, -6, 6, -10, 4, -3, 8][i];
        g.fillStyle = `rgb(${236 + tone},${236 + tone},${236 + tone})`; g.fillRect(0, i * rh, w, rh);
        for (let k = 0; k < 18; k++) { g.fillStyle = `rgba(60,60,60,${0.04 + Math.random() * 0.06})`; g.fillRect(Math.random() * w, i * rh + Math.random() * rh, 30 + Math.random() * 90, 1.2); }
        g.fillStyle = 'rgba(40,40,40,.3)'; g.fillRect(0, i * rh, w, 2);
        const off = ((i * 197) % 400) + 40; g.fillRect(off, i * rh, 2, rh);
      }
    }, true);
    const tileTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#f1f1f1'; g.fillRect(0, 0, w / 2, h / 2); g.fillRect(w / 2, h / 2, w / 2, h / 2);
      g.strokeStyle = '#d4d4d4'; g.lineWidth = 3; g.strokeRect(0, 0, w / 2, h / 2); g.strokeRect(w / 2, h / 2, w / 2, h / 2); g.strokeRect(w / 2, 0, w / 2, h / 2); g.strokeRect(0, h / 2, w / 2, h / 2);
    }, true);
    const grassTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#f0f0f0'; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${60 + Math.random() * 60},${60 + Math.random() * 60},${60 + Math.random() * 60},${0.08 + Math.random() * 0.12})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    }, true);

    const arrowTex = canvasTex(128, 64, (g, w, h) => {            // ลูกศรบนเส้นทางเดิน (เลื่อนด้วย offset)
      g.clearRect(0, 0, w, h); g.strokeStyle = '#ffffff'; g.lineWidth = 11; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(42, 14); g.lineTo(76, 32); g.lineTo(42, 50); g.stroke();
    }, true);
    const glowTex = canvasTex(128, 128, (g, w, h) => {             // แสงโคมไฟตกกระทบ (วงนุ่ม)
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    const aoTex = canvasTex(8, 64, (g, w, h) => {                 // เงาซอกมุมตีนผนัง: เข้มชิดผนัง (v=0 ด้านล่างภาพ) → จางออก
      for (let y = 0; y < h; y++) { const k = y / (h - 1); g.fillStyle = `rgba(0,0,0,${(k * k).toFixed(3)})`; g.fillRect(0, y, w, 1); }
    });
    const blobTex = canvasTex(64, 64, (g, w, h) => {              // เงานุ่มใต้เตียง/เก้าอี้/คน
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });

    /* วัสดุ/รูปทรงที่ใช้ร่วมกัน (dispose ตอนปิด) */
    const M = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.85, metalness: 0 }, o || {}));
    const mats = {
      slab: M(P.slab), plinth: M(P.plinth), grass: M(P.grass, { map: grassTex, roughness: 1 }), tile: M(P.tile, { map: tileTex, roughness: 0.6 }),
      wall: M(P.wall, { roughness: 0.95 }), cap: M(P.cap, { roughness: 0.6 }), guide: M(P.guide, { roughness: 0.5 }),
      teal: M(0x0f766e, { roughness: 0.5 }), white: M(0xffffff, { roughness: 0.5 }), dark: M(0x334155, { roughness: 0.4 }), screen: M(0x0b1220, { roughness: 0.2, emissive: 0x0e7490, emissiveIntensity: 0.35 }),
      lightWood: M(0xd8b98f, { roughness: 0.8 }), wood: M(0xb08968, { roughness: 0.8 }), sofa: M(P.sofa, { roughness: 0.95 }), rug: M(P.rug, { roughness: 1 }),
      pot: M(0xe7e5e4, { roughness: 0.7 }), leaf: M(0x4d9a6a, { roughness: 0.9 }), leaf2: M(0x6bb38a, { roughness: 0.9 }), trunk: M(0x8b6b4a, { roughness: 1 }),
      frame: M(P.frame, { roughness: 0.45, metalness: 0.15 }), base: M(0x94a3b8, { roughness: 0.5, metalness: 0.3 }), headb: M(P.headb, { roughness: 0.55 }), rail: M(0xb6c2cc, { roughness: 0.3, metalness: 0.5 }),
      sheet: M(P.sheet, { roughness: 0.9 }), propFood: M(0xf59e0b, { roughness: 0.8 }), propPill: M(0xef4444, { roughness: 0.4 }), propCuff: M(0x1d4ed8, { roughness: 0.7 }), propTowel: M(0x7dd3fc, { roughness: 1 }), mattress: M(0xffffff, { roughness: 0.9 }), pillow: M(0xfdfdfd, { roughness: 0.95 }),
      skin: M(0xf1c9a0, { roughness: 0.7 }), hair: M(0x2b2f36, { roughness: 0.8 }), gray: M(0xd6d3d1, { roughness: 0.9 }), pants: M(0x334155), shoe: M(0x1f2937),
      tree: M(0xffffff, { roughness: 0.9 }), woodFloor: M(P.wood, { map: woodTex, roughness: 0.75 }),
      pBody: M(0xbfe8e1, { roughness: 0.95 }), stationMat: new T.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.28, depthWrite: false }),
      focus: new T.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.45, depthWrite: false }),
      hover: new T.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false }),
      glow: new T.MeshBasicMaterial({ color: 0xffb04d, map: glowTex, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }),
      lampShade: M(0xfff3dc, { roughness: 0.6, emissive: 0xffb347, emissiveIntensity: 0.12 }), lampBase: M(0x94a3b8, { roughness: 0.4, metalness: 0.4 }),
      route: new T.MeshBasicMaterial({ map: arrowTex, color: 0xffffff, transparent: true, depthWrite: false, toneMapped: false }),
      routeUnder: new T.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false }),
      pin: M(0xf97316, { roughness: 0.4, emissive: 0xf97316, emissiveIntensity: 0.35 }),
      pinRing: new T.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false }),
      ao: new T.MeshBasicMaterial({ color: 0x000000, map: aoTex, transparent: true, opacity: P.dark ? 0.5 : 0.3, depthWrite: false, toneMapped: false }),
      blob: new T.MeshBasicMaterial({ color: 0x000000, map: blobTex, transparent: true, opacity: P.dark ? 0.55 : 0.34, depthWrite: false, toneMapped: false }),
      load: new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }),
      floorEdge: new T.LineBasicMaterial({ color: 0x2dd4bf, toneMapped: false }),
      floorGlow: new T.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.32, depthWrite: false, toneMapped: false }),
      wcFrame: M(0x475569, { roughness: 0.35, metalness: 0.6 }), wcSeat: M(0x1e3a8a, { roughness: 0.8 }), tire: M(0x1f2937, { roughness: 0.9 })
    };
    /* ผนังจางเมื่อซูมใกล้: เจาะช่องโปร่ง (dither) เฉพาะผนังที่อยู่ระหว่างกล้องกับจุดที่มอง — คงตีนผนัง 30 ซม. ไว้ให้เห็นขอบห้อง */
    const cut = { uCutCam: { value: new T.Vector3() }, uCutTgt: { value: new T.Vector3() }, uCutAmt: { value: 0 }, uCutRad: { value: 2.8 } };
    const cutaway = m => {
      m.customProgramCacheKey = () => 'f3d-cut';
      m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, cut);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCutW; varying float vCutLY;')
          .replace('#include <project_vertex>', `#include <project_vertex>
            vec4 cutP = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              cutP = instanceMatrix * cutP;
            #endif
            vCutLY = cutP.y; vCutW = (modelMatrix * cutP).xyz;`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCutW; varying float vCutLY; uniform vec3 uCutCam; uniform vec3 uCutTgt; uniform float uCutAmt; uniform float uCutRad;')
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
            if (uCutAmt > 0.001 && vCutLY > 0.3) {
              vec3 seg = uCutTgt - uCutCam; float L2 = max(dot(seg, seg), 1e-4);
              float s = dot(vCutW - uCutCam, seg) / L2;
              if (s > 0.0 && s < 1.0 - 0.7 / sqrt(L2)) {
                float r = mix(0.5, uCutRad, s), d = length(vCutW - (uCutCam + seg * s));
                float k = (1.0 - smoothstep(r * 0.5, r, d)) * uCutAmt;
                float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
                if (k > n * 0.96 + 0.02) discard;
              }
            }`);
      };
    };
    cutaway(mats.wall); cutaway(mats.cap);
    const cap = (r, l) => new T.CapsuleGeometry(r, l, 6, 14);
    const geo = {
      unit: new T.BoxGeometry(1, 1, 1), cyl: new T.CylinderGeometry(0.5, 0.5, 1, 20), sphere: new T.SphereGeometry(0.5, 18, 14), ico: new T.IcosahedronGeometry(1, 1), disc: new T.CircleGeometry(1, 40),
      base: new T.BoxGeometry(G.BED_W * 0.8, 0.26, G.BED_L * 0.8), frame: new T.BoxGeometry(G.BED_W, 0.1, G.BED_L),
      sheet: new T.BoxGeometry(G.BED_W * 0.94, 0.12, G.BED_L * 0.95), blanket: new T.BoxGeometry(G.BED_W * 0.98, 0.07, G.BED_L * 0.62),
      head: new T.BoxGeometry(G.BED_W + 0.04, 0.62, 0.07), foot: new T.BoxGeometry(G.BED_W + 0.04, 0.34, 0.06), rail: new T.BoxGeometry(0.03, 0.1, G.BED_L * 0.42),
      pillow: new T.BoxGeometry(G.BED_W * 0.62, 0.1, 0.34), table: new T.BoxGeometry(0.42, 0.55, 0.4),
      pHead: new T.SphereGeometry(0.12, 18, 14), pHair: new T.SphereGeometry(0.126, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), pBody: cap(0.21, 0.72), pChest: cap(0.18, 0.14), pArm: cap(0.045, 0.36),
      leg: cap(0.075, 0.6), torso: cap(0.2, 0.3), sArm: cap(0.055, 0.38), sHead: new T.SphereGeometry(0.13, 18, 14), cap: new T.SphereGeometry(0.137, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), shoe: new T.BoxGeometry(0.12, 0.07, 0.22),
      ring: new T.RingGeometry(0.3, 0.46, 40), focus: new T.PlaneGeometry(G.BED_W + 0.6, G.BED_L + 0.6),
      pin: new T.ConeGeometry(0.17, 0.44, 20), lampShade: new T.CylinderGeometry(0.075, 0.12, 0.15, 18, 1, true), lampPole: new T.CylinderGeometry(0.018, 0.03, 0.24, 8),
      glow: new T.CircleGeometry(1.5, 32).rotateX(-Math.PI / 2),
      chefHat: new T.CylinderGeometry(0.13, 0.11, 0.24, 18), star: new T.OctahedronGeometry(0.09, 0), plate: new T.BoxGeometry(1, 1, 1),
      flat: new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), skirt: new T.CylinderGeometry(0.19, 0.28, 0.44, 22, 1, true), wheel: new T.TorusGeometry(0.27, 0.028, 8, 28),
      sTorso: cap(0.17, 0.26), thigh: cap(0.07, 0.3), shin: cap(0.06, 0.3)
    };
    mats.lampShade.side = T.DoubleSide;
    const staffMats = {}, ringMats = {};
    const roleMat = (key, color, o) => staffMats[key] || (staffMats[key] = M(color, Object.assign({ roughness: 0.7 }, o || {})));
    const ringMat = pos => { const c = roleColor(pos).ring; return ringMats[c] || (ringMats[c] = new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false })); };
    const focusGrp = new T.Group(), focusMesh = new T.Mesh(geo.focus, mats.focus); focusMesh.rotation.x = -Math.PI / 2; focusGrp.add(focusMesh); focusGrp.visible = false; scene.add(focusGrp);

    const label = (cls, html) => { const d = document.createElement('div'); d.className = 'f3d-lb ' + cls; d.innerHTML = html || ''; const o = new T.CSS2DObject(d); o.userData.html = html || ''; o.userData.cls = 'f3d-lb ' + cls; return o; };
    const setLabel = (o, html) => { if (o.userData.html !== html) { o.element.innerHTML = html; o.userData.html = html; o.userData.w = 0; } };
    const setCls = (o, cls) => { const c = 'f3d-lb ' + cls; if (o.userData.cls !== c) { o.userData.cls = c; o.element.className = c + (o.userData.hid ? ' hid' : ''); o.userData.w = 0; } };

    /* ---- สร้างชั้น ---- */
    let floors = [];          // [{L, group, y, beds:[info], mattress, patients:{bedId:group}, bedLabels:{bedId:obj}, own:[disposables], extra:[labels]}]
    const allBeds = {};       // bedId → {info, floor, idx}
    const displayedFloorIds = () => st.floor === 'all' ? C().f3dFloors(st.buildingId).map(f => f.id) : [st.floor];
    const dummy = new T.Object3D();
    const place = (x, y, z, yaw, lx, ly, lz) => { dummy.position.set(x, y, z); dummy.rotation.set(0, yaw, 0); dummy.translateX(lx || 0); dummy.translateY(ly || 0); dummy.translateZ(lz || 0); dummy.updateMatrix(); return dummy.matrix; };
    const inst = (g, m, n, cast) => { const x = new T.InstancedMesh(g, m, Math.max(1, n)); x.count = n; x.castShadow = cast !== false; x.receiveShadow = true; return x; };
    const mesh = (g, m, sx, sy, sz, x, y, z, cast) => { const o = new T.Mesh(g, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.castShadow = cast !== false; o.receiveShadow = true; return o; };
    const floorPlane = (w, d, rep, own) => { const g = new T.PlaneGeometry(w, d), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / rep, uv.getY(i) * d / rep); own.push(g); return g; };
    const decal = (text, own) => {
      const tx = canvasTex(512, 128, (g, w, h) => { g.font = '700 62px Sarabun, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(15,118,110,.6)'; g.fillText(text, w / 2, h / 2 + 4); });
      texs.pop(); own.push(tx);                       // เป็นของชั้นนี้ — คืนหน่วยความจำตอนสร้างชั้นใหม่
      const m = new T.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false }); own.push(m); return m;
    };

    function clearFloors() {
      floors.forEach(f => {
        f.group.traverse(o => { if (o.isCSS2DObject && o.element.parentNode) o.element.remove(); if (o.isInstancedMesh) o.dispose(); });
        f.own.forEach(x => x.dispose()); scene.remove(f.group);
      });
      floors = []; Object.keys(allBeds).forEach(k => delete allBeds[k]);
      if (v.clearVehicles) v.clearVehicles();
    }
    function plant(g, x, z, h) {
      g.add(mesh(geo.cyl, mats.pot, 0.34, 0.38, 0.34, x, 0.19, z));
      g.add(mesh(geo.ico, (x * 7 + z) % 2 > 1 ? mats.leaf : mats.leaf2, 0.3, h * 0.42, 0.3, x, 0.38 + h * 0.4, z));
    }
    function station(g, L) {
      const s = L.station;
      if (L.manual) { g.add(mesh(geo.unit, mats.teal, 1.6, 0.9, 0.6, s.x, 0.45, s.z - 0.9)); return; }
      const zN = G.COR / 2, zS = -G.COR / 2, W = G.STATION_W, cx = W / 2;
      // เคาน์เตอร์พยาบาล (ฝั่งเหนือของทางเดิน)
      g.add(mesh(geo.unit, mats.teal, W - 0.6, 0.95, 0.5, cx, 0.475, zN + 0.55));
      g.add(mesh(geo.unit, mats.white, W - 0.45, 0.05, 0.68, cx, 0.975, zN + 0.62));
      [-0.55, 0.55].forEach(dx => {
        g.add(mesh(geo.unit, mats.screen, 0.52, 0.32, 0.03, cx + dx, 1.25, zN + 0.74));
        g.add(mesh(geo.unit, mats.dark, 0.05, 0.22, 0.05, cx + dx, 1.08, zN + 0.77));
        g.add(mesh(geo.cyl, mats.dark, 0.42, 0.46, 0.42, cx + dx, 0.23, zN + 1.3));
      });
      g.add(mesh(geo.unit, mats.lightWood, W - 0.4, 1.7, 0.32, cx, 0.85, zN + G.ROOM_D - 0.25));
      plant(g, 0.35, zN + G.ROOM_D - 0.75, 1.1); plant(g, W - 0.3, zN + 2.0, 0.8);
      // มุมพักผ่อน (ฝั่งใต้)
      const zc = zS - G.ROOM_D / 2;
      g.add(mesh(geo.unit, mats.rug, W - 0.5, 0.012, 2.3, cx, 0.008, zc, false));
      g.add(mesh(geo.unit, mats.sofa, W - 0.9, 0.42, 0.8, cx, 0.21, zS - G.ROOM_D + 0.7));
      g.add(mesh(geo.unit, mats.sofa, W - 0.9, 0.52, 0.22, cx, 0.62, zS - G.ROOM_D + 0.38));
      g.add(mesh(geo.unit, mats.wood, 1.0, 0.36, 0.55, cx, 0.18, zc + 0.2));
      plant(g, 0.35, zS - G.ROOM_D + 0.35, 1.2); plant(g, W - 0.3, zS - 0.5, 0.9);
    }
    function trees(g, b) {
      const pts = [], m = 3.4;
      for (let x = b.minX - m; x <= b.maxX + m + 0.1; x += 4.6) pts.push([x, b.minZ - m]);
      for (let z = b.minZ + 1; z <= b.maxZ + m; z += 4.6) { if (Math.abs(z) > 2.8) pts.push([b.minX - m, z]); pts.push([b.maxX + m, z]); }   // เว้นทางเดินจากจุดรับผู้ป่วย
      const tr = inst(geo.cyl, mats.trunk, pts.length), cr = inst(geo.ico, mats.tree, pts.length), c = new T.Color();
      pts.forEach(([x, z], i) => {
        const s = 0.85 + ((i * 37) % 10) / 22;
        dummy.rotation.set(0, i, 0);
        dummy.position.set(x, 0.6 * s - 0.15, z); dummy.scale.set(0.22, 1.2 * s, 0.22); dummy.updateMatrix(); tr.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, 1.75 * s, z); dummy.scale.set(1.05 * s, 0.95 * s, 1.05 * s); dummy.updateMatrix(); cr.setMatrixAt(i, dummy.matrix);
        cr.setColorAt(i, c.setHSL(0.33 + ((i * 13) % 10) / 160, 0.32, 0.4 + ((i * 7) % 10) / 70));
      });
      dummy.scale.set(1, 1, 1); g.add(tr, cr);
    }
    /* ถนน + จุดรับผู้ป่วย + ทางเดินเข้าอาคาร (ฝั่งซ้ายของอาคาร ต่อจากปลายทางเดินกลาง) */
    function roadBay(g, L, b, own, R) {
      const rx = b.minX - 12, bx = b.minX - 7.2;
      L.site = { rx, lane: rx + 1.6, bx, entrance: { x: b.minX + 0.3, z: 0 } };
      g.add(mesh(geo.unit, mats.road, 7, 0.04, R * 0.9, rx, -0.13, b.cz, false));
      const n = Math.floor(R * 0.9 / 3.2), dash = inst(geo.unit, mats.white, n, false);
      for (let i = 0; i < n; i++) { dummy.position.set(rx, -0.105, b.cz - R * 0.45 + i * 3.2 + 1.6); dummy.rotation.set(0, 0, 0); dummy.scale.set(0.14, 0.02, 1.6); dummy.updateMatrix(); dash.setMatrixAt(i, dummy.matrix); }
      dummy.scale.set(1, 1, 1); g.add(dash);
      g.add(mesh(geo.unit, mats.bay, 4.6, 0.05, 8.4, bx, -0.11, 0, false));                                         // ลานจอดรับผู้ป่วย
      [[-2.3, 0, 0.12, 8.4], [2.3, 0, 0.12, 8.4], [0, -4.2, 4.6, 0.12], [0, 4.2, 4.6, 0.12]].forEach(([x, z, w, d]) => g.add(mesh(geo.unit, mats.bayLine, w, 0.02, d, bx + x, -0.075, z, false)));
      const dg = new T.PlaneGeometry(3.6, 0.9); own.push(dg);
      const o = new T.Mesh(dg, decal('จุดรับผู้ป่วย', own)); o.rotation.set(-Math.PI / 2, 0, Math.PI / 2); o.position.set(bx - 1.2, -0.07, 0); g.add(o);
      g.add(mesh(geo.unit, mats.tile, b.minX - bx - 2.2, 0.05, 1.9, (b.minX + bx + 2.3) / 2, -0.1, 0, false));        // ทางเดินเข้าอาคาร
      const sign = label('room', I('ambulance') + 'จุดรับผู้ป่วย'); sign.position.set(bx, 2.2, -4.6); sign.userData.prio = 30; g.add(sign);
    }
    const multiFloor = () => displayedFloorIds().length > 1;
    const floorGap = () => multiFloor() && st.explode !== false ? G.FLOOR_GAP * 2.3 : G.FLOOR_GAP;   // แยกชั้น = ห่างกันมากขึ้น มองเห็นชั้นล่าง
    function buildFloors() {
      clearFloors();
      const ids = displayedFloorIds();
      ids.forEach((fid, idx) => {
        const L = C().f3dLayout(fid); if (!L) return;
        const y = idx * floorGap(), g = new T.Group(); g.position.y = y; scene.add(g);
        const own = [], b = L.bounds;
        const flat = (geom, mat, x, yy, z) => { const o = new T.Mesh(geom, mat); o.rotation.x = -Math.PI / 2; o.position.set(x, yy, z); o.receiveShadow = true; g.add(o); return o; };
        if (idx === 0) {                       // สนามรอบอาคาร (ชั้นล่างสุด)
          const R = Math.max(b.w, b.d) * 2.4 + 40;
          flat(floorPlane(R, R, 6, own), mats.grass, b.cx, -0.17, b.cz);
          g.add(mesh(geo.unit, mats.plinth, b.w + 2.4, 0.1, b.d + 2.4, b.cx, -0.12, b.cz, false));
          trees(g, b);
          roadBay(g, L, b, own, R);
        }
        const slab = mesh(geo.unit, mats.slab, b.w, 0.12, b.d, b.cx, -0.06, b.cz, false); g.add(slab);
        flat(floorPlane(b.w, b.d, 1.2, own), mats.tile, b.cx, 0.002, b.cz);
        if (!L.manual) g.add(mesh(geo.unit, mats.guide, L.corridor.x1 - G.STATION_W - 0.4, 0.004, 0.1, (L.corridor.x1 + G.STATION_W + 0.4) / 2, 0.006, 0, false));
        L.rooms.forEach(r => {                 // พื้นไม้ในห้อง + เลขห้องบนพื้นหน้าประตู
          flat(floorPlane(r.w, r.d, 2.4, own), mats.woodFloor, r.x0 + r.w / 2, 0.006, r.z0 + r.d / 2);
          const dg = new T.PlaneGeometry(1.7, 0.42); own.push(dg);
          flat(dg, decal(r.room.name, own), r.doorIn.x, 0.014, r.doorIn.z);
        });
        flat(geo.disc, mats.stationMat, L.station.x, 0.012, L.station.z).scale.set(1.1, 1.1, 1);
        station(g, L);
        const stl = label('room', 'จุดพักพนักงาน · ' + esc(L.floor.name));
        stl.position.set(L.station.x, 2.0, L.manual ? L.station.z - 0.9 : G.COR / 2 + 0.55); stl.userData.prio = 40; g.add(stl);
        // ผนัง + ขอบบนผนัง
        const walls = inst(geo.unit, mats.wall, L.walls.length), caps = inst(geo.unit, mats.cap, L.walls.length, false);
        L.walls.forEach(([a, c], i) => {
          const len = Math.hypot(c.x - a.x, c.z - a.z);
          dummy.position.set((a.x + c.x) / 2, G.WALL_H / 2, (a.z + c.z) / 2); dummy.rotation.set(0, -Math.atan2(c.z - a.z, c.x - a.x), 0);
          dummy.scale.set(len + 0.14, G.WALL_H, 0.14); dummy.updateMatrix(); walls.setMatrixAt(i, dummy.matrix);
          dummy.position.y = G.WALL_H + 0.02; dummy.scale.set(len + 0.18, 0.04, 0.2); dummy.updateMatrix(); caps.setMatrixAt(i, dummy.matrix);
        });
        dummy.scale.set(1, 1, 1); g.add(walls, caps);
        // เงาซอกมุม (จำลอง ไม่ใช้ post-processing): แถบเงานุ่มที่ตีนผนังทั้งสองด้าน — มุมห้องเข้มขึ้นเองเพราะแถบซ้อนกัน
        const ao = inst(geo.flat, mats.ao, L.walls.length * 2, false); ao.receiveShadow = false; ao.renderOrder = 1;
        L.walls.forEach(([a, c], i) => {
          const len = Math.hypot(c.x - a.x, c.z - a.z) || 1, dx = (c.x - a.x) / len, dz = (c.z - a.z) / len;
          [1, -1].forEach((sgn, k) => {
            const nx = -dz * sgn, nz = dx * sgn, w = 0.55;
            dummy.position.set((a.x + c.x) / 2 + nx * (0.07 + w / 2), 0.009, (a.z + c.z) / 2 + nz * (0.07 + w / 2));
            dummy.rotation.set(0, Math.atan2(-nx, -nz), 0); dummy.scale.set(len + 0.1, 1, w);   // ด้านเข้มของภาพหันเข้าหาผนัง dummy.updateMatrix(); ao.setMatrixAt(i * 2 + k, dummy.matrix);
          });
        });
        dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0); g.add(ao);
        // เตียง (InstancedMesh ทั้งชุด) — "mattress" = ผ้าห่ม สีตามสถานะเตียง
        const beds = L.rooms.flatMap(r => r.beds), n = beds.length;
        const base = inst(geo.base, mats.base, n), frame = inst(geo.frame, mats.frame, n), sheet = inst(geo.sheet, mats.sheet, n), mattress = inst(geo.blanket, mats.mattress, n);
        const headb = inst(geo.head, mats.headb, n), footb = inst(geo.foot, mats.headb, n), rails = inst(geo.rail, mats.rail, n * 2, false), pillows = inst(geo.pillow, mats.pillow, n), tables = inst(geo.table, mats.lightWood, n);
        const lampS = inst(geo.lampShade, mats.lampShade, n, false), lampP = inst(geo.lampPole, mats.lampBase, n, false);
        const occ = beds.filter(bi => { const p = bi.bed.patientId ? S().get('patients', bi.bed.patientId) : null; return p && p.status === 'admitted'; });
        const glows = inst(geo.glow, mats.glow, occ.length, false); glows.receiveShadow = false; glows.renderOrder = 1;
        occ.forEach((bi, k) => glows.setMatrixAt(k, place(bi.pos.x, 0.035, bi.pos.z, bi.yaw, 0.25, 0, G.BED_L / 2 - 0.4)));
        const blobs = inst(geo.flat, mats.blob, n, false); blobs.receiveShadow = false; blobs.renderOrder = 1;   // เงานุ่มใต้เตียง
        beds.forEach((bi, i) => { place(bi.pos.x, 0.011, bi.pos.z, bi.yaw); dummy.scale.set(G.BED_W + 0.55, 1, G.BED_L + 0.5); dummy.updateMatrix(); blobs.setMatrixAt(i, dummy.matrix); dummy.scale.set(1, 1, 1); });
        // โหมดภาระงาน: แผ่นสีบนพื้นห้อง (สีตามคะแนน) + ป้ายจำนวนงาน
        const loadMesh = inst(geo.flat, mats.load, L.rooms.length, false); loadMesh.receiveShadow = false; loadMesh.renderOrder = 1; loadMesh.visible = !!st.load;
        const loadLabels = {};
        L.rooms.forEach((r, i) => {
          dummy.position.set(r.x0 + r.w / 2, 0.02, r.z0 + r.d / 2); dummy.rotation.set(0, 0, 0); dummy.scale.set(r.w - 0.25, 1, r.d - 0.25); dummy.updateMatrix(); loadMesh.setMatrixAt(i, dummy.matrix);
          loadMesh.setColorAt(i, new T.Color(0x22c55e));
          const ll = label('rload'); ll.position.set(r.center.x, 1.75, r.center.z); ll.userData.prio = 450; ll.visible = false; ll.element.style.display = 'none'; ll.element.dataset.room = r.room.id; g.add(ll);
          loadLabels[r.room.id] = ll;
        });
        dummy.scale.set(1, 1, 1);
        // มุมห้องฝั่งประตู 2 จุด/ห้อง สำหรับรถเข็น/เก้าอี้ของผู้ที่ลุกนั่งได้ (ไม่ขวางทางเดินจากประตูไปเตียง)
        const chairSlots = {};
        L.rooms.forEach(r => {
          if (!r.at) return;
          const need = r.beds.filter(bi => { const p = bi.bed.patientId ? S().get('patients', bi.bed.patientId) : null; return p && p.status === 'admitted' && levelOf(p) !== 'ติดเตียง'; }).sort((a, c) => a.u - c.u);
          const us = need.length === 1 ? [bi0 => (bi0.u < r.L / 2 ? 0.42 : r.L - 0.42)] : [() => 0.42, () => r.L - 0.42];
          need.slice(0, 2).forEach((bi, k) => {
            const su = us[k](bi), at = r.at(su, 0.42), look = r.at((su + bi.u) / 2, Math.min(r.D - 0.5, 2.2));
            chairSlots[bi.bed.id] = { x: at.x, z: at.z, yaw: Math.atan2(look.x - at.x, look.z - at.z) };
          });
        });
        const f = { L, group: g, y, ty: y, idx, beds, mattress, frame, sheet, slab, loadMesh, loadLabels, load: {}, patients: {}, bedLabels: {}, fid, own, extra: [stl] };
        // แยกชั้น: ป้ายชื่อชั้น (คลิกเพื่อโฟกัส) + กรอบเรืองแสงเมื่อชี้/โฟกัสชั้นนั้น
        if (ids.length > 1) {
          const tag = label('ftag'); tag.element.dataset.floor = fid; tag.position.set(b.minX + b.w * 0.25, 2.6, b.maxZ - 0.2); tag.userData.prio = 950; g.add(tag); f.tag = tag;
          const bxg = new T.BoxGeometry(b.w + 0.4, 0.3, b.d + 0.4), eg = new T.EdgesGeometry(bxg); own.push(bxg, eg); f.extra.push(tag);
          f.edge = new T.LineSegments(eg, mats.floorEdge); f.edge.position.set(b.cx, -0.06, b.cz); f.edge.visible = false;
          f.glowPlate = mesh(geo.flat, mats.floorGlow, b.w + 1.2, 1, b.d + 1.2, b.cx, -0.2, b.cz, false); f.glowPlate.receiveShadow = false; f.glowPlate.visible = false;
          g.add(f.edge, f.glowPlate);
        }
        f.extra.push(...Object.values(loadLabels));
        g.add(blobs, loadMesh);
        beds.forEach((bi, i) => {
          const { x, z } = bi.pos, yw = bi.yaw;
          base.setMatrixAt(i, place(x, 0.13, z, yw));
          frame.setMatrixAt(i, place(x, 0.31, z, yw));
          sheet.setMatrixAt(i, place(x, 0.42, z, yw));
          mattress.setMatrixAt(i, place(x, 0.5, z, yw, 0, 0, -G.BED_L * 0.17));
          headb.setMatrixAt(i, place(x, 0.55, z, yw, 0, 0, G.BED_L / 2));
          footb.setMatrixAt(i, place(x, 0.42, z, yw, 0, 0, -G.BED_L / 2));
          rails.setMatrixAt(i * 2, place(x, 0.6, z, yw, -G.BED_W / 2 - 0.02, 0, 0.3));
          rails.setMatrixAt(i * 2 + 1, place(x, 0.6, z, yw, G.BED_W / 2 + 0.02, 0, 0.3));
          pillows.setMatrixAt(i, place(x, 0.53, z, yw, 0, 0, G.BED_L / 2 - 0.27));
          tables.setMatrixAt(i, place(x, 0.275, z, yw, G.BED_W / 2 + 0.3, 0, G.BED_L / 2 - 0.25));
          lampP.setMatrixAt(i, place(x, 0.67, z, yw, G.BED_W / 2 + 0.36, 0, G.BED_L / 2 - 0.3));
          lampS.setMatrixAt(i, place(x, 0.84, z, yw, G.BED_W / 2 + 0.36, 0, G.BED_L / 2 - 0.3));
          mattress.setColorAt(i, new T.Color(BED_COLORS[bi.bed.status] || 0xffffff));
          allBeds[bi.bed.id] = { info: bi, floor: f, idx: i };
          const p = bi.bed.patientId ? S().get('patients', bi.bed.patientId) : null;
          if (p && p.status === 'admitted') f.patients[bi.bed.id] = patientMesh(bi, g, chairSlots[bi.bed.id]);
          if (p || bi.bed.status === 'reserved') {
            const lb = label('lbed pill'); lb.element.dataset.bed = bi.bed.id;
            lb.position.setFromMatrixPosition(place(x, 1.3, z, yw, 0, 0, G.BED_L / 2 - 0.25)); g.add(lb); f.bedLabels[bi.bed.id] = lb;
          }
        });
        [base, frame, sheet, mattress].forEach(m => { m.userData.floor = f; });
        g.add(base, frame, sheet, mattress, headb, footb, rails, pillows, tables, lampS, lampP, glows);
        floors.push(f);
      });
      fitSun();
      const ex = $('.f-explode'); ex.hidden = ids.length < 2; ex.classList.toggle('primary', st.explode !== false);
      v.floorFocus = floors.some(f => f.fid === v.floorFocus) ? v.floorFocus : null;
      v.flagsAt = 0; v.structDirty = false; dayKey = -1;
    }
    function fitSun() {          // แสงแดด/เงา ให้ครอบคลุมอาคารที่แสดง
      const B = bounds(), R = Math.max(B.w, B.d) / 2 + 8;
      sun.position.set(B.cx + R * 0.55, 38 + B.top, B.cz + R * 0.8); sun.target.position.set(B.cx, 0, B.cz);
      Object.assign(sun.shadow.camera, { left: -R * 1.25, right: R * 1.25, top: R * 1.25, bottom: -R * 1.25, near: 1, far: 160 + B.top * 1.5 });
      sun.shadow.camera.updateProjectionMatrix();
      dayKey = -1;
    }
    /* ผู้สูงอายุหลากหลาย: สีผิว ทรงผม และสีชุดนอนต่างกัน (คงที่ต่อคน) ·
     * ช่วยเหลือบางส่วน = มีรถเข็นจอดปลายเตียง · ช่วยเหลือตัวเองได้ = มีเก้าอี้นวม · ติดเตียง = นอนบนเตียงเสมอ
     * กลางวันบางช่วงลุกมานั่งรถเข็น/เก้าอี้ (ดู seatedNow) */
    const SKINS = [0xd9a47c, 0xc48a5f, 0xa66d45, 0xe8bb94], HAIRS = [0xa8a29e, 0xe7e5e4, 0x27272a, 0x78716c, 0],
      PJ = [0x2dd4bf, 0x60a5fa, 0xa78bfa, 0xfb923c, 0x84cc16, 0xf472b6];   // โทนกลาง ไม่จางเป็นสีขาวเมื่อแดดแรง
    const varMats = {}, vMat = c => varMats[c] || (varMats[c] = M(c, { roughness: 0.85 }));
    const hashOf = s => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
    const levelOf = p => p ? (p.careLevel || p.selfCareLevel || '') : '';
    function patientMesh(bi, g, slot) {
      const p = bi.bed.patientId ? S().get('patients', bi.bed.patientId) : null, h = hashOf(p ? p.id : bi.bed.id), lvl = levelOf(p);
      const skin = vMat(SKINS[h % 4]), hairC = HAIRS[(h >>> 3) % 5], pj = vMat(PJ[(h >>> 6) % 6]), hairM = hairC ? vMat(hairC) : null;
      const grp = new T.Group(); grp.position.set(bi.pos.x, 0, bi.pos.z); grp.rotation.y = bi.yaw;
      const sh = (o, cast) => { o.castShadow = cast !== false; o.receiveShadow = true; return o; };
      const part = (gm, m, x, y, z, par, rx, cast) => { const o = sh(new T.Mesh(gm, m), cast); o.position.set(x, y, z); if (rx) o.rotation.x = rx; par.add(o); return o; };
      // นอนบนเตียง
      const lying = new T.Group(); grp.add(lying);
      const head = part(geo.pHead, skin, 0, 0.68, G.BED_L / 2 - 0.3, lying);
      if (hairM) part(geo.pHair, hairM, 0, 0.68, G.BED_L / 2 - 0.3, lying, Math.PI / 2, false);
      part(geo.pBody, pj, 0, 0.54, -0.18, lying, Math.PI / 2).scale.set(1, 1, 0.45);
      const chest = part(geo.pChest, pj, 0, 0.56, 0.3, lying, Math.PI / 2); chest.scale.set(1.05, 1, 0.5);
      const arm = part(geo.pArm, skin, 0.2, 0.6, 0.12, lying, Math.PI / 2);
      const kind = !p || !slot || lvl === 'ติดเตียง' ? '' : lvl === 'ช่วยเหลือบางส่วน' ? 'wheel' : 'chair';
      let chair = null, seated = null, sHead = null, sChest = null;
      if (kind) {
        // เก้าอี้/รถเข็นจอดมุมห้องฝั่งประตู (นอกเส้นทางเดินของพนักงาน) หันเข้าหาเตียงตัวเอง (ด้านหน้า = +z ของเก้าอี้)
        chair = new T.Group(); chair.position.set(slot.x, 0, slot.z); chair.rotation.y = slot.yaw; g.add(chair);
        const bx = (m, sx, sy, sz, x, y, z, cast) => { const o = sh(new T.Mesh(geo.plate, m), cast); o.scale.set(sx, sy, sz); o.position.set(x, y, z); chair.add(o); return o; };
        const sb = sh(new T.Mesh(geo.flat, mats.blob), false); sb.scale.set(0.85, 1, 0.85); sb.position.y = 0.012; sb.renderOrder = 1; chair.add(sb);
        if (kind === 'wheel') {
          bx(mats.wcSeat, 0.46, 0.05, 0.44, 0, 0.48, 0); bx(mats.wcSeat, 0.46, 0.46, 0.04, 0, 0.74, -0.22).rotation.x = -0.1;
          [-1, 1].forEach(sx => {
            const w = sh(new T.Mesh(geo.wheel, mats.tire)); w.position.set(sx * 0.27, 0.29, -0.05); w.rotation.y = Math.PI / 2; chair.add(w);
            bx(mats.wcFrame, 0.03, 0.03, 0.15, sx * 0.22, 0.98, -0.3, false); bx(mats.wcFrame, 0.04, 0.03, 0.3, sx * 0.25, 0.68, -0.02, false);
            bx(mats.wcFrame, 0.03, 0.42, 0.03, sx * 0.22, 0.27, 0.2, false); bx(mats.tire, 0.03, 0.1, 0.1, sx * 0.2, 0.05, 0.22, false);
          });
          bx(mats.wcFrame, 0.4, 0.02, 0.14, 0, 0.1, 0.33, false);
        } else {
          bx(mats.wood, 0.56, 0.3, 0.5, 0, 0.15, 0); bx(mats.sofa, 0.54, 0.14, 0.5, 0, 0.37, 0.01); bx(mats.sofa, 0.56, 0.58, 0.13, 0, 0.66, -0.22);
          [-1, 1].forEach(sx => bx(mats.sofa, 0.1, 0.22, 0.5, sx * 0.29, 0.52, 0));
        }
        // ท่านั่ง
        const sy = kind === 'wheel' ? 0.51 : 0.46;
        seated = new T.Group(); seated.visible = false; chair.add(seated);
        sChest = part(geo.sTorso, pj, 0, sy + 0.3, -0.07, seated); sChest.scale.set(1, 1, 0.75);
        sHead = part(geo.pHead, skin, 0, sy + 0.72, -0.04, seated);
        [-1, 1].forEach(sx => part(geo.sphere, mats.dark, sx * 0.042, 0.02, 0.105, sHead, 0, false).scale.setScalar(0.028));   // ตา (บอกทิศที่หันหน้า)
        if (hairM) { const hr = part(geo.pHair, hairM, 0, 0, 0, sHead, -0.35, false); hr.position.set(0, 0.005, -0.01); }
        [-1, 1].forEach(sx => {
          part(geo.thigh, pj, sx * 0.1, sy + 0.06, 0.13, seated, Math.PI / 2);
          part(geo.shin, pj, sx * 0.1, sy - 0.22, 0.3, seated);
          const ft = part(geo.shoe, mats.gray, sx * 0.1, 0.13, 0.36, seated); ft.scale.set(0.9, 1, 1);
          part(geo.pArm, pj, sx * 0.21, sy + 0.4, -0.03, seated, 0.25);
          part(geo.pArm, skin, sx * 0.22, sy + 0.22, 0.12, seated, Math.PI / 2 - 0.15).scale.set(1, 0.75, 1);
        });
      }
      grp.userData = { lying, seated, chair, kind, h, head, chest, arm, sHead, sChest, sit: false, phase: (h % 628) / 100, rate: 3.6 + (h % 14) / 10 };
      g.add(grp); return grp;
    }
    // ลุกนั่ง: 07:00–20:00 (เว้นพักกลางวัน 13–14 น.) ราว 3 ใน 4 ของชั่วโมง ไม่ลุกระหว่างพลิกตัว/เช็ดตัว
    function seatedNow(u, bedId, t) {
      if (!u.kind) return false;
      const d = new Date(t), h = d.getHours();
      if (h < 7 || h >= 20 || h === 13) return false;
      const c = caring[bedId];
      if (c && /พลิกตัว|เช็ดตัว|อาบน้ำ/.test(c.task.activity || '')) return false;
      return (u.h + h) % 4 !== 0;
    }

    /* ---- หุ่นพนักงาน ---- */
    const avatars = {};   // staffId → {grp, upper, legs, arms, ring, label}
    const STAFF_SKINS = [0xf1c9a0, 0xe3b088, 0xcf9868, 0xb27650, 0xf7dcc0], STAFF_HAIRS = [0x1c1917, 0x2b2f36, 0x3f2a1d, 0x5b3a24, 0x7c2d12];
    function avatar(s) {
      if (avatars[s.id]) return avatars[s.id];
      const role = roleOf(s.position), rc = P.roles[role];
      const body = roleMat('b' + rc.body, rc.body), pants = roleMat('p' + rc.pants, rc.pants), acc = roleMat('a' + rc.accent, rc.accent, { emissive: rc.accent, emissiveIntensity: 0.15 });
      const grp = new T.Group(), upper = new T.Group(); upper.position.y = 0.85; grp.add(upper);
      // รูปลักษณ์เฉพาะคน (คงที่ตามรหัสพนักงาน): สีผิว · สีผม · ทรงผม · แว่น · รูปร่าง
      const hh = hashOf(s.id), female = s.gender === 'F';
      const look = { skin: STAFF_SKINS[hh % STAFF_SKINS.length], hair: STAFF_HAIRS[(hh >>> 4) % STAFF_HAIRS.length],
        style: female ? ['bob', 'pony', 'long'][(hh >>> 8) % 3] : ['short', 'crew', 'part'][(hh >>> 8) % 3],
        glasses: (hh >>> 12) % 4 === 0, bw: 0.93 + ((hh >>> 16) % 7) * 0.025, bh: 0.95 + ((hh >>> 20) % 6) * 0.02 };
      const skinM = vMat(look.skin), hairM = vMat(look.hair);
      const sh = o => { o.castShadow = true; return o; };
      const box = (m, sx, sy, sz, x, y, z, par) => { const o = sh(new T.Mesh(geo.plate, m)); o.scale.set(sx, sy, sz); o.position.set(x, y, z); (par || upper).add(o); return o; };
      const legs = [-0.1, 0.1].map(x => {
        const pv = new T.Group(); pv.position.set(x, 0.85, 0);
        const m = sh(new T.Mesh(geo.leg, role === 'nurse' ? roleMat('nStock', 0xf3e8e2) : pants)); m.position.y = -0.4;   // พยาบาล: ถุงน่องสีเนื้ออ่อน
        const sh2 = sh(new T.Mesh(geo.shoe, role === 'nurse' ? mats.white : mats.shoe)); sh2.position.set(0, -0.8, 0.04);
        pv.add(m, sh2); grp.add(pv); return pv;
      });
      const torso = sh(new T.Mesh(geo.torso, body)); torso.position.y = 0.32; torso.scale.set(female ? 0.93 : 1, 1, 0.72); upper.add(torso);
      const head = sh(new T.Mesh(geo.sHead, skinM)); head.position.y = 0.78; upper.add(head);
      [-0.045, 0.045].forEach(x => { const eye = new T.Mesh(geo.sphere, mats.dark); eye.scale.setScalar(0.03); eye.position.set(x, 0.795, 0.118); upper.add(eye); });   // ตา = บอกทิศที่หันหน้า
      if (look.glasses) { box(mats.dark, 0.2, 0.018, 0.012, 0, 0.805, 0.126); [-0.045, 0.045].forEach(x => box(mats.dark, 0.06, 0.045, 0.006, x, 0.795, 0.124)); }
      const backHair = () => {                     // ผมด้านหลัง (ผู้หญิง) — เห็นได้แม้สวมหมวก
        if (look.style === 'bob') { const o = sh(new T.Mesh(geo.sphere, hairM)); o.scale.set(0.29, 0.25, 0.22); o.position.set(0, 0.74, -0.05); upper.add(o); }
        else if (look.style === 'pony') { const k = sh(new T.Mesh(geo.sphere, hairM)); k.scale.setScalar(0.09); k.position.set(0, 0.8, -0.14); upper.add(k); const o = sh(new T.Mesh(geo.leg, hairM)); o.scale.set(0.55, 0.32, 0.55); o.position.set(0, 0.68, -0.17); o.rotation.x = 0.35; upper.add(o); }
        else if (look.style === 'long') box(hairM, 0.27, 0.34, 0.07, 0, 0.64, -0.1);
      };
      // หมวก/ทรงผม ตามตำแหน่ง
      if (role === 'nurse') {
        // ชุดพยาบาล: ผมมวยสีเข้ม + หมวกพยาบาลแบบพับ (ทรงคางหมูสีขาว มีแถบและกากบาทแดงด้านหน้า)
        const hair = sh(new T.Mesh(geo.cap, hairM)); hair.position.y = 0.79; hair.rotation.x = -0.3; upper.add(hair);
        const bun = sh(new T.Mesh(geo.sphere, hairM)); bun.scale.setScalar(0.12); bun.position.set(0, 0.8, -0.13); upper.add(bun);
        const nurseCap = new T.Group(); nurseCap.name = 'nurse-cap'; nurseCap.position.set(0, 0.93, 0.01); nurseCap.rotation.x = -0.32; upper.add(nurseCap);
        const capM = roleMat('nCap', 0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.08 });
        box(capM, 0.24, 0.1, 0.13, 0, 0, 0, nurseCap); box(capM, 0.2, 0.05, 0.12, 0, 0.07, -0.01, nurseCap);   // ตัวหมวก + ส่วนพับด้านบน
        box(acc, 0.245, 0.018, 0.135, 0, -0.035, 0, nurseCap);                                                    // แถบสีรอบหมวก
        const red = roleMat('nRed', 0xdc2626, { emissive: 0xdc2626, emissiveIntensity: 0.25 });
        box(red, 0.03, 0.075, 0.01, 0, 0.012, 0.07, nurseCap); box(red, 0.075, 0.03, 0.01, 0, 0.012, 0.07, nurseCap);  // กากบาทแดง (ทุกชุดสี)
      } else if (role === 'asst') {
        const hat = sh(new T.Mesh(geo.cap, mats.white)); hat.position.y = 0.8; hat.rotation.x = -0.25; upper.add(hat);
        if (female) backHair();
      } else if (role === 'kitchen') {
        const hat = sh(new T.Mesh(geo.chefHat, mats.white)); hat.position.y = 0.98; upper.add(hat);
        if (female) backHair();
      } else {
        const hair = sh(new T.Mesh(geo.cap, hairM)); hair.position.y = 0.8; hair.rotation.x = -0.25; upper.add(hair);
        if (female) backHair();
        else if (look.style === 'crew') hair.scale.set(0.97, 0.8, 0.97);                                           // ผมสั้นเกรียน
        else if (look.style === 'part') box(hairM, 0.15, 0.05, 0.22, 0.05, 0.92, 0.01);                          // ผมแสกข้าง
      }
      // เครื่องหมายบนตัว (ด้านหน้า = +z)
      if (role === 'nurse') {
        // ชุดกระโปรงพยาบาลสีขาว: กระโปรงบานถึงเข่า + ปกเสื้อ/เข็มขัดสีแถบ + ป้ายชื่อ + กากบาทเล็กที่อก
        const skirt = sh(new T.Mesh(geo.skirt, roleMat('nSkirt', rc.body, { side: T.DoubleSide }))); skirt.position.y = 0.62; skirt.name = 'nurse-skirt'; grp.add(skirt);
        box(acc, 0.34, 0.035, 0.26, 0, 0.06, 0);                                                                                 // เข็มขัด
        box(acc, 0.2, 0.05, 0.05, 0, 0.62, 0.12);                                                                                // ปกเสื้อ
        box(mats.white, 0.07, 0.03, 0.01, -0.09, 0.4, 0.148); const red = roleMat('nRed', 0xdc2626, { emissive: 0xdc2626, emissiveIntensity: 0.25 });
        box(red, 0.03, 0.08, 0.015, 0.08, 0.4, 0.148); box(red, 0.08, 0.03, 0.015, 0.08, 0.4, 0.148);
      }
      if (role === 'asst') box(acc, 0.3, 0.05, 0.02, 0, 0.5, 0.14);                                                                 // แถบขาวที่อก
      if (role === 'mgr') {                                                                                                         // สูท: เสื้อเชิ้ตขาว + เนกไท + ดาว
        box(mats.white, 0.12, 0.2, 0.02, 0, 0.47, 0.142); box(acc, 0.045, 0.24, 0.025, 0, 0.42, 0.155);
        const star = sh(new T.Mesh(geo.star, acc)); star.position.set(0, 1.12, 0); star.scale.set(1, 1.2, 1); upper.add(star); upper.userData.star = star;
      }
      if (role === 'house' || role === 'kitchen') box(mats.white, 0.3, 0.34, 0.02, 0, 0.24, 0.145);                                // ผ้ากันเปื้อน
      const arms = [-0.26, 0.26].map(x => {
        const pv = new T.Group(); pv.position.set(x, 0.56, 0);
        const m = sh(new T.Mesh(geo.sArm, body)); m.position.y = -0.25;
        const hand = new T.Mesh(geo.sphere, skinM); hand.scale.setScalar(0.11); hand.position.y = -0.5;
        pv.add(m, hand); upper.add(pv); return pv;
      });
      if (role === 'mgr') box(mats.lightWood, 0.2, 0.26, 0.025, 0.05, -0.47, 0.08, arms[1]);                                       // คลิปบอร์ด
      if (role === 'nurse') { const st2 = sh(new T.Mesh(geo.ring, mats.dark)); st2.scale.setScalar(0.22); st2.position.set(0, 0.52, 0.145); upper.add(st2); }   // หูฟังแพทย์
      const big = role === 'mgr' ? 1.05 : 1;
      grp.scale.set(look.bw * big, look.bh * big, look.bw * big); grp.userData.look = look;
      const ring = new T.Mesh(geo.ring, ringMat(s.position)); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.025; grp.add(ring);
      const blob = new T.Mesh(geo.flat, mats.blob); blob.scale.set(0.75, 1, 0.75); blob.position.y = 0.013; blob.renderOrder = 1; grp.add(blob);   // เงานุ่มใต้เท้า
      grp.traverse(m => { if (m.isMesh) m.userData.staffId = s.id; });
      const lb = label('staff pill'); lb.position.y = 2.0; lb.element.dataset.staff = s.id; grp.add(lb);
      const ad = document.createElement('div'); ad.className = 'f3d-act'; ad.dataset.staff = s.id; ad.innerHTML = '<span class="ic"></span>';
      const act = new T.CSS2DObject(ad); act.position.y = 2.08; act.visible = false; grp.add(act);
      scene.add(grp);
      const av = (avatars[s.id] = { grp, upper, legs, arms, ring, label: lb, act, actKey: '', staff: s, role, phase: Math.random() * 6, yaw: 0, visible: false });
      buildProps(av);
      return av;
    }
    function dropAvatar(id) {
      const a = avatars[id]; if (!a) return;
      if (a.label.element.parentNode) a.label.element.remove();
      if (a.act.element.parentNode) a.act.element.remove();
      scene.remove(a.grp); delete avatars[id];
    }

    /* ---- เวลา ---- */
    const nowT = () => st.mode === 'sim' ? st.simMs : Date.now();
    if (!st.simDate) st.simDate = F().today();
    if (st.simMs == null) st.simMs = Date.now();

    /* ---- สถานะข้อมูล (คำนวณทุก 1 วินาที หรือทันทีเมื่อข้อมูลเปลี่ยน) ---- */
    let plan = null, flags = {}, poses = {}, caring = {}, lastUpdate = Date.now();
    const nameOf = p => p ? (st.mask || st.mode === 'tv' ? C().f3dMaskName(F().personName(p)) : F().personName(p)) : '–';
    function refreshPlan(t) {
      const cs = C().currentShift(new Date(t));
      plan = C().f3dPlan(br.id, cs.date, cs.shift);
      v.shift = cs;
      if (!plan) return;
      const ids = new Set(plan.staff.map(s => s.id));
      Object.keys(avatars).forEach(id => { if (!ids.has(id)) { dropAvatar(id); delete poses[id]; } });
      plan.staff.forEach(avatar);
      // ตัวเลือกผู้ดูแลตามกะ
      const sel = $('.f-carer'), want = plan.staff.filter(s => Object.values(plan.assignMap).includes(s.id));
      const sig = want.map(s => s.id).join(',') + '|' + st.mask + st.mode;
      if (sel.dataset.sig !== sig) {
        sel.dataset.sig = sig;
        sel.innerHTML = '<option value="">ผู้ดูแลทุกคน</option>' + want.map(s => `<option value="${s.id}" ${s.id === st.carer ? 'selected' : ''}>${esc(nameOf(s))}</option>`).join('');
        $('#f3d-names').innerHTML = plan.residents.map(p => `<option value="${esc(nameOf(p))}">`).join('');
      }
    }
    function refreshFlags(t) {
      flags = {};
      if (!plan) return;
      Object.keys(allBeds).forEach(id => { flags[id] = C().f3dBedFlags(plan, id, t); });
    }
    const matches = (bedId) => {
      const b = allBeds[bedId].info.bed, fl = flags[bedId] || {}, p = fl.patient;
      if (st.filter === 'available' && b.status !== 'available') return false;
      if (st.filter === 'alert' && !(fl.alert || (fl.overdue || []).length)) return false;
      if (st.carer && !(p && plan && plan.assignMap[p.id] === st.carer)) return false;
      if (st.level && !(p && p.careLevel === st.level)) return false;
      return true;
    };

    /* ---- ป้ายข้อความ (อัปเดต 4 ครั้ง/วินาที) ----
     * ระดับรายละเอียดตามความสำคัญ: เตียงที่เลือก/ค้นหา = การ์ดเต็ม · กำลังดูแล = การ์ดย่อ · อื่น ๆ = ป้ายชื่อสั้น
     * แล้ว declutter() ซ่อนป้ายที่สำคัญน้อยกว่าเมื่อทับกันบนจอ (ป้ายที่เลือกไม่ถูกซ่อน) */
    function updateLabels(t) {
      const selStaff = v.sel && v.sel.type === 'staff' ? v.sel.id : null;
      const focusBed = v.sel && v.sel.type === 'bed' ? v.sel.id : v.focus;
      const far = camera.position.distanceTo(controls.target) > (stage.clientWidth < 700 ? 12 : 22);
      const first = x => nameOf(x).split(' ')[0];
      const shownBeds = {}, af = activeFloor();
      floors.forEach(f => Object.keys(f.bedLabels).forEach(bedId => {
        const lb = f.bedLabels[bedId], info = allBeds[bedId].info, fl = flags[bedId] || {}, p = fl.patient || (info.bed.patientId ? S().get('patients', info.bed.patientId) : null);
        const focus = bedId === focusBed, care = caring[bedId];
        const show = (st.labels || focus || care) && matches(bedId) && (focus || !af || f.fid === af);
        lb.visible = !!show; lb.element.style.display = show ? '' : 'none';
        if (!show) return;
        shownBeds[bedId] = true;
        const od = (fl.overdue || []).length;
        const dot = fl.alert ? 'alert' : od ? 'late' : care ? 'care' : fl.doneRecent ? 'ok' : '';
        const icons = (fl.icons || []).filter(i => canHealth || i[0] === 'incident').map(i => `<span class="fi ${i[0]}" title="${esc(i[2])}">${I(FLAG_ICON[i[0]] || 'alert')}</span>`).join('');
        const ic = icons ? `<span class="ic">${icons}</span>` : '';
        const bar = c => `<span class="bar"><i style="width:${Math.round(c.progress * 100)}%"></i></span>`;
        let html, cls, prio;
        if (!p) { html = `<i class="sd res"></i><b>เตียง ${esc(info.bed.bedNo)}</b><span class="mu">จองแล้ว</span>`; cls = 'lbed pill'; prio = 60; }
        else if (p.status !== 'admitted') {
          html = `<i class="sd away"></i><b>${esc(far ? first(p) : nameOf(p))}</b><span class="mu">${esc(p.status === 'home_leave' ? 'กลับบ้านชั่วคราว' : F().statusText('patientStatus', p.status))}</span>`;
          cls = 'lbed pill'; prio = 60;
        } else if (focus) {
          const cg = plan && plan.assignMap[p.id] ? S().get('staff', plan.assignMap[p.id]) : null;
          html = `<div class="nm"><i class="sd ${dot}"></i><b>${esc(nameOf(p))}</b>${ic}</div><span class="ln">ผู้ดูแล: ${cg ? esc(nameOf(cg)) : '<span class="late">ยังไม่มอบหมาย</span>'}</span>`
            + (care ? `<span class="cr">กำลังดูแลโดย: ${esc(nameOf(care.staff))} — ${esc(actText(care.task))}</span>${bar(care)}`
              : od ? '<span class="late">' + I('clock') + 'ยังไม่ได้ดูแล</span>' : fl.doneRecent ? '<span class="ok">✓ ดูแลแล้ว</span>' : '');
          cls = 'lbed card focus'; prio = 1000;
        } else if (care) {
          // กำลังดูแล: ป้ายบรรทัดเดียว (ไอคอน + วงแหวนเวลาเหนือหัวพนักงานบอกกิจกรรม/ความคืบหน้า · ชี้เมาส์ดูรายละเอียด)
          html = `<i class="sd care"></i><b>${esc(far ? first(p) : nameOf(p))}</b>${ic}<span class="cr">${actIcon(care.task)} ${esc(first(care.staff))}</span>`;
          cls = 'lbed pill caring'; prio = 500;
        } else {
          html = `<i class="sd ${dot}"></i><b>${esc(far ? first(p) : nameOf(p))}</b>${ic}`;
          cls = 'lbed pill'; prio = fl.alert ? 300 : od ? 220 : 100;
        }
        setLabel(lb, html); setCls(lb, cls); lb.userData.prio = prio;
        if (lb.userData.y0 == null) lb.userData.y0 = lb.position.y;
        lb.position.y = lb.userData.y0 + (prio >= 1000 ? 0.75 : 0);   // การ์ดใหญ่ลอยสูงขึ้น ไม่บังเตียง
      }));
      Object.values(avatars).forEach(a => {
        const pose = poses[a.staff.id], id = a.staff.id;
        const isSel = selStaff === id || v.follow === id;
        const atBed = pose && pose.state === 'work' && pose.task && pose.task.bedId && shownBeds[pose.task.bedId];   // ป้ายเตียงบอกชื่อผู้ดูแลอยู่แล้ว
        const show = a.visible && (isSel || (st.labels && !atBed && (!af || (pose && pose.floorId === af))));
        a.label.visible = show; a.label.element.style.display = show ? '' : 'none';
        if (!show) return;
        const role = hex(roleColor(a.staff.position).ring), ri = ROLE_INFO[roleOf(a.staff.position)][0];
        const conf = pose && pose.task && pose.task.confirmed;
        const act = pose ? (pose.state === 'work' ? actText(pose.task) : pose.state === 'walk' ? 'กำลังเดิน' : 'ว่าง') : '';
        if (isSel) {
          setLabel(a.label, `<div class="nm"><span class="ri" style="background:${role}">${ri}</span><b>${esc(nameOf(a.staff))}</b></div><span class="ln">${esc(a.staff.position || '')} · ${esc(act)}${conf ? ' · ยืนยันแล้ว' : ''}</span>`);
          setCls(a.label, 'staff card'); a.label.userData.prio = 900;
        } else {
          setLabel(a.label, `<span class="ri" style="background:${role}">${ri}</span><b>${esc(far ? first(a.staff) : nameOf(a.staff))}</b>`);
          setCls(a.label, 'staff pill'); a.label.userData.prio = 200;
        }
      });
      // ป้ายชั้น (แยกชั้น) + ป้ายภาระงานของห้อง
      floors.forEach(f => {
        if (f.tag) {
          let occ = 0, od = 0, al = 0;
          f.beds.forEach(bi => { const fl = flags[bi.bed.id] || {}; if (fl.patient) occ++; od += (fl.overdue || []).length; if (fl.alert) al++; });
          setLabel(f.tag, `${I('building')}<b>${esc(f.L.floor.name)}</b><span class="mu">ผู้พัก ${occ}/${f.beds.length}</span>${od ? `<span class="late">${I('clock')}${od}</span>` : ''}${al ? `<span class="al">${I('warn')}${al}</span>` : ''}`);
          setCls(f.tag, 'ftag' + (f.fid === af ? ' on' : '') + (f.fid === v.floorFocus ? ' pinned' : ''));
          f.edge.visible = f.glowPlate.visible = f.fid === af;
        }
        Object.keys(f.loadLabels).forEach(rid => {
          const ll = f.loadLabels[rid], x = f.load[rid], show = !!(st.load && x && (!af || f.fid === af));
          ll.visible = show; ll.element.style.display = show ? '' : 'none';
          if (!show) return;
          const lv = x.score >= 3.5 ? 'hi' : x.score >= 2 ? 'mid' : x.score > 0 ? 'lo' : 'zero';
          setLabel(ll, x.score > 0 ? `${I('flame')}<b>${x.n}</b> งาน${x.od ? ` <span class="late">${I('clock')}${x.od}</span>` : ''}${x.al ? ` <span class="al">${I('warn')}${x.al}</span>` : ''}` : '✓ ไม่มีงานค้าง');
          setCls(ll, 'rload ' + lv); ll.userData.prio = 450 + Math.min(300, Math.round(x.score * 40));
        });
      });
    }
    const activeFloor = () => floors.length > 1 ? (v.hoverFloor || v.floorFocus || null) : null;
    function focusFloor(fid) {          // คลิกป้ายชั้น = โฟกัสชั้นนั้น (ซ่อนป้ายชั้นอื่น · กล้องลอยไประดับชั้นนั้น)
      v.floorFocus = fid; labelAt = 0;
      const f = floors.find(x => x.fid === fid); if (!f) return;
      const b = f.L.bounds, d = new T.Vector3(b.cx - controls.target.x, f.ty - controls.target.y, b.cz - controls.target.z);
      v.follow = null;
      v.tween = { t0: performance.now(), ms: 650, fromP: camera.position.clone(), toP: camera.position.clone().add(d), fromT: controls.target.clone(), toT: controls.target.clone().add(d) };
    }
    /* ภาระงานต่อห้อง = (งานที่ยังไม่ทำใน 1 ชม. ข้างหน้า [ไม่นับรอบตรวจเยี่ยมประจำ] + งานเลยเวลา×2 + แจ้งเตือน×3 + ผู้ติดเตียง×0.5) ÷ จำนวนผู้พักในห้อง */
    const LOAD_STOPS = [[0, 0x22c55e], [1.5, 0xa3e635], [2.5, 0xfacc15], [3.5, 0xf97316], [5, 0xef4444]];
    const loadColor = (sc, c) => { let i = 0; while (i < LOAD_STOPS.length - 2 && LOAD_STOPS[i + 1][0] <= sc) i++; const a = LOAD_STOPS[i], b = LOAD_STOPS[i + 1]; return c.setHex(a[1]).lerp(new T.Color(b[1]), Math.max(0, Math.min(1, (sc - a[0]) / (b[0] - a[0])))); };
    function computeLoad(t) {
      if (!plan || !st.load) return;
      const pend = {}, c = new T.Color();
      Object.values(plan.tasks).forEach(list => list.forEach(x => {
        if (x.kind === 'presence' || x.kind === 'round' || doneBy(x, t) || x.t > t + 3600000 || x.t + (x.dur || 0) * 60000 < t - 900000) return;
        const k = x.bedId || ('room:' + x.roomId), w = x.kind === 'meal' || x.kind === 'clean' ? 0.5 : 1;   // เสิร์ฟอาหาร/ทำความสะอาด ใช้เวลาน้อยกว่า
        pend[k] = pend[k] || { n: 0, w: 0 }; pend[k].n++; pend[k].w += w;
      }));
      floors.forEach(f => {
        f.L.rooms.forEach((r, i) => {
          const rp = pend['room:' + r.room.id] || { n: 0, w: 0 };
          let n = rp.n, wsum = rp.w, od = 0, al = 0, bedr = 0, occ = 0;
          r.beds.forEach(bi => { const id = bi.bed.id, fl = flags[id] || {}, bp = pend[id]; if (bp) { n += bp.n; wsum += bp.w; } od += (fl.overdue || []).length; if (fl.alert) al++; if (fl.patient) { occ++; if (levelOf(fl.patient) === 'ติดเตียง') bedr++; } });
          const score = (wsum + od * 2 + al * 3 + bedr * 0.5) / Math.max(1, occ);
          f.load[r.room.id] = { n, od, al, score, room: r };
          f.loadMesh.setColorAt(i, loadColor(score, c));
        });
        if (f.loadMesh.instanceColor) f.loadMesh.instanceColor.needsUpdate = true;
      });
    }
    v.loadOf = roomId => { for (const f of floors) if (f.load[roomId]) return f.load[roomId]; return null; };
    const pv = new T.Vector3();
    const overlays = ['.f3d-hud', '.f3d-feed', '.f3d-legend', '.f3d-mini'].map(x => $(x));
    let ovRects = [], ovAt = 0;
    function declutter() {
      const W = stage.clientWidth, H = stage.clientHeight, items = [];
      const add = o => { if (o.visible && o.element.style.display !== 'none') items.push(o); };
      floors.forEach(f => { Object.values(f.bedLabels).forEach(add); f.extra.forEach(add); });
      Object.values(avatars).forEach(a => add(a.label));
      // กรอบที่ลอยทับผัง (นาฬิกา/เหตุการณ์/คำอธิบาย/แผนที่ย่อ) นับเป็นพื้นที่ไม่ว่าง ป้ายชื่อจะไม่ไปซ่อนครึ่ง ๆ อยู่ข้างใต้
      if (performance.now() - ovAt > 400) {
        ovAt = performance.now();
        ovRects = overlays.filter(e => e.offsetWidth).map(e => [e.offsetLeft - 2, e.offsetTop - 2, e.offsetLeft + e.offsetWidth + 2, e.offsetTop + e.offsetHeight + 2]);
      }
      const rects = ovRects.slice();
      items.map(o => {
        pv.setFromMatrixPosition(o.matrixWorld).project(camera);
        if (!o.userData.w) { o.userData.w = o.element.offsetWidth; o.userData.h = o.element.offsetHeight; }
        return { o, x: (pv.x + 1) / 2 * W, y: (1 - pv.y) / 2 * H, z: pv.z, p: o.userData.prio || 0 };
      }).sort((a, b) => b.p - a.p || a.z - b.z).forEach(it => {
        const u = it.o.userData, pad = u.hid ? 6 : 1;           // เผื่อระยะก่อนแสดงกลับ กันป้ายกระพริบ
        const r = [it.x - u.w / 2 - pad, it.y - u.h / 2 - pad, it.x + u.w / 2 + pad, it.y + u.h / 2 + pad];
        const over = q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1];
        const hit = it.p < 1000 ? rects.some(over) : it.p > 1000 && ovRects.some(over);   // ป้ายเหตุฉุกเฉิน/รถ หลบเฉพาะกรอบที่ลอยทับ (แถบบนบอกเหตุฉุกเฉินอยู่แล้ว)
        if (!hit) rects.push(r);
        if (!!u.hid !== hit) { u.hid = hit; it.o.element.classList.toggle('hid', hit); }
      });
    }

    /* ---- สรุปบนจอ ---- */
    function updateSummary() {
      const bs = C().bedStats([br.id]);
      const sf = v.shift ? (C().staffing([br.id], v.shift.date, v.shift.shift)[0] || {}) : {};
      const hc = C().f3dHomeCareOut(br.id, nowT());
      const hcNames = [...new Set(hc.flatMap(x => x.staffIds || []))].map(id => S().get('staff', id)).filter(Boolean).map(s => nameOf(s));
      const item = (icon, label, value, hint, cls) => `<div class="${cls || ''}" ${hint ? `title="${esc(hint)}"` : ''}>${I(icon)}<span>${label}</span><b>${value}</b>${hint ? `<small>${esc(hint)}</small>` : ''}</div>`;
      const html = item('bed', 'เตียง', F().int(bs.total), `ว่าง ${bs.available} · ใช้งาน ${bs.occupied}`)
        + item('chart', 'ใช้เตียง', F().pct(bs.occupancyPct), '')
        + item('badge', 'พนักงานในกะ', F().int(plan ? plan.staff.length : 0), v.shift ? 'กะ' + F().statusText('shiftType', v.shift.shift) : '')
        + item('users', 'ผู้สูงอายุต่อผู้ดูแล', sf.ratio ? '1 : ' + Number(sf.ratio).toFixed(1) : '–', sf.limit ? `เกณฑ์ 1 : ${sf.limit}${sf.ok === false ? ' · ไม่พอ' : ''}` : '', sf.ok === false ? 'warn' : '')
        + item('homeHeart', 'ออกงาน Home Care', F().int(hcNames.length), hcNames.length ? hcNames.slice(0, 2).join(', ') + (hcNames.length > 2 ? ` +${hcNames.length - 2}` : '') : '');
      const box = $('.f3d-summary'); if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
    }

    /* ---- แผงข้อมูลด้านข้าง ---- */
    v.sel = null; v.follow = null;
    function select(sel) { v.sel = sel; v.focus = sel && sel.type === 'bed' ? sel.id : null; labelAt = 0; renderPanel(true); }
    function renderPanel(force) {
      const t = nowT(); let html;
      if (!v.sel) {
        html = shiftPanel(t);
      } else if (v.sel.type === 'bed') html = bedPanel(v.sel.id, t);
      else html = staffPanel(v.sel.id, t);
      if (!force && panel.dataset.html === html) return;
      panel.innerHTML = html; panel.dataset.html = html;
      panel.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => E.app.go(b.dataset.go)));
      panel.querySelectorAll('[data-bed]').forEach(b => b.addEventListener('click', () => { select({ type: 'bed', id: b.dataset.bed }); fly(b.dataset.bed); }));
      const q = s => panel.querySelector(s);
      if (q('.p-close')) q('.p-close').addEventListener('click', () => select(null));
      if (q('.p-follow')) q('.p-follow').addEventListener('click', () => { v.follow = v.follow === v.sel.id ? null : v.sel.id; renderPanel(true); });
      if (q('.p-admit')) q('.p-admit').addEventListener('click', () => E.beds.open(v.sel.id));
      if (q('.p-here')) q('.p-here').addEventListener('click', () => hereDialog(v.sel.id));
      if (q('.p-copy')) q('.p-copy').addEventListener('click', () => { const x = q('.p-link'); x.select(); try { document.execCommand('copy'); U().toast('คัดลอกลิงก์แล้ว'); } catch (e) { /* ignore */ } });
    }
    function bedPanel(bedId, t) {
      const ab = allBeds[bedId]; if (!ab) return '<p class="muted">ไม่พบเตียง</p>';
      const bed = S().get('beds', bedId) || ab.info.bed, fl = flags[bedId] || {};
      const p = bed.patientId ? S().get('patients', bed.patientId) : null;
      let h = `<div class="row"><h3>${esc(C().bedLabel(bed))}</h3><div class="spacer"></div><button class="btn sm ghost p-close" aria-label="ปิด">✕</button></div>
        <div style="margin:4px 0 10px">${F().statusBadge('bedStatus', bed.status)}</div>`;
      if (p) {
        const cg = plan && plan.assignMap[p.id] ? S().get('staff', plan.assignMap[p.id]) : null;
        const care = caring[bedId];
        h += `<dl class="kv">
          <dt>ชื่อ</dt><dd><b>${esc(nameOf(p))}</b></dd>
          <dt>อายุ</dt><dd>${p.birthDate ? F().age(p.birthDate) + ' ปี' : '–'}</dd>
          <dt>สถานะ</dt><dd>${esc(F().statusText('patientStatus', p.status))}</dd>
          ${canHealth ? `<dt>ระดับการช่วยเหลือตัวเอง</dt><dd>${esc(p.careLevel || '–')}</dd>` : ''}
          <dt>ผู้ดูแลกะนี้</dt><dd>${cg ? `<a href="javascript:void 0" data-staff="${cg.id}">${esc(nameOf(cg))}</a>` : '<span class="late">ยังไม่มอบหมาย</span>'}</dd>
          ${care ? `<dt>กำลังดูแล</dt><dd class="care">${esc(nameOf(care.staff))} — ${esc(actText(care.task))}</dd>` : ''}
        </dl>`;
        if (canHealth) {
          const vt = C().f3dLatestVitals(p.id, t);
          const vf = vt ? C().vitalFlags(vt) : [];
          const cls = k => vf.includes(k) ? ' class="late"' : '';
          h += `<h4>สัญญาณชีพล่าสุด</h4>${vt ? `<div class="small">${F().dateTime(vt.at)}</div><div><span${cls('sys')}>BP ${vt.sys || '–'}</span>/<span${cls('dia')}>${vt.dia || '–'}</span> · <span${cls('temp')}>T ${vt.temp || '–'}°C</span> · <span${cls('pulse')}>P ${vt.pulse || '–'}</span> · <span${cls('spo2')}>SpO₂ ${vt.spo2 || '–'}%</span></div>` : '<div class="muted small">ยังไม่มีบันทึก</div>'}`;
          const nd = plan ? C().f3dNextDose(plan, p.id, t) : null;
          h += `<h4>ยารอบถัดไป</h4>${nd ? `<div>${hm(nd.due)} · ${esc(nd.activity.replace(/^ให้ยา /, ''))}${nd.due < t ? ' <span class="late">เลยเวลา</span>' : ''}</div>` : '<div class="muted small">ไม่มีในกะนี้</div>'}`;
        }
        const al = (fl.icons || []).filter(i => canHealth || i[0] === 'incident');
        const od = canHealth ? (fl.overdue || []) : [];
        h += `<h4>แจ้งเตือน</h4>${al.length || od.length ? `<ul class="small">${al.map(i => `<li class="fi ${i[0]}">${I(FLAG_ICON[i[0]] || 'alert')}${esc(i[2])}</li>`).join('')}${od.map(x => `<li class="late">ยังไม่ได้ดูแล: ${esc(x.activity)} (${hm(x.due)})</li>`).join('')}</ul>` : '<div class="muted small">ไม่มี</div>'}`;
        h += `<div class="row" style="margin-top:12px;flex-wrap:wrap;gap:6px">
          ${A().can('patients', 'view') ? `<button class="btn sm" data-go="#/patients/${p.id}">ข้อมูลผู้สูงอายุ</button>` : ''}
          ${A().can('care', 'view') ? '<button class="btn sm" data-go="#/care">บันทึกการดูแล</button>' : ''}</div>`;
      } else if (bed.status === 'available' && A().can('rooms', 'edit') && st.mode !== 'sim') {
        h += '<button class="btn primary sm p-admit" style="margin-top:8px">รับผู้สูงอายุเข้าเตียงนี้</button>';
      }
      if (st.mode === 'live' && (me && (me.staffId || A().isHQ() || A().role() === 'branch_manager'))) {
        const link = location.href.split('#')[0] + '#/facility3d/here/' + bedId;
        h += `<div class="f3d-here"><button class="btn sm p-here">${I('pin')}อยู่ที่เตียงนี้</button>
          <div class="small muted" style="margin-top:6px">ลิงก์สำหรับทำ QR ประจำเตียง (พนักงานสแกนแล้วยืนยันตำแหน่งได้ทันที)</div>
          <div class="row" style="gap:4px"><input class="p-link small" readonly value="${esc(link)}"><button class="btn sm p-copy">คัดลอก</button></div></div>`;
      }
      return h;
    }
    function staffPanel(staffId, t) {
      const s = S().get('staff', staffId); if (!s) return '<p class="muted">ไม่พบพนักงาน</p>';
      const pose = poses[staffId], segs = plan && plan.timelines[staffId];
      const pids = plan ? Object.keys(plan.assignMap).filter(pid => plan.assignMap[pid] === staffId) : [];
      const next = C().f3dNextWork(segs, t);
      const conf = pose && pose.task && pose.task.confirmed;
      const where = pose ? (pose.state === 'work' ? `${esc(actText(pose.task))}${pose.task.bedId ? ' · ' + esc(C().bedLabel(S().get('beds', pose.task.bedId))) : ''}` : pose.state === 'walk' ? 'กำลังเดิน' : pose.state === 'lift' ? 'ใช้ลิฟต์/บันได' : 'ว่าง (ที่จุดพักหรือข้างเตียง)') : 'ไม่อยู่ในผัง';
      return `<div class="row"><h3>${esc(nameOf(s))}</h3><div class="spacer"></div><button class="btn sm ghost p-close" aria-label="ปิด">✕</button></div>
        <div class="small muted" style="margin-bottom:8px"><i class="dot" style="background:${hex(roleColor(s.position).ring)}"></i> ${ROLE_INFO[roleOf(s.position)][0]} ${esc(s.position || '')} · กะ${esc(F().statusText('shiftType', v.shift.shift))}</div>
        <dl class="kv"><dt>ตอนนี้</dt><dd>${where}</dd>
        <dt>ตำแหน่ง</dt><dd>${conf ? '<span class="ok">ยืนยันแล้ว (กด "อยู่ที่เตียงนี้")</span>' : 'โดยประมาณจากการมอบหมายงาน'}</dd>
        <dt>งานถัดไป</dt><dd>${next ? `${hm(next.t0)} · ${esc(actText(next.task))}` : '–'}</dd></dl>
        <button class="btn sm p-follow" style="margin:8px 0">${v.follow === staffId ? '■ เลิกติดตาม' : I('video') + 'ติดตาม'}</button>
        <h4>ผู้สูงอายุที่ดูแลกะนี้ (${pids.length})</h4>
        ${pids.length ? `<ul class="plist">${pids.map(pid => { const p = S().get('patients', pid); return p ? `<li><a href="javascript:void 0" data-bed="${p.bedId}">${esc(nameOf(p))}</a> <span class="small muted">${esc(p.bedId ? C().bedLabel(S().get('beds', p.bedId)) : '')}</span></li>` : ''; }).join('')}</ul>` : '<div class="small muted">ไม่มีการมอบหมาย (ทำงานตามหน้าที่ เช่น ให้ยา/ทำความสะอาด)</div>'}`;
    }
    panel.addEventListener('click', e => { const a = e.target.closest('[data-staff]'); if (a) select({ type: 'staff', id: a.dataset.staff }); });
    function hereDialog(bedId) {
      const run = sid => { try { E.svc.confirmPresence(bedId, sid); U().toast('ยืนยันตำแหน่งแล้ว — หุ่นพนักงานกำลังเดินไปที่เตียงนี้'); } catch (e) { U().toast(e.message, 'error'); } };
      if (me && me.staffId && A().role() === 'staff') return run(me.staffId);
      const opts = (plan ? plan.staff : []).map(s => `<option value="${s.id}" ${me && s.id === me.staffId ? 'selected' : ''}>${esc(F().personName(s))} — ${esc(s.position || '')}</option>`).join('');
      if (!opts) return U().toast('ไม่มีพนักงานในกะนี้', 'error');
      const body = U().h(`<div><p class="small muted">ใน Prototype ผู้จัดการ/สำนักงานใหญ่เลือกพนักงานแทนได้เพื่อทดสอบ (ใช้งานจริงพนักงานกดเองหรือสแกน QR)</p><label>พนักงาน</label><select class="h-s">${opts}</select></div>`);
      U().modal({ title: 'ยืนยัน "อยู่ที่เตียงนี้"', body, footer: [{ label: 'ยกเลิก', onClick: m => m.close() }, { label: 'ยืนยัน', cls: 'primary', onClick: m => { run(body.querySelector('.h-s').value); m.close(); } }] });
    }

    /* ---- กล้อง ---- */
    function bounds() {
      const bs = floors.map(f => f.L.bounds);
      if (!bs.length) return { cx: 0, cz: 0, w: 10, d: 10, y: 0, top: 0 };
      const minX = Math.min(...bs.map(b => b.minX)), maxX = Math.max(...bs.map(b => b.maxX)), minZ = Math.min(...bs.map(b => b.minZ)), maxZ = Math.max(...bs.map(b => b.maxZ));
      const top = floors[floors.length - 1].ty;
      return { cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, w: maxX - minX, d: maxZ - minZ, y: top / 2, top };
    }
    function preset(name, smooth) {   // smooth = กล้องลอยไปนุ่ม ๆ (ปุ่มบนแถบเครื่องมือ)
      const b = bounds(), m = Math.max(b.w, b.d * 1.6, 12), V = (x, y, z) => new T.Vector3(x, y, z);
      v.follow = null; v.tween = null;
      let cp, ct;
      if (name === 'top') { cp = V(b.cx, b.top + m * 1.15 + 4, b.cz + 0.01); ct = V(b.cx, b.y, b.cz); }
      else if (name === 'walk') { const f = floors[0]; const s = f.L.station; cp = V(s.x - 0.5, f.ty + 1.6, s.z); ct = V(s.x + 6, f.ty + 1.3, s.z); }
      else if (floors.length > 1) {      // หลายชั้น: มุมเงย 35° จากด้านหน้า — ชั้นล่างอยู่หน้า/ต่ำ ชั้นบนอยู่หลัง/สูง ไม่บังกัน
        const el = 0.61, span = b.top * Math.cos(el) + b.d * Math.sin(el), dist = Math.max(b.w * 0.95, span * 1.45) + 6;
        ct = V(b.cx, b.top / 2, b.cz); cp = ct.clone().add(V(-0.22, Math.tan(el), 1).normalize().multiplyScalar(dist));
      }
      else { cp = V(b.cx - b.w * 0.08, b.y + m * 0.5 + b.top * 0.4, b.cz + b.d * 0.62 + m * 0.3); ct = V(b.cx, b.y - 0.5, b.cz - b.d * 0.04); }
      if (smooth) v.tween = { t0: performance.now(), ms: 800, fromP: camera.position.clone(), fromT: controls.target.clone(), toP: cp, toT: ct };
      else { camera.position.copy(cp); controls.target.copy(ct); }
      controls.update();
      v.cam = name;
      body.querySelectorAll('[data-cam]').forEach(x => x.classList.toggle('primary', x.dataset.cam === name));
    }
    function fly(bedId) {             // กล้องลอยไปเตียง: มองจากฝั่งประตูห้องลงมา (ไม่ถูกผนังบัง)
      const ab = allBeds[bedId]; if (!ab) return;
      const p = ab.info.pos, y = ab.floor.y, room = ab.floor.L.rooms.find(r => r.room.id === ab.info.roomId);
      v.follow = null; v.focus = bedId; labelAt = 0;
      let dx = 0, dz = 1;
      if (room) { dx = room.door.x - p.x; dz = room.door.z - p.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
      v.tween = { t0: performance.now(), ms: 650, fromP: camera.position.clone(), fromT: controls.target.clone(),
        toP: new T.Vector3(p.x + dx * 4.4, y + 6.4, p.z + dz * 4.4), toT: new T.Vector3(p.x, y + 0.45, p.z) };
    }
    controls.addEventListener('start', () => { v.tween = null; tourPause(); });

    /* ---- คลิกเลือก ---- */
    const ray = new T.Raycaster(), ndc = new T.Vector2();
    let down = null;
    const ldom = labelR.domElement;
    const onDown = e => { down = { x: e.clientX, y: e.clientY }; };
    const onUp = e => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) { down = null; return; }
      down = null;
      const ft = e.target.closest && e.target.closest('.ftag');
      if (ft) return focusFloor(v.floorFocus === ft.dataset.floor ? null : ft.dataset.floor);
      const lbEl = e.target.closest && e.target.closest('.f3d-lb,.f3d-act');
      if (lbEl && lbEl.dataset.bed) return select({ type: 'bed', id: lbEl.dataset.bed });
      if (lbEl && lbEl.dataset.staff) return select({ type: 'staff', id: lbEl.dataset.staff });
      const r = ldom.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const targets = floors.flatMap(f => [f.mattress, f.sheet, f.frame]).concat(Object.values(avatars).filter(a => a.visible).flatMap(a => { const o = []; a.grp.traverse(m => { if (m.isMesh) o.push(m); }); return o; }));
      const hit = ray.intersectObjects(targets, false)[0];
      if (!hit) return;
      if (hit.object.userData.staffId) return select({ type: 'staff', id: hit.object.userData.staffId });
      const f = hit.object.userData.floor;
      if (f && hit.instanceId != null && f.beds[hit.instanceId]) select({ type: 'bed', id: f.beds[hit.instanceId].bed.id });
    };
    ldom.addEventListener('pointerdown', onDown); ldom.addEventListener('pointerup', onUp);

    /* ---- แถบเครื่องมือ ---- */
    const setMode = mode => {
      st.mode = mode;
      body.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('primary', x.dataset.mode === mode));
      $('.f3d-sim').hidden = mode !== 'sim';
      root.classList.toggle('tv', mode === 'tv');
      $('.f3d-tvbar').hidden = mode !== 'tv';
      if (mode === 'tv' && st.sound) audio();
      sndBtn();
      controls.autoRotate = mode === 'tv';
      tourReset();
      if (mode === 'sim') { st.simMs = Math.max(new Date(st.simDate + 'T00:00:00').getTime(), Math.min(st.simMs || Date.now(), new Date(st.simDate + 'T23:59:59').getTime())); }
      if (mode === 'tv') { v.sel = null; if (root.requestFullscreen) root.requestFullscreen().catch(() => { /* ไม่อนุญาตเต็มจอ — แสดงในหน้าเดิม */ }); preset('high'); }
      else if (document.fullscreenElement === root && document.exitFullscreen) document.exitFullscreen().catch(() => { /* ignore */ });
      v.flagsAt = 0; renderPanel(true); fit();
    };
    body.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
    body.querySelectorAll('[data-cam]').forEach(b => b.addEventListener('click', () => preset(b.dataset.cam, true)));
    $('.f3d-exit-tv').addEventListener('click', () => setMode('live'));
    const onHash = () => { if (!/^#\/facility3d/.test(location.hash)) v.dispose(); };
    window.addEventListener('hashchange', onHash);
    const onFs = () => { if (!document.fullscreenElement && st.mode === 'tv') setMode('live'); else fit(); };
    document.addEventListener('fullscreenchange', onFs);
    $('.f-pal').addEventListener('change', e => { S().saveSettings({ f3dPalette: e.target.value }, { audit: false }); E.app.route(); });
    const mask = $('.f-mask'); mask.checked = st.mask; mask.addEventListener('change', () => { st.mask = mask.checked; $('.f-carer').dataset.sig = ''; v.flagsAt = 0; renderPanel(true); });
    const lbl = $('.f-lbl'); lbl.checked = st.labels; lbl.addEventListener('change', () => { st.labels = lbl.checked; });
    const ld = $('.f-load'); ld.checked = !!st.load; root.classList.toggle('f3d-loadon', !!st.load);
    ld.addEventListener('change', () => { st.load = ld.checked; root.classList.toggle('f3d-loadon', st.load); floors.forEach(f => { f.loadMesh.visible = st.load; }); v.flagsAt = 0; labelAt = 0; renderPanel(true); });
    $('.f-explode').addEventListener('click', () => {
      st.explode = st.explode === false; $('.f-explode').classList.toggle('primary', st.explode);
      const gap = floorGap(); floors.forEach(f => { f.ty = f.idx * gap; });
      fitSun(); preset('high', true);
    });
    const bind = (cls, k) => { const x = $(cls); x.value = st[k]; x.addEventListener('change', () => { st[k] = x.value; v.flagsAt = 0; }); };
    bind('.f-filter', 'filter'); bind('.f-carer', 'carer'); bind('.f-level', 'level');
    const opt = $('.f3d-opt'), optN = () => { const n = [st.filter, st.carer, st.level].filter(Boolean).length, b = opt.querySelector('.n'); b.textContent = n; b.hidden = !n; $('.f-clear').hidden = !n; };
    opt.addEventListener('change', optN); optN();
    $('.f-clear').addEventListener('click', () => { ['.f-filter', '.f-carer', '.f-level'].forEach(c => { const x = $(c); x.value = ''; x.dispatchEvent(new Event('change', { bubbles: true })); }); });
    root.addEventListener('pointerdown', e => { if (opt.open && !opt.contains(e.target)) opt.open = false; });
    opt.addEventListener('keydown', e => { if (e.key === 'Escape') { opt.open = false; opt.querySelector('summary').focus(); } });
    $('.f-q').addEventListener('keydown', e => {
      if (e.key !== 'Enter' || !plan) return;
      const q = e.target.value.trim().toLowerCase(); if (!q) return;
      const p = plan.residents.find(x => nameOf(x).toLowerCase().includes(q) || F().personName(x).toLowerCase().includes(q));
      if (!p || !allBeds[p.bedId]) { U().toast(p ? 'ผู้สูงอายุคนนี้อยู่ชั้นอื่น — เลือกชั้นหรือ "ทุกชั้น"' : 'ไม่พบชื่อนี้ในผู้เข้าพักของสาขา', 'warn'); return; }
      select({ type: 'bed', id: p.bedId }); fly(p.bedId);
    });
    // โหมดจำลอง
    const sdate = $('.f-sdate'), slider = $('.f-slider'), play = $('.f-play'), speed = $('.f-speed');
    sdate.value = st.simDate; speed.value = String(st.speed);
    sdate.addEventListener('change', () => { if (!sdate.value) return; const m = (st.simMs - new Date(st.simDate + 'T00:00:00').getTime()); st.simDate = sdate.value; st.simMs = new Date(st.simDate + 'T00:00:00').getTime() + Math.max(0, Math.min(m, 86399000)); v.flagsAt = 0; });
    slider.addEventListener('input', () => { st.simMs = new Date(st.simDate + 'T00:00:00').getTime() + Number(slider.value) * 60000; v.flagsAt = 0; });
    play.addEventListener('click', () => { st.playing = !st.playing; play.innerHTML = st.playing ? I('pause') + 'หยุด' : I('play') + 'เล่น'; });
    play.innerHTML = st.playing ? I('pause') + 'หยุด' : I('play') + 'เล่น';
    speed.addEventListener('change', () => { st.speed = Number(speed.value) || 1; });

    /* ---- ขนาด ---- */
    function fit() {
      const w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h); labelR.setSize(w, h);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    }
    const ro = window.ResizeObserver ? new ResizeObserver(() => requestAnimationFrame(() => { if (!v.disposed) fit(); })) : null;   // รอเฟรมถัดไป กัน ResizeObserver loop
    if (ro) ro.observe(stage); else window.addEventListener('resize', fit);

    /* ---- ข้อมูลเปลี่ยน → อัปเดตทันที (แท็บนี้ หรือแท็บอื่นผ่าน BroadcastChannel/storage) ---- */
    const STRUCT = ['rooms', 'beds', 'floors', 'buildings', 'patients', '*'];
    const onData = c => {
      if (v.disposed || c === 'audit_log' || c === 'session') return;
      if (STRUCT.includes(c)) v.structDirty = true;
      v.flagsAt = 0; v.planAt = 0; lastUpdate = Date.now();
    };
    S().on(onData);

    /* ---- ลูปแอนิเมชัน ---- */
    let hoverAt = 0, raf = 0, last = performance.now(), labelAt = 0, sumAt = 0, panelAt = 0;
    v.flagsAt = 0; v.planAt = 0;
    /* ================= ฟีเจอร์ชุดใหม่ ================= */
    // ข้อความกิจกรรม (ผู้ไม่มีสิทธิ์ข้อมูลสุขภาพ เห็นแค่ "ให้ยา" ไม่เห็นชื่อยา) + ไอคอนกิจกรรม
    const actText = task => !task ? '' : (!canHealth && task.kind === 'med') ? 'ให้ยา' : task.activity;
    const ACT_ICON = [[/ความดัน|สัญญาณชีพ|วัด/, 'pulse'], [/อาหาร/, 'bowl'], [/พลิกตัว/, 'refresh'], [/เช็ดตัว|อาบน้ำ/, 'bath'], [/พูดคุย|กิจกรรม/, 'chat'], [/ตรวจเยี่ยม/, 'stethoscope'], [/ทำความสะอาด/, 'broom']];
    const actIcon = task => I(!task ? 'hand' : task.kind === 'med' ? 'pill' : task.kind === 'presence' ? 'pin' : task.roomId ? 'broom' : (ACT_ICON.find(x => x[0].test(task.activity || '')) || [0, 'hand'])[1]);
    const segIndex = (segs, t) => {
      if (!segs || !segs.length || t < segs[0].t0 || t >= segs[segs.length - 1].t1) return -1;
      let lo = 0, hi = segs.length - 1;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (segs[m].t0 <= t) lo = m; else hi = m - 1; }
      return lo;
    };

    /* ---- 1) แถบ "เกิดอะไรขึ้นตอนนี้" ---- */
    const feed = $('.f3d-feed'), feedUl = $('.f3d-feed .list');
    if (stage.clientWidth >= 900) feed.open = true;
    const feedLast = $('.f3d-feed .last');
    let feedKeys = new Set();
    function updateFeed(t) {
      if (!plan) return;
      const now = [], next = [];
      Object.keys(plan.timelines).forEach(sid => plan.timelines[sid].forEach(sg => {
        if (sg.type !== 'work' || !sg.task) return;
        if (sg.t0 <= t && sg.t0 > t - 90 * 60000) now.push(sg);
        else if (sg.t0 > t && sg.t0 <= t + 45 * 60000) next.push(sg);
      }));
      now.sort((a, b) => b.t0 - a.t0); next.sort((a, b) => a.t0 - b.t0);
      const row = (sg, kind) => {
        const tk = sg.task, s = plan.staff.find(x => x.id === tk.staffId) || S().get('staff', tk.staffId);
        const p = tk.patientId ? S().get('patients', tk.patientId) : null;
        const room = tk.roomId ? (S().get('rooms', tk.roomId) || {}).name : '';
        const chip = kind === 'next' ? `<span class="ch next">อีก ${Math.max(1, Math.round((sg.t0 - t) / 60000))} นาที</span>`
          : t < sg.t1 ? `<span class="ch">กำลังทำ ${Math.round((t - sg.t0) / (sg.t1 - sg.t0) * 100)}%</span>`
          : tk.done ? '<span class="ch done">✓ บันทึกแล้ว</span>' : tk.confirmed ? '<span class="ch done">ยืนยันแล้ว</span>' : '<span class="ch est">เสร็จ (ประมาณ)</span>';
        const key = sg.t0 + '|' + tk.staffId;
        const who = esc(s ? nameOf(s).split(' ')[0] : '–');
        return { key, short: `${hm(sg.t0)} ${actIcon(tk)} ${who} ${esc(actText(tk))}`, html: `<li data-k="${key}" ${tk.bedId ? `data-bed="${tk.bedId}"` : ''} data-staff="${tk.staffId}"><span class="tm">${hm(sg.t0)}</span><span class="em">${actIcon(tk)}</span><span class="tx"><b>${who}</b> ${esc(actText(tk))}<small>${p ? esc(nameOf(p)) : room ? esc(room) : ''} ${chip}</small></span></li>` };
      };
      const a = now.slice(0, 5).map(sg => row(sg, 'now')), b = next.slice(0, 2).map(sg => row(sg, 'next'));
      feedLast.innerHTML = a.length ? a[0].short : '';
      const html = (a.length ? a.map(x => x.html).join('') : '<li class="empty-li">ยังไม่มีกิจกรรมในช่วงนี้</li>') + (b.length ? '<li class="sep">ถัดไป</li>' + b.map(x => x.html).join('') : '');
      if (feedUl.dataset.html === html) return;
      const fresh = new Set(a.map(x => x.key));
      feedUl.innerHTML = html; feedUl.dataset.html = html;
      if (feedKeys.size) feedUl.querySelectorAll('li[data-k]').forEach(li => { if (!feedKeys.has(li.dataset.k) && fresh.has(li.dataset.k)) li.classList.add('new'); });
      feedKeys = fresh;
    }
    feedUl.addEventListener('click', e => {
      const li = e.target.closest('li[data-staff]'); if (!li) return;
      if (stage.clientWidth < 900) feed.open = false;          // จอแคบ: พับแถบเก็บ ให้เห็นเตียงที่กล้องลอยไป
      if (li.dataset.bed && allBeds[li.dataset.bed]) { select({ type: 'bed', id: li.dataset.bed }); fly(li.dataset.bed); }
      else select({ type: 'staff', id: li.dataset.staff });
    });

    /* ---- 2) ชี้เมาส์ → เรืองแสง + tooltip ---- */
    const tip = $('.f3d-tip');
    const hoverGrp = new T.Group(), hoverMesh = new T.Mesh(geo.focus, mats.hover); hoverMesh.rotation.x = -Math.PI / 2; hoverGrp.add(hoverMesh); hoverGrp.visible = false; scene.add(hoverGrp);
    let hoverXY = null, tipKey = '', tipAt = 0;
    const onMove = e => { const r = ldom.getBoundingClientRect(); hoverXY = { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height, el: e.target, touch: e.pointerType === 'touch' }; };
    const onLeave = () => { hoverXY = null; };
    ldom.addEventListener('pointermove', onMove); ldom.addEventListener('pointerleave', onLeave);
    function pick(xy) {
      const lb = xy.el && xy.el.closest && xy.el.closest('.f3d-lb,.f3d-act');
      if (lb && lb.dataset.bed) return { type: 'bed', id: lb.dataset.bed };
      if (lb && lb.dataset.staff) return { type: 'staff', id: lb.dataset.staff };
      ndc.set(xy.x / xy.w * 2 - 1, -(xy.y / xy.h) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const targets = floors.flatMap(f => [f.mattress, f.sheet, f.frame]).concat(Object.values(avatars).filter(a => a.visible).flatMap(a => { const o = []; a.grp.traverse(m => { if (m.isMesh) o.push(m); }); return o; }));
      const hit = ray.intersectObjects(targets, false)[0];
      if (!hit) return null;
      if (hit.object.userData.staffId) return { type: 'staff', id: hit.object.userData.staffId };
      const f = hit.object.userData.floor;
      return f && hit.instanceId != null && f.beds[hit.instanceId] ? { type: 'bed', id: f.beds[hit.instanceId].bed.id } : null;
    }
    function tipHtml(h, t) {
      if (h.type === 'bed') {
        const ab = allBeds[h.id]; if (!ab) return '';
        const b = S().get('beds', h.id) || ab.info.bed, fl = flags[h.id] || {}, p = fl.patient || (b.patientId ? S().get('patients', b.patientId) : null);
        const cg = p && plan && plan.assignMap[p.id] ? S().get('staff', plan.assignMap[p.id]) : null, care = caring[h.id];
        return `<b>${esc(C().bedLabel(b))}</b> <span class="mu">· ${esc(F().statusText('bedStatus', b.status))}</span>`
          + (p ? `<div>${esc(nameOf(p))}${p.careLevel && canHealth ? ` <span class="mu">· ${esc(p.careLevel)}</span>` : ''}</div><div class="mu">ผู้ดูแล: ${cg ? esc(nameOf(cg)) : 'ยังไม่มอบหมาย'}</div>` : '')
          + (care ? `<div class="hl">${actIcon(care.task)} ${esc(nameOf(care.staff))} — ${esc(actText(care.task))}</div>` : (fl.overdue || []).length ? '<div class="late">' + I('clock') + 'ยังไม่ได้ดูแล</div>' : '')
          + '<div class="mu sm">คลิกเพื่อดูรายละเอียด</div>';
      }
      const a = avatars[h.id]; if (!a) return '';
      const pose = poses[h.id];
      const act = pose ? (pose.state === 'work' ? `${actIcon(pose.task)} ${esc(actText(pose.task))}` : pose.state === 'walk' ? I('walk') + 'กำลังเดิน' : I('coffee') + 'ว่าง / จุดพัก') : '';
      const nx = plan ? C().f3dNextWork(plan.timelines[h.id], t) : null;
      return `<b>${esc(nameOf(a.staff))}</b><div class="mu">${esc(a.staff.position || '')}</div><div class="hl">${act}</div>`
        + (nx ? `<div class="mu">ถัดไป ${hm(nx.t0)} · ${actIcon(nx.task)} ${esc(actText(nx.task))}</div>` : '') + '<div class="mu sm">คลิกเพื่อดู/ติดตาม</div>';
    }
    function updateHover(t, pulse) {
      const h = hoverXY && !down && !hoverXY.touch ? pick(hoverXY) : null;
      v.hover = h;
      // ชี้ชั้นไหน ชั้นนั้นชัดขึ้น (เฉพาะดูหลายชั้น)
      let hf = null;
      if (floors.length > 1 && hoverXY && !hoverXY.touch && !down) {
        const tg = hoverXY.el && hoverXY.el.closest && hoverXY.el.closest('.ftag');
        if (tg) hf = tg.dataset.floor;
        else if (h) hf = h.type === 'bed' ? (allBeds[h.id] && allBeds[h.id].floor.fid) : ((poses[h.id] || {}).floorId || null);
        else { const hit = ray.intersectObjects(floors.map(f => f.slab), false)[0]; const fh = hit && floors.find(f => f.slab === hit.object); hf = fh ? fh.fid : null; }
      }
      if (hf !== v.hoverFloor) { v.hoverFloor = hf; labelAt = 0; }
      ldom.style.cursor = h ? 'pointer' : '';
      const hb = h && h.type === 'bed' && allBeds[h.id] && h.id !== (v.sel && v.sel.id) && h.id !== v.focus ? allBeds[h.id] : null;
      hoverGrp.visible = !!hb;
      if (hb) { hoverGrp.position.set(hb.info.pos.x, hb.floor.y + 0.014, hb.info.pos.z); hoverGrp.rotation.y = hb.info.yaw; mats.hover.opacity = 0.35 + 0.15 * pulse; }
      if (!h) { if (tipKey) { tip.classList.remove('on'); tipKey = ''; } return; }
      const key = h.type + h.id, nowMs = performance.now();
      if (key !== tipKey || nowMs - tipAt > 500) { tip.innerHTML = tipHtml(h, t); tipKey = key; tipAt = nowMs; }
      const W = hoverXY.w, H = hoverXY.h, tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = Math.min(W - tw - 8, hoverXY.x + 16) + 'px';
      tip.style.top = Math.min(H - th - 8, hoverXY.y + 16) + 'px';
      tip.classList.add('on');
    }

    /* ---- 3) แสงตามเวลาจริง: เช้า · กลางวัน · เย็น · กลางคืน (โคมไฟข้างเตียงสว่าง) ---- */
    const SKY = [   // ชั่วโมง, สีแดด, ความแรงแดด, ฟ้า(hemi), ambient, exposure, ฟ้าบน, ฟ้าล่าง, กลางคืน(0–1)
      [0, 0x9db4e0, 0.16, 0.32, 0.10, 0.98, '#0d1b2e', '#2a3c55', 1],
      [5, 0x9db4e0, 0.16, 0.32, 0.10, 0.98, '#0d1b2e', '#2a3c55', 1],
      [6.5, 0xffc59a, 0.6, 0.55, 0.15, 1.0, '#f2c4a6', '#eef2f3', 0.35],
      [8, 0xfff4e5, 1.0, 0.75, 0.18, P.exposure, P.sky[0], P.sky[1], 0],
      [16, 0xfff4e5, 1.0, 0.75, 0.18, P.exposure, P.sky[0], P.sky[1], 0],
      [17.6, 0xffad66, 0.78, 0.55, 0.15, 1.02, '#f1ad7f', '#f5e7da', 0.25],
      [19, 0x9db4e0, 0.22, 0.34, 0.10, 0.98, '#1b2c48', '#3b4f69', 0.9],
      [24, 0x9db4e0, 0.16, 0.32, 0.10, 0.98, '#0d1b2e', '#2a3c55', 1]
    ];
    const cA = new T.Color(), cB = new T.Color(), hemiDay = new T.Color(0xffffff), hemiNight = new T.Color(0x5b7299), gDay = new T.Color(0xb9c7cf), gNight = new T.Color(0x1e293b);
    let skyKey = '', dayKey = -1;
    v.night = 0;
    function applyDayNight(t) {
      const d = new Date(t), h = d.getHours() + d.getMinutes() / 60;
      const k10 = Math.round(h * 20);                  // อัปเดตทุก 3 นาที (ตามนาฬิกาจริง/จำลอง)
      if (k10 === dayKey) return; dayKey = k10;
      let i = 0; while (i < SKY.length - 2 && SKY[i + 1][0] <= h) i++;
      const a = SKY[i], b = SKY[i + 1], f = (h - a[0]) / Math.max(0.001, b[0] - a[0]);
      const L = (x, y) => x + (y - x) * f;
      sun.color.copy(cA.setHex(a[1]).lerp(cB.setHex(b[1]), f)); sun.intensity = L(a[2], b[2]);
      const night = L(a[8], b[8]); v.night = night;
      hemi.intensity = L(a[3], b[3]); hemi.color.copy(hemiDay).lerp(hemiNight, night); hemi.groundColor.copy(gDay).lerp(gNight, night);
      amb.intensity = L(a[4], b[4]); renderer.toneMappingExposure = L(a[5], b[5]);
      const top = cA.set(a[6]).lerp(cB.set(b[6]), f).getStyle(), bot = cA.set(a[7]).lerp(cB.set(b[7]), f).getStyle();
      if (top + bot !== skyKey) {
        skyKey = top + bot;
        const g = sky.image.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, sky.image.height);
        gr.addColorStop(0, top); gr.addColorStop(0.6, bot); gr.addColorStop(1, bot); g.fillStyle = gr; g.fillRect(0, 0, sky.image.width, sky.image.height); sky.needsUpdate = true;
      }
      // ดวงอาทิตย์เคลื่อนจากตะวันออกไปตะวันตก (เงาเคลื่อนตาม) · กลางคืนเป็นแสงจันทร์มุมคงที่
      const B = bounds(), R = Math.max(B.w, B.d) / 2 + 8, ang = Math.min(Math.PI - 0.25, Math.max(0.25, (h - 6) / 12 * Math.PI));
      if (night < 0.6) sun.position.set(B.cx + Math.cos(ang) * R * 1.2, 10 + Math.sin(ang) * 34 + B.top, B.cz + R * 0.75);
      else sun.position.set(B.cx - R * 0.5, 36 + B.top, B.cz + R * 0.6);
      sun.target.position.set(B.cx, 0, B.cz);
      mats.glow.opacity = night * 0.85;
      mats.lampShade.emissiveIntensity = 0.12 + night * 1.6;
      root.classList.toggle('f3d-night', night > 0.5 || !!P.dark);
    }

    /* ---- 4) เส้นทางเดิน: ลูกศรเคลื่อนไหวไปเตียงถัดไป + หมุดปลายทาง ---- */
    const routeGrp = new T.Group(); routeGrp.visible = false; scene.add(routeGrp);
    const routeMesh = new T.Mesh(new T.BufferGeometry(), mats.route), routeUnder = new T.Mesh(routeMesh.geometry, mats.routeUnder);
    routeMesh.renderOrder = 3; routeUnder.renderOrder = 2; routeGrp.add(routeUnder, routeMesh);
    const pin = new T.Group(), pinCone = new T.Mesh(geo.pin, mats.pin), pinRing = new T.Mesh(geo.ring, mats.pinRing);
    pinCone.rotation.x = Math.PI; pinCone.position.y = 0.9; pinRing.rotation.x = -Math.PI / 2; pinRing.position.y = 0.03; pinRing.scale.setScalar(1.4);
    const pinLb = label('pin'); pinLb.position.y = 1.55; pinLb.userData.prio = 800;
    pin.add(pinCone, pinRing, pinLb); pin.visible = false; scene.add(pin);
    let routeAt = 0;
    function routeFor(sid, t) {
      const segs = plan && plan.timelines[sid], i = segIndex(segs, t);
      if (i < 0) return null;
      const pts = []; let fid = null, target = null;
      const push = p => { const l = pts[pts.length - 1]; if (!l || Math.hypot(l.x - p.x, l.z - p.z) > 0.02) pts.push({ x: p.x, z: p.z }); };
      for (let k = i; k < segs.length && k < i + 10; k++) {
        const sg = segs[k];
        if (sg.type === 'lift') { if (k > i && pts.length) target = { t0: sg.t0, pos: pts[pts.length - 1], floorId: fid, kind: 'lift' }; break; }
        if (sg.type === 'work' || sg.type === 'idle') { if (k > i) { target = sg.type === 'idle' ? { t0: sg.t0, pos: sg.pos, floorId: sg.floorId, kind: 'idle' } : sg; break; } continue; }
        if (sg.type !== 'walk') continue;
        if (fid && sg.floorId !== fid) break;
        fid = sg.floorId;
        if (k === i) {                                  // ตัดส่วนที่เดินผ่านมาแล้ว
          let d = (sg.t1 > sg.t0 ? (t - sg.t0) / (sg.t1 - sg.t0) : 1) * sg.len, started = false;
          for (let j = 1; j < sg.pts.length; j++) {
            const a = sg.pts[j - 1], b = sg.pts[j], l = Math.hypot(b.x - a.x, b.z - a.z);
            if (!started && d <= l) { const q = l ? d / l : 1; push({ x: a.x + (b.x - a.x) * q, z: a.z + (b.z - a.z) * q }); started = true; }
            if (started) push(b); else d -= l;
          }
        } else sg.pts.forEach(push);
      }
      if (!target || target.floorId !== fid || pts.length < 2 || floorY(fid) == null) return null;
      return { pts, fid, target };
    }
    function ribbon(pts, w) {
      const pos = [], uv = [], idx = []; let acc = 0;
      pts.forEach((p, i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        if (i) acc += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
        const nx = -dz * w / 2, nz = dx * w / 2;
        pos.push(p.x + nx, 0, p.z + nz, p.x - nx, 0, p.z - nz); uv.push(acc / 0.55, 1, acc / 0.55, 0);
        if (i) { const o = (i - 1) * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }   // หันหน้าขึ้น (มองจากด้านบน)
      });
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      return g;
    }
    function updateRoute(t, now, dt, sel) {
      arrowTex.offset.x -= dt * 1.8;
      const sid = v.follow || sel || (v.hover && v.hover.type === 'staff' ? v.hover.id : null);
      if (now - routeAt < 100 && routeGrp.userData.sid === sid) { pinCone.position.y = 0.9 + Math.sin(now / 220) * 0.08; return; }
      routeAt = now; routeGrp.userData.sid = sid;
      const r = sid && avatars[sid] && avatars[sid].visible ? routeFor(sid, t) : null;
      routeGrp.visible = pin.visible = !!r;
      pinLb.visible = !!r; pinLb.element.style.display = r ? '' : 'none';
      if (!r) return;
      const y = floorY(r.fid);
      const old = routeMesh.geometry; routeMesh.geometry = routeUnder.geometry = ribbon(r.pts, 0.42); old.dispose();
      routeGrp.position.y = y + 0.03;
      pin.position.set(r.target.pos.x, y, r.target.pos.z);
      const tk = r.target.task, bed = tk && tk.bedId ? S().get('beds', tk.bedId) : null;
      const what = r.target.kind === 'idle' ? I('coffee') + 'กลับจุดพัก' : r.target.kind === 'lift' ? I('lift') + 'ไปลิฟต์' : actIcon(tk) + (bed ? ' ' + esc(C().bedLabel(bed)) : '');
      setLabel(pinLb, `${what} · ถึง ~${hm(r.target.t0)}`); setCls(pinLb, 'pin' + (r.target.kind ? ' soft' : ''));
    }

    const col = new T.Color(), C_RED = new T.Color(0xef4444), C_ORANGE = new T.Color(0xf97316);
    const lerpAngle = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };
    const floorY = fid => { const f = floors.find(x => x.fid === fid); return f ? f.y : null; };

    function frame(now) { raf = requestAnimationFrame(frame); step(now, false); }
    function step(now, force) {
      if (v.disposed) return;
      if (!root.isConnected) {
        if (!/^#\/facility3d/.test(location.hash)) v.dispose();
        return;
      }
      if (document.hidden && !force) return;      // แท็บถูกซ่อน → หยุดเรนเดอร์
      if (!force && qEff === 'eco' && now - drawAt < 31) return;   // โหมดประหยัด: ไม่เกิน ~30 ภาพ/วินาที
      if (!force) measureFps(now);
      drawAt = now;
      const elapsed = Math.max(0, (now - last) / 1000); last = now;
      const dt = Math.min(0.1, elapsed);
      if (st.mode === 'sim' && st.playing) {
        st.simMs += Math.min(1, elapsed) * 1000 * st.speed;
        const day0 = new Date(st.simDate + 'T00:00:00').getTime();
        if (st.simMs >= day0 + 86400000) st.simMs = day0;
      }
      const t = nowT();
      if (v.structDirty) { buildFloors(); }
      if (!v.planAt || now - v.planAt > 1000) { refreshPlan(t); v.planAt = now; }
      if (!v.flagsAt || now - v.flagsAt > 1000) { refreshFlags(t); computeLoad(t); checkAlerts(t); updateBeacons(); updateVehicles(t); v.flagsAt = now; }
      // แยกชั้น: ชั้นค่อย ๆ เลื่อนไปตำแหน่งใหม่
      floors.forEach(f => {
        if (f.y === f.ty) return;
        f.y = Math.abs(f.ty - f.y) < 0.01 ? f.ty : f.y + (f.ty - f.y) * Math.min(1, dt * 5); f.group.position.y = f.y;
      });
      const pulse = 0.5 + 0.5 * Math.sin(now / 260);
      // พนักงาน
      caring = {};
      const sel = v.sel && v.sel.type === 'staff' ? v.sel.id : null;
      const shown = new Set(floors.map(f => f.fid)), spot = {};
      Object.values(avatars).forEach(a => {
        const pose = plan ? C().f3dPose(plan.timelines[a.staff.id], t) : null;
        poses[a.staff.id] = pose;
        const y = pose ? floorY(pose.floorId) : null;
        a.visible = !!(pose && pose.state !== 'lift' && shown.has(pose.floorId) && y != null);
        a.grp.visible = a.visible;
        const working = !!(a.visible && pose.state === 'work' && pose.task);
        a.act.visible = working; a.label.position.y = working ? 2.55 : 2.0;
        if (working) {
          const key = actIcon(pose.task) + '|' + Math.round((pose.progress || 0) * 40);
          if (key !== a.actKey) {
            a.actKey = key; a.act.element.style.setProperty('--p', Math.round((pose.progress || 0) * 100));
            a.act.element.firstChild.innerHTML = actIcon(pose.task); a.act.element.title = actText(pose.task);
          }
        }
        if (!a.visible) return;
        // หลายคนว่างอยู่จุดเดียวกัน (เช่น จุดพัก) → ยืนกระจายเป็นวง ไม่ซ้อนกัน
        let ox = 0, oz = 0;
        if (pose.state === 'idle') {
          const k = pose.floorId + '|' + pose.x.toFixed(1) + '|' + pose.z.toFixed(1), n = spot[k] = (spot[k] || 0) + 1;
          if (n > 1) { const ang = (n - 2) * 1.05 + 0.4, rr = 1.05 + Math.floor((n - 2) / 6) * 0.65; ox = Math.cos(ang) * rr; oz = Math.sin(ang) * rr; }
        }
        a.grp.position.set(pose.x + ox, y, pose.z + oz);
        a.yaw = lerpAngle(a.yaw, pose.heading || 0, Math.min(1, dt * 10));
        a.grp.rotation.y = a.yaw;
        if (a.upper.userData.star) a.upper.userData.star.rotation.y = now / 600;
        a.ring.scale.setScalar(sel === a.staff.id || v.follow === a.staff.id ? 1.25 + 0.2 * pulse : 1);
        // อุปกรณ์ในมือ: ระหว่างทำงาน หรือกำลังเดินไปทำงานถัดไป (ภายใน 10 นาที)
        let ptask = pose.state === 'work' ? pose.task : null;
        if (pose.state === 'walk') { const nw = C().f3dNextWork(plan.timelines[a.staff.id], t); if (nw && nw.t0 - t < 600000) ptask = nw.task; }
        const pk = propFor(ptask); setProp(a, pk);
        a.phase += dt * (pose.state === 'walk' ? 7 : 2);
        const sw = pose.state === 'walk' ? Math.sin(a.phase) * 0.6 : 0;
        a.legs[0].rotation.x = sw; a.legs[1].rotation.x = -sw;
        if (pose.state === 'work') {
          a.upper.rotation.x = 0.4 + Math.sin(a.phase) * 0.04;
          a.arms[0].rotation.x = -1.0 + Math.sin(a.phase * 1.5) * 0.15; a.arms[1].rotation.x = -0.9 - Math.sin(a.phase * 1.5) * 0.15;
          if (pk === 'tray') { a.arms[0].rotation.x = a.arms[1].rotation.x = -1.2; }
          if (pose.task && pose.task.bedId) caring[pose.task.bedId] = { staff: a.staff, task: pose.task, progress: pose.progress };
        } else {
          a.upper.rotation.x = 0;
          a.arms[0].rotation.x = -sw * 0.8; a.arms[1].rotation.x = sw * 0.8;
          if (pk === 'tray') a.arms[0].rotation.x = a.arms[1].rotation.x = -1.2;          // ถือถาดสองมือ
          else if (pk === 'cup' || pk === 'bp') a.arms[1].rotation.x = -0.7;              // ยกแก้วยา/เครื่องวัดไว้ด้านหน้า
        }
      });
      // ผู้สูงอายุหายใจ / ขยับเล็กน้อย
      const ts = now / 1000;
      floors.forEach(f => Object.keys(f.patients).forEach(bedId => {
        const away = isAway(bedId); f.patients[bedId].visible = !away; if (u0(f, bedId).chair) u0(f, bedId).chair.visible = !away;
        if (away) return;
        const u = f.patients[bedId].userData, sit = seatedNow(u, bedId, t);
        if (sit !== u.sit) { u.sit = sit; u.lying.visible = !sit; if (u.seated) u.seated.visible = sit; }
        const br = Math.sin(ts * 6.283 / u.rate + u.phase);
        if (sit) { u.sChest.scale.z = 0.75 * (1 + 0.06 * br); u.sHead.rotation.y = Math.sin(ts * 0.21 + u.phase) * 0.45; u.sHead.rotation.x = Math.sin(ts * 0.13 + u.phase) > 0.9 ? 0.25 : 0; return; }
        u.chest.scale.z = 0.5 * (1 + 0.22 * br);
        u.head.rotation.y = Math.sin(ts * 0.13 + u.phase) > 0.97 ? 0.35 : 0;
        u.arm.rotation.y = Math.sin(ts * 0.09 + u.phase * 2) > 0.95 ? 0.3 : 0;
      }));
      // สีเตียง: สถานะ / ไฮไลต์ / กระพริบแจ้งเตือน / จางเมื่อไม่ตรงตัวกรอง
      const selBeds = sel && plan ? new Set(Object.keys(plan.assignMap).filter(pid => plan.assignMap[pid] === sel).map(pid => (S().get('patients', pid) || {}).bedId)) : null;
      floors.forEach(f => {
        f.beds.forEach((bi, i) => {
          const id = bi.bed.id, fl = flags[id] || {};
          const status = (S().get('beds', id) || bi.bed).status;
          col.setHex(BED_COLORS[status] || 0xffffff);
          if (!matches(id)) col.setHex(0xe2e8f0);
          else if (fl.alert) col.lerp(C_RED, 0.25 + 0.6 * pulse);                       // แจ้งเตือน: กระพริบแดงนุ่ม ๆ
          else if ((fl.overdue || []).length) col.lerp(C_ORANGE, 0.12 + 0.5 * pulse);   // งานเลยเวลา: กระพริบส้ม
          else if (caring[id] || (v.sel && v.sel.id === id) || (selBeds && selBeds.has(id))) col.setHex(0xfbbf24);
          f.mattress.setColorAt(i, col);
        });
        if (f.mattress.instanceColor) f.mattress.instanceColor.needsUpdate = true;
      });
      // พื้นเรืองแสงใต้เตียงที่เลือก/ค้นหา
      const fb = v.sel && v.sel.type === 'bed' ? v.sel.id : v.focus, fab = fb && allBeds[fb];
      focusGrp.visible = !!fab;
      if (fab) { focusGrp.position.set(fab.info.pos.x, fab.floor.y + 0.016, fab.info.pos.z); focusGrp.rotation.y = fab.info.yaw; mats.focus.opacity = 0.3 + 0.3 * pulse; }
      // เส้นทางเดินไปงานถัดไป (ลูกศรเคลื่อนไหว) · แสงตามเวลา · ชี้เมาส์
      updateRoute(t, now, dt, sel);
      applyDayNight(t);
      animBeacons(now);
      animVehicles(t, now, dt);
      tourTick(now);
      if (now - hoverAt > 60) { updateHover(t, pulse); hoverAt = now; }
      // กล้องลอยไปเตียง (ease-in-out)
      if (v.tween) {
        const tw = v.tween, k = Math.min(1, (now - tw.t0) / tw.ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        camera.position.lerpVectors(tw.fromP, tw.toP, e); controls.target.lerpVectors(tw.fromT, tw.toT, e);
        if (k >= 1) v.tween = null;
      }
      // กล้องติดตาม
      if (v.follow && avatars[v.follow] && avatars[v.follow].visible) {
        const a = avatars[v.follow].grp.position, tgt = new T.Vector3(a.x, a.y + 1, a.z);
        const delta = tgt.clone().sub(controls.target).multiplyScalar(Math.min(1, dt * 4));
        controls.target.add(delta); camera.position.add(delta);
      }
      if (now - labelAt > 250) { updateLabels(t); labelAt = now; hud(t); drawMini(); }
      if (now - sumAt > 2000) { updateSummary(); sumAt = now; }
      if (now - panelAt > 1000) { renderPanel(false); updateFeed(t); updateTimeline(t); panelAt = now; }
      controls.update();
      // ผนังจางเมื่อซูมใกล้ / มุมกล้องต่ำ (มองตรงลงมาไม่ต้องเจาะ)
      const camD = camera.position.distanceTo(controls.target), steep = (camera.position.y - controls.target.y) / Math.max(0.01, camD);
      const want = Math.max(0, Math.min(1, (36 - camD) / 14)) * (steep > 0.93 ? 0 : 1);
      cut.uCutAmt.value += (want - cut.uCutAmt.value) * Math.min(1, dt * 6);
      cut.uCutCam.value.copy(camera.position); cut.uCutTgt.value.copy(controls.target);
      renderer.render(scene, camera); labelR.render(scene, camera);
      if (qEff !== 'eco' || (frameN++ & 1) === 0) declutter();   // ประหยัด: จัดป้ายทุก 2 ภาพ
    }
    function hud(t) {
      $('.f3d-hud .clock').textContent = (st.mode === 'sim' ? F().date(F().toISO(new Date(t))) + ' ' : '') + hms(t);
      $('.f3d-hud .mode').innerHTML = st.mode === 'sim' ? F().badge('โหมดจำลอง', 'warn') : st.mode === 'tv' ? F().badge('จอแสดงผล · ปกปิดชื่อ', 'teal') : F().badge('● Real-time', 'success');
      $('.f3d-hud .upd').textContent = 'อัปเดตล่าสุด ' + hms(lastUpdate);
      hudExtra();
      if (st.mode === 'sim') { const m = Math.floor((t - new Date(st.simDate + 'T00:00:00').getTime()) / 60000); if (document.activeElement !== slider) slider.value = String(m); $('.f-stime').textContent = hm(t); }
    }

    /* ================= รอบ 3: แผนที่ย่อ · แผงพนักงาน · แถบเวลา · อุปกรณ์ในมือ ================= */
    /* ---- 1) แผนที่ย่อมุมจอ: ผังชั้นจากด้านบน + จุดพนักงาน + กรอบมุมกล้อง · คลิกเพื่อย้ายกล้อง ---- */
    const mini = $('.f3d-mini'), mctx = mini.getContext('2d');
    let miniMap = null;                                    // {f, s, ox, oz, W, H}
    const groundHit = (nx, ny, y) => {                     // จุดบนพื้นชั้น y ที่มุมจอ (nx,ny ∈ [-1,1]) มองเห็น
      ray.setFromCamera(ndc.set(nx, ny), camera);
      const d = ray.ray.direction, o = ray.ray.origin;
      if (Math.abs(d.y) < 1e-4) return null;
      let k = (y - o.y) / d.y; if (k < 0) k = 400;         // มองขึ้นฟ้า → ใช้จุดไกล ๆ แทน
      return { x: o.x + d.x * k, z: o.z + d.z * k };
    };
    function miniFloor() {
      if (floors.length === 1) return floors[0];
      const ty = controls.target.y; return floors.reduce((a, f) => Math.abs(f.y - ty) < Math.abs(a.y - ty) ? f : a, floors[0]);
    }
    function drawMini() {
      if (!floors.length || mini.offsetParent === null) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1), W = mini.clientWidth, H = mini.clientHeight;
      if (mini.width !== W * dpr) { mini.width = W * dpr; mini.height = H * dpr; }
      const f = miniFloor(), b = f.L.bounds, pad = 8, s = Math.min((W - pad * 2) / b.w, (H - pad * 2) / b.d);
      const ox = (W - b.w * s) / 2 - b.minX * s, oz = (H - b.d * s) / 2 - b.minZ * s;
      miniMap = { f, s, ox, oz };
      const X = x => ox + x * s, Z = z => oz + z * s, g = mctx;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      g.fillStyle = P.dark ? 'rgba(30,41,59,.9)' : 'rgba(241,245,249,.92)'; g.fillRect(X(b.minX), Z(b.minZ), b.w * s, b.d * s);
      f.L.rooms.forEach(r => {
        g.fillStyle = P.dark ? '#334155' : '#ffffff'; g.fillRect(X(r.x0), Z(r.z0), r.w * s, r.d * s);
        g.strokeStyle = hex(P.cap); g.lineWidth = 1; g.strokeRect(X(r.x0) + 0.5, Z(r.z0) + 0.5, r.w * s - 1, r.d * s - 1);
      });
      const c = new T.Color();
      f.beds.forEach((bi, i) => {
        f.mattress.getColorAt(i, c); g.fillStyle = '#' + c.getHexString();
        g.save(); g.translate(X(bi.pos.x), Z(bi.pos.z)); g.rotate(-bi.yaw); g.fillRect(-G.BED_W * s / 2, -G.BED_L * s / 2, G.BED_W * s, G.BED_L * s); g.restore();
      });
      g.fillStyle = hex(P.guide); g.beginPath(); g.arc(X(f.L.station.x), Z(f.L.station.z), 4, 0, 6.3); g.fill();
      Object.values(avatars).forEach(a => {
        const pz = poses[a.staff.id]; if (!a.visible || !pz || pz.floorId !== f.fid) return;
        const sel = (v.sel && v.sel.id === a.staff.id) || v.follow === a.staff.id;
        g.fillStyle = hex(roleColor(a.staff.position).ring); g.strokeStyle = '#fff'; g.lineWidth = sel ? 2.5 : 1.5;
        g.beginPath(); g.arc(X(a.grp.position.x), Z(a.grp.position.z), sel ? 5 : 3.5, 0, 6.3); g.fill(); g.stroke();
      });
      // กรอบสิ่งที่กล้องมองเห็น
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, bb]) => groundHit(a, bb, f.y)).filter(Boolean);
      if (q.length === 4) {
        g.fillStyle = 'rgba(249,115,22,.12)'; g.strokeStyle = '#f97316'; g.lineWidth = 1.5;
        g.beginPath(); q.forEach((p, i) => { const x = Math.max(-50, Math.min(W + 50, X(p.x))), y = Math.max(-50, Math.min(H + 50, Z(p.z))); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.fill(); g.stroke();
      }
    }
    const onMini = e => {
      if (!miniMap) return;
      const r = mini.getBoundingClientRect(), wx = (e.clientX - r.left - miniMap.ox) / miniMap.s, wz = (e.clientY - r.top - miniMap.oz) / miniMap.s;
      const d = new T.Vector3(wx - controls.target.x, miniMap.f.y - controls.target.y, wz - controls.target.z);
      v.tween = { t0: performance.now(), ms: 500, fromP: camera.position.clone(), toP: camera.position.clone().add(d), fromT: controls.target.clone(), toT: controls.target.clone().add(d) };
      v.follow = null;
    };
    mini.addEventListener('click', onMini);

    /* ---- 2) แผงพนักงานในกะ (แสดงเมื่อยังไม่ได้เลือกอะไร) ---- */
    // งานนับว่า "ทำแล้ว" เมื่อมีบันทึกจริง และเวลาบันทึกไม่เกินเวลาที่กำลังดู (โหมดจำลองย้อนเวลาได้)
    const doneBy = (x, t) => !!x.done && (x.doneAt != null ? x.doneAt : x.t) <= t;
    const ROLE_ORDER = ['mgr', 'nurse', 'asst', 'care', 'house', 'kitchen', 'other'];
    function shiftPanel(t) {
      if (!plan) return '<p class="muted">กำลังโหลด…</p>';
      const rows = plan.staff.slice().sort((a, b) => ROLE_ORDER.indexOf(roleOf(a.position)) - ROLE_ORDER.indexOf(roleOf(b.position)) || nameOf(a).localeCompare(nameOf(b), 'th')).map(s => {
        const pz = poses[s.id], ri = ROLE_INFO[roleOf(s.position)];
        const tk = (plan.tasks[s.id] || []).filter(x => x.kind !== 'presence');
        const left = tk.filter(x => !doneBy(x, t) && x.t + x.dur * 60000 > t).length, late = tk.filter(x => !doneBy(x, t) && x.due != null && t > x.due + 60 * 60000).length;
        const stt = !pz ? ['off', 'ไม่อยู่ในผังตอนนี้'] : pz.state === 'work' ? ['work', actIcon(pz.task) + esc(actText(pz.task))] : pz.state === 'walk' ? ['walk', I('walk') + 'กำลังเดิน'] : pz.state === 'lift' ? ['walk', I('lift') + 'ลิฟต์/บันได'] : ['idle', I('coffee') + 'ว่าง'];
        return `<li data-staff="${s.id}" class="${v.follow === s.id ? 'on' : ''}"><span class="ri" style="background:${hex(roleColor(s.position).ring)}">${ri[0]}</span>
          <span class="nm"><b>${esc(nameOf(s))}</b><small class="st ${stt[0]}">${stt[1]}</small></span>
          <span class="ct">${late ? `<i class="late" title="งานเลยเวลา">${late}</i>` : ''}<i title="งานที่เหลือในกะ">${left}</i></span></li>`;
      }).join('');
      return `<div class="row"><h3>พนักงานในกะ (${plan.staff.length})</h3></div>
        <p class="small muted" style="margin:0 0 6px">${v.shift ? 'กะ' + esc(F().statusText('shiftType', v.shift.shift)) + ' ' + F().date(v.shift.date) + ' · ' : ''}คลิกชื่อเพื่อให้กล้องติดตาม</p>
        <ul class="f3d-crew">${rows}</ul>${hotRooms()}
        <p class="small muted" style="margin-top:10px">คลิกเตียงหรือพนักงานในผังเพื่อดูรายละเอียด · ลากเพื่อหมุน · ล้อเมาส์/สองนิ้วเพื่อซูม</p>`;
    }
    function hotRooms() {
      if (!st.load) return '';
      const all = floors.flatMap(f => Object.values(f.load)).filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 4);
      return `<h4 style="margin-top:12px">${I('flame')}ห้องที่งานหนักสุดตอนนี้</h4>` + (all.length ? `<ul class="f3d-hot">${all.map(x => {
        const bid = (x.room.beds[0] || {}).bed; return `<li><a href="javascript:void 0" ${bid ? `data-bed="${bid.id}"` : ''}>${esc(x.room.room.name)}</a><span>${x.n} งาน${x.od ? ` · <b class="late">${I('clock')}${x.od}</b>` : ''}${x.al ? ` · <b class="late">${I('warn')}${x.al}</b>` : ''}</span></li>`; }).join('')}</ul>` : '<div class="small muted">ไม่มีงานค้างใน 1 ชม. ข้างหน้า</div>');
    }
    panel.addEventListener('click', e => {
      const li = e.target.closest('.f3d-crew li[data-staff]'); if (!li) return;
      v.follow = li.dataset.staff; renderPanel(true);
    });

    /* ---- 3) แถบเวลา: ย้อน 30 นาที → ล่วงหน้า 2 ชม. (ยา · การดูแล · อาหาร) ---- */
    const tl = $('.f3d-tl'), tlBody = $('.f3d-tl .tl-body');
    const LANES = [['med', I('pill'), 'ยา'], ['care', I('stethoscope'), 'การดูแล'], ['meal', I('bowl'), 'อาหาร']];
    function updateTimeline(t) {
      if (!plan) return;
      const from = t - 30 * 60000, to = t + 120 * 60000, span = to - from, pct = x => ((x - from) / span * 100).toFixed(2) + '%';
      let ticks = '';
      for (let m = Math.ceil(from / 1800000) * 1800000; m <= to; m += 1800000) ticks += `<span class="tk" style="left:${pct(m)}">${hm(m)}</span>`;
      const lanes = LANES.map(([kind, ic, name]) => {
        const buckets = {};
        Object.values(plan.tasks).flat().forEach(x => {
          if (x.kind !== kind || x.t < from || x.t > to) return;
          if (!x.bedId || !allBeds[x.bedId] || !matches(x.bedId)) return;   // เฉพาะเตียงในชั้นที่แสดงและตรงตัวกรอง
          const k = Math.round(x.t / 300000);                  // รวมเป็นช่อง 5 นาที
          (buckets[k] = buckets[k] || []).push(x);
        });
        const dots = Object.keys(buckets).sort().map(k => {
          const xs = buckets[k], at = xs[0].t, n = xs.length;
          const done = xs.every(x => doneBy(x, t)), late = xs.some(x => !doneBy(x, t) && x.due != null && t > x.due + (kind === 'med' ? (S().settings().medGraceMin || 30) : 60) * 60000);
          const cls = late ? 'late' : done ? 'done' : at < t ? 'now' : '';
          const who = xs.slice(0, 6).map(x => { const p = x.patientId && S().get('patients', x.patientId); return (p ? nameOf(p) : '') + ' · ' + actText(x); }).join('\n') + (n > 6 ? `\n… อีก ${n - 6}` : '');
          return `<button class="dot ${cls}" style="left:${pct(at)}" data-bed="${esc(xs[0].bedId || '')}" title="${hm(at)} · ${esc(name)} ${n} ราย\n${esc(who)}">${n > 1 ? n : ic}</button>`;
        }).join('');
        return `<div class="lane"><span class="ln">${ic} ${name}</span><div class="trk">${dots}</div></div>`;
      }).join('');
      const html = `<div class="ticks">${ticks}<span class="nowl" style="left:${pct(t)}"><b>ตอนนี้</b></span></div>${lanes}`;
      if (tlBody.dataset.html === html) return;
      tlBody.innerHTML = html; tlBody.dataset.html = html;
    }
    tl.addEventListener('click', e => {
      const b = e.target.closest('.dot[data-bed]'); if (!b || !b.dataset.bed || !allBeds[b.dataset.bed]) return;
      select({ type: 'bed', id: b.dataset.bed }); fly(b.dataset.bed);
    });

    /* ---- 4) อุปกรณ์ในมือตามกิจกรรม (ถือไปตั้งแต่เดินไปทำงานนั้น) ---- */
    const propFor = task => !task ? '' : task.kind === 'med' ? 'cup' : task.kind === 'meal' ? 'tray' : task.roomId ? 'mop'
      : /ความดัน|สัญญาณชีพ|วัด/.test(task.activity || '') ? 'bp' : /เช็ดตัว|อาบน้ำ/.test(task.activity || '') ? 'towel' : '';
    function buildProps(a) {
      const sh = o => { o.castShadow = true; o.userData.staffId = a.staff.id; return o; };
      const bx = (m, sx, sy, sz, x, y, z) => { const o = sh(new T.Mesh(geo.plate, m)); o.scale.set(sx, sy, sz); o.position.set(x, y, z); return o; };
      const cy = (m, r, h, x, y, z) => { const o = sh(new T.Mesh(geo.cyl, m)); o.scale.set(r * 2, h, r * 2); o.position.set(x, y, z); return o; };
      const tray = new T.Group(); tray.position.set(0, 0.22, 0.34);
      tray.add(bx(mats.lightWood, 0.42, 0.03, 0.28, 0, 0, 0), cy(mats.white, 0.08, 0.06, -0.08, 0.045, 0), cy(mats.propFood, 0.065, 0.02, -0.08, 0.08, 0), cy(mats.white, 0.04, 0.08, 0.11, 0.055, 0.04));
      const cup = new T.Group(); cup.position.set(0, -0.53, 0.06);
      cup.add(cy(mats.white, 0.04, 0.08, 0, 0, 0), cy(mats.propPill, 0.022, 0.02, 0, 0.045, 0));
      const bp = new T.Group(); bp.position.set(0, -0.53, 0.07);
      bp.add(bx(mats.white, 0.13, 0.1, 0.05, 0, 0, 0), bx(mats.screen, 0.09, 0.05, 0.01, 0, 0.012, 0.028), bx(mats.propCuff, 0.05, 0.05, 0.12, 0.09, -0.03, 0));
      const towel = new T.Group(); towel.position.set(0, -0.55, 0.05);
      towel.add(bx(mats.propTowel, 0.16, 0.05, 0.12, 0, 0, 0));
      const mop = new T.Group(); mop.position.set(0, -0.5, 0.05); mop.rotation.x = 0.35;
      mop.add(cy(mats.base, 0.015, 1.3, 0, -0.1, 0), bx(mats.propTowel, 0.34, 0.06, 0.12, 0, -0.75, 0));
      a.upper.add(tray); a.arms[1].add(cup, bp, towel, mop);
      a.props = { tray, cup, bp, towel, mop }; a.propKey = null;
      Object.values(a.props).forEach(p => { p.visible = false; });
    }
    function setProp(a, key) {
      if (a.propKey === key) return;
      a.propKey = key;
      Object.keys(a.props).forEach(k => { a.props[k].visible = k === key; });
    }

    /* ================= รอบ 4: เสียงเตือนเบา ๆ ในโหมดจอแสดงผล (TV) ================= */
    // สังเคราะห์เสียงด้วย Web Audio (ไม่ต้องโหลดไฟล์) · ดังเฉพาะเมื่อมี "งานเลยเวลา/แจ้งเตือนใหม่" · เว้นอย่างน้อย 15 วินาที
    if (st.sound == null) st.sound = true;
    let actx = null, sndPrev = null, sndAt = 0, dingT = 0;
    v.soundLog = [];
    function audio() {
      if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) { try { actx = new AC(); } catch (e) { actx = null; } } }
      if (actx && actx.state === 'suspended') actx.resume().catch(() => { /* ต้องมีการคลิกก่อน */ });
      return actx;
    }
    function chime(kind) {
      if (!actx || actx.state !== 'running') return false;
      const notes = kind === 'alert' ? [880, 660, 880] : [660, 880];
      notes.forEach((fq, i) => {
        const o = actx.createOscillator(), gn = actx.createGain(), t0 = actx.currentTime + i * 0.22;
        o.type = 'sine'; o.frequency.value = fq;
        gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(0.07, t0 + 0.03); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
        o.connect(gn); gn.connect(actx.destination); o.start(t0); o.stop(t0 + 0.65);
      });
      return true;
    }
    const ding = $('.f3d-ding');
    function checkAlerts(t) {
      if (st.mode !== 'tv') { sndPrev = null; return; }
      const cur = new Map();
      Object.keys(flags).forEach(id => {
        const fl = flags[id]; if (!fl || !fl.patient) return;
        (fl.icons || []).forEach(i => { if (i[0] === 'vital' || i[0] === 'incident') cur.set(id + '|' + i[0], 'alert'); });
        (fl.overdue || []).forEach(x => cur.set(id + '|' + x.t + '|' + x.kind, x.kind === 'med' ? 'alert' : 'overdue'));
      });
      if (sndPrev === null) { sndPrev = cur; return; }          // เพิ่งเข้าโหมด TV: จำของเดิมไว้ ไม่ดังย้อนหลัง
      const fresh = [...cur.keys()].filter(k => !sndPrev.has(k)); sndPrev = cur;
      if (!fresh.length) return;
      const kind = fresh.some(k => cur.get(k) === 'alert') ? 'alert' : 'overdue', nowMs = Date.now();
      ding.innerHTML = `${I('bell')}${kind === 'alert' ? 'แจ้งเตือนใหม่' : 'งานเลยเวลาใหม่'} ${fresh.length} รายการ`;
      ding.className = 'f3d-ding on ' + kind; dingT = nowMs;
      setTimeout(() => { if (Date.now() - dingT >= 5900) ding.className = 'f3d-ding'; }, 6000);
      let played = false;
      if (st.sound && nowMs - sndAt > 15000) { played = chime(kind); sndAt = nowMs; }
      v.soundLog.push({ at: t, kind, n: fresh.length, played, muted: !st.sound });
    }
    const snd = $('.f3d-snd');
    const sndBtn = () => { snd.innerHTML = st.sound ? I('bell') + '<span class="tx"> เสียงเตือน: เปิด</span>' : I('bellOff') + '<span class="tx"> เสียงเตือน: ปิด</span>'; snd.classList.toggle('primary', !!st.sound); };
    snd.addEventListener('click', () => { st.sound = !st.sound; if (st.sound) { audio(); chime('overdue'); } sndBtn(); });
    v.resetAlerts = () => { sndPrev = new Map(); sndAt = 0; };   // สำหรับชุดทดสอบ: ถือว่าทุกรายการตอนนี้ "ใหม่"

    /* ================= รอบ 5: ไฟฉุกเฉิน · โหมด TV พาทัวร์ · คุณภาพสูง/ประหยัด ================= */
    /* ---- 1) ไฟฉุกเฉินบนเตียง: ลำแสงแดงพุ่งขึ้นฟ้า + วงคลื่นที่พื้น (เหตุฉุกเฉินที่ยังไม่ปิด) ---- */
    const beamTex = canvasTex(4, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    mats.beam = new T.MeshBasicMaterial({ color: 0xff2d2d, map: beamTex, transparent: true, opacity: 0.6, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, toneMapped: false });
    mats.beamRing = new T.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.8, depthWrite: false, side: T.DoubleSide, toneMapped: false });
    mats.beamCore = new T.MeshBasicMaterial({ color: 0xff6b6b, transparent: true, opacity: 0.9, toneMapped: false });
    geo.beam = new T.CylinderGeometry(0.5, 0.8, 16, 24, 1, true).translate(0, 8, 0);
    geo.beamRing = new T.RingGeometry(0.75, 0.95, 48).rotateX(-Math.PI / 2);
    const beacons = {};                               // bedId → { grp, ring, lb, at }
    const incidentBeds = () => Object.keys(flags).filter(id => (flags[id].icons || []).some(i => i[0] === 'incident'));
    const roomName = ab => { const r = ab.floor.L.rooms.find(x => x.room.id === ab.info.roomId); return r ? r.room.name : ''; };
    function updateBeacons() {
      const want = new Set(incidentBeds().filter(id => allBeds[id]));
      Object.keys(beacons).forEach(id => {
        const b = beacons[id], ab = allBeds[id];
        if (!want.has(id) || !ab || b.grp.parent !== ab.floor.group) { if (b.grp.parent) b.grp.parent.remove(b.grp); if (b.lb.element.parentNode) b.lb.element.remove(); b.f.extra = b.f.extra.filter(o => o !== b.lb); delete beacons[id]; }
      });
      want.forEach(id => {
        if (beacons[id]) return;
        const ab = allBeds[id], p = ab.info.pos, grp = new T.Group(); grp.position.set(p.x, 0, p.z);
        const beam = new T.Mesh(geo.beam, mats.beam); beam.renderOrder = 3; beam.userData.bedId = id; grp.add(beam);
        const core = new T.Mesh(geo.cyl, mats.beamCore); core.scale.set(0.1, 16, 0.1); core.position.y = 8; grp.add(core);
        const ring = new T.Mesh(geo.beamRing, mats.beamRing); ring.position.y = 0.03; ring.renderOrder = 3; grp.add(ring);
        const lb = label('beacon', `${I('siren')}เหตุฉุกเฉิน · ${esc(roomName(ab))}`); lb.position.y = 2.9; lb.element.dataset.bed = id; lb.userData.prio = 1200; grp.add(lb);
        ab.floor.group.add(grp); ab.floor.extra.push(lb);
        beacons[id] = { grp, ring, lb, f: ab.floor, at: performance.now() };
        if (st.mode === 'tv' && tour && v.beaconsSeen && !v.beaconsSeen.has(id)) tourJump({ type: 'bed', id, why: 'emg' });   // เหตุใหม่ระหว่างพาทัวร์ → ไปที่เตียงทันที
      });
      Object.keys(beacons).forEach(id => {
        const b = beacons[id], away = isAway(id), em = away && flags[id].patient ? C().f3dAwayEmergency(flags[id].patient.id) : null;
        b.away = away; b.grp.children.forEach(o => { if (o !== b.lb) o.visible = !away; });
        setLabel(b.lb, away ? `${I('hospital')}ส่งต่อ รพ. แล้ว · ${hm(Date.parse(em.vehicle.departedAt))}` : `${I('siren')}เหตุฉุกเฉิน · ${esc(roomName(allBeds[id]))}`);
        setCls(b.lb, away ? 'beacon gone' : 'beacon'); b.lb.userData.prio = away ? 700 : 1200;
      });
      v.beaconsSeen = new Set(Object.keys(beacons));
    }
    function animBeacons(now) {
      const ids = Object.keys(beacons); if (!ids.length) return;
      const fast = 0.5 + 0.5 * Math.sin(now / 170), k = (now % 1400) / 1400;
      mats.beam.opacity = 0.55 + 0.45 * fast; mats.beamCore.opacity = 0.5 + 0.5 * fast;
      mats.beamRing.opacity = 0.85 * (1 - k);
      ids.forEach(id => { const b = beacons[id]; b.ring.scale.setScalar(0.6 + k * 2.2); });
    }

    /* ---- 2) โหมด TV พาทัวร์อัตโนมัติ: ภาพรวม → เตียงที่ต้องดูก่อน → ทีละโซน (ไม่แสดงชื่อ) ---- */
    if (st.tour == null) st.tour = true;
    let tour = null;                                  // { stops, i, until, paused }
    const tourEl = $('.f3d-tour'), tourBtn = $('.f3d-tourbtn');
    const DWELL = { emg: 15000, amb: 12000, alert: 11000, late: 9000, zone: 8000, overview: 9000 };
    function tourStops() {
      const out = [], used = new Set();
      incidentBeds().filter(id => allBeds[id] && !isAway(id)).forEach(id => { out.push({ type: 'bed', id, why: 'emg' }); used.add(id); });
      Object.keys(vehicles).forEach(id => { if (vehicles[id].stage !== 'departed') out.push({ type: 'veh', id, why: 'amb' }); });
      out.push({ type: 'overview', why: 'overview' });
      const att = Object.keys(flags).filter(id => allBeds[id] && !used.has(id) && flags[id].patient && (flags[id].alert || (flags[id].overdue || []).length))
        .map(id => ({ id, al: flags[id].alert ? 1 : 0, od: (flags[id].overdue || []).length })).sort((a, b) => b.al - a.al || b.od - a.od).slice(0, 4);
      att.forEach(x => out.push({ type: 'bed', id: x.id, why: x.al ? 'alert' : 'late', od: x.od }));
      floors.forEach(f => { const rs = f.L.rooms; for (let i = 0; i < rs.length; i += 4) out.push({ type: 'zone', fid: f.fid, rooms: rs.slice(i, i + 4), why: 'zone' }); });
      return out;
    }
    function tourCaption(sp) {
      const n = `${tour.i + 1}/${tour.stops.length}`;
      if (sp.type === 'overview') return `${I('video')}พาทัวร์ ${n} · ภาพรวมทั้งศูนย์`;
      if (sp.type === 'zone') { const f = floors.find(x => x.fid === sp.fid), a = sp.rooms[0].room.name, b = sp.rooms[sp.rooms.length - 1].room.name; return `${I('video')}พาทัวร์ ${n} · ${esc(f ? f.L.floor.name : '')} · ${esc(a)}${a !== b ? '–' + esc(b.replace(/^ห้อง\s*/, '')) : ''}`; }
      if (sp.type === 'veh') { const vh = vehicles[sp.id]; return `${I('video')}พาทัวร์ ${n} · <b class="emg">${vh ? vh.lb.element.textContent : 'รถรับส่ง'}</b>`; }
      const ab = allBeds[sp.id], where = ab ? `${esc(ab.floor.L.floor.name)} · ${esc(roomName(ab))}` : '';
      const why = sp.why === 'emg' ? '<b class="emg">เหตุฉุกเฉิน</b>' : sp.why === 'alert' ? '<b class="al">แจ้งเตือน</b>' : `<b class="late">งานเลยเวลา ${sp.od || ''} รายการ</b>`;
      return `${I('video')}พาทัวร์ ${n} · ${why} · ${where}`;
    }
    function tourGo(sp, now) {
      if (sp.type === 'overview') { v.focus = null; preset('high', true); }
      else if (sp.type === 'bed') fly(sp.id);
      else if (sp.type === 'veh') {
        const vh = vehicles[sp.id]; if (!vh) return;
        const p = vh.grp.position; v.focus = null; v.follow = null;
        v.tween = { t0: now, ms: 1100, fromP: camera.position.clone(), fromT: controls.target.clone(), toP: new T.Vector3(p.x - 9, 9, p.z + 11), toT: new T.Vector3(p.x + 3, 0.5, p.z) };
      }
      else {
        v.focus = null;
        const f = floors.find(x => x.fid === sp.fid); if (!f) return;
        let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
        sp.rooms.forEach(r => r.beds.forEach(bi => { x0 = Math.min(x0, bi.pos.x); x1 = Math.max(x1, bi.pos.x); z0 = Math.min(z0, bi.pos.z); z1 = Math.max(z1, bi.pos.z); }));
        if (x0 > x1) { const b = f.L.bounds; x0 = x1 = b.cx; z0 = z1 = b.cz; }
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ext = Math.max(6, x1 - x0, z1 - z0), d = ext * 1.15 + 6;
        v.follow = null;
        v.tween = { t0: now, ms: 1100, fromP: camera.position.clone(), fromT: controls.target.clone(), toP: new T.Vector3(cx + d * 0.3, f.y + d * 0.82, cz + d * 0.55), toT: new T.Vector3(cx, f.y + 0.4, cz) };
      }
      tourEl.innerHTML = tourCaption(sp); tourEl.hidden = false; tourEl.className = 'f3d-tour' + (sp.why === 'emg' || sp.why === 'amb' ? ' emg' : '');
    }
    function tourNext(now) {
      if (!tour) return;
      tour.i++;
      if (tour.i >= tour.stops.length) { tour.stops = tourStops(); tour.i = 0; }   // ครบรอบ → สร้างรายการใหม่จากข้อมูลล่าสุด
      const sp = tour.stops[tour.i];
      tour.until = now + 1100 + (DWELL[sp.why] || 8000);
      tourGo(sp, now);
    }
    function tourJump(sp) {
      if (!tour) return;
      const now = performance.now();
      tour.stops.splice(tour.i + 1, 0, sp); tour.paused = 0; tourNext(now);
    }
    function tourReset() {
      tour = null; tourEl.hidden = true;
      if (st.mode === 'tv' && st.tour) { tour = { stops: tourStops(), i: -1, until: 0, paused: 0 }; v.beaconsSeen = new Set(Object.keys(beacons)); }
      tourBtnText();
    }
    function tourPause() {
      if (!tour) return;
      tour.paused = performance.now() + 30000;
      tourEl.innerHTML = I('pause') + 'พักทัวร์ชั่วคราว — กลับมาพาชมต่อใน 30 วินาที'; tourEl.hidden = false; tourEl.className = 'f3d-tour';
    }
    function tourTick(now) {
      controls.autoRotate = st.mode === 'tv' && !v.tween && !(tour && tour.paused > now);
      controls.autoRotateSpeed = tour ? 0.25 : 0.6;
      if (!tour || st.mode !== 'tv') return;
      if (tour.paused > now) return;
      if (tour.paused) { tour.paused = 0; tour.until = 0; }
      if (now >= tour.until && !v.tween) tourNext(now);
    }
    const tourBtnText = () => { tourBtn.innerHTML = st.tour ? I('video') + '<span class="tx"> พาทัวร์: เปิด</span>' : I('video') + '<span class="tx"> พาทัวร์: ปิด</span>'; tourBtn.classList.toggle('primary', !!st.tour); };
    tourBtn.addEventListener('click', () => { st.tour = !st.tour; v.focus = null; tourReset(); if (!st.tour) preset('high', true); });

    /* ---- 3) คุณภาพการแสดงผล: สูง / ประหยัด / อัตโนมัติ (สลับเป็นประหยัดเองเมื่อภาพกระตุก) ---- */
    const weak = (window.innerWidth || 1280) < 768 || (navigator.hardwareConcurrency || 8) <= 4;
    let qAuto = weak ? 'eco' : 'high', qEff = 'high', drawAt = 0, frameN = 0, fpsN = 0, fpsT = 0, fpsPrev = 0, slowWin = 0;
    v.fps = null;
    const qSel = $('.f-qual');
    const qPref = () => ['auto', 'high', 'eco'].includes(S().settings().f3dQuality) ? S().settings().f3dQuality : 'auto';
    function applyQuality() {
      const q = qPref(); qEff = q === 'auto' ? qAuto : q;
      renderer.setPixelRatio(qEff === 'eco' ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      sun.castShadow = qEff !== 'eco';
      qSel.value = q; fpsN = 0; fpsT = 0; slowWin = 0; fit();
    }
    function measureFps(now) {
      const d = now - fpsPrev; fpsPrev = now;
      if (d <= 0 || d > 250) return;                   // เพิ่งสลับแท็บ/หน้าต่างถูกพัก — ไม่นับ
      fpsN++; fpsT += d;
      if (fpsT >= 3000) { feedFps(Math.round(fpsN * 1000 / fpsT)); fpsN = 0; fpsT = 0; }
    }
    function feedFps(fps) {
      v.fps = fps;
      if (qPref() !== 'auto' || qAuto !== 'high') return;
      slowWin = fps < 30 ? slowWin + 1 : 0;
      if (slowWin >= 2) { qAuto = 'eco'; applyQuality(); U().toast('ภาพกระตุก — สลับเป็นคุณภาพประหยัดอัตโนมัติ (เปลี่ยนได้ที่ ตัวเลือก › คุณภาพ)', 'warn'); }
    }
    qSel.addEventListener('change', () => { if (qSel.value === 'auto') qAuto = weak ? 'eco' : 'high'; S().saveSettings({ f3dQuality: qSel.value }, { audit: false }); applyQuality(); });
    applyQuality();

    $('.f3d-hud .emg').addEventListener('click', () => {      // คลิกแถบเหตุฉุกเฉิน = ไปที่เตียงถัดไปที่มีไฟฉุกเฉิน
      const ids = Object.keys(beacons); if (!ids.length) return;
      v.emgI = ((v.emgI || 0) + 1) % ids.length; const id = ids[v.emgI];
      if (st.mode === 'tv') tourPause(); else select({ type: 'bed', id });
      fly(id);
    });
    function hudExtra() {
      const em = S().all('emergencies').filter(e => e.branchId === br.id && e.status !== 'closed' && e.place !== 'homecare'), here = Object.keys(beacons).length;
      const el = $('.f3d-hud .emg'); el.hidden = !em.length;
      if (em.length) { const html = `<b>${I('siren')}เหตุฉุกเฉินยังไม่ปิด ${em.length} ราย</b>${em.length > here ? ` <span>(ในผังนี้ ${here})</span>` : ''}${here ? ' <u>ดูที่เตียง ›</u>' : ''}`; if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; } }
      el.classList.toggle('go', !!here);
      const q = qPref();
      const qt = $('.f3d-hud .q').textContent = `คุณภาพภาพ: ${qEff === 'eco' ? 'ประหยัด' : 'สูง'}${q === 'auto' ? ' (อัตโนมัติ)' : ''}${v.fps ? ' · ' + v.fps + ' ภาพ/วินาที' : ''}`;
      $('.o-stat').textContent = `${qt} · ${$('.f3d-hud .upd').textContent}`;
    }

    /* ================= รอบ 6: รถพยาบาล/รถกู้ภัยมารับผู้ป่วย (ขยับตามสถานะที่บันทึกในเมนูเหตุฉุกเฉิน) ================= */
    // ไม่มี GPS ของรถ: ระหว่างรอ รถวิ่งเข้ามาจอดรอใกล้ทางเข้า · เข้าจอดเมื่อกด "รถถึงศูนย์" · ออกเมื่อกด "รับผู้ป่วยออก"
    mats.road = M(0x6b7280, { roughness: 0.95 }); mats.bay = M(0xe7e5e4, { roughness: 0.9 }); mats.bayLine = M(0xdc2626, { roughness: 0.6 });
    mats.glass = M(0x1e293b, { roughness: 0.25, metalness: 0.3 });
    mats.siren = new T.MeshBasicMaterial({ color: 0xff2d2d, toneMapped: false }); mats.siren2 = new T.MeshBasicMaterial({ color: 0x3b82f6, toneMapped: false });
    const VEH = {                                   // ประเภทการเดินทาง → สีรถ / ชุดเจ้าหน้าที่
      'รถพยาบาลของโรงพยาบาล': { name: 'รถพยาบาล', body: 0xf8fafc, stripe: 0xdc2626, crew: 0x0f766e, icon: 'ambulance' },
      'สายด่วน 1669': { name: 'รถกู้ภัย 1669', body: 0xf97316, stripe: 0xffffff, crew: 0xea580c, icon: 'ambulance' },
      'รถของศูนย์': { name: 'รถของศูนย์', body: P.cap, stripe: 0xffffff, crew: P.cap, icon: 'truck' },
      'รถญาติ': { name: 'รถญาติ', body: 0x60a5fa, stripe: 0x60a5fa, crew: 0, icon: 'car', family: true }
    };
    const vehInfo = type => VEH[type] || { name: type || 'รถรับส่ง', body: 0xf1f5f9, stripe: 0x64748b, crew: 0x475569, icon: 'truck' };
    const ROAD_IN = 25000, PARK = 7000, LEAVE = 18000, DOORS = 1500;
    const vehicles = {};                            // emergencyId → {...}
    const awayBeds = () => Object.keys(flags).filter(id => (flags[id].icons || []).some(i => i[0] === 'away'));
    function isAway(bedId) { const fl = flags[bedId]; return !!(fl && (fl.icons || []).some(i => i[0] === 'away')); }
    function u0(f, bedId) { return f.patients[bedId] ? f.patients[bedId].userData : {}; }
    const vMesh = (par, m, sx, sy, sz, x, y, z) => { const o = new T.Mesh(geo.unit, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.castShadow = true; par.add(o); return o; };
    function vehicleModel(info) {
      const grp = new T.Group(), body = roleMat('vb' + info.body, info.body, { roughness: 0.5 }), stripe = roleMat('vs' + info.stripe, info.stripe, { roughness: 0.5 });
      let lights = [];
      if (info.family) {                            // รถเก๋งญาติ: ไม่มีไซเรน
        vMesh(grp, body, 1.8, 0.7, 4.1, 0, 0.7, 0); vMesh(grp, body, 1.6, 0.62, 2.1, 0, 1.36, -0.2);
        vMesh(grp, mats.glass, 1.62, 0.46, 2.0, 0, 1.38, -0.2);
      } else {
        vMesh(grp, body, 2.0, 1.95, 3.5, 0, 1.3, -0.55); vMesh(grp, body, 2.0, 1.4, 1.35, 0, 1.0, 1.85);
        vMesh(grp, mats.glass, 1.9, 0.62, 0.06, 0, 1.38, 2.53); [-1.01, 1.01].forEach(x => vMesh(grp, mats.glass, 0.04, 0.55, 0.9, x, 1.4, 1.85));
        vMesh(grp, stripe, 2.03, 0.26, 3.52, 0, 1.15, -0.55); vMesh(grp, stripe, 2.03, 0.2, 1.37, 0, 0.75, 1.85);
        if (info.icon === 'ambulance') { const red = roleMat('vcross', 0xdc2626); [[0.7, 0.18], [0.18, 0.7]].forEach(([w, h]) => vMesh(grp, red, w, h, 0.03, 0, 1.75, -2.31)); vMesh(grp, red, 0.03, 0.18, 0.7, 1.015, 1.75, -0.6); vMesh(grp, red, 0.03, 0.7, 0.18, 1.015, 1.75, -0.6); }
        lights = [vMesh(grp, mats.siren, 0.55, 0.18, 0.32, -0.32, 2.36, 0.8), vMesh(grp, mats.siren2, 0.55, 0.18, 0.32, 0.32, 2.36, 0.8)];
        vMesh(grp, mats.dark, 0.03, 1.5, 0.03, 0, 1.25, -2.31);                     // แนวประตูท้าย
      }
      [[-0.92, 1.35], [0.92, 1.35], [-0.92, -1.35], [0.92, -1.35]].forEach(([x, z]) => { const w = new T.Mesh(geo.cyl, mats.dark); w.rotation.z = Math.PI / 2; w.scale.set(0.7, 0.28, 0.7); w.position.set(x, 0.35, z); w.castShadow = true; grp.add(w); });
      const blob = new T.Mesh(geo.flat, mats.blob); blob.scale.set(3.2, 1, 5.4); blob.position.y = 0.012; grp.add(blob);
      return { grp, lights };
    }
    function crewModel(color) {
      const grp = new T.Group(), m = roleMat('crew' + color, color), stripe = roleMat('crewS', 0xfef08a, { emissive: 0xfef08a, emissiveIntensity: 0.3 });
      const legs = [-0.1, 0.1].map(x => { const pv = new T.Group(); pv.position.set(x, 0.85, 0); const l = new T.Mesh(geo.leg, roleMat('crewP', 0x1f2937)); l.position.y = -0.4; l.castShadow = true; pv.add(l); grp.add(pv); return pv; });
      const torso = new T.Mesh(geo.torso, m); torso.position.y = 1.17; torso.scale.set(1, 1, 0.72); torso.castShadow = true; grp.add(torso);
      vMesh(grp, stripe, 0.42, 0.05, 0.3, 0, 1.2, 0);
      const head = new T.Mesh(geo.sHead, mats.skin); head.position.y = 1.63; head.castShadow = true; grp.add(head);
      const cap = new T.Mesh(geo.cap, m); cap.position.y = 1.65; cap.rotation.x = -0.25; grp.add(cap);
      const blob = new T.Mesh(geo.flat, mats.blob); blob.scale.set(0.7, 1, 0.7); blob.position.y = 0.013; grp.add(blob);
      return { grp, legs };
    }
    function stretcherModel() {
      const grp = new T.Group();
      vMesh(grp, mats.dark, 0.62, 0.06, 1.95, 0, 0.78, 0); vMesh(grp, mats.white, 0.58, 0.1, 1.85, 0, 0.86, 0);
      [[-0.26, 0.85], [0.26, 0.85], [-0.26, -0.85], [0.26, -0.85]].forEach(([x, z]) => vMesh(grp, mats.dark, 0.04, 0.7, 0.04, x, 0.4, z));
      const pt = new T.Group(); pt.position.y = 0.92; grp.add(pt);                    // ผู้ป่วยบนเปล (แสดงตอนรับออก)
      vMesh(pt, roleMat('blk', 0x93c5fd), 0.5, 0.14, 1.3, 0, 0.07, -0.18);
      const hd = new T.Mesh(geo.sHead, mats.skin); hd.position.set(0, 0.12, 0.66); pt.add(hd);
      return { grp, patient: pt };
    }
    /* เส้นทางเจ้าหน้าที่: ท้ายรถ → ทางเดินเข้าอาคาร → จุดพัก → (ลิฟต์) → ข้างเตียง */
    function crewLegs(bedId) {
      const f0 = floors[0], L0 = f0 && f0.L, site = L0 && L0.site; if (!site) return null;
      const start = [{ x: site.bx, z: -3.3 }, { x: site.bx + 2.6, z: 0 }, site.entrance, L0.station];
      const ab = allBeds[bedId];
      if (!ab) return [{ fid: f0.fid, pts: start, end: 'vanish' }];
      const route = C().f3dRoute(ab.floor.L, { kind: 'station' }, { kind: 'bed', bedId, spot: 'right' });
      if (ab.floor === f0) return [{ fid: f0.fid, pts: start.concat(route.slice(1)) }];
      return [{ fid: f0.fid, pts: start }, { lift: true }, { fid: ab.floor.fid, pts: route }];
    }
    const legMs = l => l.lift ? G.LIFT_SEC * 1000 : C().f3dPathLen(l.pts) / (G.WALK * 0.85) * 1000;   // เข็นเปล: ช้ากว่าเดินปกติเล็กน้อย
    function along(pts, s) {                       // จุด + ทิศ ที่ระยะ s บนเส้นทาง
      s = Math.max(0, s);
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], d = Math.hypot(b.x - a.x, b.z - a.z);
        if (s <= d || i === pts.length - 1) { const k = d ? Math.min(1, s / d) : 0; return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, h: Math.atan2(b.x - a.x, b.z - a.z) }; }
        s -= d;
      }
      return { x: pts[0].x, z: pts[0].z, h: 0 };
    }
    function polyAt(pts, k) { const len = C().f3dPathLen(pts); return along(pts, len * Math.max(0, Math.min(1, k))); }
    function updateVehicles(t) {
      const want = {};
      if (floors[0] && floors[0].L.site) S().all('emergencies').forEach(em => {
        if (em.branchId !== br.id || em.place === 'homecare' || !em.vehicle) return;
        const vh = em.vehicle, stage = E.svc.vehicleStage(em);
        if (stage === 'none') return;
        if (em.status === 'closed' && stage !== 'departed') return;
        const p = em.patientId && S().get('patients', em.patientId);
        if (stage === 'departed') {
          const info = vehInfo(vh.type), d = Date.parse(vh.departedAt);
          const legs = p && p.bedId ? crewLegs(p.bedId) : null, back = info.family || !legs ? 0 : legs.reduce((s2, l) => s2 + legMs(l), 0);
          if (t > d + back + (info.family ? 20000 : DOORS * 2) + LEAVE) return;       // ออกไปแล้ว
          if (t < d - 1000) return;
        }
        want[em.id] = { em, p, stage };
      });
      Object.keys(vehicles).forEach(id => { if (!want[id] || vehicles[id].stage !== want[id].stage || vehicles[id].type !== (want[id].em.vehicle.type || '')) dropVehicle(id); });
      Object.keys(want).forEach(id => {
        const w = want[id], vh = w.em.vehicle;
        if (!vehicles[id]) {
          const info = vehInfo(vh.type), mdl = vehicleModel(info), lb = label('veh'); lb.position.y = 3.3; lb.userData.prio = 1100; mdl.grp.add(lb);
          const crew = info.family ? [] : [crewModel(info.crew), crewModel(info.crew)], str = info.family ? null : stretcherModel();
          crew.forEach(c => { c.grp.visible = false; scene.add(c.grp); }); if (str) { str.grp.visible = false; scene.add(str.grp); }
          scene.add(mdl.grp);
          vehicles[id] = { id, em: w.em, stage: w.stage, type: vh.type || '', info, grp: mdl.grp, lights: mdl.lights, lb, crew, str,
            legs: w.p && w.p.bedId ? crewLegs(w.p.bedId) : null, t: { c: Date.parse(vh.calledAt), a: Date.parse(vh.arrivedAt), d: Date.parse(vh.departedAt) } };
          if (st.mode === 'tv' && tour && w.stage !== 'departed' && v.vehSeen && !v.vehSeen.has(id)) tourJump({ type: 'veh', id, why: 'amb' });
        }
        const x = vehicles[id]; x.em = w.em; x.t = { c: Date.parse(vh.calledAt), a: Date.parse(vh.arrivedAt), d: Date.parse(vh.departedAt) };
        const mins = ms => Math.max(0, Math.round(ms / 60000));
        const html = w.stage === 'called' ? `${I(x.info.icon)}${esc(x.info.name)} กำลังมา · เรียกเมื่อ ${mins(t - x.t.c)} นาทีที่แล้ว`
          : w.stage === 'arrived' ? `${I(x.info.icon)}${esc(x.info.name)} ถึงแล้ว ${hm(x.t.a)} · ใช้เวลา ${mins(x.t.a - x.t.c)} นาที`
            : `${I(x.info.icon)}${esc(x.info.name)} · กำลังไป ${esc((S().get('hospitals', w.em.hospitalId) || {}).name || 'โรงพยาบาล')}`;
        setLabel(x.lb, html); setCls(x.lb, 'veh ' + w.stage);
      });
      v.vehSeen = new Set(Object.keys(vehicles));
    }
    function dropVehicle(id) {
      const x = vehicles[id]; if (!x) return;
      [x.grp].concat(x.crew.map(c => c.grp), x.str ? [x.str.grp] : []).forEach(o => scene.remove(o));
      if (x.lb.element.parentNode) x.lb.element.remove();
      delete vehicles[id];
    }
    v.clearVehicles = () => Object.keys(vehicles).forEach(dropVehicle);
    function animVehicles(t, now, dt) {
      const ids = Object.keys(vehicles); if (!ids.length) return;
      const f0 = floors[0], site = f0 && f0.L.site; if (!site) return;
      const far = f0.L.bounds.minZ - 70, wait = { x: site.lane, z: -16 }, bay = { x: site.bx, z: 0 };
      const flash = Math.floor(now / 260) % 2 === 0;
      ids.forEach(id => {
        const x = vehicles[id], T0 = x.t; let pos, moving = false;
        const crewMs = x.legs ? x.legs.reduce((s2, l) => s2 + legMs(l), 0) : 0;
        if (x.stage === 'called') { const k = Math.min(1, (t - T0.c) / ROAD_IN); pos = polyAt([{ x: site.lane, z: far }, wait], k); moving = k < 1; }
        else if (x.stage === 'arrived') { const k = Math.min(1, (t - T0.a) / PARK); pos = polyAt([wait, { x: site.lane, z: -7 }, { x: site.bx, z: -3.5 }, bay], k); moving = k < 1; if (!moving) pos.h = 0; }
        else {
          const out0 = T0.d + (x.info.family ? 20000 : crewMs + DOORS * 2);
          const k = Math.max(0, Math.min(1, (t - out0) / LEAVE));
          pos = k > 0 ? polyAt([bay, { x: site.bx, z: 4 }, { x: site.lane, z: 10 }, { x: site.lane, z: f0.L.bounds.maxZ + 70 }], k) : { x: bay.x, z: bay.z, h: 0 };
          moving = k > 0;
        }
        x.grp.position.set(pos.x, 0, pos.z); x.grp.rotation.y = pos.h;
        x.lights.forEach((l, i) => { l.material = (flash ? i === 0 : i === 1) ? mats.siren : mats.siren2; });
        x.moving = moving;
        // เจ้าหน้าที่ 2 คน + เปล
        if (!x.crew.length) return;
        let walk = null, standAtBed = false, carrying = false;
        if (x.legs && x.stage === 'arrived') { const s0 = T0.a + PARK + DOORS; if (t >= s0) { walk = { legs: x.legs, ms: t - s0 }; if (t - s0 >= crewMs) standAtBed = true; } }
        if (x.legs && x.stage === 'departed') { const back = x.legs.slice().reverse().map(l => l.lift ? l : { fid: l.fid, pts: l.pts.slice().reverse(), end: l.end }); if (t - T0.d < crewMs) { walk = { legs: back, ms: Math.max(0, t - T0.d) }; carrying = true; } }
        let shown = false, pA = null, pB = null, fy = 0, hd = 0;
        if (walk) {
          let rest = Math.min(walk.ms, crewMs - 1);
          for (const l of walk.legs) {
            const ms = legMs(l);
            if (rest > ms) { rest -= ms; continue; }
            if (l.lift || l.end === 'vanish' && rest >= ms - 50) break;
            const fl = floors.find(q => q.fid === l.fid); if (!fl) break;
            const sp = rest / 1000 * G.WALK * 0.85, len = C().f3dPathLen(l.pts);
            pA = along(l.pts, Math.min(len, sp + 0.95)); pB = along(l.pts, Math.max(0, sp - 0.95)); fy = fl.y; shown = true;
            hd = Math.atan2(pA.x - pB.x, pA.z - pB.z) || pA.h;
            break;
          }
        }
        x.crew.forEach(c => { c.grp.visible = shown; }); x.str.grp.visible = shown; x.str.patient.visible = carrying;
        x.crewShown = shown; x.carrying = carrying && shown; x.atBed = standAtBed && shown;
        if (!shown) return;
        x.str.grp.position.set((pA.x + pB.x) / 2, fy, (pA.z + pB.z) / 2); x.str.grp.rotation.y = hd;
        [pA, pB].forEach((q, i) => {
          const c = x.crew[i]; c.grp.position.set(q.x, fy, q.z); c.grp.rotation.y = hd + (i === 0 ? Math.PI : 0);
          const sw = standAtBed ? 0 : Math.sin(now / 140 + i * Math.PI) * 0.55; c.legs[0].rotation.x = sw; c.legs[1].rotation.x = -sw;
        });
      });
    }

    /* ---- เริ่ม ---- */
    buildFloors();
    setMode(st.mode === 'tv' ? 'live' : st.mode);
    fit();
    preset('high');
    renderPanel(true);
    raf = requestAnimationFrame(frame);

    v.attached = () => { fit(); v.flagsAt = 0; v.planAt = 0; renderPanel(true); };
    v.dispose = () => {
      if (v.disposed) return;
      v.disposed = true;
      cancelAnimationFrame(raf);
      S().off(onData);
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('hashchange', onHash);
      if (ro) ro.disconnect(); else window.removeEventListener('resize', fit);
      ldom.removeEventListener('pointerdown', onDown); ldom.removeEventListener('pointerup', onUp);
      mini.removeEventListener('click', onMini);
      ldom.removeEventListener('pointermove', onMove); ldom.removeEventListener('pointerleave', onLeave);
      clearFloors();
      Object.keys(avatars).forEach(dropAvatar);
      controls.dispose();
      Object.values(geo).forEach(g => g.dispose()); Object.values(mats).forEach(m => m.dispose()); Object.values(staffMats).forEach(m => m.dispose()); Object.values(varMats).forEach(m => m.dispose());
      if (actx) actx.close().catch(() => { /* ignore */ });
      routeMesh.geometry.dispose(); texs.forEach(x => x.dispose()); Object.values(ringMats).forEach(m => m.dispose());
      renderer.dispose(); if (renderer.forceContextLoss) renderer.forceContextLoss();
      if (viewer === v) viewer = null;
    };
    // สำหรับชุดทดสอบ (อ่านอย่างเดียว)
    v.debug = () => ({ plan, flags, poses, caring, avatars: Object.keys(avatars).length, floors: floors.map(f => ({ fid: f.fid, beds: f.beds.length, patients: Object.keys(f.patients).length, labels: Object.keys(f.bedLabels).length })), mode: st.mode, t: nowT(), sel: v.sel, follow: v.follow, scene, camera, controls });
    v.bedColor = bedId => { const ab = allBeds[bedId]; if (!ab) return null; const c = new T.Color(); ab.floor.mattress.getColorAt(ab.idx, c); return c.getHex(); };
    v.bedLabel = bedId => { const ab = allBeds[bedId]; const lb = ab && ab.floor.bedLabels[bedId]; return lb && lb.element.style.display !== 'none' ? lb.element.textContent : ''; };
    v.staffLabel = id => { const a = avatars[id]; return a && a.label.element.style.display !== 'none' ? a.label.element.textContent : ''; };
    v.bedIds = () => Object.keys(allBeds);
    v.layoutOf = bedId => allBeds[bedId] ? allBeds[bedId].floor.L : null;
    v.step = () => step(performance.now(), true);   // ใช้โดยชุดทดสอบเมื่อแท็บถูกซ่อน (requestAnimationFrame หยุด)
    v.cutAmount = () => cut.uCutAmt.value; v.floorYs = () => floors.map(f => f.y); v.focusFloor = focusFloor; v.avatarGroup = id => avatars[id] && avatars[id].grp;
    v.beacons = () => Object.keys(beacons).map(id => ({ id, visible: beacons[id].grp.visible, label: beacons[id].lb.element.textContent }));
    v.tourState = () => tour ? { stops: tour.stops.map(x => x.type + ':' + (x.id || x.fid || '') + ':' + x.why), i: tour.i, caption: tourEl.hidden ? '' : tourEl.textContent, paused: tour.paused > performance.now() } : null;
    v.tourNext = () => tourNext(performance.now()); v.tourPause = tourPause;
    v.quality = () => ({ pref: qPref(), eff: qEff, auto: qAuto, fps: v.fps, shadow: sun.castShadow, ratio: renderer.getPixelRatio() });
    v.camera = () => ({ camera, controls });
    v.vehicles = () => Object.values(vehicles).map(x => ({ id: x.id, stage: x.stage, kind: x.info.family ? 'family' : 'ambulance', pos: { x: x.grp.position.x, z: x.grp.position.z }, label: x.lb.element.textContent, crew: !!x.crewShown, carrying: !!x.carrying, atBed: !!x.atBed, moving: !!x.moving, legs: x.legs, crewPos: x.crew.map(c => ({ x: c.grp.position.x, z: c.grp.position.z })) }));
    v.site = () => floors[0] && floors[0].L.site; v.patientShown = bedId => { const ab = allBeds[bedId]; return !!(ab && ab.floor.patients[bedId] && ab.floor.patients[bedId].visible); };
    v.awayBeds = awayBeds;
    v.feedFps = feedFps; v.resetAutoQuality = () => { qAuto = 'high'; slowWin = 0; applyQuality(); };
    v.palette = () => P; v.select = select; v.preset = preset; v.setMode = setMode; v.fly = fly;
    return v;
  }

  E.facility3d = { viewer: () => viewer, state: st };
  E.app.register({ key: 'facility3d', phase: 7, render });
})(window.ECEMS);
