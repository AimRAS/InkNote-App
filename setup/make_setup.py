"""Builds "InkNote Setup.exe": one file that carries the whole app, like the setup files of other Windows apps.

    python setup/make_setup.py [where to write it]

Default output: "InkNote Setup.exe" next to the inknote folder. Layout of the file:
    [setup/stub.exe][setup/install.ps1][setup/icon.png][zip of the app][48-byte trailer]
The zip holds the app under app/ and each runtime-<arch>.zip from setup/ unpacked under runtime-<arch>/.
trailer = b"INKSETUP" + ps1Off + ps1Len + pngOff + pngLen + zipOff  (little-endian 64-bit numbers)
"""
import os, sys, shutil, struct, tempfile, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ITEMS = ['index.html', 'css', 'js', 'addons', 'vendor', 'mcp', 'electron', 'package.json', 'README.md']
SETUP_FILES = ['icon.png', 'inknote.ico', 'install.ps1', 'runtime.txt']


def version():
    import json
    try:
        return json.load(open(os.path.join(ROOT, 'package.json'), encoding='utf-8')).get('version', '')
    except Exception:
        return ''


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(ROOT), 'InkNote Setup.exe')
    fd, tmp = tempfile.mkstemp(suffix='.zip'); os.close(fd)
    try:
        with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED, compresslevel=6, allowZip64=True) as z:
            for item in ITEMS:
                src = os.path.join(ROOT, item)
                if os.path.isdir(src):
                    for d, _, files in os.walk(src):
                        for f in files:
                            p = os.path.join(d, f)
                            z.write(p, 'app/' + os.path.relpath(p, ROOT).replace(os.sep, '/'))
                elif os.path.isfile(src):
                    z.write(src, 'app/' + item)
            for f in SETUP_FILES:
                p = os.path.join(HERE, f)
                if os.path.isfile(p):
                    z.write(p, 'app/setup/' + f)
            for name in sorted(os.listdir(HERE)):
                full = os.path.join(HERE, name)
                if name.startswith('runtime-') and os.path.isdir(full):   # an unpacked runtime (what the GitHub build makes)
                    arch = name[len('runtime-'):]
                    for d, _, files in os.walk(full):
                        for f in files:
                            p = os.path.join(d, f)
                            z.write(p, 'runtime-%s/%s' % (arch, os.path.relpath(p, full).replace(os.sep, '/')))
                    print('added runtime', arch)
                    continue
                if name.startswith('runtime-') and name.endswith('.zip') and not os.path.isdir(full[:-4]):
                    arch = name[len('runtime-'):-len('.zip')]
                    with zipfile.ZipFile(os.path.join(HERE, name)) as r:
                        for info in r.infolist():
                            if info.is_dir():
                                continue
                            zi = zipfile.ZipInfo('runtime-%s/%s' % (arch, info.filename), info.date_time)
                            zi.compress_type = zipfile.ZIP_DEFLATED; zi.external_attr = info.external_attr
                            with r.open(info) as a, z.open(zi, 'w', force_zip64=True) as b:
                                shutil.copyfileobj(a, b, 1 << 20)
                    print('added runtime', arch)
        stub = open(os.path.join(HERE, 'stub.exe'), 'rb').read()
        ps1 = open(os.path.join(HERE, 'install.ps1'), 'rb').read()
        png = open(os.path.join(HERE, 'icon.png'), 'rb').read()
        with open(out, 'wb') as o:
            o.write(stub)
            ps1_off = o.tell(); o.write(ps1)
            png_off = o.tell(); o.write(png)
            zip_off = o.tell()
            with open(tmp, 'rb') as zf:
                shutil.copyfileobj(zf, o, 1 << 20)
            o.write(b'INKVER' + version().encode('ascii', 'ignore')[:26].ljust(26, b'\0'))   # lets the setup program see which version it carries
            o.write(b'INKSETUP' + struct.pack('<5q', ps1_off, len(ps1), png_off, len(png), zip_off))
        print('wrote', out, round(os.path.getsize(out) / 1048576, 1), 'MB')
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)


if __name__ == '__main__':
    main()
