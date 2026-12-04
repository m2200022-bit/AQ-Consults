import json as _j, time as _t
def log(m): print('>>', m, flush=True)
def modal_btn(text): page.locator('#modalOv button', has_text=text).first.click()
def dismiss():
    page.wait_for_timeout(700)
    if page.is_visible('#modalOv'): modal_btn('متابعة'); page.wait_for_timeout(200)
def jsnav(v): page.evaluate(f"document.querySelector('.nav [data-nav=\"{v}\"]')?.click()"); page.wait_for_timeout(700)
OVF="""(()=>{ const W=document.documentElement.clientWidth; const bad=[];
  document.querySelectorAll('#content *').forEach(e=>{ const r=e.getBoundingClientRect(); if(r.width && (r.right>W+2 || r.left<-2) && getComputedStyle(e).position!=='fixed' && !e.closest('.table-wrap,[style*="overflow"],.kanban,.kb-board,.scroll-x')) bad.push((e.className||e.tagName).toString().slice(0,40)+':'+Math.round(r.width)); });
  return {docW:document.documentElement.scrollWidth, W, bad:[...new Set(bad)].slice(0,6)}; })()"""
BASE='http://127.0.0.1:8765/index.html'
page.goto(BASE); page.wait_for_selector('#loginUser', timeout=10000); page.wait_for_timeout(600)
page.fill('#loginUser','Admin'); page.fill('#loginPass','adm1n'); page.keyboard.press('Enter'); page.wait_for_timeout(2500); dismiss()
for W in (1366, 390):
    page.set_viewport_size({'width':W,'height':860}); page.wait_for_timeout(300)
    for v in ['dashboard','list','answered','kanban','add','closed','reports','messages','audit','trash','settings']:
        t0=_t.time(); jsnav(v); ms=int((_t.time()-t0)*1000)-700
        o=page.evaluate(OVF)
        log(f'OVF_{W}_{v} docW={o["docW"]} bad={o["bad"]}')
        if W==390: shot(page,f'e_{v}_m', True)
    # detail of a long one
    jsnav('list'); page.wait_for_selector('[data-open]', state='attached', timeout=8000)
    page.evaluate("(document.querySelector('[data-open=\"c_e0\"]')||document.querySelector('[data-open]')).click()"); page.wait_for_timeout(900)
    o=page.evaluate(OVF); log(f'OVF_{W}_detail docW={o["docW"]} bad={o["bad"]}'); shot(page,f'e_detail_{W}', False)
page.set_viewport_size({'width':1366,'height':860})
# ===== offline =====
def store_has(num): return page.evaluate(f"(()=>{{const d=window.__store.docs.get('app_state/consultations_v2'); return !!d && d.value.includes('{num}');}})()")
page.evaluate("sessionStorage.setItem('__offline','1'); window.__offline=true; window.dispatchEvent(new Event('offline'))"); page.wait_for_timeout(400)
jsnav('add'); page.fill('#f_number','2599999'); page.fill('#f_subject','اختبار بلا إنترنت'); page.fill('#f_question','سؤال أثناء الانقطاع')
for _ in range(5): page.evaluate("document.querySelector('[data-action=\"save-consult\"]')?.click()")
page.wait_for_timeout(1500)
log('OFF1 after save: outbox=%s inStore=%s localCount=%s toasts=%s' % (page.evaluate("window.__aq.outbox.length"), store_has('2599999'), page.evaluate("window.__aq.state.consultations.filter(c=>c.number==='2599999').length"), page.evaluate("[...document.querySelectorAll('.toast')].map(t=>t.textContent.trim()).slice(-2)")))
page.reload(); page.wait_for_timeout(3500)
log('OFF2 after reload offline: loggedIn=%s outbox=%s visible=%s' % (page.evaluate("!!window.__aq?.state?.user"), page.evaluate("window.__aq?.outbox?.length"), page.evaluate("(window.__aq?.state?.consultations||[]).some(c=>c.number==='2599999')")))
shot(page,'e_offline_reload', False)
page.evaluate("sessionStorage.removeItem('__offline'); window.__offline=false; window.dispatchEvent(new Event('online'))"); page.wait_for_timeout(3000)
page.wait_for_function("window.__aq.outbox.length===0", timeout=10000)
log('OFF3 back online: outbox=%s inStore=%s' % (page.evaluate("window.__aq.outbox.length"), store_has('2599999')))
# ===== التحقق من الحقول =====
def last_toast(): return page.evaluate("[...document.querySelectorAll('.toast')].map(t=>t.textContent.trim()).pop()||''")
jsnav('add')
ml=page.evaluate("['f_asker','f_country','f_age','f_subject','f_question','f_notes'].map(i=>document.getElementById(i)?.maxLength)")
page.fill('#f_subject','عمر خاطئ'); page.fill('#f_age','abc'); page.evaluate("document.querySelector('[data-action=\"save-consult\"]').click()"); page.wait_for_timeout(500)
t1=last_toast(); still=page.evaluate("window.__aq.state.view")
page.fill('#f_age','٣٠'); page.fill('#f_number','2599998'); page.evaluate("document.querySelector('[data-action=\"save-consult\"]').click()"); page.wait_for_timeout(800)
saved=page.evaluate("window.__aq.state.consultations.some(c=>c.number==='2599998')")
log('V1 maxlength=%s bad_age_blocked=%s stays_on_add=%s arabic_digits_ok=%s' % (ml, 'أرقاماً' in t1, still=='add', saved))
# إجابة ضخمة
log('V2 tooBig(250KB)=%s tooBig(10KB)=%s age120=%s age200=%r' % (page.evaluate("window.__aq.tooBig('<p>'+'ب'.repeat(130000)+'</p>')"), page.evaluate("window.__aq.tooBig('<p>'+'ب'.repeat(5000)+'</p>')"), page.evaluate("window.__aq.fieldProblem({askerAge:'120'})")=='', page.evaluate("window.__aq.fieldProblem({askerAge:'200'})")))
