#!/usr/bin/env python3
"""ICG: consulta manual e limitada de publicações do PNCP. Python 3.8+."""
import argparse
import datetime as dt
import json
import re
import sys
import time
import unicodedata
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

API = 'https://pncp.gov.br/api/consulta/v1/contratacoes/publicacao'
WORDS = ('inteligencia artificial', 'automacao', 'digitalizacao', 'processamento de dados', 'documentacao', 'traducao', 'audiovisual', 'pesquisa de mercado', 'software', 'chatbot', 'curadoria', 'business intelligence')

def normalize(value):
    return ''.join(c for c in unicodedata.normalize('NFD', str(value or '').lower()) if not unicodedata.combining(c))

def convert(row, source, terms):
    if not isinstance(row, dict):
        return None
    title = str(row.get('objetoCompra') or '').strip()
    key = str(row.get('numeroControlePNCP') or '').strip()
    matches = [w for w in terms if normalize(w) in normalize(title)]
    if not title or not key or not matches:
        return None
    org = row.get('orgaoEntidade') or {}
    if not isinstance(org, dict):
        org = {}
    cnpj = str(org.get('cnpj') or '')
    year = str(row.get('anoCompra') or '')
    seq = str(row.get('sequencialCompra') or '')
    link = ('https://pncp.gov.br/app/editais/' + cnpj + '/' + year + '/' + seq
            if re.fullmatch(r'\d{14}', cnpj) and re.fullmatch(r'\d{4}', year) and re.fullmatch(r'\d+', seq) else source)
    amount = row.get('valorTotalEstimado')
    if isinstance(amount, bool) or not isinstance(amount, (int, float)) or not 0 <= amount < float('inf'):
        amount = None
    return {'id': key, 'title': title, 'source': link, 'deadline': str(row.get('dataEncerramentoProposta') or 'Não informado'), 'currency': 'BRL', 'amount': amount, 'stage': 'Pesquisa', 'evidence': 'Correspondência textual: ' + ', '.join(matches) + '; situação informada: ' + str(row.get('situacaoCompraNome') or 'não informada') + '; confirmar edital, prazo, elegibilidade e valor.'}

def fetch_page(url):
    with urlopen(Request(url, headers={'Accept': 'application/json', 'User-Agent': 'ICG-PNCP/1.0'}), timeout=25) as response:
        if response.status == 204:
            return {'data': [], 'totalPaginas': 0}
        raw = response.read(8_000_001)
    if len(raw) > 8_000_000:
        raise ValueError('Resposta maior que o limite permitido.')
    data = json.loads(raw)
    if not isinstance(data, dict) or not isinstance(data.get('data'), list):
        raise ValueError('Formato da API inesperado.')
    return data

def collect(start, end, modality, max_pages, terms, fetch=fetch_page, sleep=time.sleep):
    records, seen = [], set()
    scanned = 0
    pages = 0
    truncated = False
    for page in range(1, max_pages + 1):
        url = API + '?' + urlencode({'dataInicial': start, 'dataFinal': end, 'codigoModalidadeContratacao': modality, 'pagina': page, 'tamanhoPagina': 50})
        payload = fetch(url)
        pages += 1
        rows = payload['data']
        scanned += len(rows)
        for row in rows:
            record = convert(row, url, terms)
            if record and record['id'] not in seen:
                seen.add(record['id'])
                records.append(record)
        total = payload.get('totalPaginas')
        if not rows or (isinstance(total, int) and page >= total):
            break
        if page == max_pages:
            truncated = True
        else:
            sleep(0.5)
    return {'schema': 1, 'notice': 'Pistas por correspondência textual, não oportunidades abertas ou qualificadas. Consulta limitada a uma modalidade e período; confirmar fonte original.', 'collected_at': dt.datetime.now(dt.timezone.utc).isoformat(), 'query': {'start': start, 'end': end, 'modality': modality, 'pages': pages, 'scanned': scanned, 'truncated': truncated}, 'opportunities': records, 'payments': [], 'draft': ''}

def self_test():
    fixture = {'numeroControlePNCP': 'DEMO', 'objetoCompra': 'Automação e inteligência artificial', 'orgaoEntidade': {'cnpj': '12345678901234'}, 'anoCompra': 2026, 'sequencialCompra': 1, 'valorTotalEstimado': 1234.5}
    irrelevant = {'numeroControlePNCP': 'OTHER', 'objetoCompra': 'Aquisição de papel'}
    result = collect('20261201', '20261202', 6, 2, WORDS, fetch=lambda url: {'data': [fixture, fixture, irrelevant], 'totalPaginas': 3}, sleep=lambda _: None)
    assert len(result['opportunities']) == 1 and result['query']['scanned'] == 6 and result['query']['truncated']
    assert result['opportunities'][0]['amount'] == 1234.5 and result['opportunities'][0]['source'].endswith('/2026/1')
    assert convert(dict(fixture, valorTotalEstimado=-1), API, WORDS)['amount'] is None
    assert convert(dict(fixture, objetoCompra='Papel'), API, WORDS) is None
    empty = collect('20261201', '20261202', 6, 2, WORDS, fetch=lambda url: {'data': [], 'totalPaginas': 0})
    assert empty['query']['pages'] == 1 and not empty['opportunities'] and not empty['query']['truncated']
    print('Autoteste: filtro, acentos, duplicidade, orçamento, paginação, limite e vazio OK (dados sintéticos).')

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--inicio', help='AAAA-MM-DD')
    p.add_argument('--fim', help='AAAA-MM-DD')
    p.add_argument('--modalidade', type=int, default=6)
    p.add_argument('--paginas', type=int, default=3)
    p.add_argument('--termo', action='append', help='Repita para pesquisar termos próprios.')
    p.add_argument('--saida', default='icg-pncp.json')
    p.add_argument('--self-test', action='store_true')
    args = p.parse_args()
    if args.self_test:
        self_test()
        return 0
    try:
        start, end = dt.date.fromisoformat(args.inicio or ''), dt.date.fromisoformat(args.fim or '')
        if not 0 <= (end - start).days <= 30 or not 1 <= args.paginas <= 10 or not 1 <= args.modalidade <= 99:
            raise ValueError('Período máximo de 31 dias; páginas 1–10; modalidade 1–99.')
        terms = tuple(w.strip() for w in (args.termo or WORDS) if w.strip())
        if not terms:
            raise ValueError('Informe pelo menos um termo.')
        out = Path(args.saida)
        if out.exists():
            raise ValueError('Arquivo de saída já existe. Escolha outro nome.')
        result = collect(start.strftime('%Y%m%d'), end.strftime('%Y%m%d'), args.modalidade, args.paginas, terms)
        with out.open('x', encoding='utf-8') as file:
            json.dump(result, file, ensure_ascii=False, indent=2, allow_nan=False)
        print(f"{len(result['opportunities'])} pistas em {result['query']['scanned']} registros consultados. Arquivo: {out}. Confirmar na fonte original.")
        return 0
    except (OSError, ValueError, TypeError) as ex:
        print('Consulta não concluída: ' + str(ex), file=sys.stderr)
        return 1

if __name__ == '__main__':
    sys.exit(main())
