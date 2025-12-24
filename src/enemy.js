import * as THREE from 'three';
import { assets } from './assets.js';
import { Projectile } from './projectile.js';

class BaseEnemy {
    constructor(scene, x, z) {
        this.markedForDeletion = false;
        
        // Default Stats (should be overridden)
        this.speed = 5;
        this.hp = 50;
        this.maxHp = 50;
        this.xpValue = 10;
        this.radius = 1.5;
        this.scene = scene;
        this.isAssetModel = false; // Flag to prevent disposing shared assets

        // Model setup must be done by subclasses
        this.model = null; 
        this.position = null;
        
        // Health bar setup deferred until model is ready
    }

    initHealthBar() {
        const barWidth = 4;
        const barHeight = 0.4;
        const bgGeo = new THREE.PlaneGeometry(barWidth, barHeight);
        const bgMat = new THREE.MeshBasicMaterial({ color: 0x333333 });
        this.hpBg = new THREE.Mesh(bgGeo, bgMat);
        
        const fgGeo = new THREE.PlaneGeometry(barWidth, barHeight);
        const fgMat = new THREE.MeshBasicMaterial({ color: 0xaaaaaa }); 
        this.hpFg = new THREE.Mesh(fgGeo, fgMat);
        
        this.scene.add(this.hpBg);
        this.scene.add(this.hpFg);
    }

    takeDamage(amount, sourcePos) {
        this.hp -= amount;
        if (this.hp <= 0) {
            this.markedForDeletion = true;
        }
    }

    updateHealthBar() {
        if (!this.hpBg || !this.hpFg) return;
        
        const barY = this.position.y + 6; 
        this.hpBg.position.set(this.position.x, barY, this.position.z);
        this.hpFg.position.set(this.position.x, barY, this.position.z + 0.01); 
        
        this.hpBg.rotation.x = -Math.PI / 4; 
        this.hpFg.rotation.x = -Math.PI / 4;

        const hpRatio = Math.max(0, this.hp / this.maxHp);
        this.hpFg.scale.x = hpRatio;
        this.hpFg.position.x = this.position.x - (1 - hpRatio) * 2; 
    }

    update(dt, player, scene, enemyProjectiles) {
        // Base update logic if any
    }

    destroy(scene) {
        if (this.model) scene.remove(this.model);
        if (this.hpBg) {
            scene.remove(this.hpBg);
            this.hpBg.geometry.dispose();
            this.hpBg.material.dispose();
        }
        if (this.hpFg) {
            scene.remove(this.hpFg);
            this.hpFg.geometry.dispose();
            this.hpFg.material.dispose();
        }
        
        // Only dispose geometry/material if it's NOT a shared asset (like GLB clone)
        if (!this.isAssetModel && this.model) {
            if (this.model.geometry) this.model.geometry.dispose();
            if (this.model.material) this.model.material.dispose();
            if (this.model.children) {
                 this.model.children.forEach(c => {
                    if (c.geometry) c.geometry.dispose();
                    if (c.material) c.material.dispose();
                 });
            }
        }
    }
}

export class MeleeEnemy extends BaseEnemy {
    constructor(scene, x, z) {
        super(scene, x, z);
        this.speed = 6;
        this.hp = 40; 
        this.maxHp = 40;
        this.xpValue = 10;
        this.radius = 1.5;
        this.isAssetModel = true; // Shared GLB asset

        this.model = assets.enemyModel.clone();
        this.model.position.set(x, 3.0, z);
        this.model.scale.set(1.5, 1.5, 1.5);
        scene.add(this.model);
        
        this.position = this.model.position;
        this.initHealthBar();
    }

    update(dt, player) {
        const dx = player.position.x - this.position.x;
        const dz = player.position.z - this.position.z;
        const dist = Math.sqrt(dx*dx + dz*dz);

        if (dist > 0) {
            this.position.x += (dx / dist) * this.speed * dt;
            this.position.z += (dz / dist) * this.speed * dt;
            this.model.rotation.y = Math.atan2(dx, dz);
        }
        this.updateHealthBar();
    }
}

export class HeavyEnemy extends BaseEnemy {
    constructor(scene, x, z) {
        super(scene, x, z);
        this.speed = 2.5; // Slightly slower to allow flanking
        this.hp = 450; 
        this.maxHp = 450;
        this.xpValue = 30; 
        this.radius = 2.5;

        // Group for body + shield
        this.model = new THREE.Group();
        this.model.position.set(x, 2, z);
        scene.add(this.model);
        this.position = this.model.position;

        // Body: Large Dark Cylinder
        const geometry = new THREE.CylinderGeometry(2, 2, 4, 16);
        const material = new THREE.MeshStandardMaterial({ color: 0x444444, roughness: 0.2 });
        const body = new THREE.Mesh(geometry, material);
        this.model.add(body);

        // Shield: Blue-Grey Box
        const shieldGeo = new THREE.BoxGeometry(3, 3.5, 0.5);
        const shieldMat = new THREE.MeshStandardMaterial({ color: 0x778899, roughness: 0.5, metalness: 0.5 });
        this.shield = new THREE.Mesh(shieldGeo, shieldMat);
        this.shield.position.set(0, 0, 2.5); // In front (local Z+)
        this.model.add(this.shield);
        
        this.initHealthBar();
    }

    takeDamage(amount, sourcePos) {
        if (sourcePos) {
            // Check angle
            // Enemy forward vector is based on rotation.y
            const forwardX = Math.sin(this.model.rotation.y);
            const forwardZ = Math.cos(this.model.rotation.y);
            
            // Vector to source
            const toSourceX = sourcePos.x - this.position.x;
            const toSourceZ = sourcePos.z - this.position.z;
            const len = Math.sqrt(toSourceX*toSourceX + toSourceZ*toSourceZ);
            
            if (len > 0) {
                const normToSourceX = toSourceX / len;
                const normToSourceZ = toSourceZ / len;
                
                // Dot Product: forward . toSource
                const dot = forwardX * normToSourceX + forwardZ * normToSourceZ;
                
                // If dot > 0.5 (approx 60 deg cone), it's a frontal hit
                if (dot > 0.5) {
                    amount *= 0.3; // Reduce by 70%
                    // Visual feedback: Flash shield
                    this.shield.material.emissive.setHex(0xaaaaaa);
                    setTimeout(() => { this.shield.material.emissive.setHex(0x000000); }, 100);
                }
            }
        }
        
        super.takeDamage(amount);
    }

    update(dt, player) {
        const dx = player.position.x - this.position.x;
        const dz = player.position.z - this.position.z;
        const dist = Math.sqrt(dx*dx + dz*dz);
        const targetAngle = Math.atan2(dx, dz);

        // Turn Speed Limit (slerp-ish)
        let currentAngle = this.model.rotation.y;
        let angleDiff = targetAngle - currentAngle;
        
        // Normalize angle -PI to PI
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

        const turnSpeed = 2.0; // Max radians per second
        const maxTurn = turnSpeed * dt;

        if (Math.abs(angleDiff) > maxTurn) {
            this.model.rotation.y += Math.sign(angleDiff) * maxTurn;
        } else {
            this.model.rotation.y = targetAngle;
        }

        if (dist > 0) {
            // Move forward based on current facing, not target
            const moveDirX = Math.sin(this.model.rotation.y);
            const moveDirZ = Math.cos(this.model.rotation.y);
            
            this.position.x += moveDirX * this.speed * dt;
            this.position.z += moveDirZ * this.speed * dt;
        }
        this.updateHealthBar();
    }
}

export class RangedEnemy extends BaseEnemy {
    constructor(scene, x, z) {
        super(scene, x, z);
        this.speed = 5;
        this.hp = 40; // Lower HP
        this.maxHp = 40;
        this.xpValue = 15;
        this.radius = 1.5;
        
        this.attackRange = 45; // Increased from 25
        this.shootTimer = 0;
        this.shootInterval = 2.0;

        // Placeholder: Red/Orange Cylinder
        const geometry = new THREE.CylinderGeometry(1, 1, 3, 16);
        const material = new THREE.MeshStandardMaterial({ color: 0xff4400, emissive: 0x551100, emissiveIntensity: 0.5 });
        this.model = new THREE.Mesh(geometry, material);
        this.model.position.set(x, 1.5, z);
        scene.add(this.model);
        
        this.position = this.model.position;
        this.initHealthBar();
    }

    update(dt, player, scene, enemyProjectiles) {
        const dx = player.position.x - this.position.x;
        const dz = player.position.z - this.position.z;
        const dist = Math.sqrt(dx*dx + dz*dz);
        const angle = Math.atan2(dx, dz);

        this.model.rotation.y = angle;

        if (dist > this.attackRange) {
            // Move closer
            this.position.x += (dx / dist) * this.speed * dt;
            this.position.z += (dz / dist) * this.speed * dt;
        } else {
            // Stop and Shoot
            this.shootTimer += dt;
            if (this.shootTimer >= this.shootInterval) {
                this.shootTimer = 0;
                this.shoot(player, scene, enemyProjectiles);
            }
        }
        this.updateHealthBar();
    }

    shoot(player, scene, enemyProjectiles) {
        const dx = player.position.x - this.position.x;
        const dz = player.position.z - this.position.z;
        const dist = Math.sqrt(dx*dx + dz*dz);
        
        // Normalize direction
        const ndx = dx / dist;
        const ndz = dz / dist;

        // Create projectile (Orange Sphere for enemy)
        const proj = new Projectile(scene, this.position.x, this.position.z, ndx, ndz, { 
            color: 0xffa500, // Orange
            type: 'sphere',
            scale: 1.5 
        });
        proj.damage = 10; // Enemy damage
        proj.speed = 20; // Slower enemy bullets
        enemyProjectiles.push(proj);
    }
}

export class BossEnemy extends BaseEnemy {
    constructor(scene, x, z) {
        super(scene, x, z);
        this.speed = 4;
        this.hp = 50000; // Increased from 25000
        this.maxHp = 50000;
        this.xpValue = 10000;
        this.radius = 5.0;
        
        // Boss Logic State
        this.state = 'CHASE'; // CHASE, CHARGE_PREP, CHARGING, BARRAGE
        this.stateTimer = 0;
        this.chargeDir = new THREE.Vector3();

        // Visuals: Large Blue Cylinder
        const geometry = new THREE.CylinderGeometry(4, 4, 10, 32);
        const material = new THREE.MeshStandardMaterial({ 
            color: 0x0044ff, 
            emissive: 0x0011aa, 
            emissiveIntensity: 0.8,
            roughness: 0.2
        });
        this.model = new THREE.Mesh(geometry, material);
        this.model.position.set(x, 5, z);
        scene.add(this.model);
        
        // Warning Sign (!)
        this.warningSign = this.createWarningSign();
        this.warningSign.position.set(0, 8, 0); // Above head
        this.warningSign.visible = false;
        this.model.add(this.warningSign);

        this.position = this.model.position;
        this.initHealthBar();
    }

    createWarningSign() {
        const group = new THREE.Group();
        
        // Exclamation Mark Top
        const topGeo = new THREE.BoxGeometry(1, 4, 1);
        const mat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
        const topMesh = new THREE.Mesh(topGeo, mat);
        topMesh.position.y = 2.5;
        group.add(topMesh);

        // Exclamation Mark Dot
        const dotGeo = new THREE.BoxGeometry(1, 1, 1);
        const dotMesh = new THREE.Mesh(dotGeo, mat);
        dotMesh.position.y = -0.5;
        group.add(dotMesh);

        return group;
    }

    update(dt, player, scene, enemyProjectiles) {
        // State Machine
        this.stateTimer -= dt;

        if (this.state === 'CHASE') {
            const dx = player.position.x - this.position.x;
            const dz = player.position.z - this.position.z;
            const dist = Math.sqrt(dx*dx + dz*dz);
            this.model.rotation.y = Math.atan2(dx, dz);

            if (dist > 10) {
                this.position.x += (dx / dist) * this.speed * dt;
                this.position.z += (dz / dist) * this.speed * dt;
            }

            // Attack Logic
            if (this.stateTimer <= 0) {
                // If far away, FORCE Barrage
                if (dist > 35) {
                    this.state = 'BARRAGE';
                    this.stateTimer = 3.0;
                } else {
                    // Random otherwise
                    if (Math.random() < 0.6) {
                        this.state = 'CHARGE_PREP';
                        this.stateTimer = 1.0; // 1s warning
                        this.model.material.emissive.setHex(0xff0000); // Red warning
                        this.warningSign.visible = true;
                    } else {
                        this.state = 'BARRAGE';
                        this.stateTimer = 2.0; 
                    }
                }
            }
        } 
        else if (this.state === 'CHARGE_PREP') {
            // Track player
            const dx = player.position.x - this.position.x;
            const dz = player.position.z - this.position.z;
            const dist = Math.sqrt(dx*dx + dz*dz);
            this.chargeDir.set(dx/dist, 0, dz/dist);
            this.model.rotation.y = Math.atan2(dx, dz);

            // Blink warning
            this.warningSign.scale.setScalar(1 + Math.sin(Date.now() * 0.02) * 0.3);

            if (this.stateTimer <= 0) {
                this.state = 'CHARGING';
                this.stateTimer = 1.5; // Charge duration
                this.model.material.emissive.setHex(0x0011aa); // Reset color
                this.warningSign.visible = false;
            }
        }
        else if (this.state === 'CHARGING') {
            this.position.x += this.chargeDir.x * 60 * dt; // Fast charge (was 30)
            this.position.z += this.chargeDir.z * 60 * dt;
            
            // Hit player?
            const dist = player.position.distanceTo(this.position);
            if (dist < this.radius + 1) {
                player.takeDamage(40);
            }

            if (this.stateTimer <= 0) {
                this.state = 'CHASE';
                this.stateTimer = 2.0; // Cooldown
            }
        }
        else if (this.state === 'BARRAGE') {
            // Rotate slowly
            this.model.rotation.y += dt * 2;
            
            // Fire projectiles rapidly
            if (Math.random() < 0.2) { // 20% chance per frame (~12 shots/sec at 60fps)
                const angle = this.model.rotation.y + (Math.random() - 0.5);
                const ndx = Math.sin(angle);
                const ndz = Math.cos(angle);
                
                const proj = new Projectile(scene, this.position.x, this.position.z, ndx, ndz, {
                    color: 0xff00ff, // Purple
                    type: 'sphere',
                    scale: 2.0,
                    damage: 20
                });
                proj.speed = 15;
                enemyProjectiles.push(proj);
            }

            if (this.stateTimer <= 0) {
                this.state = 'CHASE';
                this.stateTimer = 3.0; // Cooldown
            }
        }

        this.updateHealthBar();
    }
}