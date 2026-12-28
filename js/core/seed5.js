/* ECEMS — ข้อมูลตัวอย่างงานพยาบาลต่อยอด: ผลประเมิน ใบส่งเวร รายงานให้ญาติ
 * เพิ่มเฉพาะผู้สูงอายุที่มาจากข้อมูลตัวอย่าง ไม่สร้างผลประเมินให้คนที่ผู้ใช้เพิ่มเอง */
(function (E) {
  'use strict';
  const prev = E.seed.run, DEMO = 'ระบบ (ข้อมูลตัวอย่าง)';
  E.seed.run = () => { prev(); nursing(); E.store.notify('*'); };
  E.seed.needsNursing = () => E.store.hasData() && localStorage.getItem(E.store.PREFIX + 'revenue') !== null && localStorage.getItem(E.store.PREFIX + 'assessments') === null;
  E.seed.nursing = () => { nursing(); E.store.notify('*'); };

  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function nursing() {
    const S = E.store, F = E.fmt, C = E.calc, R = rng(20265), today = F.today();
    const pick = a => a[Math.floor(R() * a.length)], int = (a, b) => a + Math.floor(R() * (b - a + 1));
    let n = 0; const id = p => `${p}-${(++n).toString(36)}-${Math.floor(R() * 1e8).toString(36)}`;
    const res = S.all('patients').filter(p => C.isResident(p) && p.createdBy === DEMO);
    const team = br => S.all('staff').filter(s => s.branchId === br && s.status === 'active' && C.isCarer(s));
    const nurse = br => team(br).filter(s => s.position === 'พยาบาล')[0] || team(br)[0] || {};

    /* ---------- ผลประเมิน 2 รอบต่อแบบ ตามระดับการช่วยเหลือตัวเอง ---------- */
    const BASE = {   // ลำดับตัวเลือกแต่ละข้อ (index)
      'ช่วยเหลือตัวเองได้': { adl: [2, 1, 3, 2, 3, 2, 1, 1, 2, 2], braden: [3, 3, 3, 3, 2, 2], morse: [0, 0, 0, 0, 0, 0], mna: [2, 3, 2, 1, 2, 3] },
      'ช่วยเหลือบางส่วน': { adl: [1, 0, 2, 1, 2, 1, 0, 0, 1, 1], braden: [2, 2, 2, 2, 2, 1], morse: [0, 1, 1, 0, 1, 0], mna: [1, 2, 1, 1, 1, 2] },
      'ติดเตียง': { adl: [0, 0, 1, 0, 0, 0, 0, 0, 0, 0], braden: [1, 1, 0, 1, 1, 0], morse: [0, 1, 0, 0, 0, 0], mna: [1, 1, 0, 1, 1, 1] }
    };
    const out = [];
    const vary = (scale, a) => a.map((x, i) => { if (R() > 0.18) return x; const m = C.SCALES[scale].items[i][2].length - 1; return Math.max(0, Math.min(scale === 'mna' && i === 5 ? 3 : m, x + (R() < 0.5 ? -1 : 1))); });
    res.forEach((p, pi) => {
      const b = BASE[p.careLevel]; if (!b) return;
      const s = nurse(p.branchId), stay = p.admitDate ? Math.max(0, F.daysBetween(p.admitDate, today)) : 60;
      C.SCALE_KEYS.forEach((k, ki) => {
        if (pi % 23 === 7 && k === 'mna') return;                      // บางคนยังไม่เคยประเมิน
        let d2 = Math.min(stay, pi % 11 === 4 ? C.assessDays(k) + int(1, 6) : int(0, 9));   // ส่วนน้อยเลยรอบ
        let a2 = vary(k, b[k]);
        if (k === 'morse' && pi % 9 === 2) a2 = [1, 1, 1, 0, 1, 0];
        const mk = (d, a) => out.push({ id: id('as'), patientId: p.id, branchId: p.branchId, scale: k, date: F.addDays(today, -d), at: `1${ki}:${String(int(0, 59)).padStart(2, '0')}`, a, score: C.scaleScore(k, a), staffId: s.id || '' });
        const d1 = d2 + (k === 'adl' || k === 'mna' ? 60 : 28);
        if (stay >= d1) mk(d1, vary(k, b[k]));
        mk(d2, a2);
      });
    });
    S.replaceAll('assessments', out);

    /* ---------- ใบส่งเวร 3 กะล่าสุดที่จบแล้ว ---------- */
    const hs = [];
    S.all('branches').filter(b => b.status === 'active' && res.some(p => p.branchId === b.id)).forEach((b, bi) => {
      let x = C.prevShift(C.currentShift());
      const t = team(b.id); if (t.length < 2) return;
      for (let i = 0; i < 3; i++) {
        const end = C.shiftRange(x.date, x.shift).end, data = C.handoverData(b.id, x.date, x.shift, end), from = t[(i + 1) % t.length], to = t[(i + 2) % t.length];
        const notes = {}; data.pts.slice(0, 2).forEach(p => { notes[p.pid] = p.lines[0].k === 'vital' ? 'วัดซ้ำอีกครั้งช่วงต้นเวร ถ้ายังผิดปกติให้แจ้งพยาบาล' : pick(['ฝากติดตามต่อเวรหน้า', 'แจ้งพยาบาลแล้ว รอดูอาการ', 'ลองใหม่รอบถัดไปและบันทึกผล']); });
        const wait = i === 0 && bi === 0;                              // สาขาแรก: ใบล่าสุดยังรอรับ
        hs.push(Object.assign({ id: id('ho'), isActive: true, branchId: b.id, date: x.date, shift: x.shift, status: wait ? 'sent' : 'received', data, note: pick(['เหตุการณ์ทั่วไปปกติ', 'ฝากดูรายที่ทานอาหารได้น้อย', 'อุปกรณ์ครบ ไม่มีชำรุดเพิ่ม']), notes,
          sentBy: F.personName(from), sentById: '', sentAt: new Date(end - 10 * 60000).toISOString(), createdAt: new Date().toISOString(), createdBy: DEMO, version: 1 },
        wait ? {} : { receivedBy: F.personName(to), receivedById: '', receivedAt: new Date(+end + 5 * 60000).toISOString(), ack: '' }));
        x = C.prevShift(x);
      }
    });
    S.replaceAll('handovers', hs);

    /* ---------- รายงานให้ญาติ: เติมบันทึกมื้ออาหาร/กิจกรรมย้อนหลังให้ครบสัปดาห์ เฉพาะรายที่มีรายงานตัวอย่าง ---------- */
    const recs = S.all('care_records').slice(), fr = [];
    const demo = S.all('branches').flatMap(b => res.filter(p => p.branchId === b.id && p.status === 'admitted' && p.consent && p.careLevel !== 'ติดเตียง').slice(3, 6));
    demo.forEach(p => {
      for (let d = 2; d <= 7; d++) {
        const date = F.addDays(today, -d); if (p.admitDate && date < p.admitDate) continue;
        [['breakfast', '07:30'], ['lunch', '11:30'], ['dinner', '17:00']].forEach(([meal, t]) => recs.push({ id: id('crf'), patientId: p.id, branchId: p.branchId, type: 'meal', meal, portion: pick(['all', 'all', 'most', 'most', 'half']), date, time: t, at: `${date}T${t}`, staffId: (pick(team(p.branchId)) || {}).id || '' }));
        if (d % 3 === 2) recs.push({ id: id('crf'), patientId: p.id, branchId: p.branchId, type: 'activity', date, time: '10:00', title: pick(['ฝึกเดินรอบสวน', 'กิจกรรมร้องเพลง', 'วาดภาพระบายสี', 'ยืดเหยียดเบา ๆ']), at: `${date}T10:00`, staffId: (pick(team(p.branchId)) || {}).id || '' });
      }
    });
    S.replaceAll('care_records', recs);
    demo.forEach((p, i) => {
      const sent = i % 3 !== 2, to = F.addDays(today, sent ? -1 : 0), data = C.familyData(p.id, to); if (!data.daysWith) return;
      const s = nurse(p.branchId), at = new Date().toISOString();
      fr.push(Object.assign({ id: id('fr'), isActive: true, patientId: p.id, branchId: p.branchId, from: data.from, to, message: C.familyDraft(data), photos: [], incidentMode: data.incidents.length ? 'show' : '', data, status: sent ? 'sent' : 'draft', by: F.personName(s), createdAt: at, createdBy: DEMO, version: 1 },
        sent ? { sentTo: p.emergencyName || 'ญาติ', channel: 'LINE', sentAt: at, sentBy: F.personName(s) } : {}));
    });
    S.replaceAll('family_reports', fr);
    S.audit('seed', 'system', null, `สร้างข้อมูลตัวอย่างงานพยาบาล: ผลประเมิน ${out.length} รายการ ใบส่งเวร ${hs.length} ใบ รายงานให้ญาติ ${fr.length} ฉบับ`);
  }
})(window.ECEMS);
