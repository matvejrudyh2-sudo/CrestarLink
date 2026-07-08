(function() {
    'use strict';

    if (typeof window.THREE === 'undefined') {
        console.warn('Three.js not loaded, skipping 3D planet');
    }

    // ===== STARFIELD CANVAS =====
    function initStarfield() {
        const canvas = document.getElementById('starfieldCanvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let width, height, dpr;
        const stars = [];
        const STAR_COUNT = 400;

        function resize() {
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            width = window.innerWidth;
            height = window.innerHeight;
            canvas.width = width * dpr;
            canvas.height = height * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        function createStars() {
            stars.length = 0;
            for (let i = 0; i < STAR_COUNT; i++) {
                stars.push({
                    x: Math.random() * width,
                    y: Math.random() * height,
                    r: Math.random() * 1.5 + 0.3,
                    speed: Math.random() * 0.3 + 0.05,
                    alpha: Math.random() * 0.6 + 0.2,
                    hue: Math.random() > 0.7 ? (Math.random() > 0.5 ? 190 : 280) : 0
                });
            }
        }

        let time = 0;

        function draw() {
            ctx.clearRect(0, 0, width, height);
            time += 0.002;

            for (const star of stars) {
                const flicker = Math.sin(time * 3 + star.x * 0.01 + star.y * 0.01) * 0.3 + 0.7;
                const alpha = star.alpha * flicker;

                if (star.hue) {
                    ctx.fillStyle = `hsla(${star.hue}, 80%, 70%, ${alpha})`;
                } else {
                    const gray = 180 + Math.floor(Math.sin(time + star.x) * 40);
                    ctx.fillStyle = `rgba(${gray}, ${gray + 10}, 255, ${alpha})`;
                }

                ctx.beginPath();
                ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
                ctx.fill();

                if (star.r > 1.2 && Math.random() > 0.98) {
                    ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.3})`;
                    ctx.shadowColor = 'rgba(73, 242, 255, 0.2)';
                    ctx.shadowBlur = 6;
                    ctx.beginPath();
                    ctx.arc(star.x, star.y, star.r * 1.5, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.shadowBlur = 0;
                }
            }

            requestAnimationFrame(draw);
        }

        resize();
        createStars();
        draw();

        window.addEventListener('resize', () => {
            resize();
            createStars();
        });
    }

    // ===== THREE.JS 3D PLANET =====
    function initThreePlanet() {
        if (typeof THREE === 'undefined') return;

        const container = document.getElementById('threePlanetContainer');
        if (!container) return;

        const scene = new THREE.Scene();

        const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 1000);
        camera.position.set(0, 0.5, 3.5);
        camera.lookAt(0, 0, 0);

        const renderer = new THREE.WebGLRenderer({
            alpha: true,
            antialias: true
        });
        renderer.setSize(container.clientWidth, container.clientHeight);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        container.appendChild(renderer.domElement);

        const geometry = new THREE.SphereGeometry(0.9, 64, 64);

        const textureLoader = new THREE.TextureLoader();
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');

        const gradient = ctx.createLinearGradient(0, 0, 0, 512);
        gradient.addColorStop(0, '#0a0a2e');
        gradient.addColorStop(0.2, '#1a1a4e');
        gradient.addColorStop(0.4, '#0d2244');
        gradient.addColorStop(0.6, '#1a0a3a');
        gradient.addColorStop(0.8, '#0d1a2e');
        gradient.addColorStop(1, '#05051a');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 1024, 512);

        for (let i = 0; i < 200; i++) {
            const x = Math.floor(Math.random() * 1024);
            const y = Math.floor(Math.random() * 512);
            const r = Math.random() * 3 + 1;
            const alpha = Math.random() * 0.4 + 0.1;
            const hue = Math.random() > 0.6 ? (Math.random() > 0.5 ? '73,242,255' : '163,108,255') : '255,255,255';
            ctx.fillStyle = `rgba(${hue}, ${alpha})`;
            ctx.shadowColor = `rgba(73, 242, 255, ${alpha * 0.3})`;
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.shadowBlur = 0;

        for (let i = 0; i < 30; i++) {
            const x = Math.floor(Math.random() * 1024);
            const y = Math.floor(Math.random() * 512);
            const w = Math.floor(Math.random() * 60 + 20);
            const h = Math.floor(Math.random() * 20 + 5);
            ctx.fillStyle = `rgba(73, 242, 255, ${Math.random() * 0.05 + 0.02})`;
            ctx.beginPath();
            ctx.ellipse(x, y, w, h, Math.random() * Math.PI, 0, Math.PI * 2);
            ctx.fill();
        }

        for (let i = 0; i < 15; i++) {
            const x = Math.floor(Math.random() * 1024);
            const y = Math.floor(Math.random() * 512);
            ctx.fillStyle = `rgba(163, 108, 255, ${Math.random() * 0.08 + 0.03})`;
            ctx.shadowColor = 'rgba(163, 108, 255, 0.1)';
            ctx.shadowBlur = 20;
            ctx.beginPath();
            ctx.arc(x, y, Math.random() * 30 + 10, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.shadowBlur = 0;

        const texture = new THREE.CanvasTexture(canvas);

        const material = new THREE.MeshPhongMaterial({
            map: texture,
            shininess: 15,
            specular: new THREE.Color(0x2244aa),
        });

        const planet = new THREE.Mesh(geometry, material);
        scene.add(planet);

        const glowGeometry = new THREE.SphereGeometry(0.92, 32, 32);
        const glowMaterial = new THREE.MeshBasicMaterial({
            color: 0x49f2ff,
            transparent: true,
            opacity: 0.06,
            side: THREE.BackSide
        });
        const glow = new THREE.Mesh(glowGeometry, glowMaterial);
        planet.add(glow);

        const ringGeometry = new THREE.RingGeometry(1.15, 1.4, 64);
        const ringMaterial = new THREE.MeshBasicMaterial({
            color: 0x49f2ff,
            transparent: true,
            opacity: 0.08,
            side: THREE.DoubleSide
        });
        const ring = new THREE.Mesh(ringGeometry, ringMaterial);
        ring.rotation.x = Math.PI * 0.4;
        ring.rotation.z = Math.PI * 0.1;
        scene.add(ring);

        const ring2Geometry = new THREE.RingGeometry(1.4, 1.55, 64);
        const ring2Material = new THREE.MeshBasicMaterial({
            color: 0xa36cff,
            transparent: true,
            opacity: 0.05,
            side: THREE.DoubleSide
        });
        const ring2 = new THREE.Mesh(ring2Geometry, ring2Material);
        ring2.rotation.x = Math.PI * 0.35;
        ring2.rotation.z = -Math.PI * 0.15;
        scene.add(ring2);

        const ambientLight = new THREE.AmbientLight(0x222266, 0.5);
        scene.add(ambientLight);

        const light1 = new THREE.DirectionalLight(0x49f2ff, 1.2);
        light1.position.set(2, 3, 4);
        scene.add(light1);

        const light2 = new THREE.DirectionalLight(0xa36cff, 0.6);
        light2.position.set(-3, -1, 2);
        scene.add(light2);

        let pointerX = 0;
        let pointerY = 0;
        let targetRotX = 0;
        let targetRotY = 0;

        document.addEventListener('mousemove', (e) => {
            const rect = container.getBoundingClientRect();
            pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
            pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        });

        function animate() {
            requestAnimationFrame(animate);

            targetRotY += (pointerX * 0.1 - targetRotY) * 0.05;
            targetRotX += (pointerY * 0.08 - targetRotX) * 0.05;

            planet.rotation.y += 0.003 + targetRotY * 0.002;
            planet.rotation.x = Math.sin(Date.now() * 0.0003) * 0.05 + targetRotX * 0.05;

            ring.rotation.y += 0.001;
            ring2.rotation.y -= 0.0008;

            renderer.render(scene, camera);
        }

        animate();

        let resizeTimeout;
        window.addEventListener('resize', () => {
            clearTimeout(resizeTimeout);
            resizeTimeout = setTimeout(() => {
                const w = container.clientWidth;
                const h = container.clientHeight;
                camera.aspect = w / h;
                camera.updateProjectionMatrix();
                renderer.setSize(w, h);
            }, 100);
        });
    }

    // ===== SCROLL REVEAL =====
    function initScrollReveal() {
        const sections = document.querySelectorAll('.section, .hero');
        sections.forEach(s => s.classList.add('reveal'));

        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('visible');
                }
            });
        }, { threshold: 0.1 });

        document.querySelectorAll('.reveal').forEach(el => observer.observe(el));

        document.querySelector('.hero')?.classList.add('visible');
    }

    // ===== NAVBAR SCROLL =====
    function initNavbar() {
        const navbar = document.getElementById('navbar');
        if (!navbar) return;

        let lastScroll = 0;
        window.addEventListener('scroll', () => {
            const scrollY = window.scrollY;
            if (scrollY > 50) {
                navbar.classList.add('scrolled');
            } else {
                navbar.classList.remove('scrolled');
            }
            lastScroll = scrollY;
        }, { passive: true });

        const panelBtn = document.getElementById('navOpenPanel');
        if (panelBtn) {
            panelBtn.addEventListener('click', () => {
                const panel = document.getElementById('app');
                if (panel) panel.scrollIntoView({ behavior: 'smooth' });
            });
        }

        const mobileToggle = document.getElementById('navMobileToggle');
        const navLinks = document.querySelector('.navbar-links');
        if (mobileToggle && navLinks) {
            mobileToggle.addEventListener('click', () => {
                navLinks.classList.toggle('open');
                mobileToggle.classList.toggle('open');
            });
        }
    }

    // ===== FAQ ACCORDION =====
    function initFAQ() {
        document.querySelectorAll('.faq-question').forEach(btn => {
            btn.addEventListener('click', () => {
                const item = btn.closest('.faq-item');
                const isOpen = item.classList.contains('open');
                document.querySelectorAll('.faq-item.open').forEach(i => i.classList.remove('open'));
                if (!isOpen) item.classList.add('open');
            });
        });
    }

    // ===== HERO CANVAS PARTICLE BACKGROUND =====
    function initHeroCanvas() {
        const canvas = document.getElementById('spaceHeroCanvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let width, height, dpr;
        const particles = [];
        const PARTICLE_COUNT = 80;

        function resize() {
            const rect = canvas.getBoundingClientRect();
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            width = Math.max(1, Math.floor(rect.width));
            height = Math.max(1, Math.floor(rect.height));
            canvas.width = Math.floor(width * dpr);
            canvas.height = Math.floor(height * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        function createParticles() {
            particles.length = 0;
            for (let i = 0; i < PARTICLE_COUNT; i++) {
                particles.push({
                    x: Math.random() * width,
                    y: Math.random() * height,
                    vx: (Math.random() - 0.5) * 0.3,
                    vy: (Math.random() - 0.5) * 0.3,
                    r: Math.random() * 2 + 0.5,
                    alpha: Math.random() * 0.5 + 0.1,
                    connections: []
                });
            }
        }

        let time = 0;

        function connectParticles() {
            for (let i = 0; i < particles.length; i++) {
                for (let j = i + 1; j < particles.length; j++) {
                    const dx = particles[i].x - particles[j].x;
                    const dy = particles[i].y - particles[j].y;
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    if (dist < 150) {
                        ctx.beginPath();
                        ctx.moveTo(particles[i].x, particles[i].y);
                        ctx.lineTo(particles[j].x, particles[j].y);
                        ctx.strokeStyle = `rgba(73, 242, 255, ${0.08 * (1 - dist / 150)})`;
                        ctx.lineWidth = 0.5;
                        ctx.stroke();
                    }
                }
            }
        }

        function drawParticles() {
            ctx.clearRect(0, 0, width, height);
            time += 0.003;

            connectParticles();

            for (const p of particles) {
                p.x += p.vx + Math.sin(time + p.y * 0.01) * 0.1;
                p.y += p.vy + Math.cos(time + p.x * 0.01) * 0.1;

                if (p.x < -10) p.x = width + 10;
                if (p.x > width + 10) p.x = -10;
                if (p.y < -10) p.y = height + 10;
                if (p.y > height + 10) p.y = -10;

                const flicker = Math.sin(time * 2 + p.x * 0.02) * 0.2 + 0.8;
                ctx.fillStyle = `rgba(73, 242, 255, ${p.alpha * flicker})`;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fill();
            }

            requestAnimationFrame(drawParticles);
        }

        resize();
        createParticles();
        drawParticles();

        window.addEventListener('resize', () => {
            resize();
            createParticles();
        });
    }

    // ===== PARALLAX ON MOUSE MOVE =====
    function initParallax() {
        const hero = document.querySelector('.hero');
        if (!hero) return;

        document.addEventListener('mousemove', (e) => {
            const x = (e.clientX / window.innerWidth - 0.5) * 2;
            const y = (e.clientY / window.innerHeight - 0.5) * 2;

            const title = hero.querySelector('.hero-title-line');
            if (title) {
                title.style.transform = `translate(${x * 8}px, ${y * 6}px)`;
            }

            const badge = hero.querySelector('.hero-badge');
            if (badge) {
                badge.style.transform = `translate(${x * 5}px, ${y * 4}px)`;
            }
        });
    }

    // ===== INIT ALL =====
    function init() {
        initStarfield();
        initThreePlanet();
        initHeroCanvas();
        initScrollReveal();
        initNavbar();
        initFAQ();
        initParallax();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
