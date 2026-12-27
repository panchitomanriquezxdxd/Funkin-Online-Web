package funkin.modding;

#if html5
import haxe.io.Bytes;
import lime.graphics.Image;
import openfl.display.BitmapData;
import polymod.fs.ZipFileSystem;

/**
 * Mods on the web build. There is no mods folder, so mods live in Polymod's in-memory file system:
 * the ones bundled with the game (Haxe resources, see `project.hxp`) and the ones the player saved
 * in the browser (`scripts/web/mods.js`, which fills `window.FNF_USER_MODS` before the game starts).
 */
@:keep
@:access(funkin.modding.PolymodHandler)
class WebMods
{
  static final BUILT_IN:Array<String> = ['FNFOnline', 'ModMenuPort'];
  static final RESOURCE_PREFIX:String = 'webmod:';
  static final LIST_KEY:String = 'fnf-mods-lista';

  static var fileSystem:ZipFileSystem;
  static var icons:Map<String, BitmapData> = [];

  public static function isBuiltIn(dir:String):Bool
  {
    return BUILT_IN.indexOf(dir) != -1;
  }

  public static function addFiles(fs:ZipFileSystem):Void
  {
    fileSystem = fs;

    for (name in haxe.Resource.listNames())
    {
      if (!StringTools.startsWith(name, RESOURCE_PREFIX)) continue;
      final data = haxe.Resource.getBytes(name);
      if (data != null) fs.addFileBytes('${PolymodHandler.MOD_FOLDER}/${name.substr(RESOURCE_PREFIX.length)}', data);
    }

    final userMods:Array<Dynamic> = js.Syntax.code('window.FNF_USER_MODS || []');
    for (mod in userMods)
    {
      final dir:String = mod.dir;
      if (isBuiltIn(dir)) continue;
      for (path in Reflect.fields(mod.files))
      {
        final data:js.lib.Uint8Array = Reflect.field(mod.files, path);
        fs.addFileBytes('${PolymodHandler.MOD_FOLDER}/$dir/$path', Bytes.ofData(data.buffer));
      }
    }
  }

  /**
   * Removes the mods the player turned off and sorts the rest, lowest priority first.
   * Mods which are not in the saved list yet (just added) are enabled with the highest priority.
   */
  public static function loadOrder(dirs:Array<String>):Array<String>
  {
    final saved = readList();
    final position = function(dir:String):Int {
      if (isBuiltIn(dir)) return -1;
      final index = saved.enabled.indexOf(dir);
      return index == -1 ? saved.enabled.length : index;
    };
    final result = [for (dir in dirs) if (isBuiltIn(dir) || saved.disabled.indexOf(dir) == -1) dir];
    result.sort((a, b) -> position(a) - position(b));
    return result;
  }

  public static function saveList(enabled:Array<String>, disabled:Array<String>):Void
  {
    try
    {
      js.Browser.getLocalStorage().setItem(LIST_KEY, haxe.Json.stringify({enabled: enabled, disabled: disabled}));
    }
    catch (e:Dynamic) {}
  }

  static function readList():{enabled:Array<String>, disabled:Array<String>}
  {
    try
    {
      final text = js.Browser.getLocalStorage().getItem(LIST_KEY);
      if (text != null)
      {
        final data:Dynamic = haxe.Json.parse(text);
        final enabled:Array<String> = data.enabled;
        final disabled:Array<String> = data.disabled;
        return {enabled: enabled ?? [], disabled: disabled ?? []};
      }
    }
    catch (e:Dynamic) {}
    return {enabled: [], disabled: []};
  }

  /**
   * The browser can only decode images asynchronously, so the images and icons
   * of the loaded mods are decoded ahead of time.
   */
  public static function preloadImages(dirs:Array<String>):Void
  {
    for (dir in dirs)
    {
      final root = '${PolymodHandler.MOD_FOLDER}/$dir';
      for (path in fileSystem.readDirectoryRecursive(root))
      {
        final lower = path.toLowerCase();
        if (!StringTools.endsWith(lower, '.png') && !StringTools.endsWith(lower, '.jpg')) continue;
        final fullPath = '$root/$path';
        Image.loadFromBytes(fileSystem.getFileBytes(fullPath)).onComplete(function(image) {
          @:privateAccess
          for (library in lime.utils.Assets.libraries)
          {
            if (Std.isOfType(library, polymod.backends.LimeBackend.LimeModLibrary))
            {
              final modLibrary:polymod.backends.LimeBackend.LimeModLibrary = cast library;
              modLibrary.imageCache.set(fullPath, image);
            }
          }
        });
      }
    }

    for (mod in PolymodHandler.getAllMods())
    {
      final dir = mod.dirName;
      if (mod.icon == null || icons.exists(dir)) continue;
      Image.loadFromBytes(mod.icon).onComplete(image -> icons.set(dir, BitmapData.fromImage(image)));
    }
  }

  public static function getIcon(dir:String):Null<BitmapData>
  {
    final icon = icons.get(dir);
    // A copy, since the game frees graphics between screens.
    return icon == null ? null : icon.clone();
  }

  /**
   * Shows or hides the "Guardar mod" and "Quitar mod" buttons. They are HTML buttons,
   * since browsers only open the file picker from a real tap or click.
   */
  public static function showButtons(visible:Bool):Void
  {
    js.Syntax.code('window.fnfMods && window.fnfMods.showButtons({0})', visible);
  }
}
#end
