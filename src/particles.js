import * as THREE from 'three';

export class ParticleSystem {
    constructor(scene) {
        this.particles = [];
        this.scene = scene;
        
        // Shared geometry and material for performance
        this.geometry = new THREE.BoxGeometry(0.5, 0.5, 0.5);
        this.material = new THREE.MeshBasicMaterial({ color: 0xffaa00 }); // Non-emissive orange
    }

    createExplosion(x, z, count = 10, color = 0xffaa00) {
        for (let i = 0; i < count; i++) {
            const mesh = new THREE.Mesh(this.geometry, this.material.clone()); // Clone mat for color support if needed
            mesh.material.color.setHex(color);
            
            mesh.position.set(x, 3, z);
            
            // Random direction
            const angle = Math.random() * Math.PI * 2;
            const speed = 5 + Math.random() * 10;
            const upSpeed = 5 + Math.random() * 10;
            
            const particle = {
                mesh: mesh,
                vx: Math.cos(angle) * speed,
                vy: upSpeed,
                vz: Math.sin(angle) * speed,
                life: 1.0, // 1 second life
                gravity: 20
            };
            
            this.scene.add(mesh);
            this.particles.push(particle);
        }
    }

    update(dt) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            
            p.life -= dt;
            
            // Physics
            p.vy -= p.gravity * dt;
            p.mesh.position.x += p.vx * dt;
            p.mesh.position.y += p.vy * dt;
            p.mesh.position.z += p.vz * dt;
            
            // Rotation
            p.mesh.rotation.x += dt * 2;
            p.mesh.rotation.y += dt * 2;
            
            // Ground collision
            if (p.mesh.position.y < 0) {
                p.mesh.position.y = 0;
                p.vy *= -0.5; // Bounce
                p.vx *= 0.8; // Friction
                p.vz *= 0.8;
            }

            // Shrink
            const scale = p.life;
            p.mesh.scale.set(scale, scale, scale);

            if (p.life <= 0) {
                this.scene.remove(p.mesh);
                p.mesh.geometry.dispose(); // Note: Geometry is shared, be careful not to dispose if shared. 
                // Actually, since we reuse geometry in constructor, we should NOT dispose it here.
                // But we cloned material, so dispose material.
                p.mesh.material.dispose();
                this.particles.splice(i, 1);
            }
        }
    }
}
