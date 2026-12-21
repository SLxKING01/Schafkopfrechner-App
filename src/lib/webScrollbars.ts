import { Platform } from 'react-native';

/** Hides the browser's scrollbars on web; scrolling itself still works. */
export function hideWebScrollbars() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  if (document.getElementById('hide-scrollbars')) return;
  const style = document.createElement('style');
  style.id = 'hide-scrollbars';
  style.textContent =
    '*{scrollbar-width:none}*::-webkit-scrollbar{display:none;width:0;height:0}';
  document.head.appendChild(style);
}
