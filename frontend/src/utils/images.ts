// Resolve product/category image URI (adds base URL if path is relative)
const BASE_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';

export function resolveImageUri(src: string | undefined | null): string {
  if (!src) return '';
  if (src.startsWith('http://') || src.startsWith('https://') || src.startsWith('data:')) {
    return src;
  }
  if (src.startsWith('/')) {
    return `${BASE_URL}${src}`;
  }
  return src;
}
