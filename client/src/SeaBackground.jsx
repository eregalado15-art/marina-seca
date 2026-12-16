// Fondo de agua de mar con reflejos para el panel de Inicio.
// Render WebGL con three.js (MIT): superficie de agua con reflejo del cielo y destellos del sol.
// El mapa de normales (public/sea-normals.jpg) se ha generado para este proyecto, sin derechos de terceros.
// · Se carga aparte (lazy) para no pesar en el resto de páginas.
// · En móvil baja resolución y fps; si el sistema pide "reducir movimiento" pinta un solo fotograma.
// · Sin WebGL queda un degradado azul (CSS).
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Water } from 'three/examples/jsm/objects/Water.js';

export default function SeaBackground() {
  const ref = useRef(null);
  useEffect(() => {
    document.body.classList.add('on-sea');
    const canvas = ref.current;
    const mobile = window.matchMedia('(max-width: 860px)').matches || navigator.maxTouchPoints > 0;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'low-power' });
    } catch {
      return () => document.body.classList.remove('on-sea'); // sin WebGL: se queda el degradado CSS
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1 : 1.5));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 1, 20000);
    camera.position.set(0, 30, 120);
    camera.lookAt(0, 0, -260);

    const sun = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(80), THREE.MathUtils.degToRad(180));
    const normals = new THREE.TextureLoader().load('/sea-normals.jpg', (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; draw(); });
    const water = new Water(new THREE.PlaneGeometry(10000, 10000), {
      textureWidth: mobile ? 256 : 512,
      textureHeight: mobile ? 256 : 512,
      waterNormals: normals,
      sunDirection: sun.clone(),
      sunColor: 0xfff2d6,
      waterColor: 0x00406e,
      distortionScale: 4,
      fog: false,
    });
    water.rotation.x = -Math.PI / 2;
    water.material.uniforms.size.value = 1.0;
    scene.add(water);

    // Cielo mediterráneo: degradado azul con halo del sol. Es lo que refleja el agua.
    const sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { sunDir: { value: sun.clone() } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vDir; uniform vec3 sunDir;
        void main(){
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 zenith = vec3(0.10, 0.33, 0.66), horizon = vec3(0.50, 0.70, 0.88);
          vec3 c = mix(horizon, zenith, pow(h, 0.45));
          float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
          c += vec3(1.0, 0.93, 0.80) * (pow(s, 4000.0) * 6.0 + pow(s, 60.0) * 0.35);
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    scene.add(sky);

    const resize = () => {
      const w = window.innerWidth, h = window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      draw();
    };
    function draw() { renderer.render(scene, camera); }

    let raf = 0, last = 0;
    const minFrame = mobile ? 1000 / 30 : 0;
    const loop = (t) => {
      raf = requestAnimationFrame(loop);
      if (t - last < minFrame) return;
      last = t;
      water.material.uniforms.time.value = t / 1800;
      draw();
    };
    const start = () => { cancelAnimationFrame(raf); if (reduce.matches) { water.material.uniforms.time.value = 3; draw(); } else raf = requestAnimationFrame(loop); };
    resize();
    start();
    window.addEventListener('resize', resize);
    reduce.addEventListener?.('change', start);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      reduce.removeEventListener?.('change', start);
      water.geometry.dispose(); water.material.dispose(); sky.geometry.dispose(); sky.material.dispose(); normals.dispose();
      renderer.dispose();
      document.body.classList.remove('on-sea');
    };
  }, []);
  return <><canvas ref={ref} className="sea-bg" aria-hidden="true" /><div className="sea-scrim" aria-hidden="true" /></>;
}
