/* หน้าหลัก: สรุปภาพรวมของงาน แสดงเฉพาะตัวเลขรวม ไม่มีข้อมูลส่วนบุคคลของนักศึกษา
 *
 *   const home = HomePage(element, go);   go(view, tab) = เปิดหน้ารายการ
 *   home.render(rows, loaded);
 */
window.HomePage = (el, go) => {
  const C = window.APP_CONFIG;
  const F = C.FIELDS;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = n => n.toLocaleString('th-TH');
  const done = r => r['สถานะ'] === 'ส่งแล้ว';
  const percent = (part, all) => (all ? Math.floor((part / all) * 100) : 0);   // ปัดลง: 100% เมื่อเสร็จครบจริง

  const STEPS = [
    { status: 'ใหม่', label: 'รอออกหนังสือ', view: 'request', tab: 'todo', icon: 'file' },
    { status: 'รอลงนาม', label: 'รอผู้บริหารลงนาม', view: 'sign', tab: 'wait', icon: 'pen' },
    { status: 'ลงนามแล้ว', label: 'ลงนามแล้ว รอส่ง', view: 'sign', tab: 'signed', icon: 'mail' },
    { status: 'ส่งแล้ว', label: 'ส่งถึงหน่วยงานแล้ว', view: 'sign', tab: 'sent', icon: 'check' },
  ];

  const meter = (part, all, label) =>
    `<div class="meter" role="img" aria-label="${esc(label)} เสร็จ ${part} จาก ${all}"><i style="width:${all ? (part / all) * 100 : 0}%"></i></div>`;

  // แถบความคืบหน้าแยกตามค่าของคอลัมน์ เรียงจากจำนวนมากไปน้อย
  function breakdown(title, rows, column) {
    const groups = new Map();
    rows.forEach(r => {
      const key = String(r[column] ?? '').trim() || 'ไม่ระบุ';
      const g = groups.get(key) || { all: 0, done: 0 };
      g.all++;
      if (done(r)) g.done++;
      groups.set(key, g);
    });
    const body = [...groups].sort((a, b) => b[1].all - a[1].all || a[0].localeCompare(b[0], 'th')).map(([name, g]) => `
      <li><div class="home-row"><span>${esc(name)}</span><span>เสร็จ <b>${num(g.done)}</b> จาก ${num(g.all)}</span></div>
        ${meter(g.done, g.all, name)}</li>`).join('');
    return `<section class="home-card"><h2>${title}</h2>${body ? `<ul class="bars">${body}</ul>` : '<p class="muted">ยังไม่มีข้อมูล</p>'}</section>`;
  }

  function render(rows, loaded) {
    const org = C.ORG || {};
    const all = rows.length;
    const finished = rows.filter(done).length;
    const value = n => (loaded ? num(n) : '–');
    const companies = new Set(rows.map(r => String(r[F.companyName] ?? '').trim()).filter(Boolean)).size;
    const sendoff = rows.filter(r => r['วันที่ออกหนังสือส่งตัว']).length;
    const today = new Date().toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    el.innerHTML = `
      <header class="hero">
        <img class="hero-mark" src="kmitl-logo-orange.png" alt="">
        <img class="hero-logo" src="kmitl-logo-orange.png" alt="ตราสถาบัน">
        <div>
          <h1>ระบบออกเอกสารสหกิจศึกษาและฝึกงาน</h1>
          <p>${esc(org.name)}<br>${esc(org.institution)}</p>
        </div>
        <span class="hero-date">${today}</span>
      </header>

      <section class="home-card" aria-label="สรุปงาน">
        <div class="stats">
          <div class="stat total"><span>งานทั้งหมด</span><b>${value(all)}</b><small>คำขอ</small></div>
          <div class="stat good"><span>${window.Icon('check')} เสร็จแล้ว</span><b>${value(finished)}</b><small>ส่งหนังสือถึงหน่วยงานแล้ว</small></div>
          <div class="stat wait"><span>${window.Icon('clock')} คงเหลือ</span><b>${value(all - finished)}</b><small>อยู่ระหว่างดำเนินการ</small></div>
        </div>
        <div class="home-row progress-label"><span>ความคืบหน้ารวม</span><b>${loaded ? percent(finished, all) + '%' : '–'}</b></div>
        ${meter(finished, all, 'ความคืบหน้ารวม')}
      </section>

      <section class="home-card">
        <h2>ขั้นตอนการดำเนินงาน</h2>
        <ol class="steps">${STEPS.map(s => `
          <li><button type="button" data-view="${s.view}" data-tab="${s.tab}">
            <span class="step-icon">${window.Icon(s.icon)}</span><b>${value(rows.filter(r => r['สถานะ'] === s.status).length)}</b><span>${s.label}</span>
          </button></li>`).join('')}
        </ol>
      </section>

      <div class="home-two">
        ${breakdown('แยกตามประเภท', rows, F.type)}
        ${breakdown('แยกตามหลักสูตร', rows, F.program)}
      </div>

      <dl class="facts">
        <div><dt>หน่วยงานที่นักศึกษาขอเข้าฝึก</dt><dd>${value(companies)} แห่ง</dd></div>
        <div><dt>ออกหนังสือส่งตัวแล้ว</dt><dd>${value(sendoff)} คำขอ</dd></div>
      </dl>`;
  }
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-view]');
    if (b) go(b.dataset.view, b.dataset.tab);
  });

  return { render };
};
