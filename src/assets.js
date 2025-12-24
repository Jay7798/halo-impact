import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const textureLoader = new THREE.TextureLoader();
export const gltfLoader = new GLTFLoader();

export const assets = {
    background: null,
    heroModel: null,
    enemyModel: null,
};

export async function loadAssets() {
    const loadingText = document.getElementById('loading-text');
    const loadingScreen = document.getElementById('loading-screen');

    try {
        // Load Background
        loadingText.innerText = "LOADING SECTOR MAP (images/bg.png)...";
        try {
            assets.background = await textureLoader.loadAsync('./images/bg.png');
        } catch (bgError) {
            console.warn("Failed to load background, using fallback:", bgError);
            // Create a fallback texture
            const canvas = document.createElement('canvas');
            canvas.width = 512;
            canvas.height = 512;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#1a1a1a';
            ctx.fillRect(0, 0, 512, 512);
            ctx.strokeStyle = '#333';
            ctx.lineWidth = 2;
            for (let i = 0; i < 10; i++) {
                ctx.beginPath();
                ctx.moveTo(0, i * 51);
                ctx.lineTo(512, i * 51);
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(i * 51, 0);
                ctx.lineTo(i * 51, 512);
                ctx.stroke();
            }
            const texture = new THREE.CanvasTexture(canvas);
            assets.background = texture;
        }

        // Load Hero
        loadingText.innerText = "SYNCHRONIZING HERO UNIT (Data/models/hero.glb)...";
        const heroGltf = await gltfLoader.loadAsync('./Data/models/hero.glb');
        assets.heroModel = heroGltf.scene;
        assets.heroAnimations = heroGltf.animations;
        console.log("Hero Animations:", heroGltf.animations.map(a => a.name));

        // Load Enemy
        loadingText.innerText = "DETECTING SWARM (Data/models/Cyber_Ant.glb)...";
        const enemyGltf = await gltfLoader.loadAsync('./Data/models/Cyber_Ant.glb');
        assets.enemyModel = enemyGltf.scene;
        assets.enemyAnimations = enemyGltf.animations;
        console.log("Enemy Animations:", enemyGltf.animations.map(a => a.name));

    } catch (error) {
        console.error("Asset Loading Failed:", error);
        loadingText.innerHTML = `<div style="color: #ff3333;">
            CRITICAL ERROR: ASSET LINK FAILED<br>
            <small>${error.message}</small><br><br>
            TIP: Ensure you are running through a local server (npx serve) or Electron.
        </div>`;
        throw error;
    }
}
