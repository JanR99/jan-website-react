import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

const PETALS = 80;
const DURATION = 5;

/** The outline of a cherry blossom petal: round with a small notch at the tip. */
function petalShape(): THREE.Shape {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(-0.5, 0.35, -0.4, 0.9, -0.08, 1);
    shape.lineTo(0, 0.9);
    shape.lineTo(0.08, 1);
    shape.bezierCurveTo(0.4, 0.9, 0.5, 0.35, 0, 0);
    return shape;
}

/**
 * Cherry blossom petals falling once over the whole screen, for a round with every answer right. Gone after a
 * few seconds; nothing with reduced motion or without WebGL. Loaded on demand, so three.js only comes then.
 */
export default function Sakura() {
    const containerRef = useRef<HTMLDivElement>(null);
    const [done, setDone] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    useEffect(() => {
        if (done) return;
        const container = containerRef.current;
        if (!container) return;
        let renderer: THREE.WebGLRenderer;
        try {
            renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        } catch {
            return;
        }
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(window.innerWidth, window.innerHeight);
        container.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 50);
        camera.position.z = 10;
        // the visible area at the depth of the petals
        const height = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        const width = height * camera.aspect;

        const geometry = new THREE.ShapeGeometry(petalShape(), 8);
        const colors = [0xf4a7c0, 0xee93b1, 0xf7b9cd, 0xe57fa3].map(
            (color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true }),
        );
        const petals = Array.from({ length: PETALS }, (_, i) => {
            const petal = new THREE.Mesh(geometry, colors[i % colors.length]);
            petal.scale.setScalar(0.22 + Math.random() * 0.14);
            petal.userData = {
                x: (Math.random() - 0.5) * width,
                delay: Math.random() * 1.5,
                fall: height / (2.2 + Math.random() * 1.6),
                sway: 0.3 + Math.random() * 0.6,
                spin: new THREE.Vector3(Math.random(), Math.random(), Math.random()).multiplyScalar(4),
                phase: Math.random() * Math.PI * 2,
            };
            petal.position.set(petal.userData.x, height, (Math.random() - 0.5) * 4);
            scene.add(petal);
            return petal;
        });

        const start = performance.now();
        renderer.setAnimationLoop(() => {
            const t = (performance.now() - start) / 1000;
            if (t >= DURATION) {
                renderer.setAnimationLoop(null);
                setDone(true);
                return;
            }
            for (const petal of petals) {
                const { x, delay, fall, sway, spin, phase } = petal.userData;
                const age = Math.max(0, t - delay);
                petal.position.x = x + Math.sin(age * 1.5 + phase) * sway;
                petal.position.y = height / 2 + 0.5 - age * fall;
                petal.rotation.set(age * spin.x, age * spin.y, age * spin.z);
                // fading out towards the end
                (petal.material as THREE.MeshBasicMaterial).opacity = Math.min(1, DURATION - t);
            }
            renderer.render(scene, camera);
        });

        return () => {
            renderer.setAnimationLoop(null);
            geometry.dispose();
            colors.forEach((material) => material.dispose());
            renderer.dispose();
            renderer.domElement.remove();
        };
    }, [done]);

    return done ? null : <div ref={containerRef} className="sakura" aria-hidden="true" />;
}
