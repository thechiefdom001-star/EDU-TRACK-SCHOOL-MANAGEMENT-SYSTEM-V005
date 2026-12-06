/* Dashboard and unopinionated SVG chart primitives. */
function metric(ic, color, label, value, foot) {
  return `<article class="metric"><div class="metric-head"><span class="iconbox ${color}">${icon(ic, 18)}</span>${E(label)}</div><div class="metric-value">${value}</div><div class="metric-foot">${foot}</div></article>`;
}
function trendChart(series, year, width = 520, yearly = false, scope = yearly?'Student':'School') {
  const W = Math.max(220, width),
    H = 160,
    L = 34,
    R = 12,
    T = 8,
    B = 24,
    min = 0,
    max = 100;
  const X = (i) => L + (i * (W - L - R)) / 8,
    Y = (v) => T + ((max - v) * (H - T - B)) / (max - min);
  const labels = [1,2,3].flatMap(t=>TERM_EXAMS.map(e=>`Term ${t} · ${EXAM_NAMES[e]}`));
  let g = "";
  for (let n = 0; n <= 100; n += 25)
    g += `<path class="chart-grid" d="M${L} ${Y(n)}H${W - R}"/><text class="chart-label" x="${L - 8}" y="${Y(n) + 3}" text-anchor="end">${n}%</text>`;
  labels.forEach(
    (x, i) =>
      (g += `<text class="chart-label" x="${X(i)}" y="${H - 12}" text-anchor="${i===0?'start':i===8?'end':'middle'}">${W<460?['Op.','Mid','End'][i%3]:EXAM_NAMES[TERM_EXAMS[i%3]]}</text>${i%3===1?`<text class="chart-label" x="${X(i)}" y="${H}" text-anchor="middle">Term ${1+Math.floor(i/3)}</text>`:''}`),
  );
  const draw = (v, color, dash) => {
    const pts = (v || [])
      .map((y, i) => (y === null ? null : [X(i), Y(y), i]))
      .filter(Boolean);
    if (!pts.length) return "";
    const d = pts.map(([x,y,i],j)=>`${j && pts[j-1][2] === i-1 ? 'L':'M'}${x} ${y}`).join(' ');
    return (
      `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.35" vector-effect="non-scaling-stroke" ${dash ? 'stroke-dasharray="4 3"' : ""}/>` +
      pts
        .map(
          ([x, y, i]) =>
            `<circle cx="${x}" cy="${y}" r="2.6" fill="${color}" stroke="var(--paper)" stroke-width=".7"><title>${labels[i]}: ${v[i]}%</title></circle>`,
        )
        .join("")
    );
  };
  return `<svg class="${yearly?'yearly-chart':'trend-chart'}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${E(scope)} mean scores across nine exams in ${year}">${g}${draw(series[year], '#6042ec', false)}${yearly?'':draw(series[year-1], '#008b80', true)}</svg>`;
}
function fitPerformanceChart() {
  const svg = $('.trend-chart');
  if (!svg || !db) return;
  const width = Math.round(svg.getBoundingClientRect().width);
  if (!width || Math.abs(svg.viewBox.baseVal.width - width) < 1) return;
  const year = +view.chartYear || +db.settings.year;
  svg.outerHTML = trendChart(db.summary?.performance || performanceData(db, year), year, width);
}
let chartResizeTimer;
window.addEventListener('resize', () => {clearTimeout(chartResizeTimer); chartResizeTimer = setTimeout(fitPerformanceChart, 100)});
function distributionChart(data) {
  const max = Math.max(...data.map((x) => x.value), 1);
  return data
    .map(
      (x) =>
        `<div class="barrow"><span>${E(x.label)}</span><div class="bartrack"><i style="width:${Math.max(0, Math.min(100, (x.value / max) * 100))}%"></i></div><strong>${E(x.display ?? x.value)}</strong></div>`,
    )
    .join("");
}
function performanceCard() {
  const year = +view.chartYear || +db.settings.year;
  const data = db.summary?.performance || performanceData(db, year);
  return `<section class="card card-pad"><div class="card-heading"><div><h2>Academic performance</h2><p>School mean score across assessments</p></div><select class="tinyselect" aria-label="Performance academic year" data-filter="chartYear">${opt([db.settings.year, db.settings.year - 1], year)}</select></div><div class="legend"><span><i></i>${year} academic year</span><span><i class="teal"></i>${year - 1} academic year</span></div>${trendChart(data, year)}</section>`;
}
function upcoming() {
  return [...db.events]
    .filter((e) => e.date >= today())
    .sort((a, b) => a.date.localeCompare(b.date));
}
function eventRows(events) {
  return (
    events
      .map(
        (e) =>
          `<button type="button" class="event-row" data-act="eventDetail" data-arg="${E(JSON.stringify(e.id))}"><span class="event-date"><small>${E(dateFmt(e.date, { month: "short" }).toUpperCase())}</small><b>${ymd(e.date).getDate()}</b></span><span class="event-text"><b>${E(e.title)}</b><small><i class="event-dot"></i>${E(e.category)}</small></span></button>`,
      )
      .join("") ||
    empty("No upcoming events", "Scheduled events will appear here.")
  );
}
function eventsCard() {
  return `<section class="card events-card"><div class="card-heading"><div><h2>Upcoming events</h2><p>What’s next on the school calendar</p></div>${B("View all " + icon("arrow", 12), "go", "calendar", "textbtn")}</div><div class="event-list">${eventRows(upcoming().slice(0, 3))}</div></section>`;
}
function paidFor(id,year=db.settings.year,term=db.settings.term) {
  return db.payments
    .filter(
      (p) =>
        p.studentId === id &&
        +p.year === +year &&
        (term==='year'||+p.term === +term),
    )
    .reduce((a, b) => a + b.amount, 0);
}
function recentCard() {
  const ss = [...db.students]
    .sort((a, b) => b.joined.localeCompare(a.joined))
    .slice(0, 4);
  return `<section class="card"><div class="card-heading table-head"><div><h2>Recent students</h2><p>Latest additions to your student register</p></div>${B("View all " + icon("arrow", 12), "go", "students", "textbtn")}</div>${table(
    ["Student", "Grade", "Status"],
    ss.map((s, i) =>
      tr([
        B(person(s, i), "studentDetail", s.id, "textbtn"),
        E(s.grade),
        `<span class="tag ${s.status === "Active" ? "active" : ""}">${E(s.status)}</span>`,
      ]),
    ),
    "compact-table",
  )}</section>`;
}
function quickCard() {
  return `<section class="card card-pad"><div class="card-heading"><div><h2>Quick actions</h2><p>Your everyday tasks, one click away</p></div><span style="color:#9a9fa9">${icon("bolt", 16)}</span></div><div class="quick-grid">${[
    ["userplus", "purple", "Register student", "studentForm"],
    ["edit", "blue", "Enter marks", "go", "marks"],
    ["wallet", "green", "Collect fees", "paymentForm"],
    ["report", "orange", "Print reports", "go", "reports"],
  ]
    .map(([i, c, l, a, v]) =>
      B(
        `<span class="iconbox ${c}">${icon(i, 15)}</span>${l}`,
        a,
        v || null,
        "quick",
      ),
    )
    .join("")}</div></section>`;
}
pages.dashboard = () => {
  if(session.role===CLERK)return title('Accounts workspace','Collect school fees, review balances and prepare receipts.')+totals()+`<section class="card card-pad"><h2>Finance actions</h2><div class="btn-row section-gap">${B('Collect payment','paymentForm',null,'btn primary','plus')}${B('Fee register','go','fees','btn','wallet')}${B('Fee reminders','go','reminders','btn','bell')}</div></section>`;
  const s = db.settings,
    sm = db.summary || schoolSummary(db, s.year);
  const current = db.marks.filter(
      (x) => +x.year === +s.year && +x.term === +s.term && x.score !== null,
    ),
    last = db.marks.filter(
      (x) => +x.year === +s.year && +x.term === +s.term - 1 && x.score !== null,
    );
  const m = meanScore(current.map((x) => x.score)),
    diff = m - meanScore(last.map((x) => x.score));
  const collected = db.payments
      .filter((p) => +p.year === +s.year && +p.term === +s.term)
      .reduce((a, p) => a + p.amount, 0),
    planned = db.students.reduce((a, x) => a + studentCharge(x,s), 0),
    added = admin() ? db.students.filter(
      (x) => x.joined.slice(0, 7) === today().slice(0, 7),
    ).length : 0;
  const cards = session.role==='Teacher'
    ? metric('students','purple','Assigned students',db.students.length,'Your teaching groups')+metric('book','blue','Assigned subjects',db.subjects.length,'Your learning areas')+metric('chart','orange','Assigned mean score',pct(sm.mean),'Academic year '+s.year)+metric('award','green','ME1 and above',pct(sm.pass),'Your assessed results')
    : admin()
    ? metric(
        "students",
        "purple",
        "Total students",
        db.students.length.toLocaleString(),
        `<span class="change">↗ ${added} new</span> this month`,
      ) +
      metric(
        "wallet",
        "green",
        "Fees collected",
        `<span class="unit">KSh</span> ${(collected / 1e6).toFixed(2)}M`,
        `<span class="change">${Math.round((collected / (planned || 1)) * 100)}%</span> of term target`,
      ) +
      metric(
        "chart",
        "orange",
        "School mean score",
        pct(m),
        `<span class="change">${diff >= 0 ? "↗" : "↘"} ${Math.abs(diff).toFixed(1)}%</span> vs. last term`,
      ) +
      metric(
        "book",
        "blue",
        "Active subjects",
        db.subjects.length,
        `Across ${new Set(db.students.map((x) => schoolLevel(x.grade))).size} school levels`,
      )
    : metric(
        "cap",
        "purple",
        "Current class",
        E(db.students[0]?.grade),
        "Academic year " + s.year,
      ) +
      metric(
        "wallet",
        "green",
        "Fee balance",
        money(studentCharge(db.students[0],s) - paidFor(session.studentId)),
        "Current term balance",
      ) +
      metric(
        "chart",
        "orange",
        "My mean score",
        pct(m),
        "Current academic term",
      ) +
      metric(
        "book",
        "blue",
        "School mean",
        pct(sm.mean),
        "All assessed students",
      );
  return `<div class="titlebar"><div class="eyebrow-title"><div class="eyebrow">${admin() ? "ADMINISTRATOR" : E(session.role.toUpperCase())} WORKSPACE</div><h1>School overview</h1></div><div class="date-tag">${icon("calendar", 15)}${new Date().toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</div></div><section class="hero"><div class="hero-copy"><div class="hero-kicker"><span></span> TERM ${s.term} <b>·</b> ACADEMIC YEAR ${s.year}</div><h2>Welcome back, ${E(admin()?schoolAdminName(s):session.name.split(' ')[0])}</h2><p>Here’s what’s happening at ${E(s.school)} today.</p>${B("View school calendar " + icon("ne", 13), "go", "calendar", "hero-button")}</div>${campusArt()}</section><div class="metrics">${cards}</div><div class="dashboard-grid">${performanceCard()}${eventsCard()}</div>${admin() ? `<div class="dashboard-grid bottom-grid">${recentCard()}${quickCard()}</div>` : `<div class="card card-pad section-gap"><h2>School records</h2><div class="btn-row section-gap">${B("View results", "go", "marklists", "btn", "list")}${B("Report forms", "go", "reports", "btn", "report")}${session.role==='Teacher'?B('Class timetable','go','timetable','btn','clock'):B("Fee balance", "go", "fees", "btn", "wallet")}</div></div>`}`;
};
document.addEventListener("change", (e) => {
  const k = e.target.dataset.filter;
  if (k) {
    if (dirty && !confirm("Discard unsaved assessment changes?")) {
      e.target.value = view[k];
      return;
    }
    dirty = false;
    view[k] = e.target.value;
    if(k==='ttSection')delete view.ttGrade;
    if(k==='level'){delete view.grade;delete view.pathway;delete view.subject;if(!view.level)view.grade='';}
    if(k==='grade'){if(view.grade)view.level=schoolLevel(view.grade);delete view.pathway;delete view.subject;}
    if(k==='pathway')delete view.subject;
    view.p = 1;
    UI.refresh();
  }
});
function auditTable(rows){return rows.length?table(['When','Staff member','Role','Activity'],rows.map(r=>tr([E(new Date(r.time).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})),E(r.actor),`<span class="tag">${E(r.role)}</span>`,E(r.detail)]))):empty('No activities yet','Staff sign-ins, access and saved changes will appear here.');}
function recentActivity(){return `<section class="card section-gap"><div class="card-heading table-head"><div><h2>Recent activities</h2><p>Latest recorded campus activity</p></div>${B('View all '+icon('arrow',12),'go','activity','textbtn')}</div>${auditTable((db.activities||[]).slice(0,5))}</section>`;}
const dashboardContent=pages.dashboard;
pages.dashboard=()=>dashboardContent()+(manageAccess()?recentActivity():'');
pages.activity=()=>{const logs=(db.activities||[]).filter(r=>(!view.role||r.role===view.role)&&(!view.q||[r.actor,r.detail].join(' ').toLowerCase().includes(view.q.toLowerCase())));return title('Activity log','A time-stamped record of school access and changes.',B('Refresh log','refreshActivity',null,'btn','clock'))+`<section class="card"><div class="toolbar">${searchControl('Search staff or activity…')}${filterSelect('role',[['','All staff'],'Teacher',CLERK,'Admin'],view.role,'Staff role')}</div>${auditTable(pageSlice(logs))}${pagination(logs.length)}</section>`};
actions.refreshActivity=async()=>{if(!admin())return;db.activities=isDemo()?store.get('activities',[]):await API.request('getActivities');UI.refresh()};
