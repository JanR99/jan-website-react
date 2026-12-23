import { useEffect, useRef } from "react";
import * as THREE from "three";
import { observeThemeChange } from "../hooks/useTheme";

function readColor(name: string): string {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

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

        const material = (color: THREE.ColorRepresentation, options: THREE.MeshStandardMaterialParameters = {}) =>
            new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...options });
        const bowl = new THREE.Group();

        // the bowl, turned from its profile: a foot, the wall and a rounded rim
        const wall = new THREE.SplineCurve([[0.6, 0.08], [0.75, 0.13], [1.05, 0.45], [1.19, 0.82], [1.24, 0.95], [1.19, 0.98], [1.12, 0.9]]
            .map(([x, y]) => new THREE.Vector2(x, y)));
        const profile = [new THREE.Vector2(0, 0), new THREE.Vector2(0.55, 0), ...wall.getPoints(40)];
        const bowlMaterial = material(readColor("--color-accent"), { side: THREE.DoubleSide, roughness: 0.35 });
        bowl.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 96), bowlMaterial));

        const puffs: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>[] = [];
        if (!empty) {
            const broth = new THREE.Mesh(new THREE.CircleGeometry(1.1, 96), material(0xd99a4e, { roughness: 0.2 }));
            broth.rotation.x = -Math.PI / 2;
            broth.position.y = 0.78;
            bowl.add(broth);

            // noodles: a few wavy strands on the broth
            const noodle = material(0xf6e3a8);
            for (let i = 0; i < 8; i++) {
                const points = Array.from({ length: 16 }, (_, k) => {
                    const x = -0.7 + (k / 15) * 1.2;
                    return new THREE.Vector3(x, 0.8 + Math.sin(k * 1.3 + i) * 0.02, -0.38 + i * 0.08 + Math.sin(k * 0.9 + i * 0.7) * 0.04);
                });
                bowl.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 64, 0.03, 8), noodle));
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
            bowl.add(egg);

            // naruto: a white slice with a pink edge
            const naruto = new THREE.Group();
            const pink = material(0xf28cb1);
            const sliceWhite = material(0xffffff);
            naruto.add(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 48), [pink, sliceWhite, sliceWhite]));
            const swirl = Array.from({ length: 40 }, (_, k) => {
                const angle = (k / 39) * Math.PI * 4;
                const radius = 0.02 + (k / 39) * 0.11;
                return new THREE.Vector3(Math.cos(angle) * radius, 0.026, Math.sin(angle) * radius);
            });
            naruto.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(swirl), 80, 0.012, 6), pink));
            naruto.position.set(-0.4, 0.82, 0.35);
            naruto.rotation.z = 0.15;
            bowl.add(naruto);

            // nori, standing up at the back
            const nori = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.6, 0.02), material(0x1f3b2c));
            nori.position.set(-0.1, 1.05, -0.65);
            nori.rotation.x = -0.25;
            bowl.add(nori);

            // steam: a few soft puffs that rise and fade
            const steamColor = readColor("--color-text-muted");
            const puffGeometry = new THREE.SphereGeometry(0.12, 24, 16);
            for (let i = 0; i < 6; i++) {
                const puffMaterial = new THREE.MeshBasicMaterial({
                    color: steamColor,
                    transparent: true,
                    depthWrite: false,
                });
                const puff = new THREE.Mesh(puffGeometry, puffMaterial);
                puff.userData.offset = i / 6;
                puff.userData.x = (i % 3) * 0.3 - 0.3;
                bowl.add(puff);
                puffs.push(puff);
            }
        }

        // chopsticks lying across the bowl, both ends on the rim
        const stick = material(0x8a5a2b);
        const stickGeometry = new THREE.CylinderGeometry(0.025, 0.035, 2.9, 16);
        [-0.07, 0.07].forEach((offset) => {
            const chopstick = new THREE.Mesh(stickGeometry, stick);
            chopstick.rotation.z = Math.PI / 2;
            chopstick.rotation.y = 0.5;
            chopstick.position.set(0.1, 1.03, 0.05 + offset);
            bowl.add(chopstick);
        });

        scene.add(bowl);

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
        let lastFrame = performance.now();
        let elapsed = 0;
        let turned = 0;
        let inView = true;
        let running = false;

        const draw = () => {
            const now = performance.now();
            if (!still) {
                elapsed += Math.min((now - lastFrame) / 1000, 0.1);
            }
            lastFrame = now;
            const t = still ? 0 : elapsed;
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
                puff.material.opacity = 0.3 * Math.sin(Math.PI * life);
            }
            renderer.render(scene, camera);
        };

        const syncLoop = () => {
            const shouldRun = !still && inView && !document.hidden;
            if (shouldRun && !running) {
                running = true;
                lastFrame = performance.now();
                renderer.setAnimationLoop(draw);
            } else if (!shouldRun && running) {
                running = false;
                renderer.setAnimationLoop(null);
            }
        };

        const resize = () => {
            const { clientWidth, clientHeight } = container;
            if (clientWidth === 0 || clientHeight === 0) return;
            renderer.setSize(clientWidth, clientHeight);
            camera.aspect = clientWidth / clientHeight;
            camera.updateProjectionMatrix();
            // setSize clears the canvas; redraw immediately when not running a continuous loop
            if (!running) draw();
        };
        resize();
        const resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(container);

        const intersectionObserver = typeof IntersectionObserver !== "undefined"
            ? new IntersectionObserver(([entry]) => {
                inView = entry?.isIntersecting ?? true;
                syncLoop();
            })
            : null;
        intersectionObserver?.observe(container);

        const onVisibilityChange = () => syncLoop();
        document.addEventListener("visibilitychange", onVisibilityChange);

        const stopThemeObserver = observeThemeChange(() => {
            bowlMaterial.color.set(readColor("--color-accent"));
            const steamColor = readColor("--color-text-muted");
            for (const puff of puffs) {
                puff.material.color.set(steamColor);
            }
            if (!running) draw();
        });

        if (still) draw();
        else syncLoop();

        return () => {
            running = false;
            renderer.setAnimationLoop(null);
            resizeObserver.disconnect();
            intersectionObserver?.disconnect();
            stopThemeObserver();
            document.removeEventListener("visibilitychange", onVisibilityChange);
            window.removeEventListener("pointermove", onMove);
            const geometries = new Set<THREE.BufferGeometry>();
            const materials = new Set<THREE.Material>();
            scene.traverse((object) => {
                if (object instanceof THREE.Mesh) {
                    geometries.add(object.geometry);
                    [object.material].flat().forEach((m: THREE.Material) => materials.add(m));
                }
            });
            geometries.forEach((g) => g.dispose());
            materials.forEach((m) => m.dispose());
            renderer.dispose();
            renderer.domElement.remove();
        };
    }, [empty]);

    return <div ref={containerRef} className="ramen-scene" aria-hidden="true" />;
}
