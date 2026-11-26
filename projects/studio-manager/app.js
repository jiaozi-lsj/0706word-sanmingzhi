"use strict";

const DEMO_BASE = new URL("./", document.currentScript.src);
const STORAGE_KEY = `portfolio_studio_demo_v1:${DEMO_BASE.pathname}`;
const TRIAL = "TRIAL", REGULAR = "REGULAR";
const SCHEDULED = "SCHEDULED", COMPLETED = "COMPLETED", CANCELED = "CANCELED";
const PENDING = "PENDING", SUCCESS = "SUCCESS", FAILED = "FAILED";

const app = document.querySelector("#app");
const pageTitle = document.querySelector("#page-title");
let currentTab = "students";
let selectedStudentId = "";
let selectedCoachId = "";
let studentMonth = monthKey(new Date());
let coachMonth = monthKey(new Date());
let promptedTrialId = "";
let toastTimer;

let state = loadState();
autoCompletePastSessions();
saveState();

function initialState() {
  return { version: 1, students: [], coaches: [], sessions: [], payments: [], adjustments: [] };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return StudioDemo.create();
    return StudioDemo.validate(JSON.parse(raw));
  } catch (error) {
    console.error(error);
    setTimeout(()=>toast("本机演示数据无法读取，已载入合成示例"),0);
    return StudioDemo.create();
  }
}

function normalizeStudent(item) {
  const legacyCoach=item.trialCoachId||item.coachId||"";
  const coachIds=[...new Set([...(Array.isArray(item.coachIds)?item.coachIds:[]),legacyCoach].filter(Boolean))];
  const scheduleSlots=Array.isArray(item.scheduleSlots)?item.scheduleSlots.map(slot=>({id:slot.id||id(),weekday:Number(slot.weekday)||1,startTime:slot.startTime||"19:00",endTime:slot.endTime||"20:00",coachId:slot.coachId||coachIds[0]||""})):(item.status===REGULAR&&item.startTime?[{id:`legacy-${item.id}`,weekday:Number(item.weekday)||1,startTime:item.startTime,endTime:item.endTime||"20:00",coachId:item.coachId||coachIds[0]||""}]:[]);
  const {age,weekday,startTime,endTime,coachId,...rest}=item;
  return {...rest,coachIds,trialCoachId:legacyCoach||coachIds[0]||"",scheduleSlots};
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    setSyncStatus("local","本机演示");
  } catch(error) {
    setSyncStatus("error","未能保存");
    toast("浏览器未允许保存数据，本次操作仅在当前页面保留");
  }
  return Promise.resolve();
}

function setSyncStatus(kind,text) {
  const node=document.querySelector("#sync-status");if(!node)return;node.className=`sync-status ${kind}`;node.textContent=text;
}

function stateCount(value=state) {
  return ["students","coaches","sessions","payments","adjustments"].reduce((sum,key)=>sum+(value[key]?.length||0),0);
}

function stateCounts(value=state) {
  return Object.fromEntries(["students","coaches","sessions","payments","adjustments"].map(key=>[key,value[key]?.length||0]));
}

function id() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function esc(value) {
  return String(value ?? "").replace(/[&<>'"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[char]);
}

function clone(value) {
  return typeof structuredClone === "function" ? structuredClone(value) : JSON.parse(JSON.stringify(value));
}

function localDate(date = new Date()) {
  const y = date.getFullYear(), m = String(date.getMonth() + 1).padStart(2, "0"), d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function monthKey(date) { return localDate(date).slice(0, 7); }
function parseLocal(value) { return new Date(`${value}:00`); }
function dateFrom(value) { const [y,m,d] = value.split("-").map(Number); return new Date(y,m-1,d); }
function pad(n) { return String(n).padStart(2, "0"); }
function dateTime(date, minutes) { return `${localDate(date)}T${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`; }
function addMinutes(value, minutes) { const d = parseLocal(value); d.setMinutes(d.getMinutes() + minutes); return `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function cents(value) { const number = Number(value); return Number.isFinite(number) ? Math.round(number * 100) : 0; }
function yuan(value) { return (Number(value || 0) / 100).toFixed(2).replace(/\.00$/, ""); }
function money(value) { return new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" }).format(Number(value || 0) / 100); }
function weekdayLabel(value) { return ["周一","周二","周三","周四","周五","周六","周日"][Math.max(1, Math.min(7, Number(value))) - 1]; }
function statusName(value) { return value === COMPLETED ? "已完成" : value === CANCELED ? "已取消" : "待上课"; }
function typeName(value) { return value === TRIAL ? "试课" : "正课"; }
function trialAmount(minutes) { return Number(minutes) <= 30 ? 2000 : 4000; }
function defaultTuition(grade) { return String(grade || "").includes("高中") ? 14000 : String(grade || "").includes("初中") ? 13000 : 12000; }
function sameMonth(dateTimeValue, key) { return String(dateTimeValue).slice(0, 7) === key; }
function previousMonth(key = monthKey(new Date())) { const [y,m] = key.split("-").map(Number); return monthKey(new Date(y,m-2,1)); }
function nextMonth(key) { const [y,m] = key.split("-").map(Number); return monthKey(new Date(y,m,1)); }
function shiftMonth(key, delta) { const [y,m] = key.split("-").map(Number); return monthKey(new Date(y,m-1+delta,1)); }
function coachName(coachId) { return state.coaches.find(item => item.id === coachId)?.name || "未绑定"; }
function studentName(studentId) { return state.students.find(item => item.id === studentId)?.name || "未知学生"; }

function autoCompletePastSessions() {
  const now = new Date();
  for (const session of state.sessions) {
    if (session.status === SCHEDULED && parseLocal(session.endAt) < now) session.status = COMPLETED;
  }
}

function allocatePackage(totalCents, quantity) {
  const q = Math.min(10000, Math.max(1, Math.floor(Number(quantity) || 1))), base = Math.floor(totalCents / q), remainder = totalCents % q;
  return Array.from({ length: q }, (_, index) => base + (index < remainder ? 1 : 0));
}

function buildAccounting() {
  const resolvedPay = new Map();
  const priorRegular = new Map();
  const completed = state.sessions.filter(item => item.status === COMPLETED).sort((a,b) => a.startAt.localeCompare(b.startAt));
  for (const session of completed) {
    let pay = Number(session.coachPayCents);
    if (!Number.isFinite(pay) || pay < 0) {
      const count = priorRegular.get(session.coachId) || 0;
      const tier = count >= 450 ? 5500 : count >= 250 ? 5000 : 4500;
      const coach = state.coaches.find(item => item.id === session.coachId);
      const student = state.students.find(item => item.id === session.studentId);
      pay = Math.max(tier, Number(coach?.regularRateCents || 4500), Number(student?.coachRateOverrideCents || 0));
    }
    resolvedPay.set(session.id, pay);
    if (session.courseType === REGULAR) priorRegular.set(session.coachId, (priorRegular.get(session.coachId) || 0) + 1);
  }

  const studentStats = new Map();
  for (const student of state.students) {
    const units = { [TRIAL]: [], [REGULAR]: [] };
    const payments = state.payments.filter(item => item.studentId === student.id).sort((a,b) => a.paidAt.localeCompare(b.paidAt));
    let paidCents = 0;
    for (const payment of payments) {
      paidCents += Number(payment.totalCents || 0);
      units[payment.courseType || REGULAR].push(...allocatePackage(Number(payment.totalCents || 0), payment.quantity));
    }
    const counts = { [TRIAL]: 0, [REGULAR]: 0 };
    for (const session of completed) if (session.studentId === student.id) counts[session.courseType]++;
    let earnedCents = 0, remainingLessons = 0;
    for (const type of [TRIAL, REGULAR]) {
      earnedCents += units[type].slice(0, counts[type]).reduce((a,b) => a+b, 0);
      remainingLessons += Math.max(0, units[type].length - counts[type]);
    }
    studentStats.set(student.id, {
      studentId: student.id, name: student.name, paidCents, earnedCents,
      remainingCents: Math.max(0, paidCents - earnedCents),
      purchasedLessons: units[TRIAL].length + units[REGULAR].length,
      completedLessons: counts[TRIAL] + counts[REGULAR], remainingLessons
    });
  }

  const current = monthKey(new Date()), previous = previousMonth(current);
  const coachStats = new Map();
  for (const coach of state.coaches) {
    const lessons = completed.filter(item => item.coachId === coach.id);
    const allAdjustments = state.adjustments.filter(item => item.coachId === coach.id);
    const lessonPay = lessons.reduce((sum,item) => sum + (resolvedPay.get(item.id) || 0), 0);
    const adjustmentPay = allAdjustments.reduce((sum,item) => sum + Number(item.amountCents || 0), 0);
    const payForMonth = key => lessons.filter(item => sameMonth(item.startAt,key)).reduce((sum,item) => sum + (resolvedPay.get(item.id) || 0), 0)
      + allAdjustments.filter(item => String(item.effectiveDate).slice(0,7) === key).reduce((sum,item) => sum + Number(item.amountCents || 0), 0);
    coachStats.set(coach.id, { coachId: coach.id, name: coach.name, completedLessons: lessons.length, allGeneratedPayCents: lessonPay + adjustmentPay, previousMonthPayCents: payForMonth(previous), currentMonthAccruedCents: payForMonth(current) });
  }

  const allStudents = [...studentStats.values()];
  const totalPaidCents = allStudents.reduce((sum,item) => sum + item.paidCents, 0);
  const earnedTuitionCents = allStudents.reduce((sum,item) => sum + item.earnedCents, 0);
  const pendingTuitionCents = allStudents.reduce((sum,item) => sum + item.remainingCents, 0);
  const coachLessonCostCents = completed.reduce((sum,item) => sum + (resolvedPay.get(item.id) || 0), 0);
  const today = localDate();
  const adjustmentCostCents = state.adjustments.filter(item => item.effectiveDate <= today).reduce((sum,item) => sum + Number(item.amountCents || 0), 0);
  const earnedProfitCents = earnedTuitionCents - coachLessonCostCents - adjustmentCostCents;
  return { resolvedPay, completed, studentStats, coachStats, studio: { totalPaidCents, earnedTuitionCents, pendingTuitionCents, coachLessonCostCents, adjustmentCostCents, earnedProfitCents, partnerShareCents: Math.trunc(earnedProfitCents / 2) } };
}

function courseTime(student) {
  if (student.status === TRIAL) return student.trialAt ? `${student.trialAt.replace("T"," ")} · ${student.trialMinutes}分钟` : "未填写";
  const slots=student.scheduleSlots||[];
  return slots.length?`${slots.map(slot=>`${weekdayLabel(slot.weekday)} ${slot.startTime}–${slot.endTime}（${coachName(slot.coachId)}）`).join("；")} · 自${student.regularStartDate||"未设置"}`:"尚未填写正课时间";
}

function syncSchedule(student, previousFingerprint = "") {
  const fingerprint = scheduleFingerprint(student);
  if (previousFingerprint && previousFingerprint === fingerprint) return;
  const today = localDate();
  if (student.status === TRIAL && student.trialAt) {
    state.sessions = state.sessions.filter(item => !(item.studentId === student.id && item.courseType === TRIAL && item.source === "AUTO" && item.status !== COMPLETED));
    state.sessions.push({ id: id(), studentId: student.id, coachId: student.trialCoachId||student.coachIds?.[0]||"", startAt: student.trialAt, endAt: addMinutes(student.trialAt, student.trialMinutes), courseType: TRIAL, status: parseLocal(addMinutes(student.trialAt, student.trialMinutes)) < new Date() ? COMPLETED : SCHEDULED, coachPayCents: trialAmount(student.trialMinutes), source: "AUTO", note: "" });
    upsertTrialPayment(student);
    return;
  }
  if (student.status !== REGULAR || !student.regularStartDate || !student.scheduleSlots?.length) return;
  state.sessions = state.sessions.filter(item => !(item.studentId === student.id && item.courseType === REGULAR && item.source === "AUTO" && item.status === SCHEDULED && item.startAt.slice(0,10) >= today));
  const end = new Date(); end.setFullYear(end.getFullYear() + 1);
  for(const slot of student.scheduleSlots){
    const start=dateFrom(student.regularStartDate);while((((start.getDay()+6)%7)+1)!==Number(slot.weekday))start.setDate(start.getDate()+1);
    const startMinutes=timeToMinutes(slot.startTime),endMinutes=timeToMinutes(slot.endTime);
    for(const date=new Date(start);date<=end;date.setDate(date.getDate()+7)){
      const startAt=dateTime(date,startMinutes);
      if(state.sessions.some(item=>item.studentId===student.id&&item.startAt===startAt&&item.courseType===REGULAR))continue;
      state.sessions.push({id:id(),studentId:student.id,coachId:slot.coachId,startAt,endAt:dateTime(date,endMinutes),courseType:REGULAR,status:parseLocal(dateTime(date,endMinutes))<new Date()?COMPLETED:SCHEDULED,coachPayCents:-1,source:"AUTO",scheduleSlotId:slot.id,note:""});
    }
  }
}

function upsertTrialPayment(student) {
  const amount = trialAmount(student.trialMinutes);
  let payment = state.payments.find(item => item.studentId === student.id && item.courseType === TRIAL);
  if (!payment) {
    payment = { id: id(), studentId: student.id, paidAt: `${localDate()}T00:00`, courseType: TRIAL, unitPriceCents: amount, quantity: 1, discountCents: 0, totalCents: amount, note: `${student.trialMinutes}分钟试课` };
    state.payments.push(payment);
  } else Object.assign(payment, { unitPriceCents: amount, quantity: 1, discountCents: 0, totalCents: amount, note: `${student.trialMinutes}分钟试课` });
}

function scheduleFingerprint(student) {
  return [student.status,student.trialAt,student.trialMinutes,student.trialCoachId,student.regularStartDate,JSON.stringify(student.coachIds||[]),JSON.stringify(student.scheduleSlots||[])].join("|");
}

function timeToMinutes(value) { const [h,m] = String(value || "00:00").split(":").map(Number); return h*60+m; }

function render() {
  autoCompletePastSessions();
  saveState();
  document.querySelectorAll(".tab").forEach(button => {
    const active = button.dataset.tab === currentTab;
    button.classList.toggle("active", active);
    if (active) button.setAttribute("aria-current","page"); else button.removeAttribute("aria-current");
  });
  if (currentTab === "students") renderStudents();
  else if (currentTab === "coaches") renderCoaches();
  else renderRevenue();
}

function renderStudents() {
  pageTitle.textContent = "学生";
  if (!selectedStudentId || !state.students.some(item => item.id === selectedStudentId)) selectedStudentId = state.students[0]?.id || "";
  const student = state.students.find(item => item.id === selectedStudentId);
  const accounting = buildAccounting();
  app.innerHTML = `
    <div class="stack page-grid">
      <section class="card span-all">
        <div class="toolbar">
          <select id="student-select" aria-label="选择学生">${state.students.length ? state.students.map(item => `<option value="${item.id}" ${item.id===selectedStudentId?"selected":""}>${esc(item.name)}</option>`).join("") : `<option>暂无学生</option>`}</select>
          <button class="btn" id="new-student" type="button">＋ 新建学生</button>
        </div>
      </section>
      ${student ? studentDetails(student, accounting.studentStats.get(student.id)) : emptyCard("还没有学生","请先到教练端新建教练，再录入第一位学生。","切换到教练端","go-coaches")}
      ${student ? calendarCard(studentMonth, state.sessions.filter(item => item.studentId===student.id && sameMonth(item.startAt,studentMonth)), "student") : ""}
      ${student ? studentMetrics(accounting.studentStats.get(student.id)) : ""}
    </div>`;
  document.querySelector("#new-student").addEventListener("click", () => state.coaches.length ? openStudentForm() : (currentTab="coaches",render(),toast("请先新建教练")));
  document.querySelector("#student-select")?.addEventListener("change", event => { selectedStudentId=event.target.value; render(); });
  document.querySelector("#go-coaches")?.addEventListener("click",()=>{currentTab="coaches";render();});
  bindStudentActions(student);
  bindCalendar("student", student?.id);
  if (student) maybePromptTrial(student);
}

function studentDetails(student, stats) {
  const coaches = state.coaches.filter(item => student.coachIds?.includes(item.id));
  return `<section class="card">
    <div class="card-header"><div><h2 class="card-title">学生基本信息</h2><p class="card-subtitle">${student.status===TRIAL?"试课档案":"正课档案"}</p></div><div class="actions"><button class="btn secondary compact" id="add-payment">收费</button><button class="btn secondary compact" id="edit-student">编辑</button></div></div>
    <dl class="detail-list">
      ${detail("学生姓名",student.name)}${detail("家长姓名",student.parentName)}${detail("电话",student.phone)}${detail("年级",student.grade)}${detail("学校",student.school)}${detail("英语情况",student.englishInfo||"—")}${detail("其他备注",student.notes||"—")}
      ${detail("当前状态",`<span class="status ${student.status===TRIAL?"orange":"green"}">${student.status===TRIAL?"试课":"正课"}</span>`,true)}
      ${detail("课程时间",courseTime(student))}${detail("课酬",`累计实收 ${money(stats.paidCents)} · ${stats.purchasedLessons}课次`)}${detail("绑定教练",coaches.map(item=>item.name).join("、")||"未绑定")}
    </dl>
  </section>`;
}

function studentMetrics(stats) {
  return `<section class="card span-all"><div class="card-header"><div><h2 class="card-title">课酬统计</h2><p class="card-subtitle">只按已完成课程消耗课包</p></div></div><div class="metrics">
    ${metric("已上课数",stats.completedLessons)}${metric("已消耗课酬",money(stats.earnedCents))}${metric("剩余课时",stats.remainingLessons)}${metric("剩余课酬",money(stats.remainingCents))}
  </div></section>`;
}

function bindStudentActions(student) {
  document.querySelector("#edit-student")?.addEventListener("click",()=>openStudentForm(student));
  document.querySelector("#add-payment")?.addEventListener("click",()=>openPaymentForm(student));
}

function renderCoaches() {
  pageTitle.textContent = "教练";
  if (!selectedCoachId || !state.coaches.some(item => item.id === selectedCoachId)) selectedCoachId = state.coaches[0]?.id || "";
  const coach = state.coaches.find(item => item.id === selectedCoachId), accounting = buildAccounting();
  app.innerHTML = `<div class="stack page-grid">
    <section class="card span-all"><div class="toolbar"><select id="coach-select" aria-label="选择教练">${state.coaches.length ? state.coaches.map(item=>`<option value="${item.id}" ${item.id===selectedCoachId?"selected":""}>${esc(item.name)}</option>`).join("") : `<option>暂无教练</option>`}</select><button class="btn" id="new-coach">＋ 新建教练</button></div></section>
    ${coach ? coachDetails(coach,accounting) : emptyCard("还没有教练","新建教练后即可绑定学生并自动生成课程。","新建教练","empty-new-coach")}
    ${coach ? calendarCard(coachMonth,state.sessions.filter(item=>item.coachId===coach.id&&sameMonth(item.startAt,coachMonth)),"coach") : ""}
    ${coach ? coachMetrics(coach,accounting.coachStats.get(coach.id)) : ""}
  </div>`;
  document.querySelector("#new-coach")?.addEventListener("click",()=>openCoachForm());
  document.querySelector("#empty-new-coach")?.addEventListener("click",()=>openCoachForm());
  document.querySelector("#coach-select")?.addEventListener("change",event=>{selectedCoachId=event.target.value;render();});
  document.querySelector("#edit-coach")?.addEventListener("click",()=>openCoachForm(coach));
  document.querySelector("#add-adjustment")?.addEventListener("click",()=>openAdjustmentPicker(coach));
  document.querySelector("#salary-pdf")?.addEventListener("click",()=>printSalary(coach.id));
  bindCalendar("coach", coach?.id);
}

function coachDetails(coach, accounting) {
  const bound = state.students.filter(item=>item.coachIds?.includes(coach.id));
  const adjustments = state.adjustments.filter(item=>item.coachId===coach.id);
  const adjustmentTotal = adjustments.reduce((sum,item)=>sum+Number(item.amountCents||0),0);
  return `<section class="card"><div class="card-header"><div><h2 class="card-title">教练基本信息</h2><p class="card-subtitle">累计课时达到250/450后自动升至50/55元</p></div><div class="actions"><button class="btn secondary compact" id="add-adjustment">奖惩</button><button class="btn secondary compact" id="edit-coach">编辑</button></div></div>
    <dl class="detail-list">${detail("教练姓名",coach.name)}${detail("电话",coach.phone)}${detail("默认正课课酬",money(coach.regularRateCents))}${detail("绑定学生",bound.map(item=>item.name).join("、")||"未绑定")}${detail("当前状态与时间",bound.map(item=>`${item.name} ${item.status===TRIAL?"试课":"正课"} ${courseTime(item)}`).join("；")||"—")}${detail("其他备注",coach.notes||"—")}${detail("奖惩",`${adjustments.length}笔 · 净计 ${money(adjustmentTotal)}`)}</dl>
  </section>`;
}

function coachMetrics(coach, stats) {
  const prev = previousMonth(), current = monthKey(new Date());
  return `<section class="card span-all"><div class="card-header"><div><h2 class="card-title">课酬统计</h2><p class="card-subtitle">每月17日结算上一个自然月</p></div></div><div class="metrics">${metric("已上课数",stats.completedLessons)}${metric("已生成课酬",money(stats.allGeneratedPayCents))}${metric(`${Number(prev.slice(5))}月总薪资`,money(stats.previousMonthPayCents))}${metric(`${Number(current.slice(5))}月预发`,money(stats.currentMonthAccruedCents))}</div><div style="margin-top:12px"><button class="btn" id="salary-pdf">导出上月工资条 PDF</button></div></section>`;
}

function renderRevenue() {
  pageTitle.textContent = "收益";
  const accounting = buildAccounting(), total = accounting.studio, prev = previousMonth(), current = monthKey(new Date());
  const students = [...accounting.studentStats.values()].sort((a,b)=>a.name.localeCompare(b.name,"zh-CN"));
  const coaches = [...accounting.coachStats.values()].sort((a,b)=>a.name.localeCompare(b.name,"zh-CN"));
  app.innerHTML = `<div class="stack">
    <section class="card"><p class="card-subtitle">截至 ${localDate()}，工作室已挣到</p><h2 class="hero-number ${total.earnedProfitCents<0?"negative":""}">${money(total.earnedProfitCents)}</h2><div class="metrics">${metric("每位合伙人",money(total.partnerShareCents))}${metric("待挣学费",money(total.pendingTuitionCents))}</div><div style="margin-top:12px"><button class="btn" id="revenue-pdf">导出完整收益明细 PDF</button></div></section>
    <section class="card"><div class="card-header"><div><h2 class="card-title">学生端收益表</h2><p class="card-subtitle">实际收费与课包消耗</p></div></div>${table(["学生","已交总课酬","已上课时","剩余课时","剩余课酬"],students.map(item=>[item.name,money(item.paidCents),item.completedLessons,item.remainingLessons,money(item.remainingCents)]))}</section>
    <section class="card"><div class="card-header"><div><h2 class="card-title">教练端收益表</h2><p class="card-subtitle">已完成课时与月度薪资</p></div></div>${table(["教练","已上课数","已生成课酬",`${Number(prev.slice(5))}月总薪资`,`${Number(current.slice(5))}月预发薪资`],coaches.map(item=>[item.name,item.completedLessons,money(item.allGeneratedPayCents),money(item.previousMonthPayCents),money(item.currentMonthAccruedCents)]))}</section>
    <section class="card"><div class="card-header"><div><h2 class="card-title">核算口径</h2></div></div><p class="card-subtitle">已挣净收益 = 已完成课时按课包先进先出确认的学费 − 对应教练课酬 − 已生效奖惩。优惠后的实收总额会精确分摊到每一课次；未完成和已取消课程不确认收入、不计工资。试课学费与教练课酬等额，工作室试课毛利为0；成功奖励50元另计成本。</p></section>
  </div>`;
  document.querySelector("#revenue-pdf").addEventListener("click",printRevenue);
}

function detail(label,value,allowHtml=false) { return `<div class="detail-row"><dt>${esc(label)}</dt><dd>${allowHtml?value:esc(value)}</dd></div>`; }
function metric(label,value) { return `<div class="metric"><strong>${esc(value)}</strong><span>${esc(label)}</span></div>`; }
function table(headers, rows) { return `<div class="table-wrap"><table><thead><tr>${headers.map(item=>`<th>${esc(item)}</th>`).join("")}</tr></thead><tbody>${rows.length?rows.map(row=>`<tr>${row.map(item=>`<td>${esc(item)}</td>`).join("")}</tr>`).join(""):`<tr><td colspan="${headers.length}" class="muted">暂无数据</td></tr>`}</tbody></table></div>`; }
function emptyCard(title,text,action,idValue) { return `<section class="card empty span-all"><div class="empty-symbol">＋</div><h2>${esc(title)}</h2><p>${esc(text)}</p><button class="btn secondary" id="${idValue}">${esc(action)}</button></section>`; }

function calendarCard(key, sessions, owner) {
  const [year,month] = key.split("-").map(Number), first = new Date(year,month-1,1), days = new Date(year,month,0).getDate(), offset = (first.getDay()+6)%7;
  const dayMap = new Map();
  for (const session of sessions) { const day = Number(session.startAt.slice(8,10)); if(!dayMap.has(day))dayMap.set(day,[]);dayMap.get(day).push(session); }
  const cells = [];
  for(let i=0;i<offset;i++)cells.push(`<span class="day blank"></span>`);
  for(let day=1;day<=days;day++){
    const items=dayMap.get(day)||[],date=`${key}-${pad(day)}`,classes=["day"];
    if(items.length)classes.push("has-event");if(items.some(item=>item.status===COMPLETED))classes.push("completed");if(date===localDate())classes.push("today");
    cells.push(`<button class="${classes.join(" ")}" data-calendar-day="${date}" type="button"><span class="day-number">${day}</span>${items.slice(0,2).map(item=>`<span class="event-mini">${item.startAt.slice(11)} ${item.courseType===TRIAL?"试":"正"}</span>`).join("")}</button>`);
  }
  return `<section class="card"><div class="card-header"><div><h2 class="card-title">上课记录</h2><p class="card-subtitle">绿色为已完成，蓝色为待上课</p></div></div><div class="calendar-head"><button class="calendar-nav" data-month-shift="-1" data-owner="${owner}">‹</button><strong>${year}年 ${month}月</strong><button class="calendar-nav" data-month-shift="1" data-owner="${owner}">›</button></div><div class="calendar">${["一","二","三","四","五","六","日"].map(item=>`<span class="weekday">${item}</span>`).join("")}${cells.join("")}</div></section>`;
}

function bindCalendar(owner, ownerId) {
  document.querySelectorAll(`[data-owner="${owner}"][data-month-shift]`).forEach(button=>button.addEventListener("click",()=>{if(owner==="student")studentMonth=shiftMonth(studentMonth,Number(button.dataset.monthShift));else coachMonth=shiftMonth(coachMonth,Number(button.dataset.monthShift));render();}));
  document.querySelectorAll("[data-calendar-day]").forEach(button=>button.addEventListener("click",()=>openDaySessions(button.dataset.calendarDay,owner,ownerId)));
}

function timeSelector(name,value="19:00") {
  const [hour,minute]=String(value||"19:00").split(":").map(Number);
  return `<div class="time-scroll" aria-label="${esc(name)}"><select data-time="${name}-hour" aria-label="小时">${Array.from({length:24},(_,n)=>`<option value="${pad(n)}" ${n===hour?"selected":""}>${pad(n)}时</option>`).join("")}</select><span>:</span><select data-time="${name}-minute" aria-label="分钟">${Array.from({length:12},(_,n)=>n*5).map(n=>`<option value="${pad(n)}" ${n===minute?"selected":""}>${pad(n)}分</option>`).join("")}</select></div>`;
}

function readTime(container,name) {
  return `${container.querySelector(`[data-time="${name}-hour"]`).value}:${container.querySelector(`[data-time="${name}-minute"]`).value}`;
}

function scheduleRowHtml(slot={}) {
  const current={id:slot.id||id(),weekday:Number(slot.weekday)||1,startTime:slot.startTime||"19:00",endTime:slot.endTime||"20:00",coachId:slot.coachId||state.coaches[0]?.id||""};
  return `<div class="schedule-row" data-schedule-row data-slot-id="${esc(current.id)}"><label>星期<select data-field="weekday">${[1,2,3,4,5,6,7].map(n=>`<option value="${n}" ${current.weekday===n?"selected":""}>${weekdayLabel(n)}</option>`).join("")}</select></label><label>开始时间${timeSelector("start",current.startTime)}</label><label>结束时间${timeSelector("end",current.endTime)}</label><label>上课教练<select data-field="coachId">${state.coaches.map(item=>`<option value="${item.id}" ${item.id===current.coachId?"selected":""}>${esc(item.name)}</option>`).join("")}</select></label><button class="btn danger compact" type="button" data-remove-slot>删除</button></div>`;
}

function readScheduleRows(form) {
  return [...form.querySelectorAll("[data-schedule-row]")].map(row=>({id:row.dataset.slotId||id(),weekday:Number(row.querySelector('[data-field="weekday"]').value),startTime:readTime(row,"start"),endTime:readTime(row,"end"),coachId:row.querySelector('[data-field="coachId"]').value}));
}

function bindScheduleRowActions() {
  document.querySelectorAll("[data-remove-slot]").forEach(button=>button.onclick=()=>{button.closest("[data-schedule-row]").remove();});
}

function openStudentForm(existing = null) {
  const fresh=!existing;
  const student=normalizeStudent(existing?clone(existing):{id:id(),name:"",parentName:"",phone:"",grade:"",school:"",englishInfo:"",notes:"",status:TRIAL,trialAt:`${localDate()}T19:00`,trialMinutes:60,trialResult:PENDING,trialCoachId:state.coaches[0]?.id||"",regularStartDate:"",coachIds:state.coaches[0]?[state.coaches[0].id]:[],scheduleSlots:[],coachRateOverrideCents:0});
  const previousFingerprint=fresh?"":scheduleFingerprint(existing);
  const initialSlots=student.scheduleSlots.length?student.scheduleSlots:(student.status===REGULAR?[{id:id(),weekday:1,startTime:"19:00",endTime:"20:00",coachId:student.coachIds[0]||state.coaches[0]?.id||""}]:[]);
  openDialog(fresh?"新建学生":"编辑学生",`<form id="student-form" class="form-grid">
    ${input("学生姓名 *","name",student.name,"text",true)}${input("家长姓名 *","parentName",student.parentName,"text",true)}${input("电话 *","phone",student.phone,"tel",true)}${input("年级 *","grade",student.grade,"text",true)}${input("学校 *","school",student.school,"text",true)}${input("英语情况（选填）","englishInfo",student.englishInfo)}${textarea("其他备注（选填）","notes",student.notes)}
    <label>当前状态<select name="status"><option value="TRIAL" ${student.status===TRIAL?"selected":""}>试课</option><option value="REGULAR" ${student.status===REGULAR?"selected":""}>正课</option></select></label>
    ${input("该学生教练课酬覆盖（元/节）","coachRate",student.coachRateOverrideCents?yuan(student.coachRateOverrideCents):"","number")}
    <fieldset class="coach-picker field-wide"><legend>绑定教练（可多选）</legend>${state.coaches.map(item=>`<label><input type="checkbox" name="coachIds" value="${item.id}" ${student.coachIds.includes(item.id)?"checked":""}> ${esc(item.name)}</label>`).join("")}</fieldset>
    <section class="form-section field-wide" id="trial-fields"><h3>试课时间与费用</h3>${input("试课日期","trialDate",student.trialAt.slice(0,10),"date",true)}<label>开始时间${timeSelector("trial",student.trialAt.slice(11)||"19:00")}</label><label>试课时长<select name="trialMinutes"><option value="30" ${student.trialMinutes===30?"selected":""}>30分钟 · 家长20元 / 教练20元</option><option value="60" ${student.trialMinutes!==30?"selected":""}>60分钟 · 家长40元 / 教练40元</option></select></label><label>试课教练<select name="trialCoachId">${state.coaches.map(item=>`<option value="${item.id}" ${item.id===student.trialCoachId?"selected":""}>${esc(item.name)}</option>`).join("")}</select></label></section>
    <section class="form-section field-wide" id="regular-fields"><h3>正课安排</h3>${input("正课起始日期","regularStartDate",student.regularStartDate||"","date",true)}<div id="schedule-rows" class="schedule-list field-wide">${initialSlots.map(scheduleRowHtml).join("")}</div><button class="btn secondary field-wide" id="add-schedule-slot" type="button">＋ 添加每周课程</button><label class="field-wide check-line"><input name="addCharge" type="checkbox" ${student.status===REGULAR&&!state.payments.some(item=>item.studentId===student.id&&item.courseType===REGULAR)?"checked":""}> 同时登记正课收费</label><div id="initial-payment" class="form-grid field-wide">${input("收费日期","paidAt",localDate(),"date")}${input("单课收费（元）","unitPrice",yuan(defaultTuition(student.grade)),"number")}${input("购课数量","quantity",10,"number")}${input("优惠金额（元）","discount",0,"number")}${input("共计实收（留空自动计算）","total","","number")}</div></section>
  </form>`,()=>{
    const form=document.querySelector("#student-form");if(!form.reportValidity())return false;const data=new FormData(form),status=data.get("status");
    const scheduleSlots=status===REGULAR?readScheduleRows(form):[];
    if(status===REGULAR&&!scheduleSlots.length){toast("请至少添加一节每周课程");return false;}
    if(scheduleSlots.some(slot=>timeToMinutes(slot.endTime)<=timeToMinutes(slot.startTime))){toast("每节课的结束时间必须晚于开始时间");return false;}
    const trialCoachId=status===TRIAL?data.get("trialCoachId"):(student.trialCoachId||"");
    const selectedCoachIds=data.getAll("coachIds");const coachIds=[...new Set([...selectedCoachIds,...scheduleSlots.map(slot=>slot.coachId),trialCoachId].filter(Boolean))];
    if(!coachIds.length){toast("请至少绑定一位教练");return false;}
    let initialPayment=null;
    if(status===REGULAR&&data.get("addCharge")){const unit=cents(data.get("unitPrice")),quantity=Math.max(1,Number(data.get("quantity")||1)),discount=Math.max(0,cents(data.get("discount"))),total=String(data.get("total")||"").trim()?cents(data.get("total")):Math.max(0,unit*quantity-discount);if(unit<=0||total<0){toast("请填写正确收费金额");return false;}initialPayment={id:id(),studentId:student.id,paidAt:`${data.get("paidAt")}T00:00`,courseType:REGULAR,unitPriceCents:unit,quantity,discountCents:discount,totalCents:total,note:"课包收费"};}
    Object.assign(student,{name:data.get("name").trim(),parentName:data.get("parentName").trim(),phone:data.get("phone").trim(),grade:data.get("grade").trim(),school:data.get("school").trim(),englishInfo:data.get("englishInfo").trim(),notes:data.get("notes").trim(),status,coachIds,trialCoachId,coachRateOverrideCents:cents(data.get("coachRate")),trialMinutes:status===TRIAL?Number(data.get("trialMinutes")):student.trialMinutes,trialAt:status===TRIAL?`${data.get("trialDate")}T${readTime(form,"trial")}`:student.trialAt,regularStartDate:status===REGULAR?data.get("regularStartDate"):"",scheduleSlots});
    const index=state.students.findIndex(item=>item.id===student.id);if(index>=0)state.students[index]=student;else state.students.push(student);syncSchedule(student,previousFingerprint);if(initialPayment)state.payments.push(initialPayment);
    selectedStudentId=student.id;saveState();render();toast("学生信息已保存");return true;
  });
  const form=document.querySelector("#student-form"),status=form.querySelector('[name="status"]'),checkbox=form.querySelector('[name="addCharge"]'),grade=form.querySelector('[name="grade"]'),unitPrice=form.querySelector('[name="unitPrice"]'),regularDate=form.querySelector('[name="regularStartDate"]');
  let unitPriceEdited=false;unitPrice.addEventListener("change",()=>{unitPriceEdited=true;});grade.addEventListener("input",()=>{if(!unitPriceEdited)unitPrice.value=yuan(defaultTuition(grade.value));});
  form.querySelector("#add-schedule-slot").addEventListener("click",()=>{form.querySelector("#schedule-rows").insertAdjacentHTML("beforeend",scheduleRowHtml({coachId:[...form.querySelectorAll('[name="coachIds"]:checked')][0]?.value||state.coaches[0]?.id||""}));bindScheduleRowActions();});
  const toggle=()=>{const trial=status.value===TRIAL,trialFields=form.querySelector("#trial-fields"),regularFields=form.querySelector("#regular-fields");trialFields.hidden=!trial;regularFields.hidden=trial;trialFields.querySelectorAll("input,select").forEach(node=>node.disabled=!trial);regularFields.querySelectorAll("input,select,button").forEach(node=>node.disabled=trial);form.querySelector("#initial-payment").hidden=!checkbox.checked;};
  status.addEventListener("change",()=>{if(status.value===REGULAR){if(!regularDate.value)regularDate.value=localDate();if(!form.querySelector("[data-schedule-row]"))form.querySelector("#schedule-rows").innerHTML=scheduleRowHtml({coachId:[...form.querySelectorAll('[name="coachIds"]:checked')][0]?.value||state.coaches[0]?.id||""});if(!state.payments.some(item=>item.studentId===student.id&&item.courseType===REGULAR))checkbox.checked=true;bindScheduleRowActions();}toggle();});checkbox.addEventListener("change",toggle);bindScheduleRowActions();toggle();
}

function openCoachForm(existing=null) {
  const coach=existing?clone(existing):{id:id(),name:"",phone:"",regularRateCents:4500,notes:""};
  openDialog(existing?"编辑教练":"新建教练",`<form id="coach-form" class="form-grid">${input("教练姓名 *","name",coach.name,"text",true)}${input("电话 *","phone",coach.phone,"tel",true)}${input("默认正课课酬（元/节）","regularRate",yuan(coach.regularRateCents),"number",true)}${textarea("其他备注（选填）","notes",coach.notes)}</form>`,()=>{const form=document.querySelector("#coach-form");if(!form.reportValidity())return false;const data=new FormData(form);Object.assign(coach,{name:data.get("name").trim(),phone:data.get("phone").trim(),regularRateCents:Math.max(0,cents(data.get("regularRate"))),notes:data.get("notes").trim()});const index=state.coaches.findIndex(item=>item.id===coach.id);if(index>=0)state.coaches[index]=coach;else state.coaches.push(coach);selectedCoachId=coach.id;saveState();render();toast("教练信息已保存");return true;});
}

function openPaymentForm(student) {
  openDialog(`登记收费 · ${student.name}`,`<form id="payment-form" class="form-grid"><label>收费类型<select name="courseType"><option value="REGULAR">正课课包</option><option value="TRIAL">试课补录</option></select></label>${input("收费日期","paidAt",localDate(),"date",true)}${input("单课收费（元）","unitPrice",yuan(defaultTuition(student.grade)),"number",true)}${input("购课数量","quantity",10,"number",true)}${input("优惠金额（元）","discount",0,"number")}${input("共计实收（留空自动计算）","total","","number")}</form>`,()=>{const form=document.querySelector("#payment-form");if(!form.reportValidity())return false;const data=new FormData(form),unit=cents(data.get("unitPrice")),quantity=Math.max(1,Number(data.get("quantity"))),discount=Math.max(0,cents(data.get("discount"))),total=String(data.get("total")||"").trim()?cents(data.get("total")):Math.max(0,unit*quantity-discount);if(unit<=0||total<0){toast("请填写正确收费金额");return false;}state.payments.push({id:id(),studentId:student.id,paidAt:`${data.get("paidAt")}T00:00`,courseType:data.get("courseType"),unitPriceCents:unit,quantity,discountCents:discount,totalCents:total,note:"补录收费"});saveState();render();toast("收费已登记");return true;});
}

function openAdjustmentPicker(coach) {
  const accounting=buildAccounting(),previousPay=accounting.coachStats.get(coach.id).previousMonthPayCents;
  const presets=[{label:"推荐新教练满5课时",amount:10000},{label:"家长投诉",amount:-4000},{label:"迟到或早退",amount:-4000},{label:"未提前请假（两次警告后）",amount:-10000},{label:"严重违规停发上月工资",amount:-Math.max(0,previousPay),date:`${previousMonth()}-28`},{label:"自定义奖惩",amount:0}];
  openDialog(`奖惩 · ${coach.name}`,`<div class="choice-list">${presets.map((item,index)=>`<button class="choice" data-preset="${index}">${esc(item.label)}<small>${item.amount?`${item.amount>0?"奖励":"扣款"} ${money(Math.abs(item.amount))}`:"自行输入金额"}</small></button>`).join("")}</div>`,null,"关闭");
  document.querySelectorAll("[data-preset]").forEach(button=>button.addEventListener("click",()=>{const preset=presets[Number(button.dataset.preset)];closeDialog();openAdjustmentForm(coach,preset);}));
}

function openAdjustmentForm(coach,preset) {
  openDialog("登记奖惩",`<form id="adjustment-form" class="form-grid">${input("生效日期","effectiveDate",preset.date||localDate(),"date",true)}${input("金额（奖励为正，扣款为负）","amount",yuan(preset.amount),"number",true)}${input("原因","description",preset.label,"text",true)}</form>`,()=>{const form=document.querySelector("#adjustment-form");if(!form.reportValidity())return false;const data=new FormData(form),amount=cents(data.get("amount"));if(!amount){toast("金额不能为0");return false;}state.adjustments.push({id:id(),coachId:coach.id,effectiveDate:data.get("effectiveDate"),amountCents:amount,kind:amount>0?"奖励":"扣款",description:data.get("description").trim(),sourceKey:""});saveState();render();toast("奖惩已登记");return true;});
}

function openDaySessions(date,owner,ownerId) {
  const sessions=state.sessions.filter(item=>item.startAt.slice(0,10)===date&&(owner==="student"?item.studentId===ownerId:item.coachId===ownerId)).sort((a,b)=>a.startAt.localeCompare(b.startAt));
  openDialog(`${date} 上课记录`,`<div class="choice-list">${sessions.map(item=>`<button class="choice" data-session="${item.id}">${item.startAt.slice(11)}–${item.endAt.slice(11)} · ${typeName(item.courseType)} · ${statusName(item.status)}<small>${esc(studentName(item.studentId))} / ${esc(coachName(item.coachId))}</small></button>`).join("")||`<p class="muted">当天没有课程记录。</p>`}${owner==="student"?`<button class="choice" id="new-session">＋ 新增上课记录</button>`:""}</div>`,null,"关闭");
  document.querySelectorAll("[data-session]").forEach(button=>button.addEventListener("click",()=>{const session=state.sessions.find(item=>item.id===button.dataset.session);closeDialog();openSessionForm(session);}));
  document.querySelector("#new-session")?.addEventListener("click",()=>{const student=state.students.find(item=>item.id===ownerId);closeDialog();openSessionForm({id:id(),studentId:ownerId,coachId:student?.coachIds?.[0]||state.coaches[0]?.id||"",startAt:`${date}T19:00`,endAt:`${date}T20:00`,courseType:REGULAR,status:SCHEDULED,coachPayCents:-1,source:"MANUAL",note:""},true);});
}

function openSessionForm(session,isNew=false) {
  const start=session.startAt.slice(11),end=session.endAt.slice(11);
  openDialog(isNew?"新增上课记录":"修改上课记录",`<form id="session-form" class="form-grid">${input("日期","date",session.startAt.slice(0,10),"date",true)}<label>开始时间${timeSelector("session-start",start)}</label><label>结束时间${timeSelector("session-end",end)}</label><label>课程类型<select name="courseType"><option value="REGULAR" ${session.courseType===REGULAR?"selected":""}>正课</option><option value="TRIAL" ${session.courseType===TRIAL?"selected":""}>试课</option></select></label><label>课程状态<select name="status"><option value="SCHEDULED" ${session.status===SCHEDULED?"selected":""}>待上课</option><option value="COMPLETED" ${session.status===COMPLETED?"selected":""}>已完成</option><option value="CANCELED" ${session.status===CANCELED?"selected":""}>已取消</option></select></label><label>本次上课教练<select name="coachId">${state.coaches.map(item=>`<option value="${item.id}" ${item.id===session.coachId?"selected":""}>${esc(item.name)}</option>`).join("")}</select></label>${input("本次教练课酬（正课留空按等级，临时代课默认40）","coachPay",session.coachPayCents>=0?yuan(session.coachPayCents):"","number")}${textarea("备注（如临时代课）","note",session.note)}</form>`,()=>{const form=document.querySelector("#session-form");if(!form.reportValidity())return false;const data=new FormData(form),startValue=readTime(form,"session-start"),endValue=readTime(form,"session-end"),sm=timeToMinutes(startValue),em=timeToMinutes(endValue);if(em<=sm){toast("结束时间必须晚于开始时间");return false;}const student=state.students.find(item=>item.id===session.studentId),courseType=data.get("courseType"),coachId=data.get("coachId"),manualPay=String(data.get("coachPay")||"").trim();Object.assign(session,{startAt:`${data.get("date")}T${startValue}`,endAt:`${data.get("date")}T${endValue}`,courseType,status:data.get("status"),coachId,note:data.get("note").trim(),source:"MANUAL"});session.coachPayCents=manualPay?cents(manualPay):(courseType===TRIAL?trialAmount(em-sm):(student&&!student.coachIds?.includes(coachId)?4000:-1));if(isNew)state.sessions.push(session);saveState();render();toast("上课记录已保存");return true;});
}

function maybePromptTrial(student) {
  if (student.status!==TRIAL || student.trialResult!==PENDING || !student.trialAt || promptedTrialId===student.id || parseLocal(addMinutes(student.trialAt,student.trialMinutes))>new Date()) return;
  promptedTrialId=student.id;
  setTimeout(()=>{
    openDialog(`${student.name}的试课结果`,`<p class="muted">试课时间已结束。成功后状态将改为正课，并自动为本次教练登记50元成功奖励。</p><div class="choice-list" style="margin-top:14px"><button class="choice" id="trial-success">试课成功，转为正课</button><button class="choice" id="trial-failed">试课未成功</button></div>`,null,"稍后");
    document.querySelector("#trial-success").addEventListener("click",()=>{student.trialResult=SUCCESS;student.status=REGULAR;student.regularStartDate="";student.scheduleSlots=[];if(!state.adjustments.some(item=>item.sourceKey===`trial-success-${student.id}`))state.adjustments.push({id:id(),coachId:student.trialCoachId||student.coachIds?.[0],effectiveDate:localDate(),amountCents:5000,kind:"试课成功奖励",description:`${student.name}试课成功`,sourceKey:`trial-success-${student.id}`});saveState();closeDialog();render();openStudentForm(student);});
    document.querySelector("#trial-failed").addEventListener("click",()=>{student.trialResult=FAILED;saveState();closeDialog();render();});
  },50);
}

function input(label,name,value,type="text",required=false) { return `<label>${esc(label)}<input name="${esc(name)}" type="${esc(type)}" value="${esc(value)}" ${required?"required":""} maxlength="100" ${type==="number"?(name==="quantity"?'min="1" max="10000" step="1" inputmode="numeric"':'min="-10000000" max="10000000" step="0.01" inputmode="decimal"'):""}></label>`; }
function textarea(label,name,value) { return `<label class="field-wide">${esc(label)}<textarea name="${esc(name)}" maxlength="2000">${esc(value)}</textarea></label>`; }

function openDialog(title,body,onSave,closeLabel="取消",saveLabel="保存") {
  closeDialog();
  const dialog=document.createElement("dialog");dialog.id="modal";dialog.innerHTML=`<div class="dialog-shell"><header class="dialog-head"><h2>${esc(title)}</h2><button class="dialog-close" type="button" aria-label="关闭">×</button></header><div class="dialog-body">${body}</div><footer class="dialog-actions">${onSave?`<button class="btn neutral" data-close>${esc(closeLabel)}</button><button class="btn" data-save>${esc(saveLabel)}</button>`:`<button class="btn neutral" data-close style="grid-column:1/-1">${esc(closeLabel)}</button>`}</footer></div>`;document.body.appendChild(dialog);dialog.querySelectorAll("[data-close],.dialog-close").forEach(button=>button.addEventListener("click",closeDialog));if(onSave)dialog.querySelector("[data-save]").addEventListener("click",()=>{if(onSave()!==false)closeDialog();});dialog.addEventListener("click",event=>{if(event.target===dialog)closeDialog();});dialog.showModal();
}
function closeDialog(){const dialog=document.querySelector("#modal");if(dialog){dialog.close();dialog.remove();}}

function printSalary(coachId) {
  const accounting=buildAccounting(),coach=state.coaches.find(item=>item.id===coachId),period=previousMonth(),stats=accounting.coachStats.get(coachId);
  const lessons=accounting.completed.filter(item=>item.coachId===coachId&&sameMonth(item.startAt,period));
  const adjustments=state.adjustments.filter(item=>item.coachId===coachId&&String(item.effectiveDate).slice(0,7)===period);
  const body=`<h1>背多分工作室教练工资条</h1><p>教练：${esc(coach.name)}　工资所属期：${period}　结算日：${nextMonth(period)}-17</p><h2>本月总薪资　${money(stats.previousMonthPayCents)}</h2><p class="note">薪资 = 已完成课时费 + 当月奖励 − 当月扣款。未完成、已取消课程不计薪。</p><h2>上课时间与课时费</h2>${printTable(["日期时间","学生","类型","课酬"],lessons.map(item=>[item.startAt.replace("T"," "),studentName(item.studentId),typeName(item.courseType),money(accounting.resolvedPay.get(item.id)||0)]))}<h2>奖惩明细</h2>${printTable(["生效日期","说明","金额"],adjustments.map(item=>[item.effectiveDate,item.description,`${item.amountCents>=0?"+":"−"}${money(Math.abs(item.amountCents))}`]))}<h2>应发合计　${money(stats.previousMonthPayCents)}</h2><p class="note">本工资条由背多分工作室生成。课程状态或奖惩更正后，请重新导出。</p>`;
  openPrint(`${coach.name}_${period}_工资条`,body);
}

function printRevenue() {
  const a=buildAccounting(),s=a.studio,prev=previousMonth(),current=monthKey(new Date());
  const studentRows=[...a.studentStats.values()].map(item=>[item.name,money(item.paidCents),item.completedLessons,item.remainingLessons,money(item.remainingCents)]);
  const coachRows=[...a.coachStats.values()].map(item=>[item.name,item.completedLessons,money(item.allGeneratedPayCents),money(item.previousMonthPayCents),money(item.currentMonthAccruedCents)]);
  const payments=state.payments.slice().sort((x,y)=>x.paidAt.localeCompare(y.paidAt)).map(item=>[item.paidAt.slice(0,10),studentName(item.studentId),typeName(item.courseType),item.quantity,money(item.totalCents)]);
  const body=`<h1>背多分工作室收益明细</h1><p>统计截止：${localDate()}</p><div class="summary"><b>已挣净收益<br>${money(s.earnedProfitCents)}</b><span>每位合伙人<br>${money(s.partnerShareCents)}</span><span>待挣学费<br>${money(s.pendingTuitionCents)}</span></div><p class="note">已挣净收益 = 已完成课时确认学费 − 教练课时费 − 已生效奖惩。课包按收费时间先进先出，优惠后的实收金额精确分摊到每节课。</p><h2>收入与成本汇总</h2>${printTable(["项目","金额"],[["已收学费",money(s.totalPaidCents)],["已确认学费",money(s.earnedTuitionCents)],["教练课时成本",money(s.coachLessonCostCents)],["奖惩净成本",money(s.adjustmentCostCents)],["已挣净收益",money(s.earnedProfitCents)]])}<h2>学生课包与消耗</h2>${printTable(["学生","已交","已上","剩余课时","剩余课酬"],studentRows)}<h2>教练薪资</h2>${printTable(["教练","已上","累计生成",`${prev}总薪资`,`${current}预发`],coachRows)}<h2>收费明细</h2>${printTable(["日期","学生","类型","数量","实收"],payments)}<p class="note">本报表为工作室内部管理账。税务申报或对外审计时，应结合银行流水、发票及当地法规复核。</p>`;
  openPrint(`背多分工作室_收益明细_${localDate()}`,body);
}

function printTable(headers,rows) { return `<table><thead><tr>${headers.map(item=>`<th>${esc(item)}</th>`).join("")}</tr></thead><tbody>${rows.length?rows.map(row=>`<tr>${row.map(item=>`<td>${esc(item)}</td>`).join("")}</tr>`).join(""):`<tr><td colspan="${headers.length}">暂无记录</td></tr>`}</tbody></table>`; }
function openPrint(title,body) {
  const win=window.open("","_blank");if(!win){toast("浏览器阻止了报表窗口，请允许弹出窗口");return;}win.document.write(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title><style>@page{size:A4;margin:16mm}body{font:14px/1.55 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;color:#1d1d1f}h1{font-size:24px;margin:0 0 12px}h2{font-size:17px;margin:24px 0 9px}p{margin:5px 0}.note{color:#666;font-size:12px}.summary{display:grid;grid-template-columns:2fr 1fr 1fr;gap:8px;margin:18px 0}.summary>*{padding:13px;background:#f4f4f6;border-radius:10px}.summary b{font-size:18px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{padding:8px;border:1px solid #ddd;text-align:left}th{background:#f0f2f5}@media print{button{display:none}}</style></head><body><p class="note">作品演示 · 以下内容来自当前浏览器，不代表工作室真实账目。</p>${body}</body></html>`);win.document.close();win.opener=null;setTimeout(()=>win.print(),250);
}

function backupData() {
  const blob=new Blob([JSON.stringify({...state,demo:true,exportedAt:new Date().toISOString()},null,2)],{type:"application/json"});const url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download=`portfolio-studio-demo-${localDate()}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast("本机演示备份已下载");
}

async function restoreData(file) {
  try { if(file.size>2*1024*1024)throw new Error("演示备份不可超过2MB");const value=StudioDemo.validate(JSON.parse(await file.text()));if(!confirm("将替换当前浏览器的演示数据，是否继续？其他浏览器和工作室数据不受影响。"))return;state=value;selectedStudentId="";selectedCoachId="";render();toast("本机演示数据已恢复"); } catch(error) { toast(`恢复失败：${error.message}`); }
}

function toast(message) { const node=document.querySelector("#toast");node.textContent=message;node.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.classList.remove("show"),2600); }

document.querySelectorAll(".tab").forEach(button=>button.addEventListener("click",()=>{currentTab=button.dataset.tab;render();}));
document.querySelector("#backup-btn").addEventListener("click",backupData);
document.querySelector("#restore-btn").addEventListener("click",()=>document.querySelector("#restore-file").click());
document.querySelector("#restore-file").addEventListener("change",event=>{const file=event.target.files?.[0];if(file)restoreData(file);event.target.value="";});

document.querySelector("#reset-demo-btn").addEventListener("click",()=>{
  if(!confirm("重置当前浏览器里的示例数据？你在这个演示中的修改将被替换。"))return;
  closeDialog();state=StudioDemo.create();selectedStudentId="";selectedCoachId="";promptedTrialId="";
  studentMonth=coachMonth=monthKey(new Date());render();toast("已重置为合成示例数据");
});
render();
if("serviceWorker" in navigator && location.protocol!=="file:")window.addEventListener("load",()=>navigator.serviceWorker.register(new URL("sw.js",DEMO_BASE),{scope:DEMO_BASE.pathname}).catch(()=>{}));
