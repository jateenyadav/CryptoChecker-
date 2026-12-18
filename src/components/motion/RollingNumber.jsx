import { useEffect, useRef, useState } from "react";
import { canAnimate } from "./motion.js";

/**
 * An odometer: every digit is a column of 0-9 that rolls to its value. Digits are keyed from the right,
 * so when a price moves only the changed columns roll. On the first show the digits roll up from zero.
 * When the value changes it flashes up or down (class + arrow, never colour alone); a change of
 * `resetKey` (the currency) rolls without a flash. Screen readers and copy-paste get the plain text.
 */
export default function RollingNumber({ value, format = String, resetKey, className = "", showArrow = false, delay = 0 }) {
  const text = value == null || Number.isNaN(value) ? "—" : format(value);
  const [armed, setArmed] = useState(() => !canAnimate());
  const [flash, setFlash] = useState(null);
  const prev = useRef({ value, resetKey });
  const timer = useRef(0);

  // First paint of a real value shows zeros, two frames later the digits roll up to it. Waiting for the
  // value (not just the mount) means a price that arrives after the page loads rolls in, not jumps.
  const hasValue = text !== "—";
  useEffect(() => {
    if (armed || !hasValue) return;
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => setArmed(true));
    });
    return () => cancelAnimationFrame(id);
  }, [armed, hasValue]);

  useEffect(() => {
    const p = prev.current;
    prev.current = { value, resetKey };
    if (p.resetKey !== resetKey || p.value == null || value == null || p.value === value) return;
    setFlash(value > p.value ? "up" : "down");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFlash(null), 1600);
  }, [value, resetKey]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const chars = [...text];
  const n = chars.length;
  return (
    <span className={["rn", flash && `rn--${flash}`, className].filter(Boolean).join(" ")} style={{ "--rn-delay": `${delay}ms` }}>
      <span className="sr-only">{text}</span>
      <span className="rn__digits" aria-hidden="true">
        {chars.map((ch, i) => {
          const fromRight = n - i;
          if (ch >= "0" && ch <= "9") {
            return (
              <span className="rn__d" key={`d${fromRight}`}>
                <span className="rn__strip" style={{ "--n": armed ? Number(ch) : 0, "--k": fromRight }} />
                <span className="rn__ghost">{ch}</span>
              </span>
            );
          }
          return (
            <span className="rn__s" key={`s${fromRight}${ch}`}>
              {ch}
            </span>
          );
        })}
      </span>
      {showArrow && flash && (
        <span className="rn__arrow" aria-hidden="true">
          {flash === "up" ? "▲" : "▼"}
        </span>
      )}
    </span>
  );
}
