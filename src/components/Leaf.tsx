import type { CSSProperties, ReactNode, Ref } from "react";
import "./Leaf.css";

interface LeafProps {
  /** Names the scroll region for assistive technology, e.g. "Bhagavad Gītā 1.1, scanned". */
  label: string;
  children: ReactNode;
  caption?: ReactNode;
  /** Verse size in px (HANDOFF §5.3: 24–36 by syllable count). See verseSizeFor() in verse.ts. */
  verseSize?: number;
  /** The leaf element itself, for measuring syllable positions during a signature moment. */
  leafRef?: Ref<HTMLDivElement>;
  /** Decoration drawn over the leaf (stylus, lampblack wash). Must be aria-hidden. */
  overlay?: ReactNode;
  /** Current signature-moment phase, exposed as data-moment for styling. */
  moment?: string;
}

/**
 * The palm leaf (HANDOFF §5.4): the one bold object on every screen. Wider content scrolls inside its frame,
 * so a long metre never shrinks below a readable size on a phone.
 */
export function Leaf({
  label,
  children,
  caption,
  verseSize = 30,
  leafRef,
  overlay,
  moment,
}: LeafProps) {
  const style = { "--verse-size": `${verseSize}px` } as CSSProperties;
  return (
    <figure className="leaf-figure">
      <section className="leaf-frame" aria-label={label}>
        <div className="leaf" style={style} ref={leafRef} data-moment={moment}>
          <span className="leaf__hole leaf__hole--start" aria-hidden="true" />
          <div className="leaf__body">{children}</div>
          <span className="leaf__hole leaf__hole--end" aria-hidden="true" />
          {overlay}
        </div>
      </section>
      {caption ? (
        <figcaption className="leaf-caption">{caption}</figcaption>
      ) : null}
    </figure>
  );
}
