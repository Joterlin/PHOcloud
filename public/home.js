(function () {
    "use strict";

    const form = document.getElementById("quickGalleryForm");
    if (!form) return;

    const nameInput = document.getElementById("quickGalleryName");
    const fileInput = document.getElementById("quickGalleryFiles");
    const dropzone = document.getElementById("quickDropzone");
    const summary = document.getElementById("quickFilesSummary");
    const preview = document.getElementById("quickPreview");
    const errorBox = document.getElementById("quickGalleryError");
    const submit = document.getElementById("quickGallerySubmit");
    const progress = document.getElementById("quickProgress");
    const progressBar = document.getElementById("quickProgressBar");
    const result = document.getElementById("quickGalleryResult");
    const resultLink = document.getElementById("quickGalleryLink");
    const openLink = document.getElementById("quickOpenGallery");
    const saveLink = document.getElementById("quickSaveGallery");
    const copyButton = document.getElementById("quickCopyLink");
    const defaultLimits = {
        maxFiles: 100,
        maxImageSize: 50 * 1024 * 1024,
        maxTotalSize: 1024 * 1024 * 1024
    };
    let limits = defaultLimits;
    let selectedFiles = [];
    let previewUrls = [];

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

    function renderSelection() {
        clearPreviewUrls();
        preview.replaceChildren();
        if (!selectedFiles.length) {
            summary.textContent = "o arrástralas aquí";
            return;
        }
        const total = selectedFiles.reduce((sum, file) => sum + file.size, 0);
        summary.textContent = `${selectedFiles.length} foto${selectedFiles.length === 1 ? "" : "s"} · ${formatBytes(total)}`;
        for (const file of selectedFiles.slice(0, 5)) {
            const url = URL.createObjectURL(file);
            previewUrls.push(url);
            const image = document.createElement("img");
            image.src = url;
            image.alt = "";
            preview.appendChild(image);
        }
        if (selectedFiles.length > 5) {
            const more = document.createElement("span");
            more.className = "quick-preview-more";
            more.textContent = `+${selectedFiles.length - 5}`;
            preview.appendChild(more);
        }
    }

    function selectFiles(files) {
        clearError();
        const candidates = Array.from(files || []);
        const invalid = candidates.find((file) => !file.type.startsWith("image/"));
        if (invalid) return showError("Selecciona únicamente fotografías.");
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

    function uploadGallery(formData) {
        return new Promise((resolve, reject) => {
            const request = new XMLHttpRequest();
            request.open("POST", "/upload");
            request.responseType = "json";
            request.timeout = 60 * 60 * 1000;
            request.upload.addEventListener("progress", (event) => {
                if (!event.lengthComputable) return;
                progressBar.style.width = `${Math.round(event.loaded / event.total * 100)}%`;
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

    fileInput.addEventListener("change", () => selectFiles(fileInput.files));
    for (const eventName of ["dragenter", "dragover"]) {
        dropzone.addEventListener(eventName, (event) => {
            event.preventDefault();
            dropzone.classList.add("is-dragging");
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
        clearError();
        const galleryName = nameInput.value.trim();
        if (!galleryName) return showError("Escribe un nombre para la galería.");
        if (!selectedFiles.length) return showError("Selecciona al menos una fotografía.");

        const data = new FormData();
        data.append("clientName", galleryName);
        for (const file of selectedFiles) data.append("photos", file);
        submit.disabled = true;
        submit.textContent = "Creando…";
        progress.hidden = false;
        progressBar.style.width = "0%";
        window.straclaseAnalytics?.capture("guest_gallery_started", {
            file_count: selectedFiles.length,
            total_size_mb: Math.round(selectedFiles.reduce(
                (sum, file) => sum + file.size, 0
            ) / (1024 * 1024))
        });
        try {
            const created = await uploadGallery(data);
            resultLink.value = created.link;
            openLink.href = created.link;
            const next = `/app?claimGallery=${encodeURIComponent(created.galleryId)}`;
            saveLink.href = `/login?mode=register&next=${encodeURIComponent(next)}`;
            try {
                localStorage.setItem("straclase-pending-gallery-claim", created.galleryId);
            } catch {}
            form.hidden = true;
            result.hidden = false;
            progressBar.style.width = "100%";
            window.straclaseAnalytics?.capture("guest_gallery_completed", {
                file_count: created.photoCount
            });
        } catch (error) {
            showError(error.message);
            progress.hidden = true;
        } finally {
            submit.disabled = false;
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

    fetch("/guest-gallery-capabilities")
        .then((response) => response.ok ? response.json() : null)
        .then((data) => { if (data?.enabled) limits = { ...defaultLimits, ...data }; })
        .catch(() => {});
    window.addEventListener("pagehide", clearPreviewUrls);
}());
