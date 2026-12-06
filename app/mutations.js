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
