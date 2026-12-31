
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const host = document.getElementById("earth");
const loading = document.getElementById("earth-loading");
const pauseButton = document.getElementById("earth-pause");
const resetButton = document.getElementById("earth-reset");

if (host) {
  let renderer, scene, camera, earth, frame, paused = false;
  const clock = new THREE.Clock();

  try {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    camera.position.set(0, 0, 3.25);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth || 320, host.clientHeight || 260);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");

    const [dayMap, nightMap] = await Promise.all([
      loader.loadAsync("https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg"),
      loader.loadAsync("https://unpkg.com/three-globe/example/img/earth-night.jpg")
    ]);
    dayMap.colorSpace = THREE.SRGBColorSpace;
    nightMap.colorSpace = THREE.SRGBColorSpace;

    const material = new THREE.ShaderMaterial({
      uniforms: {
        dayTexture: { value: dayMap },
        nightTexture: { value: nightMap },
        sunDirection: { value: new THREE.Vector3(1, 0, 0) }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        void main() {
          vUv = uv;
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D dayTexture;
        uniform sampler2D nightTexture;
        uniform vec3 sunDirection;
        varying vec2 vUv;
        varying vec3 vNormal;
        void main() {
          vec3 n = normalize(vNormal);
          float light = dot(n, normalize(sunDirection));
          float blend = smoothstep(-0.12, 0.16, light);
          vec4 day = texture2D(dayTexture, vUv);
          vec4 night = texture2D(nightTexture, vUv);
          gl_FragColor = mix(night, day, blend);
          gl_FragColor.rgb *= 1.12;
        }
      `
    });

    earth = new THREE.Mesh(
      new THREE.SphereGeometry(1, 96, 96),
      material
    );
    // Наклон оси Земли.
    earth.rotation.z = THREE.MathUtils.degToRad(-23.4);
    scene.add(earth);

    const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.025, 96, 96),
      new THREE.MeshBasicMaterial({
        color: 0x6e8dff, transparent: true, opacity: 0.10,
        side: THREE.BackSide
      })
    );
    earth.add(atmosphere);

    function updateSun() {
      const now = new Date();
      const utcHours = now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
      const declination = THREE.MathUtils.degToRad(23.44) *
        Math.sin(2 * Math.PI * (284 + dayOfYear(now)) / 365.2422);
      const subsolarLon = THREE.MathUtils.degToRad((12 - utcHours) * 15);
      const sunWorld = new THREE.Vector3(
        Math.cos(declination) * Math.cos(subsolarLon),
        Math.sin(declination),
        Math.cos(declination) * Math.sin(subsolarLon)
      ).normalize();

      const inverseRotation = earth.quaternion.clone().invert();
      material.uniforms.sunDirection.value.copy(sunWorld.applyQuaternion(inverseRotation));
    }

    function dayOfYear(date) {
      const start = Date.UTC(date.getUTCFullYear(), 0, 0);
      return Math.floor((Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - start) / 86400000);
    }

    function resize() {
      const w = Math.max(host.clientWidth, 1);
      const h = Math.max(host.clientHeight, 1);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(host);

    function animate() {
      frame = requestAnimationFrame(animate);
      const delta = Math.min(clock.getDelta(), 0.05);
      if (!paused) earth.rotation.y += delta * 0.075;
      updateSun();
      renderer.render(scene, camera);
    }

    loading?.remove();
    animate();

    pauseButton?.addEventListener("click", () => {
      paused = !paused;
      pauseButton.textContent = paused ? "Продолжить вращение" : "Пауза вращения";
    });
    resetButton?.addEventListener("click", () => {
      earth.rotation.y = 0;
      camera.position.set(0, 0, 3.25);
    });
  } catch (error) {
    if (loading) loading.textContent = "Не удалось загрузить 3D-Землю. Проверьте интернет и обновите страницу.";
    console.error("Earth globe:", error);
  }
}
