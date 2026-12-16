import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import ReactMarkdown from "react-markdown";

interface Props {
  text: string;
  onDone?: () => void;
}

const TypewriterMarkdown = ({ text, onDone }: Props) => {
  const reduceMotion = useReducedMotion();
  const [length, setLength] = useState(reduceMotion ? text.length : 0);
  const doneRef = useRef(false);

  useEffect(() => {
    doneRef.current = false;
    if (reduceMotion) {
      setLength(text.length);
      onDone?.();
      return;
    }
    setLength(0);
    const step = Math.max(3, Math.ceil(text.length / 180));
    const timer = window.setInterval(() => {
      setLength((current) => {
        const next = Math.min(text.length, current + step);
        if (next >= text.length) {
          window.clearInterval(timer);
          if (!doneRef.current) {
            doneRef.current = true;
            window.setTimeout(() => onDone?.(), 120);
          }
        }
        return next;
      });
    }, 16);
    return () => window.clearInterval(timer);
  }, [text, reduceMotion]);

  const done = length >= text.length;
  return (
    <div className="prose prose-sm prose-invert max-w-none break-words [&>p]:my-1 [&_a]:text-primary [&_code]:text-primary">
      <ReactMarkdown>{text.slice(0, length)}</ReactMarkdown>
      {!done && (
        <motion.span
          aria-hidden="true"
          animate={{ opacity: [1, 0.2, 1] }}
          transition={{ duration: 0.8, repeat: Infinity }}
          className="ml-1 inline-block h-4 w-1.5 rounded-sm bg-primary align-middle"
        />
      )}
    </div>
  );
};

export default TypewriterMarkdown;
