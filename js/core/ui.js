/* ECEMS — UI กลาง: modal, confirm, toast, ตาราง, ฟอร์ม, แท็บ */
(function (E) {
  'use strict';
  const U = {};
  const esc = s => E.fmt.esc(s);

  U.h = html => { const t = document.createElement('template'); t.innerHTML = String(html).trim(); return t.content.firstElementChild; };
  U.$ = (sel, root) => (root || document).querySelector(sel);
  U.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  /* ---------- Toast ---------- */
  U.toast = (msg, type = 'success', ms = 3200, action) => {   // action = { label, onClick } เช่น ปุ่มเลิกทำ
    const root = document.getElementById('toast-root');
    if (!root) return alert(msg);
    const el = U.h(`<div class="toast ${type}" role="status">${esc(msg)}</div>`);
    if (action) {
      const b = U.h(`<button type="button" class="act">${esc(action.label)}</button>`);
      b.addEventListener('click', () => { el.remove(); action.onClick(); });
      el.appendChild(b);
    }
    root.appendChild(el);
    setTimeout(() => el.remove(), ms);
  };
  /* แจ้งว่าบันทึกแล้ว พร้อมปุ่มเลิกทำ — undo() ทำงานผ่าน service ที่ตรวจสิทธิ์และเวลาเอง */
  U.toastUndo = (msg, undo, type = 'success') => U.toast(msg, type, 8000, { label: 'เลิกทำ', onClick: () => {
    try { undo(); U.toast('เลิกทำแล้ว', 'info'); } catch (e) { U.toast(e.message, 'error', 5000); }
    E.app.route();
  } });

  /* ---------- Modal ---------- */
  U.openModals = 0;
  U.modal = ({ title, body, footer, size, onClose, canClose }) => {   // canClose() → false = ยังไม่ปิด (ใช้เตือนฟอร์มค้าง)
    const back = U.h(`<div class="modal-back"><div class="modal ${size || ''}" role="dialog" aria-modal="true">
      <div class="modal-head"><h3>${esc(title || '')}</h3><button class="x" aria-label="ปิด">×</button></div>
      <div class="modal-body"></div><div class="modal-foot"></div></div></div>`);
    const bodyEl = back.querySelector('.modal-body');
    if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.appendChild(body);
    const foot = back.querySelector('.modal-foot');
    const api = {
      el: back, body: bodyEl,
      tryClose: () => { if (!canClose || canClose(api) !== false) api.close(); },
      close: () => { if (!back.isConnected) return; back.remove(); U.openModals--; document.removeEventListener('keydown', onKey); if (onClose) onClose(); }
    };
    (footer || [{ label: 'ปิด', onClick: () => api.close() }]).forEach(b => {
      const btn = U.h(`<button type="button" class="btn ${b.cls || ''}">${esc(b.label)}</button>`);
      btn.addEventListener('click', () => b.onClick && b.onClick(api, btn));
      foot.appendChild(btn);
    });
    if (!foot.children.length) foot.remove();
    back.querySelector('.x').addEventListener('click', () => api.tryClose());
    back.addEventListener('mousedown', e => { if (e.target === back) api.tryClose(); });
    function onKey(e) { if (e.key === 'Escape' && !back.nextElementSibling) api.tryClose(); }   // Esc ปิดเฉพาะหน้าต่างบนสุด
    document.addEventListener('keydown', onKey);
    document.getElementById('modal-root').appendChild(back);
    U.openModals++;
    const first = bodyEl.querySelector('input:not([readonly]),select,textarea');
    if (first) setTimeout(() => first.focus(), 30);
    return api;
  };

  U.confirm = (message, opts = {}) => new Promise(resolve => {
    let done = false;
    const m = U.modal({
      title: opts.title || 'ยืนยันการทำรายการ', size: 'sm',
      body: `<p style="margin:0;white-space:pre-line">${esc(message)}</p>`,
      footer: [
        { label: opts.cancelLabel || 'ยกเลิก', onClick: a => a.close() },
        { label: opts.okLabel || 'ยืนยัน', cls: opts.danger ? 'solid-danger' : 'primary', onClick: a => { done = true; a.close(); resolve(true); } }
      ],
      onClose: () => { if (!done) resolve(false); }
    });
    return m;
  });

  U.alertBox = (message, title) => U.modal({ title: title || 'แจ้งเตือน', size: 'sm', body: `<p style="margin:0;white-space:pre-line">${esc(message)}</p>` });

  /* ถามข้อความ (เช่น เหตุผล) — คืนค่า null ถ้ายกเลิก */
  U.promptText = (title, label, opts = {}) => new Promise(resolve => {
    let done = false;
    const body = U.h(`<div class="field"><label class="lbl">${esc(label)}${opts.required !== false ? ' <span class="req">*</span>' : ''}</label>
      <textarea rows="3"></textarea><div class="err"></div></div>`);
    if (opts.value != null) body.querySelector('textarea').value = opts.value;
    U.modal({
      title, size: 'sm', body,
      footer: [
        { label: 'ยกเลิก', onClick: a => a.close() },
        {
          label: opts.okLabel || 'ยืนยัน', cls: opts.danger ? 'solid-danger' : 'primary', onClick: a => {
            const v = body.querySelector('textarea').value.trim();
            if (opts.required !== false && !v) { body.querySelector('.err').textContent = 'กรุณากรอก' + label; body.classList.add('invalid'); return; }
            done = true; a.close(); resolve(v);
          }
        }
      ],
      onClose: () => { if (!done) resolve(null); }
    });
  });

  /* ---------- Tabs ---------- */
  U.tabs = (tabs, active, onChange) => {
    const wrap = U.h('<div><div class="tabs" role="tablist"></div><div class="tab-body"></div></div>');
    const bar = wrap.firstElementChild, body = wrap.lastElementChild;
    const show = key => {
      const t = tabs.find(x => x.key === key) || tabs[0];
      U.$$('button', bar).forEach(b => b.classList.toggle('active', b.dataset.k === t.key));
      body.innerHTML = '';
      try { t.render(body); } catch (e) { console.error(e); body.innerHTML = `<div class="alert danger">เกิดข้อผิดพลาด: ${esc(e.message)}</div>`; }
      if (onChange) onChange(t.key);
      requestAnimationFrame(() => { const b = bar.querySelector('.active'); if (b) bar.scrollLeft = b.offsetLeft - bar.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2; });   // จอแคบ: เลื่อนให้เห็นแท็บที่เปิดอยู่
    };
    tabs.forEach(t => {
      const b = U.h(`<button type="button" role="tab" data-k="${esc(t.key)}">${esc(t.label)}</button>`);
      b.addEventListener('click', () => show(t.key));
      bar.appendChild(b);
    });
    show(active || tabs[0].key);
    wrap.show = show;
    return wrap;
  };

  U.empty = (text, actionLabel, onAction) => {
    const el = U.h(`<div class="empty"><div class="icon">${E.icon('inbox')}</div><div>${esc(text)}</div></div>`);
    if (actionLabel) {
      const b = U.h(`<button class="btn primary" style="margin-top:12px">${esc(actionLabel)}</button>`);
      b.addEventListener('click', onAction);
      el.appendChild(b);
    }
    return el;
  };
  U.spinner = () => U.h('<div class="spinner" aria-label="กำลังโหลด"></div>');

  /* ---------- CSV export ---------- */
  U.downloadText = (filename, text, mime) => {
    const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  U.exportCSV = (filename, headers, rows) => {
    const q = v => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const text = '﻿' + [headers.map(q).join(','), ...rows.map(r => r.map(q).join(','))].join('\r\n');
    U.downloadText(filename.endsWith('.csv') ? filename : filename + '.csv', text, 'text/csv;charset=utf-8');
  };
  const stripHtml = h => { const d = document.createElement('div'); d.innerHTML = h == null ? '' : String(h); return d.textContent.trim(); };

  /* ---------- Data table ----------
   * opts: { columns:[{key,label,render(row),sort(row),csv(row),align,cls}], rows: array|fn, searchFn(row)->string,
   *         filters:[{key,label,options:[{value,label}],test(row,v)}], pageSize, exportName, onRowClick,
   *         actions(row)->[{label,cls,onClick}], emptyText, emptyAction:{label,onClick}, toolbar: element|html, footer(rows)->html } */
  /* จำคำค้น ตัวกรอง การเรียง และหน้าของแต่ละตาราง ระหว่างเปิดระบบอยู่ (แยกตามผู้ใช้และหน้า) */
  const tableMem = new Map();
  U.table = opts => {
    const memKey = [(E.store.session() || {}).userId, location.hash.split('?')[0], opts.columns.map(c => c.key).join()].join('|');
    const st = Object.assign({ q: '', f: {}, sort: opts.defaultSort || null, dir: opts.defaultDir || 'asc', page: 1, size: opts.pageSize || 15 }, tableMem.get(memKey));
    st.f = Object.assign({}, st.f);
    const el = U.h('<div class="card"><div class="tbl-toolbar"></div><div class="tbl-wrap"></div><div class="pager"></div></div>');
    const bar = el.querySelector('.tbl-toolbar'), wrap = el.querySelector('.tbl-wrap'), pager = el.querySelector('.pager');
    if (opts.searchFn !== false) {
      const s = U.h(`<input type="search" placeholder="${esc(opts.searchPlaceholder || 'ค้นหา…')}" aria-label="ค้นหา">`);
      s.value = st.q;
      s.addEventListener('input', () => { st.q = s.value.trim().toLowerCase(); st.page = 1; render(); });
      bar.appendChild(s);
    }
    (opts.filters || []).forEach(f => {
      const sel = U.h(`<select aria-label="${esc(f.label)}"><option value="">${esc(f.label)}: ทั้งหมด</option>${(typeof f.options === 'function' ? f.options() : f.options).map(o => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('')}</select>`);
      if (f.value != null) { sel.value = f.value; st.f[f.key] = f.value; }
      else if (st.f[f.key]) { sel.value = st.f[f.key]; if (sel.value !== st.f[f.key]) { sel.value = ''; st.f[f.key] = ''; } }
      sel.addEventListener('change', () => { st.f[f.key] = sel.value; st.page = 1; render(); });
      bar.appendChild(sel);
    });
    const sortable = opts.columns.filter(c => c.sortable !== false && c.label);
    const clear = U.h('<button type="button" class="btn sm ghost tbl-clear" hidden>ล้างตัวกรอง</button>');
    clear.addEventListener('click', () => { st.q = ''; st.f = {}; st.page = 1; bar.querySelectorAll('input[type=search]').forEach(x => { x.value = ''; }); bar.querySelectorAll('select:not(.tbl-sort)').forEach(x => { x.value = ''; }); render(); });
    if (opts.searchFn !== false || (opts.filters || []).length) {
      const so = U.h(`<select class="tbl-sort" aria-label="เรียงตาม">${sortable.map(c => `<option value="${esc(c.key)}">เรียงตาม ${esc(c.label)}</option>`).join('')}</select>`);   // เห็นเฉพาะมือถือ (หัวตารางถูกซ่อน)
      if (st.sort) so.value = st.sort;
      so.addEventListener('change', () => { st.sort = so.value; st.dir = 'asc'; st.page = 1; render(); });
      bar.append(so, clear);
    }
    bar.appendChild(U.h('<div class="spacer"></div>'));
    if (opts.toolbar) bar.appendChild(typeof opts.toolbar === 'string' ? U.h(opts.toolbar) : opts.toolbar);
    if (opts.exportName) {
      const b = U.h('<button class="btn sm" type="button">Export CSV</button>');
      b.addEventListener('click', () => {
        const rows = filtered();
        const cols = opts.columns.filter(c => c.csv !== false);
        U.exportCSV(opts.exportName, cols.map(c => c.label), rows.map(r => cols.map(c => c.csv ? c.csv(r) : (c.render ? stripHtml(c.render(r)) : r[c.key]))));
      });
      bar.appendChild(b);
    }
    if (!bar.children.length || (bar.children.length === 1 && bar.firstElementChild.classList.contains('spacer'))) bar.remove();

    function source() { return typeof opts.rows === 'function' ? opts.rows() : (opts.rows || []); }
    function filtered() {
      let rows = source();
      if (st.q && opts.searchFn !== false) {
        const sf = opts.searchFn || (r => opts.columns.map(c => c.render ? stripHtml(c.render(r)) : r[c.key]).join(' '));
        rows = rows.filter(r => String(sf(r) || '').toLowerCase().includes(st.q));
      }
      (opts.filters || []).forEach(f => {
        const v = st.f[f.key];
        if (v) rows = rows.filter(r => f.test ? f.test(r, v) : String(r[f.key]) === v);
      });
      if (st.sort) {
        const col = opts.columns.find(c => c.key === st.sort);
        if (col) {
          const val = r => col.sort ? col.sort(r) : (col.render ? stripHtml(col.render(r)) : r[col.key]);
          rows = rows.slice().sort((a, b) => {
            let x = val(a), y = val(b);
            if (x == null) x = ''; if (y == null) y = '';
            const c = (typeof x === 'number' && typeof y === 'number') ? x - y : String(x).localeCompare(String(y), 'th', { numeric: true });
            return st.dir === 'asc' ? c : -c;
          });
        }
      }
      return rows;
    }
    function render() {
      tableMem.set(memKey, { q: st.q, f: Object.assign({}, st.f), sort: st.sort, dir: st.dir, page: st.page, size: st.size });
      clear.hidden = !st.q && !Object.values(st.f).some(Boolean);
      const rows = filtered();
      const pages = Math.max(1, Math.ceil(rows.length / st.size));
      if (st.page > pages) st.page = pages;
      const slice = rows.slice((st.page - 1) * st.size, st.page * st.size);
      wrap.innerHTML = '';
      if (!rows.length) {
        wrap.appendChild(U.empty(opts.emptyText || (st.q || Object.values(st.f).some(Boolean) ? 'ไม่พบข้อมูลตามเงื่อนไขที่เลือก' : 'ยังไม่มีข้อมูล'),
          opts.emptyAction && !st.q ? opts.emptyAction.label : null, opts.emptyAction && opts.emptyAction.onClick));
        pager.innerHTML = '';
        return;
      }
      const hasActions = !!opts.actions;
      const t = U.h('<table class="tbl cardy"><thead><tr></tr></thead><tbody></tbody></table>');
      const mainKey = (opts.columns.find(c => /^(name|pt|patient|title|staff|item|label|task)$/.test(c.key)) || opts.columns[0]).key;   // หัวการ์ดบนมือถือ
      const htr = t.querySelector('thead tr');
      opts.columns.forEach(c => {
        const th = U.h(`<th class="${c.sortable === false ? '' : 'sortable'} ${c.align === 'right' ? 'num' : ''}">${esc(c.label)}${st.sort === c.key ? (st.dir === 'asc' ? ' ▲' : ' ▼') : ''}</th>`);
        if (c.sortable !== false) th.addEventListener('click', () => { if (st.sort === c.key) st.dir = st.dir === 'asc' ? 'desc' : 'asc'; else { st.sort = c.key; st.dir = 'asc'; } render(); });
        htr.appendChild(th);
      });
      if (hasActions) htr.appendChild(U.h('<th class="actions"></th>'));
      const tb = t.querySelector('tbody');
      slice.forEach(r => {
        const tr = document.createElement('tr');
        opts.columns.forEach(c => {
          const td = document.createElement('td');
          if (c.align === 'right') td.className = 'num';
          if (c.cls) td.className += ' ' + c.cls;
          td.innerHTML = c.render ? c.render(r) : esc(r[c.key] == null ? '–' : r[c.key]);
          if (/^[A-Z]{2,5}-[\d-]+$/.test(td.textContent.trim()) || /^(name|patient|staff|supplier)/.test(c.key) && td.textContent.trim().length < 26) td.classList.add('nowrap');   // รหัสและชื่อไม่ตัดขึ้นบรรทัดใหม่
          td.dataset.label = c.label || '';
          if (c.key === mainKey) td.classList.add('c-main'); else if (/^[–-]?$/.test(td.textContent.trim()) && !td.querySelector('img,svg,input,.bar')) td.classList.add('nil');
          tr.appendChild(td);
        });
        if (hasActions) {
          const td = U.h('<td class="actions"></td>');
          (opts.actions(r) || []).filter(Boolean).forEach(a => {
            const b = U.h(`<button type="button" class="btn sm ${a.cls || 'ghost'}" title="${esc(a.title || a.label)}">${esc(a.label)}</button>`);
            b.addEventListener('click', ev => { ev.stopPropagation(); a.onClick(r); });
            td.appendChild(b);
          });
          tr.appendChild(td);
        }
        if (opts.onRowClick) { tr.classList.add('clickable'); tr.addEventListener('click', () => opts.onRowClick(r)); }
        tb.appendChild(tr);
      });
      if (opts.footer) {
        const tf = U.h(`<table><tfoot>${opts.footer(rows)}</tfoot></table>`).querySelector('tfoot');
        t.appendChild(tf);
      }
      wrap.appendChild(t);
      pager.innerHTML = '';
      pager.appendChild(U.h(`<span>ทั้งหมด ${E.fmt.int(rows.length)} รายการ</span>`));
      pager.appendChild(U.h('<span class="spacer"></span>'));
      const sizeSel = U.h(`<select style="width:auto">${[10, 15, 25, 50, 100].map(n => `<option ${n === st.size ? 'selected' : ''}>${n}</option>`).join('')}</select>`);
      sizeSel.addEventListener('change', () => { st.size = Number(sizeSel.value); st.page = 1; render(); });
      pager.appendChild(U.h('<span>ต่อหน้า</span>')); pager.appendChild(sizeSel);
      const prev = U.h(`<button class="btn sm" ${st.page <= 1 ? 'disabled' : ''}>‹ ก่อนหน้า</button>`);
      const next = U.h(`<button class="btn sm" ${st.page >= pages ? 'disabled' : ''}>ถัดไป ›</button>`);
      prev.addEventListener('click', () => { st.page--; render(); });
      next.addEventListener('click', () => { st.page++; render(); });
      pager.appendChild(prev); pager.appendChild(U.h(`<span>หน้า ${st.page}/${pages}</span>`)); pager.appendChild(next);
    }
    el.refresh = render;
    render();
    return el;
  };

  /* ---------- Forms ----------
   * field: { key,label,type:text|textarea|number|money|date|time|email|phone|nationalId|select|checkbox|image|section|custom|display,
   *          required, options(values)|array, placeholder, help, full, readonly, min, max, step, rows,
   *          render(values)->el (custom), read(el)->value (custom), show(values)->bool, display(values)->html } */
  U.form = (fields, values = {}) => {
    const form = U.h('<form class="form-grid" novalidate></form>');
    /* fields เป็นอาร์เรย์ หรือฟังก์ชัน (values) => อาร์เรย์ — แบบฟังก์ชันจะถูกเรียกใหม่ทุกครั้งที่ฟอร์ม rebuild */
    const fieldsOf = v => typeof fields === 'function' ? fields(v) : fields;
    form._fields = fieldsOf(values);
    form._values = Object.assign({}, values);
    const build = () => {
      const vals = form.dataset.built ? Object.assign({}, form._values, U.readForm(form, true)) : form._values;
      form._values = vals;
      form._fields = fieldsOf(vals);
      form.innerHTML = '';
      form._fields.forEach(f => {
        if (f.show && !f.show(vals)) return;
        if (f.type === 'section') { form.appendChild(U.h(`<div class="form-section">${esc(f.label)}</div>`)); return; }
        const wrap = U.h(`<div class="field ${f.full || ['textarea', 'custom', 'image'].includes(f.type) ? 'full' : ''}" data-key="${esc(f.key)}"></div>`);
        if (f.type !== 'checkbox') wrap.appendChild(U.h(`<label class="lbl">${esc(f.label)}${f.required ? ' <span class="req">*</span>' : ''}</label>`));
        const v = vals[f.key];
        let input;
        const common = `name="${esc(f.key)}" ${f.readonly ? 'readonly' : ''} placeholder="${esc(f.placeholder || '')}"`;
        switch (f.type) {
          case 'textarea': input = U.h(`<textarea ${common} rows="${f.rows || 3}">${esc(v == null ? '' : v)}</textarea>`); break;
          case 'number': case 'money':
            input = U.h(`<input type="number" ${common} step="${f.step || (f.type === 'money' ? '0.01' : 'any')}" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} value="${v == null ? '' : esc(v)}" style="text-align:right">`); break;
          case 'date': input = U.h(`<input type="date" ${common} value="${esc(v || '')}">`); break;
          case 'time': input = U.h(`<input type="time" ${common} value="${esc(v || '')}">`); break;
          case 'email': input = U.h(`<input type="email" ${common} value="${esc(v || '')}">`); break;
          case 'phone': input = U.h(`<input type="tel" ${common} value="${esc(v || '')}" inputmode="tel">`); break;
          case 'nationalId': input = U.h(`<input type="text" ${common} value="${esc(v || '')}" inputmode="numeric" maxlength="17">`); break;
          case 'select': {
            const opts = typeof f.options === 'function' ? f.options(vals) : (f.options || []);
            input = U.h(`<select ${common} ${f.readonly ? 'disabled' : ''}><option value="">— เลือก —</option>${opts.map(o => `<option value="${esc(o.value)}" ${String(o.value) === String(v == null ? '' : v) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`);
            if (f.rebuild) input.addEventListener('change', build);
            break;
          }
          case 'checkbox': input = U.h(`<label class="chk"><input type="checkbox" name="${esc(f.key)}" ${v ? 'checked' : ''} ${f.readonly ? 'disabled' : ''}> ${esc(f.label)}</label>`);
            if (f.rebuild) input.querySelector('input').addEventListener('change', build);
            break;
          case 'image': {
            input = U.h(`<div class="row"><span class="avatar lg">${v ? `<img src="${esc(v)}" alt="">` : '—'}</span>
              <input type="file" accept="image/*" style="max-width:260px"><button type="button" class="btn sm ghost">ลบรูป</button><input type="hidden" name="${esc(f.key)}" value="${esc(v || '')}"></div>`);
            const hidden = input.querySelector('input[type=hidden]'), av = input.querySelector('.avatar');
            input.querySelector('input[type=file]').addEventListener('change', async ev => {
              const file = ev.target.files[0]; if (!file) return;
              try { const data = await U.resizeImage(file, 360, 0.72); hidden.value = data; av.innerHTML = `<img src="${data}" alt="">`; }
              catch (e) { U.toast('อ่านรูปไม่สำเร็จ', 'error'); }
            });
            input.querySelector('button').addEventListener('click', () => { hidden.value = ''; av.textContent = '—'; });
            break;
          }
          case 'display': input = U.h(`<div class="display" style="padding:7px 0">${f.display ? f.display(vals) : esc(v == null ? '–' : v)}</div>`); break;
          case 'custom': input = f.render(vals, form); input.classList.add('custom-input'); break;
          default: input = U.h(`<input type="text" ${common} value="${esc(v == null ? '' : v)}">`);
        }
        wrap.appendChild(input);
        if (f.help) wrap.appendChild(U.h(`<div class="help">${esc(f.help)}</div>`));
        wrap.appendChild(U.h('<div class="err"></div>'));
        form.appendChild(wrap);
      });
      form.dataset.built = '1';
    };
    form.rebuild = build;
    form.addEventListener('submit', e => e.preventDefault());
    build();
    return form;
  };
  U.readForm = (form, raw) => {
    const out = {};
    form._fields.forEach(f => {
      if (['section', 'display'].includes(f.type)) return;
      const wrap = form.querySelector(`.field[data-key="${CSS.escape(f.key)}"]`);
      if (!wrap) return;
      if (f.type === 'custom') { out[f.key] = f.read(wrap.querySelector('.custom-input')); return; }
      const el = wrap.querySelector(`[name="${CSS.escape(f.key)}"]`);
      if (!el) return;
      let v;
      if (f.type === 'checkbox') v = el.checked;
      else if (f.type === 'number' || f.type === 'money') v = el.value === '' ? null : Number(el.value);
      else if (f.type === 'nationalId' || f.type === 'phone') v = el.value.replace(/[\s-]/g, '');
      else v = typeof el.value === 'string' ? el.value.trim() : el.value;
      out[f.key] = v;
    });
    return raw ? out : Object.assign({}, form._values, out);
  };
  U.showErrors = (form, errors) => {
    U.$$('.field', form).forEach(w => { w.classList.remove('invalid'); const e = w.querySelector('.err'); if (e) e.textContent = ''; });
    let first = null;
    Object.entries(errors || {}).forEach(([k, msg]) => {
      const w = form.querySelector(`.field[data-key="${CSS.escape(k)}"]`);
      if (w) { w.classList.add('invalid'); w.querySelector('.err').textContent = msg; if (!first) first = w; }
    });
    if (first) { first.scrollIntoView({ block: 'center', behavior: 'smooth' }); const i = first.querySelector('input,select,textarea'); if (i) i.focus(); }
    return !Object.keys(errors || {}).length;
  };
  /* ตรวจข้อมูลพื้นฐานตามชนิดฟิลด์ */
  U.validate = (fields, vals) => {
    const F = E.fmt, errs = {};
    fields.forEach(f => {
      if (['section', 'display'].includes(f.type) || (f.show && !f.show(vals))) return;
      const v = vals[f.key];
      const empty = v == null || v === '' || (Array.isArray(v) && !v.length);
      if (f.required && empty) { errs[f.key] = 'กรุณากรอก' + f.label.replace(/\s*\(.*\)$/, ''); return; }
      if (empty) return;
      if (f.type === 'email' && !F.validEmail(v)) errs[f.key] = 'รูปแบบอีเมลไม่ถูกต้อง';
      if (f.type === 'phone' && !F.validPhone(v)) errs[f.key] = 'เบอร์โทรต้องเป็นตัวเลข 9–10 หลัก ขึ้นต้นด้วย 0';
      if (f.type === 'nationalId' && !F.validThaiId(v)) errs[f.key] = 'เลขประจำตัวประชาชนไม่ถูกต้อง (13 หลัก และตรวจ checksum)';
      if (f.type === 'date' && !F.isValidDate(v)) errs[f.key] = 'วันที่ไม่ถูกต้อง';
      if ((f.type === 'number' || f.type === 'money')) {
        if (!isFinite(v)) errs[f.key] = 'ต้องเป็นตัวเลข';
        else if (f.min != null && v < f.min) errs[f.key] = `ต้องไม่น้อยกว่า ${f.min}`;
        else if (f.max != null && v > f.max) errs[f.key] = `ต้องไม่มากกว่า ${f.max}`;
        else if (f.type === 'money' && v < 0) errs[f.key] = 'จำนวนเงินต้องไม่ติดลบ';
      }
    });
    return errs;
  };

  U.resizeImage = (file, max, quality) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const r = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

  /* ฟอร์มในหน้าต่าง: onSave(vals, modal) โยน Error (มี .fields ได้) เพื่อแสดงข้อผิดพลาด / คืน false เพื่อไม่ปิดหน้าต่าง */
  U.formModal = ({ title, fields, values, onSave, validate, saveLabel, size, intro, readOnly }) => {
    const fl = typeof fields === 'function' ? fields : () => fields;
    const vals0 = Object.assign({}, values || {});
    const listOf = v => { const l = fl(v); return readOnly ? l.map(f => Object.assign({}, f, { readonly: true })) : l; };
    const form = U.form(listOf, vals0);
    const body = U.h('<div></div>');
    if (intro) body.appendChild(typeof intro === 'string' ? U.h(`<div>${intro}</div>`) : intro);
    body.appendChild(form);
    let dirty = false, asking = false;
    if (!readOnly) ['input', 'change'].forEach(ev => form.addEventListener(ev, () => { dirty = true; back.dataset.dirty = '1'; }));
    const canClose = m => {
      if (!dirty) return true;
      if (!asking) {
        asking = true;
        U.confirm('ข้อมูลที่กรอกยังไม่ได้บันทึก ถ้าปิดตอนนี้ข้อมูลจะหาย', { title: 'ปิดโดยไม่บันทึก?', okLabel: 'ทิ้งข้อมูล', cancelLabel: 'กรอกต่อ', danger: true }).then(ok => { asking = false; if (ok) m.close(); });
      }
      return false;
    };
    const api = U.modal({
      title, size: size || 'lg', body, canClose,
      footer: readOnly ? [{ label: 'ปิด', onClick: m => m.close() }] : [{ label: 'ยกเลิก', onClick: m => m.tryClose() }, {
        label: saveLabel || 'บันทึก', cls: 'primary', onClick: (m, btn) => {
          const v = U.readForm(form);
          const errs = Object.assign(U.validate(fl(v), v), validate ? (validate(v) || {}) : {});
          if (!U.showErrors(form, errs)) return;
          const fail = e => { if (e.fields) U.showErrors(form, e.fields); U.toast(e.message, 'error', 5000); };
          try {
            btn.disabled = true;
            const r = onSave(v, m);
            if (r && typeof r.then === 'function') { r.then(x => { if (x !== false) m.close(); }, fail).finally(() => { btn.disabled = false; }); return; }
            if (r !== false) m.close();
          } catch (e) { fail(e); }
          btn.disabled = false;
        }
      }]
    });
    const back = api.el;
    return api;
  };
  window.addEventListener('beforeunload', e => { if (document.querySelector('.modal-back[data-dirty]')) { e.preventDefault(); e.returnValue = ''; } });
  /* ตัวเลือกสาขาเดียว (สำหรับหน้าที่ต้องดูทีละสาขา เช่น ตารางเวร) — จำค่าที่เลือกไว้ในหน่วยความจำ */
  let pickedBranch = null;
  U.branchOne = () => {
    const ids = E.auth.scopeIds();
    const list = E.auth.allowedBranches().filter(b => b.status === 'active' && (!ids || ids.includes(b.id)));
    if (!list.length) return null;
    if (!list.some(b => b.id === pickedBranch)) pickedBranch = list[0].id;
    return pickedBranch;
  };
  U.branchSelect = (onChange) => {
    const ids = E.auth.scopeIds();
    const list = E.auth.allowedBranches().filter(b => b.status === 'active' && (!ids || ids.includes(b.id)));
    const cur = U.branchOne();
    const sel = U.h(`<select aria-label="สาขา">${list.map(b => `<option value="${esc(b.id)}" ${b.id === cur ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>`);
    if (list.length < 2) sel.disabled = true;
    sel.addEventListener('change', () => { pickedBranch = sel.value; onChange(sel.value); });
    return sel;
  };
  /* สีตัวอักษร/เส้นกริดของกราฟตามธีมที่ใช้อยู่ */
  U.chartTheme = () => {
    if (!window.Chart) return;
    const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim();
    Chart.defaults.font.family = "'Sarabun', system-ui, sans-serif";
    Chart.defaults.font.size = 12 * (parseFloat(v('--fs')) || 1);
    Chart.defaults.color = v('--muted'); Chart.defaults.borderColor = v('--border');
    Chart.defaults.elements.arc.borderColor = v('--surface');
  };
  /* แถบแนวนอนเรียงมากไปน้อย — ใช้แทนวงกลมเมื่อมีหลายหมวด items: [[ชื่อ, ค่า]] */
  U.hbars = (items, fmt) => {
    const l = items.filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), sum = l.reduce((s, x) => s + x[1], 0);
    if (!l.length) return '<div class="empty small">ไม่มีรายการในช่วงที่เลือก</div>';
    return `<div class="hbars">${l.map(([n, v]) => { const p = v / sum * 100, t = p < 0.1 ? '<0.1%' : p.toFixed(1) + '%'; return `<div class="hbar" title="${esc(n)}: ${esc(fmt(v))} (${esc(t)})"><span>${esc(n)}</span><span class="v">${esc(fmt(v))}<small>${esc(t)}</small></span><span class="t"><i style="width:${(v / l[0][1] * 100).toFixed(2)}%"></i></span></div>`; }).join('')}</div>`;
  };
  /* สร้างกราฟ Chart.js — รอจน canvas อยู่ในหน้าแล้ว (แท็บถูก render ก่อนแนบเข้าหน้า) */
  U.chart = (canvas, cfg, sink) => {
    const go = (n = 0) => {
      if (!canvas.isConnected) { if (n < 20) setTimeout(() => go(n + 1), 30); return; }
      if (!window.Chart) { canvas.parentElement.innerHTML = '<div class="empty small">ไม่สามารถโหลด Chart.js (ต้องต่ออินเทอร์เน็ต หรือวางไฟล์ไว้ที่ lib/chart.umd.min.js)</div>'; return; }
      U.chartTheme();
      Object.values(Chart.instances || {}).forEach(x => { if (x.canvas && !x.canvas.isConnected) x.destroy(); });
      const c = new Chart(canvas, cfg);
      if (sink) sink.push(c);
    };
    go();
  };
  U.kpis = arr => `<div class="grid grid-kpi" style="margin-bottom:14px">${arr.map(k => U.kpi(...k)).join('')}</div>`;
  /* ไอคอนประจำการ์ดสรุป — เลือกจากคำในชื่อการ์ด (ตกแต่งเท่านั้น) */
  const KPI_ICONS = [
    [/ฉุกเฉิน|เหตุ/, 'ambulance', 'red'], [/จัดซื้อ|สั่งซื้อ|ขอซื้อ|ผู้จำหน่าย/, 'cart', 'slate'], [/กำไร|ขาดทุน|คุ้มทุน/, 'up', 'green'], [/รายรับ|รายได้|รับชำระ|ลูกหนี้|ค้างรับ|ค้างชำระ|ใบแจ้งหนี้|มัดจำ/, 'cash', 'green'],
    [/งบประมาณ|^งบ/, 'target', 'indigo'], [/เงินเดือน|ค่าแรง/, 'wallet', 'amber'], [/รายจ่าย|ค่าใช้จ่าย|ต้นทุน|กระแสเงินสด|ส่วนลด/, 'receipt', 'amber'],
    [/ยา|เวชภัณฑ์/, 'pill', 'rose'], [/สัญญาณชีพ|บันทึกการดูแล|การดูแล/, 'pulse', 'rose'], [/อุปกรณ์|ซ่อม/, 'stethoscope', 'sky'], [/อาหาร|มื้อ|วัตถุดิบ/, 'bowl', 'amber'],
    [/สินค้า|คลัง|สต็อก/, 'package', 'amber'], [/อนุมัติ|เอกสาร/, 'fileCheck', 'indigo'], [/คุณภาพ|ร้องเรียน|คะแนน/, 'award', 'amber'],
    [/Home Care|นอกสถานที่/, 'homeHeart', 'teal'], [/ชั่วโมง|เวลา/, 'clock', 'sky'], [/เตียง/, 'bed', 'teal'], [/พนักงาน|ผู้ดูแล|เวร|บุคลากร/, 'badge', 'blue'],
    [/ผู้สูงอายุ|เข้าพัก|ลูกค้า|จำหน่ายออก|รับเข้า/, 'users', 'violet'], [/ศูนย์|สาขา/, 'building', 'teal'], [/ผู้ใช้|บัญชี/, 'user', 'slate'], [/โรงพยาบาล|ส่งต่อ/, 'hospital', 'sky'],
    [/สัญญา/, 'fileCheck', 'indigo'], [/ค้าง|เกินกำหนด|เลยเวลา/, 'alert', 'red'], [/ชำระ|มัดจำ|มูลค่า|บาท|เงิน/, 'coin', 'green'], [/อาคาร|ชั้น|ห้อง/, 'building', 'teal'], [/กำหนด|วัน|เดือน/, 'calendar', 'sky']
  ];
  const kpiIcon = label => { const m = KPI_ICONS.find(k => k[0].test(label || '')); const x = m || [0, 'chart', 'slate']; return `<div class="kpi-ic ic-${x[2]}" aria-hidden="true">${E.icon(x[1])}</div>`; };
  U.kpi = (label, value, hint, cls) => `<div class="card kpi ${cls || ''}">${kpiIcon(label)}<div class="label">${esc(label)}</div><div class="value">${value}</div>${hint ? `<div class="hint">${hint}</div>` : ''}</div>`;
  /* วงแหวนเปอร์เซ็นต์ */
  U.ring = (pct, text) => {
    const R = 34, len = 2 * Math.PI * R, v = Math.max(0, Math.min(100, Number(pct) || 0));
    return `<span class="ring"><svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="${R}"/>${v ? `<circle class="on" cx="42" cy="42" r="${R}" stroke-dasharray="${(len * v / 100).toFixed(1)} ${len.toFixed(1)}" transform="rotate(-90 42 42)"/>` : ''}</svg><b>${text}</b></span>`;
  };
  U.avatar = (p, cls) => {
    const name = p ? (p.firstName || p.displayName || '?') : '?';
    const img = p && (p.photo || p.image);
    let hue = 0; for (const ch of name + (p && p.lastName || '')) hue = (hue * 31 + ch.codePointAt(0)) >>> 0;   // สีคงที่ต่อคน
    return `<span class="avatar av${hue % 8} ${cls || ''}">${img ? `<img src="${esc(img)}" alt="">` : esc(name.trim()[0] || '?')}</span>`;
  };

  /* ---------- ช่องวันที่แสดงเป็น วว/ดด/ปปปป เสมอ ----------
   * ช่อง date/month/datetime-local ของ Browser เรียงตามภาษาของ Browser (เช่น เดือน/วัน/ปี) — บนคอมพิวเตอร์ที่ใช้ Chrome/Edge
   * จะวาดข้อความทับด้วยรูปแบบของระบบ พิมพ์ตัวเลข ววดดปปปป ได้ และยังใช้ปุ่มปฏิทินของ Browser เลือกวันได้เหมือนเดิม */
  const DMY_OK = /Chrome\//.test(navigator.userAgent) && window.matchMedia && matchMedia('(pointer:fine)').matches;
  const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  const valueProp = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  U.dmy = inp => {
    if (!DMY_OK || inp.dataset.dmy != null || !/^(date|month|datetime-local)$/.test(inp.type)) return;
    const month = inp.type === 'month', dt = inp.type === 'datetime-local', LEN = dt ? 12 : 8;
    let buf = '';
    const draw = () => {
      const v = valueProp.get.call(inp), be = E.fmt.era() === 'be' ? 543 : 0;
      inp.dataset.dmy = buf ? buf.padEnd(LEN, '_').replace(/(..)(..)(....)/, '$1/$2/$3').replace(/(.{10})(..)(..)$/, '$1 $2:$3')
        : !v ? (month ? 'เลือกเดือน' : 'วว/ดด/ปปปป' + (dt ? ' ชช:นน' : '')) : month ? `${MONTHS[+v.slice(5, 7) - 1]} ${+v.slice(0, 4) + be}` : E.fmt.date(v.slice(0, 10)) + (dt ? ' ' + v.slice(11, 16) : '');
      inp.classList.toggle('dmy-empty', !v && !buf);
    };
    Object.defineProperty(inp, 'value', { configurable: true, get() { return valueProp.get.call(inp); }, set(v) { valueProp.set.call(inp, v); buf = ''; draw(); } });
    inp.classList.add('dmy'); draw();
    const fire = () => { inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); };
    inp.addEventListener('input', () => { buf = ''; draw(); }); inp.addEventListener('change', () => { buf = ''; draw(); });
    inp.addEventListener('blur', () => { buf = ''; draw(); });
    inp.addEventListener('keydown', e => {
      if (inp.readOnly || inp.disabled || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^Arrow(Up|Down)$/.test(e.key) && inp.value) {        // ขึ้น/ลง = เลื่อนทีละวัน (ช่องเดือน = ทีละเดือน)
        e.preventDefault(); const n = e.key === 'ArrowUp' ? 1 : -1, v = inp.value; let nv;
        if (month) { const d = new Date(+v.slice(0, 4), +v.slice(5) - 1 + n, 1); nv = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; } else nv = E.fmt.addDays(v.slice(0, 10), n) + v.slice(10);
        if ((inp.min && nv < inp.min) || (inp.max && nv > inp.max)) return;
        valueProp.set.call(inp, nv); buf = ''; draw(); return fire();
      }
      if (/^Arrow/.test(e.key) || (month && e.key.length === 1 && e.key !== ' ')) return e.preventDefault();
      if (month) return;
      if (/^\d$/.test(e.key)) {
        e.preventDefault(); buf += e.key;
        if (buf.length === LEN) {
          let y = +buf.slice(4, 8); if (y > 2400) y -= 543;
          const day = `${y}-${buf.slice(2, 4)}-${buf.slice(0, 2)}`, hh = buf.slice(8, 10), mm = buf.slice(10), iso = day + (dt ? `T${hh}:${mm}` : ''); buf = '';
          const out = !E.fmt.isValidDate(day) || (dt && (hh > '23' || mm > '59')) || (inp.min && iso < inp.min) || (inp.max && iso > inp.max);
          if (out) U.toast('วันที่ไม่ถูกต้องหรืออยู่นอกช่วงที่เลือกได้', 'error');
          else { valueProp.set.call(inp, iso); draw(); return fire(); }
        }
        draw();
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        if (buf) { buf = buf.slice(0, -1); draw(); } else if (!inp.required && inp.value) { valueProp.set.call(inp, ''); draw(); fire(); }
      }
    });
  };
  if (DMY_OK) new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
    if (n.nodeType !== 1) return;
    if (n.matches('input')) U.dmy(n); else n.querySelectorAll('input[type=date],input[type=month],input[type=datetime-local]').forEach(U.dmy);
  }))).observe(document.documentElement, { childList: true, subtree: true });

  /* ---------- เอกสารแนบ (เก็บเป็น data URL ใน LocalStorage — จำกัดขนาด) ---------- */
  U.attachmentsHtml = list => (list || []).length ? `<ul class="attach-list">${list.map(f => `<li><a href="${esc(f.data)}" download="${esc(f.name)}" target="_blank" rel="noopener">📎 ${esc(f.name)}</a> <span class="small muted">${Math.round((f.size || 0) / 1024)} KB</span></li>`).join('')}</ul>` : '<span class="muted">–</span>';
  U.filesField = (key, label, opts = {}) => ({
    key, label, type: 'custom', full: true,
    render: vals => {
      const max = (E.store.settings().attachMaxKB || 400) * 1024;
      const box = U.h(`<div class="files-field"><div class="list"></div><input type="file" ${opts.accept ? `accept="${esc(opts.accept)}"` : 'accept="image/*,application/pdf"'} multiple style="max-width:320px">
        <div class="help">รูปภาพย่อขนาดอัตโนมัติ · PDF/ไฟล์อื่นไม่เกิน ${Math.round(max / 1024)} KB ต่อไฟล์ (Prototype เก็บใน Browser — ระบบจริงควรเก็บไฟล์ที่ Server)</div></div>`);
      let files = (vals[key] || []).slice();
      const listEl = box.querySelector('.list');
      const draw = () => {
        listEl.innerHTML = files.length ? '' : '<span class="small muted">ยังไม่มีไฟล์แนบ</span>';
        files.forEach((f, i) => {
          const row = U.h(`<div class="row" style="gap:8px;margin-bottom:4px"><a href="${esc(f.data)}" download="${esc(f.name)}" target="_blank" rel="noopener">📎 ${esc(f.name)}</a><span class="small muted">${Math.round((f.size || 0) / 1024)} KB</span><button type="button" class="btn sm ghost">ลบ</button></div>`);
          row.querySelector('button').addEventListener('click', () => { files.splice(i, 1); draw(); });
          listEl.appendChild(row);
        });
        box.dataset.files = JSON.stringify(files);
      };
      box.querySelector('input').addEventListener('change', async ev => {
        for (const file of [...ev.target.files]) {
          try {
            let data, size = file.size;
            if (/^image\//.test(file.type)) { data = await U.resizeImage(file, 1280, 0.72); size = Math.round(data.length * 0.75); }
            else {
              if (file.size > max) { U.toast(`${file.name} ใหญ่เกิน ${Math.round(max / 1024)} KB`, 'error', 5000); continue; }
              data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
            }
            if (size > max) { U.toast(`${file.name} ใหญ่เกิน ${Math.round(max / 1024)} KB หลังย่อขนาด`, 'error', 5000); continue; }
            files.push({ name: file.name, type: file.type, size, data, at: new Date().toISOString() });
          } catch (e) { U.toast('อ่านไฟล์ไม่สำเร็จ: ' + file.name, 'error'); }
        }
        ev.target.value = ''; draw();
      });
      draw();
      return box;
    },
    read: el => JSON.parse(el.dataset.files || '[]')
  });

  /* ---------- พิมพ์เอกสาร (Print Layout → บันทึกเป็น PDF ได้จากหน้าต่างพิมพ์) ---------- */
  U.printDoc = (title, bodyHtml) => {
    const set = E.store.settings();
    const fr = document.createElement('iframe');
    fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(fr);
    const d = fr.contentDocument;
    d.open();
    d.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
      body{font-family:'Sarabun','Tahoma',sans-serif;color:#111;margin:24px;font-size:14px}
      h1{font-size:20px;margin:0 0 4px} .muted{color:#555} table{width:100%;border-collapse:collapse;margin:10px 0}
      th,td{border:1px solid #999;padding:5px 7px;text-align:left;vertical-align:top} th{background:#eef6f5} .num{text-align:right}
      .head{display:flex;justify-content:space-between;border-bottom:2px solid #0f766e;padding-bottom:8px;margin-bottom:12px}
      .sign{display:flex;gap:40px;margin-top:48px} .sign div{flex:1;text-align:center;border-top:1px dotted #333;padding-top:6px}
      .kv td:first-child{width:28%;background:#f7f7f7} @page{size:A4;margin:14mm}</style></head><body>
      <div class="head"><div><b>${esc(set.companyName)}</b><div class="muted">${esc(set.companyAddress || '')}${set.companyPhone ? ` โทร ${esc(set.companyPhone)}` : ''}</div></div><div class="muted" style="text-align:right">พิมพ์เมื่อ ${E.fmt.dateTime(new Date().toISOString())}</div></div>
      ${bodyHtml}<p class="muted" style="margin-top:30px;font-size:11px">เอกสารจากระบบ ECEMS (Prototype) — ข้อมูลตัวอย่าง</p></body></html>`);
    d.close();
    setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { U.toast('พิมพ์ไม่สำเร็จ', 'error'); } setTimeout(() => fr.remove(), 2000); }, 300);
  };

  E.ui = U;
})(window.ECEMS);
