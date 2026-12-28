import { mix } from 'palette/node';
import { mix as fallback } from 'palette';

export function render(color: string, useFallback: boolean) {
  return useFallback ? fallback(color) : mix(color);
}
