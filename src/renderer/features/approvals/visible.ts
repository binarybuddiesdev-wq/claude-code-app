// Invisible, control, direction and look-alike space characters can make a command look
// like another one (S25). By Unicode category, so none is missed; tab, newline and the
// ordinary space are shown as they are.
const HIDDEN =
  /(?![\t\n ])[\p{Cc}\p{Cf}\p{Zs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/gu;

/** Every hidden character written out, e.g. `\u{202E}`. */
export const visible = (text: string) =>
  text.replaceAll("\r\n", "\n").replace(HIDDEN, (character) => {
    const code = (character.codePointAt(0) ?? 0).toString(16).toUpperCase();
    return `\\u{${code.padStart(4, "0")}}`;
  });
