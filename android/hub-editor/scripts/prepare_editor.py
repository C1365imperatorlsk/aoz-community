import hashlib, os, pathlib, sys, urllib.request
REF='d424a6f79b2b03d7c51b1c0b537d8ee818ba83a1'
BASE=f'https://raw.githubusercontent.com/C1365imperatorlsk/aoz-community/{REF}/'
FILES={
'data/message-editor-core.js':'0750cbecef24c33b5e9192537572b363d15f146a',
'data/message-editor-locales.js':'7e426c1b0a1edc11bb621feb9df261cca122ffec',
'data/message-editor-tools.js':'37273c678c2f0ff6899b1fa11c4bb94a02cf3b41',
'data/message-editor.js':'0020bef4b698c4d70f0bd0303e097180d5ddd344',
'data/message-editor-ui.css':'3c6a028e8acd89329fbaa65bebd69b9d2fd83a94',
'tests/message-editor-core.test.js':'f69a4cc6c0f66fad86132e9eec53faaf2c80a106',
}
def blob_sha(b): return hashlib.sha1(f'blob {len(b)}\0'.encode()+b).hexdigest()
def patch_editor(s):
    old=''' let ok=false;try{await navigator.clipboard.writeText(code);ok=true}catch{}
 if(!ok){try{area.focus();area.select();area.setSelectionRange(0,code.length);ok=document.execCommand('copy')}catch{}}'''
    new=''' let ok=false;try{ok=globalThis.HubAndroid.copy(code)===true}catch{}
 if(!ok){try{area.focus();area.select();area.setSelectionRange(0,code.length)}catch{}}'''
    if s.count(old)!=1: raise ValueError('Clipboard adapter: upstream changed; refusing to patch')
    return s.replace(old,new,1)
dest=pathlib.Path(sys.argv[1]); test=dest.parent/'editorUpstreamTests'
local=pathlib.Path(__file__).resolve().parents[3]
dest.mkdir(parents=True,exist_ok=True)
for name,sha in FILES.items():
    source=local/name
    if source.is_file() and blob_sha(source.read_bytes())==sha: b=source.read_bytes()
    else:
        with urllib.request.urlopen(BASE+name,timeout=30) as response: b=response.read()
    if blob_sha(b)!=sha: raise ValueError(f'Unexpected source checksum: {name}')
    out=test/name;out.parent.mkdir(parents=True,exist_ok=True);out.write_bytes(b)
    if name.startswith('data/'):
        if name=='data/message-editor.js': b=patch_editor(b.decode('utf-8')).encode('utf-8')
        (dest/pathlib.Path(name).name).write_bytes(b)
print('Verified pinned Hub sources:',REF)
