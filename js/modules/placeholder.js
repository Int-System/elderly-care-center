/* เมนูที่ยังไม่พัฒนา — แสดง "อยู่ระหว่างพัฒนา — Phase N" พร้อมขอบเขตที่จะทำ (ไม่มีปุ่มที่กดแล้วไม่ทำงาน) */
(function (E) {
  'use strict';
  const PLAN = {};   // ทุกเมนูพัฒนาครบแล้ว (Phase 1–7) — คงไว้สำหรับเมนูใหม่ในอนาคต
  Object.entries(PLAN).forEach(([key, [phase, desc]]) => {
    E.app.register({
      key, phase, pending: true, render: el => {
        const item = E.app.MENU.find(m => m[1] === key);
        el.appendChild(E.ui.h(`<div><div class="page-head"><div><h2>${E.fmt.esc(item[2])}</h2><div class="sub">เมนู ${item[0]}</div></div></div>
          <div class="card card-pad phase-card"><h3>อยู่ระหว่างพัฒนา — Phase ${phase}</h3><p class="muted" style="margin-bottom:0">ขอบเขตที่จะพัฒนา:</p><ul>${desc.split(', ').map(x => `<li>${E.fmt.esc(x)}</li>`).join('')}</ul>
          <p class="small muted">ข้อมูลที่ทำไว้ใน Phase 1–4 (สาขา ห้อง/เตียง ผู้สูงอายุ สัญญา พนักงาน การดูแล ยา เวร Home Care อุปกรณ์ คลัง อาหาร จัดซื้อ โรงพยาบาล เหตุฉุกเฉิน คุณภาพ เอกสาร) จะเชื่อมกับเมนูนี้อัตโนมัติเมื่อพัฒนาเสร็จ</p>
          <a class="btn" href="#/dashboard">กลับหน้า Dashboard</a></div></div>`));
      }
    });
  });
})(window.ECEMS);
