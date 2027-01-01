/** Fired by Chromium browsers when the page can be installed. Not in the DOM types. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    __BONDERY_INSTALL_PROMPT__?: BeforeInstallPromptEvent | null;
  }
}

const PWA_INSTALLED_KEY = "bondery_pwa_installed";
const INSTALL_STATE_EVENT = "bondery:install-state";

/**
 * Runs in the `<head>`, before React. The browser fires `beforeinstallprompt` once per page load,
 * often before Settings is open, so a listener in a component misses it. This one keeps the event
 * for later. It also remembers an install, because a browser tab cannot ask whether one exists.
 */
const INSTALL_PROMPT_SCRIPT = `(function(){
var save=function(prompt,installed){
window.__BONDERY_INSTALL_PROMPT__=prompt;
try{if(installed){localStorage.setItem("${PWA_INSTALLED_KEY}","true")}else{localStorage.removeItem("${PWA_INSTALLED_KEY}")}}catch(e){}
window.dispatchEvent(new Event("${INSTALL_STATE_EVENT}"));
};
window.addEventListener("beforeinstallprompt",function(event){event.preventDefault();save(event,false)});
window.addEventListener("appinstalled",function(){save(null,true)});
if(window.matchMedia("(display-mode: standalone)").matches){save(null,true)}
})();`;

function subscribeToInstallState(onChange: () => void): () => void {
  window.addEventListener(INSTALL_STATE_EVENT, onChange);
  return () => window.removeEventListener(INSTALL_STATE_EVENT, onChange);
}

/** Chromium on a computer or on Android. Safari and Firefox have no install prompt. */
function supportsInstallPrompt(): boolean {
  return "onbeforeinstallprompt" in window;
}

function hasInstallPrompt(): boolean {
  return Boolean(window.__BONDERY_INSTALL_PROMPT__);
}

/**
 * True in the installed app, and in a browser that installed it before. Only a browser with an
 * install prompt can clear the saved flag after an uninstall, so only there the flag counts.
 */
function isAppInstalled(): boolean {
  if (window.matchMedia("(display-mode: standalone)").matches) {
    return true;
  }
  try {
    return supportsInstallPrompt() && localStorage.getItem(PWA_INSTALLED_KEY) === "true";
  } catch {
    return false;
  }
}

/** Opens the install dialog of the browser. `false` when the browser did not offer one. */
async function showInstallPrompt(): Promise<boolean> {
  const event = window.__BONDERY_INSTALL_PROMPT__;
  if (!event) {
    return false;
  }

  // The browser accepts one `prompt()` per event.
  window.__BONDERY_INSTALL_PROMPT__ = null;
  try {
    await event.prompt();
    await event.userChoice;
    return true;
  } catch {
    return false;
  } finally {
    window.dispatchEvent(new Event(INSTALL_STATE_EVENT));
  }
}

export {
  hasInstallPrompt,
  INSTALL_PROMPT_SCRIPT,
  isAppInstalled,
  showInstallPrompt,
  subscribeToInstallState,
  supportsInstallPrompt,
};
