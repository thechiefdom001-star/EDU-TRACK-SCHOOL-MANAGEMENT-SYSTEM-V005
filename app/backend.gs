/* EduTrack standalone Google Apps Script backend. Copy this ENTIRE file into Code.gs.
 * Setup, seed data and model helpers are bundled together; no HTML or library imports.
 * Apps Script has no Web Crypto SubtleCrypto: Utilities.computeDigest is
 * the supported server-side SHA-256 implementation. Credentials are salted.
 * Every response is authorized on the server, independently of the browser.
 */
const TABLES = {
  students: "Students",
  subjects: "Subjects",
  marks: "Marks",
  payments: "Payments",
  events: "Events",
  timetable: "Timetable",
  exams:'Exams',payroll:'Payroll',employees:'Employees',
};
const SHEETS = [
  "Settings",
  "Students",
  "Subjects",
  "Marks",
  "Fees",
  "Payments",
  "Timetable",
  "Calendar",
  "Events",
  "Pathways",
  "Users",
  "DbConfig",
  "Activity",
  'Exams','Payroll','Employees',
];
function book_() {
  const props = PropertiesService.getScriptProperties(),
    id = props.getProperty("EDU_SHEET_ID");
  if (id) return SpreadsheetApp.openById(id);
  const s = SpreadsheetApp.getActiveSpreadsheet();
  if (!s)
    throw Error(
      "Run setupEduTrack from a spreadsheet-bound Apps Script project first.",
    );
  props.setProperty("EDU_SHEET_ID", s.getId());
  return s;
}
function digest_(v) {
  return Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(v),
    Utilities.Charset.UTF_8,
  )
    .map((b) => ("0" + ((b + 256) % 256).toString(16)).slice(-2))
    .join("");
}
function secret_(password, salt) {
  return digest_(salt + ":" + password);
}
function safeEqual_(a, b) {
  const x = String(a),
    y = String(b);
  let v = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++)
    v |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  return v === 0;
}
function rows_(sheet) {
  const n = sheet.getLastRow();
  if (n < 2) return [];
  return sheet
    .getRange(2, 1, n - 1, Math.max(2, sheet.getLastColumn()))
    .getValues()
    .filter((r) => r[0] && r[1])
    .map((r) => {
      const chunks = r
        .slice(1)
        .filter((x) => x !== "")
        .map((x) => String(x).slice(1));
      return JSON.parse(chunks.join(""));
    });
}
function put_(sheet, rows) {
  const old = sheet.getLastRow(),
    oldCols = Math.max(2, sheet.getLastColumn());
  const data = rows.map((r, i) => {
    const s = JSON.stringify(r),
      parts = [];
    for (let j = 0; j < s.length; j += 38000)
      parts.push("~" + s.slice(j, j + 38000));
    return [
      "id:" +
        String(r.id || ("studentId" in r && "exam" in r ? markKey(r) : i)),
      ...parts,
    ];
  });
  const width = Math.max(2, ...data.map((r) => r.length));
  if (width > sheet.getMaxColumns())
    sheet.insertColumnsAfter(
      sheet.getMaxColumns(),
      width - sheet.getMaxColumns(),
    );
  if (data.length + 1 > sheet.getMaxRows())
    sheet.insertRowsAfter(
      sheet.getMaxRows(),
      data.length + 1 - sheet.getMaxRows(),
    );
  if (data.length) {
    data.forEach((r) => {
      while (r.length < width) r.push("");
    });
    sheet.getRange(2, 1, data.length, width).setValues(data);
  }
  if (old > data.length + 1)
    sheet
      .getRange(data.length + 2, 1, old - data.length - 1, oldCols)
      .clearContent();
  if (oldCols > width && data.length)
    sheet.getRange(2, width + 1, data.length, oldCols - width).clearContent();
}
function setupEduTrack() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    return initialize_(book_());
  } finally {
    lock.releaseLock();
  }
}
function initialize_(ss) {
  SHEETS.forEach((n) => {
    let sh = ss.getSheetByName(n);
    if (!sh) sh = ss.insertSheet(n);
    if (!sh.getLastRow()) {
      sh.getRange(1, 1, 1, 2).setValues([["Record ID", "JSON data (chunked)"]]);
      sh.setFrozenRows(1);
      sh.getRange("A1:B1").setFontWeight("bold").setBackground("#f8df81");
    }
  });
  const config = ss.getSheetByName("Settings");
  if (config.getLastRow() < 2) {
    const db = makeSeed(42),
      salt = Utilities.getUuid() + Utilities.getUuid();
    put_(config, [
      { id: "profile", value: db.settings },
      {
        id: "auth",
        username: "admin",
        salt,
        hash: secret_("admin123", salt),
        forceChange: true,
      },
    ]);
    Object.keys(TABLES).forEach((k) =>
      put_(ss.getSheetByName(TABLES[k]), db[k]),
    );
    derived_(ss, db, ["students", "settings", "payments"]);
    SpreadsheetApp.flush();
  }
  return { initialized: true, sheets: SHEETS.length };
}
function data_(ss, cfg = rows_(ss.getSheetByName('Settings')), keys = Object.keys(TABLES), withUsers = true) {
  const d = { settings: cfg.find((x) => x.id === "profile").value };
  keys.forEach(
    (k) => (d[k] = rows_(ss.getSheetByName(TABLES[k]))),
  );
  if (withUsers) d.users = rows_(ss.getSheetByName('Users')).concat(teacherAccounts_(cfg));
  return d;
}
function teacherAccounts_(cfg) {
  return cfg.filter(x=>['Teacher',CLERK].includes(x.role)).map(({id,name,username,role,assignments=[]})=>({id,name,username,role,assignments}));
}
function audit_(ss,s,action,detail){
  const sheet=ss.getSheetByName('Activity'),row={id:Utilities.getUuid(),time:new Date().toISOString(),actor:s.name,actorId:s.teacherId||s.studentId||'admin',role:s.role,action,detail:String(detail||action).slice(0,4000)};
  const n=sheet.getLastRow()+1;if(n>sheet.getMaxRows())sheet.insertRowsAfter(sheet.getMaxRows(),100);
  sheet.getRange(n,1,1,2).setValues([['id:'+row.id,'~'+JSON.stringify(row)]]);return row;
}
function derived_(ss, d, keys, periodChanged = true, termsChanged = true) {
  if (keys.includes('students') || keys.includes('payments') || (keys.includes('settings') && periodChanged)) {
    const total = {};
    d.payments
      .filter(
        (p) => +p.year === +d.settings.year && +p.term === +d.settings.term,
      )
      .forEach(
        (p) => (total[p.studentId] = (total[p.studentId] || 0) + p.amount),
      );
    put_(
      ss.getSheetByName("Fees"),
      d.students.map((s) => ({
        id: s.id,
        grade: s.grade,
        year: d.settings.year,
        term: d.settings.term,
        payable: studentCharge(s,d.settings),
        items: studentFeePlan(s,d.settings)?.items||[],
        annualPayable: studentCharge(s,d.settings,d.settings.year,'year'),
        paid: total[s.id] || 0,
        balance: studentCharge(s,d.settings) - (total[s.id] || 0),
      })),
    );
  }
  if (keys.includes("settings") && termsChanged)
    put_(
      ss.getSheetByName("Calendar"),
      d.settings.terms.map((t, i) => ({
        ...t,
        id: "term" + (i + 1),
        term: i + 1,
        year: d.settings.year,
      })),
    );
  if (keys.includes("students")) {
    put_(
      ss.getSheetByName("Pathways"),
      d.students
        .filter((s) => s.pathway)
        .map((s) => ({
          id: s.id,
          pathway: s.pathway,
          track: s.track,
          grade: s.grade,
        })),
    );
    put_(ss.getSheetByName("Users"), [
      { id: "admin", role: "Admin", name: d.settings.adminName },
      ...d.students
        .filter((s) => s.status === "Active")
        .map((s) => ({ id: s.id, role: "Student / Parent", name: s.name })),
    ]);
  }
}
function readSession_(token) {
  if (!token || typeof token !== "string" || token.length > 160) return null;
  const raw = CacheService.getScriptCache().get("ses:" + digest_(token));
  if (!raw) return null;
  const s = JSON.parse(raw);
  return s.expiry > Date.now() ? s : null;
}
function sessionKey_(t) {
  return "ses:" + digest_(t);
}
function only_(ok, m, code) {
  if (!ok) {
    const e = Error(m);
    e.code = code || "VALIDATION";
    throw e;
  }
}
function login_(ss, p) {
  const role = text(p.role),
    user = text(p.username, 140).toLowerCase(),
    pass = String(p.password || "");
  only_(
    ["Admin", "Teacher", CLERK, "Student", "Parent"].includes(role) && user && pass.length <= 256,
    "Invalid login.",
  );
  const cache = CacheService.getScriptCache(),
    key = "attempt:" + digest_(role + ":" + user),
    count = +(cache.get(key) || 0);
  only_(
    count < 8,
    "Too many login attempts. Try again in 15 minutes.",
    "RATE_LIMIT",
  );
  let s = null;
  if (role === "Admin") {
    const cfg = rows_(ss.getSheetByName("Settings")),
      auth = cfg.find((x) => x.id === "auth");
    if (
      user === auth.username.toLowerCase() &&
      safeEqual_(secret_(pass, auth.salt), auth.hash)
    )
      s = {
        role,
        name: cfg.find((x) => x.id === "profile").value.adminName,
        forceChange: auth.forceChange,
        authVersion: auth.version || 0,
      };
  } else if (['Teacher',CLERK].includes(role)) {
    const account = rows_(ss.getSheetByName('Settings')).find(x=>x.role===role && x.username===user);
    if (account && safeEqual_(secret_(pass,account.salt),account.hash)) s={role,name:account.name,teacherId:account.id};
  } else {
    const r = rows_(ss.getSheetByName("Students")).find(
      (x) =>
        x.name.toLowerCase() === user &&
        safeEqual_(x.admission, pass) &&
        x.status === "Active",
    );
    if (r)
      s = {
        role,
        name: r.name,
        studentId: r.id,
        credentialVersion: digest_(r.name + "|" + r.admission),
      };
  }
  if (!s) {
    cache.put(key, String(count + 1), 900);
    throw Error("Incorrect username or password.");
  }
  cache.remove(key);
  const token =
    Utilities.getUuid().replace(/-/g, "") +
    Utilities.getUuid().replace(/-/g, "");
  s.expiry = Date.now() + 6 * 3600000;
  cache.put(sessionKey_(token), JSON.stringify(s), 21600);
  return { ...s, token };
}
function privateData_(db, s, staff) {
  if (s.role === "Admin") return db;
  if (s.role === 'Teacher') return teacherView(db,staff?.assignments||[]);
  if (s.role === CLERK) return clerkView(db);
  const st = db.students.find((x) => x.id === s.studentId);
  only_(
    st &&
      st.status === "Active" &&
      digest_(st.name + "|" + st.admission) === s.credentialVersion,
    "Student access has expired.",
    "AUTH",
  );
  const summary = schoolSummary(db, db.settings.year),
    ranks = {};
  const periods = new Set(
    db.marks
      .filter((m) => m.studentId === st.id)
      .map((m) => [m.year, m.term, m.exam].join("|")),
  );
  db.marks.filter(m=>m.studentId===st.id && TERM_EXAMS.includes(m.exam)).forEach(m=>periods.add([m.year,m.term,'combined'].join('|')));
  periods.forEach((key) => {
    const a = key.split("|"),
      r = academicRows(db, {
        grade: st.grade,
        year: a[0],
        term: a[1],
        exam: a[2],
      }).find((x) => x.student.id === st.id);
    if (r) ranks[key] = r.rank;
    const yearly = a[0] + "|year|" + a[2];
    if (!ranks[yearly]) {
      const yr = academicRows(db, {
        grade: st.grade,
        year: a[0],
        exam: a[2],
      }).find((x) => x.student.id === st.id);
      if (yr) ranks[yearly] = yr.rank;
    }
  });
  return {
    settings: db.settings,
    students: [st],
    marks: db.marks.filter((m) => m.studentId === st.id),
    payments: db.payments.filter((m) => m.studentId === st.id),
    timetable:
      s.role === "Parent"
        ? []
        : db.timetable.filter((t) => t.grade === st.grade),
    subjects: db.subjects,
    events: db.events,
    users: [],
    summary,
    ranks,
  };
}
const READ_ACTIONS = [
  "init",
  "snapshot",
  "getSettings",
  "listStudents",
  "listSubjects",
  "getMarklist",
  "getAnalysis",
  "getFees",
  "getCalendar",
  "getDbList",
  "getTimetable",
  'feeReminders',
  "getActivities",
];
function route_(q, method) {
  const action = String(q.action || "init"),
    p = q.payload || {};
  only_(
    READ_ACTIONS.includes(action) || method === "POST",
    "Writes and credentials require POST.",
  );
  const ss = book_(),
    lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    if (
      !ss.getSheetByName("Settings") ||
      SHEETS.some((n) => !ss.getSheetByName(n)) ||
      ss.getSheetByName("Settings").getLastRow() < 2
    )
      initialize_(ss);
    if (action === "init")
      return { ready: true, service: "EduTrack", schema: 1 };
    if (action === "login") {const login=login_(ss,p);if(['Teacher',CLERK,'Admin'].includes(login.role))audit_(ss,login,'login','Signed in');return login;}
    const s = readSession_(q.token);
    only_(s, "Your session expired. Please sign in.", "AUTH");
    const cache = CacheService.getScriptCache();
    if (action === "logout") {
      if(['Teacher',CLERK,'Admin'].includes(s.role))audit_(ss,s,'logout','Signed out');
      cache.remove(sessionKey_(q.token));
      return { signedOut: true };
    }
    const cfg = rows_(ss.getSheetByName("Settings")),
      auth = cfg.find((x) => x.id === "auth");
    const staff=cfg.find(x=>x.role===s.role && x.id===s.teacherId);
    if (['Teacher',CLERK].includes(s.role)) only_(staff,'Staff access has been revoked.','AUTH');
    if(action==='recordActivity') {
      const pages=['dashboard','marks','marklists','analysis','reports','calendar','performance','timetable','fees','collection','reminders','exams','payroll','p9'];
      only_(staff && ['view','print'].includes(p.kind) && pages.includes(p.page),'Invalid staff activity.');
      audit_(ss,s,p.kind,(p.kind==='print'?'Requested print: ':'Viewed ')+p.page);return {recorded:true};
    }
    if (s.role === "Admin")
      only_(
        (s.authVersion || 0) === (auth.version || 0),
        "Credentials changed. Please sign in again.",
        "AUTH",
      );
    if (action === "resetPassword") {
      only_(s.role === "Admin", "Administrator access required.", "FORBIDDEN");
      only_(
        typeof p.password === "string" &&
          p.password.length >= 10 &&
          p.password.length <= 256 &&
          p.password !== "admin123",
        "Use a password of 10–256 characters.",
      );
      only_(
        safeEqual_(secret_(p.current, auth.salt), auth.hash),
        "Current password is incorrect.",
      );
      only_(
        /^[a-zA-Z0-9_.@-]{3,80}$/.test(p.username),
        "Use a valid admin username (3–80 characters).",
      );
      auth.username = p.username;
      auth.salt = Utilities.getUuid() + Utilities.getUuid();
      auth.hash = secret_(p.password, auth.salt);
      auth.forceChange = false;
      auth.version = (auth.version || 0) + 1;
      put_(ss.getSheetByName("Settings"), cfg);
      s.authVersion = auth.version;
      s.forceChange = false;
      cache.put(
        sessionKey_(q.token),
        JSON.stringify(s),
        Math.max(
          1,
          Math.min(21600, Math.floor((s.expiry - Date.now()) / 1000)),
        ),
      );
      return { updated: true };
    }
    only_(
      !s.forceChange,
      "Change your initial administrator password first.",
      "PASSWORD_CHANGE",
    );
    if(action==='getActivities'){only_(s.role==='Admin','Administrator access required.','FORBIDDEN');return rows_(ss.getSheetByName('Activity')).reverse();}
    if(action==='feeReminders'){
      only_(s.role==='Admin'||s.role===CLERK,'Finance access required.','FORBIDDEN');
      const ledger=data_(ss,cfg,['students','payments'],false),profile=ledger.settings;
      return {settings:{school:profile.school,year:profile.year,term:profile.term,phone:profile.phone,feeMap:profile.feeMap},students:ledger.students.map(({id,name,grade,guardian,phone,payable,feePlans})=>({id,name,grade,guardian,phone,payable,feePlans})),payments:ledger.payments.filter(p=>+p.year===+profile.year&&+p.term===+profile.term).map(({studentId,amount,year,term})=>({studentId,amount,year,term}))};
    }
    if (READ_ACTIONS.includes(action)) {
      if(s.role===CLERK)only_(['snapshot','listStudents','getSettings','getFees'].includes(action),'Finance access only.','FORBIDDEN');
      const db = data_(ss,cfg);
      const visible = privateData_(db, s, staff);
      if(s.role==='Teacher')only_(!['getFees','getDbList'].includes(action),'Teaching access only.','FORBIDDEN');
      if(s.role===CLERK)only_(action!=='getDbList','Finance access only.','FORBIDDEN');
      if(['Teacher',CLERK].includes(s.role))audit_(ss,s,action,action==='snapshot'?'Opened assigned workspace':`Read ${action.replace(/^(list|get)/,'')}`);
      switch (action) {
        case "snapshot":
          if(s.role==='Admin')visible.activities=rows_(ss.getSheetByName('Activity')).reverse();
          return visible;
        case "getSettings":
          return visible.settings;
        case "listStudents":
          return visible.students;
        case "listSubjects":
          return visible.subjects;
        case "getMarklist":
          return academicRows(visible, p);
        case "getAnalysis":
          return s.role === "Admin"
            ? schoolSummary(db, +(p.year || db.settings.year))
            : visible.summary;
        case "getFees":
          only_(s.role !== 'Teacher','Finance records are not available to teachers.','FORBIDDEN');
          if(p.year!==undefined||p.term!==undefined){
            const year=+(p.year??db.settings.year),term=p.term==='year'?'year':+(p.term??db.settings.term);
            only_(Number.isInteger(year)&&year>=2000&&year<=2100&&(term==='year'||[1,2,3].includes(term)),'Invalid fee period.');
            const payments=visible.payments.filter(x=>+x.year===year&&(term==='year'||+x.term===term)),paid=new Map();
            for(const x of payments)paid.set(x.studentId,(paid.get(x.studentId)||0)+x.amount);
            return {payments,fees:visible.students.map(st=>{const payable=studentCharge(st,db.settings,year,term),received=paid.get(st.id)||0;return {id:st.id,grade:st.grade,year,term,payable,paid:received,balance:payable-received,plans:(term==='year'?[1,2,3]:[term]).map(t=>({term:t,plan:studentFeePlan(st,db.settings,year,t)}))}})};
          }
          return {
            fees: rows_(ss.getSheetByName("Fees")).filter(
              (x) => s.role === "Admin" || s.role === CLERK || x.id === s.studentId,
            ),
            payments: visible.payments,
          };
        case "getCalendar":
          return { terms: visible.settings.terms, events: visible.events };
        case "getTimetable":
          return visible.timetable;
        case "getDbList":
          only_(
            s.role === "Admin",
            "Administrator access required.",
            "FORBIDDEN",
          );
          return rows_(ss.getSheetByName("DbConfig"));
      }
    }
    only_(allowStaffWrite(s.role,action), "Your account cannot perform this action.", "FORBIDDEN");
    const key = "req:" + digest_(q.token + ":" + String(q.requestId || ""));
    if (q.requestId && cache.get(key)) return { saved: true, replayed: true };
    let changes = {};
    let detail=activityDescription(action==='saveMarks'||action==='deleteMarks'||action==='savePayment'?'record':action,p,{});
    if (['addTeacher','addClerk','removeTeacher','assignTeacher'].includes(action)) {
      const index=cfg.findIndex(x=>['Teacher',CLERK].includes(x.role) && x.id===p.id);
      if(action==='assignTeacher'){
        only_(index>=0 && cfg[index].role==='Teacher','Teacher not found.');
        only_(!('previous' in p)||JSON.stringify(cfg[index].assignments||[])===JSON.stringify(p.previous),'Assignments changed in another session. Reload before editing.','CONFLICT');
        const assignments=checkAssignments(p.assignments,data_(ss,cfg,['subjects'],false));
        cfg[index].assignments=assignments;detail+=` · ${cfg[index].name} · ${assignments.length} subject assignments across ${new Set(assignments.map(a=>a.grade)).size} classes`;
      } else if(action==='addTeacher'||action==='addClerk') {
        const username=text(p.username,80).toLowerCase(), name=text(p.name,100), password=String(p.password||'');
        only_(name && /^[a-z0-9_.@-]{3,80}$/.test(username) && password.length>=10 && password.length<=256,'Enter a name, valid username and a password of 10–256 characters.');
        only_(!cfg.some(x=>x.username?.toLowerCase()===username),'Username already exists.');
        const salt=Utilities.getUuid()+Utilities.getUuid();
        const role=action==='addClerk'?CLERK:'Teacher';
        cfg.push({id:'staff:'+Utilities.getUuid(),role,name,username,salt,hash:secret_(password,salt),assignments:role==='Teacher'?checkAssignments(p.assignments||[],data_(ss,cfg,['subjects'],false)):[]});detail+=' · '+name;
      } else { only_(index>=0,'Teacher account not found.'); cfg.splice(index,1); }
      put_(ss.getSheetByName('Settings'),cfg);
      changes.teachers=teacherAccounts_(cfg);
    } else if (action === "saveDbList") {
      only_(
        Array.isArray(p.databases) && p.databases.length <= 30,
        "Invalid database registry.",
      );
      put_(
        ss.getSheetByName("DbConfig"),
        p.databases.map((c) => {
          only_(
            /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(
              c.url,
            ),
            "Invalid deployment URL.",
          );
          return { id: text(c.id), name: text(c.name), url: c.url };
        }),
      );
    } else {
      const current=cfg.find(x=>x.id==='profile').value;
      const periodChanged=action==='saveSettings' && (('year' in p && +p.year!==+current.year) || ('term' in p && +p.term!==+current.term));
      const needs={saveStudent:['students','payments'],deleteStudent:['students','marks','payments'],saveSubject:['subjects'],deleteSubject:['subjects','marks'],saveMarks:['students','subjects','marks'],deleteMarks:['students','subjects','marks'],savePayment:['students','payments'],saveEvent:['events'],deleteEvent:['events'],saveTimetable:['timetable','subjects'],savePathway:['students','payments'],saveSettings:periodChanged?['students','payments']:[]};
      Object.assign(needs,{saveExam:['exams','subjects'],deleteExam:['exams','subjects'],saveScheme:['exams'],savePayslip:['payroll','employees'],deletePayslip:['payroll'],saveEmployee:['employees','payroll'],generatePayslips:['employees','payroll']});
      only_(Object.prototype.hasOwnProperty.call(needs,action),'Unsupported operation.');
      const db=data_(ss,cfg,needs[action],false), before={};
      if(s.role==='Teacher')(['saveExam','deleteExam','saveScheme'].includes(action)?checkExamWrite:checkTeacherMarks)(db,staff.assignments||[],action,p);
      if(action==='saveScheme')p.author=s.name;
      if(s.role===CLERK)p.receivedBy=s.name;
      needs[action].forEach(k=>before[k]=db[k].slice());
      const keys = changeData(db, action, p);
      detail=activityDescription(action,p,db);
      keys.forEach((k) => {
        if (k === "settings") {
          cfg.find((x) => x.id === "profile").value = db.settings;
          put_(ss.getSheetByName("Settings"), cfg);
          changes.settings=db.settings;
        } else changes[k]=writeChanges_(ss.getSheetByName(TABLES[k]),before[k],db[k],k);
      });
      derived_(ss, db, keys, periodChanged, Boolean(p.terms || periodChanged));
    }
    const activity=audit_(ss,s,action,detail);if(s.role==='Admin')changes.activity=activity;
    SpreadsheetApp.flush();
    if (q.requestId) cache.put(key, "1", 1800);
    return { saved: true, changes };
  } finally {
    lock.releaseLock();
  }
}
// Update contiguous changed rows in batches; fall back to one bulk write for fragmented edits.
function writeChanges_(sheet, before, after, collection) {
  const key=r=>collection==='marks'?markKey(r):r.id;
  const old=new Map(before.map((r,i)=>[key(r),{r,i}])), present=new Set(after.map(key));
  const remove=before.filter(r=>!present.has(key(r))).map(key), upsert=after.filter(r=>old.get(key(r))?.r!==r);
  let next=before.length;
  const changes=upsert.map(r=>({r,i:old.get(key(r))?.i ?? next++})).sort((a,b)=>a.i-b.i);
  const groups=[];
  changes.forEach(c=>{const last=groups[groups.length-1];if(last && last.i+last.rows.length===c.i)last.rows.push(c.r);else groups.push({i:c.i,rows:[c.r]})});
  if(remove.length || groups.length>6) put_(sheet,after);
  else if(groups.length) {
    const max=sheet.getMaxRows();if(next+1>max)sheet.insertRowsAfter(max,next+1-max);
    const existing=Math.max(2,sheet.getLastColumn());
    groups.forEach(g=>{const values=g.rows.map(r=>{const data=JSON.stringify(r),row=['id:'+key(r)];for(let i=0;i<data.length;i+=38000)row.push('~'+data.slice(i,i+38000));return row});
      const width=Math.max(existing,...values.map(row=>row.length)), maxCols=sheet.getMaxColumns();
      if(width>maxCols)sheet.insertColumnsAfter(maxCols,width-maxCols);
      values.forEach(row=>{while(row.length<width)row.push('')});
      sheet.getRange(g.i+2,1,values.length,width).setValues(values);
    });
  }
  return {upsert,remove};
}
function respond_(e, method) {
  let cb = "",
    result;
  try {
    const params = (e && e.parameter) || {},
      raw = (e && e.postData && e.postData.contents) || "";
    only_(raw.length <= 2000000, "Request body exceeds 2 MB.");
    const q =
      method === "POST" && raw
        ? JSON.parse(raw)
        : {
            action: params.action || "init",
            token: params.token,
            payload: params.payload ? JSON.parse(params.payload) : {},
          };
    cb = String(params.callback || "");
    only_(
      !cb ||
        (/^eduCb[A-Za-z0-9]{8,80}$/.test(cb) &&
          method === "GET" &&
          READ_ACTIONS.includes(q.action)),
      "Invalid JSONP callback.",
    );
    result = { ok: true, data: route_(q, method) };
  } catch (err) {
    result = {
      ok: false,
      error: {
        code: err.code || "REQUEST_ERROR",
        message: String(err.message || "Request failed.").slice(0, 350),
      },
    };
  }
  const json = JSON.stringify(result)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  const jsonp = cb && /^eduCb[A-Za-z0-9]{8,80}$/.test(cb) && method === "GET";
  return ContentService.createTextOutput(
    jsonp ? cb + "(" + json + ");" : json,
  ).setMimeType(
    jsonp ? ContentService.MimeType.JAVASCRIPT : ContentService.MimeType.JSON,
  );
}
function doGet(e) {
  return respond_(e, "GET");
}
function doPost(e) {
  return respond_(e, "POST");
}
/* === Bundled model and seed helpers (generated) === */
/* Shared, deterministic academic model. Also embedded in Code.gs. */
const TERM_EXAMS = ['Opener', 'Mid', 'End']; // Existing stored IDs stay compatible.
const EXAM_NAMES = {Opener:'Opener', Mid:'Midterm', End:'End Term', Assessment:'Assessment'};
const GRADES = [
  "PP1",
  "PP2",
  ...Array.from({ length: 12 }, (_, i) => "Grade " + (i + 1)),
];
const PATHS = {
  STEM: {
    tracks: ["Pure Sciences", "Applied Sciences", "Technical Studies"],
    careers: "Science, medicine, engineering, agriculture and technology.",
  },
  "Social Sciences": {
    tracks: ["Humanities & Business Studies", "Languages & Literature"],
    careers: "Law, business, diplomacy, education and communication.",
  },
  "Arts & Sports Science": {
    tracks: [
      "Performing Arts",
      "Visual Arts",
      "Applied Arts",
      "Sports Science",
    ],
    careers: "Theatre, design, media, coaching and sports medicine.",
  },
};
const SUBJECT_NAMES = [
  "English",
  "Kiswahili",
  "Mathematics",
  "Integrated Science",
  "Social Studies",
  "Religious Education",
  "Creative Arts",
  "Agriculture",
  "Pre-Technical Studies",
  "Physics",
  "Chemistry",
  "Biology",
  "Computer Science",
  "ICT",
  "Foods & Nutrition",
  "Aviation",
  "Building Technology",
  "Electrical Technology",
  "Mechanical Technology",
  "History",
  "Geography",
  "Business Studies",
  "Kenyan Sign Language",
  "French",
  "German",
  "Arabic",
  "Music",
  "Dance",
  "Theatre",
  "Fine Art",
  "Media Studies",
  "Creative Writing",
  "Physical Education",
  "Human Physiology & Nutrition",
  "Sports Disciplines",
];
const SCALE = [
  [90, "EE1", 8],
  [75, "EE2", 7],
  [58, "ME1", 6],
  [41, "ME2", 5],
  [31, "AE1", 4],
  [21, "AE2", 3],
  [11, "BE1", 2],
  [1, "BE2", 1],
];
const LEVELS=['Pre-School','Primary','Junior','Senior'];
const CLERK='Accounts clerk';
const offeredPaths=s=>s.pathways || Object.keys(PATHS);
function subjectPaths(sub) {
  if(Array.isArray(sub.pathways)) return sub.pathways;
  const n=SUBJECT_NAMES.indexOf(sub.name),keys=Object.keys(PATHS);
  if(sub.level==='All levels') return keys;
  if(n===7 || (n>=9 && n<=18)) return [keys[0]];
  if(n===5 || (n>=19 && n<=25)) return [keys[1]];
  if(n===6 || n>=26) return [keys[2]];
  return sub.level==='Senior'?keys:[];
}
function subjectFits(sub,grade,pathway,settings){
  if(!sub || !GRADES.includes(grade))return false;
  const level=schoolLevel(grade);
  if(level==='Senior')return offeredPaths(settings).includes(pathway) && subjectPaths(sub).includes(pathway);
  return sub.level==='All levels' || sub.level===level || (sub.level==='Primary & Junior' && ['Primary','Junior'].includes(level));
}
function scopeMatches(a,student,subject){return !!student && a.grade===student.grade && (!subject || a.subject===subject) && (schoolLevel(student.grade)!=='Senior' || a.pathway===student.pathway) && (!a.stream || a.stream===student.stream)}
function checkAssignments(rows,db){
  insist(Array.isArray(rows) && rows.length<=300,'Invalid teaching assignments.');
  const result=[],seen=new Set(),subjects=new Map(db.subjects.map(s=>[s.id,s]));
  for(const r of rows){insist(r && typeof r==='object','Invalid class and subject assignment.');const a={grade:text(r.grade),subject:text(r.subject),pathway:schoolLevel(r.grade)==='Senior'?text(r.pathway):'',stream:text(r.stream)};
    insist(subjectFits(subjects.get(a.subject),a.grade,a.pathway,db.settings),'Choose a subject offered for this class and pathway.');
    const key=JSON.stringify(a);if(!seen.has(key)){result.push(a);seen.add(key)}
  }return result;
}
function allowStaffWrite(role,action){return role==='Admin'||(role==='Teacher'&&['saveMarks','deleteMarks','saveExam','deleteExam','saveScheme'].includes(action))||(role===CLERK&&['savePayment','savePayslip','deletePayslip','generatePayslips'].includes(action))}
function checkTeacherMarks(db,assignments,action,p){
  insist(['saveMarks','deleteMarks'].includes(action)&&Array.isArray(p.rows)&&p.rows.length>0,'Teacher access is limited to assigned results.');
  const students=new Map(db.students.map(s=>[s.id,s]));
  p.rows.forEach(r=>{const st=students.get(r.studentId),sub=db.subjects.find(s=>s.id===r.subject);
    insist(st && subjectFits(sub,st.grade,st.pathway,db.settings) && assignments.some(a=>scopeMatches(a,st,r.subject)),'This student, class or subject is outside your teaching assignment.');
    if(action==='deleteMarks')insist(db.marks.some(m=>markKey(m)===markKey(r)),'This result no longer exists.');
  });
}
function activityDescription(action,p,db){
  if(['saveMarks','deleteMarks'].includes(action)){const names=[...new Set(p.rows.map(m=>db.subjects.find(x=>x.id===m.subject)?.name||m.subject))];const grades=[...new Set(p.rows.map(m=>db.students.find(x=>x.id===m.studentId)?.grade))];return `${action==='saveMarks'?'Saved':'Deleted'} ${p.rows.length} result${p.rows.length===1?'':'s'} · ${grades.join(', ')} · ${names.join(', ')} · Term ${p.rows[0].term}, ${p.rows[0].year}`;}
  if(action==='savePayment')return `Recorded KSh ${Number(p.amount).toLocaleString('en-KE')} · ${db.students.find(s=>s.id===p.studentId)?.name||'student'} · ${p.method} · ${p.ref}`;
  return ({login:'Signed in',logout:'Signed out',snapshot:'Opened school records',saveStudent:'Saved student profile',saveSubject:'Saved subject',saveSettings:'Updated school settings',savePathway:'Enrolled student in senior school',addTeacher:'Created teacher account',addClerk:'Created accounts clerk account',assignTeacher:'Updated teaching assignments',removeTeacher:'Revoked staff access'})[action]||action.replace(/([A-Z])/g,' $1');
}
function gradeFromPercent(v) {
  if (v === null || v === "" || !Number.isFinite(+v) || v < 0 || v > 100)
    return "—";
  const g = SCALE.find((x) => v >= x[0]);
  return g ? g[1] : "NG";
}
function pointsFromPercent(v) {
  return (SCALE.find((x) => x[1] === gradeFromPercent(v)) || [0, "", 0])[2];
}
function levelFromCode(c) {
  return (
    {
      EE: "Exceeding expectations",
      ME: "Meeting expectations",
      AE: "Approaching expectations",
      BE: "Below expectations",
    }[String(c).slice(0, 2)] || "Not graded"
  );
}
function meanScore(v) {
  const a = v.filter((x) => x !== null && x !== "" && Number.isFinite(+x));
  return a.length ? a.reduce((s, x) => s + +x, 0) / a.length : 0;
}
function meanPoints(v) {
  return meanScore(v.map(pointsFromPercent));
}
function rankStudents(rows) {
  let prev,
    rank = 0;
  return rows
    .sort((a, b) => b.mean - a.mean)
    .map((r, i) => {
      if (prev !== r.mean) rank = i + 1;
      prev = r.mean;
      return { ...r, rank };
    });
}
function schoolLevel(g) {
  const i = GRADES.indexOf(g);
  return i < 2
    ? "Pre-School"
    : i < 8
      ? "Primary"
      : i < 11
        ? "Junior"
        : "Senior";
}
function feeFor(settings, grade) {
  return Object.values(settings.feeMap[grade] || {}).reduce(
    (a, b) => a + (+b || 0),
    0,
  );
}
const feeTermKey=(year,term)=>`${year}:${term}`;
const feeSum=items=>items.reduce((n,x)=>n+Math.round(Number(x.amount)*100),0)/100;
function studentFeePlan(student,settings,year=settings.year,term=settings.term){
  if(!student)return null;
  if(student.feePlans)return student.feePlans[feeTermKey(year,term)]||null;
  if(+year!==+settings.year || +term!==+settings.term)return null;
  // Preserve existing individually agreed charges until this learner gets an itemized plan.
  const rates=settings.feeMap?.[student.grade]||{},lines=Object.entries(rates).map(([name,amount])=>({name,amount:+amount}));
  return {grade:student.grade,items:feeSum(lines)===+student.payable?lines:[{name:'Previously agreed fee',amount:+student.payable||0}]};
}
function studentCharge(student,settings,year=settings.year,term=settings.term){
  if(term==='year')return [1,2,3].reduce((n,t)=>n+Math.round(studentCharge(student,settings,year,t)*100),0)/100;
  return feeSum(studentFeePlan(student,settings,year,term)?.items||[]);
}
function saveFeeChoices(record,previous,settings,choices){
  insist(Array.isArray(choices)&&choices.length<=90,'Invalid fee selection.');
  const plans={...(previous?.feePlans||{})},seen=new Set(),catalog=settings.feeMap[record.grade]||{};
  if(previous&&!previous.feePlans)plans[feeTermKey(settings.year,settings.term)]=studentFeePlan(previous,settings);
  for(const c of choices){
    insist(c&&Number.isInteger(+c.year)&&+c.year>=2000&&+c.year<=2100&&[1,2,3].includes(+c.term)&&Array.isArray(c.items),'Select a valid fee year and term.');
    const key=feeTermKey(c.year,c.term);insist(!seen.has(key),'Duplicate billing period.');seen.add(key);
    const old=plans[key]?.grade===record.grade?plans[key].items:[];
    const items=[...new Set(c.items)].map(name=>{insist(typeof name==='string'&&(old.some(x=>x.name===name)||Object.prototype.hasOwnProperty.call(catalog,name)),'A selected fee is unavailable for this class.');const amount=old.find(x=>x.name===name)?.amount??catalog[name];insist(Number.isFinite(+amount)&&+amount>=0,'Invalid class fee rate.');return {name,amount:Math.round(+amount*100)/100}});
    plans[key]={grade:record.grade,items};
  }
  record.feePlans=plans;record.payable=studentCharge(record,settings);
}
// Stable lesson IDs preserve all previously saved class timetables.
function bellSchedule(settings){return settings.bellSchedule||[
  {period:1,label:'Period 1',start:'08:00',end:'08:40'},{period:2,label:'Period 2',start:'08:40',end:'09:20'},
  {period:0,label:'Morning break',start:'09:20',end:'09:40'},{period:3,label:'Period 3',start:'09:40',end:'10:20'},
  {period:4,label:'Period 4',start:'10:20',end:'11:00'},{period:0,label:'Break',start:'11:00',end:'11:20'},
  {period:5,label:'Period 5',start:'11:20',end:'12:00'},{period:6,label:'Period 6',start:'12:00',end:'12:40'},
  {period:0,label:'Lunch',start:'12:40',end:'14:00'},{period:7,label:'Period 7',start:'14:00',end:'14:40'},
  {period:8,label:'Period 8',start:'14:40',end:'15:20'}]}
function checkedSchedule(rows){
  insist(Array.isArray(rows)&&rows.length>=8&&rows.length<=26,'Keep the eight teaching periods and up to eighteen breaks.');
  const ids=new Set(),clock=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
  const slots=rows.map(r=>{const period=Number(r.period),start=text(r.start,5),end=text(r.end,5),label=text(r.label,32);
    insist(label&&clock.test(start)&&clock.test(end)&&start<end,'Each slot needs a name and an end time after its start time.');
    insist(Number.isInteger(period)&&period>=0&&period<=8,'Invalid lesson period.');
    if(period){insist(!ids.has(period),'A teaching period occurs twice.');ids.add(period)}return {period,label,start,end};
  }).sort((a,b)=>a.start.localeCompare(b.start));
  insist(ids.size===8,'Keep all eight teaching periods to preserve existing lessons.');
  slots.forEach((r,i)=>insist(!i||slots[i-1].end<=r.start,'Overlapping time slots: '+(i?slots[i-1].label:'')+' and '+r.label+'. Adjust times before saving.'));
  return slots;
}
function markKey(m) {
  return [m.studentId, m.year, m.term, m.subject, m.exam].join("|");
}
function academicRows(db, f = {}) {
  const mm = db.marks.filter((m) =>
    Object.entries(f).every(
      ([k, v]) => !v || ['grade','level','pathway','subjects'].includes(k) || (k === 'exam' && v === 'combined' ? TERM_EXAMS.includes(m.exam) : String(m[k]) === String(v)),
    ),
  ).filter(m=>!Array.isArray(f.subjects)||f.subjects.includes(m.subject));
  const by = {};
  mm.forEach((m) => {
    (by[m.studentId] || (by[m.studentId] = [])).push(m);
  });
  return rankStudents(
    db.students
      .filter((s) => (!f.grade || s.grade === f.grade) && (!f.level||schoolLevel(s.grade)===f.level) && (!f.pathway||s.pathway===f.pathway) && by[s.id])
      .map((s) => {
        const marks = by[s.id],
          values = marks.filter((m) => m.score !== null).map((m) => m.score);
        return {
          student: s,
          marks,
          mean: meanScore(values),
          points: meanPoints(values),
          total: values.reduce((a, b) => a + b, 0),
        };
      }),
  );
}
function schoolAdminName(s){const n=String(s.adminName||'').trim();return !n||(n==='Alex Morgan'&&!s.adminNameConfigured)?'Admin':n}
function schoolFooterText(s,year=new Date().getFullYear()){const template=String(s.footerText||'© {year} {school} · {motto}');return template.replace(/\{(year|school|motto)\}/g,(_,k)=>String(k==='year'?year:s[k]||''))}
function makeSeed(n = 486, year = new Date().getFullYear(), seedDate = null) {
  const feeMap = {};
  GRADES.forEach(
    (g, i) =>
      (feeMap[g] = { Tuition: 9000 + i * 500, Activity: 1500, Resources: 750, Transport: 2500 + i*50, Boarding: 7000 + i*100 }),
  );
  const settings = {
    school: "Greenfield Academy",
    address: "P.O. Box 1248–00100, Nairobi, Kenya",
    phone: "+254 700 123 456",
    email: "office@greenfield.example",
    motto: "Learn today. Lead tomorrow.",
    year,
    term: 3,
    feeMap,
    logo: "",
    principalSign: "",
    accountantSign: "",
    grading: true,
    terms: [
      { start: year + "-01-06", end: year + "-04-03" },
      { start: year + "-05-04", end: year + "-07-31" },
      { start: year + "-08-24", end: year + "-12-04" },
    ],
    banks: [],
    paybill: "",
    accountFormat: "Student admission number",
    airtel: "",
    airtelName: "",
    adminName: "Admin",footerText:'© {year} {school} · {motto}',
  };
  const first = [
    "Amara",
    "Brian",
    "Faith",
    "Daniel",
    "Grace",
    "Ethan",
    "Aisha",
    "Samuel",
    "Zuri",
    "Isaac",
    "Chloe",
    "Joshua",
    "Neema",
    "Noah",
    "Leah",
    "Lucas",
    "Amani",
    "David",
    "Maya",
    "James",
    "Nia",
    "Caleb",
    "Ivy",
    "Ian",
    "Talia",
    "Joel",
    "Ava",
  ];
  const last = [
    "Mwangi",
    "Otieno",
    "Wanjiku",
    "Kiptoo",
    "Achieng",
    "Kamau",
    "Hassan",
    "Mutua",
    "Njoroge",
    "Okello",
    "Kariuki",
    "Wambui",
    "Omondi",
    "Maina",
    "Kipchoge",
    "Nyambura",
    "Kimani",
    "Odhiambo",
  ];
  const students = [],
    marks = [],
    payments = [],
    subjects = SUBJECT_NAMES.map((name, i) => ({
      id: "sub" + i,
      name,
      code: "SUB-" + String(i + 1).padStart(2, "0"),
      level: i < 3 ? "All levels" : i < 9 ? "Primary & Junior" : "Senior",
      teacher: ["J. Mwangi", "M. Otieno", "S. Kamau", "E. Mutua"][i % 4],
    }));
  for (let i = 0; i < n; i++) {
    const grade = GRADES[(i * 3 + 8) % 14],
      id = "s" + i,
      senior = schoolLevel(grade) === "Senior";
    students.push({
      id,
      admission: "GA-" + String(1001 + i),
      name:
        first[i % first.length] +
        " " +
        last[(Math.floor(i / first.length) + i) % last.length],
      gender: i % 2 ? "Male" : "Female",
      grade,
      stream: i % 2 ? "East" : "West",
      dob: year - (GRADES.indexOf(grade) + 4) + "-06-15",
      guardian:
        first[(i + 9) % first.length] +
        " " +
        last[(Math.floor(i / first.length) + i) % last.length],
      phone: "",
      email: "",
      portrait: "",
      status: "Active",
      payable: feeFor(settings, grade),
      pathway: senior ? "STEM" : "",
      track: senior ? "Pure Sciences" : "",
      joined: new Date(Date.UTC(year, 10, 18 - (i % 120)))
        .toISOString()
        .slice(0, 10),
    });
    const learner=students[students.length-1];
    saveFeeChoices(learner,null,settings,[1,2,3].map(term=>({year,term,items:['Tuition','Activity','Resources',...(i%3===1?['Transport']:i%3===2?['Boarding']:[])]})));
    payments.push({
      id: "p" + i,
      studentId: id,
      date: year + "-09-" + String((i % 27) + 1).padStart(2, "0"),
      year,
      term: 3,
      amount:
        Math.round((learner.payable * (0.55 + (i % 10) * 0.045)) / 50) *
        50,
      method: ["M-Pesa Paybill", "Bank", "Cash", "Airtel Money"][i % 4],
      ref: "GF" + String(862035 + i),
      receivedBy: "School accountant",
    });
    for (let y = year - 1; y <= year; y++)
      for (let t = 1; t <= 3; t++)
        for (let e = 0; e < 3; e++)
          for (let j = 0; j < 3; j++) {
            const pre = grade.startsWith("PP");
            const target =
              [57, 62, 67, 63, 71, 74, 69, 76, 81][(t - 1) * 3 + e] - (y < year ? 9 : 0);
            const val = Math.max(
              1,
              Math.min(99, target + ((i * 17 + j * 11 + t * 3) % 39) - 19),
            );
            marks.push({
              studentId: id,
              year: y,
              term: t,
              subject: "sub" + j,
              exam: TERM_EXAMS[e],
              score: pre ? null : val,
              descriptor: pre
                ? ["Developing", "Participating", "Confident"][i % 3]
                : "",
            });
          }
  }
  const today = seedDate ? new Date(seedDate+'T12:00:00Z') : new Date();
  const dateIn = (d) => {
    let a = new Date(today);
    a.setDate(a.getDate() + d);
    return a.toISOString().slice(0, 10);
  };
  return {
    settings,
    students,
    subjects,
    marks,
    payments,
    exams:[],payroll:[],employees:[],
    events: [
      {
        id: "ev1",
        title: "End-of-term assessments",
        date: dateIn(3),
        category: "Academic",
        description:
          "End-of-term assessments for all primary and secondary classes.",
      },
      {
        id: "ev2",
        title: "Parent–teacher meeting",
        date: dateIn(7),
        category: "Meeting",
        description: "Individual progress discussions with class teachers.",
      },
      {
        id: "ev3",
        title: "School sports day",
        date: dateIn(11),
        category: "Co-curricular",
        description: "Inter-house games and athletics on the school grounds.",
      },
    ],
    timetable: GRADES.flatMap((grade, g) => ['Mon','Tue','Wed','Thu','Fri'].flatMap((day, d) =>
      Array.from({length: 6}, (_, i) => {
        const sub = subjects[(i + d + g) % (g < 2 ? 3 : 9)];
        return {id: [grade,day,i+1].join('|'),grade,day,period:i+1,subject:sub.id,teacher:sub.teacher};
      })
    )),
    users: [
      {
        id: "admin",
        name: "School Administrator",
        role: "Admin",
        username: "admin",
      },
    ],
  };
}
function performanceData(db, year) {
  const bins = Object.fromEntries([year-1,year].map(y => [y,Array.from({length:9},()=>[0,0])]));
  for (const m of db.marks) {
    const exam = TERM_EXAMS.indexOf(m.exam), bin = bins[m.year]?.[(m.term-1)*3+exam];
    if (bin && exam >= 0 && Number.isFinite(m.score)) { bin[0] += m.score; bin[1]++; }
  }
  return Object.fromEntries(Object.entries(bins).map(([y,b]) => [y,b.map(([sum,n])=>n?+(sum/n).toFixed(1):null)]));
}
function teacherView(db,assigned=[]) {
  const assignments=assigned.filter(a=>subjectFits(db.subjects.find(s=>s.id===a.subject),a.grade,a.pathway,db.settings));
  const students=db.students.filter(s=>assignments.some(a=>scopeMatches(a,s))), byId=new Map(students.map(s=>[s.id,s]));
  const marks=db.marks.filter(m=>assignments.some(a=>scopeMatches(a,byId.get(m.studentId),m.subject)));
  // Admission numbers authenticate families: never expose them in staff class lists.
  return {assignments,exams:(db.exams||[]).filter(e=>teacherExamAllowed(assignments,e)),settings:{footerText:db.settings.footerText||'',bellSchedule:bellSchedule(db.settings),pathways:offeredPaths(db.settings),school:db.settings.school,logo:db.settings.logo,address:db.settings.address,phone:db.settings.phone,email:db.settings.email,motto:db.settings.motto,principalSign:db.settings.principalSign,year:db.settings.year,term:db.settings.term,terms:db.settings.terms,grading:db.settings.grading},
    students:students.map(({id,name,grade,stream,pathway,track,portrait,status})=>({id,name,grade,stream,pathway,track,portrait,status})),
    marks,subjects:db.subjects.filter(s=>assignments.some(a=>a.subject===s.id)),timetable:db.timetable.filter(t=>assignments.some(a=>a.grade===t.grade && a.subject===t.subject)),events:db.events,payments:[],users:[],summary:schoolSummary({students,marks},db.settings.year)};
}
function clerkView(db){const {principalSign,...settings}=db.settings;return {settings,students:db.students.map(({id,name,grade,admission,guardian,phone,payable,feePlans,status})=>({id,name,grade,admission,guardian,phone,payable,feePlans,status})),payments:db.payments,payroll:db.payroll||[],employees:db.employees||[],subjects:[],marks:[],events:[],timetable:[],users:[]}}
function schoolSummary(db, year) {
  const m = db.marks.filter((x) => +x.year === +year && x.score !== null);
  const lookup = {};
  db.students.forEach((s) => (lookup[s.id] = s));
  return {
    mean: meanScore(m.map((x) => x.score)),
    termStats:[1,2,3].map(term=>{const rows=m.filter(x=>+x.term===term);return {term,count:rows.length,mean:rows.length?meanScore(rows.map(x=>x.score)):null}}),
    bandCounts:Object.fromEntries(['EE','ME','AE','BE','NG'].map(code=>[code,m.filter(x=>gradeFromPercent(x.score).startsWith(code)).length])),
    pass: m.length
      ? (m.filter((x) => x.score >= 58).length / m.length) * 100
      : 0,
    performance: performanceData(db, year),
    grades: GRADES.map((g) => ({
      grade: g,
      mean: meanScore(
        m
          .filter((x) => lookup[x.studentId] && lookup[x.studentId].grade === g)
          .map((x) => x.score),
      ),
    })),
  };
}

/* Authoritative validation shared by the local sandbox and Apps Script. */
function insist(ok, message) {
  if (!ok) throw Error(message);
}
function text(v, max = 180) {
  return String(v == null ? "" : v)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .trim()
    .slice(0, max);
}
function dateOK(s) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}
function validImage(s) {
  return (
    !s ||
    (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) &&
      s.length < 180000)
  );
}
function mergeRow(arr, r) {
  const i = arr.findIndex((a) => a.id === r.id);
  if (i < 0) arr.unshift(r);
  else arr[i] = r;
}
function changeData(d, action, p) {
  const s = d.settings,
    st = (id) => {
      const x = d.students.find((a) => a.id === id);
      insist(x, "Student not found.");
      return x;
    };
  switch (action) {
    case 'saveEmployee':case 'generatePayslips':return employeeChange(d,action,p);
    case 'savePayslip':case 'deletePayslip':return payrollChange(d,action,p);
    case 'saveExam':case 'deleteExam':case 'saveScheme':return examChange(d,action,p);
    case "saveStudent": {
      const r = {};
      [
        "id",
        "admission",
        "name",
        "gender",
        "grade",
        "stream",
        "dob",
        "guardian",
        "phone",
        "email",
        "status",
        "pathway",
        "track",
        "joined",
      ].forEach((k) => (r[k] = text(p[k])));
      insist(/^[\w-]{1,80}$/.test(r.id), "Invalid record identifier.");
      insist(
        r.name.length >= 2 && r.name.length <= 100,
        "Enter a full student name.",
      );
      insist(
        /^[A-Za-z0-9][A-Za-z0-9/ -]{1,29}$/.test(r.admission),
        "Use 2–30 letters, numbers, spaces, slashes or dashes for admission number.",
      );
      insist(
        !d.students.some(
          (x) =>
            x.id !== r.id &&
            x.admission.toLowerCase() === r.admission.toLowerCase(),
        ),
        "That admission number is already registered.",
      );
      insist(
        !d.students.some(
          (x) =>
            x.id !== r.id &&
            x.name.toLowerCase() === r.name.toLowerCase() &&
            x.dob === r.dob,
        ),
        "A student with this name and date of birth already exists.",
      );
      insist(GRADES.includes(r.grade), "Choose a valid grade.");
      insist(
        dateOK(r.dob) && r.dob <= new Date().toISOString().slice(0, 10),
        "Enter a valid date of birth in the past.",
      );
      insist(
        ["Active", "Inactive", "Graduated"].includes(r.status),
        "Invalid status.",
      );
      const previous=d.students.find(x=>x.id===r.id);
      if('feeSelections' in p || previous?.feePlans)saveFeeChoices(r,previous,s,p.feeSelections||[]);
      else {insist(Number.isFinite(+p.payable)&&+p.payable>=0,'Payable fees must be a non-negative amount.');r.payable=+p.payable;}
      r.portrait = p.portrait || "";
      insist(validImage(r.portrait), "Choose a valid image under 130 KB.");
      if (schoolLevel(r.grade) === "Senior")
        insist(
          offeredPaths(s).includes(r.pathway) && PATHS[r.pathway].tracks.includes(r.track),
          "Select a senior pathway and track.",
        );
      else {
        r.pathway = "";
        r.track = "";
      }
      mergeRow(d.students, r);
      return ["students"];
    }
    case "deleteStudent": {
      st(p.id);
      insist(
        !d.payments.some((x) => x.studentId === p.id),
        "This student has financial records. Set their status to Inactive instead.",
      );
      d.students = d.students.filter((x) => x.id !== p.id);
      d.marks = d.marks.filter((m) => m.studentId !== p.id);
      return ["students", "marks"];
    }
    case "saveSubject": {
      const r = {
        id: text(p.id),
        name: text(p.name, 80),
        code: text(p.code, 20),
        level: text(p.level),
        teacher: text(p.teacher),
      };
      if(Array.isArray(p.pathways))r.pathways=[...new Set(p.pathways)].filter(k=>Object.keys(PATHS).includes(k));
      insist(r.name && r.code, "A subject name and code are required.");
      insist(
        !d.subjects.some(
          (x) =>
            x.id !== r.id &&
            (x.code.toLowerCase() === r.code.toLowerCase() ||
              x.name.toLowerCase() === r.name.toLowerCase()),
        ),
        "Duplicate subject name or code.",
      );
      mergeRow(d.subjects, r);
      return ["subjects"];
    }
    case "deleteSubject":
      insist(
        !d.marks.some((x) => x.subject === p.id),
        "This subject has recorded assessments and cannot be deleted.",
      );
      d.subjects = d.subjects.filter((x) => x.id !== p.id);
      return ["subjects"];
    case "saveMarks": {
      insist(
        Array.isArray(p.rows) && p.rows.length <= 2000,
        "Invalid marks batch.",
      );
      const idx = new Map(d.marks.map((x, i) => [markKey(x), i])),
        seen = new Set();
      p.rows.forEach((r) => {
        const student = st(r.studentId);
        insist(
          subjectFits(d.subjects.find(x=>x.id===r.subject),student.grade,student.pathway,s),
          "This subject is not offered for the student’s class or pathway.",
        );
        insist(
          [1, 2, 3].includes(+r.term) &&
            Number.isInteger(+r.year) &&
            r.year >= 2000 &&
            r.year <= 2100 &&
            ["Opener", "Mid", "End", "Assessment"].includes(r.exam),
          "Invalid assessment period.",
        );
        if (student.grade.startsWith("PP")) {
          insist(
            ["Developing", "Participating", "Confident"].includes(r.descriptor),
            "Select a participation descriptor.",
          );
          r.score = null;
        } else {
          insist(
            r.score !== "" &&
              r.score !== null &&
              Number.isFinite(+r.score) &&
              r.score >= 0 &&
              r.score <= 100,
            "Marks must be between 0 and 100.",
          );
          r.score = +r.score;
        }
        const a = {
          studentId: r.studentId,
          year: +r.year,
          term: +r.term,
          exam: r.exam,
          subject: r.subject,
          score: r.score,
          descriptor: text(r.descriptor),
          comment: text(r.comment, 250),
        };
        const k = markKey(a);
        insist(!seen.has(k), "Duplicate student in this batch.");
        seen.add(k);
        if (idx.has(k)) d.marks[idx.get(k)] = a;
        else d.marks.push(a);
      });
      return ["marks"];
    }
    case "savePayment": {
      st(p.studentId);
      insist(Number.isInteger(+p.year) && +p.year>=2000 && +p.year<=2100 && [1,2,3].includes(+p.term),'Select a valid payment term and year.');
      insist(
        Number.isFinite(+p.amount) && +p.amount > 0 && +p.amount < 1e9,
        "Enter a positive payment amount.",
      );
      insist(dateOK(p.date), "Invalid payment date.");
      insist(
        ["Cash", "Bank", "M-Pesa Paybill", "Airtel Money"].includes(p.method),
        "Select a payment method.",
      );
      insist(text(p.receivedBy) && text(p.ref), "Reference and receiver are required.");
      const old = d.payments.find((x) => x.id === p.id);
      if (old) return [];
      insist(
        !d.payments.some(
          (x) => x.ref.toLowerCase() === text(p.ref).toLowerCase(),
        ),
        "Payment reference already exists.",
      );
      d.payments.unshift({
        id: text(p.id),
        studentId: p.studentId,
        date: p.date,
        year: +p.year,
        term: +p.term,
        amount: Math.round(+p.amount * 100) / 100,
        method: p.method,
        ref: text(p.ref),
        receivedBy: text(p.receivedBy),
      });
      return ["payments"];
    }
    case 'deleteMarks': {
      insist(Array.isArray(p.rows) && p.rows.length>0 && p.rows.length<=2000,'Select the results to delete.');
      const keys=new Set(p.rows.map(markKey));
      insist(d.marks.filter(m=>keys.has(markKey(m))).length===keys.size,'One or more results no longer exist.');
      d.marks=d.marks.filter(m=>!keys.has(markKey(m)));return ['marks'];
    }
    case "saveEvent": {
      insist(
        text(p.title) && dateOK(p.date),
        "A title and valid date are required.",
      );
      mergeRow(d.events, {
        id: text(p.id),
        title: text(p.title),
        date: p.date,
        category: text(p.category),
        description: text(p.description, 2000),
      });
      return ["events"];
    }
    case "deleteEvent":
      d.events = d.events.filter((x) => x.id !== p.id);
      return ["events"];
    case "saveTimetable": {
      insist(
        GRADES.includes(p.grade) &&
          ["Mon", "Tue", "Wed", "Thu", "Fri"].includes(p.day) &&
          Number.isInteger(+p.period) &&
          +p.period >= 1 &&
          +p.period <= 8,
        "Invalid timetable slot.",
      );
      insist(
        d.subjects.some((x) => x.id === p.subject),
        "Unknown subject.",
      );
      mergeRow(d.timetable, {
        id: [p.grade, p.day, p.period].join("|"),
        grade: p.grade,
        day: p.day,
        period: +p.period,
        subject: text(p.subject),
        teacher: text(p.teacher),
      });
      return ["timetable"];
    }
    case "savePathway": {
      const x = {...st(p.studentId)};
      insist(x.grade === "Grade 9", "Only Grade 9 students can transition.");
      insist(
        offeredPaths(s).includes(p.pathway) && PATHS[p.pathway].tracks.includes(p.track),
        "Choose a valid pathway and track.",
      );
      x.grade = "Grade 10";
      x.pathway = p.pathway;
      x.track = p.track;
      const prior=st(p.studentId),priorItems=studentFeePlan(prior,s)?.items||[];
      saveFeeChoices(x,prior,s,p.feeSelections||[{year:s.year,term:s.term,items:priorItems.map(i=>i.name).filter(k=>Object.prototype.hasOwnProperty.call(s.feeMap[x.grade]||{},k))}]);
      mergeRow(d.students,x);
      return ["students"];
    }
    case "saveSettings": {
      const v = { ...s };
      if('bellSchedule' in p)v.bellSchedule=checkedSchedule(p.bellSchedule);
      if('pathways' in p){insist(Array.isArray(p.pathways),'Choose at least two pathways.');const paths=[...new Set(p.pathways)];insist(paths.length>=2 && paths.every(k=>Object.keys(PATHS).includes(k)),'Choose at least two of the three senior pathways.');v.pathways=paths;}
      [
        "school",
        "address",
        "phone",
        "email",
        "motto",
        "adminName",
        "footerText",
        "paybill",
        "accountFormat",
        "airtel",
        "airtelName",
      ].forEach((k) => {
        if (k in p) v[k] = text(p[k], 300);
      });
      insist(v.school.length > 1, "School name is required.");
      if('adminName' in p)v.adminNameConfigured=true;
      ["logo", "principalSign", "accountantSign"].forEach((k) => {
        if (k in p) {
          insist(validImage(p[k]), "Invalid image format.");
          v[k] = p[k];
        }
      });
      if ("year" in p) {
        insist(+p.year >= 2000 && +p.year <= 2100, "Invalid academic year.");
        v.year = +p.year;
      }
      if ("term" in p) {
        insist([1, 2, 3].includes(+p.term), "Invalid term.");
        v.term = +p.term;
      }
      if ("grading" in p) v.grading = !!p.grading;
      if (p.terms) {
        insist(
          p.terms.length === 3 &&
            p.terms.every(
              (t) => dateOK(t.start) && dateOK(t.end) && t.start < t.end,
            ),
          "Each term needs a valid start and end date.",
        );
        v.terms = p.terms.map((t) => ({ start: t.start, end: t.end }));
      }
      if (p.feeMap) {
        GRADES.forEach((g) =>
          insist(
            p.feeMap[g] &&
              Object.values(p.feeMap[g]).every(
                (x) => Number.isFinite(+x) && +x >= 0,
              ),
            "Fees must be non-negative.",
          ),
        );
        v.feeMap = p.feeMap;
      }
      if (p.banks)
        v.banks = p.banks.map((b) => ({
          name: text(b.name),
          account: text(b.account),
          number: text(b.number),
        }));
      d.settings = v;
      if((+s.year!==+v.year||+s.term!==+v.term)&&d.students){
        d.students=d.students.map(st=>{const feePlans=st.feePlans||{[feeTermKey(s.year,s.term)]:studentFeePlan(st,s)};const next={...st,feePlans};next.payable=studentCharge(next,v);return next});
        return ['settings','students'];
      }
      return ["settings"];
    }
    default:
      throw Error("Unsupported operation.");
  }
}

/* Shared editor/server calculations. Never trust client-computed net pay or tax. */
const PAY_RULE_YEAR=2026;
const payRound=n=>Math.round((n+Number.EPSILON)*100)/100;
function willPay(p){
  insist(/^2026-(0[1-9]|1[0-2])$/.test(p.month),'This rate profile supports monthly payroll for 2026 only.');
  const n=k=>{const v=Number(p[k]??0);insist(Number.isFinite(v)&&v>=0&&v<=1e9,'Invalid amount: '+k);return payRound(v)};
  const basic=n('basic'),allowances=n('allowances'),benefits=n('benefits'),gross=payRound(basic+allowances);
  insist(gross>0,'Enter a positive basic salary or cash allowance.');
  const pensionable=p.pensionable===''||p.pensionable==null?gross:n('pensionable');
  insist(pensionable<=gross,'Pensionable pay cannot exceed gross cash pay.');
  const jan=p.month==='2026-01',lower=jan?8000:9000,upper=jan?72000:108000;
  const tier1=payRound(Math.min(pensionable,lower)*.06),tier2=payRound(Math.max(0,Math.min(pensionable,upper)-lower)*.06),nssf=payRound(tier1+tier2);
  const shif=payRound(Math.max(300,gross*.0275)),ahl=payRound(gross*.015),pension=n('pension'),medical=n('medical'),mortgage=n('mortgage'),premium=n('premium'),helb=n('helb'),other=n('other');
  const pensionAllowed=payRound(Math.min(nssf+pension,30000,.30*(gross+benefits))),medicalAllowed=Math.min(medical,15000),mortgageAllowed=Math.min(mortgage,30000);
  const allowed=payRound(shif+ahl+pensionAllowed+medicalAllowed+mortgageAllowed),taxable=payRound(Math.max(0,gross+benefits-allowed));
  let remaining=taxable;const bands=[[24000,.10],[8333,.25],[467667,.30],[300000,.325],[Infinity,.35]].map(([width,rate])=>{const amount=Math.min(remaining,width);remaining-=amount;return {rate,amount,tax:payRound(amount*rate)}});
  const tax=payRound(bands.reduce((a,b)=>a+b.tax,0)),personal=p.resident===false?0:Math.min(2400,tax),insurance=payRound(Math.min(p.resident===false?0:.15*premium,5000,Math.max(0,tax-personal))),paye=payRound(Math.max(0,tax-personal-insurance));
  const advance=n('advance'),loan=n('loan');
  const deduction=payRound(nssf+shif+ahl+paye+helb+other+pension+medical+advance+loan),net=payRound(gross-deduction),nita=p.nitaExempt?0:50;
  return {gross,benefits,pensionable,tier1,tier2,nssf,employerNssf:nssf,shif,ahl,employerAhl:ahl,nita,pensionAllowed,medicalAllowed,mortgageAllowed,allowed,taxable,bands,tax,personal,insurance,paye,helb,other,advance,loan,pension,medical,mortgage,premium,deduction,net,employerCost:payRound(gross+nssf+ahl+nita),rateProfile:jan?'KE-2026-01':'KE-2026-02'};
}
function payrollChange(d,action,p){
  if (!d.payroll) d.payroll = [];
  if(action==='deletePayslip'){insist(d.payroll.some(x=>x.id===p.id),'Payslip not found.');d.payroll=d.payroll.filter(x=>x.id!==p.id);return ['payroll']}
  const r={};for(const k of ['id','name','staffNo','job','pin','nationalId','nssfNo','shaNo','helbNo','employerPin','month'])r[k]=text(p[k],k==='name'?100:80);
  insist(/^[\w-]{1,80}$/.test(r.id)&&r.name.length>1&&r.staffNo,'Employee name and payroll number are required.');
  r.pin=r.pin.toUpperCase();r.employerPin=r.employerPin.toUpperCase();
  const employee=(d.employees||[]).find(e=>e.id===p.employeeId||e.pin===r.pin);
  if(employee){r.employeeId=employee.id;r.employeeNo=employee.employeeNo;r.staffNo=employee.payrollNo;r.category=employee.category;}
  insist(r.nationalId&&r.nssfNo&&r.shaNo,'National ID, NSSF and SHA identifiers are required.');insist(!Number(p.helb)||r.helbNo,'Enter the HELB account reference for the deduction.');
  insist(/^[A-Z]\d{9}[A-Z]$/.test(r.pin)&&/^[A-Z]\d{9}[A-Z]$/.test(r.employerPin),'Enter valid employee and employer KRA PINs.');
  insist(!d.payroll.some(x=>x.id!==r.id&&x.month===r.month&&(x.staffNo.toLowerCase()===r.staffNo.toLowerCase()||x.pin===r.pin)),'This employee already has a payslip for this month. Edit the existing record.');
  r.resident=p.resident!==false;r.nitaExempt=p.nitaExempt===true;
  for(const k of ['basic','allowances','benefits','pension','medical','mortgage','premium','helb','other','advance','loan'])r[k]=Number(p[k]||0);
  r.pensionable=p.pensionable===''||p.pensionable==null?'':Number(p.pensionable);
  r.calc=willPay(r);insist(r.calc.net>=0,'Deductions exceed gross cash pay. Review the payslip.');
  mergeRow(d.payroll,r);return ['payroll'];
}
const employeePayFields=['benefits','pension','medical','mortgage','premium','helb','other'];
function nextEmployeeCode(prefix,values){const pattern=new RegExp('^'+prefix+'-(\\d+)$'),max=values.reduce((n,v)=>Math.max(n,Number(pattern.exec(v||'')?.[1]||0)),0);return prefix+'-'+String(max+1).padStart(3,'0')}
function employeeSlipInput(e,month){const adj=e.recoveries?.[month]||{};return {...e,id:'slip-'+e.id+'-'+month,employeeId:e.id,staffNo:e.payrollNo,month,basic:e.gross,allowances:0,advance:adj.advance||0,loan:adj.loan||0}}
function employeeChange(d,action,p){
  if (!d.employees) d.employees = [];
  if (!d.payroll) d.payroll = [];
  if(action==='generatePayslips'){
    insist(/^2026-(0[1-9]|1[0-2])$/.test(p.month),'Select a supported 2026 payroll month.');
    const pending=d.employees.filter(e=>e.status==='Active'&&e.startMonth<=p.month&&!d.payroll.some(r=>r.month===p.month&&(r.employeeId===e.id||r.pin===e.pin||r.staffNo===e.payrollNo)));
    const batch={...d,payroll:d.payroll.slice()};for(const e of pending)payrollChange(batch,'savePayslip',employeeSlipInput(e,p.month));
    d.payroll=batch.payroll;return pending.length?['payroll']:[];
  }
  const old=d.employees.find(e=>e.id===p.id),e={};
  insist(Number.isFinite(+p.gross)&&+p.gross>0&&+p.gross<=1e9,'Enter a valid positive gross monthly salary.');
  for(const k of ['id','name','category','job','pin','nationalId','nssfNo','shaNo','helbNo','employerPin','status','startMonth'])e[k]=text(p[k],100);
  insist(/^[\w-]{1,64}$/.test(e.id)&&['Teacher','Support staff'].includes(e.category)&&['Active','Inactive'].includes(e.status),'Invalid employee profile.');
  insist(/^2026-(0[1-9]|1[0-2])$/.test(e.startMonth),'Choose a payroll start month in 2026.');
  e.pin=e.pin.toUpperCase();e.employerPin=e.employerPin.toUpperCase();
  insist(!d.employees.some(x=>x.id!==e.id&&(x.pin===e.pin||x.nationalId.toLowerCase()===e.nationalId.toLowerCase())),'An employee with this PIN or identity number already exists.');
  insist(!old||old.pin===e.pin||!d.payroll.some(r=>r.employeeId===e.id||r.pin===old.pin),'A PIN linked to issued payslips cannot be changed.');
  e.employeeNo=old?.employeeNo||nextEmployeeCode('EMPL',d.employees.map(x=>x.employeeNo));
  e.payrollNo=old?.payrollNo||nextEmployeeCode('PAY',[...d.employees.map(x=>x.payrollNo),...d.payroll.map(x=>x.staffNo)]);
  e.gross=Number(p.gross);e.resident=p.resident!==false;e.nitaExempt=p.nitaExempt===true;e.pensionable=p.pensionable===''||p.pensionable==null?'':Number(p.pensionable);
  for(const k of employeePayFields)e[k]=Number(p[k]||0);
  e.recoveries={...(old?.recoveries||{})};const month=p.recoveryMonth||e.startMonth;
  insist(/^2026-(0[1-9]|1[0-2])$/.test(month),'Choose a valid recovery month.');
  const advance=Number(p.advance||0),loan=Number(p.loan||0);insist([advance,loan].every(v=>Number.isFinite(v)&&v>=0&&v<=1e9),'Invalid advance or loan repayment.');
  const prior=e.recoveries[month]||{};insist(!d.payroll.some(r=>r.month===month&&(r.employeeId===e.id||r.pin===e.pin))||((prior.advance||0)===advance&&(prior.loan||0)===loan),'This month already has an issued payslip. Edit that payslip to correct its deductions.');
  if(advance||loan)e.recoveries[month]={advance:payRound(advance),loan:payRound(loan)};else delete e.recoveries[month];
  // Reuse authoritative payslip validation; do not issue any payroll record here.
  payrollChange({employees:[e],payroll:[]},'savePayslip',employeeSlipInput(e,month));
  for(const m of Object.keys(e.recoveries))if(!d.payroll.some(r=>r.month===m&&r.pin===e.pin))insist(willPay(employeeSlipInput(e,m)).net>=0,'Scheduled deductions exceed gross pay in '+m+'.');
  mergeRow(d.employees,e);return ['employees'];
}
function examChange(d,action,p){
  if (!d.exams) d.exams = [];
  const previous=d.exams.find(x=>x.id===p.id);
  if(action==='saveScheme'){
    insist(previous,'Paper not found.');insist(+p.revision===(previous.revision||0)&&+p.expected===(previous.scheme?.version||0),'Paper or scheme changed. Reopen it before saving.');
    insist(['draft','posted'].includes(p.state)&&Array.isArray(p.rows)&&p.rows.length>0&&p.rows.length<=150,'Enter a valid scheme.');const qs=previous.questionItems||[],ids=new Set();
    if(qs.length)insist(p.rows.length===qs.length,'Include every question.');
    const rows=p.rows.map((r,i)=>{const qid=text(r.qid,80),marks=+r.marks,answer=text(r.answer,5000),allocation=text(r.allocation,3000);insist(/^[\w-]{1,80}$/.test(qid)&&!ids.has(qid)&&Number.isInteger(marks)&&marks>=1&&marks<=100,'Invalid question reference or marks.');ids.add(qid);if(qs.length)insist(qid===(qs[i].qid||'q'+i)&&marks===(qs[i].maxMarks||1),'Scheme must match the saved paper.');if(p.state==='posted')insist(answer&&allocation,'Complete the answer and mark allocation for question '+(i+1)+' before posting.');return {qid,marks,answer,allocation}});
    if(!qs.length&&previous.totalMarks&&p.state==='posted')insist(rows.reduce((a,r)=>a+r.marks,0)===previous.totalMarks,'Scheme total must equal the paper’s total marks.');
    const record={...previous,scheme:{state:p.state,rows,author:text(p.author||'Teaching staff'),updated:new Date().toISOString(),version:(previous.scheme?.version||0)+1}};insist(JSON.stringify(record).length<=1850000,'Reduce the size of the paper or scheme.');mergeRow(d.exams,record);return ['exams'];
  }
  if(action==='deleteExam'){insist(d.exams.some(x=>x.id===p.id),'Exam paper not found.');d.exams=d.exams.filter(x=>x.id!==p.id);return ['exams']}
  const r={};for(const k of ['id','title','grade','subject','pathway','description','date','time','instructions','questions','fileName','mode'])r[k]=text(p[k],k==='questions'?60000:k==='instructions'||k==='description'?3000:180);
  r.duration=+p.duration;r.term=+p.term;r.year=+p.year;r.attachment=String(p.attachment||'');
  r.paperStyle=p.paperStyle==='kcse'?'kcse':'standard';r.paperCode=text(p.paperCode,35);r.paperNo=Number(p.paperNo||1);r.totalMarks=Number(p.totalMarks||0);r.revision=(previous?.revision||0)+1;
  insist(Number.isInteger(r.paperNo)&&r.paperNo>=1&&r.paperNo<=9&&Number.isInteger(r.totalMarks)&&r.totalMarks>=0&&r.totalMarks<=15000,'Invalid paper number or marks.');
  if(previous?.scheme)r.scheme={...previous.scheme,state:'draft'};
  r.columns=r.mode==='write'?Number(p.columns??1):1;insist([1,2].includes(r.columns),'Select one or two paper columns.');r.columnRule=r.columns===2&&p.columnRule===true;
  insist(/^[\w-]{1,80}$/.test(r.id)&&r.title.length>1,'Give the exam paper a title.');
  insist(subjectFits(d.subjects.find(s=>s.id===r.subject),r.grade,r.pathway,d.settings),'Choose a valid class, pathway and subject.');
  insist(dateOK(r.date)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time)&&Number.isInteger(r.duration)&&r.duration>=1&&r.duration<=600,'Enter a valid date, start time and duration (1–600 minutes).');
  insist([1,2,3].includes(r.term)&&r.year>=2000&&r.year<=2100,'Invalid academic period.');
  if(r.mode==='upload'){insist(r.attachment.length<=1450000&&/^data:(application\/pdf;base64,JVBERi0|image\/png;base64,iVBORw0KGgo|image\/jpeg;base64,\/9j\/)[A-Za-z0-9+/=\s]+$/.test(r.attachment),'Use a PDF, PNG or JPEG of at most 1 MiB.');r.questions=''}
  else{
    if(p.questionItems!==undefined){
      insist(Array.isArray(p.questionItems)&&p.questionItems.length>0&&p.questionItems.length<=150,'Add between 1 and 150 questions.');
      r.questionItems=p.questionItems.map((q,i)=>{insist(q&&['Multiple choice','Short answer','Paragraph'].includes(q.type),'Invalid question type.');
        const prompt=text(q.prompt,6000);insist(prompt,'Enter the prompt for question '+(i+1)+'.');let options=[];
        if(q.type==='Multiple choice'){insist(Array.isArray(q.options)&&q.options.length>=2&&q.options.length<=8,'Question '+(i+1)+' needs 2–8 choices.');options=q.options.map(v=>text(v,800));insist(options.every(Boolean)&&new Set(options.map(v=>v.toLowerCase())).size===options.length,'Give each choice a distinct, non-empty answer.');}
        const item={type:q.type,prompt,options,qid:text(q.qid||'q'+i,80),maxMarks:Number(q.maxMarks??1),section:text(q.section||'A',1)};insist(/^[\w-]{1,80}$/.test(item.qid)&&Number.isInteger(item.maxMarks)&&item.maxMarks>=1&&item.maxMarks<=100&&['A','B','C','D'].includes(item.section),'Invalid question ID, marks or section.');if(q.diagram)item.diagram=validatedDiagram(q.diagram);if(q.graph)item.graph=checkedGraph(q.graph);return item;});
      insist(new Set(r.questionItems.map(q=>q.qid)).size===r.questionItems.length,'Duplicate question IDs.');r.totalMarks=r.questionItems.reduce((a,q)=>a+q.maxMarks,0);
      r.questions=r.questionItems.map((q,i)=>`${i+1}. ${q.prompt}${q.options.map((v,j)=>'\n'+String.fromCharCode(65+j)+'. '+v).join('')}`).join('\n\n');insist(r.questions.length<=60000,'Question paper exceeds 60,000 characters.');
    }
    insist(r.mode==='write'&&r.questions,'Write the questions or upload a paper.');r.attachment='';r.fileName='';
  }
  insist(JSON.stringify(r).length<=1650000,'Paper too large. Reduce the size or number of diagrams.');
  mergeRow(d.exams,r);return ['exams'];
}
function validatedDiagram(d){
  insist(typeof d.image==='string'&&d.image.length<=650000&&/^data:image\/(?:png;base64,iVBORw0KGgo|jpeg;base64,\/9j\/)[A-Za-z0-9+/=]+$/.test(d.image),'Use a valid PNG or JPEG diagram.');
  insist([d.width,d.height].every(v=>Number.isInteger(v)&&v>=1&&v<=1400),'Invalid diagram dimensions.');
  insist(Array.isArray(d.marks)&&d.marks.length<=30,'Use at most 30 marks per diagram.');
  const paperMargin=Number(d.paperMargin??0);insist([0,.45].includes(paperMargin),'Invalid diagram margin.');
  const within=v=>Number.isFinite(v)&&v>=-paperMargin&&v<=1+paperMargin,colors=['#172638','#b32635','#1453a5','#08705b'],weights=[1,2,3,4,6];
  const marks=d.marks.map(m=>{insist(m&&['label','ring','point','text'].includes(m.kind)&&colors.includes(m.color),'Invalid annotation tool or colour.');insist([m.x,m.y,m.tx,m.ty].every(within),'Place annotations inside the picture or its white page margin.');const lineStyle=m.lineStyle||'straight',weight=Number(m.weight??2);insist(['straight','curved','arrow','wavy'].includes(lineStyle)&&weights.includes(weight),'Invalid leader style or weight.');const label=text(m.label,160);insist(m.kind!=='text'||label,'Enter the part name for text annotations.');return {kind:m.kind,color:m.color,label,x:m.x,y:m.y,tx:m.tx,ty:m.ty,lineStyle,weight}});
  const source=d.strokes===undefined?[]:d.strokes;insist(Array.isArray(source)&&source.length<=240,'Use at most 240 pen strokes per figure.');let count=0;
  const strokes=source.map(s=>{insist(s&&colors.includes(s.color)&&weights.includes(s.weight)&&Array.isArray(s.points)&&s.points.length>=1&&s.points.length<=800,'Invalid pen stroke.');count+=s.points.length;insist(count<=32000,'Too many pen points in this diagram.');return {color:s.color,weight:s.weight,points:s.points.map(p=>{insist(Array.isArray(p)&&p.length===2&&p.every(within),'Pen strokes must fit inside the diagram work area.');return p.map(v=>Math.round(v*10000)/10000)})}});
  const layout={width:Number(d.layout?.width??75),left:Number(d.layout?.left??12.5),top:Number(d.layout?.top??2),placement:d.layout?.placement||'afterPrompt'};
  insist(Number.isFinite(layout.width)&&layout.width>=20&&layout.width<=100&&Number.isFinite(layout.left)&&layout.left>=0&&layout.left+layout.width<=100.00001&&Number.isFinite(layout.top)&&layout.top>=0&&layout.top<=40&&['beforePrompt','afterPrompt','afterAnswer'].includes(layout.placement),'Figure position or size is outside the column.');
  return {image:d.image,width:d.width,height:d.height,caption:text(d.caption,160),marks,layout,paperMargin,strokes};
}
function checkedGraph(input){const g={kind:input.kind};insist(['blank','quadratic'].includes(g.kind),'Select a graph sheet type.');for(const k of ['a','b','c','xMin','xMax','xStep','yMin','yMax','yStep','minor']){g[k]=Number(input[k]);insist(Number.isFinite(g[k])&&Math.abs(g[k])<=10000,'Invalid graph setting: '+k)}insist(g.kind!=='quadratic'||g.a!==0,'A quadratic requires a nonzero coefficient a.');insist([2,5,10].includes(g.minor),'Invalid grid subdivisions.');for(const axis of ['x','y']){const step=g[axis+'Step'],n=(g[axis+'Max']-g[axis+'Min'])/step;insist(step>0&&n>=2&&n<=24&&Math.abs(Math.round(n)-n)<1e-7,'Choose 2–24 whole major divisions on the '+axis+' axis.')}return g}
function teacherExamAllowed(assignments,exam){return !!exam && assignments.some(a=>a.grade===exam.grade&&a.subject===exam.subject&&(a.pathway||'')===(exam.pathway||''))}
function checkExamWrite(d,assignments,action,p){const old=(d.exams||[]).find(x=>x.id===p.id);insist((!old||teacherExamAllowed(assignments,old))&&(['deleteExam','saveScheme'].includes(action)?!!old:teacherExamAllowed(assignments,p)),'This exam is outside your teaching assignments.');}
