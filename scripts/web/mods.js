// Mods saved in the browser: "Guardar mod" stores a .zip in IndexedDB, "Quitar mod" deletes it.
// The saved mods are handed to the game (window.FNF_USER_MODS) before it starts.
// Add ?sinmods to the address to start without them, for example to remove a broken one.
(function () {
  var BUILT_IN = ["FNFOnline", "ModMenuPort"];
  var dbPromise = null;

  function db() {
    if (!dbPromise) {
      dbPromise = new Promise(function (resolve, reject) {
        var open = indexedDB.open("fnf-mods", 1);
        open.onupgradeneeded = function () { open.result.createObjectStore("mods", { keyPath: "dir" }); };
        open.onsuccess = function () { resolve(open.result); };
        open.onerror = function () { reject(open.error); };
      });
    }
    return dbPromise;
  }

  function store(mode, action) {
    return db().then(function (database) {
      return new Promise(function (resolve, reject) {
        var tx = database.transaction("mods", mode);
        var request = action(tx.objectStore("mods"));
        tx.oncomplete = function () { resolve(request && request.result); };
        tx.onerror = tx.onabort = function () { reject(tx.error); };
      });
    });
  }

  function allMods() { return store("readonly", function (s) { return s.getAll(); }); }

  // ---------- zip ----------

  // Reads the zip in pieces: a whole mod in memory can be more than a phone has.
  async function bytes(file, start, length) {
    return new DataView(await file.slice(start, start + length).arrayBuffer());
  }

  async function unzip(file) {
    // The end record is in the last 64 KB (it can be followed by a comment).
    var tail = await bytes(file, Math.max(0, file.size - 65557), 65557);
    var end = tail.byteLength - 22;
    while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error("No es un archivo .zip válido.");
    var count = tail.getUint16(end + 10, true);
    var length = tail.getUint32(end + 12, true);
    var offset = tail.getUint32(end + 16, true);
    if (count === 0xffff || offset === 0xffffffff) throw new Error("El .zip es demasiado grande (ZIP64).");
    var view = await bytes(file, offset, length);
    var at = 0;
    var entries = [];
    for (var i = 0; i < count; i++) {
      var method = view.getUint16(at + 10, true);
      var size = view.getUint32(at + 20, true);
      var nameLength = view.getUint16(at + 28, true);
      var skip = view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
      var local = view.getUint32(at + 42, true);
      var name = new TextDecoder().decode(new Uint8Array(view.buffer, at + 46, nameLength)).replace(/\\/g, "/");
      at += 46 + nameLength + skip;
      if (name.endsWith("/") || name.startsWith("__MACOSX/") || name.split("/").indexOf("..") !== -1) continue;
      var header = await bytes(file, local, 30);
      var start = local + 30 + header.getUint16(26, true) + header.getUint16(28, true);
      entries.push({ name: name, method: method, raw: file.slice(start, start + size) });
    }
    return entries;
  }

  async function content(entry) {
    if (entry.method === 0) return new Uint8Array(await entry.raw.arrayBuffer());
    if (entry.method !== 8) throw new Error("Compresión no soportada en " + entry.name);
    var stream = entry.raw.stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  // A zip can hold one mod (with or without its folder) or several.
  async function readMods(file) {
    var entries = await unzip(file);
    var roots = entries
      .filter(function (e) { return /(^|\/)_polymod_meta\.json$/.test(e.name); })
      .map(function (e) { return e.name.slice(0, -"_polymod_meta.json".length); })
      .sort(function (a, b) { return a.length - b.length; })
      .filter(function (root, i, list) {
        return !list.slice(0, i).some(function (parent) { return root.startsWith(parent); });
      });
    if (!roots.length) throw new Error("Ese .zip no es un mod: no tiene _polymod_meta.json.");

    var mods = [];
    for (var root of roots) {
      var folder = root ? root.slice(0, -1).split("/").pop() : file.name.replace(/\.zip$/i, "");
      var dir = folder.replace(/[^\p{L}\p{N} ._-]/gu, "_").replace(/^\.+/, "") || "mod";
      if (BUILT_IN.indexOf(dir) !== -1) throw new Error('"' + dir + '" ya viene incluido en el juego.');
      var files = {};
      for (var entry of entries) {
        if (entry.name.startsWith(root)) files[entry.name.slice(root.length)] = await content(entry);
      }
      var meta = {};
      try { meta = JSON.parse(new TextDecoder().decode(files["_polymod_meta.json"])); } catch (e) {}
      if (meta.api_version && !/^0\.8\./.test(meta.api_version)) {
        throw new Error('"' + (meta.title || dir) + '" es para la versión ' + meta.api_version + " del juego; este necesita 0.8.x.");
      }
      mods.push({ dir: dir, title: meta.title || dir, files: files });
    }
    return mods;
  }

  // The web game plays .mp3, mods usually ship .ogg. Browsers decode by content, so offer both names.
  function addMp3Names(mod) {
    Object.keys(mod.files).forEach(function (path) {
      var mp3 = path.replace(/\.ogg$/i, ".mp3");
      if (mp3 !== path && !mod.files[mp3]) mod.files[mp3] = mod.files[path];
    });
    return mod;
  }

  // ---------- buttons ----------

  var box = null;

  function element(tag, css, text) {
    var node = document.createElement(tag);
    node.style.cssText = css;
    if (text) node.textContent = text;
    return node;
  }

  function button(text, color, onClick) {
    var node = element("button", "font:bold 16px 'VCR OSD Mono',monospace;color:#fff;background:" + color +
      ";border:2px solid #fff;border-radius:8px;padding:10px 14px;cursor:pointer;touch-action:manipulation", text);
    node.type = "button";
    node.onclick = function () { node.blur(); onClick(); };
    return node;
  }

  // Keeps taps and keys on the buttons from also reaching the game.
  function isolate(node) {
    ["mousedown", "mouseup", "click", "touchstart", "touchmove", "touchend", "pointerdown", "pointerup", "wheel", "keydown", "keyup"]
      .forEach(function (type) { node.addEventListener(type, function (e) { e.stopPropagation(); }); });
    return node;
  }

  function panel(title) {
    var back = isolate(element("div", "position:fixed;inset:0;background:rgba(0,0,0,.8);z-index:30;display:flex;align-items:center;justify-content:center"));
    var card = element("div", "background:#232327;color:#fff;font:16px 'VCR OSD Mono',monospace;border:2px solid #fff;border-radius:10px;padding:16px;width:min(90vw,460px);max-height:80vh;overflow:auto;display:flex;flex-direction:column;gap:10px");
    card.appendChild(element("div", "font-size:20px", title));
    back.appendChild(card);
    document.body.appendChild(back);
    return { card: card, close: function () { back.remove(); } };
  }

  function message(title, text, onClose) {
    var p = panel(title);
    p.card.appendChild(element("div", "white-space:pre-wrap", text));
    p.card.appendChild(button("Aceptar", "#444", function () { p.close(); if (onClose) onClose(); }));
  }

  function saveMod() {
    var input = document.createElement("input");
    input.type = "file";
    input.accept = ".zip,application/zip";
    input.multiple = true;
    input.onchange = async function () {
      if (!input.files.length) return;
      var wait = panel("Guardando mod...");
      try {
        var mods = [];
        for (var file of input.files) mods = mods.concat(await readMods(file));
        for (var mod of mods) await store("readwrite", function (s) { return s.put(mod); });
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
        wait.close();
        message("Mod guardado", mods.map(function (m) { return m.title; }).join("\n") +
          (window.lime ? "\n\nEl juego se recargará." : ""), function () { if (window.lime) location.reload(); });
      } catch (e) {
        wait.close();
        message("No se pudo guardar", (e && e.message) || String(e));
      }
    };
    input.click();
  }

  async function removeMod() {
    var mods;
    try { mods = await allMods(); } catch (e) { return message("Error", "El navegador no permite guardar mods."); }
    if (!mods.length) return message("Quitar mod", "No tienes mods guardados.");
    var p = panel("Quitar mod");
    mods.forEach(function (mod) {
      var row = element("div", "display:flex;gap:10px;align-items:center;justify-content:space-between");
      row.appendChild(element("span", "overflow-wrap:anywhere", mod.title));
      var remove = button("Quitar", "#a22", function () {
        // A second tap confirms.
        if (remove.textContent !== "¿Seguro?") { remove.textContent = "¿Seguro?"; return; }
        store("readwrite", function (s) { return s.delete(mod.dir); }).then(function () { location.reload(); });
      });
      row.appendChild(remove);
      p.card.appendChild(row);
    });
    p.card.appendChild(button("Cancelar", "#444", p.close));
  }

  function showButtons(visible) {
    if (!box) {
      if (!visible) return;
      box = isolate(element("div", "position:fixed;left:12px;bottom:12px;z-index:20;display:flex;gap:10px"));
      box.id = "fnf-mod-buttons";
      // Saved from a page without the game, so phones have the memory to unpack the mod.
      box.appendChild(button("Guardar mod", "#1f7a3a", function () { location.href = "./mods.html"; }));
      box.appendChild(button("Quitar mod", "#a22", removeMod));
      document.body.appendChild(box);
    }
    box.style.display = visible ? "flex" : "none";
  }

  window.fnfMods = { showButtons: showButtons, save: saveMod, remove: removeMod };

  // mods.html uses this file without the game.
  if (!window.lime) return;

  // Start the game once the saved mods are read.
  var embed = window.lime.embed;
  window.lime.embed = function () {
    var self = this;
    var args = arguments;
    var skip = new URLSearchParams(location.search).has("sinmods");
    (skip ? Promise.resolve([]) : allMods())
      .catch(function (e) { console.warn("Saved mods could not be read", e); return []; })
      .then(function (mods) {
        window.FNF_USER_MODS = mods.map(addMp3Names);
        embed.apply(self, args);
      });
  };
})();
