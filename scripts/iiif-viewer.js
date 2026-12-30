import Spektra from "../vendor/spektra.js";

const SEARCH_API = "https://search.idx.slv.vic.gov.au";
const MEDIA_BASE = "https://media.slv.vic.gov.au";
const IIIF_BASE = `${MEDIA_BASE}/iiif/3`;
const IMAGE_VIEWER = "https://images.slv.vic.gov.au";

const fetchWithTimeout = async (url, options = {}, timeout = 10000) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    return response;
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
};

const iiifViewer = async (imageServiceURL, previewURL) => {
  const el = document.getElementById("spektra-container");
  const img = document.getElementById("spektra-image");
  if (!el || !img) throw new Error("Viewer container is missing");

  // Spektra drives whatever <img> it is given, so the preview paints first and the
  // IIIF tiles refine it in place
  const reveal = () => document.body.classList.add("loaded");
  if (img.complete && img.naturalWidth > 0) reveal();
  else img.addEventListener("load", reveal, { once: true });

  img.src = previewURL;

  return new Spektra("#spektra-container", {
    mode: "expanded",
    fit: "contain",
    padding: 40,
    // Opens at its smallest, so the image always clears the floating label and can
    // only be zoomed in from there
    minScale: 0.8,
    initialScale: 0.8,
    maxScale: 8,
    doubleTapZoomLevel: 4,
    // Nothing to collapse back to on a new tab
    collapseOnZoomOut: false,
    iiif: imageServiceURL,
  });
};

const fetchRandomWork = async () => {
  const response = await fetchWithTimeout(`${SEARCH_API}/random`, {
    method: "GET",
    headers: {
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }

  return await response.json();
};

const relativeLuminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const gradientStops = (palette) => {
  const hexes = (palette?.all ?? []).map((colour) => colour.hex);
  if (hexes.length === 0) return null;
  const darkestFirst = [...hexes].sort(
    (a, b) => relativeLuminance(a) - relativeLuminance(b)
  );
  return { from: darkestFirst.at(0), to: darkestFirst.at(-1) };
};

const fetchPseudoluxPalette = async (pseudoluxPid) => {
  try {
    const response = await fetchWithTimeout(
      `${MEDIA_BASE}/meta/${pseudoluxPid}`,
      {},
      5000
    );
    if (!response.ok) return null;
    const meta = await response.json();
    return meta.palette ?? null;
  } catch (error) {
    console.log(`Palette lookup failed: ${error}`);
    return null;
  }
};

const viewer = async () => {
  try {
    const work = await fetchRandomWork();

    const pid = work?.pid;
    const pseudoluxPid = work?.aliases?.pseudolux;
    const title = work?.title ?? work?.label;
    const creator = work?.contributors?.join(", ");

    if (!pseudoluxPid) {
      throw new Error("Work has no IIIF image");
    }

    // The image service is addressable straight from the pid — no presentation
    // manifest to walk through first
    const imageServiceURL = `${IIIF_BASE}/${pseudoluxPid}`;
    // A single wide render paints immediately; the tile source refines it from there
    const viewer = await iiifViewer(
      imageServiceURL,
      `${imageServiceURL}/full/800,/0/default.jpg`
    );

    const descMetadata = document.getElementById("desc-metadata");

    let titleH2 = document.createElement("h2");
    titleH2.innerText = title;

    if (descMetadata) {
      descMetadata.append(titleH2);
    }

    const descMetadataV = document.getElementById("desc-metadata-v");
    if (descMetadataV) {
      let titleH2 = document.createElement("h2");
      titleH2.innerText = title;
      descMetadataV.append(titleH2);
    }

    const titleMetadata = document.getElementById("title-metadata");

    if (titleMetadata) {
      titleMetadata.innerText = title;
    }

    const image = document.getElementById("spektra-image");
    if (image) {
      image.alt = title;
    }

    const creatorMetadata = document.getElementById("creator-metadata");
    if (creatorMetadata && creator) {
      creatorMetadata.innerText = creator;
    }

    const linkCat = document.getElementById("link-cat");

    if (linkCat && pid) {
      linkCat.href = `${IMAGE_VIEWER}/object/${pid}`;
    }

    const linkManifest = document.getElementById("link-manifest");

    if (linkManifest) {
      linkManifest.href = `${imageServiceURL}/info.json`;
    }

    const palette =
      work?.palette ?? (await fetchPseudoluxPalette(pseudoluxPid));
    const gradient = gradientStops(palette);
    const gradientEl = document.getElementById("container");

    if (gradient && gradientEl) {
      gradientEl.style.setProperty("--c1", gradient.from);
      gradientEl.style.setProperty("--c2", gradient.to);
    }

    // Trigger the window resize event to resize the title to fit
    window.dispatchEvent(new Event("resize"));

    const container = document.getElementById("spektra-container");
    const observer = new MutationObserver(() => {
      document.body.classList.toggle(
        "dragging",
        container.classList.contains("spektra-dragging")
      );
    });
    observer.observe(container, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return viewer;
  } catch (error) {
    console.log(`An error occurred: ${error}`);
    const message = "Oops! Something went wrong. Try refreshing the tab.";
    const heading = document.createElement("h2");
    heading.innerText = message;
    document.getElementById("desc-metadata")?.replaceChildren(heading);
    document.getElementById("title-metadata")?.replaceChildren(message);
  }
};

viewer();
