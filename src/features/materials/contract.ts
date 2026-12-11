export const maxMaterialBytes = 4 * 1024 * 1024;

export function validMaterialName(name: unknown): name is string {
  return typeof name === 'string' && name.length > 0 && name !== '.' && name !== '..' && name !== '.gitkeep' &&
    !/[\\/\u0000-\u001f\u007f]/.test(name);
}
