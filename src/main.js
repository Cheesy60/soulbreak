import kaplay from "kaplay";
import "kaplay/global";

kaplay({
  debugKey: "1",
  background: [161, 255, 175],
});

loadSprite("bean", "sprites/bean.png");
function wiggle(amount = 1, fps = 8) {
  let lastStep = -1;
  const cache = [];
  return {
    id: "wiggle",
    require: ["text"],
    add() {
      this.textTransform = (idx) => {
        const step = Math.floor(time() * fps);
        if (step !== lastStep) {
          lastStep = step;
          cache.length = 0;
        }
        if (!cache[idx]) {
          cache[idx] = {
            pos: vec2(rand(-amount, amount), rand(-amount, amount)),
            angle: rand(-amount * 4, amount * 4),
          };
        }
        return cache[idx];
      };
    },
  };
}
scene("menu", () => {
  add([pos(center()), color("#2943c4"), text("Start"), area(), "startbutton"]);
  onClick("startbutton", () => {
    go("game");
  });
});
scene("game", () => {
  const playerspeed = 400;
  let firewaiting = false;
  let reloading = false;
  let firelock = false;
  const reloadspeed = 2;
  const firerate = 5;
  const bulletspeed = 650;
  const magsize = 10;
  let mag = 10;
  let reltext = null;
  const enemyspeed = 120;
  const spawnrate = 1;
  const knockback = 4;
  setCamScale(0.85);
  function spawnBean() {
    let randompos = offscreenPos();
    const enemy = add([
      sprite("bean"),
      color(255, 100, 100),
      pos(randompos),
      area({ shape: new Circle(vec2(0), 28) }),
      body(),
      health(3),
      anchor("center"),
      "enemy",
    ]);

    enemy.onHurt(() => {
      enemy.color = rgb(255, 255, 255);
      wait(0.1, () => {
        if (enemy.exists()) enemy.color = rgb(255, 100, 100);
      });
    });

    enemy.onDeath(() => destroy(enemy));
  }
  function offscreenPos(margin = 50) {
    const side = choose(["top", "bottom", "left", "right"]);
    if (side === "top") return toWorld(vec2(rand(0, width()), -margin));
    if (side === "bottom")
      return toWorld(vec2(rand(0, width()), height() + margin));
    if (side === "left") return toWorld(vec2(-margin, rand(0, height())));
    return toWorld(vec2(width() + margin, rand(0, height())));
  }
  function shoot() {
    firewaiting = true;
    const aimDir = toWorld(mousePos()).sub(player.pos).unit();
    add([
      rect(10, 4),
      pos(player.pos.add(aimDir.scale(30))),
      anchor("center"),
      rotate(aimDir.angle()),
      color(BLACK),
      area(),
      move(aimDir, bulletspeed),
      offscreen({ destroy: true }),
      "bullet",
    ]);
    wait(1 / firerate, () => {
      firewaiting = false;
    });
    mag--;
    magtext.text = magsize + "/" + mag;
    checkmag();
  }
  function attack() {
    const diff = toWorld(mousePos()).sub(player.pos);
    const aimDir = diff.len() > 0 ? diff.unit() : RIGHT;
    const offset = aimDir.scale(75);
    const hit = new Set();

    const slash = add([
      rect(80, 150),
      pos(player.pos.add(offset)),
      rotate(aimDir.angle()),
      color(BLACK),
      opacity(0.4),
      area({ shape: new Circle(vec2(0), 60) }),
      body(),
      anchor("center"),
    ]);

    // Turns the body into a true trigger so it never shoves you or enemies
    slash.onBeforePhysicsResolve((col) => {
      col.preventResolution();
    });

    slash.onUpdate(() => {
      slash.pos = player.pos.add(offset);
    });

    slash.onCollide("enemy", (enemy) => {
      if (hit.has(enemy)) return;
      hit.add(enemy);

      enemy.hp -= 2;
      const kbForce = map(clamp(knockback, 1, 10), 1, 10, 200, 1500);
      enemy.knockback = aimDir.scale(kbForce);
    });

    wait(0.12, () => destroy(slash));
  }
  function checkmag() {
    if (mag == 0) {
      reloading = true;
      showreload();
      wait(reloadspeed, () => {
        mag = magsize;
        reloading = false;
        if (reltext) reltext.destroy();
        magtext.text = magsize + "/" + mag;
      });
    }
  }
  function showreload() {
    reltext = player.add([
      scale(0.6),
      text("reloading..."),
      pos(0, -40),
      anchor("center"),
      color(BLACK),
      wiggle(2),
    ]);
  }
  const magtext = add([
    text(magsize + "/" + mag),
    color(BLACK),
    pos(10, 10),
    fixed(),
    wiggle(),
  ]);
  const firelocktext = magtext.add([
    text("firelock: " + firelock),
    color(BLACK),
    pos(magtext.width + 130, 0),
    wiggle(),
  ]);
  const player = add([
    sprite("bean"),
    pos(center()),
    area({ shape: new Circle(vec2(0), 30) }),
    body(),
    anchor("center"),
    "player"
  ]);
  const pointer = add([
    sprite("bean"),
    color(0, 0, 0),
    scale(0.2),
    pos(),
    anchor("center"),
    fixed(),
  ]);
  setCursor("none");
  onKeyPress("2", () => {
    firelock = !firelock;
    firelocktext.text = "firelock: " + firelock;
  });
  onKeyPress("r", () => {
    if (!reloading && mag < magsize) {
      mag = 0;
      checkmag();
    }
  });
  loop(spawnrate, spawnBean);
  onMousePress("left", attack);
  onUpdate("enemy", (enemy) => {
    const kb = enemy.knockback ?? vec2(0);
    const diff = player.pos.sub(enemy.pos);
    const chase = diff.len() > 0 ? diff.unit().scale(enemyspeed) : vec2(0);

    enemy.move(kb.len() > 100 ? kb : chase.add(kb));
    enemy.knockback = kb.lerp(vec2(0), 8 * dt());
  });
  onCollide("melee", "enemy", (slash, enemy) => {
    if (slash.hit.has(enemy)) return;
    slash.hit.add(enemy);

    enemy.hp -= 2;
    const pushDir = enemy.pos.sub(player.pos);
    enemy.knockback = (pushDir.len() > 0 ? pushDir.unit() : RIGHT).scale(1200);
  });
on("death", "enemy", (enemy) => {
    destroy(enemy);
});
  onUpdate(() => {
    if ((isMouseDown() || firelock) && !firewaiting && !reloading) {
      //shoot();
    }
    const camSpeed = 3;
    setCamPos(getCamPos().lerp(player.pos, camSpeed * dt()));

    pointer.pos = mousePos();
    const dir = vec2(0, 0);
    if (isKeyDown("w")) dir.y -= 1;
    if (isKeyDown("a")) dir.x -= 1;
    if (isKeyDown("s")) dir.y += 1;
    if (isKeyDown("d")) dir.x += 1;

    if (dir.len() > 0) {
      player.move(dir.unit().scale(playerspeed));
    }
  });
});
go("game");
