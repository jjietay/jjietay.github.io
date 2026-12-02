// Text from content files can mark key phrases as [[like this]]. They render as a thin black underline band
// (the new site's emphasis; the old site drew tape behind them).
import { Fragment } from "react";

// A hyphenated word ("end-to-end", "SE-ResNet") stays whole on one line: the font has no non-breaking hyphen
// (U+2011), so the word goes in a nowrap span instead.
const HYPH = /([A-Za-z0-9][\w.]*(?:-[\w.]*[A-Za-z0-9])+)/g;
const whole = (s: string) =>
  s.split(HYPH).map((w, i) => (i % 2 ? <span key={i} className="nw">{w}</span> : <Fragment key={i}>{w}</Fragment>));

export default function Rich({ text }: { text: string }) {
  const parts = text.split(/(\[\[[^\]]+\]\])/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("[[") ? <mark key={i} className="em">{whole(p.slice(2, -2))}</mark> : <Fragment key={i}>{whole(p)}</Fragment>,
      )}
    </>
  );
}

/** Plain text without the [[ ]] marks (for meta tags and labels). */
export const plain = (text: string) => text.replace(/\[\[([^\]]+)\]\]/g, "$1");
