// Runs before the page paints (next/script beforeInteractive in app/layout.jsx), so there is
// no flash: it applies the saved theme (else the OS setting), accent and sidebar state with
// the same keys and defaults as lib/themePrefs.js, and marks that JavaScript is on (scroll
// reveals on the marketing pages). Kept as plain ES5 because it runs before any bundle.
// Storage reads go through g(), so blocked storage still gets the OS theme and defaults.
const EARLY_SCRIPT = "(function(){var d=document.documentElement;"
  + "function g(k){try{return window.localStorage.getItem(k)}catch(e){return null}}"
  + "var t=g('wk-theme');"
  + "if(t!=='dark'&&t!=='light')t=window.matchMedia"
  + "&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';"
  + "d.setAttribute('data-theme',t);"
  + "var a=g('wk-accent');"
  + "d.setAttribute('data-accent',a==='teal'||a==='indigo'?a:'lime');"
  + "d.setAttribute('data-sidebar',g('wk-sidebar')==='collapsed'?'collapsed':'expanded');"
  + "d.classList.add('js')})()";

export default EARLY_SCRIPT;
