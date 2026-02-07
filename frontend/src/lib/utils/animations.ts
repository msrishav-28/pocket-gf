export const SPRING_CONFIG = {
    gentle: { stiffness: 100, damping: 20 },
    snappy: { stiffness: 200, damping: 30 },
    magnetic: { stiffness: 150, damping: 15 },
    heavy: { stiffness: 80, damping: 40 },
};

export const ANIMATION_DURATION = {
    instant: 0.1,
    fast: 0.2,
    normal: 0.4,
    slow: 0.8,
    cinematic: 2.0,
};

export const EASING = {
    easeOut: [0.16, 1, 0.3, 1],
    easeIn: [0.7, 0, 0.84, 0],
    easeInOut: [0.87, 0, 0.13, 1],
};

export const PAGE_VARIANTS = {
    initial: {
        opacity: 0,
        scale: 0.98,
        filter: 'blur(10px)',
    },
    animate: {
        opacity: 1,
        scale: 1,
        filter: 'blur(0px)',
        transition: {
            duration: 0.8,
            ease: EASING.easeOut,
        },
    },
    exit: {
        opacity: 0,
        scale: 1.02,
        filter: 'blur(10px)',
        transition: {
            duration: 0.4,
        },
    },
};
