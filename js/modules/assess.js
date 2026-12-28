/* แบบประเมินมาตรฐาน: ADL, Braden, Morse, MNA — แท็บในเมนู 4, แท็บและการ์ดในหน้าผู้สูงอายุ (สูตรอยู่ใน calc6.js) */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const SC = () => E.calc.SCALES;
  const canEdit = p => E.auth.can('care', 'edit') && E.auth.canViewHealth() && (!p || E.auth.isHQ() || p.branchId === (E.auth.user() || {}).branchId);
  const isPt = p => E.calc.isResident(p) || p.homecareStatus === 'active';
  const dueText = x => x.state === 'none' ? 'ยังไม่เคย' : x.state === 'due' ? (x.reason ? 'ต้องประเมินใหม่' : x.left === 0 ? 'ครบรอบวันนี้' : `เลยรอบ ${-x.left} วัน`) : `อีก ${x.left} วัน`;
  /* ป้ายคะแนน: ตัวเลข + ข้อความระดับ (ไม่ใช้สีอย่างเดียว) */
  const chip = (k, x) => x.last ? `<span class="as-chip tone-${x.level.tone}"><b>${x.last.score}</b><small>${esc(x.level.text.replace(/ \(.*/, ''))}</small></span>` : '<span class="as-chip none"><b>–</b><small>ยังไม่ประเมิน</small></span>';

  function form(preset = {}) {
    const F = E.fmt, U = E.ui, S = E.store, C = E.calc;
    const scaleOf = v => SC()[v.scale];
    const field = k => ({ key: 'answers', label: SC()[k].name, type: 'custom', full: true,
      render: () => {
        const sc = SC()[k], box = U.h(`<div class="as-form" data-scale="${k}"><p class="small muted">${esc(sc.hint)}</p></div>`);
        sc.items.forEach((it, i) => {
          const q = U.h(`<fieldset class="as-q" data-i="${i}"><legend>${i + 1}. ${esc(it[1])}</legend><div class="as-opts">${it[2].map((o, n) => `<label><input type="radio" name="as_${k}_${i}" value="${n}"><span><b>${o[0]}</b>${esc(o[1])}</span></label>`).join('')}</div></fieldset>`);
          box.appendChild(q);
        });
        const res = U.h('<div class="as-total" aria-live="polite"></div>'); box.appendChild(res);
        const upd = () => {
          const a = read(box), n = a.filter(x => x != null).length;
          if (n < a.length) { res.innerHTML = `<span class="muted">ตอบแล้ว ${n}/${a.length} ข้อ</span>`; return; }
          const s = C.scaleScore(k, a), lv = C.scaleLevel(k, s);
          res.innerHTML = `<b class="n">${s}<small>/${sc.max}</small></b>${F.badge(lv.text, lv.tone)}<span class="small muted">ประเมินซ้ำใน ${C.assessDays(k, lv.risk)} วัน</span>`;
        };
        box.addEventListener('change', ev => { const q = ev.target.closest('.as-q'); if (q) q.classList.remove('miss'); upd(); }); upd();
        return box;
      }, read });
    const read = box => SC()[box.dataset.scale].items.map((it, i) => { const r = box.querySelector(`input[name="as_${box.dataset.scale}_${i}"]:checked`); return r ? Number(r.value) : null; });
    const v0 = Object.assign({ scale: 'adl', date: F.today() }, preset);
    const pts = S.all('patients').filter(p => E.auth.inScope(p.branchId) && isPt(p)).sort((a, b) => F.personName(a).localeCompare(F.personName(b), 'th')).map(p => ({ value: p.id, label: `${F.personName(p)} — ${E.care.bedOf(p)}` }));
    let modal = null;
    modal = U.formModal({
      title: 'ประเมินผู้สูงอายุ', size: 'lg', values: v0, saveLabel: 'บันทึกผลประเมิน',
      fields: v => [
        { key: 'patientId', label: 'ผู้สูงอายุ', type: 'select', required: true, options: pts, full: true },
        { key: 'scale', label: 'แบบประเมิน', type: 'select', required: true, rebuild: true, options: C.SCALE_KEYS.map(k => ({ value: k, label: SC()[k].name })) },
        { key: 'date', label: 'วันที่ประเมิน', type: 'date', required: true },
        ...(scaleOf(v) ? [field(v.scale)] : []),
        { key: 'note', label: 'หมายเหตุ / แผนการดูแลต่อ', type: 'textarea', rows: 2 }
      ],
      validate: v => {
        const e = {}; if (v.date > F.today()) e.date = 'ประเมินล่วงหน้าไม่ได้';
        const miss = (v.answers || []).map((x, i) => x == null ? i : -1).filter(i => i >= 0);
        if (miss.length) { e.answers = `ยังไม่ได้ตอบ ${miss.length} ข้อ`; miss.forEach(i => { const q = modal.el.querySelector(`.as-q[data-i="${i}"]`); if (q) q.classList.add('miss'); }); }
        return e;
      },
      onSave: v => {
        const r = E.svc.saveAssessment(v), lv = C.scaleLevel(r.scale, r.score), p = S.get('patients', r.patientId);
        U.toast(`บันทึกแล้ว: ${SC()[r.scale].short} ${r.score} — ${lv.text}`, lv.risk === 'high' ? 'error' : 'success');
        E.app.route();
        const want = r.scale === 'adl' ? C.careLevelFromAdl(r.score) : null, newest = C.assessStatus(p.id, 'adl').last;
        if (want && newest && newest.id === r.id && want !== p.careLevel && E.auth.can('patients', 'edit')) setTimeout(async () => {
          if (await U.confirm(`คะแนน ADL ${r.score} ตรงกับระดับ "${want}" แต่ทะเบียนของ${F.personName(p)}เป็น "${p.careLevel || '–'}"\n\nปรับทะเบียนให้ตรงกันไหม (แพ็กเกจและค่าบริการไม่เปลี่ยน)`, { title: 'ปรับระดับในทะเบียน?', okLabel: 'ปรับทะเบียน', cancelLabel: 'คงเดิม' })) {
            S.update('patients', p.id, { careLevel: want, selfCareLevel: want }, { summary: `ปรับระดับการช่วยเหลือตัวเองตามผล ADL: ${F.personName(p)} → ${want}` }); E.app.route();
          }
        }, 60);
      }
    });
    return modal;
  }

  /* รายละเอียดผลประเมินหนึ่งครั้ง */
  function view(id) {
    const S = E.store, F = E.fmt, U = E.ui, x = S.get('assessments', id), sc = SC()[x.scale], lv = E.calc.scaleLevel(x.scale, x.score), p = S.get('patients', x.patientId);
    const foot = [{ label: 'ปิด', onClick: m => m.close() }];
    if (!x.voided && canEdit(p) && (E.auth.role() !== 'staff' || x.by === (E.auth.user() || {}).displayName)) foot.unshift({ label: 'ยกเลิกผลนี้', cls: 'danger', onClick: m => {
      U.formModal({ title: 'ยกเลิกผลประเมิน', size: 'sm', saveLabel: 'ยืนยันยกเลิก', intro: '<p class="small muted">ผลเดิมยังเก็บไว้ในประวัติ แต่ไม่นำมาคิดระดับความเสี่ยงและรอบประเมิน</p>', fields: [{ key: 'reason', label: 'เหตุผล', type: 'textarea', required: true, full: true }],
        onSave: v => { E.svc.voidAssessment(id, v.reason); m.close(); U.toast('ยกเลิกผลประเมินแล้ว'); E.app.route(); } });
    } });
    U.modal({ title: `${sc.name} — ${F.personName(p)}`, size: 'lg', footer: foot, body: `<div class="as-total static"><b class="n">${x.score}<small>/${sc.max}</small></b>${F.badge(lv.text, lv.tone)}<span class="small muted">${F.date(x.date)} ${esc(x.at || '')} · ${esc(E.care.who(x))}</span></div>
      ${x.voided ? `<div class="alert warn">ยกเลิกแล้วโดย ${esc(x.voidBy)}: ${esc(x.voidReason)}</div>` : ''}
      <table class="tbl"><thead><tr><th>ข้อ</th><th>คำตอบ</th><th class="num">คะแนน</th></tr></thead><tbody>${sc.items.map((it, i) => `<tr><td>${esc(it[1])}</td><td>${esc(it[2][x.a[i]][1])}</td><td class="num">${it[2][x.a[i]][0]}</td></tr>`).join('')}</tbody></table>${x.note ? `<p style="margin-top:10px"><b>หมายเหตุ:</b> ${esc(x.note)}</p>` : ''}` });
  }

  /* เส้นแนวโน้มคะแนน พร้อมค่ากำกับจุดแรกและจุดล่าสุด */
  function trendSvg(k, list) {
    const l = list.slice(-8); if (l.length < 2) return '<p class="small muted as-one">มีผลครั้งเดียว ยังไม่เห็นแนวโน้ม</p>';
    const F = E.fmt, W = 260, H = 74, max = SC()[k].max, t0 = F.parseISO(l[0].date), t1 = F.parseISO(l[l.length - 1].date), x = d => 16 + (t1 - t0 ? (F.parseISO(d) - t0) / (t1 - t0) : 0) * (W - 46), y = s => H - 20 - s / max * (H - 40);
    const pt = l.map(a => [x(a.date), y(a.score), a]);
    return `<svg class="as-tr" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(SC()[k].short)} จาก ${l[0].score} เป็น ${l[l.length - 1].score}"><line x1="16" x2="${W - 30}" y1="${H - 20}" y2="${H - 20}" class="ax"/><polyline points="${pt.map(a => a[0].toFixed(1) + ',' + a[1].toFixed(1)).join(' ')}"/>
      ${pt.map(a => `<circle cx="${a[0].toFixed(1)}" cy="${a[1].toFixed(1)}" r="4"><title>${F.date(a[2].date)}: ${a[2].score}</title></circle>`).join('')}
      <text x="${pt[0][0]}" y="${pt[0][1] - 8}" text-anchor="middle">${l[0].score}</text><text x="${pt[pt.length - 1][0]}" y="${pt[pt.length - 1][1] - 8}" text-anchor="middle" class="b">${l[l.length - 1].score}</text>
      <text x="10" y="${H - 5}" class="d">${F.date(l[0].date).slice(0, 5)}</text><text x="${W - 14}" y="${H - 5}" text-anchor="end" class="d">${F.date(l[l.length - 1].date).slice(0, 5)}</text></svg>`;
  }
  const change = (k, x) => {
    if (!x.prev) return '';
    const d = x.last.score - x.prev.score; if (!d) return '<span class="small muted">เท่าเดิม</span>';
    const good = (d > 0) === (SC()[k].better === 'high');
    return `<span class="small as-ch ${good ? 'up' : 'down'}">${good ? 'ดีขึ้น' : 'แย่ลง'} ${Math.abs(d)} คะแนน</span>`;
  };

  /* แท็บในหน้าผู้สูงอายุ */
  function patientTab(el, p) {
    const F = E.fmt, C = E.calc, U = E.ui, S = E.store, idx = C.assessIndex(), edit = canEdit(p) && isPt(p);
    const g = U.h('<div class="grid grid-2 as-cards"></div>');
    C.SCALE_KEYS.forEach(k => {
      const x = C.assessStatus(p.id, k, idx), sc = SC()[k];
      const c = U.h(`<section class="card card-pad"><div class="as-h"><h3>${esc(sc.name)}</h3></div><div class="row as-now">${chip(k, x)}<div>${change(k, x)}<div class="small ${x.state === 'due' || x.state === 'none' ? 'as-late' : 'muted'}">${x.last ? `ล่าสุด ${F.date(x.last.date)} · ` : ''}${dueText(x)}${x.reason && x.last ? ` (${esc(x.reason)})` : ''}</div></div></div>${x.last ? trendSvg(k, idx[p.id][k]) : ''}</section>`);
      if (edit) { const b = U.h(`<button type="button" class="btn sm ${x.state === 'due' || x.state === 'none' ? 'primary' : ''}">ประเมิน</button>`); b.addEventListener('click', () => form({ patientId: p.id, scale: k })); c.querySelector('.as-h').appendChild(b); }
      g.appendChild(c);
    });
    el.appendChild(g);
    el.appendChild(U.h('<h3 style="margin:18px 0 8px">ประวัติการประเมิน</h3>'));
    el.appendChild(U.table({
      columns: [
        { key: 'date', label: 'วันที่', render: x => `${F.date(x.date)} ${esc(x.at || '')}`, sort: x => x.date + (x.at || '') },
        { key: 'scale', label: 'แบบประเมิน', render: x => esc(SC()[x.scale].short) },
        { key: 'score', label: 'คะแนน', align: 'right', render: x => `${x.score}/${SC()[x.scale].max}`, sort: x => x.score },
        { key: 'lv', label: 'ผล', render: x => x.voided ? F.badge('ยกเลิกแล้ว', 'muted') : (l => F.badge(l.text, l.tone))(C.scaleLevel(x.scale, x.score)) },
        { key: 'by', label: 'ผู้ประเมิน', render: x => esc(E.care.who(x)) }
      ],
      rows: () => S.find('assessments', x => x.patientId === p.id), defaultSort: 'date', defaultDir: 'desc', pageSize: 10, onRowClick: x => view(x.id),
      filters: [{ key: 'scale', label: 'แบบประเมิน', options: C.SCALE_KEYS.map(k => ({ value: k, label: SC()[k].short })) }], exportName: 'ผลประเมิน_' + (p.code || ''), emptyText: 'ยังไม่มีผลประเมิน'
    }));
    S.audit('view_health', 'patients', p.id, `เปิดดูผลประเมิน ${F.personName(p)}`);
  }
  /* การ์ดสรุปในแท็บภาพรวมของผู้สูงอายุ */
  function summary(p) {
    const C = E.calc, idx = C.assessIndex();
    return `<div class="as-row">${C.SCALE_KEYS.map(k => { const x = C.assessStatus(p.id, k, idx); return `<div><span class="small muted">${SC()[k].short}</span>${chip(k, x)}<span class="small ${x.state === 'due' || x.state === 'none' ? 'as-late' : 'muted'}">${dueText(x)}</span></div>`; }).join('')}</div>`;
  }

  /* แท็บในเมนู 4: ภาพรวมทุกคนในสาขา */
  function tab(el) {
    const F = E.fmt, C = E.calc, U = E.ui, S = E.store, rows = C.assessRows(E.auth.scopeIds()), edit = canEdit();
    const cnt = f => rows.filter(f).length;
    el.appendChild(U.h(`<div class="as-stat">${[['ถึงรอบประเมิน', cnt(r => r.need), 'warn'], ['เสี่ยงแผลกดทับสูง', cnt(r => r.high.includes('braden')), 'danger'], ['เสี่ยงหกล้มสูง', cnt(r => r.high.includes('morse')), 'danger'], ['ขาดสารอาหาร', cnt(r => r.high.includes('mna')), 'danger']]
      .map(([l, n, t]) => `<div class="card"><span>${l}</span><b class="${n ? 't-' + t : ''}">${n}</b><small>จาก ${rows.length} คน</small></div>`).join('')}</div>`));
    el.appendChild(U.table({
      columns: [
        { key: 'pt', label: 'ผู้สูงอายุ', render: r => `<a href="#/patients/${r.id}/assess"><b>${esc(F.personName(r.patient))}</b></a><div class="small muted">${esc(E.care.bedOf(r.patient))}</div>`, sort: r => F.personName(r.patient), csv: r => F.personName(r.patient) },
        ...C.SCALE_KEYS.map(k => ({ key: k, label: SC()[k].short, render: r => `<div class="as-cell">${chip(k, r.st[k])}<span class="small ${['due', 'none'].includes(r.st[k].state) ? 'as-late' : 'muted'}">${dueText(r.st[k])}</span></div>`, sort: r => r.st[k].last ? (SC()[k].better === 'high' ? 1 : -1) * r.st[k].last.score : -999, csv: r => r.st[k].last ? `${r.st[k].last.score} ${r.st[k].level.text}` : '' })),
        { key: 'need', label: 'ต้องประเมิน', render: r => r.need ? F.badge(`${r.need} แบบ`, 'warn') : F.badge('ครบ', 'success'), sort: r => -r.need * 10 - r.high.length }
      ],
      rows: () => rows, searchFn: r => F.personName(r.patient) + ' ' + E.care.bedOf(r.patient),
      filters: [{ key: 'f', label: 'แสดง', options: [{ value: 'need', label: 'ถึงรอบประเมิน' }, ...C.SCALE_KEYS.filter(k => k !== 'adl').map(k => ({ value: k, label: 'เสี่ยงสูง: ' + SC()[k].short }))], test: (r, v) => v === 'need' ? r.need > 0 : r.high.includes(v) }],
      defaultSort: 'need', pageSize: 15, exportName: 'ผลประเมินผู้สูงอายุ',
      actions: r => edit ? [{ label: 'ประเมิน', cls: r.need ? 'primary' : 'ghost', onClick: () => form({ patientId: r.id, scale: C.SCALE_KEYS.find(k => ['none', 'due'].includes(r.st[k].state)) || 'adl' }) }] : []
    }));
    el.appendChild(U.h('<p class="small muted" style="margin-top:10px">ใช้คัดกรองเบื้องต้นเท่านั้น ข้อความในแบบประเมินเป็นฉบับย่อสำหรับ Prototype ให้พยาบาลวิชาชีพตรวจเกณฑ์และตรวจสิทธิ์การใช้แบบประเมินก่อนใช้จริง</p>'));
    S.audit('view_health', 'assessments', null, 'เปิดดูผลประเมินผู้สูงอายุทั้งสาขา');
  }
  E.assess = { form, view, tab, patientTab, summary, canEdit };
})(window.ECEMS);
