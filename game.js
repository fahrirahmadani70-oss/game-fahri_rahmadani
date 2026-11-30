// Logika game shooter 2D: gerak, tembakan, tabrakan, level, dan tampilan Canvas.

// Ukuran area permainan dan nilai dasar gerakan, nyawa, serta kapasitas peluru.
const CANVAS_W = 600, CANVAS_H = 800;
const PLAYER_RADIUS = 16, PLAYER_HITBOX = 4, PLAYER_SPEED = 320, PLAYER_FOCUS_SPEED = 120;
const BULLET_POOL_SIZE = 400, ENEMY_BULLET_POOL_SIZE = 800, PLAYER_BULLET_POOL_SIZE = 60;
const ENEMY_RADIUS = 38;
const LEVELS = 3, PLAYER_LIVES = 5;
const BACKGROUND = '#11151b';

// Membatasi nilai, menghitung jarak kuadrat, dan mendeteksi tabrakan dua lingkaran.
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function dist2(x1, y1, x2, y2) { let dx = x1 - x2, dy = y1 - y2; return dx*dx + dy*dy; }
function circleCollide(x1, y1, r1, x2, y2, r2) { return dist2(x1, y1, x2, y2) <= (r1 + r2) * (r1 + r2); }

// Memuat gambar karakter dari folder assets untuk digambar di dalam Canvas.
const playerSprite = new Image();
playerSprite.src = 'assets/player.png';
const bossSprite = new Image();
bossSprite.src = 'assets/boss.png';

// Pool menyimpan objek peluru agar objek yang sudah tidak terpakai bisa digunakan ulang.
class Pool {
    constructor(size, factory) {
        this.items = Array.from({length: size}, factory);
        this.size = size;
        this.idx = 0;
    }
    get() {
        // Cari objek tidak aktif berikutnya; null berarti semua slot sedang dipakai.
        for (let i = 0; i < this.size; ++i) {
            let obj = this.items[this.idx];
            this.idx = (this.idx + 1) % this.size;
            if (!obj.active) return obj;
        }
        return null; // Pool habis
    }
    // Jalankan fungsi hanya untuk objek yang sedang aktif.
    forEachActive(fn) {
        for (let obj of this.items) if (obj.active) fn(obj);
    }
    // Kosongkan pool, misalnya saat mulai level baru atau bos kalah.
    deactivateAll() { for (let obj of this.items) obj.active = false; }
}

// Peluru umum yang dipakai oleh pemain maupun bos.
class Bullet {
    constructor() { this.active = false; }
    // Atur posisi, arah, ukuran, warna, dan pemilik peluru saat dipakai.
    spawn(x, y, vx, vy, r, color, isEnemy = true) {
        this.x = x; this.y = y; this.vx = vx; this.vy = vy;
        this.r = r; this.color = color; this.active = true; this.isEnemy = isEnemy;
    }
    // Gerakkan peluru berdasarkan waktu dan nonaktifkan jika sudah keluar arena.
    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        if (this.x < -40 || this.x > CANVAS_W+40 || this.y < -40 || this.y > CANVAS_H+40) this.active = false;
    }
    // Gambar peluru sebagai lingkaran dengan cahaya lembut.
    draw(ctx) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.r, 0, Math.PI*2);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.restore();
    }
}

// Pemain: gerakan, nyawa, perlindungan sesaat, dan gambar karakter.
class Player {
    constructor() {
        this.x = CANVAS_W/2; this.y = CANVAS_H-80;
        this.r = PLAYER_RADIUS; this.hitbox = PLAYER_HITBOX;
        this.lives = PLAYER_LIVES; this.invuln = 0;
        this.isFocus = false; this.shootCD = 0;
    }
    // Kembalikan pemain ke posisi awal dan pulihkan nyawanya.
    reset() {
        this.x = CANVAS_W/2; this.y = CANVAS_H-80;
        this.lives = PLAYER_LIVES; this.invuln = 0;
    }
    // Baca tombol, normalkan gerak diagonal, batasi posisi, dan kurangi waktu kebal.
    update(dt, input) {
        let spd = this.isFocus ? PLAYER_FOCUS_SPEED : PLAYER_SPEED;
        let dx = (input.right - input.left), dy = (input.down - input.up);
        if (dx || dy) {
            let len = Math.hypot(dx, dy);
            dx /= len || 1; dy /= len || 1;
        }
        this.x = clamp(this.x + dx * spd * dt, 20, CANVAS_W-20);
        this.y = clamp(this.y + dy * spd * dt, 40, CANVAS_H-20);
        if (this.invuln > 0) this.invuln -= dt;
    }
    // Gambar sprite pemain dan titik hitbox saat fokus atau sedang kebal.
    draw(ctx) {
        if (playerSprite.complete && playerSprite.naturalWidth) {
            ctx.save();
            ctx.shadowColor = '#0ff';
            ctx.shadowBlur = 12;
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(playerSprite, this.x - 34, this.y - 34, 68, 68);
            ctx.restore();
        }
        // Hitbox (jika focus)
        if (this.isFocus || this.invuln > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.hitbox, 0, Math.PI*2);
            ctx.fillStyle = this.invuln > 0 ? '#fff' : '#f0f';
            ctx.globalAlpha = 0.9;
            ctx.shadowColor = '#fff';
            ctx.shadowBlur = 8;
            ctx.fill();
            ctx.restore();
        }
    }
}

// Bos: HP, gerak kiri-kanan, sprite, dan indeks pola serangan level.
class Boss {
    constructor() { this.active = false; }
    // Siapkan bos dengan HP yang meningkat pada tiap level.
    spawn(level) {
        this.level = level;
        this.x = CANVAS_W/2; this.y = 120;
        this.r = ENEMY_RADIUS + 8*level;
        this.hpMax = 1200 + 800*level;
        this.hp = this.hpMax;
        this.timer = 0; this.patternCD = 0;
        this.active = true;
        this.moveDir = 1;
        this.patternIdx = 0;
    }
    // Bos mulai bergerak setelah jeda singkat agar pemain sempat menembak.
    update(dt) {
        // Jeda gerak awal memberi tembakan pertama waktu untuk mencapai bos.
        let moveSpeed = 40 + 40*this.level;
        if (this.timer >= 1.25) {
            this.x += Math.sin(this.timer*0.6 + this.level) * moveSpeed * dt * this.moveDir;
            if (this.x < 80 || this.x > CANVAS_W-80) this.moveDir *= -1;
        }
        this.timer += dt;
    }
    // Gambar sprite bos dan efek bayangan berwarna merah redup.
    draw(ctx) {
        if (!bossSprite.complete || !bossSprite.naturalWidth) return;
        const size = this.r * 3;
        ctx.save();
        ctx.shadowColor = '#a85c5c';
        ctx.shadowBlur = 18;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(bossSprite, this.x - size / 2, this.y - size / 2, size, size);
        ctx.restore();
    }
}

// Kondisi permainan untuk menentukan apakah sedang bermain, jeda level, kalah, atau menang.
const STATE = { PLAY:0, LEVEL_CLEAR:1, GAME_OVER:2, VICTORY:3 };

// Hubungkan Canvas dan buat objek utama yang dipakai sepanjang permainan.
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const godMode = document.body.dataset.godMode === 'true';
let player = new Player();
let boss = new Boss();
let bullets = new Pool(ENEMY_BULLET_POOL_SIZE, ()=>new Bullet());
let playerBullets = new Pool(PLAYER_BULLET_POOL_SIZE, ()=>new Bullet());
let input = {left:0,right:0,up:0,down:0,shoot:0,focus:0};
let gameState = STATE.PLAY, level = 1;
let lives = PLAYER_LIVES;
let lastTime = performance.now();

// Ambil peluru kosong dari pool lalu aktifkan dengan nilai yang diminta.
function fire(pool, x, y, vx, vy, r, color, isEnemy = true) {
    const bullet = pool.get();
    if (bullet) bullet.spawn(x, y, vx, vy, r, color, isEnemy);
}

// Ambil elemen HTML yang nilainya perlu diperbarui selama game berjalan.
const uiLevel = document.getElementById('level');
const uiLives = document.getElementById('lives');
const bossBar = document.getElementById('bossbar');
const overlay = document.getElementById('overlay');
const overlayText = document.getElementById('overlay-text');
const restartBtn = document.getElementById('restartBtn');
const continueBtn = document.getElementById('continueBtn');

// Pemetaan tombol panah/WASD, Spasi untuk menembak, dan Shift untuk fokus.
const KEY_BINDINGS = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    Space: 'shoot', ShiftLeft: 'focus', ShiftRight: 'focus'
};
// Simpan status tombol ketika ditekan dan hapus saat dilepas.
document.addEventListener('keydown', e => {
    if (KEY_BINDINGS[e.code]) input[KEY_BINDINGS[e.code]] = 1;
});
document.addEventListener('keyup', e => {
    if (KEY_BINDINGS[e.code]) input[KEY_BINDINGS[e.code]] = 0;
});

// Tombol overlay mengulang level atau melanjutkan permainan sesuai kondisi.
restartBtn.onclick = () => gameState === STATE.GAME_OVER || gameState === STATE.LEVEL_CLEAR ? retryLevel() : startGame();
continueBtn.onclick = () => continueGame();

// Siapkan level: pulihkan pemain (atau pertahankan posisinya), kosongkan peluru,
// munculkan bos, sembunyikan overlay, dan segarkan UI.
function prepareLevel(resetPlayer = true) {
    if (resetPlayer) player.reset();
    else {
        player.lives = PLAYER_LIVES;
        player.invuln = 1.2;
    }
    lives = PLAYER_LIVES;
    bullets.deactivateAll();
    playerBullets.deactivateAll();
    boss.spawn(level);
    gameState = STATE.PLAY;
    overlay.classList.add('hidden');
    restartBtn.hidden = true;
    continueBtn.hidden = true;
    updateUI();
}

// Mulai permainan dari level pertama.
function startGame() {
    level = 1;
    prepareLevel();
}

// Ulangi level saat ini dari kondisi awal.
function retryLevel() {
    prepareLevel();
}

// Lanjut ke level berikutnya, atau mulai lagi dari level pertama setelah tamat.
function continueGame() {
    if (gameState === STATE.LEVEL_CLEAR) {
        level++;
        prepareLevel(false);
    } else {
        level = 1;
        prepareLevel();
    }
}

// Perbarui teks level/nyawa dan panjang bar HP bos.
function updateUI() {
    uiLevel.textContent = `Level ${level}/${LEVELS}`;
    uiLives.textContent = godMode ? 'GOD MODE' : `Lives: ${lives}`;
    bossBar.style.width = boss.active ? `${clamp(boss.hp/boss.hpMax,0,1)*100}%` : '0%';
}

// Loop utama: hitung waktu, perbarui objek, gambar frame, lalu jadwalkan frame berikutnya.
function gameLoop(now) {
    let dt = Math.min((now - lastTime) / 1000, 0.045); // delta time capped
    lastTime = now;
    // Bersihkan canvas dengan warna latar tetap.
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0,0,CANVAS_W,CANVAS_H);
    if (gameState === STATE.PLAY) {
        // Perbarui gerakan dan tembakan pemain.
        player.isFocus = !!input.focus;
        player.update(dt, input);
        // Pemain menembak manual selama Spasi ditekan
        player.shootCD -= dt;
        if (player.shootCD <= 0 && input.shoot) {
            fire(playerBullets, player.x, player.y-PLAYER_RADIUS-4, 0, -520, 5, '#fff', false);
            player.shootCD = player.isFocus ? 0.13 : 0.09;
        }
        // Gerakkan peluru pemain dan kurangi HP bos jika terkena.
        playerBullets.forEachActive(b=>{
            b.update(dt);
            // Cek tabrak bos
            if (boss.active && circleCollide(b.x, b.y, b.r, boss.x, boss.y, boss.r)) {
                boss.hp -= 18;
                b.active = false;
                if (boss.hp <= 0) boss.hp = 0;
            }
        });
        // Gerakkan bos dan keluarkan pola tembakan sesuai level.
        if (boss.active) {
            boss.update(dt);
            bossPattern(level, boss, dt, player);
        }
        // Gerakkan peluru bos dan kurangi nyawa saat pemain terkena.
        bullets.forEachActive(b=>{
            b.update(dt);
            // Cek tabrak pemain
            if (!godMode && b.isEnemy && player.invuln <= 0 && circleCollide(b.x, b.y, b.r, player.x, player.y, player.hitbox)) {
                b.active = false;
                player.lives--;
                lives = player.lives;
                player.invuln = 1.2;
                if (lives <= 0) {
                    gameState = STATE.GAME_OVER;
                    showOverlay('KALAH', 'retry');
                }
            }
        });
        // Saat HP bos habis, kosongkan peluru dan tampilkan hasil level/permainan.
        if (boss.active && boss.hp <= 0) {
            boss.active = false;
            bullets.deactivateAll();
            if (level < LEVELS) {
                gameState = STATE.LEVEL_CLEAR;
                showOverlay(`LEVEL ${level} SELESAI`, 'level-clear');
            } else {
                gameState = STATE.VICTORY;
                showOverlay('SELAMAT, KAMU MENANG!', 'victory');
            }
        }
        updateUI();
        player.draw(ctx);
        boss.active && boss.draw(ctx);
        playerBullets.forEachActive(b=>b.draw(ctx));
        bullets.forEachActive(b=>b.draw(ctx));
    } else if (gameState === STATE.LEVEL_CLEAR) {
        player.draw(ctx);
        playerBullets.forEachActive(b=>b.draw(ctx));
    }
    requestAnimationFrame(gameLoop);
}

// Tampilkan pesan dan atur tombol yang tersedia pada overlay.
function showOverlay(text, type) {
    overlay.classList.remove('hidden');
    overlayText.textContent = text;
    restartBtn.hidden = type !== 'retry' && type !== 'level-clear' && type !== 'victory';
    continueBtn.hidden = type !== 'level-clear' && type !== 'victory';
}

// Pola tembakan berbeda untuk tiap level; sudut trigonometri menentukan arah peluru.
function bossPattern(level, boss, dt, player) {
    boss.patternCD -= dt;
    let t = boss.timer;
    if (level === 1) {
        // Level 1: spiral ganda, kipas membidik, lalu rentetan tiga peluru.
        let phase = t % 7;
        if (phase < 2.8) {
            if (boss.patternCD <= 0) {
                let angle = t * 2.6;
                fire(bullets, boss.x, boss.y, Math.cos(angle)*150, Math.sin(angle)*150, 8, '#ff3030');
                fire(bullets, boss.x, boss.y, Math.cos(-angle)*150, Math.sin(-angle)*150, 8, '#ff6060');
                boss.patternCD = 0.1;
            }
        } else if (phase < 4.9) {
            // Kipas tujuh peluru diarahkan ke posisi pemain saat ditembakkan.
            if (boss.patternCD <= 0) {
                let angle = Math.atan2(player.y - boss.y, player.x - boss.x);
                for (let i = -3; i <= 3; ++i) {
                    let a = angle + i*0.18;
                    fire(bullets, boss.x, boss.y, Math.cos(a)*210, Math.sin(a)*210, 7, '#ff3030');
                }
                boss.patternCD = 0.65;
            }
        } else {
            // Rentetan tiga peluru cepat membidik posisi pemain.
            if (boss.patternCD <= 0) {
                let angle = Math.atan2(player.y - boss.y, player.x - boss.x);
                for (let i = -1; i <= 1; ++i) {
                    let a = angle + i*0.12;
                    fire(bullets, boss.x, boss.y, Math.cos(a)*270, Math.sin(a)*270, 6, '#ff6060');
                }
                boss.patternCD = 0.5;
            }
        }
    } else if (level === 2) {
        // Level 2: spiral lebih rapat, nova besar, dan rentetan bidikan.
        if (boss.patternIdx === 0) {
            // Dua spiral berputar dengan arah berlawanan.
            if (boss.patternCD <= 0) {
                let a1 = t*3, a2 = -t*3;
                fire(bullets, boss.x, boss.y, Math.cos(a1)*155, Math.sin(a1)*155, 8, '#ff3030');
                fire(bullets, boss.x, boss.y, Math.cos(a2)*155, Math.sin(a2)*155, 8, '#ff6060');
                boss.patternCD = 0.05;
                if (t % 4 > 2.2) boss.patternIdx = 1;
            }
        } else if (boss.patternIdx === 1) {
            // Nova: 20 peluru lebih cepat menyebar mengelilingi bos.
            if (boss.patternCD <= 0) {
                for (let i = 0; i < 20; ++i) {
                    let a = (Math.PI*2/20)*i + t*0.25;
                    fire(bullets, boss.x, boss.y, Math.cos(a)*210, Math.sin(a)*210, 7, '#ff3030');
                }
                boss.patternCD = 1;
                if (t % 4 < 1.2) boss.patternIdx = 2;
            }
        } else {
            // Rentetan lima peluru cepat diarahkan ke pemain.
            if (boss.patternCD <= 0) {
                let dx = player.x - boss.x, dy = player.y - boss.y;
                let ang = Math.atan2(dy, dx);
                for (let i = -2; i <= 2; ++i) {
                    let a = ang + i*0.1;
                    fire(bullets, boss.x, boss.y, Math.cos(a)*285, Math.sin(a)*285, 6, '#ff6060');
                }
                boss.patternCD = 0.2;
                if (t % 4 > 3.2) boss.patternIdx = 0;
            }
        }
    } else if (level === 3) {
        // Level 3: pola bunga rapat, hujan lebar, dan spiral silang cepat.
        if (boss.patternIdx === 0) {
            // Bunga: sepuluh arah dengan kecepatan yang berubah-ubah.
            if (boss.patternCD <= 0) {
                for (let i = 0; i < 10; ++i) {
                    let a = (Math.PI*2/10)*i + Math.sin(t*2)*0.5;
                    let r = 210 + Math.sin(t*3+i)*70;
                    fire(bullets, boss.x, boss.y, Math.cos(a)*r, Math.sin(a)*r, 7, '#ff3030');
                }
                boss.patternCD = 0.15;
                if (t % 5 > 2.2) boss.patternIdx = 1;
            }
        } else if (boss.patternIdx === 1) {
            // Hujan: barisan lebih lebar dan lebih cepat dengan posisi bergeser.
            if (boss.patternCD <= 0) {
                for (let i = 0; i < 14; ++i) {
                    let x = 40 + i*40 + Math.sin(t*2+i)*18;
                    fire(bullets, x, boss.y+boss.r, 0, 370, 6, '#ff6060');
                }
                boss.patternCD = 0.28;
                if (t % 5 < 1.2) boss.patternIdx = 2;
            }
        } else {
            // Spiral silang: enam arah berputar dengan interval pendek.
            if (boss.patternCD <= 0) {
                for (let i = 0; i < 6; ++i) {
                    let a = t*3 + i*Math.PI/3;
                    fire(bullets, boss.x, boss.y, Math.cos(a)*260, Math.sin(a)*260, 8, '#ff3030');
                }
                boss.patternCD = 0.075;
                if (t % 5 > 4.2) boss.patternIdx = 0;
            }
        }
    }
}

// Mulai dari level pertama dan jalankan frame Canvas terus-menerus.
startGame();
requestAnimationFrame(gameLoop);
