// Control and direction characters can make a command look like another one (S25).
const HIDDEN = new RegExp(
  "[\\u0000-\\u0008\\u000B-\\u001F\\u007F-\\u009F\\u00AD\\u061C\\u180E" +
    "\\u200B-\\u200F\\u2028-\\u202E\\u2060-\\u2069\\uFEFF]",
  "g",
);

/** Every hidden character written out, e.g. `\u{202E}`. */
export const visible = (text: string) =>
  text.replaceAll("\r\n", "\n").replace(HIDDEN, (character) => {
    const code = character.charCodeAt(0).toString(16).toUpperCase();
    return `\\u{${code.padStart(4, "0")}}`;
  });
