"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useRef, useEffect } from "react";
import StarField from "./StarField";
import DistortedBlob from "./DistortedBlob";

function CameraController({ mouse }: { mouse: React.MutableRefObject<[number, number]> }) {
    useFrame((state) => {
        // Parallax logic: target x/y based on mouse position
        const targetX = (mouse.current[0] * 1.5);
        const targetY = (mouse.current[1] * 1.5);

        // Smoothly interpolate camera position
        state.camera.position.x += (targetX - state.camera.position.x) * 0.05;
        state.camera.position.y += (targetY - state.camera.position.y) * 0.05;
        state.camera.lookAt(0, 0, 0);
    });
    return null;
}

import * as THREE from "three";

function RotatingOctahedron({ position, color }: { position: [number, number, number], color: string }) {
    const mesh = useRef<THREE.Mesh>(null);
    useFrame((state, delta) => {
        if (mesh.current) {
            mesh.current.rotation.x += delta * 0.2;
            mesh.current.rotation.y += delta * 0.3;
        }
    });

    return (
        <mesh ref={mesh} position={position}>
            <octahedronGeometry args={[0.5, 0]} />
            <meshBasicMaterial color={color} wireframe transparent opacity={0.3} />
        </mesh>
    );
}

export default function Space3DCanvas() {
    const mouse = useRef<[number, number]>([0, 0]);

    useEffect(() => {
        const handleMouseMove = (e: MouseEvent) => {
            // Normalize mouse boundaries from -1 to 1
            mouse.current = [
                (e.clientX / window.innerWidth) * 2 - 1,
                -(e.clientY / window.innerHeight) * 2 + 1,
            ];
        };
        window.addEventListener("mousemove", handleMouseMove);
        return () => window.removeEventListener("mousemove", handleMouseMove);
    }, []);

    return (
        <div className="fixed inset-0 -z-10 bg-[#0E0E0E]">
            <Canvas
                camera={{ position: [0, 0, 6], fov: 60 }}
                gl={{ antialias: true, alpha: false }}
                dpr={[1, 2]} // Handle high-DPI screens
            >
                <Suspense fallback={null}>
                    <fog attach="fog" args={["#0E0E0E", 5, 25]} />
                    <ambientLight intensity={0.5} />

                    <StarField count={6000} />

                    {/* Liquid Chrome Blobs - The "Three Core Aspects" */}
                    <DistortedBlob position={[-3, 2, -5]} color="#DC2626" scale={1.2} speed={0.8} />
                    <DistortedBlob position={[3, -1.5, -6]} color="#8B5CF6" scale={1.5} speed={1.1} />
                    <DistortedBlob position={[0, 4, -8]} color="#10B981" scale={1.0} speed={0.6} />

                    {/* Techno-geometric artifacts */}
                    <RotatingOctahedron position={[-2, -2, -3]} color="#555555" />
                    <RotatingOctahedron position={[2, 3, -4]} color="#555555" />

                    <CameraController mouse={mouse} />
                </Suspense>
            </Canvas>
        </div>
    );
}
