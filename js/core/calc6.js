/* ECEMS — งานพยาบาลต่อยอด: แบบประเมินมาตรฐาน (ADL/Braden/Morse/MNA-SF), ใบส่งเวร, รายงานให้ญาติ
 * สูตรคะแนนและการสรุปอยู่ในไฟล์นี้ที่เดียว ทุกหน้าเรียกใช้ร่วมกัน
 * ⚠️ ข้อความในแบบประเมินเรียบเรียงย่อสำหรับ Prototype — ก่อนใช้จริงให้พยาบาลวิชาชีพตรวจเนื้อหาและเกณฑ์
 *    และตรวจสิทธิ์การใช้แบบประเมินกับเจ้าของลิขสิทธิ์ (Braden, Morse, MNA) */
(function (E) {
  'use strict';
  const S = () => E.store, F = () => E.fmt, C = E.calc, V = E.svc;
  const fail = msg => { throw new Error(msg); };
  const inIds = (ids, b) => !ids || ids.includes(b);
  const me = () => { const u = E.auth.user(); return u ? u.displayName : 'ระบบ'; };
  const pname = id => F().personName(S().get('patients', id));

  /* ================= แบบประเมิน ================= */
  // opts: [คะแนน, คำอธิบาย] · level(score) → [ข้อความ, tone, ระดับเสี่ยง low|mid|high]
  const SC = {
    adl: { key: 'adl', name: 'การช่วยเหลือตัวเอง (Barthel ADL)', short: 'ADL', max: 20, better: 'high', setting: 'assessAdlDays',
      hint: 'ให้คะแนนตามสิ่งที่ทำได้จริงใน 24–48 ชม. ที่ผ่านมา ไม่ใช่สิ่งที่คิดว่าน่าจะทำได้',
      items: [
        ['feeding', 'รับประทานอาหารเมื่อเตรียมไว้ให้', [[0, 'ตักเองไม่ได้ ต้องมีคนป้อน'], [1, 'ตักเองได้ แต่ต้องมีคนช่วยบางอย่าง'], [2, 'ทำเองได้ปกติ']]],
        ['grooming', 'ล้างหน้า หวีผม แปรงฟัน โกนหนวด', [[0, 'ต้องมีคนช่วย'], [1, 'ทำเองได้']]],
        ['transfer', 'ลุกจากที่นอนไปนั่งเก้าอี้', [[0, 'นั่งไม่ได้ หรือต้องใช้คนสองคนยก'], [1, 'ต้องช่วยมากจึงนั่งได้'], [2, 'ต้องช่วยเล็กน้อยหรือมีคนคอยดู'], [3, 'ทำเองได้']]],
        ['toilet', 'ใช้ห้องน้ำ', [[0, 'ช่วยตัวเองไม่ได้'], [1, 'ทำเองได้บางส่วน'], [2, 'ทำเองได้ดี']]],
        ['mobility', 'เคลื่อนที่ภายในห้องหรือบ้าน', [[0, 'เคลื่อนที่ไปไหนไม่ได้'], [1, 'ใช้รถเข็นเองได้'], [2, 'เดินได้โดยมีคนช่วยพยุงหรือคอยดู'], [3, 'เดินเองได้']]],
        ['dressing', 'สวมใส่เสื้อผ้า', [[0, 'ต้องมีคนสวมให้'], [1, 'ทำเองได้ราวครึ่งหนึ่ง'], [2, 'ทำเองได้ดี']]],
        ['stairs', 'ขึ้นลงบันได 1 ชั้น', [[0, 'ทำไม่ได้'], [1, 'ทำได้แต่ต้องมีคนช่วย'], [2, 'ทำเองได้']]],
        ['bathing', 'อาบน้ำ', [[0, 'ต้องมีคนช่วยหรืออาบให้'], [1, 'อาบเองได้']]],
        ['bowels', 'กลั้นอุจจาระ', [[0, 'กลั้นไม่ได้ หรือต้องสวน'], [1, 'กลั้นไม่ได้เป็นบางครั้ง (ไม่เกินสัปดาห์ละครั้ง)'], [2, 'กลั้นได้ปกติ']]],
        ['bladder', 'กลั้นปัสสาวะ', [[0, 'กลั้นไม่ได้ หรือใส่สายสวน'], [1, 'กลั้นไม่ได้เป็นบางครั้ง (ไม่เกินวันละครั้ง)'], [2, 'กลั้นได้ปกติ']]]
      ],
      level: s => s <= 4 ? ['ติดเตียง (0–4)', 'danger', 'high'] : s <= 11 ? ['ติดบ้าน (5–11)', 'warn', 'mid'] : ['ติดสังคม (12–20)', 'success', 'low'] },
    braden: { key: 'braden', name: 'ความเสี่ยงแผลกดทับ (Braden)', short: 'Braden', max: 23, better: 'high', setting: 'assessBradenDays',
      hint: 'คะแนนยิ่งน้อยยิ่งเสี่ยง',
      items: [
        ['sensory', 'การรับความรู้สึกต่อแรงกด', [[1, 'ไม่ตอบสนองเลย'], [2, 'รับรู้น้อยมาก'], [3, 'รับรู้บกพร่องเล็กน้อย'], [4, 'ปกติ']]],
        ['moisture', 'ความเปียกชื้นของผิวหนัง', [[1, 'เปียกชื้นตลอดเวลา'], [2, 'เปียกชื้นบ่อย'], [3, 'เปียกชื้นบางครั้ง'], [4, 'แทบไม่เปียกชื้น']]],
        ['activity', 'การทำกิจกรรม', [[1, 'อยู่บนเตียงตลอด'], [2, 'นั่งเก้าอี้หรือรถเข็นได้'], [3, 'เดินได้บ้างเป็นช่วงสั้น ๆ'], [4, 'เดินได้บ่อย']]],
        ['mobility', 'การเปลี่ยนท่าหรือขยับตัว', [[1, 'ขยับเองไม่ได้เลย'], [2, 'ขยับเองได้น้อยมาก'], [3, 'ขยับเองได้เกือบปกติ'], [4, 'ขยับเองได้ปกติ']]],
        ['nutrition', 'การได้รับอาหาร', [[1, 'ได้รับน้อยมาก'], [2, 'อาจไม่เพียงพอ'], [3, 'เพียงพอ'], [4, 'ดีมาก']]],
        ['friction', 'การเสียดสีและแรงเฉือน', [[1, 'มีปัญหา ไถลหรือต้องลากตัว'], [2, 'อาจมีปัญหา'], [3, 'ไม่มีปัญหา']]]
      ],
      level: s => s <= 9 ? ['เสี่ยงสูงมาก (≤9)', 'danger', 'high'] : s <= 12 ? ['เสี่ยงสูง (10–12)', 'danger', 'high'] : s <= 14 ? ['เสี่ยงปานกลาง (13–14)', 'warn', 'mid'] : s <= 18 ? ['เสี่ยงเล็กน้อย (15–18)', 'info', 'mid'] : ['ไม่เสี่ยง (19–23)', 'success', 'low'] },
    morse: { key: 'morse', name: 'ความเสี่ยงหกล้ม (Morse)', short: 'Morse', max: 125, better: 'low', setting: 'assessMorseDays',
      hint: 'คะแนนยิ่งมากยิ่งเสี่ยง · ประเมินใหม่ทุกครั้งหลังหกล้ม',
      items: [
        ['history', 'เคยหกล้มในช่วง 3 เดือนที่ผ่านมา', [[0, 'ไม่เคย'], [25, 'เคย']]],
        ['secondary', 'มีโรคมากกว่า 1 โรค', [[0, 'ไม่ใช่'], [15, 'ใช่']]],
        ['aid', 'อุปกรณ์ช่วยเดิน', [[0, 'ไม่ใช้ / นอนเตียง / มีคนช่วย'], [15, 'ไม้เท้า ไม้ค้ำยัน หรือวอล์กเกอร์'], [30, 'เกาะเฟอร์นิเจอร์เดิน']]],
        ['iv', 'ให้น้ำเกลือหรือคาเข็มทางหลอดเลือดดำ', [[0, 'ไม่มี'], [20, 'มี']]],
        ['gait', 'ท่าเดินและการเคลื่อนย้าย', [[0, 'ปกติ / นอนเตียง / ใช้รถเข็น'], [10, 'อ่อนแรง'], [20, 'เดินผิดปกติ ทรงตัวลำบาก']]],
        ['mental', 'การรับรู้ความสามารถของตนเอง', [[0, 'รู้ขีดจำกัดของตัวเอง'], [15, 'ประเมินตัวเองเกินจริงหรือลืมข้อจำกัด']]]
      ],
      level: s => s >= 45 ? ['เสี่ยงสูง (≥45)', 'danger', 'high'] : s >= 25 ? ['เสี่ยงปานกลาง (25–44)', 'warn', 'mid'] : ['เสี่ยงต่ำ (0–24)', 'success', 'low'] },
    mna: { key: 'mna', name: 'ภาวะโภชนาการ (MNA ฉบับคัดกรอง)', short: 'MNA', max: 14, better: 'high', setting: 'assessMnaDays',
      hint: 'ข้อสุดท้ายใช้ดัชนีมวลกาย (BMI) ถ้าชั่งน้ำหนักหรือวัดส่วนสูงไม่ได้ให้ใช้เส้นรอบน่องแทน',
      items: [
        ['intake', 'กินอาหารได้น้อยลงใน 3 เดือนที่ผ่านมา', [[0, 'น้อยลงมาก'], [1, 'น้อยลงปานกลาง'], [2, 'ไม่ลดลง']]],
        ['weightloss', 'น้ำหนักลดใน 3 เดือนที่ผ่านมา', [[0, 'ลดมากกว่า 3 กก.'], [1, 'ไม่ทราบ'], [2, 'ลด 1–3 กก.'], [3, 'ไม่ลด']]],
        ['mobility', 'การเคลื่อนไหว', [[0, 'อยู่บนเตียงหรือรถเข็นตลอด'], [1, 'ลุกจากเตียงได้ แต่ไม่ได้ออกไปข้างนอก'], [2, 'ออกไปข้างนอกได้']]],
        ['stress', 'เจ็บป่วยเฉียบพลันหรือเครียดรุนแรงใน 3 เดือน', [[0, 'มี'], [2, 'ไม่มี']]],
        ['neuro', 'ปัญหาด้านความจำหรือซึมเศร้า', [[0, 'รุนแรง'], [1, 'เล็กน้อย'], [2, 'ไม่มี']]],
        ['bmi', 'ดัชนีมวลกาย หรือเส้นรอบน่อง', [[0, 'BMI ต่ำกว่า 19'], [1, 'BMI 19 ถึงต่ำกว่า 21'], [2, 'BMI 21 ถึงต่ำกว่า 23'], [3, 'BMI 23 ขึ้นไป'], [0, 'เส้นรอบน่องน้อยกว่า 31 ซม.'], [3, 'เส้นรอบน่อง 31 ซม. ขึ้นไป']]]
      ],
      level: s => s <= 7 ? ['ขาดสารอาหาร (0–7)', 'danger', 'high'] : s <= 11 ? ['เสี่ยงขาดสารอาหาร (8–11)', 'warn', 'mid'] : ['ปกติ (12–14)', 'success', 'low'] }
  };
  C.SCALES = SC;
  C.SCALE_KEYS = Object.keys(SC);
  /* คะแนนรวมจากลำดับคำตอบที่เลือก (index ของตัวเลือกแต่ละข้อ) */
  C.scaleScore = (scale, a) => SC[scale].items.reduce((s, it, i) => s + it[2][a[i]][0], 0);
  C.scaleLevel = (scale, score) => { const [text, tone, risk] = SC[scale].level(score); return { text, tone, risk }; };
  C.assessDays = (scale, risk) => {
    const set = S().settings(), n = Number(set[SC[scale].setting]) || 30;
    return risk === 'high' && scale !== 'adl' ? Math.min(n, Number(set.assessHighDays) || n) : n;   // ADL ต่ำ = พึ่งพามาก ไม่ได้แปลว่าต้องประเมินถี่ขึ้น
  };
  /* ผลประเมินที่ยังใช้ได้ ของผู้สูงอายุทุกคน: { patientId: { adl:[เก่า→ใหม่], … } } */
  C.assessIndex = () => {
    const m = {};
    S().all('assessments').forEach(x => { if (x.voided) return; const p = m[x.patientId] = m[x.patientId] || {}; (p[x.scale] = p[x.scale] || []).push(x); });
    Object.values(m).forEach(p => Object.values(p).forEach(l => l.sort((a, b) => (a.date + (a.at || '')).localeCompare(b.date + (b.at || '')))));
    return m;
  };
  const fallDates = pid => S().all('care_records').filter(r => r.patientId === pid && r.type === 'incident' && /ล้ม/.test((r.title || '') + (r.detail || ''))).map(r => r.date)
    .concat(S().all('emergencies').filter(x => x.patientId === pid && /หกล้ม/.test(x.type || '')).map(x => x.date)).sort();
  /* สถานะรอบประเมิน: none = ยังไม่เคย · due = ถึงรอบ/เลยรอบ · soon = ภายใน 7 วัน · ok */
  C.assessStatus = (pid, scale, idx) => {
    const l = ((idx || C.assessIndex())[pid] || {})[scale] || [], last = l[l.length - 1] || null, today = F().today();
    if (!last) return { last: null, prev: null, state: 'none', due: today, reason: 'ยังไม่เคยประเมิน' };
    const lv = C.scaleLevel(scale, last.score);
    let due = F().addDays(last.date, C.assessDays(scale, lv.risk)), reason = '';
    if (scale === 'morse') { const f = fallDates(pid).filter(d => d > last.date)[0]; if (f && f < due) { due = f; reason = `หกล้มเมื่อ ${F().date(f)}`; } }
    const left = F().daysBetween(today, due);
    return { last, prev: l[l.length - 2] || null, level: lv, due, left, reason, state: left <= 0 ? 'due' : left <= 7 ? 'soon' : 'ok' };
  };
  C.assessRows = ids => {
    const idx = C.assessIndex();
    return S().all('patients').filter(p => C.isResident(p) && inIds(ids, p.branchId)).map(p => {
      const st = {}; C.SCALE_KEYS.forEach(k => { st[k] = C.assessStatus(p.id, k, idx); });
      const all = Object.values(st);
      return { id: p.id, patient: p, st, need: all.filter(x => x.state === 'none' || x.state === 'due').length, high: C.SCALE_KEYS.filter(k => st[k].level && st[k].level.risk === 'high') };
    });
  };
  /* ระดับในทะเบียนที่ตรงกับคะแนน ADL (เป็นข้อเสนอ ไม่เปลี่ยนให้อัตโนมัติ เพราะระดับนี้ผูกกับแพ็กเกจและค่าบริการ) */
  C.careLevelFromAdl = score => score <= 4 ? 'ติดเตียง' : score <= 11 ? 'ช่วยเหลือบางส่วน' : 'ช่วยเหลือตัวเองได้';

  const needHealth = () => { if (!E.auth.can('care', 'edit') || !E.auth.canViewHealth()) fail('บทบาทนี้ไม่มีสิทธิ์บันทึกข้อมูลสุขภาพ'); };
  const inBranch = id => { if (!E.auth.isHQ() && (E.auth.user() || {}).branchId !== id) fail('บันทึกได้เฉพาะสาขาของตนเอง'); };

  V.saveAssessment = ({ patientId, scale, answers, date, note }) => {
    needHealth();
    const p = S().get('patients', patientId), sc = SC[scale];
    if (!p) fail('กรุณาเลือกผู้สูงอายุ');
    if (!sc) fail('ไม่พบแบบประเมิน');
    inBranch(p.branchId);
    if (!F().isValidDate(date)) fail('วันที่ไม่ถูกต้อง');
    if (date > F().today()) fail('ประเมินล่วงหน้าไม่ได้');
    const a = sc.items.map((it, i) => { const n = answers && answers[i]; if (n == null || n === '' || !it[2][n]) fail(`ยังไม่ได้ตอบข้อ "${it[1]}"`); return Number(n); });
    const score = C.scaleScore(scale, a), lv = C.scaleLevel(scale, score), u = E.auth.user() || {};
    return S().insert('assessments', { patientId, branchId: p.branchId, scale, date, at: F().nowTime(), a, score, note: (note || '').trim(), staffId: u.staffId || '', by: me() },
      { summary: `ประเมิน ${sc.short}: ${F().personName(p)} ได้ ${score}/${sc.max} — ${lv.text}` });
  };
  /* บันทึกผิด: ไม่ลบทิ้ง แต่ทำเครื่องหมายยกเลิกพร้อมเหตุผล */
  V.voidAssessment = (id, reason) => {
    needHealth();
    const x = S().get('assessments', id);
    if (!x || x.voided) fail('รายการนี้ถูกยกเลิกไปแล้ว');
    inBranch(x.branchId);
    if (x.by !== me() && E.auth.role() === 'staff') fail('ยกเลิกได้เฉพาะผู้ประเมินหรือผู้จัดการ');
    if (!String(reason || '').trim()) fail('กรุณาระบุเหตุผล');
    return S().update('assessments', id, { voided: true, voidReason: reason.trim(), voidBy: me() }, { summary: `ยกเลิกผลประเมิน ${SC[x.scale].short} ${F().date(x.date)}: ${pname(x.patientId)} — ${reason.trim()}` });
  };

  /* ================= ใบส่งเวร ================= */
  C.prevShift = cs => { const i = C.SHIFTS.indexOf(cs.shift); return i ? { date: cs.date, shift: C.SHIFTS[i - 1] } : { date: F().addDays(cs.date, -1), shift: 'night' }; };
  C.nextShift = cs => { const i = C.SHIFTS.indexOf(cs.shift); return i < 2 ? { date: cs.date, shift: C.SHIFTS[i + 1] } : { date: F().addDays(cs.date, 1), shift: 'morning' }; };
  C.shiftLabel = x => `เวร${F().statusText('shiftType', x.shift)} ${F().date(x.date)}`;
  const FLAG = { sys: 'ความดัน', dia: 'ความดัน', temp: 'อุณหภูมิ', pulse: 'ชีพจร', spo2: 'ออกซิเจน' };
  const TONE_ORDER = { danger: 0, warn: 1, info: 2 };
  /* สรุปเหตุการณ์ของกะจากข้อมูลจริง (ยังไม่บันทึก) */
  C.handoverData = (branchId, date, shift, now = new Date()) => {
    const Fm = F(), r = C.shiftRange(date, shift), ids = [branchId], pts = {}, add = (pid, tone, k, t) => { (pts[pid] = pts[pid] || []).push({ tone, k, t }); };
    const days = [...new Set([date, Fm.toISO(r.end)])], st = { medAll: 0, medDone: 0, taskAll: 0, taskDone: 0, left: 0 };
    const inR = (d, t) => { const x = C.at(d, t || '00:00'); return x >= r.start && x < r.end; };
    days.forEach(d => {
      C.doses(d, ids).forEach(x => {
        if (!x.patient || !inR(d, x.time)) return;
        st.medAll++;
        if (x.admin) { st.medDone++; if (x.admin.status !== 'given') add(x.patient.id, x.admin.status === 'missed' ? 'danger' : 'warn', 'med', `${x.time} ${x.order.name} — ${Fm.statusText('medAdminStatus', x.admin.status)}${x.admin.reason ? ` (${x.admin.reason})` : ''}`); }
        else if (C.at(d, x.time) <= now) add(x.patient.id, 'danger', 'med', `${x.time} ${x.order.name} — ยังไม่ได้บันทึกการให้ยา`);
        else st.left++;
      });
      C.careTasks(d, ids).forEach(x => {
        if (!inR(d, x.time)) return;
        st.taskAll++;
        if (x.record) st.taskDone++;
        else if (C.at(d, x.time) <= now) add(x.patient.id, 'warn', 'task', `${x.time} ${x.plan.task} — ยังไม่ได้บันทึก`);
        else st.left++;
      });
    });
    S().all('vitals').forEach(v => {
      if (v.branchId !== branchId || !inR(v.at.slice(0, 10), v.at.slice(11, 16))) return;
      const f = [...new Set(C.vitalFlags(v).map(k => FLAG[k]))]; if (!f.length) return;
      const val = f.map(n => n === 'ความดัน' ? `ความดัน ${v.sys}/${v.dia}` : n === 'อุณหภูมิ' ? `ไข้/อุณหภูมิ ${v.temp}°C` : n === 'ชีพจร' ? `ชีพจร ${v.pulse}` : `ออกซิเจน ${v.spo2}%`).join(', ');
      add(v.patientId, 'danger', 'vital', `${v.at.slice(11, 16)} ${val} — ผิดปกติ`);
    });
    const linked = new Set(), ems = S().all('emergencies').filter(x => x.branchId === branchId);
    ems.forEach(x => { linked.add(x.careRecordId); linked.add(x.referralRecordId); });
    ems.forEach(x => {
      const t = (x.at || '').slice(11, 16); if (!x.patientId || !inR(x.date, t)) return;
      add(x.patientId, 'danger', 'incident', `${t} เหตุฉุกเฉิน: ${x.type}${x.description ? ' — ' + x.description : ''}${x.status === 'closed' ? '' : ' (ยังไม่ปิดเหตุ)'}`);
    });
    S().all('care_records').forEach(x => {
      if (x.branchId !== branchId || !inR(x.date, x.time) || linked.has(x.id)) return;
      if (x.type === 'incident' || x.type === 'referral') add(x.patientId, 'danger', 'incident', `${x.time} ${x.title}${x.action ? ' — ' + x.action : x.detail ? ' — ' + x.detail : ''}`);
      else if (x.type === 'meal' && ['little', 'none'].includes(x.portion)) add(x.patientId, 'warn', 'meal', `${x.time} ${Fm.labels.mealType[x.meal] || 'อาหาร'} — ${Fm.statusText('portion', x.portion)}`);
    });
    const res = S().all('patients').filter(p => p.branchId === branchId && C.isResident(p)), idx = C.assessIndex();
    const high = { braden: 0, morse: 0 };
    res.forEach(p => ['braden', 'morse'].forEach(k => { const x = C.assessStatus(p.id, k, idx); if (x.level && x.level.risk === 'high') { high[k]++; if (pts[p.id]) add(p.id, 'info', 'risk', `${SC[k].short} ${x.last.score} — ${x.level.text}`); } }));
    const list = Object.entries(pts).map(([pid, lines]) => ({ pid, lines: lines.sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone] || a.t.localeCompare(b.t)) }))
      .sort((a, b) => TONE_ORDER[a.lines[0].tone] - TONE_ORDER[b.lines[0].tone] || b.lines.length - a.lines.length || pname(a.pid).localeCompare(pname(b.pid), 'th'));
    return { census: { total: res.length, admitted: res.filter(p => p.status === 'admitted').length, leave: res.filter(p => p.status === 'home_leave').length }, st, high, pts: list };
  };
  C.handoverOf = (branchId, date, shift) => S().first('handovers', h => h.branchId === branchId && h.date === date && h.shift === shift);

  V.sendHandover = ({ branchId, date, shift, note, notes }) => {
    needHealth(); inBranch(branchId);
    if (!S().get('branches', branchId)) fail('กรุณาเลือกสาขา');
    const r = C.shiftRange(date, shift), now = new Date();
    if (!r) fail('ไม่พบกะ');
    if (r.start > now) fail('กะนี้ยังไม่เริ่ม ส่งเวรล่วงหน้าไม่ได้');
    const old = C.handoverOf(branchId, date, shift);
    if (old && old.status === 'received') fail('มีผู้รับเวรแล้ว แก้ไขใบส่งเวรไม่ได้');
    const d = C.handoverData(branchId, date, shift, now), nt = {};
    Object.entries(notes || {}).forEach(([k, v]) => { if (String(v || '').trim()) nt[k] = String(v).trim(); });
    // คนที่มีหมายเหตุแต่ไม่มีรายการอัตโนมัติ ต้องอยู่ในใบด้วย
    Object.keys(nt).forEach(pid => { if (!d.pts.some(x => x.pid === pid)) d.pts.push({ pid, lines: [] }); });
    const u = E.auth.user() || {}, rec = { branchId, date, shift, status: 'sent', data: d, note: (note || '').trim(), notes: nt, sentBy: me(), sentById: u.id || '', sentAt: now.toISOString() };
    const sum = `${old ? 'แก้ไข' : 'ส่ง'}ใบส่งเวร ${C.shiftLabel(rec)} ${(S().get('branches', branchId) || {}).name}: ต้องติดตาม ${d.pts.length} คน`;
    return old ? S().update('handovers', old.id, rec, { summary: sum }) : S().insert('handovers', rec, { summary: sum });
  };
  V.receiveHandover = (id, ack) => {
    needHealth();
    const h = S().get('handovers', id); if (!h) fail('ไม่พบใบส่งเวร');
    inBranch(h.branchId);
    if (h.status === 'received') fail('ใบนี้มีผู้รับเวรแล้ว');
    const u = E.auth.user() || {};
    if (h.sentById && h.sentById === u.id) fail('ผู้ส่งเวรกับผู้รับเวรต้องเป็นคนละคน');
    return S().update('handovers', id, { status: 'received', receivedBy: me(), receivedById: u.id || '', receivedAt: new Date().toISOString(), ack: (ack || '').trim() }, { summary: `รับเวร ${C.shiftLabel(h)} จาก ${h.sentBy}` });
  };

  /* ================= รายงานให้ญาติ ================= */
  const avg = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
  C.familyData = (patientId, to) => {
    const Fm = F(), from = Fm.addDays(to, -6), p = S().get('patients', patientId);
    const inW = d => d >= from && d <= to, days = Array.from({ length: 7 }, (_, i) => Fm.addDays(from, i));
    const recs = S().all('care_records').filter(r => r.patientId === patientId && inW(r.date));
    const meals = recs.filter(r => r.type === 'meal'), good = r => ['all', 'most', 'tube'].includes(r.portion);
    const vit = S().all('vitals').filter(v => v.patientId === patientId && inW(v.at.slice(0, 10))).sort((a, b) => a.at.localeCompare(b.at));
    const num = k => vit.map(v => v[k]).filter(x => x != null);
    const w = S().all('vitals').filter(v => v.patientId === patientId && v.weight != null && v.at.slice(0, 10) <= to).sort((a, b) => a.at.localeCompare(b.at));
    const linked = new Set(), ems = S().all('emergencies').filter(x => x.patientId === patientId && inW(x.date));
    ems.forEach(x => { linked.add(x.careRecordId); linked.add(x.referralRecordId); });
    return {
      from, to, name: Fm.personName(p),
      meals: { n: meals.length, good: meals.filter(good).length, days: days.map(d => { const l = meals.filter(r => r.date === d); return { d, n: l.length, good: l.filter(good).length }; }) },
      vitals: { n: vit.length, sys: avg(num('sys')), dia: avg(num('dia')), pulse: avg(num('pulse')), temp: avg(num('temp')), spo2: avg(num('spo2')), bad: vit.filter(v => C.vitalFlags(v).length).length },
      weight: w.length ? { v: w[w.length - 1].weight, d: w[w.length - 1].at.slice(0, 10), prev: w.length > 1 ? w[w.length - 2].weight : null } : null,
      acts: recs.filter(r => r.type === 'activity').sort((a, b) => a.date.localeCompare(b.date)).map(r => ({ d: r.date, t: r.title })),
      care: recs.filter(r => r.type === 'task' || r.type === 'care').length,
      incidents: ems.map(x => ({ d: x.date, t: x.type, a: x.result || x.firstAid || '' })).concat(recs.filter(r => ['incident', 'referral'].includes(r.type) && !linked.has(r.id)).map(r => ({ d: r.date, t: r.title, a: r.action || r.result || r.detail || '' }))).sort((a, b) => a.d.localeCompare(b.d)),
      daysWith: days.filter(d => recs.some(r => r.date === d) || vit.some(v => v.at.slice(0, 10) === d)).length
    };
  };
  /* ข้อความเปิดรายงานที่ร่างให้จากข้อมูลจริง — ผู้เขียนแก้ไขได้ */
  C.familyDraft = d => {
    const out = [];
    if (d.meals.n) { const p = d.meals.good / d.meals.n; out.push(p >= 0.8 ? 'รับประทานอาหารได้ดีเกือบทุกมื้อ' : p >= 0.5 ? 'รับประทานอาหารได้พอสมควร บางมื้อทานได้น้อย' : 'สัปดาห์นี้รับประทานอาหารได้น้อยลง ทีมกำลังดูแลใกล้ชิด'); }
    if (d.vitals.n) out.push(d.vitals.bad ? `วัดสัญญาณชีพ ${d.vitals.n} ครั้ง มี ${d.vitals.bad} ครั้งที่ค่าอยู่นอกเกณฑ์และทีมเฝ้าติดตามอยู่` : `วัดสัญญาณชีพ ${d.vitals.n} ครั้ง อยู่ในเกณฑ์ทุกครั้ง`);
    if (d.acts.length) out.push('ได้ร่วมกิจกรรม เช่น ' + [...new Set(d.acts.map(a => a.t))].slice(0, 2).join(' และ '));
    return out.length ? `สัปดาห์นี้คุณ${d.name} ${out.join(' · ')}` : '';
  };
  C.familyReports = pid => S().find('family_reports', r => r.patientId === pid).sort((a, b) => b.to.localeCompare(a.to));
  V.FAMILY_PHOTOS = 3;
  V.saveFamilyReport = ({ id, patientId, to, message, photos, incidentMode }) => {
    needHealth();
    const p = S().get('patients', patientId); if (!p) fail('กรุณาเลือกผู้สูงอายุ');
    inBranch(p.branchId);
    if (!p.consent) fail('ยังไม่มีความยินยอม PDPA ของผู้สูงอายุรายนี้ จึงทำรายงานให้ญาติไม่ได้');
    if (!F().isValidDate(to) || to > F().today()) fail('วันสิ้นสุดสัปดาห์ต้องไม่เกินวันนี้');
    if ((photos || []).length > V.FAMILY_PHOTOS) fail(`ใส่รูปได้ไม่เกิน ${V.FAMILY_PHOTOS} รูป`);
    const old = id ? S().get('family_reports', id) : null;
    if (old && old.status === 'sent') fail('รายงานที่ส่งแล้วแก้ไขไม่ได้');
    const dup = S().first('family_reports', r => r.patientId === patientId && r.to === to && r.id !== id);
    if (dup) fail('มีรายงานของสัปดาห์นี้แล้ว เปิดฉบับเดิมเพื่อแก้ไข');
    const data = C.familyData(patientId, to);
    if (!data.daysWith) fail('ไม่มีบันทึกการดูแลในช่วงนี้');
    if (data.incidents.length && !['show', 'called'].includes(incidentMode)) fail('สัปดาห์นี้มีเหตุผิดปกติ กรุณาเลือกว่าจะแจ้งญาติอย่างไร');
    const rec = { patientId, branchId: p.branchId, from: data.from, to, message: (message || '').trim(), photos: photos || [], incidentMode: data.incidents.length ? incidentMode : '', data, status: 'draft', by: me() };
    const sum = `${old ? 'แก้ไข' : 'สร้าง'}รายงานให้ญาติ ${F().personName(p)} ${F().date(data.from)}–${F().date(to)}`;
    return old ? S().update('family_reports', id, rec, { summary: sum }) : S().insert('family_reports', rec, { summary: sum });
  };
  /* ระบบไม่ได้ส่งข้อความให้เอง — บันทึกว่าเจ้าหน้าที่ส่งให้ใคร ทางไหน เมื่อไร */
  V.markFamilySent = (id, { sentTo, channel }) => {
    needHealth();
    if (!E.auth.can('patients', 'edit')) fail('ผู้จัดการเป็นผู้ยืนยันการส่งรายงานให้ญาติ');
    const r = S().get('family_reports', id); if (!r) fail('ไม่พบรายงาน');
    inBranch(r.branchId);
    if (r.status === 'sent') fail('รายงานนี้บันทึกว่าส่งแล้ว');
    if (!String(sentTo || '').trim() || !channel) fail('กรุณาระบุผู้รับและช่องทาง');
    return S().update('family_reports', id, { status: 'sent', sentTo: sentTo.trim(), channel, sentAt: new Date().toISOString(), sentBy: me() }, { summary: `บันทึกว่าส่งรายงานให้ญาติแล้ว: ${pname(r.patientId)} → ${sentTo.trim()} (${channel})` });
  };
  V.removeFamilyDraft = id => {
    needHealth();
    const r = S().get('family_reports', id); if (!r) fail('ไม่พบรายงาน');
    inBranch(r.branchId);
    if (r.status === 'sent') fail('รายงานที่ส่งแล้วลบไม่ได้');
    return S().remove('family_reports', id, { summary: `ลบร่างรายงานให้ญาติ ${pname(r.patientId)} ${F().date(r.to)}` });
  };

  /* ================= การแจ้งเตือน ================= */
  const base = C.alerts;
  C.alerts = ids => {
    const out = base(ids), order = { danger: 0, warn: 1, info: 2 };
    if (!E.auth.canViewHealth() || !E.auth.can('care', 'view')) return out;
    const need = C.assessRows(ids).filter(r => r.need);
    if (need.length) out.push({ level: 'warn', title: `ถึงรอบประเมินผู้สูงอายุ ${need.length} คน`, detail: C.SCALE_KEYS.map(k => [SC[k].short, need.filter(r => ['none', 'due'].includes(r.st[k].state)).length]).filter(x => x[1]).map(x => `${x[0]} ${x[1]}`).join(' · '), link: '#/care/assess' });
    const prev = C.prevShift(C.currentShift()), end = C.shiftRange(prev.date, prev.shift).end;
    S().all('branches').filter(b => b.status === 'active' && inIds(ids, b.id)).forEach(b => {
      if (!C.residentsNow(b.id).length) return;
      const h = C.handoverOf(b.id, prev.date, prev.shift), late = Date.now() - end > 30 * 60000;
      if (!h && late) out.push({ level: 'warn', title: `ยังไม่มีใบส่งเวร: ${b.name}`, detail: `${C.shiftLabel(prev)} จบไปแล้วเกิน 30 นาที`, link: '#/care/handover' });
      else if (h && h.status === 'sent') out.push({ level: late ? 'warn' : 'info', title: `ใบส่งเวรรอรับ: ${b.name}`, detail: `${C.shiftLabel(prev)} ต้องติดตาม ${h.data.pts.length} คน`, link: '#/care/handover' });
    });
    return out.sort((a, b) => order[a.level] - order[b.level]);
  };
})(window.ECEMS);
