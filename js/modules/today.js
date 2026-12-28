/* หน้า "งานกะนี้" — รวมรอบให้ยาและงานดูแลของกะปัจจุบัน เรียงตามเวลา กดบันทึกได้ทันที (หน้าแรกของพนักงาน)
 * ใช้ข้อมูลและ service เดียวกับเมนู 4 (ระบบดูแล) และเมนู 5 (ยา) — ไม่มีการเก็บข้อมูลแยก */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const state = { all: null };
  const I = n => E.icon(n);

  /* งานทั้งหมดของกะ: [{ kind:'med'|'care', at:Date, date, time, patient, st:'done'|'late'|'now'|'next', prev:bool, ref }] */
  function collect(cs, ids, patientIds) {
    const C = E.calc, F = E.fmt, r = C.shiftRange(cs.date, cs.shift), out = [];
    const days = [...new Set([cs.date, F.toISO(r.end)])].filter(d => d <= F.today());
    if (!days.includes(F.toISO(r.end)) && F.toISO(r.end) === F.addDays(F.today(), 1) && cs.shift === 'night') days.push(F.toISO(r.end));   // กะดึก: เห็นงานหลังเที่ยงคืนล่วงหน้า
    const canMed = E.auth.can('meds', 'view'), canCare = E.auth.can('care', 'view');
    const push = (kind, date, x) => {
      const at = C.at(date, x.time); if (at >= r.end) return;
      const done = kind === 'med' ? !!x.admin : x.status === 'done', prev = at < r.start;
      if (prev && (done || date !== F.today() || x.status !== 'overdue')) return;      // ก่อนเริ่มกะ: แสดงเฉพาะที่ค้างของวันนี้
      const st = done ? 'done' : x.status === 'overdue' ? 'late' : (x.status === 'due' || at - new Date() <= 60 * 60000) ? 'now' : 'next';
      out.push({ kind, at, date, time: x.time, patient: x.patient, st, prev, ref: x });
    };
    days.forEach(d => {
      if (canMed) C.doses(d, ids, patientIds).forEach(x => x.patient && push('med', d, Object.assign(x, { date: d })));
      if (canCare) C.careTasks(d, ids, patientIds).forEach(x => push('care', d, x));
    });
    return out.sort((a, b) => a.at - b.at || E.fmt.personName(a.patient).localeCompare(E.fmt.personName(b.patient), 'th'));
  }

  function itemHtml(x) {
    const F = E.fmt, d = x.ref;
    if (x.kind === 'med') {
      const hit = E.calc.allergyHit(x.patient, d.order.name);
      return { ic: 'pill', tone: 'rose', t: d.order.name, s: [d.order.dose, d.order.route, d.order.instruction].filter(Boolean).join(' · '), warn: hit ? F.badge('ตรงกับยาที่แพ้', 'danger') : '',
        done: d.admin ? `${F.statusText('medAdminStatus', d.admin.status)} · ${d.admin.by || F.personName(E.store.get('staff', d.admin.staffId)) || ''}` : '' };
    }
    return { ic: 'hand', tone: 'teal', t: d.plan.task, s: 'งานตามแผนการดูแล', warn: '', done: d.record ? `ทำแล้ว ${(d.record.at || '').slice(11, 16)} · ${E.care.who(d.record)}` : '' };
  }

  function cards(list, edit) {
    const F = E.fmt, U = E.ui, wrap = U.h('<div class="sh-list"></div>');
    const groups = new Map();
    list.forEach(x => { const k = x.date + x.time + x.patient.id; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); });
    groups.forEach(g => {
      const p = g[0].patient, late = g.some(x => x.st === 'late');
      const allergy = p.drugAllergies && p.drugAllergies !== 'ไม่มี' && g.some(x => x.kind === 'med') ? F.badge('แพ้ ' + p.drugAllergies, 'danger') : '';
      const c = U.h(`<div class="sh-card${late ? ' late' : ''}"><div class="sh-head"><span class="tm">${esc(g[0].time)}</span><div class="nm"><a href="#/patients/${p.id}">${esc(F.personName(p))}</a><div class="small muted">${esc(E.care.bedOf(p))}</div></div>${allergy}</div></div>`);
      g.forEach(x => {
        const v = itemHtml(x);
        const row = U.h(`<div class="sh-item"><span class="kind ic-${v.tone}">${I(v.ic)}</span><div class="tx"><b>${esc(v.t)}</b><span class="small muted">${esc(x.st === 'done' ? v.done : v.s)}</span> ${v.warn}</div><div class="do"></div></div>`);
        if (edit[x.kind] && x.st !== 'done' && x.date <= F.today()) {
          const ok = U.h(`<button type="button" class="btn primary">${x.kind === 'med' ? 'ให้ยาแล้ว' : 'ทำแล้ว'}</button>`);
          ok.addEventListener('click', () => { ok.disabled = true; x.kind === 'med' ? E.meds.doseForm(x.ref, 'given') : E.care.quickDone(x.ref, x.date); setTimeout(() => { ok.disabled = false; }, 600); });
          row.querySelector('.do').appendChild(ok);
          const no = U.h(`<button type="button" class="btn ghost">${x.kind === 'med' ? 'ไม่ได้ให้' : 'ใส่หมายเหตุ'}</button>`);
          no.addEventListener('click', () => x.kind === 'med' ? E.meds.doseForm(x.ref, 'missed') : E.care.taskForm(x.ref, x.date));
          row.querySelector('.do').appendChild(no);
        } else row.querySelector('.do').remove();
        c.appendChild(row);
      });
      wrap.appendChild(c);
    });
    return wrap;
  }

  function render(el) {
    const F = E.fmt, C = E.calc, U = E.ui, A = E.auth, S = E.store, me = A.user();
    const cs = C.currentShift(), r = C.shiftRange(cs.date, cs.shift), hm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const mineIds = C.myPatientIds(cs.date, cs.shift), hasMine = !!mineIds.length;
    const all = state.all == null ? !hasMine : state.all || !hasMine;
    const list = collect(cs, A.scopeIds(), all ? null : mineIds);
    const inShift = list.filter(x => !x.prev), done = inShift.filter(x => x.st === 'done'), late = list.filter(x => x.st === 'late' && !x.prev), prev = list.filter(x => x.prev), now = list.filter(x => x.st === 'now'), next = list.filter(x => x.st === 'next');
    const edit = { med: A.can('meds', 'edit'), care: A.can('care', 'edit') };
    const pct = inShift.length ? done.length / inShift.length * 100 : 0;
    el.appendChild(U.h(`<div class="sh-top"><div class="sh-ring">${U.ring(pct, inShift.length ? Math.floor(pct) + '%' : '–')}</div>
      <div><h2>งานกะนี้</h2><div class="muted small">เวร${esc(F.statusText('shiftType', cs.shift))} ${hm(r.start)}–${hm(r.end)} · ${F.date(cs.date)} · ${all ? 'ทั้งสาขา' : `ผู้สูงอายุที่คุณดูแล ${mineIds.length} คน`}</div>
        <div class="sh-stats"><span class="badge tone-success">ทำแล้ว ${done.length}/${inShift.length}</span>${late.length ? `<span class="badge tone-danger">เลยเวลา ${late.length}</span>` : ''}${now.length ? `<span class="badge tone-warn">ถึงเวลา ${now.length}</span>` : ''}${prev.length ? `<span class="badge tone-danger">ค้างจากกะก่อน ${prev.length}</span>` : ''}</div></div>
      <div class="sh-quick"></div></div>`));
    const q = el.querySelector('.sh-quick');
    const btn = (label, icon, fn, cls) => { const b = U.h(`<button type="button" class="btn ${cls || ''}">${I(icon)}${esc(label)}</button>`); b.addEventListener('click', fn); q.appendChild(b); };
    if (edit.care) { btn('สัญญาณชีพ', 'pulse', () => E.care.vitalsForm()); btn('บันทึกการดูแล', 'fileCheck', () => E.care.recordForm()); }
    if (edit.care && A.canViewHealth()) btn('ส่งเวร', 'refresh', () => { location.hash = '#/care/handover'; });
    if (A.can('emergency', 'edit')) btn('แจ้งเหตุ', 'ambulance', () => { location.hash = '#/emergency'; }, 'danger');

    if (me.branchId) E.handover.waiting(el, me.branchId);
    if (hasMine) {
      const seg = U.h(`<div class="row" style="margin-bottom:10px"><div class="seg view-seg"><button type="button" class="btn ${all ? '' : 'on'}" aria-pressed="${!all}">ที่ฉันดูแล</button><button type="button" class="btn ${all ? 'on' : ''}" aria-pressed="${all}">ทั้งสาขา</button></div></div>`);
      seg.querySelectorAll('button').forEach((b, i) => b.addEventListener('click', () => { state.all = !!i; E.app.route(); }));
      el.appendChild(seg);
    } else if (me.staffId && A.role() === 'staff') {
      const up = S.all('shifts').filter(x => x.staffId === me.staffId && C.SHIFTS.includes(x.shift) && C.shiftRange(x.date, x.shift).start > new Date()).sort((a, b) => C.shiftRange(a.date, a.shift).start - C.shiftRange(b.date, b.shift).start)[0];
      el.appendChild(U.h(`<div class="alert info" style="margin-bottom:12px">กะนี้คุณไม่มีผู้สูงอายุที่ได้รับมอบหมาย จึงแสดงงานของทั้งสาขา${up ? ` · เวรถัดไปของคุณ: ${esc(F.statusText('shiftType', up.shift))} ${F.date(up.date)}` : ''}</div>`));
    }
    if (!all) el.appendChild(U.h(`<div class="sh-pts">${mineIds.map(id => S.get('patients', id)).filter(Boolean).map(p => `<a class="sh-pt" href="#/patients/${p.id}">${U.avatar(p)}<span>${esc(F.personName(p))}</span></a>`).join('')}</div>`));

    const sec = (cls, icon, title, l) => { if (!l.length) return; el.appendChild(U.h(`<div class="sh-sec ${cls}">${I(icon)}${esc(title)} <span class="badge tone-muted">${l.length}</span></div>`)); el.appendChild(cards(l, edit)); };
    sec('late', 'alert', 'เลยเวลาแล้ว', late);
    sec('now', 'clock', 'ถึงเวลา / ภายใน 1 ชั่วโมง', now);
    sec('late', 'alert', 'ค้างจากกะก่อน', prev);
    if (!late.length && !now.length && !prev.length) el.appendChild(U.h(`<div class="card todo-ok">${I('checkCircle')}<b>${inShift.length ? 'ไม่มีงานค้างตอนนี้' : 'ไม่มีงานตามแผนในกะนี้'}</b>${next.length ? `<span class="small">งานถัดไปเวลา ${esc(next[0].time)} น.</span>` : ''}</div>`));
    const fold = (title, l, open) => {
      if (!l.length) return;
      const d = U.h(`<details class="sh-fold"${open ? ' open' : ''}><summary>${esc(title)} (${l.length})</summary></details>`);
      const fill = () => { if (d.open && d.children.length < 2) d.appendChild(cards(l, edit)); };
      d.addEventListener('toggle', fill); fill(); el.appendChild(d);
    };
    fold('ถัดไปในกะนี้', next, !late.length && !now.length);
    fold('ทำแล้วในกะนี้', done.slice().reverse(), false);
  }

  /* จำนวนงานเลยเวลาของฉัน — ใช้กับป้ายบนเมนูลัด */
  function lateCount() {
    const C = E.calc, cs = C.currentShift(), mine = C.myPatientIds(cs.date, cs.shift);
    return mine.length ? collect(cs, E.auth.scopeIds(), mine).filter(x => x.st === 'late').length : 0;
  }
  E.today = { collect, lateCount };
  E.app.register({ key: 'today', perm: 'care', title: 'งานกะนี้', group: 'ภาพรวม', phase: 2, render });
})(window.ECEMS);
