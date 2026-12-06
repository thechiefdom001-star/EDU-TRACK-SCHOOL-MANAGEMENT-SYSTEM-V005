/* Original vector artwork, no external assets. */
const paths = {
  dashboard:
    '<rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/>',
  students:
    '<path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m15-6a4 4 0 0 1 3 4v2"/><circle cx="9.5" cy="7" r="4"/><path d="M17 3a4 4 0 0 1 0 8"/>',
  book: '<path d="M3 4c4-1 7-1 9 1 2-2 6-2 9-1v15c-4-1-7-1-9 1-3-2-6-2-9-1zM12 5v15"/>',
  edit: '<path d="M13 4H5a2 2 0 0 0-2 2v14h15v-9M10 14l1-4L19 2l3 3-8 8-4 1z"/>',
  list: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v4H9zM9 11h6m-6 4h6"/>',
  chart: '<path d="M3 3v17h18M7 16v-5m5 5V7m5 9v-8"/>',
  report: '<path d="M5 3h10l4 4v14H5zM14 3v5h5m-10 4h6m-6 4h6"/>',
  wallet:
    '<rect x="3" y="6" width="18" height="15" rx="2"/><path d="M3 7V5l14-3v4m4 6h-7v5h7"/><path d="M17 14.5h.1"/>',
  cash: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M5 9h1m12 6h1"/>',
  bell: '<path d="M5 16c2-2 1-5 2-9 2-5 9-5 10 0 1 4 0 7 2 9l1 2H4zM10 21h4"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18m-14 4h3m4 0h3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3"/>',
  trend: '<path d="m3 17 6-6 4 4 8-10m-6 0h6v6"/>',
  settings:
    '<path d="m9 3 1-1h4l1 3 3 1 2-1 2 4-2 2v3l2 2-2 4-3-1-2 1-1 2h-4l-1-2-3-1-2 1-2-4 2-2v-3L2 9l2-4 3 1 2-1z"/><circle cx="12" cy="12" r="3"/>',
  db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',
  route: '<path d="M4 20v-5c0-4 12-3 12-7V3m-4 4 4-4 4 4M9 20h11"/>',
  user: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2c0-7 16-7 16 0v2"/>',
  cap: '<path d="m2 9 10-5 10 5-10 5L2 9zm4 2v6c4 3 8 3 12 0v-6m4-2v7"/>',
  down: '<path d="m7 10 5 5 5-5"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  ne: '<path d="m6 18 12-12M6 6h12v12"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  moon: '<path d="M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11z"/>',
  menu: '<path d="M3 5h18M3 12h18M3 19h18"/>',
  school:
    '<path d="m2 10 10-7 10 7M4 9v12h16V9m-11 12v-6h6v6m-10-9h2m10 0h2"/><circle cx="12" cy="9" r="1.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  print: '<path d="M6 8V2h12v6M6 17H3V9h18v8h-3M6 14h12v8H6z"/>',
  download: '<path d="M12 2v13m-5-5 5 5 5-5M3 16v5h18v-5"/>',
  logout: '<path d="M10 3H3v18h7m-2-9h13m-4-4 4 4-4 4"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  layers: '<path d="m2 8 10-5 10 5-10 5L2 8zm1 5 9 5 9-5m-18 5 9 5 9-5"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="m8 13-2 9 6-3 6 3-2-9"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 10-14h-8z"/>',
  pin: '<path d="M19 10c0 6-7 12-7 12S5 16 5 10a7 7 0 0 1 14 0z"/><circle cx="12" cy="9" r="2"/>',
  userplus:
    '<circle cx="9" cy="7" r="4"/><path d="M2 21v-3c0-6 14-6 14 0v3m2-12h6m-3-3v6"/>',
  filter: '<path d="M3 6h18M6 12h12m-9 6h6"/>',
  shield:
    '<path d="m12 2 9 4v6c0 5-6 9-9 10-3-1-9-5-9-10V6z"/><path d="m8 12 3 3 5-6"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  bag: '<rect x="4" y="7" width="16" height="14" rx="2"/><path d="M8 7V4h8v3M4 12c5 3 11 3 16 0m-9 0v3h2v-3"/>',
};
function icon(name, size = 18) {
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.book}</svg>`;
}
function campusArt() {
  let windows = "";
  for (let i = 0; i < 12; i++) {
    let x = 64 + i * 18;
    if (x > 145 && x < 214) continue;
    for (let y of [103, 134])
      windows += `<g><path fill="#f9df7c" d="M${x} ${y}h10v17h-10z"/><path d="M${x + 1} ${y + 1}h3v15h-3z" fill="#77784c" stroke="none"/><path d="M${x + 5} ${y}v17m-5-9h10m-11 10h12"/></g>`;
  }
  return `<svg class="campus-art" viewBox="0 0 400 185" fill="none" aria-hidden="true"><defs><pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse"><path d="m0 4 4-4" stroke="#777b4b" stroke-width=".65"/></pattern><pattern id="tile" width="10" height="5" patternUnits="userSpaceOnUse"><path d="M0 0h10M0 5h10M3 0 0 5" stroke="#837c45" stroke-width=".65"/></pattern></defs><g stroke="#75723f" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.35"><g opacity=".6"><path d="M24 57h42c5-4-2-9-7-7-1-12-16-13-19-3-8-4-14 1-12 5h-7m251-22h47m-41-1c-3-6 3-10 8-7 3-11 16-9 18 0 7-1 9 3 7 7M335 56h24m-16-2c2-6 8-7 10 0M34 83q5-5 10 0 5-5 10-2m194-32q5-6 10-1 4-4 9-3"/><path d="M13 170h358m-333 5h100m164-1h65M53 178h27"/></g><g fill="#ddc86f"><path d="M294 153v-28l24-6 11 4v28m-11-32v32M37 158v-36l20-5 18 6v35"/><path d="m328 157 3-29q-10-14-2-21-7-10 2-17-4-13 4-18 10 6 7 18 9 9 3 17 10 13-2 22l-1 29z"/></g><path d="M56 94h231v65H56z" fill="#f6df83"/><path d="M287 94l34-15v66l-34 14z" fill="url(#hatch)"/><path d="m49 95 16-28h218l12 28z" fill="#d8bf65"/><path d="m49 95 16-28h218l12 28z" fill="url(#tile)"/><path d="m283 67 29-10 16 23-33 15z" fill="#b1a15c"/><path d="m65 67 28-11 219 1-29 10z" fill="#e8cd70"/><path d="M51 95h244v4H51zM56 127h231v3H56zm231 0 34-15m-34 18 34-15" fill="#f6df83"/>${windows}<g fill="#a8a063"><path d="m295 102 5-2v13l-5 3zm12-5 5-2v13l-5 3zm-12 30 5-2v13l-5 3zm12-5 5-2v13l-5 3z"/></g><path d="M145 95h68v65h-68z" fill="#efda7d"/><path d="m139 98 39-31 42 31z" fill="#fbe38c"/><path d="m147 94 31-24 32 24z"/><path d="M160 81V47h36v35l-18-14z" fill="#f4db7b"/><path d="M196 47l12-7v44l-12-6z" fill="url(#hatch)"/><path d="m156 47 21-27 23 27z" fill="#c9b365"/><path d="m157 46 20-26 23 27z" fill="url(#tile)"/><path d="m177 20 12-5 23 25-12 7z" fill="#a89c5c"/><path d="M179 20V2m0 1c6-3 10 5 18 1l-2 8c-6 3-9-4-16-1"/><circle cx="178" cy="57" r="8" fill="#ffecac"/><path d="M178 51v6l4 2M175 90h8m-7-6h5"/><path d="M149 101h61v4h-61z" fill="#e1c76c"/><g fill="#f7e18f"><path d="M151 106h6v48h-6zm15 0h6v48h-6zm20 0h6v48h-6zm15 0h6v48h-6z"/></g><g fill="#b0a562"><path d="M155 156v-24a7 7 0 0 1 14 0v24zm19 0v-27a7 7 0 0 1 14 0v27zm19 0v-24a7 7 0 0 1 14 0v24z"/></g><path d="M146 156h67v4h-67zm-4 4h75v4h-75zm-4 4h84v3h-84z" fill="#e8d078"/><path d="M50 160h87m85 0h67l34-14m-185 21-12 6h112l-15-6"/><g fill="#dec974"><path d="M42 167v-17c-8 4-15-3-12-10-7-5-3-13 1-14-4-7 1-13 5-13-1-8 6-13 10-8 7-2 12 5 9 11 7 1 10 7 6 13 8 5 6 13-1 15-3 8-9 9-15 6v17z"/><path d="M42 151v-31m0 22-7-9m7 0 8-11m-8 24 12-9"/><path d="M300 161v-25c-7 1-12-6-7-11-7-5-1-13 3-13-2-8 2-17 7-22 7 5 9 14 7 21 6 4 7 9 3 15 5 6 2 12-7 12v22z"/><path d="m303 97-1 46m0-14 7-8m-7 0-4-7"/></g><path d="m54 162 9-5 11 2 7-4 9 3 8-4 8 4 8-1 8 3h14m89 0 9-3 7 2 7-5 11 4 7-2 12 4" fill="#c4b96b"/><g opacity=".5"><path d="M7 165c14-2 18-2 30 0m282-11 43-5m-299 16h47m-23-3h37m-14-43h5m-40-11h4m16 13h4m117 0h6m22-15h5m-7 33h6m-176-4h6m45 19h6"/></g></g></svg>`;
}
