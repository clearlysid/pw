import Smooothy from "smooothy";
import { galleryPhotos } from "./gallery-data";
import { replacePhotoUrl, startTransitions } from "./transitions";
import { startNotesHover } from "./notes-hover";

type LenisInstance = {
  readonly scroll: number;
  readonly options: Required<Pick<LenisOptions, "lerp">>;
  raf: (time: number) => void;
  resize: () => void;
  destroy: () => void;
  scrollTo: (
    target: number,
    options?: { immediate?: boolean },
  ) => void;
};

type LenisOptions = {
  autoRaf?: boolean;
  infinite?: boolean;
  syncTouch?: boolean;
  lerp?: number;
};

declare const Lenis: new (options?: LenisOptions) => LenisInstance;

function startSmoothScroll() {
  if (typeof Lenis === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const lenis = new Lenis();
  let frameId = 0;
  const frame = (time: number) => {
    lenis.raf(time);
    frameId = requestAnimationFrame(frame);
  };
  frameId = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(frameId);
    lenis.destroy();
  };
}

function startNoteCoverParallax(root: HTMLElement, signal: AbortSignal) {
  const cover = root.querySelector<HTMLElement>(".note-cover");
  if (!cover) return;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  const render = () => {
    frame = 0;
    cover.style.setProperty("--cover-scroll-y", `${reducedMotion.matches ? 0 : Math.max(0, window.scrollY) * 0.15}px`);
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(render); };
  window.addEventListener("scroll", schedule, { passive: true, signal });
  reducedMotion.addEventListener("change", schedule, { signal });
  signal.addEventListener("abort", () => cancelAnimationFrame(frame), { once: true });
  render();
}

function startHomeParallax(root: HTMLElement, signal: AbortSignal) {
  const layers = Array.from(root.querySelectorAll<HTMLElement>(".work-gallery, .home-portrait"),
    element => ({ element, offset: 0, portrait: element.matches(".home-portrait") }));
  if (!layers.length) return;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  const render = () => {
    frame = 0;
    const offsets = layers.map(({ element, offset, portrait }) => {
      const top = element.getBoundingClientRect().top - offset;
      if (reducedMotion.matches || innerWidth <= 780) return 0;
      return portrait
        ? Math.max(-60, Math.min(60, (innerHeight - top) * 0.2 - 60))
        : Math.max(-40, Math.min(40, (innerHeight / 2 - top) * 0.2));
    });
    layers.forEach((layer, index) => {
      layer.offset = offsets[index] ?? 0;
      layer.element.style.setProperty("--home-scroll-y", `${layer.offset}px`);
    });
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(render); };
  window.addEventListener("scroll", schedule, { passive: true, signal });
  window.addEventListener("resize", schedule, { signal });
  reducedMotion.addEventListener("change", schedule, { signal });
  signal.addEventListener("abort", () => cancelAnimationFrame(frame), { once: true });
  render();
}

function startWorkGallery(root: HTMLElement, signal: AbortSignal) {
  const gallery = root.querySelector<HTMLElement>("[data-work-gallery]");
  if (!gallery) return;
  const track = gallery.querySelector<HTMLElement>(".work-track");
  if (!track) return;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const layers = Array.from(gallery.querySelectorAll<HTMLElement>("[data-work-depth]"));
  const slider = new Smooothy(track, {
    infinite: true,
    variableWidth: true,
    snap: false,
    scrollInput: false,
    lerpFactor: reducedMotion.matches ? 0.01 : 0.12,
  });
  let frame = 0;
  const render = () => {
    slider.update();
    // Wrap each group only once its trailing edge has left the viewport.
    const total = slider.viewport.totalWidth;
    if (total) {
      slider.items.forEach((item, index) => {
        const offset = slider.itemOffsets[index] ?? 0;
        const width = slider.itemWidths[index] ?? 0;
        const position = ((slider.current + offset + width) % total + total) % total - width;
        item.style.transform = `translateX(${position - offset}px)`;
      });
    }
    gallery.classList.toggle("is-dragging", slider.isDragging);
    const bounds = gallery.getBoundingClientRect();
    const vertical = (window.innerHeight / 2 - bounds.top - bounds.height / 2) * 0.25;
    const positions = layers.map((layer) => {
      const project = layer.closest<HTMLElement>(".work-project");
      const rect = project?.getBoundingClientRect();
      const distance = rect ? gallery.clientWidth / 2 - (rect.left - bounds.left + rect.width / 2) : 0;
      const depth = Number(layer.dataset.workDepth);
      return {
        x: reducedMotion.matches ? 0 : 80 * Math.tanh(distance * depth * 2.5 / 80),
        y: reducedMotion.matches ? 0 : Math.max(-16, Math.min(16, vertical * depth)),
      };
    });
    layers.forEach((layer, index) => {
      const position = positions[index];
      if (!position) return;
      layer.style.setProperty("--work-x", `${position.x}px`);
      layer.style.setProperty("--work-y", `${position.y}px`);
    });
    frame = requestAnimationFrame(render);
  };
  reducedMotion.addEventListener("change", () => {
    slider.config.lerpFactor = reducedMotion.matches ? 0.01 : 0.12;
  }, { signal });
  gallery.addEventListener("wheel", (event) => {
    if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    event.preventDefault();
    slider.target -= event.deltaX * (event.deltaMode === 1 ? 16 : 1);
  }, { passive: false, signal });
  let pointerX = 0;
  let suppressClick = false;
  gallery.addEventListener("pointerdown", (event) => {
    pointerX = event.clientX;
    suppressClick = false;
  }, { signal });
  gallery.addEventListener("pointermove", (event) => {
    if (event.buttons && Math.abs(event.clientX - pointerX) > 6) suppressClick = true;
  }, { signal });
  gallery.addEventListener("dragstart", (event) => event.preventDefault(), { signal });
  gallery.addEventListener("click", (event) => {
    if (suppressClick) { event.preventDefault(); suppressClick = false; }
  }, { capture: true, signal });
  gallery.addEventListener("keydown", (event) => {
    if (event.target !== gallery) return;
    switch (event.key) {
      case "ArrowRight": slider.goToNext(); break;
      case "ArrowLeft": slider.goToPrev(); break;
      case "Home": slider.goToIndex(0); break;
      case "End": slider.goToIndex(slider.items.length - 1); break;
      default: return;
    }
    event.preventDefault();
  }, { signal });
  gallery.addEventListener("focusin", (event) => {
    if (!(event.target instanceof HTMLElement) || event.target === gallery) return;
    const project = event.target.closest<HTMLElement>(".work-project");
    if (!project) return;
    const rect = event.target.getBoundingClientRect();
    if (rect.left < 0 || rect.right > gallery.clientWidth) {
      slider.target += gallery.clientWidth / 2 - (rect.left + rect.width / 2);
    }
    gallery.scrollLeft = 0;
  }, { signal });
  gallery.querySelectorAll<HTMLVideoElement>("[data-work-video]").forEach((video) => {
    const card = video.closest<HTMLElement>('[data-type="hover-video"]');
    if (!card) return;
    const poster = document.createElement("img");
    poster.src = video.poster;
    poster.alt = "";
    poster.className = "work-video-poster";
    card.append(poster);
    let visible = false;
    let engaged = false;
    const syncPlayback = () => {
      if (visible && engaged && !document.hidden) {
        void video.play().then(() => {
          card.classList.toggle("is-playing", engaged && !video.paused);
        }).catch(() => { card.classList.remove("is-playing"); });
      } else {
        video.pause();
        card.classList.remove("is-playing");
      }
    };
    card.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "mouse") return;
      engaged = true;
      syncPlayback();
    }, { signal });
    card.addEventListener("pointerleave", (event) => {
      if (event.pointerType !== "mouse") return;
      engaged = false;
      syncPlayback();
    }, { signal });
    card.addEventListener("focusin", () => {
      if (!card.matches(":focus-visible")) return;
      engaged = true;
      syncPlayback();
    }, { signal });
    card.addEventListener("focusout", () => { engaged = false; syncPlayback(); }, { signal });
    card.addEventListener("click", (event) => {
      if (event.defaultPrevented || !matchMedia("(hover: none)").matches) return;
      if (!engaged || !card.matches("a[href]")) {
        event.preventDefault();
        engaged = !engaged;
        syncPlayback();
      }
    }, { signal });
    reducedMotion.addEventListener("change", syncPlayback, { signal });
    document.addEventListener("visibilitychange", syncPlayback, { signal });
    const observer = new IntersectionObserver(([entry]) => {
      visible = !!entry && entry.isIntersecting && entry.intersectionRatio >= 0.25;
      syncPlayback();
    }, { threshold: [0, 0.25] });
    observer.observe(video);
    signal.addEventListener("abort", () => {
      observer.disconnect();
      video.pause();
      poster.remove();
    }, { once: true });
  });
  signal.addEventListener("abort", () => {
    cancelAnimationFrame(frame);
    slider.destroy();
    gallery.classList.remove("is-dragging");
  }, { once: true });
  render();
}

const RAIL_COPIES = 2;
const PHOTO_QUERY_PARAM = "photo";

function photoIndexFromUrl() {
  const photoId = new URL(window.location.href).searchParams.get(
    PHOTO_QUERY_PARAM,
  );
  if (photoId === null) return null;

  const photoIndex = galleryPhotos.findIndex((photo) => photo.id === photoId);
  return photoIndex >= 0 ? photoIndex : null;
}

function syncPhotoUrl(index: number) {
  const photo = galleryPhotos[index];
  if (!photo) return;

  const url = new URL(window.location.href);
  if (url.searchParams.get(PHOTO_QUERY_PARAM) === photo.id) return;

  url.searchParams.set(PHOTO_QUERY_PARAM, photo.id);
  replacePhotoUrl(url);
}

function createGalleryItems(
  rail: HTMLElement,
  focusList: HTMLElement,
  startIndex: number,
) {
  galleryPhotos.forEach((photo, index) => {
    const focusItem = document.createElement("figure");
    focusItem.className = "gallery-focus-item";
    focusItem.dataset.galleryFocus = String(index);
    focusItem.setAttribute("aria-hidden", "true");

    const focusImage = document.createElement("img");
    focusImage.alt = photo.alt;
    focusImage.decoding = "async";
    focusImage.loading = index === startIndex ? "eager" : "lazy";
    focusImage.src = `https://images.unsplash.com/photo-${photo.id}?auto=format&fit=crop&w=1600&q=86`;
    const caption = document.createElement("figcaption");
    const number = document.createElement("span");
    number.className = "gallery-photo-number";
    number.textContent = `#${String(index + 1).padStart(3, "0")}`;
    caption.append(number, ` ${photo.caption}`);
    focusItem.append(caption, focusImage);
    focusList.appendChild(focusItem);
  });

  for (let copyIndex = 0; copyIndex < RAIL_COPIES; copyIndex += 1) {
    galleryPhotos.forEach((photo, index) => {
      const thumbnail = document.createElement("button");
      thumbnail.className = `gallery-thumb ${photo.orientation}`;
      thumbnail.dataset.galleryThumb = String(index);
      thumbnail.type = "button";
      thumbnail.setAttribute("aria-label", `View photo ${index + 1}`);
      if (copyIndex !== 0) {
        thumbnail.tabIndex = -1;
        thumbnail.setAttribute("aria-hidden", "true");
      }

      const thumbnailImage = document.createElement("img");
      thumbnailImage.alt = "";
      thumbnailImage.decoding = "async";
      thumbnailImage.height = photo.orientation === "portrait" ? 240 : 180;
      thumbnailImage.loading = "eager";
      thumbnailImage.src = `https://images.unsplash.com/photo-${photo.id}?auto=format&fit=crop&w=240&q=70`;
      thumbnailImage.width = photo.orientation === "portrait" ? 180 : 240;
      thumbnail.appendChild(thumbnailImage);
      rail.appendChild(thumbnail);
    });
  }
}

function startGallery(root: HTMLElement, signal: AbortSignal) {
  const gallery = root.querySelector<HTMLElement>("[data-photo-gallery]");
  const rail = root.querySelector<HTMLElement>("[data-gallery-rail]");
  const focusList = root.querySelector<HTMLElement>(
    "[data-gallery-focus-list]",
  );
  const status = root.querySelector<HTMLElement>("[data-gallery-status]");
  if (!gallery || !rail || !focusList) return;
  if (typeof Lenis === "undefined") return;

  const startIndex =
    photoIndexFromUrl() ?? Math.floor(Math.random() * galleryPhotos.length);
  createGalleryItems(rail, focusList, startIndex);

  const thumbnails = Array.from(
    root.querySelectorAll<HTMLButtonElement>("[data-gallery-thumb]"),
  );
  const focusItems = Array.from(
    root.querySelectorAll<HTMLElement>("[data-gallery-focus]"),
  );
  if (thumbnails.length === 0) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const lenis = new Lenis({
    autoRaf: true,
    infinite: true,
    syncTouch: false,
    lerp: reducedMotion.matches ? 1 : 0.1,
  });
  reducedMotion.addEventListener("change", () => {
    lenis.options.lerp = reducedMotion.matches ? 1 : 0.1;
    if (reducedMotion.matches) lenis.scrollTo(lenis.scroll, { immediate: true });
  }, { signal });
  const dockPositions = new Map<HTMLButtonElement, number>();
  let activeIndex = -1;
  let displayedIndex = -1;
  const decodedImages = new Map<number, Promise<void>>();
  let cycleDistance = 0;

  const isMobile = () => window.innerWidth <= 768;

  const thumbnailCenter = (thumbnail: HTMLButtonElement) =>
    (isMobile()
      ? thumbnail.offsetLeft + thumbnail.offsetWidth / 2
      : thumbnail.offsetTop + thumbnail.offsetHeight / 2) - lenis.scroll;

  const scrollTarget = (thumbnail: HTMLButtonElement) =>
    isMobile()
      ? thumbnail.offsetLeft + thumbnail.offsetWidth / 2 - window.innerWidth / 2
      : thumbnail.offsetTop + thumbnail.offsetHeight / 2 - window.innerHeight / 2;

  const wrapToCycle = (position: number) =>
    cycleDistance > 0
      ? ((position % cycleDistance) + cycleDistance) % cycleDistance
      : position;

  const setActive = (index: number) => {
    if (index === activeIndex) return;
    activeIndex = index;
    thumbnails.forEach((thumbnail) => {
      thumbnail.classList.toggle(
        "is-active",
        thumbnail.dataset.galleryThumb === String(index),
      );
    });
    syncPhotoUrl(index);
    const image = focusItems[index]?.querySelector("img");
    if (!image) return;
    image.loading = "eager";
    if (status) {
      status.hidden = displayedIndex >= 0;
      status.textContent = "Loading photograph…";
    }
    let decoded = decodedImages.get(index);
    if (!decoded) {
      decoded = image.decode();
      decodedImages.set(index, decoded);
    }
    void decoded.then(() => {
      if (signal.aborted || activeIndex !== index) return;
      image.parentElement?.classList.toggle("is-tall", image.naturalWidth <= image.naturalHeight);
      focusItems.forEach((item, itemIndex) => {
        item.classList.toggle("is-entering", itemIndex === index && displayedIndex < 0);
        item.classList.toggle("is-active", itemIndex === index);
        item.setAttribute("aria-hidden", String(itemIndex !== index));
      });
      displayedIndex = index;
      if (status) status.hidden = true;
    }, () => {
      decodedImages.delete(index);
      if (signal.aborted || activeIndex !== index || !status) return;
      status.textContent = "Couldn’t load this photo. Choose another thumbnail.";
      status.hidden = false;
    });
  };

  const sizeGallery = () => {
    const firstThumbnail = thumbnails[0];
    const repeatedThumbnail = thumbnails[galleryPhotos.length];
    if (!firstThumbnail || !repeatedThumbnail) return;

    cycleDistance = isMobile()
      ? repeatedThumbnail.offsetLeft - firstThumbnail.offsetLeft
      : repeatedThumbnail.offsetTop - firstThumbnail.offsetTop;
    if (cycleDistance <= 0) return;

    gallery.style.height = `${window.innerHeight + cycleDistance}px`;
    lenis.resize();

    const selectedThumbnail = thumbnails[activeIndex >= 0 ? activeIndex : startIndex];
    if (!selectedThumbnail) return;
    lenis.scrollTo(wrapToCycle(scrollTarget(selectedThumbnail)), { immediate: true });
  };

  const scrollToThumbnail = (thumbnail: HTMLButtonElement) => {
    const viewportCenter = isMobile()
      ? window.innerWidth / 2
      : window.innerHeight / 2;
    const target = lenis.scroll + thumbnailCenter(thumbnail) - viewportCenter;
    lenis.scrollTo(target, { immediate: reducedMotion.matches });
  };

  thumbnails.forEach((thumbnail) => {
    thumbnail.addEventListener("click", () => scrollToThumbnail(thumbnail), { signal });
  });

  window.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        (event.target instanceof HTMLElement &&
          (event.target.isContentEditable || event.target.matches("input, textarea, select")))) return;
    const nextKey = isMobile() ? "ArrowRight" : "ArrowDown";
    const previousKey = isMobile() ? "ArrowLeft" : "ArrowUp";
    if (event.key !== nextKey && event.key !== previousKey) return;
    const currentIndex = activeIndex >= 0 ? activeIndex : startIndex;
    const direction = event.key === nextKey ? 1 : -1;
    const nextIndex =
      (currentIndex + direction + focusItems.length) % focusItems.length;
    const viewportCenter = isMobile()
      ? window.innerWidth / 2
      : window.innerHeight / 2;
    const nextThumbnail = thumbnails
      .filter(
        (thumbnail) => thumbnail.dataset.galleryThumb === String(nextIndex),
      )
      .sort(
        (left, right) =>
          Math.abs(thumbnailCenter(left) - viewportCenter) -
          Math.abs(thumbnailCenter(right) - viewportCenter),
      )[0];
    if (!nextThumbnail) return;
    event.preventDefault();
    scrollToThumbnail(nextThumbnail);
  }, { signal });

  let frameId = 0;
  const render = () => {
    const currentScroll = lenis.scroll;
    rail.style.transform = isMobile()
      ? `translate3d(${-currentScroll}px, 0, 0)`
      : `translate3d(0, ${-currentScroll}px, 0)`;

    const viewportCenter = isMobile()
      ? window.innerWidth / 2
      : window.innerHeight / 2;
    const influence = isMobile() ? 220 : 280;
    const maxShift = isMobile() ? 22 : 48;
    let closestIndex = startIndex;
    let closestDistance = Number.POSITIVE_INFINITY;

    thumbnails.forEach((thumbnail) => {
      const center = thumbnailCenter(thumbnail);
      const distance = Math.abs(center - viewportCenter);
      const strength = Math.max(0, 1 - distance / influence);
      const wantedShift = reducedMotion.matches
        ? 0
        : strength * strength * maxShift;
      const currentShift = dockPositions.get(thumbnail) ?? 0;
      const shift = reducedMotion.matches ? 0 : currentShift + (wantedShift - currentShift) * 0.12;
      dockPositions.set(thumbnail, shift);
      thumbnail.style.setProperty("--dock-shift", `${shift}px`);
      if (distance < closestDistance) {
        closestDistance = distance;
        closestIndex = Number(thumbnail.dataset.galleryThumb);
      }
    });

    setActive(closestIndex);
    frameId = requestAnimationFrame(render);
  };

  sizeGallery();
  const railResizeObserver = new ResizeObserver(sizeGallery);
  railResizeObserver.observe(rail);
  window.addEventListener("resize", sizeGallery, { signal });
  frameId = requestAnimationFrame(render);
  signal.addEventListener("abort", () => {
    cancelAnimationFrame(frameId);
    railResizeObserver.disconnect();
    lenis.destroy();
  }, { once: true });
}

const signatureStrokes = [
  {
    "d": "M257 52 C244 34 224 27 204 31 C168 30 132 38 114 56 C94 81 138 84 184 90 C231 98 278 102 309 118 C349 140 369 164 361 195 C355 226 321 245 280 252 C222 263 129 257 78 244 C39 234 20 214 35 196 Q50 182 87 185",
    "width": 38,
    "duration": 750
  },
  {
    "d": "M352 210 Q382 210 414 189 L435 165 L405 202 Q399 218 427 215 Q441 215 475 190",
    "width": 37,
    "duration": 220
  },
  {
    "d": "M475 190 Q493 174 516 164 L481 200 Q453 227 451 211 Q467 187 513 166 L576 87 Q548 118 516 162 Q493 190 508 207 Q522 222 553 211",
    "width": 36,
    "duration": 400
  },
  {
    "d": "M553 211 Q584 181 627 163 L592 199 Q561 225 558 211 Q579 187 622 166 L687 88 Q660 119 632 155 Q609 187 619 206 Q631 220 668 214",
    "width": 36,
    "duration": 400
  },
  {
    "d": "M668 214 Q705 199 751 147 Q814 71 841 49 C876 27 799 116 750 148 Q705 190 674 228 Q706 204 733 188 Q761 174 750 203 Q736 237 769 222 L797 205",
    "width": 36,
    "duration": 520
  },
  {
    "d": "M797 205 Q815 176 846 170 Q875 158 870 178 Q848 211 811 220 Q789 226 801 203 Q827 170 854 170 Q875 161 865 187 Q843 216 869 216 Q887 217 918 172",
    "width": 36,
    "duration": 340
  },
  {
    "d": "M918 172 L915 158 Q933 171 960 155 Q975 150 961 156 Q933 175 921 199 Q901 236 933 233 Q967 232 1008 205",
    "width": 35,
    "duration": 260
  },
  {
    "d": "M1008 205 Q1055 150 1128 27 Q1094 65 1055 121 Q1027 163 1019 187 Q1010 217 1030 228 Q1056 202 1108 176 Q1150 105 1203 48 C1227 30 1162 107 1110 152 Q1070 188 1052 201 Q1081 184 1100 186 Q1120 181 1108 209 Q1098 236 1123 223 L1152 211",
    "width": 40,
    "duration": 650
  },
  {
    "d": "M456 140 L469 120",
    "width": 36,
    "duration": 100
  },
  {
    "d": "M992 113 Q1023 117 1072 103 Q1110 92 1158 96 Q1206 94 1260 89 Q1324 82 1349 96",
    "width": 38,
    "duration": 260
  }
];

let signatureRevealId = 0;

function startSignatureReveal(root: HTMLElement, signal: AbortSignal) {
  const signature = root.querySelector<SVGSVGElement>(".signature");
  const ink = signature?.querySelector("path");
  if (!signature || !ink) return;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  if (reducedMotion.matches) return;

  const namespace = "http://www.w3.org/2000/svg";
  const mask = document.createElementNS(namespace, "mask");
  mask.id = `signature-${++signatureRevealId}`;
  mask.setAttribute("maskUnits", "userSpaceOnUse");
  mask.setAttribute("x", "0");
  mask.setAttribute("y", "0");
  mask.setAttribute("width", "800");
  mask.setAttribute("height", "220");
  const brushes = signatureStrokes.map(stroke => {
    const brush = document.createElementNS(namespace, "path");
    brush.setAttribute("d", stroke.d);
    brush.setAttribute("transform", "translate(50 38) scale(.5)");
    brush.setAttribute("fill", "none");
    brush.setAttribute("stroke", "white");
    brush.setAttribute("stroke-width", String(stroke.width));
    brush.setAttribute("stroke-linecap", "round");
    brush.setAttribute("stroke-linejoin", "round");
    brush.setAttribute("pathLength", "1");
    brush.style.strokeDasharray = "1";
    brush.style.strokeDashoffset = "1";
    mask.append(brush);
    return { brush, duration: stroke.duration / 2 };
  });
  signature.prepend(mask);
  ink.setAttribute("mask", `url(#${mask.id})`);

  const animations: Animation[] = [];
  const finish = () => {
    animations.forEach(animation => animation.cancel());
    ink.removeAttribute("mask");
    mask.remove();
    observer.disconnect();
  };
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting) return;
    observer.disconnect();
    let delay = 0;
    brushes.forEach(({ brush, duration }, index) => {
      if (index === 1 || index >= 8) delay += 40;
      const animation = brush.animate(
        [{ strokeDashoffset: "1" }, { strokeDashoffset: "0" }],
        { duration, delay, easing: "cubic-bezier(.35, 0, .65, 1)", fill: "forwards" },
      );
      animations.push(animation);
      delay += duration;
    });
    animations.at(-1)?.addEventListener("finish", finish, { once: true });
  }, { threshold: 0.8 });
  observer.observe(signature);
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) finish();
  }, { signal });
  signal.addEventListener("abort", finish, { once: true });
}

function initializePage() {
  const root = document.querySelector<HTMLElement>("#swup");
  if (!root) throw new Error("Missing page container");
  const controller = new AbortController();
  const stopScroll = root.querySelector("[data-photo-gallery]") ? undefined : startSmoothScroll();
  startWorkGallery(root, controller.signal);
  startHomeParallax(root, controller.signal);
  startGallery(root, controller.signal);
  startNotesHover(root, controller.signal);
  startNoteCoverParallax(root, controller.signal);
  startSignatureReveal(root, controller.signal);
  return () => {
    controller.abort();
    stopScroll?.();
  };
}

startTransitions(initializePage);
