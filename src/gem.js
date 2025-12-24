import * as THREE from 'three';

export class Gem {
    constructor(scene, x, z, value) {
        this.value = value;
        this.markedForDeletion = false;
        this.isCollected = false;
        this.collectSpeed = 30;

        // Visuals: Neon Green diamond (Smaller to avoid confusion with enemy bullets)
        const geometry = new THREE.OctahedronGeometry(0.2);
        const material = new THREE.MeshStandardMaterial({ 
            color: 0x00ff00, 
            emissive: 0x00ff00,
            emissiveIntensity: 1 
        });
        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.position.set(x, 3.0, z);
        scene.add(this.mesh);
        
        this.position = this.mesh.position;
    }

    update(dt, player) {
        this.mesh.rotation.y += dt * 2;
        
        const dx = player.position.x - this.position.x;
        const dz = player.position.z - this.position.z;
        const dist = Math.sqrt(dx*dx + dz*dz);

        if (dist < player.magnetRadius) {
            this.isCollected = true;
        }

        if (this.isCollected) {
            this.position.x += (dx / dist) * this.collectSpeed * dt;
            this.position.z += (dz / dist) * this.collectSpeed * dt;

            if (dist < 1) {
                this.markedForDeletion = true;
                return this.value;
            }
        }
        return 0;
    }

    destroy(scene) {
        scene.remove(this.mesh);
        this.mesh.geometry.dispose();
        this.mesh.material.dispose();
    }
}
