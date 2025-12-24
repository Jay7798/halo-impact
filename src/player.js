import * as THREE from 'three';
import { assets } from './assets.js';
import { Projectile } from './projectile.js';
import { playShootSound } from './audio.js';

export class Player {
    constructor(scene, x, z) {
        this.model = assets.heroModel.clone();
        this.model.position.set(x, 3.0, z); // Raised Y further to fix sunken feet
        this.model.scale.set(9.0, 9.0, 9.0); 
        scene.add(this.model);

        // Movement stats
        this.speed = 15;
        this.hp = 100;
        this.maxHp = 100;
        this.xp = 0;
        this.level = 1;
        this.nextLevelXp = 30; // Reduced from 75 for much faster early leveling
        this.magnetRadius = 15;
        this.haloRadius = 8;
        this.haloDamage = 25;

        // Visual Halo: Expanding Disc with bright edge
        this.haloGroup = new THREE.Group();
        scene.add(this.haloGroup);

        // We use a few rings to create a "wave" effect
        this.haloWaves = [];
        for(let i=0; i<3; i++) {
            const ringGeo = new THREE.RingGeometry(0.1, this.haloRadius, 64);
            const ringMat = new THREE.MeshStandardMaterial({ 
                color: 0xffd700, 
                emissive: 0xffd700,
                emissiveIntensity: 2,
                transparent: true, 
                opacity: 0.4,
                side: THREE.DoubleSide
            });
            const wave = new THREE.Mesh(ringGeo, ringMat);
            wave.rotation.x = Math.PI / 2;
            wave.userData.phase = i / 3; // Offset phase for each wave
            this.haloGroup.add(wave);
            this.haloWaves.push(wave);
        }

        // Combat timers
        this.fireRate = 0.6; // Slower start (was 0.2)
        this.fireTimer = 0;
        this.projectileCount = 1; // Number of projectiles per shot
        this.invulnerabilityTimer = 0;
        this.invulnerabilityDuration = 0.5;

        // Dash stats
        this.dashSpeed = 60;
        this.dashDuration = 0.2;
        this.dashCooldown = 1.5;
        this.dashTimer = 0;
        this.dashCooldownTimer = 0;
        this.isDashing = false;
        this.dashVector = new THREE.Vector3();

        // Step back stats
        this.isSteppingBack = false;
        this.stepBackTimer = 0;
        this.stepBackDistance = this.dashSpeed * this.dashDuration / 3;
        this.stepBackSpeed = this.dashSpeed;
        this.stepBackDuration = this.stepBackDistance / this.stepBackSpeed;
        this.stepBackVector = new THREE.Vector3();

        // Attack mode: 'ranged' or 'melee'
        this.attackMode = 'ranged';

        // Melee stats
        this.meleeAttackTimer = 0;
        this.meleeAttackRate = 0.3;
        this.meleeRange = this.haloRadius * 0.8;
        this.meleeDamage = this.haloDamage;
        this.meleeAngle = Math.PI * 2 / 3;

        // Auto targeting system
        this.targetEnemy = null;
        this.targetDistance = 0;
        this.targetSearchRadius = 30;
        this.targetSwitchDelay = 0.5;
        this.targetSwitchTimer = 0;
        this.rangedRange = 80;
        
        // Input States
        this.isManualAiming = false;
        this.wasShiftDown = false; // For toggle logic

        // Shadow
        const shadowGeo = new THREE.CircleGeometry(1.2, 32);
        const shadowMat = new THREE.MeshBasicMaterial({ 
            color: 0x000000, 
            transparent: true, 
            opacity: 0.6 
        });
        this.shadow = new THREE.Mesh(shadowGeo, shadowMat);
        this.shadow.rotation.x = -Math.PI / 2;
        scene.add(this.shadow);

        // Melee effect
        this.meleeEffectMesh = null;
        this.createMeleeEffect(scene);

        // For 3D world pos
        this.position = this.model.position;
        this.totalTime = 0;
    }

    createMeleeEffect(scene) {
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.arc(0, 0, this.meleeRange, -this.meleeAngle / 2, this.meleeAngle / 2, false);
        shape.lineTo(0, 0);

        const geometry = new THREE.ShapeGeometry(shape);
        const material = new THREE.MeshStandardMaterial({
            color: 0xff4444,
            emissive: 0xff2222,
            emissiveIntensity: 3,
            transparent: true,
            opacity: 0.6,
            side: THREE.DoubleSide
        });

        this.meleeEffectMesh = new THREE.Mesh(geometry, material);
        this.meleeEffectMesh.rotation.x = -Math.PI / 2;
        this.meleeEffectMesh.visible = false;
        scene.add(this.meleeEffectMesh);
    }

    findNearestTarget(enemiesArray) {
        if (enemiesArray.length === 0) {
            this.targetEnemy = null;
            this.targetDistance = 0;
            return;
        }

        let closestEnemy = null;
        let closestDist = Infinity;

        enemiesArray.forEach(enemy => {
            const dist = this.position.distanceTo(enemy.position);
            if (dist <= this.targetSearchRadius && dist < closestDist) {
                closestDist = dist;
                closestEnemy = enemy;
            }
        });

        this.targetEnemy = closestEnemy;
        this.targetDistance = closestDist;
    }

    performMeleeAttack(enemiesArray) {
        this.meleeEffectMesh.position.set(this.position.x, 0.5, this.position.z);
        // Fix rotation: Align standard 0-angle (+X) of shape to Player's 0-angle (+Z)
        this.meleeEffectMesh.rotation.z = this.model.rotation.y - Math.PI / 2;
        this.meleeEffectMesh.visible = true;

        setTimeout(() => {
            this.meleeEffectMesh.visible = false;
        }, 150);

        const playerAngle = this.model.rotation.y;
        const halfAngle = this.meleeAngle / 2;

        enemiesArray.forEach(enemy => {
            const dx = enemy.position.x - this.position.x;
            const dz = enemy.position.z - this.position.z;
            const dist = Math.sqrt(dx * dx + dz * dz);

            if (dist <= this.meleeRange) {
                const enemyAngle = Math.atan2(dx, dz);
                let angleDiff = enemyAngle - playerAngle;

                while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
                while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

                if (Math.abs(angleDiff) <= halfAngle) {
                    enemy.takeDamage(this.meleeDamage);
                    const pushDir = Math.atan2(dx, dz);
                    // Increased knockback distance to 5
                    enemy.position.x += Math.sin(pushDir) * 5;
                    enemy.position.z += Math.cos(pushDir) * 5;
                }
            }
        });
    }

    takeDamage(amount) {
        if (this.invulnerabilityTimer > 0 || this.isDashing || this.isSteppingBack) return false;
        this.hp -= amount;
        this.invulnerabilityTimer = this.invulnerabilityDuration;
        return true;
    }

    gainXp(amount) {
        this.xp += amount;
        if (this.xp >= this.nextLevelXp) {
            this.xp -= this.nextLevelXp;
            this.level++;
            this.nextLevelXp = Math.floor(this.nextLevelXp * 1.15);
            this.hp = Math.min(this.hp + 20, this.maxHp); 
            return true;
        }
        return false;
    }

    update(dt, input, scene, projectilesArray, enemiesArray, raycaster, groundPlane) {
        this.totalTime += dt;
        if (this.fireTimer > 0) this.fireTimer -= dt;
        if (this.invulnerabilityTimer > 0) this.invulnerabilityTimer -= dt;
        if (this.dashCooldownTimer > 0) this.dashCooldownTimer -= dt;

        // --- SHADOW UPDATE ---
        if (this.shadow) {
            this.shadow.position.set(this.position.x, 0.1, this.position.z);
        }

        // --- HALO ANIMATION ---
        if (this.haloWaves) {
            this.haloGroup.position.set(this.position.x, 0.5, this.position.z);
            this.haloWaves.forEach(wave => {
                wave.userData.phase += dt * 0.8; 
                if (wave.userData.phase > 1) wave.userData.phase -= 1;
                const p = wave.userData.phase;
                wave.scale.set(p, p, 1);
                wave.material.opacity = Math.sin(p * Math.PI) * 0.4;
                wave.material.emissiveIntensity = p * 2.5;
            });
        }

        // --- ATTACK MODE TOGGLE (Shift Click) ---
        const isShiftDown = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
        if (isShiftDown && !this.wasShiftDown) {
            this.attackMode = (this.attackMode === 'ranged') ? 'melee' : 'ranged';
            console.log("Switched to:", this.attackMode);
        }
        this.wasShiftDown = isShiftDown;

        // --- DASH / STEP BACK LOGIC ---
        if (this.isDashing) {
            this.dashTimer -= dt;
            if (this.dashTimer <= 0) {
                this.isDashing = false;
                this.dashCooldownTimer = this.dashCooldown;
                this.model.rotation.x = 0;
            } else {
                this.position.x += this.dashVector.x * this.dashSpeed * dt;
                this.position.z += this.dashVector.z * this.dashSpeed * dt;
            }
        } else if (this.isSteppingBack) {
            this.stepBackTimer -= dt;
            if (this.stepBackTimer <= 0) {
                this.isSteppingBack = false;
                this.dashCooldownTimer = this.dashCooldown;
                this.model.rotation.x = 0;
            } else {
                this.position.x += this.stepBackVector.x * this.stepBackSpeed * dt;
                this.position.z += this.stepBackVector.z * this.stepBackSpeed * dt;
            }
        } else {
            let dx = 0;
            let dz = 0;
            if (input.isDown('KeyW') || input.isDown('ArrowUp')) dz -= 1;
            if (input.isDown('KeyS') || input.isDown('ArrowDown')) dz += 1;
            if (input.isDown('KeyA') || input.isDown('ArrowLeft')) dx -= 1;
            if (input.isDown('KeyD') || input.isDown('ArrowRight')) dx += 1;

            const hasMovement = (dx !== 0 || dz !== 0);

            if (hasMovement) {
                const len = Math.sqrt(dx * dx + dz * dz);
                dx /= len;
                dz /= len;
                this.position.x += dx * this.speed * dt;
                this.position.z += dz * this.speed * dt;

                if (input.mouse.right && this.dashCooldownTimer <= 0) {
                    this.isDashing = true;
                    this.dashTimer = this.dashDuration;
                    this.dashVector.set(dx, 0, dz);
                    this.model.rotation.x = 0.3;
                }
            } else {
                if (input.mouse.right && this.dashCooldownTimer <= 0) {
                    this.isSteppingBack = true;
                    this.stepBackTimer = this.stepBackDuration;
                    const backX = -Math.sin(this.model.rotation.y);
                    const backZ = -Math.cos(this.model.rotation.y);
                    this.stepBackVector.set(backX, 0, backZ);
                    this.model.rotation.x = -0.2;
                }
            }
        }

        // --- AIMING & ATTACK LOGIC ---
        // Mouse Priority Rule: 
        // Manual if: Mouse moved within 1s OR Left Click is held.
        // Auto if: Mouse idle > 1s AND No Left Click.
        const timeSinceMouseMove = Date.now() - (input.lastMouseMoveTime || 0);
        const isMouseActive = (timeSinceMouseMove < 1000) || input.mouse.left;

        if (isMouseActive) {
            // --- MANUAL MODE ---
            // 1. Face Mouse
            const intersects = raycaster.intersectObject(groundPlane);
            if (intersects.length > 0) {
                const target = intersects[0].point;
                const angle = Math.atan2(target.x - this.position.x, target.z - this.position.z);
                this.model.rotation.y = angle;

                // 2. Attack ONLY if Clicked
                if (input.mouse.left) {
                    if (this.attackMode === 'ranged' && this.fireTimer <= 0) {
                        this.fireTimer = this.fireRate;
                        const baseAngle = angle;
                        const spread = 0.15; // Spread angle in radians
                        const startAngle = baseAngle - ((this.projectileCount - 1) * spread) / 2;
                        
                        for(let i=0; i<this.projectileCount; i++) {
                            const currentAngle = startAngle + i * spread;
                            const shootDirX = Math.sin(currentAngle);
                            const shootDirZ = Math.cos(currentAngle);
                            projectilesArray.push(new Projectile(scene, this.position.x, this.position.z, shootDirX, shootDirZ, { 
                                color: 0x00ffff, 
                                type: 'cylinder',
                                damage: this.haloDamage 
                            }));
                        }
                        playShootSound(0.2);
                    } else if (this.attackMode === 'melee' && this.meleeAttackTimer <= 0) {
                        this.meleeAttackTimer = this.meleeAttackRate;
                        this.performMeleeAttack(enemiesArray);
                        playShootSound(0.3);
                    }
                }
            }
        } else {
            // --- AUTO MODE ---
            // 1. Find Target
            if (this.targetSwitchTimer > 0) this.targetSwitchTimer -= dt;
            if (this.targetSwitchTimer <= 0) {
                this.findNearestTarget(enemiesArray);
                this.targetSwitchTimer = this.targetSwitchDelay;
            }

            if (this.targetEnemy) {
                // 2. Face Target
                const angle = Math.atan2(
                    this.targetEnemy.position.x - this.position.x,
                    this.targetEnemy.position.z - this.position.z
                );
                this.model.rotation.y = angle;

                // 3. Auto Attack
                if (this.attackMode === 'ranged') {
                    if (this.targetDistance <= this.rangedRange && this.fireTimer <= 0) {
                        this.fireTimer = this.fireRate;
                        const baseAngle = angle;
                        const spread = 0.15; // Spread angle in radians
                        const startAngle = baseAngle - ((this.projectileCount - 1) * spread) / 2;
                        
                        for(let i=0; i<this.projectileCount; i++) {
                            const currentAngle = startAngle + i * spread;
                            const shootDirX = Math.sin(currentAngle);
                            const shootDirZ = Math.cos(currentAngle);
                            projectilesArray.push(new Projectile(scene, this.position.x, this.position.z, shootDirX, shootDirZ, { 
                                color: 0x00ffff, 
                                type: 'cylinder',
                                damage: this.haloDamage 
                            }));
                        }
                        playShootSound(0.2);
                    }
                } else if (this.attackMode === 'melee') {
                    if (this.targetDistance <= this.meleeRange && this.meleeAttackTimer <= 0) {
                        this.meleeAttackTimer = this.meleeAttackRate;
                        this.performMeleeAttack(enemiesArray);
                        playShootSound(0.3);
                    }
                }
            }
        }

        if (this.meleeAttackTimer > 0) this.meleeAttackTimer -= dt;
    }
}
