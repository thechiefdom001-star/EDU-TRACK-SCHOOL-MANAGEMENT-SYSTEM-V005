(() => {
    const installContainer = document.getElementById('pwa-install');
    const installButton = document.getElementById('pwa-install-button');
    const helpPanel = document.getElementById('pwa-install-help');
    const helpMessage = document.getElementById('pwa-install-message');
    const closeButton = document.getElementById('pwa-install-close');
    const schoolNameElement = document.getElementById('pwa-install-school-name');
    const schoolLogoElement = document.getElementById('pwa-install-school-logo');
    const manifestLink = document.querySelector('link[rel="manifest"]');
    if (!installContainer || !installButton || !helpPanel || !helpMessage || !closeButton || !manifestLink) return;

    const storageKey = 'edutrack_cbc_data';
    const appUrl = new URL('./', document.baseURI).href;
    let activeSchoolName = null;
    let activeSchoolLogo = null;

    const readSettings = () => {
        try {
            const storedData = localStorage.getItem(storageKey);
            return storedData ? JSON.parse(storedData).settings || {} : {};
        } catch (error) {
            console.error('Unable to read school branding for app installation:', error);
            return {};
        }
    };

    const updateBranding = settings => {
        const schoolName = typeof settings?.schoolName === 'string' && settings.schoolName.trim()
            ? settings.schoolName.trim()
            : 'School Manager';
        const schoolLogo = typeof settings?.schoolLogo === 'string' ? settings.schoolLogo.trim() : '';
        if (schoolName === activeSchoolName && schoolLogo === activeSchoolLogo) return;
        activeSchoolName = schoolName;
        activeSchoolLogo = schoolLogo;

        let logoUrl = new URL('./icons/icon-192.png', document.baseURI).href;
        if (schoolLogo) {
            try {
                logoUrl = /^(data:|blob:|https?:)/i.test(schoolLogo)
                    ? schoolLogo
                    : new URL(schoolLogo, document.baseURI).href;
            } catch (error) {
                console.warn('Invalid school logo URL for app installation:', error);
            }
        }
        const manifest = {
            id: appUrl,
            name: schoolName,
            short_name: schoolName,
            description: `${schoolName} school management application`,
            start_url: appUrl,
            scope: appUrl,
            display: 'standalone',
            background_color: '#f8fafc',
            theme_color: '#2563eb',
            icons: [{ src: logoUrl, sizes: 'any', purpose: 'any' }]
        };
        const manifestUrl = URL.createObjectURL(new Blob([JSON.stringify(manifest)], {
            type: 'application/manifest+json'
        }));
        manifestLink.href = manifestUrl;

        document.title = schoolName;
        const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
        if (appleTitle) appleTitle.content = schoolName;

        let appleIcon = document.querySelector('link[rel="apple-touch-icon"]');
        if (!appleIcon) {
            appleIcon = document.createElement('link');
            appleIcon.rel = 'apple-touch-icon';
            document.head.appendChild(appleIcon);
        }
        appleIcon.href = logoUrl;

        if (schoolNameElement) schoolNameElement.textContent = schoolName;
        if (schoolLogoElement) {
            schoolLogoElement.src = logoUrl;
            schoolLogoElement.alt = `${schoolName} logo`;
            schoolLogoElement.hidden = false;
        }
    };

    updateBranding(readSettings());
    window.addEventListener('edutrack:settings-updated', event => updateBranding(event.detail || {}));
    window.addEventListener('storage', event => {
        if (event.key === storageKey) updateBranding(readSettings());
    });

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
