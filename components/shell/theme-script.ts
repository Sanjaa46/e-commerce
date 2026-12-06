/** Storage key for the visitor's explicit theme; absent = follow the system. */
export const THEME_STORAGE_KEY = "tal-theme";

/**
 * Runs before first paint (inline in <head>): marks JS as available and applies a
 * saved theme, so a night visitor never sees a flash of the day theme. It also sets
 * `data-loaded` once the page has loaded (when the browser is idle) or at the first
 * scroll, tap or key: pictures below the first screen wait for it (D-038).
 */
export const THEME_INIT_SCRIPT = `(function(){var d=document.documentElement;d.classList.add("js");try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark")d.setAttribute("data-theme",t);}catch(e){}var done=0;function mark(){if(!done){done=1;d.setAttribute("data-loaded","")}}addEventListener("load",function(){(window.requestIdleCallback||setTimeout)(mark)},{once:true});["scroll","pointerdown","keydown"].forEach(function(e){addEventListener(e,mark,{once:true,passive:true})})})();`;
