"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useEffect } from "react";
import GlassmorphicContainer from "./GlassmorphicContainer";

interface SideDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    children: React.ReactNode;
    position?: "left" | "right";
}

export default function SideDrawer({
    isOpen,
    onClose,
    children,
    position = "right",
}: SideDrawerProps) {

    // Lock body scroll when open
    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = "hidden";
        } else {
            document.body.style.overflow = "unset";
        }
        return () => {
            document.body.style.overflow = "unset";
        };
    }, [isOpen]);

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm"
                    />

                    {/* Drawer */}
                    <motion.div
                        initial={{ x: position === "right" ? "100%" : "-100%" }}
                        animate={{ x: 0 }}
                        exit={{ x: position === "right" ? "100%" : "-100%" }}
                        transition={{ type: "spring", damping: 30, stiffness: 300 }}
                        className={`fixed top-0 bottom-0 z-[70] w-full max-w-md p-4 ${position === "right" ? "right-0" : "left-0"
                            }`}
                    >
                        <GlassmorphicContainer
                            className="h-full w-full"
                            blur="2xl"
                            opacity={20}
                        >
                            <div className="flex h-full flex-col">
                                <div className="flex items-center justify-end p-4">
                                    <button
                                        onClick={onClose}
                                        className="p-2 text-white/50 hover:text-white transition-colors"
                                    >
                                        Close
                                    </button>
                                </div>
                                <div className="flex-1 overflow-y-auto px-6 pb-6">
                                    {children}
                                </div>
                            </div>
                        </GlassmorphicContainer>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
}
