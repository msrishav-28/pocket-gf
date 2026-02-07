"use client";

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

interface StarFieldProps {
    count?: number;
}

export default function StarField({ count = 8000 }: StarFieldProps) {
    const mesh = useRef<THREE.Points>(null!);

    const particles = useMemo(() => {
        const temp = new Float32Array(count * 3);
        const sizes = new Float32Array(count);
        const timeOffsets = new Float32Array(count);

        for (let i = 0; i < count; i++) {
            const i3 = i * 3;
            // Deterministic PRNG
            const seed = i * 1337.123;
            const rnd1 = (Math.sin(seed) * 10000) % 1;
            const rnd2 = (Math.cos(seed) * 10000) % 1;
            const rnd3 = (Math.sin(seed * 0.1) * 10000) % 1;
            const rnd4 = (Math.cos(seed * 0.2) * 10000) % 1;

            // Gaussian distribution approx
            const r = 20 + Math.abs(rnd1) * 80;
            const theta = 2 * Math.PI * rnd2;
            const phi = Math.acos(2 * rnd3 - 1);

            temp[i3] = r * Math.sin(phi) * Math.cos(theta);
            temp[i3 + 1] = r * Math.sin(phi) * Math.sin(theta);
            temp[i3 + 2] = r * Math.cos(phi);

            sizes[i] = Math.abs(rnd4) * 1.5;
            timeOffsets[i] = Math.abs(rnd1) * 100;
        }
        return { positions: temp, sizes, timeOffsets };
    }, [count]);

    useFrame((state) => {
        const time = state.clock.getElapsedTime();

        if (mesh.current) {
            mesh.current.rotation.y = time * 0.02;
            mesh.current.rotation.x = time * 0.005;
        }
    });

    return (
        <points ref={mesh}>
            <bufferGeometry>
                <bufferAttribute
                    attach="attributes-position"
                    args={[particles.positions, 3]}
                />
                <bufferAttribute
                    attach="attributes-size"
                    args={[particles.sizes, 1]}
                />
            </bufferGeometry>
            <pointsMaterial
                size={0.1}
                sizeAttenuation={true}
                color="#ffffff"
                transparent
                opacity={0.8}
                depthWrite={false}
            />
        </points>
    );
}
