// Audio instances
export const bgm = new Audio('audio/bgm.wav');
bgm.loop = true;
bgm.volume = 0.4;

export const shootSound = new Audio('audio/shoot.wav');
shootSound.volume = 0.2;

// Start BGM on first interaction
export function initAudio() {
    const startAudio = () => {
        playBGM();
        window.removeEventListener('click', startAudio);
        window.removeEventListener('keydown', startAudio);
    };
    window.addEventListener('click', startAudio);
    window.addEventListener('keydown', startAudio);
}

export function playBGM() {
    bgm.play().catch(e => {
        console.warn("BGM auto-play blocked, waiting for user interaction.", e);
    });
}

export function playShootSound(volume = 0.2) {
    const s = shootSound.cloneNode();
    s.volume = volume;
    s.play().catch(() => {});
}
