#!/usr/bin/env python3
"""Dựng ảnh từng trang của tài liệu chuẩn PQPOC rồi mã hoá, để app mở được bản vẽ mà link công khai không lộ tài liệu.

  STD_CODE=XXXX-XXXX-XXXX-XXXX python3 scripts/std-pages.py sup-N01=00003-00.pdf pms-N01=00002-00.pdf
  STD_CODE=XXXX-XXXX-XXXX-XXXX python3 scripts/std-pages.py pms-N01/data-1=pms.json   # số liệu bóc sẵn, số cuối là BUILTIN.v trong src/lib/db.ts

Mã đội (STD_CODE) KHÔNG được ghi vào repo. Đổi mã hoặc đổi Rev thì dùng tên thư mục mới và sửa DIR trong src/lib/std-pages.ts.
Cần: pip install pymupdf pillow cryptography
"""
import io, os, sys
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


if __name__ == '__main__':
    k = key()
    for arg in sys.argv[1:]:
        name, pdf = arg.split('=', 1)
        if '/' in name:
            print(name, lock(k, name, open(pdf, 'rb').read()) // 1000, 'KB')
            continue
        os.makedirs(os.path.join(OUT, name), exist_ok=True)
        with Pool() as p:
            sizes = p.map(one, [(name, pdf, n, k) for n in range(1, len(pymupdf.open(pdf)) + 1)], chunksize=8)
        print(name, len(sizes), 'trang', round(sum(sizes) / 1e6, 1), 'MB')
