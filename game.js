// キャンバスとコンテキストの取得
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const GAME_WIDTH = canvas.width;
const GAME_HEIGHT = canvas.height;

// ゲーム状態
let gameState = 'playing';
let cameraX = 0;
let frameCount = 0;
let score = 0;
let distanceTraveled = 0;

// ヒーローオブジェクト
const hero = {
    x: 100,
    y: 300,
    width: 32,
    height: 64,
    vx: 0,
    vy: 0,
    onGround: false,
    jumpCount: 0,
    maxJumps: 2,
    hp: 100,
    maxHp: 100,
    energy: 100,
    maxEnergy: 100,
    isShielding: false,
    shieldStartTime: 0,
    isBoosting: false,
    boostTime: 0,
    invulnerable: false
};

// 物理定数
const GRAVITY = 0.6;
const JUMP_POWER = -12;
const MOVE_SPEED = 4;
const BOOST_SPEED = 15;
const FRICTION = 0.8;

// キー入力
const keys = {};
document.addEventListener('keydown', (e) => {
    keys[e.key] = true;
    
    // ゲームオーバー時のリスタート
    if (gameState === 'gameover' && (e.key === 'r' || e.key === 'R' || e.key === 'Enter')) {
        restartGame();
        return;
    }
    
    handleKeyPress(e);
});
document.addEventListener('keyup', (e) => {
    keys[e.key] = false;
});

// 地形プラットフォーム
const platforms = [
    { x: 0, y: 500, width: 2000, height: 40 },
    { x: 300, y: 400, width: 200, height: 20 },
    { x: 600, y: 300, width: 150, height: 20 },
    { x: 900, y: 400, width: 200, height: 20 },
    { x: 1200, y: 350, width: 180, height: 20 },
    { x: 1500, y: 450, width: 250, height: 20 }
];

// プラットフォーム生成関連
let lastPlatformX = 1750; // 最後のプラットフォームのX座標
const PLATFORM_GENERATION_DISTANCE = 300; // プラットフォーム生成間隔
const PLATFORM_CLEANUP_DISTANCE = 800; // プラットフォーム削除距離

// バリアプラットフォーム
const barrierPlatforms = [];
const MAX_BARRIER_PLATFORMS = 3;

// 敵と弾
const enemies = [];
const projectiles = [];

// 敵スポーン
function spawnEnemies() {
    enemies.push({
        x: 500,
        y: 360,
        width: 40,
        height: 40,
        vx: -1,
        hp: 3,
        type: 'normal',
        shootTimer: 0
    });
    
    enemies.push({
        x: 800,
        y: 260,
        width: 40,
        height: 40,
        vx: 0,
        hp: 5,
        type: 'shooter',
        shootTimer: 0
    });

    enemies.push({
        x: 1100,
        y: 360,
        width: 50,
        height: 50,
        vx: -0.5,
        hp: 10,
        type: 'reflect',
        shootTimer: 0
    });
}

spawnEnemies();

// キー押下処理
function handleKeyPress(e) {
    if (gameState !== 'playing') return;

    // ジャンプ（SpaceキーまたはArrowUp）
    if ((e.key === ' ' || e.key === 'ArrowUp') && hero.jumpCount < hero.maxJumps) {
        hero.vy = JUMP_POWER;
        hero.jumpCount++;
        hero.onGround = false;
    }

    // バリア・ブースト
    if (e.key === 'd' || e.key === 'D') {
        if (hero.energy >= 30 && !hero.isBoosting) {
            hero.isBoosting = true;
            hero.boostTime = 20;
            hero.energy -= 30;
            hero.invulnerable = true;
            
            const direction = keys['ArrowLeft'] ? -1 : 1;
            hero.vx = BOOST_SPEED * direction;
        }
    }

    // バリアプラットフォーム
    if (e.key === 'Control' && !hero.onGround) {
        if (hero.energy >= 20 && barrierPlatforms.length < MAX_BARRIER_PLATFORMS) {
            let offsetX = 0;
            let offsetY = 50;
            
            if (keys['ArrowLeft']) offsetX = -60;
            if (keys['ArrowRight']) offsetX = 60;
            if (keys['ArrowUp']) offsetY = -60;
            if (keys['ArrowDown']) offsetY = 60;

            barrierPlatforms.push({
                x: hero.x + offsetX,
                y: hero.y + hero.height + offsetY,
                width: 80,
                height: 10,
                lifetime: 180
            });
            hero.energy -= 20;
        }
    }
}

// 更新処理
function update() {
    if (gameState !== 'playing') return;

    frameCount++;

    // 移動入力
    if (keys['ArrowLeft'] && !hero.isBoosting) {
        hero.vx = -MOVE_SPEED;
    } else if (keys['ArrowRight'] && !hero.isBoosting) {
        hero.vx = MOVE_SPEED;
    } else if (!hero.isBoosting) {
        hero.vx *= FRICTION;
    }

    // バリア展開とエネルギー管理
    if (keys['Shift'] && hero.energy > 0) {
        hero.isShielding = true;
        hero.energy -= 0.5; // バリア中はエネルギー消費
    } else {
        hero.isShielding = false;
    }

    // エネルギーが0になったらバリア強制解除
    if (hero.energy <= 0) {
        hero.isShielding = false;
        hero.energy = 0;
    }

    // ブースト処理
    if (hero.isBoosting) {
        hero.boostTime--;
        if (hero.boostTime <= 0) {
            hero.isBoosting = false;
            hero.invulnerable = false;
            hero.vx *= 0.3;
        }
    }

    // 重力
    if (!hero.onGround) {
        hero.vy += GRAVITY;
    }

    // 位置更新
    hero.x += hero.vx;
    hero.y += hero.vy;

    // スコア更新（進行距離）
    const newDistance = Math.max(0, Math.floor(hero.x / 10));
    if (newDistance > distanceTraveled) {
        score += (newDistance - distanceTraveled);
        distanceTraveled = newDistance;
    }

    // プラットフォーム生成
    generatePlatforms();

    // プラットフォーム削除
    cleanupPlatforms();

    // 敵生成
    generateEnemies();

    // 地形衝突
    hero.onGround = false;
    for (const platform of platforms) {
        if (checkCollision(hero, platform)) {
            if (hero.vy > 0 && hero.y + hero.height - hero.vy < platform.y + 10) {
                hero.y = platform.y - hero.height;
                hero.vy = 0;
                hero.onGround = true;
                hero.jumpCount = 0;
            }
        }
    }

    // バリアプラットフォーム衝突
    for (const bp of barrierPlatforms) {
        if (checkCollision(hero, bp)) {
            if (hero.vy > 0 && hero.y + hero.height - hero.vy < bp.y + 5) {
                hero.y = bp.y - hero.height;
                hero.vy = 0;
                hero.onGround = true;
                hero.jumpCount = 0;
            }
        }
    }

    // バリアプラットフォームのライフタイム
    for (let i = barrierPlatforms.length - 1; i >= 0; i--) {
        barrierPlatforms[i].lifetime--;
        if (barrierPlatforms[i].lifetime <= 0) {
            barrierPlatforms.splice(i, 1);
        }
    }

    // 画面外チェック
    if (hero.y > GAME_HEIGHT) {
        hero.hp = 0;
    }

    // エネルギー自然回復（バリア中は回復しない）
    if (hero.energy < hero.maxEnergy && !hero.isShielding) {
        hero.energy += 0.2;
    }

    // 敵の更新
    updateEnemies();

    // 弾の更新
    updateProjectiles();

    // カメラ
    cameraX = hero.x - GAME_WIDTH / 3;
    if (cameraX < 0) cameraX = 0;

    // HP/ENチェック
    if (hero.hp <= 0) {
        gameOver();
    }

    hero.hp = Math.max(0, Math.min(hero.maxHp, hero.hp));
    hero.energy = Math.max(0, Math.min(hero.maxEnergy, hero.energy));

    updateHUD();
}

// プラットフォーム生成
function generatePlatforms() {
    // ヒーローが進んだら新しいプラットフォームを生成
    while (lastPlatformX < hero.x + GAME_WIDTH + PLATFORM_GENERATION_DISTANCE) {
        const platformCount = Math.random() > 0.3 ? 1 : 2; // 1-2個のプラットフォームを生成
        
        for (let i = 0; i < platformCount; i++) {
            const width = 100 + Math.random() * 200;
            const height = 15 + Math.random() * 10;
            const x = lastPlatformX + 150 + Math.random() * 200;
            const y = 200 + Math.random() * 250;
            
            platforms.push({
                x: x,
                y: y,
                width: width,
                height: height
            });
            
            lastPlatformX = x + width;
        }
        
        // 地面プラットフォームも延長
        const groundWidth = 500 + Math.random() * 1000;
        platforms.push({
            x: lastPlatformX,
            y: 500,
            width: groundWidth,
            height: 40
        });
        
        lastPlatformX += groundWidth;
    }
}

// プラットフォーム削除
function cleanupPlatforms() {
    for (let i = platforms.length - 1; i >= 0; i--) {
        const platform = platforms[i];
        // ヒーローより十分後ろにあるプラットフォームを削除
        if (platform.x + platform.width < hero.x - PLATFORM_CLEANUP_DISTANCE) {
            platforms.splice(i, 1);
        }
    }
}

// 敵生成
function generateEnemies() {
    // 一定確率で新しい敵を生成
    if (Math.random() < 0.005 && enemies.length < 10) {
        const enemyX = hero.x + GAME_WIDTH + Math.random() * 200;
        let enemyY = 460;
        
        // 適切なプラットフォームを見つける
        for (const platform of platforms) {
            if (enemyX >= platform.x && enemyX <= platform.x + platform.width) {
                enemyY = platform.y - 40;
                break;
            }
        }
        
        const enemyTypes = ['normal', 'shooter', 'reflect'];
        const type = enemyTypes[Math.floor(Math.random() * enemyTypes.length)];
        
        let hp, vx;
        switch (type) {
            case 'normal':
                hp = 3;
                vx = -1 - Math.random();
                break;
            case 'shooter':
                hp = 5;
                vx = 0;
                break;
            case 'reflect':
                hp = 10;
                vx = -0.5;
                break;
        }
        
        enemies.push({
            x: enemyX,
            y: enemyY,
            width: type === 'reflect' ? 50 : 40,
            height: type === 'reflect' ? 50 : 40,
            vx: vx,
            hp: hp,
            type: type,
            shootTimer: Math.random() * 60
        });
    }
    
    // 画面外の敵を削除
    for (let i = enemies.length - 1; i >= 0; i--) {
        const enemy = enemies[i];
        if (enemy.x + enemy.width < hero.x - PLATFORM_CLEANUP_DISTANCE) {
            enemies.splice(i, 1);
        }
    }
}

// 敵の更新
function updateEnemies() {
    for (let i = enemies.length - 1; i >= 0; i--) {
        const enemy = enemies[i];
        
        // 移動
        enemy.x += enemy.vx;

        // 地形衝突チェック(簡易)
        let enemyOnGround = false;
        for (const platform of platforms) {
            if (enemy.x + enemy.width > platform.x && 
                enemy.x < platform.x + platform.width &&
                enemy.y + enemy.height >= platform.y && 
                enemy.y + enemy.height <= platform.y + platform.height) {
                enemyOnGround = true;
                break;
            }
        }

        // 射撃
        enemy.shootTimer++;
        if (enemy.type === 'shooter' && enemy.shootTimer > 120) {
            enemy.shootTimer = 0;
            projectiles.push({
                x: enemy.x,
                y: enemy.y + enemy.height / 2,
                vx: -4,
                vy: 0,
                width: 8,
                height: 8,
                fromEnemy: true,
                canReflect: true
            });
        }

        if (enemy.type === 'reflect' && enemy.shootTimer > 90) {
            enemy.shootTimer = 0;
            projectiles.push({
                x: enemy.x,
                y: enemy.y + enemy.height / 2,
                vx: -5,
                vy: 0,
                width: 10,
                height: 10,
                fromEnemy: true,
                canReflect: true
            });
        }

        // ヒーローとの衝突
        if (checkCollision(hero, enemy)) {
            if (hero.isBoosting) {
                enemy.hp -= 5;
                enemy.vx = hero.vx > 0 ? 10 : -10;
            } else if (!hero.isShielding && !hero.invulnerable) {
                hero.hp -= 10;
                hero.invulnerable = true;
                setTimeout(() => hero.invulnerable = false, 1000);
            }
        }

        // HPチェック
        if (enemy.hp <= 0) {
            enemies.splice(i, 1);
            hero.energy += 20;
        }
    }
}

// 弾の更新
function updateProjectiles() {
    for (let i = projectiles.length - 1; i >= 0; i--) {
        const proj = projectiles[i];
        proj.x += proj.vx;
        proj.y += proj.vy;

        // 画面外
        if (proj.x < -50 || proj.x > cameraX + GAME_WIDTH + 50 || 
            proj.y < -50 || proj.y > GAME_HEIGHT + 50) {
            projectiles.splice(i, 1);
            continue;
        }

        // ヒーローとの衝突
        if (proj.fromEnemy && checkCollision(hero, proj)) {
            if (hero.isShielding && proj.canReflect) {
                // リフレクト判定（タイミング）
                const reflectWindow = Date.now() - hero.shieldStartTime;
                if (reflectWindow < 200 || keys['Shift']) {
                    proj.vx *= -1.5;
                    proj.vy *= -1.5;
                    proj.fromEnemy = false;
                    hero.energy += 5;
                    projectiles.splice(i, 1);
                    projectiles.push(proj);
                } else {
                    projectiles.splice(i, 1);
                }
            } else if (!hero.invulnerable) {
                hero.hp -= 5;
                projectiles.splice(i, 1);
                hero.invulnerable = true;
                setTimeout(() => hero.invulnerable = false, 500);
            }
        }

        // 敵との衝突（反射された弾）
        if (!proj.fromEnemy) {
            for (let j = enemies.length - 1; j >= 0; j--) {
                const enemy = enemies[j];
                if (checkCollision(proj, enemy)) {
                    enemy.hp -= 2;
                    projectiles.splice(i, 1);
                    break;
                }
            }
        }
    }

    // シールド開始時刻の記録
    if (hero.isShielding && !keys['Shift']) {
        hero.shieldStartTime = Date.now();
    }
}

// 衝突判定
function checkCollision(a, b) {
    return a.x < b.x + b.width &&
           a.x + a.width > b.x &&
           a.y < b.y + b.height &&
           a.y + a.height > b.y;
}

// ゲームオーバー
function gameOver() {
    gameState = 'gameover';
    
    // 最終スコアをHTMLに表示
    document.getElementById('finalScore').textContent = score;
    document.getElementById('finalDistance').textContent = distanceTraveled + 'm';
    document.getElementById('gameOver').style.display = 'block';
}

// ゲームリスタート機能
function restartGame() {
    // ゲーム状態をリセット
    gameState = 'playing';
    cameraX = 0;
    frameCount = 0;
    score = 0;
    distanceTraveled = 0;
    
    // ヒーローをリセット
    hero.x = 100;
    hero.y = 300;
    hero.vx = 0;
    hero.vy = 0;
    hero.onGround = false;
    hero.jumpCount = 0;
    hero.hp = hero.maxHp;
    hero.energy = hero.maxEnergy;
    hero.isShielding = false;
    hero.shieldStartTime = 0;
    hero.isBoosting = false;
    hero.boostTime = 0;
    hero.invulnerable = false;
    
    // プラットフォームをリセット
    platforms.length = 0;
    platforms.push(
        { x: 0, y: 500, width: 2000, height: 40 },
        { x: 300, y: 400, width: 200, height: 20 },
        { x: 600, y: 300, width: 150, height: 20 },
        { x: 900, y: 400, width: 200, height: 20 },
        { x: 1200, y: 350, width: 180, height: 20 },
        { x: 1500, y: 450, width: 250, height: 20 }
    );
    lastPlatformX = 1750;
    
    // バリアプラットフォームをクリア
    barrierPlatforms.length = 0;
    
    // 敵と弾をクリア
    enemies.length = 0;
    projectiles.length = 0;
    
    // 初期敵を再スポーン
    spawnEnemies();
    
    // ゲームオーバー画面を隠す
    document.getElementById('gameOver').style.display = 'none';
}

// HUD更新
function updateHUD() {
    const hpPercent = (hero.hp / hero.maxHp) * 100;
    const enPercent = (hero.energy / hero.maxEnergy) * 100;

    // DOM要素が存在する場合のみ更新
    const healthBar = document.getElementById('healthBar');
    const energyBar = document.getElementById('energyBar');
    const hpLabel = document.getElementById('hpLabel');
    const enLabel = document.getElementById('enLabel');
    const scoreLabel = document.getElementById('scoreLabel');
    const distanceLabel = document.getElementById('distanceLabel');
    
    if (healthBar) healthBar.style.width = hpPercent + '%';
    if (energyBar) energyBar.style.width = enPercent + '%';
    if (hpLabel) hpLabel.textContent = `HP: ${Math.floor(hero.hp)}/${hero.maxHp}`;
    if (enLabel) enLabel.textContent = `EN: ${Math.floor(hero.energy)}/${hero.maxEnergy}`;
    if (scoreLabel) scoreLabel.textContent = `スコア: ${score}`;
    if (distanceLabel) distanceLabel.textContent = `距離: ${distanceTraveled}m`;
}

// HPゲージ描画関数
function drawHPGauge() {
    ctx.save();
    
    // ゲージの位置とサイズ
    const gaugeX = 20;
    const gaugeY = 20;
    const gaugeWidth = 200;
    const gaugeHeight = 25;
    const borderWidth = 2;
    
    const hpPercent = Math.max(0, Math.min(100, (hero.hp / hero.maxHp) * 100));
    
    // ゲージの色を体力に応じて変更
    let barColor;
    if (hpPercent > 60) {
        barColor = '#4ade80'; // 緑
    } else if (hpPercent > 30) {
        barColor = '#fbbf24'; // 黄
    } else {
        barColor = '#ef4444'; // 赤
    }
    
    // 背景描画
    ctx.fillStyle = '#374151';
    ctx.fillRect(gaugeX - borderWidth, gaugeY - borderWidth, 
                 gaugeWidth + borderWidth * 2, gaugeHeight + borderWidth * 2);
    
    // 枠線
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = borderWidth;
    ctx.strokeRect(gaugeX - borderWidth, gaugeY - borderWidth, 
                   gaugeWidth + borderWidth * 2, gaugeHeight + borderWidth * 2);
    
    // HPバー
    const currentWidth = (gaugeWidth * hpPercent) / 100;
    ctx.fillStyle = barColor;
    ctx.fillRect(gaugeX, gaugeY, currentWidth, gaugeHeight);
    
    // HPテキスト
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.lineWidth = 1;
    
    const textX = gaugeX + gaugeWidth / 2;
    const textY = gaugeY + gaugeHeight / 2;
    const hpText = `${Math.floor(hero.hp)} / ${hero.maxHp}`;
    
    ctx.strokeText(hpText, textX, textY);
    ctx.fillText(hpText, textX, textY);
    
    // ラベル
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px Arial';
    ctx.textAlign = 'left';
    ctx.fillText('HP', gaugeX, gaugeY - 8);
    
    ctx.restore();
}

// スコア描画関数
function drawScore() {
    ctx.save();
    
    // スコアの位置
    const scoreX = GAME_WIDTH - 20;
    const scoreY = 30;
    
    // スコア背景
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(scoreX - 150, scoreY - 25, 140, 35);
    
    // スコアテキスト
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px Arial';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.lineWidth = 1;
    
    const scoreText = `スコア: ${score}`;
    ctx.strokeText(scoreText, scoreX - 10, scoreY - 7);
    ctx.fillText(scoreText, scoreX - 10, scoreY - 7);
    
    // 距離表示
    ctx.font = 'bold 12px Arial';
    const distanceText = `距離: ${distanceTraveled}m`;
    ctx.strokeText(distanceText, scoreX - 10, scoreY + 8);
    ctx.fillText(distanceText, scoreX - 10, scoreY + 8);
    
    ctx.restore();
}

// 描画処理
function draw() {
    ctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // 背景
    drawBackground();

    ctx.save();
    ctx.translate(-cameraX, 0);

    // 地形
    ctx.fillStyle = '#555';
    for (const platform of platforms) {
        ctx.fillRect(platform.x, platform.y, platform.width, platform.height);
        ctx.strokeStyle = '#777';
        ctx.lineWidth = 2;
        ctx.strokeRect(platform.x, platform.y, platform.width, platform.height);
    }

    // バリアプラットフォーム
    for (const bp of barrierPlatforms) {
        const alpha = bp.lifetime / 180;
        ctx.fillStyle = `rgba(0, 212, 255, ${alpha * 0.5})`;
        ctx.fillRect(bp.x, bp.y, bp.width, bp.height);
        ctx.strokeStyle = `rgba(0, 255, 255, ${alpha})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(bp.x, bp.y, bp.width, bp.height);
    }

    // ヒーロー
    drawHero();

    // 敵
    for (const enemy of enemies) {
        if (enemy.type === 'normal') {
            ctx.fillStyle = '#ff4757';
        } else if (enemy.type === 'shooter') {
            ctx.fillStyle = '#ffa502';
        } else if (enemy.type === 'reflect') {
            ctx.fillStyle = '#a29bfe';
        }
        ctx.fillRect(enemy.x, enemy.y, enemy.width, enemy.height);
        
        // HPバー
        ctx.fillStyle = 'red';
        ctx.fillRect(enemy.x, enemy.y - 10, enemy.width, 4);
        ctx.fillStyle = 'lime';
        ctx.fillRect(enemy.x, enemy.y - 10, enemy.width * (enemy.hp / 10), 4);
    }

    // 弾
    for (const proj of projectiles) {
        ctx.fillStyle = proj.fromEnemy ? '#ff6348' : '#00d4ff';
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, proj.width / 2, 0, Math.PI * 2);
        ctx.fill();
        
        if (!proj.fromEnemy) {
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.stroke();
        }
    }

    ctx.restore();
    
    // UI描画
    drawHPGauge();
    drawScore();
}

// 背景描画
function drawBackground() {
    const gradient = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
    gradient.addColorStop(0, '#0f0f1e');
    gradient.addColorStop(1, '#1a1a3e');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // 星
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    for (let i = 0; i < 50; i++) {
        const x = (i * 123 + cameraX * 0.1) % GAME_WIDTH;
        const y = (i * 456) % GAME_HEIGHT;
        ctx.fillRect(x, y, 2, 2);
    }
}

// ヒーロー描画
function drawHero() {
    // 無敵時の点滅
    if (hero.invulnerable && Math.floor(frameCount / 5) % 2 === 0) {
        ctx.globalAlpha = 0.5;
    }

    // 本体
    ctx.fillStyle = hero.isBoosting ? '#00ff88' : '#0080ff';
    ctx.fillRect(hero.x, hero.y, hero.width, hero.height);
    
    // 目
    ctx.fillStyle = '#fff';
    ctx.fillRect(hero.x + 8, hero.y + 15, 6, 6);
    ctx.fillRect(hero.x + 18, hero.y + 15, 6, 6);

    ctx.globalAlpha = 1;

    // バリアエフェクト
    if (hero.isShielding) {
        const radius = 45;
        ctx.strokeStyle = '#00d4ff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(hero.x + hero.width / 2, hero.y + hero.height / 2, radius, 0, Math.PI * 2);
        ctx.stroke();

        // 内側のオーラ
        ctx.strokeStyle = 'rgba(0, 255, 255, 0.3)';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(hero.x + hero.width / 2, hero.y + hero.height / 2, radius - 5, 0, Math.PI * 2);
        ctx.stroke();
    }

    // ブーストエフェクト
    if (hero.isBoosting) {
        for (let i = 0; i < 5; i++) {
            ctx.fillStyle = `rgba(0, 255, 136, ${0.5 - i * 0.1})`;
            ctx.fillRect(hero.x - i * 15, hero.y, 10, hero.height);
        }
    }
}

// ゲームオーバー
function gameOver() {
    gameState = 'gameover';
    
    // 最終スコアをHTMLに表示
    document.getElementById('finalScore').textContent = score;
    document.getElementById('finalDistance').textContent = distanceTraveled + 'm';
    document.getElementById('gameOver').style.display = 'block';
}

// ゲームリスタート機能
function restartGame() {
    // ゲーム状態をリセット
    gameState = 'playing';
    cameraX = 0;
    frameCount = 0;
    score = 0;
    distanceTraveled = 0;
    
    // ヒーローをリセット
    hero.x = 100;
    hero.y = 300;
    hero.vx = 0;
    hero.vy = 0;
    hero.onGround = false;
    hero.jumpCount = 0;
    hero.hp = hero.maxHp;
    hero.energy = hero.maxEnergy;
    hero.isShielding = false;
    hero.shieldStartTime = 0;
    hero.isBoosting = false;
    hero.boostTime = 0;
    hero.invulnerable = false;
    
    // プラットフォームをリセット
    platforms.length = 0;
    platforms.push(
        { x: 0, y: 500, width: 2000, height: 40 },
        { x: 300, y: 400, width: 200, height: 20 },
        { x: 600, y: 300, width: 150, height: 20 },
        { x: 900, y: 400, width: 200, height: 20 },
        { x: 1200, y: 350, width: 180, height: 20 },
        { x: 1500, y: 450, width: 250, height: 20 }
    );
    lastPlatformX = 1750;
    
    // バリアプラットフォームをクリア
    barrierPlatforms.length = 0;
    
    // 敵と弾をクリア
    enemies.length = 0;
    projectiles.length = 0;
    
    // 初期敵を再スポーン
    spawnEnemies();
    
    // ゲームオーバー画面を隠す
    document.getElementById('gameOver').style.display = 'none';
}

// キー入力にリスタート機能を追加
document.addEventListener('keydown', (e) => {
    if (gameState === 'gameover' && (e.key === 'r' || e.key === 'R' || e.key === 'Enter')) {
        restartGame();
    }
});

// ゲームループ
function gameLoop() {
    if (gameState === 'playing') {
        update();
    }
    draw();
    requestAnimationFrame(gameLoop);
}

// ゲーム開始
gameLoop();