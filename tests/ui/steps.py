import json as _j
def log(m): print('>>', m, flush=True)
def modal_btn(text): page.locator('#modalOv button', has_text=text).first.click()
def nav(v): page.locator(f'.nav [data-nav="{v}"]').first.click(); page.wait_for_timeout(350)
def dismiss():
    page.wait_for_timeout(700)
    if page.is_visible('#modalOv'): modal_btn('متابعة'); page.wait_for_timeout(200)
def db(path): return page.evaluate(f"(()=>{{const d=window.__store.docs.get('{path}'); return d? JSON.parse(JSON.stringify(d)) : null}})()")
def dbval(path):
    d=db(path); return _j.loads(d['value']) if d and 'value' in d else d
def login(u,p):
    page.fill('#loginUser',u); page.fill('#loginPass',p); page.keyboard.press('Enter'); page.wait_for_timeout(1500)
def logout():
    page.click('[data-action="logout"]'); modal_btn('خروج'); page.wait_for_selector('#loginUser', timeout=6000); page.wait_for_timeout(500)
BASE='http://127.0.0.1:8765/index.html'

page.goto(BASE); page.wait_for_selector('#loginUser', timeout=10000); page.wait_for_timeout(600)
log('A1 login screen; stats boxes: %d' % page.locator('.login-stat').count())
login('admin','wrong'); log('A2 wrong pw: ' + page.locator('.form-error').inner_text())
login('Admin','adm1n'); dismiss()
lids=page.evaluate("[...window.__store.docs.entries()].filter(([k])=>k.startsWith('login_ids/')).map(([k,v])=>[k.slice(10,12), v.email, v.role]).sort((a,b)=>a[2].localeCompare(b[2]))")
log('A3 secure=%s lock=%s login_ids=%s map=%s' % (page.evaluate("window.__aq.state.secure"), bool(db('security/lock')), lids, list((db('security/usernames') or {}).get('map',{}).keys())))
prof=dbval('app_state/profiles_v2'); log('A4 passwords in DB now: admin=%r consultant=%r' % (prof['admin'].get('password'), prof['consultant'].get('password')))
log('A5 users docs: %s' % page.evaluate("[...window.__store.docs.keys()].filter(k=>k.startsWith('users/')).length"))
page.wait_for_timeout(3500)
pub=db('public/stats'); log('A6 public stats items: %s ; sample keys=%s' % (len(pub['items']) if pub else None, list(pub['items'][0].keys()) if pub and pub['items'] else None))
log('A7 backups: %s' % page.evaluate("[...window.__store.docs.keys()].filter(k=>k.startsWith('backups/'))"))
shot(page,'s01_admin_dash')
nav('settings'); shot(page,'s02_settings')
page.click('[data-action="archive-now"]'); page.wait_for_timeout(1200)
log('A8 archive index: %s ; c_old in main=%s' % (dbval('app_state/archive_index'), any(x['id']=='c_old' for x in dbval('app_state/consultations_v2'))))
log('A9 archived visible in app: %s' % page.evaluate("window.__aq.state.consultations.filter(c=>c._arch).map(c=>c.id+'@'+c._arch)"))
page.click('[data-action="load-backups"]'); page.wait_for_timeout(600); log('A10 backups list rows: %d' % page.locator('#backupsList li').count())
# official report
with page.context.expect_page() as pinfo:
    nav('reports'); page.click('[data-action="official-report"]')
rp=pinfo.value; rp.wait_for_load_state(); log('A11 official report title: ' + rp.title() + ' | rows=' + str(rp.locator('table').nth(1).locator('tr').count()-1)); rp.close()
# bookmarklet import
txt="رقم الاستشارة: 2579000\nالسائل: سالم\nالبلد: عمان\nالعنوان: سؤال من الموقع الرسمي\nالسؤال:\nهذا نص السؤال المنقول\nالإجابة"
page.goto(BASE+'#import='+__import__('urllib.parse',fromlist=['quote']).quote(txt)); page.wait_for_timeout(2500); dismiss(); page.wait_for_timeout(800)
log('A12 import: view=%s number=%s subject=%s' % (page.evaluate("window.__aq.state.view"), page.input_value('#f_number') if page.is_visible('#f_number') else None, page.input_value('#f_subject') if page.is_visible('#f_subject') else None))
page.click('[data-action="save-consult"]'); page.wait_for_timeout(800)
cid=page.evaluate("window.__aq.state.consultations.find(c=>c.number==='2579000').id")
log('DBG after save: outbox=%s mainIds=%s' % (page.evaluate('window.__aq.outbox.map(o=>o.k+":"+Object.keys(o).join("/"))'), [x['id'] for x in dbval('app_state/consultations_v2')]))
# open archived item and reopen → should unarchive
page.evaluate("window.__aq.state.prevView='closed'"); page.evaluate("document.querySelector('[data-nav=closed]').click()"); page.wait_for_timeout(400)
page.locator('[data-open="c_old"]').first.click(); page.wait_for_timeout(400)
page.click('[data-action="reopen-closed"]'); page.fill('#promptInput','تحديث'); modal_btn('فتح وإعادة'); page.wait_for_timeout(1200)
log('A13 c_old back in main=%s status=%s; removed from archive=%s' % (any(x['id']=='c_old' for x in dbval('app_state/consultations_v2')), page.evaluate("window.__aq.state.consultations.find(c=>c.id==='c_old').status"), not any(x['id']=='c_old' for x in (dbval('app_state/archive_2026-07') or []))))
log('DBG after reopen: outbox=%s mainIds=%s sync=%s' % (page.evaluate('window.__aq.outbox.map(o=>o.k)'), [x['id'] for x in dbval('app_state/consultations_v2')], page.evaluate('window.__aq.state.sync')))
logout()
log('B1 login stats while logged out: ' + page.inner_text('#loginStats').replace('\n',' | '))
# unauthenticated read must be denied now
log('B2 unauth read consultations: ' + page.evaluate("(async()=>{try{const m=await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js'); await m.getDoc(m.doc({},'app_state','consultations_v2')); return 'ALLOWED'}catch(e){return e.code}})()"))
login('aqeel','aqeel123'); dismiss()
log('B3 consultant secure login: role=%s secure=%s' % (page.evaluate("window.__aq.state.user&&window.__aq.state.user.role"), page.evaluate("window.__aq.state.secure")))
page.locator(f'[data-open="{cid}"]').first.click(); page.wait_for_timeout(700)
page.click('#answerEditor'); page.keyboard.press('Control+End')
page.click('[data-action="insert-ayah"]'); page.fill('#ayahRef','البقرة 1-2'); page.wait_for_timeout(900)
log('B4 ayah preview: ' + page.inner_text('#ayahPrev'))
page.fill('#ayahRef','الآية 286 من البقرة'); page.wait_for_timeout(500); log('B4b bad format: ' + page.inner_text('#ayahPrev'))
page.fill('#ayahRef','سورة الإخلاص: 1'); page.wait_for_timeout(800); log('B4c: ' + page.inner_text('#ayahPrev'))
page.fill('#ayahRef','البقره 300'); page.wait_for_timeout(500); log('B4d: ' + page.inner_text('#ayahPrev'))
page.fill('#ayahRef','2:285'); page.wait_for_timeout(800); modal_btn('إدراج'); page.wait_for_timeout(300)
page.click('[data-action="insert-template"]'); page.wait_for_timeout(300)
log('B5 editor has ayah=%s template=%s' % ('[البقرة: ٢٨٥]' in page.inner_text('#answerEditor'), 'أولاً' in page.inner_text('#answerEditor')))
page.click('[data-action="answer-search"]'); page.fill('#ansQ','الوسواس'); page.wait_for_timeout(500)
log('B6 answer search results: %d' % page.locator('#ansRes [data-ans]').count()); shot(page,'s03_search',False)
modal_btn('إغلاق')
shot(page,'s04_editor')
page.keyboard.press('Control+Enter'); page.wait_for_timeout(300); modal_btn('إرسال'); page.wait_for_timeout(1000)
log('B7 submitted status in DB: ' + [x for x in dbval('app_state/consultations_v2') if x['id']==cid][0]['status'])
nav('settings'); log('B8 consultant settings has reset field=%s, change-pass=%s' % (page.is_visible('#cpNew'), page.is_visible('#pwCur')))
logout()
login('admin','adm1n'); dismiss(); nav('settings')
page.fill('#cpNew','newpass9'); page.click('[data-action="reset-consultant-pass"]'); modal_btn('تعيين'); page.wait_for_timeout(1200)
logout()
login('aqeel','aqeel123'); log('C1 old consultant pw: ' + (page.locator('.form-error').inner_text() if page.is_visible('.form-error') else 'LOGGED IN?!'))
login('aqeel','newpass9'); dismiss(); log('C2 new consultant pw role: %s' % page.evaluate("window.__aq.state.user&&window.__aq.state.user.role"))
nav('settings'); page.fill('#pwCur','newpass9'); page.fill('#pwNew','abc'); page.fill('#pwNew2','abc'); page.click('[data-action="change-my-pass"]'); page.wait_for_timeout(600)
logout(); login('aqeel','abc'); dismiss(); log('C3 short self-chosen pw works: %s' % page.evaluate("window.__aq.state.user&&window.__aq.state.user.role"))
page.reload(); page.wait_for_timeout(2500); dismiss(); log('C4 session kept after reload: %s' % page.evaluate("window.__aq.state.user&&window.__aq.state.user.role"))
shot(page,'s05_consultant')
# --- لقطات بصرية لكل الصفحات (للمقارنة عند تعديل التنسيقات) — تعمل فقط مع AQ_VISUAL=1 ---
import os as _os
if _os.environ.get('AQ_VISUAL'):
    def jsnav(v): page.evaluate(f"document.querySelector('.nav [data-nav=\"{v}\"]').click()"); page.wait_for_timeout(600)
    logout(); shot(page,'v_login'); page.set_viewport_size({'width':390,'height':844}); shot(page,'v_login_m'); page.set_viewport_size({'width':1366,'height':860})
    login('admin','adm1n'); dismiss()
    for w,suffix in [(1366,''),(390,'_m')]:
        page.set_viewport_size({'width':w,'height':860 if w>500 else 844})
        for v in ['dashboard','list','answered','kanban','closed','add','reports','messages','audit','trash','settings']:
            jsnav(v); shot(page,'v_'+v+suffix)
        jsnav('list'); page.evaluate("(()=>{ const r=document.querySelector('[data-open]'); r&&r.click(); })()")
        page.wait_for_timeout(700); shot(page,'v_detail'+suffix)
    page.set_viewport_size({'width':1366,'height':860})
