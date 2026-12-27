package funkin.util.macro;

#if macro
import haxe.macro.Context;
import haxe.macro.Expr;

/**
 * Fixes `polymod.util.Util.uSubstring` on web. JavaScript's `substring(start, null)` means
 * "from 0 to start", so Polymod stripped `assets/images/x.png` down to `assets/`
 * and mods could never replace a game file in the browser.
 */
class PolymodWebFix
{
  public static function build():Array<Field>
  {
    final fields:Array<Field> = Context.getBuildFields();
    for (field in fields)
    {
      if (field.name != 'uSubstring') continue;
      switch (field.kind)
      {
        case FFun(func):
          func.expr = macro return endIndex == null ? str.substring(startIndex) : str.substring(startIndex, endIndex);
        default:
      }
    }
    return fields;
  }
}
#end
