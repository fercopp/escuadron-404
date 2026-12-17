import * as THREE from 'three';

/**
 * Cámara en tercera persona ligeramente elevada, con giro por arrastre,
 * sacudidas de impacto y tomas cinematográficas para especiales y jefes.
 */
export class CameraController {
  constructor (engine, camera) {
    this.engine = engine;
    this.camera = camera;
    this.mode = 'showcase';
    this.yaw = 0;
    this.targetYaw = 0;
    this.pitch = 0.44;
    this.distance = 8.6;
    this.focus = new THREE.Vector3();
    this.lookTarget = new THREE.Vector3();
    this.shakeAmount = 0;
    this.cinematicTime = 0;
    this.cinematicSubject = null;
    this.cinematicBlend = 0;
    this.showcaseTime = 0;
    this.showcaseShift = 0;
    this.desired = new THREE.Vector3();
    this.fovKick = 0;
    this.appliedKick = 0;
  }

  punch (amount) {
    if (!this.engine.save.settings.shake) {
      return;
    }
    this.fovKick = Math.min(9, this.fovKick + amount);
  }

  applyFovKick (rawDelta) {
    const camera = this.camera;
    if (this.fovKick < 0.01 && this.appliedKick === 0) {
      return;
    }
    camera.fov += this.appliedKick;
    this.fovKick = Math.max(0, this.fovKick - rawDelta * Math.max(12, this.fovKick * 9));
    this.appliedKick = this.fovKick < 0.01 ? 0 : this.fovKick;
    camera.fov -= this.appliedKick;
    camera.updateProjectionMatrix();
  }

  setMode (mode) {
    this.mode = mode;
    if (mode === 'showcase') {
      this.cinematicTime = 0;
      this.cinematicBlend = 0;
    }
  }

  resetBehind (yaw) {
    this.yaw = yaw;
    this.targetYaw = yaw;
  }

  shake (amount) {
    if (!this.engine.save.settings.shake) {
      return;
    }
    this.shakeAmount = Math.min(1.2, this.shakeAmount + amount);
  }

  cinematic (subject, duration) {
    this.cinematicSubject = subject;
    this.cinematicTime = duration;
  }

  update (rawDelta) {
    const camera = this.camera;
    if (this.mode === 'showcase') {
      this.showcaseTime += rawDelta;
      const sway = Math.sin(this.showcaseTime * 0.3) * 0.25;
      const horizontalShift = camera.aspect > 1.2 ? this.showcaseShift : 0;
      camera.position.set(Math.sin(sway) * 7.5 + horizontalShift, 2.6, Math.cos(sway) * 7.5);
      this.lookTarget.set(horizontalShift, 1.3, 0);
      camera.lookAt(this.lookTarget);
      return;
    }

    const player = this.engine.player.fighter;
    if (!player) {
      return;
    }
    const cameraDelta = this.engine.input.consumeCameraDelta();
    if (cameraDelta !== 0) {
      this.targetYaw -= cameraDelta * 0.006;
    }
    this.yaw += (this.targetYaw - this.yaw) * Math.min(1, rawDelta * 10);

    const scale = Math.max(0.75, player.currentScale || 1);
    let distance = this.distance * (scale > 1.5 ? 1.8 : 1);
    let pitch = this.pitch;
    let yaw = this.yaw;
    let height = 1.5 * Math.min(2.5, scale);

    const boss = this.engine.enemies.boss;
    if (boss && boss.alive && this.mode === 'play') {
      distance += Math.min(4, boss.height * 0.4);
    }

    if (this.cinematicTime > 0) {
      this.cinematicTime -= rawDelta;
      this.cinematicBlend = Math.min(1, this.cinematicBlend + rawDelta * 5);
    } else {
      this.cinematicBlend = Math.max(0, this.cinematicBlend - rawDelta * 2.5);
    }
    const subject = this.cinematicSubject && this.cinematicBlend > 0 ? this.cinematicSubject : player;
    const focusTarget = this.desired.set(subject.position.x, subject.position.y + (subject === player ? height : subject.height * 0.55), subject.position.z);

    if (this.cinematicBlend > 0) {
      const blend = this.cinematicBlend * this.cinematicBlend * (3 - 2 * this.cinematicBlend);
      const subjectYaw = subject.yaw + 0.6;
      const subjectDistance = subject === player ? 5.2 * Math.max(1, scale * 0.8) : Math.max(8, subject.height * 2.2);
      distance = distance + (subjectDistance - distance) * blend;
      pitch = pitch + (0.18 - pitch) * blend;
      let yawDifference = subjectYaw - yaw;
      while (yawDifference > Math.PI) {
        yawDifference -= Math.PI * 2;
      }
      while (yawDifference < -Math.PI) {
        yawDifference += Math.PI * 2;
      }
      yaw += yawDifference * blend;
    }

    this.focus.lerp(focusTarget, Math.min(1, rawDelta * 9));
    const horizontal = Math.cos(pitch) * distance;
    camera.position.set(
      this.focus.x + Math.sin(yaw) * horizontal,
      this.focus.y + Math.sin(pitch) * distance,
      this.focus.z + Math.cos(yaw) * horizontal
    );
    if (camera.position.y < this.focus.y - 0.5) {
      camera.position.y = this.focus.y - 0.5;
    }
    this.lookTarget.copy(this.focus);
    if (this.shakeAmount > 0.001) {
      const power = this.shakeAmount * this.shakeAmount * 0.6;
      camera.position.x += (Math.random() - 0.5) * power;
      camera.position.y += (Math.random() - 0.5) * power;
      camera.position.z += (Math.random() - 0.5) * power;
      this.shakeAmount = Math.max(0, this.shakeAmount - rawDelta * 2.6);
    }
    camera.lookAt(this.lookTarget);
    this.applyFovKick(rawDelta);
  }

  snapToPlayer () {
    const player = this.engine.player.fighter;
    if (player) {
      this.focus.set(player.position.x, player.position.y + 1.5, player.position.z);
    }
    this.cinematicTime = 0;
    this.cinematicBlend = 0;
    this.shakeAmount = 0;
    if (this.appliedKick) {
      this.camera.fov += this.appliedKick;
      this.camera.updateProjectionMatrix();
    }
    this.fovKick = 0;
    this.appliedKick = 0;
  }
}
