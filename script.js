document.addEventListener('DOMContentLoaded', () => {
    const engineSelect = document.getElementById('engine-select');
    const rpmSlider = document.getElementById('rpm-slider');
    const rpmValue = document.getElementById('rpm-value');
    const startButton = document.getElementById('start-button');
    const startIdleButton = document.getElementById('start-idle-button');
    const startVisualButton = document.getElementById('start-visual-button');
    const sweepButton = document.getElementById('sweep-button');
    const visualizer = document.getElementById('visualizer');
    const engineInfo = document.getElementById('engine-info');
    const audioStatus = document.getElementById('audio-status');
    const unlockAudioElement = document.getElementById('unlock-audio');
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

    function isMobile() {
        return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    }

    function logError(message) {
        console.error(message);
        const p = document.createElement('p');
        p.textContent = message;
        errorLog.appendChild(p);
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


    function playPulse() {
        logError(`playPulse called. Context state: ${audioContext ? audioContext.state : 'null'}`);
        if (!audioContext || audioContext.state !== 'running') {
            logError("playPulse returned early: context not running.");
            return;
        }

        const now = audioContext.currentTime;
        logError(`AudioContext currentTime: ${now}`);
        const gainNode = audioContext.createGain();
        gainNode.connect(audioContext.destination);

        const isMobileDevice = isMobile();
        const frequency = isMobileDevice ? 440 : 120;
        const duration = isMobileDevice ? 0.08 : 0.02;
        const attackTime = 0.005;
        logError(`Pulse params: freq=${frequency}, duration=${duration}`);

        // Create a volume envelope
        gainNode.gain.setValueAtTime(0, now);
        gainNode.gain.linearRampToValueAtTime(1, now + attackTime);
        gainNode.gain.linearRampToValueAtTime(0, now + duration);

        const oscillator = audioContext.createOscillator();
        oscillator.connect(gainNode);
        oscillator.type = isMobileDevice ? 'square' : 'sine';
        oscillator.frequency.setValueAtTime(frequency, now);

        // Keep a reference to the nodes to prevent garbage collection
        const nodeSet = { oscillator, gainNode };
        activeNodes.push(nodeSet);
        logError(`Node set pushed to activeNodes. Count: ${activeNodes.length}`);

        // Play the sound
        if (oscillator.start) {
            logError("Using oscillator.start()");
            oscillator.start(now);
            oscillator.stop(now + duration);
        } else {
            logError("Using oscillator.noteOn()");
            oscillator.noteOn(now);
            oscillator.noteOff(now + duration);
        }

        // Clean up the nodes after they have finished playing to prevent memory leaks
        const cleanupTime = (duration + 0.1) * 1000;
        logError(`Setting cleanup timeout for ${cleanupTime}ms`);
        setTimeout(() => {
            logError("Cleanup timeout fired. Disconnecting nodes.");
            oscillator.disconnect();
            gainNode.disconnect();
            // Remove the nodeSet from the activeNodes array
            const index = activeNodes.indexOf(nodeSet);
            if (index > -1) {
                activeNodes.splice(index, 1);
            }
            logError(`Node set removed. activeNodes count: ${activeNodes.length}`);
        }, cleanupTime);
    }

    function fireCylinder(cylinderNumber) {
        logError(`fireCylinder called for cylinder: ${cylinderNumber}`);
        const cylinder = document.getElementById(`cylinder-${cylinderNumber}`);
        if (cylinder) {
            // Clone and replace the node to restart the animation
            const newCylinder = cylinder.cloneNode(true);
            cylinder.parentNode.replaceChild(newCylinder, cylinder);
            
            newCylinder.classList.add('firing');
            playPulse();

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
            fireCylinder(cylinderToFire);
            
            fireIndex = (fireIndex + 1) % selectedEngine.cylinders;
            lastFireTime = timestamp;
        }

        animationFrameId = requestAnimationFrame(engineLoop);
    }

    function initAudio() {
        if (isAudioInitialized) {
            logError("Audio is already initialized.");
            return;
        }

        logError("Attempting to initialize audio...");

        // Create context if it doesn't exist.
        if (!audioContext) {
            try {
                // Use webkit prefix for older iOS versions
                audioContext = new (window.AudioContext || window.webkitAudioContext)();
                logError("New AudioContext created.");
            } catch (e) {
                logError(`Failed to create AudioContext: ${e}`);
                audioStatus.textContent = 'Audio: Not Supported';
                return;
            }
        }

        logError(`AudioContext state is: ${audioContext.state}`);

        const unlockAudio = () => {
            // The context must be resumed (or created) in a user gesture.
            // We also play a silent sound within the same gesture to ensure
            // the audio output is correctly routed on iOS.
            if (audioContext.state === 'suspended') {
                audioContext.resume().then(() => {
                    logError(`AudioContext resumed. New state: ${audioContext.state}`);
                    playSilentSoundAndFinalize();
                }).catch(e => {
                    logError(`AudioContext.resume() failed: ${e}`);
                    audioStatus.textContent = 'Audio: Error';
                });
            } else if (audioContext.state === 'running') {
                logError("AudioContext is already running.");
                playSilentSoundAndFinalize();
            }
        };

        const playSilentSoundAndFinalize = () => {
            // Create a silent buffer. This is a common technique to prime the audio system on iOS.
            const buffer = audioContext.createBuffer(1, 1, 22050); // 1 frame, 1 channel, 22050Hz sample rate
            const source = audioContext.createBufferSource();
            source.buffer = buffer;
            source.connect(audioContext.destination);
            
            // Use start for modern browsers, fall back to noteOn for older Safari versions
            if (source.start) {
                source.start(0);
            } else {
                source.noteOn(0);
            }
            logError("Played a silent sound to unlock/prime audio output.");

            // Finalize the UI setup
            isAudioInitialized = true;
            audioStatus.textContent = 'Audio: Active';
            audioUnlockGroup.style.display = 'none';
            engineControls.style.display = 'block';
            logError("Audio unlocked and ready.");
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

    setupVisualizer();
});
