import { Fragment } from "react";

/**
 * A heading whose characters rise into place once, word by word, on load.
 * Screen readers get the plain text from aria-label; the per-character spans are hidden from them.
 * The animation is CSS gated on html.motion, so without JS or with reduced motion the text simply shows.
 */
export default function CharReveal({ as: Tag = "h1", text, className = "", delay = 0, step = 24, lines, ...rest }) {
  const parts = lines ?? [text];
  let i = 0;
  return (
    <Tag {...rest} className={("cr " + className).trim()} aria-label={parts.join(" ")} style={{ "--cr-delay": `${delay}ms`, "--cr-step": `${step}ms` }}>
      {parts.map((line, li) => (
        <span className="cr__line" key={li} aria-hidden="true">
          {line.split(" ").map((word, wi, words) => (
            <Fragment key={wi}>
              <span className="cr__w">
                {[...word].map((ch, ci) => (
                  <span className="cr__c" key={ci} style={{ "--i": i++ }}>
                    {ch}
                  </span>
                ))}
              </span>
              {wi < words.length - 1 ? " " : null}
            </Fragment>
          ))}
        </span>
      ))}
    </Tag>
  );
}
