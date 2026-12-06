/* Student register, subjects, school calendar and timetable. */
function feeSelectionCards(form,previous,getGrade){
  const host=$('[data-fee-selector]',form),settings=db.settings,drafts=new Map();let year=+settings.year;
  const years=[...new Set([+settings.year-1,+settings.year,+settings.year+1,+settings.year+2,...Object.keys(previous?.feePlans||{}).map(k=>+k.split(':')[0])])].sort((a,b)=>a-b);
  function period(y,t){
    const grade=getGrade(),key=JSON.stringify([grade,y,t]);if(drafts.has(key))return drafts.get(key);
    const old=previous?studentFeePlan(previous,settings,y,t):null,current=y===+settings.year&&t===+settings.term;
    const locked=Boolean(old&&old.grade!==grade&&!current),catalog=settings.feeMap[grade]||{};
    const rates=Object.fromEntries(Object.entries(catalog).map(([name,amount])=>[name,+amount]));
    if(old && (old.grade===grade||locked))for(const i of old.items)rates[i.name]=i.amount;
    const names=old?old.items.map(i=>i.name).filter(n=>Object.hasOwn(rates,n)):(!previous && current?['Tuition','Activity','Resources'].filter(n=>Object.hasOwn(rates,n)):[]);
    const draft={grade,year:y,term:t,rates,items:new Set(names),locked,changed:current&&(!previous||previous.grade!==grade||!previous.feePlans)};
    drafts.set(key,draft);return draft;
  }
  function totals(){const amounts=[1,2,3].map(t=>{const d=period(year,t);return feeSum([...d.items].map(name=>({amount:d.rates[name]})))});
    $('[data-fee-totals]',host).innerHTML=[...amounts,amounts.reduce((n,a)=>n+Math.round(a*100),0)/100].map((a,i)=>`<div><small>${i===3?'Year total':'Term '+(i+1)}</small><strong>${money(a)}</strong></div>`).join('');
  }
  function draw(){const plans=[1,2,3].map(t=>period(year,t)),names=[...new Set(plans.flatMap(p=>Object.keys(p.rates)))];
    host.innerHTML=`<div class="spread"><div><div class="eyebrow">PARENT / GUARDIAN SELECTION</div><h3>${E(getGrade())} fee card</h3></div>${selectField('Fee plan year','feePlanYear',years,year)}</div><p class="sub">Tick each fee for the terms it applies. Leave transport unchecked for own transport, and boarding unchecked for a day student. For a one-off fee, select only its billing term.</p><div class="fee-choice-grid">${names.map(name=>`<fieldset class="fee-choice"><legend>${E(name)}</legend><div>${plans.map(d=>`<label><input type="checkbox" data-fee-name="${E(name)}" data-fee-term="${d.term}" aria-label="${E(name)} Term ${d.term}" ${d.items.has(name)?'checked':''} ${d.locked||!Object.hasOwn(d.rates,name)?'disabled':''}><span>Term ${d.term}<small>${Object.hasOwn(d.rates,name)?money(d.rates[name]):'Not offered'}</small></span></label>`).join('')}</div></fieldset>`).join('')}</div><div class="fee-plan-totals" data-fee-totals aria-live="polite"></div><p class="sub">Only checked items are charged. Saved rates are retained for that student and term.</p>`;
    form.feePlanYear.onchange=()=>{year=+form.feePlanYear.value;draw()};totals();
  }
  host.addEventListener('change',e=>{if(!e.target.matches('[data-fee-name]'))return;const el=e.target,d=period(year,+el.dataset.feeTerm);if(d.locked)return;const name=el.dataset.feeName;if(el.checked)d.items.add(name);else d.items.delete(name);d.changed=true;totals()});
  form.feeChoices=()=>[...drafts.values()].filter(d=>d.grade===getGrade()&&d.changed&&!d.locked).map(d=>({year:d.year,term:d.term,items:[...d.items]}));
  draw();return draw;
}
const Students = {
  form(id) {
    const s = db.students.find((x) => x.id === id) || {
      id: uid(),
      grade: page==='senior'?(view.grade||'Grade 10'):"Grade 1",
      status: "Active",
      joined: today(),
      payable: feeFor(db.settings, page==='senior'?(view.grade||'Grade 10'):'Grade 1'),
    };
    UI.dialog(
      id ? "Edit student" : "Register a student",
      `<p class="sub">Student details are saved to ${E(campus().name)}.</p><div class="form-grid">${field("Full name", "name", s.name, "text", 'required minlength="2" maxlength="100"')}${field("Admission number", "admission", s.admission, "text", 'required minlength="2" maxlength="30"')}${selectField("Gender", "gender", ["Female", "Male", "Other"], s.gender)}${field("Date of birth", "dob", s.dob, "date", `required max="${today()}"`)}${selectField("Grade / class", "grade", GRADES, s.grade)}${field("Stream", "stream", s.stream)}<div class="full" id="senior-fields"></div><div class="full form-section">Guardian details</div>${field("Guardian name", "guardian", s.guardian, "text", "required")}${field("Phone number", "phone", s.phone, "tel")}${field("Email address", "email", s.email, "email")}${selectField("Enrollment status", "status", ["Active", "Inactive", "Graduated"], s.status)}${field("Student portrait", "photo", "", "file", 'accept="image/png,image/jpeg,image/webp"')}<section class="full form-section" data-fee-selector></section></div>`,
      async (f, form) => {
        await API.save("saveStudent", {
          ...f,
          id: s.id,
          joined: s.joined,
          feeSelections:form.feeChoices(),
          portrait: await imageData(form.photo.files[0], s.portrait),
        });
      },
      id ? "Save student" : "Register student",
      true,
      (form) => {
        const refreshFees=feeSelectionCards(form,id?s:null,()=>form.grade.value);
        const draw = () => {
          const box = $("#senior-fields");
          box.innerHTML =
            schoolLevel(form.grade.value) === "Senior" ? pathwayFields(s) : "";
          if (box.innerHTML) bindPathway(form);
        };
        form.grade.onchange = () => {
          refreshFees();
          draw();
        };
        draw();
      },
    );
  },
  detail(id) {
    const s = db.students.find((x) => x.id === id);
    if (!s) return;
    UI.dialog(
      "Student profile",
      `<div class="row">${s.portrait ? `<img class="avatar profile-large" src="${E(s.portrait)}" alt="Student portrait">` : `<span class="avatar profile-large">${E(initials(s.name))}</span>`}<div><h2>${E(s.name)}</h2><p class="sub">${E(s.admission)} · ${E(s.grade)}</p></div></div><div class="list-details">${[
        ["School level", schoolLevel(s.grade)],
        ["Stream", s.stream || "Unassigned"],
        ["Guardian", s.guardian],
        ["Phone", s.phone || "Not provided"],
        ["Date of birth", dateFmt(s.dob)],
        ["Status", s.status],
        ["Term payable", money(studentCharge(s,db.settings))],
        ["Fee balance", money(studentCharge(s,db.settings) - paidFor(s.id))],
        ["Year’s planned charges", money(studentCharge(s,db.settings,db.settings.year,'year'))],
        ...(s.pathway
          ? [
              ["Pathway", s.pathway],
              ["Track", s.track],
            ]
          : []),
      ]
        .map(([k, v]) => `<div><small>${E(k)}</small><b>${E(v)}</b></div>`)
        .join(
          "",
        )}</div><div class="btn-row">${admin() ? B("Edit student", "studentForm", id, "btn primary", "edit") : ""}${B("View report", "studentReport", id, "btn", "report")}${admin() ? B("Delete", "deleteStudent", id, "btn danger", "trash") : ""}</div>`,
    );
  },
};
function pathwayFields(x = {}) {
  const paths=offeredPaths(db.settings),p=paths.includes(x.pathway)?x.pathway:paths[0];
  return `<div class="form-grid">${selectField("Senior pathway", "pathway", paths, p)}${selectField("Pathway track", "track", PATHS[p].tracks, x.track)}<div class="info-box full" id="career">${E(PATHS[p].careers)}</div></div>`;
}
function bindPathway(f) {
  f.pathway.onchange = () => {
    f.track.innerHTML = opt(PATHS[f.pathway.value].tracks, "");
    $("#career", f).textContent =
      "Career directions: " + PATHS[f.pathway.value].careers;
  };
}
function searchControl(label = "Search students…") {
  return `<label class="searchbox">${icon("search", 16)}<input type="search" id="search" aria-label="${E(label)}" placeholder="${E(label)}" value="${E(view.q || "")}"></label>`;
}
function filterSelect(key, items, value, label) {
  return `<select class="selectbtn" data-filter="${E(key)}" aria-label="${E(label)}">${opt(items, value)}</select>`;
}
function filterStudents() {
  const q = (view.q || "").toLowerCase();
  return db.students.filter(
    (s) =>
      (!view.grade || s.grade === view.grade) &&
      (!q ||
        [s.name, s.admission, s.guardian].join(" ").toLowerCase().includes(q)),
  );
}
function pagination(count, size = 15) {
  const pn = view.p || 1;
  return `<div class="table-footer"><span>${count ? `${(pn - 1) * size + 1}–${Math.min(pn * size, count)} of ${count.toLocaleString()}` : "0"} records</span><div class="row">${pn > 1 ? B("Previous", "paginate", pn - 1, "btn") : ""}<span>Page ${pn} / ${Math.max(1, Math.ceil(count / size))}</span>${pn * size < count ? B("Next " + icon("right", 12), "paginate", pn + 1, "btn") : ""}</div></div>`;
}
function pageSlice(rows, size = 15) {
  if(printingAllRows)return rows;
  return rows.slice(((view.p || 1) - 1) * size, (view.p || 1) * size);
}
pages.students = () => {
  const ss = filterStudents();
  return (
    title(
      "Student register",
      "Manage student profiles, classes and enrollment.",
      B("Register student", "studentForm", null, "btn primary", "plus"),
    ) +
    `<section class="card"><div class="toolbar">${searchControl()}${filterSelect("grade", [["", "All grades"], ...GRADES], view.grade, "Filter grade")}<span class="tag">${ss.length} students</span></div>${table(
      ["Student", "Class", "Level", "Guardian", "Status", ""],
      pageSlice(ss).map((s, i) =>
        tr([
          person(s, i),
          E(s.grade),
          E(schoolLevel(s.grade)),
          E(s.guardian),
          `<span class="tag ${s.status === "Active" ? "active" : ""}">${E(s.status)}</span>`,
          B("View " + icon("right", 12), "studentDetail", s.id, "textbtn"),
        ]),
      ),
    )}${pagination(ss.length)}</section>`
  );
};
pages.subjects = () => {
  const ss = db.subjects.filter(
    (s) => !view.q || s.name.toLowerCase().includes(view.q.toLowerCase()),
  );
  return (
    title(
      "Subjects",
      "Your school’s learning areas and teaching assignments.",
      B("Add subject", "subjectForm", null, "btn primary", "plus"),
    ) +
    `<div class="toolbar card" style="margin-bottom:15px">${searchControl("Search subjects…")}<span class="tag">${ss.length} learning areas</span></div><div class="tile-grid">${ss.map((s, i) => `<article class="card card-pad subject-card"><div class="spread"><span class="iconbox ${["purple", "green", "orange", "blue"][i % 4]}">${icon("book")}</span>${B(icon("edit", 15), "subjectForm", s.id, 'iconbtn" aria-label="Edit subject')}</div><h3>${E(s.name)}</h3><p>${E(s.code)} · ${E(s.level)}<br>${E(s.teacher || "Teacher unassigned")}</p></article>`).join("") || empty("No matching subjects")}</div>`
  );
};
pages.senior = () => {
  const paths=offeredPaths(db.settings),all=db.students.filter(s=>schoolLevel(s.grade)==='Senior'),rows=filterStudents().filter(s=>schoolLevel(s.grade)==='Senior' && (!view.pathway||s.pathway===view.pathway));
  return title('Senior school','Grades 10–12 · Pathway enrollment and class registers.',B('Register senior student','studentForm',null,'btn primary','userplus'))+`<div class="tile-grid">${paths.map((p,i)=>`<article class="card card-pad"><span class="iconbox ${['purple','green','orange'][i]}">${icon(['chart','book','award'][i])}</span><h3 class="section-gap">${E(p)}</h3><p class="sub">${all.filter(s=>s.pathway===p).length} students · Grades 10–12</p>${B('View marklist →','seniorMarklist',p,'textbtn')}</article>`).join('')}</div><section class="card section-gap"><div class="toolbar">${searchControl()}${filterSelect('grade',[['','All senior grades'],...GRADES.slice(-3)],view.grade,'Senior grade')}${filterSelect('pathway',[['','All pathways'],...paths],view.pathway,'Senior pathway')}</div>${table(['Student','Grade','Pathway','Track',''],pageSlice(rows).map((s,i)=>tr([person(s,i),E(s.grade),E(s.pathway),E(s.track),B('View','studentDetail',s.id,'btn')])))}${pagination(rows.length)}</section>`;
};
actions.seniorMarklist=p=>UI.go('marklists',{level:'Senior',grade:'Grade 10',pathway:p});
Object.assign(actions, {
  studentForm: (id) => Students.form(id),
  studentDetail: (id) => Students.detail(id),
  studentReport: (id) => UI.go("reports", { studentId: id }),
  deleteStudent: (id) =>
    UI.confirm(
      "Delete student?",
      "This permanently removes the student and their assessments. Students with payments must be archived instead.",
      () => API.save("deleteStudent", { id }),
      "Delete student",
    ),
  paginate: (n) => {
    view.p = n;
    UI.refresh();
  },
  subjectForm(id) {
    const s = db.subjects.find((x) => x.id === id) || { id: uid() };
    UI.dialog(
      id ? "Edit subject" : "Add a subject",
      `<div class="form-grid">${field("Subject name", "name", s.name, "text", "required")}${field("Subject code", "code", s.code, "text", "required")}${selectField("School level", "level", ["All levels", "Pre-School", "Primary", "Primary & Junior", "Junior", "Senior"], s.level)}${field("Teacher", "teacher", s.teacher)}</div>${id ? `<div class="section-gap">${B("Delete subject", "deleteSubject", id, "textbtn", "trash")}</div>` : ""}`,
      (f,form) => API.save("saveSubject", { ...f, id: s.id, pathways:new FormData(form).getAll('subjectPath') }),
      "Save subject",
      false, form=>{const box=document.createElement('div');box.className='section-gap';box.innerHTML=`<h3>Senior pathway availability</h3><p class="sub">Select the pathways that offer this subject in Grades 10–12.</p>${offeredPaths(db.settings).map(p=>`<label class="checkline"><input type="checkbox" name="subjectPath" value="${E(p)}" ${subjectPaths(s).includes(p)?'checked':''}>${E(p)}</label>`).join('')}`;$('.dialog-body',form).append(box)},
    );
  },
  deleteSubject: (id) =>
    UI.confirm(
      "Delete subject?",
      "Only subjects without recorded marks can be deleted.",
      () => API.save("deleteSubject", { id }),
      "Delete subject",
    ),
});
let searchTimer;
document.addEventListener("input", (e) => {
  if (e.target.id === "search") {
    clearTimeout(searchTimer);
    const q = e.target.value;
    searchTimer = setTimeout(() => {
      view.q = q;
      view.p = 1;
      UI.refresh();
      const input = $("#search");
      if (input) {
        input.focus();
        input.setSelectionRange(q.length, q.length);
      }
    }, 120);
  }
});
pages.transition = () => {
  const ss = db.students.filter(
    (x) => x.grade === "Grade 9" && x.status === "Active",
  );
  return (
    title(
      "Junior-to-senior transition",
      "Assign a pathway and enroll Grade 9 leavers into senior school.",
    ) +
    `<div class="tile-grid">${Object.entries(PATHS).filter(([k])=>offeredPaths(db.settings).includes(k))
      .map(
        ([name, v], i) =>
          `<div class="card card-pad"><span class="iconbox ${["purple", "green", "orange"][i]}">${icon(["chart", "book", "award"][i])}</span><h3 class="section-gap">${E(name)}</h3><p class="sub">${E(v.careers)}</p></div>`,
      )
      .join(
        "",
      )}</div><div class="card section-gap"><div class="table-head"><h2>Grade 9 leavers</h2><p class="sub">${ss.length} students eligible for transition</p></div>${table(
      ["Student", "Current class", "New class", ""],
      ss.map((s, i) =>
        tr([
          person(s, i),
          "Grade 9",
          "Grade 10",
          B("Assign pathway", "transition", s.id, "btn"),
        ]),
      ),
    )}</div>`
  );
};
actions.transition = (id) => {
  const s = db.students.find((x) => x.id === id);
  UI.dialog(
    "Transition to senior school",
    `<p class="sub">${E(s.name)} · ${E(s.admission)}</p>${pathwayFields()}<section class="section-gap" data-fee-selector></section>`,
    (f,form) => API.save("savePathway", { ...f, studentId: id,feeSelections:form.feeChoices() }),
    "Enroll in Grade 10",
    true,
    form=>{bindPathway(form);feeSelectionCards(form,s,()=>'Grade 10')},
  );
};
function calendarEvents() {
  return [
    ...db.events,
    ...db.settings.terms.flatMap((t, i) => [
      {
        id: "term" + i + "s",
        date: t.start,
        title: "Term " + (i + 1) + " begins",
        category: "Term date",
        description: "First day of the academic term.",
      },
      {
        id: "term" + i + "e",
        date: t.end,
        title: "Term " + (i + 1) + " ends",
        category: "Term date",
        description: "Last day of the academic term.",
      },
    ]),
  ];
}
pages.calendar = () => {
  const date = new Date((view.month || today().slice(0, 7)) + "-01T12:00:00"),
    n = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate(),
    before = (date.getDay() + 6) % 7,
    ev = calendarEvents(),
    mo =
      date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
  return (
    title(
      "School calendar",
      "Term dates, academic activities and school events.",
      admin() ? B("Add event", "eventForm", null, "btn primary", "plus") : "",
    ) +
    `<section class="card card-pad"><div class="spread calendar-head"><h2>${date.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</h2><div class="btn-row">${B("Previous", "calMonth", -1)}${B("Today", "calMonth", 0)}${B("Next", "calMonth", 1)}</div></div><div class="table-scroll section-gap"><div class="calendar-grid">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((x) => `<div class="cal-label">${x}</div>`).join("")}${Array.from(
      { length: Math.ceil((n + before) / 7) * 7 },
      (_, i) => {
        const day = i - before + 1,
          d = mo + "-" + String(day).padStart(2, "0");
        return day < 1 || day > n
          ? '<div class="cal-day off"></div>'
          : `<div class="cal-day ${d === today() ? "today" : ""}"><b>${day}</b>${ev
              .filter((e) => e.date === d)
              .map((e) => B(E(e.title), "eventDetail", e.id, "cal-event"))
              .join("")}</div>`;
      },
    ).join(
      "",
    )}</div></div></section><section class="card card-pad section-gap"><h2>This month’s agenda</h2><div class="event-list">${eventRows(ev.filter((e) => e.date.startsWith(mo)).sort((a, b) => a.date.localeCompare(b.date)))}</div></section>`
  );
};
Object.assign(actions, {
  calMonth: (n) => {
    const d = new Date((view.month || today().slice(0, 7)) + "-01T12:00:00");
    d.setMonth(d.getMonth() + n);
    view.month = n
      ? d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0")
      : today().slice(0, 7);
    UI.refresh();
  },
  eventDetail: (id) => {
    const e = calendarEvents().find((x) => x.id === id);
    if (!e) return;
    UI.dialog(
      "Calendar event",
      `<span class="tag">${E(e.category)}</span><h2 class="section-gap">${E(e.title)}</h2><div class="event-detail-date">${E(dateFmt(e.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}</div><p class="help-text">${E(e.description)}</p>${admin() && !id.startsWith("term") ? `<div class="btn-row section-gap">${B("Edit event", "eventForm", id, "btn", "edit")}${B("Delete event", "deleteEvent", id, "btn danger", "trash")}</div>` : ""}`,
    );
  },
  eventForm: (id) => {
    const e = db.events.find((x) => x.id === id) || {
      id: uid(),
      date: today(),
    };
    UI.dialog(
      id ? "Edit event" : "Create a calendar event",
      `<div class="form-grid"><div class="full">${field("Event title", "title", e.title, "text", "required")}</div>${field("Event date", "date", e.date, "date", "required")}${selectField("Category", "category", ["Academic", "Meeting", "Co-curricular", "Holiday", "School event"], e.category)}<label class="field full">Description<textarea name="description">${E(e.description)}</textarea></label></div>`,
      (f) => API.save("saveEvent", { ...f, id: e.id }),
      "Save event",
    );
  },
  deleteEvent: (id) =>
    UI.confirm(
      "Remove event?",
      "This event will be removed from all school calendars.",
      () => API.save("deleteEvent", { id }),
      "Remove event",
    ),
});
const DAYS=['Mon','Tue','Wed','Thu','Fri'],DAY_NAMES=['Monday','Tuesday','Wednesday','Thursday','Friday'];
function timetableSelection(){
  const permitted=admin()?GRADES:session.role==='Teacher'?GRADES.filter(g=>db.assignments.some(a=>a.grade===g)):GRADES.filter(g=>g===db.students[0]?.grade);
  const sections=LEVELS.filter(l=>permitted.some(g=>schoolLevel(g)===l));
  const section=sections.includes(view.ttSection)?view.ttSection:'';
  const classes=permitted.filter(g=>!section||schoolLevel(g)===section);
  const grade=classes.includes(view.ttGrade)?view.ttGrade:'';
  return {sections,section,classes,grade,shown:grade?[grade]:classes};
}
function timetableGrid(grades,print=false){
  if(!grades.length)return empty('No assigned classes','Ask the administrator to assign a teaching group.');
  const slots=bellSchedule(db.settings),lookup=new Map(db.timetable.map(t=>[[t.grade,t.day,t.period].join('|'),t])),subjects=new Map(db.subjects.map(s=>[s.id,s.name]));
  const headings=['Day','Class',...slots.map(s=>`<span>${E(s.start)}–${E(s.end)}</span><small>${E(s.label)}</small>`)];
  return table(headings,DAYS.flatMap((day,i)=>grades.map((grade,j)=>`<tr class="${j===0?'day-start':''}"><td><b>${DAY_NAMES[i]}</b></td><td>${E(grade)}</td>${slots.map(slot=>{
    if(!slot.period)return `<td class="tt-break">${E(slot.label)}</td>`;
    const t=lookup.get([grade,day,slot.period].join('|')),content=t?`<b>${E(subjects.get(t.subject)||'Learning area')}</b><small>${E(t.teacher)}</small>`:'—';
    return `<td>${admin()&&!print?B(t?content:'+ Add lesson','lesson',{grade,day,period:slot.period},'timetable-cell'+(t?'':' empty-cell')):content}</td>`;
  }).join('')}</tr>`)),'school-timetable');
}
pages.timetable = () => {
  const f=timetableSelection();
  return (
    title(
      "Class timetable",
      admin()
        ? "Select a time slot to assign a subject and teacher."
        : "Your weekly class schedule.",
      (admin()?B('Edit times & breaks','bellEditor',null,'btn','clock'):'')+B("Print timetable", "printTimetable", null, "btn primary", "print"),
    ) +
    `<div class="card card-pad"><div class="spread calendar-head"><div><h2>Weekly schedule</h2><p class="sub">${E(f.section||'All sections')} · ${f.shown.length} class${f.shown.length===1?'':'es'}</p></div><div class="filters">${academicStaff()?filterField('School section','ttSection',[['','All sections'],...f.sections],f.section)+filterField('Class','ttGrade',[['','All classes'],...f.classes],f.grade):`<span class="tag">${E(f.shown.join(', '))}</span>`}</div></div><div class="section-gap">${timetableGrid(f.shown)}</div></div>`
  );
};
actions.lesson = (f) => {
  const t =
    db.timetable.find(
      (x) => x.grade === f.grade && x.day === f.day && x.period === f.period,
    ) || {};
  UI.dialog(
    "Assign a lesson",
    `<p class="sub">${E(f.grade)} · ${E(f.day)} · Period ${f.period} (${E(bellSchedule(db.settings).find(s=>s.period===f.period)?.start)})</p><div class="form-grid">${selectField(
      "Subject",
      "subject",
      db.subjects.map((x) => [x.id, x.name]),
      t.subject,
    )}${field("Teacher", "teacher", t.teacher, "text", "required")}</div>`,
    (r) => API.save("saveTimetable", { ...f, ...r }),
    "Save lesson",
  );
};
actions.printTimetable=()=>{const f=timetableSelection();insist(f.shown.length,'No classes to print.');return Print.run(Print.document('Weekly timetable · '+(f.grade||f.section||'All classes'),`<p>Term ${db.settings.term}, ${db.settings.year} · ${E(f.shown.join(', '))}</p>${timetableGrid(f.shown,true)}`))};
actions.bellEditor=()=>{
  insist(admin(),'Administrator access required.');const original=bellSchedule(db.settings);
  function row(s){return `<div class="bell-slot" data-period="${s.period}"><label class="field">${s.period?'Lesson '+s.period:'Break name'}<input data-label value="${E(s.label)}" required maxlength="32"></label><label class="field">Start<input data-start type="time" value="${E(s.start)}" required></label><label class="field">End<input data-end type="time" value="${E(s.end)}" required></label>${s.period?'':`<button type="button" class="textbtn" data-remove-break>Remove break</button>`}</div>`}
  UI.dialog('Daily times & breaks',`<p class="sub">Applies to all five days and all sections. Add a break and adjust adjacent lesson times so that slots do not overlap. Existing lessons stay attached to their period.</p><div id="bell-slots">${original.map(row).join('')}</div><button class="btn section-gap" type="button" id="add-break">${icon('plus',14)} Add break</button>`,async(_,form)=>{
    const slots=$$('.bell-slot',form).map(el=>({period:+el.dataset.period,label:$('[data-label]',el).value,start:$('[data-start]',el).value,end:$('[data-end]',el).value}));await API.save('saveSettings',{bellSchedule:checkedSchedule(slots)});
  },'Save times & breaks',true,form=>{const host=$('#bell-slots',form);$('#add-break',form).onclick=()=>{host.insertAdjacentHTML('beforeend',row({period:0,label:'Break',start:'',end:''}));form.closest('.modal-back').dataset.changed='1';host.lastElementChild.querySelector('input').focus()};host.onclick=e=>{const b=e.target.closest('[data-remove-break]');if(b){b.closest('.bell-slot').remove();form.closest('.modal-back').dataset.changed='1'}}});
};
pages.users = () =>
  title(
    "Workspace users",
    "Role-based access to your campus workspace.",
    B("Admin credentials", "password", null, "btn", "shield") + B('Add accounts clerk','addStaff',CLERK,'btn','wallet')+B('Add teacher','addStaff','Teacher','btn primary','userplus'),
  ) +
  `<section class="card card-pad"><h2>Access roles</h2><p class="sub">Teachers manage results only for assigned classes and subjects. Accounts clerks record payments and manage fee documents. Student and parent access stays limited to the individual learner.</p></section><section class="card section-gap"><div class="table-head"><h2>Staff accounts</h2><p class="sub">Create credentials, assign teaching responsibilities or revoke access.</p></div>${table(['Name','Username','Role','Teaching assignments',''],db.users.filter(x=>['Teacher',CLERK].includes(x.role)).map(t=>tr([E(t.name),E(t.username),E(t.role),t.role==='Teacher'?B(`${t.assignments?.length||0} assignments · Edit`,'assignTeacher',t.id,'btn'):'Finance only',B('Revoke access','removeTeacher',t.id,'btn danger')])) )}</section>`;
actions.addStaff = role => UI.dialog(`Create ${role.toLowerCase()} account`,`<p class="sub">${role==='Teacher'?'Set teaching assignments after creating this account. No classes are accessible until assigned.':'This account can collect fees, issue receipts and prepare reminders.'} Share credentials privately.</p><div class="form-grid">${field('Full name','name','','text','required maxlength="100"')}${field('Username','username','','text','required minlength="3" maxlength="80"')}${field('Password','password','','password','required minlength="10" maxlength="256" autocomplete="new-password"')}</div>`,async f=>{
  const action=role===CLERK?'addClerk':'addTeacher';
  if (!isDemo()) {await API.save(action,f);return;}
  const users=store.get('demoTeachers',[]),username=f.username.trim().toLowerCase(),salt=uid();
  insist(!users.some(x=>x.username===username) && username!==store.get('demoUser','admin').toLowerCase(),'Username already exists.');
  insist(/^[a-z0-9_.@-]{3,80}$/.test(username),'Use a valid username.');const t={id:'staff:'+uid(),role,name:f.name.trim(),username,assignments:[]};
  store.set('demoTeachers',[...users,{...t,salt,hash:await hashBrowser(salt+':'+f.password)}]);db.users.push(t);demoActivity(action,'Created '+role+' account · '+t.name);UI.refresh();UI.toast('Staff account created.');
},'Create account');
actions.addTeacher=()=>actions.addStaff('Teacher');
actions.assignTeacher=id=>{
  const t=db.users.find(x=>x.id===id && x.role==='Teacher');if(!t)return;
  const original=t.assignments||[], initial=original[0]||{grade:'Grade 7'};
  let list=[...original];
  UI.dialog('Teaching assignments',`<p class="sub">${E(t.name)} · Choose a class, then mark each subject this teacher teaches. Switch classes to add more; all selections are kept until you save.</p><fieldset class="assignment-grades"><legend>Class</legend>${GRADES.map(g=>`<label><input type="radio" name="grade" value="${E(g)}" ${g===initial.grade?'checked':''}>${E(g)}</label>`).join('')}</fieldset><div class="form-grid section-gap"><div id="assign-path"></div>${selectField('Stream','stream',[['','All streams']],'')}</div><div class="section-gap" id="assign-subjects"></div><div class="section-gap" id="assignment-list"></div>`,async()=>{
    const assignments=checkAssignments(list,db);
    if(!isDemo())return API.save('assignTeacher',{id,assignments,previous:original});
    const users=store.get('demoTeachers',[]);const user=users.find(x=>x.id===id);insist(user,'Account not found.');insist(JSON.stringify(user.assignments||[])===JSON.stringify(original),'Assignments changed in another session. Reload before editing.');user.assignments=assignments;store.set('demoTeachers',users);t.assignments=assignments;demoActivity('assignTeacher',`${t.name} · ${assignments.length} subject assignments across ${new Set(assignments.map(a=>a.grade)).size} classes`);UI.refresh();UI.toast('Teaching assignments saved.');
  },'Save assignments',true,form=>{
    const scope=()=>({grade:form.grade.value,pathway:form.pathway?.value||'',stream:form.stream.value});
    const matches=(a,s,subject)=>a.grade===s.grade&&a.stream===s.stream&&a.pathway===s.pathway&&a.subject===subject;
    const summary=()=>{const classes=new Set(list.map(a=>a.grade)).size;$('#assignment-list').innerHTML=`<h3>Assignment summary</h3><p class="sub" aria-live="polite">${list.length} subject assignment${list.length===1?'':'s'} across ${classes} class${classes===1?'':'es'}. Changes take effect after saving.</p>`+(list.length?table(['Class / stream / pathway','Subject',''],list.map((a,i)=>tr([E([a.grade,a.stream||'All streams',a.pathway].filter(Boolean).join(' · ')),E(db.subjects.find(s=>s.id===a.subject)?.name||a.subject),`<button type="button" class="textbtn" data-remove-scope="${i}">Remove</button>`]))):'');$$('[data-remove-scope]',form).forEach(b=>b.onclick=()=>{list.splice(+b.dataset.removeScope,1);form.closest('.modal-back').dataset.changed='1';subjects();summary()})};
    const subjects=()=>{const s=scope(),available=db.subjects.filter(sub=>subjectFits(sub,s.grade,s.pathway,db.settings));$('#assign-subjects').innerHTML=`<h3>Subjects taught in ${E(s.grade)}</h3><p class="sub">Each subject has its own selection for this class, stream and pathway.</p>`+available.map((sub,i)=>{const assigned=list.some(a=>matches(a,s,sub.id));return `<fieldset class="assignment-subject"><legend>${E(sub.name)}</legend>${[['yes','Assigned',assigned],['no','Not assigned',!assigned]].map(([v,label,on])=>`<label><input type="radio" name="assignment-${i}" data-scope-subject="${E(sub.id)}" value="${v}" ${on?'checked':''}>${label}</label>`).join('')}</fieldset>`}).join('');};
    const change=(first=false)=>{const g=form.grade.value;$('#assign-path').innerHTML=schoolLevel(g)==='Senior'?selectField('Pathway','pathway',offeredPaths(db.settings),first?initial.pathway:''):'';$('#assign-path').hidden=!form.pathway;if(form.pathway)form.pathway.onchange=subjects;form.stream.innerHTML=opt([['','All streams'],...new Set([...db.students.filter(s=>s.grade===g).map(s=>s.stream),...list.filter(a=>a.grade===g).map(a=>a.stream)].filter(Boolean))],first?initial.stream:'');subjects()};
    $$('input[name="grade"]',form).forEach(r=>r.onchange=()=>change());form.stream.onchange=subjects;
    $('#assign-subjects').onchange=e=>{const sub=e.target.dataset.scopeSubject;if(!sub)return;const s=scope();list=list.filter(a=>!matches(a,s,sub));if(e.target.value==='yes')list.push({...s,subject:sub});summary()};
    change(true);summary();
  });
};
actions.removeTeacher = id => UI.confirm('Revoke staff access?','This staff member will no longer be able to access this campus database.',async()=>{
  if (!isDemo()) return API.save('removeTeacher',{id});
  store.set('demoTeachers',store.get('demoTeachers',[]).filter(t=>t.id!==id));db.users=db.users.filter(t=>t.id!==id);demoActivity('removeTeacher','Revoked staff access');UI.refresh();UI.toast('Staff access revoked.');
},'Revoke access');
actions.password = () => Auth.password(false);
