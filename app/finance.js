/* Fee ledger, receipts and personalized outstanding balance notices. */
const Fees = {
  receipt(p) {
    const s = db.students.find((x) => x.id === p.studentId);
    return Print.document(
      "Official payment receipt",
      `<div class="list-details">${[
        ["Receipt reference", p.ref],
        ["Payment date", dateFmt(p.date)],
        ["Student", s?.name],
        ["Admission number", s?.admission],
        ["Class", s?.grade],
        ["Academic period", `Term ${p.term}, ${p.year}`],
      ]
        .map(([k, v]) => `<div><small>${E(k)}</small><b>${E(v)}</b></div>`)
        .join(
          "",
        )}</div>${table(["Description", "Method", "Amount received"], [tr([`School fees · Term ${p.term}`, E(p.method), money(p.amount)])], '', ['Total received','',money(p.amount)])}<p class="section-gap">Received by: <b>${E(p.receivedBy)}</b></p><p>Thank you for your payment. Please retain this receipt for your records.</p>${Print.sign("Accountant")}`,
    );
  },
  reminder(s) {
    const c=db.settings,charge=studentCharge(s,c), balance = charge - paidFor(s.id);
    return Print.document(
      "School fee reminder",
      `<p class="section-gap">${dateFmt(today())}</p><p>Dear ${E(s.guardian || "Parent / Guardian")},</p><p>This is a reminder of the outstanding school fees for <b>${E(s.name)}</b> (${E(s.admission)}), ${E(s.grade)}, Term ${c.term} of ${c.year}.</p>${table(["Selected fee item","Agreed charge"],(studentFeePlan(s,c)?.items||[]).map(i=>tr([E(i.name),money(i.amount)])))}${table(["Payable fees", "Payments received", "Outstanding balance"], [tr([money(charge), money(paidFor(s.id)), `<b>${money(balance)}</b>`])])}<h3>Payment instructions</h3>${c.banks.map((b) => `<p><b>${E(b.name)}</b> · ${E(b.account)} · Account ${E(b.number)}</p>`).join("")}${c.paybill ? `<p><b>M-Pesa Paybill:</b> ${E(c.paybill)} · Account: ${E(c.accountFormat)} (${E(s.admission)})</p>` : ""}${c.airtel ? `<p><b>Airtel Money:</b> ${E(c.airtel)} · ${E(c.airtelName)}</p>` : ""}<p>Quote admission number <b>${E(s.admission)}</b> with your payment. For assistance, contact the school accounts office at ${E(c.phone)}.</p>${Print.sign("Accountant")}`,
    );
  },
  paymentForm(studentId) {
    const id = uid();
    UI.dialog(
      "Collect a fee payment",
      `<p class="sub">Record a payment and generate its official receipt.</p><div class="form-grid"><div class="full">${selectField(
        "Student",
        "studentId",
        db.students.map((s) => [s.id, s.name + " · " + s.admission]),
        studentId,
      )}</div><div class="info-box full" id="balance-note"></div>${field("Payment date", "date", today(), "date", "required")}${field("Amount received (KSh)", "amount", "", "number", 'required min=".01" step=".01"')}${selectField("Payment method", "method", ["Cash", "Bank", "M-Pesa Paybill", "Airtel Money"], "M-Pesa Paybill")}${field("Payment reference", "ref", "", "text", 'required maxlength="80"')}${field("Received by", "receivedBy", admin()?db.settings.adminName:session.name, "text", admin()?"required":"readonly required")}${selectField(
        "Term",
        "term",
        [
          [1, "Term 1"],
          [2, "Term 2"],
          [3, "Term 3"],
        ],
        db.settings.term,
      )}${field("Academic year", "year", db.settings.year, "number", 'required min="2000" max="2100"')}</div>`,
      async (f) => {
        await API.save("savePayment", { ...f, id });
        const p = db.payments.find((x) => x.id === id);
        if (p) actions.receipt(p.id);
      },
      "Save payment & receipt",
      true,
      (form) => {
        const update = () => {
          const s = db.students.find((x) => x.id === form.studentId.value);
          $("#balance-note").textContent =
            `Term ${form.term.value}, ${form.year.value} balance: ` + money(studentCharge(s,db.settings,form.year.value,form.term.value) - paidFor(s.id,form.year.value,form.term.value));
        };
        form.studentId.onchange = update;
        form.year.onchange=update;form.term.onchange=update;
        update();
      },
    );
  },
};
function totals(year=db.settings.year,term=db.settings.term) {
  const payable = db.students.reduce((a, s) => a + studentCharge(s,db.settings,year,term), 0),
    paid = db.students.reduce((a, s) => a + paidFor(s.id,year,term), 0);
  return `<div class="summary-grid">${metric("wallet", "blue", "Total payable", money(payable), `${year} · ${term==='year'?'Annual planned charges':'Term '+term+' charges'}`)}${metric("cash", "green", "Total received", money(paid), "Payments for this period")}${metric("clock", "orange", "Outstanding balance", money(payable - paid), "Net of credit balances")}</div>`;
}
function feeTable(reminders = false) {
  const year=reminders?db.settings.year:+(view.feeYear||db.settings.year),term=reminders?db.settings.term:(view.feeTerm||db.settings.term),charge=s=>studentCharge(s,db.settings,year,term),paidAmount=s=>paidFor(s.id,year,term);
  const years=[...new Set([db.settings.year,...db.students.flatMap(s=>Object.keys(s.feePlans||{}).map(k=>+k.split(':')[0])),...db.payments.map(p=>+p.year)])].sort((a,b)=>b-a);
  const ss = filterStudents().filter(
    (s) => !reminders || charge(s) > paidAmount(s),
  );
  const payable = ss.reduce((n,s) => n + charge(s), 0);
  const paid = ss.reduce((n,s) => n + paidAmount(s), 0);
  return `<section class="card"><div class="toolbar">${financeStaff() ? searchControl() : ""}${financeStaff() ? filterSelect("grade", [["", "All grades"], ...GRADES], view.grade, "Filter grade") : ""}${reminders?`<span class="tag">Term ${term} · ${year}</span>`:filterSelect('feeYear',years,year,'Fee year')+filterSelect('feeTerm',[[1,'Term 1'],[2,'Term 2'],[3,'Term 3'],['year','Whole year']],term,'Fee period')}</div>${table(
    ["Student", "Class", "Payable", "Paid", "Balance", ""],
    pageSlice(ss).map((s, i) =>
      tr([
        person(s, i),
        E(s.grade),
        (term==='year'||studentFeePlan(s,db.settings,year,term))?money(charge(s)):'Not planned',
        money(paidAmount(s)),
        `<b>${money(charge(s) - paidAmount(s))}</b>`,
        reminders
          ? `<div class="btn-row">${B("Reminder", "reminder", s.id, "btn", "report")}${B('WhatsApp','whatsappReminder',s.id,'btn')}</div>`
          : B("History", "feeHistory", s.id, "btn", "clock"),
      ]),
    ),
    '', ['Filtered total', `${ss.length} students`, money(payable), money(paid), money(payable - paid), ''],
  )}${pagination(ss.length)}</section>`;
}
pages.fees = () =>
  title(
    financeStaff() ? "Fee register" : "My fee balance",
    "Selected fee items, payments and balances. Annual totals include only planned terms.",
    B('Class fee cards','classFeeCards',null,'btn','wallet')+(financeStaff()
      ? B("Collect payment", "paymentForm", null, "btn primary", "plus")
      : ""),
  ) +
  totals(view.feeYear||db.settings.year,view.feeTerm||db.settings.term) +
  feeTable();
pages.collection = () => {
  const ps = [...db.payments]
    .filter((p) => {
      const s = db.students.find((x) => x.id === p.studentId);
      return (
        !view.q ||
        [p.ref, s?.name, s?.admission]
          .join(" ")
          .toLowerCase()
          .includes(view.q.toLowerCase())
      );
    })
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    title(
      "Fee collection",
      "Record payments and issue school receipts.",
      B("Collect payment", "paymentForm", null, "btn primary", "plus"),
    ) +
    `<section class="card"><div class="toolbar">${searchControl("Search payments or students…")}<span class="tag">${ps.length} payments</span></div>${table(
      ["Date", "Student", "Method", "Reference", "Amount", ""],
      pageSlice(ps).map((p) =>
        tr([
          E(dateFmt(p.date)),
          E(db.students.find((s) => s.id === p.studentId)?.name),
          E(p.method),
          E(p.ref),
          `<b>${money(p.amount)}</b>`,
          B("Receipt", "receipt", p.id, "btn", "report"),
        ]),
      ),
      '', ['Filtered total', `${ps.length} payments`, '', '', money(ps.reduce((n,p) => n + Number(p.amount), 0)), ''],
    )}${pagination(ps.length)}</section>`
  );
};
pages.reminders = () =>
  title(
    "Fee reminders",
    "Prepare personalized notices for outstanding term balances.",
    B('WhatsApp reminders','whatsappQueue',null,'btn','bell')+B("Bulk print reminders", "bulkReminders", null, "btn primary", "print"),
  ) + feeTable(true);
Object.assign(actions, {
  classFeeCards(){
    const grades=financeStaff()?GRADES:[...new Set(db.students.map(s=>s.grade))];
    UI.dialog('Class fee cards',`${selectField('Class fee card','catalogGrade',grades,view.grade||grades[0])}<p class="sub section-gap">Class rates are a menu, not a bill. Each student’s payable includes only the items selected for that term.</p><div class="fee-choice-grid" id="class-fee-catalog"></div>`,null,'',true,form=>{
      const show=()=>{$('#class-fee-catalog').innerHTML=Object.entries(db.settings.feeMap[form.catalogGrade.value]||{}).map(([name,amount])=>`<article class="fee-choice"><h3>${E(name)}</h3><p class="sub">${money(amount)} per selected term</p></article>`).join('')||empty('No fee items configured')};form.catalogGrade.onchange=show;show();
    });
  },
  paymentForm: (id) => Fees.paymentForm(id),
  receipt: (id) => {
    const p = db.payments.find((x) => x.id === id);
    if (!p) return;
    UI.dialog(
      "Payment receipt",
      Fees.receipt(p) +
        `<div class="btn-row section-gap">${B("Print / save PDF", "printReceipt", id, "btn primary", "print")}</div>`,
      null,
      "",
      true,
    );
  },
  printReceipt: (id) =>
    Print.run(Fees.receipt(db.payments.find((x) => x.id === id))),
  reminder: (id) =>
    UI.dialog(
      "Fee reminder",
      Fees.reminder(db.students.find((x) => x.id === id)) +
        B("Print reminder", "printReminder", id, "btn primary", "print"),
      null,
      "",
      true,
    ),
  printReminder: (id) =>
    Print.run(Fees.reminder(db.students.find((x) => x.id === id))),
  bulkReminders: () => {
    const ss = filterStudents().filter((s) => studentCharge(s,db.settings) > paidFor(s.id));
    insist(ss.length, "No outstanding balances in this selection.");
    UI.confirm(
      "Print fee reminders?",
      `Prepare ${ss.length} personalized notices. Use the grade or search filter to narrow this selection.`,
      () => Print.run(ss.map(Fees.reminder).join("")),
      "Prepare printout",
    );
  },
  feeHistory: (id) => {
    const s = db.students.find((x) => x.id === id),
      p = db.payments
        .filter((x) => x.studentId === id)
        .sort((a, b) => b.date.localeCompare(a.date));
    const year=+(view.feeYear||db.settings.year),plans=[1,2,3].map(t=>studentFeePlan(s,db.settings,year,t));
    UI.dialog(
      "Student fees & payment history",
      `<h3>${E(s.name)}</h3><p class="sub">${E(s.admission)} · Current term balance: ${money(studentCharge(s,db.settings) - paidFor(id))}</p><h3 class="section-gap">${year} fee card</h3>${table(['Period','Selected items','Payable'],plans.map((plan,i)=>tr(['Term '+(i+1),plan?(plan.items.map(x=>`${E(x.name)}: ${money(x.amount)}`).join(' · ')||'No items selected'):'Not planned',plan?money(feeSum(plan.items)):'—'])),'',['Year total','Planned terms only',money(studentCharge(s,db.settings,year,'year'))])}<h3 class="section-gap">Payment history</h3>${table(
        ["Date", "Amount", "Method", ""],
        p.map((x) =>
          tr([
            E(dateFmt(x.date)),
            money(x.amount),
            E(x.method),
            B("Receipt", "receipt", x.id, "textbtn"),
          ]),
        ),
        '', ['Total paid', money(p.reduce((n,x) => n + Number(x.amount), 0)), '', ''],
      )}${admin() ? `<div class="section-gap">${B("Record payment", "paymentForm", id, "btn primary", "plus")}</div>` : ""}`,
      null,
      "",
      true,
    );
  },
});
