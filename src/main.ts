const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function initChrome(): void {
  const nav = document.getElementById("nav");
  const bar = document.getElementById("scroll-bar");
  const heroMedia = document.getElementById("hero-media");

  let ticking = false;
  const update = () => {
    ticking = false;
    const y = window.scrollY;
    if (nav) nav.classList.toggle("scrolled", y > 24);
    if (bar) {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const pct = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
      bar.style.transform = `scaleX(${pct})`;
    }
    if (heroMedia && !reducedMotion && y < window.innerHeight * 1.2) {
      const offset = y * 0.16;
      const scale = 1 + (y / window.innerHeight) * 0.05;
      heroMedia.style.transform = `translate3d(0, ${offset}px, 0) scale(${scale})`;
    }
  };

  update();
  window.addEventListener(
    "scroll",
    () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true },
  );
}

function initReveal(): void {
  const items = document.querySelectorAll<HTMLElement>(".reveal");
  if (reducedMotion || !("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("in"));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("in");
        io.unobserve(e.target);
      }
    },
    { threshold: 0.14 },
  );
  items.forEach((el, i) => {
    el.style.transitionDelay = `${(i % 4) * 75}ms`;
    io.observe(el);
  });
}

function initVideos(): void {
  const hero = document.querySelector<HTMLVideoElement>(".hero-video");
  if (hero) {
    hero.muted = true;
    hero.playsInline = true;
    const tryPlay = () => { hero.play().catch(() => {}); };
    tryPlay();
    document.addEventListener("visibilitychange", () => { if (!document.hidden) tryPlay(); });
    window.addEventListener("pointerdown", tryPlay, { once: true, passive: true });
  }

  const videos = document.querySelectorAll<HTMLVideoElement>(".auto-video");
  if (!videos.length) return;

  videos.forEach((vid) => {
    vid.muted = true;
    vid.playsInline = true;
    const bar = vid.parentElement?.querySelector<HTMLElement>(".reel-progress span");
    if (bar) {
      vid.addEventListener("timeupdate", () => {
        if (vid.duration > 0) {
          bar.style.width = `${(vid.currentTime / vid.duration) * 100}%`;
        }
      });
    }
  });

  if (!("IntersectionObserver" in window)) {
    videos.forEach((v) => v.play().catch(() => {}));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const vid = e.target as HTMLVideoElement;
        if (e.isIntersecting) {
          vid.play().catch(() => {});
        } else {
          vid.pause();
        }
      }
    },
    { threshold: 0.15 },
  );
  videos.forEach((v) => io.observe(v));
}

function initCounters(): void {
  const els = document.querySelectorAll<HTMLElement>("[data-count]");
  if (reducedMotion || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target as HTMLElement;
        io.unobserve(el);
        const target = Number(el.dataset.count);
        if (!target) continue;
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / 1100);
          el.textContent = Math.round(target * (1 - Math.pow(1 - t, 3))).toLocaleString("en-US");
          if (t < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }
    },
    { threshold: 0.3 },
  );
  els.forEach((el) => io.observe(el));
}

function initContact(): void {
  const form = document.getElementById("briefing-form") as HTMLFormElement | null;
  const status = document.getElementById("form-status");
  if (!form || !status) return;
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const button = form.querySelector("button");
    if (button) button.disabled = true;
    status.textContent = "Sending...";
    try {
      const res = await fetch("/api/briefing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
      form.reset();
      status.textContent = "Received. We will reply shortly.";
    } catch (err) {
      status.textContent = err instanceof Error ? err.message : "Something went wrong. Please try again.";
    } finally {
      if (button) button.disabled = false;
    }
  });
}

const year = document.getElementById("year");
if (year) year.textContent = String(new Date().getFullYear());

initChrome();
initReveal();
initVideos();
initCounters();
initContact();
