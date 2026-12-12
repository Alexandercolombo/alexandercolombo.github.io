// The selected film stays paused. A separate, muted decoder finds stills in the
// same local blob so that inspecting a frame never moves the playback head.
window.createPoster = ({ panel, $, edit, byId, parse, video, remember }) => {
  const stocks = {
    ivory: ["#f7f1df", "#1b2020", "#bd3923"],
    ink: ["#101d34", "#fcf2db", "#ffad76"],
    poppy: ["#c13721", "#fff5df", "#231713"],
  };
  const curated = {
    glass: 24,
    skyletter: 0,
    watchmaker: 19,
    "snow-line": 9,
    linotype: 16,
    nightwatch: 78,
    darkroom: 77,
    canal: 36,
    organ: 88,
    relay: 24,
    afterlight: 101,
    benchtrace: 42,
  };
  const panelArt = $("poster"),
    title = $("print-title"),
    canvas = $("artwork");
  const ctx = canvas.getContext("2d"),
    note = $("print-note"),
    save = $("save-print");
  const palette = [...panel.querySelectorAll("[data-stock]")];
  const layout = panel.querySelector(".edit-layout");
  const levels = [],
    chosen = new Map(),
    cache = new Map();
  let stock = "ivory",
    ids,
    theme,
    busy = false,
    job = 0,
    decoder;
  let goBackTo = 0,
    restored = false,
    custom = false,
    chosenStock = false;
  const active = () => !panelArt.hidden;
  const frames = () => ids.map((key) => chosen.get(key) ?? curated[key]);
  const caption = () => title.value.trim() || "In Motion";
  const instruction = "Use Open edit in the reel editor to restore this PNG.";
  const code = (n) => String(n).padStart(2, "0");
  const exact = (i, f) => code(5 * i + Math.floor(f / 24)) + ":" + code(f % 24);
  const clean = (t) =>
    t.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, "");
  function setStock(value) {
    stock = value;
    palette.forEach((b) =>
      b.setAttribute("aria-pressed", b.dataset.stock === value),
    );
  }

  // A 4:5 triptych. Keep the caption area of the movie outside the print.
  function draw() {
    if (!active() || !ids || ids.some((k) => !cache.has(k))) return;
    const [paper, text, accent] = stocks[stock];
    const box = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };
    const face = (weight, px, tracking = 0, mono = false) => {
      ctx.font =
        weight + " " + px + 'px "' + (mono ? "IBM Plex Mono" : "DM Sans") + '"';
      ctx.letterSpacing = tracking + "px";
    };
    const label = (s, x, y, color = text, align = "left") => {
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.fillText(s, x, y);
    };
    box(0, 0, 1440, 1800, paper);
    face(850, 68, -2.6);
    label("ac", 52, 90);
    box(128, 76, 14, 14, accent);
    face(690, 29, 1.2);
    label("ALEX COLOMBO", 171, 89);
    face(400, 26, 0, true);
    label(
      "15 SEC   /   24 FPS   /   " + theme.toUpperCase(),
      1382,
      88,
      text,
      "right",
    );
    box(56, 116, 1328, 3, text);
    const name = caption();
    face(800, 204, -8);
    const size = Math.min(
      204,
      Math.floor((1110 * 204) / Math.max(1, ctx.measureText(name).width)),
    );
    face(800, size, -size * 0.039);
    const metrics = ctx.measureText(name);
    const baseline = Math.round(
      233 +
        (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) /
          2,
    );
    label(name, 47, baseline);
    // Three registration circles mirror the three selected shots.
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(1288 + 25 * i, 232, 47, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.imageSmoothingQuality = "high";
    ids.forEach((key, i) => {
      const y = 363 + 413 * i;
      ctx.drawImage(cache.get(key).image, 56, y, 1328, 401);
      const x = 56 + 447 * i;
      face(400, 27, 0, true);
      label(
        "0" + (i + 1) + "   /   " + exact(i, cache.get(key).frame),
        x,
        1657,
        stock === "poppy" ? text : accent,
      );
      face(710, 46, -1.35);
      label(byId.get(key)[1], x - 1, 1720);
      box(x, 1753, i === 2 ? 434 : 420, 5, accent);
    });
    canvas.setAttribute(
      "aria-label",
      name +
        " — " +
        ids.map((k) => byId.get(k)[1]).join(", ") +
        ", score " +
        theme,
    );
  }

  function waitForFrame(video, time) {
    return new Promise((resolve, reject) => {
      const done = () => {
        clearTimeout(timer);
        video.onloadedmetadata =
          video.onseeked =
          video.onerror =
          video.onemptied =
            null;
      };
      const fail = () => {
        done();
        reject(Error("Frame unavailable"));
      };
      const timer = setTimeout(fail, 6000);
      video.onerror = video.onemptied = fail;
      video.onseeked = () => {
        done();
        resolve();
      };
      if (video.error) return fail();
      if (
        video.readyState >= 2 &&
        !video.seeking &&
        Math.abs(video.currentTime - time) < 0.001
      ) {
        done();
        resolve();
      } else if (video.readyState) video.currentTime = time;
      else
        video.onloadedmetadata = () => {
          video.onloadedmetadata = null;
          video.currentTime = time;
        };
    });
  }
  function createDecoder() {
    const source = document.createElement("video");
    source.muted = source.playsInline = true;
    source.preload = "auto";
    source.src = video.currentSrc;
    return source;
  }
  async function seekStill(time, run) {
    try {
      await waitForFrame(decoder, time);
    } catch (e) {
      // A background decoder can stall on WebKit. Retry the current frame
      // using the same film, never a screenshot of an earlier seek.
      if (run !== job) throw e;
      decoder.removeAttribute("src");
      decoder.load();
      decoder = createDecoder();
      await waitForFrame(decoder, time);
    }
  }

  // WebKit can report seeked before a paused decoder has made its pixels
  // available to drawImage. A transparent buffer is never a valid film frame.
  async function capture(key, time, run) {
    const image = document.createElement("canvas");
    image.width = 1280;
    image.height = 387;
    const c = image.getContext("2d", { willReadFrequently: true });
    const y =
      {
        glass: 64,
        nightwatch: 160,
        skyletter: 77,
        "snow-line": 109,
        afterlight: 94,
      }[key] ?? 125;
    for (let i = 0; i < 40; i++) {
      await new Promise((resolve) => setTimeout(resolve, i ? 35 : 20));
      if (run !== job) return;
      if (
        decoder.readyState < 2 ||
        decoder.seeking ||
        Math.abs(decoder.currentTime - time) > 0.02
      )
        continue;
      c.drawImage(decoder, 0, y, 1280, 387, 0, 0, 1280, 387);
      if (c.getImageData(640, 190, 1, 1).data[3] === 255) return image;
    }
    throw Error("No decoded picture");
  }
  // Coalesce input while seeking. At most one request can be outstanding.
  async function refresh() {
    const run = job;
    if (!active()) return;
    levels.forEach(({ slider, out }, i) => {
      const n = frames()[i];
      slider.value = n;
      slider.style.setProperty("--pos", (n / 119) * 100 + "%");
      slider.setAttribute("aria-valuetext", "Frame " + (n + 1) + " of 120");
      out.textContent = exact(i, n);
    });
    save.disabled = true;
    if (busy) return;
    busy = true;
    try {
      await Promise.all([
        document.fonts.load('800 64px "DM Sans"'),
        document.fonts.load('400 26px "IBM Plex Mono"'),
      ]).catch(() => {});
      while (active() && job === run) {
        const numbers = frames();
        const i = ids.findIndex(
          (key, j) => cache.get(key)?.frame !== numbers[j],
        );
        if (i < 0) break;
        const key = ids[i],
          frame = numbers[i];
        const time = 5 * i + (frame + 0.5) / 24;
        await seekStill(time, run);
        if (job !== run) return;
        if (frame !== frames()[i]) continue;
        const image = await capture(key, time, run);
        if (job !== run) return;
        if (frame !== frames()[i]) continue;
        cache.set(key, { image, frame });
      }
      if (job !== run) return;
      draw();
      $("develop").hidden = true;
      canvas.style.visibility = "visible";
      save.disabled = false;
    } catch {
      if (job !== run) return;
      $("develop").hidden = false;
      $("develop").textContent =
        "Couldn’t read this frame. Try Reset or return to the reel.";
    } finally {
      if (run === job) busy = false;
    }
  }

  for (let i = 0; i < 3; i++) {
    const row = document.createElement("div");
    row.className = "print-frame";
    row.innerHTML =
      '<label></label><input type="range" min="0" max="119" step="1"><span aria-hidden="true"></span>';
    const [label, slider, out] = row.children;
    label.htmlFor = slider.id = "still-" + i;
    out.title = "Seconds and frames at 24 fps";
    slider.oninput = () => {
      chosen.set(ids[i], slider.valueAsNumber);
      note.textContent = instruction;
      refresh();
    };
    levels.push({ label, slider, out });
    $("print-frames").append(row);
  }
  $("reset-stills").onclick = () => {
    ids.forEach((key) => chosen.delete(key));
    note.textContent = instruction;
    refresh();
  };
  palette.forEach(
    (b) =>
      (b.onclick = () => {
        chosenStock = true;
        setStock(b.dataset.stock);
        note.textContent = instruction;
        draw();
      }),
  );
  title.oninput = () => {
    const safeTitle = clean(title.value);
    if (safeTitle !== title.value) title.value = safeTitle;
    custom = true;
    note.textContent = instruction;
    draw();
  };
  function hide() {
    if (!active()) return;
    job++;
    busy = false;
    decoder.removeAttribute("src");
    decoder.load();
    decoder = null;
    cache.clear();
    $("cut-mode").textContent = "Reel editor";
    $("back-cut").hidden = panelArt.hidden = true;
    layout.hidden = $("read-film").hidden = false;
    panel.scrollTop = goBackTo;
  }
  function back() {
    hide();
    remember();
    $("make-poster").focus({ preventScroll: true });
  }
  $("back-cut").onclick = back;
  function show() {
    if (active()) return;
    video.pause();
    goBackTo = panel.scrollTop;
    ({ ids, theme } = parse(edit()));
    if (!chosenStock)
      setStock(
        {
          "skyletter.snow-line.afterlight": "ink",
          "linotype.canal.relay": "poppy",
        }[ids.join(".")] || "ivory",
      );
    if (!custom)
      title.value =
        {
          "skyletter.snow-line.afterlight": "Night Shift",
          "linotype.canal.relay": "Machines",
        }[ids.join(".")] || "In Motion";
    levels.forEach((row, i) => (row.label.textContent = byId.get(ids[i])[1]));
    layout.hidden = $("read-film").hidden = true;
    $("cut-mode").textContent = "Film poster";
    $("back-cut").hidden = panelArt.hidden = false;
    panel.scrollTop = 0;
    $("editor-name").focus({ preventScroll: true });
    $("develop").hidden = false;
    $("develop").textContent = "Finding your frames…";
    canvas.style.visibility = "hidden";
    note.textContent = restored
      ? "Restored your poster, three shots and score."
      : instruction;
    restored = false;
    decoder = createDecoder();
    remember();
    refresh();
  }

  // acRe is a private, ancillary, unsafe-to-copy PNG chunk. It holds only
  // display choices and scene keys. The final 12 bytes are the standard IEND.
  function crc(data) {
    let value = -1;
    for (const byte of data) {
      value ^= byte;
      for (let i = 0; i < 8; i++)
        value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
    }
    return ~value >>> 0;
  }
  const encoder = new TextEncoder(),
    kind = encoder.encode("acRe");
  const matches = (bytes, offset, signature) =>
    signature.every((x, i) => bytes[offset + i] === x);
  save.onclick = () => {
    if (busy || save.disabled || !active()) return;
    const run = job;
    const data = new Uint8Array(524);
    const view = new DataView(data.buffer);
    const info = {
      v: 1,
      edit: edit(),
      title: caption(),
      stock,
      frames: frames(),
    };
    view.setUint32(0, 512);
    data.set(kind, 4);
    data.set(encoder.encode(JSON.stringify(info)), 8);
    view.setUint32(520, crc(data.subarray(4, 520)));
    canvas.toBlob((png) => {
      if (run !== job) return;
      if (!png) {
        note.textContent = "The PNG couldn’t be saved. Try again.";
        return;
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob([png.slice(0, -12), data, png.slice(-12)], {
          type: "image/png",
        }),
      );
      const slug = info.title
        .replace(/[^a-zA-Z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      link.download = (slug || "In-Motion") + ".png";
      panel.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      note.textContent =
        "To reopen the PNG, choose Back to reel, then Open edit.";
    }, "image/png");
  };
  async function read(file) {
    const head = new Uint8Array(await file.slice(0, 24).arrayBuffer());
    if (!matches(head, 0, [137, 80, 78, 71, 13, 10, 26, 10])) return null;
    const data = new Uint8Array(await file.slice(-536).arrayBuffer());
    const view = new DataView(data.buffer),
      header = new DataView(head.buffer);
    if (
      data.length !== 536 ||
      header.getUint32(16) !== 1440 ||
      header.getUint32(20) !== 1800 ||
      view.getUint32(0) !== 512 ||
      !matches(data, 4, kind) ||
      !matches(data, 524, [0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]) ||
      view.getUint32(520) !== crc(data.subarray(4, 520))
    )
      throw Error();
    const item = JSON.parse(
      new TextDecoder("utf-8", { fatal: true })
        .decode(data.subarray(8, 520))
        .replace(/\0+$/, ""),
    );
    if (
      item.v !== 1 ||
      typeof item.title !== "string" ||
      !item.title.trim() ||
      item.title.length > 32 ||
      clean(item.title) !== item.title ||
      typeof item.stock !== "string" ||
      !Object.hasOwn(stocks, item.stock) ||
      typeof item.edit !== "string" ||
      !parse(item.edit) ||
      !Array.isArray(item.frames) ||
      item.frames.length !== 3 ||
      !item.frames.every((n) => Number.isInteger(n) && n >= 0 && n < 120)
    )
      throw Error();
    return {
      state: parse(item.edit),
      title: item.title,
      stock: item.stock,
      frames: item.frames,
    };
  }
  function clear() {
    chosenStock = custom = restored = false;
    chosen.clear();
    setStock("ivory");
  }
  function restore(item) {
    clear();
    chosenStock = custom = restored = true;
    title.value = item.title;
    setStock(item.stock);
    item.state.ids.forEach((k, i) => chosen.set(k, item.frames[i]));
  }
  return { active, show, hide, back, read, restore, clear };
};
