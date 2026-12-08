#!/usr/bin/env python3
"""ICG public opportunity feed. No credentials, outreach, orders or payments."""
import argparse, datetime as dt, hashlib, importlib.util, json, math, os, re, time, unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

ROOT=Path(__file__).resolve().parents[2]
UTC=dt.timezone.utc
BR=ZoneInfo("America/Sao_Paulo")
PAGE=60
STALE=dt.timedelta(hours=30)
TERMS_PT=("inteligencia artificial","automacao","digitalizacao","processamento de dados","documentacao","traducao","audiovisual","pesquisa de mercado","software","chatbot","curadoria","business intelligence","acessibilidade","catalogo","treinamento","geoprocessamento","analise de dados","conteudo","pesquisa")
TERMS_TED=("artificial intelligence","document processing","market research","translation","software","automation","data quality","accessibility","digitalisation","training","audiovisual","knowledge base","data analytics")
MODALITIES=(4,5,6,8,9)
STATUS={1:"publicada",2:"revogada",3:"anulada",4:"suspensa"}

def load_module(name,path):
    spec=importlib.util.spec_from_file_location(name,path)
    mod=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

def now_iso(now):
    return now.astimezone(UTC).isoformat()
def parse_dt(value,zone=None):
    if not isinstance(value,str) or not re.match(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}",value):
        return None
    try:
        x=dt.datetime.fromisoformat(value.replace("Z","+00:00"))
        if x.tzinfo is None:
            if zone is None: return None
            x=x.replace(tzinfo=zone)
        return x.astimezone(UTC)
    except ValueError:
        return None
def safe_text(x,n):
    return str(x or "").strip()[:n]
def safe_amount(x):
    return x if type(x) in (int,float) and math.isfinite(x) and 0<=x<=1e15 else None
def pncp_record(row):
    org=row.get("orgaoEntidade") or {}
    if not isinstance(org,dict): return None
    c,y,s=str(org.get("cnpj") or ""),str(row.get("anoCompra") or ""),str(row.get("sequencialCompra") or "")
    if not(re.fullmatch(r"\d{14}",c) and re.fullmatch(r"\d{4}",y) and re.fullmatch(r"\d+",s)):return None
    key="PNCP:"+c+":"+y+":"+s
    title=safe_text(row.get("objetoCompra"),4000)
    if not title:return None
    deadline=parse_dt(row.get("dataEncerramentoProposta"),BR)
    state=STATUS.get(row.get("situacaoCompraId"),"desconhecida")
    return dict(id=key,provider="PNCP",title=title,source="https://pncp.gov.br/app/editais/"+c+"/"+y+"/"+s,deadline=now_iso(deadline) if deadline else None,currency="BRL",amount=safe_amount(row.get("valorTotalEstimado")),publisher_status=state)
def ted_record(row):
    if not isinstance(row,dict):return None
    key=safe_text(row.get("id"),100)
    if not re.fullmatch(r"TED-\d{1,8}-\d{4}",key):return None
    title=safe_text(row.get("title"),4000)
    if not title:return None
    number=key[4:]
    return dict(id=key,provider="TED",title=title,source="https://ted.europa.eu/en/notice/"+number+"/html",deadline=None,currency="Outra / não informada",amount=None,publisher_status="desconhecida")
def classify(row,now):
    if row.get("publisher_status") in ("revogada","anulada","retirada"):return "retirada"
    if row.get("publisher_status")=="suspensa":return "suspensa"
    due=parse_dt(row.get("deadline"))
    if due and due<=now:return "expirada"
    seen=parse_dt(row.get("last_seen"))
    if row.get("needs_recheck") or not seen or now-seen>STALE:return "revalidar"
    if due and row.get("publisher_status")=="publicada":return "prazo_futuro"
    return "revalidar"
def upsert(state,record,now):
    key=record["id"]; old=state.get(key,{})
    original=old.get("deadline");new=record.get("deadline")
    previous=list(old.get("deadline_history",[]))
    if original and new and original!=new:
        previous.append({"from":original,"to":new,"observed_at":now_iso(now)})
    state[key]={**record,"first_seen":old.get("first_seen",now_iso(now)),"last_seen":now_iso(now),"last_checked":now_iso(now),"deadline_history":previous,"missing_count":0,"needs_recheck":False}
def recheck_missing(row,now):
    row["last_checked"]=now_iso(now)
    row["missing_count"]=int(row.get("missing_count",0))+1
    row["needs_recheck"]=True
    if row["missing_count"]>=2:row["publisher_status"]="retirada"
def recheck_error(row,now):
    row["last_checked"]=now_iso(now)
    row["needs_recheck"]=True
    row["missing_count"]=0
def fetch_json(url):
    with urlopen(Request(url,headers={"Accept":"application/json","User-Agent":"ICG-Public-Radar/1.0"}),timeout=12) as response:
        if urlparse(response.geturl()).hostname!="pncp.gov.br":raise ValueError("unexpected host")
        if response.status==204:return {"data":[],"totalPaginas":0}
        raw=response.read(8_000_001)
    if len(raw)>8_000_000:raise ValueError("response too large")
    return json.loads(raw)
def pncp_discover(state,now):
    from urllib.parse import urlencode
    pncp=load_module("pncp",ROOT/"deploy/radar-pncp.py")
    today=now.astimezone(BR).date()
    # Rolling discovery, limited requests each cycle. Truncation is exposed, not treated as absence.
    start=(today-dt.timedelta(days=7)).strftime("%Y%m%d")
    end=today.strftime("%Y%m%d")
    matched=0; scanned=0; truncated=False; errors=0; diagnostics=[]
    for mode in MODALITIES:
        try:
            for page in range(1,4):
                url=pncp.API+"?"+urlencode(dict(dataInicial=start,dataFinal=end,codigoModalidadeContratacao=mode,pagina=page,tamanhoPagina=50))
                data=fetch_json(url)
                if not isinstance(data,dict) or not isinstance(data.get("data"),list):raise ValueError("invalid response")
                raw=data["data"];scanned+=len(raw)
                for r in raw:
                    if not isinstance(r,dict):continue
                    if not any(pncp.normalize(t) in pncp.normalize(r.get("objetoCompra")) for t in TERMS_PT):continue
                    rec=pncp_record(r)
                    if rec:upsert(state,rec,now);matched+=1
                total=data.get("totalPaginas")
                if not raw or isinstance(total,int) and page>=total:break
                if page==3:truncated=True
                time.sleep(.35)
        except (OSError,ValueError,TypeError,KeyError) as exc:
            errors+=1;diagnostics.append({"modality":mode,"error":type(exc).__name__,"http_status":exc.code if isinstance(exc,HTTPError) else None})
    return dict(provider="PNCP",discovery_errors=errors,scanned=scanned,matched=matched,truncated=truncated,diagnostics=diagnostics,coverage="5 modalidades, janela móvel de 8 dias, até 3 páginas por modalidade")
def pncp_recheck(state,now,budget=60):
    # Oldest checks first, including expired records, to detect extensions; retired records are also eligible.
    rows=sorted((r for r in state.values() if r.get("provider")=="PNCP"),key=lambda r:r.get("last_checked",""))
    checked=errors=missing=0
    for row in rows[:budget]:
        if row.get("last_checked")==now_iso(now):continue
        try:
            _,c,y,s=row["id"].split(":")
            if not(re.fullmatch(r"\d{14}",c) and re.fullmatch(r"\d{4}",y) and re.fullmatch(r"\d+",s)):raise ValueError("invalid ID")
            response=fetch_json("https://pncp.gov.br/api/pncp/v1/orgaos/"+c+"/compras/"+y+"/"+s)
            rec=pncp_record(response)
            if not rec or rec["id"]!=row["id"]:raise ValueError("unexpected notice")
            upsert(state,rec,now);checked+=1
        except HTTPError as e:
            if e.code in (404,410):recheck_missing(row,now);missing+=1
            else:recheck_error(row,now);errors+=1
        except (OSError,ValueError,TypeError,KeyError):
            recheck_error(row,now);errors+=1
        time.sleep(.25)
    return dict(rechecked=checked,recheck_errors=errors,not_found=missing,known=len(rows),budget=budget)
TED_FIELDS=("publication-number","notice-title","buyer-name","notice-type","publication-date","deadline-receipt-tender-date-lot","deadline-receipt-tender-time-lot")
def ted_query(day):
    stamp=day.strftime("%Y%m%d")
    return '(publication-date >= '+stamp+' AND publication-date <= '+stamp+') AND ('+' OR '.join('FT~"'+t+'"' for t in TERMS_TED)+')'
def ted_deadline(raw,ted):
    # Only use an unambiguous time with an explicit timezone. Multiple lots may differ.
    dates=set(ted.strings(raw.get("deadline-receipt-tender-date-lot")))
    times=set(ted.strings(raw.get("deadline-receipt-tender-time-lot")))
    if len(dates)!=1 or len(times)!=1:return None
    date=next(iter(dates));clock=next(iter(times))
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}",date):return None
    if not re.fullmatch(r"\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})",clock):return None
    value=parse_dt(date+"T"+clock)
    return now_iso(value) if value else None
def ted_advance(cursor,today):
    # Walk calendar partitions; restart from today after the oldest day.
    try:day=dt.date.fromisoformat(cursor.get("day",""))
    except (ValueError,TypeError):day=today
    if day>today or day<today-dt.timedelta(days=7):day=today
    page=cursor.get("page",1)
    if type(page) is not int or not 1<=page<=150:page=1
    return {"day":day.isoformat(),"page":page}
def ted_discover(state,now,progress):
    ted=load_module("ted",ROOT/"deploy/radar-ted.py")
    today=now.date();cursor=ted_advance(progress.get("ted",{}),today)
    scanned=matched=errors=0;truncated=False;diagnostics=[]
    # Always sample the latest date, then continue from the durable checkpoint.
    def request(day,page):
        result=ted.fetch(dict(query=ted_query(day),fields=list(TED_FIELDS),page=page,limit=100,scope="ACTIVE",paginationMode="PAGE_NUMBER",checkQuerySyntax=False))
        if not isinstance(result,dict) or result.get("timedOut") or not isinstance(result.get("notices"),list):raise ValueError("invalid TED response")
        return result
    def ingest(result):
        nonlocal scanned,matched
        scanned+=len(result["notices"])
        for raw in result["notices"]:
            if not isinstance(raw,dict):continue
            row=ted.convert(raw)
            rec=ted_record(row)
            if not rec:continue
            rec["deadline"]=ted_deadline(raw,ted)
            # A missing/ambiguous deadline must not replace an older precise deadline silently.
            if not rec["deadline"] and rec["id"] in state:
                rec["deadline"]=state[rec["id"]].get("deadline")
            upsert(state,rec,now);matched+=1
    try:ingest(request(today,1))
    except (OSError,ValueError,TypeError,KeyError) as exc:
        errors+=1;diagnostics.append(type(exc).__name__+(" HTTP "+str(exc.code) if isinstance(exc,HTTPError) else ""))
    for _ in range(4):
        day=dt.date.fromisoformat(cursor["day"]);page=cursor["page"]
        try:
            result=request(day,page);ingest(result)
            total=result.get("totalNoticeCount")
            exhausted=not result["notices"] or (isinstance(total,int) and page*100>=total)
            if exhausted or page>=150:
                if page>=150 and not exhausted:truncated=True
                nextday=day-dt.timedelta(days=1)
                cursor={"day":(today if nextday<today-dt.timedelta(days=7) else nextday).isoformat(),"page":1}
            else:cursor={"day":day.isoformat(),"page":page+1}
            progress["ted"]=cursor
            time.sleep(.35)
        except (OSError,ValueError,TypeError,KeyError) as exc:
            errors+=1;diagnostics.append(type(exc).__name__+(" HTTP "+str(exc.code) if isinstance(exc,HTTPError) else ""));break
    return dict(provider="TED",discovery_errors=errors,matched=matched,scanned=scanned,truncated=True,coverage="amostra recente + cursor persistente por data/página (8 dias); limite TED 15 mil por consulta; prazos inequívocos quando presentes; retirada/prorrogação por novo número ainda não resolvida",checkpoint=cursor,api_limit_reached=truncated,diagnostics=diagnostics)
def atomic_json(path,obj):
    tmp=path.with_suffix(path.suffix+".tmp")
    tmp.write_text(json.dumps(obj,ensure_ascii=False,separators=(",",":"),allow_nan=False)+"\n",encoding="utf-8")
    os.replace(tmp,path)
def publish(directory,state,health,now,progress=None):
    directory.mkdir(parents=True,exist_ok=True)
    groups={x:[] for x in ("prazo_futuro","revalidar","expirada","retirada","suspensa")}
    for row in state.values():
        status=classify(row,now)
        # Public notice fields only. No contact info, proposals, private CRM, or payment data.
        public={k:row.get(k) for k in ("id","provider","title","source","deadline","currency","amount","publisher_status","first_seen","last_seen","last_checked","deadline_history")}
        public["status"]=status
        groups[status].append(public)
    manifest=dict(schema=1,updated_at=now_iso(now),health=health,groups={},total=len(state),note="Dados públicos; pistas não qualificadas. Cobertura parcial. Sem negociação, execução ou pagamentos automatizados.")
    keep=set()
    for group,rows in groups.items():
        rows.sort(key=lambda r:(r.get("last_seen") or "",r["id"]),reverse=True)
        pages=[]
        for i in range(0,len(rows),PAGE):
            name=f"{group}-{i//PAGE+1}.json"
            atomic_json(directory/name,dict(schema=1,group=group,records=rows[i:i+PAGE]))
            keep.add(name);pages.append(name)
        manifest["groups"][group]=dict(count=len(rows),pages=pages)
    # Only remove old generated page files, never source records or other files.
    for path in directory.glob("*.json"):
        if re.fullmatch(r"(prazo_futuro|revalidar|expirada|retirada|suspensa)-\d+\.json",path.name) and path.name not in keep:path.unlink()
    atomic_json(directory/"state.json",dict(schema=1,records=state,progress=progress or {}))
    atomic_json(directory/"manifest.json",manifest)
    return manifest
class Tests(unittest.TestCase):
    def setUp(self):
        self.now=dt.datetime(2026,12,8,12,tzinfo=UTC)
        self.row=dict(id="PNCP:12345678901234:2026:1",provider="PNCP",title="Synthetic",source="https://pncp.gov.br/app/editais/12345678901234/2026/1",deadline="2026-12-09T12:00:00+00:00",currency="BRL",amount=None,publisher_status="publicada")
    def test_lifecycle(self):
        s={};upsert(s,self.row,self.now);r=s[self.row["id"]]
        self.assertEqual(classify(r,self.now),"prazo_futuro")
        self.assertEqual(classify(r,self.now+dt.timedelta(days=2)),"expirada")
        upsert(s,{**self.row,"deadline":"2026-12-20T12:00:00+00:00"},self.now+dt.timedelta(days=2))
        r=s[self.row["id"]];self.assertEqual(classify(r,self.now+dt.timedelta(days=2)),"prazo_futuro");self.assertEqual(len(r["deadline_history"]),1)
    def test_missing_and_failure(self):
        s={};upsert(s,self.row,self.now);r=s[self.row["id"]]
        recheck_missing(r,self.now);self.assertEqual(classify(r,self.now),"revalidar")
        recheck_error(r,self.now);recheck_missing(r,self.now);self.assertEqual(classify(r,self.now),"revalidar")
        recheck_missing(r,self.now+dt.timedelta(hours=6));self.assertEqual(classify(r,self.now),"retirada")
        upsert(s,self.row,self.now);self.assertEqual(classify(s[self.row["id"]],self.now),"prazo_futuro")
    def test_unknown_suspended(self):
        s={};upsert(s,{**self.row,"deadline":None,"publisher_status":"desconhecida"},self.now)
        self.assertEqual(classify(s[self.row["id"]],self.now),"revalidar")
        upsert(s,{**self.row,"publisher_status":"suspensa"},self.now);self.assertEqual(classify(s[self.row["id"]],self.now),"suspensa")
    def test_pagination(self):
        import tempfile
        state={}
        for i in range(143):upsert(state,{**self.row,"id":f"test-{i}"},self.now)
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);m=publish(p,state,[],self.now);self.assertEqual(m["total"],143)
            self.assertEqual(len(m["groups"]["prazo_futuro"]["pages"]),3)
            self.assertEqual(sum(len(json.loads((p/f).read_text())["records"]) for f in m["groups"]["prazo_futuro"]["pages"]),143)
            self.assertEqual(len(json.loads((p/"state.json").read_text())["records"]),143)
    def test_ted_checkpoint_and_deadline(self):
        class Dummy:
            @staticmethod
            def strings(x):return x if isinstance(x,list) else [x] if isinstance(x,str) else []
        day=self.now.date()
        self.assertEqual(ted_advance({"day":"2026-12-06","page":5},day),{"day":"2026-12-06","page":5})
        self.assertEqual(ted_advance({"day":"2026-11-01","page":1},day),{"day":str(day),"page":1})
        raw={"deadline-receipt-tender-date-lot":["2026-12-09"],"deadline-receipt-tender-time-lot":["12:00:00+01:00"]}
        self.assertEqual(ted_deadline(raw,Dummy),"2026-12-09T11:00:00+00:00")
        raw["deadline-receipt-tender-time-lot"]=["12:00:00"]
        self.assertIsNone(ted_deadline(raw,Dummy))
    def test_parse(self):
        self.assertEqual(parse_dt("2026-12-08T09:00:00",BR),self.now)
        self.assertIsNone(parse_dt("2026-12-08T09:00:00"))
        self.assertIsNone(safe_amount(float("inf")))
def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--directory");ap.add_argument("--self-test",action="store_true");a=ap.parse_args()
    if a.self_test:
        unittest.main(argv=["icg"],exit=False).result.wasSuccessful() or exit(1)
        return
    if not a.directory:ap.error("--directory required")
    p=Path(a.directory);f=p/"state.json"
    existing=json.loads(f.read_text(encoding="utf-8")) if f.exists() else {"schema":1,"records":{}}
    if existing.get("schema")!=1 or not isinstance(existing.get("records"),dict):raise ValueError("Invalid existing state; refusing overwrite")
    state=existing["records"];now=dt.datetime.now(UTC)
    progress=existing.get("progress",{})
    if not isinstance(progress,dict):raise ValueError("Invalid progress")
    health=[pncp_discover(state,now),ted_discover(state,now,progress)]
    health[0].update(pncp_recheck(state,now))
    m=publish(p,state,health,now,progress)
    print(json.dumps({"total":m["total"],"health":health},ensure_ascii=False))
if __name__=="__main__":main()
