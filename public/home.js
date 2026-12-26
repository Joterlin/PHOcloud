(function () {
    "use strict";

    const form = document.getElementById("quickGalleryForm");
    if (!form) return;

    const nameInput = document.getElementById("quickGalleryName");
    const fileInput = document.getElementById("quickGalleryFiles");
    const dropzone = document.getElementById("quickDropzone");
    const summary = document.getElementById("quickFilesSummary");
    const preview = document.getElementById("quickPreview");
    const clearFiles = document.getElementById("quickClearFiles");
    const exampleImage = document.getElementById("quickExampleImage");
    const exampleOverlay = document.getElementById("quickExampleOverlay");
    const examplePause = document.getElementById("quickExamplePause");
    const exampleLabel = document.getElementById("quickExampleLabel");
    const exampleTitle = document.getElementById("quickExampleTitle");
    const exampleSource = exampleImage.getAttribute("src");
    const examplePhotos = [
        { source: exampleSource, title: "Luz de costa" },
        { source: "/assets/straclase-estudio.jpg", title: "Luz de estudio" },
        { source: "/assets/straclase-valle.jpg", title: "Alba en el valle" }
    ];
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const slideDelay = 6000;
    const fadeDuration = 800;
    const errorBox = document.getElementById("quickGalleryError");
    const submit = document.getElementById("quickGallerySubmit");
    const progress = document.getElementById("quickProgress");
    const progressBar = document.getElementById("quickProgressBar");
    const result = document.getElementById("quickGalleryResult");
    const resultLink = document.getElementById("quickGalleryLink");
    const openLink = document.getElementById("quickOpenGallery");
    const saveLink = document.getElementById("quickSaveGallery");
    const copyButton = document.getElementById("quickCopyLink");
    const copySaveButton = document.getElementById("quickCopySaveLink");
    const privateLink = document.getElementById("quickPrivateLink");
    const defaultLimits = {
        maxFiles: 100,
        maxImageSize: 50 * 1024 * 1024,
        maxTotalSize: 1024 * 1024 * 1024
    };
    let limits = defaultLimits;
    let selectedFiles = [];
    let previewUrls = [];
    let uploading = false;
    let activeExample = 0;
    let attemptedExample = 0;
    let rotationTimeout;
    let fadeTimeout;
    let rotationVersion = 0;
    let rotationPaused = false;

    function formatBytes(bytes) {
        if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(bytes >= 100 * 1024 * 1024 ? 0 : 1)} MB`;
    }

    function showError(message) {
        errorBox.textContent = message;
        errorBox.hidden = false;
    }

    function clearError() {
        errorBox.hidden = true;
        errorBox.textContent = "";
    }

    function clearPreviewUrls() {
        for (const url of previewUrls) URL.revokeObjectURL(url);
        previewUrls = [];
    }

    function updateCoverTitle() {
        exampleTitle.textContent = nameInput.value.trim()
            || (selectedFiles.length ? "Mi galería" : examplePhotos[activeExample].title);
        exampleLabel.textContent = selectedFiles.length ? "Tu galería" : "Galería de ejemplo";
    }

    function syncExampleRotation() {
        clearTimeout(rotationTimeout);
        clearTimeout(fadeTimeout);
        rotationVersion += 1;
        exampleOverlay.classList.remove("is-visible");

        const available = !selectedFiles.length && result.hidden && !reducedMotion.matches;
        examplePause.hidden = !available;
        examplePause.textContent = rotationPaused ? "Reanudar" : "Pausar";
        if (available && !rotationPaused && !document.hidden) {
            rotationTimeout = setTimeout(advanceExample, slideDelay);
        }
    }

    async function advanceExample() {
        const version = rotationVersion;
        attemptedExample = (attemptedExample + 1) % examplePhotos.length;
        const nextIndex = attemptedExample;
        const nextPhoto = examplePhotos[nextIndex];
        const image = new Image();
        image.src = nextPhoto.source;
        try {
            await image.decode();
        } catch {
            if (version === rotationVersion) syncExampleRotation();
            return;
        }
        if (version !== rotationVersion) return;

        exampleOverlay.src = nextPhoto.source;
        exampleOverlay.classList.add("is-visible");
        fadeTimeout = setTimeout(() => {
            activeExample = nextIndex;
            exampleImage.src = nextPhoto.source;
            updateCoverTitle();
            syncExampleRotation();
        }, fadeDuration);
    }

    function renderSelection() {
        clearPreviewUrls();
        preview.replaceChildren();
        clearFiles.hidden = selectedFiles.length === 0;
        activeExample = 0;
        attemptedExample = 0;
        exampleImage.src = exampleSource;
        updateCoverTitle();
        syncExampleRotation();
        if (!selectedFiles.length) {
            summary.textContent = "o arrástralas aquí";
            return;
        }
        const total = selectedFiles.reduce((sum, file) => sum + file.size, 0);
        summary.textContent = `${selectedFiles.length} foto${selectedFiles.length === 1 ? "" : "s"} · ${formatBytes(total)}`;
        for (const [index, file] of selectedFiles.slice(0, 5).entries()) {
            const url = URL.createObjectURL(file);
            previewUrls.push(url);
            const image = document.createElement("img");
            image.src = url;
            image.alt = "";
            preview.appendChild(image);
            if (index === 0) exampleImage.src = url;
        }
        if (selectedFiles.length > 5) {
            const more = document.createElement("span");
            more.className = "quick-preview-more";
            more.textContent = `+${selectedFiles.length - 5}`;
            preview.appendChild(more);
        }
    }

    function selectFiles(files) {
        if (uploading) return;
        clearError();
        const candidates = Array.from(files || []);
        if (!candidates.length) return;
        const invalid = candidates.find((file) => !/\.(jpe?g|png|gif|webp|avif|heic|heif)$/i.test(file.name));
        if (invalid) return showError("Elige fotos en JPG, PNG, GIF, WebP, AVIF o HEIC.");
        if (candidates.length > limits.maxFiles) {
            return showError(`Puedes añadir hasta ${limits.maxFiles} fotografías.`);
        }
        const oversized = candidates.find((file) => file.size > limits.maxImageSize);
        if (oversized) {
            return showError(`${oversized.name} supera el límite de ${formatBytes(limits.maxImageSize)}.`);
        }
        const total = candidates.reduce((sum, file) => sum + file.size, 0);
        if (total > limits.maxTotalSize) {
            return showError(`La selección supera ${formatBytes(limits.maxTotalSize)}.`);
        }
        selectedFiles = candidates;
        renderSelection();
    }

    function setProgress(percent) {
        progressBar.style.width = `${percent}%`;
        progress.setAttribute("aria-valuenow", String(percent));
    }

    function showCreatedGallery(created) {
        resultLink.value = created.link;
        openLink.href = created.link;
        const next = new URLSearchParams({ claimGallery: created.galleryId });
        if (created.saveKey) {
            const fragment = new URLSearchParams({
                claimGallery: created.galleryId,
                claimKey: created.saveKey
            });
            saveLink.href = `/login?mode=register#${fragment}`;
            privateLink.value = saveLink.href;
            copySaveButton.hidden = false;
        } else {
            saveLink.href = `/app?${next}`;
        }
        form.hidden = true;
        result.hidden = false;
        syncExampleRotation();
    }

    function uploadGallery(formData) {
        return new Promise((resolve, reject) => {
            const request = new XMLHttpRequest();
            request.open("POST", "/upload");
            request.responseType = "json";
            request.timeout = 60 * 60 * 1000;
            request.upload.addEventListener("progress", (event) => {
                if (!event.lengthComputable) return;
                setProgress(Math.round(event.loaded / event.total * 100));
            });
            request.addEventListener("load", () => {
                const data = request.response || {};
                if (request.status >= 200 && request.status < 300) return resolve(data);
                reject(new Error(data.error || "No se pudo crear la galería"));
            });
            request.addEventListener("error", () => reject(
                new Error("Se perdió la conexión durante la subida. Vuelve a intentarlo.")
            ));
            request.addEventListener("timeout", () => reject(
                new Error("La subida tardó demasiado. Comprueba tu conexión y vuelve a intentarlo.")
            ));
            request.send(formData);
        });
    }

    exampleImage.addEventListener("error", () => {
        if (exampleImage.getAttribute("src") !== exampleSource) exampleImage.src = exampleSource;
    });
    examplePause.addEventListener("click", () => {
        rotationPaused = !rotationPaused;
        attemptedExample = activeExample;
        syncExampleRotation();
    });
    document.addEventListener("visibilitychange", syncExampleRotation);
    reducedMotion.addEventListener("change", syncExampleRotation);
    nameInput.addEventListener("input", updateCoverTitle);
    fileInput.addEventListener("change", () => {
        selectFiles(fileInput.files);
        fileInput.value = "";
    });
    clearFiles.addEventListener("click", () => {
        selectedFiles = [];
        clearError();
        renderSelection();
        fileInput.focus();
    });
    for (const eventName of ["dragenter", "dragover"]) {
        dropzone.addEventListener(eventName, (event) => {
            event.preventDefault();
            if (!uploading) dropzone.classList.add("is-dragging");
        });
    }
    for (const eventName of ["dragleave", "drop"]) {
        dropzone.addEventListener(eventName, (event) => {
            event.preventDefault();
            dropzone.classList.remove("is-dragging");
        });
    }
    dropzone.addEventListener("drop", (event) => selectFiles(event.dataTransfer.files));

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (uploading) return;
        clearError();
        const galleryName = nameInput.value.trim() || "Mi galería";
        if (!selectedFiles.length) {
            showError("Añade al menos una foto.");
            fileInput.focus();
            return;
        }

        const data = new FormData();
        data.append("clientName", galleryName);
        for (const file of selectedFiles) data.append("photos", file);
        uploading = true;
        for (const control of [submit, fileInput, nameInput, clearFiles]) control.disabled = true;
        submit.textContent = "Creando…";
        progress.hidden = false;
        setProgress(0);
        window.straclaseAnalytics?.capture("guest_gallery_started", {
            file_count: selectedFiles.length,
            total_size_mb: Math.round(selectedFiles.reduce(
                (sum, file) => sum + file.size, 0
            ) / (1024 * 1024))
        });
        try {
            const created = await uploadGallery(data);
            showCreatedGallery(created);
            setProgress(100);
            result.focus({ preventScroll: true });
            window.straclaseAnalytics?.capture("guest_gallery_completed", {
                file_count: created.photoCount
            });
        } catch (error) {
            showError(error.message);
            progress.hidden = true;
        } finally {
            uploading = false;
            for (const control of [submit, fileInput, nameInput, clearFiles]) control.disabled = false;
            submit.textContent = "Crear galería";
        }
    });

    copyButton.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(resultLink.value);
            copyButton.textContent = "Copiado";
            window.setTimeout(() => { copyButton.textContent = "Copiar"; }, 1800);
        } catch {
            resultLink.select();
            copyButton.textContent = "Copia el enlace";
        }
    });

    copySaveButton.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(privateLink.value);
            copySaveButton.textContent = "Enlace privado copiado";
            setTimeout(() => {
                copySaveButton.textContent = "Copiar enlace privado para guardar";
            }, 1800);
        } catch {
            privateLink.hidden = false;
            privateLink.select();
        }
    });

    fetch("/galleries/guest/recover", { method: "POST" })
        .then((response) => response.status === 200 ? response.json() : null)
        .then((created) => {
            if (!created || uploading || result.hidden === false || selectedFiles.length) return;
            exampleLabel.textContent = "Tu galería";
            exampleTitle.textContent = created.name;
            showCreatedGallery(created);
        }).catch(() => {});

    fetch("/guest-gallery-capabilities")
        .then((response) => response.ok ? response.json() : null)
        .then((data) => { if (data?.enabled) limits = { ...defaultLimits, ...data }; })
        .catch(() => {});

    syncExampleRotation();
}());
