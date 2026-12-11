#!/usr/bin/env python3
"""Prepare the supplied raster copies. Python 3 + Pillow; no GIS server needed.

Usage: python scripts/prepara_dati.py /path/to/source --pixel-factor 10
Original inputs must be 2019.tif/.tfw/.prj, 2025.tif/.tfw/.prj, Panhesy.glb.
The pixel factor is explicitly confirmed by the data owner (10% resize).
"""
import argparse
import json
import math
import shutil
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
Image.MAX_IMAGE_PIXELS = None


def build_offline_manifest():
    paths = [ROOT / name for name in ['index.html', 'styles.css', 'app.js', 'data.json', 'manifest.webmanifest']]
    paths += [p for p in (ROOT / 'assets').rglob('*') if p.is_file() and p.suffix.lower() not in ['.txt', '.tfw', '.prj', '.json']]
    files = [{'path': p.relative_to(ROOT).as_posix(), 'bytes': p.stat().st_size} for p in sorted(set(paths))]
    manifest = {'version': '0.1.0', 'totalBytes': sum(f['bytes'] for f in files), 'files': files}
    (ROOT / 'offline-files.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('--pixel-factor', type=float, required=True)
    args = parser.parse_args()
    if args.pixel_factor <= 0:
        parser.error('pixel-factor must be positive')
    for folder in ['tiles', 'previews', 'models', 'icons', 'riferimenti']:
        (ROOT / 'assets' / folder).mkdir(parents=True, exist_ok=True)
    surveys = []
    for year in ['2019', '2025']:
        tfw = [float(v) for v in (args.source / f'{year}.tfw').read_text().split()]
        a, d, b, e, c, f = tfw
        if b != 0 or d != 0 or a <= 0 or e >= 0:
            raise ValueError('This prototype expects north-up local rasters without rotation.')
        # Preserve the outer pixel edges, not the original first pixel center.
        corrected = [a * args.pixel_factor, 0, 0, e * args.pixel_factor,
                     c + a * (args.pixel_factor - 1) / 2,
                     f + e * (args.pixel_factor - 1) / 2]
        A, D, B, E, C, F = corrected
        with Image.open(args.source / f'{year}.tif') as raster:
            raster.load()
            raster = raster.convert('RGBA')
            width, height = raster.size
            bounds = {'left': C - A / 2, 'right': C + (width - .5) * A,
                      'top': F - E / 2, 'bottom': F + (height - .5) * E}
            preview = raster.copy(); preview.thumbnail((850, 850), Image.Resampling.LANCZOS)
            preview.save(ROOT / 'assets/previews' / f'{year}.webp', quality=85, method=5)
            tile_size = 512
            max_level = max(0, math.ceil(math.log2(max(width, height) / tile_size)))
            levels = []
            for level in range(max_level + 1):
                divisor = 2 ** (max_level - level)
                lw, lh = math.ceil(width / divisor), math.ceil(height / divisor)
                image = raster if divisor == 1 else raster.resize((lw, lh), Image.Resampling.LANCZOS)
                folder = ROOT / 'assets/tiles' / year / str(level)
                folder.mkdir(parents=True, exist_ok=True)
                for y in range(math.ceil(lh / tile_size)):
                    for x in range(math.ceil(lw / tile_size)):
                        tile = image.crop((x * tile_size, y * tile_size, min(lw, (x + 1) * tile_size), min(lh, (y + 1) * tile_size)))
                        tile.save(folder / f'{x}_{y}.webp', lossless=True, method=4)
                levels.append({'width': lw, 'height': lh})
            surveys.append({'year': year, 'width': width, 'height': height, 'pixelSize': A,
                            'bounds': bounds, 'tileSize': tile_size, 'maxLevel': max_level,
                            'levels': levels, 'tilePath': f'assets/tiles/{year}',
                            'preview': f'assets/previews/{year}.webp',
                            'originalWorldFile': tfw, 'correctedWorldFile': corrected,
                            'coordinateSystem': (args.source / f'{year}.prj').read_text().strip()})
            for extension in ['tfw', 'prj']:
                shutil.copyfile(args.source / f'{year}.{extension}', ROOT / 'assets/riferimenti' / f'{year}_originale.{extension}')
            (ROOT / 'assets/riferimenti' / f'{year}_corretto.tfw').write_text('\n'.join(f'{v:.12g}' for v in corrected) + '\n')
            print(year, raster.size, bounds, 'tiles', max_level + 1, flush=True)
    model_path = ROOT / 'assets/models/Panehsy.glb'
    shutil.copyfile(args.source / 'Panhesy.glb', model_path)
    current = surveys[1]['bounds']
    data = {'version': '0.1.0', 'title': 'Saqqara · Atlante dello scavo',
            'registration': {'pixelFactor': args.pixel_factor, 'confirmedByOwner': True,
                'note': 'I TIFF sono stati ridotti al 10% delle dimensioni originali. Il passo del pixel è stato moltiplicato per 10 e il centro del primo pixel corretto per conservare i bordi dell’estensione originale. Allineamento basato sui TFW e sul sistema locale forniti, senza ulteriori correzioni manuali.'},
            'surveys': surveys,
            'hotspots': [{'id': 'panehsy', 'year': '2025', 'name': 'Tomba di Panehsy',
                         'x': (current['left'] + current['right']) / 2, 'y': (current['top'] + current['bottom']) / 2,
                         'placement': 'center-of-2025-raster-as-requested', 'modelId': 'panehsy'}],
            'model': {'id': 'panehsy', 'year': '2025', 'path': 'assets/models/Panehsy.glb', 'bytes': model_path.stat().st_size,
                      'sourceFilename': 'Panhesy.glb', 'modified': False}}
    (ROOT / 'data.json').write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
    # Temporary real-data poster, replaced by a render of the real GLB during QA.
    poster = ROOT / 'assets/previews/model.webp'
    if not poster.exists():
        shutil.copyfile(ROOT / 'assets/previews/2025.webp', poster)
    svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><rect width="192" height="192" rx="42" fill="#185856"/><path d="m45 54 34-11 34 11 34-11v95l-34 11-34-11-34 11Z M79 43v95 M113 54v95" fill="none" stroke="#fbfaf7" stroke-width="6" stroke-linejoin="round"/></svg>'
    (ROOT / 'assets/icons/icon.svg').write_text(svg)
    for size in [192, 512]:
        im = Image.new('RGB', (size, size), '#185856'); draw = ImageDraw.Draw(im)
        def line(points):
            draw.line([(round(x * size / 192), round(y * size / 192)) for x, y in points], fill='#fbfaf7', width=max(2, round(6 * size / 192)), joint='curve')
        line([(45,54),(79,43),(113,54),(147,43),(147,138),(113,149),(79,138),(45,149),(45,54)])
        line([(79,43),(79,138)]); line([(113,54),(113,149)])
        im.save(ROOT / f'assets/icons/icon-{size}.png')
    (ROOT / '.nojekyll').write_text('')
    build_offline_manifest()
    print('Prepared', ROOT, flush=True)


if __name__ == '__main__':
    main()
