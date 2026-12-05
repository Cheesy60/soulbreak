import kaplay from "kaplay";
import "kaplay/global";

kaplay({
  debugKey: "1",
  background: [161, 255, 175],
  font: "patrick",
});
loadShader("sharp", null, `
  vec4 frag(vec2 pos, vec2 uv, vec4 color, sampler2D tex) {
    vec4 c = def_frag();
    if (c.a < 0.5) discard;
    return vec4(c.rgb, 1.0);
  }
`);
loadFont("patrick", "fonts/PatrickHand-Regular.ttf", {
  size: 64,
});
const _text = text;
window.text = (str, opt) => _text(str, { letterSpacing: 3, ...opt });
loadSprite("bean", "sprites/bean.png");
function spriteWiggle(amount = 1, fps = 8) {
  let lastStep = -1;
  let lastPos = vec2(0);
  let lastAngle = 0;
  return {
    id: "spriteWiggle",
    require: ["pos", "rotate"],
    update() {
      const step = Math.floor(time() * fps);
      if (step !== lastStep) {
        lastStep = step;
        const nextPos = vec2(rand(-amount, amount), rand(-amount, amount));
        const nextAngle = rand(-amount * 4, amount * 4);
        this.pos = this.pos.sub(lastPos).add(nextPos);
        this.angle += nextAngle - lastAngle;
        lastPos = nextPos;
        lastAngle = nextAngle;
      }
    },
  };
}
function wiggle(amount = 1, fps = 8) {
  let lastStep = -1;
  const cache = [];
  return {
    id: "wiggle",
    require: ["text"],
    add() {
      this.use(shader("sharp"));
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
  setCursor("none");
  const startbutton = add([
    color(WHITE),
    outline(3),
    rect(160,80, {radius: 5}),
    scale(1),
    pos((width()-0)/2,(height()-200)/2),
    anchor("center"),
    area(),
    rotate(),
    spriteWiggle(0.1,10),
    "startbutton",
  ]);
  startbutton.add([
    text("Start"),
    color(BLACK),
    anchor("center"),
    wiggle()
  ]);
  const pointer = add([
    sprite("bean"),
    color(0, 0, 0),
    scale(0.2),
    pos(),
    anchor("center"),
    fixed(),
  ]);
  onUpdate(() => {
  pointer.pos = mousePos();
  })
  onClick("startbutton", () => {
    go("game");
  });
  startbutton.onHover(() => {
    startbutton.color = rgb(96, 185, 245);
    startbutton.scale = vec2(1.05);
  })
  startbutton.onHoverEnd(() => {
    startbutton.color = WHITE;
    startbutton.scale = vec2(1);
  })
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
  const spawnrate = 4; // enemies per second
  const knockback = 4;
  const camSpeed = 3;
  const slashReach = 380;   
  const slashWidth = 150;  
  const slashOffset = 75;  
  setCamScale(0.85);
  function spawnBean() {
    let randompos = offscreenPos();
    const enemy = add([
      sprite("bean"),
      color(255, 0, 0),
      pos(randompos),
      area({ shape: new Circle(vec2(0), 28) }),
      body(),
      rotate(),
      spriteWiggle(2,8),
      health(3),
      anchor("center"),
      "enemy",
      { knockback: vec2(0) },
    ]);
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
    const perpDir = vec2(-aimDir.y, aimDir.x);

    const slash = player.add([
      rect(slashReach, slashWidth),
      pos(aimDir.scale(slashOffset)),
      rotate(aimDir.angle()),
      color(BLACK),
      opacity(0.4),
      anchor("center"),
    ]);
    wait(0.12, () => destroy(slash));

    const kbForce = map(knockback, 1, 10, 200, 1500);
    const enemyRadius = 28; // matches the enemy's Circle(vec2(0), 28) collider

    for (const enemy of get("enemy")) {
      const toEnemy = enemy.pos.sub(player.pos);
      const forward = toEnemy.dot(aimDir);
      const side = Math.abs(toEnemy.dot(perpDir));

      const inReach = Math.abs(forward - slashOffset) <= slashReach / 2 + enemyRadius;
      const inWidth = side <= slashWidth / 2 + enemyRadius;

      if (inReach && inWidth) {
        enemy.hp -= 2;
        const pushDir = toEnemy.len() > 0 ? toEnemy.unit() : aimDir;
        enemy.knockback = pushDir.scale(kbForce);
      }
    }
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
    "player",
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
  loop(1 / spawnrate, spawnBean);
  onKeyPress("escape", () => {go("menu")});
  onMousePress("left", attack);
  onUpdate("enemy", (enemy) => {
    const kb = enemy.knockback;
    const diff = player.pos.sub(enemy.pos);
    const chase = diff.len() > 0 ? diff.unit().scale(enemyspeed) : vec2(0);

    enemy.move(kb.len() > 100 ? kb : chase.add(kb));
    enemy.knockback = kb.lerp(vec2(0), 8 * dt());
  });
  onUpdate(() => {
    if ((isMouseDown() || firelock) && !firewaiting && !reloading) {
      //shoot();
    }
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
go("menu");
