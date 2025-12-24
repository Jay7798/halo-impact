import * as THREE from 'three';

export class Projectile {
    constructor(scene, x, z, dx, dz, options = {}) {
        this.dx = dx;
        this.dz = dz;
        this.speed = 40; // 3D units per second
        this.damage = 25;
        this.markedForDeletion = false;
        this.maxDistance = 100;
        this.traveled = 0;

        // Default options (Player projectile)
        const config = {
            color: 0x00ffff,
            type: 'cylinder', // 'cylinder' or 'sphere'
            scale: 1.0,
            damage: 25,
            ...options
        };

        let geometry;
        if (config.type === 'sphere') {
            geometry = new THREE.SphereGeometry(0.3 * config.scale, 8, 8);
        } else {
            geometry = new THREE.CylinderGeometry(0.1, 0.1, 1.5, 8);
            geometry.rotateX(Math.PI / 2); // Align with movement
        }
        
        // Using MeshStandardMaterial with high emissive intensity for Bloom
        const material = new THREE.MeshStandardMaterial({ 
            color: config.color,
            emissive: config.color,
            emissiveIntensity: 2 // Reduced from 5
        });
        this.mesh = new THREE.Mesh(geometry, material);
        this.damage = config.damage;
        
        this.mesh.position.set(x, 3.5, z);
        
        // Point towards direction if cylinder, or just for movement logic
        const angle = Math.atan2(dx, dz);
        this.mesh.rotation.y = angle;

        scene.add(this.mesh);
    }

    update(dt) {
        const moveStep = this.speed * dt;
        this.mesh.position.x += this.dx * moveStep;
        this.mesh.position.z += this.dz * moveStep;
        this.traveled += moveStep;

        if (this.traveled > this.maxDistance) {
            this.markedForDeletion = true;
        }
    }

    destroy(scene) {
        scene.remove(this.mesh);
        this.mesh.geometry.dispose();
        this.mesh.material.dispose();
    }
}