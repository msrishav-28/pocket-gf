"use client";

import { useRef, useMemo } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Text } from "@react-three/drei";
import * as THREE from "three";
import TopBar from "@/components/layout/TopBar";
import KineticText from "@/components/interactive/KineticText";

// Mock memories data
const MEMORIES = Array.from({ length: 50 }).map((_, i) => ({
    id: i,
    date: "2026-10-12",
    snippet: "The time we discussed paradoxes...",
    position: [
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10,
    ] as [number, number, number],
    color: Math.random() > 0.5 ? "#DC2626" : "#8B5CF6",
}));

function MemoryNode({ position, color, snippet }: { position: [number, number, number], color: string, snippet: string }) {
    const mesh = useRef<THREE.Mesh>(null!);
    const [hovered, setHovered] = useState(false);

    useFrame(() => {
        if (mesh.current) {
            mesh.current.scale.setScalar(hovered ? 1.5 : 1);
            mesh.current.rotation.x += 0.01;
            mesh.current.rotation.y += 0.01;
        }
    });

    return (
        <group position={position}>
            <mesh
                ref={mesh}
                onPointerOver={() => setHovered(true)}
                onPointerOut={() => setHovered(false)}
            >
                <octahedronGeometry args={[0.2, 0]} />
                <meshStandardMaterial color={color} wireframe emissive={color} emissiveIntensity={2} />
            </mesh>
            {hovered && (
                <Text
                    position={[0, 0.4, 0]}
                    fontSize={0.2}
                    color="white"
                    anchorX="center"
                    anchorY="middle"
                >
                    {snippet}
                </Text>
            )}
        </group>
    );
}

function Connections({ memories }: { memories: typeof MEMORIES }) {
    const lines = useMemo(() => {
        const points: THREE.Vector3[] = [];
        // Simple MST-ish connections for visual flair
        for (let i = 0; i < memories.length - 1; i++) {
            // Deterministic "randomness"
            if ((i * 1337) % 100 > 70) {
                points.push(new THREE.Vector3(...memories[i].position));
                points.push(new THREE.Vector3(...memories[i + 1].position));
            }
        }
        return points;
    }, [memories]);

    return (
        <lineSegments>
            <bufferGeometry>
                <bufferAttribute
                    attach="attributes-position"
                    args={[new Float32Array(lines.flatMap(v => [v.x, v.y, v.z])), 3]}
                />
            </bufferGeometry>
            <lineBasicMaterial color="#ffffff" opacity={0.1} transparent />
        </lineSegments>
    );
}

import { useState } from "react";

export default function GalleryPage() {
    return (
        <main className="relative min-h-screen w-full bg-[#0E0E0E] overflow-hidden">
            <TopBar
                leftContent={<h1 className="text-xl font-bold tracking-widest uppercase">Memory Constellation</h1>}
            />

            <div className="absolute inset-0 z-0">
                <Canvas camera={{ position: [0, 0, 15], fov: 50 }}>
                    <ambientLight intensity={0.5} />
                    <pointLight position={[10, 10, 10]} intensity={1} />
                    <OrbitControls
                        enableZoom={true}
                        enablePan={true}
                        autoRotate
                        autoRotateSpeed={0.5}
                        maxDistance={30}
                        minDistance={5}
                    />

                    <group>
                        {MEMORIES.map((mem) => (
                            <MemoryNode key={mem.id} {...mem} />
                        ))}
                        <Connections memories={MEMORIES} />
                    </group>

                    <fog attach="fog" args={["#0E0E0E", 10, 40]} />
                </Canvas>
            </div>

            <div className="absolute bottom-8 left-8 z-10 max-w-sm pointer-events-none">
                <h2 className="text-4xl font-display font-bold mb-2">
                    <KineticText text="The Archives" />
                </h2>
                <p className="text-white/60">
                    Navigate the constellation of shared moments. Each star is a memory, connected by the threads of conversation.
                </p>
            </div>
        </main>
    );
}
