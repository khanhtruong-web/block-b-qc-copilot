/** Ảnh 12 MP của điện thoại nặng 4–6 MB: thu lại vẫn đọc được tem ron, đầu bulong */
export async function shrink(file: Blob, side = 1600, quality = 0.8): Promise<Blob> {
  const b = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, side / Math.max(b.width, b.height));
  const c = document.createElement('canvas');
  c.width = Math.round(b.width * k);
  c.height = Math.round(b.height * k);
  c.getContext('2d')?.drawImage(b, 0, 0, c.width, c.height);
  b.close();
  return new Promise((resolve, reject) => c.toBlob((x) => (x ? resolve(x) : reject(new Error('Không nén được ảnh'))), 'image/jpeg', quality));
}

export function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error('Không đọc được ảnh'));
    r.readAsDataURL(blob);
  });
}
