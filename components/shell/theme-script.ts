/** Storage key for the visitor's explicit theme; absent = follow the system. */
export const THEME_STORAGE_KEY = "tal-theme";

/**
 * Runs before first paint (inline in <head>): marks JS as available and applies a
 * saved theme, so a night visitor never sees a flash of the day theme.
 */
export const THEME_INIT_SCRIPT = `(function(){var d=document.documentElement;d.classList.add("js");try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark")d.setAttribute("data-theme",t);}catch(e){}})();`;
