/* Transport, sessions, accessible dialogs and navigation. */
const $ = (s, r = document) => r.querySelector(s),
  $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const E = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const uid = () =>
    crypto.randomUUID
      ? crypto.randomUUID()
      : Date.now().toString(36) + Math.random().toString(36).slice(2),
  today = () => new Date().toLocaleDateString("en-CA"),
  ymd = (d) => new Date(d + "T12:00:00"),
  dateFmt = (d, opts = { day: "numeric", month: "short", year: "numeric" }) =>
    ymd(d).toLocaleDateString("en-GB", opts),
  money = (v) =>
    "KSh " + (+v || 0).toLocaleString("en-KE", { maximumFractionDigits: 2 }),
  initials = (n) =>
    String(n || "")
      .split(" ")
      .map((a) => a[0])
      .slice(0, 2)
      .join("")
      .toUpperCase(),
  pct = (n) => (+n || 0).toFixed(1) + "%";
const store = {
  get(k, d) {
    try {
      return JSON.parse(localStorage.getItem("edu:" + k)) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    localStorage.setItem("edu:" + k, JSON.stringify(v));
  },
  del(k) {
    localStorage.removeItem("edu:" + k);
  },
};
let campuses = store.get("campuses", [
    { id: "demo", name: "Main Campus", url: "" },
  ]),
  activeId = store.get("active", "demo");
if (!campuses.some((x) => x.id === activeId)) activeId = "demo";
const campus = () => campuses.find((x) => x.id === activeId),
  isDemo = () => activeId === "demo";
let session = store.get("session:" + activeId, null),
  db = null,
  page = "dashboard",
  dirty = false,
  connection = "Connected",
  dialogClose = null,
  installPrompt = null;
let view = {},
  uiBusy = false;
const actions = {},
  pages = {};
const admin = () => session?.role === "Admin";
const academicStaff = () => admin() || session?.role === 'Teacher';
const financeStaff = () => admin() || session?.role === CLERK;
function demoActivity(action,detail,who=session){if(!who||!['Admin','Teacher',CLERK].includes(who.role))return;const row={id:uid(),time:new Date().toISOString(),role:who.role,actor:who.name,actorId:who.teacherId||'admin',action,detail};const list=[row,...store.get('activities',[])];store.set('activities',list);if(admin()&&db)db.activities=list;}
function traceStaff(kind,target){if(!['Teacher',CLERK].includes(session?.role))return;if(isDemo())demoActivity(kind,(kind==='print'?'Requested print: ':'Viewed ')+navLabel(target));else API.request('recordActivity',{kind,page:target},false).catch(()=>{});}
const SCHOOL_DEPLOYMENT = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
function schoolAccessLink(c) {
  const link = new URL('./index.html',location.href);
  link.hash = 'school?'+new URLSearchParams({campus:c.name,deployment:c.url});
  return link.href;
}
function openSharedCampus() {
  if (!location.hash.startsWith('#school?')) return;
  const params=new URLSearchParams(location.hash.slice(7)), url=params.get('deployment')||'';
  insist(SCHOOL_DEPLOYMENT.test(url),'This school sign-in link is not a valid Apps Script deployment.');
  let c=campuses.find(x=>x.url===url);
  if(!c){c={id:uid(),name:text(params.get('campus')||'School campus',50),url,jsonp:false};campuses.push(c);store.set('campuses',campuses)}
  activeId=c.id;store.set('active',activeId);session=store.get('session:'+activeId,null);
  history.replaceState(null,'',location.pathname+location.search+'#dashboard');
}
const B = (label, cmd, arg = null, cls = "btn", ic = "") =>
  cmd==='go' && reservedPages.includes(arg) && !manageAccess() ? '' : `<button type="button" class="${cls}" data-act="${E(cmd)}" data-arg="${E(JSON.stringify(arg))}">${ic ? icon(ic, 15) : ""}${label}</button>`;
const opt = (items, value) =>
  items
    .map((o) => {
      const [v, l] = Array.isArray(o) ? o : [o, o];
      return `<option value="${E(v)}" ${String(v) === String(value) ? "selected" : ""}>${E(l)}</option>`;
    })
    .join("");
const field = (label, name, value = "", type = "text", attrs = "") =>
  `<label class="field">${E(label)}<input name="${E(name)}" type="${type}" value="${E(value)}" ${attrs}></label>`;
const selectField = (label, name, items, val, attrs = "") =>
  `<label class="field">${E(label)}<select name="${E(name)}" ${attrs}>${opt(items, val)}</select></label>`;
const table = (heads, rows, cls = "", totals = null) =>
  `<div class="table-scroll"><table class="${cls}"><thead><tr>${heads.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.join("") || `<tr><td colspan="${heads.length}">${empty("No records found", "Try another filter or add a record.")}</td></tr>`}</tbody>${totals ? `<tfoot>${tr(totals)}</tfoot>` : ''}</table></div>`;
const tr = (items) =>
  "<tr>" + items.map((x) => "<td>" + x + "</td>").join("") + "</tr>";
const empty = (title, desc = "") =>
  `<div class="empty">${icon("layers", 24)}<strong>${E(title)}</strong>${E(desc)}</div>`;
const title = (name, desc = "", btn = "") =>
  `<div class="titlebar"><div><div class="eyebrow">${E(navGroups.find((g) => g.items.some((x) => x[0] === page))?.name || "Workspace")}</div><h1>${E(name)}</h1>${desc ? `<p class="sub">${E(desc)}</p>` : ""}</div><div class="btn-row">${btn}</div></div>`;
function person(s, i = 0) {
  return `<span class="namecell">${s.portrait ? `<img class="avatar personavatar" src="${E(s.portrait)}" alt="">` : `<span class="avatar personavatar av${i % 5}">${E(initials(s.name))}</span>`}<span><strong>${E(s.name)}</strong><small>${E(s.admission)}</small></span></span>`;
}
const UI = {
  toast(msg, bad = false) {
    const n = document.createElement("div");
    n.className = "toast" + (bad ? " bad" : "");
    n.innerHTML =
      icon(bad ? "info" : "check", 16) + "<span>" + E(msg) + "</span>";
    $("#toasts").append(n);
    setTimeout(() => n.remove(), 4100);
  },
  close(force = false) {
    const el = $(".modal-back");
    if (!el) return;
    if (
      !force &&
      el.dataset.changed === "1" &&
      !confirm("Discard the unsaved changes?")
    )
      return;
    el.remove();
    dialogClose?.focus?.();
    dialogClose = null;
  },
  dialog(
    heading,
    body,
    submit = null,
    save = "Save changes",
    wide = false,
    onOpen = null,
  ) {
    UI.close(true);
    dialogClose = document.activeElement;
    const o = document.createElement("div");
    o.className = "modal-back";
    o.innerHTML = `<section class="dialog ${wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><div class="dialog-header spread"><h2 id="dialog-title">${E(heading)}</h2>${B(icon("close", 18), "close", null, 'iconbtn" aria-label="Close dialog')}</div><form id="dialog-form"><div class="dialog-body">${body}<div class="form-error" role="alert"></div></div>${submit ? `<div class="dialog-footer">${B("Cancel", "close")}<button class="btn primary" type="submit">${E(save)}</button></div>` : ""}</form></section>`;
    document.body.append(o);
    const form = $("form", o);
    form.oninput = () => (o.dataset.changed = "1");
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (!submit || uiBusy) return;
      const btn = $("button[type=submit]", form);
      btn.disabled = true;
      uiBusy = true;
      try {
        const f = Object.fromEntries(new FormData(form));
        await submit(f, form);
        if (document.body.contains(o)) UI.close(true);
      } catch (err) {
        $(".form-error", form).textContent =
          err.message || "Could not save. Please try again.";
      } finally {
        uiBusy = false;
        btn.disabled = false;
      }
    };
    o.onkeydown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        UI.close();
      }
      if (e.key === "Tab") {
        const f = $$(
          "button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]",
          o,
        ).filter((x) => x.offsetParent !== null);
        if (e.shiftKey && document.activeElement === f[0]) {
          e.preventDefault();
          f.at(-1)?.focus();
        } else if (!e.shiftKey && document.activeElement === f.at(-1)) {
          e.preventDefault();
          f[0]?.focus();
        }
      }
    };
    onOpen?.(form);
    attachTablePrints(form);
    setTimeout(
      () =>
        (
          $("input:not([type=file]),select,textarea", o) || $("button", o)
        )?.focus(),
      25,
    );
  },
  confirm(heading, message, fn, label = "Confirm") {
    UI.dialog(heading, `<p class="help-text">${E(message)}</p>`, fn, label);
  },
  refresh() {
    if (!db || !session) return;
    if(!allowed(page)){page='dashboard';view={};history.replaceState(null,'','#dashboard')}
    const main = $("#workspace");
    if (main) {main.innerHTML = (pages[page] || pages.dashboard)();attachTablePrints(main)}
    updateNoticeBadge();
    requestAnimationFrame(fitPerformanceChart);
  },
  render() {
    if (!session || !db) {
      Auth.screen();
      return;
    }
    $("#root").innerHTML = shell();
    if(!manageAccess())$('#campus-switch option[value="_manage"]')?.remove();
    if(isDemo()&&admin())$('.side-bottom small').textContent=ownerVault.unlocked()?'Super Admin':'Public demo';
    $('.footnote > span:first-child').innerHTML = icon('cap',13)+' '+E(schoolFooterText(db.settings));
    if (db.settings.logo) $('.campus-select > .ico').outerHTML = schoolLogo();
    syncInstallerLogo(db.settings.logo).catch(() => {});
    UI.refresh();
    document.title = navLabel(page) + " · EduTrack";
  },
  go(id, opts = {}) {
    if (!allowed(id)) {
      UI.toast("This page is not available to your role.", true);
      return;
    }
    if (dirty && !confirm("Leave without saving your changes?")) return;
    dirty = false;
    UI.close(true);
    page = id;
    view = { ...opts };
    history.replaceState(null, "", "#" + id);
    UI.render();
    traceStaff('view',id);
    window.scrollTo(0, 0);
  },
};
const API = {
  async request(action, payload = {}, retry = true) {
    const c = campus();
    if (!c?.url) throw Error("No live database selected.");
    if (!navigator.onLine)
      throw Error("Offline. Reconnect before using a live database.");
    const body = {
      action,
      payload,
      token: session?.token || "",
      requestId: uid(),
    };
    let error;
    for (let i = 0; i < (retry ? 4 : 1); i++) {
      try {
        const controller = new AbortController(),
          timer = setTimeout(() => controller.abort(), 18000);
        let out;
        try {
          try {
            const r = await fetch(c.url, {
              method: "POST",
              mode: "cors",
              redirect: "follow",
              credentials: "omit",
              headers: { "Content-Type": "text/plain;charset=utf-8" },
              body: JSON.stringify(body),
              signal: controller.signal,
              cache: "no-store",
            });
            if (!r.ok) throw Error("Database returned HTTP " + r.status);
            try {
              out = await r.json();
            } catch {
              throw Error(
                "Invalid JSON. Verify the deployed /exec URL and Web App access.",
              );
            }
          } catch (transportError) {
            const safeRead = ['snapshot','getSettings','getAnalysis','getCalendar','listStudents','listSubjects','getFees','getMarklist','feeReminders'].includes(action);
            if (!c.jsonp || !safeRead || transportError.name !== 'TypeError') throw transportError;
            out = await API.jsonp(c.url, body);
          }
        } finally {
          clearTimeout(timer);
        }
        if (activeId !== c.id) { const e = Error('Campus changed during the request.'); e.server = true; throw e; }
        if (!out?.ok) {
          const ex = Error(
            out?.error?.message || "Database rejected the request.",
          );
          ex.server = true;
          if (out?.error?.code === "AUTH") {
            Auth.clear();
            Auth.screen();
          }
          throw ex;
        }
        setConnection("Connected");
        return out.data;
      } catch (e) {
        error = e;
        if (e.server) throw e;
        if (i < 3 && retry)
          await new Promise((r) => setTimeout(r, 350 * 2 ** i));
      }
    }
    setConnection(navigator.onLine ? "Error" : "Offline");
    throw error || Error("Database unavailable.");
  },
  jsonp(url, body) {
    return new Promise((resolve, reject) => {
      const cb = "eduCb" + uid().replace(/-/g, ""),
        s = document.createElement("script");
      const stop = () => {
        clearTimeout(t);
        s.remove();
        delete window[cb];
      };
      const t = setTimeout(() => {
        stop();
        reject(Error("JSONP request timed out."));
      }, 18000);
      window[cb] = (v) => {
        stop();
        resolve(v);
      };
      s.onerror = () => {
        stop();
        reject(Error("JSONP could not connect."));
      };
      s.referrerPolicy = "no-referrer";
      s.src =
        url +
        "?" +
        new URLSearchParams({
          action: body.action,
          callback: cb,
          token: body.token,
          payload: JSON.stringify(body.payload),
        });
      document.head.append(s);
    });
  },
  async save(action, p) {
    if(['saveSettings','addTeacher','addClerk','assignTeacher','removeTeacher','saveDbList','resetPassword'].includes(action)&&!manageAccess())throw Error('Administrator sign-in required.');
    if (!allowStaffWrite(session?.role,action)) throw Error("This action is outside your account permissions.");
    if (!session || session.expiry < Date.now()) {
      Auth.logout();
      throw Error("Session expired. Please sign in again.");
    }
    if (isDemo()) {
      const draft = {...db};
      if(!admin()){
        const account=store.get('demoTeachers',[]).find(x=>x.id===session.teacherId && (x.role||'Teacher')===session.role);
        insist(account,'Staff access has been revoked.');
        if(session.role==='Teacher')(['saveExam','deleteExam','saveScheme'].includes(action)?checkExamWrite:checkTeacherMarks)(db,account.assignments||[],action,p);
        if(session.role===CLERK)p.receivedBy=session.name;
      }
      // Copy only collections being edited; validation failures never modify the visible snapshot.
      const editKeys={saveStudent:['students'],savePathway:['students'],deleteStudent:['students','marks'],saveSubject:['subjects'],deleteSubject:['subjects'],savePayment:['payments'],saveMarks:['marks'],deleteMarks:['marks'],saveEvent:['events'],deleteEvent:['events'],saveTimetable:['timetable']};
      Object.assign(editKeys,{saveExam:['exams'],deleteExam:['exams'],saveScheme:['exams'],savePayslip:['payroll'],deletePayslip:['payroll'],saveEmployee:['employees'],generatePayslips:['payroll']});
      if(action==='saveScheme')p.author=session.name;
      for(const k of editKeys[action]||[]) draft[k]=(db[k]||[]).slice();
      {
        changeData(draft, action, p);
        const log = store.get("changes", []);
        log.push({ action, p });
        store.set("changes", log);
        db=draft;
        demoActivity(action,activityDescription(action,p,db));
      }
    } else {
      const reply = await API.request(action, p);
      if (!reply.changes) await loadData(); // Backwards-compatible backend or replay after timeout.
      else for (const [k,delta] of Object.entries(reply.changes)) {
        if(k==='settings'){db.settings=delta;continue}
        if(k==='activity'){db.activities=[delta,...(db.activities||[])];continue}
        if(k==='teachers'){db.users=db.users.filter(x=>!['Teacher',CLERK].includes(x.role)).concat(delta);continue}
        const key=r=>k==='marks'?markKey(r):r.id, updated=new Map(delta.upsert.map(r=>[key(r),r])), removed=new Set(delta.remove);
        const kept=db[k].filter(r=>!removed.has(key(r))).map(r=>{const id=key(r),v=updated.get(id);updated.delete(id);return v||r});
        db[k]=[...updated.values(),...kept];
      }
    }
    if(session.role==='Teacher')db.summary=schoolSummary(db,db.settings.year);
    UI.refresh();
    UI.toast("Changes saved successfully.");
  },
};
async function loadData() {
  if (isDemo()) {
    const seedDate=store.get('demoCalendarStart',today());store.set('demoCalendarStart',seedDate);
    db = makeSeed(486, store.get("demoYear", new Date().getFullYear()),seedDate);
    for (const r of store.get("changes", [])) changeData(db, r.action, r.p);
    db.users.push(...store.get('demoTeachers',[]).map(({id,name,username,role='Teacher',assignments=[]})=>({id,name,username,role,assignments})));
    if(manageAccess()) db.activities=store.get('activities',[]);
    else if(admin()) {db.users=[];db.activities=[];}
    if (['Teacher',CLERK].includes(session.role)) {
      const staff=db.users.find(x=>x.id===session.teacherId && x.role===session.role);insist(staff,'Staff access has been revoked.');
      db=session.role==='Teacher'?teacherView(db,staff.assignments):clerkView(db);
    } else if (!admin()) {
      const all = db;
      const student = all.students.find((x) => x.id === session.studentId);
      insist(student && student.status === 'Active', 'This student profile is no longer active.');
      const ranks = {};
      for (const m of all.marks.filter(x => x.studentId === student.id)) {
        for (const term of [m.term, 'year']) for(const exam of [m.exam,...(TERM_EXAMS.includes(m.exam)?['combined']:[])]) {
          const key = [m.year, term, exam].join('|');
          if (!(key in ranks)) ranks[key] = academicRows(all, { grade: student.grade, year: m.year, term: term === 'year' ? '' : term, exam }).find(x => x.student.id === student.id)?.rank || null;
        }
      }
      db = {
        ...all,
        payroll:[],exams:[],employees:[],
        ranks,
        summary: schoolSummary(all, all.settings.year),
        students: all.students.filter((s) => s.id === student?.id),
        marks: all.marks.filter((s) => s.studentId === student?.id),
        payments: all.payments.filter((s) => s.studentId === student?.id),
        users: [],
        timetable: session.role === 'Parent' ? [] : all.timetable.filter((x) => x.grade === student?.grade),
      };
    }
  } else {
    db = await API.request("snapshot");
  }
  if(admin()){db.settings.adminName=schoolAdminName(db.settings);session.name=db.settings.adminName;}
  connection = navigator.onLine && !document.body.hasAttribute('data-offline-shell') ? "Connected" : "Offline";
}
const Auth = {
  clear() {
    ownerVault.clear();
    store.del("session:" + activeId);
    $('#print-root').replaceChildren();
    UI.close(true);
    session = null;
    db = null;
  },
  async start() {
    openSharedCampus();
    if(isDemo()&&session?.owner&&!ownerVault.unlocked()){Auth.clear();Auth.screen();return}
    if (!session && isDemo() && !store.get("signedOut", false)) {
      session = {
        role: "Admin",
        name: "Admin",
        expiry: Date.now() + 8 * 3600e3,
        token: "demo",
      };
      store.set("session:demo", session);
    }
    if (!session || session.expiry < Date.now()) {
      Auth.clear();
      Auth.screen();
      return;
    }
    if (session.forceChange) {
      Auth.screen();
      Auth.password(true);
      return;
    }
    try {
      await loadData();
      const r = location.hash.slice(1);
      page = allowed(r) ? r : "dashboard";
      UI.render();
    } catch (e) {
      Auth.screen();
      UI.toast(e.message, true);
    }
  },
  logout() {
    if(isDemo())demoActivity('logout','Signed out');
    if (!isDemo() && session) API.request("logout", {}, false).catch(() => {});
    UI.close(true);
    Auth.clear();
    store.set("signedOut", true);
    dirty = false;
    Auth.screen();
  },
  screen() {
    const c = campus();
    syncInstallerLogo("").catch(() => {});
    $("#root").innerHTML =
      `<main class="login-wrap"><div class="card login-card"><div class="brandmark">${icon("cap", 30)}</div><div class="eyebrow">EDUTRACK WORKSPACE</div><h1>Welcome back</h1><p class="sub">Sign in to your school workspace.</p><form id="loginform">${selectField(
        "Campus",
        "campus",
        campuses.map((x) => [x.id, x.name]),
        activeId,
      )}${selectField("Sign in as", "role", ["Admin", "Teacher", "Student", "Parent"], "Admin")}${field("Username", "username", "", "text", 'required autocomplete="username"')}${field("Password", "password", "", "password", 'required autocomplete="current-password"')}<div class="form-error" role="alert"></div><button class="btn primary">Sign in ${icon("arrow", 15)}</button></form>${isDemo() ? `<div class="info-box section-gap">${icon("info", 16)}<span>Demo student or parent: <b>Amara Mwangi / GA-1001</b></span></div>` : `<p class="sub section-gap">${E(c?.name)} · Google Sheets database<br>Use only a sign-in link supplied by your school.</p>`}${B("Open demo workspace", "demo", "", "btn")}</div></main>`;
    const f = $("#loginform");
    f.role.add(new Option(CLERK,CLERK),2);
    f.role.add(new Option('Super Admin','Super Admin'));if(isDemo()){f.role.querySelector('option[value="Admin"]').remove();f.role.value='Super Admin'}
    f.campus.onchange = () => actions.switchDB(f.campus.value);
    f.role.onchange = () => {
      const a = ['Admin','Super Admin','Teacher',CLERK].includes(f.role.value);
      f.username.placeholder = a ? f.role.value+" username" : "Student full name";
      f.password.placeholder = a ? "Password" : "Admission number";
    };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const btn = $("button[type=submit],button:not([type])", f);
      btn.disabled = true;
      btn.textContent = "Signing in…";
      try {
        const v = Object.fromEntries(new FormData(f));
        if(v.role==='Super Admin'){
          const ownerSession=await ownerVault.login(v.username,v.password);activeId='demo';store.set('active',activeId);session=ownerSession;store.set('session:demo',session);store.set('signedOut',false);await loadData();UI.go('databases');return;
        }
        if (isDemo()) {
          const data = makeSeed();
          for (const r of store.get("changes", []))
            changeData(data, r.action, r.p);
          if (v.role === "Admin") {
            throw Error('Select your live campus for an Admin sign-in, or select Super Admin.');
          } else if (['Teacher',CLERK].includes(v.role)) {
            const t=store.get('demoTeachers',[]).find(x=>(x.role||'Teacher')===v.role && x.username===v.username.trim().toLowerCase());
            insist(t && await hashBrowser(t.salt+':'+v.password)===t.hash,'Incorrect username or password.');
            session={role:v.role,teacherId:t.id,name:t.name,token:'demo'};
          } else {
            const s = data.students.find(
              (x) =>
                x.name.toLowerCase() === v.username.trim().toLowerCase() &&
                x.admission === v.password &&
                x.status === "Active",
            );
            insist(s, "Incorrect name or admission number.");
            session = {
              role: v.role,
              name: s.name,
              studentId: s.id,
              token: "demo",
            };
          }
          session.expiry = Date.now() + 8 * 3600e3;
          demoActivity('login','Signed in');
        } else
          session = await API.request(
            "login",
            { role: v.role, username: v.username, password: v.password },
            false,
          );
        store.set("session:" + activeId, session);
        store.set("signedOut", false);
        if (session.forceChange) {
          Auth.password(true);
          return;
        }
        await loadData();
        UI.go("dashboard");
      } catch (err) {
        $(".form-error", f).textContent = err.message;
      } finally {
        btn.disabled = false;
        btn.textContent = "Sign in";
      }
    };
  },
  password(forced = false) {
    if(isDemo()){insist(ownerVault.unlocked(),'Super Admin sign-in required.');return actions.ownerPassword()}
    UI.dialog(
      forced
        ? "Set your administrator password"
        : "Change administrator credentials",
      `<p class="sub">${forced ? "Replace the default password before opening school records." : "Use a unique password of at least 10 characters."}</p><div class="form-grid">${field("Admin username", "username", store.get("demoUser", "admin"), "text", 'required minlength="3"')}${field("Current password", "current", "", "password", "required")}${field("New password", "password", "", "password", 'required minlength="10"')}${field("Confirm new password", "confirm", "", "password", 'required minlength="10"')}</div>`,
      async (f) => {
        insist(f.password === f.confirm, "Passwords do not match.");
        if (isDemo()) {
          insist(
            (await hashBrowser(f.current)) ===
              (store.get("demoHash", null) || (await hashBrowser("admin123"))),
            "Current password is incorrect.",
          );
          store.set("demoHash", await hashBrowser(f.password));
          store.set("demoUser", f.username);
        } else await API.request("resetPassword", f, false);
        session.forceChange = false;
        store.set("session:" + activeId, session);
        await loadData();
        UI.go("dashboard");
        UI.toast("Administrator credentials updated.");
      },
      "Update credentials",
    );
  },
};
async function hashBrowser(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}
const navGroups = [
  {
    name: "Workspace",
    items: [
      ["dashboard", "Dashboard", "dashboard"],
      ["students", "Students", "students"],
      ['teachers','Teachers','user'],['support','Support staff','bag'],
      ["subjects", "Subjects", "book"],
      ['senior','Senior school','cap'],
    ],
  },
  {
    name: "Academics",
    items: [
      ["marks", "Assessment entry", "edit"],
      ["marklists", "Marklists", "list"],
      ["analysis", "Result analysis", "chart"],
      ["reports", "Reports & transcripts", "report"],
      ['exams','Examination papers','book'],
    ],
  },
  {
    name: "Finance",
    items: [
      ["fees", "Fee register", "wallet"],
      ["collection", "Fee collection", "cash"],
      ["reminders", "Fee reminders", "bell"],
      ['payroll','Payroll','cash'],['p9','P9 & statutory reports','report'],
    ],
  },
  {
    name: "School management",
    items: [
      ["timetable", "Timetable", "clock"],
      ["calendar", "Calendar", "calendar"],
      ["performance", "School performance", "trend"],
      ["transition", "Senior transition", "route"],
    ],
  },
  {
    name: "Administration",
    items: [
      ["settings", "Settings", "settings"],
      ["databases", "Database manager", "db"],
      ["users", "Users", "shield"],
      ['activity','Activity log','clock'],
    ],
  },
];
const navLabel = (id) =>
  navGroups.flatMap((g) => g.items).find((x) => x[0] === id)?.[1] ||
  "Dashboard";
function allowed(id) {
  if(reservedPages.includes(id)&&!manageAccess())return false;
  return (
    !!session &&
    navGroups.some((g) => g.items.some((x) => x[0] === id)) &&
    (admin() || (session.role===CLERK?['dashboard','fees','collection','reminders','payroll','p9'].includes(id):session.role==='Teacher' ? ['dashboard','marks','marklists','analysis','reports','calendar','performance','timetable','exams'].includes(id) :
      [
        "dashboard",
        "reports",
        "fees",
        "calendar",
        "performance",
        "marklists",
        ...(session.role === "Student" ? ["timetable"] : []),
      ].includes(id)))
  );
}
function schoolLogo(fallback = "", size = 28) {
  return db?.settings.logo ? `<img src="${E(db.settings.logo)}" alt="School logo" class="school-logo">` : fallback ? icon(fallback, size) : "";
}
function shell() {
  const display = admin() ? db.settings.adminName : session.name;
  return `<div class="app"><aside class="sidebar" id="sidebar"><div class="brand"><span class="brandmark">${schoolLogo("cap", 28)}</span><div><div class="brandname">EduTrack</div><div class="brandtag">School management</div></div></div><nav class="sidebar-nav" aria-label="Main navigation">${navGroups
    .map((g) => {
      const vv = g.items.filter((x) => allowed(x[0]));
      return vv.length
        ? `<div class="navgroup">${g.name.toUpperCase()}</div>` +
            vv
              .map(([id, n, i]) =>
                B(
                  icon(i, 17) +
                    `<span>${E(!admin() && id === "fees" ? "Fee balance" : n)}</span>`,
                  "go",
                  id,
                  "navlink" + (page === id ? " active" : ""),
                ),
              )
              .join("")
        : "";
    })
    .join(
      "",
    )}</nav><div class="side-bottom"><span class="avatar">${E(initials(display))}</span><div><strong>${E(display)}</strong><small>${admin() ? "Administrator" : E(session.role)}</small></div>${B(icon("logout", 16), "signout", null, 'iconbtn" aria-label="Sign out')}</div></aside><button class="mobile-scrim" data-act="menu" aria-label="Close navigation"></button><div class="mainwrap"><header class="topbar"><div class="crumb">${B(icon("menu", 20), "menu", null, 'mobile-menu iconbtn" aria-label="Open navigation')}<span class="crumb-home">Workspace</span><span class="slash">/</span><b>${E(navLabel(page))}</b></div><div class="top-actions"><label class="campus-select">${icon("school", 15)}<select aria-label="Active database" id="campus-switch">${opt([...campuses.map((c) => [c.id, c.name]), ...(admin() ? [["_manage", "Manage databases…"]] : [])], activeId)}</select>${icon("down", 12)}</label><span class="status ${connection === "Connected" ? "" : "error"}" title="${isDemo() ? "Local demo database" : "Google Sheets database"}">${E(connection)}</span><i class="divider"></i>${B(icon(document.body.classList.contains("dark") ? "moon" : "sun", 17), "theme", null, 'iconbtn" aria-label="Toggle dark mode')}${B(icon("bell", 17), "notifications", null, 'iconbtn notif" aria-label="Notifications')}${B(E(initials(display)), "profile", null, 'avatar topavatar" aria-label="Account menu')}</div></header><main class="workspace" id="workspace"></main><div class="footnote" style="padding:0 28px 20px;margin:0"><span>${icon("cap", 13)} EduTrack · ${E(db.settings.school)}</span><span>${isDemo() ? "Demo workspace" : "Google Sheets connected"} ${B("Install app", "install", null, "textbtn")}</span></div></div></div>`;
}
Object.assign(actions, {
  go: (id) => UI.go(id),
  close: () => UI.close(),
  menu: () => {
    $("#sidebar")?.classList.toggle("open");
    $(".mobile-scrim")?.classList.toggle("show");
  },
  theme: () => {
    document.body.classList.toggle("dark");
    store.set("dark", document.body.classList.contains("dark"));
    UI.render();
  },
  signout: () =>
    UI.confirm(
      "Sign out?",
      "Your saved records will remain in this campus database.",
      () => Auth.logout(),
      "Sign out",
    ),
  profile: () =>
    UI.dialog(
      "Your account",
      `<div class="row"><span class="avatar profile-large">${E(initials(session.name))}</span><div><h3>${E(admin() ? db.settings.adminName : session.name)}</h3><p class="sub">${E(session.role)} · ${E(campus().name)}</p></div></div><div class="btn-row section-gap">${admin() ? B("Settings", "go", "settings", "btn", "settings") : ""}${B("Install app", "install", null, "btn", "download")}${B("Sign out", "signout", null, "btn", "logout")}</div>`,
    ),
  async demo() {
    ownerVault.clear();
    activeId = "demo";
    store.set("active", "demo");
    session = {
      role: "Admin",
      token: "demo",
      name: "Admin",
      expiry: Date.now() + 8 * 3600e3,
    };
    store.set("session:demo", session);
    await loadData();
    UI.go("dashboard");
  },
  async switchDB(id) {
    if (id === "_manage") {
      UI.go("databases");
      return;
    }
    if (!campuses.some((c) => c.id === id)) return;
    if (dirty && !confirm("Discard unsaved marks and switch campus?")) return;
    ownerVault.clear();
    dirty = false;
    UI.close(true);
    activeId = id;
    store.set("active", id);
    session = store.get("session:" + id, null);
    db = null;
    await Auth.start();
  },
  async install() {
    if (installPrompt) {
      await installPrompt.prompt();
      const c = await installPrompt.userChoice;
      installPrompt = null;
      if (c.outcome === "accepted") UI.toast("EduTrack installed.");
    } else
      UI.dialog(
        "Install EduTrack",
        `<div class="iconbox yellow">${icon("download")}</div><p class="help-text section-gap">Keep your school workspace one tap away. The app shell and demo campus are available offline after the first visit.</p><div class="install-guide section-gap"><b>Android / Chrome</b><br>Open the browser menu and choose <b>Install app</b> or <b>Add to Home screen</b>.<br><br><b>iPhone / iPad</b><br>Open this page in Safari, tap <b>Share</b>, then <b>Add to Home Screen</b>.<br><br>Live school records are never cached on shared devices.</div>`,
      );
    const installIcon = $('.dialog-body > .iconbox.yellow');
    if (installIcon && db?.settings.logo) installIcon.outerHTML = `<img class="install-school-logo" alt="School logo" src="${E(db.settings.logo)}">`;
  },
});
document.addEventListener("click", async (e) => {
  const x = e.target.closest("[data-act]");
  if (!x) return;
  try {
    const a = x.dataset.act;
    if(['password','settingsTab','bankAdd','bankRemove','addFeeItem','dbForm','removeDB','schoolLinks','addStaff','assignTeacher','removeTeacher','refreshActivity'].includes(a)&&!manageAccess())throw Error('Administrator sign-in required.');
    await actions[a]?.(x.dataset.arg ? JSON.parse(x.dataset.arg) : null, x);
  } catch (err) {
    UI.toast(err.message || "Action failed.", true);
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "campus-switch")
    actions
      .switchDB(e.target.value)
      .catch((err) => UI.toast(err.message, true));
});
window.addEventListener("beforeunload", (e) => {
  if (dirty || $('.modal-back[data-changed="1"]')) {
    e.preventDefault();
    e.returnValue = "";
  }
});
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installPrompt = e;
});
function setConnection(state) {
  connection = state;
  const badge = $('.topbar .status');
  if (badge) { badge.textContent = state; badge.classList.toggle('error', state !== 'Connected'); }
}
window.addEventListener('online', () => {
  document.body.removeAttribute('data-offline-shell');
  if (isDemo()) setConnection('Connected');
  else if (session) API.request('init', {}, false).catch(() => setConnection('Error'));
});
window.addEventListener('offline', () => setConnection('Offline'));
function download(name, content, type = "text/plain") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
async function imageData(file, current = "") {
  if (!file?.size) return current;
  insist(
    /^image\/(png|jpeg|webp)$/.test(file.type),
    "Upload a PNG, JPG or WebP image.",
  );
  insist(file.size < 8e6, "Choose an image smaller than 8 MB.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 420 / Math.max(bitmap.width, bitmap.height)),
    c = document.createElement("canvas");
  c.width = Math.max(1, bitmap.width * scale);
  c.height = Math.max(1, bitmap.height * scale);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close();
  return c.toDataURL("image/jpeg", 0.72);
}
