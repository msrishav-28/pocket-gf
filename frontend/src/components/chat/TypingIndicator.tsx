"use client";

import { motion } from "framer-motion";

export default function TypingIndicator() {
    return (
        <div className="flex items-center gap-1 p-4 rounded-2xl bg-white/5 backdrop-blur-md w-fit border border-white/5">
            {[0, 1, 2].map((dot) => (
                <motion.div
                    key={dot}
                    className="w-2 h-2 rounded-full bg-white/50"
                    animate={{
                        y: ["0%", "-50%", "0%"],
                        opacity: [0.4, 1, 0.4],
                    }}
                    transition={{
                        duration: 0.8,
                        repeat: Infinity,
                        ease: "easeInOut",
                        delay: dot * 0.2,
                    }}
                />
            ))}
        </div>
    );
}
