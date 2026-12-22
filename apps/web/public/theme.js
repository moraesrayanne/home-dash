/* global document */
// The last theme of this device, before the first paint (see src/theme/ThemeSync.tsx). It is a file
// and not a script in the page because the Content-Security-Policy refuses inline scripts.
try {
  const theme = localStorage.getItem('hd.theme');
  if (theme) document.documentElement.dataset.theme = theme;
} catch {
  // Without storage the page opens in the default theme.
}
