#!/usr/bin/env python3
"""Construye el paquete de instrumentos grabados de Sinestesia (public/samples/).

Descarga las grabaciones originales (VSCO-2 Community Edition, CC0; Salamander Grand Piano V3,
CC-BY 3.0; respuesta al impulso de la Usina del Arte de OpenAIR, CC-BY 4.0), elige un subconjunto
(una nota cada 3ª menor/4ª, dos capas de dinámica y round-robin donde existe), verifica la altura
real de cada muestra con YIN (VSCO nombra muchas octavas una por debajo de la convención C4 = 60),
recorta silencios, funde colas, iguala el nivel nota a nota dentro de cada instrumento (sin tocar la
diferencia entre capas) y codifica MP3 mono (estéreo para el piano y la sala).

Requisitos: python3 con numpy, ffmpeg con libmp3lame, curl y tar (xz).
Uso:   python3 scripts/build-samples.py [--src .sample-src] [--only vln-sus,piano] [--jobs 6]
Las fuentes crudas quedan en --src (ignorado por git); el resultado va a public/samples/v1/.
"""
import argparse
import concurrent.futures as cf
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.parse

import numpy as np

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACK = 'v1'
OUT = os.path.join(ROOT, 'public', 'samples', PACK)
VSCO_RAW = 'https://raw.githubusercontent.com/sgossner/VSCO-2-CE/master/'
VSCO_COMMIT_API = 'https://api.github.com/repos/sgossner/VSCO-2-CE/git/trees/master?recursive=1'
SALAMANDER_URL = 'https://freepats.zenvoid.org/Piano/SalamanderGrandPiano/SalamanderGrandPianoV3+20161209_44khz16bit.tar.xz'
SALAMANDER_DIR = 'SalamanderGrandPianoV3_44.1khz16bit/44.1khz16bit/'
IR_URL = 'https://webfiles.york.ac.uk/OPENAIR/IRs/usina-del-arte-symphony-hall/stereo/usina_main_s1_p5.wav'

NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
NN = r'(?P<n>[A-G])(?P<acc>#?)(?P<o>\d)'


def name_midi(n, acc, o):
    return 12 * (int(o) + 1) + NOTE[n] + (1 if acc else 0)


# ---------------------------------------------------------------- catálogo
# kind: sus (sostenido, se hace bucle), short (staccato/pizz), decay (pulsado/percutido), perc (sin altura)
# cap: segundos máximos que se guardan; range: midi real admitido; loud: capas preferidas para "f"
S = [
    # --- cuerdas (secciones) ---
    dict(id='vln-sus', dir='Strings/Violin Section/susVib', pat=r'_susVib_' + NN + r'_v(?P<v>\d)', kind='sus', cap=3.4, range=(55, 100)),
    dict(id='vln-spic', dir='Strings/Violin Section/Spic', pat=r'_Spic_' + NN + r'_v(?P<v>\d)_rr(?P<r>\d)', kind='short', cap=0.9, range=(55, 100)),
    dict(id='vln-pizz', dir='Strings/Violin Section/Pizz', pat=r'_Pizz_' + NN + r'_v(?P<v>\d)_rr(?P<r>\d)', kind='decay', cap=1.4, range=(55, 100)),
    dict(id='vln-trem', dir='Strings/Violin Section/Trem', pat=r'_Trem_' + NN + r'_v(?P<v>\d)', kind='sus', cap=3.4, range=(55, 100)),
    dict(id='vla-sus', dir='Strings/Viola Section/susvib', pat=r'_susvib_' + NN + r'_v(?P<v>\d)', kind='sus', cap=3.4, range=(48, 88)),
    dict(id='vc-sus', dir='Strings/Cello Section/susvib', pat=r'susvib_' + NN + r'_v(?P<v>\d)_1', kind='sus', cap=3.4, range=(36, 76)),
    dict(id='vc-spic', dir='Strings/Cello Section/spic', pat=r'spic_' + NN + r'_v(?P<v>\d)_RR(?P<r>\d)', kind='short', cap=0.9, range=(36, 76)),
    dict(id='vc-pizz', dir='Strings/Cello Section/pizzT', pat=r'pizzT_' + NN + r'_v(?P<v>\d)_RR(?P<r>\d)', kind='decay', cap=1.8, range=(36, 76)),
    dict(id='vc-trem', dir='Strings/Cello Section/trem', pat=r'trem_' + NN + r'_v(?P<v>\d)_1', kind='sus', cap=3.4, range=(36, 76),
         # «trem_B2_v2» suena B1 (serie armónica sobre 61,7 Hz) y es la capa fuerte que le falta a trem_B1_v1
         rename={'trem_B2_v2': 'trem_B1_v2'}),
    dict(id='cb-sus', dir='Strings/Solo Contrabass/SusVib', pat=r'_SusVib_' + NN + r'_v(?P<v>\d)_rr1', kind='sus', cap=3.4, range=(28, 60)),
    dict(id='cb-pizz', dir='Strings/Solo Contrabass/Pizz', pat=r'_Pizz_' + NN + r'_v(?P<v>\d)_rr(?P<r>\d)', kind='decay', cap=2.0, range=(28, 60)),
    dict(id='cb-spic', dir='Strings/Solo Contrabass/Spic', pat=r'_Spic_' + NN + r'_v(?P<v>\d)_rr(?P<r>\d)', kind='short', cap=0.9, range=(28, 60)),
    # --- violín solista ---
    dict(id='solo-vln', dir='Strings/Solo Violin/Arco Vib', pat=r'_ArcoVib_' + NN + r'_(?P<dyn>p|f)\.wav', kind='sus', cap=3.4, range=(55, 103)),
    # --- arpa ---
    dict(id='harp', dir='Strings/Harp', pat=r'KSHarp_' + NN + r'_(?P<dyn>mp|mf|f)\.wav', kind='decay', cap=4.0, range=(28, 103)),
    # --- metales ---
    dict(id='horn-sus', dir='Brass/F Horn/sus', pat=r'_sus_' + NN + r'_v(?P<v>\d)_1', kind='sus', cap=3.2, range=(34, 77), loud=[3, 2]),
    dict(id='horn-stac', dir='Brass/F Horn/stac', pat=r'_stac_' + NN + r'_v(?P<v>\d)_rr(?P<r>\d)', kind='short', cap=1.0, range=(34, 77), loud=[3, 2]),
    dict(id='tpt-sus', dir='Brass/Trumpet/sus', pat=r'_sus_' + NN + r'_v(?P<v>\d)_rr1', kind='sus', cap=3.2, range=(52, 84)),
    dict(id='tpt-stac', dir='Brass/Trumpet/stac', pat=r'_stac_' + NN + r'_v(?P<v>\d)_rr(?P<r>\d)', kind='short', cap=1.0, range=(52, 84)),
    dict(id='tbn-sus', dir='Brass/Tenor Trombone/sus', pat=r'_sus_' + NN + r'_v(?P<v>\d)_1', kind='sus', cap=3.2, range=(34, 72)),
    dict(id='tbn-stac', dir='Brass/Tenor Trombone/stac', pat=r'_stac_' + NN + r'_v(?P<v>\d)_rr(?P<r>\d)', kind='short', cap=1.0, range=(34, 72), loud=[3, 4]),
    dict(id='tuba-sus', dir='Brass/Tuba/sus', pat=r'_sus_' + NN + r'_v(?P<v>\d)_rr1', kind='sus', cap=3.2, range=(26, 58)),
    # --- maderas ---
    dict(id='flute', dir='Woodwinds/Flute/susvib', pat=r'_susvib_' + NN + r'_v(?P<v>\d)_1', kind='sus', cap=3.2, range=(60, 98)),
    dict(id='oboe', dir='Woodwinds/Oboe/Vib', pat=r'_Vib_' + NN + r'_v(?P<v>\d)_Main', kind='sus', cap=3.2, range=(58, 92)),
    dict(id='clarinet', dir='Woodwinds/Clarinet/susLong', pat=r'_susLong_' + NN + r'_v(?P<v>\d)_rr1', kind='sus', cap=3.2, range=(50, 92)),
    dict(id='bassoon', dir='Woodwinds/Bassoon/sus', pat=r'PSBassoon_' + NN + r'_v(?P<v>\d)_1', kind='sus', cap=3.2, range=(34, 76)),
    dict(id='piccolo', dir='Woodwinds/Piccolo/Sus', pat=r'piccolo_' + NN + r'_sustain1', kind='sus', cap=3.0, range=(74, 108)),
    # --- percusión afinada ---
    dict(id='timp', dir='Percussion/Timpani', pat=r'Timpani(?P<drum>\d)_Hit_v(?P<v>\d)_rr(?P<r>\d)', kind='decay', cap=3.5, range=(36, 62), loud=[4, 3], nonote=(60, 260),
         # altura de cada timbal medida en sus redobles (tono más estable): desambigua el modo (1,1)
         hints={'drum1': 42.5, 'drum2': 47.6, 'drum3': 49.9, 'drum4': 52.6, 'drum5': 55.1}),
    dict(id='timp-roll', dir='Percussion/Timpani/Rolls', pat=r'Timpani(?P<drum>\d)_Roll_v(?P<v>\d)_rr1', kind='sus', cap=4.5, range=(36, 62), nonote=(60, 260)),
    dict(id='glock', dir='Percussion/Glock', pat=r'glock_medium_' + NN, kind='decay', cap=2.6, range=(72, 112), wide=True),
    dict(id='marimba', dir='Percussion/Marimba', pat=r'Outrigger_' + NN + r'_loud', kind='decay', cap=2.0, range=(36, 96), wide=True),
    # --- percusión sin altura (archivos elegidos a mano: capa, rr) ---
    dict(id='crash', kind='perc', cap=4.5, files={'p': ['VSCO 1 Percussion/varMetal/Cymbals/clash/crash_hit_mp_loose.wav'],
                                                  'f': ['VSCO 1 Percussion/varMetal/Cymbals/clash/crash_hit_ff_loose.wav', 'VSCO 1 Percussion/varMetal/Cymbals/clash/crash_hit_ff_tight.wav']}),
    dict(id='susp', kind='perc', cap=4.0, files={'p': ['VSCO 1 Percussion/varMetal/Cymbals/susp/susp_hit_softmall_mp.wav'],
                                                 'f': ['VSCO 1 Percussion/varMetal/Cymbals/susp/susp_hit_softmall_ff.wav']}),
    dict(id='susp-roll', kind='perc', cap=7.0, files={'f': ['VSCO 1 Percussion/varMetal/Cymbals/susp/susp_hit_softmall_roll2_cresc.wav']}),
    dict(id='gong', kind='perc', cap=6.0, files={'p': ['VSCO 1 Percussion/varMetal/Gong/gong_hit_mp.wav'],
                                                 'f': ['VSCO 1 Percussion/varMetal/Gong/gong_hit_ff.wav']}),
    dict(id='bdrum', kind='perc', cap=2.5, files={'p': ['VSCO 1 Percussion/drums/bass/bdrum_mp_1.wav', 'VSCO 1 Percussion/drums/bass/bdrum_mp_2.wav'],
                                                  'f': ['VSCO 1 Percussion/drums/bass/bdrum_f_1.wav', 'VSCO 1 Percussion/drums/bass/bdrum_f_2.wav']}),
    dict(id='snare', kind='perc', cap=1.2, files={'p': ['VSCO 1 Percussion/drums/snare/drum1/snare1_mp_1.wav', 'VSCO 1 Percussion/drums/snare/drum1/snare1_mp_2.wav'],
                                                  'f': ['VSCO 1 Percussion/drums/snare/drum1/snare1_ff_1.wav', 'VSCO 1 Percussion/drums/snare/drum1/snare1_ff_2.wav']}),
    dict(id='shaker', kind='perc', cap=0.6, files={'f': ["VSCO 1 Percussion/varWood/Camo's Shaker/shake%d.wav" % i for i in (1, 2, 3, 4)]}),
    # --- piano de cola (Salamander): una nota cada 3ª menor de C1 a C7, capas v5 (p) y v12 (f) ---
    dict(id='piano', src='salamander', kind='decay', stereo=True, range=(24, 96)),
]


# ---------------------------------------------------------------- utilidades
def run(cmd, **kw):
    return subprocess.run(cmd, check=True, **kw)


def fetch(url, dest):
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        return dest
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = dest + '.part'
    run(['curl', '-sSfL', '--retry', '4', '-o', tmp, url])
    os.replace(tmp, dest)
    return dest


def decode(path, channels):
    raw = run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-acodec', 'pcm_f32le', '-ac', str(channels), '-ar', str(SR), '-'],
              stdout=subprocess.PIPE).stdout
    x = np.frombuffer(raw, dtype=np.float32).astype(np.float64)
    return x.reshape(-1, channels).T  # (canales, muestras)


def encode(x, path, kbps):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    ch = x.shape[0]
    data = np.clip(x.T, -1, 1).astype(np.float32).tobytes()
    run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-',
         '-c:a', 'libmp3lame', '-b:a', '%dk' % kbps, '-ar', str(SR), path], input=data)


def yin(x, fmin, fmax, start=0.25, span=1.6):
    """f0 mediana (Hz) por YIN en la zona estable; None si no hay periodicidad clara."""
    a = int(start * SR)
    b = min(len(x), a + int(span * SR))
    if b - a < 4096:
        a, b = 0, min(len(x), int(span * SR))
    seg = x[a:b]
    W = 4096 if fmin > 60 else 8192
    tmax = min(int(SR / fmin) + 2, W // 2)
    tmin = max(2, int(SR / fmax))
    f0s = []
    for s in range(0, max(1, len(seg) - W - tmax), 1024):
        fr = seg[s:s + W + tmax]
        if len(fr) < W + tmax:
            break
        # diferencia por FFT
        n = 1 << int(np.ceil(np.log2(2 * len(fr))))
        F = np.fft.rfft(fr, n)
        ac = np.fft.irfft(F * np.conj(F), n)[:tmax + 1]
        cs = np.concatenate([[0], np.cumsum(fr ** 2)])
        e0 = cs[W] - cs[0]
        taus = np.arange(tmax + 1)
        et = cs[taus + W] - cs[taus]
        d = e0 + et - 2 * ac
        d[0] = 0
        cmnd = np.ones_like(d)
        cum = np.cumsum(d[1:])
        cmnd[1:] = d[1:] * np.arange(1, tmax + 1) / np.maximum(cum, 1e-12)
        idx = None
        for t in range(tmin, tmax):
            if cmnd[t] < 0.12:
                while t + 1 < tmax and cmnd[t + 1] < cmnd[t]:
                    t += 1
                idx = t
                break
        if idx is None:
            t = tmin + int(np.argmin(cmnd[tmin:tmax]))
            if cmnd[t] > 0.3:
                continue
            idx = t
        if 1 <= idx < tmax:
            y0, y1, y2 = cmnd[idx - 1], cmnd[idx], cmnd[idx + 1]
            den = y0 - 2 * y1 + y2
            idx = idx + (0.5 * (y0 - y2) / den if abs(den) > 1e-12 else 0)
        f0s.append(SR / idx)
    if len(f0s) < 3:
        return None
    return float(np.median(f0s))


def membrane_f0(x, lo, hi, hint=None):
    """Tono principal de un timbal: pico espectral más fuerte (modo (1,1)) entre lo y hi Hz,
    confirmado por sus parciales ~1,5x y ~2x. YIN no sirve con membranas (parciales inarmónicos)."""
    a, b = int(0.08 * SR), int(0.7 * SR)
    seg = x[a:b]
    seg = seg * np.hanning(len(seg))
    n = 1 << 17
    S = np.abs(np.fft.rfft(seg, n))
    fr = np.fft.rfftfreq(n, 1 / SR)
    m = (fr > lo) & (fr < hi)
    best, score = None, 0
    for i in np.argsort(S[m])[::-1][:12]:
        f = fr[m][i]
        near = lambda r: S[(fr > f * r * 0.96) & (fr < f * r * 1.04)].max()
        sc = S[m][i] * (1 + 0.5 * (near(1.5) + near(2.0)) / S[m][i])
        if sc > score:
            best, score = f, sc
    if best:
        # si eligió el modo (2,1) (~1,5x), bajar al principal cuando éste también está presente
        sub = (fr > best / 1.5 * 0.97) & (fr < best / 1.5 * 1.03) & (fr > lo * 0.8)
        if sub.any():
            low = float(fr[sub][np.argmax(S[sub])])
            if hint is not None:
                # con referencia (redobles del mismo timbal): el candidato más cercano
                if abs(hz2midi(low) - hint) < abs(hz2midi(best) - hint):
                    best = low
            elif S[sub].max() > 0.7 * S[(fr > best * 0.99) & (fr < best * 1.01)].max():
                best = low
    return float(best) if best else None


def hz2midi(f):
    return 69 + 12 * np.log2(f / 440.0)


def trim(x, cap, kind):
    """Recorta el silencio inicial y la cola; funde el final."""
    mono = np.abs(x).max(axis=0)
    peak = mono.max()
    if peak < 1e-5:
        return None
    on = int(np.argmax(mono > peak * 10 ** (-50 / 20)))
    on = max(0, on - int(0.004 * SR))
    x = x[:, on:]
    # fin natural: última muestra por encima de -60 dB del pico (envolvente por bloques de 10 ms)
    blk = int(0.01 * SR)
    nb = x.shape[1] // blk
    env = np.abs(x[:, :nb * blk]).max(axis=0).reshape(nb, blk).max(axis=1)
    above = np.nonzero(env > peak * 10 ** (-60 / 20))[0]
    end = (above[-1] + 1) * blk if len(above) else x.shape[1]
    end = min(end, int(cap * SR), x.shape[1])
    x = x[:, :end].copy()
    # fundido de salida: 0.25 s en sostenidos (el reproductor hace bucle antes), 12 % en el resto
    fl = int((0.25 if kind == 'sus' else max(0.03, 0.12 * end / SR)) * SR)
    fl = min(fl, x.shape[1] // 2)
    if fl > 0:
        x[:, -fl:] *= np.cos(np.linspace(0, np.pi / 2, fl)) ** 2
    x[:, :32] *= np.linspace(0, 1, 32)  # sin clic inicial
    return x


def loudness(x, kind):
    """RMS (lineal) de la zona representativa: el cuerpo en sostenidos, el ataque en pulsados."""
    m = x.mean(axis=0)
    if kind == 'perc':
        # platillos, redobles y golpes largos: la ventana de 250 ms más fuerte (no sólo el arranque)
        w = int(0.25 * SR)
        return float(max(np.sqrt(np.mean(m[i:i + w] ** 2)) for i in range(0, max(1, len(m) - w), w // 2)) + 1e-9)
    if kind == 'sus':
        a, b = int(0.15 * SR), int(1.2 * SR)
    else:
        a, b = 0, int(0.25 * SR)
    seg = m[a:b] if len(m) > b else m
    return float(np.sqrt(np.mean(seg ** 2)) + 1e-9)


# ---------------------------------------------------------------- selección
def vsco_tree(src):
    p = os.path.join(src, 'vsco_tree.json')
    if not os.path.exists(p):
        run(['curl', '-sSfL', '-o', p, VSCO_COMMIT_API])
    t = json.load(open(p))
    return [x['path'] for x in t['tree'] if x['type'] == 'blob']


def select(spec, files):
    """[(clave_zona, nombre_midi|None, capa_num, rr, ruta)] según el patrón."""
    rx = re.compile(spec['pat'])
    rows = []
    for f in files:
        if os.path.dirname(f) != spec['dir']:
            continue
        base = os.path.basename(f)
        for a, b in spec.get('rename', {}).items():
            base = base.replace(a, b)
        m = rx.search(base)
        if not m:
            continue
        g = m.groupdict()
        if g.get('drum'):
            key, nm = 'drum' + g['drum'], None
        else:
            nm = name_midi(g['n'], g['acc'], g['o'])
            key = nm
        if g.get('v'):
            v = int(g['v'])
        elif g.get('dyn'):
            v = {'pp': 0, 'p': 1, 'mp': 2, 'mf': 3, 'f': 4}[g['dyn']]
        else:
            v = 1
        rows.append((key, nm, v, int(g.get('r') or 1), f))
    zones = {}
    for key, nm, v, r, f in rows:
        zones.setdefault(key, {'nm': nm, 'vels': {}})['vels'].setdefault(v, {})[r] = f
    out = []
    for key, z in zones.items():
        vels = sorted(z['vels'])
        if spec['id'] == 'harp':
            # el arpa sólo tiene una dinámica por nota (mf casi siempre): una capa
            soft, loud = None, vels[-1]
        else:
            soft = vels[0]
            pref = [v for v in spec.get('loud', []) if v in z['vels']]
            loud = pref[0] if pref else vels[-1]
            if loud == soft:
                soft = None
        layers = {}
        if soft is not None:
            layers['p'] = [z['vels'][soft][r] for r in sorted(z['vels'][soft])][:2]
        layers['f'] = [z['vels'][loud][r] for r in sorted(z['vels'][loud])][:2]
        out.append({'key': key, 'nm': z['nm'], 'layers': layers})
    return out


# ---------------------------------------------------------------- proceso
def process_vsco(spec, src, jobs):
    files = vsco_tree(src)
    kind = spec['kind']
    if kind == 'perc':
        zones = [{'key': 'x', 'nm': None, 'layers': spec['files']}]
    else:
        zones = select(spec, files)
    # descarga
    paths = sorted({p for z in zones for l in z['layers'].values() for p in l})
    with cf.ThreadPoolExecutor(8) as ex:
        list(ex.map(lambda p: fetch(VSCO_RAW + urllib.parse.quote(p), os.path.join(src, 'vsco', p)), paths))
    local = lambda p: os.path.join(src, 'vsco', p)
    return build_instrument(spec, zones, local)


def build_instrument(spec, zones, local):
    kind = spec['kind']
    ch = 2 if spec.get('stereo') else 1
    # 1) decodificar y medir la altura real con la capa fuerte
    report = []
    for z in zones:
        z['audio'] = {L: [decode(local(p), ch) for p in lst] for L, lst in z['layers'].items()}
        if kind == 'perc':
            z['midi'] = None
            continue
        ref = z['audio']['f'][0].mean(axis=0)
        if spec.get('nonote'):
            lo, hi = spec['nonote']
        else:
            f = 440 * 2 ** ((z['nm'] - 69) / 12)
            span = 4.5 if spec.get('wide') else 2.8
            lo, hi = f / span, f * span * 2.2  # admite una octava más arriba (convención VSCO)
        f0 = membrane_f0(ref, lo, hi, spec.get('hints', {}).get(z['key'])) if spec.get('nonote') else yin(ref, lo, hi, start=0.04 if kind in ('decay', 'short') else 0.3, span=0.8 if kind in ('decay', 'short') else 1.6)
        z['f0'] = f0
        report.append((z['key'], z['nm'], None if f0 is None else round(float(hz2midi(f0)), 2)))
    # 2) desplazamiento de octava del instrumento (mediana) y afinación fina por nota
    if kind != 'perc' and not spec.get('nonote'):
        diffs = [hz2midi(z['f0']) - z['nm'] for z in zones if z.get('f0')]
        octs = [12 * round(d / 12) for d in diffs]
        shift = int(np.median(octs)) if octs else 0
        for z in zones:
            z['midi'] = z['nm'] + shift
            det = hz2midi(z['f0']) if z.get('f0') else None
            dev = None if det is None else (det - z['midi']) * 100
            z['tune'] = round(-dev, 1) if dev is not None and abs(dev) < 45 else 0.0
            if det is not None and 0.6 < abs(det - z['midi']) < 2.4:
                # rótulo corrido uno o dos semitonos (p. ej. clarinete «F#5» que suena F6): manda la medición
                z['midi'] = int(round(det))
                z['tune'] = round(-(det - z['midi']) * 100, 1)
                print('    %s: %s rotulada %d, suena %.2f -> %d' % (spec['id'], z['key'], z['nm'] + shift, det, z['midi']), flush=True)
            z['suspect'] = det is not None and abs(det - z['midi']) > 0.6 and abs(det - z['midi'] - 12) > 0.6 and abs(det - z['midi'] - 19) > 0.6
    elif spec.get('nonote'):
        shift = None
        for z in zones:
            det = hz2midi(z['f0']) if z.get('f0') else None
            if det is None:
                z['midi'] = None
                continue
            z['midi'] = int(round(det))
            z['tune'] = round(-(det - z['midi']) * 100, 1)
            z['suspect'] = False
        zones = [z for z in zones if z['midi'] is not None]
    else:
        shift = None
    if kind != 'perc':
        lo, hi = spec['range']
        zones = [z for z in zones if lo <= z['midi'] <= hi]
        # zonas duplicadas en la misma nota (p. ej. timbales): conservar la primera
        seen, uniq = set(), []
        for z in sorted(zones, key=lambda z: z['midi']):
            if z['midi'] in seen:
                continue
            seen.add(z['midi'])
            uniq.append(z)
        zones = uniq
    # 3) recortes
    for z in zones:
        cap = spec.get('cap', 4.0)
        if spec['id'] == 'piano':
            cap = float(np.interp(z['midi'], [24, 60, 96], [7.0, 5.0, 2.6]))
        if spec['id'] == 'harp':
            cap = float(np.interp(z['midi'], [28, 60, 103], [4.0, 3.2, 1.6]))
        z['audio'] = {L: [trim(a, cap, kind) for a in lst] for L, lst in z['audio'].items()}
    # 4) nivel: igualar notas (con la capa fuerte) y escalar el instrumento a -1 dBFS de pico
    louds = [loudness(z['audio']['f'][0], kind) for z in zones]
    med = float(np.median(louds))
    for z, l in zip(zones, louds):
        g = 1.0 if kind == 'perc' else float(np.clip((med / l) ** 0.75, 0.4, 2.5))
        z['audio'] = {L: [a * g for a in lst] for L, lst in z['audio'].items()}
    peak = max(float(np.abs(a).max()) for z in zones for lst in z['audio'].values() for a in lst)
    G = 10 ** (-1 / 20) / peak
    rms_f = []
    rms_p = []
    for z in zones:
        z['audio'] = {L: [a * G for a in lst] for L, lst in z['audio'].items()}
        rms_f.append(loudness(z['audio']['f'][0], kind))
        if 'p' in z['audio']:
            rms_p.append(loudness(z['audio']['p'][0], kind))
    # 5) codificar y describir
    kbps = 160 if ch == 2 else 128
    inst = {'kind': kind, 'stereo': ch == 2, 'zones': [],
            'rms': round(20 * np.log10(np.median(rms_f)), 2),
            'layerDb': round(20 * np.log10(np.median(rms_p) / np.median(rms_f)), 2) if rms_p else None}
    if shift is not None:
        inst['octaveShift'] = shift
    for z in zones:
        name = 'x' if z['midi'] is None else str(z['midi'])
        ent = {'layers': {}}
        if z['midi'] is not None:
            ent['m'] = z['midi']
            if z.get('tune'):
                ent['tune'] = z['tune']
        lens = []
        for L, lst in z['audio'].items():
            ent['layers'][L] = []
            for i, a in enumerate(lst):
                rel = '%s/%s-%s%s.mp3' % (spec['id'], name, L, '' if i == 0 else '-rr%d' % (i + 1))
                encode(a, os.path.join(OUT, rel), kbps)
                ent['layers'][L].append(rel)
                lens.append(a.shape[1] / SR)
        ent['len'] = round(min(lens), 3)
        inst['zones'].append(ent)
    inst['zones'].sort(key=lambda e: e.get('m', 0))
    sus = [r for r in report if r[2] is not None]
    flag = [z for z in zones if z.get('suspect')]
    print('  %-10s zonas=%2d octava=%s sospechosas=%s' % (spec['id'], len(zones), shift, [(z['nm'], round(float(hz2midi(z['f0'])), 1)) for z in flag]), flush=True)
    return inst, report


def process_salamander(spec, src, jobs):
    tar = fetch(SALAMANDER_URL, os.path.join(src, 'salamander.tar.xz'))
    names = []
    for m in range(spec['range'][0], spec['range'][1] + 1, 3):
        pc = m % 12
        nm = {0: 'C', 3: 'D#', 6: 'F#', 9: 'A'}.get(pc)
        if nm:
            names.append((m, '%s%d' % (nm, m // 12 - 1)))
    want = []
    for m, n in names:
        for v in (5, 12):
            want.append(SALAMANDER_DIR + '%sv%d.wav' % (n, v))
    dest = os.path.join(src, 'salamander')
    missing = [w for w in want if not os.path.exists(os.path.join(dest, w))]
    if missing:
        os.makedirs(dest, exist_ok=True)
        run(['tar', '-xJf', tar, '-C', dest] + missing)
    zones = [{'key': m, 'nm': m, 'layers': {'p': [SALAMANDER_DIR + '%sv5.wav' % n], 'f': [SALAMANDER_DIR + '%sv12.wav' % n]}} for m, n in names]
    return build_instrument(spec, zones, lambda p: os.path.join(dest, p))


def build_ir(src):
    p = fetch(IR_URL, os.path.join(src, 'ir', os.path.basename(IR_URL)))
    x = decode(p, 2)
    mono = np.abs(x).max(axis=0)
    on = int(np.argmax(mono > mono.max() * 0.05))
    x = x[:, max(0, on - 16):]
    # el sonido directo ya lo da la señal seca: se atenúan los primeros 2,5 ms
    d = int(0.0025 * SR)
    x[:, :d] *= np.linspace(0.05, 1, d) ** 2
    # cola hasta -70 dB, con fundido
    env = np.abs(x).max(axis=0)
    above = np.nonzero(env > env.max() * 10 ** (-70 / 20))[0]
    x = x[:, :above[-1] + 1]
    fl = int(0.4 * SR)
    x[:, -fl:] *= np.linspace(1, 0, fl) ** 2
    # energía unitaria por canal (el nivel de la reverb lo controla el envío)
    x /= np.sqrt((x ** 2).sum(axis=1, keepdims=True).mean())
    x *= 0.5  # margen para MP3
    rel = 'ir/usina-del-arte-s1-p5.mp3'
    encode(x, os.path.join(OUT, rel), 192)
    # RT aproximado (caída de Schroeder -5..-35 dB)
    e = (x ** 2).sum(axis=0)[::-1].cumsum()[::-1]
    edc = 10 * np.log10(e / e[0] + 1e-12)
    i5, i35 = np.argmax(edc < -5), np.argmax(edc < -35)
    rt60 = (i35 - i5) / SR * 2 if i35 > i5 else None
    return {'file': rel, 'gainCompensation': 2.0, 'seconds': round(x.shape[1] / SR, 2), 'rt60': round(rt60, 2) if rt60 else None,
            'source': 'OpenAIR · Usina del Arte Symphony Hall (Buenos Aires), stereo usina_main_s1_p5', 'license': 'CC BY 4.0'}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=os.path.join(ROOT, '.sample-src'))
    ap.add_argument('--only', default='')
    ap.add_argument('--jobs', type=int, default=6)
    a = ap.parse_args()
    for tool in ('ffmpeg', 'curl', 'tar'):
        if not shutil.which(tool):
            sys.exit('falta %s' % tool)
    os.makedirs(a.src, exist_ok=True)
    only = set(filter(None, a.only.split(',')))
    man_path = os.path.join(OUT, 'manifest.json')
    manifest = json.load(open(man_path)) if (only and os.path.exists(man_path)) else {'pack': PACK, 'instruments': {}}
    specs = [s for s in S if not only or s['id'] in only]

    def one(spec):
        shutil.rmtree(os.path.join(OUT, spec['id']), ignore_errors=True)
        if spec.get('src') == 'salamander':
            return spec['id'], process_salamander(spec, a.src, a.jobs)
        return spec['id'], process_vsco(spec, a.src, a.jobs)

    reports = {}
    with cf.ThreadPoolExecutor(a.jobs) as ex:
        for sid, (inst, rep) in ex.map(one, specs):
            manifest['instruments'][sid] = inst
            reports[sid] = rep
    if not only or 'ir' in only:
        manifest['ir'] = build_ir(a.src)
    # orden estable
    manifest['instruments'] = {k: manifest['instruments'][k] for k in sorted(manifest['instruments'])}
    total = 0
    for dp, _, fs in os.walk(OUT):
        for f in fs:
            if f.endswith('.mp3'):
                total += os.path.getsize(os.path.join(dp, f))
    manifest['bytes'] = total
    with open(man_path, 'w') as fh:
        json.dump(manifest, fh, separators=(',', ':'), ensure_ascii=False)
    with open(os.path.join(a.src, 'pitch-report.json'), 'w') as fh:
        json.dump(reports, fh, indent=1)
    print('paquete: %.2f MB en %s' % (total / 1e6, OUT))


if __name__ == '__main__':
    main()
