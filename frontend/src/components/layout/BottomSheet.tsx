"use client";

import { motion, AnimatePresence, PanInfo, useDragControls } from "framer-motion";
import GlassmorphicContainer from "./GlassmorphicContainer";

interface BottomSheetProps {
    isOpen: boolean;
    onClose: () => void;
    children: React.ReactNode;
}

export default function BottomSheet({ isOpen, onClose, children }: BottomSheetProps) {
    const controls = useDragControls();

    const onDragEnd = (event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
        if (info.offset.y > 100) {
            onClose();
        }
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm"
                    />
                    <motion.div
                        initial={{ y: "100%" }}
                        animate={{ y: 0 }}
                        exit={{ y: "100%" }}
                        transition={{ type: "spring", damping: 30, stiffness: 300 }}
                        drag="y"
                        dragControls={controls}
                        dragConstraints={{ top: 0 }}
                        dragElastic={0.2}
                        onDragEnd={onDragEnd}
                        className="fixed bottom-0 left-0 right-0 z-[70] p-4 pt-0"
                    >
                        <GlassmorphicContainer
                            className="w-full max-h-[85vh] overflow-hidden rounded-t-[2rem] rounded-b-none"
                            blur="2xl"
                        >
                            {/* Drag Handle */}
                            <div
                                className="flex justify-center pt-4 pb-2 cursor-grab active:cursor-grabbing"
                                onPointerDown={(e) => controls.start(e)}
                            >
                                <div className="h-1.5 w-12 rounded-full bg-white/20" />
                            </div>

                            <div className="px-6 pb-8 overflow-y-auto max-h-[calc(85vh-2rem)]">
                                {children}
                            </div>
                        </GlassmorphicContainer>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
}
