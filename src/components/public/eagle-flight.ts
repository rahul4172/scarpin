import {
  AnimationMixer,
  Box3,
  CatmullRomCurve3,
  DirectionalLight,
  Euler,
  Group,
  HemisphereLight,
  Mesh,
  OrthographicCamera,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/** Full-viewport flight; the final coordinate is the rendered glyph's ink edge. */
export async function createFlight(
  canvas: HTMLCanvasElement,
  trail: HTMLCanvasElement,
  perch: HTMLElement,
) {
  const gltf = await new GLTFLoader().loadAsync(
    "/innofusion/loader/bald-eagle.glb",
  );
  await document.fonts.load('138px "Harry P"');
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new Scene();
  const camera = new OrthographicCamera(0, 1, 1, 0, 0.1, 3000);
  camera.position.z = 1000;
  scene.add(new HemisphereLight(0xffffff, 0x746e65, 2.6));
  const key = new DirectionalLight(0xffffff, 3.4);
  key.position.set(-200, 400, 800);
  scene.add(key);
  const bird = new Group();
  bird.add(gltf.scene);
  scene.add(bird);
  const mixer = new AnimationMixer(gltf.scene);
  const flyClip = gltf.animations.find((clip) => clip.name === "Fly");
  const idleClip = gltf.animations.find((clip) => clip.name === "Idle");
  if (!flyClip || !idleClip) {
    renderer.dispose();
    throw new Error("Missing eagle animation");
  }
  const fly = mixer.clipAction(flyClip);
  const idle = mixer.clipAction(idleClip);
  idle.play();
  mixer.setTime(0);
  const ground = new Box3().setFromObject(gltf.scene).min.y;
  fly.play();
  const ctx = trail.getContext("2d");
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) {
    renderer.dispose();
    throw new Error("Canvas unavailable");
  }
  const textMeasure = measure;
  let width = 0;
  let height = 0;
  let anchor = new Vector3();
  let route: CatmullRomCurve3;
  let lastProgress = 0;
  const point = new Vector3();
  const orientation = new Quaternion();
  const perchedOrientation = new Quaternion().setFromEuler(
    new Euler(0, 0.35, 0),
  );
  const tail = gltf.scene.getObjectByName("Tail");
  const head = gltf.scene.getObjectByName("Head");
  const tailPoint = new Vector3();
  const wake: { x: number; y: number; time: number }[] = [];

  const smooth = (v: number) => {
    const t = Math.max(0, Math.min(1, v));
    return t * t * (3 - 2 * t);
  };
  function resize() {
    wake.length = 0;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    renderer.setSize(width, height, false);
    camera.right = width;
    camera.top = height;
    camera.updateProjectionMatrix();
    const dpr = Math.min(devicePixelRatio, 1.5);
    trail.width = width * dpr;
    trail.height = height * dpr;
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    const rect = perch.getBoundingClientRect();
    const style = getComputedStyle(perch);
    textMeasure.font = `${style.fontSize} ${style.fontFamily}`;
    const glyph = textMeasure.measureText("a");
    const baseline =
      perch.querySelector("i")?.getBoundingClientRect().top ?? rect.bottom;
    anchor = new Vector3(
      rect.left + rect.width / 2,
      height - (baseline - glyph.actualBoundingBoxAscent + 2),
      0,
    );
    route = new CatmullRomCurve3([
      new Vector3(-width * 0.2, height * 0.24, 0),
      new Vector3(width * 0.3, height * 0.77, 0),
      new Vector3(width * 0.83, height * 0.72, 0),
      new Vector3(width * 0.7, height * 0.25, 0),
      new Vector3(width * 0.16, height * 0.4, 0),
      new Vector3(width * 0.32, height * 0.84, 0),
      new Vector3(width * 0.72, height * 0.78, 0),
      anchor.clone().add(new Vector3(45, 95, 0)),
      anchor,
    ]);
    draw(lastProgress);
  }
  function draw(progress: number) {
    lastProgress = progress;
    if (!route) return;
    const t = Math.min(1, progress / 100);
    const landing = smooth((t - 0.82) / 0.18);
    const scale =
      Math.min(width * 0.23, height * 0.29, 190) * (1 - landing) +
      Math.min(width * 0.2, 105) * landing;
    fly.setEffectiveWeight(1 - landing);
    idle.setEffectiveWeight(landing);
    mixer.setTime(t * 5);
    // Keep the grounded pose at its measured frame so the talons cannot bob off the glyph.
    idle.time = 0;
    mixer.update(0);
    route.getPoint(t, point);
    bird.scale.setScalar(scale);
    const heading = route.getTangent(t);
    const ahead = route.getTangent(Math.min(1, t + 0.025));
    const turn = heading.x * ahead.y - heading.y * ahead.x;
    const yaw = Math.atan2(heading.x, 0.55);
    const pitch = -Math.atan2(heading.y, Math.hypot(heading.x, 0.55));
    const bank = Math.max(-0.55, Math.min(0.55, turn * 2.4));
    orientation.setFromEuler(new Euler(pitch * 0.7, yaw, bank, "YXZ"));
    bird.quaternion.copy(orientation).slerp(perchedOrientation, landing);
    bird.position.copy(point);
    bird.position.y -= ground * scale;
    // The head anticipates the word while the body follows the curve through turns.
    if (head) {
      const gaze = Math.atan2(anchor.x - point.x, width * 0.25) - yaw;
      head.rotation.y += Math.max(-0.35, Math.min(0.35, gaze)) * (1 - landing);
    }
    bird.updateMatrixWorld(true);
    tail?.getWorldPosition(tailPoint);
    const now = performance.now();
    if (t > 0 && t < 0.98 && tail) {
      wake.push({ x: tailPoint.x, y: height - tailPoint.y, time: now });
    }
    while (wake.length && now - wake[0].time > 650) wake.shift();
    ctx?.clearRect(0, 0, width, height);
    if (ctx) {
      for (let i = 1; i < wake.length; i++) {
        const p = wake[i - 1];
        const q = wake[i];
        const age = Math.min(1, (now - q.time) / 650);
        const fade = (1 - age) ** 2 * (1 - landing);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.strokeStyle = `rgba(211,225,244,${fade * 0.38})`;
        ctx.lineWidth = 1.5 + age * 10;
        ctx.lineCap = "round";
        ctx.shadowColor = "#b8d7ff";
        ctx.shadowBlur = 10;
        ctx.stroke();
        ctx.fillStyle = `rgba(238,244,255,${fade * 0.8})`;
        ctx.beginPath();
        ctx.arc(
          q.x + Math.sin(q.time) * age * 18,
          q.y + Math.cos(q.time) * age * 18,
          0.6 + age,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    }
    renderer.render(scene, camera);
  }
  resize();
  window.addEventListener("resize", resize);
  return {
    draw,
    dispose() {
      window.removeEventListener("resize", resize);
      mixer.stopAllAction();
      mixer.uncacheRoot(gltf.scene);
      gltf.scene.traverse((object) => {
        if (object instanceof Mesh) {
          object.geometry.dispose();
          for (const material of Array.isArray(object.material)
            ? object.material
            : [object.material])
            material.dispose();
        }
      });
      renderer.dispose();
    },
  };
}
