/* ECEMS — CRUD engine แบบ schema-driven
 * cfg: { collection, title, subtitle, singular, module(สิทธิ์), fields(record)->[], columns:[], filters:[],
 *        searchFn, branchScoped, rows()->[], canCreate(), canEdit(r), canDelete(r), canDeactivate(r),
 *        defaults()->{}, validate(vals, rec)->{errors}, beforeSave(vals, rec)->vals, afterSave(rec, isNew),
 *        rowActions(r)->[], onRowClick(r), exportName, toolbar(el, api), statusField, inactiveValue, activeValue,
 *        unique:[keys], deleteMode:'delete'|'deactivate'|'both' } */
(function (E) {
  'use strict';
  const C = {};
  const esc = s => E.fmt.esc(s);

  C.page = cfg => (el, params) => C.mount(el, cfg, params);

  C.mount = (el, cfg) => {
    const S = E.store, U = E.ui, A = E.auth;
    const canEditMod = A.can(cfg.module, 'edit');
    const can = (fn, r, dflt) => canEditMod && (fn ? fn(r) : dflt);
    el.innerHTML = '';
    const head = U.h(`<div class="page-head"><div><h2>${esc(cfg.title)}</h2>${cfg.subtitle ? `<div class="sub">${esc(cfg.subtitle)}</div>` : ''}</div><div class="spacer"></div><div class="row head-actions"></div></div>`);
    el.appendChild(head);
    const actionsEl = head.querySelector('.head-actions');
    const refresh = () => { table.refresh(); if (cfg.onRefresh) cfg.onRefresh(api); };
    const api = { refresh, actionsFor: r => rowActions(r), table: () => table, openForm: r => openForm(r) };
    if (can(cfg.canCreate, null, true)) {
      const add = U.h(`<button class="btn primary">+ เพิ่ม${esc(cfg.singular || '')}</button>`);
      add.addEventListener('click', () => openForm(null));
      actionsEl.appendChild(add);
    }
    const rows = () => {
      let list = cfg.rows ? cfg.rows() : S.all(cfg.collection);
      if (cfg.branchScoped !== false) list = list.filter(r => !r.branchId || A.inScope(r.branchId));
      return list;
    };
    const statusKey = cfg.statusField || 'status';
    const table = U.table({
      columns: cfg.columns, rows, filters: cfg.filters, searchFn: cfg.searchFn, exportName: cfg.exportName || cfg.title,
      onRowClick: cfg.onRowClick || (r => openForm(r, !can(cfg.canEdit, r, true))),
      pageSize: cfg.pageSize, defaultSort: cfg.defaultSort, defaultDir: cfg.defaultDir,
      emptyAction: can(cfg.canCreate, null, true) ? { label: '+ เพิ่ม' + (cfg.singular || ''), onClick: () => openForm(null) } : null,
      actions: r => rowActions(r)
    });
    function rowActions(r) {
        const list = (cfg.rowActions ? cfg.rowActions(r, api) : []).slice();
        if (can(cfg.canEdit, r, true)) list.push({ label: 'แก้ไข', onClick: () => openForm(r) });
        const mode = cfg.deleteMode || 'both';
        if (mode !== 'delete' && cfg.inactiveValue !== undefined && can(cfg.canDeactivate, r, true)) {
          if (r[statusKey] !== cfg.inactiveValue) list.push({ label: 'ปิดใช้งาน', cls: 'ghost', onClick: () => setActive(r, false) });
          else list.push({ label: 'เปิดใช้งาน', cls: 'ghost', onClick: () => setActive(r, true) });
        }
        if (mode !== 'deactivate' && can(cfg.canDelete, r, true)) list.push({ label: 'ลบ', cls: 'danger', onClick: () => del(r) });
        return list;
    }
    el.appendChild(table);
    if (cfg.toolbar) cfg.toolbar(actionsEl, api);

    async function setActive(r, on) {
      const ok = await U.confirm(on ? `เปิดใช้งาน ${r.code || r.name || ''} อีกครั้ง?` : `ปิดใช้งาน ${r.code || r.name || ''}?\nข้อมูลยังคงอยู่และดูย้อนหลังได้`, { okLabel: on ? 'เปิดใช้งาน' : 'ปิดใช้งาน', danger: !on });
      if (!ok) return;
      if (!on && cfg.beforeDeactivate) { const msg = cfg.beforeDeactivate(r); if (msg) return U.alertBox(msg, 'ไม่สามารถปิดใช้งานได้'); }
      S.update(cfg.collection, r.id, { [statusKey]: on ? (cfg.activeValue !== undefined ? cfg.activeValue : 'active') : cfg.inactiveValue, isActive: on }, { action: on ? 'activate' : 'deactivate', summary: (on ? 'เปิดใช้งาน ' : 'ปิดใช้งาน ') + (r.code || r.name) });
      U.toast(on ? 'เปิดใช้งานแล้ว' : 'ปิดใช้งานแล้ว');
      refresh();
    }
    async function del(r) {
      const refs = S.references(cfg.collection, r.id);
      const extra = cfg.beforeDelete ? cfg.beforeDelete(r) : null;
      if (refs.length || extra) {
        return U.alertBox(`ไม่สามารถลบได้ เพราะข้อมูลนี้ถูกอ้างอิงอยู่:\n• ${[...refs, extra].filter(Boolean).join('\n• ')}\n\n${cfg.inactiveValue !== undefined ? 'ให้ใช้ "ปิดใช้งาน" แทน' : ''}`, 'ป้องกันการลบข้อมูลที่มีความสัมพันธ์');
      }
      const ok = await U.confirm(`ลบ ${r.code || r.name || 'รายการนี้'} ถาวร?\nการลบไม่สามารถย้อนกลับได้ (มีบันทึกใน Audit Log)`, { okLabel: 'ลบ', danger: true });
      if (!ok) return;
      S.remove(cfg.collection, r.id);
      U.toast('ลบแล้ว');
      refresh();
    }
    function openForm(rec, readOnly) {
      const isNew = !rec;
      const init = isNew ? Object.assign({}, cfg.defaults ? cfg.defaults() : {}) : JSON.parse(JSON.stringify(rec));
      let fields = cfg.fields(init, isNew);
      if (readOnly) fields = fields.map(f => Object.assign({}, f, { readonly: true }));
      const form = U.form(fields, init);
      const footer = readOnly ? [{ label: 'ปิด', onClick: m => m.close() }] : [
        { label: 'ยกเลิก', onClick: m => m.close() },
        {
          label: 'บันทึก', cls: 'primary', onClick: m => {
            let vals = U.readForm(form);
            const flds = cfg.fields(vals, isNew);
            const errs = U.validate(flds, vals);
            (cfg.unique || ['code']).forEach(k => {
              const v = vals[k];
              if (!v) return;
              const dup = S.all(cfg.collection).find(x => x.id !== (rec && rec.id) && String(x[k] || '').toLowerCase() === String(v).toLowerCase());
              if (dup) errs[k] = 'ข้อมูลนี้ซ้ำกับรายการที่มีอยู่แล้ว';
            });
            if (cfg.validate) Object.assign(errs, cfg.validate(vals, rec) || {});
            if (!U.showErrors(form, errs)) return;
            if (cfg.beforeSave) vals = cfg.beforeSave(vals, rec);
            delete vals.id;
            let saved;
            try {
              saved = isNew ? S.insert(cfg.collection, vals) : S.update(cfg.collection, rec.id, vals);
            } catch (e) { return U.toast('บันทึกไม่สำเร็จ: ' + e.message, 'error'); }
            if (cfg.afterSave) cfg.afterSave(saved, isNew);
            m.close();
            U.toast(isNew ? 'เพิ่มข้อมูลแล้ว' : 'บันทึกการแก้ไขแล้ว');
            refresh();
          }
        }
      ];
      const titlePrefix = readOnly ? 'รายละเอียด' : (isNew ? 'เพิ่ม' : 'แก้ไข');
      U.modal({ title: `${titlePrefix}${cfg.singular || ''}${rec && rec.code ? ' — ' + rec.code : ''}`, body: form, footer, size: cfg.formSize || 'lg' });
    }
    return api;
  };

  E.crud = C;
})(window.ECEMS);
