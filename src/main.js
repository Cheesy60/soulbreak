import kaplay from "kaplay";
import "kaplay/global";

kaplay({
    debugKey: "1",
    background: [161, 255, 175,],
});

loadSprite("bean", "sprites/bean.png");
scene("menu", () => {
    add([
        pos(center()),
        color("#2943c4"),
        text("Start"),
        area(),
        "startbutton"
    ])
    onClick("startbutton", () => {
        go("game");
    })

})
scene("game", () => {
    let firewaiting = false;
    let reloading = false;
    let firelock = false;
    const reloadspeed = 2;
    const firerate = 5;
    const bulletspeed = 650;
    const magsize = 10;
    let mag = 10;
    let reltext = null;
    function spawnBean() {
        const enemy = add([
            sprite("bean"),
            color(255, 100, 100),
            pos(toWorld(vec2(rand(0, width()), rand(0, height())))),
            area({ shape: new Circle(vec2(0), 28) }),
            body(), // Lets enemies push against each other instead of stacking
            health(3),
            anchor("center"),
            "enemy",
        ]);
    }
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
        wait(1 / firerate, () => { firewaiting = false });
        mag--;
        magtext.text = magsize + "/" + mag;
        checkmag();
        spawnBean();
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
    ])
    const firelocktext = magtext.add([
        text("firelock: " + firelock),
        color(BLACK),
        pos(magtext.width + 130, 0),
        wiggle()
    ])
    const player = add([
        sprite("bean"),
        pos(center()),
        area({ shape: new Circle(vec2(0), 30) }),
        body(),
        anchor("center"),
    ])
    const pointer = add([
        sprite("bean"),
        color(0, 0, 0),
        scale(0.2),
        pos(),
        anchor("center"),
        fixed(),
    ])
    const speed = 300;
    setCursor("none");
    onKeyPress("2", () => {
        firelock = !firelock;
        firelocktext.text = "firelock: " + firelock;
    })
    onKeyPress("r", () => {
        if (!reloading && mag < magsize) {
            mag = 0;
            checkmag();
        }
    });
    onUpdate(() => {
        if ((isMouseDown() || firelock) && !firewaiting && !reloading) {
            shoot();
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
            player.move(dir.unit().scale(speed));
        }
        pointer.pos = mousePos();
    })
})
go("game");