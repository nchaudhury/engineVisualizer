document.addEventListener('DOMContentLoaded', () => {
    const engineSelect = document.getElementById('engine-select');
    const rpmSlider = document.getElementById('rpm-slider');
    const rpmValue = document.getElementById('rpm-value');
    const startButton = document.getElementById('start-button');
    const startIdleButton = document.getElementById('start-idle-button');
    const startVisualButton = document.getElementById('start-visual-button');
    const sweepButton = document.getElementById('sweep-button');
    const v12MusicButton = document.getElementById('v12-music-button');
    const toneSlider = document.getElementById('tone-slider');
    const toneValue = document.getElementById('tone-value');
    const visualizer = document.getElementById('visualizer');
    const engineInfo = document.getElementById('engine-info');
    const audioStatus = document.getElementById('audio-status');
    const unlockAudioButton = document.getElementById('unlock-audio-button');
    const audioUnlockGroup = document.getElementById('audio-unlock-group');
    const engineControls = document.getElementById('engine-controls');
    const errorLog = document.getElementById('error-log');

    let audioContext;
    let isAudioInitialized = false;
    let isRunning = false;
    let sweepInterval;
    let animationFrameId;
    let lastFireTime = 0;
    let fireIndex = 0;
    let activeNodes = []; // Array to hold active audio nodes to prevent garbage collection

    const engineData = {
        inline3: { name: 'Inline 3', cylinders: 3, layout: [[1, 2, 3]], firingOrder: [1, 3, 2], firingIntervals: [240, 240, 240] },
        inline4: { name: 'Inline 4 (Flatplane)', cylinders: 4, layout: [[1, 2, 3, 4]], firingOrder: [1, 3, 4, 2], firingIntervals: [180, 180, 180, 180] },
        inline4_crossplane: { name: 'Inline 4 (Crossplane)', cylinders: 4, layout: [[1, 2, 3, 4]], firingOrder: [1, 3, 2, 4], firingIntervals: [270, 180, 90, 180] },
        inline5: { name: 'Inline 5', cylinders: 5, layout: [[1, 2, 3, 4, 5]], firingOrder: [1, 2, 4, 5, 3], firingIntervals: [144, 144, 144, 144, 144] },
        v4_narrow: { name: 'V4 (Narrow Angle)', cylinders: 4, layout: [[1, 3], [2, 4]], firingOrder: [1, 3, 2, 4], firingIntervals: [180, 193, 180, 167] },
        v6: { name: 'V6', cylinders: 6, layout: [[1, 3, 5], [2, 4, 6]], firingOrder: [1, 2, 3, 4, 5, 6], firingIntervals: [120, 120, 120, 120, 120, 120] },
        vr6: { name: 'VR6', cylinders: 6, layout: [[1, 3, 5], [2, 4, 6]], firingOrder: [1, 5, 3, 6, 2, 4], firingIntervals: [120, 120, 120, 120, 120, 120] },
        boxer4: { name: 'Boxer 4', cylinders: 4, layout: [[1, 3], [2, 4]], firingOrder: [1, 4, 3, 2], firingIntervals: [180, 180, 180, 180] },
        boxer6: { name: 'Boxer 6', cylinders: 6, layout: [[1, 3, 5], [2, 4, 6]], firingOrder: [1, 6, 2, 4, 3, 5], firingIntervals: [120, 120, 120, 120, 120, 120] },
        inline6: { name: 'Inline 6', cylinders: 6, layout: [[1, 2, 3, 4, 5, 6]], firingOrder: [1, 5, 3, 6, 2, 4], firingIntervals: [120, 120, 120, 120, 120, 120] },
        v8_crossplane: { name: 'V8 (Crossplane)', cylinders: 8, layout: [[1, 3, 5, 7], [2, 4, 6, 8]], firingOrder: [1, 8, 4, 3, 6, 5, 7, 2], firingIntervals: [90, 90, 90, 180, 90, 90, 90, 90] },
        v8_flatplane: { name: 'V8 (Flatplane)', cylinders: 8, layout: [[1, 3, 5, 7], [2, 4, 6, 8]], firingOrder: [1, 5, 2, 6, 4, 8, 3, 7], firingIntervals: [90, 90, 90, 90, 90, 90, 90, 90] },
        v10: { name: 'V10', cylinders: 10, layout: [[1, 3, 5, 7, 9], [2, 4, 6, 8, 10]], firingOrder: [1, 6, 5, 10, 2, 7, 3, 8, 4, 9], firingIntervals: [72, 72, 72, 72, 72, 72, 72, 72, 72, 72] },
        v12: { name: 'V12', cylinders: 12, layout: [[1, 3, 5, 7, 9, 11], [2, 4, 6, 8, 10, 12]], firingOrder: [1, 7, 5, 11, 3, 9, 6, 12, 2, 8, 4, 10], firingIntervals: [60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60] }
    };

    function logError(message) {
        // All logging now goes only to the console to avoid UI side-effects.
        console.error(message);
    }

    function setupVisualizer() {
        visualizer.innerHTML = '';
        engineInfo.innerHTML = '';
        visualizer.className = ''; // Reset class
        const selectedEngine = engineData[engineSelect.value];
        visualizer.classList.add(`layout-${selectedEngine.cylinders}-cyl`);

        selectedEngine.layout.forEach(row => {
            const rowDiv = document.createElement('div');
            rowDiv.className = 'cylinder-row';
            row.forEach(cylNumber => {
                const cylinder = document.createElement('div');
                cylinder.className = 'cylinder';
                cylinder.id = `cylinder-${cylNumber}`;
                cylinder.textContent = cylNumber;
                rowDiv.appendChild(cylinder);
            });
            visualizer.appendChild(rowDiv);
        });

        const firingOrderText = selectedEngine.firingOrder.join(' - ');
        const intervalsText = selectedEngine.firingIntervals.join('° - ') + '°';

        engineInfo.innerHTML = `
            <h3>${selectedEngine.name}</h3>
            <p><strong>Firing Order:</strong> ${firingOrderText}</p>
            <p><strong>Crank Spacing:</strong> ${intervalsText}</p>
        `;
    }

    function playPulse(cylinderNumber, rpm) {
        if (!audioContext || audioContext.state !== 'running') {
            return;
        }

        const now = audioContext.currentTime;
        const gainNode = audioContext.createGain();
        gainNode.connect(audioContext.destination);

        const toneSliderValue = parseFloat(toneSlider.value);
        const baseFrequency = 120;
        const disharmonyFactor = 20; // Controls the max pitch difference
        const frequency = baseFrequency + (cylinderNumber - 1) * disharmonyFactor * toneSliderValue;
        const duration = 30 / rpm;
        
        // Simplified envelope for maximum compatibility
        gainNode.gain.setValueAtTime(1, now);
        gainNode.gain.linearRampToValueAtTime(0.0001, now + duration);

        const oscillator = audioContext.createOscillator();
        oscillator.connect(gainNode);
        oscillator.type = 'sine'; // Use a smooth sine wave for all devices
        oscillator.frequency.setValueAtTime(frequency, now);

        const nodeSet = { oscillator, gainNode };
        activeNodes.push(nodeSet);

        // Use a tiny delay on start to ensure the audio thread is ready
        const startTime = now + 0.001;
        if (oscillator.start) {
            oscillator.start(startTime);
            oscillator.stop(startTime + duration);
        } else {
            oscillator.noteOn(startTime);
            oscillator.noteOff(startTime + duration);
        }

        setTimeout(() => {
            oscillator.disconnect();
            gainNode.disconnect();
            const index = activeNodes.indexOf(nodeSet);
            if (index > -1) {
                activeNodes.splice(index, 1);
            }
        }, (duration + 0.1) * 1000);
    }

    function fireCylinder(cylinderNumber, rpm) {
        const cylinder = document.getElementById(`cylinder-${cylinderNumber}`);
        if (cylinder) {
            // Clone and replace the node to restart the animation
            const newCylinder = cylinder.cloneNode(true);
            cylinder.parentNode.replaceChild(newCylinder, cylinder);
            
            newCylinder.classList.add('firing');
            playPulse(cylinderNumber, rpm);

            // No need for setTimeout to remove the class, animation handles the visual state
        }
    }

    function engineLoop(timestamp) {
        if (!isRunning) return;

        const rpm = parseInt(rpmSlider.value);
        const selectedEngine = engineData[engineSelect.value];
        const crankRotationTime = 60 / rpm;

        const angleDiff = selectedEngine.firingIntervals[fireIndex];
        const delay = (angleDiff / 360) * crankRotationTime * 1000; // in ms

        if (timestamp - lastFireTime >= delay) {
            const cylinderToFire = selectedEngine.firingOrder[fireIndex];
            fireCylinder(cylinderToFire, rpm);
            
            fireIndex = (fireIndex + 1) % selectedEngine.cylinders;
            lastFireTime = timestamp;
        }

        animationFrameId = requestAnimationFrame(engineLoop);
    }

    function initAudio() {
        if (isAudioInitialized) {
            return;
        }
        
        // Always create a new context on user gesture for maximum iOS compatibility.
        try {
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
        } catch (e) {
            audioStatus.textContent = 'Audio: Not Supported';
            return;
        }

        const unlockAudio = () => {
            if (audioContext.state === 'suspended') {
                audioContext.resume().then(() => {
                    playSilentSoundAndFinalize();
                }).catch(e => {
                    audioStatus.textContent = 'Audio: Error';
                });
            } else if (audioContext.state === 'running') {
                playSilentSoundAndFinalize();
            }
        };

        const playSilentSoundAndFinalize = () => {
            const buffer = audioContext.createBuffer(1, 1, 22050);
            const source = audioContext.createBufferSource();
            source.buffer = buffer;
            source.connect(audioContext.destination);
            
            if (source.start) {
                source.start(0);
            } else {
                source.noteOn(0);
            }

            isAudioInitialized = true;
            audioStatus.textContent = 'Audio: Active';
            audioUnlockGroup.style.display = 'none';
            engineControls.style.display = 'block';
        };

        unlockAudio();
    }

    function startEngine() {
        toggleEngineState();
    }

    function toggleEngineState() {
        if (isRunning) {
            isRunning = false;
            cancelAnimationFrame(animationFrameId);
            startButton.textContent = 'Start Engine';
        } else {
            isRunning = true;
            fireIndex = 0;
            lastFireTime = performance.now();
            animationFrameId = requestAnimationFrame(engineLoop);
            startButton.textContent = 'Stop Engine';
        }
    }

    function startIdle() {
        rpmSlider.value = 1500;
        rpmValue.textContent = 1500;
        if (!isRunning) {
            startEngine();
        }
    }

    function startVisual() {
        rpmSlider.value = 200;
        rpmValue.textContent = 200;
        if (!isRunning) {
            startEngine();
        }
    }

    function startSweep() {
        if (!isAudioInitialized) {
            // This should not happen if the UI logic is correct
            return;
        }

        if (sweepInterval) {
            clearInterval(sweepInterval);
            sweepInterval = null;
            sweepButton.textContent = 'Sweep RPM';
            if (isRunning) {
                startEngine(); // Stop the engine
            }
            return;
        }

        if (!isRunning) {
            startEngine();
        }

        sweepButton.textContent = 'Stop Sweep';
        let currentRpm = 1000;
        rpmSlider.value = currentRpm;
        rpmValue.textContent = currentRpm;

        sweepInterval = setInterval(() => {
            currentRpm += 50; 
            if (currentRpm > 10000) {
                currentRpm = 10000;
                clearInterval(sweepInterval);
                sweepInterval = null;
                sweepButton.textContent = 'Sweep RPM';
                startEngine(); // Stop engine after sweep
            }
            rpmSlider.value = currentRpm;
            rpmValue.textContent = currentRpm;
        }, 100);
    }

    rpmSlider.addEventListener('input', () => {
        rpmValue.textContent = rpmSlider.value;
        // The loop will automatically pick up the new RPM value, no restart needed.
    });

    toneSlider.addEventListener('input', () => {
        toneValue.textContent = toneSlider.value;
    });

    engineSelect.addEventListener('change', () => {
        const wasRunning = isRunning;
        if (wasRunning) {
            startEngine(); // Stop engine
        }
        setupVisualizer();
        if (wasRunning) {
            startEngine(); // Restart with new engine
        }
    });

    startButton.addEventListener('click', startEngine);
    sweepButton.addEventListener('click', startSweep);
    startIdleButton.addEventListener('click', startIdle);
    startVisualButton.addEventListener('click', startVisual);
    unlockAudioButton.addEventListener('click', initAudio);

    v12MusicButton.addEventListener('click', () => {
        engineSelect.value = 'v12';
        setupVisualizer();

        rpmSlider.value = 50;
        rpmValue.textContent = 50;

        toneSlider.value = 1;
        toneValue.textContent = 1;

        if (!isRunning) {
            startEngine();
        }
    });

    setupVisualizer();
});
