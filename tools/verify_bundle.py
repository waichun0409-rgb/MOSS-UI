"""Read-only reproducible source integrity, syntax and isolated route checks."""
import ast, hashlib, json, subprocess, sys, types, zipfile, importlib.util
from pathlib import Path
R=Path(__file__).resolve().parents[1]
sha=lambda b:hashlib.sha256(b).hexdigest()
m=json.loads((R/'VERSION_MANIFEST.json').read_text())
files=syntax=0
for c in m['components']:
    if 'original_archive' not in c:
        for f in c['files']:
            path = R / f['path']
            content = path.read_bytes()
            assert len(content) == f['bytes'] and sha(content) == f['sha256'], path
            if path.suffix == '.py':
                ast.parse(content, filename=str(path))
                syntax += 1
            elif path.suffix in ('.js', '.mjs'):
                subprocess.run(['node', '--input-type=module', '--check'], input=content, check=True)
                syntax += 1
        package_manifest = json.loads((R / c['install_path'] / 'VERSION_MANIFEST.json').read_text())
        assert package_manifest['version'] == c['version']
        assert package_manifest['node_type'] == c['node_type']
        by_path = {f['path']: f for f in c['files']}
        for f in package_manifest['files']:
            path = f"{c['install_path']}/{f['path']}"
            assert by_path[path] == {**f, 'path': path}, path
        print(f"PASS: {len(c['files'])} files verified for {c['id']}")
        continue
    p=R/c['original_archive']; assert sha(p.read_bytes())==c['sha256']
    with zipfile.ZipFile(p) as z:
        assert z.testzip() is None
        for f in c['files']:
            path=R/f['path']; b=path.read_bytes()
            assert b==z.read(f['archive_member']) and sha(b)==f['sha256']; files+=1
            if path.suffix=='.py': ast.parse(b,filename=str(path)); syntax+=1
            elif path.suffix in ('.js','.mjs'):
                subprocess.run(['node','--input-type=module','--check'],input=b,check=True); syntax+=1
print(f'PASS: {files} original files unchanged; {syntax} Python/JS syntax checks; 3 source archives CRC/SHA-256')
# Import only the routing module with a fake ComfyUI nodes registry. No server or models.
previous=sys.modules.get('nodes'); fake=types.ModuleType('nodes'); fake.NODE_CLASS_MAPPINGS={}; sys.modules['nodes']=fake
try:
    spec=importlib.util.spec_from_file_location('moss_route_check',R/'packages/moss_layout_review/prompt_routing.py'); mod=importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
    for switch_type,(select,slots) in mod.SWITCH_INPUTS.items():
        for method in (1,2,3):
            switch={select:method,slots[0]:['20',0],slots[1]:['21',0],slots[2]:['3',0]}
            bridge={'mode':['4',0],'original_prompt':['1',0],'ta_caption':['20',0],'ta_reasoning':['20',1]}
            p={'prompt':{'1':{'class_type':switch_type,'inputs':switch},'3':{'class_type':'MossLayoutPromptRoute','inputs':bridge},'4':{'class_type':'MossLayoutControls','inputs':{}},'5':{'class_type':'MossLayoutDraftPreview','inputs':{'mode':['4',0]}},'6':{'class_type':'Monitor','inputs':{'text':['3',1]}},'7':{'class_type':'Independent','inputs':{'x':1}}},'partial_execution_targets':['5','6','7']}
            mod.isolate_prompt_routes(p)
            assert [x for x in slots if x in switch]==[slots[method-1]]
            assert p['prompt']['7']['inputs']=={'x':1}
            if method==1: assert p['prompt']['6']['inputs']['text']==['20',0] and '5' not in p['partial_execution_targets']
            if method==2: assert p['prompt'][p['prompt']['6']['inputs']['text'][0]]['class_type']=='PrimitiveString' and '5' not in p['partial_execution_targets']
            if method==3: assert bridge['unified_switch'] is True and 'original_prompt' not in bridge and '5' in p['partial_execution_targets']
    unrelated={'prompt':{'1':{'class_type':'ImpactSwitch','inputs':{'select':2,'input1':['10',0],'input2':['11',0],'input3':['12',0]}}}}
    baseline=json.dumps(unrelated,sort_keys=True); mod.isolate_prompt_routes(unrelated); assert json.dumps(unrelated,sort_keys=True)==baseline
    print('PASS: 6 isolated route cases (2 switch types × 3 methods) + unrelated graph unchanged')
finally:
    if previous is None: sys.modules.pop('nodes',None)
    else: sys.modules['nodes']=previous
subprocess.run(['node',str(R/'tools/check_appearance.mjs')],check=True)
if (R/'SHA256SUMS.txt').exists():
    for line in (R/'SHA256SUMS.txt').read_text().splitlines():
        h,p=line.split('  ',1); assert sha((R/p).read_bytes())==h,p
    print('PASS: full bundle file SHA-256 list')
