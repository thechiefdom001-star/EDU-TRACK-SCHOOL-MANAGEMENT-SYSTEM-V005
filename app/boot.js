/* Start without a build step: everything above is included in index.html. */
// Only the public school crest is used for installation artwork; never cache school records.
let installerLogo, manifestObjectUrl;
async function syncInstallerLogo(logo = '') {
  if (installerLogo === logo) return;
  installerLogo = logo;
  const manifest = $('link[rel="manifest"]'), touch = $('link[rel="apple-touch-icon"]'), favicon = $('link[rel="icon"]');
  const oldUrl = manifestObjectUrl;
  manifestObjectUrl = null;
  manifest.href = './manifest.json'; touch.href = './icon-192.png'; favicon.href = './favicon.svg'; favicon.type = 'image/svg+xml';
  if (oldUrl) URL.revokeObjectURL(oldUrl);
  if (!logo) return;
  const img = new Image(); img.src = logo; await img.decode();
  if (installerLogo !== logo) return;
  const base = new URL('./', location.href), icons = [];
  const cached = navigator.serviceWorker?.controller && window.caches ? await caches.open('edu-public-logos:'+base.pathname) : null;
  const key = cached ? (await hashBrowser(logo)).slice(0,24) : '';
  for (const size of [192,512]) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d'), scale = size * .7 / Math.max(img.naturalWidth,img.naturalHeight);
    const w = img.naturalWidth*scale, h = img.naturalHeight*scale;
    ctx.fillStyle = '#fff'; ctx.fillRect(0,0,size,size); ctx.drawImage(img,(size-w)/2,(size-h)/2,w,h);
    let src = canvas.toDataURL('image/png');
    if (cached) {
      const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
      src = new URL(`icon-${size}.png?brand=${key}`, base).href;
      await cached.put(src,new Response(blob,{headers:{'Content-Type':'image/png'}}));
    }
    icons.push({src,sizes:`${size}x${size}`,type:'image/png',purpose:'any maskable'});
  }
  const branded = {id:base.href,name:'EduTrack School Management',short_name:'EduTrack',start_url:new URL('index.html',base).href,scope:base.href,display:'standalone',background_color:'#f6f7fa',theme_color:'#192437',icons};
  let href;
  if (cached) {
    href = new URL('manifest.json?brand='+key,base).href;
    await cached.put(href,new Response(JSON.stringify(branded),{headers:{'Content-Type':'application/manifest+json'}}));
  }
  if (installerLogo !== logo) return;
  manifest.href = href || (manifestObjectUrl = URL.createObjectURL(new Blob([JSON.stringify(branded)],{type:'application/manifest+json'})));
  touch.href = icons[0].src; favicon.type = 'image/png'; favicon.href = icons[0].src;
}
navigator.serviceWorker?.addEventListener('controllerchange', () => {
  if (db?.settings.logo) { installerLogo = null; syncInstallerLogo(db.settings.logo).catch(() => {}); }
});
if (store.get("dark", false)) document.body.classList.add("dark");
if (!store.get("demoYear", null))
  store.set("demoYear", new Date().getFullYear());
Auth.start().catch((err) => {
  Auth.screen();
  UI.toast(err.message, true);
});
setInterval(() => {
  if (session && session.expiry < Date.now()) {
    UI.close(true);
    Auth.clear();
    store.set("signedOut", true);
    Auth.screen();
    UI.toast("Your session expired. Sign in to continue.");
  }
}, 30000);
window.addEventListener("hashchange", () => {
  const target = location.hash.slice(1);
  if (target.startsWith('school?')) {
    if(dirty && !confirm('Leave your unsaved changes and open this campus?')) {history.replaceState(null,'','#'+page);return;}
    dirty=false;UI.close(true);Auth.start().catch(e=>UI.toast(e.message,true));return;
  }
  if (db && target !== page && allowed(target)) UI.go(target);
});
if ("serviceWorker" in navigator && location.protocol !== "file:")
  window.addEventListener("load", () =>
    navigator.serviceWorker
      .register("./sw.js", { scope: "./" })
      .catch(() => {}),
  );
window.addEventListener("unhandledrejection", (event) => {
  event.preventDefault();
  UI.toast(
    event.reason?.message || "An operation could not finish. Please try again.",
    true,
  );
});
