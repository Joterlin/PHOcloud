const gallery = document.getElementById("gallery");
const galleryHeading = document.getElementById("galleryHeading");
const galleryContent = document.getElementById("galleryContent");
const info = document.getElementById("info");
const clientName = document.getElementById("clientName");
const galleryMessage = document.getElementById("galleryMessage");
const brandLink = document.getElementById("brandLink");
const brandLogo = document.getElementById("brandLogo");
const systemBrandLogo = document.getElementById("systemBrandLogo");
const brandText = document.getElementById("brandText");
const coverHero = document.getElementById("coverHero");
const coverImage = document.getElementById("coverImage");
const socialLinks = document.getElementById("socialLinks");
const galleryFooter = document.getElementById("galleryFooter");
const footerBrand = document.getElementById("footerBrand");
const scrollToGallery = document.getElementById("scrollToGallery");
const downloadGalleryOriginal = document.getElementById("downloadGalleryOriginal");
const downloadGalleryWeb = document.getElementById("downloadGalleryWeb");
const showFavorites = document.getElementById("showFavorites");
const favoriteNotice = document.getElementById("favoriteNotice");
const selectionNoticeTitle = document.getElementById("selectionNoticeTitle");
const selectionNoticeText = document.getElementById("selectionNoticeText");
const submitSelection = document.getElementById("submitSelection");
const emptySelection = document.getElementById("emptySelection");
const collectionInfo = document.getElementById("collectionInfo");
const quickShowFavorites = document.getElementById("quickShowFavorites");
const quickDownloadOriginal = document.getElementById("quickDownloadOriginal");
const quickDownloadWeb = document.getElementById("quickDownloadWeb");
const unlockPanel = document.getElementById("unlockPanel");
const unlockForm = document.getElementById("unlockForm");
const galleryPassword = document.getElementById("galleryPassword");
const unlockButton = document.getElementById("unlockButton");
const unlockError = document.getElementById("unlockError");
const galleryState = document.getElementById("galleryState");
const stateTitle = document.getElementById("stateTitle");
const stateMessage = document.getElementById("stateMessage");
const lightbox = document.getElementById("lightbox");
const lightboxImage = document.getElementById("lightboxImage");
const lightboxVideo = document.getElementById("lightboxVideo");
const lightboxCounter = document.getElementById("lightboxCounter");
const downloadPhotoOriginal = document.getElementById("downloadPhotoOriginal");
const downloadPhotoWeb = document.getElementById("downloadPhotoWeb");
const favoritePhoto = document.getElementById("favoritePhoto");
const closeLightbox = document.getElementById("closeLightbox");
const prev = document.getElementById("prev");
const next = document.getElementById("next");
const openPhotoComment = document.getElementById("openPhotoComment");
const photoCommentDialog = document.getElementById("photoCommentDialog");
const photoCommentForm = document.getElementById("photoCommentForm");
const photoComment = document.getElementById("photoComment");
const photoCommentError = document.getElementById("photoCommentError");
const selectionDialog = document.getElementById("selectionDialog");
const selectionForm = document.getElementById("selectionForm");
const selectionDialogSummary = document.getElementById("selectionDialogSummary");
const selectionDialogError = document.getElementById("selectionDialogError");
const galleryViewButtons = Array.from(
    document.querySelectorAll("[data-gallery-view]")
);

const folderId = window.location.pathname.split("/").filter(Boolean).pop();
const isExampleGallery = /^\/galeria-ejemplo\/?$/.test(window.location.pathname);
let images = [];
let favorites = new Set();
let options = {};
let current = 0;
let favoritesOnly = false;
let selection = { selectionLimit: 0, status: "open" };
let selectionComments = new Map();
let responsiveBrandData = null;
let photoLayouts = [];
const galleryMobileMedia = window.matchMedia("(max-width: 760px)");

function rgbFromHex(hex) {
    const value = String(hex || "").replace("#", "");
    if (!/^[0-9a-f]{6}$/i.test(value)) return [0, 0, 0];
    return [0, 2, 4].map((offset) => parseInt(value.slice(offset, offset + 2), 16));
}

function hexFromRgb(rgb) {
    return `#${rgb.map((part) => Math.round(part).toString(16).padStart(2, "0")).join("")}`;
}

function relativeLuminance(hex) {
    return rgbFromHex(hex)
        .map((value) => value / 255)
        .map((value) => value <= .03928 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
        .reduce((total, value, index) => total + value * [.2126, .7152, .0722][index], 0);
}

function contrastRatio(first, second) {
    const values = [relativeLuminance(first), relativeLuminance(second)].sort((a, b) => b - a);
    return (values[0] + .05) / (values[1] + .05);
}

function mixHex(color, target, amount) {
    const source = rgbFromHex(color);
    const destination = rgbFromHex(target);
    return hexFromRgb(source.map((value, index) =>
        value + (destination[index] - value) * amount
    ));
}

function readableAccent(accent, background, minimum = 4.5) {
    if (contrastRatio(accent, background) >= minimum) return accent;
    const target = relativeLuminance(background) > .35 ? "#000000" : "#ffffff";
    for (let amount = .08; amount <= 1; amount += .08) {
        const candidate = mixHex(accent, target, amount);
        if (contrastRatio(candidate, background) >= minimum) return candidate;
    }
    return target;
}

function foregroundFor(color) {
    return contrastRatio(color, "#111111") >= contrastRatio(color, "#ffffff")
        ? "#111111"
        : "#ffffff";
}

function readableAcrossColors(color, backgrounds, minimum = 4.5) {
    const valid = backgrounds.filter(Boolean);
    if (valid.every((background) => contrastRatio(color, background) >= minimum)) {
        return color;
    }
    const candidates = ["#111111", "#ffffff"];
    return candidates.sort((first, second) => {
        const firstScore = Math.min(...valid.map((background) => contrastRatio(first, background)));
        const secondScore = Math.min(...valid.map((background) => contrastRatio(second, background)));
        return secondScore - firstScore;
    })[0];
}

function galleryBackgroundCss(mode, first, second, angle) {
    return mode === "gradient"
        ? `linear-gradient(${angle}deg, ${first}, ${second})`
        : first;
}

function applyResponsiveGalleryLayout() {
    if (!responsiveBrandData) return;
    const data = responsiveBrandData;
    const mobile = galleryMobileMedia.matches;
    const galleryStyle = mobile
        ? data.mobileGalleryStyle || data.galleryStyle
        : data.galleryStyle;
    const coverStyle = mobile
        ? data.mobileCoverStyle || data.coverStyle
        : data.coverStyle;
    const coverX = mobile
        ? data.mobileCoverPositionX ?? data.coverPositionX
        : data.coverPositionX;
    const coverY = mobile
        ? data.mobileCoverPositionY ?? data.coverPositionY
        : data.coverPositionY;
    const coverZoom = mobile
        ? data.mobileCoverZoom ?? data.coverZoom
        : data.coverZoom;
    const hasCover = Boolean(data.coverFilename && coverStyle !== "none");

    document.body.dataset.galleryStyle = galleryStyle || "masonry";
    for (const layout of photoLayouts) layout.refresh();
    document.body.dataset.coverStyle = coverStyle || "immersive";
    document.body.dataset.hasCover = String(hasCover);
    document.documentElement.style.setProperty("--cover-x", `${coverX ?? 50}%`);
    document.documentElement.style.setProperty("--cover-y", `${coverY ?? 50}%`);
    document.documentElement.style.setProperty(
        "--cover-zoom", String((Number(coverZoom) || 100) / 100)
    );
    coverHero.hidden = !hasCover;
    const tone = document.body.dataset.tone;
    systemBrandLogo.style.filter = hasCover || tone === "dark"
        ? "invert(1) brightness(1.2)"
        : "none";
}

galleryMobileMedia.addEventListener?.("change", applyResponsiveGalleryLayout);

function applyGalleryView(view) {
    const selected = ["compact", "standard", "large"].includes(view)
        ? view
        : "standard";
    document.body.dataset.galleryView = selected;
    for (const layout of photoLayouts) layout.refresh();
    for (const button of galleryViewButtons) {
        const active = button.dataset.galleryView === selected;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
    }
    try {
        if (!isExampleGallery) localStorage.setItem("straclase-gallery-view", selected);
    } catch {}
}

for (const button of galleryViewButtons) {
    button.addEventListener("click", () => applyGalleryView(button.dataset.galleryView));
}
try {
    applyGalleryView(isExampleGallery ? "standard" : localStorage.getItem("straclase-gallery-view") || "standard");
} catch {
    applyGalleryView("standard");
}

function galleryUrl(suffix = "") {
    return `/gallery/${encodeURIComponent(folderId)}${suffix}`;
}

function imageUrl(filename) {
    return galleryUrl(`/photos/${encodeURIComponent(filename)}`);
}

function previewUrl(filename) {
    if (isExampleGallery) return `/assets/${encodeURIComponent(filename)}`;
    return galleryUrl(`/previews/${encodeURIComponent(filename)}`);
}

function downloadUrl(filename, quality = "original") {
    return galleryUrl(
        `/photos/${encodeURIComponent(filename)}/download${quality === "web" ? "/web" : ""}`
    );
}

function isVideo(filename) {
    return options.mediaTypes?.[filename] === "video";
}

function visibleImages() {
    return favoritesOnly
        ? images.filter((filename) => favorites.has(filename))
        : images;
}

async function loadGallery() {
    hideStates();

    try {
        const response = await fetch(isExampleGallery ? "/gallery/ejemplo" : galleryUrl());
        const data = await response.json();

        if (response.status === 401 && data.requiresPassword) {
            unlockPanel.hidden = false;
            galleryPassword.focus();
            return;
        }
        if (!response.ok) throw new Error(data.error || "No se pudo cargar la galería");

        images = data.files;
        favorites = new Set(data.favorites || []);
        selection = data.selection || { selectionLimit: 0, status: "open" };
        selectionComments = new Map(
            (data.selectionComments || []).map((item) => [item.filename, item.comment])
        );
        options = data;
        applyBrand(data);
        clientName.textContent = data.clientName || "Galería";
        galleryMessage.textContent = data.message || "";
        galleryMessage.hidden = !data.message;
        document.title = `${data.clientName || "Galería"} · Straclase`;
        updateInfo();

        downloadGalleryOriginal.href = galleryUrl("/download");
        quickDownloadOriginal.href = galleryUrl("/download");
        downloadGalleryOriginal.hidden = !data.allowOriginalDownload;
        quickDownloadOriginal.hidden = !data.allowOriginalDownload;
        downloadGalleryWeb.href = galleryUrl("/download/web");
        quickDownloadWeb.href = galleryUrl("/download/web");
        downloadGalleryWeb.hidden = !data.allowWebDownload;
        quickDownloadWeb.hidden = !data.allowWebDownload;
        downloadPhotoOriginal.hidden = !data.allowOriginalDownload;
        downloadPhotoWeb.hidden = !data.allowWebDownload;
        showFavorites.hidden = !data.favoritesEnabled;
        quickShowFavorites.hidden = !data.favoritesEnabled;
        galleryHeading.hidden = false;
        galleryContent.hidden = false;
        galleryFooter.hidden = false;
        updateSelectionUi();
        renderGallery();
    } catch (error) {
        console.error(error);
        showErrorState(error.message);
    }
}

function applyBrand(data) {
    const background = data.backgroundColor || "#ffffff";
    const background2 = data.backgroundColor2 || background;
    const backgroundMode = data.backgroundMode || "solid";
    const gradientAngle = Number(data.gradientAngle) || 0;
    const accent = data.buttonColor || data.accentColor || "#c9aa70";
    const requestedText = data.textColor
        || (relativeLuminance(background) > .36 ? "#171717" : "#f5f3ef");
    const backgrounds = backgroundMode === "gradient"
        ? [background, background2]
        : [background];
    const backgroundText = readableAcrossColors(requestedText, backgrounds);
    const renderedBackground = galleryBackgroundCss(
        backgroundMode, background, background2, gradientAngle
    );
    document.documentElement.style.setProperty("--accent", accent);
    document.documentElement.style.setProperty("--accent-foreground", foregroundFor(accent));
    document.documentElement.style.setProperty(
        "--accent-readable", readableAcrossColors(accent, backgrounds)
    );
    document.documentElement.style.setProperty("--accent-on-cover", readableAccent(accent, "#202020"));
    document.documentElement.style.setProperty("--gallery-bg", background);
    document.documentElement.style.setProperty("--gallery-background", renderedBackground);
    document.documentElement.style.background = renderedBackground;
    document.body.style.setProperty("--gallery-bg", background);
    document.body.style.setProperty("--gallery-background", renderedBackground);
    document.body.style.background = renderedBackground;
    const averageLuminance = (relativeLuminance(background) + relativeLuminance(background2)) / 2;
    const tone = averageLuminance > .36 ? "light" : "dark";
    document.body.dataset.tone = tone;
    document.documentElement.style.colorScheme = tone;
    document.documentElement.style.setProperty("--gallery-text", backgroundText);
    responsiveBrandData = data;
    applyResponsiveGalleryLayout();
    const hasCover = document.body.dataset.hasCover === "true";
    const brandName = data.brandName?.trim() || "";
    const usesSystemBrand = !data.logoUrl && (!brandName || brandName.toLowerCase() === "straclase");
    systemBrandLogo.hidden = !usesSystemBrand;
    brandText.textContent = brandName || (data.logoUrl ? "" : "Straclase");
    brandText.hidden = Boolean(data.logoUrl && !brandName);
    footerBrand.textContent = brandName || "Straclase";
    brandLogo.hidden = !data.logoUrl;
    if (data.logoUrl) {
        brandLogo.src = data.logoUrl;
        brandLogo.style.transform = `translate(${(data.logoPositionX ?? 50) - 50}%, ${(data.logoPositionY ?? 50) - 50}%) scale(${(data.logoScale ?? 100) / 100})`;
    }
    const links = Array.isArray(data.socialLinks)
        ? data.socialLinks
        : [
            ["Instagram", data.instagramUrl],
            ["Facebook", data.facebookUrl],
            ["TikTok", data.tiktokUrl],
            ["Web", data.websiteUrl]
        ].filter(([, url]) => Boolean(url)).map(([label, url]) => ({ label, url }));
    const primaryLink = links[0]?.url || "";
    brandLink.href = primaryLink || "#";
    brandLink.target = primaryLink ? "_blank" : "";
    brandLink.rel = primaryLink ? "noopener noreferrer" : "";
    brandLink.setAttribute("aria-label", primaryLink
        ? `Abrir ${links[0].label}`
        : "Marca del fotógrafo");

    if (data.coverFilename) {
        coverImage.src = previewUrl(data.coverFilename);
        coverImage.alt = `Portada de ${data.clientName}`;
    }

    socialLinks.replaceChildren();
    for (const item of links) {
        const link = document.createElement("a");
        link.href = item.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = item.label;
        socialLinks.appendChild(link);
    }
    socialLinks.hidden = socialLinks.children.length === 0;
}

scrollToGallery.addEventListener("click", () => {
    galleryContent.scrollIntoView({ behavior: "smooth", block: "start" });
});

function hideStates() {
    unlockPanel.hidden = true;
    galleryState.hidden = true;
    galleryHeading.hidden = true;
    galleryContent.hidden = true;
    galleryFooter.hidden = true;
}

function showErrorState(message) {
    hideStates();
    stateTitle.textContent = message.includes("caducado")
        ? "Esta entrega ha caducado"
        : "Galería no disponible";
    stateMessage.textContent = message.includes("caducado")
        ? "Ponte en contacto con el fotógrafo para solicitar un nuevo acceso."
        : message;
    galleryState.hidden = false;
}

function updateInfo() {
    const parts = [
        `${images.length} ${images.length === 1 ? "fotografía" : "fotografías"}`
    ];
    if (options.expiresAt) {
        parts.push(`Disponible hasta el ${formatDate(options.expiresAt)}`);
    }
    if (options.favoritesEnabled && favorites.size) {
        parts.push(`${favorites.size} seleccionada${favorites.size === 1 ? "" : "s"}`);
    }
    info.textContent = parts.join(" · ");
    collectionInfo.textContent = parts.join(" · ");
    const selectionLabel = favoritesOnly
        ? "Ver todas"
        : `Mi selección${favorites.size ? ` (${favorites.size})` : ""}`;
    showFavorites.textContent = selectionLabel;
    quickShowFavorites.textContent = selectionLabel;
}

function updateSelectionUi(message = "") {
    const enabled = Boolean(options.favoritesEnabled);
    const submitted = selection.status === "submitted";
    const limit = Number(selection.selectionLimit) || 0;
    favoriteNotice.hidden = !enabled;
    favoritePhoto.hidden = !enabled || submitted;
    submitSelection.hidden = !enabled || submitted;
    if (!enabled) return;

    if (submitted) {
        selectionNoticeTitle.textContent = "Selección enviada";
        selectionNoticeText.textContent = `${favorites.size} fotografía${favorites.size === 1 ? "" : "s"} confirmada${favorites.size === 1 ? "" : "s"}. El fotógrafo ya puede revisarla.`;
        return;
    }
    selectionNoticeTitle.textContent = `${favorites.size}${limit ? ` de ${limit}` : ""} seleccionada${favorites.size === 1 ? "" : "s"}`;
    selectionNoticeText.textContent = message || (limit
        ? "Pulsa el corazón para elegir y envía la selección cuando termines."
        : "Elige tus favoritas y envía la selección cuando termines.");
    submitSelection.disabled = favorites.size === 0;
}

function formatDate(value) {
    return new Intl.DateTimeFormat("es-ES", {
        day: "numeric",
        month: "long",
        year: "numeric"
    }).format(new Date(value));
}

function renderGallery() {
    for (const layout of photoLayouts) layout.disconnect();
    photoLayouts = [];
    gallery.replaceChildren();
    const files = visibleImages();
    emptySelection.hidden = !(favoritesOnly && files.length === 0);
    const sections = Array.isArray(options.sections) ? options.sections : [];
    gallery.classList.toggle("has-sections", sections.length > 0);
    const mediaSections = options.mediaSections || {};
    if (!sections.length) {
        files.forEach((filename, index) => gallery.appendChild(createPhotoCard(filename, index)));
        photoLayouts.push(window.straclasePhotoLayout.observe(gallery));
        return;
    }

    const groups = [
        ...sections.map((section) => ({
            ...section,
            files: files.filter((filename) => Number(mediaSections[filename]) === section.id)
        })),
        { id: null, name: "Galería", files: files.filter((filename) => !mediaSections[filename]) }
    ].filter((group) => group.files.length);
    for (const group of groups) {
        const section = document.createElement("section");
        section.className = "gallery-section";
        const title = document.createElement("h3");
        title.textContent = group.name;
        const grid = document.createElement("div");
        grid.className = "gallery-section-grid";
        for (const filename of group.files) {
            grid.appendChild(createPhotoCard(filename, files.indexOf(filename)));
        }
        section.append(title, grid);
        gallery.appendChild(section);
        photoLayouts.push(window.straclasePhotoLayout.observe(grid));
    }
}

function createPhotoCard(filename, index) {
        const card = document.createElement("article");
        card.className = "photo-card";

        if (isVideo(filename)) {
            card.classList.add("video-card");
            const video = document.createElement("video");
            video.src = imageUrl(filename);
            video.controls = true;
            video.playsInline = true;
            video.preload = "metadata";
            const expand = document.createElement("button");
            expand.type = "button";
            expand.className = "video-expand";
            expand.textContent = "Ampliar";
            expand.addEventListener("click", () => openLightbox(index));
            card.append(video, expand);
        } else {
            const img = document.createElement("img");
            img.src = previewUrl(filename);
            img.loading = "lazy";
            img.alt = `Fotografía ${index + 1}`;
            img.tabIndex = 0;
            img.setAttribute("role", "button");
            img.setAttribute("aria-label", `Abrir fotografía ${index + 1} a pantalla completa`);
            img.addEventListener("click", () => openLightbox(index));
            img.addEventListener("keydown", (event) => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    openLightbox(index);
                }
            });
            card.appendChild(img);
        }

        if (options.favoritesEnabled && selection.status !== "submitted") {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "favorite-button";
            button.classList.toggle("selected", favorites.has(filename));
            button.textContent = favorites.has(filename) ? "♥" : "♡";
            button.setAttribute(
                "aria-label",
                favorites.has(filename)
                    ? "Quitar de la selección"
                    : "Añadir a la selección"
            );
            button.addEventListener("click", () => toggleFavorite(filename, button));
            card.appendChild(button);
        }

        return card;
}

async function toggleFavorite(filename, button) {
    const wasFavorite = favorites.has(filename);
    if (button) button.disabled = true;

    try {
        const response = await fetch(
            wasFavorite
                ? galleryUrl(`/favorites/${encodeURIComponent(filename)}`)
                : galleryUrl("/favorites"),
            {
                method: wasFavorite ? "DELETE" : "POST",
                headers: wasFavorite
                    ? undefined
                    : { "Content-Type": "application/json" },
                body: wasFavorite ? undefined : JSON.stringify({ filename })
            }
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "No se pudo guardar la selección");

        if (wasFavorite) favorites.delete(filename);
        else favorites.add(filename);
        updateInfo();
        updateSelectionUi();
        renderGallery();
        updateLightbox();
    } catch (error) {
        console.error(error);
        updateSelectionUi(error.message);
        if (button) button.disabled = false;
    }
}

showFavorites.addEventListener("click", () => {
    toggleFavoritesView();
});

quickShowFavorites.addEventListener("click", () => {
    toggleFavoritesView();
});

function toggleFavoritesView() {
    favoritesOnly = !favoritesOnly;
    const label = favoritesOnly ? "Ver todas" : `Mi selección${favorites.size ? ` (${favorites.size})` : ""}`;
    showFavorites.textContent = label;
    quickShowFavorites.textContent = label;
    renderGallery();
}

unlockForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    unlockButton.disabled = true;
    unlockError.hidden = true;

    try {
        const response = await fetch(galleryUrl("/unlock"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ password: galleryPassword.value })
        });
        if (!response.ok) {
            const data = await response.json();
            throw new Error(data.error || "No se pudo abrir la galería");
        }
        galleryPassword.value = "";
        await loadGallery();
    } catch (error) {
        unlockError.textContent = error.message;
        unlockError.hidden = false;
    } finally {
        unlockButton.disabled = false;
    }
});

function openLightbox(index) {
    current = index;
    lightbox.hidden = false;
    document.body.classList.add("no-scroll");
    updateLightbox();
    closeLightbox.focus();
}

function updateLightbox() {
    const files = visibleImages();
    if (files.length === 0) {
        closeViewer();
        return;
    }
    if (current >= files.length) current = files.length - 1;
    const filename = files[current];
    const video = isVideo(filename);
    lightboxImage.hidden = video;
    lightboxVideo.hidden = !video;
    if (video) {
        lightboxImage.src = "";
        lightboxVideo.src = imageUrl(filename);
    } else {
        lightboxVideo.pause();
        lightboxVideo.removeAttribute("src");
        lightboxImage.src = previewUrl(filename);
        lightboxImage.alt = `Fotografía ${current + 1} de ${files.length}`;
    }
    lightboxCounter.textContent = `${current + 1} / ${files.length}`;
    downloadPhotoOriginal.href = downloadUrl(filename);
    downloadPhotoOriginal.download = filename;
    downloadPhotoWeb.href = downloadUrl(filename, "web");
    downloadPhotoWeb.download = `${filename.replace(/\.[^.]+$/, "")}-web.jpg`;
    downloadPhotoWeb.hidden = video || !options.allowWebDownload;
    favoritePhoto.classList.toggle("selected", favorites.has(filename));
    favoritePhoto.textContent = favorites.has(filename)
        ? "♥ Seleccionada"
        : "♡ Seleccionar";
    openPhotoComment.hidden = selection.status === "submitted" || !favorites.has(filename);
    openPhotoComment.textContent = selectionComments.get(filename)
        ? "Editar nota"
        : "Añadir nota";
    for (const adjacentIndex of [current - 1, current + 1]) {
        const adjacent = files[(adjacentIndex + files.length) % files.length];
        if (adjacent && !isVideo(adjacent)) new Image().src = previewUrl(adjacent);
    }
}

function closeViewer() {
    lightbox.hidden = true;
    lightboxImage.src = "";
    lightboxVideo.pause();
    lightboxVideo.removeAttribute("src");
    document.body.classList.remove("no-scroll");
}

closeLightbox.addEventListener("click", closeViewer);
lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox) closeViewer();
});
prev.addEventListener("click", () => {
    const files = visibleImages();
    current = current > 0 ? current - 1 : files.length - 1;
    updateLightbox();
});
next.addEventListener("click", () => {
    const files = visibleImages();
    current = current < files.length - 1 ? current + 1 : 0;
    updateLightbox();
});
favoritePhoto.addEventListener("click", () => {
    const filename = visibleImages()[current];
    if (filename) toggleFavorite(filename, favoritePhoto);
});

openPhotoComment.addEventListener("click", () => {
    const filename = visibleImages()[current];
    if (!filename || !favorites.has(filename)) return;
    photoComment.value = selectionComments.get(filename) || "";
    photoCommentError.hidden = true;
    photoCommentDialog.showModal();
    photoComment.focus();
});

document.getElementById("cancelPhotoComment").addEventListener("click", () => {
    photoCommentDialog.close();
});

photoCommentForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const filename = visibleImages()[current];
    if (!filename) return;
    photoCommentError.hidden = true;
    try {
        const response = await fetch(
            galleryUrl(`/favorites/${encodeURIComponent(filename)}/comment`),
            {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ comment: photoComment.value.trim() })
            }
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "No se pudo guardar la nota");
        selectionComments.set(filename, data.comment);
        photoCommentDialog.close();
        updateLightbox();
    } catch (error) {
        photoCommentError.textContent = error.message;
        photoCommentError.hidden = false;
    }
});

submitSelection.addEventListener("click", () => {
    selectionDialogSummary.textContent = `Vas a enviar ${favorites.size} fotografía${favorites.size === 1 ? "" : "s"}. Después no podrás modificar la selección salvo que el fotógrafo la reabra.`;
    selectionDialogError.hidden = true;
    selectionDialog.showModal();
    document.getElementById("selectionClientName").focus();
});

document.getElementById("cancelSelectionDialog").addEventListener("click", () => {
    selectionDialog.close();
});

selectionForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    selectionDialogError.hidden = true;
    try {
        const response = await fetch(galleryUrl("/selection/submit"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                clientName: document.getElementById("selectionClientName").value.trim(),
                clientEmail: document.getElementById("selectionClientEmail").value.trim()
            })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "No se pudo enviar la selección");
        selection = data.selection;
        selectionDialog.close();
        updateInfo();
        updateSelectionUi();
        renderGallery();
        updateLightbox();
    } catch (error) {
        selectionDialogError.textContent = error.message;
        selectionDialogError.hidden = false;
    }
});

document.addEventListener("keydown", (event) => {
    if (lightbox.hidden) return;
    if (event.key === "Escape") closeViewer();
    if (event.key === "ArrowLeft") prev.click();
    if (event.key === "ArrowRight") next.click();
});

let lightboxTouchStartX = 0;
lightbox.addEventListener("touchstart", (event) => {
    lightboxTouchStartX = event.changedTouches[0]?.clientX || 0;
}, { passive: true });
lightbox.addEventListener("touchend", (event) => {
    const distance = (event.changedTouches[0]?.clientX || 0) - lightboxTouchStartX;
    if (Math.abs(distance) < 55) return;
    (distance > 0 ? prev : next).click();
}, { passive: true });

loadGallery();
