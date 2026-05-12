// Device detection and routing for MagAtelier
(function() {
    function detectDevice() {
        const ua = navigator.userAgent;
        const isMobile = /Android|iPhone|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua);
        const isTablet = /iPad|Android(?!.*Mobile)/i.test(ua);
        const w = window.innerWidth;
        const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

        if (isMobile || (hasTouch && w < 768)) return 'mobile';
        if (isTablet && w < 1024) return 'mobile';
        return 'desktop';
    }

    window.MagAtelier = window.MagAtelier || {};
    window.MagAtelier.device = detectDevice();
    window.MagAtelier.detectDevice = detectDevice;
})();
