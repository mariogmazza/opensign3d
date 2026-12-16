"""Maintainer-only OrcaSlicer CLI QA; no printer connection or end-user dependency."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import tempfile
import zipfile
import xml.etree.ElementTree as ET

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--orca', type=Path, required=True, help='Installed or extracted official OrcaSlicer executable')
    parser.add_argument('--automatic', type=Path, help='QA_SPLIT_FIXTURE ZIP (180 mm plate)')
    parser.add_argument('--manual', type=Path, help='QA_CUSTOM_FIXTURE ZIP (360x380 mm plate)')
    parser.add_argument('--front', type=Path, help='QA_FRONT_FIXTURE ZIP (360x380 mm plate)')
    parser.add_argument('--dimensions', type=Path, help='QA_DIMENSIONS_FIXTURE ZIP (180 mm plate)')
    parser.add_argument('--report', type=Path, default=Path('exports/orca-qa.json'))
    args = parser.parse_args()
    orca = args.orca.resolve(strict=True)
    suites = [('automatic', args.automatic, (180, 180, 180)),
              ('manual', args.manual, (360, 380, 100)),
              ('front-pin-plug', args.front, (360, 380, 100)),
              ('letter-dimensions', args.dimensions, (180, 180, 180))]
    suites = [suite for suite in suites if suite[1] is not None]
    if not suites:
        parser.error('Provide at least one fixture ZIP.')
    report = {'note': 'Generic test profile, not production G-code or physical fit certification.', 'parts': []}
    env = dict(os.environ, QT_QPA_PLATFORM='offscreen')
    with tempfile.TemporaryDirectory(prefix='os3d-orca-') as tmp:
        root = Path(tmp)
        profile = root / 'profile'
        profile.mkdir()
        base = [str(orca), '--datadir', str(profile), '--debug', '2']
        help_result = subprocess.run([str(orca), '--help'], cwd=root, env=env, capture_output=True, text=True, timeout=30, check=True)
        report['orca'] = help_result.stdout.splitlines()[0]
        for suite, archive, bed in suites:
            workspace = root / suite
            workspace.mkdir()
            with zipfile.ZipFile(archive) as source:
                entries = [item for item in source.infolist() if not item.is_dir() and item.filename.lower().endswith('.3mf')]
                if not entries or len(entries) > 128 or sum(item.file_size for item in entries) > 256_000_000:
                    raise ValueError(f'Unexpected fixture size/count: {archive}')
                if any(item.file_size > 50_000_000 for item in entries):
                    raise ValueError(f'Oversized 3MF: {archive}')
                for index, entry in enumerate(entries):
                    # Do not extract arbitrary archive paths or keep generated G-code.
                    path = workspace / f'{index:03d}.3mf'
                    path.write_bytes(source.read(entry))
                    with zipfile.ZipFile(path) as model_zip:
                        model_info = model_zip.getinfo('3D/3dmodel.model')
                        if model_info.file_size > 32_000_000:
                            raise ValueError(f'Oversized model XML: {entry.filename}')
                        model = ET.fromstring(model_zip.read(model_info))
                    if model.attrib.get('unit', 'millimeter') != 'millimeter':
                        raise ValueError(f'Unexpected 3MF unit: {entry.filename}')
                    points = [[float(vertex.attrib[axis]) for axis in 'xyz'] for vertex in model.findall('.//{*}vertex')]
                    expected = [max(p[i] for p in points)-min(p[i] for p in points) for i in range(3)]
                    if index == 0:
                        exported = workspace / 'default.json'
                        subprocess.run(base+['--export-settings', str(exported), str(path)], cwd=root, env=env, capture_output=True, timeout=60, check=True)
                        settings = json.loads(exported.read_text())
                        # Use Orca's defaults with the fixture's test plate dimensions.
                        # Relative extrusion defaults require the per-layer reset.
                        settings.update({'from': 'User', 'type': 'machine', 'name': 'OpenSign3D generic QA',
                                         'layer_change_gcode': 'G92 E0',
                                         'printable_area': ['0x0', f'{bed[0]}x0', f'{bed[0]}x{bed[1]}', f'0x{bed[1]}'],
                                         'printable_height': str(bed[2])})
                        machine = workspace / 'machine.json'
                        machine.write_text(json.dumps(settings))
                    inspection = subprocess.run(base+['--inspect-mesh', str(path)], cwd=root, env=env, capture_output=True, text=True, timeout=60, check=True)
                    objects = json.loads(inspection.stdout)['objects']
                    if len(objects) != 1 or objects[0]['instance_count'] != 1:
                        raise ValueError(f'Expected one printable part: {entry.filename}')
                    bounds = objects[0]['bbox_world']
                    actual = bounds['size']
                    if not all(abs(a-b) < .02 for a, b in zip(expected, actual)):
                        raise ValueError(f'3MF size changed: {entry.filename}: {expected} -> {actual}')
                    if abs(bounds['min'][2]) >= .05:
                        raise ValueError(f'3MF not on plate: {entry.filename}')
                    if not (actual[0] <= bed[0]-5.99 and actual[1] <= bed[1]-5.99 or
                            actual[1] <= bed[0]-5.99 and actual[0] <= bed[1]-5.99) or actual[2] > bed[2]+.01:
                        raise ValueError(f'Part exceeds fixture plate: {entry.filename}')
                    out = workspace / f'slice-{index:03d}'
                    out.mkdir()
                    run = subprocess.run(base+['--load-settings', str(machine), '--arrange', '1', '--orient', '0',
                                               '--slice', '0', '--strict', '--export-3mf', 'sliced.3mf',
                                               '--outputdir', str(out), str(path)], cwd=root, env=env,
                                         capture_output=True, text=True, timeout=120)
                    result = json.loads((out/'result.json').read_text()) if (out/'result.json').exists() else {}
                    gcode = out/'plate_1.gcode'
                    part = {'suite': suite, 'file': entry.filename, 'dimensions_mm': [round(v, 3) for v in actual],
                            'exit_code': run.returncode, 'gcode_bytes': gcode.stat().st_size if gcode.exists() else 0,
                            'warnings': result.get('warnings', [])}
                    if run.returncode:
                        part['error'] = (run.stdout + run.stderr)[-3000:]
                    report['parts'].append(part)
                    print(json.dumps(part), flush=True)
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, indent=2)+'\n')
    if any(part['exit_code'] or not part['gcode_bytes'] or part['warnings'] for part in report['parts']):
        raise SystemExit('One or more parts did not slice cleanly; inspect the QA report.')
    print(f"Imported, checked dimensions and sliced {len(report['parts'])} parts in {report['orca']}.")

if __name__ == '__main__':
    main()
