/* รายงานให้ญาติรายสัปดาห์ — แท็บในเมนู 4 และหน้าผู้สูงอายุ (ข้อมูลและเงื่อนไขอยู่ใน calc6.js)
 * ไม่ใส่ชื่อโรค ชื่อยา และผลประเมินในรายงาน · ระบบไม่ส่งข้อความเอง เจ้าหน้าที่พิมพ์/บันทึก PDF แล้วส่งเอง */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const CH = ['LINE', 'อีเมล', 'พิมพ์ให้กับมือ', 'อื่น ๆ'];
  const n1 = x => x == null ? '–' : (Math.round(x * 10) / 10).toString();
  const n0 = x => x == null ? '–' : String(Math.round(x));
  const badge = r => r.status === 'sent' ? E.fmt.badge('ส่งแล้ว', 'success') : E.fmt.badge('ร่าง', 'warn');

  /* เนื้อรายงาน ใช้ชุดเดียวกันทั้งบนจอและตอนพิมพ์ */
  function sheet(r) {
    const F = E.fmt, d = r.data, wd = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
    const v = d.vitals, box = (l, x, u) => `<div><span>${l}</span><b>${x}</b><small>${u}</small></div>`;
    return `<div class="fr"><div class="fr-h"><div><small>รายงานการดูแลประจำสัปดาห์</small><h2>${esc(d.name)}</h2><p>${F.date(d.from)} – ${F.date(d.to)}</p></div></div>
      ${r.message ? `<p class="fr-msg">${esc(r.message)}</p>` : ''}
      <h4>การรับประทานอาหาร</h4>${d.meals.n ? `<div class="fr-days">${d.meals.days.map(x => `<div class="${!x.n ? 'na' : x.good === x.n ? 'g' : x.good ? 'm' : 'l'}"><span>${wd[F.parseISO(x.d).getDay()]} ${x.d.slice(8)}</span><b>${x.n ? `${x.good}/${x.n}` : '–'}</b></div>`).join('')}</div><p class="fr-s">ทานได้ดี ${d.meals.good} จาก ${d.meals.n} มื้อที่บันทึก</p>` : '<p class="fr-s">ไม่มีบันทึกมื้ออาหารในสัปดาห์นี้</p>'}
      <h4>สุขภาพทั่วไป</h4>${v.n ? `<div class="fr-v">${box('ความดันเฉลี่ย', `${n0(v.sys)}/${n0(v.dia)}`, 'mmHg')}${box('ชีพจรเฉลี่ย', n0(v.pulse), 'ครั้ง/นาที')}${box('อุณหภูมิเฉลี่ย', n1(v.temp), '°C')}${box('ออกซิเจนเฉลี่ย', n0(v.spo2), '%')}${d.weight ? box('น้ำหนัก', n1(d.weight.v), `กก. (${F.date(d.weight.d).slice(0, 5)})`) : ''}</div>
      <p class="fr-s">วัด ${v.n} ครั้ง ${v.bad ? `มี ${v.bad} ครั้งที่ค่าอยู่นอกเกณฑ์ที่ศูนย์ตั้งไว้` : 'อยู่ในเกณฑ์ที่ศูนย์ตั้งไว้ทุกครั้ง'}</p>` : '<p class="fr-s">ไม่มีบันทึกสัญญาณชีพในสัปดาห์นี้</p>'}
      <h4>กิจกรรม</h4>${d.acts.length ? `<ul>${d.acts.map(a => `<li>${F.date(a.d).slice(0, 5)} ${esc(a.t)}</li>`).join('')}</ul>` : '<p class="fr-s">ไม่มีบันทึกกิจกรรมในสัปดาห์นี้</p>'}
      ${d.incidents.length && r.incidentMode === 'show' ? `<h4>เหตุการณ์ที่ควรทราบ</h4><ul>${d.incidents.map(a => `<li>${F.date(a.d).slice(0, 5)} ${esc(a.t)}${a.a ? ` — ${esc(a.a)}` : ''}</li>`).join('')}</ul>` : ''}
      ${(r.photos || []).length ? `<h4>ภาพประจำสัปดาห์</h4><div class="fr-ph">${r.photos.map(p => `<img src="${esc(p)}" alt="ภาพกิจกรรม">`).join('')}</div>` : ''}
      <p class="fr-f">สรุปจากบันทึกของศูนย์ ${d.daysWith} วันจาก 7 วัน ไม่ใช่ความเห็นหรือการวินิจฉัยของแพทย์ หากมีข้อสงสัยโปรดติดต่อศูนย์</p></div>`;
  }
  const PRINT_CSS = `<style>*{-webkit-print-color-adjust:exact;print-color-adjust:exact}.fr h2{margin:2px 0;font-size:22px}.fr-h p{margin:0;color:#555}.fr h4{margin:16px 0 6px;font-size:15px;color:#0f766e}.fr-msg{background:#f0fdfa;border-left:4px solid #0f766e;padding:10px 12px;white-space:pre-line}
    .fr-days,.fr-v{display:flex;gap:6px}.fr-days>div,.fr-v>div{flex:1;border:1px solid #cbd5d8;border-radius:6px;padding:6px;text-align:center}.fr-days span,.fr-v span,.fr-v small{display:block;font-size:11px;color:#555}.fr-days b,.fr-v b{font-size:16px}.fr-days .g{background:#dcfce7}.fr-days .m{background:#ffedd5}.fr-days .l{background:#fee2e2}
    .fr-s,.fr-f{color:#555;font-size:12.5px;margin:6px 0}.fr ul{margin:4px 0;padding-left:20px}.fr-ph{display:flex;gap:8px}.fr-ph img{flex:1;min-width:0;max-height:190px;object-fit:cover;border-radius:6px}</style>`;

  const photosField = { key: 'photos', label: `รูปถ่าย (ไม่เกิน 3 รูป)`, type: 'custom', full: true,
    help: 'ตรวจว่าไม่มีผู้สูงอายุคนอื่น เอกสาร หรือป้ายชื่อยาติดอยู่ในภาพ',
    render: v => {
      const U = E.ui, box = U.h('<div class="fr-up"><div class="l"></div><input type="file" accept="image/*" multiple aria-label="เลือกรูปถ่าย"></div>'); box._ph = (v.photos || []).slice();
      const draw = () => { const l = box.querySelector('.l'); l.innerHTML = ''; box._ph.forEach((s, i) => { const x = U.h(`<span><img src="${esc(s)}" alt="รูปที่ ${i + 1}"><button type="button" class="btn sm">ลบ</button></span>`); x.querySelector('button').addEventListener('click', () => { box._ph.splice(i, 1); draw(); box.dispatchEvent(new Event('change', { bubbles: true })); }); l.appendChild(x); }); };
      box.querySelector('input').addEventListener('change', async ev => {
        for (const f of [...ev.target.files]) {
          if (box._ph.length >= E.svc.FAMILY_PHOTOS) { U.toast(`ใส่รูปได้ไม่เกิน ${E.svc.FAMILY_PHOTOS} รูป`, 'error'); break; }
          try { box._ph.push(await U.resizeImage(f, 640, 0.68)); } catch (e) { U.toast('อ่านรูปไม่สำเร็จ', 'error'); }
        }
        ev.target.value = ''; draw();
      });
      draw(); return box;
    }, read: el => el._ph.slice() };

  function form(patientId, rec) {
    const F = E.fmt, U = E.ui, S = E.store, C = E.calc, p = S.get('patients', patientId);
    if (!p.consent) { U.alertBox('ผู้สูงอายุรายนี้ยังไม่มีความยินยอม PDPA จึงทำรายงานให้ญาติไม่ได้\nบันทึกความยินยอมได้ที่หน้าผู้สูงอายุ › แก้ไขข้อมูล', 'ยังทำรายงานไม่ได้'); return; }
    const to0 = rec ? rec.to : F.today(), d0 = C.familyData(patientId, to0);
    U.formModal({
      title: `รายงานให้ญาติ — ${F.personName(p)}`, size: 'lg', saveLabel: 'บันทึกและดูตัวอย่าง',
      values: rec ? Object.assign({}, rec) : { to: to0, message: C.familyDraft(d0), photos: [] },
      fields: v => {
        const d = F.isValidDate(v.to) && v.to <= F.today() ? C.familyData(patientId, v.to) : null;
        return [
          { key: 'to', label: 'สัปดาห์สิ้นสุดวันที่', type: 'date', required: true, help: 'รวมข้อมูล 7 วันย้อนหลังนับจากวันนี้ที่เลือก' },
          { key: 'info', label: 'ข้อมูลที่จะอยู่ในรายงาน', type: 'display', display: () => d ? `มื้ออาหาร ${d.meals.n} · สัญญาณชีพ ${d.vitals.n} · กิจกรรม ${d.acts.length}<div class="small ${d.daysWith < 5 ? 'as-late' : 'muted'}">มีบันทึก ${d.daysWith} จาก 7 วัน</div>` : '–' },
          { key: 'message', label: 'ข้อความถึงญาติ', type: 'textarea', rows: 4, help: 'ระบบร่างให้จากข้อมูลจริง อ่านและแก้ให้ถูกต้องก่อนส่ง' },
          ...(d && d.incidents.length ? [{ key: 'incidentMode', label: `มีเหตุผิดปกติ ${d.incidents.length} รายการ: ${d.incidents.map(x => x.t).join(', ')}`, type: 'select', required: true, full: true, options: [{ value: 'show', label: 'ใส่ในรายงาน' }, { value: 'called', label: 'แจ้งญาติทางโทรศัพท์แล้ว ไม่ใส่ในรายงาน' }] }] : []),
          photosField
        ];
      },
      onSave: v => { const r = E.svc.saveFamilyReport({ id: rec && rec.id, patientId, to: v.to, message: v.message, photos: v.photos, incidentMode: v.incidentMode }); U.toast('บันทึกร่างแล้ว'); E.app.route(); setTimeout(() => view(r.id), 60); }
    });
    // เปลี่ยนสัปดาห์ → คำนวณข้อมูลใหม่
    const m = [...document.querySelectorAll('.modal-back')].pop(), fm = m.querySelector('form');
    fm.addEventListener('change', ev => { if (ev.target.name === 'to' && F.isValidDate(ev.target.value)) fm.rebuild(); });
  }

  function view(id) {
    const S = E.store, U = E.ui, F = E.fmt, r = S.get('family_reports', id), p = S.get('patients', r.patientId), edit = E.assess.canEdit(p);
    const foot = [{ label: 'พิมพ์ / PDF', onClick: () => { U.printDoc('รายงานให้ญาติ ' + F.personName(p), PRINT_CSS + sheet(r)); S.audit('print', 'family_reports', id, `พิมพ์รายงานให้ญาติ ${F.personName(p)}`); } }];
    if (edit && r.status === 'draft') {
      foot.unshift({ label: 'ลบร่าง', cls: 'danger', onClick: async m => { if (await U.confirm('ลบร่างรายงานฉบับนี้? ลบแล้วเรียกคืนไม่ได้', { danger: true, okLabel: 'ลบร่าง' })) { E.svc.removeFamilyDraft(id); m.close(); U.toast('ลบร่างแล้ว'); E.app.route(); } } });
      foot.push({ label: 'แก้ไข', onClick: m => { m.close(); form(r.patientId, r); } });
      if (E.auth.can('patients', 'edit')) foot.push({ label: 'บันทึกว่าส่งแล้ว', cls: 'primary', onClick: m => U.formModal({ title: 'บันทึกว่าส่งให้ญาติแล้ว', size: 'sm', saveLabel: 'ยืนยัน', intro: '<p class="small muted">ระบบไม่ได้ส่งข้อความให้ ส่งไฟล์ PDF หรือกระดาษให้ญาติก่อน แล้วจึงบันทึกที่นี่ หลังบันทึกจะแก้รายงานไม่ได้</p>', values: { sentTo: p.emergencyName || '', channel: 'LINE' },
        fields: [{ key: 'sentTo', label: 'ผู้รับ', required: true, full: true }, { key: 'channel', label: 'ช่องทาง', type: 'select', required: true, options: F.options(CH), full: true }], onSave: v => { E.svc.markFamilySent(id, v); m.close(); U.toast('บันทึกการส่งแล้ว'); E.app.route(); } }) });
    }
    foot.push({ label: 'ปิด', onClick: m => m.close() });
    U.modal({ title: 'รายงานให้ญาติ', size: 'lg', footer: foot, body: `<p class="small muted" style="margin-top:0">${badge(r)} จัดทำโดย ${esc(r.by)}${r.status === 'sent' ? ` · ส่งให้ ${esc(r.sentTo)} ทาง ${esc(r.channel)} เมื่อ ${F.dateTime(r.sentAt)}` : ''}</p>${sheet(r)}` });
    S.audit('view_health', 'patients', r.patientId, `เปิดดูรายงานให้ญาติ ${F.personName(p)}`);
  }

  function patientTab(el, p) {
    const U = E.ui, F = E.fmt, C = E.calc, edit = E.assess.canEdit(p);
    if (!p.consent) el.appendChild(U.h('<div class="alert warn" style="margin-bottom:12px">ยังไม่มีความยินยอม PDPA จึงทำรายงานให้ญาติไม่ได้</div>'));
    else if (edit) { const b = U.h('<div class="row" style="margin-bottom:12px"><button type="button" class="btn primary">+ ทำรายงานสัปดาห์นี้</button></div>'); b.firstElementChild.addEventListener('click', () => { const r = C.familyReports(p.id).find(x => x.to === F.today()); r ? view(r.id) : form(p.id); }); el.appendChild(b); }
    el.appendChild(U.table({
      columns: [{ key: 'to', label: 'สัปดาห์', render: r => `${F.date(r.from)} – ${F.date(r.to)}`, sort: r => r.to }, { key: 'status', label: 'สถานะ', render: badge }, { key: 'sent', label: 'ส่งให้', render: r => r.sentTo ? `${esc(r.sentTo)} · ${esc(r.channel)}` : '–' }, { key: 'by', label: 'ผู้จัดทำ', render: r => esc(r.by) }],
      rows: () => C.familyReports(p.id), searchFn: false, defaultSort: 'to', defaultDir: 'desc', pageSize: 10, onRowClick: r => view(r.id), actions: r => [{ label: 'เปิดดู', onClick: () => view(r.id) }], emptyText: 'ยังไม่มีรายงาน'
    }));
  }
  function tab(el) {
    const U = E.ui, F = E.fmt, S = E.store, C = E.calc, last = {}; S.all('family_reports').forEach(r => { if (!last[r.patientId] || r.to > last[r.patientId].to) last[r.patientId] = r; });
    const lim = F.addDays(F.today(), -7), rows = S.all('patients').filter(p => C.isResident(p) && E.auth.inScope(p.branchId)), stt = p => { const r = last[p.id]; return !r || r.to <= lim ? 'todo' : r.status; };
    const sent = rows.filter(p => stt(p) === 'sent').length;
    el.appendChild(U.h(`<p class="muted">7 วันล่าสุด: ส่งแล้ว <b>${sent}</b> · ร่าง <b>${rows.filter(p => stt(p) === 'draft').length}</b> · ยังไม่ทำ <b>${rows.filter(p => stt(p) === 'todo').length}</b> จากผู้เข้าพัก ${rows.length} คน</p>`));
    el.appendChild(U.table({
      columns: [
        { key: 'pt', label: 'ผู้สูงอายุ', render: p => `<b>${esc(F.personName(p))}</b><div class="small muted">${esc(E.care.bedOf(p))}</div>`, sort: p => F.personName(p), csv: p => F.personName(p) },
        { key: 'fam', label: 'ผู้ติดต่อ', render: p => esc(p.emergencyName || '–') },
        { key: 'last', label: 'รายงานล่าสุด', render: p => last[p.id] ? `${F.date(last[p.id].from)} – ${F.date(last[p.id].to)}` : '–', sort: p => last[p.id] ? last[p.id].to : '' },
        { key: 'st', label: '7 วันล่าสุด', render: p => !p.consent ? F.badge('ไม่มีความยินยอม', 'danger') : { todo: F.badge('ยังไม่ทำ', 'muted'), draft: F.badge('ร่าง', 'warn'), sent: F.badge('ส่งแล้ว', 'success') }[stt(p)], sort: p => ({ draft: 0, todo: 1, sent: 2 })[stt(p)] }
      ],
      rows: () => rows, searchFn: p => F.personName(p) + ' ' + E.care.bedOf(p) + ' ' + (p.emergencyName || ''), defaultSort: 'st', pageSize: 15, exportName: 'สถานะรายงานให้ญาติ',
      filters: [{ key: 'f', label: 'สถานะ', options: [{ value: 'todo', label: 'ยังไม่ทำ' }, { value: 'draft', label: 'ร่าง' }, { value: 'sent', label: 'ส่งแล้ว' }], test: (p, v) => stt(p) === v }],
      actions: p => [stt(p) !== 'todo' ? { label: 'เปิดดู', onClick: () => view(last[p.id].id) } : E.assess.canEdit(p) && p.consent ? { label: 'ทำรายงาน', cls: 'primary', onClick: () => form(p.id) } : null]
    }));
  }
  E.family = { form, view, tab, patientTab, sheet };
})(window.ECEMS);
