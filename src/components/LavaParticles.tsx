import { useEffect, useState } from "react";

import { isChristmasSeason } from "../../supabase/functions/_shared/christmas";

interface Particle {
  id: number;
  left: number;
  size: number;
  duration: number;
  delay: number;
  hue: number;
}

const LavaParticles = () => {
  const [particles, setParticles] = useState<Particle[]>([]);

  useEffect(() => {
    const generated: Particle[] = Array.from({ length: isChristmasSeason() ? 36 : 20 }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      size: Math.random() * 6 + 2,
      duration: Math.random() * 12 + 12,
      delay: -Math.random() * 24,
      hue: Math.random() * 30 + 10,
    }));
    setParticles(generated);
  }, []);

  const winter = isChristmasSeason();
  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
      {winter && <div className="winter-ambient absolute inset-0" />}
      {particles.map((p) => (
        <div
          key={p.id}
          className={`absolute rounded-full ${winter ? "winter-snow" : "animate-float-up"}`}
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size,
            background: winter ? undefined : `radial-gradient(circle, hsl(${p.hue} 100% 60%), hsl(${p.hue} 100% 40%))`,
            boxShadow: winter ? undefined : `0 0 ${p.size * 2}px hsl(${p.hue} 100% 50% / 0.6)`,
            animationDuration: `${p.duration}s`,
            animationDelay: `${p.delay}s`,
            opacity: winter ? 0.35 : undefined,
            filter: winter && p.size > 6 ? "blur(1px)" : undefined,
          }}
        />
      ))}
      {/* Radial glow at bottom */}
      <div className={`absolute bottom-0 left-0 right-0 h-[40vh] bg-gradient-to-t ${winter ? "from-accent/5" : "from-primary/5"} to-transparent`} />
    </div>
  );
};

export default LavaParticles;
