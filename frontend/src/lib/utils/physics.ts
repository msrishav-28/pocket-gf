export const calculateMagneticPull = (
    mouseX: number,
    mouseY: number,
    elementX: number,
    elementY: number,
    elementWidth: number,
    elementHeight: number,
    strength: number = 150
) => {
    // Calculate center of element
    const centerX = elementX + elementWidth / 2;
    const centerY = elementY + elementHeight / 2;

    const dx = mouseX - centerX;
    const dy = mouseY - centerY;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance < strength) {
        const force = 1 - distance / strength;
        return {
            x: dx * force * 0.3,
            y: dy * force * 0.3,
        };
    }

    return { x: 0, y: 0 };
};

export const calculateTilt = (
    mouseX: number,
    mouseY: number,
    elementRect: DOMRect,
    maxRotation: number = 15
) => {
    const xPercent = (mouseX - elementRect.left) / elementRect.width;
    const yPercent = (mouseY - elementRect.top) / elementRect.height;

    // Clamp values between 0 and 1
    const x = Math.min(Math.max(xPercent, 0), 1);
    const y = Math.min(Math.max(yPercent, 0), 1);

    const rotateY = (x - 0.5) * maxRotation; // Rotate around Y axis based on X position
    const rotateX = -(y - 0.5) * maxRotation; // Rotate around X axis based on Y position

    return {
        rotateX,
        rotateY,
        translateZ: 50,
    };
};
