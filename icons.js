/* ไอคอนเส้น (SVG) ใช้สีตามตัวหนังสือรอบข้าง
 *
 *   Icon('printer')                  คืนโค้ด SVG
 *   <i data-icon="printer"></i>      ในไฟล์ HTML จะถูกแทนด้วยไอคอนให้เอง
 */
(() => {
  const PATHS = {
    home: '<path d="M3 11 12 3.5 21 11"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>',
    file: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/><path d="M9 13h7M9 16.5h7"/>',
    pen: '<path d="m4 20 1-4.5L16 4.5a2.1 2.1 0 0 1 3 3L8 18.5z"/><path d="m14 6.5 3 3"/>',
    send: '<path d="M21 3 10.5 13.5"/><path d="M21 3 14.5 21l-4-7.5L3 9.5z"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.900 1.900 6.500 5.500"/><path d="M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.900c2 .8 3.200 2.500 3.500 5.100"/>',
    layout: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7.5h8M8 11.500h8M8 15.500h4"/>',
    mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m3.500 7 8.500 6.500L20.500 7"/>',
    building: '<path d="M3 9.500 12 4l9 5.500z"/><path d="M5.500 10v7M9.800 10v7M14.200 10v7M18.500 10v7M3 20h18"/>',
    cap: '<path d="M2.500 9 12 4.500 21.500 9 12 13.500z"/><path d="M6.500 11.200V16c3.300 2.700 7.700 2.700 11 0v-4.800M21.500 9v5.500"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14-4.500L4 9"/><path d="M4 4v5h5"/><path d="M4 13a8 8 0 0 0 14 4.500l2-2.500"/><path d="M20 20v-5h-5"/>',
    logout: '<path d="M10 4H5v16h5"/><path d="M14 8l4 4-4 4M18 12H9"/>',
    printer: '<path d="M7 8V3.500h10V8"/><path d="M7 17.500H4V8h16v9.500h-3"/><path d="M7 14h10v6.500H7z"/>',
    more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
    check: '<path d="m4.500 12.500 5 5L19.500 7"/>',
    clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
    clip: '<path d="m20 11.500-7.800 7.800a5 5 0 0 1-7-7l8.200-8.200a3.300 3.300 0 0 1 4.700 4.700l-8.200 8.200a1.700 1.700 0 0 1-2.400-2.400l7.600-7.500"/>',
  };

  window.Icon = name => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name] || ''}</svg>`;

  document.querySelectorAll('i[data-icon]').forEach(el => { el.outerHTML = window.Icon(el.dataset.icon); });
})();
