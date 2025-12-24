import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { loadAssets, assets } from './assets.js';
import { InputHandler } from './input.js';
import { Player } from './player.js';
import { MeleeEnemy, HeavyEnemy, RangedEnemy, BossEnemy } from './enemy.js';
import { ParticleSystem } from './particles.js';
import { Gem } from './gem.js';
import { initAudio } from './audio.js';
import { UPGRADES } from './config.js';

// --- THREE.JS SETUP ---
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.toneMapping = THREE.ReinhardToneMapping; // Better for bloom
document.getElementById('game-container').appendChild(renderer.domElement);

// Post-processing setup
const renderScene = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.6,  // Bloom Strength
    0.4,  // Radius
    0.85  // Threshold (Only items with emissive > 0.85 will glow)
);
const composer = new EffectComposer(renderer);
composer.addPass(renderScene);
composer.addPass(bloomPass);

// Lighting
const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
scene.add(ambientLight);
const directionalLight = new THREE.DirectionalLight(0xffffff, 0.7);
directionalLight.position.set(5, 10, 7.5);
scene.add(directionalLight);

// Ground Plane (for background and mouse raycasting)
const groundGeometry = new THREE.PlaneGeometry(600, 600);
const groundMaterial = new THREE.MeshBasicMaterial({ visible: false }); // Invisible for physics/mouse
const groundPlane = new THREE.Mesh(groundGeometry, groundMaterial);
groundPlane.rotation.x = -Math.PI / 2;
scene.add(groundPlane);

// Background Image (As a plane further down)
const bgGeometry = new THREE.PlaneGeometry(900, 900);
const bgMaterial = new THREE.MeshStandardMaterial({ 
    roughness: 0.8,
    metalness: 0.2,
    color: 0xffffff, // Max brightness
    emissive: 0x222222 // Stronger constant visibility
});
const bgPlane = new THREE.Mesh(bgGeometry, bgMaterial);
bgPlane.rotation.x = -Math.PI / 2;
bgPlane.position.y = -2; // Slightly below floor
scene.add(bgPlane);

// Raycaster for mouse
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

// Game State
let lastTime = 0;
let player = null;
const input = new InputHandler();
let enemies = [];
let gems = [];
let projectiles = [];
let enemyProjectiles = [];
const particleSystem = new ParticleSystem(scene);
let score = 0;
let isGameOver = false;
let isPaused = false;
let totalTime = 0;
let gameTimer = 240; // 4 minutes in seconds
let bossSpawned = false;
let spawnTimer = 0;
let spawnInterval = 3.0;

// FPS Counter
let frameCount = 0;
let lastFpsTime = 0;
const fpsDisplay = document.createElement('div');
fpsDisplay.style.position = 'absolute';
fpsDisplay.style.bottom = '10px';
fpsDisplay.style.left = '10px';
fpsDisplay.style.color = '#00ff00';
fpsDisplay.style.fontFamily = 'monospace';
fpsDisplay.style.fontSize = '12px';
fpsDisplay.style.zIndex = '1000';
document.getElementById('ui-layer').appendChild(fpsDisplay);

// UI Elements
const loadingScreen = document.getElementById('loading-screen');
const startScreen = document.getElementById('start-screen');
const btnStart = document.getElementById('btn-start');
const hpBar = document.getElementById('hp-bar');
const hpText = document.getElementById('hp-text');
const xpBar = document.getElementById('xp-bar');
const levelIndicator = document.getElementById('level-indicator');
const scoreDisplay = document.getElementById('score');
const timeDisplay = document.getElementById('time-display');
const upgradeMenu = document.getElementById('upgrade-menu');
const cardsContainer = document.getElementById('cards-container');
const pauseMenu = document.getElementById('pause-menu');
const gameOverScreen = document.getElementById('game-over-screen');

async function start() {
    try {
        await loadAssets();
        
        // Tiling the background texture
        const bgTex = assets.background;
        bgTex.wrapS = THREE.RepeatWrapping;
        bgTex.wrapT = THREE.RepeatWrapping;
        bgTex.repeat.set(3, 3);
        
        bgPlane.material.map = bgTex;
        bgPlane.material.needsUpdate = true;
        
        initAudio();

        // Show start screen after assets are ready
        loadingScreen.style.display = 'none';
        startScreen.classList.remove('hidden');

        btnStart.onclick = () => {
            startScreen.classList.add('hidden');
            import('./audio.js').then(module => module.playBGM());
            resetGame();
            requestAnimationFrame(gameLoop);
        };
    } catch (e) {
        console.error("Game failed to start:", e);
    }
}

function resetGame() {
    // Clear old
    if(player) scene.remove(player.model);
    enemies.forEach(e => e.destroy(scene));
    projectiles.forEach(p => p.destroy(scene));
    enemyProjectiles.forEach(p => p.destroy(scene));
    gems.forEach(g => g.destroy(scene));

    player = new Player(scene, 0, 0);
    enemies = [];
    projectiles = [];
    enemyProjectiles = [];
    gems = [];
    score = 0;
    totalTime = 0;
    gameTimer = 240;
    bossSpawned = false;
    isGameOver = false;
    isPaused = false;
    
    gameOverScreen.classList.add('hidden');
    // Reset Game Over Text
    const gameOverText = gameOverScreen.querySelector('h1');
    const gameOverSub = gameOverScreen.querySelector('p');
    if(gameOverText) {
        gameOverText.innerText = "任务失败";
        gameOverText.style.color = "#ff0044"; 
    }
    if(gameOverSub) gameOverSub.innerText = "按 空格键 重启系统";

    upgradeMenu.classList.add('hidden');
    pauseMenu.classList.add('hidden');
    updateUI();
}

function spawnEnemy() {
    if (gameTimer <= 0) return; // Stop spawning minions during boss fight

    const angle = Math.random() * Math.PI * 2;
    const dist = 50;
    const x = player.position.x + Math.cos(angle) * dist;
    const z = player.position.z + Math.sin(angle) * dist;
    
    const rand = Math.random();
    
    // Final 20s Madness: Only Heavy and Ranged
    if (gameTimer <= 20) {
        if (rand < 0.5) {
             enemies.push(new HeavyEnemy(scene, x, z));
        } else {
             enemies.push(new RangedEnemy(scene, x, z));
        }
        return;
    }

    // Level Based Spawning
    if (player.level < 3) {
        // Level 1-2: Melee Only
        enemies.push(new MeleeEnemy(scene, x, z));
    } else if (player.level < 8) {
        // Level 3-7: Melee + Ranged
        if (rand < 0.3) {
            enemies.push(new RangedEnemy(scene, x, z));
        } else {
            enemies.push(new MeleeEnemy(scene, x, z));
        }
    } else {
        // Level 8+: All types
        if (rand < 0.1) {
            enemies.push(new HeavyEnemy(scene, x, z)); // 10%
        } else if (rand < 0.25) {
            enemies.push(new RangedEnemy(scene, x, z)); // 15%
        } else {
            enemies.push(new MeleeEnemy(scene, x, z)); // 75%
        }
    }
}

function updateUI() {
    if (scoreDisplay) scoreDisplay.innerText = `得分: ${score}`;
    if (levelIndicator) levelIndicator.innerText = `等级 ${player.level}`;
    const xpPercent = (player.xp / player.nextLevelXp) * 100;
    if (xpBar) xpBar.style.width = `${xpPercent}%`;
    const hpPercent = (player.hp / player.maxHp) * 100;
    if (hpBar) hpBar.style.width = `${hpPercent}%`;
    if (hpText) hpText.innerText = `HP: ${Math.floor(player.hp)}/${player.maxHp}`;

    const modeIndicator = document.getElementById('attack-mode-indicator');
    const modeIcon = document.getElementById('mode-icon');
    const modeText = document.getElementById('mode-text');

    if (player.attackMode === 'ranged') {
        modeIcon.innerText = '🔫';
        modeText.innerText = '远程模式';
        modeIndicator.classList.remove('melee-mode');
    } else {
        modeIcon.innerText = '⚔️';
        modeText.innerText = '近战模式';
        modeIndicator.classList.add('melee-mode');
    }
}

function showUpgradeMenu() {
    isPaused = true;
    upgradeMenu.classList.remove('hidden');
    cardsContainer.innerHTML = '';
    const options = [];
    const availableUpgrades = [...UPGRADES];
    for(let i=0; i<3; i++) {
        if (availableUpgrades.length === 0) break;
        const index = Math.floor(Math.random() * availableUpgrades.length);
        options.push(availableUpgrades[index]);
        availableUpgrades.splice(index, 1);
    }
    options.forEach(opt => {
        const card = document.createElement('div');
        card.className = 'upgrade-card';
        card.innerHTML = `<h3>${opt.name}</h3><p>${opt.desc}</p>`;
        card.onclick = () => {
            opt.apply(player);
            isPaused = false;
            upgradeMenu.classList.add('hidden');
        };
        cardsContainer.appendChild(card);
    });
}

function update(dt) {
    if (isPaused || isGameOver) return;

    totalTime += dt;
    if (gameTimer > 0) {
        gameTimer -= dt;
        if (gameTimer <= 0) {
            gameTimer = 0;
            // Spawn Boss
            if (!bossSpawned) {
                const angle = Math.random() * Math.PI * 2;
                const dist = 40;
                const x = player.position.x + Math.cos(angle) * dist;
                const z = player.position.z + Math.sin(angle) * dist;
                enemies.push(new BossEnemy(scene, x, z));
                bossSpawned = true;
                
                // Optional: Clear other enemies
                // enemies.forEach(e => { if(!(e instanceof BossEnemy)) e.markedForDeletion = true; });
            }
        }
    }

    // Density Logic: 3.0x in last 20s, 1.7x in last minute, 1.3x otherwise
    let densityMultiplier = 1.3;
    if (gameTimer > 0) {
        if (gameTimer <= 20) densityMultiplier = 3.0;
        else if (gameTimer <= 60) densityMultiplier = 1.7;
    }
    spawnInterval = Math.max(0.1, (3.0 / (1 + totalTime / 60)) / densityMultiplier);
    spawnTimer += dt;
    if (spawnTimer >= spawnInterval) {
        spawnTimer = 0;
        spawnEnemy();
    }

    // Update UI Timer
    if (timeDisplay) {
        const minutes = Math.floor(gameTimer / 60);
        const seconds = Math.floor(gameTimer % 60);
        timeDisplay.innerText = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }

    // Update Mouse Ray
    mouse.x = (input.mouse.x / window.innerWidth) * 2 - 1;
    mouse.y = -(input.mouse.y / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);

    player.update(dt, input, scene, projectiles, enemies, raycaster, groundPlane);
    
    // Camera follow - Slightly higher and further back due to larger models
    camera.position.set(player.position.x, 60, player.position.z + 45);
    camera.lookAt(player.position);

    projectiles.forEach(p => p.update(dt));
    projectiles = projectiles.filter(p => {
        if (p.markedForDeletion) {
             // Small hit effect
             particleSystem.createExplosion(p.mesh.position.x, p.mesh.position.z, 3, 0x00ffff);
             p.destroy(scene);
        }
        return !p.markedForDeletion;
    });

    // Update Enemy Projectiles
    enemyProjectiles.forEach(p => p.update(dt));
    enemyProjectiles = enemyProjectiles.filter(p => {
        if (p.markedForDeletion) {
            particleSystem.createExplosion(p.mesh.position.x, p.mesh.position.z, 3, 0xffa500);
            p.destroy(scene);
            return false;
        }
        // Collision with Player
        if (p.mesh.position.distanceTo(player.position) < 2) {
             if (player.takeDamage(p.damage)) {
                if (player.hp <= 0) {
                    isGameOver = true;
                    gameOverScreen.classList.remove('hidden');
                }
             }
             particleSystem.createExplosion(p.mesh.position.x, p.mesh.position.z, 5, 0xff0000);
             p.destroy(scene);
             return false;
        }
        return true;
    });

    enemies.forEach(enemy => {
        enemy.update(dt, player, scene, enemyProjectiles);
        const dist = player.position.distanceTo(enemy.position);

        if (dist < player.haloRadius) enemy.takeDamage(player.haloDamage * dt, player.position);

        projectiles.forEach(p => {
            if (p.mesh.position.distanceTo(enemy.position) < 4) {
                enemy.takeDamage(p.damage, p.mesh.position);
                p.markedForDeletion = true;
            }
        });

        if (dist < 3.5) {
            if (player.takeDamage(12) && player.hp <= 0) {
                isGameOver = true;
                gameOverScreen.classList.remove('hidden');
            }
        }
    });

    particleSystem.update(dt);

    const deadEnemies = enemies.filter(e => e.markedForDeletion);
    deadEnemies.forEach(e => {
        // Explosion on death
        let explosionColor = 0xffaa00;
        let explosionCount = 10;
        if (e instanceof HeavyEnemy) { explosionColor = 0x444444; explosionCount = 20; }
        if (e instanceof RangedEnemy) { explosionColor = 0xff4400; }
        if (e instanceof BossEnemy) { 
            explosionColor = 0x0044ff; 
            explosionCount = 100;
            
            isGameOver = true;
            const gameOverText = gameOverScreen.querySelector('h1');
            const gameOverSub = gameOverScreen.querySelector('p');
            if(gameOverText) {
                gameOverText.innerText = "任务完成";
                gameOverText.style.color = "#00ff00"; 
            }
            if(gameOverSub) gameOverSub.innerText = "BOSS 已被消灭 | 按 空格键 重启系统";
            gameOverScreen.classList.remove('hidden');
        }

        particleSystem.createExplosion(e.position.x, e.position.z, explosionCount, explosionColor);

        score++;
        gems.push(new Gem(scene, e.position.x, e.position.z, e.xpValue));
        e.destroy(scene);
    });
    enemies = enemies.filter(e => !e.markedForDeletion);

    gems.forEach(gem => {
        const xpGain = gem.update(dt, player);
        if (xpGain > 0) {
            if (player.gainXp(xpGain)) showUpgradeMenu();
        }
    });
    gems = gems.filter(g => {
        if (g.markedForDeletion) g.destroy(scene);
        return !g.markedForDeletion;
    });

    updateUI();
}

function gameLoop(timestamp) {
    const dt = Math.min((timestamp - lastTime) / 1000, 0.1);
    lastTime = timestamp;

    // FPS Counter
    frameCount++;
    if (timestamp - lastFpsTime >= 1000) {
        fpsDisplay.innerText = `FPS: ${frameCount}`;
        frameCount = 0;
        lastFpsTime = timestamp;
    }

    update(dt);
    composer.render();
    requestAnimationFrame(gameLoop);
}

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
        isPaused = !isPaused;
        pauseMenu.classList.toggle('hidden', !isPaused);
    }
    if (e.code === 'Space' && isGameOver) resetGame();
});

document.getElementById('btn-resume').onclick = () => {
    isPaused = false;
    pauseMenu.classList.add('hidden');
};

document.getElementById('btn-restart').onclick = () => {
    resetGame();
};

start();
