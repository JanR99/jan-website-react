import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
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

/** An arc between two places, rising higher the further apart they are. */
function arc(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
    const height = 0.06 + from.angleTo(to) * 0.12;
    return Array.from({ length: 33 }, (_, i) => {
        const t = i / 32;
        const point = from.clone().lerp(to, t).normalize();
        return point.multiplyScalar(1 + Math.sin(Math.PI * t) * height);
    });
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
    const navigate = useNavigate();
    const [hovered, setHovered] = useState<{ pin: MapPin; x: number; y: number } | null>(null);
    const [supported] = useState(canDraw3d);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        container.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
        const colors = pageColors();
        const { pins, lines } = mapLayout(folders, new Set());

        // facing the middle of all stops
        const middle = pins.reduce((sum, { stop }) => sum.add(toVector(stop.latitude, stop.longitude)), new THREE.Vector3());
        camera.position.copy(middle.lengthSq() > 0 ? middle.normalize() : new THREE.Vector3(0, 0, 1)).multiplyScalar(CAMERA_DISTANCE);

        const material = new THREE.MeshBasicMaterial({ color: colors.ocean });
        const globe = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), material);
        scene.add(globe);
        let cancelled = false;
        loadCountries().then(
            (countries) => {
                if (cancelled) return;
                const visited = new Set(visitedCountries(countries, pins.map(({ stop }) => stop)));
                const texture = new THREE.CanvasTexture(drawWorld(countries, visited, colors));
                texture.colorSpace = THREE.SRGBColorSpace;
                texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
                material.color.set(0xffffff);
                material.map = texture;
                material.needsUpdate = true;
            },
            // without the outlines the globe is just a ball with the pins
            () => {},
        );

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
                const points = arc(toVector(line[i - 1].latitude, line[i - 1].longitude), toVector(line[i].latitude, line[i].longitude));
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
        controls.addEventListener("start", () => {
            controls.autoRotate = false;
        });
        // without the key the page keeps scrolling over the globe
        const removeWheelZoom = zoomWithModifierWheel(container);

        const resize = () => {
            const { clientWidth, clientHeight } = container;
            renderer.setSize(clientWidth, clientHeight);
            camera.aspect = clientWidth / clientHeight;
            camera.updateProjectionMatrix();
        };
        resize();
        const observer = new ResizeObserver(resize);
        observer.observe(container);

        // the pin under the pointer; pins on the back of the globe are hidden by it
        const raycaster = new THREE.Raycaster();
        const pinAt = (event: PointerEvent): MapPin | null => {
            const box = renderer.domElement.getBoundingClientRect();
            const pointer = new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
            raycaster.setFromCamera(pointer, camera);
            const hit = raycaster.intersectObjects([globe, ...pinMeshes], true)[0];
            return (hit?.object.userData.pin as MapPin | undefined) ?? null;
        };
        let downAt: { x: number; y: number } | null = null;
        const onMove = (event: PointerEvent) => {
            const pin = pinAt(event);
            const box = container.getBoundingClientRect();
            renderer.domElement.style.cursor = pin ? "pointer" : "grab";
            setHovered(pin ? { pin, x: event.clientX - box.left, y: event.clientY - box.top } : null);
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
        renderer.domElement.addEventListener("pointerleave", () => setHovered(null));

        renderer.setAnimationLoop(() => {
            // close to the globe a drag turns it slower, so it doesn't fly past
            controls.rotateSpeed = 0.6 * Math.min(1, (camera.position.length() - 1) / (CAMERA_DISTANCE - 1));
            controls.update();
            renderer.render(scene, camera);
        });

        return () => {
            cancelled = true;
            renderer.setAnimationLoop(null);
            observer.disconnect();
            removeWheelZoom();
            controls.dispose();
            scene.traverse((object) => {
                if (object instanceof THREE.Mesh || object instanceof THREE.Line) object.geometry.dispose();
            });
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
            {hovered && (
                <span className="travel-globe-label" style={{ left: hovered.x, top: hovered.y }}>
                    {hovered.pin.stop.name && hovered.pin.stop.name !== hovered.pin.folder.name
                        ? `${hovered.pin.stop.name} · ${hovered.pin.folder.name}`
                        : hovered.pin.folder.name}
                </span>
            )}
        </div>
    );
}
