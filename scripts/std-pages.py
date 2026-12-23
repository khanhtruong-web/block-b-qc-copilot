#!/usr/bin/env python3
"""Dựng ảnh từng trang của tài liệu chuẩn PQPOC rồi mã hoá, để app mở được bản vẽ mà link công khai không lộ tài liệu.

  STD_CODE=XXXX-XXXX-XXXX-XXXX python3 scripts/std-pages.py sup-N01=00003-00.pdf pms-N01=00002-00.pdf
  STD_CODE=XXXX-XXXX-XXXX-XXXX python3 scripts/std-pages.py pms-N01/data-1=pms.json   # số liệu bóc sẵn, số cuối là BUILTIN.v trong src/lib/std-builtin.ts
  STD_CODE=XXXX-XXXX-XXXX-XXXX python3 scripts/std-pages.py open=notes.txt             # cho máy có gói test tự mở

notes.txt: mỗi dòng một câu GENERAL NOTES chép đúng từ tờ ISO của dự án, dài từ 50 chữ và số. App gặp câu nào trong gói test
người dùng nạp thì dùng câu đó mở khoá, nên không ai phải gõ mã.

Khoá (STD_CODE) và notes.txt KHÔNG được ghi vào repo. Đổi mã hoặc đổi Rev thì dùng tên thư mục mới và sửa DIR trong src/lib/std-pages.ts.
Cần: pip install pymupdf pillow cryptography
"""
import base64, hashlib, io, json, os, sys
from multiprocessing import Pool
import pymupdf
from PIL import Image, ImageChops
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

SALT, ROUNDS = b'block-b-qc/std-pages/v1', 250_000
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'std', 'p')
LUT = [round(min(3, int(v / 255 * 3 + 0.5)) * 85) for v in range(256)]


def key() -> bytes:
    code = ''.join(c for c in os.environ['STD_CODE'].upper() if c.isalnum())
    return PBKDF2HMAC(SHA256(), 32, SALT, ROUNDS).derive(code.encode())


def one(a):
    name, pdf, n, k = a
    page = pymupdf.open(pdf)[n - 1]
    pm = page.get_pixmap(dpi=200 if page.rect.width > 1000 else 170, colorspace=pymupdf.csRGB, annots=False)
    r, g, b = Image.frombytes('RGB', (pm.width, pm.height), pm.samples).split()
    # Kênh tối nhất: chữ màu đánh dấu Rev thành chữ đen, đọc được ngoài nắng. 4 mức xám cho nhẹ
    im = ImageChops.darker(ImageChops.darker(r, g), b).point(LUT)
    buf = io.BytesIO()
    im.save(buf, 'WEBP', lossless=True, quality=60, method=4)
    data = pm.width.to_bytes(2, 'big') + pm.height.to_bytes(2, 'big') + buf.getvalue()
    return lock(k, f'{name}/{n}', data)


def lock(k: bytes, where: str, data: bytes) -> int:
    iv = os.urandom(12)
    out = iv + AESGCM(k).encrypt(iv, data, where.encode())
    with open(os.path.join(OUT, f'{where}.bin'), 'wb') as f:
        f.write(out)
    return len(out)


def doors(path: str) -> None:
    """open.json: khoá chính, khoá lại bằng từng câu GENERAL NOTES. Phải khớp openWith trong src/lib/std-pages.ts"""
    code, salt, out = os.environ['STD_CODE'].encode(), 'block-b-qc/open/v1', []
    for line in open(path, encoding='utf8'):
        note = ''.join(c for c in line.upper() if c.isascii() and c.isalnum())
        if len(note) < 50:
            continue
        iv = os.urandom(12)
        k = PBKDF2HMAC(SHA256(), 32, salt.encode(), ROUNDS).derive(note.encode())
        out.append({'h': hashlib.sha256(f'{salt}/{note}'.encode()).hexdigest()[:8], 'b': base64.b64encode(iv + AESGCM(k).encrypt(iv, code, None)).decode()})
    with open(os.path.join(OUT, 'open.json'), 'w') as f:
        json.dump({'k': out}, f)
    print('open.json', len(out), 'câu')


if __name__ == '__main__':
    k = key()
    for arg in sys.argv[1:]:
        name, pdf = arg.split('=', 1)
        if name == 'open':
            doors(pdf)
            continue
        if '/' in name:
            print(name, lock(k, name, open(pdf, 'rb').read()) // 1000, 'KB')
            continue
        os.makedirs(os.path.join(OUT, name), exist_ok=True)
        with Pool() as p:
            sizes = p.map(one, [(name, pdf, n, k) for n in range(1, len(pymupdf.open(pdf)) + 1)], chunksize=8)
        print(name, len(sizes), 'trang', round(sum(sizes) / 1e6, 1), 'MB')
