/* نظام الاستشارات — مكتب الدكتور عقيل محمد المقطري
   البرنامج كاملاً (يُحمَّل من index.html). التنسيق في styles.css.
   الأقسام بالترتيب — ابحث عن «/* ====… اسم القسم» للانتقال إليه:
     STATE ............................ حالة التطبيق والإعدادات العامة
     UTILS / UI PRIMITIVES ............ أدوات مساعدة، النوافذ والتنبيهات
     SYNC STATUS / المزامنة المباشرة .... الحفظ في Firebase وطابور التعديلات والمزامنة الحية
     NOTIFICATIONS .................... الإشعارات داخل النظام وعلى الجهاز
     NAV / RENDER / AUTH SCREENS ...... التنقل، رسم الصفحات، شاشة الدخول والاسترجاع
     DASHBOARDS / LISTS / KANBAN ...... لوحة التحكم والقوائم ولوحة سير العمل
     ADD / EDIT / SIMILAR / DETAIL .... إضافة الاستشارة وتعديلها، المتشابهات، صفحة التفاصيل
     AUDIT CHECK / REPORTS ............ تدقيق الأرقام والتقارير
     MESSAGES / AUDIT LOG / SETTINGS .. الرسائل، سجل العمليات، الإعدادات والنسخ الاحتياطي
     إدراج الآيات / القوالب / البحث / التقرير الرسمي / زر الموقع الرسمي ... أدوات المستشار
     EVENT DELEGATION ................. ربط الأزرار بإجراءاتها (ACTIONS)
     PWA .............................. التثبيت كتطبيق
*/
/* =====================================================================
   نظام الاستشارات — الإصدار 3
   - يعمل على قاعدة البيانات نفسها وبأسماء المستخدمين وكلمات المرور نفسها — دون أي إعداد
   - كل تعديل يُطبَّق على سجله فقط عبر معاملة ذرّية + صندوق صادر محلي (لا تعارض ولا ضياع مع ضعف الإنترنت)
   - تعقيم كل HTML قبل عرضه أو حفظه (حماية من حقن السكربتات)
   ===================================================================== */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, onSnapshot, runTransaction, getDoc, setDoc, getDocs, deleteDoc, writeBatch, collection, addDoc, query, orderBy, limit } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app-check.js";
import { getMessaging, getToken, deleteToken, isSupported as messagingSupported } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging.js";
import { getAuth, initializeAuth, inMemoryPersistence, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged, updatePassword, EmailAuthProvider, reauthenticateWithCredential, sendPasswordResetEmail, verifyBeforeUpdateEmail } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyDUDzOYvFnChyU3QU81RapJ7wG5VtzG0tU",
  authDomain: "aq-consults.firebaseapp.com",
  databaseURL: "https://aq-consults-default-rtdb.firebaseio.com",
  projectId: "aq-consults",
  storageBucket: "aq-consults.firebasestorage.app",
  messagingSenderId: "1006318779836",
  appId: "1:1006318779836:web:d73eacdb83dea69e1abfb9",
  measurementId: "G-4RCC6TWBNX"
};
const fbApp = initializeApp(firebaseConfig);
// App Check: يثبت أن الطلبات قادمة من موقع النظام نفسه (reCAPTCHA Enterprise، غير مرئي للمستخدم)
const APPCHECK_SITE_KEY = '6LeQDDQuAAAAAP33CfEqRyFD4x1_curIzCU-beVn';
try{ initializeAppCheck(fbApp, { provider: new ReCaptchaEnterpriseProvider(APPCHECK_SITE_KEY), isTokenAutoRefreshEnabled: true }); }
catch(e){ console.warn('App Check unavailable', e); }
let db;
try{ db = initializeFirestore(fbApp, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); }
catch(e){ console.warn('offline persistence unavailable', e); db = getFirestore(fbApp); }

const SLA = { lateH: 36, autoUrgentH: 72, criticalH: 96 };   // متأخرة بعد 36 ساعة، مستعجلة تلقائياً بعد 72، حرجة بعد 96
const CATEGORIES = ['عبادات','معاملات','أسرية وزوجية','تربوية','نفسية واجتماعية','عقيدة','أخرى'];
const SOURCES = ['الموقع الرسمي','البريد الإلكتروني','واتساب','أخرى'];
const STATUS = {
  pending:    { label:'قيد الإجابة', icon:'pen-line' },
  answered:   { label:'بانتظار الاعتماد', icon:'circle-check' },
  to_publish: { label:'للنشر', icon:'globe' },
  published:  { label:'منشورة', icon:'badge-check' },
  declined:   { label:'اعتذار', icon:'ban' }
};
const LEGACY_STATUS = {'تحت الإجابة':'pending','تمت الإجابة':'answered','معتمدة':'to_publish','قيد الطباعة':'published','مؤرشفة':'published','اعتذار':'declined'};
const DEFAULT_SNIPPETS = [
  { title:'دعاء ختامي', text:'نسأل الله تعالى أن يوفقك لما يحب ويرضى، وأن يشرح صدرك وييسر أمرك، وأن يرزقك الطمأنينة والسكينة.' },
  { title:'الحث على الدعاء', text:'وأوصيك بالإلحاح على الله تعالى بالدعاء، فإنه سبحانه قريب مجيب، قال تعالى: ﴿وَقَالَ رَبُّكُمُ ادْعُونِي أَسْتَجِبْ لَكُمْ﴾.' },
  { title:'الإحالة لمختص', text:'وننصحك بمراجعة مختص نفسي موثوق لتقييم حالتك بشكل مباشر، مع الاستمرار في الأخذ بالأسباب الشرعية من ذكر ورقية ودعاء.' },
  { title:'التواصل مجدداً', text:'ونسعد بتواصلك معنا مجدداً، ونسأل الله لك التوفيق والسداد.' }
];

/* ===================== STATE ===================== */
const state = {
  authReady:false, needsBootstrap:false, user:null, loginError:'',
  view:'dashboard', detailId:null, editingId:null,
  profiles:{ admin:{}, consultant:{} }, consultations:[], consultsLoaded:false, users:[], messages:[], audit:[],
  settings:{ logoUrl:'', suggestions:[], unitPrice:50, siteName:'شبكة إسلام ويب' },
  snippets:[], snippetsLoaded:false,
  filters:{ q:'', stage:'', flag:'' }, closedQ:'', closedLimit:50,
  report:{ from:'', to:'', type:'period', month:'' },
  sidebarOpen:false, sidebarCollapsed: lsGet('aq_sidebar')==='1', secure:false, authMissing:false, pubStats:null, pubLoaded:false,
  sync:'synced', unseen:0, pendingRefresh:false, replyTo:null, expandedSim:{}
};
let entryNoticeShown = false;
let prevStatusById = new Map();

/* ===================== UTILS ===================== */
function lsGet(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function lsSet(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
const $ = id => document.getElementById(id);
function esc(s){ return (s==null?'':String(s)).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function ic(name, cls=''){ return `<i data-lucide="${name}" class="${cls}"></i>`; }
function refreshIcons(){ try{ if(window.lucide) window.lucide.createIcons(); }catch(e){} }
function nowIso(){ return new Date().toISOString(); }
function fmtDate(iso){ if(!iso) return '—'; const d=new Date(iso); if(isNaN(d)) return esc(iso); return d.toLocaleDateString('en-GB',{year:'numeric',month:'2-digit',day:'2-digit'}); }
function fmtTime(iso){ if(!iso) return '—'; return new Date(iso).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}); }
function fmtDateTime(iso){ if(!iso) return '—'; return fmtDate(iso)+' — '+fmtTime(iso); }
function hoursSince(iso){ if(!iso) return 0; return (Date.now()-new Date(iso).getTime())/3600000; }
function hoursBetween(a,b){ if(!a||!b) return null; return (new Date(b)-new Date(a))/3600000; }
function todayStr(){ const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function monthKey(iso){ const d=new Date(iso); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); }
const MONTHS=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
function monthLabel(key, short){ if(!key) return ''; const [y,m]=key.split('-'); return MONTHS[parseInt(m,10)-1]+(short?'':' '+y); }
function fmtDur(h){
  h=Math.max(0,h);
  if(h<1) return Math.max(1,Math.round(h*60))+' دقيقة';
  if(h<48) return Math.round(h)+' ساعة';
  const d=h/24; return (Math.round(d*10)/10).toString()+' يوم';
}
function cDate(c){ return c.date || (c.createdAt||'').slice(0,10); }
function num(c){ return c.number || c.id; }
function byDesc(f){ return (a,b)=> new Date(b[f]||b.createdAt||0) - new Date(a[f]||a.createdAt||0); }
function initials(n){ const p=(n||'').replace(/^(د\.|الشيخ)\s*/,'').trim().split(/\s+/); return (p[0]||'؟').charAt(0)+(p[1]?p[1].charAt(0):''); }
function deviceLabel(){
  const u=navigator.userAgent||'';
  const b=/Edg\//.test(u)?'Edge':/OPR\//.test(u)?'Opera':/Chrome\//.test(u)?'Chrome':/Firefox\//.test(u)?'Firefox':/Safari\//.test(u)?'Safari':'متصفح';
  const o=/Windows/.test(u)?'Windows':/Android/.test(u)?'Android':/iPhone|iPad/.test(u)?'iOS':/Mac OS/.test(u)?'macOS':/Linux/.test(u)?'Linux':'';
  return b+(o?' · '+o:'');
}
function isAdmin(){ return state.user && state.user.role==='admin'; }
function isConsultant(){ return state.user && state.user.role==='consultant'; }
function actorName(){ return (state.user && state.user.name) || (isAdmin()?'الإدارة':'المستشار'); }
function userByUid(uid){ return state.users.find(u=>u.uid===uid); }
function consultants(){ return state.users.filter(u=>u.role==='consultant'); }
function activeConsultants(){ return consultants().filter(u=>u.active!==false); }
function assignedName(c){
  if(c.assignedUid){ const u=userByUid(c.assignedUid); if(u) return u.name; }
  if(c.assignedTo && c.assignedTo[0]) return c.assignedTo[0];
  const a=activeConsultants(); return a.length===1 ? a[0].name : 'أي مستشار';
}
/* الاستشارة تظهر للمستشار إن كانت مسندة إليه، أو غير مسندة، أو مسندة لحساب موقوف (حتى لا تضيع أي استشارة) */
function isMine(c){
  if(!isConsultant()) return true;
  if(!c.assignedUid || c.assignedUid===state.user.uid) return true;
  const u=userByUid(c.assignedUid); return !u || u.active===false;
}
function live(){ return state.consultations.filter(c=>!c.deleted && isMine(c)); }
function isClosed(c){ return c.status==='published' || (c.status==='declined' && !!c.closedAt); }

/* ---------- المهلة والوسوم (بدلاً من حالات مستقلة) ---------- */
function ageH(c){ return hoursSince(c.assignedAt||c.createdAt); }
function flags(c){
  if(c.status!=='pending') return {late:false,urgent:false,critical:false,auto:false};
  const h=ageH(c);
  const manual = c.priority==='مستعجل';
  return { late:h>=SLA.lateH, urgent: manual || h>=SLA.autoUrgentH, critical:h>=SLA.criticalH, auto: !manual && h>=SLA.autoUrgentH };
}
function stageKey(c){ if(c.status==='pending') return c.openedAt ? 'pending' : 'new'; return c.status; }
function answeredLabel(){ return isConsultant() ? 'تمت الإجابة' : 'بانتظار الاعتماد'; }
function stageLabel(c){ const k=stageKey(c); if(k==='answered') return answeredLabel(); return k==='new' ? 'جديدة' : (STATUS[k]||{}).label || c.status; }
function stageChip(c){
  const k=stageKey(c);
  const icon = k==='new' ? 'inbox' : (STATUS[k]||{}).icon || 'circle';
  let label = stageLabel(c);
  if(c.status==='declined' && c.closedAt) label='اعتذار — مغلقة';
  return `<span class="chip st-${k==='new'?'new':c.status}">${ic(icon)}${label}</span>`;
}
function flagChips(c){
  const f=flags(c); let h='';
  if(f.critical) h+=`<span class="chip fl-critical">${ic('siren')}حرجة</span>`;
  else if(f.late) h+=`<span class="chip fl-late">${ic('alarm-clock')}متأخرة</span>`;
  if(f.urgent) h+=`<span class="chip fl-urgent">${ic('flame')}مستعجلة${f.auto?' تلقائياً':''}</span>`;
  if(c.returnedForEdit && c.status==='pending') h+=`<span class="chip fl-returned">${ic('undo-2')}مسترجعة للتعديل</span>`;
  return h;
}
function slaInfo(c){
  if(c.status!=='pending') return null;
  const h=ageH(c);
  if(h<SLA.lateH) return {kind:'ok', text:'متبقٍّ '+fmtDur(SLA.lateH-h), long:'متبقٍّ '+fmtDur(SLA.lateH-h)+' قبل التأخر'};
  if(h<SLA.criticalH) return {kind:'warn', text:'متأخرة '+fmtDur(h-SLA.lateH), long:'متأخرة منذ '+fmtDur(h-SLA.lateH)};
  return {kind:'danger', text:'حرجة — '+fmtDur(h-SLA.lateH), long:'حرجة — متأخرة منذ '+fmtDur(h-SLA.lateH)};
}
function slaChip(c){
  const s=slaInfo(c);
  if(!s){
    if(c.answeredAt && c.status!=='declined'){ const hh=hoursBetween(c.assignedAt||c.createdAt, c.answeredAt); return `<span class="sla done">${ic('check')}أُجيبت خلال ${fmtDur(hh)}</span>`; }
    return `<span class="sla done">—</span>`;
  }
  return `<span class="sla ${s.kind}" data-sla="${c.id}">${ic('hourglass')}<span class="sla-t">${s.text}</span></span>`;
}
function edgeClass(c){
  const f=flags(c);
  if(f.critical||f.urgent) return 'edge-danger';
  if(f.late) return 'edge-warn';
  if(c.status==='answered') return 'edge-gold';
  if(c.status==='published') return 'edge-ok';
  return '';
}
function urgencyRank(c){ const f=flags(c); return (f.critical?8:0)+(f.urgent?4:0)+(f.late?2:0)+(c.returnedForEdit?1:0); }
function sortByUrgency(list){ return list.slice().sort((a,b)=> urgencyRank(b)-urgencyRank(a) || new Date(a.assignedAt||a.createdAt)-new Date(b.assignedAt||b.createdAt)); }

/* ---------- تعقيم HTML (بديل مدمج لـ DOMPurify يعمل دون إنترنت) ---------- */
const ALLOWED_TAGS = new Set(['B','STRONG','I','EM','U','BR','P','DIV','SPAN','UL','OL','LI','FONT','H1','H2','H3','H4','BLOCKQUOTE','SUP','SUB','HR']);
const DROP_TAGS = new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','LINK','META','SVG','MATH','TEMPLATE','NOSCRIPT','FORM','INPUT','BUTTON','TEXTAREA','SELECT','IMG','VIDEO','AUDIO','BASE']);
const ALLOWED_STYLE = /^(font-family|font-size|font-weight|font-style|text-decoration|text-decoration-line|text-align|color|background-color|direction|line-height|margin-right|margin-left|padding-right|padding-left)$/i;
/* حدود الإدخال: تحمي مستند الاستشارات (حده 1 ميغابايت في Firestore) من نص واحد ضخم */
const LIM={ asker:120, country:60, subject:250, question:20000, notes:5000, answerBytes:200000 };
const TOO_BIG_MSG='الإجابة أطول من الحد المسموح (نحو 200 ألف حرف بعد التنسيق). اختصرها أو الصقها نصاً بلا تنسيق';
function tooBig(html){ try{ return new Blob([html]).size>LIM.answerBytes; }catch(e){ return false; } }
function fieldProblem(f){
  if(f.askerAge && !/^\d{1,3}$/.test(toLatinDigits(f.askerAge))) return 'العمر يُكتب أرقاماً فقط (مثال: 30)';
  if(f.askerAge && +toLatinDigits(f.askerAge)>120) return 'العمر غير منطقي — تحقق منه';
  if(String(f.question||'').length>LIM.question) return 'نص السؤال أطول من '+LIM.question.toLocaleString('ar')+' حرف';
  if(String(f.subject||'').length>LIM.subject) return 'العنوان أطول من '+LIM.subject+' حرفاً';
  return '';
}
function toLatinDigits(s){ return String(s).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); }
function sanitizeHtml(html){
  const tpl=document.createElement('template'); tpl.innerHTML=String(html||'');
  const walk=(node)=>{
    Array.from(node.childNodes).forEach(ch=>{
      if(ch.nodeType===1){
        if(DROP_TAGS.has(ch.tagName)){ ch.remove(); return; }
        if(!ALLOWED_TAGS.has(ch.tagName)){ walk(ch); ch.replaceWith(...Array.from(ch.childNodes)); return; }
        Array.from(ch.attributes).forEach(a=>{
          const n=a.name.toLowerCase();
          if(n==='style'){
            const safe=a.value.split(';').map(s=>s.trim()).filter(s=>{ const i=s.indexOf(':'); if(i<1) return false; const k=s.slice(0,i).trim(), v=s.slice(i+1); return ALLOWED_STYLE.test(k) && !/url\s*\(|expression|javascript:|@import/i.test(v); }).join('; ');
            if(safe) ch.setAttribute('style', safe); else ch.removeAttribute('style');
          } else if(n==='dir' || n==='align' || (ch.tagName==='FONT' && (n==='face'||n==='size'||n==='color'))){
            if(/javascript:|expression/i.test(a.value)) ch.removeAttribute(a.name);
          } else ch.removeAttribute(a.name);
        });
        walk(ch);
      } else if(ch.nodeType!==3){ ch.remove(); }
    });
  };
  walk(tpl.content);
  return tpl.innerHTML;
}
function htmlToPlainText(html){
  if(!html) return '';
  let out=String(html).replace(/<style[\s\S]*?<\/style>/gi,'').replace(/<br\s*\/?>/gi,'\n').replace(/<\/(div|p|li|tr|h[1-6]|blockquote)>/gi,'\n').replace(/<[^>]+>/g,'');
  const t=document.createElement('textarea'); t.innerHTML=out; out=t.value;
  return out.replace(/ /g,' ').replace(/\n{3,}/g,'\n\n').trim();
}
function wordCount(html){ const t=htmlToPlainText(html); return t ? t.split(/\s+/).filter(Boolean).length : 0; }

/* ===================== UI PRIMITIVES ===================== */
function toast(msg, kind='ok'){
  const root=$('toastRoot'); if(!root) return;
  const icon = kind==='warn'?'triangle-alert':kind==='err'?'circle-x':'circle-check';
  const el=document.createElement('div'); el.className='toast '+kind;
  el.setAttribute('role', kind==='err'?'alert':'status');
  el.innerHTML=ic(icon)+'<span>'+esc(msg)+'</span>'+(kind==='err'?'<button type="button" class="toast-x" aria-label="إغلاق التنبيه">×</button>':'');
  const gone=()=>{ el.style.transition='opacity .3s'; el.style.opacity='0'; setTimeout(()=>el.remove(),320); };
  const x=el.querySelector('.toast-x'); if(x) x.addEventListener('click', gone);
  root.appendChild(el); refreshIcons();
  // رسائل الخطأ تبقى حتى يغلقها المستخدم ليتمكن من قراءتها
  if(kind!=='err') setTimeout(gone, kind==='warn'?6500:3200);
}
let modalResolver=null;
function openModal({icon='info', tone='', title='', text='', body='', wide=false, actions=[], onOpen}){
  return new Promise(resolve=>{
    const back=modalResolver?modalReturn:document.activeElement;
    closeModal(null);
    modalResolver=resolve; modalReturn=back;
    $('modalRoot').innerHTML=`<div class="modal-ov" id="modalOv"><div class="modal ${wide?'wide':''}" role="dialog" aria-modal="true"${title?' aria-labelledby="modalTitle"':''}>
      ${icon?`<div class="modal-ic ${tone}">${ic(icon,'ico-lg')}</div>`:''}
      ${title?`<h3 id="modalTitle">${esc(title)}</h3>`:''}${text?`<p class="sub">${esc(text)}</p>`:''}${body}
      <div class="modal-actions">${actions.map((a,i)=>`<button class="btn ${a.cls||'btn-ghost'}" data-modal-act="${i}">${a.icon?ic(a.icon):''}${esc(a.label)}</button>`).join('')}</div>
    </div></div>`;
    refreshIcons();
    const ov=$('modalOv');
    ov.addEventListener('click', e=>{
      if(e.target===ov){ closeModal(null); return; }
      const b=e.target.closest('[data-modal-act]'); if(!b) return;
      const a=actions[+b.dataset.modalAct];
      const val = a.value ? a.value() : (a.result!==undefined ? a.result : true);
      if(val===undefined) return; // validation failed: keep open
      closeModal(val);
    });
    if(onOpen) onOpen();
    const first=$('modalRoot').querySelector('textarea,input')||$('modalRoot').querySelector('.modal-actions button'); if(first) setTimeout(()=>first.focus(),50);
  });
}
let modalReturn=null;
function closeModal(val){ const r=modalResolver, back=modalReturn; modalResolver=null; modalReturn=null; const had=!!$('modalRoot').innerHTML; $('modalRoot').innerHTML=''; if(r) r(val);
  // إعادة التركيز إلى الزر الذي فتح النافذة
  if(had && back && back.isConnected && typeof back.focus==='function' && !$('modalOv')) setTimeout(()=>{ if(!$('modalOv')) back.focus(); },0); }
document.addEventListener('keydown', e=>{
  if(e.key==='Escape' && modalResolver) closeModal(null);
  // إبقاء التنقل بزر Tab داخل النافذة المفتوحة
  if(e.key==='Tab' && $('modalOv')){
    const f=[...$('modalOv').querySelectorAll('button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])')].filter(x=>!x.disabled && x.offsetParent!==null);
    if(!f.length) return; const a=f[0], z=f[f.length-1];
    if(!$('modalOv').contains(document.activeElement)){ e.preventDefault(); a.focus(); }
    else if(e.shiftKey && document.activeElement===a){ e.preventDefault(); z.focus(); }
    else if(!e.shiftKey && document.activeElement===z){ e.preventDefault(); a.focus(); }
  }
});
function confirmModal({title, text, confirm='تأكيد', icon='circle-help', danger=false}){
  return openModal({ icon, tone: danger?'danger':'', title, text, actions:[
    {label:confirm, cls: danger?'btn-danger-solid':'btn-primary', result:true},
    {label:'إلغاء', cls:'btn-ghost', result:false}
  ]}).then(v=>v===true);
}
function promptModal({title, text, placeholder='', confirm='حفظ', icon='pencil', required=false, value='', multiline=true}){
  const field = multiline ? `<textarea id="promptInput" placeholder="${esc(placeholder)}" style="min-height:120px">${esc(value)}</textarea>` : `<input type="text" id="promptInput" placeholder="${esc(placeholder)}" value="${esc(value)}">`;
  return openModal({ icon, title, text, body: field+`<div id="promptErr" class="muted" style="color:var(--danger);margin-top:6px"></div>`, actions:[
    {label:confirm, cls:'btn-primary', value:()=>{ const v=($('promptInput').value||'').trim(); if(required && !v){ $('promptErr').textContent='هذا الحقل مطلوب'; return undefined; } return v; }},
    {label:'إلغاء', cls:'btn-ghost', result:null}
  ]});
}
function emptyHtml(icon, title, desc='', tone=''){ return `<div class="empty ${tone}"><div class="empty-ic">${ic(icon)}</div><div class="t">${esc(title)}</div>${desc?`<div class="d">${esc(desc)}</div>`:''}</div>`; }

/* ===================== SYNC STATUS ===================== */
function setSync(s){ state.sync=s; updateSyncIndicator(); }
function updateSyncIndicator(){
  const d=$('syncDot'), l=$('syncLabel'); if(!d||!l) return;
  d.className='sync-dot'+(state.sync==='synced'?'':state.sync==='error'?' error':' pending');
  l.textContent = state.sync==='synced'?'متصل':state.sync==='offline'?'غير متصل — يُحفظ محلياً':state.sync==='error'?'خطأ في المزامنة':'جارٍ المزامنة…';
}
const REAL_ERR=['permission-denied','invalid-argument','unauthenticated'];
function handleWriteError(e, quiet){
  (REAL_ERR.includes((e&&e.code)||'')?console.error:console.warn)('write failed', e);
  const code=(e&&e.code)||'';
  if(REAL_ERR.includes(code)){
    setSync('error');
    if(!quiet && Date.now()-lastErrModal>60000 && !modalResolver){ lastErrModal=Date.now(); } else return;
    openModal({icon:'shield-alert', tone:'danger', title:'تعذّر الحفظ', text: code==='permission-denied' ? 'قاعدة البيانات رفضت الحفظ (صلاحيات Firestore). التعديل محفوظ على هذا الجهاز وسيُرسل تلقائياً عند حل المشكلة.' : code==='invalid-argument' ? 'تعذّر الحفظ — قد يكون مستند الاستشارات بلغ الحد الأقصى للحجم. نزّل نسخة احتياطية وتواصل مع الدعم الفني.' : 'حدث خطأ أثناء الحفظ ('+code+').', actions:[{label:'حسناً', cls:'btn-primary'}]});
  } else setSync('syncing');
}

/* ===================== التخزين — نفس بنية النظام الأول (app_state) =====================
   يقرأ ويكتب في المستندات نفسها التي يستخدمها النظام السابق، فتظهر بياناتك فوراً دون ترحيل،
   ويبقى النظام القديم والجديد متوافقين لو فُتح أحدهما على جهاز آخر.
   كل تعديل يُسجَّل في «صندوق صادر» محفوظ على الجهاز، ويُطبَّق على السجل المعني فقط داخل معاملة
   ذرّية — فلا يمحو جهازٌ تعديلات جهاز آخر، ولا يضيع شيء مع انقطاع الإنترنت أو إغلاق المتصفح. */
const KEYS = { c:'consultations_v2', m:'messages_v2', a:'audit_v2', p:'profiles_v2', b:'branding_v1', s:'suggestions_v1', sn:'snippets_v1', st:'settings_v1', ai:'archive_index', t:'templates_v1' };
const DEFAULTS = { c:[], m:[], a:[], p:null, b:{logoUrl:''}, s:[], sn:null, st:{}, ai:{periods:[]}, t:{} };
const DEFAULT_PROFILES = {
  admin: { name:'الإدارة', email:'', phone:'', username:'admin', password:'' },
  consultant: { name:'د. عقيل محمد المقطري', email:'', phone:'', username:'aqeel', password:'' }
};
const LEGACY_OUT = { pending:'تحت الإجابة', answered:'تمت الإجابة', to_publish:'معتمدة', published:'مؤرشفة', declined:'اعتذار' };
const kref = k => doc(db,'app_state', k.startsWith('ar:') ? 'archive_'+k.slice(3) : KEYS[k]);
const server = {}, raw = {}, loaded = {};
const clone = v => v==null ? v : JSON.parse(JSON.stringify(v));
function parseVal(snap){ try{ return snap && snap.exists() ? JSON.parse(snap.data().value||'null') : null; }catch(e){ return null; } }
function normalize(c){
  const status = LEGACY_STATUS[c.status] || (STATUS[c.status] ? c.status : 'pending');
  const out = { ...c, status };
  if(status==='published'){ out.publishedAt = c.publishedAt||c.printedAt||c.archivedAt||c.approvedAt||null; out.closedAt = c.closedAt||c.archivedAt||out.publishedAt; }
  return out;
}
function legacyFields(f){
  const o={ ...f };
  if('status' in f) o.status = LEGACY_OUT[f.status] || f.status;
  if('closedAt' in f) o.archivedAt = f.closedAt;
  if('publishedAt' in f) o.printedAt = f.publishedAt;
  return o;
}
function guardOk(rec, g){ return Object.entries(g).every(([k,v])=> rec[k]===v); }
function applyOp(val, op){
  if('replace' in op) return clone(op.replace);
  let arr = Array.isArray(val) ? val.slice() : [];
  if(op.create){ if(!arr.some(x=>x && x.id===op.create.id)) arr.push(clone(op.create)); return arr; }
  if(op.append){ if(!arr.some(x=>x && x.id===op.append.id)) arr.push(clone(op.append)); return arr; }
  if(op.prepend){ if(!op.prepend.id || !arr.some(x=>x && x.id===op.prepend.id)) arr.unshift(clone(op.prepend)); if(op.cap) arr=arr.slice(0,op.cap); return arr; }
  if(op.remove) return arr.filter(x=>!x || x.id!==op.remove);
  if(op.rename){ return arr.map(c=> c && Array.isArray(c.assignedTo) ? { ...c, assignedTo:c.assignedTo.map(n=> n===op.rename.from ? op.rename.to : n) } : c); }
  if(op.id){
    const i=arr.findIndex(x=>x && x.id===op.id); if(i<0) return arr;
    if(op.guard && !guardOk(arr[i], op.guard)) return arr;
    const c={ ...arr[i], ...clone(op.set||{}) };
    Object.entries(op.push||{}).forEach(([f,items])=>{ const cur=Array.isArray(c[f])?c[f].slice():[]; items.forEach(it=>{ const j=JSON.stringify(it); if(!cur.some(y=>JSON.stringify(y)===j)) cur.push(clone(it)); }); c[f]=cur; });
    arr[i]=c;
  }
  return arr;
}
const OUTBOX_KEY='aq_outbox_v1';
let outbox = (()=>{ try{ return JSON.parse(lsGet(OUTBOX_KEY)||'[]'); }catch(e){ return []; } })();
function saveOutbox(){ try{ localStorage.setItem(OUTBOX_KEY, JSON.stringify(outbox)); }catch(e){ console.warn('outbox save failed', e); if(!saveOutbox.warned){ saveOutbox.warned=true; try{ toast('ذاكرة المتصفح ممتلئة: التعديلات غير المرسلة لن تبقى إذا أُغلقت الصفحة. أبقِ الصفحة مفتوحة حتى يعود الاتصال','err'); }catch(_){} } } }
function recompute(k){
  let v = server[k]!=null ? clone(server[k]) : clone(DEFAULTS[k]);
  outbox.filter(o=>o.k===k).forEach(o=>{ v=applyOp(v,o); });
  raw[k]=v; derive(k);
}
function derive(k){
  if(k==='c' || k.startsWith('ar:')){
    const main=(raw.c||[]).filter(x=>x && x.id).map(normalize), ids=new Set(main.map(x=>x.id));
    const arch=[]; archivePeriods().forEach(per=>{ (raw['ar:'+per]||[]).forEach(x=>{ if(x && x.id && !ids.has(x.id)){ ids.add(x.id); arch.push({ ...normalize(x), _arch:per }); } }); });
    state.consultations=main.concat(arch);
  }
  if(k==='m'){ state.messages=(raw.m||[]).filter(Boolean).slice().sort((a,b)=>(a.ts||'').localeCompare(b.ts||'')).slice(-300); if(state.user) computeUnseen(); }
  if(k==='a') mergeAudit();
  if(k==='p') applyProfiles(raw.p);
  if(k==='b') state.settings.logoUrl=(raw.b||{}).logoUrl||'';
  if(k==='s') state.settings.suggestions=Array.isArray(raw.s)?raw.s:[];
  if(k==='st'){ const st=raw.st||{}; state.settings.siteName=st.siteName||'شبكة إسلام ويب'; state.settings.unitPrice=st.unitPrice!=null?st.unitPrice:50; }
  if(k==='sn'){ state.snippets=Array.isArray(raw.sn)?raw.sn:DEFAULT_SNIPPETS; state.snippetsLoaded=true; }
}
function applyProfiles(p){
  state.profiles={ admin:{ ...DEFAULT_PROFILES.admin, ...((p&&p.admin)||{}) }, consultant:{ ...DEFAULT_PROFILES.consultant, ...((p&&p.consultant)||{}) } };
  state.users=[ { uid:'admin', role:'admin', active:true, ...state.profiles.admin }, { uid:'consultant', role:'consultant', active:true, ...state.profiles.consultant } ];
  if(state.user) state.user={ ...state.user, name: state.profiles[state.user.role].name, username: state.profiles[state.user.role].username };
}
let flushP=null, lastErrModal=0;
function enqueue(op){
  op.oid=Date.now().toString(36)+Math.random().toString(36).slice(2,7);
  if(op.coalesce) outbox=outbox.filter(o=>o.coalesce!==op.coalesce);
  outbox.push(op); saveOutbox();
  recompute(op.k);
  if(!op.silent) softRefresh();
  return flushWait(op.oid, op.quiet);
}
async function flushWait(oid, quiet){
  setSync('syncing');
  let to; const t=new Promise(r=>{ to=setTimeout(r,8000); });
  await Promise.race([flush(quiet), t]); clearTimeout(to);
  if(!outbox.some(o=>o.oid===oid)) return 'ok';
  return state.sync==='error' ? 'error' : 'queued';
}
function flush(quiet){
  if(flushP) return flushP;
  const p=(async()=>{
    await Promise.resolve();
    try{
      while(outbox.length){
        const k=outbox[0].k;
        const batch=outbox.filter(o=>o.k===k), ids=new Set(batch.map(o=>o.oid));
        await runTransaction(db, async tx=>{
          const snap=await tx.get(kref(k));
          let v=parseVal(snap); if(v==null) v=clone(DEFAULTS[k]);
          batch.forEach(o=>{ v=applyOp(v,o); });
          tx.set(kref(k), { value: JSON.stringify(v), updatedAt: Date.now() });
        });
        outbox=outbox.filter(o=>!ids.has(o.oid)); saveOutbox();
      }
      setSync(navigator.onLine===false?'offline':'synced');
    }catch(e){
      if(e && e.code==='permission-denied' && outbox.length && state.secure){
        const k=outbox[0].k, dropped=outbox.filter(o=>o.k===k).length;
        outbox=outbox.filter(o=>o.k!==k); saveOutbox(); recompute(k);
        console.warn('dropped refused ops', k, dropped);
        toast('تعذّر حفظ تعديل لا تملك صلاحيته، وأُلغي','err');
        if(outbox.length) setTimeout(()=>flush(true), 500); else setSync('synced');
      } else handleWriteError(e, quiet);
    }
    finally{ if(flushP===p) flushP=null; }
  })();
  flushP=p;
  return p;
}
setInterval(()=>{ if(outbox.length) flush(true); }, 15000);
window.addEventListener('online', ()=>{ setSync('syncing'); flush(true); });
window.addEventListener('offline', ()=>setSync('offline'));
window.addEventListener('beforeunload', e=>{ if(outbox.length && !$('answerEditor')){ /* محفوظ محلياً وسيُرسل عند الفتح القادم */ } });

function hist(action){ return { ts: nowIso(), actor: actorName(), action }; }
function updateConsult(c, fields, historyAction, opts={}){
  unarchiveIfNeeded(c);
  return enqueue({ k:'c', id:c.id, set: legacyFields({ ...fields, updatedAt: nowIso() }), push: historyAction ? { history:[hist(historyAction)] } : undefined, guard: opts.guard, quiet: opts.quiet });
}
function logAudit(action){
  if(!state.user) return;
  if(state.secure && authUid){
    const e={ ts:nowIso(), actor:actorName(), actorRole:state.user.role, action, device:deviceLabel(), uid:authUid };
    addDoc(collection(db,'audit'), e).catch(err=>{
      // قبل نشر القواعد الجديدة: يُحفظ في السجل القديم مؤقتاً حتى لا تضيع العملية
      if(err && err.code==='permission-denied'){ const { uid, ...rest }=e; enqueue({ k:'a', prepend:{ id:'a'+Date.now().toString(36)+Math.random().toString(36).slice(2,5), ...rest }, cap:3000, silent:true, quiet:true }); }
      else console.warn('audit', err);
    });
    return;
  }
  enqueue({ k:'a', prepend:{ id:'a'+Date.now().toString(36)+Math.random().toString(36).slice(2,5), ts:nowIso(), actor:actorName(), actorRole:state.user.role, action, device:deviceLabel() }, cap:3000, silent:true, quiet:true });
}
function systemMessage(text){
  if(!state.user) return;
  enqueue({ k:'m', append:{ id:'m'+Date.now().toString(36)+Math.random().toString(36).slice(2,5), from:state.user.role, fromName:actorName(), text, ts:nowIso(), system:true }, silent:true, quiet:true });
}
function afterCommit(r, okMsg){
  if(r==='ok') toast(okMsg,'ok');
  else if(r==='queued') toast(okMsg+' — الاتصال ضعيف، حُفظ على الجهاز وسيُرسل تلقائياً','warn');
}
function current(){ return state.consultations.find(c=>c.id===state.detailId); }

/* ===================== الأمان وتسجيل الدخول =====================
   يكتب المستخدم اسم المستخدم وكلمة المرور نفسها كما كان سابقاً.
   خلف الكواليس: حساب محمي في Firebase Authentication لكل دور، يُنشأ تلقائياً عند أول دخول،
   ثم تُحذف كلمات المرور المكشوفة من قاعدة البيانات وتُقفل القاعدة بقواعد الأمان. */
const AUTH_DOMAIN='aq-consults.local';
const derivePw = p => 'aq·'+String(p||'').trim()+'·cs';
const normUser = u => String(u||'').trim().toLowerCase();
/* أسماء المستخدمين لا تُحفظ نصاً ظاهراً: يُحفظ بصمتها فقط (SHA-256) */
async function userKey(u){
  const d=await crypto.subtle.digest('SHA-256', new TextEncoder().encode('aq-consults|'+normUser(u)));
  return 'h_'+[...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
const secRef = id => doc(db,'security',id);
/* ===== استرجاع كلمة المرور بالبريد =====
   كل الحسابات تستخدم بريد المالك مع إضافة + قبل @ ليكون لكل حساب عنوان فريد، وكلها تصل إلى صندوق Gmail نفسه.
   اسم المستخدم ← البريد: مستند لكل مستخدم في login_ids/<بصمة اسم المستخدم> يُقرأ بـ get فقط (لا يمكن استعراض القائمة). */
const RECOVERY_BASE='m2200022', RECOVERY_DOMAIN='gmail.com', SYS_CODE='aq';
const slugUser=(u,role)=> normUser(u).replace(/[^a-z0-9._-]/g,'') || role;
const recoveryEmail=(u,role)=> `${RECOVERY_BASE}+${SYS_CODE}-${slugUser(u,role)}@${RECOVERY_DOMAIN}`;
const isInternalEmail=e=> /@aq-consults\.local$/i.test(String(e||''));
async function loginIdRef(u){ return doc(db,'login_ids', await userKey(u)); }
async function lookupLogin(u){
  u=String(u||'').trim();
  if(u.includes('@')) return { email:u.toLowerCase() };
  try{ const d=await getDoc(await loginIdRef(u)); if(d.exists() && d.data().email) return d.data(); }catch(e){ console.warn('login_ids', e); }
  try{ const m=await getDoc(secRef('usernames')); const map=(m.exists()&&m.data().map)||{}; const em=map[await userKey(u)]||map[normUser(u)]; return em ? { email:em } : null; }catch(e){ return null; }
}
async function setLoginId(username, email, role, pending){
  const data={ email, role, updatedAt:nowIso() }; if(pending) data.pending=pending;
  await setDoc(await loginIdRef(username), data);
}
function maskEmail(e){
  const [l,d]=String(e||'').split('@'); if(!d) return e||'';
  const ml = l.length<=4 ? l[0]+'***' : l.slice(0,2)+'*'.repeat(Math.min(10,l.length-4))+l.slice(-2);
  const parts=d.split('.'); const dn=parts.shift();
  return ml+'@'+dn[0]+'*'.repeat(Math.max(2,dn.length-1))+(parts.length?'.'+parts.join('.'):'');
}
/* الدخول: الصيغة المعتادة أولاً، ثم كلمة المرور كما كُتبت (صفحة الاسترجاع في Firebase تحفظها خاماً)، ثم تُعاد للصيغة المعتادة */
async function signInFlexible(a, email, p){
  try{ return await signInWithEmailAndPassword(a, email, derivePw(p)); }
  catch(e){
    if(!BAD_CRED_CODES.includes(e.code) || String(p).length<6) throw e;
    const cred=await signInWithEmailAndPassword(a, email, p);
    updatePassword(cred.user, derivePw(p)).catch(()=>{});
    return cred;
  }
}
async function reauthFlexible(user, p){
  try{ await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, derivePw(p))); }
  catch(e){ if(!BAD_CRED_CODES.includes(e.code) || String(p).length<6) throw e; await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, p)); }
}
async function forgotPassword(){
  const v=await promptModal({ title:'نسيت كلمة المرور؟', text:'اكتب اسم المستخدم أو البريد الإلكتروني، وسيصلك رابط لتعيين كلمة مرور جديدة.', placeholder:'اسم المستخدم أو البريد', confirm:'إرسال الرابط', icon:'mail', required:true, value:$('loginUser')?.value||'', multiline:false });
  if(!v || !v.trim()) return;
  const info=await lookupLogin(v);
  const email=info && (info.pending || info.email);
  if(!email || isInternalEmail(email)){ await confirmModal({ title:'لا يوجد بريد استرجاع', text:'لا يوجد بريد استرجاع مرتبط بهذا الحساب. تواصل مع إدارة النظام.', confirm:'حسناً', icon:'mail-x' }); return; }
  try{
    auth.languageCode='ar';
    await sendPasswordResetEmail(auth, email);
    await confirmModal({ title:'تم إرسال الرابط', text:'أُرسل رابط تعيين كلمة مرور جديدة إلى '+maskEmail(email)+'. افتح الرسالة (وتحقق من البريد غير المرغوب فيه)، وعيّن كلمة المرور، ثم ادخل بها هنا.', confirm:'حسناً', icon:'mail-check' });
  }catch(e){ toast('تعذّر إرسال الرابط'+(e.code?' ('+e.code+')':''),'err'); }
}
const pubRef = doc(db,'public','stats');
const auth = getAuth(fbApp);
let secAuth=null, bootBusy=false, authUid=null, privUnsubs=[];
function getSecAuth(){ if(!secAuth){ const app2=initializeApp(firebaseConfig,'secondary'); secAuth=initializeAuth(app2,{ persistence: inMemoryPersistence }); } return secAuth; }
const AUTH_OFF_CODES=['auth/operation-not-allowed','auth/configuration-not-found','auth/admin-restricted-operation'];
const BAD_CRED_CODES=['auth/invalid-credential','auth/wrong-password','auth/user-not-found','auth/invalid-login-credentials','auth/invalid-email'];

function hashCred(u,p){ let h=5381; const s=String(u)+'|'+String(p); for(let i=0;i<s.length;i++){ h=((h<<5)+h+s.charCodeAt(i))|0; } return String(h>>>0); }
function matchRole(u,p){
  u=normUser(u); p=String(p||'').trim();
  for(const role of ['admin','consultant']){ const pr=state.profiles[role]; if(u && p && u===normUser(pr.username) && p===String(pr.password||'').trim()) return role; }
  return null;
}
function enterApp(role, restored, extra){
  const pr=state.profiles[role]||{};
  state.user={ uid:role, role, name:pr.name||(extra&&extra.name)||'', username:pr.username||(extra&&extra.username)||'' };
  if(!state.secure) lsSet('aq_session', JSON.stringify({ role, h:hashCred(pr.username, pr.password) }));
  else lsSet('aq_session','');
  state.loginError=''; state.view='dashboard'; entryNoticeShown=false;
  startAuditListener();
  registerPush();
  setTimeout(()=>pushBanner(true), 4000);
  setTimeout(installBanner, 2500);
  if(isAdmin() && lbSupported()) lbGetDir().then(h=>{ if(h){ lb.folder=h.name; } });
  computeUnseen();
  render();
  if(state.consultsLoaded) setTimeout(entryNotice, 400);
  const k='aq_last_login_log_'+role, last=+lsGet(k)||0;
  if(!restored || Date.now()-last > 30*60*1000){ lsSet(k, String(Date.now())); logAudit(role==='consultant'?'تسجيل دخول المستشار':'تسجيل دخول الإدارة'); }
  setTimeout(handleImportHash, 600);
}
async function enterSecure(fu, restored, attempt){
  try{
    const s=await getDoc(doc(db,'users',fu.uid));
    if(!s.exists() || s.data().active===false){
      state.loginError = s.exists() ? 'تم تغيير بيانات الدخول — سجّل الدخول بكلمة المرور الجديدة' : 'هذا الحساب غير مسجّل في النظام';
      bootBusy=true; await signOut(auth).catch(()=>{}); bootBusy=false;
      state.authReady=true; render(); return;
    }
    const d=s.data(); authUid=fu.uid; state.secure=true; state.authMissing=false;
    try{ const ps=await getDoc(kref('p')); server.p=parseVal(ps); recompute('p'); }catch(e){}
    startPrivate();
    state.authReady=true;
    enterApp(d.role, restored, d);
    ensureLocked();
    syncLoginId(fu, d).catch(e=>console.warn('login_ids sync', e));
  }catch(e){
    console.error('enterSecure', e);
    const code=(e && (e.code||e.name||'')) || '';
    if(!attempt && !state.user && /unavailable|deadline|network|offline|internal/i.test(code+' '+(e&&e.message||''))){
      await new Promise(r=>setTimeout(r,2500)); return enterSecure(fu, restored, 1);   // انقطاع عابر: محاولة ثانية تلقائياً
    }
    if(state.user) return;   // الدخول تمّ وفشل جزء ثانوي بعده — لا نُخرج المستخدم
    state.loginError='تعذّر تحميل الحساب — تحقق من الاتصال'+(code||e&&e.message?' ('+(code||String(e.message).slice(0,60))+')':''); state.authReady=true; render();
  }
}
/* بعد كل دخول: مستند login_ids لهذا المستخدم يطابق بريد حسابه الفعلي (مثلاً بعد تأكيد تغيير البريد) */
async function syncLoginId(fu, d){
  const uname=(state.profiles[d.role]||{}).username || d.username; if(!uname || !fu.email) return;
  const cur=await getDoc(await loginIdRef(uname)).catch(()=>null);
  const data=cur && cur.exists() ? cur.data() : null;
  if(data && data.email===fu.email && !data.pending) return;
  if(data && data.pending && data.pending!==fu.email) return;   // تغيير بريد ينتظر التأكيد
  await setLoginId(uname, fu.email, d.role);
}
/* إكمال القفل إن انقطع أول تفعيل في منتصفه */
async function ensureLocked(){
  try{
    const p=server.p;
    if(isAdmin() && p && ((p.admin&&p.admin.password) || (p.consultant&&p.consultant.password))){
      const stripped={ admin:{...(p.admin||{}), password:''}, consultant:{...(p.consultant||{}), password:''} };
      await enqueue({ k:'p', replace:stripped, silent:true, quiet:true });
    }
    const l=await getDoc(secRef('lock'));
    if(!l.exists()) await setDoc(secRef('lock'), { at:nowIso(), by:state.user?.role||'' });
    if(isAdmin()){
      const m=await getDoc(secRef('usernames')); const map=(m.exists()&&m.data().map)||{};
      if(Object.keys(map).some(k=>!k.startsWith('h_'))){
        const nm={}; for(const [k,v] of Object.entries(map)) nm[k.startsWith('h_')?k:await userKey(k)]=v;
        await setDoc(secRef('usernames'), { map:nm, updatedAt:nowIso() });
      }
    }
  }catch(e){ console.warn('ensureLocked', e); }
}
/* أول دخول بعد التحديث: إنشاء الحسابين المحميين تلقائياً بكلمات المرور الحالية نفسها */
async function provision(role, pw){
  const P=state.profiles, other= role==='admin'?'consultant':'admin';
  const emails={ [role]:recoveryEmail(P[role].username, role), [other]:recoveryEmail(P[other].username, other) };
  bootBusy=true;
  try{
    const cred=await createUserWithEmailAndPassword(auth, emails[role], derivePw(pw));
    const sa=getSecAuth();
    const c2=await createUserWithEmailAndPassword(sa, emails[other], derivePw(P[other].password));
    await signOut(sa).catch(()=>{});
    const b=writeBatch(db);
    const ud=r=>({ role:r, name:P[r].name, username:P[r].username, active:true, createdAt:nowIso() });
    b.set(doc(db,'users',cred.user.uid), ud(role));
    b.set(doc(db,'users',c2.user.uid), ud(other));
    for(const r of [role, other]) b.set(await loginIdRef(P[r].username), { email:emails[r], role:r, updatedAt:nowIso() });
    await b.commit();
    const stripped={ admin:{...P.admin, password:''}, consultant:{...P.consultant, password:''} };
    await setDoc(kref('p'), { value:JSON.stringify(stripped), updatedAt:Date.now() });
    await setDoc(secRef('lock'), { at:nowIso(), by:role });
    bootBusy=false;
    await enterSecure(cred.user, false);
    logAudit('تفعيل الدخول الآمن وحذف كلمات المرور المكشوفة من قاعدة البيانات');
    return true;
  }catch(e){
    bootBusy=false;
    if(AUTH_OFF_CODES.includes(e.code)) state.authMissing=true; else console.error('provision failed', e);
    bootBusy=true; await signOut(auth).catch(()=>{}); bootBusy=false;
    return false;
  }
}
async function doLogin(){
  const u=$('loginUser')?.value||'', p=$('loginPass')?.value||'';
  if(!u.trim()||!p.trim()){ state.loginError='أدخل اسم المستخدم وكلمة المرور'; render(); return; }
  const btn=$('loginBtn'); if(btn){ btn.disabled=true; btn.innerHTML='<span class="spinner" style="width:16px;height:16px;border-width:2px;margin:0"></span> جارٍ الدخول…'; }
  const fail=(msg)=>{ state.loginError=msg; render(); setTimeout(()=>{ const x=$('loginUser'); if(x) x.value=u; $('loginPass')?.focus(); },0); };
  try{
    const info=await lookupLogin(u);
    if(info && info.email){
      const tries=[info.email, info.pending].filter((x,i,a)=>x && a.indexOf(x)===i);
      let lastErr=null;
      for(const email of tries){
        try{ bootBusy=true; const cred=await signInFlexible(auth, email, p); bootBusy=false; await enterSecure(cred.user, false); return; }
        catch(e){ bootBusy=false; lastErr=e; if(!BAD_CRED_CODES.includes(e.code)) break; }
      }
      const e=lastErr||{};
      if(BAD_CRED_CODES.includes(e.code)) return fail('اسم المستخدم أو كلمة المرور غير صحيحة');
      if(e.code==='auth/too-many-requests') return fail('محاولات كثيرة متتالية — انتظر قليلاً ثم حاول مجدداً');
      if(e.code==='auth/network-request-failed') return fail('تعذّر الاتصال — تحقق من الإنترنت');
      throw e;
    }
    let locked=false; try{ locked=(await getDoc(secRef('lock'))).exists(); }catch(e){}
    if(locked) return fail('اسم المستخدم أو كلمة المرور غير صحيحة');
    // لم يُفعَّل الدخول الآمن بعد: التحقق بالطريقة السابقة ثم التفعيل تلقائياً
    let ps; try{ ps=await getDoc(kref('p')); }catch(e){ return fail('تعذّر الاتصال بقاعدة البيانات'); }
    server.p=parseVal(ps); recompute('p');
    const role=matchRole(u,p);
    if(!role) return fail('اسم المستخدم أو كلمة المرور غير صحيحة');
    if(await provision(role, p)) return;
    state.secure=false;
    startPrivate(); state.authReady=true;
    enterApp(role, false);
  }catch(e){ console.error('login', e); fail('حدث خطأ أثناء الدخول'+(e&&e.code?' ('+e.code+')':'')); }
}
async function tryRestoreLegacy(){
  try{
    const s=JSON.parse(lsGet('aq_session')||'null'); if(!s || !s.role) return false;
    const [l,m]=await Promise.all([getDoc(secRef('lock')).catch(()=>null), getDoc(secRef('usernames')).catch(()=>null)]);
    if((l&&l.exists()) || (m&&m.exists())){ lsSet('aq_session',''); return false; } // أصبح الدخول آمناً: يُطلب الدخول مجدداً مرة واحدة
    const ps=await getDoc(kref('p')); server.p=parseVal(ps); recompute('p');
    const pr=state.profiles[s.role]; if(!pr || hashCred(pr.username, pr.password)!==s.h) return false;
    await getDoc(kref('c')); // إن كانت القاعدة مقفلة يُرفض هذا ويُطلب الدخول من جديد
    state.secure=false; startPrivate(); state.authReady=true; enterApp(s.role, true); return true;
  }catch(e){ lsSet('aq_session',''); return false; }
}
async function logout(){
  const ok=await confirmModal({title:'تسجيل الخروج', text:'هل تريد تسجيل الخروج من النظام؟', confirm:'خروج', icon:'log-out'});
  if(!ok) return;
  if($('answerEditor') && editorDirty()) await autosaveNow();
  stopAutosave();
  await flush(true).catch(()=>{});
  await writePublicStats().catch(()=>{});
  lsSet('aq_session','');
  const wasSecure=state.secure;
  await unregisterPush();
  teardownPrivate();
  if(wasSecure){ bootBusy=true; await signOut(auth).catch(()=>{}); bootBusy=false; }
  state.user=null; state.view='dashboard'; lb.needsPermission=false; lbBanner(); pushBanner(false); installBanner(); render();
}
async function changeMyPassword(){
  const cur=$('pwCur').value, n1=$('pwNew').value, n2=$('pwNew2').value;
  if(!cur.trim()||!n1.trim()){ toast('أدخل كلمة المرور الحالية والجديدة','warn'); return; }
  if(n1.trim()!==n2.trim()){ toast('كلمتا المرور الجديدتان غير متطابقتين','warn'); return; }
  try{
    const u=auth.currentUser;
    await reauthFlexible(u, cur);
    await updatePassword(u, derivePw(n1));
    ['pwCur','pwNew','pwNew2'].forEach(id=>$(id).value='');
    toast('تم تغيير كلمة المرور'); logAudit('تغيير كلمة المرور');
  }catch(e){ toast(BAD_CRED_CODES.includes(e.code)?'كلمة المرور الحالية غير صحيحة':'تعذّر التغيير ('+(e.code||'')+')','err'); }
}
/* المدير يعيّن كلمة مرور جديدة للمستشار دون معرفة القديمة */
async function resetConsultantPassword(){
  const n1=($('cpNew').value||'').trim();
  if(!n1){ toast('اكتب كلمة المرور الجديدة','warn'); return; }
  const ok=await confirmModal({ title:'تعيين كلمة مرور جديدة للمستشار', text:'ستتوقف كلمة المرور الحالية للمستشار فوراً، ويُطلب منه الدخول بالجديدة على كل أجهزته.', confirm:'تعيين', icon:'key-round' });
  if(!ok) return;
  try{
    const P=state.profiles.consultant;
    const wanted=(($('cpEmail')?.value)||'').trim().toLowerCase() || recoveryEmail(P.username,'consultant');
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(wanted)){ toast('البريد غير صحيح','warn'); return; }
    const sa=getSecAuth(); let c2, email=wanted;
    try{ c2=await createUserWithEmailAndPassword(sa, email, derivePw(n1)); }
    catch(e){ if(e.code!=='auth/email-already-in-use') throw e;
      // البريد مستخدم للحساب السابق نفسه: عنوان فريد آخر يصل للصندوق نفسه
      const [l,d]=wanted.split('@'); email=l+'-'+Math.random().toString(36).slice(2,6)+'@'+d;
      c2=await createUserWithEmailAndPassword(sa, email, derivePw(n1)); }
    await signOut(sa).catch(()=>{});
    const all=await getDocs(collection(db,'users'));
    const m=await getDoc(secRef('usernames')); const map={ ...((m.exists()&&m.data().map)||{}) };
    const b=writeBatch(db);
    all.docs.forEach(d=>{ if(d.data().role==='consultant' && d.data().active!==false) b.update(d.ref, { active:false }); });
    b.set(doc(db,'users',c2.user.uid), { role:'consultant', name:P.name, username:P.username, active:true, createdAt:nowIso() });
    delete map[normUser(P.username)]; delete map[await userKey(P.username)];
    b.set(secRef('usernames'), { map, updatedAt:nowIso() });
    b.set(await loginIdRef(P.username), { email, role:'consultant', updatedAt:nowIso() });
    await b.commit();
    $('cpNew').value='';
    toast('تم تعيين كلمة المرور الجديدة للمستشار — بريد الاسترجاع: '+email); recoveryCache={}; softRefresh(); logAudit('تعيين كلمة مرور جديدة للمستشار');
  }catch(e){ console.error(e); toast('تعذّر التعيين ('+(e.code||e.message)+')','err'); }
}

/* ===================== المزامنة المباشرة ===================== */
let firstC=true, firstM=true, seenMsgIds=new Set(), archSubs=new Map(), sideTasksDone=false;
function listenKey(k){
  return onSnapshot(kref(k), snap=>{
    server[k]=parseVal(snap);
    const fromServer=!snap.metadata.fromCache;
    if(k==='c'){
      const before=prevStatusById;
      recompute('c');
      state.consultsLoaded=true;
      if(!firstC && state.user) notifyConsultChanges(before);
      prevStatusById=new Map(state.consultations.map(c=>[c.id,c.status]));
      if(firstC){ firstC=false; if(state.user) setTimeout(entryNotice,400); }
      schedulePublicStats();
      if(fromServer && !sideTasksDone){ sideTasksDone=true; setTimeout(runSideTasks, 2500); }
    } else if(k==='m'){
      recompute('m');
      if(!firstM && state.user) state.messages.forEach(m=>{ if(!seenMsgIds.has(m.id) && !isMyMessage(m)) notify('رسالة جديدة', (m.fromName?m.fromName+': ':'')+(m.text||'').slice(0,90)); });
      state.messages.forEach(m=>seenMsgIds.add(m.id)); firstM=false;
      if(state.view==='messages' && state.user) markMessagesSeen();
    } else if(k==='ai'){
      recompute('ai'); syncArchiveSubs();
    } else recompute(k);
    if(fromServer && !snap.metadata.hasPendingWrites && !outbox.length) setSync('synced');
    if(state.user) softRefresh(k==='b'||k==='st'||k==='s'||k==='p');
  }, err=>{ console.error('listener', k, err); if(err && err.code==='permission-denied') setSync('error'); });
}
function syncArchiveSubs(){
  (archivePeriods()).forEach(per=>{
    const k='ar:'+per; if(archSubs.has(k)) return;
    archSubs.set(k, listenKey(k));
  });
}
function startAuditListener(){
  if(!(state.secure && isAdmin()) || privUnsubs.auditOn) return;
  privUnsubs.auditOn=true;
  privUnsubs.push(onSnapshot(query(collection(db,'audit'), orderBy('ts','desc'), limit(500)), s=>{
    auditLive=s.docs.map(d=>({ id:d.id, ...d.data() })); mergeAudit(); if(state.view==='audit') softRefresh();
  }, e=>console.warn('audit listen', e)));
}
function startPrivate(){
  if(privUnsubs.length) return;
  Object.keys(KEYS).forEach(k=> privUnsubs.push(listenKey(k)));
  if(state.secure && authUid){
    privUnsubs.push(onSnapshot(doc(db,'users',authUid), s=>{
      if(s.exists() && s.data().active===false && state.user){
        state.loginError='تم تغيير بيانات الدخول — سجّل الدخول بكلمة المرور الجديدة';
        teardownPrivate(); state.user=null;
        bootBusy=true; signOut(auth).catch(()=>{}).finally(()=>{ bootBusy=false; render(); });
      }
    }, ()=>{}));
  }
  if(outbox.length) flush(true);
}
function teardownPrivate(){
  privUnsubs.forEach(u=>{ try{u();}catch(e){} }); privUnsubs=[];
  archSubs.forEach(u=>{ try{u();}catch(e){} }); archSubs=new Map();
  Object.keys(server).forEach(k=>{ if(k!=='p') delete server[k]; });
  Object.keys(raw).forEach(k=>{ if(k!=='p') delete raw[k]; });
  state.consultations=[]; state.messages=[]; state.audit=[]; auditLive=[]; state.consultsLoaded=false;
  firstC=true; firstM=true; seenMsgIds=new Set(); sideTasksDone=false; authUid=null; state.secure=false;
  prevStatusById=new Map();
}
/* إحصائيات صفحة الدخول: مستند عام يحوي أعداداً وتواريخ فقط — دون أي اسم أو نص */
let pubTimer=null, lastPubJson='';
function publicItems(){
  return state.consultations.filter(c=>!c.deleted && !c._arch && (c.status==='pending'||c.status==='answered'))
    .map(c=>({ s:c.status==='pending'?'p':'a', t:c.assignedAt||c.createdAt||'', u:c.priority==='مستعجل'?1:0 }))
    .sort((a,b)=>(a.t>b.t?1:-1));
}
function schedulePublicStats(){
  if(!state.user) return;
  clearTimeout(pubTimer);
  pubTimer=setTimeout(writePublicStats, 2500);
}
async function writePublicStats(){
  clearTimeout(pubTimer);
  if(!state.user || !state.consultsLoaded) return;
  const items=publicItems(), j=JSON.stringify(items);
  if(j===lastPubJson || j===JSON.stringify((state.pubStats||{}).items||[])) { lastPubJson=j; return; }
  lastPubJson=j;
  try{ await setDoc(pubRef, { items, updatedAt:nowIso() }); }catch(e){ console.warn('pub stats', e); }
}
function startPublic(){
  onSnapshot(pubRef, s=>{ state.pubStats=s.exists()?s.data():{ items:[] }; state.pubLoaded=true; updateLoginStats(); }, ()=>{ state.pubLoaded=true; });
}
function boot(){
  startPublic();
  onAuthStateChanged(auth, async fu=>{
    if(bootBusy) return;
    if(fu){ if(!state.user) await enterSecure(fu, true); return; }
    if(state.user && state.secure){ teardownPrivate(); state.user=null; render(); return; }
    if(!state.authReady){ if(!(await tryRestoreLegacy())){ state.authReady=true; render(); } }
  });
  setTimeout(()=>{ if(!state.authReady){ state.authReady=true; render(); } }, 9000);
}

function isBusy(){
  if(state.view==='add') return true;
  if($('answerEditor')) return true;
  if(modalResolver) return true;
  const a=document.activeElement;
  return !!(a && (a.tagName==='INPUT'||a.tagName==='TEXTAREA'||a.tagName==='SELECT'||a.isContentEditable));
}
function softRefresh(chromeOnly){
  if(!state.user || !$('content')) return;
  updateChrome();
  if(chromeOnly && state.view!=='settings') return;
  if(isBusy()){ state.pendingRefresh=true; return; }
  renderContent(true);
}
document.addEventListener('focusout', ()=>{ setTimeout(()=>{ if(state.pendingRefresh && state.user && !isBusy()){ state.pendingRefresh=false; renderContent(true); } }, 250); });

/* ===================== NOTIFICATIONS ===================== */
function notify(title, body){
  if(document.hidden && 'Notification' in window && Notification.permission==='granted'){
    const opts={ body, icon:document.querySelector('link[rel=apple-touch-icon]').href, dir:'rtl', lang:'ar', tag:'aq-'+title };
    if(navigator.serviceWorker && navigator.serviceWorker.controller){
      navigator.serviceWorker.ready.then(r=>r.showNotification(title, opts)).catch(()=>{ try{ new Notification(title, opts); }catch(e){} });
    } else { try{ new Notification(title, opts); }catch(e){} }
  } else if(!document.hidden){
    toast(title+(body?' — '+body:''), 'ok');
  }
}
function notifyConsultChanges(prevMap){
  state.consultations.forEach(c=>{
    if(c.deleted) return;
    const prev=prevMap.get(c.id), added=!prevMap.has(c.id);
    if(!added && prev===c.status) return;
    if(isConsultant() && c.status==='pending' && isMine(c) && (added || prev!=='pending')){
      notify(added?'استشارة جديدة':'استشارة أُعيدت إليك', 'رقم '+num(c)+(c.subject?' — '+c.subject:''));
    }
    if(isAdmin() && !added && prev==='pending' && (c.status==='answered'||c.status==='declined')){
      notify(c.status==='answered'?'إجابة جديدة بانتظار الاعتماد':'اعتذار عن استشارة', 'رقم '+num(c)+(c.subject?' — '+c.subject:''));
    }
  });
}
/* إشعارات تصل والتطبيق مغلق (Firebase Cloud Messaging): يُسجَّل رمز الجهاز، وترسل الدالة السحابية التنبيه */
const VAPID_KEY='BIH68ZKSDFaUfF4I9DQiusyERHtvqFGoDJgmbd2r5dBZsCEg1_EHRR3Dl2OGFIJoMqprAKgzFVNHUkgHDRlecSA';
let swRegP=null, pushToken='', pushState='', pushErr='';
function getSwReg(){
  if(!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return Promise.resolve(null);
  if(!swRegP) swRegP=navigator.serviceWorker.register('firebase-messaging-sw.js', { scope:'./' }).catch(e=>{ console.warn('sw', e); swRegP=null; return null; });
  return swRegP;
}
async function registerPush(){
  const done=(st,err)=>{ pushState=st; pushErr=err||''; if(state.view==='settings') softRefresh(); };
  if(!state.user) return;
  if(!state.secure || !authUid) return done('legacy');
  if(!('Notification' in window)) return done('unsupported');
  if(Notification.permission!=='granted') return done('noperm');
  pushState='working';
  try{
    if(!(await messagingSupported())) return done('unsupported', /iPhone|iPad/.test(navigator.userAgent)?'ios-not-installed':'');
    const reg=await getSwReg(); if(!reg) return done('error','sw');
    const t=await getToken(getMessaging(fbApp), { vapidKey:VAPID_KEY, serviceWorkerRegistration:reg });
    if(!t) return done('error','no-token');
    pushToken=t;
    await setDoc(doc(db,'push_tokens',t), { uid:authUid, role:state.user.role, device:deviceLabel(), ts:nowIso() });
    done('ok');
  }catch(e){ console.warn('push', e && (e.code||e.message)); done('error', (e && (e.code||e.message))||'unknown'); }
}
async function unregisterPush(){
  if(!pushToken) return;
  const t=pushToken; pushToken='';
  await deleteDoc(doc(db,'push_tokens',t)).catch(()=>{});
  try{ await deleteToken(getMessaging(fbApp)); }catch(e){}
}
function pushStatusRow(){
  if(!state.secure || !('Notification' in window) || Notification.permission!=='granted') return '';
  const reasons={ 'sw':'تعذّر تشغيل خدمة الإشعارات في هذا المتصفح', 'no-token':'لم يُصدر Firebase رمزاً لهذا الجهاز', 'ios-not-installed':'على الآيفون: ثبّت النظام على الشاشة الرئيسية وافتحه من هناك', 'permission-denied':'قواعد الأمان رفضت تسجيل الجهاز' };
  const msg = pushState==='ok' ? 'هذا الجهاز مسجّل — تصله التنبيهات حتى والنظام مغلق'
    : pushState==='working' ? 'جارٍ تسجيل الجهاز…'
    : pushState==='unsupported' ? (reasons[pushErr]||'هذا المتصفح لا يدعم الإشعارات والنظام مغلق')
    : pushState==='error' ? 'لم يُسجَّل الجهاز: '+esc(reasons[pushErr]||pushErr)
    : 'لم يُسجَّل الجهاز بعد';
  const ok=pushState==='ok';
  return `<li>${ic(ok?'bell-ring':'bell-off')}<span class="grow"><b>الإشعارات والنظام مغلق</b><div class="muted">${msg}</div></span>${ok||pushState==='working'?'':`<button class="btn btn-sm" data-action="push-retry">${ic('refresh-cw')}إعادة المحاولة</button>`}</li>`;
}
async function enableNotifications(){
  if(!('Notification' in window)){ toast('متصفحك لا يدعم الإشعارات','warn'); return; }
  const p=await Notification.requestPermission();
  if(p==='granted'){ registerPush(); toast('تم تفعيل الإشعارات على هذا الجهاز'); notify('تم تفعيل الإشعارات','ستصلك تنبيهات الاستشارات والرسائل الجديدة'); }
  else toast('لم يُمنح إذن الإشعارات — يمكنك تفعيله من إعدادات المتصفح','warn');
  pushBanner(false); renderContent();
}
/* دعوة لمرة واحدة لتفعيل الإشعارات على الأجهزة التي لم تُفعَّل فيها */
function pushBanner(show){
  let el=$('pushBanner');
  const want=show && state.user && state.secure && ('Notification' in window) && Notification.permission==='default' && lsGet('aq_push_dismiss')!=='1';
  if(!want){ if(el) el.remove(); return; }
  if(el) return;
  el=document.createElement('div'); el.id='pushBanner'; el.className='lb-banner no-print'; el.style.bottom='74px';
  el.innerHTML=`${ic('bell-ring')}<span>فعّل الإشعارات لتصلك التنبيهات حتى والنظام مغلق</span><button class="btn btn-sm btn-primary" data-action="enable-notif">تفعيل</button><button class="btn btn-ghost btn-icon btn-sm" data-action="push-dismiss" title="لاحقاً">${ic('x')}</button>`;
  document.body.appendChild(el); refreshIcons();
}
function isMyMessage(m){ if(!state.user) return false; return (m.from||m.fromRole)===state.user.role; }
function computeUnseen(){
  const last=lsGet('aq_seen_msgs_'+state.user.uid)||'';
  state.unseen=state.messages.filter(m=>!isMyMessage(m) && (!last || m.ts>last)).length;
}
function markMessagesSeen(){ lsSet('aq_seen_msgs_'+state.user.uid, nowIso()); state.unseen=0; }
async function entryNotice(){
  if(entryNoticeShown || !state.user) return; entryNoticeShown=true;
  const parts=[];
  if(isConsultant()){
    const k='aq_seen_consult_'+state.user.uid, last=lsGet(k);
    const fresh=live().filter(c=>c.status==='pending' && (!last || (c.assignedAt||c.createdAt)>last));
    lsSet(k, nowIso());
    if(fresh.length) parts.push(`لديك <b>${fresh.length}</b> استشارة جديدة`);
    const ret=live().filter(c=>c.status==='pending' && c.returnedForEdit).length;
    if(ret) parts.push(`<b>${ret}</b> استشارة مسترجعة للتعديل`);
  } else {
    const waiting=live().filter(c=>c.status==='answered').length;
    if(waiting) parts.push(`<b>${waiting}</b> استشارة بانتظار الاعتماد`);
    const late=live().filter(c=>flags(c).late).length;
    if(late) parts.push(`<b>${late}</b> استشارة متأخرة`);
  }
  if(state.unseen>0) parts.push(`<b>${state.unseen}</b> رسالة غير مقروءة`);
  if(!parts.length || modalResolver) return;
  openModal({ icon:'bell-ring', tone:'gold', title:'أهلاً بعودتك، '+actorName(), body:`<p class="sub" style="font-size:15px">${parts.join('<br>')}</p>`, actions:[{label:'متابعة', cls:'btn-primary'}] });
}

/* ===================== NAV / RENDER ===================== */
function navItems(){
  const live_=live();
  const pending=live_.filter(c=>c.status==='pending').length;
  const answered=live_.filter(c=>c.status==='answered').length;
  if(isAdmin()) return [
    {g:'العمل اليومي'},
    {v:'dashboard', l:'لوحة التحكم', i:'layout-dashboard'},
    {v:'list', l:'الاستشارات الجارية', i:'inbox', b:pending},
    {v:'answered', l:'بانتظار الاعتماد', i:'circle-check', b:answered},
    {v:'kanban', l:'لوحة سير العمل', i:'square-kanban'},
    {v:'add', l:'إضافة استشارة', i:'circle-plus'},
    {v:'closed', l:'الأرشيف (المغلقة)', i:'archive'},
    {g:'المتابعة'},
    {v:'reports', l:'التقارير', i:'chart-column'},
    {v:'messages', l:'الرسائل', i:'message-square', b:state.unseen},
    {v:'audit', l:'سجل العمليات', i:'history'},
    {v:'trash', l:'سلة المهملات', i:'trash-2'},
    {v:'settings', l:'الإعدادات', i:'settings'}
  ];
  return [
    {g:'العمل اليومي'},
    {v:'dashboard', l:'لوحة التحكم', i:'layout-dashboard'},
    {v:'list', l:'استشاراتي', i:'inbox', b:pending},
    {v:'answered', l:'تمت الإجابة', i:'circle-check'},
    {v:'closed', l:'الأرشيف', i:'archive'},
    {g:'المتابعة'},
    {v:'reports', l:'تقاريري', i:'chart-column'},
    {v:'messages', l:'الرسائل', i:'message-square', b:state.unseen},
    {v:'settings', l:'حسابي والمقاطع', i:'settings'}
  ];
}
function navHtml(){
  return navItems().map(it=> it.g ? `<div class="nav-group hide-c">${it.g}</div>` :
    `<button class="nav-item ${state.view===it.v||(state.view==='detail'&&it.v==='list')?'active':''}" data-nav="${it.v}" title="${esc(it.l)}">${ic(it.i)}<span class="hide-c">${it.l}</span>${it.b?`<span class="nav-badge">${it.b}</span>`:''}</button>`).join('');
}
const TITLES={ dashboard:['لوحة التحكم',''], list:['الاستشارات الجارية','كل ما لم يُغلق بعد'], answered:['بانتظار الاعتماد','إجابات المستشار الجاهزة للمراجعة'], kanban:['لوحة سير العمل','اسحب البطاقة لنقلها بين المراحل'], add:['إضافة استشارة',''], closed:['الأرشيف','الاستشارات المنشورة والمغلقة'], detail:['تفاصيل الاستشارة',''], reports:['التقارير والإحصائيات',''], messages:['الرسائل','بين الإدارة والمستشار'], audit:['سجل العمليات','كل إجراء موثّق بالوقت والجهاز'], trash:['سلة المهملات',''], settings:['الإعدادات',''] };
function pageTitle(){
  let [t,s]=TITLES[state.view]||['نظام الاستشارات',''];
  if(state.view==='list' && isConsultant()) t='استشاراتي';
  if(state.view==='answered' && isConsultant()){ t='تمت الإجابة'; s='الاستشارات التي أجبت عنها وأُرسلت للإدارة'; }
  if(state.view==='add' && state.editingId) t='تعديل الاستشارة';
  if(state.view==='settings' && isConsultant()) t='حسابي والمقاطع';
  if(state.view==='dashboard') s=new Date().toLocaleDateString('ar-EG-u-nu-latn',{weekday:'long',year:'numeric',month:'long',day:'numeric'});
  return [t,s];
}
function themeNow(){ const t=document.documentElement.getAttribute('data-theme'); if(t) return t; return matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'; }
function brandMark(cls='brand-mark'){ return `<div class="${cls}">${state.settings.logoUrl?`<img src="${esc(state.settings.logoUrl)}" alt="">`:ic('book-open-text','ico-lg')}</div>`; }
function shellHtml(){
  const [t,s]=pageTitle();
  return `<div class="app">
    <aside class="sidebar ${state.sidebarOpen?'open':''} ${state.sidebarCollapsed?'collapsed':''}" id="sidebar">
      <div class="brand">${brandMark()}
        <div class="hide-c" style="min-width:0"><div class="brand-name">نظام الاستشارات</div><div class="brand-sub">مكتب الدكتور عقيل محمد المقطري</div>
          <div class="sync"><span class="sync-dot" id="syncDot"></span><span id="syncLabel"></span><span style="opacity:.6">·</span><span style="opacity:.75">الإصدار 4.5</span></div></div>
      </div>
      <nav class="nav" id="nav">${navHtml()}</nav>
      <div class="sidebar-foot">
        <button class="side-btn collapse-btn" data-action="toggle-collapse" title="طي/توسيع القائمة">${ic('panel-right-close','collapse-ic')}</button>
      </div>
    </aside>
    <div class="scrim ${state.sidebarOpen?'on':''}" data-action="toggle-sidebar"></div>
    <div class="main">
      <header class="topbar">
        <button class="btn btn-ghost btn-icon mobile-toggle" data-action="toggle-sidebar" aria-label="القائمة">${ic('menu')}</button>
        <div style="min-width:0"><div class="page-title" id="pageTitle">${esc(t)}</div><div class="page-sub" id="pageSub">${esc(s)}</div></div>
        <div class="topbar-actions">
          ${isAdmin()?`<button class="btn btn-primary btn-sm no-print" data-nav="add" title="إضافة استشارة">${ic('plus')}<span class="hide-sm">استشارة</span></button>`:''}
          <button class="btn btn-ghost btn-icon" data-action="toggle-theme" title="الوضع الليلي/النهاري" id="themeBtn">${ic(themeNow()==='dark'?'sun':'moon')}</button>
          <div class="user-chip"><span class="avatar">${esc(initials(actorName()))}</span><span class="nm">${esc(actorName())}</span></div>
          <button class="btn btn-ghost btn-icon" data-action="logout" title="تسجيل الخروج">${ic('log-out')}</button>
        </div>
      </header>
      <main class="content" id="content"></main>
    </div>
  </div>`;
}
function updateChrome(){
  const n=$('nav'); if(n) n.innerHTML=navHtml();
  const [t,s]=pageTitle(); if($('pageTitle')) $('pageTitle').textContent=t; if($('pageSub')) $('pageSub').textContent=s;
  updateSyncIndicator();
  const badge = isAdmin() ? live().filter(c=>c.status==='answered').length : live().filter(c=>c.status==='pending').length;
  const total=badge+state.unseen;
  document.title=(total?'('+total+') ':'')+'نظام الاستشارات';
  refreshIcons();
}
function render(){
  const app=$('app');
  if(!state.authReady){ app.innerHTML=`<div class="splash"><div><div class="spinner"></div>جارٍ التحميل…</div></div>`; return; }
  if(!state.user){ app.innerHTML = loginHtml(); refreshIcons(); const f=$('loginUser'); if(f && !f.value) f.focus(); return; }
  app.innerHTML=shellHtml();
  renderContent();
}
function renderContent(quiet){
  const c=$('content'); if(!c) return;
  const views={ dashboard: ()=> isAdmin()?adminDashboard():consultantDashboard(), list:listView, answered:answeredView, kanban:kanbanView, add:addFormView, closed:closedView, detail:detailView, reports:reportsView, messages:messagesView, audit:auditView, trash:trashView, settings:settingsView };
  if(!state.consultsLoaded && ['dashboard','list','answered','kanban','closed','detail','reports','trash'].includes(state.view)){
    c.innerHTML=`<div class="splash" style="min-height:50vh"><div><div class="spinner"></div>جارٍ تحميل الاستشارات…</div></div>`;
  } else {
    const scroll = quiet ? window.scrollY : 0;
    c.innerHTML=(views[state.view]||views.dashboard)();
    if(!quiet){ c.classList.remove('fade-in'); void c.offsetWidth; c.classList.add('fade-in'); }
    else window.scrollTo(0, scroll);
  }
  updateChrome();
  afterRender();
}
function setView(view, extra){
  if($('answerEditor') && editorDirty()){ autosaveNow(); }
  stopAutosave();
  state.view=view; state.editingId=null; state.replyTo=null; state.sidebarOpen=false;
  if(extra) Object.assign(state, extra);
  const sb=$('sidebar'); if(sb) sb.classList.remove('open');
  document.querySelector('.scrim')?.classList.remove('on');
  const warp=pageWarpStart();
  window.scrollTo(0,0);
  renderContent();
  warp && warp();
}
/* انتقال الصفحات: الصفحة القديمة تنثني وتنطوي من زاويتها كاشفة الصفحة الجديدة تحتها.
   خفيف: نسخة من الجزء الظاهر فقط، وتحريك transform وopacity فقط (على كرت الشاشة)، ثم تُحذف. */
let warpLayer=null;
function pageWarpStart(){
  const c=$('content');
  if(!c || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  if(navigator.webdriver && !window.__warpTest) return null;
  if(warpLayer){ warpLayer.remove(); warpLayer=null; }
  const r=c.getBoundingClientRect(), vh=innerHeight;
  if(r.bottom<=0 || r.top>=vh) return null;
  const top=Math.max(r.top,0), h=Math.min(r.bottom,vh)-top;
  const clone=c.cloneNode(true);
  clone.removeAttribute('id'); clone.classList.remove('fade-in');
  clone.querySelectorAll('[id],[data-action],[data-open],[data-nav],[data-id]').forEach(el=>{ el.removeAttribute('id'); delete el.dataset.action; delete el.dataset.open; delete el.dataset.nav; delete el.dataset.id; });
  clone.style.cssText=`margin:0;max-width:none;width:${r.width}px;transform:translateY(${r.top-top}px)`;
  const L=document.createElement('div');
  L.className='page-warp'; L.setAttribute('aria-hidden','true'); L.inert=true;
  L.style.cssText=`top:${top}px;left:${r.left}px;width:${r.width}px;height:${h}px`;
  L.appendChild(clone);
  return ()=>{
    document.body.appendChild(L); warpLayer=L;
    const done=()=>{ L.remove(); if(warpLayer===L) warpLayer=null; };
    L.addEventListener('animationend', done, { once:true });
    setTimeout(done, 900);
  };
}
function afterRender(){
  if(state.view==='detail') initDetail();
  if(state.view==='messages'){ markMessagesSeen(); updateChrome(); const th=$('chatThread'); if(th) th.scrollTop=th.scrollHeight; }
}

/* ===================== AUTH SCREENS ===================== */
function authSide(){
  return `<div class="auth-side">
    <div>${brandMark('auth-mark')}
      <h1>نظام الاستشارات</h1>
      <p>مكتب الدكتور عقيل محمد المقطري — منصة متكاملة لاستقبال الاستشارات والإجابة عنها ومتابعة نشرها.</p></div>
    <div class="auth-feats">
      <span>${ic('shield-check')}صلاحيات منفصلة للإدارة والمستشار</span>
      <span>${ic('refresh-cw')}مزامنة فورية بين جميع الأجهزة، وتعمل مع ضعف الإنترنت</span>
      <span>${ic('hourglass')}متابعة المهلة لكل استشارة لحظة بلحظة</span>
    </div></div>`;
}
function loginStatsHtml(){
  if(!state.pubLoaded) return '';
  const items=(state.pubStats&&state.pubStats.items)||[];
  const pend=items.filter(x=>x.s==='p');
  const hot=pend.filter(x=> x.u || hoursSince(x.t)>=SLA.lateH).length;
  const fresh=pend.length-hot, waiting=items.filter(x=>x.s==='a').length;
  const box=(icon,v,l,cls='')=> v>0 ? `<div class="login-stat ${cls}"><span class="ls-ic">${ic(icon)}</span><span><div class="ls-n">${v}</div><div class="ls-l">${l}</div></span></div>` : '';
  return box('inbox',fresh,'استشارات جديدة')+box('flame',hot,'متأخرة ومستعجلة',hot?'alert':'')+box('user-pen',pend.length,'لم يُجب عنها بعد','tone-slate')+box('circle-check',waiting,'بانتظار الاعتماد','tone-gold');
}
function updateLoginStats(){ const el=$('loginStats'); if(el && !state.user){ el.innerHTML=loginStatsHtml().trim(); refreshIcons(); } }
setInterval(updateLoginStats, 60000);
function mobileBrand(){ return `<div class="auth-mobile-brand">${brandMark('brand-mark')}<div><div style="font-family:var(--font-display);font-size:22px;font-weight:700">نظام الاستشارات</div><div class="muted">مكتب الدكتور عقيل محمد المقطري</div></div></div>`; }
function loginHtml(){
  return `<div class="auth">${authSide()}
    <div class="auth-main"><div class="auth-card">${mobileBrand()}
      <div class="login-stats" id="loginStats">${loginStatsHtml().trim()}</div>
      <h2>تسجيل الدخول</h2><p class="sub">أدخل بيانات حسابك للمتابعة</p>
      ${state.loginError?`<div class="form-error">${ic('circle-alert')}<span>${esc(state.loginError)}</span></div>`:''}
      <div class="field"><label class="lbl" for="loginUser">اسم المستخدم</label>
        <div class="input-ic">${ic('user-round')}<input type="text" id="loginUser" autocomplete="username" autocapitalize="off" spellcheck="false" dir="ltr" style="text-align:right"></div></div>
      <div class="field"><label class="lbl" for="loginPass">كلمة المرور</label>
        <div class="pass-wrap"><input type="password" id="loginPass" autocomplete="current-password" dir="ltr" style="text-align:right"><button type="button" data-action="toggle-pass" data-for="loginPass" aria-label="إظهار كلمة المرور">${ic('eye')}</button></div></div>
      <button class="btn btn-primary" id="loginBtn" data-action="login" style="width:100%;padding:11px;margin-top:6px">${ic('log-in')}دخول</button>
      <button class="btn btn-ghost btn-sm" data-action="forgot-pass" style="width:100%;margin-top:8px">${ic('key-round')}نسيت كلمة المرور؟</button>
      <p class="muted" style="text-align:center;margin-top:18px">يبقى دخولك محفوظاً على هذا الجهاز حتى تسجّل الخروج</p>
    </div></div></div>`;
}
/* ===================== SHARED BLOCKS ===================== */
function kpi(icon,label,n,sub,tone,view,flag){ return `<button class="kpi tone-${tone}" data-action="kpi" data-view="${view}" data-flag="${flag||''}"><span class="kpi-ic">${ic(icon,'ico-lg')}</span><span><div class="kpi-num">${n}</div><div class="kpi-lbl">${label}</div>${sub?`<div class="kpi-sub">${sub}</div>`:''}</span></button>`; }
function metaBits(c){
  const bits=[];
  if(c.askerName) bits.push(`<span>${ic('user-round','ico-sm')}${esc(c.askerName)}</span>`);
  if(c.askerCountry) bits.push(`<span>${ic('map-pin','ico-sm')}${esc(c.askerCountry)}</span>`);
  if(c.askerGender) bits.push(`<span>${esc(c.askerGender)}${c.askerAge?' · '+esc(c.askerAge):''}</span>`);
  bits.push(`<span>${ic('calendar','ico-sm')}${esc(cDate(c))}</span>`);
  if(c.category) bits.push(`<span>${ic('tag','ico-sm')}${esc(c.category)}</span>`);
  return bits.join('');
}
function queueItem(c){
  return `<div class="queue-item ${edgeClass(c)}" data-open="${c.id}">
    <span class="num-badge">${esc(c.number)||'—'}</span>
    <div class="queue-main"><div class="t">${esc(c.subject)||'<span class="muted">بدون عنوان</span>'}</div><div class="meta-line">${metaBits(c)}</div></div>
    <div class="queue-side"><div class="chips">${stageChip(c)}${flagChips(c)}</div>${slaChip(c)}</div>
  </div>`;
}
function queuePanel(list, title, icon, tone, opts={}){
  const max=opts.max||10;
  return `<div class="panel ${list.length?('tone-'+tone):''}">
    <div class="panel-head"><h3>${ic(icon)}${title}</h3>${list.length?`<span class="count ${tone==='primary'?'':tone}">${list.length}</span>`:''}</div>
    <div class="panel-body flush">${list.length ? list.slice(0,max).map(queueItem).join('') + (list.length>max?`<button class="more-link" data-nav="${opts.view||'list'}">عرض الكل (${list.length})</button>`:'') : emptyHtml(opts.emptyIcon||'circle-check', opts.empty||'لا يوجد شيء هنا', opts.emptyDesc||'', 'ok')}</div>
  </div>`;
}
function consultTable(list, opts={}){
  if(!list.length) return emptyHtml(opts.emptyIcon||'inbox', opts.empty||'لا توجد استشارات', opts.emptyDesc||'');
  const actions = (isAdmin() || opts.closed) && !opts.noActions;
  return `<div class="tbl-wrap"><table class="rtable"><thead><tr><th>الرقم</th><th>الموضوع</th><th>السائل</th><th>التاريخ</th><th>الحالة</th><th>${opts.closed?'الإغلاق':'المهلة'}</th>${actions?'<th></th>':''}</tr></thead><tbody>
    ${list.map(c=>`<tr class="clickable ${edgeClass(c)}" data-open="${c.id}">
      <td data-label="الرقم"><span class="num-badge">${esc(c.number)||'—'}</span></td>
      <td data-label="الموضوع"><div class="cell-title" title="${esc(c.subject)}">${esc(c.subject)||'<span class="muted">بدون عنوان</span>'}</div>${c.category?`<div class="cell-sub">${ic('tag','ico-sm')}${esc(c.category)}</div>`:''}</td>
      <td data-label="السائل">${esc(c.askerName)||'—'}${c.askerCountry?`<div class="cell-sub">${esc(c.askerCountry)}</div>`:''}</td>
      <td data-label="التاريخ">${esc(cDate(c))}</td>
      <td data-label="الحالة"><div class="chips">${stageChip(c)}${flagChips(c)}</div></td>
      <td data-label="${opts.closed?'الإغلاق':'المهلة'}">${opts.closed ? `<span class="sla done">${ic('lock','ico-sm')}${fmtDate(c.closedAt||c.publishedAt)}</span>` : slaChip(c)}</td>
      ${actions?`<td data-label="" class="actions">${opts.closed?`<button class="btn btn-ghost btn-icon btn-sm" data-action="print-row" data-id="${c.id}" title="طباعة">${ic('printer')}</button><button class="btn btn-ghost btn-icon btn-sm" data-action="pdf-row" data-id="${c.id}" title="حفظ PDF">${ic('file-text')}</button>`:''}${isAdmin()?`<button class="btn btn-ghost btn-icon btn-sm" data-action="edit-row" data-id="${c.id}" title="تعديل">${ic('pencil')}</button><button class="btn btn-ghost btn-icon btn-sm" data-action="delete-row" data-id="${c.id}" title="نقل إلى سلة المهملات">${ic('trash-2')}</button>`:''}</td>`:''}
    </tr>`).join('')}</tbody></table></div>`;
}
function refreshSla(){
  document.querySelectorAll('[data-sla]').forEach(el=>{
    const c=state.consultations.find(x=>x.id===el.dataset.sla); if(!c) return;
    const s=slaInfo(c); if(!s) return;
    el.className='sla '+s.kind; const t=el.querySelector('.sla-t'); if(t) t.textContent=s.text;
  });
  const big=$('slaBig'); if(big){ const c=current(); if(c){ const s=slaInfo(c); if(s){ big.className='sla-big '+s.kind; const t=big.querySelector('.t'); if(t) t.textContent=s.long; } } }
}
setInterval(()=>{ if(state.user) refreshSla(); }, 60000);

/* ===================== DASHBOARDS ===================== */
function perfStats(list){
  const done=list.filter(c=>c.answeredAt && c.status!=='declined' && (c.assignedAt||c.createdAt));
  const hrs=done.map(c=>hoursBetween(c.assignedAt||c.createdAt, c.answeredAt)).filter(h=>h!=null && h>=0);
  const avg=hrs.length ? hrs.reduce((a,b)=>a+b,0)/hrs.length : null;
  const onTime=hrs.filter(h=>h<=SLA.lateH).length;
  return { avgH:avg, compliance: hrs.length ? Math.round(onTime/hrs.length*100) : null, count:hrs.length };
}
function adminDashboard(){
  const all=live();
  const pend=all.filter(c=>c.status==='pending');
  const late=pend.filter(c=>flags(c).late), urgent=pend.filter(c=>flags(c).urgent);
  const answered=all.filter(c=>c.status==='answered').sort(byDesc('answeredAt'));
  const toPub=all.filter(c=>c.status==='to_publish').sort(byDesc('approvedAt'));
  const declined=all.filter(c=>c.status==='declined' && !c.closedAt);
  const mk=monthKey(nowIso());
  const pubMonth=all.filter(c=>c.status==='published' && (c.publishedAt||c.closedAt) && monthKey(c.publishedAt||c.closedAt)===mk).length;
  const p=perfStats(all);
  const months=lastMonths(6);
  return `${!state.secure?`<div class="notice warn">${ic('shield-alert')}<span><b>الدخول الآمن غير مفعّل بعد.</b> ${state.authMissing?'يحتاج تفعيل خدمة الدخول في Firebase — التفاصيل في صفحة الإعدادات.':'سجّل الخروج والدخول مرة واحدة لتفعيله.'}</span></div>`:''}
    <div class="kpis">
      ${kpi('inbox','لدى المستشار',pend.length,'لم يُجب عنها بعد','primary','list','')}
      ${kpi('alarm-clock','متأخرة',late.length,'تجاوزت '+SLA.lateH+' ساعة','warn','list','late')}
      ${kpi('flame','مستعجلة',urgent.length,'يدوياً أو بعد '+SLA.autoUrgentH+' ساعة','danger','list','urgent')}
      ${kpi('circle-check','بانتظار الاعتماد',answered.length,'أجاب عنها المستشار','gold','answered','')}
      ${kpi('globe','للنشر',toPub.length,'أُرسلت للتدقيق','slate','kanban','')}
      ${kpi('badge-check','نُشرت هذا الشهر',pubMonth,monthLabel(mk),'ok','closed','')}
    </div>
    ${answered.length?`<div class="panel tone-gold"><div class="panel-head"><h3>${ic('circle-check')}بانتظار الاعتماد</h3><span class="count gold">${answered.length}</span><span class="spacer"></span><button class="btn btn-sm btn-ghost" data-nav="answered">عرض الكل ${ic('arrow-left','ico-sm')}</button></div><div class="panel-body flush">${consultTable(answered.slice(0,6),{noActions:true})}</div></div>`:''}
    ${queuePanel(sortByUrgency(pend), 'لدى المستشار — مرتّبة حسب الأولوية', 'list-checks', late.length?'warn':'primary', {empty:'لا توجد استشارات مفتوحة', emptyDesc:'كل الاستشارات تمت الإجابة عنها'})}
    ${(toPub.length||declined.length)?`<div class="grid-2">
      <div class="panel"><div class="panel-head"><h3>${ic('globe')}للنشر</h3>${toPub.length?`<span class="count">${toPub.length}</span>`:''}</div><div class="panel-body flush">${toPub.length?toPub.slice(0,6).map(queueItem).join(''):emptyHtml('globe','لا شيء بانتظار النشر')}</div></div>
      <div class="panel"><div class="panel-head"><h3>${ic('ban')}اعتذارات تحتاج قراراً</h3>${declined.length?`<span class="count">${declined.length}</span>`:''}</div><div class="panel-body flush">${declined.length?declined.slice(0,6).map(queueItem).join(''):emptyHtml('ban','لا توجد اعتذارات')}</div></div>
    </div>`:''}
    <div class="grid-2">
      <div class="panel"><div class="panel-head"><h3>${ic('activity')}مؤشرات الأداء</h3></div><div class="panel-body"><div class="kv-list">
        <div class="kv-row"><span class="k">متوسط زمن الإجابة</span><span class="v">${p.avgH!=null?fmtDur(p.avgH):'—'}</span></div>
        <div class="kv-row"><span class="k">الالتزام بالمهلة (خلال ${SLA.lateH} ساعة)</span><span class="v">${p.compliance!=null?p.compliance+'%':'—'}</span></div>
        <div class="kv-row"><span class="k">إجمالي الاستشارات</span><span class="v">${all.length}</span></div>
        <div class="kv-row"><span class="k">المستشار${activeConsultants().length>1?'ون':''}</span><span class="v">${esc(activeConsultants().map(u=>u.name).join('، ')||'لم يُنشأ حساب بعد')}</span></div>
        <div class="kv-row"><span class="k">ميثاق المهلة</span><span class="v" style="font-weight:500;font-size:12.5px">متأخرة بعد ${SLA.lateH} س · مستعجلة بعد ${SLA.autoUrgentH} س · حرجة بعد ${SLA.criticalH} س</span></div>
      </div></div></div>
      <div class="panel"><div class="panel-head"><h3>${ic('chart-column')}الوارد والمنشور — آخر 6 أشهر</h3></div><div class="panel-body">${monthlyBars(all, months)}</div></div>
    </div>`;
}
function consultantDashboard(){
  const mine=live();
  const pend=mine.filter(c=>c.status==='pending');
  const fresh=pend.filter(c=>!c.openedAt), late=pend.filter(c=>flags(c).late), urgent=pend.filter(c=>flags(c).urgent), returned=pend.filter(c=>c.returnedForEdit);
  const mk=monthKey(nowIso());
  const answeredMonth=mine.filter(c=>c.answeredAt && monthKey(c.answeredAt)===mk && c.status!=='declined').length;
  const p=perfStats(mine.filter(c=>c.answeredAt && monthKey(c.answeredAt)===mk));
  const hour=new Date().getHours();
  const greet= hour<12 ? 'صباح الخير' : 'مساء الخير';
  return `
    <div class="welcome"><span class="avatar" style="width:46px;height:46px;font-size:17px;flex-basis:46px">${esc(initials(actorName()))}</span>
      <div><h2>${greet}، ${esc(actorName())}</h2><p>${pend.length ? `لديك <b>${pend.length}</b> استشارة بانتظار إجابتك${late.length?`، منها <b style="color:var(--warn)">${late.length}</b> متأخرة`:''}.` : 'لا توجد استشارات بانتظارك — بارك الله في جهدك.'}</p></div></div>
    <div class="kpis">
      ${kpi('inbox','جديدة',fresh.length,'لم تُفتح بعد','primary','list','new')}
      ${kpi('alarm-clock','متأخرة',late.length,'تجاوزت '+SLA.lateH+' ساعة','warn','list','late')}
      ${kpi('flame','مستعجلة',urgent.length,'تحتاج أولوية','danger','list','urgent')}
      ${kpi('undo-2','مسترجعة للتعديل',returned.length,'ملاحظات من الإدارة','gold','list','returned')}
      ${kpi('badge-check','أجبت هذا الشهر',answeredMonth,p.avgH!=null?'متوسط '+fmtDur(p.avgH):monthLabel(mk),'ok','answered','')}
    </div>
    ${queuePanel(sortByUrgency(pend), 'ابدأ بهذه — مرتّبة حسب الأولوية', 'list-checks', late.length?'warn':'primary', {max:15, empty:'لا توجد استشارات بانتظارك', emptyDesc:'ستصلك الاستشارات الجديدة هنا فور إضافتها'})}`;
}
function lastMonths(n){ const out=[]; const d=new Date(); d.setDate(1); for(let i=n-1;i>=0;i--){ const x=new Date(d.getFullYear(), d.getMonth()-i, 1); out.push(x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')); } return out; }
function monthlyBars(list, months){
  const rec=months.map(m=>list.filter(c=>monthKey(c.createdAt||cDate(c))===m).length);
  const pub=months.map(m=>list.filter(c=>c.status==='published' && (c.publishedAt||c.closedAt) && monthKey(c.publishedAt||c.closedAt)===m).length);
  const max=Math.max(1,...rec,...pub);
  return `<div class="vbars">${months.map((m,i)=>`<div class="vbar"><div class="pair">
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;flex:1"><span class="v">${rec[i]||''}</span><div class="b" style="height:${rec[i]/max*82}%"></div></div>
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;flex:1"><span class="v">${pub[i]||''}</span><div class="b alt" style="height:${pub[i]/max*82}%"></div></div>
    </div><span class="x">${monthLabel(m,true)}</span></div>`).join('')}</div>
    <div class="legend"><span><i style="background:var(--primary)"></i>الوارد</span><span><i style="background:var(--gold)"></i>المنشور</span></div>`;
}

/* ===================== LISTS ===================== */
function filteredOpen(){
  let list=live().filter(c=>!isClosed(c) && c.status!=='answered');
  const f=state.filters;
  if(f.q){ const q=normAr(f.q.trim()); list=list.filter(c=>[c.number,c.subject,c.askerName,c.question].some(v=>normAr(v||'').includes(q))); }
  if(f.stage) list=list.filter(c=> f.stage==='new' ? stageKey(c)==='new' : f.stage==='pending' ? stageKey(c)==='pending' : c.status===f.stage);
  if(f.flag) list=list.filter(c=>{ const fl=flags(c); return f.flag==='late'?fl.late : f.flag==='urgent'?fl.urgent : f.flag==='critical'?fl.critical : f.flag==='returned'?(c.returnedForEdit&&c.status==='pending') : f.flag==='new'?stageKey(c)==='new' : true; });
  return sortByUrgency(list);
}
function listView(){
  const f=state.filters;
  const stages=[['','كل المراحل'],['new','جديدة'],['pending','قيد الإجابة'],['to_publish','للنشر'],['declined','اعتذار']];
  const flagsOpts=[['','كل الوسوم'],['late','متأخرة'],['urgent','مستعجلة'],['critical','حرجة'],['returned','مسترجعة للتعديل']];
  const list=filteredOpen();
  return `
    <div class="searchbar">
      <div class="field grow"><label class="lbl">بحث</label><div class="input-ic">${ic('search')}<input type="search" id="fq" value="${esc(f.q)}" placeholder="رقم الاستشارة، العنوان، اسم السائل، أو نص السؤال…"></div></div>
      <div class="field"><label class="lbl">المرحلة</label><select id="fstage">${stages.map(([v,l])=>`<option value="${v}" ${f.stage===v?'selected':''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label class="lbl">الوسم</label><select id="fflag">${flagsOpts.map(([v,l])=>`<option value="${v}" ${f.flag===v?'selected':''}>${l}</option>`).join('')}</select></div>
      ${isAdmin()?`<div class="field"><button class="btn" data-action="open-audit-check">${ic('scan-search')}تدقيق الأرقام</button></div>`:''}
    </div>
    <div class="panel"><div class="panel-body flush" id="listBody">${consultTable(list,{empty:'لا توجد نتائج مطابقة', emptyIcon:'search-x'})}</div></div>`;
}
function refreshListBody(){ const b=$('listBody'); if(!b) return; b.innerHTML=consultTable(filteredOpen(),{empty:'لا توجد نتائج مطابقة', emptyIcon:'search-x'}); refreshIcons(); }
function answeredView(){
  const list=live().filter(c=>c.status==='answered').sort(byDesc('answeredAt'));
  return `<div class="panel ${list.length?'tone-gold':''}"><div class="panel-head"><h3>${ic('circle-check')}${isAdmin()?'بانتظار الاعتماد':'تمت الإجابة'}</h3>${list.length?`<span class="count gold">${list.length}</span>`:''}</div>
    <div class="panel-body flush">${consultTable(list,{empty: isAdmin()?'لا توجد إجابات بانتظار الاعتماد':'لا توجد استشارات أجبت عنها حالياً', emptyIcon:'circle-check'})}</div></div>`;
}
function closedList(){
  let all=live().filter(isClosed).sort((a,b)=> new Date(b.closedAt||b.publishedAt||0)-new Date(a.closedAt||a.publishedAt||0));
  const q=normAr((state.closedQ||'').trim());
  if(q) all=all.filter(c=>[c.number,c.subject,c.askerName,c.question].some(v=>normAr(v||'').includes(q)));
  return all;
}
function closedView(){
  const list=closedList();
  return `<div class="searchbar"><div class="field grow"><label class="lbl">بحث في الأرشيف</label><div class="input-ic">${ic('search')}<input type="search" id="closedQ" value="${esc(state.closedQ)}" placeholder="رقم الاستشارة، العنوان، اسم السائل، أو نص السؤال…"></div></div></div>
    <div class="panel"><div class="panel-head"><h3>${ic('archive')}الأرشيف</h3><span class="count" id="closedCount">${list.length}</span></div><div class="panel-body flush" id="closedBody">${closedBodyHtml(list)}</div></div>`;
}
function closedBodyHtml(list){
  const shown=list.slice(0,state.closedLimit);
  return consultTable(shown,{closed:true, empty: state.closedQ?'لا توجد نتائج مطابقة':'لا توجد استشارات مغلقة بعد', emptyIcon:'archive'}) + (list.length>shown.length?`<button class="more-link" data-action="closed-more">عرض المزيد (${list.length-shown.length} متبقية)</button>`:'');
}
function refreshClosedBody(){ const b=$('closedBody'); if(!b) return; const list=closedList(); b.innerHTML=closedBodyHtml(list); const cc=$('closedCount'); if(cc) cc.textContent=list.length; refreshIcons(); }
function trashView(){
  const list=state.consultations.filter(c=>c.deleted).sort((a,b)=>new Date(b.deletedAt||0)-new Date(a.deletedAt||0));
  return `<div class="notice">${ic('info')}<span>الاستشارات المحذوفة تبقى هنا حتى تسترجعها أو تحذفها نهائياً.</span></div>
    <div class="panel"><div class="panel-head"><h3>${ic('trash-2')}سلة المهملات</h3>${list.length?`<span class="count">${list.length}</span>`:''}</div><div class="panel-body flush">
    ${list.length?`<div class="tbl-wrap"><table class="rtable"><thead><tr><th>الرقم</th><th>الموضوع</th><th>تاريخ الحذف</th><th>بواسطة</th><th></th></tr></thead><tbody>
      ${list.map(c=>`<tr><td data-label="الرقم"><span class="num-badge">${esc(c.number)||'—'}</span></td><td data-label="الموضوع"><div class="cell-title" title="${esc(c.subject)}">${esc(c.subject)||'—'}</div></td><td data-label="تاريخ الحذف">${fmtDateTime(c.deletedAt)}</td><td data-label="بواسطة">${esc(c.deletedBy)||'—'}</td>
      <td data-label="" class="actions"><button class="btn btn-sm btn-outline" data-action="restore" data-id="${c.id}">${ic('rotate-ccw')}استرجاع</button> <button class="btn btn-sm btn-danger" data-action="perma-delete" data-id="${c.id}">${ic('trash-2')}حذف نهائي</button></td></tr>`).join('')}
    </tbody></table></div>`:emptyHtml('trash-2','سلة المهملات فارغة')}</div></div>`;
}

/* ===================== KANBAN ===================== */
const KCOLS=[
  {key:'pending', title:'قيد الإجابة', icon:'pen-line', f:c=>c.status==='pending'},
  {key:'answered', title:'بانتظار الاعتماد', icon:'circle-check', f:c=>c.status==='answered'},
  {key:'to_publish', title:'للنشر', icon:'globe', f:c=>c.status==='to_publish'},
  {key:'published', title:'منشورة (الأحدث)', icon:'badge-check', f:c=>c.status==='published', limit:15},
  {key:'declined', title:'اعتذار', icon:'ban', f:c=>c.status==='declined' && !c.closedAt}
];
const TRANSITIONS={
  'answered>to_publish': c=>approveAnswer(c),
  'answered>published': c=>publishConsult(c,true),
  'to_publish>published': c=>publishConsult(c),
  'to_publish>answered': c=>updateConsult(c,{status:'answered',approvedAt:null},'أُعيدت إلى مرحلة بانتظار الاعتماد').then(r=>afterCommit(r,'أُعيدت إلى بانتظار الاعتماد')),
  'answered>pending': c=>returnForEdit(c),
  'declined>pending': c=>reopenDeclined(c),
  'published>pending': c=>reopenClosed(c)
};
function kanbanView(){
  const all=live();
  return `<div class="notice">${ic('mouse-pointer-click')}<span>اسحب البطاقة إلى العمود التالي لنقلها: اعتماد ← نشر، أو إرجاع للتعديل. اضغط على البطاقة لفتح التفاصيل.</span></div>
  <div class="kanban">${KCOLS.map(col=>{
    let items=all.filter(col.f);
    items = col.key==='pending' ? sortByUrgency(items) : items.sort(byDesc('updatedAt'));
    if(col.limit) items=items.slice(0,col.limit);
    return `<div class="kcol" data-col="${col.key}"><div class="kcol-head">${ic(col.icon)}${col.title}<span class="spacer"></span><span class="count">${items.length}</span></div>
      <div class="kcol-body">${items.map(c=>`<div class="kcard ${edgeClass(c)}" draggable="true" data-card="${c.id}" data-open="${c.id}">
        <div class="chips"><span class="num-badge">${esc(c.number)||'—'}</span>${flagChips(c)}</div>
        <div class="t">${esc(c.subject)||'بدون عنوان'}</div>
        <div class="meta-line">${c.askerName?`<span>${ic('user-round','ico-sm')}${esc(c.askerName)}</span>`:''}${slaInfo(c)?slaChip(c):`<span>${ic('calendar','ico-sm')}${fmtDate(c.updatedAt||c.createdAt)}</span>`}</div>
      </div>`).join('') || `<div class="muted" style="text-align:center;padding:20px">فارغ</div>`}</div></div>`;
  }).join('')}</div>`;
}
let dragId=null;
document.addEventListener('dragstart', e=>{
  const card=e.target.closest && e.target.closest('[data-card]'); if(!card) return;
  dragId=card.dataset.card; card.classList.add('dragging'); e.dataTransfer.effectAllowed='move';
  try{ e.dataTransfer.setData('text/plain', dragId); }catch(_){}
  const c=state.consultations.find(x=>x.id===dragId);
  document.querySelectorAll('.kcol').forEach(col=>{ if(col.dataset.col===c.status) return; col.classList.add(TRANSITIONS[c.status+'>'+col.dataset.col]?'drop-ok':'drop-no'); });
});
document.addEventListener('dragend', ()=>{ dragId=null; document.querySelectorAll('.kcol').forEach(c=>c.classList.remove('drop-ok','drop-no')); document.querySelectorAll('.dragging').forEach(c=>c.classList.remove('dragging')); });
document.addEventListener('dragover', e=>{ const col=e.target.closest && e.target.closest('.kcol.drop-ok'); if(col) e.preventDefault(); });
document.addEventListener('drop', e=>{
  const col=e.target.closest && e.target.closest('.kcol'); if(!col||!dragId) return;
  e.preventDefault();
  const c=state.consultations.find(x=>x.id===dragId); if(!c) return;
  const fn=TRANSITIONS[c.status+'>'+col.dataset.col];
  if(fn) fn(c); else if(c.status!==col.dataset.col) toast('هذا الانتقال غير مسموح — افتح الاستشارة لاتخاذ الإجراء المناسب','warn');
});

/* ===================== ADD / EDIT ===================== */
function addFormView(){
  const e=state.editingId ? state.consultations.find(x=>x.id===state.editingId) : null;
  const cons=activeConsultants();
  const defUid = e ? (e.assignedUid||'') : (cons.length===1 ? cons[0].uid : '');
  const v=(k,d='')=> e ? esc(e[k]||'') : d;
  return `
  ${!e?`<div class="panel paste-panel"><div class="panel-head"><h3>${ic('clipboard-paste')}لصق تلقائي</h3><span class="muted">الصق نص الاستشارة كما هو من الموقع وستُعبّأ الحقول تلقائياً</span></div>
    <div class="panel-body"><textarea id="f_rawpaste" placeholder="الصق هنا كامل نص الاستشارة المنسوخ من الموقع…" style="min-height:110px"></textarea>
      <div class="btn-row" style="margin-top:10px"><button class="btn btn-gold btn-sm" data-action="parse-paste">${ic('wand-sparkles')}تحليل وتعبئة الحقول</button><span class="muted">أو تتم التعبئة تلقائياً فور اللصق</span></div></div></div>`:''}
  <div class="panel"><div class="panel-head"><h3>${ic('file-text')}${e?'تعديل بيانات الاستشارة':'بيانات الاستشارة'}</h3></div><div class="panel-body">
    <div class="form-grid">
      <div class="field"><label class="lbl">رقم الاستشارة</label><input type="text" id="f_number" value="${v('number')}" maxlength="20" dir="ltr" style="text-align:right" placeholder="مثال: 2578293"><div id="dupWarn" class="muted hidden" style="color:var(--danger);margin-top:4px"></div></div>
      <div class="field"><label class="lbl">تاريخ الاستشارة</label><input type="date" id="f_date" value="${e?esc(e.date||''):todayStr()}"></div>
      <div class="field"><label class="lbl">التصنيف</label><select id="f_category"><option value="">— اختر —</option>${CATEGORIES.map(x=>`<option ${e&&e.category===x?'selected':''}>${x}</option>`).join('')}</select></div>
      <div class="field"><label class="lbl">المصدر</label><select id="f_source"><option value="">— اختر —</option>${SOURCES.map(x=>`<option ${(e?e.source===x:x==='الموقع الرسمي')?'selected':''}>${x}</option>`).join('')}</select></div>
    </div>
    <div class="form-grid">
      <div class="field"><label class="lbl">اسم السائل</label><input type="text" id="f_asker" value="${v('askerName')}" maxlength="${LIM.asker}"></div>
      <div class="field"><label class="lbl">البلد</label><input type="text" id="f_country" value="${v('askerCountry')}" maxlength="${LIM.country}"></div>
      <div class="field"><label class="lbl">الجنس</label><input type="text" id="f_gender" value="${v('askerGender')}" list="genderList"><datalist id="genderList"><option>ذكر</option><option>أنثى</option></datalist></div>
      <div class="field"><label class="lbl">العمر</label><input type="text" id="f_age" value="${v('askerAge')}" maxlength="3" inputmode="numeric" placeholder="مثال: 30"></div>
      <div class="field"><label class="lbl">الحالة الاجتماعية</label><input type="text" id="f_marital" value="${v('askerMarital')}" list="maritalList"><datalist id="maritalList"><option>أعزب</option><option>عزباء</option><option>متزوج</option><option>متزوجة</option><option>مطلق</option><option>مطلقة</option><option>أرمل</option><option>أرملة</option></datalist></div>
    </div>
    <div class="field"><label class="lbl">عنوان الاستشارة</label><input type="text" id="f_subject" value="${v('subject')}" maxlength="${LIM.subject}"></div>
    <div class="field"><label class="lbl">نص السؤال</label><textarea id="f_question" maxlength="${LIM.question}" style="min-height:180px;font-family:var(--font-text);font-size:18px">${v('question')}</textarea></div>
    <div class="field"><label class="lbl">الأولوية</label><div class="radio-cards">
      <label class="radio-card"><input type="radio" name="priority" value="عادي" ${(!e||e.priority!=='مستعجل')?'checked':''}><span><span class="t">${ic('circle','ico-sm')}عادية</span><span class="d">تصبح متأخرة بعد ${SLA.lateH} ساعة، ومستعجلة تلقائياً بعد ${SLA.autoUrgentH} ساعة</span></span></label>
      <label class="radio-card"><input type="radio" name="priority" value="مستعجل" ${e&&e.priority==='مستعجل'?'checked':''}><span><span class="t" style="color:var(--danger)">${ic('flame','ico-sm')}مستعجلة</span><span class="d">تظهر في أعلى قائمة المستشار، وتصبح متأخرة بعد ${SLA.lateH} ساعة</span></span></label>
    </div></div>
    <div class="field"><label class="lbl">ملاحظات الإدارة</label><textarea id="f_notes" maxlength="${LIM.notes}" placeholder="ملاحظات داخلية">${v('internalNotes')}</textarea>
      <label class="check-line" style="margin-top:8px"><input type="checkbox" id="f_shownotes" ${e&&e.showNotesToConsultant?'checked':''}>إظهار هذه الملاحظة للمستشار</label></div>
    <div class="btn-row" style="margin-top:6px">
      <button class="btn btn-primary" data-action="save-consult">${ic(e?'save':'send')}${e?'حفظ التعديلات':'حفظ وإرسال إلى المستشار'}</button>
      <button class="btn btn-ghost" data-action="cancel-add">إلغاء</button>
    </div>
  </div></div>`;
}
function parseConsultationPaste(text){
  const t=String(text||'').replace(/\r/g,'');
  const r={number:'',asker:'',country:'',gender:'',age:'',marital:'',subject:'',question:''};
  if(!t.trim()) return r;
  const lines=t.split('\n').map(l=>l.trim()).filter(Boolean);
  const nm=t.match(/رقم\s*ال[إا]?\s*ستشارة[^\d]{0,10}(\d{3,})/); if(nm) r.number=nm[1];
  const find=(pat)=>{ const re=new RegExp('^(?:'+pat+')[؟]?$'); for(let i=0;i<lines.length;i++){ const L=lines[i]; const sep=L.includes(':')?':':(L.includes('：')?'：':null); if(!sep) continue; const k=L.indexOf(sep); const a=L.slice(0,k).trim(), b=L.slice(k+1).trim(); if(re.test(a)) return {i,v:b}; if(re.test(b)) return {i,v:a}; } return null; };
  const bare=(pat)=>{ const re=new RegExp('^(?:'+pat+')[؟]?$'); for(let i=0;i<lines.length;i++){ if(re.test(lines[i].replace(/[:：]/g,'').trim())) return i; } return -1; };
  const set=(k,p)=>{ const m=find(p); if(m) r[k]=m.v; };
  set('asker','السائل'); set('country','البلد'); set('gender','الجنس'); set('age','العمر'); set('marital','الحالة\\s*ال[إا]جتماعية'); set('subject','العنوان');
  let qs=-1, first='';
  const q=find('السؤال'); if(q){ qs=q.i; first=q.v; } else qs=bare('السؤال');
  if(qs!==-1){ const out=[]; if(first) out.push(first); for(let i=qs+1;i<lines.length;i++){ if(/^(الإجابة|الاجابة)$/.test(lines[i].replace(/[:：]/g,'').trim())) break; out.push(lines[i]); } r.question=out.join('\n').trim(); }
  return r;
}
function applyPastedData(){
  const raw=$('f_rawpaste'); if(!raw) return;
  if(!raw.value.trim()){ toast('الصق نص الاستشارة أولاً','warn'); return; }
  const p=parseConsultationPaste(raw.value);
  const map={number:'f_number',asker:'f_asker',country:'f_country',gender:'f_gender',age:'f_age',marital:'f_marital',subject:'f_subject',question:'f_question'};
  let n=0;
  Object.entries(map).forEach(([k,id])=>{ const el=$(id); if(el && p[k]){ el.value=p[k]; n++; } });
  checkDup();
  toast(n?('تمت تعبئة '+n+' حقلاً — يرجى المراجعة'):'لم يتم التعرف على حقول في النص', n?'ok':'warn');
}
function checkDup(){
  const el=$('f_number'), w=$('dupWarn'); if(!el||!w) return null;
  const n=el.value.trim();
  const d= n && state.consultations.find(x=>(x.number||'').trim()===n && x.id!==state.editingId);
  if(d){ w.textContent='هذا الرقم مسجّل مسبقاً'+(d.deleted?' (في سلة المهملات)':' — '+stageLabel(d)); w.classList.remove('hidden'); } else w.classList.add('hidden');
  return d;
}
async function saveConsult(){
  const g=id=>($(id)?.value||'').trim();
  const fields={ number:g('f_number'), date:g('f_date')||todayStr(), askerName:g('f_asker'), askerCountry:g('f_country'), askerGender:g('f_gender'), askerAge:g('f_age'), askerMarital:g('f_marital'), subject:g('f_subject'), question:g('f_question'), category:g('f_category'), source:g('f_source'), internalNotes:g('f_notes'), showNotesToConsultant:!!$('f_shownotes')?.checked, priority:(document.querySelector('input[name=priority]:checked')||{}).value||'عادي' };
  if(!fields.subject && !fields.question){ toast('أدخل عنوان الاستشارة أو نص السؤال على الأقل','warn'); return; }
  const bad=fieldProblem(fields); if(bad){ toast(bad,'warn'); return; }
  if(checkDup()){ toast('رقم الاستشارة '+fields.number+' مسجّل مسبقاً — تحقق من الرقم','warn'); return; }
  if(state.editingId){
    const c=state.consultations.find(x=>x.id===state.editingId); if(!c) return;
    const id=c.id;
    setView('detail',{detailId:id});
    const r=await updateConsult(c, fields, 'تم تعديل بيانات الاستشارة');
    afterCommit(r,'تم حفظ التعديلات'); logAudit('تعديل استشارة رقم '+num(c));
    return;
  }
  const id='c_'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
  const ts=nowIso();
  const an = state.profiles.consultant.name;
  const data={ id, ...fields, status:'pending', assignedTo:[an], images:[], createdAt:ts, assignedAt:ts, updatedAt:ts, createdBy:state.user.role, entity:'', beneficiary:'', satisfactionRating:0,
    answer:'', draftAnswer:'', apologyReason:'', returnFeedback:'', returnedForEdit:false, openedAt:null, answeredAt:null, approvedAt:null, publishedAt:null, closedAt:null,
    notesThread:[], answerVersions:[], history:[{ ts, actor:actorName(), action:'تم إنشاء الاستشارة وإرسالها'+(an?' إلى '+an:'') }] };
  setView('list');
  const r=await enqueue({ k:'c', create: legacyFields(data) });
  afterCommit(r,'تم حفظ الاستشارة وإرسالها');
  logAudit('إنشاء استشارة رقم '+(fields.number||id));
}

/* ===================== SIMILAR CONSULTATIONS ===================== */
const STOP_RAW='من في على إلى الى عن أن ان إن لا ما هل هو هي أنا انا كان كانت مع هذا هذه ذلك تلك التي الذي الذين ثم أو او لم لن قد كل بعد قبل عند حتى لكن لكنه أنه انه لي له لها لهم بي به بها يا جزاكم خيرا السلام عليكم ورحمة وبركاته شيخ شيخنا فضيلة سؤالي أريد اريد أنني انني عندي جدا كثيرا أيضا ايضا فقط حيث بين نحن هم أي اي إذا اذا كيف لماذا متى أين اين وهو وهي فيه فيها منه منها عليه عليها اني إني لقد كنت أنت انت أصبح اصبح صار يعني ولكن لكني وقد وأنا وانا الآن الان أحيانا دائما شيء أمر حال اليوم سنة سنوات أشعر اشعر';
let STOP=null;
function normAr(s){ return String(s||'').replace(/[ً-ٰٟـ]/g,'').replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ؤ/g,'و').replace(/ئ/g,'ي').toLowerCase(); }
function tokens(s){
  if(!STOP) STOP=new Set(STOP_RAW.split(/\s+/).map(normAr));
  return normAr(s).split(/[^ء-يa-z0-9]+/).map(w=>w.replace(/^(وال|بال|كال|فال|لل|ال)/,'')).filter(w=>w.length>2 && !STOP.has(w));
}
const tokCache=new Map();
function docTokens(c){
  const key=c.id+'|'+(c.updatedAt||'');
  if(tokCache.has(key)) return tokCache.get(key);
  const subj=new Set(tokens(c.subject)), all=new Set([...subj, ...tokens(c.question)]);
  const v={subj, all}; tokCache.set(key,v); return v;
}
function similarTo(c, k=3){
  const pool=state.consultations.filter(x=>x.id!==c.id && !x.deleted && x.answer && ['answered','to_publish','published'].includes(x.status));
  if(!pool.length) return [];
  const me=docTokens(c); if(!me.all.size) return [];
  const df=new Map(); pool.forEach(x=>docTokens(x).all.forEach(t=>df.set(t,(df.get(t)||0)+1)));
  const N=pool.length;
  const idf=t=>Math.log(1+N/(1+(df.get(t)||0)));
  let maxSelf=0; me.all.forEach(t=>maxSelf+=idf(t)*(me.subj.has(t)?2:1));
  return pool.map(x=>{ const o=docTokens(x); let s=0; me.all.forEach(t=>{ if(o.all.has(t)) s+=idf(t)*((me.subj.has(t)||o.subj.has(t))?2:1); }); return {c:x, score:s/(maxSelf||1)}; })
    .filter(r=>r.score>=0.12).sort((a,b)=>b.score-a.score).slice(0,k);
}

/* ===================== DETAIL ===================== */
function detailView(){
  const c=current();
  if(!c) return emptyHtml('file-question','تعذّر العثور على الاستشارة','ربما حُذفت أو نُقلت');
  const admin=isAdmin();
  const canAct = isConsultant() && isMine(c) && c.status==='pending';
  const canReview = admin && c.status==='answered';
  const meta=[['رقم الاستشارة',`<span class="num-badge">${esc(c.number)||'—'}</span>`,'hash'],['تاريخ الاستشارة',esc(cDate(c)),'calendar'],['السائل',esc(c.askerName)||'—','user-round'],['البلد',esc(c.askerCountry)||'—','map-pin'],['الجنس',esc(c.askerGender)||'—','users'],['العمر',esc(c.askerAge)||'—','cake'],['الحالة الاجتماعية',esc(c.askerMarital)||'—','heart'],['التصنيف',esc(c.category)||'—','tag'],['الأولوية',c.priority==='مستعجل'?'<span style="color:var(--danger)">مستعجلة</span>':'عادية','flag'],['المستشار',esc(assignedName(c)),'user-check']];
  return `
  <button class="btn btn-ghost btn-sm back-link no-print" data-action="back">${ic('arrow-right')}رجوع</button>
  <div class="detail">
    <div style="min-width:0">
      <div class="panel">
        <div class="detail-head">
          <span class="num-badge lg">${esc(c.number)||'—'}</span>
          <h2 class="detail-title">${esc(c.subject)||'استشارة بدون عنوان'}</h2>
          <div class="chips">${stageChip(c)}${flagChips(c)}</div>
          <div class="btn-row no-print">
            <button class="btn btn-ghost btn-icon btn-sm" data-action="print-consult" title="طباعة الاستشارة">${ic('printer')}</button>
            <button class="btn btn-ghost btn-icon btn-sm" data-action="pdf-consult" title="حفظ PDF">${ic('file-text')}</button>
            <button class="btn btn-ghost btn-icon btn-sm" data-action="download-word" title="تنزيل ملف Word">${ic('file-down')}</button>
            ${admin?`<button class="btn btn-ghost btn-icon btn-sm" data-action="edit-consult" title="تعديل البيانات">${ic('pencil')}</button><button class="btn btn-ghost btn-icon btn-sm" data-action="delete-consult" title="نقل إلى سلة المهملات">${ic('trash-2')}</button>`:''}
          </div>
        </div>
        <div class="meta-grid">${meta.map(([k,v,i])=>`<div class="meta"><div class="k">${ic(i,'ico-sm')}${k}</div><div class="v">${v}</div></div>`).join('')}</div>
      </div>

      ${noticesHtml(c, canAct)}

      ${c.question?`<div class="panel"><div class="panel-head"><h3>${ic('message-circle-question')}السؤال</h3><span class="spacer"></span><button class="btn btn-ghost btn-sm no-print" data-action="copy-question">${ic('copy')}نسخ</button></div><div class="panel-body"><div class="question">${esc(c.question)}</div></div></div>`:''}

      ${canAct ? editorHtml(c) : (c.answer ? `<div class="panel ${canReview?'tone-gold':''}"><div class="panel-head"><h3>${ic('book-open-check')}الإجابة</h3>${c.answeredBy?`<span class="muted">${esc(c.answeredBy)} — ${fmtDateTime(c.answeredAt)}</span>`:''}<span class="spacer"></span><span class="muted">${wordCount(c.answer)} كلمة</span></div>
        <div class="panel-body"><div class="answer-view">${sanitizeHtml(c.answer)}</div></div>
        <div class="panel-body no-print" style="border-top:1px solid var(--border)"><div class="btn-row">${answerActionsHtml(c)}</div></div></div>` : (admin ? adminPendingActions(c) : ''))}
    </div>
    <aside class="detail-side">
      ${slaCardHtml(c)}
      ${(canAct||admin||isConsultant()) ? similarHtml(c) : ''}
      ${versionsHtml(c, canAct)}
      ${notesHtml(c)}
      <div class="panel"><div class="panel-head"><h3>${ic('history')}السجل الزمني</h3></div><div class="panel-body">${timelineHtml(c.history)}</div></div>
    </aside>
  </div>`;
}
function noticesHtml(c, canAct){
  let h='';
  if(c.status==='pending' && c.returnedForEdit) h+=`<div class="notice gold">${ic('undo-2')}<span><b>مسترجعة للتعديل.</b> ${c.returnFeedback?'ملاحظة الإدارة: '+esc(c.returnFeedback):'إجابتك السابقة جاهزة في المحرر للتعديل.'}</span></div>`;
  if(c.status==='declined') h+=`<div class="notice">${ic('ban')}<span><b>اعتذر المستشار عن الإجابة.</b>${c.apologyReason?' السبب: '+esc(c.apologyReason):''}${c.closedAt?' — أُغلقت بتاريخ '+fmtDate(c.closedAt):''}</span></div>`;
  if(c.status==='answered') h+=`<div class="notice ok">${ic('circle-check')}<span>${isAdmin()?'أجاب المستشار عن هذه الاستشارة — راجع الإجابة ثم اعتمدها أو أعدها للتعديل.':'تمت الإجابة وأُرسلت إلى الإدارة.'}</span></div>`;
  if(c.status==='published') h+=`<div class="notice ok">${ic('badge-check')}<span>نُشرت وأُغلقت بتاريخ ${fmtDateTime(c.publishedAt||c.closedAt)}</span></div>`;
  if(flags(c).critical) h+=`<div class="notice danger">${ic('siren')}<span>تجاوزت هذه الاستشارة ${SLA.criticalH/24} أيام دون إجابة — تحتاج اهتماماً عاجلاً.</span></div>`;
  if(c.internalNotes && (isAdmin() || c.showNotesToConsultant)) h+=`<div class="notice primary">${ic('sticky-note')}<span><b>${isAdmin()?'ملاحظات الإدارة'+(c.showNotesToConsultant?' (ظاهرة للمستشار)':' (داخلية)'):'ملاحظة من الإدارة'}:</b> ${esc(c.internalNotes)}</span></div>`;
  return h;
}
function answerActionsHtml(c){
  const a=[];
  if(isAdmin() && c.status==='answered'){
    a.push(`<button class="btn btn-primary" data-action="approve">${ic('send')}اعتماد وإرسال للتدقيق والنشر</button>`);
    a.push(`<button class="btn btn-gold" data-action="copy-publish">${ic('clipboard-check')}نسخ ونشر وإغلاق مباشرة</button>`);
    a.push(`<button class="btn btn-danger" data-action="return-edit">${ic('undo-2')}إعادة للتعديل</button>`);
  }
  if(isAdmin() && c.status==='to_publish') a.push(`<button class="btn btn-gold" data-action="publish">${ic('badge-check')}تم النشر — إغلاق الاستشارة</button>`);
  a.push(`<button class="btn" data-action="copy-answer">${ic('copy')}نسخ الإجابة</button>`);
  if(isAdmin() && c.status==='published') a.push(`<button class="btn btn-outline" data-action="reopen-closed">${ic('lock-open')}فتحها وإعادتها للتعديل</button>`);
  return a.join('');
}
function adminPendingActions(c){
  if(c.status==='declined') return `<div class="panel"><div class="panel-head"><h3>${ic('ban')}قرار بشأن الاعتذار</h3></div><div class="panel-body"><div class="btn-row">
    ${!c.closedAt?`<button class="btn btn-primary" data-action="reopen-declined">${ic('rotate-ccw')}إعادة فتحها للمستشار</button><button class="btn" data-action="close-declined">${ic('lock')}إغلاق الاستشارة</button>`:`<button class="btn btn-outline" data-action="reopen-declined">${ic('lock-open')}إعادة فتحها</button>`}
  </div></div></div>`;
  if(c.status==='pending') return `<div class="panel"><div class="panel-body">${emptyHtml('pen-line','بانتظار إجابة المستشار', c.draftAnswer?'يوجد مسودة محفوظة لدى المستشار':'لم يبدأ الكتابة بعد')}</div></div>`;
  return '';
}
function slaCardHtml(c){
  const steps=[['pending','الإجابة'],['answered','الاعتماد'],['to_publish','النشر'],['published','الإغلاق']];
  const order={pending:0,answered:1,to_publish:2,published:3,declined:0};
  const cur=order[c.status];
  const stepper=`<div class="stepper">${steps.map(([k,l],i)=>`<div class="step ${i<cur||c.status==='published'?'done':i===cur?'cur':''}"><i></i>${l}</div>`).join('')}</div>`;
  const s=slaInfo(c);
  if(!s){
    const done = c.answeredAt && c.status!=='declined' ? 'أُجيبت خلال '+fmtDur(hoursBetween(c.assignedAt||c.createdAt,c.answeredAt)) : stageLabel(c);
    return `<div class="panel sla-card"><div class="section-title">${ic('hourglass','ico-sm')}المهلة والمرحلة</div><div class="sla-big done">${ic('check')}<span class="t">${done}</span></div><div style="margin-top:12px">${stepper}</div></div>`;
  }
  const h=ageH(c), pct=Math.min(100, h/SLA.criticalH*100);
  const color = s.kind==='ok'?'var(--ok)':s.kind==='warn'?'var(--warn)':'var(--danger)';
  return `<div class="panel sla-card"><div class="section-title">${ic('hourglass','ico-sm')}المهلة — منذ ${fmtDateTime(c.assignedAt||c.createdAt)}</div>
    <div class="sla-big ${s.kind}" id="slaBig">${ic(s.kind==='ok'?'timer':'alarm-clock')}<span class="t">${s.long}</span></div>
    <div class="sla-track"><div class="sla-fill" style="width:${pct}%;background:${color}"></div></div>
    <div class="sla-legend"><span>الوصول</span><span>متأخرة ${SLA.lateH}س</span><span>مستعجلة ${SLA.autoUrgentH}س</span><span>حرجة ${SLA.criticalH}س</span></div>
    <div style="margin-top:14px">${stepper}</div></div>`;
}
function similarHtml(c){
  const sims=similarTo(c);
  return `<div class="panel" id="simPanel"><div class="panel-head"><h3>${ic('files')}استشارات مشابهة سابقة</h3></div><div class="panel-body">
    ${sims.length ? sims.map(({c:x,score})=>`<div class="sim-item"><div class="sim-head"><span class="num-badge">${esc(x.number)||'—'}</span><span class="t" title="${esc(x.subject)}">${esc(x.subject)||'بدون عنوان'}</span><span class="sim-score">${Math.round(Math.min(1,score)*100)}%</span></div>
      <div class="btn-row" style="margin-top:8px"><button class="btn btn-ghost btn-sm" data-action="toggle-sim" data-id="${x.id}">${ic(state.expandedSim[x.id]?'chevron-up':'chevron-down','ico-sm')}${state.expandedSim[x.id]?'إخفاء':'عرض'} الإجابة</button><button class="btn btn-ghost btn-sm" data-open="${x.id}">${ic('external-link','ico-sm')}فتح</button></div>
      ${state.expandedSim[x.id]?`<div class="sim-body answer-view">${sanitizeHtml(x.answer)}</div>`:''}</div>`).join('')
      : `<div class="muted" style="text-align:center;padding:6px 0">لا توجد استشارات سابقة مشابهة بدرجة كافية</div>`}
  </div></div>`;
}
function versionsHtml(c, canAct){
  const v=(c.answerVersions||[]).slice().sort((a,b)=>(b.ts||'').localeCompare(a.ts||''));
  if(!v.length) return '';
  return `<div class="panel"><div class="panel-head"><h3>${ic('layers')}نسخ الإجابة</h3><span class="count">${v.length}</span></div><div class="panel-body"><ul class="list-plain">
    ${v.map((x,i)=>`<li><span class="grow"><div style="font-weight:600;font-size:13px">${i===0?'الأحدث':'نسخة '+(v.length-i)}</div><div class="muted">${esc(x.by||'')} — ${fmtDateTime(x.ts)}</div></span>
      <button class="btn btn-ghost btn-icon btn-sm" data-action="view-version" data-ts="${esc(x.ts)}" title="عرض">${ic('eye')}</button>
      ${canAct?`<button class="btn btn-ghost btn-icon btn-sm" data-action="restore-version" data-ts="${esc(x.ts)}" title="استعادة إلى المحرر">${ic('rotate-ccw')}</button>`:''}</li>`).join('')}
  </ul></div></div>`;
}
function notesHtml(c){
  const notes=c.notesThread||[];
  return `<div class="panel"><div class="panel-head"><h3>${ic('sticky-note')}ملاحظات حول الاستشارة</h3>${notes.length?`<span class="count">${notes.length}</span>`:''}</div><div class="panel-body">
    ${notes.map(n=>{ const mine = (n.from||n.fromRole)===state.user.role; const who=n.fromName || (n.from==='admin'?'الإدارة':'المستشار'); return `<div class="note-item ${mine?'mine':''}"><div class="n-meta">${esc(who)} — ${fmtDateTime(n.ts)}</div>${esc(n.text)}</div>`; }).join('') || `<div class="muted" style="margin-bottom:10px">لا توجد ملاحظات بعد</div>`}
    <div class="inline-form no-print"><input type="text" id="noteInput" placeholder="اكتب ملاحظة…"><button class="btn btn-outline btn-icon" data-action="send-note" title="إرسال">${ic('send')}</button></div>
  </div></div>`;
}
function tlColor(a){
  a=a||'';
  if(/حذف|مهملات/.test(a)) return 'var(--ink-faint)';
  if(/استرجاع|إعادة فتح|مسترجعة|أُعيدت/.test(a)) return 'var(--warn)';
  if(/اعتذر/.test(a)) return 'var(--danger)';
  if(/نشر|إغلاق/.test(a)) return 'var(--ok)';
  if(/اعتماد|للتدقيق/.test(a)) return 'var(--slate)';
  if(/إجابة/.test(a)) return 'var(--gold)';
  return 'var(--primary)';
}
function timelineHtml(h){
  if(!h||!h.length) return `<div class="muted">لا توجد إجراءات مسجّلة</div>`;
  return `<ul class="timeline">${h.slice().sort((a,b)=>(b.ts||'').localeCompare(a.ts||'')).map(x=>`<li><span class="dot" style="background:${tlColor(x.action)}"></span><div class="a">${esc(x.action)}</div><div class="m">${esc(x.actor)} — ${fmtDateTime(x.ts)}</div></li>`).join('')}</ul>`;
}

/* ---------- Editor ---------- */
const EDITOR_FONTS=['Traditional Arabic','Sakkal Majalla','Simplified Arabic','Arabic Typesetting','Amiri','IBM Plex Sans Arabic','Arial','Tahoma','Times New Roman'];
function isFemale(c){ const g=String(c&&c.askerGender||'').replace(/[ً-ٟـ]/g,''); return /(أنث|انث|بنت|امرأ|امراة|female|^f$)/i.test(g.trim()); }
function buildGreeting(c){
  const f=isFemale(c), name=(c.askerName||'').trim();
  const phrase=(f?'الأخت الفاضلة':'الأخ الفاضل')+(name?' / '+name+' '+(f?'حفظها الله':'حفظه الله'):'');
  return `بسم الله الرحمن الرحيم<br>${esc(phrase)}<br>السلام عليكم ورحمة الله وبركاته، وبعد:<br><br>`;
}
function buildTemplate(c){ return buildGreeting(c)+`مرحبًا بك (${isFemale(c)?'أختنا الكريمة':'أخي الكريم'}) في ${esc(state.settings.siteName||'شبكة إسلام ويب')}، وردًّا على استشارتك أقول، مستعينًا بالله:<br><br><br>`; }
function editorHtml(c){
  const content = c.draftAnswer ? sanitizeHtml(c.draftAnswer) : buildTemplate(c);
  return `<div class="panel" style="overflow:visible"><div class="panel-head"><h3>${ic('pen-line')}كتابة الإجابة</h3><span class="spacer"></span><span class="muted hide-sm">إرسال <span dir="ltr"><span class="kbd">Ctrl</span>+<span class="kbd">Enter</span></span> · حفظ <span dir="ltr"><span class="kbd">Ctrl</span>+<span class="kbd">S</span></span></span></div>
    <div class="editor-shell" style="border:0;border-radius:0">
      <div class="editor-toolbar no-print" id="editorToolbar">
        <select id="edFont" class="tb-select" title="نوع الخط">${EDITOR_FONTS.map(f=>`<option ${f==='Traditional Arabic'?'selected':''}>${f}</option>`).join('')}</select>
        <select id="edSize" class="tb-select" title="حجم الخط">${[14,16,18,20,22,24,28,32].map(s=>`<option ${s===20?'selected':''}>${s}</option>`).join('')}</select>
        <span class="tb-sep"></span>
        <button class="tb-btn" data-cmd="bold" title="غامق">${ic('bold')}</button>
        <button class="tb-btn" data-cmd="italic" title="مائل">${ic('italic')}</button>
        <button class="tb-btn" data-cmd="underline" title="تسطير">${ic('underline')}</button>
        <button class="tb-btn" data-cmd="insertUnorderedList" title="قائمة نقطية">${ic('list')}</button>
        <button class="tb-btn" data-cmd="insertOrderedList" title="قائمة مرقّمة">${ic('list-ordered')}</button>
        <button class="tb-btn" data-cmd="justifyRight" title="محاذاة لليمين">${ic('align-right')}</button>
        <button class="tb-btn" data-cmd="justifyCenter" title="توسيط">${ic('align-center')}</button>
        <button class="tb-btn" data-cmd="justifyFull" title="ضبط">${ic('align-justify')}</button>
        <span class="tb-sep"></span>
        <button class="tb-btn" data-action="insert-ayah" title="إدراج آية بالمرجع">${ic('book-open-text')}<span>آية</span></button>
        <button class="tb-btn" data-action="snippets" id="snipBtn" title="إدراج مقطع جاهز">${ic('quote')}<span>المقاطع</span></button>
        <button class="tb-btn" data-action="insert-template" title="إدراج قالب حسب تصنيف الاستشارة">${ic('layout-list')}<span>قالب</span></button>
        <button class="tb-btn" data-action="answer-search" title="البحث في الإجابات السابقة">${ic('search')}<span>بحث</span></button>
        <button class="tb-btn" data-action="format-painter" id="painterBtn" title="نسخ التنسيق">${ic('paintbrush')}</button>
        <button class="tb-btn" data-action="voice" id="voiceBtn" title="إملاء صوتي">${ic('mic')}</button>
        <button class="tb-btn" data-action="refresh-greeting" title="إعادة إدراج المقدمة حسب بيانات السائل">${ic('refresh-cw')}<span>المقدمة</span></button>
        <button class="tb-btn" data-action="load-fonts" title="قراءة خطوط الجهاز">${ic('type')}</button>
      </div>
      <div class="page-canvas"><div class="doc-page" id="answerEditor" contenteditable="true" spellcheck="true">${content}</div></div>
      <div class="editor-foot"><span id="wordCount">0 كلمة</span><span class="autosave" id="autosave">${c.draftAnswer?'مسودة محفوظة مسبقاً':'يُحفظ تلقائياً أثناء الكتابة'}</span></div>
    </div>
    <div class="panel-body" style="border-top:1px solid var(--border)"><div class="editor-actions">
      <button class="btn btn-primary" data-action="submit-answer" id="submitBtn">${ic('send')}إرسال الإجابة</button>
      <button class="btn" data-action="save-draft">${ic('save')}حفظ المسودة</button>
      <button class="btn btn-danger" data-action="decline">${ic('ban')}اعتذار عن الإجابة</button>
      <span class="spacer"></span>
      <button class="btn btn-ghost" data-action="back">${ic('arrow-right')}رجوع</button>
    </div></div>
  </div>`;
}
let lastSaved=null, autosaveTimer=null, autosaveInterval=null, autosaveBusy=false, savedRange=null;
function editorDirty(){ const e=$('answerEditor'); return !!(e && lastSaved!==null && e.innerHTML!==lastSaved); }
function stopAutosave(){ clearTimeout(autosaveTimer); clearInterval(autosaveInterval); autosaveInterval=null; }
function initDetail(){
  const c=current(); if(!c) return;
  if(isConsultant() && c.status==='pending' && !c.openedAt && isMine(c)){
    enqueue({ k:'c', id:c.id, set:{ openedAt: nowIso() }, guard:{ status:LEGACY_OUT.pending }, silent:true, quiet:true });
  }
  const ed=$('answerEditor');
  if(!ed){ stopAutosave(); return; }
  lastSaved=ed.innerHTML;
  updateWordCount();
  stopAutosave();
  autosaveInterval=setInterval(autosaveNow, 20000);
}
function updateWordCount(){ const e=$('answerEditor'), w=$('wordCount'); if(e&&w) w.textContent=wordCount(e.innerHTML)+' كلمة'; }
function setAutosave(text, cls){ const s=$('autosave'); if(s){ s.textContent=text; s.className='autosave '+(cls||''); } }
function scheduleAutosave(){ setAutosave('جارٍ الكتابة…'); clearTimeout(autosaveTimer); autosaveTimer=setTimeout(autosaveNow, 1500); }
async function autosaveNow(){
  const e=$('answerEditor'); const c=current(); if(!e||!c) return;
  const html=e.innerHTML; if(html===lastSaved || autosaveBusy) return;
  if(tooBig(sanitizeHtml(html))){ setAutosave('الإجابة أكبر من الحد المسموح — لن تُحفظ حتى تُختصر','err'); return; }
  autosaveBusy=true; setAutosave('جارٍ الحفظ…','saving');
  const r=await enqueue({ k:'c', id:c.id, set:{ draftAnswer: sanitizeHtml(html), updatedAt: nowIso() }, guard:{ status:LEGACY_OUT.pending }, coalesce:'draft:'+c.id, silent:true, quiet:true });
  autosaveBusy=false;
  if(r==='error'){ setAutosave('تعذّر الحفظ — ستُعاد المحاولة','err'); setTimeout(autosaveNow,4000); return; }
  lastSaved=html;
  setAutosave((r==='ok'?'تم الحفظ':'حُفظ على الجهاز — سيُرسل عند عودة الاتصال')+' · '+fmtTime(nowIso()), r==='ok'?'saved':'saving');
}
window.addEventListener('beforeunload', e=>{ if(editorDirty()){ autosaveNow(); e.preventDefault(); e.returnValue=''; } });
document.addEventListener('selectionchange', ()=>{ const e=$('answerEditor'); const s=window.getSelection(); if(e && s && s.rangeCount && e.contains(s.anchorNode)) savedRange=s.getRangeAt(0).cloneRange(); });
function restoreRange(){ const e=$('answerEditor'); if(!e) return; e.focus(); if(savedRange && e.contains(savedRange.startContainer)){ const s=window.getSelection(); s.removeAllRanges(); s.addRange(savedRange); } }
function insertTextAtCursor(text){ restoreRange(); document.execCommand('insertHTML', false, esc(text).replace(/\r\n|\r|\n/g,'<br>')); onEditorInput(); }
function onEditorInput(){ updateWordCount(); scheduleAutosave(); }
function applyFontSize(px){ restoreRange(); document.execCommand('fontSize', false, '7'); const e=$('answerEditor'); e.querySelectorAll('font[size="7"]').forEach(f=>{ f.removeAttribute('size'); f.style.fontSize=px+'px'; }); onEditorInput(); }
function toggleSnippets(){
  const tb=$('editorToolbar'); if(!tb) return;
  const ex=$('snipPop'); if(ex){ ex.remove(); return; }
  const pop=document.createElement('div'); pop.className='pop'; pop.id='snipPop';
  const renderItems=(q)=>{ const qq=normAr(q||''); const items=state.snippets.map((s,i)=>({...s,i})).filter(s=>!qq || normAr(s.title+' '+s.text).includes(qq));
    return items.length ? items.map(s=>`<button class="pop-item" data-action="insert-snippet" data-idx="${s.i}"><div class="t">${esc(s.title)}</div><div class="p">${esc(s.text)}</div></button>`).join('') : `<div class="muted" style="padding:10px;text-align:center">لا توجد مقاطع${q?' مطابقة':' — أضفها من صفحة الإعدادات'}</div>`; };
  pop.innerHTML=`<input type="search" id="snipSearch" placeholder="ابحث في المقاطع…" style="margin-bottom:6px"><div id="snipItems">${renderItems('')}</div><button class="more-link" data-nav="settings" style="border-radius:0 0 8px 8px">${ic('settings','ico-sm')} إدارة المقاطع</button>`;
  tb.appendChild(pop); refreshIcons();
  const si=$('snipSearch'); si.focus();
  si.addEventListener('input', ()=>{ $('snipItems').innerHTML=renderItems(si.value); });
  si.addEventListener('keydown', ev=>{ if(ev.key==='Enter'){ const f=pop.querySelector('[data-action="insert-snippet"]'); if(f){ ev.preventDefault(); f.click(); } } });
}
document.addEventListener('mousedown', e=>{ const p=$('snipPop'); if(p && !p.contains(e.target) && !e.target.closest('#snipBtn')) p.remove(); });
let copiedFormat=null;
function formatPainter(){
  const e=$('answerEditor'); const s=window.getSelection();
  if(copiedFormat){ copiedFormat=null; $('painterBtn')?.classList.remove('active'); return; }
  if(!s || !s.rangeCount || s.isCollapsed){ toast('حدد نصاً منسّقاً أولاً لنسخ تنسيقه','warn'); return; }
  let n=s.anchorNode; if(n && n.nodeType===3) n=n.parentElement;
  if(!n || !e.contains(n)){ toast('حدد نصاً داخل مربع الإجابة','warn'); return; }
  const cs=getComputedStyle(n);
  copiedFormat={ bold:parseInt(cs.fontWeight)>=600, italic:cs.fontStyle==='italic', underline:(cs.textDecorationLine||'').includes('underline'), font:cs.fontFamily.replace(/["']/g,'').split(',')[0].trim(), size:parseInt(cs.fontSize) };
  $('painterBtn')?.classList.add('active');
  toast('تم نسخ التنسيق — حدّد الآن النص المراد تنسيقه');
  const once=()=>{ setTimeout(()=>{ const s2=window.getSelection(); if(!copiedFormat || !s2 || s2.isCollapsed) return; e.removeEventListener('mouseup', once); e.removeEventListener('keyup', once);
    const f=copiedFormat; copiedFormat=null; $('painterBtn')?.classList.remove('active');
    if(document.queryCommandState('bold')!==f.bold) document.execCommand('bold');
    if(document.queryCommandState('italic')!==f.italic) document.execCommand('italic');
    if(document.queryCommandState('underline')!==f.underline) document.execCommand('underline');
    if(f.font) document.execCommand('fontName', false, f.font);
    savedRange=s2.getRangeAt(0).cloneRange(); if(f.size) applyFontSize(f.size);
    toast('تم تطبيق التنسيق'); }, 10); };
  e.addEventListener('mouseup', once); e.addEventListener('keyup', once);
}
let rec=null, recOn=false;
function toggleVoice(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){ toast('الإملاء الصوتي يعمل على Chrome أو Edge فقط','warn'); return; }
  if(recOn){ rec && rec.stop(); return; }
  restoreRange();
  rec=new SR(); rec.lang='ar-SA'; rec.continuous=true; rec.interimResults=false;
  rec.onstart=()=>{ recOn=true; $('voiceBtn')?.classList.add('recording'); toast('جارٍ الاستماع… تحدّث الآن'); };
  rec.onend=()=>{ recOn=false; $('voiceBtn')?.classList.remove('recording'); };
  rec.onerror=(e)=>{ if(e.error==='not-allowed'||e.error==='service-not-allowed') toast('يرجى السماح باستخدام الميكروفون من إعدادات المتصفح','warn'); else if(e.error!=='no-speech') toast('خطأ في التعرف الصوتي: '+e.error,'warn'); };
  rec.onresult=(ev)=>{ let t=''; for(let i=ev.resultIndex;i<ev.results.length;i++){ if(ev.results[i].isFinal) t+=ev.results[i][0].transcript; } if(t.trim()){ restoreRange(); document.execCommand('insertText', false, t+' '); onEditorInput(); } };
  try{ rec.start(); }catch(e){ toast('تعذّر بدء الإملاء الصوتي','warn'); }
}
async function loadDeviceFonts(){
  const sel=$('edFont'); if(!sel) return;
  if(!('queryLocalFonts' in window)){ toast('قراءة خطوط الجهاز متاحة على Chrome/Edge للحاسوب فقط','warn'); return; }
  try{ const fonts=await window.queryLocalFonts(); const fams=[...new Set(fonts.map(f=>f.family))].sort((a,b)=>a.localeCompare(b)); let n=0; fams.forEach(f=>{ if(![...sel.options].some(o=>o.value===f)){ const o=document.createElement('option'); o.textContent=f; sel.appendChild(o); n++; } }); toast('أُضيف '+n+' خطاً من جهازك'); }
  catch(e){ toast('تعذّرت قراءة خطوط الجهاز','warn'); }
}
function refreshGreeting(){
  const e=$('answerEditor'), c=current(); if(!e||!c) return;
  const re=/^بسم الله الرحمن الرحيم<br>.*?<br>السلام عليكم ورحمة الله وبركاته[.،].*?<br>\s*(<br>)*/;
  const g=buildGreeting(c);
  e.innerHTML = re.test(e.innerHTML) ? e.innerHTML.replace(re, g) : g+e.innerHTML;
  onEditorInput(); toast('تم تحديث المقدمة حسب بيانات السائل');
}

/* ---------- Consultant actions (صندوق الصادر يحمي الإجابة من الضياع مع ضعف الإنترنت) ---------- */
function answerOp(c, html){
  const ts=nowIso(), by=actorName();
  return { k:'c', id:c.id, guard:{ status:LEGACY_OUT.pending },
    set: legacyFields({ answer:html, draftAnswer:'', status:'answered', answeredAt:ts, answeredBy:by, answeredByUid:state.user.uid, updatedAt:ts, returnFeedback:'', returnedForEdit:false }),
    push:{ answerVersions:[{ html, ts, by }], history:[{ ts, actor:by, action:'تم إرسال الإجابة' }] } };
}
let submitting=false;
async function submitAnswer(){
  if(submitting) return;
  const c=current(), e=$('answerEditor'); if(!c||!e) return;
  const html=sanitizeHtml(e.innerHTML).trim();
  if(!htmlToPlainText(html)){ toast('اكتب نص الإجابة أولاً','warn'); return; }
  if(tooBig(html)){ toast(TOO_BIG_MSG,'warn'); return; }
  const ok=await confirmModal({ title:'إرسال الإجابة', text:'سيتم إرسال الإجابة ('+wordCount(html)+' كلمة) إلى الإدارة للاعتماد. متابعة؟', confirm:'إرسال', icon:'send' });
  if(!ok) return;
  submitting=true; stopAutosave();
  outbox=outbox.filter(o=>o.coalesce!=='draft:'+c.id); saveOutbox();
  lastSaved=e.innerHTML;
  const id=c.id, number=num(c);
  setView('list');
  const r=await enqueue(answerOp(c, html));
  submitting=false;
  afterCommit(r,'تم إرسال الإجابة بنجاح');
  logAudit('إرسال إجابة على استشارة '+number);
  systemMessage('تمت الإجابة على الاستشارة رقم '+number);
}
async function declineAnswer(){
  const c=current(); if(!c) return;
  const reason=await promptModal({ title:'الاعتذار عن الإجابة', text:'اذكر سبب الاعتذار ليطّلع عليه المدير (اختياري).', placeholder:'سبب الاعتذار…', confirm:'إرسال الاعتذار', icon:'ban' });
  if(reason===null) return;
  stopAutosave(); lastSaved=$('answerEditor')?.innerHTML ?? lastSaved;
  const number=num(c);
  setView('list');
  const r=await updateConsult(c, { status:'declined', apologyReason:reason, answeredAt:nowIso(), returnFeedback:'' }, 'اعتذر المستشار عن الإجابة'+(reason?' — '+reason:''), { guard:{ status:LEGACY_OUT.pending } });
  afterCommit(r,'تم إرسال الاعتذار إلى الإدارة');
  logAudit('اعتذار عن استشارة '+number);
  systemMessage('اعتذر المستشار عن الإجابة على الاستشارة رقم '+number+(reason?' — السبب: '+reason:''));
}
async function saveDraft(){ clearTimeout(autosaveTimer); if(!$('answerEditor')) return; lastSaved=null; await autosaveNow(); toast('تم حفظ المسودة'); }

/* ---------- Admin actions ---------- */
async function approveAnswer(c){
  const r=await updateConsult(c,{ status:'to_publish', approvedAt:nowIso() },'تم اعتماد الإجابة وإرسالها للموقع الرسمي للتدقيق والنشر');
  afterCommit(r,'تم الاعتماد والإرسال للتدقيق والنشر'); logAudit('اعتماد إجابة الاستشارة '+num(c));
}
async function publishConsult(c, direct){
  const ts=nowIso();
  const r=await updateConsult(c,{ status:'published', publishedAt:ts, closedAt:ts, approvedAt:c.approvedAt||ts }, direct?'تم اعتماد الإجابة ونشرها وإغلاق الاستشارة مباشرة':'تم نشر الاستشارة وإغلاقها');
  afterCommit(r,'تم النشر وإغلاق الاستشارة'); logAudit('نشر وإغلاق الاستشارة '+num(c));
  systemMessage('تم نشر وإغلاق الاستشارة رقم '+num(c));
}
async function returnForEdit(c){
  const fb=await promptModal({ title:'إعادة الاستشارة للتعديل', text:'اكتب ملاحظتك — ستظهر للمستشار مع إجابته السابقة جاهزة للتعديل.', placeholder:'سبب الإرجاع والتعديلات المطلوبة…', confirm:'إعادة للمستشار', icon:'undo-2' });
  if(fb===null) return;
  const r=await updateConsult(c,{ status:'pending', draftAnswer:c.answer||'', assignedAt:nowIso(), returnFeedback:fb, returnedForEdit:true, answeredAt:null, approvedAt:null }, 'مسترجعة للتعديل'+(fb?' — '+fb:''));
  afterCommit(r,'أُعيدت للمستشار مع إجابتها السابقة'); logAudit('إعادة الاستشارة للتعديل '+num(c));
  systemMessage('تم إرجاع الاستشارة رقم '+num(c)+' للتعديل'+(fb?' — '+fb:''));
}
async function reopenClosed(c){
  const fb=await promptModal({ title:'فتح الاستشارة المغلقة', text:'ستعود للمستشار مع إجابتها المنشورة جاهزة للتعديل. اكتب السبب:', placeholder:'سبب إعادة الفتح…', confirm:'فتح وإعادة', icon:'lock-open' });
  if(fb===null) return;
  const r=await updateConsult(c,{ status:'pending', draftAnswer:c.answer||'', assignedAt:nowIso(), returnFeedback:fb, returnedForEdit:true, answeredAt:null, approvedAt:null, publishedAt:null, closedAt:null }, 'أُعيد فتحها من الأرشيف للتعديل'+(fb?' — '+fb:''));
  afterCommit(r,'أُعيد فتح الاستشارة'); logAudit('إعادة فتح استشارة مغلقة '+num(c));
  systemMessage('تمت إعادة فتح الاستشارة رقم '+num(c)+' للتعديل'+(fb?' — '+fb:''));
}
async function reopenDeclined(c){
  const r=await updateConsult(c,{ status:'pending', assignedAt:nowIso(), apologyReason:'', answeredAt:null, closedAt:null },'أُعيد فتح الاستشارة للمستشار');
  afterCommit(r,'أُعيد فتحها للمستشار'); logAudit('إعادة فتح استشارة معتذر عنها '+num(c));
}
async function closeDeclined(c){
  const r=await updateConsult(c,{ closedAt:nowIso() },'تم إغلاق الاستشارة بعد الاعتذار');
  afterCommit(r,'تم إغلاق الاستشارة'); logAudit('إغلاق استشارة معتذر عنها '+num(c));
}
async function softDelete(c){
  const ok=await confirmModal({ title:'نقل إلى سلة المهملات', text:'سيتم نقل الاستشارة رقم '+num(c)+' إلى سلة المهملات، ويمكن استرجاعها لاحقاً.', confirm:'نقل', icon:'trash-2', danger:true });
  if(!ok) return;
  if(state.view==='detail') setView('list');
  const r=await updateConsult(c,{ deleted:true, deletedAt:nowIso(), deletedBy:actorName() },'نُقلت إلى سلة المهملات');
  afterCommit(r,'نُقلت إلى سلة المهملات'); logAudit('نقل استشارة إلى سلة المهملات '+num(c));
}
async function restoreConsult(c){
  const r=await updateConsult(c,{ deleted:false, deletedAt:null },'تم استرجاعها من سلة المهملات');
  afterCommit(r,'تم الاسترجاع'); logAudit('استرجاع استشارة '+num(c));
}
async function permaDelete(c){
  const ok=await confirmModal({ title:'حذف نهائي', text:'سيتم حذف الاستشارة رقم '+num(c)+' نهائياً ولا يمكن التراجع عن ذلك.', confirm:'حذف نهائي', icon:'triangle-alert', danger:true });
  if(!ok) return;
  const r=await enqueue({ k: c._arch ? 'ar:'+c._arch : 'c', remove:c.id });
  afterCommit(r,'تم الحذف النهائي'); logAudit('حذف نهائي لاستشارة '+num(c));
}
async function sendNote(){
  const c=current(), inp=$('noteInput'); if(!c||!inp) return;
  const text=inp.value.trim(); if(!text) return;
  inp.value=''; inp.blur();
  if(c._arch && !isAdmin()){ toast('هذه الاستشارة مؤرشفة — اطلب من الإدارة إعادة فتحها لإضافة ملاحظة','warn'); return; }
  unarchiveIfNeeded(c);
  const r=await enqueue({ k:'c', id:c.id, push:{ notesThread:[{ id:'n'+Date.now().toString(36), from:state.user.role, fromName:actorName(), text, ts:nowIso() }] }, set:{ updatedAt:nowIso() } });
  if(r!=='error') logAudit('ملاحظة على الاستشارة '+num(c));
}
async function copyRich(html){
  const plain=htmlToPlainText(html);
  try{
    if(window.ClipboardItem && navigator.clipboard?.write) await navigator.clipboard.write([new ClipboardItem({ 'text/html':new Blob([html],{type:'text/html'}), 'text/plain':new Blob([plain],{type:'text/plain'}) })]);
    else await navigator.clipboard.writeText(plain);
    return true;
  }catch(e){ try{ await navigator.clipboard.writeText(plain); return true; }catch(e2){ return false; } }
}
async function copyAnswer(){ const c=current(); if(!c) return; const ok=await copyRich(sanitizeHtml(c.answer||c.draftAnswer||'')); toast(ok?'تم نسخ الإجابة بتنسيقها (رقم الاستشارة غير مشمول)':'تعذّر النسخ — حدّد النص يدوياً', ok?'ok':'warn'); }
async function copyPublish(){
  const c=current(); if(!c) return;
  const ok=await copyRich(sanitizeHtml(c.answer||''));
  if(!ok){ toast('تعذّر النسخ — لم يتم النشر','warn'); return; }
  const go=await confirmModal({ title:'تم نسخ الإجابة', text:'الصقها الآن في الموقع الرسمي. هل تريد تسجيل الاستشارة كمنشورة وإغلاقها؟', confirm:'نعم، نشر وإغلاق', icon:'clipboard-check' });
  if(go) publishConsult(c, true);
}
/* طباعة الاستشارة بكل تفاصيلها، أو حفظها PDF (من نافذة الطباعة نفسها: «حفظ بصيغة PDF») */
function printConsult(c, asPdf){
  if(!c) return;
  const ans=sanitizeHtml(c.answer||c.draftAnswer||'');
  const logo=state.settings.logoUrl?`<img src="${esc(state.settings.logoUrl)}" style="height:64px">`:'';
  const status=(c.status==='declined' && c.closedAt) ? 'اعتذار — مغلقة' : stageLabel(c);
  const rows=[['رقم الاستشارة',esc(c.number)||'—'],['تاريخ الاستشارة',esc(cDate(c))],['العنوان',esc(c.subject)||'—'],['الحالة',esc(status)],
    ['السائل',esc(c.askerName)||'—'],['البلد',esc(c.askerCountry)||'—'],['الجنس',esc(c.askerGender)||'—'],['العمر',esc(c.askerAge)||'—'],
    ['الحالة الاجتماعية',esc(c.askerMarital)||'—'],['التصنيف',esc(c.category)||'—'],['الأولوية',c.priority==='مستعجل'?'مستعجلة':'عادية'],['المستشار',esc(assignedName(c))]];
  if(c.answeredAt) rows.push(['تاريخ الإجابة',esc(fmtDateTime(c.answeredAt))]);
  if(c.publishedAt||c.closedAt) rows.push([c.status==='published'?'تاريخ النشر والإغلاق':'تاريخ الإغلاق',esc(fmtDateTime(c.publishedAt||c.closedAt))]);
  const pairs=[]; for(let i=0;i<rows.length;i+=2) pairs.push(rows.slice(i,i+2));
  const title='استشارة_'+(num(c)||c.id);
  const html=`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(title)}</title>
  <style>@page{size:A4;margin:15mm}body{font-family:'Sakkal Majalla','Traditional Arabic','Amiri',serif;color:#1c1414;font-size:15pt;margin:0;line-height:1.7}
  .hd{display:flex;align-items:center;gap:14px;border-bottom:3px double #7A1F2E;padding-bottom:8px;margin-bottom:14px}.hd h1{margin:0;font-size:20pt;color:#7A1F2E}.hd p{margin:0;font-size:12pt;color:#666}
  .ttl{display:flex;align-items:center;gap:12px;margin:0 0 12px}.ttl .n{background:#7A1F2E;color:#fff;border-radius:6px;padding:2px 12px;font-weight:bold;font-size:15pt}.ttl h2{margin:0;font-size:18pt}
  table{width:100%;border-collapse:collapse;font-size:13pt;margin-bottom:14px}td{border:1px solid #c9bfb5;padding:5px 9px;vertical-align:top}td.k{background:#F6EDDA;font-weight:bold;width:17%;white-space:nowrap}
  h3{font-size:16pt;color:#7A1F2E;margin:16px 0 6px;border-bottom:1px solid #e3d9ce;padding-bottom:3px}.box{white-space:pre-wrap}.ans{text-align:justify}.ans p{margin:0 0 8px}
  .ft{margin-top:24px;font-size:11pt;color:#777;border-top:1px solid #ddd;padding-top:6px}
  .hint{background:#FFF6D8;border:1px solid #E8C96A;padding:10px 14px;border-radius:8px;font-family:system-ui,sans-serif;font-size:12pt;margin-bottom:14px}
  @media print{.hint{display:none}}</style></head><body>
  ${asPdf?'<div class="hint">في نافذة الطباعة اختر الوجهة «حفظ بصيغة PDF» (Save as PDF)، ثم اضغط حفظ.</div>':''}
  <div class="hd">${logo}<div><h1>مكتب الدكتور عقيل محمد المقطري</h1><p>نظام الاستشارات</p></div></div>
  <div class="ttl"><span class="n">${esc(c.number)||'—'}</span><h2>${esc(c.subject)||'استشارة بدون عنوان'}</h2></div>
  <table>${pairs.map(p=>`<tr>${p.map(([k,v])=>`<td class="k">${k}</td><td>${v}</td>`).join('')}${p.length<2?'<td class="k"></td><td></td>':''}</tr>`).join('')}</table>
  <h3>السؤال</h3><div class="box">${esc(c.question||'—')}</div>
  <h3>الإجابة${c.answeredAt?` <span style="font-size:12pt;color:#666;font-weight:normal">— ${esc(assignedName(c))}، ${esc(fmtDateTime(c.answeredAt))}، ${wordCount(ans)} كلمة</span>`:''}</h3>
  <div class="ans">${ans||'<span style="color:#888">لم تُكتب الإجابة بعد</span>'}</div>
  ${c.apologyReason?`<h3>سبب الاعتذار</h3><div class="box">${esc(c.apologyReason)}</div>`:''}
  <div class="ft">طُبعت من نظام الاستشارات بتاريخ ${esc(fmtDateTime(nowIso()))}</div>
  <script>window.onload=function(){setTimeout(function(){window.print()},450)}<\/script></body></html>`;
  const w=window.open('', '_blank');
  if(!w){ toast('اسمح بالنوافذ المنبثقة لهذا الموقع لتتم الطباعة','warn'); return; }
  w.document.open(); w.document.write(html); w.document.close();
  logAudit((asPdf?'حفظ PDF للاستشارة ':'طباعة الاستشارة ')+num(c));
}
function downloadWord(){
  const c=current(); if(!c) return;
  const ans=sanitizeHtml(c.answer||c.draftAnswer||'');
  const html=`<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>استشارة ${esc(num(c))}</title>
  <style>body{font-family:'Sakkal Majalla','Traditional Arabic',Arial;direction:rtl;text-align:right;font-size:16pt}h2{color:#7A1F2E;font-size:18pt}table{width:100%;border-collapse:collapse;margin-bottom:14pt}th{background:#7A1F2E;color:#fff;padding:6pt;border:1px solid #7A1F2E;font-size:12pt}td{padding:6pt;border:1px solid #ccc;text-align:center;font-size:13pt}.box{border:1px solid #999;padding:10pt;margin-bottom:12pt}.lbl{color:#7A1F2E;font-weight:bold}</style></head>
  <body dir="rtl"><h2>نظام الاستشارات — مكتب الدكتور عقيل محمد المقطري</h2>
  <table><tr><th>رقم الاستشارة</th><th>التاريخ</th><th>السائل</th><th>البلد</th><th>الجنس</th><th>العمر</th><th>الحالة الاجتماعية</th></tr>
  <tr><td>${esc(c.number)||'—'}</td><td>${esc(cDate(c))}</td><td>${esc(c.askerName)||'—'}</td><td>${esc(c.askerCountry)||'—'}</td><td>${esc(c.askerGender)||'—'}</td><td>${esc(c.askerAge)||'—'}</td><td>${esc(c.askerMarital)||'—'}</td></tr></table>
  <div class="box"><span class="lbl">العنوان:</span> ${esc(c.subject)||'—'}</div>
  ${c.question?`<div class="box"><span class="lbl">السؤال:</span><br>${esc(c.question).replace(/\n/g,'<br>')}</div>`:''}
  <div class="box" style="min-height:260pt"><span class="lbl">الإجابة:</span><br><br>${ans||'&nbsp;'}</div></body></html>`;
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob(['﻿',html],{type:'application/msword'})); a.download='استشارة_'+num(c)+'.doc'; a.click();
  logAudit('تنزيل ملف Word للاستشارة '+num(c));
}
function viewVersion(ts){
  const c=current(); const v=(c.answerVersions||[]).find(x=>x.ts===ts); if(!v) return;
  openModal({ icon:'layers', title:'نسخة الإجابة — '+fmtDateTime(v.ts), wide:true, body:`<div class="muted" style="margin-bottom:8px">${esc(v.by||'')} · ${wordCount(v.html)} كلمة</div><div class="answer-view" style="max-height:55vh;overflow:auto;border:1px solid var(--border);border-radius:10px;padding:14px">${sanitizeHtml(v.html)}</div>`, actions:[{label:'إغلاق', cls:'btn-primary'}] });
}
async function restoreVersion(ts){
  const c=current(); const v=(c.answerVersions||[]).find(x=>x.ts===ts); const e=$('answerEditor'); if(!v||!e) return;
  const ok=await confirmModal({ title:'استعادة النسخة', text:'سيُستبدل محتوى المحرر الحالي بهذه النسخة. متابعة؟', confirm:'استعادة', icon:'rotate-ccw' });
  if(!ok) return;
  e.innerHTML=sanitizeHtml(v.html); onEditorInput(); toast('تمت استعادة النسخة إلى المحرر');
}

/* ===================== AUDIT CHECK (تدقيق الأرقام) ===================== */
function normDigits(s){ return String(s).replace(/[٠-٩]/g, d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)); }
function openAuditCheck(){
  openModal({ icon:'scan-search', title:'تدقيق أرقام الاستشارات', text:'الصق أرقام الاستشارات (سطر لكل استشارة) للتحقق من تسجيلها في النظام.', wide:true,
    body:`<textarea id="auditInput" style="min-height:160px" placeholder="2578293 - عنوان الاستشارة&#10;2578294"></textarea><div class="btn-row" style="margin-top:10px"><button class="btn btn-primary" id="runAuditBtn">${ic('scan-search')}بدء التدقيق</button></div><div id="auditResults" style="margin-top:14px"></div>`,
    actions:[{label:'إغلاق', cls:'btn-ghost'}],
    onOpen:()=>{ $('runAuditBtn').addEventListener('click', runAuditCheck); } });
}
function runAuditCheck(){
  const lines=($('auditInput').value||'').split('\n').map(l=>l.trim()).filter(Boolean);
  if(!lines.length){ toast('الصق الأرقام أولاً','warn'); return; }
  const known=new Map(state.consultations.filter(c=>c.number).map(c=>[normDigits(c.number.trim()), c]));
  const res=lines.map(l=>{ const m=normDigits(l).match(/\d{3,}/); const n=m?m[0]:null; return { l, n, c: n?known.get(n):null }; });
  const missing=res.filter(r=>r.n && !r.c), bad=res.filter(r=>!r.n), found=res.filter(r=>r.c);
  $('auditResults').innerHTML=`<div class="kpis" style="grid-template-columns:repeat(3,1fr)">
      <div class="kpi tone-ok" style="cursor:default"><span class="kpi-ic">${ic('check')}</span><span><div class="kpi-num">${found.length}</div><div class="kpi-lbl">مسجّلة</div></span></div>
      <div class="kpi tone-danger" style="cursor:default"><span class="kpi-ic">${ic('x')}</span><span><div class="kpi-num">${missing.length}</div><div class="kpi-lbl">غير مسجّلة</div></span></div>
      <div class="kpi" style="cursor:default"><span class="kpi-ic">${ic('hash')}</span><span><div class="kpi-num">${res.length}</div><div class="kpi-lbl">الإجمالي</div></span></div></div>
    ${missing.length?`<div class="section-title" style="color:var(--danger)">${ic('triangle-alert','ico-sm')}أرقام غير مسجّلة في النظام:</div><div class="chips" style="margin-bottom:12px">${missing.map(r=>`<span class="num-badge" style="background:var(--danger-100);color:var(--danger);border-color:transparent" title="${esc(r.l)}">${esc(r.n)}</span>`).join('')}</div>`:''}
    ${bad.length?`<div class="section-title">أسطر لم يُعثر فيها على رقم:</div>${bad.map(r=>`<div class="notice">${esc(r.l)}</div>`).join('')}`:''}
    ${found.length?`<div class="section-title">${ic('check','ico-sm')}المسجّلة وحالتها:</div><div class="chips">${found.map(r=>`<span class="chip ${r.c.deleted?'':'st-'+(stageKey(r.c)==='new'?'new':r.c.status)}">${esc(r.n)} · ${r.c.deleted?'محذوفة':stageLabel(r.c)}</span>`).join('')}</div>`:''}`;
  refreshIcons();
}

/* ===================== REPORTS ===================== */
const REPORT_TYPES=[['period','الاستشارات الواردة'],['answered','المجاب عنها'],['open','المفتوحة والمتأخرة'],['category','حسب التصنيف'],['executive','التقرير التنفيذي'],['financial','التقرير المالي']];
function inRange(d, from, to){ return (!from || d>=from) && (!to || d<=to); }
function reportsView(){
  const all=live();
  const R=state.report;
  const list=all.filter(c=>inRange(cDate(c), R.from, R.to));
  const done=list.filter(c=>['answered','to_publish','published'].includes(c.status));
  const open=list.filter(c=>c.status==='pending');
  const late=open.filter(c=>flags(c).late);
  const p=perfStats(list);
  const counts={ pending:open.length, answered:list.filter(c=>c.status==='answered').length, to_publish:list.filter(c=>c.status==='to_publish').length, published:list.filter(c=>c.status==='published').length, declined:list.filter(c=>c.status==='declined').length };
  const cats=categoryRows(list);
  return `
  <div class="panel no-print"><div class="panel-body"><div class="searchbar" style="margin:0">
    <div class="field"><label class="lbl">من تاريخ</label><input type="date" id="rFrom" value="${esc(R.from)}"></div>
    <div class="field"><label class="lbl">إلى تاريخ</label><input type="date" id="rTo" value="${esc(R.to)}"></div>
    <div class="field"><label class="lbl">نوع التقرير</label><select id="rType">${REPORT_TYPES.map(([v,l])=>`<option value="${v}" ${R.type===v?'selected':''}>${l}</option>`).join('')}</select></div>
    <div class="field"><div class="seg">${[['','الكل'],['month','هذا الشهر'],['last','الشهر الماضي'],['year','هذه السنة']].map(([v,l])=>`<button data-action="range-preset" data-p="${v}">${l}</button>`).join('')}</div></div>
    <span class="spacer"></span>
    <div class="btn-row"><button class="btn btn-sm" data-action="export-csv">${ic('sheet')}Excel</button><button class="btn btn-sm" data-action="report-pdf">${ic('file-down')}PDF</button><button class="btn btn-sm" data-action="print">${ic('printer')}طباعة</button></div>
  </div></div></div>
  <div id="reportArea">
    <div class="kpis">
      ${kpi('inbox','الوارد',list.length,R.from||R.to?'في الفترة المحددة':'كل الفترات','primary','reports','')}
      ${kpi('circle-check','المُجاب عنها',done.length,list.length?Math.round(done.length/list.length*100)+'% من الوارد':'','ok','reports','')}
      ${kpi('pen-line','قيد الإجابة',open.length,'','gold','reports','')}
      ${kpi('alarm-clock','المتأخرة',late.length,'','warn','reports','')}
      ${kpi('timer','متوسط زمن الإجابة',p.avgH!=null?fmtDur(p.avgH):'—','','slate','reports','')}
      ${kpi('target','الالتزام بالمهلة',p.compliance!=null?p.compliance+'%':'—','خلال '+SLA.lateH+' ساعة','ok','reports','')}
    </div>
    <div class="grid-2">
      <div class="panel"><div class="panel-head"><h3>${ic('chart-pie')}توزيع الحالات</h3></div><div class="panel-body">${donut([
        ['قيد الإجابة',counts.pending,'var(--primary)'],[answeredLabel(),counts.answered,'var(--gold)'],['للنشر',counts.to_publish,'var(--slate)'],['منشورة',counts.published,'var(--ok)'],['اعتذار',counts.declined,'var(--ink-faint)']])}</div></div>
      <div class="panel"><div class="panel-head"><h3>${ic('chart-column')}الوارد والمنشور شهرياً</h3></div><div class="panel-body">${monthlyBars(all, lastMonths(6))}</div></div>
    </div>
    <div class="grid-2">
      <div class="panel"><div class="panel-head"><h3>${ic('tag')}حسب التصنيف</h3></div><div class="panel-body">${barsHtml(cats.map(r=>({...r, color:'var(--primary)'})))}</div></div>
      ${consultantPerfPanel(list)}
    </div>
    ${reportBody(list)}
    ${monthlyPanel(all)}
  </div>`;
}
function donut(segs){
  const total=segs.reduce((s,x)=>s+x[1],0); let acc=0;
  const stops= total ? segs.filter(s=>s[1]).map(s=>{ const a=acc/total*360; acc+=s[1]; return `${s[2]} ${a.toFixed(1)}deg ${(acc/total*360).toFixed(1)}deg`; }).join(',') : 'var(--surface-3) 0 360deg';
  return `<div class="donut-wrap"><div class="donut" style="background:conic-gradient(${stops})"><b>${total}</b></div>
    <div class="legend" style="flex-direction:column;gap:8px;margin:0">${segs.map(s=>`<span><i style="background:${s[2]}"></i>${s[0]}: <b>${s[1]}</b>${total?` <span class="muted">(${Math.round(s[1]/total*100)}%)</span>`:''}</span>`).join('')}</div></div>`;
}
function barsHtml(rows){
  if(!rows.length) return emptyHtml('chart-no-axes-column','لا توجد بيانات كافية');
  const max=Math.max(1,...rows.map(r=>r.value));
  return `<div class="bars">${rows.map(r=>`<div class="bar-row"><span class="l" title="${esc(r.label)}">${esc(r.label)}</span><div class="bar-track"><div class="bar-fill" style="width:${r.value/max*100}%;background:${r.color}"></div></div><span class="n">${r.value}</span></div>`).join('')}</div>`;
}
function categoryRows(list){ const m={}; list.forEach(c=>{ const k=c.category||'غير مصنّفة'; m[k]=(m[k]||0)+1; }); return Object.entries(m).sort((a,b)=>b[1]-a[1]).map(([label,value])=>({label,value})); }
function consultantPerfPanel(list){
  const by={};
  list.forEach(c=>{ if(!c.answeredAt || c.status==='declined') return; const k=c.answeredByUid||c.answeredBy||'—'; const name=(userByUid(c.answeredByUid)||{}).name||c.answeredBy||'—'; by[k]=by[k]||{name,n:0,h:0,on:0}; const h=hoursBetween(c.assignedAt||c.createdAt,c.answeredAt)||0; by[k].n++; by[k].h+=h; if(h<=SLA.lateH) by[k].on++; });
  const rows=Object.values(by);
  const sources={}; list.forEach(c=>{ const k=c.source||'غير محدد'; sources[k]=(sources[k]||0)+1; });
  if(rows.length<=1) return `<div class="panel"><div class="panel-head"><h3>${ic('inbox')}مصادر الاستشارات</h3></div><div class="panel-body">${barsHtml(Object.entries(sources).sort((a,b)=>b[1]-a[1]).map(([label,value])=>({label,value,color:'var(--gold)'})))}</div></div>`;
  return `<div class="panel"><div class="panel-head"><h3>${ic('users')}أداء المستشارين</h3></div><div class="panel-body flush"><div class="tbl-wrap"><table class="rtable compact"><thead><tr><th>المستشار</th><th>المجاب</th><th>متوسط الزمن</th><th>الالتزام</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td data-label="المستشار">${esc(r.name)}</td><td data-label="المجاب">${r.n}</td><td data-label="متوسط الزمن">${fmtDur(r.h/r.n)}</td><td data-label="الالتزام">${Math.round(r.on/r.n*100)}%</td></tr>`).join('')}</tbody></table></div></div></div>`;
}
function reportTable(list, extra){
  if(!list.length) return emptyHtml('file-search','لا توجد بيانات في هذه الفترة');
  return `<div class="tbl-wrap"><table class="rtable compact"><thead><tr><th>الرقم</th><th>العنوان</th><th>السائل</th><th>التاريخ</th><th>الحالة</th><th>${extra||'زمن الإجابة'}</th></tr></thead><tbody>
    ${list.map(c=>`<tr class="clickable" data-open="${c.id}"><td data-label="الرقم"><span class="num-badge">${esc(c.number)||'—'}</span></td><td data-label="العنوان">${esc(c.subject)||'—'}</td><td data-label="السائل">${esc(c.askerName)||'—'}</td><td data-label="التاريخ">${esc(cDate(c))}</td><td data-label="الحالة">${stageChip(c)}</td><td data-label="${extra||'زمن الإجابة'}">${slaChip(c)}</td></tr>`).join('')}</tbody></table></div>`;
}
function reportRows(list){
  const t=state.report.type;
  if(t==='answered') return list.filter(c=>c.answeredAt && c.status!=='declined');
  if(t==='open') return sortByUrgency(list.filter(c=>c.status==='pending'));
  return list.slice().sort((a,b)=>cDate(b).localeCompare(cDate(a)));
}
function reportBody(list){
  const t=state.report.type, title=(REPORT_TYPES.find(x=>x[0]===t)||[])[1];
  let body='';
  if(t==='category'){
    const rows=categoryRows(list), tot=list.length||1;
    body=`<div class="tbl-wrap"><table class="rtable compact"><thead><tr><th>التصنيف</th><th>العدد</th><th>النسبة</th><th>المنشور</th></tr></thead><tbody>${rows.map(r=>`<tr><td data-label="التصنيف">${esc(r.label)}</td><td data-label="العدد">${r.value}</td><td data-label="النسبة">${Math.round(r.value/tot*100)}%</td><td data-label="المنشور">${list.filter(c=>(c.category||'غير مصنّفة')===r.label && c.status==='published').length}</td></tr>`).join('')}</tbody></table></div>`;
  } else if(t==='executive'){
    const done=list.filter(c=>['answered','to_publish','published'].includes(c.status)).length, open=list.filter(c=>c.status==='pending'), late=open.filter(c=>flags(c).late).length, p=perfStats(list);
    const top=categoryRows(list).filter(r=>r.label!=='غير مصنّفة')[0];
    const R=state.report;
    body=`<div style="font-size:15px;line-height:2.1">
      <p>${R.from||R.to?`خلال الفترة من <b>${esc(R.from||'البداية')}</b> إلى <b>${esc(R.to||'اليوم')}</b>`:'منذ بدء العمل بالنظام'}، ورد إلى المكتب <b>${list.length}</b> استشارة، أُجيب عن <b>${done}</b> منها بنسبة إنجاز <b>${list.length?Math.round(done/list.length*100):0}%</b>، ونُشر <b>${list.filter(c=>c.status==='published').length}</b>.</p>
      <p>بلغ متوسط زمن الإجابة <b>${p.avgH!=null?fmtDur(p.avgH):'—'}</b>، ونسبة الالتزام بالمهلة المعتمدة (${SLA.lateH} ساعة) <b>${p.compliance!=null?p.compliance+'%':'—'}</b>.</p>
      <p>يوجد حالياً <b>${open.length}</b> استشارة قيد الإجابة${late?`، منها <b style="color:var(--warn)">${late}</b> متأخرة تحتاج متابعة`:''}.${top?` وأكثر التصنيفات وروداً: <b>${esc(top.label)}</b> (${top.value}).`:''}</p></div>`;
  } else if(t==='financial'){
    const unit=+state.settings.unitPrice||0, rows=list.filter(c=>c.status!=='declined');
    body=`<div class="notice">${ic('coins')}<span>قيمة الاستشارة الواحدة: <b>${unit} ر.ق</b> (تُعدَّل من الإعدادات). الاستشارات المعتذر عنها غير محتسبة.</span></div>
      ${rows.length?`<div class="tbl-wrap"><table class="rtable compact"><thead><tr><th>الرقم</th><th>التاريخ</th><th>الحالة</th><th>المبلغ (ر.ق)</th></tr></thead><tbody>${rows.map(c=>`<tr><td data-label="الرقم"><span class="num-badge">${esc(c.number)||'—'}</span></td><td data-label="التاريخ">${esc(cDate(c))}</td><td data-label="الحالة">${stageChip(c)}</td><td data-label="المبلغ">${unit}</td></tr>`).join('')}</tbody></table></div><div class="table-total">الإجمالي: ${rows.length} × ${unit} = ${rows.length*unit} ر.ق</div>`:emptyHtml('coins','لا توجد استشارات في الفترة')}`;
  } else body=reportTable(reportRows(list));
  return `<div class="panel"><div class="panel-head"><h3>${ic('file-text')}${esc(title)}</h3></div><div class="panel-body ${['executive','financial'].includes(t)?'':'flush'}">${body}</div></div>`;
}
function monthlyPanel(all){
  const months=[...new Set(all.map(c=>monthKey(c.createdAt||cDate(c))))].sort().reverse();
  const sel=months.includes(state.report.month)?state.report.month:(months[0]||'');
  const list=sel?all.filter(c=>monthKey(c.createdAt||cDate(c))===sel):[];
  const done=list.filter(c=>['answered','to_publish','published'].includes(c.status)).length;
  return `<div class="panel"><div class="panel-head"><h3>${ic('calendar-range')}التقرير الشهري</h3><span class="spacer"></span>
    <select id="rMonth" class="tb-select" style="max-width:180px">${months.length?months.map(m=>`<option value="${m}" ${m===sel?'selected':''}>${monthLabel(m)}</option>`).join(''):'<option>لا توجد بيانات</option>'}</select>
    <button class="btn btn-sm no-print" data-action="export-month">${ic('sheet')}تصدير</button><button class="btn btn-sm btn-primary no-print" data-action="official-report">${ic('printer')}تقرير رسمي</button></div>
    <div class="panel-body"><div class="kpis" style="margin-bottom:0">
      <div class="kpi" style="cursor:default"><span class="kpi-ic">${ic('inbox')}</span><span><div class="kpi-num">${list.length}</div><div class="kpi-lbl">رصيد الشهر</div></span></div>
      <div class="kpi tone-ok" style="cursor:default"><span class="kpi-ic">${ic('check')}</span><span><div class="kpi-num">${done}</div><div class="kpi-lbl">المنجزة</div></span></div>
      <div class="kpi tone-warn" style="cursor:default"><span class="kpi-ic">${ic('hourglass')}</span><span><div class="kpi-num">${list.length-done}</div><div class="kpi-lbl">غير المنجزة</div></span></div>
      <div class="kpi tone-gold" style="cursor:default"><span class="kpi-ic">${ic('percent')}</span><span><div class="kpi-num">${list.length?Math.round(done/list.length*100):0}%</div><div class="kpi-lbl">نسبة الإنجاز</div></span></div>
    </div></div><div class="panel-body flush" style="border-top:1px solid var(--border)">${reportTable(list)}</div></div>`;
}
function setRangePreset(p){
  const d=new Date(), pad=n=>String(n).padStart(2,'0'), f=x=>x.getFullYear()+'-'+pad(x.getMonth()+1)+'-'+pad(x.getDate());
  if(p==='month'){ state.report.from=f(new Date(d.getFullYear(),d.getMonth(),1)); state.report.to=f(d); }
  else if(p==='last'){ state.report.from=f(new Date(d.getFullYear(),d.getMonth()-1,1)); state.report.to=f(new Date(d.getFullYear(),d.getMonth(),0)); }
  else if(p==='year'){ state.report.from=d.getFullYear()+'-01-01'; state.report.to=f(d); }
  else { state.report.from=''; state.report.to=''; }
  renderContent(true);
}
function csvDownload(headers, rows, name){
  const csv='﻿'+[headers,...rows].map(r=>r.map(v=>`"${String(v==null?'':v).replace(/"/g,'""')}"`).join(',')).join('\r\n');
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'})); a.download=name; a.click();
}
function consultCsvRows(list){ return list.map(c=>[c.number, cDate(c), c.subject, c.askerName, c.askerCountry, c.category, c.priority, stageLabel(c), fmtDate(c.answeredAt), c.answeredAt?fmtDur(hoursBetween(c.assignedAt||c.createdAt,c.answeredAt)):'' ]); }
const CSV_HEAD=['الرقم','التاريخ','العنوان','السائل','البلد','التصنيف','الأولوية','الحالة','تاريخ الإجابة','زمن الإجابة'];
function exportReportCsv(){
  const R=state.report, list=live().filter(c=>inRange(cDate(c),R.from,R.to));
  const tag=(R.from||'البداية')+'_'+(R.to||'اليوم');
  if(R.type==='financial'){ const u=+state.settings.unitPrice||0, rows=list.filter(c=>c.status!=='declined'); csvDownload(['الرقم','التاريخ','الحالة','المبلغ (ر.ق)'], [...rows.map(c=>[c.number,cDate(c),stageLabel(c),u]), ['','','الإجمالي',rows.length*u]], 'تقرير_مالي_'+tag+'.csv'); }
  else if(R.type==='category'){ csvDownload(['التصنيف','العدد'], categoryRows(list).map(r=>[r.label,r.value]), 'تقرير_التصنيفات_'+tag+'.csv'); }
  else csvDownload(CSV_HEAD, consultCsvRows(reportRows(list)), 'تقرير_'+R.type+'_'+tag+'.csv');
  logAudit('تصدير تقرير '+R.type);
}
function exportMonthCsv(){
  const all=live(); const months=[...new Set(all.map(c=>monthKey(c.createdAt||cDate(c))))].sort().reverse();
  const sel=months.includes(state.report.month)?state.report.month:months[0]; if(!sel) return;
  csvDownload(CSV_HEAD, consultCsvRows(all.filter(c=>monthKey(c.createdAt||cDate(c))===sel)), 'التقرير_الشهري_'+sel+'.csv');
  logAudit('تصدير تقرير شهري '+sel);
}
async function reportPdf(){
  const area=$('reportArea'); if(!area) return;
  toast('جارٍ إنشاء ملف PDF…');
  try{
    await Promise.all([ window.html2canvas?null:loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js'), window.jspdf?null:loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js') ]);
    const bg=getComputedStyle(document.body).backgroundColor;
    const canvas=await window.html2canvas(area,{scale:2, backgroundColor:bg, onclone:d=>d.querySelectorAll('.no-print').forEach(x=>x.style.display='none')});
    const { jsPDF }=window.jspdf; const pdf=new jsPDF('p','pt','a4');
    const W=pdf.internal.pageSize.getWidth(), H=pdf.internal.pageSize.getHeight(), w=W-40, h=canvas.height*w/canvas.width;
    const img=canvas.toDataURL('image/png'); let left=h, pos=20;
    pdf.addImage(img,'PNG',20,pos,w,h); left-=(H-40);
    while(left>0){ pos=left-h+20; pdf.addPage(); pdf.addImage(img,'PNG',20,pos,w,h); left-=(H-40); }
    pdf.save('تقرير_الاستشارات_'+todayStr()+'.pdf'); logAudit('تنزيل تقرير PDF');
  }catch(e){ console.error(e); toast('تعذّر إنشاء PDF — تحقق من الاتصال','warn'); }
}

/* ===================== MESSAGES ===================== */
function highlightNums(t){ return esc(t).replace(/(رقمها|رقم)(\s+)(\d{3,})/g,(m,a,b,n)=>`${a}${b}<span class="num-inline">${n}</span>`); }
function messagesView(){
  const msgs=state.messages, byId={}; msgs.forEach(m=>byId[m.id]=m);
  const rt=state.replyTo && byId[state.replyTo];
  return `<div class="panel"><div class="panel-head"><h3>${ic('messages-square')}المحادثة</h3><span class="muted">آخر ${msgs.length} رسالة</span></div><div class="panel-body">
    <div class="chat" id="chatThread">${msgs.length?msgs.map(m=>{ const mine=isMyMessage(m); const q=m.replyTo&&byId[m.replyTo];
      if(m.system) return `<div class="bubble system">${ic('info','ico-sm')} ${highlightNums(m.text)} <span class="muted">— ${esc(m.fromName||'')} · ${fmtDateTime(m.ts)}</span></div>`;
      return `<div class="bubble ${mine?'mine':'theirs'}"><div class="meta">${esc(m.fromName||((m.from||m.fromRole)==='admin'?state.profiles.admin.name:state.profiles.consultant.name))} — ${fmtDateTime(m.ts)}</div>${q?`<div class="quote">${esc((q.text||'').slice(0,90))}</div>`:''}<div>${highlightNums(m.text)}</div><button class="reply-btn no-print" data-action="reply" data-id="${m.id}">${ic('reply','ico-sm')}رد</button></div>`; }).join('') : emptyHtml('message-square','لا توجد رسائل بعد','ابدأ المحادثة من الأسفل')}</div>
    ${rt?`<div class="reply-preview"><span><span class="muted">رد على:</span> ${esc((rt.text||'').slice(0,90))}</span><button class="btn btn-ghost btn-icon btn-sm" data-action="cancel-reply">${ic('x')}</button></div>`:''}
    <div class="inline-form" style="margin-top:12px"><input type="text" id="msgInput" placeholder="اكتب رسالتك…"><button class="btn btn-primary" data-action="send-msg">${ic('send')}إرسال</button></div>
  </div></div>`;
}
async function sendMsg(){
  const inp=$('msgInput'); const text=(inp?.value||'').trim(); if(!text) return;
  inp.value='';
  const data={ id:'m'+Date.now().toString(36)+Math.random().toString(36).slice(2,5), from:state.user.role, fromName:actorName(), text, ts:nowIso(), replyTo:state.replyTo||null };
  state.replyTo=null;
  await enqueue({ k:'m', append:data });
  setTimeout(()=>$('msgInput')?.focus(),50);
}

/* ===================== AUDIT LOG ===================== */
function auditView(){
  const logins={}, answered={};
  state.audit.forEach(a=>{ if(/تسجيل دخول/.test(a.action) && (a.actorRole==='consultant' || a.action==='تسجيل دخول المستشار')){ const d=(a.ts||'').slice(0,10); (logins[d]=logins[d]||[]).push(fmtTime(a.ts)); } });
  state.consultations.forEach(c=>(c.history||[]).forEach(h=>{ if(h.action==='تم إرسال الإجابة'){ const d=(h.ts||'').slice(0,10); (answered[d]=answered[d]||[]).push(num(c)); } }));
  const days=[...new Set([...Object.keys(logins),...Object.keys(answered)])].sort().reverse().slice(0,30);
  return `<div class="panel"><div class="panel-head"><h3>${ic('calendar-check')}نشاط المستشار — آخر 30 يوماً</h3></div><div class="panel-body flush">
    ${days.length?`<div class="tbl-wrap"><table class="rtable compact"><thead><tr><th>اليوم</th><th>أوقات الدخول</th><th>المُجاب عنها</th></tr></thead><tbody>${days.map(d=>`<tr><td data-label="اليوم">${esc(d)}</td><td data-label="الدخول">${(logins[d]||[]).map(esc).join('، ')||'<span class="muted">—</span>'}</td><td data-label="المُجاب"><div class="chips">${(answered[d]||[]).map(n=>`<span class="num-badge">${esc(n)}</span>`).join('')||'<span class="chip fl-late">لا يوجد</span>'}</div></td></tr>`).join('')}</tbody></table></div>`:emptyHtml('calendar-check','لا يوجد نشاط مسجّل')}
  </div></div>
  <div class="panel"><div class="panel-head"><h3>${ic('history')}سجل العمليات</h3><span class="muted">آخر ${state.audit.length} عملية</span></div><div class="panel-body flush">
    ${state.audit.length?`<div class="tbl-wrap"><table class="rtable compact"><thead><tr><th>الوقت</th><th>المستخدم</th><th>العملية</th><th>الجهاز</th></tr></thead><tbody>${state.audit.map(a=>`<tr><td data-label="الوقت">${fmtDateTime(a.ts)}</td><td data-label="المستخدم">${esc(a.actor)}</td><td data-label="العملية">${esc(a.action)}</td><td data-label="الجهاز" class="muted">${esc(a.device)}</td></tr>`).join('')}</tbody></table></div>`:emptyHtml('history','لا توجد عمليات مسجلة')}
  </div></div>`;
}

/* ===================== SETTINGS ===================== */
function dbUsage(){
  try{ const bytes=new Blob([JSON.stringify(raw.c||[])]).size; return { bytes, pct: Math.min(100, Math.round(bytes/1048487*100)) }; }catch(e){ return { bytes:0, pct:0 }; }
}
function settingsView(){
  const admin=isAdmin();
  const notif=('Notification' in window)?Notification.permission:'unsupported';
  const P=state.profiles;
  const u=dbUsage();
  const profBlock=(role,label)=>`<div class="panel"><div class="panel-head"><h3>${ic(role==='admin'?'shield-check':'user-check')}${label}</h3></div><div class="panel-body">
      <div class="field"><label class="lbl">الاسم</label><input type="text" id="pf_${role}_name" value="${esc(P[role].name)}"></div>
      <div class="form-grid">
        <div class="field"><label class="lbl">البريد الإلكتروني</label><input type="text" id="pf_${role}_email" value="${esc(P[role].email)}" dir="ltr"></div>
        <div class="field"><label class="lbl">الجوال</label><input type="text" id="pf_${role}_phone" value="${esc(P[role].phone)}" dir="ltr"></div>
      </div>
      <div class="form-grid">
        <div class="field"><label class="lbl">اسم المستخدم</label><input type="text" id="pf_${role}_username" value="${esc(P[role].username)}" dir="ltr" autocapitalize="off"></div>
        ${state.secure?'':`<div class="field"><label class="lbl">كلمة المرور</label><div class="pass-wrap"><input type="password" id="pf_${role}_password" value="${esc(P[role].password)}" dir="ltr"><button type="button" data-action="toggle-pass" data-for="pf_${role}_password" aria-label="إظهار">${ic('eye')}</button></div></div>`}
      </div>
      <button class="btn btn-primary" data-action="save-profile" data-role="${role}">${ic('save')}حفظ</button>
    </div></div>`;
  return `
  ${securityPanel()}
  ${admin?`<div class="grid-2">${profBlock('admin','بيانات المدير')}${profBlock('consultant','بيانات المستشار')}</div>`:`
  <div class="panel"><div class="panel-head"><h3>${ic('user-round')}حسابي</h3><span class="spacer"></span><span class="role-tag consultant">مستشار</span></div><div class="panel-body"><div class="kv-list">
    <div class="kv-row"><span class="k">الاسم</span><span class="v">${esc(P.consultant.name)}</span></div>
    <div class="kv-row"><span class="k">اسم المستخدم</span><span class="v" dir="ltr">${esc(P.consultant.username)}</span></div>
  </div><p class="muted" style="margin-bottom:0">لتعديل بيانات الدخول تواصل مع الإدارة.</p></div></div>`}
  <div class="panel"><div class="panel-head"><h3>${ic('monitor-smartphone')}هذا الجهاز</h3></div><div class="panel-body">
    <ul class="list-plain">
      <li>${ic('download')}<span class="grow"><b>تثبيت كتطبيق</b><div class="muted">${deferredInstall?'اضغط «تثبيت» ليظهر النظام كتطبيق على الشاشة الرئيسية':'من قائمة المتصفح اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية» (في آيفون: زر المشاركة ← إضافة إلى الشاشة الرئيسية)'}</div></span>${deferredInstall?`<button class="btn btn-sm btn-primary" data-action="install-app">تثبيت</button>`:''}</li>
      <li>${ic('bell')}<span class="grow"><b>إشعارات المتصفح</b><div class="muted">${notif==='granted'?'مفعّلة — تصلك تنبيهات الاستشارات والرسائل الجديدة حتى والنظام مغلق':notif==='denied'?'محظورة — فعّلها من إعدادات المتصفح':notif==='unsupported'?'غير مدعومة في هذا المتصفح':'غير مفعّلة'}</div></span>${notif==='default'?`<button class="btn btn-sm btn-primary" data-action="enable-notif">تفعيل</button>`:''}</li>${pushStatusRow()}
      <li>${ic('moon')}<span class="grow"><b>المظهر</b><div class="muted">الوضع الحالي: ${themeNow()==='dark'?'ليلي':'نهاري'}</div></span><button class="btn btn-sm" data-action="toggle-theme">تبديل</button></li>
      <li>${ic('refresh-cw')}<span class="grow"><b>المزامنة</b><div class="muted">${outbox.length?outbox.length+' تعديل محفوظ على الجهاز بانتظار الإرسال':'كل التعديلات متزامنة مع قاعدة البيانات'}</div></span>${outbox.length?`<button class="btn btn-sm" data-action="flush-now">إرسال الآن</button>`:''}</li>
    </ul>
  </div></div>
  ${snippetsPanel()}
  ${templatesPanel()}
  ${admin?bookmarkletPanel():''}
  ${admin?`<div class="grid-2">
    <div class="panel"><div class="panel-head"><h3>${ic('palette')}الهوية والإعدادات العامة</h3></div><div class="panel-body">
      <div class="field"><label class="lbl">شعار البرنامج</label><div class="btn-row">${state.settings.logoUrl?`<img src="${esc(state.settings.logoUrl)}" style="width:52px;height:52px;border-radius:12px;object-fit:cover;border:1px solid var(--border)">`:''}<label class="btn btn-sm" style="cursor:pointer">${ic('upload')}رفع شعار<input type="file" id="logoFile" accept="image/*" hidden></label>${state.settings.logoUrl?`<button class="btn btn-sm btn-ghost" data-action="remove-logo">${ic('x')}إزالة</button>`:''}</div></div>
      <div class="field"><label class="lbl">اسم الموقع في قالب الإجابة</label><input type="text" id="setSite" value="${esc(state.settings.siteName)}"></div>
      <div class="field"><label class="lbl">قيمة الاستشارة الواحدة (ر.ق) — للتقرير المالي</label><input type="number" id="setPrice" value="${esc(state.settings.unitPrice)}" min="0"></div>
      <button class="btn btn-primary" data-action="save-settings">${ic('save')}حفظ الإعدادات</button>
    </div></div>
    <div class="panel"><div class="panel-head"><h3>${ic('database')}البيانات والنسخ الاحتياطي</h3></div><div class="panel-body">
      <div class="field"><label class="lbl">سعة مستند الاستشارات (${(u.bytes/1024).toFixed(0)} ك.ب من 1024)</label>
        <div class="sla-track" style="margin:4px 0"><div class="sla-fill" style="width:${u.pct}%;background:${u.pct>80?'var(--danger)':u.pct>60?'var(--warn)':'var(--ok)'}"></div></div>
        <div class="muted">${u.pct}% مستخدمة — الأرشفة تعمل تلقائياً عند تجاوز 50%</div></div>
      <div class="field"><label class="lbl">الأرشيف الشهري</label>
        <div class="muted">${archivePeriods().length?`${state.consultations.filter(c=>c._arch).length} استشارة مؤرشفة في ${archivePeriods().length} شهراً — تظهر في النظام كالمعتاد`:'لا توجد استشارات مؤرشفة بعد'}</div>
        <button class="btn btn-sm" data-action="archive-now" style="margin-top:8px">${ic('archive')}أرشفة المغلقة منذ أكثر من ${ARCHIVE_AFTER_DAYS} يوماً</button></div>
      ${localBackupPanel()}
      <div class="field"><label class="lbl">النسخ اليومية التلقائية (آخر ${BACKUP_KEEP_DAYS} يوماً)</label>
        <div id="backupsList"><button class="btn btn-sm" data-action="load-backups">${ic('history')}عرض النسخ اليومية</button></div></div>
      <div class="btn-row"><button class="btn" data-action="export-backup">${ic('download')}تنزيل نسخة احتياطية</button><label class="btn" style="cursor:pointer">${ic('upload')}استعادة من نسخة<input type="file" id="restoreFile" accept="application/json" hidden></label></div>
    </div></div>
  </div>
  <div class="panel"><div class="panel-head"><h3>${ic('lightbulb')}المقترحات والملاحظات</h3></div><div class="panel-body">
    <div class="inline-form" style="margin-bottom:10px"><input type="text" id="sugInput" placeholder="اكتب مقترحاً جديداً…"><button class="btn btn-primary" data-action="add-sug">${ic('plus')}إضافة</button></div>
    ${(state.settings.suggestions||[]).length?`<ul class="list-plain">${state.settings.suggestions.map((s,i)=>`<li>${ic('dot')}<span class="grow">${esc(s)}</span><button class="btn btn-ghost btn-icon btn-sm" data-action="edit-sug" data-idx="${i}" title="تعديل">${ic('pencil')}</button><button class="btn btn-ghost btn-icon btn-sm" data-action="del-sug" data-idx="${i}" title="حذف">${ic('trash-2')}</button></li>`).join('')}</ul>`:emptyHtml('lightbulb','لا توجد مقترحات')}
  </div></div>`:''}`;
}
/* بريد الاسترجاع في الإعدادات */
let recoveryCache={}, recoveryLoading=false;
function recoveryValue(role){ const r=recoveryCache[role]; if(!r) return ''; const e=r.email||''; return isInternalEmail(e)?'':e; }
async function loadRecovery(){
  if(recoveryLoading) return; recoveryLoading=true;
  try{
    const roles=isAdmin()?['admin','consultant']:[state.user.role];
    for(const r of roles){ const u=(state.profiles[r]||{}).username; recoveryCache[r]=(u && await lookupLogin(u)) || { email:'' }; }
  }finally{ recoveryLoading=false; }
  if(state.view==='settings') softRefresh();
}
function recoveryPanel(){
  const role=state.user.role;
  if(!recoveryCache[role]) { setTimeout(loadRecovery,0); }
  const r=recoveryCache[role]||{};
  const cur=auth.currentUser && auth.currentUser.email;
  const shown=isInternalEmail(cur)?'':(cur||'');
  return `<div class="section-title" style="margin-top:20px">${ic('mail','ico-sm')}بريد الاسترجاع لحسابي</div>
    <div class="inline-form"><input type="email" id="myEmail" dir="ltr" value="${esc(shown)}" placeholder="${esc(recoveryEmail(state.user.username, role))}"><button class="btn" data-action="change-my-email">${ic('mail-check')}تحديث البريد</button></div>
    <p class="muted">${r.pending?'بانتظار تأكيد البريد الجديد '+esc(r.pending)+' — افتح رابط التأكيد الذي وصله. ':''}تصل إليه روابط «نسيت كلمة المرور؟»${shown?'':' — لا يوجد بريد استرجاع بعد'}.</p>`;
}
async function changeMyEmail(){
  const ne=(($('myEmail')?.value)||'').trim().toLowerCase();
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ne)){ toast('اكتب بريداً صحيحاً','warn'); return; }
  const u=auth.currentUser; if(!u) return;
  if(ne===String(u.email).toLowerCase()){ toast('هذا هو البريد الحالي'); return; }
  try{
    try{ await verifyBeforeUpdateEmail(u, ne); }
    catch(e){
      if(e.code!=='auth/requires-recent-login') throw e;
      const pw=await promptModal({ title:'تأكيد بكلمة المرور', text:'لأمان حسابك، اكتب كلمة مرورك الحالية لتغيير البريد.', confirm:'متابعة', icon:'lock', required:true, multiline:false });
      if(!pw) return;
      await reauthFlexible(u, pw); await verifyBeforeUpdateEmail(u, ne);
    }
    await setLoginId(state.user.username, u.email, state.user.role, ne);
    recoveryCache[state.user.role]={ email:u.email, pending:ne };
    toast('أُرسل رابط تأكيد إلى '+maskEmail(ne)+' — بعد فتحه يصبح بريد الاسترجاع'); logAudit('طلب تغيير بريد الاسترجاع');
    softRefresh();
  }catch(e){ toast('تعذّر تحديث البريد'+(e.code?' ('+e.code+')':''),'err'); }
}
function securityPanel(){
  if(state.secure){
    return `<div class="panel"><div class="panel-head"><h3>${ic('shield-check')}الأمان</h3><span class="spacer"></span><span class="chip st-published">${ic('lock','ico-sm')}الدخول الآمن مفعّل</span></div><div class="panel-body">
      <p class="muted" style="margin-top:0">كلمات المرور محفوظة مشفّرة لدى Google ولا تظهر في قاعدة البيانات.</p>
      <div class="section-title">${ic('key-round','ico-sm')}تغيير كلمة مروري</div>
      <div class="form-grid"><div class="field"><label class="lbl">الحالية</label><input type="password" id="pwCur" dir="ltr"></div><div class="field"><label class="lbl">الجديدة</label><input type="password" id="pwNew" dir="ltr"></div><div class="field"><label class="lbl">تأكيد الجديدة</label><input type="password" id="pwNew2" dir="ltr"></div></div>
      <button class="btn btn-primary" data-action="change-my-pass">${ic('key-round')}تغيير كلمة المرور</button>
      ${recoveryPanel()}
      ${isAdmin()?`<div class="section-title" style="margin-top:20px">${ic('user-cog','ico-sm')}تعيين كلمة مرور جديدة للمستشار</div>
      <div class="form-grid"><div class="field"><label class="lbl">البريد الإلكتروني (للاسترجاع)</label><input type="email" id="cpEmail" dir="ltr" value="${esc(recoveryValue('consultant'))}" placeholder="${esc(recoveryEmail(state.profiles.consultant.username,'consultant'))}"></div>
      <div class="field"><label class="lbl">كلمة المرور الجديدة</label><input type="text" id="cpNew" dir="ltr" placeholder="كلمة المرور الجديدة للمستشار"></div></div>
      <button class="btn" data-action="reset-consultant-pass">${ic('key-round')}تعيين</button>
      <p class="muted">استخدمها إن نسي المستشار كلمة مروره، أو لتغيير بريد استرجاعه. تتوقف القديمة فوراً. ويمكن للمستشار أيضاً استخدام «نسيت كلمة المرور؟» من شاشة الدخول.</p>`:''}
    </div></div>`;
  }
  if(!isAdmin()) return '';
  return `<div class="notice warn" style="flex-direction:column;gap:6px">${ic('shield-alert')}<b>الدخول الآمن غير مفعّل بعد</b>
    <span>${state.authMissing?'خدمة تسجيل الدخول في Firebase غير مفعّلة. فعّلها من الرابط ثم سجّل الخروج والدخول مرة واحدة، وسيتم التأمين تلقائياً:<br><a href="https://console.firebase.google.com/project/aq-consults/authentication/providers" target="_blank" rel="noopener"><b>تفعيل Email/Password في Firebase</b></a>':'سجّل الخروج ثم الدخول مرة واحدة لتفعيله تلقائياً.'}</span></div>`;
}
function templatesPanel(){
  const T=templates(); const cats=['_',...CATEGORIES];
  return `<div class="panel"><div class="panel-head"><h3>${ic('layout-list')}قوالب الإجابة حسب التصنيف</h3><span class="muted">تُدرج من زر «قالب» في المحرر</span></div><div class="panel-body">
    <div class="field"><label class="lbl">التصنيف</label><select id="tplCat">${cats.map(c=>`<option value="${esc(c)}">${c==='_'?'القالب العام (بدون تصنيف)':esc(c)}</option>`).join('')}</select></div>
    <div class="field"><textarea id="tplText" style="min-height:150px;font-family:var(--font-text);font-size:17px">${esc(T['_'])}</textarea></div>
    <button class="btn btn-primary" data-action="save-template">${ic('save')}حفظ القالب</button>
  </div></div>`;
}
function bookmarkletPanel(){
  return `<div class="panel"><div class="panel-head"><h3>${ic('bookmark-plus')}زر «إرسال للنظام»</h3><span class="muted">ينقل الاستشارة من الموقع الرسمي بنقرة</span></div><div class="panel-body">
    <ol style="margin:0 0 12px;padding-right:20px;line-height:2">
      <li>أظهر شريط المفضلة في المتصفح (<span class="kbd" dir="ltr">Ctrl+Shift+B</span>).</li>
      <li>اسحب هذا الزر وأفلته في شريط المفضلة: <a class="btn btn-gold btn-sm" href="${esc(bookmarkletCode())}" onclick="event.preventDefault();" draggable="true" title="اسحبني إلى شريط المفضلة">${ic('send')}إرسال للنظام</a></li>
      <li>افتح صفحة الاستشارة في الموقع الرسمي واضغط الزر من شريط المفضلة، فتُفتح صفحة الإضافة هنا والحقول معبّأة. يمكنك تحديد نص الاستشارة أولاً لنتيجة أدق.</li>
    </ol>
    <button class="btn btn-sm btn-ghost" data-action="copy-bookmarklet">${ic('copy')}أو انسخ الكود لإضافته يدوياً</button>
  </div></div>`;
}
async function renderBackupsList(){
  const box=$('backupsList'); if(!box) return;
  box.innerHTML='<span class="muted">جارٍ التحميل…</span>';
  try{
    const list=await listBackups();
    box.innerHTML = list.length ? `<ul class="list-plain">${list.map(d=>`<li>${ic('calendar','ico-sm')}<span class="grow"><b>${esc(d.day)}</b><div class="muted">${Math.round(d.parts.reduce((s,p)=>s+p.size,0)/1024)} ك.ب</div></span><button class="btn btn-ghost btn-sm" data-action="download-day" data-day="${esc(d.day)}">${ic('download','ico-sm')}تنزيل</button><button class="btn btn-sm btn-outline" data-action="restore-day" data-day="${esc(d.day)}">${ic('rotate-ccw','ico-sm')}استعادة</button></li>`).join('')}</ul>` : '<span class="muted">لا توجد نسخ يومية بعد — تُنشأ تلقائياً مع أول دخول كل يوم</span>';
    refreshIcons();
  }catch(e){ box.innerHTML='<span class="muted" style="color:var(--danger)">تعذّر تحميل القائمة</span>'; }
}
function snippetsPanel(){
  return `<div class="panel"><div class="panel-head"><h3>${ic('quote')}مكتبة المقاطع الجاهزة</h3><span class="muted">آيات وأدعية وعبارات متكررة تُدرج في الإجابة بنقرة</span></div><div class="panel-body">
    ${state.snippets.length?`<ul class="list-plain">${state.snippets.map((s,i)=>`<li>${ic('quote','ico-sm')}<span class="grow"><b>${esc(s.title)}</b><div class="muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.text)}</div></span><button class="btn btn-ghost btn-icon btn-sm" data-action="edit-snippet" data-idx="${i}" title="تعديل">${ic('pencil')}</button><button class="btn btn-ghost btn-icon btn-sm" data-action="del-snippet" data-idx="${i}" title="حذف">${ic('trash-2')}</button></li>`).join('')}</ul>`:emptyHtml('quote','لا توجد مقاطع بعد')}
    <button class="btn btn-outline" data-action="add-snippet" style="margin-top:10px">${ic('plus')}إضافة مقطع</button>
  </div></div>`;
}
async function snippetModal(s){
  return openModal({ icon:'quote', title:s?'تعديل المقطع':'مقطع جديد', body:`<div class="field"><label class="lbl">العنوان</label><input type="text" id="snT" value="${esc(s?s.title:'')}" placeholder="مثال: دعاء ختامي"></div><div class="field"><label class="lbl">النص</label><textarea id="snX" style="min-height:140px;font-family:var(--font-text);font-size:17px">${esc(s?s.text:'')}</textarea></div><div id="snErr" class="muted" style="color:var(--danger)"></div>`,
    actions:[{label:'حفظ', cls:'btn-primary', value:()=>{ const t=$('snT').value.trim(), x=$('snX').value.trim(); if(!t||!x){ $('snErr').textContent='العنوان والنص مطلوبان'; return undefined; } return {title:t, text:x}; }},{label:'إلغاء', result:null}] });
}
async function saveSnippets(items){ const r=await enqueue({ k:'sn', replace:items }); afterCommit(r,'تم حفظ المقاطع'); }
async function saveProfile(role){
  const g=f=>($('pf_'+role+'_'+f)?.value||'').trim();
  const old=state.profiles[role];
  const np={ name:g('name')||old.name, email:g('email'), phone:g('phone'), username:g('username')||old.username, password: state.secure ? '' : (g('password')||old.password) };
  const other=state.profiles[role==='admin'?'consultant':'admin'];
  if(np.username.toLowerCase()===String(other.username||'').toLowerCase()){ toast('اسم المستخدم مستخدم للحساب الآخر — اختر اسماً مختلفاً','warn'); return; }
  const next={ ...state.profiles, [role]:np };
  if(state.secure && normUser(np.username)!==normUser(old.username)){
    try{
      const li=await lookupLogin(old.username);
      if(li && li.email){ await setDoc(await loginIdRef(np.username), { email:li.email, role, updatedAt:nowIso(), ...(li.pending?{pending:li.pending}:{}) }); await deleteDoc(await loginIdRef(old.username)).catch(()=>{}); }
      const m=await getDoc(secRef('usernames')); const map={ ...((m.exists()&&m.data().map)||{}) }; const ok=await userKey(old.username), em=map[ok]||map[normUser(old.username)];
      if(em){ delete map[ok]; delete map[normUser(old.username)]; await setDoc(secRef('usernames'), { map, updatedAt:nowIso() }); } }
    catch(e){ toast('تعذّر تغيير اسم المستخدم ('+(e.code||'')+')','err'); return; }
  }
  const r=await enqueue({ k:'p', replace:next });
  if(role==='consultant' && np.name!==old.name) enqueue({ k:'c', rename:{ from:old.name, to:np.name }, silent:true });
  if(role===state.user.role && !state.secure) lsSet('aq_session', JSON.stringify({ role, h:hashCred(np.username, np.password) }));
  afterCommit(r,'تم الحفظ'); logAudit('تحديث بيانات '+(role==='admin'?'المدير':'المستشار'));
}
function resizeImage(file, max){
  return new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>{ const img=new Image(); img.onload=()=>{ let w=img.width,h=img.height; if(w>h){ if(w>max){ h=Math.round(h*max/w); w=max; } } else if(h>max){ w=Math.round(w*max/h); h=max; } const cv=document.createElement('canvas'); cv.width=w; cv.height=h; cv.getContext('2d').drawImage(img,0,0,w,h); res(cv.toDataURL('image/png')); }; img.onerror=rej; img.src=r.result; }; r.onerror=rej; r.readAsDataURL(file); });
}
function backupPayload(){
  const archived=[]; archivePeriods().forEach(per=>(raw['ar:'+per]||[]).forEach(x=>archived.push(x)));
  const payload={ consultations:[...(raw.c||[]), ...archived.filter(x=>x && !(raw.c||[]).some(y=>y&&y.id===x.id))], messages:raw.m||[], audit:raw.a||[], profiles:state.profiles, logoUrl:state.settings.logoUrl, suggestions:raw.s||[], settings:raw.st||{}, snippets:state.snippets, exportedAt:nowIso(), version:3 };
  return payload;
}
function exportBackup(){
  const payload=backupPayload();
  const el=document.createElement('a'); el.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'})); el.download='نسخة_احتياطية_'+todayStr()+'.json'; el.click();
  logAudit('تنزيل نسخة احتياطية');
}
async function restoreBackup(file){
  let payload; try{ payload=JSON.parse(await file.text()); }catch(e){ toast('ملف غير صالح','err'); return; }
  return restorePayload(payload, 'ملف');
}
async function restorePayload(payload, label){
  const n=(payload.consultations||[]).length;
  const ok=await confirmModal({ title:'استعادة نسخة احتياطية', text:'سيتم استبدال البيانات الحالية بنسخة «'+label+'» ('+n+' استشارة). يُنزَّل قبلها ملف بالبيانات الحالية على جهازك. هل أنت متأكد؟', confirm:'استعادة', icon:'upload', danger:true });
  if(!ok) return;
  exportBackup();
  if(Array.isArray(payload.consultations)) enqueue({ k:'c', replace:payload.consultations, silent:true });
  if(Array.isArray(payload.messages)) enqueue({ k:'m', replace:payload.messages, silent:true });
  if(Array.isArray(payload.audit) && !state.secure) enqueue({ k:'a', replace:payload.audit, silent:true });
  if(Array.isArray(payload.suggestions)) enqueue({ k:'s', replace:payload.suggestions, silent:true });
  if(payload.profiles){ const pa={...state.profiles.admin, ...(payload.profiles.admin||{})}, pc={...state.profiles.consultant, ...(payload.profiles.consultant||{})}; if(state.secure){ pa.password=''; pc.password=''; pa.username=state.profiles.admin.username; pc.username=state.profiles.consultant.username; } enqueue({ k:'p', replace:{ admin:pa, consultant:pc }, silent:true }); }
  if(payload.logoUrl!==undefined) enqueue({ k:'b', replace:{ logoUrl:payload.logoUrl||'' }, silent:true });
  if(payload.settings) enqueue({ k:'st', replace:payload.settings, silent:true });
  const r=await (Array.isArray(payload.snippets) ? enqueue({ k:'sn', replace:payload.snippets }) : flushWait('none'));
  softRefresh(); toast('تمت الاستعادة بنجاح'); logAudit('استعادة نسخة احتياطية «'+label+'» ('+n+' استشارة)');
}

/* ===================== الأرشفة الشهرية (إزالة حد الحجم) =====================
   الاستشارات المغلقة منذ أكثر من 60 يوماً تُنقل إلى مستندات أرشيف شهرية مستقلة،
   فيبقى مستند الاستشارات الرئيسي خفيفاً مهما زاد العدد. تظهر في النظام كأنها في مكان واحد. */
const ARCHIVE_AFTER_DAYS=60;
function archivePeriods(){ const v=raw.ai||server.ai||{}; return Array.isArray(v.periods)?v.periods:[]; }
function closedTime(n){ return new Date(n.closedAt||n.publishedAt||n.archivedAt||0).getTime(); }
async function archiveNow(auto){
  if(!isAdmin()) return 0;
  await flush(true).catch(()=>{});
  const cutoff=Date.now()-ARCHIVE_AFTER_DAYS*864e5;
  try{
    const moved=await runTransaction(db, async tx=>{
      const arr=parseVal(await tx.get(kref('c')))||[];
      const idx=parseVal(await tx.get(kref('ai')))||{ periods:[] };
      const move=arr.filter(x=>{ if(!x||x.deleted) return false; const n=normalize(x); return isClosed(n) && closedTime(n)>0 && closedTime(n)<cutoff; });
      if(!move.length) return 0;
      const by={};
      move.forEach(x=>{ const d=new Date(closedTime(normalize(x))); const per=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); (by[per]=by[per]||[]).push(x); });
      const cur={};
      for(const per of Object.keys(by)) cur[per]=parseVal(await tx.get(kref('ar:'+per)))||[];
      const ids=new Set(move.map(x=>x.id));
      tx.set(kref('c'), { value:JSON.stringify(arr.filter(x=>!x||!ids.has(x.id))), updatedAt:Date.now() });
      for(const per of Object.keys(by)){ const ex=new Set(cur[per].map(x=>x.id)); tx.set(kref('ar:'+per), { value:JSON.stringify([...cur[per], ...by[per].filter(x=>!ex.has(x.id))]), updatedAt:Date.now() }); }
      const periods=[...new Set([...(idx.periods||[]), ...Object.keys(by)])].sort();
      tx.set(kref('ai'), { value:JSON.stringify({ periods }), updatedAt:Date.now() });
      return move.length;
    });
    if(moved){ logAudit('أرشفة '+moved+' استشارة مغلقة'+(auto?' (تلقائياً)':'')); }
    if(!auto) toast(moved?('تمت أرشفة '+moved+' استشارة مغلقة'):'لا توجد استشارات مغلقة منذ أكثر من '+ARCHIVE_AFTER_DAYS+' يوماً', moved?'ok':'warn');
    return moved;
  }catch(e){ console.error('archive', e); if(!auto) toast('تعذّرت الأرشفة — تحقق من الاتصال','err'); return 0; }
}
/* سجل العمليات: المستند القديم (للقراءة فقط) + المجموعة الجديدة غير القابلة للتعديل أو الحذف */
let auditLive=[];
function mergeAudit(){
  const all=[...auditLive, ...(raw.a||[]).filter(Boolean)];
  state.audit=all.sort((a,b)=>(b.ts||'').localeCompare(a.ts||'')).slice(0,500);
}
/* أي تعديل على استشارة مؤرشفة يعيدها أولاً إلى المستند الرئيسي */
function unarchiveIfNeeded(c){
  if(!c || !c._arch) return;
  const k='ar:'+c._arch, rec=(raw[k]||[]).find(x=>x && x.id===c.id);
  if(!rec) return;
  enqueue({ k:'c', create:rec, silent:true, quiet:true });
  enqueue({ k, remove:c.id, silent:true, quiet:true });
}

/* ===================== النسخ الاحتياطي اليومي التلقائي =====================
   أول دخول في كل يوم (من أي جهاز) يحفظ لقطة كاملة داخل قاعدة البيانات. تُحفظ آخر 30 يوماً. */
const BACKUP_KEEP_DAYS=30;
async function dailyBackup(){
  const day=todayStr();
  if(lsGet('aq_backup_day')===day) return;
  const parts={ c:server.c, m:server.m };
  archivePeriods().forEach(per=>{ if(server['ar:'+per]!=null) parts['ar_'+per]=server['ar:'+per]; });
  let wrote=0;
  for(const [key,val] of Object.entries(parts)){
    if(val==null) continue;
    try{ await setDoc(doc(db,'backups',day+'__'+key), { day, key, value:JSON.stringify(val), at:nowIso(), by:state.user.role }); wrote++; }
    catch(e){ /* موجودة مسبقاً لهذا اليوم (القواعد تمنع الاستبدال) */ }
  }
  lsSet('aq_backup_day', day);
  if(wrote && isAdmin()) logAudit('نسخة احتياطية يومية تلقائية');
}
async function listBackups(){
  const s=await getDocs(collection(db,'backups'));
  const days={};
  s.docs.forEach(d=>{ const x=d.data(); (days[x.day]=days[x.day]||[]).push({ id:d.id, key:x.key, size:(x.value||'').length, at:x.at }); });
  return Object.entries(days).sort((a,b)=>b[0].localeCompare(a[0])).map(([day,parts])=>({ day, parts }));
}
async function cleanupBackups(){
  try{
    const list=await listBackups();
    const old=list.slice(BACKUP_KEEP_DAYS);
    for(const d of old) for(const p of d.parts) await deleteDoc(doc(db,'backups',p.id)).catch(()=>{});
  }catch(e){ console.warn('cleanup', e); }
}
async function restoreDailyBackup(day){
  const ok=await confirmModal({ title:'استعادة نسخة '+day, text:'سيتم استبدال الاستشارات والرسائل الحالية بنسخة يوم '+day+'. يُحفظ قبلها تلقائياً ملف بالبيانات الحالية على جهازك.', confirm:'استعادة', icon:'rotate-ccw', danger:true });
  if(!ok) return;
  exportBackup();
  const s=await getDocs(collection(db,'backups'));
  let n=0;
  s.docs.forEach(d=>{ const x=d.data(); if(x.day!==day) return; let v; try{ v=JSON.parse(x.value); }catch(e){ return; }
    if(x.key==='c'){ enqueue({ k:'c', replace:v, silent:true }); n=v.length; }
    else if(x.key==='m') enqueue({ k:'m', replace:v, silent:true });
    else if(x.key.startsWith('ar_')) enqueue({ k:'ar:'+x.key.slice(3), replace:v, silent:true });
  });
  await flushWait('none'); softRefresh();
  toast('تمت استعادة نسخة '+day+' ('+n+' استشارة)'); logAudit('استعادة النسخة اليومية '+day);
}
async function downloadDailyBackup(day){
  const s=await getDocs(collection(db,'backups'));
  const payload={ version:3, exportedAt:nowIso(), day };
  s.docs.forEach(d=>{ const x=d.data(); if(x.day!==day) return; let v; try{ v=JSON.parse(x.value); }catch(e){ return; }
    if(x.key==='c') payload.consultations=v; else if(x.key==='m') payload.messages=v; else (payload.archives=payload.archives||{})[x.key.slice(3)]=v; });
  if(payload.archives) payload.consultations=[...(payload.consultations||[]), ...Object.values(payload.archives).flat()];
  const el=document.createElement('a'); el.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'})); el.download='نسخة_'+day+'.json'; el.click();
}
async function runSideTasks(){
  if(!state.user) return;
  try{ await dailyBackup(); }catch(e){ console.warn('backup', e); }
  autoLocalBackup().catch(e=>console.warn('lb', e));
  retireBackupAccounts().catch(e=>console.warn('retire', e));
  if(isAdmin()){
    if(lsGet('aq_cleanup_day')!==todayStr()){ lsSet('aq_cleanup_day', todayStr()); cleanupBackups(); }
    if(dbUsage().pct>=50) archiveNow(true);
  }
}


/* ===================== نسخة تلقائية إلى مجلد على جهاز المدير =====================
   يختار المدير المجلد مرة واحدة، وتُحفظ فيه نسخة كاملة كلما فُتح النظام (ملف لكل يوم، آخر 3 أيام).
   تعمل في Chrome وEdge على الكمبيوتر (File System Access API). */
const LB_FILE_RX=/^نسخة_الاستشارات_\d{4}-\d\d-\d\d\.json$/, LB_KEEP=3;
const lb={ folder:'', last:lsGet('aq_lb_last')||'', needsPermission:false, busy:false };
function lbStore(mode, fn){
  return new Promise((res,rej)=>{
    const r=indexedDB.open('aq_local_backup',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('h');
    r.onerror=()=>rej(r.error);
    r.onsuccess=()=>{ const tx=r.result.transaction('h',mode); const q=fn(tx.objectStore('h')); tx.oncomplete=()=>res(q && q.result); tx.onerror=()=>rej(tx.error); };
  });
}
const lbGetDir=()=> window.__lbTestDir!==undefined ? Promise.resolve(window.__lbTestDir) : lbStore('readonly', st=>st.get('dir')).catch(()=>null);   // __lbTestDir: للاختبارات الآلية فقط
const lbSupported=()=>('showDirectoryPicker' in window) && window.isSecureContext;
async function lbChoose(){
  try{
    const h=await window.showDirectoryPicker({ id:'aq-backup', mode:'readwrite', startIn:'documents' });
    if(window.__lbTestDir!==undefined) window.__lbTestDir=h; else await lbStore('readwrite', st=>st.put(h,'dir'));
    lb.folder=h.name; logAudit('اختيار مجلد النسخ التلقائي: '+h.name);
    await lbWrite(h, true);
  }catch(e){ if(e && e.name!=='AbortError'){ console.warn('lb choose', e); toast('تعذّر اختيار المجلد','err'); } }
  softRefresh();
}
async function lbStop(){
  const ok=await confirmModal({ title:'إيقاف النسخ إلى المجلد', text:'لن تُحفظ نسخ جديدة في المجلد. النسخ الموجودة فيه تبقى كما هي.', confirm:'إيقاف', icon:'folder-x' });
  if(!ok) return;
  if(window.__lbTestDir!==undefined) window.__lbTestDir=null; else await lbStore('readwrite', st=>st.delete('dir')).catch(()=>{});
  lb.folder=''; lb.needsPermission=false; lbBanner(); softRefresh();
}
async function lbNow(){ const h=await lbGetDir(); if(!h){ return lbChoose(); } await lbWrite(h, true); softRefresh(); }
function lbDataReady(){ return Array.isArray(raw.c) && archivePeriods().every(per=>Array.isArray(raw['ar:'+per])); }
async function lbWrite(h, interactive){
  if(lb.busy) return; lb.busy=true;
  try{
    let perm=await h.queryPermission({ mode:'readwrite' });
    if(perm!=='granted' && interactive) perm=await h.requestPermission({ mode:'readwrite' });
    if(perm!=='granted'){ lb.needsPermission=true; lbBanner(); return; }
    lb.needsPermission=false; lbBanner();
    for(let i=0;i<20 && !lbDataReady();i++) await new Promise(r=>setTimeout(r,500));
    if(!lbDataReady()){ toast('لم تكتمل البيانات بعد — لم تُحدَّث النسخة','warn'); return; }
    const payload=backupPayload();
    const fh=await h.getFileHandle('نسخة_الاستشارات_'+todayStr()+'.json', { create:true });
    const w=await fh.createWritable(); await w.write(JSON.stringify(payload,null,2)); await w.close();
    const names=[]; for await (const [n,e] of h.entries()){ if(e.kind==='file' && LB_FILE_RX.test(n)) names.push(n); }
    names.sort().slice(0, Math.max(0, names.length-LB_KEEP)).forEach(n=>h.removeEntry(n).catch(()=>{}));
    lb.last=nowIso(); lsSet('aq_lb_last', lb.last);
    toast('تم تحديث النسخة الاحتياطية بتاريخ '+fmtDateTime(lb.last)+' ('+payload.consultations.length+' استشارة)');
  }catch(e){ console.warn('lb write', e); toast('تعذّر حفظ النسخة في المجلد'+(e && e.name ? ' ('+e.name+')' : ''),'warn'); }
  finally{ lb.busy=false; }
}
/* النسخ على GitHub أُوقف (30 نوفمبر 2026): حساب القراءة الذي كان يستخدمه يُعطَّل تلقائياً عند دخول المدير */
async function retireBackupAccounts(){
  if(!isAdmin() || !state.secure || lsGet('aq_bk_retired')==='1') return;
  const all=await getDocs(collection(db,'users')); const b=writeBatch(db); let n=0;
  all.docs.forEach(d=>{ const v=d.data(); if(v.role==='backup' && v.active!==false){ b.update(d.ref, { active:false }); n++; } });
  if(n){ await b.commit(); logAudit('تعطيل حساب النسخ الخارجي على GitHub بعد إيقاف النسخ هناك'); }
  lsSet('aq_bk_retired','1');
}
async function autoLocalBackup(){
  if(!isAdmin() || !lbSupported()) return;
  const h=await lbGetDir(); if(!h) return;
  lb.folder=h.name; await lbWrite(h, false);
}
/* إن احتاج المتصفح إذناً جديداً للمجلد: شريط صغير بزر واحد (المتصفح لا يسمح بالإذن دون ضغطة) */
function lbBanner(){
  let el=$('lbBanner');
  if(!lb.needsPermission || !state.user){ if(el) el.remove(); return; }
  if(el) return;
  el=document.createElement('div'); el.id='lbBanner'; el.className='lb-banner no-print';
  el.innerHTML=`${ic('folder-sync')}<span>النسخة الاحتياطية في مجلد «${esc(lb.folder)}» تحتاج موافقتك</span><button class="btn btn-sm btn-primary" data-action="lb-now">تحديث النسخة</button><button class="btn btn-ghost btn-icon btn-sm" data-action="lb-dismiss" title="لاحقاً">${ic('x')}</button>`;
  document.body.appendChild(el); refreshIcons();
}
function localBackupPanel(){
  if(!lbSupported()) return `<div class="field"><label class="lbl">نسخة تلقائية إلى مجلد على جهازك</label><div class="muted">متاحة في متصفح Chrome أو Edge على الكمبيوتر.</div></div>`;
  return `<div class="field"><label class="lbl">نسخة تلقائية إلى مجلد على جهازك</label>
    <div class="muted">${lb.folder ? `المجلد: <b>${esc(lb.folder)}</b> — تُحدَّث النسخة كلما فُتح النظام (ملف لكل يوم، آخر ${LB_KEEP} يوماً).${lb.last?'<br>آخر تحديث: '+fmtDateTime(lb.last):''}` : 'اختر المجلد مرة واحدة، وتُحفظ فيه نسخة كاملة تلقائياً كلما فتحت النظام.'}</div>
    <div class="btn-row" style="margin-top:8px">${lb.folder
      ? `<button class="btn btn-sm btn-primary" data-action="lb-now">${ic('refresh-cw')}تحديث النسخة الآن</button><button class="btn btn-sm" data-action="lb-choose">${ic('folder-open')}تغيير المجلد</button><button class="btn btn-sm btn-ghost" data-action="lb-stop">${ic('folder-x')}إيقاف</button>`
      : `<button class="btn btn-sm btn-primary" data-action="lb-choose">${ic('folder-plus')}اختيار مجلد النسخ</button>`}</div></div>`;
}
/* ===================== إدراج الآيات بالمرجع ===================== */
const SURAHS=['الفاتحة','البقرة','آل عمران','النساء','المائدة','الأنعام','الأعراف','الأنفال','التوبة','يونس','هود','يوسف','الرعد','إبراهيم','الحجر','النحل','الإسراء','الكهف','مريم','طه','الأنبياء','الحج','المؤمنون','النور','الفرقان','الشعراء','النمل','القصص','العنكبوت','الروم','لقمان','السجدة','الأحزاب','سبأ','فاطر','يس','الصافات','ص','الزمر','غافر','فصلت','الشورى','الزخرف','الدخان','الجاثية','الأحقاف','محمد','الفتح','الحجرات','ق','الذاريات','الطور','النجم','القمر','الرحمن','الواقعة','الحديد','المجادلة','الحشر','الممتحنة','الصف','الجمعة','المنافقون','التغابن','الطلاق','التحريم','الملك','القلم','الحاقة','المعارج','نوح','الجن','المزمل','المدثر','القيامة','الإنسان','المرسلات','النبأ','النازعات','عبس','التكوير','الانفطار','المطففين','الانشقاق','البروج','الطارق','الأعلى','الغاشية','الفجر','البلد','الشمس','الليل','الضحى','الشرح','التين','العلق','القدر','البينة','الزلزلة','العاديات','القارعة','التكاثر','العصر','الهمزة','الفيل','قريش','الماعون','الكوثر','الكافرون','النصر','المسد','الإخلاص','الفلق','الناس'];
const AYAH_COUNTS=[7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6];
const SURAH_ALIASES={ 'بني اسرائيل':17,'براءه':9,'المومن':40,'حم السجده':41,'القتال':47,'الدهر':76,'التوحيد':112,'الانشراح':94,'اقرا':96,'تبارك':67,'عم':78,'المعوذتين':113,'تبت':111,'اللهب':111,'الحمد':1,'ام الكتاب':1 };
function surahKey(s){ return normAr(s).replace(/^سوره\s+/,'').replace(/\s+/g,' ').trim(); }
function findSurah(name){
  const k=surahKey(name); if(!k) return 0;
  if(/^\d+$/.test(k)){ const n=+k; return n>=1&&n<=114?n:0; }
  const strip=x=>x.replace(/^ال/,'');
  for(let i=0;i<114;i++){ const s=surahKey(SURAHS[i]); if(s===k || strip(s)===strip(k)) return i+1; }
  for(const [a,n] of Object.entries(SURAH_ALIASES)) if(strip(normAr(a))===strip(k)) return n;
  return 0;
}
function parseAyahRef(input){
  let t=normAr(normDigits(String(input||''))).replace(/[\[\]()﴿﴾]/g,' ').replace(/[،,]/g,' ');
  t=t.replace(/(^|\s)(الايات|الايه|ايات|ايه)(?=\s|$)/g,' ').replace(/\s+/g,' ').trim();
  const m=t.match(/^(.*?)[\s:：]+(\d+)(?:\s*(?:-|–|—|الي)\s*(\d+))?\s*$/);
  if(!m) return null;
  const s=findSurah(m[1]); if(!s) return { error:'لم أتعرف على اسم السورة «'+m[1].trim()+'»' };
  let a=+m[2], b=m[3]?+m[3]:a; if(b<a) [a,b]=[b,a];
  if(a<1 || b>AYAH_COUNTS[s-1]) return { error:'سورة '+SURAHS[s-1]+' عدد آياتها '+AYAH_COUNTS[s-1] };
  if(b-a>19) return { error:'الحد الأقصى 20 آية في المرة الواحدة' };
  return { s, a, b };
}
const ayahCache=new Map();
async function fetchAyahs(ref){
  const key=ref.s+':'+ref.a+'-'+ref.b;
  if(ayahCache.has(key)) return ayahCache.get(key);
  const r=await fetch(`https://api.alquran.cloud/v1/surah/${ref.s}/quran-simple?offset=${ref.a-1}&limit=${ref.b-ref.a+1}`);
  const j=await r.json();
  if(!j || j.code!==200) throw new Error('api');
  const out=j.data.ayahs.map(x=>{
    let t=x.text;
    if(x.numberInSurah===1 && ref.s!==1 && ref.s!==9 && normAr(t).startsWith('بسم الله الرحمن الرحيم')) t=t.split(' ').slice(4).join(' ');
    return { n:x.numberInSurah, t:t.trim() };
  });
  ayahCache.set(key,out); return out;
}
function toArabicDigits(n){ return String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]); }
function ayahHtml(ref, ayahs){
  const body = ayahs.length===1 ? esc(ayahs[0].t) : ayahs.map(x=>esc(x.t)+' ('+toArabicDigits(x.n)+')').join(' ');
  const cite = SURAHS[ref.s-1]+': '+toArabicDigits(ref.a)+(ref.b!==ref.a?'-'+toArabicDigits(ref.b):'');
  return `<b>﴿${body}﴾</b> [${cite}]`;
}
async function openAyahDialog(){
  let found=null;
  openModal({ icon:'book-open-text', title:'إدراج آية', text:'اكتب اسم السورة ورقم الآية، مثل: البقرة 286 — أو البقرة 285-286 — أو 2:286', wide:true,
    body:`<input type="text" id="ayahRef" placeholder="البقرة 286"><div id="ayahPrev" class="answer-view" style="margin-top:12px;min-height:60px;border:1px dashed var(--border);border-radius:10px;padding:12px;font-size:21px"></div>`,
    actions:[{ label:'إدراج في الإجابة', cls:'btn-primary', icon:'plus', value:()=> found ? found : undefined },{ label:'إلغاء', result:null }],
    onOpen:()=>{
      const inp=$('ayahRef'), pv=$('ayahPrev'); let timer=null, seq=0;
      const run=async()=>{
        const my=++seq; found=null;
        const ref=parseAyahRef(inp.value);
        if(!inp.value.trim()){ pv.innerHTML=''; return; }
        if(!ref){ pv.innerHTML='<span class="muted">اكتب اسم السورة ثم رقم الآية</span>'; return; }
        if(ref.error){ pv.innerHTML='<span class="muted" style="color:var(--danger)">'+esc(ref.error)+'</span>'; return; }
        pv.innerHTML='<span class="muted">جارٍ جلب الآية…</span>';
        try{ const ay=await fetchAyahs(ref); if(my!==seq) return; found=ayahHtml(ref, ay); pv.innerHTML=found; }
        catch(e){ if(my===seq) pv.innerHTML='<span class="muted" style="color:var(--danger)">تعذّر جلب الآية — تحقق من الإنترنت</span>'; }
      };
      inp.addEventListener('input', ()=>{ clearTimeout(timer); timer=setTimeout(run,350); });
      inp.addEventListener('keydown', ev=>{ if(ev.key==='Enter' && found){ ev.preventDefault(); closeModal(found); } });
    }
  }).then(html=>{ if(html){ restoreRange(); document.execCommand('insertHTML', false, html+'&nbsp;'); onEditorInput(); } });
}

/* ===================== قوالب الإجابة حسب التصنيف ===================== */
const DEFAULT_TEMPLATES={
  '_':'أولاً: \n\nثانياً: \n\nثالثاً: \n\nوفي الختام: ',
  'أسرية وزوجية':'أولاً: فهم أصل المشكلة\n\nثانياً: الحقوق والواجبات الشرعية\n\nثالثاً: خطوات عملية للإصلاح\n\nرابعاً: وصايا ختامية',
  'نفسية واجتماعية':'أولاً: تفهّم المشاعر وطمأنة السائل\n\nثانياً: الأسباب المحتملة\n\nثالثاً: العلاج الشرعي (الذكر، الدعاء، الرقية)\n\nرابعاً: الخطوات العملية والسلوكية\n\nخامساً: متى تراجع مختصاً',
  'تربوية':'أولاً: فهم المرحلة العمرية\n\nثانياً: الأسلوب التربوي المناسب\n\nثالثاً: خطوات عملية\n\nرابعاً: وصايا للوالدين',
  'عبادات':'أولاً: الحكم الشرعي\n\nثانياً: الدليل\n\nثالثاً: التطبيق على حالتك',
  'معاملات':'أولاً: تكييف المسألة\n\nثانياً: الحكم الشرعي ودليله\n\nثالثاً: البديل المشروع'
};
function templates(){ return { ...DEFAULT_TEMPLATES, ...(raw.t||{}) }; }
function insertTemplate(){
  const c=current(); const T=templates(); const cat=(c&&c.category)||'';
  const txt=T[cat]||T['_'];
  insertTextAtCursor(txt);
  toast(cat&&T[cat]?'أُدرج قالب «'+cat+'»':'أُدرج القالب العام'+(cat?'':' — حدّد تصنيف الاستشارة ليُدرج قالبها الخاص'));
}

/* ===================== البحث في الإجابات السابقة ===================== */
const plainCache=new Map();
function plainOf(c){ const k=c.id+'|'+(c.updatedAt||''); if(!plainCache.has(k)) plainCache.set(k, htmlToPlainText(c.answer||'')); return plainCache.get(k); }
function searchAnswers(q){
  const nq=normAr(q.trim()); if(nq.length<2) return [];
  const words=nq.split(/\s+/).filter(Boolean);
  const out=[];
  state.consultations.forEach(c=>{
    if(c.deleted || !c.answer) return;
    const p=plainOf(c), np=normAr(p), ns=normAr(c.subject||'');
    if(!words.every(w=>np.includes(w)||ns.includes(w))) return;
    const score=words.reduce((s,w)=>s+(ns.includes(w)?3:0)+(np.split(w).length-1),0);
    // مقتطف حول أول تطابق (المواضع متطابقة لأن التطبيع يحذف التشكيل فقط)
    const raw0=p.replace(/[\u064B-\u065F\u0670\u0640]/g,'');
    const i=Math.max(0, normAr(raw0).indexOf(words[0]));
    const snip=(i>60?'… ':'')+raw0.slice(Math.max(0,i-60), i+140)+'…';
    out.push({ c, score, snip });
  });
  return out.sort((a,b)=>b.score-a.score).slice(0,30);
}
function markWords(text, q){
  let h=esc(text);
  normAr(q).split(/\s+/).filter(w=>w.length>1).forEach(w=>{ try{ h=h.replace(new RegExp('('+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','g'),'<mark>$1</mark>'); }catch(e){} });
  return h;
}
function openAnswerSearch(){
  openModal({ icon:'search', title:'البحث في الإجابات السابقة', wide:true,
    body:`<input type="search" id="ansQ" placeholder="مثال: الوسواس في الطهارة"><div id="ansRes" style="margin-top:12px;max-height:58vh;overflow:auto"></div>`,
    actions:[{ label:'إغلاق', result:null }],
    onOpen:()=>{
      const inp=$('ansQ'), box=$('ansRes'); let t=null;
      const show=()=>{ const q=inp.value; const res=searchAnswers(q);
        box.innerHTML = q.trim().length<2 ? '<div class="muted">اكتب كلمتين أو أكثر من موضوع الإجابة</div>' : res.length ? res.map(r=>`<div class="sim-item" style="cursor:pointer" data-ans="${r.c.id}"><div class="sim-head"><span class="num-badge">${esc(r.c.number)||'—'}</span><span class="t">${esc(r.c.subject)||'بدون عنوان'}</span></div><div class="muted" style="margin-top:6px;font-size:13px;line-height:1.8">${markWords(r.snip,q)}</div></div>`).join('') : '<div class="muted">لا توجد نتائج</div>';
      };
      inp.addEventListener('input', ()=>{ clearTimeout(t); t=setTimeout(show,200); });
      box.addEventListener('click', ev=>{ const it=ev.target.closest('[data-ans]'); if(!it) return; const c=state.consultations.find(x=>x.id===it.dataset.ans); if(!c) return;
        box.innerHTML=`<button class="btn btn-ghost btn-sm" id="ansBack">${ic('arrow-right')}رجوع للنتائج</button> <button class="btn btn-sm" id="ansCopy">${ic('copy')}نسخ الإجابة</button>
          <h4 style="margin:12px 0 6px">${esc(c.number)} — ${esc(c.subject)}</h4><div class="answer-view" style="font-size:18px">${sanitizeHtml(c.answer)}</div>`;
        refreshIcons();
        $('ansBack').onclick=show; $('ansCopy').onclick=async()=>{ const ok=await copyRich(sanitizeHtml(c.answer)); toast(ok?'تم النسخ':'تعذّر النسخ', ok?'ok':'warn'); };
      });
      show();
    } });
}

/* ===================== التقرير الشهري الرسمي ===================== */
function officialMonthlyReport(){
  const all=live(); const months=[...new Set(all.map(c=>monthKey(c.createdAt||cDate(c))))].sort().reverse();
  const sel=months.includes(state.report.month)?state.report.month:months[0];
  if(!sel){ toast('لا توجد بيانات','warn'); return; }
  const list=all.filter(c=>monthKey(c.createdAt||cDate(c))===sel).sort((a,b)=>cDate(a).localeCompare(cDate(b)));
  const done=list.filter(c=>['answered','to_publish','published'].includes(c.status));
  const pub=list.filter(c=>c.status==='published').length, dec=list.filter(c=>c.status==='declined').length, open=list.filter(c=>c.status==='pending').length;
  const p=perfStats(list), unit=+state.settings.unitPrice||0, billable=list.filter(c=>c.status!=='declined').length;
  const logo=state.settings.logoUrl?`<img src="${esc(state.settings.logoUrl)}" style="height:70px">`:'';
  const html=`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>التقرير الشهري — ${monthLabel(sel)}</title>
  <style>@page{size:A4;margin:16mm}body{font-family:'Sakkal Majalla','Traditional Arabic','Amiri',serif;color:#1c1414;font-size:16pt;margin:0}
  .hd{display:flex;align-items:center;gap:16px;border-bottom:3px double #7A1F2E;padding-bottom:10px;margin-bottom:16px}.hd h1{margin:0;font-size:22pt;color:#7A1F2E}.hd p{margin:2px 0 0;font-size:13pt;color:#555}
  h2{font-size:17pt;color:#7A1F2E;margin:18px 0 8px}table{width:100%;border-collapse:collapse;font-size:13pt}th,td{border:1px solid #bbb;padding:5px 8px;text-align:center}th{background:#7A1F2E;color:#fff}
  .k td:first-child{background:#F6EDDA;font-weight:bold;width:45%}.sig{display:flex;justify-content:space-between;margin-top:50px;font-size:15pt}.sig div{text-align:center;width:40%}.sig span{display:block;margin-top:46px;border-top:1px solid #333}
  .meta{font-size:12pt;color:#666;margin-top:14px}</style></head><body>
  <div class="hd">${logo}<div><h1>مكتب الدكتور عقيل محمد المقطري</h1><p>التقرير الشهري للاستشارات — ${monthLabel(sel)}</p></div></div>
  <h2>أولاً: ملخص الأداء</h2>
  <table class="k"><tr><td>إجمالي الاستشارات الواردة</td><td>${list.length}</td></tr><tr><td>المُجاب عنها</td><td>${done.length} (${list.length?Math.round(done.length/list.length*100):0}%)</td></tr>
  <tr><td>المنشورة</td><td>${pub}</td></tr><tr><td>قيد الإجابة</td><td>${open}</td></tr><tr><td>الاعتذارات</td><td>${dec}</td></tr>
  <tr><td>متوسط زمن الإجابة</td><td>${p.avgH!=null?fmtDur(p.avgH):'—'}</td></tr><tr><td>الالتزام بالمهلة (${SLA.lateH} ساعة)</td><td>${p.compliance!=null?p.compliance+'%':'—'}</td></tr></table>
  <h2>ثانياً: تفاصيل الاستشارات</h2>
  <table><tr><th>م</th><th>رقم الاستشارة</th><th>التاريخ</th><th>العنوان</th><th>التصنيف</th><th>الحالة</th><th>زمن الإجابة</th></tr>
  ${list.map((c,i)=>`<tr><td>${i+1}</td><td>${esc(c.number)||'—'}</td><td>${esc(cDate(c))}</td><td style="text-align:right">${esc(c.subject)||'—'}</td><td>${esc(c.category)||'—'}</td><td>${esc(stageLabel(c))}</td><td>${c.answeredAt&&c.status!=='declined'?fmtDur(hoursBetween(c.assignedAt||c.createdAt,c.answeredAt)):'—'}</td></tr>`).join('')}</table>
  <h2>ثالثاً: المستحقات المالية</h2>
  <table class="k"><tr><td>عدد الاستشارات المحتسبة (دون الاعتذارات)</td><td>${billable}</td></tr><tr><td>قيمة الاستشارة</td><td>${unit} ر.ق</td></tr><tr><td>الإجمالي المستحق</td><td><b>${billable*unit} ر.ق</b></td></tr></table>
  <div class="sig"><div>المستشار<span>${esc(state.profiles.consultant.name)}</span></div><div>الإدارة<span>${esc(state.profiles.admin.name)}</span></div></div>
  <p class="meta">صدر بتاريخ ${fmtDate(nowIso())}</p>
  <script>window.onload=function(){setTimeout(function(){window.print()},400)}<\/script></body></html>`;
  const w=window.open('', '_blank');
  if(!w){ toast('اسمح بالنوافذ المنبثقة لهذا الموقع لطباعة التقرير','warn'); return; }
  w.document.open(); w.document.write(html); w.document.close();
  logAudit('طباعة التقرير الشهري الرسمي '+sel);
}

/* ===================== زر «إرسال للنظام» من الموقع الرسمي ===================== */
function systemBaseUrl(){ return location.href.split('#')[0].split('?')[0]; }
function bookmarkletCode(){
  const base=systemBaseUrl();
  return "javascript:(function(){var s=String(window.getSelection()||'').trim();var t=s.length>40?s:document.body.innerText;window.open("+JSON.stringify(base)+"+'#import='+encodeURIComponent(t.slice(0,30000)),'_blank');})();";
}
function captureImportHash(){
  if(location.hash.startsWith('#import=')){
    try{ sessionStorage.setItem('aq_import', decodeURIComponent(location.hash.slice(8))); }catch(e){}
    history.replaceState(null,'',location.pathname+location.search);
  }
}
function handleImportHash(){
  let t=null; try{ t=sessionStorage.getItem('aq_import'); }catch(e){}
  if(!t || !state.user) return;
  try{ sessionStorage.removeItem('aq_import'); }catch(e){}
  if(!isAdmin()){ toast('إضافة الاستشارات من صلاحية الإدارة فقط','warn'); return; }
  setView('add');
  setTimeout(()=>{ const r=$('f_rawpaste'); if(r){ r.value=t; applyPastedData(); } }, 100);
}
captureImportHash();
window.addEventListener('hashchange', ()=>{ captureImportHash(); handleImportHash(); });


/* ===================== EVENT DELEGATION ===================== */
let deferredInstall=null;
window.addEventListener('beforeinstallprompt', e=>{ e.preventDefault(); deferredInstall=e; installBanner(); });
window.addEventListener('appinstalled', ()=>{ deferredInstall=null; lsSet('aq_installed','1'); installBanner(); toast('تم تثبيت النظام كتطبيق — افتحه من أيقونته على الشاشة'); });
/* دعوة المستشار لتثبيت النظام كتطبيق على جواله أو جهازه */
const isStandalone=()=> (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone===true;
const isIOS=()=> /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
const isMobile=()=> isIOS() || /Android|Mobile/i.test(navigator.userAgent);
function installBanner(){
  let el=$('installBanner');
  const snoozed=+lsGet('aq_install_snooze')||0;
  const want = state.user && state.user.role==='consultant' && !isStandalone() && lsGet('aq_installed')!=='1'
    && Date.now()>snoozed && (deferredInstall || isIOS() || isMobile());
  if(!want){ if(el) el.remove(); return; }
  const html = deferredInstall
    ? `${ic('smartphone')}<span>ثبّت النظام كتطبيق ليفتح من أيقونته مباشرة وتصلك إشعاراته</span><button class="btn btn-sm btn-primary" data-action="install-app">تثبيت</button>`
    : isIOS()
      ? `${ic('smartphone')}<span>لتثبيت النظام كتطبيق: اضغط زر المشاركة ${ic('share')} في أسفل المتصفح، ثم «إضافة إلى الشاشة الرئيسية»</span>`
      : `${ic('smartphone')}<span>لتثبيت النظام كتطبيق: من قائمة المتصفح ${ic('more-vertical')} اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»</span>`;
  if(!el){ el=document.createElement('div'); el.id='installBanner'; el.className='lb-banner no-print'; el.style.bottom='130px'; document.body.appendChild(el); }
  el.innerHTML = html + `<button class="btn btn-ghost btn-icon btn-sm" data-action="install-dismiss" title="لاحقاً">${ic('x')}</button>`;
  refreshIcons();
}
const ACTIONS={
  'insert-ayah': openAyahDialog, 'insert-template': insertTemplate, 'answer-search': openAnswerSearch, 'official-report': officialMonthlyReport,
  'change-my-pass': changeMyPassword, 'reset-consultant-pass': resetConsultantPassword,
  'archive-now': async ()=>{ await archiveNow(false); renderContent(true); },
  'load-backups': ()=> renderBackupsList(),
  'restore-day': el=> restoreDailyBackup(el.dataset.day), 'download-day': el=> downloadDailyBackup(el.dataset.day),
  'copy-bookmarklet': async ()=>{ try{ await navigator.clipboard.writeText(bookmarkletCode()); toast('تم نسخ الكود'); }catch(e){ toast('تعذّر النسخ','warn'); } },
  'save-template': async ()=>{ const cat=$('tplCat').value; const txt=$('tplText').value; const r=await enqueue({ k:'t', replace:{ ...(raw.t||{}), [cat]:txt } }); afterCommit(r,'تم حفظ القالب'); },
  'forgot-pass': forgotPassword, 'change-my-email': changeMyEmail,
  'enable-notif': enableNotifications, 'push-dismiss': ()=>{ lsSet('aq_push_dismiss','1'); pushBanner(false); }, 'push-retry': ()=>{ pushState='working'; softRefresh(); registerPush(); },
  'login': doLogin, 'logout': logout, 'save-profile': el=>saveProfile(el.dataset.role), 'flush-now': ()=>{ flush(false).then(()=>renderContent(true)); },
  'toggle-pass': el=>{ const i=$(el.dataset.for); if(i){ i.type=i.type==='password'?'text':'password'; el.innerHTML=ic(i.type==='password'?'eye':'eye-off'); refreshIcons(); } },
  'toggle-sidebar': ()=>{ state.sidebarOpen=!state.sidebarOpen; $('sidebar')?.classList.toggle('open', state.sidebarOpen); document.querySelector('.scrim')?.classList.toggle('on', state.sidebarOpen); },
  'toggle-collapse': ()=>{ state.sidebarCollapsed=!state.sidebarCollapsed; lsSet('aq_sidebar', state.sidebarCollapsed?'1':'0'); $('sidebar')?.classList.toggle('collapsed', state.sidebarCollapsed); },
  'toggle-theme': ()=>{ const n=themeNow()==='dark'?'light':'dark'; document.documentElement.setAttribute('data-theme',n); lsSet('aq_theme',n); document.querySelector('meta[name=theme-color]').setAttribute('content', n==='dark'?'#241619':'#7A1F2E'); const b=$('themeBtn'); if(b){ b.innerHTML=ic(n==='dark'?'sun':'moon'); refreshIcons(); } if(state.view==='settings') renderContent(true); },
  'kpi': el=>{ const v=el.dataset.view; if(v==='reports') return; if(v==='list'){ state.filters={q:'',stage:'',flag:el.dataset.flag||''}; } setView(v); },
  'back': ()=> setView(state.prevView && state.prevView!=='detail' ? state.prevView : 'list'),
  'open-audit-check': openAuditCheck,
  'closed-more': ()=>{ state.closedLimit+=50; refreshClosedBody(); },
  'edit-row': el=> setView('add',{editingId:el.dataset.id}),
  'delete-row': el=>{ const c=state.consultations.find(x=>x.id===el.dataset.id); if(c) softDelete(c); },
  'restore': el=>{ const c=state.consultations.find(x=>x.id===el.dataset.id); if(c) restoreConsult(c); },
  'perma-delete': el=>{ const c=state.consultations.find(x=>x.id===el.dataset.id); if(c) permaDelete(c); },
  'parse-paste': applyPastedData, 'save-consult': saveConsult,
  'cancel-add': ()=> setView(state.editingId?'detail':'list', state.editingId?{detailId:state.editingId}:undefined),
  'edit-consult': ()=> setView('add',{editingId:state.detailId}),
  'delete-consult': ()=>{ const c=current(); if(c) softDelete(c); },
  'download-word': downloadWord,
  'print-consult': ()=> printConsult(current(), false),
  'pdf-consult':   ()=> printConsult(current(), true),
  'print-row': el=> printConsult(state.consultations.find(x=>x.id===el.dataset.id), false),
  'pdf-row':   el=> printConsult(state.consultations.find(x=>x.id===el.dataset.id), true),
  'copy-question': async ()=>{ const c=current(); try{ await navigator.clipboard.writeText(c.question||''); toast('تم نسخ السؤال'); }catch(e){ toast('تعذّر النسخ','warn'); } },
  'approve': ()=>{ const c=current(); if(c) approveAnswer(c); },
  'publish': ()=>{ const c=current(); if(c) publishConsult(c); },
  'copy-publish': copyPublish, 'copy-answer': copyAnswer,
  'return-edit': ()=>{ const c=current(); if(c) returnForEdit(c); },
  'reopen-closed': ()=>{ const c=current(); if(c) reopenClosed(c); },
  'reopen-declined': ()=>{ const c=current(); if(c) reopenDeclined(c); },
  'close-declined': ()=>{ const c=current(); if(c) closeDeclined(c); },
  'send-note': sendNote,
  'toggle-sim': el=>{ state.expandedSim[el.dataset.id]=!state.expandedSim[el.dataset.id];
    const box=$('simPanel'); const c=current(); if(box&&c){ const tmp=document.createElement('div'); tmp.innerHTML=similarHtml(c); box.replaceWith(tmp.firstElementChild); refreshIcons(); } },
  'view-version': el=> viewVersion(el.dataset.ts), 'restore-version': el=> restoreVersion(el.dataset.ts),
  'submit-answer': submitAnswer, 'save-draft': saveDraft, 'decline': declineAnswer,
  'snippets': toggleSnippets,
  'insert-snippet': el=>{ const s=state.snippets[+el.dataset.idx]; $('snipPop')?.remove(); if(s) insertTextAtCursor(s.text); },
  'format-painter': formatPainter, 'voice': toggleVoice, 'refresh-greeting': refreshGreeting, 'load-fonts': loadDeviceFonts,
  'range-preset': el=> setRangePreset(el.dataset.p),
  'export-csv': exportReportCsv, 'export-month': exportMonthCsv, 'report-pdf': reportPdf, 'print': ()=>window.print(),
  'send-msg': sendMsg,
  'reply': el=>{ state.replyTo=el.dataset.id; renderContent(true); setTimeout(()=>$('msgInput')?.focus(),30); },
  'cancel-reply': ()=>{ state.replyTo=null; renderContent(true); },
  'install-app': async ()=>{ if(!deferredInstall) return; deferredInstall.prompt(); const r=await deferredInstall.userChoice.catch(()=>({})); deferredInstall=null; if(r && r.outcome==='accepted') lsSet('aq_installed','1'); installBanner(); renderContent(true); },
  'install-dismiss': ()=>{ lsSet('aq_install_snooze', String(Date.now()+7*864e5)); installBanner(); },
  'add-snippet': async ()=>{ const s=await snippetModal(null); if(s) saveSnippets([...state.snippets, s]); },
  'edit-snippet': async el=>{ const i=+el.dataset.idx; const s=await snippetModal(state.snippets[i]); if(s){ const items=state.snippets.slice(); items[i]=s; saveSnippets(items); } },
  'del-snippet': async el=>{ const i=+el.dataset.idx; if(await confirmModal({ title:'حذف المقطع', text:'حذف «'+state.snippets[i].title+'»؟', confirm:'حذف', danger:true, icon:'trash-2' })){ const items=state.snippets.slice(); items.splice(i,1); saveSnippets(items); } },
  'save-settings': async ()=>{ const r=await enqueue({ k:'st', replace:{ ...(raw.st||{}), siteName:($('setSite').value||'').trim()||'شبكة إسلام ويب', unitPrice:Math.max(0,+$('setPrice').value||0) } }); afterCommit(r,'تم حفظ الإعدادات'); logAudit('تحديث الإعدادات العامة'); },
  'remove-logo': async ()=>{ const r=await enqueue({ k:'b', replace:{ logoUrl:'' } }); afterCommit(r,'تمت إزالة الشعار'); },
  'export-backup': exportBackup, 'lb-choose': lbChoose, 'lb-now': lbNow, 'lb-stop': lbStop, 'lb-dismiss': ()=>{ lb.needsPermission=false; lbBanner(); },
  'add-sug': async ()=>{ const t=($('sugInput').value||'').trim(); if(!t) return; const r=await enqueue({ k:'s', replace:[...(state.settings.suggestions||[]), t] }); afterCommit(r,'تمت الإضافة'); },
  'edit-sug': async el=>{ const i=+el.dataset.idx; const t=await promptModal({ title:'تعديل المقترح', value:state.settings.suggestions[i], required:true }); if(t){ const a=state.settings.suggestions.slice(); a[i]=t; const r=await enqueue({ k:'s', replace:a }); afterCommit(r,'تم الحفظ'); } },
  'del-sug': async el=>{ const i=+el.dataset.idx; const a=state.settings.suggestions.slice(); a.splice(i,1); const r=await enqueue({ k:'s', replace:a }); afterCommit(r,'تم الحذف'); }
};
document.addEventListener('click', e=>{
  const t=e.target.closest('[data-action],[data-nav],[data-open]');
  if(!t || t.closest('#modalRoot')) return;
  if(t.dataset.nav){ e.preventDefault(); setView(t.dataset.nav); return; }
  if(t.dataset.open && !t.dataset.action){ e.preventDefault(); state.prevView = state.view==='detail' ? state.prevView : state.view; setView('detail',{ detailId:t.dataset.open, expandedSim:{} }); return; }
  const fn=ACTIONS[t.dataset.action]; if(fn){ e.preventDefault(); fn(t,e); }
});
document.addEventListener('mousedown', e=>{ if(e.target.closest('.editor-toolbar .tb-btn')) e.preventDefault(); });
document.addEventListener('click', e=>{
  const b=e.target.closest('.editor-toolbar [data-cmd]'); if(!b) return;
  restoreRange(); document.execCommand(b.dataset.cmd, false, null); onEditorInput();
});
const INPUTS={
  fq: el=>{ state.filters.q=el.value; refreshListBody(); },
  closedQ: el=>{ state.closedQ=el.value; state.closedLimit=50; refreshClosedBody(); },
  f_number: ()=>checkDup(),
  answerEditor: ()=> onEditorInput()
};
document.addEventListener('input', e=>{ const id=e.target.id || (e.target.closest && e.target.closest('#answerEditor') ? 'answerEditor' : ''); if(INPUTS[id]) INPUTS[id](e.target, e); });
const CHANGES={
  tplCat: el=>{ const t=$('tplText'); if(t) t.value=templates()[el.value]||''; },
  fstage: el=>{ state.filters.stage=el.value; refreshListBody(); },
  fflag: el=>{ state.filters.flag=el.value; refreshListBody(); },
  rFrom: el=>{ state.report.from=el.value; el.blur(); renderContent(true); },
  rTo: el=>{ state.report.to=el.value; el.blur(); renderContent(true); },
  rType: el=>{ state.report.type=el.value; el.blur(); renderContent(true); },
  rMonth: el=>{ state.report.month=el.value; el.blur(); renderContent(true); },
  edFont: el=>{ restoreRange(); document.execCommand('fontName', false, el.value); onEditorInput(); },
  edSize: el=> applyFontSize(el.value),
  logoFile: async el=>{ const f=el.files[0]; if(!f) return; const url=await resizeImage(f,240); const r=await enqueue({ k:'b', replace:{ logoUrl:url } }); afterCommit(r,'تم حفظ الشعار'); logAudit('تحديث الشعار'); },
  restoreFile: el=>{ const f=el.files[0]; el.value=''; if(f) restoreBackup(f); }
};
document.addEventListener('change', e=>{
  if(CHANGES[e.target.id]) CHANGES[e.target.id](e.target, e);
});
document.addEventListener('keydown', e=>{
  const id=e.target.id;
  if(e.key==='Enter' && !e.shiftKey){
    if(id==='loginUser'||id==='loginPass'){ e.preventDefault(); doLogin(); return; }
    if(id==='msgInput'){ e.preventDefault(); sendMsg(); return; }
    if(id==='noteInput'){ e.preventDefault(); sendNote(); return; }
    if(id==='sugInput'){ e.preventDefault(); ACTIONS['add-sug'](); return; }
  }
  if($('answerEditor') && (e.ctrlKey||e.metaKey)){
    if(e.key==='Enter'){ e.preventDefault(); submitAnswer(); }
    else if(e.key==='s'||e.key==='S'){ e.preventDefault(); saveDraft(); }
  }
});
document.addEventListener('paste', e=>{
  if(e.target.id==='f_rawpaste'){ setTimeout(applyPastedData, 30); return; }
  const ed=e.target.closest && e.target.closest('#answerEditor');
  if(ed){
    e.preventDefault();
    const cd=e.clipboardData||window.clipboardData;
    const html=cd.getData('text/html'), text=cd.getData('text/plain');
    const clean = html ? sanitizeHtml(html).replace(/style="[^"]*"/g, m=> /text-align|font-weight|font-style|text-decoration/.test(m) ? m : '') : esc(text).replace(/\r\n|\r|\n/g,'<br>');
    document.execCommand('insertHTML', false, clean);
    onEditorInput();
  }
});
document.addEventListener('visibilitychange', ()=>{ if(!document.hidden && state.user) refreshSla(); });

/* ===================== PWA ===================== */
/* التثبيت كتطبيق يتم عبر بيانات manifest المضمّنة أعلى الصفحة */
/* تسجيل خدمة الخلفية مبكراً على الموقع: تساعد المتصفح على عرض «تثبيت التطبيق» وتجهّز الإشعارات */
if(location.protocol==='https:') setTimeout(()=>getSwReg(), 3000);
window.__aq = { state, sanitizeHtml, tooBig, fieldProblem, parseConsultationPaste, similarTo, flags, slaInfo, raw, server, parseAyahRef, archiveNow, searchAnswers, get outbox(){ return outbox; }, get flushing(){ return !!flushP; }, flush };
boot();
