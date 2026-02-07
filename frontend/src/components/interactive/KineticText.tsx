"use client";

import { motion, useInView } from "framer-motion";
import { useRef } from "react";
import { SPRING_CONFIG } from "@/lib/utils/animations";

interface KineticTextProps {
    text: string;
    className?: string;
    delay?: number;
    stagger?: number;
}

export default function KineticText({
    text,
    className = "",
    delay = 0,
    stagger = 0.05,
}: KineticTextProps) {
    const ref = useRef(null);
    const isInView = useInView(ref, { once: true, margin: "-20%" });

    const characters = Array.from(text);

    return (
        <span ref={ref} className={`inline-block whitespace-pre ${className}`}>
            {characters.map((char, index) => (
                <motion.span
                    key={index}
                    className="inline-block"
                    initial={{ y: "100%", opacity: 0, rotateX: -90 }}
                    animate={isInView ? { y: 0, opacity: 1, rotateX: 0 } : {}}
                    transition={{
                        type: "spring",
                        ...SPRING_CONFIG.gentle,
                        delay: delay + index * stagger,
                    }}
                >
                    {char}
                </motion.span>
            ))}
        </span>
    );
}
