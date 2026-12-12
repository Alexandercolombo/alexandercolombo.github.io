// Short, silent cuts of the instruments. Loading a different study is always a visitor action.
(() => {
  const viewer = document.querySelector(".viewer");
  const slides = [...viewer.querySelectorAll(".slide")];
  const clips = new Set([
    "darkroom",
    "watchmaker",
    "linotype",
    "canal",
    "organ",
    "relay",
    "benchtrace",
  ]);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const toggle = document.createElement("button");
  toggle.className = "motion-toggle";
  const plate = viewer.querySelector(".plate-count");
  plate.before(toggle);
  let selected,
    video,
    delay,
    visible = false,
    paused = false;
  function label(text, icon) {
    toggle.textContent = text;
    toggle.dataset.symbol = icon;
    toggle.setAttribute(
      "aria-label",
      text + " for " + selected.querySelector("h2").textContent,
    );
  }
  const progress = document.createElement("span");
  progress.className = "study-progress";
  progress.setAttribute("aria-hidden", "true");
  function stop() {
    progress.remove();
    clearTimeout(delay);
    if (!video) return;
    video.pause();
    video.remove();
    video = null;
  }
  function start() {
    clearTimeout(delay);
    if (!video) {
      const player = document.createElement("video");
      player.className = "study-cut";
      player.muted = true;
      player.playsInline = true;
      player.disablePictureInPicture = true;
      player.setAttribute("aria-hidden", "true");
      player.setAttribute("tabindex", "-1");
      player.src =
        "assets/studies/" +
        selected.querySelector("[data-project]").dataset.project +
        ".mp4";
      player.addEventListener("playing", () => {
        if (video !== player) return;
        if (!reduce.matches) {
          player.after(progress);
          progress.style.transform =
            "scaleX(" + player.currentTime / player.duration + ")";
        }
        player.classList.add("ready");
        label("Pause preview", "Ⅱ");
      });
      player.addEventListener("timeupdate", () => {
        if (player === video && player.duration > 0)
          progress.style.transform =
            "scaleX(" + Math.min(1, player.currentTime / player.duration) + ")";
      });
      player.addEventListener("pause", () => {
        if (video === player && !player.ended) label("Resume preview", "▶");
      });
      player.addEventListener("ended", () => {
        if (video !== player) return;
        progress.remove();
        label("Replay preview", "↺");
        player.classList.remove("ready");
      });
      player.addEventListener("error", () => {
        if (video === player) {
          stop();
          toggle.hidden = true;
        }
      });
      selected.querySelector(".specimen").append(player);
      video = player;
    }
    const active = video;
    if (active.ended) active.currentTime = 0;
    active.play().catch(() => {
      if (video === active) label("Play preview", "▶");
    });
  }
  function cue() {
    stop();
    selected = slides.find((s) => !s.hidden);
    toggle.hidden = !clips.has(
      selected.querySelector("[data-project]").dataset.project,
    );
    label("Play preview", "▶");
    if (
      !toggle.hidden &&
      !paused &&
      !reduce.matches &&
      !navigator.connection?.saveData
    ) {
      delay = setTimeout(() => {
        if (
          visible &&
          !document.hidden &&
          document.querySelector("#motion-film").paused &&
          !document.querySelector("dialog[open]")
        )
          start();
      }, 480);
    }
  }
  toggle.onclick = () => {
    if (video && !video.paused) {
      paused = true;
      video.pause();
    } else {
      paused = false;
      start();
    }
  };
  new IntersectionObserver((entries) => {
    visible = entries.at(-1).isIntersecting;
    if (!visible) video?.pause();
  }).observe(viewer);
  new MutationObserver(cue).observe(viewer.querySelector(".slides"), {
    subtree: true,
    attributes: true,
    attributeFilter: ["hidden"],
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) video?.pause();
  });
  // Deliberate horizontal swipes have the same behavior as the visible arrow buttons.
  let origin;
  viewer.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch" || !e.target.closest(".specimen")) return;
    if (!e.isPrimary) {
      origin = null;
      return;
    }
    origin = { x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  viewer.addEventListener("pointercancel", () => {
    origin = null;
  });
  viewer.addEventListener("pointerup", (e) => {
    if (!origin || e.pointerId !== origin.id) return;
    const dx = e.clientX - origin.x,
      dy = e.clientY - origin.y;
    origin = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      viewer
        .querySelector(
          dx < 0
            ? '[aria-label="Next flagship"]'
            : '[aria-label="Previous flagship"]',
        )
        .click();
    }
  });
  reduce.addEventListener("change", cue);
  cue();

  // A full-size proof travels with the note. Native scrolling keeps pinch zoom and keyboard pan.
  const note = document.querySelector("dialog");
  const expand = document.createElement("button");
  expand.className = "open-proof";
  expand.setAttribute("aria-label", "Enlarge image");
  expand.innerHTML =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M6 10h8m-4-4v8"/></svg>';
  new MutationObserver(() => {
    if (!note.open) return;
    video?.pause();
    const field = note.querySelector(".evidence-pic");
    if (field && !field.querySelector(".comparison")) field.append(expand);
  }).observe(note, { attributes: true, attributeFilter: ["open"] });
  expand.onclick = async () => {
    const image = note.querySelector(".evidence-pic img").cloneNode();
    const lightbox = document.createElement("dialog");
    lightbox.className = "proof-view";
    lightbox.setAttribute("aria-label", "Enlarged project image");
    lightbox.innerHTML =
      '<div class="proof-tools"><strong></strong><button class="proof-size"></button><button aria-label="Close enlarged image" autofocus>×</button></div><div class="proof-pan" tabindex="0" role="region" aria-label="Image detail"></div><p></p>';
    lightbox.querySelector("strong").textContent =
      note.querySelector("h2").textContent;
    lightbox.querySelector("p").textContent = image.alt;
    const pan = lightbox.querySelector(".proof-pan");
    pan.append(image);
    const size = lightbox.querySelector(".proof-size");
    function scale(zoomed) {
      pan.classList.toggle("zoomed", zoomed);
      size.textContent = zoomed ? "Fit image" : "Zoom in";
      pan.scrollLeft = (pan.scrollWidth - pan.clientWidth) / 2;
      pan.scrollTop = (pan.scrollHeight - pan.clientHeight) / 2;
    }
    image.onclick = size.onclick = () =>
      scale(!pan.classList.contains("zoomed"));
    lightbox.querySelector("button:last-child").onclick = () =>
      lightbox.close();
    lightbox.onclick = (e) => {
      if (e.target === lightbox) lightbox.close();
    };
    lightbox.onclose = () => {
      lightbox.remove();
      expand.focus({ preventScroll: true });
    };
    document.body.append(lightbox);
    lightbox.showModal();
    scale(false);
    await image.decode().catch(() => {});
    if (
      lightbox.open &&
      pan.clientWidth < 640 &&
      image.naturalWidth > pan.clientWidth
    )
      scale(true);
  };
})();
