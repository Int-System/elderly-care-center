/* เมนู 4 — ระบบดูแลผู้สูงอายุ: ตารางการดูแลประจำวัน, บันทึกการดูแล, สัญญาณชีพ, แผนการดูแล */
(function (E) {
  'use strict';
  const esc = s => E.fmt.esc(s);
  const who = r => r.by || E.fmt.personName(E.store.get('staff', r.staffId)) || '–';
  const bedOf = p => p && p.bedId ? E.calc.bedLabel(E.store.get('beds', p.bedId)) : (p && p.customerType === 'homecare' ? 'Home Care' : '–');

  /* ช่องกรอกหลายเวลา (เก็บเป็น array ['08:00','18:00']) */
  const timesField = (key, label) => ({ key, label, type: 'custom', required: true,
    render: v => E.ui.h(`<input type="text" value="${esc((v[key] || []).join(', '))}" placeholder="08:00, 18:00">`),
    read: el => [...new Set(el.value.split(/[,\s]+/).map(x => x.trim()).filter(Boolean).map(x => /^\d:\d\d$/.test(x) ? '0' + x : x))].sort() });

  /* ผู้สูงอายุที่บันทึกได้: ผู้เข้าพัก + ลูกค้า Home Care ในสาขาที่มีสิทธิ์ */
  const carePatients = () => E.store.all('patients').filter(p => E.auth.inScope(p.branchId) && (E.calc.isResident(p) || p.homecareStatus === 'active'))
    .sort((a, b) => E.fmt.personName(a).localeCompare(E.fmt.personName(b), 'th'));
  const ptOptions = () => carePatients().map(p => ({ value: p.id, label: `${E.fmt.personName(p)} — ${bedOf(p)}` }));
  const nowVals = extra => Object.assign({ date: E.fmt.today(), time: E.fmt.nowTime() }, extra || {});
  const meStaff = () => (E.auth.user() || {}).staffId || '';
  const meName = () => { const u = E.auth.user(); return u ? u.displayName : ''; };

  /* ---------- ฟอร์มบันทึกการดูแล (ทุกประเภท) ---------- */
  function recordForm(preset = {}) {
    const F = E.fmt, U = E.ui, S = E.store;
    const typeOpts = Object.entries(F.labels.careRecordType).filter(([k]) => k !== 'task').map(([value, [label]]) => ({ value, label }));
    U.formModal({
      title: 'บันทึกการดูแล', size: 'lg', values: nowVals(Object.assign({ type: 'care' }, preset)),
      fields: v => [
        { key: 'patientId', label: 'ผู้สูงอายุ', type: 'select', required: true, options: ptOptions, full: true },
        { key: 'type', label: 'ประเภทบันทึก', type: 'select', required: true, options: typeOpts, rebuild: true },
        { key: 'date', label: 'วันที่', type: 'date', required: true },
        { key: 'time', label: 'เวลา', type: 'time', required: true },
        ...(v.type === 'meal' ? [
          { key: 'meal', label: 'มื้อ', type: 'select', required: true, options: Object.entries(F.labels.mealType).map(([value, label]) => ({ value, label })) },
          { key: 'portion', label: 'ปริมาณที่รับประทาน', type: 'select', required: true, options: F.options(F.labels.portion) },
          { key: 'fluidMl', label: 'น้ำดื่ม (มล.)', type: 'number', min: 0 }
        ] : v.type === 'excretion' ? [
          { key: 'stool', label: 'อุจจาระ', type: 'select', options: F.options(['ปกติ', 'แข็ง', 'เหลว', 'ไม่ถ่าย', 'มีเลือดปน']) },
          { key: 'urine', label: 'ปัสสาวะ', type: 'select', options: F.options(['ปกติ', 'น้อย', 'สีเข้ม', 'ใส่สายสวน', 'กลั้นไม่ได้']) }
        ] : v.type === 'incident' ? [
          { key: 'title', label: 'เหตุการณ์', required: true },
          { key: 'severity', label: 'ความรุนแรง', type: 'select', required: true, options: F.options(['ต่ำ', 'ปานกลาง', 'สูง']) },
          { key: 'action', label: 'การแก้ไข/การดำเนินการ', type: 'textarea', full: true }
        ] : v.type === 'referral' ? [
          { key: 'title', label: 'อาการ/สาเหตุที่ส่งต่อ', required: true, full: true },
          { key: 'hospital', label: 'โรงพยาบาลที่ส่งต่อ', required: true, help: 'ทะเบียนโรงพยาบาลมาใน Phase 3' },
          { key: 'departAt', label: 'เวลาออกจากศูนย์', type: 'time' },
          { key: 'result', label: 'ผลการรักษา/ผลการดำเนินการ', type: 'textarea', full: true }
        ] : [
          { key: 'title', label: v.type === 'activity' ? 'กิจกรรม' : 'หัวข้อการดูแล', required: true, full: true }
        ]),
        { key: 'detail', label: 'รายละเอียด', type: 'textarea', required: ['incident', 'referral'].includes(v.type), full: true }
      ],
      validate: v => { const e = {}; if (v.date > F.today()) e.date = 'บันทึกล่วงหน้าไม่ได้'; return e; },
      onSave: v => {
        const p = S.get('patients', v.patientId);
        const rec = Object.assign({}, v, { branchId: p.branchId, at: v.date + 'T' + v.time, staffId: meStaff(), by: meName() });
        if (v.type === 'meal') rec.title = F.labels.mealType[v.meal];
        if (v.type === 'excretion') rec.title = 'การขับถ่าย';
        S.insert('care_records', rec, { summary: `${F.statusText('careRecordType', v.type)}: ${F.personName(p)}${rec.title ? ' — ' + rec.title : ''}` });
        U.toast('บันทึกแล้ว');
        if (v.type === 'incident' || v.type === 'referral') U.toast('บันทึกเหตุการณ์แล้ว — ระบบเหตุฉุกเฉิน/คุณภาพจะเชื่อมใน Phase 3', 'warn', 5000);
        E.app.route();
      }
    });
  }

  /* ---------- ฟอร์มสัญญาณชีพ ---------- */
  function vitalsForm(preset = {}) {
    const F = E.fmt, U = E.ui, S = E.store, L = S.settings().vitalLimits;
    U.formModal({
      title: 'บันทึกสัญญาณชีพ', size: 'lg', values: nowVals(preset),
      intro: `<p class="small muted">เกณฑ์ผิดปกติ: ความดัน ${L.sysMin}–${L.sysMax}/${L.diaMin}–${L.diaMax} · อุณหภูมิ ${L.tempMin}–${L.tempMax}°C · ชีพจร ${L.pulseMin}–${L.pulseMax} · SpO₂ ≥ ${L.spo2Min}% (ตั้งค่าได้)</p>`,
      fields: [
        { key: 'patientId', label: 'ผู้สูงอายุ', type: 'select', required: true, options: ptOptions, full: true },
        { key: 'date', label: 'วันที่', type: 'date', required: true }, { key: 'time', label: 'เวลา', type: 'time', required: true },
        { key: 'sys', label: 'ความดันตัวบน (mmHg)', type: 'number', min: 40, max: 260 }, { key: 'dia', label: 'ความดันตัวล่าง (mmHg)', type: 'number', min: 20, max: 180 },
        { key: 'temp', label: 'อุณหภูมิ (°C)', type: 'number', step: 0.1, min: 30, max: 43 }, { key: 'pulse', label: 'ชีพจร (ครั้ง/นาที)', type: 'number', min: 20, max: 220 },
        { key: 'spo2', label: 'ออกซิเจนปลายนิ้ว SpO₂ (%)', type: 'number', min: 50, max: 100 }, { key: 'weight', label: 'น้ำหนัก (กก.)', type: 'number', step: 0.1, min: 20, max: 200 },
        { key: 'sugar', label: 'น้ำตาลปลายนิ้ว (mg/dL)', type: 'number', min: 20, max: 600 },
        { key: 'note', label: 'หมายเหตุ', type: 'textarea', full: true }
      ],
      validate: v => {
        const e = {};
        if (['sys', 'dia', 'temp', 'pulse', 'spo2', 'weight', 'sugar'].every(k => v[k] == null)) e.sys = 'กรอกค่าอย่างน้อย 1 รายการ';
        if (v.sys != null && v.dia != null && v.dia >= v.sys) e.dia = 'ความดันตัวล่างต้องน้อยกว่าตัวบน';
        if (v.date > F.today()) e.date = 'บันทึกล่วงหน้าไม่ได้';
        return e;
      },
      onSave: v => {
        const p = S.get('patients', v.patientId);
        const rec = { patientId: p.id, branchId: p.branchId, at: v.date + 'T' + v.time, staffId: meStaff(), by: meName(), note: v.note || '' };
        ['sys', 'dia', 'temp', 'pulse', 'spo2', 'weight', 'sugar'].forEach(k => { if (v[k] != null) rec[k] = v[k]; });
        S.insert('vitals', rec, { summary: `บันทึกสัญญาณชีพ ${F.personName(p)}` });
        const fl = E.calc.vitalFlags(rec);
        if (fl.length) U.alertBox(`พบค่าผิดปกติ: ${fl.map(k => ({ sys: 'ความดันตัวบน', dia: 'ความดันตัวล่าง', temp: 'อุณหภูมิ', pulse: 'ชีพจร', spo2: 'SpO₂' })[k]).join(', ')}\nกรุณาแจ้งพยาบาลและติดตามอาการ`, 'สัญญาณชีพผิดปกติ');
        else U.toast('บันทึกแล้ว');
        E.app.route();
      }
    });
  }

  const vCell = (v, k, unit) => {
    if (v[k] == null) return '–';
    const bad = E.calc.vitalFlags(v).includes(k);
    return `<span style="${bad ? 'color:var(--danger);font-weight:700' : ''}">${E.fmt.esc(v[k])}${unit || ''}${bad ? ' ⚠' : ''}</span>`;
  };
  const bp = v => {
    if (v.sys == null) return '–';
    const f = E.calc.vitalFlags(v), bad = f.includes('sys') || f.includes('dia');
    return `<span style="${bad ? 'color:var(--danger);font-weight:700' : ''}">${v.sys}/${v.dia == null ? '–' : v.dia}${bad ? ' ⚠' : ''}</span>`;
  };

  /* ---------- กราฟแนวโน้มสัญญาณชีพ ---------- */
  function trend(patientId) {
    const S = E.store, F = E.fmt, U = E.ui;
    const p = S.get('patients', patientId);
    const list = S.all('vitals').filter(v => v.patientId === patientId).sort((a, b) => a.at.localeCompare(b.at)).slice(-30);
    const body = U.h(`<div><p class="muted small">${esc(F.personName(p))} · ${esc(bedOf(p))} · ${list.length} ครั้งล่าสุด</p>
      <div class="grid grid-2"><div class="chart-box" style="height:260px"><canvas></canvas></div><div class="chart-box" style="height:260px"><canvas></canvas></div></div></div>`);
    const tbl = U.table({
      columns: [{ key: 'at', label: 'วันเวลา', render: v => F.dateTime(v.at), sort: v => v.at }, { key: 'bp', label: 'ความดัน', render: bp }, { key: 'temp', label: 'อุณหภูมิ', render: v => vCell(v, 'temp') },
        { key: 'pulse', label: 'ชีพจร', render: v => vCell(v, 'pulse') }, { key: 'spo2', label: 'SpO₂', render: v => vCell(v, 'spo2', '%') }, { key: 'weight', label: 'น้ำหนัก', render: v => v.weight == null ? '–' : v.weight }, { key: 'by', label: 'ผู้บันทึก', render: v => esc(who(v)) }],
      rows: () => list.slice().reverse(), searchFn: false, pageSize: 8, exportName: 'สัญญาณชีพ_' + (p.code || '')
    });
    body.appendChild(tbl);
    U.modal({ title: 'แนวโน้มสัญญาณชีพ', body, size: 'xl' });
    if (!window.Chart) { body.querySelectorAll('.chart-box').forEach(x => { x.innerHTML = '<p class="muted small">ไม่สามารถโหลด Chart.js ได้ (ออฟไลน์)</p>'; }); return; }
    const labels = list.map(v => F.date(v.at.slice(0, 10)).slice(0, 5) + ' ' + v.at.slice(11, 16));
    const cv = body.querySelectorAll('canvas');
    const opt = { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' } } };
    new Chart(cv[0], { type: 'line', data: { labels, datasets: [
      { label: 'ความดันตัวบน', data: list.map(v => v.sys), borderColor: '#b91c1c', backgroundColor: '#b91c1c', tension: .25, spanGaps: true },
      { label: 'ความดันตัวล่าง', data: list.map(v => v.dia), borderColor: '#f97316', backgroundColor: '#f97316', tension: .25, spanGaps: true },
      { label: 'ชีพจร', data: list.map(v => v.pulse), borderColor: '#0f766e', backgroundColor: '#0f766e', tension: .25, spanGaps: true }] }, options: opt });
    new Chart(cv[1], { type: 'line', data: { labels, datasets: [
      { label: 'อุณหภูมิ (°C)', data: list.map(v => v.temp), borderColor: '#c2410c', backgroundColor: '#c2410c', yAxisID: 'y', tension: .25, spanGaps: true },
      { label: 'SpO₂ (%)', data: list.map(v => v.spo2), borderColor: '#1d4ed8', backgroundColor: '#1d4ed8', yAxisID: 'y1', tension: .25, spanGaps: true }] },
      options: Object.assign({}, opt, { scales: { y: { position: 'left', suggestedMin: 35, suggestedMax: 39 }, y1: { position: 'right', suggestedMin: 85, suggestedMax: 100, grid: { drawOnChartArea: false } } } }) });
  }

  /* ---------- ตารางการดูแลประจำวัน ---------- */
  let dayState = { date: null, mine: null };
  const rank = (t, date) => t.status === 'done' ? '3' : t.status === 'overdue' ? '0' : date === E.fmt.today() && E.fmt.toMin(t.time) - E.fmt.toMin(E.fmt.nowTime()) <= 60 ? '1' : '2';
  /* บันทึกงานตามแผน: กดครั้งเดียว (เวลาปัจจุบัน) หรือเปิดฟอร์มใส่หมายเหตุ — ใช้ร่วมกับหน้างานกะนี้ */
  function quickDone(t, date, extra) {
    try {
      const F = E.fmt, r = E.svc.completeTask(Object.assign({ planId: t.plan.id, date, time: t.time, doneTime: date === F.today() ? F.nowTime() : t.time }, extra));
      E.ui.toastUndo(`บันทึกแล้ว: ${t.plan.task} — ${F.personName(t.patient)}`, () => E.svc.undoTask(r.id));
      E.app.route();
      return true;
    } catch (e) { E.ui.toast(e.message, 'error', 5000); return false; }
  }
  function taskForm(t, date) {
    const F = E.fmt;
    E.ui.formModal({ title: `${t.plan.task} — ${F.personName(t.patient)}`, size: 'md', values: { time: date === F.today() ? F.nowTime() : t.time, detail: '' },
      fields: [{ key: 'time', label: 'เวลาที่ทำ', type: 'time', required: true }, { key: 'detail', label: 'หมายเหตุ/สิ่งที่พบ', type: 'textarea' }],
      onSave: v => quickDone(t, date, { doneTime: v.time, detail: v.detail }) });
  }
  function todayTab(el) {
    const S = E.store, F = E.fmt, C = E.calc, U = E.ui, A = E.auth;
    const edit = A.can('care', 'edit');
    const date = dayState.date || F.today();
    const cs = C.currentShift();
    const mine = A.role() === 'staff' && meStaff() ? (dayState.mine == null ? !!C.myPatientIds(cs.date, cs.shift).length : dayState.mine) : false;
    const myIds = mine ? C.myPatientIds(cs.date, cs.shift) : null;
    const tasks = C.careTasks(date, A.scopeIds(), myIds);
    const done = tasks.filter(t => t.status === 'done').length, over = tasks.filter(t => t.status === 'overdue').length;
    const bar = U.h(`<div class="row" style="margin-bottom:12px"><label>วันที่ <input type="date" value="${date}" max="${F.today()}"></label>
      ${A.role() === 'staff' && meStaff() ? `<label class="chk"><input type="checkbox" ${mine ? 'checked' : ''}> เฉพาะผู้สูงอายุที่ฉันดูแลกะนี้ (${myIds ? myIds.length : C.myPatientIds(cs.date, cs.shift).length} คน)</label>` : ''}
      <div class="spacer"></div><span class="badge tone-success">ทำแล้ว ${done}</span><span class="badge tone-danger">เลยเวลา ${over}</span><span class="badge">ทั้งหมด ${tasks.length}</span></div>`);
    bar.querySelector('input[type=date]').addEventListener('change', e => { dayState.date = e.target.value; E.app.route(); });
    const chk = bar.querySelector('input[type=checkbox]'); if (chk) chk.addEventListener('change', e => { dayState.mine = e.target.checked; E.app.route(); });
    el.appendChild(bar);
    el.appendChild(U.table({
      columns: [
        { key: 'time', label: 'เวลา', render: t => `<b>${t.time}</b>`, sort: t => t.time },
        { key: 'pt', label: 'ผู้สูงอายุ', render: t => `<a href="#/patients/${t.patient.id}">${esc(F.personName(t.patient))}</a><div class="small muted">${esc(bedOf(t.patient))}</div>`, sort: t => F.personName(t.patient), csv: t => F.personName(t.patient) },
        { key: 'task', label: 'งานดูแล', render: t => esc(t.plan.task), csv: t => t.plan.task },
        { key: 'carer', label: 'ผู้ดูแลกะนี้', render: t => { const s = date === cs.date ? C.caregiverNow(t.patient.id) : null; return s ? esc(F.personName(s)) : '–'; }, csv: false },
        { key: 'status', label: 'สถานะ', render: t => t.status === 'done' ? F.badge('✓ ทำแล้ว ' + (t.record.at || '').slice(11, 16), 'success') + `<div class="small muted">${esc(who(t.record))}</div>` : t.status === 'overdue' ? F.badge('เลยเวลา', 'danger') : F.badge('รอดำเนินการ', 'info'), sort: t => rank(t, date) + t.time, csv: t => t.status }
      ],
      rows: () => tasks, searchFn: t => F.personName(t.patient) + ' ' + t.plan.task + ' ' + bedOf(t.patient),
      filters: [{ key: 'status', label: 'สถานะ', options: [{ value: 'pending', label: 'รอดำเนินการ' }, { value: 'overdue', label: 'เลยเวลา' }, { value: 'done', label: 'ทำแล้ว' }] }],
      defaultSort: 'status', pageSize: 25, exportName: 'ตารางการดูแล_' + date,   // เลยเวลา → ถึงเวลา → ถัดไป → ทำแล้ว
      actions: t => edit && t.status !== 'done' ? [{ label: 'ทำแล้ว', cls: 'primary', title: 'บันทึกว่าทำแล้วตอนนี้ (เลิกทำได้)', onClick: () => quickDone(t, date) }, { label: 'ใส่หมายเหตุ', onClick: () => taskForm(t, date) }] : []
    }));
  }

  function recordsTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, A = E.auth;
    const ids = A.scopeIds();
    el.appendChild(U.table({
      columns: [
        { key: 'at', label: 'วันเวลา', render: r => F.date(r.date) + ' ' + esc(r.time || ''), sort: r => r.date + (r.time || ''), csv: r => r.date + ' ' + (r.time || '') },
        { key: 'pt', label: 'ผู้สูงอายุ', render: r => { const p = S.get('patients', r.patientId); return p ? `<a href="#/patients/${p.id}">${esc(F.personName(p))}</a>` : '–'; }, csv: r => F.personName(S.get('patients', r.patientId)) },
        { key: 'type', label: 'ประเภท', render: r => F.statusBadge('careRecordType', r.type), csv: r => F.statusText('careRecordType', r.type) },
        { key: 'title', label: 'รายการ', render: r => esc(recTitle(r)), csv: r => recTitle(r) },
        { key: 'detail', label: 'รายละเอียด', render: r => esc(recDetail(r)), csv: r => recDetail(r) },
        { key: 'by', label: 'ผู้บันทึก', render: r => esc(who(r)), csv: r => who(r) }
      ],
      rows: () => S.all('care_records').filter(r => !ids || ids.includes(r.branchId)),
      searchFn: r => F.personName(S.get('patients', r.patientId)) + ' ' + recTitle(r) + ' ' + recDetail(r),
      filters: [{ key: 'type', label: 'ประเภท', options: F.options(F.labels.careRecordType) },
        { key: 'd', label: 'ช่วง', options: [{ value: '1', label: 'วันนี้' }, { value: '7', label: '7 วันล่าสุด' }, { value: '30', label: '30 วันล่าสุด' }], test: (r, v) => r.date >= F.addDays(F.today(), -(Number(v) - 1)) }],
      defaultSort: 'at', defaultDir: 'desc', pageSize: 20, exportName: 'บันทึกการดูแล'
    }));
  }
  const recTitle = r => r.title || (r.type === 'meal' ? E.fmt.labels.mealType[r.meal] : r.type === 'task' ? ((E.store.get('care_plans', r.planId) || {}).task || 'ดูแลตามแผน') : E.fmt.statusText('careRecordType', r.type));
  const recDetail = r => [r.portion ? E.fmt.statusText('portion', r.portion) : '', r.fluidMl ? `น้ำ ${r.fluidMl} มล.` : '', r.stool ? `อุจจาระ: ${r.stool}` : '', r.urine ? `ปัสสาวะ: ${r.urine}` : '', r.severity ? `ความรุนแรง: ${r.severity}` : '', r.hospital ? `ส่งต่อ: ${r.hospital}` : '', r.detail || '', r.action ? `แก้ไข: ${r.action}` : '', r.result ? `ผล: ${r.result}` : ''].filter(Boolean).join(' · ');

  function vitalsTab(el) {
    const S = E.store, F = E.fmt, U = E.ui, C = E.calc, A = E.auth;
    const pts = carePatients().filter(p => p.status === 'admitted' || p.status === 'home_leave');
    const latest = {}; S.all('vitals').forEach(v => { if (!latest[v.patientId] || v.at > latest[v.patientId].at) latest[v.patientId] = v; });
    const since = F.localISO(new Date(Date.now() - 86400000));
    el.appendChild(U.h('<p class="small muted">ค่าล่าสุดของผู้เข้าพักแต่ละคน — ค่าที่ผิดปกติแสดงสีแดง ⚠ · คลิกแถวเพื่อดูกราฟแนวโน้ม</p>'));
    el.appendChild(U.table({
      columns: [
        { key: 'pt', label: 'ผู้สูงอายุ', render: p => `<b>${esc(F.personName(p))}</b><div class="small muted">${esc(bedOf(p))}</div>`, sort: p => F.personName(p), csv: p => F.personName(p) },
        { key: 'at', label: 'วัดล่าสุด', render: p => latest[p.id] ? F.dateTime(latest[p.id].at) + (latest[p.id].at < since ? ' ' + F.badge('เกิน 24 ชม.', 'warn') : '') : F.badge('ยังไม่มีข้อมูล', 'muted'), sort: p => latest[p.id] ? latest[p.id].at : '', csv: p => latest[p.id] ? latest[p.id].at : '' },
        { key: 'bp', label: 'ความดัน', render: p => latest[p.id] ? bp(latest[p.id]) : '–', csv: p => latest[p.id] && latest[p.id].sys ? latest[p.id].sys + '/' + latest[p.id].dia : '' },
        { key: 'temp', label: 'อุณหภูมิ', render: p => latest[p.id] ? vCell(latest[p.id], 'temp') : '–', csv: p => (latest[p.id] || {}).temp },
        { key: 'pulse', label: 'ชีพจร', render: p => latest[p.id] ? vCell(latest[p.id], 'pulse') : '–', csv: p => (latest[p.id] || {}).pulse },
        { key: 'spo2', label: 'SpO₂', render: p => latest[p.id] ? vCell(latest[p.id], 'spo2', '%') : '–', csv: p => (latest[p.id] || {}).spo2 },
        { key: 'flag', label: 'สถานะ', render: p => !latest[p.id] ? '–' : C.vitalFlags(latest[p.id]).length ? F.badge('ผิดปกติ', 'danger') : F.badge('ปกติ', 'success'), sort: p => latest[p.id] ? -C.vitalFlags(latest[p.id]).length : 1, csv: p => latest[p.id] && C.vitalFlags(latest[p.id]).length ? 'ผิดปกติ' : 'ปกติ' }
      ],
      rows: () => pts, searchFn: p => F.personName(p) + ' ' + bedOf(p),
      filters: [{ key: 'f', label: 'สถานะ', options: [{ value: 'bad', label: 'ผิดปกติ' }, { value: 'old', label: 'ยังไม่วัดใน 24 ชม.' }], test: (p, v) => v === 'bad' ? latest[p.id] && C.vitalFlags(latest[p.id]).length > 0 : !latest[p.id] || latest[p.id].at < since }],
      defaultSort: 'flag', pageSize: 20, exportName: 'สัญญาณชีพล่าสุด', onRowClick: p => trend(p.id),
      actions: p => A.can('care', 'edit') ? [{ label: '+ วัด', onClick: () => vitalsForm({ patientId: p.id }) }, { label: 'กราฟ', cls: 'ghost', onClick: () => trend(p.id) }] : [{ label: 'กราฟ', cls: 'ghost', onClick: () => trend(p.id) }]
    }));
  }

  function plansTab(el) {
    const F = E.fmt, A = E.auth, S = E.store;
    E.crud.mount(el, {
      module: 'care', collection: 'care_plans', title: 'แผนการดูแลรายบุคคล', singular: 'แผนการดูแล', subtitle: 'แต่ละแผนสร้างรายการในตารางการดูแลประจำวันตามเวลาที่กำหนด',
      unique: [], canCreate: () => A.role() !== 'staff', canEdit: () => A.role() !== 'staff', canDelete: () => A.role() !== 'staff',
      rows: () => S.all('care_plans').filter(x => A.inScope(x.branchId)),
      defaults: () => ({ active: true, durationMin: 10, category: 'care', times: ['08:00'] }),
      fields: v => [
        { key: 'patientId', label: 'ผู้สูงอายุ', type: 'select', required: true, options: ptOptions, full: true },
        { key: 'task', label: 'งานดูแล', required: true, placeholder: 'เช่น พลิกตัว, วัดสัญญาณชีพ, ช่วยอาบน้ำ' },
        { key: 'category', label: 'หมวด', type: 'select', required: true, options: [{ value: 'care', label: 'การดูแล' }, { value: 'activity', label: 'กิจกรรม' }] },
        timesField('times', 'เวลา (คั่นด้วยจุลภาค เช่น 06:00, 10:00)'),
        { key: 'durationMin', label: 'ใช้เวลาประมาณ (นาที)', type: 'number', min: 1, max: 240 },
        { key: 'active', label: 'ใช้งานแผนนี้', type: 'checkbox' },
        { key: 'note', label: 'หมายเหตุ', type: 'textarea' }
      ],
      validate: v => (v.times || []).every(F.isTime) ? {} : { times: 'รูปแบบเวลา HH:MM คั่นด้วยจุลภาค' },
      beforeSave: v => { v.branchId = (S.get('patients', v.patientId) || {}).branchId; return v; },
      columns: [
        { key: 'pt', label: 'ผู้สูงอายุ', render: x => esc(F.personName(S.get('patients', x.patientId))), sort: x => F.personName(S.get('patients', x.patientId)), csv: x => F.personName(S.get('patients', x.patientId)) },
        { key: 'task', label: 'งานดูแล' },
        { key: 'times', label: 'เวลา', render: x => esc((x.times || []).join(', ')), csv: x => (x.times || []).join(' ') },
        { key: 'durationMin', label: 'นาที', align: 'right' },
        { key: 'active', label: 'สถานะ', render: x => x.active === false ? F.badge('หยุดใช้', 'muted') : F.badge('ใช้งาน', 'success') }
      ],
      searchFn: x => F.personName(S.get('patients', x.patientId)) + ' ' + x.task
    });
  }

  function render(el, params) {
    const U = E.ui, A = E.auth, C = E.calc, F = E.fmt;
    const edit = A.can('care', 'edit');
    const head = U.h(`<div class="page-head"><div><h2>ระบบดูแลผู้สูงอายุ</h2><div class="sub">กะปัจจุบัน: เวร${F.statusText('shiftType', C.currentShift().shift)} ${F.date(C.currentShift().date)} · ทุกบันทึกเก็บวัน เวลา และผู้บันทึก</div></div><div class="spacer"></div><div class="row acts"></div></div>`);
    if (edit) {
      const b1 = U.h('<button class="btn primary">+ บันทึกการดูแล</button>'); b1.addEventListener('click', () => recordForm());
      const b2 = U.h('<button class="btn">+ สัญญาณชีพ</button>'); b2.addEventListener('click', () => vitalsForm());
      const b3 = U.h('<button class="btn">เหตุการณ์ผิดปกติ</button>'); b3.addEventListener('click', () => recordForm({ type: 'incident' }));
      head.querySelector('.acts').append(b1, b2, b3);
    }
    el.appendChild(head);
    el.appendChild(U.tabs([
      { key: 'today', label: 'ตารางการดูแลประจำวัน', render: todayTab },
      { key: 'records', label: 'บันทึกการดูแล', render: recordsTab },
      { key: 'vitals', label: 'สัญญาณชีพ', render: vitalsTab },
      { key: 'plans', label: 'แผนการดูแล', render: plansTab },
      ...(A.canViewHealth() ? [{ key: 'handover', label: 'ส่งเวร', render: E.handover.tab }, { key: 'assess', label: 'แบบประเมิน', render: E.assess.tab }, { key: 'family', label: 'รายงานให้ญาติ', render: E.family.tab }] : [])
    ], E.app.pickTab('care', params, 'today'), k => E.app.setTab('care', k)));
  }

  E.care = { quickDone, taskForm, timesField, ptOptions, carePatients, bedOf, recordForm, vitalsForm, trend, recTitle, recDetail, who };
  E.app.register({ key: 'care', phase: 2, render });
})(window.ECEMS);
