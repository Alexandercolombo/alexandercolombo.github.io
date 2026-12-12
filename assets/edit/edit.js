// Three independent H.264 shots share one 15-second AAC score. The same Blob
// is previewed and saved. All source files are local, including under file://.
(() => {
  const clips = [["glass", "Under Glass", "Under Glass", "under-glass"], ["skyletter", "Skyletter", "Skyletter", "skyletter"], ["watchmaker", "Watchmaker", "Watchmaker’s Bench", "watchmakers-bench"], ["snow-line", "The Snow Line", "The Snow Line", "snow-line"], ["linotype", "Linotype ’52", "Linotype ’52", "linotype-52"], ["nightwatch", "Nightwatch", "Nightwatch", "nightwatch"], ["darkroom", "Darkroom ’79", "Darkroom ’79", "darkroom-79"], ["canal", "Canal Lock", "Canal Lock & HydroDam", "canal-lock-3d"], ["organ", "Bell tower", "Pipe Organ & Bell Tower", "pipe-organ-3d"], ["relay", "Relay & Flux", "Relay & Flux", "relay-and-flux"], ["afterlight", "Afterlight", "Afterlight", "starchart-41n/#trails"], ["benchtrace", "BenchTrace", "BenchTrace 24V", "benchtrace-24v"]];
  const byId = new Map(clips.map((row) => [row[0], row]));
  const themes = ["drift", "pulse"];
  const defaults = ["glass", "watchmaker", "nightwatch"];
  const local = location.protocol === "file:";
  const base = new URL("./", document.currentScript.src);
  const cache = new Map();
  const bytes = (str) => {
    const data = atob(str),
      out = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i++) out[i] = data.charCodeAt(i);
    return out;
  };
  function asset(key) {
    if (cache.has(key)) return cache.get(key);
    const task = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const done = () => {
        script.remove();
        if (!script.media) return reject(Error("Missing media"));
        try {
          const { bytes: payload, ...info } = script.media;
          const data = bytes(payload);
          if (info.header) info.header = bytes(info.header);
          else if (
            info.sizes.length !== 120 ||
            info.sizes.reduce((a, b) => a + b, 0) !== data.length
          )
            throw Error("Invalid clip");
          resolve({ ...info, data });
        } catch (err) {
          reject(err);
        }
      };
      script.onload = script.onerror = done;
      script.src = new URL(key + ".js", base);
      document.head.append(script);
    });
    cache.set(key, task);
    task.catch(() => cache.delete(key));
    return task;
  }
  function tag(name, size) {
    const buffer = new Uint8Array(8);
    new DataView(buffer.buffer).setUint32(0, 8 + size);
    buffer.set(new TextEncoder().encode(name), 4);
    return buffer;
  }
  function encode(shots, music, edit) {
    const h = music.header.slice(),
      v = new DataView(h.buffer);
    // Each clip has an IDR frame at zero and 120 display-order samples.
    const pictureSize = shots.reduce((n, shot) => n + shot.data.length, 0);
    let pos = music.sizes;
    for (const shot of shots)
      for (const n of shot.sizes) {
        v.setUint32(pos, n);
        pos += 4;
      }
    v.setUint32(music.video, h.length + 8);
    v.setUint32(music.audio, h.length + 8 + pictureSize);
    // A small, fixed-size, standard free box holds only the edit decisions.
    const tail = new Uint8Array(96);
    tail.set(new TextEncoder().encode("INMOTION/1 " + edit));
    return new Blob(
      [
        h,
        tag("mdat", pictureSize + music.data.length),
        ...shots.map((s) => s.data),
        music.data,
        tag("free", tail.length),
        tail,
      ],
      { type: "video/mp4" },
    );
  }
  function parse(edit) {
    const [list, theme, ...rest] = edit.split("/");
    const ids = list.split(".");
    if (
      rest.length ||
      !themes.includes(theme) ||
      ids.length !== 3 ||
      new Set(ids).size !== 3 ||
      !ids.every((key) => byId.has(key))
    )
      return null;
    return { ids, theme };
  }
  const template = document.querySelector("#cut");
  const launch = document.querySelector(".make-cut");
  const panel = template.content.firstElementChild.cloneNode(true);
  const $ = (id) => panel.querySelector("#" + id);
  const video = $("cut-film"),
    play = $("cut-play"),
    seek = $("cut-seek"),
    audio = $("cut-audio");
  const wait = $("cut-wait"),
    status = $("cut-status"),
    save = $("save-cut"),
    score = $("cut-score");
  const slots = [],
    choices = new Map();
  let shots = defaults.slice(),
    target = 0,
    mediaURL,
    version = 0,
    reading = 0,
    previous = "",
    savedScroll = 0;
  let playingFrame,
    waiting = false,
    pendingTime = 0;
  const edit = () => shots.join(".") + "/" + score.value;
  const stamp = (t) => "0:" + String(Math.floor(t)).padStart(2, "0");
  const cover = (id) => new URL(id + ".jpg", base).href;
  function showMessage(text = "") {
    status.textContent = text;
    $("manual-link").hidden = true;
  }
  const poster = window.createPoster({panel, $, edit, byId, parse, video, remember});
  function remember() {
    try {
      history.replaceState(history.state, "", (poster.active() ? "#poster/" : "#cut/") + edit());
    } catch {}
  }
  function reflect() {
    const paused = video.paused || video.ended;
    play.setAttribute(
      "aria-label",
      paused ? (video.ended ? "Replay" : "Play") : "Pause",
    );
    play
      .querySelector("path")
      .setAttribute(
        "d",
        paused ? "M6 3v18l15-9z" : "M5 3h5v18H5zM14 3h5v18h-5z",
      );
    $("stage-play").hidden = !paused || waiting || !!video.error;
    $("stage-play").setAttribute(
      "aria-label",
      video.ended ? "Replay your reel" : "Play your reel",
    );
    audio.setAttribute("aria-label", video.muted ? "Unmute" : "Mute");
    audio
      .querySelector(".wave")
      .setAttribute(
        "d",
        video.muted ? "M16 9l6 6m0-6-6 6" : "M15 8q4 4 0 8m3-11q7 7 0 14",
      );
  }
  function paint(t) {
    seek.value = t;
    seek.style.setProperty("--at", (t / 15) * 100 + "%");
    const k = Math.min(2, Math.floor(t / 5));
    if ($("cut-time").textContent !== stamp(t))
      $("cut-time").textContent = stamp(t);
    seek.setAttribute(
      "aria-valuetext",
      stamp(t) + " of 0:15, " + byId.get(shots[k])[2],
    );
    slots.forEach((b, i) => {
      b.classList.toggle("current", k === i);
      b.style.setProperty(
        "--progress",
        Math.min(100, Math.max(0, (t - i * 5) * 20)) + "%",
      );
    });
  }
  function tick() {
    cancelAnimationFrame(playingFrame);
    if (!waiting) paint(video.currentTime);
    if (!video.paused && !video.ended)
      playingFrame = requestAnimationFrame(tick);
  }
  function selection() {
    for (const [key, button] of choices) {
      const i = shots.indexOf(key),
        label = byId.get(key)[2];
      button.querySelector("b").textContent = i < 0 ? "" : i + 1;
      button.setAttribute("aria-pressed", String(i >= 0));
      button.classList.toggle("chosen", i === target);
      button.setAttribute(
        "aria-label",
        i === target
          ? label + ", current shot " + (i + 1)
          : i < 0
            ? "Use " + label + " for shot " + (target + 1)
            : "Swap " + label + " with shot " + (target + 1),
      );
    }
    slots.forEach((button, i) => {
      const key = shots[i];
      button.setAttribute("aria-pressed", String(i === target));
      button.setAttribute(
        "aria-label",
        "Edit shot " + (i + 1) + ", " + byId.get(key)[2],
      );
      button.querySelector("img").src = cover(key);
      button.querySelector("span").textContent = byId.get(key)[1];
    });
    $("cut-target").textContent = "shot " + (target + 1);
    const link = $("cut-visit"),
      [, , name, path] = byId.get(shots[target]);
    link.querySelector("span").textContent = name;
    const [dir, part = ""] = path.split("/");
    link.href = "./play/" + dir + "/" + (local ? "index.html" : "") + part;
    if (panel.open) remember();
  }
  function position(t) {
    video.pause();
    pendingTime = t;
    paint(t);
    if (video.readyState && video.currentSrc === mediaURL)
      video.currentTime = t;
  }
  function lock(value) {
    waiting = value;
    play.disabled = seek.disabled = save.disabled = $("make-poster").disabled = value;
    wait.hidden = !value;
    reflect();
  }
  function fail() {
    poster.hide();
    wait.textContent = "Preview unavailable";
    lock(true);
    save.disabled = !mediaURL;
    $("cut-retry").hidden = false;
    showMessage(
      mediaURL
        ? "Try the MP4 in a video player."
        : "A clip didn’t load. Check the portfolio files or choose another scene.",
    );
  }
  async function rebuild(time = 0) {
    poster.hide();
    const current = ++version;
    reading++;
    video.pause();
    selection();
    $("cut-retry").hidden = true;
    wait.textContent = "Preparing your reel…";
    lock(true);
    pendingTime = time;
    paint(time);
    video.poster = cover(shots[Math.min(2, Math.floor(time / 5))]);
    video.removeAttribute("src");
    video.load();
    if (mediaURL) URL.revokeObjectURL(mediaURL);
    mediaURL = null;
    showMessage();
    try {
      const keys = [...shots, score.value];
      const media = await Promise.all(keys.map(asset));
      if (version !== current) return;
      const film = encode(media.slice(0, 3), media[3], edit());
      mediaURL = URL.createObjectURL(film);
      video.src = mediaURL;
      video.load();
    } catch (err) {
      if (version === current) fail();
    }
  }
  video.addEventListener("loadedmetadata", () => {
    if (mediaURL && video.currentSrc === mediaURL)
      video.currentTime = pendingTime;
  });
  video.addEventListener("loadeddata", () => {
    if (!mediaURL || video.currentSrc !== mediaURL) return;
    lock(false);
    paint(video.currentTime);
    if (wantsPoster) {
      wantsPoster = false;
      poster.show();
    }
  });
  video.addEventListener("error", () => {
    if (mediaURL && video.error) fail();
  });
  for (const e of ["pause", "ended", "play", "seeked", "volumechange"])
    video.addEventListener(e, () => {
      reflect();
      tick();
    });
  function toggle() {
    if (waiting) return;
    if (!video.paused) return video.pause();
    if (video.ended) video.currentTime = 0;
    video.play().catch((e) => {
      if (e.name !== "AbortError")
        showMessage("Play was blocked. Try muting the reel first.");
    });
  }
  video.onclick = () => {
    if (!video.controls) toggle();
  };
  play.onclick = $("stage-play").onclick = toggle;
  audio.onclick = () => {
    video.muted = !video.muted;
  };
  seek.oninput = () => {
    video.currentTime = seek.valueAsNumber;
    paint(video.currentTime);
  };
  $("cut-retry").onclick = () => rebuild(target * 5);
  score.onchange = () => rebuild(0);
  if (
    (document.fullscreenEnabled && video.requestFullscreen) ||
    video.webkitEnterFullscreen
  ) {
    $("cut-full").hidden = false;
    $("cut-full").onclick = async () => {
      if (waiting) return;
      video.controls = true;
      try {
        if (document.fullscreenEnabled && video.requestFullscreen)
          await video.requestFullscreen();
        else video.webkitEnterFullscreen();
      } catch {
        video.controls = false;
        showMessage(
          "Full screen is unavailable. Save the MP4 to play it separately.",
        );
      }
    };
    document.addEventListener("fullscreenchange", () => {
      if (document.fullscreenElement !== video) video.controls = false;
    });
    video.addEventListener("webkitendfullscreen", () => {
      video.controls = false;
    });
  }
  function swap(i, j) {
    [shots[i], shots[j]] = [shots[j], shots[i]];
    target = j;
    rebuild(j * 5);
  }
  for (let i = 0; i < 3; i++) {
    const b = document.createElement("button");
    b.className = "shot";
    b.innerHTML = '<div><img alt=""><b></b></div><span></span>';
    b.querySelector("b").textContent = i + 1;
    b.onclick = () => {
      target = i;
      selection();
      position(5 * i);
    };
    if (i) {
      const switcher = document.createElement("button");
      switcher.className = "swap-shot";
      switcher.setAttribute(
        "aria-label",
        "Swap shots " + i + " and " + (i + 1),
      );
      switcher.title = switcher.getAttribute("aria-label");
      switcher.innerHTML =
        '<svg viewBox="0 0 24 24"><path d="M3 8h17l-5-5M21 16H4l5 5"/></svg>';
      switcher.onclick = () => swap(i - 1, i);
      panel.querySelector(".edit-track").append(switcher);
    }
    slots.push(b);
    panel.querySelector(".edit-track").append(b);
  }
  for (const [key, label] of clips) {
    const b = document.createElement("button");
    b.innerHTML = '<div><img alt=""><b></b></div><span></span>';
    b.querySelector("span").textContent = label;
    b.querySelector("img").dataset.cover = key;
    b.onclick = () => {
      const i = shots.indexOf(key);
      if (i === target) {
        position(i * 5);
        return;
      }
      if (i >= 0) swap(i, target);
      else {
        shots[target] = key;
        rebuild(target * 5);
      }
    };
    choices.set(key, b);
    panel.querySelector(".edit-options").append(b);
  }
  $("mix-cut").onclick = () => {
    const next = clips.map((c) => c[0]).filter((key) => !shots.includes(key));
    shots = Array.from(
      { length: 3 },
      () => next.splice(Math.floor(Math.random() * next.length), 1)[0],
    );
    target = 0;
    rebuild();
  };
  let wantsPoster = false;
  $("make-poster").onclick = () => {
    reading++;
    poster.show();
  };
  save.onclick = () => {
    if (!mediaURL) return;
    const a = document.createElement("a");
    a.href = mediaURL;
    a.download = "Alex-Colombo-" + shots.join("-") + "-" + score.value + ".mp4";
    panel.append(a);
    a.click();
    a.remove();
    showMessage("Use Open edit here to edit the original download again.");
  };
  $("read-film").onclick = () => {
    video.pause();
    $("read-source").click();
  };
  $("read-source").onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const attempt = ++reading;
    try {
      const saved = await poster.read(file);
      if (attempt !== reading) return;
      if (saved) {
        poster.restore(saved);
        shots = saved.state.ids;
        score.value = saved.state.theme;
        target = 0;
        wantsPoster = true;
        rebuild();
        return;
      }
      const tail = await file.slice(-104).arrayBuffer();
      if (attempt !== reading) return;
      const text = new TextDecoder().decode(tail).replace(/\0+$/, "");
      const prefix = "freeINMOTION/1 ";
      if (
        tail.byteLength !== 104 ||
        new DataView(tail).getUint32(0) !== 104 ||
        !text.startsWith(prefix, 4)
      )
        throw Error();
      const state = parse(text.slice(4 + prefix.length));
      if (!state) throw Error();
      poster.clear();
      wantsPoster = false;
      shots = state.ids;
      score.value = state.theme;
      target = 0;
      rebuild();
      showMessage("Restored the three shots and score.");
    } catch {
      if (attempt === reading)
        showMessage(
          "Choose an original MP4 or poster PNG saved here. Your reel hasn’t changed.",
        );
    }
  };
  if (!local) {
    $("copy-cut").hidden = false;
    $("copy-cut").onclick = async () => {
      const url = new URL(location.href);
      url.search = "";
      url.hash = "cut/" + edit();
      try {
        await navigator.clipboard.writeText(url.href);
        showMessage("Link copied with this order and score.");
      } catch {
        showMessage("Copy this link to reopen the edit.");
        const f = $("manual-link");
        f.hidden = false;
        f.value = url.href;
        f.select();
      }
    };
  }
  function show(state) {
    if (!panel.open) {
      document.querySelectorAll("video,audio").forEach((m) => m.pause());
      savedScroll = scrollY;
      panel.querySelectorAll("[data-cover]").forEach((i) => {
        if (!i.src) i.src = cover(i.dataset.cover);
      });
      document.body.append(panel);
      panel.showModal();
      panel.scrollTop = 0;
    }
    if (state) {
      shots = state.ids;
      score.value = state.theme;
      target = 0;
    }
    rebuild(target * 5);
  }
  function close() {
    if (!panel.open) return;
    wantsPoster = false;
    poster.hide();
    version++;
    reading++;
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (mediaURL) URL.revokeObjectURL(mediaURL);
    mediaURL = null;
    panel.close();
    panel.remove();
    if (/^#(cut|poster)(\/|$)/.test(location.hash)) {
      try {
        history.replaceState(history.state, "", previous || "#reel");
      } catch {}
      window.scrollTo({ top: savedScroll, behavior: "instant" });
    }
  }
  function route() {
    const match = location.hash.match(/^#(cut|poster)(?:\/(.*))?$/);
    if (match) {
      const state = parse(match[2] || "");
      const invalid = match[2] !== undefined && !state;
      wantsPoster = match[1] === "poster" && !invalid;
      target = 0;
      show(state);
      if (invalid)
        showMessage("This edit link is incomplete. Showing the current reel.");
    } else close();
  }
  launch.onclick = (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    previous = location.hash;
    show();
  };
  $("close-cut").onclick = close;
  panel.oncancel = (e) => {
    e.preventDefault();
    if (poster.active()) poster.back();
    else close();
  };
  window.addEventListener("hashchange", route);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) video.pause();
  });
  window.addEventListener("pagehide", () => video.pause());
  route();
})();
