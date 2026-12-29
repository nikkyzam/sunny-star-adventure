/**
 * install.ts — "Put the game on this device": a home-screen icon, so a child can find the game
 * again without a grown-up typing an address.
 *
 *  - Android and computers (Chrome, Edge): the browser tells us when the game can be installed
 *    (`beforeinstallprompt`); the button then opens the browser's own install question.
 *  - iPad and iPhone: Safari has no such question, so the button shows the two taps to do it.
 *  - Already opened from the home screen: no button.
 *
 * Nothing is installed without the browser asking the person first.
 */

interface InstallEvent extends Event { prompt: () => Promise<unknown>; userChoice?: Promise<{ outcome: string }> }

export function initInstall(): () => void {
  const btn = document.getElementById("btn-install") as HTMLButtonElement | null;
  const help = document.getElementById("install-help");
  if (!btn || !help) return () => {};
  const standalone = () => window.matchMedia?.("(display-mode: standalone), (display-mode: fullscreen)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const ua = navigator.userAgent;
  // (an iPad can call itself a Mac: a Mac with a touch screen is an iPad)
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  let ask: InstallEvent | null = null;
  const show = (on: boolean) => { btn.style.display = on ? "" : "none"; if (!on) help.style.display = "none"; };

  const onCan = (e: Event) => {
    e.preventDefault(); // (we show our own button instead of the browser's banner)
    ask = e as InstallEvent;
    if (!standalone()) show(true);
  };
  const onDone = () => { ask = null; show(false); };
  const onClick = (e: Event) => {
    e.preventDefault();
    if (ask) {
      const a = ask;
      void a.prompt().then(() => a.userChoice).then((c) => { if (c?.outcome === "accepted") onDone(); }, () => {});
      return;
    }
    // iPad and iPhone: how to do it by hand
    help.style.display = help.style.display === "none" ? "" : "none";
  };
  window.addEventListener("beforeinstallprompt", onCan);
  window.addEventListener("appinstalled", onDone);
  btn.addEventListener("click", onClick);
  show(ios && !standalone());
  return () => {
    window.removeEventListener("beforeinstallprompt", onCan);
    window.removeEventListener("appinstalled", onDone);
    btn.removeEventListener("click", onClick);
  };
}
