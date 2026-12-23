import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { observeThemeChange } from "../../hooks/useTheme";
import { loadCountries, visitedCountries, type CountryFeature } from "../../utils/countries";
import { mapLayout, travelFolderPath, type MapPin } from "../../utils/travel";
import { zoomWithModifierWheel } from "./modifierWheelZoom";

const TEXTURE_WIDTH = 2048;
const PIN_RADIUS = 0.003;
const PIN_COLOR = 0xffffff;
const PIN_EDGE_COLOR = 0x2b211b;
const CAMERA_DISTANCE = 3.6;

/** The point on the globe (radius 1) for a place; matches the way SphereGeometry lays a world map around it. */
function toVector(latitude: number, longitude: number, radius = 1): THREE.Vector3 {
    const phi = THREE.MathUtils.degToRad(90 - latitude);
    const theta = THREE.MathUtils.degToRad(longitude + 180);
    return new THREE.Vector3(-radius * Math.sin(phi) * Math.cos(theta), radius * Math.cos(phi), radius * Math.sin(phi) * Math.sin(theta));
}

/** The colors of the page, so the globe fits the light and the dark design. */
function pageColors() {
    const style = getComputedStyle(document.documentElement);
    const color = (name: string) => style.getPropertyValue(name).trim();
    return {
        ocean: color("--color-water"),
        land: color("--color-bg"),
        border: color("--color-border"),
        visited: color("--color-accent"),
    };
}

/** The world map the globe is wrapped in: all countries as land, the visited ones in the accent color. */
function drawWorld(countries: CountryFeature[], visited: Set<CountryFeature>, colors: ReturnType<typeof pageColors>) {
    const canvas = document.createElement("canvas");
    canvas.width = TEXTURE_WIDTH;
    canvas.height = TEXTURE_WIDTH / 2;
    const context = canvas.getContext("2d")!;
    context.fillStyle = colors.ocean;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.lineWidth = 1.5;
    context.strokeStyle = colors.border;
    for (const country of countries) {
        const polygons = country.geometry.type === "Polygon" ? [country.geometry.coordinates] : country.geometry.coordinates;
        context.beginPath();
        for (const ring of polygons.flat()) {
            ring.forEach(([longitude, latitude], index) => {
                const x = ((longitude + 180) / 360) * canvas.width;
                const y = ((90 - latitude) / 180) * canvas.height;
                if (index === 0) context.moveTo(x, y);
                else context.lineTo(x, y);
            });
            context.closePath();
        }
        context.fillStyle = visited.has(country) ? colors.visited : colors.land;
        // evenodd leaves the holes of a country (like Lesotho in South Africa) open
        context.fill("evenodd");
        context.stroke();
    }
    return canvas;
}

/**
 * Great-circle arc between two unit-sphere points, rising higher the further apart they are.
 * Uses spherical rotation with a perpendicular fallback axis so nearly antipodal stops never degenerate through the core.
 */
export function globeArc(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
    const start = from.clone().normalize();
    const end = to.clone().normalize();
    const dot = THREE.MathUtils.clamp(start.dot(end), -1, 1);
    const angle = Math.acos(dot);
    const height = 0.06 + angle * 0.12;
    if (angle < 1e-5) {
        return [start, end];
    }

    const axis = new THREE.Vector3().crossVectors(start, end);
    if (axis.lengthSq() < 1e-8) {
        const reference = Math.abs(start.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
        axis.crossVectors(start, reference);
    }
    axis.normalize();

    return Array.from({ length: 33 }, (_, i) => {
        const t = i / 32;
        return start.clone().applyAxisAngle(axis, angle * t).multiplyScalar(1 + Math.sin(Math.PI * t) * height);
    });
}

function pinLabel(pin: MapPin): string {
    return pin.stop.name && pin.stop.name !== pin.folder.name
        ? `${pin.stop.name} · ${pin.folder.name}`
        : pin.folder.name;
}

/** Whether the browser can draw 3D (WebGL); not on some old devices or when it is switched off. */
function canDraw3d(): boolean {
    try {
        const canvas = document.createElement("canvas");
        return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
    } catch {
        return false;
    }
}

/**
 * The trips on a 3D globe: the visited countries colored, a pin per stop and arcs along each trip. It turns
 * slowly until it is dragged; the mouse wheel zooms with Ctrl/Cmd. A click on a pin opens its trip.
 * Loaded on demand (React.lazy), so three.js is only fetched when the globe is chosen.
 */
export default function TravelGlobe({ folders }: { folders: TravelFolder[] }) {
    const containerRef = useRef<HTMLDivElement>(null);
    const labelRef = useRef<HTMLSpanElement>(null);
    const navigate = useNavigate();
    const [supported] = useState(canDraw3d);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        container.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
        const { pins, lines } = mapLayout(folders, new Set());

        // facing the middle of all stops
        const middle = pins.reduce((sum, { stop }) => sum.add(toVector(stop.latitude, stop.longitude)), new THREE.Vector3());
        camera.position.copy(middle.lengthSq() > 0 ? middle.normalize() : new THREE.Vector3(0, 0, 1)).multiplyScalar(CAMERA_DISTANCE);

        const material = new THREE.MeshBasicMaterial({ color: pageColors().ocean });
        const globe = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), material);
        scene.add(globe);

        let loadedCountries: CountryFeature[] | null = null;
        let visitedSet = new Set<CountryFeature>();

        const applyWorldTexture = () => {
            const colors = pageColors();
            if (!loadedCountries) {
                material.color.set(colors.ocean);
                return;
            }
            const texture = new THREE.CanvasTexture(drawWorld(loadedCountries, visitedSet, colors));
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
            material.map?.dispose();
            material.color.set(0xffffff);
            material.map = texture;
            material.needsUpdate = true;
        };

        const pinMaterial = new THREE.MeshBasicMaterial({ color: PIN_COLOR });
        // a slightly bigger dark ball seen from inside gives the white pin its edge
        const edgeMaterial = new THREE.MeshBasicMaterial({ color: PIN_EDGE_COLOR, side: THREE.BackSide });
        const pinGeometry = new THREE.SphereGeometry(PIN_RADIUS, 16, 12);
        const pinMeshes = pins.map((pin) => {
            const mesh = new THREE.Mesh(pinGeometry, pinMaterial);
            mesh.position.copy(toVector(pin.stop.latitude, pin.stop.longitude, 1 + PIN_RADIUS / 2));
            mesh.userData.pin = pin;
            const edge = new THREE.Mesh(pinGeometry, edgeMaterial);
            edge.scale.setScalar(1.35);
            edge.userData.pin = pin;
            mesh.add(edge);
            scene.add(mesh);
            return mesh;
        });

        const arcMaterial = new THREE.LineBasicMaterial({ color: PIN_COLOR, transparent: true, opacity: 0.8 });
        for (const line of lines) {
            for (let i = 1; i < line.length; i++) {
                const points = globeArc(toVector(line[i - 1].latitude, line[i - 1].longitude), toVector(line[i].latitude, line[i].longitude));
                scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), arcMaterial));
            }
        }

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enablePan = false;
        controls.enableDamping = true;
        controls.minDistance = 1.35;
        controls.maxDistance = 5;
        controls.autoRotate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        controls.autoRotateSpeed = 0.5;

        let inView = true;
        let dragging = false;
        let running = false;
        const prevPos = new THREE.Vector3();
        const prevQuat = new THREE.Quaternion();

        const stopLoop = () => {
            if (!running) return;
            running = false;
            renderer.setAnimationLoop(null);
        };

        const renderOnce = () => {
            if (!inView || document.hidden) return;
            controls.rotateSpeed = 0.6 * Math.min(1, (camera.position.length() - 1) / (CAMERA_DISTANCE - 1));
            controls.update();
            renderer.render(scene, camera);
        };

        const tick = () => {
            if (!inView || document.hidden) {
                stopLoop();
                return;
            }
            prevPos.copy(camera.position);
            prevQuat.copy(camera.quaternion);
            controls.rotateSpeed = 0.6 * Math.min(1, (camera.position.length() - 1) / (CAMERA_DISTANCE - 1));
            controls.update();
            renderer.render(scene, camera);

            const moved = camera.position.distanceToSquared(prevPos) > 1e-10
                || Math.abs(camera.quaternion.dot(prevQuat)) < 1 - 1e-10;
            if (!controls.autoRotate && !dragging && !moved) {
                stopLoop();
            }
        };

        const startLoop = () => {
            if (running || !inView || document.hidden) return;
            running = true;
            renderer.setAnimationLoop(tick);
        };

        controls.addEventListener("start", () => {
            controls.autoRotate = false;
            dragging = true;
            startLoop();
        });
        controls.addEventListener("end", () => {
            dragging = false;
            startLoop();
        });
        controls.addEventListener("change", () => {
            startLoop();
        });
        // without the key the page keeps scrolling over the globe
        const removeWheelZoom = zoomWithModifierWheel(container);

        let cancelled = false;
        loadCountries().then(
            (countries) => {
                if (cancelled) return;
                loadedCountries = countries;
                visitedSet = new Set(visitedCountries(countries, pins.map(({ stop }) => stop)));
                applyWorldTexture();
                if (!running) renderOnce();
            },
            // without the outlines the globe is just a ball with the pins
            () => {},
        );

        const resize = () => {
            const { clientWidth, clientHeight } = container;
            if (clientWidth === 0 || clientHeight === 0) return;
            renderer.setSize(clientWidth, clientHeight);
            camera.aspect = clientWidth / clientHeight;
            camera.updateProjectionMatrix();
            if (!running) renderOnce();
        };
        resize();
        const resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(container);

        const intersectionObserver = typeof IntersectionObserver !== "undefined"
            ? new IntersectionObserver(([entry]) => {
                inView = entry?.isIntersecting ?? true;
                if (!inView) stopLoop();
                else if (controls.autoRotate) startLoop();
                else renderOnce();
            })
            : null;
        intersectionObserver?.observe(container);

        const onVisibilityChange = () => {
            if (document.hidden) stopLoop();
            else if (controls.autoRotate) startLoop();
            else renderOnce();
        };
        document.addEventListener("visibilitychange", onVisibilityChange);

        const stopThemeObserver = observeThemeChange(() => {
            applyWorldTexture();
            if (!running) renderOnce();
        });

        // the pin under the pointer; pins on the back of the globe are hidden by it
        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();
        const pinAt = (event: PointerEvent): MapPin | null => {
            const box = renderer.domElement.getBoundingClientRect();
            pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
            raycaster.setFromCamera(pointer, camera);
            const hit = raycaster.intersectObjects([globe, ...pinMeshes], true)[0];
            return (hit?.object.userData.pin as MapPin | undefined) ?? null;
        };

        const hideLabel = () => {
            if (labelRef.current) labelRef.current.hidden = true;
        };

        let downAt: { x: number; y: number } | null = null;
        const onMove = (event: PointerEvent) => {
            const pin = pinAt(event);
            renderer.domElement.style.cursor = pin ? "pointer" : "grab";
            const label = labelRef.current;
            if (!label) return;
            if (pin) {
                const box = container.getBoundingClientRect();
                label.textContent = pinLabel(pin);
                label.style.left = `${event.clientX - box.left}px`;
                label.style.top = `${event.clientY - box.top}px`;
                label.hidden = false;
            } else {
                label.hidden = true;
            }
        };
        const onDown = (event: PointerEvent) => {
            downAt = { x: event.clientX, y: event.clientY };
        };
        const onUp = (event: PointerEvent) => {
            // a click, not the end of a drag
            if (!downAt || Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > 5) return;
            const pin = pinAt(event);
            if (pin) navigate(travelFolderPath(pin.folder));
        };
        renderer.domElement.addEventListener("pointermove", onMove);
        renderer.domElement.addEventListener("pointerdown", onDown);
        renderer.domElement.addEventListener("pointerup", onUp);
        renderer.domElement.addEventListener("pointerleave", hideLabel);

        if (controls.autoRotate) startLoop();
        else renderOnce();

        return () => {
            cancelled = true;
            hideLabel();
            stopLoop();
            resizeObserver.disconnect();
            intersectionObserver?.disconnect();
            stopThemeObserver();
            document.removeEventListener("visibilitychange", onVisibilityChange);
            removeWheelZoom();
            controls.dispose();
            const geometries = new Set<THREE.BufferGeometry>();
            scene.traverse((object) => {
                if (object instanceof THREE.Mesh || object instanceof THREE.Line) geometries.add(object.geometry);
            });
            geometries.forEach((g) => g.dispose());
            material.map?.dispose();
            [material, pinMaterial, edgeMaterial, arcMaterial].forEach((m) => m.dispose());
            renderer.dispose();
            renderer.domElement.remove();
        };
    }, [folders, navigate]);

    if (!supported) {
        return <div className="travel-map travel-globe-failed muted">Dein Browser kann den Globus nicht anzeigen.</div>;
    }

    return (
        <div ref={containerRef} className="travel-map travel-globe" role="region" aria-label="Globus mit den Reisen">
            <span ref={labelRef} className="travel-globe-label" hidden />
        </div>
    );
}
