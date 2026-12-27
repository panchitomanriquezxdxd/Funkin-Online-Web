// "Pantalla completa" button. Hidden while a song is being played (window.fnfFullscreen.playing),
// and on browsers which cannot make a page full screen (Safari on iPhone).
(function () {
  var root = document.documentElement;
  var enter = root.requestFullscreen || root.webkitRequestFullscreen;
  var exit = document.exitFullscreen || document.webkitExitFullscreen;
  var button = null;
  var playing = false;

  function active() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }

  function update() {
    if (!button) return;
    button.style.display = playing ? "none" : "block";
    button.title = active() ? "Salir de pantalla completa" : "Pantalla completa";
    button.setAttribute("aria-label", button.title);
  }

  window.fnfFullscreen = { playing: function (value) { playing = value; update(); } };
  if (!enter) return;

  function toggle() {
    button.blur();
    if (active()) { exit.call(document); return; }
    Promise.resolve(enter.call(root)).then(function () {
      // Phones: turn to landscape, where the browser allows it.
      if (screen.orientation && screen.orientation.lock) return screen.orientation.lock("landscape");
    }).catch(function () {});
  }

  window.addEventListener("DOMContentLoaded", function () {
    button = document.createElement("button");
    button.id = "fnf-fullscreen";
    button.type = "button";
    button.style.cssText = "position:fixed;top:4px;right:4px;z-index:10;opacity:.75;width:34px;height:34px;padding:5px;" +
      "background:#000;border:2px solid #fff;border-radius:8px;cursor:pointer;touch-action:manipulation";
    button.innerHTML = '<svg viewBox="0 0 20 20" width="100%" height="100%" fill="none" stroke="#fff" stroke-width="2.5">' +
      '<path d="M2 7V2h5M13 2h5v5M18 13v5h-5M7 18H2v-5"/></svg>';
    button.onclick = toggle;
    // Keeps taps on the button from also reaching the game.
    ["mousedown", "mouseup", "click", "touchstart", "touchend", "pointerdown", "pointerup", "keydown", "keyup"]
      .forEach(function (type) { button.addEventListener(type, function (e) { e.stopPropagation(); }); });
    document.body.appendChild(button);
    document.addEventListener("fullscreenchange", update);
    document.addEventListener("webkitfullscreenchange", update);
    update();
  });
})();
