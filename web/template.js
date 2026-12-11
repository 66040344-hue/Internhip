/* ===== แม่แบบเอกสาร =====
 * ถ้อยคำมาจาก C.TEXT (แบบฝึกงาน) หรือ C.TEXT_COOP (แบบสหกิจศึกษา) แก้ได้ที่เมนูแก้ข้อความในแบบฟอร์ม
 * ประเภทใดใช้แบบไหน กำหนดที่ C.LETTER.styleByType  ส่วนโครงหน้ากระดาษอยู่ในไฟล์นี้และ letter.css
 *
 *   renderLetter(d, C)    หนังสือขอความอนุเคราะห์ + แบบตอบรับ
 *   renderSendoff(d, C)   หนังสือขอส่งตัว + หน้ารายชื่อนักศึกษา
 *   renderEnvelope(d, C)  หน้าซองจดหมาย DL (220 x 110 มม.)
 *
 * d = ข้อมูลหนังสือ 1 ฉบับ (ค่าที่เป็นข้อความผ่านการ escape มาแล้ว)
 *   typeKey: ประเภทตามที่กรอก (ฝึกงาน / สหกิจศึกษา) ใช้เลือกแบบหนังสือ
 *   students: [{ title, name, studentId, phone }]  นักศึกษาในหนังสือฉบับนี้ (1 คนขึ้นไป)
 *   programKey: ชื่อหลักสูตร (ใช้ค้นค่าใน C.PROGRAMS)
 *   letterOnly: true = แสดงเฉพาะหน้าหนังสือ (ใช้ในตัวอย่างขณะกรอก)
 * C = APP_CONFIG
 */
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lines = v => (Array.isArray(v) ? v : String(v ?? '').split('\n')).map(x => String(x).trim()).filter(Boolean);
  const phone = p => {
    const v = String(p ?? '').trim();
    if (/^0\d{9}$/.test(v)) return v.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3');
    if (/^0\d{8}$/.test(v)) return v.replace(/(\d{2})(\d{3})(\d{4})/, '$1-$2-$3');
    return v;
  };

  /** แยกที่อยู่เป็น 2 บรรทัด ขึ้นบรรทัดใหม่ที่ เขต/อำเภอ (ที่อยู่แบบข้อความเดียวที่หาไม่พบจะอยู่บรรทัดเดียว) */
  function splitAddress(addr) {
    const s = String(addr ?? '').trim();
    const i = Math.max(s.lastIndexOf(' เขต'), s.lastIndexOf(' อำเภอ'));
    return i > 0 ? [s.slice(0, i).trim(), s.slice(i).trim()] : [s, ''];
  }

  /** ค่าที่ใช้ร่วมกันทุกเอกสาร */
  function ctx(d, C) {
    const O = C.ORG, L = C.LETTER || {};
    const style = (L.styleByType || {})[d.typeKey] === 'coop' ? 'coop' : 'intern';
    const T = (style === 'coop' ? C.TEXT_COOP : C.TEXT) || {};
    const P = C.PROGRAMS[d.programKey] || {};
    const ST = C.STAFF || {};
    // เลขไทย (ไม่แตะตัวเลขในแท็ก HTML)
    const th = s => {
      const v = String(s ?? '');
      return L.thaiDigits ? v.replace(/[0-9](?![^<]*>)/g, x => '๐๑๒๓๔๕๖๗๘๙'[x]) : v;
    };
    const students = d.students || [];
    const period = `${th(d.startDate)}${style === 'coop' ? ' – ' : ' - '}${th(d.endDate)}`;
    const vars = {
      'ประเภท': d.typePhrase,
      'หลักสูตร': d.program,
      'ชั่วโมง': th(P.hours || '...'),
      'ด้าน': esc(P.focus || ''),
      'คณะ': esc(O.name),
      'สถาบัน': esc(O.institution),
      'บริษัท': d.companyName,
      'ผู้รับ': [d.recipientName, d.recipient].filter(Boolean).join(' '),
      'ที่อยู่บริษัท': d.companyAddress || '',
      'ตำแหน่งที่ฝึก': d.position || '',
      'จำนวน': th(students.length),
      'รายชื่อนักศึกษา': students.map(s => `${s.title}${s.name}`).join(' และ '),
      'ช่วงวันที่': period,
      'วันเริ่ม': th(d.startDate),
      'วันสิ้นสุด': th(d.endDate),
      'ชื่อเจ้าหน้าที่': esc(ST.name),
      'โทรเจ้าหน้าที่': th(esc(ST.phone)),
      'อีเมลเจ้าหน้าที่': esc(ST.email),
    };
    // ข้อความจากหน้าตั้งค่า → escape → เลขไทย → แทนค่า
    const t = tpl => window.fillText(th(esc(tpl)), vars);
    return { C, O, L, T, P, S: C.SIGNER, style, th, t, students, period };
  }

  /* ---------- ส่วนประกอบ ---------- */

  function head(x, no, date) {
    const { O, th } = x;
    return `
    ${O.logoUrl ? `<img class="logo" src="${esc(O.logoUrl)}" alt="">` : '<div class="logo-space"></div>'}
    <div class="head">
      <div class="no">ที่ <span class="doc-no">${no}</span></div>
      <div class="org">${lines(O.addressLines).map(v => th(esc(v))).join('<br>')}</div>
    </div>
    <p class="date"><span class="doc-date">${date}</span></p>`;
  }

  // รายการละบรรทัด ข้อความหลัง | จะชิดคอลัมน์ขวา (เช่น "จำนวน 1 ชุด")
  function enclosures(x, list) {
    if (!list.length) return '';
    const many = list.length > 1;
    return `<div class="hang encl"><span class="lbl wide">สิ่งที่ส่งมาด้วย</span><div class="encl-list">${list.map((e, i) => {
      const [item, qty] = e.split('|').map(s => s.trim());
      return `<span>${many ? x.th(i + 1) + '.&nbsp; ' : ''}${x.t(item)}</span><span>${qty ? x.t(qty) : ''}</span>`;
    }).join('')}</div></div>`;
  }

  function sign(x) {
    return `
    <div class="sign">
      <p>${x.t(x.T.signoff)}</p>
      <div class="sign-space"></div>
      <p>${esc(x.S.name)}</p>
      ${lines(x.S.position).map(p => `<p>${esc(p)}</p>`).join('')}
    </div>`;
  }

  // ผู้ประสานงาน: ใช้ข้อความในหน้าตั้งค่าก่อน ถ้าว่างใช้ผู้ประสานงานของหลักสูตร
  function foot(x) {
    const own = lines(x.T.coordinator);
    const co = x.P.coordinator || {};
    const body = own.length
      ? own.map(l => x.t(l))
      : co.name ? [esc(co.name)].concat(co.phone ? [`โทร ${x.th(esc(co.phone))}`] : []) : [];
    return body.length ? `<div class="foot">${x.t(x.T.coordinatorLabel)}<br>${body.join('<br>')}</div>` : '';
  }

  function studentList(x) {
    return `<ol class="slist">${x.students.map((s, i) => `<li>
      <span>${x.th(i + 1)}.&nbsp; ${s.title}${s.name}</span>
      <span>รหัสนักศึกษา ${x.th(s.studentId)}</span>
      <span>${s.phone ? `โทร. ${x.th(phone(s.phone))}` : ''}</span></li>`).join('')}</ol>`;
  }

  /* ---------- หนังสือขอความอนุเคราะห์ + แบบตอบรับ ---------- */

  function renderLetter(d, C) {
    const x = ctx(d, C);
    const { T, L, th, t, style } = x;
    const docNo = L.printDocNo && d.docNo ? th(d.docNo) : th(esc(C.ORG.docPrefix));
    const date = L.printDate && d.issuedDate ? th(d.issuedDate) : '';
    const encl = lines(T.enclosures).filter(e => !(L.replyForm === false && /แบบตอบรับ/.test(e)));
    const objectives = lines(T.objectives);

    const letter = `
  <div class="page letter-page ${style}" data-rows="${d.rows || ''}">
    ${head(x, docNo, date)}
    <p class="hang"><span class="lbl">เรื่อง</span><span>${t(T.subject)}</span></p>
    <p class="hang"><span class="lbl">เรียน</span><span>${t(T.to)}</span></p>
    ${enclosures(x, encl)}
    <p class="para">${t(T.opening)}</p>
    ${objectives.length ? `<ol class="obj">${objectives.map((o, i) => `<li><span class="n">${th(i + 1)}.</span><span>${t(o)}</span></li>`).join('')}</ol>` : ''}
    <p class="para">${t(T.request)}</p>
    ${style === 'coop' ? studentList(x) : ''}
    <p class="para">${t(T.closing)}</p>
    ${sign(x)}
    ${foot(x)}
  </div>`;

    if (d.letterOnly || !L.replyForm) return letter;
    return letter + (style === 'coop' ? replyCoop(x, d) : replyIntern(x, d));
  }

  function replyIntern(x, d) {
    const { O, T, P, th, t, students, period } = x;
    const type = d.typePhrase;
    const box = '<span class="cb"></span>';
    return `
  <div class="page reply-page">
    <div class="reply-top">
      ${O.replyLogoUrl ? `<img class="reply-logo" src="${esc(O.replyLogoUrl)}" alt="">` : '<span></span>'}
      <span class="reply-prog">${d.program}</span>
    </div>
    <h2>${t(T.replyTitle)}</h2>
    <p class="center">${t(T.replyNote)}</p>
    <div class="kv">
      <span class="k">ชื่อสถานที่${type}</span><span class="v">${d.companyName}</span>
      <span class="k">นักศึกษาหลักสูตร</span><span class="v">${d.program}</span>
      ${P.focus ? `<span class="k">${type}ด้าน</span><span class="v">${esc(P.focus)}</span>` : ''}
      <span class="k">รายชื่อนักศึกษา</span><span></span>
    </div>
    <ol class="students">${students.map((s, i) =>
      `<li><span class="sn">${th(i + 1)}. ${s.title}${s.name}</span><span>รหัสนักศึกษา ${th(s.studentId)}</span></li>`).join('')}</ol>

    <h3>การรับนักศึกษาเข้า${type}</h3>
    <p class="sec">${th(1)}. การรับนักศึกษาเข้า${type}</p>
    <p class="opt">${box} สามารถรับนักศึกษาเข้า${type}ได้</p>
    <p class="opt">${box} ขัดข้อง</p>
    <p class="sec">${th(2)}. ช่วงระยะเวลาการรับนักศึกษาเข้า${type}</p>
    <p class="line">${th('2.1')} ระหว่างวันที่ <span class="dots fill">${period}</span></p>
    <p class="line in">รับนักศึกษาเข้า${type}ได้ตั้งแต่วันที่ <span class="dots"></span> ถึง <span class="dots"></span></p>
    <p class="line in">จำนวน <span class="dots short fill">${th(students.length)}</span> คน <span class="gap"></span>${box} มีที่พัก <span class="gap"></span>${box} ไม่มีที่พัก<span class="rest"></span></p>
    <p class="line in">โดยให้นักศึกษามารายงานตัวกับ <span class="dots"></span></p>
    <p class="line in">ตำแหน่ง/ฝ่าย <span class="dots"></span></p>
    <p class="line in">โทรศัพท์ <span class="dots"></span> Email <span class="dots"></span></p>
    <p class="sec">${th(3)}. ข้อเสนอแนะ</p>
    <p class="line"><span class="dots"></span></p>
    <p class="line"><span class="dots"></span></p>
    <div class="reply-sign">
      <p class="line">ลงชื่อ <span class="dots"></span></p>
      <p class="line">(<span class="dots"></span>)</p>
      <p class="line">ตำแหน่ง <span class="dots"></span></p>
    </div>
    <p class="reply-foot">${t(T.replyFooter)}</p>
  </div>`;
  }

  function replyCoop(x, d) {
    const { O, T, th, t, students } = x;
    const box = '<span class="cb"></span>';
    const [a1, a2] = splitAddress(d.companyAddress);
    return `
  <div class="page reply-page coop-reply">
    <div class="reply-top">
      ${O.replyLogoUrl ? `<img class="reply-logo" src="${esc(O.replyLogoUrl)}" alt="">` : '<span></span>'}
      <span class="reply-prog">หลักสูตร${d.program}</span>
    </div>
    <div class="reply-box"><b>${t(T.replyTitle)}</b>${T.replySubtitle ? `<br><b>${t(T.replySubtitle)}</b>` : ''}</div>
    <p class="hang"><b class="lbl">เรื่อง</b><span>${t(T.replySubject)}</span></p>
    <p class="hang"><b class="lbl">เรียน</b><span>${t(T.replyTo)}</span></p>

    <p class="line top"><b>ชื่อหน่วยงาน</b><span class="dots val">${d.companyName}</span></p>
    <p class="line"><b>ที่อยู่</b><span class="dots val">${th(a1)}</span></p>
    <p class="line in"><span class="dots val">${th(a2)}</span></p>
    <p class="line top"><b>${t(T.replyStudents)} จำนวน</b><span class="dots short fill">${th(students.length)}</span><b>คน</b><span class="rest"></span></p>
    <p class="line"><b>ตำแหน่ง</b><span class="dots val strong">${d.position || ''}</span></p>
    ${studentList(x)}

    <p class="sec">${t(T.replyPeriod)}</p>
    <p class="line">เริ่มตั้งแต่วันที่<span class="dots"></span>เดือน<span class="dots"></span>พ.ศ.<span class="dots"></span>ถึงวันที่<span class="dots"></span>เดือน<span class="dots"></span>พ.ศ.<span class="dots"></span></p>
    <p class="line">โดยให้นักศึกษามารายงานตัวกับ<span class="dots"></span>ตำแหน่ง/ฝ่าย<span class="dots"></span></p>
    <p class="line">โทรศัพท์<span class="dots"></span>Email<span class="dots"></span></p>
    <p class="line top"><b>ข้อเสนอแนะ</b><span class="dots"></span></p>
    <p class="line"><span class="dots"></span></p>

    <div class="opts">
      <p class="opt">${box} ${t(T.replyAccept)}</p>
      <p class="opt">${box} ${t(T.replyDecline)}</p>
      <p class="opt">${box} อื่นๆ <span class="dots"></span></p>
    </div>
    <p class="ack">จึงเรียนมาเพื่อโปรดทราบ</p>
    <div class="reply-sign">
      <p class="line">ลงชื่อ <span class="dots"></span></p>
      <p class="line">(<span class="dots"></span>)</p>
      <p class="line">ตำแหน่ง <span class="dots"></span></p>
    </div>
    <p class="reply-foot">${t(T.replyFooter)}</p>
  </div>`;
  }

  /* ---------- หนังสือขอส่งตัว + หน้ารายชื่อนักศึกษา ---------- */

  function renderSendoff(d, C) {
    const x = ctx(d, C);
    const { T, L, th, t, style } = x;
    const no = L.printDocNo && d.sendNo ? th(d.sendNo) : th(esc(C.ORG.docPrefix));
    const date = L.printDate && d.sendDate ? th(d.sendDate) : '';
    const paras = String(T.sendBody ?? '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);

    return `
  <div class="page letter-page sendoff-page ${style}" data-rows="${d.rows || ''}">
    ${head(x, no, date)}
    <p class="hang"><span class="lbl">เรื่อง</span><span>${t(T.sendSubject)}</span></p>
    <p class="hang"><span class="lbl">เรียน</span><span>${t(T.to)}</span></p>
    ${enclosures(x, lines(T.sendEnclosures))}
    ${paras.map(p => `<p class="para">${t(p).replace(/\n/g, '<br>')}</p>`).join('')}
    ${sign(x)}
    ${foot(x)}
  </div>
  <div class="page list-page">
    <h2>${t(T.listTitle)}</h2>
    <div class="kv2">
      <span>สถานที่ฝึกงาน</span><span>${d.companyName}</span>
      <span>หลักสูตร</span><span>${d.program}</span>
    </div>
    <h2>${t(T.listHeading)}</h2>
    ${studentList(x)}
  </div>`;
  }

  /* ---------- ซองจดหมาย ---------- */

  function renderEnvelope(d, C) {
    const x = ctx(d, C);
    const [a1, a2] = splitAddress(d.companyAddress);
    const to = [[d.recipientName, d.recipient].filter(Boolean).join(' '), d.companyName, a1, a2]
      .filter(v => String(v).trim()).map(v => x.th(v));
    return `
  <div class="page env-page">
    <div class="env-to"><span class="env-lbl">เรียน</span><div>${to.join('<br>')}</div></div>
  </div>`;
  }

  window.renderLetter = renderLetter;
  window.renderSendoff = renderSendoff;
  window.renderEnvelope = renderEnvelope;
})();
