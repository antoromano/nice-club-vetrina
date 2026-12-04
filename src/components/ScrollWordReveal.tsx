import * as React from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from 'motion/react';

const REST_OPACITY = 0.16;
const REVEAL_SPAN = 0.78;
const WORD_WINDOW = 0.22;

function getWordRange(index: number, count: number) {
  const start = count <= 1 ? 0 : (index / (count - 1)) * REVEAL_SPAN;
  return { start, end: Math.min(1, start + WORD_WINDOW) };
}

export function getWordOpacity(
  progress: number,
  { start, end }: { start: number; end: number },
  rest = REST_OPACITY
) {
  if (progress <= start) return rest;
  if (progress >= end) return 1;
  const t = (progress - start) / (end - start);
  return rest + (1 - rest) * t;
}

function RevealWord({
  children,
  progress,
  index,
  count,
  reducedMotion,
}: {
  children: string;
  progress: MotionValue<number>;
  index: number;
  count: number;
  reducedMotion: boolean;
}) {
  const range = React.useMemo(() => getWordRange(index, count), [index, count]);
  const opacity = useTransform(progress, (value) => getWordOpacity(value, range));

  return (
    <motion.span
      aria-hidden="true"
      className="scroll-word-reveal__word"
      style={reducedMotion ? undefined : { opacity }}
    >
      {children}
    </motion.span>
  );
}

export interface ScrollWordRevealProps {
  kicker?: string;
  text: string;
  compact?: boolean;
  ctaLabel?: string;
  ctaHref?: string;
  headingId?: string;
  tone?: 'dark' | 'light';
}

export function ScrollWordReveal({
  kicker = 'Scorri per svelare',
  text,
  compact = false,
  ctaLabel,
  ctaHref,
  headingId = 'scroll-word-reveal-heading',
  tone = 'dark',
}: ScrollWordRevealProps) {
  const targetRef = React.useRef<HTMLElement>(null);
  const reducedMotion = !!useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: targetRef,
    offset: compact ? ['start 0.88', 'center 0.36'] : ['start start', 'end end'],
  });

  const words = React.useMemo(() => text.trim().split(/\s+/), [text]);

  return (
    <section
      ref={targetRef}
      className={`scroll-word-reveal ${compact ? 'is-compact' : ''} is-${tone}`}
      aria-labelledby={headingId}
    >
      <div className="scroll-word-reveal__stage">
        <div className="wrap scroll-word-reveal__layout">
          <div className="scroll-word-reveal__progress" aria-hidden="true">
            <motion.span style={{ scaleY: reducedMotion ? 1 : scrollYProgress }} />
          </div>

          <div className="scroll-word-reveal__content">
            <h2 id={headingId} className="scroll-word-reveal__kicker">
              {kicker}
            </h2>
            <blockquote className="scroll-word-reveal__heading" aria-label={text}>
              {words.map((word, index) => (
                <React.Fragment key={`${headingId}-${word}-${index}`}>
                  <RevealWord
                    progress={scrollYProgress}
                    index={index}
                    count={words.length}
                    reducedMotion={reducedMotion}
                  >
                    {word}
                  </RevealWord>
                  {index < words.length - 1 ? ' ' : null}
                </React.Fragment>
              ))}
            </blockquote>

            {ctaLabel && ctaHref && (
              <div className="scroll-word-reveal__actions">
                <a className="button" href={ctaHref}>
                  {ctaLabel}
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default ScrollWordReveal;
