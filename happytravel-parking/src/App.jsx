import { useState, useRef, useCallback } from "react";

// ─── Constants ───────────────────────────────────────────────────────────────
const STAGE_ORDER = ["booked","arrived","stored","returned","closed"];
const STATUS_LABELS = { booked:"Booked", arrived:"Arrived", stored:"Stored", returned:"Returned – Checking", closed:"Closed", complaint:"Complaint Open" };
const STATUS_COLORS = { booked:"#1565C0", arrived:"#0277BD", stored:"#F9A825", returned:"#558B2F", closed:"#2E7D32", complaint:"#C62828" };
const ROWS = ["A","B","C"];
const BPR = 8;
const ROLES = ["admin","manager","staff","viewer"];
const ROLE_COLORS = { admin:"#7B1FA2", manager:"#1565C0", staff:"#F57F17", viewer:"#455A64" };
const ROLE_LABELS = { admin:"Admin", manager:"Manager", staff:"Staff", viewer:"Viewer" };
const LS = { fontSize:"11px", fontWeight:700, color:"#4A6FA5", textTransform:"uppercase", letterSpacing:".5px", display:"block", marginBottom:"6px" };

const SMS_TPL = {
  booked:    "Dear {name}, your parking booking {id} for {plate} is confirmed. Drop-off: {travelFrom}. HappyTravel Parking.",
  arrived:   "Dear {name}, your vehicle {plate} has been received. Ref: {id}. HappyTravel Parking.",
  stored:    "Dear {name}, your vehicle {plate} is safely stored in Bay {bayNo} (Tag {tagNo}). Ref: {id}. HappyTravel Parking.",
  returned:  "Dear {name}, your vehicle {plate} is ready for collection. Please inspect on pickup. Ref: {id}. HappyTravel Parking.",
  closed:    "Dear {name}, booking {id} is complete. Thank you for choosing HappyTravel Parking!",
  complaint: "Dear {name}, we received your concern for booking {id} and will resolve within 4 working days. HappyTravel Parking.",
};
const EMAIL_TPL = {
  booked:    { sub:"Booking Confirmed – {id}", body:"Dear {name},\n\nYour parking booking is confirmed.\n\nBooking ID: {id}\nVehicle: {vehicle} ({plate})\nDrop-off: {travelFrom}\nReturn: {travelTo}\n\nThank you,\nHappyTravel Parking" },
  arrived:   { sub:"Vehicle Received – {id}", body:"Dear {name},\n\nYour vehicle {plate} has been received by our team.\n\nBooking: {id}\n\nYour vehicle is in safe hands.\n\nHappyTravel Parking" },
  stored:    { sub:"Vehicle Safely Stored – {id}", body:"Dear {name},\n\nYour vehicle {plate} is securely stored.\n\nBooking: {id}\nBay: {bayNo}\nTag: {tagNo}\n\nHappyTravel Parking" },
  returned:  { sub:"Vehicle Ready for Handover – {id}", body:"Dear {name},\n\nYour vehicle {plate} is ready at the collection point.\n\nPlease inspect your vehicle before leaving.\n\nHappyTravel Parking" },
  closed:    { sub:"Booking Complete – {id}", body:"Dear {name},\n\nBooking {id} is complete. Thank you for trusting HappyTravel Parking. We look forward to serving you again!\n\nHappyTravel Parking" },
  complaint: { sub:"Complaint Received – {id}", body:"Dear {name},\n\nWe received your complaint for booking {id}. Our team is investigating and will resolve within 4 working days.\n\nHappyTravel Parking" },
};
const ACT_ICON = { CREATE_BOOKING:"📋",STAGE_CHANGE:"🔄",UPLOAD_PHOTOS:"📷",CREATE_COMPLAINT:"⚠️",RESOLVE_COMPLAINT:"✅",CLOSE_BOOKING:"🔒",USER_LOGIN:"🔐",USER_LOGOUT:"🚪",USER_CREATED:"👤",USER_UPDATED:"✏️",USER_DEACTIVATED:"🚫",DELETE_BOOKING:"🗑️",SMS_SENT:"💬",EMAIL_SENT:"✉️",NOTE_ADDED:"📝" };
const ACT_COLOR = { CREATE_BOOKING:"#1565C0",STAGE_CHANGE:"#F57F17",UPLOAD_PHOTOS:"#0277BD",CREATE_COMPLAINT:"#C62828",RESOLVE_COMPLAINT:"#2E7D32",CLOSE_BOOKING:"#2E7D32",USER_LOGIN:"#455A64",USER_LOGOUT:"#455A64",USER_CREATED:"#7B1FA2",USER_UPDATED:"#7B1FA2",USER_DEACTIVATED:"#C62828",DELETE_BOOKING:"#C62828",SMS_SENT:"#00838F",EMAIL_SENT:"#1565C0",NOTE_ADDED:"#558B2F" };

// ─── Helpers ──────────────────────────────────────────────────────────────────
function gid(p){ return (p||"HT")+"-"+Math.random().toString(36).substring(2,7).toUpperCase(); }
function gTag(used){ let n=1; while(used.includes("T-"+String(n).padStart(3,"0")))n++; return "T-"+String(n).padStart(3,"0"); }
function fmt(ts){ if(!ts) return "—"; return new Date(ts).toLocaleString("en-GB",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}); }
function fmtS(ts){ if(!ts) return "—"; return new Date(ts).toLocaleString("en-GB",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}); }
function fillT(tpl, b){ return tpl.replace(/{name}/g,b.name||"").replace(/{id}/g,b.id||"").replace(/{plate}/g,b.plate||"").replace(/{vehicle}/g,b.vehicle||"").replace(/{bayNo}/g,b.bayNo||"—").replace(/{tagNo}/g,b.tagNo||"—").replace(/{travelFrom}/g,b.travelFrom||"").replace(/{travelTo}/g,b.travelTo||"").replace(/{arrivedAt}/g,fmt(b.arrivedAt)).replace(/{storedAt}/g,fmt(b.storedAt)); }
function can(role, action){
  const P = { create_booking:["admin","manager"], delete_booking:["admin"], advance_stage:["admin","manager","staff"], upload_photos:["admin","manager","staff"], view_audit:["admin","manager"], manage_users:["admin"], view_crm:["admin","manager"], send_comms:["admin","manager","staff"] };
  return (P[action]||[]).includes(role);
}

// ─── Seed Data ────────────────────────────────────────────────────────────────
const USERS0 = [
  {id:"U001",username:"admin",  password:"admin123", name:"Admin User",        role:"admin",   email:"admin@happytravel.lk",   active:true},
  {id:"U002",username:"manager",password:"mgr123",   name:"Nimal Fernando",    role:"manager", email:"nimal@happytravel.lk",   active:true},
  {id:"U003",username:"staff1", password:"staff123", name:"Kasun Perera",      role:"staff",   email:"kasun@happytravel.lk",   active:true},
  {id:"U004",username:"viewer", password:"view123",  name:"Priya Gunawardena", role:"viewer",  email:"priya@happytravel.lk",   active:true},
];
const NOW = Date.now();
const BK0 = [
  {id:"HT-A1B2C",name:"Amara Silva",  phone:"0771-234567",email:"amara@email.com",vehicle:"Toyota Axio",plate:"CAB-1234",color:"White", travelFrom:"2026-04-06",travelTo:"2026-04-12",stage:"stored",  bayNo:"B-03",tagNo:"T-001",photos:[],bookedAt:NOW-86400000*3,arrivedAt:NOW-86400000*2,storedAt:NOW-86400000*2,notes:"Minor scratch on rear bumper noted."},
  {id:"HT-X9Y8Z",name:"Ravi Perera",  phone:"0712-345678",email:"ravi@email.com",  vehicle:"Honda Fit",  plate:"WP-5678",color:"Silver",travelFrom:"2026-04-05",travelTo:"2026-04-08",stage:"returned",bayNo:"A-05",tagNo:"T-002",photos:[],bookedAt:NOW-86400000*6,arrivedAt:NOW-86400000*5,storedAt:NOW-86400000*5,returnedAt:NOW-3600000,notes:""},
  {id:"HT-Z3K4M",name:"Shalini De Silva",phone:"0755-112233",email:"shalini@email.com",vehicle:"Suzuki Alto",plate:"NB-9012",color:"Red",travelFrom:"2026-03-28",travelTo:"2026-04-02",stage:"closed",bayNo:"C-01",tagNo:"T-003",photos:[],bookedAt:NOW-86400000*15,arrivedAt:NOW-86400000*14,storedAt:NOW-86400000*14,returnedAt:NOW-86400000*7,closedAt:NOW-86400000*7,notes:""},
];
const COMM0 = [
  {id:"CM001",ts:NOW-86400000*3,bookingId:"HT-A1B2C",custId:"amara@email.com",custName:"Amara Silva",channel:"sms",  stage:"booked",content:"Dear Amara Silva, your parking booking HT-A1B2C for CAB-1234 is confirmed.",sentByName:"Nimal Fernando",status:"delivered"},
  {id:"CM002",ts:NOW-86400000*2,bookingId:"HT-A1B2C",custId:"amara@email.com",custName:"Amara Silva",channel:"email",stage:"stored",subject:"Vehicle Safely Stored – HT-A1B2C",content:"Dear Amara Silva,\n\nYour vehicle CAB-1234 is securely stored.\n\nBay: B-03\nTag: T-001",sentByName:"Kasun Perera",status:"delivered"},
  {id:"CM003",ts:NOW-86400000*6,bookingId:"HT-X9Y8Z",custId:"ravi@email.com",  custName:"Ravi Perera",  channel:"sms",  stage:"booked",content:"Dear Ravi Perera, your parking booking HT-X9Y8Z for WP-5678 is confirmed.",sentByName:"Nimal Fernando",status:"delivered"},
];
const AUD0 = [
  {id:"AL001",ts:NOW-86400000*3,userId:"U002",userName:"Nimal Fernando",role:"manager",action:"CREATE_BOOKING",target:"HT-A1B2C",detail:"Created booking for Amara Silva (CAB-1234)",category:"booking"},
  {id:"AL002",ts:NOW-86400000*2,userId:"U003",userName:"Kasun Perera", role:"staff",  action:"STAGE_CHANGE",  target:"HT-A1B2C",detail:"booked → arrived",category:"stage"},
  {id:"AL003",ts:NOW-86400000*2+3600000,userId:"U003",userName:"Kasun Perera",role:"staff",action:"STAGE_CHANGE",target:"HT-A1B2C",detail:"arrived → stored (Bay B-03, Tag T-001)",category:"stage"},
  {id:"AL004",ts:NOW-86400000*6,userId:"U002",userName:"Nimal Fernando",role:"manager",action:"CREATE_BOOKING",target:"HT-X9Y8Z",detail:"Created booking for Ravi Perera (WP-5678)",category:"booking"},
  {id:"AL005",ts:NOW-3600000,   userId:"U003",userName:"Kasun Perera", role:"staff",  action:"STAGE_CHANGE",  target:"HT-X9Y8Z",detail:"stored → returned",category:"stage"},
  {id:"AL006",ts:NOW-7200000,   userId:"U001",userName:"Admin User",   role:"admin",  action:"USER_LOGIN",    target:"U001",   detail:"Admin User logged in",category:"auth"},
  {id:"AL007",ts:NOW-86400000*3,userId:"U002",userName:"Nimal Fernando",role:"manager",action:"SMS_SENT",    target:"HT-A1B2C",detail:"SMS sent to Amara Silva: booking confirmed",category:"crm"},
  {id:"AL008",ts:NOW-86400000*2,userId:"U003",userName:"Kasun Perera", role:"staff",  action:"EMAIL_SENT",   target:"HT-A1B2C",detail:"Email sent to Amara Silva: vehicle stored",category:"crm"},
];

// ─── Root App ─────────────────────────────────────────────────────────────────
export default function App(){
  const [me,   setMe]   = useState(null);
  const [users,setUsers]= useState(USERS0);
  const [bks,  setBks]  = useState(BK0);
  const [aud,  setAud]  = useState(AUD0);
  const [comms,setComms]= useState(COMM0);
  const [notes,setNotes]= useState({});
  const [view, setView] = useState("dashboard");
  const [selId,setSelId]= useState(null);
  const [nbForm,setNbForm]= useState({name:"",phone:"",email:"",vehicle:"",plate:"",color:"",travelFrom:"",travelTo:"",notes:""});
  const [cmpForm,setCmpForm]= useState({description:"",severity:"medium"});
  const [toast,setToast]= useState(null);
  const [fStage,setFStage]=useState("all");
  const [srch,setSrch]  = useState("");

  const addAudit = useCallback((action,target,detail,cat)=>{
    if(!me) return;
    setAud(prev=>[{id:gid("AL"),ts:Date.now(),userId:me.id,userName:me.name,role:me.role,action,target,detail,category:cat||"general"},...prev]);
  },[me]);

  function toast3(msg,type){ setToast({msg,type:type||"ok"}); setTimeout(()=>setToast(null),3000); }
  function go(v,id){ setView(v); setSelId(id||null); }

  function doLogin(user){
    setMe(user);
    setAud(prev=>[{id:gid("AL"),ts:Date.now(),userId:user.id,userName:user.name,role:user.role,action:"USER_LOGIN",target:user.id,detail:`${user.name} logged in`,category:"auth"},...prev]);
  }
  function doLogout(){
    addAudit("USER_LOGOUT",me.id,`${me.name} logged out`,"auth");
    setMe(null); setView("dashboard");
  }

  function updBk(id,patch){ setBks(prev=>prev.map(b=>b.id===id?{...b,...patch}:b)); }
  function advance(id,stage,extra,det){
    updBk(id,{...(extra||{}),stage});
    addAudit("STAGE_CHANGE",id,det||`→ ${STATUS_LABELS[stage]}`,"stage");
    toast3("Status → "+STATUS_LABELS[stage]);
  }
  function createBk(){
    const id=gid("HT");
    setBks(prev=>[{...nbForm,id,stage:"booked",bayNo:null,tagNo:null,photos:[],bookedAt:Date.now()},...prev]);
    addAudit("CREATE_BOOKING",id,`Created for ${nbForm.name} (${nbForm.plate})`,"booking");
    setNbForm({name:"",phone:"",email:"",vehicle:"",plate:"",color:"",travelFrom:"",travelTo:"",notes:""});
    toast3("Booking "+id+" created!"); go("bookings");
  }
  function doComplaint(id,bk){
    updBk(id,{stage:"complaint",complaint:{...cmpForm,createdAt:Date.now()}});
    addAudit("CREATE_COMPLAINT",id,`Complaint: ${cmpForm.severity} for ${bk.name}`,"complaint");
    setCmpForm({description:"",severity:"medium"}); toast3("Complaint created.","warn");
  }
  function doResolve(id,bk){
    updBk(id,{stage:"closed",closedAt:Date.now()});
    addAudit("RESOLVE_COMPLAINT",id,`Resolved for ${bk.name}`,"complaint");
    toast3("Resolved. Booking closed.");
  }
  function doDelete(id){
    const bk=bks.find(b=>b.id===id);
    setBks(prev=>prev.filter(b=>b.id!==id));
    addAudit("DELETE_BOOKING",id,`Deleted ${id} for ${bk?.name}`,"booking");
    toast3("Deleted.","warn"); go("bookings");
  }
  function updPhotos(id,photos,bk){
    updBk(id,{photos});
    addAudit("UPLOAD_PHOTOS",id,`${photos.length} photo(s) for ${bk.name}`,"photos");
  }
  function sendComm(bookingId,channel,stage,customContent,customSubject){
    const bk=bks.find(b=>b.id===bookingId); if(!bk) return;
    const tpl=channel==="email"?EMAIL_TPL[stage]:SMS_TPL[stage];
    const content=customContent||(channel==="email"?fillT(tpl.body,bk):fillT(tpl,bk));
    const subject=customSubject||(channel==="email"?fillT(tpl.sub,bk):undefined);
    const entry={id:gid("CM"),ts:Date.now(),bookingId,custId:bk.email||bk.phone,custName:bk.name,channel,stage,content,subject,sentByName:me.name,status:"delivered"};
    setComms(prev=>[entry,...prev]);
    addAudit(channel==="email"?"EMAIL_SENT":"SMS_SENT",bookingId,`${channel==="email"?"Email":"SMS"} → ${bk.name} (${stage})`,"crm");
    toast3(`${channel==="email"?"Email":"SMS"} sent to ${bk.name}!`);
  }
  function addNote(custId,note){
    setNotes(prev=>({...prev,[custId]:[{id:gid("NT"),ts:Date.now(),note,by:me.name},...(prev[custId]||[])]}));
    addAudit("NOTE_ADDED",custId,`Note for ${custId}: "${note.substring(0,40)}"`,"crm");
    toast3("Note saved.");
  }

  // Derive customers from bookings
  const customers = Object.values(bks.reduce((acc,b)=>{
    const k=b.email||b.phone;
    if(!acc[k]) acc[k]={id:k,name:b.name,phone:b.phone,email:b.email,firstBk:b.bookedAt,lastBk:b.bookedAt,bks:[],vehicles:[]};
    acc[k].bks.push(b);
    if(b.bookedAt>acc[k].lastBk) acc[k].lastBk=b.bookedAt;
    if(!acc[k].vehicles.includes(b.plate)) acc[k].vehicles.push(b.plate);
    return acc;
  },{}));

  const usedBays = bks.filter(b=>b.stage==="stored"&&b.bayNo).map(b=>b.bayNo);
  const usedTags = bks.filter(b=>b.tagNo).map(b=>b.tagNo);
  const selected = bks.find(b=>b.id===selId)||null;
  const filtered = bks.filter(b=>{
    if(fStage!=="all"&&b.stage!==fStage) return false;
    const q=srch.toLowerCase();
    return !q||b.id.toLowerCase().includes(q)||b.name.toLowerCase().includes(q)||b.plate.toLowerCase().includes(q);
  });
  const stats={total:bks.length,active:bks.filter(b=>["booked","arrived","stored"].includes(b.stage)).length,stored:bks.filter(b=>b.stage==="stored").length,complaints:bks.filter(b=>b.stage==="complaint").length};

  if(!me) return <LoginPage users={users} onLogin={doLogin}/>;

  const role=me.role;
  const nav=[["dashboard","🏠 Dashboard",true],["bookings","📋 Bookings",true],["bays","🅿️ Bay Map",true],["crm","👥 CRM",can(role,"view_crm")],["new","+ New Booking",can(role,"create_booking")],["audit","🔍 Audit",can(role,"view_audit")],["users","⚙️ Users",can(role,"manage_users")]].filter(i=>i[2]);

  return (
    <div style={{fontFamily:"'DM Sans','Segoe UI',sans-serif",background:"#F0F4FA",minHeight:"100vh"}}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet"/>
      <style>{`*{box-sizing:border-box;margin:0;padding:0}body{color:#1a1a2e}input,select,textarea{font-family:inherit;outline:none;transition:border .15s;color:#333}input:focus,select:focus,textarea:focus{border-color:#1565C0!important;box-shadow:0 0 0 3px rgba(21,101,192,.1)}.bay{cursor:pointer;border-radius:8px;padding:6px 3px;text-align:center;font-size:11px;font-weight:700;transition:all .15s;border:2px solid transparent;user-select:none;line-height:1.4}.bay.free{background:#E8F5E9;color:#2E7D32;border-color:#A5D6A7}.bay.free:hover{background:#C8E6C9;transform:scale(1.07)}.bay.occ{background:#FFEBEE;color:#C62828;border-color:#EF9A9A;cursor:default}.bay.sel{background:#1565C0;color:#fff;border-color:#0D3B87;transform:scale(1.09)}.thumb{position:relative;border-radius:9px;overflow:hidden;aspect-ratio:4/3;background:#E8EFF8;cursor:pointer}.thumb img{width:100%;height:100%;object-fit:cover;display:block}.delbtn{position:absolute;top:4px;right:4px;background:rgba(0,0,0,.65);color:#fff;border:none;border-radius:50%;width:22px;height:22px;cursor:pointer;font-size:14px;line-height:1;display:flex;align-items:center;justify-content:center}.cap{position:absolute;bottom:0;left:0;right:0;background:rgba(0,0,0,.5);color:#fff;font-size:10px;padding:3px 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}@keyframes fu{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}.fu{animation:fu .2s ease}table tr:hover td{background:#FAFCFF}.tbtn{padding:8px 16px;border-radius:8px;border:none;cursor:pointer;font-size:13px;font-weight:600;transition:all .15s}.tbtn.on{background:#1565C0;color:#fff}.tbtn.off{background:#fff;color:#555;border:1px solid #D0DBF0}.tbtn.off:hover{background:#F0F4FA}`}</style>

      <header style={{background:"linear-gradient(135deg,#0D3B87,#1565C0)",color:"#fff",padding:"0 1.5rem",display:"flex",alignItems:"center",justifyContent:"space-between",height:"60px",position:"sticky",top:0,zIndex:200,boxShadow:"0 2px 16px rgba(13,59,135,.45)"}}>
        <div style={{display:"flex",alignItems:"center",gap:"10px",flexShrink:0}}>
          <span style={{fontSize:"20px"}}>🚗</span>
          <div><div style={{fontFamily:"'Space Grotesk',sans-serif",fontWeight:700,fontSize:"16px",lineHeight:1.2}}>HappyTravel</div><div style={{fontSize:"10px",opacity:.7}}>Parking Management</div></div>
        </div>
        <nav style={{display:"flex",gap:"2px",alignItems:"center",flexWrap:"nowrap",overflowX:"auto"}}>
          {nav.map(([v,label])=>(<button key={v} onClick={()=>go(v)} style={{background:view===v?"rgba(255,255,255,.2)":"transparent",border:view===v?"1px solid rgba(255,255,255,.35)":"1px solid transparent",color:"#fff",padding:"5px 10px",borderRadius:"7px",cursor:"pointer",fontSize:"12px",fontWeight:500,whiteSpace:"nowrap"}}>{label}</button>))}
          <div style={{width:"1px",height:"24px",background:"rgba(255,255,255,.2)",margin:"0 6px",flexShrink:0}}/>
          <div style={{display:"flex",alignItems:"center",gap:"6px",cursor:"pointer",flexShrink:0}} onClick={()=>go("profile")}>
            <div style={{width:"28px",height:"28px",borderRadius:"50%",background:"rgba(255,255,255,.25)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:"12px",fontWeight:700}}>{me.name.charAt(0)}</div>
            <div style={{lineHeight:1.2}}><div style={{fontSize:"11px",fontWeight:600}}>{me.name}</div><div style={{fontSize:"10px",opacity:.7,background:ROLE_COLORS[role]+"44",padding:"1px 6px",borderRadius:"8px",display:"inline-block"}}>{ROLE_LABELS[role]}</div></div>
          </div>
          <button onClick={doLogout} style={{background:"rgba(255,255,255,.1)",border:"1px solid rgba(255,255,255,.2)",color:"#fff",padding:"5px 10px",borderRadius:"7px",cursor:"pointer",fontSize:"11px",marginLeft:"4px",flexShrink:0}}>Logout</button>
        </nav>
      </header>

      {toast&&<div className="fu" style={{position:"fixed",top:"70px",right:"20px",zIndex:999,background:toast.type==="warn"?"#E65100":"#1B5E20",color:"#fff",padding:"11px 18px",borderRadius:"10px",fontSize:"14px",fontWeight:600,boxShadow:"0 4px 20px rgba(0,0,0,.3)"}}>{toast.msg}</div>}

      <main style={{maxWidth:"1240px",margin:"0 auto",padding:"1.75rem 1.5rem"}}>
        {view==="dashboard" && <ViewDash bks={bks} stats={stats} go={go} setFStage={setFStage} role={role} me={me} comms={comms}/>}
        {view==="bays"      && <ViewBays bks={bks} usedBays={usedBays} go={go}/>}
        {view==="bookings"  && <ViewList bks={filtered} role={role} go={go} srch={srch} setSrch={setSrch} fStage={fStage} setFStage={setFStage}/>}
        {view==="new"       && can(role,"create_booking") && <ViewNewBk form={nbForm} setForm={setNbForm} onSubmit={createBk}/>}
        {view==="detail"    && selected && <ViewDetail bk={selected} role={role} usedBays={usedBays} usedTags={usedTags} onBack={()=>go("bookings")} onAdvance={advance} onUpdatePhotos={(id,photos)=>updPhotos(id,photos,selected)} cmpForm={cmpForm} setCmpForm={setCmpForm} onComplaint={(id)=>doComplaint(id,selected)} onResolve={(id)=>doResolve(id,selected)} onDelete={can(role,"delete_booking")?doDelete:null} me={me} onSendComm={can(role,"send_comms")?sendComm:null} commsLog={comms.filter(c=>c.bookingId===selected.id)}/>}
        {view==="crm"       && can(role,"view_crm") && <ViewCRM customers={customers} bks={bks} comms={comms} notes={notes} onSendComm={can(role,"send_comms")?sendComm:null} onAddNote={addNote} go={go} role={role}/>}
        {view==="audit"     && can(role,"view_audit") && <ViewAudit log={aud} users={users}/>}
        {view==="users"     && can(role,"manage_users") && <ViewUsers users={users} setUsers={setUsers} addAudit={addAudit} me={me} toast3={toast3}/>}
        {view==="profile"   && <ViewProfile me={me} aud={aud}/>}
      </main>
    </div>
  );
}

// ─── Login ────────────────────────────────────────────────────────────────────
function LoginPage({users,onLogin}){
  const [u,setU]=useState(""); const [p,setP]=useState(""); const [err,setErr]=useState(""); const [show,setShow]=useState(false);
  function login(){ const user=users.find(x=>x.username===u&&x.password===p&&x.active); user?(setErr(""),onLogin(user)):setErr("Invalid credentials or account inactive."); }
  return (
    <div style={{fontFamily:"'DM Sans','Segoe UI',sans-serif",minHeight:"100vh",background:"linear-gradient(135deg,#0D3B87,#1565C0 55%,#0277BD)",display:"flex",alignItems:"center",justifyContent:"center",padding:"2rem"}}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet"/>
      <style>{`*{box-sizing:border-box;margin:0;padding:0}input{font-family:inherit;outline:none;transition:border .15s}input:focus{border-color:#1565C0!important;box-shadow:0 0 0 3px rgba(21,101,192,.15)!important}@keyframes sl{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}.sl{animation:sl .3s ease}`}</style>
      <div className="login-split" style={{display:"flex",width:"100%",maxWidth:"900px",borderRadius:"24px",overflow:"hidden",boxShadow:"0 24px 80px rgba(0,0,0,.4)"}}>
        <div className="login-brand" style={{flex:1,background:"rgba(255,255,255,.07)",padding:"3rem",display:"flex",flexDirection:"column",justifyContent:"space-between",color:"#fff"}}>
          <div>
            <div style={{display:"flex",alignItems:"center",gap:"10px",marginBottom:"2.5rem"}}><span style={{fontSize:"28px"}}>🚗</span><div><div style={{fontFamily:"'Space Grotesk',sans-serif",fontWeight:700,fontSize:"22px"}}>HappyTravel</div><div style={{fontSize:"12px",opacity:.75}}>Vehicle Parking Management</div></div></div>
            <h2 style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:"26px",fontWeight:700,marginBottom:"1rem",lineHeight:1.3}}>Secure Parking<br/>Operations Portal</h2>
            <p style={{fontSize:"14px",opacity:.8,lineHeight:1.7}}>Manage bookings, bay assignments, customer communications, and CRM from one platform.</p>
          </div>
          <div className="form-grid-2" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"10px",marginTop:"2rem"}}>
            {[["admin","Full access"],["manager","Bookings + CRM"],["staff","Advance stages"],["viewer","View only"]].map(([r,d])=>(
              <div key={r} style={{background:"rgba(255,255,255,.1)",borderRadius:"10px",padding:"10px 14px",border:"1px solid rgba(255,255,255,.15)"}}>
                <div style={{fontSize:"12px",fontWeight:700}}>{ROLE_LABELS[r]}</div>
                <div style={{fontSize:"11px",opacity:.7,marginTop:"2px"}}>{d}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="sl login-form-panel" style={{width:"380px",background:"#fff",padding:"3rem",display:"flex",flexDirection:"column",justifyContent:"center"}}>
          <h3 style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:"22px",fontWeight:700,color:"#0D3B87",marginBottom:"6px"}}>Sign In</h3>
          <p style={{fontSize:"13px",color:"#888",marginBottom:"2rem"}}>Enter your credentials to continue</p>
          <div style={{marginBottom:"14px"}}><label style={LS}>Username</label><input value={u} onChange={e=>setU(e.target.value)} onKeyDown={e=>e.key==="Enter"&&login()} style={{width:"100%",padding:"11px 14px",borderRadius:"10px",border:"1.5px solid #D0DBF0",fontSize:"14px"}} placeholder="e.g. admin"/></div>
          <div style={{marginBottom:"18px",position:"relative"}}><label style={LS}>Password</label><input type={show?"text":"password"} value={p} onChange={e=>setP(e.target.value)} onKeyDown={e=>e.key==="Enter"&&login()} style={{width:"100%",padding:"11px 14px",borderRadius:"10px",border:"1.5px solid #D0DBF0",fontSize:"14px"}} placeholder="••••••••"/><button onClick={()=>setShow(s=>!s)} style={{position:"absolute",right:"12px",top:"32px",background:"none",border:"none",cursor:"pointer",color:"#888",fontSize:"12px"}}>{show?"Hide":"Show"}</button></div>
          {err&&<div style={{background:"#FFEBEE",color:"#C62828",borderRadius:"8px",padding:"10px 14px",fontSize:"13px",marginBottom:"14px",fontWeight:500}}>{err}</div>}
          <button onClick={login} style={{background:"linear-gradient(135deg,#0D3B87,#1565C0)",color:"#fff",border:"none",padding:"13px",borderRadius:"10px",fontWeight:700,cursor:"pointer",fontSize:"15px",width:"100%"}}>Sign In →</button>
          <div style={{marginTop:"1.5rem",padding:"12px 14px",background:"#F7FAFF",borderRadius:"10px",fontSize:"12px",lineHeight:2}}>
            <div style={{fontWeight:700,color:"#4A6FA5",fontSize:"11px",textTransform:"uppercase",letterSpacing:".5px",marginBottom:"4px"}}>Demo Credentials</div>
            {[["admin","admin123"],["manager","mgr123"],["staff1","staff123"],["viewer","view123"]].map(([un,pw])=>(
              <div key={un} style={{display:"flex",justifyContent:"space-between",cursor:"pointer",color:"#1565C0"}} onClick={()=>{setU(un);setP(pw);}}>
                <span>{un}</span><span style={{fontFamily:"monospace",color:"#888"}}>{pw}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Dashboard ────────────────────────────────────────────────────────────────
function ViewDash({bks,stats,go,setFStage,role,me,comms}){
  return (
    <div className="fu">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-end",marginBottom:"1.5rem"}}>
        <div><h1 style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:"25px",fontWeight:700,color:"#0D3B87"}}>Operations Overview</h1><p style={{fontSize:"13px",color:"#888",marginTop:"4px"}}>Welcome back, {me.name}</p></div>
        <div style={{fontSize:"12px",color:"#888",textAlign:"right"}}><div style={{fontWeight:600,color:ROLE_COLORS[role]}}>{ROLE_LABELS[role]}</div><div>{fmt(Date.now())}</div></div>
      </div>
      <div className="grid-4" style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"14px",marginBottom:"2rem"}}>
        {[{l:"Total",v:stats.total,c:"#1565C0",bg:"#E3F2FD"},{l:"Active",v:stats.active,c:"#F57F17",bg:"#FFF8E1"},{l:"Stored",v:stats.stored,c:"#2E7D32",bg:"#E8F5E9"},{l:"Complaints",v:stats.complaints,c:"#C62828",bg:"#FFEBEE"}].map(s=>(
          <div key={s.l} style={{background:s.bg,borderRadius:"14px",padding:"1.25rem 1.5rem",border:"1px solid "+s.c+"22"}}><div style={{fontSize:"11px",color:s.c,fontWeight:700,textTransform:"uppercase",letterSpacing:".5px"}}>{s.l}</div><div style={{fontSize:"34px",fontWeight:700,color:s.c,marginTop:"6px"}}>{s.v}</div></div>
        ))}
      </div>
      <div className="grid-3" style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"16px"}}>
        <Card>
          <SH title="Pipeline"/>
          {Object.keys(STATUS_LABELS).map(st=>{const c=bks.filter(b=>b.stage===st).length;return(<div key={st} onClick={()=>{setFStage(st);go("bookings");}} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"9px 0",borderBottom:"1px solid #F0F4FA",cursor:"pointer"}}><span style={{fontSize:"13px",color:STATUS_COLORS[st],fontWeight:600}}>{STATUS_LABELS[st]}</span><span style={{fontWeight:700,fontSize:"17px",color:STATUS_COLORS[st]}}>{c}</span></div>);})}
        </Card>
        <Card>
          <SH title="Recent Bookings"/>
          {bks.slice(0,7).map(b=>(<div key={b.id} onClick={()=>go("detail",b.id)} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 0",borderBottom:"1px solid #F0F4FA",cursor:"pointer"}}><div><span style={{fontWeight:600,fontSize:"13px"}}>{b.name}</span><span style={{marginLeft:"7px",fontSize:"11px",color:"#888"}}>{b.plate}</span></div><Bdg stage={b.stage}/></div>))}
        </Card>
        <Card>
          <SH title="Recent Communications"/>
          {comms.length===0?<p style={{color:"#bbb",fontSize:"13px",fontStyle:"italic"}}>None yet.</p>:comms.slice(0,5).map(c=>(<div key={c.id} style={{padding:"7px 0",borderBottom:"1px solid #F0F4FA"}}><div style={{display:"flex",justifyContent:"space-between",marginBottom:"2px"}}><span style={{fontSize:"12px",fontWeight:600}}>{c.custName}</span><span style={{fontSize:"11px",fontWeight:700,color:c.channel==="email"?"#1565C0":"#00838F",background:c.channel==="email"?"#E3F2FD":"#E0F7FA",padding:"2px 7px",borderRadius:"10px"}}>{c.channel==="email"?"✉️":"💬"}</span></div><div style={{fontSize:"11px",color:"#999"}}>{fmtS(c.ts)}</div></div>))}
          {can(role,"view_crm")&&<button onClick={()=>go("crm")} style={{marginTop:"10px",width:"100%",background:"none",border:"1px solid #D0DBF0",borderRadius:"8px",padding:"7px",fontSize:"12px",color:"#1565C0",cursor:"pointer",fontWeight:600}}>Open CRM →</button>}
        </Card>
      </div>
    </div>
  );
}

// ─── Bay Map ──────────────────────────────────────────────────────────────────
function ViewBays({bks,usedBays,go}){
  return (
    <div className="fu">
      <h1 style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:"24px",fontWeight:700,color:"#0D3B87",marginBottom:".5rem"}}>Parking Bay Map</h1>
      <div style={{display:"flex",gap:"12px",alignItems:"center",marginBottom:"1.5rem"}}>
        <span style={{background:"#E8F5E9",color:"#2E7D32",fontWeight:700,padding:"4px 12px",borderRadius:"7px",fontSize:"13px"}}>Free</span>
        <span style={{background:"#FFEBEE",color:"#C62828",fontWeight:700,padding:"4px 12px",borderRadius:"7px",fontSize:"13px"}}>Occupied</span>
        <span style={{color:"#666",fontSize:"13px"}}>{usedBays.length} / {ROWS.length*BPR} occupied</span>
      </div>
      {ROWS.map(row=>(
        <Card key={row} style={{marginBottom:"14px"}}>
          <SH title={"Row "+row}/>
          <div style={{display:"grid",gridTemplateColumns:"repeat(8,1fr)",gap:"8px"}}>
            {Array.from({length:BPR},(_,i)=>{const bay=`${row}-${String(i+1).padStart(2,"0")}`;const occ=usedBays.includes(bay);const bk=bks.find(b=>b.bayNo===bay&&b.stage==="stored");return(<div key={bay} className={`bay ${occ?"occ":"free"}`} onClick={()=>occ&&bk&&go("detail",bk.id)} title={occ?`${bk?.name} · ${bk?.plate}`:"Available"}><div style={{fontSize:"15px"}}>{occ?"🚗":"⬜"}</div><div>{bay}</div>{occ&&bk&&<div style={{fontSize:"10px",fontWeight:400,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{bk.plate}</div>}</div>);})}
          </div>
        </Card>
      ))}
    </div>
  );
}

// ─── Bookings List ────────────────────────────────────────────────────────────
function ViewList({bks,role,go,srch,setSrch,fStage,setFStage}){
  return (
    <div className="fu">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"1.25rem"}}>
        <h1 style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:"24px",fontWeight:700,color:"#0D3B87"}}>All Bookings</h1>
        {can(role,"create_booking")&&<button onClick={()=>go("new")} style={{background:"#1565C0",color:"#fff",border:"none",padding:"10px 20px",borderRadius:"10px",fontWeight:700,cursor:"pointer",fontSize:"14px"}}>+ New Booking</button>}
      </div>
      <div style={{display:"flex",gap:"10px",marginBottom:"1.25rem"}}>
        <input value={srch} onChange={e=>setSrch(e.target.value)} placeholder="Search by ID, name or plate…" style={{flex:1,padding:"10px 14px",borderRadius:"10px",border:"1.5px solid #D0DBF0",fontSize:"14px",background:"#fff"}}/>
        <select value={fStage} onChange={e=>setFStage(e.target.value)} style={{padding:"10px 14px",borderRadius:"10px",border:"1.5px solid #D0DBF0",fontSize:"14px",background:"#fff"}}>
          <option value="all">All Stages</option>
          {Object.entries(STATUS_LABELS).map(([k,v])=><option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <Card style={{padding:0,overflow:"hidden"}}>
        <table className="rtable" style={{width:"100%",borderCollapse:"collapse"}}>
          <thead><tr style={{background:"#F7FAFF"}}>{["ID","Customer","Vehicle","Plate","Bay / Tag","Photos","Status",""].map(h=><th key={h} style={{padding:"11px 13px",textAlign:"left",fontSize:"11px",fontWeight:700,color:"#4A6FA5",textTransform:"uppercase",letterSpacing:".5px"}}>{h}</th>)}</tr></thead>
          <tbody>
            {bks.map(b=>(
              <tr key={b.id} style={{borderTop:"1px solid #F0F4FA"}}>
                <td style={{padding:"11px 13px",fontWeight:700,fontSize:"12px",color:"#1565C0"}}>{b.id}</td>
                <td style={{padding:"11px 13px"}}><div style={{fontWeight:500,fontSize:"13px"}}>{b.name}</div><div style={{fontSize:"11px",color:"#888"}}>{b.phone}</div></td>
                <td style={{padding:"11px 13px",fontSize:"13px"}}>{b.vehicle}</td>
                <td style={{padding:"11px 13px",fontFamily:"monospace",fontWeight:700,fontSize:"13px"}}>{b.plate}</td>
                <td style={{padding:"11px 13px",fontSize:"12px"}}>{b.bayNo?`${b.bayNo} · ${b.tagNo}`:"—"}</td>
                <td style={{padding:"11px 13px"}}>{b.photos&&b.photos.length>0?<span style={{background:"#E3F2FD",color:"#1565C0",fontWeight:700,fontSize:"11px",padding:"3px 8px",borderRadius:"6px"}}>📷 {b.photos.length}</span>:<span style={{color:"#ccc",fontSize:"12px"}}>—</span>}</td>
                <td style={{padding:"11px 13px"}}><Bdg stage={b.stage}/></td>
                <td style={{padding:"11px 13px"}}><button onClick={()=>go("detail",b.id)} style={{background:"#E3F2FD",color:"#1565C0",border:"none",padding:"6px 13px",borderRadius:"8px",cursor:"pointer",fontWeight:700,fontSize:"12px"}}>View</button></td>
              </tr>
            ))}
            {bks.length===0&&<tr><td colSpan={8} style={{padding:"2rem",textAlign:"center",color:"#aaa"}}>No bookings found.</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

// ─── New Booking ──────────────────────────────────────────────────────────────
function ViewNewBk({form,setForm,onSubmit}){
  const ok=form.name&&form.phone&&form.vehicle&&form.plate&&form.travelFrom&&form.travelTo;
  const F=(k,label,type)=>(<div><label style={LS}>{label}</label><input type={type||"text"} value={form[k]} onChange={e=>setForm(p=>({...p,[k]:e.target.value}))} style={{width:"100%",padding:"10px 14px",borderRadius:"10px",border:"1.5px solid #D0DBF0",fontSize:"14px"}}/></div>);
  return (
    <div style={{maxWidth:"640px"}} className="fu">
      <h1 style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:"24px",fontWeight:700,color:"#0D3B87",marginBottom:"1.5rem"}}>New Parking Booking</h1>
      <Card>
        <SH title="Customer Details"/>
        <div className="form-grid-2" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"14px",marginBottom:"1.25rem"}}>{F("name","Full Name *")}{F("phone","Phone *")}{F("email","Email","email")}</div>
        <SH title="Vehicle Details"/>
        <div className="form-grid-2" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"14px",marginBottom:"1.25rem"}}>{F("vehicle","Model *")}{F("plate","Plate Number *")}{F("color","Color")}</div>
        <SH title="Travel Dates"/>
        <div className="form-grid-2" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"14px",marginBottom:"1.25rem"}}>{F("travelFrom","Travel From *","date")}{F("travelTo","Travel To *","date")}</div>
        <div style={{marginBottom:"1.5rem"}}><label style={LS}>Notes</label><textarea value={form.notes} onChange={e=>setForm(p=>({...p,notes:e.target.value}))} rows={3} style={{width:"100%",padding:"10px 14px",borderRadius:"10px",border:"1.5px solid #D0DBF0",fontSize:"14px",resize:"vertical"}}/></div>
        <button onClick={onSubmit} disabled={!ok} style={{background:"#1565C0",color:"#fff",border:"none",padding:"13px",borderRadius:"10px",fontWeight:700,cursor:"pointer",fontSize:"15px",width:"100%",opacity:ok?1:.5}}>Confirm Booking &amp; Generate ID</button>
      </Card>
    </div>
  );
}

// ─── Booking Detail ───────────────────────────────────────────────────────────
function ViewDetail({bk,role,usedBays,usedTags,onBack,onAdvance,onUpdatePhotos,cmpForm,setCmpForm,onComplaint,onResolve,onDelete,me,onSendComm,commsLog}){
  const [selBay,setSelBay]=useState("");
  const [dmg,setDmg]=useState(null);
  const [photos,setPhotos]=useState(bk.photos||[]);
  const [lb,setLb]=useState(null);
  const [cdel,setCdel]=useState(false);
  const [tab,setTab]=useState("workflow");
  const fileRef=useRef();
  const camRef=useRef();
  const si=STAGE_ORDER.indexOf(bk.stage);
  const isC=bk.stage==="complaint";
  const autoTag=gTag(usedTags.filter(t=>t!==bk.tagNo));
  const showPh=["arrived","stored","returned","complaint","closed"].includes(bk.stage);

  function handleFiles(e){
    Array.from(e.target.files).forEach(file=>{const r=new FileReader();r.onload=ev=>setPhotos(prev=>{const u=[...prev,{src:ev.target.result,name:file.name}];onUpdatePhotos(bk.id,u);return u;});r.readAsDataURL(file);});
    e.target.value="";
  }
  function rmPhoto(i){setPhotos(prev=>{const u=prev.filter((_,idx)=>idx!==i);onUpdatePhotos(bk.id,u);return u;});}

  return (
    <div className="fu">
      {lb!==null&&(
        <div onClick={()=>setLb(null)} style={{position:"fixed",inset:0,background:"rgba(0,0,0,.92)",zIndex:9999,display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column"}}>
          <img src={photos[lb]?.src} alt="" style={{maxWidth:"90vw",maxHeight:"78vh",borderRadius:"12px"}} onClick={e=>e.stopPropagation()}/>
          <div style={{color:"#fff",fontSize:"13px",marginTop:"12px"}}>{photos[lb]?.name} · {lb+1}/{photos.length}</div>
          <div style={{display:"flex",gap:"8px",marginTop:"10px"}}>
            {lb>0&&<button onClick={e=>{e.stopPropagation();setLb(lb-1);}} style={{background:"rgba(255,255,255,.15)",color:"#fff",border:"none",padding:"7px 14px",borderRadius:"8px",cursor:"pointer"}}>← Prev</button>}
            {lb<photos.length-1&&<button onClick={e=>{e.stopPropagation();setLb(lb+1);}} style={{background:"rgba(255,255,255,.15)",color:"#fff",border:"none",padding:"7px 14px",borderRadius:"8px",cursor:"pointer"}}>Next →</button>}
          </div>
          <div style={{position:"absolute",top:"20px",right:"28px",color:"#fff",fontSize:"30px",cursor:"pointer"}} onClick={()=>setLb(null)}>×</div>
        </div>
      )}

      <div style={{display:"flex",alignItems:"center",gap:"10px",marginBottom:"1.5rem",flexWrap:"wrap"}}>
        <button onClick={onBack} style={{background:"#E3F2FD",color:"#1565C0",border:"none",padding:"7px 13px",borderRadius:"8px",cursor:"pointer",fontWeight:700,fontSize:"13px"}}>← Back</button>
        <h1 style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:"20px",fontWeight:700,color:"#0D3B87"}}>Booking {bk.id}</h1>
        <Bdg stage={bk.stage} large/>
        <div style={{flex:1}}/>
        {onDelete&&!cdel&&<button onClick={()=>setCdel(true)} style={{background:"#FFEBEE",color:"#C62828",border:"1px solid #EF9A9A",padding:"6px 12px",borderRadius:"8px",cursor:"pointer",fontWeight:700,fontSize:"12px"}}>🗑 Delete</button>}
        {onDelete&&cdel&&<div style={{display:"flex",alignItems:"center",gap:"8px",background:"#FFEBEE",padding:"6px 10px",borderRadius:"10px",border:"1px solid #EF9A9A"}}><span style={{fontSize:"12px",color:"#C62828",fontWeight:600}}>Confirm?</span><button onClick={()=>onDelete(bk.id)} style={{background:"#C62828",color:"#fff",border:"none",padding:"5px 10px",borderRadius:"7px",cursor:"pointer",fontWeight:700,fontSize:"12px"}}>Yes</button><button onClick={()=>setCdel(false)} style={{background:"#fff",color:"#555",border:"1px solid #ccc",padding:"5px 10px",borderRadius:"7px",cursor:"pointer",fontSize:"12px"}}>No</button></div>}
      </div>

      <div className="detail-grid" style={{display:"grid",gridTemplateColumns:"1fr 285px",gap:"18px"}}>
        <div>
          <Card style={{marginBottom:"14px"}}>
            <div className="form-grid-2" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"18px"}}>
              <div><SH title="Customer"/><IR l="Name" v={bk.name}/><IR l="Phone" v={bk.phone}/><IR l="Email" v={bk.email||"—"}/></div>
              <div><SH title="Vehicle"/><IR l="Model" v={bk.vehicle}/><IR l="Plate" v={bk.plate} mono/><IR l="Color" v={bk.color||"—"}/></div>
              <div><SH title="Travel"/><IR l="From" v={bk.travelFrom}/><IR l="To" v={bk.travelTo}/></div>
              {bk.bayNo&&<div><SH title="Bay Assignment"/><IR l="Bay No." v={bk.bayNo}/><IR l="Tag No." v={bk.tagNo}/></div>}
            </div>
            {bk.notes&&<div style={{marginTop:"12px",padding:"10px 12px",background:"#F7FAFF",borderRadius:"10px",fontSize:"13px",color:"#555"}}><strong>Notes:</strong> {bk.notes}</div>}
          </Card>

          <div style={{display:"flex",gap:"6px",marginBottom:"12px"}}>
            {[["workflow","⚙️ Workflow"],["photos","📷 Photos"+(photos.length?` (${photos.length})`:"")],["comms","💬 Comms"+(commsLog.length?` (${commsLog.length})`:"")] ].map(([t,l])=>(
              <button key={t} onClick={()=>setTab(t)} className={`tbtn ${tab===t?"on":"off"}`}>{l}</button>
            ))}
          </div>

          {tab==="photos"&&(
            <Card>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"12px",flexWrap:"wrap",gap:"8px"}}>
                <SH title={bk.stage==="arrived"?"Condition at Collection":bk.stage==="returned"?"Handover Reference":"Vehicle Photos"}/>
                {bk.stage==="arrived"&&can(role,"upload_photos")&&<div style={{display:"flex",gap:"8px"}}>
                  <button onClick={()=>camRef.current.click()} style={{background:"#1565C0",color:"#fff",border:"none",padding:"7px 14px",borderRadius:"8px",cursor:"pointer",fontWeight:700,fontSize:"13px"}}>📷 Camera</button>
                  <button onClick={()=>fileRef.current.click()} style={{background:"#E3F2FD",color:"#1565C0",border:"none",padding:"7px 14px",borderRadius:"8px",cursor:"pointer",fontWeight:700,fontSize:"13px"}}>+ Upload</button>
                </div>}
              </div>
              <input ref={fileRef} type="file" accept="image/*" multiple style={{display:"none"}} onChange={handleFiles}/>
              <input ref={camRef} type="file" accept="image/*" capture="environment" style={{display:"none"}} onChange={handleFiles}/>
              {photos.length===0?(
                bk.stage==="arrived"&&can(role,"upload_photos")?(
                  <div style={{border:"2.5px dashed #B0C4DE",borderRadius:"12px",padding:"2rem 1.5rem",textAlign:"center",color:"#4A6FA5"}}>
                    <div style={{fontSize:"38px",marginBottom:"8px"}}>📷</div>
                    <div style={{fontWeight:700,fontSize:"15px",marginBottom:"4px"}}>Add condition photos</div>
                    <div style={{fontSize:"13px",color:"#888",marginBottom:"16px"}}>Front, rear, both sides</div>
                    <div style={{display:"flex",gap:"10px",justifyContent:"center",flexWrap:"wrap"}}>
                      <button onClick={()=>camRef.current.click()} style={{background:"#1565C0",color:"#fff",border:"none",padding:"10px 18px",borderRadius:"9px",cursor:"pointer",fontWeight:700,fontSize:"13px"}}>📷 Take Photo</button>
                      <button onClick={()=>fileRef.current.click()} style={{background:"#fff",color:"#1565C0",border:"1.5px solid #1565C0",padding:"10px 18px",borderRadius:"9px",cursor:"pointer",fontWeight:700,fontSize:"13px"}}>🖼 Choose from Gallery</button>
                    </div>
                  </div>
                ):<p style={{color:"#bbb",fontSize:"13px",fontStyle:"italic"}}>No photos recorded.</p>
              ):(
                <div>
                  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(110px,1fr))",gap:"10px"}}>
                    {photos.map((p,i)=>(<div key={i} className="thumb" onClick={()=>setLb(i)}><img src={p.src} alt={p.name}/>{bk.stage==="arrived"&&can(role,"upload_photos")&&<button className="delbtn" onClick={e=>{e.stopPropagation();rmPhoto(i);}}>×</button>}<div className="cap">{p.name}</div></div>))}
                    {bk.stage==="arrived"&&can(role,"upload_photos")&&<div onClick={()=>camRef.current.click()} style={{border:"2.5px dashed #B0C4DE",borderRadius:"10px",aspectRatio:"4/3",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",cursor:"pointer",color:"#4A6FA5",fontSize:"12px",fontWeight:700}}><div style={{fontSize:"24px"}}>+</div>More</div>}
                  </div>
                  <p style={{fontSize:"11px",color:"#999",marginTop:"8px"}}>{photos.length} photo{photos.length!==1?"s":""} · tap to enlarge</p>
                </div>
              )}
              {bk.stage==="returned"&&photos.length>0&&<div style={{background:"#E3F2FD",borderRadius:"9px",padding:"9px 12px",marginTop:"12px",fontSize:"13px",color:"#1565C0",fontWeight:500}}>📷 Customer can compare these against current condition</div>}
            </Card>
          )}

          {tab==="comms"&&<CommsPanel bk={bk} commsLog={commsLog} onSendComm={onSendComm} role={role}/>}

          {tab==="workflow"&&(
            <Card>
              <SH title="Workflow Actions"/>
              {!can(role,"advance_stage")&&<div style={{background:"#F7FAFF",borderRadius:"10px",padding:"14px",fontSize:"13px",color:"#888",textAlign:"center"}}>View-only access. Contact a manager to advance this booking.</div>}
              {can(role,"advance_stage")&&(<>
                {bk.stage==="booked"&&<AC title="Vehicle Arrived" desc="Confirm received. Next: upload condition photos and assign bay."><Abtn label="Mark as Arrived" color="#0277BD" onClick={()=>onAdvance(bk.id,"arrived",{arrivedAt:Date.now()},`booked → arrived for ${bk.name}`)}/></AC>}
                {bk.stage==="arrived"&&(
                  <AC title="Assign Parking Bay" desc={`Auto-tag: ${autoTag}. Select a free bay below.`}>
                    {ROWS.map(row=>(
                      <div key={row} style={{marginBottom:"10px"}}>
                        <div style={{fontSize:"11px",fontWeight:700,color:"#4A6FA5",marginBottom:"4px"}}>ROW {row}</div>
                        <div style={{display:"grid",gridTemplateColumns:"repeat(8,1fr)",gap:"4px"}}>
                          {Array.from({length:BPR},(_,i)=>{const bay=`${row}-${String(i+1).padStart(2,"0")}`;const occ=usedBays.includes(bay);return(<div key={bay} className={`bay ${occ?"occ":selBay===bay?"sel":"free"}`} onClick={()=>!occ&&setSelBay(bay)}>{bay}</div>);})}
                        </div>
                      </div>
                    ))}
                    {selBay&&<div style={{background:"#E8F5E9",border:"1px solid #A5D6A7",borderRadius:"9px",padding:"9px 14px",marginBottom:"10px",display:"flex",justifyContent:"space-between"}}><span style={{fontSize:"13px",color:"#2E7D32",fontWeight:700}}>Bay: {selBay}</span><span style={{fontSize:"13px",color:"#2E7D32",fontWeight:700}}>Tag: {autoTag}</span></div>}
                    {photos.length===0&&<div style={{background:"#FFF8E1",border:"1px solid #FFE082",borderRadius:"9px",padding:"9px 12px",marginBottom:"10px",fontSize:"13px",color:"#E65100",fontWeight:500}}>⚠ No photos uploaded yet.</div>}
                    <Abtn label={selBay?`Store in Bay ${selBay} — Tag ${autoTag}`:"Select a bay to continue"} color="#F57F17" disabled={!selBay} onClick={()=>onAdvance(bk.id,"stored",{bayNo:selBay,tagNo:autoTag,storedAt:Date.now()},`arrived → stored (Bay ${selBay}, Tag ${autoTag})`)}/>
                  </AC>
                )}
                {bk.stage==="stored"&&<AC title="Customer Returning" desc={`Bay ${bk.bayNo} · Tag ${bk.tagNo}. Retrieve and bring to pickup point.`}><Abtn label="Customer Returned — Retrieve & Deliver" color="#2E7D32" onClick={()=>onAdvance(bk.id,"returned",{returnedAt:Date.now()},`stored → returned for ${bk.name}`)}/></AC>}
                {bk.stage==="returned"&&dmg===null&&(
                  <AC title="Handover — Customer Inspection" desc="Confirm vehicle condition after customer checks.">
                    {photos.length>0?<div style={{background:"#E3F2FD",borderRadius:"9px",padding:"9px 12px",marginBottom:"12px",fontSize:"13px",color:"#1565C0",fontWeight:500}}>📷 {photos.length} photos in Photos tab for reference</div>:null}
                    <div className="form-grid-2" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"10px"}}>
                      <Abtn label="✓ No Damage — Close" color="#2E7D32" onClick={()=>{setDmg(false);onAdvance(bk.id,"closed",{closedAt:Date.now()},`closed – no damage for ${bk.name}`);}}/>
                      <Abtn label="⚠ Damage Reported" color="#C62828" onClick={()=>setDmg(true)}/>
                    </div>
                  </AC>
                )}
                {bk.stage==="returned"&&dmg===true&&(
                  <AC title="Create Complaint" desc="Document damage. Resolve within 4 days.">
                    <div style={{marginBottom:"10px"}}><label style={LS}>Description</label><textarea value={cmpForm.description} onChange={e=>setCmpForm(p=>({...p,description:e.target.value}))} rows={3} style={{width:"100%",padding:"9px 12px",borderRadius:"9px",border:"1.5px solid #D0DBF0",fontSize:"13px",resize:"vertical"}}/></div>
                    <div style={{marginBottom:"12px"}}><label style={LS}>Severity</label><select value={cmpForm.severity} onChange={e=>setCmpForm(p=>({...p,severity:e.target.value}))} style={{width:"100%",padding:"9px 12px",borderRadius:"9px",border:"1.5px solid #D0DBF0",fontSize:"13px"}}><option value="low">Low — Minor cosmetic</option><option value="medium">Medium — Noticeable</option><option value="high">High — Structural / Safety</option></select></div>
                    <Abtn label="Create Complaint" color="#C62828" disabled={!cmpForm.description} onClick={()=>onComplaint(bk.id)}/>
                  </AC>
                )}
                {bk.stage==="complaint"&&<AC title="Complaint Under Investigation" desc={`${(bk.complaint?.severity||"").toUpperCase()} · 4-day SLA · Opened ${fmt(bk.complaint?.createdAt)}`}><div style={{background:"#FFEBEE",border:"1px solid #EF9A9A",borderRadius:"9px",padding:"10px 12px",marginBottom:"12px",fontSize:"13px",color:"#C62828"}}>{bk.complaint?.description}</div><Abtn label="Resolve & Close Booking" color="#2E7D32" onClick={()=>onResolve(bk.id)}/></AC>}
                {bk.stage==="closed"&&<div style={{background:"#E8F5E9",border:"1px solid #A5D6A7",borderRadius:"12px",padding:"1.75rem",textAlign:"center"}}><div style={{fontSize:"36px"}}>✅</div><div style={{fontWeight:700,color:"#2E7D32",fontSize:"16px",marginTop:"8px"}}>Booking Closed Successfully</div><div style={{fontSize:"13px",color:"#558B2F",marginTop:"4px"}}>Vehicle handed over · All steps complete</div></div>}
              </>)}
            </Card>
          )}
        </div>

        <div>
          <Card style={{marginBottom:"14px"}}>
            <SH title="Process Timeline"/>
            {[["Booking Created",bk.bookedAt,"booked"],["Vehicle Arrived",bk.arrivedAt,"arrived"],["Stored in Bay",bk.storedAt,"stored"],["Customer Returned",bk.returnedAt,"returned"],["Closed",bk.closedAt,"closed"]].map((item,i)=>{
              const done=isC?i<=STAGE_ORDER.indexOf("returned"):si>=i;
              return(<div key={item[0]} style={{display:"flex",gap:"9px",alignItems:"flex-start"}}>
                <div style={{display:"flex",flexDirection:"column",alignItems:"center",flexShrink:0}}>
                  <div style={{width:"22px",height:"22px",borderRadius:"50%",background:done?"#2E7D32":"#E8EFF8",display:"flex",alignItems:"center",justifyContent:"center",fontSize:"11px",color:done?"#fff":"#aaa",fontWeight:700}}>{done?"✓":String(i+1)}</div>
                  {i<4&&<div style={{width:"2px",height:"18px",background:done?"#A5D6A7":"#E8EFF8"}}/>}
                </div>
                <div style={{paddingTop:"2px",flex:1}}>
                  <div style={{fontSize:"12px",fontWeight:600,color:done?"#222":"#bbb"}}>{item[0]}</div>
                  {item[1]&&<div style={{fontSize:"11px",color:"#888"}}>{fmt(item[1])}</div>}
                  {item[2]==="stored"&&bk.bayNo&&<div style={{fontSize:"11px",color:"#F57F17",fontWeight:600}}>Bay {bk.bayNo} · {bk.tagNo}</div>}
                  {i<4&&<div style={{height:"5px"}}/>}
                </div>
              </div>);
            })}
            {isC&&<div style={{marginTop:"8px",padding:"9px 12px",background:"#FFEBEE",borderRadius:"9px",fontSize:"12px",color:"#C62828",fontWeight:600}}>⚠ Complaint — 4-day SLA<br/><span style={{fontWeight:400}}>Opened: {fmt(bk.complaint?.createdAt)}</span></div>}
          </Card>

          {onSendComm&&(
            <Card>
              <SH title="Quick Send"/>
              <p style={{fontSize:"13px",color:"#666",marginBottom:"10px"}}>Send current status to customer:</p>
              <div style={{background:"#F7FAFF",borderRadius:"8px",padding:"8px 10px",marginBottom:"12px",fontSize:"12px",display:"flex",justifyContent:"space-between",alignItems:"center"}}><span>Stage:</span><Bdg stage={bk.stage}/></div>
              <QuickSend bk={bk} onSendComm={onSendComm}/>
            </Card>
          )}

          {photos.length>0&&(
            <Card style={{marginTop:"14px"}}>
              <SH title={`Photos (${photos.length})`}/>
              <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:"6px"}}>
                {photos.map((p,i)=>(<div key={i} style={{borderRadius:"8px",overflow:"hidden",aspectRatio:"1",background:"#E8EFF8",cursor:"pointer"}} onClick={()=>{setLb(i);setTab("photos");}}><img src={p.src} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/></div>))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Comms Panel ──────────────────────────────────────────────────────────────
function CommsPanel({bk,commsLog,onSendComm,role}){
  const [ch,setCh]=useState("sms");
  const [custom,setCustom]=useState(false);
  const [msg,setMsg]=useState("");
  const [subj,setSubj]=useState("");

  const smsPreview=fillT(SMS_TPL[bk.stage]||"",bk);
  const emailT=EMAIL_TPL[bk.stage]||{sub:"",body:""};
  const preview=ch==="email"?(custom?msg:fillT(emailT.body,bk)):(custom?msg:smsPreview);
  const previewSubj=ch==="email"?(custom?subj:fillT(emailT.sub,bk)):undefined;

  function send(){
    if(!onSendComm) return;
    onSendComm(bk.id,ch,bk.stage,custom?msg:null,custom&&ch==="email"?subj:null);
    setCustom(false); setMsg(""); setSubj("");
  }

  return (
    <Card>
      <SH title="Send Status Communication"/>
      {!onSendComm&&<p style={{color:"#aaa",fontSize:"13px",fontStyle:"italic"}}>No permission to send.</p>}
      {onSendComm&&(
        <>
          <div style={{display:"flex",gap:"8px",marginBottom:"14px"}}>
            <button onClick={()=>setCh("sms")}  className={`tbtn ${ch==="sms"?"on":"off"}`}>💬 SMS</button>
            <button onClick={()=>setCh("email")} className={`tbtn ${ch==="email"?"on":"off"}`}>✉️ Email</button>
          </div>
          <div style={{marginBottom:"12px"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"8px"}}>
              <label style={LS}>Message</label>
              <button onClick={()=>{setCustom(p=>!p);setMsg(preview);if(ch==="email")setSubj(previewSubj||"");}} style={{background:"none",border:"1px solid #D0DBF0",borderRadius:"7px",padding:"3px 10px",cursor:"pointer",fontSize:"11px",color:"#1565C0",fontWeight:600}}>{custom?"Use Template":"Customise"}</button>
            </div>
            {ch==="email"&&(
              <div style={{marginBottom:"8px"}}>
                <label style={LS}>Subject</label>
                {custom?<input value={subj} onChange={e=>setSubj(e.target.value)} style={{width:"100%",padding:"8px 12px",borderRadius:"9px",border:"1.5px solid #D0DBF0",fontSize:"13px"}}/>:<div style={{padding:"8px 12px",background:"#F7FAFF",borderRadius:"9px",fontSize:"13px",border:"1px solid #E0E8F5"}}>{previewSubj}</div>}
              </div>
            )}
            {custom?<textarea value={msg} onChange={e=>setMsg(e.target.value)} rows={5} style={{width:"100%",padding:"9px 12px",borderRadius:"9px",border:"1.5px solid #D0DBF0",fontSize:"13px",resize:"vertical"}}/>:<div style={{padding:"10px 12px",background:"#F7FAFF",borderRadius:"9px",fontSize:"13px",color:"#333",lineHeight:1.7,border:"1px solid #E0E8F5",whiteSpace:"pre-wrap",maxHeight:"150px",overflow:"auto"}}>{preview}</div>}
          </div>
          <div style={{background:"#F7FAFF",borderRadius:"9px",padding:"8px 12px",marginBottom:"12px",fontSize:"12px",color:"#555"}}><strong>To:</strong> {bk.name} · {ch==="email"?(bk.email||"(no email)"):(bk.phone||"(no phone)")}</div>
          <button onClick={send} disabled={(ch==="email"&&!bk.email)||(ch==="sms"&&!bk.phone)} style={{width:"100%",background:"#1565C0",color:"#fff",border:"none",padding:"11px",borderRadius:"10px",fontWeight:700,cursor:"pointer",fontSize:"14px",opacity:((ch==="email"&&!bk.email)||(ch==="sms"&&!bk.phone))?".5":"1"}}>
            Send {ch==="email"?"Email":"SMS"} to {bk.name}
          </button>
          {ch==="email"&&!bk.email&&<p style={{fontSize:"12px",color:"#C62828",marginTop:"5px"}}>⚠ No email on file.</p>}
          {ch==="sms"&&!bk.phone&&<p style={{fontSize:"12px",color:"#C62828",marginTop:"5px"}}>⚠ No phone on file.</p>}
        </>
      )}
      {commsLog.length>0&&(
        <div style={{marginTop:"18px"}}>
          <SH title={`Sent (${commsLog.length})`}/>
          {commsLog.map(c=>(
            <div key={c.id} style={{padding:"9px 0",borderBottom:"1px solid #F0F4FA"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"3px"}}>
                <div style={{display:"flex",gap:"5px"}}>
                  <span style={{fontSize:"11px",fontWeight:700,color:c.channel==="email"?"#1565C0":"#00838F",background:c.channel==="email"?"#E3F2FD":"#E0F7FA",padding:"2px 7px",borderRadius:"10px"}}>{c.channel==="email"?"✉️ Email":"💬 SMS"}</span>
                  <Bdg stage={c.stage}/>
                </div>
                <span style={{fontSize:"11px",color:"#999"}}>{fmtS(c.ts)}</span>
              </div>
              {c.subject&&<div style={{fontSize:"12px",fontWeight:600,color:"#444",marginTop:"3px"}}>{c.subject}</div>}
              <div style={{fontSize:"12px",color:"#666",marginTop:"3px",whiteSpace:"pre-wrap",maxHeight:"50px",overflow:"hidden"}}>{c.content}</div>
              <div style={{fontSize:"11px",color:"#aaa",marginTop:"3px"}}>By {c.sentByName}</div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function QuickSend({bk,onSendComm}){
  const [sent,setSent]=useState({});
  function send(ch){onSendComm(bk.id,ch,bk.stage,null,null);setSent(p=>({...p,[ch]:true}));setTimeout(()=>setSent(p=>({...p,[ch]:false})),3000);}
  return (
    <div style={{display:"flex",flexDirection:"column",gap:"8px"}}>
      <button onClick={()=>send("sms")}   disabled={!bk.phone} style={{background:sent.sms?"#2E7D32":"#00838F",color:"#fff",border:"none",padding:"9px",borderRadius:"9px",cursor:!bk.phone?"not-allowed":"pointer",fontWeight:700,fontSize:"13px",opacity:!bk.phone?.5:1}}>{sent.sms?"✓ SMS Sent!":"💬 Send SMS"}</button>
      <button onClick={()=>send("email")} disabled={!bk.email} style={{background:sent.email?"#2E7D32":"#1565C0",color:"#fff",border:"none",padding:"9px",borderRadius:"9px",cursor:!bk.email?"not-allowed":"pointer",fontWeight:700,fontSize:"13px",opacity:!bk.email?.5:1}}>{sent.email?"✓ Email Sent!":"✉️ Send Email"}</button>
      {!bk.phone&&<p style={{fontSize:"11px",color:"#999"}}>No phone on file.</p>}
      {!bk.email&&<p style={{fontSize:"11px",color:"#999"}}>No email on file.</p>}
    </div>
  );
}

// ─── CRM Module ───────────────────────────────────────────────────────────────
function ViewCRM({customers,bks,comms,notes,onSendComm,onAddNote,go,role}){
  const [crmTab,setCrmTab]=useState("customers");
  const [selC,setSelC]=useState(null);
  const [srch,setSrch]=useState("");
  const [noteText,setNoteText]=useState("");
  const [bStage,setBStage]=useState("stored");
  const [bCh,setBCh]=useState("sms");
  const [bSent,setBSent]=useState(false);

  const fCust=customers.filter(c=>{const q=srch.toLowerCase();return !q||c.name.toLowerCase().includes(q)||c.email?.toLowerCase().includes(q)||c.phone?.toLowerCase().includes(q)||c.vehicles.some(v=>v.toLowerCase().includes(q));});

  if(selC){
    const cComms=comms.filter(c=>c.custId===selC.id);
    const cNotes=notes[selC.id]||[];
    return (
      <div className="fu">
        <div style={{display:"flex",alignItems:"center",gap:"10px",marginBottom:"1.5rem"}}>
          <button onClick={()=>setSelC(null)} style={{background:"#E3F2FD",color:"#1565C0",border:"none",padding:"7px 13px",borderRadius:"8px",cursor:"pointer",fontWeight:700,fontSize:"13px"}}>← Customers</button>
          <div style={{width:"42px",height:"42px",borderRadius:"50%",background:"#E3F2FD",display:"flex",alignItems:"center",justifyContent:"center",fontSize:"17px",fontWeight:700,color:"#1565C0",flexShrink:0}}>{selC.name.charAt(0)}</div>
          <div><h1 style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:"20px",fontWeight:700,color:"#0D3B87"}}>{selC.name}</h1><div style={{fontSize:"13px",color:"#888"}}>{selC.email||selC.phone}</div></div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:"12px",marginBottom:"18px"}}>
          {[{l:"Bookings",v:selC.bks.length,c:"#1565C0",bg:"#E3F2FD"},{l:"Messages",v:cComms.length,c:"#00838F",bg:"#E0F7FA"},{l:"Notes",v:cNotes.length,c:"#7B1FA2",bg:"#F3E5F5"}].map(s=>(
            <div key={s.l} style={{background:s.bg,borderRadius:"12px",padding:"1rem 1.25rem",border:"1px solid "+s.c+"22"}}><div style={{fontSize:"11px",color:s.c,fontWeight:700,textTransform:"uppercase",letterSpacing:".5px"}}>{s.l}</div><div style={{fontSize:"28px",fontWeight:700,color:s.c,marginTop:"4px"}}>{s.v}</div></div>
          ))}
        </div>
        <div className="form-grid-2" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"18px"}}>
          <div>
            <Card style={{marginBottom:"14px"}}>
              <SH title="Customer Details"/>
              <IR l="Name" v={selC.name}/><IR l="Phone" v={selC.phone||"—"}/><IR l="Email" v={selC.email||"—"}/><IR l="First Booking" v={fmt(selC.firstBk)}/><IR l="Last Booking" v={fmt(selC.lastBk)}/>
              <div style={{marginTop:"10px"}}><label style={LS}>Vehicles</label><div style={{display:"flex",flexWrap:"wrap",gap:"6px"}}>{selC.vehicles.map(v=><span key={v} style={{fontFamily:"monospace",fontWeight:700,fontSize:"13px",background:"#F7FAFF",padding:"4px 10px",borderRadius:"7px",border:"1px solid #E0E8F5"}}>{v}</span>)}</div></div>
            </Card>
            <Card>
              <SH title="Customer Notes"/>
              {onAddNote&&(
                <div style={{marginBottom:"14px"}}>
                  <textarea value={noteText} onChange={e=>setNoteText(e.target.value)} placeholder="Add a note…" rows={3} style={{width:"100%",padding:"9px 12px",borderRadius:"9px",border:"1.5px solid #D0DBF0",fontSize:"13px",resize:"vertical",marginBottom:"8px"}}/>
                  <button onClick={()=>{if(noteText.trim()){onAddNote(selC.id,noteText);setNoteText("");}}} disabled={!noteText.trim()} style={{background:"#7B1FA2",color:"#fff",border:"none",padding:"8px 16px",borderRadius:"8px",cursor:"pointer",fontWeight:700,fontSize:"13px",opacity:noteText.trim()?1:.5}}>+ Add Note</button>
                </div>
              )}
              {cNotes.length===0?<p style={{color:"#bbb",fontSize:"13px",fontStyle:"italic"}}>No notes yet.</p>:cNotes.map(n=>(<div key={n.id} style={{padding:"9px 0",borderBottom:"1px solid #F0F4FA"}}><div style={{fontSize:"13px",color:"#333",lineHeight:1.6}}>{n.note}</div><div style={{fontSize:"11px",color:"#aaa",marginTop:"3px"}}>By {n.by} · {fmt(n.ts)}</div></div>))}
            </Card>
          </div>
          <div>
            {onSendComm&&(
              <Card style={{marginBottom:"14px"}}>
                <SH title="Send Communication"/>
                {selC.bks.filter(b=>["booked","arrived","stored","returned"].includes(b.stage)).length===0?
                  <p style={{fontSize:"13px",color:"#aaa",fontStyle:"italic"}}>No active bookings.</p>:
                  selC.bks.filter(b=>["booked","arrived","stored","returned"].includes(b.stage)).map(b=>(
                    <div key={b.id} style={{border:"1px solid #E0E8F5",borderRadius:"10px",padding:"11px",marginBottom:"8px",background:"#F7FAFF"}}>
                      <div style={{display:"flex",justifyContent:"space-between",marginBottom:"8px"}}><span style={{fontWeight:700,fontSize:"13px",color:"#1565C0"}}>{b.id} · {b.plate}</span><Bdg stage={b.stage}/></div>
                      <div style={{display:"flex",gap:"6px"}}>
                        <button onClick={()=>onSendComm(b.id,"sms",b.stage,null,null)} disabled={!selC.phone} style={{flex:1,background:"#00838F",color:"#fff",border:"none",padding:"7px",borderRadius:"7px",cursor:!selC.phone?"not-allowed":"pointer",fontWeight:700,fontSize:"12px",opacity:!selC.phone?.5:1}}>💬 SMS</button>
                        <button onClick={()=>onSendComm(b.id,"email",b.stage,null,null)} disabled={!selC.email} style={{flex:1,background:"#1565C0",color:"#fff",border:"none",padding:"7px",borderRadius:"7px",cursor:!selC.email?"not-allowed":"pointer",fontWeight:700,fontSize:"12px",opacity:!selC.email?.5:1}}>✉️ Email</button>
                      </div>
                    </div>
                  ))
                }
              </Card>
            )}
            <Card>
              <SH title="Booking History"/>
              {selC.bks.map(b=>(<div key={b.id} onClick={()=>go("detail",b.id)} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"9px 0",borderBottom:"1px solid #F0F4FA",cursor:"pointer"}}><div><div style={{fontWeight:600,fontSize:"13px",color:"#1565C0"}}>{b.id}</div><div style={{fontSize:"11px",color:"#888"}}>{b.plate} · {b.travelFrom} → {b.travelTo}</div></div><Bdg stage={b.stage}/></div>))}
            </Card>
            {cComms.length>0&&(
              <Card style={{marginTop:"14px"}}>
                <SH title={`Communications (${cComms.length})`}/>
                {cComms.slice(0,6).map(c=>(<div key={c.id} style={{padding:"7px 0",borderBottom:"1px solid #F0F4FA"}}><div style={{display:"flex",justifyContent:"space-between"}}><span style={{fontSize:"11px",fontWeight:700,color:c.channel==="email"?"#1565C0":"#00838F",background:c.channel==="email"?"#E3F2FD":"#E0F7FA",padding:"2px 7px",borderRadius:"10px"}}>{c.channel==="email"?"✉️":"💬"}</span><span style={{fontSize:"11px",color:"#aaa"}}>{fmtS(c.ts)}</span></div><div style={{fontSize:"12px",color:"#666",marginTop:"3px",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{c.subject||c.content}</div></div>))}
              </Card>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fu">
      <h1 style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:"24px",fontWeight:700,color:"#0D3B87",marginBottom:".25rem"}}>CRM — Customer Relationship Management</h1>
      <p style={{fontSize:"13px",color:"#888",marginBottom:"1.5rem"}}>{customers.length} customers · {comms.length} communications sent</p>
      <div style={{display:"flex",gap:"8px",marginBottom:"1.5rem",borderBottom:"1px solid #E0E8F5",paddingBottom:"10px"}}>
        {[["customers","👥 Customers"],["commsAll","📨 All Communications"],["broadcast","📢 Broadcast"]].map(([t,l])=>(<button key={t} onClick={()=>setCrmTab(t)} className={`tbtn ${crmTab===t?"on":"off"}`}>{l}</button>))}
      </div>

      {crmTab==="customers"&&(
        <div>
          <input value={srch} onChange={e=>setSrch(e.target.value)} placeholder="Search by name, email, phone or plate…" style={{width:"100%",padding:"10px 14px",borderRadius:"10px",border:"1.5px solid #D0DBF0",fontSize:"14px",background:"#fff",marginBottom:"1rem"}}/>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(280px,1fr))",gap:"14px"}}>
            {fCust.map(c=>{
              const cComms=comms.filter(x=>x.custId===c.id);
              const cNotes=notes[c.id]||[];
              const active=c.bks.find(b=>["booked","arrived","stored","returned"].includes(b.stage));
              return (
                <div key={c.id} onClick={()=>setSelC(c)} style={{background:"#fff",borderRadius:"14px",padding:"1.25rem",border:"1px solid #E0E8F5",cursor:"pointer",transition:"all .15s"}}
                  onMouseEnter={e=>{e.currentTarget.style.transform="translateY(-2px)";e.currentTarget.style.boxShadow="0 6px 24px rgba(21,101,192,.12)";}}
                  onMouseLeave={e=>{e.currentTarget.style.transform="none";e.currentTarget.style.boxShadow="none";}}>
                  <div style={{display:"flex",alignItems:"center",gap:"11px",marginBottom:"11px"}}>
                    <div style={{width:"40px",height:"40px",borderRadius:"50%",background:"#E3F2FD",display:"flex",alignItems:"center",justifyContent:"center",fontSize:"15px",fontWeight:700,color:"#1565C0",flexShrink:0}}>{c.name.charAt(0)}</div>
                    <div><div style={{fontWeight:700,fontSize:"14px"}}>{c.name}</div><div style={{fontSize:"12px",color:"#888"}}>{c.email||c.phone}</div></div>
                  </div>
                  <div style={{display:"flex",gap:"5px",flexWrap:"wrap",marginBottom:"9px"}}>{c.vehicles.map(v=><span key={v} style={{fontFamily:"monospace",fontWeight:700,fontSize:"11px",background:"#F7FAFF",padding:"3px 8px",borderRadius:"6px",border:"1px solid #E0E8F5"}}>{v}</span>)}</div>
                  <div style={{display:"flex",justifyContent:"space-between",fontSize:"12px",color:"#888"}}>
                    <span>📋 {c.bks.length}</span><span>💬 {cComms.length}</span><span>📝 {cNotes.length}</span>
                  </div>
                  {active&&<div style={{marginTop:"8px",background:"#E3F2FD",borderRadius:"8px",padding:"5px 10px",fontSize:"12px",color:"#1565C0",fontWeight:500}}>Active: {active.id} · <strong>{STATUS_LABELS[active.stage]}</strong></div>}
                </div>
              );
            })}
            {fCust.length===0&&<div style={{gridColumn:"1/-1",padding:"2rem",textAlign:"center",color:"#aaa"}}>No customers found.</div>}
          </div>
        </div>
      )}

      {crmTab==="commsAll"&&(
        <Card style={{padding:0,overflow:"hidden"}}>
          <table className="rtable" style={{width:"100%",borderCollapse:"collapse"}}>
            <thead><tr style={{background:"#F7FAFF"}}>{["Time","Customer","Channel","Booking","Stage","Message","Sent By","Status"].map(h=><th key={h} style={{padding:"11px 13px",textAlign:"left",fontSize:"11px",fontWeight:700,color:"#4A6FA5",textTransform:"uppercase",letterSpacing:".5px"}}>{h}</th>)}</tr></thead>
            <tbody>
              {comms.length===0&&<tr><td colSpan={8} style={{padding:"2rem",textAlign:"center",color:"#aaa"}}>No communications sent yet.</td></tr>}
              {comms.map(c=>(<tr key={c.id} style={{borderTop:"1px solid #F0F4FA"}}>
                <td style={{padding:"10px 13px",fontSize:"12px",color:"#666",whiteSpace:"nowrap"}}>{fmtS(c.ts)}</td>
                <td style={{padding:"10px 13px",fontWeight:600,fontSize:"13px"}}>{c.custName}</td>
                <td style={{padding:"10px 13px"}}><span style={{fontSize:"11px",fontWeight:700,color:c.channel==="email"?"#1565C0":"#00838F",background:c.channel==="email"?"#E3F2FD":"#E0F7FA",padding:"3px 8px",borderRadius:"10px"}}>{c.channel==="email"?"✉️ Email":"💬 SMS"}</span></td>
                <td style={{padding:"10px 13px",fontWeight:700,fontSize:"12px",color:"#1565C0"}}>{c.bookingId}</td>
                <td style={{padding:"10px 13px"}}><Bdg stage={c.stage}/></td>
                <td style={{padding:"10px 13px",fontSize:"12px",color:"#555",maxWidth:"200px",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{c.subject||c.content}</td>
                <td style={{padding:"10px 13px",fontSize:"12px",color:"#666"}}>{c.sentByName}</td>
                <td style={{padding:"10px 13px"}}><span style={{fontSize:"11px",fontWeight:700,color:"#2E7D32",background:"#E8F5E9",padding:"3px 8px",borderRadius:"10px"}}>✓ {c.status}</span></td>
              </tr>))}
            </tbody>
          </table>
        </Card>
      )}

      {crmTab==="broadcast"&&(
        <div style={{maxWidth:"580px"}}>
          {!onSendComm&&<p style={{color:"#aaa"}}>No permission to send communications.</p>}
          {onSendComm&&(
            <Card>
              <SH title="Bulk Status Broadcast"/>
              <p style={{fontSize:"13px",color:"#555",marginBottom:"1.5rem",lineHeight:1.7}}>Send a status update to all customers at a specific booking stage using the standard template.</p>
              <div style={{marginBottom:"16px"}}>
                <label style={LS}>Target Stage</label>
                <select value={bStage} onChange={e=>setBStage(e.target.value)} style={{width:"100%",padding:"10px 14px",borderRadius:"10px",border:"1.5px solid #D0DBF0",fontSize:"14px"}}>
                  {Object.entries(STATUS_LABELS).filter(([k])=>k!=="closed"&&k!=="complaint").map(([k,v])=><option key={k} value={k}>{v}</option>)}
                </select>
                <div style={{marginTop:"7px",fontSize:"13px",color:"#888"}}>{bks.filter(b=>b.stage===bStage).length} booking(s) will receive this</div>
              </div>
              <div style={{marginBottom:"16px"}}>
                <label style={LS}>Channel</label>
                <div style={{display:"flex",gap:"8px"}}>
                  <button onClick={()=>setBCh("sms")}  className={`tbtn ${bCh==="sms"?"on":"off"}`}>💬 SMS</button>
                  <button onClick={()=>setBCh("email")} className={`tbtn ${bCh==="email"?"on":"off"}`}>✉️ Email</button>
                </div>
              </div>
              <div style={{marginBottom:"16px"}}>
                <label style={LS}>Template Preview</label>
                <div style={{background:"#F7FAFF",borderRadius:"10px",padding:"12px 14px",fontSize:"13px",color:"#333",lineHeight:1.7,border:"1px solid #E0E8F5",whiteSpace:"pre-wrap"}}>
                  {bCh==="email"?`Subject: ${EMAIL_TPL[bStage]?.sub||""}\n\n${EMAIL_TPL[bStage]?.body||""}`:SMS_TPL[bStage]||""}
                </div>
                <p style={{fontSize:"11px",color:"#888",marginTop:"5px"}}>Variables like {"{name}"}, {"{id}"}, {"{plate}"} will be auto-filled per customer.</p>
              </div>
              {bSent?(
                <div style={{background:"#E8F5E9",border:"1px solid #A5D6A7",borderRadius:"10px",padding:"14px",textAlign:"center",fontSize:"14px",color:"#2E7D32",fontWeight:700}}>✅ Broadcast sent to {bks.filter(b=>b.stage===bStage).length} customer(s)!</div>
              ):(
                <button onClick={()=>{bks.filter(b=>b.stage===bStage).forEach(b=>onSendComm(b.id,bCh,bStage,null,null));setBSent(true);setTimeout(()=>setBSent(false),4000);}} disabled={bks.filter(b=>b.stage===bStage).length===0} style={{width:"100%",background:"#1565C0",color:"#fff",border:"none",padding:"13px",borderRadius:"10px",fontWeight:700,cursor:"pointer",fontSize:"14px",opacity:bks.filter(b=>b.stage===bStage).length===0?.5:1}}>
                  Send {bCh==="email"?"Email":"SMS"} to All {STATUS_LABELS[bStage]} Customers
                </button>
              )}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Audit Log ────────────────────────────────────────────────────────────────
function ViewAudit({log,users}){
  const [cat,setCat]=useState("all");
  const [uid,setUid]=useState("all");
  const [srch,setSrch]=useState("");
  const [pg,setPg]=useState(0); const PP=20;
  const CATS=["all","auth","booking","stage","complaint","photos","crm"];
  const fl=log.filter(l=>{
    if(cat!=="all"&&l.category!==cat) return false;
    if(uid!=="all"&&l.userId!==uid) return false;
    const q=srch.toLowerCase();
    return !q||l.detail.toLowerCase().includes(q)||l.target.toLowerCase().includes(q)||l.userName.toLowerCase().includes(q);
  });
  const paged=fl.slice(pg*PP,(pg+1)*PP);
  const pages=Math.ceil(fl.length/PP);
  return (
    <div className="fu">
      <h1 style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:"24px",fontWeight:700,color:"#0D3B87",marginBottom:".5rem"}}>Audit Log</h1>
      <p style={{fontSize:"13px",color:"#888",marginBottom:"1.5rem"}}>{log.length} total events</p>
      <div style={{display:"flex",gap:"10px",marginBottom:"1.25rem",flexWrap:"wrap"}}>
        <input value={srch} onChange={e=>{setSrch(e.target.value);setPg(0);}} placeholder="Search events…" style={{flex:1,minWidth:"160px",padding:"9px 14px",borderRadius:"9px",border:"1.5px solid #D0DBF0",fontSize:"13px",background:"#fff"}}/>
        <select value={cat} onChange={e=>{setCat(e.target.value);setPg(0);}} style={{padding:"9px 12px",borderRadius:"9px",border:"1.5px solid #D0DBF0",fontSize:"13px",background:"#fff"}}>
          {CATS.map(c=><option key={c} value={c}>{c==="all"?"All Categories":c.charAt(0).toUpperCase()+c.slice(1)}</option>)}
        </select>
        <select value={uid} onChange={e=>{setUid(e.target.value);setPg(0);}} style={{padding:"9px 12px",borderRadius:"9px",border:"1.5px solid #D0DBF0",fontSize:"13px",background:"#fff"}}>
          <option value="all">All Users</option>
          {users.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </div>
      <Card style={{padding:0,overflow:"hidden"}}>
        <table className="rtable" style={{width:"100%",borderCollapse:"collapse"}}>
          <thead><tr style={{background:"#F7FAFF"}}>{["Time","User","Role","Action","Target","Detail"].map(h=><th key={h} style={{padding:"11px 14px",textAlign:"left",fontSize:"11px",fontWeight:700,color:"#4A6FA5",textTransform:"uppercase",letterSpacing:".5px"}}>{h}</th>)}</tr></thead>
          <tbody>
            {paged.map(e=>(<tr key={e.id} style={{borderTop:"1px solid #F0F4FA"}}>
              <td style={{padding:"10px 14px",fontSize:"12px",color:"#666",whiteSpace:"nowrap"}}>{fmtS(e.ts)}</td>
              <td style={{padding:"10px 14px",fontWeight:600,fontSize:"13px"}}>{e.userName}</td>
              <td style={{padding:"10px 14px"}}><span style={{fontSize:"11px",fontWeight:700,color:ROLE_COLORS[e.role],background:ROLE_COLORS[e.role]+"18",padding:"3px 9px",borderRadius:"20px"}}>{ROLE_LABELS[e.role]}</span></td>
              <td style={{padding:"10px 14px"}}><span style={{fontSize:"11px",fontWeight:700,color:ACT_COLOR[e.action]||"#555",background:(ACT_COLOR[e.action]||"#555")+"12",padding:"2px 8px",borderRadius:"6px"}}>{ACT_ICON[e.action]||"•"} {e.action}</span></td>
              <td style={{padding:"10px 14px",fontFamily:"monospace",fontSize:"12px",color:"#1565C0"}}>{e.target}</td>
              <td style={{padding:"10px 14px",fontSize:"12px",color:"#444",maxWidth:"260px"}}>{e.detail}</td>
            </tr>))}
            {paged.length===0&&<tr><td colSpan={6} style={{padding:"2rem",textAlign:"center",color:"#aaa"}}>No events found.</td></tr>}
          </tbody>
        </table>
      </Card>
      {pages>1&&<div style={{display:"flex",justifyContent:"center",gap:"6px",marginTop:"1rem",flexWrap:"wrap"}}>
        {[["«",0],["‹",Math.max(0,pg-1)]].map(([l,t])=><button key={l} onClick={()=>setPg(t)} disabled={pg===0} style={{background:"#fff",border:"1px solid #D0DBF0",padding:"6px 12px",borderRadius:"7px",cursor:pg===0?"not-allowed":"pointer",fontSize:"12px",color:pg===0?"#ccc":"#333"}}>{l}</button>)}
        <span style={{padding:"6px 14px",fontSize:"12px",color:"#666"}}>Page {pg+1} of {pages} ({fl.length} events)</span>
        {[["›",Math.min(pages-1,pg+1)],["»",pages-1]].map(([l,t])=><button key={l} onClick={()=>setPg(t)} disabled={pg===pages-1} style={{background:"#fff",border:"1px solid #D0DBF0",padding:"6px 12px",borderRadius:"7px",cursor:pg===pages-1?"not-allowed":"pointer",fontSize:"12px",color:pg===pages-1?"#ccc":"#333"}}>{l}</button>)}
      </div>}
    </div>
  );
}

// ─── User Management ──────────────────────────────────────────────────────────
function ViewUsers({users,setUsers,addAudit,me,toast3}){
  const [showF,setShowF]=useState(false);
  const [edit,setEdit]=useState(null);
  const [form,setForm]=useState({name:"",username:"",email:"",password:"",role:"staff"});
  const [errs,setErrs]=useState({});
  function openNew(){setForm({name:"",username:"",email:"",password:"",role:"staff"});setEdit(null);setErrs({});setShowF(true);}
  function openEdit(u){setForm({name:u.name,username:u.username,email:u.email,password:u.password,role:u.role});setEdit(u);setErrs({});setShowF(true);}
  function validate(){const e={};if(!form.name.trim())e.name="Required";if(!form.username.trim())e.username="Required";if(!form.password||form.password.length<6)e.password="Min 6 chars";if(!form.email||!form.email.includes("@"))e.email="Valid email required";if(!edit&&users.find(u=>u.username===form.username))e.username="Username taken";setErrs(e);return Object.keys(e).length===0;}
  function save(){if(!validate())return;if(edit){setUsers(prev=>prev.map(u=>u.id===edit.id?{...u,...form}:u));addAudit("USER_UPDATED",edit.id,`Updated: ${form.name} as ${form.role}`,"users");toast3("User updated.");}else{const id=gid("U");setUsers(prev=>[...prev,{id,active:true,...form}]);addAudit("USER_CREATED",id,`Created: ${form.name} (${form.username}) as ${form.role}`,"users");toast3("User created.");}setShowF(false);}
  function toggle(u){if(u.id===me.id){toast3("Cannot deactivate yourself.","warn");return;}const active=!u.active;setUsers(prev=>prev.map(x=>x.id===u.id?{...x,active}:x));addAudit(active?"USER_UPDATED":"USER_DEACTIVATED",u.id,`${u.name} ${active?"activated":"deactivated"}`,"users");toast3(active?"Activated.":"Deactivated.","warn");}
  return (
    <div className="fu">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"1.5rem"}}>
        <h1 style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:"24px",fontWeight:700,color:"#0D3B87"}}>User Management</h1>
        <button onClick={openNew} style={{background:"#1565C0",color:"#fff",border:"none",padding:"10px 20px",borderRadius:"10px",fontWeight:700,cursor:"pointer",fontSize:"14px"}}>+ New User</button>
      </div>
      <Card style={{marginBottom:"16px"}}>
        <SH title="Role Permissions"/>
        <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"10px"}}>
          {[{r:"admin",p:["Full access","Delete bookings","User management","Full audit + CRM"]},{r:"manager",p:["Create bookings","Advance stages","CRM & comms","View audit"]},{r:"staff",p:["Advance stages","Upload photos","Send comms","No deletion"]},{r:"viewer",p:["View bookings","View bay map","Read-only","No actions"]}].map(({r,p})=>(
            <div key={r} style={{background:ROLE_COLORS[r]+"0D",borderRadius:"12px",padding:"12px",border:"1px solid "+ROLE_COLORS[r]+"22"}}>
              <div style={{fontWeight:700,fontSize:"13px",color:ROLE_COLORS[r],marginBottom:"7px"}}>{ROLE_LABELS[r]}</div>
              {p.map(x=><div key={x} style={{fontSize:"12px",color:"#555",padding:"2px 0"}}>✓ {x}</div>)}
            </div>
          ))}
        </div>
      </Card>
      <Card style={{padding:0,overflow:"hidden"}}>
        <table className="rtable" style={{width:"100%",borderCollapse:"collapse"}}>
          <thead><tr style={{background:"#F7FAFF"}}>{["User","Username","Email","Role","Status","Actions"].map(h=><th key={h} style={{padding:"11px 16px",textAlign:"left",fontSize:"11px",fontWeight:700,color:"#4A6FA5",textTransform:"uppercase",letterSpacing:".5px"}}>{h}</th>)}</tr></thead>
          <tbody>
            {users.map(u=>(<tr key={u.id} style={{borderTop:"1px solid #F0F4FA"}}>
              <td style={{padding:"12px 16px"}}><div style={{display:"flex",alignItems:"center",gap:"10px"}}><div style={{width:"32px",height:"32px",borderRadius:"50%",background:ROLE_COLORS[u.role]+"22",display:"flex",alignItems:"center",justifyContent:"center",fontSize:"12px",fontWeight:700,color:ROLE_COLORS[u.role]}}>{u.name.charAt(0)}</div><div style={{fontWeight:600,fontSize:"13px"}}>{u.name}{u.id===me.id&&<span style={{marginLeft:"6px",fontSize:"10px",color:"#888"}}>(you)</span>}</div></div></td>
              <td style={{padding:"12px 16px",fontFamily:"monospace",fontSize:"13px"}}>{u.username}</td>
              <td style={{padding:"12px 16px",fontSize:"13px",color:"#555"}}>{u.email}</td>
              <td style={{padding:"12px 16px"}}><span style={{fontSize:"12px",fontWeight:700,color:ROLE_COLORS[u.role],background:ROLE_COLORS[u.role]+"18",padding:"4px 12px",borderRadius:"20px"}}>{ROLE_LABELS[u.role]}</span></td>
              <td style={{padding:"12px 16px"}}><span style={{fontSize:"12px",fontWeight:700,color:u.active?"#2E7D32":"#C62828",background:u.active?"#E8F5E9":"#FFEBEE",padding:"4px 10px",borderRadius:"20px"}}>{u.active?"Active":"Inactive"}</span></td>
              <td style={{padding:"12px 16px"}}><div style={{display:"flex",gap:"6px"}}><button onClick={()=>openEdit(u)} style={{background:"#E3F2FD",color:"#1565C0",border:"none",padding:"6px 12px",borderRadius:"7px",cursor:"pointer",fontWeight:700,fontSize:"12px"}}>Edit</button>{u.id!==me.id&&<button onClick={()=>toggle(u)} style={{background:u.active?"#FFEBEE":"#E8F5E9",color:u.active?"#C62828":"#2E7D32",border:"none",padding:"6px 12px",borderRadius:"7px",cursor:"pointer",fontWeight:700,fontSize:"12px"}}>{u.active?"Deactivate":"Activate"}</button>}</div></td>
            </tr>))}
          </tbody>
        </table>
      </Card>
      {showF&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.5)",zIndex:500,display:"flex",alignItems:"center",justifyContent:"center",padding:"2rem"}}>
          <div style={{background:"#fff",borderRadius:"20px",padding:"2rem",width:"100%",maxWidth:"460px",boxShadow:"0 20px 60px rgba(0,0,0,.25)"}}>
            <h3 style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:"18px",fontWeight:700,color:"#0D3B87",marginBottom:"1.5rem"}}>{edit?"Edit User":"New User"}</h3>
            <div className="form-grid-2" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"12px",marginBottom:"1rem"}}>
              <div style={{gridColumn:"1/-1"}}><FIe label="Full Name *" value={form.name} onChange={v=>setForm(p=>({...p,name:v}))} err={errs.name}/></div>
              <FIe label="Username *" value={form.username} onChange={v=>setForm(p=>({...p,username:v}))} err={errs.username}/>
              <FIe label="Password *" type="password" value={form.password} onChange={v=>setForm(p=>({...p,password:v}))} err={errs.password}/>
              <div style={{gridColumn:"1/-1"}}><FIe label="Email *" type="email" value={form.email} onChange={v=>setForm(p=>({...p,email:v}))} err={errs.email}/></div>
              <div style={{gridColumn:"1/-1"}}>
                <label style={LS}>Role</label>
                <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"6px"}}>
                  {ROLES.map(r=><div key={r} onClick={()=>setForm(p=>({...p,role:r}))} style={{padding:"9px 6px",borderRadius:"9px",border:form.role===r?`2px solid ${ROLE_COLORS[r]}`:"1.5px solid #D0DBF0",background:form.role===r?ROLE_COLORS[r]+"12":"#fff",textAlign:"center",cursor:"pointer"}}><div style={{fontSize:"12px",fontWeight:700,color:form.role===r?ROLE_COLORS[r]:"#555"}}>{ROLE_LABELS[r]}</div></div>)}
                </div>
              </div>
            </div>
            <div style={{display:"flex",gap:"10px"}}><button onClick={save} style={{flex:1,background:"#1565C0",color:"#fff",border:"none",padding:"12px",borderRadius:"10px",fontWeight:700,cursor:"pointer",fontSize:"14px"}}>{edit?"Save Changes":"Create User"}</button><button onClick={()=>setShowF(false)} style={{background:"#F0F4FA",color:"#555",border:"none",padding:"12px 20px",borderRadius:"10px",cursor:"pointer",fontWeight:600,fontSize:"14px"}}>Cancel</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Profile ──────────────────────────────────────────────────────────────────
function ViewProfile({me,aud}){
  const myLog=aud.filter(l=>l.userId===me.id).slice(0,10);
  return (
    <div className="fu" style={{maxWidth:"580px"}}>
      <h1 style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:"24px",fontWeight:700,color:"#0D3B87",marginBottom:"1.5rem"}}>My Profile</h1>
      <Card style={{marginBottom:"14px"}}>
        <div style={{display:"flex",alignItems:"center",gap:"16px",marginBottom:"1.25rem"}}>
          <div style={{width:"52px",height:"52px",borderRadius:"50%",background:ROLE_COLORS[me.role]+"22",display:"flex",alignItems:"center",justifyContent:"center",fontSize:"20px",fontWeight:700,color:ROLE_COLORS[me.role]}}>{me.name.charAt(0)}</div>
          <div><div style={{fontFamily:"'Space Grotesk',sans-serif",fontWeight:700,fontSize:"18px"}}>{me.name}</div><div style={{fontSize:"13px",color:"#888",marginTop:"2px"}}>{me.email}</div><span style={{fontSize:"12px",fontWeight:700,color:ROLE_COLORS[me.role],background:ROLE_COLORS[me.role]+"18",padding:"3px 10px",borderRadius:"20px",marginTop:"6px",display:"inline-block"}}>{ROLE_LABELS[me.role]}</span></div>
        </div>
        <SH title="Account Details"/><IR l="Username" v={me.username} mono/><IR l="User ID" v={me.id} mono/><IR l="Role" v={ROLE_LABELS[me.role]}/><IR l="Status" v={me.active?"Active":"Inactive"}/>
      </Card>
      <Card>
        <SH title="My Recent Activity"/>
        {myLog.length===0?<p style={{color:"#aaa",fontSize:"13px"}}>No activity recorded.</p>:myLog.map(e=>(<div key={e.id} style={{display:"flex",gap:"10px",padding:"8px 0",borderBottom:"1px solid #F0F4FA"}}><span style={{fontSize:"15px",flexShrink:0}}>{ACT_ICON[e.action]||"•"}</span><div><div style={{fontSize:"13px",fontWeight:500}}>{e.detail}</div><div style={{fontSize:"11px",color:"#888",marginTop:"2px"}}>{fmt(e.ts)}</div></div></div>))}
      </Card>
    </div>
  );
}

// ─── Shared UI components ─────────────────────────────────────────────────────
function Card({children,style}){ return <div style={{background:"#fff",borderRadius:"16px",padding:"1.5rem",border:"1px solid #E0E8F5",...style}}>{children}</div>; }
function SH({title}){ return <div style={{fontSize:"11px",fontWeight:700,color:"#4A6FA5",textTransform:"uppercase",letterSpacing:".6px",marginBottom:"10px",borderBottom:"1px solid #E8EFF8",paddingBottom:"6px"}}>{title}</div>; }
function IR({l,v,mono}){ return <div style={{display:"flex",justifyContent:"space-between",padding:"5px 0",borderBottom:"1px solid #F0F4FA",gap:"8px"}}><span style={{fontSize:"12px",color:"#888",flexShrink:0}}>{l}</span><span style={{fontSize:"13px",fontWeight:500,fontFamily:mono?"monospace":"inherit",textAlign:"right"}}>{v}</span></div>; }
function FIe({label,value,onChange,type,err}){ return <div><label style={LS}>{label}</label><input type={type||"text"} value={value} onChange={e=>onChange(e.target.value)} style={{width:"100%",padding:"10px 14px",borderRadius:"10px",border:`1.5px solid ${err?"#EF9A9A":"#D0DBF0"}`,fontSize:"14px",background:err?"#FFF5F5":"#fff"}}/>{err&&<div style={{fontSize:"11px",color:"#C62828",marginTop:"3px"}}>{err}</div>}</div>; }
function AC({title,desc,children}){ return <div style={{background:"#F7FAFF",borderRadius:"12px",padding:"1.25rem",marginBottom:"14px",border:"1px solid #E0E8F5"}}><div style={{fontWeight:700,fontSize:"14px",color:"#0D3B87",marginBottom:"4px"}}>{title}</div><div style={{fontSize:"13px",color:"#666",marginBottom:"14px"}}>{desc}</div>{children}</div>; }
function Abtn({label,color,onClick,disabled}){ return <button onClick={onClick} disabled={disabled} style={{background:disabled?"#B0C4DE":color,color:"#fff",border:"none",padding:"11px 20px",borderRadius:"10px",fontWeight:700,cursor:disabled?"not-allowed":"pointer",fontSize:"14px",width:"100%",marginBottom:"6px"}}>{label}</button>; }
function Bdg({stage,large}){ const p=large?"6px 16px":"3px 10px",fs=large?"13px":"11px"; return <span style={{fontSize:fs,fontWeight:700,color:STATUS_COLORS[stage],background:STATUS_COLORS[stage]+"18",padding:p,borderRadius:"20px",whiteSpace:"nowrap"}}>{STATUS_LABELS[stage]}</span>; }
