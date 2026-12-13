(() => {
  const main = document.querySelector("main");
  const sections = [...main.querySelectorAll(":scope > section")];
  if (!sections.length) return;

  const chapter = document.querySelector(".header-meta").textContent.trim().split(" · ").at(-1);
  const slides = [];
  const stage = document.createElement("div");
  stage.className = "lesson-stage";
  stage.tabIndex = 0;
  stage.setAttribute("aria-label", "현재 수업 페이지");

  const labels = new Set();
  const makeSlide = (section, group, nodes, topic, originalId = "") => {
    const panel = document.createElement("div");
    panel.className = "lesson-slide";
    panel.id = `page-${slides.length + 1}`;
    panel.hidden = true;

    const context = document.createElement("p");
    context.className = "lesson-context";
    let label = topic || group;
    if (labels.has(label)) {
      const noteTitle = nodes.find((node) => node.matches(".lesson-note"))?.querySelector(".lesson-note-title");
      const nextLabel = noteTitle?.textContent.trim();
      label = nextLabel && !labels.has(nextLabel) ? nextLabel : `${label} · 계속`;
    }
    labels.add(label);
    context.textContent = label === group ? group : `${group} · ${label}`;
    panel.append(context, ...nodes);
    if (originalId) {
      const anchor = document.createElement("span");
      anchor.id = originalId;
      panel.insertBefore(anchor, context);
    }

    slides.push({ panel, section, label });
    section.append(panel);
  };

  const estimate = (node) => {
    const textLines = (content) => Math.max(1, Math.ceil(content.trim().length / 60));
    if (node.matches("pre")) return Math.min(320, 24 + node.textContent.trim().split("\n").length * 22);
    if (node.matches("table")) return 16 + [...node.rows].reduce((height, row) =>
      height + 18 + 23 * textLines(row.textContent), 0);
    if (node.matches("ol, ul")) return 14 + [...node.children].reduce((height, item) =>
      height + 9 + 24 * textLines(item.textContent), 0);
    if (node.matches("h3, h4")) return 46;
    if (node.matches("button")) return 42;
    if (node.matches("figure")) return 175;
    if (node.matches(".lab")) return 275;
    if (node.matches(".card, .lesson-note")) return 58 + [...node.children].reduce((sum, child) => sum + estimate(child), 0);
    return 16 + 24 * textLines(node.textContent);
  };

  for (const section of sections) {
    const blocks = [...section.children];
    const group = section.querySelector(".practice-heading h2")?.textContent.trim() || chapter;
    let intro = [];
    for (const block of blocks) {
      if (block.tagName !== "ARTICLE") {
        intro.push(block);
        continue;
      }

      if (intro.length) {
        makeSlide(section, group, intro, group);
        intro = [];
      }

      const children = [...block.children].flatMap((child) => {
        if (child.matches(".lesson-note") && child.querySelectorAll(":scope > pre").length > 1) {
          return [...child.children];
        }
        return [child];
      });
      // Keep the placement instructions, source, and copy button on one page.
      const units = [];
      for (const child of children) {
        const previous = units.at(-1);
        if (previous && (
          previous.every((node) => node.matches("h3, h4")) ||
          (child.matches("pre") && previous.at(-1).matches(".example-placement")) ||
          (child.matches("[data-copy]") && previous.at(-1).matches("pre"))
        )) {
          previous.push(child);
        } else {
          units.push([child]);
        }
      }

      let pending = [];
      let load = 0;
      let topic = block.querySelector("h3")?.textContent.trim() || group;
      let first = true;
      const flush = () => {
        if (!pending.length) return;
        makeSlide(section, group, pending, topic, first ? block.id : "");
        pending = [];
        load = 0;
        first = false;
      };

      for (const unit of units) {
        const item = unit[0];
        const heading = item.matches("h3, h4");
        const cardHeading = item.matches(".card") && item.querySelector("h3, h4");
        const ownCard = cardHeading && (item.matches(".checkpoint") || /^[A-F] ·/.test(cardHeading.textContent.trim()));
        const unitLoad = unit.reduce((sum, element) => sum + estimate(element), 0);
        const hasContent = pending.some((part) => !part.matches("h3, h4"));
        if (hasContent && (item.matches("h3") || ownCard || load + unitLoad > 470)) flush();
        const noteTitle = item.matches(".lesson-note") && item.querySelector(":scope > .lesson-note-title");
        if (heading || noteTitle) topic = (noteTitle || item).textContent.trim();
        if (cardHeading) topic = cardHeading.textContent.trim();
        pending.push(...unit);
        load += unitLoad;
        if (ownCard) flush();
      }

      flush();
      block.remove();
    }

    if (intro.length) makeSlide(section, group, intro, group);
  }

  const sources = main.querySelector(":scope > footer");
  if (sources) slides.at(-1).panel.append(sources);

  const controls = document.createElement("nav");
  controls.className = "lesson-pager";
  controls.setAttribute("aria-label", "수업 페이지 넘기기");
  controls.innerHTML = `
    <button type="button" data-prev>← 이전</button>
    <div class="lesson-page-select">
      <label class="lesson-page-number" for="lesson-page" aria-live="polite"></label>
      <select id="lesson-page"></select>
      <p class="lesson-key-help">키보드 ← →로 넘기기</p>
    </div>
    <button type="button" data-next>다음 →</button>
  `;
  const previous = controls.querySelector("[data-prev]");
  const next = controls.querySelector("[data-next]");
  const select = controls.querySelector("select");
  const number = controls.querySelector("label");
  for (const [index, slide] of slides.entries()) {
    select.add(new Option(`${index + 1}. ${slide.label}`, index));
  }

  stage.append(...sections);
  main.append(stage, controls);
  document.body.classList.add("lesson-paged");
  let active = -1;

  function showPage(index, hash) {
    if (index < 0 || index >= slides.length) return;
    if (active >= 0) {
      slides[active].panel.hidden = true;
      slides[active].section.hidden = true;
    }
    active = index;
    const { panel, section } = slides[index];
    section.hidden = false;
    panel.hidden = false;
    for (const other of sections) if (other !== section) other.hidden = true;
    select.value = String(index);
    number.textContent = `${chapter} · ${index + 1} / ${slides.length} 페이지`;
    previous.disabled = index === 0;
    next.disabled = index === slides.length - 1;
    stage.scrollTop = 0;
    if (hash) {
      try {
        history.replaceState(null, "", `#${hash}`);
      } catch {
        // A local file browser can restrict history updates.
      }
    }
  }

  function findPage(hash) {
    const id = decodeURIComponent(hash.replace(/^#/, ""));
    const target = id ? document.getElementById(id) : null;
    if (!target) return 0;
    const index = slides.findIndex((slide) =>
      slide.section === target || slide.panel === target || slide.panel.contains(target));
    return Math.max(index, 0);
  }

  const turn = (index) => showPage(index, slides[index]?.panel.id);
  previous.addEventListener("click", () => turn(active - 1));
  next.addEventListener("click", () => turn(active + 1));
  select.addEventListener("change", () => turn(Number(select.value)));
  window.addEventListener("hashchange", () => showPage(findPage(location.hash)));
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href^='#']");
    if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const id = link.getAttribute("href");
    if (!document.getElementById(id.slice(1))) return;
    event.preventDefault();
    showPage(findPage(id), id.slice(1));
  });

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest("input, select, textarea, [contenteditable]")) return;
    const nextPage = event.key === "ArrowRight" ? active + 1 :
      event.key === "ArrowLeft" ? active - 1 : null;
    if (nextPage === null) return;
    event.preventDefault();
    turn(nextPage);
  });

  showPage(findPage(location.hash));
})();
