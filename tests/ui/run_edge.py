import json, sys, threading, http.server, functools, os, time
from playwright.sync_api import sync_playwright
ROOT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..')); T=os.path.dirname(os.path.abspath(__file__)); OUT=os.environ.get('AQ_SHOTS', T+'/shots'); os.makedirs(OUT, exist_ok=True)
H=functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
class Q(http.server.ThreadingHTTPServer): pass
srv=Q(('127.0.0.1',8765), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
mock=open(T+'/mock-fb.js').read(); lucide=open(T+'/lucide.js').read()
now=time.time()
def iso(h): return time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime(now-h*3600))
LONG='ب'*400
W40='كلمةطويلةجداًبلامسافات'*20
MIX='Name with English 😀🕌 '+'اسم عربي مع أرقام 1234567890 '
def mk(i, st, **k):
    d={"id":"c_e%d"%i,"number":str(2580000+i),"date":"2026-11-%02d"%(1+i%28),"askerName":(MIX*6 if i%3==0 else 'سائل %d'%i),"askerCountry":('جمهورية '+W40 if i==0 else 'قطر'),
       "askerGender":"ذكر","askerAge":"9999999999" if i==0 else "30","askerMarital":"متزوج","subject":(W40+' '+MIX*3 if i<5 else 'موضوع %d'%i),"category":(W40 if i==0 else 'أسرية'),
       "question":(LONG+'\n'+MIX*40 if i<5 else 'سؤال'),"priority":"مستعجل" if i%7==0 else "عادي","status":st,"createdAt":iso(10+i),"assignedAt":iso(10+i),"history":[]}
    d.update(k); return d
legacy=[mk(i,'تحت الإجابة') for i in range(600)]+[mk(i,'مؤرشفة',answer='<p>'+W40+'</p><p>'+MIX*50+'</p>',answeredAt=iso(5),archivedAt=iso(4)) for i in range(600,1200)]+[mk(1200,'تمت الإجابة',answer='<p>'+W40+'</p>',answeredAt=iso(3))]
seed={"docs":{
 "app_state/consultations_v2":{"value":json.dumps(legacy, ensure_ascii=False)},
 "app_state/messages_v2":{"value":json.dumps([{"id":"m1","from":"admin","text":W40+MIX*20,"ts":iso(40)}], ensure_ascii=False)},
 "app_state/audit_v2":{"value":json.dumps([{"ts":iso(30),"actor":"د. عقيل محمد المقطري","action":"تسجيل دخول المستشار","device":"x"}], ensure_ascii=False)},
 "app_state/profiles_v2":{"value":json.dumps({"admin":{"name":"الإدارة","username":"admin","password":"adm1n"},"consultant":{"name":"د. عقيل محمد المقطري","username":"aqeel","password":"aqeel123"}}, ensure_ascii=False)},
 "app_state/branding_v1":{"value":json.dumps({"logoUrl":""})},
 "app_state/suggestions_v1":{"value":json.dumps(["اقتراح قديم"], ensure_ascii=False)},
}}
errors=[]
def shot(page, name, full=True):
    page.wait_for_timeout(350); page.screenshot(path=f'{OUT}/{name}.png', full_page=full)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ['AQ_CHROME']) if os.environ.get('AQ_CHROME') else p.chromium.launch()
    ctx=b.new_context(viewport={'width':1366,'height':860}, locale='ar', permissions=['notifications'])
    ctx.add_init_script("if(navigator.serviceWorker){ navigator.serviceWorker.register=async()=>({ fake:true }); } try{ Object.defineProperty(Notification,'permission',{get:()=>'granted'}); }catch(e){}")
    ctx.add_init_script("window.__seed="+json.dumps(seed, ensure_ascii=False)+";")
    def route(r):
        u=r.request.url
        if 'firebasejs' in u: return r.fulfill(status=200, content_type='application/javascript', body=mock)
        if 'lucide' in u: return r.fulfill(status=200, content_type='application/javascript', body=lucide)
        if 'api.alquran.cloud' in u:
            import re as _re
            m=_re.search(r'surah/(\d+)/quran-simple\?offset=(\d+)&limit=(\d+)', u); s_,o,l=int(m.group(1)),int(m.group(2)),int(m.group(3))
            ay=[{'numberInSurah':o+i+1,'text':('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ ' if o+i==0 and s_ not in (1,9) else '')+'نص الآية رقم '+str(o+i+1)} for i in range(l)]
            return r.fulfill(status=200, content_type='application/json', body=json.dumps({'code':200,'data':{'ayahs':ay}}, ensure_ascii=False))
        if 'fonts.g' in u or 'cdnjs' in u: return r.fulfill(status=200, content_type='text/css', body='')
        return r.continue_()
    ctx.route('**/*', route)
    ctx.add_init_script("""(()=>{
      const S=sessionStorage, J=(k,d)=>{ try{ return JSON.parse(S.getItem(k))??d; }catch(e){ return d; } };
      const files=()=>J('__lbFiles',{}), save=f=>S.setItem('__lbFiles',JSON.stringify(f));
      const mkDir=()=>({ name:'نسخي', kind:'directory',
        queryPermission: async()=> S.getItem('__lbPerm')||'granted',
        requestPermission: async()=>{ S.setItem('__lbPerm','granted'); return 'granted'; },
        getFileHandle: async(n)=>({ createWritable: async()=>{ let buf=''; return { write: async(d)=>{ buf+=d; }, close: async()=>{ const f=files(); f[n]=buf.length; save(f); S.setItem('__lbWrites', String(+(S.getItem('__lbWrites')||0)+1)); S.setItem('__lbLast', buf.slice(0,4000000)); } }; } }),
        entries: async function*(){ for(const n of Object.keys(files())) yield [n,{kind:'file'}]; },
        removeEntry: async(n)=>{ const f=files(); delete f[n]; save(f); } });
      window.showDirectoryPicker=async()=>{ S.setItem('__lbHas','1'); return mkDir(); };
      window.__lbTestDir = S.getItem('__lbHas') ? mkDir() : null;
    })();""")
    page=ctx.new_page()
    page.on('pageerror', lambda e: errors.append('PAGEERROR '+str(e)))
    page.on('console', lambda m: errors.append('CONSOLE '+m.type+': '+m.text) if m.type in ('error','warning') else None)
    try:
        exec(open(T+'/steps_edge.py').read())
    except Exception as ex:
        import traceback; traceback.print_exc()
    b.close()
srv.shutdown()
print('\n'.join(errors) if errors else 'NO ERRORS')
