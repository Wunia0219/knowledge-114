export const maxMaterialBytes = 4 * 1024 * 1024;
export const materialLimitMessage = `每個檔案上限為 ${maxMaterialBytes / 1024 ** 2} MB。`;
export const maxEncodedBytes = 4 * Math.ceil(maxMaterialBytes / 3);
// 預留檔名與 JSON 欄位，刪除請求不含檔案內容。
export const materialRequestLimit = (method: string) => 4096 + (method === 'POST' ? maxEncodedBytes : 0);

export function validMaterialName(name: unknown): name is string {
  return typeof name === 'string' && name.length <= 255 && !!name.trim() && name !== '.' && name !== '..' && name !== '.gitkeep' &&
    !/[\\/\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(name);
}
