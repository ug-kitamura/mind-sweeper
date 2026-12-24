/** ノードの文字の中の、裸のアドレス（http、https、mailto）を、表示のときだけリンクにする。 */

/** そのまま残す所: 行内のコード、<…>、[[…]]、[文字](先)。 */
const SKIP = /(`+)[^`]*?\1|<[^<>\n]*>|!?\[\[[^\]\n]*\]\]|!?\[[^\]\n]*\]\([^)\n]*\)/g;
/** アドレス。空白・< > " \ ` | 以外の ASCII の文字が続く所まで（日本語の文字の手前で終わる）。 */
const ADDRESS = /(^|[^A-Za-z0-9])((https?:\/\/|mailto:)[!#-;=?-[\]-_a-{}~]+)/gi;
/** 末尾にあっても、アドレスに含めない文字。 */
const TAIL = ".,;:!?'*_~=";

/** アドレスの末尾から、句読点と、対になっていない閉じ括弧を除いた長さ。 */
function trimmed(url: string): number {
  let end = url.length;
  const count = (ch: string) => url.slice(0, end).split(ch).length - 1;
  for (;;) {
    const last = url[end - 1];
    if (TAIL.includes(last)) end--;
    else if (last === ")" && count(")") > count("(")) end--;
    else if (last === "]" && count("]") > count("[")) end--;
    else return end;
  }
}

function wrap(text: string): string {
  // 直前が英数字のアドレスは、ほかの語の一部なので、そのままにする。
  // 後読み（(?<!…)）は、iOS 16.4 より前で動かないので、直前の 1 文字を一緒に取って戻す
  return text.replace(ADDRESS, (_match: string, before: string, url: string, scheme: string) => {
    const end = trimmed(url);
    return before + (end > scheme.length ? "<" + url.slice(0, end) + ">" + url.slice(end) : url);
  });
}

/**
 * 1 行の文字の中の、裸の http://… https://… mailto:… を、Markdown の自動リンク（<…>）にする。
 * 描くときにだけ使う。ファイルの文字は変えない。
 */
export function autolink(text: string): string {
  if (!/https?:\/\/|mailto:/i.test(text)) return text;
  let out = "";
  let at = 0;
  for (const m of text.matchAll(SKIP)) {
    out += wrap(text.slice(at, m.index)) + m[0];
    at = m.index + m[0].length;
  }
  return out + wrap(text.slice(at));
}

/**
 * 複数行の文字（表・引用）の、コードの囲み（``` や ~~~）の外の行に、fn をかける。
 * 引用の中の囲み（> ```）も見分ける。
 */
export function mapProseLines(text: string, fn: (line: string) => string): string {
  let fence: string | null = null;
  return text
    .split("\n")
    .map((line) => {
      const mark = /^(?:\s*>)*\s*(```+|~~~+)/.exec(line)?.[1];
      if (mark) {
        if (!fence) fence = mark[0];
        else if (mark[0] === fence) fence = null;
        return line;
      }
      return fence ? line : fn(line);
    })
    .join("\n");
}
