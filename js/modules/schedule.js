/* เมนู 8 — ตารางเวร: รายเดือน, รายวัน (กำลังคนเทียบผู้สูงอายุ), มอบหมายผู้ดูแลประจำกะ, สลับเวร */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const st = { month: null, date: null, shift: null, who: 'carers' };
  const meStaff = () => (E.auth.user() || {}).staffId || '';

  function shiftPicker(staff, date) {
    const F = E.fmt, U = E.ui, C = E.calc;
    const cur = C.shiftOf(staff.id, date);
    const visits = E.store.all('homecare_visits').filter(v => v.date === date && C.ACTIVE_VISIT.includes(v.status) && (v.staffIds || []).includes(staff.id));
    U.formModal({
      title: `จัดเวร ${F.personName(staff)} — ${F.labels.weekdayFull[F.weekdayOf(date)]} ${F.date(date)}`, size: 'sm',
      intro: visits.length ? `<div class="alert warn small">มีงาน Home Care วันนี้: ${visits.map(v => `${esc(v.code)} ${v.start}–${v.end}`).join(', ')} — ระบบจะไม่ให้จัดเวรที่ชนกัน</div>` : '',
      values: { shift: cur ? cur.shift : '', ot: cur ? !!cur.ot : false },
      fields: [
        { key: 'shift', label: 'กะ', type: 'select', options: [...Object.entries(F.labels.shiftType).map(([value, [label]]) => ({ value, label: label + (E.store.settings().shifts[value] ? ` (${E.store.settings().shifts[value]})` : '') })), { value: '__none', label: '— ลบเวร —' }] },
        { key: 'ot', label: 'เป็นเวร OT (ทำงานล่วงเวลา)', type: 'checkbox' }
      ],
      onSave: v => { E.svc.setShift(staff.id, date, v.shift === '__none' ? '' : v.shift, { ot: v.ot }); U.toast('บันทึกเวรแล้ว'); E.app.route(); }
    });
  }

  /* ---------- รายเดือน ---------- */
  function monthlyTab(el) {
    const S = E.store, F = E.fmt, C = E.calc, U = E.ui, A = E.auth;
    const edit = A.can('schedule', 'edit');
    const br = U.branchOne();
    if (!br) return el.appendChild(U.empty('ไม่มีสาขาที่มีสิทธิ์'));
    const ym = st.month || F.today().slice(0, 7);
    const days = F.daysInMonth(ym), dates = Array.from({ length: days }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`);
    const staff = S.all('staff').filter(s => s.branchId === br && s.status === 'active' && (st.who === 'all' || C.isCarer(s)))
      .sort((a, b) => F.labels.positions.indexOf(a.position) - F.labels.positions.indexOf(b.position) || F.personName(a).localeCompare(F.personName(b), 'th'));
    const idx = {}; S.all('shifts').forEach(x => { if (x.branchId === br && x.date.startsWith(ym)) idx[x.staffId + '|' + x.date] = x; });
    const visitDays = {}; S.all('homecare_visits').forEach(v => { if (v.date.startsWith(ym) && C.ACTIVE_VISIT.includes(v.status)) (v.staffIds || []).forEach(s => { visitDays[s + '|' + v.date] = (visitDays[s + '|' + v.date] || 0) + 1; }); });
    const bar = U.h(`<div class="row" style="margin-bottom:12px"></div>`);
    bar.appendChild(U.branchSelect(() => E.app.route()));
    const mv = n => { const d = new Date(+ym.slice(0, 4), +ym.slice(5) - 1 + n, 1); st.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; E.app.route(); };
    const nav = U.h('<div class="month-nav"><button type="button" class="btn" aria-label="เดือนก่อน">‹</button><button type="button" class="btn" aria-label="เดือนถัดไป">›</button></div>');
    const mi = U.h(`<input type="month" value="${ym}" aria-label="เดือน">`); mi.addEventListener('change', () => { if (!mi.value) return; st.month = mi.value; E.app.route(); }); nav.insertBefore(mi, nav.lastChild);
    nav.firstChild.addEventListener('click', () => mv(-1)); nav.lastChild.addEventListener('click', () => mv(1)); bar.appendChild(nav);
    const who = U.h(`<select><option value="carers">เฉพาะสายดูแล</option><option value="all">พนักงานทั้งหมด</option></select>`); who.value = st.who; who.addEventListener('change', () => { st.who = who.value; E.app.route(); }); bar.appendChild(who);
    bar.appendChild(U.h(`<div class="spacer"></div>`));
    bar.appendChild(U.h(`<div class="legend small ro-key">${Object.entries(F.labels.shiftType).map(([k, [l]]) => `<span><i class="sh-${k}">${F.labels.shiftShort[k]}</i>${l}</span>`).join('')}<span><i class="sh-hc">HC</i>Home Care</span></div>`));
    el.appendChild(bar);
    const today = F.today();
    const res = C.residentsNow(br).length, set = S.settings();
    const need = { morning: Math.ceil(res / set.staffRatioDay), afternoon: Math.ceil(res / set.staffRatioDay), night: Math.ceil(res / set.staffRatioNight) };
    const dayCls = d => `${d === today ? 'today' : ''} ${[0, 6].includes(F.weekdayOf(d)) ? 'wkend' : ''}`;
    let html = `<div class="card roster-box"><table class="tbl roster"><thead><tr><th class="sticky">พนักงาน ${staff.length} คน</th>${dates.map(d => `<th class="center ${dayCls(d)}"><span>${F.labels.weekday[F.weekdayOf(d)]}</span><b>${Number(d.slice(8))}</b></th>`).join('')}<th class="num">วันทำงาน</th></tr></thead><tbody>`;
    // แถวสรุปกำลังคนต่อกะ (เฉพาะสายดูแล) — อยู่บนสุดให้เห็นวันที่คนไม่พอทันที
    const cnt = {}; S.all('shifts').forEach(x => { if (x.branchId === br && x.date.startsWith(ym) && C.isCarer(S.get('staff', x.staffId))) cnt[x.shift + x.date] = (cnt[x.shift + x.date] || 0) + 1; });
    C.SHIFTS.forEach(sh => {
      html += `<tr class="sum"><td class="sticky"><i class="sh-${sh}">${F.labels.shiftShort[sh]}</i>เวร${F.statusText('shiftType', sh)}<small>ต้องการ ${need[sh]} คน</small></td>`;
      dates.forEach(d => { const n = cnt[sh + d] || 0; html += `<td class="center ${dayCls(d)} ${n && n < need[sh] ? 'low' : ''}" ${n && n < need[sh] ? `title="ขาด ${need[sh] - n} คน"` : ''}>${n || '–'}</td>`; });
      html += '<td></td></tr>';
    });
    staff.forEach(s => {
      let work = 0;
      html += `<tr><td class="sticky"><div class="ro-name">${U.avatar(s)}<span><b>${esc(F.personName(s))}</b><small>${esc(s.position)}${s.homecareEnabled ? ' · HC' : ''}</small></span></div></td>`;
      dates.forEach(d => {
        const x = idx[s.id + '|' + d], hc = visitDays[s.id + '|' + d];
        if (x && C.SHIFTS.includes(x.shift)) work++;
        const tip = `${F.personName(s)} · ${F.date(d)}${x ? ' · ' + F.statusText('shiftType', x.shift) + (x.ot ? ' (OT)' : '') : ' · ยังไม่จัดเวร'}${hc ? ` · Home Care ${hc} งาน` : ''}`;
        html += `<td class="center cell ${dayCls(d)} ${edit ? 'clickable' : ''}" data-s="${s.id}" data-d="${d}" title="${esc(tip)}"><span class="sh ${x ? 'sh-' + x.shift : 'none'}">${x ? F.labels.shiftShort[x.shift] + (x.ot ? '+' : '') : ''}${hc ? '<em>HC</em>' : ''}</span></td>`;
      });
      html += `<td class="num"><b>${work}</b></td></tr>`;
    });
    html += '</tbody></table></div>';
    const wrap = U.h(`<div>${html}<p class="small muted">ผู้เข้าพักปัจจุบัน ${res} คน · เกณฑ์ ผู้สูงอายุไม่เกิน ${set.staffRatioDay} คนต่อผู้ดูแล 1 คน (กลางวัน) / ${set.staffRatioNight} คน (กลางคืน) — ช่องสีแดง = คนไม่พอ${edit ? ' · คลิกช่องเพื่อจัดเวร' : ''}</p></div>`);
    if (edit) wrap.querySelectorAll('td.cell').forEach(td => td.addEventListener('click', () => shiftPicker(S.get('staff', td.dataset.s), td.dataset.d)));
    el.appendChild(wrap);
    const box = wrap.querySelector('.roster-box'), th = box.querySelector('th.today');
    if (th) requestAnimationFrame(() => { box.scrollLeft = Math.max(0, th.offsetLeft - box.querySelector('th.sticky').offsetWidth - 3 * th.offsetWidth); });   // เลื่อนให้เห็นวันนี้
    if (edit) {
      const tools = U.h('<div class="row" style="margin-top:10px"><button class="btn">คัดลอกตารางสัปดาห์ก่อนไปสัปดาห์ถัดไป</button></div>');
      tools.querySelector('button').addEventListener('click', () => copyWeek(br));
      el.appendChild(tools);
    }
  }
  function copyWeek(br) {
    const S = E.store, F = E.fmt, U = E.ui;
    U.formModal({
      title: 'คัดลอกตารางเวร 7 วัน', size: 'sm', values: { from: F.addDays(F.today(), -7), to: F.today() },
      intro: '<p class="small muted">คัดลอกเวรของทุกคนในสาขาจากช่วง 7 วันต้นทางไปยัง 7 วันปลายทาง (ทับของเดิม) — วันที่มีงาน Home Care ชนจะถูกข้าม</p>',
      fields: [{ key: 'from', label: 'วันเริ่มต้นต้นทาง', type: 'date', required: true }, { key: 'to', label: 'วันเริ่มต้นปลายทาง', type: 'date', required: true }],
      validate: v => v.to <= v.from ? { to: 'ปลายทางต้องอยู่หลังต้นทาง' } : {},
      onSave: v => {
        let n = 0, skip = 0;
        for (let i = 0; i < 7; i++) {
          const src = F.addDays(v.from, i), dst = F.addDays(v.to, i);
          S.all('shifts').filter(x => x.branchId === br && x.date === src).forEach(x => { try { E.svc.setShift(x.staffId, dst, x.shift, { silent: true, ot: x.ot }); n++; } catch (e) { skip++; } });
        }
        S.notify('shifts'); S.audit('copy', 'shifts', null, `คัดลอกตารางเวร ${F.date(v.from)} → ${F.date(v.to)} (${n} รายการ, ข้าม ${skip})`);
        U.toast(`คัดลอกแล้ว ${n} รายการ${skip ? ` · ข้าม ${skip} (ชนงาน Home Care)` : ''}`); E.app.route();
      }
    });
  }

  /* ---------- รายวัน ---------- */
  function dailyTab(el) {
    const S = E.store, F = E.fmt, C = E.calc, U = E.ui;
    const br = U.branchOne(); if (!br) return;
    const date = st.date || F.today();
    const bar = U.h('<div class="row" style="margin-bottom:12px"></div>');
    bar.appendChild(U.branchSelect(() => E.app.route()));
    const di = U.h(`<input type="date" value="${date}">`); di.addEventListener('change', () => { st.date = di.value; E.app.route(); }); bar.appendChild(di);
    el.appendChild(bar);
    const rows = C.SHIFTS.map(sh => C.staffing([br], date, sh)[0]).filter(Boolean);
    const grid = U.h('<div class="grid grid-3"></div>');
    C.SHIFTS.forEach((sh, i) => {
      const r = rows[i] || { carers: 0, residents: 0, limit: 0, ok: true, need: 0 };
      const all = S.all('shifts').filter(x => x.branchId === br && x.date === date && x.shift === sh).map(x => S.get('staff', x.staffId)).filter(Boolean);
      const hc = all.filter(s => C.visitsInShift(s.id, date, sh).length);
      const card = U.h(`<div class="card card-pad"><div class="row"><h3>เวร${F.statusText('shiftType', sh)}</h3><span class="small muted">${esc(S.settings().shifts[sh])}</span><div class="spacer"></div>${r.ok ? F.badge('กำลังคนเพียงพอ', 'success') : F.badge(`ขาด ${r.need} คน`, 'danger')}</div>
        <div class="kv" style="margin-top:8px"><dt>ผู้ดูแลในศูนย์</dt><dd><b>${r.carers}</b> คน</dd><dt>ผู้เข้าพัก</dt><dd>${r.residents} คน</dd><dt>สัดส่วน</dt><dd>${r.ratio ? '1 : ' + F.round2(r.ratio) : '–'} (เกณฑ์ไม่เกิน 1 : ${r.limit})</dd></div>
        <div class="small" style="margin-top:8px">${all.length ? all.map(s => `<div>${esc(F.personName(s))} <span class="muted">· ${esc(s.position)}</span>${hc.includes(s) ? ' ' + F.badge('ออกงาน Home Care', 'teal') : ''}</div>`).join('') : '<span class="muted">ยังไม่มีพนักงานในเวรนี้</span>'}</div></div>`);
      grid.appendChild(card);
    });
    el.appendChild(grid);
    const off = S.all('shifts').filter(x => x.branchId === br && x.date === date && ['off', 'leave'].includes(x.shift)).map(x => S.get('staff', x.staffId)).filter(Boolean);
    el.appendChild(U.h(`<p class="small muted" style="margin-top:12px">หยุด/ลา: ${off.length ? off.map(s => esc(F.personName(s))).join(', ') : '–'}</p>`));
  }

  /* ---------- มอบหมายผู้ดูแลประจำกะ ---------- */
  function assignTab(el) {
    const S = E.store, F = E.fmt, C = E.calc, U = E.ui, A = E.auth;
    const edit = A.can('schedule', 'edit');
    const br = U.branchOne(); if (!br) return;
    const cs = C.currentShift();
    const date = st.date || cs.date, shift = st.shift || cs.shift;
    const bar = U.h('<div class="row" style="margin-bottom:12px"></div>');
    bar.appendChild(U.branchSelect(() => E.app.route()));
    const di = U.h(`<input type="date" value="${date}">`); di.addEventListener('change', () => { st.date = di.value; E.app.route(); }); bar.appendChild(di);
    const si = U.h(`<select>${C.SHIFTS.map(s => `<option value="${s}" ${s === shift ? 'selected' : ''}>เวร${F.statusText('shiftType', s)}</option>`).join('')}</select>`); si.addEventListener('change', () => { st.shift = si.value; E.app.route(); }); bar.appendChild(si);
    bar.appendChild(U.h('<div class="spacer"></div>'));
    if (edit) {
      const b1 = U.h('<button class="btn">จัดอัตโนมัติ</button>');
      b1.addEventListener('click', async () => { if (C.assignments(br, date, shift).length && !(await U.confirm('จัดใหม่ทั้งหมดแทนการมอบหมายเดิมของกะนี้?', { okLabel: 'จัดใหม่' }))) return; try { E.svc.autoAssign(br, date, shift); U.toast('จัดผู้ดูแลแล้ว'); E.app.route(); } catch (e) { U.toast(e.message, 'error'); } });
      const b2 = U.h('<button class="btn">คัดลอกจากวันก่อน</button>');
      b2.addEventListener('click', () => { try { const r = E.svc.copyAssignments(br, F.addDays(date, -1), date, shift); U.toast(`คัดลอก ${r.copied} คน${r.skipped.length ? ` · ข้าม ${r.skipped.join(', ')} (ไม่ได้อยู่เวรนี้)` : ''}`, r.skipped.length ? 'warn' : 'success', 5000); E.app.route(); } catch (e) { U.toast(e.message, 'error'); } });
      bar.append(b1, b2);
    }
    el.appendChild(bar);
    const carers = C.staffOnShift(br, date, shift, true);
    const map = C.assignmentMap(br, date, shift);
    const res = C.residentsNow(br);
    const un = res.filter(p => !map[p.id]);
    if (un.length) el.appendChild(U.h(`<div class="alert warn">ผู้เข้าพักที่ยังไม่มีผู้ดูแลในกะนี้ ${un.length} คน: ${un.map(p => esc(F.personName(p))).join(', ')}</div>`));
    else if (res.length) el.appendChild(U.h('<div class="alert success">ผู้เข้าพักทุกคนมีผู้ดูแลในกะนี้แล้ว</div>'));
    if (!carers.length) { el.appendChild(U.empty('ไม่มีผู้ดูแลในเวรนี้ — จัดตารางเวรก่อนที่แท็บ "ตารางเวรรายเดือน"')); return; }
    const grid = U.h('<div class="grid grid-3"></div>');
    carers.forEach(s => {
      const pts = res.filter(p => map[p.id] === s.id);
      const card = U.h(`<div class="card card-pad"><div class="row"><b>${esc(F.personName(s))}</b><span class="small muted">${esc(s.position)}</span><div class="spacer"></div><span class="badge">${pts.length} คน</span></div>
        <div class="small" style="margin:8px 0">${pts.length ? pts.map(p => `<div>${esc(E.calc.bedLabel(S.get('beds', p.bedId)))} — ${esc(F.personName(p))}</div>`).join('') : '<span class="muted">ยังไม่ได้มอบหมาย</span>'}</div></div>`);
      if (edit) {
        const b = U.h('<button class="btn sm">แก้ไขรายชื่อ</button>');
        b.addEventListener('click', () => editAssign(br, date, shift, s, res, map));
        card.appendChild(b);
      }
      grid.appendChild(card);
    });
    el.appendChild(grid);
  }
  function editAssign(br, date, shift, s, res, map) {
    const S = E.store, F = E.fmt, U = E.ui;
    U.formModal({
      title: `มอบหมายผู้สูงอายุให้ ${F.personName(s)} — เวร${F.statusText('shiftType', shift)} ${F.date(date)}`, size: 'lg', values: {},
      intro: '<p class="small muted">ผู้สูงอายุ 1 คนมีผู้ดูแลหลักได้ 1 คนต่อกะ — ถ้าเลือกคนที่มีผู้ดูแลอยู่แล้ว ระบบจะย้ายมาให้คนนี้</p>',
      fields: [{ key: 'ids', label: 'ผู้สูงอายุ', type: 'custom', render: () => U.h(`<div class="check-list">${res.map(p => { const o = map[p.id] && map[p.id] !== s.id ? S.get('staff', map[p.id]) : null; return `<label class="chk"><input type="checkbox" value="${p.id}" ${map[p.id] === s.id ? 'checked' : ''}> ${esc(E.calc.bedLabel(S.get('beds', p.bedId)))} — ${esc(F.personName(p))}${o ? ` <span class="small muted">(ตอนนี้: ${esc(F.personName(o))})</span>` : ''}</label>`; }).join('')}</div>`), read: el => [...el.querySelectorAll('input:checked')].map(i => i.value) }],
      onSave: v => { E.svc.setAssignment(br, date, shift, s.id, v.ids); U.toast('บันทึกแล้ว'); E.app.route(); }
    });
  }

  /* ---------- สลับเวร ---------- */
  function swapsTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth;
    const edit = A.can('schedule', 'edit');
    const me = meStaff();
    if (edit || me) {
      const b = U.h('<div class="row" style="margin-bottom:10px"><button class="btn primary">+ ขอสลับเวร</button></div>');
      b.querySelector('button').addEventListener('click', () => {
        const br = edit ? U.branchOne() : (S.get('staff', me) || {}).branchId;
        const opts = () => S.all('staff').filter(s => s.branchId === br && s.status === 'active').map(s => ({ value: s.id, label: `${F.personName(s)} (${s.position})` }));
        U.formModal({
          title: 'ขอสลับเวร', size: 'md', values: { requesterId: edit ? '' : me, date: F.addDays(F.today(), 1) },
          fields: v => [
            { key: 'date', label: 'วันที่', type: 'date', required: true, rebuild: true },
            { key: 'requesterId', label: 'ผู้ขอสลับ', type: 'select', required: true, options: opts, readonly: !edit },
            { key: 'receiverId', label: 'สลับกับ', type: 'select', required: true, options: () => opts().filter(o => o.value !== v.requesterId).map(o => { const x = E.calc.shiftOf(o.value, v.date); return Object.assign({}, o, { label: o.label + ' — ' + (x ? F.statusText('shiftType', x.shift) : 'ไม่มีเวร') }); }) },
            { key: 'reason', label: 'เหตุผล', type: 'textarea', required: true }
          ],
          validate: v => v.date < F.today() ? { date: 'ขอสลับย้อนหลังไม่ได้' } : {},
          onSave: v => { E.svc.requestSwap(v); U.toast('ส่งคำขอแล้ว รอผู้จัดการอนุมัติ'); E.app.route(); }
        });
      });
      el.appendChild(b);
    }
    el.appendChild(U.table({
      columns: [
        { key: 'date', label: 'วันที่', render: w => F.date(w.date), sort: w => w.date },
        { key: 'req', label: 'ผู้ขอ', render: w => `${esc(F.personName(S.get('staff', w.requesterId)))}<div class="small muted">เดิม: ${F.statusText('shiftType', w.requesterShift)}</div>`, csv: w => F.personName(S.get('staff', w.requesterId)) },
        { key: 'rec', label: 'สลับกับ', render: w => `${esc(F.personName(S.get('staff', w.receiverId)))}<div class="small muted">เดิม: ${F.statusText('shiftType', w.receiverShift)}</div>`, csv: w => F.personName(S.get('staff', w.receiverId)) },
        { key: 'reason', label: 'เหตุผล' },
        { key: 'status', label: 'สถานะ', render: w => F.statusBadge('approvalStatus', w.status) + (w.decidedBy ? `<div class="small muted">${esc(w.decidedBy)}</div>` : ''), csv: w => F.statusText('approvalStatus', w.status) }
      ],
      rows: () => S.all('shift_swaps').filter(w => A.inScope(w.branchId) && (edit || w.requesterId === me || w.receiverId === me)),
      filters: [{ key: 'status', label: 'สถานะ', options: F.options(F.labels.approvalStatus) }],
      defaultSort: 'date', defaultDir: 'desc', exportName: 'คำขอสลับเวร',
      actions: w => edit && w.status === 'pending' ? [
        { label: 'อนุมัติ', cls: 'primary', onClick: () => { try { E.svc.decideSwap(w.id, true); U.toast('อนุมัติแล้ว — ปรับตารางเวรและการมอบหมายผู้ดูแลให้แล้ว'); E.app.route(); } catch (e) { U.toast(e.message, 'error', 5000); } } },
        { label: 'ไม่อนุมัติ', cls: 'danger', onClick: async () => { const r = await U.promptText('ไม่อนุมัติการสลับเวร', 'เหตุผล', { required: true }); if (r == null) return; E.svc.decideSwap(w.id, false, r); U.toast('บันทึกแล้ว'); E.app.route(); } }
      ] : []
    }));
  }

  function render(el, params) {
    const U = E.ui, F = E.fmt, C = E.calc, S = E.store;
    const sh = S.settings().shifts;
    el.appendChild(U.h(`<div class="page-head"><div><h2>ตารางเวร</h2><div class="sub">เช้า ${esc(sh.morning)} · บ่าย ${esc(sh.afternoon)} · ดึก ${esc(sh.night)} · กะปัจจุบัน: เวร${F.statusText('shiftType', C.currentShift().shift)} · ระบบกันไม่ให้เวรในศูนย์ชนกับงาน Home Care</div></div></div>`));
    el.appendChild(U.tabs([
      { key: 'monthly', label: 'ตารางเวรรายเดือน', render: monthlyTab },
      { key: 'daily', label: 'รายวันและกำลังคน', render: dailyTab },
      { key: 'assign', label: 'มอบหมายผู้ดูแลประจำกะ', render: assignTab },
      { key: 'swaps', label: 'สลับเวร', render: swapsTab }
    ], E.app.pickTab('schedule', params, 'monthly'), k => E.app.setTab('schedule', k)));
  }

  E.app.register({ key: 'schedule', phase: 2, render });
})(window.ECEMS);
