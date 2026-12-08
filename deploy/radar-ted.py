#!/usr/bin/env python3
"""Radar ICG: pesquisa experimental de publicacoes TED, sem credenciais."""
import argparse
import datetime as dt
import json
import re
import sys
import time
from pathlib import Path
from urllib.request import Request, urlopen

API = 'https://api.ted.europa.eu/v3/notices/search'
DOC = 'https://docs.ted.europa.eu/api/latest/search.html'
TERMS = ('artificial intelligence', 'inteligencia artificial', 'inteligência artificial', 'intelligence artificielle', 'document processing', 'digitisation', 'market research', 'translation', 'software', 'automation')
FIELDS = ['publication-number', 'notice-title', 'buyer-name', 'notice-type', 'publication-date']


def strings(value):
    if isinstance(value, str):
        return [value.strip()] if value.strip() else []
    if isinstance(value, list):
        return [s for item in value for s in strings(item)]
    if isinstance(value, dict):
        return [s for item in value.values() for s in strings(item)]
    return []


def compact(value, maxlen):
    return ' | '.join(dict.fromkeys(strings(value)))[:maxlen]


def convert(row):
    if not isinstance(row, dict):
        return None
    number = compact(row.get('publication-number'), 30)
    title = compact(row.get('notice-title'), 4000)
    if not re.fullmatch(r'\d{1,8}-\d{4}', number) or not title:
        return None
    evidence = ('TED; publicação: ' + compact(row.get('publication-date'), 100) +
                '; tipo: ' + compact(row.get('notice-type'), 200) +
                '; comprador informado: ' + compact(row.get('buyer-name'), 1000) +
                '; confirmar edital original, prazo, valor, moeda e elegibilidade.')
    return dict(id='TED-' + number, title=title, source='https://ted.europa.eu/en/notice/' + number + '/html', deadline='Não informado', currency='Outra / não informada', amount=None, stage='Pesquisa', evidence=evidence)


def fetch(payload):
    req = Request(API, data=json.dumps(payload).encode(), headers={'Content-Type': 'application/json', 'Accept': 'application/json', 'User-Agent': 'ICG-TED/1.0'}, method='POST')
    with urlopen(req, timeout=15) as response:
        raw = response.read(8_000_001)
    if len(raw) > 8_000_000:
        raise ValueError('Resposta acima do limite.')
    return json.loads(raw)


def collect(start, end, terms, pages, request=fetch, pause=time.sleep):
    if not terms or len(terms) > 15 or any(not re.fullmatch(r'[\w -]{2,80}', term) for term in terms):
        raise ValueError('Termos invalidos: use letras, numeros, espacos e hifens.')
    query = '(publication-date >= ' + start.strftime('%Y%m%d') + ' AND publication-date <= ' + end.strftime('%Y%m%d') + ') AND (' + ' OR '.join('FT~"' + t + '"' for t in terms) + ')'
    seen, records, scanned, invalid = set(), [], 0, 0
    truncated = True
    for page in range(1, pages + 1):
        result = request(dict(query=query, fields=FIELDS, page=page, limit=50, scope='ACTIVE', paginationMode='PAGE_NUMBER', checkQuerySyntax=False))
        if not isinstance(result, dict) or result.get('timedOut') or not isinstance(result.get('notices'), list):
            raise ValueError('Resposta TED inesperada ou incompleta.')
        rows = result['notices']
        scanned += len(rows)
        for row in rows:
            item = convert(row)
            if not item:
                invalid += 1
            elif item['id'] not in seen:
                seen.add(item['id'])
                records.append(item)
        total = result.get('totalNoticeCount')
        if not rows or (isinstance(total, int) and scanned >= total):
            truncated = False
            break
        if page < pages:
            pause(0.5)
    return dict(schema=1, notice='Pistas TED, nao oportunidades qualificadas. Valor, moeda e prazo nao extraidos; confirmar fonte.', collected_at=dt.datetime.now(dt.timezone.utc).isoformat(), query=dict(provider='TED', start=str(start), end=str(end), pages=page, scanned=scanned, invalid=invalid, truncated=truncated, expert_query=query), opportunities=records, payments=[], draft='')


def self_test():
    date = dt.date(2026, 12, 8)
    row = {'publication-number': '123456-2026', 'notice-title': {'eng': ['AI research'], 'por': 'Pesquisa IA'}, 'buyer-name': {'eng': 'Synthetic buyer'}}
    result = collect(date, date, ['artificial intelligence'], 2, request=lambda q: {'notices': [row, row, {}], 'totalNoticeCount': 9}, pause=lambda s: None)
    assert len(result['opportunities']) == 1 and result['query']['scanned'] == 6 and result['query']['invalid'] == 2 and result['query']['truncated']
    item = result['opportunities'][0]
    assert item['id'] == 'TED-123456-2026' and item['amount'] is None and item['currency'] == 'Outra / não informada' and item['stage'] == 'Pesquisa'
    assert 'Pesquisa IA' in item['title'] and item['source'].endswith('/123456-2026/html')
    empty = collect(date, date, ['software'], 1, request=lambda q: {'notices': [], 'totalNoticeCount': 0})
    assert not empty['opportunities'] and not empty['query']['truncated']
    for terms, response in [(['bad"query'], {}), (['software'], {'timedOut': True, 'notices': []})]:
        try:
            collect(date, date, terms, 1, request=lambda q: response)
        except ValueError:
            pass
        else:
            raise AssertionError('Invalid request/response accepted')
    print('Autoteste TED: deduplicacao, idiomas, desconhecidos, limites, vazio, consulta invalida e timeout OK.')


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--inicio'); p.add_argument('--fim'); p.add_argument('--termo', action='append')
    p.add_argument('--paginas', type=int, default=3); p.add_argument('--saida', default='icg-ted.json'); p.add_argument('--self-test', action='store_true')
    args = p.parse_args()
    if args.self_test:
        self_test(); return 0
    try:
        start, end = dt.date.fromisoformat(args.inicio or ''), dt.date.fromisoformat(args.fim or '')
        if not 0 <= (end - start).days <= 30 or not 1 <= args.paginas <= 10:
            raise ValueError('Periodo maximo de 31 dias e 1 a 10 paginas.')
        out = Path(args.saida)
        if out.exists():
            raise ValueError('Arquivo existente; escolha outro nome.')
        result = collect(start, end, tuple(args.termo or TERMS), args.paginas)
        with out.open('x', encoding='utf-8') as f:
            json.dump(result, f, ensure_ascii=False, indent=2, allow_nan=False)
        print(f"{len(result['opportunities'])} pistas; {result['query']['scanned']} registros consultados. Confirmar fonte original.")
        return 0
    except (OSError, ValueError, TypeError) as e:
        print('Consulta nao concluida: ' + str(e), file=sys.stderr); return 1


if __name__ == '__main__':
    sys.exit(main())
