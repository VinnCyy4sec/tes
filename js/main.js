'use strict';

(function () {
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');

  const BIRTHDAY_WISHES = [
    'Пусть рядом всегда будет тепло, которое согревает даже в самые тихие вечера.',
    'Пусть впереди ждут дороги, полные света, вдохновения и спокойной радости.',
    'Пусть каждое маленькое чудо находит тебя именно в нужный момент.',
    'Пусть твоя улыбка всегда остаётся таким же ярким огоньком для этого мира.',
    'Пусть этот год подарит тебе лёгкость, гармонию и исполнение заветных желаний.'
  ];

  const dom = {
    root: document.documentElement,
    body: document.body,
    canvas: document.getElementById('sky-canvas'),
    header: document.getElementById('site-header'),
    navToggle: document.getElementById('nav-toggle'),
    navMenu: document.getElementById('nav-menu'),
    navLinks: Array.from(document.querySelectorAll('.nav-link')),
    openingScreen: document.getElementById('opening-screen'),
    startBtn: document.getElementById('start-journey-btn'),
    mainContent: document.getElementById('main-content'),
    replayNavBtn: document.getElementById('replay-nav-btn'),
    replayUniverseBtn: document.getElementById('replay-opening-btn'),
    wishBtn: document.getElementById('wish-light-btn'),
    wishOutput: document.getElementById('wish-light-output'),
    letterEnvelope: document.getElementById('letter-envelope'),
    letterToggleBtn: document.getElementById('letter-toggle-btn'),
    letterBody: document.getElementById('letter-body'),
    memoryCards: Array.from(document.querySelectorAll('.memory-card')),
    tiltCards: Array.from(document.querySelectorAll('[data-tilt-card]')),
    lightbox: document.getElementById('memory-lightbox'),
    lightboxImg: document.getElementById('lightbox-img'),
    lightboxCaption: document.getElementById('lightbox-caption'),
    lightboxCloseBtn: document.getElementById('lightbox-close-btn'),
    revealBlocks: Array.from(document.querySelectorAll('.reveal-block')),
    sections: Array.from(document.querySelectorAll('.main-content .section[id]'))
  };

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  /* ------------------------------------------------------------------------
     1. 3D Sky Canvas: Perspective Starfield, Light Trails, Motes & Bursts
     ------------------------------------------------------------------------ */
  function createSkyController(canvas) {
    if (!canvas) {
      return {
        spawnBurst: function () {},
        setCameraOffset: function () {},
        triggerWarp: function () {}
      };
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        spawnBurst: function () {},
        setCameraOffset: function () {},
        triggerWarp: function () {}
      };
    }

    let width = 0;
    let height = 0;
    let dpr = 1;
    let stars = [];
    let motes = [];
    let trails = [];
    let bursts = [];
    let rafId = null;
    let lastTime = 0;
    let camOffsetX = 0;
    let camOffsetY = 0;
    let warpSpeed = 0;

    function randomBetween(min, max) {
      return min + Math.random() * (max - min);
    }

    function resetStar(star, farOnly) {
      star.nx = randomBetween(-1.25, 1.25);
      star.ny = randomBetween(-1.25, 1.25);
      star.z = farOnly ? randomBetween(1.4, 1.95) : randomBetween(0.28, 1.95);
    }

    function buildParticles() {
      const area = width * height;
      const isCompact = width < 768;
      const starCount = isCompact
        ? Math.max(45, Math.min(82, Math.floor(area / 12000)))
        : Math.max(70, Math.min(145, Math.floor(area / 10500)));
      const moteCount = isCompact
        ? Math.max(12, Math.min(20, Math.floor(area / 45000)))
        : Math.max(18, Math.min(34, Math.floor(area / 42000)));
      const trailCount = isCompact ? 2 : 4;

      stars = Array.from({ length: starCount }, function () {
        const toneRoll = Math.random();
        let color = '246, 239, 226';
        if (toneRoll > 0.7) {
          color = '255, 225, 168';
        } else if (toneRoll > 0.52) {
          color = '184, 174, 224';
        }

        const star = {
          nx: 0,
          ny: 0,
          z: 1,
          radius: randomBetween(0.75, 1.75),
          baseAlpha: randomBetween(0.32, 0.9),
          twinkleSpeed: randomBetween(0.65, 1.95),
          phase: randomBetween(0, Math.PI * 2),
          color: color
        };
        resetStar(star, false);
        return star;
      });

      motes = Array.from({ length: moteCount }, function () {
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          depth: randomBetween(0.55, 1.35),
          radius: randomBetween(1.4, 3.0),
          speedY: randomBetween(7, 17),
          driftX: randomBetween(-5, 5),
          alpha: randomBetween(0.18, 0.52),
          phase: randomBetween(0, Math.PI * 2)
        };
      });

      trails = Array.from({ length: trailCount }, function (_, index) {
        return {
          yRatio: randomBetween(0.18, 0.82),
          progress: randomBetween(0, 1),
          speed: randomBetween(0.035, 0.065),
          amplitude: randomBetween(18, 46),
          phase: index * 1.7,
          length: randomBetween(90, 170),
          isLavender: index % 2 === 1
        };
      });
    }

    function resize() {
      const maxDpr = window.innerWidth < 768 ? 1.5 : 2;
      dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildParticles();
      if (motionQuery.matches) {
        drawFrame(0, 0);
      }
    }

    function drawFrame(nowSeconds, dt) {
      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.5;
      const halfW = width * 0.62;
      const halfH = height * 0.62;
      const focal = 0.92;

      if (warpSpeed > 0.001 && dt > 0) {
        warpSpeed = Math.max(0, warpSpeed - dt * 1.35);
      } else if (warpSpeed <= 0.001) {
        warpSpeed = 0;
      }

      const zVelocity = 0.028 + warpSpeed;

      // 1. 3D Perspective Starfield
      for (let i = 0; i < stars.length; i += 1) {
        const star = stars[i];
        if (!motionQuery.matches && dt > 0) {
          star.z -= zVelocity * dt;
          if (star.z <= 0.2) {
            resetStar(star, true);
          }
        }

        const perspectiveScale = focal / star.z;
        const px = cx + (star.nx * halfW + camOffsetX * 36) * perspectiveScale;
        const py = cy + (star.ny * halfH + camOffsetY * 26) * perspectiveScale;

        if (px < -20 || px > width + 20 || py < -20 || py > height + 20) {
          if (!motionQuery.matches && star.z < 0.7) {
            resetStar(star, true);
          }
          continue;
        }

        const depthFade = clamp(1.28 - star.z * 0.52, 0.22, 1);
        const twinkle = motionQuery.matches
          ? 1
          : 0.66 + 0.34 * Math.sin(nowSeconds * star.twinkleSpeed + star.phase);
        const alpha = star.baseAlpha * depthFade * twinkle;
        const r = clamp(star.radius * perspectiveScale * 0.9, 0.45, 3.2);

        // Subtle star streak when moving forward during journey start
        if (warpSpeed > 0.08) {
          const prevScale = focal / (star.z + warpSpeed * 0.14);
          const prevX = cx + (star.nx * halfW + camOffsetX * 36) * prevScale;
          const prevY = cy + (star.ny * halfH + camOffsetY * 26) * prevScale;
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(px, py);
          ctx.strokeStyle = 'rgba(' + star.color + ', ' + (alpha * 0.68).toFixed(3) + ')';
          ctx.lineWidth = r * 0.95;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + star.color + ', ' + alpha.toFixed(3) + ')';
        ctx.fill();
      }

      // 2. Subtle Light Trails gliding across depth
      if (!motionQuery.matches) {
        for (let t = 0; t < trails.length; t += 1) {
          const trail = trails[t];
          if (dt > 0) {
            trail.progress += trail.speed * dt;
            if (trail.progress > 1.25) {
              trail.progress = -0.25;
              trail.yRatio = randomBetween(0.16, 0.84);
            }
          }

          const headX = trail.progress * width;
          const tailX = headX - trail.length;
          const baseY = trail.yRatio * height;
          const headY = baseY + Math.sin(trail.progress * 5 + trail.phase) * trail.amplitude;
          const tailY = baseY + Math.sin((trail.progress - 0.12) * 5 + trail.phase) * trail.amplitude;

          const trailGrad = ctx.createLinearGradient(tailX, tailY, headX, headY);
          const rgb = trail.isLavender ? '184, 174, 224' : '255, 225, 168';
          trailGrad.addColorStop(0, 'rgba(' + rgb + ', 0)');
          trailGrad.addColorStop(0.7, 'rgba(' + rgb + ', 0.14)');
          trailGrad.addColorStop(1, 'rgba(' + rgb + ', 0.36)');

          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.quadraticCurveTo((tailX + headX) * 0.5, (tailY + headY) * 0.5 - 12, headX, headY);
          ctx.strokeStyle = trailGrad;
          ctx.lineWidth = 1.6;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(headX, headY, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(' + rgb + ', 0.45)';
          ctx.fill();
        }
      }

      // 3. Floating Golden Light Motes
      for (let j = 0; j < motes.length; j += 1) {
        const mote = motes[j];
        if (!motionQuery.matches && dt > 0) {
          mote.y -= mote.speedY * mote.depth * dt;
          mote.x += (mote.driftX + Math.sin(nowSeconds * 0.7 + mote.phase) * 5) * mote.depth * dt;
          if (mote.y < -18) {
            mote.y = height + 18;
            mote.x = Math.random() * width;
          }
          if (mote.x < -18) {
            mote.x = width + 18;
          } else if (mote.x > width + 18) {
            mote.x = -18;
          }
        }

        const drawX = mote.x + camOffsetX * 18 * mote.depth;
        const drawY = mote.y + camOffsetY * 14 * mote.depth;
        const glowRadius = mote.radius * mote.depth * 4.2;

        const glow = ctx.createRadialGradient(drawX, drawY, 0, drawX, drawY, glowRadius);
        glow.addColorStop(0, 'rgba(255, 227, 174, ' + mote.alpha.toFixed(3) + ')');
        glow.addColorStop(0.45, 'rgba(244, 200, 122, ' + (mote.alpha * 0.35).toFixed(3) + ')');
        glow.addColorStop(1, 'rgba(244, 200, 122, 0)');

        ctx.beginPath();
        ctx.arc(drawX, drawY, glowRadius, 0, Math.PI * 2);
        ctx.fillStyle = glow;
        ctx.fill();
      }

      // 4. Interactive Golden Bursts
      if (!motionQuery.matches && bursts.length > 0) {
        for (let k = bursts.length - 1; k >= 0; k -= 1) {
          const p = bursts[k];
          p.life += dt;
          if (p.life >= p.maxLife) {
            bursts.splice(k, 1);
            continue;
          }

          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy -= 14 * dt;

          const progress = p.life / p.maxLife;
          const alpha = (1 - progress) * 0.85;
          const radius = p.size * (1 - progress * 0.35);

          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius * 3.5);
          grad.addColorStop(0, 'rgba(255, 236, 194, ' + alpha.toFixed(3) + ')');
          grad.addColorStop(0.5, 'rgba(244, 200, 122, ' + (alpha * 0.4).toFixed(3) + ')');
          grad.addColorStop(1, 'rgba(244, 200, 122, 0)');

          ctx.beginPath();
          ctx.arc(p.x, p.y, radius * 3.5, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
        }
      }
    }

    function tick(timestamp) {
      const nowSeconds = timestamp * 0.001;
      const dt = lastTime ? Math.min(0.05, (timestamp - lastTime) * 0.001) : 0.016;
      lastTime = timestamp;

      drawFrame(nowSeconds, dt);

      if (!motionQuery.matches && !document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    }

    function start() {
      if (motionQuery.matches) {
        drawFrame(0, 0);
        return;
      }
      if (!rafId && !document.hidden) {
        lastTime = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    }

    function stop() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function spawnBurst(originX, originY, count) {
      if (motionQuery.matches) {
        return;
      }
      const total = count || 18;
      for (let i = 0; i < total; i += 1) {
        const angle = randomBetween(0, Math.PI * 2);
        const speed = randomBetween(24, 92);
        bursts.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 18,
          size: randomBetween(1.6, 3.3),
          life: 0,
          maxLife: randomBetween(0.9, 1.7)
        });
      }
    }

    function setCameraOffset(nx, ny) {
      camOffsetX = nx;
      camOffsetY = ny;
    }

    function triggerWarp() {
      if (!motionQuery.matches) {
        warpSpeed = 1.25;
      }
    }

    resize();
    start();

    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stop();
      } else {
        start();
      }
    });

    if (typeof motionQuery.addEventListener === 'function') {
      motionQuery.addEventListener('change', function () {
        if (motionQuery.matches) {
          stop();
          drawFrame(0, 0);
        } else {
          start();
        }
      });
    }

    return {
      spawnBurst: spawnBurst,
      setCameraOffset: setCameraOffset,
      triggerWarp: triggerWarp
    };
  }

  const skyController = createSkyController(dom.canvas);

  function burstFromElement(el, count) {
    if (!el) {
      return;
    }
    const rect = el.getBoundingClientRect();
    skyController.spawnBurst(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5, count);
  }

  /* ------------------------------------------------------------------------
     2. 3D Opening Camera Parallax (Desktop Fine Pointer)
     ------------------------------------------------------------------------ */
  function initOpeningCameraParallax() {
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let camRaf = null;

    function applyCamera() {
      camRaf = null;
      if (motionQuery.matches || !finePointerQuery.matches) {
        dom.root.style.setProperty('--cam-rx', '0deg');
        dom.root.style.setProperty('--cam-ry', '0deg');
        dom.root.style.setProperty('--cam-tx', '0px');
        dom.root.style.setProperty('--cam-ty', '0px');
        skyController.setCameraOffset(0, 0);
        return;
      }

      currentX += (targetX - currentX) * 0.085;
      currentY += (targetY - currentY) * 0.085;

      const rx = (-currentY * 5.2).toFixed(3) + 'deg';
      const ry = (currentX * 6.5).toFixed(3) + 'deg';
      const tx = (currentX * 14).toFixed(2) + 'px';
      const ty = (currentY * 10).toFixed(2) + 'px';

      dom.root.style.setProperty('--cam-rx', rx);
      dom.root.style.setProperty('--cam-ry', ry);
      dom.root.style.setProperty('--cam-tx', tx);
      dom.root.style.setProperty('--cam-ty', ty);
      skyController.setCameraOffset(currentX, currentY);

      if (Math.abs(targetX - currentX) > 0.002 || Math.abs(targetY - currentY) > 0.002) {
        camRaf = window.requestAnimationFrame(applyCamera);
      }
    }

    function scheduleCamera() {
      if (!camRaf) {
        camRaf = window.requestAnimationFrame(applyCamera);
      }
    }

    window.addEventListener(
      'pointermove',
      function (event) {
        if (motionQuery.matches || !finePointerQuery.matches) {
          return;
        }
        const w = window.innerWidth || 1;
        const h = window.innerHeight || 1;
        targetX = clamp((event.clientX / w - 0.5) * 2, -1, 1);
        targetY = clamp((event.clientY / h - 0.5) * 2, -1, 1);
        scheduleCamera();
      },
      { passive: true }
    );

    window.addEventListener('blur', function () {
      targetX = 0;
      targetY = 0;
      scheduleCamera();
    });
  }

  /* ------------------------------------------------------------------------
     3. Multi-Depth Scroll Parallax
     ------------------------------------------------------------------------ */
  function initParallax() {
    let ticking = false;

    function updateParallax() {
      ticking = false;
      if (motionQuery.matches || dom.body.classList.contains('journey-pending')) {
        dom.root.style.setProperty('--parallax-far', '0px');
        dom.root.style.setProperty('--parallax-mid', '0px');
        dom.root.style.setProperty('--parallax-near', '0px');
        return;
      }

      const scrollY = window.scrollY;
      const far = Math.min(scrollY * 0.08, 120);
      const mid = Math.min(scrollY * 0.16, 200);
      const near = Math.min(scrollY * 0.24, 280);

      dom.root.style.setProperty('--parallax-far', far.toFixed(1) + 'px');
      dom.root.style.setProperty('--parallax-mid', mid.toFixed(1) + 'px');
      dom.root.style.setProperty('--parallax-near', near.toFixed(1) + 'px');
    }

    window.addEventListener(
      'scroll',
      function () {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(updateParallax);
        }
      },
      { passive: true }
    );
  }

  /* ------------------------------------------------------------------------
     4. 3D Pointer Tilt for Sky Memories Gallery
     ------------------------------------------------------------------------ */
  function initMemoryTilt() {
    if (!dom.tiltCards.length) {
      return;
    }

    dom.tiltCards.forEach(function (card) {
      let frameRaf = null;
      let nextRx = 0;
      let nextRy = 0;
      let glareX = 50;
      let glareY = 50;
      let active = false;

      function renderTilt() {
        frameRaf = null;
        if (motionQuery.matches || !finePointerQuery.matches) {
          return;
        }
        if (active) {
          card.style.setProperty('--tilt-rx', nextRx.toFixed(2) + 'deg');
          card.style.setProperty('--tilt-ry', nextRy.toFixed(2) + 'deg');
          card.style.setProperty('--glare-x', glareX.toFixed(1) + '%');
          card.style.setProperty('--glare-y', glareY.toFixed(1) + '%');
          card.style.setProperty('--glare-opacity', '1');
        } else {
          card.style.setProperty('--tilt-rx', '0deg');
          card.style.setProperty('--tilt-ry', '0deg');
          card.style.setProperty('--glare-opacity', '0');
        }
      }

      card.addEventListener('pointerenter', function () {
        if (motionQuery.matches || !finePointerQuery.matches) {
          return;
        }
        const parentCard = card.closest('.memory-card');
        if (parentCard && parentCard.classList.contains('is-missing')) {
          return;
        }
        active = true;
        card.classList.add('is-tilting');
      });

      card.addEventListener(
        'pointermove',
        function (event) {
          if (!active || motionQuery.matches || !finePointerQuery.matches) {
            return;
          }
          const rect = card.getBoundingClientRect();
          if (!rect.width || !rect.height) {
            return;
          }
          const px = clamp((event.clientX - rect.left) / rect.width, 0, 1);
          const py = clamp((event.clientY - rect.top) / rect.height, 0, 1);

          nextRx = (0.5 - py) * 11;
          nextRy = (px - 0.5) * 13;
          glareX = px * 100;
          glareY = py * 100;

          if (!frameRaf) {
            frameRaf = window.requestAnimationFrame(renderTilt);
          }
        },
        { passive: true }
      );

      card.addEventListener('pointerleave', function () {
        active = false;
        card.classList.remove('is-tilting');
        if (!frameRaf) {
          frameRaf = window.requestAnimationFrame(renderTilt);
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
     5. Navigation Drawer & Smooth Scroll
     ------------------------------------------------------------------------ */
  function setNavOpen(isOpen) {
    if (!dom.navToggle || !dom.navMenu) {
      return;
    }
    dom.navToggle.setAttribute('aria-expanded', String(isOpen));
    dom.navToggle.setAttribute('aria-label', isOpen ? 'Закрыть меню' : 'Открыть меню');
    dom.navMenu.classList.toggle('is-open', isOpen);
  }

  function initNavigation() {
    if (dom.navToggle) {
      dom.navToggle.addEventListener('click', function () {
        const expanded = dom.navToggle.getAttribute('aria-expanded') === 'true';
        setNavOpen(!expanded);
      });
    }

    dom.navLinks.forEach(function (link) {
      link.addEventListener('click', function () {
        setNavOpen(false);
      });
    });

    document.addEventListener('click', function (event) {
      if (!dom.navMenu || !dom.navMenu.classList.contains('is-open')) {
        return;
      }
      if (!dom.header.contains(event.target)) {
        setNavOpen(false);
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && dom.navMenu && dom.navMenu.classList.contains('is-open')) {
        setNavOpen(false);
        if (dom.navToggle) {
          dom.navToggle.focus();
        }
      }
    });
  }

  /* ------------------------------------------------------------------------
     6. Opening Experience & Cinematic Camera Entry / Replay Flow
     ------------------------------------------------------------------------ */
  function initJourneyFlow() {
    let journeyActive = false;

    function startJourney() {
      if (journeyActive) {
        return;
      }
      journeyActive = true;
      burstFromElement(dom.startBtn, 28);
      skyController.triggerWarp();

      dom.mainContent.hidden = false;
      dom.body.classList.remove('journey-pending');
      dom.openingScreen.classList.add('is-exiting');
      dom.openingScreen.setAttribute('aria-hidden', 'true');

      window.requestAnimationFrame(function () {
        dom.mainContent.classList.add('is-revealed');
        dom.header.classList.add('is-visible');
        dom.header.setAttribute('aria-hidden', 'false');
      });

      const dismissDelay = motionQuery.matches ? 20 : 920;
      window.setTimeout(function () {
        if (journeyActive) {
          dom.openingScreen.classList.add('is-dismissed');
        }
      }, dismissDelay);

      window.scrollTo({ top: 0, behavior: 'auto' });
    }

    function replayOpening() {
      journeyActive = false;
      setNavOpen(false);

      dom.header.classList.remove('is-visible');
      dom.header.setAttribute('aria-hidden', 'true');

      window.scrollTo({
        top: 0,
        behavior: motionQuery.matches ? 'auto' : 'smooth'
      });

      dom.openingScreen.classList.remove('is-dismissed', 'is-exiting');
      dom.openingScreen.setAttribute('aria-hidden', 'false');
      dom.body.classList.add('journey-pending');

      const content = dom.openingScreen.querySelector('.opening-screen__content');
      if (content && !motionQuery.matches) {
        content.style.animation = 'none';
        void content.offsetWidth;
        content.style.animation = '';
      }

      const hideMainDelay = motionQuery.matches ? 20 : 480;
      dom.mainContent.classList.remove('is-revealed');
      window.setTimeout(function () {
        if (!journeyActive) {
          dom.mainContent.hidden = true;
        }
      }, hideMainDelay);

      if (dom.startBtn) {
        dom.startBtn.focus({ preventScroll: true });
      }
    }

    if (dom.startBtn) {
      dom.startBtn.addEventListener('click', startJourney);
    }
    if (dom.replayNavBtn) {
      dom.replayNavBtn.addEventListener('click', replayOpening);
    }
    if (dom.replayUniverseBtn) {
      dom.replayUniverseBtn.addEventListener('click', replayOpening);
    }
  }

  /* ------------------------------------------------------------------------
     7. Interactive Birthday Light Button
     ------------------------------------------------------------------------ */
  function initWishButton() {
    if (!dom.wishBtn || !dom.wishOutput) {
      return;
    }

    let wishIndex = -1;

    dom.wishBtn.addEventListener('click', function () {
      burstFromElement(dom.wishBtn, 22);
      wishIndex = (wishIndex + 1) % BIRTHDAY_WISHES.length;

      dom.wishOutput.classList.remove('is-shown');
      window.requestAnimationFrame(function () {
        dom.wishOutput.textContent = BIRTHDAY_WISHES[wishIndex];
        dom.wishOutput.classList.add('is-shown');
      });
    });
  }

  /* ------------------------------------------------------------------------
     8. 3D Envelope & Digital Letter Opening Interaction
     ------------------------------------------------------------------------ */
  function initLetter() {
    if (!dom.letterEnvelope || !dom.letterToggleBtn || !dom.letterBody) {
      return;
    }

    const paper = dom.letterEnvelope.querySelector('.letter-paper');
    if (!paper) {
      return;
    }

    dom.letterToggleBtn.addEventListener('click', function () {
      const isOpen = paper.classList.contains('is-open');

      if (!isOpen) {
        dom.letterBody.hidden = false;
        dom.letterToggleBtn.setAttribute('aria-expanded', 'true');
        dom.letterToggleBtn.textContent = 'Свернуть письмо';
        burstFromElement(dom.letterToggleBtn, 16);
        window.requestAnimationFrame(function () {
          dom.letterEnvelope.classList.add('is-open');
          paper.classList.add('is-open');
        });
      } else {
        dom.letterEnvelope.classList.remove('is-open');
        paper.classList.remove('is-open');
        dom.letterToggleBtn.setAttribute('aria-expanded', 'false');
        dom.letterToggleBtn.textContent = 'Открыть письмо';

        const hideDelay = motionQuery.matches ? 20 : 750;
        window.setTimeout(function () {
          if (!paper.classList.contains('is-open')) {
            dom.letterBody.hidden = true;
          }
        }, hideDelay);
      }
    });
  }

  /* ------------------------------------------------------------------------
     9. Sky Memories Image Fallback & Lightbox
     ------------------------------------------------------------------------ */
  function initMemories() {
    let lastFocusedTrigger = null;

    function openLightbox(src, alt, caption, trigger) {
      if (!dom.lightbox || !dom.lightboxImg || !dom.lightboxCaption) {
        return;
      }
      lastFocusedTrigger = trigger || null;
      dom.lightboxImg.src = src;
      dom.lightboxImg.alt = alt || '';
      dom.lightboxCaption.textContent = caption || '';
      dom.lightbox.hidden = false;
      dom.body.classList.add('lightbox-open');
      if (dom.lightboxCloseBtn) {
        dom.lightboxCloseBtn.focus();
      }
    }

    function closeLightbox() {
      if (!dom.lightbox || dom.lightbox.hidden) {
        return;
      }
      dom.lightbox.hidden = true;
      dom.lightboxImg.src = '';
      dom.body.classList.remove('lightbox-open');
      if (lastFocusedTrigger) {
        lastFocusedTrigger.focus();
        lastFocusedTrigger = null;
      }
    }

    dom.memoryCards.forEach(function (card) {
      const img = card.querySelector('.memory-card__img');
      const trigger = card.querySelector('.memory-card__trigger');

      if (!img || !trigger) {
        return;
      }

      function markMissing() {
        card.classList.add('is-missing');
        trigger.setAttribute('aria-disabled', 'true');
      }

      function markLoaded() {
        card.classList.remove('is-missing');
        trigger.removeAttribute('aria-disabled');
      }

      if (img.complete) {
        if (img.naturalWidth === 0) {
          markMissing();
        } else {
          markLoaded();
        }
      }

      img.addEventListener('error', markMissing);
      img.addEventListener('load', markLoaded);

      trigger.addEventListener('click', function () {
        if (card.classList.contains('is-missing')) {
          return;
        }
        const src = trigger.getAttribute('data-lightbox-src') || img.getAttribute('src');
        const caption = trigger.getAttribute('data-lightbox-caption') || '';
        openLightbox(src, img.getAttribute('alt'), caption, trigger);
      });
    });

    if (dom.lightboxCloseBtn) {
      dom.lightboxCloseBtn.addEventListener('click', closeLightbox);
    }

    if (dom.lightbox) {
      dom.lightbox.addEventListener('click', function (event) {
        if (event.target.hasAttribute('data-lightbox-close')) {
          closeLightbox();
        }
      });
    }

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && dom.lightbox && !dom.lightbox.hidden) {
        closeLightbox();
      }
    });
  }

  /* ------------------------------------------------------------------------
     10. Scroll Reveal & Active Navigation Observer
     ------------------------------------------------------------------------ */
  function initScrollObservers() {
    if (!('IntersectionObserver' in window)) {
      dom.revealBlocks.forEach(function (block) {
        block.classList.add('is-visible');
      });
      return;
    }

    const revealObserver = new IntersectionObserver(
      function (entries, observer) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.14,
        rootMargin: '0px 0px -40px 0px'
      }
    );

    dom.revealBlocks.forEach(function (block) {
      revealObserver.observe(block);
    });

    const sectionObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) {
            return;
          }
          const activeId = '#' + entry.target.id;
          dom.navLinks.forEach(function (link) {
            link.classList.toggle('is-active', link.getAttribute('href') === activeId);
          });
        });
      },
      {
        threshold: 0.45
      }
    );

    dom.sections.forEach(function (section) {
      sectionObserver.observe(section);
    });
  }

  /* Initialize Modules */
  initOpeningCameraParallax();
  initParallax();
  initMemoryTilt();
  initNavigation();
  initJourneyFlow();
  initWishButton();
  initLetter();
  initMemories();
  initScrollObservers();
})();
