"use strict";

(() => {
  const WIDTH = 960;
  const HEIGHT = 600;
  const RAYS = 256;
  const FOV = Math.PI / 3;
  const MAP = [
    "################",
    "#..............#",
    "#..##....##....#",
    "#..............#",
    "#....#.........#",
    "#....#....##...#",
    "#..............#",
    "#..##..........#",
    "#..............#",
    "#......##......#",
    "#..............#",
    "################",
  ];

  const canvas = document.querySelector("#game");
  const ctx = canvas.getContext("2d");
  const overlay = document.querySelector("#overlay");
  const overlayEyebrow = document.querySelector("#overlay-eyebrow");
  const overlayTitle = document.querySelector("#overlay-title");
  const overlayCopy = document.querySelector("#overlay-copy");
  const overlayButton = document.querySelector("#overlay-button");
  const keys = new Set();
  const depthBuffer = new Float64Array(RAYS);
  const targets = [
    { x: 12.5, y: 2.5 },
    { x: 9.5, y: 4.5 },
    { x: 13, y: 8.5 },
    { x: 4.5, y: 9 },
    { x: 7.5, y: 7 },
  ];

  let player;
  let health;
  let score;
  let shots;
  let cooldown;
  let muzzle;
  let damageFlash;
  let state = "ready";
  let lastTime = performance.now();

  function resetGame() {
    player = { x: 2.5, y: 6, angle: 0 };
    health = 100;
    score = 0;
    shots = 0;
    cooldown = 0;
    muzzle = 0;
    damageFlash = 0;
    for (const target of targets) {
      target.health = 2;
      target.alive = true;
      target.flash = 0;
    }
    state = "playing";
    overlay.hidden = true;
  }

  function showOverlay(kind) {
    overlay.hidden = false;
    if (kind === "clear") {
      overlayEyebrow.textContent = "ARENA SECURED";
      overlayTitle.textContent = "Mission complete.";
      overlayCopy.textContent = `All targets eliminated. Final score: ${String(score).padStart(4, "0")}.`;
      overlayButton.innerHTML = 'Deploy again <span aria-hidden="true">→</span>';
    } else if (kind === "dead") {
      overlayEyebrow.textContent = "SIGNAL LOST";
      overlayTitle.textContent = "Vitals depleted.";
      overlayCopy.textContent = `You eliminated ${targets.filter((target) => !target.alive).length} of ${targets.length} targets. Regroup and try again.`;
      overlayButton.innerHTML = 'Redeploy <span aria-hidden="true">→</span>';
    } else {
      overlayEyebrow.textContent = "MISSION BRIEFING";
      overlayTitle.textContent = "Ready to deploy?";
      overlayCopy.textContent = "Find and eliminate every target. Stay in motion: any target with a clear line of sight can damage you.";
      overlayButton.innerHTML = 'Start mission <span aria-hidden="true">→</span>';
    }
  }

  function wallAt(x, y) {
    const mapX = Math.floor(x);
    const mapY = Math.floor(y);
    return mapY < 0 || mapY >= MAP.length ||
      mapX < 0 || mapX >= MAP[0].length || MAP[mapY][mapX] === "#";
  }

  function shade(rgb, amount) {
    return `#${rgb.map((value) =>
      Math.max(0, Math.min(255, Math.floor(value * amount)))
        .toString(16).padStart(2, "0")
    ).join("")}`;
  }

  function hasLineOfSight(targetX, targetY) {
    const dx = targetX - player.x;
    const dy = targetY - player.y;
    const steps = Math.max(1, Math.floor(Math.hypot(dx, dy) * 12));
    for (let step = 1; step < steps; step += 1) {
      const progress = step / steps;
      if (wallAt(player.x + dx * progress, player.y + dy * progress)) {
        return false;
      }
    }
    return true;
  }

  function fire() {
    if (state !== "playing" || cooldown > 0) return;
    cooldown = 0.22;
    muzzle = 0.08;
    shots += 1;
    let best = null;
    let bestDistance = Infinity;

    for (const target of targets) {
      if (!target.alive) continue;
      const dx = target.x - player.x;
      const dy = target.y - player.y;
      const distance = Math.hypot(dx, dy);
      const difference = Math.atan2(
        Math.sin(Math.atan2(dy, dx) - player.angle),
        Math.cos(Math.atan2(dy, dx) - player.angle),
      );
      if (Math.abs(difference) < 0.055 && distance < bestDistance &&
          hasLineOfSight(target.x, target.y)) {
        best = target;
        bestDistance = distance;
      }
    }

    if (best) {
      best.health -= 1;
      best.flash = 0.12;
      if (best.health <= 0) {
        best.alive = false;
        score += 100;
      }
    }
  }

  function move(dx, dy) {
    if (!wallAt(player.x + dx, player.y)) player.x += dx;
    if (!wallAt(player.x, player.y + dy)) player.y += dy;
  }

  function update(dt) {
    cooldown = Math.max(0, cooldown - dt);
    muzzle = Math.max(0, muzzle - dt);
    damageFlash = Math.max(0, damageFlash - dt);
    if (state !== "playing") return;

    const turn = (Number(keys.has("arrowright")) - Number(keys.has("arrowleft"))) * 2.2 * dt;
    player.angle = (player.angle + turn + Math.PI * 2) % (Math.PI * 2);
    const forward = Number(keys.has("w")) - Number(keys.has("s"));
    const strafe = Number(keys.has("d")) - Number(keys.has("a"));
    if (forward || strafe) {
      const speed = 3.2 * dt;
      move(
        (Math.cos(player.angle) * forward + Math.cos(player.angle + Math.PI / 2) * strafe) * speed,
        (Math.sin(player.angle) * forward + Math.sin(player.angle + Math.PI / 2) * strafe) * speed,
      );
    }

    for (const target of targets) {
      if (!target.alive) continue;
      target.flash = Math.max(0, target.flash - dt);
      if (Math.hypot(target.x - player.x, target.y - player.y) < 8 &&
          hasLineOfSight(target.x, target.y)) {
        health -= 8 * dt;
        damageFlash = 0.12;
      }
    }

    if (health <= 0) {
      health = 0;
      state = "dead";
      showOverlay("dead");
    } else if (targets.every((target) => !target.alive)) {
      state = "clear";
      showOverlay("clear");
    }
  }

  function wallDistance(angle) {
    const rayX = Math.cos(angle);
    const rayY = Math.sin(angle);
    let mapX = Math.floor(player.x);
    let mapY = Math.floor(player.y);
    const deltaX = rayX === 0 ? 1e30 : Math.abs(1 / rayX);
    const deltaY = rayY === 0 ? 1e30 : Math.abs(1 / rayY);
    const stepX = rayX < 0 ? -1 : 1;
    const stepY = rayY < 0 ? -1 : 1;
    let sideX = rayX < 0 ? (player.x - mapX) * deltaX : (mapX + 1 - player.x) * deltaX;
    let sideY = rayY < 0 ? (player.y - mapY) * deltaY : (mapY + 1 - player.y) * deltaY;
    let side = 0;

    for (let step = 0; step < 64; step += 1) {
      if (sideX < sideY) {
        sideX += deltaX;
        mapX += stepX;
        side = 0;
      } else {
        sideY += deltaY;
        mapY += stepY;
        side = 1;
      }
      if (wallAt(mapX, mapY)) {
        return [Math.max(0.01, side === 0 ? sideX - deltaX : sideY - deltaY), side];
      }
    }
    return [20, side];
  }

  function renderSkyAndFloor() {
    const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT / 2);
    sky.addColorStop(0, "#05091a");
    sky.addColorStop(1, "#101d31");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HEIGHT / 2);

    const floor = ctx.createLinearGradient(0, HEIGHT / 2, 0, HEIGHT);
    floor.addColorStop(0, "#111f2a");
    floor.addColorStop(1, "#070d13");
    ctx.fillStyle = floor;
    ctx.fillRect(0, HEIGHT / 2, WIDTH, HEIGHT / 2);

    ctx.fillStyle = "#9adfff";
    for (const [x, y, size] of [[88, 106, 2], [196, 74, 1], [318, 142, 2],
      [702, 86, 2], [842, 130, 1], [908, 62, 1]]) {
      ctx.fillRect(x, y, size, size);
    }

    ctx.strokeStyle = "#256782";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT / 2);
    ctx.lineTo(WIDTH, HEIGHT / 2);
    ctx.stroke();

    ctx.strokeStyle = "#163342";
    ctx.lineWidth = 1;
    for (let x = -900; x < 1900; x += 90) {
      ctx.beginPath();
      ctx.moveTo(WIDTH / 2, HEIGHT / 2);
      ctx.lineTo(x, HEIGHT);
      ctx.stroke();
    }
    ctx.strokeStyle = "#1b3c4b";
    for (let offset = 20; offset < 420; offset += 26) {
      const y = HEIGHT / 2 + offset * offset / 210;
      if (y >= HEIGHT) continue;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WIDTH, y);
      ctx.stroke();
    }
  }

  function renderWalls() {
    for (let column = 0; column < RAYS; column += 1) {
      const camera = (column + 0.5) / RAYS - 0.5;
      const distanceAndSide = wallDistance(player.angle + camera * FOV);
      const corrected = distanceAndSide[0] * Math.cos(camera * FOV);
      const wallHeight = Math.min(HEIGHT * 1.8, HEIGHT / corrected);
      const top = HEIGHT / 2 - wallHeight / 2;
      const bottom = HEIGHT / 2 + wallHeight / 2;
      const light = Math.max(0.12, 1 - corrected / 14) * (distanceAndSide[1] ? 0.72 : 1);
      const x0 = Math.floor(column * WIDTH / RAYS);
      const x1 = Math.ceil((column + 1) * WIDTH / RAYS) + 1;

      ctx.fillStyle = shade([44, 153, 182], light);
      ctx.fillRect(x0, top, x1 - x0, bottom - top);
      if (column % 7 < 2) {
        ctx.fillStyle = shade([22, 89, 113], light);
        ctx.fillRect(x0, top + wallHeight * 0.12, x1 - x0, bottom - top - wallHeight * 0.12);
      }
      ctx.fillStyle = shade([119, 227, 238], light * 1.2);
      ctx.fillRect(x0, top, x1 - x0, 1);
      depthBuffer[column] = corrected;
    }
  }

  function renderTargets() {
    const visible = [];
    for (const target of targets) {
      if (!target.alive) continue;
      const dx = target.x - player.x;
      const dy = target.y - player.y;
      const distance = Math.hypot(dx, dy);
      const relative = Math.atan2(Math.sin(Math.atan2(dy, dx) - player.angle),
        Math.cos(Math.atan2(dy, dx) - player.angle));
      if (Math.abs(relative) > FOV / 2 + 0.15 || !hasLineOfSight(target.x, target.y)) continue;
      const x = WIDTH / 2 + Math.tan(relative) / Math.tan(FOV / 2) * WIDTH / 2;
      const size = Math.min(260, HEIGHT / distance * 0.78);
      const ray = Math.floor(x / WIDTH * RAYS);
      if (ray >= 0 && ray < RAYS && distance < depthBuffer[ray] + 0.2) {
        visible.push({ target, x, size, distance });
      }
    }

    visible.sort((a, b) => b.distance - a.distance);
    for (const { target, x, size } of visible) {
      const y = HEIGHT / 2 + size * 0.1;
      ctx.fillStyle = "#24172e";
      ctx.beginPath();
      ctx.ellipse(x, y - size * 0.17, size * 0.27 * 1.8, size * 0.27 * 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = target.flash ? "#fff" : "#e5484d";
      ctx.strokeStyle = target.flash ? "#ff4056" : "#7b1d3b";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, y - size * 0.17, size * 0.27, size * 0.27, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#9e2737";
      ctx.strokeStyle = "#ff7070";
      ctx.lineWidth = 2;
      ctx.fillRect(x - size * 0.2, y + size * 0.06, size * 0.4, size * 0.49);
      ctx.strokeRect(x - size * 0.2, y + size * 0.06, size * 0.4, size * 0.49);
      ctx.fillStyle = "#ffb14e";
      ctx.fillRect(x - size * 0.18, y + size * 0.15, size * 0.36, Math.max(1, size * 0.025));
      ctx.fillStyle = "#111";
      ctx.beginPath();
      ctx.arc(x - size * 0.08, y - size * 0.21, size * 0.04, 0, Math.PI * 2);
      ctx.arc(x + size * 0.08, y - size * 0.21, size * 0.04, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function renderWeapon() {
    const recoil = muzzle > 0 ? -18 : 0;
    ctx.fillStyle = "#10151f";
    ctx.strokeStyle = "#5b6677";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(430, HEIGHT);
    ctx.lineTo(475, 390 + recoil);
    ctx.lineTo(560, 390 + recoil);
    ctx.lineTo(610, HEIGHT);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#293448";
    ctx.strokeStyle = "#7185a0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(463, HEIGHT);
    ctx.lineTo(490, 445 + recoil);
    ctx.lineTo(540, 445 + recoil);
    ctx.lineTo(576, HEIGHT);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#283142";
    ctx.strokeStyle = "#a6c5dc";
    ctx.fillRect(486, 420 + recoil, 62, 50);
    ctx.strokeRect(486, 420 + recoil, 62, 50);
    ctx.fillStyle = "#57e5f5";
    ctx.fillRect(495, 435 + recoil, 45, 3);
    ctx.fillStyle = "#e1fbff";
    ctx.beginPath();
    ctx.arc(516, 456 + recoil, 8, 0, Math.PI * 2);
    ctx.fill();
    if (muzzle > 0) {
      ctx.fillStyle = "#6c352c";
      ctx.beginPath();
      ctx.arc(519, 375, 59, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f3c94b";
      ctx.strokeStyle = "#fff0a3";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(480, 400);
      ctx.lineTo(518, 292);
      ctx.lineTo(556, 400);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  function renderHud() {
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillStyle = "#9fe7ff";
    ctx.font = "bold 17px monospace";
    ctx.fillText("RTX ASSAULT", 24, 22);
    ctx.fillStyle = "#5bc4e8";
    ctx.font = "10px monospace";
    ctx.fillText("NVIDIA RAY TRACING ONLY", 24, 51);
    ctx.textAlign = "right";
    ctx.fillStyle = "#d7e8ef";
    ctx.font = "12px monospace";
    ctx.fillText(`TARGETS  ${targets.filter((target) => target.alive).length}  //  SCORE  ${String(score).padStart(4, "0")}`, WIDTH - 24, 24);
    ctx.fillStyle = "#222b35";
    ctx.fillRect(24, HEIGHT - 32, 200, 12);
    ctx.fillStyle = health < 40 ? "#e5484d" : "#59d48b";
    ctx.fillRect(24, HEIGHT - 32, Math.max(0, health) * 2, 12);
    ctx.textAlign = "left";
    ctx.fillStyle = "#d7e8ef";
    ctx.font = "10px monospace";
    ctx.fillText(`VITALS ${String(Math.floor(health)).padStart(3, "0")}     WASD MOVE  ·  ← → TURN  ·  CLICK / SPACE FIRE`, 24, HEIGHT - 52);

    ctx.strokeStyle = "#b9f4ff";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(WIDTH / 2 - 9, HEIGHT / 2);
    ctx.lineTo(WIDTH / 2 + 9, HEIGHT / 2);
    ctx.moveTo(WIDTH / 2, HEIGHT / 2 - 9);
    ctx.lineTo(WIDTH / 2, HEIGHT / 2 + 9);
    ctx.stroke();
    if (damageFlash > 0) {
      ctx.strokeStyle = "#ff334d";
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, WIDTH - 8, HEIGHT - 8);
    }
  }

  function render() {
    renderSkyAndFloor();
    if (state === "playing" || state === "dead" || state === "clear") {
      renderWalls();
      renderTargets();
      renderWeapon();
      renderHud();
    } else {
      ctx.fillStyle = "rgba(3, 8, 14, 0.24)";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#7be3f4";
      ctx.font = "bold 26px monospace";
      ctx.fillText("RTX ASSAULT", WIDTH / 2, HEIGHT / 2 - 24);
      ctx.fillStyle = "#8fa3b1";
      ctx.font = "12px monospace";
      ctx.fillText("RAY-CAST TRAINING SIMULATION", WIDTH / 2, HEIGHT / 2 + 12);
    }
  }

  function resizeCanvas() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(WIDTH * ratio);
    canvas.height = Math.round(HEIGHT * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    render();
  }

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    update(dt);
    render();
    window.requestAnimationFrame(frame);
  }

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if ([" ", "arrowleft", "arrowright"].includes(key)) event.preventDefault();
    keys.add(key);
    if (key === " " && state !== "playing") resetGame();
    else if (key === " " && state === "playing") fire();
    else if (key === "r" && state !== "playing") resetGame();
  });
  window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button === 0) fire();
  });
  overlayButton.addEventListener("click", resetGame);
  window.addEventListener("resize", resizeCanvas);

  resetGame();
  showOverlay("ready");
  state = "ready";
  resizeCanvas();
  window.requestAnimationFrame(frame);
})();
