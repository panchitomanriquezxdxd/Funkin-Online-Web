// Picks the PC or the phone/tablet build of the game.
// Force one with ?modo=pc or ?modo=movil (remembered until ?modo=auto).
(function () {
  var mode = null;
  try {
    var asked = new URLSearchParams(location.search).get("modo");
    if (asked === "auto") localStorage.removeItem("fnf-modo");
    else if (asked === "pc" || asked === "movil") localStorage.setItem("fnf-modo", asked);
    mode = asked === "pc" || asked === "movil" ? asked : localStorage.getItem("fnf-modo");
  } catch (e) {}
  if (mode !== "pc" && mode !== "movil") {
    var ua = navigator.userAgent || "";
    var mobile =
      /Android|iPhone|iPad|iPod|IEMobile|Mobile/i.test(ua) ||
      // iPadOS 13+ says it is a Mac, but it has a touchscreen.
      (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ||
      !!(navigator.userAgentData && navigator.userAgentData.mobile);
    mode = mobile ? "movil" : "pc";
  }
  window.FNF_DEVICE = mode;
  if (mode === "movil") {
    document.write('<style>#openfl-content,canvas{touch-action:none;-webkit-user-select:none;user-select:none}</style>');
  }
  document.write('<script src="./' + (mode === "movil" ? "Funkin-mobile.js" : "Funkin.js") + '"><\/script>');
  document.write('<script src="./mods.js"><\/script>');
  document.write('<script src="./fullscreen.js"><\/script>');
})();
