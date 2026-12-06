/* Academic assessment, analytics, school documents and printing. */
function filters(defaultGrade = "Grade 7") {
  const teach=session.role==='Teacher',staff=academicStaff(),choices=teach?GRADES.filter(g=>db.assignments?.some(a=>a.grade===g)):GRADES;
  const levels=LEVELS.filter(l=>choices.some(g=>schoolLevel(g)===l));
  const preferred=view.grade??defaultGrade;
  const level=staff?(view.level??(preferred?schoolLevel(choices.includes(preferred)?preferred:choices[0]):'')):schoolLevel(db.students[0]?.grade);
  const grades=choices.filter(g=>!level||schoolLevel(g)===level);
  const grade=staff?(grades.includes(preferred)?preferred:(!level && !preferred?'':grades[0]||'')):db.students[0]?.grade||'';
  const paths=offeredPaths(db.settings).filter(p=>!teach || db.assignments?.some(a=>a.grade===grade && a.pathway===p));
  const pathway=level==='Senior'?(staff?(paths.includes(view.pathway)?view.pathway:paths[0]||''):db.students[0]?.pathway||''):'';
  const subjects=db.subjects.filter(s=>(!grade || subjectFits(s,grade,pathway,db.settings)) && (!teach || db.assignments?.some(a=>a.subject===s.id && a.grade===grade && a.pathway===pathway)));
  return {
    year: +(view.year || db.settings.year),
    term: +(view.term || db.settings.term),
    grade,level,pathway,levels,grades,paths,subjects,
    exam: view.exam || "End",
    subject:subjects.some(s=>s.id===view.subject)?view.subject:subjects[0]?.id||'',
  };
}
function filterField(l, k, items, v) {
  return `<label class="field">${E(l)}${filterSelect(k, items, v, l)}</label>`;
}
function academicFilters(f, opts = {}) {
  return `<div class="card card-pad"><div class="filters">${filterField("Academic year", "year", [db.settings.year - 1, db.settings.year, db.settings.year + 1], f.year)}${filterField(
    "Term",
    "term",
    [
      [1, "Term 1"],
      [2, "Term 2"],
      [3, "Term 3"],
    ],
    f.term,
  )}${academicStaff() ? filterField('School level','level',opts.all?[['','Whole school'],...f.levels]:f.levels,f.level)+filterField("Grade / class", "grade", opts.all&&!f.level?[["", "All grades"], ...f.grades]:f.grades, f.grade)+(f.level==='Senior'?filterField('Senior pathway','pathway',f.paths,f.pathway):'') : `<span class="tag">${E([f.level,f.grade,f.pathway].filter(Boolean).join(' · '))}</span>`}${
    opts.subject
      ? filterField(
          "Subject",
          "subject",
          f.subjects.map((x) => [x.id, x.name]),
          f.subject,
        )
      : ""
  }${filterField("Exam type", "exam", Object.entries(EXAM_NAMES), f.exam)}</div></div>`;
}
const Marks = {
  rows(f) {
    return academicRows(db, {
      year: f.year,
      term: f.term,
      grade: f.grade,
      level:f.level,pathway:f.pathway,
      ...(f.pathway?{subjects:f.subjects.map(s=>s.id)}:{}),
      exam: f.exam,
    });
  },
  async save() {
    const f = filters(),
      rows = [];
    $$('.mark-entry-row[data-modified="true"]').forEach((el) => {
      const input = $("[data-score]", el);
      if (input.value === "") return;
      insist(
        input.checkValidity(),
        "A mark is invalid. Enter a number from 0 to 100.",
      );
      const pre = f.grade.startsWith("PP");
      rows.push({
        year:f.year,term:f.term,exam:f.exam,subject:f.subject,
        studentId: el.dataset.id,
        score: pre ? null : +input.value,
        descriptor: pre ? input.value : "",
        comment: $("[data-comment]", el).value,
      });
    });
    insist(rows.length, "Enter or change a mark or descriptor before saving.");
    await API.save("saveMarks", { rows });
    dirty = false;
  },
};
pages.marks = () => {
  const f = filters(),
    pre = f.grade.startsWith("PP"),
    ss = db.students.filter(
      (x) => x.grade === f.grade && x.status === "Active" && (!f.pathway||x.pathway===f.pathway) && (session.role!=='Teacher'||db.assignments?.some(a=>scopeMatches(a,x,f.subject))),
    ),
    existing = db.marks.filter(
      (x) =>
        +x.year === f.year &&
        +x.term === f.term &&
        x.subject === f.subject &&
        x.exam === f.exam,
    );
  if(session.role==='Teacher' && !db.assignments?.length)return title('Assessment entry','Teaching assignments')+`<div class="card">${empty('No teaching assignments','Ask your administrator to assign your classes and subjects in Users.')}</div>`;
  return (
    title(
      "Assessment entry",
      "Record scores and teaching observations for your class.",
      B("Save marks", "saveMarks", null, "btn primary", "check"),
    ) +
    academicFilters(f, { subject: true }) +
    `<section class="card section-gap"><div class="table-head spread"><div><h2>${E(f.grade)} · ${E(db.subjects.find((x) => x.id === f.subject)?.name)}</h2><p class="sub">${ss.length} active students · ${pre ? "Participation descriptors" : "Enter marks out of 100"}</p></div><span id="marks-status" class="tag">Saved record view</span></div>${table(
      [
        "Student",
        pre ? "Participation" : "Mark / 100",
        ...(pre ? [] : ["Grade", "Points"]),
        "Teacher comment",
        'Result',
      ],
      ss.map((s, i) => {
        const m = existing.find((x) => x.studentId === s.id);
        return `<tr class="mark-entry-row" data-id="${E(s.id)}"><td>${person(s, i)}</td><td>${pre ? `<select data-score aria-label="Participation for ${E(s.name)}">${opt([["", "Not assessed"], "Developing", "Participating", "Confident"], m?.descriptor)}</select>` : `<input class="scorebox" type="number" min="0" max="100" step="0.1" value="${E(m?.score)}" placeholder="—" data-score aria-label="Mark for ${E(s.name)}">`}</td>${pre ? "" : `<td data-code>${m ? gradeFromPercent(m.score) : "—"}</td><td data-points>${m ? pointsFromPercent(m.score) : "—"}</td>`}<td><input aria-label="Teacher comment for ${E(s.name)}" data-comment value="${E(m?.comment)}" maxlength="250" placeholder="Add an observation"></td><td>${m?B('Delete','deleteResult',markKey(m),'textbtn','trash'):'—'}</td></tr>`;
      }),
    )}</section>`
  );
};
document.addEventListener("input", (e) => {
  const row = e.target.closest(".mark-entry-row");
  if (!row) return;
  row.dataset.modified = 'true';
  dirty = true;
  $("#marks-status").textContent = "Unsaved changes";
  if (e.target.hasAttribute("data-score") && $("[data-code]", row)) {
    $("[data-code]", row).textContent = gradeFromPercent(e.target.value);
    $("[data-points]", row).textContent =
      e.target.value === "" ? "—" : pointsFromPercent(e.target.value);
  }
});
actions.saveMarks = () => Marks.save();
actions.deleteResult=key=>{const m=db.marks.find(x=>markKey(x)===key);if(!m)return;UI.confirm('Delete this result?',`Remove ${db.subjects.find(s=>s.id===m.subject)?.name} for ${db.students.find(s=>s.id===m.studentId)?.name}, Term ${m.term}, ${m.year}, ${EXAM_NAMES[m.exam]}?${dirty?' Other unsaved entries will be discarded.':''}`,async()=>{await API.save('deleteMarks',{rows:[m]});dirty=false},'Delete result')};
function marklistTable(f) {
  const rows = Marks.rows(f),
    pre = f.grade?.startsWith("PP");
  const subs = db.subjects.filter((s) =>
    rows.some((x) => x.marks.some((m) => m.subject === s.id)),
  );
  return table(
    [
      "Student",
      ...subs.map((s) => E(s.name)),
      ...(pre
        ? []
        : [
            "Total",
            "Mean",
            "Points",
            ...(db.settings.grading ? ["Code"] : []),
            "Rank",
          ]),
    ],
    rows.map((r, i) =>
      tr([
        person(r.student, i),
        ...subs.map((s) => {
          const m = r.marks.find((x) => x.subject === s.id);
          return m ? E(pre ? m.descriptor : m.score) : "—";
        }),
        ...(pre
          ? []
          : [
              r.total.toFixed(0),
              pct(r.mean),
              r.points.toFixed(2),
              ...(db.settings.grading
                ? [`<span class="tag">${gradeFromPercent(r.mean)}</span>`]
                : []),
              academicStaff() ? r.rank : ownRank(f),
            ]),
      ]),
    ),
  );
}
function ownRank(f) {
  return db.ranks?.[[f.year, f.term, f.exam].join("|")] || "—";
}
pages.marklists = () => {
  const f = filters();
  return (
    title(
      academicStaff() ? "Class marklists" : "My results",
      "Assessment scores, achievement levels and class rankings.",
      B("Print marklist", "printMarklist", null, "btn", "print"),
    ) +
    academicFilters(f) +
    `<section class="card section-gap"><div class="table-head"><h2>${E([f.grade,f.pathway].filter(Boolean).join(' · '))} marklist</h2><p class="sub">Term ${f.term} · ${f.year} · ${E(EXAM_NAMES[f.exam])} assessment</p></div>${marklistTable(f)}</section>`
  );
};
actions.printMarklist = () => {
  const f = filters();
  Print.run(
    Print.document(
      `${[f.grade,f.pathway].filter(Boolean).join(' · ')} marklist · Term ${f.term}, ${f.year}`,
      `<p>${E(f.exam)} assessment</p>${marklistTable(f)}`,
    ),
  );
};
function analysisBody(f) {
  const rows = Marks.rows(f),
    ranked = rows.filter((r) => !r.student.grade.startsWith("PP")),
    ms = ranked.flatMap((r) => r.marks).filter((x) => x.score !== null);
  const values = ms.map((m) => m.score);
  const codes = SCALE.map((x) => ({
    label: x[1],
    value: ms.filter((m) => gradeFromPercent(m.score) === x[1]).length,
  }));
  if (ms.some((m) => m.score === 0))
    codes.push({
      label: "NG (zero)",
      value: ms.filter((m) => m.score === 0).length,
    });
  const mm = meanScore(values),
    pass = ms.length
      ? (ms.filter((m) => m.score >= 58).length / ms.length) * 100
      : 0;
  const streams = [
    ...new Set(ranked.map((r) => r.student.stream || "Unassigned")),
  ]
    .map((stream) => ({
      name: stream,
      mean: meanScore(
        ranked
          .filter((r) => (r.student.stream || "Unassigned") === stream)
          .map((r) => r.mean),
      ),
    }))
    .sort((a, b) => b.mean - a.mean);
  return `<div class="summary-grid section-gap">${metric("chart", "purple", "Mean score", pct(mm), "Assessed students only")}${metric("award", "green", "ME1 and above", pct(pass), "Percentage of subject scores")}${metric("students", "blue", "Students assessed", rows.length, "In the selected assessment")}</div><div class="dashboard-grid"><section class="card card-pad"><h2>${f.grade ? "Subject means" : "Grade comparison"}</h2><p class="sub">Average percentage by ${f.grade ? "subject" : "grade"}</p>${distributionChart((f.grade ? db.subjects.map((s) => ({ label: s.name, v: ms.filter((m) => m.subject === s.id).map((x) => x.score) })) : GRADES.map((g) => ({ label: g, v: ranked.filter((r) => r.student.grade === g).map((x) => x.mean) }))).filter((x) => x.v.length).map((x) => ({ label: x.label, value: meanScore(x.v), display: pct(meanScore(x.v)) }))) || empty("No numeric scores")}</section><section class="card card-pad"><h2>Grade distribution</h2><p class="sub">Subject results by CBC achievement band</p>${distributionChart(codes)}</section></div><div class="dashboard-grid section-gap"><section class="card card-pad"><h2>Student highlights</h2>${ranked.length ? `<div class="list-details"><div><small>Highest mean</small><b>${E(ranked[0].student.name)} · ${pct(ranked[0].mean)}</b></div><div><small>Lowest mean</small><b>${E(ranked.at(-1).student.name)} · ${pct(ranked.at(-1).mean)}</b></div></div>` : empty("No assessed students")}</section><section class="card card-pad"><h2>Stream ranking</h2>${distributionChart(streams.map((x) => ({ label: x.name, value: x.mean, display: pct(x.mean) })))}</section></div><section class="card section-gap"><div class="table-head"><h2>Ranked students</h2></div>${table(
    ["Rank", "Student", "Grade", "Mean", "Mean points"],
    pageSlice(ranked).map((r, i) =>
      tr([
        r.rank,
        person(r.student, i),
        E(r.student.grade),
        pct(r.mean),
        r.points.toFixed(2),
      ]),
    ),
  )}${pagination(ranked.length)}</section>`;
}
pages.analysis = () => {
  const f = filters("");
  return (
    title(
      "Result analysis",
      "Explore subject outcomes, class rankings and achievement distributions.",
      B('Print analysis','printAnalysis',null,'btn primary','print'),
    ) +
    academicFilters(f, { all: true }) +
    analysisVisuals(f)+analysisBody(f)
  );
};
// All chart inputs come from the visible campus snapshot and current cohort filters.
function termComparisonChart(marks,exam,aggregates=null){
  const terms=aggregates||[1,2,3].map(t=>{const scores=marks.filter(m=>+m.term===t&&m.exam===exam&&Number.isFinite(m.score)).map(m=>m.score);return {term:t,count:scores.length,mean:scores.length?meanScore(scores):null}});
  if(!terms.some(t=>t.count))return empty('No numeric results','Record scores for this exam to compare terms.');
  const x=i=>95+i*115,y=v=>148-v*1.18;
  const axes=[0,25,50,75,100].map(v=>`<path class="chart-grid" d="M40 ${y(v)}H390"/><text class="chart-label" x="32" y="${y(v)+3}" text-anchor="end">${v}%</text>`).join('');
  return `<svg class="term-columns" viewBox="0 0 405 180" role="img" aria-label="${E(EXAM_NAMES[exam]||'All assessments')} mean scores: ${terms.map(t=>`Term ${t.term}: ${t.count?pct(t.mean):'not assessed'}`).join('; ')}">${axes}${terms.map((t,i)=>`<g><title>Term ${t.term}: ${t.count?`${pct(t.mean)}, ${t.count} scores`:'not assessed'}</title>${t.count?`<rect x="${x(i)-22}" y="${y(t.mean)}" width="44" height="${t.mean*1.18}" rx="3" fill="${['#008b80','#6042ec','#ca872b'][i]}"/>`:''}<text class="chart-value" x="${x(i)}" y="${t.count?y(t.mean)-6:140}" text-anchor="middle">${t.count?pct(t.mean):'—'}</text><text class="chart-label" x="${x(i)}" y="169" text-anchor="middle">Term ${t.term}</text></g>`).join('')}</svg>`;
}
function achievementPieChart(marks,counts=null){
  const numeric=marks.filter(m=>Number.isFinite(m.score)),total=counts?Object.values(counts).reduce((n,v)=>n+v,0):numeric.length;
  if(!total)return empty('No numeric results','Participation descriptors and unassessed results are excluded.');
  const bands=[['EE','Exceeding','#008b80'],['ME','Meeting','#6042ec'],['AE','Approaching','#ca872b'],['BE','Below','#c24c64'],['NG','Not graded','#83909e']].map(([code,label,color])=>({code,label,color,n:counts?(counts[code]||0):numeric.filter(m=>gradeFromPercent(m.score).startsWith(code)).length}));
  let cursor=0;const at=f=>`${70+62*Math.sin(f*2*Math.PI)} ${70-62*Math.cos(f*2*Math.PI)}`;
  const slices=bands.map(b=>{if(!b.n)return '';const a=cursor;cursor+=b.n/total;const caption=`<title>${b.label}: ${b.n} scores (${pct(100*b.n/total)})</title>`;return b.n===total?`<circle cx="70" cy="70" r="62" fill="${b.color}">${caption}</circle>`:`<path d="M70 70 L${at(a)} A62 62 0 ${b.n/total>.5?1:0} 1 ${at(cursor)} Z" fill="${b.color}" stroke="var(--paper)" stroke-width="1.2">${caption}</path>`}).join('');
  return `<div class="achievement-pie"><svg viewBox="0 0 140 140" role="img" aria-label="Achievement pie chart for ${total} subject scores">${slices}</svg><div><strong>${total.toLocaleString()} scores</strong>${bands.map(b=>`<div class="pie-key"><i style="background:${b.color}"></i><span>${b.label}</span><b>${pct(100*b.n/total)}</b><small>(${b.n})</small></div>`).join('')}</div></div>`;
}
function analysisVisuals(f){
  const roster=db.students.filter(s=>s.status==='Active' && (!f.grade||s.grade===f.grade) && (!f.level||schoolLevel(s.grade)===f.level) && (!f.pathway||s.pathway===f.pathway));
  const ids=new Set(roster.map(s=>s.id)),year=db.marks.filter(m=>ids.has(m.studentId)&&+m.year===f.year),term=year.filter(m=>+m.term===f.term && m.exam===f.exam),assessed=new Set(term.map(m=>m.studentId)).size;
  const series=performanceData({marks:year},f.year)[f.year],percent=roster.length?assessed/roster.length*100:0;
  const groups=(f.grade?db.subjects.map(s=>({name:s.name,rows:term.filter(m=>m.subject===s.id)})):GRADES.map(g=>{const students=new Set(roster.filter(s=>s.grade===g).map(s=>s.id));return {name:g,rows:term.filter(m=>students.has(m.studentId))}})).filter(g=>g.rows.some(m=>Number.isFinite(m.score)));
  const comparisons=`<div class="analysis-pair section-gap"><section class="card card-pad"><h2>Term comparison</h2><p class="sub">Mean ${E(EXAM_NAMES[f.exam])} score across three terms · ${f.year}</p>${termComparisonChart(year,f.exam)}</section><section class="card card-pad"><h2>Achievement share</h2><p class="sub">Subject scores by achievement band · Term ${f.term}, ${E(EXAM_NAMES[f.exam])}</p>${achievementPieChart(term)}</section></div>`;
  return comparisons+`<div class="dashboard-grid section-gap"><section class="card card-pad"><h2>Exam trend · ${f.year}</h2><p class="sub">Mean scores for the selected cohort across all nine exams.</p>${series.some(n=>n!==null)?trendChart({[f.year]:series},f.year,540,true,'Cohort'):empty('No numeric results')}</section><section class="card card-pad"><h2>Assessment coverage</h2><p class="sub">Active learners with at least one recorded result for this exam.</p><div class="coverage-visual"><svg width="112" height="112" viewBox="0 0 112 112" role="img" aria-label="${pct(percent)} assessed"><circle cx="56" cy="56" r="43" fill="none" stroke="var(--line)" stroke-width="11"/><circle cx="56" cy="56" r="43" fill="none" stroke="#008b80" stroke-width="11" pathLength="100" stroke-dasharray="${percent} ${100-percent}" transform="rotate(-90 56 56)"/><text x="56" y="62" text-anchor="middle" fill="var(--ink)" font-size="18" font-weight="700">${Math.round(percent)}%</text></svg><div><strong>${assessed} assessed</strong><p class="sub">${roster.length-assessed} not assessed<br>${roster.length} eligible learners</p></div></div></section></div><section class="card card-pad section-gap"><h2>Achievement profile</h2><p class="sub">Share of numeric results by achievement band · ${f.grade?'Subjects':'Classes'}</p><div class="legend">${['EE','ME','AE','BE','NG'].map((k,i)=>`<span><i style="background:${['#008b80','#6042ec','#ca872b','#c24c64','#83909e'][i]}"></i>${k}</span>`).join('')}</div>${groups.map(g=>{const scores=g.rows.filter(m=>Number.isFinite(m.score));return `<div class="profile-bars"><span>${E(g.name)}</span><div>${['EE','ME','AE','BE','NG'].map((b,i)=>{const n=scores.filter(m=>gradeFromPercent(m.score).startsWith(b)).length;return n?`<i style="width:${100*n/scores.length}%;background:${['#008b80','#6042ec','#ca872b','#c24c64','#83909e'][i]}" title="${b}: ${n} results (${pct(100*n/scores.length)})"></i>`:''}).join('')}</div><small>${scores.length} scores</small></div>`}).join('')||empty('No assessed groups')}</section>`;
}
pages.performance = () => {
  const s = db.summary || schoolSummary(db, db.settings.year);
  const scope=session.role==='Teacher'?'Assigned classes and subjects':'All school classes';
  const charts=`<div class="analysis-pair section-gap"><section class="card card-pad"><h2>Term mean comparison</h2><p class="sub">${scope} · All numeric assessments · ${db.settings.year}</p>${s.termStats?termComparisonChart([],null,s.termStats):empty('Term statistics unavailable','Update the campus Apps Script deployment to load aggregate results.')}</section><section class="card card-pad"><h2>Annual achievement share</h2><p class="sub">${scope} · Subject scores by achievement band · ${db.settings.year}</p>${s.bandCounts?achievementPieChart([],s.bandCounts):empty('Achievement totals unavailable','Update the campus Apps Script deployment to load aggregate results.')}</section></div>`;
  return (
    title(
      "School performance",
      "An aggregate view of academic achievement across the school.",
      B('Print analysis','printAnalysis',null,'btn primary','print'),
    ) +
    `<div class="summary-grid">${metric("chart", "purple", "School mean", pct(s.mean), "Academic year " + db.settings.year)}${metric("award", "green", "ME1+ achievement", pct(s.pass), "Share of assessed subject scores")}${metric("cap", "orange", "School levels", "4", "Pre-School to Senior School")}</div><div class="dashboard-grid">${performanceCard()}<div class="card card-pad"><h2>Academic snapshot</h2><p class="sub">${E(db.settings.school)} · ${db.settings.year}</p><div class="list-details"><div><small>Current term</small><b>Term ${db.settings.term}</b></div><div><small>Curriculum</small><b>CBC / CBE</b></div><div><small>Learning areas</small><b>${db.subjects.length}</b></div><div><small>Achievement scale</small><b>AL 1–8</b></div></div></div></div>${charts}<section class="card card-pad section-gap"><h2>Grade mean scores</h2><p class="sub">Numeric assessments only; pre-school uses participation descriptors.</p>${distributionChart(s.grades.filter((g) => !g.grade.startsWith("PP")).map((g) => ({ label: g.grade, value: g.mean, display: pct(g.mean) })))}</section>`
  );
};
const Print = {
  footer(){return `<footer class="paper-foot school-document-footer">${E(schoolFooterText(db.settings))}</footer>`},
  letterhead(name, report) {
    const s = db.settings;
    return `<div class="print-letterhead">${s.logo ? schoolLogo() : `<span class="school-emblem">${icon("cap", 35)}</span>`}<div class="letterhead-info"><h2>${E(s.school)}</h2><p>${E(s.address)}</p><p>${E([s.phone, s.email].filter(Boolean).join(" · "))}</p><h3>${E(name)}</h3>${report ? `<p>${E(report.period)}</p>` : ""}</div>${report?.portrait ? `<img class="report-portrait" alt="Student portrait" src="${E(report.portrait)}">` : '<span aria-hidden="true"></span>'}</div>`;
  },
  document(name, body, report = null) {
    return `<article class="print-sheet card">${Print.letterhead(name, report)}<div class="paper-content">${body}</div>${Print.footer()}</article>`;
  },
  async run(html) {
    const root = $("#print-root");
    root.innerHTML = html;
    // Physical page-margin boxes are independent of question length and CSS columns.
    $$('.school-document-footer',root).forEach(el=>el.remove());
    let rules=$('#school-page-footer-rules');if(!rules){rules=document.createElement('style');rules.id='school-page-footer-rules';rules.media='print';document.head.append(rules)}
    const footerCSS=Array.from(schoolFooterText(db.settings),c=>'\\'+c.codePointAt(0).toString(16)+' ').join('');
    rules.textContent=`@page{@bottom-center{content:"${footerCSS}";width:100%;font:8pt/1.3 Arial,sans-serif;color:#384658;white-space:pre-wrap;text-align:center;vertical-align:top;margin-top:3mm;padding-top:1.3mm;border-top:.25mm solid #87919d;}}`;
    if($('.kcse-cover',root))rules.textContent+=`@page{@bottom-right{content:counter(page) " / " counter(pages);font:8pt Arial;text-align:right;}}`;
    if(!rules.sheet?.cssRules[0]?.cssRules?.length){root.insertAdjacentHTML('afterbegin',Print.footer());root.firstElementChild.classList.add('a4-running-footer');root.firstElementChild.style.bottom='0'}
    await prepareDiagramPrint(root);
    await Promise.all($$("img", root).map(img => img.decode ? img.decode().catch(() => {}) : undefined));
    if (document.fonts) await document.fonts.ready;
    traceStaff('print',page);
    window.print();
  },
  sign(kind) {
    const val =
      kind === "Principal"
        ? db.settings.principalSign
        : db.settings.accountantSign;
    return `<div style="margin-top:28px">${val ? `<img class="signature" alt="${kind} signature" src="${E(val)}">` : '<div style="border-bottom:1px solid #9aa2aa;width:150px;height:16px"></div>'}<p>${kind}’s signature</p></div>`;
  },
};
function reportDocument() {
  const f = filters(),
    student =
      db.students.find((x) => x.id === view.studentId) || db.students[0];
  if (!student) return empty("No students registered");
  const pre = student.grade.startsWith("PP"),
    transcript = ['yearly','transcript'].includes(view.reportType);
  const ms = db.marks.filter(
      (m) =>
        m.studentId === student.id &&
        +m.year === f.year &&
        (transcript || +m.term === f.term) &&
        TERM_EXAMS.includes(m.exam),
    ),
    sub = db.subjects.filter((s) => ms.some((m) => m.subject === s.id));
  const rows = academicRows(db, {
      grade: student.grade,
      year: f.year,
      term: transcript ? "" : f.term,
      exam: 'combined',
    }),
    r = rows.find((x) => x.student.id === student.id);
  const scores = ms.filter((m) => m.score !== null).map((x) => x.score);
  const details = `<div class="list-details">${[
    ["Student name", student.name],
    ...(student.admission ? [["Admission number", student.admission]] : []),
    ["Class", student.grade + " · " + student.stream],
    ...(student.pathway
      ? [
          ["Pathway", student.pathway],
          ["Track", student.track],
        ]
      : []),
  ]
    .map(([k, v]) => `<div><small>${k}</small><b>${E(v)}</b></div>`)
    .join("")}</div>`;
  const terms = transcript ? [1,2,3] : [f.term];
  const slots = terms.flatMap(term=>TERM_EXAMS.map(exam=>({term,exam})));
  const columns = [...(pre?[]:[transcript?'Year mean':'Term mean',...(!transcript && db.settings.grading?['Level','Points']:[])]),...(transcript?[]:['Teacher comment'])];
  const matrixRows = sub.map(s=>{
    const entries = slots.map(slot=>ms.find(m=>m.subject===s.id && +m.term===slot.term && m.exam===slot.exam));
    const numeric = entries.filter(m=>m && Number.isFinite(m.score)).map(m=>m.score), mean = meanScore(numeric);
    const comments = [...new Set(entries.filter(m=>m?.comment).map(m=>m.comment))];
    return tr([E(s.name),...entries.map(m=>m?E(pre?m.descriptor:m.score):'—'),
      ...(pre?[]:[numeric.length?pct(mean):'—',...(!transcript && db.settings.grading?[gradeFromPercent(mean),meanPoints(numeric).toFixed(2)]:[])]),
      ...(transcript?[]:[E(comments.join(' · ') || (pre?'Participation recorded.':levelFromCode(gradeFromPercent(mean))+'.'))])]);
  });
  const tt = `<div class="table-scroll"><table class="exam-matrix"><thead><tr><th scope="col" rowspan="2">Learning area</th>${terms.map(t=>`<th scope="colgroup" colspan="3">Term ${t}</th>`).join('')}${columns.map(c=>`<th scope="col" rowspan="2">${c}</th>`).join('')}</tr><tr>${slots.map(s=>`<th scope="col">${EXAM_NAMES[s.exam]}</th>`).join('')}</tr></thead><tbody>${matrixRows.join('') || `<tr><td colspan="${1+slots.length+columns.length}">No exam entries for this period.</td></tr>`}</tbody></table></div><p class="sub">— Not assessed. Means use recorded ${pre?'results':'scores'} only.</p>`;
  const yearlySeries = slots.map(({term,exam})=>{const values=ms.filter(m=>+m.term===term && m.exam===exam && Number.isFinite(m.score)).map(m=>m.score);return values.length?+meanScore(values).toFixed(2):null});
  const next = db.settings.terms.find(
    (t) => !transcript && t.start > db.settings.terms[f.term - 1].end,
  );
  return Print.document(
    transcript ? (view.reportType==='yearly'?'Yearly progress report':'Annual academic transcript') : "Term progress report",
    details +
      tt +
      (ms.length && !pre
        ? `<h3>${transcript?'Yearly exam performance':'Subject performance'}</h3>${transcript?trendChart({[f.year]:yearlySeries},f.year,650,true):distributionChart(
            sub.map((s) => {
              const v = meanScore(
                ms.filter((m) => m.subject === s.id).map((x) => x.score),
              );
              return { label: s.name, value: v, display: pct(v) };
            }),
          )}<p><b>Mean score:</b> ${pct(meanScore(scores))} &nbsp; <b>Mean points:</b> ${meanPoints(scores).toFixed(2)} &nbsp; <b>Class rank:</b> ${academicStaff() ? r?.rank || "—" : ownRank({ ...f, term: transcript ? "year" : f.term, exam:'combined' })}</p>`
        : "") +
      `<h3>Class teacher comment</h3><p>${E(view.teacherComment || (ms.length ? (pre ? "The learner is participating in class learning activities." : levelFromCode(gradeFromPercent(meanScore(scores))) + " overall. Continue practising the learning areas identified above.") : "No assessments were recorded for this period."))}</p><p><b>Next term:</b> ${next ? dateFmt(next.start) + " – " + dateFmt(next.end) : "Next academic year dates to be confirmed."}</p>${Print.sign("Principal")}`,
    { portrait: student.portrait, period: transcript ? `Academic year ${f.year} · Terms 1–3` : `Term ${f.term}, ${f.year} · Opener, Midterm & End Term` },
  );
}
pages.reports = () => {
  const f = filters();
  return (
    title(
      "Reports & transcripts",
      "Preview a student’s complete record, then print or save it as a PDF.",
      (admin() && !['yearly','transcript'].includes(view.reportType)?B('Enter term marks','reportMarks',null,'btn','edit'):'') + B("Print / save PDF", "printReport", null, "btn primary", "print"),
    ) +
    `<div class="card card-pad"><div class="filters">${
      academicStaff()
        ? filterField(
            "Student",
            "studentId",
            db.students.map((s) => [s.id, s.name + " · " + (s.admission || s.grade)]),
            view.studentId || db.students[0]?.id,
          )
        : ""
    }${filterField(
      "Document",
      "reportType",
      [
        ["report", "Term report"],
        ["yearly", "Yearly report"],
        ["transcript", "Annual transcript"],
      ],
      view.reportType || "report",
    )}${filterField("Year", "year", [db.settings.year, db.settings.year - 1], f.year)}${
      !['transcript','yearly'].includes(view.reportType)
        ? filterField(
            "Term",
            "term",
            [
              [1, "Term 1"],
              [2, "Term 2"],
              [3, "Term 3"],
            ],
            f.term,
          )
        : ""
    }</div>${admin() ? `<label class="field section-gap">Class teacher comment for this printout<input id="teacher-comment" value="${E(view.teacherComment || "")}" placeholder="Use assessment summary or enter a personal comment"></label>` : ""}</div>${reportDocument()}`
  );
};
document.addEventListener("change", (e) => {
  if (e.target.id === "teacher-comment") {
    view.teacherComment = e.target.value;
    UI.refresh();
  }
});
actions.printReport = () => Print.run(reportDocument());
actions.reportMarks = () => {
  const f=filters(), student=db.students.find(s=>s.id===view.studentId)||db.students[0];
  insist(admin() && student,'Select a student first.');
  const pre=student.grade.startsWith('PP'), existing=new Map(db.marks.filter(m=>m.studentId===student.id && +m.year===f.year && +m.term===f.term).map(m=>[m.subject+'|'+m.exam,m]));
  UI.dialog('Enter term marks',`<p class="sub">${E(student.name)} · ${E(student.grade)} · Term ${f.term}, ${f.year}. Blank cells are unassessed.</p>`+
    table(['Learning area',...TERM_EXAMS.map(k=>EXAM_NAMES[k])],db.subjects.filter(s=>subjectFits(s,student.grade,student.pathway,db.settings)).map(s=>tr([E(s.name),...TERM_EXAMS.map(exam=>{
      const mark=existing.get(s.id+'|'+exam),value=pre?mark?.descriptor:mark?.score,attrs=`data-subject="${E(s.id)}" data-exam="${exam}" data-original="${E(value)}" aria-label="${E(s.name)} ${EXAM_NAMES[exam]}"`;
      return pre?`<select ${attrs}>${opt([['','—'],'Developing','Participating','Confident'],value)}</select>`:`<input class="scorebox" type="number" min="0" max="100" step="0.1" value="${E(value)}" ${attrs}>`;
    })]))),async (_,form)=>{
      const rows=$$('[data-exam]',form).filter(el=>el.value!==el.dataset.original).map(el=>{
        insist(el.value!=='','To correct an existing result, enter its replacement.');
        const {subject,exam}=el.dataset;
        return {studentId:student.id,year:f.year,term:f.term,subject,exam,score:pre?null:+el.value,descriptor:pre?el.value:'',comment:existing.get(subject+'|'+exam)?.comment||''};
      });
      if(rows.length) await API.save('saveMarks',{rows});
    },'Save term marks',true);
};
