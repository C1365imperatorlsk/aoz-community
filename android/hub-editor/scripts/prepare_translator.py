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
    original_classes=aar.read('classes.jar')
# The pinned vendor AAR was built against standard Java. Its embedded (?U)
# flag is not accepted by Android's ICU regex engine. Replace the single
# known constant in the derived AAR, without modifying the pinned input.
# (?i) is supported by ICU; the regex has explicit Unicode letter/number
# classes and its only literal letters (X/Y) are already case insensitive.
core='app/communityhub/translator/TranslatorCore.class'
jar_buffer=io.BytesIO()
with zipfile.ZipFile(io.BytesIO(original_classes)) as old_jar, zipfile.ZipFile(jar_buffer,'w') as new_jar:
    for item in old_jar.infolist():
        payload=old_jar.read(item.filename)
        if item.filename==core:
            assert payload.count(b'(?U)(?:')==1, 'unexpected vendor regex'
            payload=payload.replace(b'(?U)(?:',b'(?i)(?:',1)
            assert b'(?U)' not in payload
        new_jar.writestr(item,payload)
    assert core in old_jar.namelist()
patched_classes=jar_buffer.getvalue()
aar_buffer=io.BytesIO()
with zipfile.ZipFile(io.BytesIO(data)) as old_aar, zipfile.ZipFile(aar_buffer,'w') as new_aar:
    for item in old_aar.infolist():
        new_aar.writestr(item,patched_classes if item.filename=='classes.jar' else old_aar.read(item.filename))
(vendor/'hub-assistant-translator.aar').write_bytes(aar_buffer.getvalue())
(vendor/'translator-classes.jar').write_bytes(patched_classes)
# Verify the corrected pattern against native ICU, not just a desktop JVM.
import ctypes, ctypes.util
libname=ctypes.util.find_library('icui18n')
assert libname, 'ICU regex regression requires libicui18n'
lib=ctypes.CDLL(libname)
suffix=libname.split('.')[-1]
open_regex=getattr(lib,'uregex_open_'+suffix)
open_regex.argtypes=[ctypes.c_void_p,ctypes.c_int32,ctypes.c_uint32,ctypes.c_void_p,ctypes.POINTER(ctypes.c_int32)]
open_regex.restype=ctypes.c_void_p
close_regex=getattr(lib,'uregex_close_'+suffix)
close_regex.argtypes=[ctypes.c_void_p]
close_regex.restype=None
with zipfile.ZipFile(io.BytesIO(original_classes)) as j:
    c=j.read(core)
    i=c.index(b'(?U)(?:')
    length=int.from_bytes(c[i-2:i],'big')
    assert c[i-3]==1 and length>0
    original=c[i:i+length].decode('utf-8')
corrected=original.replace('(?U)','(?i)',1)
def icu_status(pattern):
    b=pattern.encode('utf-16le')
    buf=ctypes.create_string_buffer(b)
    err=ctypes.c_int32(0)
    handle=open_regex(buf,len(b)//2,0,None,ctypes.byref(err))
    if handle:
        close_regex(handle)
    return err.value
assert icu_status(original)>0
assert icu_status(corrected)<=0
assert icu_status('ZZHUB(?:[A-Z]{6})ZZ|'+corrected)<=0
print('Android ICU regression PASS: PROTECT and OUTPUT patterns compile')
print('Verified exact user-supplied translator ZIP/AAR, 20 languages, 23 strings per locale, arm64 JNI library.')
