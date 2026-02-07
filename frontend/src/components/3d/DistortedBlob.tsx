"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { MeshDistortMaterial, Sphere } from "@react-three/drei";
import * as THREE from "three";

interface DistortedBlobProps {
    position: [number, number, number];
    color: string;
    speed?: number;
    scale?: number;
}

export default function DistortedBlob({ position, color, speed = 1, scale = 1 }: DistortedBlobProps) {
    const mesh = useRef<THREE.Mesh>(null!);

    useFrame((state) => {
        const t = state.clock.getElapsedTime();
        // Gentle floating movement
        if (mesh.current) {
            mesh.current.position.y = position[1] + Math.sin(t * 0.5 * speed) * 0.5;
            mesh.current.rotation.z = t * 0.1 * speed;
        }
    });

    return (
        <Sphere args={[1, 64, 64]} position={position} scale={scale} ref={mesh}>
            <MeshDistortMaterial
                color={color}
                attach="material"
                distort={0.4} // Strength of distortion
                speed={2 * speed} // Speed of distortion
                roughness={0}
                metalness={1}
                bumpScale={0.005} // Use bumpScale instead of bumpMap for plain scaling relevance if no map
                clearcoat={1}
                clearcoatRoughness={0.1}
                radius={1}
            />
        </Sphere>
    );
}
