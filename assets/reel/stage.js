// One clock drives the scene, the project link, and the filmstrip.
(() => {
  const root = document.querySelector(".screening");
  const el = (selector) => root.querySelector(selector);
  const film = el("#motion-film"),
    play = el("#play-reel"),
    audio = el("#audio-reel");
  const seek = el("#seek"),
    full = el("#full-reel"),
    enter = el("#try-scene");
  const scenes = [...root.querySelectorAll(".cuts button")];
  const links = [...root.querySelectorAll("#reel-notes li a")];
  const still = el("#still"),
    message = el("#film-state");
  let active = -1,
    pending = null,
    frame,
    failed = false;
  const stamp = (t) => "0:" + String(Math.floor(t)).padStart(2, "0");

  function paint(time) {
    const index = scenes.findLastIndex(
      (button) => time >= Number(button.dataset.start),
    );
    if (index < 0) return;
    if (index !== active) {
      active = index;
      const shot = scenes[active];
      scenes.forEach((button) =>
        button.setAttribute("aria-pressed", String(button === shot)),
      );
      el(".scene-link strong").textContent = shot.dataset.title;
      enter.querySelector("span").textContent = shot.dataset.action;
      enter.href = links[active].href;
      if (failed) still.src = shot.querySelector("img").src;
    }
    seek.value = time;
    seek.style.setProperty("--pos", (time / Number(seek.max)) * 100 + "%");
    const position = stamp(time);
    if (
      el("#position").textContent !== position ||
      !seek.hasAttribute("aria-valuetext")
    ) {
      el("#position").textContent = position;
      seek.setAttribute(
        "aria-valuetext",
        position + " of 0:30, " + scenes[active].dataset.title,
      );
    }
  }

  function reflect() {
    const paused = film.paused || film.ended;
    const label = !paused
      ? "Pause"
      : film.ended
        ? "Replay"
        : (pending ?? film.currentTime) > 0
          ? "Resume"
          : "Play reel";
    play
      .querySelector("path")
      .setAttribute(
        "d",
        paused ? "M6 3v18l15-9z" : "M5 3h5v18H5zM14 3h5v18h-5z",
      );
    play.querySelector("span").textContent = label;
    const sound = film.muted ? "Unmute" : "Mute";
    audio.title = sound;
    audio.setAttribute("aria-label", sound);
    audio
      .querySelector(".waves")
      .setAttribute(
        "d",
        film.muted
          ? "M16 9l6 6m0-6-6 6"
          : "M15.5 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14",
      );
  }

  function tick() {
    cancelAnimationFrame(frame);
    if (pending === null && !film.seeking) paint(film.currentTime);
    if (!film.paused && !film.ended) frame = requestAnimationFrame(tick);
  }

  function applySeek() {
    if (pending === null || !film.readyState) return;
    film.currentTime = pending;
    pending = null;
    reflect();
  }

  function jump(time) {
    paint(time);
    if (failed) return;
    pending = time;
    if (film.readyState) applySeek();
    else if (film.networkState !== HTMLMediaElement.NETWORK_LOADING)
      film.load();
  }

  function bookmark() {
    // A project visit and Back should return to the scene the visitor chose.
    const hash = "#reel/" + scenes[active].dataset.slug;
    try {
      history.replaceState(history.state, "", hash);
    } catch {}
  }
  function route() {
    const shot = scenes.find(
      (s) => location.hash === "#reel/" + s.dataset.slug,
    );
    if (shot) {
      film.pause();
      jump(Number(shot.dataset.start));
      document.getElementById("reel").scrollIntoView({ behavior: "instant" });
    } else if (location.hash === "#reel" && film.currentTime > 0) jump(0);
  }
  function unavailable() {
    if (failed) return;
    failed = true;
    cancelAnimationFrame(frame);
    still.hidden = false;
    still.src = scenes[active].querySelector("img").src;
    film.hidden =
      play.hidden =
      audio.hidden =
      full.hidden =
      el(".timeline").hidden =
        true;
    message.textContent =
      "The film couldn’t load. Pick a still below to open its project.";
  }
  async function toggle() {
    if (!film.paused) return film.pause();
    if (film.ended) jump(0);
    message.textContent = "";
    try {
      await film.play();
    } catch (error) {
      if (film.error) unavailable();
      else if (error.name !== "AbortError")
        message.textContent =
          "Playback was blocked. Try muting the reel or use the scene guide.";
    }
  }

  film.addEventListener("loadedmetadata", applySeek);
  film.addEventListener("play", () => {
    document.querySelectorAll(".viewer video").forEach((v) => v.pause());
    reflect();
    tick();
  });
  for (const name of ["pause", "ended", "seeked"])
    film.addEventListener(name, () => {
      if (!failed) {
        tick();
        reflect();
      }
    });
  film.addEventListener("volumechange", reflect);
  film.addEventListener("error", unavailable);
  play.addEventListener("click", toggle);
  audio.addEventListener("click", () => {
    film.muted = !film.muted;
  });
  seek.addEventListener("input", () => jump(Number(seek.value)));
  seek.addEventListener("change", bookmark);
  scenes.forEach((shot, i) => {
    shot.addEventListener("click", () => {
      jump(Number(shot.dataset.start));
      bookmark();
    });
    shot.addEventListener("keydown", (event) => {
      const next = {
        ArrowLeft: i - 1,
        ArrowRight: i + 1,
        Home: 0,
        End: scenes.length - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      const button = scenes.at(next % scenes.length);
      button.focus();
      button.click();
    });
  });

  // Freeze the target when a visitor is about to follow it across a cut.
  for (const event of ["focus", "pointerdown", "pointerenter"])
    enter.addEventListener(event, () => film.pause());
  enter.addEventListener("click", bookmark);
  window.addEventListener("hashchange", route);
  window.addEventListener("pagehide", () => film.pause());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) film.pause();
  });
  document.addEventListener(
    "play",
    (event) => {
      if (event.target !== film && event.target instanceof HTMLMediaElement)
        film.pause();
    },
    true,
  );
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      if (
        !entry.isIntersecting &&
        !document.fullscreenElement &&
        !film.webkitDisplayingFullscreen
      )
        film.pause();
    }).observe(el(".projection"));
  }
  if (
    (film.requestFullscreen && document.fullscreenEnabled) ||
    film.webkitEnterFullscreen
  ) {
    full.hidden = false;
    const restore = () => {
      if (document.fullscreenElement !== film) film.controls = false;
    };
    document.addEventListener("fullscreenchange", restore);
    film.addEventListener("webkitendfullscreen", restore);
    full.addEventListener("click", async () => {
      film.controls = true;
      if (!film.readyState) film.load();
      try {
        if (film.requestFullscreen && document.fullscreenEnabled)
          await film.requestFullscreen();
        else film.webkitEnterFullscreen();
      } catch {
        restore();
        message.textContent =
          "Full screen is unavailable. Play the reel here or download it from the scene guide.";
      }
    });
  }
  paint(0);
  reflect();
  route();
  if (film.error) unavailable();
})();
