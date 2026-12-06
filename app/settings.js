/* School configuration and per-device database registry. */
function feeItems(map) {
  return [...new Set(GRADES.flatMap(g => Object.keys(map[g] || {})))];
}
function feeEditor(map) {
  const items = feeItems(map);
  return table(['Grade', ...items.map(E), 'Class total'], GRADES.map((g,i) => tr([E(g), ...items.map((k,j) =>
    `<input class="fee-amount" type="number" data-grade="${i}" data-item="${E(k)}" data-col="${j}" aria-label="${E(g+' '+k)}" value="${+map[g]?.[k] || 0}" min="0" step=".01" required>`),
    `<b data-grade-total="${i}">${money(Object.values(map[g] || {}).reduce((n,v) => n + Number(v), 0))}</b>`])),
    'fee-matrix', ['Column totals', ...items.map((k,j) => `<span data-col-total="${j}">${money(GRADES.reduce((n,g) => n + (+map[g]?.[k] || 0), 0))}</span>`),
    `<span data-grand-total>${money(GRADES.reduce((n,g) => n + Object.values(map[g] || {}).reduce((a,v) => a + Number(v), 0), 0))}</span>`]);
}
function readFeeItems(form) {
  return Object.fromEntries(GRADES.map((g,i) => [g, Object.fromEntries($$(`.fee-amount[data-grade="${i}"]`, form).map(input => [input.dataset.item, input.value]))]));
}
const Settings = {
  tabs: [
    ["school", "School profile"],
    ['footer','School footer'],
    ["academic", "Academic terms"],
    ['pathways','Senior pathways'],
    ["fees", "Fee structure"],
    ["payment", "Payment details"],
    ["account", "Account & app"],
  ],
  body() {
    const s = db.settings,
      tab = view.tab || "school";
    if(tab==='footer')return `<h2>School footer</h2><p class="sub">Shown in the workspace and once at the end of printed documents, including exam papers. Use {school}, {year} and {motto} to keep it in sync with the school profile.</p><label class="field section-gap">Footer text<textarea name="footerText" maxlength="300" rows="3">${E(s.footerText||'© {year} {school} · {motto}')}</textarea><small>Leave blank to use the school default.</small></label><div class="section-gap"><h3>Preview</h3><footer class="paper-foot school-document-footer" data-footer-preview>${E(schoolFooterText(s))}</footer></div>`;
    if(tab==='pathways')return `<h2>Senior school pathways</h2><p class="sub">Select at least two pathways offered by your school. These choices apply to registration, transition, teaching assignments, assessments and marklists. Existing records are retained if a pathway is removed.</p><div class="tile-grid section-gap">${Object.entries(PATHS).map(([k,v])=>`<label class="card card-pad"><span class="checkline"><input type="checkbox" name="pathways" aria-label="${E(k)}" value="${E(k)}" ${offeredPaths(s).includes(k)?'checked':''}><strong>${E(k)}</strong></span><p class="sub">${E(v.tracks.join(' · '))}</p></label>`).join('')}</div>`;
    if (tab === "account")
      return `<h2>Account & application</h2><p class="sub">Manage access, appearance and your local installation.</p><div class="btn-row section-gap">${B("Change credentials", "password", null, "btn", "shield")}${B("Toggle appearance", "theme", null, "btn", "sun")}${B("Install EduTrack", "install", null, "btn", "download")}</div><div class="info-box section-gap">${icon("info", 17)}<span>${isDemo() ? "You are using a local demonstration campus. Connect a live Apps Script deployment in Database manager to use Google Sheets." : "School records are saved to the active Google Sheets database. Private records and API responses are not cached by the service worker."}</span></div>`;
    if (tab === "school")
      return `<h2>School identity</h2><p class="sub">These details appear on school records, reports and receipts.</p><div class="form-grid section-gap">${field("School name", "school", s.school, "text", "required")}${field("Administrator display name", "adminName", s.adminName, "text", "required")}${field("Postal address", "address", s.address)}${field("School motto", "motto", s.motto)}${field("Telephone", "phone", s.phone, "tel")}${field("Email address", "email", s.email, "email")}</div><h3 class="form-section section-gap">School branding & signatures</h3><div class="form-grid branding-fields section-gap">${["logo", "principalSign", "accountantSign"].map((k, i) => `<label class="field">${["School logo", "Principal signature", "Accountant signature"][i]}${s[k] ? `<img src="${E(s[k])}" alt="Current ${k}" style="max-height:48px;max-width:90px;object-fit:contain">` : ""}<input type="file" name="${k}" accept="image/png,image/jpeg,image/webp"><small>PNG, JPG or WebP. Automatically resized.</small></label>`).join("")}</div>`;
    if (tab === "academic")
      return `<h2>Academic calendar</h2><p class="sub">Configure the current reporting period and term dates.</p><div class="form-grid section-gap">${field("Academic year", "year", s.year, "number", 'min="2000" max="2100" required')}${selectField(
        "Current term",
        "term",
        [
          [1, "Term 1"],
          [2, "Term 2"],
          [3, "Term 3"],
        ],
        s.term,
      )}${s.terms.map((t, i) => field(`Term ${i + 1} start`, "start" + i, t.start, "date", "required") + field(`Term ${i + 1} end`, "end" + i, t.end, "date", "required")).join("")}<label class="checkline full"><input type="checkbox" name="grading" ${s.grading ? "checked" : ""}>Show CBC codes and achievement points on reports</label></div><div class="section-gap">${table(
        ["Code", "Achievement level", "Percentage", "Points"],
        SCALE.map((a, i) =>
          tr([
            a[1],
            "AL " + a[2],
            a[0] + "–" + (i ? SCALE[i - 1][0] - 1 : 100) + "%",
            a[2],
          ]),
        ),
      )}</div><p class="sub">Zero is recorded as NG (0 points). Pre-school uses descriptors without points.</p>`;
    if (tab === "fees")
      return `<div class="spread"><h2>Class fee structure</h2>${B('Add fee item','addFeeItem',null,'btn','plus')}</div><p class="sub">Set each item’s rate per term in KSh. During registration, families select the items and terms they need from their class fee card. The class total is a price list, not a charge to every student.</p><div id="fee-editor" class="section-gap">${feeEditor(s.feeMap)}</div>`;
    return `<h2>Payment instructions</h2><p class="sub">Bank and mobile money details used in all fee reminders.</p><div class="form-grid section-gap">${field("M-Pesa Paybill number", "paybill", s.paybill)}${field("Account reference format", "accountFormat", s.accountFormat)}${field("Airtel Money number", "airtel", s.airtel)}${field("Airtel business name", "airtelName", s.airtelName)}</div><div class="spread section-gap"><h3>Bank accounts</h3>${B("Add bank account", "bankAdd", null, "btn", "plus")}</div><div id="banks">${s.banks.map(bankFields).join("")}</div>`;
  },
  async save(form) {
    const f = Object.fromEntries(new FormData(form)),
      tab = view.tab || "school";
    let payload = {};
    if(tab==='footer')payload={footerText:f.footerText};
    if(tab==='pathways')payload={pathways:new FormData(form).getAll('pathways')};
    if (tab === "school") {
      payload = { ...f };
      for (const k of ["logo", "principalSign", "accountantSign"])
        payload[k] = await imageData(form[k].files[0], db.settings[k]);
    }
    if (tab === "academic")
      payload = {
        year: f.year,
        term: f.term,
        grading: form.grading.checked,
        terms: [0, 1, 2].map((i) => ({
          start: f["start" + i],
          end: f["end" + i],
        })),
      };
    if (tab === "fees") {
      const feeMap = readFeeItems(form);
      for (const amounts of Object.values(feeMap)) for (const k of Object.keys(amounts)) amounts[k] = Number(amounts[k]);
      payload = { feeMap };
    }
    if (tab === "payment")
      payload = {
        paybill: f.paybill,
        accountFormat: f.accountFormat,
        airtel: f.airtel,
        airtelName: f.airtelName,
        banks: $$(".bank-entry", form).map((el) => ({
          name: $("[data-bank=name]", el).value,
          account: $("[data-bank=account]", el).value,
          number: $("[data-bank=number]", el).value,
        })),
      };
    await API.save("saveSettings", payload);
    dirty = false;
    UI.render();
  },
};
function bankFields(b = {}) {
  return `<div class="bank-entry form-grid section-gap"><label class="field">Bank name<input data-bank="name" value="${E(b.name)}" required></label><label class="field">Account name<input data-bank="account" value="${E(b.account)}" required></label><label class="field">Account number<input data-bank="number" value="${E(b.number)}" required></label><div style="align-self:end">${B("Remove bank", "bankRemove", null, "btn danger", "trash")}</div></div>`;
}
pages.settings = () =>
  title(
    "School settings",
    "Customize your school workspace and printed documents.",
  ) +
  `<div class="tabs" role="tablist">${Settings.tabs.map(([k, l]) => B(l, "settingsTab", k, "tab" + ((view.tab || "school") === k ? " on" : ""))).join("")}</div><section class="card card-pad settings-form"><form id="settings-form">${Settings.body()}${view.tab !== "account" ? `<div class="section-gap"><button class="btn primary" type="submit">${icon("check", 15)} Save settings</button></div>` : ""}<div class="form-error" role="alert"></div></form></section>`;
document.addEventListener("submit", async (e) => {
  if (e.target.id !== "settings-form") return;
  e.preventDefault();
  const form = e.target,
    button = $("button[type=submit]", form);
  button.disabled = true;
  try {
    await Settings.save(form);
  } catch (ex) {
    $(".form-error", form).textContent = ex.message;
  } finally {
    button.disabled = false;
  }
});
document.addEventListener("input", (e) => {
  if (e.target.closest("#settings-form")) dirty = true;
  if(e.target.name==='footerText'&&e.target.closest('#settings-form'))$('[data-footer-preview]').textContent=schoolFooterText({...db.settings,footerText:e.target.value});
  if (e.target.matches('.fee-amount')) {
    const {grade, col} = e.target.dataset, editor = $('#fee-editor');
    const sum = sel => money($$(sel,editor).reduce((n, input) => n + (+input.value || 0), 0));
    $(`[data-grade-total="${grade}"]`,editor).textContent = sum(`[data-grade="${grade}"]`);
    $(`[data-col-total="${col}"]`,editor).textContent = sum(`[data-col="${col}"]`);
    $('[data-grand-total]',editor).textContent = sum('.fee-amount');
  }
});
Object.assign(actions, {
  addFeeItem() {
    const form = $('#settings-form');
    if (!form.reportValidity()) return;
    UI.dialog('Add fee item', `<p class="sub">Add a charge for every grade, then adjust individual amounts before saving the fee structure.</p><div class="form-grid">${field('Fee item name','item','','text','required maxlength="48" placeholder="e.g. Lunch fee"')}${field('Default amount (KSh)','amount',0,'number','required min="0" step=".01"')}</div>`, f => {
      const name = f.item.trim(), map = readFeeItems(form);
      insist(name && !['__proto__','constructor','prototype'].includes(name.toLowerCase()), 'Choose a valid fee item name.');
      insist(!feeItems(map).some(k => k.toLowerCase() === name.toLowerCase()), 'This fee item already exists.');
      for (const g of GRADES) map[g][name] = +f.amount;
      $('#fee-editor').innerHTML = feeEditor(map);
      dirty = true;
    }, 'Add item');
  },
  settingsTab: (k) => {
    if (dirty && !confirm("Discard unsaved settings?")) return;
    dirty = false;
    view.tab = k;
    UI.refresh();
  },
  bankAdd: () => {
    $("#banks").insertAdjacentHTML("beforeend", bankFields());
    dirty = true;
  },
  bankRemove: (v, el) => {
    el.closest(".bank-entry").remove();
    dirty = true;
  },
});
pages.databases = () =>
  title(
    "Database manager",
    "Connect school campuses and switch between their independent records.",
    (campuses.some(c=>c.url)?B('Share school access','schoolLinks',null,'btn','school'):'')+B("Add database", "dbForm", null, "btn primary", "plus"),
  ) +
  `<div class="card"><div class="table-head"><h2>Campus databases</h2><p class="sub">Connections are saved privately in this browser.</p></div>${campuses.map((c) => `<div class="db-card"><div class="row"><span class="iconbox ${c.id === "demo" ? "yellow" : "purple"}">${icon(c.id === "demo" ? "school" : "db")}</span><div><h3>${E(c.name)} ${c.id === activeId ? '<span class="tag active">Active</span>' : ""}</h3><small>${c.id === "demo" ? "Local demonstration · Sample records only" : E(c.url)}</small></div></div><div class="btn-row">${c.id !== activeId ? B("Switch campus", "switchDB", c.id, "btn") : ""}${c.id !== "demo" ? B("Edit", "dbForm", c.id, "btn", "edit") : ""}</div></div>`).join("")}</div><section class="card card-pad section-gap"><div class="row"><span class="iconbox green">${icon("layers")}</span><h2>Connect Google Sheets</h2></div><ol class="help-text"><li>Create a private Google Sheet. Open <b>Extensions → Apps Script</b>.</li><li>Download <b>Code.gs</b> below and paste its entire contents into the script editor.</li><li>Save, run <b>setupEduTrack</b> once, and authorize access to your spreadsheet.</li><li>Choose <b>Deploy → New deployment → Web app</b>. Execute as <b>Me</b>, access <b>Anyone</b>.</li><li>Copy the deployed <b>/exec</b> URL and use <b>Add database</b>.</li><li>Switch to the campus and use the first-login details in <a href="./README.md" download><u>README.md</u></a>. Set a new password immediately.</li></ol><div class="btn-row"><a class="filelink" href="./Code.gs" download>${icon("download", 15)} Apps Script backend</a><a class="filelink" href="./EduTrack.zip" download>${icon("download", 15)} Complete source package</a></div></section><div class="info-box section-gap">${icon("shield", 16)}<span>Only connect deployments you control. JSONP is optional for read requests and executes trusted deployment code. Login and changes always use HTTPS POST.</span></div>`;
actions.dbForm = (id) => {
  const c = campuses.find((x) => x.id === id) || { id: uid() };
  UI.dialog(
    id ? "Edit campus database" : "Connect a database",
    `<p class="sub">Add a deployed Google Apps Script Web App. Switching campuses requires a separate sign-in.</p><div class="form-grid"><div class="full">${field("Campus name", "name", c.name, "text", 'required maxlength="50" placeholder="e.g. Branch B"')}</div><div class="full">${field("Apps Script deployment URL", "url", c.url, "url", 'required placeholder="https://script.google.com/macros/s/…/exec"')}</div><label class="checkline full"><input type="checkbox" name="jsonp" ${c.jsonp ? "checked" : ""}>Enable JSONP fallback for trusted read requests</label></div>${id && id !== activeId ? `<div class="section-gap">${B("Remove connection", "removeDB", id, "textbtn", "trash")}</div>` : ""}`,
    (f) => {
      insist(
        /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec\/?$/.test(
          f.url.trim(),
        ),
        "Enter a deployed HTTPS Apps Script /exec URL.",
      );
      insist(
        !campuses.some(
          (x) =>
            x.id !== c.id &&
            (x.name.toLowerCase() === f.name.toLowerCase() || x.url === f.url),
        ),
        "A campus with this name or URL already exists.",
      );
      const r = {
        id: c.id,
        name: f.name.trim(),
        url: f.url.trim().replace(/\/$/, ""),
        jsonp: f.jsonp === "on",
      };
      const i = campuses.findIndex((x) => x.id === c.id);
      if (i < 0) campuses.push(r);
      else campuses[i] = r;
      store.set("campuses", campuses);
      UI.render();
      UI.toast("Campus saved. Use Share school access to invite your school.");
    },
    "Save connection",
  );
};
actions.schoolLinks = id => {
  const live=campuses.filter(c=>c.url);
  if(!live.length) return UI.toast('Connect a live campus first.',true);
  const c=live.find(x=>x.id===(id||activeId))||live[0];
  UI.dialog('Share school access',`<p class="sub">Send this link to teachers, students and parents. It opens your campus sign-in page on any device without sharing credentials or making the spreadsheet public.</p>${selectField('School campus','schoolCampus',live.map(x=>[x.id,x.name]),c.id)}<label class="field section-gap">School sign-in link<input class="campus-login-link" name="schoolLink" readonly value="${E(schoolAccessLink(c))}"></label><div class="btn-row section-gap">${B('Copy sign-in link','copySchoolLink',null,'btn primary')}</div><p class="sub section-gap">Create individual teacher accounts in Users. Students and parents use the student’s full name and admission number to read their own records.</p>`,null,'',false,form=>{
    form.schoolCampus.onchange=()=>form.schoolLink.value=schoolAccessLink(live.find(x=>x.id===form.schoolCampus.value));
  });
};
actions.copySchoolLink=async()=>{const input=$('[name="schoolLink"]');try{await navigator.clipboard.writeText(input.value);UI.toast('School sign-in link copied.')}catch{input.focus();input.select();UI.toast('Link selected. Copy it to share with your school.')}};
actions.removeDB = (id) =>
  UI.confirm(
    "Remove campus connection?",
    "This only removes the saved URL from this device. Google Sheets data is not deleted.",
    () => {
      insist(
        id !== activeId && id !== "demo",
        "Active or demo campus cannot be removed.",
      );
      campuses = campuses.filter((c) => c.id !== id);
      store.set("campuses", campuses);
      store.del("session:" + id);
      UI.render();
    },
    "Remove connection",
  );
