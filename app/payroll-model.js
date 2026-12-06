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
