package funkin.modding;

#if html5
/**
 * What mod scripts get when they import `haxe.Json` on web, where the real class
 * is inlined away by the compiler and so cannot be found at runtime.
 */
@:keep
class WebJson
{
  public static function parse(text:String):Dynamic
  {
    return haxe.Json.parse(text);
  }

  public static function stringify(value:Dynamic, ?replacer:(key:Dynamic, value:Dynamic) -> Dynamic, ?space:String):String
  {
    return haxe.Json.stringify(value, replacer, space);
  }
}
#end
