/* เมนู 21 — บริหารคุณภาพ: Checklist ตามแม่แบบ (คะแนน %), ข้อร้องเรียน/เหตุผิดปกติ/ข้อบกพร่อง + ติดตามผลการแก้ไข */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const brCode = id => (E.store.get('branches', id) || {}).code || '';
  const scoreBadge = sc => sc == null ? '–' : E.fmt.badge(E.fmt.pct(sc), sc >= E.store.settings().qualityPassPct ? 'success' : sc >= E.store.settings().qualityPassPct - 15 ? 'warn' : 'danger');

  /* ---------- ฟอร์มตรวจ ---------- */
  function checkForm(chk, preset = {}) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth;
    const tpls = S.all('quality_templates').filter(t => t.status !== 'inactive');
    U.formModal({
      title: chk ? `ผลตรวจ ${chk.code}` : 'บันทึกการตรวจคุณภาพ', size: 'xl', readOnly: !!chk && !A.can('quality', 'edit'),
      values: chk ? JSON.parse(JSON.stringify(chk)) : Object.assign({ branchId: U.branchOne(), date: F.today(), inspector: (E.auth.user() || {}).displayName, createIssues: true }, preset),
      fields: v => {
        const t = S.get('quality_templates', v.templateId);
        return [
          { key: 'branchId', label: 'สาขา', type: 'select', required: true, readonly: !!chk, options: A.allowedBranches().filter(b => b.status === 'active').map(b => ({ value: b.id, label: b.name })) },
          { key: 'templateId', label: 'แม่แบบ Checklist', type: 'select', required: true, rebuild: true, readonly: !!chk, options: tpls.map(t => ({ value: t.id, label: `${F.statusText('qualityCategory', t.category)} — ${t.name}` })) },
          { key: 'date', label: 'วันที่ตรวจ', type: 'date', required: true }, { key: 'inspector', label: 'ผู้ตรวจ', required: true },
          { key: 'results', label: 'ผลการตรวจ', type: 'custom', full: true, render: vv => {
            if (!t) return U.h('<p class="muted">เลือกแม่แบบก่อน</p>');
            const prev = vv.results || [];
            const box = U.h(`<div><table class="tbl"><thead><tr><th>#</th><th>รายการตรวจ</th><th style="width:230px">ผล</th><th>สิ่งที่พบ / หมายเหตุ</th></tr></thead><tbody>
              ${t.items.map((it, i) => { const r = prev.find(x => x.text === it.text) || prev[i] || {}; return `<tr data-i="${i}"><td>${i + 1}</td><td>${esc(it.text)}${it.weight > 1 ? ` <span class="small muted">(น้ำหนัก ${it.weight})</span>` : ''}</td>
                <td>${['pass', 'fail', 'na'].map(k => `<label class="chk"><input type="radio" name="q${i}" value="${k}" ${r.result === k ? 'checked' : ''}> ${{ pass: 'ผ่าน', fail: 'ไม่ผ่าน', na: 'ไม่เกี่ยวข้อง' }[k]}</label>`).join(' ')}</td>
                <td><input type="text" class="note" value="${esc(r.note || '')}" placeholder="ระบุเมื่อไม่ผ่าน">${r.issueId ? `<div class="small muted">→ ${esc((S.get('complaints', r.issueId) || {}).code || '')}</div>` : ''}</td></tr>`; }).join('')}</tbody></table>
              <div class="row" style="margin-top:6px"><button type="button" class="btn sm ghost all">ทำเครื่องหมาย "ผ่าน" ข้อที่ยังว่าง</button><span class="small">คะแนน: <b class="sc">–</b></span></div></div>`);
            const calc = () => { const rs = [...box.querySelectorAll('tr[data-i]')].map(tr => ({ result: (tr.querySelector('input:checked') || {}).value, weight: t.items[tr.dataset.i].weight })); const sc = E.calc.checkScore({ results: rs.filter(r => r.result) }); box.querySelector('.sc').innerHTML = scoreBadge(sc); };
            box.addEventListener('change', calc);
            box.querySelector('.all').addEventListener('click', () => { box.querySelectorAll('tr[data-i]').forEach(tr => { if (!tr.querySelector('input:checked')) tr.querySelector('input[value=pass]').checked = true; }); calc(); });
            calc();
            box._prev = prev;
            return box;
          }, read: el => t ? [...el.querySelectorAll('tr[data-i]')].map(tr => { const i = Number(tr.dataset.i); const old = (el._prev || []).find(x => x.text === t.items[i].text) || {}; return { text: t.items[i].text, weight: t.items[i].weight || 1, result: (tr.querySelector('input:checked') || {}).value || '', note: tr.querySelector('.note').value.trim(), issueId: old.issueId || '' }; }) : [] },
          { key: 'createIssues', label: 'สร้างรายการแก้ไข (ข้อบกพร่อง) จากข้อที่ไม่ผ่านอัตโนมัติ — กำหนดเสร็จ 14 วัน', type: 'checkbox', full: true },
          { key: 'note', label: 'สรุป / ข้อเสนอแนะ', type: 'textarea' }
        ];
      },
      onSave: v => { const r = E.svc.saveQualityCheck(v, chk); U.toast(`บันทึกผลตรวจ ${r.check.code} คะแนน ${F.pct(r.check.score)}${r.issues ? ` — สร้างรายการแก้ไข ${r.issues} เรื่อง` : ''}`, r.check.score >= S.settings().qualityPassPct ? 'success' : 'warn', 5000); E.app.route(); }
    });
  }

  /* ---------- ข้อร้องเรียน / ปัญหา ---------- */
  function issueForm(c) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth;
    U.formModal({
      title: c ? `แก้ไข ${c.code}` : 'รับเรื่องร้องเรียน / บันทึกปัญหา', size: 'lg',
      values: c ? Object.assign({}, c) : { branchId: U.branchOne(), date: F.today(), type: 'complaint', severity: 'medium', source: 'ญาติ', dueDate: F.addDays(F.today(), 7) },
      fields: [
        { key: 'branchId', label: 'สาขา', type: 'select', required: true, options: A.allowedBranches().filter(b => b.status === 'active').map(b => ({ value: b.id, label: b.name })) },
        { key: 'type', label: 'ประเภท', type: 'select', required: true, options: F.options(F.labels.complaintType) },
        { key: 'date', label: 'วันที่รับเรื่อง', type: 'date', required: true }, { key: 'source', label: 'แหล่งที่มา', type: 'select', options: F.options(F.labels.complaintSource) },
        { key: 'title', label: 'เรื่อง', required: true, full: true }, { key: 'detail', label: 'รายละเอียด', type: 'textarea', full: true },
        { key: 'patientId', label: 'ผู้สูงอายุที่เกี่ยวข้อง (ถ้ามี)', type: 'select', options: S.all('patients').filter(p => A.inScope(p.branchId) && p.status !== 'discharged').map(p => ({ value: p.id, label: `${F.personName(p)} (${p.code})` })) },
        { key: 'severity', label: 'ความรุนแรง', type: 'select', required: true, options: F.options(F.labels.severity) },
        { key: 'contactName', label: 'ผู้แจ้ง' }, { key: 'contactPhone', label: 'เบอร์ผู้แจ้ง', type: 'phone' },
        { key: 'ownerName', label: 'ผู้รับผิดชอบแก้ไข' }, { key: 'dueDate', label: 'กำหนดแก้ไขเสร็จ', type: 'date' },
        U.filesField('attachments', 'เอกสาร/รูปประกอบ')
      ],
      onSave: v => { const r = E.svc.saveComplaint(v, c); U.toast(`บันทึก ${r.code} แล้ว`); E.app.route(); }
    });
  }
  function issueDetail(c) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth, C = E.calc;
    const p = c.patientId && S.get('patients', c.patientId);
    const chk = c.refType === 'quality_check' && S.get('quality_checks', c.refId);
    const m = U.modal({
      title: `${F.statusText('complaintType', c.type)} ${c.code}`, size: 'lg',
      body: `<dl class="kv"><dt>สถานะ</dt><dd>${F.statusBadge('complaintStatus', c.status)}${C.issueOverdue(c) ? ' ' + F.badge('เลยกำหนด', 'danger') : ''}</dd><dt>เรื่อง</dt><dd><b>${esc(c.title)}</b></dd><dt>รายละเอียด</dt><dd>${esc(c.detail || '–')}</dd>
        <dt>สาขา / วันที่</dt><dd>${esc((S.get('branches', c.branchId) || {}).name || '')} · ${F.date(c.date)}</dd><dt>แหล่งที่มา</dt><dd>${esc(c.source || '–')}${c.contactName ? ` · ${esc(c.contactName)} ${esc(c.contactPhone || '')}` : ''}</dd>
        ${p ? `<dt>ผู้สูงอายุ</dt><dd>${esc(F.personName(p))}</dd>` : ''}${chk ? `<dt>มาจากการตรวจ</dt><dd>${esc(chk.code)} ${esc(chk.templateName)} (${F.date(chk.date)})</dd>` : ''}
        <dt>ความรุนแรง</dt><dd>${F.statusBadge('severity', c.severity)}</dd><dt>ผู้รับผิดชอบ / กำหนดเสร็จ</dt><dd>${esc(c.ownerName || '–')} · ${F.date(c.dueDate)}</dd>
        ${c.resolution ? `<dt>การแก้ไข</dt><dd>${esc(c.resolution)}</dd>` : ''}${c.verifyNote ? `<dt>ผลการติดตาม</dt><dd>${esc(c.verifyNote)}</dd>` : ''}<dt>เอกสาร</dt><dd>${U.attachmentsHtml(c.attachments)}</dd></dl>
        <h3 style="margin-top:10px">การติดตามผล</h3><ul class="timeline">${(c.followups || []).slice().reverse().map(x => `<li><span class="small muted">${F.dateTime(x.at)}</span> ${F.statusBadge('complaintStatus', x.status)} ${esc(x.note)} — <span class="small">${esc(x.by)}</span></li>`).join('') || '<li class="muted">ยังไม่มี</li>'}</ul>`,
      footer: [{ label: 'ปิดหน้าต่าง', onClick: x => x.close() }]
    });
    if (!A.can('quality', 'edit')) return;
    const foot = m.el.querySelector('.modal-foot');
    const steps = { open: [['in_progress', 'เริ่มดำเนินการ', ''], ['resolved', 'แก้ไขแล้ว', 'primary'], ['cancelled', 'ยกเลิกเรื่อง', 'danger']], in_progress: [['resolved', 'แก้ไขแล้ว', 'primary'], ['cancelled', 'ยกเลิกเรื่อง', 'danger']], resolved: [['closed', 'ติดตามแล้ว ปิดเรื่อง', 'primary'], ['in_progress', 'ยังไม่เรียบร้อย เปิดใหม่', '']] }[c.status] || [];
    const prompts = { in_progress: 'แผนการแก้ไข / ผู้รับผิดชอบ', resolved: 'การแก้ไขที่ทำ', closed: 'ผลการติดตาม (ยืนยันว่าไม่เกิดซ้ำ)', cancelled: 'เหตุผลที่ยกเลิก' };
    steps.forEach(([to, label, cls]) => {
      const b = U.h(`<button class="btn ${cls}">${esc(label)}</button>`);
      b.addEventListener('click', async () => { const note = await U.promptText(`${c.code}: ${label}`, prompts[to]); if (note == null) return; try { E.svc.issueStep(c.id, to, note); m.close(); U.toast('บันทึกแล้ว'); E.app.route(); } catch (e) { U.toast(e.message, 'error'); } });
      foot.insertBefore(b, foot.lastElementChild);
    });
    if (['open', 'in_progress'].includes(c.status)) { const b = U.h('<button class="btn">แก้ไขข้อมูล</button>'); b.addEventListener('click', () => { m.close(); issueForm(c); }); foot.insertBefore(b, foot.lastElementChild); }
  }

  /* ---------- แท็บ ---------- */
  function overviewTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth, C = E.calc;
    const ids = A.scopeIds(), from = F.addDays(F.today(), -90);
    const mx = C.qualityMatrix(ids, from, F.today()), is = C.issueStats(ids), pass = S.settings().qualityPassPct;
    const all = S.all('quality_checks').filter(c => (!ids || ids.includes(c.branchId)) && c.date >= from);
    const avg = all.length ? all.reduce((s, c) => s + c.score, 0) / all.length : null;
    el.appendChild(U.h(U.kpis([['คะแนนเฉลี่ย 90 วัน', avg == null ? '–' : F.pct(avg), `เกณฑ์ผ่าน ${pass}%`, avg != null && avg < pass ? 'warn' : 'accent'], ['ตรวจแล้ว (90 วัน)', F.int(all.length), 'ครั้ง'],
      ['ต่ำกว่าเกณฑ์', F.int(all.filter(c => c.score < pass).length), 'ครั้ง', all.some(c => c.score < pass) ? 'warn' : ''], ['เรื่องที่ยังเปิดอยู่', F.int(is.open), `เลยกำหนด ${is.overdue} เรื่อง`, is.overdue ? 'warn' : ''],
      ['ข้อร้องเรียน 30 วัน', F.int(is.complaints30), 'เรื่อง'], ['แก้ไขแล้วรอติดตาม', F.int(is.resolved), 'เรื่อง']])));
    const brs = A.allowedBranches().filter(b => b.status === 'active');
    const cats = Object.keys(F.labels.qualityCategory);
    el.appendChild(U.h(`<div class="card"><h3>คะแนนเฉลี่ยรายหมวด × สาขา (90 วัน)</h3><div style="overflow:auto"><table class="tbl"><thead><tr><th>หมวด</th>${brs.map(b => `<th class="num">${esc(b.code)}</th>`).join('')}</tr></thead><tbody>
      ${cats.map(k => `<tr><td>${esc(F.statusText('qualityCategory', k))}</td>${brs.map(b => { const x = mx[b.id + '|' + k]; return `<td class="num">${x ? `${scoreBadge(x.avg)}<div class="small muted">${x.n} ครั้ง · ล่าสุด ${F.date(x.last.date)}</div>` : '<span class="muted">ยังไม่ตรวจ</span>'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="small muted">ใช้เปรียบเทียบมาตรฐานระหว่างสาขา · ปรับเกณฑ์ผ่านได้ที่ตั้งค่าระบบ</p></div>`));
    const box = U.h('<div class="card" style="margin-top:14px"><h3>แนวโน้มคะแนนรายเดือน</h3><div class="chart-box" style="height:260px"><canvas></canvas></div></div>');
    el.appendChild(box);
    const months = [...Array(6)].map((_, i) => F.addMonths(F.today().slice(0, 8) + '01', i - 5).slice(0, 7));
    const ser = brs.map((b, i) => ({ label: b.code, data: months.map(mo => { const cs = S.all('quality_checks').filter(c => c.branchId === b.id && c.date.slice(0, 7) === mo); return cs.length ? +(cs.reduce((s, c) => s + c.score, 0) / cs.length).toFixed(1) : null; }), borderColor: ['#0f9488', '#f59e0b', '#6366f1', '#ef4444'][i % 4], spanGaps: true, tension: .3 }));
    setTimeout(() => { if (!box.isConnected) return; if (!window.Chart) { box.querySelector('.chart-box').innerHTML = '<span class="muted">ไม่สามารถโหลด Chart.js</span>'; return; }
      new Chart(box.querySelector('canvas'), { type: 'line', data: { labels: months.map(mo => F.monthName(mo)), datasets: ser }, options: { maintainAspectRatio: false, scales: { y: { min: 0, max: 100 } } } }); }, 30);
  }
  function checksTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth;
    if (A.can('quality', 'edit')) { const b = U.h('<div class="row" style="margin-bottom:10px"><button class="btn primary">+ บันทึกการตรวจ</button></div>'); b.querySelector('button').addEventListener('click', () => checkForm(null)); el.appendChild(b); }
    el.appendChild(U.table({
      columns: [
        { key: 'code', label: 'เลขที่' }, { key: 'date', label: 'วันที่', render: c => F.date(c.date), sort: c => c.date },
        { key: 'branch', label: 'สาขา', render: c => esc(brCode(c.branchId)), csv: c => brCode(c.branchId) },
        { key: 'category', label: 'หมวด', render: c => esc(F.statusText('qualityCategory', c.category)), csv: c => F.statusText('qualityCategory', c.category) },
        { key: 'templateName', label: 'แม่แบบ' }, { key: 'inspector', label: 'ผู้ตรวจ' },
        { key: 'fail', label: 'ไม่ผ่าน', align: 'right', render: c => { const n = (c.results || []).filter(r => r.result === 'fail').length; return n ? `<b class="text-danger">${n}</b>` : '0'; }, sort: c => (c.results || []).filter(r => r.result === 'fail').length, csv: c => (c.results || []).filter(r => r.result === 'fail').length },
        { key: 'score', label: 'คะแนน', align: 'right', render: c => scoreBadge(c.score), sort: c => c.score, csv: c => c.score }
      ],
      rows: () => S.all('quality_checks').filter(c => A.inScope(c.branchId)),
      searchFn: c => [c.code, c.templateName, c.inspector, (c.results || []).map(r => r.note).join(' ')].join(' '),
      filters: [{ key: 'category', label: 'หมวด', options: F.options(F.labels.qualityCategory) }, { key: 'pass', label: 'ผล', options: [{ value: 'pass', label: 'ผ่านเกณฑ์' }, { value: 'fail', label: 'ต่ำกว่าเกณฑ์' }], test: (c, v) => (c.score >= S.settings().qualityPassPct) === (v === 'pass') },
        ...(A.scopeIds() ? [] : [{ key: 'branchId', label: 'สาขา', options: A.allowedBranches().map(b => ({ value: b.id, label: b.code })) }])],
      defaultSort: 'date', defaultDir: 'desc', exportName: 'ผลตรวจคุณภาพ', onRowClick: c => checkForm(c)
    }));
  }
  function issuesTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth, C = E.calc;
    if (A.can('quality', 'edit')) { const b = U.h('<div class="row" style="margin-bottom:10px"><button class="btn primary">+ รับเรื่อง / บันทึกปัญหา</button></div>'); b.querySelector('button').addEventListener('click', () => issueForm(null)); el.appendChild(b); }
    el.appendChild(U.table({
      columns: [
        { key: 'code', label: 'เลขที่' }, { key: 'date', label: 'วันที่', render: c => F.date(c.date), sort: c => c.date },
        { key: 'branch', label: 'สาขา', render: c => esc(brCode(c.branchId)), csv: c => brCode(c.branchId) },
        { key: 'type', label: 'ประเภท', render: c => F.statusBadge('complaintType', c.type), csv: c => F.statusText('complaintType', c.type) },
        { key: 'title', label: 'เรื่อง', render: c => `${esc(c.title)}<div class="small muted">${esc(c.source || '')}</div>`, csv: c => c.title },
        { key: 'severity', label: 'ความรุนแรง', render: c => F.statusBadge('severity', c.severity), sort: c => ['low', 'medium', 'high', 'critical'].indexOf(c.severity), csv: c => F.statusText('severity', c.severity) },
        { key: 'owner', label: 'ผู้รับผิดชอบ', render: c => esc(c.ownerName || '–'), csv: c => c.ownerName },
        { key: 'due', label: 'กำหนดเสร็จ', render: c => F.date(c.dueDate) + (C.issueOverdue(c) ? ' ' + F.badge('เลยกำหนด', 'danger') : ''), sort: c => c.dueDate || '', csv: c => c.dueDate },
        { key: 'status', label: 'สถานะ', render: c => F.statusBadge('complaintStatus', c.status), csv: c => F.statusText('complaintStatus', c.status) }
      ],
      rows: () => S.all('complaints').filter(c => A.inScope(c.branchId)),
      searchFn: c => [c.code, c.title, c.detail, c.ownerName, c.contactName].join(' '),
      filters: [{ key: 'status', label: 'สถานะ', options: F.options(F.labels.complaintStatus), value: '' }, { key: 'open', label: 'ค้างดำเนินการ', options: [{ value: 'open', label: 'ยังไม่แก้ไข' }, { value: 'overdue', label: 'เลยกำหนด' }], test: (c, v) => v === 'overdue' ? C.issueOverdue(c) : ['open', 'in_progress'].includes(c.status) },
        { key: 'type', label: 'ประเภท', options: F.options(F.labels.complaintType) }, ...(A.scopeIds() ? [] : [{ key: 'branchId', label: 'สาขา', options: A.allowedBranches().map(b => ({ value: b.id, label: b.code })) }])],
      defaultSort: 'date', defaultDir: 'desc', exportName: 'ข้อร้องเรียนและปัญหา', onRowClick: issueDetail
    }));
  }
  function templatesTab(el) {
    const F = E.fmt, U = E.ui, A = E.auth;
    E.crud.mount(el, {
      module: 'quality', collection: 'quality_templates', title: 'แม่แบบ Checklist', singular: 'แม่แบบ', branchScoped: false,
      subtitle: 'ใช้ร่วมทุกสาขา · แก้ไขแม่แบบไม่กระทบผลตรวจที่บันทึกแล้ว', canCreate: () => A.isHQ(), canEdit: () => A.isHQ(), canDelete: () => A.isHQ(),
      inactiveValue: 'inactive', activeValue: 'active', canDeactivate: () => A.isHQ(),
      defaults: () => ({ status: 'active', category: 'cleanliness', items: [] }),
      fields: () => [
        { key: 'code', label: 'รหัส', placeholder: 'เว้นว่างเพื่อสร้างอัตโนมัติ' }, { key: 'name', label: 'ชื่อแม่แบบ', required: true },
        { key: 'category', label: 'หมวด', type: 'select', required: true, options: F.options(F.labels.qualityCategory) },
        { key: 'status', label: 'สถานะ', type: 'select', required: true, options: [{ value: 'active', label: 'ใช้งาน' }, { value: 'inactive', label: 'ปิดใช้งาน' }] },
        { key: 'items', label: 'รายการตรวจ (บรรทัดละ 1 ข้อ · ใส่ "|2" ท้ายบรรทัดเพื่อให้น้ำหนัก 2)', type: 'custom', full: true,
          render: v => U.h(`<textarea rows="8">${esc((v.items || []).map(i => i.text + (i.weight > 1 ? '|' + i.weight : '')).join('\n'))}</textarea>`),
          read: el => el.value.split('\n').map(s => s.trim()).filter(Boolean).map(s => { const [t, w] = s.split('|'); return { text: t.trim(), weight: Math.max(1, Number(w) || 1) }; }) }
      ],
      validate: v => (v.items || []).length < 2 ? { items: 'ต้องมีอย่างน้อย 2 ข้อ' } : {},
      columns: [{ key: 'code', label: 'รหัส' }, { key: 'name', label: 'ชื่อแม่แบบ' }, { key: 'category', label: 'หมวด', render: t => esc(F.statusText('qualityCategory', t.category)), csv: t => F.statusText('qualityCategory', t.category) },
        { key: 'items', label: 'จำนวนข้อ', align: 'right', render: t => (t.items || []).length, sort: t => (t.items || []).length, csv: t => (t.items || []).length },
        { key: 'status', label: 'สถานะ', render: t => t.status === 'inactive' ? F.badge('ปิดใช้งาน', 'muted') : F.badge('ใช้งาน', 'success') }],
      searchFn: t => t.name + ' ' + (t.items || []).map(i => i.text).join(' '),
      rowActions: t => A.can('quality', 'edit') && t.status !== 'inactive' ? [{ label: 'ตรวจด้วยแม่แบบนี้', cls: 'primary', onClick: () => checkForm(null, { templateId: t.id }) }] : []
    });
  }

  function render(el, params) {
    const U = E.ui;
    el.appendChild(U.h('<div class="page-head"><div><h2>บริหารคุณภาพ</h2><div class="sub">Checklist ความสะอาด อุปกรณ์ ความปลอดภัย อาหาร การดูแล · ข้อร้องเรียนและการติดตามผลการแก้ไข</div></div></div>'));
    el.appendChild(U.tabs([
      { key: 'overview', label: 'ภาพรวม', render: overviewTab },
      { key: 'checks', label: 'ผลการตรวจ', render: checksTab },
      { key: 'issues', label: 'ข้อร้องเรียน / ปัญหา', render: issuesTab },
      { key: 'templates', label: 'แม่แบบ Checklist', render: templatesTab }
    ], E.app.pickTab('quality', params, 'overview'), k => E.app.setTab('quality', k)));
  }
  E.quality = { checkForm, issueForm, issueDetail };
  E.app.register({ key: 'quality', phase: 3, render });
})(window.ECEMS);
