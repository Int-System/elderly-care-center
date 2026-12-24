/* ECEMS — calc5.js (Phase 7): เครื่องคำนวณของผังศูนย์ 3D
 * - ผังชั้น (ห้อง เตียง ผนัง ประตู จุดพัก) จากข้อมูล rooms/beds/floors (กำหนดเองหรือจัดอัตโนมัติ)
 * - เส้นทางเดินผ่านจุดผ่าน (waypoints): จุดพัก → ทางเดิน → หน้าประตู → ในห้อง → ข้างเตียง (ไม่ทะลุผนัง/เตียง)
 * - ตารางเยี่ยมเตียงของพนักงานแต่ละคนในกะ (การมอบหมาย + ยา + แผนการดูแล + มื้ออาหาร + รอบตรวจ/พลิกตัว)
 *   ปรับตามข้อมูลจริง (บันทึกการดูแล/ให้ยา, การยืนยัน "อยู่ที่เตียงนี้") แล้วคำนวณตำแหน่ง ณ เวลาใด ๆ
 * ไม่มีโค้ด three.js ในไฟล์นี้ — ผัง 3D (modules/facility3d.js) อ่านผลจากที่นี่เท่านั้น
 */
(function (E) {
  'use strict';
  const C = E.calc, S = () => E.store, F = () => E.fmt;
  const MIN = 60000;

  /* ---------- ค่าคงที่ของผัง (เมตร) ---------- */
  const G = C.F3D = { BED_W: 0.95, BED_L: 2.05, PITCH: 1.9, ROOM_D: 4.4, COR: 2.6, WALL_H: 1.25, STATION_W: 3.2, WALK: 1.2, LIFT_SEC: 45, FLOOR_GAP: 5 };

  /* ---------- cache ที่ล้างเมื่อข้อมูลที่เกี่ยวข้องเปลี่ยน ---------- */
  let layoutCache = {}, planCache = {};
  const LAYOUT_COLS = ['rooms', 'beds', 'floors', 'buildings', 'branches', '*'];
  const PLAN_COLS = LAYOUT_COLS.concat(['patients', 'care_assignments', 'shifts', 'medications', 'med_admins', 'care_plans', 'care_records', 'staff', 'staff_presence', 'homecare_visits', 'settings', 'vitals', 'emergencies']);
  S().on(c => {
    if (LAYOUT_COLS.includes(c)) layoutCache = {};
    if (PLAN_COLS.includes(c)) planCache = {};
  });

  /* ---------- ผังชั้น ---------- */
  /* แปลงพิกัดในห้อง (u = ตามผนังด้านประตู, v = ลึกเข้าห้อง) เป็นพิกัดโลก (x, z) */
  function frame(x0, z0, w, d, side) {
    switch (side) {
      case 'S': return { L: w, D: d, at: (u, v) => ({ x: x0 + u, z: z0 + d - v }), yaw: Math.PI };
      case 'E': return { L: d, D: w, at: (u, v) => ({ x: x0 + w - v, z: z0 + u }), yaw: -Math.PI / 2 };
      case 'W': return { L: d, D: w, at: (u, v) => ({ x: x0 + v, z: z0 + u }), yaw: Math.PI / 2 };
      default: return { L: w, D: d, at: (u, v) => ({ x: x0 + u, z: z0 + v }), yaw: 0 }; // 'N' ประตูอยู่ผนังด้าน z ต่ำ
    }
  }
  const num = v => (v === '' || v == null || isNaN(Number(v))) ? null : Number(v);

  C.f3dFloors = buildingId => S().find('floors', f => f.buildingId === buildingId && f.isActive !== false).sort((a, b) => a.level - b.level);
  C.f3dBuildings = branchId => S().find('buildings', b => b.branchId === branchId && b.isActive !== false).sort((a, b) => String(a.code || a.name).localeCompare(String(b.code || b.name), 'th', { numeric: true }));

  C.f3dLayout = floorId => {
    if (layoutCache[floorId]) return layoutCache[floorId];
    const fl = S().get('floors', floorId);
    if (!fl) return null;
    const rooms = S().find('rooms', r => r.floorId === floorId && r.isActive !== false)
      .sort((a, b) => String(a.name).localeCompare(String(b.name), 'th', { numeric: true }));
    const out = { floorId, floor: fl, rooms: [], beds: {}, walls: [], manual: false };
    const cursor = { N: G.STATION_W + 0.4, S: G.STATION_W + 0.4 };
    let autoI = 0;
    rooms.forEach(rm => {
      const beds = S().find('beds', b => b.roomId === rm.id && b.isActive !== false)
        .sort((a, b) => String(a.bedNo).localeCompare(String(b.bedNo), 'th', { numeric: true }));
      const n = Math.max(1, beds.length);
      let x0, z0, w, d, side, corridor;
      if (num(rm.layoutX) != null && num(rm.layoutY) != null) {           // ตำแหน่งที่ผู้ใช้กำหนดใน M06
        out.manual = true;
        side = ['N', 'S', 'E', 'W'].includes(rm.doorSide) ? rm.doorSide : 'N';
        const along = Math.max(3.2, n * G.PITCH + 0.6);
        w = num(rm.width) || (side === 'E' || side === 'W' ? G.ROOM_D : along);
        d = num(rm.depth) || (side === 'E' || side === 'W' ? along : G.ROOM_D);
        x0 = num(rm.layoutX); z0 = num(rm.layoutY); corridor = 'manual';
      } else {                                                         // จัดอัตโนมัติ: ห้องเรียงสองฝั่งทางเดิน
        const north = autoI++ % 2 === 0;
        w = Math.max(3.2, n * G.PITCH + 0.6); d = G.ROOM_D;
        side = north ? 'N' : 'S';
        x0 = cursor[side]; cursor[side] += w + 0.25;
        z0 = north ? G.COR / 2 : -G.COR / 2 - d; corridor = 'auto';
      }
      const fr = frame(x0, z0, w, d, side);
      const pitch = Math.min(G.PITCH, (fr.L - 0.3) / n);
      const u0 = (fr.L - pitch * n) / 2 + pitch / 2;
      const vBed = fr.D - 0.12 - G.BED_L / 2, vFoot = fr.D - 0.12 - G.BED_L - 0.4, vAisle = Math.min(0.95, vFoot - 0.2);
      const doorU = fr.L / 2;
      const room = {
        room: rm, x0, z0, w, d, side, yaw: fr.yaw, center: fr.at(fr.L / 2, fr.D / 2),
        doorIn: fr.at(doorU, 0.55), doorOut: fr.at(doorU, corridor === 'auto' ? -G.COR / 2 : -0.8), door: fr.at(doorU, 0),
        aisleCenter: fr.at(doorU, vAisle), corridor, beds: []
      };
      room.aisle = u => fr.at(u, vAisle);
      room.at = fr.at; room.L = fr.L; room.D = fr.D;   // ใช้วางเฟอร์นิเจอร์ในผัง 3D (เช่น รถเข็น/เก้าอี้มุมห้อง)
      beds.forEach((b, i) => {
        const u = u0 + i * pitch, half = Math.min(0.85, pitch / 2 - 0.05);
        const info = {
          bed: b, roomId: rm.id, floorId, u, pos: fr.at(u, vBed), yaw: fr.yaw,
          spots: { left: fr.at(u - half, vBed + 0.1), right: fr.at(u + half, vBed + 0.1), foot: fr.at(u, vFoot) },
          aisle: { left: fr.at(u - half, vAisle), right: fr.at(u + half, vAisle), foot: fr.at(u, vAisle) }
        };
        room.beds.push(info); out.beds[b.id] = info;
      });
      // ผนัง 4 ด้าน — ด้านประตูเว้นช่อง 1.0 ม.
      const P = (u, v) => fr.at(u, v);
      out.walls.push([P(0, 0), P(doorU - 0.5, 0)], [P(doorU + 0.5, 0), P(fr.L, 0)], [P(fr.L, 0), P(fr.L, fr.D)], [P(fr.L, fr.D), P(0, fr.D)], [P(0, fr.D), P(0, 0)]);
      out.rooms.push(room);
    });
    const maxX = Math.max(cursor.N, cursor.S, ...out.rooms.map(r => r.x0 + r.w)) + 0.6;
    const minX = Math.min(0, ...out.rooms.map(r => r.x0)) - 0.4;
    const minZ = Math.min(-G.COR / 2 - G.ROOM_D, ...out.rooms.map(r => r.z0)) - 0.4;
    const maxZ = Math.max(G.COR / 2 + G.ROOM_D, ...out.rooms.map(r => r.z0 + r.d)) + 0.4;
    const sx = num(fl.stationX), sz = num(fl.stationY);
    out.station = sx != null && sz != null ? { x: sx, z: sz } : { x: G.STATION_W / 2, z: 0 };
    out.bounds = { minX, maxX, minZ, maxZ, w: maxX - minX, d: maxZ - minZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2 };
    out.corridor = { x0: 0, x1: maxX, z: 0, w: G.COR };
    layoutCache[floorId] = out;
    return out;
  };

  /* ---------- เส้นทางเดิน ---------- */
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  C.f3dPathLen = pts => { let s = 0; for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; };
  function roomOfBed(L, bedId) { const b = L.beds[bedId]; return b ? L.rooms.find(r => r.room.id === b.roomId) : null; }
  /* จุดจากตำแหน่งออกไปถึงทางเดิน (ลำดับจากใน → นอก) */
  function exitPts(L, pos) {
    if (pos.kind === 'station') return [L.station];
    const rm = pos.kind === 'room' ? L.rooms.find(r => r.room.id === pos.roomId) : roomOfBed(L, pos.bedId);
    if (!rm) return [L.station];
    const corr = rm.corridor === 'auto' ? rm.doorOut : { x: rm.doorOut.x, z: L.station.z };
    const inner = pos.kind === 'room' ? [rm.aisleCenter] : (() => { const b = L.beds[pos.bedId]; const sp = pos.spot || 'left'; return [b.spots[sp], b.aisle[sp]]; })();
    return inner.concat([rm.doorIn, rm.doorOut, corr]);
  }
  /* เส้นทางระหว่างสองตำแหน่งบนชั้นเดียวกัน — คืนลิสต์จุด */
  C.f3dRoute = (L, a, b) => {
    let pts;
    const ra = a.kind === 'bed' ? roomOfBed(L, a.bedId) : a.kind === 'room' ? L.rooms.find(r => r.room.id === a.roomId) : null;
    const rb = b.kind === 'bed' ? roomOfBed(L, b.bedId) : b.kind === 'room' ? L.rooms.find(r => r.room.id === b.roomId) : null;
    if (ra && rb && ra === rb) {                       // ห้องเดียวกัน: เดินผ่านแนวทางเดินปลายเตียง
      const ea = exitPts(L, a), eb = exitPts(L, b);
      pts = [ea[0], ea[1]].concat([eb[1], eb[0]]);
    } else {
      const ea = exitPts(L, a), eb = exitPts(L, b).slice().reverse();
      pts = ea.concat(eb);
    }
    return pts.filter((p, i) => i === 0 || dist(p, pts[i - 1]) > 0.01);
  };

  /* ---------- การตั้งค่า (มีค่าเริ่มต้น) ---------- */
  C.f3dSettings = () => {
    const s = S().settings();
    const n = (k, d) => (s[k] == null || s[k] === '' || isNaN(Number(s[k]))) ? d : Number(s[k]);
    return {
      durMed: n('f3dDurMed', 5), durVital: n('f3dDurVital', 5), durMeal: n('f3dDurMeal', 20), durTurn: n('f3dDurTurn', 5),
      durBath: n('f3dDurBath', 15), durRound: n('f3dDurRound', 3), durClean: n('f3dDurClean', 8),
      roundMin: n('f3dRoundMin', 120), presenceMin: n('f3dPresenceMin', 15),
      meals: String(s.f3dMeals || '07:30,11:30,14:30,17:00').split(',').map(x => x.trim()).filter(x => /^\d{1,2}:\d\d$/.test(x)).map(x => x.padStart(5, '0'))
    };
  };
  const at = (dateIso, hhmm) => { const [h, m] = hhmm.split(':').map(Number); const d = new Date(dateIso + 'T00:00:00'); d.setHours(h, m, 0, 0); return d.getTime(); };
  /* เวลา HH:MM ภายในกะ → ms (เวรดึกข้ามเที่ยงคืน) */
  function timeInShift(range, date, hhmm) {
    let t = at(date, hhmm);
    if (t < range.start.getTime()) t += 86400000;
    return t >= range.start.getTime() && t < range.end.getTime() ? t : null;
  }
  const activityOf = task => /พลิกตัว/.test(task) ? 'พลิกตัว' : /สัญญาณชีพ|ความดัน/.test(task) ? 'วัดความดัน' : /อาบน้ำ|เช็ดตัว|ทำความสะอาดร่างกาย/.test(task) ? 'เช็ดตัว' : /กายภาพ|ออกกำลัง|กิจกรรม/.test(task) ? 'พูดคุย/กิจกรรม' : task;

  /* ---------- ตารางเยี่ยมเตียงของทุกคนในกะ ---------- */
  C.f3dPlan = (branchId, date, shift) => {
    const ck = branchId + '|' + date + '|' + shift;
    if (planCache[ck]) return planCache[ck];
    const range = C.shiftRange(date, shift);
    if (!range) return null;
    const cfg = C.f3dSettings();
    const t0 = range.start.getTime(), t1 = range.end.getTime();
    const layouts = {};
    C.f3dBuildings(branchId).forEach(bd => C.f3dFloors(bd.id).forEach(fl => { layouts[fl.id] = C.f3dLayout(fl.id); }));
    const bedWhere = {};   // bedId → floorId
    Object.values(layouts).forEach(L => Object.keys(L.beds).forEach(id => { bedWhere[id] = L.floorId; }));
    const firstFloor = Object.keys(layouts)[0] || null;

    // ผู้สูงอายุในเตียง (เข้าพัก) และพนักงานในกะ (ไม่รวมผู้ที่ออกงาน Home Care)
    const residents = S().find('patients', p => p.branchId === branchId && p.status === 'admitted' && p.bedId && bedWhere[p.bedId]);
    const resById = {}; residents.forEach(p => { resById[p.id] = p; });
    const staffAll = C.staffOnShift(branchId, date, shift, false);
    const assignMap = C.assignmentMap(branchId, date, shift);         // patientId → staffId
    const assignedTo = {}; Object.keys(assignMap).forEach(pid => { (assignedTo[assignMap[pid]] = assignedTo[assignMap[pid]] || []).push(pid); });
    const nurses = staffAll.filter(s => s.position === 'พยาบาล');
    const tasks = {}; staffAll.forEach(s => { tasks[s.id] = []; });
    const bedStatus = {};  // bedId → [{t, activity, done, kind, staffId}]
    const away = new Set(residents.filter(p => C.f3dAwayEmergency(p.id)).map(p => p.id));   // ถูกรับตัวไป รพ. แล้ว (เตียงยังคงไว้)
    const push = (sid, p, t, durMin, activity, kind, extra) => {
      if (!tasks[sid] || t == null || away.has(p.id)) return;
      const task = Object.assign({ staffId: sid, patientId: p.id, bedId: p.bedId, floorId: bedWhere[p.bedId], t, dur: durMin * MIN, activity, kind, done: false, doneAt: null }, extra || {});
      tasks[sid].push(task);
      if (kind === 'med' || kind === 'care') (bedStatus[p.bedId] = bedStatus[p.bedId] || []).push(task);
    };
    const carerOf = pid => (assignMap[pid] && tasks[assignMap[pid]]) ? assignMap[pid] : null;

    // 1) ยา — ผู้ดูแลที่ได้รับมอบหมายคนนั้นในกะนี้เป็นผู้ให้ (ไม่มีการมอบหมาย → พยาบาลในกะ) · บันทึกจริงมาก่อน
    const medAdmIdx = {};
    S().all('med_admins').forEach(a => { if (a.date === date || a.date === F().addDays(date, 1)) medAdmIdx[a.orderId + '|' + a.date + '|' + a.time] = a; });
    S().all('medications').forEach(o => {
      const p = resById[o.patientId]; if (!p || o.branchId !== branchId) return;
      (o.times || []).forEach(hhmm => {
        const t = timeInShift(range, date, hhmm); if (t == null) return;
        const dIso = F().toISO(new Date(t));
        if (!C.orderActiveOn(o, dIso)) return;
        const rec = medAdmIdx[o.id + '|' + dIso + '|' + hhmm];
        const nurse = nurses.length ? nurses[(residents.indexOf(p)) % nurses.length].id : null;
        let sid = carerOf(p.id) || nurse;
        if (rec && rec.staffId && tasks[rec.staffId]) sid = rec.staffId;
        if (!sid) return;
        const recT = rec && rec.givenAt ? new Date(rec.givenAt).getTime() : null;
        push(sid, p, recT && recT >= t0 && recT < t1 ? recT : t, cfg.durMed, 'ให้ยา ' + o.name, 'med', { due: t, done: !!rec, doneAt: recT, recStatus: rec ? rec.status : null });
      });
    });
    // 2) แผนการดูแลประจำวัน (วัดสัญญาณชีพ พลิกตัว เช็ดตัว ...) — ผู้ดูแลที่ได้รับมอบหมาย
    const crIdx = {};
    S().all('care_records').forEach(r => { if (r.planId) crIdx[r.planId + '|' + r.date + '|' + r.time] = r; });
    S().all('care_plans').forEach(pl => {
      const p = resById[pl.patientId]; if (!p || pl.active === false) return;
      (pl.times || []).forEach(hhmm => {
        const t = timeInShift(range, date, hhmm); if (t == null) return;
        const dIso = F().toISO(new Date(t));
        const rec = crIdx[pl.id + '|' + dIso + '|' + hhmm];
        let sid = carerOf(p.id);
        if (rec && rec.staffId && tasks[rec.staffId]) sid = rec.staffId;
        if (!sid) return;
        const act = activityOf(pl.task);
        const dur = act === 'พลิกตัว' ? cfg.durTurn : act === 'วัดความดัน' ? cfg.durVital : act === 'เช็ดตัว' ? cfg.durBath : (pl.durationMin || 10);
        const recT = rec && rec.at ? new Date(rec.at).getTime() : null;
        push(sid, p, recT && recT >= t0 && recT < t1 ? recT : t, dur, act, 'care', { due: t, done: !!rec, doneAt: recT });
      });
    });
    // 3) มื้ออาหารและอาหารว่าง — ผู้ที่ช่วยเหลือตัวเองไม่ได้เต็มที่ต้องป้อน
    cfg.meals.forEach(hhmm => {
      const t = timeInShift(range, date, hhmm); if (t == null) return;
      residents.forEach(p => {
        const sid = carerOf(p.id); if (!sid) return;
        const feed = p.careLevel && p.careLevel !== 'ช่วยเหลือตัวเองได้';
        push(sid, p, t, feed ? cfg.durMeal : 5, feed ? 'ป้อนอาหาร' : 'เสิร์ฟอาหาร', 'meal');
      });
    });
    // 4) รอบตรวจเยี่ยมของผู้ดูแล (ทุก roundMin นาที เริ่ม 30 นาทีหลังเข้ากะ)
    if (cfg.roundMin > 0) Object.keys(assignedTo).forEach(sid => {
      if (!tasks[sid]) return;
      for (let t = t0 + 30 * MIN; t < t1 - 30 * MIN; t += cfg.roundMin * MIN)
        assignedTo[sid].forEach((pid, i) => { const p = resById[pid]; if (p) push(sid, p, t + i * MIN, cfg.durRound, shift === 'night' ? 'ตรวจเยี่ยมขณะหลับ' : 'ตรวจเยี่ยม/พูดคุย', 'round'); });
    });
    // 4.1) พยาบาลตรวจเยี่ยมผู้เข้าพักทั้งชั้น 1 รอบต่อกะกลางวัน (1 ชม. หลังเข้ากะ)
    if (shift !== 'night') nurses.forEach((n, ni) => residents.filter((p, i) => i % nurses.length === ni)
      .forEach((p, i) => push(n.id, p, t0 + 60 * MIN + i * 3 * MIN, 2, 'พยาบาลตรวจเยี่ยม', 'round')));
    // 5) แม่บ้าน — ทำความสะอาดห้องที่มีผู้เข้าพัก วันละครั้งต่อกะกลางวัน
    staffAll.filter(s => s.position === 'แม่บ้าน' && shift !== 'night').forEach((s, si, arr) => {
      const rooms = [];
      Object.values(layouts).forEach(L => L.rooms.forEach(r => { if (r.beds.some(b => b.bed.status === 'occupied')) rooms.push({ L, r }); }));
      rooms.filter((x, i) => i % arr.length === si).forEach((x, i) => {
        tasks[s.id].push({ staffId: s.id, roomId: x.r.room.id, floorId: x.L.floorId, t: t0 + 45 * MIN + i * (cfg.durClean + 4) * MIN, dur: cfg.durClean * MIN, activity: 'ทำความสะอาดห้อง', kind: 'clean' });
      });
    });
    // 6) การยืนยันตำแหน่ง "อยู่ที่เตียงนี้" (ข้อมูลจริงมาก่อนตารางที่คาดการณ์)
    S().all('staff_presence').forEach(pr => {
      const t = new Date(pr.at).getTime();
      if (!tasks[pr.staffId] || t < t0 || t >= t1 || !bedWhere[pr.bedId]) return;
      const bed = S().get('beds', pr.bedId);
      tasks[pr.staffId].push({ staffId: pr.staffId, patientId: bed && bed.patientId, bedId: pr.bedId, floorId: bedWhere[pr.bedId], t, dur: cfg.presenceMin * MIN, activity: 'อยู่ที่เตียง (ยืนยันแล้ว)', kind: 'presence', confirmed: true });
    });

    // สร้างเส้นเวลาของแต่ละคน
    const homeFloor = sid => {
      const cnt = {}; (assignedTo[sid] || []).forEach(pid => { const p = resById[pid]; if (p) cnt[bedWhere[p.bedId]] = (cnt[bedWhere[p.bedId]] || 0) + 1; });
      return Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || firstFloor;
    };
    const timelines = {};
    staffAll.forEach((s, idx) => {
      const spot = s.position === 'พยาบาล' ? 'foot' : (idx % 2 ? 'right' : 'left');
      const home = homeFloor(s.id);
      timelines[s.id] = buildTimeline(s, tasks[s.id], { layouts, home, spot, t0, t1 });
    });
    const plan = { branchId, date, shift, range: { t0, t1 }, staff: staffAll, timelines, tasks, bedStatus, assignMap, layouts, residents, cfg };
    planCache[ck] = plan;
    return plan;
  };

  function posKey(p) { return p.kind + '|' + (p.bedId || p.roomId || '') + '|' + (p.spot || '') + '|' + p.floorId; }
  /* เส้นทางระหว่างตำแหน่ง (ข้ามชั้นได้ผ่านลิฟต์ที่จุดพัก) → [{floorId, pts}] */
  function legs(layouts, a, b) {
    if (posKey(a) === posKey(b)) return [];
    if (a.floorId === b.floorId) return [{ floorId: a.floorId, pts: C.f3dRoute(layouts[a.floorId], a, b) }];
    const st = f => ({ kind: 'station', floorId: f });
    return [{ floorId: a.floorId, pts: C.f3dRoute(layouts[a.floorId], a, st(a.floorId)) }, { lift: true, from: a.floorId, to: b.floorId },
      { floorId: b.floorId, pts: C.f3dRoute(layouts[b.floorId], st(b.floorId), b) }];
  }
  function legsMs(lg) { return lg.reduce((s, l) => s + (l.lift ? G.LIFT_SEC * 1000 : C.f3dPathLen(l.pts) / G.WALK * 1000), 0); }

  function buildTimeline(s, list, o) {
    const { layouts, home, spot, t0, t1 } = o;
    if (!home || !layouts[home]) return [];
    const segs = [];
    const station = { kind: 'station', floorId: home };
    let cur = station, t = t0;
    const addMove = (to, startT) => {
      const lg = legs(layouts, cur, to);
      lg.forEach((l, i) => {
        const ms = l.lift ? G.LIFT_SEC * 1000 : C.f3dPathLen(l.pts) / G.WALK * 1000;
        const end = i === lg.length - 1 ? to : { kind: 'station', floorId: l.lift ? l.to : l.floorId };
        segs.push(l.lift ? { type: 'lift', t0: startT, t1: startT + ms, floorId: l.to, end } : { type: 'walk', t0: startT, t1: startT + ms, floorId: l.floorId, pts: l.pts, len: C.f3dPathLen(l.pts), end });
        startT += ms;
      });
      cur = to; return startT;
    };
    const sorted = list.filter(x => x.floorId && layouts[x.floorId] && (x.bedId ? layouts[x.floorId].beds[x.bedId] : true)).sort((a, b) => a.t - b.t);
    sorted.forEach(task => {
      const target = task.roomId ? { kind: 'room', roomId: task.roomId, floorId: task.floorId } : { kind: 'bed', bedId: task.bedId, floorId: task.floorId, spot };
      // ยืนยันตำแหน่ง (ข้อมูลจริงมาก่อน): ตัดงานที่กำลังทำ/คิวงานที่ค้างหลังเวลานั้นทิ้ง แล้วเดินไปเตียงที่ยืนยันทันที
      if (task.kind === 'presence') {
        const k = segs.findIndex(sg => sg.t1 > task.t);
        if (k >= 0) {
          const sg = segs[k];
          if (sg.t0 >= task.t) segs.length = k;
          else { if (sg.type === 'work' || sg.type === 'idle') sg.t1 = task.t; segs.length = k + 1; }
          const ls = segs[segs.length - 1];
          cur = ls ? ls.end : station; t = ls ? ls.t1 : t0;
        }
      }
      const travel = legsMs(legs(layouts, cur, target));
      const stationTrip = posKey(cur) === posKey(station) ? 0 : legsMs(legs(layouts, cur, station));
      let depart = task.kind === 'presence' ? Math.max(t, task.t) : Math.max(t, task.t - travel);
      if (depart >= t1) return;
      // ว่างนาน → กลับจุดพักก่อน
      if (depart - t > stationTrip + legsMs(legs(layouts, station, target)) + 10 * MIN && stationTrip > 0) {
        const back = addMove(station, t);
        segs.push({ type: 'idle', t0: back, t1: depart = Math.max(back, task.t - legsMs(legs(layouts, station, target))), floorId: home, pos: layouts[home].station, end: station });
        t = depart;
      } else if (depart > t) {
        segs.push({ type: 'idle', t0: t, t1: depart, floorId: cur.floorId, pos: posOf(layouts, cur), end: cur });
      }
      const arrive = addMove(target, depart);
      const end = Math.min(arrive + task.dur, t1);
      if (end <= arrive) { t = arrive; return; }
      const L = layouts[task.floorId];
      const bed = task.bedId ? L.beds[task.bedId] : null;
      segs.push({ type: 'work', t0: arrive, t1: end, floorId: task.floorId, pos: posOf(layouts, target), face: bed ? bed.pos : L.rooms.find(r => r.room.id === task.roomId).center, task, end: target });
      t = end;
    });
    // ปิดกะ: เดินกลับจุดพักแล้วออกจากผัง
    const back = legsMs(legs(layouts, cur, station));
    if (t < t1) {
      const leave = Math.max(t, t1 - back - 2 * MIN);
      if (leave > t) segs.push({ type: 'idle', t0: t, t1: leave, floorId: cur.floorId, pos: posOf(layouts, cur) });
      const e = addMove(station, leave);
      if (e < t1) segs.push({ type: 'idle', t0: e, t1, floorId: home, pos: layouts[home].station });
    }
    return segs;
  }
  function posOf(layouts, p) {
    const L = layouts[p.floorId];
    if (p.kind === 'station') return L.station;
    if (p.kind === 'room') return L.rooms.find(r => r.room.id === p.roomId).aisleCenter;
    return L.beds[p.bedId].spots[p.spot || 'left'];
  }

  /* ---------- ท่าทาง/ตำแหน่ง ณ เวลา t ---------- */
  C.f3dPose = (segs, t) => {
    if (!segs || !segs.length || t < segs[0].t0 || t >= segs[segs.length - 1].t1) return null;
    let lo = 0, hi = segs.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (segs[m].t0 <= t) lo = m; else hi = m - 1; }
    const sg = segs[lo];
    if (sg.type === 'lift') return { state: 'lift', floorId: sg.floorId, x: 0, z: 0 };
    if (sg.type === 'walk') {
      const k = sg.t1 > sg.t0 ? (t - sg.t0) / (sg.t1 - sg.t0) : 1;
      let d = k * sg.len;
      for (let i = 1; i < sg.pts.length; i++) {
        const a = sg.pts[i - 1], b = sg.pts[i], l = dist(a, b);
        if (d <= l || i === sg.pts.length - 1) {
          const f = l ? Math.min(1, d / l) : 1;
          return { state: 'walk', floorId: sg.floorId, x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, heading: Math.atan2(b.x - a.x, b.z - a.z), seg: sg };
        }
        d -= l;
      }
    }
    if (sg.type === 'work') return { state: 'work', floorId: sg.floorId, x: sg.pos.x, z: sg.pos.z, heading: Math.atan2(sg.face.x - sg.pos.x, sg.face.z - sg.pos.z), task: sg.task, progress: (t - sg.t0) / Math.max(1, sg.t1 - sg.t0), endsAt: sg.t1, seg: sg };
    return { state: 'idle', floorId: sg.floorId, x: sg.pos.x, z: sg.pos.z, heading: 0, seg: sg };
  };
  /* งานถัดไปหลังเวลา t (ใช้วาดเส้นบอกเตียงถัดไป) */
  C.f3dNextWork = (segs, t) => (segs || []).find(s => s.type === 'work' && s.t0 > t) || null;

  /* ---------- สถานะเตียง ณ เวลา t (✓ / ยังไม่ได้ดูแล / ไอคอนแจ้งเตือน) ---------- */
  /* เหตุฉุกเฉินที่ยังไม่ปิด และรถรับผู้ป่วยออกไป รพ. แล้ว */
  C.f3dAwayEmergency = patientId => S().first('emergencies', e => e.patientId === patientId && e.status !== 'closed' && e.vehicle && e.vehicle.departedAt) || null;
  C.f3dBedFlags = (plan, bedId, t) => {
    const p = plan.residents.find(x => x.bedId === bedId);
    const out = { patient: p || null, overdue: [], due: [], doneRecent: false, icons: [] };
    if (!p) return out;
    const grace = (S().settings().medGraceMin || 30) * MIN;
    (plan.bedStatus[bedId] || []).forEach(task => {
      const done = task.done && (task.doneAt == null || task.doneAt <= t);
      if (done && task.doneAt && t - task.doneAt < 60 * MIN) out.doneRecent = true;
      if (!done && t > task.due + (task.kind === 'med' ? grace : 60 * MIN)) out.overdue.push(task);
      if (!done && task.kind === 'med' && task.due > t && task.due - t <= 30 * MIN) out.due.push(task);
    });
    const v = S().find('vitals', x => x.patientId === p.id && new Date(x.at).getTime() <= t).sort((a, b) => b.at.localeCompare(a.at))[0];
    if (v && C.vitalFlags(v).length && t - new Date(v.at).getTime() < 24 * 60 * MIN) out.icons.push(['vital', '❤', 'สัญญาณชีพผิดปกติ']);
    if (out.overdue.some(x => x.kind === 'med')) out.icons.push(['med_overdue', '⏰', 'ยาเลยเวลา']);
    if (out.due.length) out.icons.push(['med_due', '💊', 'ใกล้ถึงรอบให้ยา']);
    if (S().first('emergencies', e => e.patientId === p.id && e.status !== 'closed')) out.icons.push(['incident', '⚠', 'เหตุผิดปกติที่ยังไม่ปิด']);
    if (C.f3dAwayEmergency(p.id)) out.icons.push(['away', '🏥', 'อยู่โรงพยาบาล (ส่งต่อ) — เตียงคงไว้']);
    out.alert = out.icons.some(i => i[0] === 'vital' || i[0] === 'med_overdue' || i[0] === 'incident');
    return out;
  };
  C.f3dLatestVitals = (patientId, t) => S().find('vitals', x => x.patientId === patientId && (t == null || new Date(x.at).getTime() <= t)).sort((a, b) => b.at.localeCompare(a.at))[0] || null;
  C.f3dNextDose = (plan, patientId, t) => {
    let best = null;
    Object.values(plan.tasks).forEach(list => list.forEach(x => { if (x.kind === 'med' && x.patientId === patientId && !x.done && x.due >= t - 30 * MIN && (!best || x.due < best.due)) best = x; }));
    return best;
  };
  /* พนักงานที่ออกงาน Home Care ณ เวลา t */
  C.f3dHomeCareOut = (branchId, t) => S().find('homecare_visits', v => v.branchId === branchId && !['cancelled', 'completed'].includes(v.status) && (v.staffIds || []).length)
    .filter(v => { const r = C.visitRange(v); return r.start.getTime() <= t && r.end.getTime() > t; });

  /* ---------- บริการ: ยืนยัน "อยู่ที่เตียงนี้" (เขียนข้อมูล) ---------- */
  E.svc.confirmPresence = (bedId, staffId) => {
    const A = E.auth, u = A.user();
    const bed = S().get('beds', bedId);
    if (!bed || bed.isActive === false) throw new Error('ไม่พบเตียงนี้');
    if (!A.inScope(bed.branchId)) throw new Error('เตียงนี้อยู่นอกสาขาที่คุณดูแล');
    if (A.role() === 'staff' || !staffId) staffId = u && u.staffId;
    if (!staffId) throw new Error('บัญชีนี้ไม่ได้ผูกกับพนักงาน — เลือกพนักงานก่อน');
    const cs = C.currentShift();
    const on = C.staffOnShift(bed.branchId, cs.date, cs.shift, false).some(s => s.id === staffId);
    if (!on) throw new Error('พนักงานคนนี้ไม่มีเวรในสาขานี้ช่วงกะปัจจุบัน');
    const keepFrom = new Date(Date.now() - 2 * 86400000).toISOString();
    S().all('staff_presence').filter(x => x.at < keepFrom).map(x => x.id).forEach(id => S().remove('staff_presence', id, { silent: true, audit: false }));
    const st = S().get('staff', staffId);
    return S().insert('staff_presence', { staffId, bedId, branchId: bed.branchId, at: new Date().toISOString() },
      { summary: `ยืนยันตำแหน่ง: ${F().personName(st)} อยู่ที่ ${C.bedLabel(bed)}` });
  };

  /* ---------- ปกปิดชื่อ (สมชาย ใจดี → ส. จ.) ---------- */
  C.f3dMaskName = name => String(name || '').replace(/^(นาย|นางสาว|นาง|น\.ส\.)\s*/, '').split(/\s+/).filter(Boolean).map(w => {
    const ch = Array.from(w).find(c => /[ก-ฮA-Za-z]/.test(c)) || w[0];
    return ch + '.';
  }).join(' ');
})(window.ECEMS);
