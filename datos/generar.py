"""Junta datos/plantas-base.json y datos/creditos.json en plantas.js (lo que carga la web).

Uso: python datos/generar.py   (desde la carpeta Herbario)
"""
import json, os, re, unicodedata

aqui = os.path.dirname(os.path.abspath(__file__))
raiz = os.path.dirname(aqui)


def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


base = json.load(open(os.path.join(aqui, 'plantas-base.json'), encoding='utf-8'))
creditos = {}
ruta = os.path.join(aqui, 'creditos.json')
if os.path.exists(ruta):
    creditos = {c['archivo']: c for c in json.load(open(ruta, encoding='utf-8')) if c}

plantas = []
for p in base:
    archivo = slug(p['cientifico'].split(' subsp')[0]) + '.jpg'
    c = creditos.get(archivo)
    hay = os.path.exists(os.path.join(raiz, 'fotos', archivo))
    plantas.append({
        'id': slug(p['cientifico']),
        'comun': p['comun'],
        'cientifico': p['cientifico'],
        'dato': p['dato'],
        'tengo': p['tengo'],
        'foto': 'fotos/' + archivo if hay else None,
        'credito': {k: c[k] for k in ('autor', 'licencia', 'fuente')} if c and hay else None,
    })

with open(os.path.join(raiz, 'plantas.js'), 'w', encoding='utf-8') as f:
    f.write('// Generado por datos/generar.py a partir del Excel "Herbario". No editar a mano.\n')
    f.write('var PLANTAS = ')
    json.dump(plantas, f, ensure_ascii=False, indent=1)
    f.write(';\n')

print(len(plantas), 'plantas,', sum(1 for p in plantas if p['foto']), 'con foto')
