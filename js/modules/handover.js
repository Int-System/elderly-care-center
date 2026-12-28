/* ใบส่งเวร — แท็บในเมนู 4 และแถบแจ้งในหน้า "งานกะนี้" (การสรุปและเงื่อนไขอยู่ใน calc6.js) */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const draft = {};   // หมายเหตุที่พิมพ์ค้างไว้ ต่อสาขา/กะ (อยู่จนกว่าจะส่งหรือรีเฟรชหน้า)
  const st = { branch: null, key: null };
  const IC = { med: 'pill', task: 'hand', vital: 'pulse', incident: 'alert', meal: 'bowl', risk: 'shield' };
  const hm = iso => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const when = iso => `${E.fmt.date(E.fmt.toISO(new Date(iso)))} ${hm(iso)}`;
  const ok = () => E.auth.can('care', 'edit') && E.auth.canViewHealth();

  const statHtml = d => `<div class="ho-stat"><div><span>ผู้เข้าพัก</span><b>${d.census.admitted}</b><small>${d.census.leave ? `กลับบ้านชั่วคราว ${d.census.leave}` : 'อยู่ครบ'}</small></div>
    <div><span>ให้ยา</span><b>${d.st.medDone}/${d.st.medAll}</b><small>บันทึกแล้ว</small></div><div><span>งานดูแล</span><b>${d.st.taskDone}/${d.st.taskAll}</b><small>บันทึกแล้ว</small></div>
    <div><span>ต้องติดตาม</span><b class="${d.pts.length ? 't-warn' : ''}">${d.pts.length}</b><small>คน</small></div><div><span>เสี่ยงสูงในสาขา</span><b>${d.high.braden + d.high.morse}</b><small>แผลกดทับ ${d.high.braden} · หกล้ม ${d.high.morse}</small></div></div>`;
  const lineHtml = l => `<li class="${l.tone}">${E.icon(IC[l.k] || 'clock')}<span>${esc(l.t)}</span></li>`;
  function ptCard(x, note) {
    const p = E.store.get('patients', x.pid);
    return `<div class="card ho-pt" data-pid="${esc(x.pid)}"><div class="ho-pn"><a href="#/patients/${esc(x.pid)}"><b>${esc(E.fmt.personName(p))}</b></a><span class="small muted">${esc(E.care.bedOf(p))}</span></div>${x.lines.length ? `<ul>${x.lines.map(lineHtml).join('')}</ul>` : ''}${note ? `<p class="ho-note">${E.icon('fileCheck')}<span>${esc(note)}</span></p>` : ''}</div>`;
  }

  /* อ่านใบที่ส่งแล้ว */
  function view(id) {
    const S = E.store, U = E.ui, C = E.calc, h = S.get('handovers', id), b = S.get('branches', h.branchId) || {}, u = E.auth.user() || {};
    const foot = [{ label: 'พิมพ์ / PDF', onClick: () => print(h) }, { label: 'ปิด', onClick: m => m.close() }];
    const mine = h.sentById && h.sentById === u.id, can = ok() && h.status === 'sent' && !mine && (E.auth.isHQ() || u.branchId === h.branchId);
    if (can) foot.push({ label: 'รับเวร', cls: 'primary', onClick: m => receive(h, m) });
    U.modal({ title: `ใบส่งเวร — ${C.shiftLabel(h)}`, size: 'xl', footer: foot, body: `<p class="small muted" style="margin-top:0">${esc(b.name)} · ส่งโดย ${esc(h.sentBy)} ${when(h.sentAt)}${h.status === 'received' ? ` · รับโดย ${esc(h.receivedBy)} ${when(h.receivedAt)}` : ''}</p>
      ${h.status === 'sent' ? `<div class="alert ${mine ? 'info' : 'warn'}" style="margin-bottom:12px">${mine ? 'รอเพื่อนร่วมงานในเวรถัดไปกดรับ (ผู้ส่งกดรับเองไม่ได้)' : 'ยังไม่มีผู้รับเวร'}</div>` : ''}${statHtml(h.data)}
      ${h.note ? `<div class="ho-all"><b>เรื่องทั่วไปของเวร</b><p>${esc(h.note)}</p></div>` : ''}<div class="ho-list">${h.data.pts.map(x => ptCard(x, h.notes[x.pid])).join('') || '<p class="muted">ไม่มีผู้สูงอายุที่ต้องติดตามเป็นพิเศษ</p>'}</div>
      ${h.ack ? `<div class="ho-all"><b>ข้อความจากผู้รับเวร</b><p>${esc(h.ack)}</p></div>` : ''}` });
    S.audit('view_health', 'handovers', h.id, `เปิดดูใบส่งเวร ${C.shiftLabel(h)} ${b.name || ''}`);
  }
  function receive(h, m) {
    E.ui.formModal({ title: 'รับเวร', size: 'sm', saveLabel: 'ยืนยันรับเวร', intro: `<p>รับเวรต่อจาก <b>${esc(h.sentBy)}</b> และรับทราบรายการที่ต้องติดตาม ${h.data.pts.length} คน</p>`,
      fields: [{ key: 'ack', label: 'ข้อความถึงผู้ส่ง (ถ้ามี)', type: 'textarea', full: true, rows: 2 }],
      onSave: v => { E.svc.receiveHandover(h.id, v.ack); if (m) m.close(); E.ui.toast('รับเวรแล้ว'); E.app.route(); } });
  }
  function print(h) {
    const S = E.store, b = S.get('branches', h.branchId) || {}, d = h.data;
    E.ui.printDoc('ใบส่งเวร', `<h1>ใบส่งเวร — ${esc(E.calc.shiftLabel(h))}</h1><p class="muted">${esc(b.name)} · ผู้เข้าพัก ${d.census.admitted} คน · ให้ยา ${d.st.medDone}/${d.st.medAll} · งานดูแล ${d.st.taskDone}/${d.st.taskAll}</p>
      ${h.note ? `<p><b>เรื่องทั่วไป:</b> ${esc(h.note)}</p>` : ''}<table><thead><tr><th style="width:24%">ผู้สูงอายุ</th><th>เหตุการณ์ในเวร</th><th style="width:28%">ฝากติดตาม</th></tr></thead><tbody>
      ${d.pts.map(x => { const p = S.get('patients', x.pid); return `<tr><td><b>${esc(E.fmt.personName(p))}</b><br>${esc(E.care.bedOf(p))}</td><td>${x.lines.map(l => esc(l.t)).join('<br>')}</td><td>${esc(h.notes[x.pid] || '')}</td></tr>`; }).join('') || '<tr><td colspan="3">ไม่มีรายการที่ต้องติดตาม</td></tr>'}</tbody></table>
      <div class="sign"><div>ผู้ส่งเวร<br>${esc(h.sentBy)}<br>${when(h.sentAt)}</div><div>ผู้รับเวร<br>${esc(h.receivedBy || '................................')}<br>${h.receivedAt ? when(h.receivedAt) : ''}</div></div>`);
  }

  /* กะที่ส่งได้ตอนนี้: กะก่อน (ถ้ายังไม่มีผู้รับ) และกะปัจจุบัน */
  function writer(el, branchId) {
    const C = E.calc, U = E.ui, S = E.store, F = E.fmt, cur = C.currentShift(), prev = C.prevShift(cur);
    const opts = [prev, cur].map(x => Object.assign({ h: C.handoverOf(branchId, x.date, x.shift), k: `${x.date}|${x.shift}` }, x)).filter(x => !x.h || x.h.status !== 'received');
    if (!opts.length) return;
    const sel = opts.find(x => x.k === st.key) || opts.find(x => x.k === `${cur.date}|${cur.shift}`) || opts[0], key = branchId + '|' + sel.k;
    const d = C.handoverData(branchId, sel.date, sel.shift), old = sel.h;
    const dr = draft[key] = draft[key] || { note: old ? old.note : '', notes: Object.assign({}, old ? old.notes : {}), extra: old ? old.data.pts.filter(x => !x.lines.length).map(x => x.pid) : [] };
    dr.extra.forEach(pid => { if (!d.pts.some(x => x.pid === pid)) d.pts.push({ pid, lines: [] }); });
    const end = C.shiftRange(sel.date, sel.shift).end, mins = Math.round((end - Date.now()) / 60000);
    const box = U.h(`<section class="card card-pad ho-write"><div class="ho-top"><div><h3>${old ? 'แก้ไขใบส่งเวร' : 'เขียนใบส่งเวร'}</h3><p class="small muted">ระบบสรุปจากที่บันทึกไว้ในเวรนี้ เติมสิ่งที่อยากฝากแล้วกดส่ง</p></div><div class="seg view-seg">${opts.map(x => `<button type="button" class="btn ${x.k === sel.k ? 'on' : ''}" data-k="${x.k}" aria-pressed="${x.k === sel.k}">${esc(C.shiftLabel(x))}</button>`).join('')}</div></div>
      ${statHtml(d)}${mins > 60 ? `<div class="alert info">เวรนี้จบอีกประมาณ ${Math.round(mins / 60)} ชั่วโมง และยังมีงานที่ยังไม่ถึงเวลา ${d.st.left} รายการ ถ้าส่งตอนนี้ กลับมาส่งใหม่ก่อนจบเวรได้</div>` : ''}
      <label class="lbl" for="ho-note">เรื่องทั่วไปของเวร</label><textarea id="ho-note" rows="2" placeholder="เช่น อุปกรณ์เสีย ญาติจะมาเยี่ยม เตรียมรับผู้เข้าพักใหม่">${esc(dr.note)}</textarea>
      <div class="ho-list"></div><div class="row ho-act"><select id="ho-add" aria-label="เพิ่มผู้สูงอายุ"><option value="">+ เพิ่มผู้สูงอายุที่อยากฝาก</option>${C.residentsNow(branchId).filter(p => !d.pts.some(x => x.pid === p.id)).sort((a, b) => F.personName(a).localeCompare(F.personName(b), 'th')).map(p => `<option value="${p.id}">${esc(F.personName(p))} — ${esc(E.care.bedOf(p))}</option>`).join('')}</select><span class="spacer"></span><button type="button" class="btn primary" id="ho-send">${old ? 'ส่งใบที่แก้ไข' : 'ส่งเวร'}</button></div></section>`);
    const list = box.querySelector('.ho-list');
    d.pts.forEach(x => {
      const c = U.h(ptCard(x)), t = U.h(`<input type="text" placeholder="ฝากติดตาม…" aria-label="ฝากติดตาม ${esc(F.personName(S.get('patients', x.pid)))}">`);
      t.value = dr.notes[x.pid] || ''; t.addEventListener('input', () => { dr.notes[x.pid] = t.value; }); c.appendChild(t); list.appendChild(c);
    });
    if (!d.pts.length) list.appendChild(U.h('<p class="muted">ไม่มีรายการที่ต้องติดตามจากบันทึกในเวรนี้</p>'));
    box.querySelector('#ho-note').addEventListener('input', ev => { dr.note = ev.target.value; });
    box.querySelectorAll('.seg .btn').forEach(b => b.addEventListener('click', () => { st.key = b.dataset.k; E.app.route(); }));
    box.querySelector('#ho-add').addEventListener('change', ev => { if (ev.target.value) { dr.extra.push(ev.target.value); E.app.route(); } });
    box.querySelector('#ho-send').addEventListener('click', async () => {
      const od = d.pts.filter(x => x.lines.some(l => /ยังไม่ได้บันทึก/.test(l.t))).length;
      if (od && !(await U.confirm(`ยังมีงานหรือยาที่ไม่ได้บันทึกของผู้สูงอายุ ${od} คน รายการเหล่านี้จะอยู่ในใบส่งเวรให้เวรถัดไปติดตาม`, { title: 'ส่งเวรทั้งที่ยังมีงานค้าง?', okLabel: 'ส่งเวร' }))) return;
      try { E.svc.sendHandover({ branchId, date: sel.date, shift: sel.shift, note: dr.note, notes: dr.notes }); delete draft[key]; U.toast('ส่งเวรแล้ว รอเวรถัดไปกดรับ'); E.app.route(); } catch (e) { U.toast(e.message, 'error', 5000); }
    });
    el.appendChild(box);
  }

  function tab(el) {
    const C = E.calc, U = E.ui, S = E.store, F = E.fmt, brs = E.auth.scopedBranches().filter(b => b.status === 'active');
    if (!brs.length) { el.appendChild(U.empty('ไม่มีสาขาที่เปิดใช้งาน')); return; }
    if (!brs.some(b => b.id === st.branch)) st.branch = brs[0].id;
    if (brs.length > 1) {
      const s = U.h(`<div class="row" style="margin-bottom:12px"><label class="lbl" style="margin:0">สาขา</label><select style="width:auto" aria-label="สาขาของใบส่งเวร">${brs.map(b => `<option value="${b.id}" ${b.id === st.branch ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>`);
      s.querySelector('select').addEventListener('change', ev => { st.branch = ev.target.value; st.key = null; E.app.route(); }); el.appendChild(s);
    }
    waiting(el, st.branch);
    if (ok()) writer(el, st.branch);
    el.appendChild(U.h('<h3 style="margin:20px 0 8px">ใบส่งเวรที่ผ่านมา</h3>'));
    const order = { morning: 1, afternoon: 2, night: 3 };
    el.appendChild(U.table({
      columns: [
        { key: 'date', label: 'เวร', render: h => esc(C.shiftLabel(h)), sort: h => h.date + order[h.shift] },
        { key: 'n', label: 'ต้องติดตาม', align: 'right', render: h => h.data.pts.length + ' คน', sort: h => h.data.pts.length },
        { key: 'by', label: 'ผู้ส่ง', render: h => `${esc(h.sentBy)}<div class="small muted">${when(h.sentAt)}</div>`, csv: h => h.sentBy },
        { key: 'rc', label: 'ผู้รับ', render: h => h.receivedBy ? `${esc(h.receivedBy)}<div class="small muted">${when(h.receivedAt)}</div>` : '–', csv: h => h.receivedBy || '' },
        { key: 'status', label: 'สถานะ', render: h => h.status === 'received' ? F.badge('รับเวรแล้ว', 'success') : F.badge('รอรับเวร', 'warn') }
      ],
      rows: () => S.find('handovers', h => h.branchId === st.branch), defaultSort: 'date', defaultDir: 'desc', pageSize: 10, onRowClick: h => view(h.id), actions: h => [{ label: 'เปิดดู', onClick: () => view(h.id) }], exportName: 'ใบส่งเวร', emptyText: 'ยังไม่มีใบส่งเวร'
    }));
  }
  /* แถบ "มีใบส่งเวรรอรับ" ของกะก่อนหน้า */
  function waiting(el, branchId) {
    if (!ok()) return;
    const C = E.calc, prev = C.prevShift(C.currentShift()), h = C.handoverOf(branchId, prev.date, prev.shift);
    if (!h || h.status !== 'sent') return;
    const x = E.ui.h(`<div class="card ho-wait">${E.icon('refresh')}<div><b>ใบส่งเวรรอรับ — ${esc(C.shiftLabel(h))}</b><span class="small muted">จาก ${esc(h.sentBy)} · ต้องติดตาม ${h.data.pts.length} คน</span></div><button type="button" class="btn primary">เปิดอ่านและรับเวร</button></div>`);
    x.querySelector('button').addEventListener('click', () => view(h.id)); el.appendChild(x);
  }
  E.handover = { tab, view, waiting };
})(window.ECEMS);
