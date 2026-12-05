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

function addPointer() {
  const pointer = add([
    sprite("bean"),
    color(0, 0, 0),
    scale(0.2),
    pos(),
    anchor("center"),
    fixed(),
    z(100),
  ]);
  pointer.onUpdate(() => {
    pointer.pos = mousePos();
  });
}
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
const WEAPONS = {
  gun: {
    name: "Gun",
    type: "gun",
    firerate: 5,
    reloadspeed: 2,
    bulletspeed: 650,
    magsize: 10,
    damage: 2,
    knockback: 1,
  },
  melee: {
    name: "Melee",
    type: "melee",
    reach: 380,
    width: 150,
    offset: 75,
    knockback: 4,
    damage: 3,
  },
};

scene("menu", () => {
  setCursor("none");
  let selectedWeapon = WEAPONS.gun;

  const startbutton = add([
    color(WHITE),
    outline(3),
    rect(160, 80, { radius: 5 }),
    scale(1),
    pos(width() / 2, (height() - 200) / 2),
    anchor("center"),
    area(),
    rotate(),
    spriteWiggle(0.1, 10),
    "startbutton",
  ]);
  startbutton.add([
    text("Start"),
    color(BLACK),
    anchor("center"),
    wiggle(),
  ]);

  const weaponButtons = Object.values(WEAPONS).map((weapon, i) => {
    const active = weapon === selectedWeapon;
    const btn = add([
      color(active ? rgb(255, 235, 110) : WHITE),
      outline(active ? 5 : 3),
      rect(150, 65, { radius: 5 }),
      scale(1),
      pos(width() / 2 + (i - 0.5) * 190, height() / 2 + 40),
      anchor("center"),
      area(),
      rotate(),
      spriteWiggle(0.1, 10),
    ]);
    btn.add([
      text(weapon.name, { size: 28 }),
      color(BLACK),
      anchor("center"),
      wiggle(),
    ]);

    btn.onClick(() => {
      selectedWeapon = weapon;
      weaponButtons.forEach(({ btn: b, weapon: w }) => {
        const isSelected = w === selectedWeapon;
        b.color = isSelected ? rgb(255, 235, 110) : WHITE;
        b.outline.width = isSelected ? 5 : 3;
      });
    });

    btn.onHover(() => {
      btn.scale = vec2(1.05);
      if (weapon !== selectedWeapon) btn.color = rgb(220, 240, 255);
    });
    btn.onHoverEnd(() => {
      btn.scale = vec2(1);
      btn.color = weapon === selectedWeapon ? rgb(255, 235, 110) : WHITE;
    });

    return { btn, weapon };
  });

  addPointer();

  onClick("startbutton", () => {
    go("game", selectedWeapon);
  });
  startbutton.onHover(() => {
    startbutton.color = rgb(96, 185, 245);
    startbutton.scale = vec2(1.05);
  });
  startbutton.onHoverEnd(() => {
    startbutton.color = WHITE;
    startbutton.scale = vec2(1);
  });
});
scene("game", (weapon = WEAPONS.gun) => {
  const isGun = weapon.type === "gun";
  const playerspeed = 400;
  let firewaiting = false;
  let reloading = false;
  let firelock = false;
  let mag = weapon.magsize ?? 0;
  let reltext = null;
  let magtext = null;
  const enemyspeed = 120;
  const spawnrate = 4; // enemies per second
  const camSpeed = 3;
  const ENEMY_RADIUS = 28;
  setCamScale(0.85);

  function spawnBean() {
    let randompos = offscreenPos();
    const enemy = add([
      sprite("bean"),
      color(255, 0, 0),
      pos(randompos),
      area({ shape: new Circle(vec2(0), ENEMY_RADIUS) }),
      body(),
      rotate(),
      spriteWiggle(2, 8),
      health(5),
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
      move(aimDir, weapon.bulletspeed),
      offscreen({ destroy: true }),
      "bullet",
      { dir: aimDir },
    ]);
    wait(1 / weapon.firerate, () => {
      firewaiting = false;
    });
    mag--;
    magtext.text = weapon.magsize + "/" + mag;
    checkmag();
  }


  function attack() {
    const diff = toWorld(mousePos()).sub(player.pos);
    const aimDir = diff.len() > 0 ? diff.unit() : RIGHT;
    const perpDir = vec2(-aimDir.y, aimDir.x);

    const slash = player.add([
      rect(weapon.reach, weapon.width),
      pos(aimDir.scale(weapon.offset)),
      rotate(aimDir.angle()),
      color(BLACK),
      opacity(0.4),
      anchor("center"),
    ]);
    wait(0.12, () => destroy(slash));


    for (const enemy of get("enemy")) {
      const toEnemy = enemy.pos.sub(player.pos);
      const forward = toEnemy.dot(aimDir);
      const side = Math.abs(toEnemy.dot(perpDir));

      const inReach = Math.abs(forward - weapon.offset) <= weapon.reach / 2 + ENEMY_RADIUS;
      const inWidth = side <= weapon.width / 2 + ENEMY_RADIUS;

      if (inReach && inWidth) {
        const pushDir = toEnemy.len() > 0 ? toEnemy : aimDir;
        hitEnemy(enemy, weapon.damage, weapon.knockback, pushDir);
      }
    }
  }

  function hitEnemy(enemy, damage, knockback = 0, pushDir = vec2(0)) {
    enemy.hp -= damage;
    if (knockback > 0 && pushDir.len() > 0) {
      const kbForce = map(knockback, 1, 10, 200, 1500);
      enemy.knockback = pushDir.unit().scale(kbForce);
    }
  }
  function checkmag() {
    if (mag == 0) {
      reloading = true;
      showreload();
      wait(weapon.reloadspeed, () => {
        mag = weapon.magsize;
        reloading = false;
        if (reltext) reltext.destroy();
        magtext.text = weapon.magsize + "/" + mag;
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

  if (isGun) {
    magtext = add([
      text(weapon.magsize + "/" + mag),
      color(BLACK),
      pos(10, 10),
      fixed(),
      wiggle(),
    ]);
    const firelocktext = magtext.add([
      text("(2) firelock: " + firelock),
      color(BLACK),
      pos(magtext.width + 100, 0),
      wiggle(),
    ]);
    onKeyPress("2", () => {
      firelock = !firelock;
      firelocktext.text = "(2) firelock: " + firelock;
    });
    onKeyPress("r", () => {
      if (!reloading && mag < weapon.magsize) {
        mag = 0;
        checkmag();
      }
    });
  }

  const player = add([
    sprite("bean"),
    pos(center()),
    area({ shape: new Circle(vec2(0), 30) }),
    body(),
    anchor("center"),
    "player",
  ]);
  addPointer();
  setCursor("none");

  loop(1 / spawnrate, spawnBean);
  onKeyPress("escape", () => {
    go("menu");
  });
  onMousePress("left", () => {
    if (!isGun) attack();
  });

  onUpdate("enemy", (enemy) => {
    const kb = enemy.knockback;
    const diff = player.pos.sub(enemy.pos);
    const chase = diff.len() > 0 ? diff.unit().scale(enemyspeed) : vec2(0);

    enemy.move(kb.len() > 100 ? kb : chase.add(kb));
    enemy.knockback = kb.lerp(vec2(0), 8 * dt());
  });

onUpdate(() => {
    if (isGun && (isMouseDown() || firelock) && !firewaiting && !reloading) {
      shoot();
    }

    const bullets = get("bullet");
    if (bullets.length) {
      const enemies = get("enemy");
      for (const bullet of bullets) {
        for (const enemy of enemies) {
          if (bullet.pos.dist(enemy.pos) <= ENEMY_RADIUS + 5) {
            hitEnemy(enemy, weapon.damage, weapon.knockback ?? 0, bullet.dir);
            destroy(bullet);
            break;
          }
        }
      }
    }

    setCamPos(getCamPos().lerp(player.pos, camSpeed * dt()));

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
