import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useRef } from "react";
import * as THREE from "three";

function CoreModel({ color }: { color: string }) {
    const mesh = useRef<THREE.Mesh>(null!);

    useFrame((state, delta) => {
        if (mesh.current) {
            mesh.current.rotation.y += delta * 0.5;
            mesh.current.rotation.x = Math.sin(state.clock.elapsedTime) * 0.2;
        }
    });

    return (
        <mesh ref={mesh}>
            <icosahedronGeometry args={[1, 0]} />
            <meshStandardMaterial
                color={color}
                wireframe
                emissive={color}
                emissiveIntensity={2}
                roughness={0}
                metalness={1}
            />
            <pointLight position={[0, 0, 0]} intensity={2} color="white" distance={3} />
        </mesh>
    );
}

function OuterShell() {
    const mesh = useRef<THREE.Mesh>(null!);
    useFrame((state, delta) => {
        if (mesh.current) {
            mesh.current.rotation.y -= delta * 0.2;
            mesh.current.rotation.z += delta * 0.1;
        }
    });

    return (
        <mesh ref={mesh} scale={2}>
            <sphereGeometry args={[1.5, 32, 32]} />
            <meshStandardMaterial
                color="#ffffff"
                transparent
                opacity={0.1}
                wireframe
                side={THREE.DoubleSide}
            />
        </mesh>
    );
}

export default function AvatarCustomizer3D({ primaryColor }: { primaryColor: string }) {
    return (
        <div className="w-full h-[400px] rounded-3xl overflow-hidden bg-black/20 border border-white/5 relative">
            <Canvas shadows dpr={[1, 2]} camera={{ position: [0, 0, 8], fov: 45 }}>
                <ambientLight intensity={0.5} />
                <spotLight position={[10, 10, 10]} angle={0.15} penumbra={1} shadow-mapSize={2048} castShadow />

                <group>
                    <CoreModel color={primaryColor} />
                    <OuterShell />
                </group>

                <OrbitControls
                    enableZoom={false}
                    enablePan={false}
                    minPolarAngle={Math.PI / 4}
                    maxPolarAngle={Math.PI / 1.5}
                />

                <fog attach="fog" args={["#0E0E0E", 5, 20]} />
            </Canvas>

            <div className="absolute bottom-4 left-0 right-0 text-center pointer-events-none">
                <p className="text-xs text-white/30 uppercase tracking-widest">Interactive Preview</p>
            </div>
        </div>
    );
}
