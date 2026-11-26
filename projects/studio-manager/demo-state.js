"use strict";
// No backend configuration, credentials or real customer records belong in this demo.
window.StudioDemo = Object.freeze({ create: createDemoState, validate: validateDemoState });

function createDemoState() {
  const today = new Date(), year = today.getFullYear(), month = today.getMonth();
  const local = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
  const previous = day => local(new Date(year, month - 1, day));
  const relative = delta => { const date = new Date(year, month, today.getDate() + delta); return local(date); };
  const coaches = [
    {id:"demo-coach-lin",name:"林教练（示例）",phone:"000-0000-0001",regularRateCents:4500,notes:"合成示例 · 小学与初中词汇"},
    {id:"demo-coach-chen",name:"陈教练（示例）",phone:"000-0000-0002",regularRateCents:5000,notes:"合成示例 · 初高中专项"}
  ];
  const definitions = [
    ["demo-student-a","示例学生 A","小学五年级",12000,coaches[0].id],
    ["demo-student-b","示例学生 B","初中二年级",13000,coaches[1].id],
    ["demo-student-c","示例学生 C","高中一年级",14000,coaches[1].id]
  ];
  const students = definitions.map(([id,name,grade,price,coachId], index) => ({id,name,parentName:`示例家长 ${index+1}`,phone:`000-0000-001${index}`,grade,school:"示例学校（虚构）",englishInfo:"词汇复习与阅读巩固",notes:"作品演示使用合成数据",status:"REGULAR",trialAt:`${previous(1)}T18:00`,trialMinutes:60,trialResult:"SUCCESS",trialCoachId:coachId,regularStartDate:previous(1),coachIds:index===0?coaches.map(item=>item.id):[coachId],coachRateOverrideCents:0,scheduleSlots:[{id:`demo-slot-${index}-a`,weekday:2+index,startTime:"19:00",endTime:"20:00",coachId},...(index===0?[{id:"demo-slot-extra",weekday:6,startTime:"10:00",endTime:"11:00",coachId:coaches[1].id}]:[])]}));
  students.push({id:"demo-student-trial",name:"示例学生 D",parentName:"示例家长 4",phone:"000-0000-0014",grade:"小学四年级",school:"示例学校（虚构）",englishInfo:"首次词汇体验",notes:"30分钟试课演示",status:"TRIAL",trialAt:`${relative(2)}T18:00`,trialMinutes:30,trialResult:"PENDING",trialCoachId:coaches[0].id,regularStartDate:"",coachIds:[coaches[0].id],scheduleSlots:[],coachRateOverrideCents:0});
  const payments = definitions.map(([studentId,,,price],index)=>({id:`demo-payment-${index}`,studentId,paidAt:`${previous(1)}T09:00`,courseType:"REGULAR",unitPriceCents:price,quantity:20,discountCents:index===0?20000:0,totalCents:price*20-(index===0?20000:0),note:"合成示例 · 20节课包"}));
  payments.push({id:"demo-payment-trial",studentId:"demo-student-trial",paidAt:`${relative(0)}T09:00`,courseType:"TRIAL",unitPriceCents:2000,quantity:1,discountCents:0,totalCents:2000,note:"30分钟试课，师生收付等额"});
  const sessions=[];
  definitions.forEach(([studentId,,,,coachId],index)=>{
    const dates=[previous(8),previous(15),previous(22),relative(-2)];
    dates.forEach((date,i)=>sessions.push({id:`demo-session-${index}-${i}`,studentId,coachId,startAt:`${date}T19:00`,endAt:`${date}T20:00`,courseType:"REGULAR",status:"COMPLETED",coachPayCents:index===0?4500:5000,source:"MANUAL",note:"合成示例 · 已完成课程"}));
    sessions.push({id:`demo-upcoming-${index}`,studentId,coachId,startAt:`${relative(2+index)}T19:00`,endAt:`${relative(2+index)}T20:00`,courseType:"REGULAR",status:"SCHEDULED",coachPayCents:-1,source:"MANUAL",note:"合成示例 · 待上课"});
  });
  sessions.push({id:"demo-trial-session",studentId:"demo-student-trial",coachId:coaches[0].id,startAt:`${relative(2)}T18:00`,endAt:`${relative(2)}T18:30`,courseType:"TRIAL",status:"SCHEDULED",coachPayCents:2000,source:"MANUAL",note:"合成示例 · 试课"});
  const adjustments=[{id:"demo-bonus",coachId:coaches[0].id,effectiveDate:previous(15),amountCents:5000,kind:"奖励",description:"示例学生 A 试课成功奖励",sourceKey:"demo-trial-success-a"}];
  return {version:1,students,coaches,sessions,payments,adjustments};
}

function validateDemoState(value) {
  const fail=()=>{throw new Error("备份格式或字段不合法，请使用本演示导出的 JSON 文件");};
  if(!value||typeof value!=="object"||Array.isArray(value))fail();
  const text=(v,max=2000)=>{if(typeof v!=="string"||v.length>max)fail();return v;};
  const optional=(v,max)=>v==null?"":text(v,max);
  const key=v=>{v=text(v,100);if(!/^[a-zA-Z0-9_-]+$/.test(v))fail();return v;};
  const number=(v,min=0,max=1000000000)=>{if(!Number.isSafeInteger(v)||v<min||v>max)fail();return v;};
  const option=(v,choices)=>{if(!choices.includes(v))fail();return v;};
  const date=v=>{v=text(v,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v)))fail();return v;};
  const time=v=>{v=text(v,5);if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v))fail();return v;};
  const datetime=v=>{v=text(v,16);if(v.length!==16||v[10]!=="T")fail();date(v.slice(0,10));time(v.slice(11));return v;};
  const rows=(name,convert)=>{const records=value[name];if(!Array.isArray(records)||records.length>20000)fail();const seen=new Set();return records.map(item=>{if(!item||typeof item!=="object"||Array.isArray(item))fail();const result=convert(item);if(seen.has(result.id))fail();seen.add(result.id);return result;});};
  const coaches=rows("coaches",c=>({id:key(c.id),name:text(c.name,100),phone:text(c.phone,100),regularRateCents:number(c.regularRateCents),notes:optional(c.notes)}));
  const coachIds=new Set(coaches.map(c=>c.id));
  const coach=v=>{v=key(v);if(!coachIds.has(v))fail();return v;};
  const students=rows("students",s=>{
    if(!Array.isArray(s.coachIds)||s.coachIds.length>100||!Array.isArray(s.scheduleSlots)||s.scheduleSlots.length>40)fail();
    return{id:key(s.id),name:text(s.name,100),parentName:text(s.parentName,100),phone:text(s.phone,100),grade:text(s.grade,100),school:text(s.school,200),englishInfo:optional(s.englishInfo),notes:optional(s.notes),status:option(s.status,["TRIAL","REGULAR"]),trialAt:s.trialAt?datetime(s.trialAt):"",trialMinutes:option(s.trialMinutes,[30,60]),trialResult:option(s.trialResult,["PENDING","SUCCESS","FAILED"]),trialCoachId:s.trialCoachId?coach(s.trialCoachId):"",regularStartDate:s.regularStartDate?date(s.regularStartDate):"",coachIds:s.coachIds.map(coach),coachRateOverrideCents:number(s.coachRateOverrideCents||0),scheduleSlots:s.scheduleSlots.map(slot=>({id:key(slot.id),weekday:number(slot.weekday,1,7),startTime:time(slot.startTime),endTime:time(slot.endTime),coachId:coach(slot.coachId)}))};
  });
  const studentIds=new Set(students.map(s=>s.id));
  const student=v=>{v=key(v);if(!studentIds.has(v))fail();return v;};
  const course=v=>option(v,["TRIAL","REGULAR"]);
  const sessions=rows("sessions",s=>({id:key(s.id),studentId:student(s.studentId),coachId:coach(s.coachId),startAt:datetime(s.startAt),endAt:datetime(s.endAt),courseType:course(s.courseType),status:option(s.status,["SCHEDULED","COMPLETED","CANCELED"]),coachPayCents:number(s.coachPayCents,-1),source:option(s.source,["AUTO","MANUAL"]),scheduleSlotId:s.scheduleSlotId?key(s.scheduleSlotId):"",note:optional(s.note)}));
  const payments=rows("payments",p=>({id:key(p.id),studentId:student(p.studentId),paidAt:datetime(p.paidAt),courseType:course(p.courseType),unitPriceCents:number(p.unitPriceCents),quantity:number(p.quantity,1,10000),discountCents:number(p.discountCents),totalCents:number(p.totalCents),note:optional(p.note)}));
  const adjustments=rows("adjustments",a=>({id:key(a.id),coachId:coach(a.coachId),effectiveDate:date(a.effectiveDate),amountCents:number(a.amountCents,-1000000000),kind:text(a.kind,100),description:text(a.description),sourceKey:optional(a.sourceKey,200)}));
  return {version:1,students,coaches,sessions,payments,adjustments};
}
