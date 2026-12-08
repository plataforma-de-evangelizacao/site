"""Build the Pages artifact without running the retired discovery pipeline."""
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts/biblioteca"))
from run import build_site

output = ROOT / "_site"
build_site(ROOT, output)
# Publish the institution at the root, retain the platform at root-level
# URLs, and keep the original deep content and donation page on legacy.html.
aurora = output / "v49"
if (aurora / "index.html").is_file():
    shutil.copy2(output / "index.html", output / "legacy.html")
    pages = ["index.html", "biblioteca.html", "projetos.html",
             "atlas-solidario.html", "participar.html", "aluno.html", "aluno-acesso.html", "cuide-se.html", "guia-cuidado.html"]
    for source in (aurora / "assets").rglob("*"):
        if not source.is_file() or source.name.startswith("admin-preview"):
            continue
        target = output / "assets" / source.relative_to(aurora / "assets")
        if target.exists() and target.read_bytes() != source.read_bytes():
            raise RuntimeError("Conflito de ativo: " + str(target.relative_to(output)))
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
    for name in pages:
        html = (aurora / name).read_text(encoding="utf-8")
        html = html.replace('href="administracao.html"', 'href="admin/"')
        html = html.replace('href="../aluno/"', 'href="aluno/"')
        html = html.replace("https://plataforma-de-evangelizacao.github.io/site/#doacoes",
                            "legacy.html#doacoes")
        html = html.replace('href="index.html"', 'href="plataforma.html"')
        html = html.replace('href="index.html#', 'href="plataforma.html#')
        if name == "index.html":
            main_opening = '<main id="principal" tabindex="-1">'
            mobile_menu = '<nav aria-label="Navegação pelo celular">'
            if main_opening not in html or mobile_menu not in html:
                raise RuntimeError("Estrutura da abertura da Plataforma não encontrada")
            institution_return = ('<div class="pge-return-bar"><div class="container">'
                                  '<a href="./" id="voltar-instituicao">'
                                  '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true">'
                                  '<path d="M19 12H5m6-6-6 6 6 6" stroke="currentColor" stroke-width="1.9" '
                                  'stroke-linecap="round" stroke-linejoin="round"/></svg>'
                                  '<img src="assets/alfa-omega-gelo-32.png" width="22" height="22" alt="">'
                                  '<span>Voltar à Instituição Alfa e Ômega</span>'
                                  '</a></div></div>')
            html = html.replace(main_opening, institution_return + main_opening, 1)
            style = output / "assets" / "pge-home-orbita.css"
            style_version = hashlib.sha256(style.read_bytes()).hexdigest()[:12]
            html = html.replace('href="assets/pge-home-orbita.css"',
                                'href="assets/pge-home-orbita.css?v=' + style_version + '"', 1)
            html = html.replace(mobile_menu, mobile_menu + '<a href="./">Instituição Alfa e Ômega</a>', 1)
            html = html.replace('<nav aria-label="Informações da plataforma">', '<nav aria-label="Informações da plataforma"><a href="./">Instituição Alfa e Ômega</a>', 1)
            html = html.replace("</head>", '<script defer src="assets/legacy-links.js"></script></head>', 1)
        target = "plataforma.html" if name == "index.html" else name
        (output / target).write_text(html, encoding="utf-8")
    shutil.copy2(ROOT / "deploy" / "index.html", output / "index.html")
    # Publish the corporate showcase separately from the Platform and private business records.
    shutil.copy2(ROOT / "deploy" / "negocios.html", output / "negocios.html")
    for name in ("negocios.css", "negocios.js"):
        shutil.copy2(ROOT / "deploy" / name, output / "assets" / name)
    # Corporate public showcase only; internal CRM and radar are not deployed.
    for name in ("business-en.html", "business-es.html", "loja-digital.html", "ofertas-corporativas.html"):
        shutil.copy2(ROOT / "deploy" / name, output / name)
    shutil.copy2(ROOT / "deploy" / "business-international.js", output / "assets" / "business-international.js")
    # Publish only the explicitly approved synthetic portfolio files.
    portfolio = output / "portfolio"
    portfolio.mkdir(exist_ok=True)
    for name in ("index.html", "pesquisa-b2b.csv", "documentos.csv", "documentos.json", "fonte-documental.txt", "localizacao.csv", "localizacao.json", "matriz-ofertas.csv", "qualidade-dados.csv", "avaliacao-ia.csv", "acessibilidade.csv"):
        shutil.copy2(ROOT / "deploy" / "portfolio" / name, portfolio / name)
    # Use distinct favicons for the Institution and for the Platform.
    icon_files = ("alfa-omega-gelo-16.png", "alfa-omega-gelo-32.png",
                  "alfa-omega-gelo-180.png", "alfa-omega-gelo.ico")
    for name in icon_files:
        shutil.copy2(ROOT / "deploy" / name, output / "assets" / name)
    icon_links = (
        '<link rel="icon" href="assets/alfa-omega-gelo.ico" sizes="16x16 32x32 48x48">'
        '<link rel="icon" type="image/png" sizes="16x16" href="assets/alfa-omega-gelo-16.png">'
        '<link rel="icon" type="image/png" sizes="32x32" href="assets/alfa-omega-gelo-32.png">'
        '<link rel="apple-touch-icon" sizes="180x180" href="assets/alfa-omega-gelo-180.png">'
    )
    for name in ("plataforma.html", "legacy.html", *pages):
        target = output / name
        html = target.read_text(encoding="utf-8")
        html = re.sub(r'<link\b[^>]*\brel="(?:icon|shortcut icon|apple-touch-icon)"[^>]*>',
                      "", html, flags=re.IGNORECASE)
        if not re.search(r"</head>", html, flags=re.IGNORECASE):
            raise RuntimeError("Página pública sem cabeçalho: " + name)
        page_icons = icon_links if name == "index.html" else icon_links.replace(
            "alfa-omega-gelo", "pge-palavra-orbita")
        html = re.sub(r"</head>", page_icons + "</head>", html, count=1, flags=re.IGNORECASE)
        target.write_text(html, encoding="utf-8")
    shutil.copy2(ROOT / "deploy" / "alfa-omega-gelo.ico", output / "favicon.ico")
    institutional_assets = (
        "instituicao.css", "instituicao.js", "emblema-alfa-omega.webp",
        "ceu-fluido.webp",
    )
    entry = output / "index.html"
    entry_html = entry.read_text(encoding="utf-8")
    for name in institutional_assets:
        source = ROOT / "deploy" / name
        shutil.copy2(source, output / "assets" / name)
        # A new content hash gives the browser a new URL only when bytes change.
        version = hashlib.sha256(source.read_bytes()).hexdigest()[:12]
        asset_url = "assets/" + name
        entry_html = entry_html.replace('"' + asset_url + '"',
                                        '"' + asset_url + '?v=' + version + '"')
    entry.write_text(entry_html, encoding="utf-8")
    if (ROOT / "jogos").is_dir():
        shutil.copytree(ROOT / "jogos", output / "jogos", dirs_exist_ok=True)
    home_js = output / "assets" / "home.js"
    home_js.write_text(home_js.read_text(encoding="utf-8").replace(
        "https://plataforma-de-evangelizacao.github.io/site/#", "legacy.html#"), encoding="utf-8")
    # Old URLs are compatibility redirects, not a second application.
    shutil.rmtree(aurora)
    aurora.mkdir()
    def redirect(path, target):
        path.write_text(
            '<!doctype html><html lang="pt-BR"><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width,initial-scale=1">'
            '<script defer src="' + ('../' if path.parent == aurora else '') + 'assets/canonical-redirect.js"></script>'
            '<title>Plataforma Global de Evangelização</title>'
            '<p><a id="canonical-destination" href="' + target + '">Acessar a plataforma</a></p></html>',
            encoding="utf-8")
    for name in pages:
        redirect(aurora / name, "../plataforma.html" if name == "index.html" else "../" + name)
    redirect(aurora / "administracao.html", "../admin/")
    redirect(output / "administracao.html", "admin/")
    shutil.copy2(ROOT / "deploy" / "legacy-links.js", output / "assets" / "legacy-links.js")
    shutil.copy2(ROOT / "deploy" / "canonical-redirect.js", output / "assets" / "canonical-redirect.js")

for name in ("biblioteca.js", "catalog-index.js"):
    (output / "assets" / name).unlink(missing_ok=True)
catalog = output / "dados/biblioteca"
catalog.mkdir(parents=True, exist_ok=True)
for path in catalog.glob("*.json"):
    path.unlink()
(catalog / "catalogo.json").write_text(json.dumps({"versao": 3, "itens": [], "validUntil": None}))
(output / "dados/fontes-legitimas.json").unlink(missing_ok=True)

# Keep unrelated entries in the shared catalogue.
shared = output / "dados/catalogo-conteudos.json"
if shared.is_file():
    document = json.loads(shared.read_text())
    if isinstance(document, dict) and isinstance(document.get("itens"), list):
        document["itens"] = [
            item for item in document["itens"]
            if not isinstance(item, dict) or item.get("tipo") not in {"filme", "desenho", "serie"}
        ]
        shared.write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n")

# Fail closed if an internal corporate artifact would enter the public Pages build.
private_names = {"central-comercial.html", "central-local.html", "radar-autonomo.html",
                 "radar-autonomo.js", "estimador-ofertas.js", "radar-pncp.py", "radar-ted.py",
                 "radar_publico.py"}
for path in output.rglob("*"):
    if path.is_file() and (path.name in private_names or "icg-feed" in path.relative_to(output).parts):
        raise RuntimeError("Artefato interno proibido na publicação: " + str(path.relative_to(output)))
