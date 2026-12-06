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
