import { inBrowser, type Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    if (!inBrowser) return;
    const dialogs = new WeakSet<HTMLElement>();
    function onFocus(event: FocusEvent) {
      if (!(event.target instanceof HTMLElement)) return;
      const dialog = event.target.closest<HTMLElement>('.VPLocalSearchBox');
      if (!dialog || dialogs.has(dialog)) return;
      dialogs.add(dialog);
      const opener = event.relatedTarget;

      // The search component moves focus before its trap takes a snapshot.
      // Restore only on dismissal. Navigation should keep its own focus.
      const restore = () => {
        requestAnimationFrame(() => {
          if (dialog.isConnected || document.activeElement !== document.body) return;
          const button = document.querySelector<HTMLElement>('#local-search button');
          const target =
            opener instanceof HTMLElement && opener.isConnected && opener !== document.body
              ? opener
              : button;
          target?.focus({ preventScroll: true });
        });
      };
      dialog.addEventListener('keydown', (key) => {
        if (key.key === 'Escape') restore();
      });
      dialog.addEventListener('click', (click) => {
        if (click.target instanceof Element && click.target.closest('.back-button, .backdrop'))
          restore();
      });
    }
    document.addEventListener('focusin', onFocus);
    app.onUnmount(() => document.removeEventListener('focusin', onFocus));
  },
} satisfies Theme;
