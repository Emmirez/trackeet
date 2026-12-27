import { useEffect, useRef, useState } from "react";
import { motion, useInView, animate } from "framer-motion";
import { Section, fade } from "./animations.jsx";
import { STATS } from "./landingData.js";

// Counts up to values like "12K+", "2.4B+", "98%", "36" when scrolled into view
function CountUp({ value }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const match = String(value).match(/^([^\d]*)([\d.,]+)(.*)$/);
  const [shown, setShown] = useState(match ? `${match[1]}0${match[3]}` : value);

  useEffect(() => {
    if (!match || !inView) return;
    const target = parseFloat(match[2].replace(/,/g, ""));
    const decimals = (match[2].split(".")[1] || "").length;
    const controls = animate(0, target, {
      duration: 1.6,
      ease: "easeOut",
      onUpdate: (v) => setShown(`${match[1]}${v.toFixed(decimals)}${match[3]}`),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, value]);

  return (
    <span ref={ref} className="tabular-nums">
      {shown}
    </span>
  );
}

export default function StatsBar() {
  return (
    <div className="py-8 bg-white dark:bg-dark">
      <Section className="relative overflow-hidden rounded-3xl max-w-6xl mx-4 sm:mx-8 lg:mx-auto bg-gradient-to-br from-primary via-[#7c4dff] to-[#a855f7] shadow-[0_20px_60px_-20px_rgba(108,71,255,0.6)]">
        {/* Soft glow shapes */}
        <div className="pointer-events-none absolute -top-16 -left-16 w-56 h-56 rounded-full bg-white/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -right-10 w-64 h-64 rounded-full bg-pink-300/25 blur-3xl" />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.08]"
          style={{
            backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
            backgroundSize: "22px 22px",
          }}
        />

        <div className="relative px-4 sm:px-8 py-8 sm:py-12">
          <motion.p
            variants={fade}
            className="text-center text-white/80 text-xs sm:text-sm font-semibold tracking-wide uppercase mb-6 sm:mb-8"
          >
            Trusted by Nigerian businesses 🇳🇬
          </motion.p>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            {STATS.map(({ value, label, icon: Icon }, i) => (
              <motion.div
                key={i}
                variants={fade}
                whileHover={{ y: -4 }}
                className="rounded-2xl bg-white/10 ring-1 ring-white/20 backdrop-blur-sm px-3 py-5 sm:py-6 text-center text-white transition-colors hover:bg-white/15"
              >
                <div className="w-10 h-10 sm:w-11 sm:h-11 mx-auto mb-3 rounded-xl bg-white/20 flex items-center justify-center">
                  <Icon size={20} className="text-white" />
                </div>
                <p className="text-3xl sm:text-4xl font-black leading-none mb-1.5">
                  <CountUp value={value} />
                </p>
                <p className="text-xs sm:text-sm text-white/80 font-medium">{label}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </Section>
    </div>
  );
}