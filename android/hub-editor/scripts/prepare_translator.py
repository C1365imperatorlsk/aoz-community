from pathlib import Path
import hashlib, zipfile, io, re
root=Path(__file__).resolve().parent.parent
vendor=root/'vendor'
archive=vendor/'translator-library.zip'
assert hashlib.sha256(archive.read_bytes()).hexdigest()=='4a895a0b8a3ab2cf9bf8d18a9ad01bcdcf8eab78076828c3d81018d5261c1018','Translator ZIP differs from user attachment'
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None
    data=z.read('dist/hub-assistant-translator.aar')
assert hashlib.sha256(data).hexdigest()=='a1fd339646f6331af94d6244f9ba80e6e50db32b1e95881cdc6bdb00d7bd805a','AAR hash mismatch'
(vendor/'hub-assistant-translator.aar').write_bytes(data)
with zipfile.ZipFile(io.BytesIO(data)) as aar:
    assert aar.testzip() is None
    assert 'jni/arm64-v8a/libhub_tencent.so' in aar.namelist()
    manifest=aar.read('AndroidManifest.xml').decode()
    assert 'android:exported="false"' in manifest and '<uses-permission' not in manifest
    rows=aar.read('assets/hub-translator/strings.psv').decode().strip().splitlines()
    expected={'ru','en','es','vi','ar','zh-Hant','hr','it','pt-BR','de','nl','fr','zh-Hans','ja','ko','th','tr','pl','ms','id'}
    assert len(rows)==20 and {r.split('|')[0] for r in rows}==expected
    assert all(len(r.split('|'))==24 and all(s.strip() for s in r.split('|')) for r in rows)
    (vendor/'translator-classes.jar').write_bytes(aar.read('classes.jar'))
print('Verified exact user-supplied translator ZIP/AAR, 20 languages, 23 strings per locale, arm64 JNI library.')
