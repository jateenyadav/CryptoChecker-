import { useState } from "react";

// Monogram colours: the brand's cobalt, teal, amber, coral and two inks. No violet.
const TONES = ["#1a4be0", "#067a4f", "#a86a00", "#c8312b", "#0f1012", "#3d5a80"];

function toneFor(key = "") {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

/**
 * A coin's logo, or a lettered disc when there is no logo (or it fails to load).
 * Decorative: the coin's name always sits next to it, so it has an empty alt.
 */
export default function CoinMark({ src, symbol = "", id = "", size = 28, className = "" }) {
  const [broken, setBroken] = useState(false);
  const generic = !src || src.endsWith("/coin.svg");
  if (generic || broken) {
    const letters = symbol.toUpperCase().slice(0, symbol.length > 3 ? 1 : 3);
    return (
      <span
        className={("coin-mark coin-mark--mono " + className).trim()}
        style={{ width: size, height: size, "--tone": toneFor(id || symbol), fontSize: Math.max(8, size * (letters.length > 2 ? 0.3 : letters.length > 1 ? 0.36 : 0.46)) }}
        aria-hidden="true"
      >
        {letters}
      </span>
    );
  }
  return (
    <img
      className={("coin-mark " + className).trim()}
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
    />
  );
}
