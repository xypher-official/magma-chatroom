import { motion, useReducedMotion } from "framer-motion";
import { Gift, Sparkles, TreePine } from "lucide-react";
import T from "./T";

/** Seasonal decoration only; never changes membership or navigation. */
export default function ChristmasBanner() {
  const reduceMotion = useReducedMotion();
  return (
    <section className="christmas-card mx-3 mt-3 mb-2 shrink-0" data-testid="christmas-banner">
      <div className="christmas-garland" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} className="christmas-bulb" style={{ animationDelay: `${i * 0.23}s` }} />
        ))}
      </div>
      <div className="relative flex items-center gap-3 px-4 pb-4 pt-7">
        <motion.div aria-hidden="true" className="christmas-tree flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl"
          animate={reduceMotion ? undefined : { rotate: [-4, 4, -4] }}
          transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}>
          <TreePine size={32} strokeWidth={1.4} />
          <Sparkles size={12} className="absolute right-0 top-0" />
        </motion.div>
        <div className="min-w-0 flex-1">
          <p className="christmas-eyebrow mb-1 text-[9px] font-semibold uppercase tracking-[0.22em]"><T>Edición Navidad</T></p>
          <h3 className="christmas-title text-sm font-semibold leading-snug"><T>La magia está en compartir.</T></h3>
          <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground"><T>Más cerca, estés donde estés.</T></p>
        </div>
        <Gift size={17} className="christmas-gift shrink-0 self-end" aria-hidden="true" />
      </div>
    </section>
  );
}