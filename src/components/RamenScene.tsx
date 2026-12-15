import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * A bowl of ramen bobbing in the air: it turns towards the mouse and spins when clicked. Empty, with only the
 * chopsticks left, when there is nothing to eat.
 */
export default function RamenScene({ empty = false }: { empty?: boolean }) {
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;
        let renderer: THREE.WebGLRenderer;
        try {
            renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        } catch {
            // without WebGL the page simply has no bowl
            return;
        }
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        container.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
        camera.position.set(0, 2.2, 4.1);
        camera.lookAt(0, 0.65, 0);
        scene.add(new THREE.HemisphereLight(0xfff4e6, 0x5a4636, 2));
        const sun = new THREE.DirectionalLight(0xffffff, 1.6);
        sun.position.set(2, 4, 3);
        scene.add(sun);

        const style = getComputedStyle(document.documentElement);
        const accent = style.getPropertyValue("--color-accent").trim();
        const material = (color: THREE.ColorRepresentation, options: THREE.MeshStandardMaterialParameters = {}) =>
            new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...options });
        const bowl = new THREE.Group();
        const filling = new THREE.Group();
        filling.visible = !empty;
        bowl.add(filling);

        // the bowl, turned from its profile: a foot, the wall and a rounded rim
        const wall = new THREE.SplineCurve([[0.6, 0.08], [0.75, 0.13], [1.05, 0.45], [1.19, 0.82], [1.24, 0.95], [1.19, 0.98], [1.12, 0.9]]
            .map(([x, y]) => new THREE.Vector2(x, y)));
        const profile = [new THREE.Vector2(0, 0), new THREE.Vector2(0.55, 0), ...wall.getPoints(40)];
        bowl.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 96), material(accent, { side: THREE.DoubleSide, roughness: 0.35 })));

        const broth = new THREE.Mesh(new THREE.CircleGeometry(1.1, 96), material(0xd99a4e, { roughness: 0.2 }));
        broth.rotation.x = -Math.PI / 2;
        broth.position.y = 0.78;
        filling.add(broth);

        // noodles: a few wavy strands on the broth
        const noodle = material(0xf6e3a8);
        for (let i = 0; i < 8; i++) {
            const points = Array.from({ length: 16 }, (_, k) => {
                const x = -0.7 + (k / 15) * 1.2;
                return new THREE.Vector3(x, 0.8 + Math.sin(k * 1.3 + i) * 0.02, -0.38 + i * 0.08 + Math.sin(k * 0.9 + i * 0.7) * 0.04);
            });
            filling.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 64, 0.03, 8), noodle));
        }

        // half an egg, cut face up
        const egg = new THREE.Group();
        const white = new THREE.Mesh(new THREE.SphereGeometry(0.26, 32, 16), material(0xfffaf0, { roughness: 0.4 }));
        white.scale.set(1, 0.35, 1.3);
        const yolk = new THREE.Mesh(new THREE.SphereGeometry(0.13, 32, 16), material(0xf2a516, { roughness: 0.3 }));
        yolk.scale.set(1, 0.25, 1.1);
        yolk.position.y = 0.075;
        egg.add(white, yolk);
        egg.position.set(0.45, 0.8, 0.25);
        egg.rotation.y = 0.4;
        filling.add(egg);

        // naruto: a white slice with a pink edge
        const naruto = new THREE.Group();
        const pink = material(0xf28cb1);
        naruto.add(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 48), [pink, material(0xffffff), material(0xffffff)]));
        const swirl = Array.from({ length: 40 }, (_, k) => {
            const angle = (k / 39) * Math.PI * 4;
            const radius = 0.02 + (k / 39) * 0.11;
            return new THREE.Vector3(Math.cos(angle) * radius, 0.026, Math.sin(angle) * radius);
        });
        naruto.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(swirl), 80, 0.012, 6), pink));
        naruto.position.set(-0.4, 0.82, 0.35);
        naruto.rotation.z = 0.15;
        filling.add(naruto);

        // nori, standing up at the back
        const nori = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.6, 0.02), material(0x1f3b2c));
        nori.position.set(-0.1, 1.05, -0.65);
        nori.rotation.x = -0.25;
        filling.add(nori);

        // chopsticks lying across the bowl, both ends on the rim
        const stick = material(0x8a5a2b);
        [-0.07, 0.07].forEach((offset) => {
            const chopstick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 2.9, 16), stick);
            chopstick.rotation.z = Math.PI / 2;
            chopstick.rotation.y = 0.5;
            chopstick.position.set(0.1, 1.03, 0.05 + offset);
            bowl.add(chopstick);
        });

        // steam: a few soft puffs that rise and fade
        const steamMaterial = new THREE.MeshBasicMaterial({
            color: style.getPropertyValue("--color-text-muted").trim(),
            transparent: true,
            depthWrite: false,
        });
        const puffs = Array.from({ length: empty ? 0 : 6 }, (_, i) => {
            const puff = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 16), steamMaterial.clone());
            puff.userData.offset = i / 6;
            puff.userData.x = (i % 3) * 0.3 - 0.3;
            bowl.add(puff);
            return puff;
        });
        scene.add(bowl);

        const resize = () => {
            const { clientWidth, clientHeight } = container;
            renderer.setSize(clientWidth, clientHeight);
            camera.aspect = clientWidth / clientHeight;
            camera.updateProjectionMatrix();
        };
        resize();
        const observer = new ResizeObserver(resize);
        observer.observe(container);

        // where the mouse is, from -1 to 1; the bowl leans towards it
        const pointer = { x: 0, y: 0 };
        const onMove = (event: PointerEvent) => {
            pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
            pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
        };
        let spin = 0;
        const onClick = () => {
            spin += Math.PI * 2;
        };
        window.addEventListener("pointermove", onMove);
        renderer.domElement.addEventListener("click", onClick);

        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const clock = new THREE.Clock();
        let turned = 0;
        const draw = () => {
            const t = still ? 0 : clock.getElapsedTime();
            bowl.position.y = Math.sin(t * 1.6) * 0.08;
            // the spin of a click runs out smoothly
            const step = spin * 0.06;
            spin -= step;
            turned += step;
            bowl.rotation.y += (pointer.x * 0.6 + turned - bowl.rotation.y) * 0.08;
            bowl.rotation.x += (pointer.y * 0.25 - bowl.rotation.x) * 0.08;
            for (const puff of puffs) {
                const life = (t * 0.35 + puff.userData.offset) % 1;
                puff.position.set(puff.userData.x + Math.sin(life * 6 + puff.userData.offset * 9) * 0.08, 1.05 + life * 0.9, -0.1);
                puff.scale.setScalar(0.5 + life);
                (puff.material as THREE.MeshBasicMaterial).opacity = 0.3 * Math.sin(Math.PI * life);
            }
            renderer.render(scene, camera);
        };
        if (still) draw();
        else renderer.setAnimationLoop(draw);

        return () => {
            renderer.setAnimationLoop(null);
            observer.disconnect();
            window.removeEventListener("pointermove", onMove);
            scene.traverse((object) => {
                if (object instanceof THREE.Mesh) {
                    object.geometry.dispose();
                    [object.material].flat().forEach((m: THREE.Material) => m.dispose());
                }
            });
            renderer.dispose();
            renderer.domElement.remove();
        };
    }, [empty]);

    return <div ref={containerRef} className="ramen-scene" aria-hidden="true" />;
}
