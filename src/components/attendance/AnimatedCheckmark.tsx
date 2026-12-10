"use client";

import { motion } from "framer-motion";

export function AnimatedCheckmark({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-2">
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 18 }}
        className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-500 ring-4 ring-emerald-500/20"
      >
        <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth={2.5}>
          <motion.path
            d="M5 13l4 4L19 7"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
          />
        </svg>
      </motion.div>
      {label && <p className="text-sm font-semibold text-emerald-500">{label}</p>}
    </div>
  );
}
