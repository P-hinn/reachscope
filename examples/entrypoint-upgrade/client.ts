const browser = import('palette/browser');

export function preview(color: string) {
  return browser.then(({ mix: blend }) => blend(color));
}
