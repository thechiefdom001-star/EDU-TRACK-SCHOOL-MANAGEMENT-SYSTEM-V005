(() => {
    const installContainer = document.getElementById('pwa-install');
    const installButton = document.getElementById('pwa-install-button');
    const helpPanel = document.getElementById('pwa-install-help');
    const helpMessage = document.getElementById('pwa-install-message');
    const closeButton = document.getElementById('pwa-install-close');
    if (!installContainer || !installButton || !helpPanel || !helpMessage || !closeButton) return;

    let installPrompt = null;
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    if (isStandalone) {
        installContainer.hidden = true;
        return;
    }

    if ('serviceWorker' in navigator && window.isSecureContext) {
        navigator.serviceWorker.register('./sw.js').catch(error => {
            console.error('Unable to register the app service worker:', error);
        });
    }

    window.addEventListener('beforeinstallprompt', event => {
        event.preventDefault();
        installPrompt = event;
    });

    window.addEventListener('appinstalled', () => {
        installContainer.hidden = true;
        installPrompt = null;
    });

    installButton.addEventListener('click', async () => {
        if (installPrompt) {
            const prompt = installPrompt;
            installPrompt = null;
            await prompt.prompt();
            const choice = await prompt.userChoice;
            if (choice.outcome === 'accepted') {
                installContainer.hidden = true;
            }
            return;
        }

        const userAgent = navigator.userAgent;
        const isAppleMobile = /iPhone|iPad|iPod/.test(userAgent) ||
            (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        helpMessage.textContent = isAppleMobile
            ? 'In Safari, tap Share, then choose “Add to Home Screen”.'
            : 'Open your browser menu and choose “Install app” or “Install this site as an app”. If that option is unavailable, try Chrome or Microsoft Edge.';
        helpPanel.hidden = false;
    });

    closeButton.addEventListener('click', () => {
        helpPanel.hidden = true;
    });
})();
